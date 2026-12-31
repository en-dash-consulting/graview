import { fileSrc, isFileValue, isImage, labelOf, localeFor, momentAsRead, safeFileHref, timeAsRead, timeZoneFor, weekdayAsRead, type AnySchema, type MessageRecord, type RequestAction, type RequestActionResult, type Principal, type RequestAsked, type Store } from "@graview/core";
import { saidByReader } from "./asker-of-reader.js";
import { answersRequests, mayEdit, mayRemove, mayResolve, mentionsIn, reaches, speakerOf, talkSeatOf, LONGEST_MESSAGE, REQUEST_STATUS_LABELS, type Mentionable, type ResolvedRoom } from "@graview/core/rooms";
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Files } from "@graview/primitives/pages";
import type { PageContext } from "./page-context.js";
import { GROUPED_WITHIN_MS } from "./chat-look.js";

/*
 * ONE MESSAGE, AS A CHAT DRAWS IT (Graview HQ feature:f-room-page-looks-like-chat):
 * the first of a run from one person under their picture and name, the rest
 * of the run under it with only the words; what may be done with it — Reply,
 * and Edit, Remove and Copy behind "⋯" — out of sight until a pointer rests
 * on it, the keyboard reaches it, a finger taps it or holds it.
 */

/** Enter sends, Shift+Enter (and a word being composed) is a new line. */
export const sends = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => event.key === "Enter" && !event.shiftKey && !event.altKey && !event.nativeEvent.isComposing;

/** Who said it, by name: their record's, the name they posted under, or their id. */
export function nameOf(message: MessageRecord, store: Store<AnySchema>): string {
  const record = store.graph.getNode(message.author);
  if (record) return labelOf(store.schema.tryDefinition(record.kind as string) as never, record as never);
  return message.authorName ?? idWords(message.author);
}

/** An id said where no name was kept: "Someone" for a seat said apart to this reader (`someone~`), else the id. */
export const idWords = (id: string): string => (id.startsWith("someone~") ? "Someone" : id);

/** Who said it, as this reader knows them: "You", or their name. */
export function authorWords(message: MessageRecord, store: Store<AnySchema>, reader: Principal | undefined): string {
  return saidByReader(message, reader) ? "You" : nameOf(message, store);
}

/** The time a message was said, as the app says a time: "8:02 AM", "08:02". */
export const timeWords = (at: string): string => timeAsRead(at);

/** When it was said, whole: "Nov 30, 2026, 8:02 AM". */
export const momentWords = (at: string): string => momentAsRead(at);

/** The day an instant falls on, on the clock the page says times on (the reader's, else the app's): "2026-11-30". */
export function dayAt(stamp: number): string {
  const part = Object.fromEntries(new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: timeZoneFor() }).formatToParts(stamp).map((one) => [one.type, one.value]));
  return `${part["year"]}-${part["month"]}-${part["day"]}`;
}

/** The day a message was said. */
export const dayOf = (at: string): string => {
  const stamp = Date.parse(at);
  return Number.isNaN(stamp) ? at.slice(0, 10) : dayAt(stamp);
};

/** A day as a conversation says it: "Today", "Yesterday", "Thursday" this week, "Monday, Nov 3" before, with the year when it is not this one. */
export function dayWords(day: string, today: string = dayAt(Date.now())): string {
  if (day === today) return "Today";
  const apart = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / 86_400_000);
  if (apart === 1) return "Yesterday";
  if (apart > 1 && apart < 7) return new Intl.DateTimeFormat(localeFor(), { weekday: "long", timeZone: "UTC" }).format(Date.parse(`${day}T12:00:00Z`));
  return weekdayAsRead(day, { weekday: "long", ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: true } : {}) });
}

/** Whether `next` reads as part of the run `previous` began: one person, one day, close in time, nothing between them. */
export function continues(previous: MessageRecord | undefined, next: MessageRecord, previousHasReplies: boolean): boolean {
  if (!previous || previousHasReplies || previous.author !== next.author || previous.persona !== next.persona) return false;
  if (dayOf(previous.at) !== dayOf(next.at)) return false;
  const gap = Date.parse(next.at) - Date.parse(previous.at);
  return Number.isFinite(gap) && gap >= 0 && gap < GROUPED_WITHIN_MS;
}

