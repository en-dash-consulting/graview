import { cityExtent, cityMap, sideFor } from "@graview/core/city";
import type { AnySchema } from "@graview/core";
import type { AppAddress, AppCloud, DescribedApp, UniverseDescription } from "@graview/hub/runtime";
import { add, distance, scale, sub, vec, type Vec3 } from "./camera.js";

/*
 * WHERE EVERYTHING STANDS IN THE GRAVERSE (Graview HQ feature:f-graverse-page).
 *
 * A pure, deterministic function of the universe's description: the same
 * description gives the same places, whatever order it lists them in, so a
 * person who comes back finds things where they were. Nothing here draws
 * and nothing imports a drawing library: `./space` draws what this says,
 * and the plain page reads it too.
 *
 * Spaces are faint grounds; the apps of a space are packed on its ground by
 * size (the cube root of the records the seat sees), biggest first, as near
 * the middle as each fits, with no ring and no grid. Spaces whose apps keep
 * the same kinds drift nearer each other. Inside an app, its kinds stand
 * where the app's own city map puts them (`cityMap` from
 * `@graview/core/city`): kinds that share edges side by side, read from the
 * declaration alone, lifted from the map's plane into the app's disc.
 */

export interface PlacedApp {
  readonly address: AppAddress;
  readonly name: string;
  readonly space: string;
  /** Its middle, on the ground. */
  readonly at: Vec3;
  readonly radius: number;
  /** 0.16 to 1: how lately it changed, on a log scale, so last week and last year are told apart. */
  readonly brightness: number;
  /** The records this seat sees, when its facts were asked. */
  readonly records: number;
  /** When it last changed, of what this seat sees, when that is known. */
  readonly changed?: string;
  /** Whether a question can be carried to it now. */
  readonly readable: boolean;
}

export interface PlacedSpace {
  readonly space: string;
  readonly at: Vec3;
  readonly radius: number;
  readonly apps: readonly AppAddress[];
  readonly brightness: number;
  /** When the latest of its apps changed, when that is known. */
  readonly changed?: string;
}

export interface UniverseLayout {
  readonly spaces: readonly PlacedSpace[];
  readonly apps: readonly PlacedApp[];
  /** The middle of everything, and how far its edge reaches from there. */
  readonly center: Vec3;
  readonly extent: number;
}

/** A kind's cluster inside an app: where it stands from the app's middle, and how far its records spread. */
export interface PlacedKind {
  readonly kind: string;
  readonly noun: string;
  readonly plural: string;
  readonly count: number;
  readonly at: Vec3;
  readonly spread: number;
}

const DAY = 86_400_000;
/** The dimmest an app ever is: one untouched for years is still seen. */
export const DIMMEST = 0.16;
/** Room between two apps of a space, and between two spaces. */
const APP_GAP = 46;
const SPACE_GAP = 150;

/** FNV-1a, to a fraction: the seed every placement starts from. */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** A seeded sequence of fractions (mulberry32): the same seed, the same sequence. */
export function seeded(seed: number): () => number {
  let a = Math.floor(seed * 4294967296) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));

/** How bright an app is for when it last changed: a log of the days since, never under `DIMMEST`. */
export function brightnessOf(changed: string | undefined, today: string): number {
  if (!changed) return DIMMEST;
  const days = Math.max(0, (Date.parse(today) - Date.parse(changed)) / DAY);
  if (!Number.isFinite(days)) return DIMMEST;
  return clamp(1 - Math.log(1 + days) / Math.log(1 + 150), DIMMEST, 1);
}

/** The records a seat sees in an app, from its facts. */
export const recordsOf = (app: DescribedApp): number => Object.values(app.facts?.counts ?? {}).reduce((sum, n) => sum + n, 0);

/** An app's radius for its records: the cube root, so a hundred times the records is not a hundred times the ground. */
export const radiusFor = (records: number): number => (records > 0 ? 14 * Math.cbrt(records) + 18 : 26);

interface Packed {
  readonly key: string;
  readonly radius: number;
  at: Vec3;
}

/**
 * PACK ROUND THINGS ON THE GROUND: the biggest first, each as near the
 * middle as it fits beside those already down, tried at seeded places so
 * the same things land the same way. Answers the radius they reach.
 */
