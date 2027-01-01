// @vitest-environment jsdom
import { linkedReads, Store, type AnySchema, type GraviewApp, type LinkedViewer, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { linkedRecordsOver } from "@graview/core/linked";
import { describe, expect, it } from "vitest";
import { computedOn } from "../../src/host/computed.js";
import { linkedHanded } from "../../src/host/linked-handed.js";
import { readsFieldsProblems, workerViewProps } from "../../src/host/manifest.js";
import { computedUnread } from "../../src/host/reads-fields.js";
import { frameViewCheck } from "../../src/frame-check.js";
import { createSchema, defineNode, z } from "@graview/core";
import { createGuestHost } from "../../src/host/session.js";
import type { GuestProps, HostMessage } from "../../src/protocol.js";

/*
 * Security and reliability fixes (0.4.18): what a view is handed of the
 * records of another app and of the app's host, by what its manifest reads.
 * Two apps: Org keeps people, HR's departures link one.
 */
const org = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash Org",
  roles: ["admin", "manager"],
  policy: {
    grants: [{ roles: ["admin"], mutations: "*" }],
    sees: [
      { roles: ["admin"], kinds: ["person", "component"] },
      { roles: ["manager"], kinds: ["person", "component"], hide: ["salary"] },
    ],
  },
  kinds: {
    person: { fields: { name: { type: "string", required: true }, salary: { type: "number" } }, label: "{name}" },
    component: { fields: { name: { type: "string", required: true } }, edges: { owner: { to: ["person"], cardinality: "one" } }, label: "{name}" },
  },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
} as unknown as GraviewDocument;

const hr = {
  format: "graview-document",
  formatVersion: 2,
  name: "En Dash HR",
  roles: ["admin", "manager", "staff"],
  policy: { grants: [{ roles: ["admin"], mutations: "*" }], sees: [{ roles: ["admin", "manager", "staff"], kinds: ["departure"] }] },
  kinds: {
    departure: {
      fields: { lastDay: { type: "date" }, name: { type: "string" } },
      edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" }, interviewer: { to: ["@nick/en-dash-org/person"], cardinality: "one" } },
      computed: { leaver: "person", who: "person.name", ranBy: "interviewer.name", owns: "count(in(person, 'owner'))", paid: "count(person where salary > 0)" },
      label: "{lastDay}",
    },
    review: {
      fields: { note: { type: "string" }, name: { type: "string" } },
      edges: { of: { to: ["departure"], cardinality: "one" } },
      computed: { leaving: "of.person.name", anyPaid: "count(of where person.salary > 0)" },
    },
  },
  acts: { "add-departure": { title: "Add a departure", creates: "departure" } },
} as unknown as GraviewDocument;

const compiled = (doc: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};

const ADMIN: Principal = { kind: "human", id: "u:nick", roles: ["admin"] };
const NICK = "@nick/en-dash-org/person:person-nick";
const reads = { edges: ["person", "interviewer"] };

