import type { GraviewApp } from "../app.js";
import { compileDocumentWithoutCheck } from "../document/compile.js";
import type { Operation } from "../ops/types.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { search, type SearchResult } from "../search.js";
import { logSeenBy } from "../seen.js";
import { Store } from "../store.js";
import { graphHash } from "../integrity.js";
import { keepsSnapshotOrder, snapshotHashOf, stepSnapshotOrder } from "./snapshot-hash.js";
import { HISTORY_AT, SNAPSHOT_ORDER_AT } from "./history-kept.js";
import { momentsFrom } from "./port-history.js";
import { memoryPort } from "./memory.js";
import { openPortStore, type PortStore, type PortStoreOptions } from "./port-store.js";
import { HEAD_KEY, type StoragePort } from "./port.js";
import { decodeKey, decodeNumber, encodeNumber, prefixRange, type Key } from "./key.js";
import { layout } from "./layouts.js";
import { find, historyPage } from "./history.js";
import { trimLog } from "./trim.js";
import { stepHistoryRebuild } from "./history-rebuild.js";
import type { PortHistoryPage } from "./port-find.js";

/**
 * ACTS ON RECORDS SEEN AT A DISTANCE, OVER THE HOST'S PORT (Graview HQ
 * feature:f-port-acts-on-records-seen-by-follows): a small app whose guest
 * sees records only by `follows` down a chain from an open team, or by
 * `reachedFrom` a pass it holds, with a second chain under a team and a
 * pass it may not see. Core runs an act on its own working set and reads
 * further when the act needs to, so an act on a record at any distance is
 * allowed or refused through a port as the store in memory answers it.
 */

export const DISTANCE_GUEST: Principal = { kind: "human", id: "m_guest", roles: ["guest"] };

/** How many `step`s hang below a task, each following the one above it. */
export const DISTANCE_DEPTH = 6;

/** Each kind the guest sees at a distance, how, and how many records lie between it and one the guest sees by itself. */
export const DISTANT: readonly { readonly kind: string; readonly by: "follows" | "reachedFrom"; readonly hops: number }[] = [
  { kind: "project", by: "follows", hops: 1 },
  { kind: "task", by: "follows", hops: 2 },
  ...Array.from({ length: DISTANCE_DEPTH }, (_, i) => ({ kind: `step${i + 1}`, by: "follows" as const, hops: i + 3 })),
  { kind: "room", by: "reachedFrom", hops: 1 },
  { kind: "desk", by: "reachedFrom", hops: 2 },
];

/** The kind of the `n`th step below a task: the step kinds repeat down a chain deeper than `DISTANCE_DEPTH`, so no step follows one of its own kind. */
export const stepKind = (n: number): string => `step${((n - 1) % DISTANCE_DEPTH) + 1}`;

function distanceDocument() {
  const steps: Record<string, unknown> = {};
  for (let n = 1; n <= DISTANCE_DEPTH; n++)
    steps[`step${n}`] = {
      noun: `step ${n}`,
      plural: `steps ${n}`,
      label: "{title}",
      fields: { title: { type: "string", required: true } },
      edges: { under: { to: n === 1 ? ["task", stepKind(DISTANCE_DEPTH)] : [`step${n - 1}`], cardinality: "one", description: "what it is under", inverse: "steps" } },
    };
  const titled = (noun: string, plural: string, edges?: Record<string, unknown>) => ({ noun, plural, label: "{title}", fields: { title: { type: "string", required: true } }, ...(edges ? { edges } : {}) });
  return {
    format: "graview-document",
    formatVersion: 2,
    name: "Distances",
    kinds: {
      member: { noun: "member", plural: "members", people: true, label: "{name}", fields: { name: { type: "string", required: true } } },
      team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true }, open: { type: "boolean", default: false } } },
      project: titled("project", "projects", { team: { to: ["team"], cardinality: "one", description: "who runs it", inverse: "projects" } }),
      task: titled("task", "tasks", { partOf: { to: ["project"], cardinality: "one", description: "its project", inverse: "tasks" } }),
      ...steps,
      pass: {
        noun: "pass",
        plural: "passes",
        label: "{code}",
        fields: { code: { type: "string", required: true } },
        edges: {
          opens: { to: ["room"], cardinality: "one", description: "the room it opens", inverse: "passes" },
          holder: { to: ["member"], cardinality: "one", description: "who holds it", inverse: "passes held" },
        },
      },
      room: titled("room", "rooms"),
      desk: titled("desk", "desks", { inRoom: { to: ["room"], cardinality: "one", description: "its room", inverse: "desks" } }),
    },
    acts: Object.fromEntries(["project", "task", "room", "desk", ...Object.keys(steps)].map((kind) => [`rename-${kind}`, { title: "Rename", on: kind, writes: ["title"] }])),
    roles: ["guest"],
    policy: {
      grants: [{ roles: ["guest"], mutations: "*" }],
      sees: [
        { roles: ["guest"], kinds: ["member"] },
        // The open teams, and down the chain from them by `follows`: a team's projects, their tasks, and the steps under each.
        { roles: ["guest"], kinds: ["team"], where: { field: "open", is: [true] } },
        { roles: ["guest"], kinds: ["project"], follows: "team" },
        { roles: ["guest"], kinds: ["task"], follows: "partOf" },
        ...Object.keys(steps).map((kind) => ({ roles: ["guest"], kinds: [kind], follows: "under" })),
        // The passes the guest holds, the rooms those open (`reachedFrom`), and the desks in those rooms (`follows`).
        { roles: ["guest"], kinds: ["pass"], via: "holder" },
        { roles: ["guest"], kinds: ["room"], reachedFrom: { kind: "pass", relation: "opens" } },
        { roles: ["guest"], kinds: ["desk"], follows: "inRoom" },
      ],
    },
  };
}

