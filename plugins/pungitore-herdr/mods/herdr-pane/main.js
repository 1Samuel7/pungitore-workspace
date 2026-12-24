// A pane's header, for layouts that frame their panes:
//   { "tab": "active", "pane": { "header": { "content": { "mod": "herdr-pane" } } } }
// Shows the program's icon (the app's program table), the agent's name or
// the terminal's title, the folder, the model and the effort of the session in
// front, and the agent's status; buttons split, zoom and close this pane.
// Props from the app: { pane, terminal }. Click: focus the pane.

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, layout, spaces, shared, agents, terminals, checking, exec } from "herdr";
import * as fs from "fs/promises";

// Match the first visible tab frame, including the active child of a stack.
function paneFrame(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab && node.content.pane) return node.content.pane;
  let children = node.children ?? [];
  if (node.type === "stack") {
    const visible = children.filter(child => !child.hidden);
    children = [visible.find(child => child.id === node.active) ?? visible[0]];
  }
  for (const child of children) {
    const frame = paneFrame(child);
    if (frame) return frame;
  }
  return null;
}

// What a stored color name looks like on a space (the same in every mod that
// draws space colours): one strong color per hue, light and dark alike.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// A color with black mixed into it: the ground the white letters stand on.
function deepen(c, amount) {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
  const n = parseInt(c.slice(1), 16);
  const mix = (v) => Math.round(v * (1 - amount));
  const out = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, "0"));
  return `#${out.join("")}`;
}

// The color of a space, as the spaces list set it.
function spaceColor(t, id) {
  if (!id) return null;
  const c = (shared("space.colors") ?? {})[id] ?? "ansi6";
  return c.startsWith("#") ? c : (MARK[c] ?? t[c] ?? t.dim);
}

// The space a pane lives in: the tab it shows belongs to one.
function spaceOf(p) {
  const all = spaces();
  for (const s of all) if ((s.tabs ?? []).some((tab) => tab.id === p.tab)) return s;
  return all.find((s) => s.active) ?? null;
}

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

// --- the session in front --------------------------------------------------

// Claude Code writes one small file per running session, named after the
// process that runs it: the session's id, the folder it works in, the name it
// has on screen, and the last time it said anything.
function sessionsDir() {
  return `${home()}/.claude/sessions`;
}

// The folder a session works in, the way Claude Code writes it down: every
// character that is not a letter or a digit becomes a dash.
function slug(path) {
  return String(path ?? "").replace(/[^a-zA-Z0-9]/g, "-");
}

// The running Claude Code sessions on this machine.
async function runningSessions() {
  const dir = sessionsDir();
  let names = [];
  try {
    names = await fs.readdir(dir);
  } catch {
    return [];
  }
  const list = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    let data = null;
    try {
      data = JSON.parse(await fs.readFile(`${dir}/${name}`, "utf8"));
    } catch {
      continue;
    }
    if (!data || !data.sessionId) continue;
    list.push({
      id: data.sessionId,
      cwd: data.cwd ?? null,
      name: data.name ?? null,
      at: Number(data.updatedAt ?? 0),
    });
  }
  return list;
}

// The folder a terminal sits in: the core keeps it in two places.
function cwdOf(terminal) {
  return terminal?.foreground?.cwd ?? terminal?.cwd ?? null;
}

// The session a terminal is running. Claude Code gives its terminal the name
// of the conversation, and that name is the session's own name, so the name is
// what the two are matched on; the folder settles a tie.
function sessionFor(list, title, cwd) {
  if (!list.length) return null;
  const named = list.filter((s) => s.name && title && s.name === title);
  const match = named.find((s) => !cwd || !s.cwd || s.cwd === cwd) ?? named[0];
  if (match) return match;
  if (!cwd) return null;
  return list.filter((s) => s.cwd === cwd).sort((a, b) => b.at - a.at)[0] ?? null;
}

