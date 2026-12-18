import type { HeldIn, Membership, Sight, SightReachedFrom, SightTest, SightWhileCredential } from "@graview/core";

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

/** A sight's name no sight has: what a `seenBy` the studio cannot read becomes, so it counts no record. */
const UNREADABLE_NAME = "unreadable";

/** A `reachedFrom` that reaches nothing: what one the studio cannot read becomes, never none, which would show the whole kind. */
const REACHES_NOTHING: SightReachedFrom = { kind: "", relation: "", seenBy: [UNREADABLE_NAME] };

/** A sight's `reachedFrom` read back from the studio's JSON of it. */
function reachedFromOf(said: string): SightReachedFrom {
  try {
    const value = JSON.parse(said) as { kind?: unknown; relation?: unknown; seenBy?: unknown; credential?: unknown } | null;
    if (value && typeof value === "object" && typeof value.kind === "string" && typeof value.relation === "string" && (value.seenBy === undefined || (Array.isArray(value.seenBy) && value.seenBy.every((one) => typeof one === "string"))) && (value.credential === undefined || value.credential === true))
      return { kind: value.kind, relation: value.relation, ...(value.seenBy !== undefined ? { seenBy: [...(value.seenBy as string[])] } : {}), ...(value.credential === true ? { credential: true as const } : {}) };
  } catch {
    // Unreadable: judged as reaching nothing.
  }
  return REACHES_NOTHING;
}

/** A `whileCredential` held for nothing: what one the studio cannot read becomes, never none, which would hold the sight for every seat. */
const HOLDS_FOR_NOTHING: SightWhileCredential = { kind: "", seenBy: [UNREADABLE_NAME] };

/** A sight's `whileCredential` read back from the studio's JSON of it (Graview HQ feature:f-principal-names-its-grant). */
function whileCredentialOf(said: string): SightWhileCredential {
  try {
    const value = JSON.parse(said) as { kind?: unknown; seenBy?: unknown } | null;
    if (value && typeof value === "object" && Object.keys(value).every((key) => key === "kind" || key === "seenBy") && typeof value.kind === "string" && (value.seenBy === undefined || (Array.isArray(value.seenBy) && value.seenBy.every((one) => typeof one === "string"))))
      return { kind: value.kind, ...(value.seenBy !== undefined ? { seenBy: [...(value.seenBy as string[])] } : {}) };
  } catch {
    // Unreadable: held for nothing.
  }
  return HOLDS_FOR_NOTHING;
}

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
  if (typeof sight.follows === "string") out["follows"] = sight.follows;
  else if (sight.follows) {
    // Said with the sights it is seen by (Graview HQ feature:f-sights-say-a-control-plane): the relation where a person edits it, the names beside it.
    out["follows"] = sight.follows.relation;
    out["followsSeenBy"] = [...sight.follows.seenBy];
  }
  if (sight.reachedFrom) out["reachedFrom"] = JSON.stringify(sight.reachedFrom);
  if (sight.mine) out["mine"] = sight.mine;
  if (sight.heldIn) out["heldIn"] = JSON.stringify(sight.heldIn);
  // The credential the seat came in on (Graview HQ feature:f-principal-names-its-grant).
  if (sight.credential === true) out["credential"] = true;
  if (sight.whileCredential) out["whileCredential"] = JSON.stringify(sight.whileCredential);
  if (sight.name) out["name"] = sight.name;
  if (sight.description) out["sightDescription"] = sight.description;
  if (sight.notes) out["notes"] = sight.notes;
  return out;
}

