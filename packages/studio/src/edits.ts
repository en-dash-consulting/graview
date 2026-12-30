import { canonicalize, editDocument, error, upgradeDocument, parseExpr, printExpr, renameIn, type DeclaredKinds, type DocumentEdit, type EditOutcome, type Finding, type GraviewDocument } from "@graview/core/document";
import type { Principal } from "@graview/core";
import { label, Read, type Node } from "./source.js";
import { keptBy } from "./uneditable.js";
import { heldInOf, membershipOf, sightHeld } from "./sight-held.js";
import { lensNodeId, type LensIdentity } from "./from-declaration.js";
import type { Reading } from "./to-declaration.js";
import { exceptNow } from "./to-declaration.js";

/*
 * THE STUDIO'S CHANGES, IN editDocument's OWN OPS (FR-54).
 *
 * The studio holds the declaration as a graph and knows the graph it opened
 * on, so the difference between the two is the change a person made. Said
 * as `editDocument`'s ops, that change applies to the document the app was
 * compiled from, and everything the graph did not touch — every act's
 * effects, every label template, the brand, the app's description, a field
 * that is money — stays exactly as it was written. One source of truth: the
 * document a host gets back is `editDocument(document, studio.edits())`.
 *
 * Things are matched by node id, which a rename keeps: a field the studio
 * renamed is `rename-field`, its values kept, not one dropped and another
 * added. A rename is said before anything that names the new name.
 *
 * What the studio changed that no op can say — a relation's cardinality, a
 * kind's lifecycle, a role — is a finding, one sentence each, and
 * no document is made while there is one: a document that silently kept the
 * old value would say the studio's change happened when it had not.
 */

export interface StudioEdits {
  /** The ops, in the order `editDocument` applies them. */
  readonly edits: readonly DocumentEdit[];
  /** What changed that no op says, one finding each. */
  readonly unsaid: readonly Finding[];
}

const str = (node: Node, key: string): string | undefined => (typeof node[key] === "string" ? (node[key] as string) : undefined);
const strings = (node: Node, key: string): string[] | undefined => (Array.isArray(node[key]) ? (node[key] as unknown[]).map(String) : undefined);
const same = (a: unknown, b: unknown): boolean => canonicalize(a ?? null) === canonicalize(b ?? null);
/** An expression as the rule language prints it, so `||` and `or` are one judgment. */
const printed = (text: string | undefined): string | undefined => {
  if (text === undefined) return undefined;
  try {
    return printExpr(parseExpr(text));
  } catch {
    return text;
  }
};
/** A field's `unique` as a document says it: `true`, `{ asWritten: true }`, `{ within: "sight" }`, `{ within: "team" }` and the like, or null where two may share it. */
const uniqueOf = (field: Node): true | { readonly asWritten?: true; readonly within?: string } | null => {
  if (field["unique"] !== true) return null;
  const asWritten = field["asWritten"] === true;
  const within = typeof field["uniqueWithin"] === "string" && field["uniqueWithin"] !== "" ? field["uniqueWithin"] : undefined;
  return !asWritten && within === undefined ? true : { ...(asWritten ? { asWritten: true as const } : {}), ...(within !== undefined ? { within } : {}) };
};
const unsaid = (path: string, message: string): Finding => error("studio-unsaid", path, message, "make this change in the document itself, or take it back in the studio");

const KIND_PROPERTIES = ["plural", "noun", "description", "lifecycleField", "retired", "figure"] as const;
const KIND_WORDS: Record<(typeof KIND_PROPERTIES)[number], string> = { plural: "plural", noun: "noun", description: "description", lifecycleField: "lifecycle", retired: "lifecycle", figure: "figure" };
const EDGE_PROPERTIES = ["description", "inverse", "cardinality", "appendOnly", "toAny", "toAnotherApp"] as const;
const ACT_PROPERTIES = ["title", "description", "fromTheOtherEnd", "destructive", "writes", "onAny"] as const;
const OTHER_SORTS = ["role", "lens", "brand"] as const;

interface Rename {
  readonly from: string;
  readonly to: string;
}

/**
 * RENAMES IN AN ORDER EACH CAN BE APPLIED IN. `editDocument` renames one at
 * a time and refuses a name still taken, so "a to b" goes after "b to c",
 * and a cycle — two names swapped, three turned round — goes through a name
 * of its own (`spare(name, n)`, the first not among `names`): the first of
 * the cycle steps aside, the rest move up, and it takes the last place. Each
 * step carries the rename it began as (`origin`).
 */
function inOrder(renames: readonly Rename[], names: ReadonlySet<string>, spare: (name: string, n: number) => string): (Rename & { readonly origin: string })[] {
  const pending = renames.map((rename) => ({ from: rename.from, to: rename.to, origin: rename.from }));
  // Two renames to one name cannot both be applied in any order; said as they are, `editDocument` refuses the second in its own words.
  if (new Set(renames.map((rename) => rename.to)).size < renames.length) return pending;
  const taken = new Set([...names, ...renames.flatMap((rename) => [rename.from, rename.to])]);
  const ordered: (Rename & { readonly origin: string })[] = [];
  while (pending.length > 0) {
    const free = pending.findIndex((rename) => !pending.some((other) => other !== rename && other.from === rename.to));
    if (free >= 0) {
      ordered.push(pending.splice(free, 1)[0]!);
      continue;
    }
    // Every name left is wanted by another: a cycle. The first steps aside.
    const first = pending[0]!;
    let n = 0;
    while (taken.has(spare(first.from, n))) n++;
    const aside = spare(first.from, n);
    taken.add(aside);
    ordered.push({ from: first.from, to: aside, origin: first.origin });
    pending[0] = { from: aside, to: first.to, origin: first.origin };
  }
  return ordered;
}

