import type { AppAddress, FolderLook, ManagedApp, ScanEvent } from "@graview/hub/runtime";
import type { GraverseClient } from "./client.js";

/*
 * APPS ON THIS MACHINE (Graview HQ feature:f-hub-manages-its-apps).
 *
 * The quiet end of the index: the apps registered with the hub and each
 * checkout of them, to remove one or make another current; a folder to add,
 * looked at first so the address it lands at is said before anything is
 * written; and "Find Graview apps on this machine", a scan that lists what
 * it finds as it walks, each added with one press. Looking and scanning
 * read manifests alone; adding is what runs an app's declaration, on the
 * hub, and only when a person presses for it.
 *
 * The panel is made once and kept: the index around it is drawn again on
 * every change, and a folder half typed here is never lost to that. Its
 * head is drawn with the page; this, its body, is fetched the first time a
 * person opens it.
 */

export interface ManageOptions {
  readonly client: GraverseClient;
  /** The apps registered changed: the page asks the hub again. */
  readonly changed: () => Promise<void> | void;
  /** Whether apps are shown by their project's folder rather than their own names: only what is shown, never an address. */
  readonly byFolder?: () => boolean;
}

export interface Manage {
  /** Shows the panel's body, the keyboard sent to its folder box when `focus`. */
  show(focus: boolean): void;
  hide(): void;
  /** Asks the hub for its apps again. */
  refresh(): Promise<void>;
  /** Draws what it shows again, as it is: the apps shown by another name. */
  redraw(): void;
  destroy(): void;
}

/** The panel's body's look, put in the page with it: none of it is fetched before the panel is opened. */
const MANAGE_STYLE = `
.gv-manage h4{margin:20px 0 4px;font:500 0.75rem/1.3 var(--gv-sans);color:var(--gv-dim)}
.gv-field{display:block;margin:8px 0 2px}
.gv-field>span{display:block;font-size:0.75rem;color:var(--gv-faint)}
.gv-field small{font-size:inherit;color:var(--gv-faint);opacity:.8}
.gv-field input{width:100%;padding:6px 2px;background:none;border:0;border-bottom:1px solid var(--gv-hair);border-radius:0;color:var(--gv-ink);font:400 0.8125rem/1.3 var(--gv-mono)}
.gv-field input::placeholder{color:var(--gv-faint)}
.gv-field input:focus{outline:none;border-bottom-color:rgba(200,212,245,.7)}
.gv-check{display:flex;gap:8px;align-items:center;margin:8px 0;color:#c8cfdd;font-size:0.8125rem}
.gv-look{margin:6px 0;color:var(--gv-dim);font-size:0.75rem;line-height:1.45;overflow-wrap:anywhere}
.gv-look:empty{display:none}
.gv-look b{color:var(--gv-ink);font-weight:500}
.gv-ask:disabled{opacity:.4;cursor:default}
.gv-quiet{display:block;margin:4px 0;color:var(--gv-faint);font-size:0.75rem;line-height:1.45;overflow-wrap:anywhere}
.gv-manage-said{margin:8px 0;color:#ecd6a8;font-size:0.8125rem;line-height:1.45;overflow-wrap:anywhere}
.gv-manage-said:empty{display:none}
.gv-manage ul{list-style:none;margin:0;padding:0}
.gv-managed>ul>li{padding:8px 0;border-bottom:1px solid var(--gv-hair)}
.gv-managed-name .t,.gv-found-what .t{color:var(--gv-ink)}
.gv-manage code{font:0.6875rem var(--gv-mono);color:var(--gv-dim);margin-left:4px;overflow-wrap:anywhere}
.gv-checkouts li{display:flex;flex-wrap:wrap;gap:2px 12px;align-items:baseline;justify-content:space-between;padding:3px 0 0}
.gv-path{display:block;font:0.6875rem/1.4 var(--gv-mono);color:var(--gv-faint);overflow-wrap:anywhere;min-width:0}
.gv-path i{font-style:normal;color:var(--gv-dim)}
.gv-path b{font-weight:400;color:var(--gv-warm-ink)}
.gv-scan-go{display:flex;gap:16px;align-items:baseline}
.gv-scan-progress{margin:8px 0 2px;color:var(--gv-dim);font-size:0.75rem;line-height:1.45;overflow-wrap:anywhere}
.gv-scan-progress:empty{display:none}
.gv-found li{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;padding:8px 0;border-bottom:1px solid var(--gv-hair)}
.gv-found-what{flex:1 1 100%;min-width:0}
.gv-found .gv-ask{margin-top:0}
.gv-added{display:inline;margin:0}
.gv-also{margin:4px 0 0;color:var(--gv-faint);font-size:0.75rem}
.gv-also summary{cursor:pointer;width:max-content;max-width:100%}
.gv-also summary:focus-visible{outline:1px solid rgba(200,212,245,.7);outline-offset:2px}
.gv-also ul{margin:2px 0 0 14px}
.gv-found .gv-also li{display:block;padding:2px 0;border:0}
@media (max-width:720px){.gv-field input{font-size:1rem}}
`;

