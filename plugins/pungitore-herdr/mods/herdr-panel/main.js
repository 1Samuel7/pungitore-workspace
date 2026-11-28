// The panels the sidebar bar opens: the theme list, what the plan has left,
// and the candidate lessons the Learning Loop is waiting for. It opens as a
// popup with props { panel: "theme" | "usage" | "lessons" }.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import * as fs from "fs/promises";
import { theme, themes, run, shared, setShared, props, closeOverlay, exec, checking, home } from "herdr";

const PICKS = [
  { name: "atom-one-dark", label: "Default", dot: "#61afef" },
  { name: "tron-blue", label: "Tron blue", dot: "#4dd2ff" },
  { name: "tron-orange", label: "Tron orange", dot: "#ff9f1c" },
];

// The theme in use is the one whose colours are the ones in front of us.
function inUse(t, all) {
  const keys = ["background", "foreground", "muted", "accent", "selection", "border", "canvas", "surface", "raised", "input"];
  let best = null;
  let score = 0;
  for (const th of all) {
    const c = th.colors ?? {};
    let hit = 0;
    let seen = 0;
    for (const k of keys) {
      if (!c[k] || !t[k]) continue;
      seen++;
      if (c[k] === t[k]) hit++;
    }
    const s = seen ? hit / seen : 0;
    if (s > score) {
      score = s;
      best = th.name;
    }
  }
  return score >= 0.95 ? best : null;
}

// The bar's colour: green while there is room to spare, red when the plan is
// nearly used up.
const GREEN = "#3fae6a";
const AMBER = "#d7b23a";
const RED = "#e2564a";

// The days of the week, for saying when a window ends.
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// The windows we have seen, newest first. A window's beginning is when the
// credits came back, so this is how they come back, over the days.
const RESETS = "herdr.usageResets";

function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh) => Math.round(((pa >> sh) & 255) + (((pb >> sh) & 255) - ((pa >> sh) & 255)) * k);
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

// How much of the plan is used, in percent. The plan says what is left.
function usedOf(left) {
  if (left == null) return null;
  return Math.max(0, Math.min(100, 100 - left));
}

// The colour the bar has at that point of its way from green to red. The
// three are the bar's own, not the theme's: the bar always says green, amber,
// red, whatever the window wears.
function ramp(t, k) {
  return k <= 0.5 ? mix(GREEN, AMBER, k / 0.5) : mix(AMBER, RED, (k - 0.5) / 0.5);
}

// What the plan says is left of it. The key stays in mmx's own config.
async function plan() {
  const r = await exec("mmx", ["quota", "show", "--output", "json"], { timeout: 20000 });
  if (r.code !== 0) throw new Error((r.stderr || "").trim() || `mmx exited ${r.code}`);
  const q = JSON.parse(r.stdout);
  const all = q.model_remains ?? [];
  const m = all.find((x) => /m3|flash|general/i.test(x.model_name ?? "")) ?? all[0];
  if (!m) throw new Error("the plan said nothing about the model");
  return m;
}

