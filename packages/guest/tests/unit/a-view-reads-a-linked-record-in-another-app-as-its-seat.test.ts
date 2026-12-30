import { linkedReads, readLinkedThrough, Store, type AnySchema, type GraviewApp, type LinkedViewer } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { linkedRecordsOver } from "@graview/core/linked";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { computedOn } from "../../src/host/computed.js";
import { checkFrameView, checkManifest, checkProposedManifest, workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * A VIEW READS A RECORD OF ANOTHER APP, AS ITS SEAT (HQ
 * feature:f-linked-records-in-views). A departure in an HR app links the
 * person leaving, a record of an Org app. A view of the departure was
 * handed only the kept id ("person:person-nick"), its manifest could not
 * read the relation, and a computed value through it came through empty.
 * Now its manifest reads the relation like any of its own, and the host
 * hands each linked record as the viewer's reader says it — its label and
 * the fields they may see there — or a marker in its place.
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
  kinds: {
    departure: {
      fields: { lastDay: { type: "date" } },
      edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" }, interviewer: { to: ["@nick/en-dash-org/person"], cardinality: "one" } },
      computed: { who: "person.name", ranBy: "interviewer.name", owns: "count(in(person, 'owner'))" },
    },
  },
  acts: { "add-departure": { title: "Add a departure", creates: "departure" } },
} as unknown as GraviewDocument;

const compiled = (doc: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};

