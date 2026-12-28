import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { createSchema, defineNode, z, type Policy, type Principal } from "../../src/index.js";
import { judgeKindAsk } from "../../src/kind-pages.js";

/*
 * A KIND ASKED FOR A PAGE AT A TIME IS HELD TO THE DECLARATION THE SEAT
 * READS (`declarationSeenBy`): `where` and `order` name the kind's fields
 * as that seat's declaration has them, and a refusal lists those. A field
 * no sight that may show the seat the kind shows is one the kind does not
 * have, for that seat, as search judges a condition on it.
 */
const player = defineNode("player", { fields: z.object({ name: z.string(), phone: z.string().optional(), team: z.string().optional() }), plural: "Players" });
const schema = createSchema([player]);
const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["coach"], kinds: ["player"] },
    { roles: ["parent"], kinds: ["player"], hide: ["phone"] },
  ],
} as unknown as Policy;
const coach: Principal = { kind: "human", id: "person:coach", roles: ["coach"] };
const parent: Principal = { kind: "human", id: "person:parent", roles: ["parent"] };

describe("a kind asked for a page at a time", () => {
  it("is held to the fields of the declaration the seat reads, and lists only those", () => {
    for (const ask of [{ where: { phone: "555" } }, { order: "phone" }, { order: "-phone" }]) {
      const judged = judgeKindAsk(schema, "player", ask, undefined, { policy, principal: parent });
      expect(judged.ok).toBe(false);
      // Its own word said back, and the fields the kind has for the seat: never one it may not see.
      const said = judged.ok ? "" : judged.says;
      expect(said).toMatch(/they have /);
      expect(said.split("they have ")[1]).not.toContain("phone");
    }
    for (const ask of [{ where: { nope: 1 } }, { order: "nope" }]) {
      const judged = judgeKindAsk(schema, "player", ask, undefined, { policy, principal: parent });
      expect(judged).toMatchObject({ ok: false });
      expect(JSON.stringify(judged)).toContain("team");
      expect(JSON.stringify(judged)).not.toContain("phone");
    }
    expect(judgeKindAsk(schema, "player", { where: { team: "reds" }, order: "name" }, undefined, { policy, principal: parent })).toMatchObject({ ok: true });
  });

  it("reads every declared field for a seat whose sight shows it them, and without a seat", () => {
    expect(judgeKindAsk(schema, "player", { where: { phone: "555" }, order: "-phone" }, undefined, { policy, principal: coach })).toMatchObject({ ok: true });
    expect(judgeKindAsk(schema, "player", { where: { phone: "555" } })).toMatchObject({ ok: true });
    expect(JSON.stringify(judgeKindAsk(schema, "player", { where: { nope: 1 } }, undefined, { policy, principal: coach }))).toContain("phone");
  });
});
