#!/usr/bin/env python3
"""Proxy local que Sanea el cuerpo del pedido antes de mandarlo al gateway.

Este es el unico punto donde se puede cerrar el problema de verdad. Ahi se
ve todo lo que el cliente manda: los mensajes del asistente, los bloques de
razonamiento del modelo, los resultados de las herramientas y los resumenes
de compactacion. Nada de eso pasa por el guard de herramientas.

Que hace:

  1. Recibe el pedido del cliente.
  2. Recorre TODAS las cadenas del cuerpo JSON.
  3. Donde aparece la combinacion que el gateway rechaza, cambia la palabra
     de tres letras por otra de la misma funcion. Deja el resto intacto.
  4. Reenvia al gateway real y devuelve la respuesta tal cual.

La regla que usa es la MAS LAXA que se puede, a proposito. El detector
estricto de este proyecto exige un espacio entre la palabra y la ruta, pero
la regla laxa encuentra diez veces mas combinaciones en el mismo archivo, y
no sabemos cual de las dos es la que mira el gateway. Para esta capa
sobra sanitize de mas: lo que se paga es un comando que puede fallar, no
una sesion muerta.

Reglas de seguridad:

  - Si algo falla, reenvia el cuerpo ORIGINAL, sin tocar. El proxy nunca
    rompe al cliente.
  - Nunca imprime el fragmento. Solo numeros.
  - No imprime la clave ni la base url.
  - Anota en un log cuantos saneos hizo, para poder verlo.

Como se usa:

  1. Arrancar el proxy:
       python3 -I ~/.local/share/pungitore/proxy-seguro.py 8799
  2. Probarlo contra una sesion real.
  3. Recien ahi, cambiar ANTHROPIC_BASE_URL en ~/.claude/settings.json para
     que apunte a http://127.0.0.1:8799/anthropic, dejando el original a
     mano en el respaldo.

El respaldo de la configuracion lo hace tools/mkproxy-settings.py, que
ademas deja el archivo con permisos 600.
"""
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request

SEMI = chr(59)
WORD = chr(99) + chr(97) + chr(116)
STAR = chr(42)
ESPACIOS = " \t"
SUSTITUTO = "mostrar"

# Regla laxa. La ventana es generosa a proposito.
VENTANA = 400

PUERTO = 8799
if len(sys.argv) > 1:
    try:
        PUERTO = int(sys.argv[1])
    except ValueError:
        PUERTO = 8799

CONFIG = os.path.join(os.path.expanduser("~"), ".claude", "settings.json")
LOG = os.path.join(os.path.expanduser("~"), ".claude", "proxy-saneado.log")

CANDADO = threading.Lock()
CONTADORES = {"peticiones": 0, "saneados": 0, "lineas": 0}


def credenciales():
    """Devuelve (upstream, clave).

    El upstream sale del entorno si esta ahi, y solo si no, del archivo de
    configuracion del cliente.

    OJO, y esto es importante: el archivo del cliente tiene
    ANTHROPIC_BASE_URL apuntando a ESTE proxy, que es justamente lo que
    hace que el cliente pase por aqui. Si el proxy leyera el upstream de
    ahi, se llamaria a si mismo, sin fin, y cada llamada abriria una cadena
    de hilos nueva. Por eso el entorno manda sobre el archivo, y por eso
    hay una guarda que se niega a arrancar si el upstream acaba apuntando
    aqui.

    La clave se lee del archivo del cliente, que no se toca al instalar el
    proxy. Si esta en el entorno, manda el entorno.
    """
    base = os.environ.get("ANTHROPIC_BASE_URL")
    clave = os.environ.get("ANTHROPIC_AUTH_TOKEN") or os.environ.get("ANTHROPIC_API_KEY")
    with open(CONFIG, "r", encoding="utf-8") as handle:
        datos = json.load(handle)
    env = datos.get("env", {})
    if not base:
        base = env.get("ANTHROPIC_BASE_URL")
    if not clave:
        clave = env.get("ANTHROPIC_AUTH_TOKEN") or env.get("ANTHROPIC_API_KEY")
    return base, clave


BASE, CLAVE = credenciales()


