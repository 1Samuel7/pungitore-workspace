# Instalar el workflow

Esto es el modo de trabajar de Marcos, en tu ordenador. Claude Code deja de
ser un chat y pasa a ser una herramienta con un proceso: unas reglas, unos
comandos y unas cuatro prohibiciones que no se pueden saltar.

No hace falta que sepas de git, ni de Claude Code, ni nada. Si copias y pegas
los bloques de abajo, queda.

**Hay dos caminos, y los dos instalan lo mismo:**

| Tu ordenador | La guía |
|---|---|
| Linux (Fedora, Ubuntu…) | [abajo](#linux) |
| Windows 10 u 11 | [más abajo](#windows) |

---

# La forma más fácil: descargar y hacer doble clic

Esto instala exactamente lo mismo que las guías de abajo, pero sin pegar
comandos en una terminal. Es el camino que se recomienda a la familia.

## Windows

**Paso 1 — descarga el instalador:**

[pungitore-instalador.exe](https://github.com/1Samuel7/pungitore-workspace/releases/latest/download/pungitore-instalador.exe)

**Paso 2 — haz doble clic en él.** Se abre una ventana: *Instalar el
workflow de Pungitore*.

**Paso 3 — la clave.** Tienes dos opciones:

- **El archivo.** Si te dieron un `pungitore-clave.json` (en un pendrive, o
  por otro medio), pulsa *Examinar…* y elígelo. El instalador busca solo en
  el pendrive, así que muchas veces ya lo encuentra.
- **A mano.** Si no lo tienes, marca *Escribir la clave a mano* y escríbela.
  No se ve mientras la escribes.

**Paso 4 — pulsa Instalar.** La ventana te va enseñando en qué paso está y
todo lo que va dejando en el ordenador. No hace falta que hagas nada
mientras tanto.

**Paso 5 — abre una terminal** y escribe:

```bash
claude
```

Eso es todo. No pide permisos de administrador y se puede repetir sin
miedo: lo que ya estaba se guarda aparte antes de cambiarlo.

## Linux y macOS

**Paso 1 — descarga** [pungitore-instalador-linux.tar.gz](https://github.com/1Samuel7/pungitore-workspace/releases/latest/download/pungitore-instalador-linux.tar.gz)
y descomprímelo.

**Paso 2 — en la terminal, dentro de la carpeta que se ha descomprimido:**

```bash
./instalar.sh
```

El guion te pregunta por la clave (o la busca en el pendrive), te enseña
los pasos y los va marcando mientras instala.

## El archivo de la clave

La clave **no va dentro del instalador**: se la pide a quien instala, en el
momento de instalar. El archivo es esto:

```json
{
  "apiKey": "sk-la-clave-del-plan"
}
```

También vale un archivo de texto normal con la clave en la primera línea.
El nombre no importa: `pungitore-clave.json` es solo el que se usa de
costumbre.

## Si el antivirus no deja abrir el .exe

Pasa, y no es raro: un ejecutable recién publicado se parece a uno
malo hasta que lo ha visto más gente. En ese caso, descarga
[pungitore-instalador-windows.zip](https://github.com/1Samuel7/pungitore-workspace/releases/latest/download/pungitore-instalador-windows.zip),
descomprímelo y haz doble clic en `Instalar.cmd`. Es el mismo
instalador, sin el ejecutable por delante.

---

# De cero, en cinco minutos

Esto es el camino corto, desde que no hay nada instalado hasta que Claude
Code está funcionando. Si algo falla, al final de la página está la guía
larga, con la explicación de cada paso.

## Linux

**Paso 1 — descargar Claude Code.** Abre una terminal (en Fedora: *Terminal*;
en Ubuntu: *Terminal*) y pega:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Tarda un minuto. Comprueba que está:

```bash
claude --version
```

**Paso 2 — descargar el workflow.** En la misma terminal:

```bash
git clone https://github.com/1Samuel7/pungitore-workspace.git ~/pungitore-workspace
cd ~/pungitore-workspace
```

**Paso 3 — instalarlo.** El script va diciendo lo que hace. Te va a pedir
**la clave del plan** (la tiene Marcos). Es la única cosa que te pide, y
se queda en tu ordenador: no se escribe en el repositorio ni se comparte
con nadie.

```bash
./install-workflow.sh
```

**Paso 4 — abrir una sesión.** En la carpeta donde tengas tus proyectos:

```bash
claude
```

Y dentro, para saber dónde estás:

```
/pungitore-core:start
```

Ya está. El workflow se actualiza solo al abrir una sesión.

---

## Windows

**Paso 1 — descargar Claude Code.** Abre **PowerShell** (búscalo en el menú
de inicio) y pega:

```powershell
irm https://claude.ai/install.ps1 | iex
```

Comprueba que está:

```powershell
claude --version
```

**Paso 2 — descargar el workflow.** En la misma PowerShell:

```powershell
git clone https://github.com/1Samuel7/pungitore-workspace.git $HOME\pungitore-workspace
cd $HOME\pungitore-workspace
```

**Paso 3 — instalarlo.** El script instala lo que falte (Node.js, Python y
Git para Windows, que trae el bash que necesitan las reglas) y te pide
**la clave del plan**. Es la única cosa que te pide, y se queda en tu
ordenador: no se escribe en el repositorio ni se comparte con nadie.

```powershell
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1
```

**Paso 4 — abrir una sesión.** En la carpeta donde tengas tus proyectos:

```powershell
claude
```

Y dentro, para saber dónde estás:

```
/pungitore-core:start
```

Ya está. El workflow se actualiza solo al abrir una sesión.

---

## Si un paso falla

| Lo que ves | Qué hacer |
|---|---|
| `curl: command not found` | En Fedora: `sudo dnf install curl`. En Ubuntu: `sudo apt install curl`. |
| `git: command not found` | Fedora: `sudo dnf install git`. Ubuntu: `sudo apt install git`. |
| `claude: command not found` | Cierra la terminal y ábrela otra. |
| `fatal: could not read Username` | El repositorio es público: esto es otra cosa. Escríbele a Marcos. |
| `La clave del plan` (Linux) o `Clave` (Windows) | Es lo único que te pide. La clave la tiene Marcos. |

---

# Linux

## 1. Instalar Claude Code

Abre una terminal (en Fedora: *Terminal*; en Ubuntu: *Terminal*) y copia esto:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Esto tarda un minuto. Al terminar, `claude` está instalado.

Comprueba que funciona:

```bash
claude --version
```

> **Nota:** si al copiar te dice "permission denied" o "no such file", el
> problema no es el instalador: probablemente falte `curl`. En Fedora:
> `sudo dnf install curl`.

## 2. Copiar el workflow

```bash
git clone https://github.com/1Samuel7/pungitore-workspace.git ~/pungitore-workspace
cd ~/pungitore-workspace
```

Si `git` no está, en Fedora: `sudo dnf install git`. En Ubuntu:
`sudo apt install git`.

## 3. Instalar y configurar

Dentro de esa carpeta:

```bash
./install-workflow.sh
```

El script va diciendo lo que hace. Te va a pedir **la clave del plan** (la
tiene Marcos). Es la única cosa que te pide.

La clave se queda en tu ordenador, en `~/.claude/settings.json`, con permisos
de solo lectura para ti. **No se escribe en el repositorio**, no se sube a
ningún sitio y no se comparte con nadie. Si alguien te la pide por el chat,
no se la pases: es como la contraseña del banco.

### La otra forma

Si prefieres que lo haga Claude Code:

```bash
cd ~/pungitore-workspace
claude
```

y dentro del chat escribe:

```
instala y configura este repo
```

Los dos caminos hacen lo mismo.

## 4. Empezar

Abre una terminal en la carpeta donde tengas tus proyectos y escribe:

```bash
claude
```

Estos son los comandos que vas a usar:

| Comando | Qué hace |
|---|---|
| `/pungitore-core:start` | Dónde estamos y qué toca ahora |
| `/pungitore-core:next` | La única acción siguiente. Una sola. |
| `/pungitore-core:status` | Cómo va la cosa, sin consejos |
| `/pungitore-core:hard-rules` | Qué reglas están puestas y cómo se quitan |
| `/pungitore-core:update` | Actualiza el workflow ahora mismo |

Y el modelo, con un comando propio:

```bash
cc          # el perfil de siempre (Flash, lo barato)
cc m3       # el día a día
cc m4       # lo difícil: arquitectura y bugs tenaces
cc list     # ver todos los perfiles
```

---

# Windows

Lo mismo, en PowerShell. Los pasos son los mismos con otro nombre de comando.

## 1. Instalar Git para Windows

**Esto no es opcional.** Las reglas del workflow son scripts de bash, y sin
Git Bash no hay bash y no hay reglas. El instalador de abajo te lo ofrece él
mismo, pero si quieres hacerlo antes:

```powershell
winget install --id Git.Git -e
```

## 2. Instalar Claude Code

Abre **PowerShell** (busca "PowerShell" en el menú de inicio) y copia:

```powershell
irm https://claude.ai/install.ps1 | iex
```

Comprueba que funciona:

```powershell
claude --version
```

## 3. Copiar el workflow

```powershell
git clone https://github.com/1Samuel7/pungitore-workspace.git $HOME\pungitore-workspace
cd $HOME\pungitore-workspace
```

## 4. Instalar y configurar

```powershell
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1
```

También te pide **la clave del plan**, y también va a instalar lo que falte:
Node.js, Python y Git para Windows (con `winget`). Si prefieres que lo decida
él solo, añade `-Yes`:

```powershell
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1 -Yes
```

La clave se queda en `%USERPROFILE%\.claude\settings.json`. **No se escribe en
el repositorio** y no se comparte con nadie.

### La otra forma

```powershell
cd $HOME\pungitore-workspace
claude
```

y dentro del chat:

```
instala y=configura este repo
```

## 5. Empezar

```powershell
cd Documentos\MisProyectos
claude
```

Los comandos son los mismos (`/pungitore-core:start`, `/next`, `/update`…), y
el lanzador de modelos también:

```powershell
cc          # el perfil de siempre
cc m3       # el día a día
cc m4       # lo difícil
cc list     # ver todos los perfiles
```

---

## Probarlo sin miedo (Windows)

Si quieres ver la instalación completa en un Windows sin tocar el tuyo,
Windows Sandbox abre un Windows desechable en veinte segundos, con el
repositorio dentro y el instalador esperando:

1. Ten el repositorio en `Descargas\pungitore-workspace` (o edita la ruta en
   `windows-sandbox\WindowsSandbox.wsb`).
2. Doble clic en `windows-sandbox\WindowsSandbox.wsb`.
3. Cuando abra, se instala solo. Escribe la clave cuando la pida.
4. Cuando termines, cierra la ventana: no queda nada en tu Windows.

Hace falta Windows 10 u 11 Pro, Enterprise o Education; la edición Home no
lo tiene. Lo que hay que mirar está en `windows-sandbox\README.md`.

---

## Las actualizaciones

**No hay que hacer nada.** Cuando abres una sesión, el workflow mira si hay
una versión nueva en el repositorio y, si la hay, la instala. Se aplica del
todo la próxima vez que reinicies Claude Code.

Para forzarlo en un momento:

```bash
claude
/pungitore-core:update
```

---

## Lo que se instala en tu ordenador

Para que sepas qué hay en tu casa:

| Dónde (Linux) | Dónde (Windows) | Qué es |
|---|---|---|
| `~/.claude/plugins/` | `%USERPROFILE%\.claude\plugins\` | Los plugins del workflow |
| `~/.claude/rules/` | `%USERPROFILE%\.claude\rules\` | Las reglas: el ciclo de trabajo, el git, la verificación, las tareas |
| `~/.claude/settings.json` | `%USERPROFILE%\.claude\settings.json` | Tus ajustes y la clave del plan |
| `~/.claude/profiles.json` | `%USERPROFILE%\.claude\profiles.json` | Los perfiles de modelo |
| junto a `claude` | junto a `claude` | El comando `cc` |
| `~/.local/share/pungitore/` | `%LOCALAPPDATA%\Pungitore\` | El proxy local del plan |
| `~/.config/systemd/user/claude-proxy.service` | tarea programada "Pungitore Proxy" | Lo que arranca el proxy |

El script guarda una copia de lo que había antes de cambiarlo, con la fecha en
el nombre (`settings.json.bak-20261228-101500`).

### Qué es el proxy

El plan MiniMax, de vez en cuando, rechaza una combinación de palabras que
Claude Code manda sin querer. El proxy es un intermediario que la cambia por
otra del mismo sentido y sigue. Sin él, algunas sesiones se cortan a mitad.

No manda nada a ningún sitio: el proxy habla con el gateway de MiniMax y ya.

---

## Si algo falla

**"claude: command not found"**
Cierra la terminal y ábrela otra vez. En Linux:
`export PATH="$HOME/.local/bin:$PATH"` y añade esa línea a `~/.bashrc`.
En Windows, vuelve a abrir PowerShell.

**El proxy no arranca**
Linux:
```bash
systemctl --user status claude-proxy
journalctl --user -u claude-proxy -n 20
```
Windows:
```powershell
Get-ScheduledTask -TaskName 'Pungitore Proxy' | Get-ScheduledTaskInfo
```

**"no such command /pungitore-core:start"**
El plugin no está instalado. Vuelve a pasar el instalador, y reinicia
Claude Code.

**En Windows, una regla no corta nada**
Es que no hay Git Bash. Instálalo con `winget install --id Git.Git -e`,
reinicia la terminal y vuelve a pasar el instalador.

**Claude Code se corta a mitad de una respuesta**
Probablemente es el proxy. Prueba sin él: `./install-workflow.sh --no-proxy`
(Linux) o `.\install-workflow.ps1 -NoProxy` (Windows), y vuelve a pasar la
clave.

**Quiero quitarlo**
Linux:
```bash
claude plugin disable pungitore-core@pungitore-workspace
claude plugin disable pungitore-learning@pungitore-workspace
rm ~/.claude/rules/pungitore-*.md ~/.claude/rules/git-workflow.md
systemctl --user disable --now claude-proxy
```
Windows:
```powershell
claude plugin disable pungitore-core@pungitore-workspace
claude plugin disable pungitore-learning@pungitore-workspace
Remove-Item $HOME\.claude\rules\pungitore-*.md, $HOME\.claude\rules\git-workflow.md
Unregister-ScheduledTask -TaskName 'Pungitore Proxy' -Confirm:$false
```

---

## Una nota sobre el repositorio

El workflow vive en un repositorio público de GitHub. Todo lo que hay en él
es de Marcos y se puede leer. La clave del plan **no** está ahí, y no debe
llegar nunca: ni con un `git commit`, ni con una nota, ni con un mensaje.