// How long is left, in words.
function span(ms) {
  if (!ms) return "";
  const s = Math.max(0, Math.round((ms - Date.now()) / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  return h ? `${h}h ${m}m` : `${m}m`;
}

// A time, the way a person would say it: "14:20" today, "Tue 00:12" when it
// falls on another day.
function clock(ms) {
  if (!ms) return "—";
  const d = new Date(ms);
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const now = new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (days === 0) return hm;
  if (Math.abs(days) === 1) return `${DAYS[d.getDay()]} ${hm}`;
  return `${DAYS[d.getDay()]} ${d.getDate()} ${hm}`;
}

// Keep the windows we have seen: the first time we meet one, it goes in.
function remember(start, end) {
  if (!end) return;
  const seen = shared(RESETS);
  const list = Array.isArray(seen) ? seen : [];
  if (list.some((r) => r.end === end)) return;
  setShared(RESETS, [{ start: start ?? null, end, at: Date.now() }, ...list].slice(0, 24));
}

// The windows we have seen, newest first.
function windows() {
  const list = shared(RESETS);
  return Array.isArray(list) ? list : [];
}

// The candidate lessons waiting for a decision: the staging files the
// Learning Loop writes, read as they are. The count is a fact the Learning
// Loop publishes (ADR-0013); this reads the candidates themselves.
async function readCandidates() {
  const root = `${home()}/.claude/plugins/data`;
  const out = [];
  let plugins = [];
  try {
    plugins = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const plugin of plugins) {
    if (!plugin.isDirectory()) continue;
    const dir = `${root}/${plugin.name}/staging`;
    let files = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const file of files) {
      if (!file.endsWith(".md")) continue;
      let text = "";
      try {
        text = await fs.readFile(`${dir}/${file}`, "utf8");
      } catch {
        continue;
      }
      const cwd = /^- cwd: (.*)$/m.exec(text)?.[1] ?? "";
      // The file is named after the session it belongs to, and two sessions
      // both have a C1. The id the Learning Loop's script knows is therefore
      // the two of them together.
      const session = file.replace(/\.md$/, "");
      const heading = /^### (C\d+) — (\S+) — ([a-z]+)(?::[^\n]*)?$/gm;
      let match;
      while ((match = heading.exec(text))) {
        // Only the ones that are still waiting: the others were promoted or
        // dismissed already.
        if (match[3] !== "pending") continue;
        const rest = text.slice(match.index + match[0].length);
        const next = rest.search(/^### /m);
        out.push({
          id: match[1],
          key: `${session}#${match[1]}`,
          // The same key, with a character the element id may not hold.
          dom: `${session}-${match[1]}`,
          at: match[2],
          cwd,
          text: (next < 0 ? rest : rest.slice(0, next)).trim(),
        });
      }
    }
  }
  return out;
}

// The Learning Loop's own script, newest version installed. The command that
// lists the candidates is that script, run with "list".
async function stagingScript() {
  const root = `${home()}/.claude/plugins/cache/pungitore-workspace/pungitore-learning`;
  try {
    const versions = (await fs.readdir(root)).sort().reverse();
    for (const version of versions) {
      const path = `${root}/${version}/scripts/staging.js`;
      // `fs.exists`, not `fs.access`: Herdr's `fs` has no `access`, and
      // calling it throws, which would be read as "not installed".
      if (await fs.exists(path)) return path;
    }
  } catch {
    // The Learning Loop is not installed here.
  }
  return null;
}

// The words a lesson is filed under: lowercase, dashed, and no longer than
// sixty characters. The letters a keyboard has are the ones a file may hold,
// so the accents are folded away first.
function ascii(text) {
  return String(text ?? "")
    .replace(/[áàäâãå]/g, "a")
    .replace(/[éèëê]/g, "e")
    .replace(/[íìïî]/g, "i")
    .replace(/[óòöôõ]/g, "o")
    .replace(/[úùüû]/g, "u")
    .replace(/ñ/g, "n")
    .replace(/ç/g, "c");
}

// The name of a lesson: what it is called, in one dashed word. The cut is on
// a word — a name cut in half is not a name.
function slugOf(text) {
  const base = ascii(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "");
  if (base.length <= 60) return base;
  const cut = base.slice(0, 60).replace(/-+$/, "");
  const at = cut.lastIndexOf("-");
  return at > 0 ? cut.slice(0, at) : cut;
}

// The first sentence of a statement: what it is about.
function firstSentence(text) {
  const all = String(text ?? "").replace(/\s+/g, " ").trim();
  const at = all.search(/[.!?](\s|$)/);
  return at > 0 ? all.slice(0, at + 1).trim() : all;
}

// A line short enough to be a description: the Learning Loop's script refuses
// a description of more than sixty characters, and the cut is on a word.
function clip(text, max) {
  const s = String(text ?? "");
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > (max - 1) * 0.5 ? cut.slice(0, at) : cut).replace(/[\s,;:]+$/, "")}…`;
}

// The heading of a lesson: the name it is filed under, said the way a person
// says it.
function titleOf(name) {
  const words = String(name ?? "").split("-").filter(Boolean);
  if (!words.length) return "The lesson";
  return `${words[0].charAt(0).toUpperCase()}${words[0].slice(1)}${words.length > 1 ? ` ${words.slice(1).join(" ")}` : ""}`;
}

// The lesson as it is written down: a heading, and the statement in the
// person's own words.
function bodyOf(name, text) {
  return `# ${titleOf(name)}\n\n${String(text ?? "").trim()}\n`;
}

