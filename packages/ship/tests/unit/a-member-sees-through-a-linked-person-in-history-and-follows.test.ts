import { readFileSync } from "node:fs";
import { createMemoryAdapter, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { compileDocument } from "@graview/core/check";
import { historyInWords, ticksOf } from "@graview/core/history";
import { pastAt, pastOf } from "@graview/core/past";
import "@graview/core/publishing";
import { describe, expect, it } from "vitest";
import { createStoreHandler, openRemote, seatHeaders } from "../../src/index.js";

/**
 * A MEMBER SEES THROUGH A LINKED PERSON THEY CANNOT SEE, IN HISTORY AND
 * THROUGH `mine` AND `follows` (Graview HQ
 * feature:f-via-sight-in-history-and-follows). The Secret Santa document,
 * its people kind seen by organizers alone: a participant is served the
 * match she gives in, and the page `openRemote` opens on what was served
 * shows it in the app as it stood (`pastOf`, `pastAt`), in its history, as
 * a reader of an app that publishes, by a sight that names her through a
 * relation (`mine`), and by one that follows a record she sees that way
 * (`follows`). Nothing more is served than before.
 */
type Document = Record<string, any>;
const santa: Document = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/secret-santa.gdd.json", import.meta.url), "utf8"));
const organizersOnly: Document = { ...santa, policy: { ...santa.policy, sees: santa.policy.sees.map((sight: { kinds: string[] }) => (sight.kinds.includes("participant") ? { ...sight, roles: ["organizer"] } : sight)) } };

const compile = (document: Document): GraviewApp<AnySchema> => {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
};

const organizer: Principal = { kind: "human", id: "p_org", roles: ["organizer"] };
const host: Principal = hostSeat({ id: "host" });
const annSeat: Principal = { kind: "human", id: "p_ann", roles: ["participant"] };
const OTHERS = ["p_bo", "p_cy", "\"Bo\"", "\"Cy\"", "Bo for Cy", "Cy for Ann"];

async function drawn(app: GraviewApp<AnySchema>, more: (handler: Awaited<ReturnType<typeof createStoreHandler>>) => void = () => {}) {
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
  more(handler);
  return handler;
}

async function page(app: GraviewApp<AnySchema>, handler: Awaited<ReturnType<typeof drawn>>, seat: Principal) {
  const fetcher = ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(seat) } }))) as typeof fetch;
  const state = await (await fetcher("https://store.example/graview/state")).json();
  const remote = await openRemote({ app: app as never, url: "https://store.example", principal: seat, live: false, pollMs: 0, fetch: fetcher } as never);
  const store = (remote as unknown as { store: Store<AnySchema> }).store;
  return { wire: JSON.stringify(state), store, close: () => (remote as unknown as { close?(): void }).close?.() };
}

const notes = (store: Pick<Store<AnySchema>, "graph">, kind = "match") => (store.graph.nodesOfKind(kind as never) as unknown as { note?: string }[]).map((node) => node.note);
const servesNoOther = (wire: string) => {
  for (const other of OTHERS) expect(wire, other).not.toContain(other);
};

