import { excerpt, labelOf, recordPath, roomsOfSchema, seatKeyOf, talkOfSchema, threadRoomsFor, type AnySchema, type MessageRecord, type Principal, type Store } from "@graview/core";
import { allMessages, READ_BY_LINK, readByLink, askerSeenAs, talkSeatOf, conversationsOf, editorRolesOf, threadsTouching, type TouchKind, frameworkRoomTitle, talksAsVisitor, mayPostIn, mayReadToOwners, mayReadShared, talkSeenBy, mayReadAiTurn, mayReadRoom, mentionablesOf, messageGist, messagesIn, roomKey, roomsOf, roomWords, threadKey, threadsIn, isResolved, LONGEST_MESSAGE, REOPEN_THREAD, RESOLVE_THREAD, type ResolvedRoom, speakerOf, isThreadArchived, isSetAside, ARCHIVE_THREAD, UNARCHIVE_THREAD } from "@graview/core/rooms";
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CHAT_CSS, NARROW } from "./chat-look.js";
import { saidByReader } from "./asker-of-reader.js";
import { authorWords, Avatar, quoted, CloseIcon, continues, dayOf, dayWords, DownIcon, MessageRow, momentWords, nameOf, SendIcon, sends, timeWords, useGrows, type MessageActs } from "./chat-message.js";
import { Link, useParams } from "./routing.js";
import { useStoreTick, type PageContext } from "./page-context.js";
import { PageMain } from "./page-shell.js";
import { SMALL, h1, h2, lede, quiet } from "./page-typography.js";
import { roomReadsFor, useRoomReads } from "./room-reads.js";
import { threadWanted, wantThread } from "./thread-wanted.js";
import { TalkMark, useTalkDock } from "./talk-door.js";
import { supportRowLabel, supportThreadOf, useSupportHere, useSupportThread, type SupportHere } from "./support-door.js";
import { AttachButton, AttachedPictures, usePictureAttach } from "./chat-pictures.js";
import { MentionButton, useMentionPicker } from "./mention-picker.js";
import { roomHeightOnThePage } from "./room-fit.js";

/*
 * A ROOM, DRAWN (Graview HQ feature:f-chat-rooms): what was said, live as
 * every record is, in a log a screen reader hears grow, and a composer
 * labeled for the room — Enter sends, Shift+Enter starts a new line. Your
 * own messages can be edited and removed in place; a room that lets you
 * moderate lets you remove anybody's. Reading a room moves where you have
 * read up to, which is what the bell counts from. Fetched when a room or
 * a record with a thread is first drawn.
 */

export { MessageBody } from "./chat-message.js";

const ANYONE: Principal = { kind: "human" };

/** The rooms the store's app declares, each with its defaults. */
export function roomsHere(store: Store<AnySchema>): readonly ResolvedRoom[] {
  const rooms = roomsOfSchema(store.schema);
  return rooms ? roomsOf({ rooms }) : [];
}

/** What the host lets a visitor say, where the reader is one — or on a link and not a member (`linkVisitor`) — and the host supplied talk (Graview HQ feature:f-talk-to-the-app); undefined for anybody else. */
const visitorTalk = (context: PageContext<AnySchema>) => (talksAsVisitor(readerOf(context)) ? talkOfSchema(context.store.schema) : undefined);

/** The seat the page is drawn for: the one it was handed, else the one its store is served as (`seenFor`), as the record and list pages read it. */
export function readerOf(context: PageContext<AnySchema>): Principal | undefined {
  const seat = context.principal ?? (context.store as { readonly seenFor?: Principal }).seenFor;
  // Nobody named, within a seat's view (the face's own `seenBy` of a page handed no seat): that seat.
  return seat?.boundBy !== undefined && seat.id === undefined && seat.roles === undefined ? seat.boundBy : seat;
}

/** What a closed composer says where the seat is not told the room's roles: a visitor, or a room that names none. */
const MEMBERS_POST = "Only the app's members may post here.";

/** A page of talk takes the column's whole measure, however little has been said: the field to write in is never a sliver. */
const FULL: CSSProperties = { width: "100%", boxSizing: "border-box" };

/** When something was last said, at a glance: the time today, "Yesterday", the weekday this week, else the day. */
export function glanceWords(at: string): string {
  const day = dayOf(at);
  const words = dayWords(day);
  return words === "Today" ? timeWords(at) : words;
}

/** What a room holds for this reader, live: its messages, the people it may name, and who the reader is in it. */
function useRoom(context: PageContext<AnySchema>, room: string, about: string | undefined) {
  const tick = useStoreTick(context.store);
  const store = context.store;
  const me = context.principal?.id;
  // Whom this reader's own conversations are kept under: a visitor's one visitor (Graview HQ feature:f-talk-visitor-asker-per-visitor), else the seat.
  const seat = talkSeatOf(context.principal);
  const asker = askerSeenAs(seat);
  // Said as one string, so a principal handed again with the same roles keeps the messages as they were.
  const roleWords = (context.principal?.roles ?? []).join("\u0000");
  // A conversation with the AI is its asker's until it is shared, and one with the owners its asker's and theirs (Graview HQ feature:f-talk-to-the-app), whatever store the page was handed; a person on a link who is not a member is a visitor to it whatever their roles.
  // One shared with the app's editors is theirs too, for those who joined the app (`mayReadShared`).
  const messages = useMemo(() => {
    const declared = roomsOfSchema(store.schema)?.[room];
    const editors = editorRolesOf(store.policy);
    const reader = { id: me, roles: roleWords === "" ? [] : roleWords.split("\u0000"), ...(seat.visitor ? { visitor: seat.visitor } : {}), ...(seat.linkVisitor ? { linkVisitor: true as const } : {}) };
    return messagesIn(store.graph as never, room, about).filter((one) => mayReadAiTurn(one, asker) && mayReadShared(one, reader, editors) && mayReadToOwners(declared, one, reader, declared?.to === "owners" ? editors : "*"));
  }, [store, tick, room, about, me, asker, roleWords, seat.linkVisitor, context.principal ? seatKeyOf(context.principal) : ""]);
  const people = useMemo(() => mentionablesOf(store.graph as never, store.schema, { people: context.people }), [store, tick, context.people]);
  return { messages, people };
}

/** The words a refusal says, from whatever was thrown. */
const refusalWords = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** How near the end of the log counts as reading the newest: what arrives then is brought into sight. */
const NEAR_THE_END = 64;
/** How long after a send a keyboard fallen to nothing is put back in the field: past where a loaded machine draws what the send changed. */
const KEPT_MS = 2500;
/** How much shorter than the window what is seen stands while a phone's keyboard is up: more than a scroll bar, less than any keyboard. */
const KEYBOARD_UP_PX = 100;

/**
 * Whether a phone's keyboard is up: the browser says where it stands
 * (`navigator.virtualKeyboard`, where it is lent and laid over the page),
 * or what is seen is shorter than the page's window (the layout viewport,
 * which a pinch's zoom leaves as it is) by a keyboard's worth. That reads
 * WebKit on an iPhone and Chrome on Android as they open; where the
 * keyboard shrinks the window itself, or floats, it reads no keyboard.
 */
export function aKeyboardIsUp(at: { readonly tall: number; readonly visualViewport?: { readonly height: number; readonly scale: number } | null; readonly navigator?: object } = { tall: document.documentElement.clientHeight || window.innerHeight, visualViewport: window.visualViewport, navigator }): boolean {
  const board = (at.navigator as { readonly virtualKeyboard?: { readonly boundingRect?: { readonly height: number } } } | undefined)?.virtualKeyboard?.boundingRect;
  if (board && board.height > 0) return true;
  const seen = at.visualViewport;
  return seen ? at.tall - seen.height * seen.scale > KEYBOARD_UP_PX : false;
}

