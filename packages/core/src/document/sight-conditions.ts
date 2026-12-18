import { isTouchedField } from "../graph/touched.js";
import { listed } from "../capital.js";
import { nounWords, peopleKinds, pluralWords } from "./policy-words.js";
import type { GraviewDocument } from "./schema.js";
import { testsOf } from "../permissions/conditions/types.js";
import { offsetOf } from "../permissions/conditions/time.js";
import type { SightConditionName } from "../permissions/conditions/types.js";
import { followsOf } from "../permissions/conditions/follows.js";

/*
 * WHAT A SIGHT ASKS OF WHAT A RECORD HOLDS, JUDGED AGAINST THE KINDS IT
 * SHOWS (Graview HQ feature:f-sight-follows-record-state). One judgment,
 * read by the compile (`graview check`) and by `add-sight`, so the two
 * never refuse different things:
 *
 *   - `where` and `unless` name a field every kind the sight shows has,
 *     and values that field can hold — a misspelled field hides every
 *     record by `where` and keeps none back by `unless` (`sight-field`);
 *   - `follows` names a relation every kind the sight shows declares,
 *     to a kind of this app other than its own (`sight-follows-no-relation`);
 *   - `mine` names a relation every kind the sight shows declares to the
 *     people who sign in (`sight-mine-misses-people`);
 *   - a test of the clock (`after`, `before`) reads a date and time, or a
 *     date for `today` (`sight-time-on-a-non-time-field`), by an offset a
 *     sight can read (`sight-time-bad-offset`);
 *   - `heldIn` reads a membership kind that is of the record judged, or of
 *     the one its relation `through` names (`sight-held-in-no-membership`),
 *     one hop and no further (`sight-held-in-two-hops`), naming roles its
 *     role field can hold (`sight-held-in-unknown-role`), one membership
 *     kind of two said by `by` (`membership-ambiguous`);
 *   - and, a warning, `empty` on a field a record cannot be without
 *     (`sight-empty-on-a-required-field`): it is never empty;
 *   - `reachedFrom` names a kind of this app, other than one the sight
 *     shows (`sight-reached-from-self`), whose relation of that name names
 *     every kind the sight shows (`sight-reached-from-no-relation`);
 *   - a `seenBy`, in `follows` or `reachedFrom`, names sights the policy
 *     has (`sight-seen-by-unknown`) that show the kind of the record it
 *     reads (`sight-seen-by-wrong-kind`);
 *   - `credential`, `reachedFrom.credential` and `whileCredential` ask of
 *     a kind the app says a request is let in by (`credential: true` on
 *     the kind; `sight-credential-not-a-credential`), and a
 *     `whileCredential`'s `seenBy` names sights that show it;
 *   - and, a note, a bare `follows` whose record the same roles see by
 *     sights that ask different things of it (`follows-inherits-every-sight`):
 *     the record counts however it is seen, the widest of them included.
 *
 * Each problem says the edit that fixes it. One judgment for each
 * condition the registry holds (`SIGHT_CONDITIONS`), so a condition added
 * there cannot go unchecked here (`CHECKS`).
 */

type Kinds = GraviewDocument["kinds"];
type Sight = NonNullable<NonNullable<GraviewDocument["policy"]>["sees"]>[number];

export interface SightConditionProblem {
  readonly code:
    | "sight-field"
    | "sight-follows-no-relation"
    | "sight-mine-misses-people"
    | "people-unsaid"
    | "sight-time-on-a-non-time-field"
    | "sight-time-bad-offset"
    | "sight-empty-on-a-required-field"
    | "sight-seen-by-unknown"
    | "sight-seen-by-wrong-kind"
    | "sight-reached-from-no-relation"
    | "sight-reached-from-self"
    | "follows-inherits-every-sight"
    | "sight-credential-not-a-credential"
    | HeldInCode;
  /** A warning or a note rides along with the change; anything else refuses it. */
  readonly severity?: "warning" | "note";
  /** Where in the sight: `where.field`, `follows`. */
  readonly key: string;
  readonly message: string;
  readonly fix: string;
}

