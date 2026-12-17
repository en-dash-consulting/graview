import type { AppAddress } from "@graview/hub/runtime";
import { add, distance, framing, positionOf, project, vec, type CameraState, type Viewport } from "./camera.js";
import type { PlacedKind, PlacedSpace, UniverseLayout } from "./layout.js";
import { agoWords } from "./words.js";

/*
 * WHICH WORDS THE GRAVERSE SHOWS, AND WHERE (Graview HQ feature:f-graverse-page).
 *
 * Quiet at rest: one label per space, nothing else; none once inside an app. An app's name, its
 * count and its kinds come on approach, on pointing or on choosing it.
 * Come into a space (the camera over its ground, near enough that it fills
 * what is seen, as the page opens on the space changed most lately) and its
 * apps are named with how lately each changed, the most recent first, as
 * many as there is room for without one name over another.
 * While a search is on it is unmistakable: every app with matches is
 * labeled with its count at any distance, and the rest say nothing. Pure,
 * so the rule a person sees is the rule a test holds.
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
  /** Today, for how lately an app changed: its label says so when this is given. */
  readonly today?: string;
}

export interface Label {
  readonly key: string;
  readonly kind: "space" | "app" | "kind";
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
}

/** How near, in app radii, an app must be before its name shows unasked, and before its kinds do. */
export const NAMED_WITHIN = 7;
export const KINDS_WITHIN = 3.2;
/** How much farther than the camera that frames a space the camera may stand and still be in it. */
export const INSIDE_WITHIN = 1.25;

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

/** The labels to show for this camera, in the order they are drawn (spaces first, so an app's name sits over them). */
export function labelsFor(layout: UniverseLayout, camera: CameraState, view: Viewport, state: LabelState): Label[] {
  const out: Label[] = [];
  /** The names shown only because the camera is in their space: placed where there is room, the most recent first. */
  const roomy: { readonly label: Label; readonly changed: string; readonly short?: Label }[] = [];
  const eye = positionOf(camera);
  const searching = state.matches !== null;
  const inside = searching || state.selected.app ? undefined : insideOf(layout, camera, view);
  const subOf = (app: UniverseLayout["apps"][number]): string =>
    app.readable ? `${counted(app.records, "record", "records")}${state.today && app.changed ? ` · ${agoWords(app.changed, state.today)}` : ""}` : "cannot be read now";
  for (const space of layout.spaces) {
    // Inside an app, its own words are enough: the ground's name returns when the camera steps back.
    if (searching || state.selected.app) continue;
    // Over the space's far edge, so it names the ground and never sits on an app.
    const at = add(space.at, vec(0, 0, -space.radius * 0.92));
    const seen = project(camera, view, at);
    if (!onScreen(seen, view)) continue;
    out.push({ key: `space:${space.space}`, kind: "space", text: space.space, space: space.space, x: seen.x, y: seen.y });
  }
  for (const app of layout.apps) {
    const seen = project(camera, view, app.at);
    if (!onScreen(seen, view)) continue;
    const near = distance(eye, app.at) / app.radius;
    if (searching) {
      const found = state.matches!.get(app.address) ?? 0;
      if (found > 0) out.push({ key: `app:${app.address}`, kind: "app", text: state.names?.get(app.address) ?? app.name, sub: `${found.toLocaleString("en-US")} found`, space: app.space, app: app.address, x: seen.x, y: seen.y, found: true });
      continue;
    }
    const chosen = state.selected.app === app.address || state.pointed?.app === app.address;
    const inSpace = state.selected.space === app.space || state.pointed?.space === app.space;
    const label: Label = { key: `app:${app.address}`, kind: "app", text: state.names?.get(app.address) ?? app.name, sub: subOf(app), space: app.space, app: app.address, x: seen.x, y: seen.y };
    if (chosen || inSpace || near < NAMED_WITHIN) out.push(label);
    // Where a whole line has no room beside it (a phone's narrow strip), how lately it changed is said alone.
    else if (inside?.space === app.space) roomy.push({ label, changed: app.changed ?? "", ...(app.readable && state.today && app.changed ? { short: { ...label, sub: agoWords(app.changed, state.today) } } : {}) });
    if (state.selected.app === app.address || near < KINDS_WITHIN) {
      for (const kind of state.kinds.get(app.address) ?? []) {
        const place = project(camera, view, add(app.at, add(kind.at, vec(0, kind.spread * 1.2, 0))));
        if (!onScreen(place, view, 0)) continue;
        out.push({ key: `kind:${app.address}#${kind.kind}`, kind: "kind", text: kind.plural, sub: kind.count.toLocaleString("en-US"), space: app.space, app: app.address, x: place.x, y: place.y });
      }
    }
  }
  roomy.sort((a, b) => b.changed.localeCompare(a.changed) || a.label.key.localeCompare(b.label.key));
  return apart(out, roomy.map((one) => [one.label, ...(one.short ? [one.short] : [])]), view);
}

