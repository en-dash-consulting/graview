import type { AppAddress } from "@graview/hub/runtime";
import { add, distance, framing, positionOf, project, vec, type CameraState, type Viewport } from "./camera.js";
import type { PlacedKind, PlacedSpace, UniverseLayout } from "./layout.js";
import { agoWords } from "./words.js";

/*
 * WHICH WORDS THE GRAVERSE SHOWS, AND WHERE (Graview HQ feature:f-graverse-page,
 * made calmer by feature:f-graverse-legible).
 *
 * Quiet at rest: one label per space, nothing else; none once inside an app.
 * Pointing at an app names it, with its count and how lately it changed,
 * and at most `NEAREST` of the apps nearest it on the screen, by name alone:
 * never a column of cards. Choosing an app names it the same way. Come into
 * a space (the camera over its ground, near enough that it fills what is
 * seen, as the page opens on the space changed most lately), or choose one,
 * and its apps are named by name alone, the most recent first, as many as
 * there is room for without one name over another. Counts and ages are the
 * focused app's. A line's two ends are named while it is pointed at,
 * chosen or lit. A space's name is placed last, where no app's label
 * stands: on its far edge, else its near edge, else its sides, else not
 * at all. While a search is on it is unmistakable: every app with matches
 * is labeled with its count at any distance, and the rest say nothing.
 * Pure, so the rule a person sees is the rule a test holds.
 */

export interface LabelState {
  readonly selected: { readonly space?: string; readonly app?: AppAddress };
  /** Matches per app while a search is on; null when none is. */
  readonly matches: ReadonlyMap<AppAddress, number> | null;
  readonly pointed?: { readonly space?: string; readonly app?: AppAddress };
  /** The kinds placed inside each app whose cloud has come. */
  readonly kinds: ReadonlyMap<AppAddress, readonly PlacedKind[]>;
  /** The name each app is shown by instead of its own, when a person chose to see apps by folder. */
  readonly names?: ReadonlyMap<AppAddress, string> | null;
  /** Today, for how lately an app changed: the focused app's label says so when this is given. */
  readonly today?: string;
  /** The apps at the ends of the lines pointed at, chosen or lit: each named. */
  readonly ends?: readonly AppAddress[];
  /**
   * Why each line showing is drawn, at its middle, else at the first of
   * `along` (places on the line, nearest its middle first) where it covers
   * no app's point, no app's label and no space's name; with no such place
   * it is not written, and is said when the line is pointed at. Those
   * `asked` (pointed at, chosen, lit) claim a place before the rest.
   */
  readonly lines?: readonly { readonly key: string; readonly line?: string; readonly text: string; readonly space: string; readonly x: number; readonly y: number; readonly asked: boolean; readonly along?: readonly { readonly x: number; readonly y: number }[] }[];
  /** How wide a label is drawn, in pixels, where the drawing can measure it; estimated from its letters otherwise. */
  readonly measure?: (label: Label) => number | undefined;
}

export interface Label {
  readonly key: string;
  readonly kind: "space" | "app" | "kind" | "line";
  readonly text: string;
  readonly sub?: string;
  /** What choosing it chooses. */
  readonly space: string;
  readonly app?: AppAddress;
  readonly x: number;
  readonly y: number;
  /** A label for an app with matches. */
  readonly found?: true;
  /** An app's name set on its left, where its right has no room; on its right otherwise. */
  readonly side?: "left";
  /** The line a reason's label says why of, by its key. */
  readonly line?: string;
}

/** How near, in app radii, an app must be before its name shows unasked, and before its kinds do. */
export const NAMED_WITHIN = 7;
export const KINDS_WITHIN = 3.2;
/** How much farther than the camera that frames a space the camera may stand and still be in it. */
export const INSIDE_WITHIN = 1.25;
/** How many of the apps nearest the one pointed at are named beside it: a few, never a column. */
export const NEAREST = 2;

