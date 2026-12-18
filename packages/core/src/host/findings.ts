import { analyzeExpr } from "../document/expr/analyze.js";
import { parseExpr } from "../document/expr/parse.js";
import { error, warning, type Finding } from "../document/findings.js";
import type { GraviewDocument } from "../document/schema.js";
import { parseLinkedTarget } from "../schema/linked.js";
import type { FarAppResolver } from "../workflows/far.js";
import { workflowReach } from "../workflows/resolve.js";
import { workflowWorldOfDocument } from "../workflows/world.js";
import { hostKindsOf, hostManifestFindings, hostShapeFindings } from "./declared.js";
import type { HostManifest } from "./types.js";

/*
 * WHAT THE CHECKER SAYS OF KINDS THE HOST KEEPS (Graview HQ
 * feature:f-host-backed-kinds). The framework reads such a kind as the
 * seat asking, a window at a time, and keeps none of it: so nothing that
 * reads every record of it at once, or as somebody else, or that changes it
 * on its own may name it — a computed value or a rule over it, a workflow, a
 * connection, a visitor's form, a sight that follows a link through it, and
 * another app's link into it.
 */

const asArray = <T>(v: T | readonly T[] | undefined): readonly T[] => [v ?? []].flat() as readonly T[];
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export interface HostKindCheck {
  /** The host's manifest: what each kind and act names is held to it. */
  readonly manifest?: HostManifest;
  /** What the host knows of other apps: a link into a kind another app's host keeps is refused. */
  readonly resolveFarApp?: FarAppResolver;
}

/**
 * Everything the checker says of a declaration's host-backed kinds — their
 * shape, what the manifest promises, and what reads them — and of links into
 * another app's; empty for an app that has none. The checker for a
 * declaration its host marked (`compileDocument(raw, { system, app })`), or for
 * one being written.
 */
export function hostKindFindings(document: GraviewDocument, options: HostKindCheck = {}): Finding[] {
  const shaped = hostKindsOf(document).size === 0 ? [] : [...hostShapeFindings(document), ...(options.manifest ? hostManifestFindings(document, options.manifest) : [])];
  return [...shaped, ...hostUseFindings(document, options)];
}

