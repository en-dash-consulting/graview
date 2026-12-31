import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, servedAsker, Store, visitorAskerOf, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { messagesIn } from "../../src/rooms.js";
import { mineBy } from "../../src/permissions/sight.js";
import { interactionsOf, seatTurnsOf } from "../../src/catalog.js";
import { archivedSeenBy } from "../../src/archived-seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";

/*
 * A VISITOR'S EARLIER CONVERSATIONS ARE STILL THEIRS (Graview HQ
 * feature:f-old-visitor-askers-served-as-digests). A message kept in an
 * earlier version names its visitor in the form of then; it is served, to
 * every seat on every surface, and matched for whose it is, as the name
 * `visitorAskerOf` gives the same visitor now. Nothing kept is rewritten.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task, ...installation.kinds]), mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }) });

const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const seat = { kind: "human", id: "anonymous", name: "Anyone", roles: [], shared: true } as const;
const KEY = "c0ffee11c0ffee22c0ffee33c0ffee44";
const first: Principal = { ...seat, visitorKey: KEY };
const second: Principal = { ...seat, visitorKey: "5eed5eed5eed5eed5eed5eed5eed5eed" };
const firstsAi: Principal = { kind: "agent", id: "ai", name: "Graview", roles: [], onBehalfOf: first };
const earlier = `visitor~${KEY}`;
const snapshot = { nodes: [{ id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" }], edges: [] };

const options = (hour: number) => {
  let clock = 0;
  return { schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" as const }, now: () => `2026-12-02T${hour}:00:${String(clock++).padStart(2, "0")}.000Z` };
};

/** The first visitor's request and their turn with the AI as an earlier version kept them in the log. */
function earlierLog(): Operation[] {
  const now = new Store<AnySchema>({ ...options(10), snapshot: snapshot as never });
  now.apply({ name: "post-message", args: { room: "owners", body: "Please add a map" } }, { author: first });
  now.apply({ name: "keep-ai-turn", args: { room: "~asks", door: "seat", ask: "What is due?", answer: "Nothing today." } }, { author: firstsAi });
  const log = JSON.parse(JSON.stringify(now.log.all()).split(visitorAskerOf(first)!).join(earlier)) as Operation[];
  expect(JSON.stringify(log)).toContain(earlier);
  return log;
}

/** A store whose log keeps the first visitor's request and their turn with the AI as an earlier version kept them. */
const keptEarlier = (): Store<AnySchema> => new Store<AnySchema>({ ...options(11), log: earlierLog() });

const served = (store: Store<AnySchema>, who: Principal) => {
  const view = store.seenBy(who);
  return JSON.stringify({ nodes: view.graph.allNodes(), snapshot: view.snapshot(), log: view.log.all(), epochs: view.log.epochs() });
};

describe("a conversation a visitor began in an earlier version", () => {
  it("keeps what it was kept as", () => {
    const store = keptEarlier();
    expect(messagesIn(store.graph as never, "owners")[0]!.asker).toBe(earlier);
  });

  it("is served to every seat under the visitor's name of now", () => {
    const store = keptEarlier();
    for (const who of [nora, first, second, firstsAi]) {
      const all = served(store, who);
      expect(all).not.toContain(earlier);
      // Which visitor did what is the host's and that visitor's own (`visitorsApart`).
      if (who === nora || who === second) expect(all).not.toContain(KEY);
    }
    const ownersSee = messagesIn(store.seenBy(nora).graph as never, "owners");
    expect(ownersSee[0]!.asker).toBe(visitorAskerOf(first));
  });

  it("is served from the archive under the visitor's name of now", () => {
    const store = keptEarlier();
    const answer = archivedSeenBy(store, { ops: store.log.all() } as never, nora, { from: 0, to: store.log.all().length });
    expect(JSON.stringify(answer)).not.toContain(KEY);
  });

  it("is still that visitor's to read, answer and change, and no other visitor's", () => {
    const store = keptEarlier();
    const bodies = (who: Principal) => messagesIn(store.seenBy(who).graph as never, "owners").map((one) => one.body);
    expect(bodies(first)).toEqual(["Please add a map"]);
    expect(bodies(second)).toEqual([]);
    const opener = messagesIn(store.graph as never, "owners")[0]!;
    expect(() => store.apply({ name: "post-message", args: { room: "owners", body: "Me too", replyTo: opener.id } }, { author: second })).toThrow();
    expect(() => store.apply({ name: "edit-message", args: { id: opener.id, body: "Changed" } }, { author: second })).toThrow();
    store.apply({ name: "post-message", args: { room: "owners", body: "Added", replyTo: opener.id } }, { author: nora });
    store.apply({ name: "post-message", args: { room: "owners", body: "Thank you", replyTo: opener.id } }, { author: first });
    store.apply({ name: "edit-message", args: { id: opener.id, body: "Please add a garden map" } }, { author: first });
    expect(bodies(first)).toEqual(["Please add a garden map", "Added", "Thank you"]);
    expect(bodies(second)).toEqual([]);
    // What is said in it now is kept under the name of now.
    const answers = messagesIn(store.graph as never, "owners").filter((one) => one.id !== opener.id);
    expect(answers.map((one) => one.asker)).toEqual([visitorAskerOf(first), visitorAskerOf(first)]);
  });

  it("is that visitor's by the sight that keeps conversations with the AI", () => {
    const store = keptEarlier();
    const turns = (who: Principal) => seatTurnsOf(store.seenBy(who).graph as never, visitorAskerOf(who)).map((one) => one.text);
    expect(turns(first)).toEqual(["What is due?", "Nothing today."]);
    expect(turns(second)).toEqual([]);
    expect(interactionsOf(store.graph as never, { principal: second, policy: store.policy })).toEqual([]);
    expect(mineBy(first, earlier)).toBe(true);
    expect(mineBy(second, earlier)).toBe(false);
  });
});

