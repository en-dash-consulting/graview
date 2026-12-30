import { choiceWords, isFrameworkKind, isoToday, type AnySchema, type Principal, type Store } from "@graview/core";
import type { ManifestAct, WorkerViewManifest } from "./manifest.js";
import { refKindsOf } from "./marks.js";
import { readsField } from "./reads-fields.js";
import { clicksItself, focusable, isKeyControl, isPress, takesRole } from "./pressable.js";
import { labelAsRead } from "./session.js";
import { declaredValues, entryFor, kindsRead, refuse, sightIsTotal, type FieldBounds, type Judged, type Prefilled, type Press, type PressedField } from "./writes.js";

/*
 * A PRESS, AS THE HOST SEES IT (FR-92): the half of the write rules that
 * reads the page. A trusted click on an element bound to an act
 * (`data-act`) is read here — its record, and the fields in its scope,
 * each the viewer's or not — and judged by `judgePress`, in the click's own
 * handler. writes.ts says why.
 *
 * WHOSE A FIELD'S VALUE IS. The host keeps, for every field the view drew,
 * what the viewer last left in it:
 *
 *   · Only an `input` event the browser marks trusted is typing. A
 *     `change` is not, for a text field: the browser raises one, trusted,
 *     when a field the view filled loses focus, and it would have passed
 *     the view's words off as the viewer's. For a choice — a checkbox, a
 *     radio, a select — the viewer's own pick is the whole value, and its
 *     trusted `input` or `change` makes it theirs.
 *   · A text field the view wrote words into is the view's until the viewer
 *     empties it. Typing one letter after the view's words leaves them
 *     there, so a field the view filled does not become the viewer's by
 *     being typed in; emptied, everything in it from then on is theirs. A
 *     view that only empties a field (after an act, say) takes nothing away.
 *   · A view that says back exactly what a field already shows has not
 *     changed it.
 *   · A pick is the viewer's choice, never the viewer's words: a radio's
 *     value and a select's options are the view's, so a picked one goes
 *     only as a value the app itself declares for the argument (an enum's,
 *     a literal's) or a record the view was shown. Otherwise a radio
 *     labeled "Yes" whose value is a hidden record's text would carry it.
 *   · A slider, a number's arrows and a date's picker move within the
 *     field's bounds, so where sight is not total the bounds are the act's
 *     argument's own (`holdBounds`), and a press that carries one moved
 *     within any others is refused. A press that carries a slider is
 *     shown to the person first, act and values in words (`Judged.ask`).
 */

const FIELD = new Set(["input", "select", "textarea"]);
const isField = (element: Element): element is HTMLInputElement => element.namespaceURI === "http://www.w3.org/1999/xhtml" && FIELD.has(element.localName);
/** A field whose whole value is one pick of the viewer's: a checkbox, a radio, a select. */
const isChoice = (field: HTMLInputElement) => field.localName === "select" || field.type === "checkbox" || field.type === "radio";
/** A field that shows nothing the view could have put there: empty, unchecked. */
const isEmpty = (field: HTMLInputElement) => (field.type === "checkbox" || field.type === "radio" ? !field.checked : field.localName !== "select" && field.value === "");

/** What a field shows now, as one string to compare. */
function shows(field: HTMLInputElement): string {
  if (field.type === "checkbox" || field.type === "radio") return `checked:${field.checked}`;
  if (field.localName === "select" && (field as unknown as HTMLSelectElement).multiple) return `selected:${[...(field as unknown as HTMLSelectElement).selectedOptions].map((option) => option.value).join("\u0000")}`;
  return `value:${field.value}`;
}

/** The fields whose arrows, picker or thumb move within `min`, `max` and `step`. */
const BOUNDED = new Set(["range", "number", "date", "time", "datetime-local", "month", "week"]);
const BOUNDS = ["min", "max", "step"] as const;

/** The bounds a field is drawn with now; undefined for one that has none to move within. */
function boundsNow(field: HTMLInputElement): FieldBounds | undefined {
  if (field.localName !== "input" || !BOUNDED.has(field.type)) return undefined;
  const says = (name: string) => (field.hasAttribute(name) ? { [name]: field.getAttribute(name)! } : {});
  return { type: field.type, ...says("min"), ...says("max"), ...says("step") };
}

export interface PressReader {
  /** An event on what the view drew: a trusted one on a field is the viewer's typing. */
  heard(event: Event, element: Element): void;
  /** The view set what a field shows: what the viewer typed there is gone. */
  filled(field: Element): void;
  /**
   * A trusted click on (or in) an element bound to an act — a tap is a
   * click — or Enter or Space on one that does not press of itself (a
   * `<span role="button">`): the press, with its record and the fields in
   * its scope. Nothing for what can never be pressed (pressable.ts).
   */
  press(event: Event, element: Element, root: Element): Press | undefined;
  /** What a press on `bound` (an element with `data-act`) would carry now: its record and the fields in its scope (FR-191: a field saved as it is typed). */
  collect(bound: Element, root: Element): Press | undefined;
  /** The fields in the scope of a press on `bound`, each with whose its value is. */
  fields(bound: Element, root: Element): readonly PressedField[];
  /** The host drew a slider over another range, which may have moved it: it stands again where the viewer last left it, or at its middle. What the view wrote there stays the view's. */
  settle(field: HTMLInputElement): void;
  /** The host filled a field from a record the view was shown (FR-150): the viewer's to edit, and to send only back where it came from. */
  prefilled(field: Element, from: Prefilled): void;
}