function apps() {
  const orgApp = compiled(org);
  const orgStore = new Store<AnySchema>({
    schema: orgApp.schema,
    mutations: orgApp.mutations ?? [],
    ...(orgApp.policy ? { policy: orgApp.policy } : {}),
    snapshot: {
      nodes: [
        { id: "person-nick", kind: "person", name: "Nick Daniel", salary: 1 },
        { id: "person-ana", kind: "person", name: "Ana Ruiz", salary: 2 },
        { id: "c-billing", kind: "component", name: "Billing" },
      ],
      edges: [{ id: "e1", kind: "owner", from: "c-billing", to: "person-nick" }],
    } as never,
  });
  const hrApp = compiled(hr);
  const hrStore = new Store<AnySchema>({
    schema: hrApp.schema,
    mutations: hrApp.mutations ?? [],
    ...(hrApp.policy ? { policy: hrApp.policy } : {}),
    snapshot: { nodes: [{ id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick", interviewer: "person:person-ana" }], edges: [] } as never,
  });
  // Only a seat with a role in Org may open it: the staff seat may not.
  const host = linkedRecordsOver({ "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer: LinkedViewer) => (viewer.roles ?? []).some((role) => role === "admin" || role === "manager"), href: (ref) => `/people/${ref.id}` } });
  return { hrApp, hrStore, host };
}

/** The viewer's reader with every answer a view of d1 asks for in: the two people, and the walk from the person leaving. */
async function readerFor(viewer: Principal) {
  const { hrStore, host } = apps();
  const read = linkedReads(host, viewer);
  const person = { address: "@nick/en-dash-org", kind: "person", id: "person-nick" };
  await Promise.all([read.ask(person), read.ask({ ...person, id: "person-ana" }), read.askWalk({ from: person, direction: "in", relation: "owner" })]);
  return { hrStore, reader: read.read };
}

/** What a frame's host pushes first, over d1. */
function pushed(store: Store<AnySchema>, principal: Principal, options: Partial<Parameters<typeof createGuestHost>[0]> = {}): GuestProps {
  const said: HostMessage[] = [];
  const host = createGuestHost({ store, principal, view: "offboarding", nonce: "n", send: (message) => said.push(message), input: () => ({ node: { id: "d1" } }), reads, handLinked: linkedHanded, ...options });
  host.push();
  host.dispose();
  return (said[0] as { props: GuestProps }).props;
}

const FAR = "@nick/en-dash-org/person";
const NAME = "Nick Daniel";

describe("security and reliability fixes 0.4.18: linked records in a view", () => {
  it("hands the fields listed, in a frame and a worker view", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const listing = { edges: ["person"], fields: { departure: ["lastDay", "person"], [FAR]: ["name"] } };
    const frame = pushed(hrStore, ADMIN, { linked: () => reader, reads: listing }).linked?.[NICK];
    expect(frame).toMatchObject({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", fields: { name: "Nick Daniel" }, app: "En Dash Org" });
    expect(Object.keys(frame && "fields" in frame ? frame.fields : {})).toEqual(["name"]);
    const worker = workerViewProps(hrStore, ADMIN, { manifest: { name: "offboarding", attach: "departure", cardinality: "one", reads: listing }, input: { node: { id: "d1" } }, linked: reader } as never).linked?.[NICK];
    expect(worker).toEqual(frame);
    // A far kind it lists nothing for: by its id alone.
    expect(pushed(hrStore, ADMIN, { linked: () => reader, reads: { edges: ["person"], fields: { departure: ["lastDay", "person"] } } }).linked?.[NICK]).toMatchObject({ label: "person-nick", fields: {} });
    expect(JSON.stringify(pushed(hrStore, ADMIN, { linked: () => reader, reads: { edges: ["person"], fields: { departure: ["lastDay", "person"] } } }).linked)).not.toContain(NAME);
    // A view that lists no fields is handed the far record whole.
    expect(pushed(hrStore, ADMIN, { linked: () => reader, reads: { edges: ["person"] } }).linked?.[NICK]).toMatchObject({ label: "Nick Daniel", fields: { name: "Nick Daniel", salary: 1 } });
  });

  it("names a record by its label where listed, else by its id", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const fields = (far: readonly string[]) => ({ edges: ["person"], fields: { departure: ["lastDay", "person", "leaver"], [FAR]: far } });
    const unnamed = pushed(hrStore, ADMIN, { linked: () => reader, computed: () => computedOn(hrStore.schema), reads: fields(["salary"]) });
    expect(unnamed.linked?.[NICK]).toMatchObject({ label: "person-nick", fields: { salary: 1 } });
    expect(unnamed.node).toMatchObject({ leaver: { id: NICK, kind: FAR, label: "person-nick" } });
    expect(JSON.stringify(unnamed)).not.toContain(NAME);
    const named = pushed(hrStore, ADMIN, { linked: () => reader, computed: () => computedOn(hrStore.schema), reads: fields(["label"]) });
    expect(named.linked?.[NICK]).toMatchObject({ label: "Nick Daniel", fields: {} });
    expect(named.node).toMatchObject({ leaver: { label: "Nick Daniel" } });
  });

  it("checks a listed far kind", () => {
    const { hrStore } = apps();
    expect(readsFieldsProblems(hrStore.schema, { attach: "departure", reads: { edges: ["person"], fields: { [FAR]: ["name"] } } } as never)).toEqual([]);
    expect(readsFieldsProblems(hrStore.schema, { attach: "departure", reads: { edges: [], fields: { [FAR]: ["name"] } } } as never)).toEqual([`The view reads the fields of "${FAR}", which no relation it reads (reads.edges) links to.`]);
    expect(readsFieldsProblems(hrStore.schema, { attach: "departure", reads: { edges: ["person"], fields: { "@nick/elsewhere/person": ["name"] } } } as never)).toHaveLength(1);
  });

  it("hands a host record by its kind's list", () => {
    const linked = z.string();
    Object.defineProperty((linked as unknown as { _zod: { def: object } })._zod.def, Symbol.for("@graview/core:linked"), { value: { address: "~host", kinds: ["app"], cardinality: "one", host: true }, enumerable: true });
    const app = defineNode("app", { fields: z.object({ name: z.string(), code: z.string().optional() }), label: (node) => `${(node as { name?: string }).name ?? ""}`.trim() || "nameless" });
    const pin = defineNode("pin", { fields: z.object({ app: linked.optional() }) });
    const schema = createSchema([app, pin]) as unknown as AnySchema;
    const read = () => ({ record: { address: "~host", kind: "app", id: "a1", label: "Blue Room", describe: "A line", fields: { name: "Blue Room", code: "c0de" } } });
    const hand = (fields: Record<string, readonly string[]>) => linkedHanded(schema, [{ id: "pin:1", kind: "pin", app: "app:a1" }], new Set(["app"]), read as never, { edges: ["app"], fields: { pin: ["app"], ...fields } });
    const cut = Object.values(hand({ app: ["code"] }).linked)[0]!;
    // Its own label reads a field the view does not list: by its id.
    expect(cut).toMatchObject({ id: "a1", label: "a1", fields: { code: "c0de" } });
    expect(cut).not.toHaveProperty("describe");
    expect(Object.values(hand({ app: ["name"] }).linked)[0]).toMatchObject({ label: "Blue Room", fields: { name: "Blue Room" } });
    expect(Object.values(hand({}).linked)[0]).toMatchObject({ label: "a1", fields: {} });
    expect(Object.values(hand({}).linked)[0]).not.toHaveProperty("describe");
    expect(Object.values(linkedHanded(schema, [{ id: "pin:1", kind: "pin", app: "app:a1" }], new Set(["app"]), read as never, { edges: ["app"] }).linked)[0]).toMatchObject({ label: "Blue Room", describe: "A line", fields: { name: "Blue Room", code: "c0de" } });
  });

  it("hands a computed value by the far kind's list", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const hand = (far: readonly string[]) => pushed(hrStore, ADMIN, { linked: () => reader, computed: () => computedOn(hrStore.schema), reads: { edges: ["person"], fields: { departure: ["person", "who"], [FAR]: far } } }).node;
    expect(hand(["salary"])).not.toHaveProperty("who");
    expect(hand(["name"])).toMatchObject({ who: NAME });
  });

  it("hands a computed value by the relation it reads a far field through", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const node = (departure: readonly string[], far: readonly string[]) => pushed(hrStore, ADMIN, { linked: () => reader, computed: () => computedOn(hrStore.schema), reads: { edges: ["person"], fields: { departure, [FAR]: far } } }).node;
    // A far field that shares its name with one of this kind's own, listed of this kind only.
    expect(node(["person", "who", "name"], ["label"])).not.toHaveProperty("who");
    expect(JSON.stringify(node(["person", "who", "name"], ["label"]))).not.toContain(NAME);
    expect(node(["person", "who", "name"], ["name"])).toMatchObject({ who: NAME });
    // A far field read in a filter over the relation's records.
    expect(node(["person", "paid"], ["name"])).not.toHaveProperty("paid");
    expect(node(["person", "paid"], ["salary"])).toHaveProperty("paid");
    // A far kind it lists nothing for.
    expect(pushed(hrStore, ADMIN, { linked: () => reader, computed: () => computedOn(hrStore.schema), reads: { edges: ["person"], fields: { departure: ["person", "who"] } } }).node).not.toHaveProperty("who");
  });

  it("judges a far field read along a relation here by the far kind's list", () => {
    const { hrStore } = apps();
    const says = (kind: string, name: string) => computedOn(hrStore.schema).says!(kind, name);
    const unread = (far: readonly string[]) => computedUnread({ edges: ["of", "person"], fields: { review: ["of", "leaving", "anyPaid"], departure: ["person", "name"], [FAR]: far } }, hrStore.schema as never, says, "review");
    expect([...unread(["label"])].sort()).toEqual(["anyPaid", "leaving"]);
    expect([...unread(["name"])]).toEqual(["anyPaid"]);
    expect([...unread(["name", "salary"])]).toEqual([]);
  });

  it("cuts every kind where a far kind it lists is one no relation links", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const node = pushed(hrStore, ADMIN, { linked: () => reader, reads: { edges: ["person"], fields: { "@nick/elsewhere/person": ["name"] } } }).node;
    expect(node).not.toHaveProperty("lastDay");
    expect(pushed(hrStore, ADMIN, { linked: () => reader, reads: { edges: ["person"], fields: { [FAR]: ["name"] } } }).node).toHaveProperty("lastDay");
  });

  it("checks a listed host kind", () => {
    const linked = z.string();
    Object.defineProperty((linked as unknown as { _zod: { def: object } })._zod.def, Symbol.for("@graview/core:linked"), { value: { address: "~host", kinds: ["app"], cardinality: "one", host: true }, enumerable: true });
    const schema = createSchema([defineNode("app", { fields: z.object({ name: z.string() }) }), defineNode("pin", { fields: z.object({ app: linked.optional() }) })]) as unknown as AnySchema;
    expect(readsFieldsProblems(schema, { attach: "pin", reads: { edges: ["app"], fields: { pin: ["app"], app: ["name", "label", "describe"] } } } as never)).toEqual([]);
    expect(readsFieldsProblems(schema, { attach: "pin", reads: { edges: [], fields: { pin: ["app"], app: ["name"] } } } as never)).toHaveLength(1);
  });
});

describe("security and reliability fixes 0.4.18: the check", () => {
  it("warns of a label that reads every field", () => {
    const contact = defineNode("contact", { fields: z.object({ name: z.string(), phone: z.string().optional() }), label: (node) => Object.entries({ ...(node as object) }).filter(([key]) => key !== "id" && key !== "kind").map(([, value]) => String(value)).join(" ") });
    const store = new Store<AnySchema>({ schema: createSchema([contact]) as unknown as AnySchema, snapshot: { nodes: [{ id: "contact:a", kind: "contact", name: "Ann", phone: "555" }] as never, edges: [] } });
    const warned = frameViewCheck({ name: "contacts", attach: "home", cardinality: "many", reads: { kinds: ["contact"], fields: { contact: ["name"] } } } as never, store as never, undefined);
    const said = warned.warnings.filter((one) => one.code === "frame-reads-label-unread");
    expect(said).toHaveLength(1);
    expect(said[0]!.message).toContain('"phone"');
  });
});
