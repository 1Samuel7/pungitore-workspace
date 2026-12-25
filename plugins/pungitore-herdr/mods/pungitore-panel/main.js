// The to-do panel.
//
// Two lists, both about the space in front:
//
//   * the repository's own to-dos, read from its TODO.md — the truth the agent
//     works from (ADR-0005), mirrored here so it can be seen and started;
//   * the quick to-dos the person typed by hand, which wait to be turned into
//     a deeper to-do in a session and then written into the repository.
//
// A to-do is a message to an agent, so it is not sent on a click: it opens in
// a dialog, where it can be read, changed, and only then sent as the first
// message of a new session.

import { View, div, svg, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, HoverCard } from "gpui-base";
import * as fs from "fs/promises";
import {
  spaces, agents, panes, focused, readTextFile, theme, openOverlay, checking, home,
  shared, setShared, exec,
} from "herdr";

const OPEN = /^\s*[-*]\s+\[ \]\s+(.*\S)\s*$/;
const DONE = /^\s*[-*]\s+\[[xX]\]/;
const DONE_TEXT = /^\s*[-*]\s+\[[xX]\]\s+(.*\S)\s*$/;
// A link: an indented arrow line under the to-do it belongs to (ADR-0051).
const LINK = /^\s+→\s+(.*\S)\s*$/;

// The quick to-dos live in the store the notes dialog used, so what was
// written there before is still here: a space's list is its list.
const QUICK = "herdr.notes";

// The colours a space wears in the sidebar. The same names, the same hexes:
// the panel says which space it is showing, in the colour that space wears.
const MARK = {
  ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def",
  ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a",
};

const STATE_COLOR = {
  working: "working",
  blocked: "blocked",
  done: "done",
  idle: "idle",
  error: "blocked",
};

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function parseTodos(text) {
  const open = [];
  const links = [];
  const doneItems = [];
  let done = 0;
  let current = null;
  for (const line of text.split("\n")) {
    const match = OPEN.exec(line);
    if (match) {
      open.push(match[1]);
      current = match[1];
      continue;
    }
    if (DONE.test(line)) {
      done += 1;
      const finished = DONE_TEXT.exec(line);
      if (finished) doneItems.push(finished[1]);
      current = null;
      continue;
    }
    const link = LINK.exec(line);
    if (link) {
      if (current) links.push({ from: current, to: link[1] });
      continue;
    }
    if (line.trim() !== "") current = null;
  }
  return { open, done, doneItems, links };
}

// The constellations of the to-dos: the connected groups of open items that
// need each other, in the order the file keeps them (ADR-0052). A to-do with
// no link is a constellation of one — a star of its own. The layout is
// deterministic: the same file always gives the same groups and the same
// order, and nothing moves between redraws.
function constellations(open, links) {
  const order = new Map(open.map((text, index) => [text, index]));
  const adjacency = new Map(open.map((text) => [text, new Set()]));
  for (const link of links ?? []) {
    if (!order.has(link.from) || !order.has(link.to) || link.from === link.to) continue;
    adjacency.get(link.from).add(link.to);
    adjacency.get(link.to).add(link.from);
  }
  const seen = new Set();
  const groups = [];
  for (const start of open) {
    if (seen.has(start)) continue;
    const group = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const next = stack.pop();
      group.push(next);
      for (const neighbor of adjacency.get(next)) {
        if (!seen.has(neighbor)) {
          seen.add(neighbor);
          stack.push(neighbor);
        }
      }
    }
    group.sort((a, b) => order.get(a) - order.get(b));
    groups.push(group);
  }
  groups.sort((a, b) => order.get(a[0]) - order.get(b[0]));
  return groups;
}

// --- the sky ----------------------------------------------------------------
//
// The map is a real 2D sky: stars are placed at points on a field, the links
// between them are drawn as luminous threads, and the linked groups sit
// inside soft constellations of their own (ADR-0052). Everything is
// deterministic: positions come from a hash of the text, so the same file
// always paints the same sky and nothing drifts between redraws.

const MAP_W = 340;
const LABEL_W = 96;
const VIEW_W = 352;
const VIEW_H = 336;
const MIN_ZOOM = 0.62;
const MAX_ZOOM = 2.2;

// The camera that fits the whole sky inside the viewport, centred, with a
// little margin; the map never opens zoomed in past a comfortable size.
function fitView(sky) {
  if (!sky) return { zoom: 1, tx: 0, ty: 0 };
  const fit = Math.min((VIEW_W - 20) / sky.width, (VIEW_H - 20) / sky.height, 1.12);
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, fit));
  return {
    zoom,
    tx: (VIEW_W - sky.width * zoom) / 2,
    ty: (VIEW_H - sky.height * zoom) / 2,
  };
}

// A small, stable hash of a string — FNV-1a, 32 bits.
function hashOf(value) {
  let h = 2166136261;
  const text = String(value);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// A fraction in [0, 1) from a hash and a salt.
function randOf(value, salt = 0) {
  const h = hashOf(`${value}|${salt}`);
  return (h % 100000) / 100000;
}

function labelOf(text) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (clean.length <= 34) return clean;
  // A long name keeps its beginning and its end: two to-dos that start the
  // same way still read differently on the map.
  return `${clean.slice(0, 18).trimEnd()}…${clean.slice(-13).trimStart()}`;
}