function pack(items: Packed[], seed: number, gap: number): number {
  const rand = seeded(seed);
  const placed: Packed[] = [];
  for (const item of [...items].sort((a, b) => b.radius - a.radius || (a.key < b.key ? -1 : 1))) {
    if (placed.length === 0) {
      item.at = vec(0, 0, 0);
      placed.push(item);
      continue;
    }
    const reach = placed.reduce((most, one) => Math.max(most, Math.hypot(one.at.x, one.at.z) + one.radius), 0) + item.radius + gap;
    let best: Vec3 | undefined;
    let nearest = Infinity;
    for (let k = 0; k < 360; k++) {
      const angle = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * reach;
      const at = vec(Math.cos(angle) * r, 0, Math.sin(angle) * r);
      if (!placed.every((one) => distance(one.at, at) >= one.radius + item.radius + gap)) continue;
      const score = Math.hypot(at.x, at.z) * (0.85 + rand() * 0.3);
      if (score < nearest) {
        nearest = score;
        best = at;
      }
    }
    item.at = best ?? vec(reach, 0, 0);
    placed.push(item);
  }
  return placed.reduce((most, one) => Math.max(most, Math.hypot(one.at.x, one.at.z) + one.radius), 0);
}

/** How strongly two spaces are related: the kinds their apps keep in common, and records that look the same. */
function kinship(description: Pick<UniverseDescription, "apps" | "overlap">): Map<string, number> {
  const spaceOf = new Map(description.apps.map((one) => [one.app.address, one.app.space]));
  const pull = new Map<string, number>();
  for (const overlap of description.overlap) {
    const a = spaceOf.get(overlap.apps[0]);
    const b = spaceOf.get(overlap.apps[1]);
    if (!a || !b || a === b) continue;
    const key = a < b ? `${a}\n${b}` : `${b}\n${a}`;
    const weight = (overlap.records === "nearly-the-same" ? 2 : overlap.records === "possibly-the-same" ? 1 : 0) + overlap.kinds.length * 0.25;
    pull.set(key, Math.min(3, (pull.get(key) ?? 0) + weight));
  }
  return pull;
}

/**
 * THE UNIVERSE'S LAYOUT: every space and every app the description names,
 * placed. Apps are read in address order and spaces in name order, so the
 * order an answer listed them in changes nothing.
 */
