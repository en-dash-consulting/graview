import { readFileSync } from "node:fs";
import { createMemoryAdapter, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { keptFrom } from "@graview/core/field-sight";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { createStoreHandler, openRemote, seatHeaders } from "../../src/index.js";

/**
 * A MEMBER SEES THROUGH A LINKED PERSON THEY CANNOT SEE (Graview HQ
 * feature:f-via-sight-without-people-sight). The Secret Santa document
 * shows a participant a match `via: "givenBy"`; here the people kind itself
 * is seen by organizers alone. The server serves Ann the match she gives in,
 * and the page `openRemote` opens on what it served shows it too, whether
 * her seat's id is her person's or her account is bound to the person the
 * organizer entered. Nothing more is served than before: no other person's
 * record, name or id.
 */
const santa = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/secret-santa.gdd.json", import.meta.url), "utf8"));
const organizersOnly = { ...santa, policy: { ...santa.policy, sees: santa.policy.sees.map((sight: { kinds: string[] }) => (sight.kinds.includes("participant") ? { ...sight, roles: ["organizer"] } : sight)) } };
const compiled = compileDocument(organizersOnly);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app as GraviewApp<AnySchema>;

const organizer: Principal = { kind: "human", id: "p_org", roles: ["organizer"] };
const host: Principal = hostSeat({ id: "host" });

async function drawn() {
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
  return handler;
}

type Held = { graph: { nodesOfKind(kind: string): { id: string; note?: string }[]; allNodes(): { id: string; kind: string }[] } };

async function page(handler: Awaited<ReturnType<typeof drawn>>, seat: Principal) {
  const fetcher = ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(seat) } }))) as typeof fetch;
  const state = await (await fetcher("https://store.example/graview/state")).json();
  const remote = await openRemote({ app: app as never, url: "https://store.example", principal: seat, live: false, pollMs: 0, fetch: fetcher } as never);
  const store = (remote as unknown as { store: { seenBy(p: Principal): Held; graph: Held["graph"] } }).store;
  return { state, store, close: () => (remote as unknown as { close?(): void }).close?.() };
}

const notes = (held: Held) => held.graph.nodesOfKind("match").map((node) => node.note);

describe("a via sight when the member cannot see the people kind", () => {
  const seats: [string, (handler: Awaited<ReturnType<typeof drawn>>) => Principal][] = [
    ["a seat whose id is the person's", () => ({ kind: "human", id: "p_ann", roles: ["participant"] })],
    [
      "a seat bound to an existing person",
      (handler) => {
        const account: Principal = { kind: "human", id: "acct_ann", roles: ["participant"] };
        bindPerson(handler.store, account, "p_ann", { author: host });
        return account;
      },
    ],
  ];
  for (const [said, seatOf] of seats) {
    it(`shows ${said} the match she gives in on the page, as the server serves it`, async () => {
      const handler = await drawn();
      const ann = seatOf(handler);
      expect(notes(handler.store.seenBy(ann) as never)).toEqual(["Ann for Bo"]);
      const { state, store, close } = await page(handler, ann);
      expect(notes(store as never)).toEqual(["Ann for Bo"]);
      expect(notes(store.seenBy(ann))).toEqual(["Ann for Bo"]);
      // Nothing more than before: no other person's record, name or id, and no match but her own.
      const wire = JSON.stringify(state);
      for (const other of ["p_bo", "p_cy", "\"Bo\"", "\"Cy\"", "Bo for Cy", "Cy for Ann"]) expect(wire, other).not.toContain(other);
      expect(store.graph.allNodes().filter((node) => node.kind === "participant").map((node) => node.id)).not.toContain("p_bo");
      // The page shows what it was served to its own seat alone: another seat judged on it reads the links as before, and finds none of its own.
      expect(notes(store.seenBy({ kind: "human", id: "p_bo", roles: ["participant"] }))).toEqual([]);
      // Nor the same seat judged with other roles, as a preview of a role would be.
      expect(notes(store.seenBy({ ...ann, roles: ["participant", "guest"] }))).toEqual([]);
      close();
      await handler.close();
    });
  }

  it("keeps on the page the fields another sight keeps of a record that is not hers, and shows her own whole", async () => {
    // Every participant also sees every match without its wish; her own match she sees whole, via givenBy.
    const wishes = {
      ...organizersOnly,
      kinds: { ...organizersOnly.kinds, match: { ...organizersOnly.kinds.match, fields: { ...organizersOnly.kinds.match.fields, wish: { type: "string" } } } },
      policy: { ...organizersOnly.policy, sees: [...organizersOnly.policy.sees, { roles: ["participant"], kinds: ["match"], hide: ["wish"] }] },
    };
    const made = compileDocument(wishes);
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    const withWishes = made.app as GraviewApp<AnySchema>;
    const seed = { nodes: [{ id: "p_ann", kind: "participant", name: "Ann" }, { id: "p_bo", kind: "participant", name: "Bo" }], edges: [] };
    const handler = await createStoreHandler({ app: withWishes, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true });
    handler.store.apply({ name: "draw", args: { note: "Ann for Bo", wish: "socks", giver: "p_ann", receiver: "p_bo" } }, { author: organizer });
    handler.store.apply({ name: "draw", args: { note: "Bo for Ann", wish: "a kite", giver: "p_bo", receiver: "p_ann" } }, { author: organizer });
    const ann: Principal = { kind: "human", id: "p_ann", roles: ["participant"] };
    const fetcher = ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(ann) } }))) as typeof fetch;
    const remote = await openRemote({ app: withWishes as never, url: "https://store.example", principal: ann, live: false, pollMs: 0, fetch: fetcher } as never);
    const store = (remote as unknown as { store: Store<AnySchema> }).store;
    const matches = store.seenBy(ann).graph.nodesOfKind("match") as unknown as { id: string; note: string; wish?: string }[];
    expect(matches.map((match) => [match.note, match.wish])).toEqual([["Ann for Bo", "socks"], ["Bo for Ann", undefined]]);
    const kept = keptFrom(store, ann)!;
    expect(matches.map((match) => kept(store.graph.getNode(match.id)!)?.("wish") ?? false)).toEqual([false, true]);
    (remote as unknown as { close?(): void }).close?.();
    await handler.close();
  });
});
