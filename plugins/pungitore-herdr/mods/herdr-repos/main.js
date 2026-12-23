// The repository picker.
//
// The list of the person's own GitHub repositories, and the space one of them
// becomes: cloned where it is missing, opened where it is not, on the
// machine the person chooses.
//
// The list is read with `gh`, on the machine that runs Herdr, because that is
// where the credential already is and both machines are authenticated as the
// same account (ADR-0038).
//
// Two ways in, told apart by the props the overlay was opened with:
//   * "menu" — the two verbs of the sidebar's plus: an empty space, and a
//     space from GitHub (ADR-0039).
//   * "list" — the repositories themselves.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { props, theme, closeOverlay, openOverlay, run, exec, checking } from "herdr";

// The list, as `gh` answers it: the name, whether it is private, the
// language and the last push. The last push is what the list is ordered by.
const GH_ARGS = [
  "repo", "list",
  "--json", "name,visibility,primaryLanguage,pushedAt,url",
  "--limit", "100",
];

// What went wrong, in a sentence the person can act on. A stack is not an
// answer to "why is the list empty".
const FAILURES = {
  missing: "No hay `gh` en esta máquina. Instálalo y vuelve a abrir.",
  auth: "`gh` no está autenticado en esta máquina: corre `gh auth login`.",
  failed: "No se pudo leer la lista de repositorios.",
};

// The list of the repositories, or the reason there is none.
async function readRepos() {
  let result = null;
  try {
    result = await exec("gh", GH_ARGS, { timeout: 30000 });
  } catch (err) {
    const text = String(err?.message ?? err ?? "");
    return { error: /enoent|not found|no such file/i.test(text) ? "missing" : "failed" };
  }
  if (result.code !== 0) {
    const stderr = String(result.stderr ?? "");
    return { error: /auth|login|credential|token/i.test(stderr) ? "auth" : "failed" };
  }
  let parsed = null;
  try {
    parsed = JSON.parse(result.stdout || "[]");
  } catch {
    return { error: "failed" };
  }
  const list = (Array.isArray(parsed) ? parsed : [])
    .filter((r) => r && typeof r.name === "string" && r.name)
    .map((r) => ({
      name: r.name,
      visibility: r.visibility === "PRIVATE" ? "privado" : "público",
      language: r.primaryLanguage?.name ?? null,
      pushedAt: r.pushedAt ?? null,
    }))
    // The newest first: the work I did lately is the work I am looking for.
    .sort((a, b) => String(b.pushedAt ?? "").localeCompare(String(a.pushedAt ?? "")));
  return { list };
}

// The day a repository was last pushed, said the short way.
function sayDate(iso) {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleDateString("es", { day: "numeric", month: "short" });
}

export default class Repos extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    const p = props() ?? {};
    this.mode = p.mode ?? "list";
    this.machine = p.machine ?? null;
    this.search = InputState.new({ placeholder: "Buscar un repositorio…" });
    this.search.on("change", (_e, cx) => cx.notify());
    this.repos = [];
    this.failure = null;
    this.loading = true;
    // Under `herdr-app check` the mod is loaded for real, and a `gh` call
    // there would read the machine instead of the mod.
    if (checking()) {
      this.loading = false;
      return;
    }
    this.load(cx);
  }

  async load(cx) {
    const answer = await readRepos();
    this.repos = answer.list ?? [];
    this.failure = answer.error ?? null;
    this.loading = false;
    cx.notify();
  }

  // The two verbs of the sidebar's plus: an empty space, as today, and a
  // space from GitHub.
  menu(t) {
    const item = (id, label, hint, action) =>
      h_flex()
        .id(id)
        .px(9)
        .py(7)
        .gap(8)
        .items_center()
        .rounded(6)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          action(cx);
        })
        .child(svg("mods/workspace-chrome/git-branch.svg").size(14).flex_none().text_color(t.muted))
        .child(
          v_flex()
            .flex_1()
            .min_w(0)
            .gap(1)
            .child(div().text_size(12.5).text_color(t.foreground).child(label))
            .child(div().text_size(10.5).text_color(t.dim).child(hint)),
        );

    return v_flex()
      .id("herdr-repos-menu")
      .w(260)
      .p(6)
      .gap(2)
      .rounded(8)
      .bg(t.popover)
      .border_1()
      .border_color(t.border)
      .child(
        item("repo-empty", "Espacio vacío", "un espacio sin repositorio", () => {
          run("space.new", { machine: this.machine ?? "" });
          closeOverlay(props().overlay);
        }),
      )
      .child(
        item("repo-github", "Desde GitHub…", "un repositorio de tu cuenta", () => {
          closeOverlay(props().overlay);
          openOverlay({
            mod: "herdr-repos",
            kind: "dialog",
            props: { mode: "list", machine: this.machine },
            width: 560,
            height: 430,
          });
        }),
      );
  }

  // One repository: its name, its language, whether it is private and when
  // it was last pushed.
  row(t, repo) {
    return h_flex()
      .id(`repo-${repo.name}`)
      .px(9)
      .py(6)
      .gap(10)
      .items_center()
      .rounded(6)
      .hover((s) => s.bg(t.hover))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.foreground).child(repo.name))
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(repo.language ?? "—"))
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(repo.visibility))
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(sayDate(repo.pushedAt)));
  }

  // The list of the repositories, with a search box over it.
  list(t) {
    const needle = String(this.search.value() ?? "").trim().toLowerCase();
    const shown = this.repos.filter((r) => !needle || r.name.toLowerCase().includes(needle));

    const body = this.loading
      ? [div().text_size(11.5).text_color(t.dim).child("Buscando tus repositorios…")]
      : this.failure
        ? [div().text_size(11.5).text_color(t.dim).child(FAILURES[this.failure] ?? FAILURES.failed)]
        : !shown.length
          ? [
              div()
                .text_size(11.5)
                .text_color(t.dim)
                .child(needle ? "Ningún repositorio con ese nombre." : "No hay repositorios."),
            ]
          : shown.map((r) => this.row(t, r));

    return v_flex()
      .id("herdr-repos")
      .track_focus(this.handle)
      .size_full()
      .min_h(0)
      .p(14)
      .gap(10)
      .bg(t.popover)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(props().overlay);
        cx.stop_propagation();
      })
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child("Repos"))
          .child(div().flex_1())
          .child(div().text_size(11).text_color(t.dim).child("Esc para cerrar")),
      )
      .child(
        h_flex()
          .gap(8)
          .items_center()
          .child(
            Input.new(this.search)
              .flex_1()
              .h(30)
              .px(9)
              .rounded(8)
              .border_1()
              .border_color(t.input)
              .bg(t.background),
          )
          .child(
            div()
              .flex_none()
              .text_size(10.5)
              .text_color(t.dim)
              .child(this.repos.length === 1 ? "1 repositorio" : `${this.repos.length} repositorios`),
          ),
      )
      .child(v_flex().flex_1().min_h(0).overflow_y_scrollbar().gap(2).children(body));
  }

  render() {
    const t = theme();
    if (this.mode === "menu") return this.menu(t);
    return this.list(t);
  }
}
