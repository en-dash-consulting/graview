import { Store, type AnySchema, type GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryWorkflowLog, runWorkflow } from "../../src/workflows.js";

/*
 * A WORKFLOW RUNS ITS ACTS AT THE INSTANT IT RUNS AT (Graview HQ
 * feature:f-held-day-everywhere). A run's `$today` and `$now` are its own
 * moment, read once as it starts (or the one it is asked to run as if at);
 * the acts its steps make stamp that moment too, and so does a kind that
 * follows what they change, however long the run takes or wherever the
 * wall clock has got to.
 */

afterEach(() => {
  vi.useRealTimers();
});

const DOCUMENT = {
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  kinds: {
    chore: {
      label: "{title}",
      fields: { title: { type: "string", required: true }, done: { type: "boolean" }, doneOn: { type: "date" }, doneAt: { type: "string" }, ranOn: { type: "date" } },
    },
    log: { label: "{title}", fields: { title: { type: "string", required: true }, on: { type: "date" }, madeOn: { type: "date" }, madeAt: { type: "string" } } },
    entry: {
      label: "{title}",
      fields: { title: { type: "string" }, day: { type: "date" }, at: { type: "string" } },
      edges: { of: { to: ["chore"], cardinality: "one" } },
      derives: { from: "chore", via: "of", set: { title: { expr: "title" }, day: { expr: "today()" }, at: { expr: "now()" } } },
    },
  },
  acts: {
    "add-log": { title: "Log a day", args: { title: { type: "string", required: true }, on: { type: "date" } }, effects: [{ create: "log", set: { title: "$title", on: "$on", madeOn: "$today", madeAt: "$now" } }] },
    "finish-chore": { title: "Finish a chore", on: "chore", args: { ranOn: { type: "date" } }, sets: { done: true, doneOn: "$today", doneAt: "$now", ranOn: "$ranOn" } },
  },
  workflows: {
    "finish-everything": {
      title: "Finish every chore",
      when: [{ byHand: true }],
      approve: "apply",
      steps: [{ act: "finish-chore", over: { kind: "chore", where: "not done" }, args: { id: { expr: "id" }, ranOn: "$today" } }],
    },
    "log-the-day": {
      title: "Log the day",
      when: [{ byHand: true }],
      approve: "apply",
      steps: [{ act: "add-log", args: { title: "The day", on: "$today" }, key: "{on}" }],
    },
  },
};

const compiled = compileDocument(DOCUMENT);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
const app = compiled.app as GraviewApp<AnySchema>;

function choresStore() {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    snapshot: {
      nodes: [
        { id: "chore:1", kind: "chore", title: "Water the plants", done: false },
        { id: "entry:1", kind: "entry", title: "Water the plants" },
      ],
      edges: [{ kind: "of", from: "entry:1", to: "chore:1" }],
    } as never,
  });
}

// Midday, so the run's day is the same in UTC and New York; the wall clock is a day and more past it.
const RUN_AT = "2026-11-01T16:00:00.000Z";
const WALL = "2026-11-03T09:00:00.000Z";

describe("a workflow's act step", () => {
  it("stamps $today and $now at the run's instant, as its own $today reads it, and so does the kind that follows the record", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(WALL));
    const store = choresStore();
    const log = memoryWorkflowLog();
    // The first run after a workflow is added is a dry run; the second keeps what it does.
    await runWorkflow({ app, store, log, workflow: "finish-everything", now: RUN_AT });
    const run = await runWorkflow({ app, store, log, workflow: "finish-everything", now: RUN_AT });
    expect(run).toMatchObject({ dry: false, outcome: "ok" });
    expect(store.graph.getNode("chore:1")).toMatchObject({ done: true, ranOn: "2026-11-01", doneOn: "2026-11-01", doneAt: RUN_AT });
    expect(store.graph.getNode("entry:1")).toMatchObject({ day: "2026-11-01", at: RUN_AT });
  });

  it("previews at the run's instant in a dry run, as the kept run makes it", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(WALL));
    const store = choresStore();
    const previewAll = store.previewAll.bind(store);
    const seen: Record<string, unknown>[] = [];
    store.previewAll = ((calls, options) => {
      const preview = previewAll(calls, options);
      for (const one of preview.primitives) if (one.op === "patch-node" && one.id === "chore:1") seen.push(one.after);
      return preview;
    }) as typeof store.previewAll;
    const run = await runWorkflow({ app, store, log: memoryWorkflowLog(), workflow: "finish-everything", now: RUN_AT });
    expect(run).toMatchObject({ dry: true });
    expect(seen.at(-1)).toMatchObject({ doneOn: "2026-11-01", doneAt: RUN_AT });
  });

  it("finds a keyed record it made at the same instant unchanged, so a rerun as if then changes nothing", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(WALL));
    const store = choresStore();
    const log = memoryWorkflowLog();
    await runWorkflow({ app, store, log, workflow: "log-the-day", now: RUN_AT });
    await runWorkflow({ app, store, log, workflow: "log-the-day", now: RUN_AT });
    const logs = () => [...(store.graph as unknown as { nodesOfKind(kind: string): Record<string, unknown>[] }).nodesOfKind("log")];
    expect(logs()).toHaveLength(1);
    expect(logs()[0]).toMatchObject({ on: "2026-11-01", madeOn: "2026-11-01", madeAt: RUN_AT });
    vi.setSystemTime(Date.parse(WALL) + 3_600_000);
    const again = await runWorkflow({ app, store, log, workflow: "log-the-day", now: RUN_AT });
    expect(again.changed).toEqual([]);
    expect(again.made).toEqual([]);
    expect(logs()[0]).toMatchObject({ madeAt: RUN_AT });
  });

  it("stamps the instant the run began at, though the clock turns a day while it runs", async () => {
    vi.useFakeTimers();
    const store = choresStore();
    const log = memoryWorkflowLog();
    vi.setSystemTime(Date.parse("2026-11-01T23:59:59.000Z"));
    await runWorkflow({ app, store, log, workflow: "finish-everything" });
    const began = new Date().toISOString();
    // The day turns between the run starting and its act being applied.
    const applyAll = store.applyAll.bind(store);
    store.applyAll = ((calls, options) => (vi.setSystemTime(Date.parse("2026-11-02T00:00:01.000Z")), applyAll(calls, options))) as typeof store.applyAll;
    await runWorkflow({ app, store, log, workflow: "finish-everything" });
    expect(store.graph.getNode("chore:1")).toMatchObject({ done: true, ranOn: "2026-11-01", doneOn: "2026-11-01", doneAt: began });
    expect(store.graph.getNode("entry:1")).toMatchObject({ day: "2026-11-01", at: began });
  });
});