/** The sight's held parts read back from its node: what `sightHeldFields` wrote. */
export function sightHeld(node: Held): Pick<Sight, "where" | "unless" | "follows" | "reachedFrom" | "mine" | "heldIn" | "credential" | "whileCredential" | "name" | "description" | "notes"> {
  const out: { -readonly [K in "where" | "unless" | "follows" | "reachedFrom" | "mine" | "heldIn" | "credential" | "whileCredential" | "name" | "description" | "notes"]?: Sight[K] } = {};
  for (const key of ["where", "unless"] as const) {
    const field = str(node, `${key}Field`);
    const is = node[`${key}Is`];
    // Both the fields a person edits and the tests kept whole: every one of them, so an edit in the studio narrows a sight and never loses a test.
    const tests: SightTest[] = [...(field && Array.isArray(is) ? [{ field, is: [...(is as (string | number | boolean)[])] }] : []), ...parsed(str(node, `${key}Tests`))];
    if (tests.length === 1) out[key] = tests[0]!;
    else if (tests.length > 1) out[key] = tests;
  }
  const seenBy = node["followsSeenBy"];
  // The names kept beside it, every one a string: anything else is a name no sight has, which shows nothing — never a bare follows, which would show more.
  // The names kept with no relation beside them: it follows nothing it can name, and shows nothing.
  if (!str(node, "follows") && seenBy !== undefined) out.follows = { relation: "", seenBy: [UNREADABLE_NAME] };
  else if (str(node, "follows")) out.follows = seenBy === undefined ? str(node, "follows")! : { relation: str(node, "follows")!, seenBy: Array.isArray(seenBy) && seenBy.every((one) => typeof one === "string") ? [...(seenBy as string[])] : [UNREADABLE_NAME] };
  if (str(node, "reachedFrom") !== undefined) out.reachedFrom = reachedFromOf(str(node, "reachedFrom")!);
  if (str(node, "mine")) out.mine = str(node, "mine")!;
  if (str(node, "heldIn") !== undefined) out.heldIn = heldInOf(str(node, "heldIn"));
  if (node["credential"] === true) out.credential = true;
  if (str(node, "whileCredential") !== undefined) out.whileCredential = whileCredentialOf(str(node, "whileCredential")!);
  if (str(node, "name")) out.name = str(node, "name")!;
  if (str(node, "sightDescription")) out.description = str(node, "sightDescription")!;
  if (str(node, "notes")) out.notes = str(node, "notes")!;
  return out;
}

/** A role held in a record that no membership holds: what JSON the studio cannot read as one is taken for, so it shows nothing and gives nothing, never everything. */
const HELD_BY_NOBODY: HeldIn = { as: [] };

/**
 * A `heldIn` read back from the JSON the studio keeps it as, on a sight's
 * node or a grant's (Graview HQ feature:f-sights-say-a-control-plane).
 * JSON that does not parse, or is no `heldIn`, is read as one nobody holds
 * — never as none, which would show the whole kind or run on every record.
 */
export function heldInOf(said: string | undefined): HeldIn {
  if (said === undefined) return HELD_BY_NOBODY;
  try {
    const value = JSON.parse(said) as unknown;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      const { through, as, by, ...rest } = value as Record<string, unknown>;
      const strings = (one: unknown) => Array.isArray(one) && one.every((role) => typeof role === "string");
      if (Object.keys(rest).length === 0 && (through === undefined || typeof through === "string") && (by === undefined || typeof by === "string") && (as === undefined || strings(as)))
        return { ...(through !== undefined ? { through: through as string } : {}), ...(as !== undefined ? { as: [...(as as string[])] } : {}), ...(by !== undefined ? { by: by as string } : {}) };
    }
  } catch {
    // Unreadable: held by nobody.
  }
  return HELD_BY_NOBODY;
}

/** A kind's membership read back from the JSON the studio keeps it as; unreadable, none, so a role held in its records is held by nobody. */
export function membershipOf(kind: string, said: string | undefined): Membership | undefined {
  if (said === undefined) return undefined;
  try {
    const value = JSON.parse(said) as Record<string, unknown> | null;
    if (value && typeof value["of"] === "string" && typeof value["person"] === "string" && (value["role"] === undefined || typeof value["role"] === "string"))
      return { kind, of: value["of"], person: value["person"], ...(typeof value["role"] === "string" ? { role: value["role"] } : {}) };
  } catch {
    // Unreadable: none.
  }
  return undefined;
}

/** A kind's membership as the studio keeps it on the kind's node: whole, as JSON. */
export const membershipFields = (membership: Membership | undefined): Record<string, unknown> => {
  if (!membership) return {};
  const { kind: _kind, ...said } = membership;
  return { membership: JSON.stringify(said) };
};
