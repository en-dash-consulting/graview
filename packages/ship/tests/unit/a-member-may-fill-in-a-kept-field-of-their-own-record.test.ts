import { readFileSync } from "node:fs";
import { createMemoryAdapter, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { compileDocument } from "@graview/core/check";
import { keptArguments } from "@graview/core/forms";
import { pastOf } from "@graview/core/past";
import { describe, expect, it } from "vitest";
import { createStoreHandler, liveProtocol, openRemote, seatHeaders, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/**
 * A MEMBER MAY FILL IN A KEPT FIELD OF THEIR OWN RECORD THAT IS STILL EMPTY
 * (Graview HQ feature:f-served-own-record-marker). The Secret Santa
 * document, its people kind seen by organizers alone: a participant sees
 * every match's note, and the whole of the match she gives in (`via`),
 * wrapping and all. On the page `openRemote` opens, her own match with no
 * wrapping yet looked like anybody else's whose wrapping was kept from her,
 * so the page refused her write the host would take. The host now says,
 * to her alone, which of the records it serves her are hers.
 */
type Document = Record<string, any>;
const santa: Document = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/secret-santa.gdd.json", import.meta.url), "utf8"));

const wrapped: Document = {
  ...santa,
  kinds: { ...santa.kinds, match: { ...santa.kinds.match, fields: { ...santa.kinds.match.fields, wrapping: { type: "string" } } } },
  policy: {
    ...santa.policy,
    grants: [...santa.policy.grants, { roles: ["participant"], mutations: ["edit-match"], kinds: ["match"] }],
    sees: [
      ...santa.policy.sees.map((sight: { kinds: string[] }) => (sight.kinds.includes("participant") ? { ...sight, roles: ["organizer"] } : sight)),
      { roles: ["participant"], kinds: ["match"], fields: ["note"] },
    ],
  },
};

const compile = (document: Document): GraviewApp<AnySchema> => {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
};

const organizer: Principal = { kind: "human", id: "p_org", roles: ["organizer"] };
const host: Principal = hostSeat({ id: "host" });
const annSeat: Principal = { kind: "human", id: "p_ann", roles: ["participant"] };
const boSeat: Principal = { kind: "human", id: "p_bo", roles: ["participant"] };

type Handler = Awaited<ReturnType<typeof createStoreHandler>>;
type Match = { id: string; note: string; wrapping?: string };

async function drawn(app: GraviewApp<AnySchema>): Promise<Handler> {
  const seed = {
    nodes: [
      { id: "p_ann", kind: "participant", name: "Ann" },
      { id: "p_bo", kind: "participant", name: "Bo" },
      { id: "p_cy", kind: "participant", name: "Cy" },
    ],
    edges: [],
  };
  const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true });
  for (const [giver, receiver, note] of [["p_ann", "p_bo", "Ann for Bo"], ["p_bo", "p_cy", "Bo for Cy"], ["p_cy", "p_ann", "Cy for Ann"]] as const) {
    handler.store.apply({ name: "draw", args: { note, giver, receiver } }, { author: organizer });
  }
  // Bo has chosen his wrapping; Ann has not chosen hers.
  handler.store.apply({ name: "edit-match", args: { id: matchOf(handler.store, "Bo for Cy").id, wrapping: "Gold foil" } }, { author: organizer });
  return handler;
}

const matchOf = (store: Pick<Store<AnySchema>, "graph">, note: string): Match =>
  (store.graph.nodesOfKind("match" as never) as unknown as Match[]).find((match) => match.note === note)!;

async function page(app: GraviewApp<AnySchema>, handler: Handler, seat: Principal) {
  const fetcher = ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(seat) } }))) as typeof fetch;
  const state = (await (await fetcher("https://store.example/graview/state")).json()) as Record<string, unknown>;
  const remote = await openRemote({ app: app as never, url: "https://store.example", principal: seat, live: false, pollMs: 0, fetch: fetcher } as never);
  const store = (remote as unknown as { store: Store<AnySchema> }).store;
  return { state, store, pull: () => (remote as unknown as { pull(): Promise<unknown> }).pull(), close: () => (remote as unknown as { close?(): void }).close?.() };
}

