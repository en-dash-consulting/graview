import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { computedValues } from "../../src/blocks.js";
import { linkedReads, readLinkedThrough, Store, type AnySchema, type GraviewApp, type LinkedViewer } from "../../src/index.js";
import type { GraviewDocument } from "../../src/document/index.js";
import { linkedRecordsOver } from "../../src/linked.js";

/**
 * HQ feature:f-linked-records-in-views. A departure in an HR app links the
 * person leaving, who is a record of an Org app. Its computed values read
 * the person's name through the link, and walk on from the person inside
 * the Org app — what they own, what they second — as whoever is looking:
 * a manager who may open Org but not see its private components, an
 * outsider who may not open Org at all.
 */
const org = (): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "En Dash Org",
    roles: ["admin", "manager"],
    policy: {
      grants: [{ roles: ["admin"], mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["person", "component", "system"] },
        { roles: ["manager"], kinds: ["person", "component"] },
      ],
    },
    kinds: {
      person: { fields: { name: { type: "string", required: true } }, label: "{name}" },
      component: {
        fields: { name: { type: "string", required: true } },
        edges: { owner: { to: ["person"], cardinality: "one" }, second: { to: ["person"], cardinality: "one" } },
        label: "{name}",
      },
      // Kept from managers: a walk never reaches one for them.
      system: { fields: { name: { type: "string", required: true } }, edges: { owner: { to: ["person"], cardinality: "one" } }, label: "{name}" },
    },
    acts: { "add-person": { title: "Add a person", creates: "person" } },
  }) as unknown as GraviewDocument;

const hr = (): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "En Dash HR",
    kinds: {
      departure: {
        fields: { lastDay: { type: "date" } },
        edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" } },
        computed: {
          who: "person.name",
          owns: "in(person, 'owner')",
          ownsCount: "count(in(person, 'owner'))",
          handsOver: "count(in(person, 'owner') | in(person, 'second'))",
        },
      },
    },
    acts: { "add-departure": { title: "Add a departure", creates: "departure" } },
    rules: {
      "hands-everything-over": { title: "Hands everything over", over: "departure", require: "count(in(person, 'owner')) == 0", says: "{who} still owns something" },
    },
  }) as unknown as GraviewDocument;

function compiled(doc: unknown): GraviewApp<AnySchema> {
  const result = compileDocument(doc, { today: () => "2026-12-09" });
  if (!result.ok) throw new Error(`the document compiles: ${JSON.stringify(result.findings.filter((f) => f.severity === "error"))}`);
  return result.app as GraviewApp<AnySchema>;
}

const ADMIN: LinkedViewer = { kind: "human", id: "u:nick", roles: ["admin"] };
const MANAGER: LinkedViewer = { kind: "human", id: "u:ana", roles: ["manager"] };
const OUTSIDER: LinkedViewer = { kind: "human", id: "u:guest", roles: [] };

