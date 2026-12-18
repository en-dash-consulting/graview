import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { WORKSPACES } from "../../../core/tests/support/workspaces.js";
import { createStudio } from "../../src/index.js";
import { heldInOf, sightHeld, sightHeldFields } from "../../src/sight-held.js";

/**
 * A ROLE HELD IN A RECORD KEEPS IT THROUGH THE STUDIO (Graview HQ
 * feature:f-sights-say-a-control-plane). A sight or a grant held in a
 * record, and the kinds that say who holds which role, are carried through
 * the studio's graph of the declaration whole: dropped, a sight held in a
 * record would show the whole kind and a grant would run on every record.
 * What it cannot read it holds as held by nobody; a membership changed is
 * the named edit `set-membership`.
 */
const document = WORKSPACES as unknown as GraviewDocument;
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error("the fixture must compile");

describe("a role held in a record, in the studio", () => {
  it("comes back from the studio's graph as it went in: sights, grants and memberships", () => {
    const studio = createStudio(compiled.app as never, { document });
    const back = studio.declaration().policy!;
    expect(back.sees!.filter((sight) => sight.heldIn).map((sight) => sight.heldIn)).toEqual(compiled.app.policy!.sees!.filter((sight) => sight.heldIn).map((sight) => sight.heldIn));
    expect(back.grants.filter((grant) => grant.heldIn).map((grant) => grant.heldIn)).toEqual(compiled.app.policy!.grants.filter((grant) => grant.heldIn).map((grant) => grant.heldIn));
    expect(back.memberships).toEqual(compiled.app.policy!.memberships);
    expect(studio.edits()).toEqual([]);
  });

  it("reads what it cannot read as held by nobody, never as held by none", () => {
    for (const said of ["{not json", "[]", "1", '{"as": "owner"}', '{"through": 2}', '{"anything": true}']) expect(heldInOf(said), said).toEqual({ as: [] });
    expect(sightHeld(sightHeldFields({ roles: ["person"], kinds: ["app"], heldIn: { through: "inWorkspace", as: ["owner"] } } as never)).heldIn).toEqual({ through: "inWorkspace", as: ["owner"] });
  });

  it("says a membership taken away as set-membership, and a sight held in a record taken away by what it says", () => {
    const studio = createStudio(compiled.app as never, { document });
    const sight = studio.store.graph.allNodes().find((node) => node.kind === "sight" && (node as { name?: string }).name === "invitations")!;
    studio.store.apply({ name: "remove-sight", args: { id: sight.id } } as never);
    const member = studio.store.graph.allNodes().find((node) => node.kind === "kind" && (node as { label?: string }).label === "app-member")!;
    studio.store.apply({ name: "edit-kind", args: { id: member.id, membership: "" } } as never);
    const edits = studio.edits();
    expect(edits).toContainEqual(expect.objectContaining({ op: "remove-sight", kinds: ["workspace-invitation"], heldIn: { through: "invitedToWorkspace", as: ["owner", "admin"] } }));
    expect(edits).toContainEqual({ op: "set-membership", kind: "app-member", membership: null });
  });
});
