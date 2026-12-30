import "@graview/core"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).
import { chainOf, type HostForms, type AnySchema, type Author, type Operation, type Principal, type VisitorFormAnswer } from "@graview/core";
import type { GuestAskRefusal, GuestFileHanded, GuestFormSent, GuestNotDone, GuestOpened } from "../protocol.js";
import type { SaidFirst } from "./confirm-act.js";
import type { Pressed } from "./frame-press.js";
import { fieldOf, keptFile, NO_SUCH_RECORD, NOT_KEPT, opensWhat, readsFile } from "./opens.js";
import { fileFieldKind, storedFilesOf } from "./marks.js";
import { composed, isPlain, plainCopy } from "./plain.js";
import type { ConfirmAnswer, GuestAskLimits } from "./session.js";

/*
 * WHAT A FRAME ASKS ITS HOST TO DO FOR IT (HQ
 * feature:f-frame-view-window-open-form-file): open what a record holds,
 * open or send the app's visitor form, and hand a file. Fetched with the
 * first a frame asks.
 *
 * The frame is somebody's code and is told nothing it was not already
 * handed. It names; the host reads. An address is the record's own, read as
 * the viewer sees it. A form goes the way its page's does, as a visitor
 * made for it. What is opened or sent waits for a person's press, and is
 * put to them in the host's own dialog wherever the page cannot say that
 * the press was this frame's, here and now.
 */

/** The most a visitor form's values may come to, as JSON. */
const MOST_VALUES = 64_000;
const MOST_FIELDS = 200;
/** What a file that could not be read counts as, of a minute's bytes, at the least. */
const LEAST_UNREAD = 100_000;
/** How long after one scroll a press the page cannot place for sure may scroll again. */
const UNSURE_SCROLL_MS = 1_000;
/** The most files a frame may be waiting for at once. */
const MOST_WAITING = 50;

export type FrameAsk = { readonly type: string; readonly [key: string]: unknown };

/** What an ask is judged by: the records the frame was last handed, as the viewer sees them now, and whether the frame is still there. */
export interface AskedBy {
  readonly record: (id: string) => Readonly<Record<string, unknown>> | undefined;
  readonly signal: AbortSignal;
}

export interface GuestAsksOptions {
  readonly window: Window & typeof globalThis;
  readonly schema: AnySchema;
  /** What the view is called, and its registered name. */
  readonly title: string;
  readonly view: string;
  /** The manifest's `files` and `forms`. */
  readonly files?: readonly string[];
  readonly forms?: readonly string[];
  readonly hostForms?: () => HostForms | undefined;
  /** Where a record's file is fetched (`FileValue.href`). */
  readonly file?: (href: string) => string | undefined;
  readonly limits?: GuestAskLimits;
  readonly press: { take(): Promise<Pressed>; used(): void };
  /** Put it to the person, in the host's dialog: `pressed` waits for nothing. */
  readonly confirm: (said: SaidFirst, signal: AbortSignal, pressed: boolean) => Promise<ConfirmAnswer>;
  /** Whether an answer sent from the view is shown to the person first: a member, where what the view is handed is not what every member reads. */
  readonly showsForm: () => boolean;
  /** Who is looking: unsaid, every address is shown before it is opened. */
  readonly viewer?: Author;
  /** The record of the people kind a seat is bound to: a served log may say the person where the viewer is known by the seat. */
  readonly personOf?: (seat: string) => string | undefined;
  /** What was written here, oldest first. */
  readonly log?: () => readonly Operation[];
  /** One of the frame's allowance of acts. */
  readonly act: () => boolean;
  /**
   * Scroll what scrolls the frame so the point `top` pixels below its own
   * top stands at the top of what is seen (`guest.scrollTo`, Graview HQ
   * feature:f-guest-scroll-host-window). Without it, a scroll is refused
   * `unsupported`.
   */
  readonly scroll?: (top: number) => Promise<boolean>;
  /** Whether the page may move now: no dialog stands over it, and the frame is on it. */
  readonly mayMove?: () => boolean;
  readonly now?: () => number;
}

export type Answered = GuestOpened | GuestFormSent | GuestFileHanded;

