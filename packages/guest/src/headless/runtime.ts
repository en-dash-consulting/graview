/*
 * A HEADLESS RUN'S RUNTIME (FR-95): what runs INSIDE the isolate a host
 * picked, in front of the view.
 *
 * Bundled into one classic script (headless/runtime.generated.ts, by
 * scripts/guest-view-runtime.mjs), which `headlessScript(source)` puts in
 * front of a view's own source. Loaded into an isolate — a worker thread's
 * fresh context, a workerd isolate with no outbound network, a browser
 * worker — the script first makes the isolate the worker's: the same
 * `graview` global a worker's runtime makes (worker/view-global.ts), over a
 * transcript rather than a port; a console that writes to the transcript;
 * timers that never fire; and then everything outside the worker's
 * allowlist taken from the global (worker/harden.ts). Only then is the view
 * read, and its top line run. The script leaves one entry:
 *
 *   graviewHeadless(input)     the run: JSON text in (HeadlessInput), JSON text out (HeadlessOutcome)
 *
 * which pushes the view what it is shown, once, and holds what it sent to
 * its limits and manifest, drawn by the open kit's own renderer into a tree
 * of plain objects and said as a place is said (judge.ts).
 *
 * Nothing here reaches a network, and the isolate is what keeps the view
 * from one: the hardening is a second wall, not the first. A view can lie
 * to its own check — patch what the runtime reads after it, draw one thing
 * here and another in a page — so the host judges the transcript again in
 * its own context, and the check says what the view drew, never that it is
 * honest. What it may reach is the page's to hold, as it always is.
 */
import "@remote-dom/core/polyfill";
import { hereRefusal } from "../here.js";
import { mineRefusal, type GuestAnswer, type GuestProps } from "../protocol.js";
import { PART_SHARE } from "../part.js";
import { harden, type Hardening } from "../worker/harden.js";
import { createViewRuntime, type GraviewView } from "../worker/view-global.js";
import { judgeTranscript } from "./judge.js";
import { HEADLESS_ENTRY, HEADLESS_VIEW, type HeadlessFailureReason, type HeadlessInput, type HeadlessOutcome, type HeadlessTranscript } from "./protocol.js";

type Mutable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer U)[] ? U[] : T[K] };

/* Taken before a line of the view runs: what the run builds with stays as it found it. */
const scope = globalThis as unknown as Record<string, unknown>;
const then = Promise.prototype.then;
const settled = Promise.resolve();
const microtask = (task: () => void) => void then.call(settled, task);
const performance = scope["performance"] as { now?: () => number } | undefined;
const clock: () => number = performance && typeof performance.now === "function" ? performance.now.bind(performance) : Date.now;
const stringify = JSON.stringify;
const parse = JSON.parse;
const define = Object.defineProperty;

