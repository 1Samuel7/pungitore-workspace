// pungitore-sessions — the conversations that come back with the machine.
//
// Herdr's core keeps a terminal alive while the window is closed, but a
// shutdown takes the terminal with it: what comes back is a plain shell in the
// same folder, with the same address and the same space and tab, and none of
// the conversation. While the agents run, this mod writes down which Claude
// Code session each terminal is in; when the machine comes back, it sends
// `claude --resume <id>` into the terminals that came back as plain shells.
//
// The book of record is `sessions/ledger.json` under Herdr's app home: it
// survives a shutdown because it is a file and not a memory.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { terminals, hc, home, appHome, checking, theme } from "herdr";
import * as fs from "fs/promises";

// Where the ledger lives. A mod may write under Herdr's app home and nowhere
// else, and this folder is ours: the app's own per-mod data sits beside it.
function ledgerPath() {
  return `${appHome()}/sessions/ledger.json`;
}

// The folder the ledger is in, made when it is written for the first time.
function ledgerDir() {
  const path = ledgerPath();
  return path.slice(0, path.lastIndexOf("/"));
}

// How often the terminals are read. The read is cheap, but it is also a read
// on every terminal of the machine, so it is not too fast.
const TICK_MS = 4000;

// How long the pid of the core is taken for. The core only changes when it is
// restarted, and that is rare.
const CORE_MS = 10000;

// An entry this old is dropped: the terminal it belonged to is long gone, and
// the ledger is a book of what is running, not a history.
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// The flags a session may be started with that are safe to start again: the
// same program, in the same mode, on the same model. The rest — a first
// message to send, a worktree to make, the session to resume — is left out.
const KEEP_FLAGS = new Set(["--dangerously-skip-permissions"]);
const KEEP_WITH_VALUE = new Set(["--permission-mode", "--model", "--effort"]);

// A terminal of another machine carries its name in the address. Those
// sessions live on that machine and are not ours to resume.
function isHere(address) {
  return Boolean(address) && !String(address).includes("/");
}

// Is this terminal running Claude Code?
function isClaude(terminal) {
  const fg = terminal?.foreground ?? null;
  if (!fg) return false;
  if (String(fg.name ?? "") === "claude") return true;
  if (/(^|\/)claude$/.test(String(fg.argv?.[0] ?? ""))) return true;
  return terminal?.status?.app === "claude-code";
}

// Is this terminal a plain shell, waiting for something to be typed at it?
function isShell(terminal) {
  const fg = terminal?.foreground ?? null;
  if (!fg) return false;
  if (isClaude(terminal)) return false;
  return /^(bash|sh|zsh|dash|fish)$/.test(String(fg.name ?? ""));
}

// The Claude Code session a running terminal is in. Claude Code writes one
// small file per running session, named after the process that runs it: the
// session's id, the folder it works in and the name it has on screen.
async function sessionOf(terminal) {
  const pid = terminal?.foreground?.pid ?? null;
  if (!pid) return null;
  try {
    const raw = await fs.readFile(`${home()}/.claude/sessions/${pid}.json`, "utf8");
    const data = JSON.parse(raw);
    if (!data?.sessionId) return null;
    return { id: String(data.sessionId), cwd: data.cwd ?? null, name: data.name ?? null };
  } catch {
    return null;
  }
}

// The flags of the program that are started again, and only those.
function flagsToKeep(argv) {
  const kept = [];
  const list = (argv ?? []).map((a) => String(a ?? ""));
  for (let i = 0; i < list.length; i++) {
    const arg = list[i];
    if (arg.startsWith("--") && arg.includes("=")) {
      if (KEEP_WITH_VALUE.has(arg.slice(0, arg.indexOf("=")))) kept.push(arg);
      continue;
    }
    if (KEEP_WITH_VALUE.has(arg)) {
      kept.push(arg);
      const value = list[i + 1];
      if (value !== undefined && !value.startsWith("-")) {
        kept.push(value);
        i += 1;
      }
      continue;
    }
    if (KEEP_FLAGS.has(arg)) kept.push(arg);
  }
  return kept;
}