const json = (value: unknown): string => JSON.stringify(value).replace(/":/g, '": ').replace(/,"/g, ', "');

/** The type a field holds, as `add-field` says it, for a value a condition names. */
const typeOf = (value: unknown): string => (typeof value === "boolean" ? "boolean" : typeof value === "number" ? "number" : "string");

/** Whether a field of this spec can hold the value. */
function holds(spec: Kinds[string]["fields"][string], value: unknown): boolean {
  switch (spec.type) {
    case "boolean":
      return typeof value === "boolean";
    case "number":
    case "integer":
    case "duration":
      return typeof value === "number";
    case "enum":
      return typeof value === "string" && (spec.options ?? []).includes(value);
    case "list":
    case "image":
    case "video":
    case "file":
    case "place":
      return false;
    default:
      return typeof value === "string";
  }
}

/**
 * What one sight asks that its kinds cannot give. `sees` is the policy's
 * every sight, the one judged among them: what a `seenBy` is read against.
 */
export function sightConditionProblems(kinds: Kinds, sight: Sight, sees: readonly Sight[] = [sight]): SightConditionProblem[] {
  const out: SightConditionProblem[] = [];
  for (const name of Object.keys(CHECKS) as SightConditionName[]) out.push(...CHECKS[name](kinds, sight, sees));
  return out;
}

/** The kinds a sight shows that the document declares. */
const shownBy = (kinds: Kinds, sight: Sight): string[] => sight.kinds.filter((kind) => kinds[kind] !== undefined);

/** A field a test reads that a kind the sight shows does not have. */
function missingField(kinds: Kinds, kind: string, key: "where" | "unless", path: string, field: string, type: string): SightConditionProblem {
  const fields = Object.keys(kinds[kind]!.fields);
  return {
    code: "sight-field",
    key: `${path}.field`,
    message: `"${field}" is not a field of ${pluralWords(kinds, kind)}, so ${key === "where" ? `the sight shows no ${nounWords(kinds, kind)} at all` : `it keeps no ${nounWords(kinds, kind)} back`}`,
    fix: `name one of ${listed(fields, "or")}, or add it first in the same change: ${json({ op: "add-field", kind, field, type })}`,
  };
}

/**
 * WHAT EACH CONDITION OF THE REGISTRY ASKS OF THE DOCUMENT: one judgment a
 * condition, keyed by its name, so a condition the registry holds and
 * this does not fails to compile.
 */
const CHECKS: { readonly [K in SightConditionName]: (kinds: Kinds, sight: Sight, sees: readonly Sight[]) => SightConditionProblem[] } = {
  field(kinds, sight) {
    const out: SightConditionProblem[] = [];
    const shown = shownBy(kinds, sight);
  for (const key of ["where", "unless"] as const) {
    for (const [at, test] of testsOf(sight[key]).entries()) {
      if (!("is" in test)) continue;
      const { field, is } = test;
      const path = Array.isArray(sight[key]) ? `${key}.${at}` : key;
      if (isTouchedField(field)) continue;
      for (const kind of shown) {
        const spec = kinds[kind]!.fields[field];
        if (!spec) {
          out.push(missingField(kinds, kind, key, path, field, typeOf(is[0])));
          continue;
        }
        const odd = is.filter((value) => !holds(spec, value));
        if (odd.length > 0) {
          const can = spec.type === "enum" ? `one of its options, ${listed((spec.options ?? []).map((one) => `"${one}"`), "or")}` : spec.type === "boolean" ? "true or false" : `a ${spec.type}`;
          out.push({
            code: "sight-field",
            key: `${path}.is`,
            message: `${nounWords(kinds, kind)}'s "${field}" never holds ${listed(odd.map((value) => JSON.stringify(value)), "or")}: it holds ${can}`,
            fix: `say ${json({ [key]: { field, is: is.map((value) => (spec.type === "boolean" && typeof value === "string" ? value === "true" : value)) } })}, naming values it holds`,
          });
        }
      }
    }
  }
    for (const key of ["where", "unless"] as const) {
      for (const [at, test] of testsOf(sight[key]).entries()) {
        if (!("empty" in test) || isTouchedField(test.field)) continue;
        const path = Array.isArray(sight[key]) ? `${key}.${at}` : key;
        for (const kind of shown) {
          const spec = kinds[kind]!.fields[test.field];
          if (!spec) out.push(missingField(kinds, kind, key, path, test.field, "string"));
          else if (spec.required === true && test.empty)
            out.push({
              code: "sight-empty-on-a-required-field",
              severity: "warning",
              key: `${path}.empty`,
              message: `${nounWords(kinds, kind)}'s "${test.field}" is required, so it is never empty: ${key === "where" ? `the sight shows no ${nounWords(kinds, kind)}` : `it keeps no ${nounWords(kinds, kind)} back`}`,
              fix: `test a field that may be left empty, or make "${test.field}" optional: ${json({ op: "set-required", kind, field: test.field, required: false })}`,
            });
        }
      }
    }
    return out;
  },
  time(kinds, sight) {
    const out: SightConditionProblem[] = [];
    const shown = shownBy(kinds, sight);
    for (const key of ["where", "unless"] as const) {
      for (const [at, test] of testsOf(sight[key]).entries()) {
        if (!("after" in test) && !("before" in test)) continue;
        const path = Array.isArray(sight[key]) ? `${key}.${at}` : key;
        const which = "after" in test ? "after" : "before";
        const said = "after" in test ? test.after : test.before;
        const offset = offsetOf(said);
        if (offset === undefined) {
          out.push({ code: "sight-time-bad-offset", key: `${path}.${which}`, message: `"${said}" is not a time a sight can read`, fix: 'say "now" or "today", moved by a count of minutes, hours or days: "now+2h", "now-30d", "today+7d" (a day moves only by days)' });
          continue;
        }
        if (isTouchedField(test.field)) continue;
        for (const kind of shown) {
          const spec = kinds[kind]!.fields[test.field];
          if (!spec) {
            out.push(missingField(kinds, kind, key, path, test.field, offset.from === "now" ? "datetime" : "date"));
            continue;
          }
          const fits = offset.from === "now" ? spec.type === "datetime" : spec.type === "date" || spec.type === "datetime";
          if (!fits)
            out.push({
              code: "sight-time-on-a-non-time-field",
              key: `${path}.field`,
              message: `${nounWords(kinds, kind)}'s "${test.field}" is a ${spec.type}, so it holds no time to set beside ${said}: the sight cannot judge it, and shows no ${nounWords(kinds, kind)}`,
              fix: offset.from === "now" ? `test a date and time field against "now", or a date against "today"` : `test a date or a date and time field against "today"`,
            });
        }
      }
    }
    return out;
  },
  follows(kinds, sight, sees) {
    const out: SightConditionProblem[] = [];
    const shown = shownBy(kinds, sight);
    const plural = (kind: string) => pluralWords(kinds, kind);
    const followed = followsOf(sight);
    if (followed !== undefined) {
      const relation = followed.relation;
      const key = typeof sight.follows === "string" ? "follows" : "follows.relation";
      for (const kind of shown) {
        const edge = kinds[kind]!.edges?.[relation];
        const others = Object.entries(kinds[kind]!.edges ?? {}).filter(([, one]) => one.to !== "*" && one.to.every((to) => !to.startsWith("@") && to !== kind)).map(([name]) => name);
        const named = others.length > 0 ? `name one of its relations, ${listed(others, "or")}, or add one` : "add one";
        if (!edge) {
          out.push({ code: "sight-follows-no-relation", key, message: `${plural(kind)} have no relation "${relation}", so the sight has no record to follow`, fix: `${named} first in the same change: ${json({ op: "add-relation", kind, relation, to: "<the kind it follows>", cardinality: "one" })}` });
          continue;
        }
        const to = edge.to === "*" ? ["*"] : edge.to;
        if (to.some((target) => target === "*" || target.startsWith("@") || target === kind)) {
          const why = to.includes(kind) ? `can name another ${nounWords(kinds, kind)}, which a sight cannot follow` : to.includes("*") ? "can name a record of any kind" : "names a record in another app, which is judged there";
          out.push({ code: "sight-follows-no-relation", key, message: `${nounWords(kinds, kind)}'s "${relation}" ${why}`, fix: `${named} to one kind of this app: ${json({ op: "add-relation", kind, relation: "<a new name>", to: "<the kind it follows>", cardinality: "one" })}` });
        }
      }
      // The kinds of the record it follows: what a sight it names must show, and what the others that show it ask.
      const targets = [...new Set(shown.flatMap((kind) => [kinds[kind]!.edges?.[relation]?.to ?? []].flat()))].filter((to) => to !== "*" && !to.startsWith("@") && kinds[to] !== undefined && !sight.kinds.includes(to));
      if (followed.seenBy !== undefined) out.push(...seenByProblems(kinds, sight, sees, followed.seenBy, targets, "follows.seenBy", `the ${listed(targets.map((to) => nounWords(kinds, to)), "or")} "${relation}" names`));
      else out.push(...inheritsEverySight(kinds, sight, sees, relation, targets));
    }
    return out;
  },
  "reached-from"(kinds, sight, sees) {
    const reached = sight.reachedFrom;
    if (reached === undefined) return [];
    const out: SightConditionProblem[] = [];
    const shown = shownBy(kinds, sight);
    const { kind: from, relation } = reached;
    if (kinds[from] === undefined) {
      out.push({ code: "sight-reached-from-no-relation", key: "reachedFrom.kind", message: `"${from}" is not a kind of this app, so no record reaches what the sight shows`, fix: `name one of ${listed(Object.keys(kinds), "or")}` });
      return out;
    }
    if (sight.kinds.includes(from)) {
      out.push({
        code: "sight-reached-from-self",
        key: "reachedFrom.kind",
        message: `the sight shows ${pluralWords(kinds, from)} reached from ${pluralWords(kinds, from)}, and a record reached from its own kind could reach any other: it shows nothing by it`,
        fix: `reach ${listed(sight.kinds.map((kind) => pluralWords(kinds, kind)))} from a kind of another name, or show ${pluralWords(kinds, from)} by a sight of their own`,
      });
      return out;
    }
    const edge = kinds[from]!.edges?.[relation];
    const toShown = Object.entries(kinds[from]!.edges ?? {}).filter(([, one]) => one.to === "*" || shown.every((kind) => one.to.includes(kind))).map(([name]) => name);
    const named = toShown.length > 0 ? `name ${listed(toShown.map((one) => `"${one}"`), "or")}, or add one` : "add one";
    if (!edge) out.push({ code: "sight-reached-from-no-relation", key: "reachedFrom.relation", message: `${pluralWords(kinds, from)} have no relation "${relation}", so no ${nounWords(kinds, from)} reaches what the sight shows`, fix: `${named} first in the same change: ${json({ op: "add-relation", kind: from, relation, to: shown[0] ?? "<the kind it shows>", cardinality: "one" })}` });
    else {
      const to = edge.to === "*" ? undefined : edge.to;
      const missed = to === undefined ? [] : shown.filter((kind) => !to.includes(kind));
      if (missed.length > 0)
        out.push({
          code: "sight-reached-from-no-relation",
          key: "reachedFrom.relation",
          message: `${nounWords(kinds, from)}'s "${relation}" never names ${withA(listed(missed.map((kind) => nounWords(kinds, kind)), "or"))}, so the sight shows no ${listed(missed.map((kind) => nounWords(kinds, kind)), "or")} by it`,
          fix: `${named}, or show ${listed(missed.map((kind) => pluralWords(kinds, kind)))} by a sight of their own`,
        });
    }
    if (reached.seenBy !== undefined) out.push(...seenByProblems(kinds, sight, sees, reached.seenBy, [from], "reachedFrom.seenBy", withA(nounWords(kinds, from))));
    // Reached from the seat's own credential alone: a kind a seat may come in on (Graview HQ feature:f-principal-names-its-grant).
    if (reached.credential === true && kinds[from]!.credential !== true) out.push(notACredential(kinds, [from], "reachedFrom.credential", `so nothing reaches what the sight shows`));
    return out;
  },
  mine(kinds, sight) {
    const out: SightConditionProblem[] = [];
    const shown = shownBy(kinds, sight);
    const plural = (kind: string) => pluralWords(kinds, kind);
    if (sight.mine !== undefined) {
      const relation = sight.mine;
      const people = peopleKinds(kinds)[0];
      if (people === undefined) {
        out.push({ code: "people-unsaid", key: "mine", message: `a sight held to the records "${relation}" joins to the seat reads each person's own record, and no kind is the people who sign in`, fix: json({ op: "set-people", kind: "<the kind whose records are the people>", people: true }) });
      } else {
        for (const kind of shown) {
          const edge = kinds[kind]!.edges?.[relation];
          if (edge && (edge.to === "*" || edge.to.includes(people))) continue;
          const toPeople = Object.entries(kinds[kind]!.edges ?? {}).filter(([, one]) => one.to === "*" || one.to.includes(people)).map(([name]) => name);
          const named = toPeople.length > 0 ? `name ${listed(toPeople.map((one) => `"${one}"`), "or")}, or add one` : "add one";
          out.push({
            code: "sight-mine-misses-people",
            key: "mine",
            message: edge ? `${nounWords(kinds, kind)}'s "${relation}" never names ${withA(nounWords(kinds, people))}, so the sight shows no ${nounWords(kinds, kind)} to anyone` : `${plural(kind)} have no relation "${relation}", so the sight shows no ${nounWords(kinds, kind)} to anyone`,
            fix: `${named} first in the same change: ${json({ op: "add-relation", kind, relation: edge ? "<a new name>" : relation, to: people, cardinality: "one" })}`,
          });
        }
      }
    }
    return out;
  },
  // `via` and `own` are judged where the compile reads a relation to the people kind (`sight-via-misses-people`).
  "via-own": () => [],
  "held-in": (kinds, sight) => (sight.heldIn === undefined ? [] : heldInProblems(kinds, shownBy(kinds, sight), sight.heldIn, "sight")),
  credential(kinds, sight, sees) {
    const out: SightConditionProblem[] = [];
    if (sight.credential === true) {
      const loose = shownBy(kinds, sight).filter((kind) => kinds[kind]!.credential !== true);
      if (loose.length > 0) out.push(notACredential(kinds, loose, "credential", `so the sight shows no ${listed(loose.map((kind) => nounWords(kinds, kind)), "or")} by it`));
    }
    const holding = sight.whileCredential;
    if (holding !== undefined) {
      if (kinds[holding.kind] === undefined) out.push({ code: "sight-credential-not-a-credential", key: "whileCredential.kind", message: `"${holding.kind}" is not a kind of this app, so no seat's credential is one and the sight shows nothing`, fix: credentialFix(kinds) });
      else if (kinds[holding.kind]!.credential !== true) out.push(notACredential(kinds, [holding.kind], "whileCredential.kind", "so no seat's credential is one and the sight shows nothing"));
      else if (holding.seenBy !== undefined) out.push(...seenByProblems(kinds, sight, sees, holding.seenBy, [holding.kind], "whileCredential.seenBy", `the ${nounWords(kinds, holding.kind)} the seat came in on`));
    }
    return out;
  },
};

/** The kinds a seat may come in on: what `credential: true` on a kind says. */
const credentialKinds = (kinds: Kinds): string[] => Object.keys(kinds).filter((kind) => kinds[kind]!.credential === true);

/** How to say a kind is one a seat may come in on. */
const credentialFix = (kinds: Kinds, kind?: string): string => {
  const held = credentialKinds(kinds);
  const say = json({ op: "set-credential", kind: kind ?? "<the kind a request is let in by>", credential: true });
  return held.length > 0 && kind === undefined ? `name ${listed(held.map((one) => `"${one}"`), "or")}, or say which kind is one: ${say}` : `say the kind is one a request is let in by, first in the same change: ${say}`;
};

/**
 * A SIGHT ASKING OF A SEAT'S CREDENTIAL ON A KIND NO SEAT COMES IN ON (Graview
 * HQ feature:f-principal-names-its-grant): a host names a record as a
 * seat's credential only of a kind the app says is one (`credential: true`
 * on the kind), and any other is no credential, so the sight shows nothing.
 */
function notACredential(kinds: Kinds, loose: readonly string[], key: string, so: string): SightConditionProblem {
  return {
    code: "sight-credential-not-a-credential",
    key,
    message: `${listed(loose.map((kind) => pluralWords(kinds, kind)))} are not what a request is let in by, so no seat's credential is one, ${so}`,
    fix: credentialFix(kinds, loose[0]),
  };
}

/** What a `heldIn` may go wrong by, said of a sight or of a grant. */
type HeldInCode = "sight-held-in-no-membership" | "sight-held-in-two-hops" | "sight-held-in-unknown-role" | "grant-held-in-no-membership" | "grant-held-in-two-hops" | "grant-held-in-unknown-role" | "grant-held-in-no-kinds" | "membership-ambiguous";
type HeldIn = NonNullable<Sight["heldIn"]>;

/** A relation of a kind that names one record of one or more kinds of this app: what a membership's `of` and a `heldIn`'s `through` must be. */
function oneLocal(kinds: Kinds, kind: string, relation: string): readonly string[] | undefined {
  const edge = kinds[kind]?.edges?.[relation];
  if (!edge || edge.cardinality !== "one" || edge.to === "*" || edge.to.some((to) => to.startsWith("@") || kinds[to] === undefined)) return undefined;
  return edge.to;
}

/** The membership kinds whose records hold a role in records of this kind. */
export const membershipsOf = (kinds: Kinds, target: string): string[] =>
  Object.keys(kinds).filter((kind) => {
    const membership = kinds[kind]!.membership;
    return membership !== undefined && (oneLocal(kinds, kind, membership.of) ?? []).includes(target);
  });

/**
 * WHAT A `heldIn` ASKS OF THE DOCUMENT (Graview HQ
 * feature:f-sights-say-a-control-plane), of a sight over the kinds it shows
 * or a grant over the kinds it is on: `through`, where said, a relation of
 * one of every one of them, to a kind of this app; a membership kind of
 * each kind it reaches, the one `by` names where two are; and the roles
 * `as` names, values its role field can hold.
 */
export function heldInProblems(kinds: Kinds, judged: readonly string[], heldIn: HeldIn, of: "sight" | "grant"): SightConditionProblem[] {
  const out: SightConditionProblem[] = [];
  const code = <C extends "no-membership" | "two-hops" | "unknown-role">(what: C) => `${of}-held-in-${what}` as const;
  const targets = new Set<string>();
  for (const kind of judged) {
    if (heldIn.through === undefined) {
      targets.add(kind);
      continue;
    }
    const to = oneLocal(kinds, kind, heldIn.through);
    if (to) {
      for (const one of to) targets.add(one);
      continue;
    }
    const ones = Object.entries(kinds[kind]?.edges ?? {}).filter(([relation]) => oneLocal(kinds, kind, relation)).map(([relation]) => relation);
    out.push({
      code: code("two-hops"),
      key: "heldIn.through",
      message: `${nounWords(kinds, kind)}'s "${heldIn.through}" is not a relation that names one record of this app, so there is no one record to hold a role in: a role is read one hop away, and no further`,
      fix: ones.length > 0 ? `name one of its relations of one, ${listed(ones.map((one) => `"${one}"`), "or")}` : `add one first in the same change: ${json({ op: "add-relation", kind, relation: heldIn.through, to: "<the kind the role is held in>", cardinality: "one" })}`,
    });
  }
  const read: string[] = [];
  for (const target of targets) {
    const of_ = membershipsOf(kinds, target);
    if (heldIn.by !== undefined) {
      if (of_.includes(heldIn.by)) read.push(heldIn.by);
      else
        out.push({
          code: code("no-membership"),
          key: "heldIn.by",
          message: kinds[heldIn.by]?.membership ? `${pluralWords(kinds, heldIn.by)} hold no role in ${pluralWords(kinds, target)}` : `"${heldIn.by}" is not a kind whose records say who holds which role`,
          fix: of_.length > 0 ? `name ${listed(of_.map((one) => `"${one}"`), "or")}` : `say which kind does: ${json({ op: "set-membership", kind: "<the joining kind>", membership: { of: "<its relation to the record>", person: "<its relation to the person>", role: "<its role field>" } })}`,
        });
      continue;
    }
    if (of_.length === 0)
      out.push({
        code: code("no-membership"),
        key: "heldIn",
        message: `no kind says who holds which role in ${pluralWords(kinds, target)}, so the ${of} ${of === "sight" ? "shows" : "gives"} nothing`,
        fix: `say which kind does: ${json({ op: "set-membership", kind: "<the joining kind>", membership: { of: "<its relation to the record>", person: "<its relation to the person>", role: "<its role field>" } })}`,
      });
    else if (of_.length > 1)
      out.push({ code: "membership-ambiguous", key: "heldIn", message: `${listed(of_.map((one) => pluralWords(kinds, one)))} each hold roles in ${pluralWords(kinds, target)}, and the ${of} does not say which it reads`, fix: `name one: ${json({ heldIn: { ...heldIn, by: of_[0] } })}` });
    else read.push(of_[0]!);
  }
  for (const membership of new Set(read)) {
    if (heldIn.as === undefined) continue;
    const role = kinds[membership]!.membership!.role;
    const spec = role === undefined ? undefined : kinds[membership]!.fields[role];
    if (spec === undefined) {
      out.push({ code: code("unknown-role"), key: "heldIn.as", message: `${pluralWords(kinds, membership)} hold no role, so none is ${listed(heldIn.as.map((one) => `"${one}"`), "or")}`, fix: `leave "as" out, or say the field that holds the role: ${json({ op: "set-membership", kind: membership, membership: { ...kinds[membership]!.membership!, role: "<its role field>" } })}` });
      continue;
    }
    const odd = spec.type === "enum" ? heldIn.as.filter((one) => !(spec.options ?? []).includes(one)) : [];
    if (odd.length > 0) out.push({ code: code("unknown-role"), key: "heldIn.as", message: `${nounWords(kinds, membership)}'s "${role}" never holds ${listed(odd.map((one) => `"${one}"`), "or")}: it holds one of ${listed((spec.options ?? []).map((one) => `"${one}"`), "or")}`, fix: `name roles it holds: ${json({ as: heldIn.as.filter((one) => !odd.includes(one)) })}` });
  }
  return out;
}

/** A grant's `heldIn`, judged over the kinds it is on: it names them, since a role is held in a record of a kind. */
export function grantHeldInProblems(kinds: Kinds, grant: { readonly kinds?: readonly string[] | "*" | undefined; readonly heldIn?: HeldIn | undefined }): SightConditionProblem[] {
  if (grant.heldIn === undefined) return [];
  if (!Array.isArray(grant.kinds) || grant.kinds.length === 0)
    return [{ code: "grant-held-in-no-kinds", key: "heldIn", message: "a grant held in a record judges the record the act is on, and names no kind that record is of", fix: 'name the kinds it is on in "kinds"' }];
  return heldInProblems(kinds, grant.kinds.filter((kind) => kinds[kind] !== undefined), grant.heldIn, "grant");
}

/** What a kind's `membership` may go wrong by. */
export interface MembershipProblem {
  readonly code: "membership-of-not-one" | "membership-person-misses-people" | "membership-role-not-a-field" | "people-unsaid";
  readonly key: string;
  readonly message: string;
  readonly fix: string;
}

/**
 * WHAT A KIND THAT SAYS WHO HOLDS WHICH ROLE MUST BE (Graview HQ
 * feature:f-sights-say-a-control-plane): its `of` a relation of one to a
 * kind of this app (`membership-of-not-one`), its `person` a relation of one
 * to the people who sign in (`membership-person-misses-people`), and its
 * `role` a text or choice field it has (`membership-role-not-a-field`).
 */
export function membershipProblems(kinds: Kinds, kind: string): MembershipProblem[] {
  const membership = kinds[kind]?.membership;
  if (!membership) return [];
  const out: MembershipProblem[] = [];
  const ones = Object.keys(kinds[kind]!.edges ?? {}).filter((relation) => oneLocal(kinds, kind, relation));
  if (!oneLocal(kinds, kind, membership.of))
    out.push({ code: "membership-of-not-one", key: "membership.of", message: `${nounWords(kinds, kind)}'s "${membership.of}" is not a relation that names one record of this app, so ${withA(nounWords(kinds, kind))} holds a role in nothing`, fix: ones.length > 0 ? `name one of ${listed(ones.map((one) => `"${one}"`), "or")}` : `add it first in the same change: ${json({ op: "add-relation", kind, relation: membership.of, to: "<the kind a role is held in>", cardinality: "one" })}` });
  const people = peopleKinds(kinds)[0];
  if (people === undefined) out.push({ code: "people-unsaid", key: "membership.person", message: `${withA(nounWords(kinds, kind))} names the person who holds a role, and no kind is the people who sign in`, fix: json({ op: "set-people", kind: "<the kind whose records are the people>", people: true }) });
  else {
    const edge = kinds[kind]!.edges?.[membership.person];
    if (!edge || edge.cardinality !== "one" || edge.to === "*" || edge.to.length !== 1 || edge.to[0] !== people)
      out.push({ code: "membership-person-misses-people", key: "membership.person", message: `${nounWords(kinds, kind)}'s "${membership.person}" is not a relation that names one ${nounWords(kinds, people)}, so it names nobody who holds the role`, fix: `add it first in the same change: ${json({ op: "add-relation", kind, relation: edge ? "<a new name>" : membership.person, to: people, cardinality: "one" })}` });
  }
  if (membership.role !== undefined) {
    const spec = kinds[kind]!.fields[membership.role];
    if (!spec || (spec.type !== "enum" && spec.type !== "string"))
      out.push({ code: "membership-role-not-a-field", key: "membership.role", message: spec ? `${nounWords(kinds, kind)}'s "${membership.role}" is a ${spec.type}, and a role is a word` : `"${membership.role}" is not a field of ${pluralWords(kinds, kind)}`, fix: spec ? "name a choice or text field" : `add it first in the same change: ${json({ op: "add-field", kind, field: membership.role, type: "enum", options: ["owner", "member"] })}` });
  }
  return out;
}

const withA = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;

/** The sights a policy has a name for, by name. */
const byName = (sees: readonly Sight[]): Map<string, Sight> => new Map(sees.flatMap((one) => (one.name !== undefined ? [[one.name, one] as const] : [])));

/**
 * WHAT A `seenBy` NAMES (Graview HQ feature:f-sights-say-a-control-plane):
 * sights the policy has, each showing a kind of the record it is read of.
 * A name no sight has, or a sight that shows no such record, counts that
 * record never: the sight shows nothing by it.
 */
function seenByProblems(kinds: Kinds, sight: Sight, sees: readonly Sight[], seenBy: readonly string[], targets: readonly string[], key: string, record: string): SightConditionProblem[] {
  const out: SightConditionProblem[] = [];
  const named = byName(sees);
  const showing = (to: readonly string[]) => [...named.values()].filter((one) => one !== sight && one.kinds.some((kind) => to.includes(kind))).map((one) => `"${one.name}"`);
  seenBy.forEach((name, at) => {
    const one = named.get(name);
    const could = showing(targets);
    if (one === undefined)
      out.push({
        code: "sight-seen-by-unknown",
        key: `${key}.${at}`,
        message: `no sight is called "${name}", so ${record} never counts as seen by it`,
        fix: could.length > 0 ? `name ${listed(could, "or")}` : `name the sight that should show ${record} first ({"op": "add-sight", "name": "${name}", …}) in the same change`,
      });
    else if (targets.length > 0 && !one.kinds.some((kind) => targets.includes(kind)))
      out.push({
        code: "sight-seen-by-wrong-kind",
        key: `${key}.${at}`,
        message: `the sight "${name}" shows ${listed(one.kinds.map((kind) => pluralWords(kinds, kind)))}, never ${record}, so it never counts`,
        fix: could.length > 0 ? `name ${listed(could, "or")}` : `name a sight that shows ${listed(targets.map((kind) => pluralWords(kinds, kind)), "or")}`,
      });
  });
  return out;
}

/** What a sight asks of a record, apart from who and which fields: two sights that ask alike show the same records. */
const asks = (one: Sight): string => JSON.stringify([one.own ?? false, one.via ?? null, one.where ?? null, one.unless ?? null, one.follows ?? null, one.reachedFrom ?? null, one.mine ?? null, one.heldIn ?? null, one.owner ?? null, one.credential ?? null, one.whileCredential ?? null]);

/** Whether two sights may show the same seat: one is for everyone, or they share a role. */
const shareRoles = (one: Sight, other: Sight): boolean => one.roles === "*" || other.roles === "*" || one.roles.some((role) => (other.roles as readonly string[]).includes(role));

/**
 * A BARE `follows` WHOSE RECORD IS SEEN MORE THAN ONE WAY (Graview HQ
 * feature:f-sights-say-a-control-plane): a note, not a fault. The record
 * it names counts however the seat sees it, so where the same roles see
 * that kind by sights that ask different things — a workspace seen by its
 * members, and by everybody as a public page — what follows it is shown by
 * the widest. Said once a kind, with the `seenBy` that narrows it.
 */
function inheritsEverySight(kinds: Kinds, sight: Sight, sees: readonly Sight[], relation: string, targets: readonly string[]): SightConditionProblem[] {
  const out: SightConditionProblem[] = [];
  for (const target of targets) {
    const showing = sees.filter((one) => one !== sight && one.kinds.includes(target) && shareRoles(sight, one));
    if (new Set(showing.map(asks)).size < 2) continue;
    const names = showing.flatMap((one) => (one.name !== undefined ? [`"${one.name}"`] : []));
    out.push({
      code: "follows-inherits-every-sight",
      severity: "note",
      key: "follows",
      message: `the sight follows "${relation}" by any sight, and the same roles see ${pluralWords(kinds, target)} by ${showing.length} sights that ask different things of them: a ${nounWords(kinds, target)} seen by the widest of them shows what follows it`,
      fix:
        names.length === showing.length
          ? `say which count: ${json({ follows: { relation, seenBy: showing.map((one) => one.name) } })}, keeping the names of those that should`
          : `name the sights that should count ({"name": "…"} on each), then say ${json({ follows: { relation, seenBy: ["<their names>"] } })}`,
    });
  }
  return out;
}
