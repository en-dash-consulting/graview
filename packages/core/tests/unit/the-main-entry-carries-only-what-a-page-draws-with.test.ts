import { describe, expect, it } from "vitest";
import * as appAddress from "../../src/app-address.js";
import * as arrange from "../../src/arrange.js";
import * as binding from "../../src/binding.js";
import * as blocks from "../../src/blocks.js";
import * as catalog from "../../src/catalog.js";
import * as city from "../../src/city.js";
import * as css from "../../src/css.js";
import * as csv from "../../src/csv.js";
import * as shown from "../../src/shown.js";
import * as kindPages from "../../src/kind-pages.js";
import * as revisions from "../../src/revisions.js";
import * as check from "../../src/check.js";
import * as compose from "../../src/compose.js";
import * as composer from "../../src/composer.js";
import * as describePlaces from "../../src/describe.js";
import * as document from "../../src/document/index.js";
import * as figures from "../../src/figures.js";
import * as fieldSight from "../../src/field-sight.js";
import * as forms from "../../src/forms.js";
import * as friction from "../../src/friction.js";
import * as head from "../../src/head.js";
import * as host from "../../src/host.js";
import * as recordBoxes from "../../src/record-boxes.js";
import * as history from "../../src/history.js";
import * as jobs from "../../src/jobs.js";
import * as devices from "../../src/devices.js";
import * as findable from "../../src/findable.js";
import * as rooms from "../../src/rooms.js";
import * as workflows from "../../src/workflows.js";
import * as learn from "../../src/learn.js";
import * as limits from "../../src/limits.js";
import * as told from "../../src/told.js";
import * as past from "../../src/past.js";
import * as importing from "../../src/import/index.js";
import * as jsonSchema from "../../src/json-schema.js";
import * as main from "../../src/index.js";
import * as provenance from "../../src/provenance.js";
import * as linked from "../../src/linked.js";
import * as scene from "../../src/scene.js";
import * as search from "../../src/search.js";
import * as seat from "../../src/seat.js";
import * as declarationSeen from "../../src/declaration-seen.js";
import * as subscriptions from "../../src/subscriptions.js";
import * as words from "../../src/words.js";
import * as markdown from "../../src/markdown.js";
import * as navigate from "../../src/navigate.js";
import * as tidying from "../../src/tidying.js";
import * as viewHost from "../../src/view-host.js";
import * as count from "../../src/count.js";
import * as storage from "../../src/storage/index.js";
import * as storageConformance from "../../src/storage/conformance.js";
import * as storageWindows from "../../src/storage/windows.js";
import * as storageHistory from "../../src/storage/history.js";
import * as storagePreview from "../../src/storage/preview.js";
import * as storageSuggestions from "../../src/storage/suggestions.js";
import * as storageFill from "../../src/storage/fill.js";
import * as storageTrim from "../../src/storage/trim.js";
import * as storageMigrate from "../../src/storage/migrate.js";
import * as storageRebuild from "../../src/storage/rebuild.js";
import * as storageArranged from "../../src/storage/arranged.js";
import * as storageUniqueWithin from "../../src/storage/unique-within.js";

/*
 * THE MAIN ENTRY CARRIES ONLY WHAT A PAGE DRAWS WITH. A hosted page imports
 * `@graview/core` and `@graview/core/document` up front, and a bundler
 * places a whole module in every chunk that can reach it — so a name a
 * barrel re-exports rides in the page's first chunk as soon as any lazily
 * fetched face uses it, though the page never calls it before a reader acts.
 * What only a fetched face, an agent's seat or the checker uses lives on a
 * subpath named for what it holds, and this list keeps it there: a name
 * that drifts back to a barrel is a name every hosted page pays for again.
 */
