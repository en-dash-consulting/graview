import { farEnd } from "./far-end.js";
import type { ActEffect } from "./compiled.js";
import type { ActSpec, GraviewDocument } from "./schema.js";

/*
 * WHAT AN ACT LOSES, READ OFF WHAT IT DOES (HQ feature:f-act-would-change-nothing).
 *
 * `destructive` marks an act that loses something; a host offering an act
 * in one tap needs the other mark, an act that loses nothing, and guessed
 * it from what an act does not say. Read here, once, from the effects: a
 * record removed, a link severed or replaced, the act marked destructive,
 * and a value a person typed written over on a record already there. A
 * pick (a choice, a yes or no) is not lost when another is picked, a time
 * the act stamps (`$now`, `$today`) is its own, and a record it makes had
 * nothing to lose.
 */

const asArray = <T>(v: T | readonly T[] | undefined): readonly T[] => [v ?? []].flat() as readonly T[];
const refOf = (v: unknown): string | undefined => (typeof v === "string" && /^\$[A-Za-z][A-Za-z0-9]*$/.test(v) ? v.slice(1) : undefined);

/** A field whose value is picked, not typed: a choice, a yes or no, or a list of choices. */
function picked(field: { readonly type: string; readonly options?: readonly unknown[] }): boolean {
  return field.type === "boolean" || field.type === "enum" || (field.type === "list" && (field.options?.length ?? 0) > 0);
}

/** What the act loses, each said as the rest of a sentence about it ("removes the record it is on"); none where it loses nothing. */
export function lossesOf(act: ActSpec, effects: readonly ActEffect[], document: GraviewDocument): string[] {
  const out: string[] = [];
  const subject = asArray(act.on);
  if (act.destructive === true) out.push('is marked "destructive"');
  const made = new Set<string>();
  for (const e of effects) if ("create" in e) made.add(e.as ?? "new");
  // The kinds at the other end of what it connects or severs: its `$to`.
  const relation = act.connects ?? act.severs;
  const toward = relation ? farEnd(document.kinds, relation, subject)?.kinds ?? "*" : "*";
  const typedOver = (set: Readonly<Record<string, unknown>>, kinds: readonly string[] | "*") => {
    for (const [field, value] of Object.entries(set)) {
      const ref = refOf(value);
      if (ref === "now" || ref === "today") continue;
      const on = (kinds === "*" ? Object.keys(document.kinds) : kinds).filter((kind) => {
        const f = document.kinds[kind]?.fields[field];
        return f !== undefined && !picked(f);
      });
      if (on.length > 0) out.push(`writes over ${on[0]}'s ${field}, which a person types`);
    }
  };
  for (const e of effects) {
    if ("remove" in e) out.push(refOf(e.remove) === "subject" ? "removes the record it is on" : `removes ${e.remove}`);
    else if ("sever" in e) out.push(`unlinks "${e.sever}"`);
    else if ("replace" in e) out.push(`replaces its ${e.replace.map((r) => `"${r}"`).join(", ")} links`);
    // A relation that holds one link: making another replaces the one there.
    else if ("connect" in e && Object.values(document.kinds).some((kind) => kind.edges?.[e.connect]?.cardinality === "one")) out.push(`replaces the one "${e.connect}" link a record holds`);
    else if ("through" in e) typedOver(e.set, farEnd(document.kinds, e.through, subject)?.kinds ?? "*");
    else if ("set" in e && !("create" in e) && e.set) {
      const target = refOf(e.target ?? "$subject");
      if (target !== undefined && made.has(target)) continue;
      typedOver(e.set, target === "subject" ? (subject.length > 0 ? subject : "*") : target === "to" ? toward : "*");
    }
  }
  return [...new Set(out)];
}
