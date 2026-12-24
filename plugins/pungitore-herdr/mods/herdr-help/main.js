// The help panel.
//
// The fifth tab of the right-hand column, next to Modelos: a short guide that
// explains this setup from inside the window.
//
// The guide is a text file that travels inside this mod, in the mod's own
// folder, so it is on every machine — with or without a checkout of the
// repository. It is read again from time to time, so an edit to it is picked
// up without a restart of Herdr.
//
// The file is plain text: a heading and a paragraph per section, and a pair
// of closing lines after a line of dashes. The key bindings are not copied
// into it — Herdr's own help shows them, and a second copy would be a second
// truth about them.

import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { theme, appHome, checking, readTextFile } from "herdr";

// The guide's own name, in the mod's own folder.
const GUIDE = "guia.txt";

// Where the guide is read from: the mod's own folder, in Herdr's app home.
function guidePath() {
  return `${appHome()}/mods/herdr-help/${GUIDE}`;
}

// The guide, as it is read: the sections it holds, and the closing lines.
//
// A line starting with "#" opens a section and is its title. The lines that
// follow are its text, one paragraph per block of lines. A line of dashes
// ends the sections: what comes after it is the closing pair of lines.
export function parseGuide(text) {
  const sections = [];
  const footer = [];
  let current = null;
  let closing = false;
  let paragraph = [];

  const flush = () => {
    if (!paragraph.length) return;
    const line = paragraph.join(" ").trim();
    paragraph = [];
    if (!line) return;
    if (closing) footer.push(line);
    else if (current) current.paragraphs.push(line);
  };

  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line === "---") {
      flush();
      closing = true;
      continue;
    }
    const heading = /^#\s+(.*)$/.exec(line);
    if (heading && !closing) {
      flush();
      current = { title: heading[1].trim(), paragraphs: [] };
      sections.push(current);
      continue;
    }
    paragraph.push(line);
  }
  flush();

  return { sections, footer };
}

export default class Help extends View {
  init(_props, cx) {
    this.guide = null;
    if (checking()) return;
    this.load(cx);
    // The guide changes under us; the app's own data does not.
    cx.timer.every(10000, (cx) => this.load(cx));
  }

  async load(cx) {
    const text = await readTextFile(guidePath());
    const guide = text ? parseGuide(text) : null;
    this.guide = guide && guide.sections.length ? guide : null;
    cx.notify();
  }

  render() {
    const t = theme();
    const title = div().px(4).py(4).text_size(12.5).font_semibold().text_color(t.foreground).child("Ayuda");

    const body = this.guide
      ? [
          ...this.guide.sections.map((section, index) =>
            v_flex()
              .id(`help-section-${index}`)
              .w_full()
              .gap(2)
              .py(4)
              .child(div().text_size(11.5).font_semibold().text_color(t.foreground).child(section.title))
              .children(
                section.paragraphs.map((line) =>
                  div().w_full().text_size(11).text_color(t.dim).child(line),
                ),
              ),
          ),
          ...this.guide.footer.map((line) =>
            div().px(4).py(2).text_size(10.5).text_color(t.muted).child(line),
          ),
        ]
      : [
          div()
            .px(4)
            .py(4)
            .text_size(11.5)
            .text_color(t.dim)
            .child("No hay guía. Se lee de mods/herdr-help/guia.txt, en la carpeta del mod."),
        ];

    return v_flex()
      .id("herdr-help-root")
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