/** A person's two letters: "NP" for Nora Park, "S" for Sam. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((one) => /[\p{L}\p{N}]/u.test(one));
  const letters = (words.length > 1 ? [words[0]!, words.at(-1)!] : words).map((one) => [...one.replace(/^[^\p{L}\p{N}]+/u, "")][0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

/** The picture on a person's record, where its kind keeps one: the first image among its fields. */
export function pictureOf(store: Store<AnySchema>, person: string, files: PageContext<AnySchema>["files"]): string | undefined {
  const record = store.graph.getNode(person) as (Record<string, unknown> & { readonly kind?: unknown }) | undefined;
  if (!record) return undefined;
  for (const value of Object.values(record)) {
    const file = Array.isArray(value) ? value.find(isFileValue) : value;
    if (isFileValue(file) && isImage(file) && safeFileHref(file.href)) return fileSrc(files, file.href);
  }
  return undefined;
}

/** A person's face in a conversation: their picture, else their initials on the app's own tint. Said by their name beside it, so a reader hears it once. */
export function Avatar({ context, person, name, mine }: { readonly context: PageContext<AnySchema>; readonly person: string; readonly name: string; readonly mine?: boolean }) {
  const picture = pictureOf(context.store, person, context.files);
  const [broken, setBroken] = useState(false);
  return (
    <span className="gv-avatar" aria-hidden="true" data-testid="message-avatar" {...(mine ? { "data-mine": "" } : {})}>
      {picture && !broken ? <img src={picture} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /> : initialsOf(name)}
    </span>
  );
}

const LINK = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/;

/** One line of markdown-lite: `code`, **strong**, *emphasis*, a link, and a mention of somebody here — the reader's own stronger. */
function inline(text: string, people: readonly Mentionable[], me: string | undefined, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|(@[\p{L}\p{N}_'-]+(?: (?!https?:\/\/)[\p{L}\p{N}_'-]+)?)/gu;
  let at = 0;
  let n = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > at) out.push(text.slice(at, start));
    const [whole, code, strong, em, link, mention] = match;
    const k = `${key}-${n++}`;
    if (code) out.push(<code key={k} style={{ fontFamily: "var(--graview-font-mono, ui-monospace, monospace)", fontSize: "0.92em", padding: "0 .25em", borderRadius: 4, background: "color-mix(in srgb, var(--graview-ink) 8%, transparent)" }}>{code.slice(1, -1)}</code>);
    else if (strong) out.push(<strong key={k}>{strong.slice(2, -2)}</strong>);
    else if (em) out.push(<em key={k}>{em.slice(1, -1)}</em>);
    else if (link && LINK.test(link)) out.push(<a key={k} href={link} target="_blank" rel="noopener noreferrer nofollow" style={{ color: "var(--graview-accent)", overflowWrap: "anywhere", textUnderlineOffset: "0.2em" }}>{link}</a>);
    else if (mention) {
      // The longest name it begins with that is somebody's: "@Sam Rivera" before "@Sam".
      const named = mentionsIn(mention, people);
      if (named.length > 0) {
        const person = people.find((one) => one.id === named[0])!;
        const said = mention.slice(1).toLowerCase().startsWith(person.name.toLowerCase()) ? `@${mention.slice(1, 1 + person.name.length)}` : mention.split(" ")[0]!;
        // The reader's own: named, or reached by what was named — a persona they own, a role they hold.
        const mine = reaches([person.id], people, me);
        out.push(
          <strong key={k} className="gv-mention" data-testid="mention" data-person={person.id} {...(person.kind ? { "data-kind": person.kind } : {})} {...(mine ? { "data-me": "" } : {})} style={{ color: mine ? undefined : "var(--graview-accent)", fontWeight: 600 }}>
            {said}
          </strong>,
        );
        if (said.length < mention.length) out.push(mention.slice(said.length));
      } else out.push(whole);
    } else out.push(whole);
    at = start + whole.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** A message's body, drawn: paragraphs, its lines kept, markdown-lite within them. Never HTML. */
