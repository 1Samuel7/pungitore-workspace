// test-repos.mjs — the bridge's own repositories.
//
// The bridge lets an agent open one of the person's repositories as a space
// in Herdr. It uses the same script the dialog uses, so the two cannot
// disagree about where a repository lands, and it reuses the space that
// already holds the repository instead of cloning it a second time.
//
// This suite runs that code against a fake machine: what it asks the script,
// what it says when the script says no, and which space it opens when the
// repository is already open.
//
// Run it: node plugins/pungitore-herdr/scripts/test-repos.mjs

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const {
  PLACE,
  safeName,
  shellQuote,
  listRepositories,
  placeRepository,
  remoteLine,
  spacesOf,
  spaceFor,
} = require(join(HERE, "..", "server", "repos.js"));

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// A machine that answers what the test tells it to.
function machine(answer) {
  const asked = [];
  const exec = async (params) => {
    asked.push(params);
    return { code: 0, stdout: answer };
  };
  return { exec, asked };
}

// --- the name of a repository ------------------------------------------------

console.log("the name of a repository");

check("a plain name is kept", safeName("a-project") === "a-project", safeName("a-project"));
check("a name with a dash is kept", safeName("pungitore-workspace") === "pungitore-workspace", "");
check("a name with a dot is kept", safeName("archive.v2") === "archive.v2", "");
check("a name with a space is not", safeName("two words") === "", safeName("two words"));
check("a name with a semicolon is not", safeName("a;rm -rf /") === "", safeName("a;rm -rf /"));
check("a name with a quote is not", safeName("a'b") === "", safeName("a'b"));
check("a name with a dollar is not", safeName("a$b") === "", safeName("a$b"));
check("nothing is not a name", safeName("") === "", "");
check("no name at all is not a name", safeName(undefined) === "", "");

// --- said to a shell --------------------------------------------------------

console.log("a value said to a shell");

check("a plain value is quoted", shellQuote("a-project") === "'a-project'", shellQuote("a-project"));
check(
  "a space is kept inside the quotes",
  shellQuote("/home/u/My Projects") === "'/home/u/My Projects'",
  shellQuote("/home/u/My Projects"),
);
check(
  "a quote is closed and opened again",
  shellQuote("a'b") === "'a'\\''b'",
  shellQuote("a'b"),
);
check(
  "a dollar is not expanded",
  shellQuote("$HOME") === "'$HOME'",
  shellQuote("$HOME"),
);

// --- the list of repositories ------------------------------------------------

console.log("the list of repositories");

const LIST = JSON.stringify([
  { name: "old", visibility: "PRIVATE", primaryLanguage: { name: "Shell" }, pushedAt: "2026-01-01T00:00:00Z" },
  { name: "new", visibility: "PUBLIC", primaryLanguage: null, pushedAt: "2026-12-01T00:00:00Z" },
]);

const listed = await listRepositories(machine(LIST).exec);
check("the list is read", listed.list.length === 2, JSON.stringify(listed));
check(
  "the newest comes first",
  listed.list[0] && listed.list[0].name === "new",
  JSON.stringify(listed.list),
);
check(
  "the language is said",
  listed.list[1] && listed.list[1].language === "Shell",
  JSON.stringify(listed.list),
);

const ghArgs = [];
await listRepositories(async (params) => {
  ghArgs.push(params);
  return { code: 0, stdout: LIST };
});
check(
  "gh is asked for the person's own repositories",
  ghArgs[0].argv[0] === "gh" && ghArgs[0].argv.includes("repo") && ghArgs[0].argv.includes("list"),
  JSON.stringify(ghArgs[0]),
);

const failed = await listRepositories(async () => ({ code: 1, stdout: "" }));
check("a gh that says no is said as an error", failed.error === "gh", JSON.stringify(failed));

const broken = await listRepositories(async () => ({ code: 0, stdout: "not json" }));
check("an answer that is not json is said as an error", broken.error === "gh", JSON.stringify(broken));

// --- where the repository lands ---------------------------------------------

console.log("where the repository lands");