/** The studio's changes from `before` to `after`, as edits to `document` — the document `before` was read from. */
export function documentEdits(document: GraviewDocument, before: Reading, after: Reading): StudioEdits {
  const was = new Read(before);
  const now = new Read(after);
  const edits: DocumentEdit[] = [];
  const findings: Finding[] = [];

  const kindsBefore = new Map(was.ofKind("kind").map((node) => [node.id, node]));
  const kindsAfter = new Map(now.ofKind("kind").map((node) => [node.id, node]));
  const ownerOf = (read: Read, field: Node) => read.out(field.id, "of")[0];
  const declaredOn = (read: Read, edge: Node) => read.out(edge.id, "from-kind")[0];
  /** The document's own words for a field the studio opened on. */
  const specOf = (kind: string, field: string) => document.kinds[kind]?.fields[field] as { type: string; format?: string; unit?: string; of?: string; min?: number; max?: number; step?: number } | undefined;

  const fieldsBefore = new Map(was.ofKind("field").map((node) => [node.id, node]));
  const fieldsAfter = new Map(now.ofKind("field").map((node) => [node.id, node]));
  const edgesBefore = new Map(was.ofKind("edge").map((node) => [node.id, node]));
  const edgesAfter = new Map(now.ofKind("edge").map((node) => [node.id, node]));

  // ── what goes: relations, fields, then kinds, by the names they had ──
  for (const [id, edge] of edgesBefore) {
    const kind = declaredOn(was, edge);
    if (edgesAfter.has(id) || !kind || !kindsAfter.has(kind.id)) continue;
    edits.push({ op: "remove-relation", kind: label(kind), relation: label(edge) });
  }
  for (const [id, field] of fieldsBefore) {
    const kind = ownerOf(was, field);
    if (fieldsAfter.has(id) || !kind || !kindsAfter.has(kind.id)) continue;
    edits.push({ op: "remove-field", kind: label(kind), field: label(field) });
  }
  for (const [id, kind] of kindsBefore) if (!kindsAfter.has(id)) edits.push({ op: "remove-kind", kind: label(kind) });

  // ── what is called something else: kinds, fields, relations ──
  const kindNames = new Set([...kindsBefore.values(), ...kindsAfter.values()].map((kind) => label(kind)));
  const kindRenames: Rename[] = [];
  for (const [id, kind] of kindsAfter) {
    const old = kindsBefore.get(id);
    if (old && label(old) !== label(kind)) kindRenames.push({ from: label(old), to: label(kind) });
  }
  for (const { from, to } of inOrder(kindRenames, kindNames, (name, n) => `${name}-renaming${n === 0 ? "" : `-${n}`}`)) edits.push({ op: "rename-kind", kind: from, to });
  const renamedFields = new Map<string, Rename[]>();
  /** Each field rename, in the order the edits say them, by the kind's name before. */
  const fieldSteps: { readonly what: "field"; readonly kind: string; readonly from: string; readonly to: string }[] = [];
  for (const [id, field] of fieldsAfter) {
    const old = fieldsBefore.get(id);
    const kind = ownerOf(now, field);
    if (!old || !kind || !kindsBefore.has(kind.id)) continue;
    if (ownerOf(was, old)?.id !== kind.id) {
      findings.push(unsaid(`kinds.${label(kind)}.fields.${label(field)}`, `${label(field)} moved to ${label(kind)}; an edit cannot move a field from one kind to another`));
      continue;
    }
    if (label(old) !== label(field)) {
      const renames = renamedFields.get(kind.id) ?? [];
      renames.push({ from: label(old), to: label(field) });
      renamedFields.set(kind.id, renames);
    }
  }
  for (const [kindId, renames] of renamedFields) {
    const kind = label(kindsAfter.get(kindId)!);
    // A field's name is taken by another field of its kind or a relation it declares.
    const names = new Set(
      [
        ...[...fieldsBefore.values()].filter((field) => ownerOf(was, field)?.id === kindId),
        ...[...fieldsAfter.values()].filter((field) => ownerOf(now, field)?.id === kindId),
        ...[...edgesBefore.values()].filter((edge) => declaredOn(was, edge)?.id === kindId),
        ...[...edgesAfter.values()].filter((edge) => declaredOn(now, edge)?.id === kindId),
      ].map((node) => label(node)),
    );
    for (const { from, to } of inOrder(renames, names, (name, n) => `${name}Renaming${n === 0 ? "" : n}`)) {
      edits.push({ op: "rename-field", kind, field: from, to });
      fieldSteps.push({ what: "field", kind: label(kindsBefore.get(kindId)!), from, to });
    }
  }
  const renamedRelations = new Set<string>();
  const relationRenames: (Rename & { readonly kind: string })[] = [];
  for (const [id, edge] of edgesAfter) {
    const old = edgesBefore.get(id);
    const kind = declaredOn(now, edge);
    if (!old || !kind || !kindsBefore.has(kind.id) || label(old) === label(edge) || renamedRelations.has(label(old))) continue;
    // A relation's name is app-wide: one rename moves it on every kind that declares it.
    renamedRelations.add(label(old));
    relationRenames.push({ from: label(old), to: label(edge), kind: label(kind) });
  }
  // A relation's name is app-wide, and a kebab-case one steps aside in kebab-case, a camelCase one in camelCase.
  const relationNames = new Set([...edgesBefore.values(), ...edgesAfter.values(), ...fieldsBefore.values(), ...fieldsAfter.values()].map((node) => label(node)));
  const kindOfRelation = new Map(relationRenames.map((rename) => [rename.from, rename.kind]));
  for (const { from, to, origin } of inOrder(relationRenames, relationNames, (name, n) => (name.includes("-") ? `${name}-renaming${n === 0 ? "" : `-${n}`}` : `${name}Renaming${n === 0 ? "" : n}`))) {
    edits.push({ op: "rename-relation", kind: kindOfRelation.get(origin)!, relation: from, to });
  }

  // ── what a field that stays now says ──
  for (const [id, field] of fieldsAfter) {
    const old = fieldsBefore.get(id);
    const kind = ownerOf(now, field);
    if (!old || !kind || !kindsBefore.has(kind.id) || ownerOf(was, old)?.id !== kind.id) continue;
    const at = { kind: label(kind), field: label(field) };
    const type = str(field, "type") ?? "string";
    const wasType = str(old, "type") ?? "string";
    const options = strings(field, "options");
    const wasOptions = strings(old, "options");
    if (type !== wasType) {
      /*
       * NAMED, NOT COERCED. How a number is shown (money, percent,
       * duration), its unit and what a list holds are the document's, and
       * the studio does not edit them — so it does not guess what a new
       * type does to them either.
       */
      const spec = specOf(label(kindsBefore.get(kind.id)!), label(old));
      // The rule `uneditable(document)` says ahead (FR-62), in the same words.
      const kept = keptBy(spec)[0]?.said;
      if (kept) {
        findings.push(unsaid(`kinds.${at.kind}.fields.${at.field}`, `${at.kind}'s ${at.field} is ${kept}, which the studio does not edit, so it cannot say what making it a ${type} does to that; retype it in the document, where that is decided with it`));
        continue;
      }
      // A field no longer unique is said so first: a retype to what holds no one value leaves no `unique` behind it.
      if (uniqueOf(old) !== null && uniqueOf(field) === null) edits.push({ op: "set-unique", ...at, unique: null });
      edits.push({ op: "retype-field", ...at, type, ...(type === "enum" && options ? { options } : {}), ...(type === "enum" && field["multiple"] === true ? { multiple: true } : {}), ...(type === "text" && field["markdown"] === true ? { format: "markdown" } : {}) });
    } else if (type === "enum" && (field["multiple"] === true) !== (old["multiple"] === true)) {
      if (uniqueOf(old) !== null && uniqueOf(field) === null) edits.push({ op: "set-unique", ...at, unique: null });
      // A choice that comes to take several of its options, or one again (FR-233): the same type, said again with `multiple`; its options go with it.
      edits.push({ op: "retype-field", ...at, type, ...(options ? { options } : {}), ...(field["multiple"] === true ? { multiple: true } : {}) });
    } else if (type === "text" && (field["markdown"] === true) !== (old["markdown"] === true)) {
      // Written in Markdown, or no longer (FR-180): the same type, said again with its format.
      edits.push({ op: "retype-field", ...at, type, ...(field["markdown"] === true ? { format: "markdown" } : {}) });
    } else if (type === "enum" && !same(options, wasOptions)) {
      const had = wasOptions ?? [];
      const has = options ?? [];
      const add = has.filter((option) => !had.includes(option));
      const remove = had.filter((option) => !has.includes(option));
      if (!same([...had.filter((option) => !remove.includes(option)), ...add], has)) {
        findings.push(unsaid(`kinds.${at.kind}.fields.${at.field}.options`, `${at.kind}'s ${at.field} offers its options in a new order; an edit adds and removes options, it does not reorder them`));
      } else edits.push({ op: "set-options", ...at, ...(add.length > 0 ? { add } : {}), ...(remove.length > 0 ? { remove } : {}) });
    }
    if ((field["required"] === true) !== (old["required"] === true)) edits.push({ op: "set-required", ...at, required: field["required"] === true });
    // A date that repeats, or no longer does; a retype away from a date already let it go.
    if ((field["repeats"] === true) !== (old["repeats"] === true) && (field["repeats"] === true || type === str(old, "type"))) edits.push({ op: "set-repeats", ...at, repeats: field["repeats"] === true });
    if (str(field, "description") !== str(old, "description")) edits.push({ op: "set-label", ...at, label: str(field, "description") ?? null });
    // No two records share it, or they may again (`unique`); one let go by a retype was said before it.
    if (!same(uniqueOf(old), uniqueOf(field)) && !(uniqueOf(field) === null && edits.some((edit) => edit.op === "set-unique" && edit["kind"] === at.kind && edit["field"] === at.field))) edits.push({ op: "set-unique", ...at, unique: uniqueOf(field) });
  }

  // ── what arrives: kinds with their fields, fields, relations ──
  const fieldSpec = (field: Node) => {
    const type = str(field, "type") ?? "string";
    const options = strings(field, "options");
    return {
      type,
      ...(field["required"] === true ? { required: true } : {}),
      ...(type === "enum" && options ? { options } : {}),
      ...(type === "enum" && field["multiple"] === true ? { multiple: true } : {}),
      ...(field["repeats"] === true ? { repeats: true } : {}),
      ...(str(field, "description") ? { label: str(field, "description") } : {}),
      ...(type === "text" && field["markdown"] === true ? { format: "markdown" } : {}),
      ...(uniqueOf(field) !== null ? { unique: uniqueOf(field) } : {}),
    };
  };
  for (const [id, kind] of kindsAfter) {
    if (kindsBefore.has(id)) continue;
    const fields = Object.fromEntries(now.in(id, "of").map((field) => [label(field), fieldSpec(field)]));
    const lifecycle = str(kind, "lifecycleField");
    const retired = strings(kind, "retired");
    edits.push({
      op: "add-kind",
      kind: label(kind),
      ...(str(kind, "noun") ? { noun: str(kind, "noun") } : {}),
      ...(str(kind, "plural") ? { plural: str(kind, "plural") } : {}),
      ...(str(kind, "description") ? { description: str(kind, "description") } : {}),
      ...(lifecycle && retired && retired.length > 0 ? { lifecycle: { field: lifecycle, retired } } : {}),
      ...(str(kind, "figure") ? { figure: str(kind, "figure") } : {}),
      fields,
    });
  }
  for (const [id, field] of fieldsAfter) {
    const kind = ownerOf(now, field);
    if (fieldsBefore.has(id) || !kind || !kindsBefore.has(kind.id)) continue;
    edits.push({ op: "add-field", kind: label(kind), field: label(field), ...fieldSpec(field) });
  }
  for (const [id, edge] of edgesAfter) {
    const kind = declaredOn(now, edge);
    if (edgesBefore.has(id) || !kind) continue;
    edits.push({
      op: "add-relation",
      kind: label(kind),
      relation: label(edge),
      // Another app's kinds (FR-171) are named, not tied.
      to: edge["toAny"] === true ? "*" : (strings(edge, "toAnotherApp") ?? now.out(id, "to-kind").map(label)),
      ...(edge["cardinality"] === "one" ? { cardinality: "one" } : {}),
      ...(str(edge, "description") ? { description: str(edge, "description") } : {}),
      ...(str(edge, "inverse") ? { inverse: str(edge, "inverse") } : {}),
      ...(edge["appendOnly"] === true ? { appendOnly: true } : {}),
    });
  }
  // What cites a field (`cites`), once every field and relation it may name has arrived; a field or relation renamed or taken out took its citations with it.
  for (const [id, field] of fieldsAfter) {
    const kind = ownerOf(now, field);
    const old = fieldsBefore.get(id);
    const cites = str(field, "cites");
    const citedBefore = old ? str(old, "cites") : undefined;
    if (!kind || cites === citedBefore) continue;
    // A citation that only followed the field or relation it names, renamed or taken out: `editDocument` follows it there itself.
    if (old && citedBefore !== undefined) {
      const home = ownerOf(was, old)?.id;
      const named = [...fieldsBefore.values()].find((one) => label(one) === citedBefore && ownerOf(was, one)?.id === home) ?? [...edgesBefore.values()].find((one) => label(one) === citedBefore && declaredOn(was, one)?.id === home);
      const after = named ? (fieldsAfter.get(named.id) ?? edgesAfter.get(named.id)) : undefined;
      if (named && (after ? label(after) === cites : cites === undefined)) continue;
    }
    edits.push({ op: "set-cites", kind: label(kind), field: label(field), cites: cites ?? null });
  }

  // ── what no op says about a kind or a relation that stays ──
  for (const [id, kind] of kindsAfter) {
    const old = kindsBefore.get(id);
    if (!old) continue;
    const changed = new Set(KIND_PROPERTIES.filter((key) => !same(old[key], kind[key])).map((key) => KIND_WORDS[key]));
    for (const what of changed) findings.push(unsaid(`kinds.${label(kind)}`, `${label(kind)}'s ${what} changed; no edit says a kind's ${what} yet`));
  }
  // The people (FR-170): the kind that stops being them first, so a move is two edits that never say two kinds.
  const people = [...kindsAfter].flatMap(([id, kind]) => (kindsBefore.has(id) && (kindsBefore.get(id)!["people"] === true) !== (kind["people"] === true) ? [{ op: "set-people" as const, kind: label(kind), people: kind["people"] === true }] : []));
  edits.push(...people.sort((a, b) => Number(a.people) - Number(b.people)));
  // Who holds which role in which record (Graview HQ feature:f-sights-say-a-control-plane), on a kind that stays or one just added.
  const membershipsGone: DocumentEdit[] = [];
  for (const [id, kind] of kindsAfter) {
    const before = kindsBefore.get(id);
    const was = before ? membershipOf(label(kind), str(before, "membership")) : undefined;
    const is = membershipOf(label(kind), str(kind, "membership"));
    if (canonicalize(was ?? null) === canonicalize(is ?? null)) continue;
    const { kind: _kind, ...said } = is ?? { kind: "" };
    // One taken away is said after the policy that stops reading it (`membershipsGone`), or the change is refused half way.
    if (is) edits.push({ op: "set-membership", kind: label(kind), membership: said });
    else membershipsGone.push({ op: "set-membership", kind: label(kind), membership: null });
  }
  // What a request is let in by (Graview HQ feature:f-principal-names-its-grant): one said after the policy that stops asking of it, as a membership taken away is.
  for (const [id, kind] of kindsAfter) {
    const was = kindsBefore.get(id)?.["credential"] === true;
    const is = kind["credential"] === true;
    if (was === is) continue;
    if (is) edits.push({ op: "set-credential", kind: label(kind), credential: true });
    else membershipsGone.push({ op: "set-credential", kind: label(kind), credential: false });
  }
  // Never archived (FR-173), on a kind that stays or one just added: a kind starts out archived when set aside.
  for (const [id, kind] of kindsAfter) {
    const was = kindsBefore.get(id)?.["neverArchived"] === true;
    if (was !== (kind["neverArchived"] === true)) edits.push({ op: "set-archives", kind: label(kind), archives: was });
  }
  const stillThere = (read: Read, from: string, edge: string) =>
    read
      .out(from, edge)
      .filter((target) => now.node(target.id) !== undefined)
      .map((target) => target.id)
      .sort();
  for (const [id, edge] of edgesAfter) {
    const old = edgesBefore.get(id);
    if (!old) continue;
    const changed = EDGE_PROPERTIES.filter((key) => !same(old[key], edge[key]));
    if (!same(stillThere(was, id, "to-kind"), stillThere(now, id, "to-kind"))) changed.push("toAny");
    if (changed.length > 0) findings.push(unsaid(`kinds.${label(declaredOn(now, edge) ?? edge)}.edges.${label(edge)}`, `the ${label(edge)} relation's ${[...new Set(changed.map((key) => (key === "toAny" || key === "toAnotherApp" ? "far end" : key)))].join(" and ")} changed; an edit adds, renames and removes a relation, it does not change one`));
  }

  // ── acts and rules, against the document the edits so far make ──
  const middle = editDocument(document, edits);
  if (!middle.ok) return { edits, unsaid: findings };
  const mid = middle.document;
  const kindName = (node: Node | undefined) => (node ? label(node) : undefined);

  const actsBefore = new Map(was.ofKind("act").filter((act) => act["derived"] !== true).map((act) => [act.id, act]));
  const actsAfter = new Map(now.ofKind("act").filter((act) => act["derived"] !== true).map((act) => [act.id, act]));
  for (const [id, act] of actsBefore) if (!actsAfter.has(id) && mid.acts?.[label(act)]) edits.push({ op: "remove-act", act: label(act) });
  for (const [id, act] of actsAfter) {
    const old = actsBefore.get(id);
    if (!old) {
      const on = now.out(id, "on").map(label);
      const creates = kindName(now.out(id, "creates")[0]);
      const connects = kindName(now.out(id, "connects")[0]);
      const severs = kindName(now.out(id, "severs")[0]);
      edits.push({
        op: "add-act",
        act: label(act),
        ...(str(act, "title") ? { title: str(act, "title") } : {}),
        ...(str(act, "description") ? { description: str(act, "description") } : {}),
        ...(on.length > 0 ? { on: on.length === 1 ? on[0] : on } : {}),
        ...(creates ? { creates } : {}),
        ...(connects ? { connects } : {}),
        ...(severs ? { severs } : {}),
        ...(strings(act, "writes")?.length ? { writes: strings(act, "writes") } : {}),
        ...(act["destructive"] === true ? { destructive: true } : {}),
        ...(str(act, "fromTheOtherEnd") ? { fromTheOtherEnd: str(act, "fromTheOtherEnd") } : {}),
      });
      continue;
    }
    const changed: string[] = ACT_PROPERTIES.filter((key) => !same(old[key], act[key]));
    for (const edge of ["on", "creates", "connects", "severs"]) if (!same(stillThere(was, id, edge), stillThere(now, id, edge))) changed.push(edge);
    if (changed.length > 0) findings.push(unsaid(`acts.${label(act)}`, `the act ${label(act)} changed (${changed.join(", ")}); an edit adds or removes an act whole — remove it and add it again as it should be`));
  }

  /** Every field the studio renamed, by the names it had, in the order they can be walked one at a time. */
  const fieldRenames = fieldSteps;
  /** A rule's words as the studio's renames alone would leave them — its rename-field's own walk, over the declaration it opened on. */
  const renamedRule = (rule: Node, over: string): { require?: string | undefined; when?: string | undefined; says?: string | undefined } => {
    const text = { require: str(rule, "require"), when: str(rule, "when"), says: str(rule, "says") };
    if (fieldRenames.length === 0) return text;
    const kinds: Record<string, { fields: string[]; edges: Record<string, string[]> }> = {};
    for (const kind of was.ofKind("kind")) {
      kinds[label(kind)] = {
        fields: was.in(kind.id, "of").map(label),
        edges: Object.fromEntries(was.in(kind.id, "from-kind").map((edge) => [label(edge), was.out(edge.id, "to-kind").map(label)])),
      };
    }
    for (const change of fieldRenames) {
      for (const key of ["require", "when", "says"] as const) {
        const before = text[key];
        if (before === undefined) continue;
        const after = renameIn(kinds as DeclaredKinds, over, key === "says" ? { template: before } : { expression: before }, change);
        if (after !== undefined) text[key] = after;
      }
      const fields = kinds[change.kind]?.fields;
      const at = fields?.indexOf(change.from) ?? -1;
      if (fields && at >= 0) fields[at] = change.to;
    }
    return text;
  };
  const rulesBefore = new Map(was.ofKind("rule").map((rule) => [rule.id, rule]));
  const rulesAfter = new Map(now.ofKind("rule").map((rule) => [rule.id, rule]));
  const repairsOf = (read: Read, rule: Node) => [...read.out(rule.id, "repairs").map(label), ...(strings(rule, "derivedRepairs") ?? [])];
  const overOf = (read: Read, rule: Node) => (rule["wholeGraph"] === true ? "graph" : (kindName(read.out(rule.id, "over")[0]) ?? "graph"));
  for (const [id, rule] of rulesBefore) if (!rulesAfter.has(id) && mid.rules?.[label(rule)]) edits.push({ op: "remove-rule", rule: label(rule) });
  /** A coverage rule's walk as the node holds it (Roadmap f-rule-covers-every), or nothing. */
  const coversOf = (rule: Node) => (str(rule, "coversEvery") && str(rule, "coversThrough") ? { every: str(rule, "coversEvery")!, through: str(rule, "coversThrough")!, ...(str(rule, "coversVia") ? { via: str(rule, "coversVia")! } : {}) } : undefined);
  const sameCovers = (a: ReturnType<typeof coversOf>, b: ReturnType<typeof coversOf>) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const [id, rule] of rulesAfter) {
    const old = rulesBefore.get(id);
    const name = label(rule);
    if (!old) {
      if (!str(rule, "require") && !coversOf(rule)) {
        findings.push(unsaid(`rules.${name}`, `the rule ${name} says nothing that must hold; a document's rule is judged in words, so give it a "require" (or what it covers)`));
        continue;
      }
      const repairs = repairsOf(now, rule);
      edits.push({
        op: "add-rule",
        rule: name,
        ...(str(rule, "title") ? { title: str(rule, "title") } : {}),
        ...(str(rule, "description") ? { description: str(rule, "description") } : {}),
        over: overOf(now, rule),
        ...(str(rule, "when") ? { when: str(rule, "when") } : {}),
        ...(str(rule, "require") ? { require: str(rule, "require") } : { covers: coversOf(rule) }),
        ...(str(rule, "says") ? { says: str(rule, "says") } : {}),
        ...(repairs.length > 0 ? { repairs: repairs.map((act) => ({ act })) } : {}),
      });
      continue;
    }
    const kept = mid.rules?.[name];
    if (!kept) continue; // the edits took it with what it judged
    /*
     * A judgment that reads a renamed field was rewritten by the studio
     * AND by the edit; compared as the rule language prints it, the two
     * agree and nothing more is said. One the studio changed besides is the
     * rule given again whole, with the document's own repairs kept.
     */
    const wanted = { require: str(rule, "require"), when: str(rule, "when"), says: str(rule, "says") };
    /*
     * AGAINST THE RULE AS THE RENAMES LEFT IT. editDocument's rename
     * rewrites the prose around a field's name as well as the name ("was
     * due {due}" becomes "was renamed {renamed}") and the act named for it
     * (`set-budget` becomes `set-renamed`); the studio's rewrites only the
     * name. So the studio's copy is compared with the old rule put through
     * the studio's own renames, and a rule only a rename touched is the
     * document's — not said again in the studio's narrower words.
     */
    const renamed = renamedRule(old, overOf(was, old));
    const moved = (key: "require" | "when", text: string | undefined) => printed(text) !== printed(renamed[key]) && printed(text) !== printed(kept[key]);
    const judged = moved("require", wanted.require) || moved("when", wanted.when) || (wanted.says !== renamed.says && wanted.says !== kept.says) || (!sameCovers(coversOf(rule), coversOf(old)) && !sameCovers(coversOf(rule), kept.covers));
    const worded = str(rule, "title") !== str(old, "title") || str(rule, "description") !== str(old, "description");
    const repairs = repairsOf(now, rule);
    const repaired = !same([...repairsOf(was, old)].sort(), [...repairs].sort());
    const overId = (read: Read, node: Node) => (node["wholeGraph"] === true ? "graph" : (read.out(node.id, "over")[0]?.id ?? "graph"));
    if (overId(was, old) !== overId(now, rule)) {
      findings.push(unsaid(`rules.${name}.over`, `the rule ${name} judges another kind now; give it again under a new name instead`));
      continue;
    }
    if (!judged && !worded && !repaired) continue;
    if (!wanted.require && !coversOf(rule)) {
      findings.push(unsaid(`rules.${name}`, `the rule ${name} no longer says what must hold; a document's rule is judged in words`));
      continue;
    }
    /*
     * A REPAIR KEEPS THE DOCUMENT'S WORDS FOR IT — its label, and the name
     * the edits so far gave its act. The written repairs and the edited
     * ones are the same list, one for one, so an act the studio still
     * calls `set-budget` is kept under the name it has now, `set-cap`; an
     * act the studio added is given bare.
     */
    const written = document.rules?.[name]?.repairs ?? [];
    const edited = kept.repairs?.length === written.length ? kept.repairs : written;
    const keptRepairs = written.flatMap((repair, at) => (repairs.includes(repair.act) ? [edited[at] ?? repair] : []));
    const newRepairs = repairs.filter((act) => !written.some((repair) => repair.act === act)).map((act) => ({ act }));
    const allRepairs = [...keptRepairs, ...newRepairs];
    const { repairs: _repairs, when: _when, says: _says, require: _require, covers: _covers, ...rest } = kept;
    edits.push({
      op: "add-rule",
      rule: name,
      replace: true,
      ...rest,
      ...(worded && str(rule, "title") ? { title: str(rule, "title") } : {}),
      ...(worded && str(rule, "description") ? { description: str(rule, "description") } : {}),
      ...(wanted.require ? { require: wanted.require } : { covers: coversOf(rule) }),
      ...(wanted.when ? { when: wanted.when } : {}),
      ...(wanted.says ? { says: wanted.says } : {}),
      ...(allRepairs.length > 0 ? { repairs: allRepairs } : {}),
    });
  }

  // ── the strip a device offers (Roadmap f-device-nav-bar): what left it, what joined it, then each moved to its place ──
  const strip = (read: Read) =>
    read
      .ofKind("screen")
      .map((node) => ({ place: str(node, "place") ?? "", label: label(node), at: typeof node["at"] === "number" ? (node["at"] as number) : 0 }))
      .sort((a, b) => a.at - b.at);
  const stripBefore = strip(was);
  const stripAfter = strip(now);
  const kept = (screen: { place: string; label: string }) => stripAfter.some((one) => one.place === screen.place && one.label === screen.label);
  let order = stripBefore.filter(kept).map((screen) => screen.place);
  for (const screen of stripBefore) if (!kept(screen)) edits.push({ op: "remove-device-screen", place: screen.place });
  for (const screen of stripAfter) {
    if (order.includes(screen.place)) continue;
    edits.push({ op: "add-device-screen", screen: { place: screen.place, label: screen.label } });
    order.push(screen.place);
  }
  stripAfter.forEach((screen, at) => {
    if (order[at] === screen.place) return;
    edits.push({ op: "move-device-screen", place: screen.place, to: at });
    order = order.filter((place) => place !== screen.place);
    order.splice(at, 0, screen.place);
  });

  // ── what the policy, the lenses and the brand became, which no op says yet ──
  /* The view a lens draws that a studio node is (format 2: `views.items`), by its title and, where it stands on one kind, that kind. */
  const items = ((upgradeDocument(document).document as GraviewDocument).views?.["items"] ?? []) as readonly Record<string, unknown>[];
  const viewDrawnAs = (id: string): { readonly title: string; readonly on?: string } | undefined => {
    for (const item of items) {
      if (typeof item["title"] !== "string" || typeof item["draws"] !== "string" || item["draws"] === "list" || item["draws"].startsWith("view:")) continue;
      const on = typeof item["of"] === "string" ? item["of"] : undefined;
      if (lensNodeId({ name: item["draws"], title: item["title"], ...(on !== undefined ? { on } : {}), bindings: item["bindings"] } as LensIdentity) === id) return { title: item["title"], ...(on !== undefined ? { on } : {}) };
    }
    return undefined;
  };
  const outEdges = (reading: Reading, id: string) =>
    reading.edges
      .filter((edge) => edge.from === id && now.node(edge.to) !== undefined)
      .map((edge) => `${edge.kind}>${edge.to}`)
      .sort();
  for (const sort of OTHER_SORTS) {
    const had = new Map(was.ofKind(sort).map((node) => [node.id, node]));
    const has = new Map(now.ofKind(sort).map((node) => [node.id, node]));
    const ids = new Set([...had.keys(), ...has.keys()]);
    for (const id of ids) {
      const old = had.get(id);
      const node = has.get(id);
      const changed = !old || !node || !same(old, node) || !same(outEdges(before, id), outEdges(after, id));
      if (!changed) continue;
      /* A titled lens kept off the lists, or put back: `set-view-hidden`, when that is all that changed. */
      /* And one offering "Export CSV" or not: `set-view-export`, likewise — both when both changed and nothing else did. */
      const hiding = sort === "lens" && old !== undefined && node !== undefined && (old["hidden"] === true) !== (node["hidden"] === true);
      const exporting = sort === "lens" && old !== undefined && node !== undefined && (old["export"] === false) !== (node["export"] === false);
      if (old && node && (hiding || exporting)) {
        const { hidden: _was, export: _wasExported, ...oldRest } = old;
        const { hidden: _now, export: _nowExported, ...nodeRest } = node;
        const declared = viewDrawnAs(id);
        if (declared && same(oldRest, nodeRest) && same(outEdges(before, id), outEdges(after, id))) {
          const at = declared.on !== undefined ? { of: declared.on } : {};
          if (hiding) edits.push({ op: "set-view-hidden", title: declared.title, ...at, hidden: node["hidden"] === true });
          if (exporting) edits.push({ op: "set-view-export", title: declared.title, ...at, export: node["export"] !== false });
          continue;
        }
      }
      // A titled lens taken away is a place taken away: `remove-view`, the edit that takes back a lens the seat kept.
      if (sort === "lens" && old && !node) {
        const declared = viewDrawnAs(id);
        if (declared) {
          edits.push({ op: "remove-view", title: declared.title, ...(declared.on !== undefined ? { of: declared.on } : {}) });
          continue;
        }
      }
      const what = label((node ?? old)!);
      const verb = !old ? "is new" : !node ? "is gone" : "changed";
      findings.push(unsaid(sort === "brand" ? "brand" : sort === "lens" ? "lenses" : sort === "role" ? "roles" : "policy", `the ${sort} "${what}" ${verb}; no edit says ${sort === "brand" ? "a brand's name or typefaces" : `a ${sort}`} yet`));
    }
  }

  /*
   * WHO MAY DO AND SEE WHAT (FR-170): each grant and sight the studio
   * changed, said as `remove-grant` / `add-grant` (`remove-sight` /
   * `add-sight`). What one named before is read by what it names now — a
   * renamed act by its new name, a removed one gone, as the edits above
   * already left the document's — so only what the studio itself changed
   * is said.
   */
  const sorted = (names: readonly string[]) => [...names].sort();
  const named = (read: Read, from: string, edge: string) => sorted(read.out(from, edge).flatMap((node) => (now.node(node.id) ? [label(now.node(node.id)!)] : [])));
  /*
   * A kind's derived edit and remove are no act of the studio's, so a grant
   * naming one has no line to it: what the document's grant at that place
   * names and the studio holds no act for is read from the document, or the
   * grant read as naming no act and its change went unsaid.
   */
  const unheld = (g: Node): string[] => {
    const at = /^grant:(\d+)$/.exec(g.id);
    const held = at ? document.policy?.grants[Number(at[1]) - 1] : undefined;
    return held && Array.isArray(held.mutations) ? held.mutations.filter((act) => !was.node(`act:${act}`)) : [];
  };
  const grantOf = (read: Read, g: Node) => ({
    roles: g["everyone"] === true ? "*" : named(read, g.id, "lets"),
    mutations: g["allActs"] === true ? "*" : sorted([...named(read, g.id, "may"), ...unheld(g)]),
    ...(g["allKinds"] === true ? {} : { kinds: named(read, g.id, "allows-on") }),
    ...(str(g, "describe") ? { describe: str(g, "describe") } : {}),
    ...(g["self"] === true ? { self: true } : {}),
    ...(g["ownEnd"] === true ? { ownEnd: true } : {}),
    ...(typeof g["visitors"] === "boolean" ? { visitors: g["visitors"] } : {}),
    ...(Array.isArray(g["propose"]) && g["propose"].length > 0 ? { propose: (g["propose"] as string[]).includes("*") ? "*" : sorted((g["propose"] as string[]).map(String)) } : {}),
    ...(Array.isArray(g["except"]) && g["except"].length > 0 ? { except: sorted(exceptNow(read, (g["except"] as string[]).map(String))) } : {}),
    ...(str(g, "heldIn") !== undefined ? { heldIn: heldInOf(str(g, "heldIn")) } : {}),
  });
  // A sight's own words are the framework's alone: a document's sight has none to keep.
  const fieldsOf = (sight: Node, key: string) => (Array.isArray(sight[key]) && (sight[key] as unknown[]).length > 0 ? { [key]: (sight[key] as unknown[]).map(String) } : {});
  const sightOf = (read: Read, sight: Node) => ({
    roles: sight["everyone"] === true ? "*" : named(read, sight.id, "seen-by"),
    kinds: named(read, sight.id, "shows"),
    ...(sight["own"] === true ? { own: true } : {}),
    ...(str(sight, "via") ? { via: str(sight, "via") } : {}),
    ...fieldsOf(sight, "fields"),
    ...fieldsOf(sight, "hide"),
    ...(sight["bindsOwner"] === true ? { owner: "bound" } : {}),
    ...sightHeld(sight),
  });
  const policyOf = (read: Read) => ({
    grants: read.ofKind("grant").map((g) => grantOf(read, g)).filter((grant) => grant.mutations === "*" || grant.mutations.length > 0 || "propose" in grant),
    sees: read.ofKind("sight").map((sight) => sightOf(read, sight)).filter((sight) => sight.kinds.length > 0),
  });
  const [had, has] = [policyOf(was), policyOf(now)];
  /** What is in `a` and not in `b`, each as often as it is there more. */
  const less = (a: readonly object[], b: readonly object[]) => {
    const left = b.map((one) => canonicalize(one));
    return a.filter((one) => {
      const at = left.indexOf(canonicalize(one));
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
  };
  for (const [sort, op] of [["grants", "grant"], ["sees", "sight"]] as const) {
    // A removal names what the one removed leaves unsaid too — every kind, not only their own — so it never means a narrower twin as well.
    for (const part of less(had[sort], has[sort]) as Record<string, unknown>[]) {
      edits.push({ op: `remove-${op}`, ...part, ...(op === "grant" ? { kinds: part["kinds"] ?? "*", self: part["self"] ?? false, ownEnd: part["ownEnd"] ?? false, visitors: part["visitors"] ?? false } : { own: part["own"] ?? false }) });
    }
    for (const part of less(has[sort], had[sort])) edits.push({ op: `add-${op}`, ...part });
  }
  edits.push(...membershipsGone);

  return { edits, unsaid: findings };
}

/** The document the studio's changes make: the one it opened on with its edits applied, or why there is none. */
export function documentAfter(document: GraviewDocument, made: StudioEdits, options: { readonly by?: Principal } = {}): EditOutcome {
  if (made.unsaid.length > 0) return { ok: false, findings: made.unsaid };
  return editDocument(document, made.edits, options.by ? { by: options.by } : {});
}
