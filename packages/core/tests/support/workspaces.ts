import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/*
 * A CONTROL PLANE IN MINIATURE (Graview HQ feature:f-sights-say-a-control-plane):
 * accounts, workspaces and the apps in them, who is a member of which
 * workspace and app and as what, and the invitations a workspace sends.
 * Every role is held in one record — a member is an owner of one workspace
 * and nothing in the next — and every sight reads it from the membership
 * records (`heldIn`), the one primitive the tests that import this hold.
 */
export const WORKSPACES = {
  format: "graview-document",
  formatVersion: 2,
  name: "Workspaces",
  kinds: {
    account: { people: true, fields: { name: { type: "string", required: true } } },
    workspace: { fields: { name: { type: "string", required: true } } },
    "workspace-member": {
      membership: { of: "memberWorkspace", person: "memberAccount", role: "role" },
      fields: { role: { type: "enum", options: ["owner", "admin", "member"], required: true } },
      edges: {
        memberWorkspace: { to: ["workspace"], cardinality: "one" },
        memberAccount: { to: ["account"], cardinality: "one" },
      },
    },
    "workspace-invitation": {
      fields: { email: { type: "string", required: true } },
      edges: { invitedToWorkspace: { to: ["workspace"], cardinality: "one" } },
    },
    app: {
      fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["live", "archived"], required: true } },
      edges: { inWorkspace: { to: ["workspace"], cardinality: "one" } },
    },
    "app-member": {
      membership: { of: "seatApp", person: "seatAccount", role: "role" },
      fields: { role: { type: "enum", options: ["owner", "editor", "viewer"], required: true } },
      edges: {
        seatApp: { to: ["app"], cardinality: "one" },
        seatAccount: { to: ["account"], cardinality: "one" },
      },
    },
  },
  roles: ["person", "staff"],
  policy: {
    grants: [
      { roles: ["staff"], mutations: "*" },
      { roles: ["person"], mutations: ["edit-workspace-invitation", "remove-workspace-invitation"], kinds: ["workspace-invitation"], heldIn: { through: "invitedToWorkspace", as: ["owner", "admin"] } },
      { roles: ["person"], mutations: ["edit-app"], kinds: ["app"], heldIn: { as: ["owner", "editor"] } },
    ],
    sees: [
      { roles: ["staff"], kinds: ["account", "workspace", "workspace-member", "workspace-invitation", "app", "app-member"] },
      { roles: ["person"], kinds: ["account"], own: true },
      { roles: ["person"], kinds: ["workspace"], heldIn: {} },
      { name: "workspace-members", roles: ["person"], kinds: ["workspace-member"], heldIn: { through: "memberWorkspace" } },
      { name: "invitations", roles: ["person"], kinds: ["workspace-invitation"], heldIn: { through: "invitedToWorkspace", as: ["owner", "admin"] } },
      { name: "live-apps", roles: ["person"], kinds: ["app"], unless: { field: "status", is: ["archived"] }, heldIn: {} },
      { name: "archived-owner", roles: ["person"], kinds: ["app"], where: { field: "status", is: ["archived"] }, heldIn: { as: ["owner"] } },
      { roles: ["person"], kinds: ["app-member"], heldIn: { through: "seatApp" } },
    ],
  },
};

export function workspacesApp(document: unknown = WORKSPACES): GraviewApp {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app;
}

export const ADA: Principal = { kind: "human", id: "account:ada", roles: ["person"] };
export const BO: Principal = { kind: "human", id: "account:bo", roles: ["person"] };
export const STAFF: Principal = { kind: "human", id: "account:staff", roles: ["staff"] };

/**
 * Two workspaces: Ada owns North and is a plain member of South; Bo admins
 * South. Each sends an invitation. North holds a live app and an archived
 * one, Ada their owner; South's app has Ada as a viewer.
 */
export function workspaces(app: GraviewApp = workspacesApp()): Store<AnySchema> {
  const node = (id: string, kind: string, fields: Record<string, unknown>) => ({ id, kind, ...fields });
  const edge = (from: string, kind: string, to: string) => ({ from, kind, to });
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        node("account:ada", "account", { name: "Ada" }),
        node("account:bo", "account", { name: "Bo" }),
        node("workspace:north", "workspace", { name: "North" }),
        node("workspace:south", "workspace", { name: "South" }),
        node("wm:ada-north", "workspace-member", { role: "owner" }),
        node("wm:ada-south", "workspace-member", { role: "member" }),
        node("wm:bo-south", "workspace-member", { role: "admin" }),
        node("inv:north", "workspace-invitation", { email: "cy@north.test" }),
        node("inv:south", "workspace-invitation", { email: "di@south.test" }),
        node("app:north-live", "app", { name: "North live", status: "live" }),
        node("app:north-old", "app", { name: "North old", status: "archived" }),
        node("app:south", "app", { name: "South app", status: "live" }),
        node("am:ada-north-live", "app-member", { role: "owner" }),
        node("am:ada-north-old", "app-member", { role: "owner" }),
        node("am:ada-south", "app-member", { role: "viewer" }),
      ] as never,
      edges: [
        edge("wm:ada-north", "memberWorkspace", "workspace:north"),
        edge("wm:ada-north", "memberAccount", "account:ada"),
        edge("wm:ada-south", "memberWorkspace", "workspace:south"),
        edge("wm:ada-south", "memberAccount", "account:ada"),
        edge("wm:bo-south", "memberWorkspace", "workspace:south"),
        edge("wm:bo-south", "memberAccount", "account:bo"),
        edge("inv:north", "invitedToWorkspace", "workspace:north"),
        edge("inv:south", "invitedToWorkspace", "workspace:south"),
        edge("app:north-live", "inWorkspace", "workspace:north"),
        edge("app:north-old", "inWorkspace", "workspace:north"),
        edge("app:south", "inWorkspace", "workspace:south"),
        edge("am:ada-north-live", "seatApp", "app:north-live"),
        edge("am:ada-north-live", "seatAccount", "account:ada"),
        edge("am:ada-north-old", "seatApp", "app:north-old"),
        edge("am:ada-north-old", "seatAccount", "account:ada"),
        edge("am:ada-south", "seatApp", "app:south"),
        edge("am:ada-south", "seatAccount", "account:ada"),
      ] as never,
    },
  });
}

/** The ids of a kind a seat is served. */
export const servedOf = (store: Store<AnySchema>, seat: Principal, kind: string): string[] =>
  store
    .seenBy(seat)
    .graph.allNodes()
    .filter((node) => node.kind === kind)
    .map((node) => node.id)
    .sort();
