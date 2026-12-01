import { afterAll, describe, expect, it, vi } from "vitest";
import type { AnySchema } from "../../src/index.js";

/*
 * A PAGE READS WHAT A MESSAGE IS ONLY ONCE SOMEBODY SAYS ONE (Graview HQ
 * feature:f-talk-to-the-app). The intent guess and the mention and link
 * reader are fetched as a page posts (`readTalk`), never with it; the post
 * act is synchronous, so a message said before they arrive is kept without
 * a guess, and the records it names are still read when somebody asks.
 */

const had = Object.getOwnPropertyDescriptor(globalThis, "document");
afterAll(() => {
  if (had) Object.defineProperty(globalThis, "document", had);
  else delete (globalThis as { document?: unknown }).document;
  vi.resetModules();
});

/** The core as a page loads it: a document present, so nothing is fetched until a message is said. */
async function asAPage() {
  (globalThis as { document?: unknown }).document = {};
  vi.resetModules();
  const core = await import("../../src/index.js");
  const rooms = await import("../../src/rooms.js");
  const creature = core.defineNode("creature", { fields: core.z.object({ name: core.z.string().min(1) }), plural: "Creatures", label: (node: { name: string }) => node.name });
  const app = core.defineApp({ name: "dinos", schema: core.createSchema([creature]), rooms: { lobby: { title: "Lobby" } } });
  const store = new core.Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: [{ id: "rex", kind: "creature", name: "T. rex" }], edges: [] } as never });
  const sam = { kind: "human", id: "user:sam", name: "Sam", roles: [] } as never;
  const post = (body: string) => {
    store.apply({ name: "post-message", args: { room: "lobby", body } }, { author: sam });
    return rooms.messagesIn(store.graph as never, "lobby").at(-1)!;
  };
  return { core, rooms, store, post };
}

describe("a page reads what a message is only once somebody says one", () => {
  it("fetches neither reader with the page, keeps a message said before they arrive without a guess, and still reads what it names when asked", async () => {
    const { rooms, store, post } = await asAPage();
    expect(rooms.talkReading()).toBeUndefined();
    const early = post("How big was @T. rex?");
    expect(early.intent).toBeUndefined();
    expect(early.touches).toBeUndefined();
    expect(rooms.touchpointsOf(early, store as never).mentioned).toEqual(["rex"]);
  });

  it("reads both once the page has fetched them, as it does before it posts", async () => {
    const { rooms, post } = await asAPage();
    await rooms.readTalk();
    const said = post("How big was this one? /creature/rex");
    expect(said.intent).toBe("answer");
    expect(said.touches).toEqual(["rex"]);
  });
});
