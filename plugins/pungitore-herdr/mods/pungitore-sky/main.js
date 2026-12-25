// The star map: a repository's to-dos as a sky.
//
// Every open to-do is a star, the first one is the brightest, and the to-dos
// that need each other form a constellation (ADR-0051). A to-do that is done
// stays in the sky as a faint star, so the whole file is in view.
//
// The sky is drawn in layers: a painted backdrop, a cloud per constellation,
// the threads between stars, the stars themselves, their labels, and the
// controls that move the camera over it all. The camera is the script's own:
// panning and zooming re-place every star, so the map can be flown around,
// and the frame loop runs only while something is moving.
//
// TODO.md is the truth (ADR-0005): the map only reads it, and every action
// on a star goes through the to-do tool.

import { View, div, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import * as fs from "fs/promises";
import {
  spaces, focused, panes, readTextFile, openOverlay, closeOverlay, checking, home, exec, props, settings,
  shared, setShared,
} from "herdr";

// The art is shipped twice, and the map keeps to one copy: an image the loader
// has given up on is not asked for again for a while, and the other copy is a
// path it has not seen.
const ART_DIRS = ["art", "art-b"];
const HUES = ["violet", "teal", "amber", "rose", "azure"];
const HUE_HEX = { violet: "#8f7bff", teal: "#3fd6c6", amber: "#ffb454", rose: "#ff7aa8", azure: "#5aa8ff" };
const TAU = Math.PI * 2;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"];
const SETTLE_STEPS = 260;

// How long the art is left alone after the sky is first drawn. An image is
// loaded by the element that first asks for it, and a re-render before it has
// loaded throws the load away for a while; so the sky is drawn once, unseen,
// and its art is given this long before the map lights up.
const LOAD_MS = 1600;

// How long the map reads before it draws, at least. A mod whose files have
// just changed is loaded again under the window, and art asked for by a view
// that is replaced is lost; waiting a moment lets the files go quiet first.
const READ_MS = 1100;

const INK = {
  text: "#e6ebff",
  soft: "#aab4dc",
  faint: "#6f7aa6",
  panel: "#0d1226e6",
  edge: "#2a3460",
  raise: "#161d3a",
  hover: "#212b52",
  gold: "#ffd27a",
  danger: "#ff8a8a",
};

// ── The to-do file ──────────────────────────────────────────────────────────
const OPEN = /^\s*[-*]\s+\[ \]\s+(.*\S)\s*$/;
const DONE = /^\s*[-*]\s+\[[xX]\]\s+(.*\S)\s*$/;
const LINK = /^\s+→\s+(.*\S)\s*$/;

// The open to-dos in file order, the done ones, and the links between open
// to-dos: an indented arrow line under the to-do it belongs to (ADR-0051).
function parseTodos(text) {
  const open = [];
  const done = [];
  const links = [];
  let current = null;
  for (const line of String(text ?? "").split("\n")) {
    const isOpen = OPEN.exec(line);
    if (isOpen) {
      open.push(isOpen[1]);
      current = isOpen[1];
      continue;
    }
    const isDone = DONE.exec(line);
    if (isDone) {
      done.push(isDone[1]);
      current = null;
      continue;
    }
    const link = LINK.exec(line);
    if (link) {
      if (current) links.push([current, link[1]]);
      continue;
    }
    if (line.trim() !== "") current = null;
  }
  return { open, done, links };
}

// The sky a to-do file describes: a star per to-do, a thread per link, and a
// constellation per connected group of open to-dos.
function skyOf({ open, done, links }) {
  const nodes = [];
  const index = new Map();
  open.forEach((text, i) => {
    index.set(text, nodes.length);
    nodes.push({ id: nodes.length, text, kind: i === 0 ? "next" : "open", group: -1 });
  });
  const edges = [];
  const seen = new Set();
  const joined = (a, b) => (a < b ? `${a}${b}` : `${b}${a}`);
  const neighbours = new Map(nodes.map((n) => [n.id, []]));
  for (const [a, b] of links) {
    if (!index.has(a) || !index.has(b) || a === b) continue;
    const ia = index.get(a), ib = index.get(b);
    if (seen.has(joined(ia, ib))) continue;
    seen.add(joined(ia, ib));
    edges.push([ia, ib]);
    neighbours.get(ia).push(ib);
    neighbours.get(ib).push(ia);
  }
  let groups = 0;
  const visited = new Set();
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const members = [];
    const stack = [n.id];
    visited.add(n.id);
    while (stack.length) {
      const id = stack.pop();
      members.push(id);
      for (const other of neighbours.get(id)) {
        if (!visited.has(other)) {
          visited.add(other);
          stack.push(other);
        }
      }
    }
    if (members.length < 2) continue;
    for (const id of members) nodes[id].group = groups;
    groups += 1;
  }
  for (const text of done) nodes.push({ id: nodes.length, text, kind: "done", group: -1 });
  return { nodes, edges };
}

