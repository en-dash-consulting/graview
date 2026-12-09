import { MOST_WALKED, type LinkedRecord, type LinkedRecords } from "@graview/core";
import { admit, askWithin, reachAll, urlIn } from "./fan.js";
import { isRefused, type ReachedApp, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * A RELATION TO ANOTHER APP, READ THROUGH THE UNIVERSE (FR-171 over a host):
 * the far app found in the seat's reach by its address (or an alias), opened
 * as the seat the host says it holds there, and asked the `linked` question.
 * An app outside reach is no record; one the seat may not open is denied.
 */

const findApp = async <H>(host: UniverseHost<H>, seat: UniverseSeat<H>, address: string): Promise<ReachedApp | undefined> =>
  (await reachAll(host, seat)).find((app) => app.address === address || (app.aliases ?? []).includes(address as never));

export function universeLinkedRecords<H>(host: UniverseHost<H>, seat: UniverseSeat<H>): LinkedRecords {
  return {
    async resolve(ref) {
      // Admitted first, like every universe call: a seat that gets no universe reads no far record.
      const admitted = await admit(host, seat, "linked");
      if (isRefused(admitted)) return { denied: true };
      const ms = admitted.limits.perAppMs;
      const app = await findApp(host, seat, ref.address);
      if (!app) return null;
      const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
      if (isRefused(principal)) return { denied: true };
      const got = await askWithin(host, seat, app, principal, { q: "linked", address: ref.address, ref: { kind: ref.kind, id: ref.id }, budget: { records: 1 } }, ms);
      if (!("answer" in got)) return null;
      const record = got.answer.record;
      return record ? withHref(app, record) : null;
    },
    async find(search) {
      const admitted = await admit(host, seat, "linked");
      if (isRefused(admitted)) return { denied: true };
      const ms = admitted.limits.perAppMs;
      const app = await findApp(host, seat, search.address);
      if (!app) return [];
      const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
      if (isRefused(principal)) return { denied: true };
      const got = await askWithin(host, seat, app, principal, { q: "linked", address: search.address, search: { kinds: search.kinds, query: search.query, limit: search.limit }, budget: { records: search.limit } }, ms);
      return "answer" in got ? (got.answer.found ?? []).map((record) => withHref(app, record)) : [];
    },
    async walk(walk) {
      // One step on in the far app, opened as the seat the host says it holds there (HQ feature:f-linked-records-in-views).
      const admitted = await admit(host, seat, "linked");
      if (isRefused(admitted)) return { denied: true };
      const ms = admitted.limits.perAppMs;
      const app = await findApp(host, seat, walk.from.address);
      if (!app) return null;
      const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
      if (isRefused(principal)) return { denied: true };
      const got = await askWithin(host, seat, app, principal, { q: "linked", address: walk.from.address, walk: { kind: walk.from.kind, id: walk.from.id, direction: walk.direction, relation: walk.relation }, budget: { records: MOST_WALKED } }, ms);
      return "answer" in got ? (got.answer.found ?? []).map((record) => withHref(app, record)) : null;
    },
  };
}

/** A far record opens in its own app, at the host's url for it. */
function withHref(app: ReachedApp, record: LinkedRecord): LinkedRecord {
  return { ...record, app: app.name, href: record.href && /^https?:/.test(record.href) ? record.href : urlIn(app, record.href ?? "/") };
}