/** What reads or links a host-backed kind where the app cannot: the checked compile's, beside the shape the reading already judged. */
export function hostUseFindings(document: GraviewDocument, options: Pick<HostKindCheck, "resolveFarApp"> = {}): Finding[] {
  const findings: Finding[] = [...farLinkFindings(document, options.resolveFarApp)];
  const hosted = hostKindsOf(document);
  if (hosted.size === 0) return findings;
  const kept = (kind: string) => hosted.has(kind);
  // A relation that reaches a kind the host keeps, from either end.
  const reaching = new Set<string>();
  for (const [kind, spec] of Object.entries(document.kinds)) for (const [relation, edge] of Object.entries(spec.edges ?? {})) if (kept(kind) || (Array.isArray(edge.to) && edge.to.some(kept))) reaching.add(relation);

  // A stored kind's links to the host's records, by kind: kept as values (`hostRelationOfSpec`), read as each seat and never by a rule.
  const hostLinks = new Map<string, ReadonlySet<string>>(Object.entries(document.kinds).flatMap(([kind, spec]) => (kept(kind) ? [] : [[kind, new Set(Object.entries(spec.edges ?? {}).filter(([, edge]) => Array.isArray(edge.to) && edge.to.length > 0 && edge.to.every(kept)).map(([relation]) => relation))] as const])));
  // Expressions: a sweep of such a kind, a walk through a relation to one, or a read of a link to one on the record judged (`on`).
  const judged = (source: string | undefined, path: string, what: string, on: readonly string[] = []) => {
    if (!source) return;
    let shape: ReturnType<typeof analyzeExpr>;
    try {
      shape = analyzeExpr(parseExpr(source));
    } catch {
      return; // One that does not parse is said by the compile.
    }
    const swept = shape.sweeps.find(kept);
    const walked = shape.edges.find((edge) => reaching.has(edge));
    const linkRead = [...shape.names].find((name) => on.some((kind) => hostLinks.get(kind)?.has(name)));
    if (swept) findings.push(error("host-kind-read-by-rule", path, `${what} reads every ${swept}, which the host keeps and the app never holds all of`, "read it from the host's own records, or drop it"));
    else if (linkRead) findings.push(error("host-kind-read-by-rule", path, `${what} reads "${linkRead}", a link to a record the host keeps, which is read as each seat and never by a rule`, "drop it; a page shows the linked record as the seat reads it"));
    else if (walked) findings.push(error("host-kind-read-by-rule", path, `${what} walks "${walked}" to records the host keeps, which the app does not hold`, "drop the walk; a page shows the linked record as the seat reads it"));
  };
  for (const [kind, spec] of Object.entries(document.kinds)) {
    if (kept(kind)) continue; // Its own computed fields are refused by the shape (`host-kind-computed`).
    for (const [name, computed] of Object.entries(spec.computed ?? {})) judged(typeof computed === "string" ? computed : computed.expr, `kinds.${kind}.computed.${name}`, `${kind}'s ${name}`, [kind]);
  }
  for (const [name, computed] of Object.entries(document.computed ?? {})) judged(typeof computed === "string" ? computed : computed.expr, `computed.${name}`, `The fact ${name}`);
  for (const [name, rule] of Object.entries(document.rules ?? {})) {
    if (rule.over !== "graph" && kept(rule.over)) {
      findings.push(error("host-kind-in-rule", `rules.${name}.over`, `The rule "${name}" is over ${rule.over}, which the host keeps: the app cannot hold its records to a rule`, "drop the rule; the host keeps its own records right"));
      continue;
    }
    if (rule.covers && (kept(rule.covers.every) || reaching.has(rule.covers.through) || (rule.covers.via !== undefined && reaching.has(rule.covers.via)))) findings.push(error("host-kind-in-rule", `rules.${name}.covers`, `The rule "${name}" follows links to records the host keeps, which the app does not hold`, "drop the rule, or cover a kind kept here"));
    const over = rule.over === "graph" ? [] : [rule.over];
    judged(rule.when, `rules.${name}.when`, `The rule "${name}"`, over);
    judged(rule.require, `rules.${name}.require`, `The rule "${name}"`, over);
  }
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    // The host's own act may read its record's own fields; a walk or a sweep reads what the app does not hold.
    judged(act.allowedWhen, `acts.${name}.allowedWhen`, `"${name}"'s condition`, asArray(act.on));
    for (const [i, effect] of (act.effects ?? []).entries()) {
      if (!("set" in effect) || !isRecord(effect.set)) continue;
      for (const [field, value] of Object.entries(effect.set)) if (isRecord(value) && typeof value["expr"] === "string") judged(value["expr"], `acts.${name}.effects.${i}.set.${field}`, `"${name}"`, asArray(act.on));
    }
  }

  // What runs on its own, keeps in step, or takes a visitor's answer.
  if (document.workflows) {
    const world = workflowWorldOfDocument(document);
    for (const [name, workflow] of Object.entries(document.workflows)) {
      const spec = workflow as unknown as { when?: readonly unknown[]; steps?: readonly unknown[]; follows?: string };
      const triggered = asArray(spec.when).flatMap((trigger) => (isRecord(trigger) ? [trigger["made"], trigger["changed"]] : [])).filter((kind): kind is string => typeof kind === "string");
      let reach: { reads: readonly string[]; writes: readonly string[] } = { reads: [], writes: [] };
      try {
        reach = workflowReach((spec.steps ?? []) as never, world);
      } catch {
        // A workflow the checker cannot read is said by its own findings.
      }
      const named = [...triggered, ...(spec.follows ? [spec.follows] : []), ...reach.reads, ...reach.writes].find(kept);
      if (named) findings.push(error("host-kind-in-workflow", `workflows.${name}`, `The workflow "${name}" names ${named}, which the host keeps: nothing runs on its records on its own here`, "drop it from the workflow"));
    }
  }
  for (const [name, connection] of Object.entries(document.connections ?? {})) {
    const given = isRecord(connection) ? connection : {};
    const kinds = [given["kind"], ...(Array.isArray(given["sources"]) ? given["sources"].map((source) => (isRecord(source) ? source["kind"] : undefined)) : [])];
    const named = kinds.find((kind): kind is string => typeof kind === "string" && kept(kind));
    if (named) findings.push(error("host-kind-connected", `connections.${name}`, `The connection "${name}" keeps ${named} in step, and the host already keeps it`, "connect a kind kept here"));
  }
  for (const [name, form] of Object.entries(document.forms ?? {})) {
    const act = document.acts?.[form.act];
    // A visitor is no seat the host answers: a form that links one of its records is refused too.
    const linksHost = act !== undefined && [...asArray(act.on), ...asArray(act.creates)].some((kind) => asArray(act.writes).some((field) => hostLinks.get(kind)?.has(field)));
    if (act && (act.host !== undefined || linksHost || [...asArray(act.on), ...asArray(act.creates)].some(kept))) findings.push(error("host-kind-in-form", `forms.${name}.act`, `The form "${name}" runs "${form.act}", which changes records the host keeps: a visitor never reaches the host`, "point the form at an act on a kind kept here"));
  }

  // Sights: the host is the judge of whose record it is, so a sight on such a kind says roles, a field's value and what it hides.
  const sees = document.policy?.sees;
  for (const [i, sight] of (sees ?? []).entries()) {
    const at = `policy.sees.${i}`;
    if (sight.kinds.some(kept)) {
      const own = (["own", "via", "follows", "reachedFrom", "mine", "heldIn", "owner", "credential", "whileCredential"] as const).find((key) => sight[key] !== undefined);
      if (own) findings.push(error("host-kind-sight", `${at}.${own}`, `A sight on ${sight.kinds.filter(kept).join(", ")}, which the host keeps, cannot say "${own}": the host judges whose record it is`, "say roles, where and hide; the host answers each seat for itself"));
    }
    // Read through another record: what it names, what names it, or the record a role is held in.
    const follows = typeof sight.follows === "string" ? sight.follows : sight.follows?.relation;
    const through = ([sight.via, follows, sight.mine, sight.reachedFrom?.relation, sight.heldIn?.through] as const).find((relation) => relation !== undefined && reaching.has(relation)) ?? (sight.reachedFrom !== undefined && kept(sight.reachedFrom.kind) ? sight.reachedFrom.relation : undefined) ?? (sight.whileCredential !== undefined && kept(sight.whileCredential.kind) ? "whileCredential" : undefined);
    if (through) findings.push(error("host-kind-followed", at, `A sight follows "${through}" to records the host keeps, which are read as each seat and never as another`, "follow a relation between kinds kept here"));
  }
  if (sees) {
    const sighted = new Set(sees.flatMap((sight) => sight.kinds));
    for (const kind of hosted) if (!sighted.has(kind)) findings.push(warning("host-kind-unseen", `kinds.${kind}`, `No sight names ${kind}, so nobody but the system sees what the host keeps of it`, `add a sight: { "roles": [...], "kinds": ["${kind}"] }`));
  }
  return findings;
}

/** A link into a kind another app's host keeps: read as another seat, which the host never answers. */
function farLinkFindings(document: GraviewDocument, resolveFarApp: FarAppResolver | undefined): Finding[] {
  if (!resolveFarApp) return [];
  const findings: Finding[] = [];
  for (const [kind, spec] of Object.entries(document.kinds)) {
    for (const [relation, edge] of Object.entries(spec.edges ?? {})) {
      if (edge.to === "*") continue;
      for (const target of edge.to) {
        const far = parseLinkedTarget(target);
        if (!far) continue;
        const shape = resolveFarApp(far.address);
        if (shape?.hostKinds?.includes(far.kind)) findings.push(error("host-kind-not-linkable", `kinds.${kind}.edges.${relation}.to`, `${far.kind} in ${shape.name ?? far.address} is kept by that app's host, so another app cannot link to its records`, "link to a kind that app keeps itself"));
      }
    }
  }
  return findings;
}
