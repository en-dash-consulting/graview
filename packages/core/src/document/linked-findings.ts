import { hostedKindsOf, linkedEdges, reachesAnotherApp } from "../schema/linked.js";
import { analyzeExpr } from "./expr/analyze.js";
import { parseExpr } from "./expr/parse.js";
import { effectsOf } from "./compile.js";
import { error, type Finding } from "./findings.js";
import type { GraviewDocument } from "./schema.js";
import { linkedRelationFindings } from "./linked-relation-findings.js";

/*
 * A RELATION TO ANOTHER APP'S KINDS (FR-171), JUDGED — with the checker
 * (`compileDocument`, `graview check`), not by a page that compiles without
 * it: every sentence here is one a host or an author reads, and a page
 * handed a document carries none of their words. Until judged, a relation
 * that is not one app's kinds is no relation the page links by.
 */

/** What a document says of its relations to other apps that it cannot mean: in its relations, its acts and its rules. */
export function linkedFindings(document: GraviewDocument): Finding[] {
  const findings: Finding[] = [];
  const linkedHere = (kind: string, name: string) => linkedEdges(document.kinds[kind]?.edges, hostedKindsOf(document), kind).has(name);
  const linkedAnywhere = (name: string) => Object.keys(document.kinds).some((kind) => linkedHere(kind, name));
  const local = (name: string) => Object.values(document.kinds).some((spec) => spec.edges?.[name] !== undefined && !reachesAnotherApp(spec.edges[name]!));
  const written = (path: string, kind: string, name: string) => error("act-linked", path, `${kind}'s ${name} links a record in another app, and a declared act does not set it`, `let the derived edit change it ("edit-${kind}"), which picks a record there`);

  for (const [kind, spec] of Object.entries(document.kinds)) {
    for (const [name, edge] of Object.entries(spec.edges ?? {})) if (reachesAnotherApp(edge)) findings.push(...linkedRelationFindings(`kinds.${kind}.edges.${name}`, name, kind, edge));
  }

  for (const [name, act] of Object.entries(document.acts ?? {})) {
    const at = `acts.${name}`;
    const subjects = [act.on ?? []].flat();
    if (act.creates && act.on === undefined) for (const field of act.writes ?? []) if (linkedHere(act.creates, field)) findings.push(written(`${at}.writes`, act.creates, field));
    const effects = effectsOf(act, document);
    const shorthands = effects.length - (act.effects?.length ?? 0);
    const created = new Map<string, string>();
    effects.forEach((effect, i) => {
      const where = act.effects && i >= shorthands ? `${at}.effects.${i - shorthands}` : at;
      if ("create" in effect) {
        if (effect.as) created.set(effect.as, effect.create);
      } else if ("connect" in effect || "sever" in effect) {
        const relation = "connect" in effect ? effect.connect : effect.sever;
        if (!local(relation) && linkedAnywhere(relation)) findings.push(error("act-linked", `${where}.${"connect" in effect ? "connect" : "sever"}`, `"${relation}" links a record in another app, which is kept on the record that links it rather than connected`, `let the derived edit change it ("edit-<kind>"), which picks a record there`));
      } else if ("set" in effect && !("through" in effect)) {
        const target = typeof effect.target === "string" ? effect.target.slice(1) : "subject";
        const kinds = target === "subject" ? subjects : created.has(target) ? [created.get(target)!] : [];
        for (const field of Object.keys(effect.set)) for (const kind of kinds) if (linkedHere(kind, field)) findings.push(written(`${where}.set.${field}`, kind, field));
      }
    });
  }

  for (const [name, rule] of Object.entries(document.rules ?? {})) {
    for (const key of ["when", "require"] as const) {
      const source = rule[key];
      if (!source) continue;
      let walked: readonly string[];
      try {
        walked = analyzeExpr(parseExpr(source)).edges;
      } catch {
        continue; // A rule that does not parse is said by the compile.
      }
      for (const relation of walked) if (!local(relation) && linkedAnywhere(relation)) findings.push(error("rule-linked", `rules.${name}.${key}`, `"${relation}" links a record in another app, which out() and in() cannot walk`, `walk it by name: ${relation}.<field>`));
    }
  }
  return findings;
}
