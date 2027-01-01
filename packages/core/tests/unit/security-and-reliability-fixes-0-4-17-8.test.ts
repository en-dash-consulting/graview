import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineApp, defineNode, logSeenBy, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import { seatLens } from "../../src/seen.js";
import { answerSeenBy } from "../../src/seat.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/history.js";
import type { Operation } from "../../src/index.js";

/*
 * Security and reliability fixes (0.4.17).
 */

const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label });
  },
});
void nodeRef;

const TALK = ["post-message", "edit-message", "remove-message", "keep-ai-turn", "share-conversation", "settle-ai-turn", "graview:resolve-thread", "graview:archive-thread"];
const policy: Policy = {
  roles: ["owner", "member"],
  grants: [
    { roles: ["owner"], mutations: "*" },
    { roles: ["member"], mutations: ["add", ...TALK] },
    { roles: "*", visitors: true, mutations: ["post-message"] },
  ],
};

const ACCOUNT = "acct-pat-7731";
const TAG = "pattag01";
const pat: Principal = { kind: "human", id: ACCOUNT, name: "Pat Member", roles: ["member"] };
const patsAi: Principal = { kind: "agent", id: "agent:graview-ai", name: "Graview AI", roles: ["member"], onBehalfOf: pat };
const olive: Principal = { kind: "human", id: "acct-olive-1", name: "Olive Owner", roles: ["owner"] };
const link: Principal = { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true };
const shared: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" };
const noPast: Principal = { kind: "human", id: "acct-nopast", name: "Nell", roles: [], seesPast: false };
const STRANGERS: readonly (readonly [string, Principal])[] = [
  ["a link visitor", link],
  ["a signed-out visitor", shared],
  ["a seat served the app as it is now", noPast],
];

function talked(key = "app-secret-one") {
  const app = defineApp({ name: "talk", schema, mutations: [add], policy, version: 1, rooms: { household: { title: "Household" } } } as never);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: [{ id: "t0", kind: "task", label: "Seeded" }], edges: [] } as never, authorsApartKey: key } as never);
  const messages = () => store.graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[];
  const said = (body: string) => messages().find((one) => one["body"] === body)!;
  store.apply({ name: "post-message", args: { room: "household", body: "Hello from Pat" } } as never, { author: pat });
  store.apply({ name: "post-message", args: { room: "household", body: "Second thread by Pat" } } as never, { author: pat });
  store.apply({ name: "graview:resolve-thread", args: { id: said("Hello from Pat")["id"] } } as never, { author: pat });
  store.apply({ name: "graview:archive-thread", args: { id: said("Second thread by Pat")["id"] } } as never, { author: pat });
  store.apply({ name: "post-message", args: { room: "household", body: "Pat's agent says hello" } } as never, { author: patsAi });
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "Pat asks the AI", answer: "The AI answers", door: "menu", interaction: "int-pat-1", batches: [`batch:${TAG}:3`], entry: JSON.stringify({ by: { id: ACCOUNT }, tag: TAG }) } } as never, { author: patsAi });
  store.apply({ name: "share-conversation", args: { id: said("Pat asks the AI")["id"], with: "everyone" } } as never, { author: pat });
  return { store, said };
}

const served = (store: Store<AnySchema>, seat: Principal) => {
  const view = store.seenBy(seat);
  return JSON.stringify({ graph: view.graph.nodesOfKind("message" as never), snapshot: view.snapshot(), log: view.log.all(), served: logSeenBy(store, seat) });
};