// ── Deterministic randomness ────────────────────────────────────────────────
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── The demo sky, for judging the look at scale ─────────────────────────────
function demoSky() {
  const clusters = [
    ["A grill session leaves the constellations it produced", "Write the spec of the sky", "Cut the spec into tickets", "Review the change against the spec", "Record the decisions as ADRs", "Teach the vocabulary to the Manager", "Seed the next project from its commits"],
    ["Let agents run while the user sleeps", "Read the tokens left in the plan", "Pick work worth doing unattended", "Wake the session at the window's edge", "Report what it did in the morning", "Stop when the plan is spent"],
    ["Teach the sandboxed sessions", "Say why the sandbox lives in the wrapper", "Show what it does and does not confine", "Start one sandboxed session together", "Write the lesson into the guide"],
    ["Touch support in Herdr", "Tap to focus a pane", "Drag to move the cursor", "Pinch and swipe gestures", "Try it on the touchscreen"],
    ["Lessons to review", "Preview a candidate whole", "Decide promote or dismiss from the panel", "Archive what was ignored"],
  ];
  const singles = [
    "Seed the projects that hold no to-do file", "Teach the user what the Manager is", "Make the main-commit guard hold every time",
    "Capture lessons when a session exits mid-turn", "Quieten the Herdr monitor", "A panel across the projects",
    "Name the space colour in the repository", "Explain the Hard Rules from inside the window", "Decide where the sandbox lives",
    "Keep the learned library small", "A dock that shows the plan's tokens", "Open a repository from GitHub on any machine",
    "Write the README's Herdr bridge section", "A command is written into the terminal, not sent",
  ];
  const done = [
    "Build the Learning Loop", "The links live in the to-do file", "The Manager reads the constellations",
    "A space wears its project's colour", "The help tab became the Pungitore menu", "The guide travels with the mod",
    "Combine the two repositories", "Show the model and effort in the pane header", "Pick a model profile from the panel",
    "Herdr talks to GitHub",
  ];
  const nodes = [];
  const edges = [];
  let first = true;
  clusters.forEach((members, gi) => {
    members.forEach((text, i) => {
      nodes.push({ id: nodes.length, text, kind: first ? "next" : "open", group: gi });
      first = false;
      // A chain with a branch: what a body of linked work looks like.
      if (i > 0) edges.push([nodes.length - 2, nodes.length - 1]);
      if (i === 3) edges.push([nodes.length - 4, nodes.length - 1]);
    });
    if (gi === 0) edges.push([nodes.length - 1, nodes.length - 7]);
  });
  for (const text of singles) nodes.push({ id: nodes.length, text, kind: "open", group: -1 });
  for (const text of done) nodes.push({ id: nodes.length, text, kind: "done", group: -1 });
  return { nodes, edges };
}

// ── The layout: where every star sits ───────────────────────────────────────
// Constellations sit on a ring around the middle and the lone stars spiral
// outward around them; a small force simulation then settles the stars inside
// each constellation. The same to-dos always give the same sky, and a to-do
// keeps its place for as long as it lives: a star that was already in the sky
// is not moved by an edit somewhere else.
//
// The simulation is spread over many frames instead of run in one go: the
// script runs on an interpreter with a time budget per call, and a sky of a
// hundred stars would overrun it. Spreading it also lets the sky be seen
// settling.
function seed(sky, memory, centers) {
  const { nodes } = sky;
  const r = rng(hash(nodes.map((n) => n.text).join("|")));
  const groups = [];
  for (const n of nodes) {
    if (n.group < 0) continue;
    (groups[n.group] ??= []).push(n);
  }
  const clusters = groups.filter(Boolean);
  const count = clusters.length;
  const ring = count <= 1 ? 0 : 190 + count * 62;
  clusters.forEach((members, gi) => {
    const key = members[0].text;
    let c = centers.get(key);
    if (!c) {
      const a = (gi / count) * TAU - Math.PI / 2;
      c = { x: Math.cos(a) * ring, y: Math.sin(a) * ring * 0.82 };
      centers.set(key, c);
    }
    members.forEach((n, i) => {
      const b = (i / members.length) * TAU + r() * 0.6;
      const d = 50 + r() * 40;
      n.x = c.x + Math.cos(b) * d;
      n.y = c.y + Math.sin(b) * d;
    });
  });
  const lone = nodes.filter((n) => n.group < 0);
  const inner = ring + 170;
  const phase = r() * TAU;
  lone.forEach((n, i) => {
    const a = phase + i * 2.399963;
    const d = inner + 44 * Math.sqrt(i) + (r() - 0.5) * 30;
    n.x = Math.cos(a) * d;
    n.y = Math.sin(a) * d * 0.86;
    n.hx = n.x;
    n.hy = n.y;
  });
  for (const n of nodes) {
    const was = memory.get(n.text);
    if (was) {
      n.x = was.x;
      n.y = was.y;
      if (n.group < 0) {
        n.hx = was.hx ?? was.x;
        n.hy = was.hy ?? was.y;
      }
    }
    n.vx = 0;
    n.vy = 0;
  }
  return { ...sky, clusters };
}

// One slice of the simulation: stars push each other apart, links pull their
// ends together, and every star is held gently towards its constellation.
// Answers how far the furthest star moved.
function relax(sky, cool) {
  const { nodes, edges, clusters } = sky;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      // A lone star is held where it was put, so two lone stars never push
      // each other; and a star too far away to feel is left out altogether.
      // The script runs on an interpreter, where every pair costs.
      if (a.group < 0 && b.group < 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 160000) continue;
      const d = Math.sqrt(d2 + 1);
      const f = Math.min(9000 / d2, 6) * cool;
      a.vx -= (dx / d) * f; a.vy -= (dy / d) * f;
      b.vx += (dx / d) * f; b.vy += (dy / d) * f;
    }
  }
  for (const [ia, ib] of edges) {
    const a = nodes[ia], b = nodes[ib];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const f = (d - 120) * 0.05 * cool;
    a.vx += (dx / d) * f; a.vy += (dy / d) * f;
    b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
  }
  let moved = 0;
  for (const n of nodes) {
    if (n.group >= 0) {
      const g = clusters[n.group];
      let cx = 0, cy = 0;
      for (const m of g) { cx += m.x; cy += m.y; }
      cx /= g.length; cy /= g.length;
      n.vx += (cx - n.x) * 0.012 * cool;
      n.vy += (cy - n.y) * 0.012 * cool;
    } else {
      n.vx += (n.hx - n.x) * 0.06;
      n.vy += (n.hy - n.y) * 0.06;
    }
    const step = Math.sqrt(n.vx * n.vx + n.vy * n.vy) * 0.5;
    if (step > moved) moved = step;
    n.x += n.vx * 0.5;
    n.y += n.vy * 0.5;
    n.vx *= 0.6;
    n.vy *= 0.6;
  }
  return moved;
}

