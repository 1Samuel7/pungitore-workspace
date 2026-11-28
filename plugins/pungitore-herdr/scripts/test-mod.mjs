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

import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODS = join(HERE, "..", "mods");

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
  "size", "size_full", "flex_none", "flex_1", "rounded", "rounded_full", "bg",
  "h_full", "max_h", "min_w", "w_full",
  "text_size", "text_color", "font_semibold", "font_medium", "truncate",
  "min_w", "min_h", "gap", "px", "py", "pb", "pt", "p", "h", "w", "items_center",
  "justify_between", "justify_end", "justify_center", "w_full", "children",
  "child", "id", "cursor_pointer", "hover", "on_click", "when",
  "overflow_y_scrollbar", "border_1", "border_color", "track_focus",
  "on_key_down", "on_mouse_down", "opacity",
];

const TEXT = []; // every string the view would show
const CLICKS = []; // every click handler the view installed, with the id of the element it is on
const COLORS = []; // every colour the view would paint with

// An element: callable to continue the chain, and readable for its methods.
// Anything else is the mistake this test exists to catch.
function element(label) {
  let id = null;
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
          id = value;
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
          // The id travels with the handler: a test that has to guess which
          // button it is clicking is a test that clicks the wrong one.
          CLICKS.push({ id, handler });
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

const calls = { exec: [], run: [], notify: [], read: [], overlays: [], closed: [], writes: [] };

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

const panes = [
  { pane: "p1", tab: "t1", terminal: "t1", cwd: "/repo/src", branch: "main", focused: true, status: "working" },
  { pane: "p2", tab: "t2", terminal: "t2", cwd: "/other", branch: "dev", focused: false, status: "idle" },
];

const focus = { space: "s1", tab: "t1", pane: "p1", terminal: "t1", cwd: "/repo/src", shown: null, agent: null };

// What an overlay is opened with, set by the test before a mod is initialised.
let overlayProps = {};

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
};

const mockHerdr = {
  spaces: () => spaces,
  agents: () => agents,
  panes: () => panes,
  focused: () => focus,
  props: () => overlayProps,
  themes: () => [
    { name: "atom-one-dark", colors: { background: "#111", foreground: "#eee" } },
    { name: "tron-blue", colors: { background: "#000", foreground: "#fff" } },
  ],
  shared: (key) => store[key],
  setShared: (key, value) => {
    calls.writes.push({ key, value });
    store[key] = value;
    return null;
  },
  theme: () => theme,
  checking: () => false,
  home: () => "/home/u",
  appHome: () => "/home/u/.config/herdr-app",
  readTextFile: async (path) => {
    calls.read.push(path);
    if (path === "/repo/TODO.md") {
      return "# To-do\n\n- [ ] First to-do\n- [ ] Second to-do\n";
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
  exec: async (command, args, options) => {
    calls.exec.push({ command, args, options });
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
      // The sandbox script, run by its text: the flags it prints are the
      // ones the session runs with.
      return {
        code: 0,
        stdout: "--worktree\nfirst-to-do\n--settings\n{\"sandbox\":{\"enabled\":true}}\n",
        stderr: "",
      };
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
    return null;
  },
  notify: (n) => {
    calls.notify.push(n);
    return "n1";
  },
};

const mockKit = {
  View: class {
    constructor(props) {
      this.props = props;
    }
  },
  div: () => element("div"),
  svg: () => element("svg"),
};

const mockBase = {
  h_flex: () => element("h_flex"),
  v_flex: () => element("v_flex"),
  Input: { new: () => element("Input") },
  InputState: {
    new: (options) => ({
      value: () => options.value ?? "",
      set_value: () => {},
      on: () => {},
      focus: () => {},
    }),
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
        plugins: vdir({
          cache: vdir({
            "pungitore-workspace": vdir({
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

  const load = async (name) => {
    const target = join(root, `${name}.mjs`);
    // Herdr's `fs` is not Node's: point the mod at the shim, so a call the
    // shim does not have fails here instead of inside Herdr.
    const source = readFileSync(join(MODS, name, "main.js"), "utf8").replace(/"fs\/promises"/g, '"fs-promises-mock"');
    writeFileSync(target, source);
    const mod = await import(pathToFileURL(target).href);
    return mod.default;
  };

  const cx = {
    timer: {
      every: () => ({}),
      // The handler has to run, or the panel's fast path never fires.
      after: (ms, handler) => setTimeout(() => handler(cx), ms ?? 0),
    },
    notify: () => {},
    focus_handle: () => ({}),
    // The Herdr panel starts its reads with a spawn, and a click stops the
    // click from carrying on to whatever is behind it.
    spawn: (fn) => {
      Promise.resolve(fn(cx));
      return {};
    },
    stop_propagation: () => {},
  };

  // --- the panel ----------------------------------------------------------

  const Pungitore = await load("pungitore-panel");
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
  check("shows the first to-do", TEXT.some((s) => s.includes("First to-do")), TEXT.join(" | ").slice(0, 200));
  check("shows the second to-do", TEXT.some((s) => s.includes("Second to-do")));
  check("names the repository", TEXT.some((s) => s === "repo"), TEXT.join(" | ").slice(0, 200));
  check("shows the agent status", TEXT.some((s) => s.includes("working")));
  check("shows the branch", TEXT.some((s) => s.includes("main")));
  check("leaves the other space out", !TEXT.some((s) => s.includes("other")));
  check("does not show the space's stale folder", !TEXT.some((s) => s === "stale"));
  check("is titled To-dos", TEXT.some((s) => s === "To-dos"), TEXT.join(" | ").slice(0, 200));
  check("shows the repository's list", TEXT.some((s) => s === "This repository"), TEXT.join(" | ").slice(0, 200));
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

  // Clicking a to-do asks first: it opens the dialog, it does not start a session.
  if (CLICKS.length) {
    CLICKS[0].handler({}, cx);
    const overlay = calls.overlays[0];
    check("clicking a to-do opens the confirmation", !!overlay && overlay.mod === "pungitore-confirm", JSON.stringify(calls.overlays));
    check(
      "the dialog carries the to-do",
      !!overlay && overlay.props && overlay.props.text === "First to-do",
      JSON.stringify(overlay && overlay.props),
    );
    check(
      "the dialog carries the space and the folder",
      !!overlay && overlay.props && overlay.props.space === "s1" && overlay.props.folder === "/repo",
      JSON.stringify(overlay && overlay.props),
    );
    check("clicking a to-do starts nothing by itself", calls.run.length === 0, JSON.stringify(calls.run));
  } else {
    check("the view installed a click handler", false);
  }

  // The quick to-dos: the box ticks the to-do, the text opens the dialog, and
  // the cross drops it. The handlers were installed in that order.
  console.log("quick to-dos");
  const toggle = CLICKS[2].handler;
  const open = CLICKS[3].handler;
  const drop = CLICKS[4].handler;
  check("the quick to-do installed its three handlers", !!toggle && !!open && !!drop, `${CLICKS.length} handlers`);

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
  const clickFor = (id) => {
    const hit = CLICKS.filter((c) => c.id === id).pop();
    return hit ? hit.handler : null;
  };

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
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
