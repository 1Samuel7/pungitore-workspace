// test-mod.mjs — runs the Pungitore mods against a mock Herdr.
//
// The panel is the one component that talks to a host API nothing else in the
// repository can check. A missing pair of parentheses on a style method —
// `div().flex_none.text_size(11)` instead of `div().flex_none().text_size(11)` —
// is not a syntax error: it fails only when the view re-renders with real
// data, inside Herdr, with no stack trace on screen.
//
// The mock below refuses to be used that way. Every style method it hands out
// is callable and nothing else: reading another method off one throws the same
// "not a function" the host reports. So the mistake that only shows up in
// Herdr fails here instead.
//
// Run it: node plugins/pungitore-herdr/scripts/test-mod.mjs

import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODS = join(HERE, "..", "mods");

// The repository itself: the menu is checked against what this repository
// holds, so the names in it cannot go stale behind the panel.
const REPO = join(HERE, "..", "..", "..");

// The menu that travels with the mod: the file the panel reads. It is read
// here and not imported, so a menu that is missing is a failing check and
// not a crash of the suite.
let MENU = "";
try {
  MENU = readFileSync(join(MODS, "herdr-pungitore", "menu.json"), "utf8");
} catch {
  MENU = "";
}

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// --- the mock host ---------------------------------------------------------

const STYLE_METHODS = [
  "size", "size_full", "flex", "flex_none", "flex_1", "rounded", "rounded_full", "bg",
  "h_full", "max_h", "max_w", "min_w", "w_full",
  "text_size", "text_color", "font_semibold", "font_medium", "font_bold", "truncate",
  "min_w", "min_h", "gap", "px", "py", "pb", "pt", "pl", "pr", "p", "h", "w", "items_center",
  "justify_between", "justify_end", "justify_center", "w_full", "children",
  "child", "id", "cursor_pointer", "hover", "on_click", "when",
  "overflow_y_scrollbar", "overflow_x_scrollbar", "border", "border_1", "border_2", "border_color",
  "border_t", "border_b", "border_l",
  "track_focus", "track_scroll", "on_key_down", "on_mouse_down", "on_mouse_up",
  "on_mouse_move", "on_hover", "on_size_change", "on_scroll_wheel", "opacity", "spin",
  "absolute", "relative", "top", "bottom", "left", "right", "mt", "mr", "mx",
  "self_start", "tooltip", "mode", "flex_auto", "flex_initial",
  "content", "trigger", "open_delay", "close_delay", "anchor",
  "items_start", "loop", "transition", "text_center", "overflow_hidden", "flex_grow",
  "on_window_mouse_move", "on_pinch",
];

const TEXT = []; // every string the view would show
const CLICKS = []; // every click handler the view installed
const CLICK_IDS = []; // the id of the element each handler belongs to
const COLORS = []; // every colour the view would paint with
const TOOLTIPS = []; // every tooltip the view hung on an element
const HOVERS = []; // every HoverCard's open delay, by the card's id
const UPS = []; // every mouse-up handler the view installed
const UP_IDS = []; // the id of the element each one belongs to
const HOVERED = []; // every hover handler the view installed
const HOVER_IDS = []; // the id of the element each one belongs to
const IMAGES = []; // every image the view asked for
const PAINTS = []; // every path the view painted

// The handler of the button with that id, from that point on. A mod that
// draws the same button twice (in two dialogs, say) is told apart by where
// its handlers begin.
function handlerFor(id, from = 0) {
  for (let i = from; i < CLICKS.length; i++) if (CLICK_IDS[i] === id) return CLICKS[i];
  return null;
}

// The handler of the last render that had one: the ids are the same in
// every render of a dialog, so the first match belongs to an older one.
function handlerForLast(id) {
  for (let i = CLICKS.length - 1; i >= 0; i--) if (CLICK_IDS[i] === id) return CLICKS[i];
  return null;
}

// The handler of the last mouse-up on the element with that id.
function upForLast(id) {
  for (let i = UPS.length - 1; i >= 0; i--) if (UP_IDS[i] === id) return UPS[i];
  return null;
}

// An element: callable to continue the chain, and readable for its methods.
// Anything else is the mistake this test exists to catch.
function element(label, initialId = null) {
  // The id the element was given, if any: it says which button a handler
  // belongs to.
  let currentId = initialId;
  const target = function () {
    return proxy;
  };
  const proxy = new Proxy(target, {
    get(_t, prop) {
      if (typeof prop !== "string") return undefined;
      if (prop === "then" || prop === "toJSON" || prop === Symbol.toPrimitive) return undefined;
      if (!STYLE_METHODS.includes(prop)) {
        throw new TypeError(`${label}.${prop} is not a function`);
      }
      if (prop === "id") {
        return (value) => {
          currentId = String(value);
          return proxy;
        };
      }
      if (prop === "child" || prop === "children") {
        return (...args) => {
          for (const arg of args) {
            if (typeof arg === "string" || typeof arg === "number") TEXT.push(String(arg));
          }
          return proxy;
        };
      }
      if (prop === "when") {
        return (condition, branch) => (condition ? branch(proxy) : proxy);
      }
      if (prop === "hover") {
        return (declare) => {
          declare(proxy);
          return proxy;
        };
      }
      if (prop === "on_click") {
        return (handler) => {
          CLICKS.push(handler);
          CLICK_IDS.push(currentId);
          return proxy;
        };
      }
      if (prop === "tooltip") {
        return (text) => {
          TOOLTIPS.push({ id: currentId, text: String(text) });
          return proxy;
        };
      }
      if (prop === "open_delay") {
        return (ms) => {
          HOVERS.push({ id: currentId, ms });
          return proxy;
        };
      }
      if (prop === "close_delay") {
        return (ms) => {
          const card = [...HOVERS].reverse().find((h) => h.id === currentId);
          if (card) card.close = ms;
          return proxy;
        };
      }
      if (prop === "anchor") {
        return (value) => {
          const card = [...HOVERS].reverse().find((h) => h.id === currentId);
          if (card) card.anchor = String(value);
          return proxy;
        };
      }
      if (prop === "on_mouse_up") {
        return (_button, handler) => {
          UPS.push(handler);
          UP_IDS.push(currentId);
          return proxy;
        };
      }
      if (prop === "on_hover") {
        return (handler) => {
          HOVERED.push(handler);
          HOVER_IDS.push(currentId);
          return proxy;
        };
      }
      if (prop === "bg" || prop === "text_color") {
        return (value) => {
          COLORS.push({ prop, value });
          return proxy;
        };
      }
      return () => proxy;
    },
  });
  return proxy;
}

const calls = { exec: [], run: [], notify: [], read: [], readOn: [], overlays: [], closed: [], writes: [], clones: [], files: [], clipboard: [], hc: [], picked: [], spawns: [], timers: [] };

// The list of the person's repositories, as `gh` would answer it. The picker
// reads it and nothing else: the list comes from gh, not from an API of our
// own.
const GH_LIST = JSON.stringify([
  { name: "a-project", visibility: "PRIVATE", primaryLanguage: { name: "Shell" }, pushedAt: "2026-12-23T02:45:58Z", url: "https://github.com/1Samuel7/a-project" },
  { name: "another-project", visibility: "PRIVATE", primaryLanguage: null, pushedAt: "2026-12-23T01:13:02Z", url: "https://github.com/1Samuel7/another-project" },
  { name: "pungitore-workspace", visibility: "PRIVATE", primaryLanguage: { name: "JavaScript" }, pushedAt: "2026-12-19T03:39:17Z", url: "https://github.com/1Samuel7/pungitore-workspace" },
  { name: "a-third-project", visibility: "PRIVATE", primaryLanguage: { name: "HTML" }, pushedAt: "2026-12-14T12:42:59Z", url: "https://github.com/1Samuel7/a-third-project" },
]);

// Whether gh can answer. The test makes it go quiet to see what the picker
// says when it cannot.
let ghFails = false;

// Whether the menu that travels with the mod is there. The test takes it
// away to see what the Pungitore panel says when there is nothing to read.
let menuMissing = false;

// What the shared script answers when it cannot do its work: the test makes
// it say "there is no gh here" to see what the picker says about that.
let placeFails = null;

// Whether the other machine is there. The test takes it away to see what the
// picker says when it is not.
let desktopAway = false;

// Whether the mock's host makes the space a mod asks for, as Herdr makes
// it: the app knows about it from then on. The picker tests above want a
// world where the space is not there yet — they put the spaces they need
// there by hand — so the test says when the mock makes one.
let makesSpaces = false;

// The folder the system's picker gives back. The test sets it to null to see
// what the picker does when the person closes the picker without choosing.
let pickedFolder = "/home/u/picked";

// The ids the mock gives the spaces it makes.
let madeSpaces = 0;

// The space the window is showing. Its folder is where its *next* terminal
// starts, and it is not where the work is: the terminal sits in /repo/src,
// and the repository's TODO.md is at /repo.
const spaces = [
  {
    id: "s1", name: "PungitorePlugin", folder: "/stale", machine: null,
    branch: "main", active: true, tabs: [{ id: "t1", name: "Claude", active: true }],
  },
  {
    id: "s2", name: "Other", folder: "/other", machine: null,
    branch: "dev", active: false, tabs: [{ id: "t2", name: "Claude", active: true }],
  },
];

const agents = [{ address: "t1", space: "s1", status: "working", title: "~/repo", app: "claude-code" }];

// The terminals the core knows about: the address, the title the program set
// and the folder it sits in.
const terminals = [
  { address: "t1", title: "Claude Code", cwd: "/repo/src", foreground: { cwd: "/repo/src" } },
  { address: "t2", title: "person@machine:/tmp", cwd: "/tmp", foreground: { cwd: "/tmp" } },
];

const panes = [
  {
    pane: "p1", tab: "t1", terminal: "t1", cwd: "/repo/src", branch: "main", focused: true, status: "working",
    title: "Claude Code", program: { name: "Claude Code", agent: true, shell: false, icon: null, tint: true },
  },
  { pane: "p2", tab: "t2", terminal: "t2", cwd: "/other", branch: "dev", focused: false, status: "idle" },
  {
    pane: "p3", tab: "t1", terminal: "t2", cwd: "/tmp", branch: "main", focused: false, status: null,
    title: "person@machine:/tmp", program: { name: "zsh", agent: false, shell: true, icon: null, tint: true },
  },
];

const focus = { space: "s1", tab: "t1", pane: "p1", terminal: "t1", cwd: "/repo/src", shown: null, agent: null };

// The repositories the mock machine holds. What git answers about a folder:
// the checkout it stands in, the repository's own .git folder (which its
// worktrees share), and the remote that names it. A folder that is not in
// here is not a repository at all.
const REPOS = {
  "/repo/src": {
    top: "/repo",
    common: "/repo/.git",
    remote: "https://github.com/1Samuel7/pungitore-workspace.git",
  },
  // A worktree of the same repository: its own folder, the repository's .git.
  "/repo-feature": {
    top: "/repo-feature",
    common: "/repo/.git",
    remote: "https://github.com/1Samuel7/pungitore-workspace.git",
  },
  "/home/u/Downloads/PROJECTS/PungitoreWorkspace": {
    top: "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
    common: "/home/u/Downloads/PROJECTS/PungitoreWorkspace/.git",
    remote: "https://github.com/1Samuel7/pungitore-workspace.git",
  },
  "/home/u/Downloads/PROJECTS/another-project/src": {
    top: "/home/u/Downloads/PROJECTS/another-project",
    common: "/home/u/Downloads/PROJECTS/another-project/.git",
    remote: "https://github.com/1Samuel7/another-project.git",
  },
  // A checkout whose Look File is the project's own. The space works in a
  // folder inside it: the Look File is at the root of the checkout.
  "/repo-look/src": {
    top: "/repo-look",
    common: "/repo-look/.git",
    remote: "https://github.com/1Samuel7/another-project.git",
  },
  // A worktree of that checkout, on a branch that carries another Look
  // File: its own root, the repository's .git.
  "/repo-look-branch/src": {
    top: "/repo-look-branch",
    common: "/repo-look/.git",
    remote: "https://github.com/1Samuel7/another-project.git",
  },
  // A checkout whose Look File cannot be parsed.
  "/repo-broken": {
    top: "/repo-broken",
    common: "/repo-broken/.git",
    remote: "https://github.com/1Samuel7/another-project.git",
  },
  // A checkout whose Look File cannot be read.
  "/repo-unreadable": {
    top: "/repo-unreadable",
    common: "/repo-unreadable/.git",
    remote: "https://github.com/1Samuel7/another-project.git",
  },
  // A checkout with no Look File at all.
  "/repo-plain": {
    top: "/repo-plain",
    common: "/repo-plain/.git",
    remote: "https://github.com/1Samuel7/another-project.git",
  },
  // "/folder-look" is in no REPOS on purpose: it is a folder that is not a
  // repository, and its Look File lives in the folder itself.
  // A checkout on the other machine.
  "/home/u/PROJECTS/a-project": {
    top: "/home/u/PROJECTS/a-project",
    common: "/home/u/PROJECTS/a-project/.git",
    remote: "https://github.com/1Samuel7/a-project.git",
  },
  // The same repository, checked out in the projects root of the other
  // machine: the machine the picker opens it on.
  "/home/u/Downloads/PROJECTS/PungitoreWorkspace": {
    top: "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
    common: "/home/u/Downloads/PROJECTS/PungitoreWorkspace/.git",
    remote: "https://github.com/1Samuel7/pungitore-workspace.git",
  },
};

// The Look File of a project: `.pungitore/look.json` at the root of the
// checkout, holding the colour and the icon the project wears. A root
// that is not in here has no Look File.
const LOOKS = {
  "/repo-look/.pungitore/look.json": '{"color":"#c060d8","icon":"🚀"}',
  "/repo-look-branch/.pungitore/look.json": '{"color":"#5b8def","icon":"svg:server"}',
  // A file that cannot be parsed.
  "/repo-broken/.pungitore/look.json": '{"color":"#c060d8", "icon":',
  // The Look File of a folder that is not a repository: it lives in the
  // folder itself.
  "/folder-look/.pungitore/look.json": '{"color":"#b0895c","icon":"📦"}',
  "/home/u/PROJECTS/a-project/.pungitore/look.json": '{"color":"#d9649a","icon":"🌊"}',
};

// The Look Files that cannot be read: the cat fails on them.
const UNREADABLE = new Set(["/repo-unreadable/.pungitore/look.json"]);

// The files on the mock machine's disk. The Look Files start here; what a
// mod writes joins them, so the file is read back as it was left.
const fileStore = { ...LOOKS };

// The layout tree, as the app hands it over: the pane's frame and where its
// header sits.
const layout = {
  id: "root",
  type: "row",
  children: [
    {
      id: "main",
      type: "block",
      content: {
        tab: "active",
        pane: { header: { position: "top", height: 30 }, background: "background" },
      },
    },
  ],
};

// What an overlay is opened with, set by the test before a mod is initialised.
let overlayProps = {};

// Whether `herdr-app check` is what loaded the mod.
let isChecking = false;

// The shared store the mods read and write. The quick to-dos live here, under
// the id of the space they belong to.
const store = {
  "space.colors": { s1: "#22a99a", s2: "#e3814f" },
  "herdr.notes": { global: [], spaces: { s1: [{ id: "q1", text: "Quick thing", done: false }] } },
};

const theme = {
  surface: "#111", foreground: "#eee", muted: "#999", dim: "#666",
  accent: "#0af", hover: "#222", working: "#fa0", blocked: "#f00",
  done: "#0f0", idle: "#888", unknown: "#777",
  solid: "#0af", solid_foreground: "#fff", raised: "#222", input: "#333",
  popover: "#111", background: "#000",
  chrome: "#181818", selected: "#242424", border: "#2a2a2a",
};

