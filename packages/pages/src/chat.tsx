import { excerpt, labelOf, recordPath, roomsOfSchema, type AnySchema, type MessageRecord, type Principal, type Store } from "@graview/core";
import { allMessages, conversationsOf, frameworkRoomTitle, mayEdit, mayPostIn, mayReadAiTurn, mayReadRoom, mayRemove, mentionablesOf, mentionsIn, messagesIn, roomKey, roomsOf, roomWords, threadKey, threadsIn, LONGEST_MESSAGE, type Mentionable, type ResolvedRoom } from "@graview/core/rooms";
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Link, useParams } from "./routing.js";
import { useStoreTick, type PageContext } from "./page-context.js";
import { PageMain } from "./page-shell.js";
import { BODY, SMALL, button, h1, h2, lede, quiet } from "./page-typography.js";
import { roomReadsFor, useRoomReads } from "./room-reads.js";
import { threadWanted, wantThread } from "./thread-wanted.js";

/*
 * A ROOM, DRAWN (Graview HQ feature:f-chat-rooms): what was said, live as
 * every record is, in a log a screen reader hears grow, and a composer
 * labeled for the room — Enter sends, Shift+Enter starts a new line. Your
 * own messages can be edited and removed in place; a room that lets you
 * moderate lets you remove anybody's. Reading a room moves where you have
 * read up to, which is what the bell counts from. Fetched when a room or
 * a record with a thread is first drawn.
 */

const ANYONE: Principal = { kind: "human" };

/** The rooms the store's app declares, each with its defaults. */
function roomsHere(store: Store<AnySchema>): readonly ResolvedRoom[] {
  const rooms = roomsOfSchema(store.schema);
  return rooms ? roomsOf({ rooms }) : [];
}

/** Who said it, as this reader knows them: "You", their record's name, the name they posted under, or their id. */
function authorWords(message: MessageRecord, store: Store<AnySchema>, me: string | undefined): string {
  if (me !== undefined && message.author === me) return "You";
  const record = store.graph.getNode(message.author);
  if (record) return labelOf(store.schema.tryDefinition(record.kind as string) as never, record as never);
  return message.authorName ?? message.author;
}

