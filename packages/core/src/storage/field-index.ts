import { isTouchedField } from "../graph/touched.js";
import { SIGHT_CONDITIONS } from "../permissions/conditions/index.js";
import { testsOf } from "../permissions/conditions/types.js";
import type { Policy, Sight } from "../permissions/types.js";
import { keptText, MOST_KEPT_TEXT, relationWithin, uniqueFieldsOf } from "../unique.js";
import type { IndexedValue } from "./layouts.js";

/*
 * F, THE FIELD INDEX, AS A `where` SIGHT LEADS WITH IT (docs/larger-apps.md,
 * D3, D10 and D11). Every field a sight's `where` tests with `is` is indexed
 * on the kinds the sight names, implicitly: a seat whose sight is such a
 * `where` reads its page from the index entries of the values it may see,
 * and counts them from the index's count per value, not from the kind.
 * Every field a kind holds `unique` is indexed too: an act's check that no
 * other record holds its value is one read of the values that fold alike.
 *
 * Which values are kept, and how a text is keyed, is said here once, so the
 * choice can change in one place.
 */

/** The longest text F keeps as a value, as written and in its compatibility form, so a key stays a few kilobytes. A longer one is not indexed, and a `where` that tests for one is not led by F; a `unique` field holds none (`unique.ts`). */
export const MOST_INDEXED_TEXT = MOST_KEPT_TEXT;

/**
 * A FIELD'S VALUE AS F KEYS IT, or undefined for one it does not keep.
 *
 * - **Text** by its fold, then as written (P2): case, marks and runs of
 *   spaces folded first (`foldBytes`), so a range by the fold keeps `"File"`
 *   and `"file"` together, then by code point, so each text as written is a
 *   value of its own. `is` compares the text as written, and so does a read of one value.
 * - **A number** by value; **a boolean** as one byte (false, then true);
 *   **null** as itself.
 * - **Nothing else**: a list, an object, a text longer than
 *   `MOST_INDEXED_TEXT` (or whose compatibility form is twice that) or one no
 *   UTF-8 can hold. None of them equals a value
 *   a `where` can be led by, so a record that holds one is in no entry a
 *   led read needs.
 */
export function indexedPart(value: unknown): IndexedValue | undefined {
  if (value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") return keptText(value) ? { folded: value } : undefined;
  return undefined;
}

/** A field a sight may test that F does not keep: the id, the stamps the store writes after an op's own writes, and the framework's own `$` fields. */
const notIndexed = (field: unknown): boolean => typeof field !== "string" || field === "id" || field.startsWith("$") || isTouchedField(field);

/** The test a sight's `where` is led by: its first `is` test whose every value F keeps. */
export interface LeadingTest {
  readonly field: string;
  readonly values: readonly IndexedValue[];
}

/**
 * THE `where` TEST F LEADS A SIGHT WITH, or undefined where it has none.
 * Every record the sight shows meets every one of its `where` tests, so it
 * holds one of this test's values: the entries of those values hold every
 * record the sight shows, and each is judged by the whole sight after.
 */
export function leadingTest(sight: Sight): LeadingTest | undefined {
  for (const test of testsOf(sight.where)) {
    if (!("is" in test) || !Array.isArray(test.is) || notIndexed(test.field)) continue;
    const values = test.is.map(indexedPart);
    if (values.some((value) => value === undefined)) continue;
    return { field: test.field, values: values as IndexedValue[] };
  }
  return undefined;
}

/**
 * WHETHER A SIGHT SHOWS EXACTLY THE RECORDS ITS ONE `where` TEST NAMES: one
 * `is` test, nothing kept back, no other condition. Then F's count of each
 * value is the sight's count, less what the seat lens withholds.
 */
export function onlyWhere(sight: Sight): boolean {
  return testsOf(sight.where).length === 1 && testsOf(sight.unless).length === 0 && leadingTest(sight) !== undefined && SIGHT_CONDITIONS.every((condition) => condition.name === "field" || !condition.carried(sight));
}

/**
 * A FIELD HELD UNIQUE WITHIN A RELATION, AS F KEEPS IT BY SCOPE: beside the
 * field's own entries, one under this name for each record the holder links
 * to through the relation (or one under none, where it links to none), the
 * scope before the value, so who holds a value in one scope is one read
 * however many other scopes hold it. The field and the relation are joined
 * by a character no name holds.
 */
export const scopedField = (field: string, relation: string): string => `${field}\u0000${relation}`;

/** The field and the relation a name F keeps by scope says, or undefined for a field's own name. */
export function scopedOf(name: string): { readonly field: string; readonly relation: string } | undefined {
  const at = name.indexOf("\u0000");
  return at < 0 ? undefined : { field: name.slice(0, at), relation: name.slice(at + 1) };
}

/**
 * The fields F keeps for each kind, in name order: every field a sight's
 * `where` leads with, on each kind it names, and every field a kind holds
 * `unique` (`unique.ts`), whose check is one read of F; and a field held
 * within a relation once more by scope (`scopedField`).
 */
export function indexedFields(policy: Pick<Policy, "sees"> | undefined, schema?: { readonly kinds: readonly string[]; tryDefinition(kind: string): { readonly unique?: Readonly<Record<string, unknown>> } | undefined }): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, Set<string>>();
  for (const sight of policy?.sees ?? []) {
    const test = leadingTest(sight);
    if (!test) continue;
    for (const kind of sight.kinds) out.set(kind, (out.get(kind) ?? new Set()).add(test.field));
  }
  for (const kind of schema?.kinds ?? [])
    for (const { field, within } of uniqueFieldsOf(schema!.tryDefinition(kind))) {
      const fields = out.get(kind) ?? new Set();
      fields.add(field);
      const relation = relationWithin(within);
      if (relation !== undefined) fields.add(scopedField(field, relation));
      out.set(kind, fields);
    }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([kind, fields]) => [kind, [...fields].sort()]));
}