const say = (error: unknown) => (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(0, 500);
/** Plain data for the transcript: what the view passed, with nothing of its that runs. */
const plain = (value: unknown): unknown => {
  try {
    return parse(stringify(value ?? null));
  } catch {
    return null;
  }
};

const transcript: Mutable<HeadlessTranscript> = { renders: [], asked: [], went: [], ms: 0, logs: [], messages: 0 };
let failure: { reason: HeadlessFailureReason; detail: string } | undefined;
const fail = (reason: HeadlessFailureReason, detail: string) => {
  failure ??= { reason, detail };
};
const log = (text: string) => {
  if (transcript.logs.length < 50) transcript.logs.push(text.slice(0, 500));
};

let hardened: Hardening = { removed: [], stuck: [], sealed: false };
const keeps = new Map<string, string>();
/*
 * ITS OWN PLACE (`graview.here`), held for the run alone, in no address: a
 * place it asks to keep is handed back in a push of its own, as the page's
 * host does, so a press that moves a tab draws what the tab shows.
 */
let shown: { props: GuestProps; partMs: number; pushes: number; messages: number } | undefined;
let here: string | undefined;
/* How many places it has asked to keep, said with each push as the page's host says it (`heres`). */
let heres = 0;
const pushHere = () => {
  /* A view that moves its place on every push is stopped as one that floods, as on the page: handed nothing more, and judged so. */
  if (!shown || failure || transcript.messages > shown.messages) return;
  const { here: _was, ...rest } = shown.props;
  shown.pushes += 1;
  try {
    runtime.hear({ type: "props", props: here === undefined ? rest : { ...rest, here }, push: shown.pushes, partMs: shown.partMs, heres });
  } catch (error) {
    fail("error", `It threw: ${say(error)}`);
  }
};
/*
 * A KIND READ IN A HEADLESS RUN (`graview.kind`, `graview.count`) is
 * answered from what its props hold: the records of that kind it was
 * handed, narrowed by a field's value or the id a relation links to among
 * its edges, in order, a page of at most 200 at a time. A check
 * draws the view as its props say; the page reads the app.
 */
type Asked = { readonly where?: Record<string, unknown>; readonly order?: unknown; readonly page?: unknown; readonly after?: unknown };
const heldOfKind = (props: GuestProps | undefined, kind: unknown, ask: Asked) => {
  const all = [...(props?.node ? [props.node] : []), ...(props?.nodes ?? [])].filter((one) => one.kind === kind);
  const edges = props?.edges ?? [];
  const matched = all.filter((one) =>
    Object.entries(ask.where ?? {}).every(([key, wanted]) => {
      const values = Array.isArray(wanted) ? wanted : [wanted];
      const value = (one as Record<string, unknown>)[key];
      if (value !== undefined) return (Array.isArray(value) ? value : [value]).some((held) => values.includes(held));
      return edges.some((edge) => edge.kind === key && ((edge.from === one.id && values.includes(edge.to)) || (edge.to === one.id && values.includes(edge.from))));
    }),
  );
  const order = (typeof ask.order === "string" ? [ask.order] : Array.isArray(ask.order) ? ask.order : []).filter((one): one is string => typeof one === "string");
  const sorted = order.length === 0 ? matched : [...matched].sort((a, b) => {
    for (const named of order) {
      const field = named.replace(/^-/, "");
      const x = (a as Record<string, unknown>)[field];
      const y = (b as Record<string, unknown>)[field];
      if (x === y) continue;
      if (x === undefined || x === null) return 1;
      if (y === undefined || y === null) return -1;
      const by = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true });
      if (by !== 0) return named.startsWith("-") ? -by : by;
    }
    return 0;
  });
  const page = typeof ask.page === "number" && Number.isFinite(ask.page) ? Math.max(0, Math.min(200, Math.floor(ask.page))) : 200;
  return { records: sorted, page };
};
const askOf = (ask: unknown): Asked => (ask && typeof ask === "object" && !Array.isArray(ask) ? (ask as Asked) : {});
const runtime = createViewRuntime({
  send(request) {
    transcript.messages += 1;
    /* What a view keeps, held for the run alone: a check never reads nor writes anybody's values. */
    if (request.type === "mine") {
      const id = request.id as number;
      const refused = request.op === "set" ? mineRefusal(request.key, request.value) : undefined;
      if (refused) log(refused);
      else if (request.op === "set" && request.value === null) keeps.delete(request.key);
      else if (request.op === "set") keeps.set(request.key, request.value as string);
      microtask(() => runtime.hear(refused ? { type: "mine-answer", id, ok: false, sentence: refused } : { type: "mine-answer", id, ok: true, ...(request.op === "get" ? { value: keeps.get(request.key) ?? null } : {}) }));
    } else if (request.type === "more") {
      /* A headless run hands what its props hold, and no page after them. */
      const id = request.id as number;
      microtask(() => runtime.hear({ type: "more-answer", id, ok: false, sentence: "A headless run hands no more than its props." }));
    } else if (request.type === "kind") {
      const id = request.id as number;
      const asked = askOf(request.ask);
      const { records, page } = heldOfKind(shown?.props, request.kind, asked);
      const asOf = shown?.props.asOf ?? 0;
      /* A cursor here is where the next page starts: a check pages through what its props hold as a page pages through the app. */
      const from = typeof asked.after === "string" && /^headless:\d+$/.test(asked.after) ? Number(asked.after.slice(9)) : 0;
      const step = Math.max(1, page);
      const left = records.length > from + step;
      microtask(() => runtime.hear({ type: "kind-answer", id, ok: true, page: { nodes: records.slice(from, from + step), edges: [], total: { count: records.length, exact: true }, cut: left, asOf, ...(left ? { more: `headless:${from + step}` } : {}) } }));
    } else if (request.type === "count") {
      const id = request.id as number;
      const { records } = heldOfKind(shown?.props, request.kind, askOf(request.ask));
      microtask(() => runtime.hear({ type: "count-answer", id, ok: true, count: { count: records.length, exact: true, asOf: shown?.props.asOf ?? 0 } }));
    } else if (request.type === "here") {
      heres += 1;
      const refused = hereRefusal(request.value);
      const asked = typeof request.value === "string" && request.value !== "" ? request.value : undefined;
      if (refused) {
        /* Said, and pushed where it stands, as a page does: its runtime handed it the place it asked for until it heard. */
        log(refused);
        microtask(pushHere);
      } else if (asked !== here) {
        here = asked;
        microtask(pushHere);
      }
    } else if (request.type === "render") transcript.renders.push(plain(request.records) as unknown[]);
    else if (request.type === "style") transcript.sheets = ((plain(request.sheets) as unknown[] | null) ?? []).map(String);
    else if (request.type === "gestures") transcript.gestures = plain(request.bound) as { event: string; selector: string }[];
    else if (request.type === "navigate" && "place" in request)
      transcript.went.push({ place: String(request.place), ...(request.where !== undefined ? { where: plain(request.where) } : {}), ...(request.section !== undefined ? { section: String(request.section) } : {}) });
    else if (request.type === "navigate" && "to" in request)
      transcript.went.push({ record: String(request.to), ...(request.where !== undefined ? { where: plain(request.where) } : {}), ...(request.section !== undefined ? { section: String(request.section) } : {}) });
  },
  act(name, args) {
    transcript.messages += 1;
    transcript.asked.push({ name: String(name), args: plain(args) });
    return Promise.resolve<GuestAnswer>({ type: "answer", id: transcript.asked.length, ok: false, reason: "refused", message: "Nothing is applied in a headless run." });
  },
  navigate(to) {
    transcript.messages += 1;
    transcript.went.push({ record: String(to) });
  },
  microtask,
  now: clock,
  threw: (error) => fail("error", `It threw: ${say(error)}`),
  warn: log,
  hardening: () => hardened,
});