const ADMIN: LinkedViewer = { kind: "human", id: "u:nick", roles: ["admin"] };
const MANAGER: LinkedViewer = { kind: "human", id: "u:ana", roles: ["manager"] };
const OUTSIDER: LinkedViewer = { kind: "human", id: "u:guest", roles: [] };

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
    snapshot: { nodes: [{ id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick", interviewer: "person:person-ana" }], edges: [] } as never,
  });
  const host = linkedRecordsOver({ "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer) => (viewer.roles ?? []).length > 0, href: (ref) => `/people/${ref.id}` } });
  return { hrStore, host };
}

/** The viewer's reader with every answer a view of d1 asks for in: the two people, and the walk from the person leaving. */
async function readerFor(viewer: LinkedViewer) {
  const { hrStore, host } = apps();
  const reads = linkedReads(host, viewer);
  const person = { address: "@nick/en-dash-org", kind: "person", id: "person-nick" };
  await Promise.all([reads.ask(person), reads.ask({ ...person, id: "person-ana" }), reads.askWalk({ from: person, direction: "in", relation: "owner" })]);
  return { hrStore, reader: reads.read };
}

const departure: WorkerViewManifest = { name: "offboarding", attach: "departure", cardinality: "one", reads: { edges: ["person", "interviewer"] } };
const asHuman = (viewer: LinkedViewer) => ({ kind: "human" as const, id: viewer.id!, roles: viewer.roles! });

describe("a view's manifest reads a relation to another app", () => {
  it("as it reads one of its own: checked, and proposed, with nothing said", () => {
    const { hrStore } = apps();
    expect(checkManifest(departure, hrStore)).toEqual([]);
    expect(checkProposedManifest(departure, hrStore)).toEqual([]);
    expect(checkManifest({ ...departure, reads: { edges: ["nonsense"] } }, hrStore)).toEqual(['The view reads the edge "nonsense", which no kind of this app declares.']);
  });

  it("hands a relation it reads nothing of where its reads.fields leaves the relation out (Graview HQ feature:f-view-declares-what-it-reads)", async () => {
    const { hrStore, reader } = await readerFor(MANAGER);
    const props = workerViewProps(hrStore, asHuman(MANAGER), { manifest: { ...departure, reads: { ...departure.reads, fields: { departure: ["lastDay", "interviewer"] } } }, input: { node: { id: "d1" } }, linked: reader });
    expect(props.edges).toContainEqual({ kind: "interviewer", from: "d1", to: "@nick/en-dash-org/person:person-ana" });
    expect(props.edges.some((edge) => edge.kind === "person")).toBe(false);
    expect(props.linked?.["@nick/en-dash-org/person:person-nick"]).toBeUndefined();
    expect(JSON.stringify(props)).not.toContain("person-nick");
  });

  it("as a frame view's does (HQ feature:f-frame-views-get-linked-reader)", () => {
    const { hrStore } = apps();
    expect(checkFrameView({ name: "frame", attach: "departure", cardinality: "one", reads: { edges: ["person"] } }, hrStore)).toEqual([]);
  });
});

describe("the linked record a view is handed", () => {
  it("is the far record as its own app tells the viewer: its label and the fields they may see there", async () => {
    const { hrStore, reader } = await readerFor(MANAGER);
    const props = workerViewProps(hrStore, asHuman(MANAGER), { manifest: departure, input: { node: { id: "d1" } }, linked: reader });
    const key = "@nick/en-dash-org/person:person-nick";
    expect(props.edges).toContainEqual({ kind: "person", from: "d1", to: key });
    expect(props.edges).toContainEqual({ kind: "interviewer", from: "d1", to: "@nick/en-dash-org/person:person-ana" });
    expect(props.linked?.[key]).toMatchObject({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", label: "Nick Daniel", app: "En Dash Org", href: "/people/person-nick", fields: { name: "Nick Daniel" } });
    // A field the far app keeps from this viewer is not handed.
    expect(JSON.stringify(props.linked)).not.toContain("salary");
    expect(props.node).toMatchObject({ person: "person:person-nick" });
  });

  it("is a marker, and nothing of the record, for a viewer who may not open the far app", async () => {
    const { hrStore, reader } = await readerFor(OUTSIDER);
    const props = workerViewProps(hrStore, asHuman(OUTSIDER), { manifest: departure, input: { node: { id: "d1" } }, linked: reader });
    expect(props.linked?.["@nick/en-dash-org/person:person-nick"]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", denied: true });
    expect(JSON.stringify(props)).not.toContain("Nick Daniel");
  });

  it("is not read where the host handed no reader, and is not handed where the manifest does not read its relation", () => {
    const { hrStore } = apps();
    const unread = workerViewProps(hrStore, asHuman(ADMIN), { manifest: departure, input: { node: { id: "d1" } } });
    expect(unread.linked?.["@nick/en-dash-org/person:person-nick"]).toEqual({ address: "@nick/en-dash-org", kind: "person", id: "person-nick", unread: true });
    const unasked = workerViewProps(hrStore, asHuman(ADMIN), { manifest: { ...departure, reads: { edges: ["interviewer"] } }, input: { node: { id: "d1" } } });
    expect(Object.keys(unasked.linked ?? {})).toEqual(["@nick/en-dash-org/person:person-ana"]);
  });
});

describe("a computed value a view is handed walks the link through the viewer's reader", () => {
  it("reads the far record's field, and walks on from it in its own app", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    const props = workerViewProps(hrStore, asHuman(ADMIN), { manifest: departure, input: { node: { id: "d1" } }, linked: reader, computed: computedOn(hrStore.schema) });
    expect(props.node).toMatchObject({ who: "Nick Daniel", ranBy: "Ana Ruiz", owns: 1 });
  });

  it("never walks the link through another seat's reader: one handed none reads it as not read", async () => {
    const { hrStore, reader } = await readerFor(ADMIN);
    // The page's own seat's reader, registered on the graph, as the provider registers it.
    readLinkedThrough(hrStore.graph, reader);
    const props = workerViewProps(hrStore, asHuman(OUTSIDER), { manifest: departure, input: { node: { id: "d1" } }, computed: computedOn(hrStore.schema) });
    expect(JSON.stringify(props)).not.toContain("Nick Daniel");
    expect(props.node).not.toHaveProperty("who");
    readLinkedThrough(hrStore.graph, undefined);
  });

  it("is what a view run headless draws from, with graview.linked reading the record", async () => {
    const { hrStore, reader } = await readerFor(MANAGER);
    const source =
      "graview.onProps((p) => { const [person] = graview.linked(p.node, 'person'); graview.render(graview.html`<p>${person.label} leaves; ${p.node.ranBy} ran the interview; owns ${p.node.owns}</p>`); });";
    const ran = await runWorkerViewHeadless({ store: hrStore, principal: asHuman(MANAGER), run: nodeIsolate(), manifest: departure, source, input: { node: { id: "d1" } }, linked: reader });
    if (!ran.ok) throw new Error(JSON.stringify(ran));
    expect(ran.description.text).toContain("Nick Daniel leaves; Ana Ruiz ran the interview; owns 1");
  });
});
