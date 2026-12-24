// The look of a project: the icon or emoji that stands for it, and the colour
// its row wears. Opened as a dialog with props { space }.
//
// The look of a project lives in its Look File — `.pungitore/look.json` at
// the root of the checkout — so it travels with the project because it is
// committed with it (ADR-0044). Choosing a colour or an icon writes that
// file; the button that commits it commits that one file and nothing else.
// The mod writes; the person commits.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { props, theme, spaces, panes, shared, closeOverlay, checking, exec, readTextFile, writeTextFile } from "herdr";
import * as fs from "fs/promises";

// The key the sidebar publishes the resolved colour in. This mod only reads
// it, to draw the preview of a project whose Look File holds no colour.
const COLOR_KEY = "space.colors";

const EMOJI = [
  "🚀", "🎯", "🧪", "🐙", "🌊", "⚡",
  "🧩", "📚", "🔧", "🎨", "🛰️", "🧠",
  "🌱", "🗺️", "📦", "🧵", "🐢", "🔥",
  "🌙", "☕", "🍿", "🐝", "🎧", "🪄",
];

const GLYPHS = [
  "file-text", "terminal", "git-branch", "server", "monitor", "folder", "files",
  "search", "layers", "archive", "clock", "settings", "square",
];

// The colours a project can wear: the fourteen swatches Herdr already has.
// The sidebar keeps its own copy of this list — the mods are copied
// separately and cannot import each other — and the suite compares the two,
// so they do not drift apart.
export const SWATCHES = [
  "#e2564a", "#e08a3c", "#d7b23a", "#8fbf3f", "#3fae6a", "#22a99a", "#3aa8d8",
  "#5b8def", "#8b7cf6", "#c060d8", "#d9649a", "#b0895c", "#9aa0a6", "#e9edf2",
];

// The Look File: the file at the root of the checkout that holds the
// project's own look — its colour and its icon. It travels with the project
// because it is committed with it (ADR-0044).
const LOOK_FILE = ".pungitore/look.json";

// What a Look File holds: the colour and the icon, when it holds something
// that can be worn. Either may be missing. A file that cannot be parsed, or
// that holds something else, holds nothing.
//
// This is the sidebar's `lookOf`, copied here: the mods are copied
// separately and cannot import each other. The two must agree on what the
// file means, and the suite says so.
export function lookOf(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const color = hexOf(parsed.color);
  const icon = iconOf(parsed.icon);
  if (!color && !icon) return null;
  return { color, icon };
}

// A colour is a hex: `#rrggbb`, or `#rgb` written short.
function hexOf(value) {
  if (typeof value !== "string") return null;
  const hex = value.trim();
  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase();
  }
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
}

// An icon is an emoji, or one of Herdr's own glyphs ("svg:<name>").
function iconOf(value) {
  if (typeof value !== "string") return null;
  const icon = value.trim();
  if (!icon) return null;
  if (icon.startsWith("svg:")) {
    const name = icon.slice(4);
    return /^[A-Za-z][A-Za-z0-9_-]*$/.test(name) ? icon : null;
  }
  // An emoji: a glyph, not a sentence.
  return icon.length <= 16 && !/\s/.test(icon) ? icon : null;
}

// Where a space is now: its first terminal's live folder, else where it was
// made. The sidebar works the same way, in `place()`.
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}

// The name of a repository as its remote gives it: the last piece of the
// URL, without the ".git" and without the owner in front of it.
function repoName(remote) {
  const clean = String(remote ?? "").trim().replace(/\/+$/, "").replace(/\.git$/i, "");
  const name = clean.split(/[/:]/).pop() ?? "";
  return name || null;
}

const base = (path) => String(path ?? "").replace(/\/+$/, "").split("/").pop();

// The colour a row wears: the one chosen, a shade deeper so the white
// letters read on it.
const MARK = { ansi6: "#22a99a" };

function deepen(c, amount) {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
  const n = parseInt(c.slice(1), 16);
  const mix = (v) => Math.round(v * (1 - amount));
  const out = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, "0"));
  return `#${out.join("")}`;
}

const rows = (items, per) => {
  const out = [];
  for (let i = 0; i < items.length; i += per) out.push(items.slice(i, i + per));
  return out;
};

