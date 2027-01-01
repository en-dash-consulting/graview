import { type AnySchema, bindSchema, createSchema, defineApp, defineNode, seatLens, sha256Hex, Store, type Policy, type Presence, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, whoFor, type LiveServerMessage } from "../../src/runtime.js";

const person = defineNode("person", { people: true, label: (n: any) => n.label, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([person, task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label });
  },
});
const policy: Policy = { roles: ["member"], grants: [{ roles: ["member"], mutations: "*" }] };
const app = defineApp({ name: "room", schema, mutations: [add], policy, version: 1 });
const snapshot = { nodes: [{ id: "acct-ann-7f3", kind: "person", label: "Annabel Quist" }, { id: "person:pat", kind: "person", label: "Patricia M." }], edges: [] };

const ann: Principal = { kind: "human", id: "acct-ann-7f3", name: "Annabel Quist", roles: ["member"] };
const bo: Principal = { kind: "human", id: "acct-bo", name: "Bo", roles: ["member"], seesPast: true };
const link: Principal = { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true };
const shared: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" };
const SEATS: Record<string, Principal> = { ann, bo, link, shared };

const storeOf = (secret = "the app's own secret") => new Store({ schema, mutations: [add], policy, snapshot: snapshot as never, authorsApartKey: secret } as never);
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, ...(init.body ? { "content-type": "application/json" } : {}) } });
const tick = () => new Promise((settle) => setTimeout(settle, 1));
const settle = async () => {
  for (let tries = 0; tries < 50; tries++) await tick();
};
const tells = (value: unknown) => {
  const text = JSON.stringify(value);
  return text.includes("acct-ann") || text.includes("Annabel") || text.includes("Quist");
};

async function handlerOf(store = storeOf()) {
  return createStoreHandler({ app, store, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
}

async function socket(handler: Awaited<ReturnType<typeof handlerOf>>, who: string, stop = "/") {
  const heard: LiveServerMessage[] = [];
  const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) });
  if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
  connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
  connection.receive(JSON.stringify({ t: "here", presence: { participant: `human:${who}:tab`, hue: 1, stop, at: "", email: "ann@example.com" } }));
  await settle();
  const frames = () => heard.filter((message) => message.t === "presence") as Extract<LiveServerMessage, { t: "presence" }>[];
  return { heard, connection, frames, lastWho: () => frames().at(-1)?.who ?? [] };
}

describe("security and reliability fixes, part one", () => {
  it("holds in case 1", async () => {
    const handler = await handlerOf();
    const visitor = await socket(handler, "link");
    const member = await socket(handler, "ann", "/tasks");
    const first = visitor.lastWho().find((one) => one.stop === "/tasks");
    expect(first).toBeDefined();
    member.connection.receive(JSON.stringify({ t: "here", presence: { participant: "human:ann:tab", hue: 1, stop: "/tasks/t1", at: "" } }));
    await settle();
    const second = visitor.lastWho().find((one) => one.stop === "/tasks/t1");
    expect(second).toBeDefined();
    expect(second!.participant).toBe(first!.participant);
    expect(second!.name).toBe("Someone");
    expect(second!.kind).toBe("human");
    expect(Object.keys(second!).sort()).not.toContain("email");
    expect(visitor.frames().length).toBeGreaterThanOrEqual(2);
    expect(tells(visitor.frames())).toBe(false);
    await handler.close();
  });

  it("holds in case 2", async () => {
    const handler = await handlerOf();
    const visitor = await socket(handler, "shared");
    await socket(handler, "ann", "/tasks");
    expect(visitor.lastWho().some((one) => one.stop === "/tasks")).toBe(true);
    expect(tells(visitor.frames())).toBe(false);
    for (const who of ["shared", "link"]) {
      const listed = await (await handler.handle(at("/graview/who", who))).json();
      expect(listed.who.some((one: Presence) => one.stop === "/tasks" && one.name === "Someone")).toBe(true);
      expect(tells(listed)).toBe(false);
      const here = await (await handler.handle(at("/graview/here", who, { method: "POST", body: JSON.stringify({ presence: { participant: `human:${who}:poll`, hue: 2, stop: "/" } }) }))).json();
      expect(here.who.some((one: Presence) => one.stop === "/tasks")).toBe(true);
      expect(tells(here)).toBe(false);
    }
    await handler.close();
  });

  it("holds in case 3", async () => {
    const handler = await handlerOf();
    await socket(handler, "ann", "/tasks");
    await socket(handler, "link", "/mine");
    const own = (await (await handler.handle(at("/graview/who", "link"))).json()).who.find((one: Presence) => one.stop === "/mine");
    expect(own).toMatchObject({ name: "Zed" });
    expect(own.participant).toMatch(/^human:acct-zed:/);
    const member = await socket(handler, "bo");
    expect(member.lastWho().find((one) => one.stop === "/tasks")).toMatchObject({ participant: expect.stringMatching(/^human:acct-ann-7f3:/), name: "Annabel Quist" });
    await handler.close();
  });

  it("holds in case 4", async () => {
    const store = storeOf();
    const handler = await handlerOf(store);
    const visitor = await socket(handler, "link");
    await socket(handler, "ann", "/tasks");
    const figure = visitor.lastWho().find((one) => one.stop === "/tasks")!;
    expect(figure.participant.split(":")[1]).toBe(seatLens(store, link).present!.someone({ kind: "human", id: ann.id! }).id);
    await handler.close();
  });
});

