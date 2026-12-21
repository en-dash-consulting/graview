import { z } from "zod";
import { createSchema, defineNode, type Operation } from "../../src/index.js";

/**
 * A LARGE APP'S LOG, written as ops rather than applied one act at a time
 * (which would time the acts, not the fold): `records` records with a
 * 200-byte note added a thousand to an op, then `patches` ops that each
 * change one record's note, one gesture each.
 */
const item = defineNode("item", { fields: z.object({ name: z.string(), note: z.string() }), plural: "Items" });
export const largeSchema = createSchema([item]);

const author = { kind: "human", id: "pat", name: "Pat" } as const;
const at = (seq: number) => new Date(Date.UTC(2026, 0, 1) + seq * 1000).toISOString();

export function largeLog(records: number, patches: number): Operation[] {
  const ops: Operation[] = [];
  const op = (primitives: Operation["primitives"], writes: string[]): Operation => {
    const seq = ops.length;
    return { id: `op-${seq}`, seq, batch: `b-${seq}`, author, intent: "Change", mutation: null, primitives, reads: [], writes, at: at(seq) };
  };
  for (let from = 0; from < records; from += 1000) {
    const ids = Array.from({ length: Math.min(1000, records - from) }, (_, k) => `i${from + k}`);
    ops.push(op(ids.map((id) => ({ op: "add-node", node: { id, kind: "item", name: `Item ${id.slice(1)}`, note: "n".repeat(200) } as never })), ids));
  }
  for (let k = 0; k < patches; k++) {
    const id = `i${(k * 7919) % records}`;
    ops.push(op([{ op: "patch-node", id, before: {}, after: { note: `${k}`.padEnd(200, "x") } }], [id]));
  }
  return ops;
}

// The reference: script work like a fold — objects made, kept in a map and read back — so a busy machine slows both alike.
const REFERENCE_MS = 30;
export function machineFactor(): number {
  const began = performance.now();
  const kept = new Map<string, { id: string; n: number }>();
  for (let i = 0; i < 200_000; i++) kept.set(`k${i % 50_000}`, { id: `k${i}`, n: i });
  let sum = 0;
  for (const value of kept.values()) sum += value.n;
  if (sum < 0) throw new Error("unreachable");
  return Math.max(1, (performance.now() - began) / REFERENCE_MS);
}

/** The best of `runs` timings of `work` (or of the part of it whose milliseconds it returns), each against the machine's factor measured beside it. */
export function bestOf(runs: number, work: () => number | void): { ms: number; factor: number; said: string } {
  let best = { ms: Infinity, factor: 1 };
  const said: string[] = [];
  for (let run = 0; run < runs; run++) {
    const factor = machineFactor();
    const began = performance.now();
    const timed = work();
    const ms = typeof timed === "number" ? timed : performance.now() - began;
    said.push(`${ms.toFixed(0)} ms at ${factor.toFixed(2)}x`);
    if (ms / factor < best.ms / best.factor) best = { ms, factor };
  }
  return { ...best, said: said.join(", ") };
}