/**
 * THE SPACE THE CAMERA HAS COME INTO: the one whose ground it looks at,
 * near enough that the space fills what the panels leave of the screen (no
 * farther than `INSIDE_WITHIN` times the camera that frames it). From the
 * whole universe, none.
 */
export function insideOf(layout: Pick<UniverseLayout, "spaces">, camera: CameraState, view: Viewport): PlacedSpace | undefined {
  return layout.spaces.find(
    (space) => Math.hypot(camera.target.x - space.at.x, camera.target.z - space.at.z) <= space.radius && camera.distance <= framing(camera, space.at, space.radius * 1.05, view).distance * INSIDE_WITHIN,
  );
}

const onScreen = (point: { readonly x: number; readonly y: number; readonly depth: number }, view: Viewport, margin = 40): boolean =>
  point.depth > 0 && point.x > -margin && point.x < view.width + margin && point.y > -margin && point.y < view.height + margin;

const counted = (n: number, one: string, many: string): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** How far around an app's point, in pixels, is kept clear of a reason's words: the point and its glow. */
export const POINT_CLEAR = 9;
/** Where a kind's name may stand, tried in turn from where its records gather: there, then a line and two above and below. */
const KIND_STEPS = [0, -20, 20, -40, 40] as const;
/** Beside a line, tried at each place along it: on it, above it, below it. */
const LINE_STEPS = [0, -16, 16] as const;

/** Where a space's name may stand, tried in turn: its far edge, its near edge, its left, its right (fractions of its radius across x and z). */
const SPACE_SPOTS = [
  [0, -0.92],
  [0, 0.92],
  [-0.92, 0],
  [0.92, 0],
] as const;