let ran = false;
let viewed = false;

/** The view, run at once: its top line, timed, with anything it throws caught and said. */
function view(fn: unknown): void {
  if (viewed || typeof fn !== "function") return;
  viewed = true;
  if (failure) return;
  const began = clock();
  try {
    (fn as (graview: GraviewView) => void).call(undefined, runtime.view);
  } catch (error) {
    fail("error", `It threw: ${say(error)}`);
  }
  transcript.ms += clock() - began;
}

async function run(text: string): Promise<string> {
  if (ran) return stringify({ ok: false, reason: "refused", detail: "A headless script runs one view, once: something called its entry before the host did." } satisfies HeadlessOutcome);
  ran = true;
  let input: HeadlessInput;
  try {
    input = parse(String(text)) as HeadlessInput;
  } catch {
    return stringify({ ok: false, reason: "isolate", detail: "The run was not handed its input as JSON." } satisfies HeadlessOutcome);
  }
  if (!viewed && !failure) return stringify({ ok: false, reason: "isolate", detail: "The script held no view." } satisfies HeadlessOutcome);

  /* One push of what it is shown, timed with its top line. */
  const began = clock();
  /* Where the run was told the view stands (`props.here`), unless its top line already asked for another place. */
  const first = input.props as GuestProps;
  if (heres === 0) here = typeof first.here === "string" && first.here !== "" ? first.here : undefined;
  const { here: _given, ...rest } = first;
  shown = { props: first, partMs: input.limits.pushMs / PART_SHARE, pushes: 1, messages: input.limits.messages };
  if (!failure) runtime.hear({ type: "props", props: here === undefined ? rest : { ...rest, here }, push: 1, partMs: shown.partMs, heres });
  transcript.ms += clock() - began;
  if (transcript.ms >= input.limits.pushMs) fail("slow", `It took longer than ${input.limits.pushMs.toLocaleString("en-US")} ms to draw what it was shown.`);
  /* What it drew goes in microtasks: let them run, and anything it chained on them, a bounded number of turns. */
  for (let turn = 0; turn < 64 && !failure; turn += 1) await new Promise<void>((resolve) => microtask(resolve));
  /* What it hears a click on, as drawn before any press: what an audit holds to the keyboard (Roadmap f-view-a11y-audit). */
  if (!failure) transcript.clicks = runtime.listened("click").slice(0, 2_000);
  /*
   * A PRESS, WHEN ASKED (0.1.45): the first element the selector matches,
   * as `graview.on` matches one, is clicked — the view hears it as it
   * would on a page, without `pressed`, which only the host can say — and
   * what it asked for, where it went and what it drew after are the
   * press's. Whether the host would follow a link or apply an act there is
   * the host's to judge, from the transcript.
   */
  if (input.press && typeof input.press.selector === "string" && !failure) {
    /* By the view's own id for it, where the host's check names the one it means (Roadmap f-views-work-end-to-end); else the first the selector matches. */
    const target = typeof input.press.target === "string" ? input.press.target : runtime.find(input.press.selector);
    transcript.pressed = { selector: input.press.selector.slice(0, 200), ...(target !== undefined ? { target } : {}), asked: transcript.asked.length, went: transcript.went.length, renders: transcript.renders.length };
    if (target !== undefined) {
      /* What its own handler throws is the press's answer, as a page's console would say it (Roadmap f-views-work-end-to-end). */
      try {
        runtime.hear({ type: "dom-event", target, event: "click" });
      } catch (error) {
        fail("error", `It threw: ${say(error)}`);
      }
      for (let turn = 0; turn < 64 && !failure; turn += 1) await new Promise<void>((resolve) => microtask(resolve));
    }
  }
  if (failure) return stringify({ ok: false, ...failure, transcript } satisfies HeadlessOutcome);

  const judged = judgeTranscript(transcript, input);
  if (!judged.ok) return stringify({ ok: false, reason: judged.reason, detail: judged.detail, transcript } satisfies HeadlessOutcome);
  return stringify({ ok: true, transcript, drawn: { parts: judged.parts, problems: judged.problems }, hardening: { removed: hardened.removed.length, sealed: hardened.sealed } } satisfies HeadlessOutcome);
}

