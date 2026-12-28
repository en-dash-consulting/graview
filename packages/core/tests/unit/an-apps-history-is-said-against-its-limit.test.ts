import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, Store, z, type AnySchema } from "../../src/index.js";
import { DEFAULT_LIMITS, HISTORY_SAID_FROM, historyWords, holdToLimits, jsonBytes, limitsUsage } from "../../src/limits.js";

/**
 * AN APP'S HISTORY IS SAID AGAINST ITS LIMIT (Graview HQ
 * feature:f-factory-agents-see-how-full). The log a host keeps past its
 * last checkpoint is measured against the host's limit for it
 * (`tailBytes`), as a whole percent rounded down (`historyPercent`), and
 * said in one sentence from three quarters of it (`historyWords`), so Cloud
 * and `graview serve` say it in the same words. The count grows with the
 * log, each op measured once, never the whole log again.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add",
  creates: ["task"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.id });
  },
});
const aStore = () => new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [add] as never });
const whole = (store: Store<AnySchema>) => store.log.opsFrom(store.log.horizon).reduce((sum, op) => sum + jsonBytes(op), 0);

const MB = 1024 * 1024;
const LIMIT = 32 * MB;
const at = (percent: number) => ({ tailBytes: Math.ceil((LIMIT * percent) / 100), limits: { tailBytes: LIMIT } });

describe("how full an app's history is, in words", () => {
  it("says nothing at 0% and at 74%", () => {
    expect(historyWords(at(0))).toBeUndefined();
    expect(historyWords(at(74))).toBeUndefined();
    expect(historyWords({ tailBytes: LIMIT * 0.75 - 1, limits: { tailBytes: LIMIT } })).toBeUndefined();
  });

  it("says it from 75%, with the size, the limit and the percent", () => {
    expect(HISTORY_SAID_FROM).toBe(75);
    expect(historyWords(at(75))).toBe("This app's history is 24 MB of its 32 MB (75%). Write fewer, shorter changes until it is archived.");
    expect(historyWords({ tailBytes: 26 * MB, limits: { tailBytes: LIMIT } })).toBe("This app's history is 26 MB of its 32 MB (81%). Write fewer, shorter changes until it is archived.");
  });

  it("says it is full at 100% and over", () => {
    expect(historyWords(at(100))).toBe("This app's history is full: 32 MB of its 32 MB (100%). Write fewer, shorter changes until it is archived.");
    expect(historyWords(at(110))).toBe("This app's history is full: 35 MB of its 32 MB (110%). Write fewer, shorter changes until it is archived.");
  });

  it("is exact where the history is a whole percent of its limit", () => {
    // A history of 29 parts held to a limit of 100 such parts: 29 / 100 * 100 is 28.999… in floating point, so the percent is not worked out that way.
    const store = aStore();
    for (let n = 0; whole(store) === 0 || whole(store) % 29 !== 0; n++) store.apply({ name: "add", args: { id: `t${"x".repeat(n % 7)}${n}` } });
    holdToLimits(store, { tailBytes: (whole(store) * 100) / 29 });
    expect(limitsUsage(store).historyPercent).toBe(29);
    holdToLimits(store, { tailBytes: whole(store) * 4 });
    expect(limitsUsage(store).historyPercent).toBe(25);
  });

  it("says nothing where the host's limit is 0", () => {
    expect(historyWords({ tailBytes: 10, limits: { tailBytes: 0 } })).toBeUndefined();
  });
});

describe("how full an app's history is, in limitsUsage", () => {
  it("is its log past the checkpoint as a percent of the host's limit, rounded down", () => {
    const store = aStore();
    expect(limitsUsage(store).historyPercent).toBe(0);
    store.apply({ name: "add", args: { id: "a" } });
    const bytes = whole(store);
    for (const [limit, percent] of [
      [Math.floor(bytes / 0.74), 74],
      [Math.floor(bytes / 0.75), 75],
      [bytes, 100],
      [Math.floor(bytes / 1.5), 150],
    ] as const) {
      holdToLimits(store, { tailBytes: limit });
      const usage = limitsUsage(store);
      expect(usage.tailBytes).toBe(bytes);
      expect(usage.historyPercent).toBe(percent);
      expect(historyWords(usage) !== undefined).toBe(percent >= 75);
    }
    holdToLimits(store, { tailBytes: 0 });
    expect(limitsUsage(store).historyPercent).toBeUndefined();
  });

  it("is measured against the framework's 32 MB where the host names no limit", () => {
    expect(DEFAULT_LIMITS.tailBytes).toBe(LIMIT);
    expect(limitsUsage(aStore()).limits.tailBytes).toBe(LIMIT);
  });

  it("counts each op once as the log grows, never the whole log again", () => {
    const store = aStore();
    for (let n = 0; n < 5; n++) store.apply({ name: "add", args: { id: `t${n}` } });
    expect(limitsUsage(store).tailBytes).toBe(whole(store));
    const asked: number[] = [];
    const opsFrom = store.log.opsFrom.bind(store.log);
    (store.log as { opsFrom: (seq: number) => unknown }).opsFrom = (seq: number) => {
      asked.push(seq);
      return opsFrom(seq);
    };
    store.apply({ name: "add", args: { id: "t5" } });
    store.apply({ name: "add", args: { id: "t6" } });
    const usage = limitsUsage(store);
    // Read from the last op counted on: the two new ones past it, and nothing before.
    expect(asked).toEqual([4]);
    expect(usage.tailBytes).toBe(whole(store));
    expect(usage.tailOps).toBe(7);
  });

  it("is counted again once the log is compacted or cut back", () => {
    const store = aStore();
    for (let n = 0; n < 6; n++) store.apply({ name: "add", args: { id: `t${n}` } });
    expect(limitsUsage(store).tailBytes).toBe(whole(store));
    const checkpoint = store.checkpoint({ seq: 3 });
    expect(checkpoint).toBeDefined();
    store.compact(checkpoint!);
    expect(store.log.horizon).toBe(3);
    const after = limitsUsage(store);
    expect(after.tailBytes).toBe(whole(store));
    expect(after.tailOps).toBe(3);
    store.log.truncate(5);
    store.apply({ name: "add", args: { id: "again" } });
    expect(limitsUsage(store).tailBytes).toBe(whole(store));
  });
});