/** Whether the window is a phone's, as it changes. */
function useNarrow(): boolean {
  const ask = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(NARROW).matches;
  const [narrow, setNarrow] = useState(ask);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(NARROW);
    const heard = () => setNarrow(query.matches);
    heard();
    query.addEventListener?.("change", heard);
    return () => query.removeEventListener?.("change", heard);
  }, []);
  return narrow;
}

/** The look, once per log: rules keyed to `data-graview-chat`, so a design's own sheet can set any of them. */
export const Look = () => <style>{CHAT_CSS}</style>;

/**
 * THE LOG OF A ROOM OR A THREAD (Graview HQ feature:f-room-page-looks-like-chat):
 * oldest at the top and newest at the bottom, in sight as it arrives unless
 * the reader scrolled back to read, when "New messages" brings them down to
 * it. A day is said once where it changes; a run of messages from one person
 * within a few minutes stands under one picture and name. A `log` region, so
 * a screen reader says what arrives without being asked.
 *
 * REPLIES FOLD UNDER THE MESSAGE THEY ANSWER (Graview HQ
 * feature:f-chat-threads-and-plain-words): "3 replies" under it, and what
 * is new among them, opened in place — in a sheet on a phone — with a field
 * to reply in. Reply on a reply answers the same thread: one level deep.
 * Reading the room reads its messages; a thread's replies are read once
 * the thread is opened.
 *
 * `fill` takes the height its parent gives it (a room's page, Talk) and
 * scrolls inside it. Otherwise it is part of the page it stands in, under a
 * record's page: no box of its own, as tall as what is said, so a wheel over
 * it scrolls the page in one piece (Graview HQ
 * feature:f-record-thread-scrolls-with-the-page).
 */
