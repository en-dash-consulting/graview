import { readFileSync } from "node:fs";
import { createMemoryAdapter, logSeenBy, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import type { GraviewDocument } from "@graview/core/document";
import { compileDocument } from "@graview/core/check";
import { describePlace } from "@graview/core/describe";
import { search } from "@graview/core/search";
import { createStoreHandler, openRemote, seatHeaders } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { createToolRuntime } from "../../src/index.js";

/**
 * AN EXIT INTERVIEW IS SEEN ONCE IT IS SUBMITTED (Graview HQ
 * feature:f-sight-follows-record-state). A leaver writes a dozen answers,
 * one record each, saved as they type, each linked to their interview. The
 * owner and the editors see none of it until the leaver presses Submit
 * once on the interview: editors see an interview `where` it is
 * submitted, each answer `follows` its interview, the leaver keeps an
 * `own` sight, and `owner: "bound"` holds the owner to it though the host
 * gives its owners a sight of every record. Read as the editor and as the
 * owner before and after Submit — on a list, a record's page, the routes,
 * a page opened on them, search and an agent's tools.
 */
const exitInterview = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/exit-interview.gdd.json", import.meta.url), "utf8")) as GraviewDocument;

const lee: Principal = { kind: "human", id: "p_lee", roles: ["leaver"] };
const max: Principal = { kind: "human", id: "p_max", roles: ["leaver"] };
const eddie: Principal = { kind: "human", id: "p_eddie", roles: ["editor"] };
const olive: Principal = { kind: "human", id: "p_olive", roles: ["owner"] };
const host: Principal = { kind: "system", id: "host" };
const PEOPLE = [lee, max, eddie, olive].map((seat) => ({ id: seat.id!, kind: "person", name: seat.id!.slice(2) })) as never;

async function opened() {
  const compiled = compileDocument(exitInterview);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  // The host gives its owners a sight of every record, as Graview Cloud does.
  const app = { ...compiled.app, policy: { ...compiled.app.policy!, sees: [...compiled.app.policy!.sees!, { roles: ["owner"], kinds: ["person", "interview", "answer"] }] } } as GraviewApp<AnySchema>;
  const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), trustSeatHeaders: true, seed: { nodes: PEOPLE, edges: [] } });
  const store = handler.store as Store<AnySchema>;
  const interview = (who: Principal, title: string) => store.apply({ name: "start-interview", args: { title } }, { author: who }).minted?.[0] as string;
  const lees = interview(lee, "Lee leaving");
  const maxs = interview(max, "Max leaving");
  for (const [who, on, question, text] of [
    [lee, lees, "Why are you leaving", "Commute"],
    [lee, lees, "What would you change", "Standups"],
    [max, maxs, "Why are you moving on", "Relocating"],
  ] as const) {
    const answer = store.apply({ name: "write-answer", args: { question, interview: on } }, { author: who }).minted?.[0] as string;
    // Saved as they type: an edit each time.
    store.apply({ name: "edit-answer", args: { id: answer, text } }, { author: who });
  }
  return { app, handler, store, lees, maxs };
}

/** Everything one seat is told, on every surface it is served through. */
async function told(seat: Principal, { app, handler, store }: Awaited<ReturnType<typeof opened>>): Promise<Record<string, string>> {
  const said = (place: string) => {
    const described = describePlace(store, seat, place, { app });
    return described.ok ? described.description.text : "";
  };
  const routes = await (await handler.handle(new Request("https://store.example/graview/state", { headers: seatHeaders(seat) }))).text();
  const page = await openRemote({ app: app as never, url: "https://store.example", principal: seat, live: false, fetch: ((input: RequestInfo, init?: RequestInit) => handler.handle(new Request(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...seatHeaders(seat) } }))) as typeof fetch } as never);
  const held = JSON.stringify((page as unknown as { store: Store<AnySchema> }).store.seenBy(seat).snapshot());
  (page as unknown as { close?(): void }).close?.();
  const tools = createToolRuntime(store, { author: seat });
  const agent = JSON.stringify([await tools.call("get_graph", {}), await tools.call("search_graph", { query: "leaving" }), await tools.call("search_graph", { query: "commute" })]);
  return {
    list: `${said("interviews")}\n${said("answers")}`,
    record: JSON.stringify(store.seenBy(seat).graph.allNodes()),
    search: JSON.stringify([search(store, "leaving", { principal: seat }).hits, search(store, "commute", { principal: seat }).hits]),
    routes,
    page: held,
    agent,
  };
}