/** Two chains of each: `<kind>_seen` under what the guest sees, `<kind>_hidden` under what it may not. */
function distanceRecords(depth: number): { readonly id: string; readonly kind: string; readonly fields: Record<string, unknown>; readonly links?: readonly (readonly [string, string])[] }[] {
  const out = [
    { id: "m_guest", kind: "member", fields: { name: "Guest" } },
    { id: "m_other", kind: "member", fields: { name: "Another" } },
  ] as ReturnType<typeof distanceRecords>;
  for (const side of ["seen", "hidden"] as const) {
    out.push({ id: `team_${side}`, kind: "team", fields: { name: `Team ${side}`, open: side === "seen" } });
    out.push({ id: `project_${side}`, kind: "project", fields: { title: `Project ${side}` }, links: [["team", `team_${side}`]] });
    out.push({ id: `task_${side}`, kind: "task", fields: { title: `Task ${side}` }, links: [["partOf", `project_${side}`]] });
    for (let n = 1; n <= depth; n++) out.push({ id: `step${n}_${side}`, kind: stepKind(n), fields: { title: `Step ${n} ${side}` }, links: [["under", n === 1 ? `task_${side}` : `step${n - 1}_${side}`]] });
    out.push({ id: `room_${side}`, kind: "room", fields: { title: `Room ${side}` } });
    out.push({ id: `pass_${side}`, kind: "pass", fields: { code: `P-${side}` }, links: [["opens", `room_${side}`], ["holder", side === "seen" ? "m_guest" : "m_other"]] });
    out.push({ id: `desk_${side}`, kind: "desk", fields: { title: `Desk ${side}` }, links: [["inRoom", `room_${side}`]] });
  }
  return out;
}

export interface DistanceStores {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  readonly app: GraviewApp<AnySchema>;
}

/** The app seeded alike in memory and through `port`, with `depth` steps below each task; `busy` more tasks in each project; the port opened with `options`. */
export function distanceStores(port: StoragePort = memoryPort(), depth: number = DISTANCE_DEPTH, busy = 0, options: Pick<PortStoreOptions, "actBytes" | "undoHorizon"> = {}): DistanceStores {
  const compiled = compileDocumentWithoutCheck(distanceDocument());
  if (!compiled.ok) throw new Error(`The distance app does not compile: ${JSON.stringify(compiled.findings)}`);
  const app = compiled.app as GraviewApp<AnySchema>;
  const ids = () => {
    let n = 0;
    return () => `op${++n}`;
  };
  const now = () => "2026-06-01T12:00:00.000Z";
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), now, ids: ids() });
  const { ops } = memory.applyPrimitives(
    [...distanceRecords(depth), ...(["seen", "hidden"] as const).flatMap((side) => Array.from({ length: busy }, (_, n) => ({ id: `busy${n}_${side}`, kind: "task", fields: { title: `Busy ${n} ${side}` }, links: [["partOf", `project_${side}`]] as const })))].flatMap((one) => [{ op: "add-node", node: { id: one.id, kind: one.kind, ...one.fields } }, ...(one.links ?? []).map(([kind, to]) => ({ op: "add-edge", edge: { kind, from: one.id, to } }))]) as never,
    { author: { kind: "system" } },
  );
  const kept = openPortStore<AnySchema>({ port, app, now, ids: ids(), ...options });
  kept.commitOps(ops as readonly Operation[]);
  return { memory, port: kept, app };
}

/** What an act came to in memory: "ok", or the refusal's name and words. */
export function actedInMemory(stores: DistanceStores, name: string, args: Record<string, unknown>, author: Principal = DISTANCE_GUEST): string {
  try {
    stores.memory.apply({ name, args: args as never }, { author });
    return "ok";
  } catch (error) {
    return `${(error as Error).name}: ${(error as Error).message}`;
  }
}