describe("security and reliability fixes", () => {
  for (const [name, seat] of STRANGERS) {
    it(`serves ${name} nothing of a member's account or client tag on a room's messages`, () => {
      const { store } = talked();
      const text = served(store, seat);
      expect(text).toContain("Hello from Pat");
      expect(text).toContain("Pat asks the AI");
      expect(text).not.toContain(ACCOUNT);
      expect(text).not.toContain(TAG);
    });

    it(`still names the author to ${name} where the message was posted under a name`, () => {
      const { store } = talked();
      const view = store.seenBy(seat);
      const messages = view.graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[];
      const hello = messages.find((one) => one["body"] === "Hello from Pat")!;
      expect(hello["authorName"]).toBe("Pat Member");
      expect(hello["author"]).toMatch(/^someone~[0-9a-f]{24}$/);
      expect(hello["resolvedBy"]).toBe(hello["author"]);
      const agent = messages.find((one) => one["body"] === "Pat's agent says hello")!;
      expect(agent["forName"]).toBe("Pat Member");
      expect(agent["onBehalfOf"]).toBe(hello["author"]);
      const answer = messages.find((one) => one["body"] === "The AI answers")!;
      expect(answer["batches"]).toBeUndefined();
      expect(answer["entry"]).toBeUndefined();
    });
  }

  it("names one member the same within an app, and apart in another", () => {
    const one = talked("app-secret-one");
    const two = talked("app-secret-two");
    const authorIn = (store: Store<AnySchema>) => (store.seenBy(link).graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[]).find((m) => m["body"] === "Hello from Pat")!["author"];
    const opAuthor = seatLens(one.store, link).present!.someone({ kind: "human", id: ACCOUNT } as never).id;
    expect(authorIn(one.store)).toBe(opAuthor);
    expect(authorIn(one.store)).not.toBe(authorIn(two.store));
  });

  it("serves a visitor its own reply to a member's thread without the member's account in what it changed", () => {
    const { store, said } = talked();
    const answers = [
      store.apply({ name: "post-message", args: { room: "household", body: "Zed reopens it", replyTo: said("Hello from Pat")["id"] } } as never, { author: link }),
      store.apply({ name: "post-message", args: { room: "household", body: "Zed reopens the other", replyTo: said("Second thread by Pat")["id"] } } as never, { author: link }),
    ];
    const text = JSON.stringify({ log: logSeenBy(store, link), view: store.seenBy(link).log.all(), answers: answers.map((answer) => answerSeenBy(store, link, answer as never)) });
    expect(text).toContain("Zed reopens it");
    expect(text).not.toContain(ACCOUNT);
    expect(text).not.toContain(TAG);
  });

  it("serves a change that settles a member's thread with who settled it as the record says it", () => {
    const { store } = talked();
    const view = store.seenBy(link);
    const hello = (view.graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[]).find((m) => m["body"] === "Hello from Pat")!;
    const settled = logSeenBy(store, link).flatMap((op) => op.primitives).find((one) => one.op === "patch-node" && one.id === hello["id"] && "resolvedAt" in one.after);
    expect(settled).toBeDefined();
    expect((settled as { after: Record<string, unknown> }).after["resolvedBy"]).toBe(hello["resolvedBy"]);
  });

  it("names a member apart though a record of another kind took the account's id", () => {
    const { store } = talked();
    store.apply({ name: "add", args: { id: ACCOUNT, label: "A task" } } as never, { author: olive });
    const text = JSON.stringify((store.seenBy(link).graph.nodesOfKind("message" as never) as unknown[]));
    expect(text).not.toContain(ACCOUNT);
  });

  it("serves a visitor no member's account on a message from a store kept in a port", () => {
    const { store } = talked();
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { name: "talk", schema: store.schema, mutations: [], policy, version: 1 } as never });
    port.commitOps(store.log.all() as Operation[]);
    for (const [, seat] of STRANGERS) {
      const nodes = (store.graph.nodesOfKind("message" as never) as never[]).map((one) => port.served(seat, one));
      const text = JSON.stringify({ nodes, history: historyPage(port, seat, { limit: 50 }).ops });
      expect(text).toContain("Hello from Pat");
      expect(text).not.toContain(ACCOUNT);
      expect(text).not.toContain(TAG);
    }
    expect(JSON.stringify((store.graph.nodesOfKind("message" as never) as never[]).map((one) => port.served(olive, one)))).toContain(ACCOUNT);
  });

  it("serves a visitor its own message as it posted it", () => {
    const { store, said } = talked();
    store.apply({ name: "post-message", args: { room: "household", body: "Zed was here" } } as never, { author: link });
    const mine = said("Zed was here");
    const seen = (store.seenBy(link).graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[]).find((m) => m["body"] === "Zed was here")!;
    expect(seen["author"]).toBe(mine["author"]);
    expect(seen["author"]).toBe(link.id);
  });

  it("serves the owner and the member who said it the ids as kept", () => {
    const { store } = talked();
    for (const seat of [olive, pat]) {
      const text = served(store, seat);
      expect(text).toContain(ACCOUNT);
      expect(text).toContain(`batch:${TAG}:3`);
    }
  });
});
