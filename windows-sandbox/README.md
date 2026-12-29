# El sandbox de Windows

Un Windows de mentira, para probar el workflow sin tocar el Windows de
verdad. Cuando cierras la ventana, no queda nada: ni los plugins, ni los
ajustes, ni la clave.

Es la prueba a mano. La automática es otra: el workflow
`.github/workflows/windows-install.yml` corre el mismo instalador en cada
push y dice qué quedó en la máquina. Esta es para cuando quieres verlo con
tus ojos, una vez, en un Windows de escritorio.

## Qué hace falta

- **Windows 10 u 11 Pro, Enterprise o Education.** La edición Home no tiene
  Windows Sandbox. Se comprueba en *Configuración → Sistema → Acerca de →
  Especificaciones de Windows → Edición*. Si pone Home, esto no va: el
  camino es el CI, o instalar Windows Sandbox a mano.
- **Que la virtualización esté activada** en la BIOS. En la mayoría ya lo
  está; si el doble clic no abre nada, mira la virtualization en la BIOS.

## Cómo se usa

1. **Ten el repositorio en tu ordenador**, en `Descargas\pungitore-workspace`:

   ```powershell
   git clone https://github.com/1Samuel7/pungitore-workspace.git $HOME\Downloads\pungitore-workspace
   ```

   Si lo tienes en otro sitio, edita la línea `HostFolder` del
   `WindowsSandbox.wsb` antes de continuar.

2. **Doble clic en `WindowsSandbox.wsb`.** Se abre una ventana de Windows
   dentro de la de verdad. Tarda unos veinte segundos.

3. **Al entrar, se instala solo.** Se abre una consola y empieza el
   instalador. Te va a pedir **la clave del plan** (la tiene Marcos).

4. **Cuando termine, prueba una sesión.** En la consola:

   ```powershell
   cd C:\pungitore-workspace
   claude
   ```

   Y dentro:

   ```
   /pungitore-core:start
   ```

5. **Cierra la ventana del sandbox.** No queda nada de esto en tu Windows.

## Qué mirar

| Qué | Cómo se sabe que está bien |
|---|---|
| Los plugins | `claude plugin list` muestra `pungitore-core` y `pungitore-learning` |
| Las reglas | `dir $HOME\.claude\rules` muestra los cuatro `.md` |
| La clave | `notepad $HOME\.claude\settings.json` la tiene, y no está en el repositorio |
| El lanzador | `cc list` muestra los perfiles de modelo |
| El proxy | la tarea "Pungitore Proxy" está en *Programador de tareas* |
| Las actualizaciones | al abrir una sesión, el workflow mira si hay versión nueva |

## Si algo falla

Anota lo que sale en la consola — el texto exacto — y escríbele a Marcos.
Un Windows desechable se puede volver a abrir en veinte segundos, y el
error de verdad se ve mejor que en una máquina de la familia.
