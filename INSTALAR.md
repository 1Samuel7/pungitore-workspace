# Instalar el workflow

Esto es el modo de trabajar de Marcos, en tu ordenador. Claude Code deja de
ser un chat y pasa a ser una herramienta con un proceso: unas reglas, unos
comandos y unas cuatro prohibiciones que no se pueden saltar.

No hace falta que sepas de git, ni de Claude Code, ni nada. Si copias y pegas
los bloques de abajo, queda.

---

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

---

## 2. Copiar el workflow

```bash
git clone https://github.com/1Samuel7/pungitore-workspace.git ~/pungitore-workspace
cd ~/pungitore-workspace
```

Si `git` no está, en Fedora: `sudo dnf install git`. En Ubuntu:
`sudo apt install git`.

---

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

---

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

| Dónde | Qué es |
|---|---|
| `~/.claude/plugins/` | Los plugins del workflow |
| `~/.claude/rules/` | Las reglas: el ciclo de trabajo, el git, la verificación, las tareas |
| `~/.claude/settings.json` | Tus ajustes y la clave del plan (permisos 600) |
| `~/.claude/profiles.json` | Los perfiles de modelo |
| `~/.local/bin/cc` | El comando `cc` |
| `~/.local/share/pungitore/` | El proxy local del plan |
| `~/.config/systemd/user/claude-proxy.service` | La unidad que arranca el proxy |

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
Cierra la terminal y ábrela otra vez. Si sigue igual:
`export PATH="$HOME/.local/bin:$PATH"` y añade esa línea a `~/.bashrc`.

**El proxy no arranca**
```bash
systemctl --user status claude-proxy
journalctl --user -u claude-proxy -n 20
```

**"no such command /pungitore-core:start"**
El plugin no está instalado. Vuelve a `./install-workflow.sh`, y reinicia
Claude Code.

**Claude Code se corta a mitad de una respuesta**
Probablemente es el proxy. Prueba sin él:
`./install-workflow.sh --no-proxy` y vuelve a pasar la clave.

**Quiero quitarlo**
```bash
claude plugin disable pungitore-core@pungitore-workspace
claude plugin disable pungitore-learning@pungitore-workspace
rm ~/.claude/rules/pungitore-*.md ~/.claude/rules/git-workflow.md
systemctl --user disable --now claude-proxy
```

---

## Una nota sobre el repositorio

El workflow vive en un repositorio público de GitHub. Todo lo que hay en él
es de Marcos y se puede leer. La clave del plan **no** está ahí, y no debe
llegar nunca: ni con un `git commit`, ni con una nota, ni con un mensaje.