// A shell argument, quoted so that a folder with a space in it is still one
// argument.
function quote(text) {
  return `'${String(text).replace(/'/g, `'\\''`)}'`;
}

// The folder Claude Code keeps the transcripts of a project in: the path of
// the project with every character that is not a letter or a digit turned
// into a dash.
function slug(path) {
  return String(path ?? "").replace(/[^a-zA-Z0-9]/g, "-");
}

// Is there a conversation to go back to? Claude Code writes a transcript per
// conversation, and a session that never had a message has none: there is
// nothing to resume, and the terminal is better left alone.
async function hasTranscript(entry) {
  if (!entry?.cwd || !entry?.id) return false;
  let names = [];
  try {
    names = await fs.readdir(`${home()}/.claude/projects/${slug(entry.cwd)}`);
  } catch {
    return false;
  }
  return names.includes(`${entry.id}.jsonl`);
}

// The command that puts a conversation back: the same program, in the same
// folder, told to continue the session it was in.
function resumeCommand(entry) {
  const parts = ["claude", "--resume", entry.id, ...flagsToKeep(entry.argv)];
  const command = parts.join(" ");
  return entry.cwd ? `cd ${quote(entry.cwd)} && ${command}` : command;
}

export default class Sessions extends View {
  init(_props, cx) {
    // What the last run of Herdr left behind, by terminal address.
    this.sessions = {};
    this.loaded = false;
    // The terminals already given their conversation back.
    this.tried = new Set();
    // How many conversations were put back, and when.
    this.restored = 0;
    this.restoredAt = 0;
    // The pid of the core, and when it was read.
    this.core = null;
    this.coreAt = 0;
    this.busy = false;
    cx.timer.every(TICK_MS, (cx) => this.tick(cx));
    cx.spawn(async (cx) => {
      await this.read();
      this.loaded = true;
      // The ledger is written straight away, so that it exists from the first
      // run: a machine that is turned off before any agent starts still has
      // the file the next one reads.
      if (!checking()) await this.write();
      await this.tick(cx);
    });
  }

  // The ledger on disk: what the last run of Herdr wrote down.
  async read() {
    this.sessions = {};
    try {
      const raw = await fs.readFile(ledgerPath(), "utf8");
      const data = JSON.parse(raw);
      const sessions = data?.sessions ?? null;
      if (sessions && typeof sessions === "object") this.sessions = sessions;
    } catch {
      // No ledger yet, or one that cannot be read: start an empty one.
      this.sessions = {};
    }
  }

  // The ledger on disk, written whole. It is small, and it is written as one
  // file so that a shutdown cannot leave half of it behind.
  async write() {
    const body = `${JSON.stringify({ version: 1, sessions: this.sessions }, null, 2)}\n`;
    try {
      await fs.mkdir(ledgerDir(), { recursive: true });
      await fs.writeFile(ledgerPath(), body);
    } catch (e) {
      console.log("ledger:", String(e?.message ?? e));
    }
  }

  // The pid of the core Herdr is talking to. A core that was started again
  // has a new pid, and that is what tells a terminal that was lost from one
  // whose conversation was closed on purpose.
  async corePid(force = false) {
    if (!force && this.coreAt && Date.now() - this.coreAt < CORE_MS) return this.core;
    let pid = null;
    try {
      const result = await hc(["server", "status", "--json"]);
      const raw = String(result.stdout ?? "");
      const start = raw.indexOf("{");
      const data = start < 0 ? null : JSON.parse(raw.slice(start));
      pid = data?.pid ?? null;
    } catch {
      pid = null;
    }
    this.core = pid === null || pid === undefined ? null : String(pid);
    this.coreAt = Date.now();
    return this.core;
  }

  // A tick: read the terminals, write down what runs in them, and put back
  // the conversations that were lost with the machine.
  async tick(cx) {
    if (checking()) return;
    if (!this.loaded) return;
    if (this.busy) return;
    this.busy = true;
    try {
      await this.record();
      await this.restore();
    } catch (e) {
      console.log("sessions:", String(e?.message ?? e));
    } finally {
      this.busy = false;
      cx.notify();
    }
  }

  // What every terminal is running, written down while it runs.
  async record() {
    let changed = false;
    const now = Date.now();
    const core = await this.corePid();
    for (const terminal of terminals()) {
      const address = terminal?.address ?? null;
      if (!isHere(address)) continue;
      if (!isClaude(terminal)) continue;
      const session = await sessionOf(terminal);
      if (!session) continue;
      const entry = {
        id: session.id,
        cwd: session.cwd ?? terminal?.foreground?.cwd ?? terminal?.cwd ?? null,
        argv: terminal?.foreground?.argv ?? [],
        space: terminal?.labels?.["herdr.space"] ?? null,
        tab: terminal?.labels?.["herdr.tab"] ?? null,
        name: terminal?.title ?? session.name ?? null,
        core,
        at: now,
      };
      const old = this.sessions[address] ?? null;
      if (!old || old.id !== entry.id || old.cwd !== entry.cwd || old.tab !== entry.tab || old.core !== entry.core) {
        this.sessions[address] = entry;
        changed = true;
      }
    }
    // An entry whose terminal is long gone is dropped: the ledger is a book
    // of what is running.
    const dropped = Object.entries(this.sessions).filter(([, entry]) => now - Number(entry.at ?? 0) > MAX_AGE_MS);
    for (const [address] of dropped) {
      delete this.sessions[address];
      changed = true;
    }
    if (changed) await this.write();
  }

  // A terminal that came back as a plain shell gets its conversation back.
  async restore() {
    let changed = false;
    for (const [address, entry] of Object.entries(this.sessions)) {
      if (this.tried.has(address)) continue;
      const terminal = terminals().find((t) => t?.address === address) ?? null;
      if (!terminal) continue;
      // The terminal is talking again: nothing to put back.
      if (isClaude(terminal)) continue;
      // It is doing something else: not ours to interrupt.
      if (!isShell(terminal)) continue;
      if (terminal?.state !== "live") continue;
      // The core that wrote this entry is the core that is running: the
      // conversation was closed here, on purpose, and it is not ours to open
      // it again.
      const core = await this.corePid(true);
      if (entry.core && entry.core === core) {
        delete this.sessions[address];
        changed = true;
        continue;
      }
      // The core was started again since the entry was written: the terminal
      // was lost and came back, and its conversation goes back with it.
      this.tried.add(address);
      // A session that never had a message has no transcript, and there is
      // no conversation to go back to: the entry goes, and the terminal is
      // left alone.
      if (!(await hasTranscript(entry))) {
        delete this.sessions[address];
        changed = true;
        continue;
      }
      const command = resumeCommand(entry);
      try {
        await hc(["send", address, command]);
        this.restored += 1;
        this.restoredAt = Date.now();
        console.log(`sessions: ${address} resumes ${entry.id}`);
      } catch (e) {
        console.log("sessions:", String(e?.message ?? e));
      }
    }
    if (changed) await this.write();
  }

  // The line under the dock: how many conversations are saved, and whether
  // some of them have just been put back.
  say() {
    const count = Object.keys(this.sessions).length;
    if (this.restored && Date.now() - (this.restoredAt ?? 0) < 20000) {
      return `${this.restored} ${this.restored === 1 ? "sesión retomada" : "sesiones retomadas"}`;
    }
    if (!count) return "sin sesiones guardadas";
    return `${count} ${count === 1 ? "sesión guardada" : "sesiones guardadas"}`;
  }

  render(cx) {
    const t = theme();
    return h_flex()
      .id("sessions-strip")
      .size_full()
      .px(10)
      .gap(6)
      .items_center()
      .text_size(10.5)
      .text_color(t.dim)
      .child(div().flex_none().child("↻"))
      .child(div().flex_1().truncate().child(this.say()));
  }
}