const seats: [string, (handler: Awaited<ReturnType<typeof drawn>>) => Principal][] = [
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

describe("a via sight on the page's past and history, when the member cannot see the people kind", () => {
  const app = compile(organizersOnly);
  for (const [said, seatOf] of seats) {
    it(`shows ${said} her match in the app as it stood, as the host does`, async () => {
      const handler = await drawn(app);
      const ann = seatOf(handler);
      const { wire, store, close } = await page(app, handler, ann);
      servesNoOther(wire);
      const seq = store.log.length;
      // The host's own past, as the seat sees it, is what the page's must agree with.
      expect(notes(pastOf(handler.store, handler.store.log.length).seenBy(ann))).toEqual(["Ann for Bo"]);
      expect(notes(pastOf(store, seq).seenBy(ann))).toEqual(["Ann for Bo"]);
      expect(notes(pastOf(store.seenBy(ann), seq))).toEqual(["Ann for Bo"]);
      expect(notes(pastAt(store.seenBy(ann), seq))).toEqual(["Ann for Bo"]);
      // Another seat judged on the page's past reads the links as before.
      expect(notes(pastOf(store, seq).seenBy({ kind: "human", id: "p_bo", roles: ["participant"] }))).toEqual([]);
      close();
      await handler.close();
    });

    it(`tells ${said} her match's making in the page's history, as the host does`, async () => {
      // A draw links the people the member may not see, and is withheld from her on the host too; a later change to her match alone is not.
      const handler = await drawn(app, (held) => {
        const mine = (held.store.graph.nodesOfKind("match" as never) as unknown as { id: string; note: string }[]).find((match) => match.note === "Ann for Bo")!;
        held.store.apply({ name: "edit-match", args: { id: mine.id, note: "Ann for Bo, wrapped" } }, { author: organizer });
      });
      const ann = seatOf(handler);
      const { wire, store, close } = await page(app, handler, ann);
      servesNoOther(wire);
      const hostSays = historyInWords(handler.store.seenBy(ann)).map((change) => change.said);
      expect(hostSays.join("\n")).toContain("Ann for Bo, wrapped");
      expect(historyInWords(store.seenBy(ann)).map((change) => change.said)).toEqual(hostSays);
      expect(ticksOf(store.seenBy(ann)).map((tick) => [tick.said, tick.withheld])).toEqual(ticksOf(handler.store.seenBy(ann)).map((tick) => [tick.said, tick.withheld]));
      close();
      await handler.close();
    });
  }

  it("shows a reader of an app that publishes her match as it stood published, and nothing drawn since", async () => {
    const publishing = compile({ ...organizersOnly, publishing: { mode: "on-publish", working: ["organizer"], publishers: ["organizer"] } });
    const handler = await drawn(publishing, (held) => {
      held.store.apply({ name: "publish", args: {} }, { author: organizer });
      held.store.apply({ name: "draw", args: { note: "Ann again", giver: "p_ann", receiver: "p_cy" } }, { author: organizer });
    });
    expect(notes(handler.store.seenBy(annSeat))).toEqual(["Ann for Bo"]);
    const { wire, store, close } = await page(publishing, handler, annSeat);
    servesNoOther(wire);
    expect(wire).not.toContain("Ann again");
    expect(notes(store.seenBy(annSeat))).toEqual(["Ann for Bo"]);
    close();
    await handler.close();
  });
});

describe("a mine or follows sight on the page, when the member cannot see the people kind", () => {
  // Her match by the relation that names her (`mine`, or `via` as before), and each hint on a match she sees (`follows`).
  const withHints = (matchSight: Record<string, unknown>): Document => ({
    ...organizersOnly,
    kinds: {
      ...organizersOnly.kinds,
      hint: { noun: "hint", plural: "hints", label: "{note}", fields: { note: { type: "string", required: true } }, edges: { about: { to: ["match"], cardinality: "one" } } },
    },
    acts: { ...organizersOnly.acts, hint: { title: "Hint", creates: "hint", effects: [{ connect: "about", from: "$new", to: "$match" }] } },
    policy: {
      ...organizersOnly.policy,
      sees: [
        ...organizersOnly.policy.sees.filter((sight: { via?: string }) => sight.via === undefined),
        { roles: ["participant"], kinds: ["match"], ...matchSight },
        { roles: ["organizer"], kinds: ["hint"] },
        { roles: ["participant"], kinds: ["hint"], follows: "about" },
      ],
    },
  });
  const hinted = (handler: Awaited<ReturnType<typeof createStoreHandler>>) => {
    for (const match of handler.store.graph.nodesOfKind("match" as never) as unknown as { id: string; note: string }[]) {
      handler.store.apply({ name: "hint", args: { note: `Hint on ${match.note}`, match: match.id } }, { author: organizer });
    }
  };

  for (const [sightSaid, matchSight] of [["a mine sight names her in", { mine: "givenBy" }], ["a via sight shows her", { via: "givenBy" }]] as const) {
    const app = compile(withHints(matchSight));
    for (const [said, seatOf] of seats) {
      it(`shows ${said} the match ${sightSaid}, and what follows it`, async () => {
        const handler = await drawn(app, hinted);
        const ann = seatOf(handler);
        expect(notes(handler.store.seenBy(ann))).toEqual(["Ann for Bo"]);
        expect(notes(handler.store.seenBy(ann), "hint")).toEqual(["Hint on Ann for Bo"]);
        const { wire, store, close } = await page(app, handler, ann);
        servesNoOther(wire);
        expect(wire).not.toContain("Hint on Bo");
        expect(notes(store.seenBy(ann))).toEqual(["Ann for Bo"]);
        expect(notes(store.seenBy(ann), "hint")).toEqual(["Hint on Ann for Bo"]);
        // In the app as it stood too.
        expect(notes(pastOf(store.seenBy(ann), store.log.length), "hint")).toEqual(["Hint on Ann for Bo"]);
        // Another seat judged on the page reads the links as before, and finds none of its own.
        const bo: Principal = { kind: "human", id: "p_bo", roles: ["participant"] };
        expect(notes(store.seenBy(bo))).toEqual([]);
        expect(notes(store.seenBy(bo), "hint")).toEqual([]);
        close();
        await handler.close();
      });
    }
  }
});

describe("a write on the page to a field another sight keeps, when the member cannot see the people kind", () => {
  // Every participant sees every match without its wish, and her own whole (via givenBy); she may write a match's wish.
  const wishes: Document = {
    ...organizersOnly,
    kinds: { ...organizersOnly.kinds, match: { ...organizersOnly.kinds.match, fields: { ...organizersOnly.kinds.match.fields, wish: { type: "string" } } } },
    policy: {
      ...organizersOnly.policy,
      grants: [...organizersOnly.policy.grants, { roles: ["participant"], mutations: ["edit-match"], kinds: ["match"] }],
      sees: [...organizersOnly.policy.sees, { roles: ["participant"], kinds: ["match"], hide: ["wish"] }],
    },
  };
  const app = compile(wishes);

  it("is not refused on the page where the host takes it, and the host still refuses one to a record not hers", async () => {
    const seed = { nodes: [{ id: "p_ann", kind: "participant", name: "Ann" }, { id: "p_bo", kind: "participant", name: "Bo" }], edges: [] };
    const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true });
    // Her own match with no wish yet, and Bo's with one.
    handler.store.apply({ name: "draw", args: { note: "Ann for Bo", giver: "p_ann", receiver: "p_bo" } }, { author: organizer });
    handler.store.apply({ name: "draw", args: { note: "Bo for Ann", wish: "a kite", giver: "p_bo", receiver: "p_ann" } }, { author: organizer });
    const byNote = (note: string) => (handler.store.graph.nodesOfKind("match" as never) as unknown as { id: string; note: string; wish?: string }[]).find((match) => match.note === note)!;
    const fetcher = ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(annSeat) } }))) as typeof fetch;
    const remote = (await openRemote({ app: app as never, url: "https://store.example", principal: annSeat, live: false, pollMs: 0, fetch: fetcher } as never)) as unknown as { store: Store<AnySchema>; settled(): Promise<void>; close?(): void };
    // The host takes a wish on her own match.
    expect(() => remote.store.apply({ name: "edit-match", args: { id: byNote("Ann for Bo").id, wish: "socks" } }, { author: annSeat })).not.toThrow();
    await remote.settled();
    expect(byNote("Ann for Bo").wish).toBe("socks");
    // And refuses one on Bo's, which she is never served: whatever the page says, it holds what it held.
    try {
      remote.store.apply({ name: "edit-match", args: { id: byNote("Bo for Ann").id, wish: "a bike" } }, { author: annSeat });
    } catch {
      // Refused on the page: as well.
    }
    await remote.settled();
    expect(byNote("Bo for Ann").wish).toBe("a kite");
    expect(JSON.stringify(remote.store.seenBy(annSeat).graph.snapshot())).not.toContain("a kite");
    remote.close?.();
    await handler.close();
  });
});
