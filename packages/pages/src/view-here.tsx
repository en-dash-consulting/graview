import { ViewHereContext, type ViewHere } from "@graview/react/provider";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { UNSAFE_NavigationContext as NavigationContext, useLocation, useNavigate, useNavigationType } from "react-router";

/**
 * THE ADDRESS WORD A VIEW'S OWN PLACE IS KEPT UNDER: `?view.here=members`,
 * after the `#` where the route is in the fragment (`#/?view.here=members`).
 * A dot, which no field's or relation's name holds, so a kind's list never
 * reads it as a filter of its own (`?<relation>=<id>`).
 */
export const VIEW_HERE = "view.here";

/*
 * A BROWSER ALLOWS A PAGE ONLY SO MANY WRITES TO ITS HISTORY. Safari
 * refuses the hundred-and-first in thirty seconds with an error, and the
 * router answers a refused new entry by loading the page again; other
 * engines drop writes past their own count unsaid. A view that keeps what a
 * person types writes on every keystroke, so its writes are spaced: a few
 * at once, as presses come, then one each half second, the last value asked
 * for winning. At most sixty-eight in any thirty seconds, which leaves the
 * app's own steps their room.
 *
 * WHAT WAITS IS NOT LOST TO THE NEXT STEP. A person who types and at once
 * follows a link, in the app or out of it, left an entry a few letters
 * behind what they typed. So what waits is written first: before any step
 * this face takes to a new entry or through its history, and as the page is
 * hidden. Those are written past the allowance, into a debt no deeper than
 * the allowance itself, so a view cannot spend a browser's count by going
 * somewhere on every write: seventy-six in any thirty seconds at the most.
 */
const AT_ONCE = 8;
const EVERY_MS = 500;

/** The window's address, where there is a window: what a write that waits was asked at. */
const windowAt = (): string | undefined => (typeof window === "undefined" ? undefined : window.location.href);

type How = "push" | "replace";
interface Address {
  readonly pathname: string;
  readonly search: string;
}

/**
 * A VIEW'S OWN PLACE, IN THIS FACE'S ADDRESS (`ViewHereContext`): what the
 * view drawn as the page's own reads on arrival, after Back and Forward and
 * after a reload, and what it writes as a new entry or in place. The rest of
 * the address's search stays as it was; a section the page arrived at
 * (`#shipping-soon`) goes, since the view has moved on from it. Changing it
 * is no new page: nothing scrolls to the top and the keyboard stays where
 * it is.
 *
 * What was set is what `value` says from that moment, before the router has
 * drawn the face at the new address and while a write waits its turn: a
 * view is never handed a place older than the one it asked for. It is the
 * address's again once the write has landed, and at once where the page is
 * gone Back from or moved by anything else, which drops what waited. A step
 * this face takes itself writes what waited first (`AT_ONCE`).
 *
 * What is written from, and what a view is told, is the address this face
 * is drawn at, never one the router is still on its way to: a step renders
 * before it is drawn, and a page that suspends is rendered and not drawn.
 */
export function HereInAddress({ children }: { readonly children: ReactNode }) {
  /* One per face, the outermost: `PagesApp` holds it around everything it draws in its router, so a host's bar and the one face step through it too, and `PagesRoutes` drawn alone holds its own. */
  return useContext(Held) ? <>{children}</> : <KeptInAddress>{children}</KeptInAddress>;
}

/* Whether a face's address already keeps a view's place above this point. */
const Held = createContext(false);

