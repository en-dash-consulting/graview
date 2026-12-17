import { dayZoneFor, instantIn, isoToday } from "./days.js";
import type { Violation } from "./invariants/types.js";

/*
 * THE DAY TURNING (FR-176): the day a store is ticked to, when the next
 * midnight is, and a timer that ticks a store at each. What reads the
 * clock is `clock-readers.ts`' (`@graview/core/check`). The day is the
 * app's (Roadmap f-app-time-zone): the date in its `brand.timeZone`, else
 * the UTC date.
 */

/** What a tick found: the day the rules are now judged on, and the problems the day turning made and mended. */
export interface Tick {
  /** The day the store's rules are judged on from now (YYYY-MM-DD). */
  readonly day: string;
  /** The day they were judged on before, when the store knew one. */
  readonly was?: string;
  /** Problems that stand now and did not before. */
  readonly appeared: readonly Violation[];
  /** Problems that stood before and do not now. */
  readonly cleared: readonly Violation[];
}

/**
 * A moment, or a day, as the day the rule language reads as `today()`: the
 * date in the app's zone (`timeZone`, else the page's app's), else the UTC
 * date, as `isoToday` reads the clock.
 */
export function dayOf(now: Date | string | number, timeZone?: string): string {
  if (typeof now === "string" && /^\d{4}-\d{2}-\d{2}$/.test(now)) return now;
  const at = new Date(now).getTime();
  if (Number.isNaN(at)) throw new Error(`Not a day: ${String(now)}`);
  return isoToday(timeZone, at);
}

const QUARTER = 15 * 60_000;

/**
 * How long from `now` until the day `today()` reads turns, in milliseconds:
 * the next midnight in the app's zone (`timeZone`, else the page's app's),
 * else the next midnight UTC. A day the clock changes on is as long as it
 * is there — 23 hours in spring, 25 in the fall — and where midnight never
 * happens (a zone that springs forward at 24:00), the day's first moment.
 */
export function untilTheDayTurns(now: Date | number = Date.now(), timeZone?: string): number {
  const at = new Date(now).getTime();
  const zone = dayZoneFor(timeZone);
  const today = isoToday(zone, at);
  const next = new Date(Date.parse(`${today}T00:00:00Z`));
  next.setUTCDate(next.getUTCDate() + 1);
  if (!zone) return next.getTime() - at;
  let turn = instantIn(next.toISOString().slice(0, 10), 0, zone);
  // A midnight the clock skips lands either side of the change: the day begins at the first quarter hour whose date is tomorrow.
  while (isoToday(zone, turn) === today) turn += QUARTER;
  while (isoToday(zone, turn - QUARTER) !== today) turn -= QUARTER;
  return turn - at;
}

/**
 * TICKS A STORE AT EVERY TURN OF THE DAY, for as long as it is asked to:
 * just after each midnight by the clock `today()` reads — in the store's
 * `timeZone`, the app's, else UTC. Until the first, the store judges on the
 * clock as it reads it, which is the same day. Answers the way to stop.
 * The timer never holds a process open (`unref`). What `@graview/ship`'s
 * `openStore` and `openRemote` do for the stores they open; a host that
 * keeps a store some other way — a Durable Object, which sleeps through
 * timers — calls `store.tick(now)` from its own alarm, set
 * `untilTheDayTurns(now, store.dayTimeZone)` ahead.
 */
export function tickEachDay(store: { tick(now?: Date): Tick; readonly timeZone?: string | undefined; readonly dayTimeZone?: string | undefined }, onTick?: (tick: Tick) => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const wait = () => {
    // A second past midnight: a timer that fires a hair early would tick to the day that is ending.
    timer = setTimeout(() => {
      const ticked = store.tick(new Date());
      wait();
      onTick?.(ticked);
    }, untilTheDayTurns(Date.now(), "dayTimeZone" in store ? store.dayTimeZone : store.timeZone) + 1000);
    (timer as { unref?: () => void }).unref?.();
  };
  wait();
  return () => clearTimeout(timer);
}

/** The longest a timer can wait in one go (setTimeout's limit, about 24.8 days): a later flip is waited for in turns. */
const LONGEST_WAIT = 2 ** 31 - 1;

/** A store that keeps a sight clock (`Store.nextSightFlip`, `Store.tickSight`). */
interface SightTicked {
  nextSightFlip(): number | undefined;
  tickSight(now?: Date | string | number): boolean;
  subscribe(listener: () => void): () => void;
}

/** Each store's one sight timer, however many hosts asked for it, and how many did. */
const SIGHT_TIMERS = new WeakMap<object, { asked: number; readonly stop: () => void }>();

/**
 * MOVES A STORE'S SIGHT CLOCK AT EVERY INSTANT A SIGHT'S ANSWER FLIPS
 * (Graview HQ feature:f-sights-say-a-control-plane): a timer set to
 * `store.nextSightFlip()`, set again as the graph changes and after each
 * flip, so a grant that runs out leaves every surface — and an open page,
 * whose host resets it — at the moment it does, with nothing written.
 * Correctness never waits on it: a store read past a flip moves itself
 * first. One timer a store, however many hosts ask; the timer never holds
 * a process open (`unref`). What `@graview/ship`'s `openStore`, its
 * served handler and `openRemote` start; a host that sleeps through timers
 * (a Durable Object) sets its own alarm to `nextSightFlip()` and calls
 * `store.tickSight()`. Answers the way to stop.
 */
export function tickEachSightFlip(store: SightTicked): () => void {
  const running = SIGHT_TIMERS.get(store);
  if (running) {
    running.asked += 1;
    return once(() => release(store));
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waitingFor: number | undefined;
  const plan = (): void => {
    const next = store.nextSightFlip();
    if (timer !== undefined && next === waitingFor) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    waitingFor = next;
    if (next === undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      waitingFor = undefined;
      // Moved by the store's own clock, and judged by it: a timer that fired early moves nothing, and the next one is set.
      if (!store.tickSight()) plan();
    }, Math.min(LONGEST_WAIT, Math.max(0, next - Date.now()) + 1));
    (timer as { unref?: () => void }).unref?.();
  };
  // Every change can bring a time nearer (a grant made that runs out in an hour), and every flip is heard here too.
  const unsubscribe = store.subscribe(() => plan());
  plan();
  SIGHT_TIMERS.set(store, {
    asked: 1,
    stop: () => {
      unsubscribe();
      if (timer !== undefined) clearTimeout(timer);
    },
  });
  return once(() => release(store));
}

function release(store: object): void {
  const running = SIGHT_TIMERS.get(store);
  if (!running) return;
  running.asked -= 1;
  if (running.asked > 0) return;
  running.stop();
  SIGHT_TIMERS.delete(store);
}

const once = (run: () => void): (() => void) => {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    run();
  };
};
