import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, logSeenBy, nodeRef, Store, TYPE_TEXT, z, type AnySchema, type Epoch, type Operation, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import "../../src/rooms.js";
import "../../src/typing.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { fillFromCheckpoint } from "../../src/storage/port-fill.js";
import { historyPage } from "../../src/storage/port-history.js";
import { encodeKey, prefixRange } from "../../src/storage/key.js";
import type { StoragePort } from "../../src/storage/port.js";
import { noteSeat, quotesIn, type Held } from "../../src/ops/ids-in-text.js";
import { archivedSeenBy } from "../../src/archived-seen.js";
import { pastOf } from "../../src/past.js";

/*
 * The port says the seats a text quotes apart, and judges the ids it names, as the memory store does.
 */

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string(), note: z.string().optional(), body: z.string().max(5000).optional() }), plural: "Tasks" } as never);
const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" } as never);
const schema = createSchema([person, task, secret] as never) as unknown as AnySchema;
const make = bindSchema(schema).defineMutation;
const mutations = [
  make("add-task", {
    title: "Add a task",
    creates: ["task"],
    input: z.object({ id: z.string(), label: z.string(), body: z.string().optional() }),
    apply(ctx, args) {
      ctx.addNode({ id: args.id, kind: "task", label: args.label, ...(args.body !== undefined ? { body: args.body } : {}) } as never);
    },
  }),
  make("write-body", {
    title: "Write the body",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), body: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { body: args.body } as never);
    },
  }),
];

const grants = [{ roles: ["owner", "member"], mutations: "*" as const }];
const POLICIES: Record<string, Policy> = {
  "an app that keeps nothing": { roles: ["owner", "member"], grants } as never,
  "an app that keeps its people": { roles: ["owner", "member"], grants, sees: [{ roles: "*", kinds: ["task"] }, { roles: ["owner", "member"], kinds: ["person", "secret"] }] } as never,
};
const NONE = POLICIES["an app that keeps nothing"]!;


