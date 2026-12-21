import { squeeze } from "@graview/core/search";
import { admit, askWithin, counted, darkSaid, inOrder, keyOf, named, reachAll, readable, readCursor, seatsIn, writeCursor, type Cursor } from "./fan.js";
import { sketchAgreement } from "./facts.js";
import { shapeSeenBy, type AppShape } from "./shape.js";
import { isRefused, type AppAddress, type AppFacts, type DescribedApp, type Overlap, type Refused, type StartingPoint, type UniverseDescription, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * DESCRIBE THE UNIVERSE (Graview HQ feature:f-universe-catalog-and-find):
 * every app the seat reaches, at once, by its shape trimmed to the seat, and
 * what the seat sees of each now (its facts), asked a bounded number of apps
 * at a time. Apps whose facts were not asked in this call are named, and the
 * cursor asks them next. Nothing of an app outside reach is said.
 */

/** Two seen-label sketches agreeing this much: nearly the same records; this little: possibly. */
const NEARLY = 0.6;
const POSSIBLY = 0.2;
/** A kind kept in two apps shares at least this many field keys before it is called the same kind. */
const SHARED_FIELDS = 2;
const DAY = 86_400_000;

/** WHERE TO START: what in a universe asks for a person's attention, said once for the page and for agents. */
export function startsOf(description: Pick<UniverseDescription, "apps" | "overlap">, today = new Date().toISOString().slice(0, 10)): StartingPoint[] {
  const out: StartingPoint[] = [];
  // Two apps said by the names a person knows them by, never by their addresses.
  const nameOf = (address: AppAddress) => description.apps.find((one) => one.app.address === address)?.app.name ?? address;
  for (const overlap of description.overlap) {
    if (overlap.records === "nearly-the-same") out.push({ about: "near-identical", apps: [...overlap.apps], said: `${nameOf(overlap.apps[0])} and ${nameOf(overlap.apps[1])} hold nearly the same records.` });
  }
  const spacesOf = new Map<string, Set<string>>();
  const appsOf = new Map<string, AppAddress[]>();
  for (const app of description.apps) {
    for (const kind of app.shape?.kinds ?? []) {
      if (kind.supplied) continue;
      (spacesOf.get(kind.kind) ?? spacesOf.set(kind.kind, new Set()).get(kind.kind)!).add(app.app.space);
      (appsOf.get(kind.kind) ?? appsOf.set(kind.kind, []).get(kind.kind)!).push(app.app.address);
    }
  }
  for (const [kind, spaces] of spacesOf) if (spaces.size > 1) out.push({ about: "kind-in-several-spaces", apps: appsOf.get(kind)!, said: `“${kind}” is kept in ${counted(spaces.size, "space")}: ${[...spaces].sort().join(", ")}.` });
  for (const app of description.apps) {
    const facts = app.host.kind === "local" ? app.host.git : undefined;
    if (facts && facts.uncommitted > 0) out.push({ about: "uncommitted", apps: [app.app.address], said: `${app.app.name} has ${counted(facts.uncommitted, "uncommitted change")}.` });
    if (app.facts && app.facts.unlinked > 0.8 && Object.values(app.facts.counts).reduce((n, c) => n + c, 0) >= 5) out.push({ about: "mostly-unlinked", apps: [app.app.address], said: `Most of ${app.app.name}'s records are tied to nothing.` });
    const changed = app.facts?.changed ?? app.changed;
    if (changed && Date.parse(today) - Date.parse(changed) > 30 * DAY) out.push({ about: "untouched", apps: [app.app.address], said: `${app.app.name} has not changed in over 30 days.` });
    if (app.state !== "ready" && app.state !== "seed-only") out.push({ about: "unreadable", apps: [app.app.address], said: app.said ?? `${app.app.name} cannot be read now.` });
  }
  return out;
}

/** Kinds two seen shapes both keep, by name, sharing at least two field keys; the framework's own kinds never count. */
function sharedKinds(a: NonNullable<DescribedApp["shape"]>, b: NonNullable<DescribedApp["shape"]>): Overlap["kinds"] {
  const out: { kind: string; fields: string[] }[] = [];
  for (const kind of a.kinds) {
    if (kind.supplied) continue;
    const other = b.kinds.find((k) => !k.supplied && squeeze(k.kind) === squeeze(kind.kind));
    if (!other) continue;
    const fields = kind.fields.map((f) => f.key).filter((key) => other.fields.some((f) => f.key === key));
    if (fields.length >= SHARED_FIELDS) out.push({ kind: kind.kind, fields });
  }
  return out;
}

/** Where apps overlap: a kind kept in both (never a name alone), and records that look the same from the sketches. */
export function overlapOf(apps: readonly DescribedApp[], sketches: ReadonlyMap<AppAddress, readonly number[]>): Overlap[] {
  const out: Overlap[] = [];
  for (let i = 0; i < apps.length; i++) {
    for (let j = i + 1; j < apps.length; j++) {
      const a = apps[i]!;
      const b = apps[j]!;
      if (!a.shape || !b.shape) continue;
      const kinds = sharedKinds(a.shape, b.shape);
      const sa = sketches.get(a.app.address);
      const sb = sketches.get(b.app.address);
      const agreement = sa && sb && kinds.length > 0 ? sketchAgreement(sa, sb) : 0;
      const records = agreement >= NEARLY ? "nearly-the-same" : agreement >= POSSIBLY ? "possibly-the-same" : undefined;
      if (kinds.length === 0) continue;
      out.push({ apps: [a.app.address, b.app.address], kinds, ...(records ? { records } : {}) });
    }
  }
  return out;
}

export interface DescribeOptions {
  /** Only this space's apps. */
  readonly space?: string;
  /** The cursor a previous describe left: the apps whose facts are still to ask. */
  readonly after?: string;
}

export async function describeUniverse<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, options: DescribeOptions = {}): Promise<UniverseDescription | Refused> {
  const admitted = await admit(host, seat, "describe");
  if (isRefused(admitted)) return admitted;
  const limits = admitted.limits;
  const q = `describe:${options.space ?? ""}`;
  const cursor = readCursor(options.after, q);
  if (isRefused(cursor)) return cursor;
  const reached = (await reachAll(host, seat)).filter((app) => options.space === undefined || squeeze(app.space) === squeeze(options.space.replace(/^@/, "")));
  const open = reached.filter(readable);
  const seats = await seatsIn(host, seat, open, limits.concurrent);
  const kept = await host.shapes(open).catch(() => new Map<AppAddress, AppShape>());

  // Shapes at once, each trimmed to the seat held there.
  const described = new Map<AppAddress, DescribedApp>();
  for (const app of reached) {
    const principal = seats.get(app.address);
    const shape = kept.get(app.address);
    described.set(app.address, {
      app: named(app),
      state: app.state,
      ...(app.state !== "ready" && app.state !== "seed-only" ? { said: darkSaid(app) } : app.said ? { said: app.said } : {}),
      ...(app.changed ? { changed: app.changed } : {}),
      host: app.host,
      ...(principal && !isRefused(principal) && shape ? { shape: shapeSeenBy(shape, principal) } : {}),
      ...(principal && isRefused(principal) ? { refused: principal.refused } : {}),
    });
  }

  // Facts a bounded number of apps at a time: the most recent first, the cursor's slow ones before them.
  const done = new Set(cursor?.done ?? []);
  const wanting = inOrder(
    open.filter((app) => !done.has(keyOf(app)) && !isRefused(seats.get(app.address)!)),
    cursor,
  );
  const now = wanting.slice(0, limits.appsPerCall);
  const deadline = Date.now() + limits.callMs;
  const sketches = new Map<AppAddress, readonly number[]>();
  const slow: UniverseDescription["slow"][number][] = [];
  const slowKeys: string[] = [];
  const answered = new Set(cursor?.done ?? []);
  let next = 0;
  const worker = async () => {
    while (next < now.length && Date.now() < deadline) {
      const app = now[next++]!;
      const got = await askWithin(host, seat, app, seats.get(app.address) as never, { q: "facts", budget: limits.questionBudget }, Math.min(limits.perAppMs, deadline - Date.now()));
      if ("slow" in got) {
        slow.push({ address: app.address, name: app.name, afterMs: got.afterMs });
        slowKeys.push(keyOf(app));
        continue;
      }
      answered.add(keyOf(app));
      const was = described.get(app.address)!;
      if ("refused" in got) {
        described.set(app.address, { ...was, refused: got.refused });
        continue;
      }
      const { sketch, ...facts } = got.answer as AppFacts;
      sketches.set(app.address, sketch);
      described.set(app.address, { ...was, facts });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limits.concurrent, now.length)) }, worker));
  const noFactsYet = open.filter((app) => !answered.has(keyOf(app)) && !isRefused(seats.get(app.address)!)).map((app) => app.address);
  const nextCursor: Cursor = { q, done: [...answered], slow: slowKeys, partial: {} };

  const apps = [...described.values()];
  const overlap = overlapOf(apps, sketches);
  const spaces = [...new Set(apps.map((one) => one.app.space))].sort().map((space) => ({ space, apps: apps.filter((one) => one.app.space === space).length }));
  const withFacts = apps.filter((one) => one.facts).length;
  const said = `${counted(apps.length, "app")} in ${counted(spaces.length, "space")}${apps.length > 0 ? `; what this seat sees now, for ${withFacts} of them` : ""}${noFactsYet.length > 0 ? `; ${noFactsYet.length} not yet asked (the cursor asks them next)` : ""}${slow.length > 0 ? `; ${counted(slow.length, "app")} slow` : ""}.`;
  return {
    apps,
    spaces,
    overlap,
    starts: startsOf({ apps, overlap }),
    noFactsYet,
    slow,
    ...(noFactsYet.length > 0 ? { next: writeCursor(nextCursor) } : {}),
    said,
  };
}
