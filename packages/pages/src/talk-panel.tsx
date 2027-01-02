import {
  excerpt,
  labelOf,
  layer,
  roomsOfSchema,
  seatKeyOf,
  servedAsker,
  talkOfSchema,
  threadRoomsFor,
  type AnySchema,
  type MessageRecord,
  type Principal,
} from "@graview/core";
import {
  allMessages,
  askerSeenAs,
  talkSeatOf,
  conversationsOf,
  editorRolesOf,
  isVisitorPrincipal,
  talksAsVisitor,
  talkSeenBy,
  frameworkRoomTitle,
  INTENT_LABELS,
  isFrameworkRoom,
  LONGEST_MESSAGE,
  mayPostIn,
  mentionablesOf,
  messageGist,
  REQUEST_STATUS_LABELS,
  roomKey,
  threadRootOf,
  threadTouchpoints,
  threadsTouching,
  type Conversation,
  type Intent,
  type RequestStatus,
  type ResolvedRoom,
  speakerOf,
  READ_BY_LINK,
  readByLink,
} from "@graview/core/rooms";
import { HOST_GUESS_PAUSE_MS, useIntentGuess } from "./intent-guess.js";
import { openQuickAsk, useQuickAskDrawn } from "@graview/primitives/pages";
import { useGraviewIfAny } from "@graview/react/provider";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { useHref } from "react-router";
import {
  Avatar,
  CloseIcon,
  momentWords,
  nameOf,
  SendIcon,
  sends,
  useGrows,
} from "./chat-message.js";
import {
  AttachButton,
  AttachedPictures,
  NO_LISTENING,
  usePictureAttach,
  type PictureAttaching,
} from "./chat-pictures.js";
import {
  ChatLog,
  frameworkRoom,
  glanceWords,
  Look,
  roomsHere,
  SupportConversation,
} from "./chat.js";
import { useSupportHere } from "./support-door.js";
import { saidByReader } from "./asker-of-reader.js";
import { MentionButton, useMentionPicker } from "./mention-picker.js";
import { useStoreTick, type PageContext } from "./page-context.js";
import { SMALL, quiet } from "./page-typography.js";
import { kindOfSlug } from "./registry.js";
import { roomReadsFor, useRoomReads } from "./room-reads.js";
import { useLocation } from "./routing.js";
import { TalkMark, useTalkState, type TalkDock } from "./talk-door.js";
import {
  dockWidthFor,
  setTalkDockWidth,
  setTalkSheetHeight,
  sheetHeightFor,
  TALK_SHEET_BELOW,
} from "./talk-light.js";
// Fetched with the panel, in its chunk: the light it casts on the Map, which stays once it is put away.
export { TalkLight } from "./talk-light.js";

/*
 * TALK, DOCKED BESIDE ANY FACE (Graview HQ feature:f-talk-to-the-app).
 *
 * One panel at the window's right on a desk — the page, the city and its
 * boards lay out in what is left — and a sheet from the foot on a phone. It
 * lists every conversation this seat may read: the rooms, the threads on
 * records, its own questions to the AI, and what it asked of the owners —
 * newest first, what is new marked — narrowed by what was said (the AI,
 * people, requests) and by the record it is about. Choosing one reads it
 * here, in the same conversation look as a room's page, and lights on the
 * Map the records it touched.
 *
 * ONE COMPOSER AT ITS FOOT: the words go where the person put them — a
 * question to the AI, a request or a report to the owners, or talk with
 * people — and typing never moves that. What the words sound like is only
 * offered, in one quiet line, a tap away. A way this seat cannot use is not
 * drawn.
 *
 * A complementary landmark: the keyboard moves in when it opens and back
 * to where it came from when it closes, Escape closes it, and everything
 * in it is reached by the keyboard.
 */

const ANYONE: Principal = { kind: "human" };

/** What the list is narrowed to: everything, the reader's own, the AI's, people's, or requests and reports. */
type Filter = "all" | "mine" | "ai" | "people" | "requests";
const FILTERS: readonly { readonly value: Filter; readonly label: string }[] = [
  { value: "all", label: "All" },
  { value: "mine", label: "Mine" },
  { value: "ai", label: "AI" },
  { value: "people", label: "People" },
  { value: "requests", label: "Requests" },
];

/** Where a message goes: to the app's AI, to its owners, or to people in a room or a thread. */
type Way = "ai" | "owners" | "people";

/** One way, as the switch draws it: its words, where it posts, and — grayed — why not. */
interface WayHere {
  readonly way: Way;
  readonly label: string;
  readonly room?: ResolvedRoom;
  readonly about?: string;
  readonly why?: string;
}

/** Which intents each way carries. */
const WAY_OF: Readonly<Record<Intent, Way>> = {
  answer: "ai",
  act: "ai",
  change: "ai",
  request: "owners",
  report: "owners",
  discussion: "people",
};

/** The intents a conversation's messages carry, and whether the reader said any of it. */
function readConversation(
  messages: readonly MessageRecord[],
  me: string | undefined,
  asker: string | undefined,
): { readonly intents: ReadonlySet<string>; readonly mine: boolean } {
  return {
    intents: new Set(
      messages.flatMap((one) => (one.intent ? [one.intent] : [])),
    ),
    mine:
      asker !== undefined &&
      messages.some(
        (one) => servedAsker(one.asker) === asker || (asker === me && one.author === me),
      ),
  };
}

/** Whether a conversation is kept by the given filter. */
function kept(
  filter: Filter,
  conversation: Conversation,
  read: ReturnType<typeof readConversation>,
  owners: ReadonlySet<string>,
): boolean {
  if (filter === "all") return true;
  if (filter === "mine") return read.mine;
  if (filter === "ai")
    return (
      isFrameworkRoom(conversation.room) ||
      ["answer", "act", "change"].some((one) => read.intents.has(one))
    );
  if (filter === "requests")
    return (
      owners.has(conversation.room) ||
      read.intents.has("request") ||
      read.intents.has("report")
    );
  return !isFrameworkRoom(conversation.room) && !owners.has(conversation.room);
}

