import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, personaKind, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import "../../src/rooms.js";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { historyInWords } from "../../src/history.js";
import { search } from "../../src/search.js";
import { logSeenBy } from "../../src/seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { find, historyPage } from "../../src/storage/port-history.js";

/*
 * Security and reliability fixes (0.4.20).
 */

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const helper = personaKind({ people: "person" as never });
const schema = createSchema([person, task, helper] as never) as ReturnType<typeof createSchema>;

const AGENT = "agent:pats-helper";
const NAME = "Quillwright";
const pat: Principal = { kind: "human", id: "acct-pat-7731", name: "Pat Member", roles: ["member"] };
const patsAgent: Principal = { kind: "agent", id: AGENT, name: NAME, roles: ["member"], onBehalfOf: pat };
const mia: Principal = { kind: "human", id: "acct-mia-2", name: "Mia", roles: ["member"] };
const noPast: Principal = { kind: "human", id: "acct-nopast", name: "Nell", roles: ["member"], seesPast: false };
const link: Principal = { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true };
const shared: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" };
const VISITORS: readonly (readonly [string, Principal])[] = [
  ["a link visitor", link],
  ["the shared signed-out seat", shared],
  ["a link visitor served the past", { ...link, seesPast: true }],
  ["the shared signed-out seat served the past", { ...shared, seesPast: true }],
];

const grants = [
  { roles: ["owner"], mutations: "*" as const },
  { roles: ["member"], mutations: ["graview:act-as", "graview:stop-acting-as"] },
];
const seenPolicy: Policy = { roles: ["owner", "member"], grants };
const hiddenPolicy: Policy = { roles: ["owner", "member"], grants, sees: [{ roles: "*", kinds: ["task", "persona"] }, { roles: ["owner", "member"], kinds: ["person"] }] } as Policy;

function opened(policy: Policy) {
  const app = defineApp({ name: "sweep", schema, mutations: [] as never, policy, version: 1 } as never);
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: {
      nodes: [
        { id: "person:pat", kind: "person", label: "Patricia" },
        { id: "t1", kind: "task", label: "One" },
        { id: "persona:helper", kind: "persona", name: "The Persona" },
      ],
      edges: [{ id: "own-helper", kind: "owner", from: "persona:helper", to: "person:pat" }],
    } as never,
    authorsApartKey: "sweep-secret",
  } as never);
  bindPerson(store, pat, "person:pat", { author: hostSeat() });
  store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: patsAgent });
  return store;
}

const personaIn = (nodes: readonly unknown[]) => (nodes as Record<string, unknown>[]).find((node) => node["id"] === "persona:helper")!;

describe("security and reliability fixes", () => {
  describe("a persona's holder", () => {
    for (const policy of [seenPolicy, hiddenPolicy]) {
      for (const [name, seat] of VISITORS) {
        it(`is said to ${name} as somebody, on every door${policy.sees ? ", where people are kept" : ""}`, () => {
          const store = opened(policy);
          expect(store.graph.getNode("persona:helper")).toMatchObject({ heldBy: AGENT, heldByName: NAME, heldFor: "person:pat" });
          const view = store.seenBy(seat);
          const held = personaIn([view.graph.getNode("persona:helper")]);
          expect(held["heldBy"]).toMatch(/^someone~/);
          expect(held["heldByName"]).toBe("Someone");
          expect(held["heldFor"]).toMatch(/^someone~/);
          expect(held["name"]).toBe("The Persona");
          // Who made each change is told a seat served the past as a member is told it: what the persona says is read here.
          const past = seat.seesPast === true;
          const changes = (ops: readonly { readonly primitives: unknown; readonly inverse?: unknown }[]) => ops.map((op) => [op.primitives, op.inverse]);
          const doors = {
            snapshot: view.snapshot(),
            log: changes(view.log.all()),
            served: changes(logSeenBy(store, seat)),
            ...(past ? {} : { whole: view.log.all(), words: historyInWords(view, { me: seat }) }),
            search: search(store, NAME, { principal: seat }).hits,
          };
          for (const [door, said] of Object.entries(doors)) {
            const text = JSON.stringify(said);
            expect(text, door).not.toContain(NAME);
            expect(text, door).not.toContain(AGENT);
            expect(text, door).not.toContain('"heldFor":"person:pat"');
          }
          expect(search(store, "Persona", { principal: seat }).hits.length).toBeGreaterThan(0);
        });
      }
    }

    it("is said as it is to a member, to a member served the app as it is now by name, and to the seat that acts as it", () => {
      const store = opened(hiddenPolicy);
      expect(store.seenBy(mia).graph.getNode("persona:helper")).toMatchObject({ heldBy: AGENT, heldByName: NAME, heldFor: "person:pat" });
      expect(store.seenBy(noPast).graph.getNode("persona:helper")).toMatchObject({ heldByName: NAME });
      expect(store.seenBy({ ...patsAgent, seesPast: false }).graph.getNode("persona:helper")).toMatchObject({ heldBy: AGENT, heldByName: NAME, heldFor: "person:pat" });
    });

    it("is said as somebody, the same one each time, once the holder stops", () => {
      const store = opened(seenPolicy);
      store.apply({ name: "graview:stop-acting-as", args: { id: "persona:helper" } } as never, { author: patsAgent });
      for (const [, seat] of VISITORS) {
        const text = JSON.stringify(seat.seesPast ? store.seenBy(seat).log.all().map((op) => [op.primitives, op.inverse]) : { log: store.seenBy(seat).log.all(), words: historyInWords(store.seenBy(seat), { me: seat }) });
        expect(text).not.toContain(NAME);
        expect(text).not.toContain(AGENT);
      }
    });

    it("is served through the storage port as the store in memory serves it", () => {
      const store = opened(hiddenPolicy);
      const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: store.schema, mutations: (store as unknown as { mutations: unknown }).mutations, policy: store.policy }, authorsApartKey: "sweep-secret" } as never);
      port.commitOps(store.log.all());
      for (const [, seat] of VISITORS) {
        const held = port.served(seat, store.graph.getNode("persona:helper") as never) as unknown as Record<string, unknown>;
        const inMemory = personaIn([store.seenBy(seat).graph.getNode("persona:helper")]);
        expect(held["heldByName"]).toBe("Someone");
        expect(held["heldFor"]).toBe(inMemory["heldFor"]);
        const page = JSON.stringify(historyPage(port, seat, { limit: 100 }).ops.map((op) => (seat.seesPast ? [op.primitives, op.inverse] : op)));
        expect(page).not.toContain(NAME);
        expect(page).not.toContain(AGENT);
        expect(find(port, seat, NAME).hits).toEqual([]);
        expect(find(port, seat, "Persona").hits.length).toBeGreaterThan(0);
      }
    });
  });
});
