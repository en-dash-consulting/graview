/*
 * THE SOFTWARE FACTORY'S FLOOR, RUNNING, ON THE LANDING PAGE.
 *
 * The entry `scripts/site-factory.mjs` builds into `docs/site/factory.js`.
 * It carries the Software Factory starter as it stands in
 * `packages/core/starters/software-factory/`: the app compiled when the site
 * is built (read back here with `appFrom`, so no compiler rides along), its
 * example records, and its home view, `views/software-factory/floor.js`,
 * the worker view a project made with `graview create --template
 * software-factory` opens on.
 *
 * The page draws that view itself rather than mounting the whole embed: the
 * records sit in a real store, the props the view is handed are made by the
 * host's own `workerViewProps`, and the view's script runs against a small
 * `graview` global that does what the worker host's does for a view that
 * only draws and links (style, onProps, render, html, part, on). So the
 * picture is the starter's own view over the starter's own records, at a
 * fraction of the embed's weight.
 *
 * It is live: a replay presses the starter's real acts on a slow timer (a
 * request comes in and is folded into a feature, a crate moves on, a release ships and
 * its truck leaves, a brief is left), each said in one line, and starts
 * again from the examples when it is done. Nothing leaves the page.
 */
import { Store } from "@graview/core";
import { appFrom } from "@graview/core/compiled";
// Not one of the package's entries: the site's build resolves it from the framework's sources (scripts/lib/graview-sources.mjs).
import { workerViewProps } from "@graview/guest/host/manifest";
import starter from "graview-site:factory";

const DAY = 86_400_000;

