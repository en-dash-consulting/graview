import type { AppAddress, Kept, KeptBookmark, KeptPlan, KeptRef, PlanApplied, Planned, Refused } from "@graview/hub/runtime";
import type { GraverseClient } from "./client.js";

/*
 * KEPT ACROSS APPS (Graview HQ feature:f-graverse-app-and-plans).
 *
 * What a person keeps in their Graverse app, on the page: bookmarks of
 * records in any app (gathered by collection), saved searches run again
 * with a press, links between records of two apps, and plans — each app's
 * part said done, failed or pending, applied or resumed with a press, and
 * taken back one app's part at a time. And the bar a find's chosen results
 * get: link the two, merge duplicates, set a field on all of them, or move
 * them to another app, each made a plan that is said before it is applied.
 *
 * Every press asks the hub's Graverse tools — the ones an agent is given —
 * so the page and an agent do the same thing in the same words. This part
 * is fetched once the page is up; nothing of it is in the page's first load.
 */

/** A record a find found, chosen on the page: its app, kind and id, and its label. */
export interface ChosenHit {
  readonly address: AppAddress;
  readonly app: string;
  readonly kind: string;
  readonly id: string;
  readonly label: string;
}

export interface KeptOptions {
  readonly client: GraverseClient;
  /** Where what happened is said, one sentence at a time. */
  readonly status: HTMLElement;
  /** Runs a find in the page's own box: what "Run" on a saved search shows. */
  readonly find: (query: string) => void;
  /** The apps the page knows, for a move's "to". */
  readonly apps: () => readonly { readonly address: AppAddress; readonly name: string }[];
  /** The Graverse app was made: the page describes the universe again. */
  readonly made?: () => void;
}

export interface KeptPanel {
  /** Asks the hub what is kept, and draws it. */
  refresh(): Promise<void>;
  /** Bookmarks a found record. */
  bookmark(hit: ChosenHit): Promise<void>;
  /** Saves the page's find. */
  saveSearch(query: string): Promise<void>;
  /** Draws the bar for the results chosen in a find into `at`. */
  cleanup(at: HTMLElement, chosen: readonly ChosenHit[], clear: () => void): void;
  destroy(): void;
}

const KEPT_STYLE = `
.gv-kept{margin-top:22px}
.gv-kept[hidden]{display:none}
.gv-kept h4{margin:14px 0 2px;font:500 0.75rem/1.3 var(--gv-sans);color:var(--gv-dim)}
.gv-kept ul{list-style:none;margin:0;padding:0}
.gv-kept li{display:flex;gap:10px;align-items:baseline;justify-content:space-between}
.gv-kept li .gv-row{flex:1 1 auto;min-width:0}
.gv-kept .gv-gone .t{color:var(--gv-faint);text-decoration:line-through}
.gv-link-line{flex:1 1 auto;min-width:0;padding:5px 0;color:#c8cfdd;overflow-wrap:anywhere}
.gv-link-line a{color:inherit}
.gv-link-line small{display:block;color:var(--gv-dim)}
.gv-plan{margin:8px 0 12px;padding:8px 10px;border:1px solid var(--gv-hair);border-radius:4px}
.gv-plan b{font-weight:500;color:var(--gv-ink)}
.gv-plan .st{margin-left:8px;font:400 0.6875rem var(--gv-mono);color:var(--gv-warm-ink)}
.gv-plan ol{margin:6px 0 4px;padding-left:18px}
.gv-plan ol li{display:list-item;padding:3px 0;color:#c8cfdd;font-size:0.8125rem}
.gv-part-st{font:400 0.6875rem var(--gv-mono);margin-left:6px}
.gv-part-st[data-status=done]{color:#9fe0b0}
.gv-part-st[data-status=failed]{color:#ff9f8f}
.gv-part-st[data-status=pending],.gv-part-st[data-status=suggested]{color:var(--gv-dim)}
.gv-part-st[data-status=undone]{color:var(--gv-faint)}
.gv-plan .said{display:block;color:var(--gv-dim);font-size:0.75rem;overflow-wrap:anywhere}
.gv-kept-said{margin:6px 0 0;color:#ecd6a8;font-size:0.8125rem;line-height:1.45;overflow-wrap:anywhere}
.gv-kept-said:empty{display:none}
.gv-cleanup{margin:10px 0;padding:8px 10px;border:1px solid rgba(226,189,120,.45);border-radius:4px}
.gv-cleanup p{margin:0 0 4px;color:#ecd6a8}
.gv-cleanup .gv-acts{flex-wrap:wrap;gap:6px 14px}
.gv-cleanup form{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:baseline;margin-top:6px}
.gv-cleanup input,.gv-cleanup select{background:none;color:var(--gv-ink);border:0;border-bottom:1px solid var(--gv-hair);padding:3px 2px;font:400 0.8125rem var(--gv-sans);min-width:0;width:8rem}
.gv-cleanup select option{background:#0d111d}
`;