/** When it was said: the time today, else the day and the time. */
function whenWords(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at;
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const LINK = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/;

/** One line of markdown-lite: `code`, **strong**, *emphasis*, a link, and a mention of somebody here. */
function inline(text: string, people: readonly Mentionable[], key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|(@[\p{L}\p{N}_'-]+(?: [\p{L}\p{N}_'-]+)?)/gu;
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
    else if (link && LINK.test(link)) out.push(<a key={k} href={link} target="_blank" rel="noopener noreferrer nofollow" style={{ color: "var(--graview-accent)", overflowWrap: "anywhere" }}>{link}</a>);
    else if (mention) {
      // The longest name it begins with that is somebody's: "@Sam Rivera" before "@Sam".
      const named = mentionsIn(mention, people);
      if (named.length > 0) {
        const person = people.find((one) => one.id === named[0])!;
        const said = mention.slice(1).toLowerCase().startsWith(person.name.toLowerCase()) ? `@${mention.slice(1, 1 + person.name.length)}` : mention.split(" ")[0]!;
        out.push(<strong key={k} data-testid="mention" data-person={person.id} style={{ color: "var(--graview-accent)", fontWeight: 600 }}>{said}</strong>);
        if (said.length < mention.length) out.push(mention.slice(said.length));
      } else out.push(whole);
    } else out.push(whole);
    at = start + whole.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** A message's body, drawn: paragraphs, its lines kept, markdown-lite within them. Never HTML. */
export function MessageBody({ body, people }: { readonly body: string; readonly people: readonly Mentionable[] }) {
  const paragraphs = body.split(/\n{2,}/);
  return (
    <>
      {paragraphs.map((paragraph, p) => (
        <p key={p} style={{ margin: p === 0 ? 0 : "0.5em 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {paragraph.split("\n").map((line, l) => (
            <Fragment key={l}>
              {l > 0 ? <br /> : null}
              {inline(line, people, `${p}-${l}`)}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  );
}

/** What a room holds for this reader, live: its messages, the people it may name, and who the reader is in it. */
function useRoom(context: PageContext<AnySchema>, room: string, about: string | undefined) {
  const tick = useStoreTick(context.store);
  const store = context.store;
  const me = context.principal?.id;
  // A conversation with the AI is its asker's until it is shared, whatever store the page was handed.
  const messages = useMemo(() => messagesIn(store.graph as never, room, about).filter((one) => mayReadAiTurn(one, me)), [store, tick, room, about, me]);
  const people = useMemo(() => mentionablesOf(store.graph as never, store.schema), [store, tick]);
  return { messages, people };
}

/** The textarea's style, shared by the composer and an edit in place. */
const field: CSSProperties = {
  font: "inherit",
  fontSize: BODY,
  lineHeight: 1.45,
  width: "100%",
  boxSizing: "border-box",
  minHeight: "2.75rem",
  maxHeight: "12rem",
  resize: "vertical",
  padding: "10px 12px",
  borderRadius: "var(--graview-radius-sm, 8px)",
  border: "1px solid var(--graview-edge-bright)",
  background: "var(--graview-panel)",
  color: "var(--graview-ink)",
};

const primary: CSSProperties = { ...button, minHeight: 44, minWidth: 44, background: "var(--graview-accent)", color: "var(--graview-accent-ink)", borderColor: "transparent", fontWeight: 600 };
const small: CSSProperties = { ...button, minHeight: 32, minWidth: 44, padding: "4px 10px", background: "transparent", borderColor: "transparent", boxShadow: "none", color: "var(--graview-ink-muted)" };

/** A page of talk takes the column's whole measure, however little has been said: the field to write in is never a sliver. */
const FULL: CSSProperties = { width: "100%", boxSizing: "border-box" };

/** Enter sends, Shift+Enter (and a word being composed) is a new line. */
const sends = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => event.key === "Enter" && !event.shiftKey && !event.altKey && !event.nativeEvent.isComposing;

/** The words a refusal says, from whatever was thrown. */
const refusalWords = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Who may do what with one message, in this log. */
interface MessageActs {
  readonly people: readonly Mentionable[];
  readonly me: string | undefined;
  readonly editing: string | null;
  readonly setEditing: (id: string | null) => void;
  readonly act: (name: string, args: Record<string, unknown>) => boolean;
  /** Reply to the thread this message is in; none where the reader may not post. */
  readonly onReply?: () => void;
  readonly room: ResolvedRoom;
  readonly roles: readonly string[] | undefined;
}

/** One message: who said it and when, what was said (or that it was removed, or the field it is edited in), and Reply, Edit and Remove where they may be done. */
function MessageRow({ context, message, acts, reply }: { readonly context: PageContext<AnySchema>; readonly message: MessageRecord; readonly acts: MessageActs; readonly reply?: boolean }) {
  const { me, people, editing, setEditing, act, onReply, room, roles } = acts;
  const mine = me !== undefined && message.author === me;
  const who = authorWords(message, context.store, me);
  const when = whenWords(message.at);
  const editable = mayEdit(message, { id: me });
  const removable = mayRemove(room, message, { id: me, roles });
  return (
    <div data-testid="message" data-message-id={message.id} {...(reply ? { "data-reply": "" } : {})} {...(mine ? { "data-mine": "" } : {})} {...(message.removed ? { "data-removed": "" } : {})} style={{ display: "grid", gap: 2, minWidth: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "0 8px" }}>
        <span data-testid="message-author" style={{ fontWeight: 600, fontSize: SMALL, color: mine ? "var(--graview-accent)" : "var(--graview-ink)" }}>{who}</span>
        <time dateTime={message.at} style={{ ...quiet }}>{when}</time>
        {message.editedAt && !message.removed ? <span style={quiet}>(edited)</span> : null}
      </div>
      {message.removed ? (
        <p data-testid="message-removed" style={{ ...quiet, margin: 0, fontStyle: "italic" }}>This message was removed.</p>
      ) : editing === message.id ? (
        <EditInPlace
          body={message.body}
          label={`Edit your message from ${when}`}
          onSave={(body) => {
            if (act("edit-message", { id: message.id, body })) setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div data-testid="message-body" style={{ fontSize: BODY, lineHeight: 1.45, color: "var(--graview-ink)" }}>
          <MessageBody body={message.body} people={people} />
        </div>
      )}
      {(onReply || editable || removable) && editing !== message.id && !message.removed ? (
        <div style={{ display: "flex", gap: 0, marginInlineStart: -10 }}>
          {onReply ? (
            <button type="button" data-testid="message-reply" style={small} aria-label={mine ? `Reply to your message from ${when}` : `Reply to ${who}, ${when}`} onClick={onReply}>
              Reply
            </button>
          ) : null}
          {editable ? (
            <button type="button" data-testid="message-edit" style={small} aria-label={`Edit your message from ${when}`} onClick={() => setEditing(message.id)}>
              Edit
            </button>
          ) : null}
          {removable ? (
            <button type="button" data-testid="message-remove" style={small} aria-label={mine ? `Remove your message from ${when}` : `Remove ${who}'s message from ${when}`} onClick={() => act("remove-message", { id: message.id })}>
              Remove
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * THE LOG OF A ROOM OR A THREAD: each message with who said it and when,
 * edited or removed where it was, and — on your own, or any for a role the
 * room lets moderate — Edit and Remove. A `log` region, so a screen reader
 * says what arrives without being asked.
 *
 * REPLIES FOLD UNDER THE MESSAGE THEY ANSWER (Graview HQ
 * feature:f-chat-threads-and-plain-words): "3 replies" under it, and what
 * is new among them, opened in place with a field to reply in. Reply on a
 * reply answers the same thread: one level deep. Reading the room reads
 * its messages; a thread's replies are read once the thread is opened.
 */
export function ChatLog({ context, room, about, label, tall, empty, readOnly }: { readonly context: PageContext<AnySchema>; readonly room: ResolvedRoom; readonly about?: string; readonly label: string; readonly tall?: boolean; readonly empty: string; readonly readOnly?: boolean }) {
  const { messages, people } = useRoom(context, room.id, about);
  const principal = context.principal ?? ANYONE;
  const me = principal.id;
  const reads = roomReadsFor(context.viewerState, me);
  const marks = useRoomReads(reads);
  const box = useRef<HTMLDivElement>(null);
  const logId = useId();
  const near = useRef(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  // The thread whose reply field has the keyboard, and each time it was asked to: Reply pressed again moves the keyboard again.
  const [replying, setReplying] = useState<{ readonly root: string; readonly asked: number } | null>(null);
  const threads = useMemo(() => threadsIn(messages), [messages]);
  const posts = !readOnly && mayPostIn(room, principal.roles);
  const key = roomKey(room.id, about);
  const lastRoot = threads.at(-1)?.root;
  // Reading it is having read it: where you read up to moves to the last message here — a thread's replies, to the last of them once it is open.
  useEffect(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (lastRoot) reads.mark(key, lastRoot.at);
    for (const thread of threads) {
      const last = thread.replies.at(-1);
      if (last && open.has(thread.root.id)) reads.mark(threadKey(room.id, about, thread.root.id), last.at);
    }
  }, [lastRoot?.id, lastRoot?.at, threads, open, reads, key, room.id, about]);
  // The newest stays in sight as it arrives, unless the reader scrolled back to read.
  useLayoutEffect(() => {
    const at = box.current;
    if (at && near.current) at.scrollTop = at.scrollHeight;
  }, [threads.length]);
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
    requestAnimationFrame(() => (box.current?.querySelector<HTMLElement>(`[data-thread="${CSS.escape(root)}"] [data-testid="thread-toggle"]`) ?? box.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(root)}"] [data-testid="message-reply"]`))?.focus());
  };
  const base: Omit<MessageActs, "onReply"> = { people, me, editing, setEditing, act, room, roles: principal.roles };
  return (
    <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
      <div
        ref={box}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-label={label}
        data-testid="chat-log"
        data-room={room.id}
        {...(about ? { "data-about": about } : {})}
        tabIndex={0}
        onScroll={(event) => {
          const at = event.currentTarget;
          near.current = at.scrollHeight - at.scrollTop - at.clientHeight < 48;
        }}
        style={{ maxHeight: tall ? "min(62dvh, 640px)" : "min(56dvh, 520px)", overflowY: "auto", overscrollBehavior: "contain", outlineOffset: 2, minWidth: 0 }}
      >
        {threads.length === 0 ? (
          <p data-testid="chat-empty" style={{ ...quiet, fontSize: BODY, margin: 0, padding: "4px 0 8px" }}>
            {empty}
          </p>
        ) : (
          <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {threads.map((thread) => {
              const root = thread.root.id;
              const count = thread.replies.length;
              const isOpen = open.has(root);
              const tkey = threadKey(room.id, about, root);
              const readTo = marks[tkey];
              const fresh = thread.replies.filter((one) => !one.removed && one.author !== me && (readTo === undefined || one.at > readTo)).length;
              const repliesId = `${logId}${root}-replies`;
              return (
                <li key={root} data-testid="thread" data-thread={root} data-replies={count} style={{ display: "grid", gap: 6, padding: "10px 0", borderTop: "1px solid color-mix(in srgb, var(--graview-edge) 55%, transparent)", minWidth: 0 }}>
                  <MessageRow context={context} message={thread.root} acts={{ ...base, ...(posts ? { onReply: () => openThread(root, true) } : {}) }} />
                  {count > 0 ? (
                    <button
                      type="button"
                      data-testid="thread-toggle"
                      aria-expanded={isOpen}
                      aria-controls={repliesId}
                      onClick={() => (isOpen ? closeThread(root) : openThread(root, false))}
                      style={{ ...small, justifySelf: "start", marginInlineStart: -10, color: "var(--graview-accent)", fontWeight: 600 }}
                    >
                      {isOpen ? "Hide replies" : `${count} ${count === 1 ? "reply" : "replies"}`}
                      {fresh > 0 && !isOpen ? <span data-testid="thread-new" style={{ fontWeight: 400, color: "var(--graview-ink-muted)" }}>{` · ${fresh} new`}</span> : null}
                    </button>
                  ) : null}
                  {isOpen ? (
                    <div id={repliesId} data-testid="thread-replies" style={{ display: "grid", gap: 10, marginInlineStart: 6, paddingInlineStart: 14, borderInlineStart: "2px solid color-mix(in srgb, var(--graview-edge) 80%, transparent)", minWidth: 0 }}>
                      {thread.replies.map((reply) => (
                        <MessageRow key={reply.id} context={context} message={reply} reply acts={{ ...base, ...(posts ? { onReply: () => openThread(root, true) } : {}) }} />
                      ))}
                      {posts ? (
                        <Composer
                          context={context}
                          room={room}
                          {...(about ? { about } : {})}
                          replyTo={root}
                          label={`Reply to ${authorWords(thread.root, context.store, me)}`}
                          placeholder="Reply…"
                          focus={replying?.root === root ? replying.asked : 0}
                          onEscape={() => closeThread(root)}

                        />
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {said ? (
        <p role="alert" data-testid="chat-refused" style={{ ...quiet, margin: 0, color: "var(--graview-bad)" }}>
          {said}
        </p>
      ) : null}
    </div>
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
  return (
    <form
      data-testid="message-editing"
      style={{ display: "grid", gap: 6 }}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(text);
      }}
    >
      <textarea
        ref={area}
        aria-label={label}
        value={text}
        maxLength={LONGEST_MESSAGE}
        rows={2}
        style={field}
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
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" style={{ ...primary, minHeight: 36 }} data-testid="message-save">
          Save
        </button>
        <button type="button" style={{ ...button, minHeight: 36 }} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * THE COMPOSER: one field, labeled for whoever cannot see it, Enter to
 * send and Shift+Enter for a new line, and Send for a pointer. A room you
 * may read but not post in says who may, rather than offering a field that
 * would be refused. With `replyTo`, it answers that message, under it.
 */
export function Composer({ context, room, about, label, placeholder, replyTo, focus, onEscape, onSent }: { readonly context: PageContext<AnySchema>; readonly room: ResolvedRoom; readonly about?: string; readonly label: string; readonly placeholder: string; readonly replyTo?: string; readonly focus?: number; readonly onEscape?: () => void; readonly onSent?: () => void }) {
  const principal = context.principal ?? ANYONE;
  const [text, setText] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const hint = `${id}-hint`;
  useEffect(() => {
    if (focus) area.current?.focus({ preventScroll: false });
    // Each ask a number of its own: asked again, the keyboard goes there again.
  }, [focus]);
  if (!mayPostIn(room, principal.roles)) {
    const who = room.post ?? room.read ?? [];
    return (
      <p data-testid="composer-closed" style={{ ...quiet, margin: 0 }}>
        Only {who.join(", ")} may post here.
      </p>
    );
  }
  const send = () => {
    if (text.trim() === "") return;
    try {
      context.store.apply({ name: "post-message", args: { room: room.id, ...(about ? { about } : {}), body: text, ...(replyTo ? { replyTo } : {}) } }, context.principal ? { author: context.principal } : {});
      setText("");
      setSaid(null);
      onSent?.();
    } catch (error) {
      setSaid(refusalWords(error));
    }
  };
  const reply = replyTo !== undefined;
  return (
    <form
      data-testid={reply ? "reply-composer" : "composer"}
      aria-label={label}
      style={{ display: "grid", gap: 4 }}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
        <textarea
          ref={area}
          id={id}
          data-testid="composer-field"
          aria-label={label}
          {...(reply ? {} : { "aria-describedby": hint })}
          value={text}
          maxLength={LONGEST_MESSAGE}
          rows={reply ? 1 : 2}
          placeholder={placeholder}
          style={{ ...field, flex: "1 1 auto", minWidth: 0, ...(reply ? { minHeight: 44 } : {}) }}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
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
        <button type="submit" data-testid="composer-send" style={primary} disabled={text.trim() === ""}>
          Send
        </button>
      </div>
      {reply ? null : (
        <span id={hint} data-testid="composer-hint" style={{ ...quiet }}>
          {room.mentions ? "Enter to send · @ to mention" : "Enter to send"}
        </span>
      )}
      {said ? (
        <p role="alert" data-testid="composer-refused" style={{ ...quiet, margin: 0, color: "var(--graview-bad)" }}>
          {said}
        </p>
      ) : null}
    </form>
  );
}

/** A ROOM'S OWN PAGE, at `/~rooms/<room>`: its title, what it is for, what was said, and the composer. */
export function RoomPage({ context }: { readonly context: PageContext<AnySchema> }) {
  const params = useParams();
  const rooms = roomsHere(context.store);
  const room = rooms.find((one) => one.id === params["room"] && !one.about);
  const principal = context.principal ?? ANYONE;
  const heading = useId();
  useEffect(() => {
    if (room && typeof document !== "undefined") document.title = `${room.title} · ${context.brand?.name ?? "Graview"}`;
  }, [room?.title]);
  if (!room || !mayReadRoom(room, principal.roles)) {
    return (
      <PageMain context={context} data-testid="room-missing">
        <h1 style={h1}>No room here</h1>
        <p style={lede}>{room ? "This room is for some people only, and you are not among them." : "There is no room at this address."}</p>
      </PageMain>
    );
  }
  return (
    <PageMain context={context} data-testid="room-page" data-room={room.id} style={FULL}>
      <header style={{ display: "grid", gap: 6 }}>
        <h1 id={heading} style={h1} data-graview-page-title="">
          {room.title}
        </h1>
        {room.description ? <p style={lede}>{room.description}</p> : null}
      </header>
      <section aria-label={`What was said in ${room.title}`} style={{ display: "grid", gap: 12, minWidth: 0 }}>
        <ChatLog context={context} room={room} label={`Messages in ${room.title}`} empty="No messages yet." tall />
        <Composer context={context} room={room} label={`Message ${room.title}`} placeholder={`Message ${room.title}`} />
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
const frameworkRoom = (id: string): ResolvedRoom => ({ id, title: frameworkRoomTitle(id) ?? roomWords(id), mentions: false });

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
  const rooms = declared.filter((room) => room.about === record.kind && mayReadRoom(room, principal.roles));
  const others = useMemo(() => {
    const known = new Set(declared.map((room) => room.id));
    return [...new Set(allMessages(context.store.graph as never).flatMap((one) => (one.about === record.id && !known.has(one.room) && mayReadAiTurn(one, principal.id) ? [one.room] : [])))].map(frameworkRoom);
  }, [context.store, tick, record.id, principal.id]);
  const node = context.store.graph.getNode(record.id);
  if (!node || rooms.length + others.length === 0) return null;
  const name = labelOf(context.store.schema.tryDefinition(record.kind) as never, node as never);
  return (
    <>
      {rooms.map((room) => (
        <Thread key={room.id} context={context} room={room} record={record.id} name={name} />
      ))}
      {others.map((room) => (
        <Thread key={room.id} context={context} room={room} record={record.id} name={name} readOnly />
      ))}
    </>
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
  gap: 10,
  boxSizing: "border-box",
  width: "100%",
  scrollMarginTop: "calc(var(--graview-one-face-bar, 0px) + 16px)",
};

function Thread({ context, room, record, name, readOnly }: { readonly context: PageContext<AnySchema>; readonly room: ResolvedRoom; readonly record: string; readonly name: string; readonly readOnly?: boolean }) {
  const heading = useId();
  const count = messagesIn(context.store.graph as never, room.id, record).filter((one) => !one.removed && mayReadAiTurn(one, context.principal?.id)).length;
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
    <section ref={held} id={`talk-${room.id}`} aria-labelledby={heading} data-testid="record-thread" data-room={room.id} data-about={record} style={{ ...THREAD_BOX, ...lined }}>
      <h2 id={heading} tabIndex={-1} style={{ ...h2, outline: "none" }}>
        {room.title}
        {count > 0 ? <span style={{ ...quiet, fontWeight: 400 }}> · {count}</span> : null}
      </h2>
      <ChatLog context={context} room={room} about={record} label={`${room.title} on ${name}`} empty={readOnly ? "Nothing here." : "No comments yet."} {...(readOnly ? { readOnly } : {})} />
      {readOnly ? null : <Composer context={context} room={room} about={record} label={`Comment on ${name}`} placeholder="Write a comment…" />}
    </section>
  );
}

/**
 * EVERY CONVERSATION THIS READER MAY SEE, at `/~conversations` (Graview HQ
 * feature:f-conversations-in-the-graph): each room for the whole app and
 * each record's thread with something said in it, newest first, what is
 * new marked — whatever room it is, the app's own or one the framework
 * keeps. A room opens at its page, a record's thread under the record's;
 * a conversation with no page of its own opens here.
 */
export function ConversationsPage({ context }: { readonly context: PageContext<AnySchema> }) {
  const tick = useStoreTick(context.store);
  const principal = context.principal ?? ANYONE;
  const reads = useRoomReads(roomReadsFor(context.viewerState, principal.id));
  const [shown, setShown] = useState<string | null>(null);
  const store = context.store;
  const rooms = roomsHere(store);
  const people = useMemo(() => mentionablesOf(store.graph as never, store.schema), [store, tick]);
  const list = conversationsOf(store.graph as never, { rooms, ...(principal.id !== undefined ? { person: principal.id } : {}), ...(principal.roles ? { roles: principal.roles } : {}), readUpTo: reads, people, titleOf: frameworkRoomTitle });
  useEffect(() => {
    if (typeof document !== "undefined") document.title = `Conversations · ${context.brand?.name ?? "Graview"}`;
  }, []);
  const row: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "2px 12px", alignItems: "baseline", width: "100%", boxSizing: "border-box", padding: "12px 0", minHeight: 44, border: "none", background: "none", color: "var(--graview-ink)", font: "inherit", textAlign: "start", textDecoration: "none", cursor: "pointer" };
  return (
    <PageMain context={context} data-testid="conversations-page" style={FULL}>
      <h1 style={h1} data-graview-page-title="">
        Conversations
      </h1>
      {list.length === 0 ? (
        <p data-testid="conversations-empty" style={lede}>
          No conversations yet.
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {list.map((one) => {
            const record = one.about !== undefined ? store.graph.getNode(one.about) : undefined;
            if (one.about !== undefined && !record) return null;
            const recordName = record ? labelOf(store.schema.tryDefinition(record.kind as string) as never, record as never) : undefined;
            const room = rooms.find((candidate) => candidate.id === one.room);
            const who = one.last.author === principal.id ? "You" : (people.find((person) => person.id === one.last.author)?.name ?? one.last.authorName ?? "Someone");
            const body = (
              <>
                <span style={{ fontWeight: one.unread > 0 ? 700 : 600, overflowWrap: "anywhere" }}>{recordName ?? one.title}</span>
                <time dateTime={one.lastAt} style={{ ...quiet }}>{whenWords(one.lastAt)}</time>
                <span style={{ ...quiet, gridColumn: "1 / -1", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {recordName ? `${one.title} · ` : ""}
                  {who}: {excerpt(one.last.body, 120)}
                </span>
                {one.unread > 0 ? (
                  <span data-testid="conversation-unread" style={{ gridColumn: "1 / -1", fontSize: SMALL, fontWeight: 600, color: "var(--graview-accent)" }}>
                    {one.mentions > 0 ? `${one.unread} new · mentions you` : `${one.unread} new`}
                  </span>
                ) : null}
              </>
            );
            const marks = { "data-testid": "conversation", "data-key": one.key, "data-room": one.room, ...(one.about ? { "data-about": one.about } : {}), ...(one.unread > 0 ? { "data-unread": String(one.unread) } : {}) };
            return (
              <li key={one.key} style={{ borderTop: "1px solid color-mix(in srgb, var(--graview-edge) 55%, transparent)" }}>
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
