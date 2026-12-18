import { describe, expect, expectTypeOf, it } from "vitest";
import { SIGHT_CONDITIONS, SIGHT_CONDITIONS_SAID, type SightCondition } from "../../src/permissions/conditions/index.js";
import type { SightConditionName } from "../../src/permissions/conditions/types.js";
import { readsSightClock, scopedSight } from "../../src/permissions/sight.js";
import type { Policy, Sight } from "../../src/permissions/types.js";

/**
 * EVERY SIGHT CONDITION SAYS WHAT MOVES IT (Graview HQ
 * feature:f-sights-say-a-control-plane). What a sight may ask of a record
 * is a registry, a module a condition, and each says whether it shows only
 * some records of a kind (`scoped`), which kinds can change its answer
 * without an op touching the record (`moves`), and whether the clock alone
 * can (`readsClock`). Every key a sight may carry is either a condition the
 * registry holds or said here to be none — so a key added to `Sight` fails
 * to compile until somebody says which it is, and a condition added to the
 * registry is known to `scopedSight`, the served log and the sight clock at
 * once.
 */

/** Each key of a sight: the condition that judges it, or why it judges no record. */
const KEYS = {
  roles: "who: whether the seat is named at all",
  kinds: "what: whether the record's kind is named at all",
  own: "via-own",
  via: "via-own",
  where: ["field", "time"],
  unless: ["field", "time"],
  follows: "follows",
  reachedFrom: "reached-from",
  mine: "mine",
  heldIn: "held-in",
  credential: "credential",
  whileCredential: "credential",
  fields: "which fields: the record is shown, in part",
  hide: "which fields: the record is shown, in part",
  owner: "whom it binds: the owner is a seat it names, or not",
  describe: "words: how a record is said",
  name: "words: what the sight is called",
  description: "words: what the sight is for",
  notes: "words: the maintainers' alone",
} as const satisfies { readonly [K in keyof Required<Sight>]: SightConditionName | readonly SightConditionName[] | `${string}: ${string}` };

/** A sight carrying one key, with a value of the shape that key takes. */
const carrying: { readonly [K in keyof typeof KEYS]?: Partial<Sight> } = {
  own: { own: true },
  via: { via: "member" },
  follows: { follows: "room" },
  reachedFrom: { reachedFrom: { kind: "support-grant", relation: "supportFor", seenBy: ["live-support"] } },
  mine: { mine: "assignee" },
  heldIn: { heldIn: { through: "workspace", as: ["admin"] } },
  credential: { credential: true },
  whileCredential: { whileCredential: { kind: "agent-grant", seenBy: ["live-grant"] } },
};
const SAMPLES: Record<SightConditionName, readonly Partial<Sight>[]> = {
  field: [{ where: { field: "status", is: ["open"] } }, { unless: [{ field: "revokedAt", empty: false }] }],
  time: [{ where: { field: "expiresAt", after: "now" } }, { unless: [{ field: "startsOn", before: "today+1d", ifEmpty: true }] }],
  follows: [carrying.follows!, { follows: { relation: "room", seenBy: ["open-rooms"] } }],
  "reached-from": [carrying.reachedFrom!],
  mine: [carrying.mine!],
  "via-own": [carrying.own!, carrying.via!],
  "held-in": [carrying.heldIn!, { heldIn: {} }],
  credential: [carrying.credential!, carrying.whileCredential!],
};
const sight = (part: Partial<Sight>): Sight => ({ roles: ["staff"], kinds: ["grant"], ...part });