describe("a conversation a visitor began in an earlier version, in an app that keeps nothing from anybody", () => {
  it("is served to every seat under the visitor's name of now", () => {
    const { policy: _policy, talk: _talk, ...rest } = options(11);
    const store = new Store<AnySchema>({ ...rest, log: earlierLog() });
    expect(served(store, nora)).toContain("Please add a map");
    for (const who of [nora, second]) expect(served(store, who)).not.toContain(KEY);
    expect(messagesIn(store.seenBy(nora).graph as never, "owners")[0]!.asker).toBe(visitorAskerOf(first));
  });
});

describe("a conversation a visitor began in an earlier version, behind a checkpoint", () => {
  it("is served to every seat under the visitor's name of now", () => {
    const store = keptEarlier();
    const checkpoint = store.checkpoint({ seq: store.log.all().length });
    if (checkpoint) store.compact(checkpoint);
    expect(store.log.all()).toEqual([]);
    expect(served(store, nora)).toContain("Please add a map");
    for (const who of [nora, second]) expect(served(store, who)).not.toContain(KEY);
  });
});

describe("a conversation a visitor began in an earlier version, through a store served by its port", () => {
  it("is served under the visitor's name of now, and is that visitor's to see", () => {
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never, policy: app.policy! }, talk: { visitors: "limited" } } as never);
    const kept = { id: "message:ask-1", kind: "message", room: "~asks", body: "What is due?", author: earlier, authorKind: "human", at: "2026-11-02T10:00:00.000Z", asker: earlier, door: "seat" } as never;
    for (const who of [nora, first, second]) {
      const served = port.served(who, kept) as unknown as { readonly asker: string; readonly author: string };
      expect(served.asker).toBe(visitorAskerOf(first));
      expect(served.author).toBe(visitorAskerOf(first));
    }
    expect(port.seesRecord(first, kept)).toBe(true);
    expect(port.seesRecord(second, kept)).toBe(false);
  });
});

describe("a name in the earlier form", () => {
  it("is served as the name of now, and any other value as itself", () => {
    expect(servedAsker(earlier)).toBe(visitorAskerOf(first));
    expect(servedAsker(visitorAskerOf(first))).toBe(visitorAskerOf(first));
    expect(servedAsker("user:nora")).toBe("user:nora");
    expect(servedAsker(undefined)).toBeUndefined();
  });

  it("is a visitor's and nobody else's", () => {
    const store = keptEarlier();
    const named: Principal = { kind: "human", id: earlier, name: "Named", roles: ["member"] };
    expect(messagesIn(store.seenBy(named).graph as never, "owners")).toEqual([]);
    expect(mineBy(named, earlier)).toBe(false);
    store.apply({ name: "post-message", args: { room: "owners", body: "Hello" } }, { author: named });
    const said = messagesIn(store.graph as never, "owners").find((one) => one.body === "Hello")!;
    expect(said.asker).toBeUndefined();
    expect(messagesIn(store.seenBy(first).graph as never, "owners").map((one) => one.body)).toEqual(["Please add a map"]);
    // An answer to what such an account said is kept under nobody's name.
    store.apply({ name: "post-message", args: { room: "owners", body: "Hello to you", replyTo: said.id } }, { author: nora });
    expect(messagesIn(store.graph as never, "owners").find((one) => one.body === "Hello to you")!.asker).toBeUndefined();
    expect(messagesIn(store.seenBy(first).graph as never, "owners").map((one) => one.body)).toEqual(["Please add a map"]);
    const namedsAi: Principal = { kind: "agent", id: "ai", roles: [], onBehalfOf: named };
    expect(() => store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "Hi", answer: "Hello." } }, { author: namedsAi })).toThrow();
  });
});
