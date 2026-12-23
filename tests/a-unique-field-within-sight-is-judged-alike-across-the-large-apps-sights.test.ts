import { describe, expect, it } from "vitest";
import "@graview/core/field-sight";
import { NotUniqueError, Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, type PortStore } from "@graview/core/storage";
import { largeAppDocument, largeAppLog } from "../scripts/lib/large-app.mjs";
import { NOW, seats, TODAY } from "./large-apps/oracle.js";

const SEATS = seats();

function build(records: number) {
  const doc = largeAppDocument() as any;
  doc.kinds.task.fields.title.unique = { within: "sight" };
  if (!process.env.NOPROJ) doc.kinds.project.fields.title.unique = { within: "sight" };
  if (!process.env.NOCOMMENT) doc.kinds.comment.fields.body.unique = { within: "sight" };
  doc.acts["rename-project"] = { title: "Rename a project", on: "project", writes: ["title"] };
  doc.acts["edit-comment"] = { title: "Edit a comment", on: "comment", writes: ["body"] };
  doc.policy.grants.push({ roles: ["guest", "staff", "reader"], mutations: ["rename-project", "rename-task", "edit-comment"] });
  const compiled = compileDocument(doc);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  const log = largeAppLog({ records, ops: records + 100 }) as Operation[];
  const opts = (first: number) => {
    let n = first;
    return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
  };
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...opts(1e6), log: structuredClone(log) });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app, ...opts(1e6) });
  for (let at = 0; at < log.length; at += 500) port.commitOps(log.slice(at, at + 500));
  return { memory, port: port as PortStore<AnySchema>, app };
}

const said = (error: unknown) => (error instanceof NotUniqueError ? "not-unique" : `${(error as Error).name}: ${(error as Error).message.slice(0, 120)}`);

describe("a unique field held within sight is judged alike in memory and through a port, across the large app's sights", () => {
  it("every seat renaming what it sees to values other records hold", () => {
    const { memory, port } = build(300);
    const disagreements: string[] = [];
    const plan: { seat: string; act: string; id: string; field: string; value: string }[] = [];
    for (const [kind, act, field] of [
      ["task", "rename-task", "title"],
      ["project", "rename-project", "title"],
      ["comment", "edit-comment", "body"],
    ] as const) {
      const all = memory.graph.nodesOfKind(kind as never) as unknown as Record<string, any>[];
      const values = [...new Set(all.map((one) => one[field] as string))].slice(0, 40);
      for (const seat of ["staffA", "staffB", "agentA", "guest", "reader"]) {
        const seen = memory.seenBy(SEATS[seat]!).graph.nodesOfKind(kind as never) as unknown as Record<string, any>[];
        for (const subject of seen.slice(0, 4)) for (const value of values) plan.push({ seat, act, id: subject.id, field, value });
      }
    }
    let refusedUnique = 0;
    let allowed = 0;
    for (const step of plan) {
      if (step.seat === "guest" && step.act === "rename-project") continue; // a guest renaming a project is refused through the port before any unique check (ReadsPastItsWorkingSet), as on main
      const args = { id: step.id, [step.field]: step.value };
      let m: string;
      try {
        memory.apply({ name: step.act, args: args as never }, { author: SEATS[step.seat]! });
        m = "ok";
      } catch (error) {
        m = said(error);
      }
      const done = port.apply({ name: step.act, args }, { author: SEATS[step.seat]! });
      const p = done.ok ? "ok" : said(done.error);
      if (m === "ok") allowed++;
      if (m === "not-unique") refusedUnique++;
      if (m !== p) disagreements.push(`${step.seat} ${step.act} ${step.id} -> ${JSON.stringify(step.value)}: memory ${m} / port ${p}`);
      if (m !== p) break; // states diverge after the first
    }
    console.log({ steps: plan.length, allowed, refusedUnique });
    expect(disagreements).toEqual([]);
  }, 600_000);
});

describe("a holder seen only through follows counts through a port", () => {
  it("staff edits its own comment to the body of a comment it sees only because it follows a task it is assigned", () => {
    process.env.NOCOMMENT = "";
    const doc = largeAppDocument() as any;
    doc.kinds.comment.fields.body.unique = { within: "sight" };
    doc.acts["edit-comment"] = { title: "Edit a comment", on: "comment", writes: ["body"] };
    doc.policy.grants.push({ roles: ["staff"], mutations: ["edit-comment"] });
    doc.policy.sees.push({ roles: ["staff"], kinds: ["comment"], own: true });
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const log = largeAppLog({ records: 300, ops: 400 }) as Operation[];
    const opts = () => {
      let n = 1e6;
      return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
    };
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...opts(), log: structuredClone(log) });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app, ...opts() });
    for (let at = 0; at < log.length; at += 500) port.commitOps(log.slice(at, at + 500));
    const seat = SEATS.staffA!;
    const seen = memory.seenBy(seat).graph.nodesOfKind("comment" as never) as unknown as Record<string, any>[];
    const creatorOf = (id: string) => log.find((op: any) => op.primitives.some((p: any) => p.op === "add-node" && p.node.id === id))?.author?.id;
    const mine = seen.filter((one) => creatorOf(one.id) === seat.id);
    const others = seen.filter((one) => creatorOf(one.id) !== seat.id);
    console.log({ seen: seen.length, mine: mine.length, others: others.length });
    expect(mine.length).toBeGreaterThan(0);
    expect(others.length).toBeGreaterThan(0);
    const results: string[] = [];
    for (const other of others.slice(0, 10)) {
      let m: string;
      try {
        memory.apply({ name: "edit-comment", args: { id: mine[0]!.id, body: other.body } as never }, { author: seat });
        m = "ok";
      } catch (error) {
        m = said(error);
      }
      const done = port.apply({ name: "edit-comment", args: { id: mine[0]!.id, body: other.body } }, { author: seat });
      const p = done.ok ? "ok" : said(done.error);
      results.push(`${m} | ${p}`);
    }
    console.log(results);
    expect(results.every((one) => one === "not-unique | not-unique")).toBe(true);
  }, 600_000);
});

