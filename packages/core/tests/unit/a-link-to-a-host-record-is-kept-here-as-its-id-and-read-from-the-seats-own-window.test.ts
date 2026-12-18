import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { declarationHash, systemDeclaration } from "../../src/host.js";
import { holdHostRecords, hostLinkedRecords, HOST_ADDRESS, linkedRelations, Store, type AnySchema, type GraviewApp, type LinkedRecords } from "../../src/index.js";
import { search } from "../../src/search.js";
import { linkedAppsOf, recordsLinking } from "../../src/linked.js";
import { ada, APP_ID, manifest, record, yours } from "../support/host-kinds.js";

/*
 * A LINK FROM A RECORD KEPT HERE TO A RECORD THE HOST KEEPS (Graview HQ
 * feature:f-host-backed-kinds). Declared as any relation — a pin's `app`,
 * `"to": ["app"]` — it is kept as a value on the pin, the far record's id,
 * never a link of the graph. On a page, what that record is comes from the
 * seat's own window alone: its label where the window holds it, "no access"
 * where it does not, whether it is gone, never was, or is somebody else's;
 * not read where the host could not be reached. The host's reader of other
 * apps is never asked of one.
 */

const linking = (to: string[] = ["app"]) => {
  const doc = JSON.parse(JSON.stringify(yours)) as typeof yours & { kinds: Record<string, Record<string, unknown>> };
  doc.kinds["pin"]!["edges"] = { app: { to, cardinality: "one" } };
  return doc;
};
const compiled = (doc: ReturnType<typeof linking>) => compileDocument(doc, { system: systemDeclaration({ manifest, hashes: [declarationHash(doc)], app: APP_ID }), app: APP_ID });

function pageStore(): Store<AnySchema> {
  const made = compiled(linking());
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  const app = made.app as GraviewApp<AnySchema>;
  // A page's own store: what it holds of the host's records is its window, and its server judges a link to one.
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), hostLinksJudgedByServer: true });
}

/** A reader of other apps that says every record it was asked of. */
const outer = () => {
  const asked: string[] = [];
  const records: LinkedRecords = {
    resolve: async (ref) => (asked.push(`${ref.address}/${ref.kind}:${ref.id}`), null),
    find: async (query) => (asked.push(`find ${query.address}`), []),
  };
  return { asked, records };
};