// Which session the header describes: the pane's own terminal when it runs
// Claude Code, and the space's Claude session when the pane runs something
// else, so the space in front always answers.
async function sessionInFront(pane, spaceId) {
  const list = await runningSessions();
  const terms = terminals();
  const own = pane?.terminal ?? null;
  const here = agents().filter((a) => a.space === spaceId && a.app === "claude-code");
  const addresses = [];
  if (own) addresses.push(own);
  for (const a of here) if (!addresses.includes(a.address)) addresses.push(a.address);

  const found = [];
  for (const address of addresses) {
    const terminal = terms.find((t) => t.address === address) ?? null;
    const title = terminal?.title ?? here.find((a) => a.address === address)?.title ?? null;
    const session = sessionFor(list, title, cwdOf(terminal));
    if (session) found.push({ address, session });
  }
  if (!found.length) return null;
  const mine = found.find((f) => f.address === own);
  if (mine) return mine.session;
  return found.map((f) => f.session).sort((a, b) => b.at - a.at)[0];
}

// When the sessions cannot be read, the newest transcript in the folder is the
// next best thing: it is the session that was working there last.
async function newestTranscript(cwd) {
  if (!cwd) return null;
  const dir = `${home()}/.claude/projects/${slug(cwd)}`;
  let names = [];
  try {
    const result = await exec("ls", ["-t", dir], { timeout: 5000 });
    if (result.code !== 0) return null;
    names = String(result.stdout ?? "").split("\n").map((n) => n.trim()).filter(Boolean);
  } catch {
    return null;
  }
  const file = names.find((n) => n.endsWith(".jsonl"));
  return file ? { id: file.replace(/\.jsonl$/, ""), cwd, at: 0 } : null;
}

// The model a session answers with, and how hard it thinks. The transcript
// says both, on the last line that names a model.
async function modelOf(session) {
  if (!session || !session.cwd) return null;
  const file = `${home()}/.claude/projects/${slug(session.cwd)}/${session.id}.jsonl`;
  let text = "";
  try {
    const result = await exec("tail", ["-c", "65536", file], { timeout: 5000 });
    if (result.code !== 0) return null;
    text = result.stdout ?? "";
  } catch {
    return null;
  }
  let model = null;
  let effort = null;
  for (const line of text.split("\n")) {
    if (!line.includes('"model"')) continue;
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const name = entry?.message?.model;
    // A sidechain answer names no model of its own.
    if (!name || name === "<synthetic>") continue;
    model = name;
    effort = entry.perTurnEffort ?? entry.effort ?? null;
  }
  if (!model) return null;
  return { model, effort };
}

// The frame around the chat window wears the space's colour. The frame is the
// layout's own, so the layout file is rewritten with the new colour; the app
// reads it back and paints it.
async function paintFrame(color) {
  const name = shared("layout") ?? "herdr";
  const path = `${home()}/.config/herdr-app/layouts/${name}.json`;
  // The file belongs to the user as much as to us: they edit it by hand, and
  // they drag the sizes around in it. So read it again before writing, and if
  // it moved under us, paint the newer copy rather than the one we read —
  // otherwise an edit made in the last moment is written over by the colour we
  // were about to set. A file mid-edit does not parse: leave it alone and try
  // again on the next tick rather than throwing.
  for (let attempt = 0; attempt < 3; attempt++) {
    let raw;
    let tree;
    try {
      raw = await fs.readFile(path, "utf8");
      tree = JSON.parse(raw);
    } catch {
      return false;
    }
    if (!paint(tree, color)) return false;
    try {
      if (await fs.readFile(path, "utf8") !== raw) continue;
    } catch {
      return false;
    }
    await fs.writeFile(path, `${JSON.stringify(tree, null, 2)}\n`);
    return true;
  }
  return false;
}

// The colour on every pane frame in the tree. True if anything changed.
function paint(tree, color) {
  let changed = false;
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const pane = node.content?.pane;
    if (pane && typeof pane === "object") {
      if (pane.focus?.color !== color || pane.radius !== 0) {
        pane.focus = { width: 1, color };
        pane.radius = 0;
        changed = true;
      }
    }
    Object.values(node).forEach(walk);
  };
  walk(tree);
  return changed;
}

export default class Pane extends View {
  init(_props, cx) {
    this.hovered = false;
    this.color = null;
    this.writing = null;
    // What the session in front runs on: the model and the effort.
    this.session = null;
    this.reading = false;
    this.readFor = null;
    // The frame follows the space in front: check now, and now and then.
    cx.timer.every(2000, (cx) => this.checkFrame(cx));
    // The model and the effort change under the header when the person runs
    // /model or /effort, so they are read again every few seconds.
    cx.timer.every(5000, (cx) => this.schedule(cx));
  }