/** What an act came to through the port: "ok", or the refusal's name and words. */
export function actedThroughPort(stores: DistanceStores, name: string, args: Record<string, unknown>, author: Principal = DISTANCE_GUEST, ifUnchangedSince?: number): string {
  const done = stores.port.apply({ name, args, ...(ifUnchangedSince !== undefined ? { ifUnchangedSince } : {}) }, { author });
  return done.ok ? "ok" : `${done.error.name}: ${done.error.message}`;
}

/** Where an act on a record the guest sees at a distance parts from memory, said; undefined when it is allowed alike and lands. */
export function actsOnASeenRecord(stores: DistanceStores, kind: string): string | undefined {
  const args = { id: `${kind}_seen`, title: `${kind} renamed` };
  const memory = actedInMemory(stores, `rename-${kind}`, args);
  const port = actedThroughPort(stores, `rename-${kind}`, args);
  if (memory !== "ok" || port !== "ok") return `renaming ${args.id}: in memory ${memory}, through the port ${port}`;
  const title = (stores.port.node(args.id) as { readonly title?: unknown } | undefined)?.title;
  return title === args.title ? undefined : `renaming ${args.id} through the port kept the title ${JSON.stringify(title)}`;
}

/** Where an act on a record the guest may not see parts from memory, or from an id nobody holds, said; undefined when all are refused in the same words and nothing changed. */
export function refusesAnUnseenRecord(stores: DistanceStores, kind: string): string | undefined {
  const name = `rename-${kind}`;
  const head = stores.port.head;
  const memory = actedInMemory(stores, name, { id: `${kind}_hidden`, title: "taken" });
  for (const since of [undefined, 0]) {
    const asked = since === undefined ? "" : ` asked with ifUnchangedSince ${since}`;
    const hidden = actedThroughPort(stores, name, { id: `${kind}_hidden`, title: "taken" }, DISTANCE_GUEST, since);
    const nobody = actedThroughPort(stores, name, { id: `${kind}_nobody`, title: "taken" }, DISTANCE_GUEST, since);
    if (hidden === "ok") return `renaming ${kind}_hidden through the port${asked} was allowed`;
    if (hidden !== memory) return `renaming ${kind}_hidden${asked}: in memory ${memory}, through the port ${hidden}`;
    if (hidden.replaceAll(`${kind}_hidden`, "") !== nobody.replaceAll(`${kind}_nobody`, "")) return `renaming ${kind}_hidden through the port${asked} said ${hidden}, and an id nobody holds ${nobody}`;
  }
  if (stores.port.head !== head) return `refusing ${kind}_hidden through the port moved its head from ${head} to ${stores.port.head}`;
  const title = (stores.port.node(`${kind}_hidden`) as { readonly title?: unknown } | undefined)?.title;
  return title === "taken" ? `renaming ${kind}_hidden through the port changed it` : undefined;
}

/** Where an act on a record the guest sees, asked with `ifUnchangedSince` past and before the record's change, parts from what it promises, said. */
export function holdsASeenRecordToItsSeq(stores: DistanceStores, kind: string): string | undefined {
  const name = `rename-${kind}`;
  const id = `${kind}_seen`;
  const stale = actedThroughPort(stores, name, { id, title: "stale" }, DISTANCE_GUEST, 0);
  if (!stale.startsWith("ChangedSince")) return `renaming ${id} through the port, asked with a seq before it was made, came to ${stale}`;
  const fresh = actedThroughPort(stores, name, { id, title: "fresh" }, DISTANCE_GUEST, stores.port.head + 1);
  return fresh === "ok" ? undefined : `renaming ${id} through the port, asked with the head, came to ${fresh}`;
}

/**
 * Where an act on a record the guest sees parts from memory once the guest
 * itself wrote into it the id of a record it may not see, or from one it
 * wrote an id nobody holds into, said: a seat is served its own words, so
 * neither turns on what that id is. Undefined when every act is allowed
 * alike and lands.
 */
export function actsOnItsOwnWords(makePort: () => StoragePort, kind: string): string | undefined {
  const id = `${kind}_seen`;
  for (const named of ["project_hidden", "pass_hidden", `${kind}_nobody`]) {
    const stores = distanceStores(makePort());
    for (const title of [named, `${kind} again`]) {
      const memory = actedInMemory(stores, `rename-${kind}`, { id, title });
      const port = actedThroughPort(stores, `rename-${kind}`, { id, title });
      if (memory !== "ok" || port !== "ok") return `renaming ${id} to ${JSON.stringify(title)} once the guest wrote ${JSON.stringify(named)} into it: in memory ${memory}, through the port ${port}`;
    }
  }
  return undefined;
}