/** The labels to show for this camera, in the order they are drawn (spaces first, so an app's name sits over them). */
export function labelsFor(layout: UniverseLayout, camera: CameraState, view: Viewport, state: LabelState): Label[] {
  /** The names asked for: an app pointed at or chosen, a line's ends, a search's matches. */
  const asked: Label[] = [];
  /** The names shown only where there is room, in the order they claim it. */
  const roomy: { readonly label: Label; readonly rank: string }[] = [];
  const kinds: Label[] = [];
  const focusKinds = new Set<string>();
  const eye = positionOf(camera);
  const searching = state.matches !== null;
  const inside = searching || state.selected.app ? undefined : insideOf(layout, camera, view);
  const ends = new Set(state.ends ?? []);
  const pointedApp = searching ? undefined : state.pointed?.app;
  const subOf = (app: UniverseLayout["apps"][number]): string =>
    app.readable ? `${counted(app.records, "record", "records")}${state.today && app.changed ? ` · ${agoWords(app.changed, state.today)}` : ""}` : "cannot be read now";
  const seenOf = new Map<AppAddress, { readonly x: number; readonly y: number }>();
  for (const app of layout.apps) {
    const seen = project(camera, view, app.at);
    if (!onScreen(seen, view)) continue;
    seenOf.set(app.address, seen);
    const base: Label = { key: `app:${app.address}`, kind: "app", text: state.names?.get(app.address) ?? app.name, space: app.space, app: app.address, x: seen.x, y: seen.y };
    if (searching) {
      const found = state.matches!.get(app.address) ?? 0;
      if (found > 0) asked.push({ ...base, sub: `${found.toLocaleString("en-US")} found`, found: true });
      continue;
    }
    const focused = state.selected.app === app.address || pointedApp === app.address;
    if (focused) asked.push({ ...base, sub: subOf(app) });
    else if (ends.has(app.address)) asked.push(base);
    // Pointing at an app quiets the rest: only the few nearest it are named, below.
    else if (!pointedApp && (state.selected.space === app.space || inside?.space === app.space || distance(eye, app.at) / app.radius < NAMED_WITHIN)) roomy.push({ label: base, rank: app.changed ?? "" });
    if (state.selected.app === app.address || distance(eye, app.at) / app.radius < KINDS_WITHIN) {
      for (const kind of state.kinds.get(app.address) ?? []) {
        const place = project(camera, view, add(app.at, add(kind.at, vec(0, kind.spread * 1.2, 0))));
        if (!onScreen(place, view, 0)) continue;
        kinds.push({ key: `kind:${app.address}#${kind.kind}`, kind: "kind", text: kind.plural, sub: kind.count.toLocaleString("en-US"), space: app.space, app: app.address, x: place.x, y: place.y });
        if (state.selected.app === app.address) focusKinds.add(`kind:${app.address}#${kind.kind}`);
      }
    }
  }
  // Pointing at an app: a few of the apps nearest it on the screen, by name alone, where there is room.
  const at = pointedApp ? seenOf.get(pointedApp) : undefined;
  if (at) {
    layout.apps
      .filter((one) => one.address !== pointedApp && seenOf.has(one.address) && !ends.has(one.address) && state.selected.app !== one.address)
      .map((one) => ({ one, by: Math.hypot(seenOf.get(one.address)!.x - at.x, seenOf.get(one.address)!.y - at.y) }))
      .sort((p, q) => p.by - q.by || (p.one.address < q.one.address ? -1 : 1))
      .slice(0, NEAREST)
      .forEach(({ one }, i) => {
        const seen = seenOf.get(one.address)!;
        roomy.push({ label: { key: `app:${one.address}`, kind: "app", text: state.names?.get(one.address) ?? one.name, space: one.space, app: one.address, x: seen.x, y: seen.y }, rank: `~${9 - i}` });
      });
  }
  roomy.sort((p, q) => q.rank.localeCompare(p.rank) || p.label.key.localeCompare(q.label.key));
  const named = apart(
    asked,
    roomy.map((one) => one.label),
    view,
    state.measure,
  );
  const inset0 = view.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const whole = (box: Box) => box.left >= inset0.left && box.right <= view.width - inset0.right && box.top >= inset0.top && box.bottom <= view.height - inset0.bottom;
  const placed: Box[] = named.map((label) => boxOf(label, state.measure));
  // Every app's point, labeled or not: a reason's words never hide one.
  const points: Box[] = [...seenOf.values()].map((at) => ({ left: at.x - POINT_CLEAR, right: at.x + POINT_CLEAR, top: at.y - POINT_CLEAR, bottom: at.y + POINT_CLEAR }));
  /** The first of these places where the label is whole on the screen and meets none of `against`, or none. */
  const firstClear = (label: Label, spots: readonly { readonly x: number; readonly y: number }[], against: readonly Box[]): Label | undefined => {
    for (const spot of spots) {
      const moved = { ...label, x: spot.x, y: spot.y };
      const box = boxOf(moved, state.measure);
      if (whole(box) && !against.some((other) => meets(box, other))) return moved;
    }
    return undefined;
  };
  // Why a line is drawn: those asked first, each where it covers no app's point and no name; or, with no such place, only said when pointed at.
  const lines = searching ? [] : [...(state.lines ?? [])].sort((p, q) => Number(q.asked) - Number(p.asked));
  const why: Label[] = [];
  for (const one of lines) {
    const label: Label = { key: `line:${one.key}`, kind: "line", text: one.text, space: one.space, line: one.line ?? one.key, x: one.x, y: one.y };
    const spots = [{ x: one.x, y: one.y }, ...(one.along ?? [])].flatMap((at) => LINE_STEPS.map((dy) => ({ x: at.x, y: at.y + dy })));
    const clear = firstClear(label, spots, [...placed, ...points]);
    if (!clear) continue;
    placed.push(boxOf(clear, state.measure));
    why.push(clear);
  }
  // The kinds inside an app: the chosen app's first, each where its records gather or just above or below, over no other word; else not shown.
  const kindsShown: Label[] = [];
  for (const kind of [...kinds].sort((p, q) => Number(focusKinds.has(q.key)) - Number(focusKinds.has(p.key)))) {
    const clear = firstClear(kind, KIND_STEPS.map((dy) => ({ x: kind.x, y: kind.y + dy })), placed);
    if (!clear) continue;
    placed.push(boxOf(clear, state.measure));
    kindsShown.push(clear);
  }
  const apps = [...named, ...why];
  // A space's name last, where no app's label and no kind's stands, whole inside what the panels leave; none while inside an app or searching.
  const spaces: Label[] = [];
  const inset = view.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const clear = (box: Box) => box.left >= inset.left && box.right <= view.width - inset.right && box.top >= inset.top && box.bottom <= view.height - inset.bottom;
  if (!searching && !state.selected.app) {
    const taken = [...apps, ...kindsShown].map((label) => boxOf(label, state.measure));
    for (const space of layout.spaces) {
      for (const [dx, dz] of SPACE_SPOTS) {
        const seen = project(camera, view, add(space.at, vec(space.radius * dx, 0, space.radius * dz)));
        if (!onScreen(seen, view)) continue;
        const label: Label = { key: `space:${space.space}`, kind: "space", text: space.space, space: space.space, x: seen.x, y: seen.y };
        const box = boxOf(label, state.measure);
        if (!clear(box) || taken.some((other) => meets(box, other))) continue;
        taken.push(box);
        spaces.push(label);
        break;
      }
    }
  }
  return [...spaces, ...apps, ...kindsShown];
}

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const meets = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** How wide a label is where it is not measured: its longer line at about seven pixels a letter (a space's capitals, spaced, at nine). */
function widthOf(label: Label): number {
  if (label.kind === "space") return label.text.length * 9 + 16;
  if (label.kind === "kind") return (label.text.length + (label.sub?.length ?? 0) + 1) * 6.5 + 8;
  if (label.kind === "line") return label.text.length * 6.5 + 16;
  return Math.max(label.text.length, label.sub?.length ?? 0) * 7 + 18;
}

/**
 * WHERE A LABEL STANDS ON THE SCREEN: an app's beside its app, on its right
 * or its left; a space's and a kind's centered where they stand. As tall as
 * its lines, with a little room.
 */
export function boxOf(label: Label, measure?: (label: Label) => number | undefined): Box {
  const width = measure?.(label) ?? widthOf(label);
  if (label.kind === "space" || label.kind === "kind" || label.kind === "line") return { left: label.x - width / 2, right: label.x + width / 2, top: label.y - 10, bottom: label.y + 10 };
  const half = label.sub ? 19 : 12;
  return label.side === "left" ? { left: label.x - 8 - width, right: label.x, top: label.y - half, bottom: label.y + half } : { left: label.x, right: label.x + 8 + width, top: label.y - half, bottom: label.y + half };
}

/**
 * NO NAME OVER ANOTHER. The names asked for (an app pointed at or chosen, a
 * line's ends, a search's matches) are few: one that would cover another
 * steps down until it covers none, so each is named. A name shown only for
 * room stands beside its app, on its right or its left, where it covers
 * nothing and is whole inside what the panels leave, or is not shown: it
 * never steps away from its app.
 */
function apart(asked: readonly Label[], roomy: readonly Label[], view: Viewport, measure?: (label: Label) => number | undefined): Label[] {
  const placed: Box[] = [];
  const out: Label[] = [];
  for (const label of asked) {
    let moved = label;
    for (let step = 0; step < 8; step++) {
      const box = boxOf(moved, measure);
      const clash = placed.find((other) => meets(box, other));
      if (!clash) break;
      moved = { ...label, y: moved.y + (clash.bottom - box.top) };
    }
    placed.push(boxOf(moved, measure));
    out.push(moved);
  }
  const inset = view.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const whole = (box: Box) => box.left >= inset.left && box.right <= view.width - inset.right && box.top >= inset.top && box.bottom <= view.height - inset.bottom;
  for (const label of roomy) {
    if (out.some((one) => one.key === label.key)) continue;
    const beside = [label, { ...label, side: "left" as const }].find((one) => {
      const box = boxOf(one, measure);
      return whole(box) && !placed.some((other) => meets(box, other));
    });
    if (!beside) continue;
    placed.push(boxOf(beside, measure));
    out.push(beside);
  }
  return out;
}
