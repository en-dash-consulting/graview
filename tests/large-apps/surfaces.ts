/**
 * THE FIRST SURFACES THE ORACLE HOLDS (Graview HQ feature:f-large-app-suite):
 * each a function of a store and a seat that a 0.4 row of
 * `docs/larger-apps-inventory.json` will move onto a paged graph. Each
 * answers as plain data, ids and words, so two stores' answers compare.
 */
import { logSeenBy, type AnySchema, type GraviewApp, type GraphReader, type Principal, type Store } from "@graview/core";
import { countSeen } from "@graview/core/count";
import { arrangeable } from "@graview/core/arrange";
import { describePlace } from "@graview/core/describe";
import { search } from "@graview/core/search";
import { shownList } from "@graview/core/shown";
import { answerInApp } from "@graview/hub/runtime/in-app";
import { relatedNodes } from "../../packages/layout/src/related.js";
import { TODAY, type Surface } from "./oracle.js";

/** The words the find surfaces look for: a word many records hold, a part of one, and a word only the record the last live act renamed holds. */
export const FOUND_WORDS = ["amber", "lant", "marigold"] as const;

const kindsOf = (store: Store<AnySchema>): readonly string[] => store.schema.kinds as readonly string[];

/** `search`: the Find box, a list's filter and the hub's find read through it. */
export const searchSurface: Surface = {
  name: "search",
  answer: (store, seat) =>
    FOUND_WORDS.map((words) => {
      const found = search(store, words, { principal: seat, today: TODAY });
      return { words, hits: found.hits.map((hit) => ({ ...hit })) };
    }),
};

/** A kind's sighted count: every number a seat is shown of a kind (totals, districts, the Graverse's facts). */
export const countSurface: Surface = {
  name: "a kind's sighted count",
  answer: (store, seat) => {
    const seen = store.seenBy(seat).graph;
    return Object.fromEntries(kindsOf(store).map((kind) => [kind, seen.count(kind)]));
  },
};

/**
 * `countSeen`: the sighted count every surface that says a number asks (Graview HQ feature:f-sighted-count) —
 * each kind, a filter on a field, and what a relation joins to the first project the seat sees.
 */
export const countSeenSurface: Surface = {
  name: "countSeen",
  answer: (store, seat) => {
    const project = store.seenBy(seat).graph.nodesOfKind("project" as never).map((node) => node.id).sort()[0];
    return {
      kinds: Object.fromEntries(kindsOf(store).map((kind) => [kind, countSeen(store, seat, { kind })])),
      todo: countSeen(store, seat, { kind: "task", where: { status: "todo" } }),
      published: countSeen(store, seat, { kind: "project", where: { published: true } }),
      ...(project ? { around: countSeen(store, seat, { kind: "task", linkedTo: { id: project, relation: "partOf" } }) } : {}),
    };
  },
};

/** `logSeenBy`: history, the wire's tail and the hub's changes by kind, from the seq the live store's log begins at. */
export const logSurface = (horizon: number): Surface => ({
  name: "logSeenBy",
  answer: (store, seat) => logSeenBy(store, seat).filter((op) => op.seq >= horizon),
});

/** A list's arrange: the seat's tasks sorted by due date and grouped by state, as the list page shows them. */
export const listSurface: Surface = {
  name: "a list's arrange",
  answer: (store, seat) => {
    const seen = store.seenBy(seat);
    const shown = shownList({
      schema: seen.schema as AnySchema,
      graph: seen.graph as never,
      kind: "task",
      nodes: seen.graph.nodesOfKind("task") as never,
      arrangement: { sort: { by: "due", direction: "asc", then: { by: "label", direction: "asc" } }, group: { by: "status" }, filter: [{ key: "is", value: "any" }] },
      offers: arrangeable(seen.schema as AnySchema, "task"),
      today: TODAY,
    });
    return shown.groups.map((group) => ({ key: group.key, label: group.label, ids: group.nodes.map((node) => node.id) }));
  },
};

/** `describePlace`: what an agent is told of the tasks place, as this seat, counts and records. (`describeApp` reads only the declaration, so it has nothing to compare.) */
export const describeSurface: Surface = {
  name: "describePlace",
  answer: (store, seat, app) => {
    const place = describePlace(store, seat, "tasks", { app, today: TODAY });
    return place.ok ? place.description.text : place;
  },
};

/** The hub's in-app `facts`: counts per kind, the label sketch, unlinked and changes by kind. */
export const factsSurface: Surface = {
  name: "the hub's facts",
  answer: (store, seat, app) => answerInApp(store, app, seat, { q: "facts", budget: {} }, { now: () => 0, today: TODAY }),
};

/** The hub's in-app `find` and its summary. */
export const findSurface: Surface = {
  name: "the hub's find",
  answer: (store, seat, app) => FOUND_WORDS.map((words) => answerInApp(store, app, seat, { q: "find", words, conditions: [], limit: 50, budget: {} }, { now: () => 0, today: TODAY })),
};

/** `relatedNodes`: Nearby around a project the seat sees, and around one of its tasks, every relation and one named. */
export const nearbySurface: Surface = {
  name: "relatedNodes",
  answer: (store, seat) => {
    const seen = store.seenBy(seat);
    const graph = seen.graph as unknown as GraphReader;
    const focusOf = (kind: string) => graph.nodesOfKind(kind).map((node) => node.id).sort()[0];
    return ["project", "task", "member"].flatMap((kind) => {
      const id = focusOf(kind);
      const focus = id ? graph.getNode(id) : undefined;
      if (!focus) return [{ kind, focus: null }];
      return [null, kind === "project" ? "partOf" : "assignees"].map((relation) => ({
        kind,
        focus: focus.id,
        relation,
        related: relatedNodes(graph as never, seen.schema as AnySchema, focus as never, relation).map((one) => ({ id: one.node.id, via: one.via ?? null })),
      }));
    });
  },
};

/** Every surface the oracle holds today. */
export const surfacesFor = (horizon: number): readonly Surface[] => [searchSurface, countSurface, countSeenSurface, logSurface(horizon), listSurface, describeSurface, factsSurface, findSurface, nearbySurface];

export type { GraviewApp, Principal };