const LEES = ["Lee leaving", "Commute", "Standups"];
const MAXS = ["Max leaving", "Relocating"];

describe("an exit interview is seen once it is submitted", () => {
  it("keeps every answer from the editor and the owner until the leaver submits, on every surface", async () => {
    const world = await opened();
    for (const seat of [eddie, olive]) {
      for (const [surface, text] of Object.entries(await told(seat, world))) for (const words of [...LEES, ...MAXS]) expect(text, `${seat.id} on ${surface}`).not.toContain(words);
    }
    // The leaver sees their own, and not another leaver's.
    const lees = await told(lee, world);
    expect(lees.record).toContain("Commute");
    expect(lees.record).not.toContain("Relocating");
  });

  it("shows the submitted interview and its answers, and nothing of the one not submitted", async () => {
    const world = await opened();
    world.store.apply({ name: "submit", args: { id: world.lees } }, { author: lee });
    for (const seat of [eddie, olive]) {
      for (const [surface, text] of Object.entries(await told(seat, world))) {
        if (surface === "search" || surface === "agent") expect(text, `${seat.id} on ${surface}`).toContain("Lee leaving");
        else for (const words of LEES) expect(text, `${seat.id} on ${surface}`).toContain(words);
        for (const words of MAXS) expect(text, `${seat.id} on ${surface}`).not.toContain(words);
      }
    }
  });

  it("keeps an answer taken back, and one whose interview is gone, as it kept them before", async () => {
    const world = await opened();
    const written = world.store.apply({ name: "write-answer", args: { question: "Anything else", interview: world.lees } }, { author: lee });
    const typed = world.store.apply({ name: "edit-answer", args: { id: written.minted?.[0] as string, text: "Thanks for everything" } }, { author: lee });
    world.store.undo([typed.batch, written.batch], { author: lee });
    for (const seat of [eddie, olive]) expect(JSON.stringify(logSeenBy(world.store, seat))).not.toContain("Anything else");
    world.store.apply({ name: "remove-interview", args: { id: world.maxs } }, { author: host });
    for (const seat of [eddie, olive]) expect(JSON.stringify([world.store.seenBy(seat).graph.allNodes(), logSeenBy(world.store, seat)])).not.toContain("Relocating");
  });

  it("ends where two kinds follow each other, rather than asking forever", async () => {
    const both = { ...exitInterview, kinds: { ...exitInterview.kinds, interview: { ...exitInterview.kinds["interview"]!, edges: { ...exitInterview.kinds["interview"]!.edges, firstAnswer: { to: ["answer"], cardinality: "one" } } } } } as GraviewDocument;
    const sees = [...both.policy!.sees!.slice(0, 2), { roles: ["editor"], kinds: ["interview"], follows: "firstAnswer" }, both.policy!.sees![3]!];
    const compiled = compileDocument({ ...both, policy: { ...both.policy!, sees } } as GraviewDocument);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const handler = await createStoreHandler({ app: compiled.app as GraviewApp<AnySchema>, adapter: createMemoryAdapter(), trustSeatHeaders: true, seed: { nodes: PEOPLE, edges: [] } });
    const store = handler.store as Store<AnySchema>;
    const on = store.apply({ name: "start-interview", args: { title: "Lee leaving" } }, { author: lee }).minted?.[0] as string;
    const answer = store.apply({ name: "write-answer", args: { question: "Why", interview: on } }, { author: lee }).minted?.[0] as string;
    store.apply({ name: "connect-interview-first-answer", args: { id: on, to: answer } } as never, { author: host });
    expect(JSON.stringify(store.seenBy(eddie).graph.allNodes())).not.toContain("Lee leaving");
  });

  it("keeps an answer to an interview set aside, as it kept it before", async () => {
    const world = await opened();
    world.store.apply({ name: "archive-interview", args: { id: world.maxs } }, { author: host });
    for (const seat of [eddie, olive]) expect(JSON.stringify(world.store.seenBy(seat).graph.allNodes())).not.toContain("Relocating");
  });
});
