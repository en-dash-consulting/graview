import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { createSchema, defineNode, logSeenBy, redact, seatLens, sees, seenBy, seesId, Store, z, type AnySchema, type Operation, type Policy, type Principal, type Sight } from "../../src/index.js";
import { seesEveryRecord } from "../../src/seen.js";

/**
 * A PUBLIC WORKSPACE SHOWS ITS VISITORS NONE OF ITS MEMBERS' APPS (Graview
 * HQ feature:f-sights-say-a-control-plane).
 *
 * A workspace is seen by its members while it is open, and by everybody
 * while it is public, as a page. An app follows its workspace — but only
 * as its members see it: `follows: { relation, seenBy }` names the sight
 * the workspace must be seen by. A seat that sees a workspace only as the
 * public does sees none of its apps, on every surface, and sees them once
 * the workspace opens to it, though no op touched an app. Bare `follows`
 * keeps its meaning: any sight will do.
 */
const workspace = defineNode("workspace", { fields: z.object({ title: z.string(), open: z.boolean(), public: z.boolean() }) });
const app = defineNode("app", { fields: z.object({ title: z.string(), workspace: z.string().optional(), secret: z.string().optional() }) });
const schema = createSchema([workspace, app]) as unknown as AnySchema;

const MEMBERS: Sight = { name: "workspace-members", roles: ["person"], kinds: ["workspace"], where: { field: "open", is: [true] } };
const PUBLIC: Sight = { name: "public-page", roles: "*", kinds: ["workspace"], where: { field: "public", is: [true] } };
const policyWith = (appSights: readonly Sight[]): Policy => ({ grants: [{ roles: "*", mutations: "*" }], sees: [MEMBERS, PUBLIC, ...appSights] });

const BY_MEMBERS = policyWith([{ roles: ["person"], kinds: ["app"], follows: { relation: "workspace", seenBy: ["workspace-members"] } }]);
const BARE = policyWith([{ roles: ["person"], kinds: ["app"], follows: "workspace" }]);

const person: Principal = { kind: "human", id: "person:ada", roles: ["person"] };
const agent: Principal = { kind: "agent", id: "agent:ada", roles: ["person"], onBehalfOf: person };
const host: Principal = { kind: "system", id: "host" };

const op = (seq: number, primitives: Operation["primitives"]): Operation => ({
  id: `op${seq + 1}`,
  seq,
  batch: `batch:${seq + 1}`,
  author: { kind: "human", id: "u9" },
  intent: `step ${seq}`,
  mutation: null,
  primitives,
  inverse: [],
  reads: [],
  writes: [],
  at: "2026-12-17T00:00:00.000Z",
});

const made = [
  op(0, [{ op: "add-node", node: { id: "workspace:w", kind: "workspace", title: "Acme", open: false, public: true } }]),
  op(1, [{ op: "add-node", node: { id: "app:a", kind: "app", title: "Roadmap", workspace: "workspace:w", secret: "s3" } }]),
];

function opened(policy: Policy): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema, policy });
  store.receive(made);
  return store;
}

const fresh = (store: Store<AnySchema>, seat: Principal): Operation[] => redact(store.log.all(), seatLens(store, seat));
const holds = (store: Store<AnySchema>, seat: Principal) => seenBy(store, seat).graph.allNodes().map((node) => node.id).sort();

describe("a public workspace shows its visitors none of its members' apps", () => {
  it("bare, an app follows its workspace by any sight, the public page among them", () => {
    const store = opened(BARE);
    expect(holds(store, person)).toEqual(["app:a", "workspace:w"]);
  });

  it("said with the sight it is seen by, the public page is not enough", () => {
    const store = opened(BY_MEMBERS);
    expect(sees(store.policy, person, store.graph.getNode("app:a")!, store.graph)).toBe(false);
    expect(holds(store, person)).toEqual(["workspace:w"]);
    expect(holds(store, agent)).toEqual(["workspace:w"]);
    expect(seesId(store, person)("app:a")).toBe(false);
    expect(JSON.stringify(logSeenBy(store, person))).not.toContain("app:a");
    expect(seesEveryRecord(store, person)("app")).toBe(false);
  });

  it("and the app comes into sight once its workspace opens to its members, though nothing touched the app", () => {
    const store = opened(BY_MEMBERS);
    expect(JSON.stringify(logSeenBy(store, person))).not.toContain("Roadmap");
    store.receive([op(2, [{ op: "patch-node", id: "workspace:w", before: { open: false }, after: { open: true } }])]);
    expect(holds(store, person)).toEqual(["app:a", "workspace:w"]);
    const kept = logSeenBy(store, person);
    expect(kept).toEqual(fresh(store, person));
    expect(JSON.stringify(kept)).toContain("Roadmap");
    // And out again once it closes, the kept log with it.
    store.receive([op(3, [{ op: "patch-node", id: "workspace:w", before: { open: true }, after: { open: false } }])]);
    expect(holds(store, person)).toEqual(["workspace:w"]);
    const again = logSeenBy(store, person);
    expect(again).toEqual(fresh(store, person));
    expect(JSON.stringify(again)).not.toContain("Roadmap");
  });

  it("a sight it names that does not show the seat, by its roles, does not count", () => {
    const store = opened(policyWith([{ roles: ["person"], kinds: ["app"], follows: { relation: "workspace", seenBy: ["staff-view"] } }, { name: "staff-view", roles: ["staff"], kinds: ["workspace"] }]));
    expect(holds(store, person)).toEqual(["workspace:w"]);
    expect(holds(store, { kind: "human", id: "person:bo", roles: ["person", "staff"] })).toEqual(["app:a", "workspace:w"]);
  });

  it("a name no sight has shows nothing", () => {
    const store = opened(policyWith([{ roles: ["person"], kinds: ["app"], follows: { relation: "workspace", seenBy: ["nobody"] } }]));
    expect(holds(store, person)).toEqual(["workspace:w"]);
  });

  it("a removed app, judged without its links, is not seen", () => {
    const store = opened(BY_MEMBERS);
    store.receive([op(2, [{ op: "patch-node", id: "workspace:w", before: { open: false }, after: { open: true } }])]);
    expect(seesId(store, person)("app:a")).toBe(true);
    store.receive([op(3, [{ op: "remove-node", node: { id: "app:a", kind: "app", title: "Roadmap", workspace: "workspace:w", secret: "s3" } }])]);
    expect(seesId(store, person)("app:a")).toBe(false);
    expect(logSeenBy(store, person)).toEqual(fresh(store, person));
  });

  it("a sight that keeps a field asks the same: the field comes only by the sight whose workspace is seen as it names", () => {
    const policy = policyWith([
      { roles: ["person"], kinds: ["app"], follows: "workspace", hide: ["secret"] },
      { roles: ["person"], kinds: ["app"], follows: { relation: "workspace", seenBy: ["workspace-members"] } },
    ]);
    const store = opened(policy);
    const shown = seenBy(store, person).graph.getNode("app:a") as Record<string, unknown> | undefined;
    expect(shown?.["title"]).toBe("Roadmap");
    expect(shown && Object.hasOwn(shown, "secret")).toBe(false);
    expect(JSON.stringify(logSeenBy(store, person))).not.toContain("s3");
    store.applyPrimitives([{ op: "patch-node", id: "workspace:w", before: { open: false }, after: { open: true } }], { author: host });
    expect((seenBy(store, person).graph.getNode("app:a") as Record<string, unknown> | undefined)?.["secret"]).toBe("s3");
  });
});