/*
 * THE ISOLATE, MADE THE WORKER'S, before the view's script is read. The
 * console writes to the transcript; timers never fire, since a headless run
 * is one push and what it drew; `graview` is the view's one global, beside
 * the two the script leaves; and then everything outside the worker's
 * allowlist goes and what is left stays as it is. Hardening comes first so
 * that a view whose text closes its own wrapper early runs after it all the
 * same. A name that will not go stops the run, and the view never runs.
 */
const console = Object.freeze({
  log: (...said: unknown[]) => log(said.map(String).join(" ")),
  info: (...said: unknown[]) => log(said.map(String).join(" ")),
  debug: (...said: unknown[]) => log(said.map(String).join(" ")),
  warn: (...said: unknown[]) => log(said.map(String).join(" ")),
  error: (...said: unknown[]) => log(said.map(say).join(" ")),
});
let timer = 0;
const never = () => (timer += 1);
const own: readonly (readonly [string, unknown])[] = [
  ["console", console],
  ["setTimeout", never],
  ["setInterval", never],
  ["clearTimeout", () => {}],
  ["clearInterval", () => {}],
  ["queueMicrotask", microtask],
  ["graview", runtime.view],
  [HEADLESS_VIEW, view],
  [HEADLESS_ENTRY, (text: string) => run(text)],
];
for (const [name, value] of own) define(scope, name, { value, writable: true, enumerable: false, configurable: true });
hardened = harden(globalThis, ["graview", HEADLESS_VIEW, HEADLESS_ENTRY], { primitivesStay: true });
if (hardened.stuck.length > 0) fail("refused", `This isolate could not be hardened: ${hardened.stuck.join(", ")} would not go.`);
