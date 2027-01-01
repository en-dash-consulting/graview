import { typedFieldOf } from "./typed-field-of.js";
import type { TypedField } from "./typed-fields.js";
import type { AmountMark } from "./amount-mark.js";

/*
 * WHAT A KIND'S FIELD HOLDS WHERE IT IS A PHONE, A PLACE OR A DURATION, read
 * apart from how it is said (`field-words.ts`): the one part a page's places
 * read as it first draws, so the rest of the words are fetched with the face
 * that says them (`@graview/core/words`).
 */
export type Readable = { readonly fields?: unknown; readonly computed?: unknown };
const shapeOf = (definition: Readable | undefined): Record<string, unknown> => (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
const ownField = (definition: Readable | undefined, key: string): TypedField | undefined => {
  const shape = shapeOf(definition);
  return Object.hasOwn(shape, key) ? typedFieldOf(shape[key]) : undefined;
};

/*
 * A COMPUTED FIELD THAT WORKS OUT A LENGTH OF TIME says so: `as:
 * "duration"` on its declaration, which a document's compile writes for each
 * one it reads as a sum of durations from the parsed expression
 * (`document/durations.ts`) and a TypeScript declaration says itself. A face
 * reads that and nothing of the expression's words.
 */
type WorkedOut = { readonly as?: string; readonly format?: string; readonly unit?: string; readonly hidden?: boolean; readonly amount?: AmountMark };
export const workedOut = (definition: Readable | undefined, key: string): WorkedOut | undefined => {
  const computed = definition?.computed as Record<string, string | WorkedOut> | undefined;
  const entry = computed && Object.hasOwn(computed, key) ? computed[key] : undefined;
  return typeof entry === "object" ? entry : undefined;
};
const workedOutAs = (definition: Readable, key: string): unknown => {
  const entry = workedOut(definition, key);
  return entry?.as ?? (entry?.format === "duration" ? "duration" : undefined);
};

/** What a kind's field holds where it is a phone, a place or a duration: a stored field's mark, or a computed field that works out a length of time. */
export function fieldSays(definition: Readable | undefined, key: string): TypedField | undefined {
  return ownField(definition, key) ?? (definition && workedOutAs(definition, key) === "duration" ? "duration" : undefined);
}
