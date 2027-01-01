import type { FarAppResolver } from "../workflows/far.js";
import { isTouchedField, TOUCHED_FIELDS } from "../graph/touched.js";
import { isBindingAct } from "../binding-served.js";
import { bindingActTaken, bindingUngranted } from "../binding-ungranted.js";
import { DERIVED_ACTS, derivedActOf, derivedActsOf, givenWhenNeverArchived, givenWhenNeverTidied, RELATION_ACTS, relationActName, relationActsOf } from "../mutations/derived-names.js";
import { documentRelations, givesRelationAct, renamedRelationAct } from "./relation-acts.js";
import * as z from "../schema/zod.js";
import type { Expr } from "./expr/parse.js";
import { ExprSyntaxError, parseExpr } from "./expr/parse.js";
import { printExpr } from "./expr/print.js";
import { dollarOf, SUBJECT_NAME } from "./expr/subject.js";
import { error, type Finding } from "./findings.js";
import { coerce } from "./migrate.js";
import { outsideRange, rangeWords } from "./range.js";
import { formatWords } from "./format-words.js";
import { formatFits, formatMisplaced } from "./format-rules.js";

/** Why a format is refused where it does not fit, in the checker's words (`field-format`). */
const refusedFormat = (format: string, type: string): string => {
  const { sentence, fix } = formatMisplaced(format, type);
  return `${sentence}; ${fix}`;
};
import { farEnd } from "./far-end.js";
import { jobFindings, jobWorldOfDocument } from "../job-findings.js";
import { JobSpec } from "./purpose-spec.js";
import { JOB_BAR_MOST } from "../job-shape.js";
import { DeviceScreenSpec } from "./devices-spec.js";
import { deviceFindings } from "../device-findings.js";
import { screenGo, screenPlaceOf, type ScreenPlace } from "../device-screens.js";
import { placesOf } from "../app-places.js";
import type { GraviewApp } from "../app.js";
import { compileDocumentWithoutCheck } from "./compile.js";
import { keepNamesByName, namedByName } from "./named.js";
import { viewsPolicyBreaks, type ViewPolicyLoss } from "../revisions/policy-views.js";
import { sightNotices, viewActNotices, type ChangeNotice } from "./sight-notices.js";
import { VISITOR_SEAT } from "../views/seen-by-role.js";
import { declaredRolesOf, rolesListFindings } from "../views/roles-list.js";
import { WORKFLOW_JUDGING } from "../workflows/judging.js";
import { documentOwnersOf, workflowSetterOf, workflowSetterRefusal } from "../workflows/setter.js";
import { changeBeyondItsMaker, fillsBeyondItsMaker } from "./maker-reach.js";
import type { Principal } from "../permissions/types.js";
import { aliasWord, documentAliasFindings } from "../alias-findings.js";
import { humanizeField, withArticle } from "../schema/define-node.js";
import { ConnectionSpec, connectionKinds } from "./connection-spec.js";
import { linkedRelationFindings } from "./linked-relation-findings.js";
import { linkedEdges, linkedRelationOfSpec, reachesAnotherApp, type LinkedRelation } from "../schema/linked.js";
import {
  ActSpec,
  ALIAS,
  MOST_ALIASES,
  MOST_COMPUTED,
  EDGE_NAME,
  EdgeSpec,
  FIELD_NAME,
  FIELD_TYPES,
  UNIQUE_TYPES,
  FORMAT_VERSION,
  FieldSpec,
  FormSpec,
  GrantSpec,
  KindSpec,
  MembershipSpec,
  NAME,
  RuleSpec,
  SightSpec,
  type FieldType,
  type GraviewDocument,
} from "./schema.js";
import { mapBindingsWords, mapProblemOf, mapProblemWords } from "../map-words.js";
import { SHIPPED_LENSES, isShippedLens, mapCoordinatesOf, SHIPPED_LENS_NAMES, TIMELINE_AXIS_ROLES, timelineBindingsWords, unknownLensOption, viewReference } from "../places.js";
import { LENSES_THAT_LIST, listsRecords } from "../lenses-that-list.js";
import { placeSlug, VIEW_REFERENCE, type HostView, type KindList } from "../views/types.js";
import { documentListFields, kindListFindings, kindListWords, listGroup, listSort, sortTypeOfDocumentField } from "../kind-list.js";
import { computedOf, validateComputed } from "./computed.js";
import type { TemplatePart } from "./template.js";
import { parseTemplate, templateBraces, TemplateError } from "./template-parse.js";
import { VIEW_SLOTS } from "./views.js";
import { validateViews } from "./view-check.js";
import { brandFindings, emojiIconSentence, groundWords, splashSentence, subtitleSentence, viewsCssSentence, viewsFontsSentence, viewsMotionSentence } from "./brand-check.js";
import { darkLogoSentence, logoParts } from "./logo.js";
import { emojiOf } from "../theme/marks.js";
import { canonicalize } from "./canonical.js";
import { quotedAtTheEnd } from "./quote.js";
import { isRecord as isObject } from "./respell.js";
import { upgradeDocument } from "./upgrade.js";
import { kindsALensStandsOn, ofSaid } from "./lens-stands-on.js";
import { refName } from "./compiled.js";
import { isStoreActName, storeActRename, storeActTaken, talkMayCome } from "../store-act-names.js";
import { kindUnnamed } from "./kind-unnamed.js";
import { MESSAGE_KIND, type RoomDeclaration } from "../rooms/shape.js";
import { documentRoomFindings } from "../rooms/findings.js";
import { PERSONA_HELD_FIELDS, PERSONA_OWNER, PERSONA_RULES } from "../rooms/persona-acts.js";
import { formAddedSentence, formChangedSentence, formRemovedSentence } from "./form-words.js";
import { roomAddedSentence, roomChangedSentence, roomRemovedSentence } from "./room-words.js";
import { derivesSentence, localeSentence, timeZoneSentence } from "./diff.js";
import { accentProblem } from "../theme/accent.js";
import { darkPageFor, groundProblem } from "../theme/ground-check.js";
import type { Ground } from "../theme/ground.js";
import { pageFieldFindings, pageNames, renamedOnPage, withoutOnPage } from "./page-fields.js";

/** Whether a field or a computed field is said as money: its format, or a unit that is a currency. */
const isMoney = (f: Record<string, unknown>): boolean => f["format"] === "money" || (f["format"] === undefined && typeof f["unit"] === "string" && /^[A-Z]{3}$/.test(f["unit"]));
import { capitalize, listed as listOf } from "../capital.js";
import { quoted } from "./quote.js";
import { grantHeldInProblems, membershipProblems, sightConditionProblems } from "./sight-conditions.js";
import { testsOf } from "../permissions/conditions/types.js";
import { FIRST_GRANT, FIRST_SIGHT, VISITOR_UNDECLARED, grantBody, grantGone, grantSentence, NO_GRANT_LEFT, NO_SIGHT_LEFT, membershipSentence, credentialSentence, mentionableSentence, peopleKinds, peopleSentence, appTidyingSentence, visitorVotesSentence, archivesSentence, tidyingSentence, nounWords, pluralWords as pluralOf, sightGone, sightSentence, sightWords, whoWords, type GrantWords, type SightWords } from "./policy-words.js";
import { own, plainData } from "../own.js";
import { navFindings, navSentences } from "../nav-findings.js";

/** What a change took out of the grants' `except`, said with it (`Editor.sayExceptsDropped`): the acts, and whether a grant was left keeping none out. */
interface ExceptsDropped {
  readonly acts: string[];
  emptied: boolean;
}

/** A grant with these acts, gone from the app, gone from what it keeps out too (`except`): none left, it keeps nothing out. Each act taken out is told to `dropped`. */
function withoutExcepted(grant: Doc, gone: readonly string[], dropped: ExceptsDropped): Doc {
  if (!Array.isArray(grant.except) || !grant.except.some((act: string) => gone.includes(act))) return grant;
  for (const act of grant.except as string[]) if (gone.includes(act) && !dropped.acts.includes(act)) dropped.acts.push(act);
  const except = grant.except.filter((act: string) => !gone.includes(act));
  if (except.length > 0) return { ...grant, except };
  dropped.emptied = true;
  const { except: _except, ...rest } = grant;
  return rest;
}

/*
 * STRUCTURAL EDITS — a closed vocabulary for changing what an app declares.
 *
 * A JSON Patch says WHERE in the document to change something; an edit says
 * WHAT the change is ("rename vendor's quote to price"), and so it can do
 * everything the change means: a rename sets `renamedFrom` so the records'
 * values move, AND rewrites every place that names the old name — rule
 * expressions (parsed, renamed in the tree, printed back: never a regular
 * expression over the text), templates, acts, the lifecycle, policy, lenses,
 * pages and views. A removal takes with it what can no longer stand (an act
 * that only wrote the removed field, a rule that judged it, a view block
 * that showed it) and says so. The result is a document; the caller
 * compiles, checks and previews it like any other.
 *
 * `fill` on add-field gives existing records a value: it is carried beside
 * the document (EditOutcome.fills) to the migration planner, which applies
 * it in the same migration op as the rest of the change (planMigration's
 * `fills`). It never enters the document.
 */

export interface Fill {
  readonly kind: string;
  readonly field: string;
  /** A constant for every record that has no value. */
  readonly value?: unknown;
  /** Or: copy from another field of the same record (after the change's renames). */
  readonly from?: string;
}

export type EditOutcome =
  | {
      readonly ok: true;
      readonly document: GraviewDocument;
      readonly said: readonly string[];
      readonly fills: readonly Fill[];
      /**
       * The format the handed document was written in, where it was older
       * than this build's: the change is made, and written, in the current
       * format (format 2 says an app's views as `views.items`), and `said`
       * says so first. A host that keeps the document keeps it moved.
       */
      readonly upgraded?: number;
      /**
       * Where the host handed its views (`EditOptions.views`): every one of
       * them as it stands after the change — a manifest that read a name the
       * change renamed reads the new one, the rest as they were, none with
       * its `source` — for the host to keep in the same change as the
       * document, so one undo takes both back (HQ
       * feature:f-rename-carries-kept-views).
       */
      readonly views?: readonly HostView[];
      /** Each of those views the change reaches: its manifest carried (`moved`), its source still naming an old key (`sourceNames`), or both. */
      readonly carried?: readonly CarriedView[];
      /** Each of those views a change to the policy or the people takes an act it calls or a kind it reads from, for a role it is drawn for (`viewsPolicyBreaks`), as `said` says it. */
      readonly policyBreaks?: readonly ViewPolicyLoss[];
      /**
       * WHAT A CHANGE TO WHO SEES WHAT DOES THAT NOBODY ASKED FOR (Graview HQ
       * feature:f-sights-sharp-edges), each a warning naming what it reaches,
       * for a host to show before it applies the change, and said in `said`
       * too: a kind no sight names any more (`kinds-no-sight-names`), a sight
       * that keeps records to each seat's own and leaves the owner every one
       * (`owner-sees-every-record`), and each kept view handed with its
       * `source` that asks for acts from its code, which the change leaves
       * refused unless pressed (`view-acts-from-code`); and a kind the change
       * adds that has no name field and no label (`kind-unnamed`).
       */
      readonly notices?: readonly ChangeNotice[];
    }
  | { readonly ok: false; readonly findings: readonly Finding[] };

/** A kept view a rename reaches: what its manifest read and reads now (none where only its source names an old key), and the old names its source still says. */
export interface CarriedView {
  readonly name: string;
  readonly title?: string;
  /** Its manifest as the host kept it (without its source). */
  readonly was: HostView;
  /** Its manifest as the change leaves it. */
  readonly manifest: HostView;
  /** Each name it read that the change renamed, and the name it reads now, in the change's order. */
  readonly moved: readonly { readonly from: string; readonly to: string }[];
  /** The old names its source still says, where the host handed the source: the script is the host's to change, never the edit's. */
  readonly sourceNames: readonly string[];
}

/** What an edit is judged against beyond the document itself. */
export interface EditOptions {
  /** Web fonts the host serves itself, beyond `DOCUMENT_FONTS`: what `compileDocument(…, { fonts })` is told, so an edit takes what a compile would. */
  readonly fonts?: readonly string[];
  /**
   * The views the host keeps (`HostView`; a script view's manifest is one):
   * what `arrange-pages` may name in `order`, `first` and `primary` — by
   * its manifest name or its title, written as `view:<name>`. Unsaid, only
   * `view:<name>` names one, taken on the host's word. A rename of a kind,
   * a field, a relation or an act carries each manifest that reads it
   * (`EditOutcome.views`, `EditOutcome.carried`), and says which views'
   * sources, where handed, still name the old key.
   */
  readonly views?: readonly HostView[];
  /**
   * What the host knows of another app a workflow's step names
   * (`@<address>/<kind or act>`, `FarAppResolver` on `@graview/core/workflows`):
   * an `add-workflow` or `set-workflow` is then refused for an app, a kind,
   * an act or an argument that app lacks, as `compileDocument(…, { resolveFarApp })`
   * refuses it. Unsaid, such a name is held to its shape alone.
   */
  readonly resolveFarApp?: FarAppResolver;
  /**
   * THE SEAT THE CHANGE IS MADE BY, where the host knows it: an
   * `add-workflow` or `set-workflow` writes it on the workflow (`setBy`),
   * and is refused where the workflow would act with more than that seat
   * may (`workflow-beyond-its-setter`). A host that lets anybody but the
   * app's owner change the declaration says it on every change. Unsaid,
   * the workflow is the declaration's own, and says no setter.
   */
  readonly by?: Principal;
}

/** Every role a document declares, as `declaredRolesOf` reads a compiled app: its roles, its grants' and sights', and each visitor form's. */
function declaredRolesOfDocument(doc: Doc): readonly string[] {
  const forms = isObject(doc.forms) ? Object.fromEntries(Object.entries(doc.forms as Doc).filter(([, form]) => isObject(form))) : undefined;
  return declaredRolesOf({ policy: { grants: [], ...(doc.policy as object | undefined), ...(Array.isArray(doc.roles) ? { roles: doc.roles as string[] } : {}) } as never, forms: forms as never });
}

/**
 * A ROLE A CHANGE TAKES AWAY WHILE A PLACE STILL NAMES IT (Graview HQ
 * feature:f-role-removal-refused-while-a-place-names-it): a lens or a view
 * drawn for a role nobody can hold any more is drawn for nobody, so the
 * change is refused, naming each, unless it takes the role off them too.
 */
function rolesStillNamed(before: Doc, after: Doc, views: readonly HostView[], at: string): readonly Finding[] {
  const now = declaredRolesOfDocument(after);
  const gone = declaredRolesOfDocument(before).filter((role) => role !== VISITOR_SEAT && !now.includes(role));
  const findings: Finding[] = [];
  for (const role of gone) {
    // A view drawn for it — a picture, or a kind's own list (Graview HQ feature:f-kind-list-roles).
    const lenses = itemsIn(after)
      .filter((item) => Array.isArray(item["roles"]) && (item["roles"] as unknown[]).includes(role) && (!isListView(item) || (isObject(after.kinds) && (after.kinds as Doc)[String(item["of"])] !== undefined)))
      .map((item) => (isListView(item) ? `the list of ${pluralWords(after, String(item["of"]))}` : `the lens "${String(item["title"] ?? item["id"])}"`));
    const named = views.filter((view) => Array.isArray(view.roles) && view.roles.includes(role)).map((view) => `the view "${view.title ?? view.name}"`);
    const places = [...lenses, ...named];
    if (places.length === 0) continue;
    findings.push(
      error(
        "place-role-undeclared",
        at,
        `this change takes away the role "${role}", which ${listOf(places)} ${places.length === 1 ? "is" : "are"} still drawn for, so ${places.length === 1 ? "it" : "they"} would be drawn for nobody`,
        lenses.length > 0
          ? `take "${role}" off ${listOf(lenses)} in the same change ({"op": "set-view-roles", "title": …, "roles": [...] or null})${named.length > 0 ? `, and off ${listOf(named)}'s manifest first` : ""}, or keep the role`
          : `take "${role}" off ${listOf(named)}'s manifest first, or keep the role`,
      ),
    );
  }
  return findings;
}

/** The ops, for tool schemas and the guide. */
export const EDIT_OPS = [
  "add-kind",
  "rename-kind",
  "remove-kind",
  "add-field",
  "rename-field",
  "retype-field",
  "set-options",
  "set-range",
  "set-format",
  "set-required",
  "set-default",
  "set-repeats",
  "set-cites",
  "set-unique",
  "remove-field",
  "add-relation",
  "rename-relation",
  "remove-relation",
  "add-act",
  "remove-act",
  "add-rule",
  "remove-rule",
  "set-brand",
  "set-name",
  "set-description",
  "set-notes",
  "set-label",
  "set-describe",
  "set-view",
  "rename-view",
  "set-glance",
  "set-page-fields",
  "add-view",
  "remove-view",
  "set-view-hidden",
  "set-view-export",
  "set-view-roles",
  "set-home",
  "arrange-pages",
  "set-nav",
  "set-computed",
  "set-people",
  "set-membership",
  "set-credential",
  "set-archives",
  "set-tidying",
  "set-app-tidying",
  "set-derives",
  "add-grant",
  "remove-grant",
  "add-sight",
  "remove-sight",
  "set-purpose",
  "add-job",
  "edit-job",
  "remove-job",
  "add-device-screen",
  "move-device-screen",
  "remove-device-screen",
  "add-alias",
  "set-aliases",
  "set-connection",
  "add-workflow",
  "set-workflow",
  "remove-workflow",
  "pause-workflow",
  "resume-workflow",
  "set-form",
  "remove-form",
  "add-room",
  "set-room",
  "remove-room",
  "set-mentionable",
  "add-persona-kind",
] as const;
export type EditOp = (typeof EDIT_OPS)[number];

/** One edit as `editDocument` takes it: an op from EDIT_OPS and that op's own keys. */
export type DocumentEdit = { readonly op: EditOp } & { readonly [key: string]: unknown };

/** Words the rule language keeps: a field or relation renamed to one could not be named in a rule. */
const KEYWORDS = new Set(["and", "or", "not", "in", "where", "true", "false", "null"]);
const MAX_EDITS = 50;
/** A view's name, as a worker view's manifest must say it (`@graview/guest`'s `manifestFindings`). */
const VIEW_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;

// ── shapes ─────────────────────────────────────────────────────────────────

/*
 * Each op's shape, built the first time an edit is read rather than when the
 * module loads: a Worker or a page that imports the document format and
 * never edits one does not build sixty zod schemas to get there.
 */
function buildShapes(): Record<EditOp, z.ZodMiniType> {
  const kindName = z.string().check(z.regex(NAME, 'kind names are lower-case words joined by hyphens, like "guest-list"'));
  const listKey = z.string().check(z.minLength(1), z.maxLength(120));
  const listDirection = z.optional(z.enum(["asc", "desc"]));
  const listSortShape = z.union([listKey, z.strictObject({ by: listKey, direction: listDirection, then: z.optional(z.union([listKey, z.strictObject({ by: listKey, direction: listDirection })])) })]);
  const listGroupShape = z.union([listKey, z.strictObject({ by: listKey, order: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(80))).check(z.maxLength(40))), closed: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(80))).check(z.maxLength(40))) })]);
  const fieldName = z.string().check(z.regex(FIELD_NAME, 'field names are one word or camelCase, like "dueDate"'));
  const edgeName = z.string().check(z.regex(EDGE_NAME, 'relation names are one camelCase word, like "tendedBy"'));
  const actName = z.string().check(z.regex(NAME, 'act names are lower-case words joined by hyphens, like "mark-paid"'));
  const lensTitle = z.string().check(z.minLength(1), z.maxLength(80));
  const jobName = z.string().check(z.regex(NAME, 'job names are lower-case words joined by hyphens, like "unbooked-soon"'));
  const formName = z.string().check(z.regex(NAME, 'form names are lower-case words joined by hyphens, like "sign-up"'));
  const roomName = z.string().check(z.regex(NAME, 'a room\'s address word is lower-case words joined by hyphens, like "household"'));
  const roomTitle = z.string().check(z.minLength(1), z.maxLength(80));
  const roomRoles = z.array(z.string().check(z.minLength(1), z.maxLength(80))).check(z.maxLength(40));
  const roomDescription = z.string().check(z.minLength(1), z.maxLength(500));
  const roomAbout = z.string().check(z.minLength(1), z.maxLength(80));
  /** A room's parts beside its title, as `rooms.<id>` says them (`rooms/shape.ts`). */
  const roomParts = {
    description: z.optional(roomDescription),
    about: z.optional(roomAbout),
    read: z.optional(roomRoles),
    post: z.optional(roomRoles),
    moderate: z.optional(roomRoles),
    mentions: z.optional(z.boolean()),
    to: z.optional(z.literal("owners")),
  };

  return {
    "add-kind": z.looseObject({ op: z.literal("add-kind"), kind: kindName, act: z.optional(z.boolean()) }),
    "rename-kind": z.strictObject({ op: z.literal("rename-kind"), kind: kindName, to: kindName, noun: z.optional(z.string().check(z.minLength(1), z.maxLength(40))), plural: z.optional(z.string().check(z.minLength(1), z.maxLength(40))) }),
    "remove-kind": z.strictObject({ op: z.literal("remove-kind"), kind: kindName }),
    "add-field": z.looseObject({ op: z.literal("add-field"), kind: kindName, field: fieldName, fill: z.optional(z.unknown()), spec: z.optional(z.record(z.string(), z.unknown())) }),
    "rename-field": z.strictObject({ op: z.literal("rename-field"), kind: kindName, field: fieldName, to: fieldName }),
    "retype-field": z.strictObject({ op: z.literal("retype-field"), kind: kindName, field: fieldName, type: z.enum(FIELD_TYPES), options: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(80))).check(z.minLength(1), z.maxLength(100))), multiple: z.optional(z.boolean()), of: z.optional(z.enum(["string", "number", "date", "image", "video", "file"])), format: z.optional(z.enum(["money", "percent", "duration", "markdown"])) }),
    "set-options": z.strictObject({ op: z.literal("set-options"), kind: kindName, field: fieldName, add: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(80)))), remove: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(80)))), labels: z.optional(z.record(z.string().check(z.minLength(1), z.maxLength(80)), z.union([z.string().check(z.minLength(1), z.maxLength(80)), z.null()]))) }),
    "set-format": z.strictObject({ op: z.literal("set-format"), kind: kindName, field: fieldName, format: z.optional(z.union([z.enum(["money", "percent", "duration", "markdown"]), z.null()])), unit: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(12)), z.null()])), places: z.optional(z.union([z.literal(0), z.null()])) }),
    "set-range": z.strictObject({ op: z.literal("set-range"), kind: kindName, field: fieldName, min: z.optional(z.union([z.number(), z.null()])), max: z.optional(z.union([z.number(), z.null()])), step: z.optional(z.union([z.number().check(z.positive()), z.null()])) }),
    "set-required": z.strictObject({ op: z.literal("set-required"), kind: kindName, field: fieldName, required: z.boolean() }),
    "set-default": z.strictObject({ op: z.literal("set-default"), kind: kindName, field: fieldName, default: z.unknown() }),
    "set-repeats": z.strictObject({ op: z.literal("set-repeats"), kind: kindName, field: fieldName, repeats: z.boolean() }),
    "set-cites": z.strictObject({ op: z.literal("set-cites"), kind: kindName, field: fieldName, cites: z.union([z.string().check(z.minLength(1), z.maxLength(80)), z.null()]) }),
    "set-unique": z.strictObject({ op: z.literal("set-unique"), kind: kindName, field: fieldName, unique: z.union([z.literal(true), z.strictObject({ asWritten: z.optional(z.literal(true)), within: z.optional(z.union([z.enum(["app", "sight"]), edgeName])) }), z.null()]) }),
    "remove-field": z.strictObject({ op: z.literal("remove-field"), kind: kindName, field: fieldName }),
    "add-relation": z.looseObject({ op: z.literal("add-relation"), kind: kindName, relation: edgeName }),
    "rename-relation": z.strictObject({ op: z.literal("rename-relation"), kind: kindName, relation: edgeName, to: edgeName }),
    "remove-relation": z.strictObject({ op: z.literal("remove-relation"), kind: kindName, relation: edgeName }),
    "add-act": z.looseObject({ op: z.literal("add-act"), act: actName, replace: z.optional(z.boolean()) }),
    "remove-act": z.strictObject({ op: z.literal("remove-act"), act: actName }),
    "add-rule": z.looseObject({ op: z.literal("add-rule"), rule: actName, replace: z.optional(z.boolean()) }),
    "remove-rule": z.strictObject({ op: z.literal("remove-rule"), rule: actName }),
    "set-brand": z.strictObject({
        op: z.literal("set-brand"),
        accent: z.optional(z.union([z.string(), z.null()])),
        // The page background (Roadmap f-brand-ground): one color, or one for each scheme; null for Graview's.
        ground: z.optional(z.union([z.string(), z.strictObject({ light: z.optional(z.string()), dark: z.optional(z.string()) }), z.null()])),
        name: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(60)), z.null()])),
        currency: z.optional(z.union([z.string(), z.null()])),
        locale: z.optional(z.union([z.string(), z.null()])),
        // An IANA time zone its instants are said in (Roadmap f-app-time-zone).
        timeZone: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(64)), z.null()])),
        // The rest of the brand (FR-124, FR-125): each as the document holds it, null to clear it.
        logo: z.optional(z.union([
          z.string().check(z.minLength(1)),
          z.strictObject({ src: z.string().check(z.minLength(1)), alt: z.optional(z.string().check(z.minLength(1), z.maxLength(120))) }),
          // One for each scheme; with no dark one, `darkFallback: "invert"` asks for the light one inverted in the dark.
          z.strictObject({ light: z.string().check(z.minLength(1)), dark: z.optional(z.string().check(z.minLength(1))), alt: z.optional(z.string().check(z.minLength(1), z.maxLength(120))), darkFallback: z.optional(z.literal("invert")) }),
          z.null(),
        ])),
        favicon: z.optional(z.union([z.string().check(z.minLength(1)), z.strictObject({ emoji: z.string() }), z.null()])),
        typography: z.optional(z.union([z.strictObject({ display: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(200)), z.null()])), body: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(200)), z.null()])), mono: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(200)), z.null()])) }), z.null()])),
        shape: z.optional(z.union([z.strictObject({ radius: z.optional(z.union([z.number().check(z.gte(0), z.lte(32)), z.null()])), density: z.optional(z.union([z.number().check(z.gte(0.75), z.lte(1.5)), z.null()])) }), z.null()])),
        accents: z.optional(z.union([z.record(z.string(), z.union([z.number().check(z.gte(0), z.lte(360)), z.null()])), z.null()])),
        scheme: z.optional(z.union([z.enum(["light", "dark", "auto"]), z.null()])),
        // Whether the home draws the description as the line under the name (Roadmap f-home-subtitle-separate): false keeps it off, true or null draws it again.
        subtitle: z.optional(z.union([z.boolean(), z.null()])),
        // The opening screen (Roadmap f-splash-in-document), whole; null for Graview's own.
        splash: z.optional(z.union([z.strictObject({ style: z.string(), image: z.optional(z.string().check(z.minLength(1))), title: z.optional(z.string().check(z.minLength(1), z.maxLength(80))), kicker: z.optional(z.string().check(z.minLength(1), z.maxLength(80))), shader: z.optional(z.string().check(z.minLength(1), z.maxLength(40))), scheme: z.optional(z.enum(["light", "dark", "device"])) }), z.null()])),
        // What every worker view inherits (Roadmap f-app-wide-view-theme): a stylesheet that wins over each view's own (its length the sanitizer's to refuse, in `brandFindings`), and a fade between records; null clears either, or all of it.
        views: z.optional(z.union([
            z.strictObject({
                css: z.optional(z.union([z.string().check(z.minLength(1)), z.null()])),
                motion: z.optional(z.union([z.enum(["none", "fade"]), z.null()])),
                // The faces it lends its views, whole (Roadmap f-view-authoring-friction-2026-11); judged by `brandFindings` (brand-views-font) as the stylesheet is.
                fonts: z.optional(z.union([z.array(z.strictObject({ family: z.string().check(z.minLength(1)), src: z.optional(z.string().check(z.minLength(1))), weight: z.optional(z.union([z.number(), z.string()])), style: z.optional(z.enum(["normal", "italic"])) })), z.null()])),
              }),
            z.null(),
          ])),
      }),
    "set-name": z.strictObject({ op: z.literal("set-name"), name: z.string().check(z.minLength(1), z.maxLength(80)) }),
    "set-description": z.strictObject({ op: z.literal("set-description"), description: z.union([z.string().check(z.minLength(1), z.maxLength(500)), z.null()]) }),
    // Notes for the app's maintainers on a kind, a field, a relation, a rule or a named sight (Graview HQ feature:f-sights-say-a-control-plane): never told to a model nor drawn; null takes them away.
    "set-notes": z.strictObject({ op: z.literal("set-notes"), kind: z.optional(kindName), field: z.optional(fieldName), relation: z.optional(z.string()), rule: z.optional(z.string()), sight: z.optional(z.string()), notes: z.union([z.string().check(z.minLength(1), z.maxLength(4000)), z.null()]) }),
    "set-label": z.strictObject({ op: z.literal("set-label"), kind: kindName, field: z.optional(fieldName), label: z.union([z.string().check(z.minLength(1), z.maxLength(300)), z.null()]) }),
    "set-describe": z.strictObject({ op: z.literal("set-describe"), kind: kindName, describe: z.union([z.string().check(z.minLength(1), z.maxLength(300)), z.null()]) }),
    // A kind's slot; the front page (`slot: "home"`, no kind); or a blocks view's blocks, by its title (FR-84).
    "set-view": z.strictObject({ op: z.literal("set-view"), kind: z.optional(kindName), slot: z.optional(z.enum([...VIEW_SLOTS, "home"])), title: z.optional(lensTitle), blocks: z.union([z.array(z.unknown()).check(z.minLength(1)), z.null()]) }),
    // A view the host keeps, by its name (`view:<name>` or bare), and what it is called now (Roadmap f-rename-view).
    "rename-view": z.strictObject({ op: z.literal("rename-view"), view: z.string().check(z.minLength(1), z.maxLength(80)), to: z.string().check(z.minLength(1), z.maxLength(80)) }),
    "set-glance": z.strictObject({ op: z.literal("set-glance"), kind: kindName, fields: z.array(fieldName).check(z.maxLength(20)) }),
    // How a record's page orders and groups its facts (FR-148): what leads it where set (`lead`), these first, then each group under its title; none of any takes the choice away.
    "set-page-fields": z.strictObject({
        op: z.literal("set-page-fields"),
        kind: kindName,
        lead: z.optional(z.union([z.array(fieldName).check(z.maxLength(12)), z.null()])),
        fields: z.array(fieldName).check(z.maxLength(40)),
        groups: z.optional(z.union([z.array(z.strictObject({ title: z.string().check(z.minLength(1), z.maxLength(60)), fields: z.array(fieldName).check(z.minLength(1), z.maxLength(40)) })).check(z.maxLength(12)), z.null()])),
      }),
    "add-view": z.strictObject({
        op: z.literal("add-view"),
        title: lensTitle,
        // The view's id, its address word (`/places/<id>`): its title's where unsaid; kept when it is retitled.
        id: z.optional(z.string().check(z.minLength(1), z.maxLength(60), z.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))),
        // What draws it: a lens Graview ships (`blocks` where unsaid), as `views.items[].draws` says it.
        draws: z.optional(z.string().check(z.minLength(1), z.maxLength(40))),
        // The kind it stands on; where unsaid, the kinds its bindings name (`lens-stands-on.ts`, the rule the format's upgrade writes `of` by).
        of: z.optional(kindName),
        bindings: z.optional(z.record(z.string(), z.unknown())),
        options: z.optional(z.record(z.string(), z.unknown())),
        // False: the place's page leaves off the forms that begin its kind.
        create: z.optional(z.boolean()),
        // The roles drawn the place, "visitor" among them; everybody where unsaid.
        roles: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(60))).check(z.minLength(1), z.maxLength(20))),
        at: z.optional(z.int().check(z.gte(0))),
        replace: z.optional(lensTitle),
      }),
    "remove-view": z.strictObject({ op: z.literal("remove-view"), title: lensTitle, of: z.optional(kindName) }),
    // A lens kept off the bar's places, the page list and the home's gallery, still reached by its address, a link or navigate.
    "set-view-hidden": z.strictObject({ op: z.literal("set-view-hidden"), title: lensTitle, of: z.optional(kindName), hidden: z.boolean() }),
    // Whether a place that lists records offers "Export CSV" (a lens, or a kind's list by its kind or plural): on unless switched off.
    "set-view-export": z.strictObject({ op: z.literal("set-view-export"), title: lensTitle, of: z.optional(kindName), export: z.boolean() }),
    // The roles drawn a declared lens, "visitor" among them, or null for everybody: judged by the edit, as add-view judges them (place-roles-shape, place-role-undeclared).
    "set-view-roles": z.strictObject({ op: z.literal("set-view-roles"), title: z.optional(lensTitle), of: z.optional(kindName), roles: z.optional(z.unknown()) }),
    "set-home": z.strictObject({ op: z.literal("set-home"), blocks: z.union([z.array(z.unknown()).check(z.minLength(1)), z.null()]) }),
    "arrange-pages": z.strictObject({
        op: z.literal("arrange-pages"),
        // A kind, or a view the host keeps: `view:<its name>`, or its title where the host says its views.
        order: z.optional(z.union([z.array(z.string().check(z.minLength(1), z.maxLength(80))).check(z.maxLength(40)), z.null()])),
        hide: z.optional(z.union([z.array(kindName).check(z.maxLength(40)), z.null()])),
        first: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(80)), z.null()])),
        primary: z.optional(z.union([z.array(z.string().check(z.minLength(1), z.maxLength(80))).check(z.maxLength(40)), z.null()])),
        // What a kind's list offers to filter by: `{ "request": ["status", "became.stage"] }`; null or [] gives a kind back its derived filters.
        filters: z.optional(z.record(kindName, z.union([z.array(z.string().check(z.minLength(1), z.maxLength(120))).check(z.maxLength(40)), z.null()]))),
        // The order a kind's list opens in: `{ "feature": { "by": "score", "direction": "desc", "then": "label" } }` or a key; null gives it back its own.
        sort: z.optional(z.record(kindName, z.union([listSortShape, z.null()]))),
        // How a kind's list opens grouped: `{ "request": { "by": "status", "order": [...], "closed": ["done"] } }` or a field; null opens it ungrouped.
        group: z.optional(z.record(kindName, z.union([listGroupShape, z.null()]))),
        // The place a kind's list opens as, by a lens's title: `{ "task": "Tasks by status" }`; null opens it as a list again.
        opens: z.optional(z.record(kindName, z.union([lensTitle, z.null()]))),
      }),
    // How the app's nav is drawn (Graview HQ feature:f-nav-styles-declared): "bar", "pill" or "side", and the parts it leaves out; null takes either back.
    "set-nav": z.strictObject({
        op: z.literal("set-nav"),
        style: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(40)), z.null()])),
        omit: z.optional(z.union([z.array(z.string().check(z.minLength(1), z.maxLength(40))).check(z.maxLength(20)), z.null()])),
      }),
    "set-computed": z.strictObject({
        op: z.literal("set-computed"),
        kind: kindName,
        name: fieldName,
        expr: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(2000)), z.null()])),
        label: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(60)), z.null()])),
        description: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(500)), z.null()])),
        // Kept off a record's page, card and CSV, still worked out for a sort, a rule or a view (FR-217): true hides it, false or null shows it.
        hidden: z.optional(z.union([z.boolean(), z.null()])),
      }),
    // Who the people are, and who may do and see what (FR-170): a grant and a sight as the document holds one.
    "set-people": z.strictObject({ op: z.literal("set-people"), kind: kindName, people: z.boolean() }),
    // A kind whose records say who holds which role in which record (Graview HQ feature:f-sights-say-a-control-plane); null, it says none.
    "set-membership": z.strictObject({ op: z.literal("set-membership"), kind: kindName, membership: z.union([MembershipSpec, z.null()]) }),
    "set-credential": z.strictObject({ op: z.literal("set-credential"), kind: kindName, credential: z.boolean() }),
    // Whether a kind's records are archived and merged, or only kept and removed (FR-173).
    "set-archives": z.strictObject({ op: z.literal("set-archives"), kind: kindName, archives: z.boolean() }),
    // What the app's own actor may do on its own to a kind, or to one relation of it (`@graview/core/tidying`).
    "set-tidying": z.strictObject({ op: z.literal("set-tidying"), kind: kindName, relation: z.optional(z.string()), tidying: z.enum(["never", "no-links", "allowed"]) }),
    // What the app says of suggestions as a whole (`tidying` at the top of the document): the votes at which the app's own actor makes one; null takes it away.
    "set-app-tidying": z
      .strictObject({ op: z.literal("set-app-tidying"), autoAcceptAt: z.optional(z.union([z.int().check(z.gte(1), z.lte(10_000)), z.null()])), countVisitorVotes: z.optional(z.union([z.boolean(), z.null()])) })
      .check(z.refine((e) => e.autoAcceptAt !== undefined || e.countVisitorVotes !== undefined, { message: "say autoAcceptAt, countVisitorVotes or both" })),
    // What a kind follows (Roadmap f-keep-linked): the kind, the relation joining them and the fields worked out from it; null, it follows nothing.
    "set-derives": z.strictObject({ op: z.literal("set-derives"), kind: kindName, derives: z.union([z.strictObject({ from: kindName, via: z.string(), set: z.record(z.string(), z.unknown()) }), z.null()]) }),
    "add-grant": z.looseObject({ op: z.literal("add-grant") }),
    "remove-grant": z.looseObject({ op: z.literal("remove-grant") }),
    "add-sight": z.looseObject({ op: z.literal("add-sight") }),
    "remove-sight": z.looseObject({ op: z.literal("remove-sight") }),
    // Who the app is for, in words (Roadmap f-app-jobs); null takes the sentence away.
    "set-purpose": z.strictObject({ op: z.literal("set-purpose"), for: z.union([z.string().check(z.minLength(1), z.maxLength(300)), z.null()]) }),
    // A job as the document holds one (`purpose.jobs[]`), placed at `at` or last.
    "add-job": z.strictObject({ op: z.literal("add-job"), job: z.record(z.string(), z.unknown()), at: z.optional(z.int().check(z.gte(0))) }),
    // A job by its name, each key given set, null clearing an optional one.
    "edit-job": z.strictObject({
        op: z.literal("edit-job"),
        name: jobName,
        ask: z.optional(z.string().check(z.minLength(1), z.maxLength(200))),
        kind: z.optional(kindName),
        where: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(2000)), z.null()])),
        sort: z.optional(z.union([listKey, z.strictObject({ by: listKey, direction: listDirection }), z.null()])),
        act: z.optional(z.union([actName, z.null()])),
        roles: z.optional(z.union([z.array(z.string().check(z.regex(NAME))).check(z.minLength(1), z.maxLength(40)), z.null()])),
        // What the bar says of it (Graview HQ feature:f-job-without-a-bar-item): a short name, false for off the bar, null for its question again.
        bar: z.optional(z.union([z.string().check(z.minLength(1), z.maxLength(JOB_BAR_MOST)), z.literal(false), z.null()])),
      }),
    "remove-job": z.strictObject({ op: z.literal("remove-job"), name: jobName }),
    // A device's screen (`devices.screens[]`, Roadmap f-device-nav-bar): a place and the word under its press, placed at `at` or last.
    "add-device-screen": z.strictObject({ op: z.literal("add-device-screen"), screen: z.record(z.string(), z.unknown()), at: z.optional(z.int().check(z.gte(0))) }),
    // A screen by the place it shows, moved to `to` (0 first).
    "move-device-screen": z.strictObject({ op: z.literal("move-device-screen"), place: z.string().check(z.minLength(1), z.maxLength(200)), to: z.int().check(z.gte(0)) }),
    "remove-device-screen": z.strictObject({ op: z.literal("remove-device-screen"), place: z.string().check(z.minLength(1), z.maxLength(200)) }),
    // Another word people use for a kind, or for one of its fields (Roadmap f-learned-suggestions).
    "add-alias": z.strictObject({ op: z.literal("add-alias"), kind: kindName, field: z.optional(fieldName), alias: z.string().check(z.minLength(1), z.maxLength(40)) }),
    // All of a kind's or a field's other words at once; null or [] takes them away.
    "set-aliases": z.strictObject({ op: z.literal("set-aliases"), kind: kindName, field: z.optional(fieldName), aliases: z.union([z.array(z.string().check(z.minLength(1), z.maxLength(40))).check(z.maxLength(MOST_ALIASES)), z.null()]) }),
    // A connection declared whole, by its name: set where there was none, or replaced (FR-229); null takes it away.
    "set-connection": z.strictObject({ op: z.literal("set-connection"), name: kindName, connection: z.union([z.record(z.string(), z.unknown()), z.null()]) }),
    // A workflow by its name (Roadmap f-jobs-declared): added where there was none, replaced whole, removed, paused or resumed.
    "add-workflow": z.strictObject({ op: z.literal("add-workflow"), name: kindName, workflow: z.record(z.string(), z.unknown()) }),
    "set-workflow": z.strictObject({ op: z.literal("set-workflow"), name: kindName, workflow: z.record(z.string(), z.unknown()) }),
    "remove-workflow": z.strictObject({ op: z.literal("remove-workflow"), name: kindName }),
    "pause-workflow": z.strictObject({ op: z.literal("pause-workflow"), name: kindName }),
    "resume-workflow": z.strictObject({ op: z.literal("resume-workflow"), name: kindName }),
    // A visitors' form by its name (Graview HQ feature:f-visitor-form-has-its-own-edit): set whole where there was none, or replaced; removed.
    "set-form": z.strictObject({ op: z.literal("set-form"), name: formName, form: z.record(z.string(), z.unknown()) }),
    "remove-form": z.strictObject({ op: z.literal("remove-form"), name: formName }),
    // A room by its address word (Graview HQ feature:f-rooms-edit-ops-and-diff): added, changed part by part (null takes a part away) keeping what was said in it, or removed with it.
    "add-room": z.strictObject({ op: z.literal("add-room"), room: roomName, ...roomParts, title: roomTitle }),
    "set-room": z.strictObject({
      op: z.literal("set-room"),
      room: roomName,
      title: z.optional(roomTitle),
      description: z.optional(z.union([roomDescription, z.null()])),
      about: z.optional(z.union([roomAbout, z.null()])),
      read: z.optional(z.union([roomRoles, z.null()])),
      post: z.optional(z.union([roomRoles, z.null()])),
      moderate: z.optional(z.union([roomRoles, z.null()])),
      mentions: z.optional(z.union([z.boolean(), z.null()])),
      to: z.optional(z.union([z.literal("owners"), z.null()])),
    }),
    "remove-room": z.strictObject({ op: z.literal("remove-room"), room: roomName }),
    // Whether a kind's records may be named in chat with "@" (Graview HQ feature:f-personas-mentionable-edit-and-people-kind).
    "set-mentionable": z.strictObject({ op: z.literal("set-mentionable"), kind: kindName, mentionable: z.boolean() }),
    // An agent's persona kind, as personaKind() declares one, and a kind of the people its owner is, where the app has none.
    "add-persona-kind": z.strictObject({ op: z.literal("add-persona-kind"), kind: z.optional(kindName), people: z.optional(kindName), plural: z.optional(z.string().check(z.minLength(1), z.maxLength(80))) }),
  };
}
let shapes: Record<EditOp, z.ZodMiniType> | undefined;
const opShapes = (): Record<EditOp, z.ZodMiniType> => (shapes ??= buildShapes());

// ── the document as something to change ──────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
type Doc = any;
type Kinds = ReadonlySet<string> | "*";
const NONE: Kinds = new Set<string>();

const clone = <T>(v: T): T => structuredClone(v);
const asArray = (v: unknown): string[] => [v ?? []].flat() as string[];

/** The first of a choice's default that is none of its options — a list of them where the choice takes several (FR-233) — or undefined when every one is. */
function defaultOutsideOptions(f: { readonly options?: readonly string[]; readonly multiple?: boolean }, given: unknown): unknown {
  const options = f.options ?? [];
  if (!f.multiple) return Array.isArray(given) || !options.includes(String(given)) ? given : undefined;
  return (Array.isArray(given) ? given : [given]).find((one) => !options.includes(String(one)));
}
const kebab = (camel: string) => camel.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const words = (name: string) => kebab(name).replace(/-/g, " ");
/** Another app's kinds as people say them: "one house in the app @nick/house", "houses or flats in the app @nick/house". Their plural is that app's to say; this one says the plain one. */
const farKindsWords = (far: LinkedRelation) =>
  `${far.cardinality === "one" ? `one ${far.kinds.map(words).join(" or ")}` : far.kinds.map((k) => `${words(k)}s`).join(" or ")} in the app ${far.address}, another app, read there as whoever is looking`;

function hasKind(kinds: Kinds, kind: string): boolean {
  return kinds === "*" || kinds.has(kind);
}
function kindsIn(doc: Doc, kinds: Kinds): string[] {
  return kinds === "*" ? Object.keys(doc.kinds) : [...kinds].filter((k) => doc.kinds[k]);
}
function union(a: Kinds, b: Kinds): Kinds {
  if (a === "*" || b === "*") return "*";
  return new Set([...a, ...b]);
}

/** The kinds a relation, followed from `kinds`, arrives at. */
function targets(doc: Doc, kinds: Kinds, edge: string): Kinds {
  let out: Kinds = new Set<string>();
  for (const k of kindsIn(doc, kinds)) {
    const e = doc.kinds[k].edges?.[edge];
    if (e) out = union(out, e.to === "*" ? "*" : new Set<string>(e.to));
  }
  return out;
}
/** Every kind that declares a relation by this name. */
function sources(doc: Doc, edge: string): Kinds {
  return new Set(Object.keys(doc.kinds).filter((k) => doc.kinds[k].edges?.[edge]));
}

/** The kinds of record an expression yields, standing at `ctx` — or none, for a plain value. */
function kindsOf(doc: Doc, e: Expr, ctx: Kinds): Kinds {
  switch (e.t) {
    case "ident":
      // `$subject` is the record itself: of the kinds it stands at.
      return e.name === SUBJECT_NAME ? ctx : targets(doc, ctx, e.name);
    case "member":
      return targets(doc, kindsOf(doc, e.object, ctx), e.name);
    case "where":
      return kindsOf(doc, e.set, ctx);
    case "call": {
      const lit = e.args[0]?.t === "lit" && typeof e.args[0].value === "string" ? e.args[0].value : undefined;
      // A walk from every member of a set (FR-101): its relation is its second word.
      const walked = e.args.length === 2 && e.args[1]?.t === "lit" && typeof e.args[1].value === "string" ? e.args[1].value : undefined;
      if (e.fn === "out" && walked) return targets(doc, kindsOf(doc, e.args[0]!, ctx), walked);
      if (e.fn === "in" && walked) return sources(doc, walked);
      if (e.fn === "out" && lit) return targets(doc, "*", lit);
      if (e.fn === "in" && lit) return sources(doc, lit);
      if (e.fn === "all" && lit) return new Set([lit]);
      if (e.fn === "if" && e.args.length === 3) return union(kindsOf(doc, e.args[1]!, ctx), kindsOf(doc, e.args[2]!, ctx));
      // A set handed through: its first, in an order, or the first of several that is not empty.
      if ((e.fn === "first" || e.fn === "sort") && e.args[0]) return kindsOf(doc, e.args[0], ctx);
      if (e.fn === "either") return e.args.reduce<Kinds>((all, arg) => union(all, kindsOf(doc, arg, ctx)), NONE);
      return NONE;
    }
    default:
      return NONE;
  }
}

/** Where a name stands in an expression, and what it can mean there. */
interface Site {
  /** "name": a bare or dotted field-or-relation; "field": sum()'s field; "edge": out/in('…'); "kind": all('…'). */
  readonly role: "name" | "field" | "edge" | "kind";
  /** The kinds of record the name is read from (for name and field). */
  readonly kinds: Kinds;
  readonly name: string;
  /** Said as `$arg.<name>`: the call's argument, never a record's name. */
  readonly arg?: true;
  /** Said as `$subject.<name>`: the record's own field, never an argument. */
  readonly own?: true;
}

/**
 * Every name in an expression, with what it is read from, mapped through `rename`.
 * Returns the same tree when nothing changed. The kinds are worked out from the
 * document as it stands BEFORE the rename.
 */
function mapNames(doc: Doc, e: Expr, ctx: Kinds, rename: (site: Site) => string): Expr {
  const go = (x: Expr, at: Kinds): Expr => {
    switch (x.t) {
      case "lit":
        return x;
      case "ident": {
        const name = rename({ role: "name", kinds: at, name: x.name });
        return name === x.name ? x : { ...x, name };
      }
      case "list": {
        const items = x.items.map((i) => go(i, at));
        return items.every((i, n) => i === x.items[n]) ? x : { ...x, items };
      }
      case "member": {
        const object = go(x.object, at);
        // `$subject.status` is the outer record's own, inside a `where` too.
        const dollar = dollarOf(x.object);
        const of = dollar === "subject" ? ctx : kindsOf(doc, x.object, at);
        const name = rename(dollar === "arg" ? { role: "name", kinds: NONE, name: x.name, arg: true } : { role: "name", kinds: of, name: x.name, ...(dollar === "subject" ? { own: true as const } : {}) });
        return object === x.object && name === x.name ? x : { ...x, object, name };
      }
      case "unary": {
        const operand = go(x.operand, at);
        return operand === x.operand ? x : { ...x, operand };
      }
      case "binary": {
        const left = go(x.left, at);
        const right = go(x.right, at);
        return left === x.left && right === x.right ? x : { ...x, left, right };
      }
      case "where": {
        const set = go(x.set, at);
        const filter = go(x.filter, kindsOf(doc, x.set, at));
        return set === x.set && filter === x.filter ? x : { ...x, set, filter };
      }
      case "call": {
        const first = x.args[0];
        const literal = first?.t === "lit" && typeof first.value === "string" ? first.value : undefined;
        let args: Expr[];
        if ((x.fn === "out" || x.fn === "in" || x.fn === "all") && literal !== undefined && (x.args.length === 1 || (x.fn === "all" && x.args.length === 2))) {
          const name = rename({ role: x.fn === "all" ? "kind" : "edge", kinds: NONE, name: literal });
          // all('task', 'all') keeps what it asked of the archived (FR-173).
          args = name === literal ? [...x.args] : [{ ...first!, value: name } as Expr, ...x.args.slice(1)];
        } else if ((x.fn === "out" || x.fn === "in") && x.args.length === 2 && x.args[1]!.t === "lit" && typeof x.args[1]!.value === "string") {
          // out(S, 'edge'): the set is read where the walk stands, and its relation renamed like any walk's (FR-101).
          const relation = x.args[1]! as Extract<Expr, { t: "lit" }>;
          const name = rename({ role: "edge", kinds: NONE, name: relation.value as string });
          args = [go(first!, at), name === relation.value ? relation : { ...relation, value: name }];
        } else if (((x.fn === "every" || x.fn === "some") && x.args.length === 2) || (x.fn === "sort" && x.args.length >= 2)) {
          // Read once per member, with the member as its subject: its names are the members'.
          args = [go(x.args[0]!, at), go(x.args[1]!, kindsOf(doc, x.args[0]!, at)), ...x.args.slice(2).map((a) => go(a, at))];
        } else if ((x.fn === "sum" || x.fn === "min" || x.fn === "max") && x.args.length === 2) {
          const second = x.args[1]!;
          const members = kindsOf(doc, x.args[0]!, at);
          let field: Expr = second;
          if (second.t === "ident" || (second.t === "lit" && typeof second.value === "string")) {
            const was = second.t === "ident" ? second.name : (second.value as string);
            const name = rename({ role: "field", kinds: members, name: was });
            if (name !== was) field = second.t === "ident" ? { ...second, name } : { ...second, value: name };
          } else field = go(second, members); // sum(out('includes'), list * units): each member's own list and units
          args = [go(x.args[0]!, at), field];
        } else args = x.args.map((a) => go(a, at));
        return args.every((a, n) => a === x.args[n]) ? x : { ...x, args };
      }
    }
  };
  return go(e, ctx);
}

/** A rename, and how it reads at a site. */
type Rename = { readonly t: "field"; readonly kind: string; readonly from: string; readonly to: string } | { readonly t: "edge"; readonly from: string; readonly to: string } | { readonly t: "kind"; readonly from: string; readonly to: string };

function renamer(doc: Doc, r: Rename): (site: Site) => string {
  return (site) => {
    if (r.t === "kind") return site.role === "kind" && site.name === r.from ? r.to : site.name;
    if (r.t === "edge") {
      if (site.role === "edge") return site.name === r.from ? r.to : site.name;
      if (site.role === "name" && site.name === r.from && kindsIn(doc, site.kinds).some((k) => doc.kinds[k].edges?.[r.from])) return r.to;
      return site.name;
    }
    // A field, or a computed field (FR-83): read by the same bare name.
    if ((site.role === "name" || site.role === "field") && site.name === r.from && hasKind(site.kinds, r.kind) && (doc.kinds[r.kind]?.fields?.[r.from] || doc.kinds[r.kind]?.computed?.[r.from] !== undefined)) return r.to;
    return site.name;
  };
}

/** Does this expression read the field / relation / kind at all? */
function mentions(doc: Doc, e: Expr, ctx: Kinds, r: Rename): boolean {
  return mapNames(doc, e, ctx, renamer(doc, r)) !== e;
}

/** An expression's text with the rename applied, or the same text when it does not mention it. */
function rewriteExpr(doc: Doc, source: string, ctx: Kinds, r: Rename): string {
  let e: Expr;
  try {
    e = parseExpr(source);
  } catch (err) {
    if (err instanceof ExprSyntaxError) return source; // the check will say so
    throw err;
  }
  const next = mapNames(doc, e, ctx, renamer(doc, r));
  return next === e ? source : printExpr(next);
}

function parts(source: string): readonly TemplatePart[] | null {
  try {
    return parseTemplate(source);
  } catch (err) {
    if (err instanceof TemplateError || err instanceof ExprSyntaxError) return null;
    throw err;
  }
}

/**
 * A template with the rename applied inside its braces; the words around them
 * are kept, and so is what each brace says after its bar — `| money`,
 * `| plural: 'front'` — exactly as it was written.
 */
function rewriteTemplate(doc: Doc, source: string, ctx: Kinds, r: Rename, prose?: (text: string) => string): string {
  return mapTemplate(source, (e) => mapNames(doc, e, ctx, renamer(doc, r)), prose);
}

/** A template's text with each brace's expression mapped, the words around them kept (and `prose` applied to them). */
function mapTemplate(source: string, map: (e: Expr) => Expr, prose?: (text: string) => string): string {
  const ps = parts(source);
  if (!ps) return source;
  const braces = templateBraces(source);
  let changed = false;
  let brace = 0;
  const out = ps.map((p) => {
    if (p.text !== undefined) {
      const t = prose ? prose(p.text) : p.text;
      if (t !== p.text) changed = true;
      return t;
    }
    const { inner, bar } = braces[brace++]!;
    const next = map(p.expr!);
    if (next === p.expr) return `{${inner}}`;
    changed = true;
    const tail = bar >= 0 ? inner.slice(bar) : "";
    const lead = /^\s*/.exec(inner)![0];
    const before = bar >= 0 ? inner.slice(0, bar) : inner;
    const gap = before.slice(before.trimEnd().length);
    return `{${lead}${printExpr(next)}${gap}${tail}}`;
  });
  return changed ? out.join("") : source;
}

function templateMentions(doc: Doc, source: string | undefined, ctx: Kinds, r: Rename): boolean {
  if (!source) return false;
  const ps = parts(source);
  return !!ps && ps.some((p) => p.expr && mentions(doc, p.expr, ctx, r));
}
function exprMentions(doc: Doc, source: string | undefined, ctx: Kinds, r: Rename): boolean {
  if (!source) return false;
  try {
    return mentions(doc, parseExpr(source), ctx, r);
  } catch (err) {
    if (err instanceof ExprSyntaxError) return false;
    throw err;
  }
}

/** Whole-word, case-keeping replacement in prose (titles, descriptions, the words of a sentence). Prose is not code. */
function proseSwap(from: string, to: string): (text: string) => string {
  const a = words(from);
  const b = words(to);
  const re = new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
  return (text) => text.replace(re, (m) => (m[0] === m[0]!.toUpperCase() ? b.charAt(0).toUpperCase() + b.slice(1) : b));
}

// ── what an act touches ──────────────────────────────────────────────────────

const subjectKinds = (act: Doc): Kinds => (act.on ? new Set(asArray(act.on)) : NONE);

/** The kinds each `set` in an act writes to: its subject, a record it made, the other end of what it connects (FR-115), or (for a `$ref` target) any kind. */
function setTargets(act: Doc, doc?: Doc): { set: Record<string, unknown>; kinds: Kinds; where: "sets" | "setsOther" | "setsLinked" | "writes" | "effect" | "create"; index?: number; relation?: string }[] {
  const out: { set: Record<string, unknown>; kinds: Kinds; where: "sets" | "setsOther" | "setsLinked" | "writes" | "effect" | "create"; index?: number; relation?: string }[] = [];
  const made = new Map<string, string>();
  if (act.creates) made.set("new", act.creates);
  (act.effects ?? []).forEach((e: Doc) => {
    if (e.create && e.as) made.set(e.as, e.create);
  });
  if (act.sets) out.push({ set: act.sets, kinds: subjectKinds(act), where: "sets" });
  if (act.setsOther) {
    const relation = act.connects ?? act.severs;
    const end = doc && relation ? farEnd(doc.kinds, relation, asArray(act.on)) : undefined;
    out.push({ set: act.setsOther, kinds: end && end.kinds !== "*" ? new Set(end.kinds) : "*", where: "setsOther" });
  }
  // What it carries to the records linked to its subject, by relation: the kinds at each relation's far end.
  for (const [relation, set] of Object.entries(act.setsLinked ?? {}) as [string, Record<string, unknown>][]) {
    const end = doc ? farEnd(doc.kinds, relation, asArray(act.on)) : undefined;
    out.push({ set, kinds: end && end.kinds !== "*" ? new Set(end.kinds) : "*", where: "setsLinked", relation });
  }
  (act.effects ?? []).forEach((e: Doc, index: number) => {
    if (e.create) out.push({ set: e.set ?? {}, kinds: new Set([e.create]), where: "create", index });
    else if (e.set) {
      const target = refName(e.target ?? "$subject");
      out.push({ set: e.set, kinds: target === "subject" ? subjectKinds(act) : made.has(target ?? "") ? new Set([made.get(target!)!]) : "*", where: "effect", index });
    }
  });
  return out;
}

/** A finding's words as a whole sentence: capitalized, with a period. */
const asSentence = (words: string): string => `${words.charAt(0).toUpperCase()}${words.slice(1)}${/[.!?]$/.test(words) ? "" : "."}`;

// ── the edits ────────────────────────────────────────────────────────────────

class Editor {
  readonly said: string[] = [];
  /** What this edit took out of the grants' `except`, said once it is done (`sayExceptsDropped`). */
  private readonly exceptsDropped: ExceptsDropped = { acts: [], emptied: false };
  /** The agent tools this change renames or reshapes: a model that listed them before calls what is gone. */
  readonly toolsMoved = new Set<string>();
  readonly findings: Finding[] = [];
  readonly fills: Fill[] = [];
  /** Where each kind, field and relation of the current draft came from in the base document (undefined: new in this change). */
  private readonly kindOrigin = new Map<string, string | undefined>();
  private readonly fieldOrigin = new Map<string, string | undefined>();
  private readonly edgeOrigin = new Map<string, string | undefined>();
  /** Each name this change moved, in order: what a kept view's manifest reads follows it (HQ feature:f-rename-carries-kept-views). */
  readonly moves: Move[] = [];

  private readonly ownersBefore: readonly string[] | "*";
  constructor(
    readonly doc: Doc,
    base: GraviewDocument,
    private readonly options: EditOptions = {},
  ) {
    // Who may set a workflow is judged by the app as it stood before the change, never by what the change makes of it.
    this.ownersBefore = documentOwnersOf(base as unknown as Doc);
    for (const [kind, spec] of Object.entries(base.kinds)) {
      this.kindOrigin.set(kind, kind);
      for (const f of Object.keys(spec.fields)) this.fieldOrigin.set(`${kind}.${f}`, f);
      for (const e of Object.keys(spec.edges ?? {})) this.edgeOrigin.set(`${kind}.${e}`, e);
    }
  }

  private fail(i: number, path: string, message: string, fix?: string) {
    this.findings.push(error("edit", `edits.${i}${path ? `.${path}` : ""}`, message, fix));
  }

  /**
   * THE BRAND, KEY BY KEY (FR-100, FR-124, FR-125): what an edit names is
   * set, null clears it, and what it does not name stays as it was. Each
   * is judged as `graview check` judges it — a mark that could act or load,
   * a face off the list — and an accent that does not read as given is
   * refused with the pair, the ratio and a shade that would (FR-126), as
   * is a ground that ink, muted ink or the accent would not read on.
   */
  private setBrand(i: number, e: Doc) {
    const brand: Record<string, any> = clone(this.doc.brand ?? {});
    const at = `edits.${i}`;
    // An edit that names nothing to change is refused, never applied with nothing said.
    const named = Object.keys(e).filter((key) => key !== "op" && e[key] !== undefined);
    if (named.length === 0) return this.fail(i, "", "a set-brand edit names at least one key of the brand to set, or null to clear one", '{"op": "set-brand", "accent": "#0f6e5c"}');
    const emptyPart = (["typography", "shape", "accents", "views"] as const).find((key) => isObject(e[key]) && Object.keys(e[key]).length === 0);
    if (emptyPart) return this.fail(i, emptyPart, `${emptyPart} names no part to set; name one, or give null to clear all of it`);
    const judged = brandFindings(
      {
        ...(typeof e.timeZone === "string" ? { timeZone: e.timeZone } : {}),
        ...(isObject(e.splash) ? { splash: e.splash } : {}),
        ...(typeof e.logo === "string" || isObject(e.logo) ? { logo: e.logo } : {}),
        ...(typeof e.favicon === "string" || isObject(e.favicon) ? { favicon: e.favicon } : {}),
        ...(isObject(e.typography) ? { typography: Object.fromEntries(Object.entries(e.typography).filter(([, v]) => typeof v === "string")) as Doc } : {}),
        // The stylesheet every view gets is judged as a page draws it (Roadmap f-app-wide-view-theme): an edit that would leave part of it undrawn is refused, saying which part.
        // And each face it lends them, by the rule the view's host loads it by, so an edit saves nothing a check would refuse (Roadmap f-view-authoring-friction-2026-11).
        // Stored faces too where it names typography, which may take the name of one already lent.
        ...((): Doc => {
          const css = isObject(e.views) && typeof e.views["css"] === "string" ? { css: e.views["css"] } : {};
          const given = isObject(e.views) ? e.views["fonts"] : undefined;
          const stored = isObject(e.typography) && given === undefined ? (this.doc.brand?.views as Doc | undefined)?.["fonts"] : undefined;
          const fonts = Array.isArray(given) ? given : Array.isArray(stored) ? stored : undefined;
          return Object.keys(css).length > 0 || fonts ? { views: { ...css, ...(fonts ? { fonts } : {}) } } : {};
        })(),
      },
      { at, ...(this.options.fonts ? { fonts: this.options.fonts } : {}), ...(isObject(this.doc.brand?.typography) ? { typography: this.doc.brand.typography as Record<string, unknown> } : {}) },
    );
    if (judged.length > 0) return void this.findings.push(...judged);
    if (e.accent === null) {
      delete brand["accent"];
      this.said.push("The app goes back to Graview's colors.");
    } else if (e.accent !== undefined) {
      if (!/^#[0-9a-fA-F]{6}$/.test(e.accent)) return this.fail(i, "accent", 'an accent is a color like "#c2577a"');
    }
    /*
     * The accent and the ground are judged together, as the page draws
     * them: the ground first — the words on it — then the
     * accent on the ground it is actually drawn on, this edit's or the
     * app's (Roadmap f-dark-brand-accent), then the whole palette once
     * more, so what is kept is what `checkBrandContrast` passes.
     */
    const accent = e.accent === null ? undefined : ((e.accent ?? brand["accent"]) as string | undefined);
    const ground = e.ground === null ? undefined : ((e.ground ?? brand["ground"]) as Ground | undefined);
    const json = (value: unknown) => JSON.stringify(value).replace(/","/g, '", "').replace(/":"/g, '": "');
    const fixed = (ground: unknown, also = "") => `{"op": "set-brand", "ground": ${json(ground)}${also}}`;
    if (e.ground !== undefined && e.ground !== null) {
      // With the accent the app keeps, the ground is judged with it; an accent this edit also sets is judged on the ground next.
      const refused = groundProblem(e.ground, e.accent === undefined ? accent : undefined);
      if (refused) return this.fail(i, "ground", refused.sentence, refused.suggestion ? fixed(typeof e.ground === "string" ? refused.suggestion : { ...e.ground, [refused.scheme]: refused.suggestion }) : "pick a lighter color for the light scheme, a darker one for the dark");
    }
    if (accent !== undefined && (e.accent !== undefined || e.ground !== undefined)) {
      const unread = accentProblem(accent, ground);
      if (unread) {
        // A bright accent that reads on a dark page is answered with that pair as well as with a darker shade, never refused outright.
        const page = darkPageFor(accent, ground);
        if (e.accent !== undefined) {
          // The shade is judged on this edit's ground, so the fix carries it.
          const withGround = e.ground !== undefined ? `, "ground": ${json(e.ground)}` : "";
          const fixes = [
            ...(unread.suggestion ? [`{"op": "set-brand", "accent": "${unread.suggestion}"${withGround}}`] : []),
            ...(page ? [`keep ${accent} on a dark page: {"op": "set-brand", "accent": "${accent}", "ground": ${json(page)}}`] : []),
          ];
          return this.fail(i, "accent", unread.sentence, fixes.length > 0 ? capitalize(fixes.join(", or ")) : "pick a color of another hue");
        }
        // The accent the app keeps is judged on the new ground as it was on the old (FR-126).
        return this.fail(i, "ground", unread.sentence, unread.suggestion ? fixed(e.ground, `, "accent": "${unread.suggestion}"`) : "pick another ground, or another accent");
      }
    }
    if (ground !== undefined && (e.accent !== undefined || e.ground !== undefined)) {
      const refused = groundProblem(ground, accent);
      if (refused) return this.fail(i, e.ground !== undefined ? "ground" : "accent", refused.sentence, refused.suggestion ? fixed(typeof ground === "string" ? refused.suggestion : { ...ground, [refused.scheme]: refused.suggestion }) : "pick another ground, or another accent");
    }
    if (e.accent !== undefined && e.accent !== null) {
      brand["accent"] = e.accent;
      this.said.push(`The app's accent color becomes ${e.accent}.`);
    }
    if (e.ground === null) {
      if (brand["ground"] !== undefined) this.said.push("The app's page background goes back to Graview's.");
      delete brand["ground"];
    } else if (e.ground !== undefined) {
      brand["ground"] = e.ground;
      this.said.push(groundWords(e.ground));
    }
    if (e.currency === null) {
      delete brand["currency"];
      this.said.push("Money is said with no currency.");
    } else if (e.currency !== undefined) {
      if (!/^[A-Z]{3}$/.test(e.currency)) return this.fail(i, "currency", 'a currency is its three-letter code, like "USD" or "EUR"');
      brand["currency"] = e.currency;
      this.said.push(`Money is said in ${e.currency}.`);
    }
    if (e.locale === null) {
      if (brand["locale"] !== undefined) this.said.push(localeSentence(undefined));
      delete brand["locale"];
    } else if (e.locale !== undefined) {
      if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(e.locale)) return this.fail(i, "locale", 'a locale is a language tag, like "en-US" or "de-DE"');
      brand["locale"] = e.locale;
      // Its days, times and numbers as well as its money (FR-178).
      this.said.push(localeSentence(e.locale));
    }
    if (e.timeZone === null) {
      if (brand["timeZone"] !== undefined) this.said.push(timeZoneSentence(undefined));
      delete brand["timeZone"];
    } else if (e.timeZone !== undefined) {
      brand["timeZone"] = e.timeZone;
      this.said.push(timeZoneSentence(e.timeZone));
    }

    if (e.name === null) {
      delete brand["name"];
      this.said.push("The wordmark says the app's name.");
    } else if (e.name !== undefined) {
      brand["name"] = e.name;
      this.said.push(`The app's wordmark says ${e.name}.`);
    }
    for (const [key, what] of [["logo", "logo"], ["favicon", "page icon"]] as const) {
      if (e[key] === undefined) continue;
      const was = brand[key];
      if (e[key] === null) delete brand[key];
      else brand[key] = e[key];
      // A logo's light one is its `src` or its `light`; its dark scheme is said on its own (logo.ts).
      const src = (mark: unknown) => (key === "logo" ? logoParts(mark)?.light : typeof mark === "string" ? mark : isObject(mark) ? mark["src"] : undefined);
      const alt = (mark: unknown) => (isObject(mark) && typeof mark["alt"] === "string" ? mark["alt"] : undefined);
      const dark = key === "logo" && e[key] !== null ? darkLogoSentence(was, e[key]) : undefined;
      if (e[key] === null) this.said.push(`The app has no ${what}.`);
      else if (key === "favicon" && emojiOf(e[key]) !== undefined) this.said.push(emojiIconSentence(emojiOf(e[key])!, brand["logo"] !== undefined));
      else if (was === undefined) this.said.push(`The app gets a ${what}.`);
      else if (canonicalize(was) === canonicalize(e[key])) this.said.push(`The ${what} stays as it was.`);
      else if (src(was) !== src(e[key])) this.said.push(`The ${what} changes.`);
      else if (alt(was) !== alt(e[key]) || !dark) this.said.push(`The ${what} is said as ${quotedAtTheEnd(alt(e[key]) ?? brand["name"] ?? this.doc.name)}`);
      if (dark) this.said.push(dark);
    }
    const merge = (key: "typography" | "shape" | "accents", say: (part: string, value: unknown) => string, cleared: string) => {
      if (e[key] === undefined) return;
      if (e[key] === null) {
        delete brand[key];
        this.said.push(cleared);
        return;
      }
      const into: Record<string, unknown> = { ...(brand[key] ?? {}) };
      for (const [part, value] of Object.entries(e[key] as Record<string, unknown>)) {
        if (value === null) delete into[part];
        else into[part] = value;
        this.said.push(say(part, value));
      }
      if (Object.keys(into).length === 0) delete brand[key];
      else brand[key] = into;
    };
    const ROLE: Record<string, string> = { display: "Headings", body: "Body text", mono: "Code" };
    merge("typography", (role, value) => (value === null ? `${ROLE[role]} go${role === "display" ? "" : "es"} back to Graview's face.` : `${ROLE[role]} ${role === "display" ? "are" : "is"} now set in ${value}.`), "Words go back to Graview's faces.");
    merge("shape", (part, value) => (part === "radius" ? (value === null ? "Corners go back to Graview's own." : `Corners are now ${value}px.`) : value === null ? "Spacing goes back to Graview's own." : `Spacing is now ${value} times Graview's own.`), "Corners and spacing go back to Graview's own.");
    if (isObject(e.accents)) {
      const unknown = Object.keys(e.accents).find((kind) => !this.doc.kinds[kind]);
      if (unknown) return this.fail(i, "accents", `"${unknown}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`);
    }
    merge("accents", (kind, hue) => (hue === null ? `${capitalize(kind)} goes back to its own hue.` : `${capitalize(kind)} is drawn at hue ${hue}°.`), "Every kind goes back to its own hue.");
    if (e.scheme !== undefined) {
      if (e.scheme === null || e.scheme === "auto") delete brand["scheme"];
      else brand["scheme"] = e.scheme;
      this.said.push(e.scheme === "light" || e.scheme === "dark" ? `The app opens ${e.scheme} when the reader has not chosen.` : "The app follows the reader's system for light and dark.");
    }
    if (e.subtitle !== undefined) {
      if (e.subtitle === false) brand["subtitle"] = false;
      else delete brand["subtitle"];
      this.said.push(subtitleSentence(e.subtitle !== false));
    }
    // The opening screen is set whole or cleared: its keys are few, and half of one is nothing a page could draw.
    if (e.splash !== undefined) {
      if (e.splash === null) delete brand["splash"];
      else brand["splash"] = e.splash;
      if (!(e.splash === null && !isObject(this.doc.brand?.splash))) this.said.push(splashSentence(e.splash));
    }
    /* What every view inherits (Roadmap f-app-wide-view-theme): the stylesheet and the fade, each set or cleared on its own, null clearing both. */
    if (e.views === null) {
      const had: Record<string, unknown> = brand["views"] ?? {};
      if (had["css"] !== undefined || had["motion"] === undefined) this.said.push(viewsCssSentence(false));
      if (had["motion"] === "fade") this.said.push(viewsMotionSentence(undefined));
      if (Array.isArray(had["fonts"]) && had["fonts"].length > 0) this.said.push(viewsFontsSentence(undefined));
      delete brand["views"];
    } else if (isObject(e.views)) {
      const into: Record<string, unknown> = { ...(brand["views"] ?? {}) };
      if (e.views["css"] !== undefined) {
        if (e.views["css"] === null) delete into["css"];
        else into["css"] = e.views["css"];
        this.said.push(viewsCssSentence(e.views["css"] !== null));
      }
      if (e.views["motion"] !== undefined) {
        if (e.views["motion"] === "fade") into["motion"] = "fade";
        else delete into["motion"];
        this.said.push(viewsMotionSentence(e.views["motion"] === "fade" ? "fade" : undefined));
      }
      if (e.views["fonts"] !== undefined) {
        const fonts = e.views["fonts"] as readonly { readonly family: string }[] | null;
        if (fonts === null || fonts.length === 0) delete into["fonts"];
        else into["fonts"] = fonts;
        this.said.push(viewsFontsSentence(fonts ?? undefined));
      }
      if (Object.keys(into).length === 0) delete brand["views"];
      else brand["views"] = into;
    }
    if (Object.keys(brand).length === 0) delete this.doc.brand;
    else this.doc.brand = brand;
  }

  private kind(i: number, kind: string): Doc | undefined {
    const spec = this.doc.kinds[kind];
    if (!spec) this.fail(i, "kind", `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`);
    return spec;
  }

  private field(i: number, kind: string, field: string): Doc | undefined {
    const spec = this.kind(i, kind);
    if (!spec) return undefined;
    const f = spec.fields[field];
    if (!f) this.fail(i, "field", `${kind} has no field "${field}"; it has ${Object.keys(spec.fields).join(", ")}`);
    return f;
  }

  private freeName(i: number, kind: string, name: string, what: "field" | "relation"): boolean {
    const spec = this.doc.kinds[kind];
    if (KEYWORDS.has(name)) {
      this.fail(i, "to", `"${name}" is a word the rule language keeps, so a rule could not name a ${what} by it`);
      return false;
    }
    if (name === "id" || name === "kind") {
      this.fail(i, "to", `a ${what} cannot be called "${name}" — the framework keeps it; try "type" or "category"`);
      return false;
    }
    if (spec.fields[name] || spec.edges?.[name]) {
      this.fail(i, "to", `${kind} already has a ${spec.fields[name] ? "field" : "relation"} called "${name}"`);
      return false;
    }
    return true;
  }

  /** A shape's refusals, each at its path: a key it does not take, said by name. */
  private refuse(i: number, issues: readonly { readonly path: readonly PropertyKey[]; readonly code: string; readonly message: string; readonly keys?: readonly string[] }[], what: string): void {
    for (const issue of issues) this.fail(i, issue.path.map(String).join("."), issue.keys ? `${issue.keys.map((k) => `"${k}"`).join(", ")} ${issue.keys.length === 1 ? "is" : "are"} not part of ${what}` : issue.message);
  }

  /** Say what the last edit took out of the grants' `except`: an act gone from the app is kept out by none, and a grant left keeping none out gives every act it names. */
  sayExceptsDropped(): void {
    const { acts, emptied } = this.exceptsDropped;
    if (acts.length === 0) return;
    this.said.push(`A grant no longer keeps out ${listOf(acts.map((act) => `"${act}"`))}, which ${acts.length === 1 ? "is" : "are"} gone with this change${emptied ? "; a grant left keeping no act out gives every act it names" : ""}.`);
    acts.length = 0;
    this.exceptsDropped.emptied = false;
  }

  apply(i: number, edit: Record<string, unknown>) {
    const op = edit["op"];
    if (typeof op !== "string" || !(EDIT_OPS as readonly string[]).includes(op)) {
      this.fail(i, "op", `${op === undefined ? "an edit names its op" : `"${String(op)}" is not an edit Graview knows`}`, `one of ${EDIT_OPS.join(", ")}`);
      return;
    }
    const parsed = opShapes()[op as EditOp].safeParse(edit);
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues, op);
      return;
    }
    const e = parsed.data as Doc;
    switch (op as EditOp) {
      case "add-kind":
        return this.addKind(i, e);
      case "rename-kind":
        return this.renameKind(i, e);
      case "remove-kind":
        return this.removeKind(i, e.kind);
      case "add-field":
        return this.addField(i, e);
      case "rename-field":
        return this.renameField(i, e.kind, e.field, e.to);
      case "retype-field":
        return this.retypeField(i, e);
      case "set-options":
        return this.setOptions(i, e);
      case "set-range":
        return this.setRange(i, e);
      case "set-format":
        return this.setFormat(i, e);
      case "set-required": {
        const f = this.field(i, e.kind, e.field);
        if (!f) return;
        if (e.required) f.required = true;
        else delete f.required;
        this.said.push(`${e.kind}'s ${e.field} is ${e.required ? "now required" : "no longer required"}.`);
        return;
      }
      case "set-default": {
        const f = this.field(i, e.kind, e.field);
        if (!f) return;
        if (e.default === null || e.default === undefined) {
          delete f.default;
          this.said.push(`${e.kind}'s ${e.field} has no default now.`);
        } else {
          if (f.type === "enum" && defaultOutsideOptions(f, e.default) !== undefined) return this.fail(i, "default", `"${String(defaultOutsideOptions(f, e.default))}" is not one of ${e.field}'s options (${(f.options ?? []).join(", ")})`);
          const outside = outsideRange(e.default, f, e.field);
          if (outside) return this.fail(i, "default", outside);
          f.default = e.default;
          this.said.push(`${e.kind}'s ${e.field} starts as ${JSON.stringify(e.default)} on new records.`);
        }
        return;
      }
      case "set-repeats": {
        // A date that repeats keeps how it does beside it, as `<field>Repeat` (`repeat.ts`).
        const f = this.field(i, e.kind, e.field);
        if (!f) return;
        if (e.repeats && f.type !== "date" && f.type !== "datetime") return this.fail(i, "repeats", `${e.kind}'s ${e.field} is ${f.type === "enum" ? "a choice" : `a ${f.type}`}, and only a date or a date and time can repeat`);
        if (e.repeats) f.repeats = true;
        else delete f.repeats;
        this.said.push(e.repeats ? `${e.kind}'s ${e.field} may repeat: weekly, monthly, on chosen days, until a day.` : `${e.kind}'s ${e.field} no longer repeats.`);
        return;
      }
      case "set-cites": {
        // Where its value came from (Roadmap f-field-cites-marker): a field or relation of the same kind, never itself.
        const f = this.field(i, e.kind, e.field);
        if (!f) return;
        if (e.cites === null) {
          delete f.cites;
          this.said.push(`${e.kind}'s ${e.field} no longer says what cites it.`);
          return;
        }
        const spec = this.doc.kinds[e.kind];
        if (e.cites === e.field) return this.fail(i, "cites", `${e.kind}'s ${e.field} cannot cite itself; name the field or relation that holds where it came from`);
        if (!spec.fields[e.cites] && !spec.edges?.[e.cites]) return this.fail(i, "cites", `${e.kind} has no field or relation "${e.cites}" to hold the citation`);
        f.cites = e.cites;
        this.said.push(`${e.kind}'s ${e.field} is cited by its ${e.cites}: a record holding a ${e.field} with no ${e.cites} is said to be uncited.`);
        return;
      }
      case "set-unique": {
        // No two records of the kind share its value (docs/larger-apps.md, D11): by name, or as written. Records that already do are the migration's to say.
        const f = this.field(i, e.kind, e.field);
        if (!f) return;
        if (e.unique === null) {
          delete f.unique;
          this.said.push(`${e.kind}'s ${e.field} may be shared by several records.`);
          return;
        }
        if (!(UNIQUE_TYPES as readonly string[]).includes(f.type) || f.multiple) return this.fail(i, "unique", `${e.kind}'s ${e.field} is ${f.type === "enum" ? "a choice of several" : `a ${f.type}`}, and only a field that holds one text, number or date can be unique`);
        const asWritten = e.unique !== true && e.unique.asWritten === true;
        const within = e.unique === true ? undefined : e.unique.within;
        f.unique = !asWritten && within === undefined ? true : { ...(asWritten ? { asWritten: true as const } : {}), ...(within !== undefined ? { within } : {}) };
        const how = asWritten ? " as written" : ", case, accents and spacing aside";
        this.said.push(within === "sight" ? `A ${e.kind}'s ${e.field} may not be one another ${e.kind} its writer sees already has${how}.` : `No two ${e.kind} records may share a ${e.field}${within === "app" ? " across the app" : within !== undefined ? ` within one ${within}` : ""}${how}.`);
        return;
      }
      case "remove-field":
        return this.removeField(i, e.kind, e.field);
      case "add-relation":
        return this.addRelation(i, e);
      case "rename-relation":
        return this.renameRelation(i, e.kind, e.relation, e.to);
      case "remove-relation":
        return this.removeRelation(i, e.kind, e.relation);
      case "add-act":
        return this.addAct(i, e);
      case "remove-act":
        return this.removeAct(i, e.act);
      case "add-rule":
        return this.addRule(i, e);
      case "remove-rule": {
        if (!this.doc.rules?.[e.rule]) return this.fail(i, "rule", `there is no rule "${e.rule}"${this.doc.rules ? `; the rules are ${Object.keys(this.doc.rules).join(", ")}` : ""}`);
        const title = this.doc.rules[e.rule].title ?? e.rule;
        delete this.doc.rules[e.rule];
        this.said.push(`The rule "${title}" is removed.`);
        return;
      }
      case "set-brand":
        return this.setBrand(i, e);
      case "set-name": {
        const already = this.doc.name === e.name;
        this.doc.name = e.name;
        this.said.push(already ? `The app is already called ${quotedAtTheEnd(e.name)}` : `The app is now called ${quotedAtTheEnd(e.name)}`);
        return;
      }
      case "set-description": {
        const already = (this.doc.description ?? null) === e.description;
        if (e.description === null) delete this.doc.description;
        else this.doc.description = e.description;
        this.said.push(
          e.description === null
            ? already ? "The app already has no line under its name." : "The app has no line under its name."
            : already ? `The line under the app's name already reads ${quotedAtTheEnd(e.description)}` : `The line under the app's name reads ${quotedAtTheEnd(e.description)}`,
        );
        return;
      }
      case "set-notes":
        return this.setNotes(i, e);
      case "set-label": {
        const spec = this.kind(i, e.kind);
        if (!spec) return;
        if (e.field) {
          const f = this.field(i, e.kind, e.field);
          if (!f) return;
          if (e.label === null) delete f.label;
          else if (e.label.length > 60) return this.fail(i, "label", "a field's label is a few words, at most 60 characters");
          else f.label = e.label;
          this.said.push(e.label === null ? `${e.kind}'s ${e.field} is shown by its name.` : `${e.kind}'s ${e.field} is shown as "${e.label}".`);
        } else {
          if (e.label === null) delete spec.label;
          else spec.label = e.label;
          this.said.push(e.label === null ? `A ${e.kind} is called by its first word field again.` : `A ${e.kind} is called "${e.label}".`);
        }
        return;
      }
      case "set-describe": {
        const spec = this.kind(i, e.kind);
        if (!spec) return;
        if (e.describe === null) delete spec.describe;
        else spec.describe = e.describe;
        this.said.push(e.describe === null ? `A ${e.kind} has no summary line.` : `A ${e.kind}'s summary line reads "${e.describe}".`);
        return;
      }
      case "set-view":
        return this.setView(i, e);
      case "rename-view":
        return this.renameView(i, e.view, e.to);
      case "set-glance": {
        // What a glance at one says (FR-39): fields of this kind, each once, in the order given; none takes the choice away.
        const spec = this.kind(i, e.kind);
        if (!spec) return;
        const fields: string[] = e.fields;
        const seen = new Set<string>();
        for (const [n, field] of fields.entries()) {
          // A computed field may be glanced at (FR-83): worked out for each card, as its page works it out — unless it is kept off what a record says of itself.
          const worked = spec.computed?.[field];
          // And one of the four every record keeps (`touched.ts`), which a card says only where its glance asks.
          if (!spec.fields[field] && worked === undefined && !isTouchedField(field)) return this.fail(i, `fields.${n}`, `a glance at ${e.kind} is to say "${field}", and ${e.kind} has no field or computed field called that`, `use one of: ${[...Object.keys(spec.fields), ...Object.keys(spec.computed ?? {}), ...TOUCHED_FIELDS].join(", ")}`);
          if (!spec.fields[field] && isObject(worked) && worked["hidden"] === true) return this.fail(i, `fields.${n}`, `${e.kind}'s "${field}" is worked out and kept off its card, page and CSV, so a glance cannot say it`, `show it first: set-computed with "hidden": false`);
          if (seen.has(field)) return this.fail(i, `fields.${n}`, `"${field}" is in the glance twice; name each field once`);
          seen.add(field);
        }
        const noun: string = spec.noun ?? words(e.kind);
        const a = /^[aeiou]/i.test(noun) ? "an" : "a";
        if (fields.length === 0) {
          delete spec.glance;
          this.said.push(`A glance at ${a} ${noun} goes back to what Graview chooses.`);
        } else {
          spec.glance = [...fields];
          this.said.push(`A glance at ${a} ${noun} says ${listOf(fields)}, in that order.`);
        }
        return;
      }
      case "set-page-fields":
        return this.setPageFields(i, e);
      case "add-view":
        return this.addLens(i, e);
      case "remove-view":
        return this.removeLens(i, e);
      case "set-view-hidden":
        return this.setLensHidden(i, e);
      case "set-view-export":
        return this.setLensExport(i, e);
      case "set-view-roles":
        return this.setLensRoles(i, e);
      case "set-home":
        return this.setHome(i, e.blocks);
      case "arrange-pages":
        return this.arrangePages(i, e);
      case "set-nav":
        return this.setNav(i, e);
      case "set-computed":
        return this.setComputed(i, e);
      case "set-people":
        return this.setPeople(i, e);
      case "set-membership":
        return this.setMembership(i, e);
      case "set-credential":
        return this.setCredential(i, e);
      case "set-archives":
        return this.setArchives(i, e);
      case "set-tidying":
        return this.setTidying(i, e);
      case "set-app-tidying":
        return this.setAppTidying(e);
      case "set-derives":
        return this.setDerives(i, e);
      case "add-grant":
      case "remove-grant":
      case "add-sight":
      case "remove-sight":
        return this.policyEdit(i, e);
      case "set-purpose":
        return this.setPurpose(e);
      case "add-job":
        return this.addJob(i, e);
      case "edit-job":
        return this.editJob(i, e);
      case "remove-job":
        return this.removeJob(i, e.name);
      case "add-device-screen":
        return this.addDeviceScreen(i, e);
      case "move-device-screen":
        return this.moveDeviceScreen(i, e);
      case "remove-device-screen":
        return this.removeDeviceScreen(i, e.place);
      case "add-alias":
        return this.setAliases(i, e.kind, e.field, [...this.aliasesOf(e.kind, e.field), e.alias], e.alias);
      case "set-aliases":
        return this.setAliases(i, e.kind, e.field, e.aliases ?? []);
      case "set-connection":
        return this.setConnection(i, e.name, e.connection);
      case "add-workflow":
        return this.placeWorkflow(i, e.name, e.workflow, "add");
      case "set-workflow":
        return this.placeWorkflow(i, e.name, e.workflow, "set");
      case "remove-workflow":
        return this.removeWorkflow(i, e.name);
      case "pause-workflow":
      case "resume-workflow":
        return this.setWorkflowStatus(i, e.name, e.op === "pause-workflow" ? "paused" : "active");
      case "set-form":
        return this.setForm(i, e.name, e.form);
      case "remove-form":
        return this.removeForm(i, e.name);
      case "add-room":
      case "set-room":
        return this.placeRoom(i, e);
      case "remove-room":
        return this.removeRoom(i, e.room);
      case "set-mentionable":
        return this.setMentionable(i, e);
      case "add-persona-kind":
        return this.addPersonaKind(i, e);
    }
  }

  // ── a visitors' form, by its name (Graview HQ feature:f-visitor-form-has-its-own-edit) ──

  /**
   * A FORM SET BY NAME: its shape judged here, as the document's is; the act
   * it runs, the fields it asks for and what its visitor may do and see the
   * checker judges of the document it leaves (`form-*`). Said as
   * `diffDocuments` says the same change.
   */
  private setForm(i: number, name: string, form: Doc) {
    const parsed = FormSpec.safeParse(form);
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues.map((issue) => ({ ...issue, path: ["form", ...issue.path] })), "a form");
      return;
    }
    const forms: Doc = this.doc.forms ?? {};
    const was = Object.hasOwn(forms, name) ? forms[name] : undefined;
    // What the checker would refuse the form for at once: an act the app lacks, one that acts on a record a visitor is never shown, and an app that says nothing of who sees what.
    const act = Object.hasOwn(this.doc.acts ?? {}, parsed.data.act) ? (this.doc.acts as Doc)[parsed.data.act] : undefined;
    if (!act) return this.failAs("form-unknown-act", i, "form.act", `"${parsed.data.act}" is not an act of this app`, `name one of its acts: ${Object.keys(this.doc.acts ?? {}).join(", ") || "none yet"}`);
    if (act.on !== undefined) return this.failAs("form-act-on-a-record", i, "form.act", `"${parsed.data.act}" acts on a record somebody picks, and a visitor is shown no record to pick`, "open an act that makes a record (creates) or acts on none");
    if (!Array.isArray(this.doc.policy?.sees) || this.doc.policy.sees.length === 0) return this.failAs("form-without-sight", i, "form", this.doc.policy ? `the policy says nothing of who sees what, so a visitor at the form "${name}" would be served every record of the app` : `the app has no policy, so a visitor at the form "${name}" may do anything and is served every record`, "say who sees each kind (add-sight), and grant the form's role its act (add-grant), in the same change first");
    (this.doc.forms ??= {})[name] = parsed.data;
    const acts = this.doc.acts as Record<string, { title?: string }> | undefined;
    if (!was) this.said.push(formAddedSentence(name, parsed.data, acts));
    else if (canonicalize(was) === canonicalize(parsed.data)) this.said.push(`The form for visitors “${parsed.data.title ?? name}” stays as it was.`);
    else this.said.push(formChangedSentence(name, was, parsed.data, acts));
  }

  private removeForm(i: number, name: string) {
    const was = Object.hasOwn(this.doc.forms ?? {}, name) ? this.doc.forms[name] : undefined;
    const names = Object.keys(this.doc.forms ?? {});
    if (!was) return this.fail(i, "name", `there is no form called "${name}"${names.length > 0 ? `; the forms are ${names.map((one) => `"${one}"`).join(", ")}` : ""}`);
    delete this.doc.forms[name];
    if (Object.keys(this.doc.forms).length === 0) delete this.doc.forms;
    this.said.push(formRemovedSentence(name, was));
  }

  // ── a room, by its address word (Graview HQ feature:f-rooms-edit-ops-and-diff) ──

  /**
   * A ROOM ADDED, OR CHANGED PART BY PART: kept under its address word, so
   * what was said in it stays its own (a message names its room by that
   * word); judged as `graview check` judges rooms (`room-*`), and refused
   * for an error the change made.
   */
  private placeRoom(i: number, e: Doc) {
    const id: string = e.room;
    const rooms: Doc = { ...(this.doc.rooms ?? {}) };
    const was: Doc | undefined = Object.hasOwn(rooms, id) ? rooms[id] : undefined;
    if (e.op === "add-room" && was) return this.fail(i, "room", `there is already a room "${id}"`, `Change it with {"op": "set-room", "room": "${id}", …}, or give this one another address word.`);
    if (e.op === "set-room" && !was) {
      const ids = Object.keys(rooms);
      return this.fail(i, "room", `there is no room "${id}"${ids.length > 0 ? `; the rooms are ${ids.map((one) => `"${one}"`).join(", ")}` : ""}`, `Add it with {"op": "add-room", "room": "${id}", "title": "…"}.`);
    }
    const { op: _op, room: _room, ...parts } = e;
    if (e.op === "set-room" && Object.keys(parts).length === 0) return this.fail(i, "", "a set-room edit names at least one part of the room to change, or null to take one away", `{"op": "set-room", "room": "${id}", "title": "…"}`);
    const room: Doc = { ...(was ?? {}) };
    for (const [key, value] of Object.entries(parts)) {
      if (value === null) delete room[key];
      else room[key] = value;
    }
    rooms[id] = room;
    const before = new Set(documentRoomFindings(this.doc).filter((finding) => finding.severity === "error").map((finding) => finding.message));
    const made = documentRoomFindings({ ...this.doc, rooms }).filter((finding) => finding.severity === "error" && !before.has(finding.message));
    if (made.length > 0) {
      for (const finding of made) this.failAs(finding.code, i, finding.path.startsWith(`rooms.${id}.`) ? finding.path.slice(`rooms.${id}.`.length) : "room", finding.message, finding.fix);
      return;
    }
    this.doc.rooms = rooms;
    this.said.push(was ? roomChangedSentence(id, was as RoomDeclaration, room as RoomDeclaration) : roomAddedSentence(id, room as RoomDeclaration));
  }

  private removeRoom(i: number, id: string) {
    const was = Object.hasOwn(this.doc.rooms ?? {}, id) ? this.doc.rooms[id] : undefined;
    const ids = Object.keys(this.doc.rooms ?? {});
    if (!was) return this.fail(i, "room", `there is no room "${id}"${ids.length > 0 ? `; the rooms are ${ids.map((one) => `"${one}"`).join(", ")}` : ""}`);
    const { [id]: _gone, ...rest } = this.doc.rooms as Doc;
    if (Object.keys(rest).length === 0) delete this.doc.rooms;
    else this.doc.rooms = rest;
    this.said.push(roomRemovedSentence(id, was));
  }

  // ── who chat may name, and an agent's personas (Graview HQ feature:f-personas-mentionable-edit-and-people-kind) ──

  /** Whether a kind's records may be named in chat with "@": only a kind whose records have a name of their own, so "@" never offers them by id. */
  private setMentionable(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    if (!e.mentionable && spec.persona === true) return this.fail(i, "mentionable", `${capitalize(pluralOf(this.doc.kinds, e.kind))} are personas, which chat always offers to "@"`, "leave mentionable as it is");
    const already = (spec.mentionable === true) === e.mentionable;
    if (e.mentionable && !already) {
      const fields = Object.keys(spec.fields ?? {});
      if (spec.label === undefined && !["name", "title", "label"].some((field) => fields.includes(field)))
        return this.failAs("mention-kind-unlabeled", i, "mentionable", `${capitalize(pluralOf(this.doc.kinds, e.kind))} have no name of their own, so "@" would offer them by their ids`, `{"op": "set-label", "kind": "${e.kind}", "label": "{${fields[0] ?? "name"}}"} first, in the same change`);
      spec.mentionable = true;
    } else if (!e.mentionable) delete spec.mentionable;
    this.said.push(mentionableSentence(this.doc.kinds, e.kind, e.mentionable, already));
  }

  /**
   * AN AGENT'S PERSONA KIND, AS personaKind() DECLARES ONE: a name people
   * can mention, what it is for (`rules`), who acts as it now and an
   * `owner` relation to the people. Where the app has no kind of the
   * people, one is made with it, so an app gets personas in one change.
   */
  private addPersonaKind(i: number, e: Doc) {
    const kind: string = e.kind ?? "persona";
    if (this.doc.kinds[kind]) return this.fail(i, "kind", `there is already a kind "${kind}"`, `{"op": "add-persona-kind", "kind": "agent-persona"}`);
    const [people] = peopleKinds(this.doc.kinds);
    if (people !== undefined && e.people !== undefined && e.people !== people) return this.failAs("people-ambiguous", i, "people", `${capitalize(pluralOf(this.doc.kinds, people))} are the people who sign in, and a persona's owner is one of them`, `leave "people" out, or say "${people}"`);
    const owner: string = people ?? e.people ?? "person";
    if (people === undefined && this.doc.kinds[owner]) return this.fail(i, "people", `"${owner}" is a kind already, and not the people who sign in`, `{"op": "set-people", "kind": "${owner}", "people": true} first, in the same change, or name another kind for the people`);
    if (owner === kind) return this.fail(i, "people", "a persona's owner is a person, of another kind than the persona's");
    // Who sees the new kinds is the policy's: judged, and said, once the change is whole.
    this.lastPolicyEdit = i;
    if (people === undefined) {
      this.addKind(i, { op: "add-kind", kind: owner, label: "{name}", ...(owner === "person" ? { plural: "People" } : {}), people: true, fields: { name: { type: "string", required: true } } });
      if (this.findings.length > 0) return;
      this.said.push(peopleSentence(this.doc.kinds, owner, true));
    }
    const text = { type: "string" };
    this.addKind(i, {
      op: "add-kind",
      kind,
      description: "An agent's persona: a name people can mention, whose it is, what it is for, and who acts as it now.",
      ...(e.plural !== undefined ? { plural: e.plural } : kind === "persona" ? { plural: "Personas" } : {}),
      persona: true,
      label: "{name}",
      fields: { name: { type: "string", required: true }, [PERSONA_RULES]: { type: "text" }, ...Object.fromEntries(PERSONA_HELD_FIELDS.map((field) => [field, text])) },
      edges: { [PERSONA_OWNER]: { to: [owner], cardinality: "one", description: "whose persona it is", inverse: "the personas they own" } },
    });
    if (this.findings.length > 0) return;
    this.said.push(`${capitalize(pluralOf(this.doc.kinds, kind))} may be named in chat with “@”, and an agent acts as one for ${withArticle(this.doc.kinds[owner]?.noun ?? words(owner))} who owns it.`);
  }

  // ── a connection, declared whole (FR-229) ──

  /**
   * A CONNECTION SET BY NAME: its shape is judged here, as the document's
   * is; what it says of the kind and the fields it maps, and the acts an
   * inbound change lands through, the checker judges of the document it
   * leaves (`connection-findings.ts`). Null takes the connection away.
   */
  private setConnection(i: number, name: string, connection: Record<string, unknown> | null) {
    if (connection === null) {
      if (!this.doc.connections?.[name]) return this.fail(i, "name", `there is no connection called "${name}"${this.doc.connections ? `; there ${Object.keys(this.doc.connections).length === 1 ? "is" : "are"} ${Object.keys(this.doc.connections).join(", ")}` : ""}`);
      delete this.doc.connections[name];
      if (Object.keys(this.doc.connections).length === 0) delete this.doc.connections;
      this.said.push(`The connection ${name} is gone: nothing keeps its records in step now.`);
      return;
    }
    const parsed = ConnectionSpec.safeParse(connection);
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues.map((issue) => ({ ...issue, path: ["connection", ...issue.path] })), "a connection");
      return;
    }
    const was = this.doc.connections?.[name] !== undefined;
    (this.doc.connections ??= {})[name] = parsed.data;
    const system = { notion: "a Notion database", "google-calendar": "a Google calendar", todoist: "a Todoist project" }[parsed.data.system];
    const kinds = connectionKinds(parsed.data).map((kind) => pluralOf(this.doc.kinds, kind));
    const said = kinds.length <= 1 ? kinds.join("") : `${kinds.slice(0, -1).join(", ")} and ${kinds.at(-1)}`;
    this.said.push(`The connection ${name} ${was ? "now keeps" : "keeps"} ${said} in step with ${system}${parsed.data.direction === "read" ? ", which owns them" : ", both ways"}.`);
  }

  // ── other words for a kind or a field (Roadmap f-learned-suggestions) ──

  private aliasesOf(kind: string, field?: string): readonly string[] {
    const spec = this.doc.kinds[kind];
    return (field ? spec?.fields?.[field]?.aliases : spec?.aliases) ?? [];
  }

  /**
   * A kind's or a field's aliases, as words people search with: lower case,
   * each once. Refused, in the checker's words, when one is not a word or is
   * what something else in the app is already called. `added` is the one
   * word `add-alias` gave, said alone.
   */
  private setAliases(i: number, kind: string, field: string | undefined, given: readonly string[], added?: string) {
    const spec = this.kind(i, kind);
    if (!spec) return;
    const target: Doc | undefined = field ? this.field(i, kind, field) : spec;
    if (!target) return;
    const said = [...new Set(given.map(aliasWord))];
    const at = added === undefined ? "aliases" : "alias";
    for (const [n, word] of said.entries()) if (!ALIAS.test(word)) return this.fail(i, added === undefined ? `aliases.${n}` : at, `"${word}" is not a word people search with: one to three words of letters and digits`, 'like "supplier" or "wedding venue"');
    if (said.length > MOST_ALIASES) return this.fail(i, at, `at most ${MOST_ALIASES} other words for one ${field ? "field" : "kind"}`);
    const before = target.aliases;
    if (said.length === 0) delete target.aliases;
    else target.aliases = said;
    const wrong = documentAliasFindings(this.doc as GraviewDocument).filter((finding) => finding.path.startsWith(`kinds.${kind}${field ? `.fields.${field}` : ""}.aliases`));
    if (wrong.length > 0) {
      if (before === undefined) delete target.aliases;
      else target.aliases = before;
      return this.fail(i, at, wrong[0]!.message, wrong[0]!.fix);
    }
    const whose = field ? `${kind}'s ${field}` : withArticle(spec.noun ?? words(kind));
    if (added !== undefined) this.said.push(`Search and the seat take “${aliasWord(added)}” as another word for ${whose}.`);
    else this.said.push(said.length === 0 ? `${capitalize(whose)} has no other words now.` : `Other words for ${whose}: ${listOf(said.map((word) => `“${word}”`))}.`);
  }

  // ── who the app is for, and what they come to do (Roadmap f-app-jobs) ──

  private setPurpose(e: Doc) {
    const purpose: Doc = { ...(this.doc.purpose ?? {}) };
    if (e.for === null) delete purpose.for;
    else purpose.for = e.for;
    this.keepPurpose(purpose);
    this.said.push(e.for === null ? "The app no longer says whom it is for." : `The app says it is for ${quotedAtTheEnd(e.for)}`);
  }

  /** The purpose as it now stands, or none when it says nothing. */
  private keepPurpose(purpose: Doc) {
    if (Array.isArray(purpose.jobs) && purpose.jobs.length === 0) delete purpose.jobs;
    if (Object.keys(purpose).length === 0) delete this.doc.purpose;
    else this.doc.purpose = purpose;
  }

  /** The job a name names, or -1 having said why. */
  private jobIndex(i: number, name: string): number {
    const jobs: Doc[] = this.doc.purpose?.jobs ?? [];
    const index = jobs.findIndex((job) => job.name === name);
    if (index < 0) this.fail(i, "name", `there is no job "${name}"${jobs.length > 0 ? `; the jobs are ${jobs.map((job) => `"${job.name}"`).join(", ")}` : ""}`);
    return index;
  }

  /** A job placed among the others, judged as `graview check` judges it (`job-*`): kept only when nothing is wrong with it. */
  private placeJob(i: number, job: Doc, at: number, replacing: boolean): boolean {
    const jobs: Doc[] = [...(this.doc.purpose?.jobs ?? [])];
    if (replacing) jobs[at] = job;
    else jobs.splice(at, 0, job);
    const wrong = jobFindings({ ...this.doc.purpose, jobs }, jobWorldOfDocument(this.doc)).filter((finding) => finding.index === at || (finding.code === "jobs-too-many" && !replacing) || (finding.code === "job-name-taken" && jobs[finding.index ?? -1]?.name === job.name));
    for (const finding of wrong) this.failAs(finding.code, i, finding.code === "jobs-too-many" ? "" : `job.${finding.key ?? ""}`, finding.message, finding.fix);
    if (wrong.length > 0) return false;
    this.keepPurpose({ ...(this.doc.purpose ?? {}), jobs });
    return true;
  }

  private addJob(i: number, e: Doc) {
    const parsed = JobSpec.safeParse(e.job);
    if (!parsed.success) return this.refuse(i, parsed.error.issues.map((issue) => ({ ...issue, path: ["job", ...issue.path] })), "a job");
    const job = parsed.data as Doc;
    const jobs: Doc[] = this.doc.purpose?.jobs ?? [];
    if (!this.placeJob(i, job, Math.min(e.at ?? jobs.length, jobs.length), false)) return;
    this.said.push(`A new job, ${quoted(job.ask)}: ${jobWords(this.doc, job)}.`);
  }

  private editJob(i: number, e: Doc) {
    const index = this.jobIndex(i, e.name);
    if (index < 0) return;
    const job: Doc = { ...this.doc.purpose.jobs[index] };
    const changed = (["ask", "kind", "where", "sort", "act", "roles", "bar"] as const).filter((key) => e[key] !== undefined);
    if (changed.length === 0) return this.fail(i, "", "an edit-job names at least one of ask, kind, where, sort, act, roles or bar to change", `{"op": "edit-job", "name": "${e.name}", "ask": "…"}`);
    for (const key of changed) {
      if (e[key] === null) {
        if (key === "ask" || key === "kind") return this.fail(i, key, `a job always has its ${key}`);
        delete job[key];
      } else job[key] = e[key];
    }
    if (!this.placeJob(i, job, index, true)) return;
    this.said.push(`The job "${job.name}", ${quoted(job.ask)}, is now ${jobWords(this.doc, job)}.`);
  }

  private removeJob(i: number, name: string) {
    const index = this.jobIndex(i, name);
    if (index < 0) return;
    const [job] = this.doc.purpose.jobs.splice(index, 1);
    this.keepPurpose({ ...this.doc.purpose });
    this.said.push(`The job "${job.name}" (${quotedAtTheEnd(job.ask)}) is removed.`);
  }

  // ── the screens a device offers (Roadmap f-device-nav-bar) ──

  /** The screens as they now stand, or no `devices` when there are none. */
  private keepScreens(screens: Doc[]) {
    if (screens.length === 0) delete this.doc.devices;
    else this.doc.devices = { ...(this.doc.devices ?? {}), screens };
  }

  /** The screen that shows a place, by the word the document names it with; -1 having said why. */
  private screenIndex(i: number, place: string): number {
    const screens: Doc[] = this.doc.devices?.screens ?? [];
    const index = screens.findIndex((screen) => screen.place === place);
    if (index < 0) this.fail(i, "place", `no device screen shows "${place}"${screens.length > 0 ? `; the screens show ${screens.map((screen) => `"${screen.place}"`).join(", ")}` : ""}`);
    return index;
  }

  /**
   * The screens placed, judged as `graview check` judges them (`device-*`)
   * over the app the document compiles to: kept only when this change makes
   * nothing wrong. A document that does not compile yet is judged by what a
   * screen says alone, and its own faults are the compile's to say.
   */
  private placeScreens(i: number, screens: Doc[], at: number | undefined): boolean {
    const compiled = compileDocumentWithoutCheck({ ...this.doc, devices: { screens } });
    // The screen placed is held to all it says — and to the screen already there for its place, wherever along the strip either stands.
    const goes = (index: number | undefined): string | undefined => {
      if (!compiled.ok || index === undefined || typeof screens[index]?.place !== "string") return undefined;
      const found = screenPlaceOf(compiled.app, screens[index]!.place);
      return found ? screenGo(found) : undefined;
    };
    const wrong = compiled.ok
      ? deviceFindings({ screens: screens as never }, compiled.app).filter(
          (finding) =>
            finding.severity === "error" &&
            (finding.index === undefined || finding.index === at || (finding.code === "device-screen-twice" && goes(finding.index) !== undefined && goes(finding.index) === goes(at))),
        )
      : [];
    for (const finding of wrong) this.failAs(finding.code, i, finding.index === undefined ? "" : `screen.${finding.key ?? ""}`, finding.message, finding.fix);
    if (wrong.length > 0) return false;
    this.keepScreens(screens);
    return true;
  }

  private addDeviceScreen(i: number, e: Doc) {
    const parsed = DeviceScreenSpec.safeParse(e.screen);
    if (!parsed.success) return this.refuse(i, parsed.error.issues.map((issue) => ({ ...issue, path: ["screen", ...issue.path] })), "a device screen");
    const screen = parsed.data as Doc;
    const screens: Doc[] = [...(this.doc.devices?.screens ?? [])];
    const at = Math.min(e.at ?? screens.length, screens.length);
    screens.splice(at, 0, screen);
    if (!this.placeScreens(i, screens, at)) return;
    this.said.push(`A device screen, ${quoted(screen.label)}, shows ${quoted(screen.place)}${screens.length > 1 ? `, ${at === 0 ? "first" : at === screens.length - 1 ? "last" : `at ${at + 1} of ${screens.length}`} along the strip` : ""}.`);
  }

  private moveDeviceScreen(i: number, e: Doc) {
    const index = this.screenIndex(i, e.place);
    if (index < 0) return;
    const screens: Doc[] = [...this.doc.devices.screens];
    const [screen] = screens.splice(index, 1);
    const to = Math.min(e.to, screens.length);
    screens.splice(to, 0, screen);
    this.keepScreens(screens);
    this.said.push(`The device screen ${quoted(screen.label)} is now ${to === 0 ? "first" : to === screens.length - 1 ? "last" : `${to + 1} of ${screens.length}`} along the strip.`);
  }

  private removeDeviceScreen(i: number, place: string) {
    const index = this.screenIndex(i, place);
    if (index < 0) return;
    const screens: Doc[] = [...this.doc.devices.screens];
    const [screen] = screens.splice(index, 1);
    this.keepScreens(screens);
    this.said.push(`The device screen ${quoted(screen.label)} (${quotedAtTheEnd(screen.place)}) is taken off the strip${screens.length === 0 ? "; with none declared, a device offers the home and the app's jobs, else its bar" : ""}.`);
  }

  /**
   * THE STRIP FOLLOWS WHAT IT SHOWS, as a job follows its kind: once the
   * change is whole, a screen whose place was renamed — a kind's list under
   * its new plural, a lens drawn anew under another title — names it by its
   * new address word, and a screen whose place is gone (a kind, a lens or a
   * job taken away) leaves the strip. A screen that named nothing before is
   * its own edit's to answer for.
   */
  followScreens(base: GraviewDocument): void {
    const screens: Doc[] | undefined = this.doc.devices?.screens;
    if (!Array.isArray(screens) || screens.length === 0) return;
    // Nothing a place is made of changed — kinds and their words, lenses, jobs, the arrangement: no screen moved, and nothing is compiled.
    if (placesSaid(base) === placesSaid(this.doc)) return;
    const before = compileDocumentWithoutCheck(base);
    const after = compileDocumentWithoutCheck(this.doc);
    if (!before.ok || !after.ok) return;
    const placesBefore = placesOf(before.app);
    const placesAfter = placesOf(after.app);
    const kept: Doc[] = [];
    for (const screen of screens) {
      const was = typeof screen.place === "string" ? screenPlaceOf(before.app, screen.place, placesBefore) : undefined;
      if (!was) {
        kept.push(screen);
        continue;
      }
      const moved = this.followedPlace(was, after.app, placesAfter);
      if (!moved) {
        this.said.push(`The device screen ${quoted(screen.label)} is taken off the strip: ${quoted(screen.place)} is no longer a place of the app.`);
        continue;
      }
      const now = screenPlaceOf(after.app, screen.place, placesAfter);
      if (now && screenGo(now) === screenGo(moved)) {
        kept.push(screen);
        continue;
      }
      // By its address, which no other place answers to: a lens titled as a kind's list takes the word, not the address.
      const word = moved.is === "job" ? `job:${moved.job.name}` : moved.place.address;
      this.said.push(
        moved.is === "place" && was.is === "place" && moved.place.address === was.place.address
          ? `The device screen ${quoted(screen.label)} names its place by its address, ${quoted(word)}: another place now answers to ${quoted(screen.place)}.`
          : `The device screen ${quoted(screen.label)} follows its place to ${quoted(word)}.`,
      );
      kept.push({ ...screen, place: word });
    }
    this.keepScreens(kept);
  }

  /** Where a place of the base document is now: the same job, the home, a kind's list under the kind's new name, a lens under its new title. */
  private followedPlace(was: ScreenPlace, app: GraviewApp, places: ReturnType<typeof placesOf>): ScreenPlace | undefined {
    if (was.is === "job") return screenPlaceOf(app, `job:${was.job.name}`, places);
    const place = was.place;
    if (place.kind === null) {
      const same = places.find((one) => one.slug === place.slug);
      return same ? { is: "place", place: same } : undefined;
    }
    const kind = [...this.kindOrigin].find(([, origin]) => origin === place.kind)?.[0];
    if (kind === undefined) return undefined;
    // A view keeps its id, its address, whatever it is called now.
    const pictured = place.address.startsWith("/places/");
    const found = places.find((one) => one.kind === kind && (pictured ? one.address.startsWith("/places/") && one.slug === place.slug : !one.address.startsWith("/places/")));
    return found ? { is: "place", place: found } : undefined;
  }

  // ── what the app does on its own, and when (Roadmap f-jobs-declared) ──

  /** The workflow a name names, or undefined having said why. */
  private workflowNamed(i: number, name: string): Doc | undefined {
    const workflows: Doc = this.doc.workflows ?? {};
    if (Object.hasOwn(workflows, name)) return workflows[name];
    const names = Object.keys(workflows);
    this.fail(i, "name", `there is no workflow "${name}"${names.length > 0 ? `; the workflows are ${names.map((one) => `"${one}"`).join(", ")}` : ""}`);
    return undefined;
  }

  /** A workflow added or replaced whole, judged as `graview check` judges it (`workflow-*`): kept only when nothing is wrong with it. */
  private placeWorkflow(i: number, name: string, workflow: Doc, how: "add" | "set") {
    const workflows: Doc = { ...(this.doc.workflows ?? {}) };
    if (how === "add" && Object.hasOwn(workflows, name)) return this.fail(i, "name", `there is already a workflow "${name}"`, `Change it with {"op": "set-workflow", "name": "${name}", …}, or name this one otherwise.`);
    if (how === "set" && !Object.hasOwn(workflows, name) && !this.workflowNamed(i, name)) return;
    const shaped = typeof workflow.title === "string" && Array.isArray(workflow.when) && workflow.when.length > 0 && Array.isArray(workflow.steps) && workflow.steps.length > 0;
    if (!shaped) return this.fail(i, "workflow", "a workflow is { title, when: [...], steps: [...] }, each list with at least one", `{"op": "${how}-workflow", "name": "${name}", "workflow": {"title": "…", "when": [{"every": "day 03:00"}], "steps": [{"act": "…"}]}}`);
    // Who set it is the host's to say (`by`), never the workflow's own words.
    const { setBy: _said, ...own } = workflow;
    const by = this.options.by;
    if (by) {
      const beyond = workflowSetterRefusal({ title: String(own.title), ...(typeof own.runsAs === "string" ? { runsAs: own.runsAs } : {}), steps: own.steps as unknown[] }, by, this.ownersBefore);
      if (beyond) return this.failAs("workflow-beyond-its-setter", i, typeof own.runsAs === "string" ? "workflow.runsAs" : "workflow", beyond, typeof own.runsAs === "string" ? "Run it as a role you hold, or have somebody who holds it set it." : "Say the role it runs as (runsAs), or have the app's owner set it.");
    }
    const setter = by ? workflowSetterOf(by) : undefined;
    workflow = setter ? { ...own, setBy: setter } : own;
    // Judged as `graview check` judges it, where the checker is loaded; else kept as shaped, and the check says the rest.
    const judged = WORKFLOW_JUDGING.judge?.(name, workflow, { ...this.doc, workflows }, this.options.resolveFarApp ? { resolveFarApp: this.options.resolveFarApp } : undefined);
    for (const finding of judged?.errors ?? []) this.failAs(finding.code, i, `workflow${finding.path ? `.${finding.path}` : ""}`, finding.message, finding.fix);
    if (judged && judged.errors.length > 0) return;
    workflows[name] = workflow;
    this.doc.workflows = workflows;
    const steps = (workflow.steps as unknown[]).length;
    this.said.push(`${how === "add" ? "A new workflow" : "The workflow"} “${workflow.title}”${how === "add" ? "" : " is now"}: ${judged?.said ?? `${steps === 1 ? "one step" : `${steps} steps`}${workflow.status === "paused" ? ", paused" : ""}`}.`);
    for (const warning of judged?.warnings ?? []) this.said.push(warning);
  }

  private removeWorkflow(i: number, name: string) {
    const workflow = this.workflowNamed(i, name);
    if (!workflow) return;
    const { [name]: _gone, ...rest } = this.doc.workflows as Doc;
    if (Object.keys(rest).length === 0) delete this.doc.workflows;
    else this.doc.workflows = rest;
    this.said.push(`The workflow “${workflow.title ?? name}” is removed.`);
  }

  private setWorkflowStatus(i: number, name: string, status: "active" | "paused") {
    const workflow = this.workflowNamed(i, name);
    if (!workflow) return;
    const { status: _was, ...rest } = workflow;
    this.doc.workflows = { ...this.doc.workflows, [name]: status === "paused" ? { ...rest, status } : rest };
    this.said.push(status === "paused" ? `The workflow “${workflow.title ?? name}” is paused: it runs on no clock and no change until it is resumed.` : `The workflow “${workflow.title ?? name}” runs again.`);
  }

  /** How a record's page orders and groups its facts (FR-148): judged as the compile judges `kinds.<kind>.page`. */
  private setPageFields(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    // Left out, the lead already set is kept: a reordering of the page (Make this better's) never drops what leads it; `null` or `[]` takes it away.
    const lead: string[] = e.lead === undefined ? [...(spec.page?.lead ?? [])] : (e.lead ?? []);
    const fields: string[] = e.fields;
    const groups: { title: string; fields: string[] }[] = e.groups ?? [];
    const noun: string = spec.noun ?? words(e.kind);
    const a = /^[aeiou]/i.test(noun) ? "An" : "A";
    if (lead.length === 0 && fields.length === 0 && groups.length === 0) {
      delete spec.page;
      this.said.push(`${a} ${noun}'s page shows its facts in the order the kind declares them.`);
      return;
    }
    const page = { ...(lead.length > 0 ? { lead: [...lead] } : {}), ...(fields.length > 0 ? { fields: [...fields] } : {}), ...(groups.length > 0 ? { groups: groups.map((group) => ({ title: group.title, fields: [...group.fields] })) } : {}) };
    const wrong = pageFieldFindings(e.kind, { ...spec, page }, "")[0];
    if (wrong) return this.fail(i, wrong.path.replace(/^\./, ""), wrong.message, wrong.fix);
    spec.page = page;
    const shown = [...(fields.length > 0 ? [`${listOf(fields)} first`] : []), ...groups.map((group) => `${listOf(group.fields)} under "${group.title}"`)];
    const leads = lead.length > 0 ? `leads with ${listOf(lead)} where ${lead.length > 1 ? "they are" : "it is"} set, ` : "";
    this.said.push(shown.length > 0 ? `${a} ${noun}'s page ${leads}shows ${listOf(shown)}, and the rest ${groups.length > 0 ? 'under "Details"' : "after them"}.` : `${a} ${noun}'s page ${leads}and shows the rest in the order the kind declares them.`);
  }

  // ── views, the front page, lenses, the arrangement, what is worked out (FR-84) ──

  /** Blocks checked where they will stand: an error refuses the edit at that path, so a chat is told before anything is previewed. */
  private blocksHold(i: number, at: string): boolean {
    const found = validateViews(this.doc as GraviewDocument).filter((f) => f.severity === "error" || f.path.startsWith("views.items."));
    const here = found.filter((f) => f.path === at || f.path.startsWith(`${at}.`));
    for (const f of here) this.fail(i, `blocks${f.path.slice(at.length)}`, f.message, f.fix);
    return here.length === 0;
  }

  private setView(i: number, e: Doc) {
    if (e.title !== undefined) {
      if (e.kind !== undefined || e.slot !== undefined) return this.fail(i, "title", "a view's blocks are set by its title alone; leave out kind and slot");
      const index = this.lensIndex(i, e.title);
      if (index < 0) return;
      const lens = this.items()[index]!;
      if (lens.draws !== "blocks") return this.fail(i, "title", `"${e.title}" is drawn by the ${String(lens.draws)} lens, not from blocks`, "add-view with replace to draw it from blocks instead");
      if (e.blocks === null) return this.fail(i, "blocks", "a blocks lens is its blocks; remove-view takes it away");
      const was = lens.options?.blocks;
      lens.options = { ...(lens.options ?? {}), blocks: e.blocks };
      if (!this.blocksHold(i, `views.items.${index}.options.blocks`)) return;
      this.said.push(`The lens "${e.title}" is drawn from ${blockWords(e.blocks)}${was ? " now" : ""}.`);
      return;
    }
    if (e.slot === "home") {
      if (e.kind !== undefined) return this.fail(i, "kind", "the front page is no kind's; leave out kind");
      return this.setHome(i, e.blocks);
    }
    if (e.kind === undefined || e.slot === undefined) return this.fail(i, e.kind === undefined ? "kind" : "slot", 'set-view names a kind and a slot ("card", "row" or "page"), the front page (slot "home"), or a lens by its title');
    if (!this.kind(i, e.kind)) return;
    const views = (this.doc.views ??= {});
    if (Array.isArray(views[e.kind])) return this.fail(i, "kind", `"${e.kind}" here is ${e.kind === "items" ? "the app's views" : "the front page's blocks"}, not a kind's views`);
    const noun = nounOf(this.doc, e.kind);
    if (e.blocks === null) {
      const slots = own(views, e.kind) as Record<string, unknown> | undefined;
      if (slots) delete slots[e.slot];
      if (slots && Object.keys(slots).length === 0) delete views[e.kind];
      if (Object.keys(views).length === 0) delete this.doc.views;
      this.said.push(`${capitalize(withA(noun))} ${e.slot} goes back to Graview's own look.`);
      return;
    }
    ((own(views, e.kind) ?? (views[e.kind] = {})) as Record<string, unknown>)[e.slot] = e.blocks;
    if (!this.blocksHold(i, `views.${e.kind}.${e.slot}`)) return;
    this.said.push(`${capitalize(withA(noun))} ${e.slot} gets a look of its own: ${blockWords(e.blocks)}.`);
  }

  private setHome(i: number, blocks: unknown[] | null) {
    const views = (this.doc.views ??= {});
    if (views.home !== undefined && !Array.isArray(views.home)) return this.fail(i, "blocks", "this app has a kind called home, whose views stand where the front page's blocks would");
    const had = Array.isArray(views.home);
    if (blocks === null) {
      delete views.home;
      if (Object.keys(views).length === 0) delete this.doc.views;
      this.said.push(had ? "The front page goes back to Graview's own." : "The front page was already Graview's own.");
      return;
    }
    views.home = blocks;
    if (!this.blocksHold(i, "views.home")) return;
    this.said.push(had ? `The front page changes: ${blockWords(blocks)}.` : `The front page gets a view of its own: ${blockWords(blocks)}.`);
  }

  // ── the app's views (`views.items`, format 2) ──

  /** The app's views as the draft says them: none where it says none. */
  private items(): Doc[] {
    const items = this.doc.views?.items;
    return Array.isArray(items) ? items : [];
  }

  /** The app's views, made where the draft says none. */
  private itemsMade(): Doc[] {
    const views = (this.doc.views ??= {});
    if (!Array.isArray(views.items)) views.items = [];
    return views.items;
  }

  /** No views left: none said, and `views` itself gone when nothing else is in it. */
  private itemsTidied(): void {
    const views = this.doc.views;
    if (!views || !Array.isArray(views.items) || views.items.length > 0) return;
    delete views.items;
    if (Object.keys(views).length === 0) delete this.doc.views;
  }

  /** An id no view has or answers to, made from words. */
  private freshViewId(words: string, fallback = "view"): string {
    const taken = new Set(this.items().flatMap((item) => [item["id"], ...(Array.isArray(item["aliases"]) ? item["aliases"] : [])]));
    const base = placeSlug(words) || fallback;
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
    return id;
  }

  /** A kind's list item, where the draft says one; made, among the other lists, where `make`. */
  private listItem(kind: string, make = false): Doc | undefined {
    const items = this.items();
    const found = items.find((item) => isListView(item) && item["of"] === kind);
    if (found || !make) return found;
    const made: Doc = { id: this.freshViewId(pluralWords(this.doc, kind), kind), of: kind, draws: "list" };
    /*
     * Where the nav already lists it (`appViews`): right after the declared
     * list of the nearest kind before it, or before every declared list
     * where none is, so saying a sort or a filter does not move the place.
     */
    const all = this.itemsMade();
    const kinds = Object.keys(isObject(this.doc["kinds"]) ? this.doc["kinds"] : {});
    const before = new Set(kinds.slice(0, Math.max(kinds.indexOf(kind), 0)));
    const after = all.reduce((last, item, index) => (isListView(item) && before.has(String(item["of"])) ? index : last), -1);
    const first = all.findIndex((item) => isListView(item));
    all.splice(after >= 0 ? after + 1 : first >= 0 ? first : 0, 0, made);
    return made;
  }

  /** A kind's list item that says nothing a derived list does not is unsaid. */
  private listTidied(kind: string): void {
    const item = this.listItem(kind);
    if (!item) return;
    if (isObject(item["options"]) && Object.keys(item["options"]).length === 0) delete item["options"];
    if (Object.keys(item).every((key) => key === "id" || key === "of" || key === "draws")) {
      const items = this.items();
      items.splice(items.indexOf(item), 1);
      this.itemsTidied();
    }
  }

  /** The lens a title names (and an `on`, when two lenses share a title), or -1 having said why. */
  private lensIndex(i: number, title: string, on?: string, path = "title"): number {
    const lenses: Doc[] = this.items();
    const matches = lenses.flatMap((lens, index) => (isLensView(lens) && (lens["id"] === title || (typeof lens["title"] === "string" && (lens["title"] === title || placeSlug(lens["title"]) === placeSlug(title)))) && (on === undefined || lensStandsOn(lens, on)) ? [index] : []));
    if (matches.length === 1) return matches[0]!;
    const titles = lenses.flatMap((lens) => (isLensView(lens) && typeof lens["title"] === "string" ? [`"${lens["title"]}"`] : []));
    if (matches.length === 0) this.fail(i, path, `there is no lens "${title}"${titles.length ? `; the lenses are ${titles.join(", ")}` : ""}`);
    else this.fail(i, "of", `${matches.length} views are called "${title}"; say which kind it stands on with "of"`);
    return -1;
  }

  private addLens(i: number, e: Doc) {
    const name: string = e.draws ?? "blocks";
    if (!isShippedLens(name)) return this.fail(i, "draws", `"${name}" is not a lens Graview draws`, `one of ${SHIPPED_LENS_NAMES.join(", ")}`);
    if (e.of !== undefined && !this.kind(i, e.of)) return;
    const lenses: Doc[] = this.itemsMade();
    let at = lenses.length;
    let was: Doc | undefined;
    if (e.replace !== undefined) {
      at = this.lensIndex(i, e.replace, e.of, "replace");
      if (at < 0) return this.itemsTidied();
      was = lenses[at];
    }
    // A view drawn anew in another's place keeps its id, so its address and every link to it stay; a new one's id is its title's address word.
    if (e.id !== undefined && was === undefined && lenses.some((other) => other["id"] === e.id || (Array.isArray(other["aliases"]) && other["aliases"].includes(e.id)))) {
      this.itemsTidied();
      return this.fail(i, "id", `there is already a view whose id is "${e.id}"`, "give this one an id of its own, or leave the id out");
    }
    const id: string = was ? String(was["id"]) : (e.id ?? this.freshViewId(e.title));
    // A lens drawn anew in another's place stays off the lists if that one was.
    // Where it stands, by the one rule the format's upgrade says `of` by: said, else the kinds its bindings name.
    const of = kindsALensStandsOn({ said: e.of, draws: name, bindings: e.bindings }, Object.keys(this.doc.kinds ?? {}));
    const lens: Doc = { id, title: e.title, ...ofSaid(of), draws: name, ...(e.bindings !== undefined ? { bindings: e.bindings } : {}), ...(e.options !== undefined ? { options: e.options } : {}), ...(was?.["hidden"] === true ? { hidden: true } : {}), ...(was?.["export"] === false ? { export: false } : {}), ...(e.create === false ? { create: false } : {}), ...(Array.isArray(e.roles) ? { roles: e.roles } : Array.isArray(was?.["roles"]) ? { roles: was!["roles"] } : {}), ...(Array.isArray(was?.["aliases"]) ? { aliases: was!["aliases"] } : {}) };
    // Drawn only for roles the app declares (Graview HQ feature:f-places-and-views-by-role): one nobody holds hides the place from everybody.
    if (Array.isArray(e.roles)) {
      const refused = rolesListFindings(e.roles, declaredRolesOfDocument(this.doc), `"${e.title}"`, "roles")[0];
      if (refused) {
        this.itemsTidied();
        return this.failAs(refused.code, i, "roles", refused.message, refused.fix);
      }
    }
    // A title says which view it is: one lens a title on a kind.
    const clash = lenses.findIndex((other, index) => index !== at && isLensView(other) && typeof other["title"] === "string" && placeSlug(other["title"]) === placeSlug(e.title) && (e.of === undefined || ofKindsIn(other).length === 0 || ofKindsIn(other).includes(e.of)));
    if (clash >= 0) {
      this.itemsTidied();
      return this.titleTaken(i, lenses[clash]!);
    }
    // An option the lens does not take would apply and do nothing: refused in the checker's own words (FR-190).
    const stray = isObject(e.options) ? Object.keys(e.options).find((key) => !(SHIPPED_LENSES[name].options as readonly string[]).includes(key)) : undefined;
    if (stray !== undefined) {
      this.itemsTidied();
      const said = unknownLensOption(name, stray, e.title);
      return this.failAs("lens-option-unknown", i, `options.${stray}`, said.message, said.fix);
    }
    if (name === "blocks") {
      if (e.of === undefined) return (this.itemsTidied(), this.fail(i, "of", "a view drawn from blocks says which kind it is a place of", 'say "of": "<kind>"'));
      if (!Array.isArray(e.options?.blocks) || e.options.blocks.length === 0) return (this.itemsTidied(), this.fail(i, "options.blocks", 'a lens drawn from blocks has blocks: "options": {"blocks": [{"headline": "…"}, {"list": "all(\'<kind>\')", "as": "card"}]}'));
    }
    if (name === "columns" && !(this.columnsHold(i, e.bindings) && this.boardOptionsHold(i, e.bindings as Doc, e.options))) return this.itemsTidied();
    if (name === "timeline" && !this.timelineHolds(i, e.bindings, e.options)) return this.itemsTidied();
    if (name === "map" && !this.mapHolds(i, e.bindings)) return this.itemsTidied();
    if (was) lenses[at] = lens;
    else lenses.splice(e.at === undefined ? lenses.length : Math.min(e.at, lenses.length), 0, lens);
    const index = was ? at : lenses.indexOf(lens);
    if (name === "blocks" && !this.blocksHold(i, `views.items.${index}.options.blocks`)) return;
    const over = ofKindsIn(lens)[0] ?? kindsBound(lens)[0];
    const where = over ? `, over ${pluralWords(this.doc, over)}` : "";
    const formless = lens.create === false ? "; its page offers no form to add one" : "";
    if (!was) {
      this.said.push(`A lens "${e.title}" is added${where}${formless}.`);
      return;
    }
    const retitled = was["title"] !== e.title;
    // Where the app opens follows a lens it named by its title, to its id (FR-80); a list that opens as it is named by id, and stays.
    let follows = "";
    if (retitled && namesLens(this.doc.pages?.first, String(was["title"]))) {
      this.doc.pages.first = id;
      follows = "; the app still opens on it";
    }
    for (const list of this.items()) if (isListView(list) && retitled && namesLens(list["opens"], String(was["title"]))) list["opens"] = id;
    // Drawn in the place of one kept off the lists, it is kept off them too: said, so a lens meant to be seen is shown.
    const stays = lens.hidden === true ? `; it stays off the bar and the page list, as "${String(was["title"])}" was, until set-view-hidden with "hidden": false shows it` : "";
    this.said.push(retitled ? `The lens "${String(was["title"])}" is now "${e.title}"${where}${follows}${stays}; it is still at /places/${id}.` : `The lens "${e.title}" changes${where}${stays}.`);
  }

  /**
   * A TITLE ANOTHER LENS HOLDS. A title is an address, so add-view refuses
   * it — and says which lens holds it (what draws it, over what, and
   * whether it is kept off the lists, where a reader of the page never
   * sees it), and the one way to take it: "replace" with that title. An
   * app made with lenses it never asked for, hidden afterwards, met a bare
   * "there is already a lens called…" for a title it could not find.
   * Hiding a lens does not free its title: it is still a place at its
   * address.
   */
  private titleTaken(i: number, held: Doc) {
    const title = String(held["title"]);
    const over = ofKindsIn(held)[0] ?? kindsBound(held)[0];
    const what = `the ${typeof held["draws"] === "string" ? held["draws"] : "blocks"} lens${over ? ` over ${pluralWords(this.doc, over)}` : ""}`;
    const hidden = held["hidden"] === true;
    this.fail(
      i,
      "title",
      `there is already a lens called "${title}" — ${what}${hidden ? ", kept off the bar and the page list (set-view-hidden), which still holds its title and its address" : ""}`,
      `to draw this one in its place, say "replace": "${title}"${hidden ? ' (it stays off the lists, as that one is, until set-view-hidden with "hidden": false shows it)' : ""}; or give this one a title of its own`,
    );
  }

  /**
   * A STATUS BOARD'S BINDINGS (FR-97), held before it is added: each kind it
   * binds is a kind, and its `column` is a field of that kind whose values
   * are choices — the columns. Refused at the binding's path otherwise, so a
   * chat is told which word to change rather than shown an empty board.
   */
  private columnsHold(i: number, bindings: unknown): boolean {
    const example = '"bindings": {"<kind>": {"column": "<a choice field, like status>"}}';
    if (!isObject(bindings) || Object.keys(bindings).length === 0) return (this.fail(i, "bindings", "a board binds a kind's choice field to its columns", example), false);
    for (const [kind, roles] of Object.entries(bindings)) {
      if (!isObject(this.doc.kinds[kind])) return (this.fail(i, `bindings.${kind}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`), false);
      const field = isObject(roles) ? roles["column"] : undefined;
      const fields = this.doc.kinds[kind].fields as Record<string, Doc>;
      if (typeof field !== "string") return (this.fail(i, `bindings.${kind}.column`, `the board does not say which field of ${kind} its columns are`, example), false);
      if (!(field in fields)) return (this.fail(i, `bindings.${kind}.column`, `${kind} has no field "${field}"; it has ${Object.keys(fields).join(", ")}`), false);
      // A choice that takes several of its options (FR-233) has no columns: a record would stand in several.
      if (fields[field]["type"] !== "enum" || fields[field]["multiple"] === true) {
        const choices = Object.keys(fields).filter((one) => fields[one]["type"] === "enum" && fields[one]["multiple"] !== true);
        return (this.fail(i, `bindings.${kind}.column`, `${kind}'s ${field} is ${fields[field]["multiple"] === true ? "a choice of several, so a record would stand in more than one column" : "not a choice, so it has no columns"}`, choices.length > 0 ? `bind one of ${choices.join(", ")}` : `give ${kind} a choice field first: add-field with "type": "enum" and its "options", in the order the columns go`), false);
      }
      const others = Object.keys(roles as Doc).filter((role) => role !== "column");
      if (others.length > 0) return (this.fail(i, `bindings.${kind}.${others[0]}`, `a board binds only "column"`), false);
    }
    return true;
  }

  /**
   * A TIMELINE THAT WOULD DRAW, held before it is added: a timeline lays out
   * spans by number across columns, so each kind it binds is a kind, its
   * `start` and `end` are number fields, and its columns are named in the
   * options or read from a choice field bound to `column`. A timeline over a
   * project's start and end dates was accepted, said nothing and drew
   * nothing — never a place; it is refused here in the words the checker
   * uses (`lens-cannot-draw`), pointing spans of dates at the calendar.
   */
  private timelineHolds(i: number, bindings: unknown, options: Doc | undefined): boolean {
    const refuse = (path: string, message: string, kind: string, start?: unknown, end?: unknown) => (this.failAs("lens-cannot-draw", i, path, `a timeline here would not draw: ${message}`, timelineBindingsWords(kind, typeof start === "string" ? start : "start", typeof end === "string" ? end : "end")), false);
    if (!isObject(bindings) || Object.keys(bindings).length === 0) return refuse("bindings", "it binds no kind", "<kind>");
    let columns = Array.isArray(options?.["columns"]) && options["columns"].length > 0;
    for (const [kind, roles] of Object.entries(bindings)) {
      if (!isObject(this.doc.kinds[kind])) return (this.fail(i, `bindings.${kind}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`), false);
      if (!isObject(roles)) return refuse(`bindings.${kind}`, `it does not say which fields of ${kind} it lays out`, kind);
      const fields = this.doc.kinds[kind].fields as Record<string, Doc>;
      for (const role of TIMELINE_AXIS_ROLES) {
        const field = roles[role];
        if (typeof field !== "string") return refuse(`bindings.${kind}.${role}`, `it does not say which field of ${kind} is its ${role}`, kind, roles["start"], roles["end"]);
        if (!(field in fields)) return (this.fail(i, `bindings.${kind}.${role}`, `${kind} has no field "${field}"; it has ${Object.keys(fields).join(", ")}`), false);
        const type = fields[field]["type"];
        if (type !== "number" && type !== "integer" && type !== "duration") return refuse(`bindings.${kind}.${role}`, `${kind}'s ${field} is ${withArticle(String(type ?? "text"))} field, and a timeline's axis is a number`, kind, roles["start"], roles["end"]);
      }
      const column = typeof roles["column"] === "string" ? roles["column"] : typeof roles["columns"] === "string" ? roles["columns"] : undefined;
      if (column !== undefined && fields[column]?.["type"] === "enum") columns = true;
    }
    if (!columns) return refuse("options.columns", "it has no columns — no option names them and no `column` role is bound to a choice field", Object.keys(bindings)[0]!);
    return true;
  }

  /**
   * A MAP THAT WOULD PIN SOMETHING, held before it is added (Graview HQ
   * feature:f-map-lens): each kind it binds is a kind, and has what a map
   * pins it by — the place field its bindings name, two number fields, or
   * one place field of its own. A map over a kind with no coordinates is
   * refused in the checker's words (`lens-no-coordinates`), naming the
   * place field a host finds a point for and the numbers it could bind.
   */
  private mapHolds(i: number, bindings: unknown): boolean {
    if (!isObject(bindings) || Object.keys(bindings).length === 0) return (this.failAs("lens-cannot-draw", i, "bindings", "a map here would not draw: it binds no kind", mapBindingsWords("<kind>")), false);
    for (const [kind, roles] of Object.entries(bindings)) {
      if (!isObject(this.doc.kinds[kind])) return (this.fail(i, `bindings.${kind}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`), false);
      const fields = this.doc.kinds[kind].fields as Record<string, Doc>;
      if (!isObject(roles)) return (this.failAs("lens-cannot-draw", i, `bindings.${kind}`, `a map here would not draw: it does not say what of ${kind} it pins by`, mapBindingsWords(kind)), false);
      const said = roles;
      const stray = ["place", "lat", "lng"].map((role) => said[role]).find((field) => field !== undefined && !(typeof field === "string" && field in fields));
      if (stray !== undefined) return (this.fail(i, `bindings.${kind}`, `${kind} has no field ${JSON.stringify(stray)}; it has ${Object.keys(fields).join(", ")}`), false);
      const types = Object.fromEntries(Object.entries(fields).map(([field, spec]) => [field, spec["type"] === "place" ? "place" : spec["type"] === "number" || spec["type"] === "integer" ? "number" : "other"] as const));
      const found = mapCoordinatesOf(said, types);
      if (found === false) {
        const words = mapProblemWords(kind, said, mapProblemOf(said, types));
        return (this.failAs(words.code, i, words.path, `a map here would not draw: ${words.message}`, words.fix), false);
      }
    }
    return true;
  }

  /**
   * WHAT A BOARD SHOWS OF ITSELF (Roadmap f-lens-search-filter): fields of
   * its kind for Find and the chips, columns of its field to open shut or
   * leave off, a count of cards a column keeps, and whether a Move button
   * stands under each card. Refused here, where a person can still say it
   * again; the checker says the same of a declaration written by hand.
   */
  private boardOptionsHold(i: number, bindings: Doc, options: unknown): boolean {
    if (options === undefined) return true;
    if (!isObject(options)) return (this.fail(i, "options", "a board's options are an object", '"options": {"search": ["label"], "filters": ["status"], "collapsed": ["done"]}'), false);
    const kind = Object.keys(bindings)[0]!;
    const fields = this.doc.kinds[kind].fields as Record<string, Doc>;
    const column = fields[(bindings[kind] as Doc)["column"] as string]!;
    const values = (Array.isArray(column["options"]) ? column["options"] : []) as readonly string[];
    const relations = Object.keys((this.doc.kinds[kind].edges as Doc | undefined) ?? {});
    for (const key of ["search", "filters"]) {
      const given = options[key];
      if (given === undefined) continue;
      const known = ["label", ...Object.keys(fields), ...(key === "filters" ? ["is", ...relations] : [])];
      const stray = Array.isArray(given) ? given.find((one) => typeof one !== "string" || !known.includes(key === "filters" ? one.split(".")[0]! : one)) : given;
      if (!Array.isArray(given) || stray !== undefined) return (this.fail(i, `options.${key}`, `${kind} has no field ${JSON.stringify(stray)} to ${key === "search" ? "search" : "filter by"}`, `name fields of ${kind}, as a list: ${known.slice(0, 8).join(", ")}`), false);
    }
    for (const key of ["collapsed", "hidden"]) {
      const given = options[key];
      if (given === undefined) continue;
      const stray = Array.isArray(given) ? given.find((one) => typeof one !== "string" || !values.includes(one)) : given;
      if (!Array.isArray(given) || stray !== undefined) return (this.fail(i, `options.${key}`, `${JSON.stringify(stray)} is not one of the board's columns`, `name columns by their values, as a list: ${values.join(", ")}`), false);
    }
    const cap = options["cap"];
    if (cap !== undefined && !(Number.isInteger(cap) && (cap as number) >= 1 && (cap as number) <= 500)) return (this.fail(i, "options.cap", "a board keeps a whole number of cards per column, from 1 to 500", '"cap": 20'), false);
    if (options["move"] !== undefined && typeof options["move"] !== "boolean") return (this.fail(i, "options.move", "move is true or false", '"move": true puts a Move button under each card'), false);
    return true;
  }

  /**
   * A LENS KEPT OFF THE LISTS, or put back on them: still a place at its
   * address, reached by a link or `navigate`, but not offered by the bar,
   * the page list or the home's gallery. A lens a custom home links to.
   */
  private setLensHidden(i: number, e: Doc) {
    // A KIND'S LIST, where no lens has the title: its list item kept off the bar's places and the front page, still at its address.
    const kind = e.of === undefined ? this.listNamed(e.title) : undefined;
    if (kind !== undefined) return this.setListHidden(i, kind, e.hidden);
    const index = this.lensIndex(i, e.title, e.of);
    if (index < 0) return;
    const lens: Doc = this.items()[index]!;
    const title = String(lens["title"]);
    const primary: readonly string[] = Array.isArray(this.doc.pages?.primary) ? this.doc.pages.primary : [];
    if (e.hidden && primary.some((word) => namesLens(word, title) || word === lens["id"])) {
      return this.fail(i, "hidden", `pages.primary stands "${title}" on the bar, so it cannot be kept off the lists`, 'take it out of "primary" with arrange-pages first');
    }
    const was = lens["hidden"] === true;
    if (e.hidden) lens["hidden"] = true;
    else delete lens["hidden"];
    if (was === e.hidden) this.said.push(e.hidden ? `The lens "${title}" was already kept off the lists.` : `The lens "${title}" was already listed.`);
    else this.said.push(e.hidden ? `The lens "${title}" is kept off the bar and the page list; a link or navigate still reaches it.` : `The lens "${title}" is listed on the bar and the page list again.`);
  }

  /**
   * "EXPORT CSV" OFFERED ON A PLACE, OR TO NOBODY (Roadmap f-view-export-csv):
   * a lens that lists records, or a kind's list (its list item's `export`)
   * named by its kind or its plural where no lens has the title. On is the
   * default, so turning it on takes the key away.
   */
  private setLensExport(i: number, e: Doc) {
    const kind = e.of === undefined ? this.listNamed(e.title) : undefined;
    if (kind !== undefined) return this.setListExport(kind, e.export);
    const index = this.lensIndex(i, e.title, e.of);
    if (index < 0) return;
    const lens: Doc = this.items()[index]!;
    const title = String(lens["title"]);
    if (isShippedLens(String(lens["draws"])) && !listsRecords(String(lens["draws"]))) {
      return this.fail(i, "export", `"${title}" is a ${String(lens["draws"])} lens, which lists no records, so it has nothing to export`, `only ${LENSES_THAT_LIST.join(", ")} lenses and a kind's list offer "Export CSV"`);
    }
    const was = lens["export"] !== false;
    if (e.export) delete lens["export"];
    else lens["export"] = false;
    if (was === e.export) this.said.push(e.export ? `The lens "${title}" already offers Export CSV.` : `The lens "${title}" already offers Export CSV to nobody.`);
    else this.said.push(e.export ? `The lens "${title}" offers Export CSV again.` : `The lens "${title}" offers Export CSV to nobody.`);
  }

  /**
   * WHICH ROLES A DECLARED LENS IS DRAWN FOR, set, changed or cleared (Graview
   * HQ feature:f-set-lens-roles-edit): the lens by its title (and its kind,
   * with "of", where two share a title), its roles judged as add-view judges
   * them. Null draws it for everybody again. A kind's own list, named by its
   * plural or its kind, takes roles the same way (Graview HQ
   * feature:f-kind-list-roles), kept as its list item's `roles`: the page
   * is drawn only for them, and who sees its records is still the sights'.
   */
  private setLensRoles(i: number, e: Doc) {
    // A kind's list named by its kind alone ("of" and no title) is a list, as one named by its plural is (Graview HQ feature:f-sights-sharp-edges).
    const kind = e.title === undefined ? (e.of !== undefined && this.doc.kinds[e.of] ? (e.of as string) : undefined) : e.of === undefined ? this.listNamed(e.title) : undefined;
    if (kind !== undefined) return this.setListRoles(i, kind, e.roles);
    if (e.title === undefined) {
      const titles = this.items().flatMap((lens: Doc) => (isLensView(lens) && typeof lens["title"] === "string" ? [`"${lens["title"]}"`] : []));
      return this.failAs("place-roles-shape", i, "title", `set-view-roles names the lens it sets by its title, and this one names none${e.of !== undefined ? `, and "${e.of}" is not a kind this app has` : ""}`, `"title": the view's title${titles.length ? ` (${listOf(titles)})` : ""}, with "of" its kind where two views share a title`);
    }
    const index = this.lensIndex(i, e.title, e.of);
    if (index < 0) return;
    const lens: Doc = this.items()[index]!;
    const title = String(lens["title"]);
    const was: readonly string[] | undefined = Array.isArray(lens["roles"]) ? lens["roles"] : undefined;
    if (e.roles === null) {
      delete lens["roles"];
      return void this.said.push(was ? `The lens "${title}" is drawn for everybody again.` : `The lens "${title}" was already drawn for everybody.`);
    }
    if (e.roles === undefined) return this.failAs("place-roles-shape", i, "roles", `set-view-roles says which roles "${title}" is drawn for, and this one says none`, `"roles": ["${declaredRolesOfDocument(this.doc)[0] ?? "member"}"], or "roles": null to draw it for everybody`);
    const refused = rolesListFindings(e.roles, declaredRolesOfDocument(this.doc), `"${title}"`, "roles")[0];
    if (refused) return this.failAs(refused.code, i, "roles", refused.message, refused.fix);
    const roles = [...new Set(e.roles as string[])];
    lens["roles"] = roles;
    const who = listOf(roles.map((role) => (role === VISITOR_SEAT ? "visitors" : `"${role}"`)));
    if (was && was.length === roles.length && was.every((role) => roles.includes(role))) this.said.push(`The lens "${title}" was already drawn only for ${who}.`);
    else this.said.push(`The lens "${title}" is drawn only for ${who}${was ? "" : "; every other seat is not offered it"}.`);
  }

  /**
   * WHICH ROLES A KIND'S OWN LIST IS DRAWN FOR (Graview HQ
   * feature:f-kind-list-roles): one more page, as a lens is. Kept as its
   * list item's `roles`; null draws it for everybody again. The page only:
   * what records a seat sees is still its sights', and a record's own page
   * still opens for a seat that may see the record.
   */
  private setListRoles(i: number, kind: string, given: unknown) {
    const plural = pluralWords(this.doc, kind);
    const held = this.listItem(kind);
    const was: readonly string[] | undefined = Array.isArray(held?.["roles"]) ? held!["roles"] : undefined;
    if (given === null) {
      if (was) {
        delete held!["roles"];
        this.listTidied(kind);
      }
      return void this.said.push(was ? `The list of ${plural} is drawn for everybody again.` : `The list of ${plural} was already drawn for everybody.`);
    }
    if (given === undefined) return this.failAs("place-roles-shape", i, "roles", `set-view-roles says which roles the list of ${plural} is drawn for, and this one says none`, `"roles": ["${declaredRolesOfDocument(this.doc)[0] ?? "member"}"], or "roles": null to draw it for everybody`);
    const refused = rolesListFindings(given, declaredRolesOfDocument(this.doc), `The list of ${plural}`, "roles")[0];
    if (refused) return this.failAs(refused.code, i, "roles", refused.message, refused.fix);
    const roles = [...new Set(given as string[])];
    this.listItem(kind, true)!["roles"] = roles;
    const who = listOf(roles.map((role) => (role === VISITOR_SEAT ? "visitors" : `"${role}"`)));
    if (was && was.length === roles.length && was.every((role) => roles.includes(role))) this.said.push(`The list of ${plural} was already drawn only for ${who}.`);
    else this.said.push(`The list of ${plural} is drawn only for ${who}${was ? "" : "; every other seat is not offered it"}. Who sees which ${plural} is still the sights', and each one's own page still opens for them.`);
  }

  /** A kind's list offering "Export CSV", or offering it to nobody. */
  private setListExport(kind: string, exported: boolean) {
    const plural = pluralWords(this.doc, kind);
    const list = this.listItem(kind, true)!;
    const was = list["export"] !== false;
    if (exported) delete list["export"];
    else list["export"] = false;
    this.listTidied(kind);
    if (was === exported) this.said.push(exported ? `The list of ${plural} already offers Export CSV.` : `The list of ${plural} already offers Export CSV to nobody.`);
    else this.said.push(exported ? `The list of ${plural} offers Export CSV again.` : `The list of ${plural} offers Export CSV to nobody.`);
  }

  /** The kind whose list a title names — the kind's name, its plural, or its list item's id or title — where no lens is called that. */
  private listNamed(title: string): string | undefined {
    if (this.items().some((lens) => isLensView(lens) && (lens["id"] === title || (typeof lens["title"] === "string" && placeSlug(lens["title"]) === placeSlug(title))))) return undefined;
    const item = this.items().find((one) => isListView(one) && (one["id"] === title || (typeof one["title"] === "string" && placeSlug(one["title"]) === placeSlug(title))));
    if (item && typeof item["of"] === "string" && this.doc.kinds[item["of"]]) return item["of"];
    return Object.keys(this.doc.kinds).find((kind) => kind === title || placeSlug(pluralWords(this.doc, kind)) === placeSlug(title));
  }

  /** A kind's list kept off the bar's places and the front page (its list item `hidden: true`), or put back on them. */
  private setListHidden(i: number, kind: string, hidden: boolean) {
    const plural = pluralWords(this.doc, kind);
    const primary: readonly string[] = Array.isArray(this.doc.pages?.primary) ? this.doc.pages.primary : [];
    const id = this.listItem(kind)?.["id"];
    if (hidden && primary.some((word) => word === kind || word === id || placeSlug(word) === placeSlug(plural))) {
      return this.fail(i, "hidden", `pages.primary stands the list of ${plural} on the bar, so it cannot be kept off the lists`, 'take it out of "primary" with arrange-pages first');
    }
    const hiddenBy: readonly string[] = Array.isArray(this.doc.pages?.hide) ? this.doc.pages.hide : [];
    const was = this.listItem(kind)?.["hidden"] === true || hiddenBy.includes(kind) || (id !== undefined && hiddenBy.includes(id));
    if (was === hidden) {
      this.said.push(hidden ? `The list of ${plural} was already kept off the lists.` : `The list of ${plural} was already listed.`);
      return;
    }
    if (hidden) this.listItem(kind, true)!["hidden"] = true;
    else {
      const item = this.listItem(kind);
      if (item) delete item["hidden"];
      this.listTidied(kind);
      // Kept off by the arrangement too: listed again there.
      if (this.doc.pages && Array.isArray(this.doc.pages.hide)) {
        const hide = this.doc.pages.hide.filter((one: string) => one !== kind && one !== id);
        if (hide.length > 0) this.doc.pages.hide = hide;
        else delete this.doc.pages.hide;
        if (Object.keys(this.doc.pages).length === 0) delete this.doc.pages;
      }
    }
    this.said.push(hidden ? `The list of ${plural} is kept off the bar's places and the front page; its address and the links to it still reach it.` : `The list of ${plural} is listed on the bar's places and the front page again.`);
  }

  private removeLens(i: number, e: Doc) {
    const index = this.lensIndex(i, e.title, e.of);
    if (index < 0) return;
    const said = this.removeLensAt(index);
    this.said.push(`${capitalize(said.replace(/ \(the app opens at its home again\)$/, ""))} is removed${said.endsWith("again)") ? "; the app opens at its home again" : ""}.`);
  }

  private arrangePages(i: number, given: Doc) {
    const e: Doc = given;
    if (e.order === undefined && e.hide === undefined && e.first === undefined && e.primary === undefined && e.filters === undefined && e.sort === undefined && e.group === undefined && e.opens === undefined) return this.fail(i, "", 'arrange-pages says at least one of "order", "hide", "first", "primary", "filters", "sort", "group" or "opens"');
    // A list's order and grouping are judged as the checker judges them, each refusal its sentence.
    for (const part of ["sort", "group"] as const) {
      for (const [kind, spec] of Object.entries((e[part] ?? {}) as Record<string, unknown>)) {
        if (!this.doc.kinds[kind]) return this.fail(i, `${part}.${kind}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`);
        if (spec === null) continue;
        const [finding] = kindListFindings(kind, { [part]: spec } as KindList, documentListFields(this.doc.kinds[kind]), `${part}.${kind}`);
        if (finding) return this.fail(i, finding.path.replace(new RegExp(`^${part}\\.${kind}\\.${part}`), `${part}.${kind}`), finding.message.replace(/\.$/, ""), finding.fix.replace(/\.$/, ""));
      }
    }
    for (const [kind, keys] of Object.entries((e.filters ?? {}) as Record<string, readonly string[] | null>)) {
      if (!this.doc.kinds[kind]) return this.fail(i, `filters.${kind}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`);
      for (const [n, key] of (keys ?? []).entries()) {
        const offered = this.filterKeys(kind);
        if (!offered.includes(key)) return this.fail(i, `filters.${kind}.${n}`, `${kind} cannot be filtered by "${key}"`, `name one of ${offered.join(", ")}`);
      }
    }
    const titles = this.items().flatMap((lens: Doc) => (isLensView(lens) && typeof lens["title"] === "string" ? [`"${lens["title"]}"`] : []));
    /** A view named by its id or its title: its id, which is what the arrangement and a list's `opens` keep. */
    const viewId = (word: string): string | undefined => {
      const item = this.items().find((lens) => isLensView(lens) && (lens["id"] === word || namesLens(word, String(lens["title"] ?? ""))));
      return item ? String(item["id"]) : undefined;
    };
    const opensAs = new Map<string, string | null>();
    for (const [kind, title] of Object.entries((e.opens ?? {}) as Record<string, string | null>)) {
      if (!this.doc.kinds[kind]) return this.fail(i, `opens.${kind}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`);
      if (title === null) {
        opensAs.set(kind, null);
        continue;
      }
      const over = this.items().find((lens) => isLensView(lens) && (lens["id"] === title || namesLens(title, String(lens["title"] ?? ""))) && (ofKindsIn(lens)[0] ?? kindsBound(lens)[0]) === kind);
      if (!over) return this.fail(i, `opens.${kind}`, `"${title}" is not a place over ${pluralWords(this.doc, kind)}`, `name a lens over them (${titles.join(", ") || "none is declared"})`);
      opensAs.set(kind, String(over["id"]));
    }
    const kinds = Object.keys(this.doc.kinds);
    // A host's view is named as `view:<its name>`; by its title or name too where the host says its views (`EditOptions.views`).
    const viewsSaid = this.viewsSaid();
    const primary: string[] = [];
    for (const [n, word] of (e.primary ?? []).entries()) {
      if (typeof word === "string" && this.opens(word) && word.trim().toLowerCase() !== "home") {
        primary.push(viewId(word) ?? word);
        continue;
      }
      const view = typeof word === "string" ? this.viewNamed(i, `primary.${n}`, word) : undefined;
      if (view === null) return;
      if (view === undefined) return this.fail(i, `primary.${n}`, `"${word}" is not a kind or a place to stand on the bar (Home always does)`, `name a kind (${kinds.join(", ")}), a place (${titles.join(", ") || "none is declared"}) or ${viewsSaid}`);
      primary.push(view);
    }
    const order: string[] = [];
    for (const [n, word] of (e.order ?? []).entries()) {
      const view = kinds.includes(word) ? word : this.viewNamed(i, `order.${n}`, word);
      if (view === null) return;
      if (view === undefined) return this.fail(i, `order.${n}`, `"${word}" is not a kind this app has, nor a view its host keeps; it has ${kinds.join(", ")}`, `name a kind or ${viewsSaid}`);
      if (order.includes(view)) return this.fail(i, `order.${n}`, `"${word}" is named twice`);
      order.push(view);
    }
    for (const [n, kind] of (e.hide ?? []).entries()) {
      if (!kinds.includes(kind)) return this.fail(i, `hide.${n}`, `"${kind}" is not a kind this app has; it has ${kinds.join(", ")}`);
      if (e.hide.indexOf(kind) !== n) return this.fail(i, `hide.${n}`, `"${kind}" is named twice`);
    }
    let first: string | null | undefined = typeof e.first === "string" ? (viewId(e.first) ?? e.first) : e.first;
    if (typeof e.first === "string" && !this.opens(e.first)) {
      const view = this.viewNamed(i, "first", e.first);
      if (view === null) return;
      if (view === undefined) return this.fail(i, "first", `"${e.first}" is not a place, a kind, a view its host keeps or "home"`, `name a place (${titles.join(", ") || "none is declared"}), a kind (${kinds.join(", ")}), ${viewsSaid} or "home"`);
      first = view;
    }
    const pages = (this.doc.pages ??= {});
    const said: string[] = [];
    if (e.order !== undefined) {
      if (e.order === null || e.order.length === 0) {
        delete pages.order;
        said.push("the kinds go back to the order they were declared in");
      } else {
        pages.order = order;
        const one = order.length === 1 && viewReference(order[0]!) !== undefined;
        said.push(`${listOf(order.map((word) => (viewReference(word) !== undefined ? this.viewWords(word) : pluralWords(this.doc, word))))} ${one ? "comes first" : "come first, in that order"}`);
      }
    }
    if (e.hide !== undefined) {
      if (e.hide === null || e.hide.length === 0) {
        delete pages.hide;
        said.push("the places and the front page show every kind");
      } else {
        pages.hide = [...e.hide];
        said.push(`the places and the front page leave off ${listOf(e.hide.map((k: string) => pluralWords(this.doc, k)))}`);
      }
    }
    if (e.first !== undefined) {
      if (e.first === null || e.first.trim().toLowerCase() === "home") {
        if (e.first === null) delete pages.first;
        else pages.first = e.first;
        said.push("the app opens at its home");
      } else {
        pages.first = first;
        // A view by its id is said by its title: the id is an address word, not what a person calls it.
        const titled = itemsIn(this.doc).find((item) => item["id"] === first)?.["title"];
        // Named by its title, kept by its id: said, so a host that reads pages.first back is not surprised by a word it never wrote.
        const byId = typeof titled === "string" && e.first.trim() !== first ? ` (kept as its id, "${first}", which a retitle leaves standing)` : "";
        said.push(`the app opens on ${viewReference(first!) !== undefined ? this.viewWords(first!) : `"${typeof titled === "string" ? titled : first}"`}${byId}`);
      }
    }
    if (e.primary !== undefined) {
      if (e.primary === null || e.primary.length === 0) {
        delete pages.primary;
        said.push("the bar stands up the main kinds and their pictures");
      } else {
        pages.primary = primary;
        said.push(`the bar stands up ${listOf(primary.map((word: string) => (viewReference(word) !== undefined ? this.viewWords(word) : `"${word}"`)))} beside Home`);
      }
    }
    // Each kind's list keeps what this edit does not say: its filters, its order, its grouping (its list item's options), and the view it opens as.
    const listOfKind = (kind: string, part: "filters" | "sort" | "group" | "opens", value: unknown) => {
      const list = this.listItem(kind, value !== null);
      if (!list) return;
      if (part === "opens") {
        if (value === null) delete list["opens"];
        else list["opens"] = value;
      } else {
        const options = isObject(list["options"]) ? list["options"] : (list["options"] = {});
        if (value === null) delete options[part];
        else options[part] = value;
      }
      this.listTidied(kind);
    };
    for (const [kind, keys] of Object.entries((e.filters ?? {}) as Record<string, readonly string[] | null>)) {
      if (keys === null || keys.length === 0) {
        listOfKind(kind, "filters", null);
        said.push(`the list of ${pluralWords(this.doc, kind)} offers its own filters again`);
      } else {
        listOfKind(kind, "filters", [...keys]);
        said.push(`the list of ${pluralWords(this.doc, kind)} filters by ${listOf(keys.map((key) => `"${key}"`))}`);
      }
    }
    for (const part of ["sort", "group"] as const) {
      for (const [kind, spec] of Object.entries((e[part] ?? {}) as Record<string, KindList["sort"] | KindList["group"] | null>)) {
        listOfKind(kind, part, spec === null ? null : clone(spec));
        const plural = pluralWords(this.doc, kind);
        if (spec === null) said.push(part === "sort" ? `the list of ${plural} opens in its own order again` : `the list of ${plural} opens ungrouped again`);
        else said.push(`the list of ${plural} opens ${kindListWords({ [part]: spec } as KindList, this.listKeyType(kind))[part]}`);
      }
    }
    for (const [kind, title] of Object.entries((e.opens ?? {}) as Record<string, string | null>)) {
      listOfKind(kind, "opens", opensAs.get(kind) ?? null);
      said.push(title === null ? `the list of ${pluralWords(this.doc, kind)} opens as a list again` : `the list of ${pluralWords(this.doc, kind)} opens as "${title}"`);
    }
    if (Object.keys(pages).length === 0) delete this.doc.pages;
    this.said.push(`${capitalize(listOf(said))}.`);
  }

  /**
   * A KIND'S LIST FOLLOWS ITS FIELDS. Its order and grouping name a field
   * renamed by its new name; one gone (or a computed field no longer worked
   * out) lets go of the part that named it — a tiebreak, the order, the
   * grouping — and says so. A list left saying nothing is unsaid.
   */
  private listsFollow(kind: string, from: string, to: string | undefined): string[] {
    const item = this.listItem(kind);
    const list: Doc | undefined = isObject(item?.["options"]) ? item!["options"] : undefined;
    if (!list) return [];
    const out: string[] = [];
    const sort = listSort(list.sort);
    if (sort && (sort.by === from || sort.then?.by === from)) {
      if (to !== undefined) {
        if (typeof list.sort === "string") list.sort = to;
        else {
          if (list.sort.by === from) list.sort.by = to;
          if (list.sort.then === from) list.sort.then = to;
          else if (isObject(list.sort.then) && list.sort.then["by"] === from) list.sort.then.by = to;
        }
      } else if (sort.by === from) delete list.sort;
      else delete list.sort.then;
      out.push(`the ${kind} list's order`);
    }
    if (listGroup(list.group)?.by === from) {
      if (to === undefined) delete list.group;
      else if (typeof list.group === "string") list.group = to;
      else list.group.by = to;
      out.push(`the ${kind} list's grouping`);
    }
    this.listsTidied(kind);
    return out;
  }

  /** A field retyped or a choice dropped: the list's order and grouping keep what still holds, and let go of what does not. */
  private listsHold(kind: string, removedOptions: readonly string[] = []): string[] {
    const item = this.listItem(kind);
    const list: Doc | undefined = isObject(item?.["options"]) ? item!["options"] : undefined;
    if (!list) return [];
    const out: string[] = [];
    if (isObject(list.group) && removedOptions.length > 0) {
      for (const part of ["order", "closed"] as const) {
        if (!Array.isArray(list.group[part])) continue;
        const kept = (list.group[part] as string[]).filter((value) => !removedOptions.includes(value));
        if (kept.length === list.group[part].length) continue;
        if (kept.length > 0) list.group[part] = kept;
        else delete list.group[part];
        if (!out.includes(`the ${kind} list's grouping`)) out.push(`the ${kind} list's grouping`);
      }
    }
    for (const finding of kindListFindings(kind, list as KindList, documentListFields(this.doc.kinds[kind]), "list")) {
      const part = finding.path.slice("list.".length).startsWith("sort") ? "sort" : "group";
      if (list[part] === undefined) continue;
      delete list[part];
      out.push(`the ${kind} list's ${part === "sort" ? "order" : "grouping"}`);
    }
    this.listsTidied(kind);
    return out;
  }

  private listsTidied(kind: string) {
    this.listTidied(kind);
  }

  /** What a key of a kind's list reads as, for the words its order is said in: a computed field is a number. */
  private listKeyType(kind: string): (key: string) => ReturnType<typeof sortTypeOfDocumentField> {
    const spec = this.doc.kinds[kind];
    return (key) => (spec?.computed?.[key] !== undefined ? "number" : sortTypeOfDocumentField(spec?.fields?.[key]?.type));
  }

  /** What a kind's list may be filtered by: its fields, its relations either way, `is`, and a choice at a relation's single far kind. */
  private filterKeys(kind: string): readonly string[] {
    const kinds = this.doc.kinds as Record<string, Doc>;
    const keys = new Set<string>(["is", ...Object.keys(kinds[kind]?.fields ?? {})]);
    const edges = new Map<string, readonly string[]>();
    for (const [edge, spec] of Object.entries((kinds[kind]?.edges ?? {}) as Record<string, Doc>)) edges.set(edge, spec.to === "*" ? [] : [spec.to].flat());
    for (const [other, spec] of Object.entries(kinds)) {
      for (const [edge, declared] of Object.entries((spec.edges ?? {}) as Record<string, Doc>)) {
        if (other !== kind && !edges.has(edge) && (declared.to === "*" || [declared.to].flat().includes(kind))) edges.set(edge, [other]);
      }
    }
    for (const [edge, far] of edges) {
      keys.add(edge);
      if (far.length !== 1 || far[0] === kind) continue;
      for (const [field, spec] of Object.entries((kinds[far[0]!]?.fields ?? {}) as Record<string, Doc>)) if (spec.type === "enum") keys.add(`${edge}.${field}`);
    }
    return [...keys];
  }

  /** Whether `first` names something the app can open on: home, a kind or its plural, a titled lens. */
  /**
   * A HOST'S VIEW, NAMED IN THE ARRANGEMENT: `view:<its manifest name>`,
   * or — where the host says its views (`EditOptions.views`) — its title
   * or name, written as `view:<name>`. Undefined for a word that is no
   * view; null once it is refused.
   */
  private viewNamed(i: number, path: string, word: string): string | null | undefined {
    const name = viewReference(word.trim());
    const views = this.keptViews()?.filter((view) => view.attach !== "home" && view.cardinality !== "one" && Boolean(view.title));
    if (!views) {
      if (name === undefined) return undefined;
      // On the host's word: drawn where it is named once the host registers it (`graview check` says so).
      this.pending.add(name);
      return VIEW_REFERENCE + name;
    }
    const view = name !== undefined ? views.find((one) => one.name === name) : (views.find((one) => one.title === word.trim() || one.name === word.trim()) ?? views.find((one) => placeSlug(one.title!) === placeSlug(word)));
    if (view) return VIEW_REFERENCE + view.name;
    if (name === undefined) return undefined;
    return (this.fail(i, path, `the host keeps no view named "${name}"`, `name one of ${views.map((one) => `"${VIEW_REFERENCE}${one.name}" (${one.title})`).join(", ") || "none: the host keeps no picture of a kind"}`), null);
  }

  /** The views the host keeps, under the names this batch has given them so far (`rename-view`). */
  private keptViews(): readonly HostView[] | undefined {
    if (this.renamedViews.size === 0) return this.options.views;
    return this.options.views?.map((view) => (this.renamedViews.has(view.name) ? { ...view, name: this.renamedViews.get(view.name)! } : view));
  }

  /** The name a view the host keeps by `name` has once this change is made (`rename-view`). */
  viewNameNow(name: string): string {
    return this.renamedViews.get(name) ?? name;
  }

  /** Each view this batch renamed: its name as the host keeps it, to the name it has now. */
  private readonly renamedViews = new Map<string, string>();

  /**
   * A VIEW RENAMED (Roadmap f-rename-view): every `view:<name>` the
   * arrangement holds — the order, the place the app opens on, the bar —
   * follows the new name. The view itself, and every version of it the
   * host keeps, is the host's to move: this edit is what tells it to.
   * Refused: a name that is no view's name (a manifest's rule), a name
   * another view has, and a view nothing names — the host's list where it
   * says its views, the document's own references where it does not.
   */
  private renameView(i: number, word: string, to: string) {
    const from = viewReference(word.trim()) ?? word.trim();
    const name = viewReference(to.trim()) ?? to.trim();
    if (!VIEW_NAME.test(name)) return this.fail(i, "to", `"${to}" is not a view's name: lower-case letters, digits and hyphens, like "${placeSlug(to) || "vendor-board"}"`);
    const pages = (this.doc.pages ?? {}) as Doc;
    const named = (one: string): boolean => pages.first === VIEW_REFERENCE + one || (["order", "primary"] as const).some((part) => Array.isArray(pages[part]) && pages[part].includes(VIEW_REFERENCE + one));
    const views = this.keptViews();
    const view = views?.find((one) => one.name === from);
    if (views ? !view : !named(from))
      return this.fail(
        i,
        "view",
        views ? `the host keeps no view named "${from}"` : `nothing in this app names a view "${from}", and its host did not say its views`,
        views ? `name one of ${views.map((one) => `"${one.name}"`).join(", ") || "none: the host keeps no view"}` : undefined,
      );
    if (name === from) return this.fail(i, "to", `the view is already called "${from}"`);
    const other = views?.find((one) => one.name === name);
    if (other || named(name)) return this.fail(i, "to", `another view is already called "${name}"${other?.title ? ` (${other.title})` : ""}`, "choose a name no other view has");
    const moved: string[] = [];
    const rename = (one: string) => (one === VIEW_REFERENCE + from ? VIEW_REFERENCE + name : one);
    if (Array.isArray(pages.order) && pages.order.includes(VIEW_REFERENCE + from)) {
      pages.order = pages.order.map(rename);
      moved.push("the order");
    }
    if (pages.first === VIEW_REFERENCE + from) {
      pages.first = VIEW_REFERENCE + name;
      moved.push("the place the app opens on");
    }
    if (Array.isArray(pages.primary) && pages.primary.includes(VIEW_REFERENCE + from)) {
      pages.primary = pages.primary.map(rename);
      moved.push("the bar");
    }
    const original = [...this.renamedViews].find(([, now]) => now === from)?.[0] ?? from;
    this.renamedViews.set(original, name);
    if (this.pending.delete(from)) this.pending.add(name);
    const called = view?.attach === "home" ? `The home's view "${from}"` : `The view "${view?.title ?? from}"`;
    this.said.push(`${called} is now called "${name}"${moved.length > 0 ? `; ${listOf(moved)} name it so` : ""}.`);
  }

  /** The views this edit names on the host's word, said once they are written. */
  private readonly pending = new Set<string>();

  /** What a fix says a view is named by. */
  private viewsSaid(): string {
    const views = this.keptViews()?.filter((view) => view.attach !== "home" && view.cardinality !== "one" && Boolean(view.title));
    if (!views) return `a view its host keeps, as "${VIEW_REFERENCE}<its name>"`;
    return views.length > 0 ? `a view its host keeps (${views.map((one) => `"${one.title}"`).join(", ")})` : "a view (its host keeps none)";
  }

  /** A host's view in a sentence: its title, where the host said it. */
  private viewWords(word: string): string {
    const name = viewReference(word)!;
    const title = this.keptViews()?.find((view) => view.name === name)?.title;
    return `the view "${title ?? name}"${this.pending.has(name) ? " (once the host registers it)" : ""}`;
  }

  private opens(first: string): boolean {
    const word = first.trim();
    if (word.toLowerCase() === "home" || word === "/") return true;
    if (this.doc.kinds[word]) return true;
    if (Object.keys(this.doc.kinds).some((k) => placeSlug(pluralWords(this.doc, k)) === placeSlug(word))) return true;
    return this.items().some((lens: Doc) => (isLensView(lens) && (lens["id"] === word || (typeof lens["title"] === "string" && namesLens(word, lens["title"])))) || (isListView(lens) && lens["id"] === word));
  }

  private setComputed(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    const name: string = e.name;
    const plural = capitalize(pluralWords(this.doc, e.kind));
    const existing = spec.computed?.[name];
    if (e.expr === null) {
      if (existing === undefined) return this.fail(i, "name", `${e.kind} works out nothing called "${name}"${spec.computed ? `; it works out ${Object.keys(spec.computed).join(", ")}` : ""}`);
      const gone = this.dropComputed(e.kind, name).slice(1);
      this.said.push(`${plural} no longer work out "${name}"${gone.length ? `; ${listOf(gone)} ${gone.length === 1 ? "goes" : "go"} with it` : ""}.`);
      return;
    }
    if (existing === undefined) {
      if (e.expr === undefined) return this.fail(i, "expr", `to work out "${name}", give its expression, like "list * units"`);
      if (spec.fields[name] || spec.edges?.[name]) return this.fail(i, "name", `${e.kind} already has a ${spec.fields[name] ? "field" : "relation"} called "${name}"`);
      if (KEYWORDS.has(name)) return this.fail(i, "name", `"${name}" is a word the rule language keeps; pick another name`);
      if (Object.keys(spec.computed ?? {}).length >= MOST_COMPUTED) return this.fail(i, "name", `a kind works out at most ${MOST_COMPUTED} computed fields`);
    }
    const was: Doc = existing === undefined ? {} : typeof existing === "string" ? { expr: existing } : { ...existing };
    const next: Doc = { ...was };
    if (e.expr !== undefined) next.expr = e.expr;
    for (const key of ["label", "description"] as const) {
      if (e[key] === null) delete next[key];
      else if (e[key] !== undefined) next[key] = e[key];
    }
    if (e.hidden === true) next.hidden = true;
    else if (e.hidden === false || e.hidden === null) delete next.hidden;
    try {
      parseExpr(next.expr);
    } catch (err) {
      if (err instanceof ExprSyntaxError) return this.fail(i, "expr", `${err.sentence} (at character ${err.at + 1})`);
      throw err;
    }
    // Kept short where it was said short: a bare expression is the same field as { expr }.
    (spec.computed ??= {})[name] = Object.keys(next).length === 1 ? next.expr : next;
    const findings = validateComputed(
      new Map(Object.entries(this.doc.kinds).map(([kind, k]: [string, Doc]) => [kind, { fields: new Set(Object.keys(k.fields)), edges: new Set(Object.keys(k.edges ?? {})), computed: computedOf(k), linked: new Set(linkedEdges(k.edges as never).keys()) }])),
      (kind, n) => `kinds.${kind}.computed.${n}`,
    ).filter((f) => f.severity === "error" && f.path === `kinds.${e.kind}.computed.${name}`);
    for (const f of findings) this.fail(i, "expr", f.message, f.fix);
    if (findings.length > 0) return;
    if (existing === undefined) this.said.push(`${plural} work out "${name}": ${next.expr}${next.label ? `, shown as "${next.label}"` : ""}.`);
    else if (was.expr !== next.expr) this.said.push(`How ${pluralWords(this.doc, e.kind)} work out "${name}" changes: ${next.expr}.`);
    else if (e.hidden !== undefined && e.label === undefined && e.description === undefined) this.said.push(next.hidden ? `${plural}' "${name}" is kept off their pages, cards and CSV, and still worked out for sorts, rules and views.` : `${plural}' "${name}" is shown on their pages, cards and CSV.`);
    else this.said.push(`${plural}' "${name}" is ${next.label ? `shown as "${next.label}"` : "shown by its name"}${next.description ? `, described as "${next.description}"` : ""}.`);
  }

  // ── who the people are, and who may do and see what (FR-170) ──

  /** The last edit that changed the people or the policy: where what they make together is judged. */
  lastPolicyEdit = -1;

  private failAs(code: string, i: number, path: string, message: string, fix?: string) {
    this.findings.push(error(code, `edits.${i}${path ? `.${path}` : ""}`, message, fix));
  }

  private setPeople(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    this.lastPolicyEdit = i;
    const already = (spec.people === true) === e.people;
    if (e.people && !already) {
      // Exactly one kind is the people: a principal's id is a record of it, never of one of two.
      const other = peopleKinds(this.doc.kinds)[0];
      if (other) return this.failAs("people-ambiguous", i, "kind", `${pluralOf(this.doc.kinds, other)} are already the people who sign in, and an app has one kind for them`, `{"op": "set-people", "kind": "${other}", "people": false} first, in the same change`);
      spec.people = true;
    } else if (!e.people) delete spec.people;
    this.said.push(peopleSentence(this.doc.kinds, e.kind, e.people, already));
  }

  /**
   * A KIND WHOSE RECORDS SAY WHO HOLDS WHICH ROLE IN WHICH RECORD (Graview HQ
   * feature:f-sights-say-a-control-plane): its relation to that record, its
   * relation to the person and its role field, judged as the compile judges
   * them; or none. What the sights and grants held in a record make of it
   * is judged once the change is whole (`peopleProblems`).
   */
  private setMembership(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    this.lastPolicyEdit = i;
    const was = spec.membership;
    if (e.membership === null) delete spec.membership;
    else {
      spec.membership = { ...e.membership };
      for (const problem of membershipProblems(this.doc.kinds, e.kind)) {
        if (was === undefined) delete spec.membership;
        else spec.membership = was;
        return this.failAs(problem.code, i, problem.key, problem.message, problem.fix);
      }
    }
    this.said.push(membershipSentence(this.doc.kinds, e.kind, spec.membership, JSON.stringify(was) === JSON.stringify(spec.membership)));
  }

  /**
   * A KIND WHOSE RECORDS A HOST LETS A REQUEST IN BY (Graview HQ
   * feature:f-principal-names-its-grant): a chat's grant, a token — or none.
   * What the sights that ask of a seat's credential make of it is judged
   * once the change is whole (`peopleProblems`).
   */
  private setCredential(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    this.lastPolicyEdit = i;
    const already = (spec.credential === true) === e.credential;
    if (e.credential) spec.credential = true;
    else delete spec.credential;
    this.said.push(credentialSentence(this.doc.kinds, e.kind, e.credential, already));
  }

  /** A kind's records kept or removed, never archived (FR-173) — or archived and merged again. */
  private setArchives(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    const already = (spec.archives !== false) === e.archives;
    if (!e.archives && !already) {
      // A grant that names one of the three acts would name an act the app no longer has.
      const gone = new Set(["archive", "unarchive", "merge"].map((verb) => `${verb}-${e.kind}`).filter((act) => !this.doc.acts?.[act]));
      const grant = (this.doc.policy?.grants ?? []).find((g: Doc) => Array.isArray(g.mutations) && g.mutations.some((m: string) => gone.has(m)));
      if (grant) {
        const named: string[] = grant.mutations.filter((m: string) => gone.has(m));
        return this.failAs("grant-unknown-mutation", i, "archives", `a grant names ${listOf(named.map((m) => `"${m}"`))}, which ${pluralOf(this.doc.kinds, e.kind)} would no longer have`, `{"op": "remove-grant", "roles": ${JSON.stringify(grant.roles)}, "mutations": ${JSON.stringify(grant.mutations)}} first, in the same change`);
      }
      spec.archives = false;
    } else if (e.archives) delete spec.archives;
    if (!already) this.toolsMoved.add(`archive-${e.kind}, unarchive-${e.kind} and merge-${e.kind} ${e.archives ? "are offered" : "are gone"}`);
    this.said.push(archivesSentence(this.doc.kinds, e.kind, e.archives, already));
  }

  /**
   * WHAT THE APP'S OWN ACTOR MAY DO ON ITS OWN (`@graview/core/tidying`):
   * a kind never tidied, or never linked automatically, or tidied again; a
   * relation never made or broken automatically, or tidied again. A kind
   * never tidied is given no leave-alone-<kind> or allow-tidying-<kind>,
   * which a grant may not then name.
   */
  /**
   * WHAT A KIND FOLLOWS (Roadmap f-keep-linked): each record of it linked
   * through `via` to a record of `from` takes the fields `set` works out
   * from it, kept in step by the store in the same change; null, it
   * follows nothing and its records keep the values they hold.
   */
  private setDerives(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    if (e.derives === null) {
      const was = spec.derives?.from;
      delete spec.derives;
      this.said.push(was ? derivesSentence(e.kind, undefined) : `${e.kind} follows nothing, as before.`);
      return;
    }
    const { from, via, set } = e.derives as { from: string; via: string; set: Doc };
    if (!this.doc.kinds[from]) return this.fail(i, "derives.from", `"${from}" is not a kind this app has`);
    const joins = (spec.edges?.[via] && (spec.edges[via].to === "*" || spec.edges[via].to.includes(from))) || (this.doc.kinds[from].edges?.[via] && (this.doc.kinds[from].edges[via].to === "*" || this.doc.kinds[from].edges[via].to.includes(e.kind)));
    if (!joins) return this.fail(i, "derives.via", `"${via}" does not join ${words(e.kind)} to ${words(from)}`, `name a relation of ${e.kind} to ${from}, or of ${from} to ${e.kind} (add one with add-relation in the same change)`);
    spec.derives = { from, via, set };
    this.said.push(derivesSentence(e.kind, spec.derives));
  }

  /**
   * WHAT A KIND FOLLOWS, held to a rename or a removal (Roadmap
   * f-keep-linked): the names it says follow a rename; a value reading
   * what is removed goes, and a `derives` left setting nothing, or
   * following a kind or relation that is gone, goes with it.
   */
  private followDerives(r: Rename, removing: boolean): string[] {
    const touched: string[] = [];
    for (const [kind, spec] of Object.entries(this.doc.kinds) as [string, Doc][]) {
      const d = spec.derives;
      if (!d) continue;
      const before = JSON.stringify(d);
      const ctx = new Set([d.from as string]);
      if ((r.t === "kind" && d.from === r.from) || (r.t === "edge" && d.via === r.from)) {
        if (removing) {
          delete spec.derives;
          touched.push(`what ${kind} follows`);
          continue;
        }
      }
      const set: Doc = {};
      for (const [field, value] of Object.entries(d.set ?? {}) as [string, unknown][]) {
        let key = field;
        if (r.t === "field" && r.kind === kind && field === r.from) {
          if (removing) continue;
          key = r.to;
        }
        if (isObject(value) && typeof (value as Doc).expr === "string") {
          const source = (value as Doc).expr as string;
          if (removing) {
            if (!exprMentions(this.doc, source, ctx, r)) set[key] = value;
          } else set[key] = { expr: rewriteExpr(this.doc, source, ctx, r) };
        } else set[key] = value;
      }
      if (!removing && r.t === "kind" && d.from === r.from) d.from = r.to;
      if (!removing && r.t === "edge" && d.via === r.from) d.via = r.to;
      d.set = set;
      if (Object.keys(set).length === 0) {
        delete spec.derives;
        touched.push(`what ${kind} follows`);
      } else if (JSON.stringify(d) !== before) touched.push(`what ${kind} follows`);
    }
    return touched;
  }

  private setTidying(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    const tidying = e.tidying as "never" | "no-links" | "allowed";
    if (e.relation !== undefined) {
      const relation = spec.edges?.[e.relation];
      if (!relation) return this.failAs("edit", i, "relation", `${e.kind} has no relation "${e.relation}"; it has ${Object.keys(spec.edges ?? {}).join(", ") || "none"}`);
      if (tidying === "no-links") return this.failAs("edit", i, "tidying", `a relation is tidied or never ("never"); "no-links" is said of a kind`, `{"op": "set-tidying", "kind": "${e.kind}", "relation": "${e.relation}", "tidying": "never"}`);
      const already = (relation.tidying === "never") === (tidying === "never");
      if (tidying === "never") relation.tidying = "never";
      else delete relation.tidying;
      this.said.push(tidyingSentence(this.doc.kinds, e.kind, e.relation, tidying, already));
      return;
    }
    const was = spec.tidying ?? "allowed";
    const already = was === tidying;
    if (tidying === "never" && !already) {
      // A grant that names leave-alone-<kind> or allow-tidying-<kind> would name an act the app no longer has.
      const gone = new Set(["leave-alone", "allow-tidying"].map((verb) => `${verb}-${e.kind}`).filter((act) => !this.doc.acts?.[act]));
      const grant = (this.doc.policy?.grants ?? []).find((g: Doc) => Array.isArray(g.mutations) && g.mutations.some((m: string) => gone.has(m)));
      if (grant) {
        const named: string[] = grant.mutations.filter((m: string) => gone.has(m));
        return this.failAs("grant-unknown-mutation", i, "tidying", `a grant names ${listOf(named.map((m) => `"${m}"`))}, which ${pluralOf(this.doc.kinds, e.kind)} would no longer have`, `{"op": "remove-grant", "roles": ${JSON.stringify(grant.roles)}, "mutations": ${JSON.stringify(grant.mutations)}} first, in the same change`);
      }
    }
    if (tidying === "allowed") delete spec.tidying;
    else spec.tidying = tidying;
    if (!already && (was === "never" || tidying === "never")) this.toolsMoved.add(`leave-alone-${e.kind} and allow-tidying-${e.kind} ${tidying === "never" ? "are gone" : "are offered"}`);
    this.said.push(tidyingSentence(this.doc.kinds, e.kind, undefined, tidying, already));
  }

  /** How the app's nav is drawn, and what it leaves out (Graview HQ feature:f-nav-styles-declared): refused as the checker refuses it. */
  private setNav(i: number, e: Doc) {
    if (e.style === undefined && e.omit === undefined) return this.fail(i, "", 'set-nav says "style", "omit", or both');
    const was = this.doc.pages?.nav as Doc | undefined;
    const nav: Doc = { ...(was ?? {}) };
    if (e.style === null) delete nav.style;
    else if (e.style !== undefined) nav.style = e.style;
    if (e.omit === null || (Array.isArray(e.omit) && e.omit.length === 0)) delete nav.omit;
    else if (e.omit !== undefined) nav.omit = [...new Set(e.omit as string[])];
    const [finding] = navFindings(nav, "nav");
    if (finding) return this.fail(i, finding.path.replace(/^nav\./, "").replace(/^nav$/, ""), finding.message.replace(/\.$/, ""), finding.fix.replace(/\.$/, ""));
    const pages: Doc = { ...(this.doc.pages ?? {}) };
    if (Object.keys(nav).length === 0) delete pages.nav;
    else pages.nav = nav;
    if (Object.keys(pages).length === 0) delete this.doc.pages;
    else this.doc.pages = pages;
    const said = navSentences(was, pages.nav);
    this.said.push(...(said.length > 0 ? said : ["The nav is drawn as it was."]));
  }

  /**
   * WHAT THE APP SAYS OF SUGGESTIONS AS A WHOLE (Roadmap f-suggestion-votes):
   * `tidying.autoAcceptAt`, the votes for a suggestion at which the app's
   * own actor makes it; null takes it away, and a suggestion waits for
   * somebody who may decide. A `tidying` left saying nothing goes.
   */
  private setAppTidying(e: Doc) {
    const tidying: Doc = { ...(this.doc.tidying ?? {}) };
    if (e.autoAcceptAt !== undefined) {
      const autoAcceptAt = e.autoAcceptAt as number | null;
      const was = tidying.autoAcceptAt as number | undefined;
      if (autoAcceptAt === null) delete tidying.autoAcceptAt;
      else tidying.autoAcceptAt = autoAcceptAt;
      this.said.push(appTidyingSentence(autoAcceptAt ?? undefined, was === (autoAcceptAt ?? undefined)));
    }
    // Whether the votes of people who came only by the link count toward it (Graview HQ feature:f-link-visitor-votes-and-auto-accept); unsaid or null, they do not.
    if (e.countVisitorVotes !== undefined) {
      const counts = e.countVisitorVotes === true;
      const was = tidying.countVisitorVotes === true;
      if (counts) tidying.countVisitorVotes = true;
      else delete tidying.countVisitorVotes;
      this.said.push(visitorVotesSentence(counts, was === counts));
    }
    if (Object.keys(tidying).length === 0) delete this.doc.tidying;
    else this.doc.tidying = tidying;
  }

  /**
   * NOTES FOR THE APP'S MAINTAINERS (Graview HQ
   * feature:f-sights-say-a-control-plane): set on one kind, field,
   * relation, rule or named sight, or taken away with null. Kept in the
   * declaration, never told to a model nor drawn on a page.
   */
  private setNotes(i: number, e: Doc) {
    const targets = [e.kind !== undefined, e.rule !== undefined, e.sight !== undefined].filter(Boolean).length;
    if (targets !== 1 || ((e.field !== undefined || e.relation !== undefined) && e.kind === undefined) || (e.field !== undefined && e.relation !== undefined))
      return this.fail(i, "", "notes are set on one thing: a kind (with a field or a relation of it), a rule, or a sight by its name", 'say {"op": "set-notes", "kind": "…", "notes": "…"}, adding "field" or "relation" for one of its, or {"rule": "…"} or {"sight": "…"} instead of "kind"');
    let holder: Doc | undefined;
    let what: string;
    if (e.rule !== undefined) {
      holder = this.doc.rules?.[e.rule];
      if (!holder) return this.fail(i, "rule", `"${e.rule}" is not a rule this app has`, `one of ${Object.keys(this.doc.rules ?? {}).join(", ") || "no rule yet"}`);
      what = `the rule "${e.rule}"`;
    } else if (e.sight !== undefined) {
      holder = this.doc.policy?.sees?.find((one: Doc) => one.name === e.sight);
      if (!holder) return this.fail(i, "sight", `no sight is called "${e.sight}"`, `name a sight first ({"op": "add-sight", "name": "${e.sight}", …}), or one of ${(this.doc.policy?.sees ?? []).flatMap((one: Doc) => (one.name ? [`"${one.name}"`] : [])).join(", ") || "no named sight yet"}`);
      what = `the sight "${e.sight}"`;
    } else {
      const spec = this.kind(i, e.kind);
      if (!spec) return;
      if (e.field !== undefined) {
        holder = this.field(i, e.kind, e.field);
        if (!holder) return;
        what = `${pluralOf(this.doc.kinds, e.kind)}' "${e.field}"`;
      } else if (e.relation !== undefined) {
        holder = spec.edges?.[e.relation];
        if (!holder) return this.fail(i, "relation", `${pluralOf(this.doc.kinds, e.kind)} have no relation "${e.relation}"`, `one of ${Object.keys(spec.edges ?? {}).join(", ") || "no relation yet"}`);
        what = `${pluralOf(this.doc.kinds, e.kind)}' "${e.relation}"`;
      } else {
        holder = spec;
        what = pluralOf(this.doc.kinds, e.kind);
      }
    }
    const already = (holder!.notes ?? null) === e.notes;
    if (e.notes === null) delete holder!.notes;
    else holder!.notes = e.notes;
    this.said.push(e.notes === null ? (already ? `${capitalize(what)} already had no notes.` : `The notes on ${what} are taken away.`) : already ? `The notes on ${what} already read as given.` : `The notes on ${what} are kept for the app's maintainers; nothing a person or a model reads changes.`);
  }

  /** A grant or a sight as the document holds one, or undefined having said why not. */
  private policyPart(i: number, e: Doc, sight: boolean): Doc | undefined {
    const { op: _op, ...rest } = e;
    const parsed = (sight ? SightSpec : GrantSpec).safeParse(rest);
    if (!parsed.success) return void this.refuse(i, parsed.error.issues, sight ? "a sight" : "a grant");
    return parsed.data as Doc;
  }

  private policyEdit(i: number, e: Doc) {
    const sight = e.op === "add-sight" || e.op === "remove-sight";
    // A sight taken away by its name alone (Graview HQ feature:f-sights-say-a-control-plane).
    if (e.op === "remove-sight" && typeof e.name === "string" && e.roles === undefined && e.kinds === undefined) {
      this.lastPolicyEdit = i;
      return this.removePolicyPart(i, { name: e.name }, true);
    }
    const part = this.policyPart(i, e, sight);
    if (!part) return;
    this.lastPolicyEdit = i;
    if (e.op === "remove-grant" || e.op === "remove-sight") return this.removePolicyPart(i, part, sight);
    // What it names is the app's: its kinds, and a grant's acts (a kind's derived edit and remove among them).
    if (!sight && Array.isArray(part.kinds) && part.kinds.length === 0) return this.fail(i, "kinds", "a grant on no kind gives nothing", "leave kinds out for every kind, or name the kinds it is on");
    for (const [n, kind] of (Array.isArray(part.kinds) ? part.kinds : []).entries()) {
      if (!this.doc.kinds[kind]) return this.failAs(sight ? "sight-kind" : "edit", i, `kinds.${n}`, `"${kind}" is not a kind this app has; it has ${Object.keys(this.doc.kinds).join(", ")}`);
    }
    // A field a sight shows or hides is one of the kinds it shows (Roadmap f-field-sight).
    for (const key of sight ? (["fields", "hide"] as const) : []) {
      for (const [n, field] of ((part[key] as string[] | undefined) ?? []).entries()) {
        const kinds = part.kinds as string[];
        if (isTouchedField(field) || kinds.some((kind) => this.doc.kinds[kind]?.fields[field])) continue;
        return this.failAs("sight-field", i, `${key}.${n}`, `"${field}" is not a field of ${kinds.join(" or ")}`, `one of ${[...new Set(kinds.flatMap((kind) => Object.keys(this.doc.kinds[kind]?.fields ?? {})))].join(", ")}`);
      }
    }
    // A sight's name is its own in the policy (Graview HQ feature:f-sights-say-a-control-plane).
    if (sight && e.op === "add-sight" && typeof part.name === "string" && this.doc.policy?.sees?.some((one: Doc) => one.name === part.name)) return this.failAs("sight-name", i, "name", `a sight is already called "${part.name}"`, "give this one a name of its own, or leave it unnamed");
    // What it asks of what a record holds (Graview HQ feature:f-sight-follows-record-state).
    for (const problem of sight && e.op === "add-sight" ? sightConditionProblems(this.doc.kinds, part as SightWords, [...(this.doc.policy?.sees ?? []), part]) : []) if (problem.severity === undefined) return this.failAs(problem.code, i, problem.key, problem.message, problem.fix);
    // A grant held in a record reads a membership kind of the records it is on, as a sight's does (Graview HQ feature:f-sights-say-a-control-plane).
    for (const problem of !sight && e.op === "add-grant" ? grantHeldInProblems(this.doc.kinds, part as GrantWords) : []) return this.failAs(problem.code, i, problem.key, problem.message, problem.fix);
    for (const key of sight ? [] : (["mutations", "propose", "except"] as const)) {
      if (part[key] === undefined || part[key] === "*") continue;
      for (const [n, act] of (part[key] as string[]).entries()) {
        // What a grant keeps out is one of the acts it gives otherwise (Graview HQ feature:f-grants-can-deny).
        if (key === "except" && part.mutations !== "*" && part.propose !== "*" && ![...(part.mutations ?? []), ...(part.propose ?? [])].includes(act)) return this.failAs("grant-except", i, `${key}.${n}`, `the grant does not give "${act}", so it has nothing to keep out`, `leave "${act}" out of except, or give the grant mutations "*"`);
        // Binding an account to a person is the host's, as an invitation is accepted: no grant an edit adds gives it.
        if (key !== "except" && isBindingAct(act)) return this.failAs("grant-gives-binding", i, `${key}.${n}`, bindingUngranted(act), `leave "${act}" out of the grant`);
        const derived = derivedActOf(act);
        if (this.doc.acts?.[act] || (derived && this.doc.kinds[derived.kind] && (this.doc.kinds[derived.kind].archives !== false || givenWhenNeverArchived(derived.act)) && (this.doc.kinds[derived.kind].tidying !== "never" || givenWhenNeverTidied(derived.act))) || givesRelationAct(act, this.doc.kinds)) continue;
        const relationActs = relationActsOf(documentRelations(this.doc.kinds)).filter((name) => givesRelationAct(name, this.doc.kinds));
        return this.failAs("grant-act", i, `${key}.${n}`, `"${act}" is not an act this app has`, `one of ${[...Object.keys(this.doc.acts ?? {}), ...Object.keys(this.doc.kinds).flatMap(derivedActsOf), ...relationActs].join(", ")}`);
      }
    }
    const said: string[] = [];
    // A role the app has not declared becomes one of its roles, where it declares them. A visitor is whoever never joined, not a role a member is offered.
    if (Array.isArray(this.doc.roles) && part.roles !== "*") {
      for (const role of part.roles as string[]) {
        if (role === VISITOR_SEAT || this.doc.roles.includes(role)) continue;
        this.doc.roles.push(role);
        said.push(`${capitalize(whoWords([role]))} is a new role.`);
      }
    }
    if (!this.doc.policy) {
      // No policy lets the app's members do everything; a sight alone would take every act away, so its policy says they may still do them (and people who came by its link, as before, only read).
      const everything = { roles: "*", mutations: "*" } as const;
      this.doc.policy = { grants: sight ? [everything] : [] };
      said.push(FIRST_GRANT, ...(sight ? [grantSentence(this.doc, everything)] : []));
    }
    if (sight) {
      if (!this.doc.policy.sees?.length) said.push(FIRST_SIGHT);
      (this.doc.policy.sees ??= []).push(part);
      said.push(sightSentence(this.doc, part as SightWords));
    } else {
      this.doc.policy.grants.push(part);
      said.push(grantSentence(this.doc, part as GrantWords));
    }
    this.said.push(...said);
  }

  /**
   * A GRANT OR A SIGHT, NAMED BY WHAT IT SAYS. A chat names one the way it
   * would say it — "the grant that lets everyone take back a vote" — so a
   * removal names it by its keys: roles and acts (or kinds) in any order,
   * and any other key it gives must match too. Never by its place in the
   * list, which another change can move.
   */
  private removePolicyPart(i: number, part: Doc, sight: boolean) {
    const list: Doc[] = (sight ? this.doc.policy?.sees : this.doc.policy?.grants) ?? [];
    const sameSet = (a: unknown, b: unknown) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x) => b.includes(x)));
    const keys = sight ? ["own", "via", "owner", "where", "unless", "follows", "reachedFrom", "mine", "heldIn", "credential", "whileCredential"] : ["kinds", "self", "ownEnd", "visitors", "propose", "except", "describe", "heldIn"];
    // A role held in a record said alike, its roles in any order.
    const heldKey = (value: unknown) => JSON.stringify(Object.entries(value as Record<string, unknown>).map(([key, inner]) => [key, Array.isArray(inner) ? [...inner].map(String).sort() : inner]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)));
    // Tests said alike, in any order and with their values in any order.
    const tests = (value: unknown) => JSON.stringify(testsOf(value as never).map((test) => JSON.stringify(Object.entries(test).map(([key, inner]) => [key, Array.isArray(inner) ? [...inner].map(String).sort() : inner]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)))).sort());
    const matching = list.filter((one) =>
      // By its name alone, where only a name is said: the one sight called so.
      sight && part.name !== undefined && part.roles === undefined
        ? one.name === part.name
        : (!sight || part.name === undefined || one.name === part.name) &&
        sameSet(one.roles, part.roles) &&
        (sight ? sameSet(one.kinds, part.kinds) : sameSet(one.mutations, part.mutations)) &&
        // A grant that keeps acts out is removed only by one that says which: unsaid, `except` means a grant that keeps none, so a grant rewritten without it is never the narrowed one dropped.
        (sight || part["except"] !== undefined || one["except"] === undefined) &&
        keys.every((key) => part[key] === undefined || (typeof part[key] === "boolean" ? (one[key] ?? false) === part[key] : key === "kinds" ? sameSet(one[key] ?? "*", part[key]) : key === "propose" || key === "except" ? sameSet(one[key], part[key]) : key === "where" || key === "unless" ? one[key] !== undefined && tests(one[key]) === tests(part[key]) : key === "heldIn" ? one[key] !== undefined && heldKey(one[key]) === heldKey(part[key]) : typeof part[key] === "object" ? one[key] !== undefined && canonicalize(one[key]) === canonicalize(part[key]) : one[key] === part[key])),
    );
    // Twins that differ only in binding the owner: one that does not say owner means the one that does not bind them.
    const unbound = sight && matching.length > 1 && part.owner === undefined ? matching.filter((one) => one.owner === undefined) : matching;
    // And twins that differ only in being held in a record: one that does not say heldIn means the one held in none.
    const matches = unbound.length > 1 && part.heldIn === undefined && unbound.some((one) => one.heldIn === undefined) ? unbound.filter((one) => one.heldIn === undefined) : unbound;
    const what = sight ? "sight" : "grant";
    const say = (one: Doc) => (sight ? `${whoWords(one.roles)} ${sightWords(this.doc, one as SightWords)}` : grantBody(this.doc, one as GrantWords));
    if (matches.length === 0 && sight && part.kinds === undefined) return this.fail(i, "name", `no sight is called "${part.name}"`, `one of ${list.flatMap((one) => (one.name ? [`"${one.name}"`] : [])).join(", ") || "no named sight yet"}`);
    if (matches.length === 0) {
      const there = list.map(say);
      return this.fail(i, "", `no ${what} ${sight ? "shows" : "says"} ${say(part)}${there.length ? `; the ${what}s ${sight ? "show" : "say"} ${there.length > 1 ? `${there.slice(0, -1).join("; ")}; and ${there.at(-1)}` : there[0]}` : `; the app has no ${what}s`}`);
    }
    if (matches.length > 1) return this.fail(i, "", `${matches.length} ${what}s ${sight ? "show" : "say"} ${say(part)}`, `say ${sight ? "own, via, owner, where, unless, follows, reachedFrom, mine, heldIn, credential or whileCredential" : "ownEnd, self, visitors, kinds, describe or heldIn"} as the one to remove says them`);
    const gone = matches[0]!;
    list.splice(list.indexOf(gone), 1);
    this.said.push(sight ? sightGone(this.doc, gone as SightWords) : grantGone(this.doc, gone as GrantWords));
    if (sight && list.length === 0) {
      delete this.doc.policy.sees;
      this.said.push(NO_SIGHT_LEFT);
    } else if (!sight && list.length === 0) this.said.push(NO_GRANT_LEFT);
  }

  // ── kinds ──

  private addKind(i: number, e: Doc) {
    const { op: _op, kind, act, ...rest } = e;
    if (this.doc.kinds[kind]) return this.fail(i, "kind", `there is already a kind "${kind}"`);
    const parsed = KindSpec.safeParse(rest);
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues, "a kind");
      return;
    }
    const spec = { ...parsed.data } as Doc;
    delete spec.renamedFrom;
    this.doc.kinds[kind] = spec;
    this.kindOrigin.set(kind, undefined);
    this.said.push(`A new kind, ${kind}, with ${Object.keys(spec.fields).join(", ")}.`);
    // A kind nobody can make is a kind nobody can use: give it its "add" act unless asked not to.
    const makes = Object.values(this.doc.acts ?? {}).some((a: Doc) => a.creates === kind || (a.effects ?? []).some((x: Doc) => x.create === kind));
    if (act !== false && !makes) {
      let name = `add-${kind}`;
      for (let n = 2; this.doc.acts?.[name]; n++) name = `add-${kind}-${n}`;
      const noun = spec.noun ?? words(kind);
      (this.doc.acts ??= {})[name] = { title: `Add ${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`, description: `Add a new ${noun}.`, creates: kind };
      this.said.push(`A new act, "${name}", to add one.`);
    }
  }

  private renameKind(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    if (this.doc.kinds[e.to]) return this.fail(i, "to", `there is already a kind "${e.to}"`);
    const from: string = e.kind;
    const to: string = e.to;
    this.moves.push({ t: "kind", from, to });
    const touched = this.rewriteAll({ t: "kind", from, to });
    // The acts the framework derives for every kind are named for it, so they move with it.
    for (const act of DERIVED_ACTS) {
      this.toolsMoved.add(`${act}-${from} is now ${act}-${to}`);
      this.moves.push({ t: "act", from: `${act}-${from}`, to: `${act}-${to}` });
    }
    // And so are each of its relations' connect and disconnect.
    for (const relation of documentRelations({ [from]: spec })[0]![1])
      for (const act of RELATION_ACTS) {
        this.toolsMoved.add(`${relationActName(act, from, relation)} is now ${relationActName(act, to, relation)}`);
        this.moves.push({ t: "act", from: relationActName(act, from, relation), to: relationActName(act, to, relation) });
      }
    // The kind itself, in order, continuing its records.
    const kinds: Doc = {};
    for (const [k, v] of Object.entries(this.doc.kinds)) kinds[k === from ? to : k] = v;
    this.doc.kinds = kinds;
    const origin = this.kindOrigin.get(from);
    this.kindOrigin.delete(from);
    this.kindOrigin.set(to, origin);
    if (origin) spec.renamedFrom = origin;
    else delete spec.renamedFrom;
    for (const map of [this.fieldOrigin, this.edgeOrigin])
      for (const [key, v] of [...map]) if (key.startsWith(`${from}.`)) {
        map.delete(key);
        map.set(`${to}.${key.slice(from.length + 1)}`, v);
      }
    for (const f of this.fills) if (f.kind === from) (f as { kind: string }).kind = to;
    if (e.noun) spec.noun = e.noun;
    else if (spec.noun === words(from) || spec.noun === from) spec.noun = words(to);
    const pluralWas: string = spec.plural ?? `${words(from)}s`;
    if (e.plural) spec.plural = e.plural;
    else if (spec.plural && (spec.plural === `${words(from)}s` || spec.plural === `${from}s`)) spec.plural = `${words(to)}s`;
    // Its hue follows it.
    if (isObject(this.doc.brand?.accents) && from in this.doc.brand.accents && !(to in this.doc.brand.accents)) {
      this.doc.brand.accents[to] = this.doc.brand.accents[from];
      delete this.doc.brand.accents[from];
      touched.push("its hue");
    }
    // Its list follows it.
    const list = this.listItem(from);
    if (list && !this.listItem(to)) {
      list["of"] = to;
      touched.push(`its list`);
    }
    // Where the app opens, when it named the kind by its plural, follows the plural (FR-80).
    const pluralNow: string = spec.plural ?? `${words(to)}s`;
    if (typeof this.doc.pages?.first === "string" && placeSlug(this.doc.pages.first) === placeSlug(pluralWas) && placeSlug(pluralWas) !== placeSlug(pluralNow)) {
      this.doc.pages.first = pluralNow;
      touched.push("where the app opens");
    }
    // Acts named for the kind follow it: add-vendor → add-supplier.
    for (const name of Object.keys(this.doc.acts ?? {})) {
      const act = this.doc.acts[name];
      if (!(asArray(act.on).includes(to) || act.creates === to || (act.effects ?? []).some((x: Doc) => x.create === to))) continue;
      const next = swapToken(name, from, to);
      if (next !== name && !isBindingAct(next) && !isStoreActName(next, this.talkMayCome()) && !this.doc.acts[next] && NAME.test(next)) {
        this.renameAct(name, next);
        touched.push(`act ${name} → ${next}`);
      }
    }
    this.said.push(`The ${from} kind is renamed to ${to}; its records are kept${touched.length ? `, and ${listOf(touched)} follow${touched.length === 1 ? "s" : ""}` : ""}.`);
  }

  private removeKind(i: number, kind: string) {
    if (!this.kind(i, kind)) return;
    if (Object.keys(this.doc.kinds).length === 1) return this.fail(i, "kind", "an app keeps at least one kind");
    // The last sight gone would show everyone everything, every other kind included: the policy's to change first, as a relation a sight reads is.
    const sees: Doc[] = this.doc.policy?.sees ?? [];
    if (sees.length > 0 && sees.every((sight) => sight.kinds.every((k: string) => k === kind) || sight.reachedFrom?.kind === kind || sight.whileCredential?.kind === kind)) {
      return this.fail(i, "kind", `every sight shows only ${pluralWords(this.doc, kind)}, so with them gone everyone would see everything`, `remove those sights first, in the same change ({"op": "remove-sight", …}), which says so`);
    }
    // A field of another kind held unique within a relation that only leads here is the author's to hold elsewhere first, as remove-relation asks.
    for (const [k, spec] of Object.entries(this.doc.kinds) as [string, Doc][]) {
      if (k === kind) continue;
      for (const [name, field] of Object.entries(spec.fields ?? {}) as [string, Doc][]) {
        const relation = typeof field.unique === "object" ? field.unique?.within : undefined;
        const to = relation === undefined ? undefined : spec.edges?.[relation]?.to;
        if (Array.isArray(to) && to.length > 0 && to.every((t: string) => t === kind)) return this.fail(i, "kind", `${pluralOf(this.doc.kinds, k)} hold their ${name} unique within "${relation}", which only leads to ${pluralWords(this.doc, kind)}`, `say where it is held first: {"op": "set-unique", "kind": "${k}", "field": "${name}", "unique": true}`);
      }
    }
    const gone: string[] = [];
    /*
     * The relations it declares go with it — and so does what walks them
     * from elsewhere: a rule over a category that counts `in('fills')` cannot
     * be judged once no kind has fills. Dropped while the kind still stands,
     * so the walk knows where each name leads.
     */
    for (const edge of Object.keys(this.doc.kinds[kind].edges ?? {})) {
      const went: string[] = [];
      this.dropRelation(kind, edge, went);
      for (const what of went) if (!gone.includes(what)) gone.push(what);
    }
    const removedPlural: string = this.doc.kinds[kind].plural ?? `${words(kind)}s`;
    const people = this.doc.kinds[kind].people === true;
    // Its own relations' connect and disconnect go with it.
    const ownRelationActs = relationActsOf(documentRelations({ [kind]: this.doc.kinds[kind] }));
    delete this.doc.kinds[kind];
    this.kindOrigin.delete(kind);
    // Relations that only led to it go with it.
    for (const [k, spec] of Object.entries(this.doc.kinds) as [string, Doc][]) {
      for (const [edge, e] of Object.entries(spec.edges ?? {}) as [string, Doc][]) {
        if (e.to === "*" || !e.to.includes(kind)) continue;
        const left = e.to.filter((t: string) => t !== kind);
        if (left.length > 0) e.to = left;
        else {
          this.dropRelation(k, edge, gone);
          gone.push(`the "${edge}" relation from ${k}`);
        }
      }
    }
    // With the people kind gone, an act on the acting person's own record (`$me`) has no record to reach: it goes too.
    for (const [name, act] of Object.entries(this.doc.acts ?? {}) as [string, Doc][]) {
      const on = asArray(act.on);
      if (act.creates === kind || (act.effects ?? []).some((x: Doc) => x.create === kind) || (on.includes(kind) && on.length === 1) || (people && JSON.stringify(act).includes('"$me"'))) {
        gone.push(titled("act", name, act));
        this.removeActQuietly(name);
      } else if (on.includes(kind)) act.on = on.filter((k) => k !== kind);
    }
    // Its hue goes with it: an accent for a kind nobody declares is refused by the checker.
    if (isObject(this.doc.brand?.accents) && kind in this.doc.brand.accents) {
      delete this.doc.brand.accents[kind];
      if (Object.keys(this.doc.brand.accents).length === 0) delete this.doc.brand.accents;
      if (Object.keys(this.doc.brand).length === 0) delete this.doc.brand;
      gone.push("its hue");
    }
    for (const [name, rule] of Object.entries(this.doc.rules ?? {}) as [string, Doc][]) {
      if (rule.over === kind || rule.covers?.every === kind || exprMentions(this.doc, rule.when, rule.over === "graph" ? NONE : new Set([rule.over]), { t: "kind", from: kind, to: "\u0000" }) || exprMentions(this.doc, rule.require, rule.over === "graph" ? NONE : new Set([rule.over]), { t: "kind", from: kind, to: "\u0000" })) {
        delete this.doc.rules[name];
        gone.push(titled("rule", name, rule));
      }
    }
    if (this.doc.views?.[kind] && !Array.isArray(this.doc.views[kind])) {
      delete this.doc.views[kind];
      if (Object.keys(this.doc.views).length === 0) delete this.doc.views;
    }
    /*
     * A grant no longer names the kind, nor its derived edit and remove; one
     * left naming no kind or no act gives nothing, and goes, as a grant does
     * whose last act is removed — kept, it read as a grant on every kind.
     */
    if (this.doc.policy) {
      const derived = [...derivedActsOf(kind), ...ownRelationActs];
      this.doc.policy.grants = this.doc.policy.grants.flatMap((g: Doc) => {
        const kinds = Array.isArray(g.kinds) ? g.kinds.filter((k: string) => k !== kind) : g.kinds;
        const mutations = Array.isArray(g.mutations) ? g.mutations.filter((m: string) => !derived.includes(m) || this.doc.acts?.[m]) : g.mutations;
        if ((Array.isArray(g.kinds) && g.kinds.length > 0 && kinds.length === 0) || (Array.isArray(mutations) && mutations.length === 0)) return [];
        return [withoutExcepted({ ...g, ...(kinds !== undefined ? { kinds } : {}), mutations }, derived.filter((m) => !this.doc.acts?.[m]), this.exceptsDropped)];
      });
    }
    if (this.doc.policy?.sees) {
      // A sight of other kinds through a relation that went with the kind would show nothing: it goes too.
      const declared = new Set(Object.values(this.doc.kinds).flatMap((spec: Doc) => Object.keys(spec.edges ?? {})));
      // So would one reached from the kind (Graview HQ feature:f-sights-say-a-control-plane).
      const through = this.doc.policy.sees.filter((s: Doc) => (typeof s.via === "string" && !declared.has(s.via) && s.kinds.some((k: string) => k !== kind)) || s.reachedFrom?.kind === kind);
      if (through.length > 0) gone.push(`${through.length === 1 ? "the sight" : "the sights"} through ${listOf([...new Set<string>(through.map((s: Doc) => `"${String(s.via ?? s.reachedFrom?.relation)}"`))])}`);
      // And one held while a seat's credential of the kind is seen, which no seat could come in on any more (Graview HQ feature:f-principal-names-its-grant).
      const held = this.doc.policy.sees.filter((s: Doc) => !through.includes(s) && s.whileCredential?.kind === kind);
      if (held.length > 0) gone.push(`${held.length === 1 ? "the sight" : "the sights"} held while a seat's ${nounOf(this.doc, kind)} is seen`);
      through.push(...held);
      this.doc.policy.sees = this.doc.policy.sees.filter((s: Doc) => !through.includes(s)).map((s: Doc) => ({ ...s, kinds: s.kinds.filter((k: string) => k !== kind) })).filter((s: Doc) => s.kinds.length > 0);
      if (this.doc.policy.sees.length === 0) delete this.doc.policy.sees;
    }
    /*
     * What sweeps the kind (`all('offer')`) goes as what names a removed
     * field does: computed fields that work it out, blocks on the front page,
     * in other kinds' views and in blocks lenses. A lens that stood on the
     * kind, or drew by it, goes, and `pages.first` with it when it named it.
     */
    const swept: Rename = { t: "kind", from: kind, to: "\u0000" };
    gone.push(...this.followDerives(swept, true));
    for (const [other, spec] of Object.entries(this.doc.kinds) as [string, Doc][]) {
      for (const [name, c] of Object.entries(spec.computed ?? {}) as [string, Doc][]) {
        if (exprMentions(this.doc, typeof c === "string" ? c : c.expr, new Set([other]), swept)) gone.push(...this.dropComputed(other, name));
      }
    }
    gone.push(...this.pruneViews(swept), ...this.pruneLenses(swept), ...this.pruneJobs(swept));
    // Its list goes with it, its filters, order and roles too (Graview HQ feature:f-kind-list-roles: roles left behind were judged and could not be cleared), and the arrangement's words for it.
    const list = this.listItem(kind);
    if (list) {
      this.items().splice(this.items().indexOf(list), 1);
      this.itemsTidied();
      if (this.doc.pages) for (const part of ["order", "hide", "primary"] as const) if (Array.isArray(this.doc.pages[part])) this.doc.pages[part] = this.doc.pages[part].filter((word: string) => word !== list["id"]);
    }
    // The arrangement names kinds (FR-80): a kind that is gone is no longer ordered or hidden, nor where the app opens.
    if (this.doc.pages) {
      for (const part of ["order", "hide", "primary"] as const) {
        const named = this.doc.pages[part];
        if (Array.isArray(named)) this.doc.pages[part] = named.filter((k: string) => k !== kind);
      }
      const first = this.doc.pages.first;
      if (typeof first === "string" && (first === kind || placeSlug(first) === placeSlug(removedPlural))) {
        delete this.doc.pages.first;
        gone.push("where the app opens (it opens at its home again)");
      }
      if (Object.keys(this.doc.pages).length === 0) delete this.doc.pages;
    }
    for (const f of [...this.fills]) if (f.kind === kind) this.fills.splice(this.fills.indexOf(f), 1);
    this.said.push(`The ${kind} kind is removed, and every ${kind} with it${gone.length ? `; so ${gone.length === 1 ? "is" : "are"} ${listOf(gone)}` : ""}.`);
  }

  // ── fields ──

  private addField(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    const { op: _op, kind, field, fill, spec: given, ...inline } = e;
    if (spec.fields[field] || spec.edges?.[field]) return this.fail(i, "field", `${kind} already has a ${spec.fields[field] ? "field" : "relation"} called "${field}"`);
    if (KEYWORDS.has(field)) return this.fail(i, "field", `"${field}" is a word the rule language keeps; pick another name`);
    const parsed = FieldSpec.safeParse({ ...(given ?? {}), ...inline });
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues, "a field");
      return;
    }
    const f = { ...parsed.data } as Doc;
    delete f.renamedFrom;
    if (f.type === "enum" && f.default !== undefined && defaultOutsideOptions(f, f.default) !== undefined) return this.fail(i, "default", `"${String(defaultOutsideOptions(f, f.default))}" is not one of the options`);
    if (f.format && !formatFits(f.format, f.type)) return this.fail(i, "format", refusedFormat(f.format, f.type));
    spec.fields[field] = f;
    this.fieldOrigin.set(`${kind}.${field}`, undefined);
    let filled = "";
    if (fill !== undefined && fill !== null) {
      if (isObject(fill) && typeof fill["from"] === "string") {
        const src = spec.fields[fill["from"]];
        if (!src || fill["from"] === field) return this.fail(i, "fill.from", `${kind} has no other field "${fill["from"]}" to copy from`);
        this.fills.push({ kind, field, from: fill["from"] });
        filled = `, copied from ${fill["from"]} on the records already there`;
      } else {
        const t: FieldType = typeof fill === "number" ? "number" : typeof fill === "boolean" ? "boolean" : Array.isArray(fill) ? "list" : "string";
        if (coerce(fill, t, f, this.doc.brand?.timeZone) === undefined) return this.fail(i, "fill", `${JSON.stringify(fill)} is not a ${f.type}${f.type === "enum" ? ` option (${f.options.join(", ")})` : ""}`);
        this.fills.push({ kind, field, value: coerce(fill, t, f, this.doc.brand?.timeZone) });
        filled = `, set to ${JSON.stringify(fill)} on the records already there`;
      }
    }
    // What it is said as, in words: "(number, money in USD — 10000 reads $10,000)".
    const said = formatWords(f, this.doc.brand);
    this.said.push(`${kind} gains a field, ${field} (${f.type}${said ? `, ${said}` : ""}${f.required ? ", required" : ""})${filled}.`);
  }

  private renameField(i: number, kind: string, field: string, to: string) {
    const f = this.field(i, kind, field);
    if (!f) return;
    if (to === field) return;
    if (!this.freeName(i, kind, to, "field")) return;
    const r: Rename = { t: "field", kind, from: field, to };
    this.moves.push({ t: "field", kind, from: field, to });
    const touched = this.rewriteAll(r);
    // An act's arguments are named for the fields it writes: the derived edit, and any act that writes this one.
    this.toolsMoved.add(`edit-${kind} asks for ${to} where it asked for ${field}`);
    const spec = this.doc.kinds[kind];
    const fields: Doc = {};
    for (const [k, v] of Object.entries(spec.fields)) fields[k === field ? to : k] = v;
    spec.fields = fields;
    // A sight that shows a record by this field reads it under its new name.
    for (const sight of this.doc.policy?.sees ?? [])
      for (const key of ["where", "unless"] as const) {
        if (!sight.kinds.includes(kind) || sight[key] === undefined) continue;
        const renamed = (test: Doc) => (test.field === field ? { ...test, field: to } : test);
        sight[key] = Array.isArray(sight[key]) ? sight[key].map(renamed) : renamed(sight[key]);
      }
    // A field cited by this one is cited by it under its new name (Roadmap f-field-cites-marker).
    for (const [name, other] of Object.entries(fields) as [string, Doc][]) {
      if (other.cites !== field) continue;
      other.cites = to;
      touched.push(`${kind}'s ${name} citation`);
    }
    const origin = this.fieldOrigin.get(`${kind}.${field}`);
    this.fieldOrigin.delete(`${kind}.${field}`);
    this.fieldOrigin.set(`${kind}.${to}`, origin);
    // A field new in this change has no records to move; one that was there continues under its new name.
    if (origin && this.kindOrigin.get(kind)) f.renamedFrom = origin;
    else delete f.renamedFrom;
    if (spec.lifecycle?.field === field) spec.lifecycle.field = to;
    if (spec.glance?.includes(field)) {
      spec.glance = spec.glance.map((name: string) => (name === field ? to : name));
      touched.push(`${kind}'s glance`);
    }
    // A role it filled, it fills under its new name.
    for (const [role, named] of Object.entries((spec.fieldRoles ?? {}) as Record<string, string>)) {
      if (named !== field) continue;
      spec.fieldRoles[role] = to;
      touched.push(`${kind}'s ${role}`);
    }
    if (pageNames(spec.page, field)) {
      spec.page = renamedOnPage(spec.page, field, to);
      touched.push(`${kind}'s page`);
    }
    touched.push(...this.listsFollow(kind, field, to));
    for (const x of this.fills) {
      if (x.kind === kind && x.field === field) (x as { field: string }).field = to;
      if (x.kind === kind && x.from === field) (x as { from: string }).from = to;
    }
    const prose = proseSwap(field, to);
    // A label is what the field is called on screen because its name does not say it: a rename leaves it as written ("List price, per unit" is not "Price price, per unit").
    if (f.description) f.description = prose(f.description);
    this.said.push(`${kind}'s ${field} is renamed to ${to}; its values are kept${touched.length ? `, and ${listOf(touched)} now say${touched.length === 1 ? "s" : ""} ${to}` : ""}.`);
  }

  private retypeField(i: number, e: Doc) {
    const f = this.field(i, e.kind, e.field);
    if (!f) return;
    if (e.type === "enum" && !e.options && !f.options) return this.fail(i, "options", `to make ${e.field} a choice, list its "options"`);
    // A format goes where it says something (FR-180): money, a percent and a duration on a number, Markdown on a text field.
    if (e.format && !formatFits(e.format, e.type)) return this.fail(i, "format", refusedFormat(e.format, e.type));
    const was = f.type;
    const wasSeveral = f.multiple === true;
    f.type = e.type;
    if (e.type === "enum") f.options = e.options ?? f.options;
    else delete f.options;
    // A choice that takes several of its options (FR-233), or one again: only an enum says it, and a retype says it anew.
    if (e.type === "enum" && e.multiple) f.multiple = true;
    else delete f.multiple;
    const several = f.multiple === true;
    // An option's label goes with the option.
    if (f.optionLabels) {
      f.optionLabels = Object.fromEntries(Object.entries(f.optionLabels).filter(([o]) => (f.options ?? []).includes(o)));
      if (Object.keys(f.optionLabels).length === 0) delete f.optionLabels;
    }
    if (e.type === "list") f.of = e.of ?? f.of ?? "string";
    else delete f.of;
    if (e.format) f.format = e.format;
    else if (e.type === "text" || !formatFits(f.format ?? "", e.type)) delete f.format;
    // A range is a number's (FR-114): a field that is no longer one lets it go.
    if (e.type !== "number" && e.type !== "integer" && e.type !== "duration") for (const key of ["min", "max", "step"]) delete f[key];
    // Only a date repeats: a field that is no longer one lets its repeat go.
    if (e.type !== "date" && e.type !== "datetime") delete f.repeats;
    // Only a field that holds one text, number or date is held unique: one that no longer does lets it go, and says so.
    if (f.unique !== undefined && (!(UNIQUE_TYPES as readonly string[]).includes(e.type) || f.multiple)) {
      delete f.unique;
      this.said.push(`${e.kind}'s ${e.field} is no longer held unique, since a ${f.multiple ? "choice of several" : e.type} cannot be.`);
    }
    if (f.default !== undefined && coerce(f.default, was, f, this.doc.brand?.timeZone) === undefined) delete f.default;
    else if (f.default !== undefined) f.default = coerce(f.default, was, f, this.doc.brand?.timeZone);
    const said = f.format && f.format !== "markdown" ? formatWords(f, this.doc.brand) : undefined;
    // A list grouped by a choice that is no longer one opens ungrouped, and says so.
    const held = this.listsHold(e.kind);
    if (held.length > 0) this.said.push(`${capitalize(listOf(held))} ${held.length === 1 ? "goes" : "go"} back to the list's own, since ${e.field} is no longer ${was === "enum" ? (several ? "a choice of one" : "a choice") : `a ${was}`}.`);
    if (was === e.type && e.type === "text") this.said.push(`${e.kind}'s ${e.field} ${e.format === "markdown" ? "is now written in Markdown, drawn as prose on the record's page" : "is drawn as written, not as Markdown"}; its values are kept.`);
    else if (was === e.type && e.type === "enum" && wasSeveral !== several) this.said.push(several ? `${e.kind}'s ${e.field} now takes several of its options at once; the one each record held is kept as a list of one.` : `${e.kind}'s ${e.field} takes one of its options again; the first each record held is kept.`);
    else this.said.push(`${e.kind}'s ${e.field} changes from ${was} to ${e.type}${said ? `, said as ${said}` : ""}; values that convert are kept.`);
  }

  /**
   * HOW A FIELD IS SAID, and nothing else about it: a number's `format`
   * (money, a percent, a duration) and `unit` (a currency like "EUR" for
   * money, a measure like "kg"), or a text field's `format`, `markdown`
   * (FR-180) — each set by a value, cleared by `null`, kept when left out.
   * The values stay as they are; every face says them anew.
   */
  private setFormat(i: number, e: Doc) {
    const worked = this.doc.kinds[e.kind]?.computed?.[e.field];
    if (worked !== undefined && !this.doc.kinds[e.kind].fields[e.field]) return this.setComputedFormat(i, e, worked);
    const f = this.field(i, e.kind, e.field);
    if (!f) return;
    if (e.format === undefined && e.unit === undefined && e.places === undefined) return this.fail(i, "format", 'say a "format" ("money", "percent" or "duration" for a number, "markdown" for a text field, or null for neither), a "unit" ("EUR", "kg", or null), "places" (0 for money in whole units, or null), or some of them');
    if (f.type === "text") {
      if (e.unit !== undefined && e.unit !== null) return this.fail(i, "unit", refusedFormat("a unit", f.type));
      if (e.format && e.format !== "markdown") return this.fail(i, "format", refusedFormat(e.format, f.type));
      if (e.format === "markdown") f.format = "markdown";
      else if (e.format === null) delete f.format;
      this.said.push(`${e.kind}'s ${e.field} ${f.format === "markdown" ? "is now written in Markdown, drawn as prose on the record's page" : "is drawn as written, not as Markdown"}; its values are kept.`);
      return;
    }
    if (!formatFits(typeof e.format === "string" ? e.format : "money", f.type)) return this.fail(i, "field", refusedFormat(typeof e.format === "string" ? e.format : "a unit", f.type));
    const before = formatWords(f, this.doc.brand);
    for (const key of ["format", "unit", "places"]) {
      if (e[key] === null) delete f[key];
      else if (e[key] !== undefined) f[key] = e[key];
    }
    if (f.places !== undefined && !isMoney(f)) return this.fail(i, "places", `"places" is said of money, and ${e.kind}'s ${e.field} is ${formatWords(f, this.doc.brand) ?? "a plain number"}`, 'say "format": "money" with it, or leave "places" out');
    const now = formatWords(f, this.doc.brand);
    this.said.push(`${e.kind}'s ${e.field} is said as ${now ?? "a plain number"}${before ? `, where it was ${before.replace(/ — .*/, "")}` : ""}; its values are kept.`);
  }

  /**
   * HOW A COMPUTED FIELD'S NUMBER IS SAID (FR-217), as a number field's is:
   * money, a percent or a duration, and a unit — each set by a value,
   * cleared by `null`, kept when left out. A computed field works out a
   * number, so Markdown is no format of one. Kept short where nothing but
   * its expression is left.
   */
  private setComputedFormat(i: number, e: Doc, worked: string | Doc) {
    if (e.format === undefined && e.unit === undefined && e.places === undefined) return this.fail(i, "format", 'say a "format" ("money", "percent" or "duration", or null for none), a "unit" ("EUR", "kg", or null), "places" (0 for money in whole units, or null), or some of them');
    if (e.format === "markdown") return this.fail(i, "format", `${e.field} is worked out, not written, so it cannot be Markdown; a computed field is said as "money", "percent" or "duration"`);
    const spec = this.doc.kinds[e.kind];
    const next: Doc = typeof worked === "string" ? { expr: worked } : { ...worked };
    const before = formatWords(next, this.doc.brand);
    for (const key of ["format", "unit", "places"]) {
      if (e[key] === null) delete next[key];
      else if (e[key] !== undefined) next[key] = e[key];
    }
    if (next.places !== undefined && !isMoney(next)) return this.fail(i, "places", `"places" is said of money, and ${e.kind}'s ${e.field} is ${formatWords(next, this.doc.brand) ?? "a plain number"}`, 'say "format": "money" with it, or leave "places" out');
    spec.computed[e.field] = Object.keys(next).length === 1 ? next.expr : next;
    const now = formatWords(next, this.doc.brand);
    this.said.push(`${e.kind}'s ${e.field} is worked out as before and said as ${now ?? "a plain number"}${before ? `, where it was ${before.replace(/ — .*/, "")}` : ""}.`);
  }

  /** A number's range (FR-114): a key given sets it, `null` clears it, one left out stays. */
  private setRange(i: number, e: Doc) {
    const f = this.field(i, e.kind, e.field);
    if (!f) return;
    if (f.type !== "number" && f.type !== "integer" && f.type !== "duration") return this.fail(i, "field", `${e.field} is ${f.type === "integer" ? "an" : "a"} ${f.type}, not a number; a range belongs on a number, integer or duration field`);
    const next: Doc = { ...f };
    for (const key of ["min", "max", "step"]) {
      if (e[key] === null) delete next[key];
      else if (e[key] !== undefined) next[key] = e[key];
    }
    if (next.min !== undefined && next.max !== undefined && next.min > next.max) return this.fail(i, "max", `the most (${next.max}) is below the least (${next.min})`);
    const outside = next.default !== undefined ? outsideRange(next.default, next, e.field) : undefined;
    if (outside) return this.fail(i, "default", `${e.field}'s default, ${outside.replace(/ is /, ", is ")}; change the default first`);
    for (const key of ["min", "max", "step"]) {
      if (next[key] === undefined) delete f[key];
      else f[key] = next[key];
    }
    this.said.push(`${e.kind}'s ${e.field} takes ${rangeWords(f)}.`);
  }

  private setOptions(i: number, e: Doc) {
    const f = this.field(i, e.kind, e.field);
    if (!f) return;
    if (f.type !== "enum") return this.fail(i, "field", `${e.field} is a ${f.type}, not a choice; use retype-field to make it one`);
    const add: string[] = (e.add ?? []).filter((o: string) => !f.options.includes(o));
    const remove: string[] = e.remove ?? [];
    const unknown = remove.filter((o) => !f.options.includes(o));
    if (unknown.length) return this.fail(i, "remove", `${e.field} does not offer ${unknown.map((o) => `"${o}"`).join(", ")}; it offers ${f.options.join(", ")}`);
    const options = [...f.options.filter((o: string) => !remove.includes(o)), ...add];
    if (options.length === 0) return this.fail(i, "remove", "a choice keeps at least one option");
    // What an option is called on screen (Roadmap f-option-labels): a label given sets it, `null` goes back to the option's id spoken.
    const labels = Object.entries((e.labels ?? {}) as Record<string, string | null>);
    const unlabeled = labels.filter(([o]) => !options.includes(o)).map(([o]) => o);
    if (unlabeled.length) return this.fail(i, "labels", `${e.field} does not offer ${unlabeled.map((o) => `"${o}"`).join(", ")}; label one of ${options.join(", ")}`);
    if (!add.length && !remove.length && !labels.length) return this.fail(i, "add", 'say what to "add", what to "remove", or the "labels" of options');
    f.options = options;
    const kept: Record<string, string> = Object.fromEntries(Object.entries((f.optionLabels ?? {}) as Record<string, string>).filter(([o]) => options.includes(o)));
    for (const [o, label] of labels) {
      if (label === null) delete kept[o];
      else kept[o] = label;
    }
    if (Object.keys(kept).length > 0) f.optionLabels = kept;
    else delete f.optionLabels;
    const spoken = (o: string) => (kept[o] !== undefined && kept[o] !== o ? `"${o}" (${kept[o]})` : `"${o}"`);
    const out: string[] = [];
    if (add.length) out.push(`now also offers ${add.map(spoken).join(", ")}`);
    if (remove.length) out.push(`no longer offers ${remove.map((o) => `"${o}"`).join(", ")}`);
    const relabeled = labels.filter(([o]) => !add.includes(o));
    if (relabeled.length) out.push(relabeled.map(([o, label]) => (label === null ? `says "${o}" as ${humanizeField(o)}` : `says "${o}" as ${label}`)).join(", "));
    if (f.default !== undefined && remove.includes(f.default)) {
      delete f.default;
      out.push("has no default now");
    }
    const held = this.listsHold(e.kind, remove);
    if (held.length > 0) out.push(`${listOf(held)} ${held.length === 1 ? "lets" : "let"} go of ${remove.length === 1 ? "it" : "them"}`);
    // An act that sets a dropped option cannot stand.
    for (const [name, act] of Object.entries(this.doc.acts ?? {}) as [string, Doc][]) {
      for (const t of setTargets(act, this.doc)) if (hasKind(t.kinds, e.kind) && typeof t.set[e.field] === "string" && remove.includes(t.set[e.field] as string)) {
        this.removeActQuietly(name);
        out.push(`the act ${name} (it set that option) is removed`);
        break;
      }
    }
    this.said.push(`${e.kind}'s ${e.field} ${listOf(out)}.`);
  }

  private removeField(i: number, kind: string, field: string) {
    const spec = this.kind(i, kind);
    if (!spec) return;
    if (!spec.fields[field]) return void this.field(i, kind, field);
    if (Object.keys(spec.fields).length === 1) return this.fail(i, "field", `${kind} keeps at least one field; remove the kind instead`);
    // A sight that shows a record by this field is the policy's to change first: dropped, it could show what it kept back.
    if (this.doc.policy?.sees?.some((sight: Doc) => sight.kinds.includes(kind) && [...testsOf(sight.where), ...testsOf(sight.unless)].some((test) => test.field === field))) return this.fail(i, "field", `a sight reads "${field}" to say who sees which ${pluralOf(this.doc.kinds, kind)}`, "change the policy's sight first");
    const r: Rename = { t: "field", kind, from: field, to: "\u0000" };
    if (this.lensesDrawnBy(i, r)) return;
    const gone = this.dropMentions(r);
    delete spec.fields[field];
    this.fieldOrigin.delete(`${kind}.${field}`);
    if (spec.lifecycle?.field === field) {
      delete spec.lifecycle;
      gone.push(`${kind}'s lifecycle`);
    }
    // A glance says the fields that are left; one that said only this one is unsaid again.
    if (spec.glance?.includes(field)) {
      spec.glance = spec.glance.filter((name: string) => name !== field);
      if (spec.glance.length === 0) {
        delete spec.glance;
        gone.push(`${kind}'s glance`);
      }
    }
    // A role it filled is unsaid: nothing else is that kind's time or author.
    for (const [role, named] of Object.entries((spec.fieldRoles ?? {}) as Record<string, string>)) {
      if (named !== field) continue;
      delete spec.fieldRoles[role];
      gone.push(`${kind}'s ${role}`);
    }
    if (spec.fieldRoles && Object.keys(spec.fieldRoles).length === 0) delete spec.fieldRoles;
    // Its page shows the fields that are left; one that showed only this one goes back to the declared order.
    if (pageNames(spec.page, field)) {
      const page = withoutOnPage(spec.page, field);
      if (page) spec.page = page;
      else {
        delete spec.page;
        gone.push(`${kind}'s page order`);
      }
    }
    for (const x of [...this.fills]) if (x.kind === kind && (x.field === field || x.from === field)) this.fills.splice(this.fills.indexOf(x), 1);
    gone.push(...dropCitesOf(spec, kind, field));
    this.said.push(`${kind} loses its ${field} field, and every value in it${gone.length ? `; ${listOf(gone)} ${gone.length === 1 ? "goes" : "go"} with it` : ""}.`);
  }

  // ── relations ──

  private addRelation(i: number, e: Doc) {
    const spec = this.kind(i, e.kind);
    if (!spec) return;
    const { op: _op, kind, relation, ...rest } = e;
    if (spec.fields[relation] || spec.edges?.[relation]) return this.fail(i, "relation", `${kind} already has a ${spec.fields[relation] ? "field" : "relation"} called "${relation}"`);
    if (KEYWORDS.has(relation)) return this.fail(i, "relation", `"${relation}" is a word the rule language keeps; pick another name`);
    const parsed = EdgeSpec.safeParse({ ...rest, to: typeof rest.to === "string" && rest.to !== "*" ? [rest.to] : rest.to });
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues, "a relation");
      return;
    }
    const edge = { ...parsed.data } as Doc;
    delete edge.renamedFrom;
    // One to another app's kind (`@nick/house/house`) is judged as `graview check` judges it in a whole document, and refused in its words.
    if (reachesAnotherApp(parsed.data)) {
      const [finding] = linkedRelationFindings(`edits.${i}`, relation, kind, parsed.data);
      if (finding) return void this.findings.push(finding);
    } else if (edge.to !== "*") for (const t of edge.to) if (!this.doc.kinds[t]) return this.fail(i, "to", `"${t}" is not a kind this app has`);
    const far = linkedRelationOfSpec(parsed.data);
    (spec.edges ??= {})[relation] = edge;
    this.edgeOrigin.set(`${kind}.${relation}`, undefined);
    this.said.push(`${kind} gains a relation, "${relation}", to ${edge.to === "*" ? "any record" : far ? farKindsWords(far) : edge.to.join(" or ")}.`);
  }

  private renameRelation(i: number, kind: string, relation: string, to: string) {
    const spec = this.kind(i, kind);
    if (!spec) return;
    if (!spec.edges?.[relation]) return this.fail(i, "relation", `${kind} has no relation "${relation}"${spec.edges ? `; it has ${Object.keys(spec.edges).join(", ")}` : ""}`);
    // A relation is one name across the app (links are stored by it), so every kind that declares it follows.
    const holders = [...(sources(this.doc, relation) as Set<string>)];
    for (const k of holders) if (!this.freeName(i, k, to, "relation")) return;
    if (Object.values(this.doc.kinds).some((s: Doc) => s.edges?.[to])) return this.fail(i, "to", `another kind already has a relation called "${to}"`);
    this.moves.push({ t: "edge", from: relation, to });
    const touched = this.rewriteAll({ t: "edge", from: relation, to });
    // Its connect and disconnect are named for it, so they move with it.
    for (const [k, held] of documentRelations(this.doc.kinds))
      if (held.includes(relation))
        for (const act of RELATION_ACTS) {
          this.toolsMoved.add(`${relationActName(act, k, relation)} is now ${relationActName(act, k, to)}`);
          this.moves.push({ t: "act", from: relationActName(act, k, relation), to: relationActName(act, k, to) });
        }
    // A sight via it names it too.
    for (const sight of this.doc.policy?.sees ?? []) {
      for (const key of ["via", "follows", "mine"] as const) if (sight[key] === relation) sight[key] = to;
      // Said with the sights it is seen by, or reached from another kind's relation (Graview HQ feature:f-sights-say-a-control-plane).
      if (typeof sight.follows === "object" && sight.follows?.relation === relation) sight.follows = { ...sight.follows, relation: to };
      if (sight.reachedFrom?.relation === relation) sight.reachedFrom = { ...sight.reachedFrom, relation: to };
    }
    for (const k of holders) {
      const s = this.doc.kinds[k];
      const edges: Doc = {};
      for (const [n, v] of Object.entries(s.edges)) edges[n === relation ? to : n] = v;
      s.edges = edges;
      const origin = this.edgeOrigin.get(`${k}.${relation}`);
      this.edgeOrigin.delete(`${k}.${relation}`);
      this.edgeOrigin.set(`${k}.${to}`, origin);
      if (origin) edges[to].renamedFrom = origin;
      else delete edges[to].renamedFrom;
      // A field this relation cites is cited by it under its new name (Roadmap f-field-cites-marker).
      for (const [name, field] of Object.entries(s.fields) as [string, Doc][]) {
        // A field held unique within it is held within it under its new name.
        if (typeof field.unique === "object" && field.unique?.within === relation) {
          field.unique = { ...field.unique, within: to };
          touched.push(`${k}'s ${name}, held unique within it`);
        }
        if (field.cites !== relation) continue;
        field.cites = to;
        touched.push(`${k}'s ${name} citation`);
      }
    }
    this.said.push(`The "${relation}" relation is renamed to "${to}"; its links are kept${touched.length ? `, and ${listOf(touched)} follow${touched.length === 1 ? "s" : ""}` : ""}.`);
  }

  private removeRelation(i: number, kind: string, relation: string) {
    const spec = this.kind(i, kind);
    if (!spec) return;
    if (!spec.edges?.[relation]) return this.fail(i, "relation", `${kind} has no relation "${relation}"`);
    const others = [...(sources(this.doc, relation) as Set<string>)].filter((k) => k !== kind);
    if (others.length === 0 && this.lensesDrawnBy(i, { t: "edge", from: relation, to: "\u0000" })) return;
    // A sight via it is the policy's to change first, as a lens drawn by it is: dropped, it could show everybody what it kept to each seat's own.
    // A membership reads its relations, and a sight or grant held in a record the one it names: the membership and the policy are changed first.
    if (spec.membership?.of === relation || spec.membership?.person === relation) return this.fail(i, "relation", `${pluralOf(this.doc.kinds, kind)} say who holds which role by "${relation}"`, `change the membership first: {"op": "set-membership", "kind": "${kind}", "membership": null}`);
    if (others.length === 0 && [...(this.doc.policy?.sees ?? []), ...(this.doc.policy?.grants ?? [])].some((one: Doc) => one.heldIn?.through === relation)) return this.fail(i, "relation", `a role held in a record is read through "${relation}"`, "change the policy's sight or grant first");
    if (others.length === 0 && this.doc.policy?.sees?.some((sight: Doc) => sight.via === relation || sight.follows === relation || sight.follows?.relation === relation || (sight.reachedFrom?.relation === relation && sight.reachedFrom?.kind === kind) || sight.mine === relation)) return this.fail(i, "relation", this.doc.policy.sees.some((sight: Doc) => sight.via === relation) ? `a sight shows what "${relation}" joins to each seat's own record` : `a sight reads "${relation}" to say who sees what`, "change the policy's sight first");
    // A field held unique within it is the author's to hold elsewhere first: dropped to across the app, its records could share a value no act may give them again.
    const held = Object.entries(spec.fields ?? {}).find(([, field]) => typeof (field as Doc).unique === "object" && (field as Doc).unique?.within === relation);
    if (held) return this.fail(i, "relation", `${pluralOf(this.doc.kinds, kind)} hold their ${held[0]} unique within "${relation}"`, `say where it is held first: {"op": "set-unique", "kind": "${kind}", "field": "${held[0]}", "unique": true}`);
    const gone: string[] = [];
    this.dropRelation(kind, relation, gone);
    gone.push(...dropCitesOf(spec, kind, relation));
    this.said.push(`The "${relation}" relation from ${kind} is removed, with every link of that kind${gone.length ? `; ${listOf(gone)} ${gone.length === 1 ? "goes" : "go"} with it` : ""}.`);
  }

  private dropRelation(kind: string, relation: string, gone: string[]) {
    const others = [...(sources(this.doc, relation) as Set<string>)].filter((k) => k !== kind);
    // Only when no other kind keeps a relation of the same name do its mentions go too.
    if (others.length === 0) gone.push(...this.dropMentions({ t: "edge", from: relation, to: "\u0000" }));
    // Its connect and disconnect from this kind go with it, and a grant naming them no longer does; one left naming no act gives nothing, and goes.
    const acts = RELATION_ACTS.map((act) => relationActName(act, kind, relation)).filter((name) => !this.doc.acts?.[name]);
    if (this.doc.policy) {
      this.doc.policy.grants = this.doc.policy.grants.flatMap((g: Doc) => {
        if (!Array.isArray(g.mutations) || !g.mutations.some((m: string) => acts.includes(m))) return [withoutExcepted(g, acts, this.exceptsDropped)];
        const mutations = g.mutations.filter((m: string) => !acts.includes(m));
        return mutations.length === 0 ? [] : [withoutExcepted({ ...g, mutations }, acts, this.exceptsDropped)];
      });
    }
    delete this.doc.kinds[kind].edges[relation];
    if (Object.keys(this.doc.kinds[kind].edges).length === 0) delete this.doc.kinds[kind].edges;
    this.edgeOrigin.delete(`${kind}.${relation}`);
  }

  // ── acts and rules ──

  private addAct(i: number, e: Doc) {
    const { op: _op, act, replace, ...rest } = e;
    if (isBindingAct(act)) return this.failAs("binding-act-taken", i, "act", bindingActTaken(act), "give the act another name");
    // A name a store or a room answers for itself is never a new act's (Graview HQ feature:f-refuse-shadowing-store-acts); one a document already holds may still be changed.
    if (!this.doc.acts?.[act] && isStoreActName(act, this.talkMayCome())) return this.failAs("store-act-taken", i, "act", `the act "${act}" is ${storeActTaken(act)}`, storeActRename(act));
    if (this.doc.acts?.[act] && !replace) return this.fail(i, "act", `there is already an act "${act}"`, "pass replace: true to change it, or pick another name");
    const parsed = ActSpec.safeParse(rest);
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues, "an act");
      return;
    }
    const existed = Boolean(this.doc.acts?.[act]);
    (this.doc.acts ??= {})[act] = parsed.data;
    this.said.push(existed ? `The act "${parsed.data.title ?? act}" changes.` : `A new act: ${parsed.data.title ?? act}.`);
  }

  private removeAct(i: number, act: string) {
    if (!this.doc.acts?.[act]) return this.fail(i, "act", `there is no act "${act}"${this.doc.acts ? `; the acts are ${Object.keys(this.doc.acts).join(", ")}` : ""}`);
    const title = this.doc.acts[act].title ?? act;
    const gone = this.removeActQuietly(act);
    this.said.push(`The act "${title}" is removed${gone.length ? `; so ${gone.length === 1 ? "is" : "are"} ${listOf(gone)}` : ""}.`);
  }

  /** Remove an act and what names it: grants list it no more, repairs no longer offer it. */
  private removeActQuietly(act: string): string[] {
    const gone: string[] = [];
    delete this.doc.acts[act];
    if (Object.keys(this.doc.acts).length === 0) delete this.doc.acts;
    if (this.doc.policy) {
      this.doc.policy.grants = this.doc.policy.grants
        .map((g: Doc) => (Array.isArray(g.mutations) ? { ...g, mutations: g.mutations.filter((m: string) => m !== act) } : g))
        .filter((g: Doc) => g.mutations === "*" || g.mutations.length > 0)
        // A grant gone whole keeps nothing out to say.
        .map((g: Doc) => withoutExcepted(g, [act], this.exceptsDropped));
    }
    for (const [name, rule] of Object.entries(this.doc.rules ?? {}) as [string, Doc][]) {
      if (!rule.repairs) continue;
      const kept = rule.repairs.filter((r: Doc) => r.act !== act);
      if (kept.length !== rule.repairs.length) gone.push(`the "${rule.repairs.find((r: Doc) => r.act === act)?.label ?? act}" repair of ${titled("rule", name, rule)}`);
      if (kept.length > 0) rule.repairs = kept;
      else delete rule.repairs;
    }
    // A job asks the same question without it: only what people do next is let go.
    for (const job of (this.doc.purpose?.jobs ?? []) as Doc[]) {
      if (job.act !== act) continue;
      delete job.act;
      gone.push(`what the job "${job.name}" does next`);
    }
    return gone;
  }

  private addRule(i: number, e: Doc) {
    const { op: _op, rule, replace, ...rest } = e;
    if (this.doc.rules?.[rule] && !replace) return this.fail(i, "rule", `there is already a rule "${rule}"`, "pass replace: true to change it, or pick another name");
    const parsed = RuleSpec.safeParse(rest);
    if (!parsed.success) {
      this.refuse(i, parsed.error.issues, "a rule");
      return;
    }
    const existed = Boolean(this.doc.rules?.[rule]);
    (this.doc.rules ??= {})[rule] = parsed.data;
    this.said.push(existed ? `The rule "${parsed.data.title ?? rule}" changes.` : `A new rule: ${parsed.data.title ?? rule}.`);
  }

  /**
   * Each kind this change adds that nothing names its records by, as the
   * change leaves it (Graview HQ feature:f-add-kind-asks-for-a-name-field):
   * a later edit of the same change that gives it a name field or a label
   * answers it.
   */
  unnamedNewKinds(): ChangeNotice[] {
    const out: ChangeNotice[] = [];
    for (const [kind, origin] of this.kindOrigin) {
      const spec = origin === undefined ? this.doc.kinds[kind] : undefined;
      const finding = spec ? kindUnnamed(kind, spec) : undefined;
      // Said as the other notices are, in whole sentences, since `said` joins the two.
      if (finding) out.push({ ...finding, code: "kind-unnamed", names: [kind], message: asSentence(finding.message), ...(finding.fix ? { fix: asSentence(finding.fix) } : {}) });
    }
    return out;
  }

  /** Whether a host's talk could bring a room's acts: not where the document declares rooms (`room-act-taken` says those) or a `message` kind of its own (talk never folds over one). */
  private talkMayCome(): boolean {
    return talkMayCome(Object.keys(this.doc.rooms ?? {}).length > 0, Object.hasOwn(this.doc.kinds, MESSAGE_KIND));
  }

  /** An act gets a new name, and every grant and repair that named it follows. */
  private renameAct(from: string, to: string) {
    this.toolsMoved.add(`${from} is now ${to}`);
    this.moves.push({ t: "act", from, to });
    const acts: Doc = {};
    for (const [k, v] of Object.entries(this.doc.acts)) acts[k === from ? to : k] = v;
    this.doc.acts = acts;
    for (const g of this.doc.policy?.grants ?? []) for (const key of ["mutations", "except"]) if (Array.isArray(g[key])) g[key] = g[key].map((m: string) => (m === from ? to : m));
    for (const rule of Object.values(this.doc.rules ?? {}) as Doc[]) for (const r of rule.repairs ?? []) if (r.act === from) r.act = to;
    for (const job of (this.doc.purpose?.jobs ?? []) as Doc[]) if (job.act === from) job.act = to;
  }

  // ── every place a name is said ──

  /**
   * Apply a rename everywhere it is said, except the declaration itself (the caller
   * moves that). Returns the places that changed, as words.
   */
  private rewriteAll(r: Rename): string[] {
    const doc = this.doc;
    const touched: string[] = [];
    const prose = r.t === "field" ? proseSwap(r.from, r.to) : r.t === "kind" ? proseSwap(r.from, r.to) : undefined;
    const exprAt = (source: string | undefined, ctx: Kinds): string | undefined => (source === undefined ? undefined : rewriteExpr(doc, source, ctx, r));
    const tmplAt = (source: string | undefined, ctx: Kinds, words?: (t: string) => string): string | undefined => (source === undefined ? undefined : rewriteTemplate(doc, source, ctx, r, words));

    // What a kind follows (Roadmap f-keep-linked): its kind, relation and values follow the rename.
    touched.push(...this.followDerives(r, false));
    // Kinds: templates, the lifecycle, where relations lead.
    for (const [kind, spec] of Object.entries(doc.kinds) as [string, Doc][]) {
      const here = new Set([kind]);
      for (const key of ["label", "describe"] as const) {
        const next = tmplAt(spec[key], here);
        if (next !== spec[key]) {
          spec[key] = next;
          touched.push(`${kind}'s ${key}`);
        }
      }
      if (r.t === "kind") for (const e of Object.values(spec.edges ?? {}) as Doc[]) if (Array.isArray(e.to) && e.to.includes(r.from)) e.to = e.to.map((t: string) => (t === r.from ? r.to : t));
      // What it works out (FR-83): each expression read from this kind's records, renamed in the tree.
      for (const [name, c] of Object.entries(spec.computed ?? {}) as [string, Doc][]) {
        const was = typeof c === "string" ? c : c.expr;
        const next = exprAt(was, here)!;
        if (next === was) continue;
        spec.computed[name] = typeof c === "string" ? next : { ...c, expr: next };
        touched.push(`${kind}'s ${name}`);
      }
    }
    // The whole graph's facts: read from no one record, renamed in the tree.
    for (const [name, c] of Object.entries(doc.computed ?? {}) as [string, Doc][]) {
      const was = typeof c === "string" ? c : c.expr;
      const next = exprAt(was, new Set())!;
      if (next === was) continue;
      doc.computed[name] = typeof c === "string" ? next : { ...c, expr: next };
      touched.push(`the app's ${name}`);
    }

    // Acts: what they act on and make, the fields they write, guards, refusals, computed values.
    const renamedArgs = new Map<string, Map<string, string>>();
    for (const [name, act] of Object.entries(doc.acts ?? {}) as [string, Doc][]) {
      const before = JSON.stringify(act);
      const on = subjectKinds(act);
      if (r.t === "kind") {
        if (act.on !== undefined) act.on = Array.isArray(act.on) ? act.on.map((k: string) => (k === r.from ? r.to : k)) : act.on === r.from ? r.to : act.on;
        if (act.creates === r.from) act.creates = r.to;
        for (const e of act.effects ?? []) if (e.create === r.from) e.create = r.to;
      }
      if (r.t === "edge") {
        if (act.connects === r.from) act.connects = r.to;
        if (act.severs === r.from) act.severs = r.to;
        if (Array.isArray(act.replaces)) act.replaces = act.replaces.map((e: string) => (e === r.from ? r.to : e));
        if (act.setsLinked?.[r.from] !== undefined) {
          const carried: Doc = {};
          for (const [k, v] of Object.entries(act.setsLinked)) carried[k === r.from ? r.to : k] = v;
          act.setsLinked = carried;
        }
        for (const e of act.effects ?? []) {
          if (e.connect === r.from) e.connect = r.to;
          if (e.sever === r.from) e.sever = r.to;
        }
      }
      if (r.t === "field") {
        const args = new Map<string, string>();
        for (const t of setTargets(act, doc)) {
          if (!hasKind(t.kinds, r.kind) || !(r.from in t.set)) continue;
          if (t.kinds === "*" && Object.entries(doc.kinds).some(([k, s]: [string, Doc]) => k !== r.kind && s.fields[r.from])) continue;
          const renamed: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(t.set)) renamed[k === r.from ? r.to : k] = k === r.from && v === `$${r.from}` ? `$${r.to}` : v;
          if (t.set[r.from] === `$${r.from}`) args.set(r.from, r.to);
          if (t.where === "sets") act.sets = renamed;
          else if (t.where === "setsOther") act.setsOther = renamed;
          else if (t.where === "setsLinked") act.setsLinked[t.relation!] = renamed;
          else act.effects[t.index!].set = renamed;
        }
        if (act.writes && (hasKind(on, r.kind) || act.creates === r.kind) && act.writes.includes(r.from)) {
          act.writes = act.writes.map((w: string) => (w === r.from ? r.to : w));
          args.set(r.from, r.to);
        }
        // `creates` asks for every field of the kind by name: its argument follows the field.
        if (act.creates === r.kind) args.set(r.from, r.to);
        if (act.args?.[r.from] && args.has(r.from) && !act.args[r.to]) {
          const next: Doc = {};
          for (const [k, v] of Object.entries(act.args)) next[k === r.from ? r.to : k] = v;
          act.args = next;
        }
        if (args.size) {
          renamedArgs.set(name, args);
          this.toolsMoved.add(`${name} asks for ${[...args.values()].join(", ")} where it asked for ${[...args.keys()].join(", ")}`);
        }
      }
      const argRename = renamedArgs.get(name);
      // A guard reads the subject's fields and the act's arguments by the same bare names.
      const guard = exprAt(act.allowedWhen, on);
      if (guard !== undefined) act.allowedWhen = argRename?.has(r.from) && r.t === "field" && !hasKind(on, r.kind) ? rewriteBinding(guard, r.from, r.to) : guard;
      if (act.refusal !== undefined) act.refusal = tmplAt(act.refusal, on);
      // An argument said as `$arg.<name>` follows its rename, in the condition and the refusal.
      for (const [from, to] of argRename ?? []) {
        if (act.allowedWhen !== undefined) act.allowedWhen = rewriteArgument(act.allowedWhen, from, to, false);
        if (act.refusal !== undefined) act.refusal = rewriteArgument(act.refusal, from, to, true);
      }
      for (const t of setTargets(act, doc)) for (const [k, v] of Object.entries(t.set)) if (isObject(v) && typeof v["expr"] === "string") (t.set as Doc)[k] = { expr: exprAt(v["expr"], t.kinds === "*" ? on : t.kinds) };
      if (JSON.stringify(act) !== before) {
        if (prose) {
          if (act.title) act.title = prose(act.title);
          if (act.description) act.description = prose(act.description);
          if (act.fromTheOtherEnd) act.fromTheOtherEnd = prose(act.fromTheOtherEnd);
        }
        touched.push(`act ${name}`);
      }
    }
    // Acts named for a renamed field follow it: set-quote → set-price.
    if (r.t === "field") {
      for (const name of [...renamedArgs.keys()]) {
        const next = swapToken(name, kebab(r.from), kebab(r.to));
        if (next !== name && !isBindingAct(next) && !isStoreActName(next, this.talkMayCome()) && !doc.acts[next] && NAME.test(next)) {
          this.renameAct(name, next);
          const at = touched.indexOf(`act ${name}`);
          if (at >= 0) touched[at] = `act ${name} (now ${next})`;
          renamedArgs.set(next, renamedArgs.get(name)!);
        }
      }
    }

    // Rules.
    for (const [name, rule] of Object.entries(doc.rules ?? {}) as [string, Doc][]) {
      const before = JSON.stringify(rule);
      const ctx: Kinds = rule.over === "graph" ? NONE : new Set([rule.over]);
      if (rule.when !== undefined) rule.when = exprAt(rule.when, ctx);
      if (rule.require !== undefined) rule.require = exprAt(rule.require, ctx);
      // A coverage rule names its kind and its relations outright: each follows its rename.
      if (rule.covers) {
        if (r.t === "kind" && rule.covers.every === r.from) rule.covers.every = r.to;
        if (r.t === "edge") for (const key of ["through", "via"] as const) if (rule.covers[key] === r.from) rule.covers[key] = r.to;
      }
      const mentioned = JSON.stringify(rule) !== before;
      if (rule.says !== undefined) rule.says = tmplAt(rule.says, ctx, mentioned ? prose : undefined);
      if (r.t === "kind" && rule.over === r.from) rule.over = r.to;
      for (const rep of rule.repairs ?? []) {
        if (r.t === "kind") rep.act = renamedAct(rep.act, r.from, r.to);
        if (r.t === "kind" || r.t === "edge") rep.act = renamedRelationAct(rep.act, doc.kinds, r);
        const args = renamedArgs.get(rep.act);
        if (args && rep.args) for (const [a, b] of args) if (a in rep.args) {
          rep.args[b] = rep.args[a];
          delete rep.args[a];
        }
      }
      if (JSON.stringify(rule) !== before) {
        if (prose && mentioned) {
          if (rule.title) rule.title = prose(rule.title);
          if (rule.description) rule.description = prose(rule.description);
        }
        touched.push(`rule ${name}`);
      }
    }

    // Policy: the kinds grants and sights name, and the derived acts of a renamed kind.
    if (r.t === "kind" && doc.policy) {
      const before = JSON.stringify(doc.policy);
      const swap = (k: string) => (k === r.from ? r.to : k);
      for (const g of doc.policy.grants) {
        if (Array.isArray(g.kinds)) g.kinds = g.kinds.map(swap);
        for (const key of ["mutations", "except"]) if (Array.isArray(g[key])) g[key] = g[key].map((m: string) => renamedAct(m, r.from, r.to));
      }
      for (const s of doc.policy.sees ?? []) {
        s.kinds = s.kinds.map(swap);
        if (s.reachedFrom?.kind === r.from) s.reachedFrom = { ...s.reachedFrom, kind: r.to };
        if (s.whileCredential?.kind === r.from) s.whileCredential = { ...s.whileCredential, kind: r.to };
      }
      if (JSON.stringify(doc.policy) !== before) touched.push("the policy");
    }
    // A relation's connect and disconnect are named for the kind and the relation: a grant naming one follows either rename.
    if ((r.t === "kind" || r.t === "edge") && doc.policy) {
      const before = JSON.stringify(doc.policy);
      for (const g of doc.policy.grants) for (const key of ["mutations", "except"]) if (Array.isArray(g[key])) g[key] = g[key].map((m: string) => renamedRelationAct(m, doc.kinds, r));
      if (JSON.stringify(doc.policy) !== before && !touched.includes("the policy")) touched.push("the policy");
    }

    // Views: each kind's slots, and the home's blocks, which are about no one record (FR-81).
    if (doc.views) {
      if (r.t === "kind" && doc.views[r.from] && !Array.isArray(doc.views[r.from])) {
        const views: Doc = {};
        for (const [k, v] of Object.entries(doc.views)) views[k === r.from ? r.to : k] = v;
        doc.views = views;
      }
      for (const [kind, slots] of Object.entries(doc.views) as [string, Doc][]) {
        if (kind === "home" && Array.isArray(slots)) {
          const before = JSON.stringify(slots);
          doc.views.home = mapBlocks(slots, (b) => rewriteBlock(doc, b, NONE, r, null));
          if (JSON.stringify(doc.views.home) !== before) touched.push("the front page");
          continue;
        }
        const was = r.t === "kind" && kind === r.to ? r.from : kind;
        const ctx = new Set([was]);
        for (const slot of VIEW_SLOTS) {
          if (!Array.isArray(slots[slot])) continue;
          const before = JSON.stringify(slots[slot]);
          slots[slot] = mapBlocks(slots[slot], (b) => rewriteBlock(doc, b, ctx, r, was));
          if (JSON.stringify(slots[slot]) !== before) touched.push(`the ${kind} ${slot}`);
        }
      }
    }

    // Lenses and the views they draw: the kinds they stand on, what they bind, what they are told, and what a blocks lens says.
    for (const lens of [...(Array.isArray(doc.lenses) ? (doc.lenses as Doc[]) : []), ...itemsIn(doc).filter(isLensView)]) {
      if (!isObject(lens)) continue;
      const before = JSON.stringify(lens);
      rewriteLens(doc, lens, r);
      if (JSON.stringify(lens) !== before) touched.push(lens["title"] ? `the lens "${String(lens["title"])}"` : `the ${drawsOf(lens)} lens`);
    }
    // A kind's list stands on its kind.
    if (r.t === "kind") for (const list of itemsIn(doc).filter(isListView)) if (list["of"] === r.from && !itemsIn(doc).some((other) => isListView(other) && other["of"] === r.to)) list["of"] = r.to;

    // Pages name kinds: in the order, the kinds the home leaves off, and where the app opens (FR-80).
    if (r.t === "kind" && doc.pages) {
      const before = JSON.stringify(doc.pages);
      for (const part of ["order", "hide", "primary"] as const) if (Array.isArray(doc.pages[part])) doc.pages[part] = doc.pages[part].map((k: string) => (k === r.from ? r.to : k));
      if (doc.pages.first === r.from) doc.pages.first = r.to;
      if (JSON.stringify(doc.pages) !== before) touched.push("the pages");
    }

    // Jobs (Roadmap f-app-jobs): what each is answered by, what its where reads, what it sorts by and the act it names.
    for (const job of (doc.purpose?.jobs ?? []) as Doc[]) {
      const before = JSON.stringify(job);
      if (job.where !== undefined) job.where = exprAt(job.where, new Set([job.kind]));
      const by = typeof job.sort === "string" ? job.sort : job.sort?.by;
      if (r.t === "field" && job.kind === r.kind && by === r.from) job.sort = typeof job.sort === "string" ? r.to : { ...job.sort, by: r.to };
      if (r.t === "kind" && job.kind === r.from) job.kind = r.to;
      if (job.act !== undefined && r.t === "kind") job.act = renamedAct(job.act, r.from, r.to);
      if (job.act !== undefined && (r.t === "kind" || r.t === "edge")) job.act = renamedRelationAct(job.act, doc.kinds, r);
      if (JSON.stringify(job) !== before) touched.push(`the job "${job.name}"`);
    }
    return touched;
  }

  /** Jobs that can no longer be answered as asked go — a where that reads what is going, a kind that is gone — and an order by it is let go. */
  private pruneJobs(r: Rename): string[] {
    const purpose = this.doc.purpose;
    if (!purpose?.jobs) return [];
    const gone: string[] = [];
    purpose.jobs = purpose.jobs.filter((job: Doc) => {
      if ((r.t === "kind" && job.kind === r.from) || exprMentions(this.doc, job.where, new Set([job.kind]), r)) {
        gone.push(`the job "${job.name}"`);
        return false;
      }
      const by = typeof job.sort === "string" ? job.sort : job.sort?.by;
      if (r.t === "field" && job.kind === r.kind && by === r.from) {
        delete job.sort;
        gone.push(`the order of the job "${job.name}"`);
      }
      return true;
    });
    this.keepPurpose({ ...purpose });
    return gone;
  }

  /**
   * Remove what mentions a field or relation that is going: acts that write or walk
   * it, rules that judge it, view blocks that show it; templates that show it fall
   * back to Graview's own. Returns what went, as words.
   */
  private dropMentions(r: Rename, worked = false): string[] {
    const doc = this.doc;
    const gone: string[] = [];
    // A kind's list ordered or grouped by it lets that go (a stored field removed, a computed one no longer worked out).
    if (r.t === "field") gone.push(...this.listsFollow(r.kind, r.from, undefined));
    gone.push(...this.followDerives(r, true));
    for (const [kind, spec] of Object.entries(doc.kinds) as [string, Doc][]) {
      for (const key of ["label", "describe"] as const) {
        if (templateMentions(doc, spec[key], new Set([kind]), r)) {
          delete spec[key];
          gone.push(`${kind}'s ${key}`);
        }
      }
    }
    // What a kind works out from it cannot be worked out, and goes — with what reads that in turn (FR-83).
    for (const [kind, spec] of Object.entries(doc.kinds) as [string, Doc][]) {
      for (const [name, c] of Object.entries(spec.computed ?? {}) as [string, Doc][]) {
        if (r.t === "field" && r.kind === kind && r.from === name) continue;
        if (exprMentions(doc, typeof c === "string" ? c : c.expr, new Set([kind]), r)) gone.push(...this.dropComputed(kind, name));
      }
    }
    // A fact of the whole graph worked out from it cannot be worked out, and goes.
    for (const [name, c] of Object.entries(doc.computed ?? {}) as [string, Doc][]) {
      if (!exprMentions(doc, typeof c === "string" ? c : c.expr, new Set(), r)) continue;
      delete doc.computed[name];
      gone.push(`the app's ${name}`);
    }
    if (doc.computed && Object.keys(doc.computed).length === 0) delete doc.computed;
    for (const [name, act] of Object.entries(doc.acts ?? {}) as [string, Doc][]) {
      const on = subjectKinds(act);
      let uses = exprMentions(doc, act.allowedWhen, on, r) || templateMentions(doc, act.refusal, on, r);
      if (r.t === "edge") uses ||= act.connects === r.from || act.severs === r.from || (act.effects ?? []).some((e: Doc) => e.connect === r.from || e.sever === r.from);
      // A relation it carried values through carries nothing now: the entry goes; an act that did nothing else goes with it.
      if (r.t === "edge" && !uses && act.setsLinked?.[r.from] !== undefined) {
        delete act.setsLinked[r.from];
        if (Object.keys(act.setsLinked).length === 0) delete act.setsLinked;
        const stillDoes = act.creates || act.writes || act.sets || act.setsLinked || act.connects || act.severs || act.removes || (act.effects ?? []).length > 0;
        if (!stillDoes) uses = true;
      }
      // A relation it only replaced goes from the list; one that replaced nothing else goes with it (FR-115).
      if (r.t === "edge" && !uses && Array.isArray(act.replaces) && act.replaces.includes(r.from)) {
        act.replaces = act.replaces.filter((e: string) => e !== r.from);
        if (act.replaces.length === 0) delete act.replaces;
      }
      if (r.t === "field" && !worked) {
        // An act that sets other things too loses only this field; one that did nothing else goes.
        for (const t of setTargets(act, doc)) {
          if (!hasKind(t.kinds, r.kind) || t.kinds === "*") continue;
          if (r.from in t.set) delete t.set[r.from];
          for (const v of Object.values(t.set)) if (isObject(v) && typeof v["expr"] === "string" && exprMentions(doc, v["expr"], t.kinds, r)) uses = true;
        }
        if (act.writes && (hasKind(on, r.kind) || act.creates === r.kind) && act.writes.includes(r.from)) {
          act.writes = act.writes.filter((w: string) => w !== r.from);
          if (act.writes.length === 0) delete act.writes;
        }
        if (act.args?.[r.from] && act.creates !== r.kind) delete act.args[r.from];
        if (act.args && Object.keys(act.args).length === 0) delete act.args;
        if (act.sets && Object.keys(act.sets).length === 0) delete act.sets;
        if (act.setsOther && Object.keys(act.setsOther).length === 0) delete act.setsOther;
        // A relation whose carried fields are all gone carries nothing: it goes from `setsLinked`, and an empty `setsLinked` goes with it.
        for (const [relation, set] of Object.entries(act.setsLinked ?? {}) as [string, Doc][]) if (Object.keys(set).length === 0) delete act.setsLinked[relation];
        if (act.setsLinked && Object.keys(act.setsLinked).length === 0) delete act.setsLinked;
        const doesSomething = act.creates || act.writes || act.sets || act.setsLinked || act.connects || act.severs || act.removes || (act.effects ?? []).some((e: Doc) => e.create || e.connect || e.sever || e.remove || (e.set && Object.keys(e.set).length > 0));
        if (!doesSomething) uses = true;
        else if (act.effects) {
          act.effects = act.effects.filter((e: Doc) => !(e.set && !e.create && Object.keys(e.set).length === 0));
          if (act.effects.length === 0) delete act.effects;
        }
      }
      if (uses) {
        gone.push(titled("act", name, act), ...this.removeActQuietly(name));
      }
    }
    for (const [name, rule] of Object.entries(doc.rules ?? {}) as [string, Doc][]) {
      const ctx: Kinds = rule.over === "graph" ? NONE : new Set([rule.over]);
      // A coverage rule goes with the kind it covers or a relation it walks.
      const walked = rule.covers !== undefined && ((r.t === "kind" && rule.covers.every === r.from) || (r.t === "edge" && (rule.covers.through === r.from || rule.covers.via === r.from)));
      if (walked || exprMentions(doc, rule.when, ctx, r) || exprMentions(doc, rule.require, ctx, r) || templateMentions(doc, rule.says, ctx, r)) {
        delete doc.rules[name];
        gone.push(titled("rule", name, rule));
      }
    }
    if (doc.rules && Object.keys(doc.rules).length === 0) delete doc.rules;
    gone.push(...this.pruneViews(r));
    gone.push(...this.pruneLenses(r));
    gone.push(...this.pruneJobs(r));
    return gone;
  }

  /** Computed fields being dropped, so a cycle among them ends. */
  private readonly dropping = new Set<string>();

  /** A computed field goes, and everything that reads it: views, glances, templates, rules, and computed fields of its own. */
  private dropComputed(kind: string, name: string): string[] {
    const key = `${kind}.${name}`;
    if (this.dropping.has(key) || this.doc.kinds[kind]?.computed?.[name] === undefined) return [];
    this.dropping.add(key);
    const gone = [`${kind}'s ${name}`, ...this.dropMentions({ t: "field", kind, from: name, to: "\u0000" }, true)];
    const spec = this.doc.kinds[kind];
    if (spec) {
      delete spec.computed[name];
      if (Object.keys(spec.computed).length === 0) delete spec.computed;
      if (spec.glance?.includes(name)) {
        spec.glance = spec.glance.filter((field: string) => field !== name);
        if (spec.glance.length === 0) delete spec.glance;
      }
      if (pageNames(spec.page, name)) {
        const page = withoutOnPage(spec.page, name);
        if (page) spec.page = page;
        else delete spec.page;
      }
    }
    this.dropping.delete(key);
    return gone;
  }

  /** View blocks that show what is going: every kind's slots, the home, and each blocks lens's blocks are pruned (see pruneBlock). */
  private pruneViews(r: Rename): string[] {
    const doc = this.doc;
    const gone: string[] = [];
    if (!doc.views) return gone;
    for (const [kind, slots] of Object.entries(doc.views) as [string, Doc][]) {
      if (kind === "home" && Array.isArray(slots)) {
        const before = JSON.stringify(slots);
        doc.views.home = mapBlocks(slots, (b) => pruneBlock(doc, b, NONE, r, null));
        if (JSON.stringify(doc.views.home) !== before) gone.push("part of the front page");
        if (doc.views.home.length === 0) delete doc.views.home;
        continue;
      }
      for (const slot of VIEW_SLOTS) {
        if (!Array.isArray(slots[slot])) continue;
        const before = JSON.stringify(slots[slot]);
        slots[slot] = mapBlocks(slots[slot], (b) => pruneBlock(doc, b, new Set([kind]), r, kind));
        if (JSON.stringify(slots[slot]) !== before) gone.push(`part of the ${kind} ${slot}`);
        if (slots[slot].length === 0) delete slots[slot];
      }
      if (Object.keys(slots).length === 0) delete doc.views[kind];
    }
    if (Object.keys(doc.views).length === 0) delete doc.views;
    return gone;
  }

  /**
   * Lenses, after a removal. A binding to what is going is dropped; a lens
   * that can no longer draw — a role it draws by is gone, it stood on a
   * removed kind, its blocks are all gone — goes, and so does `pages.first`
   * when it named it. (`remove-field` and `remove-relation` are refused
   * before they get here when a lens draws by the thing: see lensesDrawnBy.)
   */
  private pruneLenses(r: Rename): string[] {
    const doc = this.doc;
    const gone: string[] = [];
    const lenses: Doc[] = [...(Array.isArray(doc.lenses) ? (doc.lenses as Doc[]) : []), ...this.items().filter(isLensView)];
    const leaving: Doc[] = [];
    lenses.forEach((lens) => {
      if (!isObject(lens)) return;
      let draws = true;
      const bindings = lens["bindings"];
      const required = requiredRoles(lens);
      if (isObject(bindings)) {
        if (lensBinds(lens) === "entities") {
          for (const [role, b] of Object.entries(bindings)) {
            if (!isObject(b)) continue;
            const hit =
              (r.t === "kind" && b["kind"] === r.from) ||
              (r.t === "edge" && (b["edge"] === r.from || (Array.isArray(b["path"]) && b["path"].includes(r.from)))) ||
              (r.t === "field" && b["field"] === r.from && roleKind(bindings, role) === r.kind);
            if (!hit) continue;
            if (required.includes(role) || r.t === "kind") draws = false;
            else delete bindings[role];
          }
        } else {
          if (r.t === "kind" && isObject(bindings[r.from])) {
            delete bindings[r.from];
            if (!Object.values(bindings).some(isObject)) draws = false;
          }
          if (r.t === "field" && isObject(bindings[r.kind])) {
            const b = bindings[r.kind] as Record<string, unknown>;
            for (const [role, v] of Object.entries(b)) if (v === r.from) {
              if (required.includes(role)) draws = false;
              else delete b[role];
            }
          }
        }
      }
      if (r.t === "kind" && ofKindsIn(lens).includes(r.from)) draws = false;
      const options = lens["options"];
      if (isObject(options)) {
        if (Array.isArray(options["blocks"])) {
          const blocks = mapBlocks(options["blocks"], (b) => pruneBlock(doc, b, NONE, r, null));
          if (blocks.length === 0) draws = false;
          options["blocks"] = blocks;
        }
        for (const [key, value] of Object.entries(options)) {
          if (key === "blocks") continue;
          // What Find looks in and the chips filter by lose a field that goes, as the rest of the options do.
          if (Array.isArray(value) && (key === "search" || key === "filters") && (r.t !== "field" || lensStandsOn(lens, r.kind))) {
            const kept = value.filter((one) => one !== r.from && !(typeof one === "string" && one.startsWith(`${r.from}.`)));
            if (kept.length > 0) options[key] = kept;
            else delete options[key];
          } else if (value === r.from && (r.t !== "field" || lensStandsOn(lens, r.kind))) delete options[key];
        }
      }
      if (!draws) leaving.push(lens);
    });
    for (const lens of leaving) gone.push(this.removeLensOf(lens));
    return gone;
  }

  /**
   * THE LENSES THAT DRAW BY A FIELD OR A RELATION — a role the lens cannot
   * draw without (a timeline's start, a coverage's link). Removing one is
   * refused, with a finding naming each lens and role: whether to drop the
   * picture or bind it to something else is the person's to say.
   */
  private lensesDrawnBy(i: number, r: Rename): boolean {
    let refused = false;
    const bound: [Doc, string][] = [...(Array.isArray(this.doc.lenses) ? (this.doc.lenses as Doc[]) : []).map((lens, index): [Doc, string] => [lens, `lenses.${index}`]), ...this.items().flatMap((lens, index): [Doc, string][] => (isLensView(lens) ? [[lens, `views.items.${index}`]] : []))];
    bound.forEach(([lens, at]) => {
      if (!isObject(lens) || !isObject(lens["bindings"])) return;
      const bindings = lens["bindings"] as Record<string, unknown>;
      const required = requiredRoles(lens);
      const title = String(lens["title"] ?? drawsOf(lens));
      const roles: string[] = [];
      if (lensBinds(lens) === "entities") {
        for (const [role, b] of Object.entries(bindings)) {
          if (!isObject(b) || !required.includes(role)) continue;
          if (r.t === "field" && b["field"] === r.from && roleKind(bindings, role) === r.kind) roles.push(role);
          if (r.t === "edge" && (b["edge"] === r.from || (Array.isArray(b["path"]) && b["path"].includes(r.from)))) roles.push(role);
        }
      } else if (r.t === "field" && isObject(bindings[r.kind])) {
        for (const [role, v] of Object.entries(bindings[r.kind] as Record<string, unknown>)) if (v === r.from && required.includes(role)) roles.push(role);
      }
      for (const role of roles) {
        refused = true;
        const what = r.t === "field" ? `${r.kind}'s ${r.from}` : `the "${r.from}" relation`;
        this.fail(i, "", `the lens "${title}" (${at}) draws by its ${role}, which is ${what}, and cannot draw without it`, `remove the lens first ({"op": "remove-view", "title": "${title}"}), or bind ${role} to something else`);
      }
    });
    return refused;
  }

  /** Remove the view at an index of `views.items`; see `removeLensOf`. */
  private removeLensAt(index: number): string {
    return this.removeLensOf(this.items()[index]!);
  }

  /**
   * Remove a lens, or the view a lens draws; `pages.first` that named it is
   * dropped, so the app opens at its home, and a list that opened as it
   * opens as a list again.
   */
  private removeLensOf(lens: Doc): string {
    const items = this.items();
    const title = lens?.["title"] ? String(lens["title"]) : undefined;
    const id = items.includes(lens) ? String(lens["id"]) : undefined;
    if (id !== undefined) {
      items.splice(items.indexOf(lens), 1);
      this.itemsTidied();
    } else if (Array.isArray(this.doc.lenses)) {
      this.doc.lenses.splice(this.doc.lenses.indexOf(lens), 1);
      if (this.doc.lenses.length === 0) delete this.doc.lenses;
    }
    let said = title ? `the lens "${title}"` : `the ${drawsOf(lens)} lens`;
    if (title && this.doc.pages?.first !== undefined && (namesLens(this.doc.pages.first, title) || this.doc.pages.first === id)) {
      delete this.doc.pages.first;
      if (Object.keys(this.doc.pages).length === 0) delete this.doc.pages;
      said += " (the app opens at its home again)";
    }
    // Nor does the bar stand it up.
    if (id !== undefined && Array.isArray(this.doc.pages?.primary)) {
      const primary = this.doc.pages.primary.filter((word: string) => word !== id && !(title && namesLens(word, title)));
      if (primary.length > 0) this.doc.pages.primary = primary;
      else delete this.doc.pages.primary;
      if (Object.keys(this.doc.pages).length === 0) delete this.doc.pages;
    }
    // A kind's list that opened as it opens as a list again.
    for (const list of this.items().filter(isListView)) {
      if (id === undefined || !(list["opens"] === id || (title && namesLens(list["opens"], title)))) continue;
      delete list["opens"];
      if (typeof list["of"] === "string") this.listTidied(list["of"]);
    }
    return said;
  }
}

/** How a job is answered, in words: "answered by the vendors where status != 'booked', sorted by due, then book". */
function jobWords(doc: Doc, job: Doc): string {
  const sort = typeof job.sort === "string" ? { by: job.sort, direction: "asc" } : job.sort;
  return [
    `answered by the ${pluralWords(doc, job.kind).toLowerCase()}${job.where ? ` where ${job.where}` : ""}`,
    ...(sort ? [`sorted by ${sort.by}${sort.direction === "desc" ? ", highest first" : ""}`] : []),
    ...(job.act ? [`then "${job.act}"`] : []),
    ...(job.roles ? [`for ${listOf(job.roles)}`] : []),
  ].join(", ");
}

/** What the people and the policy make together, as `graview check` judges it (`checkPeople`), said over the document. */
function peopleProblems(doc: Doc, at: string): Finding[] {
  const out: Finding[] = [];
  const kinds = doc.kinds as GraviewDocument["kinds"];
  const people = peopleKinds(kinds);
  const policy = doc.policy as GraviewDocument["policy"];
  const reads = policy?.sees?.some((sight) => sight.via !== undefined) ? "a sight via a relation" : policy?.grants.some((grant) => grant.ownEnd) ? "a grant held to a person's own end of a link" : undefined;
  if (people.length === 0 && reads) out.push(error("people-unsaid", at, `${reads} reads each person's own record, and no kind is the people who sign in`, '{"op": "set-people", "kind": "<the kind whose records are the people>", "people": true}'));
  for (const sight of policy?.sees ?? []) {
    const via = sight.via;
    if (via === undefined) continue;
    const from = Object.keys(kinds).filter((kind) => kinds[kind]!.edges?.[via]);
    if (from.length === 0) {
      out.push(error("sight-via-unknown-edge", at, `no kind has a relation ${quoted(via)}, so a sight via it shows nothing`, `name a relation that joins ${listOf(sight.kinds.map((kind) => pluralOf(kinds, kind)))} to the people`));
      continue;
    }
    if (people.length === 0) continue;
    const reaches = (target: string) => from.some((kind) => {
      const to = kinds[kind]!.edges![via]!.to;
      return to === "*" || to.includes(target);
    });
    for (const kind of sight.kinds) {
      if ((from.includes(kind) && people.some(reaches)) || (people.some((one) => from.includes(one)) && reaches(kind))) continue;
      out.push(error("sight-via-misses-people", at, `${quoted(via)} never joins ${pluralOf(kinds, kind)} to ${pluralOf(kinds, people[0]!)}, so the sight shows no ${nounOf(doc, kind)} to anyone`, `name a relation between ${nounOf(doc, kind)} and ${nounOf(doc, people[0]!)}, or say own: true`));
    }
  }
  for (const grant of policy?.grants ?? []) {
    if (!grant.ownEnd) continue;
    if (grant.mutations === "*") {
      out.push(error("grant-own-end-without-link", at, "a grant held to a person's own end of a link names every act, and most link nothing", "name the acts it holds: the ones that connect or sever"));
      continue;
    }
    for (const name of grant.mutations) {
      const ends = linkEnds(doc.acts?.[name]);
      if (ends === "far") continue;
      const title = quoted(doc.acts?.[name]?.title ?? name);
      out.push(
        ends === "near"
          ? error("grant-own-end-without-link", at, `${title} takes no record at the other end of what it links, so a grant held to a person's own end of it is never met`, 'take the record at its far end as an argument, or say "$me" there and drop ownEnd')
          : error("grant-own-end-without-link", at, `${title} connects and severs nothing, so a grant held to a person's own end of a link has no end to hold`, "hold it with self: true for the subject, or name an act that connects or severs"),
      );
    }
  }
  /*
   * AND WHAT A ROLE HELD IN A RECORD READS (Graview HQ
   * feature:f-sights-say-a-control-plane): each membership kind whole, and
   * a membership kind of what each sight and grant held in a record judges
   * — a change that takes one away, or a relation it reads, leaves the
   * sight showing nothing and the grant giving nothing.
   */
  for (const kind of Object.keys(kinds)) for (const problem of membershipProblems(kinds, kind)) out.push(error(problem.code, at, problem.message, problem.fix));
  for (const sight of policy?.sees ?? []) for (const problem of sight.heldIn ? sightConditionProblems(kinds, sight).filter((one) => one.code.includes("held-in") || one.code === "membership-ambiguous") : []) out.push(error(problem.code, at, problem.message, problem.fix));
  // And what a sight asks of a seat's credential: a kind a request is let in by, still (Graview HQ feature:f-principal-names-its-grant).
  for (const sight of policy?.sees ?? []) for (const problem of sight.credential !== undefined || sight.whileCredential !== undefined || sight.reachedFrom?.credential !== undefined ? sightConditionProblems(kinds, sight, policy?.sees ?? []).filter((one) => one.code === "sight-credential-not-a-credential") : []) out.push(error(problem.code, at, problem.message, problem.fix));
  for (const grant of policy?.grants ?? []) for (const problem of grantHeldInProblems(kinds, grant)) out.push(error(problem.code, at, problem.message, problem.fix));
  return out;
}

/** Whether an act links, and whether it takes the record at the far end of a link as an argument: "far", "near" (only its subject, "$me" or what it made) or "none". */
function linkEnds(act: Doc | undefined): "none" | "near" | "far" {
  if (!act) return "none";
  if (act.connects || act.severs) return "far";
  const own = new Set(["subject", "me", "new", ...(act.effects ?? []).flatMap((e: Doc) => (e.create && e.as ? [e.as] : []))]);
  const links = (act.effects ?? []).filter((e: Doc) => e.connect || e.sever);
  if (links.length === 0) return "none";
  return links.some((e: Doc) => [e.from, e.to].some((end) => {
    const ref = refName(end);
    return ref !== undefined && !own.has(ref);
  })) ? "far" : "near";
}

/** A `$name` reference or bare argument name in a guard, renamed (for an argument that followed its field). */
function rewriteBinding(source: string, from: string, to: string): string {
  try {
    const e = parseExpr(source);
    const next = mapNames({ kinds: {} }, e, NONE, (s) => (s.role === "name" && s.name === from && s.kinds === NONE && !s.own ? to : s.name));
    return next === e ? source : printExpr(next);
  } catch {
    return source;
  }
}

/** `$arg.<from>` said `$arg.<to>`, in an expression or a template. */
function rewriteArgument(source: string, from: string, to: string, template: boolean): string {
  const map = (e: Expr) => mapNames({ kinds: {} }, e, NONE, (s) => (s.arg && s.name === from ? to : s.name));
  if (template) return mapTemplate(source, map);
  try {
    const e = parseExpr(source);
    const next = map(e);
    return next === e ? source : printExpr(next);
  } catch {
    return source;
  }
}

/** Swap one kebab token run in a name: ("set-quote", "quote", "price") → "set-price". */
function swapToken(name: string, from: string, to: string): string {
  const parts = name.split("-");
  const a = from.split("-");
  for (let i = 0; i + a.length <= parts.length; i++) {
    if (a.every((t, j) => parts[i + j] === t)) return [...parts.slice(0, i), ...to.split("-"), ...parts.slice(i + a.length)].join("-");
  }
  return name;
}


/** Map every block of a view, nested ones included; a block mapped to null is dropped. */
function mapBlocks(blocks: unknown[], f: (b: Record<string, unknown>) => Record<string, unknown> | null): unknown[] {
  const out: unknown[] = [];
  for (const raw of blocks) {
    if (!isObject(raw)) {
      out.push(raw);
      continue;
    }
    let b: Record<string, unknown> = raw;
    if (Array.isArray(b["group"])) b = { ...b, group: mapBlocks(b["group"] as unknown[], f) };
    if (Array.isArray(b["show"])) b = { ...b, show: mapBlocks(b["show"] as unknown[], f) };
    const mapped = f(b);
    if (mapped) out.push(mapped);
  }
  return out;
}

// ── words for what changed ───────────────────────────────────────────────────

/** An act or a rule that goes with something, as a person reads it: 'the act "Draw a match"', by its id only when it has no title. */
const titled = (what: "act" | "rule", name: string, spec: Doc): string => `the ${what} "${spec.title ?? name}"`;
const withA = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
const nounOf = (doc: Doc, kind: string): string => nounWords(doc.kinds, kind);
/** A kind's plural as a person reads it: "packages", "people and teams". */
const pluralWords = (doc: Doc, kind: string): string => pluralOf(doc.kinds, kind);
/** The kinds a lens binds, for saying where it stands. */
function kindsBound(lens: Doc): string[] {
  const bindings = lens["bindings"];
  if (!isObject(bindings)) return [];
  if (lensBinds(lens) === "entities") return Object.values(bindings).flatMap((b) => (isObject(b) && typeof b["kind"] === "string" ? [b["kind"]] : []));
  return Object.keys(bindings).filter((k) => isObject(bindings[k]));
}
/** What a list of blocks is, in words: "a headline, a figure and a list of records". */
function blockWords(blocks: readonly unknown[]): string {
  const said = blocks.map((b) => {
    if (!isObject(b)) return "a block";
    if ("list" in b) return "a list of records";
    if ("headline" in b) return "a headline";
    if ("figure" in b) return b["figure"] === true ? "its picture" : "a figure";
    if ("title" in b) return "a title";
    if ("text" in b) return "words";
    if ("badge" in b) return "a badge";
    if ("field" in b) return `its ${String(b["field"])}`;
    if ("progress" in b) return "a progress bar";
    if ("group" in b) return "a group";
    if ("when" in b) return "a condition";
    if ("divider" in b) return "a divider";
    return "a block";
  });
  return listOf(said);
}

// ── lenses as a change sees them ─────────────────────────────────────────────

/** The app's views a document says (`views.items`, format 2). */
function itemsIn(doc: Doc): Doc[] {
  const items = isObject(doc["views"]) ? (doc["views"] as Doc)["items"] : undefined;
  return Array.isArray(items) ? (items as unknown[]).filter(isObject) as Doc[] : [];
}
/** Whether a view is a kind's list. */
const isListView = (item: Doc): boolean => isObject(item) && item["draws"] === "list";
/** Whether a view is drawn by a lens: not a kind's list, nor a host's view. */
const isLensView = (item: Doc): boolean => isObject(item) && typeof item["draws"] === "string" && item["draws"] !== "list" && !item["draws"].startsWith("view:");
/** What draws a view (`draws`), or a lens with no place (`name`). */
const drawsOf = (lens: Doc): string => String(lens["draws"] ?? lens["name"] ?? "");
/** The kinds a view says it stands on (`of`). */
function ofKindsIn(lens: Doc): string[] {
  const of = lens["of"];
  return typeof of === "string" ? [of] : Array.isArray(of) ? of.filter((one): one is string => typeof one === "string") : [];
}

/** How a lens binds: a kind's fields to its roles, or kinds, relations and fields to its roles, or nothing. */
function lensBinds(lens: Doc): "fields" | "entities" | "nothing" {
  if (lens["binds"] === "fields" || lens["binds"] === "entities") return lens["binds"];
  const name = drawsOf(lens);
  return isShippedLens(name) ? SHIPPED_LENSES[name].binds : "fields";
}

/** The roles a lens cannot draw without: its own, or the shipped lens's. */
function requiredRoles(lens: Doc): readonly string[] {
  if (Array.isArray(lens["requiredRoles"])) return lens["requiredRoles"] as string[];
  const name = drawsOf(lens);
  return isShippedLens(name) ? SHIPPED_LENSES[name].requiredRoles : [];
}

/** For a lens that binds kinds: the kind a role's field is read from — the kind its `on` role binds, else the first kind bound. */
function roleKind(bindings: Record<string, unknown>, role: string): string | undefined {
  const b = bindings[role];
  if (isObject(b) && typeof b["kind"] === "string") return b["kind"];
  const on = isObject(b) && typeof b["on"] === "string" ? bindings[b["on"]] : undefined;
  if (isObject(on) && typeof on["kind"] === "string") return on["kind"];
  const first = Object.values(bindings).find((x) => isObject(x) && typeof x["kind"] === "string") as Record<string, unknown> | undefined;
  return first?.["kind"] as string | undefined;
}

/** Whether a lens stands on a kind: its `on`, a kind it binds fields of, or a kind a role binds. */
function lensStandsOn(lens: Doc, kind: string): boolean {
  if (ofKindsIn(lens).includes(kind)) return true;
  const bindings = lens["bindings"];
  if (!isObject(bindings)) return false;
  if (lensBinds(lens) === "entities") return Object.values(bindings).some((b) => isObject(b) && b["kind"] === kind);
  return isObject(bindings[kind]);
}

/** Whether `pages.first` names this lens: by its title, or by its address word. */
const namesLens = (first: unknown, title: string): boolean => typeof first === "string" && (first.trim() === title || placeSlug(first) === placeSlug(title));

/**
 * A rename, wherever a lens says the name: the kind it stands `on`, the
 * kinds and fields its bindings name, the plain words its options give
 * (a coverage's `rowGroup`, a board's `fillFrom`), and every expression and
 * template of a blocks lens — through the parser, as everywhere else.
 */
function rewriteLens(doc: Doc, lens: Doc, r: Rename): void {
  if (r.t === "kind" && lens["of"] === r.from) lens["of"] = r.to;
  if (r.t === "kind" && Array.isArray(lens["of"])) lens["of"] = lens["of"].map((kind: unknown) => (kind === r.from ? r.to : kind));
  const bindings = lens["bindings"];
  if (isObject(bindings)) {
    if (lensBinds(lens) === "entities") {
      // Which kind each role's field is read from, before the change moves anything.
      const kindOf = new Map(Object.keys(bindings).map((role) => [role, roleKind(bindings, role)]));
      for (const [role, b] of Object.entries(bindings)) {
        if (!isObject(b)) continue;
        if (r.t === "kind" && b["kind"] === r.from) b["kind"] = r.to;
        if (r.t === "edge" && b["edge"] === r.from) b["edge"] = r.to;
        if (r.t === "edge" && Array.isArray(b["path"])) b["path"] = b["path"].map((step: unknown) => (step === r.from ? r.to : step));
        if (r.t === "field" && b["field"] === r.from && kindOf.get(role) === r.kind) b["field"] = r.to;
      }
    } else {
      if (r.t === "kind" && r.from in bindings) lens["bindings"] = Object.fromEntries(Object.entries(bindings).map(([k, v]) => [k === r.from ? r.to : k, v]));
      if (r.t === "field" && isObject(bindings[r.kind])) {
        const b = bindings[r.kind] as Record<string, unknown>;
        for (const [k, v] of Object.entries(b)) if (v === r.from) b[k] = r.to;
      }
    }
  }
  const options = lens["options"];
  if (isObject(options)) {
    for (const [key, value] of Object.entries(options)) {
      if (key === "blocks" && Array.isArray(value)) options["blocks"] = mapBlocks(value, (b) => rewriteBlock(doc, b, NONE, r, null));
      // What Find looks in and the chips filter by follow a field or relation by its new name.
      else if (Array.isArray(value) && (key === "search" || key === "filters") && (r.t !== "field" || lensStandsOn(lens, r.kind))) options[key] = value.map((one) => (one === r.from ? r.to : typeof one === "string" && one.startsWith(`${r.from}.`) ? `${r.to}${one.slice(r.from.length)}` : one));
      else if (value === r.from && (r.t !== "field" || lensStandsOn(lens, r.kind))) options[key] = r.to;
    }
  }
}

/** The kinds a list block's records are, read from its source before the change: what its sort key and group are read from. */
function listMembers(doc: Doc, source: unknown, ctx: Kinds): Kinds {
  if (typeof source !== "string") return NONE;
  try {
    return kindsOf(doc, parseExpr(source), ctx);
  } catch (err) {
    if (err instanceof ExprSyntaxError) return NONE;
    throw err;
  }
}

/** A list's sort (`"net"`, or `{ by, direction }`) and group (`"type"`, or `{ by, headings }`): the key each names, read per member. */
const keyOf = (v: unknown): string | undefined => (typeof v === "string" ? v : isObject(v) && typeof v["by"] === "string" ? v["by"] : undefined);
const withKey = (v: unknown, key: string): unknown => (typeof v === "string" ? key : { ...(v as Record<string, unknown>), by: key });

/**
 * One block with a rename applied wherever it names: templates (a title, a
 * text, a badge, a headline), expressions (a figure, a tone, a condition, a
 * progress), a list's source, and its sort key and group — read from the
 * records the list lists, not the record the view is about — and a field
 * block's field. `kind` is the kind the blocks are about; null for the home
 * and a blocks lens.
 */
function rewriteBlock(doc: Doc, b: Record<string, unknown>, ctx: Kinds, r: Rename, kind: string | null): Record<string, unknown> {
  const next = { ...b };
  for (const key of ["title", "text", "badge", "headline"]) if (typeof next[key] === "string") next[key] = rewriteTemplate(doc, next[key] as string, ctx, r);
  if (typeof next["figure"] === "string") next["figure"] = rewriteExpr(doc, next["figure"], ctx, r);
  // A figure's and a meter's label is a template (FR-99); a field's is words.
  if ((typeof next["figure"] === "string" || "progress" in next) && typeof next["label"] === "string") next["label"] = rewriteTemplate(doc, next["label"], ctx, r);
  if (typeof next["list"] === "string") {
    const members = listMembers(doc, next["list"], ctx);
    next["list"] = rewriteExpr(doc, next["list"], ctx, r);
    const sort = keyOf(next["sort"]);
    if (sort !== undefined) next["sort"] = withKey(next["sort"], rewriteExpr(doc, sort, members, r));
    const group = keyOf(next["group"]);
    if (group !== undefined) next["group"] = withKey(next["group"], renamer(doc, r)({ role: "field", kinds: members, name: group }));
  }
  if (isObject(next["tone"]) && typeof next["tone"]["expr"] === "string") next["tone"] = { expr: rewriteExpr(doc, next["tone"]["expr"], ctx, r) };
  if (typeof next["when"] === "string") next["when"] = rewriteExpr(doc, next["when"], ctx, r);
  if (isObject(next["progress"])) {
    const p = { ...(next["progress"] as Record<string, unknown>) };
    for (const k of ["value", "max"]) if (typeof p[k] === "string") p[k] = rewriteExpr(doc, p[k] as string, ctx, r);
    next["progress"] = p;
  }
  if (r.t === "field" && r.kind === kind && next["field"] === r.from) next["field"] = r.to;
  return next;
}

/**
 * One block, with what a removal takes from it: the block goes when what it
 * shows cannot be shown (its template, its figure, its list's records, its
 * condition names the thing); a list keeps its records and loses only an
 * order or a grouping by a field that is gone.
 */
function pruneBlock(doc: Doc, b: Record<string, unknown>, ctx: Kinds, r: Rename, kind: string | null): Record<string, unknown> | null {
  if (r.t === "field" && r.kind === kind && b["field"] === r.from) return null;
  for (const key of ["title", "text", "badge", "headline"]) if (typeof b[key] === "string" && templateMentions(doc, b[key] as string, ctx, r)) return null;
  if (typeof b["figure"] === "string" && exprMentions(doc, b["figure"], ctx, r)) return null;
  if (isObject(b["tone"]) && exprMentions(doc, b["tone"]["expr"] as string, ctx, r)) return null;
  if (typeof b["when"] === "string" && exprMentions(doc, b["when"], ctx, r)) return null;
  if (isObject(b["progress"])) for (const k of ["value", "max"]) if (exprMentions(doc, (b["progress"] as Record<string, string>)[k], ctx, r)) return null;
  // A label that says what is gone goes; the figure or meter stays (FR-99).
  if ((typeof b["figure"] === "string" || "progress" in b) && typeof b["label"] === "string" && templateMentions(doc, b["label"], ctx, r)) {
    const { label: _gone, ...kept } = b;
    return kept;
  }
  if (typeof b["list"] === "string") {
    if (exprMentions(doc, b["list"], ctx, r)) return null;
    const members = listMembers(doc, b["list"], ctx);
    const next = { ...b };
    const sort = keyOf(b["sort"]);
    if (sort !== undefined && exprMentions(doc, sort, members, r)) delete next["sort"];
    const group = keyOf(b["group"]);
    if (group !== undefined && renamer(doc, r)({ role: "field", kinds: members, name: group }) !== group) delete next["group"];
    return next;
  }
  return b;
}

/**
 * Apply structural edits to a document, in order. Returns the new document and what
 * each edit did in words — or, when an edit cannot apply, the findings (paths
 * `edits.<i>.…`) and no document. The result is NOT compiled here: the caller
 * previews it like any other proposed document.
 */
export function editDocument(document: GraviewDocument, edits: readonly unknown[], options: EditOptions = {}): EditOutcome {
  if (!Array.isArray(edits)) return { ok: false, findings: [error("edit", "edits", "edits are a list, like [{\"op\": \"add-field\", …}]")] };
  if (edits.length > MAX_EDITS) return { ok: false, findings: [error("edit", "edits", `at most ${MAX_EDITS} edits at once`)] };
  // Edited as this build spells it and in its format, so what the edit writes says each key's current name (FR-134) and the app's views as one list (format 2).
  const up = upgradeDocument(document);
  const current = up.document as GraviewDocument;
  const upgraded = up.from !== undefined ? { upgraded: up.from } : {};
  // "visitor" declared among the roles is read as none, and the next document written says so (Graview HQ feature:f-visitor-grant-is-not-a-role).
  const undeclaredSaid = up.undeclared?.length ? [VISITOR_UNDECLARED] : [];
  const movedSaid = [...undeclaredSaid, ...(up.from !== undefined ? [`The app is written in format ${FORMAT_VERSION} now (it was in format ${up.from}): its lists and its lenses are one list of views, views.items, each at the address it had.`, ...(up.folded ?? []).map((fold) => `"${fold.title}" only listed every ${fold.kind}, so it is the list of ${pluralWords(current, fold.kind)} now (${fold.into})${fold.titled ? ", under its title" : `, which keeps its own title`}${fold.lands ? "; its old address still lands there" : "; its old address was another view's already, so it no longer lands there"}.`)] : [])];
  // No edits is no change: the document as it was, in the current spelling and format, and nothing else said.
  if (edits.length === 0) return { ok: true, document: plainData(clone(current)), said: movedSaid, fills: [], ...upgraded };
  // Its tables of names hold only what it declares, as a compile reads them: an edit naming `constructor` finds that kind or none.
  const editor = new Editor(namedByName(clone(current)), current, options);
  editor.said.push(...movedSaid);
  edits.forEach((raw, i) => {
    if (editor.findings.length > 0) return;
    if (!isObject(raw)) return editor.findings.push(error("edit", `edits.${i}`, 'an edit is an object like {"op": "add-field", "kind": "vendor", "field": "deposit", "type": "number"}'));
    editor.apply(i, raw);
    editor.sayExceptsDropped();
    // A table this edit made or replaced is read by name too, by the edits after it.
    keepNamesByName(editor.doc);
  });
  if (editor.findings.length > 0) return { ok: false, findings: editor.findings };
  // Each part of the change beyond the seat it is made by: who may see, do or run what, and each workflow it could not set.
  if (options.by) {
    const beyond = [...changeBeyondItsMaker(current as Doc, editor.doc, options.by), ...fillsBeyondItsMaker(current as Doc, editor.doc, options.by, editor.fills)];
    if (beyond.length > 0) return { ok: false, findings: beyond.map((one) => error(one.code, one.path, one.why, one.code === "workflow-beyond-its-setter" ? "Leave what it runs as it is, or have somebody who may set the workflow make the change." : "Leave it as it is, or have the app's owner make the change.")) };
  }
  // A device's screens follow a place renamed, and leave with one taken away (Roadmap f-device-nav-bar).
  editor.followScreens(current);
  /*
   * WHAT THE PEOPLE AND THE POLICY MAKE TOGETHER, judged once the change is
   * whole (FR-170): moving the people from one kind to another is two edits,
   * and the first alone leaves a sight reading nobody. What the change made
   * wrong is refused at its last such edit; what was wrong before is not
   * this change's to answer for.
   */
  if (editor.lastPolicyEdit >= 0) {
    const at = `edits.${editor.lastPolicyEdit}`;
    const before = new Set(peopleProblems(current, at).map((finding) => finding.message));
    const made = peopleProblems(editor.doc, at).filter((finding) => !before.has(finding.message));
    if (made.length > 0) return { ok: false, findings: made };
  }
  /*
   * THE TOOL INTERFACE MOVED, AND SAYS SO (FR-34). A derived act is named for
   * its kind and asks for its fields by name, so a rename changes what an
   * agent calls; a conversation that listed the tools before sends what is
   * no longer there.
   */
  if (editor.toolsMoved.size > 0) {
    editor.said.push(`The tools an agent is offered change: ${listOf([...editor.toolsMoved])}. A conversation that listed them before should list them again.`);
  }
  if (editor.lastPolicyEdit >= 0) {
    const named = rolesStillNamed(current as Doc, editor.doc, options.views ?? [], `edits.${editor.lastPolicyEdit}`);
    if (named.length > 0) return { ok: false, findings: named };
  }
  // What the change does to who sees what that nobody asked for, said before it applies (Graview HQ feature:f-sights-sharp-edges).
  const notices: ChangeNotice[] = [...(editor.lastPolicyEdit >= 0 ? sightNotices(current, editor.doc as GraviewDocument) : []), ...editor.unnamedNewKinds()];
  const noticed = () => (notices.length > 0 ? { notices } : {});
  if (!options.views) {
    editor.said.push(...notices.map((one) => `${one.message} ${one.fix}`));
    return { ok: true, document: plainData(editor.doc as GraviewDocument), said: editor.said, fills: editor.fills, ...upgraded, ...noticed() };
  }
  /*
   * THE KEPT VIEWS FOLLOW THE RENAME (HQ feature:f-rename-carries-kept-views).
   * A view's manifest names the kinds, relations, fields and acts it reads,
   * and a rename that left them behind left every such view no longer
   * fitting the app. Each is carried here, to be kept in the same change;
   * its script is the host's, so what it still says is said, never changed.
   */
  const views: HostView[] = [];
  const carried: CarriedView[] = [];
  const declaring = (relation: string): string[] => Object.entries(editor.doc.kinds as Record<string, Doc>).flatMap(([kind, spec]) => (spec.edges?.[relation] ? [kind] : []));
  for (const view of options.views) {
    const one = carryView(view, editor.moves, declaring);
    // A view renamed in the same change (`rename-view`) is handed back by the name the arrangement now says.
    const name = editor.viewNameNow(view.name);
    const manifest = name === view.name ? one.manifest : { ...one.manifest, name };
    views.push(manifest);
    if (one.moved.length === 0 && one.sourceNames.length === 0) continue;
    const { source: _source, ...was } = view;
    carried.push({ name: view.name, ...(view.title !== undefined ? { title: view.title } : {}), was, manifest, moved: one.moved, sourceNames: one.sourceNames });
    const called = `The view "${view.title ?? view.name}"`;
    if (one.moved.length > 0) editor.said.push(`${called} read ${listOf([...new Set(one.moved.map((move) => move.from))])}; its manifest now reads ${listOf([...new Set(one.moved.map((move) => move.to))])}.`);
    if (one.sourceNames.length > 0) editor.said.push(`${called}'s source still names ${listOf(one.sourceNames)}: change it there too, or the view reads nothing by ${one.sourceNames.length === 1 ? "that name" : "those names"}.`);
  }
  /*
   * WHAT A CHANGE TO WHO MAY DO AND SEE WHAT TAKES FROM THE VIEWS (Graview HQ
   * feature:f-places-and-views-by-role): each view, by name, that loses an
   * act it calls or a kind it reads for a role it is drawn for, said in the
   * preview rather than found when the view is drawn again.
   */
  let policyBreaks: readonly ViewPolicyLoss[] = [];
  if (editor.lastPolicyEdit >= 0 && views.length > 0) {
    const before = compileDocumentWithoutCheck(current);
    const after = compileDocumentWithoutCheck(editor.doc as GraviewDocument);
    if (before.ok && after.ok) {
      const breaks = viewsPolicyBreaks(before.app as never, after.app as never, views);
      editor.said.push(...breaks.said);
      policyBreaks = breaks.views;
      // A kept view that acts from its code, judged by the script the host handed (its manifest says the acts, not how it asks for them).
      notices.push(...viewActNotices(before.app as never, after.app as never, options.views));
    }
  }
  editor.said.push(...notices.map((one) => `${one.message} ${one.fix}`));
  return { ok: true, document: plainData(editor.doc as GraviewDocument), said: editor.said, fills: editor.fills, ...upgraded, views, carried, ...(policyBreaks.length > 0 ? { policyBreaks } : {}), ...noticed() };
}

/** A name a change moved: a kind, one kind's field, a relation (one name across the app), or an act. */
type Move =
  | { readonly t: "kind"; readonly from: string; readonly to: string }
  | { readonly t: "field"; readonly kind: string; readonly from: string; readonly to: string }
  | { readonly t: "edge"; readonly from: string; readonly to: string }
  | { readonly t: "act"; readonly from: string; readonly to: string };

/**
 * Whether a key of a view's `pictures` is one of its options rather than a
 * kind it chooses: as the guest reads it, `width`, `records`, `most` and
 * `thumb` are options unless they hold a field's name or a list of them.
 */
const pictureOption = (key: string, value: unknown): boolean => ["width", "records", "most", "thumb"].includes(key) && typeof value !== "string" && !Array.isArray(value);

/** Whether a script says a name whole, never as part of a longer one. */
function namedIn(source: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w$-])${escaped}(?![\\w$-])`).test(source);
}

/** What a name is, so a kind, a field, a relation and an act of one spelling are never one name. */
type NameSpace = "kind" | "edge" | "act" | `field:${string}`;

/** Names followed through a change, each from what it was first called to what it is called last; a name moved and moved back is none. */
class NetMoves {
  private readonly held: { readonly ns: NameSpace; readonly from: string; to: string }[] = [];
  move(ns: NameSpace, from: string, to: string) {
    const entry = this.held.find((one) => one.ns === ns && one.to === from);
    if (entry) entry.to = to;
    else this.held.push({ ns, from, to });
  }
  /** What a name called `now` was first called, in this name space. */
  firstOf(ns: NameSpace, now: string): string {
    return this.held.find((one) => one.ns === ns && one.to === now)?.from ?? now;
  }
  pairs(keep: (one: { readonly ns: NameSpace; readonly from: string; readonly to: string }) => boolean = () => true): { from: string; to: string }[] {
    return this.held.filter((one) => one.from !== one.to && keep(one)).map(({ from, to }) => ({ from, to }));
  }
}

/**
 * One kept view's manifest with each move applied, in order: the kind it is
 * attached to, the kinds and relations it reads, the fields files dropped on
 * it go in, the pictures it chooses and the acts it may ask for. Its other
 * keys stay as the host wrote them; its source is left out of the manifest.
 * What it read is said net — a name moved and moved back is not moved — and
 * its source is read for each old name the change reaches it with: what its
 * manifest named, a field of a kind it is handed, and a relation a kind it
 * is handed declares (`declaring`, over the document as the change leaves
 * it), named in its manifest or not, since most views read those only in
 * their script. A name it is never handed is not its to change, whatever
 * words its script says.
 */
function carryView(view: HostView, moves: readonly Move[], declaring: (relation: string) => readonly string[]): { manifest: HostView; moved: { from: string; to: string }[]; sourceNames: string[] } {
  const { source, ...rest } = view;
  const m: Doc = clone(rest);
  const read = new NetMoves();
  const reached = new NetMoves();
  // Every kind's names through the change, the view's or not: a field is followed by the kind it was first a field of.
  const kinds = new NetMoves();
  const swap = (list: readonly unknown[], from: string, to: string): unknown[] => list.map((x) => (x === from ? to : x));
  const handed = (): Set<string> => new Set([m.attach, ...(m.reads?.kinds ?? []), ...(m.accepts ?? []).map((accept: Doc) => accept.kind)]);
  for (const move of moves) {
    let hit = false;
    let ns: NameSpace = move.t === "field" ? `field:${kinds.firstOf("kind", move.kind)}` : move.t;
    if (move.t === "kind") {
      kinds.move("kind", move.from, move.to);
      if (m.attach === move.from) {
        m.attach = move.to;
        hit = true;
      }
      if (Array.isArray(m.reads?.kinds) && m.reads.kinds.includes(move.from)) {
        m.reads.kinds = swap(m.reads.kinds, move.from, move.to);
        hit = true;
      }
      // The fields it reads of a kind are that kind's under its new name (Graview HQ feature:f-view-declares-what-it-reads).
      if (isObject(m.reads?.fields) && Object.hasOwn(m.reads.fields, move.from)) {
        m.reads.fields = Object.fromEntries(Object.entries(m.reads.fields).map(([key, value]) => [key === move.from ? move.to : key, value]));
        hit = true;
      }
      for (const accept of m.accepts ?? [])
        if (accept.kind === move.from) {
          accept.kind = move.to;
          hit = true;
        }
      if (Array.isArray(m.pictures) && m.pictures.includes(move.from)) {
        m.pictures = swap(m.pictures, move.from, move.to);
        hit = true;
      } else if (isObject(m.pictures) && move.from in m.pictures && !pictureOption(move.from, m.pictures[move.from])) {
        m.pictures = Object.fromEntries(Object.entries(m.pictures).map(([key, value]) => [key === move.from ? move.to : key, value]));
        hit = true;
      }
    } else if (move.t === "field") {
      const pictured = isObject(m.pictures) && move.kind in m.pictures && !pictureOption(move.kind, m.pictures[move.kind]);
      if (handed().has(move.kind) || pictured) reached.move(ns, move.from, move.to);
      const listed = isObject(m.reads?.fields) && Object.hasOwn(m.reads.fields, move.kind) ? m.reads.fields[move.kind] : undefined;
      if (Array.isArray(listed) && listed.includes(move.from)) {
        m.reads.fields = { ...m.reads.fields, [move.kind]: swap(listed, move.from, move.to) };
        hit = true;
      }
      for (const accept of m.accepts ?? [])
        if (accept.kind === move.kind && accept.field === move.from) {
          accept.field = move.to;
          hit = true;
        }
      if (pictured) {
        const chosen = m.pictures[move.kind];
        if (chosen === move.from) {
          m.pictures[move.kind] = move.to;
          hit = true;
        } else if (Array.isArray(chosen) && chosen.includes(move.from)) {
          m.pictures[move.kind] = swap(chosen, move.from, move.to);
          hit = true;
        }
      }
    } else if (move.t === "edge") {
      // Which kinds declare it is judged once the change is whole, by the name it ends with.
      reached.move(ns, move.from, move.to);
      if (Array.isArray(m.reads?.edges) && m.reads.edges.includes(move.from)) {
        m.reads.edges = swap(m.reads.edges, move.from, move.to);
        hit = true;
      }
    } else if (Array.isArray(m.acts)) {
      ns = "act";
      m.acts = m.acts.map((act: unknown) => {
        if (act === move.from) {
          hit = true;
          return move.to;
        }
        if (isObject(act) && act["act"] === move.from) {
          hit = true;
          return { ...act, act: move.to };
        }
        return act;
      });
    }
    if (hit) read.move(ns, move.from, move.to);
  }
  const kindsNow = handed();
  const reaches = (one: { readonly ns: NameSpace; readonly to: string }) => one.ns !== "edge" || declaring(one.to).some((kind) => kindsNow.has(kind));
  const names = [...read.pairs(), ...reached.pairs(reaches)].map((pair) => pair.from);
  const sourceNames = typeof source === "string" ? [...new Set(names)].filter((from) => namedIn(source, from)) : [];
  return { manifest: m as HostView, moved: read.pairs(), sourceNames };
}

/** What a document's places are made of, as one string: its kinds and their words, its lenses, its jobs and its arrangement. */
function placesSaid(doc: Doc): string {
  return JSON.stringify([Object.entries(doc.kinds ?? {}).map(([kind, spec]) => [kind, (spec as Doc).plural ?? null, (spec as Doc).noun ?? null]), itemsIn(doc), (doc.purpose?.jobs ?? []).map((job: Doc) => [job.name, job.kind, job.roles ?? null]), doc.pages ?? null, Boolean(doc.views?.home)]);
}

/** What a declaration holds, enough for the rule language's name walk: each kind's fields, and where its relations go. */
export interface DeclaredKinds {
  readonly [kind: string]: { readonly fields: readonly string[]; readonly edges?: Readonly<Record<string, readonly string[] | "*">> };
}

/** A name that changes: a kind's field, an app-wide relation, or a kind. */
export type NameChange =
  | { readonly what: "field"; readonly kind: string; readonly from: string; readonly to: string }
  | { readonly what: "relation"; readonly from: string; readonly to: string }
  | { readonly what: "kind"; readonly from: string; readonly to: string };

/**
 * ONE RENAME, WHEREVER IT IS WRITTEN (FR-34). The walk `editDocument` renames
 * with — which kind each bare name reads from, a quoted word left alone,
 * another kind's field of the same name untouched — for a surface that holds
 * its own declaration, like the studio's. An expression comes back printed;
 * a template keeps the words around its braces.
 */
export function renameIn(kinds: DeclaredKinds, over: string | "graph", text: { readonly expression?: string; readonly template?: string }, change: NameChange): string | undefined {
  const doc: Doc = {
    kinds: Object.fromEntries(
      Object.entries(kinds).map(([kind, shape]) => [
        kind,
        {
          fields: Object.fromEntries(shape.fields.map((field) => [field, {}])),
          edges: Object.fromEntries(Object.entries(shape.edges ?? {}).map(([edge, to]) => [edge, { to }])),
        },
      ]),
    ),
  };
  const r: Rename = change.what === "field" ? { t: "field", kind: change.kind, from: change.from, to: change.to } : change.what === "relation" ? { t: "edge", from: change.from, to: change.to } : { t: "kind", from: change.from, to: change.to };
  const ctx: Kinds = over === "graph" ? NONE : new Set([over]);
  if (text.expression !== undefined) return rewriteExpr(doc, text.expression, ctx, r);
  if (text.template !== undefined) return rewriteTemplate(doc, text.template, ctx, r);
  return undefined;
}

/** A derived act of a renamed kind, renamed with it: `archive-task` becomes `archive-chore`. Any other act as it was. */
function renamedAct(act: string, from: string, to: string): string {
  const derived = derivedActOf(act);
  return derived && derived.kind === from ? `${derived.act}-${to}` : act;
}

/** A kind's fields that said this field or relation cites them say nothing now (Roadmap f-field-cites-marker): what goes, in words. */
function dropCitesOf(spec: Doc, kind: string, name: string): string[] {
  const gone: string[] = [];
  for (const [field, f] of Object.entries(spec.fields ?? {}) as [string, Doc][]) {
    if (f.cites !== name) continue;
    delete f.cites;
    gone.push(`${kind}'s ${field} citation`);
  }
  return gone;
}
