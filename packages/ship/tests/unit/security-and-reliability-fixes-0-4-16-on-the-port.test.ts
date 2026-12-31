import { createSchema, defineApp, defineMutation, defineNode, z, type AnySchema, type Principal } from "@graview/core";
import { memoryPort, openPortStore } from "@graview/core/storage";
import { describe, expect, it } from "vitest";
import { portLiveProtocol, WINDOWS_WIRE, type PortPeer, type WindowedServerMessage } from "../../src/index.js";

/*
 * Security and reliability fixes.
 */
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const policy = { roles: ["keeper"], grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", visitors: true, mutations: ["add-task"] }], sees: [{ roles: "*", kinds: ["task"] }] };
const app = defineApp({ name: "ledger", schema, mutations: [addTask] as never, policy: policy as never });

function page(seat: Principal) {
  const said: WindowedServerMessage[] = [];
  const peer: PortPeer & { said: WindowedServerMessage[] } = { seat, via: "page", said, send: (text) => void said.push(JSON.parse(text) as WindowedServerMessage), close: () => undefined };
  return peer;
}

async function answered(seat: Principal, again: Principal) {
  const store = openPortStore<AnySchema>({ port: memoryPort(), app: app as never, now: () => "2026-12-30T10:00:00.000Z" });
  const protocol = portLiveProtocol({ store, cursorKey: "a cursor key a host keeps and never sends, long enough", cursorScope: "ledger", onError: (error) => { throw error; } });
  const first = page(seat);
  await protocol.receive(first, JSON.stringify({ t: "hello", windows: WINDOWS_WIRE }));
  await protocol.receive(first, JSON.stringify({ t: "call", cid: "c1", batch: "batch:vtag:1", calls: [{ name: "add-task", args: { label: "Asked" } }] }));
  expect(first.said.at(-1)).toMatchObject({ t: "ack", made: [expect.stringMatching(/^task/)] });
  const second = page(again);
  await protocol.receive(second, JSON.stringify({ t: "hello", windows: WINDOWS_WIRE }));
  await protocol.receive(second, JSON.stringify({ t: "call", cid: "c2", batch: "batch:vtag:1", calls: [{ name: "add-task", args: { label: "Asked" } }] }));
  return second.said.at(-1);
}

describe("holds case 4.1 over the port", () => {
  it("holds case 4.2 over the port", async () => {
    const visitor: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] };
    expect(await answered(visitor, visitor)).toMatchObject({ t: "ack", batch: expect.stringMatching(/^batch:vtag:1~/), made: [expect.stringMatching(/^task/)] });
  });

  it("holds case 4.3 over the port", async () => {
    const keyless: Principal = { kind: "human", id: "anonymous", shared: true, roles: [] };
    expect(await answered(keyless, keyless)).toMatchObject({ t: "ack", batch: expect.stringMatching(/^batch:vtag:1~/), made: [] });
  });
});
