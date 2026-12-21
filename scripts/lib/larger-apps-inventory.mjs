/**
 * THE INVENTORY OF WHOLE-APP READS, AS DATA (Graview HQ
 * feature:f-large-app-suite; docs/larger-apps.md, section 3, and "How many
 * builders work on it", item 3).
 *
 * One row per consumer section 3 of the design names, with where it is (the
 * file, and the function or component), what it reads whole, the surface a
 * person or an agent meets it on, its 0.4 answer code, its risk, the oracle
 * test that holds it (or null, until one does) and its status. Each row is
 * a unit of work one builder holds under a lease in 0.4.
 *
 * Beside them, the census's rows, made from the code (`whole-reads.mjs`):
 * one per function that reads the whole app, with how many of each read it
 * makes, so a read no design row names is still on the list. No line
 * numbers: an edit above a read would make the file stale, and two
 * branches of one batch would conflict on it.
 *
 * `node scripts/larger-apps-inventory.mjs` writes `docs/larger-apps-inventory.json`;
 * `tests/the-larger-apps-inventory-is-current.test.ts` fails while it is behind.
 *
 * Answer codes (section 1): a works over the paged graph unchanged; b needs
 * an index the port keeps; c becomes a budgeted read that says it was cut;
 * d comes from a kept counter; e moves to a sweep or a job; f needs a
 * redesign. Risk: S sight or privacy, D determinism.
 */
import { wholeReads } from "./whole-reads.mjs";

/** The oracle test, and the name of each surface it holds (`tests/large-apps/surfaces.ts`). */
export const ORACLE_TEST = "tests/every-surface-answers-the-same-over-a-store-rebuilt-from-its-log.test.ts";
const oracle = (surface) => `${ORACLE_TEST} › ${surface}`;

/*
 * Section 3 of docs/larger-apps.md (PR #1040, read at 0.3.13), row by row.
 * `function` is what to open: a function, a method (`Class.method`) or a
 * component; `file` is where it is written today.
 */
