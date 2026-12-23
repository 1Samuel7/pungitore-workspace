// The repository picker.
//
// The list of the person's own GitHub repositories, and the space one of them
// becomes: the checkout the machine already has is opened, the missing one is
// cloned into the Projects Root, and the space wears the repository's name.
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
import { props, theme, closeOverlay, openOverlay, run, exec, checking, spaces, machines, focused } from "herdr";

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

// What went wrong while opening one, said the same way.
const OPEN_FAILURES = {
  away: "Esa máquina no está conectada.",
  machine: "No se pudo hablar con esa máquina.",
  scan: "No se pudo saber dónde está el repositorio.",
  taken: (repo) => `La carpeta de ${repo.name} ya existe y no es un checkout de ese repositorio.`,
  clone: (repo) => `No se pudo clonar ${repo.name}.`,
};

// The name a repository may be given in a folder: the letters, the digits,
// the dot, the dash and the underscore. Nothing else, because the name goes
// into a shell command.
function safeName(name) {
  const text = String(name ?? "").trim();
  return /^[A-Za-z0-9._-]+$/.test(text) ? text : "";
}

// The name of a repository inside a remote URL: the last two segments of it,
// whatever the form of the URL — https, ssh, or the scp-like one.
function ownerAndName(url) {
  const text = String(url ?? "").trim().replace(/\.git$/i, "");
  const parts = text.split(/[/:]/).filter(Boolean);
  if (parts.length < 2) return null;
  return { owner: parts[parts.length - 2], name: parts[parts.length - 1] };
}

// The same name, said the way two URLs of one repository are compared.
function remoteName(url) {
  const pair = ownerAndName(url);
  return pair ? `${pair.owner}/${pair.name}`.toLowerCase() : "";
}

// Where the repositories are on a machine, and which of them are checked out
// there. The folder is not named after the repository — one machine holds
// `pungitore-workspace` in a folder called `PungitoreWorkspace` — so the
// checkout is found by its remote, not by the name of its folder (ADR-0040).
//
// One script answers all of it: the root of the projects, every checkout with
// its remote, and whether the folder this repository would land in is taken.
function scanScript(name) {
  return `
root="$HOME/Downloads/PROJECTS"
printf 'root\\t%s\\n' "$root"
for d in "$root"/*/; do
  [ -d "$d" ] || continue
  d="\${d%/}"
  u=$(git -C "$d" remote get-url origin 2>/dev/null)
  [ -n "$u" ] && printf 'repo\\t%s\\t%s\\n' "$d" "$u"
done
[ -e "$root/${name}" ] && printf 'taken\\t%s\\n' "$root/${name}"
exit 0
`;
}

// The list of the repositories, or the reason there is none. It is asked of
// the machine that runs Herdr, and of the destination machine when that one
// cannot answer (ADR-0038).
async function readRepos(machine) {
  let result = null;
  try {
    result = await exec("gh", GH_ARGS, machine ? { on: machine, timeout: 30000 } : { timeout: 30000 });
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
      url: r.url ?? "",
    }))
    // The newest first: the work I did lately is the work I am looking for.
    .sort((a, b) => String(b.pushedAt ?? "").localeCompare(String(a.pushedAt ?? "")));
  return { list };
}

