"use strict";
// index.js — the MCP server for the Herdr bridge.
//
// Speaks MCP over stdio and translates the calls into Herdr's own JSON-RPC.
// Nothing outside Node's standard library is used, so the plugin installs
// without a build step.
//
// Every tool degrades quietly: when Herdr is not running the tool answers
// with a sentence saying so, and the server stays up. The plugin is installed
// at user scope, so it loads on machines where Herdr does not exist.

const path = require("node:path");

const { Herdr, HerdrUnavailable } = require("./herdr");
const { flags: sandboxFlags } = require("./sandbox");
const { listRepositories, placeRepository, spacesOf, spaceFor, appCommand } = require("./repos");

const SERVER_NAME = "pungitore-herdr";
const SERVER_VERSION = "0.2.0";
const LATEST_PROTOCOL = "2025-06-18";

const herdr = new Herdr();

// --- tools -----------------------------------------------------------------

const TOOLS = [
  {
    name: "herdr_sessions",
    description:
      "List the sessions Herdr is running, with each one's agent status (working, blocked, idle, done) and the project it is in. " +
      "Use it to see what is happening across the other terminals before starting or answering anything.",
    inputSchema: {
      type: "object",
      properties: {
        all: {
          type: "boolean",
          description: "Include finished sessions. Defaults to false.",
        },
      },
    },
    handler: async (args) => {
      const result = await herdr.call("terminal.list", { all: Boolean(args.all) });
      const sessions = (result.terminals || []).map(summarise);
      return {
        sessions,
        machines: (result.machines || []).map((m) => ({
          name: m.name,
          state: m.state,
          why: m.why || null,
        })),
      };
    },
  },
  {
    name: "herdr_read",
    description:
      "Read what a Herdr session is showing right now. Use it after herdr_sessions to see what a session actually said or asked.",
    inputSchema: {
      type: "object",
      properties: {
        terminal: { type: "string", description: "The session address, e.g. t14." },
        lines: { type: "number", description: "How many lines of history to include. Defaults to all." },
      },
      required: ["terminal"],
    },
    handler: async (args) => {
      const params = { terminal: args.terminal };
      if (Number.isInteger(args.lines) && args.lines > 0) params.lines = args.lines;
      const result = await herdr.call("terminal.read", params);
      return {
        terminal: args.terminal,
        text: result.text || "",
        complete: result.complete !== false,
        how: result.how || null,
      };
    },
  },
  {
    name: "herdr_send",
    description:
      "Send text to a Herdr session as if a person typed it, and press Enter. Use it to answer a question a session is blocked on.",
    inputSchema: {
      type: "object",
      properties: {
        terminal: { type: "string", description: "The session address, e.g. t14." },
        text: { type: "string", description: "What to type." },
        wait: {
          type: "boolean",
          description: "Wait for the turn this starts to end. Defaults to false.",
        },
        force: {
          type: "boolean",
          description: "Type even when the program is blocked. Defaults to false.",
        },
      },
      required: ["terminal", "text"],
    },
    handler: async (args) => {
      const params = { terminal: args.terminal, text: args.text };
      if (args.wait) params.wait = true;
      if (args.force) params.force = true;
      const result = await herdr.call("terminal.send", params);
      return {
        terminal: args.terminal,
        started: result.started ?? null,
        status: result.status ?? null,
        turn: result.turn ?? null,
      };
    },
  },
  {
    name: "herdr_start",
    description:
      "Start a new agent session in a project folder and make a task its first message. " +
      "This is how a to-do becomes a running session. " +
      "The session is sandboxed by default: it gets a checkout of its own, on a branch of its own, " +
      "and its commands cannot write outside that checkout.",
    inputSchema: {
      type: "object",
      properties: {
        folder: { type: "string", description: "The project folder to start in." },
        task: { type: "string", description: "The first message the agent receives." },
        command: {
          type: "array",
          items: { type: "string" },
          description: "The program to run. Defaults to claude.",
        },
        sandbox: {
          type: "string",
          enum: ["worktree", "none"],
          description:
            "How the session is isolated. 'worktree' (the default) gives it a checkout of its own, " +
            "on a branch of its own. 'none' runs it in the folder as it is.",
        },
      },
      required: ["folder", "task"],
    },
    handler: async (args) => {
      const command = Array.isArray(args.command) && args.command.length ? args.command : ["claude"];
      const argv = await compose(command, args.folder, args.task, args.sandbox);
      const run = await herdr.call("terminal.run", { argv, cwd: args.folder });
      const address = run.address;
      if (!address) return { started: false, reason: "Herdr did not report an address for the new session." };

      await waitForAgent(address, command);
      const sent = await herdr.call("terminal.send", { terminal: address, text: args.task });
      return {
        terminal: address,
        folder: args.folder,
        task: args.task,
        started: sent.started ?? null,
        status: sent.status ?? null,
        turn: sent.turn ?? null,
        sandbox: argv.length > command.length ? "worktree" : "none",
      };
    },
  },
  {
    name: "herdr_repo",
    description:
      "The person's own GitHub repositories, and the space one of them becomes. " +
      "With no name it lists them; with a name it opens that one as a space in Herdr, " +
      "cloning it into the projects root when the machine does not have it yet. " +
      "The script the dialog uses decides where a repository lands, so the two agree.",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "The repository to open. Leave it out to list the repositories.",
        },
        machine: {
          type: "string",
          description: "The machine the space will live on. Leave it out for this computer.",
        },
        session: {
          type: "boolean",
          description: "Start a Claude Code session in the space. Defaults to false.",
        },
      },
    },
    handler: async (args) => {
      const exec = async ({ argv, line, on, timeout }) => {
        const params = {};
        if (argv) params.argv = argv;
        if (line) params.line = line;
        if (on) params.on = on;
        if (timeout) params.timeout = timeout;
        const result = await herdr.call("machine.exec", params);
        return { code: result.code ?? 0, stdout: decode(result.stdout) };
      };
      const machine = typeof args.machine === "string" && args.machine ? args.machine : null;

      if (!args.name) {
        const answer = await listRepositories(exec);
        if (answer.error) {
          return { repositories: [], error: "gh could not read the list of repositories." };
        }
        return { repositories: answer.list };
      }

      // The spaces that are already open: a repository that is open somewhere
      // is opened again, and not cloned a second time (ADR-0042).
      let open = new Map();
      try {
        const listed = await herdr.call("terminal.list", {});
        open = spacesOf(listed.terminals || []);
      } catch {
        open = new Map();
      }

      const where = await placeRepository(exec, args.name, machine, [...open.keys()]);
      if (where.error) {
        return {
          repository: args.name,
          opened: false,
          error: REPO_FAILURES[where.error] || "The repository did not open.",
        };
      }

      const known = spaceFor(open, where.folder);
      if (known) {
        const reused = args.session
          ? await appCommand("tab.new", {
              name: "Claude",
              space: known.id,
              folder: known.folder,
              argv: ["claude"],
            })
          : await appCommand("space.select", { id: known.id });
        return {
          repository: args.name,
          folder: where.folder,
          machine: machine || null,
          session: Boolean(args.session),
          opened: reused.ok,
          reused: true,
          error: reused.ok ? null : reused.error || "Herdr did not open the space.",
        };
      }

      const spec = { name: args.name, folder: where.folder };
      if (machine) spec.machine = machine;
      if (args.session) {
        spec.tab = "Claude";
        spec.argv = ["claude"];
      }
      const made = await appCommand("space.new", spec);
      return {
        repository: args.name,
        folder: where.folder,
        machine: machine || null,
        session: Boolean(args.session),
        opened: made.ok,
        error: made.ok ? null : made.error || "Herdr did not make the space.",
      };
    },
  },
  {
    name: "herdr_doc_get",
    description:
      "Read Herdr's shared document by name. The bridge keeps the to-do mirror and the workflow state there.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "The document name." },
      },
      required: ["name"],
    },
    handler: async (args) => {
      const result = await herdr.call("doc.get", { name: args.name });
      return { name: args.name, version: result.version ?? 0, value: result.value ?? null };
    },
  },
  {
    name: "herdr_doc_set",
    description:
      "Write Herdr's shared document by name. The write is versioned: it fails if someone else wrote first.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "The document name." },
        value: { description: "Any JSON value. Null deletes the document." },
      },
      required: ["name", "value"],
    },
    handler: async (args) => {
      const current = await herdr.call("doc.get", { name: args.name });
      const result = await herdr.call("doc.set", {
        name: args.name,
        value: args.value,
        version: current.version ?? 0,
      });
      return { name: args.name, version: result.version ?? null };
    },
  },
];