// The act as the page's store holds it: what its form for the act asks of.
const editMatch = (store: object) => (store as unknown as { mutations: Map<string, never> }).mutations.get("edit-match")!;
const wrapIn = (id: string, wrapping: string) => [{ name: "edit-match", args: { id, wrapping } }];

const seats: [string, (handler: Handler) => Principal][] = [
  ["a seat whose id is the person's", () => annSeat],
  [
    "a seat bound to an existing person",
    (handler) => {
      const account: Principal = { kind: "human", id: "acct_ann", roles: ["participant"] };
      bindPerson(handler.store, account, "p_ann", { author: host });
      return account;
    },
  ],
];

describe("a kept field of a member's own record, still empty, when the member cannot see the people kind", () => {
  const app = compile(wrapped);

  for (const [said, seatOf] of seats) {
    it(`may be filled in by ${said} on the page, and her form offers it`, async () => {
      const handler = await drawn(app);
      const ann = seatOf(handler);
      const { store, close } = await page(app, handler, ann);
      const mine = matchOf(store, "Ann for Bo");
      expect(mine.wrapping).toBeUndefined();
      // The host takes it.
      expect(JSON.stringify(handler.store.previewAll(wrapIn(mine.id, "Red paper"), { author: ann }).ops)).toContain("Red paper");
      // And the page offers it, and rehearses it as the host would apply it.
      expect([...keptArguments(store, ann, editMatch(store), mine.id)]).not.toContain("wrapping");
      expect(JSON.stringify(store.previewAll(wrapIn(mine.id, "Red paper"), { author: ann }).ops)).toContain("Red paper");
      close();
      await handler.close();
    });

    it(`is still kept from ${said} on another person's record, and not offered`, async () => {
      const handler = await drawn(app);
      const ann = seatOf(handler);
      const { store, close } = await page(app, handler, ann);
      for (const note of ["Bo for Cy", "Cy for Ann"]) {
        const theirs = matchOf(store, note);
        expect(theirs.wrapping).toBeUndefined();
        expect(() => handler.store.previewAll(wrapIn(theirs.id, "Red paper"), { author: ann })).toThrow();
        expect([...keptArguments(store, ann, editMatch(store), theirs.id)]).toContain("wrapping");
        expect(() => store.previewAll(wrapIn(theirs.id, "Red paper"), { author: ann })).toThrow();
      }
      close();
      await handler.close();
    });
  }

  it("is said to each seat of its own records alone, and to a seat that sees the people kind not at all", async () => {
    const handler = await drawn(app);
    const ann = await page(app, handler, annSeat);
    const bo = await page(app, handler, boSeat);
    const org = await page(app, handler, organizer);
    expect(ann.state["own"]).toEqual([matchOf(handler.store, "Ann for Bo").id]);
    expect(bo.state["own"]).toEqual([matchOf(handler.store, "Bo for Cy").id]);
    // Nothing is said of any record that is not the seat's: not as false, not at all.
    for (const note of ["Bo for Cy", "Cy for Ann"]) expect(JSON.stringify(ann.state["own"])).not.toContain(matchOf(handler.store, note).id);
    // A seat that sees its own person reads its links itself: it is told nothing.
    expect("own" in org.state).toBe(false);
    for (const one of [ann, bo, org]) one.close();
    await handler.close();
  });

  it("holds in the app as it stood, and for a record that became hers since the page opened", async () => {
    const handler = await drawn(app);
    const { store, pull, close } = await page(app, handler, annSeat);
    const mine = matchOf(store, "Ann for Bo");
    const past = pastOf(store, store.log.length);
    expect([...keptArguments(past, annSeat, editMatch(store), mine.id)]).not.toContain("wrapping");
    expect([...keptArguments(past, annSeat, editMatch(store), matchOf(store, "Bo for Cy").id)]).toContain("wrapping");
    // A second match drawn for her after the page opened is hers on the page once it arrives.
    handler.store.apply({ name: "draw", args: { note: "Ann for Cy", giver: "p_ann", receiver: "p_cy" } }, { author: organizer });
    await pull();
    const second = matchOf(store, "Ann for Cy");
    expect(second).toBeDefined();
    expect([...keptArguments(store, annSeat, editMatch(store), second.id)]).not.toContain("wrapping");
    expect(JSON.stringify(store.previewAll(wrapIn(second.id, "Blue paper"), { author: annSeat }).ops)).toContain("Blue paper");
    close();
    await handler.close();
  });

  it("is said with every push down the socket, of the seat's own records alone", async () => {
    const handler = await drawn(app);
    const live = liveProtocol({ store: handler.store });
    const heard = new Map<string, LiveServerMessage[]>();
    const peerOf = async (seat: Principal) => {
      heard.set(seat.id!, []);
      const peer: LivePeer = { ...live.open(seat, "web"), send: (text) => heard.get(seat.id!)!.push(JSON.parse(text) as LiveServerMessage) };
      await live.receive(peer, JSON.stringify({ t: "hello", seq: "s0" }));
      return peer;
    };
    const peers = [await peerOf(annSeat), await peerOf(boSeat), await peerOf(organizer)];
    const landed = handler.store.apply({ name: "draw", args: { note: "Ann for Cy", giver: "p_ann", receiver: "p_cy" } }, { author: organizer });
    live.publish(landed.ops, peers);
    const pushed = (seat: Principal) => heard.get(seat.id!)!.filter((message) => message.t === "ops").at(-1) as Extract<LiveServerMessage, { t: "ops" }>;
    expect(new Set(pushed(annSeat).own)).toEqual(new Set([matchOf(handler.store, "Ann for Bo").id, matchOf(handler.store, "Ann for Cy").id]));
    expect(pushed(boSeat).own).toEqual([matchOf(handler.store, "Bo for Cy").id]);
    expect("own" in pushed(organizer)).toBe(false);
    await handler.close();
  });
});

