# Cómo probar cosas en Windows

Hay dos caminos, y ninguno de los dos está de sobra:

| Camino | Qué es | Cuándo |
|---|---|---|
| **Actions en `windows-latest`** | Una máquina Windows real, limpia, que arranca en cada push | Es la prueba. Si el código de Windows está roto, el push lo dice. |
| **Windows Sandbox** | Un Windows de usar y tirar, dentro del Windows de la casa | Cuando la prueba necesita una pantalla: un instalador, un antivirus, un aviso de UAC, winget preguntando. |

La razón de que haga falta el segundo es que **la CI no ve lo que ve una
persona**. En esta repo, la CI encontró cuatro fallos que leyendo el código
no se veían (el instalador oficial de Claude Code chocaba con una variable,
`claude` no quedaba en el PATH, los ajustes no se podían leer por una
clave repetida con dos mayúsculas, y el key de prueba aparecía en el propio
workflow). Ninguno de esos lo habría encontrado un `read -r`.

## El camino automático: Actions

El workflow vive en `.github/workflows/windows-install.yml`. Hace tres
cosas, en este orden:

1. **Instala de verdad**: `./install-workflow.ps1 -Key ... -Yes`, el mismo
   guion que corre la persona. Nada está simulado.
2. **Repite la instalación por el camino del asistente**, que es el que
   usa la familia: el paquete se arma igual que en la release y el
   asistente corre contra él.
3. **Dice qué quedó en la máquina**: `.github/workflows/check-windows.ps1`
   mira lo que hay y falla si falta algo.

Las tres cosas son necesarias por separado: el paso 1 prueba el instalador,
el paso 2 prueba el camino del asistente, y el paso 3 es el que dice si
sirvió. Un workflow que solo instala no prueba nada.

### Lo que hay que mirar cuando falla

El `check-windows.ps1` es una lista de afirmaciones sobre la máquina
final. Cuando una falla, la línea dice qué se esperaba y qué se encontró.
Lo que más se repite:

- **La clave de prueba está en el repositorio.** La clave del workflow se
  arma con `github.run_id` a propósito: si aparece en un `grep` del
  repositorio, es que alguien la escribió en un archivo.
- **`claude` no se encuentra.** El instalador oficial en Windows no se
  Adds-to-PATH. El check lo busca también por ruta completa.
- **`ConvertFrom-Json` se niega.** Un JSON con dos claves que solo se
  diferencian en las mayúsculas no se puede leer en PowerShell.

## El camino de mano: Sandbox

`windows-sandbox/WindowsSandbox.wsb` es la configuración de un Windows
desechable:

```xml
<Configuration>
  <MappedFolders>
    <MappedFolder>
      <HostFolder>C:\...\pungitore-workspace</HostFolder>
      <SandboxFolder>C:\pungitore-workspace</SandboxFolder>
      <ReadOnly>false</ReadOnly>
    </MappedFolder>
  </MappedFolders>
  <LogonCommand>
    <Command>cmd.exe /k "powershell -ExecutionPolicy Bypass -File C:\pungitore-workspace\install-workflow.ps1"</Command>
  </LogonCommand>
</Configuration>
```

Requisitos: Windows 10 u 11 **Pro, Enterprise o Education**. En la edición
Home no existe Sandbox, y no hay sustituto: el problema de las máquinas
virtuales es que necesita Hyper-V, que en Home tampoco está.

Para usarlo:

1. Copia el `.wsb` a un lugar y corrige la `<HostFolder>` (la ruta donde
   está tu repo en la máquina real).
2. Doble clic en el `.wsb`.
3. Windows abre una ventana nueva: es un Windows aparte, con su disco
   aparte. Lo que hagas ahí **no toca** tu Windows de verdad.
4. Al terminar, cierra la ventana: se tira todo.

El `LogonCommand` es lo que corre al entrar. Ahí se pone el guion que se
quiere probar.

## Cómo llevar esto a otro repositorio

El kit vive en `tools/windows-test-kit/` y hay un guion que lo instala:

```bash
bash scripts/windows-test-kit.sh /ruta/al/otro/repositorio
```

El guion pregunta (o recibe por parámetro) el comando que hay que correr en
Windows y deja en el repositorio de destino:

- `.github/workflows/windows-check.yml` — el workflow, con el comando
  puesto.
- `.github/workflows/check-windows.ps1` — el verificador genérico.
- `windows-check.json` — la lista de lo que hay que comprobar en esa
  máquina: comandos que deben salir con 0, rutas que deben existir,
  archivos que deben contener un texto.
- `windows-sandbox/WindowsSandbox.wsb` — el Sandbox, con el comando
  puesto.

Después, el `windows-check.json` se rellena con lo que ese repositorio
necesite. Un ejemplo mínimo:

```json
{
  "commands": ["node --version", "python --version"],
  "paths": ["C:\\Users\\runneradmin\\.claude\\settings.json"],
  "contains": [
    { "path": "C:\\Users\\runneradmin\\.claude\\settings.json", "text": "ANTHROPIC_API_KEY" }
  ]
}
```

El verificador genérico es una lista de afirmaciones: cada comando tiene
que salir con 0, cada ruta tiene que existir, y cada archivo tiene que
contener su texto. Sale con 1 en cuanto una afirmación falla, y dice
cuál.

### Lo que el kit no trae

- **La máquina virtual.** El Sandbox es de Windows, se abre con doble clic
  y se tira cerrándolo. Una VM de verdad (VirtualBox, QEMU) pesa más de
  lo que aporta aquí.
- **Los secretos.** El kit no sabe de claves. Si el comando necesita una,
  que la lea del entorno, como hace esta repo con `PUNGITORE_API_KEY`.
- **El `.exe` de la familia.** Eso es de esta repo; el kit es genérico.