// The pid of the core the mock Herdr is talking to. A core that was started
// again has a new one, and that is how the sessions mod tells a terminal that
// was lost from one whose conversation was closed on purpose.
let corePid = 4242;


// Where the mock machine says a repository is: the checkout it already had in
// its projects root, the checkout an open space stands in, the clone it would
// make, or the folder that is taken by something else.
//
// The script is asked twice: `--find` only looks and says "missing" when the
// repository is not here, and `--start` begins the clone and lets it go on.
//
// The mock machine holds a-project and pungitore-workspace in its projects
// root; another-project is not there yet.
function placeOutput(mode, repo, options, folders = []) {
  const name = String(repo ?? "").split("/").pop();
  const root = "/home/u/Downloads/PROJECTS";
  const held = name === "a-project" || name === "pungitore-workspace";
  if (mode === "--clone") return `folder\t${root}/${name}\n`;
  // Where the repository will land, and how big it is on GitHub: the bar
  // that follows the clone needs both.
  if (mode === "--where") return `where\t${root}/${name}\t4194304\n`;
  if (String(name).toLowerCase() === "a-third-project") return `taken\t${root}/${name}\n`;
  // The projects root comes first: it is the one the repository belongs to.
  if (name === "a-project") return `folder\t${root}/a-project\n`;
  if (name === "pungitore-workspace") return `folder\t${root}/PungitoreWorkspace\n`;
  // It is not in the projects root: an open space that stands in the
  // checkout is the checkout.
  for (const f of folders) {
    if (f.endsWith(`/${name}`) || f.includes(`/${name}/`)) return `folder\t${f}\n`;
  }
  // It is nowhere: it has to be cloned.
  return "missing\n";
}

// The clones that are running on the mock machine: how much each one has
// written so far.
const cloneBytes = new Map();

const mockHerdr = {
  spaces: () => spaces,
  // The machines Herdr knows: this computer and the desktop.
  machines: () => [
    { name: null, layout: "ready" },
    { name: "desktop", layout: desktopAway ? "unavailable" : "ready" },
  ],
  agents: () => agents,
  panes: () => panes,
  terminals: () => terminals,
  layout: () => layout,
  focused: () => focus,
  props: () => overlayProps,
  window: () => ({ active: true, platform: "linux" }),
  settings: () => ({ zoom: 1 }),
  themes: () => [
    { name: "atom-one-dark", colors: { background: "#111", foreground: "#eee" } },
    { name: "tron-blue", colors: { background: "#000", foreground: "#fff" } },
  ],
  // The core's own commands: the list of machines, as the sidebar asks for it.
  hc: async (args) => {
    calls.hc.push(args);
    // The pid of the core: the sessions mod asks for it, and a core that was
    // started again has a new one.
    if (args?.[0] === "server" && args?.[1] === "status") {
      return { code: 0, stdout: JSON.stringify({ pid: corePid }), stderr: "" };
    }
    return { code: 0, stdout: JSON.stringify({ machines: [] }), stderr: "" };
  },
  // Watching a folder on this computer: it never changes in the mock.
  watchFolder: () => new Promise(() => {}),
  shared: (key) => store[key],
  setShared: (key, value) => {
    calls.writes.push({ key, value });
    store[key] = value;
    return null;
  },
  theme: () => theme,
  checking: () => isChecking,
  home: () => "/home/u",
  appHome: () => "/home/u/.config/herdr-app",
  // The system's own folder picker. It opens the folders of this computer
  // only, and the person can close it without choosing anything.
  pickFolder: async (options) => {
    calls.picked.push(options ?? null);
    return pickedFolder;
  },
  readTextFile: async (path, options) => {
    calls.read.push(path);
    calls.readOn.push(options?.on ?? null);
    // A file on the disk: the Look File of a project, or one a mod wrote.
    if (path in fileStore) return fileStore[path];
    // The menu that travels with the mod: the Pungitore panel reads it from
    // the mod's own folder in Herdr's app home.
    if (path === "/home/u/.config/herdr-app/mods/herdr-pungitore/menu.json") {
      return menuMissing ? null : MENU;
    }
    if (path === "/repo/TODO.md") {
      return (
        "# To-do\n\n" +
        "- [ ] First to-do\n" +
        "  → Second to-do\n" +
        "- [ ] Second to-do\n" +
        "- [ ] Lone star\n"
      );
    }
    if (path === "/other/TODO.md") {
      return "# To-do\n\n- [ ] Third to-do\n";
    }
    // The sandbox script and the settings layer it travels with. They are
    // installed next to the dialog, and the dialog reads them by their text.
    if (path === "/home/u/.config/herdr-app/mods/pungitore-confirm/sandbox.sh") {
      return "#!/usr/bin/env bash\n# the script\n";
    }
    if (path === "/home/u/.config/herdr-app/mods/pungitore-confirm/sandbox.json") {
      return '{"sandbox":{"enabled":true,"failIfUnavailable":true,"autoAllowBashIfSandboxed":true}}';
    }
    return null;
  },
  // Herdr writes a file only if it still holds what was read: null creates
  // it. A file that moved under the hand is refused.
  writeTextFile: async (path, text, expected) => {
    calls.files.push({ path, text, expected });
    const current = path in fileStore ? fileStore[path] : null;
    if (current !== expected) {
      const err = new Error(`the file changed under the hand: ${path}`);
      err.code = "ESTALE";
      throw err;
    }
    fileStore[path] = text;
    return null;
  },
  exec: async (command, args, options) => {
    calls.exec.push({ command, args, options });
    if (command === "bash" && (args ?? []).some((a) => String(a).endsWith("todo.sh"))) {
      // The to-do tool: it writes the file and says nothing.
      return { code: 0, stdout: "", stderr: "" };
    }
    if (command === "git") {
      // What git answers about a folder: the checkout it stands in, the
      // repository's own .git folder, the remote that names it, the branch and
      // the counts. A folder that is not a repository says so.
      const repo = REPOS[options?.cwd];
      const notARepo = {
        code: 128,
        stdout: "",
        stderr: "fatal: not a git repository (or any of the parent directories): .git",
      };
      if ((args ?? []).includes("--show-toplevel")) {
        return repo ? { code: 0, stdout: `${repo.top}\n`, stderr: "" } : notARepo;
      }
      if ((args ?? []).includes("--git-common-dir")) {
        return repo ? { code: 0, stdout: `${repo.common}\n`, stderr: "" } : notARepo;
      }
      if ((args ?? []).includes("get-url")) {
        return repo?.remote
          ? { code: 0, stdout: `${repo.remote}\n`, stderr: "" }
          : { code: 1, stdout: "", stderr: "error: No such remote 'origin'" };
      }
      if ((args ?? []).includes("symbolic-ref")) {
        return { code: 0, stdout: "refs/heads/main\n", stderr: "" };
      }
      if ((args ?? []).includes("rev-list")) {
        return { code: 0, stdout: "0\t0\n", stderr: "" };
      }
      // Staging a file and committing it: what the Look dialog does when the
      // person asks for the commit.
      if ((args ?? []).includes("add")) {
        return { code: 0, stdout: "", stderr: "" };
      }
      if ((args ?? []).includes("commit")) {
        return { code: 0, stdout: "", stderr: "" };
      }
      return { code: 1, stdout: "", stderr: "unknown git command" };
    }
    if (command === "cat") {
      // The Look File of a project. A file that is not there, or one that
      // cannot be read, says so the way the shell does.
      const path = (args ?? [])[0];
      if (UNREADABLE.has(path)) {
        return { code: 1, stdout: "", stderr: `cat: ${path}: Permission denied` };
      }
      const content = fileStore[path];
      if (content === undefined) {
        return { code: 1, stdout: "", stderr: `cat: ${path}: No such file or directory` };
      }
      return { code: 0, stdout: content, stderr: "" };
    }
    if (command === "du") {
      // How much a clone has written so far.
      const path = (args ?? [])[1];
      const target = String(path).replace(/\/.git$/, "");
      const bytes = cloneBytes.get(target);
      if (bytes === undefined) return { code: 1, stdout: "", stderr: `du: cannot access '${path}'` };
      return { code: 0, stdout: `${bytes}\t${path}\n`, stderr: "" };
    }
    if (command === "grep") {
      // The Learning Loop publishes one marker per staging file.
      return {
        code: 0,
        stdout:
          "<!-- pungitore-learning: pending 2 -->\n" +
          "<!-- pungitore-learning: pending 1 -->\n",
        stderr: "",
      };
    }
    if (command === "node") {
      // The Learning Loop's own script. The panel asks it to decide.
      const sub = (args || [])[1];
      if (sub === "promote") {
        return {
          code: 0,
          stdout: "promoted session-1#C2 to /home/u/.claude/skills/a-lesson/SKILL.md\n",
          stderr: "",
        };
      }
      if (sub === "dismiss") {
        return { code: 0, stdout: "dismissed session-1#C1\n", stderr: "" };
      }
      return {
        code: 0,
        stdout: "# Candidate lessons\n  session-1#C1  [pending]  A lesson worth keeping.\n",
        stderr: "",
      };
    }
    if (command === "bash") {
      // The shared script that says where a repository is. The sandbox
      // script, run by its text, is the other one.
      if ((args ?? []).some((a) => String(a).includes("place.sh"))) {
        // bash <path> <mode> <repo> [folder ...]
        const mode = args?.[1];
        const folders = (args ?? []).slice(3).filter((a) => String(a).startsWith("/"));
        if (placeFails) return { code: 0, stdout: `error\t${placeFails}\n`, stderr: "" };
        // A clone takes time: the bar has to be seen while it runs.
        if (mode === "--clone") await new Promise((resolve) => setTimeout(resolve, 120));
        return { code: 0, stdout: placeOutput(mode, args?.[2], options, folders), stderr: "" };
      }
      // The sandbox script, run by its text: the flags it prints are the
      // ones the session runs with.
      return {
        code: 0,
        stdout: "--worktree\nfirst-to-do\n--settings\n{\"sandbox\":{\"enabled\":true}}\n",
        stderr: "",
      };
    }
    if (command === "sh") {
      // The same script on another machine: its own home, its own projects.
      if ((args ?? []).some((a) => String(a).includes("place.sh"))) {
        // sh -c <the loop> sh <mode> <repo> [folder ...]
        const mode = args?.[3];
        const folders = (args ?? []).slice(5).filter((a) => String(a).startsWith("/"));
        if (placeFails) return { code: 0, stdout: `error\t${placeFails}\n`, stderr: "" };
        // A clone takes time: the bar has to be seen while it runs.
        if (mode === "--clone") await new Promise((resolve) => setTimeout(resolve, 120));
        return { code: 0, stdout: placeOutput(mode, args?.[4], options, folders), stderr: "" };
      }
      return { code: 0, stdout: "", stderr: "" };
    }
    if (command === "tail") {
      // The tail of a session's transcript: the last line that names a model
      // is the one the session is answering with.
      return {
        code: 0,
        stdout:
          JSON.stringify({
            type: "assistant",
            message: { model: "MiniMax-M3.1-Flash" },
            effort: "high",
            perTurnEffort: null,
          }) + "\n",
        stderr: "",
      };
    }
    if (command === "ls") {
      // The transcripts of the folder, newest first.
      return { code: 0, stdout: "sess-1.jsonl\n", stderr: "" };
    }
    if (command === "gh") {
      // The list of the person's own repositories, or a clone of one.
      if ((args ?? []).includes("clone")) {
        calls.clones.push(args);
        return { code: 0, stdout: "", stderr: "" };
      }
      if (ghFails) {
        return { code: 1, stdout: "", stderr: "To get started with GitHub CLI, please run: gh auth login" };
      }
      return { code: 0, stdout: GH_LIST, stderr: "" };
    }
    return { code: 1, stdout: "", stderr: "no such file" };
  },
  openOverlay: (spec) => {
    calls.overlays.push(spec);
    return "ov1";
  },
  closeOverlay: (id) => {
    calls.closed.push(id);
    return null;
  },
  run: (name, args) => {
    calls.run.push({ name, args });
    // The space a mod asks for is made, as Herdr makes it: the app knows
    // about it from then on.
    if (makesSpaces && name === "space.new") {
      spaces.push({
        id: `s${100 + madeSpaces++}`,
        name: args?.name ?? "",
        folder: args?.folder ?? null,
        machine: args?.machine || null,
        active: false,
        tabs: [],
      });
    }
    return null;
  },
  notify: (n) => {
    calls.notify.push(n);
    return "n1";
  },
};

// A path builder that takes every move and builds a path.
function pathBuilder() {
  const builder = {
    move_to: () => builder,
    line_to: () => builder,
    curve_to: () => builder,
    cubic_bezier_to: () => builder,
    arc_to: () => builder,
    add_polygon: () => builder,
    close: () => builder,
    dash_array: () => builder,
    build: () => ({ built: true }),
  };
  return builder;
}

const mockKit = {
  View: class {
    constructor(props) {
      this.props = props;
    }
  },
  div: () => element("div"),
  svg: () => element("svg"),
  image: (path) => {
    IMAGES.push(String(path));
    return element("image");
  },
  PathBuilder: { fill: () => pathBuilder(), stroke: () => pathBuilder() },
  Background: {
    solid: (color) => ({ color }),
    stop: (color, percentage) => ({ color, percentage }),
    linear_gradient: (angle, from, to) => ({ angle, from, to }),
    pattern_slash: () => ({}),
    checkerboard: () => ({}),
  },
};

// The window a mod paints on.
globalThis.window = {
  paint_path: (path, background) => {
    PAINTS.push({ path, background });
    return element("paint_path");
  },
};

// The context the mock hands to the handlers a state's change fires. It is
// set once the real one exists.
let mockCx = null;

const mockBase = {
  h_flex: () => element("h_flex"),
  v_flex: () => element("v_flex"),
  ScrollHandle: { new: () => ({ scroll_to_item: () => {} }) },
  Input: { new: () => element("Input") },
  HoverCard: { new: (id) => element("HoverCard", String(id)) },
  InputState: {
    // A state that remembers what it is given: a mod that filters by what
    // the person typed is only testable if setting a value does something.
    new: (options) => {
      const handlers = {};
      const state = {
        value: () => state._value,
        set_value: (next) => {
          state._value = String(next ?? "");
          for (const handler of handlers.change ?? []) handler(state._value, mockCx);
        },
        on: (name, handler) => {
          (handlers[name] ??= []).push(handler);
        },
        focus: () => {
          // A mod that lets the keyboard into its field is only testable if
          // the focus is remembered.
          state.focused = true;
        },
        focused: false,
        _value: options.value ?? "",
      };
      return state;
    },
  },
};

// --- the mock file system -------------------------------------------------

// Herdr's mods do not get Node's `fs`. They get a shim with exactly these
// functions — readFile, writeFile, readdir, exists, unlink, rmdir, mkdir —
// and nothing else. A mod that reaches for `access` or `stat` gets "is not a
// function", which inside Herdr is a crash with no stack trace on screen.
//
// The mock below is that shim, over a small tree standing in for the user's
// home: the Learning Loop installed in the plugin cache, and a staging file
// with a candidate lesson in it. Node's own `fs` would have accepted the
// call that Herdr rejects, so the mods are checked against the shim.
function vdir(entries = {}) {
  return { isDir: true, entries };
}
function file(content) {
  return { isDir: false, content };
}

const HOME = "/home/u";

