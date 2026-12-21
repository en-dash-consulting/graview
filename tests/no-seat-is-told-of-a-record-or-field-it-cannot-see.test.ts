import { labelOf, logSeenBy, type AnySchema, type Principal, type Store } from "@graview/core";
import { search } from "@graview/core/search";
import { describe, expect, it } from "vitest";
import { largeApp, seats, storesAt, TODAY } from "./large-apps/oracle.js";
import { countSurface, describeSurface, factsSurface, findSurface, listSurface, nearbySurface, searchSurface, surfacesFor } from "./large-apps/surfaces.js";

/*
 * NO SEAT IS TOLD OF A RECORD OR A FIELD IT CANNOT SEE (Graview HQ
 * feature:f-large-app-suite; docs/larger-apps.md, D3 and the S risks of
 * sections 3, 4 and 6).
 *
 * For every seat of the sight variants, every surface the oracle holds is
 * read for what it names: no id of a record the seat may not see, no label
 * of one, and no value of a field kept from it (a member's email, kept from
 * staff). Every count it is shown is exactly the records it may see, and
 * the hub's "last changed" is the time of a change it was served. Judged
 * against `store.sees`, record by record, which is the one meaning of sight
 * (FR-02); 0.4 moves these surfaces onto indexes, and they must still hold.
 */
const app = largeApp();
const stores = storesAt(1_000, app);
const store = stores.live;
const every = store.graph.allNodes();
const kinds = store.schema.kinds as readonly string[];
const ID = /\b[a-z]_[0-9a-z]+\b/g;
const EMAIL = "@example.test";
const restricted = Object.entries(seats()).filter(([name]) => name !== "admin");
const nameOf = (id: string): string | undefined => {
  const node = store.graph.getNode(id);
  return node ? labelOf(store.schema.tryDefinition(node.kind), node) : undefined;
};

/** What a seat may not see: the ids, and the labels of those records no visible record shares. */
function hiddenFrom(seat: Principal) {
  // A seat's own id is said back to it (who it is acting as), whether or not it may open its own record.
  const own = new Set([seat.id, seat.onBehalfOf?.id]);
  const ids = new Set(every.filter((node) => !store.sees(seat, node.id) && !own.has(node.id)).map((node) => node.id));
  const shown = new Set(every.filter((node) => !ids.has(node.id)).map((node) => nameOf(node.id)));
  const labels = [...ids].map((id) => nameOf(id)).filter((label): label is string => typeof label === "string" && label.length > 6 && !shown.has(label));
  return { ids, labels };
}

/** Every id, label and email an answer names that the seat may not see. */
function leaks(answer: unknown, seat: Principal, keepsEmail: boolean): string[] {
  const text = JSON.stringify(answer);
  const hidden = hiddenFrom(seat);
  const found = new Set<string>();
  for (const id of text.match(ID) ?? []) if (hidden.ids.has(id)) found.add(`id ${id}`);
  for (const label of hidden.labels) if (text.includes(JSON.stringify(label)) || text.includes(`"${label}`)) found.add(`label ${label}`);
  if (keepsEmail && text.includes(EMAIL)) found.add("an email");
  return [...found];
}

const keepsEmail = (seat: Principal) => seat.roles?.includes("staff") === true || seat.onBehalfOf?.roles?.includes("staff") === true;

describe("no seat is told of a record or a field it cannot see", () => {
  it("has seats that may not see some records, and staff kept from every email", () => {
    for (const [name, seat] of restricted) expect(hiddenFrom(seat).ids.size, name).toBeGreaterThan(0);
    // The probes find what they look for: the admin is shown emails, and the ids of records others may not see.
    const admin = seats()["admin"]!;
    expect(JSON.stringify(searchSurface.answer(store, admin, app)) + JSON.stringify(search(store, "example", { principal: admin, today: TODAY }).hits)).toContain(EMAIL);
    expect(leaks(searchSurface.answer(store, admin, app), seats()["reader"]!, false).length).toBeGreaterThan(0);
  });

  for (const [name, seat] of restricted) {
    it(`tells ${name} of nothing it may not see, on every surface the oracle holds`, () => {
      const found = surfacesFor(stores.horizon).flatMap((surface) => leaks(surface.answer(store, seat, app), seat, keepsEmail(seat)).map((leak) => `${surface.name}: ${leak}`));
      expect(found).toEqual([]);
    });

    it(`counts for ${name} exactly the records it may see, on every surface that counts`, () => {
      const seen = Object.fromEntries(kinds.map((kind) => [kind, every.filter((node) => node.kind === kind && store.sees(seat, node.id)).length]));
      expect(countSurface.answer(store, seat, app)).toEqual(seen);
      const facts = factsSurface.answer(store, seat, app) as { counts: Record<string, number> };
      for (const [kind, n] of Object.entries(facts.counts)) expect(n, `facts.counts.${kind}`).toBe(seen[kind]);
      const shownList = listSurface.answer(store, seat, app) as { ids: string[] }[];
      expect(shownList.flatMap((group) => group.ids).length).toBe(seen["task"]);
      for (const found of findSurface.answer(store, seat, app) as { total: number; byKind: Record<string, number>; hits: { id: string }[] }[]) {
        expect(found.hits.every((hit) => store.sees(seat, hit.id))).toBe(true);
        for (const [kind, n] of Object.entries(found.byKind)) expect(n, `find.byKind.${kind}`).toBeLessThanOrEqual(seen[kind] ?? 0);
      }
    });

    it(`says to ${name} only the times of changes it was served`, () => {
      const facts = factsSurface.answer(store, seat, app) as { changed?: string; changedByKind?: Record<string, string> };
      const served = logSeenBy(store, seat).filter((op) => op.withheld !== true);
      const touchedKind = (kind: string, at: string) => served.some((op) => op.at === at && op.writes.some((id) => store.graph.getNode(id)?.kind === kind && store.sees(seat, id)));
      for (const [kind, at] of Object.entries(facts.changedByKind ?? {})) expect(touchedKind(kind, at), `changedByKind.${kind} at ${at}`).toBe(true);
      if (facts.changed !== undefined) expect(served.some((op) => op.at === facts.changed)).toBe(true);
    });

    it(`finds nothing ${name} may not see by its words, and no member by a field kept from it`, () => {
      const hidden = hiddenFrom(seat);
      const probes = hidden.labels.filter((_, at) => at % Math.max(1, Math.floor(hidden.labels.length / 12)) === 0).slice(0, 12);
      for (const label of probes) {
        const hits = search(store, label, { principal: seat, today: TODAY }).hits.filter((hit) => hit.about === "node");
        expect(hits.filter((hit) => hidden.ids.has((hit as { id: string }).id)).map((hit) => (hit as { id: string }).id), label).toEqual([]);
      }
      if (keepsEmail(seat)) expect(search(store, "example", { principal: seat, today: TODAY }).hits.filter((hit) => (hit as { kind?: string }).kind === "member")).toEqual([]);
    });
  }

  it("draws no neighbor and describes no record a seat may not see, as each restricted seat", () => {
    for (const [name, seat] of restricted) {
      const related = nearbySurface.answer(store, seat, app) as { related?: { id: string }[] }[];
      expect(related.flatMap((one) => one.related ?? []).filter((one) => !store.sees(seat, one.id)).map((one) => one.id), name).toEqual([]);
      expect(leaks(describeSurface.answer(store, seat, app), seat, keepsEmail(seat)), name).toEqual([]);
    }
  });
});

export type { AnySchema, Store };