/** Where an act on a record the guest sees `depth` steps down a chain of `follows`, or on one it may not see there, parts from memory or from an id nobody holds, said; undefined when the one is allowed and the other refused as nobody's, alike. */
export function actsDownALongChain(makePort: () => StoragePort, depth: number): string | undefined {
  const stores = distanceStores(makePort(), depth);
  const name = `rename-${stepKind(depth)}`;
  const seen = actedThroughPort(stores, name, { id: `step${depth}_seen`, title: "far" });
  if (seen !== "ok") return `renaming step${depth}_seen through the port came to ${seen}`;
  const hidden = actedThroughPort(stores, name, { id: `step${depth}_hidden`, title: "taken" });
  const nobody = actedThroughPort(stores, name, { id: `step${depth}_nobody`, title: "taken" });
  if (hidden.replaceAll(`step${depth}_hidden`, "") !== nobody.replaceAll(`step${depth}_nobody`, "")) return `renaming step${depth}_hidden through the port said ${hidden}, and an id nobody holds ${nobody}`;
  return hidden === actedInMemory(stores, name, { id: `step${depth}_hidden`, title: "taken" }) ? undefined : `renaming step${depth}_hidden: in memory ${actedInMemory(stores, name, { id: `step${depth}_hidden`, title: "taken" })}, through the port ${hidden}`;
}

/** The words a guest's search box is asked, over the distance app: what it sees, what it may not, near words and conditions. */
const FIND_WORDS = ["step", "step 3", "seen", "hidden", "task", "project hidden", "desk", "room seen", "stpe", "tasks", "kind:step2", "renamed", "zzz"];

/**
 * Where core's find over the port, or a page of its history, parts from
 * the store in memory for the guest, who sees records only at a distance,
 * said; undefined when every search finds what `search` finds in memory,
 * read by the words index, and every page of the log is the log
 * `logSeenBy` serves it, page by page.
 */
export function findsAndPagesAsInMemory(makePort: () => StoragePort): string | undefined {
  const stores = distanceStores(makePort());
  // A few changes made after the seeding, seen and not: a history with something in it to page through.
  for (const [kind, side, title] of [["task", "seen", "Task renamed"], ["task", "hidden", "Task renamed hidden"], ["desk", "seen", "Desk renamed"], ["project", "hidden", "Project gone quiet"]] as const) {
    const done = stores.memory.apply({ name: `rename-${kind}`, args: { id: `${kind}_${side}`, title } as never }, { author: { kind: "system" } });
    stores.port.commitOps(done.ops as readonly Operation[]);
  }
  for (const seat of [DISTANCE_GUEST, { kind: "system" } as Principal]) {
    for (const words of FIND_WORDS) {
      const found = find(stores.port, seat, words);
      // The system sees every record and field: what it finds is read by the words index.
      if (seat.kind === "system" && !found.byWords && /\w/.test(words.replace(/kind:\S+/, ""))) return `finding ${JSON.stringify(words)} through the port read every record, not the words index`;
      const wanted = search(stores.memory, words, { principal: seat });
      const said = (one: SearchResult) => JSON.stringify([one.hits, one.total, one.matched, one.byKind, one.searched, one.stopped ?? null]);
      if (said(found) !== said(wanted)) return `finding ${JSON.stringify(words)} as ${seat.id ?? seat.kind}: through the port ${said(found)}, in memory ${said(wanted)}`;
    }
    const pages: (readonly Operation[])[] = [];
    let before: number | undefined;
    for (let n = 0; n < 1000; n++) {
      const page = historyPage(stores.port, seat, { limit: 7, ...(before !== undefined ? { before } : {}) });
      pages.unshift(page.ops);
      if (page.earlier === undefined) break;
      before = page.earlier;
    }
    const paged = JSON.stringify(pages.flat());
    const served = JSON.stringify(logSeenBy(stores.memory, seat));
    if (paged !== served) return `paging the history as ${seat.id ?? seat.kind} through the port served ${paged.slice(0, 400)}, and the store in memory ${served.slice(0, 400)}`;
  }
  return undefined;
}

/** The seat a host serves every signed-out visitor as, and a person on the link who is not a member: each with the guest's role. */
export const DISTANCE_VISITORS: readonly Principal[] = [
  { kind: "human", id: "anonymous", shared: true, visitorKey: "visitor-one", roles: ["guest"] },
  { kind: "human", id: "m_link", linkVisitor: true, roles: ["guest"] },
];

/**
 * A SEAT THAT CAME BY THE LINK IS PAGED ITS HISTORY AS THE STORE IN MEMORY
 * SERVES IT ITS LOG: a desk renamed twice, a room renamed and taken out,
 * and every page, for the signed-out seat and a person on the link alike,
 * the store in memory's log as it serves that seat: the app as it is now.
 */
