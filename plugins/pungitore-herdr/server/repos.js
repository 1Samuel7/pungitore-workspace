"use strict";
// repos.js — the person's own GitHub repositories, and the space one of them
// becomes.
//
// The script that finds the checkout of a repository and clones it when it is
// missing lives in the mod's own folder, so the dialog and the bridge cannot
// disagree about where a repository lands (ADR-0040).
//
// Nothing here talks to Herdr: the functions take the way to run a program as
// an argument, so the bridge and the test speak the same words.

const { execFile } = require("node:child_process");
const path = require("node:path");

// The script, in the plugin's own copy of the mod.
const PLACE = path.join(__dirname, "..", "mods", "herdr-repos", "place.sh");

// The same script on another machine, where the setup is installed. It is run
// with bash, so the bit of executable does not matter.
const REMOTE_PLACE =
  'for d in "${HERDR_APP_HOME:-}" "$HOME/.config/herdr-app"; do ' +
  '[ -n "$d" ] && [ -f "$d/mods/herdr-repos/place.sh" ] && ' +
  'exec bash "$d/mods/herdr-repos/place.sh"';

// The name a repository may be given: the letters, the digits, the dot, the
// dash and the underscore. Nothing else, because the name goes into a shell
// command.
function safeName(name) {
  const text = String(name ?? "").trim();
  return /^[A-Za-z0-9._-]+$/.test(text) ? text : "";
}

// A value said to a shell: quoted, so a space or a quote in it changes
// nothing.
function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

// The list of the repositories, read with gh, the newest first.
async function listRepositories(exec) {
  const result = await exec({
    argv: [
      "gh",
      "repo",
      "list",
      "--json",
      "name,visibility,primaryLanguage,pushedAt,url",
      "--limit",
      "100",
    ],
  });
  if (result.code !== 0) return { error: "gh" };
  let parsed = null;
  try {
    parsed = JSON.parse(result.stdout || "[]");
  } catch {
    return { error: "gh" };
  }
  const list = (Array.isArray(parsed) ? parsed : [])
    .filter((r) => r && typeof r.name === "string" && r.name)
    .map((r) => ({
      name: r.name,
      visibility: r.visibility || null,
      language: r.primaryLanguage && r.primaryLanguage.name ? r.primaryLanguage.name : null,
      pushedAt: r.pushedAt || null,
    }))
    // The newest first: the work I did lately is the work I am looking for.
    .sort((a, b) => String(b.pushedAt || "").localeCompare(String(a.pushedAt || "")));
  return { list };
}

// Where the repository is, or where it will be: the checkout the machine
// already has, the one an open space sits in, or a clone of it in the
// Projects Root.
//
// The folders are the ones the open spaces stand in: a repository that is
// already open is opened again, and not cloned a second time (ADR-0042).
async function placeRepository(exec, name, machine, folders = []) {
  const safe = safeName(name);
  if (!safe) return { error: "bad-request" };
  const known = folders.filter((f) => typeof f === "string" && f.startsWith("/"));
  const args = [safe, ...known];
  const result = machine
    ? await exec({ line: remoteLine(args), on: machine, timeout: 600 })
    : await exec({ argv: ["bash", PLACE, ...args], timeout: 600 });
  const [kind, ...rest] = String(result.stdout || "").split("\n")[0].split("\t");
  const value = rest.join("\t");
  if (kind === "folder") return { folder: value };
  if (kind === "taken") return { error: "taken", folder: value };
  if (kind === "error") {
    if (value === "missing-gh") return { error: "missing-gh" };
    if (value === "bad-request") return { error: "bad-request" };
    return { error: "clone" };
  }
  return { error: "scan" };
}

// The script's own command on another machine, with the arguments said to
// the shell.
function remoteLine(args) {
  const said = args.map(shellQuote).join(" ");
  return `${REMOTE_PLACE} ${said}; done; exit 1`;
}

// The spaces that are already open, told by the terminals in them: the
// bridge cannot ask the app for its spaces, but every terminal says which
// space it is in and where it stands.
function spacesOf(terminals) {
  const found = new Map();
  for (const terminal of terminals || []) {
    const folder = (terminal.foreground && terminal.foreground.cwd) || terminal.cwd;
    const space = terminal.labels && terminal.labels["herdr.space"];
    if (!folder || !space) continue;
    if (!found.has(folder)) found.set(folder, space);
  }
  return found;
}

// The space that already holds the repository, if the folders say so: the
// folder of the space is the checkout, or is inside it.
function spaceFor(folders, folder) {
  if (!folder) return null;
  for (const [where, id] of folders) {
    if (where === folder || where.startsWith(`${folder}/`)) return { id, folder: where };
  }
  return null;
}

// The app's own command line. A space belongs to the app and not to the
// core, so this is the only way to make one.
function appCommand(command, args) {
  return new Promise((resolve) => {
    execFile(
      "herdr-app",
      ["do", command, JSON.stringify(args)],
      { timeout: 30000 },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          output: String(stdout || "").trim(),
          error: err ? String(stderr || err.message || "").trim() : null,
        });
      },
    );
  });
}

module.exports = {
  PLACE,
  REMOTE_PLACE,
  safeName,
  shellQuote,
  listRepositories,
  placeRepository,
  remoteLine,
  spacesOf,
  spaceFor,
  appCommand,
};