export function createPressReader(trusted: (event: Event) => boolean = (event) => event.isTrusted): PressReader {
  const typed = new WeakMap<Element, string>();
  /* The bounds each field had as the viewer last moved it. */
  const within = new WeakMap<Element, FieldBounds>();
  /* Fields the view wrote into, until the viewer empties them. */
  const written = new WeakSet<Element>();
  /* Fields the host filled from a record, until the viewer empties them or the view writes into them (FR-150). */
  const origins = new WeakMap<Element, Prefilled>();
  const reader: PressReader = {
    heard(event, element) {
      if (!isField(element) || !trusted(event)) return;
      if (event.type === "input" || (event.type === "change" && isChoice(element))) {
        if (isChoice(element) || isEmpty(element)) written.delete(element);
        if (isEmpty(element)) origins.delete(element);
        typed.set(element, shows(element));
        const bounds = boundsNow(element);
        if (bounds) within.set(element, bounds);
        else within.delete(element);
        /* A radio the viewer chose unchooses its group: those are the viewer's too. */
        if (element.type === "radio" && element.name) {
          const root = element.getRootNode() as ParentNode;
          for (const other of root.querySelectorAll?.('input[type="radio"]') ?? []) if ((other as HTMLInputElement).name === element.name) typed.set(other, shows(other as HTMLInputElement));
        }
      }
    },
    filled(field) {
      typed.delete(field);
      origins.delete(field);
      if (isField(field) && !isEmpty(field)) written.add(field);
      else written.delete(field);
    },
    press(event, element, root) {
      if (!trusted(event)) return undefined;
      const bound = element.closest("[data-act]");
      /* A field saved as it is typed (FR-191) is bound to its act, but a click into it to type is not a press; nor is one on an option or a label. */
      if (!bound || !isPress(bound)) return undefined;
      const key = event.type === "keydown" ? (event as KeyboardEvent).key : undefined;
      /* A key presses only what has the keyboard, and only what would not click of itself: a button's Enter is its click already. */
      if (event.type !== "click" && !((key === "Enter" || key === " ") && element === bound && !clicksItself(bound))) return undefined;
      return reader.collect(bound, root);
    },
    collect(bound, root) {
      if (!bound.hasAttribute("data-act") || !root.contains(bound)) return undefined;
      const record = bound.closest("[data-record]");
      return { as: bound.getAttribute("data-act") ?? "", ...(record && root.contains(record) ? { record: record.getAttribute("data-record")! } : {}), fields: reader.fields(bound, root) };
    },
    fields(bound, root) {
      const scope = bound.closest("fieldset, [role='group']") ?? root;
      const fields: PressedField[] = [];
      for (const one of scope.querySelectorAll("input[name], select[name], textarea[name]")) {
        const field = one as HTMLInputElement;
        const mine = !written.has(field) && typed.get(field) === shows(field);
        if (field.type === "radio") {
          if (!field.checked) continue;
          fields.push({ name: field.name, value: field.value, typed: mine, empty: false, chosen: true });
          continue;
        }
        if (field.localName === "select") {
          /*
           * A select the host filled from the record (a relation's records, an
           * enum's choices) goes as picked, unchanged or not, only back where
           * it came from — and only while every option it holds is one the host
           * made, or a blank: one the view drew into it since makes it the view's.
           */
          const select = field as unknown as HTMLSelectElement;
          const from = mine ? origins.get(field) : undefined;
          const hosts = !from || [...select.options].every((option) => HOST_OPTIONS.has(option) || option.value === "");
          if (from && !hosts) {
            fields.push({ name: field.name, value: field.value, typed: false, empty: false, chosen: true });
            continue;
          }
          fields.push({ name: field.name, value: field.value, typed: mine, empty: field.value === "" && !mine, chosen: true, ...(from ? { from } : {}) });
          continue;
        }
        if (field.type === "checkbox") {
          fields.push({ name: field.name, value: field.checked, typed: mine, empty: !field.checked && !written.has(field) && !mine });
          continue;
        }
        const numeric = field.type === "number" || field.type === "range";
        const value = numeric && field.value !== "" && Number.isFinite(field.valueAsNumber) ? field.valueAsNumber : field.value;
        const from = mine ? origins.get(field) : undefined;
        fields.push({ name: field.name, value, typed: mine, empty: field.value === "" && !mine, ...(from ? { from } : {}), ...(mine && within.has(field) ? { bounds: within.get(field)! } : {}) });
      }
      return fields;
    },
    settle(field) {
      if (written.has(field)) return;
      const left = typed.get(field);
      field.value = left?.startsWith("value:") ? left.slice("value:".length) : "";
    },
    prefilled(field, from) {
      written.delete(field);
      origins.set(field, from);
      typed.set(field, shows(field as HTMLInputElement));
    },
  };
  return reader;
}

/* What the host gave the keyboard or a role, so it is taken back when the element stops being a press; and whether it was bound to an act. */
const marked = new WeakMap<Element, { readonly tab: boolean; readonly role: boolean; readonly bound: boolean }>();

const unmark = (element: Element, had: { readonly tab: boolean; readonly role: boolean }) => {
  if (had.tab) element.removeAttribute("tabindex");
  if (had.role && element.getAttribute("role") === "button") element.removeAttribute("role");
  element.removeAttribute("data-graview-press");
  marked.delete(element);
};

/**
 * EVERY PRESS THE VIEW DREW, MADE ONE (0.1.45): each element under `root`
 * bound to an act that does not press of itself — a `<span role="button">`,
 * a `<div>`, an SVG `<g>` — is given the keyboard, is a button to assistive
 * technology unless it says a role of its own, and is drawn as something to
 * press (`data-graview-press`, open-draw.ts). And each control the view drew
 * itself and hears with `graview.on("click")` (`isKeyControl`, 0.1.47) — a
 * `role="button"`, `"checkbox"`, `"switch"` or `"tab"`, an `aria-pressed`,
 * an `aria-expanded` — is given the keyboard where it has none and drawn as
 * something to press, so Enter and Space reach it (open-draw.ts). Run after
 * each batch the view draws.
 */
export function markPresses(root: ParentNode): void {
  for (const element of root.querySelectorAll("[data-act], [data-graview-press], [role], [aria-pressed], [aria-expanded]")) {
    const had = marked.get(element);
    const bound = isPress(element) && !clicksItself(element) && !isField(element);
    /* The role the view gave it, not the button's the host did. */
    const control = !bound && isKeyControl(element, had?.role ? null : element.getAttribute("role"));
    if (had && (had.bound !== bound || !(bound || control))) unmark(element, had);
    if ((bound || control) && !marked.has(element)) {
      const tab = !focusable(element);
      const role = bound && takesRole(element);
      if (tab) element.setAttribute("tabindex", "0");
      if (role) element.setAttribute("role", "button");
      element.setAttribute("data-graview-press", "");
      marked.set(element, { tab, role, bound });
    }
  }
}

/* The pictures the host said nothing of, so it takes that back when one is given a name or a press. */
const quieted = new WeakSet<Element>();

