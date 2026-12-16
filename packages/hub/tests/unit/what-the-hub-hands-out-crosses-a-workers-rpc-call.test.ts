import { deserialize, serialize } from "node:v8";
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { describeUniverse } from "../../src/runtime/describe.js";
import { answerFacts } from "../../src/runtime/facts.js";
import { findEverywhere } from "../../src/runtime/find.js";
import { actInApp } from "../../src/runtime/far.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import { tellLinkers } from "../../src/runtime/notices.js";
import { shapeOf, shapeSeenBy } from "../../src/runtime/shape.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * WHAT THE HUB HANDS A HOST IS PLAIN DATA (Graview HQ
 * feature:f-public-values-cross-workerd-rpc). Graview Cloud asks an app
 * room for its facts over a Workers RPC call, which copies only objects
 * whose prototype is Object's; Node's `v8.serialize` is the serializer
 * workerd builds on. The hub keeps its tables by name inside, and every
 * answer it hands out comes back from V8 as it went, for an app whose
 * kinds, fields and roles are named `constructor`, `toString` and
 * `hasOwnProperty`.
 */

const MEMBERS = ["constructor", "toString", "hasOwnProperty"] as const;

const memberKind = (kind: string) =>
  defineNode(kind as "toString", {
    fields: z.object({ name: z.string().min(1), constructor: z.string().optional(), toString: z.string().optional(), hasOwnProperty: z.number().optional() }),
    describe: (node: { name: string }) => node.name,
  } as never);
const members = defineApp({
  name: "Members",
  schema: createSchema(MEMBERS.map(memberKind) as never),
  mutations: [],
  policy: {
    roles: [...MEMBERS],
    grants: [],
    sees: [
      { roles: ["constructor"], kinds: [...MEMBERS], hide: ["toString"] },
      { roles: ["toString"], kinds: ["toString"], hide: ["hasOwnProperty"] },
      { roles: "*", kinds: ["hasOwnProperty"], hide: ["constructor"] },
    ],
  },
} as never) as GraviewApp;
const memberStore = new Store<AnySchema>({
  schema: members.schema,
  mutations: [],
  ...(members.policy ? { policy: members.policy } : {}),
  snapshot: { nodes: MEMBERS.map((kind) => ({ id: `${kind}:one`, kind, name: `Named ${kind}`, constructor: "Scuderia", toString: "said", hasOwnProperty: 7 })) as never, edges: [] },
});
const memberApp: HeldApp = { address: "@league/members", app: members, store: memberStore };

const book = held(
  "@league/record-book",
  {
    format: "graview-document",
    formatVersion: 1,
    name: "League record book",
    kinds: { constructor: { noun: "constructor", plural: "constructors", label: "{name}", fields: { name: { type: "string", required: true }, points: { type: "number" } } } },
    acts: { "add-constructor": { title: "Add a constructor", creates: "constructor" } },
    roles: ["steward", "constructor"],
    policy: { grants: [{ roles: ["steward"], mutations: "*" }], sees: [{ roles: ["steward"], kinds: ["constructor"] }, { roles: ["constructor"], kinds: ["constructor"], hide: ["points"] }] },
  },
  { nodes: [{ id: "constructor:ferrari", kind: "constructor", name: "Ferrari", points: 99 }], edges: [] },
);

const budget = { ms: 60_000, records: 10_000 };
const seat = (...roles: string[]): Principal => ({ kind: "human", id: "person:pat", roles });
const SEATS: readonly Principal[] = [seat(), ...MEMBERS.map((role) => seat(role)), seat("steward"), seat("constructor", "toString")];

/** Every path in `value` to an object with no prototype. */
function prototypeless(value: unknown, path = "", seen = new Set<object>()): string[] {
  if (value === null || typeof value !== "object" || seen.has(value)) return [];
  seen.add(value);
  const here = Object.getPrototypeOf(value) === null ? [path || "(the value)"] : [];
  return [...here, ...Object.entries(value).flatMap(([key, item]) => prototypeless(item, `${path}.${key}`, seen))];
}

