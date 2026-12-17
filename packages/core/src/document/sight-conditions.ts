import { isTouchedField } from "../graph/touched.js";
import { listed } from "../capital.js";
import { nounWords, peopleKinds, pluralWords } from "./policy-words.js";
import type { GraviewDocument } from "./schema.js";
import { testsOf } from "../permissions/conditions/types.js";
import { offsetOf } from "../permissions/conditions/time.js";
import type { SightConditionName } from "../permissions/conditions/types.js";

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
 *   - and, a warning, `empty` on a field a record cannot be without
 *     (`sight-empty-on-a-required-field`): it is never empty.
 *
 * Each problem says the edit that fixes it. One judgment for each
 * condition the registry holds (`SIGHT_CONDITIONS`), so a condition added
 * there cannot go unchecked here (`CHECKS`).
 */

type Kinds = GraviewDocument["kinds"];
type Sight = NonNullable<NonNullable<GraviewDocument["policy"]>["sees"]>[number];

export interface SightConditionProblem {
  readonly code: "sight-field" | "sight-follows-no-relation" | "sight-mine-misses-people" | "people-unsaid" | "sight-time-on-a-non-time-field" | "sight-time-bad-offset" | "sight-empty-on-a-required-field";
  /** A warning rides along with the change; anything else refuses it. */
  readonly severity?: "warning";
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

export function sightConditionProblems(kinds: Kinds, sight: Sight): SightConditionProblem[] {
  const out: SightConditionProblem[] = [];
  for (const name of Object.keys(CHECKS) as SightConditionName[]) out.push(...CHECKS[name](kinds, sight));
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
const CHECKS: { readonly [K in SightConditionName]: (kinds: Kinds, sight: Sight) => SightConditionProblem[] } = {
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
  follows(kinds, sight) {
    const out: SightConditionProblem[] = [];
    const shown = shownBy(kinds, sight);
    const plural = (kind: string) => pluralWords(kinds, kind);
    if (sight.follows !== undefined) {
      const relation = sight.follows;
      for (const kind of shown) {
        const edge = kinds[kind]!.edges?.[relation];
        const others = Object.entries(kinds[kind]!.edges ?? {}).filter(([, one]) => one.to !== "*" && one.to.every((to) => !to.startsWith("@") && to !== kind)).map(([name]) => name);
        const named = others.length > 0 ? `name one of its relations, ${listed(others, "or")}, or add one` : "add one";
        if (!edge) {
          out.push({ code: "sight-follows-no-relation", key: "follows", message: `${plural(kind)} have no relation "${relation}", so the sight has no record to follow`, fix: `${named} first in the same change: ${json({ op: "add-relation", kind, relation, to: "<the kind it follows>", cardinality: "one" })}` });
          continue;
        }
        const to = edge.to === "*" ? ["*"] : edge.to;
        if (to.some((target) => target === "*" || target.startsWith("@") || target === kind)) {
          const why = to.includes(kind) ? `can name another ${nounWords(kinds, kind)}, which a sight cannot follow` : to.includes("*") ? "can name a record of any kind" : "names a record in another app, which is judged there";
          out.push({ code: "sight-follows-no-relation", key: "follows", message: `${nounWords(kinds, kind)}'s "${relation}" ${why}`, fix: `${named} to one kind of this app: ${json({ op: "add-relation", kind, relation: "<a new name>", to: "<the kind it follows>", cardinality: "one" })}` });
        }
      }
    }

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
};

const withA = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