/**
 * A PICTURE THAT SAYS NOTHING IS SAID NOTHING OF (0.1.47): an `<svg>` the
 * view gave no role, no `aria-label` or `aria-labelledby` and no `<title>`
 * — an icon beside words, a decoration — is hidden from assistive
 * technology (`aria-hidden="true"`), unless something inside it takes the
 * keyboard or is a link or a press. Run after each batch, once links and
 * presses are marked.
 */
export function quietPictures(root: ParentNode): void {
  for (const svg of root.querySelectorAll("svg")) {
    const says = svg.hasAttribute("role") || svg.hasAttribute("aria-label") || svg.hasAttribute("aria-labelledby") || [...svg.children].some((child) => child.localName === "title");
    const holds = svg.hasAttribute("tabindex") || svg.hasAttribute("data-graview-link") || svg.hasAttribute("data-graview-press") || svg.querySelector("[tabindex], [data-graview-link], [data-graview-press], a") !== null;
    const quiet = !says && !holds;
    if (quiet && !quieted.has(svg) && !svg.hasAttribute("aria-hidden")) {
      svg.setAttribute("aria-hidden", "true");
      quieted.add(svg);
    } else if (!quiet && quieted.has(svg)) {
      svg.removeAttribute("aria-hidden");
      quieted.delete(svg);
    }
  }
}

/*
 * A FIELD SAVED AS IT IS TYPED (FR-191).
 *
 * A view's code is never handed what the person types where sight is not
 * total (writes.ts), so typed words reached an act only by a press on a
 * button. A field may instead carry its act itself and say when it saves:
 *
 *   <fieldset data-record="call:todd">
 *     <textarea name="notes" data-prefill="notes" data-act="save-notes"
 *               data-save="input" data-debounce="1500"></textarea>
 *   </fieldset>
 *
 *   · `data-save="input"`: the person's typing (a trusted `input`) saves it
 *     once they pause for `data-debounce` milliseconds (1 000 by default,
 *     held to 250–10 000), and leaving the field (its trusted `change`)
 *     saves at once what was still waiting, so nothing typed is lost.
 *   · `data-save="change"`: it saves on its trusted `change` alone — a pick,
 *     or a text field left.
 *
 * A save is a press in every way but the click: the act is the field's
 * `data-act`, its record and fields are read as a press reads them
 * (`collect`), and `judgePress` holds it to the same rules — only what the
 * person typed, a prefilled value only back where it came from, under the
 * viewer's grants. The host saves; the view's code holds nothing, and can
 * neither start a save (it cannot raise a trusted event) nor carry one
 * anything the person did not type. The view hears the outcome as an
 * `acted` event on the field.
 */

/** How long a field saved as it is typed waits for the person to pause, when `data-debounce` does not say. */
export const SAVE_DEBOUNCE_MS = 1_000;

/** How long a field waits before it saves: its `data-debounce`, in milliseconds, held to 250–10 000. */
export function saveDebounceOf(field: Element): number {
  const said = field.getAttribute("data-debounce")?.trim();
  const ms = said ? Number(said) : Number.NaN;
  return Number.isFinite(ms) ? Math.min(10_000, Math.max(250, Math.round(ms))) : SAVE_DEBOUNCE_MS;
}

export interface Saver {
  /** An event on what the view drew, after the reader heard it: the person's typing in a field marked `data-save` saves it, now or once they pause. */
  heard(event: Event, element: Element, root: Element): void;
  /** Save now whatever is still waiting: the view is going. */
  flush(): void;
  /** How many fields are waiting to save. */
  readonly waiting: number;
}

export interface SaverOptions {
  readonly reader: PressReader;
  /** Run the act a field's save asked for: judged by `judgePress`, as a press is. */
  readonly save: (press: Press, field: Element) => void;
  readonly trusted?: (event: Event) => boolean;
  readonly timers?: { set(run: () => void, ms: number): unknown; clear(handle: unknown): void };
}

