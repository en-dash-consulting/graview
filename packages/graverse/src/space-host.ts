import type { AppAddress, AppCloud, Refused, UniverseDescription, UniverseHit } from "@graview/hub/runtime";
import type { CameraState, Viewport } from "./camera.js";
import type { UniverseLayout } from "./layout.js";
import type { Connection } from "./lines.js";

/*
 * WHAT THE PAGE AND ITS DRAWING SAY TO EACH OTHER. The page owns the state
 * (what is chosen, the search, the clouds asked); the drawing reads it, and
 * says back what a person chose or opened in it. Types only, so the page
 * names the drawing without loading it.
 */

/** What is chosen: a space, an app in it, a record in that; or a line between two apps, by its key. */
export interface Chosen {
  readonly space?: string;
  readonly app?: AppAddress;
  readonly record?: { readonly id: string; readonly label: string; readonly kind: string; readonly url: string; readonly at?: string };
  readonly line?: string;
}

export interface SpaceView {
  readonly layout: UniverseLayout;
  readonly description: UniverseDescription;
  readonly chosen: Chosen;
  /** Matches per app while a search is on; null when none is. */
  readonly matches: ReadonlyMap<AppAddress, number> | null;
  readonly hits: ReadonlyMap<AppAddress, readonly UniverseHit[]>;
  readonly clouds: ReadonlyMap<AppAddress, AppCloud | Refused | "asking">;
  /** The name each app is shown by when a person chose to see apps by folder; null while they are shown by their own names. */
  readonly names?: ReadonlyMap<AppAddress, string> | null;
  /** Today, for how lately things changed: now unless the page was told. */
  readonly today?: string;
  /** Every line the universe has a reason for (Graview HQ feature:f-graverse-legible): only these are drawn. */
  readonly lines: readonly Connection[];
  /** The apps the index lights while a person points at or focuses a place to start or a line: the lines between them show. */
  readonly lit: readonly AppAddress[] | null;
}

export interface SpaceHost {
  view(): SpaceView;
  /** A person chose something in the drawing. */
  choose(next: Chosen): void;
  /** A person opened something in the drawing: go there. */
  open(url: string): void;
  /** The camera came near an app: ask for its records. */
  ask(app: AppAddress): void;
  reducedMotion(): boolean;
  /** What the page's panels cover at each edge now: the drawing is centered in what is left. */
  inset(): NonNullable<Viewport["inset"]>;
  /** A record of an app's cloud, as the page chooses it. */
  recordOf(app: AppAddress, point: AppCloud["points"][number]): Chosen["record"] | null;
}

export interface Space {
  /** The state changed: draw it again. */
  changed(): void;
  /** Glide to what is chosen (or everything). */
  frame(chosen: Chosen): void;
  /** The universe laid out again (more of it described, apps added or gone): what stands in both slides to its new place. */
  relayout(layout: UniverseLayout): void;
  camera(): CameraState;
  destroy(): void;
}
