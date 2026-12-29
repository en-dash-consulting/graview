import { compileDocument } from "./compile-checked.js";
import type { CompileOptions } from "./compile.js";
import { checkTemplate, expandSetup, templateFrameFaceFindings, readGraviewTemplate, resolveAnswers, shiftSeed, withDefaults, type InstantiatedTemplate, type RefusedTemplate, type TemplateSeed } from "./graview-template.js";
import type { Finding } from "./findings.js";
import { seedLinks, uncitedValues } from "../cited.js";
import { uncitedFinding } from "./uncited-findings.js";
import { hostKeysOf } from "../host/mark.js";
import { error } from "./findings.js";
import { withoutWorkflowSetters } from "../workflows/setter.js";

/*
 * A TEMPLATE NEVER KEEPS A KIND IN THE HOST (Graview HQ feature:f-host-backed-kinds):
 * what it makes is a new app, which no host marked as its own — so `host` and
 * `by` are refused here whatever mark the caller holds.
 */
function keptInTheHost(document: unknown): Finding[] {
  const said = typeof document === "object" && document !== null ? hostKeysOf(document as never) : [];
  return said.map((path) => error("host-kind-not-system", `document.${path}`, "a template makes a new app, and only a declaration its host marked as its own can keep records in the host", "keep these records in the app: drop host (and by on its acts)"));
}

/**
 * AN EXAMPLE THAT HOLDS A CITED VALUE WITH NOTHING CITED (Roadmap
 * f-field-cites-marker), installed, teaches the uncited habit: a warning
 * `graview check` says of a template, never one that refuses installing it.
 */
function seedUncitedFindings(seed: TemplateSeed, compiled: Extract<ReturnType<typeof compileDocument>, { ok: true }>): Finding[] {
  const schema = compiled.app.schema;
  const index = new Map(seed.nodes.map((node, i) => [node.id, i]));
  return uncitedValues(schema, seed.nodes.filter((node) => schema.tryDefinition(node.kind)) as never, seedLinks(seed.nodes, seed.edges)).map((one) => uncitedFinding(one, `seed.nodes.${index.get(one.record)}.${one.field}`));
}

/*
 * Instantiating a template compiles its document WITH the checker, so it
 * lives beside the checked compile and is exported from
 * `@graview/core/check`, not from the document barrel a page imports.
 */
/**
 * WHAT IS WRONG WITH A TEMPLATE BEFORE ANYBODY ANSWERS IT — `graview check
 * template.json`: its shape, and what its questions, setup, examples and
 * views name against its document (handed in compiled, or compiled here).
 * No answers are judged; a document that does not compile is said by its
 * own compile, so only the template's shape is judged without one.
 */
export function templateFindings(raw: unknown, compiled?: Extract<ReturnType<typeof compileDocument>, { ok: true }>): Finding[] {
  const read = readGraviewTemplate(raw);
  if (!read.ok) return [...read.findings];
  const hosted = keptInTheHost(read.template.document);
  if (hosted.length > 0) return hosted;
  const judged = compiled ?? compileDocument(read.template.document);
  if (!judged.ok) return [];
  // And, said and never refused, an example holding a cited value with nothing cited (Roadmap f-field-cites-marker).
  // And a face its frame views are not lent (HQ f-view-served-font-weights-and-frames), said and never refused.
  return [...checkTemplate(read.template, judged), ...(read.template.seed ? seedUncitedFindings(read.template.seed, judged) : []), ...templateFrameFaceFindings(read.template, judged)];
}

/**
 * A template, made ready to install: its shape read, its document compiled
 * through the same compiler every document goes through, the answers held to
 * the questions, the setup expanded, and the example content judged against
 * the compiled schema. Everything is judged before anything happens; what
 * comes back is data a store applies.
 *
 * Setup may only create things or act on nothing: an answer can name a
 * category, never "the category made two steps ago".
 */
export function instantiateTemplate(raw: unknown, answers: Readonly<Record<string, unknown>> = {}, options: CompileOptions = {}): InstantiatedTemplate | RefusedTemplate {
  const read = readGraviewTemplate(raw);
  if (!read.ok) return read;
  // A new app's workflows are its own: none says who set it in the app the template was made from.
  const template = { ...read.template, document: withoutWorkflowSetters(read.template.document) };
  const hosted = keptInTheHost(template.document);
  if (hosted.length > 0) return { ok: false, findings: hosted };

  // Compiled as a new app: never under a host's mark.
  const { system: _never, app: _none, ...unmarked } = options;
  const compiled = compileDocument(template.document, unmarked);
  if (!compiled.ok) return { ok: false, findings: compiled.findings.map((f) => ({ ...f, path: f.path ? `document.${f.path}` : "document" })) };

  const authoring = checkTemplate(template, compiled);
  if (authoring.length > 0) return { ok: false, findings: authoring };

  const resolved = resolveAnswers(template.questions, answers);
  if (!resolved.ok) return { ok: false, findings: resolved.findings };

  const setup = expandSetup(template, resolved.answers);
  if (!setup.ok) return { ok: false, findings: setup.findings };

  const today = options.today?.() ?? new Date().toISOString().slice(0, 10);
  return {
    ok: true,
    template,
    document: compiled.document,
    compiled,
    answers: resolved.answers,
    setup: setup.calls,
    ...(template.seed ? { seed: shiftSeed({ ...template.seed, nodes: template.seed.nodes.map((n) => withDefaults(n, compiled.document)) }, compiled.document, today) } : {}),
  };
}