/** The window's size, as it changes. */
function useWindowSize(): { readonly width: number; readonly height: number } {
  const read = () =>
    typeof window === "undefined"
      ? { width: 1280, height: 800 }
      : { width: window.innerWidth, height: window.innerHeight };
  const [size, setSize] = useState(read);
  useEffect(() => {
    const heard = () =>
      setSize((was) => {
        const next = read();
        return next.width === was.width && next.height === was.height
          ? was
          : next;
      });
    window.addEventListener("resize", heard);
    return () => window.removeEventListener("resize", heard);
  }, []);
  return size;
}

/** Where the app's bar ends: the docked panel stands below it, so the bar keeps the whole width. */
function useUnderTheBar(): number {
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const bar = document.querySelector('[data-testid="app-bar"]');
      const bottom = bar
        ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom))
        : 0;
      setTop((was) => (was === bottom ? was : bottom));
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    const watch =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    const bar = document.querySelector('[data-testid="app-bar"]');
    if (bar) watch?.observe(bar);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      watch?.disconnect();
    };
  }, []);
  return top;
}

/** The record the page is about, by its address: what "About this" narrows to. */
function useRecordHere(
  context: PageContext<AnySchema>,
  asked: string | null,
): { readonly id: string; readonly name: string } | null {
  const { pathname } = useLocation();
  const store = context.store;
  const segments = pathname.split("/").filter(Boolean);
  const kind =
    segments.length === 2 ? kindOfSlug(store.schema, segments[0]!) : undefined;
  const fromAddress = kind ? decodeURIComponent(segments[1]!) : undefined;
  const id = asked ?? fromAddress;
  const node = id ? store.graph.getNode(id) : undefined;
  if (!node || node.kind === "message") return null;
  return {
    id: node.id,
    name: labelOf(
      store.schema.tryDefinition(node.kind as string) as never,
      node as never,
    ),
  };
}

const visuallyHidden: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

const PANEL_CSS = `
[data-testid="talk-panel"] .gv-talk-filters{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px}
[data-testid="talk-panel"] .gv-talk-chip{box-shadow:none;display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border:1px solid var(--graview-edge);border-radius:999px;background:none;color:var(--graview-ink-muted);font:inherit;font-size:var(--graview-text-small);cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
[data-testid="talk-panel"] .gv-talk-chip[aria-pressed=true]{border-color:transparent;background:color-mix(in srgb,var(--graview-ink) 10%,transparent);color:var(--graview-ink);font-weight:600}
[data-testid="talk-panel"] .gv-talk-ways .gv-talk-chip[aria-pressed=true]{border-color:color-mix(in srgb,var(--graview-accent) 55%,transparent);background:color-mix(in srgb,var(--graview-accent) 14%,transparent)}
[data-testid="talk-panel"] .gv-talk-chip:hover{border-color:var(--graview-edge-bright)}
[data-testid="talk-panel"] .gv-talk-chip:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
[data-testid="talk-panel"] .gv-talk-row{box-shadow:none;display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:0 10px;align-items:center;width:100%;box-sizing:border-box;min-height:56px;padding:8px 16px;border:none;background:none;color:var(--graview-ink);font:inherit;text-align:start;cursor:pointer}
[data-testid="talk-panel"] .gv-talk-row:hover{background:var(--gv-chat-hover)}
[data-testid="talk-panel"] .gv-talk-row:focus-visible{outline:2px solid var(--graview-accent);outline-offset:-2px}
[data-testid="talk-panel"] .gv-talk-row .gv-avatar{width:32px;height:32px;font-size:.75rem}
[data-testid="talk-panel"] .gv-talk-ways{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
[data-testid="talk-panel"] .gv-talk-said{margin:6px 2px 0;font-size:var(--graview-text-small);color:var(--graview-ink-muted)}
[data-testid="talk-panel"] .gv-talk-take{box-shadow:none;display:inline;min-height:0;padding:0;border:none;background:none;color:var(--graview-accent);font:inherit;font-weight:600;cursor:pointer;text-align:start}
[data-testid="talk-panel"] .gv-talk-take:hover{text-decoration:underline}
[data-testid="talk-panel"] .gv-talk-take:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px;border-radius:2px}
[data-testid="talk-panel"] .gv-talk-icon{box-shadow:none;display:inline-grid;place-items:center;min-width:44px;height:44px;border:none;border-radius:8px;background:none;color:var(--graview-ink-muted);cursor:pointer}
[data-testid="talk-panel"] .gv-talk-icon:hover{background:var(--gv-chat-hover);color:var(--graview-ink)}
[data-testid="talk-panel"] .gv-talk-icon:focus-visible{outline:2px solid var(--graview-accent);outline-offset:-2px}
[data-testid="talk-panel"] .gv-talk-back{box-shadow:none;display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:0 8px;margin-inline-start:-8px;border:none;border-radius:6px;background:none;color:var(--graview-accent);font:inherit;font-size:var(--graview-text-small);font-weight:600;cursor:pointer}
[data-testid="talk-panel"] .gv-talk-back:focus-visible{outline:2px solid var(--graview-accent);outline-offset:-2px}
`;