const no = (reason: GuestAskRefusal, message: string): GuestNotDone => ({ ok: false, reason, message });
const GONE = "The page this view is on has been left.";
const short = (text: string, most = 80) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);
const isIndex = (value: unknown): value is number | undefined => value === undefined || (Number.isInteger(value) && (value as number) >= 0 && (value as number) < 10_000);
const isName = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200;

/** Whether an author is known to be a person of the app's, and no visitor, and neither the viewer nor anyone who acts for them or whom they act for. */
function isAnother(author: Author, viewer: Author | undefined, personOf: (seat: string) => string | undefined = () => undefined): boolean {
  const names = (one: Author) => [one.id, one.profile && `${one.id}~${one.profile.id}`].flatMap((id) => (id ? [id, personOf(id) ?? id] : []));
  // Down each chain of agents; one deeper than `MOST_AGENTS` is not known to be anybody.
  const all = (one: Author | undefined): readonly Author[] | undefined => (one ? chainOf(one as Principal) : []);
  const [theirs, ours] = [all(author), all(viewer)];
  if (!theirs || !ours) return false;
  const person = theirs.at(-1)!;
  return ours.length > 0 && !author.automated && person.kind === "human" && [...theirs, ...ours].every((one) => Boolean(one.id) && one.id !== "someone") && !theirs.flatMap(names).some((one) => ours.flatMap(names).includes(one));
}