// What the sky is made of once it has settled: who links to whom, and the
// constellations with their centres.
function finish(sky) {
  const { nodes, edges, clusters } = sky;
  const degree = new Map();
  for (const n of nodes) n.links = [];
  for (const [a, b] of edges) {
    degree.set(a, (degree.get(a) ?? 0) + 1);
    degree.set(b, (degree.get(b) ?? 0) + 1);
    nodes[a].links.push(b);
    nodes[b].links.push(a);
  }
  for (const n of nodes) n.degree = degree.get(n.id) ?? 0;
  sky.constellations = clusters.map((members, gi) => {
    let cx = 0, cy = 0;
    for (const m of members) { cx += m.x; cy += m.y; }
    cx /= members.length; cy /= members.length;
    let radius = 0;
    for (const m of members) radius = Math.max(radius, Math.hypot(m.x - cx, m.y - cy));
    return { index: gi, name: ROMAN[gi] ?? String(gi + 1), members, x: cx, y: cy, radius, hue: HUES[gi % HUES.length] };
  });
  return sky;
}

// ── Labels ──────────────────────────────────────────────────────────────────
const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

// Where each label goes, in screen space: the first free side of its star, in
// order of importance. A label that finds no room is not drawn.
function placeLabels(list, view, obstacles) {
  const out = [];
  const taken = obstacles;
  for (const it of list) {
    const w = Math.min(it.max, it.node.text.length) * 6.3 + 14, h = 20;
    const r = it.r + 5;
    const tries = [
      [it.x + r, it.y - h / 2],
      [it.x - r - w, it.y - h / 2],
      [it.x - w / 2, it.y - r - h],
      [it.x - w / 2, it.y + r],
    ];
    for (const [x, y] of tries) {
      if (x < 8 || y < 8 || x + w > view.w - 8 || y + h > view.h - 8) continue;
      let free = true;
      for (const t of taken) {
        if (x < t.x + t.w + 5 && x + w + 5 > t.x && y < t.y + t.h + 3 && y + h + 3 > t.y) {
          free = false;
          break;
        }
      }
      if (!free) continue;
      const spot = { x, y, w, h };
      taken.push(spot);
      out.push({ ...it, label: spot });
      break;
    }
  }
  return out;
}

// ── Where the work is ───────────────────────────────────────────────────────
function repoName(folder) {
  const parts = String(folder).split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "~";
}

function parentOf(dir) {
  const trimmed = String(dir).replace(/\/+$/, "");
  const at = trimmed.lastIndexOf("/");
  if (at < 0) return null;
  if (at === 0) return "/";
  return trimmed.slice(0, at);
}

// The space the window is showing, and where its work is: the folder of the
// terminal in the shown space, which is where the work really is.
function current() {
  const all = spaces();
  const focus = focused();
  const space = all.find((s) => s.active) ?? (focus ? all.find((s) => s.id === focus.space) : null) ?? null;
  if (!space) return null;
  const tab = space.tabs?.find((t) => t.active) ?? null;
  const shown = tab ? panes().filter((p) => p.tab === tab.id) : [];
  const pane = shown.find((p) => p.focused) ?? shown.find((p) => p.cwd) ?? null;
  const mine = focus && focus.space === space.id ? focus : null;
  return { space, folder: mine?.cwd || pane?.cwd || space.folder || null };
}

// The repository's TODO.md sits at its root, which is not always the folder
// the terminal is in: the search walks up and takes the first one it finds.
async function findTodos(folder, machine) {
  const here = home();
  let dir = folder;
  for (;;) {
    let text = null;
    try {
      text = await readTextFile(`${dir}/TODO.md`, { on: machine ?? null });
    } catch {
      text = null;
    }
    if (text !== null && text !== undefined) return { folder: dir, text };
    if (!dir || dir === here) break;
    const up = parentOf(dir);
    if (!up || up === dir) break;
    dir = up;
  }
  return { folder, text: null };
}

export default class Sky extends View {
  init(_p, cx) {
    this.sky = null;
    // What the file said the last time it was read. Undefined until the
    // first read, so that a missing file (null) is read as a change.
    this.text = undefined;
    this.target = null;
    this.centers = new Map();
    this.settle = null;
    this.view = { w: 1600, h: 900 };
    this.cam = { x: 0, y: 0, z: 1 };
    this.goal = { x: 0, y: 0, z: 1 };
    this.fitted = false;
    this.touched = false;
    this.pumping = false;
    this.pick = null;
    this.hover = null;
    this.linking = false;
    this.editing = false;
    this.editDraft = null;
    this.notice = null;
    this.drag = null;
    this.moved = false;
    this.starHit = false;
    this.frames = 0;
    this.cost = 0;
    this.tickMs = 0;
    // reading → loading (the sky is drawn, its art is on its way) → shown.
    this.phase = "reading";
    this.born = Date.now();
    this.art = `mods/pungitore-sky/${ART_DIRS[0]}`;
    this.handle = cx.focus_handle();
    if (checking()) return;
    // Which copy of the art this map uses: the one the last map reached the
    // end of its loading with, or the other one when that map was closed
    // before its art had loaded.
    const last = shared("pungitore.sky.art");
    const variant = last && typeof last === "object" && last.shown ? (last.variant === 1 ? 1 : 0) : last && last.variant === 1 ? 0 : 1;
    setShared("pungitore.sky.art", { variant, shown: false });
    this.art = `mods/pungitore-sky/${ART_DIRS[variant]}`;
    if (props()?.demo) {
      this.adopt(demoSky(), cx);
      return;
    }
    this.refresh(cx);
    // The file changes under us; the app's own data arrives by itself.
    cx.timer.every(5000, (cx) => this.refresh(cx));
  }

  // ── The data ──────────────────────────────────────────────────────────────
  async refresh(cx) {
    const here = this.resolve();
    if (!here || !here.folder) {
      this.target = here;
      this.setSky(parseTodos(""), cx);
      return;
    }
    const found = await findTodos(here.folder, here.machine);
    this.target = { ...here, folder: found.folder };
    if (found.text === this.text) return;
    this.text = found.text;
    this.setSky(parseTodos(found.text ?? ""), cx);
  }

  // What the map is looking at: what the panel handed over, else the space
  // the window is showing.
  resolve() {
    const p = props() ?? {};
    if (p.folder) {
      const space = spaces().find((s) => s.id === p.space) ?? null;
      return { space, folder: p.folder, machine: p.machine ?? space?.machine ?? null, name: p.name ?? repoName(p.folder) };
    }
    const here = current();
    if (!here || !here.folder) return null;
    return { space: here.space, folder: here.folder, machine: here.space.machine ?? null, name: repoName(here.folder) };
  }

