// test-sandbox.mjs — the flags a sandboxed session runs with.
//
// The sandbox is Claude Code's own: `--worktree` makes the checkout and the
// branch and runs the session inside them, and the settings layer turns on
// the sandbox that keeps the session's commands inside that checkout.
//
// The script beside the to-do dialog composes those flags, and both the
// bridge and the panel ask it for them, so the two paths cannot drift apart.
// This suite runs that script against a real repository in a temporary
// directory: the flags it prints, the name it gives the checkout, the line it
// adds to .gitignore, and the answer it gives when the folder is not a
// repository at all.
//
// Run it: node plugins/pungitore-herdr/scripts/test-sandbox.mjs

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "..", "mods", "pungitore-confirm", "sandbox.sh");
const require = createRequire(import.meta.url);
const { flags, settings } = require(join(HERE, "..", "server", "sandbox.js"));

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// A repository to sandbox in.
function repository() {
  const dir = mkdtempSync(join(tmpdir(), "pungitore-sandbox-"));
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "config", "user.email", "p@example.com"]);
  execFileSync("git", ["-C", dir, "config", "user.name", "p"]);
  writeFileSync(join(dir, "file.txt"), "hello\n");
  execFileSync("git", ["-C", dir, "add", "-A"]);
  execFileSync("git", ["-C", dir, "commit", "-qm", "initial"]);
  return dir;
}

const root = mkdtempSync(join(tmpdir(), "pungitore-sandbox-suite-"));
try {
  // --- the flags ---------------------------------------------------------

  const dir = repository();
  const composed = await flags(dir, "Fix the login bug");

  console.log("the flags");
  check("the session gets a checkout of its own", !!composed && composed[0] === "--worktree", JSON.stringify(composed));
  check(
    "the checkout is named after the work",
    !!composed && composed[1] === "fix-the-login-bug",
    JSON.stringify(composed),
  );
  check("the sandbox travels with the session", !!composed && composed[2] === "--settings", JSON.stringify(composed));

  let layer = null;
  try {
    layer = JSON.parse(composed[3]);
  } catch {
    layer = null;
  }
  check("the settings layer is valid JSON", !!layer, composed ? String(composed[3]) : "no flags");
  check("the sandbox is on", !!layer && layer.sandbox && layer.sandbox.enabled === true, JSON.stringify(layer));
  check(
    "a sandbox that cannot be set up refuses the command rather than running it bare",
    !!layer && layer.sandbox.failIfUnavailable === true,
    JSON.stringify(layer),
  );
  check(
    "a command inside the sandbox is not asked for a second time",
    !!layer && layer.sandbox.autoAllowBashIfSandboxed === true,
    JSON.stringify(layer),
  );
  check(
    "the to-do itself is not in the command line",
    !!composed && !composed.some((part) => String(part).includes("Fix the login bug")),
    JSON.stringify(composed),
  );

  // --- the repository stays clean ----------------------------------------

  console.log("the repository");
  const ignore = join(dir, ".gitignore");
  check("the checkout is ignored", existsSync(ignore) && readFileSync(ignore, "utf8").includes(".claude/worktrees/"));
  const ignored = execFileSync("git", ["-C", dir, "check-ignore", ".claude/worktrees/fix-the-login-bug"], {
    encoding: "utf8",
  }).trim();
  check("git agrees that it is ignored", ignored.includes(".claude/worktrees/"), ignored);

  // The line is written once: a second session does not add it again.
  const again = await flags(dir, "Another to-do");
  const lines = readFileSync(ignore, "utf8").split("\n").filter((line) => line.trim() === ".claude/worktrees/");
  check("the line is written once", lines.length === 1, readFileSync(ignore, "utf8"));
  check("the second checkout is named after its own work", !!again && again[1] === "another-to-do", JSON.stringify(again));

  // --- a folder that is not a repository ----------------------------------

  console.log("outside a repository");
  const plain = mkdtempSync(join(tmpdir(), "pungitore-sandbox-plain-"));
  check("there is no sandbox to give it", (await flags(plain, "Some to-do")) === null);
  let code = 0;
  try {
    execFileSync("bash", [SCRIPT, plain, "Some to-do", settings()], { stdio: "pipe" });
  } catch (err) {
    code = err.status;
  }
  check("the script says so with its own code", code === 3, String(code));
  rmSync(plain, { recursive: true, force: true });

  // --- a to-do with nothing to name the checkout after --------------------

  console.log("a to-do with no words");
  const nameless = await flags(dir, "   ");
  check("the checkout still has a name", !!nameless && nameless[1] === "session", JSON.stringify(nameless));

  rmSync(dir, { recursive: true, force: true });
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
