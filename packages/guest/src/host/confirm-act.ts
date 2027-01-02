import type { AnySchema, AnyMutationDefinition, Principal, Store } from "@graview/core";
import { argShape, argumentWords } from "@graview/core/words";
import { refKindsOf } from "./marks.js";
import { plainNode } from "./session.js";

/*
 * AN ACT A FRAME ASKED FOR, CONFIRMED BY THE PERSON, in the host's own
 * dialog. A press inside a frame is the frame's to see, never the host's,
 * so where the app's sight is not total the host asks: the act, the record
 * it is done to and every value it would write, in words, whole. The act
 * applies when the person says so, as them.
 *
 * The dialog is the page's, modal, in the browser's top layer, so it stands
 * over the frame and the frame is inert under it. The keyboard starts on
 * Cancel; Escape cancels; the button that confirms is named for the act and
 * takes a press once nothing has been pressed for a moment and the last
 * value has been scrolled to. It is the topmost thing on the page for as
 * long as it stands, or it is answered no. Values longer than the dialog
 * scroll, and the button scrolls them on until the last is seen. Fetched
 * with the first act that needs it.
 */

export interface ActCall {
  readonly name: string;
  readonly args: Readonly<Record<string, unknown>>;
}

/** What is put to the person that is no act of the app's: an address to open, a visitor form to send (HQ feature:f-frame-view-window-open-form-file). */
export interface SaidFirst {
  /** What it would do, with no mark at its end: "Open this link". */
  readonly title: string;
  readonly values: readonly { readonly label: string; readonly value: string }[];
  /** The button that does it. */
  readonly confirm: string;
}

export interface ConfirmActsOptions<S extends AnySchema> {
  readonly store: Store<S>;
  readonly principal: Principal;
  /** What the view is called. */
  readonly title: string;
  readonly calls: readonly ActCall[];
  /** In place of `calls`. */
  readonly said?: SaidFirst;
  /** The view has gone, or what asked has: the dialog goes, answered no. */
  readonly signal: AbortSignal;
}

/** How long the dialog stands with nothing pressed before its confirming button takes a press, in ms. */
export const CONFIRM_AFTER_MS = 600;

/**
 * TEXT AS IT IS, WHAT HAS NO SHAPE SAID: what a font draws nothing for — a
 * zero-width or a direction mark, a control, a space that is no plain one,
 * a run of spaces — is said as its code or marked, so what a person reads
 * is what would be written. Composed first (NFC), as what is written is. A
 * mark is the emoji's only within an emoji: the one that asks for its
 * picture right after it, and a joiner between two of them.
 */
export function allShown(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Cn}\p{Zl}\p{Zp}\p{Zs}\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2800\u3164\ufe00-\ufe0f\uffa0\u{e0100}-\u{e01ef}]/gu, (mark, at: number, all: string) => {
      if (mark === " " || mark === "\n") return mark;
      const before = all.slice(Math.max(0, at - 3), at);
      if (mark === "\ufe0f" && /\p{Extended_Pictographic}$/u.test(before)) return mark;
      if (mark === "\u200d" && /(?:\p{Extended_Pictographic}|\p{Extended_Pictographic}\ufe0f|\p{Emoji_Modifier})$/u.test(before) && /^\p{Extended_Pictographic}/u.test(all.slice(at + 1, at + 3))) return mark;
      return `[U+${mark.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`;
    })
    .replace(/^ +| +$| {2,}/gm, (run) => "␣".repeat(run.length))
    .replace(/\n{3,}/g, (run) => `\n[${run.length - 1} blank lines]\n`);
}

/** The act's arguments as they were sent, and beside them the defaults its schema fills in. */
function taken(mutation: AnyMutationDefinition<AnySchema> | undefined, args: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const read = (mutation?.input as { safeParse?: (value: unknown) => { success: boolean; data?: unknown } } | undefined)?.safeParse?.(args);
  return read?.success && typeof read.data === "object" && read.data !== null ? { ...(read.data as Record<string, unknown>), ...args } : args;
}