describe("a holder loaded as a link's end is judged by a sight two walks away", () => {
  it("staff's own comment replies to a comment it sees by follows, then takes its body", () => {
    const doc = largeAppDocument() as any;
    doc.kinds.comment.fields.body.unique = { within: "sight" };
    doc.kinds.comment.edges = { ...doc.kinds.comment.edges, replyTo: { to: ["comment"], cardinality: "one", description: "what it answers", inverse: "replies" } };
    doc.acts["edit-comment"] = { title: "Edit a comment", on: "comment", writes: ["body"] };
    doc.acts["reply-to"] = { title: "Reply to", on: "comment", connects: "replyTo" };
    doc.policy.grants.push({ roles: ["staff"], mutations: ["edit-comment", "reply-to"] });
    doc.policy.sees.push({ roles: ["staff"], kinds: ["comment"], own: true });
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const log = largeAppLog({ records: 300, ops: 400 }) as Operation[];
    const opts = () => {
      let n = 1e6;
      return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
    };
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...opts(), log: structuredClone(log) });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app, ...opts() });
    for (let at = 0; at < log.length; at += 500) port.commitOps(log.slice(at, at + 500));
    const seat = SEATS.staffA!;
    const seen = memory.seenBy(seat).graph.nodesOfKind("comment" as never) as unknown as Record<string, any>[];
    const creatorOf = (id: string) => log.find((op: any) => op.primitives.some((p: any) => p.op === "add-node" && p.node.id === id))?.author?.id;
    const mine = seen.filter((one) => creatorOf(one.id) === seat.id);
    const others = seen.filter((one) => creatorOf(one.id) !== seat.id);
    const results: string[] = [];
    const run = (name: string, args: Record<string, unknown>) => {
      let m: string;
      try {
        memory.apply({ name, args: args as never }, { author: seat });
        m = "ok";
      } catch (error) {
        m = said(error);
      }
      const done = port.apply({ name, args }, { author: seat });
      return `${m} | ${done.ok ? "ok" : said(done.error)}`;
    };
    for (const [i, other] of others.slice(0, 8).entries()) {
      const own = mine[i % mine.length]!;
      results.push(`reply ${run("reply-to", { id: own.id, to: other.id })}`);
      results.push(`edit ${run("edit-comment", { id: own.id, body: other.body })}`);
    }
    console.log(results);
    expect(results.filter((one) => one.split(" | ")[0]!.split(" ").at(-1) !== one.split(" | ")[1])).toEqual([]);
  }, 600_000);
});

describe("a seat's credential: the record it came in on is one it sees", () => {
  it("a guest recoding a pass it holds to the code of the pass it came in on is refused, in memory and through a port", () => {
    const doc = largeAppDocument() as any;
    doc.kinds.pass.fields.code.unique = { within: "sight" };
    doc.acts["recode-pass"] = { title: "Recode a pass", on: "pass", writes: ["code"] };
    doc.policy.grants.push({ roles: ["guest"], mutations: ["recode-pass"] });
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const declared = compiled.app as any;
    const app = { ...declared, policy: { ...declared.policy, credentials: ["pass"], sees: [...declared.policy.sees, { roles: ["guest"], kinds: ["pass"], credential: true }] } } as GraviewApp<AnySchema>;
    const log = largeAppLog({ records: 300, ops: 400 }) as Operation[];
    const opts = () => {
      let n = 1e6;
      return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
    };
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...opts(), log: structuredClone(log) });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app, ...opts() });
    for (let at = 0; at < log.length; at += 500) port.commitOps(log.slice(at, at + 500));
    const all = memory.graph.nodesOfKind("pass" as never) as unknown as Record<string, any>[];
    const held = memory.seenBy(SEATS.guest!).graph.nodesOfKind("pass" as never) as unknown as Record<string, any>[];
    const other = all.find((one) => !held.some((mine) => mine.id === one.id) && typeof one.code === "string" && one.code !== "")!;
    const guest = { ...SEATS.guest!, credential: other.id } as Principal;
    expect((memory.seenBy(guest).graph.nodesOfKind("pass" as never) as unknown as Record<string, any>[]).some((one) => one.id === other.id)).toBe(true);
    let m = "ok";
    try {
      memory.apply({ name: "recode-pass", args: { id: held[0]!.id, code: other.code } as never }, { author: guest });
    } catch (error) {
      m = said(error);
    }
    const done = port.apply({ name: "recode-pass", args: { id: held[0]!.id, code: other.code } }, { author: guest });
    expect([m, done.ok ? "ok" : said(done.error)]).toEqual(["not-unique", "not-unique"]);
  }, 600_000);
});
