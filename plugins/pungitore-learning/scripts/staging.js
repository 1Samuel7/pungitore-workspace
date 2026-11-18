#!/usr/bin/env node
"use strict";
// staging.js — the Staging Area, and the writing of what a lesson becomes.
//
// Subcommands:
//   list                     what is staged, and what has been promoted
//   rules                    the rule files that exist
//   promote --id ID --scope global|project --slug SLUG [--from FILE]
//            [--as skill|rule] [--description TEXT] [--paths GLOBS]
//   dismiss --id ID [--reason TEXT]
//
// The model decides what a lesson is; this script decides where it may live.
// A lesson is written as a skill by default — ~/.claude/skills/<slug>/SKILL.md
// — whose description every session reads and whose body a task reads when it
// calls for it. A lesson that must hold in every session whatever the task is
// is written as a rule instead: ~/.claude/rules/<slug>.md, read at the start
// of every session. Promotion may write to those two places and nowhere else
// — never to the global CLAUDE.md, never to Claude Code's Auto Memory. That
// boundary is here, in code, because a rule that admits no exception belongs
// in a hook and a rule that belongs in a hook has no business being written
// by a loop.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const MARKER = "<!-- pungitore-learning: staged candidates -->";
const PENDING_LINE = /^<!-- pungitore-learning: pending \d+ -->$/m;
const STAGING = "staging";
const PLUGIN_DIRS = path.join(os.homedir(), ".claude", "plugins", "data");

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

// --- the Staging Area --------------------------------------------------------

// The Staging Area is a `staging` directory inside a plugin's data directory.
// Which plugin wrote it is not the question; the marker in the file is.
function stagingDirs() {
  const dirs = [];
  // Every plugin's data directory, each with a `staging` inside it.
  let plugins;
  try {
    plugins = fs.readdirSync(PLUGIN_DIRS);
  } catch {
    plugins = [];
  }
  for (const plugin of plugins) dirs.push(path.join(PLUGIN_DIRS, plugin, STAGING));
  // A plugin's own hooks are handed ${CLAUDE_PLUGIN_DATA}; a skill is not.
  // When it is set — a hook, a test — it is one more place to look, and it is
  // already the plugin's own directory.
  const own = process.env.CLAUDE_PLUGIN_DATA;
  if (own) {
    dirs.push(path.join(own, STAGING));
    let nested;
    try {
      nested = fs.readdirSync(own);
    } catch {
      nested = [];
    }
    for (const plugin of nested) dirs.push(path.join(own, plugin, STAGING));
  }
  return [...new Set(dirs)];
}

function stagingFiles() {
  const found = [];
  for (const dir of stagingDirs()) {
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".md")) continue;
      const full = path.join(dir, name);
      let text;
      try {
        text = fs.readFileSync(full, "utf8");
      } catch {
        continue;
      }
      if (!text.includes(MARKER)) continue;
      found.push({ path: full, text });
    }
  }
  return found;
}

// A candidate block:
//   ### C1 — 2026-11-17T02:02:25Z — pending
//   the statement, over as many lines as it takes
function parseCandidates(text) {
  const candidates = [];
  const lines = text.split("\n");
  let current = null;
  for (const line of lines) {
    const heading = /^### (C\d+) — (.*?) — (.*)$/.exec(line);
    if (heading) {
      if (current) candidates.push(current);
      current = { id: heading[1], timestamp: heading[2], status: heading[3], body: [] };
      continue;
    }
    if (current) current.body.push(line);
  }
  if (current) candidates.push(current);
  return candidates.map((candidate) => ({
    ...candidate,
    body: candidate.body.join("\n").trim(),
  }));
}

function renderCandidates(candidates) {
  const blocks = candidates.map(
    (candidate) => `### ${candidate.id} — ${candidate.timestamp} — ${candidate.status}\n${candidate.body}\n`
  );
  return blocks.join("\n");
}

// Everything after the "## Candidates" heading is the candidates; the heading
// and the metadata above it are left alone.
function replaceCandidates(text, candidates) {
  const marker = "\n## Candidates\n";
  const at = text.indexOf(marker);
  if (at === -1) return text;
  return `${text.slice(0, at + marker.length)}\n${renderCandidates(candidates)}`;
}

// How many candidates are still waiting is published, so that another plugin
// can ask whether there is anything to promote without reading this file's
// format. The count is kept true whenever a candidate changes state: a
// candidate left pending would be raised again at the next Orientation
// Command, forever.
function writeCandidates(file, candidates) {
  const pending = candidates.filter((candidate) => candidate.status === "pending").length;
  const line = `<!-- pungitore-learning: pending ${pending} -->`;
  const withCount = PENDING_LINE.test(file.text)
    ? file.text.replace(PENDING_LINE, line)
    : file.text.replace(MARKER, `${MARKER}\n${line}`);
  fs.writeFileSync(file.path, replaceCandidates(withCount, candidates), "utf8");
}

