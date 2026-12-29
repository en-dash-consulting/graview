import { documentOf, rememberDocument } from "../document/remembered.js";
import { unfoldedApp } from "../rooms/kind.js";
import type { HostView } from "../views/types.js";
import type { GraviewApp } from "../app.js";
import type { AnySchema } from "../schema/schema.js";
import { designFindings } from "../document/design-findings.js";
import { moreLines } from "../document/findings.js";
import { toDocument } from "../document/to-document.js";

/**
 * `note` is a QUESTION ASKED OUT LOUD, not a problem.
 *
 * Some things a checker can see are legitimate designs that the author
 * should nonetheless have looked at once: a lens written for this app and
 * never proved against another domain, a role name two vocabularies both
 * use, a kind unreachable on an empty graph. Filed as warnings they would
 * be warnings that can only ever be acknowledged, and those are the ones
 * people learn to scroll past — which costs the checker its authority on
 * the warnings that matter. So they have their own voice: counted, printed,
 * and never a failure.
 */
import {
  checkAccents,
  checkJobs,
  checkDevices,
  checkFindable,
  checkWorkflows,
  checkRooms,
  checkAliases,
  checkCites,
  checkTouchedNames,
  checkActsFromEnds,
  checkLosesNothing,
  checkBlankInstallation,
  checkEditableFields,
  checkUniqueFields,
  checkFigures,
  checkLensBindings,
  checkDeclaredLenses,
  checkPagesArrangement,
  checkMigrations,
  checkModelWritten,
  checkModules,
  checkPalette,
  checkPlots,
  checkPeople,
  checkPolicy,
  checkProviders,
  checkReadings,
  checkRoutes,
  checkSettings,
  checkShippedLenses,
  checkArrangement,
  checkViewSpecs,
  checkFrameFaces, checkViewWrites,
  checkComputed,
  checkHiddenReads,
  checkTypingAsks,
  checkFactRules,
  checkClockRules,
  checkFieldSight,
  checkCodeDescribes,
  checkForms,
  checkVisitorGrants,
  checkOwnIds,
  checkNoPolicyVisitors,
  checkPublishing,
  checkTidying,
  checkAddress,
} from "./check/index.js";
import type { CheckContext, Finding } from "./check/context.js";
import { checkHostKinds } from "./check/host-kinds.js";
import { checkContextOf } from "./check/context-of.js";
import { checkProtoNames } from "./check/proto-names.js";
import { personalLinks, type AppPlaces } from "../personal-links.js";

export type { Finding, Severity } from "./check/context.js";

export interface CheckResult {
  readonly app: string;
  readonly findings: readonly Finding[];
  readonly errors: number;
  readonly warnings: number;
  /** Questions asked out loud: never a failure, always worth one read. */
  readonly notes: number;
  readonly ok: boolean;
}

/**
 * The build-time safety net. Most of these mistakes are already typecheck
 * failures — an edge to an undeclared kind, a view for a kind nobody
 * declared — but a schema assembled dynamically, or an app mid-rename, can
 * slip past `tsc`. Every message names the file-level thing to change,
 * because the primary reader is an agent editing the declaration.
 */

/** What a host tells the checker beyond the declaration. */
export interface CheckOptions {
  /** The views the host keeps (`HostView`; a script view's manifest is one): what `view:<name>` in `pages` may name. Unsaid, such a name is a note. */
  readonly views?: readonly HostView[];
  /**
   * Whether the look is judged too (`designFindings`, Roadmap f-design-critic):
   * unsaid, yes. A document's compile judges its own document and says no here.
   */
  readonly design?: boolean;
  /**
   * WHAT THE APP ALREADY HOLDS, where the declaration is a change to one
   * that has records (its store's graph): what a declaration that would
   * take over records the framework keeps is judged by. A kind of the
   * app's own named `message` over the conversations with the AI it keeps
   * is then an error (`ai-room-kind-taken`), not a warning.
   */
  readonly held?: { nodesOfKind(kind: string): readonly unknown[] };
  /**
   * WHERE APPS LIVE, as the host that registered them says (Graview HQ
   * feature:f-any-record-reference): an app in a shared repository whose
   * relation goes to an app personal to this machine is an error
   * (`linked-personal`). `graview check` hands it from the local hub's
   * registry; unsaid, nothing is judged of it.
   */
  readonly places?: AppPlaces;
  /**
   * WHETHER THE APP'S LINK LETS PEOPLE IN SIGNED OUT, as its host says: a
   * grant to everyone that does not say whether it reaches them is then a
   * warning (`everyone-grant-visitors-unsaid`). Unsaid, the declaration is
   * asked (a site, or `findable` said outright).
   */
  readonly visitors?: boolean;
  /**
   * THE VERSION THIS DECLARATION FOLLOWS, where it is a change to one (the
   * studio's base): an act under a name a store or a room answers for
   * itself that it already declared is then a warning, as a document's
   * compile warns of one the document already held, and only one the
   * change gains is an error (`store-act-taken`). Unsaid, every one is an
   * error.
   */
  readonly previous?: { readonly mutations?: readonly { readonly name: string }[] };
}

/**
 * EVERY QUESTION A DECLARATION IS ASKED, in the order it is asked. Each
 * family of checks lives in `check/` and is handed the same context; the
 * order is the report's order, which is the order a person reads it in.
 */
