import type { FileValue } from "@graview/core";
import type { GuestNode } from "../protocol.js";
import {
  guestFileOf,
  handFiles,
  pastTheMost,
  PICTURE_FETCH_BYTES,
  PICTURE_STAND_IN,
  pictureOf,
  pictureRecordsOf,
  SIGHT_WAIT_MS,
  tooHeavyToFetch,
  type GuestPictureHand,
  type PictureEntry,
  type PictureLook,
  type PicturesAtHand,
} from "./pictures.js";

/*
 * A WORKER VIEW'S PICTURES, AS THEY COME INTO SIGHT (Graview HQ
 * f-view-pictures-lazy). A module of its own, fetched only by a page that
 * draws a worker view with pictures: a frame's host and a headless run
 * (host/pictures.ts) carry none of it.
 */

const said = (n: number) => n.toLocaleString("en-US");

/*
 * AS THEY COME INTO SIGHT (Graview HQ f-view-pictures-lazy). Each picture
 * chosen is handed a token at once — `blob:<page>/graview-picture-<n>`,
 * which loads nothing and names no path — so the view lays its pictures
 * out before a byte arrives. The drawing draws a token as a blank of the
 * picture's own size until it is fetched (`drawn`), and says where it drew
 * it (`seen`); once that element is within a screen of sight the picture
 * is fetched, reckoned against the budget in the order the view is handed
 * its records, and drawn on the element in place, with no push. A picture
 * past the budget waits, and is said; one whose elements all leave sight is
 * let go — its address revoked, its bytes off the count — and fetched
 * again on its return. A token only ever stands for a picture this hand
 * gave: the view can ask for nothing else.
 */
