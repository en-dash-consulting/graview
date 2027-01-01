// The names Graview Cloud's worker imports from the framework: its worker entry
// and every module of the @graview-cloud/* server packages that entry reaches,
// read from Cloud's adoption of 0.4.15 (2026-12-30), so that the worker's
// budget (`node scripts/import-cost.mjs --worker`, `bundleWorker`) measures
// what a cold isolate evaluates rather than every entry whole. Bundled, not
// run: the names are exported so the bundler keeps what they reach and
// nothing else, and a name Cloud imports with `import()` is imported here the
// same way (`lazily`): wrangler keeps it in the one file, so its bytes count
// either way (both entries Cloud imports lazily it also imports up front, so
// they are evaluated at once all the same). Types are left out, a name read
// off a namespace import (`core.seatMark`) is listed as imported, and a name
// two entries both export is said once more under the second entry's name.
//
// To refresh: grep Cloud's worker entry and the server packages it bundles for
// `from "@graview/` and `import("@graview/`, keep what the entry reaches, and
// list the names here, entry by entry. The names only: Cloud's code is not
// this repository's.
//
// From 0.4.16, a view's manifest is judged from `@graview/guest/host/manifest`
// and `@graview/guest/host/views` no longer exports `checkFrameView`,
// `FRAME_VIEW_OPTIONS`, `placeProblems` or `unreadEdgesSentence`, which Cloud
// then imports from the new entry: the line below moves there with it, and
// until it does the bundle fails to build, rather than measuring the wrong thing.
// From 0.4.19, `keptBy` is imported from `@graview/studio/kept`, which reaches
// none of the studio's interface: from `@graview/studio` the worker parsed the
// studio's faces, and every part they fetch with `import()` wrapped what it
// reaches in a lazy initializer, whose bytes a Worker carries all the same.
// What only a server serves a seat through: the one import a worker that opens its own `Store` adds.
import "@graview/core/serving";
export { accentProblem, actingAs, advisoryVoterOf, ANY_RECORD_TARGET, argumentMeaning, assetSrc, bareOp, BIND_OWN_RECORD, BIND_PERSON, capabilities, checkBrandContrast, DARK, darkGroundFor, dayOf, deckOf, deriveMutations, DOCUMENT_FONTS, documentSchemes, edgeId, emojiOf, emojiProblem, emojiSvg, epochForExport, excerpt, fieldsWritten, fieldWords, fileKindOf, filesOf, formatStamp, FRAMEWORK_VERSION, Graph, GraphError, GRAVIEW_FACE, graviewSymbol, groundReads, groundSchemes, hidesFrom, hueFor, inverseOf, invert, isAiRoomAct, isAnyRecordRelation, isArchived, isBindingAct, isCurrent, isFilePreview, isFileValue, isFrameworkKind, isLensItem, isLinkedTarget, isoShade, isoToday, isRoomAct, isSharedSeat, isSystem, isSystemFamily, isUnset, isWithheld, keptSubscription, kindPath, labelOf, lensViewsOfDocument, LIGHT, linkedRefsOf, linkedRelations, listItemOf, logoScheme, mayLeadDeck, memorySubscriptions, MissingRecordError, MOST_WALKED, nameOfAuthor, nextExpiry, nodeRefArgs, normalize, nounOf, ofKinds, onPublish, OVERVIEW_SLUG, parseLinkedKey, parseLinkedTarget, PermissionDeniedError, PERSON_SEAT, personIndicator, placeSlug, pluralOf, PRESENCE_TTL_MS, PREVIEW_BATCH, previewOf, PROPOSE_CHANGES, PUBLISH, readLinkedThrough, readsSightClock, recordPath, redact, repairPlan, roomsOfSchema, roomsOpenToPrincipal, safeFileHref, SCHEMES, seatKeyOf, seatLens, seatMark, seenBy, seesByRole, seesId, sha256Hex, shapeOf, sightReaches, siteFaceFor, snapshotHash, spellingOf, Store, subjectKindsOf, subscriberOf, svgProblem, talkOfSchema, touchedBy, touchedOf, toucherOf, typographyOf, UnknownMutationError, unseated, unseatedOp, unseatedSnapshot, UNSET, untilTheDayTurns, untouched, viewsOfDocument, visitorAskerOf, visitorsApart, VOTE_SUGGESTION } from "@graview/core";
export { bindPerson, hostSeat, mayBind, mergePerson, unbindPerson } from "@graview/core/binding";
export { computedNames, computedValues } from "@graview/core/blocks";
export { recordsOfTarget } from "@graview/core/catalog";
export { TOUCHED_FIELDS, clockReaders, compileDocument, designFindings } from "@graview/core/check";
export { serializeCompiled } from "@graview/core/compiled";
export { TRAITS, TRAIT_BRINGS, TRAIT_WORDS, composeAppChange, composeDesign, composeReshape, glanceFromDeclaration, homeFromDeclaration, inferJobs, pluralWords, rowFromDeclaration, startingDocument } from "@graview/core/compose";
export { VIEW_FONT_MOST_BYTES } from "@graview/core/css";
export { declarationSeenBy } from "@graview/core/declaration-seen";
export { describePlace, placeText } from "@graview/core/describe";
export { ActRefusal, EDIT_OPS, ExprBudgetError, ExprEvalError, ExprSyntaxError, FIELD_TYPES, NodeSet, PatchError, analyzeExpr, applyPatch, canonicalize, compileDocumentWithoutCheck, diffDocuments, documentHash, editDocument, error, evaluateExpr, kindShapes, lensOptionsRefused, logoOfDocument, losesData, parseExpr, parseTemplate, planMigration, printExpr, readDocument, renderTemplate, sayFindings, toDocument, upgradeDocument } from "@graview/core/document";
export { ownServedTo } from "@graview/core/field-sight";
export { formReceived, formVisitor, pickersIn, visitorForm, visitorFormCall } from "@graview/core/forms";
export { FRICTION_KEPT_MOST, frictionDigest, frictionOf } from "@graview/core/friction";
export { MANIFEST_PATH, headHtml, homeScreenOf } from "@graview/core/head";
export { declarationSentence, historyInWords, typedCounts, typedRun, unpublished } from "@graview/core/history";
export { ImportMappingError, importRows, parseCsv, previewImport, proposeMapping } from "@graview/core/import";
export { answerJob, jobsFor, jobsOf } from "@graview/core/jobs";
export { mutationToolSchema, nodeJsonSchema } from "@graview/core/json-schema";
export { LEARNING_ACTOR, learnFromUse } from "@graview/core/learn";
export { judgeWithLines } from "@graview/core/lines";
export { FAR_BATCH, farMade, isFarBatch, linkWriterOf, linkedAppsOf, readLinkedRecord, recordLinkedChange } from "@graview/core/linked";
export { placeNamesOf } from "@graview/core/navigate";
export { publishRefusal } from "@graview/core/publishing";
export { MEASURE_PICTURED_PAGE, beyondAsked, compareViewRevision, datesPinned, picturedCoverage, placesTouched, problemsMade, viewsPolicyBreaks } from "@graview/core/revisions";
export { ACT_AS, ANY_RECORD, EDIT_MESSAGE, HIDE_MESSAGE, INTENTS, KEEP_AI_TURN, MESSAGE_KIND, PERSONA_ACTS, PERSONA_HELD_FIELDS, PERSONA_OWNER, POST_MESSAGE, ROOM_ACTS, SETTLE_AI_TURN, SET_MESSAGE_INTENT, SET_REQUEST_STATUS, SHARE_CONVERSATION, STOP_ACTING_AS, guessIntent, holderOf, isFrameworkRoom, isRoomsOwn, loadPersonas, mayAttachPictures, mayPostIn, ownersOf, personaKindsOf, talksAsVisitor, unfoldedApp, withoutTalk } from "@graview/core/rooms";
export { lastRunWords, sceneThumbnail } from "@graview/core/scene";
export { parseQuery, search } from "@graview/core/search";
export { answerSeenBy, archivedSeenBy, forgetSeatView, heldServedTo, mayRunEach, placesOf, sightKeyOf, viewPlaceOf } from "@graview/core/seat";
export { default as softwareFactoryTemplate } from "@graview/core/starters/software-factory/software-factory.template.json";
export { TYPING_QUIET_MS, holdTypingRuns, matchSubscriptions, mentionSubscriptions, subscriptionProblem, subscriptionWords } from "@graview/core/subscriptions";
export { GOOGLE_COLORS, NOTION_API, NOTION_VERSION, TODOIST_API, TODOIST_FITS, guestsOf, notionSourcesOf } from "@graview/core/sync";
export { SIGN_IN_TO_VOTE, acceptSuggestion, declineSuggestion, isProposal, mayDecide, proposalWords, proposedMutations, servedStops, signedOutSeat, suggest, suggestions } from "@graview/core/tidying";
export { TOLD_KEPT_MOST, TOLD_PATH, TOLD_RETENTION_DAYS, changedTelling } from "@graview/core/told";
export { TRAITS as TRAITS$core_traits } from "@graview/core/traits";
export { changedWords } from "@graview/core/words";
export { declaredWorkflows, documentOwnersOf, farReachOf, isWorkflowOwner, nextRunAt, resolveWorkflow, triggeredBy, workflowSetterOf, workflowSetterRefusal, workflowWorldOfApp, workflowsSetBy } from "@graview/core/workflows";
export { GUEST_CLIENT } from "@graview/guest/client";
export { runWorkerViewForEachSeat, runWorkerViewHeadless, seatsOfPolicy } from "@graview/guest/headless";
export { checkPresses } from "@graview/guest/headless/presses";
export { FRAME_VIEW_OPTIONS, checkFrameView, placeProblems, unreadEdgesSentence } from "@graview/guest/host/manifest";
export { GRAVERSE_ADDRESS, GRAVERSE_DOCUMENT, GRAVERSE_KINDS, SHAPE, appCloud, closeCount, dayNamed, findEverywhere, findEverywhereStream, graverseTools, labelLine, namingWords, readForLinks, route, shapeOf as shapeOf$hub_runtime, shapeRead, shapeSeenBy, tellLinkers, universeFarApps, universeLinkedRecords, workOf } from "@graview/hub/runtime";
export { DESCRIBE_UNIVERSE_TOOL, describeUniverse } from "@graview/hub/runtime/describe";
export { answerFacts } from "@graview/hub/runtime/facts";
export { answerInApp } from "@graview/hub/runtime/in-app";
export { renderScreen, resolveTap, tapAt } from "@graview/pages/device";
export { AI_CRAWLERS, answerFound, foundHead } from "@graview/pages/found";
export { SPLASH_SETTLED, SPLASH_SHADERS, SPLASH_STYLES, splashHtml, splashPage, splashScheme } from "@graview/pages/splash";
export { renderPlace } from "@graview/pages/static";
export { FIELDS_PATH, FRICTION_PATH, GOOGLE_TOKEN_URL, LIVE_SUBPROTOCOL, SUBSCRIPTIONS_PATH, TOLD_PATH as TOLD_PATH$ship_runtime, actsFor, answerSubscriptions, answerViews, eventsOf, findRecords, frictionDoor, idsOf, keptOf, liveProtocol, liveSubprotocol, opFormatOf, opsFor, payloadOf, profilePeopleRenames, renameProfilePeople, runConnections, seatOfTab, seqAt, serverBatchIds, toldDoor, visitorKeyOf, whoFor } from "@graview/ship/runtime";
export { keptBy } from "@graview/studio/kept";
export { JEV_INPUT_USD_PER_MILLION, JEV_MODEL, JevError, createToolRuntime, deriveAffordances, jevDecide } from "@graview/tools";
export { askKinda, askStarter, partsOf, stillUnmet } from "@graview/tools/starter";
export { JUDGES, dream, whileAway } from "@graview/tools/tidy";
export { memoryWorkflowLog, runClassifyStep, runWorkflow, seatWorkflows } from "@graview/tools/workflows";
export const lazily = {
  "@graview/core/describe": () => import("@graview/core/describe").then((m) => [m.shadowedPageSlots]),
  "@graview/core/revisions": () => import("@graview/core/revisions").then((m) => [m.viewsRefusedByPolicy]),
};