export function ChatLog({ context, room, about, label, fill, empty, readOnly }: { readonly context: PageContext<AnySchema>; readonly room: ResolvedRoom; readonly about?: string; readonly label: string; readonly fill?: boolean; readonly empty: string; readonly readOnly?: boolean }) {
  const { messages, people } = useRoom(context, room.id, about);
  const principal = readerOf(context) ?? ANYONE;
  const me = principal.id;
  const reads = roomReadsFor(context.viewerState, me);
  const marks = useRoomReads(reads);
  const box = useRef<HTMLDivElement>(null);
  const logId = useId();
  const near = useRef(true);
  // On its way to the end after "New messages": not "away", whatever the scroll says on the way.
  const jumping = useRef(false);
  /*
   * The log's height and scroll as last seen: a scroll that comes with a new
   * height and the scroll where it was is the log resized under it (the room
   * fitted, a phone's keyboard), not the reader.
   */
  const laid = useRef<{ readonly height: number; readonly top: number } | undefined>(undefined);
  const note = (at: HTMLElement) => void (laid.current = { height: at.clientHeight, top: at.scrollTop });
  const pin = (at: HTMLElement) => {
    at.scrollTop = at.scrollHeight;
    note(at);
  };
  const narrow = useNarrow();
  const [editing, setEditing] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  // The thread whose reply field has the keyboard, and each time it was asked to: Reply pressed again moves the keyboard again.
  const [replying, setReplying] = useState<{ readonly root: string; readonly asked: number } | null>(null);
  // What arrived below while the reader was reading further up, and whether they are away from the end at all.
  const [below, setBelow] = useState(0);
  const [away, setAway] = useState(false);
  const threads = useMemo(() => threadsIn(messages), [messages]);
  /*
   * A RESOLVED THREAD FOLDS AT THE FOOT (Graview HQ
   * feature:f-resolve-a-chat-thread): "2 resolved", opened in place, every
   * message of it kept; Reopen, a new reply or undo brings one back.
   */
  const openThreads = useMemo(() => threads.filter((thread) => !isSetAside(thread.root)), [threads]);
  const resolvedThreads = useMemo(() => threads.filter((thread) => isResolved(thread.root) && !isThreadArchived(thread.root)), [threads]);
  // An archived thread is set aside whole (Graview HQ feature:f-person-tends-their-agents-threads): folded under "N archived", kept, brought back from its menu.
  const archivedThreads = useMemo(() => threads.filter((thread) => isThreadArchived(thread.root)), [threads]);
  const [foldOpen, setFoldOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const foldId = `${logId}resolved`;
  const archiveId = `${logId}archived`;
  // A read-only store takes no message (Graview HQ feature:f-embed-read-only-mount): nothing to reply or post with is drawn.
  const posts = !readOnly && !context.store.readOnly && mayPostIn(room, principal.roles, visitorTalk(context));
  const key = roomKey(room.id, about);
  const lastRoot = threads.at(-1)?.root;
  const total = messages.length;
  // Reading it is having read it: where you read up to moves to the last message here — a thread's replies, to the last of them once it is open.
  useEffect(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (lastRoot) reads.mark(key, lastRoot.at);
    for (const thread of threads) {
      const last = thread.replies.at(-1);
      if (last && open.has(thread.root.id)) reads.mark(threadKey(room.id, about, thread.root.id), last.at);
    }
  }, [lastRoot?.id, lastRoot?.at, threads, open, reads, key, room.id, about]);
  /*
   * THE NEWEST STAYS IN SIGHT. Opened, the log is at its end; what arrives
   * while the reader is there is brought into sight, and so is anything
   * the reader sent. Further up, it waits below, counted on "New messages".
   */
  const seen = useRef<{ readonly roots: number; readonly last: string | undefined } | null>(null);
  useLayoutEffect(() => {
    const at = box.current;
    if (!at) return;
    const was = seen.current;
    seen.current = { roots: threads.length, last: lastRoot?.id };
    const mine = lastRoot !== undefined && saidByReader(lastRoot, principal) && was !== null && was.last !== lastRoot.id;
    if (was === null || near.current || mine) {
      pin(at);
      near.current = true;
      setBelow(0);
    } else if (was.last !== lastRoot?.id && threads.length > was.roots) setBelow((n) => n + (threads.length - was.roots));
  }, [threads.length, lastRoot?.id]);
  // The log's own height changes (the composer grew, the window turned, a picture came): at the end, it stays at the end.
  useEffect(() => {
    const at = box.current;
    if (!at || typeof ResizeObserver === "undefined") return;
    const keep = new ResizeObserver(() => {
      if (near.current) pin(at);
      else note(at);
    });
    keep.observe(at);
    const list = at.firstElementChild;
    if (list) keep.observe(list);
    return () => keep.disconnect();
  }, [threads.length === 0]);
  const toTheEnd = () => {
    const at = box.current;
    if (!at) return;
    at.scrollTo({ top: at.scrollHeight, behavior: typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    near.current = true;
    jumping.current = true;
    setBelow(0);
    setAway(false);
    // The keyboard stays in the log, on the newest message, never on the page's body.
    requestAnimationFrame(() => [...at.querySelectorAll<HTMLElement>(':scope > ol > [data-testid="thread"] > [data-testid="message"]')].at(-1)?.focus({ preventScroll: true }));
  };
  const act = (name: string, args: Record<string, unknown>) => {
    try {
      context.store.apply({ name, args }, context.principal ? { author: context.principal } : {});
      setSaid(null);
      return true;
    } catch (error) {
      setSaid(refusalWords(error));
      return false;
    }
  };
  const openThread = (root: string, reply: boolean) => {
    setOpen((was) => (was.has(root) ? was : new Set([...was, root])));
    if (reply) setReplying((was) => ({ root, asked: (was?.asked ?? 0) + 1 }));
  };
  const closeThread = (root: string) => {
    setOpen((was) => new Set([...was].filter((one) => one !== root)));
    setReplying(null);
    // The keyboard goes back to where the thread was opened from, never to the page's body.
    requestAnimationFrame(() => (box.current?.querySelector<HTMLElement>(`[data-thread="${quoted(root)}"] [data-testid="thread-toggle"]`) ?? box.current?.querySelector<HTMLElement>(`[data-message-id="${quoted(root)}"]`))?.focus({ preventScroll: true }));
  };
  // Resolved, the thread leaves the open ones: the keyboard goes to the fold it went into. Reopened from the fold, back onto its first message.
  const settle = (opener: string, resolve: boolean) => {
    if (!act(resolve ? RESOLVE_THREAD : REOPEN_THREAD, { id: opener })) return;
    requestAnimationFrame(() => (resolve ? box.current?.querySelector<HTMLElement>('[data-testid="threads-resolved-toggle"]') : box.current?.querySelector<HTMLElement>(`[data-message-id="${quoted(opener)}"]`))?.focus({ preventScroll: true }));
  };
  // Archived, the thread goes under "N archived": the keyboard goes to that fold. Brought back, onto its first message.
  const archiveThread = (opener: string, archive: boolean) => {
    if (!act(archive ? ARCHIVE_THREAD : UNARCHIVE_THREAD, { id: opener })) return;
    requestAnimationFrame(() => (archive ? box.current?.querySelector<HTMLElement>('[data-testid="threads-archived-toggle"]') : box.current?.querySelector<HTMLElement>(`[data-message-id="${quoted(opener)}"]`))?.focus({ preventScroll: true }));
  };
  const settles = !readOnly && !context.store.readOnly;
  const base: Omit<MessageActs, "onReply"> = { people, me, editing, setEditing, act, room, roles: principal.roles, ...(settles ? { onSettle: settle, onArchive: archiveThread } : {}) };
  let previous: { readonly message: MessageRecord; readonly replies: number } | undefined;
  /* One thread as the log draws it: its first message, "N replies", and the replies opened in place. */
  const drawThread = (thread: (typeof threads)[number]) => {
    const root = thread.root.id;
    const count = thread.replies.length;
    const isOpen = open.has(root);
    const tkey = threadKey(room.id, about, root);
    const readTo = marks[tkey];
    // A resolved thread has nothing new to say: it left the unread count.
    const fresh = isSetAside(thread.root) ? 0 : thread.replies.filter((one) => !one.removed && !saidByReader(one, principal) && (readTo === undefined || one.at > readTo)).length;
    const repliesId = `${logId}${root}-replies`;
    const day = dayOf(thread.root.at);
    const newDay = previous === undefined || dayOf(previous.message.at) !== day;
    const first = newDay || !continues(previous?.message, thread.root, (previous?.replies ?? 0) > 0);
    previous = { message: thread.root, replies: count };
    const replyActs = { ...base, ...(posts ? { onReply: () => openThread(root, true) } : {}) };
    const replies = (
      <div id={repliesId} data-testid="thread-replies" className="gv-replies">
        {thread.replies.map((reply, at) => (
          <MessageRow key={reply.id} context={context} message={reply} reply first={!continues(thread.replies[at - 1], reply, false)} acts={replyActs} />
        ))}
        {posts ? (
          <Composer
            context={context}
            room={room}
            {...(about ? { about } : {})}
            replyTo={root}
            label={`Reply to ${authorWords(thread.root, context.store, context.principal)}`}
            placeholder="Reply…"
            focus={replying?.root === root ? replying.asked : 0}
            onEscape={() => closeThread(root)}
            // A reply reopens a resolved thread, which moves out of the fold and is drawn anew: the keyboard follows it to its new field.
            {...(isSetAside(thread.root) ? { onSent: () => setReplying((was) => ({ root, asked: (was?.asked ?? 0) + 1 })) } : {})}
          />
        ) : null}
      </div>
    );
    return (
      <Fragment key={root}>
        {newDay ? (
          <li className="gv-day" data-testid="chat-day" data-day={day}>
            {dayWords(day)}
          </li>
        ) : null}
        <li data-testid="thread" data-thread={root} data-replies={count} {...(isResolved(thread.root) ? { "data-resolved": "" } : {})} style={{ display: "grid", minWidth: 0 }}>
          <MessageRow context={context} message={thread.root} first={first} acts={replyActs} />
          {thread.root.archivedAt !== undefined ? (
            <p data-testid="thread-archived-says" style={{ ...quiet, fontSize: SMALL, margin: "0 0 2px", marginInlineStart: 40 }}>
              {`Archived${thread.root.archivedBy !== undefined && thread.root.archivedBy === me ? " by you" : ""} · ${glanceWords(thread.root.archivedAt)}`}
            </p>
          ) : thread.root.resolvedAt !== undefined ? (
            <p data-testid="thread-resolved-says" style={{ ...quiet, fontSize: SMALL, margin: "0 0 2px", marginInlineStart: 40 }}>
              {`Resolved${thread.root.resolvedBy !== undefined && thread.root.resolvedBy === me ? " by you" : ""} · ${glanceWords(thread.root.resolvedAt)}`}
            </p>
          ) : null}
          {count > 0 ? (
            <button
              type="button"
              className="gv-thread-line"
              data-testid="thread-toggle"
              aria-expanded={isOpen}
              aria-controls={repliesId}
              onClick={() => (isOpen ? closeThread(root) : openThread(root, false))}
              style={{ marginInlineStart: 40 }}
            >
              {isOpen && !narrow ? "Hide replies" : `${count} ${count === 1 ? "reply" : "replies"}`}
              {fresh > 0 && !isOpen ? <span data-testid="thread-new" style={{ fontWeight: 400, color: "var(--graview-ink-muted)" }}>{` · ${fresh} new`}</span> : null}
            </button>
          ) : null}
          {isOpen && narrow ? (
            <ThreadSheet toField={replying?.root === root} title={`Replies to ${authorWords(thread.root, context.store, context.principal)}`} said={excerpt(messageGist(thread.root), 80)} onClose={() => closeThread(root)}>
              {replies}
            </ThreadSheet>
          ) : isOpen ? (
            replies
          ) : null}
        </li>
      </Fragment>
    );
  };
  return (
    <div data-graview-chat="" style={{ position: "relative", display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, ...(fill ? { flex: "1 1 auto" } : {}) }}>
      <Look />
      <div
        ref={box}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-label={label}
        data-testid="chat-log"
        data-room={room.id}
        {...(about ? { "data-about": about } : {})}
        {...(total > 0 && fill ? { tabIndex: 0 } : {})}
        className="gv-log"
        {...(fill ? { "data-fill": "" } : {})}
        onScroll={(event) => {
          const at = event.currentTarget;
          const was = laid.current;
          // Resized, not scrolled by the reader: at the end, it stays at the end.
          if (near.current && (was === undefined || (was.height !== at.clientHeight && Math.abs(was.top - at.scrollTop) < 1))) return pin(at);
          note(at);
          const gap = at.scrollHeight - at.scrollTop - at.clientHeight;
          if (jumping.current && gap >= NEAR_THE_END) return;
          jumping.current = false;
          near.current = gap < NEAR_THE_END;
          if (near.current && below > 0) setBelow(0);
          setAway(gap > Math.max(240, at.clientHeight * 0.6));
        }}
        {...(fill ? { style: { flex: "1 1 auto", minHeight: 0 } } : {})}
      >
        {threads.length === 0 ? (
          <p data-testid="chat-empty" className="gv-empty">
            {empty}
          </p>
        ) : (
          <ol className="gv-list">
            {openThreads.map((thread) => drawThread(thread))}
            {resolvedThreads.length > 0 ? (
              <li data-testid="threads-resolved" className="gv-resolved" style={{ display: "grid", minWidth: 0 }}>
                <button
                  type="button"
                  className="gv-thread-line"
                  data-testid="threads-resolved-toggle"
                  aria-expanded={foldOpen}
                  aria-controls={foldId}
                  onClick={() => setFoldOpen((was) => !was)}
                >
                  {`${resolvedThreads.length} resolved`}
                </button>
                {foldOpen ? (
                  <ol id={foldId} className="gv-list" data-testid="threads-resolved-list" aria-label={`Resolved threads in ${label}`}>
                    {(() => {
                      previous = undefined;
                      return resolvedThreads.map((thread) => drawThread(thread));
                    })()}
                  </ol>
                ) : null}
              </li>
            ) : null}
            {archivedThreads.length > 0 ? (
              <li data-testid="threads-archived" className="gv-resolved" style={{ display: "grid", minWidth: 0 }}>
                <button type="button" className="gv-thread-line" data-testid="threads-archived-toggle" aria-expanded={archiveOpen} aria-controls={archiveId} onClick={() => setArchiveOpen((was) => !was)}>
                  {`${archivedThreads.length} archived`}
                </button>
                {archiveOpen ? (
                  <ol id={archiveId} className="gv-list" data-testid="threads-archived-list" aria-label={`Archived threads in ${label}`}>
                    {(() => {
                      previous = undefined;
                      return archivedThreads.map((thread) => drawThread(thread));
                    })()}
                  </ol>
                ) : null}
              </li>
            ) : null}
          </ol>
        )}
      </div>
      {below > 0 || away ? (
        <button type="button" className="gv-jump" data-testid="chat-jump" onClick={toTheEnd}>
          <DownIcon />
          {below > 0 ? `${below} new ${below === 1 ? "message" : "messages"}` : "Latest"}
        </button>
      ) : null}
      {said ? (
        <p role="alert" data-testid="chat-refused" style={{ ...quiet, margin: "4px 0 0", color: "var(--graview-bad)" }}>
          {said}
        </p>
      ) : null}
    </div>
  );
}

/** A thread opened on a phone: a sheet from the foot, over the page, its replies and the field to reply in; Escape, the ×, or the shade around it close it. */
function ThreadSheet({ title, said, onClose, toField, children }: { readonly toField?: boolean; readonly title: string; readonly said: string; readonly onClose: () => void; readonly children: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const at = sheet.current;
    if (!at || at.open) return;
    if (typeof at.showModal === "function") at.showModal();
    else at.setAttribute("open", "");
    // The keyboard comes in with it: on the field to reply in where there is one, else the sheet's ×.
    // The field's own ask came before the sheet was open, and the sheet's opening took the keyboard to its first control: asked to reply, it goes to the field.
    requestAnimationFrame(() => {
      const field = at.querySelector<HTMLElement>('[data-testid="composer-field"]');
      if (toField && field) field.focus({ preventScroll: true });
      else if (!at.contains(document.activeElement)) (field ?? at.querySelector<HTMLElement>(".gv-sheet-close"))?.focus({ preventScroll: true });
    });
    return () => {
      if (at.open && typeof at.close === "function") at.close();
    };
  }, []);
  return (
    <dialog
      ref={sheet}
      className="gv-sheet"
      data-testid="thread-sheet"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A press on the shade around the sheet, not on the sheet.
        if (event.target === event.currentTarget) {
          const box = event.currentTarget.getBoundingClientRect();
          if (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right) onClose();
        }
      }}
    >
      <div className="gv-sheet-head">
        <h3 id={heading}>
          {title}
          <p>{said}</p>
        </h3>
        <button type="button" className="gv-icon gv-sheet-close" data-testid="thread-sheet-close" aria-label="Close the replies" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/**
 * THE COMPOSER: one field in a box with Send at its end, one line tall and
 * growing with what is written, labeled for whoever cannot see it — Enter
 * to send and Shift+Enter for a new line. A room you may read but not post
 * in says who may, rather than offering a field that would be refused. With
 * `replyTo`, it answers that message, under it.
 */
export function Composer({ context, room, about, label, placeholder, replyTo, focus, onEscape, onSent, style }: { readonly context: PageContext<AnySchema>; readonly room: ResolvedRoom; readonly about?: string; readonly label: string; readonly placeholder: string; readonly replyTo?: string; readonly focus?: number; readonly onEscape?: () => void; readonly onSent?: () => void; readonly style?: CSSProperties }) {
  const principal = readerOf(context) ?? ANYONE;
  const [text, setText] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const hint = `${id}-hint`;
  // Pictures pasted, dropped or picked (Graview HQ feature:f-chat-pictures): where the host takes them and the seat may attach them.
  const attaching = usePictureAttach(context);
  useEffect(() => {
    if (focus) area.current?.focus({ preventScroll: false });
    // Each ask a number of its own: asked again, the keyboard goes there again.
  }, [focus]);
  const keeping = useRef<(() => void) | null>(null);
  useEffect(() => () => keeping.current?.(), []);
  useGrows(area, text);
  // The @ picker (Graview HQ feature:f-mention-any-marked-kind-and-act-as): where the room reads mentions.
  const picking = useMentionPicker({ context, field: area, text, setText, on: room.mentions, room, ...(about !== undefined ? { about } : {}) });
  const reply = replyTo !== undefined;
  // A read-only store takes no message, and says nothing of it (Graview HQ feature:f-embed-read-only-mount).
  if (context.store.readOnly) return null;
  if (!mayPostIn(room, principal.roles, visitorTalk(context))) {
    // The roles a room names are a member's to be told; a visitor, or a room that names none, is told only that members may.
    const who = talksAsVisitor(principal) ? [] : (room.post ?? room.read ?? []);
    return (
      <p data-testid="composer-closed" style={{ ...quiet, margin: 0, ...style }}>
        {who.length > 0 ? `Only ${who.join(", ")} may post here.` : MEMBERS_POST}
      </p>
    );
  }
  // Read by people who came by the app's link, as the host serves them, or as the declaration lets them in: said before anybody posts.
  // A reply's box too: on a phone the thread's sheet covers the room's composer, and the reply is the one box a person sees.
  const readers = readByLink(context.store.policy, room, context.linkSeat);
  const pictures = attaching.on ? attaching.pictures : [];
  // Something to send: words, or a picture; never while a picture is still on its way to the host.
  const ready = (text.trim() !== "" || pictures.length > 0) && attaching.busy === null;
  /*
   * SENT, THE KEYBOARD STAYS IN THE FIELD (Graview HQ
   * feature:f-thread-composer-keeps-the-keyboard). What the message redraws
   * around the field — a thread's first message, the record's page, the
   * places that count what was said — can let the keyboard fall to the
   * page's body for a moment; on a loaded machine the `rooms` harness saw
   * it there. For the frames after a send (a few seconds), a keyboard fallen to nothing is
   * put back in the field before the frame is painted. A press, or the
   * keyboard moved anywhere else, ends it: that was somebody's choice.
   *
   * SO DOES THE KEYBOARD PUT AWAY (Graview HQ
   * feature:f-composer-keeper-ends-on-put-away). A phone's Done or a swipe
   * down lets the field go with a keyboard up; put back, the keyboard rose
   * again against the person's hand. So a field let go while a phone's
   * keyboard stood on the frame before, a keyboard gone down while the
   * field kept it, or Escape, ends the keeper, and the keyboard stays where
   * the person put it. The fall the keeper mends was only ever seen with no
   * keyboard up (a desk, the harness's phone), and is still put back there;
   * with a phone's keyboard up a fall cannot be told from Done, and is left.
   */
  const keepTheKeyboard = () => {
    keeping.current?.();
    const field = area.current;
    if (!field || typeof requestAnimationFrame !== "function") return;
    const until = performance.now() + KEPT_MS;
    let next = 0;
    // Whether a phone's keyboard stood on the frame before, and on any frame since the send.
    let wasUp = aKeyboardIsUp();
    let everUp = wasUp;
    const escaped = (event: KeyboardEvent) => {
      if (event.key === "Escape") done();
    };
    const done = () => {
      cancelAnimationFrame(next);
      document.removeEventListener("pointerdown", done, true);
      document.removeEventListener("keydown", escaped, true);
      if (keeping.current === done) keeping.current = null;
    };
    const look = () => {
      const active = document.activeElement;
      if (!field.isConnected || (active !== field && active !== null && active !== document.body && active !== document.documentElement)) return done();
      const up = aKeyboardIsUp();
      if (active !== field) {
        // Let go with a phone's keyboard up: the person put it away.
        if (wasUp) return done();
        field.focus({ preventScroll: true });
      } else if (everUp && !up) return done();
      wasUp = up;
      everUp ||= up;
      if (performance.now() < until) next = requestAnimationFrame(look);
      else done();
    };
    keeping.current = done;
    document.addEventListener("pointerdown", done, true);
    document.addEventListener("keydown", escaped, true);
    next = requestAnimationFrame(look);
  };
  const send = () => {
    if (!ready) return;
    try {
      context.store.apply({ name: "post-message", args: { room: room.id, ...(about ? { about } : {}), body: text, ...(pictures.length > 0 ? { pictures } : {}), ...(replyTo ? { replyTo } : {}) } }, context.principal ? { author: context.principal } : {});
      setText("");
      attaching.clear();
      setSaid(null);
      onSent?.();
      keepTheKeyboard();
    } catch (error) {
      setSaid(refusalWords(error));
    }
  };
  return (
    <form
      data-testid={reply ? "reply-composer" : "composer"}
      className="gv-composer"
      aria-label={label}
      style={{ display: "grid", position: "relative", ...style }}
      {...attaching.listen}
      {...(attaching.over ? { "data-dropping": "" } : {})}
      onSubmit={(event) => {
        event.preventDefault();
        send();
        // The keyboard stays in the field, whatever pressed Send.
        area.current?.focus({ preventScroll: true });
      }}
    >
      {picking.picker}
      <AttachedPictures attaching={attaching} field={area} />
      {/* Above the box, read before anything is typed, and the box keeps its place at the bottom. */}
      {readers ? (
        <span id={`${hint}-readers`} data-testid="composer-readers" className="gv-readers">
          {READ_BY_LINK}
        </span>
      ) : null}
      <div className="gv-box">
        <AttachButton attaching={attaching} />
        <MentionButton picking={picking} />
        <textarea
          ref={area}
          id={id}
          className="gv-field"
          data-testid="composer-field"
          aria-label={label}
          {...(reply ? (readers ? { "aria-describedby": `${hint}-readers` } : {}) : { "aria-describedby": readers ? `${hint}-readers ${hint}` : hint })}
          {...picking.fieldProps}
          value={text}
          maxLength={LONGEST_MESSAGE}
          rows={1}
          enterKeyHint="send"
          placeholder={placeholder}
          onChange={(event) => {
            setText(event.target.value);
            picking.follow();
          }}
          onSelect={picking.follow}
          onFocus={picking.enter}
          onBlur={picking.leave}
          onKeyDown={(event) => {
            if (picking.onKeyDown(event)) return;
            if (sends(event)) {
              event.preventDefault();
              send();
            } else if (event.key === "Escape" && onEscape && text.trim() === "") {
              event.preventDefault();
              event.stopPropagation();
              onEscape();
            }
          }}
        />
        <button type="submit" className="gv-send" data-testid="composer-send" aria-label="Send" title="Send" disabled={!ready}>
          <SendIcon />
        </button>
      </div>
      {reply ? null : (
        <span id={hint} data-testid="composer-hint" className="gv-hint">
          {room.mentions ? "Enter to send · @ to mention" : "Enter to send"}
        </span>
      )}
      {said ? (
        <p role="alert" data-testid="composer-refused" style={{ ...quiet, margin: "4px 0 0", color: "var(--graview-bad)" }}>
          {said}
        </p>
      ) : null}
    </form>
  );
}

/*
 * A ROOM FILLS THE SCREEN UNDER THE BAR, its composer on the bottom edge:
 * the height it is given is what is left of the window below its top (or
 * of the box that scrolls it, in a panel), less a phone's keyboard where
 * the browser shrinks only what is seen, and the field stands clear of the
 * level control where that stands over it.
 */
function useFillsTheScreen(inside: { readonly current: HTMLElement | null }, embedded: boolean): { readonly height: number | undefined; readonly foot: number } {
  const [fit, setFit] = useState<{ readonly height: number | undefined; readonly foot: number }>({ height: undefined, foot: 0 });
  useLayoutEffect(() => {
    if (embedded || typeof window === "undefined") return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const main = inside.current?.closest<HTMLElement>("[data-graview-page-main]") ?? inside.current;
      if (!main) return;
      let scroller: HTMLElement | null = main.parentElement;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      if (scroller === document.documentElement || scroller === document.body) scroller = null;
      const seen = window.visualViewport;
      let height: number;
      if (scroller) {
        const top = main.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        // In a box that scrolls, what of it the keyboard leaves in sight.
        const tall = Math.min(scroller.clientHeight, (seen ? seen.offsetTop + seen.height : window.innerHeight) - scroller.getBoundingClientRect().top);
        height = Math.max(320, Math.round(tall - top));
      } else {
        // On the page the window scrolls: to where what is seen ends as the page is scrolled now, which is where WebKit put the field above a phone's keyboard.
        const layout = document.documentElement.clientHeight || window.innerHeight;
        const zoomed = !!seen && seen.scale > 1.01;
        height = roomHeightOnThePage({
          top: main.getBoundingClientRect().top + window.scrollY,
          window: layout,
          // Pinched in, what is seen is not the keyboard's doing: the room fills the window as it would.
          seenTop: seen && !zoomed ? (typeof seen.pageTop === "number" ? seen.pageTop : window.scrollY + seen.offsetTop) : window.scrollY,
          seen: seen && !zoomed ? seen.height : layout,
        });
      }
      // The level control, where it stands over the field: the field stands above it. Under a phone's keyboard it is out of sight, and so out of the way.
      const field = main.querySelector<HTMLElement>('[data-testid="composer"] .gv-box, [data-testid="composer-closed"]')?.getBoundingClientRect();
      const dock = document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect();
      const bottom = seen ? seen.offsetTop + seen.height : window.innerHeight;
      const foot = field && dock && dock.width > 0 && dock.top < bottom && dock.right > field.left && dock.left < field.right ? Math.round(bottom - dock.top + 8) : 0;
      setFit((was) => (was.height === height && was.foot === foot ? was : { height, foot }));
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const later = [150, 600, 1500].map((ms) => setTimeout(soon, ms));
    // A field taking or giving up the keyboard: measured again as the keyboard comes and goes, where a browser says so late or not at all.
    const settling: ReturnType<typeof setTimeout>[] = [];
    const focusMoved = () => {
      soon();
      settling.splice(0).forEach(clearTimeout);
      settling.push(...[120, 360, 720].map((ms) => setTimeout(soon, ms)));
    };
    // The page scrolled while a keyboard stands over it: where what is seen ends has moved (a browser need not say so on the visual viewport).
    const scrolled = () => {
      const seen = window.visualViewport;
      if (seen && seen.height < (document.documentElement.clientHeight || window.innerHeight) - 1) soon();
    };
    window.addEventListener("resize", soon);
    window.addEventListener("scroll", scrolled, { passive: true });
    window.visualViewport?.addEventListener("resize", soon);
    window.visualViewport?.addEventListener("scroll", soon);
    document.addEventListener("focusin", focusMoved);
    document.addEventListener("focusout", focusMoved);
    return () => {
      cancelAnimationFrame(frame);
      later.forEach(clearTimeout);
      settling.forEach(clearTimeout);
      document.removeEventListener("focusin", focusMoved);
      document.removeEventListener("focusout", focusMoved);
      window.removeEventListener("resize", soon);
      window.removeEventListener("scroll", scrolled);
      window.visualViewport?.removeEventListener("resize", soon);
      window.visualViewport?.removeEventListener("scroll", soon);
    };
  }, [embedded]);
  return fit;
}


/**
 * A ROOM'S OWN PAGE, at `/~rooms/<room>`: its title and what it is for at
 * the top, what was said filling the screen below them with the newest at
 * the bottom, and the composer on the bottom edge. An empty room says so in
 * a line, and the keyboard waits in the field.
 */
export function RoomPage({ context }: { readonly context: PageContext<AnySchema> }) {
  const params = useParams();
  const rooms = roomsHere(context.store);
  const room = rooms.find((one) => one.id === params["room"] && !one.about);
  const principal = context.principal ?? ANYONE;
  const heading = useId();
  const inside = useRef<HTMLElement>(null);
  const embedded = !!context.embedded;
  const fit = useFillsTheScreen(inside, embedded);
  const tick = useStoreTick(context.store);
  const said = useMemo(() => (room ? messagesIn(context.store.graph as never, room.id).length : 0), [context.store, tick, room?.id]);
  useEffect(() => {
    if (room && typeof document !== "undefined") document.title = `${room.title} · ${context.brand?.name ?? "Graview"}`;
  }, [room?.title]);
  // Nothing said yet: the keyboard waits in the field, where a pointer is the reader's (a phone's keyboard is not raised unasked).
  useEffect(() => {
    if (!room || said > 0 || typeof window === "undefined" || !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    const later = setTimeout(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected && !active.matches("h1, [data-graview-page-title]")) return;
      inside.current?.querySelector<HTMLElement>('[data-testid="composer-field"]')?.focus({ preventScroll: true });
    }, 250);
    return () => clearTimeout(later);
  }, [room?.id]);
  if (!room || !mayReadRoom(room, principal.roles)) {
    return (
      <PageMain context={context} data-testid="room-missing">
        <h1 style={h1} data-graview-page-title="">
          No room here
        </h1>
        <p style={lede}>{room ? "This room is for some people only, and you are not among them." : "There is no room at this address."}</p>
      </PageMain>
    );
  }
  const height = embedded ? "min(80vh, 760px)" : fit.height !== undefined ? `${fit.height}px` : "calc(100dvh - var(--graview-one-face-bar, 0px))";
  return (
    <PageMain
      context={context}
      data-testid="room-page"
      data-room={room.id}
      style={{ ...FULL, height, minHeight: 320, paddingTop: "clamp(12px, 3vh, 28px)", paddingBottom: 0, gap: 0, gridTemplateRows: "auto minmax(0, 1fr)", alignContent: "stretch" }}
    >
      <header style={{ display: "grid", gap: 2, paddingBottom: 4 }}>
        <h1 id={heading} style={{ ...h1, fontSize: "var(--graview-text-heading)" }} data-graview-page-title="">
          {room.title}
        </h1>
        {room.description ? <p style={{ ...quiet, margin: 0, fontSize: SMALL, overflowWrap: "anywhere" }}>{room.description}</p> : null}
      </header>
      <section ref={inside} aria-labelledby={heading} data-graview-chat="" style={{ display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0 }}>
        <ChatLog context={context} room={room} label={`Messages in ${room.title}`} empty={`No messages yet. Say the first thing in ${room.title}.`} fill />
        <Composer
          context={context}
          room={room}
          label={`Message ${room.title}`}
          placeholder={`Message ${room.title}`}
          style={{ paddingTop: 8, paddingBottom: `calc(max(12px, env(safe-area-inset-bottom, 0px)) + ${fit.foot}px)` }}
        />
      </section>
    </PageMain>
  );
}

