import { describe, expect, it } from "vitest";
import { sightHeld, sightHeldFields } from "../../src/sight-held.js";

/**
 * A SIGHT THE STUDIO HOLDS KEEPS EVERY TEST (Graview HQ
 * feature:f-sights-say-a-control-plane). The studio edits one test of a
 * field's values and carries any other — a list, `empty`, a time — whole.
 * Read back, a sight is never wider than it was: a test added in the
 * studio joins the ones carried, and tests that cannot be read are kept as
 * a test no sight can judge, never dropped.
 */
const live = [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now" }] as const;

describe("a sight the studio holds", () => {
  it("comes back as it went in: one test, a list, a name, its words and notes", () => {
    const sight = { roles: ["staff"], kinds: ["grant"], name: "live-grants", description: "Staff see a live grant.", notes: "Ask first.", where: [...live], unless: { field: "status", is: ["archived"] } } as const;
    expect(sightHeld(sightHeldFields(sight as never))).toEqual({ where: live, unless: { field: "status", is: ["archived"] }, name: "live-grants", description: "Staff see a live grant.", notes: "Ask first." });
  });

  it("keeps the tests it carries when a person adds one", () => {
    const node = { ...sightHeldFields({ roles: ["staff"], kinds: ["grant"], where: [...live] } as never), whereField: "status", whereIs: ["open"] };
    expect(sightHeld(node).where).toEqual([{ field: "status", is: ["open"] }, ...live]);
  });

  it("reads tests it cannot read as one no sight can judge, never as none", () => {
    for (const whereTests of ["{not json", "[]", "[1]", '{"is": ["x"]}']) {
      const where = sightHeld({ whereTests }).where;
      expect(where, whereTests).toBeDefined();
      expect(where, whereTests).toEqual({ field: "whereTests" });
    }
  });
});
