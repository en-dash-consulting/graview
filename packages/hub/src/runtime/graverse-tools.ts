import { applyPlan, bookmarkRecord, forgetKept, keptIn, linkRecords, makeCollection, planBulkEdit, planChange, planMerge, planMove, runSavedSearch, saveSearch, undoPlanPart, type GraverseOptions, type PartAsked, type PlannedAct } from "./graverse.js";
import { refusal, text, type UniverseTool, type UniverseToolResult } from "./tool.js";
import { isRefused, type AppAddress, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * THE GRAVERSE'S TOOLS, transport-free (Graview HQ
 * feature:f-graverse-app-and-plans): what a person keeps across apps — read,
 * bookmarked, collected, saved, run again, linked, forgotten — and plans
 * that change several apps as one piece of work: planned (each part
 * previewed in its app), applied app by app, resumed, and taken back one
 * app's part at a time. The local hub mounts them on its /mcp beside the
 * universe's three, and its page asks the same tools; Cloud mounts them
 * where it keeps a Graverse app. Each call is admitted (`graverse`) once,
 * before it reads anything, and reads and changes only within the apps the
 * host says it reaches (`within`).
 */

export interface GraverseToolsOptions<Call = unknown> {
  /** The host's note on text people wrote, said with every answer that carries any. */
  readonly untrusted?: string;
  /**
   * THE APPS A CALL REACHES, by the host's address (a conversation limited
   * to some apps): what is kept of any other is left out of every answer
   * and counted, and no other app is read or changed
   * (`GraverseOptions.within`). Undefined, every app the host opens.
   */
  readonly within?: (call: Call) => readonly AppAddress[] | undefined;
}