const DESIGN = [
  // 3.1 Core: graph, store, rules, computed values, sight
  ["core.apply-primitives", "packages/core/src/graph/graph.ts", "Graph.applyPrimitives", "a snapshot as rollback; preview copies the graph", "every write, plan previews", "f", ""],
  ["core.write-path", "packages/core/src/store.ts", "Store.applying", "a rollback snapshot", "every act and undo", "f", ""],
  ["core.violations", "packages/core/src/invariants/engine.ts", "evaluate", "every record per rule, cached by revision, which every write changes", "problem counts, flags, an act's when", "f", "D"],
  ["core.validate-graph", "packages/core/src/validate-graph.ts", "validateGraph", "hashes the whole snapshot and folds the whole log", "open with verify, health", "e", ""],
  ["core.integrity-verify", "packages/core/src/integrity.ts", "verifyFold", "folds the whole log from the last epoch", "open with verify, a checkpoint", "e", ""],
  ["core.count-past", "packages/core/src/store.ts", "Store.countPastTheLog", "log.all() at open and on some acts", "open, binding, declines", "b", ""],
  ["core.seat-count", "packages/core/src/seen.ts", "seenBy", "the whole kind, filtered by sight", "every count a restricted seat sees", "b", "S", oracle("a kind's sighted count")],
  ["core.log-seen-by", "packages/core/src/seen.ts", "logSeenBy", "the whole log, redacted per seat", "history, the wire's tail, the hub's changedByKind", "b", "S", oracle("logSeenBy")],
  ["core.computed-values", "packages/core/src/document/computed-values.ts", "withComputed", "kind sweeps for all('k'); in and out built whole", "computed fields, figures, headlines", "a, d, c, e", "S"],
  ["core.label-index", "packages/core/src/labels.ts", "LabelIndex", "every record, archived included", "names in acts, route, plans", "b", "D"],
  ["core.uncited-values", "packages/core/src/cited.ts", "uncitedValues", "every record", "check", "e", ""],
  ["core.roles-held", "packages/core/src/roles-held.ts", "rolesHeld", "the membership kind per judgment", "roles from records, field sight", "b", "S"],
  ["core.next-flip", "packages/core/src/permissions/conditions/time.ts", "nextFlipOf", "whole kinds, to find the next change", "timed sight", "b", ""],
  ["core.search", "packages/core/src/search.ts", "search", "each kind under a budget; touch weights from log.all(); violations", "the Find box, list filters, the hub's find", "b, c", "S, D", oracle("search")],
  ["core.records-linking", "packages/core/src/linked.ts", "recordsLinking", "every record of each kind with a linked relation", "far changes in history, link pickers", "b", "S"],
  ["core.host-ids-linked", "packages/core/src/host/window.ts", "hostIdsLinkedFor", "every record of each kind linking a host kind", "host windows", "b", "S"],
  ["core.walk-linked", "packages/core/src/linked.ts", "walkLinkedRecord", "already capped", "linked records", "a", ""],
  ["core.host-window", "packages/core/src/host/window.ts", "readHostWindow", "already windowed", "host-kept kinds", "a", ""],
  ["core.past", "packages/core/src/past.ts", "pastOf", "log.all(), folded from an epoch or a mark", "the past bar", "b, c", "D"],
  ["core.history", "packages/core/src/history.ts", "ticksOf", "log.all(), every tick and its words", "history", "b", "D"],
  ["core.catalog", "packages/core/src/catalog.ts", "catalogOf", "far kinds and every message", "inline AI, agent context", "c", "S"],
  ["core.ai-context", "packages/core/src/catalog.ts", "aiContextOf", "far kinds and every message", "inline AI, agent context", "c", "S"],
  ["core.tidying-suggest", "packages/core/src/tidying.ts", "suggest", "whole kinds, compared in pairs", "tidy suggestions", "e", "D"],
  ["core.jobs", "packages/core/src/jobs.ts", "jobsOf", "a kind filtered and sorted", "job lists", "b, c", ""],
  ["core.workflows", "packages/core/src/workflows/resolve.ts", "workflowsOf", "a kind filtered and sorted", "workflows", "b, c", ""],
  ["core.subscriptions", "packages/core/src/subscriptions.ts", "matchSubscriptions", "ops only", "notifications", "a", ""],
  ["core.rooms-unread", "packages/core/src/rooms/read.ts", "unreadFor", "every message", "chat, unread counts", "b", "S"],
  ["core.publishing", "packages/core/src/publishing.ts", "publishedSeqOf", "log.all(), a snapshot at a seq", "publish, readers served at a seq", "b", ""],
  ["core.csv-import", "packages/core/src/import/rows.ts", "importRows", "the whole kind, to match rows", "import", "b", ""],
  ["core.sync", "packages/core/src/sync/engine.ts", "SyncEngine", "every record, to match external ids", "Todoist, calendar, Notion", "b", ""],
  ["core.arrangement", "packages/core/src/shown-list.ts", "shownList", "every link, whole kinds", "lists, filters through links", "b", "S", oracle("a list's arrange")],
  ["core.describe-place", "packages/core/src/document/describe-place.ts", "describePlace", "whole kinds per lens", "agents", "c", "S", oracle("describePlace")],
  // Section 7, item 7: the sighted count every count above asks (Graview HQ feature:f-sighted-count).
  ["core.sighted-count", "packages/core/src/count-seen.ts", "readSeen", "N for a kind seen whole, E from the seat's record for a via sight, else K judged per record under a budget", "hub facts, page counts, the districts' counts", "b, c", "S", oracle("countSeen")],
  ["core.scene-districts", "packages/core/src/scene-districts.ts", "sceneDistricts", "counts already", "app pictures", "d", "S"],
  ["core.scene-thumbnail", "packages/core/src/document/thumbnail.ts", "sceneThumbnail", "counts already", "cards", "d", "S"],
  ["core.city-map", "packages/core/src/city.ts", "cityMap", "the declaration", "the map", "a", ""],
  ["core.places", "packages/core/src/app-places.ts", "placesOf", "the declaration or one list", "places, exports", "a, e", ""],
  // 3.2 Layout, react and render: the scene
  ["layout.layout", "packages/layout/src/layout.ts", "layout", "every record, twice: focus groups, districts' members, retired counts", "the scene at every level", "f", "D, S"],
  ["layout.related-nodes", "packages/layout/src/related.ts", "relatedNodes", "every link, to find one focus's neighbors; a raised kind reads every record", "Nearby", "a, c", "S, D", oracle("relatedNodes")],
  ["layout.connectors", "packages/layout/src/related.ts", "connectorsFor", "every link, bundled per district pair", "connectors", "d", "S"],
  ["primitives.ribbons", "packages/primitives/src/map-panel.tsx", "ribbonsOf", "every link per selection or draw", "ribbons, links, emphasis", "d, a", "S"],
  ["react.plots", "packages/react/src/plots.tsx", "Plots", "every member's id and value in its cache key; lanes over every member", "villages and lanes", "f", "S, D"],
  ["react.use-graph", "packages/react/src/context.tsx", "useGraph", "every record on every change", "everything React draws", "f", ""],
  ["react.selected-link", "packages/react/src", "allEdges().find(id)", "every link, to find one by id", "menus", "a", ""],
  ["layout.view-moves", "packages/layout/src/view-moves.ts", "(module)", "the schema", "view moves, rank", "a", ""],
  ["render.gpu", "packages/render/src", "(module)", "layout's output", "the GPU drawing", "a", ""],
  // 3.3 Primitives, pages, tools, embed and guest
  ["primitives.calendar", "packages/primitives/src/lens/calendar.tsx", "(module)", "whole kinds, then a date filter", "calendar", "b", "S"],
  ["primitives.board", "packages/primitives/src/lens/board.tsx", "BoardView", "whole kinds and every link", "boards", "b", "S"],
  ["primitives.coverage", "packages/primitives/src/lens/coverage.tsx", "CoverageView", "whole rows and columns, every link", "coverage", "b, c", "S"],
  ["primitives.plan", "packages/primitives/src/lens/plan-view.tsx", "PlanView", "every record and link", "plans, dependencies", "c", "D"],
  ["primitives.geo-map", "packages/primitives/src/lens/map.tsx", "(module)", "whole kinds, every link", "map", "f", "S"],
  ["primitives.horizon", "packages/primitives/src/lens/horizon.ts", "(module)", "every record", "every lens", "b", ""],
  ["primitives.activity", "packages/primitives/src/workbench/activity.tsx", "ActivityFeed", "log.all()", "activity", "b", "S"],
  ["primitives.timeline", "packages/primitives/src/timeline.tsx", "Timeline", "log.all()", "timeline", "b", "S"],
  ["primitives.past-bar", "packages/primitives/src/past-bar.tsx", "PastBar", "log.all()", "the past bar", "b", "S"],
  ["primitives.relation-key", "packages/primitives/src/relation-key.tsx", "RelationKey", "every link", "legends", "d", "S"],
  ["primitives.quick-relations", "packages/primitives/src/quick-relations.tsx", "QuickRelations", "every link", "quick relations", "a", "S"],
  ["primitives.page-better", "packages/primitives/src/page-better.tsx", "(module)", "whole kinds", "Make this better, arrange, menus, seeding", "b", ""],
  ["primitives.quick-ask", "packages/primitives/src/quick-ask.tsx", "QuickAskCard", "every record, the snapshot", "the bar's find and ask", "b", ""],
  ["pages.one-face", "packages/pages/src/router.tsx", "OneFacePage", "a count per district, a focus's neighbors, the first record's name", "home, list, record, Nearby", "d, a", "S, D"],
  ["pages.list", "packages/pages/src/page-list.tsx", "(module)", "the whole kind, then sort, group and filter", "lists", "b", "S"],
  ["pages.home", "packages/pages/src/page-home.tsx", "(module)", "the log and whole kinds", "home's Recently, the gallery", "b", "S"],
  ["tools.record-facts", "packages/tools/src/facts.ts", "factsOf", "every link, kind sizes", "relation counts on a page", "d", "S"],
  ["pages.found", "packages/pages/src/found.ts", "(module)", "every public record", "sitemap, llms.txt", "e", "S"],
  ["pages.static", "packages/pages/src/static.ts", "(module)", "whole kinds", "static export", "e", ""],
  ["pages.device", "packages/pages/src/device.ts", "(module)", "whole kinds", "devices", "b", ""],
  ["pages.visitor-form", "packages/pages/src/visitor-form.tsx", "(module)", "whole kinds", "forms", "b", ""],
  ["tools.derive-edit-plan", "packages/tools/src/derive.ts", "(module)", "every record and link, to find by name, offer acts, count", "the several bar, inline AI, agents", "b, a, d, e", "S"],
  ["tools.several", "packages/tools/src/several.ts", "actOnSeveral", "every record of the chosen kinds", "the several bar", "a", "S"],
  ["tools.agent-reads", "packages/tools/src/agent/reads.ts", "graphRead", "the whole seat snapshot, then a page of it", "agent reads", "b", "S"],
  ["tools.workflow-runs", "packages/tools/src/workflows/run.ts", "runWorkflow", "log.all() filtered by cursor", "workflows", "a", ""],
  ["guest.many-view", "packages/guest/src/host", "(module)", "whole declared kinds", "frame and script views", "f", "S"],
  ["embed.offline", "packages/embed/src/offline.tsx", "(module)", "the whole snapshot baked in", "embeds", "c", ""],
  // 3.4 Ship, hub, Graverse and studio
  ["ship.save", "packages/ship/src/open-store.ts", "openStore", "the whole snapshot on every write", "persistence", "f", ""],
  ["core.persistence-adapter", "packages/core/src/persistence/types.ts", "PersistenceAdapter", "the whole snapshot", "every adapter", "f", ""],
  ["ship.live-open", "packages/ship/src/live-protocol.ts", "liveProtocol", "the whole seat graph and tail", "a page opening", "f", "S"],
  ["ship.kept-digest", "packages/ship/src/live-protocol.ts", "keptOf", "the rebuilt seat snapshot", "reconnect", "f", "S"],
  ["core.field-revisions", "packages/core/src/ops/revisions.ts", "FieldRevisions", "the whole log", "typing", "b", ""],
  ["ship.presence", "packages/ship/src/live-protocol.ts", "presenceSeenBy", "every record", "presence", "b", ""],
  ["ship.export", "packages/ship/src/export.ts", "exportBundle", "the whole graph and log", "export", "e", ""],
  ["ship.migrations", "packages/ship/src/migrations.ts", "migrateSnapshot", "the whole graph", "migrations", "e", ""],
  ["hub.facts", "packages/hub/src/runtime/facts.ts", "factsOf", "counts, a 2,000-label sketch, neighbors per record, the last 512 ops", "describeUniverse, the Graverse", "d, b", "S, D", oracle("the hub's facts")],
  ["hub.find", "packages/hub/src/runtime/in-app.ts", "find", "search, then up to 500 hits' neighbors", "find everywhere", "b, a", "S, D", oracle("the hub's find")],
  ["hub.route", "packages/hub/src/runtime/in-app.ts", "routeIn", "every record, scored by label and date", "route", "b", "S"],
  ["hub.cloud", "packages/hub/src/runtime/in-app.ts", "cloud", "every record of the seen kinds, sorted by updatedAt", "Graverse points", "b", "S"],
  ["hub.linked", "packages/hub/src/runtime/in-app.ts", "linked", "capped at 100", "far links", "a", ""],
  ["hub.shapes", "packages/hub/src/runtime/shape.ts", "shapeOf", "the declaration and facts", "the universe page", "a", "S"],
  ["studio.studio", "packages/studio/src/studio.ts", "createStudio", "the declaration (small); the place preview", "studio", "a, c", ""],
];