// What went wrong while opening a repository, said in a sentence.
const REPO_FAILURES = {
  "missing-gh": "There is no gh on that machine.",
  taken: "The folder of that repository is there and it is not a checkout of it.",
  clone: "The repository could not be cloned.",
  scan: "It could not be said where the repository is.",
  machine: "That machine could not be reached.",
  "bad-request": "That name is not a repository name.",
};

// What a program wrote, in plain text. The core answers in base64.
function decode(value) {
  if (!value) return "";
  try {
    return Buffer.from(String(value), "base64").toString("utf8");
  } catch {
    return "";
  }
}

// The command line a session starts with.
//
// The sandbox is Claude Code's own: `--worktree` gives the session a checkout
// of its own, on a branch of its own, and the settings layer turns on the
// sandbox that keeps the session's commands inside that checkout. The flags
// are composed by the script the panel's dialog also uses, so the two paths
// cannot drift apart.
//
// A session in a folder that is not a git repository has no checkout to be
// isolated in, and runs the program as it is.
async function compose(command, folder, task, sandbox) {
  if (sandbox === "none") return command;
  if (path.basename(command[0]) !== "claude") return command;
  const flags = await sandboxFlags(folder, task);
  if (!flags) return command;
  return [command[0], ...command.slice(1), ...flags];
}