export function universeLayout(description: Pick<UniverseDescription, "apps" | "overlap">, options: { readonly today?: string } = {}): UniverseLayout {
  const today = options.today ?? new Date().toISOString();
  const apps = [...description.apps].sort((a, b) => (a.app.address < b.app.address ? -1 : a.app.address > b.app.address ? 1 : 0));
  const bySpace = new Map<string, DescribedApp[]>();
  for (const one of apps) (bySpace.get(one.app.space) ?? bySpace.set(one.app.space, []).get(one.app.space)!).push(one);
  const names = [...bySpace.keys()].sort();

  // Each space's apps on its own ground, from the space's own seed.
  const local = new Map<AppAddress, Packed>();
  const spaces: Packed[] = [];
  for (const space of names) {
    const items = bySpace.get(space)!.map((one): Packed => ({ key: one.app.address, radius: radiusFor(recordsOf(one)), at: vec(0, 0, 0) }));
    for (const item of items) local.set(item.key as AppAddress, item);
    const reach = pack(items, hashOf(`space:${space}`), APP_GAP);
    spaces.push({ key: space, radius: reach + 40, at: vec(0, 0, 0) });
  }

  // The spaces packed together, then related ones drawn nearer, a fixed number of steps.
  pack(spaces, hashOf(`universe:${names.join(",")}`), SPACE_GAP);
  const pull = kinship(description);
  const index = new Map(spaces.map((one, i) => [one.key, i]));
  for (let step = 0; step < 400; step++) {
    const cool = 1 - step / 400;
    for (const [key, weight] of [...pull].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const [a, b] = key.split("\n").map((name) => spaces[index.get(name)!]!);
      const apart = sub(b!.at, a!.at);
      const now = Math.hypot(apart.x, apart.z);
      const want = a!.radius + b!.radius + SPACE_GAP;
      if (now > want) {
        const move = scale(apart, ((now - want) / now) * 0.03 * weight * cool);
        a!.at = add(a!.at, move);
        b!.at = sub(b!.at, move);
      }
    }
    for (let i = 0; i < spaces.length; i++) {
      for (let j = i + 1; j < spaces.length; j++) {
        const a = spaces[i]!;
        const b = spaces[j]!;
        const apart = sub(b.at, a.at);
        const now = Math.hypot(apart.x, apart.z) || 1;
        const least = a.radius + b.radius + SPACE_GAP;
        if (now < least) {
          const move = scale(apart.x === 0 && apart.z === 0 ? vec(1, 0, 0) : apart, (least - now) / now / 2);
          a.at = sub(a.at, move);
          b.at = add(b.at, move);
        }
      }
    }
  }

  const placedSpaces: PlacedSpace[] = [];
  const placedApps: PlacedApp[] = [];
  for (const space of spaces) {
    const members = bySpace.get(space.key)!;
    const brightness: number[] = [];
    let latest: string | undefined;
    for (const one of members) {
      const item = local.get(one.app.address)!;
      const changed = one.facts?.changed ?? one.changed;
      const bright = brightnessOf(changed, today);
      brightness.push(bright);
      if (changed && (!latest || changed > latest)) latest = changed;
      placedApps.push({
        address: one.app.address,
        name: one.app.name,
        space: one.app.space,
        at: add(space.at, item.at),
        radius: item.radius,
        brightness: bright,
        records: recordsOf(one),
        ...(changed ? { changed } : {}),
        readable: one.state === "ready" || one.state === "seed-only",
      });
    }
    placedSpaces.push({ space: space.key, at: space.at, radius: space.radius, apps: members.map((one) => one.app.address), brightness: Math.max(DIMMEST, ...brightness), ...(latest ? { changed: latest } : {}) });
  }
  // The middle of everything is the middle of its bounds; the extent is the farthest edge from there.
  let low = vec(Infinity, 0, Infinity);
  let high = vec(-Infinity, 0, -Infinity);
  for (const space of placedSpaces) {
    low = vec(Math.min(low.x, space.at.x - space.radius), 0, Math.min(low.z, space.at.z - space.radius));
    high = vec(Math.max(high.x, space.at.x + space.radius), 0, Math.max(high.z, space.at.z + space.radius));
  }
  const center = placedSpaces.length > 0 ? scale(add(low, high), 0.5) : vec(0, 0, 0);
  const extent = placedSpaces.reduce((most, space) => Math.max(most, distance(space.at, center) + space.radius), 100);
  return { spaces: placedSpaces, apps: placedApps, center, extent };
}

/**
 * THE SPACE THE PAGE OPENS ON: the one whose apps changed most lately, as
 * the index lists spaces (most recent first, then by name), so the first
 * view and the first line of the index are the same space.
 */
export function mostRecentSpace(layout: Pick<UniverseLayout, "spaces">): PlacedSpace | undefined {
  return [...layout.spaces].sort((a, b) => (b.changed ?? "").localeCompare(a.changed ?? "") || a.space.localeCompare(b.space))[0];
}

/** The kinds of an app as the city map reads them: the shape's kinds and their relations, as a schema the map can walk. */
function mapSchema(kinds: readonly { readonly kind: string; readonly relations?: readonly { readonly name: string; readonly to: readonly string[] }[] }[]): AnySchema {
  const byKind = new Map(kinds.map((one) => [one.kind, one]));
  return {
    kinds: kinds.map((one) => one.kind),
    tryDefinition: (kind: string) => {
      const one = byKind.get(kind);
      return one ? { edges: Object.fromEntries((one.relations ?? []).map((relation) => [relation.name, { to: relation.to }])) } : undefined;
    },
  } as unknown as AnySchema;
}

/**
 * WHERE AN APP'S KINDS STAND INSIDE IT: the app's city map, from its shape
 * (its declaration's kinds and relations, the framework's own kinds left
 * out), scaled into the app's disc and lifted to a height seeded by the
 * kind, so the same app always looks the same. A kind's records spread by
 * the block the city gives its count.
 */