export function createSaver(options: SaverOptions): Saver {
  const trusted = options.trusted ?? ((event: Event) => event.isTrusted);
  const timers = options.timers ?? { set: (run: () => void, ms: number) => setTimeout(run, ms), clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
  const waiting = new Map<Element, { readonly root: Element; readonly handle: unknown }>();
  const save = (field: Element, root: Element) => {
    const one = waiting.get(field);
    if (one) timers.clear(one.handle);
    waiting.delete(field);
    const press = options.reader.collect(field, root);
    if (press) options.save(press, field);
  };
  return {
    heard(event, element, root) {
      if (!isField(element) || !trusted(event) || !element.hasAttribute("data-act")) return;
      const when = element.getAttribute("data-save");
      if (event.type === "input" && when === "input") {
        const one = waiting.get(element);
        if (one) timers.clear(one.handle);
        waiting.set(element, { root, handle: timers.set(() => save(element, root), saveDebounceOf(element)) });
      } else if (event.type === "change" && (when === "change" || (when === "input" && waiting.has(element)))) save(element, root);
    },
    flush() {
      for (const [field, { root }] of [...waiting]) save(field, root);
    },
    get waiting() {
      return waiting.size;
    },
  };
}

/*
 * A FIELD THAT STEPS, OVER THE ACT'S OWN RANGE. Where the app's sight is not
 * total, the host draws `min`, `max` and `step` on a field bound to an act
 * from that act's argument (a field's `min`, `max` and `step` in the
 * declaration), whatever the view said: a slider for `score` from 0 to 10
 * runs from 0 to 10. An argument that declares none has the browser's own —
 * a slider from 0 to 100. A date's, a time's: none, but today, which a view
 * may keep as its least or its most. A field no act takes is the view's to
 * bound.
 */

/** The bounds a field for this argument is drawn with, by its type. */
export function boundsOfArg(schema: unknown, type: string): Omit<FieldBounds, "type"> {
  if (type !== "range" && type !== "number") return {};
  let at = schema as { _zod?: { def?: Record<string, unknown> } } | undefined;
  while (at?._zod?.def && "innerType" in at._zod.def) at = at._zod.def["innerType"] as typeof at;
  const defs = ((at?._zod?.def?.["checks"] ?? []) as readonly { _zod?: { def?: { check?: string; value?: unknown; inclusive?: boolean; format?: string } } }[]).flatMap((check) => check._zod?.def ?? []);
  const whole = [at?._zod?.def as { format?: string } | undefined, ...defs].some((def) => /int/.test(def?.format ?? ""));
  let [min, max, step]: (number | undefined)[] = [undefined, undefined, whole ? 1 : undefined];
  for (const def of defs) {
    if (typeof def.value !== "number" || !Number.isFinite(def.value)) continue;
    /* More than 4, of whole numbers, starts at 5; of any others, at 4, which the act refuses by itself. */
    const next = def.inclusive || !whole || !Number.isInteger(def.value) ? 0 : 1;
    if (def.check === "multiple_of") step = def.value;
    else if (def.check === "greater_than") min = Math.max(min ?? -Infinity, def.value + next);
    else if (def.check === "less_than") max = Math.min(max ?? Infinity, def.value - next);
  }
  /* A slider has both ends: the browser's own 0 to 100 where they fit what is declared, and else a hundred on from the end that is. */
  if (type === "range") {
    const from = min ?? (max !== undefined && max <= 0 ? max - 100 : 0);
    const to = max ?? (from >= 100 ? from + 100 : 100);
    /* Said no step: a hundredth of the slider, to a power of ten. */
    const by = step ?? 10 ** Math.floor(Math.log10(Math.max(Number.MIN_VALUE, to - from) / 100));
    return { min: String(from), max: String(to), step: String(by) };
  }
  /* A number takes any step where none is said, and one that starts nowhere steps from where it stands. */
  return { ...(min !== undefined ? { min: String(min) } : {}), ...(max !== undefined ? { max: String(max) } : {}), step: min === undefined || step === undefined ? "any" : String(step) };
}

/** Whether a field moved within these bounds was moved within the argument's own. */
export function boundsFit(schema: unknown, bounds: FieldBounds, today?: string): boolean {
  const own = boundsOfArg(schema, bounds.type);
  const aDate = bounds.type === "date";
  return BOUNDS.every((name) => bounds[name] === own[name] || (aDate && name !== "step" && today !== undefined && bounds[name] === today));
}

/**
 * Each field an act beside it takes that is drawn with other bounds than
 * the act's argument has, with the argument's: none where the app's sight is
 * total. The act is the field's own (one saved as it is typed), or one whose
 * fieldset or group holds it, or one bound in no group.
 */
export function boundsBeside<S extends AnySchema>(fields: readonly { readonly name: string; readonly bounds: FieldBounds; readonly acts: readonly string[] }[], store: Store<S>, manifest: WorkerViewManifest): readonly (Omit<FieldBounds, "type"> | undefined)[] {
  if (fields.length === 0 || sightIsTotal(store, kindsRead(manifest))) return fields.map(() => undefined);
  const shapes = new Map(store.allMutations().map((one) => [one.name, (one.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {}] as const));
  const today = store.today() ?? isoToday();
  return fields.map(({ name, bounds, acts }) => {
    const shape = acts.map((as) => shapes.get(entryFor(manifest, as)?.act ?? "")).find((one) => one !== undefined && Object.hasOwn(one, name));
    return shape === undefined || boundsFit(shape[name], bounds, today) ? undefined : boundsOfArg(shape[name], bounds.type);
  });
}

/** Draw each field an act beside it takes with that argument's own bounds. Run after each batch the view draws; nothing where the app's sight is total. */
export function holdBounds<S extends AnySchema>(root: ParentNode, store: Store<S>, manifest: WorkerViewManifest, reader?: PressReader): void {
  const found = [...root.querySelectorAll("input[name]")].flatMap((one) => {
    const field = one as HTMLInputElement;
    const bounds = boundsNow(field);
    return bounds ? [{ field, name: field.name, bounds }] : [];
  });
  if (found.length === 0) return;
  const presses = [...root.querySelectorAll("[data-act]")].map((act) => ({ act, scope: act.closest("fieldset, [role='group']"), as: act.getAttribute("data-act") ?? "" }));
  const fields = found.map((one) => {
    const near = presses.filter(({ act, scope }) => act === one.field || !scope || scope.contains(one.field));
    return { ...one, acts: near.sort((a, b) => Number(b.act === one.field) - Number(a.act === one.field) || Number(b.scope !== null) - Number(a.scope !== null)).map(({ as }) => as) };
  });
  const today = store.today() ?? isoToday();
  for (const [at, own] of boundsBeside(fields, store, manifest).entries()) {
    if (!own) continue;
    const { field } = fields[at]!;
    for (const name of BOUNDS) {
      if (own[name] !== undefined) field.setAttribute(name, own[name]);
      else if (field.type !== "date" || name === "step" || field.getAttribute(name) !== today) field.removeAttribute(name);
    }
    if (field.type === "range") reader?.settle(field);
  }
}

/** The options the host made in a select it filled: a press goes as the person's only while every option is one of these, or a blank the view drew before. */
const HOST_OPTIONS = new WeakSet<Element>();

/** A text field the host may fill: a textarea, or an input that holds words or a number. */
const FILLABLE = new Set(["text", "search", "email", "url", "tel", "number"]);

/**
 * THE HOST FILLS WHAT A VIEW MARKED (FR-150): each `input` or `textarea`
 * under `root` with `data-prefill="<field>"` and the same `name`, empty and
 * not filled by the view, is filled with what `valueOf` says that field of
 * its bound record holds — or left empty, when it says nothing. writes.ts
 * (`prefillOf`) says when it says something. Run after each batch the view
 * draws; a field it has filled, or found holding something, is not looked
 * at again.
 */
export function fillPrefills(
  root: ParentNode & Node,
  reader: PressReader,
  done: WeakSet<Element>,
  valueOf: (asked: { readonly record: string; readonly field: string; readonly acts: readonly string[] }) => string | undefined,
  selectOf?: (asked: { readonly record: string; readonly field: string; readonly arg: string; readonly acts: readonly string[] }) => SelectFill | undefined,
  /** Whether a record's field is text still on its way (Graview HQ feature:f-page-keeps-its-copy): its field waits, read-only and empty, and is filled whole once it is here. */
  waiting?: (asked: { readonly record: string; readonly field: string }) => boolean,
): void {
  /* The record a field is bound to, and the acts beside it: `data-record` on it or around it, else the one record every act in its fieldset is bound to. */
  const boundOf = (field: Element) => {
    const scope = field.closest("fieldset, [role='group']") ?? root;
    const acts = [...scope.querySelectorAll("[data-act]")];
    const around = field.closest("[data-record]");
    const records = new Set(acts.map((act) => act.closest("[data-record]")?.getAttribute("data-record")).filter((id): id is string => typeof id === "string"));
    const record = around && root.contains(around) ? around.getAttribute("data-record") : records.size === 1 ? [...records][0] : undefined;
    return record ? { record, acts: acts.map((act) => act.getAttribute("data-act") ?? "") } : undefined;
  };
  if (selectOf) for (const one of root.querySelectorAll("select[data-prefill]")) {
    const select = one as HTMLSelectElement;
    if (done.has(select) || select.multiple) continue;
    const asked = select.getAttribute("data-prefill") ?? "";
    const arg = select.getAttribute("name") ?? "";
    if (asked === "" || arg === "") continue;
    /* Options the view drew itself make it the view's select, as ever: only an empty one, or one whose options are all blank placeholders, is the host's to fill. */
    const drawn = [...select.querySelectorAll("option")];
    if (drawn.some((option) => option.value !== "")) {
      done.add(select);
      continue;
    }
    const bound = boundOf(select);
    if (!bound) continue;
    const fill = selectOf({ record: bound.record, field: asked, arg, acts: bound.acts });
    if (!fill) continue;
    done.add(select);
    const doc = select.ownerDocument;
    /* Nothing linked or chosen yet: a blank first, so the first record is never picked for the person. */
    /* The host's select, drawn as the browser draws one, each option as the host wrote it. */
    select.style.setProperty("appearance", "auto", "important");
    const made = (value: string, label: string) => {
      const option = doc.createElement("option");
      option.value = value;
      option.textContent = label;
      option.style.setProperty("all", "revert", "important");
      HOST_OPTIONS.add(option);
      select.append(option);
    };
    if (fill.value === "" && drawn.length === 0) made("", "");
    for (const choice of fill.options) made(choice.value, choice.label);
    select.value = fill.value;
    reader.prefilled(select, { record: bound.record, field: asked, value: fill.value, options: fill.options.map((choice) => choice.value), ...(fill.relation ? { relation: true as const } : {}) });
  }
  for (const one of root.querySelectorAll("input[data-prefill], textarea[data-prefill]")) {
    const field = one as HTMLInputElement;
    if (done.has(field)) continue;
    const asked = field.getAttribute("data-prefill") ?? "";
    if (asked === "" || field.getAttribute("name") !== asked) continue;
    if (field.localName === "input" && !FILLABLE.has(field.type)) continue;
    const bound = boundOf(field);
    // Asked first, whatever is in it: a field over text still on its way waits, read-only, so nothing typed over it saves as the whole text.
    if (bound && waiting?.({ record: bound.record, field: asked })) {
      // Never filled with its first words: a save of them would write them as the whole text.
      if (!field.hasAttribute("data-graview-waiting")) {
        field.setAttribute("data-graview-waiting", field.readOnly ? "read-only" : "");
        field.readOnly = true;
      }
      continue;
    }
    if (field.hasAttribute("data-graview-waiting")) {
      field.readOnly = field.getAttribute("data-graview-waiting") === "read-only";
      field.removeAttribute("data-graview-waiting");
      // Typed into before it was read-only, or by a script: what it holds is not the record's text, so it starts from it.
      field.value = "";
    }
    /* Something is in it already — the view's words, or the viewer's: the host writes over neither. */
    if (field.value !== "") {
      done.add(field);
      continue;
    }
    if (!bound) continue;
    const { record } = bound;
    const value = valueOf({ record, field: asked, acts: bound.acts });
    if (value === undefined) continue;
    field.value = value;
    done.add(field);
    /* A field that cannot hold the value whole — a number field handed words, a one-line field handed paragraphs — is left empty: what it would send is not what the record holds. */
    if (field.value !== value) {
      field.value = "";
      continue;
    }
    reader.prefilled(field, { record, field: asked, value });
  }
}

/** The graph a seat is served, as a press reads it. */
interface ServedGraph {
  getNode(id: string): unknown;
  out(id: string, relation: string): readonly { readonly id: string }[];
}

/** An act the viewer's press asked for: its arguments from the bound record, the manifest and what the viewer typed. */
export function judgePress<S extends AnySchema>(store: Store<S>, principal: Principal, manifest: WorkerViewManifest, shown: ReadonlySet<string>, press: Press): Judged {
  const entry = entryFor(manifest, press.as);
  if (!entry) return refuse("undeclared", `This view may not ask for “${press.as}”: its manifest does not name it.`);
  const mutation = store.allMutations().find((one) => one.name === entry.act);
  if (!mutation) return refuse("unknown-act", "There is no act by that name here.");
  const args: Record<string, unknown> = {};
  if (press.record !== undefined) {
    const arg = entry.record ?? mutation.subject?.arg;
    if (!arg) return refuse("unbound", `“${press.as}” is not done to a record.`);
    if (!shown.has(press.record)) return refuse("unbound", "That press is bound to a record this view was not shown.");
    args[arg] = press.record;
  }
  for (const [name, value] of Object.entries(entry.constants ?? {})) {
    if (name in args) return refuse("malformed", `“${name}” is both the bound record and a constant.`);
    args[name] = value;
  }
  /* The act's arguments, by name: its input object's own keys. */
  const shape = (mutation.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  const declared = new Set(Object.keys(shape));
  const total = sightIsTotal(store, kindsRead(manifest));
  /* What the seat is served: a record's value is read as they see it, never as the store keeps it. */
  const served = store.seenBy(principal).graph;
  const seen = new Set<string>();
  let ask: true | undefined;
  for (const field of press.fields) {
    if (!declared.has(field.name) || field.name in args) continue;
    if (seen.has(field.name)) return refuse("malformed", `Two fields here are called “${field.name}”.`);
    seen.add(field.name);
    const arg = shape[field.name];
    if (!total && field.typed && field.bounds && !boundsFit(arg, field.bounds, store.today() ?? isoToday())) return refuse("untyped", `“${field.name}” was moved within other bounds than the act declares, so it was not sent: the host draws a slider, a number and a date with the argument's own min, max and step.`);
    if (!total && field.typed && field.bounds?.type === "range") ask = true;
    /*
     * A BLANK THAT IS NO VALUE OF THE ARGUMENT (Roadmap f-views-work-end-to-end):
     * a number field emptied, a date never picked. Sent as "", it was refused
     * by the act's own schema and the press said nothing; it is left out, or
     * sent as null to clear the field where the host filled it from the
     * record and the argument takes null.
     */
    if (!field.chosen && field.value === "" && !accepts(arg, "")) {
      if (field.typed && field.from && accepts(arg, null)) args[field.name] = null;
      continue;
    }
    if (field.typed && field.chosen && field.from?.options) {
      /*
       * A SELECT THE HOST FILLED (HQ f-view-select-prefill): the records the
       * act may link, or the field's choices, the record's own selected. It
       * goes as picked, unchanged or not, but only one of what the host
       * offered, and only back to the record it was filled from by an act
       * that writes it there: the relation it links, or the field it sets.
       */
      const from = field.from;
      const back = press.record === from.record && (from.relation ? linksBack(store, entry, from.record, from.field, field.name) : field.name === from.field && writesBack(store, entry, from.record, from.field));
      if (!back) return refuse("untyped", `“${field.name}” was filled in from a record for an act that writes it back there, not for this one, so it was not sent.`);
      if (field.value === "") continue;
      if (!from.options!.includes(String(field.value))) return refuse("untyped", `“${field.name}” holds a value the host did not offer, so it was not sent.`);
      /* Untouched since it was filled: what the record holds now, never the copy it was filled with, which another seat may have changed since. */
      /* What it holds now goes only where it is among what the host offered: a link since made to a record the view was not shown is not sent. */
      const now = String(field.value) === from.value ? heldNow(served, from) : field.value;
      if (now === undefined || !from.options!.includes(String(now))) continue;
      args[field.name] = declaredValues(arg)?.find((one) => String(one) === String(now)) ?? now;
    } else if (field.typed && field.chosen) {
      /* The viewer picked it; the view wrote it. It goes only as one of the app's own values, or a record the view was shown. */
      const value = declaredValues(shape[field.name])?.find((one) => String(one) === String(field.value));
      if (value !== undefined) args[field.name] = value;
      else if (typeof field.value === "string" && shown.has(field.value)) args[field.name] = field.value;
      else return refuse("untyped", `“${field.name}” was a choice among the view's own words, not one this app declares, so it was not sent.`);
    } else if (field.typed && field.from && !(press.record === field.from.record && field.name === field.from.field && writesBack(store, entry, field.from.record, field.from.field)))
      /* Filled by the host from a record: it goes only back into the field it came from (FR-150). */
      return refuse("untyped", `“${field.name}” was filled in from a record for an act that writes it back there, not for this one, so it was not sent.`);
    else if (field.typed && field.from && String(field.value) === field.from.value)
      /* Filled and untouched since: the record's value as it is now, never the copy it was filled with, which another seat may have changed since. */
      args[field.name] = (served.getNode(field.from.record) as Record<string, unknown> | undefined)?.[field.name] ?? field.value;
    else if (field.typed) args[field.name] = asNumber(arg, field.value);
    else if (!field.empty) {
      /* A default the view wrote (value="0"): sent where it can carry nothing the view read (`viewDefault`). */
      const value = asNumber(arg, field.value);
      if (viewDefault(served, manifest, arg, value, press.record !== undefined && writesBack(store, entry, press.record, field.name) ? press.record : undefined, field.name)) args[field.name] = value;
      else if (field.chosen) return refuse("untyped", `“${field.name}” was filled in by the view, not typed by you, so it was not sent: a select the host fills from the record says data-prefill with the field or relation it shows, and draws no options.`);
      else return refuse("untyped", `“${field.name}” was filled in by the view, not typed by you, so it was not sent.`);
    }
  }
  return { ok: true, name: entry.act, args, ...(ask ? { ask } : {}) };
}

/**
 * A NUMBER TYPED AS WORDS (HQ f-view-select-prefill): a number argument
 * typed into `<input inputmode="numeric">`, or any field that is no
 * `type="number"`, reaches the host as text, and the act refused "3" where
 * it takes 3. Words the argument does not take, that say a finite number it
 * does, go as that number. Anything else goes as it was typed, for the act
 * to judge.
 */
export function asNumber(schema: unknown, value: string | number | boolean): string | number | boolean {
  if (typeof value !== "string" || value.trim() === "" || accepts(schema, value)) return value;
  const number = Number(value.trim());
  return Number.isFinite(number) && accepts(schema, number) ? number : value;
}

/** Whether an argument's own schema takes this value. */
export function accepts(schema: unknown, value: unknown): boolean {
  const parse = (schema as { safeParse?: (value: unknown) => { success: boolean } } | undefined)?.safeParse;
  return typeof parse === "function" ? parse.call(schema, value).success : false;
}

/** The default an argument declares (`.default(x)`), through `optional()` and the like. */
function declaredDefault(schema: unknown): { readonly value: unknown } | undefined {
  let at = schema as { _zod?: { def?: Record<string, unknown> } } | undefined;
  for (let depth = 0; depth < 8 && at?._zod?.def; depth += 1) {
    const def = at._zod.def;
    if (def["type"] === "default" || def["type"] === "prefault") {
      const value = def["defaultValue"];
      return { value: typeof value === "function" ? (value as () => unknown)() : value };
    }
    if (!("innerType" in def)) return undefined;
    at = def["innerType"] as typeof at;
  }
  return undefined;
}

/*
 * A DEFAULT THE VIEW WROTE INTO A FIELD (Roadmap f-views-work-end-to-end).
 * A field the view filled is the view's, and a press carrying it is refused
 * where some members may not see some records, so its words cannot be put
 * in the person's mouth. But a form that offers `<input type="number"
 * value="0">` was refused for the 0. It is sent when it can carry nothing
 * the view read: where it is a zero or false, the value that says nothing,
 * or the argument's own declared default; or where it is what the bound
 * record holds in that field now, for an act that writes it back there.
 * The argument's schema must take it, as ever. Any other words the view
 * wrote stay the view's, and a press carrying them is refused.
 */
function viewDefault(served: ServedGraph, manifest: WorkerViewManifest, arg: unknown, value: string | number | boolean, record: string | undefined, name: string): boolean {
  if (!accepts(arg, value)) return false;
  if (value === 0 || value === false || value === "0") return true;
  const declared = declaredDefault(arg);
  if (declared && Object.is(declared.value, value)) return true;
  if (record === undefined) return false;
  // As the seat is served it: a field its sight keeps holds nothing a press can match.
  const node = served.getNode(record) as Record<string, unknown> | undefined;
  // Held to what the view reads: a field it does not read is none whose value its words may match (`reads.fields`).
  if (!node || !readsField(manifest.reads, String(node["kind"]), name)) return false;
  const held = node[name];
  return held !== undefined && held !== null && String(held) === String(value);
}

/*
 * A FIELD THE HOST FILLS FROM THE RECORD (FR-150).
 *
 * A view cannot fill a field (above), so a view that offered to change a
 * three-thousand-character draft asked the person to type all of it again.
 * So the HOST fills it. A view marks a field with what it holds —
 * `<textarea name="draft" data-prefill="draft">` inside an act's
 * `fieldset` — and the host writes the record's own value into it, read
 * through the viewer's sight, when every one of these holds:
 *
 *   · the field's `name` is the field it asks for, and the record is the one
 *     the field is bound to (`data-record` on it or around it, else the one
 *     record every act in its `fieldset` is bound to), one the view was
 *     shown;
 *   · an act in its `fieldset` is named in the manifest, is done to that
 *     record, takes that field as an argument and declares it WRITES it
 *     (`writes`), writes no other record's fields (`writesOther`), and this
 *     viewer may run it on that record;
 *   · the value is text or a number, and the field holds it whole.
 *
 * The value is then the viewer's, as if they had typed it, and they edit it
 * in place: what they type after it is theirs too. But it goes only back
 * where it came from. A press carries a filled field only to an act that
 * writes that field of that same record (`writesBack`); any other press
 * carrying it is refused `untyped`. A view that sets the field after the
 * host filled it makes it the view's, as ever.
 *
 * Nothing leaks by it. The value is a field of a record the view was shown,
 * so the view could already read it in its props; the host hands it nothing
 * the viewer may not see, and nothing that is not in the record. And it can
 * be written only into the field it came from, on the record it came from,
 * by an act the viewer may run there: the most a view can do with it is
 * have the person save a field as it was.
 */

/** Whether an act, as the manifest names it, writes this field of this record back: done to it, taking the field, writing it, and no other record's. */
export function writesBack<S extends AnySchema>(store: Store<S>, entry: ManifestAct, record: string, field: string): boolean {
  const mutation = store.allMutations().find((one) => one.name === entry.act);
  const subject = mutation?.subject;
  if (!mutation || !subject) return false;
  if ((entry.record ?? subject.arg) !== subject.arg || field === subject.arg || Object.hasOwn(entry.constants ?? {}, field)) return false;
  if (!Object.hasOwn((mutation.input as { shape?: Record<string, unknown> }).shape ?? {}, field)) return false;
  if (Object.keys(mutation.writesOther ?? {}).length > 0) return false;
  const kind = store.graph.getNode(record)?.kind as string | undefined;
  const definition = kind === undefined ? undefined : store.schema.tryDefinition(kind);
  if (!definition || (subject.kinds !== "*" && !(subject.kinds as readonly string[]).includes(kind!))) return false;
  if (!Object.hasOwn((definition.fields as { shape?: Record<string, unknown> }).shape ?? {}, field)) return false;
  /*
   * Only what the act DECLARES it `writes` (every act a document compiles
   * declares it). A TypeScript act that declares nothing may do anything
   * with an argument named like a field — copy it into a record other seats
   * read — so a record's value is never handed to it unasked.
   */
  return mutation.writes?.includes(field) ?? false;
}

/** What the host fills a field with: one field of a record the view was shown, as the viewer sees it, when an act bound beside it writes it back and the viewer may run it there. */
export function prefillOf<S extends AnySchema>(
  store: Store<S>,
  principal: Principal,
  manifest: WorkerViewManifest,
  shown: ReadonlySet<string>,
  asked: { readonly record: string; readonly field: string; readonly acts: readonly string[] },
): string | undefined {
  if (!shown.has(asked.record)) return undefined;
  // Text still on its way is never a field's value: its first words saved back would stand as the whole text (Graview HQ feature:f-page-keeps-its-copy).
  if (store.isDeferred?.(asked.record, asked.field)) return undefined;
  const node = store.seenBy(principal).graph.getNode(asked.record) as Record<string, unknown> | undefined;
  if (!node) return undefined;
  // A field the view does not read is none the host fills for it (`reads.fields`, Graview HQ feature:f-view-declares-what-it-reads).
  if (!readsField(manifest.reads, String(node["kind"]), asked.field)) return undefined;
  const writable = asked.acts.some((as) => {
    const entry = entryFor(manifest, as);
    if (!entry || !writesBack(store, entry, asked.record, asked.field)) return false;
    const subject = store.allMutations().find((one) => one.name === entry.act)!.subject!;
    return store.permits({ name: entry.act, args: { [subject.arg]: asked.record } }, principal).ok;
  });
  if (!writable) return undefined;
  const value = node[asked.field];
  return typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : undefined;
}

/*
 * A SELECT THE HOST FILLS FROM THE RECORD (HQ f-view-select-prefill).
 *
 * A view that showed a run's driver as "current value, change it here" drew
 * `<select name="to">` of the adults with the driver selected, and a press
 * of Reassign beside it was refused: the options and the `selected` were
 * the view's, so the pick was the view's, not the person's. It still is.
 * So the HOST draws the options. A view marks an empty select with what it
 * shows, inside an act's fieldset:
 *
 *   <fieldset data-record="run:tue">
 *     <select name="to" data-prefill="driver"></select>
 *     <button data-act="reassign-run">Reassign</button>
 *   </fieldset>
 *
 *   · A RELATION of the record's kind (`data-prefill="driver"`): an act
 *     beside it is done to the record, links that relation (`connects`),
 *     and takes the select's `name` as the record at its far end. The host
 *     fills it with every record of the kinds that argument takes that the
 *     view was shown (so its manifest reads that kind), by label, and
 *     selects the record's own link. A relation of one only.
 *   · A CHOICE field of the record (`data-prefill="status" name="status"`):
 *     an act beside it writes that field back (`writesBack`, as for a text
 *     field). The host fills it with the field's choices, in the words every
 *     face says them, and selects the value it holds.
 *
 * Either way the viewer may run the act on the record, the select holds no
 * option with a value the view drew (a blank placeholder may stay first),
 * and a record with nothing linked or chosen shows a blank, never the first
 * record picked for the person. A press sends what the select shows,
 * unchanged or picked, as the person's: only a value the host offered, and
 * only to an act that writes it back to that record (`judgePress`). A view
 * that sets the select's value makes it the view's, as ever.
 */

/** What the host fills a select with: the options, each a value and the words it is said in, and the value selected ("" for none). */
export interface SelectFill {
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly value: string;
  /** Filled from a relation: the argument takes the record at its far end. */
  readonly relation?: true;
}

/** Whether an act, as the manifest names it, links this relation of this record to the record its argument `arg` names: done to it, connecting the relation (one link of it), `arg` a record of the kinds the relation reaches, and writing no other record's fields. */
export function linksBack<S extends AnySchema>(store: Store<S>, entry: ManifestAct, record: string, relation: string, arg: string): boolean {
  const mutation = store.allMutations().find((one) => one.name === entry.act);
  const subject = mutation?.subject;
  if (!mutation || !subject || (entry.record ?? subject.arg) !== subject.arg || arg === subject.arg || Object.hasOwn(entry.constants ?? {}, arg)) return false;
  if (!(mutation.connects ?? []).includes(relation) || Object.keys(mutation.writesOther ?? {}).length > 0) return false;
  const takes = refKindsOf(((mutation.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {})[arg]);
  if (!takes) return false;
  const kind = store.graph.getNode(record)?.kind as string | undefined;
  const definition = kind === undefined ? undefined : store.schema.tryDefinition(kind);
  if (!definition || (subject.kinds !== "*" && !(subject.kinds as readonly string[]).includes(kind!))) return false;
  const declared = own((definition.edges ?? {}) as Record<string, { readonly to: readonly string[] | "*"; readonly cardinality?: string }>, relation);
  /* A relation of one: a select shows one link, and a press of it unchanged must not add a second. */
  if (!declared || declared.cardinality !== "one") return false;
  return takes.includes("*") || declared.to === "*" || takes.some((one) => (declared.to as readonly string[]).includes(one));
}

const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

/** What a record holds now where a select was filled from it: its one link of the relation, or the field's value. */
function heldNow(served: ServedGraph, from: Prefilled): unknown {
  if (from.relation) return served.out(from.record, from.field)[0]?.id;
  const value = (served.getNode(from.record) as Record<string, unknown> | undefined)?.[from.field];
  return value === null ? undefined : value;
}

/** What the host fills a select marked `data-prefill` with, as the viewer sees it; nothing where no act beside it writes it back to the record for this seat. */
export function selectPrefillOf<S extends AnySchema>(
  store: Store<S>,
  principal: Principal,
  manifest: WorkerViewManifest,
  shown: ReadonlySet<string>,
  asked: { readonly record: string; readonly field: string; readonly arg: string; readonly acts: readonly string[] },
): SelectFill | undefined {
  if (!shown.has(asked.record)) return undefined;
  const seen = store.seenBy(principal).graph;
  const node = seen.getNode(asked.record) as (Record<string, unknown> & { readonly kind: string }) | undefined;
  if (!node) return undefined;
  // A field the view does not read is none the host fills for it (`reads.fields`).
  if (!readsField(manifest.reads, node.kind, asked.field) && Object.hasOwn((store.schema.tryDefinition(node.kind)?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {}, asked.field)) return undefined;
  const runs = (entry: ManifestAct) => {
    const subject = store.allMutations().find((one) => one.name === entry.act)!.subject!;
    return store.permits({ name: entry.act, args: { [subject.arg]: asked.record } }, principal).ok;
  };
  const argOf = (entry: ManifestAct) => ((store.allMutations().find((one) => one.name === entry.act)?.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {})[asked.arg];
  const entries = asked.acts.flatMap((as) => entryFor(manifest, as) ?? []);
  /* A choice field, written back by an act beside it; else a relation of the record's kind. */
  const definition = store.schema.tryDefinition(node.kind);
  if (Object.hasOwn((definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {}, asked.field)) {
    if (asked.arg !== asked.field) return undefined;
    const entry = entries.find((one) => writesBack(store, one, asked.record, asked.field) && declaredValues(argOf(one))?.length && runs(one));
    if (!entry) return undefined;
    const words = choiceWords(store.schema as never, [node.kind])[node.kind]?.[asked.field] ?? {};
    const options = declaredValues(argOf(entry))!.map((one) => ({ value: String(one), label: words[String(one)] ?? String(one) }));
    const held = node[asked.field];
    return { options, value: options.some((one) => one.value === String(held)) ? String(held) : "" };
  }
  /* A relation, linked by an act beside it: the records of the kinds its argument takes, as the seat sees them. */
  const linking = entries.filter((one) => linksBack(store, one, asked.record, asked.field, asked.arg) && runs(one));
  if (linking.length === 0) return undefined;
  const declared = (definition?.edges as Record<string, { readonly to: readonly string[] | "*" }> | undefined)?.[asked.field];
  const kinds = new Set<string>();
  for (const entry of linking) {
    const takes = refKindsOf(argOf(entry)) ?? [];
    const any = takes.includes("*");
    const to = declared?.to === "*" || declared === undefined ? undefined : declared.to;
    for (const kind of any ? (to ?? store.schema.kinds) : takes) if ((!to || to.includes(kind)) && !isFrameworkKind(store.schema.tryDefinition(kind))) kinds.add(kind);
  }
  /*
   * Only records the view was shown: what it is handed already, so the
   * select's value, which a view hears as the person picks, tells it nothing
   * new. A view that offers a relation reads its far kind.
   */
  const options = [...kinds]
    .flatMap((kind) => seen.nodesOfKind(kind as never))
    .filter((one) => one.id !== asked.record && shown.has(one.id))
    .map((one) => ({ value: one.id, label: labelAsRead(store, manifest.reads, one) ?? one.id }))
    .sort((a, b) => a.label.localeCompare(b.label, "en-US") || a.value.localeCompare(b.value));
  if (options.length === 0) return undefined;
  const linked = seen.out(asked.record, asked.field).map((one) => one.id).find((to) => options.some((one) => one.value === to));
  return { options, value: linked ?? "", relation: true };
}