const asked = [];
const local = machine("folder\t/home/u/Downloads/PROJECTS/a-project\n");
const answer = await placeRepository(
  async (params) => {
    asked.push(params);
    return { code: 0, stdout: "folder\t/home/u/Downloads/PROJECTS/a-project\n" };
  },
  "a-project",
  null,
  ["/home/u/Downloads/PROJECTS/other"],
);
check(
  "the script of the plugin is run",
  asked[0].argv[0] === "bash" && asked[0].argv[1] === PLACE,
  JSON.stringify(asked[0]),
);
check(
  "the name and the folders of the open spaces are said",
  asked[0].argv.includes("a-project") && asked[0].argv.includes("/home/u/Downloads/PROJECTS/other"),
  JSON.stringify(asked[0]),
);
check("the folder is the answer", answer.folder === "/home/u/Downloads/PROJECTS/a-project", JSON.stringify(answer));

const taken = await placeRepository(
  async () => ({ code: 0, stdout: "taken\t/home/u/Downloads/PROJECTS/a-third-project\n" }),
  "a-third-project",
  null,
);
check("a folder that is taken is said", taken.error === "taken", JSON.stringify(taken));

const noGh = await placeRepository(
  async () => ({ code: 0, stdout: "error\tmissing-gh\n" }),
  "a-project",
  null,
);
check("a machine without gh is said", noGh.error === "missing-gh", JSON.stringify(noGh));

const noClone = await placeRepository(
  async () => ({ code: 0, stdout: "error\tclone\n" }),
  "a-project",
  null,
);
check("a clone that failed is said", noClone.error === "clone", JSON.stringify(noClone));

const nonsense = await placeRepository(
  async () => ({ code: 0, stdout: "nothing at all\n" }),
  "a-project",
  null,
);
check("an answer that says nothing is said as an error", nonsense.error === "scan", JSON.stringify(nonsense));

const refused = await placeRepository(async () => ({ code: 0, stdout: "" }), "a;rm -rf /", null);
check("a name that is not a name is refused", refused.error === "bad-request", JSON.stringify(refused));

// --- the other machine --------------------------------------------------------

console.log("the other machine");

const remote = [];
const away = await placeRepository(
  async (params) => {
    remote.push(params);
    return { code: 0, stdout: "folder\t/home/u/Downloads/PROJECTS/a-project\n" };
  },
  "a-project",
  "desktop",
  ["/home/u/Downloads/PROJECTS/other"],
);
check("the other machine is asked", remote[0].on === "desktop", JSON.stringify(remote[0]));
check(
  "the line runs the script of the setup",
  remote[0].line.includes("place.sh") && remote[0].line.includes("$HOME"),
  remote[0].line,
);
check(
  "the name and the folders are said to the shell",
  remote[0].line.includes("'a-project'") &&
    remote[0].line.includes("'/home/u/Downloads/PROJECTS/other'"),
  remote[0].line,
);
check("the folder is the answer", away.folder === "/home/u/Downloads/PROJECTS/a-project", JSON.stringify(away));

const line = remoteLine(["a-project", "/home/u/My Projects"]);
check("the line ends with the folders", line.endsWith("'a-project' '/home/u/My Projects'; done; exit 1"), line);

// --- the spaces that are already open ---------------------------------------

console.log("the spaces that are already open");

const terminals = [
  {
    address: "t1",
    cwd: "/home/u/Downloads/PROJECTS/a-project",
    foreground: { cwd: "/home/u/Downloads/PROJECTS/a-project" },
    labels: { "herdr.space": "sp1" },
  },
  {
    address: "t2",
    cwd: "/tmp",
    foreground: { cwd: "/tmp" },
    labels: { "herdr.space": "sp2" },
  },
  { address: "t3", cwd: "/home/u/other" },
];

const open = spacesOf(terminals);
check("the spaces are told", open.size === 2, JSON.stringify([...open]));
check(
  "a folder is the space it is in",
  open.get("/home/u/Downloads/PROJECTS/a-project") === "sp1",
  JSON.stringify([...open]),
);
check(
  "a terminal without a space is not one",
  !open.has("/home/u/other"),
  JSON.stringify([...open]),
);

const known = spaceFor(open, "/home/u/Downloads/PROJECTS/a-project");
check("the space of the checkout is found", known && known.id === "sp1", JSON.stringify(known));

const inside = spaceFor(open, "/home/u/Downloads/PROJECTS");
check(
  "a space inside the checkout is found",
  inside && inside.id === "sp1",
  JSON.stringify(inside),
);

const none = spaceFor(open, "/home/u/Downloads/PROJECTS/a-third-project");
check("a repository that is not open has no space", none === null, JSON.stringify(none));

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