/** "1 folder", "3 folders": said here, so this part, fetched later, shares no chunk with the page. */
const counted = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (html) node.innerHTML = html;
  return node;
}

/** Fills the panel `element`, which holds its heading and the button that opens it, with its body. */
export function mountManage(element: HTMLElement, options: ManageOptions): Manage {
  const { client } = options;
  if (!document.getElementById("gv-manage-style")) document.head.append(el("style", { id: "gv-manage-style" }, MANAGE_STYLE));
  element.insertAdjacentHTML(
    "beforeend",
    `<div class="gv-manage-body" id="gv-manage-body" hidden>
      <p class="gv-manage-said" role="status" aria-live="polite" data-testid="manage-said"></p>
      <div class="gv-managed" data-testid="managed"></div>
      <form class="gv-add" data-testid="add">
        <h4>Add a folder</h4>
        <label class="gv-field"><span>Its folder</span><input type="text" name="path" data-key="manage-path" placeholder="~/projects/my-app" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
        <p class="gv-look" data-testid="look" aria-live="polite"></p>
        <label class="gv-field" hidden data-part="space"><span>Its space</span><input type="text" name="space" data-key="manage-space" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
        <label class="gv-check" hidden data-part="same"><input type="checkbox" name="same" data-key="manage-same"> It is a copy of the same app</label>
        <button type="submit" class="gv-ask" data-key="manage-add" disabled>Add</button>
      </form>
      <form class="gv-scan" data-testid="scan">
        <h4>Find Graview apps on this machine</h4>
        <label class="gv-field"><span>Where to look <small>(several, with commas)</small></span><input type="text" name="roots" data-key="scan-roots" value="~" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
        <p class="gv-quiet">Six folders deep, past node_modules, hidden folders and build output. It reads each folder's package.json and app.json, and runs nothing.</p>
        <div class="gv-scan-go"><button type="submit" class="gv-ask" data-key="scan-go">Find apps</button><button type="button" class="gv-act" data-key="scan-cancel" hidden>Cancel</button></div>
        <p class="gv-scan-progress" data-testid="scan-progress" aria-live="polite"></p>
        <ul class="gv-found" data-testid="found"></ul>
      </form>
    </div>`,
  );
  const $ = <T extends Element>(selector: string) => element.querySelector(selector) as T;
  const body = $<HTMLElement>(".gv-manage-body");
  const status = $<HTMLElement>(".gv-manage-said");
  const managed = $<HTMLElement>(".gv-managed");
  const addForm = $<HTMLFormElement>(".gv-add");
  const pathInput = $<HTMLInputElement>("[data-key='manage-path']");
  const lookLine = $<HTMLElement>(".gv-look");
  const spacePart = $<HTMLElement>("[data-part='space']");
  const spaceInput = $<HTMLInputElement>("[data-key='manage-space']");
  const samePart = $<HTMLElement>("[data-part='same']");
  const sameInput = $<HTMLInputElement>("[data-key='manage-same']");
  const addButton = $<HTMLButtonElement>("[data-key='manage-add']");
  const scanForm = $<HTMLFormElement>(".gv-scan");
  const rootsInput = $<HTMLInputElement>("[data-key='scan-roots']");
  const scanGo = $<HTMLButtonElement>("[data-key='scan-go']");
  const scanCancel = $<HTMLButtonElement>("[data-key='scan-cancel']");
  const progress = $<HTMLElement>(".gv-scan-progress");
  const foundList = $<HTMLElement>(".gv-found");

  let apps: readonly ManagedApp[] = [];
  let home: string | undefined;
  let look: FolderLook | null = null;
  let looking: AbortController | null = null;
  let lookTimer: ReturnType<typeof setTimeout> | undefined;
  let scanning: AbortController | null = null;
  let found: FolderLook[] = [];
  let busy = false;
  let destroyed = false;

  /** An app's name as the panel shows it: its project's folder when the page's switch says so. */
  const nameOf = (one: { readonly name?: string; readonly folder?: string }, fallback: string): string => (options.byFolder?.() && one.folder ? one.folder : (one.name ?? fallback));

  /** A folder as a person reads it: ~/… under their home. */
  const shown = (path: string) => (home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path);
  const say = (text: string) => {
    status.textContent = text;
  };

  /** What adding a folder looked at does, in the page's own words, its folders written short. */
  const lookWords = (one: FolderLook): string =>
    one.registered
      ? `Registered already, as ${one.registered}.`
      : one.beside
        ? one.beside.sharesHistory
          ? `Another checkout of ${one.address}: it is added beside the one at ${shown(one.beside.path)}, which stays current.`
          : `It also says ${one.address}, but shares no history with the one at ${shown(one.beside.path)}: add it only if it is a copy of the same app.`
        : !one.declared && one.kind === "code" && !one.built
          ? `Not built yet, so it lands at ${one.address} until it is built and added again.`
          : one.declared
            ? `Lands at ${one.address}.`
            : `It declares no address, so it lands at ${one.address}.`;

  /** Keeps the keyboard where it was across a part drawn again: on the same control, or on the next sensible one. */
  function keeping(draw: () => void, fallback: () => HTMLElement | null): void {
    const active = document.activeElement as HTMLElement | null;
    const key = active && element.contains(active) ? active.dataset["key"] : undefined;
    draw();
    if (key === undefined || (active && active.isConnected)) return;
    (element.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`) ?? fallback())?.focus();
  }

  /* ── the apps registered ──────────────────────────────────────────── */

  function drawManaged(): void {
    managed.innerHTML = "";
    if (apps.length === 0) {
      managed.append(el("p", { class: "gv-quiet" }, "None yet: add a folder, or find the apps on this machine."));
      return;
    }
    const ul = el("ul");
    for (const app of apps) {
      const name = nameOf(app, app.address);
      const li = el("li", { class: "gv-managed-app", "data-address": app.address });
      li.append(el("div", { class: "gv-managed-name" }, `<span class="t">${esc(name)}</span> <code>${esc(app.address)}</code>`));
      const several = app.checkouts.length > 1;
      const checkouts = el("ul", { class: "gv-checkouts" });
      for (const checkout of app.checkouts) {
        const item = el("li", { "data-path": checkout.path });
        item.append(el("span", { class: "gv-path", title: checkout.path }, `${esc(shown(checkout.path))}${checkout.branch ? ` <i>${esc(checkout.branch)}</i>` : ""}${several && checkout.current ? ` <b>current</b>` : ""}`));
        const acts = el("span", { class: "gv-acts" });
        if (several && !checkout.current) {
          const use = el("button", { type: "button", class: "gv-act", "data-key": `use:${checkout.path}`, "aria-label": `Make ${shown(checkout.path)} the current checkout of ${name}` }, "Make current");
          use.addEventListener("click", () => void act(() => client.use(checkout.path), `use:${checkout.path}`));
          acts.append(use);
        }
        const remove = el(
          "button",
          { type: "button", class: "gv-act", "data-key": `remove:${checkout.path}`, "aria-label": several ? `Remove the checkout ${shown(checkout.path)} of ${name}` : `Remove ${name} from the hub` },
          several ? "Remove this checkout" : "Remove",
        );
        remove.addEventListener("click", () => void act(() => client.remove({ path: checkout.path }), `remove:${checkout.path}`));
        acts.append(remove);
        item.append(acts);
        checkouts.append(item);
      }
      li.append(checkouts);
      if (several) {
        const all = el("button", { type: "button", class: "gv-act", "data-key": `remove-app:${app.address}`, "aria-label": `Remove ${name} and every checkout of it from the hub` }, "Remove the app");
        all.addEventListener("click", () => void act(() => client.remove({ address: app.address }), `remove-app:${app.address}`));
        li.append(all);
      }
      ul.append(li);
    }
    managed.append(ul);
  }

  /** A change pressed for: said when it is done, the apps asked for again, and the page told. */
  async function act(run: () => Promise<{ readonly ok: boolean; readonly said: string }>, key: string): Promise<boolean> {
    if (busy) return false;
    busy = true;
    element.setAttribute("aria-busy", "true");
    try {
      const done = await run();
      say(done.said);
      if (done.ok) {
        await refresh(key);
        await options.changed();
      }
      return done.ok;
    } finally {
      busy = false;
      element.removeAttribute("aria-busy");
    }
  }

  async function refresh(after?: string): Promise<void> {
    const answer = await client.apps();
    if (destroyed) return;
    if ("refused" in answer) {
      say(answer.refused);
      return;
    }
    apps = answer.apps;
    home = answer.home ?? home;
    // What was found is said again against what is registered now.
    const registered = new Map(apps.flatMap((app) => app.checkouts.map((checkout) => [checkout.path, app.address] as const)));
    const marked = <T extends { readonly path: string; readonly registered?: AppAddress }>({ registered: _was, ...one }: T): T => (registered.has(one.path) ? ({ ...one, registered: registered.get(one.path)! } as T) : (one as T));
    found = found.map((one) => {
      const app = marked(one);
      return app.checkouts ? { ...app, checkouts: app.checkouts.map(marked) } : app;
    });
    keeping(
      () => {
        drawManaged();
        drawFound();
      },
      // The control pressed is gone with what it removed: the keyboard goes to the panel's heading of what is registered, or the folder box.
      () => (after?.startsWith("found-") ? foundList.querySelector<HTMLElement>("button") ?? rootsInput : (managed.querySelector<HTMLElement>("button.gv-act") ?? pathInput)),
    );
  }

  /* ── a folder, looked at, then added ──────────────────────────────── */

  /** Draws what the folder looked like; while a look is pending (`said` is "Looking…"), the boxes stay as they are, so the one being typed in is never hidden from under the keyboard. */
  function drawLook(said?: string, pending = false): void {
    const shownLook = look;
    const needsSame = !!shownLook && shownLook.beside !== undefined && !shownLook.beside.sharesHistory && shownLook.registered === undefined;
    if (!pending) {
      spacePart.hidden = !shownLook || shownLook.declared || shownLook.registered !== undefined;
      samePart.hidden = !needsSame;
      if (!needsSame) sameInput.checked = false;
    }
    if (said !== undefined) lookLine.innerHTML = esc(said);
    else if (!shownLook) lookLine.innerHTML = "";
    else lookLine.innerHTML = `${shownLook.name ? `<b>${esc(shownLook.name)}</b>, ` : ""}${shownLook.kind === "code" ? "an app in code" : "a document app"}. ${esc(lookWords(shownLook))}${!shownLook.declared && !shownLook.registered ? " Choose another space below if you like." : ""}`;
    lookLine.dataset["address"] = shownLook?.address ?? "";
    addButton.disabled = !shownLook || shownLook.registered !== undefined || (needsSame && !sameInput.checked) || busy;
    addButton.textContent = shownLook && !shownLook.registered ? `Add at ${shownLook.address}` : "Add";
  }

  function lookSoon(): void {
    clearTimeout(lookTimer);
    looking?.abort();
    look = null;
    const path = pathInput.value.trim();
    if (!path) {
      drawLook();
      return;
    }
    drawLook("Looking…", true);
    lookTimer = setTimeout(() => {
      const control = new AbortController();
      looking = control;
      const space = spaceInput.value.trim();
      void client.look(path, { ...(space ? { space } : {}), signal: control.signal }).then(
        (answer) => {
          if (control.signal.aborted || destroyed) return;
          looking = null;
          if ("refused" in answer) {
            look = null;
            drawLook(answer.refused);
            return;
          }
          look = answer;
          // The space it would land in, offered to change, unless a person has written one.
          if (!answer.declared && !spaceInput.value.trim() && answer.space) spaceInput.placeholder = answer.space;
          drawLook();
        },
        () => {},
      );
    }, 220);
  }

  pathInput.addEventListener("input", () => {
    spaceInput.value = "";
    spaceInput.placeholder = "";
    lookSoon();
  });
  spaceInput.addEventListener("input", lookSoon);
  sameInput.addEventListener("change", () => drawLook());
  addForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const chosen = look;
    if (!chosen || addButton.disabled) return;
    say(`Adding ${chosen.address}: the hub reads its declaration…`);
    const space = spaceInput.value.trim();
    void act(() => client.add(chosen.path, { ...(!chosen.declared && space ? { space } : {}), ...(sameInput.checked ? { sameApp: true } : {}) }), "manage-add").then((ok) => {
      if (ok) {
        pathInput.value = "";
        spaceInput.value = "";
        spaceInput.placeholder = "";
        look = null;
        drawLook();
        pathInput.focus();
      }
    });
  });

  /* ── a scan ───────────────────────────────────────────────────────── */

  function drawFound(): void {
    // A list of other checkouts a person opened stays open as the list is drawn again.
    const opened = new Set([...foundList.querySelectorAll<HTMLDetailsElement>("details[open]")].map((one) => one.closest("li")?.dataset["path"]));
    foundList.innerHTML = "";
    // Those not registered first, then by address.
    const ordered = [...found].sort((a, b) => Number(a.registered !== undefined) - Number(b.registered !== undefined) || a.address.localeCompare(b.address) || a.path.localeCompare(b.path));
    for (const app of ordered) {
      const li = el("li", { "data-path": app.path, "data-address": app.address, ...(app.registered ? { "data-registered": app.registered } : {}) });
      const note = app.registered ? "" : !app.declared || app.beside || (app.kind === "code" && !app.built) ? `<span class="gv-quiet">${esc(lookWords(app))}</span>` : "";
      const others = app.checkouts ?? [];
      const branch = (one: { readonly branch?: string }) => (one.branch ? ` <i>${esc(one.branch)}</i>` : "");
      const scratch = app.scratch ? `<span class="gv-quiet" data-scratch>${esc(app.scratch)}</span>` : "";
      const also =
        others.length > 0
          ? `<details class="gv-also" data-testid="found-also"><summary data-key="found-also:${esc(app.path)}">Also in ${others.length === 1 ? "1 other checkout" : `${others.length.toLocaleString("en-US")} other checkouts`}</summary><ul>${others
              .map((one) => `<li><span class="gv-path" title="${esc(one.path)}">${esc(shown(one.path))}${branch(one)}${one.worktree ? " <i>worktree</i>" : ""}${one.registered ? " <i>registered</i>" : ""}${one.scratch ? " <i>scratch</i>" : ""}</span></li>`)
              .join("")}</ul></details>`
          : "";
      li.append(el("div", { class: "gv-found-what" }, `<span class="t">${esc(nameOf(app, app.path.split("/").pop() ?? app.path))}</span> <code>${esc(app.address)}</code><span class="gv-path" title="${esc(app.path)}">${esc(shown(app.path))}${branch(app)}</span>${note}${scratch}${also}`));
      if (app.registered) li.append(el("span", { class: "gv-quiet gv-added" }, "Registered"));
      else {
        const copy = app.beside !== undefined && !app.beside.sharesHistory;
        const add = el("button", { type: "button", class: "gv-ask", "data-key": `found-add:${app.path}`, "aria-label": `Add ${nameOf(app, shown(app.path))} at ${app.address}${copy ? ", as a copy of the same app" : ""}` }, copy ? "Add as a copy" : "Add");
        add.addEventListener("click", () => {
          say(`Adding ${app.address}: the hub reads its declaration…`);
          void act(() => client.add(app.path, copy ? { sameApp: true } : {}), `found-add:${app.path}`);
        });
        li.append(add);
        if (!app.declared) {
          const space = el("button", { type: "button", class: "gv-act", "data-key": `found-space:${app.path}`, "aria-label": `Choose the space ${nameOf(app, shown(app.path))} lands in` }, "Choose its space");
          space.addEventListener("click", () => {
            pathInput.value = app.path;
            spaceInput.value = "";
            lookSoon();
            spacePart.hidden = false;
            spaceInput.focus();
          });
          li.append(space);
        }
      }
      if (opened.has(app.path)) li.querySelector("details")?.setAttribute("open", "");
      foundList.append(li);
    }
  }

  let drawPending = false;
  const drawFoundSoon = () => {
    if (drawPending) return;
    drawPending = true;
    requestAnimationFrame(() => {
      drawPending = false;
      if (!destroyed) keeping(drawFound, () => rootsInput);
    });
  };

  function stopScan(): void {
    scanning?.abort();
  }

  scanForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (scanning) return;
    const roots = rootsInput.value
      .split(",")
      .map((root) => root.trim())
      .filter(Boolean);
    const control = new AbortController();
    scanning = control;
    found = [];
    drawFound();
    scanGo.hidden = true;
    scanCancel.hidden = false;
    scanCancel.focus();
    element.dataset["scan"] = "running";
    progress.textContent = "Looking…";
    void (async () => {
      let ended = "";
      const refused: string[] = [];
      for await (const event of client.scan(roots.length > 0 ? roots : ["~"], control.signal) as AsyncIterable<ScanEvent>) {
        if (destroyed) return;
        if (event.type === "found") {
          // An app found again in another checkout replaces what was said of it.
          const group = event.app.group;
          const at = group === undefined ? -1 : found.findIndex((one) => one.group === group);
          if (at >= 0) found[at] = event.app;
          else found.push(event.app);
          drawFoundSoon();
        } else if (event.type === "progress") progress.textContent = `Looked in ${counted(event.folders, "folder")} so far, ${counted(found.length, "app")} found: now in ${shown(event.at)}`;
        else if (event.type === "refused") refused.push(event.root ? `${shown(event.root)}: ${event.said}` : event.said);
        else if (event.type === "done") ended = event.said;
      }
      if (destroyed) return;
      const wasFocused = document.activeElement === scanCancel;
      scanning = null;
      scanGo.hidden = false;
      scanCancel.hidden = true;
      element.dataset["scan"] = "done";
      const fresh = found.filter((app) => !app.registered).length;
      progress.textContent = `${[...refused, ended || "The scan was stopped."].join(" ")}${found.length > 0 ? ` ${fresh === 0 ? "Every one is registered already." : fresh === 1 ? "One is not registered yet." : `${fresh.toLocaleString("en-US")} are not registered yet.`}` : ""}`;
      keeping(drawFound, () => rootsInput);
      if (wasFocused) (foundList.querySelector<HTMLElement>("button") ?? scanGo).focus();
    })();
  });
  scanCancel.addEventListener("click", stopScan);

  /* ── the panel, opened and closed ─────────────────────────────────── */

  // Escape in the panel cancels a scan, and never steps the page back from under a half-typed folder.
  element.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (scanning) {
      event.preventDefault();
      stopScan();
      return;
    }
    if (event.target instanceof HTMLInputElement) event.preventDefault();
  });

  drawLook();
  return {
    show(focus) {
      body.hidden = false;
      void refresh();
      if (focus) pathInput.focus();
    },
    hide() {
      body.hidden = true;
    },
    refresh: () => refresh(),
    redraw() {
      if (!destroyed) keeping(() => {
        drawManaged();
        drawFound();
      }, () => pathInput);
    },
    destroy() {
      destroyed = true;
      stopScan();
      looking?.abort();
      clearTimeout(lookTimer);
    },
  };
}