export default class Look extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.draft = InputState.new({ placeholder: "Any emoji or letter…" });
    this.draft.on("submit", (_e, cx) => this.useDraft(cx));
    // The project: where its checkout is rooted, what its Look File holds,
    // and the machine it lives on. A space on another machine is read there
    // and cannot be written from here.
    this.root = null;
    this.machine = null;
    this.project = null;
    this.look = null; // what the Look File holds
    this.file = null; // its text, null when the project has none
    this.error = null; // a sentence about what went wrong
    this.busy = false; // while the file is written
    this.queued = null; // the choice that came while the file was written
    this.committing = false; // while the commit is made
    // `herdr-app check` runs init() for real: nothing is asked of git there.
    if (checking()) return;
    cx.spawn(async (cx) => {
      await this.resolve(cx);
    });
  }

  spaceId() {
    const p = props() ?? {};
    return p.space ?? spaces().find((s) => s.active)?.id ?? null;
  }

  // Where the project is, and what it wears. The root of the checkout is
  // asked of git; a folder that is not a repository is a project of its own,
  // and its Look File lives in the folder.
  //
  // A space on another machine is asked there, and its Look File is read
  // there. It cannot be written from here: Herdr's file API writes on this
  // computer only.
  async resolve(cx) {
    const space = spaces().find((s) => s.id === this.spaceId());
    this.machine = space?.machine ?? null;
    const folder = space ? place(space, panes()) : null;
    if (!folder) {
      this.error = "This space has no folder, so there is no project to give a look to.";
      cx.notify();
      return;
    }
    const on = this.machine;
    try {
      const top = await exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd: folder, on });
      this.root = top.code === 0 ? top.stdout.replace(/\n$/, "") : folder;
      const remote = await exec("git", ["remote", "get-url", "origin"], { cwd: folder, on });
      this.project = (remote.code === 0 ? repoName(remote.stdout) : null) ?? base(this.root);
      const text = await readTextFile(`${this.root}/${LOOK_FILE}`, { on });
      this.file = text;
      this.look = lookOf(text);
    } catch {
      this.error = "The project could not be read.";
    }
    cx.notify();
  }

  // The Look File of the project, written with the change. A colour keeps
  // the icon the file already had; an icon keeps the colour. Herdr writes
  // only if the file still holds what was read, so a file that changed in
  // the meantime is not written over.
  async writeLook(next, cx) {
    if (!this.root || this.machine) return;
    // A choice that comes while the file is being written waits for it: the
    // write in flight was compared against a file that has already moved, so
    // the choice that came after it is the one the person means.
    if (this.busy) {
      this.queued = next;
      return;
    }
    const path = `${this.root}/${LOOK_FILE}`;
    const text = JSON.stringify(next, null, 2) + "\n";
    this.busy = true;
    cx.notify();
    try {
      // The folder of the Look File may not be there yet.
      const dir = `${this.root}/.pungitore`;
      if (!(await fs.exists(dir))) await fs.mkdir(dir);
      await writeTextFile(path, text, this.file);
      this.file = text;
      this.look = lookOf(text);
      this.error = null;
    } catch (e) {
      this.error = `The Look File could not be written: ${String(e?.message ?? e)}`;
    }
    this.busy = false;
    // The choice that came while the file was written is made now, against
    // the file that write left.
    const queued = this.queued;
    this.queued = null;
    if (queued) this.writeLook(queued, cx);
    cx.notify();
  }

  // The colour the project wears: the one its Look File holds. An empty
  // colour takes it away, and the colour derived from the project's name
  // comes back.
  setColor(value, cx) {
    const icon = this.look?.icon ?? null;
    this.writeLook(value ? { color: value, ...(icon ? { icon } : {}) } : icon ? { icon } : {}, cx);
  }

  // The icon the project wears: the one its Look File holds.
  setIcon(value, cx) {
    const color = this.look?.color ?? null;
    this.writeLook(value ? { ...(color ? { color } : {}), icon: value } : color ? { color } : {}, cx);
  }

  useDraft(cx) {
    const text = [...this.draft.value().trim()][0] ?? "";
    if (!text) return;
    this.setIcon(text, cx);
    this.draft.set_value("");
    cx.notify();
  }

  // The commit: the Look File and nothing else. Whatever else is staged or
  // changed in the repository is left as it was.
  async commitLook(cx) {
    if (!this.root || this.committing) return;
    this.committing = true;
    cx.notify();
    try {
      const staged = await exec("git", ["add", "--", LOOK_FILE], { cwd: this.root });
      if (staged.code !== 0) throw new Error(staged.stderr || "the file could not be staged");
      const message = this.commitMessage();
      const done = await exec(
        "git",
        ["commit", "-m", message.subject, "-m", message.body, "--", LOOK_FILE],
        { cwd: this.root },
      );
      if (done.code !== 0) {
        const stderr = done.stderr ?? "";
        if (/nothing to commit/i.test(stderr)) {
          this.error = "There is nothing to commit: the Look File is already committed.";
        } else {
          throw new Error(stderr || "git said no");
        }
      } else {
        this.error = null;
      }
    } catch (e) {
      this.error = `The commit did not happen: ${String(e?.message ?? e)}`;
    }
    this.committing = false;
    cx.notify();
  }

  // What the commit says: what changed, and why.
  commitMessage() {
    const name = this.project ?? "the project";
    const body = "The Look File travels with the project, so it wears the same look on every machine.";
    const parts = [];
    if (this.look?.color) parts.push(`the colour ${this.look.color}`);
    if (this.look?.icon) parts.push(`the icon ${this.look.icon}`);
    if (!parts.length) return { subject: `Let ${name} choose its look`, body };
    return { subject: `Give ${name} ${parts.join(" and ")}`, body };
  }

  // The colour the row wears now: the sidebar publishes the resolved colour
  // of the project, the derived one when the project has no Look File.
  wornColor() {
    const id = this.spaceId();
    return (shared(COLOR_KEY) ?? {})[id] ?? "";
  }

  emojiButton(e, t) {
    const on = this.look?.icon === e;
    return h_flex()
      .id(`emoji-${e.codePointAt(0)}`)
      .size(30)
      .flex_none()
      .items_center()
      .justify_center()
      .rounded(7)
      .cursor_pointer()
      .bg(on ? t.selected : t.raised)
      .border_1()
      .border_color(on ? t.accent : t.border)
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.setIcon(e, cx);
      })
      .child(div().text_size(15).child(e));
  }

  glyphButton(name, t) {
    const on = this.look?.icon === `svg:${name}`;
    return h_flex()
      .id(`glyph-${name}`)
      .size(30)
      .flex_none()
      .items_center()
      .justify_center()
      .rounded(7)
      .cursor_pointer()
      .bg(on ? t.selected : t.raised)
      .border_1()
      .border_color(on ? t.accent : t.border)
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.setIcon(`svg:${name}`, cx);
      })
      .child(svg(`mods/workspace-chrome/${name}.svg`).size(14).flex_none().text_color(on ? t.foreground : t.muted));
  }

  swatch(c, t) {
    const on = this.look?.color === c;
    return h_flex()
      .id(`swatch-${c.slice(1)}`)
      .size(26)
      .flex_none()
      .items_center()
      .justify_center()
      .rounded(7)
      .cursor_pointer()
      .border_2()
      .border_color(on ? t.accent : t.border)
      .hover((s) => s.opacity(0.85))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.setColor(c, cx);
      })
      .child(div().size(16).rounded(4).bg(c));
  }

  // The icon section: the emoji, the glyphs, the field and the button that
  // takes the icon away. It is built only when it is shown — a space on
  // another machine is not offered a button that writes here.
  iconSection(t) {
    const grid = (items, per, cell) =>
      v_flex()
        .gap(5)
        .children(rows(items, per).map((r) => h_flex().gap(5).children(r.map(cell))));
    return v_flex()
      .gap(7)
      .child(h_flex().items_center().gap(8).child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("Icon")).child(div().flex_1()))
      .child(grid(EMOJI, 6, (e) => this.emojiButton(e, t)))
      .child(grid(GLYPHS, 7, (g) => this.glyphButton(g, t)))
      .child(h_flex().gap(6).items_center()
        .child(Input.new(this.draft).flex_1().h(30).px(9).rounded(8).border_1().border_color(t.input).bg(t.background))
        .child(
          h_flex()
            .id("look-icon-none")
            .h(30)
            .px(10)
            .flex_none()
            .items_center()
            .rounded(8)
            .cursor_pointer()
            .bg(this.look?.icon ? t.raised : t.selected)
            .text_color(t.foreground)
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => {
              cx.stop_propagation();
              this.setIcon("", cx);
            })
            .child("No icon"),
        ));
  }

  // The colour section: the swatches, the button that lets Herdr choose, and
  // the row as the sidebar draws it.
  colorSection(t, space, color, icon) {
    const grid = (items, per, cell) =>
      v_flex()
        .gap(5)
        .children(rows(items, per).map((r) => h_flex().gap(5).children(r.map(cell))));
    return v_flex()
      .gap(7)
      .child(h_flex().items_center().gap(8).child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("Colour")).child(div().flex_1()))
      .child(grid(SWATCHES, 7, (c) => this.swatch(c, t)))
      .child(h_flex().gap(6).items_center()
        .child(
          h_flex()
            .id("look-color-auto")
            .h(30)
            .px(10)
            .items_center()
            .rounded(8)
            .cursor_pointer()
            .bg(this.look?.color ? t.raised : t.selected)
            .text_color(t.foreground)
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => {
              cx.stop_propagation();
              this.setColor("", cx);
            })
            .child("Let Herdr choose"),
        )
        .child(div().text_size(11).text_color(t.dim).child(this.look?.color ?? "no colour of its own")))
      .child(h_flex().items_center().gap(8).child(div().text_size(11).text_color(t.dim).child("As the row wears it")).child(div().flex_1()))
      .child(this.preview(t, space, color, icon));
  }

  // The row as the sidebar draws it: the colour, deeper, with the icon and
  // the name in white on it.
  preview(t, space, color, icon) {
    const base = color && color.startsWith("#") ? color : MARK.ansi6;
    const ground = deepen(base, 0.34);
    const face = icon
      ? h_flex()
          .size(18)
          .flex_none()
          .items_center()
          .justify_center()
          .bg("#00000045")
          .child(icon.startsWith("svg:") ? svg(`mods/workspace-chrome/${icon.slice(4)}.svg`).size(13).flex_none().text_color("#ffffff") : div().text_size(13).child(icon))
      : h_flex()
          .size(18)
          .flex_none()
          .bg("#ffffff30")
          .items_center()
          .justify_center()
          .text_size(10.5)
          .font_bold()
          .text_color("#ffffff")
          .child([...(space?.name ?? "S")][0]?.toUpperCase() ?? "?");
    return h_flex()
      .id("look-preview")
      .h(30)
      .px(8)
      .gap(9)
      .items_center()
      .bg(ground)
      .child(face)
      .child(div().flex_1().truncate().text_color("#ffffff").child(space?.name ?? "This space"))
      .child(div().flex_none().text_size(11.5).text_color("#ffffffb8").child("main"));
  }

  render(cx) {
    const t = theme();
    const id = this.spaceId();
    const space = spaces().find((s) => s.id === id);
    // The look of the project: what its Look File holds. The colour of a
    // project with no Look File is the one the sidebar derived and
    // published, which is what the row wears.
    const icon = this.look?.icon ?? "";
    const color = this.look?.color ?? this.wornColor();
    // A space on another machine: its look is read there and changed there.
    const away = Boolean(this.machine);
    const grid = (items, per, cell) =>
      v_flex()
        .gap(5)
        .children(rows(items, per).map((r) => h_flex().gap(5).children(r.map(cell))));
    // The sentence a space on another machine gets: its look is changed
    // there, because Herdr's files are written on this computer only.
    const awayNote = v_flex()
      .gap(7)
      .child(div().text_size(12).text_color(t.foreground).child(`This project lives on the ${this.machine}.`))
      .child(div().text_size(11.5).text_color(t.dim).child(
        `Its colour and its icon are changed on the ${this.machine}, where the project lives — Herdr writes files on this computer only.`,
      ));
    return v_flex()
      .id("herdr-look")
      .track_focus(this.handle)
      .size_full()
      .min_h(0)
      .p(16)
      .gap(12)
      .rounded(8)
      .bg(t.popover)
      .text_size(13)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(props().overlay);
        cx.stop_propagation();
      })
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child(space ? `Look of ${space.name}` : "Look"))
          .child(div().flex_1())
          .child(div().text_size(11).text_color(t.dim).child("Esc to close")),
      )
      .child(
        v_flex()
          .flex_1()
          .min_h(0)
          .overflow_y_scrollbar()
          .gap(14)
          .when(Boolean(this.error), (el) => el.child(div().text_size(11.5).text_color(t.blocked).child(this.error)))
          .when(away, (el) => el.child(awayNote).child(this.preview(t, space, color, icon)))
          .when(!away, (el) => el.child(this.iconSection(t)).child(this.colorSection(t, space, color, icon))),
      )
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().flex_1().text_size(11).text_color(t.dim).child(away ? "" : `Commits ${LOOK_FILE} alone.`))
          .when(!away && Boolean(this.root), (el) =>
            el.child(
              h_flex()
                .id("look-commit")
                .h(30)
                .px(13)
                .flex_none()
                .items_center()
                .rounded(8)
                .bg(this.committing ? t.raised : t.accent)
                .text_color(this.committing ? t.dim : t.background)
                .cursor_pointer()
                .hover((s) => s.opacity(0.9))
                .tooltip(`Commits ${LOOK_FILE} alone. Nothing else in the repository is touched.`)
                .on_click((_e, cx) => {
                  cx.stop_propagation();
                  this.commitLook(cx);
                })
                .child(this.committing ? "Committing…" : "Commit this file"),
            ),
          )
          .child(
            h_flex()
              .id("look-close")
              .h(30)
              .px(13)
              .flex_none()
              .items_center()
              .rounded(8)
              .bg(t.raised)
              .text_color(t.foreground)
              .cursor_pointer()
              .hover((s) => s.opacity(0.9))
              .on_click(() => closeOverlay(props().overlay))
              .child("Close"),
          ),
      );
  }
}