/** Where `value` differs from itself serialized by V8 and read back, as a Workers RPC call hands it on. */
function differences(value: unknown, back: unknown = deserialize(serialize(value)), path = ""): string[] {
  if (value === null || typeof value !== "object" || back === null || typeof back !== "object") return Object.is(value, back) ? [] : [`${path || "(the value)"}: ${String(value)} came back ${String(back)}`];
  const out: string[] = [];
  if (Object.getPrototypeOf(value) !== Object.getPrototypeOf(back)) out.push(`${path || "(the value)"}: its prototype changed`);
  const keys = Reflect.ownKeys(value).map(String);
  const backKeys = Reflect.ownKeys(back).map(String);
  if (keys.join("\n") !== backKeys.join("\n")) out.push(`${path || "(the value)"}: its keys ${JSON.stringify(keys)} came back ${JSON.stringify(backKeys)}`);
  for (const key of keys) out.push(...differences((value as Record<string, unknown>)[key], (back as Record<string, unknown>)[key], `${path}.${key}`));
  return out;
}

const plain = (name: string, value: unknown) => {
  expect(prototypeless(value), name).toEqual([]);
  expect(differences(value), name).toEqual([]);
};

describe("what the hub hands out crosses a Workers RPC call", () => {
  for (const one of [book, memberApp]) {
    it(`answers facts of ${one.address} as plain data, for every seat`, () => {
      for (const principal of SEATS) {
        const facts = answerFacts(one.store, principal, { q: "facts", budget });
        plain(`facts for ${principal.roles?.join("+") || "no role"}`, facts);
        // A kind named like a member is counted as its own.
        if (principal.roles?.includes("constructor") && one === memberApp) expect(Object.hasOwn(facts.counts, "constructor")).toBe(true);
        plain(`answerInApp facts for ${principal.roles?.join("+") || "no role"}`, answerInApp(one.store, one.app, principal, { q: "facts", budget }, { today: "2026-12-06", now: () => 0 }));
      }
    });

    it(`hands out ${one.address}'s shape, and the shape each seat sees, as plain data`, () => {
      const shape = shapeOf(one.app);
      plain("shapeOf", shape);
      for (const principal of SEATS) plain(`shapeSeenBy ${principal.roles?.join("+") || "no role"}`, shapeSeenBy(shape, principal));
    });
  }

  it("counts the members app's kinds named like members, as its own keys", () => {
    const facts = answerFacts(memberStore, seat("constructor"), { q: "facts", budget });
    expect(facts.counts).toEqual({ constructor: 1, toString: 1, hasOwnProperty: 1 });
  });

  it("describes and finds across the universe as plain data", async () => {
    const universe = host([book, memberApp]);
    for (const principal of SEATS) {
      plain("describeUniverse", await describeUniverse(universe, seatOf(principal)));
      plain("findEverywhere", await findEverywhere(universe, seatOf(principal), "Named"));
    }
  });

  it("answers an app's acts, many linked records, a far write and a notice as plain data (HQ feature:f-universe-host-carries-cross-app)", async () => {
    for (const one of [book, memberApp]) {
      for (const principal of SEATS) {
        const who = principal.roles?.join("+") || "no role";
        plain(`acts for ${who}`, answerInApp(one.store, one.app, principal, { q: "acts", budget }));
        const refs = (one.store.schema.kinds as readonly string[]).map((kind) => ({ kind, id: `${kind}:one` }));
        plain(`linked refs for ${who}`, answerInApp(one.store, one.app, principal, { q: "linked", address: one.address, refs: [...refs, { kind: "constructor", id: "constructor:ferrari" }], budget }));
        plain(`linked search for ${who}`, answerInApp(one.store, one.app, principal, { q: "linked", address: one.address, search: { kinds: [...(one.store.schema.kinds as readonly string[])], query: "Named", limit: 5 }, budget }));
      }
    }
    plain("actInApp", await actInApp(book.store, seat("steward"), { key: "run:1:0:1", act: "add-constructor", args: { name: "Williams" }, as: "preview", author: { id: "workflow:w@app", name: "Workflow" }, lineage: { basis: "test" } as never, via: "workflow:w" }));
    const universe = host([book], { linkers: { "@league/record-book": [{ app: "@league/fans", address: "@league/record-book", kinds: ["constructor"], writers: ["user:fan"] }] }, writerSeat: () => seatOf(seat("constructor")) });
    await tellLinkers(universe, "@league/record-book", [{ kind: "constructor", id: "constructor:ferrari", fields: ["name", "points"] }]);
    plain("a linked notice", universe.recorded.told[0]!.notice);
  });
});