const KEYS = ["id", "file", "function", "reads", "surface", "answer", "risk", "oracle"];

/** The design's rows, as data. */
export function designRows() {
  return DESIGN.map((row) => {
    const one = Object.fromEntries(KEYS.map((key, at) => [key, row[at] ?? null]));
    return { ...one, risk: one.risk || null, oracle: one.oracle ?? null, source: "design", status: "open" };
  });
}

/** The census's rows: one per function that reads the whole app, with what it reads and where. */
export function censusRows(sites = wholeReads()) {
  const byPlace = new Map();
  for (const site of sites) {
    const key = `${site.file}#${site.function}`;
    let row = byPlace.get(key);
    if (!row) byPlace.set(key, (row = { id: `census:${key}`, file: site.file, function: site.function, package: site.package, reads: {} }));
    row.reads[site.read] = (row.reads[site.read] ?? 0) + 1;
  }
  const design = designRows();
  return [...byPlace.values()]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((row) => {
      const named = design.find((one) => one.file === row.file && (one.function === row.function || row.function.endsWith(`.${one.function}`) || one.function === "(module)"));
      return { ...row, design: named?.id ?? null, oracle: named?.oracle ?? null, source: "census", status: "open" };
    });
}

/** The whole inventory, as `docs/larger-apps-inventory.json` holds it. */
export function inventory(sites = wholeReads()) {
  const design = designRows();
  const census = censusRows(sites);
  return {
    about: "Every consumer that reads the whole app, and what each does in 0.4: docs/larger-apps.md section 3 (the design's rows) and the census (one row per function that reads the whole app, made from the code). Written by node scripts/larger-apps-inventory.mjs; tests/the-larger-apps-inventory-is-current.test.ts fails while it is behind.",
    answerCodes: { a: "works over the paged graph unchanged", b: "needs an index the port keeps", c: "becomes a budgeted read that says it was cut", d: "comes from a kept counter", e: "moves to a sweep or a job", f: "needs a redesign" },
    risks: { S: "a sight or privacy risk", D: "a determinism risk" },
    oracleTest: ORACLE_TEST,
    counts: { design: design.length, census: census.length, heldByTheOracle: design.filter((row) => row.oracle).length },
    rows: [...design, ...census],
  };
}
