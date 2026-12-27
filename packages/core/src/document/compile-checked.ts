import { documentRoomFindings } from "../rooms/findings.js";
import { documentMentionFindings } from "../rooms/mention-findings.js";
import { keptTalkIn } from "../rooms/held.js";
import { checkApp, dropAnsweredGlances } from "../cli/check.js";
import { designFindings } from "./design-findings.js";
import { actFindings } from "./act-findings.js";
import { nameMeansBothFindings } from "./guard-names.js";
import { derivesFindings } from "./derives-findings.js";
import { linkedFindings } from "./linked-findings.js";
import { connectionFindings } from "./connection-findings.js";
import { factFindings, roleFindings } from "./facts-and-roles.js";
import { computedFindings } from "./computed.js";
import { exprTypeFindings } from "./expr-type-findings.js";
import { brandFindings } from "./brand-check.js";
import { formatFindings } from "./format-findings.js";
import { frameworkPath, inDocumentText } from "./framework-path.js";
import { compileJudged, inDocumentWords, markedFor, readByName, type CompiledDocument, type CompileOptions, type RefusedDocument } from "./compile.js";
import { judgeDocument } from "./judge.js";
import { hasErrors, type Finding } from "./findings.js";
import { itemsOfDocument } from "./views.js";
import { viewBraces, viewKeys } from "./view-check.js";
import { viewItemShapeFindings } from "./view-items-shape.js";
import { withRightNames } from "./right-names.js";
import { namedByName } from "./named.js";
import { documentJobFindings } from "../job-findings.js";
import { devicesShapeFindings, documentDeviceFindings } from "../device-findings.js";
import { documentFindableFindings, findableShapeFindings } from "../findable.js";
import { documentWorkflowFindings } from "../workflows/findings.js";
import { documentAliasFindings } from "../alias-findings.js";
import { documentAddressFindings } from "./address-findings.js";
import { hostUseFindings } from "../host/findings.js";
import { storeActFindings } from "./store-act-findings.js";

/*
 * THE CHECKED COMPILE, in a module of its own: `compile.ts` is what a page
 * compiles a document with, and the checker it does not ask for — with
 * everything the checker reaches, the city among it — must not be reachable
 * from there, or a bundler places it in the page's first chunk (FR-57).
 * Exported from `@graview/core/check`.
 */
/**
 * A document, compiled and judged: its own sentences, then the framework's
 * `checkApp` over the app it compiles to — what a host does with a document
 * it is handed, and what `graview check` says of one.
 */
export function compileDocument(raw: unknown, options: CompileOptions = {}): CompiledDocument | RefusedDocument {
  // What its author is told is judged with its own sentences (`judge.ts`): a refusal says both, and a page's compile reaches neither.
  const compiled = compileJudged(raw, options, judgeDocument);
  const farCheck = options.resolveFarApp ? { resolveFarApp: options.resolveFarApp } : {};
  if (!compiled.ok) {
    // A range and the other end of a link are judged here too (FR-114, FR-115), so a refusal says all of what is wrong.
    const read = readByName(raw, markedFor(options)).document;
    // A name written in the other convention is told its right spelling (`right-names.ts`).
    const named = withRightNames(compiled.findings, raw);
    return { ok: false, findings: read ? [...named, ...actFindings(read), ...derivesFindings(read), ...computedFindings(read), ...exprTypeFindings(read), ...factFindings(read), ...roleFindings(read), ...formatFindings(read), ...linkedFindings(read), ...connectionFindings(read), ...documentJobFindings(read), ...devicesShapeFindings(read.devices), ...findableShapeFindings(read.findable), ...viewItemShapeFindings(read), ...documentRoomFindings(read, keptTalkIn(options.held)), ...documentMentionFindings(read), ...documentWorkflowFindings(read, farCheck), ...documentAliasFindings(read), ...documentAddressFindings(read), ...hostUseFindings(read, farCheck), ...storeActFindings(read, options.previous)] : named };
  }
  const { app } = compiled;
  // The document is handed out as plain data; the checks read its tables by name, as the compile did.
  const document = namedByName(compiled.document);
  // What the brand may hold (FR-124): a mark that could act or load, a face from off the list.
  // A block's key is its own in its view: a face claims it by that key.
  // A relation to another app's kinds (FR-171), said in the checker's words, not the page's.
  // The app's views as format 2 says them, and the format-1 shapes it refuses (`views.items`): judged here, with the checker, so a page that compiles without it carries none of their words.
  const own = [...viewItemShapeFindings(document), ...linkedFindings(document), ...actFindings(document), ...derivesFindings(document), ...formatFindings(document), ...computedFindings(document), ...exprTypeFindings(document), ...factFindings(document), ...roleFindings(document), ...brandFindings(document.brand, options.fonts ? { fonts: options.fonts } : {}), ...viewKeys(document.views, "views", undefined, itemsOfDocument(document)), ...connectionFindings(document, app as never), ...documentJobFindings(document), ...documentDeviceFindings(document, app), ...documentFindableFindings(document, app), ...documentRoomFindings(document, keptTalkIn(options.held)), ...documentMentionFindings(document), ...documentWorkflowFindings(document, farCheck), ...documentAliasFindings(document), ...documentAddressFindings(document), ...nameMeansBothFindings(document, app), ...hostUseFindings(document, farCheck), ...storeActFindings(document, options.previous)];
  if (hasErrors(own)) return { ok: false, findings: [...compiled.findings, ...own] };
  // Braces in a block's plain words (FR-99): asked here, with the checker, and not of a page that compiles without it.
  // The checker's sentence for an accent (FR-126) or a ground says what the compile's did, and more: once is enough.
  const said = compiled.findings.filter((f) => !(f.code === "brand" && ((f.path === "brand.accent" && own.some((o) => o.code === "brand-accent")) || (f.path === "brand.ground" && own.some((o) => o.code === "brand-ground")))));
  const findings: Finding[] = [...said, ...own, ...viewBraces(document.views, "views", undefined, itemsOfDocument(document))];
  // The look is judged of the document itself, in its own words and paths, so the framework's check is not asked it again.
  const check = checkApp(app, { ...(options.views ? { views: options.views } : {}), ...(options.visitors !== undefined ? { visitors: options.visitors } : {}), design: false });
  for (const f of check.findings) {
    // Said of the document in its own words, warned where it already held the act (`store-act-findings.ts`).
    if (f.code === "store-act-taken") continue;
    // Located and said in the document's own words: `acts.finish.on`, never `defineMutation("finish")`.
    const finding = { severity: f.severity === "error" ? "error" : f.severity === "warning" ? "warning" : "note", code: `check:${f.code}`, path: frameworkPath(f.where, document), message: inDocumentText(f.message, document), ...(f.fix ? { fix: inDocumentText(f.fix, document) } : {}), ...(f.edits ? { edits: f.edits } : {}), ...(f.details ? { details: inDocumentText(f.details, document) } : {}), ...(f.fixes ? { fixes: f.fixes } : {}) } as const;
    // The document already said it, at the same path (a blocks lens's words are held by both): once is enough.
    if (compiled.findings.some((said) => said.code === f.code && said.path === finding.path)) continue;
    findings.push(f.code === "glance-unchosen" ? inDocumentWords(finding, f.where, document) : finding);
  }
  findings.push(...designFindings(document));
  dropAnsweredGlances(findings, "check:glance-unchosen", (f) => /^kinds\.([^.]+)\./.exec(f.path)?.[1]);
  if (hasErrors(findings)) return { ok: false, findings };
  return { ...compiled, findings };
}
