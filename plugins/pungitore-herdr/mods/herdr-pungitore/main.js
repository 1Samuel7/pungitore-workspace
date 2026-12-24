// The Pungitore menu.
//
// The fifth tab of the right-hand column, next to Modelos: the commands of
// this setup and the skills of Matt Pocock's plugin, each one a button.
//
// The pointer resting on a button says what the command does — at once: the
// description is a HoverCard with no open delay, because the shell's own
// tooltip waits half a second and a menu is for moving through quickly. A
// click writes the command into the terminal in front — and it does not send
// it: the text lands in the terminal's own input, so the person (or the
// agent) can still write after it before anything goes.
//
// The menu's contents are a file that travels inside this mod, in the mod's
// own folder, so the panel is never empty, with or without a checkout of the
// repository. It is read again from time to time, so an edit to it is picked
// up without a restart of Herdr.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, HoverCard } from "gpui-base";
import { theme, appHome, checking, readTextFile, focused, run, notify } from "herdr";

// The menu's own name, in the mod's own folder.
const MENU = "menu.json";

// Where the menu is read from: the mod's own folder, in Herdr's app home.
function menuPath() {
  return `${appHome()}/mods/herdr-pungitore/${MENU}`;
}

// The menu, as it is read: the groups it holds, each with its items.
//
// A group is a title and its items, and it can carry a note of its own. A
// group with "visible": false, or an item with it, is one that is not
// shown: the rules and the Learning Loop are in the file, ready to come
// back, but they are not on the panel for now.
export function parseMenu(text) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const groups = Array.isArray(data?.groups) ? data.groups : [];
  const kept = [];
  for (const group of groups) {
    if (!group || !Array.isArray(group.items)) continue;
    const items = [];
    for (const item of group.items) {
      if (!item || !item.text) continue;
      items.push({
        id: String(item.id ?? item.text),
        label: String(item.label ?? item.text),
        text: String(item.text),
        tip: String(item.tip ?? ""),
        visible: item.visible !== false,
      });
    }
    if (!items.length) continue;
    kept.push({
      id: String(group.id ?? group.title ?? ""),
      title: String(group.title ?? ""),
      note: String(group.note ?? ""),
      visible: group.visible !== false,
      items,
    });
  }
  return { hint: String(data?.hint ?? ""), groups: kept };
}

export default class Pungitore extends View {
  init(_props, cx) {
    this.menu = null;
    if (checking()) return;
    this.load(cx);
    // The menu changes under us; the app's own data does not.
    cx.timer.every(10000, (cx) => this.load(cx));
  }

  async load(cx) {
    const text = await readTextFile(menuPath());
    const menu = text ? parseMenu(text) : null;
    this.menu = menu && menu.groups.length ? menu : null;
    cx.notify();
  }

  // The command goes into the terminal in front, and it does not go out.
  //
  // Herdr has no command that types into a terminal without pressing Enter,
  // so the text goes through the clipboard and a paste: the terminal takes
  // it the way a paste arrives — in its own input, with nothing sent. The
  // clipboard keeps the command too, so it can be pasted somewhere else.
  send(item, cx) {
    const terminal = focused()?.terminal ?? null;
    if (!terminal) {
      notify({ title: "Pungitore", body: "No hay ninguna terminal con el foco.", level: "warning" });
      return;
    }
    // The space at the end: what is written after the command has somewhere
    // to go.
    cx.write_to_clipboard(`${item.text} `);
    run("terminal.paste");
    notify({
      title: "Pungitore",
      body: `${item.text} está en la terminal. No se envía.`,
      level: "info",
    });
  }

  // One command: a chip that says what it does when the pointer rests on it,
  // and carries the exact invocation on the right.
  //
  // The description is a HoverCard opened with no delay: the shell's own
  // tooltip waits half a second before it shows, and a menu is for moving
  // through quickly.
  chip(t, item) {
    const button = h_flex()
      .id(`pungitore-item-${item.id}`)
      .w_full()
      .h(26)
      .px(8)
      .gap(8)
      .rounded(6)
      .items_center()
      .justify_between()
      .bg(t.chrome)
      .border_1()
      .border_color(t.border)
      .text_size(11.5)
      .text_color(t.foreground)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.send(item, cx))
      .child(div().flex_1().truncate().child(item.label))
      .child(div().flex_none().text_size(10).text_color(t.muted).child(item.text));

    return HoverCard.new(`pungitore-tip-${item.id}`)
      .w_full()
      .open_delay(0)
      .close_delay(150)
      // To the left of the button: the panel lives on the right of the
      // window, and a card above or below would cover the next button before
      // the pointer can reach it.
      .anchor("right_center")
      .trigger(button)
      .content(
        div()
          .px(9)
          .py(6)
          .max_w(230)
          .rounded(7)
          .bg(t.popover)
          .border_1()
          .border_color(t.border)
          .text_size(11)
          .text_color(t.foreground)
          .child(item.tip),
      );
  }

  render() {
    const t = theme();

    const title = div().px(4).py(4).text_size(12.5).font_semibold().text_color(t.foreground).child("Pungitore");

    const hint = this.menu?.hint
      ? div().px(4).pb(6).text_size(10.5).text_color(t.muted).child(this.menu.hint)
      : null;

    const groups = (this.menu?.groups ?? [])
      .filter((group) => group.visible)
      .map((group) =>
        v_flex()
          .id(`pungitore-group-${group.id}`)
          .w_full()
          .gap(4)
          .py(6)
          .child(div().px(4).text_size(11).font_semibold().text_color(t.dim).child(group.title))
          .child(
            group.note
              ? div().px(4).text_size(10).text_color(t.muted).child(group.note)
              : div(),
          )
          .children(group.items.filter((item) => item.visible).map((item) => this.chip(t, item))),
      );

    const body = this.menu
      ? [hint, ...groups].filter(Boolean)
      : [
          div()
            .px(4)
            .py(4)
            .text_size(11.5)
            .text_color(t.dim)
            .child("No hay menú. Se lee de mods/herdr-pungitore/menu.json, en la carpeta del mod."),
        ];

    return v_flex()
      .id("herdr-pungitore-root")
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
