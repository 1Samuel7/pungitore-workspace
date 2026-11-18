#!/usr/bin/env node
"use strict";
// curate.js — the Curator: it keeps the learned library small.
//
// A promoted lesson is a skill, so its body is read only when a task calls for
// it. What is left in every session is the index: one line per skill. That
// index grows unless something takes the unused entries out of it, and this is
// that something: it counts how often each learned skill was invoked, marks
// the ones that have not been, and archives the ones that have been ignored
// for long enough.
//
// The rules are Hermes Agent's, copied where they fit: an archived skill is
// never deleted, only moved and restorable; a skill that was never used gets
// a grace period before it can be archived; a pinned skill is left alone; and
// the pass runs on an interval rather than on every session.
//
// Subcommands:
//   list                 the learned skills and how often each was used
//   run                  count the usage, then stale and archive
//   restore <slug>       bring an archived skill back
//
// Options:
//   --scope global|project   which library (default: global)
//   --project DIR            the project, for --scope project
//   --stale-days N           unused for this long is stale (default: 14)
//   --archive-days N         unused for this long is archived (default: 30)
//   --interval-hours N       do nothing if the last pass was this recent (default: 24)
//   --transcripts DIR        where the transcripts are (default: ~/.claude/projects)
//   --now ISO                the time to judge by, for a test
//   --dry-run                say what would happen, change nothing
//   --quiet                  print only when something changed

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const STATE_FILE = ".usage.json";
const ARCHIVE_DIR = ".archive";
const CREATED_BY = "pungitore";
const DEFAULT_STALE_DAYS = 14;
const DEFAULT_ARCHIVE_DAYS = 30;
const DEFAULT_INTERVAL_HOURS = 24;
const DAY_MS = 24 * 60 * 60 * 1000;

// --- arguments ---------------------------------------------------------------

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item.startsWith("--")) {
      const key = item.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    } else {
      args._.push(item);
    }
  }
  return args;
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

// --- where the library lives -------------------------------------------------

function skillsDir(scope, project) {
  if (scope === "project") {
    const dir = project || process.cwd();
    return path.join(dir, ".claude", "skills");
  }
  return path.join(os.homedir(), ".claude", "skills");
}

function transcriptsDir(args) {
  if (typeof args.transcripts === "string") return args.transcripts;
  return path.join(os.homedir(), ".claude", "projects");
}

// --- the usage record --------------------------------------------------------
//
// A sidecar file next to the skills, the way Hermes keeps it: the skill
// itself carries nothing but what the model reads, and the bookkeeping lives
// beside it.

function readState(dir) {
  const file = path.join(dir, STATE_FILE);
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object" && parsed.skills && typeof parsed.skills === "object") {
      return { last_run_at: parsed.last_run_at || null, skills: parsed.skills };
    }
  } catch {
    // A missing or broken record is not a reason to refuse: the library is
    // still there, and the next pass writes a new record.
  }
  return { last_run_at: null, skills: {} };
}