  // A new sky from the same file, or the first one. The stars that were
  // already in the sky stay where they are.
  adopt(sky, cx) {
    const memory = new Map((this.sky?.nodes ?? []).map((n) => [n.text, n]));
    this.sky = seed(sky, memory, this.centers);
    this.settle = { step: 0, steps: memory.size ? 120 : SETTLE_STEPS };
    if (this.pick !== null && !this.sky.nodes.some((n) => n.text === this.pick && n.kind !== "done")) {
      this.pick = null;
      this.linking = false;
      this.editing = false;
      this.editDraft = null;
    }
    this.hover = null;
    if (!this.fitted) {
      this.fitted = true;
      this.fit(null);
      this.cam = { ...this.goal };
    }
    if (cx) this.wake(cx);
  }

  setSky(todos, cx) {
    this.adopt(skyOf(todos), cx);
  }

  // ── The frame loop ────────────────────────────────────────────────────────
  // It runs only while something is moving — the sky settling or the camera
  // travelling — and it waits for the last frame to finish before it asks for
  // the next one, so a slow frame is never cut short.
  wake(cx) {
    if (this.pumping) return;
    this.pumping = true;
    this.pump(cx);
  }

  pump(cx) {
    cx.timer.after(Math.max(16, Math.round(this.cost * 1.6 + this.tickMs + 2)), (cx) => {
      const began = Date.now();
      let changed = false;

      if (this.settle) {
        const s = this.settle;
        let moved = 1;
        // While the file is being read nothing is drawn, so a tick can spend
        // longer on the layout; once the sky is up, it has to leave room for
        // the frame it asks for.
        const budget = this.phase === "reading" ? 13 : 7;
        while (s.step < s.steps && moved > 0.04 && Date.now() - began < budget) {
          moved = relax(this.sky, 1 - s.step / s.steps);
          s.step += 1;
        }
        if (s.step >= s.steps || moved <= 0.04) {
          finish(this.sky);
          this.settle = null;
          if (!this.touched) this.fit(null);
          if (this.phase === "shown") changed = true;
        } else if (this.phase === "shown") {
          changed = true;
        }
      }

      // The sky is drawn once the file has been read and laid out, and the
      // files of the mod have been quiet for a moment.
      if (this.phase === "reading" && this.sky && !this.settle && Date.now() - this.born >= READ_MS) {
        this.reveal(cx);
      }

      const k = 1 - Math.exp(-(1 / 30) / 0.085);
      const c = this.cam, g = this.goal;
      const dx = g.x - c.x, dy = g.y - c.y, dz = g.z - c.z;
      if (!this.drag && (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4 || Math.abs(dz) > 0.002)) {
        c.x += dx * k; c.y += dy * k; c.z += dz * k;
        changed = true;
      }

      this.tickMs = Date.now() - began;
      // The layout goes on in the background while the file is being read,
      // with nothing to draw; the loop stops only when there is nothing left
      // to do at all.
      const busy = this.settle !== null || (this.phase === "reading" && this.sky !== null);
      if (!changed && !busy) {
        this.pumping = false;
        return;
      }
      if (changed) {
        this.frames += 1;
        cx.notify();
      }
      this.pump(cx);
    });
  }

  // The sky is drawn for the first time, still unseen: its art starts to load
  // with this frame, and nothing is drawn over it until the art has had time.
  // The sky then lights up by itself, with no frame of the script's own.
  reveal(cx) {
    this.phase = "loading";
    this.frames += 1;
    cx.notify();
    cx.timer.after(LOAD_MS, (cx) => {
      this.phase = "shown";
      setShared("pungitore.sky.art", { variant: ART_DIRS.indexOf(this.art.split("/").pop()), shown: true });
      cx.notify();
    });
  }