describe("a record a member is linked to by a sight that shows less of it", () => {
  // She sees the whole of the match she gives in, and of the one she receives in only its note and its card.
  const app = compile({
    ...wrapped,
    kinds: { ...wrapped.kinds, match: { ...wrapped.kinds.match, fields: { ...wrapped.kinds.match.fields, card: { type: "string" } } } },
    policy: { ...wrapped.policy, sees: [...wrapped.policy.sees, { roles: ["participant"], kinds: ["match"], via: "givesTo", fields: ["note", "card"] }] },
  });

  it("offers her what that sight shows, and still keeps what only the other would", async () => {
    const handler = await drawn(app);
    const { state, store, close } = await page(app, handler, annSeat);
    const receiving = matchOf(store, "Cy for Ann");
    // The host takes her card on it and refuses her wrapping.
    expect(JSON.stringify(handler.store.previewAll([{ name: "edit-match", args: { id: receiving.id, card: "Merry" } }], { author: annSeat }).ops)).toContain("Merry");
    expect(() => handler.store.previewAll(wrapIn(receiving.id, "Red paper"), { author: annSeat })).toThrow();
    // The page refuses the wrapping as the host does, and is not told the match is hers to judge as her own.
    expect(state["own"]).toEqual([matchOf(handler.store, "Ann for Bo").id]);
    expect([...keptArguments(store, annSeat, editMatch(store), receiving.id)]).toContain("wrapping");
    expect(() => store.previewAll(wrapIn(receiving.id, "Red paper"), { author: annSeat })).toThrow();
    // Her own, where both would show it, she may still fill in.
    expect([...keptArguments(store, annSeat, editMatch(store), matchOf(store, "Ann for Bo").id)]).not.toContain("wrapping");
    close();
    await handler.close();
  });
});

describe("a reader of an app that publishes", () => {
  const app = compile({ ...wrapped, publishing: { mode: "on-publish", working: ["organizer"], publishers: ["organizer"] } });

  it("is told none of her records are her own, so nothing she is told moves with what was done since the publish", async () => {
    const handler = await drawn(app);
    handler.store.apply({ name: "publish", args: {} }, { author: organizer });
    expect((await page(app, handler, annSeat)).state["own"]).toEqual([]);
    // A match drawn for her since the last publish says nothing of itself, nor of whose it is.
    handler.store.apply({ name: "draw", args: { note: "Ann again", giver: "p_ann", receiver: "p_cy" } }, { author: organizer });
    const { state, close } = await page(app, handler, annSeat);
    expect(JSON.stringify(state)).not.toContain("Ann again");
    expect(state["own"]).toEqual([]);
    close();
    await handler.close();
  });
});