const PAT = "user:acct_123abc";
const pat: Principal = { kind: "human", id: PAT, name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: "user:acct_olive9", name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  "a link visitor": { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  "the shared signed-out seat": { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  "a link visitor served the past": { kind: "human", id: "user:acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true },
};
const link = VISITORS["a link visitor"]!;

const KEY = "app-secret";
const memory = (policy: Policy, extra: object = {}) => new Store<AnySchema>({ schema, mutations: mutations as never, policy, authorsApartKey: KEY, ...extra } as never);
const portOver = (port: StoragePort, policy: Policy, extra: object = {}) => openPortStore<AnySchema>({ port, app: { schema, mutations, policy }, authorsApartKey: KEY, ...extra } as never);
const add = (store: Store<AnySchema>, node: object, author: Principal) => store.applyPrimitives([{ op: "add-node", node }] as never, { author } as never);
const node = (store: Store<AnySchema>, seat: Principal, id: string) => store.seenBy(seat).graph.getNode(id as never) as unknown as Record<string, unknown> | undefined;
const shown = (port: PortStore<AnySchema>, seat: Principal, id: string) => port.shownTo(seat, id) as unknown as Record<string, unknown> | undefined;
/** What a port keeps of the seats its changes name, taken out: a port an earlier version wrote. */
const asEarlier = (port: StoragePort) => port.batch([...[...port.scan({ ...prefixRange(["meta", "named"]), limit: 100_000 })].map(([key]) => ({ delete: key })), { delete: encodeKey(["meta", "named-kept"]) }]);

/** The records a page holds once it folds these ops, from what it held. */
function folded(ops: readonly Operation[], from: Map<string, Record<string, unknown>> = new Map()): Map<string, Record<string, unknown>> {
  const nodes = new Map([...from].map(([id, one]) => [id, { ...one }]));
  for (const op of ops)
    for (const primitive of op.primitives) {
      if (primitive.op === "add-node") nodes.set(primitive.node.id, { ...primitive.node });
      else if (primitive.op === "remove-node") nodes.delete(primitive.node.id);
      else if (primitive.op === "patch-node") {
        const one = nodes.get(primitive.id);
        if (one) for (const [field, value] of Object.entries(primitive.after)) if ((value as { $unset?: true } | undefined)?.$unset) delete one[field];
          else one[field] = value;
      } else if (primitive.op === "splice-text") {
        const one = nodes.get(primitive.id);
        if (!one) continue;
        const text = String(one[primitive.field] ?? "");
        expect(text.slice(primitive.at, primitive.at + primitive.removed.length), "the text is where the splice says").toBe(primitive.removed);
        one[primitive.field] = text.slice(0, primitive.at) + primitive.inserted + text.slice(primitive.at + primitive.removed.length);
      }
    }
  return nodes;
}

describe("the port says seats apart as the memory store does", () => {
  describe("two stores on one port", () => {
    it("the port reads the seats named by every change to it, whichever store on it made the change", () => {
      const store = memory(NONE);
      add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
      const port = memoryPort();
      const writer = portOver(port, NONE);
      writer.commitOps(store.log.all() as never);
      const reader = portOver(port, NONE);
      expect(shown(reader, link, "task:c")?.["label"]).toBe("Call acct_123abc");
      // The member acts, through the other store: the reader's head stays where it opened.
      add(store, { id: "task:a", kind: "task", label: "Plan" }, pat);
      writer.commitOps(store.log.all().slice(writer.head) as never);
      expect(reader.head).toBeLessThan(writer.head);
      const inMemory = node(store, link, "task:c");
      expect(inMemory?.["label"]).toMatch(/^Call someone~[0-9a-f]{24}$/);
      for (const [name, seat] of Object.entries(VISITORS)) expect(shown(reader, seat, "task:c"), name).toEqual(node(store, seat, "task:c"));
    });
  });

  describe("two stores on one storage, each handed its own port over it", () => {
    const over = (port: StoragePort): StoragePort => ({ get: (keys) => port.get(keys), scan: (range) => port.scan(range), batch: (writes, expect) => port.batch(writes, expect), formats: () => port.formats() });
    for (const [name, [writes, reads]] of Object.entries({ "the reader handed another": [false, true], "the writer handed another": [true, false] } as const))
      it(`read the seats every change names, with ${name}, through the port as in memory`, () => {
        const store = memory(NONE);
        add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
        const port = memoryPort();
        const writer = portOver(writes ? over(port) : port, NONE);
        writer.commitOps(store.log.all() as never);
        const reader = portOver(reads ? over(port) : port, NONE);
        expect(shown(reader, link, "task:c")?.["label"]).toBe("Call acct_123abc");
        add(store, { id: "task:a", kind: "task", label: "Plan" }, pat);
        writer.commitOps(store.log.all().slice(writer.head) as never);
        for (const [seatName, seat] of Object.entries(VISITORS)) expect(shown(reader, seat, "task:c"), seatName).toEqual(node(store, seat, "task:c"));
        expect(shown(reader, link, "task:c")?.["label"]).toMatch(/^Call someone~[0-9a-f]{24}$/);
      });
  });

  describe("a store on a port another writes to directly", () => {
    it("reads the seats the change written names, in the same turn, through the port as in memory", () => {
      const store = memory(NONE);
      add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
      const port = memoryPort();
      const elsewhere = memoryPort();
      for (const one of [port, elsewhere]) portOver(one, NONE).commitOps(store.log.all() as never);
      const reader = portOver(port, NONE);
      // What a store elsewhere writes for the member's change, written on this port by hand.
      const batches: [Parameters<StoragePort["batch"]>[0], Parameters<StoragePort["batch"]>[1]][] = [];
      const recorded: StoragePort = { get: (keys) => elsewhere.get(keys), scan: (range) => elsewhere.scan(range), batch: (writes, expect) => (batches.push([writes, expect]), elsewhere.batch(writes, expect)), formats: () => elsewhere.formats() };
      const writer = portOver(recorded, NONE);
      add(store, { id: "task:a", kind: "task", label: "Plan" }, pat);
      writer.commitOps(store.log.all().slice(writer.head) as never);
      expect(batches.length).toBeGreaterThan(0);
      expect(shown(reader, link, "task:c")?.["label"]).toBe("Call acct_123abc");
      for (const [writes, expect] of batches) port.batch(writes, expect);
      for (const [name, seat] of Object.entries(VISITORS)) expect(shown(reader, seat, "task:c"), name).toEqual(node(store, seat, "task:c"));
      expect(shown(reader, link, "task:c")?.["label"]).toMatch(/^Call someone~[0-9a-f]{24}$/);
    });
  });

  describe("ids inside text", () => {
    const IDS = ["secret:two words", `secret:${"x".repeat(240)}`, "secret:a\tb", "a-b-c:d", "_x:kept1"];
    const built = (policy: Policy) => {
      const store = memory(policy);
      for (const id of IDS) add(store, { id, kind: "secret", label: "Kept" }, olive);
      IDS.forEach((id, at) => add(store, { id: `task:t${at}`, kind: "task", label: "Plan", note: `See ${id}, then rest.` }, olive));
      add(store, { id: "task:inside", kind: "task", label: "Plan", note: `(${IDS[0]})${IDS[3]}.${IDS[4]}` }, olive);
      return store;
    };
    for (const [world, policy] of Object.entries(POLICIES))
      it(`in ${world}, the port finds the ids in a text that the memory store finds, of every length and character`, () => {
        const store = built(policy);
        for (const earlier of [false, true]) {
          const port = memoryPort();
          portOver(port, policy).commitOps(store.log.all() as never);
          if (earlier) asEarlier(port);
          const through = portOver(port, policy);
          for (const seat of [...Object.values(VISITORS), pat])
            for (const id of [...IDS.map((_, at) => `task:t${at}`), "task:inside"]) expect(shown(through, seat, id), `${seat.id}: ${id}`).toEqual(node(store, seat, id));
          // Where the app keeps what quotes them from the visitor, it is kept: the note goes.
          if (policy.sees) for (const id of IDS.map((_, at) => `task:t${at}`)) expect(shown(through, link, id)?.["note"], id).toBeUndefined();
        }
      });
  });

  describe("texts the port reads as the memory store does", () => {
    const TEXTS: Record<string, string> = {
      "a long text with no colon": "word ".repeat(80_000),
      "a colon that begins a word": "See :secret:two words and :a-b-c:d now",
      "many words that begin as an id does and name none": Array.from({ length: 60 }, () => `task:${"a-".repeat(95)}`).join(" "),
      "an address with many parts": Array.from({ length: 80 }, (_, at) => `https://example.com/a/b/${at}?x=1&y=2`).join(" "),
    };
    for (const [name, note] of Object.entries(TEXTS))
      it(`the port judges ${name} as the memory store does, in about the time it takes`, () => {
        const policy = POLICIES["an app that keeps its people"]!;
        const store = memory(policy);
        for (const id of ["secret:two words", "a-b-c:d", "task:t"]) add(store, { id, kind: id.startsWith("task") ? "task" : "secret", label: "Kept" }, olive);
        add(store, { id: "task:n", kind: "task", label: "Plan", note }, olive);
        const port = portOver(memoryPort(), policy);
        port.commitOps(store.log.all() as never);
        const began = performance.now();
        for (const seat of Object.values(VISITORS)) expect(shown(port, seat, "task:n"), seat.id).toEqual(node(store, seat, "task:n"));
        expect(performance.now() - began).toBeLessThan(1000);
      });
  });

  describe("a store of the past and the archive", () => {
    it("say apart a member the host names after they were first read", () => {
      const store = memory(NONE);
      add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
      add(store, { id: "task:d", kind: "task", label: "Done" }, olive);
      const kept = { ops: store.log.all(), epochs: [...store.log.epochs()] };
      const archive = () => archivedSeenBy(store, kept, link, { from: 0, to: store.log.length });
      const moment = pastOf(store, 1);
      const past = () => moment.seenBy(link).graph.getNode("task:c" as never) as unknown as Record<string, unknown>;
      expect(JSON.stringify(archive())).toContain("acct_123abc");
      expect(past()["label"]).toBe("Call acct_123abc");
      store.knowSeats([PAT]);
      expect(JSON.stringify(archive())).not.toContain("acct_123abc");
      expect(past()["label"]).toMatch(/^Call someone~[0-9a-f]{24}$/);
    });
  });

  describe("a port an earlier version wrote", () => {
    /** The port, counting how often its makers are read whole. */
    const counted = (port: StoragePort) => {
      let read = 0;
      const makers = prefixRange(["meta", "maker"]);
      const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, at) => byte === b[at]);
      const wrapped: StoragePort = { ...port, get: (keys) => port.get(keys), batch: (writes, expect) => port.batch(writes, expect), formats: () => port.formats(), scan: (range) => (same(range.from, makers.from) && same(range.to, makers.to) && (read++, true), port.scan(range)) };
      return { port: wrapped, read: () => read };
    };

    it("is read for the seats its text may quote once, and keeps what it read for every store opened after", () => {
      const store = memory(NONE);
      add(store, { id: "task:a", kind: "task", label: "Plan" }, pat);
      add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
      const port = memoryPort();
      portOver(port, NONE).commitOps(store.log.all() as never);
      asEarlier(port);
      const { port: watched, read } = counted(port);
      const first = portOver(watched, NONE);
      expect(shown(first, link, "task:c")).toEqual(node(store, link, "task:c"));
      expect(read()).toBe(1);
      expect(port.get([encodeKey(["meta", "named-kept"])])[0]).toBeDefined();
      for (let wake = 0; wake < 3; wake++) expect(shown(portOver(watched, NONE), link, "task:c")).toEqual(node(store, link, "task:c"));
      expect(read(), "read once, not once a store").toBe(1);
    });

    it("keeps nothing from a store that only reads, and is read again by the next", () => {
      const store = memory(NONE);
      add(store, { id: "task:a", kind: "task", label: "Plan" }, pat);
      add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
      const port = memoryPort();
      portOver(port, NONE).commitOps(store.log.all() as never);
      asEarlier(port);
      expect(shown(portOver(port, NONE, { readOnly: true }), link, "task:c")).toEqual(node(store, link, "task:c"));
      expect(port.get([encodeKey(["meta", "named-kept"])])[0]).toBeUndefined();
      expect(shown(portOver(port, NONE), link, "task:c")).toEqual(node(store, link, "task:c"));
      expect(port.get([encodeKey(["meta", "named-kept"])])[0]).toBeDefined();
    });

    for (const [world, policy] of Object.entries(POLICIES))
      it(`in ${world}, filled from a checkpoint, knows each member who wrote a field the checkpoint holds, as the memory store does`, () => {
        const first = memory(policy);
        add(first, { id: "task:plan", kind: "task", label: "Plan" }, olive);
        add(first, { id: "task:call", kind: "task", label: "Call acct_123abc" }, olive);
        first.applyPrimitives([{ op: "patch-node", id: "task:plan", before: {}, after: { note: "task:call" } }] as never, { author: pat } as never);
        const checkpoint = (first as unknown as { checkpoint(options: object): Epoch }).checkpoint({ seq: first.log.length, keepOps: 0, keepDays: 0 });
        const store = memory(policy, { snapshot: checkpoint.base, epochs: [checkpoint], horizon: checkpoint.seq, log: [] });
        const port = memoryPort();
        let filling = portOver(port, policy);
        for (let calls = 0; calls < 100 && !fillFromCheckpoint(filling, { checkpoint }).done; calls++) filling = portOver(port, policy);
        asEarlier(port);
        const through = portOver(port, policy);
        for (const [name, seat] of Object.entries(VISITORS)) {
          const served = node(store, seat, "task:call");
          expect(served?.["label"], name).toMatch(/^Call someone~[0-9a-f]{24}$/);
          expect(shown(through, seat, "task:call"), name).toEqual(served);
        }
      });
  });

  describe("collaborative text", () => {
    const TYPED: Record<string, readonly (readonly [string, Record<string, unknown>])[]> = {
      "a splice that quotes a member": [[TYPE_TEXT, { node: "task:n", field: "body", at: 5, remove: 0, insert: " acct_123abc" }]],
      "a splice that quotes a member, then one beside it": [
        [TYPE_TEXT, { node: "task:n", field: "body", at: 5, remove: 0, insert: " acct_123abc" }],
        [TYPE_TEXT, { node: "task:n", field: "body", at: 0, remove: 0, insert: "Hi " }],
      ],
      "a splice that quotes a member, then one that takes the quote out": [
        [TYPE_TEXT, { node: "task:n", field: "body", at: 5, remove: 0, insert: " acct_123abc" }],
        [TYPE_TEXT, { node: "task:n", field: "body", at: 0, remove: 17, insert: "Bye" }],
      ],
      "the same text written whole": [["write-body", { id: "task:n", body: "Hello acct_123abc" }]],
    };
    const WHERE = { "from its first change": false, "filled from a checkpoint": true } as const;
    for (const [where, checkpointed] of Object.entries(WHERE))
      for (const [policyName, policy] of Object.entries(POLICIES))
        for (const [typed, acts] of Object.entries(TYPED))
          it(`${where}, in ${policyName}, serves each visitor ${typed} as the text they are served, through the port as in memory, and their copy folds to it`, () => {
            let store = memory(policy);
            store.apply({ name: "add-task", args: { id: "task:a", label: "Plan" } }, { author: pat });
            store.apply({ name: "add-task", args: { id: "task:n", label: "Notes", body: "Hello" } }, { author: olive });
            let checkpoint: Epoch | undefined;
            if (checkpointed) {
              checkpoint = (store as unknown as { checkpoint(options: object): Epoch }).checkpoint({ seq: store.log.length, keepOps: 0, keepDays: 0 });
              store = memory(policy, { snapshot: checkpoint.base, epochs: [checkpoint], horizon: checkpoint.seq, log: [] });
            }
            const from = store.log.length;
            for (const [name, args] of acts) store.apply({ name, args: args as never }, { author: olive });
            const tail = store.log.all().filter((op) => op.seq >= from);
            const port = memoryPort();
            let through = portOver(port, policy);
            if (checkpoint) {
              for (let calls = 0; calls < 100 && !fillFromCheckpoint(through, { checkpoint }).done; calls++) through = portOver(port, policy);
              through = portOver(port, policy);
              through.commitOps(tail as never);
            } else through.commitOps(store.log.all() as never);
            for (const [name, seat] of Object.entries(VISITORS)) {
              const now = node(store, seat, "task:n");
              expect(JSON.stringify(now), name).not.toContain("acct_123abc");
              expect(shown(through, seat, "task:n"), name).toEqual(now);
              const served = logSeenBy(store, seat);
              const page = historyPage(through, seat, { from, limit: 100 }).ops;
              expect(page.map((op) => op.primitives), `${name}: the port's history`).toEqual(served.slice(-tail.length).map((op) => op.primitives));
              for (const text of [served, page]) expect(JSON.stringify(text), name).not.toContain("acct_123abc");
              // A copy that held the record as it was served before the change folds to it as it is served now.
              const before = checkpoint ? new Map([["task:n", { ...(checkpoint.base.nodes.find((one) => one.id === "task:n") as object) } as Record<string, unknown>]]) : undefined;
              const copy = before ? folded(page, before) : folded(historyPage(through, seat, { limit: 100 }).ops);
              expect(copy.get("task:n")?.["body"], name).toBe(now?.["body"]);
            }
          });
  });

  describe("a bare account that is two seats", () => {
    const BOTH = ["user:acct_x1abc", "agent:acct_x1abc"];
    const reader: Principal = { kind: "human", id: "user:acct_x1abc", name: "X", roles: [], linkVisitor: true };
    for (const order of [BOTH, [...BOTH].reverse()])
      it(`says a bare account two seats share apart as one seat (${order[0]} met first), to every visitor, through the port as in memory`, () => {
        const store = memory(NONE);
        order.forEach((id, at) => add(store, { id: `task:m${at}`, kind: "task", label: "Made" }, { kind: id.startsWith("agent:") ? "agent" : "human", id, roles: ["member"] } as Principal));
        add(store, { id: "task:c", kind: "task", label: "Call acct_x1abc" }, olive);
        const port = memoryPort();
        portOver(port, NONE).commitOps(store.log.all() as never);
        const again = memoryPort();
        portOver(again, NONE).commitOps(store.log.all() as never);
        asEarlier(again);
        const other = memory(NONE);
        for (const op of [...store.log.all()].reverse().filter((one) => one.primitives.some((p) => p.op === "add-node" && (p.node as { id: string }).id.startsWith("task:m")))) other.applyPrimitives(op.primitives as never, { author: op.author } as never);
        add(other, { id: "task:c", kind: "task", label: "Call acct_x1abc" }, olive);
        for (const seat of [...Object.values(VISITORS), reader]) {
          const said = node(store, seat, "task:c")?.["label"];
          expect(said, seat.id).toMatch(/^Call someone~[0-9a-f]{24}$/);
          expect(node(other, seat, "task:c")?.["label"], `${seat.id}, met the other way round`).toBe(said);
          expect(shown(portOver(port, NONE), seat, "task:c")?.["label"], seat.id).toBe(said);
          expect(shown(portOver(again, NONE), seat, "task:c")?.["label"], `${seat.id}, an earlier version's port`).toBe(said);
        }
      });
  });

  describe("the host's members, said again", () => {
    for (const [world, policy] of Object.entries(POLICIES))
      it(`in ${world}, a member the host names after the store opened is said apart from the next read, through the port as in memory`, () => {
        const store = memory(policy);
        add(store, { id: "task:c", kind: "task", label: "Call acct_123abc" }, olive);
        const port = portOver(memoryPort(), policy);
        port.commitOps(store.log.all() as never);
        for (const seat of Object.values(VISITORS)) {
          expect(node(store, seat, "task:c")?.["label"]).toBe("Call acct_123abc");
          expect(shown(port, seat, "task:c")?.["label"]).toBe("Call acct_123abc");
          logSeenBy(store, seat);
          historyPage(port, seat, { limit: 100 });
        }
        store.knowSeats([PAT]);
        port.knowSeats([PAT]);
        for (const [name, seat] of Object.entries(VISITORS)) {
          const served = node(store, seat, "task:c");
          expect(served?.["label"], name).toMatch(/^Call someone~[0-9a-f]{24}$/);
          expect(shown(port, seat, "task:c"), name).toEqual(served);
          expect(JSON.stringify(logSeenBy(store, seat)), name).not.toContain("acct_123abc");
          expect(JSON.stringify(historyPage(port, seat, { limit: 100 }).ops), name).not.toContain("acct_123abc");
        }
        expect(node(store, pat, "task:c")?.["label"]).toBe("Call acct_123abc");
      });
  });

  describe("a large app", () => {
    it("opens through a port and judges its first text at about the cost it did, the seats it names read once", () => {
      const store = memory(NONE);
      const seats = Array.from({ length: 400 }, (_, at) => ({ kind: "human", id: `user:acct_m${at}x`, roles: ["member"] }) as Principal);
      const primitives = Array.from({ length: 8000 }, (_, at) => ({ op: "add-node", node: { id: `task:r${at}`, kind: "task", label: `Record ${at}`, note: `For acct_m${at % 400}x and task:r${(at + 1) % 8000}` } }));
      for (let at = 0; at < primitives.length; at += 20) store.applyPrimitives(primitives.slice(at, at + 20) as never, { author: seats[(at / 20) % seats.length]! } as never);
      const port = memoryPort();
      portOver(port, NONE).commitOps(store.log.all() as never);
      const time = (label: string) => {
        const began = performance.now();
        const opened = portOver(port, NONE);
        const said = shown(opened, link, "task:r7")?.["note"];
        return { label, ms: performance.now() - began, said };
      };
      asEarlier(port);
      const once = time("an earlier version's port, read once");
      const after = time("the same port, as kept");
      const fresh = time("again");
      expect(once.said).toMatch(/^For someone~[0-9a-f]{24} and task:r8$/);
      expect(after.said).toBe(once.said);
      expect(fresh.said).toBe(once.said);
      // Read for its seats once: each store opened after reads what was kept, in a moment.
      expect(after.ms, `${once.ms.toFixed(0)} ms, then ${after.ms.toFixed(0)} ms`).toBeLessThan(Math.max(150, once.ms));
      expect(once.ms).toBeLessThan(5000);
    }, 60_000);
  });

  describe("characters that are no part of a word", () => {
    const MARKS: Record<string, string> = { "a zero-width space": "\u200b", "a zero-width joiner": "\u200d", "a soft hyphen": "\u00ad", "a word joiner": "\u2060", "a combining accent": "\u0301" };
    const KEEPS = POLICIES["an app that keeps its people"]!;
    for (const [name, mark] of Object.entries(MARKS))
      for (const [side, around] of Object.entries({ before: (id: string) => `Call ${mark}${id} soon`, after: (id: string) => `Call ${id}${mark} soon` }))
        it(`end the word before an id when ${name} is ${side} it, through the port as in memory`, () => {
          const store = memory(KEEPS);
          add(store, { id: "task:a", kind: "task", label: "Plan" }, pat);
          add(store, { id: "secret:s1", kind: "secret", label: "Kept" }, olive);
          add(store, { id: "task:seat", kind: "task", label: "Plan", note: around("acct_123abc") }, olive);
          add(store, { id: "task:record", kind: "task", label: "Plan", note: around("secret:s1") }, olive);
          const port = portOver(memoryPort(), KEEPS);
          port.commitOps(store.log.all() as never);
          for (const [seatName, seat] of Object.entries(VISITORS)) {
            const seatNote = node(store, seat, "task:seat")?.["note"];
            if (mark !== "\u0301" || side === "before") expect(seatNote, seatName).toMatch(/someone~[0-9a-f]{24}/);
            expect(String(seatNote ?? ""), seatName).not.toContain("acct_123abc");
            expect(node(store, seat, "task:record")?.["note"], seatName).toBeUndefined();
            for (const id of ["task:seat", "task:record"]) expect(shown(port, seat, id), `${seatName}: ${id}`).toEqual(node(store, seat, id));
            expect(JSON.stringify(historyPage(port, seat, { limit: 100 }).ops), seatName).not.toMatch(/acct_123abc|secret:s1/);
          }
        });
  });

  describe("a text that names many records", () => {
    const KEEPS = POLICIES["an app that keeps its people"]!;
    const citing = (count: number, suffix = "") => {
      const store = memory(KEEPS);
      for (let at = 0; at < count; at += 50) store.applyPrimitives(Array.from({ length: Math.min(50, count - at) }, (_, one) => ({ op: "add-node", node: { id: `task:q${at + one}${suffix}`, kind: "task", label: "Cited" } })) as never, { author: olive } as never);
      add(store, { id: "secret:s1", kind: "secret", label: "Kept" }, olive);
      add(store, { id: "task:n", kind: "task", label: "Plan", note: Array.from({ length: count }, (_, at) => `task:q${at}`).join(", ") }, olive);
      const port = memoryPort();
      portOver(port, KEEPS).commitOps(store.log.all() as never);
      return { store, port };
    };
    it("of five hundred, is told a visitor through the port as in memory", () => {
      const { store, port } = citing(500);
      expect(node(store, link, "task:n")?.["note"]).toContain("task:q499");
      expect(shown(portOver(port, KEEPS), link, "task:n")).toEqual(node(store, link, "task:n"));
      expect(JSON.stringify(historyPage(portOver(port, KEEPS), link, { limit: 100 }).ops.flatMap((op) => op.primitives).filter((one) => one.op === "add-node" && one.node.id === "task:n"))).toContain("task:q499");
    });
    for (const [name, suffix] of Object.entries({ "records it holds": "", "ids no record holds": "x" }))
      it(`naming more ${name} than the port asks of for one text, is kept from a visitor through the port, on the record and in its history, however much the store read before`, () => {
        const { store, port } = citing(1100, suffix);
        expect(node(store, link, "task:n")?.["note"]).toContain("task:q1099");
        const one = portOver(port, KEEPS);
        const told = () => historyPage(one, link, { limit: 100 }).ops.flatMap((op) => op.primitives).filter((primitive) => primitive.op === "add-node" && primitive.node.id === "task:n");
        for (let again = 0; again < 2; again++) {
          expect(shown(one, link, "task:n")?.["note"]).toBeUndefined();
          expect(told().length).toBe(1);
          expect(JSON.stringify(told())).not.toContain("task:q1099");
        }
      });
  });

  describe("a word two seats share", () => {
    it("is kept from a text told even a reader who holds one of them, where the text cannot be said again", () => {
      const held: Held = { read: 0, ops: 0, longest: 0, ids: new Set(), firsts: new Set(), seats: new Map(), people: new Set() };
      for (const id of ["user:acct_x1abc", "agent:acct_x1abc"]) noteSeat(held, id);
      const reader: Principal = { kind: "agent", id: "agent:acct_x1abc", roles: [], linkVisitor: true };
      expect(held.seats.get("acct_x1abc")?.[0]).toBe(reader.id);
      const one: Principal = { kind: "human", id: "user:acct_y2def", roles: [], linkVisitor: true };
      noteSeat(held, one.id);
      expect(quotesIn(held, () => false, "Call acct_y2def", undefined, one)).toBe(true);
      expect(quotesIn(held, () => false, "Call acct_x1abc", undefined, reader)).toBe(false);
      expect(quotesIn(held, () => false, "Call agent:acct_x1abc", undefined, reader)).toBe(true);
    });
  });
});
