import type { AppAddress } from "@graview/hub/runtime";
import { add, distance, positionOf, project, vec, type CameraState, type Viewport } from "./camera.js";
import type { PlacedKind, UniverseLayout } from "./layout.js";

/*
 * WHICH WORDS THE GRAVERSE SHOWS, AND WHERE (Graview HQ feature:f-graverse-page).
 *
 * Quiet at rest: one label per space, nothing else; none once inside an app. An app's name, its
 * count and its kinds come on approach, on pointing or on choosing it.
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
}

/** How near, in app radii, an app must be before its name shows unasked, and before its kinds do. */
export const NAMED_WITHIN = 7;
export const KINDS_WITHIN = 3.2;

const onScreen = (point: { readonly x: number; readonly y: number; readonly depth: number }, view: Viewport, margin = 40): boolean =>
  point.depth > 0 && point.x > -margin && point.x < view.width + margin && point.y > -margin && point.y < view.height + margin;

const counted = (n: number, one: string, many: string): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The labels to show for this camera, in the order they are drawn (spaces first, so an app's name sits over them). */
export function labelsFor(layout: UniverseLayout, camera: CameraState, view: Viewport, state: LabelState): Label[] {
  const out: Label[] = [];
  const eye = positionOf(camera);
  const searching = state.matches !== null;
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
    if (chosen || inSpace || near < NAMED_WITHIN) {
      out.push({ key: `app:${app.address}`, kind: "app", text: state.names?.get(app.address) ?? app.name, sub: app.readable ? counted(app.records, "record", "records") : "cannot be read now", space: app.space, app: app.address, x: seen.x, y: seen.y });
    }
    if (state.selected.app === app.address || near < KINDS_WITHIN) {
      for (const kind of state.kinds.get(app.address) ?? []) {
        const place = project(camera, view, add(app.at, add(kind.at, vec(0, kind.spread * 1.2, 0))));
        if (!onScreen(place, view, 0)) continue;
        out.push({ key: `kind:${app.address}#${kind.kind}`, kind: "kind", text: kind.plural, sub: kind.count.toLocaleString("en-US"), space: app.space, app: app.address, x: place.x, y: place.y });
      }
    }
  }
  return apart(out);
}

/** How wide an app's label is, near enough to keep two apart: its longer line at about seven pixels a letter. */
const widthOf = (label: Label): number => Math.max(label.text.length, label.sub?.length ?? 0) * 7 + 18;
const LINE = 30;

/**
 * NO NAME OVER ANOTHER: an app's label that would cover one already placed
 * steps down a line at a time, so apps close together on the screen are
 * still each named (a search's every match among them).
 */
function apart(labels: Label[]): Label[] {
  const placed: Label[] = [];
  const out: Label[] = [];
  for (const label of labels) {
    if (label.kind !== "app") {
      out.push(label);
      continue;
    }
    let y = label.y;
    for (let step = 0; step < 8; step++) {
      const clash = placed.find((other) => label.x < other.x + widthOf(other) && other.x < label.x + widthOf(label) && Math.abs(other.y - y) < LINE);
      if (!clash) break;
      y = clash.y + LINE;
    }
    const moved = y === label.y ? label : { ...label, y };
    placed.push(moved);
    out.push(moved);
  }
  return out;
}
