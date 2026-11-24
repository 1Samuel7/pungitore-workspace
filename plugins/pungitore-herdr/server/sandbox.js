"use strict";
// sandbox.js — the flags a session started through the bridge runs with.
//
// The sandbox is Claude Code's own: `--worktree` makes the checkout and the
// branch and runs the session inside them, and the settings layer turns on
// the sandbox that keeps the session's commands inside the checkout.
//
// The flags are composed by the script beside the to-do dialog, so the bridge
// and the panel cannot drift apart. This module finds that script and runs it.

const { execFile } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");

// The dialog's folder is where the script lives: the dialog is installed
// next to it, and a mod cannot reach the plugin's own folder at runtime.
const SCRIPT = path.join(__dirname, "..", "mods", "pungitore-confirm", "sandbox.sh");
const SETTINGS = path.join(__dirname, "..", "mods", "pungitore-confirm", "sandbox.json");

// The settings layer as one line: it travels as a single argument.
function settings() {
  return JSON.stringify(JSON.parse(readFileSync(SETTINGS, "utf8")));
}

// The flags for a session started in `folder`, named after `text`.
//
// null when the folder is not in a git repository: there is no checkout to
// isolate the session in, and the caller runs the agent plainly.
function flags(folder, text) {
  return new Promise((resolve) => {
    execFile(
      "bash",
      [SCRIPT, folder, text || "", settings()],
      { timeout: 20000 },
      (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        const lines = stdout.split("\n").filter((line) => line.length > 0);
        resolve(lines.length ? lines : null);
      }
    );
  });
}

module.exports = { flags, settings };