export function createGuestAsks(options: GuestAsksOptions): (ask: FrameAsk, by: AskedBy) => Promise<Answered> {
  const { window } = options;
  const now = options.now ?? Date.now;
  const perFile = options.limits?.fileBytes ?? 10_000_000;
  const perMinute = options.limits?.filesBytes ?? 40_000_000;

  /** Where one of the host's own files is, on this page's origin: never another's. */
  const hostFile = (href: string): string | undefined => {
    const at = options.file ? options.file(href) : href;
    if (at === undefined) return undefined;
    try {
      const url = new window.URL(at, window.document.baseURI);
      return url.origin === window.location.origin && /^https?:$/.test(url.protocol) ? url.href : undefined;
    } catch {
      return undefined;
    }
  };

  /** A press, or the person's word in its place. `first`: put to them whatever the press. */
  const agreed = async (said: () => SaidFirst, signal: AbortSignal, first = false): Promise<GuestNotDone | undefined> => {
    const pressed = await options.press.take();
    if (signal.aborted) return no("refused", GONE);
    if (pressed === "no") return no("no-press", "Nothing was pressed in the view, so this was not done.");
    if (pressed === "yes" && !first) return undefined;
    const answer = await options.confirm(said(), signal, pressed === "yes");
    if (signal.aborted) return no("refused", GONE);
    return answer === true ? undefined : no("declined", answer === false ? "You chose not to." : answer.refused);
  };

  /*
   * IN A TAB OF ITS OWN, which knows nothing of this page: no opener and no
   * referrer. Opened empty first, so a browser that opens none is known.
   */
  const inTab = (address: string): boolean => {
    const tab = window.open("about:blank", "_blank");
    if (!tab) return false;
    try {
      tab.opener = null;
      const link = tab.document.createElement("a");
      link.href = address;
      link.rel = "noreferrer";
      link.referrerPolicy = "no-referrer";
      tab.document.body.append(link);
      link.click();
    } catch {
      tab.close();
      return false;
    }
    return true;
  };
  /* A mail or a call is the person's own app's: no tab is left behind for it. */
  const inApp = (address: string): boolean => {
    const link = window.document.createElement("a");
    link.href = address;
    link.rel = "noreferrer";
    link.hidden = true;
    window.document.body.append(link);
    link.click();
    link.remove();
    return true;
  };
  /*
   * WHOSE ADDRESS IT IS. It is shown before it is opened unless the log
   * proves that somebody other than the viewer wrote it, as it now stands
   * and through no view: the press says the person wants a link, not that
   * they know where it goes, and what a view has written in the viewer's
   * name is the viewer's to the log. Read by what each change says, never
   * by when: two machines' clocks do not agree.
   */
  const anothersWord = (record: string, field: string, value: unknown): boolean => {
    const log = options.log?.() ?? [];
    for (let at = log.length - 1; at >= 0; at -= 1) {
      const op = log[at]!;
      for (let nth = op.primitives.length - 1; nth >= 0; nth -= 1) {
        const one = op.primitives[nth]!;
        if (one.op === "splice-text" ? one.id === record && one.field === field : one.op === "remove-node" && one.node.id === record) return false;
        const wrote = one.op === "add-node" && one.node.id === record ? (one.node as Readonly<Record<string, unknown>>) : one.op === "patch-node" && one.id === record ? one.after : undefined;
        if (!wrote || !Object.hasOwn(wrote, field)) continue;
        /* Saved again as it stood: the word is still whoever wrote it before. */
        if (one.op === "patch-node" && one.before[field] === wrote[field]) continue;
        return typeof value === "string" && wrote[field] === value && op.undoes === undefined && !op.via?.startsWith("view:") && isAnother(op.author, options.viewer, options.personOf);
      }
    }
    return false;
  };
  const opened = async (address: string, said: SaidFirst, by: AskedBy, first = false): Promise<GuestOpened> => {
    const refused = await agreed(() => said, by.signal, first);
    if (refused) return refused;
    const open = () => {
      const done = /^https?:/.test(address) ? inTab(address) : inApp(address);
      if (done) options.press.used();
      return done;
    };
    if (open()) return { ok: true };
    /* The browser opens nothing a press in another document asked for: the person presses the page's own button. */
    const answer = await options.confirm(said, by.signal, true);
    if (by.signal.aborted) return no("refused", GONE);
    if (answer !== true) return no("declined", answer === false ? "You chose not to." : answer.refused);
    return open() ? { ok: true } : no("failed", "The browser did not open it.");
  };

  const open = async (ask: FrameAsk, by: AskedBy): Promise<GuestOpened> => {
    const { record, field, index } = ask;
    if (!isName(record) || !isName(field) || !isIndex(index)) return no("malformed", "What to open is a record's id and the name of its field.");
    const what = opensWhat(options.schema, by.record(record), field, index);
    if (!what.ok) return no("refused", what.says);
    if (what.as === "file") {
      const at = hostFile(what.file.href);
      if (at === undefined) return no("failed", "This page does not serve that file.");
      return opened(at, { title: "Open this file", values: [{ label: "File", value: short(what.file.name, 300) }], confirm: "Open" }, by);
    }
    const noun = { url: "link", email: "email", phone: "call" }[what.as];
    return opened(what.address, { title: what.as === "phone" ? "Start this call" : what.as === "email" ? "Write to this address" : "Open this link", values: [{ label: noun === "link" ? "Address" : noun === "call" ? "Number" : "Email", value: what.address.replace(/^(mailto|tel):/, "") }], confirm: what.as === "phone" ? "Call" : what.as === "email" ? "Write" : "Open" }, by, !anothersWord(record, field, by.record(record)?.[field]));
  };

  /** The form by its name, where the manifest names it and the app declares it. */
  const formNamed = (form: unknown): { readonly name: string; readonly title: string; readonly host: HostForms } | GuestNotDone => {
    if (!isName(form)) return no("malformed", "A form is asked for by its name.");
    if (!(options.forms ?? []).includes(form)) return no("undeclared", `The view's manifest names no form “${short(form, 60)}” in its forms.`);
    const host = options.hostForms?.();
    if (!host) return no("unsupported", "This page opens and sends no forms from a view.");
    const declared = host.declared;
    if (declared && !Object.hasOwn(declared, form)) return no("undeclared", `This app has no form “${short(form, 60)}”.`);
    return { name: form, title: declared?.[form]?.title ?? form, host };
  };

  const openForm = async (ask: FrameAsk, by: AskedBy): Promise<GuestOpened> => {
    const form = formNamed(ask["form"]);
    if ("ok" in form) return form;
    const at = form.host.href?.(form.name);
    if (at === undefined) return no("unsupported", "This page serves the form on no page of its own.");
    let address: URL;
    try {
      address = new window.URL(at, window.document.baseURI);
    } catch {
      return no("failed", "The form's page could not be opened.");
    }
    if (!/^https?:$/.test(address.protocol)) return no("failed", "The form's page could not be opened.");
    return opened(address.href, { title: "Open this form", values: [{ label: "Form", value: form.title }], confirm: "Open" }, by);
  };

  let sending = false;
  const submitForm = async (ask: FrameAsk, by: AskedBy): Promise<GuestFormSent> => {
    const form = formNamed(ask["form"]);
    if ("ok" in form) return form;
    if (!form.host.submit) return no("unsupported", "This page sends no form from a view.");
    const read = plainValues(ask["values"]);
    if (!read) return no("malformed", "A form is sent as its fields by name, at most 64 KB of them.");
    /* Shown to the person, it is sent as it was shown: its text composed. */
    const values = options.showsForm() ? composed(read) : read;
    if (sending) return no("rate-limited", "An answer from this view is still being sent.");
    sending = true;
    try {
      const refused = await agreed(
        () => ({ title: `Send “${short(form.title)}”`, values: Object.entries(values).map(([name, value]) => ({ label: name, value: typeof value === "string" ? value || "Empty" : JSON.stringify(value) })), confirm: "Send" }),
        by.signal,
        options.showsForm(),
      );
      if (refused) return refused;
      let answer: VisitorFormAnswer;
      try {
        answer = await form.host.submit(form.name, values, { view: options.view });
      } catch {
        /* A host's own error may name what it read: the frame is told only that it was not sent. */
        return no("failed", "The form could not be sent. Try again in a moment.");
      }
      return answer.ok ? { ok: true, said: String(answer.said), ...(typeof answer.next === "string" ? { next: answer.next } : {}) } : no("failed", String(answer.sentence));
    } finally {
      sending = false;
    }
  };

  /* Files one at a time, each its turn: what one minute has handed is known before the next is fetched. */
  const spent: { readonly at: number; readonly bytes: number }[] = [];
  const left = () => {
    while (spent.length > 0 && spent[0]!.at <= now() - 60_000) spent.shift();
    return perMinute - spent.reduce((all, one) => all + one.bytes, 0);
  };
  let waiting = 0;
  let turn: Promise<unknown> = Promise.resolve();
  const mb = (bytes: number) => `${(bytes / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })} MB`;
  const file = (ask: FrameAsk, by: AskedBy): Promise<GuestFileHanded> => {
    const { record, field, index } = ask;
    if (!isName(record) || !isName(field) || !isIndex(index)) return Promise.resolve(no("malformed", "A file is asked for by a record's id and the name of its field."));
    if (waiting >= MOST_WAITING) return Promise.resolve(no("rate-limited", `The view is waiting for ${MOST_WAITING} files already.`));
    waiting += 1;
    /* One that could not be read was asked of the server all the same, and counts. */
    let weighs = 0;
    const unread = () => {
      if (weighs > 0) spent.push({ at: now(), bytes: Math.max(weighs, LEAST_UNREAD) });
      return no("failed", "The file could not be read.");
    };
    const mine = turn.then(async (): Promise<GuestFileHanded> => {
      try {
        if (by.signal.aborted) return no("refused", GONE);
        const held = by.record(record);
        /* A record it was not handed is said first, and alike, whatever it asked of it. */
        if (!held) return no("refused", NO_SUCH_RECORD);
        const kind = String(held["kind"]);
        if (!readsFile(options.files, kind, field)) return no("undeclared", `The view's manifest does not name “${short(`${kind}.${field}`, 80)}” in its files.`);
        if (!fileFieldKind(fieldOf(options.schema, kind, field))) return no("refused", `“${short(field, 60)}” holds no file.`);
        const value = storedFilesOf(held[field])[index ?? 0];
        if (!value) return no("refused", `The record holds no file in “${short(field, 60)}”.`);
        if (!keptFile(value.href)) return no("refused", NOT_KEPT);
        const tooLarge = () => no("too-large", `The file is larger than the ${mb(perFile)} a view is handed.`);
        const enough = () => no("too-large", `The view has been handed ${mb(perMinute)} of files in a minute, as much as it may be. Ask again in a moment.`);
        if (value.bytes > perFile) return tooLarge();
        if (value.bytes > left()) return enough();
        const at = hostFile(value.href);
        if (at === undefined) return no("failed", "This page does not serve that file.");
        const most = Math.min(perFile, left());
        weighs = Math.max(value.bytes, 1);
        const read = await bytesOf(window, at, most, by.signal);
        if (by.signal.aborted) return no("refused", GONE);
        if (read === "over") spent.push({ at: now(), bytes: most });
        if (read === "over") return most < perFile ? enough() : tooLarge();
        if (read === undefined) return unread();
        spent.push({ at: now(), bytes: read.byteLength });
        return { ok: true, name: value.name, type: value.type, data: read };
      } catch {
        return by.signal.aborted ? no("refused", GONE) : unread();
      } finally {
        waiting -= 1;
      }
    });
    turn = mine;
    return mine;
  };

  /*
   * A PART OF ITSELF BROUGHT INTO SIGHT: from a person's press in the frame,
   * and never put to them, since a scroll changes nothing and the dialog an
   * opening is put to them in is no place for one. With no press it is
   * refused, quietly; the host scrolls only what scrolls this frame, to a
   * point inside its own box.
   */
  const scroll = async (ask: FrameAsk, by: AskedBy): Promise<GuestOpened> => {
    const top = ask["top"];
    if (typeof top !== "number" || !Number.isFinite(top) || Math.abs(top) > 1_000_000) return no("malformed", "A part of the view is brought into sight by its distance from the view's top, in its own pixels.");
    if (!options.scroll) return no("unsupported", "This page scrolls nothing for a view.");
    const pressed = await options.press.take();
    if (by.signal.aborted) return no("refused", GONE);
    if (pressed === "no") return no("no-press", "Nothing was pressed in the view, so the page was not scrolled.");
    /* A press the page cannot place for sure (one a moment ago answered already) moves the page once a second at most: a tour's next step, not a shaking page. */
    if (pressed === "unsure") {
      if (now() - lastUnsure < UNSURE_SCROLL_MS) return no("rate-limited", "The page was scrolled for this view a moment ago.");
      lastUnsure = now();
    }
    if (options.mayMove && !options.mayMove()) return no("rate-limited", "Something is waiting for your answer, so the page was not scrolled.");
    return (await options.scroll(top)) ? { ok: true } : no("failed", "The page could not be scrolled there.");
  };
  let lastUnsure = -Infinity;

  return async (ask, by) => {
    if (ask.type === "file") return file(ask, by);
    if (!options.act()) return no("rate-limited", "The view asked for too much at once; this was not done.");
    if (ask.type === "scroll") return scroll(ask, by);
    if (ask.type === "open") return open(ask, by);
    if (ask.type === "open-form") return openForm(ask, by);
    return submitForm(ask, by);
  };
}

/** A form's values as plain data, or undefined where they are none, or too much. */
export function plainValues(values: unknown): Readonly<Record<string, unknown>> | undefined {
  if (!isPlain(values) || Object.keys(values).length > MOST_FIELDS) return undefined;
  const copy = plainCopy(values, { values: MOST_VALUES, text: MOST_VALUES });
  return copy && JSON.stringify(copy.value).length <= MOST_VALUES ? (copy.value as Record<string, unknown>) : undefined;
}

/** A file's bytes, read no further than `most`: "over" where there are more. */
async function bytesOf(window: Window & typeof globalThis, at: string, most: number, signal: AbortSignal): Promise<ArrayBuffer | "over" | undefined> {
  const response = await window.fetch(at, { credentials: "same-origin", signal });
  if (!response.ok) return undefined;
  /* A host that answers from somewhere else hands nothing of it. */
  if (response.url && new window.URL(response.url).origin !== window.location.origin) return undefined;
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  const parts: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > most) {
      void reader.cancel().catch(() => undefined);
      return "over";
    }
    parts.push(value);
  }
  const all = new Uint8Array(bytes);
  let at0 = 0;
  for (const part of parts) {
    all.set(part, at0);
    at0 += part.byteLength;
  }
  return all.buffer;
}