export function kindPlaces(app: Pick<DescribedApp, "app" | "shape">, cloud: Pick<AppCloud, "kinds">, radius: number): PlacedKind[] {
  const shaped = new Map((app.shape?.kinds ?? []).filter((kind) => !kind.supplied).map((kind) => [kind.kind, kind]));
  const counted = cloud.kinds.filter((one) => shaped.size === 0 || shaped.has(one.kind));
  if (counted.length === 0) return [];
  const kinds = counted.map((one) => ({ kind: one.kind, relations: shaped.get(one.kind)?.relations ?? [] }));
  const counts = Object.fromEntries(counted.map((one) => [one.kind, one.count]));
  const map = cityMap(mapSchema(kinds), { counts });
  const box = cityExtent(map);
  const across = Math.max(box.maxCol - box.minCol, box.maxRow - box.minRow, 1);
  const middle = { col: (box.minCol + box.maxCol) / 2, row: (box.minRow + box.maxRow) / 2 };
  const fit = counted.length === 1 ? 0 : (radius * 1.1) / across;
  return counted.map((one) => {
    const plot = map.get(one.kind);
    const shape = shaped.get(one.kind);
    const side = plot?.side ?? sideFor(one.count);
    const lift = (hashOf(`${app.app.address}#${one.kind}`) - 0.5) * radius * 0.3;
    return {
      kind: one.kind,
      noun: shape?.noun ?? one.kind,
      plural: shape?.plural ?? one.kind,
      count: one.count,
      at: plot ? vec((plot.col + side / 2 - middle.col) * fit, lift, (plot.row + side / 2 - middle.row) * fit) : vec(0, lift, 0),
      spread: counted.length === 1 ? radius * 0.4 : Math.max(radius * 0.08, Math.min(radius * 0.32, fit * side * 0.45)),
    };
  });
}

/**
 * WHERE EACH RECORD OF AN APP'S CLOUD STANDS, from the app's middle: about
 * its kind's place, at an offset seeded by its own id, so a record is where
 * it was however many came with it.
 */
export function recordPlaces(app: AppAddress, cloud: AppCloud, kinds: readonly PlacedKind[]): Vec3[] {
  const byKind = new Map(kinds.map((one) => [one.kind, one]));
  return cloud.points.map((point) => {
    const kind = byKind.get(cloud.kinds[point.k]?.kind ?? "");
    if (!kind) return vec(0, 0, 0);
    const rand = seeded(hashOf(`${app}#${point.id}`));
    // A normal spread (Box–Muller), squashed toward the ground so a kind reads as a district, not a ball.
    const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(Math.PI * 2 * rand());
    return add(kind.at, vec(normal() * kind.spread, normal() * kind.spread * 0.35, normal() * kind.spread));
  });
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpAt = (a: Vec3, b: Vec3, t: number): Vec3 => vec(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

/**
 * ONE LAYOUT BECOMING ANOTHER (Graview HQ feature:f-graverse-legible): what
 * stands in both slides from where it stood to where it goes, `t` of the
 * way, so a universe drawn from a first answer (or from what this browser
 * kept) moves into the place the whole answer gives it, the same lights
 * throughout. What is only in `to` stands at its place from the first.
 */
export function between(from: UniverseLayout, to: UniverseLayout, t: number): UniverseLayout {
  if (t >= 1) return to;
  const apps = new Map(from.apps.map((one) => [one.address, one]));
  const spaces = new Map(from.spaces.map((one) => [one.space, one]));
  return {
    spaces: to.spaces.map((one) => {
      const was = spaces.get(one.space);
      return was ? { ...one, at: lerpAt(was.at, one.at, t), radius: lerp(was.radius, one.radius, t), brightness: lerp(was.brightness, one.brightness, t) } : one;
    }),
    apps: to.apps.map((one) => {
      const was = apps.get(one.address);
      return was ? { ...one, at: lerpAt(was.at, one.at, t), radius: lerp(was.radius, one.radius, t), brightness: lerp(was.brightness, one.brightness, t) } : one;
    }),
    center: lerpAt(from.center, to.center, t),
    extent: lerp(from.extent, to.extent, t),
  };
}

/** Whether two layouts put everything in the same place: one answer that moved nothing is not drawn again. */
export function samePlaces(a: UniverseLayout, b: UniverseLayout): boolean {
  if (a.apps.length !== b.apps.length || a.spaces.length !== b.spaces.length) return false;
  const near = (p: Vec3, q: Vec3) => Math.abs(p.x - q.x) + Math.abs(p.z - q.z) < 0.01;
  const apps = new Map(a.apps.map((one) => [one.address, one]));
  return b.apps.every((one) => {
    const was = apps.get(one.address);
    return !!was && near(was.at, one.at) && Math.abs(was.radius - one.radius) < 0.01 && Math.abs(was.brightness - one.brightness) < 0.01;
  });
}