export function inSight(at: PicturesAtHand): GuestPictureHand {
  const { window, options, lazy, make, release, tell, moved, named } = at;
  const { perView, need, thumbNeed, aspect, thumbIsSrc, reckon, chosen, most } = at.budget;
  let disposed = false;
  const prefix = `blob:${window.location.origin}/graview-picture-`;
  type Ready = Extract<PictureEntry, { state: "ready" }>;
  interface Held {
    file: FileValue;
    on: GuestNode;
    order: number;
    readonly bytes: number;
    readonly src: string;
    readonly thumb?: string;
    state: "idle" | "waiting" | "pending" | "ready" | "left";
    ready?: Ready;
    /* Made, and let go out of sight: kept a while, so its return asks nothing again. */
    kept?: Ready;
    said?: string;
    look?: PictureLook;
    /* The elements it is drawn on that are in sight. */
    readonly sight: Set<Element>;
  }
  const held = new Map<string, Held>();
  const tokens = new Map<string, Held>();
  /* Each element a token is drawn on, by the attribute it is drawn in. */
  const drawnOn = new Map<Element, { readonly name: string; readonly token: string; readonly held: Held }>();
  /* Elements in sight, and those the observer has not yet said either way of. */
  const visible = new Set<Element>();
  const unseen = new Set<Element>();
  let made = 0;
  let observer: IntersectionObserver | undefined;

  /* A blank as large as the picture will be drawn, so a view that sizes nothing lays out as it will look. */
  const blankOf = (one: Held, token: string): string => {
    const { width: w, height: h } = one.file;
    if (!w || !h) return PICTURE_STAND_IN;
    const thumbed = token === one.thumb && thumbNeed !== undefined;
    const across = Math.min(w, thumbed ? thumbNeed : need);
    const tall = thumbed && aspect !== undefined && one.file.cutout !== true ? across / aspect : (across * h) / w;
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(1, Math.round(across))}" height="${Math.max(1, Math.round(tall))}"/>`)}`;
  };
  const addressFor = (one: Held, token: string): string => {
    if (one.state !== "ready" || !one.ready) return blankOf(one, token);
    return token === one.thumb ? (one.ready.thumb?.drawn ?? one.ready.drawn) : one.ready.drawn;
  };
  /* Each element it is drawn on shows what it is now: the picture, or its blank. */
  const redraw = (one: Held) => {
    for (const [element, at] of drawnOn) if (at.held === one) element.setAttribute(at.name, addressFor(one, at.token));
  };
  /* What is fetched or drawn: all of it, or (`inSightOnly`) only what is in sight, which is what the budget says waits. */
  const inUse = (inSightOnly = false) => {
    let bytes = 0;
    for (const one of held.values()) if ((one.state === "pending" || one.state === "ready") && (!inSightOnly || one.sight.size > 0)) bytes += one.bytes;
    return bytes;
  };
  /*
   * KEPT OUT OF SIGHT. A picture let go is kept made, its address alive, up
   * to the budget's worth beside what is in sight, the longest gone let go
   * first; one that comes back is drawn from what was kept, with no fetch.
   * So a view holds at most twice its budget: what is in sight, and as much
   * again kept.
   */
  const kept: Held[] = [];
  const keep = (one: Held, ready: Ready) => {
    one.kept = ready;
    kept.push(one);
    let bytes = kept.reduce((sum, each) => sum + each.bytes, 0);
    while (bytes > perView && kept.length > 0) {
      const oldest = kept.shift()!;
      bytes -= oldest.bytes;
      release(oldest.kept);
      oldest.kept = undefined;
    }
  };
  const unkeep = (one: Held) => {
    const at = kept.indexOf(one);
    if (at !== -1) kept.splice(at, 1);
    const ready = one.kept;
    one.kept = undefined;
    return ready;
  };
  const waitsForRoom = (one: Held) =>
    `${named(one.file, one.on)} waits to be drawn: the view ${options.view} is handed at most ${said(perView)} bytes of pictures in sight at once, and the pictures in sight before it took them. It is drawn as others leave sight; a view that draws its pictures narrower ("width", or a "thumb" for a grid) fits more of them on one screen.`;
  const fetchOne = (one: Held) => {
    one.state = "pending";
    void make(one.file, one.on).then(
      (entry) => landed(one, entry),
      () => landed(one, { state: "left", said: `${named(one.file, one.on)} could not be loaded for the view ${options.view}.` }),
    );
  };
  const landed = (one: Held, entry: PictureEntry) => {
    if (disposed || held.get(one.file.href) !== one || one.state !== "pending") return release(entry);
    if (entry.state === "left") {
      one.state = "left";
      one.said = entry.said;
      tell(entry.said);
      moved();
    } else if (entry.state === "ready") {
      /* Out of sight while it was fetched: kept, not drawn. */
      if (one.sight.size === 0) {
        one.state = "idle";
        keep(one, entry);
      } else {
        one.state = "ready";
        one.ready = entry;
        redraw(one);
      }
      /* What its pixels said of its shape, which the record did not: handed with the next push. */
      if (entry.look && !one.look) {
        one.look = entry.look;
        moved();
      }
    }
    room();
    lazy.settled();
  };
  /* What waits is fetched, in the order its records are handed, while it fits. */
  const room = () => {
    const waiting = [...held.values()].filter((one) => one.sight.size > 0 && (one.state === "idle" || one.state === "waiting")).sort((a, b) => a.order - b.order);
    /* What is on its way counts against what may be fetched; only what is in sight says a picture waits for the budget. */
    let using = inUse();
    let inSightNow = inUse(true);
    for (const one of waiting) {
      if (using + one.bytes > perView) {
        if (inSightNow + one.bytes > perView) tell(waitsForRoom(one), "pictures-over-budget");
        one.state = "waiting";
        continue;
      }
      using += one.bytes;
      inSightNow += one.bytes;
      const back = unkeep(one);
      if (back) {
        one.state = "ready";
        one.ready = back;
        redraw(one);
      } else fetchOne(one);
    }
  };
  const letGo = (one: Held) => {
    if (one.state === "waiting") one.state = "idle";
    if (one.state !== "ready" || !one.ready) return;
    const ready = one.ready;
    one.ready = undefined;
    one.state = "idle";
    redraw(one);
    keep(one, ready);
  };
  /*
   * LET GO AFTER THE BATCH, NOT IN IT. A drawing that moves a picture from
   * one element to another (a list that gains a record at its top) takes it
   * off one before it puts it on the next: what is let go is decided once the
   * batch is drawn, and never while an element drawn with it has not yet
   * been seen in sight or out of it.
   */
  const leaving = new Set<Held>();
  let goingSoon = false;
  const mayLeave = (one: Held) => {
    if (one.sight.size > 0) return;
    leaving.add(one);
    if (goingSoon) return;
    goingSoon = true;
    queueMicrotask(() => {
      goingSoon = false;
      if (disposed) return;
      for (const each of leaving) {
        const unanswered = [...drawnOn].some(([element, on]) => on.held === each && unseen.has(element));
        if (each.sight.size === 0 && !unanswered) letGo(each);
      }
      leaving.clear();
      room();
    });
  };
  const inView = (element: Element, now: boolean) => {
    const at = drawnOn.get(element);
    if (now) visible.add(element);
    else visible.delete(element);
    if (!at) return;
    if (now) at.held.sight.add(element);
    else {
      at.held.sight.delete(element);
      mayLeave(at.held);
    }
  };
  const forget = (element: Element) => {
    const at = drawnOn.get(element);
    drawnOn.delete(element);
    if (at && at.held.sight.delete(element)) mayLeave(at.held);
  };
  const unobserve = (element: Element) => {
    forget(element);
    visible.delete(element);
    unseen.delete(element);
    unplaced.delete(element);
    observer?.unobserve(element);
  };
  let marking = false;
  /* Elements whose sight is not known in time are taken as out of it, so a view that is never laid out is still said to be drawn. */
  let givingUp: number | undefined;
  const unknown = () => {
    if (givingUp !== undefined) window.clearTimeout(givingUp);
    givingUp = window.setTimeout(() => {
      givingUp = undefined;
      if (disposed || unseen.size === 0) return;
      unseen.clear();
      /* What was held only for an element never answered for is let go now. */
      for (const one of held.values()) if (one.state === "ready") mayLeave(one);
      lazy.settled();
    }, SIGHT_WAIT_MS);
  };
  /* What scrolls the view, crossing out of the shadow it is drawn in: sight is reckoned there, a screen of it either way. */
  const scrollerOf = (from: Element): Element | null => {
    const parentOf = (one: Element): Element | null => one.parentElement ?? ((one.getRootNode() as Partial<ShadowRoot>).host ?? null);
    for (let at = parentOf(from); at && at !== window.document.body && at !== window.document.documentElement; at = parentOf(at)) {
      if (/^(auto|scroll|overlay)$/.test(window.getComputedStyle(at).overflowY)) return at;
    }
    return null;
  };
  /* Whether the view's drawing no longer holds an element: taken out of the region it is drawn in. */
  const taken = (element: Element) => !lazy.within.contains(element) && (element.getRootNode() as Partial<ShadowRoot>).host !== lazy.within;
  /*
   * WATCHED FROM WHERE IT SCROLLS. What scrolls the view is known only once
   * its region is on the page, and may change as the page lays it out
   * anew: until then what it drew is held unseen, and the observer is made
   * (or made again) for what scrolls it as the region is placed or resized.
   */
  const unplaced = new Set<Element>();
  let root: Element | null | undefined;
  let placed: ResizeObserver | undefined;
  const watch = () => {
    if (disposed || !lazy.within.isConnected) return;
    const now = scrollerOf(lazy.within);
    if (observer && now === root) return;
    observer?.disconnect();
    root = now;
    observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          /*
           * Answered before the view was laid out (a place's first frame):
           * neither it nor what scrolls it has a size. Not yet known either
           * way; answered again once it is, or given up on after
           * `SIGHT_WAIT_MS`. A frame of another origin has no root bounds at
           * all, so its own size is what says it was laid out.
           */
          const box = entry.boundingClientRect;
          if (!entry.isIntersecting && box.width * box.height === 0 && (!entry.rootBounds || entry.rootBounds.width * entry.rootBounds.height === 0)) {
            unknown();
            continue;
          }
          unseen.delete(entry.target);
          /* One the drawing took away is let go after its batch (`refresh`); here it is only out of sight. */
          inView(entry.target, entry.isIntersecting && !taken(entry.target));
        }
        room();
        lazy.settled();
      },
      { root, rootMargin: "100% 0px" },
    );
    for (const element of new Set([...drawnOn.keys(), ...unplaced])) {
      unseen.add(element);
      observer.observe(element);
    }
    unplaced.clear();
  };
  const observe = (element: Element) => {
    if (typeof window.IntersectionObserver !== "function") {
      inView(element, true);
      return;
    }
    unseen.add(element);
    if (!placed && typeof window.ResizeObserver === "function") {
      placed = new window.ResizeObserver(() => {
        watch();
        lazy.settled();
      });
      placed.observe(lazy.within);
    }
    if (!observer) watch();
    if (observer) observer.observe(element);
    else {
      unplaced.add(element);
      unknown();
    }
  };

  return {
    hand(props) {
      if (disposed) return handFiles(props, (file) => guestFileOf(file));
      let count = 0;
      const holding = new Set<string>();
      const records = pictureRecordsOf(options.pictures, props);
      const handed = handFiles(props, (record, on, field) => {
        const file = pictureOf(record);
        if (!file || !chosen(on.kind, field) || !records(on.id)) return guestFileOf(record);
        if (file.bytes > PICTURE_FETCH_BYTES) {
          const left = tooHeavyToFetch(file, on);
          tell(left);
          return guestFileOf(record, { pictured: true, left });
        }
        if (count >= most) {
          const left = pastTheMost(options.view, most);
          tell(left);
          return guestFileOf(record, { pictured: true, left });
        }
        count += 1;
        holding.add(file.href);
        let one = held.get(file.href);
        if (!one) {
          made += 1;
          one = { file, on, order: count, bytes: reckon(file), src: `${prefix}${made}`, ...(thumbNeed !== undefined && !thumbIsSrc(file) ? { thumb: `${prefix}${made}-thumb` } : {}), state: "idle", sight: new Set() };
          held.set(file.href, one);
          tokens.set(one.src, one);
          if (one.thumb) tokens.set(one.thumb, one);
        }
        one.on = on;
        one.order = count;
        if (one.state === "left") return guestFileOf(record, { pictured: true, left: one.said! });
        return guestFileOf(record, { pictured: true, src: one.src, ...(one.thumb ? { thumb: one.thumb } : {}), ...(one.look ? { look: one.look } : {}) });
      });
      /* What no record handed holds any more is let go, and its tokens stand for nothing. */
      for (const [href, one] of held) {
        if (holding.has(href)) continue;
        for (const [element, at] of drawnOn) if (at.held === one) unobserve(element);
        if (one.state === "ready") release(one.ready);
        release(unkeep(one));
        one.state = "idle";
        held.delete(href);
        tokens.delete(one.src);
        if (one.thumb) tokens.delete(one.thumb);
      }
      return handed;
    },
    drawn(src) {
      const one = tokens.get(src);
      if (one) return addressFor(one, src);
      /* A token it no longer stands for: a blank, never an address of the page. */
      return src.startsWith(prefix) ? PICTURE_STAND_IN : undefined;
    },
    seen(element, name, value) {
      if (disposed) return;
      const one = value === null ? undefined : tokens.get(value);
      const was = drawnOn.get(element);
      if (was && (was.held !== one || was.name !== name)) forget(element);
      if (!one || value === null) return unobserve(element);
      const watched = visible.has(element) || unseen.has(element);
      drawnOn.set(element, { name, token: value, held: one });
      if (!watched) {
        observe(element);
        /* Not drawn until it is seen to be in sight or not: said at once, before the observer first answers. */
        if (!marking && unseen.size > 0) {
          marking = true;
          queueMicrotask(() => {
            marking = false;
            if (!disposed) lazy.settled();
          });
        }
      } else if (visible.has(element)) one.sight.add(element);
      if (visible.has(element)) room();
    },
    refresh() {
      for (const element of [...drawnOn.keys()]) if (taken(element)) unobserve(element);
      room();
    },
    waiting: () => at.pushing() || unseen.size > 0 || [...held.values()].some((one) => one.state === "pending" && one.sight.size > 0),
    dispose() {
      disposed = true;
      at.stop();
      observer?.disconnect();
      placed?.disconnect();
      if (givingUp !== undefined) window.clearTimeout(givingUp);
      for (const one of held.values()) if (one.state === "ready") release(one.ready);
      for (const one of kept) release(one.kept);
      kept.length = 0;
      held.clear();
      tokens.clear();
      drawnOn.clear();
    },
  };
}
