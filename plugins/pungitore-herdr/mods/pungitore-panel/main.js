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
  return clean.length > 34 ? `${clean.slice(0, 33)}…` : clean;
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
    return h_flex()
      .id(id)
      .px(8)
      .py(4)
      .rounded(6)
      .border_1()
      .border_color(options.accent ? t.accent : t.border)
      .bg(options.solid ? t.solid : t.raised)
      .cursor_pointer()
      .hover((s) => s.bg(options.solid ? t.solid : t.hover))
      .on_click(on_click)
      .child(
        div()
          .text_size(11)
          .font_medium()
          .text_color(options.solid ? t.solid_foreground : options.blocked ? t.blocked : t.foreground)
          .child(label),
      );
  }

  // A star in the sky: a glowing point at its own place on the canvas, its
  // name under it, and the whole of the to-do on hover at once. A click picks
  // it for the menu.
  star(t, entry, selected, first) {
    const { text, index, x, y } = entry;
    const size = first ? 26 : 20;
    const halo = first ? 62 : 44;
    const tint = first || selected ? t.accent : t.foreground;

    const node = h_flex()
      .id(`star-${index}`)
      .w(size)
      .h(size)
      .relative()
      .items_center()
      .justify_center()
      .cursor_pointer()
      .on_click((_e, cx) => this.select(text, cx))
      // Two soft halos around the point: the glow of the star.
      .child(
        div()
          .absolute()
          .left(-(halo - size) / 2)
          .top(-(halo - size) / 2)
          .size(halo)
          .rounded_full()
          .bg(tint)
          .opacity(first ? 0.16 : selected ? 0.14 : 0.07),
      )
      .child(
        div()
          .absolute()
          .left(-(halo * 0.45 - size) / 2)
          .top(-(halo * 0.45 - size) / 2)
          .size(halo * 0.45)
          .rounded_full()
          .bg(tint)
          .opacity(first ? 0.28 : selected ? 0.22 : 0.13),
      )
      .child(
        div()
          .text_size(first ? 19 : 13.5)
          .text_color(first || selected ? t.accent : t.foreground)
          .child("✦"),
      )
      .when(selected, (el) =>
        el.child(
          div()
            .absolute()
            .left(-6)
            .top(-6)
            .size(size + 12)
            .rounded_full()
            .border_1()
            .border_color(t.accent),
        ),
      )
      .when(first || selected, (el) =>
        el
          .child(
            div()
              .absolute()
              .left(-halo * 0.38)
              .top(size / 2)
              .w(halo * 0.76)
              .h(1)
              .bg(t.accent)
              .opacity(0.35),
          )
          .child(
            div()
              .absolute()
              .left(size / 2)
              .top(-halo * 0.38)
              .w(1)
              .h(halo * 0.76)
              .bg(t.accent)
              .opacity(0.35),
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
          .text_color(first || selected ? t.foreground : t.muted)
          .child(labelOf(text)),
      );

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
          .content(
            v_flex()
              .px(10)
              .py(7)
              .max_w(250)
              .gap(3)
              .rounded(8)
              .bg(t.popover)
              .border_1()
              .border_color(first ? t.accent : t.border)
              .when(first, (el) => el.child(div().text_size(9.5).font_semibold().text_color(t.accent).child("NEXT")))
              .child(div().text_size(11).text_color(t.foreground).child(text)),
          ),
      );
  }

  // The star map: a 2D sky inside the panel. Every open to-do is a star at a
  // point of its own; the links between them are drawn as luminous threads;
  // linked groups sit in soft constellation halos; the finished to-dos and a
  // background field are dust. The layout is computed from the file, so the
  // same TODO.md always paints the same sky (ADR-0052).
  starMap(t, target, todos) {
    if (this.loading) return [div().px(8).py(3).text_size(11).text_color(t.dim).child("reading…")];
    if (!todos.open.length) {
      return [div().px(8).py(3).text_size(11).text_color(t.dim).child(todos.missing ? "no TODO.md" : "nothing to do")];
    }
    const sky = layoutSky(todos.open, todos.links, todos.doneItems);
    const children = [];

    // The night sky: a soft gradient over the whole canvas.
    children.push(
      globalThis.window
        .paint_path(fullRect(), Background.linear_gradient(160, t.surface, t.background))
        .absolute()
        .top(0)
        .left(0)
        .size_full(),
    );

    // The dust: dim embers of finished to-dos and the quiet background stars.
    for (const grain of sky.dust) {
      children.push(
        div()
          .absolute()
          .left(grain.x)
          .top(grain.y)
          .size(grain.size)
          .rounded_full()
          .bg(grain.color === "done" ? t.dim : t.muted)
          .opacity(grain.opacity),
      );
    }

    // The constellations: two soft halos behind each linked group.
    for (const cluster of sky.clusters) {
      children.push(
        div()
          .absolute()
          .left(cluster.cx - cluster.r)
          .top(cluster.cy - cluster.r)
          .size(cluster.r * 2)
          .rounded_full()
          .bg(t.accent)
          .opacity(0.055),
      );
      children.push(
        div()
          .absolute()
          .left(cluster.cx - cluster.r * 0.62)
          .top(cluster.cy - cluster.r * 0.62)
          .size(cluster.r * 1.24)
          .rounded_full()
          .bg(t.accent)
          .opacity(0.06),
      );
    }

    // The threads between the linked stars: a wide faint glow under a crisp
    // thin line.
    if (sky.edges.length) {
      const threadPath = (width) => {
        const builder = PathBuilder.stroke(width);
        for (const edge of sky.edges) {
          builder.move_to(edge.from.x, edge.from.y);
          builder.line_to(edge.to.x, edge.to.y);
        }
        return builder.build();
      };
      children.push(
        globalThis.window
          .paint_path(threadPath(5), Background.solid(t.accent))
          .absolute()
          .top(0)
          .left(0)
          .size_full()
          .opacity(0.1),
      );
      children.push(
        globalThis.window
          .paint_path(threadPath(1.2), Background.solid(t.accent))
          .absolute()
          .top(0)
          .left(0)
          .size_full()
          .opacity(0.55),
      );
    }

    // The stars themselves.
    for (const entry of sky.stars) {
      children.push(this.star(t, entry, this.selected === entry.text, entry.index === 0));
    }

    return [
      v_flex()
        .id("star-map")
        .relative()
        .w_full()
        .h(sky.height)
        .rounded(10)
        .overflow_hidden()
        .bg(t.background)
        .border_1()
        .border_color(t.border)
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
        row1.push(this.button(t, "star-cancel", "Cancel", (_e, cx) => {
          this.editing = false;
          this.editDraft = null;
          cx.notify();
        }));
      } else {
        row1.push(this.button(t, "star-edit", "Edit", (_e, cx) => this.startEdit(text, cx)));
      }
    }
    row1.push(this.button(t, "star-close", "Close", (_e, cx) => this.closeMenu(cx)));

    const row2 = remote
      ? null
      : this.editing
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
      .gap(5)
      .p(6)
      .mt(4)
      .rounded(8)
      .border_1()
      .border_color(t.accent)
      .bg(t.raised)
      .child(div().text_size(11).text_color(t.muted).child(text))
      .when(this.editing, (el) =>
        el.child(
          h_flex()
            .id("star-edit-field")
            .h(28)
            .px(8)
            .items_center()
            .rounded(6)
            .border_1()
            .border_color(t.input)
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