export default class Panel extends View {
  init(_props, cx) {
    this.usage = shared("herdr.usage") ?? null;
    this.candidates = null;
    // The candidate being read, by the id the Learning Loop's script knows.
    this.open = null;
    // The fields the decision is taken with.
    this.name = null;
    this.when = null;
    this.reason = null;
    this.as = "skill";
    this.scope = "global";
    this.working = false;
    this.said = null;
    this.failed = false;
    this.handle = null;
    if (checking()) return;
    if (props()?.panel === "usage") cx.spawn(async (cx) => this.refresh(cx));
    if (props()?.panel === "lessons") {
      // The lessons face has fields to type in, so it takes the keyboard.
      this.handle = cx.focus_handle();
      cx.spawn(async (cx) => this.readLessons(cx));
    }
  }

  // The candidates, read from the staging files.
  async readLessons(cx) {
    this.candidates = await readCandidates();
    cx.notify();
  }

  // The candidate on screen, the one the decision is about.
  current() {
    return (this.candidates ?? []).find((c) => c.key === this.open) ?? null;
  }

  // Open a candidate: the whole of it, and the fields the decision needs.
  expand(c, cx) {
    const first = firstSentence(c.text);
    this.open = c.key;
    this.as = "skill";
    this.scope = "global";
    this.name = InputState.new({ value: slugOf(first), placeholder: "always-run-the-typecheck" });
    this.when = InputState.new({ value: clip(first, 60), placeholder: "Read before reporting work is done" });
    this.reason = InputState.new({ value: "not a durable lesson", placeholder: "Why it is not a lesson" });
    this.said = null;
    this.failed = false;
    cx.notify();
    // The keyboard goes to the name, so the first thing the person can do is
    // change it. It is not on the box the moment the card opens, so it is
    // asked for again.
    cx.timer.after(0, (cx) => this.name?.focus());
    cx.timer.after(600, (cx) => this.name?.focus());
  }

  collapse(cx) {
    this.open = null;
    this.name = null;
    this.when = null;
    this.reason = null;
    cx.notify();
  }

  // The Learning Loop's own script, run with the command that decides.
  async decide(command, args, cx) {
    this.working = true;
    cx.notify();
    const path = await stagingScript();
    let r;
    if (!path) {
      r = { code: 1, stdout: "", stderr: "The Learning Loop is not installed on this machine." };
    } else {
      try {
        r = await exec("node", [path, command, ...args], { timeout: 20000 });
      } catch (e) {
        r = { code: 1, stdout: "", stderr: String(e?.message ?? e) };
      }
    }
    this.working = false;
    this.failed = r.code !== 0;
    this.said = r.code === 0
      ? String(r.stdout ?? "").trim() || "Done."
      : String(r.stderr ?? "").trim() || `The command failed (${r.code}).`;
    if (r.code === 0) this.collapse(cx);
    cx.notify();
    // The candidate is decided: the list is read again so the count is true.
    await this.readLessons(cx);
  }

  // Promote: the statement becomes a lesson, filed under the name the person
  // gave it.
  promote(cx) {
    const c = this.current();
    if (!c || this.working) return;
    const name = slugOf(this.name?.value() ?? "");
    if (!name) {
      this.said = "A lesson needs a name.";
      this.failed = true;
      cx.notify();
      return;
    }
    const when = clip((this.when?.value() ?? "").trim(), 60);
    if (this.as === "skill" && !when) {
      this.said = "A skill needs to say when to read it.";
      this.failed = true;
      cx.notify();
      return;
    }
    if (this.scope === "project" && !c.cwd) {
      this.said = "This candidate has no folder, so it cannot be written to a project.";
      this.failed = true;
      cx.notify();
      return;
    }
    const args = ["--id", c.key, "--scope", this.scope, "--slug", name, "--as", this.as];
    if (this.as === "skill") args.push("--description", when);
    if (this.scope === "project") args.push("--project", c.cwd);
    args.push("--body", bodyOf(name, c.text));
    this.decide("promote", args, cx);
  }

