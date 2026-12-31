import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { describePlace } from "../../src/describe.js";
import { logSeenBy, Store, type AnySchema, type Principal } from "../../src/index.js";
import { search } from "../../src/search.js";
import { seesEveryRecord } from "../../src/seen.js";
import { ADA, BO, servedOf, workspaces, workspacesApp, WORKSPACES } from "../support/workspaces.js";

/**
 * A ROLE HELD IN ONE WORKSPACE SHOWS ITS INVITATIONS AND NO OTHER (Graview
 * HQ feature:f-sights-say-a-control-plane). A seat's roles hold across the
 * whole app; a role in one workspace is a field on the record that joins
 * the person to it. Ada owns North and is a plain member of South, so she
 * is shown North's invitation and not South's, though she sees both
 * workspaces; Bo, South's admin, the other way round. Every surface a seat
 * reads by says the same.
 */
describe("a role held in one workspace", () => {
  it("shows that workspace's invitations and no other's", () => {
    const store = workspaces();
    expect(servedOf(store, ADA, "workspace-invitation")).toEqual(["inv:north"]);
    expect(servedOf(store, BO, "workspace-invitation")).toEqual(["inv:south"]);
    expect([store.sees(ADA, "inv:north"), store.sees(ADA, "inv:south")]).toEqual([true, false]);
  });

  it("and any role there shows the workspace and its members", () => {
    const store = workspaces();
    expect(servedOf(store, ADA, "workspace")).toEqual(["workspace:north", "workspace:south"]);
    expect(servedOf(store, BO, "workspace")).toEqual(["workspace:south"]);
    expect(servedOf(store, ADA, "workspace-member")).toEqual(["wm:ada-north", "wm:ada-south", "wm:bo-south"]);
    expect(servedOf(store, BO, "workspace-member")).toEqual(["wm:ada-south", "wm:bo-south"]);
  });

  it("is never a kind seen whole, so no id is minted past what it keeps", () => {
    const store = workspaces();
    const whole = seesEveryRecord(store as never, ADA);
    for (const kind of ["workspace", "workspace-member", "workspace-invitation", "app", "app-member"]) expect(whole(kind), kind).toBe(false);
  });

  it("holds on the served log, search and what a place says", () => {
    const store = workspaces();
    const served = JSON.stringify(logSeenBy(store, ADA));
    expect(served).not.toContain("inv:south");
    store.apply({ name: "edit-workspace-invitation", args: { id: "inv:south", email: "di@south.example" } }, { author: BO });
    expect(JSON.stringify(logSeenBy(store, ADA))).not.toContain("south.example");
    expect(JSON.stringify(logSeenBy(store, BO))).toContain("south.example");
    expect(search(store, "south", { principal: ADA }).hits.flatMap((hit) => ("id" in hit ? [hit.id] : []))).not.toContain("inv:south");
    const described = describePlace(store, ADA, "workspace-invitations", { app: workspacesApp() });
    if (described.ok) expect(described.description.text).not.toContain("south.example");
  });

  it("is the person's for an agent acting for them, and for an account bound to their record", () => {
    const store = workspaces();
    const agent: Principal = { kind: "agent", id: "agent:helper", roles: ["person"], onBehalfOf: ADA };
    expect(servedOf(store, agent, "workspace-invitation")).toEqual(["inv:north"]);
    const app = workspacesApp();
    const bound = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      policy: app.policy!,
      snapshot: { nodes: store.graph.allNodes().map((node) => (node.id === "account:ada" ? { ...node, $seat: "user:ada" } : node)) as never, edges: store.graph.allEdges() as never },
    });
    expect(servedOf(bound, { kind: "human", id: "user:ada", roles: ["person"] }, "workspace-invitation")).toEqual(["inv:north"]);
    expect(servedOf(bound, { kind: "human", id: "user:other", roles: ["person"] }, "workspace-invitation")).toEqual([]);
  });

  it("is nobody's on a seat every signed-out visitor shares", () => {
    const store = workspaces();
    expect(servedOf(store, { kind: "human", id: "account:ada", roles: ["person"], shared: true }, "workspace-invitation")).toEqual([]);
  });

  it("reads the membership kind a sight names, where it names one", () => {
    const named = structuredClone(WORKSPACES) as { policy: { sees: Record<string, unknown>[] } };
    named.policy.sees = named.policy.sees.map((sight) => (sight["name"] === "invitations" ? { ...sight, heldIn: { ...(sight["heldIn"] as object), by: "workspace-member" } } : sight));
    expect(servedOf(workspaces(workspacesApp(named)), ADA, "workspace-invitation")).toEqual(["inv:north"]);
  });
});