export function checkApp<S extends AnySchema>(given: GraviewApp<S>, options: CheckOptions = {}): CheckResult {
  /*
   * THE APP AS ITS AUTHOR DECLARED IT, where the fold brought only what
   * every app is given for its conversations with the AI (Graview HQ
   * feature:f-conversations-in-the-graph): that kind, its acts and its
   * sights are the framework's, judged by their own tests, and the app is
   * asked what it was asked before. An app that declares rooms is judged
   * folded, as it always was.
   */
  const app = Object.keys(given.rooms ?? {}).length === 0 ? unfoldedApp(given) : given;
  // Still the document it was compiled from, for every check that reads it.
  const document = documentOf(given);
  if (app !== given && document && !documentOf(app)) rememberDocument(app, document);
  const findings: Finding[] = [];
  const add = (f: Finding) => findings.push(f);
  const ctx: CheckContext<S> = { ...checkContextOf(app, add, options.views), ...(options.held ? { held: options.held } : {}), ...(options.previous ? { previousActs: new Set((options.previous.mutations ?? []).map((mutation) => mutation.name)) } : {}) };

  // A name no object can hold as a key, before anything is looked up by one.
  checkProtoNames(ctx);
  // Kinds kept in the host, only for an app its host marked as its own: judged of the app as it was handed, by identity.
  checkHostKinds(given, add);
  // The address the app claims first (FR-243): who the app says it is, before what it holds.
  checkAddress(ctx);
  checkRoutes(ctx);
  checkShippedLenses(ctx);
  checkBlankInstallation(ctx);
  checkProviders(ctx);
  checkPlots(ctx);
  checkFigures(ctx);
  const writtenByAModel = checkModelWritten(ctx);
  checkSettings(ctx);
  checkMigrations(ctx);
  checkAccents(ctx);
  checkModules(ctx);
  checkReadings(ctx);
  checkActsFromEnds(ctx, writtenByAModel);
  checkLosesNothing(ctx);
  checkEditableFields(ctx);
  checkUniqueFields(ctx);
  checkPolicy(ctx);
  checkPeople(ctx);
  checkFieldSight(ctx);
  checkForms(ctx);
  checkVisitorGrants(ctx, options.visitors);
  checkOwnIds(ctx);
  checkNoPolicyVisitors(ctx, options.visitors);
  checkPublishing(ctx);
  checkTidying(ctx);
  checkPalette(ctx);
  checkLensBindings(ctx);
  checkDeclaredLenses(ctx);
  checkArrangement(ctx);
  checkPagesArrangement(ctx);
  checkViewSpecs(ctx);
  checkFrameFaces(ctx);
  checkViewWrites(ctx);
  checkCodeDescribes(ctx);
  checkComputed(ctx);
  checkHiddenReads(ctx);
  checkTypingAsks(ctx);
  checkFactRules(ctx);
  checkClockRules(ctx);
  checkJobs(ctx);
  checkDevices(ctx);
  checkFindable(ctx);
  checkWorkflows(ctx);
  checkRooms(ctx);
  checkAliases(ctx);
  checkCites(ctx);
  checkTouchedNames(ctx);
  // The look: places that repeat, more than a person scans, a home with nothing to read first — judged of the app written as a document.
  if (options.design !== false) {
    for (const f of designFindings(toDocument(app).document)) add({ severity: f.severity, code: f.code, where: f.path, message: f.message, fix: f.fix ?? "", ...(f.edits ? { edits: f.edits } : {}) });
  }
  dropAnsweredGlances(findings, "glance-unchosen", (f) => /^defineNode\("([^"]+)"\)/.exec(f.where)?.[1]);
  // A shared app pointed at a personal one, where the host says where apps live.
  if (options.places) {
    const where = (kind: string, relation: string) => (document ? `kinds.${kind}.edges.${relation}.to` : `defineNode("${kind}").fields.${relation}`);
    for (const f of personalLinks(app.schema as AnySchema, options.places)) add({ severity: "error", code: "linked-personal", where: where(f.kind, f.relation), message: f.message, fix: f.fix });
  }

  const errors = findings.filter((f) => f.severity === "error").length;
  const notes = findings.filter((f) => f.severity === "note").length;
  const warnings = findings.length - errors - notes;
  return { app: app.name, findings, errors, warnings, notes, ok: errors === 0 };
}

/**
 * A glance the main kind is told to choose by its design finding, with the
 * edit, need not be asked again as a note: once is enough, the louder one.
 */
export function dropAnsweredGlances<F extends { readonly code: string; readonly edits?: readonly Record<string, unknown>[] }>(findings: F[], glance: string, kindOf: (f: F) => string | undefined): void {
  const told = new Set(findings.filter((f) => f.code === "design-no-card-for-main-kind").flatMap((f) => (f.edits ?? []).map((edit) => edit["kind"])));
  if (told.size === 0) return;
  for (let i = findings.length - 1; i >= 0; i--) if (findings[i]!.code === glance && told.has(kindOf(findings[i]!))) findings.splice(i, 1);
}

export function formatFindings(result: CheckResult): string {
  if (result.findings.length === 0) {
    return `graview check: ${result.app} — no problems found.`;
  }
  const said = { error: "ERROR", warning: "warn ", note: "note " } as const;
  const lines = result.findings.map((f) => `${said[f.severity]} [${f.code}] ${f.where}\n` + `        ${f.message}\n        fix: ${f.fix}` + moreLines(f, "        "));
  return [
    `graview check: ${result.app}`,
    ...lines,
    `${result.errors} error(s), ${result.warnings} warning(s)${
      result.notes > 0 ? `, ${result.notes} note(s)` : ""
    }`,
  ].join("\n");
}
