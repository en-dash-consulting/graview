import { z } from "zod";
import { describe, expect, it } from "vitest";
import { keptFrom } from "../../src/field-sight.js";
import { createSchema, defineNode, Store, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { rolesHeld } from "../../src/seat.js";

/**
 * A TURNED-OFF KIND LENDS NO SIGHT (Graview HQ
 * feature:f-sight-sharp-edges-after-0-3-4). A workspace that has a module
 * off keeps that module's records from every seat but the host's own. A
 * sight that reads another record — what a record follows, what reaches
 * it, the membership a role is held in, or the record a role is held in
 * through a relation — reads none of a kind that is off: a record shown
 * only by one is not shown, nor are the fields such a sight shows, and a
 * grant held in a record gives nothing by one. Turned on again, all of it
 * comes back.
 */
const PERSON = defineNode("person", { fields: z.object({ name: z.string() }), people: true });
const TEAM = defineNode("team", { fields: z.object({ name: z.string(), open: z.boolean().optional() }) });
const MEMBER = defineNode("member", { fields: z.object({ name: z.string(), role: z.string().optional() }), edges: { team: { to: ["team"], cardinality: "one" }, who: { to: ["person"], cardinality: "one" } } });
const APP = defineNode("app", { fields: z.object({ name: z.string(), secret: z.string().optional() }), edges: { inTeam: { to: ["team"], cardinality: "one" } } });
const GRANT = defineNode("grant", { fields: z.object({ name: z.string() }), edges: { grantFor: { to: ["app"], cardinality: "many" } } });
const SCHEMA = createSchema([PERSON, TEAM, MEMBER, APP, GRANT]) as unknown as AnySchema;

const ADA: Principal = { kind: "human", id: "person:ada", roles: ["user"] };

const snapshot = {
  nodes: [
    { id: "person:ada", kind: "person", name: "Ada" },
    { id: "team:north", kind: "team", name: "North", open: true },
    { id: "member:ada-north", kind: "member", name: "Ada in North", role: "lead" },
    { id: "app:one", kind: "app", name: "One", secret: "s1" },
    { id: "grant:one", kind: "grant", name: "For one" },
  ],
  edges: [
    { from: "member:ada-north", kind: "team", to: "team:north" },
    { from: "member:ada-north", kind: "who", to: "person:ada" },
    { from: "app:one", kind: "inTeam", to: "team:north" },
    { from: "grant:one", kind: "grantFor", to: "app:one" },
  ],
};

const MODULES = { teams: { kinds: ["team"] }, members: { kinds: ["member"] }, grants: { kinds: ["grant"] } };

function store(sees: Policy["sees"], off: readonly string[], grants: Policy["grants"] = [{ roles: "*", mutations: "*" }]): Store<AnySchema> {
  return new Store<AnySchema>({
    schema: SCHEMA,
    policy: { grants, sees: [{ roles: "*", kinds: ["person", "team", "member", "grant"] }, ...(sees ?? [])], memberships: [{ kind: "member", of: "team", person: "who", role: "role" }] },
    modules: MODULES,
    enabledModules: Object.keys(MODULES).filter((name) => !off.includes(name)),
    snapshot: snapshot as never,
  });
}

const seesApp = (one: Store<AnySchema>) => one.seenBy(ADA).graph.getNode("app:one") !== undefined;

describe("a turned-off kind lends no sight", () => {
  it("shows nothing by what a record follows when the followed kind is off", () => {
    const sight = [{ roles: "*" as const, kinds: ["app"], follows: "inTeam" }];
    expect(seesApp(store(sight, []))).toBe(true);
    expect(seesApp(store(sight, ["teams"]))).toBe(false);
    expect(store(sight, ["teams"]).sees(ADA, "app:one")).toBe(false);
  });

  it("shows nothing by what reaches a record when the reaching kind is off", () => {
    const sight = [{ roles: "*" as const, kinds: ["app"], reachedFrom: { kind: "grant", relation: "grantFor" } }];
    expect(seesApp(store(sight, []))).toBe(true);
    expect(seesApp(store(sight, ["grants"]))).toBe(false);
  });

  it("holds no role in a membership of a kind that is off, nor in a record of a kind that is off", () => {
    const held = [{ roles: "*" as const, kinds: ["app"], heldIn: { through: "inTeam" } }];
    expect(seesApp(store(held, []))).toBe(true);
    expect(seesApp(store(held, ["members"]))).toBe(false);
    expect(seesApp(store(held, ["teams"]))).toBe(false);
    expect(rolesHeld(store([], ["members"]), ADA, "team:north")).toEqual([]);
    expect(rolesHeld(store([], []), ADA, "team:north")).toEqual(["lead"]);
  });

  it("gives nothing by a grant held in a record when its membership is off", () => {
    const grants: Policy["grants"] = [{ roles: ["user"], mutations: ["edit-app"], heldIn: { through: "inTeam", as: ["lead"] } }];
    const edit = { name: "edit-app", args: { id: "app:one", name: "Renamed" } };
    const sight = [{ roles: "*" as const, kinds: ["app"] }];
    expect(store(sight, [], grants).permits(edit, ADA).ok).toBe(true);
    expect(store(sight, ["members"], grants).permits(edit, ADA).ok).toBe(false);
  });

  it("shows no field by a sight that reads a turned-off kind", () => {
    const sights = [
      { roles: "*" as const, kinds: ["app"], hide: ["secret"] },
      { roles: "*" as const, kinds: ["app"], follows: "inTeam" },
    ];
    const on = store(sights, []);
    expect(keptFrom(on, ADA)?.(on.graph.getNode("app:one")!)?.("secret") ?? false).toBe(false);
    const off = store(sights, ["teams"]);
    expect(keptFrom(off, ADA)?.(off.graph.getNode("app:one")!)?.("secret")).toBe(true);
  });
});
