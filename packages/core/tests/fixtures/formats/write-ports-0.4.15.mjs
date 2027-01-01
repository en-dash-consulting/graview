// Writes `ports-0.4.15.json`: ports as @graview/core 0.4.15 wrote them, the first version to keep a port's history,
// for `a-port-keeps-its-history-whole-without-a-mark-each-change-moves.test.ts`.
//
//   node packages/core/tests/fixtures/formats/write-ports-0.4.15.mjs <a 0.4.15 core package, built> <this checkout's core package, built>
//
// "kept" and "trimmed" are 0.4.15's alone. "back" is written by this checkout's core first, then by 0.4.15's (going back a
// version), and says what 0.4.15 read of it before it wrote.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [old, now] = process.argv.slice(2);
if (!old || !now) throw new Error("Give the 0.4.15 core package and this checkout's, each built.");

const NOW = "2026-12-30T10:00:00.000Z";
const keeper = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };

async function coreAt(root) {
  const at = (path) => import(pathToFileURL(`${root}/dist/${path}`).href);
  const [core, memory, portStore, key, trim, history, hash] = await Promise.all([at("index.js"), at("storage/memory.js"), at("storage/port-store.js"), at("storage/key.js"), at("storage/trim.js"), at("storage/history.js"), at("storage/snapshot-hash.js")]);
  const { createSchema, declareInstallation, defineApp, defineMutation, defineNode, nodeRef, z } = core;
  const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
  const task = defineNode("task", {
    fields: z.object({ label: z.string().min(1), team: z.enum(["a", "b"]), about: z.string().optional() }),
    edges: { twin: { to: ["task"], cardinality: "many" } },
    plural: "Tasks",
  });
  const schema = createSchema([task, ...installation.kinds]);
  const one = (name, title, input, apply) => defineMutation(name, { title, subject: { kinds: ["task"], arg: "id" }, input, apply });
  const mutations = [
    defineMutation("add-many", {
      title: "Add tasks",
      creates: ["task"],
      input: z.object({ from: z.number(), count: z.number() }),
      apply(ctx, args) {
        for (let n = args.from; n < args.from + args.count; n++) ctx.addNode({ id: `task-${n}`, kind: "task", label: `Task ${n}`, team: n % 2 === 0 ? "a" : "b" });
      },
    }),
    one("relabel", "Relabel", z.object({ id: nodeRef(["task"]), label: z.string().min(1) }), (ctx, args) => ctx.patchNode(args.id, { label: args.label })),
    one("move-team", "Move", z.object({ id: nodeRef(["task"]), team: z.enum(["a", "b"]) }), (ctx, args) => ctx.patchNode(args.id, { team: args.team })),
    one("point", "Say what it is about", z.object({ id: nodeRef(["task"]), about: z.string() }), (ctx, args) => ctx.patchNode(args.id, { about: args.about })),
    one("link", "Twin", z.object({ id: nodeRef(["task"]), to: nodeRef(["task"]) }), (ctx, args) => ctx.addEdge({ kind: "twin", from: args.id, to: args.to })),
    one("unlink", "Untwin", z.object({ id: nodeRef(["task"]), to: nodeRef(["task"]) }), (ctx, args) => ctx.removeEdge({ kind: "twin", from: args.id, to: args.to })),
    one("remove-task", "Remove", z.object({ id: nodeRef(["task"]) }), (ctx, args) => ctx.removeNode(args.id)),
    ...installation.mutations,
  ];
  const app = defineApp({
    name: "teams",
    schema,
    mutations,
    policy: installation.withPolicy({
      grants: [
        { roles: ["keeper"], mutations: "*" },
        { roles: ["reader"], mutations: ["relabel", "point"] },
      ],
      sees: [
        { roles: ["keeper"], kinds: ["task", ...installation.kinds.map((kind) => kind.kind)] },
        { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] } },
      ],
    }),
  });
  return { core, memory, portStore, key, trim, history, hash, app };
}