/** One act in words: its title, and each value it would write beside what it is for. */
export function actSaid<S extends AnySchema>(store: Store<S>, principal: Principal, call: ActCall): { readonly title: string; readonly values: readonly { readonly label: string; readonly value: string }[] } {
  const mutation = store.allMutations().find((one) => one.name === call.name) as unknown as AnyMutationDefinition<AnySchema> | undefined;
  const shape = (mutation?.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  const graph = store.seenBy(principal).graph;
  const values = Object.entries(taken(mutation, call.args)).flatMap(([name, value]) => {
    if (value === undefined) return [];
    const words = argumentWords(store.schema, mutation as never, name);
    const arg = Object.hasOwn(shape, name) ? shape[name] : undefined;
    const names = refKindsOf(arg) !== undefined;
    const choice = arg !== undefined && argShape(mutation!.input, name).type === "choice";
    const one = (item: unknown): string => {
      if (item === null) return "Nothing";
      if (typeof item === "boolean") return item ? "Yes" : "No";
      if (typeof item === "string") {
        if (item === "") return "Empty";
        const record = names ? graph.getNode(item) : undefined;
        if (record) {
          const { kind, label } = plainNode(store, record);
          /* Two of one name are told apart by their ids. */
          const alone = label !== undefined && graph.nodesOfKind(kind as never).filter((other) => plainNode(store, other).label === label).length === 1;
          return `${label ?? item} (${store.schema.tryDefinition(kind)?.noun ?? kind}${alone || label === undefined ? "" : `, ${item}`})`;
        }
        return choice ? words.option(item) : item;
      }
      return typeof item === "object" ? JSON.stringify(item, null, 2) : String(item);
    };
    const said = Array.isArray(value) ? (value.length === 0 ? "None" : value.map((item) => `• ${one(item)}`).join("\n")) : one(value);
    /* A record is said by its name, so its argument is no "ID". */
    return [{ label: allShown(names ? words.label.replace(/ ID$/, "") : words.label), value: allShown(said) }];
  });
  return { title: allShown(mutation?.title ?? call.name), values };
}

const ATTRIBUTE = "data-graview-confirm-act";
/**
 * Set on the page's root element while a person is asked, so what the host
 * draws over everything else (its notices: `@graview/primitives`) waits
 * rather than standing over part of the dialog.
 */
export const ASKING = "data-graview-asking";
/* The dialogs standing on each page: the page is asking until the last of them is answered. */
const standing = new WeakMap<Document, Set<string>>();
function asking(document: Document, id: string, stands: boolean): void {
  const open = standing.get(document) ?? new Set<string>();
  standing.set(document, open);
  if (stands) open.add(id);
  else open.delete(id);
  if (open.size > 0) document.documentElement.setAttribute(ASKING, [...open].join(" "));
  else document.documentElement.removeAttribute(ASKING);
}
const STYLE_ID = "graview-confirm-act";
const CSS = `dialog[${ATTRIBUTE}]{box-sizing:border-box;width:min(34rem,calc(100vw - 24px));max-height:calc(100dvh - 24px);margin:auto;padding:0;border:1px solid var(--graview-edge,GrayText);border-radius:var(--graview-radius,10px);background:var(--graview-panel,Canvas);color:var(--graview-ink,CanvasText);font:400 1rem/1.5 var(--graview-font,system-ui,sans-serif);text-align:start;letter-spacing:normal;text-transform:none;visibility:visible;opacity:1;pointer-events:auto;user-select:text;overflow:hidden}
dialog[${ATTRIBUTE}][open]{display:flex;flex-direction:column}
dialog[${ATTRIBUTE}]::backdrop{background:rgb(0 0 0 / 0.45)}
[${ATTRIBUTE}] h2{margin:0;padding:18px 20px 0;font-size:1.125rem;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
[${ATTRIBUTE}] p{margin:0;padding:6px 20px 12px;color:var(--graview-ink-muted,inherit);font-size:0.9375rem;overflow-wrap:anywhere}
[${ATTRIBUTE}] [data-acts]{overflow:auto;min-height:3rem;padding:12px 20px;border-block:1px solid var(--graview-edge,GrayText)}
[${ATTRIBUTE}] h3{margin:12px 0 4px;font-size:1rem;font-weight:600}
[${ATTRIBUTE}] h3:first-child{margin-top:0}
[${ATTRIBUTE}] dl{margin:0}
[${ATTRIBUTE}] dt{font-size:0.8125rem;color:var(--graview-ink-muted,inherit)}
[${ATTRIBUTE}] dd{margin:0 0 10px;white-space:pre-wrap;overflow-wrap:anywhere;unicode-bidi:isolate}
[${ATTRIBUTE}] dd:last-child{margin-bottom:0}
[${ATTRIBUTE}] [data-answers]{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;padding:12px 20px 16px}
[${ATTRIBUTE}] [data-more]{flex:1 1 12rem;align-self:center;font-size:0.875rem;color:var(--graview-ink-muted,inherit)}
[${ATTRIBUTE}] button{font:inherit;min-height:44px;max-width:100%;padding:6px 16px;border:1px solid var(--graview-edge,GrayText);border-radius:8px;background:none;color:inherit;cursor:pointer;overflow-wrap:anywhere}
[${ATTRIBUTE}] button[data-confirm]{background:var(--graview-ink,CanvasText);color:var(--graview-panel,Canvas);border-color:transparent}
[${ATTRIBUTE}] button[aria-disabled=true]{opacity:0.6;cursor:default}
[${ATTRIBUTE}] :is(button,[data-acts]):focus-visible{outline:2px solid var(--graview-accent,Highlight);outline-offset:2px}`;

let made = 0;
/** How many times one dialog is shown again before it is answered no. */
const MOST_SHOWN_AGAIN = 5;

/**
 * Whether a modal dialog is what is drawn where it stands: at its confirming
 * button, its title and its values, each where it is in sight. `undefined`
 * where none of them is, as on a page a person has drawn larger than its window.
 */
function isTopmost(dialog: HTMLDialogElement, confirm: HTMLElement): boolean | undefined {
  const root = dialog.getRootNode() as Document | ShadowRoot;
  /* Nothing laid out to ask of. */
  if (typeof root.elementFromPoint !== "function") return dialog.open;
  if (!dialog.matches(":modal")) return false;
  const points = [confirm, dialog.querySelector("h2")!, dialog.querySelector("[data-acts]")!].map((one) => one.getBoundingClientRect()).map((box) => [(box.left + box.right) / 2, (box.top + box.bottom) / 2] as const);
  /* The page's own measure, which a person drawing it larger leaves as it is. */
  const { clientWidth, clientHeight } = dialog.ownerDocument.documentElement;
  const inSight = points.filter(([x, y]) => x >= 0 && y >= 0 && x < clientWidth && y < clientHeight);
  return inSight.length > 0 ? inSight.every(([x, y]) => dialog.contains(root.elementFromPoint(x, y))) : undefined;
}

/** Whether the dialog is what is drawn where its confirming button was pressed, or, pressed from the keyboard, where that stands. */
function isPressed(dialog: HTMLDialogElement, confirm: HTMLElement, event: MouseEvent): boolean {
  const root = confirm.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== "function") return true;
  if (event.detail === 0) confirm.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  const box = confirm.getBoundingClientRect();
  return dialog.contains(event.detail === 0 ? root.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2) : root.elementFromPoint(event.clientX, event.clientY));
}