describe("a link from a record kept here to one the host keeps", () => {
  it("is a value on the record kept here, never a link of the graph", () => {
    const made = compiled(linking());
    expect(made.findings.filter((finding) => finding.severity === "error")).toEqual([]);
    const app = (made as { app: GraviewApp<AnySchema> }).app;
    const relation = linkedRelations(app.schema.tryDefinition("pin") as never).get("app");
    expect(relation).toEqual({ address: HOST_ADDRESS, kinds: ["app"], cardinality: "one", host: true });
    expect(app.schema.edge("app")).toBeUndefined();
  });

  it("is read from the seat's window alone: the record it holds, no access where it holds none, not read where the host was not reached", async () => {
    const store = pageStore();
    const held = holdHostRecords(store.graph, ["app"]);
    held.fold({ kind: "app", whole: true, records: [record("a1", { name: "Ledger" })] });
    const far = outer();
    const reader = hostLinkedRecords(store, far.records);
    const ref = (id: string) => ({ address: HOST_ADDRESS, kind: "app", id });
    expect(await reader.resolve(ref("a1"), ada)).toEqual({ address: HOST_ADDRESS, kind: "app", id: "a1", label: "Ledger", fields: { name: "Ledger" } });
    expect(await reader.resolve(ref("b1"), ada)).toEqual({ denied: true });
    expect(await reader.resolve(ref("nothing"), ada)).toEqual({ denied: true });
    // It leaves her window: read again, it is gone from the link at once.
    held.fold({ kind: "app", whole: true, records: [] });
    expect(reader.answerNow(ref("a1"))).toEqual({ denied: true });
    // The host could not be reached: not read, rather than said to be no one's.
    held.fold({ kind: "app", records: [], unreached: "Couldn't reach Graview Cloud for your apps." });
    expect(reader.answerNow(ref("a1"))).toBeNull();
    // Cut at the most, a record the window lacks may still be hers: not read, rather than said to be no one's.
    held.fold({ kind: "app", whole: true, cut: true, records: [] });
    expect(reader.answerNow(ref("a1"))).toBeNull();
    // Picking one lists only what her window holds.
    held.fold({ kind: "app", whole: true, records: [record("a1", { name: "Ledger" }), record("a2", { name: "Garden" })] });
    const picked = await reader.find({ address: HOST_ADDRESS, kinds: ["app"], query: "gar", limit: 10 }, ada);
    expect(Array.isArray(picked) ? picked.map((one) => one.label) : picked).toEqual(["Garden"]);
    // And the reader of other apps is asked of none of it.
    expect(far.asked).toEqual([]);
    expect(await reader.resolve({ address: "@nick/house", kind: "house", id: "h1" }, ada)).toBeNull();
    expect(far.asked).toEqual(["@nick/house/house:h1"]);
  });

  it("is a page's to make for its server to judge, and holds only the id in the page's graph", () => {
    const store = pageStore();
    holdHostRecords(store.graph, ["app"]).fold({ kind: "app", whole: true, records: [record("a1", { name: "Ledger", secret: "Kept-secret" })] });
    store.applyAll([{ name: "add-pin", args: { note: "About it" } }], { author: ada });
    const pin = store.graph.nodesOfKind("pin" as never)[0] as unknown as { id: string };
    store.applyAll([{ name: "edit-pin", args: { id: pin.id, app: "app:a1" } }], { author: ada });
    expect((store.graph.getNode(pin.id) as unknown as Record<string, unknown>)["app"]).toBe("app:a1");
    // It is no far app's: nothing that tells other apps who links them names it.
    expect(linkedAppsOf(store)).toEqual([]);
    expect(recordsLinking(store, { address: HOST_ADDRESS, kind: "app", id: "a1" })).toEqual([]);
    const kept = JSON.stringify({ snapshot: store.graph.snapshot(), log: store.log.all() });
    expect(kept).not.toContain("Ledger");
    expect(kept).not.toContain("Kept-secret");
  });

  it("is found by its own words, and never by the far record's, which Find does not read through the link", () => {
    const store = pageStore();
    holdHostRecords(store.graph, ["app"]).fold({ kind: "app", whole: true, records: [record("a1", { name: "Ledger" })] });
    store.applyAll([{ name: "add-pin", args: { note: "Quarterly" } }], { author: ada });
    const pin = store.graph.nodesOfKind("pin" as never)[0] as unknown as { id: string };
    store.applyAll([{ name: "edit-pin", args: { id: pin.id, app: "app:a1" } }], { author: ada });
    const kindsFound = (words: string) => search(store, words, { principal: ada } as never).hits.map((hit) => `${(hit as { kind?: string }).kind}:${(hit as { id?: string }).id}`);
    expect(kindsFound("Quarterly")).toEqual([`pin:${pin.id}`]);
    // The app is found as itself, from the window; the pin is not found by the app's name.
    expect(kindsFound("Ledger")).toEqual(["app:a1"]);
  });
});

describe("what the checker says of links between kinds kept here and kinds the host keeps", () => {
  const codes = (doc: ReturnType<typeof linking>) => compiled(doc).findings.map((finding) => `${finding.code} ${finding.path}`);

  it("refuses a relation that reaches both kinds the host keeps and kinds kept here", () => {
    expect(codes(linking(["app", "pin"]))).toContain("host-kind-mixed kinds.pin.edges.app.to");
  });

  it("keeps refusing a host's record's relation to a record kept here", () => {
    const doc = linking();
    doc.kinds["app"]!["edges"] = { pins: { to: ["pin"] } };
    expect(codes(doc)).toContain("host-kind-points-at-stored kinds.app.edges.pins.to");
  });

  it("refuses a rule, a computed value or a condition that reads the link, which is read as each seat", () => {
    const doc = linking() as ReturnType<typeof linking> & { rules?: unknown; acts: Record<string, Record<string, unknown>> };
    doc.kinds["pin"]!["computed"] = { appName: "app.name" };
    doc.rules = { linked: { over: "pin", require: "app != ''" } };
    doc.acts["note-it"] = { on: "pin", writes: ["note"], allowedWhen: "app.name != ''" };
    expect(codes(doc)).toEqual(expect.arrayContaining(["host-kind-read-by-rule kinds.pin.computed.appName", "host-kind-read-by-rule rules.linked.require", "host-kind-read-by-rule acts.note-it.allowedWhen"]));
  });

  it("keeps refusing a sight that follows the link, a visitor's form that writes it, and a link from another app", () => {
    const doc = linking() as ReturnType<typeof linking> & { policy: { sees: unknown[] }; forms?: unknown };
    doc.policy.sees = [...doc.policy.sees, { roles: ["guest"], kinds: ["pin"], follows: "app" }];
    doc.forms = { pin: { act: "pin-it" } };
    (doc as unknown as { acts: Record<string, unknown> }).acts["pin-it"] = { creates: "pin", writes: ["note", "app"] };
    expect(codes(doc)).toEqual(expect.arrayContaining(["host-kind-followed policy.sees.2", "host-kind-in-form forms.pin.act"]));
  });
});