const OFF_THE_PAGE = {
  "@graview/core/arrange": { from: arrange, names: ["admitArrangement", "arrange", "arrangeable", "arrangeAllows", "asksForThePast", "bucketStart", "conditionHolds", "edgesOf", "formatArrangement", "matches", "NO_ARRANGEMENT", "parseArrangement", "throughEdges", "kindListFindings", "listFieldsOf", "listGroup", "listOpening", "listSort", "orderListGroups", "withWorkedOut"] },
  // Roadmap f-view-export-csv: a kind's list as its page shows it, which "Export CSV" writes — the list page's alone.
  "@graview/core/shown": { from: shown, names: ["shownList"] },
  // Graview HQ feature:f-page-opens-on-windows: a kind read a page at a time as the seat sees it — `useKind`'s and a worker view's host's, fetched with them.
  "@graview/core/kind-pages": { from: kindPages, names: ["countKind", "judgeKindAsk", "kindsKeptFromSeat", "orderedKind", "pageOf", "readKind", "WINDOW_PAGE_MOST"] },
  // Roadmap f-view-export-csv: a place's list written as a spreadsheet, fetched when somebody presses "Export CSV".
  "@graview/core/csv": { from: csv, names: ["CSV_BOM", "csvCell", "csvFileName", "csvSafe", "listCsv", "listCsvRows", "saveShownList", "saveShownListWhole", "switchExport", "toCsv"] },
  // Roadmap f-revisions-say-what-broke: what a revised view, a picture or an act broke, said with the change — a host's, on no page.
  "@graview/core/revisions": { from: revisions, names: ["beyondAsked", "compareViewRevision", "datesPinned", "MEASURE_PICTURED_PAGE", "namesInSelector", "picturedCoverage", "placesTouched", "problemsMade", "sectionsOfDrawing", "selectorsOfStylesheet", "stringsOfSource", "viewProblemKey", "viewsPolicyBreaks", "viewsRefusedByPolicy"] },
  // Roadmap f-app-wide-view-theme: the one CSS sanitizer — the guest host's as it first draws on the open kit, and the checker's for a document's `brand.views.css`.
  "@graview/core/css": { from: css, names: ["brandFamilies", "CSS_AT_RULES", "CSS_DRAWN_AS", "CSS_FRAGMENT_PROPERTIES", "CSS_FUNCTIONS", "CSS_KEYWORD_PROPERTIES", "CSS_PREFIXED_SELECTORS", "CSS_PROPERTIES", "CSS_REFUSED_SELECTORS", "OPEN_MAX_STYLESHEET", "sanitizeDeclarations", "sanitizeStylesheet", "sanitizeStylesheets", "sanitizeValue", "serializeIdent", "serializeString", "serializeValues", "tokenize", "isFontType", "VIEW_FACE_DESCRIPTORS", "VIEW_FACE_MOST_BYTES", "VIEW_FACES_MOST", "VIEW_FACES_MOST_BYTES", "viewFaceRefusedWords", "facesRenamed", "VIEW_SHEETS_MOST", "viewFaceFamily", "VIEW_FONTS_MOST", "VIEW_FONTS_NOT_NAMED", "VIEW_FONT_MOST_BYTES", "viewFontProblem", "viewFontSource"] },
  // Roadmap f-navigate-filters: where a view's navigate goes, as an address — the worker view's host and the routed face's alone.
  "@graview/core/navigate": { from: navigate, names: ["narrowedPath", "sectionSlug", "placeNamesFrom", "placeNamesOf"] },
  // Roadmap f-app-icons-home-screen: an app on a home screen — its head tags, its manifest and the files a host serves; a face's theme-color.
  // Graview HQ feature:f-one-face-lines-from-frame-views: where a view drawn where the page cannot read shows its records — the one face's and a guest host's, fetched with them.
  "@graview/core/record-boxes": { from: recordBoxes, names: ["holdRecordBoxes", "judgeRecordBoxes", "judgeRecordIds", "MOST_RECORD_BOXES", "RECORD_BOXES", "RECORD_BOXES_ATTRIBUTE", "RECORD_BOXES_MOVED", "recordBoxAt", "recordBoxesMoved", "recordBoxesOf"] },
  // Graview HQ feature:f-app-declares-its-address (FR-243): an app's claimed address read, written and tidied — the checker's, `graview create`'s and a hub's.
  "@graview/core/app-address": { from: appAddress, names: ["ADDRESS_PART", "ADDRESS_PART_MOST", "addressPart", "DECLARED_ADDRESS", "formatAppAddress", "isDeclaredAddress", "normalizeAppAddress", "parseAppAddress"] },
  // Graview HQ feature:f-limits-as-data: an app's limits as data, a host's tier over the defaults, the refusal of a change over them and what the app holds against them — loaded by a host that holds a store to them (ship's server does), and on no page: the store carries only the shape, `DEFAULT_LIMITS` and the hooks it fills.
  "@graview/core/limits": { from: limits, names: ["bytesWords", "DEFAULT_LIMITS", "HISTORY_SAID_FROM", "historyWords", "holdToLimits", "isHeldToLimits", "jsonBytes", "LimitError", "limitsHeldBy", "limitsOf", "limitsUsage", "usageWords"] },
  "@graview/core/head": { from: head, names: ["headHtml", "homeScreenOf", "MANIFEST_PATH", "themeColorsOf"] },
  // Roadmap f-playback: the timeline around the past, fetched with it when somebody opens the past.
  // Graview HQ feature:f-change-toast-view-and-undo: a change said as a statement about its record, fetched with the way back after an act.
  "@graview/core/history": { from: history, names: ["CHANGE_LINE_MAX", "changeLine", "changeStatement", "changeWords", "namesById", "sayableAsSaid", "tickDetails", "declarationSentence", "digestWords", "foldDigests", "typedRowWords", "historyInWords", "makerOf", "makerWords", "restoreBatches", "ticksOf", "typedCounts", "typedRun", "typedSpans", "typingSentence", "typingWords", "unpublished"] },
  // Roadmap f-playback: the past itself — the fold, its kept points and the store it makes — fetched by the provider when somebody first asks to see it.
  "@graview/core/past": { from: past, names: ["askArchived", "askDeclaration", "declarationAt", "keptOf", "pastAt", "pastOf", "seqAt"] },
  "@graview/core/provenance": { from: provenance, names: ["isProvisional", "lineageWords", "linkKey", "linkProvenance", "linkProvenances", "provenanceWords", "provisionalLinks"] },
  // FR-171: another app's records, read as the viewer — the in-memory host, a page's reads, a far change kept in the history;
  // and a host's own (HQ feature:f-universe-host-per-writer-links): the apps a store links and who wrote each link, and a link check awaited;
  // and a far act's door (HQ feature:f-far-act-made-once-everywhere): the batch a change from another app is kept in, and what its key made.
  "@graview/core/linked": { from: linked, names: ["applyChecked", "askLinks", "checksLinks", "FAR_BATCH", "farMade", "findLinkedRecords", "HOST_LINKS_JUDGED_ELSEWHERE", "isFarBatch", "linkWriterOf", "linkedAppsOf", "linkedChange", "linkedRecordsOver", "linkedRelationWords", "linksTheHost", "readLinkedRecord", "recordLinkedChange", "recordsLinking", "refuseHostLinksJudgedElsewhere", "walkLinkedRecord", "watchLinkedApps"] },
  "@graview/core/blocks": { from: blocks, names: ["compileBlocks", "homeSaysTheLine", "fieldSpecsOf", "isTallBlock", "resolveBlocks", "safeHref", "sayNumber", "whatBlocksSay", "blocksName", "computedNames", "computedValues", "withComputed", "computedReach", "computedSays", "factNames", "factValues", "blockContextFor", "CARD_BUDGET", "PAGE_BUDGET", "fieldSpecOf", "fileFieldsOf", "fileWords", "firstPicture", "sizeWords", "typeWords", "videoClock", "openingSaid", "saysCount"] },
  // Graview HQ feature:f-0-4-19-saves-room-first: what a host judges a drawn view by — the relations it is never handed, whether its code asks for acts, whether every member sees everything whole, who made each record, a roles list's faults — the guest host's, the checker's and a headless run's, on no first chunk.
  // HQ feature:f-sighted-count: how many records of a kind a seat sees — a counting face's and a host's, on an entry holding nothing else.
  "@graview/core/count": { from: count, names: ["COUNT_BUDGET", "countedSeen", "countSeen", "readSeen", "seenCountSaid"] },
  "@graview/core/view-host": { from: viewHost, names: ["actsFromCode", "declaredRolesOf", "everyKindSeenWhole", "farKindKey", "farKindsRefused", "madeByFor", "rolesListFindings", "unhandedEdgeProblems", "unhandedEdges"] },
  "@graview/core/field-sight": { from: fieldSight, names: ["fieldsKept", "keptFrom", "ownServedTo", "partialKinds", "withoutKeptFields"] },
  "@graview/core/forms": { from: forms, names: ["askedFormFields", "changedArgs", "editStart", "formArgs", "formComplete", "formField", "formFields", "undecidableArguments", "VISITOR_ROLE", "formReceived", "formVisitor", "pickersIn", "visitorForm", "visitorSeesKind", "visitorFormCall", "runVisitorForm", "MOST_FORM_BYTES", "keptArguments"] },
  "@graview/core/import": { from: importing, names: ["coerceCell", "ImportMappingError", "importRows", "parseCsv", "previewImport", "proposeMapping", "readBoolean", "readDateTime", "readDay", "readNumber", "readOption"] },
  // Roadmap f-device-nav-bar: the screens a device offers, read by the e-ink render, the checker and the edits — on no page.
  // Graview HQ feature:f-chat-rooms: an app's rooms read (and, feature:f-mention-any-marked-kind-and-act-as, whom a mention reaches and who acts as a persona) — what was said, what is unread, whom it mentions — and the support thread's transport; fetched by a page that draws a room.
  "@graview/core/rooms": { from: rooms, names: ["AI_ROOM_ACTS", "aiRoomActs", "allMessages", "answersRequests", "ANY_RECORD", "appRoomFindings", "appRooms", "askerSeenAs", "ASKS_ROOM", "COMMENTS_ROOM", "conversationsOf", "declaresPeople", "DESIGN_ROOM", "documentRoomFindings", "EDIT_MESSAGE", "editorRolesOf", "EVERYONE_ROOM", "foldedAppOfSchema", "foldRooms", "FRAMEWORK_ACT_PREFIX", "FRAMEWORK_ROOMS", "frameworkRoomSights", "frameworkRoomTitle", "guessIntent", "hasRooms", "INTENT_LABELS", "intentFor", "INTENTS", "isFrameworkActName", "isFrameworkRoom", "isIntent", "isKeptTalk", "isPlaceless", "isRoomsOwn", "KEEP_AI_TURN", "KEPT_TALK_TAKEN", "keptTalkIn", "LONGEST_MESSAGE", "LONGEST_ROOM_TITLE", "mayAttachPictures", "mayEdit", "mayPostIn", "mayReadAiTurn", "mayReadRoom", "mayRemove", "mayResolve", "isResolved", "RESOLVE_THREAD", "REOPEN_THREAD", "THREAD_ACTS", "mayReadToOwners", "mayReadShared", "isVisitorPrincipal", "talksAsVisitor", "talkSeenBy", "memorySupport", "mentionablesOf", "mentionsIn", "mentionsOnIn", "MESSAGE_KIND", "messageGist", "messageKind", "messagesIn", "MOST_PICTURES", "MOST_ROOMS", "OWNER_ROLE", "ownerRolesOf", "OWNERS_ROOM", "POST_MESSAGE", "readUpToOf", "REMOVE_MESSAGE", "ROOM_ACTS", "roomActs", "roomFindings", "roomKey", "ROOMS_GRANT", "ROOMS_READ_STATE", "roomsFolded", "roomSights", "roomsOf", "roomsPolicy", "roomWords", "roomWorldOfApp", "SET_MESSAGE_INTENT", "SET_REQUEST_STATUS", "HIDE_MESSAGE", "REQUEST_STATUSES", "REQUEST_STATUS_LABELS", "SETTLE_AI_TURN", "SHARE_CONVERSATION", "SIGN_IN_TO_ASK", "STANDARD_ROOMS", "SUPPORT_CONTEXT_FRICTION", "supportContextOf", "talkAbout", "talkOptionsOf", "talkRooms", "talkSeatOf", "threadKey", "threadOf", "threadRootOf", "threadsIn", "threadsOf", "threadsTouching", "threadTouchpoints", "touchesIn", "touchpointsOf", "unfoldedApp", "unreadFor", "withoutTalk", "withRooms", "ACT_AS", "appMentionFindings", "CLAIM_MINUTES", "DEFAULT_MENTION_RESOLVERS", "documentMentionFindings", "holderOf", "isPersonaKind", "LINKED_PEOPLE_RESOLVER", "LONGEST_CLAIM_MINUTES", "mentionFindings", "mentionResolversOf", "ownersOf", "PEOPLE_RESOLVER", "PERSONA_ACTS", "PERSONA_HELD_FIELDS", "PERSONA_OWNER", "PERSONA_RESOLVER", "PERSONA_RULES", "loadPersonas", "personaActs", "personaKindsOf", "reachedBy", "reaches", "registerMentionResolver", "STOP_ACTING_AS", "whomMentionReaches", "ARCHIVE_THREAD", "UNARCHIVE_THREAD", "isThreadArchived", "isSetAside", "speakerOf", "linkSeatsOf", "READ_BY_LINK", "readByLink"] },
  "@graview/core/devices": { from: devices, names: ["deviceScreensOf", "screenPlaceOf", "screenPlacesNamed", "screenGo", "deviceFindings", "documentDeviceFindings", "screenWords", "JOB_SCREEN_PREFIX", "LONGEST_SCREEN_LABEL", "MOST_DEVICE_SCREENS", "screenLabelWidth", "shortScreenLabel"] },
  // Graview HQ feature:f-app-found-by-search-and-ai: what each kind fills in schema.org's words and the checker's words for `findable` — the checker's and the found outputs', on no page.
  "@graview/core/findable": { from: findable, names: ["documentFindableFindings", "fillableNames", "FINDABLE_PROPERTIES", "FINDABLE_TYPES", "findableFieldsOf", "findableFindings", "findableOfApp", "findableShapeFindings", "PLAIN_PROPERTIES", "RELATION_PROPERTIES"] },
  "@graview/core/describe": { from: describePlaces, names: ["columnActs", "columnChoices", "columnMoves", "columnOf", "columnReach", "columnSteps", "describePlace", "geoOf", "mapPointOf", "placeText", "resolveFor", "shadowedPageSlots", "statusColumns"] },
  "@graview/core/check": { from: check, names: ["actsFromFrame", "arrangementFindings", "checkApp", "formatFindings", "facesNotLentToFrames", "frameFaceFix", "frameFaceNotLentSentence", "compileDocument", "instantiateTemplate", "templateFindings", "describeApp", "generateAgentsMd", "generateLlmsTxt", "clockReaders", "designFindings", "citesOf", "seedLinks", "uncitedIn", "uncitedValues", "placeRolesFindings", "personalLinks", "personalLinkRefusal", "personalLinkSentence"] },
  "@graview/core/scene": { from: scene, names: ["BLOCK", "cityExtent", "cityMap", "districtBlocks", "districtLanes", "districtState", "heightOf", "MAX_SIDE", "plotsOverlap", "roadsOf", "sharedEdges", "sideFor", "TIER_HEIGHT", "TILTED", "toIso", "TOP_DOWN", "villageCap", "villageOf", "sceneDistricts", "sceneThumbnail", "agoWords", "lastRunWords", "runCount", "workflowSpots", "workflowsOnTheMap"] },
  // The map alone, laid out before the scene draws; what stands on the ground is /scene's, fetched with the ground.
  "@graview/core/city": { from: city, names: ["BLOCK", "cityExtent", "cityMap", "districtState", "MAX_SIDE", "PITCH", "plotsOverlap", "sharedEdges", "sideFor", "TILTED", "toIso", "TOP_DOWN"] },
  "@graview/core/figures": { from: figures, names: ["FIGURES", "FIGURE_NAMES", "figureBrief", "figureFaults", "figureSvg"] },
  "@graview/core/json-schema": { from: jsonSchema, names: ["argumentsNeverShown", "mutationToolSchema", "nodeJsonSchema", "schemaJson", "toJsonSchema"] },
  // FR-179: the matcher, a record and an argument said in words, and what the seat and the seeding read.
  "@graview/core/search": { from: search, names: ["MATCHED_MOST", "NEAR_BELOW", "PORT_SEARCH", "actsOn", "conditionWords", "describeSearched", "fold", "fragmentOf", "matchNode", "parseQuery", "search", "searchableFields", "slipsBetween", "squeeze", "stemOf", "strengthOf", "touchWeights"] },
  "@graview/core/words": { from: words, names: ["argShape", "arrivingWords", "argumentWords", "describeArg", "describeNode", "excerptOf", "failureWords", "isLongText", "isMarkdownField", "pageSections", "readableFields", "repeatAsRead", "repeatingDateAsRead", "tellApart", "viaSaid", "fieldSays", "mapsHref", "parseDuration", "sayDuration", "sayPhone", "telHref", "typedHref", "typedWords", "typedFieldOf", "parseTimeOfDay", "edgeWords", "valueWords", "amountBox", "amountInBox", "readAmount", "endAfterStartMoved", "namesInstant", "readPartialDay", "readWhenTyped", "startAndEndOf", "storedOfWall", "wallNow", "wallOfStored", "zoneSaid", "capitalize", "lowerFirst", "keptInStepWith", "CHANGED", "changedOnce", "changedWords", "whoIn", "changeInOneLine", "coverageUnlinkedWords"] },
  // FR-180: Markdown read into blocks, fetched with the first a page draws.
  "@graview/core/markdown": { from: markdown, names: ["escapeHtml", "headingLevel", "inlineOf", "markdownBlocks", "markdownHtml", "safeHref"] },
  // A seat's declaration as it may see it, edited from the whole one: a host's, on no page.
  "@graview/core/declaration-seen": { from: declarationSeen, names: ["declarationSeenBy", "keepsTheDeclaration", "NOTHING_KIND"] },
  "@graview/core/seat": { from: seat, names: ["answerSeenBy", "archivedSeenBy", "archiveFrom", "beginning", "busyServedTo", "forgetSeatView", "heldServedTo", "leftOut", "mayRun", "mayRunEach", "placesFrom", "placesOf", "rolesHeld", "servesPast", "sightKeyOf", "viewPlaceOf"] },
  // Roadmap f-ai-candidate-catalog: what the inline AI may pick from, the state a model reads and what an interaction leaves behind, fetched when somebody first opens it.
  // Roadmap f-notify-subscriptions: what a person asked to be told of, matched against a commit under their sight — the host's and a sheet's, fetched when somebody first subscribes.
  "@graview/core/subscriptions": { from: subscriptions, names: ["holdTypingRuns", "matchSubscriptions", "subscribersNow", "subscriptionProblem", "subscriptionWords", "TYPING_QUIET_MS", "watchSubscriptions", "mentionSubscriptions"] },
  // Roadmap f-app-jobs: an app's jobs resolved and answered as a seat sees it — a design's, a seat's and a host's, fetched when one is drawn.
  "@graview/core/jobs": { from: jobs, names: ["answerJob", "jobIsFor", "jobsFor", "jobsOf", "JOB_BAR_MOST", "MOST_JOBS"] },
  // Roadmap f-jobs-declared: what the app does on its own and when — its shape, its step kinds, its schedule, what starts it, what the checker says — a host's and a runner's, on no page.
  "@graview/core/workflows": { from: workflows, names: ["actsMaking", "actStep", "afterMs", "afterWords", "agentStep", "archiveStep", "classifyApplies", "classifyAsks", "classifyStep", "classifyWords", "datesIn", "declaredWorkflows", "DEFAULT_GENERATE_KEY", "documentWorkflowFindings", "DREAMING", "dreamingWorkflow", "farArgsFindings", "farNamesOf", "farReachOf", "farReferenceFindings", "farReferenceOf", "farWords", "floorLabel", "followsFindings", "generateStep", "isFarReference", "generateWants", "keeps", "keyedId", "keyFields", "kindNoun", "linksAnotherApp", "linksIn", "MOST_GENERATED", "MOST_NUDGE_SAYS", "MOST_STEPS", "MOST_WINDOW_DAYS", "MOST_WORKFLOWS", "nextOf", "nextRunAt", "nudgeStep", "policiesOf", "policyApplies", "policyInstruction", "publishStep", "reachedByWrites", "recordsOver", "resolveWorkflow", "SCHEDULE_WORDS", "scheduleOf", "scheduleOfCron", "scheduleOfWords", "scheduleWords", "STEP_KINDS", "stepKindOf", "stepShapes", "triggeredBy", "triggerWords", "windowDays", "workflowAuthor", "workflowFindings", "workflowFindingsOf", "workflowKey", "workflowOrigin", "workflowReach", "workflowSeat", "actsNamedBy", "documentOwnersOf", "workflowsSetBy", "isWorkflowOwner", "reachesAnotherApp", "setterAsKept", "seesWorkflowSetters", "withoutWorkflowSetters", "workflowSettersSeenBy", "workflowOwnersOf", "WORKFLOW_SETTER_REFUSED", "workflowSetterOf", "workflowSetterRefusal", "workflowsOf", "WorkflowSpec", "workflowSpecHash", "WorkflowsSpec", "WorkflowStepSpec", "WorkflowTriggerSpec", "workflowValue", "workflowWords", "workflowWorldOfApp", "workflowWorldOfDocument"] },
  // Roadmap f-friction-log: what people looked for and could not do — kept, counted across people, said to a model; a page records through the main entry's `recordFriction` alone.
  // Roadmap f-invite-binds-existing-person: binding a joining account to the person entered for it — the act, who may, and when it stays — a host's, on no page.
  // Graview HQ feature:f-host-backed-kinds: kinds the host keeps — its mark on its own declarations, what the checker says of them, each seat's window read from the host and its acts asked of it — a host's, on no page; what a page holds of them is the main entry's (`holdHostRecords`).
  "@graview/core/host": { from: host, names: ["actOnHost", "bindKindHost", "compiledAsItsHostsOwn", "declarationHash", "HOST_DEADLINE_MS", "HOST_PAST_CUT_FRESH_MS", "HOST_PAST_CUT_MOST", "HOST_REREAD_MS", "hostActorOf", "HostBusy", "hostIdsWrittenFor", "hostKeysOf", "hostKindFindings", "hostKindsOf", "HOST_LINK_NOT_SERVED", "hostLinkJudge", "hostLinksAsSeat", "HostUnreached", "isHostAct", "isSystemDeclaration", "manifestProblem", "pastTheCut", "readHostWindow", "servedHostRecord", "systemDeclaration", "touchPastTheCut"] },
  // Graview HQ feature:f-storage-port-as-code: the storage port, its key codec and layouts, the seams and window types, and its conformance suite — a host's and a server's, on no page (D1: a page holds windows, never a port). feature:f-tracer-bullet-one-kind-at-a-million: an app served through one (`openPortStore`); feature:f-unique-left-after-1069: its field index built again alone (`rebuildFieldIndex`); feature:f-port-history-rebuilt-after-rollback: its history built again in steps below where an earlier version began it again (`stepHistoryRebuild`); feature:f-port-migrations: a change to the app planned over the port in steps (`beginPortMigration`, `stepPortMigration`, `portMigrationOf`, `abandonPortMigration`).
  "@graview/core/storage": { from: storage, names: ["BatchNamedRefused", "ChangedSince", "EVERY_KEY", "HEAD_KEY", "INDEX_FORMATS", "KEPT_INDEXES", "LAYOUT_PREFIXES", "MOST_DRAW_PASSES", "NeedRecords", "PortNotReady", "PortPartNotLoaded", "PortStore", "ReadsPastItsWorkingSet", "StorageHeadMovedError", "checkedScan", "checkedWrites", "compareKeys", "cursorAfter", "cursorKey", "decodeKey", "decodeNumber", "encodeKey", "encodeNumber", "foldBytes", "formatKey", "formatsOf", "holdExpect", "keepsSnapshotOrder", "keptHead", "layout", "memoryPort", "openPortStore", "prefixRange", "sameKey", "snapshotHashOf", "snapshotHashStep", "sqlitePort", "stepSnapshotOrder", "stringPrefixRange"] },
  // Graview HQ feature:f-port-store-smaller-for-hosts: the port's parts a host imports apart from the store it serves through, each on an entry of its own.
  "@graview/core/storage/windows": { from: storageWindows, names: ["portWindows", "windowAskOf"] },
  "@graview/core/storage/history": { from: storageHistory, names: ["find", "historyPage", "momentsFrom"] },
  "@graview/core/storage/preview": { from: storagePreview, names: ["mayRun", "preview"] },
  "@graview/core/storage/suggestions": { from: storageSuggestions, names: ["acceptSuggestion", "declineSuggestion", "propose", "voteSuggestion", "withdrawSuggestion"] },
  "@graview/core/storage/fill": { from: storageFill, names: ["checkpointGaps", "fillFromCheckpoint"] },
  "@graview/core/storage/trim": { from: storageTrim, names: ["trimLog"] },
  "@graview/core/storage/migrate": { from: storageMigrate, names: ["MIGRATION_KEY", "MigrationReplansSpent", "MigrationUnderway", "abandonPortMigration", "applyPortMigration", "beginPortMigration", "comparePortShapes", "lastPortMigration", "migrationIdOf", "migrationProgressSeenBy", "migrationUndoIdOf", "portMigrationOf", "portShapeOf", "stepPortMigration", "undoPortMigration"] },
  "@graview/core/storage/rebuild": { from: storageRebuild, names: ["FORMAT_PATHS", "STEP_ROWS", "STEP_WALL_MS", "holdIndexesBuilt", "indexesToRebuild", "rebuildFarEnds", "rebuildFieldIndex", "stepHistoryRebuild", "stepIndexRebuild"] },
  // Graview HQ feature:f-port-store-serving-under-half: what only an app that declares it needs, handed to `openPortStore` in `parts`.
  "@graview/core/storage/arranged": { from: storageArranged, names: ["arrangedLists"] },
  "@graview/core/storage/unique-within": { from: storageUniqueWithin, names: ["uniqueWithin"] },
  "@graview/core/storage/conformance": { from: storageConformance, names: ["checkStoragePort", "conformanceSuite", "PORT_CLAIMS"] },
  "@graview/core/binding": { from: binding, names: ["bindPerson", "hostSeat", "mayBind", "mergePerson", "rebindPerson", "unbindPerson"] },
  "@graview/core/friction": {
    from: friction,
    names: ["callShape", "FRICTION_KEPT_MOST", "FRICTION_LIMITS", "FRICTION_RETENTION_DAYS", "FRICTION_TYPES", "frictionDigest", "frictionEvent", "frictionOf", "frictionSinkTo", "keptFriction", "memoryFriction", "ownFriction", "toolMistakes", "withinRetention"],
  },
  // Roadmap f-learned-suggestions: the app's own actor suggesting changes to the app from evidence of use, accepted through the editor or declined for good — a host's and a command's, on no page.
  "@graview/core/learn": { from: learn, names: ["acceptAppSuggestion", "declineAppSuggestion", "keptDecisions", "LEARNING_ACTOR", "learnFromUse", "learningFrom", "memoryLearned"] },
  // Roadmap f-menu-learns: what people tell Graview — kept, rated, read back under sight, suggested back; fetched with the answer card and the Studio.
  "@graview/core/told": { from: told, names: ["TELLING_OUTCOMES", "TELLING_OUTCOME_WORDS", "TELLING_SLOTS", "TOLD_KEPT_MOST", "TOLD_LIMITS", "TOLD_PATH", "TOLD_RETENTION_DAYS", "agreedLessons", "changedTelling", "curatesOnly", "keptTold", "memoryTold", "ownTold", "recordsOfTelling", "similarTellings", "teachingTold", "tellingChange", "tellingDidWords", "tellingExamples", "tellingId", "tellingOf", "tellingWordsOf", "tellingWorked", "tellsOnly", "toldAfter", "toldFor", "toldMatching", "toldOver", "toldSeenBy", "toldTeachingWords"] },
  // Roadmap f-design-composer: jobs inferred and one design proposed whole — a host's, on no page; f-document-traits: what a declaration is made of, in a closed vocabulary; f-compose-from-parts: a starting document composed from a template's parts and trait modules; a kind's noun and plural as the declaration spells them, for a host that writes about its kinds (the starter); f-seat-reshape: a change to the app composed from the reading a seat proposed, its breaking changes in words — a host's, on no page (the vocabulary a page says it in is on /traits); f-composer-covers-cloud-first-design: the record a record belongs to, the choice a kind is ordered by, and the limits a first home keeps to.
  "@graview/core/compose": { from: compose, names: ["ACCENT_PALETTE", "accentFor", "composeDesign", "inferJobs", "MOST_INFERRED_JOBS", "hasTrait", "nounWords", "pluralWords", "TRAIT_WORDS", "TRAITS", "traitsOf", "traitWords", "startingDocument", "composeReshape", "breakingOf", "TRAIT_BRINGS", "traitsOfDocument", "composeAppChange", "glanceFromDeclaration", "homeFromDeclaration", "MOST_HOME_LISTS", "rowFromDeclaration", "belongsTo", "choiceOfKind", "MOST_COUNTED", "MOST_DATED_LISTED", "MOST_LISTED", "MOST_HOME_JOBS"] },
  // Roadmap f-light-composer: a change to the app composed with the compile a page already has, fetched by an owner or editor page that asks for one.
  "@graview/core/composer": { from: composer, names: ["compileForAChange", "composeAppChange"] },
  "@graview/core/catalog": { from: catalog, names: ["aboutOfTarget", "aiContextOf", "aiTargetOf", "answerWords", "catalogOf", "existingViewsOf", "interactionBy", "interactionCost", "interactionServed", "interactionsOf", "interactionsServed", "interactionTouches", "interactionTurn", "mergeInteractions", "recordsOfTarget", "schemaDigestOf", "seatTurnCall", "seatTurnsOf", "planEdits"] },
  // The app's own actor's suggestions — made, accepted, declined — and what reads it back: the suggestions and declines in a store or a log, what the declaration lets it tidy, and Activity's digest.
  "@graview/core/tidying": {
    from: tidying,
    names: ["acceptSuggestion", "isTidyingActor", "mayStopSuggesting", "servedStops", "stoppedIn", "stoppedKind", "stoppedSuggestions", "stopSuggesting", "suggestionKind", "suggestionKindWords", "declined", "declinedIn", "declineSuggestion", "declinesIn", "digestWords", "foldDigests", "isDismissed", "isProposal", "isSuggestionBatch", "keptDeclines", "LEFT_ALONE", "mayDecide", "NOT_MADE_BY_VOTES", "whyNotMadeByVotes", "meaningKey", "propose", "proposedMutations", "proposalWords", "SIGN_IN_TO_VOTE", "signedOutSeat", "suggest", "suggestionKey", "suggestions", "suggestionsIn", "takenIn", "tallyOf", "tidyingOf", "tidyingRefusal", "typedRowWords", "uncitedIn", "uncitedValues", "voteSuggestion", "votesCountedFor", "votesIn", "withdrawSuggestion"],
  },
} as const;