export function pagesAVisitorsHistoryAsInMemory(makePort: () => StoragePort): string | undefined {
  const stores = distanceStores(makePort());
  const system: Principal = { kind: "system" };
  const commit = (done: { readonly ops: readonly unknown[] }) => stores.port.commitOps(done.ops as readonly Operation[]);
  commit(stores.memory.apply({ name: "rename-desk", args: { id: "desk_seen", title: "Desk replaced-value" } as never }, { author: system }));
  commit(stores.memory.apply({ name: "rename-desk", args: { id: "desk_seen", title: "Desk now" } as never }, { author: system }));
  commit(stores.memory.apply({ name: "rename-room", args: { id: "room_seen", title: "Room taken-out" } as never }, { author: system }));
  const room = stores.memory.graph.getNode("room_seen")!;
  const links = [...stores.memory.graph.outEdges("room_seen"), ...stores.memory.graph.inEdges("room_seen")];
  commit(stores.memory.applyPrimitives([...links.map((edge) => ({ op: "remove-edge", edge })), { op: "remove-node", node: room }] as never, { author: system }));
  for (const seat of DISTANCE_VISITORS) {
    const served = JSON.stringify(logSeenBy(stores.memory, seat));
    const pages: (readonly Operation[])[] = [];
    let before: number | undefined;
    for (let n = 0; n < 1000; n++) {
      const page = historyPage(stores.port, seat, { limit: 5, ...(before !== undefined ? { before } : {}) });
      pages.unshift(page.ops);
      if (page.earlier === undefined) break;
      before = page.earlier;
    }
    const paged = JSON.stringify(pages.flat());
    if (paged !== served) return `paging the history as ${seat.id} through the port served ${paged.slice(0, 400)}, and the store in memory ${served.slice(0, 400)}`;
    for (const said of ["replaced-value", "taken-out", "room_seen"]) if (paged.includes(said)) return `paging the history as ${seat.id} served ${JSON.stringify(said)}`;
  }
  return undefined;
}

/**
 * HISTORY AT ANY DEPTH, AND BACK AND FORTH (Graview HQ
 * feature:f-port-log-page-for-a-seat): the distance app with a change to
 * what the guest sees and to what it does not, a long run of changes after
 * them it never sees, and an undo of the first at the end. Every page, read
 * back from the head and forward from the first change, is the store in
 * memory's log as it serves the seat, and the page of the first changes
 * reads fewer rows than the changes between it and the head.
 */
export function pagesHistoryAtAnyDepth(makePort: () => StoragePort, later = 400): string | undefined {
  const stores = distanceStores(makePort());
  const system: Principal = { kind: "system" };
  const act = (name: string, args: Record<string, unknown>) => {
    const done = stores.memory.apply({ name, args: args as never }, { author: system });
    stores.port.commitOps(done.ops as readonly Operation[]);
    return done;
  };
  const first = act("rename-task", { id: "task_seen", title: "Seen, renamed" });
  act("rename-task", { id: "task_hidden", title: "Hidden, renamed" });
  const deep = stores.port.head;
  for (let n = 0; n < later; n++) act("rename-desk", { id: n % 2 === 0 ? "desk_hidden" : "desk_seen", title: `Desk ${n}` });
  const back = stores.memory.undo(first.ops.at(-1)!.batch!, { author: system });
  stores.port.commitOps(back.ops as readonly Operation[]);
  for (const seat of [DISTANCE_GUEST, system]) {
    const served = JSON.stringify(logSeenBy(stores.memory, seat));
    const pages: (readonly Operation[])[] = [];
    let before: number | undefined;
    for (let n = 0; n < 10_000; n++) {
      const page = historyPage(stores.port, seat, { limit: 9, ...(before !== undefined ? { before } : {}) });
      pages.unshift(page.ops);
      if (page.earlier === undefined) break;
      before = page.earlier;
    }
    const paged = JSON.stringify(pages.flat());
    if (paged !== served) return `paging the history back as ${seat.id ?? seat.kind} through the port served ${paged.slice(0, 300)}, and the store in memory ${served.slice(0, 300)}`;
    const forward: Operation[] = [];
    for (let from: number | undefined = 0, n = 0; from !== undefined && n < 10_000; n++) {
      const page: PortHistoryPage = historyPage(stores.port, seat, { from, limit: 11 });
      forward.push(...page.ops);
      from = page.later;
    }
    if (JSON.stringify(forward) !== served) return `paging the history forward as ${seat.id ?? seat.kind} through the port did not serve the log the store in memory serves the seat`;
  }
  const read = stores.port.rows.read;
  const page = historyPage(stores.port, DISTANCE_GUEST, { before: deep, limit: 2 });
  const rows = stores.port.rows.read - read;
  if (page.ops.length !== 2) return `the page before seq ${deep} held ${page.ops.length} changes, not 2`;
  if (rows >= later) return `the page of the first changes read ${rows} rows, as many as the ${later} changes between it and the head: the port read the log back from the head`;
  return undefined;
}

/** The families the history's moments are kept in (`layout.H`). */
const HISTORY_FAMILIES = ["H", "Hr", "Hl", "Hn", "Hs", "Hq", "Hx", "Hc", "Hk"] as const;

