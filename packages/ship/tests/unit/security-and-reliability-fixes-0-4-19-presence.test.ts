import { type AnySchema, bindSchema, createSchema, defineApp, defineNode, Store, type Policy, type Presence, type Principal } from "@graview/core";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, whoFor, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes.
 */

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
const policies: Record<string, Policy> = {
  "an app that hides nothing": { roles: ["owner", "member"], grants: [{ roles: ["owner", "member"], mutations: "*" }] },
  "an app that hides its people": {
    roles: ["owner", "member"],
    grants: [{ roles: ["owner", "member"], mutations: "*" }],
    sees: [
      { roles: "*", kinds: ["task"] },
      { roles: ["owner", "member"], kinds: ["person"] },
    ],
  } as never,
};

const zed: Principal = { kind: "human", id: "user:acct_zed77", name: "Zed Visitor", roles: [], linkVisitor: true };
const yan: Principal = { kind: "human", id: "user:acct_yan55", name: "Yan Visitor", roles: [], linkVisitor: true, seesPast: true };
const SEATS: Record<string, Principal> = {
  ann: { kind: "human", id: "user:acct_ann11", name: "Ann Member", roles: ["member"] },
  bo: { kind: "human", id: "user:acct_bo22", name: "Bo Member", roles: ["member"], seesPast: true },
  olive: { kind: "human", id: "user:acct_olive9", name: "Olive Owner", roles: ["owner"] },
  zed,
  yan,
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  sharedPast: { kind: "human", id: "anonymous", roles: [], shared: true, seesPast: true, visitorKey: "visitor-two" },
  helper: { kind: "agent", id: "agent:helper_q8", name: "Helper", roles: ["member"], onBehalfOf: { kind: "human", id: "user:acct_ann11", name: "Ann Member", roles: ["member"] } },
  zedsHelper: { kind: "agent", id: "agent:zhelp_k4", name: "Zed's helper", roles: [], onBehalfOf: zed },
  yansHelper: { kind: "agent", id: "agent:yhelp_m2", name: "Yan's helper", roles: [], onBehalfOf: yan },
};
const VISITORS = ["zed", "yan", "shared", "sharedPast", "zedsHelper", "yansHelper"];
const MEMBERS = ["ann", "bo", "olive"];
/** What names each seat, as anybody but that seat may not be told of it. */
const MARKS: Record<string, RegExp> = {
  ann: /acct_ann11/,
  bo: /acct_bo22/,
  olive: /acct_olive9/,
  zed: /acct_zed77|Zed Visitor/,
  yan: /acct_yan55|Yan Visitor/,
  shared: /visitor-one/,
  sharedPast: /visitor-two/,
  helper: /helper_q8/,
  zedsHelper: /zhelp_k4|Zed's helper/,
  yansHelper: /yhelp_m2|Yan's helper/,
};
/** For whom an agent acts, whose own it may be told. */
const FOR: Record<string, string> = { zedsHelper: "zed", yansHelper: "yan" };

const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, ...(init.body ? { "content-type": "application/json" } : {}) } });
const settle = async () => {
  for (let tries = 0; tries < 50; tries++) await new Promise((done) => setTimeout(done, 1));
};

let closing: (() => Promise<void>) | undefined;
afterEach(async () => {
  await closing?.();
  closing = undefined;
});

async function everyoneHere(policy: Policy) {
  const app = defineApp({ name: "room", schema, mutations: [add], policy, version: 1 });
  const store = new Store<AnySchema>({ schema, mutations: [add], policy, authorsApartKey: "the app's own secret" } as never);
  const handler = await createStoreHandler({ app, store, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
  closing = () => handler.close();
  const heard: Record<string, LiveServerMessage[]> = {};
  for (const who of Object.keys(SEATS)) {
    const mine: LiveServerMessage[] = (heard[who] = []);
    const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => mine.push(JSON.parse(text) as LiveServerMessage) });
    if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
    connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
    connection.receive(JSON.stringify({ t: "here", presence: { participant: `${SEATS[who]!.kind}:${SEATS[who]!.id}:t9`, hue: 1, stop: `/${who}`, at: "" } }));
  }
  await settle();
  // And one more of each, by a heartbeat rather than a socket.
  const polled: Record<string, string> = {};
  for (const who of Object.keys(SEATS)) {
    polled[who] = await (await handler.handle(at("/graview/here?seq=-1", who, { method: "POST", body: JSON.stringify({ presence: { participant: `${SEATS[who]!.kind}:${SEATS[who]!.id}:poll`, hue: 2, stop: `/${who}/poll` }, seq: -1 }) }))).text();
  }
  await settle();
  const read = async (path: string, who: string) => (await handler.handle(at(path, who))).text();
  return { store, handler, heard, polled, read };
}

