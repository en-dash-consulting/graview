import type { Primitive } from "../graph/primitives.js";
import type { MutationCall } from "../mutations/types.js";
import { LONG_TEXT } from "../text/long-text.js";
import type { Operation } from "./types.js";

/**
 * AN ACT'S LONG TEXT IS KEPT ONCE (Graview HQ
 * feature:f-long-text-edit-keeps-the-change). An op keeps the call that
 * made it, and the call of an act that rewrote a long text field carried
 * the whole new text — kept a third time beside the value before and the
 * value after. Where the op keeps that write as a splice, the argument is
 * kept as `WRITTEN`, the field's name and the text's hash instead: what the op left in that
 * field, which its splice and the record say. Nothing that reads a kept
 * call needs the text (undo judges who may take it back by the act and its
 * subject; history, provenance and a seat's sight read the primitives);
 * the one that does is a client putting its own pending change on top of
 * what the server said, and it reads the call it made, `callOf`.
 */
export const WRITTEN = "\u0000graview:written:";

/** The field a kept argument stands for — what the op left in it — or undefined for an argument kept as it was given. */
export function writtenField(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith(WRITTEN)) return undefined;
  const end = value.indexOf("\u0000", WRITTEN.length);
  return value.slice(WRITTEN.length, end < 0 ? undefined : end);
}

/** A 53-bit hash of a text, in base 36 (cyrb53): what a kept argument says of the text it stands for. */
function hashOf(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** An argument as a kept call keeps it, for an argument of long text a splice wrote into `field`: the field, and the text's hash. */
const writtenAs = (field: string, text: string) => `${WRITTEN}${field}\u0000${hashOf(text)}`;

/**
 * AN ARGUMENT AS WHAT IT MEANS, kept or given: long text, whole or kept as
 * `WRITTEN`, as its hash; anything else as it is. So a call given again
 * matches the kept call of an op that wrote the same text, as a person's
 * decline of it is matched (`meaningKey`).
 */
export function argumentMeaning(value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (value.startsWith(WRITTEN)) {
    const end = value.indexOf("\u0000", WRITTEN.length);
    return end < 0 ? value : `${WRITTEN}${value.slice(end + 1)}`;
  }
  return value.length >= LONG_TEXT ? `${WRITTEN}${hashOf(value)}` : value;
}

/** The calls of ops this copy of the store made, as their caller gave them, where the op keeps less (`keptCall`). */
const GIVEN = new WeakMap<object, MutationCall>();

/**
 * The call as an op keeps it: each argument of long text that one splice
 * among `primitives` wrote, in a field no other of them writes, kept as
 * `WRITTEN` and that field. `textOf` reads what the field holds once the
 * primitives are made.
 */
export function keptCall(call: MutationCall, primitives: readonly Primitive[], textOf: (id: string, field: string) => unknown): MutationCall {
  let args: Record<string, unknown> | undefined;
  for (const [name, value] of Object.entries(call.args)) {
    if (typeof value !== "string" || value.length < LONG_TEXT) continue;
    const field = splicedTo(primitives, value, textOf);
    if (field === undefined) continue;
    (args ??= { ...call.args })[name] = writtenAs(field, value);
  }
  return args ? { ...call, args } : call;
}

/** The one field a splice among these primitives left holding `value`, when no other primitive writes a field of that name. */
function splicedTo(primitives: readonly Primitive[], value: string, textOf: (id: string, field: string) => unknown): string | undefined {
  let found: { id: string; field: string } | undefined;
  for (const one of primitives) {
    if (one.op !== "splice-text" || textOf(one.id, one.field) !== value) continue;
    if (found && (found.id !== one.id || found.field !== one.field)) return undefined;
    found = { id: one.id, field: one.field };
  }
  if (!found) return undefined;
  const { id, field } = found;
  const elsewhere = primitives.some((one) =>
    one.op === "splice-text" ? one.field === field && one.id !== id : one.op === "patch-node" ? Object.hasOwn(one.after, field) : one.op === "add-node" ? Object.hasOwn(one.node, field) : false,
  );
  return elsewhere ? undefined : field;
}

/** Remembers the call an op was made from, as its caller gave it, when the op keeps less. */
export function rememberCall(op: Operation, given: MutationCall): void {
  if (op.mutation !== given) GIVEN.set(op, given);
}

/**
 * THE CALL AN OP WAS MADE FROM, as its caller gave it: for an op this copy
 * of the store made, the call it was given; for any other, the call it
 * keeps, unless that keeps an argument as `WRITTEN` — then undefined, since
 * the text is in the log and not in the call.
 */
export function callOf(op: Pick<Operation, "mutation">): MutationCall | undefined {
  const given = GIVEN.get(op);
  if (given) return given;
  const kept = op.mutation;
  if (!kept) return undefined;
  return Object.values(kept.args ?? {}).some((value) => writtenField(value) !== undefined) ? undefined : kept;
}