// The months, as they are said here. The date is written by hand: the
// runtime of the app does not carry every locale, and `toLocaleDateString`
// answered with the American format whatever the locale asked for.
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// The day a repository was last pushed, said the short way.
function sayDate(iso) {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return `${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

export default class Repos extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    const p = props() ?? {};
    this.mode = p.mode ?? "list";
    // The machine the picker was opened for. The menu knows it; the space in
    // front knows it too, and it is the default (ADR-0038, ADR-0040).
    this.origin = p.machine ?? null;
    this.machine = p.machine === undefined ? this.frontMachine() : this.origin || null;
    this.search = InputState.new({ placeholder: "Buscar un repositorio…" });
    this.search.on("change", (_e, cx) => cx.notify());
    this.repos = [];
    this.failure = null;
    this.opening = null;
    this.error = null;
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
    let answer = await readRepos(null);
    // This machine could not answer: the machine that will hold the space
    // may know the list.
    if (answer.error && this.machine) {
      const other = await readRepos(this.machine);
      if (!other.error) answer = other;
    }
    this.repos = answer.list ?? [];
    this.failure = answer.error ?? null;
    this.loading = false;
    cx.notify();
  }

  // The machine of the space in front: where the work is happening now.
  frontMachine() {
    const here = focused()?.space ?? null;
    const space = spaces().find((s) => s.id === here) ?? spaces().find((s) => s.active);
    return space?.machine ?? null;
  }

  // Whether a machine can be asked at all.
  stateOf(machine) {
    if (!machine) return "ready";
    const found = machines().find((m) => m.name === machine);
    return found ? found.layout : "unavailable";
  }

  // Choose the machine the space will live on.
  pick(name, cx) {
    if (this.machine === name) return;
    this.machine = name;
    this.error = null;
    cx.notify();
    // The list is the person's own and it is the same on every machine: it
    // is only asked again when this machine could not answer.
    if (this.failure) this.load(cx);
  }

  // Where the repository is, or where it will be: the checkout the machine
  // already has, or a clone of it in the Projects Root.
  async place(repo, machine) {
    const name = safeName(repo.name);
    if (!name) return { error: "scan" };
    const where = machine ? { on: machine, timeout: 60000 } : { timeout: 60000 };
    let result = null;
    try {
      result = await exec("sh", ["-c", scanScript(name)], where);
    } catch {
      // The machine is away, or the shell could not be started.
      return { error: "machine" };
    }
    let root = null;
    let taken = null;
    const checkouts = [];
    for (const line of String(result.stdout ?? "").split("\n")) {
      const [kind, ...rest] = line.split("\t");
      if (kind === "root") root = rest.join("\t");
      else if (kind === "taken") taken = rest.join("\t");
      else if (kind === "repo") checkouts.push({ path: rest[0], url: rest[1] });
    }
    // The checkout of this repository, if this machine has one.
    const wanted = remoteName(repo.url);
    const found = checkouts.find((c) => remoteName(c.url) === wanted);
    if (found) return { folder: found.path };
    if (!root) return { error: "scan" };
    const target = `${root}/${name}`;
    // The folder is there and it is not this repository: a clone would fail.
    if (taken) return { error: "taken", folder: target };
    const pair = ownerAndName(repo.url);
    if (!pair) return { error: "scan" };
    let cloned = null;
    try {
      cloned = await exec(
        "gh",
        ["repo", "clone", `${pair.owner}/${pair.name}`, target],
        machine ? { on: machine, timeout: 600000 } : { timeout: 600000 },
      );
    } catch {
      return { error: "clone" };
    }
    if (cloned.code !== 0) return { error: "clone" };
    return { folder: target };
  }

  // The space that already holds this repository, if there is one. A second
  // space for a repository that is already open is a space nobody wanted.
  existing(folder, machine) {
    const want = machine ?? null;
    return spaces().find((s) => (s.machine ?? null) === want && s.folder === folder) ?? null;
  }

  // Open a repository as a space, on the machine that will hold it. With a
  // session, the space is born with one: `space.new` takes the name of its
  // first tab and the agent it runs.
  async open(repo, cx, withSession) {
    this.opening = repo.name;
    this.error = null;
    cx.notify();
    const machine = this.machine ?? null;
    if (this.stateOf(machine) === "unavailable") {
      this.opening = null;
      this.error = OPEN_FAILURES.away;
      cx.notify();
      return;
    }
    const where = await this.place(repo, machine);
    this.opening = null;
    if (where.error) {
      const said = OPEN_FAILURES[where.error];
      this.error = typeof said === "function" ? said(repo) : said;
      cx.notify();
      return;
    }
    const open = this.existing(where.folder, machine);
    if (open) {
      if (withSession) {
        run("tab.new", { name: "Claude", space: open.id, folder: where.folder, argv: ["claude"] });
      } else {
        run("space.select", { id: open.id });
      }
      cx.notify();
      closeOverlay(props().overlay);
      return;
    }
    const made = { name: repo.name, folder: where.folder, machine: machine ?? "" };
    if (withSession) {
      made.tab = "Claude";
      made.argv = ["claude"];
    }
    run("space.new", made);
    cx.notify();
    closeOverlay(props().overlay);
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
          run("space.new", { machine: this.origin ?? "" });
          closeOverlay(props().overlay);
        }),
      )
      .child(
        item("repo-github", "Desde GitHub…", "un repositorio de tu cuenta", () => {
          closeOverlay(props().overlay);
          openOverlay({
            mod: "herdr-repos",
            kind: "dialog",
            props: { mode: "list", machine: this.origin ?? "" },
            width: 560,
            height: 430,
          });
        }),
      );
  }

  // One repository: its name, its language, whether it is private, the day it
  // was last pushed, and the two verbs that open it.
  row(t, repo) {
    const busy = this.opening === repo.name;
    const verb = (id, label, primary, action) =>
      h_flex()
        .id(id)
        .px(8)
        .h(23)
        .flex_none()
        .items_center()
        .rounded(5)
        .border_1()
        .border_color(t.border)
        .bg(primary && !busy ? t.solid : t.chrome)
        .text_size(11)
        .text_color(primary && !busy ? t.solid_foreground : t.muted)
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          if (busy) return;
          action(cx);
        })
        .child(busy ? "Abriendo…" : label);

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
      .child(div().flex_none().text_size(10.5).text_color(t.dim).child(sayDate(repo.pushedAt)))
      .child(verb(`repo-open-${repo.name}`, "Abrir", true, (cx) => this.open(repo, cx, false)))
      .child(
        verb(`repo-session-${repo.name}`, "Con sesión", false, (cx) => this.open(repo, cx, true)),
      );
  }

  // The machines the space can be born on: this computer and the ones Herdr
  // knows.
  machineRow(t) {
    const pill = (name, label, available) =>
      h_flex()
        .id(`machine-${name ?? "local"}`)
        .px(8)
        .h(23)
        .flex_none()
        .items_center()
        .rounded(5)
        .border_1()
        .border_color(t.border)
        .bg(this.machine === name ? t.solid : t.chrome)
        .text_size(11)
        .text_color(this.machine === name ? t.solid_foreground : available ? t.muted : t.dim)
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          this.pick(name, cx);
        })
        .child(label);
    return h_flex()
      .gap(6)
      .items_center()
      .children(
        machines().map((m) => pill(m.name ?? null, m.name ?? "Este equipo", m.layout !== "unavailable")),
      );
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
      .child(this.machineRow(t))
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
      .when(
        this.error,
        (el) =>
          el.child(
            div()
              .text_size(11.5)
              .text_color(t.blocked)
              .child(this.error),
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
