import type { Sight, SightTest } from "@graview/core";

/** A node as the studio keeps it: a record of its own fields. */
type Held = { readonly [key: string]: unknown };

const str = (node: Held, key: string): string | undefined => (typeof node[key] === "string" ? (node[key] as string) : undefined);

/** One test that says what a field holds, alone: what the studio's own fields keep (`whereField`, `whereIs`). */
const oneIs = (tests: Sight["where"]): Extract<SightTest, { is: unknown }> | undefined =>
  tests !== undefined && !Array.isArray(tests) && "is" in (tests as SightTest) ? (tests as Extract<SightTest, { is: unknown }>) : undefined;

/**
 * Tests read back from the studio's JSON of them. Anything else — JSON
 * that does not parse, or is no test — is read as a test no sight can
 * judge, which shows nothing and keeps everything back (and which the
 * declaration's check refuses), never as no test at all, which would show
 * the whole kind.
 */
const parsed = (said: string | undefined): readonly SightTest[] => {
  if (said === undefined) return [];
  try {
    const value = JSON.parse(said) as unknown;
    const tests = Array.isArray(value) ? value : [value];
    if (tests.length > 0 && tests.every((one) => one !== null && typeof one === "object" && !Array.isArray(one) && typeof (one as { field?: unknown }).field === "string")) return tests as SightTest[];
  } catch {
    // Unreadable: judged as a test that cannot be.
  }
  return [UNREADABLE];
};

/** A test of neither `is`, `empty`, `after` nor `before`: one no sight can judge. */
const UNREADABLE = { field: "whereTests" } as unknown as SightTest;

/**
 * WHAT A SIGHT ASKS OF WHAT A RECORD HOLDS, AND WHAT IT IS CALLED, as the
 * studio keeps them on the sight's node (Graview HQ
 * feature:f-sight-follows-record-state, f-sights-say-a-control-plane): one
 * test of a field's values in the fields a person edits, anything else —
 * a list, `empty`, a time — whole, as written (`whereTests`), so a sight
 * the studio cannot edit is carried through it unchanged.
 */
export function sightHeldFields(sight: Sight): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ["where", "unless"] as const) {
    const tests = sight[key];
    if (tests === undefined) continue;
    const one = oneIs(tests);
    if (one) {
      out[`${key}Field`] = one.field;
      out[`${key}Is`] = [...one.is];
    } else out[`${key}Tests`] = JSON.stringify(tests);
  }
  if (sight.follows) out["follows"] = sight.follows;
  if (sight.mine) out["mine"] = sight.mine;
  if (sight.name) out["name"] = sight.name;
  if (sight.description) out["sightDescription"] = sight.description;
  if (sight.notes) out["notes"] = sight.notes;
  return out;
}

/** The sight's held parts read back from its node: what `sightHeldFields` wrote. */
export function sightHeld(node: Held): Pick<Sight, "where" | "unless" | "follows" | "mine" | "name" | "description" | "notes"> {
  const out: { -readonly [K in "where" | "unless" | "follows" | "mine" | "name" | "description" | "notes"]?: Sight[K] } = {};
  for (const key of ["where", "unless"] as const) {
    const field = str(node, `${key}Field`);
    const is = node[`${key}Is`];
    // Both the fields a person edits and the tests kept whole: every one of them, so an edit in the studio narrows a sight and never loses a test.
    const tests: SightTest[] = [...(field && Array.isArray(is) ? [{ field, is: [...(is as (string | number | boolean)[])] }] : []), ...parsed(str(node, `${key}Tests`))];
    if (tests.length === 1) out[key] = tests[0]!;
    else if (tests.length > 1) out[key] = tests;
  }
  if (str(node, "follows")) out.follows = str(node, "follows")!;
  if (str(node, "mine")) out.mine = str(node, "mine")!;
  if (str(node, "name")) out.name = str(node, "name")!;
  if (str(node, "sightDescription")) out.description = str(node, "sightDescription")!;
  if (str(node, "notes")) out.notes = str(node, "notes")!;
  return out;
}
