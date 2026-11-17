"use strict";
// herdr.js — a small client for Herdr's JSON-RPC core.
//
// `hc connect` speaks newline-delimited JSON-RPC 2.0 over stdin/stdout. This
// module keeps one such connection open, matches replies to requests by id,
// and hands out promises. Nothing here depends on anything outside Node's
// standard library.
//
// When Herdr is not running the connection fails; every call then rejects with
// a message that says so plainly, because the plugin is installed at user
// scope and has to load on machines where Herdr does not exist.

const { spawn } = require("node:child_process");

class HerdrUnavailable extends Error {
  constructor(detail) {
    super(detail);
    this.name = "HerdrUnavailable";
  }
}

class Herdr {
  constructor(options = {}) {
    this.command = options.command || "hc";
    this.args = options.args || ["connect"];
    this.proc = null;
    this.pending = new Map();
    this.nextId = 1;
    this.buffer = "";
    this.onNotification = options.onNotification || null;
    this.closed = false;
  }

  // The connection is made on first use so that a missing Herdr costs nothing
  // until a tool is actually called.
  connect() {
    if (this.proc) return Promise.resolve(this);
    if (this.connecting) return this.connecting;

    this.connecting = new Promise((resolve, reject) => {
      let child;
      try {
        child = spawn(this.command, this.args, { stdio: ["pipe", "pipe", "pipe"] });
      } catch (err) {
        this.connecting = null;
        reject(new HerdrUnavailable(`cannot run "${this.command}": ${err.message}`));
        return;
      }

      this.proc = child;

      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => this.consume(chunk));

      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk) => {
        const text = String(chunk).trim();
        if (text) process.stderr.write(`[herdr] ${text}\n`);
      });

      child.on("error", (err) => {
        this.fail(new HerdrUnavailable(`cannot run "${this.command}": ${err.message}`));
      });

      child.on("exit", (code) => {
        this.fail(
          new HerdrUnavailable(
            `Herdr is not running (${this.command} connect exited with ${code}). ` +
              "Open Herdr and try again."
          )
        );
      });

      this.connecting = null;
      resolve(this);
    });

    return this.connecting;
  }

  consume(chunk) {
    this.buffer += chunk;
    let index;
    while ((index = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue; // A line that is not JSON is not ours to interpret.
      }
      this.dispatch(message);
    }
  }

  dispatch(message) {
    if (message.id !== undefined && message.id !== null && this.pending.has(message.id)) {
      const { resolve, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) {
        const detail = message.error.data?.kind || message.error.message || "unknown error";
        reject(new Error(`${detail}`));
      } else {
        resolve(message.result);
      }
      return;
    }
    if (message.method && this.onNotification) {
      this.onNotification(message.method, message.params || {});
    }
  }

  fail(error) {
    this.closed = true;
    this.proc = null;
    for (const { reject } of this.pending.values()) reject(error);
    this.pending.clear();
  }

  async call(method, params = {}) {
    await this.connect();
    if (this.closed || !this.proc) {
      throw new HerdrUnavailable("Herdr is not running. Open Herdr and try again.");
    }
    const id = this.nextId++;
    const request = { jsonrpc: "2.0", id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.proc.stdin.write(`${JSON.stringify(request)}\n`);
      } catch (err) {
        this.pending.delete(id);
        reject(new HerdrUnavailable(`the connection to Herdr broke: ${err.message}`));
      }
    });
  }

  // The handshake. The core answers with its identity, its version and the
  // methods it supports.
  async hello(callsYou = "pungitore") {
    return this.call("hello", { calls_you: callsYou });
  }

  close() {
    if (this.proc) {
      try {
        this.proc.stdin.end();
        this.proc.kill();
      } catch {
        // The process is going away; nothing to do.
      }
      this.proc = null;
    }
    this.closed = true;
  }
}

module.exports = { Herdr, HerdrUnavailable };