function writeState(dir, state) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, STATE_FILE), `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function learnedSkills(state) {
  return Object.entries(state.skills).filter(([, record]) => record && record.created_by === CREATED_BY);
}

// --- counting the usage ------------------------------------------------------
//
// A skill is used when the Skill tool is called with its name. The
// transcripts hold that call, so the count is a fact about the past and not an
// estimate.

function transcriptFiles(dir, since) {
  const found = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...transcriptFiles(full, since));
      continue;
    }
    if (!entry.name.endsWith(".jsonl")) continue;
    // Only the transcripts written since the last pass have to be read: an
    // invocation is counted once, when it is first seen.
    if (since !== null) {
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      if (stat.mtimeMs <= since) continue;
    }
    found.push(full);
  }
  return found;
}

// Every call of the Skill tool in one transcript, with the time of the call.
function usageIn(file) {
  const uses = [];
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return uses;
  }
  for (const line of text.split("\n")) {
    // Most lines are tool results and injected reminders. The ones that
    // matter name the Skill tool, and there are few of them.
    if (!line.includes('"Skill"')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = entry?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (block?.type !== "tool_use" || block?.name !== "Skill") continue;
      const name = block?.input?.skill;
      if (typeof name !== "string" || !name) continue;
      const at = typeof entry.timestamp === "string" ? entry.timestamp : null;
      uses.push({ name, at });
    }
  }
  return uses;
}

// The calls, by skill name. A transcript that is read again — because it was
// written to after the last pass — carries its old calls with it, so the
// count is fixed later, against the time of the last call already counted.
function countUsage(args, since) {
  const calls = new Map();
  let files = 0;
  for (const file of transcriptFiles(transcriptsDir(args), since)) {
    files += 1;
    for (const use of usageIn(file)) {
      const list = calls.get(use.name);
      if (list) list.push(use.at);
      else calls.set(use.name, [use.at]);
    }
  }
  return { calls, files };
}

// --- the pass ----------------------------------------------------------------

function daysSince(iso, now) {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return null;
  return (now - then) / DAY_MS;
}

function archiveSkill(dir, slug, dryRun) {
  const from = path.join(dir, slug);
  const to = path.join(dir, ARCHIVE_DIR, slug);
  if (!fs.existsSync(from)) return false;
  if (dryRun) return true;
  fs.mkdirSync(path.join(dir, ARCHIVE_DIR), { recursive: true });
  fs.renameSync(from, to);
  return true;
}

function restoreSkill(dir, slug) {
  const from = path.join(dir, ARCHIVE_DIR, slug);
  const to = path.join(dir, slug);
  if (!fs.existsSync(from)) return false;
  if (fs.existsSync(to)) fail(`${to} already exists; restore it by hand`);
  fs.renameSync(from, to);
  return true;
}

function commandRun(args) {
  const scope = typeof args.scope === "string" ? args.scope : "global";
  const dir = skillsDir(scope, args.project);
  const state = readState(dir);
  const now = typeof args.now === "string" ? Date.parse(args.now) : Date.now();
  if (Number.isNaN(now)) fail(`--now is not a time: ${args.now}`);

  const staleDays = Number(args["stale-days"] ?? DEFAULT_STALE_DAYS);
  const archiveDays = Number(args["archive-days"] ?? DEFAULT_ARCHIVE_DAYS);
  const intervalHours = Number(args["interval-hours"] ?? DEFAULT_INTERVAL_HOURS);
  const dryRun = args["dry-run"] === true;
  const quiet = args.quiet === true;

  const learned = learnedSkills(state);
  if (learned.length === 0) {
    if (!quiet) process.stdout.write("no learned skills to curate\n");
    return;
  }

  // The pass runs on an interval, not on every session: the transcripts are
  // read once, and a library that has not had time to change is not read
  // again.
  const lastRun = state.last_run_at ? Date.parse(state.last_run_at) : null;
  if (!args.force && lastRun !== null && !Number.isNaN(lastRun)) {
    const sinceLast = (now - lastRun) / (60 * 60 * 1000);
    // The guard is about running too often. A pass dated before the last one
    // is not too recent — it is a pass someone asked for.
    if (sinceLast >= 0 && sinceLast < intervalHours) {
      if (!quiet) {
        process.stdout.write(
          `last pass was ${Math.round(sinceLast)} hours ago; the next one is in ${Math.ceil(intervalHours - sinceLast)} hours\n`
        );
      }
      return;
    }
  }

  const { calls, files } = countUsage(args, lastRun === null || Number.isNaN(lastRun) ? null : lastRun);
  const lines = [`read ${files} transcript${files === 1 ? "" : "s"}`];
  // The changes are kept apart from the notes: in quiet mode only the
  // changes are printed, so a session that starts and finds nothing to do
  // pays nothing for it.
  const changes = [];
  let changed = 0;

  for (const [slug, record] of learned) {
    // Only the calls that were not counted before are counted now: a
    // transcript read twice would otherwise count the same call twice.
    const stamps = calls.get(slug) || [];
    const fresh = stamps.filter(
      (at) => !at || !record.last_counted_at || at > record.last_counted_at
    );
    if (fresh.length) {
      record.use_count = (record.use_count || 0) + fresh.length;
      const dated = fresh.filter(Boolean).sort();
      const last = dated.length ? dated[dated.length - 1] : null;
      if (last && (!record.last_used_at || last > record.last_used_at)) {
        record.last_used_at = last;
      }
      if (last) record.last_counted_at = last;
    }
    if (record.pinned === true) {
      record.state = "active";
      lines.push(`${slug}: pinned, left alone (${record.use_count || 0} uses)`);
      continue;
    }
    // A skill that was never used is judged from the day it was written, and
    // it cannot be archived before it has had the grace period: a lesson
    // learned yesterday has not had its chance yet.
    const activity = record.last_used_at || record.created_at;
    const idle = daysSince(activity, now);
    if (idle === null) {
      lines.push(`${slug}: no record of when it was written, left alone`);
      continue;
    }
    const age = daysSince(record.created_at, now);
    if (record.use_count === 0 && age !== null && age < staleDays) {
      record.state = "active";
      lines.push(`${slug}: never used, ${Math.max(0, Math.ceil(age))} days old, kept (${record.use_count || 0} uses)`);
      continue;
    }
    if (idle >= archiveDays) {
      const moved = archiveSkill(dir, slug, dryRun);
      record.state = "archived";
      record.archived_at = new Date(now).toISOString();
      changed += 1;
      const line = `${slug}: unused for ${Math.floor(idle)} days, ${moved ? "archived" : "already gone"} (recoverable from ${path.join(dir, ARCHIVE_DIR)})`;
      lines.push(line);
      changes.push(line);
      continue;
    }
    if (idle >= staleDays) {
      record.state = "stale";
      changed += 1;
      const line = `${slug}: unused for ${Math.floor(idle)} days, stale`;
      lines.push(line);
      changes.push(line);
      continue;
    }
    record.state = "active";
    lines.push(`${slug}: ${record.use_count || 0} uses, last ${record.last_used_at || "never"}`);
  }

  if (!dryRun) {
    state.last_run_at = new Date(now).toISOString();
    writeState(dir, state);
  }
  if (quiet) {
    // Only what changed, and nothing at all when nothing did: the pass runs
    // at the start of a session, and a session that finds nothing to do
    // should not pay for the finding.
    if (changes.length) process.stdout.write(`${changes.join("\n")}\n`);
    return;
  }
  lines.push(changed === 0 ? "nothing changed" : `${changed} changed`);
  process.stdout.write(`${lines.join("\n")}\n`);
}

function commandList(args) {
  const scope = typeof args.scope === "string" ? args.scope : "global";
  const dir = skillsDir(scope, args.project);
  const state = readState(dir);
  const learned = learnedSkills(state);
  if (learned.length === 0) {
    process.stdout.write("no learned skills\n");
    return;
  }
  for (const [slug, record] of learned) {
    const last = record.last_used_at || "never";
    process.stdout.write(
      `${slug}: ${record.state || "active"}, ${record.use_count || 0} uses, last ${last}\n`
    );
  }
}

function commandRestore(args) {
  const slug = args._[1];
  if (!slug) fail("restore needs the slug of a skill");
  const scope = typeof args.scope === "string" ? args.scope : "global";
  const dir = skillsDir(scope, args.project);
  const state = readState(dir);
  if (!restoreSkill(dir, slug)) fail(`${slug} is not in ${path.join(dir, ARCHIVE_DIR)}`);
  if (state.skills[slug]) {
    state.skills[slug].state = "active";
    delete state.skills[slug].archived_at;
    writeState(dir, state);
  }
  process.stdout.write(`restored ${slug}\n`);
}

// --- the run -----------------------------------------------------------------

const args = parseArgs(process.argv.slice(2));
const command = args._[0];

try {
  switch (command) {
    case "list":
      commandList(args);
      break;
    case "run":
      commandRun(args);
      break;
    case "restore":
      commandRestore(args);
      break;
    default:
      process.stderr.write(
        "usage: curate.js list | run | restore <slug> [--scope global|project] [--project DIR] [--stale-days N] [--archive-days N] [--interval-hours N] [--transcripts DIR] [--now ISO] [--dry-run] [--quiet]\n"
      );
      process.exit(1);
  }
} catch (err) {
  // The pass runs at the start of a session. A library that cannot be read is
  // not a reason to fail the session: the error goes to the log and the
  // library stays as it was.
  process.stderr.write(`curate: ${err && err.message ? err.message : err}\n`);
  process.exit(0);
}
