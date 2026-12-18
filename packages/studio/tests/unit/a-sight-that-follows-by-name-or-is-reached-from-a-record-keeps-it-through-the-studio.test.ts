import { describe, expect, it } from "vitest";
import { sightHeld, sightHeldFields } from "../../src/sight-held.js";

/**
 * A SIGHT THAT FOLLOWS BY NAME, OR IS REACHED FROM A RECORD, KEEPS IT
 * THROUGH THE STUDIO (Graview HQ feature:f-sights-say-a-control-plane).
 * `follows` said with the sights its record must be seen by, and
 * `reachedFrom`, come back from the studio as they went in. One the studio
 * cannot read comes back as a sight that counts nothing and reaches
 * nothing — never as a bare `follows`, nor as no condition at all, either
 * of which would show more.
 */
describe("a sight that follows by name, or is reached from a record, through the studio", () => {
  it("comes back as it went in", () => {
    const follows = { relation: "inWorkspace", seenBy: ["workspace-members", "own-personal"] };
    const reachedFrom = { kind: "support-grant", relation: "supportFor", seenBy: ["live-support"] };
    expect(sightHeld(sightHeldFields({ roles: ["person"], kinds: ["app"], follows } as never))).toEqual({ follows });
    expect(sightHeld(sightHeldFields({ roles: ["support"], kinds: ["app"], reachedFrom } as never))).toEqual({ reachedFrom });
    const anySight = { kind: "support-grant", relation: "supportFor" };
    expect(sightHeld(sightHeldFields({ roles: ["support"], kinds: ["app"], reachedFrom: anySight } as never))).toEqual({ reachedFrom: anySight });
    expect(sightHeld(sightHeldFields({ roles: ["person"], kinds: ["app"], follows: "inWorkspace" } as never))).toEqual({ follows: "inWorkspace" });
  });

  it("reads what it cannot read as counting nothing, never as wider", () => {
    for (const followsSeenBy of ["workspace-members", [1], null]) {
      const follows = sightHeld({ follows: "inWorkspace", followsSeenBy }).follows;
      expect(follows, JSON.stringify(followsSeenBy)).toEqual({ relation: "inWorkspace", seenBy: ["unreadable"] });
    }
    expect(sightHeld({ followsSeenBy: ["workspace-members"] }).follows).toEqual({ relation: "", seenBy: ["unreadable"] });
    for (const reachedFrom of ["{not json", "{}", '{"kind": "support-grant"}', '{"kind": "a", "relation": "b", "seenBy": "c"}', "null", ""]) {
      const reached = sightHeld({ reachedFrom }).reachedFrom;
      expect(reached, reachedFrom).toEqual({ kind: "", relation: "", seenBy: ["unreadable"] });
    }
  });
});