/** How many of the history's moments a port keeps of changes before `seq`, in any of their families. */
export function historyKeptBefore(port: StoragePort, seq: number): number {
  let kept = 0;
  // Each family's keys, read a family at a time by its prefix: a count a test asks for, never a read a page makes.
  for (const family of HISTORY_FAMILIES)
    for (const [key, value] of port.scan({ ...prefixRange([family]), limit: Number.MAX_SAFE_INTEGER })) {
      const tuple = decodeKey(key);
      const family = tuple[0];
      const at = family === "Hx" ? tuple[1] : family === "Hq" || family === "Hn" || family === "Hs" ? decodeNumber(value) : tuple[2];
      if (typeof at === "number" && at < seq) kept++;
    }
  return kept;
}

/**
 * A TRIM TAKES THE HISTORY WITH THE LOG (Graview HQ
 * feature:f-port-log-page-for-a-seat): once the log is trimmed, the port
 * keeps nothing of the changes behind its horizon, and the changes in front
 * of it are paged as the store in memory serves them.
 */
export function trimsHistoryWithTheLog(makePort: () => StoragePort): string | undefined {
  const stores = distanceStores(makePort(), DISTANCE_DEPTH, 0, { undoHorizon: { keepOps: 0, keepDays: 0 } });
  const system: Principal = { kind: "system" };
  for (let n = 0; n < 60; n++) {
    const done = stores.memory.apply({ name: n % 3 === 0 ? "rename-task" : "rename-desk", args: { id: n % 3 === 0 ? "task_seen" : n % 2 === 0 ? "desk_hidden" : "desk_seen", title: `Named-${n}` } as never }, { author: system });
    stores.port.commitOps(done.ops as readonly Operation[]);
  }
  const below = stores.port.head - 20;
  trimLog(stores.port, { below, archived: below, steps: 1_000 });
  const horizon = stores.port.horizon;
  if (horizon < below) return `the trim stopped at seq ${horizon}, short of ${below}`;
  const kept = historyKeptBefore(stores.port.port, horizon);
  if (kept > 0) return `the port kept ${kept} rows of the history's moments behind its horizon at seq ${horizon}`;
  for (const seat of [DISTANCE_GUEST, system]) {
    const page = historyPage(stores.port, seat, { from: 0, limit: 50 });
    if (page.ops[0]?.seq !== horizon || page.reached !== horizon) return `a page asked from seq 0 began at seq ${page.ops[0]?.seq}, reaching ${page.reached}, not at the horizon at seq ${horizon}`;
    const served = JSON.stringify(logSeenBy(stores.memory, seat).slice(horizon));
    if (JSON.stringify(page.ops) !== served) return `the history in front of the horizon, paged as ${seat.id ?? seat.kind}, was not the log the store in memory serves the seat`;
  }
  return undefined;
}

/**
 * A PORT'S FINGERPRINT IS CORE'S (Graview HQ feature:f-port-snapshot-hash):
 * `snapshotHash` of the store in memory's graph, taken through the port in
 * steps of any size, and another once a record differs.
 */
export function fingerprintsAsInMemory(makePort: () => StoragePort): string | undefined {
  const stores = distanceStores(makePort());
  const wanted = graphHash(stores.memory.graph);
  for (const entries of [1, 7, 1_000]) {
    const found = snapshotHashOf(stores.port.port, { entries });
    if (found !== wanted) return `the fingerprint through the port, ${entries} a step, was ${found}, and core's of the same graph ${wanted}`;
  }
  const done = stores.memory.apply({ name: "rename-task", args: { id: "task_seen", title: "Changed" } as never }, { author: { kind: "system" } });
  stores.port.commitOps(done.ops as readonly Operation[]);
  const changed = snapshotHashOf(stores.port.port, { entries: 5 });
  if (changed === wanted) return "a record renamed left the fingerprint through the port as it was";
  if (changed !== graphHash(stores.memory.graph)) return "once a record was renamed, the fingerprint through the port was not core's of the same graph";
  return undefined;
}

/** The distance app over `port`, each batch's keys kept, renamed `times` times through it as the store in memory renames them. */
function renamedThrough(makePort: () => StoragePort, times: number) {
  const inner = makePort();
  const batches: Key[][] = [];
  const port: StoragePort = {
    get: (keys) => inner.get(keys),
    scan: (range) => inner.scan(range),
    formats: () => inner.formats(),
    batch: (writes, expect) => {
      batches.push(writes.map((write) => ("put" in write ? write.put : "delete" in write ? write.delete : write.deleteRange.from)));
      inner.batch(writes, expect);
    },
  };
  const stores = distanceStores(port, DISTANCE_DEPTH, 0, { undoHorizon: { keepOps: 0, keepDays: 0 } });
  const system: Principal = { kind: "system" };
  const rename = (n: number) => {
    const done = stores.memory.apply({ name: n % 3 === 0 ? "rename-task" : "rename-desk", args: { id: n % 3 === 0 ? "task_seen" : n % 2 === 0 ? "desk_hidden" : "desk_seen", title: `Named ${n}` } as never }, { author: system });
    stores.port.commitOps(done.ops as readonly Operation[]);
  };
  for (let n = 0; n < times; n++) rename(n);
  const afresh = () => openPortStore<AnySchema>({ port, app: stores.app, now: () => "2026-06-01T12:00:00.000Z" });
  return { memory: stores.memory, store: stores.port, inner, batches, rename, afresh, system };
}