const virtualFs = vdir({
  home: vdir({
    u: vdir({
      ".claude": vdir({
        // Claude Code writes one file per running session: the session's id,
        // the folder it works in and the name it has on screen.
        sessions: vdir({
          "9999.json": file(
            JSON.stringify({
              pid: 9999,
              sessionId: "sess-1",
              cwd: "/repo/src",
              name: "Claude Code",
              updatedAt: 1797650874185,
            }),
          ),
          // A session that never had a message: Claude Code writes no
          // transcript for it, so there is no conversation to go back to.
          "8888.json": file(
            JSON.stringify({
              pid: 8888,
              sessionId: "sess-empty",
              cwd: "/repo/src",
              name: "Claude Code",
              updatedAt: 1797650874185,
            }),
          ),
        }),
        // The transcripts of the conversations: one file per conversation, in
        // the folder of the project, named after the session.
        projects: vdir({
          "-repo-src": vdir({
            "sess-1.jsonl": file('{"type":"user"}\n'),
          }),
        }),
        plugins: vdir({
          cache: vdir({
            "pungitore-workspace": vdir({
              "pungitore-core": vdir({
                "0.6.0": vdir({
                  scripts: vdir({ "todo.sh": file("#!/usr/bin/env bash\n# the to-do tool") }),
                }),
              }),
              "pungitore-learning": vdir({
                "0.5.1": vdir({
                  scripts: vdir({ "staging.js": file("// the Learning Loop's own script") }),
                }),
              }),
            }),
          }),
          data: vdir({
            "pungitore-learning-pungitore-workspace": vdir({
              staging: vdir({
                "session-1.md": file(
                  "- cwd: /repo\n\n" +
                    "### C1 — 2026-11-22T23:28:37.060Z — pending\n\nA lesson worth keeping.\n\n" +
                    "### C2 — 2026-11-23T09:00:00.000Z — pending\n\n" +
                    "Always run the typecheck before reporting the work is done. " +
                    "The rest of the statement is here so that the card in the list " +
                    "has to cut it off, and the person has to open the candidate to " +
                    "read all of it, and to see whether it is a lesson worth keeping " +
                    "at all.\n",
                ),
              }),
            }),
          }),
        }),
      }),
    }),
  }),
});

function parts(path) {
  return String(path).split("/").filter(Boolean);
}

function lookup(path) {
  let node = virtualFs;
  for (const part of parts(path)) {
    if (!node.isDir) return null;
    node = node.entries[part];
    if (!node) return null;
  }
  return node;
}

function enoent(path, syscall) {
  const err = new Error(`ENOENT: no such file or directory, ${syscall} '${path}'`);
  err.code = "ENOENT";
  return err;
}

const mockFs = {
  readFile: async (path, encoding) => {
    const node = lookup(path);
    if (!node || node.isDir) throw enoent(path, "open");
    return encoding ? node.content : Buffer.from(node.content);
  },
  writeFile: async (path, contents) => {
    const names = parts(path);
    let node = virtualFs;
    for (const part of names.slice(0, -1)) {
      if (!node.entries[part]) node.entries[part] = vdir();
      node = node.entries[part];
    }
    node.entries[names[names.length - 1]] = file(String(contents));
  },
  readdir: async (path, options) => {
    const node = lookup(path);
    if (!node || !node.isDir) throw enoent(path, "scandir");
    const names = Object.keys(node.entries);
    if (options && options.withFileTypes) {
      return names.map((name) => ({ name, isDirectory: () => node.entries[name].isDir }));
    }
    return names;
  },
  exists: async (path) => lookup(path) !== null,
  unlink: async (path) => {
    const names = parts(path);
    const parent = lookup(`/${names.slice(0, -1).join("/")}`);
    if (!parent || !parent.isDir) throw enoent(path, "unlink");
    delete parent.entries[names[names.length - 1]];
  },
  rmdir: async (path) => {
    const names = parts(path);
    const parent = lookup(`/${names.slice(0, -1).join("/")}`);
    if (!parent || !parent.isDir) throw enoent(path, "rmdir");
    delete parent.entries[names[names.length - 1]];
  },
  mkdir: async (path, options) => {
    const names = parts(path);
    let node = virtualFs;
    for (const part of names) {
      if (!node.entries[part]) node.entries[part] = vdir();
      node = node.entries[part];
    }
  },
};

// --- run it ----------------------------------------------------------------