  // Dismiss: it was not a lesson. The reason goes with it.
  dismiss(cx) {
    const c = this.current();
    if (!c || this.working) return;
    const args = ["--id", c.key];
    const reason = (this.reason?.value() ?? "").trim();
    if (reason) args.push("--reason", reason);
    this.decide("dismiss", args, cx);
  }

  async refresh(cx) {
    let next;
    try {
      const m = await plan();
      const interval = { pct: m.current_interval_remaining_percent ?? null, start: m.start_time ?? null, end: m.end_time ?? null };
      // The window's edges are when the credits came back and go out again.
      remember(interval.start, interval.end);
      next = {
        at: Date.now(),
        ok: true,
        model: m.model_name ?? null,
        interval,
        // 3: no weekly limit on this plan.
        weekly: m.current_weekly_status === 3 ? null : { pct: m.current_weekly_remaining_percent ?? null, start: m.weekly_start_time ?? null, end: m.weekly_end_time ?? null },
      };
    } catch (e) {
      next = { at: Date.now(), ok: false, error: String(e?.message ?? e) };
    }
    setShared("herdr.usage", next);
    this.usage = next;
    cx.notify();
  }

  pick(p, named, t) {
    const on = named === p.name;
    return h_flex()
      .id(`theme-${p.name}`)
      .h(26)
      .px(8)
      .gap(7)
      .rounded(6)
      .items_center()
      .cursor_pointer()
      .when(on, (el) => el.bg(t.selected))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => {
        run("app.theme", { name: p.name });
        setShared("herdr.theme", p.name);
        closeOverlay(props()?.overlay);
        cx.notify();
      })
      .child(div().size(10).flex_none().rounded_full().bg(p.dot))
      .child(div().flex_1().text_size(11.5).text_color(on ? t.foreground : t.muted).child(p.label))
      .when(on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(12).flex_none().text_color(t.accent)));
  }

  // One bar of the plan: how much of it is used, when the window it sits in
  // ends, and when that window began. A window that has ended gives the
  // whole quota back, and the next one starts with the next use.
  meter(label, win, word, t) {
    const end = win?.end ?? null;
    const start = win?.start ?? null;
    const over = end != null && end <= Date.now();
    const used = over ? 0 : usedOf(win?.pct);
    if (used == null) {
      return h_flex()
        .items_center()
        .gap(6)
        .child(div().flex_1().min_w(0).text_size(10.5).text_color(t.dim).child(label))
        .child(div().flex_none().text_size(10.5).text_color(t.dim).child("—"));
    }
    // The bar is a gradient from green to red: the more of the plan is used,
    // the further along the red it shows.
    const pieces = [];
    const steps = 120;
    for (let i = 0; i < steps; i++) {
      const k = (i + 0.5) / steps;
      pieces.push(div().flex_1().h_full().bg(k <= used / 100 ? ramp(t, k) : t.raised));
    }
    return v_flex()
      .id(`meter-${label}`)
      .gap(3)
      .child(
        h_flex()
          .items_center()
          .gap(6)
          .child(div().flex_1().min_w(0).text_size(10.5).text_color(t.dim).child(label))
          .child(div().flex_none().text_size(10.5).text_color(t.foreground).child(`${used}% used`)),
      )
      .child(h_flex().w_full().h(6).rounded(3).bg(t.raised).overflow_hidden().children(pieces))
      .when(end, (el) => el.child(div().text_size(10).text_color(t.dim).child(over ? `quota back at ${clock(end)} · waits for your next use` : `resets ${clock(end)} · ${span(end)} left`)))
      .when(start, (el) => el.child(div().text_size(10).text_color(t.dim).child(`${word} ${clock(start)} → ${clock(end)}`)));
  }

  themePanel(t) {
    const named = inUse(t, themes()) ?? shared("herdr.theme") ?? null;
    return v_flex()
      .id("herdr-theme-panel")
      .w_full()
      .p(6)
      .gap(3)
      .bg(t.popover)
      .child(div().px(8).pt(3).pb(5).text_size(11).text_color(t.dim).child("Theme"))
      .children(PICKS.map((p) => this.pick(p, named, t)));
  }

  usagePanel(t) {
    const usage = this.usage ?? shared("herdr.usage") ?? null;
    let body;
    if (!usage) {
      body = v_flex().gap(4).child(div().text_size(11.5).text_color(t.muted).child("MiniMax M")).child(div().text_size(10.5).text_color(t.dim).child("Reading the plan…"));
    } else if (!usage.ok) {
      body = v_flex()
        .gap(4)
        .child(div().text_size(11.5).text_color(t.muted).child("MiniMax M"))
        .child(div().text_size(10.5).text_color(t.dim).child(usage.error));
    } else {
      // The windows we have seen, newest first: when each one began, which is
      // when the credits came back.
      const backs = windows().map((w) => clock(w.start)).filter((s) => s !== "—").slice(0, 4);
      body = v_flex()
        .gap(5)
        .child(h_flex().items_center().justify_between().child(div().text_size(11.5).text_color(t.muted).child("MiniMax M")).child(div().text_size(10).text_color(t.dim).child(usage.model ?? "")))
        .child(div().text_size(10).text_color(t.dim).child("How much of the plan is used."))
        .child(this.meter("5h window", usage.interval, "window", t))
        .when(usage.weekly, (el) => el.child(this.meter("this week", usage.weekly, "week", t)))
        .when(backs.length, (el) =>
          el.child(
            h_flex()
              .items_center()
              .gap(6)
              .child(div().flex_none().text_size(10).text_color(t.dim).child("credits back"))
              .child(div().flex_1().min_w(0).text_size(10).text_color(t.dim).child(backs.join(" · "))),
          ),
        );
    }
    return v_flex()
      .id("herdr-usage-panel")
      .w_full()
      .p(8)
      .gap(6)
      .bg(t.popover)
      .child(body);
  }

  // One candidate: where it came from, when, and what it says. Clicking it
  // opens the whole of it, with the decision on the same card.
  //
  // The part that opens the candidate is not the part the fields are in: a
  // click reaches every handler on its way up, so a box the person is typing
  // in would close the candidate under their hands.
  candidate(t, c) {
    const open = this.open === c.key;
    const header = h_flex()
      .items_center()
      .gap(6)
      .child(div().flex_none().text_size(10).text_color(t.dim).child(open ? "▾" : "▸"))
      .child(div().flex_none().text_size(10).text_color(t.dim).child(c.id))
      .child(div().flex_1().min_w(0).truncate().text_size(10).text_color(t.dim).child(c.cwd))
      .child(div().flex_none().text_size(10).text_color(t.dim).child(c.at.slice(0, 10)));
    const opener = (el) =>
      el
        .id(`open-${c.dom}`)
        .cursor_pointer()
        .hover((s) => s.opacity(0.9))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          if (open) this.collapse(cx);
          else this.expand(c, cx);
        });
    const card = v_flex()
      .id(`candidate-${c.dom}`)
      .gap(2)
      .px(8)
      .py(6)
      .rounded(6)
      .bg(t.raised);
    if (!open) {
      const text = c.text.length > 240 ? `${c.text.slice(0, 240)}…` : c.text;
      return card.child(
        opener(v_flex().gap(2).child(header).child(div().text_size(11).text_color(t.foreground).child(text))),
      );
    }
    return card
      .child(opener(header))
      .child(
        v_flex()
          .max_h(120)
          .overflow_y_scrollbar()
          .child(div().text_size(11).text_color(t.foreground).child(c.text)),
      )
      .child(this.form(t, c));
  }

  // A field of the decision: the name the lesson is filed under, the line
  // that says when to read it, and the reason it is not one.
  field(t, label, state, id, hint) {
    return h_flex()
      .id(id)
      .gap(6)
      .items_center()
      .child(div().flex_none().w(34).text_size(10).text_color(t.dim).child(label))
      .child(
        h_flex()
          .flex_1()
          .min_w(0)
          .h(26)
          .px(8)
          .items_center()
          .rounded(6)
          .border_1()
          .border_color(t.input)
          .bg(t.background)
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(Input.new(state).flex_1().h_full().text_size(11).text_color(t.foreground)),
      )
      .when(hint, (el) => el.child(div().flex_none().text_size(9.5).text_color(t.dim).child(hint)));
  }

  // Two choices, and the one that is chosen is filled.
  choice(t, id, label, options, value, pick) {
    const one = (key, text) =>
      h_flex()
        .id(`${id}-${key}`)
        .h(22)
        .px(8)
        .items_center()
        .rounded(5)
        .cursor_pointer()
        .bg(value === key ? (t.selected ?? t.accent) : t.raised)
        .text_color(value === key ? t.foreground : t.muted)
        .hover((s) => s.opacity(0.9))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          pick(key);
          cx.notify();
        })
        .child(text);
    return h_flex()
      .gap(6)
      .items_center()
      .child(div().flex_none().text_size(10).text_color(t.dim).child(label))
      .child(one(options[0][0], options[0][1]))
      .child(one(options[1][0], options[1][1]));
  }

  // The fields and the buttons: everything the decision needs, on the card
  // the candidate is listed on.
  form(t, c) {
    const button = (id, text, primary, action) =>
      h_flex()
        .id(id)
        .h(26)
        .px(10)
        .items_center()
        .rounded(6)
        .cursor_pointer()
        .bg(primary ? t.solid : t.raised)
        .text_color(primary ? t.solid_foreground : t.foreground)
        .hover((s) => s.opacity(0.9))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          action(cx);
        })
        .child(text);
    const busy = this.working;
    return v_flex()
      .gap(6)
      .pt(2)
      .child(this.field(t, "Name", this.name, `name-${c.dom}`))
      .when(this.as === "skill", (el) => el.child(this.field(t, "When", this.when, `when-${c.dom}`, "when to read it")))
      .child(this.field(t, "Why not", this.reason, `reason-${c.dom}`))
      .child(
        h_flex()
          .gap(12)
          .items_center()
          .child(
            this.choice(t, `as-${c.dom}`, "Write as", [["skill", "a skill"], ["rule", "a rule"]], this.as, (key) => {
              this.as = key;
            }),
          )
          .child(
            this.choice(t, `where-${c.dom}`, "Where", [["global", "global"], ["project", "the project"]], this.scope, (key) => {
              this.scope = key;
            }),
          ),
      )
      .child(
        h_flex()
          .gap(6)
          .items_center()
          .child(button(`promote-${c.dom}`, busy ? "Working…" : "Promote", true, (cx) => this.promote(cx)))
          .child(button(`dismiss-${c.dom}`, "Dismiss", false, (cx) => this.dismiss(cx)))
          .child(div().flex_1())
          .child(button(`close-${c.dom}`, "Close", false, (cx) => this.collapse(cx))),
      );
  }

  // The candidates waiting for a decision, and the decision itself: each
  // candidate is opened where it is listed, and the answer is given there.
  lessonsPanel(t) {
    const list = this.candidates;
    const body = list === null
      ? [div().px(4).py(6).text_size(11.5).text_color(t.dim).child("Reading the candidates…")]
      : list.length
        ? list.map((c) => this.candidate(t, c))
        : [div().px(4).py(6).text_size(11.5).text_color(t.dim).child("Nothing is waiting: every candidate has been promoted or dismissed.")];
    return v_flex()
      .id("herdr-lessons-panel")
      .w_full()
      .p(10)
      .gap(8)
      .bg(t.popover)
      .when(this.handle, (el) => el.track_focus(this.handle))
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        // The open candidate first; the popup after it.
        if (this.open) this.collapse(cx);
        else closeOverlay(props()?.overlay);
        cx.stop_propagation();
      })
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("Lessons to review"))
          .child(div().flex_1())
          .child(div().text_size(10.5).text_color(t.dim).child(`${list?.length ?? 0} waiting`)),
      )
      .child(
        div()
          .text_size(10.5)
          .text_color(t.dim)
          .child("Statements your sessions looked like lessons, waiting for a decision."),
      )
      .child(v_flex().flex_1().min_h(0).max_h(300).overflow_y_scrollbar().gap(6).children(body))
      .when(this.said, (el) =>
        el.child(div().text_size(10.5).text_color(this.failed ? t.blocked : t.muted).child(this.said)),
      );
  }

  render(cx) {
    const t = theme();
    const which = props()?.panel;
    if (which === "usage") return this.usagePanel(t);
    if (which === "lessons") return this.lessonsPanel(t);
    return this.themePanel(t);
  }
}