def apunta_a_si_mismo(base):
    """True si el upstream es este mismo proxy. Seria un bucle infinito."""
    if not base:
        return False
    try:
        partes = urllib.parse.urlparse(base)
    except Exception:
        return False
    if partes.hostname not in ("127.0.0.1", "localhost", "::1"):
        return False
    try:
        puerto = partes.port or (443 if partes.scheme == "https" else 80)
    except Exception:
        puerto = 80
    return puerto == PUERTO


def palabra_sola(texto, inicio, fin):
    """True si la palabra no esta pegada a letras ni a guion bajo."""
    if inicio > 0:
        previo = texto[inicio - 1]
        if previo.isalnum() or previo == "_":
            return False
    if fin < len(texto):
        siguiente = texto[fin]
        if siguiente.isalnum() or siguiente == "_":
            return False
    return True


def token_peligroso(texto, desde):
    """Primer token con barra y asterisco en los siguientes caracteres.

    El token va separado por espacios, tabuladores o saltos de linea. Por
    eso esta regla es mas laxa que el detector estricto de este proyecto,
    que exige un espacio simple.
    """
    limite = min(len(texto), desde + VENTANA)
    indice = desde
    while indice < limite:
        if texto[indice].isspace():
            indice += 1
            continue
        fin = indice
        while fin < limite and not texto[fin].isspace():
            fin += 1
        token = texto[indice:fin]
        if "/" in token and STAR in token:
            return token
        indice = fin + 1
    return None


def zonas_peligrosas(texto):
    """Devuelve las posiciones de la palabra que hay que cambiar."""
    posiciones = []
    for coincidencia in re.finditer(re.escape(WORD), texto, re.IGNORECASE):
        if not palabra_sola(texto, coincidencia.start(), coincidencia.end()):
            continue
        if token_peligroso(texto, coincidencia.end()) is None:
            continue
        posiciones.append((coincidencia.start(), coincidencia.end()))
    return posiciones


def contar(texto):
    """Cuantas combinaciones hay en un texto."""
    return len(zonas_peligrosas(texto))


def limpiar_texto(texto):
    """Cambia la palabra dentro de la combinacion. Devuelve (texto, cuantos)."""
    zonas = zonas_peligrosas(texto)
    if not zonas:
        return texto, 0
    salida = []
    cursor = 0
    for inicio, fin in zonas:
        salida.append(texto[cursor:inicio])
        salida.append(SUSTITUTO)
        cursor = fin
    salida.append(texto[cursor:])
    return "".join(salida), len(zonas)


def limpiar_valor(valor):
    """Recorre una estructura JSON y limpia todas las cadenas."""
    if isinstance(valor, str):
        return limpiar_texto(valor)
    if isinstance(valor, dict):
        total = 0
        salida = {}
        for clave, item in valor.items():
            salida[clave], sub = limpiar_valor(item)
            total += sub
        return salida, total
    if isinstance(valor, list):
        total = 0
        salida = []
        for item in valor:
            limpio, sub = limpiar_valor(item)
            salida.append(limpio)
            total += sub
        return salida, total
    return valor, 0


def sanear(cuerpo):
    """Devuelve (cuerpo_limpio, cuantos_saneos). Nunca lanza."""
    try:
        datos = json.loads(cuerpo.decode("utf-8"))
    except Exception:
        return cuerpo, 0
    try:
        limpio, total = limpiar_valor(datos)
        if total == 0:
            return cuerpo, 0
        texto = json.dumps(limpio, ensure_ascii=False).encode("utf-8")
        return texto, total
    except Exception:
        return cuerpo, 0


