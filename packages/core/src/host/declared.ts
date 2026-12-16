import { error, type Finding } from "../document/findings.js";
import type { GraviewDocument } from "../document/schema.js";
import { isLinkedTarget } from "../schema/linked.js";
import type { HostManifest } from "./types.js";

/*
 * WHAT A DECLARATION SAYS OF KINDS ITS HOST KEEPS, as the compile reads it
 * (Graview HQ feature:f-host-backed-kinds): where it says `host` or `by`,
 * whether its host acts and relations have a shape the framework can keep,
 * and whether the host's manifest promises what it names. Reached by the
 * compile a page may fetch, so it reads the document and nothing more; what
 * only the checker asks is `./findings.ts`.
 */

const asArray = <T>(v: T | readonly T[] | undefined): readonly T[] => [v ?? []].flat() as readonly T[];

/** Every place a declaration says `host` or `by`, as paths: empty for an app that keeps all its records itself. */
export function hostKeysOf(document: Pick<GraviewDocument, "kinds" | "acts">): readonly string[] {
  const paths: string[] = [];
  for (const [kind, spec] of Object.entries(document.kinds ?? {})) if ((spec as { host?: unknown }).host !== undefined) paths.push(`kinds.${kind}.host`);
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    if ((act as { host?: unknown }).host !== undefined) paths.push(`acts.${name}.host`);
    if ((act as { by?: unknown }).by !== undefined) paths.push(`acts.${name}.by`);
  }
  return paths;
}

/** The kinds a declaration says its host keeps, by name. */
export function hostKindsOf(document: Pick<GraviewDocument, "kinds">): ReadonlySet<string> {
  return new Set(Object.entries(document.kinds ?? {}).flatMap(([kind, spec]) => (spec.host !== undefined ? [kind] : [])));
}

/** What a host act may say beside `host`: who runs it, what it is on, its words, its own arguments and its condition. */
const HOST_ACT_KEYS = new Set(["title", "description", "on", "creates", "args", "allowedWhen", "refusal", "destructive", "losesNothing", "host", "by"]);

/**
 * WHAT THE FRAMEWORK CANNOT KEEP OF A HOST-BACKED KIND, said where the
 * declaration says it: a host act that also changes records here, an act
 * here that writes a record the host keeps, a relation from such a kind to
 * one kept here, and what makes no sense of records the app does not hold.
 */
export function hostShapeFindings(document: GraviewDocument): Finding[] {
  const findings: Finding[] = [];
  const hosted = hostKindsOf(document);
  const kept = (kind: string) => hosted.has(kind);
  for (const [kind, spec] of Object.entries(document.kinds)) {
    const at = `kinds.${kind}`;
    for (const [relation, edge] of Object.entries(spec.edges ?? {})) {
      const to = edge.to === "*" ? ["*"] : edge.to;
      if (kept(kind)) {
        // A host's record links only to what the host keeps: the framework cannot hold it to a record the app may remove.
        for (const target of to) if (target === "*" || isLinkedTarget(target) || !kept(target)) findings.push(error("host-kind-points-at-stored", `${at}.edges.${relation}.to`, `${kind} is kept by the host, and its relation "${relation}" reaches ${target === "*" ? "any record" : target}, which the host does not keep`, "a kind the host keeps links only to kinds the host keeps; link from the app's own kind to it instead"));
      }
    }
    if (!kept(kind)) continue;
    if (spec.computed && Object.keys(spec.computed).length > 0) findings.push(error("host-kind-computed", `${at}.computed`, `${kind} is kept by the host, so nothing is worked out on its records here`, "drop computed, or ask the host to keep the value as a field"));
    if (spec.derives) findings.push(error("host-kind-follows", `${at}.derives`, `${kind} is kept by the host, so it cannot follow a record kept here`, "drop derives"));
    if (spec.tidying !== undefined || spec.archives !== undefined) findings.push(error("host-kind-tidied", `${at}.${spec.tidying !== undefined ? "tidying" : "archives"}`, `${kind} is kept by the host: the app neither tidies nor sets aside its records`, "drop it; the host's own acts say what can be done to them"));
    for (const flag of ["people", "persona"] as const) if (spec[flag]) findings.push(error("host-kind-people", `${at}.${flag}`, `${kind} is kept by the host, so it cannot stand for the app's ${flag === "people" ? "people" : "personas"}`, `keep the ${flag === "people" ? "people" : "persona"} kind in the app`));
  }
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    const at = `acts.${name}`;
    const on = asArray(act.on);
    if (act.host === undefined) {
      if (act.by !== undefined) findings.push(error("act-by-without-host", `${at}.by`, `"${name}" says who may run it, which only a host's act says`, "drop by: who may run an act here is the policy's"));
      const touched = [...on, ...asArray(act.creates)].filter(kept);
      for (const kind of new Set(touched)) findings.push(error("host-kind-written", `${at}.${on.includes(kind) ? "on" : "creates"}`, `"${name}" changes ${kind}, which the host keeps: only the host's own acts change it`, `declare it as the host's act: "host": "<its name in the host>"`));
      for (const [i, effect] of (act.effects ?? []).entries()) if ("create" in effect && kept(effect.create)) findings.push(error("host-kind-written", `${at}.effects.${i}.create`, `"${name}" makes ${effect.create}, which the host keeps`, "only the host makes its records"));
      if (act.setsOther || act.setsLinked) {
        const relations = [act.connects, act.severs, ...Object.keys(act.setsLinked ?? {})].filter((r): r is string => typeof r === "string");
        for (const relation of relations) {
          const reaches = Object.values(document.kinds).some((spec) => { const to = spec.edges?.[relation]?.to; return Array.isArray(to) && to.some(kept); });
          if (reaches) findings.push(error("host-kind-written", `${at}.${act.setsOther ? "setsOther" : "setsLinked"}`, `"${name}" sets fields on records the host keeps, through "${relation}"`, "only the host's own acts change them"));
        }
      }
      continue;
    }
    const extra = Object.keys(act).filter((key) => !HOST_ACT_KEYS.has(key));
    if (extra.length > 0) findings.push(error("host-act-shape", `${at}.${extra[0]}`, `"${name}" is the host's act, so it says what to ask the host and changes nothing here itself: ${extra.map((key) => `"${key}"`).join(", ")} ${extra.length === 1 ? "is" : "are"} not for it`, "keep title, description, on or creates, args, allowedWhen, refusal, host and by"));
    const subject = on.length > 0 ? on : asArray(act.creates);
    if (subject.length !== 1 || (act.on !== undefined && act.creates !== undefined)) findings.push(error("host-act-shape", at, `"${name}" is the host's act, and says one kind the host keeps: "on" for an act on one of its records, or "creates" for one that is not`, 'say "on": "<kind>" or "creates": "<kind>"'));
    else if (!kept(subject[0]!)) findings.push(error("host-act-shape", `${at}.${act.on !== undefined ? "on" : "creates"}`, `"${name}" is the host's act, and ${subject[0]} is not a kind the host keeps`, `put "host" on ${subject[0]}, or drop it from the act`));
    for (const [arg, spec] of Object.entries(act.args ?? {})) if (!("type" in spec)) findings.push(error("host-act-shape", `${at}.args.${arg}`, `"${name}" is the host's act, and asks only for values, never a record of the app`, "give the argument a type"));
  }
  return findings;
}

