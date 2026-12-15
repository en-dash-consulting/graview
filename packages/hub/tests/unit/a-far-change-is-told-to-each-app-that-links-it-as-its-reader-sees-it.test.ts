import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type LinkedRecordRef, type Principal } from "@graview/core";
import { readLinkedRecord, recordLinkedChange } from "@graview/core/linked";
import { readForLinks, tellLinkers } from "../../src/runtime/notices.js";
import type { UniverseSeat } from "../../src/runtime/types.js";
import { compiled, held, host } from "../support/universe.js";

/*
 * A FAR CHANGE IS TOLD TO EACH APP THAT LINKS IT, AS ITS READER SEES IT
 * (Graview HQ feature:f-universe-host-carries-cross-app). When records of
 * House change, the host's index names the apps whose relations reach their
 * kinds; each is told, host to host, which records changed and which fields,
 * read as that app's reader may see them in House — a field kept from the
 * reader is never named, a reader who may no longer open House makes the
 * linking app forget — and the linking app keeps it in its history with
 * `recordLinkedChange`. A link just set is read the same way. House is told
 * nothing of who links it, only whether anybody does.
 */

const house = {
  format: "graview-document",
  formatVersion: 1,
  name: "House",
  roles: ["owner", "buyer"],
  kinds: { house: { noun: "house", plural: "houses", label: "{name}", fields: { name: { type: "string", required: true }, price: { type: "number" }, offer: { type: "number" } } } },
  acts: { "add-house": { title: "Add a house", creates: "house" } },
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["house"] }, { roles: ["buyer"], kinds: ["house"], hide: ["offer"] }] },
};
const plans = {
  format: "graview-document",
  formatVersion: 1,
  name: "Plans",
  kinds: { plan: { noun: "plan", plural: "plans", label: "{name}", fields: { name: { type: "string", required: true } }, edges: { forHouse: { to: ["@nick/house/house"], cardinality: "one" } } } },
  acts: { "add-plan": { title: "Add a plan", creates: "plan" } },
};
const elm = { nodes: [{ id: "house:elm", kind: "house", name: "12 Elm Street", price: 410_000, offer: 395_000 }], edges: [] };

const buyer: UniverseSeat = { person: { kind: "human", id: "user:bea", roles: ["buyer"] }, via: "system" };
const stranger: UniverseSeat = { person: { kind: "human", id: "user:sam" }, via: "system" };
const readers: Record<string, UniverseSeat | null> = { "@bea/plans": buyer, "@sam/plans": stranger, "@nobody/plans": null };
const universe = () =>
  host([held("@nick/house", house, elm, { seat: (person) => (person.id === "user:sam" ? { refused: "Not yours." } : person) })], {
    lookup: true,
    linkers: { "@nick/house": [{ app: "@bea/plans", address: "@nick/house", kinds: ["house"] }, { app: "@sam/plans", address: "@nick/house", kinds: ["house"] }, { app: "@nobody/plans", address: "@nick/house", kinds: ["house"] }] },
    linkerSeat: (linking) => readers[linking] ?? null,
  });
const change = [{ kind: "house", id: "house:elm", fields: ["price", "offer"] }];

describe("a far change", () => {
  it("is told to each app that links it, naming only the fields its reader may see, with the record as they see it", async () => {
    const one = universe();
    expect(await tellLinkers(one, "@nick/house", change)).toBe(true);
    const told = one.recorded.told.find((t) => t.linking === "@bea/plans")!.notice;
    expect(told).toMatchObject({ address: "@nick/house", reader: "user:bea", records: [{ kind: "house", id: "house:elm", fields: ["price"], record: { label: "12 Elm Street", fields: { price: 410_000 } } }] });
    expect(JSON.stringify(told)).not.toContain("395000");
    expect(JSON.stringify(told)).not.toContain("offer");
  });

  it("makes an app whose reader may no longer open the far app forget, and says nothing to one with no reader", async () => {
    const one = universe();
    await tellLinkers(one, "@nick/house", change);
    expect(one.recorded.told.find((t) => t.linking === "@sam/plans")!.notice).toEqual({ address: "@nick/house", reader: "user:sam", records: [{ kind: "house", id: "house:elm", fields: [], record: null }] });
    expect(one.recorded.told.map((t) => t.linking).sort()).toEqual(["@bea/plans", "@sam/plans"]);
  });

  it("reads where it changed when the far store says its own changes, and answers only whether anybody links it", async () => {
    const one = universe();
    const store = held("@nick/house", house, elm).store;
    const read = (principal: Principal, refs: readonly LinkedRecordRef[]) => refs.map((ref) => readLinkedRecord(store, ref, principal));
    await tellLinkers(one, "@nick/house", change, { read });
    expect(one.recorded.asked).toEqual([]);
    expect(one.recorded.told.find((t) => t.linking === "@bea/plans")!.notice.records[0]!.fields).toEqual(["price"]);
    expect(await tellLinkers(one, "@nick/house", [{ kind: "room", id: "room:1", fields: ["name"] }])).toBe(true);
    expect(await tellLinkers(host([], { linkers: {}, linkerSeat: () => null }), "@nick/house", change)).toBe(false);
  });

  it("is kept in the linking app's history with recordLinkedChange: the fields named, never their values", async () => {
    const one = universe();
    await tellLinkers(one, "@nick/house", change);
    const notice = one.recorded.told.find((t) => t.linking === "@bea/plans")!.notice;
    const app = compiled(plans);
    const linking = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, snapshot: { nodes: [{ id: "plan:a", kind: "plan", name: "Buy it outright", forHouse: "house:house:elm" }], edges: [] } as never });
    const ops = notice.records.flatMap((r) => (r.record ? recordLinkedChange(linking, { ref: { address: notice.address, kind: r.kind, id: r.id }, fields: r.fields, app: "House" }) : []));
    expect(ops.map((op) => op.intent)).toEqual(["Buy it outright: the linked record changed in House — price"]);
  });
});

describe("a link just set", () => {
  it("reads the far records it names as the linking app's reader, nothing named as changed", async () => {
    const one = universe();
    const notices = await readForLinks(one, "@bea/plans", [{ address: "@nick/house", kind: "house", id: "house:elm" }, { address: "@nick/house", kind: "house", id: "house:gone" }]);
    expect(notices).toMatchObject([{ address: "@nick/house", reader: "user:bea", records: [{ id: "house:elm", fields: [], record: { label: "12 Elm Street" } }, { id: "house:gone", fields: [], record: null }] }]);
    expect(JSON.stringify(notices)).not.toContain("395000");
    expect(one.recorded.questions.map((q) => q.q)).toEqual(["linked"]);
  });

  it("gives no notice for an app its reader may not open, or an app with no reader", async () => {
    const one = universe();
    expect(await readForLinks(one, "@sam/plans", [{ address: "@nick/house", kind: "house", id: "house:elm" }])).toEqual([]);
    expect(await readForLinks(one, "@nobody/plans", [{ address: "@nick/house", kind: "house", id: "house:elm" }])).toEqual([]);
    expect(one.recorded.asked).toEqual([]);
  });
});