/** The acts each port is written with: relabels, moves in and out of the reader's team, links made and broken, a task taken out, an undo. */
function actsOn(at, act, undo) {
  act("add-many", { from: 0, count: 12 });
  for (let n = 0; n < 6; n++) act("relabel", { id: `task-${n}`, label: `Task ${n}, ${at} ${n}` });
  act("point", { id: "task-0", about: "task-1" });
  const moved = act("move-team", { id: "task-2", team: "b" });
  act("link", { id: "task-0", to: "task-4" });
  act("link", { id: "task-0", to: "task-3" });
  act("unlink", { id: "task-0", to: "task-4" });
  act("remove-task", { id: "task-3" });
  act("relabel", { id: "task-1", label: `Seen by the keeper, ${at}` });
  undo(moved);
  act("move-team", { id: "task-5", team: "a" });
}

/** Acts on the same tasks again, by the other version: what its history has to judge across the two. */
function moreActsOn(at, act, undo) {
  for (const n of [0, 1, 2, 4, 5]) act("relabel", { id: `task-${n}`, label: `Task ${n}, ${at} ${n}` });
  const moved = act("move-team", { id: "task-0", team: "b" });
  act("link", { id: "task-1", to: "task-0" });
  act("remove-task", { id: "task-7" });
  undo(moved);
  act("point", { id: "task-4", about: "task-0" });
}

const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const entriesOf = (made, port) => [...port.scan({ ...made.key.EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([k, v]) => [b64(k), b64(v)]);

function writer(made, port, memory) {
  const store = made.portStore.openPortStore({ port, app: made.app, now: () => NOW, undoHorizon: { keepOps: 0, keepDays: 0 } });
  const act = (name, args) => {
    const done = memory.apply({ name, args }, { author: keeper });
    store.commitOps(done.ops);
    return done.ops;
  };
  const undo = (ops) => store.commitOps(memory.undo(ops.at(-1).batch, { author: keeper }).ops);
  return { store, act, undo };
}

const before = await coreAt(old);
const after = await coreAt(now);
const out = { version: "0.4.15", written: NOW, ports: {} };

for (const name of ["kept", "trimmed"]) {
  const memory = new before.core.Store({ schema: before.app.schema, mutations: before.app.mutations, policy: before.app.policy, now: () => NOW });
  const port = before.memory.memoryPort();
  const { store, act, undo } = writer(before, port, memory);
  actsOn(name, act, undo);
  if (name === "trimmed") {
    // Trimmed to the head: the log, and every moment of it, behind the horizon.
    const head = store.head;
    let trimmed = before.trim.trimLog(store, { below: head, archived: head });
    for (let calls = 0; !trimmed.done && calls < 1_000; calls++) trimmed = before.trim.trimLog(store, { below: head, archived: head });
  }
  out.ports[name] = { head: store.head, horizon: store.horizon, momentsFrom: before.history.momentsFrom(store), ops: memory.log.all(), entries: entriesOf(before, port) };
}

{
  // Written by this checkout's core, then by 0.4.15's.
  const memory = new after.core.Store({ schema: after.app.schema, mutations: after.app.mutations, policy: after.app.policy, now: () => NOW });
  const port = after.memory.memoryPort();
  const first = writer(after, port, memory);
  actsOn("first", first.act, first.undo);
  const wroteNow = first.store.head;
  const back = before.memory.memoryPort();
  back.batch(entriesOf(after, port).map(([k, v]) => ({ put: Buffer.from(k, "base64"), value: Buffer.from(v, "base64") })));
  const older = new before.core.Store({ schema: before.app.schema, mutations: before.app.mutations, policy: before.app.policy, now: () => NOW, log: memory.log.all() });
  const second = writer(before, back, older);
  const read = { head: second.store.head, momentsFrom: before.history.momentsFrom(second.store), keepsSnapshotOrder: before.hash.keepsSnapshotOrder(back) };
  for (const seat of [keeper, reader]) read[seat.roles[0]] = before.history.historyPage(second.store, seat, { limit: 200 }).ops.length;
  moreActsOn("back", second.act, second.undo);
  out.ports.back = { head: second.store.head, wroteNow, read, momentsFrom: before.history.momentsFrom(second.store), ops: older.log.all(), entries: entriesOf(before, back) };
}

writeFileSync(new URL("./ports-0.4.15.json", import.meta.url), JSON.stringify(out) + "\n");
for (const [name, one] of Object.entries(out.ports)) console.log(name, { head: one.head, horizon: one.horizon, momentsFrom: one.momentsFrom, entries: one.entries.length, ...(one.read ? { read: one.read, wroteNow: one.wroteNow } : {}) });