function twoApps() {
  const orgApp = compiled(org());
  const orgStore = new Store<AnySchema>({
    schema: orgApp.schema,
    mutations: orgApp.mutations ?? [],
    ...(orgApp.policy ? { policy: orgApp.policy } : {}),
    snapshot: {
      nodes: [
        { id: "person-nick", kind: "person", name: "Nick Daniel" },
        { id: "person-ana", kind: "person", name: "Ana Ruiz" },
        { id: "c-billing", kind: "component", name: "Billing" },
        { id: "c-search", kind: "component", name: "Search" },
        { id: "c-payroll", kind: "system", name: "Payroll" },
      ],
      edges: [
        { id: "e1", kind: "owner", from: "c-billing", to: "person-nick" },
        { id: "e2", kind: "owner", from: "c-payroll", to: "person-nick" },
        { id: "e3", kind: "second", from: "c-search", to: "person-nick" },
        { id: "e4", kind: "owner", from: "c-search", to: "person-ana" },
      ],
    } as never,
  });
  const hrApp = compiled(hr());
  const hrStore = new Store<AnySchema>({
    schema: hrApp.schema,
    mutations: hrApp.mutations ?? [],
    invariants: hrApp.invariants ?? [],
    snapshot: { nodes: [{ id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick" }], edges: [] } as never,
  });
  const host = linkedRecordsOver({
    "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer) => (viewer.roles ?? []).length > 0, href: (ref) => `/${ref.kind}s/${ref.id}` },
  });
  return { orgStore, hrApp, hrStore, host };
}

/** The HR store reading as one viewer, with every answer its computed values ask for in. */
async function readingAs(viewer: LinkedViewer) {
  const apps = twoApps();
  const reads = linkedReads(apps.host, viewer);
  readLinkedThrough(apps.hrStore.graph, reads.read);
  const values = () => computedValues(apps.hrStore.schema, apps.hrStore.graph as never, apps.hrStore.graph.getNode("d1") as never, { today: "2026-12-09" }).values;
  // Asked as read: the link first, then each walk from it, each answer in before the next reading.
  for (let round = 0; round < 3; round++) {
    values();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { ...apps, reads, values };
}

const labels = (value: unknown) => (value as { label: string }[]).map((one) => one.label);

describe("the checker leaves a walk from a link to the far app", () => {
  it("and still judges a walk from a relation of this app, though another kind links another app by the same name", () => {
    const doc = hr() as unknown as { kinds: Record<string, unknown> };
    const local = { ...doc, kinds: { ...doc.kinds, team: { fields: { name: { type: "string" } }, edges: { person: { to: ["departure"] } }, computed: { strays: "count(in(person, 'typo'))" } } } };
    const findings = compileDocument(local).findings.filter((f) => f.severity === "error");
    expect(findings.map((f) => [f.code, f.path])).toEqual([["computed-edge", "kinds.team.computed.strays"]]);
    expect(compileDocument(hr()).findings.filter((f) => f.severity === "error")).toEqual([]);
    // Inside a where, the name is the member's: a departure's link, walked on in its own app.
    const members = { ...doc, kinds: { ...doc.kinds, team: { fields: { name: { type: "string" } }, edges: { has: { to: ["departure"] } }, computed: { handing: "count(out('has') where count(in(person, 'owner')) > 0)" } } } };
    expect(compileDocument(members).findings.filter((f) => f.severity === "error")).toEqual([]);
  });
});

describe("a computed value walks a linked record as the viewer", () => {
  it("reads the far record's field through the link (person.name)", async () => {
    const { values } = await readingAs(ADMIN);
    expect(values()["who"]).toBe("Nick Daniel");
  });

  it("walks on from it inside its own app: what that person owns there, and what they second", async () => {
    const { values } = await readingAs(ADMIN);
    expect(labels(values()["owns"])).toEqual(["Billing", "Payroll"]);
    expect(values()["ownsCount"]).toBe(2);
    expect(values()["handsOver"]).toBe(3);
  });

  it("reaches only what the viewer may see in the far app", async () => {
    const { values } = await readingAs(MANAGER);
    expect(values()["who"]).toBe("Nick Daniel");
    expect(labels(values()["owns"])).toEqual(["Billing"]);
    expect(values()["handsOver"]).toBe(2);
  });

  it("reaches nothing, and reads nothing, for a viewer who may not open the far app", async () => {
    const { values, host } = await readingAs(OUTSIDER);
    expect(values()["who"]).toBeUndefined();
    expect(values()["owns"] ?? []).toEqual([]);
    expect(await host.walk!({ from: { address: "@nick/en-dash-org", kind: "person", id: "person-nick" }, direction: "in", relation: "owner" }, OUTSIDER)).toEqual({ denied: true });
  });

  it("judges a rule through the walk, as the viewer", async () => {
    const { hrStore } = await readingAs(ADMIN);
    expect(hrStore.violations().map((one) => one.message)).toEqual(["Nick Daniel still owns something"]);
  });

  it("is asked of the host once per walk and viewer, and a relation the far app lacks reaches nothing", async () => {
    const apps = twoApps();
    let asked = 0;
    const counting = { ...apps.host, walk: (...args: Parameters<NonNullable<typeof apps.host.walk>>) => (asked++, apps.host.walk!(...args)) };
    const reads = linkedReads(counting, ADMIN);
    expect(reads.viewer).toBe(ADMIN);
    const walk = { from: { address: "@nick/en-dash-org", kind: "person", id: "person-nick" }, direction: "in" as const, relation: "owner" };
    expect(reads.read.walk!(walk)).toEqual({ unread: true });
    expect(reads.read.walk!(walk)).toEqual({ unread: true });
    await reads.askWalk(walk);
    expect(asked).toBe(1);
    expect(labels((reads.read.walk!(walk) as { records: unknown }).records)).toEqual(["Billing", "Payroll"]);
    expect(await apps.host.walk!({ ...walk, relation: "nonsense" }, ADMIN)).toBeNull();
  });

  it("reads a walk as unread where the host cannot walk, and never throws", async () => {
    const apps = twoApps();
    const { walk: _, ...noWalk } = apps.host;
    const reads = linkedReads(noWalk, ADMIN);
    readLinkedThrough(apps.hrStore.graph, reads.read);
    await reads.ask({ address: "@nick/en-dash-org", kind: "person", id: "person-nick" });
    const values = computedValues(apps.hrStore.schema, apps.hrStore.graph as never, apps.hrStore.graph.getNode("d1") as never, { today: "2026-12-09" }).values;
    expect(values["who"]).toBe("Nick Daniel");
    expect(values["owns"] ?? []).toEqual([]);
  });
});
