import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, personaKind, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import "../../src/rooms.js";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { historyInWords, ticksOf } from "../../src/history.js";
import { logSeenBy } from "../../src/seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/port-history.js";

/*
 * Security and reliability fixes (0.4.20).
 */

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const helper = personaKind({ people: "person" as never });
const schema = createSchema([person, task, helper] as never) as unknown as AnySchema;
const { defineMutation } = bindSchema(schema as never);
const makeTask = defineMutation("make-task", {
  title: "Make a task",
  creates: ["task"],
  input: z.object({ label: z.string() }),
  apply(ctx: any, args: any) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label });
  },
} as never);
const editTask = defineMutation("edit-task", {
  title: "Edit a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx: any, args: any) {
    ctx.patchNode(args.id, { label: args.label });
  },
} as never);

const ACCOUNT = "acct_pat7731";
const AGENT = "agent:pats-helper-4411";
const AGENT_NAME = "Quillwright";
const pat: Principal = { kind: "human", id: ACCOUNT, name: "Pat Member", roles: ["member"] };
const patsAgent: Principal = { kind: "agent", id: AGENT, name: AGENT_NAME, roles: ["member"], onBehalfOf: pat };
const mia: Principal = { kind: "human", id: "acct_mia2", name: "Mia", roles: ["member"] };
const zed: Principal = { kind: "human", id: "acct_zed9", name: "Zed", roles: ["member"], linkVisitor: true, seesPast: true };
const VISITORS: readonly (readonly [string, Principal])[] = [
  ["a link visitor served the past", { kind: "human", id: "acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true }],
  ["the shared signed-out seat served the past", { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one", seesPast: true }],
  ["a link visitor", { kind: "human", id: "acct_yan55", name: "Yan", roles: [], linkVisitor: true }],
  ["a member judged as a link visitor served the past", { kind: "human", id: "acct_ola3", name: "Ola", roles: ["member"], boundBy: { kind: "human", id: "acct_yan55", roles: [], linkVisitor: true, seesPast: true } } as Principal],
  ["a member judged as the shared signed-out seat served the past", { kind: "human", id: "acct_ola3", name: "Ola", roles: ["member"], boundBy: { kind: "human", id: "anonymous", roles: [], shared: true, seesPast: true } } as Principal],
];
/** What no visitor seat is served: an account, an agent, or the agent's name. */
const MARK = /acct_|agent:pats|Quillwright|Pat Member/;

const grants = [
  { roles: ["owner"], mutations: "*" as const },
  { roles: ["member"], mutations: ["make-task", "edit-task", "graview:act-as", "graview:stop-acting-as"] },
];
const POLICIES: readonly (readonly [string, Policy])[] = [
  ["", { roles: ["owner", "member"], grants }],
  [", where people are kept", { roles: ["owner", "member"], grants, sees: [{ roles: "*", kinds: ["task", "persona"] }, { roles: ["owner", "member"], kinds: ["person"] }] } as Policy],
];

function opened(policy: Policy) {
  const app = defineApp({ name: "sweep", schema, mutations: [makeTask, editTask] as never, policy, version: 1 } as never);
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: {
      nodes: [
        { id: "person:pat", kind: "person", label: "Patricia" },
        { id: "persona:helper", kind: "persona", name: "The Persona" },
      ],
      edges: [{ id: "own-helper", kind: "owner", from: "persona:helper", to: "person:pat" }],
    } as never,
    authorsApartKey: "sweep-secret",
  } as never);
  bindPerson(store, pat, "person:pat", { author: hostSeat() });
  store.apply({ name: "make-task", args: { label: "Water the plants" } } as never, { author: patsAgent });
  const id = (store.graph.nodesOfKind("task" as never) as unknown as { id: string }[])[0]!.id;
  store.apply({ name: "edit-task", args: { id, label: "Water the plants today" } } as never, { author: pat });
  store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: patsAgent });
  store.apply({ name: "edit-task", args: { id, label: "Water them, please" } } as never, { author: zed });
  store.apply({ name: "make-task", args: { label: "Sweep" } } as never, { author: mia });
  // An agent whose id reads as one said apart, acting for a member.
  store.applyPrimitives([{ op: "patch-node", id, before: {}, after: { label: "Water them soon" } }] as never, { author: { kind: "agent", id: "someone~deadbeef", name: AGENT_NAME, onBehalfOf: mia } } as never);
  // An agent acting for another signed-out visitor.
  store.applyPrimitives([{ op: "patch-node", id, before: {}, after: { label: "Water them now" } }] as never, { author: { kind: "agent", id: "agent:pats-visiting-bot", name: AGENT_NAME, onBehalfOf: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-two" } } } as never);
  return { store, id };
}

describe("security and reliability fixes", () => {
  for (const [where, policy] of POLICIES) {
    for (const [name, seat] of VISITORS) {
      it(`serves ${name} every author apart, on every door${where}`, () => {
        const { store } = opened(policy);
        const view = store.seenBy(seat);
        const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: store.schema, mutations: (store as unknown as { mutations: unknown }).mutations, policy: store.policy }, authorsApartKey: "sweep-secret" } as never);
        port.commitOps(store.log.all());
        const doors = {
          snapshot: view.snapshot(),
          log: view.log.all(),
          served: logSeenBy(store, seat),
          words: historyInWords(view, { me: seat }),
          ticks: ticksOf(view, { me: seat }),
          batches: view.batches(),
          page: historyPage(port, seat, { limit: 100 }).ops,
          records: store.graph.allNodes().map((node) => port.served(seat, node as never)),
        };
        for (const [door, said] of Object.entries(doors)) {
          const text = JSON.stringify(said);
          const found = MARK.exec(text);
          expect(found ? text.slice(Math.max(0, found.index - 120), found.index + 30) : undefined, door).toBeUndefined();
        }
      });
    }
  }

  it("serves a visitor served the past no maker but itself behind a checkpoint", () => {
    for (const [, policy] of POLICIES) {
      const { store } = opened(policy);
      const kept = store as unknown as { checkpoint(options: object): object | undefined; compact(epoch: object): void };
      kept.compact(kept.checkpoint({ seq: store.log.length })!);
      for (const [name, seat] of VISITORS) {
        const view = store.seenBy(seat);
        const text = JSON.stringify([view.log.epochs(), (view.log as unknown as { horizonEpoch(): unknown }).horizonEpoch(), view.snapshot()]);
        expect(MARK.exec(text)?.index, name).toBeUndefined();
      }
    }
  });

  it("serves a visitor served the past no account where nothing else is kept from it", () => {
    const store = new Store<AnySchema>({ schema: createSchema([task] as never) as never, mutations: [makeTask] as never, policy: { roles: ["member"], grants: [{ roles: ["member"], mutations: ["make-task"] }] } } as never);
    store.apply({ name: "make-task", args: { label: "Sweep" } } as never, { author: patsAgent });
    store.apply({ name: "make-task", args: { label: "Mop" } } as never, { author: mia });
    for (const [name, seat] of VISITORS) {
      const view = store.seenBy(seat);
      const text = JSON.stringify([view.snapshot(), view.log.all(), view.graph.allNodes()]);
      const found = MARK.exec(text);
      expect(found ? text.slice(Math.max(0, found.index - 120), found.index + 30) : undefined, name).toBeUndefined();
    }
  });

  it("serves a visitor served the past its own changes as its own", () => {
    const { store } = opened(POLICIES[0]![1]);
    const mine = store.seenBy(zed).log.all().filter((op) => op.author.id === zed.id);
    expect(mine.length).toBe(1);
    expect(mine[0]!.author.name).toBe("Zed");
  });

  it("serves the same author the same name apart in every change", () => {
    const { store } = opened(POLICIES[0]![1]);
    const [, seat] = VISITORS[0]!;
    const ids = store.seenBy(seat).log.all().filter((op) => op.author.kind === "agent" && op.mutation !== null).map((op) => op.author.id);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(1);
    expect(ids[0]).toMatch(/^someone~/);
  });

  it("serves a visitor the persona's owner only where the app shows it its people, with no account", () => {
    for (const [where, policy] of POLICIES) {
      const { store } = opened(policy);
      for (const [name, seat] of VISITORS) {
        const snapshot = store.seenBy(seat).snapshot() as unknown as { nodes: { id: string }[]; edges: { id: string }[] };
        const people = snapshot.nodes.some((node) => node.id === "person:pat");
        expect(people, `${name}${where}`).toBe(policy.sees === undefined);
        expect(snapshot.edges.some((edge) => edge.id === "own-helper"), `${name}${where}`).toBe(people);
        expect(JSON.stringify(snapshot), `${name}${where}`).not.toMatch(MARK);
      }
    }
  });

  it("still serves a member each author whole", () => {
    const { store } = opened(POLICIES[1]![1]);
    const ops = store.seenBy(mia).log.all();
    const agent = ops.find((op) => op.author.kind === "agent")!;
    expect(agent.author.id).toBe(AGENT);
    expect((agent.author as { onBehalfOf?: { id?: string } }).onBehalfOf?.id).toBeDefined();
  });
});
