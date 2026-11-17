// test-mod.mjs — runs the panel mod against a mock Herdr.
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

import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const MOD = join(HERE, "..", "mod", "main.js");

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
  "size", "size_full", "flex_none", "rounded", "rounded_full", "bg", "text_size",
  "text_color", "font_semibold", "truncate", "min_w", "gap", "px", "py", "pb", "p",
  "items_center", "justify_between", "w_full", "children", "child", "id",
  "cursor_pointer", "hover", "on_click", "when", "overflow_y_scrollbar",
];

const TEXT = []; // every string the view would show
const CLICKS = []; // every click handler the view installed

// An element: callable to continue the chain, and readable for its methods.
// Anything else is the mistake this test exists to catch.
function element(label) {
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
          return proxy;
        };
      }
      return () => proxy;
    },
  });
  return proxy;
}

const calls = { exec: [], run: [], notify: [] };

const spaces = [
  { id: "s1", name: "PungitorePlugin", folder: "/repo", machine: null, branch: "main", tabs: [] },
  { id: "s2", name: "Other", folder: "/other", machine: null, branch: "dev", tabs: [] },
];

const agents = [{ address: "t1", space: "s1", status: "working", title: "~/repo", app: "claude-code" }];

const theme = {
  surface: "#111", foreground: "#eee", muted: "#999", dim: "#666",
  accent: "#0af", hover: "#222", working: "#fa0", blocked: "#f00",
  done: "#0f0", idle: "#888", unknown: "#777",
};

const mockHerdr = {
  spaces: () => spaces,
  agents: () => agents,
  theme: () => theme,
  checking: () => false,
  home: () => "/home/u",
  exec: async (command, args, options) => {
    calls.exec.push({ command, args, options });
    if (command === "cat" && String(args[0]).endsWith("/repo/TODO.md")) {
      return { code: 0, stdout: "# To-do\n\n- [ ] First to-do\n- [ ] Second to-do\n", stderr: "" };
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
    return { code: 1, stdout: "", stderr: "no such file" };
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
};

const mockBase = {
  h_flex: () => element("h_flex"),
  v_flex: () => element("v_flex"),
};

// --- run it ----------------------------------------------------------------

const root = mkdtempSync(join(tmpdir(), "pungitore-mod-"));
try {
  const mods = { "gpui-kit": mockKit, "gpui-base": mockBase, herdr: mockHerdr };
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

  const target = join(root, "panel.mjs");
  copyFileSync(MOD, target);
  const { default: Pungitore } = await import(pathToFileURL(target).href);

  const view = new Pungitore({});
  const notified = [];
  const cx = {
    timer: { every: () => ({}) },
    notify: () => notified.push(true),
  };

  view.init(undefined, cx);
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
  check("reads the repository's TODO.md", calls.exec.some((c) => c.command === "cat" && c.args[0].endsWith("/repo/TODO.md")));
  check("shows the first to-do", TEXT.some((s) => s.includes("First to-do")), TEXT.join(" | ").slice(0, 200));
  check("shows the second to-do", TEXT.some((s) => s.includes("Second to-do")));
  check("names the repository", TEXT.some((s) => s === "repo"), TEXT.join(" | ").slice(0, 200));
  check("shows the agent status", TEXT.some((s) => s.includes("working")));
  check("shows the branch", TEXT.some((s) => s.includes("main")));
  check("leaves a space without a TODO.md out", !TEXT.some((s) => s.includes("other")));
  check(
    "reads the published count of waiting lessons",
    calls.exec.some((c) => c.command === "grep" && String(c.args[c.args.length - 1]).includes("plugins/data")),
    JSON.stringify(calls.exec.map((c) => c.command)),
  );
  check("shows how many lessons are waiting", TEXT.some((s) => s === "3 waiting"), TEXT.join(" | ").slice(0, 200));

  // Clicking a to-do starts it.
  if (CLICKS.length) {
    CLICKS[0]({}, cx);
    check("clicking a to-do starts a session", calls.run.some((c) => c.name === "tab.new" && c.args.task === "First to-do"), JSON.stringify(calls.run));
    check("the session goes to the space's folder", calls.run.some((c) => c.args.folder === "/repo"));
  } else {
    check("the view installed a click handler", false);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