describe("every sight condition", () => {
  it("declares whether it scopes, what moves it and whether the clock does", () => {
    expectTypeOf<SightCondition>().toHaveProperty("scoped").toEqualTypeOf<boolean>();
    expectTypeOf<SightCondition>().toHaveProperty("readsClock").toEqualTypeOf<boolean>();
    expectTypeOf<SightCondition["moves"]>().returns.toEqualTypeOf<readonly string[] | "any">();
    expectTypeOf<SightCondition["moves"]>().parameter(1).toEqualTypeOf<Pick<Policy, "memberships"> | undefined>();
    for (const condition of SIGHT_CONDITIONS) {
      expect(typeof condition.scoped, condition.name).toBe("boolean");
      expect(typeof condition.readsClock, condition.name).toBe("boolean");
      for (const part of SAMPLES[condition.name]) {
        const moved = condition.moves(sight(part));
        expect(moved === "any" || Array.isArray(moved), condition.name).toBe(true);
      }
    }
  });

  it("is in the registry once for each name, and each name is in it", () => {
    const names = SIGHT_CONDITIONS.map((condition) => condition.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual((Object.keys(SAMPLES) as SightConditionName[]).sort());
  });

  it("is carried by exactly the sights said to carry it, and none carries what judges no record", () => {
    for (const [name, parts] of Object.entries(SAMPLES) as [SightConditionName, readonly Partial<Sight>[]][])
      for (const part of parts)
        for (const condition of SIGHT_CONDITIONS) expect(condition.carried(sight(part)), `${condition.name} on ${JSON.stringify(part)}`).toBe(condition.name === name);
    for (const condition of SIGHT_CONDITIONS) expect(condition.carried(sight({})), condition.name).toBe(false);
  });

  it("names, for every key a sight may carry, the conditions that judge it", () => {
    for (const [key, judged] of Object.entries(KEYS)) {
      if (typeof judged === "string" && judged.includes(":")) continue;
      for (const name of [judged].flat() as SightConditionName[]) expect(SIGHT_CONDITIONS.some((condition) => condition.name === name), `${key} → ${name}`).toBe(true);
    }
  });

  it("makes a sight scoped exactly when one it carries scopes, and clocked exactly when one reads the clock", () => {
    for (const [name, parts] of Object.entries(SAMPLES) as [SightConditionName, readonly Partial<Sight>[]][]) {
      const condition = SIGHT_CONDITIONS.find((one) => one.name === name)!;
      for (const part of parts) {
        expect(scopedSight(sight(part)), name).toBe(condition.scoped);
        expect(readsSightClock({ sees: [sight(part)] }), name).toBe(condition.readsClock);
      }
    }
    expect(scopedSight(sight({}))).toBe(false);
    expect(readsSightClock({ sees: [sight({})] })).toBe(false);
  });

  it("says the membership kinds move a role held in a record, the one it names where it names one, and any kind where it is not told the policy", () => {
    const heldIn = SIGHT_CONDITIONS.find((one) => one.name === "held-in")!;
    const memberships: Policy["memberships"] = [
      { kind: "workspace-member", of: "workspace", person: "account", role: "role" },
      { kind: "team-member", of: "team", person: "account" },
    ];
    expect(heldIn.moves(sight({ heldIn: {} }), { memberships })).toEqual(["workspace-member", "team-member"]);
    expect(heldIn.moves(sight({ heldIn: { by: "team-member" } }), { memberships })).toEqual(["team-member"]);
    expect(heldIn.moves(sight({ heldIn: {} }))).toBe("any");
  });

  it("is scoped wherever it shows only some records: no condition the registry holds shows a kind whole", () => {
    for (const condition of SIGHT_CONDITIONS) expect(condition.scoped, condition.name).toBe(true);
  });

  it("says the same apart from its judgment as with it, in the same order, so what tells sights apart reads every condition", () => {
    expect(SIGHT_CONDITIONS_SAID.map((said) => said.name)).toEqual(SIGHT_CONDITIONS.map((condition) => condition.name));
    SIGHT_CONDITIONS_SAID.forEach((said, at) => {
      const condition = SIGHT_CONDITIONS[at]!;
      expect(condition.carried, said.name).toBe(said.carried);
      expect(condition.moves, said.name).toBe(said.moves);
      expect([condition.scoped, condition.readsClock], said.name).toEqual([said.scoped, said.readsClock]);
      expect("judge" in said, said.name).toBe(false);
    });
  });
});