const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const counted = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const refused = (value: unknown): value is Refused => typeof value === "object" && value !== null && typeof (value as { refused?: unknown }).refused === "string";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (html) node.innerHTML = html;
  return node;
}

/** A record named whole, as the Graverse keeps it: `@<space>/<app>/<kind>:<id>`. */
export const keyOf = (hit: Pick<ChosenHit, "address" | "kind" | "id">): string => `${hit.address}/${hit.kind}:${hit.id}`;

/** A press that asks the hub, said while it runs and never pressed twice at once. */
function press(button: HTMLButtonElement, run: () => Promise<void>): void {
  button.addEventListener("click", () => {
    if (button.disabled) return;
    button.disabled = true;
    void run().finally(() => {
      if (button.isConnected) button.disabled = false;
    });
  });
}

const STATUS_WORDS: Readonly<Record<string, string>> = { done: "done", failed: "failed", pending: "pending", suggested: "suggested", undone: "taken back" };
const PLAN_WORDS: Readonly<Record<string, string>> = { draft: "not applied", partly: "partly applied", done: "done", undone: "taken back" };

/** Fills `element` (the index's "Kept across apps") with what is kept. */
export function mountKept(element: HTMLElement, options: KeptOptions): KeptPanel {
  const { client, status } = options;
  if (!document.getElementById("gv-kept-style")) document.head.append(el("style", { id: "gv-kept-style" }, KEPT_STYLE));
  let kept: Kept | null = null;
  let destroyed = false;
  const say = (text: string) => {
    status.textContent = text;
  };

  /** Asks one of the Graverse's tools; says a refusal and answers null. */
  async function ask<T>(tool: string, args: Record<string, unknown>): Promise<(T & { readonly said: string }) | null> {
    const answer = await client.graverse<T>(tool, args);
    if (refused(answer)) {
      say(answer.refused);
      return null;
    }
    return answer;
  }

  async function refresh(): Promise<void> {
    const before = kept?.address ?? null;
    const answer = await client.graverse<Kept>("graverse_kept", {});
    if (destroyed) return;
    if (refused(answer)) {
      element.hidden = true;
      return;
    }
    kept = answer;
    if (before === null && answer.address !== null) options.made?.();
    draw();
  }

  const recordLink = (ref: KeptRef | undefined, title: string, key: string, testid: string): HTMLElement => {
    const there = ref?.state === "there" && ref.href;
    const where = ref ? (ref.state === "there" ? (ref.app ?? ref.address) : ref.state === "denied" ? "no access" : "not there now") : "";
    const html = `<span class="t">${esc(title)}</span><span class="n">${esc(where)}</span>`;
    return there ? el("a", { class: "gv-row", href: ref.href!, "data-key": key, "data-testid": testid }, html) : el("span", { class: "gv-row gv-gone", "data-testid": testid }, html);
  };

  const forget = (id: string, name: string, key: string): HTMLButtonElement => {
    const button = el("button", { type: "button", class: "gv-act", "data-key": key, "aria-label": `Forget ${name}` }, "Forget");
    press(button, async () => {
      const done = await ask<{ id: string }>("forget_kept", { id });
      if (done) say(done.said);
      await refresh();
    });
    return button;
  };

  function bookmarkItem(bookmark: KeptBookmark): HTMLElement {
    const li = el("li");
    li.append(recordLink(bookmark.record, bookmark.title, `kept:${bookmark.id}`, "kept-bookmark"), forget(bookmark.id, bookmark.title, `forget:${bookmark.id}`));
    return li;
  }

  function planCard(plan: KeptPlan): HTMLElement {
    const card = el("div", { class: "gv-plan", "data-testid": "kept-plan", "data-plan": plan.id, "data-status": plan.status }, `<b>${esc(plan.title)}</b><span class="st">${esc(PLAN_WORDS[plan.status] ?? plan.status)}</span>`);
    const ol = el("ol");
    for (const part of plan.parts) {
      const li = el("li", { "data-testid": "plan-part", "data-app": part.app, "data-status": part.status }, `${esc(part.title)}<span class="gv-part-st" data-status="${esc(part.status)}">${esc(STATUS_WORDS[part.status] ?? part.status)}</span>${part.said ? `<span class="said">${esc(part.said)}</span>` : ""}`);
      if (part.status === "done" && part.undo.length > 0) {
        const undo = el("button", { type: "button", class: "gv-act", "data-key": `undo:${part.id}`, "data-testid": "part-undo", "aria-label": `Take back ${part.title}` }, "Take back");
        press(undo, async () => {
          const done = await ask<PlanApplied>("undo_plan_part", { plan: plan.id, part: part.id });
          if (done) swap(card, done);
          await refresh();
        });
        li.append(" ", undo);
      }
      ol.append(li);
    }
    card.append(ol);
    const acts = el("div", { class: "gv-acts" });
    const open = plan.parts.some((part) => part.status === "pending" || part.status === "failed");
    if (open) {
      const landed = plan.parts.some((part) => part.status === "done" || part.status === "suggested" || part.status === "undone");
      const apply = el("button", { type: "button", class: "gv-ask", "data-key": `apply:${plan.id}`, "data-testid": "plan-apply" }, landed || plan.parts.some((part) => part.status === "failed") ? "Resume" : "Apply");
      press(apply, async () => {
        const done = await ask<PlanApplied>("apply_plan", { plan: plan.id });
        if (done) swap(card, done);
        await refresh();
      });
      acts.append(apply);
    }
    acts.append(forget(plan.id, plan.title, `forget:${plan.id}`));
    card.append(acts);
    return card;
  }

  /** A plan's card drawn again as the hub now says it stands, where it is, the keyboard kept on the card. */
  function swap(card: HTMLElement, done: PlanApplied): void {
    say(done.said);
    if (!card.isConnected) return;
    const had = card.contains(document.activeElement);
    const next = planCard(done.plan);
    card.replaceWith(next);
    if (had) (next.querySelector<HTMLElement>("button") ?? next).focus();
  }

  function draw(): void {
    if (destroyed || !kept) return;
    const active = document.activeElement as HTMLElement | null;
    const key = active && element.contains(active) ? active.dataset["key"] : undefined;
    element.hidden = false;
    const body = element.querySelector<HTMLElement>(".gv-kept-body")!;
    body.innerHTML = "";
    if (kept.address === null) {
      body.append(el("p", { class: "gv-said" }, "Nothing is kept yet. Bookmark a record from a find, save a search, or choose two results and link them."));
      return;
    }
    const { bookmarks, collections, searches, links, plans } = kept;
    if (bookmarks.length > 0) {
      for (const collection of collections) {
        const inIt = bookmarks.filter((one) => one.collections.includes(collection.id));
        if (inIt.length === 0) continue;
        body.append(el("h4", {}, esc(collection.name)));
        const ul = el("ul", { "data-testid": "kept-collection" });
        for (const one of inIt) ul.append(bookmarkItem(one));
        body.append(ul);
      }
      const loose = bookmarks.filter((one) => one.collections.length === 0);
      if (loose.length > 0) {
        body.append(el("h4", {}, collections.some((one) => one.bookmarks.length > 0) ? "Other bookmarks" : "Bookmarks"));
        const ul = el("ul");
        for (const one of loose) ul.append(bookmarkItem(one));
        body.append(ul);
      }
    }
    if (searches.length > 0) {
      body.append(el("h4", {}, "Saved searches"));
      const ul = el("ul");
      for (const search of searches) {
        const li = el("li", { "data-testid": "kept-search" }, `<span class="gv-row"><span class="t">${esc(search.name)}</span><span class="n">${search.found === undefined ? "" : esc(counted(search.found, "match", "matches"))}</span></span>`);
        const run = el("button", { type: "button", class: "gv-act", "data-key": `run:${search.id}`, "data-testid": "run-search", "aria-label": `Run ${search.name} again` }, "Run");
        press(run, async () => {
          const done = await ask<{ search: { found: number } }>("run_saved_search", { search: search.id });
          if (!done) return;
          options.find(search.query);
          say(`${search.name}: ${counted(done.search.found, "match", "matches")} now.`);
          void refresh();
        });
        li.append(run, forget(search.id, search.name, `forget:${search.id}`));
        ul.append(li);
      }
      body.append(ul);
    }
    if (links.length > 0) {
      body.append(el("h4", {}, "Links"));
      const ul = el("ul");
      for (const link of links) {
        const end = (ref: KeptRef | undefined) => (ref?.state === "there" && ref.href ? `<a href="${esc(ref.href)}">${esc(ref.label ?? ref.id)}</a>` : esc(ref?.label ?? ref?.id ?? "?"));
        const li = el("li", { "data-testid": "kept-link" });
        li.append(el("span", { class: "gv-link-line" }, `${end(link.from)} ↔ ${end(link.to)}<small>${esc(link.says)}</small>`), forget(link.id, link.says, `forget:${link.id}`));
        ul.append(li);
      }
      body.append(ul);
    }
    if (plans.length > 0) {
      body.append(el("h4", {}, "Plans"));
      for (const plan of plans) body.append(planCard(plan));
    }
    if (bookmarks.length + searches.length + links.length + plans.length === 0) body.append(el("p", { class: "gv-said" }, "Nothing is kept yet."));
    if (key) element.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
  }

  /** What a plan made from the bar says, and its card to apply it from, in the bar. */
  function planned(at: HTMLElement, plan: Planned): void {
    say(plan.said);
    at.querySelector(".gv-plan")?.remove();
    at.append(planCard(plan.plan));
    void refresh();
  }

  function cleanup(at: HTMLElement, chosen: readonly ChosenHit[], clear: () => void): void {
    at.innerHTML = "";
    if (chosen.length === 0) return;
    const bar = el("div", { class: "gv-cleanup", "data-testid": "cleanup" }, `<p>${esc(counted(chosen.length, "record"))} chosen</p>`);
    const acts = el("div", { class: "gv-acts" });
    const sameKind = chosen.every((one) => one.address === chosen[0]!.address && one.kind === chosen[0]!.kind);
    const button = (label: string, key: string, run: () => Promise<void>) => {
      const one = el("button", { type: "button", class: "gv-act", "data-key": key, "data-testid": key }, esc(label));
      press(one, run);
      acts.append(one);
    };
    if (chosen.length === 2) {
      button("Link the two", "cleanup-link", async () => {
        const done = await ask<{ id: string }>("link_records", { from: keyOf(chosen[0]!), to: keyOf(chosen[1]!) });
        if (!done) return;
        say(done.said);
        clear();
        await refresh();
      });
    }
    if (sameKind && chosen.length >= 2) {
      button(`Merge into ${chosen[0]!.label}`, "cleanup-merge", async () => {
        const done = await ask<Planned>("plan_merge", { app: chosen[0]!.address, kind: chosen[0]!.kind, keep: chosen[0]!.id, drop: chosen.slice(1).map((one) => one.id), title: `Merge ${counted(chosen.length - 1, "duplicate")} into ${chosen[0]!.label}` });
        if (done) planned(bar, done);
      });
    }
    bar.append(acts);
    if (sameKind) {
      const set = el(
        "form",
        { "data-testid": "cleanup-set" },
        `<label><span class="sr-only">Field</span><input name="field" data-key="cleanup-field" placeholder="field" autocomplete="off" spellcheck="false" autocapitalize="off"></label><label><span class="sr-only">Value</span><input name="value" data-key="cleanup-value" placeholder="value" autocomplete="off"></label><button type="submit" class="gv-act" data-key="cleanup-set-go">Set on ${esc(counted(chosen.length, "record"))}</button>`,
      );
      set.addEventListener("submit", (event) => {
        event.preventDefault();
        const field = (set.elements.namedItem("field") as HTMLInputElement).value.trim();
        const raw = (set.elements.namedItem("value") as HTMLInputElement).value;
        if (!field) return say("Say which field to set.");
        const value = /^-?\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw === "true" ? true : raw === "false" ? false : raw;
        void ask<Planned>("plan_bulk_edit", { app: chosen[0]!.address, kind: chosen[0]!.kind, records: chosen.map((one) => one.id), set: { [field]: value } }).then((done) => done && planned(bar, done));
      });
      bar.append(set);
      const others = options.apps().filter((one) => one.address !== chosen[0]!.address);
      if (others.length > 0) {
        const move = el(
          "form",
          { "data-testid": "cleanup-move" },
          `<label><span class="sr-only">Move to</span><select name="to" data-key="cleanup-to">${others.map((one) => `<option value="${esc(one.address)}">${esc(one.name)}</option>`).join("")}</select></label><button type="submit" class="gv-act" data-key="cleanup-move-go">Move ${esc(counted(chosen.length, chosen[0]!.kind))} there</button>`,
        );
        move.addEventListener("submit", (event) => {
          event.preventDefault();
          const to = (move.elements.namedItem("to") as HTMLSelectElement).value;
          void ask<Planned>("plan_move", { from: chosen[0]!.address, to, kind: chosen[0]!.kind, records: chosen.map((one) => one.id) }).then((done) => done && planned(bar, done));
        });
        bar.append(move);
      }
    }
    const done = el("button", { type: "button", class: "gv-act", "data-key": "cleanup-clear" }, "Clear the choice");
    done.addEventListener("click", clear);
    bar.append(done);
    at.append(bar);
  }

  element.insertAdjacentHTML("beforeend", `<div class="gv-kept-body"></div>`);
  return {
    refresh,
    async bookmark(hit) {
      const done = await ask<{ id: string }>("bookmark_record", { record: keyOf(hit) });
      if (done) say(done.said);
      await refresh();
    },
    async saveSearch(query) {
      const done = await ask<{ id: string }>("save_search", { query });
      if (done) say(done.said);
      await refresh();
    },
    cleanup,
    destroy() {
      destroyed = true;
    },
  };
}