// The whole map, as data: the stars (with their 2D points), the edges to draw
// between them, the halos of the constellations, and the dust of the finished
// to-dos and the background sky.
function layoutSky(open, links, doneItems = []) {
  const groups = constellations(open, links);
  const linked = groups.filter((g) => g.length > 1);
  const singles = groups.filter((g) => g.length === 1).map((g) => g[0]);
  const indexOf = new Map(open.map((text, index) => [text, index]));
  const star = new Map();
  const clusters = [];

  // Linked to-dos: each constellation takes a full row of the sky, centred,
  // with its own room. Its members are placed around the centre — the hub in
  // the middle when there is one, the rest on an ellipse — and the stars carry
  // their labels on the side away from the middle so they do not collide.
  let y = 16;
  for (const [gi, members] of linked.entries()) {
    const n = members.length;
    const key = members.join("|");
    const radius = Math.min(82, 50 + 7 * Math.sqrt(n));
    const phase = randOf(key, 1) * Math.PI * 2;
    const hub = (() => {
      const degree = new Map(members.map((m) => [m, 0]));
      for (const link of links ?? []) {
        if (degree.has(link.from) && degree.has(link.to) && link.from !== link.to) {
          degree.set(link.from, degree.get(link.from) + 1);
          degree.set(link.to, degree.get(link.to) + 1);
        }
      }
      const sorted = [...degree.entries()].sort((a, b) => b[1] - a[1]);
      return n >= 3 && sorted[0][1] >= n - 1 ? sorted[0][0] : null;
    })();
    const cx = MAP_W / 2 + (randOf(key, 2) - 0.5) * 64;
    const cy = y + 40 + radius * 0.78;
    const ring = hub ? members.filter((m) => m !== hub) : members;
    const placed = new Map();
    if (hub) {
      placed.set(hub, {
        x: cx + (randOf(key, 3) - 0.5) * 8,
        y: cy + (randOf(key, 4) - 0.5) * 8,
        labelPos: "above",
      });
    }
    ring.forEach((text, i) => {
      const angle = phase + (Math.PI * 2 * i) / ring.length;
      placed.set(text, {
        x: cx + Math.cos(angle) * radius + (randOf(text, 5) - 0.5) * 7,
        y: cy + Math.sin(angle) * radius * 0.78 + (randOf(text, 6) - 0.5) * 6,
        labelPos: Math.sin(angle) > 0.15 ? "below" : "above",
      });
    });
    for (const text of members) {
      const point = placed.get(text);
      star.set(text, { text, index: indexOf.get(text), ...point });
    }
    clusters.push({ cx, cy, r: radius + 24, gi });
    y += radius * 2 * 0.78 + 68;
  }

  // The stars with no links are scattered over the field below the
  // constellations: deterministic points found by rejection, keeping their
  // distance, so they look like a sky rather than a grid.
  const fieldTop = singles.length ? y + (linked.length ? 18 : 8) : y;
  const fieldH = singles.length ? Math.max(180, Math.ceil(singles.length / 2) * 88 + 36) : 0;
  const scattered = [];
  singles.forEach((text) => {
    let best = null;
    let bestDist = -1;
    for (let k = 0; k < 90; k++) {
      const x = 54 + randOf(text, 20 + k) * (MAP_W - 108);
      const yy = fieldTop + 34 + randOf(text, 140 + k) * Math.max(1, fieldH - 70);
      let dist = Infinity;
      for (const other of scattered) dist = Math.min(dist, Math.hypot(other.x - x, other.y - yy));
      if (dist >= 74) {
        best = { x, y: yy };
        break;
      }
      if (dist > bestDist) {
        bestDist = dist;
        best = { x, y: yy };
      }
    }
    best.labelPos = "below";
    scattered.push(best);
    star.set(text, { text, index: indexOf.get(text), ...best });
  });
  const height = Math.max(220, fieldTop + (singles.length ? fieldH : 10));

  const stars = open.map((text) => star.get(text)).filter(Boolean);

  // The threads: each link between two placed stars, drawn once.
  const edges = [];
  const seen = new Set();
  for (const link of links ?? []) {
    const a = star.get(link.from);
    const b = star.get(link.to);
    if (!a || !b || a === b) continue;
    const a2 = a.index < b.index ? a : b;
    const b2 = a2 === a ? b : a;
    const key = `${a2.index}:${b2.index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ from: { x: a2.x, y: a2.y }, to: { x: b2.x, y: b2.y } });
  }

  // The dust: finished to-dos as dim embers, and a quiet field of background
  // stars so the sky is never empty.
  const dust = [];
  doneItems.slice(0, 60).forEach((text, i) => {
    dust.push({
      x: 8 + randOf(text, 9) * (MAP_W - 16),
      y: 8 + randOf(text, 10) * (height - 16),
      size: 1.4 + randOf(text, 11) * 1.6,
      opacity: 0.14 + randOf(text, 12) * 0.22,
      color: "done",
    });
  });
  for (let i = 0; i < 48; i++) {
    dust.push({
      x: 4 + randOf(`sky-${i}`, 13) * (MAP_W - 8),
      y: 4 + randOf(`sky-${i}`, 14) * (height - 8),
      size: 0.8 + randOf(`sky-${i}`, 15) * 1.3,
      opacity: 0.06 + randOf(`sky-${i}`, 16) * 0.18,
      color: "star",
    });
  }

  return { width: MAP_W, height, stars, edges, clusters, dust };
}

// A rectangle covering the whole of an element, for the painted sky and its
// threads.
function fullRect() {
  return PathBuilder.fill()
    .move_to("0%", "0%")
    .line_to("100%", "0%")
    .line_to("100%", "100%")
    .line_to("0%", "100%")
    .close()
    .build();
}

// The name of the repository: the last segment of the folder it lives in.
function repoName(folder) {
  const parts = String(folder).split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "~";
}

// The colour the space wears in the sidebar, so the panel says the same thing
// the sidebar says: this block is that space.
function spaceColor(t, id) {
  const c = (shared("space.colors") ?? {})[id] ?? "ansi6";
  return c.startsWith("#") ? c : (MARK[c] ?? t[c] ?? t.dim);
}

// The directory above this one.
function parentOf(dir) {
  const trimmed = String(dir).replace(/\/+$/, "");
  const at = trimmed.lastIndexOf("/");
  if (at < 0) return null;
  if (at === 0) return "/";
  return trimmed.slice(0, at);
}

// The space the window is showing, and where its work is.
//
// A space's folder is where its *next* terminal starts, which goes stale as
// soon as a terminal moves: a space named for one repository whose terminal
// sits in another points at the wrong repository, and the panel then mirrors
// a repository nobody is in. The space that is shown is the one the sidebar
// has selected, and the folder that is true is the one the terminal in it is
// in.
function current() {
  const all = spaces();
  const focus = focused();
  const space =
    all.find((s) => s.active) ??
    (focus ? all.find((s) => s.id === focus.space) : null) ??
    null;
  if (!space) return null;

  const tab = space.tabs?.find((t) => t.active) ?? null;
  const shown = tab ? panes().filter((p) => p.tab === tab.id) : [];
  const pane = shown.find((p) => p.focused) ?? shown.find((p) => p.cwd) ?? null;

  // The focused terminal counts only when it belongs to the shown space: the
  // focus can still be sitting in the space the person just left.
  const mine = focus && focus.space === space.id ? focus : null;
  const folder = mine?.cwd || pane?.cwd || space.folder || null;
  const branch = pane?.branch || space.branch || null;
  return { space, folder, branch };
}

// The repository's TODO.md is canonical. It sits at the root of the
// repository, which is not always the folder the terminal is in, so the
// search walks up and takes the first one it finds.
async function findTodos(folder, machine) {
  const here = home();
  let dir = folder;
  for (;;) {
    let text = null;
    try {
      text = await readTextFile(`${dir}/TODO.md`, { on: machine ?? null });
    } catch {
      // A machine that cannot be reached has nothing to show.
      text = null;
    }
    if (text !== null && text !== undefined) {
      return { folder: dir, ...parseTodos(text) };
    }
    if (!dir || dir === here) break;
    const up = parentOf(dir);
    if (!up || up === dir) break;
    dir = up;
  }
  return { folder, open: [], done: 0, doneItems: [], links: [], missing: true };
}

// The quick to-dos of every space, as a copy: what is written back is what
// was changed.
function quickStore() {
  const v = shared(QUICK);
  const s = v && typeof v === "object" ? v : {};
  const perSpace = {};
  for (const [id, list] of Object.entries(s.spaces ?? {})) {
    perSpace[id] = (list ?? []).map((i) => ({ ...i }));
  }
  return { global: (s.global ?? []).map((i) => ({ ...i })), spaces: perSpace };
}

export default class Pungitore extends View {
  init(_props, cx) {
    this.target = null;
    this.todos = { open: [], done: 0, doneItems: [], links: [], missing: true };
    this.key = null;
    this.loading = false;
    this.typing = false;
    // The star the person picked in the map, and the edit it may be in.
    this.selected = null;
    this.editing = false;
    this.editDraft = null;
    this.notice = null;
    // The sky as last laid out, and the camera looking at it.
    this.sky = null;
    this.skySig = "";
    this.view = { zoom: 1, tx: 0, ty: 0 };
    this.drag = null;
    this.suppressClick = false;
    this.handle = cx.focus_handle();
    this.draft = InputState.new({ placeholder: "Add a to-do…" });
    this.draft.on("submit", (_e, cx) => this.addQuick(cx));
    this.draft.on("focus", (_e, cx) => {
      this.typing = true;
      cx.notify();
    });
    if (checking()) return;
    this.refresh(cx);
    // The file changes under us; the app's own data does not, and that arrives
    // by itself.
    cx.timer.every(5000, (cx) => this.refresh(cx));
  }

  // What the panel is looking at, as one string: the space and the folder it
  // works in. When it changes, the to-dos on screen belong to another
  // repository and have to be read again.
  static keyOf(here) {
    return here ? `${here.space.id}|${here.folder ?? ""}` : "none";
  }

  // The poll: the file changes under us, and the to-dos on screen move.
  async refresh(cx) {
    const here = current();
    this.key = Pungitore.keyOf(here);
    await this.load(cx, here);
  }

  // Reading the repository: its TODO.md.
  async load(cx, here) {
    const key = Pungitore.keyOf(here);
    const todos = here && here.folder
      ? await findTodos(here.folder, here.space.machine)
      : { folder: null, open: [], done: 0, doneItems: [], links: [], missing: true };
    // The person moved on while the file was being read: what came back
    // belongs to a repository the panel is no longer showing.
    if (key !== this.key) return;
    // The repository is the folder the TODO.md was found in: the terminal may
    // sit in a directory below it.
    this.target = here ? { ...here, folder: todos.folder ?? here.folder } : null;
    this.todos = todos;
    const sky = todos.open.length ? layoutSky(todos.open, todos.links, todos.doneItems) : null;
    const sig = sky
      ? `${todos.open.join("\u0001")}\u0002${(todos.links ?? []).map((l) => `${l.from}\u0003${l.to}`).join("\u0001")}\u0002${sky.height}`
      : "";
    if (sig !== this.skySig) {
      this.skySig = sig;
      this.sky = sky;
      this.view = fitView(sky);
      this.drag = null;
    }
    this.loading = false;
    // A star that was picked and is no longer in the list takes its menu with
    // it.
    if (this.selected !== null && !todos.open.includes(this.selected)) {
      this.selected = null;
      this.editing = false;
      this.editDraft = null;
    }
    cx.notify();
  }

  // The agents working in the space, by status.
  agentsIn(spaceId) {
    if (!spaceId) return [];
    return agents().filter((a) => a.space === spaceId);
  }

  // A to-do is a message to an agent, so it is not sent on a click: the
  // to-do opens in a dialog where it can be read, changed, and only then
  // sent as the first message of a new session.
  confirm(space, folder, text, hint) {
    openOverlay({
      mod: "pungitore-confirm",
      kind: "dialog",
      width: 520,
      height: 260,
      props: { space: space.id, folder, name: repoName(folder), text, hint },
    });
  }

  // --- the map's camera -----------------------------------------------------
  // The sky lives in its own world (0..width, 0..height). The camera maps a
  // world point to the viewport: screen = world * zoom + pan.

  screenPoint(x, y) {
    return { x: x * this.view.zoom + this.view.tx, y: y * this.view.zoom + this.view.ty };
  }

  // Zooming keeps the middle of the viewport fixed, the way a map centre does.
  zoomTo(next, cx) {
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    if (zoom === this.view.zoom) return;
    const ratio = zoom / this.view.zoom;
    this.view = {
      zoom,
      tx: VIEW_W / 2 + (this.view.tx - VIEW_W / 2) * ratio,
      ty: VIEW_H / 2 + (this.view.ty - VIEW_H / 2) * ratio,
    };
    cx.notify();
  }

  zoomBy(factor, cx) {
    this.zoomTo(this.view.zoom * factor, cx);
  }

  fitMap(cx) {
    this.view = fitView(this.sky);
    this.drag = null;
    cx.notify();
  }

  beginPan(event) {
    this.drag = { x: event.position.x, y: event.position.y, tx: this.view.tx, ty: this.view.ty, travel: 0 };
    this.suppressClick = false;
  }

  movePan(event, cx) {
    if (!this.drag || event.pressed_button !== "left") return;
    const dx = event.position.x - this.drag.x;
    const dy = event.position.y - this.drag.y;
    this.drag.travel = Math.max(this.drag.travel, Math.hypot(dx, dy));
    this.view = { ...this.view, tx: this.drag.tx + dx, ty: this.drag.ty + dy };
    cx.notify();
  }

  endPan() {
    if (this.drag && this.drag.travel > 4) this.suppressClick = true;
    this.drag = null;
  }

  wheelMap(event, cx) {
    const dy = event.delta?.y ?? 0;
    if (!dy) return;
    cx.stop_propagation();
    this.zoomBy(dy > 0 ? 0.9 : 1.1, cx);
  }

  // The to-do tool that writes the repository's TODO.md: the newest installed
  // copy of pungitore-core.
  async todoScript() {
    const root = `${home()}/.claude/plugins/cache/pungitore-workspace/pungitore-core`;
    try {
      const versions = (await fs.readdir(root)).sort().reverse();
      for (const version of versions) {
        const path = `${root}/${version}/scripts/todo.sh`;
        // `fs.exists`, not `fs.access`: Herdr's fs has no `access`.
        if (await fs.exists(path)) return path;
      }
    } catch {
      // The core plugin is not installed here.
    }
    return null;
  }

  // Running a verb of the to-do tool in the repository in front (ADR-0052).
  // A space on another machine cannot be written from here: its actions stay
  // in the chat.
  async runTodo(verb, args, cx) {
    const target = this.target;
    if (!target || target.space.machine) return;
    const script = await this.todoScript();
    if (!script) {
      this.notice = "the to-do tool is not installed here";
      cx.notify();
      return;
    }
    let r;
    try {
      r = await exec("bash", [script, "--project", target.folder, verb, ...args], { timeout: 20000 });
    } catch (e) {
      r = { code: 1, stdout: "", stderr: String(e?.message ?? e) };
    }
    if (r.code !== 0) {
      this.notice = (r.stderr || r.stdout || `todo.sh exited ${r.code}`).trim();
      cx.notify();
      return;
    }
    this.notice = null;
    this.selected = null;
    this.editing = false;
    this.editDraft = null;
    await this.refresh(cx);
  }

  select(text, cx) {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    this.selected = text;
    this.editing = false;
    this.editDraft = null;
    this.notice = null;
    cx.notify();
  }

  closeMenu(cx) {
    this.selected = null;
    this.editing = false;
    this.editDraft = null;
    this.notice = null;
    cx.notify();
  }

  startEdit(text, cx) {
    this.editing = true;
    this.notice = null;
    this.editDraft = InputState.new({ value: text, placeholder: "Edit the to-do…" });
    cx.notify();
  }

  async saveEdit(cx) {
    const next = String(this.editDraft?.value() ?? "").trim();
    const old = this.selected;
    if (!old) return;
    if (!next || next === old) {
      this.editing = false;
      this.editDraft = null;
      cx.notify();
      return;
    }
    await this.runTodo("edit", [old, next], cx);
  }

  // One button of the star's menu.
  button(t, id, label, on_click, options = {}) {
    const solid = options.solid || options.accent;
    return h_flex()
      .id(id)
      .h(26)
      .px(9)
      .gap(4)
      .items_center()
      .justify_center()
      .rounded(7)
      .border_1()
      .border_color(solid ? t.solid : t.border)
      .bg(solid ? t.solid : t.raised)
      .cursor_pointer()
      .opacity(0.94)
      .transition("opacity", { duration: 140, easing: "ease-out" })
      .hover((s) => s.opacity(1).when(!solid, (el) => el.bg(t.hover)))
      .on_click(on_click)
      .child(
        div()
          .text_size(10.5)
          .font_medium()
          .text_color(solid ? t.solid_foreground : options.blocked ? t.blocked : t.foreground)
          .child(label),
      );
  }

  // A small square button in the map's navigation toolbar.
  navButton(t, id, icon, tip, handler) {
    return h_flex()
      .id(id)
      .w(24)
      .h(24)
      .items_center()
      .justify_center()
      .rounded(7)
      .cursor_pointer()
      .text_color(t.muted)
      .opacity(0.85)
      .transition("opacity", { duration: 140, easing: "ease-out" })
      .hover((s) => s.bg(t.hover).text_color(t.foreground).opacity(1))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(handler)
      .tooltip(tip)
      .child(svg(icon).size(12));
  }

  // A star in the sky: a glowing point at its own place on the canvas, its
  // name under it, and the whole of the to-do on hover at once. A click picks
  // it for the menu. The next to-do is bigger, accented, has cross rays and
  // two slow pulse rings; the selected star carries a ring.
  star(t, entry, selected, first) {
    const point = this.screenPoint(entry.x, entry.y);
    const x = point.x;
    const y = point.y;
    const { text, index } = entry;
    const size = first ? 26 : 20;
    const halo = first ? 66 : 46;
    const tint = first || selected ? t.accent : t.foreground;
    const bright = first || selected;

    const node = h_flex()
      .id(`star-${index}`)
      .w(size)
      .h(size)
      .relative()
      .items_center()
      .justify_center()
      .cursor_pointer()
      .on_click((_e, cx) => this.select(text, cx))
      // Three soft halos around the point: the glow of the star.
      .child(
        div()
          .absolute()
          .left(-(halo - size) / 2)
          .top(-(halo - size) / 2)
          .size(halo)
          .rounded_full()
          .bg(tint)
          .opacity(first ? 0.09 : selected ? 0.1 : 0.05),
      )
      .child(
        div()
          .absolute()
          .left(-(halo * 0.55 - size) / 2)
          .top(-(halo * 0.55 - size) / 2)
          .size(halo * 0.55)
          .rounded_full()
          .bg(tint)
          .opacity(first ? 0.16 : selected ? 0.15 : 0.085),
      )
      .child(
        div()
          .absolute()
          .left(-(halo * 0.3 - size) / 2)
          .top(-(halo * 0.3 - size) / 2)
          .size(halo * 0.3)
          .rounded_full()
          .bg(tint)
          .opacity(first ? 0.3 : selected ? 0.26 : 0.17),
      )
      // The slow breathing rings of the next to-do (native, about 30fps).
      .when(first, (el) =>
        el
          .child(
            div()
              .absolute()
              .left(-(44 - size) / 2)
              .top(-(44 - size) / 2)
              .size(44)
              .rounded_full()
              .border_1()
              .border_color(t.accent)
              .loop("opacity", { from: 0.42, to: 0.04, period: 2800, easing: "ease-in-out" }),
          )
          .child(
            div()
              .absolute()
              .left(-(64 - size) / 2)
              .top(-(64 - size) / 2)
              .size(64)
              .rounded_full()
              .border_1()
              .border_color(t.accent)
              .loop("opacity", { from: 0.22, to: 0.02, period: 3800, easing: "ease-in-out" }),
          ),
      )
      .when(bright, (el) =>
        el
          .child(
            div()
              .absolute()
              .left(-halo * 0.34)
              .top(size / 2)
              .w(halo * 0.68)
              .h(1)
              .bg(t.accent)
              .opacity(0.32),
          )
          .child(
            div()
              .absolute()
              .left(size / 2)
              .top(-halo * 0.34)
              .w(1)
              .h(halo * 0.68)
              .bg(t.accent)
              .opacity(0.32),
          ),
      )
      .child(svg("mods/pungitore-panel/star.svg").size(first ? 19 : 13).text_color(bright ? t.accent : t.foreground))
      .when(selected, (el) =>
        el.child(
          div()
            .absolute()
            .left(-7)
            .top(-7)
            .size(size + 14)
            .rounded_full()
            .border_1()
            .border_color(t.accent)
            .opacity(0.9),
        ),
      )
      .child(
        div()
          .absolute()
          .left(-(LABEL_W - size) / 2)
          .top(entry.labelPos === "above" ? -(size - 2) : size + 2)
          .w(LABEL_W)
          .text_center()
          .truncate()
          .text_size(9.5)
          .font_medium()
          .text_color(bright ? t.foreground : t.muted)
          .child(labelOf(text)),
      );

    const tip = v_flex()
      .px(11)
      .py(8)
      .max_w(250)
      .gap(4)
      .rounded(10)
      .bg(t.popover)
      .border_1()
      .border_color(first ? t.accent : t.border)
      .shadow_lg();

    if (first) tip.child(div().text_size(9).font_semibold().text_color(t.accent).child("NEXT"));
    if (selected) tip.child(div().text_size(9).font_semibold().text_color(t.accent).child("PICKED"));
    tip.child(div().text_size(11).text_color(t.foreground).child(text));

    return div()
      .absolute()
      .left(x - size / 2)
      .top(y - size / 2)
      .w(size)
      .h(size)
      .child(
        HoverCard.new(`star-tip-${index}`)
          .w_full()
          .open_delay(0)
          .close_delay(0)
          .anchor("right_center")
          .trigger(node)
          .content(tip),
      );
  }

  // The star map: a 2D sky inside a fixed viewport. Every open to-do is a
  // star at a point of its own world; the links between them are drawn as
  // luminous threads; linked groups sit in soft constellation halos; the
  // finished to-dos and a background field are dust. The layout is computed
  // from the file, so the same TODO.md always paints the same sky (ADR-0052).
  // The camera can pan (drag), zoom (buttons or wheel) and fit the sky.
  starMap(t, target, todos) {
    if (this.loading) return [div().px(8).py(3).text_size(11).text_color(t.dim).child("reading…")];
    if (!todos.open.length) {
      return [div().px(8).py(3).text_size(11).text_color(t.dim).child(todos.missing ? "no TODO.md" : "nothing to do")];
    }
    const sky = this.sky ?? layoutSky(todos.open, todos.links, todos.doneItems);
    const zoom = this.view.zoom;
    const px = (x) => x * zoom + this.view.tx;
    const py = (y) => y * zoom + this.view.ty;
    const inView = (x, y, margin = 12) =>
      x >= -margin && x <= VIEW_W + margin && y >= -margin && y <= VIEW_H + margin;
    const children = [];

    // The night sky: a soft gradient over the whole viewport.
    children.push(
      globalThis.window
        .paint_path(fullRect(), Background.linear_gradient(165, t.surface, t.background))
        .absolute()
        .top(0)
        .left(0)
        .size_full(),
    );
    // Two very soft nebula clouds anchored to the viewport.
    children.push(
      div()
        .absolute()
        .left(-110)
        .top(-90)
        .size(320)
        .rounded_full()
        .bg(t.accent)
        .opacity(0.055),
    );
    children.push(
      div()
        .absolute()
        .left(190)
        .top(170)
        .size(250)
        .rounded_full()
        .bg(t.accent)
        .opacity(0.035),
    );

    // The dust: dim embers of finished to-dos and the quiet background stars.
    // A few of them twinkle on a slow native loop.
    sky.dust.forEach((grain, i) => {
      const x = px(grain.x);
      const y = py(grain.y);
      if (!inView(x, y, 4)) return;
      const dot = div()
        .absolute()
        .left(x)
        .top(y)
        .size(grain.size)
        .rounded_full()
        .bg(grain.color === "done" ? t.dim : t.muted);
      if (grain.color === "star" && i % 6 === 0) {
        dot.loop("opacity", {
          from: 0.04,
          to: Math.min(0.55, grain.opacity + 0.24),
          period: 2200 + ((i * 193) % 1900),
          easing: "ease-in-out",
        });
      } else {
        dot.opacity(grain.opacity);
      }
      children.push(dot);
    });

    // The constellations: three soft halos and a faint boundary ring behind
    // each linked group; the middle halo breathes slowly.
    for (const [gi, cluster] of sky.clusters.entries()) {
      const cx = px(cluster.cx);
      const cy = py(cluster.cy);
      const r = cluster.r * zoom;
      if (!inView(cx, cy, r + 20)) continue;
      children.push(
        div()
          .absolute()
          .left(cx - r)
          .top(cy - r)
          .size(r * 2)
          .rounded_full()
          .border_1()
          .border_color(t.accent)
          .opacity(0.09),
      );
      children.push(
        div()
          .absolute()
          .left(cx - r)
          .top(cy - r)
          .size(r * 2)
          .rounded_full()
          .bg(t.accent)
          .loop("opacity", { from: 0.03, to: 0.085, period: 4200 + gi * 900, easing: "ease-in-out" }),
      );
      children.push(
        div()
          .absolute()
          .left(cx - r * 0.62)
          .top(cy - r * 0.62)
          .size(r * 1.24)
          .rounded_full()
          .bg(t.accent)
          .opacity(0.05),
      );
      children.push(
        div()
          .absolute()
          .left(cx - r * 0.36)
          .top(cy - r * 0.36)
          .size(r * 0.72)
          .rounded_full()
          .bg(t.accent)
          .opacity(0.055),
      );
    }

    // The threads between the linked stars: a wide faint glow, a mid glow and
    // a crisp bright line.
    if (sky.edges.length) {
      const edge = sky.edges[0];
      const visible = sky.edges.some((e) => {
        const a = { x: px(e.from.x), y: py(e.from.y) };
        const b = { x: px(e.to.x), y: py(e.to.y) };
        return inView(a.x, a.y, 40) || inView(b.x, b.y, 40);
      });
      if (visible || sky.edges.length === 1) {
        const threadPath = (width) => {
          const builder = PathBuilder.stroke(width);
          for (const e of sky.edges) {
            builder.move_to(px(e.from.x), py(e.from.y));
            builder.line_to(px(e.to.x), py(e.to.y));
          }
          return builder.build();
        };
        children.push(
          globalThis.window
            .paint_path(threadPath(8), Background.solid(t.accent))
            .absolute()
            .top(0)
            .left(0)
            .size_full()
            .opacity(0.06),
        );
        children.push(
          globalThis.window
            .paint_path(threadPath(3), Background.solid(t.accent))
            .absolute()
            .top(0)
            .left(0)
            .size_full()
            .opacity(0.16),
        );
        children.push(
          globalThis.window
            .paint_path(threadPath(1), Background.solid(t.accent))
            .absolute()
            .top(0)
            .left(0)
            .size_full()
            .opacity(0.7),
        );
      }
    }

    // The stars themselves.
    for (const entry of sky.stars) {
      children.push(this.star(t, entry, this.selected === entry.text, entry.index === 0));
    }

    // The HUD: a quiet status chip, the drag/scroll hint, and the navigation
    // toolbar (zoom -, percentage, zoom +, fit).
    const linkedCount = sky.clusters.length;
    const statusText =
      `${sky.stars.length} ${sky.stars.length === 1 ? "star" : "stars"}` +
      (linkedCount ? ` · ${linkedCount} ${linkedCount === 1 ? "constellation" : "constellations"}` : "");
    children.push(
      h_flex()
        .id("star-map-status")
        .absolute()
        .left(10)
        .top(10)
        .h(22)
        .px(8)
        .gap(5)
        .items_center()
        .rounded(7)
        .bg(t.chrome)
        .border_1()
        .border_color(t.border)
        .opacity(0.92)
        .child(svg("mods/pungitore-panel/star.svg").size(9).text_color(t.accent))
        .child(div().text_size(9.5).text_color(t.muted).child(statusText)),
    );
    children.push(
      div()
        .absolute()
        .left(10)
        .bottom(10)
        .text_size(9)
        .text_color(t.dim)
        .child("drag to pan · scroll to zoom"),
    );
    const toolbar = h_flex()
      .id("star-nav")
      .absolute()
      .right(10)
      .bottom(10)
      .h(28)
      .px(3)
      .gap(1)
      .items_center()
      .rounded(9)
      .bg(t.chrome)
      .border_1()
      .border_color(t.border)
      .shadow_lg()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation());
    toolbar.child(
      this.navButton(t, "star-zoom-out", "mods/pungitore-panel/minus.svg", "Zoom out", (_e, cx) => this.zoomBy(0.8, cx)),
    );
    toolbar.child(
      div()
        .id("star-zoom")
        .w(36)
        .text_center()
        .text_size(9.5)
        .font_medium()
        .text_color(t.muted)
        .child(`${Math.round(this.view.zoom * 100)}%`),
    );
    toolbar.child(
      this.navButton(t, "star-zoom-in", "mods/pungitore-panel/plus.svg", "Zoom in", (_e, cx) => this.zoomBy(1.25, cx)),
    );
    toolbar.child(div().w(1).h(14).bg(t.border).mx(2));
    toolbar.child(
      this.navButton(t, "star-fit", "mods/pungitore-panel/fit.svg", "Fit the sky", (_e, cx) => this.fitMap(cx)),
    );
    children.push(toolbar);

    return [
      v_flex()
        .id("star-map")
        .relative()
        .w_full()
        .h(VIEW_H)
        .rounded(12)
        .overflow_hidden()
        .bg(t.background)
        .border_1()
        .border_color(t.border)
        .cursor_grab()
        .when(this.drag, (el) => el.cursor_grabbing())
        .on_mouse_down("left", (e, _cx) => this.beginPan(e))
        .on_mouse_move((e, cx) => this.movePan(e, cx))
        .on_mouse_up("left", () => this.endPan())
        .on_scroll_wheel((e, cx) => this.wheelMap(e, cx))
        .children(children),
    ];
  }

  // The menu of the star that was clicked: send it to the chat, edit it, drop
  // it, or move it to the top or bottom of the priority (ADR-0052).
  starMenu(t, target) {
    const text = this.selected;
    if (!text || !this.todos.open.includes(text)) return null;
    const remote = Boolean(target.space.machine);

    const row1 = [];
    row1.push(this.button(t, "star-send", "Send to chat", () => this.confirm(target.space, target.folder, text), { solid: true }));
    if (!remote) {
      if (this.editing) {
        row1.push(this.button(t, "star-save", "Save", (_e, cx) => this.saveEdit(cx), { accent: true }));
        row1.push(
          this.button(t, "star-cancel", "Cancel", (_e, cx) => {
            this.editing = false;
            this.editDraft = null;
            cx.notify();
          }),
        );
      } else {
        row1.push(this.button(t, "star-edit", "Edit", (_e, cx) => this.startEdit(text, cx)));
      }
    }
    row1.push(this.button(t, "star-close", "Close", (_e, cx) => this.closeMenu(cx)));

    const row2 =
      remote || this.editing
        ? null
        : h_flex()
            .id("star-actions")
            .gap(5)
            .items_center()
            .child(this.button(t, "star-top", "Top", (_e, cx) => this.runTodo("top", [text], cx)))
            .child(this.button(t, "star-bottom", "Bottom", (_e, cx) => this.runTodo("bottom", [text], cx)))
            .child(this.button(t, "star-drop", "Drop", (_e, cx) => this.runTodo("remove", [text], cx), { blocked: true }));

    return v_flex()
      .id("star-menu")
      .w_full()
      .gap(7)
      .p(10)
      .mt(6)
      .rounded(12)
      .border_1()
      .border_color(t.accent)
      .bg(t.chrome)
      .shadow_lg()
      .child(
        h_flex()
          .w_full()
          .gap(5)
          .items_center()
          .child(svg("mods/pungitore-panel/star.svg").size(9).text_color(t.accent))
          .child(div().text_size(9).font_semibold().text_color(t.muted).child("PICKED TO-DO")),
      )
      .child(div().text_size(11.5).text_color(t.foreground).child(text))
      .when(this.editing, (el) =>
        el.child(
          h_flex()
            .id("star-edit-field")
            .h(30)
            .px(9)
            .items_center()
            .rounded(8)
            .border_1()
            .border_color(t.accent)
            .bg(t.background)
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(Input.new(this.editDraft).flex_1().h_full().text_size(11.5).text_color(t.foreground)),
        ),
      )
      .child(h_flex().id("star-menu-main").gap(5).items_center().children(row1))
      .when(Boolean(row2), (el) => el.child(row2))
      .when(remote, (el) =>
        el.child(
          div()
            .text_size(10.5)
            .text_color(t.dim)
            .child(`This space lives on ${target.space.machine}: send it to the chat to change it.`),
        ),
      )
      .when(Boolean(this.notice), (el) => el.child(div().text_size(10.5).text_color(t.blocked).child(this.notice)));
  }

  // The agent's status is one word — working, blocked, done, idle — and its
  // title says which terminal it is.
  statusLine(t, agent) {
    const state = agent.status || "unknown";
    const color = t[STATE_COLOR[state] || "unknown"] || t.dim;
    const message = agent.title ? ` — ${agent.title}` : "";
    return h_flex()
      .gap(5)
      .items_center()
      .child(div().size(7).flex_none().rounded_full().bg(color))
      .child(
        div()
          .min_w(0)
          .truncate()
          .text_size(11)
          .text_color(t.muted)
          .child(`${state}${message}`),
      );
  }

  // The repository the space works in, and the to-dos it holds.
  spaceBlock(t, target, todos) {
    const here = this.agentsIn(target.space.id);
    // The colour the space wears in the sidebar: the panel says which space it
    // is showing, in the colour that space wears.
    const color = spaceColor(t, target.space.id);

    const header = h_flex()
      .id("pungitore-head")
      .gap(6)
      .items_center()
      .justify_between()
      .child(
        h_flex()
          .min_w(0)
          .gap(6)
          .items_center()
          .child(div().size(8).flex_none().rounded(2).bg(color))
          .child(
            div()
              .min_w(0)
              .truncate()
              .text_size(12)
              .font_semibold()
              .text_color(color)
              .child(repoName(target.folder)),
          ),
      )
      .when(target.branch, (el) => el.child(div().flex_none().text_size(10.5).text_color(t.dim).child(target.branch)));

    const list = this.starMap(t, target, todos);

    return v_flex()
      .id("pungitore-space")
      .w_full()
      .gap(3)
      .py(6)
      .child(header)
      .children(here.map((agent) => this.statusLine(t, agent)))
      .children(list)
      .when(this.selected !== null && !this.loading, (el) => el.child(this.starMenu(t, target)))
      .when(todos.done > 0, (el) =>
        el.child(div().px(8).text_size(10.5).text_color(t.dim).child(`${todos.done} done`)),
      );
  }

  // The quick to-dos of the space in front: what the person typed by hand.
  quickList() {
    const id = this.target?.space?.id ?? null;
    if (!id) return [];
    return quickStore().spaces[id] ?? [];
  }

  writeQuick(list, cx) {
    const id = this.target?.space?.id ?? null;
    if (!id) return;
    const v = quickStore();
    v.spaces[id] = list;
    setShared(QUICK, v);
    cx.notify();
  }

  // A new quick to-do: it belongs to the space in front.
  addQuick(cx) {
    const text = this.draft.value().trim();
    const id = this.target?.space?.id ?? null;
    if (!text || !id) return;
    const v = quickStore();
    v.spaces[id] = [...(v.spaces[id] ?? []), { id: uid(), text, done: false }];
    setShared(QUICK, v);
    this.draft.set_value("");
    cx.notify();
  }

  toggleQuick(item, cx) {
    this.writeQuick(this.quickList().map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)), cx);
  }

  dropQuick(item, cx) {
    this.writeQuick(this.quickList().filter((i) => i.id !== item.id), cx);
  }

  // A quick to-do goes to a session, where it is refined and then written into
  // the repository's TODO.md. The dialog says so, so the agent is not left to
  // guess what the to-do is for.
  quickRow(t, item, target) {
    const box = h_flex()
      .id(`quick-box-${item.id}`)
      .w(16)
      .flex_none()
      .justify_center()
      .items_center()
      .cursor_pointer()
      .child(
        div()
          .size(11)
          .rounded(3)
          .border_1()
          .border_color(item.done ? t.done : t.border)
          .bg(item.done ? t.done : t.popover)
          .when(item.done, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(8).text_color(t.background))),
      );
    return h_flex()
      .id(`quick-${item.id}`)
      .min_h(28)
      .px(8)
      .gap(8)
      .rounded(6)
      .items_center()
      .hover((s) => s.bg(t.hover))
      .child(box.on_click((_e, cx) => this.toggleQuick(item, cx)))
      .child(
        h_flex()
          .id(`quick-open-${item.id}`)
          .flex_1()
          .min_w(0)
          .items_center()
          .cursor_pointer()
          .on_click((_e, cx) =>
            this.confirm(
              target.space,
              target.folder,
              item.text,
              "The session refines this to-do and writes it into this repository's TODO.md.",
            ),
          )
          .child(
            div()
              .flex_1()
              .truncate()
              .text_size(11.5)
              .text_color(item.done ? t.dim : t.foreground)
              .child(item.text),
          ),
      )
      .child(
        h_flex()
          .id(`quick-drop-${item.id}`)
          .w(18)
          .flex_none()
          .justify_center()
          .items_center()
          .cursor_pointer()
          .opacity(0.5)
          .hover((s) => s.opacity(1).text_color(t.blocked))
          .on_click((_e, cx) => this.dropQuick(item, cx))
          .child(svg("mods/workspace-chrome/x.svg").size(11)),
      );
  }

  // The second list: the quick to-dos, and the field that writes one.
  quickBlock(t, target) {
    const list = this.quickList();
    return v_flex()
      .id("pungitore-quick")
      .w_full()
      .gap(3)
      .py(6)
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("Quick to-dos"))
          .child(div().flex_1())
          .child(div().text_size(10.5).text_color(t.dim).child("yours, kept in Herdr")),
      )
      .children(
        list.length
          ? list.map((item) => this.quickRow(t, item, target))
          : [div().px(8).py(3).text_size(11).text_color(t.dim).child("None yet — write one below.")],
      )
      .child(
        h_flex()
          .id("quick-add")
          .h(30)
          .px(9)
          .flex_1()
          .items_center()
          .rounded(8)
          .border_1()
          .border_color(this.typing ? t.accent : t.input)
          .bg(t.background)
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.draft).flex_1().h_full().text_size(12).text_color(t.foreground)),
      );
  }

  render(cx) {
    const t = theme();
    // Herdr redraws the mod when its live data changes — a space switched, a
    // terminal moved. The to-dos are ours to read, so they are read at once:
    // waiting for the next poll would leave the panel showing the repository
    // the person just left, for up to five seconds.
    const here = current();
    const key = Pungitore.keyOf(here);
    if (key !== this.key) {
      this.key = key;
      this.loading = true;
      this.todos = { open: [], done: 0, doneItems: [], links: [], missing: true };
      cx.timer.after(0, (cx) => this.load(cx, here));
    }
    const target = this.target;

    const title = h_flex()
      .id("pungitore-title")
      .px(4)
      .pb(2)
      .gap(6)
      .items_center()
      .child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("To-dos"));

    const body = target && target.folder
      ? [
          v_flex()
            .id("pungitore-repository")
            .w_full()
            .gap(3)
            .child(
              h_flex()
                .items_center()
                .gap(8)
                .child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("This repository"))
                .child(div().flex_1()),
            )
            .child(this.spaceBlock(t, target, this.todos)),
          this.quickBlock(t, target),
        ]
      : [
          div().px(4).py(6).text_size(11.5).text_color(t.dim).child("No space is shown."),
        ];

    return v_flex()
      .id("pungitore-root")
      .size_full()
      .min_h(0)
      .bg(t.surface)
      .overflow_y_scrollbar()
      .p(8)
      .gap(2)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape" && this.typing) {
          this.typing = false;
          this.handle.focus();
          cx.stop_propagation();
        }
      })
      .child(title)
      .children(body);
  }
}