export function MessageBody({ body, people, me }: { readonly body: string; readonly people: readonly Mentionable[]; readonly me?: string }) {
  const paragraphs = body.split(/\n{2,}/);
  return (
    <>
      {paragraphs.map((paragraph, p) => (
        <p key={p} style={{ margin: p === 0 ? 0 : "0.5em 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {paragraph.split("\n").map((line, l) => (
            <Fragment key={l}>
              {l > 0 ? <br /> : null}
              {inline(line, people, me, `${p}-${l}`)}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  );
}

/** Whether a message names the reader. */
export const namesMe = (message: MessageRecord, people: readonly Mentionable[], me: string | undefined): boolean => me !== undefined && !message.removed && message.author !== me && reaches(mentionsIn(message.body, people), people, me);

/**
 * WHOSE AGENT SAID IT (Graview HQ feature:f-mention-any-marked-kind-and-act-as,
 * feature:f-person-tends-their-agents-threads): beside an agent's name, or
 * its persona's, ", for Nick" — the words `speakerOf` says it in everywhere
 * else — and an "Agent" badge, never a person's. A person's post carries
 * neither.
 */
export function agentWords(message: MessageRecord): string | undefined {
  if (message.authorKind !== "agent") return undefined;
  const whole = speakerOf(message);
  const name = message.personaName ?? message.authorName ?? idWords(message.author);
  return whole.startsWith(`${name}, `) ? whole.slice(name.length) : undefined;
}

/** The badge an agent's post carries, and the words that say whose it is; a persona's names the agent that said it on hover. */
export function AgentBadge({ message }: { readonly message: MessageRecord }) {
  if (message.authorKind !== "agent") return null;
  const words = agentWords(message);
  return (
    <>
      {words ? (
        <span data-testid="message-agent-for" className="gv-name" style={{ fontWeight: 400, marginInlineStart: 0 }}>
          {words}
        </span>
      ) : null}
      <span data-testid="message-agent-badge" className="gv-badge" data-badge="agent" style={BADGE} {...(message.personaName && message.authorName ? { title: `Said by ${message.authorName}` } : {})}>
        Agent
      </span>
    </>
  );
}

/** A badge: what someone or something is, in a word, small beside its name. */
export const BADGE = { display: "inline-block", fontSize: "0.72em", fontWeight: 600, lineHeight: 1.5, padding: "0 6px", borderRadius: 999, border: "1px solid color-mix(in srgb, var(--graview-ink) 22%, transparent)", color: "var(--graview-ink-muted, var(--graview-ink))", letterSpacing: "0.02em", whiteSpace: "nowrap" } as const;

/* ----------------------------------------------------------------- icons */

const svg = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, focusable: "false" as const };
export const ReplyIcon = () => (
  <svg {...svg}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5V20" />
  </svg>
);
export const MoreIcon = () => (
  <svg {...svg} fill="currentColor" stroke="none">
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);
export const SendIcon = () => (
  <svg {...svg} width={20} height={20}>
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </svg>
);
export const DownIcon = () => (
  <svg {...svg} width={16} height={16}>
    <path d="M12 5v14" />
    <path d="m19 12-7 7-7-7" />
  </svg>
);
export const CloseIcon = () => (
  <svg {...svg}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);
export const PictureIcon = () => (
  <svg {...svg} width={20} height={20}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m21 16-5-5-9 9" />
  </svg>
);

/* ------------------------------------------------------------- the message */

/** Who may do what with one message, in this log. */
export interface MessageActs {
  readonly people: readonly Mentionable[];
  readonly me: string | undefined;
  readonly editing: string | null;
  readonly setEditing: (id: string | null) => void;
  readonly act: (name: string, args: Record<string, unknown>) => boolean;
  /** Reply to the thread this message is in; none where the reader may not post. */
  readonly onReply?: () => void;
  readonly room: ResolvedRoom;
  readonly roles: readonly string[] | undefined;
  /** Resolve or reopen the thread a message began (Graview HQ feature:f-resolve-a-chat-thread); none where the reader changes nothing here. Offered on a thread's first message to whoever may (`mayResolve`). */
  readonly onSettle?: (opener: string, resolve: boolean) => void;
  /** Archive a thread whole, or bring it back (Graview HQ feature:f-person-tends-their-agents-threads): offered where Resolve is. */
  readonly onArchive?: (opener: string, archive: boolean) => void;
}

/** How long a finger rests on a message before its menu opens. */
const HOLD_MS = 480;

/** An id as a selector may quote it, where the page has no `CSS.escape`. */
export const quoted = (id: string): string => (typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(id) : id.replace(/["\\]/g, "\\$&"));

/** Whether the keyboard has nowhere: on the page's body, or on something taken away. */
const lost = (): boolean => {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
};

/** The keyboard goes back to the message itself once what it pressed is gone: never to the page's body. */
const backTo = (id: string) =>
  requestAnimationFrame(() => {
    if (!lost()) return;
    document.querySelector<HTMLElement>(`[data-message-id="${quoted(id)}"]`)?.focus({ preventScroll: true });
  });

/**
 * One message: the first of a run with its picture, name and time; one
 * that carries on a run with its words alone and the time where the pointer
 * rests. Reply and "⋯" (Edit, Remove, Copy) stand over its corner when it
 * is pointed at or reached; a finger holds it for the same menu.
 */
export function MessageRow({ context, message, acts, reply, first }: { readonly context: PageContext<AnySchema>; readonly message: MessageRecord; readonly acts: MessageActs; readonly reply?: boolean; readonly first: boolean }) {
  const { me, people, editing, setEditing, act, onReply, room, roles, onSettle, onArchive } = acts;
  const mine = saidByReader(message, context.principal);
  // Said as a persona: under its name, its agent and whose it is said beside it.
  const name = message.personaName ?? nameOf(message, context.store);
  const who = mine && !message.personaName ? "You" : name;
  const when = timeWords(message.at);
  // A visitor of a shared seat changes only what was kept under them (`talkSeatOf`).
  const { visitor, linkVisitor, agent } = talkSeatOf(context.principal);
  const editable = mayEdit(message, { id: me, ...(visitor ? { visitor } : {}) });
  const removable = mayRemove(room, message, { id: me, roles, ...(visitor ? { visitor } : {}), ...(linkVisitor ? { linkVisitor } : {}), ...(agent ? { agent } : {}) });
  // A thread's first message offers Resolve, or Reopen once it is resolved, to its author and to whoever moderates the room.
  const settles = onSettle !== undefined && !reply && mayResolve(room, message, { id: me, roles, ...(visitor ? { visitor } : {}), ...(linkVisitor ? { linkVisitor } : {}), ...(agent ? { agent } : {}) });
  const mentionsMe = namesMe(message, people, me);
  const [menu, setMenu] = useState(false);
  const held = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const opened = useRef(false);
  const isEditing = editing === message.id;
  const acting = !message.removed && !isEditing;
  /*
   * THE EDIT CLOSED, THE KEYBOARD ON THE MESSAGE IN THE SAME COMMIT. Landed a
   * frame later, the root's rule (`useTheKeyboardLandsSomewhere`) could find
   * the keyboard on <body> first and put it on Reply (the rooms harness). Its
   * own element, not the first of its id in the document.
   */
  const row = useRef<HTMLDivElement>(null);
  const backFromEditing = useRef(false);
  useLayoutEffect(() => {
    if (isEditing || !backFromEditing.current) return;
    backFromEditing.current = false;
    if (lost()) row.current?.focus({ preventScroll: true });
  }, [isEditing]);
  const leaveEditing = () => {
    backFromEditing.current = true;
    setEditing(null);
  };
  // The host's own actions on a request, beside where it stands: on the message the request began with, to the owners and the host's seat alone.
  const requestActions = room.to === "owners" && !message.removed && message.replyTo === undefined && (context.requestActions?.length ?? 0) > 0 && answersRequests(context.principal, context.store.policy) ? context.requestActions! : null;
  const canCopy = typeof navigator !== "undefined" && !!navigator.clipboard;
  const hasMenu = acting && (editable || removable || !!onReply || canCopy || settles);
  const said = (
    <time dateTime={message.at} title={momentWords(message.at)} className="gv-when">
      {when}
    </time>
  );
  const items: MenuItem[] = [
    ...(onReply ? [{ key: "reply", label: "Reply", testid: "message-menu-reply", run: onReply }] : []),
    ...(editable ? [{ key: "edit", label: "Edit", testid: "message-edit", run: () => setEditing(message.id) }] : []),
    ...(settles && message.archivedAt === undefined ? [message.resolvedAt !== undefined ? { key: "reopen", label: "Reopen thread", testid: "message-reopen", run: () => onSettle!(message.id, false) } : { key: "resolve", label: "Resolve thread", testid: "message-resolve", run: () => onSettle!(message.id, true) }] : []),
    ...(settles && onArchive ? [message.archivedAt !== undefined ? { key: "unarchive", label: "Bring thread back", testid: "message-unarchive", run: () => onArchive(message.id, false) } : { key: "archive", label: "Archive thread", testid: "message-archive", run: () => onArchive(message.id, true) }] : []),
    ...(canCopy ? [{ key: "copy", label: "Copy text", testid: "message-copy", run: () => void navigator.clipboard.writeText(message.body).catch(() => undefined) }] : []),
    ...(removable ? [{ key: "remove", label: "Remove", testid: "message-remove", bad: true, run: () => (act("remove-message", { id: message.id }), backTo(message.id)) }] : []),
  ];
  const stopHold = () => {
    if (held.current) clearTimeout(held.current.timer);
    held.current = null;
  };
  return (
    <div
      ref={row}
      data-testid="message"
      data-message-id={message.id}
      className="gv-msg"
      tabIndex={-1}
      role="article"
      aria-label={`${message.authorKind === "agent" ? `${speakerOf(message)}, an agent` : who}, ${when}`}
      {...(first ? { "data-first": "" } : {})}
      {...(reply ? { "data-reply": "" } : {})}
      {...(mine ? { "data-mine": "" } : {})}
      {...(message.removed ? { "data-removed": "" } : {})}
      {...(mentionsMe ? { "data-mentions-me": "" } : {})}
      {...(editable && acting ? { "data-editable": "" } : {})}
      {...(removable && acting ? { "data-removable": "" } : {})}
      onPointerDown={(event) => {
        if (event.pointerType !== "touch" || !hasMenu) return;
        opened.current = false;
        held.current = {
          x: event.clientX,
          y: event.clientY,
          timer: setTimeout(() => {
            opened.current = true;
            setMenu(true);
          }, HOLD_MS),
        };
      }}
      onPointerMove={(event) => {
        if (held.current && Math.hypot(event.clientX - held.current.x, event.clientY - held.current.y) > 10) stopHold();
      }}
      onPointerUp={stopHold}
      onPointerCancel={stopHold}
      onContextMenu={(event) => {
        // A finger held on the message: its menu, not the browser's (Android says so with a context menu before a hold is timed).
        if (opened.current) return event.preventDefault();
        if (held.current && hasMenu) {
          event.preventDefault();
          stopHold();
          opened.current = true;
          setMenu(true);
        }
      }}
    >
      {first ? <Avatar context={context} person={message.persona ?? message.author} name={name} mine={mine && !message.persona} /> : <span className="gv-side" aria-hidden="true">{when}</span>}
      <div style={{ minWidth: 0 }}>
        {first ? (
          <div className="gv-head">
            <span data-testid="message-author" className="gv-name">
              {who}
            </span>
            <AgentBadge message={message} />
            {said}
            {message.editedAt && !message.removed ? <span className="gv-when">(edited)</span> : null}
          </div>
        ) : message.editedAt && !message.removed ? (
          <span className="gv-when" style={{ float: "inline-end", marginInlineStart: 8 }}>
            (edited)
          </span>
        ) : null}
        {first ? null : <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>{said}</span>}
        {message.removed ? (
          <p data-testid="message-removed" className="gv-removed">
            This message was removed.
          </p>
        ) : isEditing ? (
          <EditInPlace
            body={message.body}
            label={`Edit your message from ${when}`}
            onSave={(body) => {
              if (act("edit-message", { id: message.id, body })) leaveEditing();
            }}
            onCancel={leaveEditing}
          />
        ) : message.body.trim() !== "" || !message.pictures?.length ? (
          <div data-testid="message-body" className="gv-body">
            <MessageBody body={message.body} people={people} {...(me !== undefined ? { me } : {})} />
          </div>
        ) : null}
        {/* The pictures it carries (Graview HQ feature:f-chat-pictures): small under its words, each opening full size, as a record's pictures do. */}
        {!message.removed && message.pictures && message.pictures.some(isFileValue) ? (
          <div className="gv-pictures" data-testid="message-pictures">
            <Files as="block" field="pictures" view="gallery" files={message.pictures.filter(isFileValue)} label={mine ? "Your pictures" : `${who}'s pictures`} />
          </div>
        ) : null}
        {/* Where a request to the owners stands, as its host or the owners said it: drawn to whoever asked and to the owners alike. */}
        {room.to === "owners" && !message.removed && (message.status || requestActions) ? (
          <div className="gv-request">
            {message.status ? (
              <p data-testid="request-status" data-status={message.status} style={{ margin: 0 }}>
                <span className="gv-status" data-status={message.status}>
                  {REQUEST_STATUS_LABELS[message.status]}
                </span>
              </p>
            ) : null}
            {requestActions ? <RequestActions actions={requestActions} request={{ messageId: message.id, said: message.body, askerName: name, intent: message.intent === "report" ? "report" : "request", ...(message.status ? { status: message.status } : {}), room: message.room, ...(message.about !== undefined ? { about: message.about } : {}) }} /> : null}
          </div>
        ) : null}
      </div>
      {hasMenu ? (
        <div className="gv-tools" aria-live="off" {...(menu ? { "data-open": "" } : {})}>
          {onReply ? (
            <button type="button" className="gv-icon" data-testid="message-reply" aria-label={mine ? `Reply to your message from ${when}` : `Reply to ${who}, ${when}`} title="Reply" onClick={onReply}>
              <ReplyIcon />
            </button>
          ) : null}
          <MessageMenu label={mine ? `More for your message from ${when}` : `More for ${who}'s message from ${when}`} items={items} open={menu} setOpen={setMenu} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * THE HOST'S OWN ACTIONS ON A REQUEST (Graview HQ
 * feature:f-talk-host-request-actions): one quiet button each, and what it
 * answered said in place — what it did, or why not. Pressed again while it
 * runs, nothing; it never leaves the keyboard on the page's body.
 */
function RequestActions({ actions, request }: { readonly actions: readonly RequestAction[]; readonly request: RequestAsked }) {
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<{ readonly id: string; readonly answer: RequestActionResult } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const run = async (action: RequestAction) => {
    if (running !== null) return;
    setRunning(action.id);
    setResult(null);
    let answer: RequestActionResult;
    try {
      const said = await action.run(request);
      answer = said && typeof (said as { said?: unknown }).said === "string" ? { said: (said as { said: string }).said } : said && typeof (said as { refused?: unknown }).refused === "string" ? { refused: (said as { refused: string }).refused } : { refused: `${action.label} said nothing back.` };
    } catch (error) {
      answer = { refused: error instanceof Error && error.message ? error.message : `${action.label} did not work.` };
    }
    if (!live.current) return;
    setRunning(null);
    setResult({ id: action.id, answer });
  };
  const refused = result !== null && "refused" in result.answer;
  return (
    <span data-testid="request-actions" style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px" }}>
      {actions.map((action) => (
        <button key={action.id} type="button" className="gv-request-act" data-testid={`request-action-${action.id}`} {...(running !== null ? { "aria-disabled": true } : {})} {...(running === action.id ? { "aria-busy": true } : {})} onClick={() => void run(action)}>
          {action.label}
        </button>
      ))}
      <span className="gv-request-said" data-testid="request-action-said" aria-live="polite" {...(result ? { "data-action": result.id, "data-result": refused ? "refused" : "said" } : {})}>
        {running !== null ? "Working…" : result ? ("refused" in result.answer ? result.answer.refused : result.answer.said) : ""}
      </span>
    </span>
  );
}

interface MenuItem {
  readonly key: string;
  readonly label: string;
  readonly testid: string;
  readonly bad?: boolean;
  readonly run: () => void;
}

/** "⋯" and what it opens: a menu the arrow keys move in, Escape and a press elsewhere close, the keyboard back on "⋯". */
function MessageMenu({ label, items, open, setOpen }: { readonly label: string; readonly items: readonly MenuItem[]; readonly open: boolean; readonly setOpen: (open: boolean) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const [at, setAt] = useState<{ readonly top: number; readonly left: number } | null>(null);
  /*
   * THE MENU STANDS OVER EVERYTHING, beside its "⋯": in the top layer where
   * the browser has one, so no log that scrolls, or page that clips, cuts
   * it off — below "⋯", or above it where the window has no room below.
   */
  useLayoutEffect(() => {
    if (!open) return setAt(null);
    const menu = list.current;
    const from = button.current?.getBoundingClientRect();
    if (!menu || !from) return;
    if (typeof menu.showPopover === "function" && !menu.matches(":popover-open")) {
      try {
        menu.showPopover();
      } catch {
        // Not in the top layer: fixed to the window all the same.
      }
    }
    const box = menu.getBoundingClientRect();
    const below = from.bottom + 4 + box.height <= window.innerHeight - 8;
    setAt({ top: Math.max(8, below ? from.bottom + 4 : from.top - 4 - box.height), left: Math.min(Math.max(8, from.right - box.width), window.innerWidth - box.width - 8) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }));
    const away = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (list.current?.contains(target) || button.current?.contains(target))) return;
      setOpen(false);
    };
    // Moved away from its "⋯" (the log scrolled under it, the window turned), it goes, and the keyboard goes back to "⋯": it would stand over the wrong message.
    const was = button.current?.getBoundingClientRect();
    const moved = (event: Event) => {
      if (event.target instanceof Node && list.current?.contains(event.target)) return;
      const now = button.current?.getBoundingClientRect();
      if (event.type === "scroll" && was && now && Math.abs(now.top - was.top) < 2 && Math.abs(now.left - was.left) < 2) return;
      const inside = !!list.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) requestAnimationFrame(() => (lost() ? button.current?.focus({ preventScroll: true }) : undefined));
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", moved, true);
    window.addEventListener("resize", moved);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [open]);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
  };
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = [...(list.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = event.key === "ArrowDown" ? (at + 1) % all.length : event.key === "ArrowUp" ? (at - 1 + all.length) % all.length : event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : -1;
    if (to >= 0) {
      event.preventDefault();
      all[to]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") close(false);
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="gv-icon"
        data-testid="message-more"
        aria-label={label}
        title="More"
        aria-haspopup="menu"
        aria-expanded={open}
        {...(open ? { "aria-controls": id } : {})}
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        <MoreIcon />
      </button>
      {open ? (
        <div ref={list} id={id} role="menu" aria-label={label} className="gv-menu" data-testid="message-menu" popover="manual" onKeyDown={move} style={at ? { top: at.top, left: at.left } : { top: 0, left: 0, visibility: "hidden" }}>
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-testid={item.testid}
              {...(item.bad ? { "data-bad": "" } : {})}
              onClick={() => {
                setOpen(false);
                item.run();
                // Whatever the row did, the keyboard is never left on the page's body: back on "⋯", or on the message where "⋯" is gone.
                requestAnimationFrame(() => (lost() ? button.current?.focus({ preventScroll: true }) : undefined));
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** A message edited where it stands: Enter saves, Escape leaves it as it was. */
function EditInPlace({ body, label, onSave, onCancel }: { readonly body: string; readonly label: string; readonly onSave: (body: string) => void; readonly onCancel: () => void }) {
  const [text, setText] = useState(body);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    area.current?.focus();
    area.current?.setSelectionRange(text.length, text.length);
  }, []);
  useGrows(area, text);
  return (
    <form
      data-testid="message-editing"
      style={{ display: "grid", marginTop: 4 }}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(text);
      }}
    >
      <div className="gv-box">
        <textarea
          ref={area}
          className="gv-field"
          aria-label={label}
          value={text}
          maxLength={LONGEST_MESSAGE}
          rows={1}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (sends(event)) {
              event.preventDefault();
              onSave(text);
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              onCancel();
            }
          }}
        />
      </div>
      <div className="gv-edit-keys">
        <span>
          Escape to{" "}
          <button type="button" onClick={onCancel}>
            cancel
          </button>
        </span>
        <span>
          Enter to{" "}
          <button type="submit" data-testid="message-save">
            save
          </button>
        </span>
      </div>
    </form>
  );
}

/** A field one line tall that grows with what is written in it, to the cap its style sets, and then scrolls. */
export function useGrows(area: { readonly current: HTMLTextAreaElement | null }, text: string): void {
  useEffect(() => {
    const field = area.current;
    if (!field) return;
    field.style.height = "auto";
    // Not laid out yet (a sheet not yet open): its own one line until it is.
    if (field.scrollHeight === 0) return void (field.style.height = "");
    const cap = parseFloat(getComputedStyle(field).maxHeight) || Infinity;
    field.style.height = `${Math.min(field.scrollHeight, cap)}px`;
  }, [text]);
}