  // ── The camera ────────────────────────────────────────────────────────────
  // The centre and zoom that show the whole sky.
  fit(cx) {
    const nodes = this.sky?.nodes ?? [];
    if (!nodes.length) {
      this.goal = { x: 0, y: 0, z: 1 };
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of nodes) {
      x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x);
      y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y);
    }
    const pad = 190;
    const z = Math.min(this.view.w / (x1 - x0 + pad * 2), this.view.h / (y1 - y0 + pad * 2), 1.4);
    this.goal = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(z, 0.18) };
    if (cx) {
      this.touched = false;
      this.wake(cx);
    }
  }

  // Zooming keeps the world point under the screen point where it is.
  zoomBy(factor, px, py, cx) {
    const z2 = Math.min(3.2, Math.max(0.16, this.goal.z * factor));
    const wx = (px - this.view.w / 2) / this.goal.z + this.goal.x;
    const wy = (py - this.view.h / 2) / this.goal.z + this.goal.y;
    this.goal = { x: wx - (px - this.view.w / 2) / z2, y: wy - (py - this.view.h / 2) / z2, z: z2 };
    this.touched = true;
    this.wake(cx);
  }

  flyTo(x, y, z, cx) {
    this.goal = { x, y, z: Math.max(z, this.goal.z) };
    this.touched = true;
    this.wake(cx);
  }

  // The star in a direction from the picked one: what the arrow keys move to.
  neighbour(direction) {
    const nodes = this.sky?.nodes ?? [];
    const from = nodes.find((n) => n.text === this.pick);
    if (!from) return nodes.find((n) => n.kind !== "done") ?? null;
    const [ux, uy] = direction;
    let best = null;
    let bestScore = Infinity;
    for (const n of nodes) {
      if (n === from || n.kind === "done") continue;
      const dx = n.x - from.x, dy = n.y - from.y;
      const along = dx * ux + dy * uy;
      if (along <= 1) continue;
      const across = Math.abs(dx * uy - dy * ux);
      const score = along + across * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  // ── Acting on a star ──────────────────────────────────────────────────────
  // A to-do is a message to an agent, so it is not sent on a click: it opens
  // in a dialog, where it can be read, changed, and only then sent.
  send(text) {
    const target = this.target;
    if (!target?.space) return;
    openOverlay({
      mod: "pungitore-confirm",
      kind: "dialog",
      width: 520,
      height: 260,
      props: { space: target.space.id, folder: target.folder, name: repoName(target.folder), text },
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

  // Running a verb of the to-do tool in the repository in front. A space on
  // another machine cannot be written from here.
  async runTodo(verb, args, cx) {
    const target = this.target;
    if (!target || target.machine) return;
    const script = await this.todoScript();
    if (!script) {
      this.notice = "The to-do tool is not installed here.";
      cx.notify();
      return;
    }
    let result;
    try {
      result = await exec("bash", [script, "--project", target.folder, verb, ...args], { timeout: 20000 });
    } catch (e) {
      result = { code: 1, stdout: "", stderr: String(e?.message ?? e) };
    }
    if (result.code !== 0) {
      this.notice = (result.stderr || result.stdout || `todo.sh exited ${result.code}`).trim();
      cx.notify();
      return;
    }
    this.notice = null;
    this.linking = false;
    this.editing = false;
    this.editDraft = null;
    this.text = null;
    await this.refresh(cx);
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
    const old = this.pick;
    if (!old) return;
    if (!next || next === old) {
      this.editing = false;
      this.editDraft = null;
      cx.notify();
      return;
    }
    this.pick = next;
    await this.runTodo("edit", [old, next], cx);
  }

  // A click on a star: in linking mode it links the two stars, or unlinks
  // them when they already are; otherwise it picks the star.
  choose(node, cx) {
    if (this.linking && this.pick !== null && node.text !== this.pick) {
      const from = this.sky.nodes.find((n) => n.text === this.pick);
      const linked = from?.links?.includes(node.id);
      this.runTodo(linked ? "unlink" : "link", [this.pick, node.text], cx);
      return;
    }
    this.linking = false;
    this.notice = null;
    if (this.pick === node.text) {
      this.pick = null;
      this.editing = false;
      this.editDraft = null;
    } else {
      this.pick = node.text;
      this.editing = false;
      this.editDraft = null;
    }
    cx.notify();
  }

  // ── The stage: everything that lives in the sky ───────────────────────────
  stage(cx) {
    const { w, h } = this.view;
    const cam = this.cam, z = cam.z;
    const sx = (x) => (x - cam.x) * z + w / 2;
    const sy = (y) => (y - cam.y) * z + h / 2;
    const zoom = Number(settings()?.zoom ?? 1) || 1;
    const sky = this.sky;
    const nodes = sky?.nodes ?? [];
    const edges = sky?.edges ?? [];
    const constellations = sky?.constellations ?? [];
    const picked = this.pick !== null ? nodes.find((n) => n.text === this.pick) ?? null : null;
    const focus = this.hover !== null ? nodes.find((n) => n.text === this.hover) ?? picked : picked;
    const near = new Set();
    if (focus) {
      near.add(focus.id);
      for (const id of focus.links ?? []) near.add(id);
    }

    // The sky is drawn in two layers. The lower one is the art: the painted
    // backdrop, the clouds and the stars' glow, which the image loader has to
    // fetch. The upper one is drawn by the script alone — threads, cores,
    // rings, names and labels — so the map is whole before the art arrives,
    // and stays whole if it never does.
    //
    // Nothing is drawn while the file is being read, and nothing is asked of
    // the image loader while `herdr-app check` loads the view for a moment:
    // a check cannot cost the real map its art.
    const quiet = this.phase === "reading" || checking();
    const art = !quiet;
    const kids = [];
    const artKids = [];

    // The backdrop drifts a little with the camera, so the sky has depth.
    const bw = w * 1.24, bh = h * 1.24;
    if (art) artKids.push(image(`${this.art}/sky.svg`).absolute().left(-(bw - w) / 2 - cam.x * 0.05 * z).top(-(bh - h) / 2 - cam.y * 0.05 * z).w(bw).h(bh));

    // A cloud behind every constellation.
    for (const c of constellations) {
      const size = (c.radius * 2 + 340) * z;
      const x = sx(c.x) - size / 2, y = sy(c.y) - size / 2;
      if (x > w || y > h || x + size < 0 || y + size < 0) continue;
      if (art) artKids.push(image(`${this.art}/nebula-${c.hue}.svg`).absolute().left(x).top(y).w(size).h(size).opacity(0.72));
    }

    // The threads: one wide faint stroke under one thin bright one.
    if (edges.length) {
      const glow = PathBuilder.stroke(5);
      const line = PathBuilder.stroke(1.2);
      const hot = PathBuilder.stroke(1.9);
      let anyHot = false;
      for (const [ia, ib] of edges) {
        const a = nodes[ia], b = nodes[ib];
        const x0 = sx(a.x), y0 = sy(a.y), x1 = sx(b.x), y1 = sy(b.y);
        if (Math.max(x0, x1) < -80 || Math.min(x0, x1) > w + 80) continue;
        if (Math.max(y0, y1) < -80 || Math.min(y0, y1) > h + 80) continue;
        const qx = (x0 + x1) / 2 - (y1 - y0) * 0.1, qy = (y0 + y1) / 2 + (x1 - x0) * 0.1;
        const isHot = Boolean(focus) && (ia === focus.id || ib === focus.id);
        const target = isHot ? hot : line;
        target.move_to(x0, y0).curve_to(x1, y1, qx, qy);
        if (isHot) anyHot = true;
        else glow.move_to(x0, y0).curve_to(x1, y1, qx, qy);
      }
      kids.push(globalThis.window.paint_path(glow.build(), "#6f9dff1c").absolute().top(0).left(0).size_full());
      kids.push(globalThis.window.paint_path(line.build(), "#a9c2ff99").absolute().top(0).left(0).size_full());
      if (anyHot) kids.push(globalThis.window.paint_path(hot.build(), "#e8f0ff").absolute().top(0).left(0).size_full());
    }

    // The stars.
    const visible = [];
    for (const n of nodes) {
      const x = sx(n.x), y = sy(n.y);
      if (x < -60 || y < -60 || x > w + 60 || y > h + 60) continue;
      visible.push({ node: n, x, y });
    }
    // With a great many stars in view, only the ones that matter are drawn in
    // full; the rest are small points, so a big repository stays quick to
    // move around. Zooming in brings the full stars back.
    const crowded = visible.length > 90 && z < 0.9;
    const major = (n) => !crowded || n.kind === "next" || (n.degree ?? 0) > 0 || n.text === this.pick || n.text === this.hover;
    for (const { node: n, x, y } of visible) {
      const isFocus = Boolean(focus) && n.id === focus.id;
      const dim = Boolean(focus) && !near.has(n.id);
      if (!major(n)) {
        const core = n.kind === "done" ? 1.5 : 2.5;
        kids.push(
          div()
            .id(`star-${n.id}`)
            .absolute()
            .left(x - 9)
            .top(y - 9)
            .size(18)
            .cursor_pointer()
            .opacity(dim ? 0.3 : 0.9)
            .on_hover((hovered, cx) => {
              if (this.phase !== "shown") return;
              if (hovered) this.hover = n.text;
              else if (this.hover === n.text) this.hover = null;
              cx.notify();
            })
            .on_mouse_up("left", (_e, cx) => {
              this.starHit = true;
              if (this.moved) return;
              this.choose(n, cx);
            })
            .child(div().absolute().left(9 - core).top(9 - core).size(core * 2).rounded_full().bg(n.kind === "done" ? "#9fd8c8" : "#dbe8ff")),
        );
        continue;
      }
      const scale = 0.55 + 0.45 * Math.min(z, 1.6);
      const size = (n.kind === "next" ? 84 : n.kind === "done" ? 38 : 58) * (1 + 0.1 * Math.min(n.degree ?? 0, 4)) * scale;
      const sprite = n.kind === "next" ? "star-next" : n.kind === "done" ? "star-done" : "star-open";
      const core = n.kind === "next" ? 5 : n.kind === "done" ? 1.5 : 3;
      const el = div()
        .id(`star-${n.id}`)
        .absolute()
        .left(x - size / 2)
        .top(y - size / 2)
        .w(size)
        .h(size)
        .cursor_pointer()
        .on_hover((hovered, cx) => {
          if (this.phase !== "shown") return;
          if (hovered) this.hover = n.text;
          else if (this.hover === n.text) this.hover = null;
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => {
          this.starHit = true;
          if (this.moved) return;
          this.choose(n, cx);
        })
        // A core of its own, so the star is never invisible, whatever the
        // image loader does.
        .child(div().absolute().left(size / 2 - core).top(size / 2 - core).size(core * 2).rounded_full().bg(n.kind === "next" ? "#ffe2a0" : n.kind === "done" ? "#9fd8c8" : "#dbe8ff"));
      if (art) artKids.push(image(`${this.art}/${sprite}.svg`).absolute().left(x - size / 2).top(y - size / 2).w(size).h(size).opacity(dim ? 0.28 : 1));
      kids.push(n.kind === "open" && !isFocus
        ? el.loop("opacity", { from: dim ? 0.2 : 0.74, to: dim ? 0.28 : 1, period: 2400 + ((n.id * 397) % 1900), easing: "ease-in-out" })
        : el);

      if (picked && n.id === picked.id) {
        const r = size * 0.36 + 6;
        kids.push(
          div()
            .absolute()
            .left(x - r)
            .top(y - r)
            .size(r * 2)
            .rounded_full()
            .border_1()
            .border_color("#ffffffcc")
            .loop("opacity", { from: 0.45, to: 1, period: 1500, easing: "ease-in-out" }),
        );
      }
    }

    // The names of the constellations, above each one.
    for (const c of constellations) {
      const y = Math.max(64, sy(c.y - c.radius) - 34);
      if (y > h - 40) continue;
      kids.push(
        h_flex()
          .absolute()
          .left(sx(c.x) - 60)
          .w(120)
          .top(y)
          .justify_center()
          .gap(6)
          .items_center()
          .child(div().text_size(10.5).font_semibold().text_color("#c9d4ffb0").child(c.name))
          .child(div().w(18).h(1).bg("#8fa6e860"))
          .child(div().text_size(10.5).text_color("#8fa6e8a0").child(`${c.members.length}`)),
      );
    }

    // The labels: what each star is, where there is room for it.
    const max = z < 0.6 ? 20 : z < 1 ? 28 : 44;
    const ranked = [];
    for (const v of visible) {
      const n = v.node;
      const rank = n.text === this.pick ? 0 : n.text === this.hover ? 1 : near.has(n.id) ? 2 : n.kind === "next" ? 3 : n.kind === "done" ? (z > 1.1 ? 6 : 99) : 5;
      if (rank > 90) continue;
      ranked.push({ ...v, max, r: n.kind === "next" ? 20 : n.kind === "done" ? 8 : 13, rank: rank + n.id / 1000 });
    }
    ranked.sort((a, b) => a.rank - b.rank);
    // A label keeps clear of the other stars and of the labels placed before it.
    const stars = visible.map((v) => ({ x: v.x - 9, y: v.y - 9, w: 18, h: 18 }));
    const placed = placeLabels(ranked, { w, h }, stars).slice(0, 70);
    for (const p of placed) {
      const strong = p.node.kind === "next" || near.has(p.node.id);
      kids.push(
        div()
          .absolute()
          .left(p.label.x)
          .top(p.label.y)
          .w(p.label.w)
          .h(p.label.h)
          .px(6)
          .rounded(5)
          .bg(strong ? "#0a0e20d9" : "#0a0e2099")
          // The text sits in a row of the pill's height, which centres it. (A
          // line height here would throw the text out of the pill: Herdr
          // lays a line-height text out below an absolutely placed parent.)
          .child(
            h_flex()
              .h_full()
              .items_center()
              .child(
                div()
                  .truncate()
                  .text_size(11)
                  .font_medium()
                  .text_color(p.node.kind === "next" ? INK.gold : strong ? INK.text : INK.soft)
                  .child(short(p.node.text, p.max)),
              ),
          ),
      );
    }

    if (sky && !nodes.length) {
      kids.push(div().absolute().left(0).top(0).w_full().h_full().flex().items_center().justify_center().text_size(12).text_color(INK.soft).child(this.text === null ? "no TODO.md here" : "nothing to do"));
    }

    return div()
      .id("sky-stage")
      .relative()
      .flex_1()
      .min_h(0)
      .overflow_hidden()
      .bg("#04050d")
      .on_size_change((size, cx) => {
        const next = { w: Math.round(size.width / zoom), h: Math.round(size.height / zoom) };
        if (next.w === this.view.w && next.h === this.view.h) return;
        this.view = next;
        // The whole sky is kept in view until the person moves the camera.
        if (this.sky && !this.touched) {
          this.fit(null);
          if (!this.fitted || this.settle) this.cam = { ...this.goal };
          this.fitted = true;
        }
        // A re-render while the art is still loading would throw the load
        // away: the size is taken, and drawn with the next render.
        if (this.phase === "shown") cx.notify();
      })
      .on_mouse_down("left", (e, cx) => {
        this.drag = { x: e.position.x / zoom, y: e.position.y / zoom, cam: { ...this.goal } };
        this.moved = false;
        this.starHit = false;
        cx.stop_propagation();
      })
      .on_window_mouse_move((e, cx) => {
        if (!this.drag) return;
        const dx = e.position.x / zoom - this.drag.x, dy = e.position.y / zoom - this.drag.y;
        if (!this.moved && Math.hypot(dx, dy) < 5) return;
        this.moved = true;
        this.goal = { x: this.drag.cam.x - dx / this.cam.z, y: this.drag.cam.y - dy / this.cam.z, z: this.drag.cam.z };
        this.cam = { ...this.goal };
        this.touched = true;
        this.wake(cx);
      })
      .on_mouse_up("left", (_e, cx) => {
        const wasDrag = this.moved;
        this.drag = null;
        this.moved = false;
        // A click on the sky itself, not on a star, puts the pick down.
        if (!wasDrag && !this.starHit && this.pick !== null) {
          this.pick = null;
          this.linking = false;
          this.editing = false;
          this.editDraft = null;
        }
        this.starHit = false;
        cx.notify();
      })
      .on_scroll_wheel((e, cx) => {
        const px = e.local_position?.x ?? w / 2, py = e.local_position?.y ?? h / 2;
        if (e.modifiers?.control || e.delta_lines) {
          const step = e.delta_lines ? -e.delta_lines.y * 0.12 : -e.delta.y * 0.004;
          this.zoomBy(Math.exp(step), px, py, cx);
        } else {
          this.goal = { ...this.goal, x: this.goal.x + e.delta.x / this.cam.z, y: this.goal.y + e.delta.y / this.cam.z };
          this.touched = true;
          this.wake(cx);
        }
        cx.stop_propagation();
      })
      .on_pinch((e, cx) => {
        this.zoomBy(1 + e.delta, e.local_position?.x ?? w / 2, e.local_position?.y ?? h / 2, cx);
      })
      .child(
        div()
          .id("sky-art")
          .absolute()
          .top(0)
          .left(0)
          .size_full()
          .opacity(this.phase === "shown" ? 1 : 0.02)
          .transition("opacity", { duration: 800, easing: "ease-in-out" })
          .children(quiet ? [] : artKids),
      )
      .child(div().id("sky-drawn").absolute().top(0).left(0).size_full().children(quiet ? [] : kids));
  }

  // ── The controls over the sky ─────────────────────────────────────────────
  button(id, label, action, options = {}) {
    return h_flex()
      .id(id)
      .h(30)
      .min_w(30)
      .px(options.square ? 0 : 11)
      .justify_center()
      .items_center()
      .rounded(8)
      .border_1()
      .border_color(options.on ? "#8fb0ff" : options.danger ? "#6a3040" : INK.edge)
      .bg(options.on ? "#24305e" : options.solid ? "#dfe6ff" : options.danger ? "#2a1620" : INK.raise)
      .text_size(12)
      .font_medium()
      .text_color(options.on ? "#ffffff" : options.solid ? "#0b1024" : options.danger ? INK.danger : INK.text)
      .cursor_pointer()
      .hover((s) => s.bg(options.solid ? "#ffffff" : options.danger ? "#3a1c2a" : INK.hover))
      .on_click(action)
      .child(label);
  }

  // The card of the picked star: what it is, and what can be done with it.
  card(cx) {
    const node = this.pick !== null ? this.sky?.nodes.find((n) => n.text === this.pick) ?? null : null;
    if (!node) return null;
    const remote = Boolean(this.target?.machine);
    const text = node.text;
    const linked = (node.links ?? []).map((id) => this.sky.nodes[id]).filter(Boolean);

    const rows = [];
    if (this.editing) {
      rows.push(
        h_flex()
          .id("sky-edit")
          .h(32)
          .px(8)
          .items_center()
          .rounded(8)
          .border_1()
          .border_color("#8fb0ff")
          .bg("#070a18")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(this.editDraft).flex_1().h_full().text_size(12).text_color(INK.text)),
      );
      rows.push(
        h_flex()
          .gap(6)
          .child(this.button("sky-save", "Save", (_e, cx) => this.saveEdit(cx), { solid: true }))
          .child(this.button("sky-cancel", "Cancel", (_e, cx) => {
            this.editing = false;
            this.editDraft = null;
            cx.notify();
          })),
      );
    } else {
      rows.push(
        h_flex()
          .gap(6)
          .child(this.button("sky-send", "Send to chat", () => this.send(text), { solid: true }))
          .child(remote ? null : this.button("sky-edit", "Edit", (_e, cx) => this.startEdit(text, cx))),
      );
      if (!remote && node.kind !== "done") {
        rows.push(
          h_flex()
            .gap(6)
            .child(this.button("sky-top", "Top", (_e, cx) => this.runTodo("top", [text], cx)))
            .child(this.button("sky-bottom", "Bottom", (_e, cx) => this.runTodo("bottom", [text], cx)))
            .child(this.button("sky-done", "Done", (_e, cx) => this.runTodo("done", [text], cx)))
            .child(this.button("sky-drop", "Drop", (_e, cx) => this.runTodo("remove", [text], cx), { danger: true })),
        );
        rows.push(
          h_flex()
            .gap(6)
            .items_center()
            .child(this.button("sky-link", this.linking ? "Cancel" : linked.length ? "Link or unlink…" : "Link…", (_e, cx) => {
              this.linking = !this.linking;
              cx.notify();
            }, { on: this.linking })),
        );
      } else if (!remote) {
        rows.push(
          h_flex()
            .gap(6)
            .child(this.button("sky-drop", "Drop", (_e, cx) => this.runTodo("remove", [text], cx), { danger: true })),
        );
      }
    }

    return v_flex()
      .id("sky-card")
      .absolute()
      .right(16)
      .top(58)
      .w(310)
      .gap(10)
      .p(14)
      .rounded(12)
      .border_1()
      .border_color(this.linking ? "#8fb0ff" : INK.edge)
      .bg(INK.panel)
      .child(div().text_size(10.5).font_semibold().text_color(node.kind === "next" ? INK.gold : node.kind === "done" ? "#8fd8c4" : "#8fb0ff").child(node.kind === "next" ? "NEXT" : node.kind === "done" ? "DONE" : "OPEN"))
      .child(div().text_size(13).text_color(INK.text).child(text))
      .when(this.linking, (el) => el.child(div().text_size(11.5).text_color("#b9c6ff").child("Pick another star to link the two. Pick a star it is linked to, to unlink them.")))
      .when(!this.linking && linked.length > 0, (el) =>
        el.child(
          v_flex()
            .gap(3)
            .child(div().text_size(10.5).text_color(INK.faint).child("LINKED WITH"))
            .children(linked.slice(0, 4).map((n) => div().text_size(11.5).truncate().text_color(INK.soft).child(`· ${n.text}`))),
        ),
      )
      .when(remote, (el) => el.child(div().text_size(11).text_color(INK.soft).child(`This space lives on ${this.target.machine}: send it to the chat to change it.`)))
      .children(rows.filter(Boolean))
      .when(Boolean(this.notice), (el) => el.child(div().text_size(11).text_color(INK.danger).child(this.notice)));
  }

  hud(cx) {
    const nodes = this.sky?.nodes ?? [];
    const constellations = this.sky?.constellations ?? [];
    const open = nodes.filter((n) => n.kind !== "done").length;
    const done = nodes.length - open;

    const title = v_flex()
      .absolute()
      .left(20)
      .top(16)
      .gap(2)
      .child(div().text_size(17).font_semibold().text_color(INK.text).child(this.target?.name ?? "Star map"))
      .child(
        div()
          .text_size(11.5)
          .text_color(INK.soft)
          .child(`${open} open · ${constellations.length} ${constellations.length === 1 ? "constellation" : "constellations"} · ${done} done`),
      );

    const close = h_flex()
      .id("sky-close")
      .absolute()
      .right(16)
      .top(14)
      .h(30)
      .px(10)
      .gap(6)
      .items_center()
      .rounded(8)
      .border_1()
      .border_color(INK.edge)
      .bg(INK.panel)
      .text_size(11.5)
      .text_color(INK.soft)
      .cursor_pointer()
      .hover((s) => s.bg(INK.hover).text_color(INK.text))
      .on_click(() => closeOverlay(props()?.overlay))
      .child("Esc")
      .child(div().text_size(13).child("✕"));

    const bar = h_flex()
      .id("sky-bar")
      .absolute()
      .bottom(18)
      .left(0)
      .w_full()
      .justify_center()
      .child(
        h_flex()
          .gap(6)
          .p(6)
          .rounded(12)
          .border_1()
          .border_color(INK.edge)
          .bg(INK.panel)
          .items_center()
          .child(this.button("sky-out", "−", (_e, cx) => this.zoomBy(1 / 1.3, this.view.w / 2, this.view.h / 2, cx), { square: true }))
          .child(div().w(46).text_center().text_size(11.5).text_color(INK.soft).child(`${Math.round(this.goal.z * 100)}%`))
          .child(this.button("sky-in", "+", (_e, cx) => this.zoomBy(1.3, this.view.w / 2, this.view.h / 2, cx), { square: true }))
          .child(div().w(1).h(18).bg(INK.edge))
          .child(this.button("sky-fit", "Fit", (_e, cx) => this.fit(cx)))
          .when(constellations.length > 0, (el) => el.child(div().w(1).h(18).bg(INK.edge)))
          .children(
            constellations.map((c) =>
              this.button(`sky-c-${c.index}`, c.name, (_e, cx) => this.flyTo(c.x, c.y, 1.35, cx)),
            ),
          ),
      );

    return [title, close, bar, this.card(cx)].filter(Boolean);
  }

  render(cx) {
    const started = Date.now();
    const root = v_flex()
      .id("sky-root")
      .size_full()
      .bg("#04050d")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
        if (e.key === "escape") {
          if (this.linking) this.linking = false;
          else if (this.pick !== null) {
            this.pick = null;
            this.editing = false;
            this.editDraft = null;
          } else closeOverlay(props()?.overlay);
          cx.notify();
          cx.stop_propagation();
        } else if (e.key === "+" || e.key === "=") this.zoomBy(1.3, this.view.w / 2, this.view.h / 2, cx);
        else if (e.key === "-") this.zoomBy(1 / 1.3, this.view.w / 2, this.view.h / 2, cx);
        else if (e.key === "f" || e.key === "0") this.fit(cx);
        else if (arrows[e.key]) {
          const next = this.neighbour(arrows[e.key]);
          if (next) {
            this.pick = next.text;
            this.linking = false;
            this.editing = false;
            this.editDraft = null;
            this.flyTo(next.x, next.y, this.goal.z, cx);
          }
          cx.stop_propagation();
        }
      })
      .child(this.stage(cx))
      .children(this.hud(cx))
      .when(this.phase !== "shown", (el) =>
        el.child(
          div()
            .absolute()
            .left(0)
            .top(0)
            .w_full()
            .h_full()
            .flex()
            .items_center()
            .justify_center()
            .text_size(12)
            .text_color(INK.soft)
            .child(this.phase === "reading" ? "reading…" : "lighting the stars…"),
        ),
      );
    this.cost = Date.now() - started;
    return root;
  }
}