  // The session the header is about: the pane's own, or the space's.
  async readSession(cx) {
    const p = this.me();
    const spaceId = spaceOf(p)?.id ?? null;
    let session = await sessionInFront(p, spaceId);
    if (!session) session = await newestTranscript(p?.cwd ?? null);
    const next = await modelOf(session);
    const same = JSON.stringify(next) === JSON.stringify(this.session);
    this.session = next;
    if (!same) cx.notify();
  }

  // Read the session's model and effort, one read at a time.
  schedule(cx) {
    if (this.reading || checking()) return false;
    this.reading = true;
    cx.spawn(async (cx) => {
      try {
        await this.readSession(cx);
      } catch (e) {
        console.log("session:", String(e?.message ?? e));
      }
      this.reading = false;
    });
    return true;
  }

  // What the facts on the strip are about: the pane, its terminal and its
  // space. When that changes, the facts are read again at once.
  key() {
    const p = this.me();
    return `${p?.pane ?? ""}|${p?.terminal ?? ""}|${spaceOf(p)?.id ?? ""}`;
  }

  // The colour the frame should wear: the space in front.
  want(t) {
    const space = spaces().find((s) => s.active);
    return spaceColor(t, space?.id);
  }

  // Paint the frame, if the layout does not say that colour already.
  checkFrame(cx) {
    const t = theme();
    const color = this.want(t);
    if (!color) return;
    this.color = color;
    if (this.writing === color) return;
    this.writing = color;
    cx.spawn(async (cx) => {
      try {
        if (await paintFrame(color)) cx.notify();
      } catch (e) {
        console.log("frame:", String(e?.message ?? e));
      }
      this.writing = null;
      cx.notify();
    });
  }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(t, id, icon, command, args, on = false) {
    return div()
      .id(id)
      .p(3)
      .text_color(on ? "#ffffffc0" : t.dim)
      .hover((s) => s.bg(on ? "#ffffff33" : t.hover).text_color(on ? "#ffffff" : t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/herdr-pane/${icon}.svg`).size(14));
  }

  render(cx) {
    const t = theme();
    const p = this.me();
    if (!p) return div();
    const name = ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    // The model and the effort of the session in front. The facts belong to
    // the pane, so a pane that changed is read again at once.
    const s = this.session;
    const key = this.key();
    if (key !== this.readFor && this.schedule(cx)) this.readFor = key;
    // The header wears the color of the space the pane lives in, deep enough
    // for the white letters to read on it.
    const tint = spaceColor(t, spaceOf(p)?.id);
    const ground = tint ? deepen(tint, 0.4) : t.background;
    const on = Boolean(tint);
    if (tint !== this.color) this.checkFrame(cx);
    const pic = icon(p.program, 14, on ? "#ffffffc0" : t.dim);
    const st = p.status;
    const pane = p.pane;
    const bottom = paneFrame(layout())?.header?.position === "bottom";
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(10)
      .gap(8)
      .items_center()
      .bg(ground)
      .when(bottom, el => el.border_t(1))
      .when(!bottom, el => el.border_b(1))
      .border_color(t.border)
      .text_size(12)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div().flex_none().truncate().max_w(260).font_medium().text_color(on ? "#ffffff" : t.foreground).child(name))
      .child(div().flex_1().truncate().text_color(on ? "#ffffffb8" : t.dim).child(folder(p.cwd)))
      .when(s?.model, (el) =>
        el
          .child(div().flex_none().text_size(10.5).text_color(on ? "#ffffff" : t.foreground).child(s.model))
          .when(s?.effort, (e) =>
            e.child(div().flex_none().text_size(10.5).text_color(on ? "#ffffffb8" : t.dim).child(`· ${s.effort}`)),
          ),
      )
      .when(st === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(on ? "#ffffff" : t.working).spin(900)))
      .when(st === "blocked", el => el.child(div().flex_none().px(6).h(18).flex().items_center().bg(on ? "#00000045" : t.blocked + "26").text_size(10.5).font_semibold().text_color(on ? "#ffffff" : t.blocked).child("Needs you")))
      .when(st === "done", el => el.child(div().size(7).flex_none().bg(on ? "#ffffff" : t.done)))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }, on))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }, on))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }, on))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane }, on)));
  }
}
