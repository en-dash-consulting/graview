import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { describeUniverse } from "../../src/runtime/describe.js";
import { findEverywhere } from "../../src/runtime/find.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import { route } from "../../src/runtime/route.js";
import { shapeOf, shapeRead, shapeSeenBy } from "../../src/runtime/shape.js";
import type { AppQuestion } from "../../src/runtime/types.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * A NAME LIKE AN OBJECT MEMBER IS AN ORDINARY NAME (Graview HQ
 * feature:f-hub-kinds-named-like-object-members). A real template keeps F1
 * constructors as a kind named `constructor`; kinds, fields and roles named
 * `toString`, `hasOwnProperty` and `valueOf` are just as legal. Every
 * question the universe asks answers for them as for any other name, for
 * every seat, and a shape kept and read back keeps what it hides of them.
 */

const MEMBERS = ["constructor", "toString", "hasOwnProperty", "valueOf"] as const;

/*
 * A document's kinds and roles are kebab-case and its fields refuse what
 * every object has, so `constructor` is the member name a document can
 * declare: as a kind and as a role. An app declared in TypeScript may name
 * any of them, so the second app names every member as a kind, a field and
 * a role.
 */
const recordBook = {
  format: "graview-document",
  formatVersion: 1,
  name: "League record book",
  description: "Drivers and constructors, season by season.",
  kinds: {
    constructor: { noun: "constructor", plural: "constructors", label: "{name}", fields: { name: { type: "string", required: true }, base: { type: "string" }, points: { type: "number" }, founded: { type: "date" } } },
    driver: { noun: "driver", plural: "drivers", label: "{name}", fields: { name: { type: "string", required: true }, salary: { type: "number" } }, edges: { team: { to: ["constructor"], cardinality: "one" } } },
    season: { noun: "season", plural: "seasons", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: {
    "add-constructor": { title: "Add a constructor", creates: "constructor" },
    "add-driver": { title: "Add a driver", creates: "driver" },
  },
  roles: ["steward", "fan", "constructor"],
  policy: {
    grants: [
      { roles: ["steward"], mutations: "*" },
      { roles: ["fan", "constructor"], mutations: ["add-driver"] },
    ],
    sees: [
      { roles: ["steward"], kinds: ["constructor", "driver", "season"] },
      { roles: ["fan"], kinds: ["constructor", "driver"], hide: ["points", "salary"] },
      { roles: ["constructor"], kinds: ["constructor"], hide: ["base"] },
      { roles: "*", kinds: ["season"] },
    ],
  },
};
const bookSeed = {
  nodes: [
    { id: "constructor:ferrari", kind: "constructor", name: "Ferrari", base: "Maranello", points: 99, founded: "1939-11-16" },
    { id: "constructor:mclaren", kind: "constructor", name: "McLaren", base: "Woking", points: 42 },
    { id: "driver:lec", kind: "driver", name: "Leclerc", salary: 34 },
    { id: "season:2026", kind: "season", name: "Season 2026" },
  ],
  edges: [{ kind: "team", from: "driver:lec", to: "constructor:ferrari" }],
};

const memberKind = (kind: string) =>
  defineNode(kind as "valueOf", {
    fields: z.object({ name: z.string().min(1), base: z.string().optional(), points: z.number().optional() }),
    describe: (node: { name: string }) => node.name,
  } as never);
const members = defineApp({
  name: "Members",
  schema: createSchema([memberKind("constructor"), memberKind("toString"), memberKind("hasOwnProperty"), memberKind("valueOf")] as never),
  mutations: [],
  policy: {
    roles: ["toString", "valueOf"],
    grants: [],
    sees: [
      { roles: ["toString"], kinds: ["constructor", "toString", "hasOwnProperty", "valueOf"], hide: ["points"] },
      { roles: ["valueOf"], kinds: ["valueOf"], hide: ["base"] },
      { roles: "*", kinds: ["hasOwnProperty"], hide: ["points"] },
    ],
  },
} as never) as GraviewApp;
const membersSeed = {
  nodes: MEMBERS.map((kind) => ({ id: `${kind}:one`, kind, name: `Named ${kind}`, base: "Scuderia", points: 7 })),
  edges: [],
};

const book = held("@league/record-book", recordBook, bookSeed);
const memberStore = new Store<AnySchema>({ schema: members.schema, mutations: [], ...(members.policy ? { policy: members.policy } : {}), snapshot: membersSeed as never });
const memberApp: HeldApp = { address: "@league/members", app: members, store: memberStore };
const budget = { ms: 60_000, records: 10_000 };
const seat = (...roles: string[]): Principal => ({ kind: "human", id: "person:pat", roles });

/** Every seat a test asks as: none, each declared role, roles neither app declares (member names among them), agents, the system. */
const SEATS: readonly (readonly [string, Principal])[] = [
  ["no role", seat()],
  ...["steward", "fan", "constructor", "toString", "valueOf"].map((role): [string, Principal] => [role, seat(role)]),
  ...["hasOwnProperty", "__proto__", "isPrototypeOf", "auditor"].map((role): [string, Principal] => [role, seat(role)]),
  ["fan+hasOwnProperty", seat("fan", "hasOwnProperty")],
  ["agent for a fan", { kind: "agent", id: "agent:claude", roles: ["steward", "toString"], onBehalfOf: seat("fan") }],
  ["agent for a hasOwnProperty", { kind: "agent", id: "agent:claude", roles: ["steward", "toString"], onBehalfOf: seat("hasOwnProperty") }],
  ["system", { kind: "system", id: "route" }],
];

/** Whether a universe call refused the seat outright (`Refused`), rather than answering. */
const refused = (answer: unknown) => typeof (answer as { readonly refused?: unknown }).refused === "string";
const UNDECLARED = ["hasOwnProperty", "__proto__", "isPrototypeOf", "propertyIsEnumerable", "auditor"] as const;
/** The app's own kinds, never the framework's. */
const kindsOf = (shape: { readonly kinds: readonly { readonly kind: string; readonly supplied: boolean }[] }) => shape.kinds.filter((k) => !k.supplied).map((k) => k.kind).sort();
const fieldsOf = (shape: { readonly kinds: readonly { readonly kind: string; readonly fields: readonly { readonly key: string }[] }[] }, kind: string) => shape.kinds.find((k) => k.kind === kind)?.fields.map((f) => f.key);

describe("kinds named like Object members work in the hub", () => {
  for (const one of [book, memberApp]) {
    const kept = shapeOf(one.app);
    const readBack = shapeRead(JSON.stringify(kept))!;

    it(`keeps every kind and field of ${one.address} in its shape, each said in words`, () => {
      for (const kind of kept.kinds) {
        for (const field of kind.fields) expect(typeof field.reading, `${kind.kind}.${field.key}`).toBe("string");
        expect(typeof kind.noun).toBe("string");
      }
      if (one === memberApp) {
        expect(kindsOf(kept)).toEqual([...MEMBERS].sort());
        for (const kind of MEMBERS) expect(fieldsOf(kept, kind), kind).toEqual(["name", "base", "points"]);
      } else expect(fieldsOf(kept, "constructor")).toEqual(["name", "base", "points", "founded"]);
    });

    for (const [name, principal] of SEATS) {
      it(`trims ${one.address}'s shape for ${name} without throwing, the same as kept and as read back`, () => {
        const seen = shapeSeenBy(kept, principal);
        expect(shapeSeenBy(readBack, principal)).toEqual(seen);
        expect(JSON.stringify(seen)).not.toMatch(/function|\[object/);
      });
    }

    it(`reads a role ${one.address}'s sight table does not declare, a member name among them, as the least sight`, () => {
      for (const shape of [kept, readBack]) {
        const none = shapeSeenBy(shape, seat());
        for (const role of UNDECLARED) {
          expect(shapeSeenBy(shape, seat(role)), role).toEqual(none);
          expect(shapeSeenBy(shape, seat("fan", role)), `fan+${role}`).toEqual(shapeSeenBy(shape, seat("fan")));
          expect(shapeSeenBy(shape, seat("toString", role)), `toString+${role}`).toEqual(shapeSeenBy(shape, seat("toString")));
          expect(shapeSeenBy(shape, { kind: "agent", id: "agent:claude", roles: ["steward", "toString"], onBehalfOf: seat(role) }), `agent for ${role}`).toEqual(none);
        }
      }
    });
  }

  it("keeps the hidden kinds and fields of a kind and a role named constructor", () => {
    for (const shape of [shapeOf(book.app), shapeRead(JSON.stringify(shapeOf(book.app)))!]) {
      expect(kindsOf(shapeSeenBy(shape, seat()))).toEqual(["season"]);
      const fan = shapeSeenBy(shape, seat("fan"));
      expect(kindsOf(fan)).toEqual(["constructor", "driver", "season"]);
      expect(fieldsOf(fan, "constructor")).toEqual(["name", "base", "founded"]);
      expect(fieldsOf(fan, "driver")).toEqual(["name"]);
      const ctor = shapeSeenBy(shape, seat("constructor"));
      // A role may see what it may make: a constructor adds drivers.
      expect(kindsOf(ctor)).toEqual(["constructor", "driver", "season"]);
      expect(fieldsOf(ctor, "constructor")).toEqual(["name", "points", "founded"]);
      expect(ctor.acts.map((act) => act.name)).toContain("add-driver");
      expect(ctor.acts.map((act) => act.name)).not.toContain("add-constructor");
      // Roles add up: what either shows is shown.
      expect(fieldsOf(shapeSeenBy(shape, seat("fan", "constructor")), "constructor")).toEqual(["name", "base", "points", "founded"]);
      expect(fieldsOf(shapeSeenBy(shape, seat("steward")), "constructor")).toEqual(["name", "base", "points", "founded"]);
    }
  });

  it("keeps the hidden kinds and fields of kinds and roles named like Object members", () => {
    for (const shape of [shapeOf(members), shapeRead(JSON.stringify(shapeOf(members)))!]) {
      const none = shapeSeenBy(shape, seat());
      expect(kindsOf(none)).toEqual(["hasOwnProperty"]);
      expect(fieldsOf(none, "hasOwnProperty")).toEqual(["name", "base"]);
      const toStringSeat = shapeSeenBy(shape, seat("toString"));
      expect(kindsOf(toStringSeat)).toEqual([...MEMBERS].sort());
      for (const kind of MEMBERS) expect(fieldsOf(toStringSeat, kind), kind).toEqual(["name", "base"]);
      const valueOfSeat = shapeSeenBy(shape, seat("valueOf"));
      expect(kindsOf(valueOfSeat)).toEqual(["hasOwnProperty", "valueOf"]);
      expect(fieldsOf(valueOfSeat, "valueOf")).toEqual(["name", "points"]);
      // Roles add up: what one keeps, the other shows.
      expect(fieldsOf(shapeSeenBy(shape, seat("toString", "valueOf")), "valueOf")).toEqual(["name", "base", "points"]);
      // An agent sees what both it and its person may.
      expect(fieldsOf(shapeSeenBy(shape, { kind: "agent", id: "agent:claude", roles: ["toString"], onBehalfOf: seat("valueOf") }), "valueOf")).toEqual(["name"]);
    }
  });

  const QUESTIONS: readonly AppQuestion[] = [
    { q: "facts", budget },
    ...["Ferrari", "Maranello", "Leclerc", "Scuderia", "Named", "constructor", "toString"].map((words): AppQuestion => ({ q: "find", words, conditions: [], limit: 25, budget })),
    { q: "find", words: "", conditions: [{ key: "points", op: ">", value: "10" }], limit: 25, budget },
    ...MEMBERS.map((key): AppQuestion => ({ q: "find", words: "", conditions: [{ key, value: "Ferrari" }], limit: 25, budget })),
    { q: "find", words: "", conditions: [{ key: "valueOf", op: ">", value: "1" }], limit: 25, budget },
    { q: "find", words: "", conditions: [], kinds: [...MEMBERS], limit: 25, budget },
    { q: "route", said: "add a constructor called Williams", most: 3, budget },
    { q: "route", said: "add a driver for constructor Ferrari", most: 3, budget },
    { q: "cloud", most: 50, budget },
  ];
  for (const one of [book, memberApp]) {
    for (const question of QUESTIONS) {
      it(`answers ${JSON.stringify(question).slice(0, 90)} in ${one.address} for every seat, an undeclared role as no role`, () => {
        const ask = (principal: Principal) => JSON.stringify(answerInApp(one.store, one.app, principal, question, { today: "2026-12-05", now: () => 0 }));
        for (const [name, principal] of SEATS) expect(ask(principal), name).not.toMatch(/function|\[object/);
        const none = ask(seat());
        for (const role of UNDECLARED) expect(ask(seat(role)), role).toBe(none);
      });
    }
  }

  it("answers route, describeUniverse and findEverywhere across the universe for every seat", async () => {
    const universe = host([book, memberApp]);
    for (const [name, principal] of SEATS) {
      if (principal.kind === "system") continue;
      for (const said of ["add a constructor called Williams", "what is the toString of Ferrari", "valueOf of hasOwnProperty"]) {
        const routed = await route(universe, seatOf(principal), said);
        expect(refused(routed), `${name}: ${JSON.stringify(routed)}`).toBe(false);
      }
      const described = await describeUniverse(universe, seatOf(principal));
      expect(refused(described), `${name}: ${JSON.stringify(described)}`).toBe(false);
      expect(JSON.stringify(described)).not.toMatch(/function|\[object/);
      // A condition on a field named like a member is one on a field no app has.
      for (const query of ["Ferrari", "kind:constructor", "kind:valueOf", "points>10", "valueOf>1", "constructor:Ferrari", "toString:Scuderia", "hasOwnProperty:undefined"]) {
        const found = await findEverywhere(universe, seatOf(principal), query);
        expect(refused(found), `${name} ${query}: ${JSON.stringify(found)}`).toBe(false);
        expect(JSON.stringify(found)).not.toMatch(/function|\[object/);
      }
    }
    expect(JSON.stringify(await route(universe, seatOf(seat("steward")), "add a constructor called Williams"))).toContain("add-constructor");
    // An undeclared role named like a member finds what no role finds.
    for (const query of ["Maranello", "Scuderia", "kind:constructor", "kind:toString", "points>1"]) {
      const none = JSON.stringify(await findEverywhere(universe, seatOf(seat()), query));
      for (const role of UNDECLARED) expect(JSON.stringify(await findEverywhere(universe, seatOf(seat(role)), query)), `${role} ${query}`).toBe(none);
    }
  });
});