describe("security and reliability fixes, part two", () => {
  const presence: Presence = { participant: "human:acct-ann-7f3:tab", kind: "human", name: "Annabel Quist", hue: 3, stop: "/", at: new Date().toISOString() };
  const figureIn = (store: Store<AnySchema>) => whoFor(store, link, [presence])[0]!;

  it("holds in case 5", () => {
    const one = figureIn(storeOf("secret one"));
    const two = figureIn(storeOf("secret two"));
    expect(one.participant).not.toBe(two.participant);
    expect(figureIn(storeOf("secret one")).participant).toBe(one.participant);
  });

  it("holds in case 6", () => {
    const figure = figureIn(storeOf());
    const [, id, session] = figure.participant.split(":");
    for (let from = 0; from + 4 <= ann.id!.length; from++) expect(figure.participant).not.toContain(ann.id!.slice(from, from + 4));
    for (const digest of [sha256Hex(ann.id!), sha256Hex(presence.participant), sha256Hex(`human\u0000${ann.id}\u0000`)]) {
      expect(digest).not.toContain(id!.replace(/^someone~/, ""));
      expect(digest).not.toContain(session!);
    }
    expect(figure).not.toHaveProperty("onBehalfOf");
    expect(tells(figure)).toBe(false);
  });

  const now = () => new Date().toISOString();
  const of = (participant: string, name: string, more: Partial<Presence> = {}): Presence => ({ participant, kind: participant.split(":")[0] as Presence["kind"], name, hue: 3, stop: "/", at: now(), ...more });
  const leaks = (told: readonly Presence[], ...words: string[]) => words.some((word) => JSON.stringify(told).includes(word));

  it("holds in case 7", () => {
    const seat: Principal = { kind: "agent", id: "claude", roles: [], onBehalfOf: { kind: "human", id: "acct-zed", roles: [], linkVisitor: true } } as Principal;
    const told = whoFor(storeOf(), seat, [of("agent:claude:visit", "Claude (Ada Lovelace)", { onBehalfOf: "acct-ada-secret", onBehalfOfName: "Ada Lovelace" }), of("agent:claude:mine", "Claude", { onBehalfOf: "acct-zed" })]);
    expect(told).toHaveLength(2);
    expect(leaks(told, "acct-ada", "Ada", "Lovelace")).toBe(false);
    expect(told.find((one) => one.onBehalfOf === "acct-zed")).toBeDefined();
  });

  it("holds in case 8", () => {
    const seat: Principal = { kind: "human", id: "shopper", roles: [], linkVisitor: true };
    const told = whoFor(storeOf(), seat, [of("human:shopper:bethan:tab", "Bethan Real"), of("human:shopper:mine", "Shopper")]);
    expect(leaks(told, "bethan", "Bethan")).toBe(false);
    expect(told.some((one) => one.participant === "human:shopper:mine" && one.name === "Shopper")).toBe(true);
  });

  it("holds in case 9", () => {
    const seat: Principal = { kind: "human", roles: [], linkVisitor: true };
    expect(leaks(whoFor(storeOf(), seat, [of("human::othertab", "Claimed Name")]), "Claimed", "othertab")).toBe(false);
  });

  it("holds in case 10", () => {
    const quiet: Principal = { ...bo, id: "acct-quiet", seesPast: false };
    const told = whoFor(storeOf(), quiet, [presence]);
    expect(told).toHaveLength(1);
    expect(tells(told)).toBe(false);
    expect(tells(whoFor(storeOf(), bo, [presence]))).toBe(true);
  });

  it("holds in case 11", () => {
    const sighted: Policy = { ...policy, sees: [{ roles: ["member"], kinds: ["person", "task"] }] };
    const store = new Store({ schema, mutations: [add], policy: sighted, snapshot: snapshot as never, authorsApartKey: "secret" } as never) as Store<AnySchema>;
    const others = [presence, of("human:acct-x:tab", "Xavier Hidden", { stop: "/tasks" })];
    const told = whoFor(store, link, others);
    expect(told.map((one) => one.stop)).toEqual(["/tasks"]);
    expect(leaks(told, "acct-", "Xavier", "Annabel")).toBe(false);
    expect(whoFor(store, bo, others).find((one) => one.participant === presence.participant)?.name).toBe("Annabel Quist");
  });

  it("holds in case 12", async () => {
    const handler = await handlerOf();
    const seated = await socket(handler, "shared");
    await socket(handler, "link", "/zed");
    const quiet = { ...link, id: "acct-nell", name: "Nell", linkVisitor: undefined, seesPast: false } as Principal;
    for (const told of [seated.lastWho(), whoFor(storeOf(), quiet, [of("human:acct-zed:tab", "Zed", { stop: "/zed" })])]) {
      expect(told.some((one) => one.stop === "/zed" && one.name === "Someone")).toBe(true);
      expect(leaks(told, "acct-zed", "Zed")).toBe(false);
    }
    await handler.close();
  });

  it("holds in case 13", () => {
    const store = storeOf();
    const pat: Principal = { kind: "human", id: "acct-pat-7731", name: "Pat Member", roles: ["member"] };
    bindPerson(store, pat, "person:pat", { author: hostSeat() });
    const told = whoFor(store, link, [of("human:acct-pat-7731:tab", "Pat Member"), of("agent:agent:helper:visit", "Helper (Pat Member)", { onBehalfOf: pat.id!, onBehalfOfName: "Pat Member" })]);
    expect(told).toHaveLength(2);
    expect(leaks(told, "person:pat", "Patricia", "acct-pat", "Pat Member")).toBe(false);
    expect(told.every((one) => one.onBehalfOf === undefined && one.onBehalfOfName === undefined)).toBe(true);
    expect(told.find((one) => one.kind === "agent")?.name).toBe("Someone");
    expect(whoFor(store, bo, [of("human:acct-pat-7731:tab", "Pat Member")])[0]).toMatchObject({ participant: "human:person:pat:tab", name: "Patricia M." });
  });

  it("holds in case 14", () => {
    const told = whoFor(storeOf(), link, [of("human:acct-ann-7f3:t2", "Annabel Quist", { kind: "system" }), of("system:migration:visit", "Graview", { onBehalfOf: "acct-ann-7f3", onBehalfOfName: "Annabel Quist" })]);
    expect(told).toHaveLength(2);
    expect(tells(told)).toBe(false);
    expect(told.filter((one) => one.kind === "system").map((one) => [one.participant.startsWith("system:someone~"), one.name])).toEqual([[true, "Someone"]]);
  });
});