/** Where a store over the port says the moments begin, each seat's history paged back through it, and its fingerprint, against what they should be: what is wrong, said. */
function historyAsInMemory(store: PortStore<AnySchema>, memory: Store<AnySchema>, from: number, where: string): string | undefined {
  if (momentsFrom(store) !== from) return `${where}, the port said its moments begin at seq ${momentsFrom(store)}, not at seq ${from}`;
  for (const seat of [DISTANCE_GUEST, { kind: "system" } as Principal]) {
    const pages: (readonly Operation[])[] = [];
    let before: number | undefined;
    for (let n = 0; n < 10_000; n++) {
      const page = historyPage(store, seat, { limit: 7, ...(before !== undefined ? { before } : {}) });
      pages.unshift(page.ops);
      if (page.earlier === undefined) break;
      before = page.earlier;
    }
    if (JSON.stringify(pages.flat()) !== JSON.stringify(logSeenBy(memory, seat).slice(store.horizon))) return `${where}, the history paged as ${seat.id ?? seat.kind} through the port was not the log the store in memory serves the seat`;
  }
  if (!keepsSnapshotOrder(store.port)) return `${where}, the port asked for the fingerprint's order to be built again`;
  if (snapshotHashOf(store.port) !== graphHash(memory.graph)) return `${where}, the fingerprint through the port was not core's of the same graph`;
  return undefined;
}

const sameKey = (a: Key, b: Key): boolean => a.length === b.length && a.every((byte, at) => byte === b[at]);

/**
 * A CHANGE MOVES NO MARK OF ITS HISTORY (Graview HQ
 * feature:f-port-small-writes-keep-fewer-history-rows): where the moments
 * are whole and where the fingerprint's order is are read from the trail
 * each change keeps, so a rename writes neither mark, and a store opened
 * afresh says the moments begin where the one that wrote them does, pages
 * each seat's history as the store in memory serves it, and takes the
 * fingerprint without building its order again.
 */
export function keepsHistoryWholeWithoutAMark(makePort: () => StoragePort): string | undefined {
  const made = renamedThrough(makePort, 12);
  const last = made.batches.at(-1) ?? [];
  for (const [mark, name] of [[HISTORY_AT, "history-at"], [SNAPSHOT_ORDER_AT, "z-at"]] as const) if (last.some((key) => sameKey(key, mark))) return `a rename through the port wrote the ${name} mark`;
  return historyAsInMemory(made.store, made.memory, 0, "after twelve renames") ?? historyAsInMemory(made.afresh(), made.memory, 0, "through a store opened afresh after twelve renames");
}

/**
 * THE HISTORY STAYS WHOLE ACROSS A TRIM (Graview HQ
 * feature:f-port-small-writes-keep-fewer-history-rows): right after a trim
 * as far as the head allows (the last change stays in front of it), and
 * after the change that follows it, the moments begin where they began,
 * each seat's history in front of the horizon is the store in memory's,
 * and the fingerprint is core's without its order built again.
 */
export function keepsHistoryWholeAcrossATrim(makePort: () => StoragePort): string | undefined {
  const made = renamedThrough(makePort, 30);
  const head = made.store.head;
  for (let calls = 0, trimmed = trimLog(made.store, { below: head, archived: head, steps: 1_000 }); !trimmed.done && calls < 1_000; calls++) trimmed = trimLog(made.store, { below: head, archived: head, steps: 1_000 });
  if (made.store.horizon !== head - 1) return `a trim to the head stopped at seq ${made.store.horizon}, not at seq ${head - 1}, the last change`;
  const trimmed = historyAsInMemory(made.store, made.memory, 0, "right after a trim") ?? historyAsInMemory(made.afresh(), made.memory, 0, "through a store opened afresh right after a trim");
  if (trimmed) return trimmed;
  made.rename(30);
  return historyAsInMemory(made.store, made.memory, 0, "after a change that followed a trim");
}