/**
 * What an entry also says of the main entry's, by name, on purpose: the
 * names every record keeps and the code a kind declaring one is refused
 * with, beside the checker, for a host's release gate (Graview HQ
 * feature:f-record-last-touched). Values, not code: nothing more loads.
 */
const ALSO_ON_THE_PAGE: Readonly<Record<string, readonly string[]>> = { "@graview/core/check": ["CREATED_AT", "CREATED_BY", "TOUCHED_FIELDS", "TOUCHED_FIELD_TAKEN", "UPDATED_AT", "UPDATED_BY"] };

describe("the entries a hosted page imports up front", () => {
  for (const [subpath, { from, names }] of Object.entries(OFF_THE_PAGE)) {
    it(`leave what ${subpath} holds to ${subpath}: neither @graview/core nor @graview/core/document exports it`, () => {
      const also = ALSO_ON_THE_PAGE[subpath] ?? [];
      for (const name of also) expect((from as Record<string, unknown>)[name], name).toBe((main as Record<string, unknown>)[name]);
      expect(Object.keys(from).filter((name) => !also.includes(name)).sort()).toEqual([...names].sort());
      expect(names.filter((name) => name in main)).toEqual([]);
      expect(names.filter((name) => name in document)).toEqual([]);
    });
  }

  it("leave the past's fold and the suggestions' bookkeeping off the store: a class is carried whole, so they are functions of their own entries", () => {
    const methods = Object.getOwnPropertyNames(main.Store.prototype);
    expect(["at", "seqAt", "suggest", "suggestions", "acceptSuggestion", "declineSuggestion", "declined"].filter((name) => methods.includes(name))).toEqual([]);
  });

  it("still compile a document without the checker: compileDocumentWithoutCheck is the document entry's", () => {
    expect(typeof document.compileDocumentWithoutCheck).toBe("function");
  });
});