function summarise(terminal) {
  const foreground = terminal.foreground || {};
  const status = terminal.status || {};
  return {
    terminal: terminal.address,
    agent: status.app || null,
    state: terminal.state,
    status: status.state || null,
    msg: status.msg || null,
    title: terminal.title || null,
    turn: terminal.turn ?? null,
    folder: foreground.cwd || terminal.cwd || null,
    where: (terminal.labels && terminal.labels.where) || null,
  };
}

// The agent needs a moment before it reads anything typed into it, so the first
// message is not lost.
async function waitForAgent(address, command, timeoutMs = 30000) {
  const wanted = command[0].split("/").pop();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let terminal;
    try {
      terminal = await herdr.call("terminal.get", { terminal: address });
    } catch {
      terminal = null;
    }
    const foreground = terminal && terminal.foreground;
    if (foreground && foreground.argv && foreground.argv.join(" ").includes(wanted)) return true;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
}

// --- MCP plumbing -----------------------------------------------------------

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function reply(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function replyError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function replyTool(id, text, isError = false) {
  send({
    jsonrpc: "2.0",
    id,
    result: { content: [{ type: "text", text }], isError },
  });
}

async function callTool(id, name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) {
    replyError(id, -32602, `Unknown tool: ${name}`);
    return;
  }
  try {
    const value = await tool.handler(args || {});
    replyTool(id, JSON.stringify(value, null, 2));
  } catch (err) {
    if (err instanceof HerdrUnavailable) {
      // Not an error the model can fix; say what is missing and carry on.
      replyTool(id, err.message, false);
      return;
    }
    replyTool(id, `The tool failed: ${err.message}`, true);
  }
}

async function handle(message) {
  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  switch (method) {
    case "initialize": {
      // The client's own version is echoed back. The methods this server
      // implements — initialize, tools/list, tools/call — have not changed
      // across the protocol revisions, and answering with a version the client
      // did not ask for is how a connection dies before it starts.
      const asked = params && params.protocolVersion;
      const protocolVersion = typeof asked === "string" && asked ? asked : LATEST_PROTOCOL;
      reply(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        instructions:
          "Herdr is the user's terminal workspace. herdr_sessions shows what is running across it, " +
          "herdr_start turns a to-do into a running session, and herdr_read / herdr_send talk to one. " +
          "When Herdr is not running, the tools say so and nothing else.",
      });
      return;
    }

    case "notifications/initialized":
    case "initialized":
      return;

    case "ping":
      if (!isNotification) reply(id, {});
      return;

    case "tools/list":
      reply(id, {
        tools: TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      });
      return;

    case "tools/call":
      await callTool(id, params && params.name, params && params.arguments);
      return;

    default:
      if (!isNotification) replyError(id, -32601, `Unknown method: ${method}`);
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      continue;
    }
    handle(message).catch((err) => {
      if (message.id !== undefined && message.id !== null) {
        replyError(message.id, -32603, err.message);
      }
    });
  }
});

process.stdin.on("end", () => {
  herdr.close();
  process.exit(0);
});

process.on("SIGINT", () => {
  herdr.close();
  process.exit(0);
});
process.on("SIGTERM", () => {
  herdr.close();
  process.exit(0);
});
