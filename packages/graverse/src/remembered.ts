import type { DescribedApp, UniverseDescription } from "@graview/hub/runtime";

/*
 * THE UNIVERSE THIS BROWSER LAST DREW (Graview HQ feature:f-graverse-legible),
 * kept for one seat under the name its host gives, so the next visit draws
 * it at once and reconciles it with the hub's answer as that arrives. Only
 * what the drawing and the index stand on is kept: each app, its counts and
 * when it changed, the kinds its shape shows the seat, and what apps share.
 * No record of any app is kept, and a seat the host refuses forgets it.
 */

/** Where in this browser's storage a seat's universe is kept: `<key>:<seat>`. */
export const REMEMBERED_KEY = "graverse:universe";
/** The most a kept universe takes of this browser's storage; one larger is not kept. */
const MOST_BYTES = 1_500_000;
const VERSION = 1;

interface Kept {
  readonly v: number;
  readonly at: string;
  readonly description: Pick<UniverseDescription, "apps" | "overlap" | "starts">;
}

/** An app as it is kept: its shape trimmed to the kinds, their words and relations, and what it reaches out to. */
function trimmed(app: DescribedApp): DescribedApp {
  const shape = app.shape;
  return {
    ...app,
    ...(shape
      ? {
          shape: {
            ...shape,
            kinds: shape.kinds.map((kind) => ({ ...kind, fields: [], dates: [] })),
            acts: [],
            places: [],
          } as DescribedApp["shape"],
        }
      : {}),
  };
}

const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** The universe kept for this seat, or nothing: one kept by another version of the page, or unreadable, is nothing. */
export function rememberedUniverse(seat: string): Kept["description"] | null {
  try {
    const raw = storage()?.getItem(`${REMEMBERED_KEY}:${seat}`);
    if (!raw) return null;
    const kept = JSON.parse(raw) as Kept;
    return kept.v === VERSION && Array.isArray(kept.description?.apps) ? kept.description : null;
  } catch {
    return null;
  }
}

/** Keeps the universe as described whole for this seat; a browser that keeps nothing, or one too full, keeps nothing. */
export function rememberUniverse(seat: string, description: Pick<UniverseDescription, "apps" | "overlap" | "starts">, at: string): void {
  try {
    const kept: Kept = { v: VERSION, at, description: { apps: description.apps.map(trimmed), overlap: description.overlap, starts: description.starts } };
    const text = JSON.stringify(kept);
    if (text.length > MOST_BYTES) return forgetUniverse(seat);
    storage()?.setItem(`${REMEMBERED_KEY}:${seat}`, text);
  } catch {
    // Full, or kept from this page: the next visit asks the hub, as a first one does.
  }
}

export function forgetUniverse(seat: string): void {
  try {
    storage()?.removeItem(`${REMEMBERED_KEY}:${seat}`);
  } catch {
    // Nothing kept, nothing to forget.
  }
}
