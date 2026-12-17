import { describe, expect, it } from "vitest";
import { checkApp } from "../../src/check.js";
import { proposes } from "../../src/permissions/policy.js";
import { editorRolesOf } from "../../src/rooms/kind.js";
import { rolesHeld } from "../../src/seat.js";
import { ADA, BO, servedOf, STAFF, workspaces, workspacesApp, WORKSPACES } from "../support/workspaces.js";

/**
 * A ROLE HELD IN A RECORD REACHES NO RECORD HELD BY NOBODY (Graview HQ
 * feature:f-sights-say-a-control-plane). A grant held in a record is
 * judged on everything its act reaches, not on its subject alone: the
 * other record of its kind the act names, and the record it would join the
 * subject to by the relation the role is read through. A person set aside
 * holds no role. A grant held in a record is never a grant of the whole
 * app. And what a declaration in code says is checked as a document's is.
 */
const withGrants = (grants: readonly object[]) => {
  const doc = structuredClone(WORKSPACES);
  doc.policy.grants.push(...(grants as never[]));
  return workspacesApp(doc);
};

describe("a role held in a record", () => {
  it("merges only into a record the seat holds the role in too", () => {
    const store = workspaces(withGrants([{ roles: ["person"], mutations: ["merge-workspace"], kinds: ["workspace"], heldIn: { as: ["owner"] } }]));
    // Ada owns North and is a plain member of South.
    expect(store.permits({ name: "merge-workspace", args: { id: "workspace:north", into: "workspace:south" } }, ADA).ok).toBe(false);
    expect(store.permits({ name: "merge-workspace", args: { id: "workspace:south", into: "workspace:north" } }, ADA).ok).toBe(false);
    store.apply({ name: "edit-workspace-member", args: { id: "wm:ada-south", role: "owner" } }, { author: STAFF });
    expect(store.permits({ name: "merge-workspace", args: { id: "workspace:north", into: "workspace:south" } }, ADA).ok).toBe(true);
  });

  it("moves a record only to a record the seat holds the role in", () => {
    const store = workspaces(withGrants([{ roles: ["person"], mutations: ["connect-workspace-invitation-invited-to-workspace"], kinds: ["workspace-invitation"], heldIn: { through: "invitedToWorkspace", as: ["owner", "admin"] } }]));
    const move = (id: string, to: string) => ({ name: "connect-workspace-invitation-invited-to-workspace", args: { id, to } });
    // Ada owns North, where the invitation is, and is only a member of South.
    expect(store.permits(move("inv:north", "workspace:south"), ADA).ok).toBe(false);
    expect(store.permits(move("inv:north", "workspace:north"), ADA).ok).toBe(true);
    // Bo admins South and holds nothing in North.
    expect(store.permits(move("inv:south", "workspace:north"), BO).ok).toBe(false);
  });

  it("is held by nobody once the person is set aside", () => {
    const store = workspaces();
    expect(rolesHeld(store, ADA, "workspace:north")).toEqual(["owner"]);
    store.apply({ name: "archive-account", args: { id: "account:ada" } }, { author: STAFF });
    expect(rolesHeld(store, ADA, "workspace:north")).toEqual([]);
    expect(servedOf(store, ADA, "workspace-invitation")).toEqual([]);
    expect(servedOf(store, ADA, "app")).toEqual([]);
  });

  it("is never read as a grant of the whole app", () => {
    expect(editorRolesOf({ grants: [{ roles: ["person"], mutations: "*", heldIn: { as: ["owner"] } }] })).toEqual([]);
    const policy = { grants: [{ roles: ["person"], mutations: ["edit-app"], kinds: ["app"], propose: ["edit-app"], heldIn: { as: ["owner"] } }] };
    expect(proposes(policy, ADA, "edit-app", "app")).toBe(false);
    expect(proposes(policy, ADA, "edit-app", "app", () => true)).toBe(true);
  });

  it("is checked in a declaration in code as in a document", () => {
    const app = workspacesApp();
    const fielded = { ...app, policy: { ...app.policy!, memberships: app.policy!.memberships!.map((one) => (one.kind === "app-member" ? { ...one, person: "role" } : one)) } };
    expect(checkApp(fielded).findings.map((finding) => finding.code)).toContain("membership-person-misses-people");
    const unread = { ...app, policy: { ...app.policy!, memberships: [] } };
    expect(checkApp(unread).findings.map((finding) => finding.code)).toEqual(expect.arrayContaining(["sight-held-in-no-membership", "grant-held-in-no-membership"]));
    expect(checkApp(app).findings.filter((finding) => finding.severity === "error")).toEqual([]);
  });

  it("warns where a role it is for may merge what memberships name", () => {
    const app = withGrants([{ roles: ["person"], mutations: ["merge-workspace"], kinds: ["workspace"], heldIn: { as: ["owner"] } }]);
    expect(checkApp(app).findings.filter((finding) => finding.code === "membership-self-granted").map((finding) => finding.message).join(" ")).toContain('"merge-workspace"');
  });
});
