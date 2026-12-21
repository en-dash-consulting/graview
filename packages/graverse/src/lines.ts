import type { AppAddress, DescribedApp, SeenShape, UniverseDescription } from "@graview/hub/runtime";

/*
 * WHAT A LINE BETWEEN TWO APPS JOINS, AND WHY (Graview HQ
 * feature:f-graverse-legible). A pure reading of the universe's
 * description, which the hub already said under the seat's sight: the
 * overlap it found (records that look the same, kinds both apps keep) and
 * the relations an app's shape declares to another app's kinds. A line is
 * drawn only for a reason said here, each reason names both apps as the page
 * names them, and a kind is named only where the seat's shape of that app
 * shows it. A pair with nothing it may say is no line at all.
 */

export interface LineReason {
  readonly about: "same-records" | "links" | "shared-kinds";
  /** The reason in a sentence: "Our Fair Deal and Fair Deal hold nearly the same records". */
  readonly said: string;
  /** The reason in a few words, as the drawing writes it on the line. */
  readonly short: string;
}

export interface Connection {
  /** The two addresses, in order, as one key. */
  readonly key: string;
  readonly a: AppAddress;
  readonly b: AppAddress;
  readonly reasons: readonly LineReason[];
  /** Every reason, said together. */
  readonly said: string;
  /** A find that lays the two apps' records of a kind both keep side by side. */
  readonly compare?: { readonly query: string; readonly said: string };
}

/** Two kinds kept in two apps before the kinds alone draw a line: one shared name is too common to mean the apps belong together. */
export const KINDS_FOR_A_LINE = 2;

const keyOf = (a: AppAddress, b: AppAddress): string => (a < b ? `${a} ${b}` : `${b} ${a}`);
const squeezed = (address: string): string => address.trim().toLowerCase().replace(/\/+$/, "");
const capital = (text: string): string => (text ? text[0]!.toUpperCase() + text.slice(1) : text);
const listed = (words: readonly string[]): string => (words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** A kind of an app as its seen shape shows it: its plural, or nothing when the seat does not see it there. */
function seenKind(shape: SeenShape | undefined, kind: string): { readonly kind: string; readonly plural: string } | undefined {
  const wanted = kind.toLowerCase();
  const found = shape?.kinds.find((one) => !one.supplied && one.kind.toLowerCase() === wanted);
  return found ? { kind: found.kind, plural: found.plural } : undefined;
}

/**
 * EVERY LINE THE UNIVERSE HAS A REASON FOR: one per pair of apps, its
 * reasons in the order they matter (the same records, a link, kinds kept in
 * both). `names` is how the page shows an app when a person chose to see
 * apps by folder.
 */
export function connectionsOf(description: Pick<UniverseDescription, "apps" | "overlap">, names?: ReadonlyMap<AppAddress, string> | null): Connection[] {
  const byAddress = new Map(description.apps.map((one) => [squeezed(one.app.address), one]));
  const nameOf = (app: DescribedApp) => names?.get(app.app.address) ?? app.app.name;
  const found = new Map<string, { a: AppAddress; b: AppAddress; reasons: LineReason[]; compare?: Connection["compare"] }>();
  const add = (a: DescribedApp, b: DescribedApp, reason: LineReason, compare?: Connection["compare"]) => {
    if (a.app.address === b.app.address) return;
    const key = keyOf(a.app.address, b.app.address);
    const one = found.get(key) ?? found.set(key, { a: a.app.address, b: b.app.address, reasons: [] }).get(key)!;
    one.reasons.push(reason);
    if (compare && !one.compare) one.compare = compare;
  };

  for (const overlap of description.overlap) {
    const a = byAddress.get(squeezed(overlap.apps[0]));
    const b = byAddress.get(squeezed(overlap.apps[1]));
    // Both ends must show the seat a shape: an app it holds no seat in is said nothing of.
    if (!a?.shape || !b?.shape) continue;
    const shared = overlap.kinds.flatMap((one) => {
      const ours = seenKind(a.shape, one.kind);
      return ours && seenKind(b.shape, one.kind) ? [ours] : [];
    });
    const compare = shared[0] ? { query: `app:${a.app.address} app:${b.app.address} kind:${shared[0].kind}`, said: `Compare their ${shared[0].plural}` } : undefined;
    // Records that look alike are said only of a kind the seat sees in both.
    if (overlap.records && shared.length > 0) {
      const nearly = overlap.records === "nearly-the-same";
      add(a, b, { about: "same-records", said: `${nameOf(a)} and ${nameOf(b)} ${nearly ? "hold nearly the same records" : "may hold some of the same records"}`, short: nearly ? "nearly the same records" : "some of the same records" }, compare);
    }
    if (shared.length >= KINDS_FOR_A_LINE) {
      const plurals = listed(shared.map((one) => one.plural));
      add(a, b, { about: "shared-kinds", said: `${nameOf(a)} and ${nameOf(b)} both keep ${plurals}`, short: `both keep ${plurals}` }, compare);
    }
  }

  for (const from of description.apps) {
    for (const out of from.shape?.reachesOut ?? []) {
      const to = byAddress.get(squeezed(out.address));
      if (!to?.shape) continue;
      const source = seenKind(from.shape, out.kind);
      const targets = [...new Set(out.kinds)].flatMap((kind) => seenKind(to.shape, kind) ?? []);
      if (!source || targets.length === 0) continue;
      const plurals = listed(targets.map((one) => one.plural));
      add(from, to, { about: "links", said: `${capital(source.plural)} in ${nameOf(from)} link to ${plurals} in ${nameOf(to)}`, short: `${source.plural} → ${plurals}` });
    }
  }

  const order: Record<LineReason["about"], number> = { "same-records": 0, links: 1, "shared-kinds": 2 };
  return [...found.entries()]
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
    .map(([key, one]) => {
      const reasons = [...one.reasons].sort((x, y) => order[x.about] - order[y.about]).filter((reason, i, all) => all.findIndex((other) => other.said === reason.said) === i);
      return { key, a: one.a, b: one.b, reasons, said: `${reasons.map((reason) => reason.said).join(". ")}.`, ...(one.compare ? { compare: one.compare } : {}) };
    });
}

/** The lines a place to start lights: those whose two ends it names. */
export function connectionsLitBy(lines: readonly Connection[], apps: readonly AppAddress[]): Connection[] {
  const named = new Set(apps);
  return lines.filter((line) => named.has(line.a) && named.has(line.b));
}

/** The lines one app stands at an end of. */
export const connectionsOfApp = (lines: readonly Connection[], app: AppAddress): Connection[] => lines.filter((line) => line.a === app || line.b === app);
