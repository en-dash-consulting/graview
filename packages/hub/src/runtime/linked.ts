import { MOST_WALKED, type LinkedRecord, type LinkedRecordAnswer, type LinkedRecordRef, type LinkedRecords, type LinkedWalkAnswer } from "@graview/core";
import { admit, askWithin, reachAll, urlIn } from "./fan.js";
import { MOST_READ } from "./budget.js";
import { isRefused, type Admitted, type AppQuestion, type ReachedApp, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * A RELATION TO ANOTHER APP, READ THROUGH THE UNIVERSE (FR-171 over a host):
 * the far app found by its address — `appAt` where the host looks one up (any
 * app the reader's door opens, listed in reach or not), else in the seat's
 * reach (or an alias) — opened as the seat the host says it holds there, and
 * asked the `linked` question. An app not there, and one the seat may not
 * open, are alike: no record, nothing found — unless the host `tellsDenied`,
 * when one the seat may not open is `{ denied: true }`.
 */

/** The app at an address for this seat, or none: one there that is not theirs to open is none to them. */
export async function appFor<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, address: string): Promise<ReachedApp | null> {
  const found = await appOrDenied(host, seat, address);
  return found === "denied" ? null : found;
}

/** The app at an address for this seat: found, denied (`appAt` refused it), or none. */
async function appOrDenied<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, address: string): Promise<ReachedApp | "denied" | null> {
  if (host.appAt) {
    const found = await host.appAt(seat, address).catch((): Refused => ({ refused: "could not be opened" }));
    return found === null ? null : isRefused(found) ? "denied" : found;
  }
  return (await reachAll(host, seat)).find((app) => app.address === address || (app.aliases ?? []).includes(address as never)) ?? null;
}

type LinkedAsk = Omit<Extract<AppQuestion, { q: "linked" }>, "q" | "address">;
type Opened = { readonly app: ReachedApp; readonly answer: { readonly walkable?: false; readonly record?: LinkedRecord | null; readonly records?: readonly (LinkedRecord | null)[]; readonly found?: readonly LinkedRecord[] } | null };

/** The far app opened as the seat for one `linked` question: its answer (null when it did not answer), denied to a seat with no universe (or, where the host `tellsDenied`, one that may not open the app), or no app. */
async function askLinked<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, address: string, question: LinkedAsk, given?: Admitted): Promise<Opened | "denied" | null> {
  // Admitted first, like every universe call: a seat that gets no universe reads no far record. A call already admitted (a Graverse tool's) is not admitted again.
  const admitted = given ?? (await admit(host, seat, "linked"));
  if (isRefused(admitted)) return "denied";
  const app = await appOrDenied(host, seat, address);
  if (app === null) return null;
  // There and not theirs to open: denied where the host tells it, else none, as an app not there is.
  if (app === "denied") return host.tellsDenied ? "denied" : null;
  const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
  if (isRefused(principal)) return host.tellsDenied ? "denied" : null;
  const got = await askWithin(host, seat, app, principal, { q: "linked", address, ...question }, admitted.limits.perAppMs);
  return { app, answer: "answer" in got ? got.answer : null };
}

/** `LinkedRecords` over a host, its walk always there, and many far records read at once (`resolveMany`). */
export interface UniverseLinkedRecords extends LinkedRecords {
  walk(walk: Parameters<NonNullable<LinkedRecords["walk"]>>[0], viewer: Parameters<NonNullable<LinkedRecords["walk"]>>[1]): Promise<LinkedWalkAnswer>;
  /**
   * MANY FAR RECORDS, ONE QUESTION PER APP (a link just set, a far change
   * said to the apps that link it): each answer in the order asked — the
   * record as the seat sees it, null where it is not there for them or they
   * may not open its app (denied where the host `tellsDenied`), denied where
   * they hold no universe. At most `MOST_READ` of one app are
   * read; the rest are answered null.
   */
  resolveMany(refs: readonly LinkedRecordRef[]): Promise<readonly LinkedRecordAnswer[]>;
}

/** `admitted`: the admission of the call these reads are part of (a Graverse tool's), so they are not admitted again one by one. */
export function universeLinkedRecords<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, admitted?: Admitted): UniverseLinkedRecords {
  return {
    async resolve(ref) {
      const got = await askLinked(host, seat, ref.address, { ref: { kind: ref.kind, id: ref.id }, budget: { records: 1 } }, admitted);
      if (got === "denied") return { denied: true };
      const record = got?.answer?.record;
      return got && record ? withHref(got.app, record) : null;
    },
    async find(search) {
      const got = await askLinked(host, seat, search.address, { search: { kinds: search.kinds, query: search.query, limit: search.limit }, budget: { records: search.limit } }, admitted);
      if (got === "denied") return { denied: true };
      return got ? (got.answer?.found ?? []).map((record) => withHref(got.app, record)) : [];
    },
    async walk(walk) {
      // One step on in the far app, opened as the seat the host says it holds there (HQ feature:f-linked-records-in-views).
      const got = await askLinked(host, seat, walk.from.address, { walk: { kind: walk.from.kind, id: walk.from.id, direction: walk.direction, relation: walk.relation }, budget: { records: MOST_WALKED } }, admitted);
      if (got === "denied") return { denied: true };
      // Can't walk there (no such relation, a start not there for them) is null, as no app or no answer is; a walk that reached nothing is [].
      return got?.answer && got.answer.walkable !== false ? (got.answer.found ?? []).map((record) => withHref(got.app, record)) : null;
    },
    async resolveMany(refs) {
      const out: LinkedRecordAnswer[] = refs.map(() => null);
      const byAddress = new Map<string, number[]>();
      refs.forEach((ref, at) => byAddress.set(ref.address, [...(byAddress.get(ref.address) ?? []), at]));
      for (const [address, ats] of byAddress) {
        const asked = ats.slice(0, MOST_READ);
        const got = await askLinked(host, seat, address, { refs: asked.map((at) => ({ kind: refs[at]!.kind, id: refs[at]!.id })), budget: { records: asked.length } }, admitted);
        if (got === "denied") {
          for (const at of ats) out[at] = { denied: true };
          continue;
        }
        const records = got?.answer?.records ?? [];
        asked.forEach((at, i) => {
          const record = records[i];
          out[at] = got && record ? withHref(got.app, record) : null;
        });
      }
      return out;
    },
  };
}

/** A far record opens in its own app, at the host's url for it. */
function withHref(app: ReachedApp, record: LinkedRecord): LinkedRecord {
  return { ...record, app: app.name, href: record.href && /^https?:/.test(record.href) ? record.href : urlIn(app, record.href ?? "/") };
}