function KeptInAddress({ children }: { readonly children: ReactNode }) {
  const location = useLocation();
  const type = useNavigationType();
  const go = useNavigate();
  const navigate = useRef(go);
  navigate.current = go;
  const inAddress = useMemo(() => new URLSearchParams(location.search).get(VIEW_HERE) || undefined, [location.search]);
  /* Where this face is drawn, set as it is drawn (below). */
  const at = useRef<Address>(location);
  /* A step somebody else took through this face's router that the face has not been drawn at yet: the page the view is on is being left. */
  const leaving = useRef(false);
  /* Set, and not yet what the face is drawn at. */
  const asked = useRef<{ readonly value: string | undefined } | null>(null);
  /* The addresses written here that the face has not been drawn at yet: the last is where the next write starts from. */
  const written = useRef<{ last: Address | null; readonly all: Set<string> }>({ last: null, all: new Set() });
  const spaced = useRef<{ tokens: number; since: number; next?: { readonly value: string | undefined; readonly how: How; readonly asked: string | undefined }; timer?: ReturnType<typeof setTimeout> }>({ tokens: AT_ONCE, since: 0 });
  /* Drawn again where what a view is told moved and the address did not. */
  const [told, tell] = useReducer((count: number) => count + 1, 0);

  /** With nothing written and nothing waiting, the address is what a view is told. */
  const settle = useCallback(() => {
    if (written.current.last === null && !spaced.current.next) asked.current = null;
  }, []);

  /**
   * Writes it now; false where the address will say it already, or where a
   * step is on its way to another page (taken, not drawn yet: the page the
   * view is on is being left), and nothing is written.
   */
  const write = useCallback((value: string | undefined, how: How): boolean => {
    if (leaving.current) return false;
    const from = written.current.last ?? at.current;
    const search = new URLSearchParams(from.search);
    if ((search.get(VIEW_HERE) || undefined) === value) return false;
    if (value === undefined) search.delete(VIEW_HERE);
    else search.set(VIEW_HERE, value);
    const said = search.toString();
    const to = { pathname: from.pathname, search: said ? `?${said}` : "" };
    written.current.last = to;
    written.current.all.add(to.pathname + to.search);
    navigate.current(to, { replace: how === "replace" });
    return true;
  }, []);

  const refill = useCallback(() => {
    const turns = spaced.current;
    const now = Date.now();
    turns.tokens = Math.min(AT_ONCE, turns.tokens + (now - turns.since) / EVERY_MS);
    turns.since = now;
  }, []);

  /**
   * Writes what waits, now: its turn come, or a step about to be taken past
   * it. Not onto an address it was not asked at: Back, Forward or a step of
   * somebody else's moves the window before this face is drawn there, and
   * what waited was the page's it was.
   */
  const writeWaiting = useCallback(
    (ahead: boolean) => {
      const turns = spaced.current;
      const next = turns.next;
      if (!next) return;
      refill();
      if (ahead && turns.tokens <= -AT_ONCE) return;
      clearTimeout(turns.timer);
      turns.timer = undefined;
      turns.next = undefined;
      turns.tokens -= 1;
      if (next.asked === windowAt() && write(next.value, next.how)) return;
      settle();
      tell();
    },
    [refill, write, settle],
  );

  const set = useCallback(
    (value: string | undefined, how: How) => {
      const turns = spaced.current;
      refill();
      asked.current = { value };
      if (!turns.next && turns.tokens >= 1) {
        turns.tokens -= 1;
        if (!write(value, how)) settle();
        return tell();
      }
      /* It waits its turn: the last value asked for is the one written, as a new entry if any of them asked for one. */
      turns.next = { value, how: turns.next?.how === "push" || how === "push" ? "push" : "replace", asked: turns.next ? turns.next.asked : windowAt() };
      turns.timer ??= setTimeout(() => writeWaiting(false), Math.ceil((1 - turns.tokens) * EVERY_MS) + 1);
      tell();
    },
    [refill, write, settle, writeWaiting],
  );

  useLayoutEffect(() => {
    const turns = spaced.current;
    at.current = location;
    const here = location.pathname + location.search;
    if (type !== "POP" && written.current.all.has(here)) {
      /* One of the writes made here; the last of them, and the address is what was asked for. */
      written.current.all.delete(here);
      if (written.current.last && written.current.last.pathname + written.current.last.search === here) {
        written.current.last = null;
        written.current.all.clear();
        settle();
      }
      return;
    }
    /* Back, Forward, another page, or a step somebody else took: what was asked of the page it was is dropped, and the address is what a view is told. */
    clearTimeout(turns.timer);
    turns.timer = undefined;
    turns.next = undefined;
    written.current.last = null;
    written.current.all.clear();
    if (asked.current) {
      asked.current = null;
      tell();
    }
    // On each step the address takes, and only then.
  }, [location.key]);
  /* Drawn at whatever address the router settled on, the step taken or another that overtook it: the page is no longer being left. */
  useLayoutEffect(() => {
    leaving.current = false;
  }, [location]);
  useEffect(() => () => clearTimeout(spaced.current.timer), []);
  /* The page closed or left for another site: the entry it leaves says what was last asked for. (Loaded again, a browser asks for the address it had before this is heard.) */
  useEffect(() => {
    const leaving = () => writeWaiting(true);
    window.addEventListener("pagehide", leaving);
    return () => window.removeEventListener("pagehide", leaving);
  }, [writeWaiting]);

  /*
   * EVERY STEP THIS FACE TAKES WRITES WHAT WAITS FIRST: a link in its bar, a
   * record a view opens, its own way back. The router's way of stepping is
   * lent on with that in front of it. Not a step in place, which writes over
   * the entry what waited would be written to.
   */
  const routing = useContext(NavigationContext);
  const stepping = useMemo(() => {
    const steps = routing.navigator;
    /* Through its history (`go`) is not marked: a Back that goes nowhere moves no address, and one that does is a pop the window says. */
    const first =
      <A extends unknown[], R>(step: (...given: A) => R, marks: boolean) =>
      (...given: A): R => {
        writeWaiting(true);
        /* Through its history, a step still on its way is overtaken: in memory Back may land on the address already drawn, which draws nothing anew to clear it. */
        leaving.current = marks;
        return step(...given);
      };
    const inPlace =
      <A extends unknown[], R>(step: (...given: A) => R) =>
      (...given: A): R => {
        leaving.current = true;
        return step(...given);
      };
    return { ...routing, navigator: Object.assign(Object.create(steps) as typeof steps, { push: first(steps.push, true), go: first(steps.go, false), replace: inPlace(steps.replace) }) };
  }, [routing, writeWaiting]);

  const here = useMemo<ViewHere>(
    () => ({
      /* Read when asked, never as it stood when this was made: a push made between a write and the face's next drawing says the place written. */
      get value() {
        return asked.current ? asked.current.value : inAddress;
      },
      set,
    }),
    // A new one whenever what it says moved, so whoever reads it draws again.
    [inAddress, told, set],
  );
  return (
    <NavigationContext.Provider value={stepping}>
      <Held.Provider value={true}>
        <ViewHereContext.Provider value={here}>{children}</ViewHereContext.Provider>
      </Held.Provider>
    </NavigationContext.Provider>
  );
}
