import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp, type LinkedRecords, type LinkedViewer } from "../../src/index.js";
import type { GraviewDocument } from "../../src/document/index.js";
import { linkedRecordsOver } from "../../src/linked.js";

/**
 * Two apps, one linking the other (HQ feature:f-linked-records-in-views):
 * an HR app whose departure links the person leaving, a record of an Org
 * app, where components are owned and seconded by people. A manager may
 * open Org but not see its systems; an outsider may not open it at all.
 */
export const org = (): GraviewDocument =>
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
        edges: { owner: { to: ["person"], cardinality: "one" }, second: { to: ["person"], cardinality: "one" }, part: { to: ["component"], cardinality: "many" } },
        label: "{name}",
      },
      system: { fields: { name: { type: "string", required: true } }, edges: { owner: { to: ["person"], cardinality: "one" } }, label: "{name}" },
    },
    acts: { "add-person": { title: "Add a person", creates: "person" } },
  }) as unknown as GraviewDocument;

/** The HR app: a departure links the person leaving, and a team links the people on it. */
export const hr = (): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "En Dash HR",
    kinds: {
      departure: {
        fields: { lastDay: { type: "date" } },
        edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one" } },
        computed: { who: "person.name" },
      },
      team: {
        fields: { name: { type: "string", required: true } },
        edges: { people: { to: ["@nick/en-dash-org/person"], cardinality: "many" } },
        label: "{name}",
      },
    },
    acts: { "add-departure": { title: "Add a departure", creates: "departure" }, "add-team": { title: "Add a team", creates: "team" } },
  }) as unknown as GraviewDocument;

export function compiled(doc: unknown): GraviewApp<AnySchema> {
  const result = compileDocument(doc, { today: () => "2026-12-09" });
  if (!result.ok) throw new Error(`the document compiles: ${JSON.stringify(result.findings.filter((f) => f.severity === "error"))}`);
  return result.app as GraviewApp<AnySchema>;
}

export const ADMIN: LinkedViewer = { kind: "human", id: "u:nick", roles: ["admin"] };
export const MANAGER: LinkedViewer = { kind: "human", id: "u:ana", roles: ["manager"] };
export const OUTSIDER: LinkedViewer = { kind: "human", id: "u:guest", roles: [] };

export const ORG = "@nick/en-dash-org";
export const NICK = { address: ORG, kind: "person", id: "person-nick" };
export const ANA = { address: ORG, kind: "person", id: "person-ana" };
export const BILLING = { address: ORG, kind: "component", id: "c-billing" };

/** Both apps' stores, and the host that reads Org's records as a viewer. */
export function twoApps(doc: GraviewDocument = hr()): { orgStore: Store<AnySchema>; hrStore: Store<AnySchema>; host: LinkedRecords } {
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
        { id: "c-invoices", kind: "component", name: "Invoices" },
        { id: "c-payroll", kind: "system", name: "Payroll" },
      ],
      edges: [
        { id: "e1", kind: "owner", from: "c-billing", to: "person-nick" },
        { id: "e2", kind: "owner", from: "c-payroll", to: "person-nick" },
        { id: "e3", kind: "second", from: "c-search", to: "person-nick" },
        { id: "e4", kind: "owner", from: "c-search", to: "person-ana" },
        { id: "e5", kind: "part", from: "c-billing", to: "c-invoices" },
      ],
    } as never,
  });
  const hrApp = compiled(doc);
  const hrStore = new Store<AnySchema>({
    schema: hrApp.schema,
    mutations: hrApp.mutations ?? [],
    invariants: hrApp.invariants ?? [],
    snapshot: {
      nodes: [
        { id: "d1", kind: "departure", lastDay: "2026-12-31", person: "person:person-nick" },
        { id: "t1", kind: "team", name: "Platform", people: ["person:person-nick", "person:person-ana"] },
      ],
      edges: [],
    } as never,
  });
  const host = linkedRecordsOver({ [ORG]: { store: orgStore, name: "En Dash Org", opens: (viewer) => (viewer.roles ?? []).length > 0 } });
  return { orgStore, hrStore, host };
}
