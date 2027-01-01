import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import "../../src/rooms.js";
import { historyInWords } from "../../src/history.js";
import { search } from "../../src/search.js";
import { logSeenBy } from "../../src/seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { find, historyPage } from "../../src/storage/port-history.js";
import { encodeKey, prefixRange } from "../../src/storage/key.js";

/*
 * Security and reliability fixes (0.4.20).
 */

const OLIVE = "user:acct_olive9";
const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string(), note: z.string().optional(), made: z.string().optional() }), plural: "Tasks" } as never);
const schema = createSchema([person, task] as never) as unknown as AnySchema;

const grants = [{ roles: ["owner", "member"], mutations: "*" as const }];
const POLICIES: Record<string, Policy> = {
  "an app that keeps nothing": { roles: ["owner", "member"], grants } as never,
  "an app that keeps its people": { roles: ["owner", "member"], grants, sees: [{ roles: "*", kinds: ["task"] }, { roles: ["owner", "member"], kinds: ["person"] }] } as never,
};

const pat: Principal = { kind: "human", id: "user:acct_123abc", name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: OLIVE, name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  "a link visitor": { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  "the shared signed-out seat": { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  "a link visitor served the past": { kind: "human", id: "user:acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true },
};

/** The same app, with a task whose required text quotes a member's seat, and texts that quote a record a visitor may not see. */
function opened(policy: Policy) {
  const store = new Store<AnySchema>({ schema, mutations: [] as never, policy, authorsApartKey: "app-secret" } as never);
  store.applyPrimitives([{ op: "add-node", node: { id: "person:pat", kind: "person", label: "Pat" } }] as never, { author: olive } as never);
  store.applyPrimitives([{ op: "add-node", node: { id: "task:call", kind: "task", label: "Call acct_olive9", made: OLIVE } }] as never, { author: olive } as never);
  store.applyPrimitives([{ op: "patch-node", id: "task:call", before: {}, after: { note: "Ask user:acct_olive9 first, then acct_olive9 again" } }] as never, { author: pat } as never);
  store.applyPrimitives([{ op: "add-node", node: { id: "task:see", kind: "task", label: "See person:pat" } }] as never, { author: pat } as never);
  store.applyPrimitives([{ op: "add-node", node: { id: "task:mop", kind: "task", label: "Mop", note: "With person:pat" } }] as never, { author: pat } as never);
  return store;
}

const node = (store: Store<AnySchema>, seat: Principal, id: string) => store.seenBy(seat).graph.getNode(id as never) as unknown as Record<string, unknown> | undefined;

describe("security and reliability fixes", () => {
  for (const [world, policy] of Object.entries(POLICIES)) {
    for (const [name, seat] of Object.entries(VISITORS)) {
      it(`in ${world}, keeps for ${name} a record whose text names a member, the member said as somebody on every door`, () => {
        const store = opened(policy);
        const served = node(store, seat, "task:call");
        expect(served, "the record").toBeDefined();
        const said = served!["made"] as string;
        expect(said).toMatch(/^someone~[0-9a-f]{24}$/);
        expect(served!["label"]).toBe(`Call ${said}`);
        expect(served!["note"]).toBe(`Ask ${said} first, then ${said} again`);
        // The same name each time it is served.
        expect(node(store, seat, "task:call")!["label"]).toBe(`Call ${said}`);
        const view = store.seenBy(seat);
        // Who made each change is told a seat served the past as a member is told it: what each change wrote is read here.
        const changes = (ops: readonly { readonly primitives: unknown; readonly inverse?: unknown }[]) => (seat.seesPast ? ops.map((op) => [op.primitives, op.inverse]) : ops);
        const doors: Record<string, unknown> = {
          snapshot: view.snapshot(),
          log: changes(view.log.all()),
          served: changes(logSeenBy(store, seat)),
          words: seat.seesPast ? [] : historyInWords(view, { me: seat }),
          search: search(store, "Call", { principal: seat }).hits,
        };
        for (const [door, text] of Object.entries(doors)) expect(JSON.stringify(text), door).not.toContain("acct_olive9");
        expect(JSON.stringify(doors["snapshot"])).toContain(`Call ${said}`);
        expect(JSON.stringify(doors["log"]), "the log says the text").toContain(`Call ${said}`);
        expect(JSON.stringify(doors["log"]), "the log says the note").toContain(`Ask ${said} first`);
        expect(search(store, "Call", { principal: seat }).hits.some((hit) => (hit as { id?: string }).id === "task:call")).toBe(true);
        // A record a visitor may not see, quoted, is still kept from it where the app keeps its people.
        if (policy.sees) {
          expect(node(store, seat, "task:see"), "a record whose required text quotes a hidden record").toBeUndefined();
          expect(node(store, seat, "task:mop")!["note"]).toBeUndefined();
        }
      });
    }
  }

  it("still serves a member the text as written", () => {
    const store = opened(POLICIES["an app that keeps its people"]!);
    expect(node(store, pat, "task:call")).toMatchObject({ label: "Call acct_olive9", note: "Ask user:acct_olive9 first, then acct_olive9 again", made: OLIVE });
  });

  const PORTS = {
    "a port": (ops: readonly never[], policy: Policy) => {
      const port = memoryPort();
      openPortStore<AnySchema>({ port, app: { schema, mutations: [], policy }, authorsApartKey: "app-secret" } as never).commitOps(ops);
      return port;
    },
    "a port written by an earlier version": (ops: readonly never[], policy: Policy) => {
      const port = memoryPort();
      openPortStore<AnySchema>({ port, app: { schema, mutations: [], policy }, authorsApartKey: "app-secret" } as never).commitOps(ops);
      // What it keeps of the seats its changes name is what an earlier version never wrote.
      port.batch([...[...port.scan({ ...prefixRange(["meta", "named"]), limit: 1000 })].map(([key]) => ({ delete: key })), { delete: encodeKey(["meta", "named-kept"]) }]);
      return port;
    },
  };
  for (const [world, policy] of Object.entries(POLICIES)) for (const [kept, portOf] of Object.entries(PORTS)) {
    it(`in ${world}, serves every visitor seat through ${kept} as the store in memory serves it`, () => {
      const store = opened(policy);
      const port = openPortStore<AnySchema>({ port: portOf(store.log.all() as never, policy), app: { schema, mutations: [], policy }, authorsApartKey: "app-secret" } as never);
      for (const [name, seat] of Object.entries(VISITORS)) {
        for (const id of ["person:pat", "task:call", "task:see", "task:mop"]) {
          const inMemory = node(store, seat, id);
          const through = port.shownTo(seat, id) as unknown as Record<string, unknown> | undefined;
          expect(through, `${name}: ${id}`).toEqual(inMemory);
        }
        // Who made each change is told a seat served the past as a member is told it: what each change wrote is read here.
        const page = JSON.stringify(historyPage(port, seat, { limit: 100 }).ops.map((op) => (seat.seesPast ? [op.primitives, op.inverse] : op)));
        expect(page, name).not.toContain("acct_olive9");
        expect(find(port, seat, "Call").hits.map((hit) => (hit as { id?: string }).id), name).toEqual(search(store, "Call", { principal: seat }).hits.flatMap((hit) => ((hit as { about?: string }).about === "node" ? [(hit as { id?: string }).id] : [])));
      }
    });
  }

  describe("as the app grows", () => {
    const NONE = POLICIES["an app that keeps nothing"]!;
    const link = VISITORS["a link visitor"]!;
    const both = (build: (store: Store<AnySchema>) => void) => {
      const store = new Store<AnySchema>({ schema, mutations: [] as never, policy: NONE, authorsApartKey: "app-secret" } as never);
      const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: [], policy: NONE }, authorsApartKey: "app-secret" } as never);
      const commit = () => port.commitOps(store.log.all().slice(port.head) as never);
      build(store);
      commit();
      return { store, port, commit };
    };
    const add = (store: Store<AnySchema>, node: object, author: Principal) => store.applyPrimitives([{ op: "add-node", node }] as never, { author } as never);
    const label = (store: Store<AnySchema>, port: ReturnType<typeof both>["port"], id: string, seat: Principal = link) => [(node(store, seat, id) as { label?: string } | undefined)?.label, (port.shownTo(seat, id) as unknown as { label?: string } | undefined)?.label];

    it("says a seat apart in a text served before the seat first acted", () => {
      const { store, port, commit } = both((one) => add(one, { id: "task:c", kind: "task", label: "Call acct_olive9" }, pat));
      expect(label(store, port, "task:c")).toEqual(["Call acct_olive9", "Call acct_olive9"]);
      add(store, { id: "task:a", kind: "task", label: "Plan" }, olive);
      commit();
      for (const said of label(store, port, "task:c")) expect(said).toMatch(/^Call someone~[0-9a-f]{24}$/);
    });

    it("says apart a seat whose id another seat's begins", () => {
      const other: Principal = { ...olive, id: "user:acct_olive99" };
      const { store, port } = both((one) => {
        add(one, { id: "task:a", kind: "task", label: "Plan" }, olive);
        add(one, { id: "task:b", kind: "task", label: "Mop" }, other);
        add(one, { id: "task:c", kind: "task", label: "Call acct_olive99 and user:acct_olive99" }, pat);
      });
      for (const said of label(store, port, "task:c")) expect(said).not.toMatch(/acct_/);
    });

    it("says a seat apart whole, beside a person whose id ends as the seat's does", () => {
      for (const first of ["the seat", "the person"]) {
        const { store, port } = both((one) => {
          const person = () => add(one, { id: "person:acct_olive9", kind: "person", label: "Olive" }, pat);
          if (first === "the person") person();
          add(one, { id: "task:a", kind: "task", label: "Plan" }, olive);
          if (first === "the seat") person();
          add(one, { id: "task:c", kind: "task", label: "Call user:acct_olive9" }, pat);
        });
        const again = new Store<AnySchema>({ schema, mutations: [] as never, policy: NONE, authorsApartKey: "app-secret" } as never);
        for (const op of store.log.all()) again.applyPrimitives(op.primitives as never, { author: op.author } as never);
        for (const said of [...label(store, port, "task:c"), (node(again, link, "task:c") as { label?: string } | undefined)?.label]) expect(said, first).toMatch(/^Call someone~[0-9a-f]{24}$/);
      }
    });

    it("reads a text dense with kinds said through the port at about the cost of the store in memory", () => {
      const note = Array.from({ length: 10_000 }, (_, at) => `q${at.toString(36)}:`).join("");
      const { store, port } = both((one) => add(one, { id: "task:c", kind: "task", label: "Dense", note }, olive));
      for (const seat of [pat, link]) {
        const began = performance.now();
        port.shownTo(seat, "task:c");
        expect(performance.now() - began, seat.id).toBeLessThan(250);
        expect(port.shownTo(seat, "task:c")?.["label" as never]).toBe(node(store, seat, "task:c")?.["label"]);
      }
    });
  });
});