const root = mkdtempSync(join(tmpdir(), "pungitore-mod-"));
try {
  const mods = { "gpui-kit": mockKit, "gpui-base": mockBase, herdr: mockHerdr, "fs-promises-mock": mockFs };
  for (const [name, mod] of Object.entries(mods)) {
    const dir = join(root, "node_modules", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, version: "0.0.0", type: "module", main: "index.js" }));
    const key = `__mock_${name.replace(/-/g, "_")}`;
    globalThis[key] = mod;
    writeFileSync(
      join(dir, "index.js"),
      `const m = globalThis.${key};\n` + Object.keys(mod).map((k) => `export const ${k} = m.${k};`).join("\n")
    );
  }

  const loadModule = async (name) => {
    const target = join(root, `${name}.mjs`);
    // Herdr's `fs` is not Node's: point the mod at the shim, so a call the
    // shim does not have fails here instead of inside Herdr.
    const source = readFileSync(join(MODS, name, "main.js"), "utf8").replace(/"fs\/promises"/g, '"fs-promises-mock"');
    writeFileSync(target, source);
    return await import(pathToFileURL(target).href);
  };

  const load = async (name) => (await loadModule(name)).default;

  // The window's own storage: what the mods remember between restarts.
  globalThis.localStorage ??= {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };

  const cx = {
    timer: {
      // The timers are not run by themselves: the test drives them, so a
      // poll that waits for a clone does not keep the suite alive.
      every: (ms, handler) => {
        const timer = { ms, handler, cancelled: false, cancel() { this.cancelled = true; } };
        calls.timers.push(timer);
        return timer;
      },
      // The handler has to run, or the panel's fast path never fires. The
      // wait is shortened: a mod that leaves a second and a half for its art
      // to load is not worth a second and a half of the suite.
      after: (ms, handler) => setTimeout(() => handler(cx), Math.min(ms ?? 0, 30)),
    },
    notify: () => {},
    focus_handle: () => ({ focus: () => {} }),
    // What the panel puts on the clipboard: the command that is about to go
    // into the terminal.
    write_to_clipboard: (text) => {
      calls.clipboard.push(String(text));
    },
    // The Herdr panel starts its reads with a spawn, and a click stops the
    // click from carrying on to whatever is behind it. The spawns are
    // counted: work that waits has to go on in a task of its own (ADR-0060).
    spawn: (fn) => {
      calls.spawns.push(String(fn).slice(0, 90));
      Promise.resolve(fn(cx));
      return {};
    },
    stop_propagation: () => {},
  };
  mockCx = cx;

  // --- the panel ----------------------------------------------------------

  const Pungitore = await load("pungitore-panel");
  const hoversBefore = HOVERS.length;
  const view = new Pungitore({});
  const notified = [];
  view.init(undefined, { ...cx, notify: () => notified.push(true) });
  // init() starts the refresh; let it settle before the view draws.
  await new Promise((resolve) => setTimeout(resolve, 20));

  let renderError = null;
  try {
    view.render(cx);
  } catch (err) {
    renderError = err;
  }

  console.log("panel mod");
  check("renders without throwing", !renderError, renderError ? String(renderError.message) : "");
  check("notifies after loading", notified.length > 0);
  check(
    "reads the repository's TODO.md",
    calls.read.includes("/repo/TODO.md"),
    JSON.stringify(calls.read),
  );
  check(
    "reads the folder the terminal is in, not the space's stale folder",
    !calls.read.includes("/stale/TODO.md"),
    JSON.stringify(calls.read),
  );
  check("shows the next to-do", TEXT.some((s) => s.includes("First to-do")), TEXT.join(" | ").slice(0, 200));
  check(
    "leaves the other to-dos to the star map",
    !TEXT.some((s) => s.includes("Second to-do")) && !TEXT.some((s) => s.includes("Lone star")),
    TEXT.join(" | ").slice(0, 300),
  );
  check("names the repository", TEXT.some((s) => s === "repo"), TEXT.join(" | ").slice(0, 200));
  check("shows the agent status", TEXT.some((s) => s.includes("working")));
  check("shows the branch", TEXT.some((s) => s.includes("main")));
  check("leaves the other space out", !TEXT.some((s) => s.includes("other")));
  check("does not show the space's stale folder", !TEXT.some((s) => s === "stale"));
  check("is titled To-dos", TEXT.some((s) => s === "To-dos"), TEXT.join(" | ").slice(0, 200));
  check("shows the repository's list", TEXT.some((s) => s === "This repository"), TEXT.join(" | ").slice(0, 200));
  check("says how many are open", TEXT.some((s) => s === "3 open"), TEXT.join(" | ").slice(0, 300));
  check("offers the star map", TEXT.some((s) => s === "Open the star map"), TEXT.join(" | ").slice(0, 300));
  check("shows the quick to-dos", TEXT.some((s) => s === "Quick to-dos"), TEXT.join(" | ").slice(0, 200));
  check("shows the quick to-do of the space", TEXT.some((s) => s.includes("Quick thing")), TEXT.join(" | ").slice(0, 200));
  check(
    "does not count the lessons waiting — that is the dock's business",
    !calls.exec.some((c) => c.command === "grep"),
    JSON.stringify(calls.exec.map((c) => c.command)),
  );
  check(
    "wears the colour of the space it shows",
    COLORS.some((c) => c.value === "#22a99a"),
    JSON.stringify(COLORS.slice(0, 8)),
  );

  // The next to-do is a message to an agent, so a click opens the dialog
  // where it can be read and changed, and nothing starts.
  const overlayBefore = calls.overlays.length;
  const next = handlerForLast("pungitore-next");
  check("the next to-do opens the confirmation", !!next);
  if (next) {
    next({}, cx);
    const overlay = calls.overlays[calls.overlays.length - 1];
    check(
      "clicking it opens the confirmation",
      !!overlay && overlay.mod === "pungitore-confirm" && calls.overlays.length === overlayBefore + 1,
      JSON.stringify(calls.overlays),
    );
    check(
      "the dialog carries the to-do, the space and the folder",
      !!overlay && overlay.props && overlay.props.text === "First to-do" && overlay.props.space === "s1" && overlay.props.folder === "/repo",
      JSON.stringify(overlay && overlay.props),
    );
    check("clicking it starts nothing by itself", calls.run.length === 0, JSON.stringify(calls.run));
  }

  // The button opens the star map over the window, told which repository it
  // is looking at.
  console.log("the star map's door");
  const door = handlerForLast("pungitore-open-sky");
  check("the panel installs the star map's button", !!door);
  if (door) {
    door({}, cx);
    const sky = calls.overlays[calls.overlays.length - 1];
    check("the button opens the star map as a window", !!sky && sky.mod === "pungitore-sky" && sky.kind === "window", JSON.stringify(sky));
    check(
      "the map is told the space, the folder and the name",
      !!sky && sky.props && sky.props.space === "s1" && sky.props.folder === "/repo" && sky.props.name === "repo" && sky.props.machine === null,
      JSON.stringify(sky && sky.props),
    );
  }

  // The quick to-dos: the box ticks the to-do, the text opens the dialog, and
  // the cross drops it.
  console.log("quick to-dos");
  const toggle = handlerForLast("quick-box-q1");
  const open = handlerForLast("quick-open-q1");
  const drop = handlerForLast("quick-drop-q1");
  check("the quick to-do installed its three handlers", !!toggle && !!open && !!drop, JSON.stringify(CLICK_IDS.slice(-8)));

  open({}, cx);
  const quick = calls.overlays[calls.overlays.length - 1];
  check("clicking a quick to-do opens the confirmation", !!quick && quick.mod === "pungitore-confirm", JSON.stringify(calls.overlays));
  check("the dialog carries the quick to-do", !!quick && quick.props && quick.props.text === "Quick thing", JSON.stringify(quick && quick.props));
  check(
    "the dialog says what the session will do with it",
    !!quick && quick.props && String(quick.props.hint ?? "").includes("refines this to-do"),
    JSON.stringify(quick && quick.props),
  );

  toggle({}, cx);
  check(
    "the box ticks the to-do",
    calls.writes.some((w) => w.key === "herdr.notes" && (w.value.spaces?.s1 ?? []).some((i) => i.done)),
    JSON.stringify(calls.writes),
  );
  drop({}, cx);
  check(
    "the cross drops the to-do",
    calls.writes.some((w) => w.key === "herdr.notes" && !(w.value.spaces?.s1 ?? []).some((i) => i.id === "q1")),
    JSON.stringify(calls.writes),
  );
  check("ticking and dropping start no session", calls.run.length === 0, JSON.stringify(calls.run));

  // Switching spaces: the panel reads the new repository at once, rather
  // than waiting for the next poll.
  console.log("switching spaces");
  const before = TEXT.length;
  spaces[0].active = false;
  spaces[1].active = true;
  focus.space = "s2";
  focus.tab = "t2";
  focus.pane = "p2";
  focus.terminal = "t2";
  focus.cwd = "/other";

  view.render(cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  view.render(cx);
  const fresh = TEXT.slice(before);

  check("reads the new repository's TODO.md", calls.read.includes("/other/TODO.md"), JSON.stringify(calls.read));
  check("shows the new repository's to-do", fresh.some((s) => s.includes("Third to-do")), fresh.join(" | ").slice(0, 200));
  check("does not show the old repository's to-do", !fresh.some((s) => s.includes("First to-do")), fresh.join(" | ").slice(0, 200));
  check("names the new repository", fresh.some((s) => s === "other"), fresh.join(" | ").slice(0, 200));
  check(
    "wears the colour of the new space",
    COLORS.some((c) => c.value === "#e3814f"),
    JSON.stringify(COLORS.slice(-8)),
  );

  // --- the star map -------------------------------------------------------

  console.log("the star map");
  const propsBefore = overlayProps;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const settle = async (view) => {
    // The map reads the file, lays the sky out in the background, waits a
    // moment for its own files to go quiet, draws the sky once for its art to
    // load, and then lights up.
    await wait(1400);
    view.render(cx);
  };
  const positions = (view) => JSON.stringify(view.sky.nodes.map((n) => [n.text, Math.round(n.x), Math.round(n.y)]));
  const toolCall = (from) =>
    calls.exec.slice(from).find((c) => c.command === "bash" && (c.args || []).some((a) => String(a).includes("todo.sh")));

  overlayProps = { space: "s1", folder: "/repo", name: "repo" };
  const Sky = await load("pungitore-sky");
  const skyView = new Sky({});
  let skyError = null;
  try {
    skyView.init(undefined, cx);
    await settle(skyView);
  } catch (err) {
    skyError = err;
  }
  check("renders without throwing", !skyError, skyError ? String(skyError.stack ?? skyError.message) : "");
  check("lights up once its art has loaded", skyView.phase === "shown", String(skyView.phase));
  check("names the repository", TEXT.some((s) => s === "repo"), TEXT.slice(-30).join(" | "));
  check(
    "says what the sky holds",
    TEXT.some((s) => s === "3 open · 1 constellation · 0 done"),
    TEXT.slice(-40).join(" | "),
  );
  check(
    "draws a star per open to-do",
    ["star-0", "star-1", "star-2"].every((id) => !!upForLast(id)),
    JSON.stringify(UP_IDS.slice(-6)),
  );
  check(
    "paints the backdrop from one of the two copies of the art",
    IMAGES.some((path) => /mods\/pungitore-sky\/art(-b)?\/sky\.svg$/.test(path)),
    JSON.stringify(IMAGES.slice(0, 4)),
  );
  check("paints the threads between the stars", PAINTS.length >= 2, JSON.stringify(PAINTS.length));
  check(
    "labels the stars",
    TEXT.some((s) => s.includes("First to-do")) && TEXT.some((s) => s.includes("Second to-do")) && TEXT.some((s) => s.includes("Lone star")),
    TEXT.slice(-30).join(" | "),
  );
  check(
    "the art is shipped in two copies that are the same",
    (() => {
      const names = readdirSync(join(MODS, "pungitore-sky", "art")).filter((n) => n.endsWith(".svg")).sort();
      return names.length === 9 && names.every((n) => readFileSync(join(MODS, "pungitore-sky", "art", n), "utf8") === readFileSync(join(MODS, "pungitore-sky", "art-b", n), "utf8"));
    })(),
    readdirSync(join(MODS, "pungitore-sky", "art")).join(", "),
  );

  // The same file gives the same sky.
  const twin = new Sky({});
  twin.init(undefined, cx);
  await settle(twin);
  check("the same file gives the same sky", positions(skyView) === positions(twin), `${positions(skyView)} / ${positions(twin)}`);

  // A check loads the view for a moment: it must ask for no art, or it would
  // cost the real map its images.
  const imagesBefore = IMAGES.length;
  isChecking = true;
  const checked = new Sky({});
  checked.init(undefined, cx);
  checked.render(cx);
  isChecking = false;
  check("a check asks for no art", IMAGES.length === imagesBefore, JSON.stringify(IMAGES.slice(imagesBefore)));

  // Picking a star opens its card; nothing starts by itself.
  const pick = (view, id) => {
    view.render(cx);
    // A click on the star that is already picked puts the pick down, so the
    // star is only clicked when it is not the picked one.
    const text = view.sky.nodes[Number(id.split("-")[1])].text;
    const handler = view.pick === text ? null : upForLast(id);
    if (handler) handler({}, cx);
    view.render(cx);
  };
  pick(skyView, "star-0");
  check(
    "picking a star opens its card",
    ["sky-send", "sky-edit", "sky-top", "sky-bottom", "sky-done", "sky-drop", "sky-link"].every((id) => !!handlerForLast(id)),
    JSON.stringify(CLICK_IDS.slice(-10)),
  );
  check("the card says what the star is linked with", TEXT.some((s) => s === "LINKED WITH") && TEXT.some((s) => s === "· Second to-do"), TEXT.slice(-20).join(" | "));
  handlerForLast("sky-send")({}, cx);
  const sent = calls.overlays[calls.overlays.length - 1];
  check(
    "Send opens the confirmation with the to-do",
    !!sent && sent.mod === "pungitore-confirm" && sent.props.text === "First to-do" && sent.props.folder === "/repo",
    JSON.stringify(sent),
  );
  check("picking a star starts nothing by itself", calls.run.length === 0, JSON.stringify(calls.run));

  // The card writes through the to-do tool: edit, top, bottom, done, drop.
  let from = calls.exec.length;
  handlerForLast("sky-edit")({}, cx);
  skyView.render(cx);
  check("Edit opens the field", skyView.editing === true && !!handlerForLast("sky-save"), "");
  skyView.editDraft.set_value("Edited first to-do");
  handlerForLast("sky-save")({}, cx);
  await wait(40);
  let call = toolCall(from);
  check(
    "Save edits the to-do through the tool",
    !!call && call.args.includes("--project") && call.args.includes("/repo") && call.args.includes("edit") && call.args.includes("First to-do") && call.args.includes("Edited first to-do"),
    JSON.stringify(call && call.args),
  );

  const verb = async (star, button, label, name, text) => {
    const at = calls.exec.length;
    pick(skyView, star);
    handlerForLast(button)({}, cx);
    await wait(40);
    const made = toolCall(at);
    check(
      `${label} goes through the tool`,
      !!made && made.args.includes(name) && made.args.includes(text),
      JSON.stringify(made && made.args),
    );
  };
  await verb("star-1", "sky-top", "Top", "top", "Second to-do");
  await verb("star-1", "sky-bottom", "Bottom", "bottom", "Second to-do");
  await verb("star-2", "sky-done", "Done", "done", "Lone star");
  await verb("star-2", "sky-drop", "Drop", "remove", "Lone star");

  // Linking: pick a star, say Link, pick another. Two stars that already are
  // linked are unlinked instead.
  from = calls.exec.length;
  pick(skyView, "star-2");
  handlerForLast("sky-link")({}, cx);
  skyView.render(cx);
  check("Link asks for the other star", skyView.linking === true && TEXT.some((s) => s.includes("Pick another star")), TEXT.slice(-10).join(" | "));
  pick(skyView, "star-0");
  await wait(40);
  call = toolCall(from);
  check("picking the other star links the two", !!call && call.args.includes("link") && call.args.includes("Lone star") && call.args.includes("First to-do"), JSON.stringify(call && call.args));

  from = calls.exec.length;
  pick(skyView, "star-0");
  handlerForLast("sky-link")({}, cx);
  skyView.render(cx);
  pick(skyView, "star-1");
  await wait(40);
  call = toolCall(from);
  check("picking a star it is linked to unlinks them", !!call && call.args.includes("unlink") && call.args.includes("First to-do") && call.args.includes("Second to-do"), JSON.stringify(call && call.args));

  // A space on another machine keeps its actions in the chat.
  overlayProps = { space: "s1", folder: "/repo", name: "repo", machine: "desktop" };
  const remoteView = new Sky({});
  remoteView.init(undefined, cx);
  await settle(remoteView);
  const clicksBeforeRemote = CLICKS.length;
  pick(remoteView, "star-0");
  const remoteIds = CLICK_IDS.slice(clicksBeforeRemote);
  check(
    "a space on another machine offers no write here",
    !remoteIds.includes("sky-edit") && !remoteIds.includes("sky-top") && !remoteIds.includes("sky-drop") && !remoteIds.includes("sky-link") && remoteIds.includes("sky-send"),
    JSON.stringify(remoteIds),
  );
  check("it says where the space lives", TEXT.some((s) => String(s).includes("lives on desktop")), TEXT.slice(-12).join(" | "));

  // A folder with no to-do file says so.
  overlayProps = { space: "s1", folder: "/nowhere", name: "nowhere" };
  const empty = new Sky({});
  empty.init(undefined, cx);
  await settle(empty);
  check("says when there is no to-do file", TEXT.some((s) => s === "no TODO.md here"), TEXT.slice(-12).join(" | "));

  overlayProps = propsBefore;

  // --- the confirmation ---------------------------------------------------

  const Confirm = await load("pungitore-confirm");
  overlayProps = { space: "s1", folder: "/repo", name: "repo", text: "First to-do", overlay: "ov1" };
  const dialog = new Confirm({});
  dialog.init(undefined, cx);

  let dialogError = null;
  try {
    dialog.render(cx);
  } catch (err) {
    dialogError = err;
  }

  console.log("confirmation mod");
  check("renders without throwing", !dialogError, dialogError ? String(dialogError.message) : "");
  check("names the repository", TEXT.some((s) => s === "repo"));

  // The session's command line is composed before the session starts, so
  // sending is a wait, not a call.
  await dialog.send();
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "sending starts the session with the to-do",
    calls.run.some((c) => c.name === "tab.new" && c.args.task === "First to-do"),
    JSON.stringify(calls.run),
  );
  check(
    "the session goes to the repository's folder",
    calls.run.some((c) => c.args.folder === "/repo" && c.args.space === "s1"),
    JSON.stringify(calls.run),
  );

  // The session is sandboxed: a checkout of its own, and the sandbox on.
  const started = calls.run.find((c) => c.name === "tab.new");
  const argv = (started && started.args.argv) || [];
  console.log("the session's sandbox");
  check("the session runs in a checkout of its own", argv.includes("--worktree"), JSON.stringify(argv));
  check("the checkout is named after the work", argv.includes("first-to-do"), JSON.stringify(argv));
  check("the sandbox travels with the session", argv.includes("--settings"), JSON.stringify(argv));
  check(
    "the script was asked with the folder and the to-do",
    calls.exec.some(
      (c) =>
        c.command === "bash" &&
        (c.args || []).includes("/repo") &&
        (c.args || []).includes("First to-do"),
    ),
    JSON.stringify(calls.exec.map((c) => c.args)),
  );
  check("sending notifies", calls.notify.length === 1, JSON.stringify(calls.notify));
  check("sending closes the dialog", calls.closed.includes("ov1"), JSON.stringify(calls.closed));

  // --- the Herdr panel ----------------------------------------------------

  // The panel is the one mod that looks for the Learning Loop on the disk.
  // It answered "the Learning Loop is not installed on this machine" on a
  // machine where the Learning Loop was installed, because the check called
  // `fs.access` and Herdr's `fs` has no `access`: the call threw and the
  // throw was read as "not installed". The mock `fs` has the same surface
  // Herdr has, so the mistake shows up here instead of in the app.
  console.log("herdr panel mod");
  overlayProps = { panel: "lessons" };
  const panelBefore = TEXT.length;
  const HerdrPanel = await load("herdr-panel");
  const herdrPanel = new HerdrPanel({});
  herdrPanel.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));

  // The click that opens a candidate, and the ones that decide it, are found
  // by the id of the element they are on.
  const clickFor = (id) => handlerForLast(id);

  let panelError = null;
  try {
    herdrPanel.render(cx);
  } catch (err) {
    panelError = err;
  }
  const panelShown = TEXT.slice(panelBefore);
  check("renders without throwing", !panelError, panelError ? String(panelError.message) : "");
  check("counts the candidates waiting", panelShown.some((s) => s === "2 waiting"), panelShown.join(" | ").slice(0, 200));
  check("shows the candidate", panelShown.some((s) => s.includes("A lesson worth keeping.")), panelShown.join(" | ").slice(0, 200));
  check(
    "cuts a long candidate off in the list",
    !panelShown.some((s) => s.includes("worth keeping at all.")),
    panelShown.join(" | ").slice(-200),
  );
  check(
    "no longer offers to run the command",
    !panelShown.some((s) => s.includes("Run the command")),
    panelShown.join(" | ").slice(-200),
  );

  // Clicking a candidate opens it whole, with the decision on the same card.
  const openCard = clickFor("open-session-1-C2");
  check("the candidate card takes a click", !!openCard);
  if (openCard) {
    openCard({}, cx);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const before = TEXT.length;
    herdrPanel.render(cx);
    const opened = TEXT.slice(before);
    check(
      "the whole of the candidate is shown",
      opened.some((s) => s.includes("worth keeping at all.")),
      opened.join(" | ").slice(-300),
    );
    check(
      "the decision is on the card the candidate is listed on",
      !!clickFor("promote-session-1-C2") && !!clickFor("dismiss-session-1-C2") && !!clickFor("close-session-1-C2"),
      "",
    );
  }

  // The decision is taken where the candidate is listed: the panel runs the
  // Learning Loop's own script with the command that decides.
  const promote = clickFor("promote-session-1-C2");
  check("the candidate carries its own promote button", !!promote);
  if (promote) {
    const execBefore = calls.exec.length;
    promote({}, cx);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const call = calls.exec.slice(execBefore).find((c) => c.command === "node");
    check(
      "runs the Learning Loop's own script",
      !!call && String(call.args?.[0] ?? "").endsWith("/scripts/staging.js"),
      JSON.stringify(calls.exec.slice(execBefore)),
    );
    check("it is told to promote", !!call && call.args?.[1] === "promote", JSON.stringify(call && call.args));
    check("it is told which candidate", !!call && call.args.includes("session-1#C2"), JSON.stringify(call && call.args));
    check(
      "it is given the name the panel derived",
      !!call && call.args.includes("always-run-the-typecheck-before-reporting-the-work-is-done"),
      JSON.stringify(call && call.args),
    );
    check(
      "it is given the line that says when to read it",
      !!call && call.args.includes("Always run the typecheck before reporting the work is done."),
      JSON.stringify(call && call.args),
    );
    check(
      "the body is the statement in the person's own words",
      !!call && call.args.some((a) => String(a).startsWith("# Always run the typecheck")),
      JSON.stringify(call && call.args),
    );
    check("it is promoted as a skill, globally", !!call && call.args.includes("skill") && call.args.includes("global"), JSON.stringify(call && call.args));
    herdrPanel.render(cx);
    const after = TEXT.slice(TEXT.length - 40);
    check("the panel says what happened", after.some((s) => s.includes("promoted session-1#C2")), after.join(" | ").slice(-200));
  }

  // And a candidate can be dismissed from where it is listed, with a reason.
  const openOther = clickFor("open-session-1-C1");
  if (openOther) {
    openOther({}, cx);
    await new Promise((resolve) => setTimeout(resolve, 20));
    herdrPanel.render(cx);
  }
  const dismiss = clickFor("dismiss-session-1-C1");
  check("the candidate carries its own dismiss button", !!dismiss);
  if (dismiss) {
    const execBefore = calls.exec.length;
    dismiss({}, cx);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const call = calls.exec.slice(execBefore).find((c) => c.command === "node");
    check("it is told to dismiss", !!call && call.args?.[1] === "dismiss", JSON.stringify(call && call.args));
    check("it is told which candidate", !!call && call.args.includes("session-1#C1"), JSON.stringify(call && call.args));
    check(
      "the reason goes with it",
      !!call && call.args.includes("not a durable lesson"),
      JSON.stringify(call && call.args),
    );
  }

  // --- the pane header ----------------------------------------------------
  //
  // The header says what the session in front runs on: the model and the
  // effort, read from the transcript Claude Code writes.
  console.log("pane header mod");
  overlayProps = { pane: "p1" };
  const Pane = await load("herdr-pane");
  const pane = new Pane({});
  pane.init(undefined, cx);

  let paneError = null;
  try {
    pane.render(cx);
  } catch (err) {
    paneError = err;
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  const paneBefore = TEXT.length;
  try {
    pane.render(cx);
  } catch (err) {
    paneError = paneError ?? err;
  }
  const paneShown = TEXT.slice(paneBefore);

  check("renders without throwing", !paneError, paneError ? String(paneError.message) : "");
  check("shows the model of the session in front", paneShown.includes("MiniMax-M3.1-Flash"), paneShown.join(" | ").slice(0, 200));
  check("shows the effort of the session in front", paneShown.includes("· high"), paneShown.join(" | ").slice(0, 200));
  check(
    "reads the transcript of the session in front",
    calls.exec.some((c) => c.command === "tail" && String(c.args?.[2] ?? "").endsWith("sess-1.jsonl")),
    JSON.stringify(calls.exec.map((c) => [c.command, c.args])),
  );

  // A pane that runs a shell says the model of the space's Claude session:
  // the space in front always answers.
  overlayProps = { pane: "p3" };
  const shellBefore = TEXT.length;
  try {
    pane.render(cx);
  } catch (err) {
    paneError = paneError ?? err;
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  const shellShown = TEXT.slice(shellBefore);
  try {
    pane.render(cx);
  } catch (err) {
    paneError = paneError ?? err;
  }
  const shellAfter = TEXT.slice(shellBefore);
  check(
    "a shell pane says the model of the space's session",
    shellAfter.includes("MiniMax-M3.1-Flash"),
    shellAfter.join(" | ").slice(0, 200),
  );

  // --- the Pungitore menu --------------------------------------------------
  //
  // The fifth tab of the right-hand column: the commands of this setup and
  // the skills of Matt Pocock's plugin, each one a button that says what it
  // does when the pointer rests on it, and a click that writes the command
  // into the terminal in front without sending it (ADR-0048). The menu
  // travels inside the mod, so the tab is never empty — with or without a
  // checkout of the repository (ADR-0046). The suite holds the mod, and it
  // holds the menu: the names the menu uses are checked against the
  // repository's own inventory, so the panel cannot keep showing a command
  // that is no longer there (ADR-0047).
  console.log("the Pungitore menu mod");

  // The menu is read again from time to time: the mod asks for it on a
  // timer of its own, so an edit to it is picked up without a restart.
  const TIMERS = [];
  const menuCx = {
    ...cx,
    timer: {
      every: (ms) => {
        TIMERS.push(ms);
        return {};
      },
      after: (ms, handler) => setTimeout(() => handler(menuCx), ms ?? 0),
    },
  };

  const pungitoreModule = await loadModule("herdr-pungitore");
  const pungitoreBefore = TEXT.length;
  const hoverBefore = HOVERS.length;
  const pungitore = new pungitoreModule.default({});
  pungitore.init(undefined, menuCx);
  await new Promise((resolve) => setTimeout(resolve, 20));

  let pungitoreError = null;
  try {
    pungitore.render(menuCx);
  } catch (err) {
    pungitoreError = err;
  }
  const pungitoreShown = TEXT.slice(pungitoreBefore);
  const pungitoreHovers = HOVERS.slice(hoverBefore);

  check("renders without throwing", !pungitoreError, pungitoreError ? String(pungitoreError.message) : "");
  check(
    "reads the menu from the mod's own folder in the app home",
    calls.read.includes("/home/u/.config/herdr-app/mods/herdr-pungitore/menu.json"),
    JSON.stringify(calls.read.slice(-5)),
  );
  check("is titled Pungitore", pungitoreShown.includes("Pungitore"), pungitoreShown.join(" | ").slice(0, 200));
  check(
    "shows the orientation commands",
    pungitoreShown.includes("Orientación"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "shows the bridge to Herdr",
    pungitoreShown.includes("El puente a Herdr"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "shows the flow of Matt Pocock",
    pungitoreShown.includes("Matt Pocock: el flujo"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "shows the tools of Matt Pocock",
    pungitoreShown.includes("Matt Pocock: las herramientas"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "leaves the rules out, for now",
    !pungitoreShown.includes("Las reglas") && !pungitoreShown.includes("hard-rules"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "leaves the Learning Loop out, for now",
    !pungitoreShown.includes("El Learning Loop") && !pungitoreShown.includes("curate"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "shows the exact invocation of a command",
    pungitoreShown.includes("/pungitore-core:start"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "shows the exact invocation of a skill",
    pungitoreShown.includes("/mattpocock-skills:tdd"),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check("reads the menu again on a timer", TIMERS.includes(10000), JSON.stringify(TIMERS));

  // Every button says what it does, at once: the description is a HoverCard
  // opened with no delay, not the shell's half-second tooltip.
  check(
    "every button opens a hover card",
    pungitoreHovers.length > 0 && pungitoreHovers.every((h) => h.id?.startsWith("pungitore-tip-")),
    JSON.stringify(pungitoreHovers.slice(0, 3)),
  );
  check(
    "every hover card opens with no delay",
    pungitoreHovers.every((h) => h.ms === 0),
    JSON.stringify(pungitoreHovers.slice(0, 3)),
  );
  check(
    "every hover card closes with no delay",
    pungitoreHovers.every((h) => h.close === 0),
    JSON.stringify(pungitoreHovers.slice(0, 3)),
  );
  check(
    "every hover card shows to the left of its button",
    pungitoreHovers.every((h) => h.anchor === "right_center"),
    JSON.stringify(pungitoreHovers.slice(0, 3)),
  );
  check(
    "the card of a command says what it does",
    pungitoreShown.includes("Dónde está el trabajo y qué toca primero."),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "the knob of a command says what it does",
    pungitoreShown.some((s) => s.includes("Un test que falla")),
    pungitoreShown.join(" | ").slice(0, 200),
  );
  check(
    "no button falls back to the shell's delayed tooltip",
    !TOOLTIPS.slice(hoverBefore).some((t) => String(t.id ?? "").startsWith("pungitore-")),
    JSON.stringify(TOOLTIPS.slice(hoverBefore).slice(0, 3)),
  );

  // A click writes the command into the terminal in front, and does not send
  // it: the text lands in the terminal's own input, and what is written
  // after it goes in the same way.
  const commandButton = handlerFor("pungitore-item-core-start");
  check("a command is a button", !!commandButton);
  const runsBefore = calls.run.length;
  commandButton?.({}, cx);
  check(
    "the click puts the command on the clipboard",
    calls.clipboard.includes("/pungitore-core:start "),
    JSON.stringify(calls.clipboard),
  );
  check(
    "the click pastes it into the terminal",
    calls.run.slice(runsBefore).some((c) => c.name === "terminal.paste"),
    JSON.stringify(calls.run.slice(runsBefore).map((c) => c.name)),
  );
  check(
    "the click sends nothing",
    !calls.run.slice(runsBefore).some((c) => /send|enter/i.test(c.name)),
    JSON.stringify(calls.run.slice(runsBefore).map((c) => c.name)),
  );
  check(
    "the click says that nothing was sent",
    calls.notify.some((n) => /No se envía/.test(n.body ?? "")),
    JSON.stringify(calls.notify.slice(-2)),
  );

  // With no terminal in front, the click says so instead of writing into
  // nothing.
  const focusTerminal = focus.terminal;
  focus.terminal = null;
  const clipboardBefore = calls.clipboard.length;
  handlerFor("pungitore-item-core-next")?.({}, cx);
  check(
    "with no terminal in front, nothing is written",
    calls.clipboard.length === clipboardBefore,
    JSON.stringify(calls.clipboard),
  );
  check(
    "with no terminal in front, the panel says why",
    calls.notify.some((n) => /No hay ninguna terminal/.test(n.body ?? "")),
    JSON.stringify(calls.notify.slice(-2)),
  );
  focus.terminal = focusTerminal;

  // With no menu to read, the panel says where the menu is read from instead
  // of showing an empty box.
  menuMissing = true;
  const missingBefore = TEXT.length;
  const missing = new pungitoreModule.default({});
  missing.init(undefined, menuCx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  missing.render(menuCx);
  const missingShown = TEXT.slice(missingBefore);
  check(
    "with no menu, the panel says where the menu is read from",
    missingShown.some((s) => s.includes("mods/herdr-pungitore/menu.json")),
    missingShown.join(" | ").slice(0, 200),
  );
  menuMissing = false;

  // The menu against the repository's own inventory.
  console.log("the menu against the inventory");

  const parsedMenu = pungitoreModule.parseMenu(MENU);
  check("the menu travels with the mod", MENU.length > 0, "mods/herdr-pungitore/menu.json is empty or missing");
  check("the menu is read into groups", parsedMenu.groups.length > 0, `${parsedMenu.groups.length} groups`);

  // The plugins the repository has, the commands each of them owns and the
  // skills each of them owns.
  const pluginDirs = readdirSync(join(REPO, "plugins"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  const pluginNames = pluginDirs.map((dir) =>
    JSON.parse(readFileSync(join(REPO, "plugins", dir, ".claude-plugin", "plugin.json"), "utf8")).name,
  );
  // The plugin a name belongs to, and the folder it lives in.
  const folderOf = new Map(pluginNames.map((name, index) => [name, pluginDirs[index]]));

  const commands = new Map();
  for (const dir of pluginDirs) {
    const commandDir = join(REPO, "plugins", dir, "commands");
    if (!existsSync(commandDir)) continue;
    for (const file of readdirSync(commandDir)) {
      if (!file.endsWith(".md")) continue;
      // A name can be owned by more than one plugin: /status is.
      if (!commands.has(file.slice(0, -3))) commands.set(file.slice(0, -3), new Set());
      commands.get(file.slice(0, -3)).add(dir);
    }
  }

  const skills = new Map();
  for (const dir of pluginDirs) {
    const skillDir = join(REPO, "plugins", dir, "skills");
    if (!existsSync(skillDir)) continue;
    for (const entry of readdirSync(skillDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (!skills.has(entry.name)) skills.set(entry.name, new Set());
      skills.get(entry.name).add(dir);
    }
  }

  // Every item of the menu: the plugin it names and the command or the skill
  // it asks for.
  const menuItems = [];
  for (const group of parsedMenu.groups) {
    for (const item of group.items) {
      const match = /^\/([a-z0-9-]+):([a-z0-9-]+)$/.exec(item.text);
      if (match) menuItems.push({ plugin: match[1], name: match[2], group: group.id, item });
    }
  }

  // The plugins the setup installs: the ones of this repository and the ones
  // it depends on.
  const dependencies = (JSON.parse(readFileSync(join(REPO, ".claude-plugin", "marketplace.json"), "utf8")).plugins ?? [])
    .flatMap((entry) => (entry.dependencies ?? []).map((d) => d.name));
  const known = [...pluginNames, ...dependencies];

  check(
    "every item of the menu names a plugin the setup installs",
    menuItems.every((m) => known.includes(m.plugin)),
    `${[...new Set(menuItems.map((m) => m.plugin))].join(", ")} and ${known.join(", ")}`,
  );
  check(
    "every item of the menu names a plugin that does not exist",
    !menuItems.some((m) => !known.includes(m.plugin)),
    `${[...new Set(menuItems.map((m) => m.plugin))].join(", ")} and ${known.join(", ")}`,
  );

  // What each plugin owns: the commands and the skills of the ones of this
  // repository, and the skills of the installed dependency.
  const owns = new Map();
  for (const dir of pluginDirs) {
    const name = pluginNames[pluginDirs.indexOf(dir)];
    const set = new Set();
    for (const [command, dirs] of commands) if (dirs.has(dir)) set.add(command);
    for (const [skill, dirs] of skills) if (dirs.has(dir)) set.add(skill);
    owns.set(name, set);
  }
  for (const name of dependencies) owns.set(name, new Set());

  const mattRoot = join(homedir(), ".claude", "plugins", "cache", "claude-plugins-official", "mattpocock-skills");
  const mattSkills = new Set();
  if (existsSync(mattRoot)) {
    for (const version of readdirSync(mattRoot)) {
      const manifest = join(mattRoot, version, ".claude-plugin", "plugin.json");
      if (!existsSync(manifest)) continue;
      const parsed = JSON.parse(readFileSync(manifest, "utf8"));
      for (const path of parsed.skills ?? []) mattSkills.add(path.split("/").pop());
    }
    owns.set("mattpocock-skills", mattSkills);
  }

  const menuMatt = menuItems.filter((m) => m.plugin === "mattpocock-skills").map((m) => m.name);
  if (mattSkills.size > 0) {
    check(
      "every skill of Matt Pocock the menu names exists in the plugin",
      menuMatt.every((s) => mattSkills.has(s)),
      menuMatt.filter((s) => !mattSkills.has(s)).join(", "),
    );
  } else {
    console.log("  --   the Matt Pocock plugin is not installed here: its skills are not checked");
  }

  // The items of a plugin that is not installed here cannot be checked: the
  // menu is not wrong there, the machine simply cannot answer.
  const checkable = menuItems.filter((m) => owns.get(m.plugin)?.size);
  check(
    "every item of the menu exists in the plugin it names",
    checkable.every((m) => owns.get(m.plugin).has(m.name)),
    checkable
      .filter((m) => !owns.get(m.plugin).has(m.name))
      .map((m) => `${m.plugin}:${m.name}`)
      .join(", "),
  );
  check(
    "every command of the repository is in the menu",
    [...commands.entries()].every(([name, dirs]) =>
      menuItems.some((m) => m.name === name && dirs.has(folderOf.get(m.plugin))),
    ),
    [...commands.entries()]
      .filter(([name, dirs]) => !menuItems.some((m) => m.name === name && dirs.has(folderOf.get(m.plugin))))
      .map(([name]) => name)
      .join(", "),
  );

  // The skills of Matt Pocock that the repository's own documents name: they
  // are the flow this setup works with, and the menu carries them.
  const repoMatt = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".md")) {
        const text = readFileSync(path, "utf8");
        for (const match of text.matchAll(/mattpocock-skills:([a-z0-9-]+)/g)) repoMatt.add(match[1]);
      }
    }
  };
  walk(REPO);
  check(
    "every skill of Matt Pocock the repository names is in the menu",
    [...repoMatt].every((s) => menuMatt.includes(s)),
    [...repoMatt].filter((s) => !menuMatt.includes(s)).join(", "),
  );

  // The menu is installed with the mod: the setup copies the mod's folder
  // whole, not a list of files.
  const installer = readFileSync(
    join(REPO, "plugins", "pungitore-herdr", "scripts", "install-setup.sh"),
    "utf8",
  );
  check(
    "the setup installs the mod's folder whole, so the menu is installed with it",
    /copy_mod "\$MODS_DIR\/\$name" "\$target"/.test(installer),
    "plugins/pungitore-herdr/scripts/install-setup.sh",
  );
  check(
    "the setup takes away the mod it no longer has",
    /retired_mods\(\) \{\s*\n\s*echo "herdr-help"/.test(installer),
    "plugins/pungitore-herdr/scripts/install-setup.sh",
  );

  // --- the repository picker ----------------------------------------------
  //
  // The dialog that lists the person's own GitHub repositories and makes a
  // space of the chosen one, and the two verbs of the sidebar's plus that
  // open it.
  console.log("repository picker mod");

  // The menu shows no list, so it spends nothing to read one.
  const ghBefore = calls.exec.filter((c) => c.command === "gh").length;
  overlayProps = { mode: "menu", machine: "desktop", overlay: "ov3" };
  const menuBefore = TEXT.length;
  const menuClicks = CLICKS.length;
  const Repos = await load("herdr-repos");
  const menu = new Repos({});
  menu.init(undefined, cx);

  let menuError = null;
  try {
    menu.render(cx);
  } catch (err) {
    menuError = err;
  }
  const menuShown = TEXT.slice(menuBefore);
  check("the menu renders without throwing", !menuError, menuError ? String(menuError.message) : "");
  check("the menu offers an empty space", menuShown.includes("Espacio vacío"), menuShown.join(" | "));
  check(
    "the menu offers a space in a folder",
    menuShown.some((s) => s.includes("Espacio en carpeta")),
    menuShown.join(" | "),
  );
  check(
    "the menu offers the repositories",
    menuShown.some((s) => s.includes("Desde GitHub")),
    menuShown.join(" | "),
  );
  check(
    "the menu spends nothing to read the list",
    calls.exec.filter((c) => c.command === "gh").length === ghBefore,
    JSON.stringify(calls.exec.filter((c) => c.command === "gh").map((c) => c.args)),
  );

  // The empty space is born in the home of the machine that was asked for:
  // the other machine's own home, which is where its terminals start when no
  // folder is said.
  const emptyClick = CLICKS[menuClicks];
  emptyClick({}, cx);
  check(
    "the empty space is a new space on that machine",
    calls.run.some((c) => c.name === "space.new" && c.args.machine === "desktop"),
    JSON.stringify(calls.run),
  );
  check(
    "the empty space of another machine has no folder of this one",
    !calls.run.some((c) => c.name === "space.new" && c.args.machine === "desktop" && c.args.folder),
    JSON.stringify(calls.run),
  );

  // The folder: the system's own picker, and a space in what it gives back.
  // It opens the folders of this computer only, so on another machine the
  // row says so and does nothing.
  check(
    "the folder is not offered for another machine",
    menuShown.some((s) => s.includes("solo en esta máquina")),
    menuShown.join(" | "),
  );
  const madeBefore = calls.run.filter((c) => c.name === "space.new").length;
  CLICKS[menuClicks + 1]({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the picker is not opened for another machine",
    calls.picked.length === 0,
    JSON.stringify(calls.picked),
  );
  check(
    "and no space is made",
    calls.run.filter((c) => c.name === "space.new").length === madeBefore,
    JSON.stringify(calls.run),
  );

  // The repositories are the third verb: the dialog, with the machine the
  // menu was opened for.
  const reposClick = CLICKS[menuClicks + 2];
  reposClick({}, cx);
  const pickerDialog = calls.overlays[calls.overlays.length - 1];
  check("the repositories open a dialog", !!pickerDialog && pickerDialog.mod === "herdr-repos", JSON.stringify(calls.overlays));
  check(
    "the dialog carries the machine",
    !!pickerDialog && !!pickerDialog.props && pickerDialog.props.machine === "desktop",
    JSON.stringify(pickerDialog && pickerDialog.props),
  );

  // The header's plus says no machine at all: the space is born on the
  // machine in front, in its home.
  overlayProps = { mode: "menu", overlay: "ov3b" };
  const headerClicks = CLICKS.length;
  const header = new Repos({});
  header.init(undefined, cx);
  header.render(cx);
  CLICKS[headerClicks]({}, cx);
  check(
    "the header's plus makes the space in the home of this computer",
    calls.run.some(
      (c) => c.name === "space.new" && c.args.machine === "" && c.args.folder === "/home/u",
    ),
    JSON.stringify(calls.run),
  );

  // On this computer the picker opens, and the space is made in the folder
  // the person chose.
  overlayProps = { mode: "menu", machine: null, overlay: "ov3c" };
  const hereClicks = CLICKS.length;
  const here = new Repos({});
  here.init(undefined, cx);
  here.render(cx);
  const hereShown = TEXT.slice(TEXT.length - 1);
  check(
    "on this computer the folder is offered",
    !hereShown.some((s) => s.includes("solo en esta máquina")),
    hereShown.join(" | "),
  );
  CLICKS[hereClicks + 1]({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check("the system's picker is opened", calls.picked.length === 1, JSON.stringify(calls.picked));
  check(
    "the space is made in the folder the person chose",
    calls.run.some(
      (c) => c.name === "space.new" && c.args.folder === "/home/u/picked" && c.args.machine === "",
    ),
    JSON.stringify(calls.run),
  );

  // A picker the person closes makes nothing.
  const closedBefore = calls.run.filter((c) => c.name === "space.new").length;
  pickedFolder = null;
  CLICKS[hereClicks + 1]({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "a picker the person closes makes nothing",
    calls.run.filter((c) => c.name === "space.new").length === closedBefore,
    JSON.stringify(calls.run),
  );
  pickedFolder = "/home/u/picked";

  // The list itself.
  overlayProps = { mode: "list", machine: null, overlay: "ov4" };
  const listBefore = TEXT.length;
  const picker = new Repos({});
  picker.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));

  let listError = null;
  try {
    picker.render(cx);
  } catch (err) {
    listError = err;
  }
  const listShown = TEXT.slice(listBefore);
  check("the list renders without throwing", !listError, listError ? String(listError.message) : "");
  check(
    "the search box takes the keyboard",
    picker.search.focused === true,
    JSON.stringify(picker.search.focused),
  );
  check(
    "the list is read with gh",
    calls.exec.some(
      (c) => c.command === "gh" && (c.args ?? []).includes("repo") && (c.args ?? []).includes("list"),
    ),
    JSON.stringify(calls.exec.map((c) => [c.command, c.args])),
  );
  check(
    "the list shows the repositories",
    listShown.includes("a-project") && listShown.includes("another-project"),
    listShown.join(" | ").slice(0, 200),
  );
  check("the list shows the language", listShown.includes("Shell"), listShown.join(" | ").slice(0, 200));
  check(
    "the date is said in Spanish",
    listShown.some((s) => /\d{1,2} (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/.test(s)),
    listShown.join(" | ").slice(0, 200),
  );
  check(
    "the newest repository comes first",
    listShown.indexOf("a-project") < listShown.indexOf("another-project"),
    listShown.join(" | ").slice(0, 200),
  );

  // The search filters the list by name.
  picker.search.set_value("another");
  const filterBefore = TEXT.length;
  picker.render(cx);
  const filtered = TEXT.slice(filterBefore);
  check(
    "the search filters the list",
    filtered.includes("another-project") && !filtered.includes("a-project"),
    filtered.join(" | ").slice(0, 200),
  );

  // When gh cannot answer, the picker says it in a sentence.
  ghFails = true;
  overlayProps = { mode: "list", overlay: "ov5" };
  const failBefore = TEXT.length;
  const failing = new Repos({});
  failing.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  try {
    failing.render(cx);
  } catch (err) {
    listError = listError ?? err;
  }
  const failed = TEXT.slice(failBefore);
  check(
    "a silent gh is said in a sentence",
    failed.some((s) => s.includes("gh")) && failed.some((s) => s.includes("autenticado")),
    failed.join(" | ").slice(0, 200),
  );
  ghFails = false;

  // Opening a repository: the checkout the machine already has is opened,
  // the missing one is cloned into the Projects Root, a folder that is
  // something else is not cloned over, and the space that is already open is
  // brought to the front.
  console.log("opening a repository");
  overlayProps = { mode: "list", machine: null, overlay: "ov6" };
  const opener = new Repos({});
  opener.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check("the rows carry the repositories", opener.repos.length === 4, `${opener.repos.length} repositories`);

  // Every row installs two verbs, in the order they are drawn.
  const base = CLICKS.length;
  opener.render(cx);
  const click = (row, session) => CLICKS[base + row * 2 + (session ? 1 : 0)];

  // The newest repository, and the one this machine has a checkout of.
  // The work of the click goes on in a task of its own: a click's context
  // does not last as long as the script takes (ADR-0060).
  const spawnsBefore = calls.spawns.length;
  click(0, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the click goes on in a task of its own",
    calls.spawns.length > spawnsBefore,
    JSON.stringify(calls.spawns.slice(spawnsBefore)),
  );
  check(
    "the space is made where the checkout is",
    calls.run.some((c) => c.name === "space.new" && c.args.folder === "/home/u/Downloads/PROJECTS/a-project"),
    JSON.stringify(calls.run),
  );
  check(
    "the space is named after the repository",
    calls.run.some((c) => c.name === "space.new" && c.args.name === "a-project"),
    JSON.stringify(calls.run),
  );
  check(
    "the script is not asked to clone what is already there",
    !calls.run.some(
      (c) =>
        c.name === "space.new" &&
        c.args.name === "a-project" &&
        c.args.folder &&
        !c.args.folder.includes("a-project"),
    ),
    JSON.stringify(calls.run),
  );
  check(
    "the dialog stays open and says what it did",
    !calls.closed.includes("ov6"),
    JSON.stringify(calls.closed),
  );

  // The second repository is not on this machine: it is cloned there.
  click(1, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the script is asked with the owner and the name",
    calls.exec.some(
      (c) => (c.args ?? []).some((a) => String(a).includes("place.sh")) && c.args.includes("1Samuel7/another-project"),
    ),
    JSON.stringify(calls.exec.map((c) => [c.command, c.args])),
  );
  // The clone goes on without the dialog: the row says so, and a bar
  // follows it (ADR-0061).
  const cloningBefore = TEXT.length;
  opener.render(cx);
  const cloning = TEXT.slice(cloningBefore);
  check(
    "the row says it is cloning",
    cloning.some((s) => s.includes("Clonando")),
    cloning.join(" | ").slice(0, 200),
  );
  const poll = calls.timers[calls.timers.length - 1];
  check("the clone is watched", typeof poll?.handler === "function", JSON.stringify(calls.timers.length));
  // The clone is running: the bar says how far it has come.
  cloneBytes.set("/home/u/Downloads/PROJECTS/another-project", 2097152);
  await poll.handler(cx);
  const barBefore = TEXT.length;
  opener.render(cx);
  const bar = TEXT.slice(barBefore);
  check("the bar says how far the clone has come", bar.some((s) => s.includes("50%")), bar.join(" | ").slice(0, 200));
  check(
    "no space is made while the clone runs",
    !calls.run.some((c) => c.name === "space.new" && c.args.folder === "/home/u/Downloads/PROJECTS/another-project"),
    JSON.stringify(calls.run),
  );
  // The clone is over: the space is made where it landed.
  await new Promise((resolve) => setTimeout(resolve, 200));
  check(
    "the space points at the clone",
    calls.run.some(
      (c) => c.name === "space.new" && c.args.folder === "/home/u/Downloads/PROJECTS/another-project",
    ),
    JSON.stringify(calls.run),
  );

  // The script is asked twice for a repository that is not here: first to
  // look for it, then to start the clone. A repository that is here is only
  // looked for (ADR-0059).
  const asked = calls.exec
    .filter((c) => (c.args ?? []).some((a) => String(a).includes("place.sh")))
    .map((c) => c.args);
  check(
    "a repository that is not here is looked for and then cloned",
    asked.some((a) => a.includes("--find") && a.includes("1Samuel7/another-project")) &&
      asked.some((a) => a.includes("--where") && a.includes("1Samuel7/another-project")) &&
      asked.some((a) => a.includes("--clone") && a.includes("1Samuel7/another-project")),
    JSON.stringify(asked),
  );
  check(
    "a repository that is here is only looked for",
    !asked.some((a) => a.includes("--clone") && a.includes("1Samuel7/a-project")),
    JSON.stringify(asked),
  );

  // The dialog says what it did, and stays open: the space may be on the
  // other machine, where the person is not looking (ADR-0061).
  const doneBefore = TEXT.length;
  opener.render(cx);
  const said = TEXT.slice(doneBefore);
  check(
    "the dialog says what it did",
    said.some((s) => s.includes("Listo") && s.includes("another-project")),
    said.join(" | ").slice(0, 200),
  );
  check(
    "the dialog does not close by itself",
    !calls.closed.includes("ov6"),
    JSON.stringify(calls.closed),
  );

  // The second verb: the space is born with a session in it.
  click(0, true)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the space is born with a session",
    calls.run.some(
      (c) =>
        c.name === "space.new" &&
        c.args.tab === "Claude" &&
        Array.isArray(c.args.argv) &&
        c.args.argv.includes("claude"),
    ),
    JSON.stringify(calls.run),
  );

  // The checkout that is not named after the repository is found by its
  // remote, not by the name of its folder.
  click(2, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the checkout is found by its remote",
    calls.run.some(
      (c) => c.name === "space.new" && c.args.folder === "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
    ),
    JSON.stringify(calls.run),
  );

  // The folder is there and it is not this repository: nothing is cloned over
  // it, and the person is told why.
  const takenBefore = TEXT.length;
  click(3, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  opener.render(cx);
  const taken = TEXT.slice(takenBefore);
  check(
    "a folder that is not the repository is not cloned over",
    !calls.run.some((c) => c.name === "space.new" && c.args.name === "a-third-project"),
    JSON.stringify(calls.run),
  );
  check(
    "the folder that is taken is said in a sentence",
    taken.some((s) => s.includes("ya existe")),
    taken.join(" | ").slice(0, 200),
  );

  // The space that is already open is brought to the front, not duplicated.
  spaces.push({
    id: "s3",
    name: "pungitore-workspace",
    folder: "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
    machine: null,
    active: false,
    tabs: [],
  });
  const made = calls.run.filter((c) => c.name === "space.new" && c.args.name === "pungitore-workspace").length;
  click(2, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the space that is already open is brought to the front",
    calls.run.some((c) => c.name === "space.select" && c.args.id === "s3"),
    JSON.stringify(calls.run),
  );
  check(
    "and no second space is made",
    calls.run.filter((c) => c.name === "space.new" && c.args.name === "pungitore-workspace").length === made,
    JSON.stringify(calls.run),
  );

  // The script is asked with the folders the open spaces stand in: a
  // repository that is open somewhere is opened again, and not cloned a
  // second time (ADR-0042).
  check(
    "the script is asked with the folders of the open spaces",
    calls.exec.some(
      (c) =>
        (c.args ?? []).some((a) => String(a).includes("place.sh")) &&
        (c.args ?? []).includes("/other"),
    ),
    JSON.stringify(calls.exec.map((c) => c.args)),
  );

  // A space that stands inside the checkout is about that repository: it is
  // brought to the front, and nothing is cloned.
  spaces.push({
    id: "s5",
    name: "another-project",
    folder: "/home/u/Downloads/PROJECTS/another-project/src",
    machine: null,
    active: false,
    tabs: [],
  });
  const madeVault = calls.run.filter((c) => c.name === "space.new" && c.args.name === "another-project").length;
  click(1, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "a space that stands in the checkout is brought to the front",
    calls.run.some((c) => c.name === "space.select" && c.args.id === "s5"),
    JSON.stringify(calls.run),
  );
  check(
    "and the repository is not cloned a second time",
    calls.run.filter((c) => c.name === "space.new" && c.args.name === "another-project").length === madeVault,
    JSON.stringify(calls.run),
  );

  // Two clicks at once open the repository once.
  const placed = calls.exec.filter((c) => (c.args ?? []).some((a) => String(a).includes("place.sh"))).length;
  click(3, false)({}, cx);
  click(3, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "two clicks open the repository once",
    calls.exec.filter((c) => (c.args ?? []).some((a) => String(a).includes("place.sh"))).length === placed + 1,
    JSON.stringify(calls.exec.map((c) => c.args)),
  );

  // A machine without gh says so, in a sentence.
  placeFails = "missing-gh";
  const noGhBefore = TEXT.length;
  click(0, false)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  opener.render(cx);
  const noGh = TEXT.slice(noGhBefore);
  check(
    "a machine without gh is said in a sentence",
    noGh.some((s) => s.includes("gh")) && noGh.some((s) => s.includes("esa máquina")),
    noGh.join(" | ").slice(0, 200),
  );
  placeFails = null;

  // The machines the space can be born on.
  console.log("the machine of the space");
  overlayProps = { mode: "list", machine: null, overlay: "ov7" };
  const elsewhere = new Repos({});
  elsewhere.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const machineBefore = TEXT.length;
  const machineClicks = CLICKS.length;
  elsewhere.render(cx);
  const machineShown = TEXT.slice(machineBefore);
  check("the dialog offers this computer", machineShown.includes("Este equipo"), machineShown.join(" | "));
  check("the dialog offers the other machine", machineShown.includes("desktop"), machineShown.join(" | "));

  // The pills are the last two handlers of this render: the rows are built
  // before the chain that holds them is.
  const pillDesktop = CLICKS[CLICKS.length - 1];
  pillDesktop({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check("the machine is chosen", elsewhere.machine === "desktop", String(elsewhere.machine));

  // Opening a repository now happens there.
  CLICKS[machineClicks]({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the machine is asked where the repository is",
    calls.exec.some((c) => c.command === "sh" && c.options?.on === "desktop"),
    JSON.stringify(calls.exec.map((c) => [c.command, c.options])),
  );
  check(
    "the space is made on the other machine",
    calls.run.some(
      (c) =>
        c.name === "space.new" &&
        c.args.machine === "desktop" &&
        c.args.folder === "/home/u/Downloads/PROJECTS/a-project",
    ),
    JSON.stringify(calls.run),
  );

  // A machine that is not there is said in a sentence, and nothing is tried.
  desktopAway = true;
  const awayBefore = TEXT.length;
  const awayMade = calls.run.filter((c) => c.name === "space.new").length;
  CLICKS[machineClicks]({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  elsewhere.render(cx);
  const away = TEXT.slice(awayBefore);
  check(
    "a machine that is not there is said in a sentence",
    away.some((s) => s.includes("no está conectada")),
    away.join(" | ").slice(0, 200),
  );
  check(
    "and nothing is opened",
    calls.run.filter((c) => c.name === "space.new").length === awayMade,
    JSON.stringify(calls.run.filter((c) => c.name === "space.new")),
  );
  desktopAway = false;

  // --- the project look ----------------------------------------------------
  //
  // Every space wears the colour of its project, and the same project wears
  // the same colour on every machine. The project of a space is found from
  // the folder it works in: a repository is named by its remote, a folder
  // that is not a repository is a project of its own, and a space with
  // neither is named after the space. The colour is derived from that name
  // with a hash and with no state at all.
  console.log("the project look");

  // Two more spaces for the sidebar to answer about: a worktree of the
  // repository the first space works in, and a space with nothing behind it.
  spaces.push({
    id: "s6", name: "feature", folder: "/repo-feature", machine: null,
    active: false, tabs: [{ id: "t6", name: "zsh", active: true }],
  });
  spaces.push({
    id: "s7", name: "Empty Space", folder: null, machine: null,
    active: false, tabs: [],
  });

  // Six more places for the Look File to be answered about: a checkout that
  // has one, a worktree on a branch that carries another one, a checkout
  // whose Look File is broken, one whose Look File cannot be read, one with
  // no Look File at all, and one that lives on the other machine.
  spaces.push({
    id: "s8", name: "look", folder: "/repo-look/src", machine: null,
    active: false, tabs: [],
  });
  spaces.push({
    id: "s9", name: "plain", folder: "/repo-plain", machine: null,
    active: false, tabs: [],
  });
  spaces.push({
    id: "s10", name: "broken", folder: "/repo-broken", machine: null,
    active: false, tabs: [],
  });
  spaces.push({
    id: "s11", name: "unreadable", folder: "/repo-unreadable", machine: null,
    active: false, tabs: [],
  });
  spaces.push({
    id: "s12", name: "branch", folder: "/repo-look-branch/src", machine: null,
    active: false, tabs: [],
  });
  spaces.push({
    id: "s13", name: "a-project", folder: "/home/u/PROJECTS/a-project", machine: "desktop",
    active: false, tabs: [],
  });
  spaces.push({
    id: "s14", name: "folder", folder: "/folder-look", machine: null,
    active: false, tabs: [],
  });

  const sidebarModule = await loadModule("herdr-spaces");
  const sidebar = new sidebarModule.default({});
  sidebar.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  // The sidebar asks git about every place it shows, on a timer of its own.
  sidebar.checkNew(cx);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const coloursBefore = COLORS.length;
  const textBefore = TEXT.length;
  sidebar.render(cx);
  const worn = COLORS.slice(coloursBefore);
  const listed = TEXT.slice(textBefore);

  // The colour of a project: a pure function of its name. The same name
  // gives the same colour on every machine, and two names do not give the
  // same colour.
  const colour = sidebarModule.projectColour;
  check("the same name gives the same colour", colour("pungitore-workspace") === colour("pungitore-workspace"));
  check(
    "two names do not give the same colour",
    colour("pungitore-workspace") !== colour("repo"),
    `${colour("pungitore-workspace")} and ${colour("repo")}`,
  );
  check(
    "the colour is one of Herdr's own swatches",
    sidebarModule.SWATCHES.includes(colour("pungitore-workspace")),
    JSON.stringify(sidebarModule.SWATCHES),
  );

  // The colour published in the key the other mods read.
  const published = calls.writes.filter((w) => w.key === "space.colors").pop()?.value ?? {};
  check(
    "a repository is named by its remote, not by the folder it sits in",
    published.s1 === colour("pungitore-workspace"),
    JSON.stringify(published),
  );
  check(
    "a folder that is not a repository is a project of its own",
    published.s2 === colour("other"),
    JSON.stringify(published),
  );
  check(
    "a worktree wears the colour of its repository",
    published.s6 === published.s1,
    JSON.stringify(published),
  );
  check(
    "a space with neither a folder nor a repository is named after the space",
    published.s7 === colour("Empty Space"),
    JSON.stringify(published),
  );
  check(
    "the machine's own colours decide nothing",
    published.s1 !== "#22a99a" && published.s2 !== "#e3814f",
    JSON.stringify(published),
  );
  check(
    "the colour is published in the key the other mods read",
    calls.writes.some((w) => w.key === "space.colors"),
    JSON.stringify(calls.writes.map((w) => w.key)),
  );

  // The colour of a row: the colour of its project, deepened so the white
  // letters read on it.
  const deepen = (c, amount) => {
    const n = parseInt(c.slice(1), 16);
    const mix = (v) => Math.round(v * (1 - amount));
    const out = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, "0"));
    return `#${out.join("")}`;
  };
  const repoGround = deepen(colour("pungitore-workspace"), 0.34);
  check(
    "the row wears the colour of the project",
    worn.some((c) => c.value === repoGround),
    JSON.stringify(worn.slice(0, 10)),
  );
  check(
    "the worktree's row wears the colour of the repository",
    worn.filter((c) => c.value === repoGround).length >= 2,
    JSON.stringify(worn.filter((c) => c.value === repoGround)),
  );
  check(
    "the name of the folder does not decide the colour",
    !worn.some((c) => c.value === deepen(colour("repo"), 0.34)),
    JSON.stringify(worn.slice(0, 10)),
  );
  check(
    "the row of a space with nothing behind it wears the colour of its name",
    worn.some((c) => c.value === deepen(colour("Empty Space"), 0.34)),
    JSON.stringify(worn.slice(0, 10)),
  );
  check(
    "the space is still listed by its own name",
    listed.includes("PungitorePlugin"),
    listed.join(" | ").slice(0, 200),
  );

  // The Look File: the file at the root of the checkout that holds the
  // colour and the icon the project wears. It travels with the project
  // because it is committed with it.
  console.log("the look file");

  const publishedIcons = calls.writes.filter((w) => w.key === "herdr.spaceIcons").pop()?.value ?? {};
  const readLook = calls.exec.filter((c) => c.command === "cat");

  // The file is a plain file, and its shape is asserted directly: a colour
  // and an icon, either of which may be missing.
  const lookOf = sidebarModule.lookOf;
  const both = lookOf('{"color":"#e2564a","icon":"🚀"}');
  check("a Look File holds the colour and the icon", both?.color === "#e2564a" && both?.icon === "🚀", JSON.stringify(both));
  check(
    "either of them may be missing",
    lookOf('{"color":"#e2564a"}')?.icon === null && lookOf('{"icon":"🚀"}')?.color === null,
    JSON.stringify([lookOf('{"color":"#e2564a"}'), lookOf('{"icon":"🚀"}')]),
  );
  check("a colour that is not a hex holds nothing", lookOf('{"color":"red"}') === null);
  check("a file that is not JSON holds nothing", lookOf("{") === null);

  // A project with a Look File wears the colour the file holds.
  check(
    "a project with a Look File wears the colour the file holds",
    published.s8 === "#c060d8",
    JSON.stringify(published),
  );
  check(
    "the derived colour is not used when the file holds one",
    published.s8 !== colour("another-project"),
    `${published.s8} and ${colour("another-project")}`,
  );
  check(
    "the Look File is read at the root of the checkout",
    readLook.some((c) => (c.args ?? []).includes("/repo-look/.pungitore/look.json")),
    JSON.stringify(readLook.map((c) => c.args)),
  );
  check(
    "the Look File is not read in the folder the space works in",
    !readLook.some((c) => (c.args ?? []).includes("/repo-look/src/.pungitore/look.json")),
    JSON.stringify(readLook.map((c) => c.args)),
  );

  // The icon travels in the same file, in the key the mods already read.
  check(
    "the Look File's icon is published in the key the mods read",
    publishedIcons.s8 === "🚀",
    JSON.stringify(publishedIcons),
  );
  check(
    "the row wears the icon of the file",
    listed.includes("🚀"),
    listed.join(" | ").slice(0, 200),
  );

  // A project with no Look File wears the derived colour.
  check(
    "a project with no Look File wears the derived colour",
    published.s9 === colour("another-project"),
    JSON.stringify(published),
  );

  // A Look File that cannot be parsed, and one that cannot be read, wear
  // the derived colour too: a bad file never leaves a space without one.
  check(
    "a Look File that cannot be parsed wears the derived colour",
    published.s10 === colour("another-project"),
    JSON.stringify(published),
  );
  check(
    "a Look File that cannot be read wears the derived colour",
    published.s11 === colour("another-project"),
    JSON.stringify(published),
  );
  check(
    "a Look File that is broken leaves no icon behind",
    !publishedIcons.s10 && !publishedIcons.s11,
    JSON.stringify(publishedIcons),
  );

  // The Look File is read at the root of the checkout, so a worktree
  // carries the file of the branch it is on.
  check(
    "a worktree carries the Look File of its branch",
    published.s12 === "#5b8def",
    JSON.stringify(published),
  );
  check(
    "the branch's Look File is not the checkout's",
    published.s12 !== published.s8,
    JSON.stringify(published),
  );
  check(
    "the branch's icon is published too",
    publishedIcons.s12 === "svg:server",
    JSON.stringify(publishedIcons),
  );
  check(
    "a branch without a Look File falls back to the derived colour",
    published.s6 === colour("pungitore-workspace"),
    JSON.stringify(published),
  );

  // A folder that is not a repository has its Look File in the folder.
  check(
    "a folder that is not a repository has its Look File in the folder",
    published.s14 === "#b0895c",
    JSON.stringify(published),
  );
  check(
    "the Look File of a folder is read in the folder",
    readLook.some((c) => (c.args ?? []).includes("/folder-look/.pungitore/look.json")),
    JSON.stringify(readLook.map((c) => c.args)),
  );
  check(
    "the icon of a folder is published too",
    publishedIcons.s14 === "📦",
    JSON.stringify(publishedIcons),
  );

  // A space on another machine has its Look File read there: the machine
  // the space lives on resolves the look, not this one.
  check(
    "the Look File of a space on another machine is read on the machine the space lives on",
    readLook.some(
      (c) =>
        c.options?.on === "desktop" &&
        (c.args ?? []).includes("/home/u/PROJECTS/a-project/.pungitore/look.json"),
    ),
    JSON.stringify(readLook.map((c) => [c.args, c.options])),
  );
  check(
    "a space on another machine wears the colour of its Look File",
    published.s13 === "#d9649a",
    JSON.stringify(published),
  );
  check(
    "a space on another machine wears the icon of its Look File",
    publishedIcons.s13 === "🌊",
    JSON.stringify(publishedIcons),
  );
  check(
    "the colour it wears is the one that machine holds, not one derived here",
    published.s13 === "#d9649a" && published.s13 !== colour("a-project"),
    JSON.stringify([published.s13, colour("a-project")]),
  );

  // The tabs and the pane header draw the same colour, out of the same key.
  console.log("the tabs and the pane header wear it too");
  const tabsBefore = COLORS.length;
  const Tabs = await load("herdr-tabs");
  const tabs = new Tabs({});
  tabs.init(undefined, cx);
  tabs.render(cx);
  const tabWorn = COLORS.slice(tabsBefore);
  check(
    "the tab wears the colour of the space it belongs to",
    tabWorn.some((c) => c.value === deepen(published.s2, 0.4)),
    JSON.stringify(tabWorn.slice(0, 10)),
  );

  const headerBefore = COLORS.length;
  overlayProps = { pane: "p1" };
  const PaneMod = await load("herdr-pane");
  const paneHeader = new PaneMod({});
  paneHeader.init(undefined, cx);
  paneHeader.render(cx);
  const paneWorn = COLORS.slice(headerBefore);
  check(
    "the pane header wears the colour of the space the pane lives in",
    paneWorn.some((c) => c.value === deepen(published.s1, 0.4)),
    JSON.stringify(paneWorn.slice(0, 10)),
  );

  // --- the repository the picker opens -------------------------------------
  //
  // The picker opens a repository as a space: the space is made where the
  // checkout is, on the machine the person asked for. The colour of that
  // space is the colour of its project, and it is the sidebar that resolves
  // it — it asks git about every space it shows, and the space the picker
  // made is one of them. The picker writes no colour of its own: what it
  // gives the sidebar is the folder the checkout lives in, and from there
  // the project is found (ADR-0041, ADR-0043, ADR-0045).
  console.log("the repository the picker opens");

  // From here on the mock makes the space a mod asks for, so that the
  // sidebar has one to answer about.
  makesSpaces = true;

  overlayProps = { mode: "list", machine: "desktop", overlay: "ov9" };
  const Opener = await load("herdr-repos");
  const onDesktop = new Opener({});
  onDesktop.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const openedBase = CLICKS.length;
  onDesktop.render(cx);
  // The repositories, newest first: the third one is the repository whose
  // checkout sits in a folder that is not named after it.
  const openRow = (row) => CLICKS[openedBase + row * 2];

  openRow(2)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const madeSpace = spaces.find(
    (s) => s.machine === "desktop" && s.folder === "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
  );
  check(
    "the picker makes the space where the checkout is",
    !!madeSpace && madeSpace.name === "pungitore-workspace",
    JSON.stringify(spaces.map((s) => [s.id, s.name, s.folder, s.machine])),
  );

  // The sidebar asks git about the space the picker made, and finds its
  // project the way it finds every space's.
  sidebar.checkNew(cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const openedRowBefore = COLORS.length;
  sidebar.render(cx);
  const openedWorn = COLORS.slice(openedRowBefore);
  const publishedOpened = calls.writes.filter((w) => w.key === "space.colors").pop()?.value ?? {};

  check(
    "a repository opened by the picker wears the colour of its project",
    publishedOpened[madeSpace?.id] === colour("pungitore-workspace"),
    JSON.stringify(publishedOpened),
  );
  check(
    "and not the teal the mods fall back to",
    !!publishedOpened[madeSpace?.id] && publishedOpened[madeSpace.id] !== "#22a99a",
    JSON.stringify(publishedOpened),
  );
  check(
    "the picker and the sidebar agree about the colour of the same repository",
    // The picker names the space after the repository; the sidebar colours
    // it after the repository its remote names. The folder it sits in
    // decides nothing.
    publishedOpened[madeSpace?.id] === colour("pungitore-workspace") &&
      publishedOpened[madeSpace.id] !== colour("PungitoreWorkspace"),
    JSON.stringify([publishedOpened[madeSpace?.id], colour("pungitore-workspace"), colour("PungitoreWorkspace")]),
  );
  check(
    "a repository opened on the other machine wears the same colour as the same repository opened on this one",
    publishedOpened[madeSpace?.id] === published.s3 && published.s3 === colour("pungitore-workspace"),
    JSON.stringify([publishedOpened[madeSpace?.id], published.s3]),
  );
  check(
    "and the project of that space is looked for where the space lives",
    calls.exec.some(
      (c) =>
        c.command === "cat" &&
        c.options?.on === "desktop" &&
        String((c.args ?? [])[0]).startsWith("/home/u/Downloads/PROJECTS/PungitoreWorkspace"),
    ),
    JSON.stringify(calls.exec.filter((c) => c.command === "cat").map((c) => [c.args, c.options])),
  );
  check(
    "the row of the space the picker made wears the colour of the project",
    openedWorn.some((c) => c.value === deepen(colour("pungitore-workspace"), 0.34)),
    JSON.stringify(openedWorn.slice(0, 10)),
  );
  check(
    "opening a repository changes no other space's colour",
    Object.entries(published).every(([id, c]) => publishedOpened[id] === c),
    JSON.stringify([published, publishedOpened]),
  );

  // The repository is opened again: the space that is already open is
  // brought to the front, and no second space is made for it.
  const openedBefore = calls.run.filter(
    (c) => c.name === "space.new" && c.args.folder === "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
  ).length;
  openRow(2)({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(
    "the space that is already open is brought to the front",
    calls.run.some((c) => c.name === "space.select" && c.args.id === madeSpace?.id),
    JSON.stringify(calls.run.filter((c) => c.name.startsWith("space."))),
  );
  check(
    "and no second space is made for it",
    calls.run.filter(
      (c) => c.name === "space.new" && c.args.folder === "/home/u/Downloads/PROJECTS/PungitoreWorkspace",
    ).length === openedBefore,
    JSON.stringify(calls.run.filter((c) => c.name === "space.new")),
  );
  check(
    "and it still wears the colour of its project",
    publishedOpened[madeSpace?.id] === colour("pungitore-workspace"),
    JSON.stringify(publishedOpened),
  );

  // --- the look dialog ----------------------------------------------------
  //
  // The dialog that chooses the look of a project writes the project's Look
  // File, at the root of the checkout, and offers a button that commits that
  // one file and nothing else. The mod writes; the person commits.
  console.log("the look dialog");

  const lookModule = await loadModule("herdr-look");

  // The colours the dialog offers and the colours the sidebar derives from
  // are the same fourteen swatches. The two mods are copied separately and
  // cannot import each other, so this is what keeps them from drifting.
  check(
    "the dialog offers the same swatches the sidebar derives from",
    JSON.stringify(lookModule.SWATCHES) === JSON.stringify(sidebarModule.SWATCHES),
    `${JSON.stringify(lookModule.SWATCHES)} and ${JSON.stringify(sidebarModule.SWATCHES)}`,
  );
  check("the swatches are the fourteen of Herdr", lookModule.SWATCHES?.length === 14, String(lookModule.SWATCHES?.length));

  // The dialog and the sidebar read the Look File the same way.
  const samples = ['{"color":"#e2564a","icon":"🚀"}', '{"color":"#e2564a"}', '{"icon":"🚀"}', '{"color":"red"}', "{", "[]"];
  check(
    "the dialog and the sidebar read the Look File the same way",
    samples.every((s) => JSON.stringify(lookModule.lookOf(s)) === JSON.stringify(sidebarModule.lookOf(s))),
    JSON.stringify(samples.map((s) => [lookModule.lookOf(s), sidebarModule.lookOf(s)])),
  );

  overlayProps = { space: "s1", overlay: "ov-look" };
  const look = new lookModule.default({});
  look.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 30));

  let lookError = null;
  try {
    look.render(cx);
  } catch (err) {
    lookError = err;
  }
  check("renders without throwing", !lookError, lookError ? String(lookError.message) : "");

  // Choosing a colour writes the Look File of the project. The space works
  // in /repo/src; the file lives at the root of the checkout, in /repo.
  const swatch = handlerFor("swatch-e2564a");
  check("the colour swatches are there", !!swatch);
  swatch?.({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const written = calls.files.find((w) => w.path === "/repo/.pungitore/look.json");
  check("choosing a colour writes the Look File", !!written, JSON.stringify(calls.files));
  check("the file holds the colour", !!written && JSON.parse(written.text).color === "#e2564a", written?.text);
  check(
    "the file is not written in the folder the space works in",
    !calls.files.some((w) => w.path === "/repo/src/.pungitore/look.json"),
    JSON.stringify(calls.files.map((w) => w.path)),
  );
  check(
    "nothing is committed until the person presses the button",
    !calls.exec.some((c) => (c.args ?? []).includes("commit")),
    JSON.stringify(calls.exec.map((c) => c.args)),
  );

  // Choosing an icon keeps the colour, and the icon travels in the same file.
  const rocket = handlerFor("emoji-128640");
  check("the emoji are there", !!rocket);
  rocket?.({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const withIcon = calls.files.filter((w) => w.path === "/repo/.pungitore/look.json").pop();
  check("choosing an icon keeps the colour", !!withIcon && JSON.parse(withIcon.text).color === "#e2564a", withIcon?.text);
  check("the file holds the icon too", !!withIcon && JSON.parse(withIcon.text).icon === "🚀", withIcon?.text);

  // "Let Herdr choose" takes the colour away and leaves the icon.
  const automatic = handlerFor("look-color-auto");
  check("the button that lets Herdr choose is there", !!automatic);
  automatic?.({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const chosen = calls.files.filter((w) => w.path === "/repo/.pungitore/look.json").pop();
  check("'Let Herdr choose' takes the colour out of the file", !!chosen && (JSON.parse(chosen.text).color ?? null) === null, chosen?.text);
  check("'Let Herdr choose' leaves the icon", !!chosen && JSON.parse(chosen.text).icon === "🚀", chosen?.text);

  // The colour comes back, and the file holds both again.
  swatch?.({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const bothAgain = calls.files.filter((w) => w.path === "/repo/.pungitore/look.json").pop();
  check(
    "the colour comes back and the icon stays",
    !!bothAgain && JSON.parse(bothAgain.text).color === "#e2564a" && JSON.parse(bothAgain.text).icon === "🚀",
    bothAgain?.text,
  );

  // The button that commits the Look File, and nothing else.
  const commit = handlerFor("look-commit");
  check("the commit button is there", !!commit);
  const execBefore = calls.exec.length;
  commit?.({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const git = calls.exec.slice(execBefore).filter((c) => c.command === "git");
  const staged = git.find((c) => (c.args ?? []).includes("add"));
  const committed = git.find((c) => (c.args ?? []).includes("commit"));
  check(
    "the button stages the Look File",
    !!staged && (staged.args ?? []).includes(".pungitore/look.json"),
    JSON.stringify(git.map((c) => c.args)),
  );
  check(
    "the commit carries the Look File alone",
    !!committed &&
      committed.args[committed.args.length - 1] === ".pungitore/look.json" &&
      committed.args.filter((a) => String(a).startsWith(".")).length === 1,
    JSON.stringify(committed?.args),
  );
  check(
    "the commit is made in the checkout, not in the folder the space works in",
    !!committed && committed.options?.cwd === "/repo",
    JSON.stringify(committed?.options),
  );
  check(
    "the commit says what changed and why",
    !!committed &&
      committed.args.some((a) => String(a).includes("#e2564a")) &&
      committed.args.some((a) => String(a).includes("same look on every machine")),
    JSON.stringify(committed?.args),
  );

  // A space that lives on another machine: its Look File is read there, and
  // it cannot be written from here — Herdr's file API writes on this
  // computer only.
  overlayProps = { space: "s13", overlay: "ov-away" };
  const remote = new lookModule.default({});
  remote.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const awayClicks = CLICKS.length;
  const awayTextBefore = TEXT.length;
  let awayError = null;
  try {
    remote.render(cx);
  } catch (err) {
    awayError = err;
  }
  const awayText = TEXT.slice(awayTextBefore);
  check(
    "the dialog of a space on another machine renders without throwing",
    !awayError,
    awayError ? String(awayError.message) : "",
  );

  // The sentence that says where the colour of such a space is changed. It
  // is found by what it says, not by where it sits, so that the heading
  // about the machine cannot stand in for it.
  const awaySentence = awayText.find((s) => /changed/i.test(s));
  check(
    "a space on another machine is told where its colour is changed",
    !!awaySentence && /colour/i.test(awaySentence),
    awayText.join(" | ").slice(0, 300),
  );
  check(
    "the sentence names the machine the space lives on",
    !!awaySentence && awaySentence.includes("desktop"),
    awayText.join(" | ").slice(0, 300),
  );

  // The buttons of that dialog: the one that closes it, and nothing else.
  // Herdr's file API writes on this computer only, so a button that would
  // write here would write the wrong file on the wrong computer.
  const awayButtons = [...new Set(CLICK_IDS.slice(awayClicks))];
  check(
    "a space on another machine offers no button that writes here",
    awayButtons.length > 0 && awayButtons.every((id) => id === "look-close"),
    awayButtons.join(", "),
  );

  // And none of them writes: every button of that dialog pressed, and
  // nothing is written on this computer and nothing is committed.
  const awayFiles = calls.files.length;
  const awayGit = calls.exec.filter((c) => c.command === "git").length;
  const awayLast = CLICKS.length;
  for (let i = awayClicks; i < awayLast; i++) {
    try {
      CLICKS[i]({}, cx);
    } catch (err) {
      awayError = awayError ?? err;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 30));
  check(
    "the buttons of a space on another machine do not throw",
    !awayError,
    awayError ? String(awayError.message) : "",
  );
  check(
    "no button of a space on another machine writes a file here",
    calls.files.length === awayFiles,
    JSON.stringify(calls.files.slice(awayFiles)),
  );
  check(
    "no button of a space on another machine commits anything",
    calls.exec.filter((c) => c.command === "git").length === awayGit,
    JSON.stringify(calls.exec.filter((c) => c.command === "git").slice(awayGit).map((c) => c.args)),
  );
  check(
    "the Look File of a space on another machine is read there",
    calls.readOn.includes("desktop"),
    JSON.stringify(calls.readOn),
  );
  check(
    "the Look File of a space on this computer is read here",
    calls.readOn.includes(null),
    JSON.stringify(calls.readOn),
  );

  // Two clicks in a row, on two different colours: the second arrives while
  // the first write is still in flight, so the file it is compared against
  // has already moved. The second click must not be refused with a sentence
  // about a file that changed under the hand — and the colour that was
  // clicked last must be the one that is left.
  overlayProps = { space: "s1", overlay: "ov-race" };
  const race = new lookModule.default({});
  race.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 30));
  race.render(cx);
  const raceBefore = TEXT.length;
  handlerForLast("swatch-3fae6a")?.({}, cx);
  handlerForLast("swatch-e2564a")?.({}, cx);
  await new Promise((resolve) => setTimeout(resolve, 30));
  race.render(cx);
  const raceText = TEXT.slice(raceBefore);
  check(
    "two clicks in a row are not an error",
    !raceText.some((s) => s.includes("could not be written")),
    raceText.join(" | ").slice(0, 200),
  );
  check(
    "and the colour that was clicked last is the one that is left",
    JSON.parse(calls.files.filter((w) => w.path === "/repo/.pungitore/look.json").pop()?.text ?? "{}").color === "#e2564a",
    JSON.stringify(calls.files.slice(-3).map((w) => w.text)),
  );
  // --- the sessions mod ----------------------------------------------------
  //
  // The mod that writes down the conversations that are running, and puts them
  // back when the machine comes back. The mock machine holds a terminal
  // running Claude Code, with the session file Claude Code writes for it, one
  // terminal that belongs to another machine, and one whose session never had
  // a message.

  console.log("sessions mod");

  // The terminal running an agent, the terminal of another machine, the plain
  // shell a terminal comes back as after a shutdown, and the agent whose
  // session never had a message.
  const sessAgent = {
    address: "t9",
    title: "Claude Code",
    cwd: "/repo/src",
    state: "live",
    labels: { "herdr.space": "sp9", "herdr.tab": "tb9" },
    foreground: { argv: ["claude", "--dangerously-skip-permissions"], name: "claude", pid: 9999, cwd: "/repo/src" },
  };
  const sessOther = {
    address: "desktop/t9",
    title: "Claude Code",
    cwd: "/repo/src",
    state: "live",
    foreground: { argv: ["claude"], name: "claude", pid: 8888, cwd: "/repo/src" },
  };
  const sessShell = {
    address: "t9",
    title: "person@machine:/repo/src",
    cwd: "/repo/src",
    state: "live",
    labels: { "herdr.space": "sp9", "herdr.tab": "tb9" },
    foreground: { argv: ["/bin/bash"], name: "bash", pid: 555, cwd: "/repo/src" },
  };
  const sessEmpty = {
    address: "t8",
    title: "Claude Code",
    cwd: "/repo/src",
    state: "live",
    labels: { "herdr.space": "sp8", "herdr.tab": "tb8" },
    foreground: { argv: ["claude"], name: "claude", pid: 8888, cwd: "/repo/src" },
  };
  const sessSwap = (address, terminal) => {
    const at = terminals.findIndex((t) => t.address === address);
    if (at < 0) terminals.push(terminal);
    else terminals[at] = terminal;
  };

  terminals.push(sessAgent, sessOther, sessEmpty);
  const SessModule = (await loadModule("pungitore-sessions")).default;
  const sessionsView = new SessModule({});
  sessionsView.init(undefined, cx);
  await new Promise((resolve) => setTimeout(resolve, 60));

  const sessReadLedger = async () => {
    try {
      return JSON.parse(await mockFs.readFile("/home/u/.config/herdr-app/sessions/ledger.json", "utf8"));
    } catch {
      return null;
    }
  };
  const sessSends = () => calls.hc.filter((a) => a?.[0] === "send");

  let sessLedger = await sessReadLedger();
  check("writes the ledger under Herdr's app home", sessLedger !== null);
  check(
    "writes down the session of the terminal running Claude Code",
    sessLedger?.sessions?.t9?.id === "sess-1",
    JSON.stringify(sessLedger?.sessions ?? {}),
  );
  check("writes down the folder the session works in", sessLedger?.sessions?.t9?.cwd === "/repo/src");
  check(
    "writes down the space and the tab the terminal belongs to",
    sessLedger?.sessions?.t9?.space === "sp9" && sessLedger?.sessions?.t9?.tab === "tb9",
    JSON.stringify(sessLedger?.sessions?.t9 ?? {}),
  );
  check(
    "writes down the program the session was started with",
    JSON.stringify(sessLedger?.sessions?.t9?.argv) === JSON.stringify(["claude", "--dangerously-skip-permissions"]),
    JSON.stringify(sessLedger?.sessions?.t9?.argv ?? []),
  );
  check(
    "leaves another machine's terminal alone",
    !sessLedger?.sessions?.["desktop/t9"],
    JSON.stringify(Object.keys(sessLedger?.sessions ?? {})),
  );

  // The strip under the dock says how many conversations are saved.
  const sessStripBefore = TEXT.length;
  sessionsView.render(cx);
  check(
    "says how many conversations are saved",
    TEXT.slice(sessStripBefore).some((s) => s.includes("2 ses")),
    TEXT.slice(sessStripBefore).join(" | "),
  );

  // The conversation is closed by hand: the terminal is a plain shell again
  // and the core is the same one. Nothing is resumed, and the entry is gone.
  sessSwap("t9", sessShell);
  calls.hc.length = 0;
  await sessionsView.tick(cx);
  check(
    "does not resume a conversation that was closed on purpose",
    sessSends().length === 0,
    JSON.stringify(calls.hc),
  );
  sessLedger = await sessReadLedger();
  check("and forgets it", !sessLedger?.sessions?.t9, JSON.stringify(sessLedger?.sessions ?? {}));

  // The machine comes back: the terminal is a plain shell again and the core
  // is a new one.
  sessSwap("t9", sessAgent);
  await sessionsView.tick(cx);
  sessLedger = await sessReadLedger();
  check("writes the session down again", sessLedger?.sessions?.t9?.id === "sess-1");
  corePid = 7777;
  sessSwap("t9", sessShell);
  calls.hc.length = 0;
  await sessionsView.tick(cx);
  const sessSent = sessSends();
  check("puts the conversation back", sessSent.length === 1, JSON.stringify(calls.hc));
  check(
    "resumes the exact session, in its folder, with the flags that are safe",
    sessSent[0]?.[2] === "cd '/repo/src' && claude --resume sess-1 --dangerously-skip-permissions",
    String(sessSent[0]?.[2] ?? ""),
  );

  // A session that never had a message has no transcript: there is no
  // conversation to go back to, and the terminal is left alone.
  sessSwap("t8", {
    ...sessEmpty,
    foreground: { argv: ["/bin/bash"], name: "bash", pid: 556, cwd: "/repo/src" },
  });
  calls.hc.length = 0;
  await sessionsView.tick(cx);
  check(
    "does not resume a conversation that does not exist",
    sessSends().length === 0,
    JSON.stringify(calls.hc),
  );
  sessLedger = await sessReadLedger();
  check("and forgets it", !sessLedger?.sessions?.t8, JSON.stringify(sessLedger?.sessions ?? {}));

  // The strip says that the conversations were put back.
  const sessStripAfter = TEXT.length;
  sessionsView.render(cx);
  check(
    "says that the conversations were put back",
    TEXT.slice(sessStripAfter).some((s) => s.includes("sesión retomada")),
    TEXT.slice(sessStripAfter).join(" | "),
  );

  terminals.length = 0;
  terminals.push(
    { address: "t1", title: "Claude Code", cwd: "/repo/src", foreground: { cwd: "/repo/src" } },
    { address: "t2", title: "person@machine:/tmp", cwd: "/tmp", foreground: { cwd: "/tmp" } },
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
