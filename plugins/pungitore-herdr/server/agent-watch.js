"use strict";
// agent-watch.js — the monitor.
//
// Subscribes to Herdr's event feed and prints one line when an agent's status
// changes, so Herdr's view of the other sessions reaches Claude without being
// asked for. Claude Code runs this as a background process and delivers its
// stdout as a notification.
//
// Only changes are printed. The first snapshot is the state the world was
// already in, so reporting it would spend context on nothing.

const { Herdr } = require("./herdr");

const herdr = new Herdr({
  onNotification: (method, params) => {
    if (method !== "event") return;
    if (params.type !== "status") return;
    const status = (params.data && params.data.status) || {};
    const state = status.state;
    if (!state) return;
    const where = status.msg ? ` — ${status.msg}` : "";
    process.stdout.write(`[herdr] ${params.terminal} ${state}${where}\n`);
  },
});

async function main() {
  await herdr.hello("pungitore-monitor");
  // The subscription answers with the current snapshot; the notifications that
  // follow are the changes.
  await herdr.call("events.subscribe", {});
  // Stay connected until the session ends.
  await new Promise(() => {});
}

main().catch((err) => {
  // Herdr not running is not a failure worth shouting about: the monitor
  // simply has nothing to report.
  process.stderr.write(`[herdr] monitor stopped: ${err.message}\n`);
  process.exit(0);
});