const presenceOf = (messages: readonly LiveServerMessage[]) => messages.filter((one) => one.t === "presence");

describe.each(Object.keys(policies))("security and reliability fixes, in %s", (name) => {
  const policy = policies[name]!;

  it.each(VISITORS)("holds for %s", async (who) => {
    const { heard, polled, read } = await everyoneHere(policy);
    const doors: Record<string, string> = {
      socket: JSON.stringify(presenceOf(heard[who]!)),
      who: await read("/graview/who", who),
      here: polled[who]!,
      state: await read("/graview/state", who),
      since: await read("/graview/since?seq=-1", who),
    };
    for (const [door, text] of Object.entries(doors)) {
      for (const [other, mark] of Object.entries(MARKS)) {
        if (other === who || FOR[who] === other) continue;
        expect({ door, other, told: mark.test(text) }).toEqual({ door, other, told: false });
      }
    }
    // Everybody else is still shown as somebody here.
    const listed = (JSON.parse(doors.who!) as { who: Presence[] }).who;
    for (const other of [...MEMBERS, ...VISITORS.filter((one) => one !== who)]) expect(listed.some((one) => one.stop === `/${other}`)).toBe(true);
    // And itself as itself.
    const own = listed.find((one) => one.stop === `/${who}`);
    expect(own?.participant.startsWith(`${SEATS[who]!.kind}:${SEATS[who]!.id}:`)).toBe(true);
  });

  it.each(MEMBERS)("holds for %s", async (who) => {
    const { read } = await everyoneHere(policy);
    const listed = (JSON.parse(await read("/graview/who", who)) as { who: Presence[] }).who;
    for (const other of MEMBERS.filter((one) => one !== who)) {
      expect(listed.find((one) => one.stop === `/${other}`)?.participant.startsWith(`human:${SEATS[other]!.id}:`)).toBe(true);
    }
  });
});

describe("security and reliability fixes, said once", () => {
  it("holds for the same visitor across its tabs", () => {
    const store = new Store<AnySchema>({ schema, mutations: [add], policy: policies["an app that hides nothing"]!, authorsApartKey: "k" } as never);
    const tab = (session: string): Presence => ({ participant: `human:${zed.id}:${session}`, kind: "human", name: "Zed Visitor", hue: 1, stop: "/", at: new Date().toISOString() });
    const told = whoFor(store, yan, [tab("a"), tab("b")]);
    expect(told).toHaveLength(2);
    const [first, second] = told.map((one) => one.participant.split(":"));
    expect(first![1]).toBe(second![1]);
    expect(first![1]).toMatch(/^someone~/);
    expect(first![2]).not.toBe(second![2]);
  });

  it("holds for a seat that looks as a visitor does", () => {
    const store = new Store<AnySchema>({ schema, mutations: [add], policy: policies["an app that hides nothing"]!, authorsApartKey: "k" } as never);
    const ann: Presence = { participant: "human:user:acct_ann11:t9", kind: "human", name: "Ann Member", hue: 1, stop: "/", at: new Date().toISOString() };
    const looking: Principal = { ...SEATS.olive!, boundBy: yan } as never;
    const told = whoFor(store, looking, [ann]);
    expect(told).toHaveLength(1);
    expect(MARKS.ann!.test(JSON.stringify(told)) || /Ann Member/.test(JSON.stringify(told))).toBe(false);
  });
});
