// The models panel.
//
// Which model a session runs on, how hard it thinks, and how much context it
// keeps before it compacts — three numbers that decide what a session costs,
// and none of them is visible from inside the session itself.
//
// The profiles live in ~/.claude/profiles.json: the same file the `cc` command
// reads, so there is one truth about what a profile is. The copy that ships
// beside this file is the fallback.
//
// Two ways to use a profile:
//
//   * open a session with it — a new tab running Claude Code with the model,
//     the effort and the context window already set;
//   * change the session in front — /model and /effort typed into the focused
//     terminal, so a session already in conversation keeps it and changes its
//     mind. The window follows the model on its own: ~/.claude/settings.json
//     holds one window per model (ADR-0037).

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  spaces, focused, theme, run, hc, home, appHome, checking, notify, readTextFile,
} from "herdr";

// Where the profiles are looked for, in order. The first one that reads is
// the truth; the one beside this file is the default the mod ships with.
function profilePaths() {
  return [`${home()}/.claude/profiles.json`, `${appHome()}/mods/herdr-models/profiles.json`];
}

// A window in tokens, said the way it is said out loud.
function sayWindow(tokens) {
  const n = Number(tokens) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 ? 1 : 0)}M`;
  return `${Math.round(n / 1000)}K`;
}

// A price per million tokens, in the local way of writing it.
function sayPrice(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return `${n.toFixed(2).replace(".", ",")} $`;
}

// A wait, without a timer of its own: the app has no setTimeout.
function wait(cx, ms) {
  return new Promise((resolve) => {
    cx.timer.after(ms, () => resolve());
  });
}

// What a terminal is showing right now, the last forty lines of it.
async function screenOf(terminal) {
  const res = await hc(["read", terminal, "--lines", "40"]);
  return res?.stdout ?? "";
}

// Claude Code asks before it re-reads a conversation cached at another
// effort. The answer is a list whose first line is the yes: enter takes it.
// Without this the switch would sit half-done behind a question.
async function confirmIfAsked(terminal, cx) {
  const screen = await screenOf(terminal);
  if (!/Change effort level|Yes, switch to/i.test(screen)) return screen;
  await hc(["keys", terminal, "enter"]);
  await wait(cx, 800);
  return screenOf(terminal);
}

export default class Models extends View {
  init(_props, cx) {
    this.profiles = [];
    this.source = null;
    this.missing = true;
    if (checking()) return;
    this.load(cx);
    // The file changes under us; the app's own data does not.
    cx.timer.every(10000, (cx) => this.load(cx));
  }

  async load(cx) {
    for (const path of profilePaths()) {
      const text = await readTextFile(path);
      if (!text) continue;
      let list = null;
      try {
        const data = JSON.parse(text);
        list = Array.isArray(data?.profiles) ? data.profiles : null;
      } catch {
        list = null;
      }
      if (!list || !list.length) continue;
      this.profiles = list;
      this.source = path;
      this.missing = false;
      cx.notify();
      return;
    }
    this.profiles = [];
    this.source = null;
    this.missing = true;
    cx.notify();
  }

  // The space the new session goes to: the one in front.
  here() {
    const space = focused()?.space ?? spaces().find((s) => s.active)?.id ?? null;
    return space;
  }

  // Open a session with this profile: a new tab, with the model's flags, the
  // effort and the window already on the command line. Nothing in
  // ~/.claude/settings.json is touched.
  open(p) {
    const space = this.here();
    if (!space) {
      notify({ title: "Modelos", body: "No hay ningún espacio abierto.", level: "warning" });
      return;
    }
    run("tab.new", {
      name: `Claude · ${p.label}`,
      space,
      argv: ["claude", "--model", p.model, "--effort", p.effort, "--autocompact", String(p.window)],
    });
  }

  // Change the session in front: the model and the effort, typed into the
  // focused terminal the way a person would type them. The conversation
  // stays; the window follows the model by itself.
  //
  // The text goes out through herdr-core, which waits for a quiet moment
  // before it types, so each command is left a moment to land before the
  // next one goes. The send comes from the app, not from a terminal: a
  // terminal's send wraps its text in <hc from="...">, and a wrapped
  // "/model" is a prompt, not a command.
  changeHere(p, cx) {
    const terminal = focused()?.terminal ?? null;
    if (!terminal) {
      notify({ title: "Modelos", body: "No hay ninguna terminal con el foco.", level: "warning" });
      return;
    }
    cx.spawn(async (cx) => {
      await hc(["send", terminal, `/model ${p.model}`]);
      await wait(cx, 1200);
      await confirmIfAsked(terminal, cx);
      await hc(["send", terminal, `/effort ${p.effort}`]);
      await wait(cx, 1500);
      const screen = await confirmIfAsked(terminal, cx);
      // The status line says what the session ended up with, so the notice
      // tells the truth instead of repeating what was asked for.
      const shown = /([a-z]+)\s+·\s+\/effort/i.exec(screen);
      notify({
        title: "Modelos",
        body: shown
          ? `${p.label} en la sesión: ${p.model}, esfuerzo ${shown[1]}.`
          : `${p.label}: se enviaron /model ${p.model} y /effort ${p.effort}.`,
        level: "info",
      });
    });
  }

  // One profile: what it is, what it costs, and the two ways to use it.
  row(t, p) {
    const pill = (label, action, primary) =>
      h_flex()
        .px(8)
        .h(23)
        .rounded(5)
        .items_center()
        .border_1()
        .border_color(t.border)
        .bg(primary ? t.solid : t.chrome)
        .text_size(11)
        .text_color(primary ? t.solid_foreground : t.muted)
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          action(cx);
        })
        .child(label);

    const price = p.price ?? {};
    return v_flex()
      .id(`profile-${p.id ?? p.model}`)
      .px(8)
      .py(7)
      .gap(4)
      .rounded(6)
      .bg(t.popover)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .gap(6)
          .items_center()
          .child(div().flex_none().text_size(12.5).font_semibold().text_color(t.foreground).child(p.label))
          .child(div().flex_1().min_w(0).truncate().text_size(10.5).text_color(t.dim).child(p.model))
          .child(
            div()
              .flex_none()
              .text_size(10.5)
              .text_color(t.muted)
              .child(`${sayPrice(price.in)} in · ${sayPrice(price.out)} out`),
          ),
      )
      // A price that changes with the hour says so, next to the price.
      .when(p.priceNote, (el) =>
        el.child(div().text_size(10.5).text_color(t.dim).child(p.priceNote)),
      )
      .child(
        div()
          .text_size(10.5)
          .text_color(t.dim)
          .child(`esfuerzo ${p.effort} · ventana ${sayWindow(p.window)} antes de compactar`),
      )
      .when(p.use, (el) => el.child(div().text_size(11).text_color(t.muted).child(p.use)))
      .child(
        h_flex()
          .gap(6)
          .pt(2)
          .child(pill("Abrir sesión", () => this.open(p), true))
          .child(pill("Cambiar aquí", (cx) => this.changeHere(p, cx), false)),
      );
  }

  render() {
    const t = theme();
    const title = div().px(4).py(4).text_size(12.5).font_semibold().text_color(t.foreground).child("Modelos");

    const body = this.missing
      ? [
          div()
            .px(4)
            .py(4)
            .text_size(11.5)
            .text_color(t.dim)
            .child("No hay perfiles. Se leen de ~/.claude/profiles.json, el mismo archivo que usa el comando cc."),
        ]
      : [
          div()
            .px(4)
            .py(2)
            .text_size(11)
            .text_color(t.dim)
            .child("MiniMax. La ventana es el contexto que se lleva antes de compactar; cada turno la paga entera."),
          ...this.profiles.map((p) => this.row(t, p)),
        ];

    return v_flex()
      .id("herdr-models-root")
      .size_full()
      .min_h(0)
      .bg(t.surface)
      .overflow_y_scrollbar()
      .p(8)
      .gap(2)
      .child(title)
      .children(body);
  }
}