/** What holds the keyboard on the page, into any shadow root a host mounts the app in. */
function focusedIn(document: Document): Element | null {
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at;
}

/*
 * ANSWERED, THE KEYBOARD GOES BACK TO WHAT ASKED (Graview HQ
 * feature:f-place-lens-cancel-keeps-keyboard). The dialog goes with the
 * button that held the keyboard, and Escape on Cancel left it on the page's
 * body. Answered by the person, and where nothing else took it, it goes
 * back to what held it when the dialog opened (the view's frame, as a
 * press in it left it), else to the view's frame, else to the nearest box
 * around the view that takes it, never into a dialog that has closed.
 */
function giveTheKeyboardBack(document: Document, opener: Element | null, holder: HTMLElement): void {
  const nowhere = (one: Element | null) => one === null || one === document.body || one === document.documentElement;
  if (!nowhere(document.activeElement)) return;
  for (const one of [opener, holder.querySelector("iframe"), holder.closest("[tabindex]")]) {
    /* Not into a dialog that has closed (a deck put away): what closed it says where the keyboard goes. */
    if (!(one instanceof HTMLElement) || !one.isConnected || nowhere(one) || one.closest("dialog:not([open])")) continue;
    one.focus({ preventScroll: true });
    if (!nowhere(document.activeElement)) return;
  }
}