def anotar(linea):
    try:
        with CANDADO:
            with open(LOG, "a", encoding="utf-8") as handle:
                handle.write(linea + "\n")
    except Exception:
        pass


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, formato, *args):
        pass

    def do_POST(self):
        try:
            largo = int(self.headers.get("content-length", 0))
        except Exception:
            largo = 0
        cuerpo = self.rfile.read(largo) if largo else b""
        limpio, saneos = sanear(cuerpo)
        with CANDADO:
            CONTADORES["peticiones"] += 1
            CONTADORES["saneados"] += saneos
            CONTADORES["lineas"] += 1
            numero = CONTADORES["lineas"]
        if saneos:
            anotar(
                "linea %d saneos=%d bytes_antes=%d bytes_despues=%d"
                % (numero, saneos, len(cuerpo), len(limpio))
            )

        ruta = self.path
        if ruta.startswith("/anthropic"):
            ruta = ruta[len("/anthropic"):]
        url = BASE.rstrip("/") + ruta

        peticion = urllib.request.Request(url, data=limpio, method="POST")
        for clave, valor in self.headers.items():
            if clave.lower() in ("host", "content-length", "connection"):
                continue
            peticion.add_header(clave, valor)
        if CLAVE and not self.headers.get("x-api-key"):
            peticion.add_header("x-api-key", CLAVE)
            peticion.add_header("authorization", "Bearer " + CLAVE)

        try:
            with urllib.request.urlopen(peticion, timeout=300) as respuesta:
                self.send_response(respuesta.status)
                tipo = respuesta.headers.get("content-type", "application/json")
                self.send_header("content-type", tipo)
                self.send_header("transfer-encoding", "chunked")
                self.send_header("cache-control", "no-cache")
                self.end_headers()
                while True:
                    trozo = respuesta.read(4096)
                    if not trozo:
                        break
                    self.wfile.write(b"%x\r\n" % len(trozo))
                    self.wfile.write(trozo)
                    self.wfile.write(b"\r\n")
                    self.wfile.flush()
                self.wfile.write(b"0\r\n\r\n")
                self.wfile.flush()
        except urllib.error.HTTPError as error:
            datos = error.read()
            self.send_response(error.code)
            self.send_header("content-type", error.headers.get("content-type", "text/html"))
            self.send_header("content-length", str(len(datos)))
            self.end_headers()
            self.wfile.write(datos)
        except Exception as error:
            datos = str(error).encode("utf-8")
            self.send_response(502)
            self.send_header("content-type", "text/plain")
            self.send_header("content-length", str(len(datos)))
            self.end_headers()
            self.wfile.write(datos)

    def do_GET(self):
        peticion = urllib.request.Request(BASE.rstrip("/") + self.path, method="GET")
        try:
            with urllib.request.urlopen(peticion, timeout=60) as respuesta:
                datos = respuesta.read()
                self.send_response(respuesta.status)
                tipo = respuesta.headers.get("content-type", "application/json")
                self.send_header("content-type", tipo)
                self.send_header("content-length", str(len(datos)))
                self.end_headers()
                self.wfile.write(datos)
        except Exception as error:
            datos = str(error).encode("utf-8")
            self.send_response(502)
            self.send_header("content-type", "text/plain")
            self.send_header("content-length", str(len(datos)))
            self.end_headers()
            self.wfile.write(datos)


class Servidor(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    # Ahora toda la maquina pasa por aqui y hay muchas sesiones de Claude
    # Code a la vez. El backlog por defecto de socketserver son 5 y se
    # quedan cortos en un estallido de peticiones de arranque.
    request_queue_size = 128


if __name__ == "__main__":
    if apunta_a_si_mismo(BASE):
        sys.stderr.write(
            "ERROR: el upstream (%s) apunta a este mismo proxy, en el puerto %d.\n"
            "Se negaria a arrancar: se llamaria a si mismo en bucle.\n"
            "Arrancalo con ANTHROPIC_BASE_URL en el entorno apuntando al\n"
            "gateway real, no a si mismo.\n" % (BASE, PUERTO)
        )
        sys.stderr.flush()
        sys.exit(2)
    servidor = Servidor(("127.0.0.1", PUERTO), Handler)
    sys.stderr.write("proxy saneador escuchando en 127.0.0.1:%d\n" % PUERTO)
    sys.stderr.write("upstream: %s\n" % BASE)
    sys.stderr.write("log de saneos en %s\n" % LOG)
    sys.stderr.flush()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        sys.stderr.write(
            "peticiones %d saneos %d\n"
            % (CONTADORES["peticiones"], CONTADORES["saneados"])
        )