// A candidate's id is only unique inside its own session — two sessions both
// have a C1. The id the model is given is therefore qualified with the
// session it came from, and a bare id is accepted only when it is
// unambiguous, because promoting the wrong candidate is worse than refusing.
function sessionIdOf(filePath) {
  return path.basename(filePath, ".md");
}

function qualifiedId(filePath, candidateId) {
  return `${sessionIdOf(filePath)}#${candidateId}`;
}

function findCandidate(id) {
  const qualified = /^([^#]+)#(C\d+)$/.exec(id);
  const hits = [];
  for (const file of stagingFiles()) {
    const candidates = parseCandidates(file.text);
    if (qualified) {
      if (sessionIdOf(file.path) !== qualified[1]) continue;
      const match = candidates.find((candidate) => candidate.id === qualified[2]);
      if (match) return { file, candidates, match };
      continue;
    }
    for (const match of candidates.filter((candidate) => candidate.id === id)) {
      hits.push({ file, candidates, match });
    }
  }
  if (hits.length === 0) return null;
  // A bare id that several sessions share points at the one still waiting.
  // When several are waiting, the name is not enough to choose between them.
  const open = hits.filter((hit) => hit.match.status === "pending");
  if (open.length > 1) {
    fail(
      `candidate ${id} is ambiguous; use the qualified id, for example ${qualifiedId(open[0].file.path, id)}`
    );
  }
  return open.length === 1 ? open[0] : hits[0];
}

// --- rules -------------------------------------------------------------------

function rulesDir(scope, project) {
  if (scope === "global") return path.join(os.homedir(), ".claude", "rules");
  if (scope === "project") return path.join(project, ".claude", "rules");
  return null;
}

function listRules(project) {
  const lines = [];
  for (const scope of ["global", "project"]) {
    const dir = rulesDir(scope, project);
    let names;
    try {
      names = fs.readdirSync(dir).filter((name) => name.endsWith(".md")).sort();
    } catch {
      lines.push(`${scope}: ${dir} (does not exist)`);
      continue;
    }
    if (names.length === 0) {
      lines.push(`${scope}: ${dir} (no rules)`);
      continue;
    }
    for (const name of names) lines.push(`${scope}: ${path.join(dir, name)}`);
  }
  return lines.join("\n");
}

// --- subcommands -------------------------------------------------------------

function commandList(args) {
  const files = stagingFiles();
  if (files.length === 0) {
    process.stdout.write("The Staging Area is empty.\n");
    return;
  }
  const blocks = files.map((file) => {
    const candidates = parseCandidates(file.text);
    const header = (file.text.match(/^# Candidate lessons — .*$/m) || ["# (unknown session)"])[0];
    const cwd = (file.text.match(/^- cwd: (.*)$/m) || ["- cwd: ?"])[0];
    const rows = candidates.map(
      (candidate) =>
        `  ${qualifiedId(file.path, candidate.id)}  [${candidate.status}]  ${candidate.timestamp}  ${candidate.body.split("\n")[0].slice(0, 160)}`
    );
    return `${header}\n  ${cwd}\n  file: ${file.path}\n${rows.join("\n")}\n`;
  });
  process.stdout.write(`${blocks.join("\n")}\n`);
  process.stdout.write(`${listRules(args.project || process.cwd())}\n`);
}

function commandRules(args) {
  process.stdout.write(`${listRules(args.project || process.cwd())}\n`);
}

function commandDismiss(args) {
  const id = args.id;
  if (!id || id === true) fail("dismiss needs --id <C1>");
  const found = findCandidate(id);
  if (!found) fail(`no candidate ${id} in the Staging Area`);
  if (found.match.status !== "pending") fail(`candidate ${id} is already ${found.match.status}`);
  const reason = typeof args.reason === "string" ? args.reason : "";
  found.match.status = `dismissed${reason ? `: ${reason}` : ""}`;
  writeCandidates(found.file, found.candidates);
  process.stdout.write(`dismissed ${id}\n`);
}

// A lesson can be written two ways. A rule is read in every session, whatever
// the task is, so it is for the few that must always hold. A skill is read
// when a task calls for it, so it is for the rest. The split is Hermes
// Agent's, and so is the Curator that keeps the skill library from growing
// without bound.
function skillsDir(scope, project) {
  if (scope === "project") return path.join(project, ".claude", "skills");
  return path.join(os.homedir(), ".claude", "skills");
}

// The description is the only part of a skill that every session reads, so it
// is short by rule: sixty characters, the limit Hermes uses.
const MAX_DESCRIPTION = 60;

// The usage record the Curator reads: which skills this loop learned, when
// they were written, and how often they have been used since.
function recordSkill(dir, slug) {
  const file = path.join(dir, ".usage.json");
  let state = { last_run_at: null, skills: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object" && parsed.skills && typeof parsed.skills === "object") {
      state = { last_run_at: parsed.last_run_at || null, skills: parsed.skills };
    }
  } catch {
    // A missing or broken record is not a reason to refuse the promotion.
  }
  state.skills[slug] = {
    created_by: "pungitore",
    created_at: new Date().toISOString(),
    use_count: 0,
    last_used_at: null,
    last_counted_at: null,
    state: "active",
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function writeSkill(dir, slug, description, body, force) {
  const target = path.join(dir, slug, "SKILL.md");
  if (fs.existsSync(target) && !force) {
    fail(`${target} already exists; pass --force to replace it`);
  }
  // The description is quoted, so a colon in it is not read as YAML.
  const quoted = `"${description.replace(/"/g, '\\"')}"`;
  const content = `---\nname: ${slug}\ndescription: ${quoted}\neffort: low\n---\n\n${body}\n`;
  try {
    fs.mkdirSync(path.join(dir, slug), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
  } catch (err) {
    fail(`could not write ${target}: ${err.message}`);
  }
  recordSkill(dir, slug);
  return target;
}

function commandPromote(args) {
  const id = args.id;
  if (!id || id === true) fail("promote needs --id <C1>");
  const scope = args.scope;
  if (scope !== "global" && scope !== "project") {
    fail("promote needs --scope global|project");
  }
  const slug = args.slug;
  if (!slug || slug === true || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    fail("promote needs --slug <lowercase-dashed-name>");
  }
  const project = args.project || process.cwd();
  // How the lesson is written: a skill by default, a rule when it must hold
  // in every session whatever the task.
  const as = typeof args.as === "string" ? args.as : "skill";
  if (as !== "skill" && as !== "rule") fail("promote needs --as skill|rule");
  const dir = as === "skill" ? skillsDir(scope, project) : rulesDir(scope, project);
  if (!dir) {
    fail("promote may only write to ~/.claude/skills/, ~/.claude/rules/ or <project>/.claude/");
  }

  const found = findCandidate(id);
  if (!found) fail(`no candidate ${id} in the Staging Area`);
  if (found.match.status !== "pending") fail(`candidate ${id} is already ${found.match.status}`);

  let body = "";
  if (typeof args.from === "string") {
    try {
      body = fs.readFileSync(args.from, "utf8");
    } catch (err) {
      fail(`could not read ${args.from}: ${err.message}`);
    }
  } else if (typeof args.body === "string") {
    body = args.body;
  } else {
    fail("promote needs --from <file> or --body <text>");
  }
  body = body.trim();
  if (!body) fail("the body is empty");

  let target;
  if (as === "skill") {
    const description = typeof args.description === "string" ? args.description.trim() : "";
    if (!description) {
      fail("a skill needs --description: the line that says when to read it");
    }
    if (description.length > MAX_DESCRIPTION) {
      fail(`the description is ${description.length} characters; the limit is ${MAX_DESCRIPTION}`);
    }
    target = writeSkill(dir, slug, description, body, args.force === true);
  } else {
    const rule = path.join(dir, `${slug}.md`);
    if (fs.existsSync(rule) && !args.force) {
      fail(`${rule} already exists; pass --force to replace it`);
    }
    let content = body;
    if (typeof args.paths === "string" && args.paths) {
      const globs = args.paths.split(",").map((glob) => glob.trim()).filter(Boolean);
      if (globs.length) {
        content = `---\npaths:\n${globs.map((glob) => `  - "${glob}"`).join("\n")}\n---\n\n${body}\n`;
      }
    }
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(rule, content.endsWith("\n") ? content : `${content}\n`, "utf8");
    } catch (err) {
      fail(`could not write ${rule}: ${err.message}`);
    }
    target = rule;
  }

  found.match.status = `promoted: ${scope}/${as}/${slug}`;
  writeCandidates(found.file, found.candidates);
  process.stdout.write(`promoted ${id} to ${target}\n`);
}

// --- the run -----------------------------------------------------------------

const args = parseArgs(process.argv.slice(2));
const command = args._[0];

switch (command) {
  case "list":
    commandList(args);
    break;
  case "rules":
    commandRules(args);
    break;
  case "promote":
    commandPromote(args);
    break;
  case "dismiss":
    commandDismiss(args);
    break;
  default:
    process.stderr.write(
      "usage: staging.js list | rules | promote --id C1 --scope global|project --slug NAME [--from FILE] [--as skill|rule] [--description TEXT] | dismiss --id C1 [--reason TEXT]\n"
    );
    process.exit(1);
}
