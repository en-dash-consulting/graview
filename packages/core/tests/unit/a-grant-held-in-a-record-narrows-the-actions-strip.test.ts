import { describe, expect, it } from "vitest";
import { ADA, BO, STAFF, workspaces } from "../support/workspaces.js";

/**
 * A GRANT HELD IN A RECORD NARROWS WHAT A SEAT MAY RUN (Graview HQ
 * feature:f-sights-say-a-control-plane). "A workspace's owners and admins
 * manage its invitations" is a grant on the act's subject: the store runs
 * it only where the seat holds one of those roles in the workspace the
 * invitation names, so the actions strip — which asks the store of each
 * record — never offers an act the store would refuse.
 */
const edit = (id: string) => ({ name: "edit-workspace-invitation", args: { id, email: "x@example.test" } });

describe("a grant held in a record", () => {
  it("is run where the seat holds the role, and refused elsewhere, saying why", () => {
    const store = workspaces();
    expect(store.permits(edit("inv:north"), ADA).ok).toBe(true);
    // An invitation she may not see is refused as one that is not there: its kind is not said.
    expect(store.permits(edit("inv:south"), ADA).ok).toBe(false);
    expect(store.permits(edit("inv:south"), BO).ok).toBe(true);
    expect(store.permits(edit("inv:north"), BO).ok).toBe(false);
    expect(() => store.apply(edit("inv:south"), { author: ADA })).toThrow();
    expect(() => store.apply(edit("inv:north"), { author: ADA })).not.toThrow();
  });

  it("reads the role in the record itself without `through`", () => {
    const store = workspaces();
    expect(store.permits({ name: "edit-app", args: { id: "app:north-live", name: "Renamed" } }, ADA).ok).toBe(true);
    // A viewer of South's app sees it and holds no role the grant names: told where she would.
    const refused = store.permits({ name: "edit-app", args: { id: "app:south", name: "Renamed" } }, ADA);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.refusal.message).toContain("only where you are an owner or an editor of what it is on");
  });

  it("is offered as an act the seat has, and judged on each record", () => {
    const store = workspaces();
    expect(store.permittedMutations(ADA).map((mutation) => mutation.name)).toContain("edit-workspace-invitation");
  });

  it("stops at once when the role is lowered, the membership set aside or removed", () => {
    const lowered = workspaces();
    lowered.apply({ name: "edit-workspace-member", args: { id: "wm:ada-north", role: "member" } }, { author: STAFF });
    expect(lowered.permits(edit("inv:north"), ADA).ok).toBe(false);
    const archived = workspaces();
    archived.apply({ name: "archive-workspace-member", args: { id: "wm:ada-north" } }, { author: STAFF });
    expect(archived.permits(edit("inv:north"), ADA).ok).toBe(false);
    const removed = workspaces();
    removed.apply({ name: "remove-workspace-member", args: { id: "wm:ada-north" } }, { author: STAFF });
    expect(removed.permits(edit("inv:north"), ADA).ok).toBe(false);
  });

  it("is the person's for an agent acting for them", () => {
    const store = workspaces();
    const agent = { kind: "agent" as const, id: "agent:helper", roles: ["person"], onBehalfOf: ADA };
    expect(store.permits(edit("inv:north"), agent).ok).toBe(true);
    expect(store.permits(edit("inv:south"), agent).ok).toBe(false);
  });
});
