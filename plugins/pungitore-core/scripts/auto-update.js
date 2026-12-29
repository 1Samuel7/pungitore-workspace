#!/usr/bin/env node
"use strict";
// auto-update.js — keeps the installed workflow in step with the repository.
//
//   auto-update.js             check, and update if there is something new
//   auto-update.js --force     check now, ignoring the time between checks
//   auto-update.js --status    say what is installed and what is available
//
// It runs from a SessionStart hook. Two rules shape it:
//
//   1. It never breaks the session. Every failure ends in silence: a machine
//      without network, a repository that moved, a plugin that refuses to
//      update — none of that is the session's business.
//   2. It says something only when it did something. A hook that prints on
//      every session is noise, and noise is what people learn to ignore.
//
// It is written in Node rather than in shell because a hook runs on every
// machine the workflow is installed on, and the shell is not the same one
// everywhere: Git Bash on Windows, bash on Linux. Node is the same on both,
// and the Learning Loop already needs it.
//
// The check is throttled: the repository is asked at most every few hours, so
// opening twenty sessions does not mean twenty fetches.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const MARKETPLACE = "pungitore-workspace";
const PREFIX = "pungitore-";
const THROTTLE_HOURS = Number(process.env.PUNGITORE_UPDATE_HOURS || 6);
const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const STATE_DIR = path.join(CONFIG_DIR, "pungitore");
const CHECK_FILE = path.join(STATE_DIR, "last-check");
const LOG_FILE = path.join(STATE_DIR, "auto-update.log");

const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const STATUS = args.includes("--status");

function say(text) {
  process.stdout.write(text + "\n");
}