export function TalkPanel({
  context,
  dock,
}: {
  readonly context: PageContext<AnySchema>;
  readonly dock: TalkDock;
}) {
  const state = useTalkState(dock);
  const tick = useStoreTick(context.store);
  const store = context.store;
  const principal = context.principal ?? ANYONE;
  const me = principal.id;
  // Whom this reader's own conversations are kept under: a visitor's one visitor (Graview HQ feature:f-talk-visitor-asker-per-visitor), else the seat.
  const asker = askerSeenAs(talkSeatOf(principal));
  const { width, height: windowHeight } = useWindowSize();
  const sheet = width < TALK_SHEET_BELOW;
  // Held to a box of somebody else's page, the panel stands in that box and asks nothing of the host's document.
  const boxed = context.inBox ?? context.embedded === true;
  const docked = sheet ? 0 : dockWidthFor(width);
  const top = useUnderTheBar();
  const heading = useId();
  const panel = useRef<HTMLElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const chosenHeading = useRef<HTMLHeadingElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [aboutOnly, setAboutOnly] = useState(state.about !== null);
  // Opened about a record (its badge, a thread that named it), the list is narrowed to it; opened from the bar, it is not.
  useEffect(() => setAboutOnly(state.about !== null), [state.asked]);
  const here = useRecordHere(context, state.about);
  const rooms = roomsHere(store);
  const owners = useMemo(
    () =>
      new Set(
        rooms.filter((room) => room.to === "owners").map((room) => room.id),
      ),
    [rooms.map((room) => room.id).join(",")],
  );
  const reads = useRoomReads(roomReadsFor(context.viewerState, me));
  const people = useMemo(
    () =>
      mentionablesOf(store.graph as never, store.schema, {
        people: context.people,
      }),
    [store, tick, context.people],
  );

  /* THE PANEL TAKES ITS ROOM AT THE RIGHT on a desk, and gives it back when it closes. */
  const sheetTall = sheet ? sheetHeightFor(windowHeight) : 0;
  useLayoutEffect(() => {
    setTalkDockWidth(boxed ? 0 : docked);
    setTalkSheetHeight(boxed ? 0 : sheetTall);
  }, [docked, sheetTall, boxed]);
  useEffect(
    () => () => {
      setTalkDockWidth(0);
      setTalkSheetHeight(0);
    },
    [],
  );

  /* THE KEYBOARD MOVES IN, AND BACK: to where it was when Talk opened, or to Talk on the bar — never left on the page's body. */
  const cameFrom = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    if (was && was !== document.body && !panel.current?.contains(was))
      cameFrom.current = was;
    const into = state.chosen ? chosenHeading.current : field.current;
    (into ?? panel.current?.querySelector<HTMLElement>("h2"))?.focus({
      preventScroll: true,
    });
    // Each time Talk is asked open, again too.
  }, [state.asked]);
  useEffect(
    () => () => {
      const back = cameFrom.current;
      // Back where it came from, else Talk on the bar, else the one menu's control — whichever takes it.
      for (const one of [
        back?.isConnected ? back : null,
        document.querySelector<HTMLElement>('[data-testid="talk-open"]'),
        document.querySelector<HTMLElement>('[data-testid="app-menu-open"]'),
      ]) {
        if (!one || typeof one.focus !== "function") continue;
        one.focus({ preventScroll: true });
        if (document.activeElement === one) return;
      }
    },
    [],
  );

  /*
   * CHOOSING MOVES THE KEYBOARD WITH IT: a row pressed is gone, and the
   * conversation's heading has the keyboard; Back puts it on the row it
   * came from. The field keeps it when it was there (a message sent).
   */
  const lastChosen = useRef<string | null>(state.chosen);
  useLayoutEffect(() => {
    const was = lastChosen.current;
    lastChosen.current = state.chosen;
    if (was === state.chosen) return;
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      panel.current?.contains(active) &&
      active.isConnected
    )
      return;
    if (state.chosen) chosenHeading.current?.focus({ preventScroll: true });
    else
      (
        panel.current?.querySelector<HTMLElement>(
          `[data-testid="talk-conversation"][data-key="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(was ?? "") : ""}"]`,
        ) ??
        panel.current?.querySelector<HTMLElement>(
          '[data-testid="talk-filter-all"]',
        )
      )?.focus({ preventScroll: true });
  }, [state.chosen]);

  /* WHAT THE CHOSEN CONVERSATION TOUCHED, lit on the Map and marked on the Page, as it moves — only what this seat may see. */
  useEffect(() => {
    dock.light(
      state.chosen
        ? threadTouchpoints(store as never, state.chosen, principal).all
        : [],
    );
  }, [state.chosen, store, tick, seatKeyOf(principal)]);

  // What the seat is served: a conversation on a record it may not see is never listed, nor its name.
  // And a conversation with the owners only to whoever began it and the owners, on a page handed the whole graph too.
  const seen = useMemo(
    () =>
      talkSeenBy(
        typeof store.seenBy === "function"
          ? store.seenBy(principal).graph
          : store.graph,
        roomsOfSchema(store.schema),
        principal,
        editorRolesOf(store.policy),
      ),
    [store, tick, me, asker, seatKeyOf(principal)],
  );
  const list = useMemo(() => {
    const all = conversationsOf(seen as never, {
      rooms,
      ...(me !== undefined ? { person: me } : {}),
      ...(asker !== me ? { asker } : {}),
      ...(principal.roles ? { roles: principal.roles } : {}),
      readUpTo: reads,
      people,
      titleOf: frameworkRoomTitle,
    });
    const messages = allMessages(seen as never);
    const touching =
      aboutOnly && here
        ? new Set(
            threadsTouching(store as never, here.id, principal).map(
              (one) => one.conversation,
            ),
          )
        : null;
    return all.filter((one) => {
      if (one.about !== undefined && !seen.getNode(one.about)) return false;
      if (touching && !touching.has(one.key) && one.about !== here?.id)
        return false;
      const read = readConversation(
        messages.filter(
          (message) => roomKey(message.room, message.about) === one.key,
        ),
        me,
        asker,
      );
      return kept(filter, one, read, owners);
    });
  }, [
    seen,
    store,
    tick,
    reads,
    filter,
    aboutOnly,
    here?.id,
    me,
    asker,
    owners,
  ]);

  const chosen = state.chosen
    ? conversationAt(state.chosen, rooms, store)
    : null;
  const close = () => dock.close();
  /*
   * THE HOST'S SUPPORT CHAT, FIRST IN THE LIST (Graview HQ feature:f-support-chat):
   * its panel takes the place of this one, the page staying where it is so
   * what it sends says where the person was. The keyboard is put first where
   * this panel would give it back, so the support panel gives it back there.
   */
  const support = useSupportHere();
  const toSupport = () => {
    const back = cameFrom.current?.isConnected
      ? cameFrom.current
      : document.querySelector<HTMLElement>(
          '[data-testid="talk-open"], [data-testid="app-menu-open"]',
        );
    back?.focus({ preventScroll: true });
    close();
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };

  const style: CSSProperties = sheet
    ? {
        position: "fixed",
        insetInline: 0,
        bottom: 0,
        height: sheetTall,
        borderRadius: "16px 16px 0 0",
        borderTop: "1px solid var(--graview-edge)",
        boxShadow: "var(--graview-lift-high, 0 -8px 32px rgb(0 0 0 / .24))",
      }
    : {
        position: "fixed",
        insetInlineEnd: 0,
        top,
        bottom: 0,
        width: docked,
        borderInlineStart: "1px solid var(--graview-edge)",
      };
  return (
    <aside
      ref={panel}
      id="graview-talk-panel"
      aria-labelledby={heading}
      data-testid="talk-panel"
      data-graview-chat=""
      data-graview-offstage=""
      data-docked={sheet ? "sheet" : "side"}
      // A phone's sheet is laid over the page's foot on purpose; the page scrolls clear of it.
      {...(sheet ? { "data-graview-overlay": "" } : {})}
      onKeyDown={onKey}
      style={{
        ...style,
        zIndex: layer("dialog"),
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        background: "var(--graview-ground)",
        color: "var(--graview-ink)",
        fontFamily: "var(--graview-font-body, system-ui)",
        overflow: "hidden",
      }}
    >
      <Look />
      <style>{PANEL_CSS}</style>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 8px 8px 16px",
        }}
      >
        <span
          aria-hidden="true"
          style={{ display: "inline-grid", color: "var(--graview-ink-muted)" }}
        >
          <TalkMark size={18} />
        </span>
        <h2
          id={heading}
          tabIndex={-1}
          style={{
            margin: 0,
            flex: "1 1 auto",
            fontSize: "var(--graview-text-body)",
            fontWeight: 600,
            outline: "none",
          }}
        >
          Talk
        </h2>
        <button
          type="button"
          className="gv-talk-icon"
          data-testid="talk-close"
          aria-label="Close Talk"
          title="Close (Esc)"
          onClick={close}
        >
          <CloseIcon />
        </button>
      </header>
      {chosen ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: "1 1 auto",
            minHeight: 0,
            padding: "0 16px",
          }}
        >
          <div
            style={{
              display: "grid",
              gap: 2,
              paddingBottom: 6,
              borderBottom: "1px solid var(--gv-chat-line)",
            }}
          >
            <button
              type="button"
              className="gv-talk-back"
              data-testid="talk-back"
              onClick={() => dock.choose(null, [])}
            >
              <span aria-hidden="true">‹</span> All conversations
            </button>
            <h3
              ref={chosenHeading}
              tabIndex={-1}
              data-testid="talk-chosen"
              data-key={state.chosen ?? ""}
              style={{
                margin: 0,
                fontSize: "var(--graview-text-body)",
                outline: "none",
                overflowWrap: "anywhere",
              }}
            >
              {chosen.title}
            </h3>
            {state.lit.length > 0 ? (
              <p
                data-testid="talk-touched"
                style={{ ...quiet, margin: 0, fontSize: SMALL }}
              >
                {touchedWords(state.lit, store)}
              </p>
            ) : null}
          </div>
          <ChatLog
            key={state.chosen}
            context={context}
            room={chosen.room}
            {...(chosen.about !== undefined ? { about: chosen.about } : {})}
            label={`Messages in ${chosen.title}`}
            empty="Nothing said here yet."
            fill
            {...(chosen.readOnly ? { readOnly: true } : {})}
          />
        </div>
      ) : (
        <>
          <div className="gv-talk-filters" role="group" aria-label="Show">
            {FILTERS.map((one) => (
              <button
                key={one.value}
                type="button"
                className="gv-talk-chip"
                data-testid={`talk-filter-${one.value}`}
                aria-pressed={filter === one.value}
                onClick={() => setFilter(one.value)}
              >
                {one.label}
              </button>
            ))}
            {here ? (
              <button
                type="button"
                className="gv-talk-chip"
                data-testid="talk-filter-about"
                aria-pressed={aboutOnly}
                title={`Only what touched ${here.name}`}
                onClick={() => setAboutOnly((was) => !was)}
              >
                About {here.name}
              </button>
            ) : null}
          </div>
          <div
            style={{
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
              overscrollBehavior: "contain",
              borderTop: "1px solid var(--gv-chat-line)",
            }}
            tabIndex={-1}
          >
            {support && !aboutOnly ? (
              <SupportConversation
                here={support}
                className="gv-talk-row"
                onOpen={toSupport}
              />
            ) : null}
            {list.length === 0 ? (
              <p
                data-testid="talk-empty"
                style={{ ...quiet, margin: 0, padding: "16px" }}
              >
                {aboutOnly && here
                  ? `Nothing has been said about ${here.name} yet.`
                  : filter === "all"
                    ? "Nothing said yet. Say something below."
                    : "Nothing here yet."}
              </p>
            ) : (
              <ul
                aria-label="Conversations, newest first"
                style={{ listStyle: "none", margin: 0, padding: "4px 0" }}
              >
                {list.map((one) => (
                  <li key={one.key}>
                    <ConversationRow
                      context={context}
                      conversation={one}
                      people={people}
                      onChoose={() =>
                        dock.choose(
                          one.key,
                          threadTouchpoints(store as never, one.key, principal)
                            .all,
                        )
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
      <TalkComposer
        context={context}
        dock={dock}
        rooms={rooms}
        chosen={chosen}
        here={here}
        field={field}
      />
    </aside>
  );
}

/** A conversation as the panel reads it: its room, the record it is on, its title, and whether this panel only reads it. */
interface ChosenConversation {
  readonly room: ResolvedRoom;
  readonly about?: string;
  readonly title: string;
  readonly readOnly: boolean;
}

function conversationAt(
  key: string,
  rooms: readonly ResolvedRoom[],
  store: PageContext<AnySchema>["store"],
): ChosenConversation | null {
  const at = key.indexOf("@");
  const roomId = at >= 0 ? key.slice(0, at) : key;
  const about = at >= 0 ? key.slice(at + 1) : undefined;
  const declared = rooms.find((room) => room.id === roomId);
  const room = declared ?? frameworkRoom(roomId);
  const node = about !== undefined ? store.graph.getNode(about) : undefined;
  if (about !== undefined && !node) return null;
  const name = node
    ? labelOf(
        store.schema.tryDefinition(node.kind as string) as never,
        node as never,
      )
    : undefined;
  return {
    room,
    ...(about !== undefined ? { about } : {}),
    title: name ? `${room.title} on ${name}` : room.title,
    readOnly: !declared,
  };
}

/** The message the latest thread in a room began with, as the seat reads it: what an answer there replies to. */
function lastThreadOf(
  store: PageContext<AnySchema>["store"],
  principal: Principal,
  room: string,
): string | undefined {
  const graph = talkSeenBy(
    typeof store.seenBy === "function"
      ? store.seenBy(principal).graph
      : store.graph,
    roomsOfSchema(store.schema),
    principal,
    editorRolesOf(store.policy),
  );
  const messages = allMessages(graph as never).filter(
    (one) => one.room === room && !one.removed,
  );
  const last = messages.at(-1);
  if (!last) return undefined;
  return threadRootOf(
    last,
    new Map(messages.map((one) => [one.id, one] as const)),
  );
}

/** The records a conversation touched, in words: "Touches Book the van and 2 more", as lit on the Map. */
function touchedWords(
  lit: readonly string[],
  store: PageContext<AnySchema>["store"],
): string {
  const names = lit.flatMap((id) => {
    const node = store.graph.getNode(id);
    return node
      ? [
          labelOf(
            store.schema.tryDefinition(node.kind as string) as never,
            node as never,
          ),
        ]
      : [];
  });
  if (names.length === 0) return "";
  const shown = names.slice(0, 2).join(", ");
  return names.length > 2
    ? `Touches ${shown} and ${names.length - 2} more · lit on the Map`
    : `Touches ${shown} · lit on the Map`;
}

/** Where the request a conversation with the owners last spoke of stands (`graview:set-request-status`, `SET_REQUEST_STATUS`), on the message its thread began with; none elsewhere. */
function requestStatusOf(
  store: PageContext<AnySchema>["store"],
  one: Conversation,
): RequestStatus | undefined {
  if (roomsOfSchema(store.schema)?.[one.room]?.to !== "owners")
    return undefined;
  // What the host held back is nobody's to read: a thread whose first message was hidden begins where its readers see it begin.
  const messages = allMessages(store.graph as never).filter(
    (message) => message.room === one.room && message.hidden !== true,
  );
  const byId = new Map(
    messages.map((message) => [message.id, message] as const),
  );
  return byId.get(threadRootOf(one.last, byId))?.status;
}

function ConversationRow({
  context,
  conversation: one,
  people,
  onChoose,
}: {
  readonly context: PageContext<AnySchema>;
  readonly conversation: Conversation;
  readonly people: ReturnType<typeof mentionablesOf>;
  readonly onChoose: () => void;
}) {
  const store = context.store;
  const record =
    one.about !== undefined ? store.graph.getNode(one.about) : undefined;
  const recordName = record
    ? labelOf(
        store.schema.tryDefinition(record.kind as string) as never,
        record as never,
      )
    : undefined;
  const mine = saidByReader(one.last, context.principal);
  const who = mine
    ? "You"
    : speakerOf(
        one.last,
        people.find((person) => person.id === one.last.author)?.name,
      );
  const intent = one.last.intent;
  const status = requestStatusOf(store, one);
  return (
    <button
      type="button"
      className="gv-talk-row"
      data-testid="talk-conversation"
      data-key={one.key}
      data-room={one.room}
      {...(one.about ? { "data-about": one.about } : {})}
      {...(one.unread > 0 ? { "data-unread": String(one.unread) } : {})}
      {...(status ? { "data-status": status } : {})}
      onClick={onChoose}
    >
      <Avatar
        context={context}
        person={one.last.author}
        name={mine ? nameOf(one.last, store) : who}
        {...(mine ? { mine } : {})}
      />
      <span style={{ display: "grid", minWidth: 0 }}>
        <span
          style={{
            fontWeight: one.unread > 0 ? 700 : 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {recordName ?? one.title}
        </span>
        <span
          style={{
            ...quiet,
            fontSize: SMALL,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            ...(one.unread > 0 ? { color: "var(--graview-ink)" } : {}),
          }}
        >
          {recordName ? `${one.title} · ` : ""}
          {status
            ? `${REQUEST_STATUS_LABELS[status]} · `
            : intent && intent !== "discussion"
              ? `${INTENT_LABELS[intent]} · `
              : ""}
          {who}: {excerpt(messageGist(one.last), 100)}
        </span>
      </span>
      <span
        style={{
          display: "grid",
          justifyItems: "end",
          gap: 2,
          alignSelf: "start",
          paddingTop: 2,
        }}
      >
        <time
          dateTime={one.lastAt}
          title={momentWords(one.lastAt)}
          style={{
            ...quiet,
            fontSize: SMALL,
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
            ...(one.unread > 0
              ? { color: "var(--graview-accent)", fontWeight: 600 }
              : {}),
          }}
        >
          {glanceWords(one.lastAt)}
        </time>
        {one.unread > 0 ? (
          <span
            data-testid="talk-unread"
            style={{
              fontSize: SMALL,
              fontWeight: 600,
              color: "var(--graview-accent)",
              whiteSpace: "nowrap",
            }}
          >
            {one.mentions > 0 ? `${one.unread} new · you` : `${one.unread} new`}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/** Where a person last sent words by, in this app, for the visit: only where the browser keeps nothing. */
const WAYS_KEPT = new Map<string, Way>();

const isWay = (said: unknown): said is Way =>
  said === "ai" || said === "owners" || said === "people";

/** The way this person last sent by in this app: kept in this browser where it may keep it, else for the visit. */
function keptWay(key: string): Way | null {
  try {
    const browser = globalThis.localStorage;
    if (browser) {
      const kept = browser.getItem(key);
      if (isWay(kept)) return kept;
    }
  } catch {
    // The browser keeps nothing here: the visit's memory says.
  }
  return WAYS_KEPT.get(key) ?? null;
}

function keepWay(key: string, way: Way): void {
  try {
    const browser = globalThis.localStorage;
    if (browser) return browser.setItem(key, way);
  } catch {
    // Kept for the visit only.
  }
  WAYS_KEPT.set(key, way);
}

/** How a guess that differs from the pressed way is offered: what the words sound like, and the way it would send them. */
const SOUNDS_LIKE: Readonly<Record<Intent, string>> = {
  answer: "a question",
  act: "something to do",
  change: "a change to the app",
  request: "a request",
  report: "a problem report",
  discussion: "talk with people",
};

/** One quiet offer: "Sounds like a request. Send it to the owners instead?" */
function offerWords(
  intent: Intent,
  to: WayHere,
): { readonly sounds: string; readonly take: string } {
  const take =
    to.way === "ai"
      ? "Ask the AI instead?"
      : to.way === "owners"
        ? "Send it to the owners instead?"
        : `${to.label} instead?`;
  return { sounds: `Sounds like ${SOUNDS_LIKE[intent]}.`, take };
}

/** Words a person names somebody with: the one sign a guess of talk is sure enough to offer. */
const NAMES_SOMEBODY = /(^|\s)@[\p{L}\p{N}]/u;

/**
 * THE ONE COMPOSER (Graview HQ feature:f-talk-composer-way-stays): a
 * field, and the ways this seat may send by — the one pressed is chosen,
 * never guessed: the open conversation's own, else the way this person
 * last sent by in this app, else the first this seat may use (people for a
 * member, the owners for a visitor). Typing never moves it. What the words
 * sound like — the app's guess, or the host's (`intentGuesser`) — only
 * suggests: where it differs, once the words stand still, one quiet line
 * offers it and one tap takes it. A way this seat cannot use is not drawn.
 * What happened is said once it is sent.
 */
function TalkComposer({
  context,
  dock,
  rooms,
  chosen,
  here,
  field,
}: {
  readonly context: PageContext<AnySchema>;
  readonly dock: TalkDock;
  readonly rooms: readonly ResolvedRoom[];
  readonly chosen: ChosenConversation | null;
  readonly here: { readonly id: string; readonly name: string } | null;
  readonly field: { current: HTMLTextAreaElement | null };
}) {
  const store = context.store;
  const principal = context.principal ?? ANYONE;
  const graview = useGraviewIfAny();
  const desk = graview?.aiDesk;
  const asks = useQuickAskDrawn(desk);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Way | null>(null);
  // Another conversation chosen: a way tapped for the last one is not carried over.
  useEffect(() => setPicked(null), [chosen?.room.id, chosen?.about]);
  const [said, setSaid] = useState<{
    readonly words: string;
    readonly bad?: boolean;
  } | null>(null);
  const hint = useId();
  useGrows(field, text);
  // Pictures pasted, dropped or picked (Graview HQ feature:f-chat-pictures), for the ways that post a message: never asking the AI.
  const attachingAny = usePictureAttach(context);
  // A person on a link who is not a member is held to the visitors' limits only where the host supplied talk, as the store holds them.
  const visitor =
    isVisitorPrincipal(principal) ||
    (talksAsVisitor(principal) && talkOfSchema(store.schema) !== undefined);
  const editors = editorRolesOf(store.policy);
  const edits =
    editors === "*" ||
    (principal.roles ?? []).some((role) => editors.includes(role));
  const acts = useMemo(
    () =>
      store
        .permittedMutations(principal)
        .map((act) => ({ name: act.name, title: act.title })),
    [store, principal],
  );

  /* WHERE THE WAY THIS PERSON LAST SENT BY IS KEPT: this app (its address and its name) and this person. */
  const base = useHref("/").replace(/\/$/, "");
  const wayKey = `graview:talk-way:${base || "/"}|${context.app?.name ?? context.brand?.name ?? (store.schema.kinds as readonly string[]).join(",")}:${askerSeenAs(talkSeatOf(principal)) ?? principal.id ?? ""}${principal.boundBy || principal.onBehalfOf?.boundBy ? `|${seatKeyOf(principal)}` : ""}`;
  const [lastSent, setLastSent] = useState<Way | null>(() => keptWay(wayKey));
  useEffect(() => setLastSent(keptWay(wayKey)), [wayKey]);

  /* THE WAYS HERE, each with where it posts — or why this seat cannot use it, and then it is not drawn. */
  const ways = useMemo<readonly WayHere[]>(() => {
    // In a conversation with the owners, the words go on in it; else to the app's room for them.
    const owner =
      chosen &&
      chosen.room.to === "owners" &&
      mayPostIn(chosen.room, principal.roles)
        ? chosen.room
        : rooms.find(
            (room) => room.to === "owners" && mayPostIn(room, principal.roles),
          );
    const threadRoom = here
      ? rooms.find(
          (room) =>
            threadRoomsFor(
              Object.fromEntries(rooms.map((one) => [one.id, one])),
              store.graph.getNode(here.id)?.kind as string | undefined,
            ).includes(room.id) && mayPostIn(room, principal.roles),
        )
      : undefined;
    const whole = rooms.find(
      (room) =>
        !room.about &&
        room.to === undefined &&
        mayPostIn(room, principal.roles),
    );
    const inChosen =
      chosen &&
      !chosen.readOnly &&
      chosen.room.to === undefined &&
      mayPostIn(chosen.room, principal.roles)
        ? chosen
        : null;
    const people: WayHere = visitor
      ? {
          way: "people",
          label: "Talk with people",
          why: "visitors may only send the owners a request or a report",
        }
      : inChosen
        ? {
            way: "people",
            label: "Say it here",
            room: inChosen.room,
            ...(inChosen.about !== undefined ? { about: inChosen.about } : {}),
          }
        : threadRoom && here
          ? {
              way: "people",
              label: `Comment on ${here.name}`,
              room: threadRoom,
              about: here.id,
            }
          : whole
            ? { way: "people", label: `Say it in ${whole.title}`, room: whole }
            : {
                way: "people",
                label: "Talk with people",
                why: "there is no room here you may post in",
              };
    const ai: WayHere =
      asks && desk
        ? { way: "ai", label: "Ask the AI" }
        : { way: "ai", label: "Ask the AI", why: "this app has no AI" };
    const toOwners: WayHere = owner
      ? { way: "owners", label: "Tell the owners", room: owner }
      : {
          way: "owners",
          label: "Tell the owners",
          why: rooms.some((room) => room.to === "owners")
            ? "only some people may write to the owners"
            : "this app has no way to reach its owners",
        };
    return [ai, toOwners, people];
  }, [rooms, principal, here?.id, chosen, visitor, asks, desk, store]);
  const usable = ways.filter((one) => one.why === undefined);
  const mayUse = (way: Way | null): way is Way =>
    way !== null && usable.some((one) => one.way === way);

  /* THE WAY PRESSED: chosen, never guessed — tapped, else the conversation's own, else the last sent by, else the first this seat may use. */
  const ownWay: Way | null = chosen
    ? chosen.room.to === "owners"
      ? "owners"
      : chosen.readOnly
        ? "ai"
        : "people"
    : null;
  const first =
    (visitor
      ? (["owners", "ai", "people"] as const)
      : (["people", "owners", "ai"] as const)
    ).find((one) => mayUse(one)) ?? null;
  const way: Way | null =
    [picked, ownWay, chosen ? null : lastSent, first].find(mayUse) ?? null;
  const target = way ? ways.find((one) => one.way === way)! : null;
  // Where it goes is read by people who came by the app's link (Graview HQ feature:f-chat-rooms): said before it is sent, as a room's composer says it.
  const readers = target !== null && target.why === undefined && target.room !== undefined && readByLink(store.policy, target.room, context.linkSeat);
  const readersId = `${hint}-readers`;

  /* THE GUESS: what the words sound like — the host's, where it lends a guesser and has answered, else the app's own — only ever a suggestion. */
  const guessContext = useMemo(() => ({ acts }), [acts]);
  const intent: Intent = useIntentGuess(
    text,
    guessContext,
    context.intentGuesser,
  );
  // Offered once the words stand still a moment, so the line does not follow them letter by letter.
  const [still, setStill] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setStill(text), HOST_GUESS_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const guessedWay: Way =
    intent === "change" && !edits ? "owners" : WAY_OF[intent];
  // Sure enough to offer: anything but talk, which is offered only where the words name somebody; and in a conversation, talk is where it is.
  const sure =
    intent !== "discussion" || (!chosen && NAMES_SOMEBODY.test(text));
  const offered =
    text.trim() !== "" &&
    still === text &&
    sure &&
    guessedWay !== way &&
    mayUse(guessedWay)
      ? ways.find((one) => one.way === guessedWay)!
      : null;
  const offer = offered ? offerWords(intent, offered) : null;
  // The offer taken away under the keyboard (a late guess that agrees): the keyboard goes back to the field, never the page's body.
  const onOffer = useRef(false);
  useLayoutEffect(() => {
    if (offered || !onOffer.current) return;
    onOffer.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected)
      field.current?.focus({ preventScroll: true });
  }, [offered, field]);
  const sentIntent = (to: Way): Intent =>
    to === "owners"
      ? intent === "report"
        ? "report"
        : "request"
      : to === "people"
        ? "discussion"
        : intent === "act" || intent === "change"
          ? intent
          : "answer";

  // Narrowed to where it goes: asking the AI, or nowhere, takes no picture, and a paste or a drop there is left to the field.
  const takes =
    attachingAny.on &&
    target !== null &&
    target.way !== "ai" &&
    target.why === undefined;
  const attaching: PictureAttaching = takes
    ? attachingAny
    : { ...attachingAny, on: false, listen: NO_LISTENING };
  const pictures = attaching.on ? attaching.pictures : [];
  const ready =
    (text.trim() !== "" || pictures.length > 0) &&
    attaching.busy === null &&
    target !== null &&
    target.why === undefined;
  // The @ picker, as a room's composer has it (Graview HQ feature:f-at-offers-an-apps-members); asking the AI, it says that tells nobody.
  const picking = useMentionPicker({
    context,
    field,
    text,
    setText,
    on:
      target !== null && (target.way === "ai" || target.room?.mentions === true),
    ...(target?.way === "ai"
      ? { note: "You are asking the AI, so nobody you name is told." }
      : target?.room
        ? {
            room: target.room,
            ...(target.about !== undefined ? { about: target.about } : {}),
          }
        : {}),
  });
  const send = () => {
    const body = text.trim();
    if (
      !ready ||
      !target ||
      target.why ||
      (body === "" && (target.way === "ai" || pictures.length === 0))
    )
      return;
    try {
      if (target.way === "ai") {
        openQuickAsk(desk!, {
          asked: body,
          ...(here ? { pointed: { on: here.id, about: [here.id] } } : {}),
          returnTo: field.current,
        });
        setSaid({
          words:
            "Asked the AI. Its answer opens beside the page, and is kept here under Questions to the AI.",
        });
      } else {
        const room = target.room!;
        const intentSent = sentIntent(target.way);
        /*
         * WORDS SAID IN A CONVERSATION WITH THE OWNERS ANSWER IT: a reply to
         * the request it holds last, so whoever asked sees the answer — a
         * message of its own there would begin another, seen by its sayer.
         */
        const replyTo =
          chosen && chosen.room.id === room.id && room.to === "owners"
            ? lastThreadOf(store, principal, room.id)
            : undefined;
        store.apply(
          {
            name: "post-message",
            args: {
              room: room.id,
              ...(target.about !== undefined ? { about: target.about } : {}),
              body,
              ...(pictures.length > 0 ? { pictures } : {}),
              intent: intentSent,
              ...(replyTo ? { replyTo } : {}),
            },
          },
          context.principal ? { author: context.principal } : {},
        );
        const key = roomKey(room.id, target.about);
        dock.choose(key, threadTouchpoints(store as never, key, principal).all);
        setSaid({
          words: replyTo
            ? `Answered in ${room.title}.`
            : target.way === "owners"
              ? `Sent to the owners as ${intentSent === "report" ? "a problem report" : "a request"}. You will hear back here.`
              : `Said in ${room.title}${target.about !== undefined && here && target.about === here.id ? ` on ${here.name}` : ""}.`,
        });
      }
      /*
       * The way sent by — a new message or a reply in a conversation (HQ
       * f-talk-reply-remembers-the-way) — is the one the composer opens on
       * next time a new message is begun, in this app. A conversation open
       * still presses its own.
       */
      keepWay(wayKey, target.way);
      setLastSent(target.way);
      setText("");
      // Whatever was sent, nothing waits above the field after it.
      attachingAny.clear();
      setPicked(null);
    } catch (error) {
      setSaid({
        words: `That was not sent: ${error instanceof Error ? error.message : String(error)}`,
        bad: true,
      });
    }
  };

  return (
    <form
      data-testid="talk-composer"
      aria-label="Say something"
      style={{
        position: "relative",
        display: "grid",
        padding: "10px 16px max(12px, env(safe-area-inset-bottom, 0px))",
        borderTop: "1px solid var(--gv-chat-line)",
        background: "var(--graview-ground)",
      }}
      {...attaching.listen}
      {...(attaching.over ? { "data-dropping": "" } : {})}
      onSubmit={(event) => {
        event.preventDefault();
        send();
        field.current?.focus({ preventScroll: true });
      }}
    >
      {/* Above where the words go, which stays in sight and in reach while somebody is named. */}
      <div style={{ position: "absolute", insetInline: 16, top: 6 }}>
        {picking.picker}
      </div>
      {usable.length > 0 ? (
        <div
          className="gv-talk-ways"
          role="group"
          aria-label="Where it goes"
          data-testid="talk-ways"
          data-way={way ?? ""}
        >
          {usable.map((one) => (
            <button
              key={one.way}
              type="button"
              className="gv-talk-chip"
              data-testid={`talk-way-${one.way}`}
              aria-pressed={way === one.way}
              onClick={() => {
                setPicked(one.way);
                field.current?.focus({ preventScroll: true });
              }}
            >
              {one.label}
            </button>
          ))}
        </div>
      ) : null}
      <AttachedPictures attaching={attaching} field={field} />
      {/* Above the box, as a room's composer says it. */}
      {readers ? (
        <p id={readersId} data-testid="composer-readers" className="gv-readers" style={{ margin: "0 2px 4px" }}>
          {READ_BY_LINK}
        </p>
      ) : null}
      <div className="gv-box">
        <AttachButton attaching={attaching} />
        <MentionButton picking={picking} />
        <textarea
          ref={field}
          className="gv-field"
          data-testid="talk-field"
          aria-label={
            target ? `Say something — ${target.label}` : "Say something"
          }
          aria-describedby={readers ? `${readersId} ${hint}` : hint}
          {...picking.fieldProps}
          value={text}
          maxLength={LONGEST_MESSAGE}
          rows={1}
          enterKeyHint="send"
          placeholder={
            !target
              ? "Nowhere here takes words from you"
              : chosen
                ? "Say something here…"
                : "Ask, tell, or say anything…"
          }
          onChange={(event) => {
            setText(event.target.value);
            if (said) setSaid(null);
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
            }
          }}
        />
        <button
          type="submit"
          className="gv-send"
          data-testid="talk-send"
          aria-label={target ? `Send — ${target.label}` : "Send"}
          title="Send"
          disabled={!ready || (text.trim() === "" && target?.way === "ai")}
        >
          <SendIcon />
        </button>
      </div>
      <p
        id={hint}
        className="gv-talk-said"
        aria-live="polite"
        style={offer ? undefined : { margin: 0 }}
      >
        {offer && offered ? (
          <span
            data-testid="talk-suggest"
            data-way={offered.way}
            data-guess={intent}
          >
            {offer.sounds}{" "}
            <button
              type="button"
              className="gv-talk-take"
              data-testid="talk-suggest-take"
              onFocus={() => (onOffer.current = true)}
              // Left for somewhere else, not taken away: a node removed under the keyboard blurs to nothing.
              onBlur={(event) => {
                if (event.relatedTarget) onOffer.current = false;
              }}
              onClick={() => {
                setPicked(offered.way);
                field.current?.focus({ preventScroll: true });
              }}
            >
              {offer.take}
            </button>
          </span>
        ) : null}
      </p>
      {said ? (
        <p
          role={said.bad ? "alert" : "status"}
          data-testid="talk-said"
          className="gv-talk-said"
          style={
            said.bad
              ? { color: "var(--graview-bad)" }
              : { color: "var(--graview-ink)" }
          }
        >
          {said.words}
        </p>
      ) : null}
      <span style={visuallyHidden}>
        Enter sends. Shift and Enter starts a new line. Escape closes Talk.
      </span>
    </form>
  );
}

export default TalkPanel;