/** THE ROOMS, at `/~rooms`: each app-wide room this reader may read, with what is new in it. */
export function RoomsPage({ context }: { readonly context: PageContext<AnySchema> }) {
  useStoreTick(context.store);
  const principal = context.principal ?? ANYONE;
  const rooms = roomsHere(context.store).filter((room) => !room.about && mayReadRoom(room, principal.roles));
  const reads = useRoomReads(roomReadsFor(context.viewerState, principal.id));
  return (
    <PageMain context={context} data-testid="rooms-page">
      <h1 style={h1} data-graview-page-title="">
        Rooms
      </h1>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {rooms.map((room) => {
          const messages = messagesIn(context.store.graph as never, room.id);
          const fresh = messages.filter((one) => !one.removed && one.author !== principal.id && (reads[room.id] === undefined || one.at > reads[room.id]!)).length;
          return (
            <li key={room.id}>
              <Link to={`/~rooms/${room.id}`} data-testid="room-link" data-room={room.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 14px", minHeight: 44, boxSizing: "border-box", borderRadius: "var(--graview-radius-sm, 8px)", border: "1px solid var(--graview-edge)", color: "var(--graview-ink)", textDecoration: "none" }}>
                <span style={{ fontWeight: 600 }}>{room.title}</span>
                <span style={quiet}>{fresh > 0 ? `${fresh} new` : `${messages.length} ${messages.length === 1 ? "message" : "messages"}`}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </PageMain>
  );
}

/** A room the app does not declare, as a log reads it: one of the framework's own ("Questions to the AI", "Design changes"), read here, posted in where it is kept. */
export const frameworkRoom = (id: string): ResolvedRoom => ({ id, title: frameworkRoomTitle(id) ?? roomWords(id), mentions: false });

/**
 * THE THREADS UNDER A RECORD'S PAGE: each room declared about its kind,
 * with what was said about this record and the composer — a labeled
 * region of its own after the page, whoever designed the page — and any
 * other conversation kept about it (one of the framework's own rooms),
 * read here.
 */
export function RecordThreads({ context, record }: { readonly context: PageContext<AnySchema>; readonly record: { readonly id: string; readonly kind: string } }) {
  const tick = useStoreTick(context.store);
  const principal = context.principal ?? ANYONE;
  const declared = roomsHere(context.store);
  // Each room about its kind — or, where there is none, a host's thread on any record (Graview HQ feature:f-talk-to-the-app).
  const threads = threadRoomsFor(roomsOfSchema(context.store.schema), record.kind);
  const rooms = declared.filter((room) => threads.includes(room.id) && mayReadRoom(room, principal.roles));
  const others = useMemo(() => {
    const known = new Set(declared.map((room) => room.id));
    return [...new Set(allMessages(context.store.graph as never).flatMap((one) => (one.about === record.id && !known.has(one.room) && mayReadAiTurn(one, askerSeenAs(talkSeatOf(principal))) && mayReadShared(one, principal, editorRolesOf(context.store.policy)) ? [one.room] : [])))].map(frameworkRoom);
  }, [context.store, tick, record.id, principal]);
  const node = context.store.graph.getNode(record.id);
  if (!node) return null;
  const name = labelOf(context.store.schema.tryDefinition(record.kind) as never, node as never);
  const own = new Set([...rooms, ...others].map((room) => roomKey(room.id, record.id)));
  return (
    <>
      {rooms.map((room) => (
        <Thread key={room.id} context={context} room={room} record={record.id} name={name} />
      ))}
      {others.map((room) => (
        <Thread key={room.id} context={context} room={room} record={record.id} name={name} readOnly />
      ))}
      <TouchedBy context={context} record={record.id} name={name} own={own} tick={tick} />
    </>
  );
}

/** How a thread touched a record, in words. */
const VIA_WORDS: Readonly<Record<TouchKind, string>> = { about: "said about it", mentioned: "names it", changed: "the AI changed it" };

/**
 * THE THREADS THAT TOUCHED A RECORD, ON ITS PAGE (Graview HQ
 * feature:f-talk-to-the-app): every conversation elsewhere that named it
 * or in which the AI changed it — its own thread is above — newest first,
 * as this seat may read them. A press opens Talk on that conversation,
 * and the Map lights what it touched.
 */
function TouchedBy({ context, record, own, tick }: { readonly context: PageContext<AnySchema>; readonly record: string; readonly name: string; readonly own: ReadonlySet<string>; readonly tick: number }) {
  const dock = useTalkDock();
  const heading = useId();
  const held = useRef<HTMLElement>(null);
  const lined = useLinedUpWithThePage(held);
  const principal = context.principal ?? ANYONE;
  const store = context.store;
  const touching = useMemo(() => threadsTouching(store as never, record, principal).filter((one) => !own.has(one.conversation)), [store, tick, record, principal, own]);
  if (!dock || touching.length === 0) return null;
  const rooms = roomsHere(store);
  return (
    <section ref={held} aria-labelledby={heading} data-testid="record-touched-by" data-graview-chat="" data-about={record} style={{ ...THREAD_BOX, ...lined }}>
      <h2 id={heading} style={h2}>
        Talked about elsewhere
      </h2>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
        {touching.map((one) => {
          const root = store.graph.getNode(one.root) as unknown as MessageRecord | undefined;
          const on = one.about !== undefined ? store.graph.getNode(one.about) : undefined;
          const title = on ? labelOf(store.schema.tryDefinition(on.kind as string) as never, on as never) : (rooms.find((room) => room.id === one.room)?.title ?? frameworkRoomTitle(one.room) ?? roomWords(one.room));
          return (
            <li key={one.key} className="gv-conversation">
              <button
                type="button"
                data-testid="touched-by"
                data-key={one.key}
                data-conversation={one.conversation}
                aria-label={`${title}: ${one.via.map((via) => VIA_WORDS[via]).join(", ")}. Open in Talk`}
                onClick={() => dock.open({ chosen: one.conversation, about: record })}
                style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "0 12px", width: "calc(100% + 20px)", boxSizing: "border-box", margin: "0 -10px", padding: "8px 10px", minHeight: 48, border: "none", borderRadius: "var(--graview-radius-sm, 8px)", background: "none", color: "var(--graview-ink)", font: "inherit", textAlign: "start", cursor: "pointer" }}
              >
                <span style={{ display: "grid", minWidth: 0 }}>
                  <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{title}</span>
                  <span style={{ ...quiet, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {one.via.map((via) => VIA_WORDS[via]).join(" · ")}
                    {root ? ` — ${excerpt(messageGist(root), 100)}` : ""}
                  </span>
                </span>
                <time dateTime={one.lastAt} title={momentWords(one.lastAt)} style={{ ...quiet, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                  {glanceWords(one.lastAt)}
                </time>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/*
 * A THREAD UNDER A RECORD'S PAGE IS ONE MORE OF ITS SECTIONS: as far below
 * what the page ends with ("Show 5 more", a design's last line) as the
 * page's own headings are below what comes before them — the column's
 * gap, or the margin a design gives its sections (`useLinedUpWithThePage`
 * measures it). Every side is said by its own longhand, so lining it up
 * with the page moves its sides and never takes back the room above it.
 */
const THREAD_BOX: CSSProperties = {
  maxWidth: 760,
  marginTop: 40,
  marginBottom: 0,
  marginInlineStart: "auto",
  marginInlineEnd: "auto",
  paddingTop: 0,
  paddingBottom: 40,
  paddingInlineStart: "var(--graview-gutter, 20px)",
  paddingInlineEnd: "var(--graview-gutter, 20px)",
  display: "grid",
  gap: 6,
  boxSizing: "border-box",
  width: "100%",
  // The one face's bar is kept clear by the page's own scroll padding (`focus-clear.ts`): only the air is the message's.
  scrollMarginTop: 16,
};

function Thread({ context, room, record, name, readOnly }: { readonly context: PageContext<AnySchema>; readonly room: ResolvedRoom; readonly record: string; readonly name: string; readonly readOnly?: boolean }) {
  const heading = useId();
  const count = messagesIn(context.store.graph as never, room.id, record).filter((one) => !one.removed && mayReadAiTurn(one, askerSeenAs(talkSeatOf(context.principal))) && mayReadShared(one, context.principal ?? ANYONE, editorRolesOf(context.store.policy))).length;
  const held = useRef<HTMLElement>(null);
  const lined = useLinedUpWithThePage(held);
  // Asked for from the city or the list of conversations: brought into sight once the page above it has laid out.
  useEffect(() => {
    if (!threadWanted(record)) return;
    // The keyboard comes with it: the badge or row it was asked from is gone, and the thread's heading has it, never the page's body.
    const later = setTimeout(() => {
      held.current?.scrollIntoView({ block: "start", behavior: "auto" });
      held.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    }, 350);
    return () => clearTimeout(later);
  }, [record]);
  return (
    <section ref={held} id={`talk-${room.id}`} aria-labelledby={heading} data-testid="record-thread" data-graview-chat="" data-room={room.id} data-about={record} style={{ ...THREAD_BOX, ...lined }}>
      <h2 id={heading} tabIndex={-1} style={{ ...h2, outline: "none" }}>
        {room.title}
        {count > 0 ? <span style={{ ...quiet, fontWeight: 400 }}> · {count}</span> : null}
      </h2>
      <ChatLog context={context} room={room} about={record} label={`${room.title} on ${name}`} empty={readOnly ? "Nothing here." : "No comments yet."} {...(readOnly ? { readOnly } : {})} />
      {readOnly ? null : <Composer context={context} room={room} about={record} label={`Comment on ${name}`} placeholder="Write a comment…" style={{ marginTop: 4 }} />}
    </section>
  );
}

/**
 * THE HOST'S SUPPORT CHAT, AS ONE OF THE CONVERSATIONS (Graview HQ
 * feature:f-support-chat, feature:f-one-menu-top-right): first in the
 * Talk panel and on every conversation's page, so the one menu offers one
 * Conversations row rather than a row for each place to talk. Its thread is
 * the person's alone, never in the app's graph, so it is no conversation of
 * the graph's: a row that opens the support panel, with the replies that
 * wait unseen. `onOpen` runs first, to put the keyboard where the panel
 * gives it back to.
 */
export function SupportConversation({ here, className, style, onOpen }: { readonly here: SupportHere; readonly className?: string; readonly style?: CSSProperties; readonly onOpen?: () => void }) {
  const { unseen } = useSupportThread(supportThreadOf(here.support));
  const label = supportRowLabel(here.support.title);
  return (
    <button
      type="button"
      data-testid="support-conversation"
      {...(className ? { className } : {})}
      {...(unseen > 0 ? { "data-unread": String(unseen) } : {})}
      onClick={() => {
        onOpen?.();
        here.open();
      }}
      style={style}
    >
      <span aria-hidden="true" style={{ display: "inline-grid", placeItems: "center", width: 32, height: 32, borderRadius: 999, background: "var(--graview-panel-muted)", color: "var(--graview-ink-muted)" }}>
        <TalkMark size={16} />
      </span>
      <span style={{ display: "grid", minWidth: 0 }}>
        <span style={{ fontWeight: unseen > 0 ? 700 : 600, overflowWrap: "anywhere" }}>{label}</span>
        <span style={{ ...quiet, fontSize: SMALL }}>Just between you and them</span>
      </span>
      {unseen > 0 ? (
        <span data-testid="support-unread" style={{ fontSize: SMALL, fontWeight: 600, color: "var(--graview-accent)", whiteSpace: "nowrap", alignSelf: "start", paddingTop: 2 }}>
          {unseen} new
        </span>
      ) : (
        <span />
      )}
    </button>
  );
}

/**
 * EVERY CONVERSATION THIS READER MAY SEE, at `/~conversations` (Graview HQ
 * feature:f-conversations-in-the-graph): each room for the whole app and
 * each record's thread with something said in it, newest first, what is
 * new marked — whatever room it is, the app's own or one the framework
 * keeps. A room opens at its page, a record's thread under the record's;
 * a conversation with no page of its own opens here. The host's support
 * chat, where it gives one, is first.
 */
export function ConversationsPage({ context }: { readonly context: PageContext<AnySchema> }) {
  const tick = useStoreTick(context.store);
  const principal = context.principal ?? ANYONE;
  const reads = useRoomReads(roomReadsFor(context.viewerState, principal.id));
  const [shown, setShown] = useState<string | null>(null);
  const support = useSupportHere();
  const store = context.store;
  const rooms = roomsHere(store);
  const people = useMemo(() => mentionablesOf(store.graph as never, store.schema, { people: context.people }), [store, tick, context.people]);
  // What the seat is served, the seat bounding it included: a conversation on a record it may not see is never listed.
  const list = conversationsOf(talkSeenBy(typeof store.seenBy === "function" ? store.seenBy(principal).graph : store.graph, roomsOfSchema(store.schema), principal, editorRolesOf(store.policy)) as never, { rooms, ...(principal.id !== undefined ? { person: principal.id } : {}), ...(talkSeatOf(principal).visitor ? { asker: askerSeenAs(talkSeatOf(principal)) } : {}), ...(principal.roles ? { roles: principal.roles } : {}), readUpTo: reads, people, titleOf: frameworkRoomTitle });
  useEffect(() => {
    if (typeof document !== "undefined") document.title = `Conversations · ${context.brand?.name ?? "Graview"}`;
  }, []);
  const row: CSSProperties = { display: "grid", gridTemplateColumns: "36px minmax(0, 1fr) auto", gap: "0 12px", alignItems: "center", width: "calc(100% + 20px)", boxSizing: "border-box", padding: "10px 10px", margin: "0 -10px", minHeight: 56, border: "none", borderRadius: "var(--graview-radius-sm, 8px)", background: "none", color: "var(--graview-ink)", font: "inherit", textAlign: "start", textDecoration: "none", cursor: "pointer" };
  return (
    <PageMain context={context} data-testid="conversations-page" data-graview-chat="" style={FULL}>
      <Look />
      <h1 style={h1} data-graview-page-title="">
        Conversations
      </h1>
      {support ? <SupportConversation here={support} style={{ ...row, marginBottom: 2 }} /> : null}
      {list.length === 0 && !support ? (
        <p data-testid="conversations-empty" style={lede}>
          No conversations yet.
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
          {list.map((one) => {
            const record = one.about !== undefined ? store.graph.getNode(one.about) : undefined;
            if (one.about !== undefined && !record) return null;
            const recordName = record ? labelOf(store.schema.tryDefinition(record.kind as string) as never, record as never) : undefined;
            const room = rooms.find((candidate) => candidate.id === one.room);
            const who = saidByReader(one.last, principal) ? "You" : speakerOf(one.last, people.find((person) => person.id === one.last.author)?.name);
            const body = (
              <>
                <Avatar context={context} person={one.last.author} name={saidByReader(one.last, principal) ? nameOf(one.last, store) : who} mine={saidByReader(one.last, principal)} />
                <span style={{ display: "grid", minWidth: 0 }}>
                  <span style={{ fontWeight: one.unread > 0 ? 700 : 600, overflowWrap: "anywhere" }}>{recordName ?? one.title}</span>
                  <span style={{ ...quiet, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", ...(one.unread > 0 ? { color: "var(--graview-ink)" } : {}) }}>
                    {recordName ? `${one.title} · ` : ""}
                    {who}: {excerpt(messageGist(one.last), 120)}
                  </span>
                </span>
                <span style={{ display: "grid", justifyItems: "end", gap: 2, alignSelf: "start", paddingTop: 2 }}>
                  <time dateTime={one.lastAt} title={momentWords(one.lastAt)} style={{ ...quiet, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", ...(one.unread > 0 ? { color: "var(--graview-accent)", fontWeight: 600 } : {}) }}>
                    {glanceWords(one.lastAt)}
                  </time>
                  {one.unread > 0 ? (
                    <span data-testid="conversation-unread" style={{ fontSize: SMALL, fontWeight: 600, color: "var(--graview-accent)", whiteSpace: "nowrap" }}>
                      {one.mentions > 0 ? `${one.unread} new · mentions you` : `${one.unread} new`}
                    </span>
                  ) : null}
                </span>
              </>
            );
            const marks = { "data-testid": "conversation", "data-key": one.key, "data-room": one.room, ...(one.about ? { "data-about": one.about } : {}), ...(one.unread > 0 ? { "data-unread": String(one.unread) } : {}) };
            return (
              <li key={one.key} className="gv-conversation">
                {record ? (
                  <Link to={recordPath(store.schema, record.kind as string, record.id)} {...marks} onClick={() => wantThread(record.id)} style={row}>
                    {body}
                  </Link>
                ) : room ? (
                  <Link to={`/~rooms/${room.id}`} {...marks} style={row}>
                    {body}
                  </Link>
                ) : (
                  <>
                    <button type="button" {...marks} aria-expanded={shown === one.key} onClick={() => setShown((was) => (was === one.key ? null : one.key))} style={row}>
                      {body}
                    </button>
                    {shown === one.key ? (
                      <div style={{ padding: "0 0 16px" }}>
                        <ChatLog context={context} room={room ?? frameworkRoom(one.room)} {...(one.about ? { about: one.about } : {})} label={recordName ? `${one.title} on ${recordName}` : one.title} empty="Nothing here." readOnly />
                      </div>
                    ) : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </PageMain>
  );
}

/**
 * THE THREAD STANDS IN THE PAGE'S OWN COLUMN, whoever designed the page:
 * its start where the page's title starts, and no wider than the page's
 * column, measured as the page lays out — so a design's record page and
 * the thread under it read as one page.
 */
/** How far the page's own section headings stand below what comes before them: the margin above its last section with a heading (not a thread) and the column's gap; 40 where nothing says. */
function sectionSpacing(column: HTMLElement): number {
  const sections = [...column.children].filter((child, at) => at > 0 && !child.matches('[data-testid="record-thread"]') && child.querySelector(":scope > h2, :scope > header > h2") !== null);
  const last = sections.at(-1);
  if (!last) return 40;
  const style = getComputedStyle(column);
  const gap = /grid|flex/.test(style.display) ? parseFloat(style.rowGap) || 0 : 0;
  const spacing = Math.round((parseFloat(getComputedStyle(last).marginTop) || 0) + gap);
  return spacing >= 16 && spacing <= 96 ? spacing : 40;
}

function useLinedUpWithThePage(held: { readonly current: HTMLElement | null }): CSSProperties {
  const [lined, setLined] = useState<CSSProperties>({});
  const [, again] = useState(0);
  // The page above may arrive after the thread (a design's page is fetched): asked again for a moment after the first draw.
  useEffect(() => {
    const later = [120, 600, 1500].map((ms) => setTimeout(() => again((n) => n + 1), ms));
    return () => later.forEach(clearTimeout);
  }, []);
  useLayoutEffect(() => {
    const at = held.current;
    const parent = at?.parentElement;
    if (!at || !parent || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const title = parent.querySelector<HTMLElement>("[data-graview-page-title], main h1, [data-graview-page-main] h1");
      const column = title?.closest<HTMLElement>("[data-graview-page-main], main") ?? null;
      if (!title || !column) return setLined((was) => (Object.keys(was).length === 0 ? was : {}));
      const box = parent.getBoundingClientRect();
      const style = getComputedStyle(parent);
      const left = box.left + (parseFloat(style.paddingLeft) || 0);
      const right = box.right - (parseFloat(style.paddingRight) || 0);
      const start = Math.max(0, Math.round(title.getBoundingClientRect().left - left));
      const end = Math.min(right, column.getBoundingClientRect().right - (parseFloat(getComputedStyle(column).paddingRight) || 0)) - left;
      const width = Math.min(760, end - start);
      if (!(width > 240)) return setLined((was) => (Object.keys(was).length === 0 ? was : {}));
      const above = sectionSpacing(column);
      setLined((was) => (was.marginInlineStart === start && was.width === width && was.marginTop === above ? was : { marginInlineStart: start, marginInlineEnd: 0, paddingInlineStart: 0, paddingInlineEnd: 0, width, maxWidth: "none", marginTop: above }));
    };
    measure();
    const watching = new ResizeObserver(measure);
    watching.observe(parent);
    return () => watching.disconnect();
  });
  return lined;
}

export default RoomPage;