function note(text) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${text}\n`);
  } catch {
    /* the log is a convenience, never a reason to fail */
  }
}

function run(command, argv, options = {}) {
  const result = spawnSync(command, argv, {
    encoding: "utf8",
    timeout: options.timeout || 30000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout || "";
}

// A command that is only asked whether it worked: its output does not
// matter, and an empty output is not a failure.
function succeeds(command, argv, timeout = 30000) {
  const result = spawnSync(command, argv, {
    encoding: "utf8",
    timeout,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return !result.error && result.status === 0;
}

// ---------------------------------------------------------------- the checkout

function marketplaceCheckout() {
  const listed = run("claude", ["plugin", "marketplace", "list", "--json"]);
  if (listed) {
    try {
      const rows = JSON.parse(listed);
      const list = Array.isArray(rows) ? rows : rows.marketplaces || [];
      for (const row of list) {
        const name = (row.name || row.id || "").split("@")[0];
        if (name !== MARKETPLACE) continue;
        const where = row.installLocation || row.installPath || row.path || row.location;
        if (where && fs.existsSync(path.join(where, ".git"))) return where;
      }
    } catch {
      /* the listing was not what it should be: fall through to the guess */
    }
  }
  const guess = path.join(CONFIG_DIR, "plugins", "marketplaces", MARKETPLACE);
  if (fs.existsSync(path.join(guess, ".git"))) return guess;
  return null;
}

// ------------------------------------------------------------------ versions

function versionOrder(a, b) {
  const left = String(a).split(".").map(Number);
  const right = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const l = left[i] || 0;
    const r = right[i] || 0;
    if (l !== r) return l < r ? -1 : 1;
  }
  return 0;
}

// The versions the repository offers, read from the remote branch rather than
// from the checkout: the checkout is one `git pull` behind, and the whole
// point of this script is to find out what has not arrived yet.
//
// The version that counts is the one in each plugin's own manifest, not the
// one the marketplace entry carries: it is the plugin's manifest that decides
// what gets installed. The marketplace entry is only the list of names.
function availableVersions(checkout) {
  if (!succeeds("git", ["-C", checkout, "fetch", "--quiet", "--no-tags", "origin"])) {
    return null;
  }
  let ref = "origin/main";
  if (!succeeds("git", ["-C", checkout, "rev-parse", "--verify", "--quiet", ref])) ref = "origin/HEAD";
  const manifest = run("git", ["-C", checkout, "show", `${ref}:.claude-plugin/marketplace.json`]);
  if (manifest === null) return null;

  let entries = [];
  try {
    entries = JSON.parse(manifest).plugins || [];
  } catch {
    return null;
  }

  const found = [];
  for (const plugin of entries) {
    const name = plugin.name || "";
    if (!name) continue;
    let version = "";
    const own = run("git", ["-C", checkout, "show", `${ref}:plugins/${name}/.claude-plugin/plugin.json`]);
    if (own !== null) {
      try {
        version = JSON.parse(own).version || "";
      } catch {
        version = "";
      }
    }
    if (!version) version = plugin.version || "";
    if (version) found.push({ name, version });
  }
  return found;
}

function installedVersions() {
  const listed = run("claude", ["plugin", "list", "--json"]);
  if (!listed) return [];
  try {
    const rows = JSON.parse(listed);
    const list = Array.isArray(rows) ? rows : rows.plugins || [];
    return list
      .map((row) => ({ id: row.id || "", version: row.version || "" }))
      .filter((row) => row.id && row.version);
  } catch {
    return [];
  }
}

// -------------------------------------------------------------------- timing

function hoursSinceLastCheck() {
  try {
    const then = Number(fs.readFileSync(CHECK_FILE, "utf8").trim());
    if (!then) return 9999;
    return (Date.now() / 1000 - then) / 3600;
  } catch {
    return 9999;
  }
}

function touchCheck() {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(CHECK_FILE, String(Math.floor(Date.now() / 1000)));
  } catch {
    /* the throttle is a convenience, never a reason to fail */
  }
}

// ---------------------------------------------------------------------- main

function main() {
  const checkout = marketplaceCheckout();
  if (!checkout) return 0;

  if (STATUS) {
    say("installed:");
    for (const row of installedVersions()) say(`  ${row.id} ${row.version}`);
    say("");
    say("available:");
    const available = availableVersions(checkout);
    if (available) for (const row of available) say(`  ${row.name} ${row.version}`);
    else say("  (the repository could not be reached)");
    return 0;
  }

  if (!FORCE && hoursSinceLastCheck() < THROTTLE_HOURS) return 0;
  touchCheck();

  const available = availableVersions(checkout);
  if (!available) {
    note("failed: the repository could not be reached");
    return 0;
  }

  const installed = installedVersions();
  const outdated = [];
  for (const candidate of available) {
    if (!candidate.name.startsWith(PREFIX)) continue;
    const current = installed.find((row) => row.id === `${candidate.name}@${MARKETPLACE}`);
    if (!current) continue;
    if (versionOrder(current.version, candidate.version) < 0) {
      outdated.push({ name: candidate.name, from: current.version, to: candidate.version });
    }
  }

  if (outdated.length === 0) return 0;
  note(`outdated: ${JSON.stringify(outdated)}`);

  // The marketplace first: the plugin versions live in its manifest, and a
  // plugin that is not in the catalog cannot be updated.
  if (!succeeds("claude", ["plugin", "marketplace", "update", MARKETPLACE], 120000)) {
    note("failed: the marketplace could not be updated");
    return 0;
  }

  const changed = [];
  for (const item of outdated) {
    const id = `${item.name}@${MARKETPLACE}`;
    const done =
      succeeds("claude", ["plugin", "update", id, "-y"], 120000) ||
      succeeds("claude", ["plugin", "update", id], 120000);
    if (done) {
      changed.push(`${item.name} ${item.from} -> ${item.to}`);
      note(`updated: ${item.name} ${item.from} -> ${item.to}`);
    } else {
      note(`could not update: ${item.name} ${item.from} -> ${item.to}`);
    }
  }

  if (changed.length === 0) return 0;

  say(`El workflow se actualizó al abrir la sesión: ${changed.join(", ")}`);
  say("Se aplica del todo al reiniciar Claude Code.");
  return 0;
}

process.exit(main());
