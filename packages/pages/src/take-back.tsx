import { isRoomAct, layer, type AnySchema, type Store } from "@graview/core";
import { FOOT_MOVED, freshChangeOf, lastChangeOf, placeAtTheFoot, takeBackLast, takeBackWords, WAY_BACK_MS } from "@graview/primitives/pages";
import { inTopLayer } from "@graview/react/provider";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { PageContext } from "./page-context.js";
import { useStoreTick } from "./page-context.js";
import { classes, sizedBy } from "./control-size.js";
import type { UndoLook } from "./face-controls.js";

/*
 * THE WAY BACK ITSELF, fetched once there is something it could offer: an
 * act since the face was drawn, or — placed in a shell's own row — any
 * change at all (`PageUndo`, face-controls.tsx). A face nobody changes
 * carries none of it.
 */

/** Where the keyboard goes when the control it pressed is gone: the page's heading, where the change shows. */
function landOnThePage(face: Element | null) {
  const active = document.activeElement;
  if (active !== null && active !== document.body && active !== document.documentElement && active.isConnected) return;
  const root = face ?? document;
  const main = root.querySelector("main") ?? root.querySelector("[data-graview-page]") ?? null;
  const target = root.querySelector<HTMLElement>("[data-graview-page-title]") ?? main?.querySelector<HTMLElement>("h1, h2") ?? main;
  if (!(target instanceof HTMLElement)) return;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

/**
 * A MESSAGE SENT IS NO CHANGE TO OFFER BACK (Graview HQ
 * feature:f-room-page-looks-like-chat): in a conversation every Enter would
 * float "Take back" over the field. What was said is taken back where it
 * stands, from its own menu; ⌘Z still takes it back. A post is told by the
 * act, never its name (feature:f-message-acts-judged-by-the-act): an app's
 * own `message` kind's post-message is offered back like any other act.
 */
export function onlySaid<S extends AnySchema>(store: Store<S>, batch: string): boolean {
  const ops = store.batches().find((one) => one.id === batch)?.ops ?? [];
  return ops.length > 0 && ops.every((op) => {
    const act = op.mutation?.name === "post-message" ? store.declaredAct(op.mutation.name) : undefined;
    return act !== undefined && isRoomAct(act);
  });
}

/** An offer that came with an act: the batch it takes back, the page it came on, and when. */
interface Offer {
  readonly batch: string;
  readonly at: string;
  readonly when: number;
}

/** A move this soon after an act is the act's own (a record made, and opened): its offer goes with it. */
const THE_ACTS_OWN_MOVE_MS = 1500;

function useTakeBack<S extends AnySchema>(context: PageContext<S>, at: string, since: number) {
  const { store, principal } = context;
  const tick = useStoreTick(store);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const change = useMemo(() => lastChangeOf(store, principal), [store, principal, tick]);
  /*
   * THE OFFER LEAVES (FR-152). It stood for the rest of the session, so
   * every page carried a stale "Take back". It comes with an act made here,
   * and goes with the next, with a move to another page, with its ×, or
   * after `WAY_BACK_MS` — ⌘Z, and the scene's Activity, still take it back.
   */
  // What the log held when the face was drawn: what was done before is no act to offer back.
  const seen = useRef(since);
  const [offer, setOffer] = useState<Offer | undefined>();
  const [said, setSaid] = useState("");
  useEffect(() => {
    const now = freshChangeOf(store, principal, seen.current);
    seen.current = store.batches().length;
    if (!now || onlySaid(store, now.batch)) return;
    setOffer({ batch: now.batch, at, when: Date.now() });
    // A new offer is said as it comes: what was taken back before is not said over it.
    setSaid("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, principal, tick]);
  useEffect(() => {
    setOffer((one) => (!one || one.at === at ? one : Date.now() - one.when < THE_ACTS_OWN_MOVE_MS ? { ...one, at } : undefined));
  }, [at]);
  const [refused, setRefused] = useState<string | null>(null);
  const close = useCallback(() => {
    setOffer(undefined);
    setRefused(null);
  }, []);
  const takeBack = useCallback(() => {
    setRefused(null);
    try {
      const taken = takeBackLast(store, principal);
      if (taken) setSaid(`Took back “${taken.intent}”`);
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
    }
  }, [store, principal]);
  const offered = change && offer?.batch === change.batch && offer.at === at ? change : undefined;
  return { change, offered, close, takeBack, refused, said };
}

/** The way back: docked, a notice over the face; placed, a control in a shell's row. `since` is how many batches the log held when the face was drawn. */
export function TakeBack<S extends AnySchema>({
  context,
  docked,
  at,
  since,
  compact = false,
  className,
  size,
}: { readonly context: PageContext<S>; readonly docked: boolean; readonly at: string; readonly since: number } & UndoLook) {
  const { change: last, offered, close, takeBack, refused, said } = useTakeBack(context, at, since);
  // Docked, it is a notice: only the offer an act brought. Placed in a shell's row, it is a control: whatever can be taken back.
  const change = docked ? offered : last;
  const dock = useRef<HTMLDivElement | null>(null);
  const shown = docked && (change !== undefined || refused !== null);
  useFloatingDock(dock, shown);
  /* Its time come while a pointer or the keyboard is on it, it stands its whole time again: it never goes from under either. */
  useEffect(() => {
    if (!shown) return;
    let going: ReturnType<typeof setTimeout>;
    const wait = () => (going = setTimeout(() => (dock.current?.matches(":hover, :focus-within") ? wait() : close()), WAY_BACK_MS));
    wait();
    return () => clearTimeout(going);
  }, [shown, change?.batch, refused, close]);
  // What can be taken back, said politely as it comes (FR-133); what was taken back, once it is.
  const heard = said || (docked && change ? takeBackWords(change) : "");
  const corner: React.CSSProperties = docked
    ? {
        /*
         * A NOTICE, OVER THE FACE (FR-133): in the top layer, at the foot of
         * the picture it is about, and in no row of the page — sticky, it
         * opened a band of its own under an embed's strip and pushed the
         * page down. Placed by `placeAtTheFoot`: the middle on a phone, the
         * left on a desk, above the Ask.
         */
        position: "fixed",
        inset: "auto",
        margin: 0,
        padding: 0,
        border: "none",
        background: "none",
        overflow: "visible",
        zIndex: layer("toast"),
        width: "max-content",
        // Under the popover's `fit-content`, WebKit stands a grid as tall as the screen.
        height: "auto",
        bottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
        left: 16,
        justifyItems: "start",
        color: "var(--graview-ink)",
        ...(shown ? {} : { display: "none" }),
      }
    : {};
  const control = change ? (
    <button
      type="button"
      data-testid="page-undo"
      title={`${takeBackWords(change)} — ⌘Z or Ctrl+Z`}
      aria-keyshortcuts="Meta+Z Control+Z"
      onClick={(event) => {
        const face = event.currentTarget.closest("[data-graview-face]");
        takeBack();
        // After the face has drawn the change gone: if this control went with it, the keyboard lands on the page.
        requestAnimationFrame(() => landOnThePage(face));
      }}
      {...(docked
        ? { style: DOCKED }
        : {
            className: classes("graview-undo", className),
            ...sizedBy(size),
            // Compact, the words are "Undo": what it takes back is its name, as it is its title.
            ...(compact ? { "data-compact": "", "aria-label": takeBackWords(change) } : {}),
          })}
    >
      <span aria-hidden="true">↶</span>
      {docked ? <span style={WRAPPED}>{takeBackWords(change)}</span> : <span className="graview-undo-words">{compact ? "Undo" : takeBackWords(change)}</span>}
    </button>
  ) : null;
  return (
    <>
      {/* What can be taken back, and what was: said once to a screen reader, from outside the dock, which goes when there is nothing to take back. */}
      <span role="status" aria-live="polite" style={visuallyHidden}>
        {heard}
      </span>
      <div
        ref={dock}
        {...(docked ? { popover: "manual", "data-graview-foot": "", "data-graview-offstage": "" } : {})}
        data-testid={docked ? "face-undo-dock" : "page-undo-place"}
        {...(docked ? { style: { ...THE_PLACE, ...corner } } : { className: "graview-undo-place" })}
      >
        {docked ? null : <style>{UNDO_CSS}</style>}
        {docked && change ? (
          /* The notice's own panel: the way back, and the × that closes it (FR-152). */
          <div data-testid="page-undo-notice" style={PANEL}>
            {control}
            <button
              type="button"
              data-testid="page-undo-dismiss"
              aria-label={`Dismiss: ${takeBackWords(change)}`}
              title="Dismiss"
              onClick={(event) => {
                const face = event.currentTarget.closest("[data-graview-face]");
                close();
                requestAnimationFrame(() => landOnThePage(face));
              }}
              style={DISMISS}
            >
              ×
            </button>
          </div>
        ) : (
          control
        )}
        {refused ? (
          <span
            data-testid="page-undo-refused"
            role="alert"
            className="graview-undo-refused"
            {...(docked ? { style: { fontSize: "0.8125rem", lineHeight: 1.4, color: "var(--graview-warn)", borderRadius: 6, background: "var(--graview-float)", padding: "4px 8px" } } : {})}
          >
            {refused}
          </span>
        ) : null}
      </div>
    </>
  );
}

/**
 * The docked way back in the top layer, placed at the foot of the picture
 * it is about — an embed's content, or the screen — and placed again as
 * the screen scrolls or resizes, or its sentence changes. Says so to a
 * notice that stands above it.
 */
function useFloatingDock(dock: RefObject<HTMLDivElement | null>, shown: boolean) {
  useLayoutEffect(() => {
    const element = dock.current;
    if (!element || !shown) return;
    if (typeof element.showPopover === "function" && !inTopLayer(element)) {
      try {
        element.showPopover();
      } catch {
        // The toast rung holds it over every rail where the top layer is not there.
      }
    }
    // At the foot of the embed's content, or of the box a one face is held to (a studio's declaration in its dialog): never the window's foot, outside that box.
    const anchor = () => element.parentElement?.closest<HTMLElement>("[data-embed-content], [data-graview-one-face-box]") ?? null;
    const place = () => {
      placeAtTheFoot(element, anchor());
      dispatchEvent(new Event(FOOT_MOVED));
    };
    place();
    // A scroll places it once a frame, however many boxes scroll in it (Graview HQ feature:f-status-board-quick-on-a-phone).
    let placing = 0;
    const placeSoon = () => {
      if (!placing) placing = requestAnimationFrame(() => ((placing = 0), place()));
    };
    addEventListener("resize", placeSoon);
    addEventListener("scroll", placeSoon, { capture: true, passive: true });
    const grows = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    grows?.observe(element);
    return () => {
      grows?.disconnect();
      cancelAnimationFrame(placing);
      removeEventListener("resize", placeSoon);
      removeEventListener("scroll", placeSoon, { capture: true });
      if (element.isConnected && inTopLayer(element)) {
        try {
          element.hidePopover();
        } catch {
          // Gone already.
        }
      }
      dispatchEvent(new Event(FOOT_MOVED));
    };
  }, [dock, shown]);
}

/*
 * PLACED IN A SHELL'S ROW, the way back is a capsule drawn by rules a
 * design's one class outweighs (`:where` weighs nothing), so a bar puts it
 * at its own height with `size` or `--graview-control-height` and needs no
 * `!important`. Its sentence is cut at 18rem (`--graview-undo-widest`) —
 * uncut, a long act's words took the row from Find — and is whole in its
 * title; compact, it is the arrow and "Undo".
 */
const UNDO_CSS = `:where(.graview-undo-place){display:grid;justify-items:end;gap:4px;max-width:100%;min-width:0}
:where(.graview-undo){box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;min-height:var(--graview-control-height,36px);max-width:min(100%,var(--graview-undo-widest,18rem));min-width:0;padding:0 14px;border-radius:999px;border:1px solid var(--graview-edge);background:var(--graview-float);color:var(--graview-ink);font:inherit;font-size:.875rem;cursor:pointer}
:where(.graview-undo[data-size=sm]){--graview-control-height:30px}
:where(.graview-undo[data-compact]){padding:0 10px}
:where(.graview-undo-words){min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:where(.graview-undo-refused){font-size:.8125rem;line-height:1.4;color:var(--graview-warn);border-radius:6px}`;

/** The dock's own box, under its corner. */
const THE_PLACE: React.CSSProperties = { display: "grid", justifyItems: "end", gap: 4, maxWidth: "100%", minWidth: 0 };

/** Docked, it is a notice: the floating panel's look, a quiet corner rather than a capsule (FR-117). */
const DOCKED: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  minHeight: 36,
  maxWidth: "100%",
  minWidth: 0,
  borderRadius: 999,
  font: "inherit",
  fontSize: "0.875rem",
  cursor: "pointer",
  textAlign: "start",
  lineHeight: 1.4,
  padding: "8px 4px 8px 14px",
  border: "none",
  background: "none",
  color: "inherit",
};

/** The notice the docked way back stands in: the way back, and its ×. */
const PANEL: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 2,
  maxWidth: "100%",
  minWidth: 0,
  paddingRight: 6,
  borderRadius: "var(--graview-radius, 12px)",
  border: "1px solid var(--graview-edge)",
  background: "var(--graview-float)",
  boxShadow: "var(--graview-lift-high)",
};

/** As a notice's ×: a glyph, no box. */
const DISMISS: React.CSSProperties = {
  flex: "0 0 auto",
  minWidth: 28,
  minHeight: 28,
  padding: 0,
  border: "none",
  background: "none",
  boxShadow: "none",
  color: "var(--graview-ink-muted)",
  font: "inherit",
  fontSize: "1rem",
  cursor: "pointer",
};

/** Wrapped, not cut: four lines before anything is (FR-118), and what is cut is still whole in the button's name and title. */
const WRAPPED: React.CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  overflowWrap: "anywhere",
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 4,
};

const visuallyHidden: React.CSSProperties = {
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
