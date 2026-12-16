import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type LinkedRecordRef, type Principal } from "@graview/core";
import { readLinkedRecord, recordLinkedChange } from "@graview/core/linked";
import { readForLinks, tellLinkers } from "../../src/runtime/notices.js";
import type { UniverseSeat } from "../../src/runtime/types.js";
import { compiled, held, host } from "../support/universe.js";

/*
 * A FAR CHANGE IS TOLD TO EACH APP THAT LINKS IT, AS ITS LINK'S WRITER SEES
 * IT (Graview HQ feature:f-universe-host-carries-cross-app,
 * feature:f-universe-host-per-writer-links). When records of House change,
 * the host's index names the apps whose links reach their kinds and who
 * wrote those links; each is told, host to host, once per writer, which
 * records changed and which fields, read as that writer may see them in
 * House — a field kept from the writer is never named, a writer who may no
 * longer open House makes the linking app forget — and the linking app
 * keeps it in its history with `recordLinkedChange`, on the records whose
 * link that writer wrote. Nobody who wrote no link is read as. A link just
 * set is read the same way, as whoever set it. House is told nothing of
 * who links it, only whether anybody does.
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

const owner: UniverseSeat = { person: { kind: "human", id: "user:nick", roles: ["owner"] }, via: "system" };
const buyer: UniverseSeat = { person: { kind: "human", id: "user:bea", roles: ["buyer"] }, via: "system" };
const stranger: UniverseSeat = { person: { kind: "human", id: "user:sam" }, via: "system" };
// The seat each writer of a link reads as; the owner of each linking app is seated too, and wrote no link.
const seats: Record<string, UniverseSeat> = { "user:nick": owner, "user:bea": buyer, "user:sam": stranger };
const read: { linking: string; writer: string }[] = [];
const universe = () =>
  host([held("@nick/house", house, elm, { seat: (person) => (person.id === "user:sam" ? { refused: "Not yours." } : person) })], {
    lookup: true,
    linkers: {
      "@nick/house": [
        { app: "@bea/plans", address: "@nick/house", kinds: ["house"], writers: ["user:bea"] },
        { app: "@sam/plans", address: "@nick/house", kinds: ["house"], writers: ["user:sam"] },
        { app: "@gone/plans", address: "@nick/house", kinds: ["house"], writers: ["user:left"] },
      ],
    },
    writerSeat: (linking, writer) => {
      read.push({ linking, writer });
      return seats[writer] ?? null;
    },
  });
const change = [{ kind: "house", id: "house:elm", fields: ["price", "offer"] }];

describe("a far change", () => {
  it("is told to each app that links it, naming only the fields its link's writer may see, with the record as they see it", async () => {
    const one = universe();
    expect(await tellLinkers(one, "@nick/house", change)).toBe(true);
    const told = one.recorded.told.find((t) => t.linking === "@bea/plans")!.notice;
    expect(told).toMatchObject({ address: "@nick/house", writer: "user:bea", records: [{ kind: "house", id: "house:elm", fields: ["price"], record: { label: "12 Elm Street", fields: { price: 410_000 } } }] });
    expect(JSON.stringify(told)).not.toContain("395000");
    expect(JSON.stringify(told)).not.toContain("offer");
  });

  it("makes an app whose link's writer may no longer open the far app forget, and says nothing for a writer the host seats no longer", async () => {
    const one = universe();
    await tellLinkers(one, "@nick/house", change);
    expect(one.recorded.told.find((t) => t.linking === "@sam/plans")!.notice).toEqual({ address: "@nick/house", writer: "user:sam", records: [{ kind: "house", id: "house:elm", fields: [], record: null }] });
    expect(one.recorded.told.map((t) => t.linking).sort()).toEqual(["@bea/plans", "@sam/plans"]);
  });

  it("is read as each writer of the links to it, and as nobody who wrote none", async () => {
    read.length = 0;
    const one = host([held("@nick/house", house, elm)], {
      lookup: true,
      linkers: { "@nick/house": [{ app: "@team/plans", address: "@nick/house", kinds: ["house"], writers: ["user:bea", "user:nick"] }] },
      writerSeat: (linking, writer) => {
        read.push({ linking, writer });
        return seats[writer] ?? null;
      },
    });
    await tellLinkers(one, "@nick/house", change);
    expect(read.map((one) => one.writer).sort()).toEqual(["user:bea", "user:nick"]);
    const notices = one.recorded.told.map((t) => t.notice);
    expect(notices.find((n) => n.writer === "user:bea")!.records[0]!.fields).toEqual(["price"]);
    expect(notices.find((n) => n.writer === "user:nick")!.records[0]!.fields).toEqual(["price", "offer"]);
    // A linker with no writers is read as nobody.
    const none = host([held("@nick/house", house, elm)], { lookup: true, linkers: { "@nick/house": [{ app: "@team/plans", address: "@nick/house", kinds: ["house"], writers: [] }] }, writerSeat: () => owner });
    await tellLinkers(none, "@nick/house", change);
    expect(none.recorded.told).toEqual([]);
  });

  it("reads where it changed when the far store says its own changes, and answers only whether anybody links it", async () => {
    const one = universe();
    const store = held("@nick/house", house, elm).store;
    const read = (principal: Principal, refs: readonly LinkedRecordRef[]) => refs.map((ref) => readLinkedRecord(store, ref, principal));
    await tellLinkers(one, "@nick/house", change, { read });
    expect(one.recorded.asked).toEqual([]);
    expect(one.recorded.told.find((t) => t.linking === "@bea/plans")!.notice.records[0]!.fields).toEqual(["price"]);
    expect(await tellLinkers(one, "@nick/house", [{ kind: "room", id: "room:1", fields: ["name"] }])).toBe(true);
    expect(await tellLinkers(host([], { linkers: {}, writerSeat: () => null }), "@nick/house", change)).toBe(false);
  });

  it("is said in the linking app as its link's writer sees it: a field its owner may see and the writer may not is never named there", async () => {
    // Plans is owned by Nick, who sees House's offer; Bea, a buyer there who may not, wrote the link.
    const app = compiled(plans);
    const linking = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never });
    const bea = { author: { kind: "human" as const, id: "user:bea" } };
    linking.apply({ name: "add-plan", args: { id: "plan:a", name: "Buy it outright" } }, bea);
    linking.apply({ name: "edit-plan", args: { id: "plan:a", forHouse: "house:house:elm" } }, bea);
    // Made by Bea, its link written by Nick: the link's writer is who it is read as.
    linking.apply({ name: "add-plan", args: { id: "plan:b", name: "Make an offer" } }, bea);
    linking.apply({ name: "edit-plan", args: { id: "plan:b", forHouse: "house:house:elm" } }, { author: { kind: "human", id: "user:nick" } });
    const one = host([held("@nick/house", house, elm)], {
      lookup: true,
      linkers: { "@nick/house": [{ app: "@nick/plans", address: "@nick/house", kinds: ["house"], writers: ["user:bea", "user:nick"] }] },
      writerSeat: (_linking, writer) => seats[writer] ?? null,
    });
    await tellLinkers(one, "@nick/house", change);
    const said = one.recorded.told.flatMap(({ notice }) => notice.records.flatMap((r) => (r.record ? recordLinkedChange(linking, { ref: { address: notice.address, kind: r.kind, id: r.id }, fields: r.fields, writer: notice.writer, app: "House" }) : [])));
    const line = (id: string) => said.filter((op) => op.reads.includes(id)).map((op) => op.intent);
    expect(line("plan:a")).toEqual(["Buy it outright: the linked record changed in House — price"]);
    expect(line("plan:b")).toEqual(["Make an offer: the linked record changed in House — price, offer"]);
    // The owner's reading is never kept on the link Bea wrote.
    expect(recordLinkedChange(linking, { ref: { address: "@nick/house", kind: "house", id: "house:elm" }, fields: ["offer"], writer: "user:nick", app: "House" }).flatMap((op) => op.reads)).toEqual(["plan:b"]);
  });
});

describe("a link just set", () => {
  it("reads the far records it names as the seat that set it, nothing named as changed", async () => {
    const one = universe();
    const notices = await readForLinks(one, "@bea/plans", "user:bea", [{ address: "@nick/house", kind: "house", id: "house:elm" }, { address: "@nick/house", kind: "house", id: "house:gone" }]);
    expect(notices).toMatchObject([{ address: "@nick/house", writer: "user:bea", records: [{ id: "house:elm", fields: [], record: { label: "12 Elm Street" } }, { id: "house:gone", fields: [], record: null }] }]);
    expect(JSON.stringify(notices)).not.toContain("395000");
    expect(one.recorded.questions.map((q) => q.q)).toEqual(["linked"]);
  });

  it("gives no notice for an app its writer may not open, or a writer the host seats no longer", async () => {
    const one = universe();
    expect(await readForLinks(one, "@sam/plans", "user:sam", [{ address: "@nick/house", kind: "house", id: "house:elm" }])).toEqual([]);
    expect(await readForLinks(one, "@gone/plans", "user:left", [{ address: "@nick/house", kind: "house", id: "house:elm" }])).toEqual([]);
    expect(one.recorded.asked).toEqual([]);
  });
});