/**
 * ASK THE PERSON: true once they confirm, false where they cancel, press
 * Escape, or what asked has gone. `holder` is the element the view is drawn
 * in, so the dialog wears the app's look.
 */
export function confirmActs<S extends AnySchema>(holder: HTMLElement, options: ConfirmActsOptions<S>): Promise<boolean> {
  const { signal } = options;
  const document = holder.ownerDocument;
  const dialog = document.createElement("dialog");
  /* It is asked in a modal dialog or not at all. */
  if (signal.aborted || !holder.isConnected || typeof dialog.showModal !== "function") return Promise.resolve(false);
  /* Its look where it is drawn: the page's head, or the shadow root a host mounts the app in, which the head's styles do not reach. */
  const root = holder.getRootNode() as Document | ShadowRoot;
  const inShadow = (one: Node): one is ShadowRoot => (one as Partial<ShadowRoot>).host !== undefined;
  const styled = inShadow(root) ? root : document;
  if (!styled.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    (styled === document ? document.head : styled).appendChild(style);
  }
  /* The roots it stands in, out to the page: what is shown in any of them is watched. */
  const roots: (Document | ShadowRoot)[] = [];
  for (let at: Node = root; ; at = (at as ShadowRoot).host.getRootNode()) {
    roots.push(at as Document | ShadowRoot);
    if (!inShadow(at)) break;
  }
  const make = (name: string, text?: string, attributes: Readonly<Record<string, string>> = {}) => {
    const element = document.createElement(name);
    if (text !== undefined) element.textContent = text;
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  };
  const other = options.said;
  const said = other ? [{ title: allShown(other.title), values: other.values.map(({ label, value }) => ({ label: allShown(label), value: allShown(value) })) }] : options.calls.map((call) => actSaid(options.store, options.principal, call));
  const one = said.length === 1 ? said[0]! : undefined;
  const id = `graview-confirm-act-${(made += 1)}`;
  const heading = one ? one.title : `Make ${said.length} changes`;
  dialog.setAttribute(ATTRIBUTE, "");
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-labelledby", `${id}-title`);
  dialog.setAttribute("aria-describedby", `${id}-who`);
  const acts = make("div", undefined, { "data-acts": "", id: `${id}-acts`, role: "group", "aria-label": other ? other.title : "What will be written", tabindex: "0" });
  for (const [at, act] of said.entries()) {
    if (!one) acts.append(make("h3", `${at + 1}. ${act.title}`));
    const list = make("dl");
    for (const { label, value } of act.values) list.append(make("dt", value.length > 300 ? `${label} (${value.length.toLocaleString("en-US")} characters)` : label), make("dd", value, { dir: "auto" }));
    acts.append(act.values.length > 0 ? list : make("dl"));
    if (act.values.length === 0) acts.lastElementChild!.replaceWith(make("div", "No values: the act alone."));
  }
  const cancel = make("button", "Cancel", { type: "button", "data-cancel": "" });
  const confirm = make("button", other?.confirm ?? heading, { type: "button", "data-confirm": "", "aria-disabled": "true" });
  const answers = make("div", undefined, { "data-answers": "" });
  const more = make("span", "", { role: "status", "data-more": "" });
  answers.append(more, cancel, confirm);
  /* Short enough to be heard whole as the dialog opens; longer, read in its own group. */
  if ((acts.textContent ?? "").length <= 600) dialog.setAttribute("aria-describedby", `${id}-who ${id}-acts`);
  dialog.append(
    make("h2", `${heading}?`, { id: `${id}-title` }),
    make("p", `The view “${allShown(options.title.length > 80 ? `${options.title.slice(0, 79)}…` : options.title)}” asks ${other ? "for this. Check it first." : `to make ${one ? "this change" : "these changes"} as you. Check what it writes first.`}`, { id: `${id}-who` }),
    acts,
    answers,
  );
  /* What held the keyboard as the person was asked: it has it back once they answer. */
  const opener = focusedIn(document);
  return new Promise((resolve) => {
    let answered = false;
    /* `told`: the person answered (Cancel, Escape, the act confirmed), so the keyboard goes back; gone any other way, what took the dialog away says where. */
    const answer = (yes: boolean, told = false) => {
      if (answered) return;
      answered = true;
      clearTimeout(arming);
      signal.removeEventListener("abort", gone);
      watching?.disconnect();
      asking(document, id, false);
      document.removeEventListener("fullscreenchange", stand);
      if (dialog.open) dialog.close();
      dialog.remove();
      if (told) giveTheKeyboardBack(document, opener, holder);
      resolve(yes);
    };
    const gone = () => answer(false);
    /* The dialog it is drawn in, if any (a deck): once that closes, what asked is no longer before the person. */
    const within = holder.closest("dialog[open]") as HTMLDialogElement | null;
    /* Ready once nothing has been pressed for a moment and the last value has been in sight. */
    let quiet = false;
    let seen = false;
    let arming: ReturnType<typeof setTimeout> | undefined;
    const ready = () => {
      seen ||= acts.scrollTop + acts.clientHeight >= acts.scrollHeight - 4;
      more.textContent = seen ? "" : "There is more to read above: scroll to the end to confirm.";
      confirm.setAttribute("aria-disabled", String(!(quiet && seen)));
    };
    const settle = () => {
      if (quiet) return;
      clearTimeout(arming);
      arming = setTimeout(() => {
        quiet = true;
        ready();
      }, CONFIRM_AFTER_MS);
    };
    /* Topmost again, the moment before a press starting over. */
    let shownAgain = 0;
    const stand = () => {
      if (answered) return;
      if (!dialog.isConnected || (within && !within.open)) return gone();
      if (dialog.open && isTopmost(dialog, confirm) !== false) return;
      if ((shownAgain += 1) > MOST_SHOWN_AGAIN) return gone();
      quiet = false;
      clearTimeout(arming);
      try {
        if (dialog.open) dialog.close();
        dialog.showModal();
      } catch {
        return gone();
      }
      cancel.focus({ preventScroll: true });
      ready();
      settle();
    };
    /* Whatever the page shows next, this stays on top of it. */
    const watching = typeof MutationObserver === "function" ? new MutationObserver(stand) : undefined;
    document.addEventListener("fullscreenchange", stand);
    for (const type of ["pointerdown", "keydown"]) dialog.addEventListener(type, settle);
    acts.addEventListener("scroll", ready, { passive: true });
    /* The keys and presses in it are its own: not the page's, nor the deck's under it. */
    for (const type of ["keydown", "keyup", "keypress", "click", "pointerdown", "pointerup", "mousedown", "touchstart", "focusin", "focusout"]) dialog.addEventListener(type, (event) => event.stopPropagation());
    dialog.addEventListener("cancel", (event) => {
      event.stopPropagation();
      event.preventDefault();
      answer(false, true);
    });
    /* Closed and shown again at once, it is open by the time this is heard. */
    dialog.addEventListener("close", () => {
      if (!dialog.open) gone();
    });
    cancel.addEventListener("click", () => answer(false, true));
    confirm.addEventListener("click", (event) => {
      if (isTopmost(dialog, confirm) === false || !isPressed(dialog, confirm, event)) return stand();
      if (confirm.getAttribute("aria-disabled") !== "true") answer(true, true);
      else if (quiet) acts.scrollBy?.({ top: acts.clientHeight * 0.8 });
    });
    signal.addEventListener("abort", gone);
    holder.appendChild(dialog);
    dialog.showModal();
    for (const one of roots) watching?.observe(one === document ? document.documentElement : one, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "popover"] });
    /* The page's own notices wait while the person is asked (ASKING). */
    asking(document, id, true);
    cancel.focus({ preventScroll: true });
    ready();
    settle();
  });
}