/* The examples' dates moved by the days since the starter's anchor, as `graview create` moves them. */
function shifted(seed, document, today = new Date().toISOString().slice(0, 10)) {
  const days = seed.anchor ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seed.anchor}T00:00:00Z`)) / DAY) : 0;
  if (!days) return { nodes: seed.nodes, edges: seed.edges };
  const move = (value, type) => {
    if (typeof value !== "string") return value;
    const at = Date.parse(type === "date" ? `${value}T00:00:00Z` : value);
    if (Number.isNaN(at)) return value;
    const moved = new Date(at + days * DAY).toISOString();
    return type === "date" ? moved.slice(0, 10) : moved;
  };
  const nodes = seed.nodes.map((node) => {
    const out = { ...node };
    for (const [name, spec] of Object.entries(document.kinds[node.kind]?.fields ?? {})) {
      if (!(name in out)) continue;
      if (spec.type === "date" || spec.type === "datetime") out[name] = move(out[name], spec.type);
    }
    return out;
  });
  return { nodes, edges: seed.edges };
}

/* ---- the `graview` global a view is written against, for a view that draws and links ---- */

const MARKUP = Symbol("markup");
const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const piece = (value) => (value === null || value === undefined || value === false ? "" : Array.isArray(value) ? value.map(piece).join("") : value && value[MARKUP] !== undefined ? value[MARKUP] : escape(value));
function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, at) => (out += piece(value) + strings[at + 1]));
  return { [MARKUP]: out };
}

/* Keep what can be kept, by element and by `data-key`, as the worker host does: a belt mid-turn keeps turning across a push. */
function morph(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
    from.replaceWith(to.cloneNode(true));
    return;
  }
  if (from.nodeType === 3) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  if (from.nodeType !== 1) return;
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name) && name !== "tabindex") from.removeAttribute(name);
  for (const { name, value } of [...to.attributes]) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  children(from, to);
}
function children(from, to) {
  const keyOf = (node) => (node.nodeType === 1 ? node.getAttribute("data-key") : null);
  const keyed = new Map();
  for (const child of [...from.childNodes]) if (keyOf(child)) keyed.set(keyOf(child), child);
  const wanted = [...to.childNodes];
  let at = 0;
  for (const next of wanted) {
    const key = keyOf(next);
    let have = key ? keyed.get(key) : from.childNodes[at];
    if (key && have) keyed.delete(key);
    if (have && key === null && keyOf(have) !== null) have = undefined;
    if (!have) {
      from.insertBefore(next.cloneNode(true), from.childNodes[at] ?? null);
    } else {
      if (from.childNodes[at] !== have) from.insertBefore(have, from.childNodes[at] ?? null);
      morph(have, next);
    }
    at += 1;
  }
  while (from.childNodes.length > wanted.length) from.lastChild.remove();
}

function viewHost(shadow, onRecord, onPlace) {
  const sheet = document.createElement("style");
  const root = document.createElement("div");
  shadow.append(sheet, root);
  let listener;
  const api = {
    props: undefined,
    style(css) { sheet.textContent += `\n${css}`; },
    onProps(fn) { listener = fn; if (api.props) fn(api.props); },
    html,
    part(_name, draw) { try { return draw(); } catch { return ""; } },
    render(markup) {
      const made = document.createElement("template");
      made.innerHTML = typeof markup === "string" ? escape(markup) : piece(markup);
      const holder = document.createElement("div");
      holder.append(made.content);
      children(root, holder);
      // A record's link with no href is made a link the keyboard reaches and a reader hears as one, as the worker host makes it.
      for (const link of root.querySelectorAll("a[data-record]:not([tabindex])")) {
        link.setAttribute("tabindex", "0");
        link.setAttribute("role", "link");
      }
      for (const link of root.querySelectorAll("a[data-place]:not([tabindex])")) {
        link.setAttribute("tabindex", "0");
        link.setAttribute("role", "link");
      }
    },
    // A press the view listens for, on what its selector matches: handed the element it matched, as the worker host hands it.
    on(type, selector, fn) {
      root.addEventListener(type, (event) => {
        const hit = event.composedPath().find((el) => el instanceof Element && root.contains(el) && el.matches(selector));
        if (hit) fn({ type, element: hit, value: hit.value, key: event.key });
      });
    },
    act() { return Promise.resolve({ ok: false, reason: "refused", message: "This page only shows the floor." }); },
    navigate(to) { if (typeof to === "string") onRecord(to); },
    get today() { return new Date().toISOString().slice(0, 10); },
  };
  /* A record's link goes where the page says: a click, a tap or Enter on it. */
  const go = (event) => {
    if (event.type === "keydown" && event.key !== "Enter") return;
    const hit = event.composedPath().find((el) => el instanceof Element && (el.hasAttribute("data-record") || el.hasAttribute("data-place")));
    if (!hit) return;
    event.preventDefault();
    if (hit.hasAttribute("data-record")) onRecord(hit.getAttribute("data-record"), hit);
    else onPlace(hit.getAttribute("data-place"), hit.getAttribute("data-filter"), hit);
  };
  root.addEventListener("click", go);
  root.addEventListener("keydown", go);
  return { push(props) { api.props = props; listener?.(props); }, api };
}

/* ---- the floor, its records, and the replay ---- */

const SCRIPT = [
  { act: "raise-request", args: () => ({ name: "Undo for a deleted note", type: "request" }), made: "ask" },
  { act: "fold-into", args: (s) => ({ id: s.ask, to: "feature-calendar" }) },
  { act: "plan", args: () => ({ id: "feature-calendar" }) },
  { act: "start-building", args: () => ({ id: "feature-two-step" }) },
  { act: "mark-shipped", args: () => ({ id: "example-feature" }) },
  { act: "mark-delivered", args: () => ({ id: "example-request" }) },
  { act: "publish", args: () => ({ id: "release-0-5" }) },
  { act: "draft-release", args: (_s, today) => ({ name: "0.6.0", date: today, headline: "Shared folders" }), made: "next" },
  { act: "ship-in-release", args: (s) => ({ id: s.next, to: "feature-shared-folders" }) },
  { act: "send-brief", args: (_s, today) => ({ name: "0.5.0 is out", from: "builder", to: "planner", date: today, body: "Published with spreadsheet export in it." }), made: "brief" },
  { act: "log-run", args: () => ({ id: "example-job", name: "Triage, this morning", ran: new Date().toISOString(), outcome: "ok" }) },
];

function mount(host, options = {}) {
  const built = appFrom(starter.compiled);
  if (!built.ok) throw new Error(`The Software Factory starter does not build: ${built.findings.map((finding) => finding.message).join("; ")}`);
  const app = built.app;
  const principal = { kind: "human", id: "reader", roles: ["owner"] };
  const agent = { kind: "agent", id: "builder", roles: ["owner"] };
  const fresh = () => new Store({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: shifted(starter.seed, built.document) });
  let store = fresh();

  const shadow = host.attachShadow({ mode: "open" });
  const tokens = document.createElement("style");
  tokens.textContent = `:host{display:block;color-scheme:light;${starter.tokens}}`;
  // Held still: every animation the floor runs stops where it is, with the replay.
  const stillness = document.createElement("style");
  shadow.append(tokens, stillness);
  let shown;
  /* A place the view links to, narrowed: on this page, its records as a short list (a kind's list is its plural; a filter is field:value). */
  const listOf = (place, filter) => {
    const kind = place.replace(/s$/, "");
    const [field, value] = (filter ?? "").split(":");
    return (shown?.nodes ?? []).filter((node) => node.kind === kind && (!field || String(node[field]) === value));
  };
  const view = viewHost(
    shadow,
    (id, at) => options.onRecord?.(shown?.nodes.find((node) => node.id === id), at, shown),
    (place, filter, at) => options.onList?.((at.getAttribute("aria-label") ?? place).replace(/: the list$/, ""), listOf(place, filter), at, shown),
  );
  new Function("graview", starter.view)(view.api);
  const draw = () => {
    shown = workerViewProps(store, principal, { manifest: starter.manifest });
    view.push(shown);
  };
  draw();

  let step = 0;
  let made = {};
  let timer;
  const say = (words) => options.onSay?.(words);
  const today = () => new Date().toISOString().slice(0, 10);
  const titleOf = (act) => store.mutation(act).title ?? act;
  const next = () => {
    if (step >= SCRIPT.length) {
      store = fresh();
      step = 0;
      made = {};
      draw();
      say("Back to the starter's examples, and round again.");
      return;
    }
    const one = SCRIPT[step];
    step += 1;
    const call = { name: one.act, args: one.args(made, today()) };
    const before = new Set(store.graph.allNodes().map((node) => node.id));
    try {
      store.apply(call, { author: agent });
    } catch (error) {
      // A step the records no longer allow is said as refused, never faked.
      say(`${titleOf(one.act)}: ${error instanceof Error ? error.message : "refused"}`);
      return;
    }
    const created = store.graph.allNodes().find((node) => !before.has(node.id));
    if (one.made && created) made[one.made] = created.id;
    draw();
    const subject = shown.nodes.find((node) => node.id === (created?.id ?? call.args.id));
    say(subject ? `${titleOf(one.act)} · ${subject.label}` : titleOf(one.act));
  };
  return {
    play() {
      stillness.textContent = "";
      if (timer === undefined) timer = setInterval(next, options.every ?? 3200);
    },
    pause() {
      stillness.textContent = "*{animation-play-state:paused!important}";
      clearInterval(timer);
      timer = undefined;
    },
    step: next,
  };
}

window.graviewFactory = { mount, starter: starter.stamp };