/** How wide an app's label is, near enough to keep two apart: its longer line at about seven pixels a letter. */
const widthOf = (label: Label): number => Math.max(label.text.length, label.sub?.length ?? 0) * 7 + 18;
const LINE = 30;
/** Where an app's label stands across the screen: from its app rightward, or leftward when set on its left. */
const spanOf = (label: Label): { readonly left: number; readonly right: number } => (label.side === "left" ? { left: label.x - 8 - widthOf(label), right: label.x } : { left: label.x, right: label.x + 8 + widthOf(label) });

/**
 * NO NAME OVER ANOTHER: an app's label that would cover one already placed
 * steps down a line at a time, so apps close together on the screen are
 * still each named (a search's every match among them). A name shown only
 * for being in the camera's space (`roomy`) is shown where it stands or
 * not at all: it never steps away from its app.
 */
function apart(labels: Label[], roomy: readonly (readonly Label[])[] = [], view?: Viewport): Label[] {
  const placed: Label[] = [];
  const out: Label[] = [];
  const clashes = (label: Label, y: number) => {
    const span = spanOf(label);
    return placed.find((other) => span.left < spanOf(other).right && spanOf(other).left < span.right && Math.abs(other.y - y) < LINE);
  };
  // A space's name, centered where it stands, one line high: a roomy name never covers it.
  const spaces = labels.filter((one) => one.kind === "space").map((one) => ({ left: one.x - (one.text.length * 9 + 16) / 2, right: one.x + (one.text.length * 9 + 16) / 2, y: one.y }));
  const inset = view?.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  // Inside what the panels leave of the screen, whole: a name half under a panel, or cut at the edge, is not shown unasked.
  const seen = (label: Label) => !view || (spanOf(label).left >= inset.left && spanOf(label).right <= view.width - inset.right && label.y - LINE / 2 >= inset.top && label.y + LINE / 2 <= view.height - inset.bottom);
  // Beside its app, on its right, or on its left where the right has no room (an app near the screen's right edge, a phone's narrow strip).
  const fits = (label: Label) => seen(label) && !clashes(label, label.y) && !spaces.some((space) => spanOf(label).left < space.right && space.left < spanOf(label).right && Math.abs(space.y - label.y) < LINE * 0.75);
  for (const ways of roomy) {
    const beside = ways.flatMap((label) => [label, { ...label, side: "left" as const }]).find(fits);
    if (beside) placed.push(beside);
  }
  // The names asked for (chosen, pointed, near) are placed among themselves; the roomy ones are drawn after, where none of them stands.
  const kept = [...placed];
  placed.length = 0;
  for (const label of labels) {
    if (label.kind !== "app") {
      out.push(label);
      continue;
    }
    let y = label.y;
    for (let step = 0; step < 8; step++) {
      const clash = clashes(label, y);
      if (!clash) break;
      y = clash.y + LINE;
    }
    const moved = y === label.y ? label : { ...label, y };
    placed.push(moved);
    out.push(moved);
  }
  // A roomy name an asked-for one now covers gives way to it.
  for (const label of kept) if (!clashes(label, label.y)) out.push(label);
  return out;
}