/** What a declaration names that the host's manifest does not promise: a collection, a field, a field of another type, a relation or an act. */
export function hostManifestFindings(document: GraviewDocument, manifest: HostManifest): Finding[] {
  const findings: Finding[] = [];
  const collectionOf = new Map<string, string>();
  for (const [kind, spec] of Object.entries(document.kinds)) {
    if (spec.host === undefined) continue;
    const at = `kinds.${kind}`;
    const collection = Object.hasOwn(manifest.collections, spec.host) ? manifest.collections[spec.host]! : undefined;
    if (!collection) {
      findings.push(error("host-collection-unknown", `${at}.host`, `${kind} is kept in "${spec.host}", which the host does not keep`, `name one of its collections: ${Object.keys(manifest.collections).join(", ") || "it names none"}`));
      continue;
    }
    collectionOf.set(kind, spec.host);
    for (const [field, fieldSpec] of Object.entries(spec.fields)) {
      const promised = Object.hasOwn(collection.fields, field) ? collection.fields[field] : undefined;
      if (promised === undefined) findings.push(error("host-field-unknown", `${at}.fields.${field}`, `${kind}'s ${field} is not a field the host keeps in "${spec.host}"`, "drop it, or have the host keep it"));
      else if (promised !== fieldSpec.type) findings.push(error("host-field-type", `${at}.fields.${field}.type`, `${kind}'s ${field} is declared ${fieldSpec.type}, and the host keeps it as ${promised}`, `declare it as ${promised}`));
    }
    for (const [relation, edge] of Object.entries(spec.edges ?? {})) {
      const far = collection.relations && Object.hasOwn(collection.relations, relation) ? collection.relations[relation] : undefined;
      if (far === undefined) findings.push(error("host-relation-unknown", `${at}.edges.${relation}`, `${kind}'s relation "${relation}" is not one the host keeps in "${spec.host}"`, "drop it, or have the host keep it"));
      else if (edge.to !== "*" && edge.to.some((target) => !isLinkedTarget(target) && document.kinds[target]?.host !== undefined && document.kinds[target]!.host !== far)) findings.push(error("host-relation-unknown", `${at}.edges.${relation}.to`, `${kind}'s relation "${relation}" reaches records the host keeps in "${far}", and its kind says another collection`, `point it at the kind kept in "${far}"`));
    }
  }
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    if (act.host === undefined) continue;
    const kind = asArray(act.on)[0] ?? asArray(act.creates)[0];
    const collection = kind === undefined ? undefined : collectionOf.get(kind);
    if (collection === undefined) continue;
    if (!manifest.collections[collection]!.acts.includes(act.host)) findings.push(error("host-act-unknown", `acts.${name}.host`, `"${name}" asks the host for "${act.host}", which it does not answer for "${collection}"`, `name one of its acts: ${manifest.collections[collection]!.acts.join(", ") || "it answers none"}`));
  }
  return findings;
}