const object = (properties: Record<string, unknown>, required: readonly string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const RECORD = { type: "string", description: "A record of any app, named whole: @<space>/<app>/<kind>:<id>, as a find's result names it (its app's address, then its kind and id)." };
const ACTS = {
  type: "array",
  description: "The acts it runs in that app, in order, as one change there: each { act, args }, the act's name in that app and its arguments.",
  items: object({ act: { type: "string" }, args: { type: "object" } }, ["act", "args"]),
};

function answered<T extends { readonly said: string }>(answer: T | Refused, untrusted?: string): UniverseToolResult {
  if (isRefused(answer)) return refusal(answer);
  return { text: answer.said, structured: { ...(answer as unknown as Record<string, unknown>), ...(untrusted ? { untrusted } : {}) } };
}

const strings = (value: unknown, most = 200): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string" && one.trim() !== "").slice(0, most) : []);
const record = (value: unknown): Readonly<Record<string, unknown>> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

function actsOf(value: unknown): PlannedAct[] {
  return (Array.isArray(value) ? value : []).slice(0, 201).map((one) => ({ act: text(record(one)["act"], 100) ?? "", args: record(record(one)["args"]) }));
}

function partsOf(value: unknown): PartAsked[] {
  return (Array.isArray(value) ? value : []).slice(0, 21).map((one) => {
    const part = record(one);
    const title = text(part["title"], 200);
    return { app: text(part["app"], 200) ?? "", ...(title ? { title } : {}), acts: actsOf(part["acts"]) };
  });
}

/** The Graverse's tools over a host; `seatOf` says who a call is from. */
export function graverseTools<H, Call = unknown>(host: UniverseHost<H>, seatOf: (call: Call) => UniverseSeat<H>, options: GraverseToolsOptions<Call> = {}): readonly UniverseTool<Call>[] {
  const note = options.untrusted;
  // One call's reach, said once per call.
  const reach = (call: Call): GraverseOptions => {
    const within = options.within?.(call);
    return within ? { within } : {};
  };
  return [
    {
      name: "graverse_kept",
      title: "What is kept across apps",
      description:
        "Everything this person keeps across their apps, in their Graverse app: bookmarks (each record read in its own app as they see it now, or said gone), collections, saved searches, links between records of two apps, and plans with each app's part and whether it is done, failed or pending.",
      inputSchema: object({}),
      readOnly: true,
      async run(_args, call) {
        return answered(await keptIn(host, seatOf(call), reach(call)), note);
      },
    },
    {
      name: "bookmark_record",
      title: "Bookmark a record",
      description: "Keep a record of any app in the Graverse, under its own title unless one is given; with `collection`, in that collection (made when it is new).",
      inputSchema: object({ record: RECORD, title: { type: "string" }, note: { type: "string" }, collection: { type: "string", description: "A collection's name or id." } }, ["record"]),
      readOnly: false,
      async run(args, call) {
        const said = { record: text(args["record"], 600) ?? "", ...(text(args["title"], 200) ? { title: text(args["title"], 200)! } : {}), ...(text(args["note"], 2_000) ? { note: text(args["note"], 2_000)! } : {}), ...(text(args["collection"], 200) ? { collection: text(args["collection"], 200)! } : {}) };
        return answered(await bookmarkRecord(host, seatOf(call), said, reach(call)));
      },
    },
    {
      name: "make_collection",
      title: "Make a collection",
      description: "A collection gathers bookmarks; bookmark_record puts one in it.",
      inputSchema: object({ name: { type: "string" }, note: { type: "string" } }, ["name"]),
      readOnly: false,
      async run(args, call) {
        return answered(await makeCollection(host, seatOf(call), { name: text(args["name"], 200) ?? "", ...(text(args["note"], 2_000) ? { note: text(args["note"], 2_000)! } : {}) }, reach(call)));
      },
    },
    {
      name: "save_search",
      title: "Save a search",
      description: "Keep a find across every app (the words find_everywhere takes: conditions, kind:, app: and space: too) to run again with run_saved_search.",
      inputSchema: object({ query: { type: "string" }, name: { type: "string" } }, ["query"]),
      readOnly: false,
      async run(args, call) {
        return answered(await saveSearch(host, seatOf(call), { query: text(args["query"], 500) ?? "", ...(text(args["name"], 200) ? { name: text(args["name"], 200)! } : {}) }, reach(call)));
      },
    },
    {
      name: "run_saved_search",
      title: "Run a saved search again",
      description: "Run a saved search (by its id, name or words) across every app again, as find_everywhere does, and keep when it ran and how many it found.",
      inputSchema: object({ search: { type: "string" } }, ["search"]),
      readOnly: false,
      async run(args, call) {
        const ran = await runSavedSearch(host, seatOf(call), { search: text(args["search"], 500) ?? "" }, { ...(note ? { untrusted: note } : {}), ...reach(call) });
        return isRefused(ran) ? refusal(ran) : { text: `${ran.search.name}: ${ran.answer.said}`, structured: ran as unknown as Record<string, unknown> };
      },
    },
    {
      name: "link_records",
      title: "Link two records of any apps",
      description: "Join two records, each of any app, in the Graverse, with a line saying why. Neither app changes.",
      inputSchema: object({ from: RECORD, to: RECORD, says: { type: "string", description: "Why they are linked." } }, ["from", "to"]),
      readOnly: false,
      async run(args, call) {
        return answered(await linkRecords(host, seatOf(call), { from: text(args["from"], 600) ?? "", to: text(args["to"], 600) ?? "", ...(text(args["says"], 200) ? { says: text(args["says"], 200)! } : {}) }, reach(call)));
      },
    },
    {
      name: "forget_kept",
      title: "Forget something kept",
      description: "Take a bookmark, a collection, a saved search, a link or a plan out of the Graverse, by its id. The record it named is not touched.",
      inputSchema: object({ id: { type: "string" } }, ["id"]),
      readOnly: false,
      async run(args, call) {
        return answered(await forgetKept(host, seatOf(call), { id: text(args["id"], 200) ?? "" }, reach(call)));
      },
    },
    {
      name: "plan_change",
      title: "Plan a change to several apps",
      description:
        "Keep a change to several apps as a plan: one part per app, each a list of that app's acts run as one change there. Each part is previewed in its app first and nothing changes; apply_plan applies it app by app. Use it for any cleanup the other plan_ tools do not say: a fix, a field set, a record made.",
      inputSchema: object({ title: { type: "string", description: "What the plan does, in a sentence." }, parts: { type: "array", items: object({ app: { type: "string", description: "The app's address, @space/app." }, title: { type: "string" }, acts: ACTS }, ["app", "acts"]) } }, ["title", "parts"]),
      readOnly: false,
      async run(args, call) {
        return answered(await planChange(host, seatOf(call), { title: text(args["title"], 200) ?? "", parts: partsOf(args["parts"]) }, reach(call)));
      },
    },
    {
      name: "plan_merge",
      title: "Plan merging duplicates",
      description: "Plan merging duplicate records of one kind in one app: each of `drop` into `keep`, which takes their links; each dropped one is archived there, never lost.",
      inputSchema: object({ app: { type: "string" }, kind: { type: "string" }, keep: { type: "string", description: "The id of the record kept." }, drop: { type: "array", items: { type: "string" }, description: "The ids merged into it." }, title: { type: "string" } }, ["app", "kind", "keep", "drop"]),
      readOnly: false,
      async run(args, call) {
        return answered(await planMerge(host, seatOf(call), { app: text(args["app"], 200) ?? "", kind: text(args["kind"], 100) ?? "", keep: text(args["keep"], 200) ?? "", drop: strings(args["drop"]), ...(text(args["title"], 200) ? { title: text(args["title"], 200)! } : {}) }, reach(call)));
      },
    },
    {
      name: "plan_bulk_edit",
      title: "Plan setting fields on many records",
      description: "Plan setting the same fields to the same values on many records of one kind in one app, as one change there.",
      inputSchema: object({ app: { type: "string" }, kind: { type: "string" }, records: { type: "array", items: { type: "string" } }, set: { type: "object", description: "The fields and their values." }, title: { type: "string" } }, ["app", "kind", "records", "set"]),
      readOnly: false,
      async run(args, call) {
        return answered(await planBulkEdit(host, seatOf(call), { app: text(args["app"], 200) ?? "", kind: text(args["kind"], 100) ?? "", records: strings(args["records"]), set: record(args["set"]), ...(text(args["title"], 200) ? { title: text(args["title"], 200)! } : {}) }, reach(call)));
      },
    },
    {
      name: "plan_move",
      title: "Plan moving records to another app",
      description:
        "Plan moving records of a kind from one app to another, each keeping its identity: made in `to` under the same kind and id, set aside (archived) in `from`, and every bookmark and link in the Graverse pointed at it in `to`. With no records named, every one of the kind you see there. The kind must be declared in `to` first.",
      inputSchema: object({ from: { type: "string" }, to: { type: "string" }, kind: { type: "string" }, records: { type: "array", items: { type: "string" }, description: "The ids to move; every one of the kind when left out." }, act: { type: "string", description: "The act that makes the kind in `to`, when it is not add-<kind>." }, title: { type: "string" } }, ["from", "to", "kind"]),
      readOnly: false,
      async run(args, call) {
        const records = strings(args["records"]);
        return answered(
          await planMove(host, seatOf(call), {
            from: text(args["from"], 200) ?? "",
            to: text(args["to"], 200) ?? "",
            kind: text(args["kind"], 100) ?? "",
            ...(records.length > 0 ? { records } : {}),
            ...(text(args["act"], 100) ? { act: text(args["act"], 100)! } : {}),
            ...(text(args["title"], 200) ? { title: text(args["title"], 200)! } : {}),
          }, reach(call)),
        );
      },
    },
    {
      name: "apply_plan",
      title: "Apply a plan, app by app",
      description:
        "Apply a plan (by id or title) app by app, from the first part not done: each part lands as one change in its app, as an ordinary act there. A part refused there is marked failed with that app's words and the plan stops; applying it again resumes there. What landed stays, each part undoable on its own.",
      inputSchema: object({ plan: { type: "string" } }, ["plan"]),
      readOnly: false,
      async run(args, call) {
        return answered(await applyPlan(host, seatOf(call), { plan: text(args["plan"], 200) ?? "" }, reach(call)));
      },
    },
    {
      name: "undo_plan_part",
      title: "Take back one app's part of a plan",
      description: "Take back one app's part of a plan (by the part's id or the app's address), or every part that landed, the last first, when no part is named. A part a later change in its app rests on is refused in that app's words.",
      inputSchema: object({ plan: { type: "string" }, part: { type: "string", description: "The part's id, or its app's address." } }, ["plan"]),
      readOnly: false,
      async run(args, call) {
        return answered(await undoPlanPart(host, seatOf(call), { plan: text(args["plan"], 200) ?? "", ...(text(args["part"], 200) ? { part: text(args["part"], 200)! } : {}) }, reach(call)));
      },
    },
  ];
}