/**
 * A PORT WRITTEN BY 0.4.15 OR BY A BUILD THAT KEPT NO MOMENTS (Graview HQ
 * feature:f-port-small-writes-keep-fewer-history-rows): with the marks as
 * 0.4.15 left them, moved on by every change, the moments are whole from
 * where they began and the fingerprint is core's, before and after this
 * version writes; with a change written as a build that keeps no history
 * writes it, the op and the head alone, the moments begin again with the
 * next change and the fingerprint's order is built again before a
 * fingerprint is taken, each seat's history paged as the store in memory
 * serves it throughout.
 */
export function readsHistoryAsEarlierVersionsLeftIt(makePort: () => StoragePort): string | undefined {
  const made = renamedThrough(makePort, 12);
  const head = made.store.head;
  made.inner.batch([{ put: HISTORY_AT, value: encodeNumber(head) }, { put: SNAPSHOT_ORDER_AT, value: encodeNumber(head) }], { head });
  const left = historyAsInMemory(made.afresh(), made.memory, 0, "with the marks as 0.4.15 left them");
  if (left) return left;
  made.rename(12);
  const wrote = historyAsInMemory(made.afresh(), made.memory, 0, "once this version wrote to a port 0.4.15 wrote");
  if (wrote) return wrote;
  // A change as a build that keeps no history writes it: the op in the log and the head moved, no row of its history. It renames a record the next change renames again, so the graph is the same either way.
  const raw = made.memory.apply({ name: "rename-task", args: { id: "task_seen", title: "Written without history" } as never }, { author: made.system }).ops as readonly Operation[];
  const without = raw[0]!.seq;
  made.inner.batch([{ put: layout.log.entry(without), value: new TextEncoder().encode(JSON.stringify(raw[0])) }, { put: HEAD_KEY, value: encodeNumber(without + 1) }], { head: without });
  const store = made.afresh();
  if (momentsFrom(store) !== store.head) return `after a change written without history, the port said its history begins at seq ${momentsFrom(store)}, not at the head`;
  if (keepsSnapshotOrder(made.inner)) return "after a change written without keeping the fingerprint's order, the port took a fingerprint without building it again";
  const done = made.memory.apply({ name: "rename-task", args: { id: "task_seen", title: "After" } as never }, { author: made.system });
  store.commitOps(done.ops as readonly Operation[]);
  for (let steps = 0; steps < 1_000 && !stepSnapshotOrder(made.inner, { entries: 16 }).done; ) steps++;
  return historyAsInMemory(store, made.memory, without + 1, "once a change followed one written without moments");
}

/**
 * THE HISTORY BUILT AGAIN BELOW WHERE IT BEGAN AGAIN (Graview HQ
 * feature:f-port-history-rebuilt-after-rollback): after a change written as
 * a build that keeps no history writes it, the history begins again with the
 * next change; its rebuild, in steps of a few rows, writes that change's
 * moments from the log and reaches back to the first change, each step
 * moving where the history begins down and never up, and each seat's
 * history is then paged on the moments as the store in memory serves it,
 * the fingerprint core's once its order is built again.
 */
export function rebuildsHistoryBelowWhereItBeganAgain(makePort: () => StoragePort): string | undefined {
  const made = renamedThrough(makePort, 12);
  // A change as a build that keeps no history writes it: the op in the log and the head moved, no row of its history. It renames a record the next change renames again, so the graph is the same either way.
  const raw = made.memory.apply({ name: "rename-task", args: { id: "task_seen", title: "Written without history" } as never }, { author: made.system }).ops as readonly Operation[];
  const without = raw[0]!.seq;
  made.inner.batch([{ put: layout.log.entry(without), value: new TextEncoder().encode(JSON.stringify(raw[0])) }, { put: HEAD_KEY, value: encodeNumber(without + 1) }], { head: without });
  const store = made.afresh();
  const done = made.memory.apply({ name: "rename-task", args: { id: "task_seen", title: "After" } as never }, { author: made.system });
  store.commitOps(done.ops as readonly Operation[]);
  if (momentsFrom(store) !== without + 1) return `after a change written without history, the port said its history begins at seq ${momentsFrom(store)}, not at seq ${without + 1}`;
  let from = store.head;
  for (let steps = 0; ; steps++) {
    if (steps >= 1_000) return "the history's rebuild took a thousand steps of four rows";
    const step = stepHistoryRebuild(made.inner, { limit: 4 });
    if (step.from > from) return `a step of the history's rebuild moved where it begins up, from seq ${from} to seq ${step.from}`;
    from = step.from;
    if (!step.done) continue;
    if (step.from !== 0 || step.stopped !== undefined) return `the history's rebuild stopped at seq ${step.from}${step.stopped ? ` (${step.stopped.words})` : ""}, not at the first change`;
    break;
  }
  for (let steps = 0; steps < 1_000 && !stepSnapshotOrder(made.inner, { entries: 16 }).done; ) steps++;
  return historyAsInMemory(store, made.memory, 0, "once the history was built again below a change written without moments") ?? historyAsInMemory(made.afresh(), made.memory, 0, "through a store opened afresh once the history was built again");
}
