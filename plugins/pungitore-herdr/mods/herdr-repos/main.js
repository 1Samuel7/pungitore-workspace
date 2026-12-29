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
import {
  props, theme, closeOverlay, openOverlay, run, exec, checking, spaces, machines, focused, appHome,
  home, pickFolder,
} from "herdr";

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
  scan: "No se pudo saber dónde está el repositorio.",
  "missing-gh": "No hay `gh` en esa máquina. Instálalo y vuelve a abrir.",
  "bad-request": "Ese nombre no es un nombre de repositorio.",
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
// there. The script that answers it lives in this mod's own folder, so the
// bridge and the dialog cannot disagree about where a repository lands
// (ADR-0040).
//
// The script is found in the app home of this machine, and in the app home of
// the other one — the setup is installed on both. It is run with bash, so the
// bit of executable does not matter.
const PLACE = "place.sh";
const REMOTE_PLACE =
  'for d in "${HERDR_APP_HOME:-}" "$HOME/.config/herdr-app"; do ' +
  '[ -n "$d" ] && [ -f "$d/mods/herdr-repos/place.sh" ] && ' +
  'exec bash "$d/mods/herdr-repos/place.sh" "$@"; done; exit 1';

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
    // The machine the picker was opened for. Three cases: no key at all means
    // "the machine in front", null means "this computer", and a name means
    // that machine (ADR-0038, ADR-0040).
    this.origin = p.machine === undefined ? undefined : p.machine ?? null;
    this.machine = this.origin === undefined ? this.frontMachine() : this.origin;
    this.search = InputState.new({ placeholder: "Buscar un repositorio…" });
    this.search.on("change", (_e, cx) => cx.notify());
    this.repos = [];
    this.failure = null;
    this.opening = null;
    this.cloning = null;
    // The clone that is running, and how far it has come (ADR-0061).
    this.progress = null;
    this.poller = null;
    // What the last opening did, said in a line at the bottom of the dialog.
    this.done = null;
    this.error = null;
    this.loading = true;
    // Under `herdr-app check` the mod is loaded for real, and a `gh` call
    // there would read the machine instead of the mod.
    if (checking()) {
      this.loading = false;
      return;
    }
    this.handle.focus();
    // The menu shows no list, so it spends nothing to read one.
    if (this.mode !== "list") return;
    // The keyboard goes to the search box: the person types the name without
    // clicking first.
    this.search.focus();
    cx.timer.after(600, () => this.search.focus());
    // The list is read in a task of its own: the read waits on a script, and
    // a context that does not last that long would stop it half-way
    // (ADR-0060).
    cx.spawn(async (cx) => this.load(cx));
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
    return space?.machine || null;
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
    // is only asked again when this machine could not answer. The read goes
    // on in a task of its own (ADR-0060).
    if (this.failure) cx.spawn(async (cx) => this.load(cx));
  }

  // The folders the open spaces of a machine sit in: a repository that is
  // already open somewhere is opened again, and not cloned a second time
  // (ADR-0042).
  candidates(machine) {
    const want = machine ?? null;
    return spaces()
      .filter((s) => (s.machine ?? null) === want)
      .map((s) => s.folder)
      .filter((f) => typeof f === "string" && f.startsWith("/"));
  }

  // The script that says where a repository is, run on the machine that will
  // hold the space — the same script the bridge runs, so the two cannot
  // disagree about where a repository lands (ADR-0040).
  //
  // `--find` looks and only looks; `--clone` clones into the projects root.
  // Two calls, so the dialog can say what it is doing: a lookup that answers
  // in a second, and a clone that takes as long as the repository is big.
  async script(args, machine, timeout) {
    const where = machine ? { on: machine, timeout } : { timeout };
    let result = null;
    try {
      result = machine
        ? await exec("sh", ["-c", REMOTE_PLACE, "sh", ...args], where)
        : await exec("bash", [`${appHome()}/mods/herdr-repos/${PLACE}`, ...args], where);
    } catch {
      // The machine could not be reached, or the shell could not be started.
      return { kind: "error", value: "unreachable" };
    }
    const [kind, ...rest] = String(result.stdout ?? "").split("\n")[0].split("\t");
    return { kind, value: rest.join("\t") };
  }

  // A plain command on the machine that will hold the space: the dialog
  // asks the clone how far it has come, and that is a command like any
  // other (ADR-0061).
  async shell(cmd, args, machine, timeout) {
    const where = machine ? { on: machine, timeout } : { timeout };
    try {
      return await exec(cmd, args, where);
    } catch {
      return null;
    }
  }

  // Where the repository is, or where it will be: the checkout the machine
  // already has, or a clone of it in the Projects Root.
  async place(repo, cx) {
    const name = safeName(repo.name);
    if (!name) return { error: "bad-request" };
    const pair = ownerAndName(repo.url);
    const wanted = pair ? `${pair.owner}/${pair.name}` : name;
    const machine = this.machine ?? null;
    const folders = this.candidates(machine);
    // Where is it? A lookup, not a clone: it answers in a second.
    const found = await this.script(["--find", wanted, ...folders], machine, 60000);
    if (found.kind === "folder") return { folder: found.value };
    if (found.kind === "taken") return { error: "taken", folder: found.value };
    if (found.kind === "error") {
      if (found.value === "missing-gh") return { error: "missing-gh" };
      if (found.value === "bad-request") return { error: "bad-request" };
      return { error: "scan" };
    }
    if (found.kind !== "missing") return { error: "scan" };
    // It is not here. Where it will land, and how big it is: the bar that
    // follows the clone needs both (ADR-0061).
    const where = await this.script(["--where", wanted], machine, 60000);
    if (where.kind !== "where") return { error: "scan" };
    const [target, total] = where.value.split("\t");
    // The clone runs in a task of its own, and the dialog watches how far it
    // has come while it runs: a clone of a big repository takes minutes
    // (ADR-0061).
    this.cloning = repo.name;
    this.progress = { bytes: 0, total: Number(total) || 0, pct: 0, since: Date.now() };
    cx.notify();
    this.poller?.cancel();
    this.poller = cx.timer.every(1200, (cx) => this.watchClone(cx, target, machine));
    const made = await this.script(["--clone", wanted], machine, 600000);
    this.poller?.cancel();
    this.poller = null;
    this.cloning = null;
    this.progress = null;
    cx.notify();
    if (made.kind === "folder") return { folder: made.value };
    if (made.kind === "error") {
      if (made.value === "missing-gh") return { error: "missing-gh" };
      if (made.value === "bad-request") return { error: "bad-request" };
      return { error: "clone" };
    }
    return { error: "clone" };
  }

  // How far the clone has come: the size of what it has written, against the
  // size of the repository, which GitHub reports (ADR-0061).
  async watchClone(cx, target, machine) {
    if (!this.cloning) return;
    const size = await this.shell("du", ["-sb", `${target}/.git`], machine, 20000);
    const bytes = Number(String(size?.stdout ?? "").split(/\s+/)[0]) || 0;
    const total = this.progress?.total ?? 0;
    const pct = total > 0 ? Math.min(100, Math.round((bytes * 100) / total)) : 0;
    this.progress = { ...(this.progress ?? {}), bytes, pct };
    cx.notify();
  }

  // The space that already holds this repository, if there is one. A second
  // space for a repository that is already open is a space nobody wanted.
  // A space sitting inside the checkout counts too: it is the same
  // repository, seen from further in.
  existing(folder, machine) {
    const want = machine ?? null;
    const inside = (f) => f === folder || f.startsWith(`${folder}/`);
    return (
      spaces().find((s) => (s.machine ?? null) === want && s.folder && inside(s.folder)) ?? null
    );
  }

  // Open a repository as a space, on the machine that will hold it. With a
  // session, the space is born with one: `space.new` takes the name of its
  // first tab and the agent it runs.
  async open(repo, cx, withSession) {
    // One repository at a time: two clicks would clone it twice.
    if (this.opening) return;
    this.opening = repo.name;
    this.error = null;
    this.done = null;
    cx.notify();
    const machine = this.machine ?? null;
    if (this.stateOf(machine) === "unavailable") {
      this.opening = null;
      this.error = OPEN_FAILURES.away;
      cx.notify();
      return;
    }
    const where = await this.place(repo, cx);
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
        run("tab.new", { name: "Claude", space: open.id, folder: open.folder, argv: ["claude"] });
      } else {
        run("space.select", { id: open.id });
      }
      this.done = `Listo: ${repo.name} ya estaba abierto`;
      cx.notify();
      return;
    }
    const made = { name: repo.name, folder: where.folder, machine: machine ?? "" };
    if (withSession) {
      made.tab = "Claude";
      made.argv = ["claude"];
    }
    run("space.new", made);
    // The dialog stays open and says what it did: the space may be on the
    // other machine, where the person is not looking (ADR-0061).
    this.done = `Listo: ${repo.name} abierto en ${machine ? machine : "esta máquina"}`;
    cx.notify();
  }

  // The three ways a space is born: an empty one in the home of the machine,
  // one in a folder the person picks, and one made of a repository of their
  // own (ADR-0058).
  //
  // The machine: when the plus was the header's, no machine is said at all —
  // the space is born on the machine in front, as it did before. When the
  // plus was a machine's, that machine is said.
  menu(t) {
    // The machine the space will live on: the one the menu was opened for, or
    // the one in front when the plus was the header's.
    const target = this.origin === undefined ? this.frontMachine() : this.origin;
    // The picker of the system opens folders of this computer only, so the
    // folder row is dimmed when the space is asked for on another machine.
    const here = !target;

    const item = (id, label, hint, glyph, action, dimmed = false) =>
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
          if (dimmed) return;
          // A task of its own: the folder picker waits for the person, and
          // a click's context does not last that long (ADR-0060).
          cx.spawn(async (cx) => action(cx));
        })
        .child(
          svg(`mods/workspace-chrome/${glyph}.svg`)
            .size(14)
            .flex_none()
            .text_color(dimmed ? t.dim : t.muted),
        )
        .child(
          v_flex()
            .flex_1()
            .min_w(0)
            .gap(1)
            .child(div().text_size(12.5).text_color(dimmed ? t.dim : t.foreground).child(label))
            .child(div().text_size(10.5).text_color(t.dim).child(hint)),
        );

    return v_flex()
      .id("herdr-repos-menu")
      .track_focus(this.handle)
      .w(260)
      .p(6)
      .gap(2)
      .rounded(8)
      .bg(t.popover)
      .border_1()
      .border_color(t.border)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(props().overlay);
        cx.stop_propagation();
      })
      .child(
        item("repo-empty", "Espacio vacío", "un espacio en tu carpeta personal", "plus", () => {
          // The home of the machine the space is born on: this computer's
          // home, or the other one's — where its own terminals start when no
          // folder is said.
          run("space.new", target ? { machine: target } : { machine: "", folder: home() });
          closeOverlay(props().overlay);
        }),
      )
      .child(
        item(
          "repo-folder",
          "Espacio en carpeta…",
          here ? "eliges la carpeta" : "solo en esta máquina",
          "folder-plus",
          async () => {
            // The picker is a task of its own too: it waits for the person
            // (ADR-0060).
            const folder = await pickFolder({ prompt: "Abrir" });
            // The person closed the picker: nothing is made.
            if (!folder) return;
            run("space.new", { machine: "", folder });
            closeOverlay(props().overlay);
          },
          !here,
        ),
      )
      .child(
        item("repo-github", "Desde GitHub…", "un repositorio de tu cuenta", "git-branch", () => {
          closeOverlay(props().overlay);
          openOverlay({
            mod: "herdr-repos",
            kind: "dialog",
            props: {
              mode: "list",
              ...(this.origin === undefined ? {} : { machine: this.origin ?? null }),
            },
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
    // A repository that is not here yet is cloned, and the clone takes as
    // long as the repository is big: the verb says which of the two it is
    // doing.
    const cloning = this.cloning === repo.name;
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
          // The work goes on in a task of its own. A click's context is
          // good while the click lasts, and this work waits on a script:
          // keeping that context would stop the work in the middle of it
          // (ADR-0060).
          cx.spawn(async (cx) => action(cx));
        })
        .child(cloning ? "Clonando…" : busy ? "Abriendo…" : label);

    const line = h_flex()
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
    // A clone that is running says how far it has come, under its row: a
    // clone of a big repository takes minutes, and a frozen word says
    // nothing (ADR-0061).
    if (!cloning) return line;
    return v_flex().gap(4).child(line).child(this.bar(t));
  }

  // The bar that follows a clone: how much of the repository has been
  // written. When the repository is small there is nothing to show — it is
  // over before the bar is drawn — so the seconds go by instead.
  bar(t) {
    const p = this.progress ?? { bytes: 0, total: 0, pct: 0, since: Date.now() };
    const big = p.total >= 1048576;
    const pct = Math.max(0, Math.min(100, p.pct || 0));
    const said = big
      ? `${pct}%`
      : `${Math.max(0, Math.round((Date.now() - (p.since ?? Date.now())) / 1000))} s`;
    const track = h_flex()
      .id("repo-progress")
      .h(4)
      .w(140)
      .rounded(2)
      .overflow_hidden()
      .bg(t.chrome)
      .child(div().h_full().flex_grow(big ? pct : 100).bg(t.solid))
      .child(div().h_full().flex_grow(big ? Math.max(1, 100 - pct) : 1).bg(t.chrome));
    return h_flex()
      .gap(8)
      .items_center()
      .px(9)
      .child(track)
      .child(div().text_size(10.5).text_color(t.dim).child(said));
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
      // What the last opening did: the dialog says it, and waits to be
      // closed, because the space may be on the other machine (ADR-0061).
      .when(
        this.done,
        (el) =>
          el.child(
            div()
              .text_size(11.5)
              .text_color(t.done)
              .child(this.done),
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
