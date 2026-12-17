import { linkedKeyOf, parseLinkedKey, type LinkedRecord, type LinkedRecordAnswer, type Principal } from "@graview/core";
import { admit, askWithin, counted } from "./fan.js";
import { findEverywhere, type FindOptions } from "./find.js";
import { appFor, universeLinkedRecords, type UniverseLinkedRecords } from "./linked.js";
import { isRefused, type Admitted, type AppAddress, type AppActs, type EverywhereAnswer, type FarWrite, type FarWritten, type ReachedApp, type Refused, type UniverseHost, type UniverseLimits, type UniverseSeat } from "./types.js";

/*
 * THE GRAVERSE APP (Graview HQ feature:f-graverse-app-and-plans, FR-247).
 *
 * What a person keeps across their apps is itself an ordinary Graview app,
 * declared here (`GRAVERSE_DOCUMENT`) and kept where the host keeps a
 * person's own things — locally in `~/.graview/graverse/`, outside any
 * repository, so it is this machine's alone. Its kinds:
 *
 *  - a BOOKMARK holds any record in any app (`"to": ["@*"]`, a value
 *    `@<address>/<kind>:<id>`), read as the person whenever it is shown;
 *  - a COLLECTION gathers bookmarks;
 *  - a SAVED SEARCH is a find across every app, run again with a press;
 *  - a LINK joins two records of two apps, with a line saying why;
 *  - a PLAN is a change to several apps as one piece of work, kept with a
 *    PLAN PART for each app.
 *
 * Everything here goes through the host (`UniverseHost`): what is kept is
 * read with the `linked` question as the person, and written as an act in
 * the Graverse app through `act` (`FarWrite`), as any far write is. Nothing
 * here reaches a `node:` builtin.
 *
 * A PLAN cannot be all or nothing — each app is its own store — so it is
 * applied app by app, in order, each app's part in one batch there (all of
 * that part or none of it) as an ordinary act of that app, as the seat the
 * host holds there. Each part is marked done, suggested, failed or pending
 * the moment it lands, so a plan stopped by a refusal or a closed laptop is
 * applied again from the first part not done; and each done part keeps the
 * batch it made there, so that app's part alone can be taken back.
 *
 * SAFE ON A HOST (Graview HQ feature:f-graverse-plans-safe-on-hosts): each
 * part carries its own key (`partKey`), the same on every try, so a part
 * applied again — after an answer that did not come in time, or a status
 * the Graverse app did not keep — lands once, and its app answers with the
 * batch it made the first time; an answer that did not come is unknown,
 * never refused. Taking a part back takes back only what that plan's part
 * made, a suggested part withdrawn from its app's tray. One call is
 * admitted once, and reads and changes only within the reach it is given
 * (`GraverseOptions.within`).
 */

/** Where the local hub keeps the Graverse app, by address, unless the registry already holds one. */
export const GRAVERSE_ADDRESS: AppAddress = "@me/graverse";

/** The Graverse app's kinds. */
export const GRAVERSE_KINDS = ["bookmark", "collection", "saved-search", "link", "plan", "plan-part"] as const;

/** The most of each kind a reading of the Graverse app reads. */
export const MOST_KEPT = 500;

/** The most records one move or one cleanup plans in one app. */
export const MOST_PLANNED = 200;

const anyRecord = (description: string) => ({ to: ["@*"], cardinality: "one", description });

/** The Graverse app, declared as a document: what the hub writes into `~/.graview/graverse/app.json`. */
export const GRAVERSE_DOCUMENT: Readonly<Record<string, unknown>> = {
  format: "graview-document",
  formatVersion: 1,
  name: "Graverse",
  address: GRAVERSE_ADDRESS,
  description: "What you keep across your apps: bookmarks of records in any app, collections of them, searches to run again, links between records of two apps, and plans that change several apps as one piece of work.",
  kinds: {
    bookmark: {
      noun: "bookmark",
      plural: "bookmarks",
      label: "{title}",
      glance: ["note"],
      fields: { title: { type: "string", required: true, description: "What it is called here" }, note: { type: "text", description: "Why it is kept" } },
      edges: { record: anyRecord("the record it keeps, in any app"), in: { to: ["collection"], cardinality: "many", description: "the collections it is in", inverse: "the bookmarks in it" } },
    },
    collection: {
      noun: "collection",
      plural: "collections",
      label: "{name}",
      glance: ["note"],
      fields: { name: { type: "string", required: true }, note: { type: "text" } },
    },
    "saved-search": {
      noun: "saved search",
      plural: "saved searches",
      label: "{name}",
      glance: ["query", "found"],
      fields: {
        name: { type: "string", required: true },
        query: { type: "string", required: true, description: "The words find_everywhere is asked, conditions and app: too" },
        ran: { type: "string", description: "When it was last run" },
        found: { type: "integer", description: "How many records it found the last time" },
      },
    },
    link: {
      noun: "link",
      plural: "links",
      label: "{says}",
      fields: { says: { type: "string", required: true, description: "Why the two are linked" } },
      edges: { from: anyRecord("one record, in any app"), to: anyRecord("the other record, in any app") },
    },
    plan: {
      noun: "plan",
      plural: "plans",
      label: "{title}",
      glance: ["status", "said"],
      fields: {
        title: { type: "string", required: true },
        status: { type: "enum", options: ["draft", "partly", "done", "undone"], default: "draft", description: "draft until applied; partly while some part is not done" },
        said: { type: "text", description: "What became of it, the last time" },
      },
    },
    "plan-part": {
      noun: "plan part",
      plural: "plan parts",
      label: "{title}",
      glance: ["app", "status", "said"],
      fields: {
        title: { type: "string", required: true },
        app: { type: "string", required: true, description: "The app this part changes, by address" },
        order: { type: "integer", required: true },
        acts: { type: "text", required: true, description: "The acts it runs there, as JSON: [{ act, args }]" },
        status: { type: "enum", options: ["pending", "done", "suggested", "failed", "undone"], default: "pending" },
        said: { type: "text", description: "What that app said, the last time" },
        undo: { type: "text", description: "The batches it made there, as JSON: what takes it back" },
      },
      edges: { of: { to: ["plan"], cardinality: "one", description: "the plan it is part of", inverse: "its parts" } },
    },
  },
  acts: {
    "add-bookmark": { title: "Bookmark a record", description: "Keep a record of any app here, under a title of your own.", creates: "bookmark" },
    "add-collection": { title: "Add a collection", description: "A collection gathers bookmarks.", creates: "collection" },
    "save-search": { title: "Save a search", description: "Keep a find across every app, to run again.", creates: "saved-search" },
    "add-link": { title: "Link two records", description: "Join two records of any apps, with a line saying why.", creates: "link" },
    "add-plan": { title: "Plan a change", description: "A change to several apps, applied app by app.", creates: "plan" },
    "add-plan-part": { title: "Add a part to a plan", description: "One app's part of a plan: the acts it runs there.", creates: "plan-part" },
  },
};

/* ── what is kept, as read ─────────────────────────────────────────────── */

/** A record of another app as the Graverse names it, and as the person reads it now. */
export interface KeptRef {
  /** `@<address>/<kind>:<id>`, as the field holds it. */
  readonly ref: string;
  readonly address: string;
  readonly kind: string;
  readonly id: string;
  /** "there" as the person sees it; "gone" when it is not there for them; "denied" when they may not open its app. */
  readonly state: "there" | "gone" | "denied";
  readonly label?: string;
  readonly app?: string;
  /** Where it opens: its own page, through the host. */
  readonly href?: string;
}

export interface KeptBookmark {
  readonly id: string;
  readonly title: string;
  readonly note?: string;
  readonly record?: KeptRef;
  /** The collections it is in, by id. */
  readonly collections: readonly string[];
}

export interface KeptCollection {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  /** Its bookmarks, by id. */
  readonly bookmarks: readonly string[];
}

export interface KeptSearch {
  readonly id: string;
  readonly name: string;
  readonly query: string;
  readonly ran?: string;
  readonly found?: number;
}

export interface KeptLink {
  readonly id: string;
  readonly says: string;
  readonly from?: KeptRef;
  readonly to?: KeptRef;
}

/** One act a plan runs in an app: its name there and its arguments. */
export interface PlannedAct {
  readonly act: string;
  readonly args: Readonly<Record<string, unknown>>;
}

export type PartStatus = "pending" | "done" | "suggested" | "failed" | "undone";

export interface KeptPart {
  readonly id: string;
  readonly title: string;
  readonly app: string;
  readonly order: number;
  readonly acts: readonly PlannedAct[];
  readonly status: PartStatus;
  readonly said?: string;
  /** The batches it made in its app: what takes it back. */
  readonly undo: readonly string[];
}

export type PlanStatus = "draft" | "partly" | "done" | "undone";

export interface KeptPlan {
  readonly id: string;
  readonly title: string;
  readonly status: PlanStatus;
  readonly said?: string;
  /** In the order they apply. */
  readonly parts: readonly KeptPart[];
}

/** Everything the person keeps across apps, as they read it now. */
export interface Kept {
  /** The Graverse app's address, or null while they have none (nothing kept yet). */
  readonly address: AppAddress | null;
  /** Where it opens as an app of its own. */
  readonly url?: string;
  readonly bookmarks: readonly KeptBookmark[];
  readonly collections: readonly KeptCollection[];
  readonly searches: readonly KeptSearch[];
  readonly links: readonly KeptLink[];
  readonly plans: readonly KeptPlan[];
  /** Read within a narrowed reach (`GraverseOptions.within`): how many bookmarks, links and plans name an app outside it, and are left out. */
  readonly left?: number;
  readonly said: string;
}

/* ── reaching the Graverse app ─────────────────────────────────────────── */

/**
 * WHAT ONE CALL OF THE GRAVERSE IS HELD TO (Graview HQ
 * feature:f-graverse-plans-safe-on-hosts): the apps it reaches. A host whose
 * conversation reaches only some apps says which (`within`), and what is
 * kept of any other app — a bookmark of a record there, a link with an end
 * there, a plan with a part there — is left out of every reading and every
 * change, and counted (`Kept.left`). Unsaid, every app the host opens.
 */
export interface GraverseOptions {
  /** The apps this call reaches, by the host's address. The Graverse app itself is always within. */
  readonly within?: readonly AppAddress[];
}

/** One call of the Graverse: its host and seat, its reach, and its one admission (`graverse`), asked the first time it is needed. */
interface Call<H> {
  readonly host: UniverseHost<H>;
  readonly seat: UniverseSeat<H>;
  readonly within?: ReadonlySet<string>;
  /** The Graverse app's address, once it is opened: always within. */
  home?: AppAddress;
  admitted(): Promise<Admitted | Refused>;
}

function callOf<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, options: GraverseOptions = {}): Call<H> {
  let admitted: Promise<Admitted | Refused> | undefined;
  return { host, seat, ...(options.within ? { within: new Set(options.within) } : {}), admitted: () => (admitted ??= admit(host, seat, "graverse")) };
}

/** Whether an app is within the call's reach. */
const within = <H>(c: Call<H>, address: string): boolean => c.within === undefined || c.within.has(address) || address === c.home;

/** The sentence an app outside the call's reach is refused in. */
const outside = (address: string): Refused => ({ refused: `${address} is not among the apps this conversation reaches.` });

/** Far records read as the seat, under the call's one admission. */
async function readerOf<H>(c: Call<H>): Promise<UniverseLinkedRecords | Refused> {
  const admitted = await c.admitted();
  return isRefused(admitted) ? admitted : universeLinkedRecords(c.host, c.seat, admitted);
}

interface Opened {
  readonly app: ReachedApp;
  readonly principal: Principal;
  readonly limits: UniverseLimits;
}

const NOT_KEPT = "Nothing is kept across apps on this host.";

/** The seat's Graverse app, opened as the seat the host holds there; made first when `make`; null when there is none yet. */
async function graverseApp<H>(c: Call<H>, make: boolean): Promise<Opened | Refused | null> {
  const admitted = await c.admitted();
  if (isRefused(admitted)) return admitted;
  const { host, seat } = c;
  if (!host.graverse) return { refused: NOT_KEPT };
  const address = await host.graverse(seat, { make }).catch((error: unknown): Refused => ({ refused: `The Graverse app could not be ${make ? "made" : "found"}: ${error instanceof Error ? error.message : String(error)}` }));
  if (address === null || isRefused(address)) return address;
  const app = await appFor(host, seat, address);
  if (app === null) return make ? { refused: `The Graverse app at ${address} could not be found.` } : null;
  const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
  if (isRefused(principal)) return { refused: `The Graverse app at ${address} ${principal.refused}.` };
  c.home = app.address;
  return { app, principal, limits: admitted.limits };
}

/** A write whose answer did not come in time: it may yet land there, once at most (its key). */
export interface Unknown {
  readonly as: "unknown";
  readonly error: string;
}

/** What carrying a write came to: its app's answer, a refusal, or unknown. */
export type Carried = FarWritten | Refused | Unknown;

const isUnknown = (carried: Carried): carried is Unknown => !isRefused(carried) && carried.as === "unknown";

/** Why a write's fate is unknown. */
const NOT_IN_TIME = "it did not answer in time, so it may yet land there (once at most)";

/**
 * One write, carried to an app's door with the host's deadline. A missing
 * door is a refusal; no answer in time, or a throw on the way, is unknown —
 * never refused, since the write may still land there, and its key makes it
 * land once however often it is carried again.
 */
async function carry<H>(c: Call<H>, address: AppAddress, principal: Principal, write: FarWrite, ms: number): Promise<Carried> {
  const { host, seat } = c;
  if (!host.act) return { refused: "This host runs no act in another app." };
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(new Error("deadline")), Math.max(0, ms));
  try {
    return await Promise.race([
      host.act(seat, address, principal, write, control.signal),
      new Promise<never>((_, fail) => control.signal.addEventListener("abort", () => fail(control.signal.reason), { once: true })),
    ]);
  } catch {
    return { as: "unknown", error: NOT_IN_TIME };
  } finally {
    clearTimeout(timer);
  }
}

/** A write in the Graverse app as the person: one change, all or none, under one key however often it is carried. */
function keepWrite(calls: readonly PlannedAct[], basis: string): FarWrite | undefined {
  const [first, ...rest] = calls;
  if (!first) return undefined;
  return {
    key: mintId("keep"),
    act: first.act,
    args: first.args,
    ...(rest.length > 0 ? { also: rest } : {}),
    as: "apply",
    author: { id: "graverse", name: "the Graverse" },
    lineage: { basis: basis.slice(0, 200) },
    via: "graverse",
  };
}

/** Acts in the Graverse app as the person, through the Graverse: one change, all or none. */
async function keep<H>(c: Call<H>, opened: Opened, calls: readonly PlannedAct[], basis: string): Promise<Carried> {
  const write = keepWrite(calls, basis);
  return write ? carry(c, opened.app.address, opened.principal, write, opened.limits.perAppMs) : { as: "unchanged" };
}

const writtenRefusal = (written: Carried): Refused | undefined =>
  isRefused(written)
    ? written
    : written.as === "refused"
      ? { refused: written.error }
      : written.as === "unknown"
        ? { refused: "The Graverse app did not answer in time: it may yet keep it, once at most." }
        : written.as === "suggested"
          ? { refused: "The Graverse app took it as a suggestion, for a person there to accept." }
          : undefined;

/** A fresh id of a kind: `<kind>:<ten letters and digits>`. */
export function mintId(kind: string): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return `${kind}:${[...bytes].map((byte) => byte.toString(36).padStart(2, "0")).join("").slice(0, 10)}`;
}

/* ── reading ───────────────────────────────────────────────────────────── */

const str = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

function jsonList<T>(value: unknown): T[] {
  if (typeof value !== "string" || value === "") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function refOf(value: unknown, answer: LinkedRecordAnswer | undefined): KeptRef | undefined {
  const parsed = parseLinkedKey(value);
  if (!parsed) return undefined;
  const base = { ref: linkedKeyOf(parsed), address: parsed.address, kind: parsed.kind, id: parsed.id };
  if (answer === null || answer === undefined) return { ...base, state: "gone" };
  if ("denied" in answer) return { ...base, state: "denied" };
  return { ...base, state: "there", label: answer.label, ...(answer.app ? { app: answer.app } : {}), ...(answer.href ? { href: answer.href } : {}) };
}

/** What a reading said, in a sentence. */
function keptWords(kept: Omit<Kept, "said">): string {
  if (kept.address === null) return "Nothing is kept across apps yet: bookmark a record from a find, save a search, or link two records, and the Graverse app is made to keep it.";
  const parts = [
    counted(kept.bookmarks.length, "bookmark"),
    counted(kept.collections.length, "collection"),
    counted(kept.searches.length, "saved search", "saved searches"),
    counted(kept.links.length, "link"),
    counted(kept.plans.length, "plan"),
  ];
  const gone = [...kept.bookmarks.map((one) => one.record), ...kept.links.flatMap((one) => [one.from, one.to])].filter((ref) => ref && ref.state !== "there").length;
  const left = kept.left ?? 0;
  return `Kept in ${kept.address}: ${parts.join(", ")}.${gone > 0 ? ` ${counted(gone, "record")} kept here ${gone === 1 ? "is" : "are"} not there for you now.` : ""}${left > 0 ? ` ${counted(left, "more thing", "more things")} kept here ${left === 1 ? "names an app" : "name apps"} this conversation does not reach, and ${left === 1 ? "is" : "are"} left out.` : ""}`;
}

/**
 * EVERYTHING THE PERSON KEEPS ACROSS APPS, AS THEY READ IT NOW: the
 * Graverse app's records, each bookmarked or linked record read in its own
 * app as the person (gone, or denied, where it is not theirs to read). With
 * `within`, only what is kept of those apps: the rest is left out and
 * counted (`left`), and no record of another app is read.
 */
export async function keptIn<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, options: GraverseOptions = {}): Promise<Kept | Refused> {
  return keptWith(callOf(host, seat, options));
}

async function keptWith<H>(c: Call<H>): Promise<Kept | Refused> {
  const opened = await graverseApp(c, false);
  if (isRefused(opened)) return opened;
  const empty = { bookmarks: [], collections: [], searches: [], links: [], plans: [] };
  if (opened === null) return { address: null, ...empty, said: keptWords({ address: null, ...empty }) };
  const reader = await readerOf(c);
  if (isRefused(reader)) return reader;
  const { app, principal, limits } = opened;
  const ask = (question: Parameters<typeof askWithin>[4]) => askWithin(c.host, c.seat, app, principal, question, limits.perAppMs);
  const listed = await ask({ q: "linked", address: app.address, search: { kinds: [...GRAVERSE_KINDS], query: "", limit: MOST_KEPT * GRAVERSE_KINDS.length }, budget: { records: MOST_KEPT * GRAVERSE_KINDS.length } });
  if (!("answer" in listed)) return { refused: `The Graverse app ${"refused" in listed ? listed.refused : "was slow to answer"}.` };
  const records = (listed.answer as { found?: readonly LinkedRecord[] }).found ?? [];
  // A record named here is within when its app is; a value naming none is within.
  const reaches = (value: unknown): boolean => {
    const parsed = parseLinkedKey(value);
    return !parsed || within(c, parsed.address);
  };
  let left = 0;
  const of = (kind: string) => records.filter((one) => one.kind === kind);
  // Each collection's bookmarks and each plan's parts: one step on from it, by the relation that joins them.
  const walk = async (from: LinkedRecord, relation: string): Promise<readonly LinkedRecord[]> => {
    const got = await ask({ q: "linked", address: app.address, walk: { kind: from.kind, id: from.id, direction: "in", relation }, budget: { records: MOST_KEPT } });
    return "answer" in got ? ((got.answer as { found?: readonly LinkedRecord[] }).found ?? []) : [];
  };
  const bookmarks = of("bookmark").filter((one) => reaches(one.fields["record"]) || (left++, false));
  const shownBookmarks = new Set(bookmarks.map((one) => one.id));
  const links = of("link").filter((one) => (reaches(one.fields["from"]) && reaches(one.fields["to"])) || (left++, false));
  const collections = await Promise.all(
    of("collection").map(async (one): Promise<KeptCollection> => ({
      id: one.id,
      name: str(one.fields["name"]) ?? one.label,
      ...(str(one.fields["note"]) ? { note: str(one.fields["note"])! } : {}),
      bookmarks: (await walk(one, "in")).map((bookmark) => bookmark.id).filter((id) => shownBookmarks.has(id)),
    })),
  );
  const plans = (
    await Promise.all(
      of("plan").map(async (one): Promise<KeptPlan> => {
        const parts = (await walk(one, "of"))
          .filter((part) => part.kind === "plan-part")
          .map(partOf)
          .sort((a, b) => a.order - b.order);
        return { id: one.id, title: str(one.fields["title"]) ?? one.label, status: planStatusOf(parts, str(one.fields["status"]) as PlanStatus | undefined), ...(str(one.fields["said"]) ? { said: str(one.fields["said"])! } : {}), parts };
      }),
    )
  ).filter((plan) => plan.parts.every((part) => within(c, part.app)) || (left++, false));
  // Every record kept here, read in its own app as the person, one question per app.
  const refs = [...bookmarks.map((one) => one.fields["record"]), ...links.flatMap((one) => [one.fields["from"], one.fields["to"]])].map((value) => parseLinkedKey(value)).filter((ref) => ref !== undefined);
  const unique = [...new Map(refs.map((ref) => [linkedKeyOf(ref), ref])).values()];
  const answers = unique.length > 0 ? await reader.resolveMany(unique) : [];
  const read = new Map(unique.map((ref, at) => [linkedKeyOf(ref), answers[at] ?? null]));
  const answerOf = (value: unknown) => {
    const parsed = parseLinkedKey(value);
    return parsed ? read.get(linkedKeyOf(parsed)) : undefined;
  };
  const inCollections = (id: string) => collections.filter((one) => one.bookmarks.includes(id)).map((one) => one.id);
  const kept = {
    address: app.address,
    url: app.url,
    bookmarks: bookmarks.map((one): KeptBookmark => {
      const record = refOf(one.fields["record"], answerOf(one.fields["record"]));
      return { id: one.id, title: str(one.fields["title"]) ?? one.label, ...(str(one.fields["note"]) ? { note: str(one.fields["note"])! } : {}), ...(record ? { record } : {}), collections: inCollections(one.id) };
    }),
    collections,
    searches: of("saved-search").map((one): KeptSearch => ({
      id: one.id,
      name: str(one.fields["name"]) ?? one.label,
      query: str(one.fields["query"]) ?? "",
      ...(str(one.fields["ran"]) ? { ran: str(one.fields["ran"])! } : {}),
      ...(typeof one.fields["found"] === "number" ? { found: one.fields["found"] } : {}),
    })),
    links: links.map((one): KeptLink => {
      const from = refOf(one.fields["from"], answerOf(one.fields["from"]));
      const to = refOf(one.fields["to"], answerOf(one.fields["to"]));
      return { id: one.id, says: str(one.fields["says"]) ?? one.label, ...(from ? { from } : {}), ...(to ? { to } : {}) };
    }),
    plans,
    ...(c.within ? { left } : {}),
  };
  return { ...kept, said: keptWords(kept) };
}

function partOf(one: LinkedRecord): KeptPart {
  const status = str(one.fields["status"]) as PartStatus | undefined;
  return {
    id: one.id,
    title: str(one.fields["title"]) ?? one.label,
    app: str(one.fields["app"]) ?? "",
    order: typeof one.fields["order"] === "number" ? one.fields["order"] : 0,
    acts: jsonList<PlannedAct>(one.fields["acts"]).filter((act) => typeof act?.act === "string" && typeof act.args === "object" && act.args !== null),
    status: status ?? "pending",
    ...(str(one.fields["said"]) ? { said: str(one.fields["said"])! } : {}),
    undo: jsonList<string>(one.fields["undo"]).filter((batch) => typeof batch === "string"),
  };
}

/** A plan's status from its parts: draft before any part landed, done when every part did, undone when every part that landed was taken back, else partly. */
export function planStatusOf(parts: readonly Pick<KeptPart, "status">[], kept?: PlanStatus): PlanStatus {
  if (parts.length === 0) return kept ?? "draft";
  if (parts.every((part) => part.status === "done" || part.status === "suggested")) return "done";
  // Nothing landed yet (pending, or refused where it was tried): not applied.
  if (parts.every((part) => part.status === "pending" || part.status === "failed")) return "draft";
  if (parts.every((part) => part.status === "undone" || part.status === "pending") && parts.some((part) => part.status === "undone")) return "undone";
  return "partly";
}

/* ── keeping ───────────────────────────────────────────────────────────── */

/** What a change to what is kept came to: the record it made or changed, and the sentence. */
export interface KeptChange {
  readonly id: string;
  readonly said: string;
}

/** A record named as a key (`@<address>/<kind>:<id>`), read in its app as the person, or refused in words. */
async function readable<H>(c: Call<H>, value: unknown): Promise<{ readonly key: string; readonly record: LinkedRecord } | Refused> {
  const parsed = parseLinkedKey(value);
  if (!parsed) return { refused: `${JSON.stringify(value)} names no record: write it @<space>/<app>/<kind>:<id>, as a find's result names it.` };
  // The Graverse app itself is always within: opened first to know its address.
  if (c.within && c.home === undefined) await graverseApp(c, false);
  if (!within(c, parsed.address)) return outside(parsed.address);
  const reader = await readerOf(c);
  if (isRefused(reader)) return reader;
  const answer = await reader.resolve(parsed, c.seat.person);
  if (answer === null) return { refused: `There is no ${parsed.kind} ${parsed.id} in ${parsed.address} that you can see.` };
  if ("denied" in answer) return { refused: `${parsed.address} is not yours to open.` };
  return { key: linkedKeyOf(parsed), record: answer };
}

/** Bookmarks a record of any app, under a title (its label there when unsaid), in a collection named or made. */
export async function bookmarkRecord<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly record: string; readonly title?: string; readonly note?: string; readonly collection?: string }, options: GraverseOptions = {}): Promise<KeptChange | Refused> {
  const c = callOf(host, seat, options);
  const target = await readable(c, asked.record);
  if (isRefused(target)) return target;
  const opened = await graverseApp(c, true);
  if (opened === null) return { refused: NOT_KEPT };
  if (isRefused(opened)) return opened;
  const kept = await keptWith(c);
  if (isRefused(kept)) return kept;
  const title = (asked.title ?? target.record.label).slice(0, 200);
  const already = kept.bookmarks.find((one) => one.record?.ref === target.key);
  const calls: PlannedAct[] = [];
  const id = already?.id ?? mintId("bookmark");
  if (!already) calls.push({ act: "add-bookmark", args: { id, title, ...(asked.note ? { note: asked.note.slice(0, 2_000) } : {}) } }, { act: "edit-bookmark", args: { id, record: target.key } });
  let into: KeptCollection | { id: string; name: string } | undefined;
  if (asked.collection) {
    into = kept.collections.find((one) => one.id === asked.collection || one.name.toLowerCase() === asked.collection!.toLowerCase());
    if (!into) {
      into = { id: mintId("collection"), name: asked.collection.slice(0, 200) };
      calls.push({ act: "add-collection", args: { id: into.id, name: into.name } });
    }
    if (!already?.collections.includes(into.id)) calls.push({ act: "connect-bookmark-in", args: { id, to: into.id } });
  }
  if (calls.length === 0) return { id, said: `${title} is already kept${into ? ` in ${into.name}` : ""}.` };
  const written = await keep(c, opened, calls, `Bookmarked ${target.record.label}`);
  const refused = writtenRefusal(written);
  if (refused) return refused;
  return { id, said: already ? `${already.title} is now in ${into!.name} too.` : `Bookmarked ${target.record.label} from ${target.record.app ?? parseLinkedKey(target.key)!.address}${into ? ` in ${into.name}` : ""}.` };
}

/** Makes a collection, or says it is there. */
export async function makeCollection<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly name: string; readonly note?: string }, options: GraverseOptions = {}): Promise<KeptChange | Refused> {
  const name = asked.name.trim().slice(0, 200);
  if (!name) return { refused: "A collection needs a name." };
  const c = callOf(host, seat, options);
  const opened = await graverseApp(c, true);
  if (opened === null) return { refused: NOT_KEPT };
  if (isRefused(opened)) return opened;
  const kept = await keptWith(c);
  if (isRefused(kept)) return kept;
  const there = kept.collections.find((one) => one.name.toLowerCase() === name.toLowerCase());
  if (there) return { id: there.id, said: `${there.name} is already a collection.` };
  const id = mintId("collection");
  const refused = writtenRefusal(await keep(c, opened, [{ act: "add-collection", args: { id, name, ...(asked.note ? { note: asked.note.slice(0, 2_000) } : {}) } }], `Made the collection ${name}`));
  return refused ?? { id, said: `Made the collection ${name}.` };
}

/** Saves a find across every app to run again. */
export async function saveSearch<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly query: string; readonly name?: string }, options: GraverseOptions = {}): Promise<KeptChange | Refused> {
  const query = asked.query.trim().slice(0, 500);
  if (!query) return { refused: "Say what the search finds." };
  const c = callOf(host, seat, options);
  const opened = await graverseApp(c, true);
  if (opened === null) return { refused: NOT_KEPT };
  if (isRefused(opened)) return opened;
  const kept = await keptWith(c);
  if (isRefused(kept)) return kept;
  const there = kept.searches.find((one) => one.query === query);
  if (there) return { id: there.id, said: `“${query}” is already saved as ${there.name}.` };
  const id = mintId("saved-search");
  const name = (asked.name?.trim() || query).slice(0, 200);
  const refused = writtenRefusal(await keep(c, opened, [{ act: "save-search", args: { id, name, query } }], `Saved the search ${name}`));
  return refused ?? { id, said: `Saved “${query}” as ${name}.` };
}

/** A saved search run again: the find's answer, and the search marked with when it ran and what it found. The find is part of this one call, under its one admission. */
export async function runSavedSearch<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly search: string; readonly now?: string }, options: FindOptions & GraverseOptions = {}): Promise<{ readonly search: KeptSearch; readonly answer: EverywhereAnswer } | Refused> {
  const c = callOf(host, seat, options);
  const opened = await graverseApp(c, false);
  if (opened === null) return { refused: "No search is saved yet." };
  if (isRefused(opened)) return opened;
  const kept = await keptWith(c);
  if (isRefused(kept)) return kept;
  const wanted = asked.search.trim().toLowerCase();
  const search = kept.searches.find((one) => one.id === asked.search || one.name.toLowerCase() === wanted || one.query.toLowerCase() === wanted);
  if (!search) return { refused: `No saved search is called ${JSON.stringify(asked.search)}.` };
  const admitted = await c.admitted();
  if (isRefused(admitted)) return admitted;
  // Only the apps this call reaches are asked, and counted.
  const answer = await findEverywhere(host, seat, search.query, { ...options, admitted });
  if (isRefused(answer)) return answer;
  // The Graverse app itself is not a place a saved search looks: what it keeps names the records found elsewhere.
  const found = answer.groups.filter((group) => group.app.address !== opened.app.address).reduce((sum, group) => sum + group.total, 0);
  const ran = asked.now ?? new Date().toISOString();
  await keep(c, opened, [{ act: "edit-saved-search", args: { id: search.id, ran, found } }], `Ran the saved search ${search.name}`);
  return { search: { ...search, ran, found }, answer };
}

/** Links two records of any apps, with a line saying why (both names when unsaid). */
export async function linkRecords<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly from: string; readonly to: string; readonly says?: string }, options: GraverseOptions = {}): Promise<KeptChange | Refused> {
  const c = callOf(host, seat, options);
  const [from, to] = await Promise.all([readable(c, asked.from), readable(c, asked.to)]);
  if (isRefused(from)) return from;
  if (isRefused(to)) return to;
  if (from.key === to.key) return { refused: "A record is not linked to itself." };
  const opened = await graverseApp(c, true);
  if (opened === null) return { refused: NOT_KEPT };
  if (isRefused(opened)) return opened;
  const says = (asked.says?.trim() || `${from.record.label} and ${to.record.label}`).slice(0, 200);
  const id = mintId("link");
  const refused = writtenRefusal(await keep(c, opened, [{ act: "add-link", args: { id, says } }, { act: "edit-link", args: { id, from: from.key, to: to.key } }], `Linked ${from.record.label} and ${to.record.label}`));
  return refused ?? { id, said: `Linked ${from.record.label} (${from.record.app ?? "its app"}) and ${to.record.label} (${to.record.app ?? "its app"}): ${says}.` };
}

/** Takes one kept thing out of the Graverse app: a bookmark, a collection, a saved search, a link, or a plan with its parts. Undo in that app puts it back. */
export async function forgetKept<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly id: string }, options: GraverseOptions = {}): Promise<KeptChange | Refused> {
  const kind = asked.id.slice(0, asked.id.indexOf(":"));
  if (!(GRAVERSE_KINDS as readonly string[]).includes(kind) || kind === "plan-part") return { refused: `${JSON.stringify(asked.id)} is nothing the Graverse keeps: a bookmark, a collection, a saved search, a link or a plan.` };
  const c = callOf(host, seat, options);
  const opened = await graverseApp(c, false);
  if (opened === null) return { refused: "Nothing is kept yet." };
  if (isRefused(opened)) return opened;
  const kept = await keptWith(c);
  if (isRefused(kept)) return kept;
  const plan = kept.plans.find((one) => one.id === asked.id);
  const named = kept.bookmarks.find((one) => one.id === asked.id)?.title ?? kept.collections.find((one) => one.id === asked.id)?.name ?? kept.searches.find((one) => one.id === asked.id)?.name ?? kept.links.find((one) => one.id === asked.id)?.says ?? plan?.title;
  if (named === undefined) return { refused: `Nothing kept is ${asked.id}.` };
  const calls: PlannedAct[] = [{ act: `remove-${kind}`, args: { id: asked.id } }, ...(plan?.parts ?? []).map((part) => ({ act: "remove-plan-part", args: { id: part.id } }))];
  const refused = writtenRefusal(await keep(c, opened, calls, `Forgot ${named}`));
  return refused ?? { id: asked.id, said: `${named} is no longer kept.` };
}

/* ── plans ─────────────────────────────────────────────────────────────── */

/** One app's part of a plan as it is asked for: the app, a title, the acts it runs there in order. */
export interface PartAsked {
  readonly app: string;
  readonly title?: string;
  readonly acts: readonly PlannedAct[];
}

/** What planning answered: the plan as kept, and each part previewed in its app (what it would make and change, why it would be refused, or that it did not answer in time). */
export interface Planned {
  readonly plan: KeptPlan;
  readonly previews: readonly { readonly part: string; readonly app: string; readonly would: Carried }[];
  readonly said: string;
}

const planAuthor = (plan: { readonly id: string; readonly title: string }) => ({ id: `${plan.id}@graverse`.slice(0, 160), name: `Plan “${plan.title}” in the Graverse`.slice(0, 200) });

/**
 * A PART'S OWN KEY, THE SAME ON EVERY TRY: its plan and its part
 * (`<plan id>.<part id>`). Applying the part again — after a refusal, an
 * answer that did not come in time, or a status the Graverse app did not
 * keep — carries the same key, so its app makes it once and answers what it
 * came to the first time, the batch it was made in too.
 */
export function partKey(plan: { readonly id: string }, part: { readonly id: string }): string {
  return `${plan.id}.${part.id}`.replace(/[^A-Za-z0-9_.:-]/g, "-").slice(0, 120);
}

/** One part's write in its app: its acts as one change there, said as the plan, under `key`. */
function partWrite(plan: { readonly id: string; readonly title: string }, part: Pick<KeptPart, "acts">, as: FarWrite["as"], key: string): FarWrite {
  const [first, ...rest] = part.acts;
  return {
    key,
    act: first!.act,
    args: first!.args,
    ...(rest.length > 0 ? { also: rest } : {}),
    as,
    author: planAuthor(plan),
    lineage: { basis: `Plan “${plan.title}”`.slice(0, 200), run: plan.id.slice(0, 120), actor: "graverse plan" },
    via: `plan:${plan.id.slice("plan:".length)}`,
  };
}

/** Whether the app at `address` is one the seat may change, and as which seat; refused in words when not, or when it is outside the call's reach. */
async function appToChange<H>(c: Call<H>, address: string): Promise<{ readonly app: ReachedApp; readonly principal: Principal; readonly may: "apply" | "suggest" } | Refused> {
  const { host, seat } = c;
  if (!within(c, address)) return outside(address);
  const app = await appFor(host, seat, address);
  if (app === null) return { refused: `There is no app at ${address} you can reach.` };
  if (!within(c, app.address)) return outside(address);
  const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
  if (isRefused(principal)) return { refused: `${app.name}: ${principal.refused}` };
  const may = host.mayChange ? await host.mayChange(seat, app.address, principal).catch((): Refused => ({ refused: "it did not say whether you may change it" })) : host.act ? "suggest" : ({ refused: "this host runs no act in another app" } satisfies Refused);
  if (isRefused(may)) return { refused: `${app.name}: ${may.refused}` };
  return { app, principal, may };
}

const wouldWords = (would: Carried): string =>
  isRefused(would)
    ? `would not run: ${would.refused}`
    : would.as === "refused"
      ? `would be refused: ${would.error}`
      : would.as === "unknown"
        ? "did not say in time what it would do"
        : would.as === "unchanged"
          ? "would change nothing"
          : would.as === "previewed"
            ? `would ${[would.made?.length ? `make ${counted(would.made.length, "record")}` : "", would.changed?.length ? `change ${counted(would.changed.length, "record")}` : ""].filter(Boolean).join(" and ") || "change nothing"}`
            : `would be ${would.as}`;

/**
 * PLANS A CHANGE TO SEVERAL APPS: kept as a plan record in the Graverse
 * app with one part per app, each previewed in its app first (nothing is
 * changed there), so what it would make or change, or why it would be
 * refused, is said before anything is applied.
 */
export async function planChange<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly title: string; readonly parts: readonly PartAsked[] }, options: GraverseOptions = {}): Promise<Planned | Refused> {
  return planWith(callOf(host, seat, options), asked);
}

async function planWith<H>(c: Call<H>, asked: { readonly title: string; readonly parts: readonly PartAsked[] }): Promise<Planned | Refused> {
  const title = asked.title.trim().slice(0, 200);
  if (!title) return { refused: "A plan needs a title that says what it does." };
  const parts = asked.parts.filter((part) => part.acts.length > 0);
  if (parts.length === 0) return { refused: "A plan needs at least one act in one app." };
  if (parts.length > 20) return { refused: "A plan changes at most 20 apps' parts; split it in two." };
  for (const part of parts) {
    if (part.acts.length > MOST_PLANNED) return { refused: `One part runs at most ${MOST_PLANNED} acts; ${part.app}'s has ${part.acts.length}.` };
    const bad = part.acts.find((act) => typeof act?.act !== "string" || !/^[a-z][a-z0-9-]{0,80}$/.test(act.act) || typeof act.args !== "object" || act.args === null || Array.isArray(act.args));
    if (bad) return { refused: `${part.app}: each act is { act, args }, an act's name and its arguments; ${JSON.stringify(bad).slice(0, 120)} is not.` };
  }
  const opened = await graverseApp(c, true);
  if (opened === null) return { refused: NOT_KEPT };
  if (isRefused(opened)) return opened;
  const beyond = parts.find((part) => !within(c, part.app));
  if (beyond) return outside(beyond.app);
  const plan = { id: mintId("plan"), title };
  const previews: { part: string; app: string; would: Carried }[] = [];
  const calls: PlannedAct[] = [{ act: "add-plan", args: { id: plan.id, title, status: "draft" } }];
  const kept: KeptPart[] = [];
  for (const [order, part] of parts.entries()) {
    const id = mintId("plan-part");
    const target = await appToChange(c, part.app);
    // A preview keeps nothing, and carries a key of its own: never the one the part is applied under.
    const would = isRefused(target) ? target : await carry(c, target.app.address, target.principal, partWrite(plan, part, "preview", mintId("preview")), opened.limits.perAppMs);
    const app = isRefused(target) ? part.app : target.app.address;
    const partTitle = (part.title?.trim() || `${counted(part.acts.length, "act")} in ${isRefused(target) ? part.app : target.app.name}`).slice(0, 200);
    previews.push({ part: id, app, would });
    const said = wouldWords(would);
    calls.push(
      { act: "add-plan-part", args: { id, title: partTitle, app, order, acts: JSON.stringify(part.acts), status: "pending", said } },
      { act: "connect-plan-part-of", args: { id, to: plan.id } },
    );
    kept.push({ id, title: partTitle, app, order, acts: part.acts, status: "pending", said, undo: [] });
  }
  const refused = writtenRefusal(await keep(c, opened, calls, `Planned ${title}`));
  if (refused) return refused;
  const blocked = previews.filter((one) => isRefused(one.would) || (!isRefused(one.would) && one.would.as === "refused")).length;
  return {
    plan: { id: plan.id, title, status: "draft", parts: kept },
    previews,
    said: `Planned “${title}”: ${counted(kept.length, "part")}, one per app, applied in order. ${kept.map((part) => `${part.title} ${part.said}`).join("; ")}.${blocked > 0 ? ` ${counted(blocked, "part")} would not run as it stands.` : ""} Nothing has changed yet: apply_plan applies it.`,
  };
}

/** A plan kept in the Graverse app, by id or title, or refused in words. */
async function planOf<H>(c: Call<H>, asked: string): Promise<{ readonly opened: Opened; readonly plan: KeptPlan } | Refused> {
  const opened = await graverseApp(c, false);
  if (opened === null) return { refused: "No plan is kept yet." };
  if (isRefused(opened)) return opened;
  const kept = await keptWith(c);
  if (isRefused(kept)) return kept;
  const plan = kept.plans.find((one) => one.id === asked) ?? kept.plans.find((one) => one.title.toLowerCase() === asked.trim().toLowerCase());
  return plan ? { opened, plan } : { refused: `No plan is ${JSON.stringify(asked)}.` };
}

/** What applying or undoing came to: the plan as it now stands, and the sentence. */
export interface PlanApplied {
  readonly plan: KeptPlan;
  readonly said: string;
}

const planSaid = (plan: KeptPlan): string => {
  const by = (status: PartStatus) => plan.parts.filter((part) => part.status === status);
  const words = [
    by("done").length ? `${counted(by("done").length, "part")} done (${by("done").map((part) => part.title).join(", ")})` : "",
    by("suggested").length ? `${counted(by("suggested").length, "part")} waiting in its app's Suggested tray` : "",
    by("failed").length ? `${by("failed").map((part) => `${part.title} failed: ${part.said ?? "refused"}`).join("; ")}` : "",
    by("pending").length ? `${counted(by("pending").length, "part")} still to apply` : "",
    by("undone").length ? `${counted(by("undone").length, "part")} taken back` : "",
  ].filter(Boolean);
  return `“${plan.title}” is ${plan.status === "partly" ? "partly applied" : plan.status === "draft" ? "not applied yet" : plan.status}: ${words.join("; ")}.`;
};

/** How many times a part's status is carried to the Graverse app before it is said not kept. */
const MARK_TRIES = 3;

/** The sentence a status the Graverse app did not keep is said in. */
const NOT_MARKED = "Its state could not be kept in the Graverse app just now: applying the plan again finds what landed by its key, and makes nothing twice.";

/**
 * Marks one part in the Graverse app as it now stands, and the plan's
 * status with it: kept at once, so a plan stopped here resumes from here.
 * The write is carried again, under its one key, until the Graverse app
 * keeps it; when it never does, `kept` is false — and what landed is still
 * found by the part's own key the next time the plan is applied.
 */
async function markPart<H>(c: Call<H>, opened: Opened, plan: KeptPlan, part: KeptPart): Promise<{ readonly plan: KeptPlan; readonly kept: boolean }> {
  const parts = plan.parts.map((one) => (one.id === part.id ? part : one));
  const next: KeptPlan = { ...plan, parts, status: planStatusOf(parts) };
  const said = planSaid(next);
  const write = keepWrite(
    [
      { act: "edit-plan-part", args: { id: part.id, status: part.status, said: part.said ?? "", undo: JSON.stringify(part.undo) } },
      { act: "edit-plan", args: { id: plan.id, status: next.status, said } },
    ],
    `${plan.title}: ${part.title} ${part.status}`,
  )!;
  for (let tries = 0; tries < MARK_TRIES; tries++) {
    const written = await carry(c, opened.app.address, opened.principal, write, opened.limits.perAppMs);
    if (!writtenRefusal(written)) return { plan: { ...next, said }, kept: true };
  }
  return { plan: { ...next, said }, kept: false };
}

/** A part as its app's answer leaves it. */
function landedAs(part: KeptPart, written: Carried): KeptPart {
  if (isRefused(written)) return { ...part, status: "failed", said: written.refused, undo: [] };
  switch (written.as) {
    case "refused":
      return { ...part, status: "failed", said: written.error, undo: [] };
    case "unknown":
      // Not refused: it may yet land there. It stays pending, and applying again carries the same key, so it lands once.
      return { ...part, status: "pending", said: `${NOT_IN_TIME}; applying the plan again finds out`, undo: [] };
    case "suggested":
      return { ...part, status: "suggested", said: "waits in its app's Suggested tray for a person there", undo: written.batch ? [written.batch] : [] };
    case "unchanged":
      return { ...part, status: "done", said: "changed nothing: it was already so", undo: [] };
    default:
      return { ...part, status: "done", said: `${[written.made?.length ? `made ${counted(written.made.length, "record")}` : "", written.changed?.length ? `changed ${counted(written.changed.length, "record")}` : ""].filter(Boolean).join(" and ") || "applied"}`, undo: written.batch ? [written.batch] : [] };
  }
}

/**
 * APPLIES A PLAN, APP BY APP, FROM THE FIRST PART NOT DONE: each part's
 * acts land as one change in its app, as the seat the host holds there,
 * said as the plan, under the part's own key (`partKey`). A part refused
 * there is marked failed with that app's words and the plan stops there —
 * the parts after it stay pending — so applying it again resumes at the
 * part that failed. A part whose app did not answer in time stays pending,
 * said unknown, and the plan stops there too; applying again carries the
 * same key, so it lands once. A part the seat may only suggest waits in
 * that app's Suggested tray, marked suggested.
 */
export async function applyPlan<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly plan: string }, options: GraverseOptions = {}): Promise<PlanApplied | Refused> {
  const c = callOf(host, seat, options);
  const found = await planOf(c, asked.plan);
  if (isRefused(found)) return found;
  const { opened } = found;
  let plan = found.plan;
  const todo = plan.parts.filter((part) => part.status === "pending" || part.status === "failed");
  if (todo.length === 0) return { plan, said: `${planSaid(plan)} Nothing is left to apply.` };
  let unmarked = false;
  let unknown: KeptPart | undefined;
  for (const part of todo) {
    let landed: KeptPart;
    if (part.acts.length === 0) landed = { ...part, status: "done", said: "had nothing to do", undo: [] };
    else {
      const target = await appToChange(c, part.app);
      const written = isRefused(target) ? target : await carry(c, target.app.address, target.principal, partWrite(plan, part, target.may === "apply" ? "apply" : "suggest", partKey(plan, part)), opened.limits.perAppMs);
      landed = landedAs(part, written);
      if (isUnknown(written)) unknown = landed;
    }
    const marked = await markPart(c, opened, plan, landed);
    plan = marked.plan;
    // The Graverse app keeps no state just now: stop, and the next apply finds what landed by its key.
    if (!marked.kept) {
      unmarked = true;
      break;
    }
    // Each app is its own store: a refusal, or an answer that did not come, stops the plan here; what landed before it stays, each part undoable on its own.
    if (landed.status === "failed" || unknown) break;
  }
  return { plan, said: `${planSaid(plan)}${unknown ? ` ${unknown.title} did not answer in time: it may yet land there, once at most; applying the plan again finds out.` : ""}${unmarked ? ` ${NOT_MARKED}` : ""}` };
}

/**
 * TAKES BACK ONE APP'S PART OF A PLAN (by its id or its app), or, with no
 * part named, every part that landed, the last first: each by the batch it
 * made in its app, undone there as the plan — a part that waits in that
 * app's Suggested tray is withdrawn from it. A part a later change in that
 * app rests on, or a suggestion a person there already answered, is refused
 * in that app's words, and stays as it was.
 */
export async function undoPlanPart<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly plan: string; readonly part?: string }, options: GraverseOptions = {}): Promise<PlanApplied | Refused> {
  const c = callOf(host, seat, options);
  const found = await planOf(c, asked.plan);
  if (isRefused(found)) return found;
  const { opened } = found;
  let plan = found.plan;
  const landed = (part: KeptPart) => (part.status === "done" || part.status === "suggested") && part.undo.length > 0;
  const parts = asked.part ? plan.parts.filter((part) => part.id === asked.part || part.app === asked.part) : [...plan.parts].reverse().filter(landed);
  if (parts.length === 0) return { refused: asked.part ? `“${plan.title}” has no part ${JSON.stringify(asked.part)}.` : `Nothing of “${plan.title}” has landed to take back.` };
  const refusals: string[] = [];
  let unmarked = false;
  for (const part of parts) {
    if (!landed(part)) {
      refusals.push(
        `${part.title} ${part.status === "undone" ? "is already taken back" : part.status === "done" ? "changed nothing to take back" : part.status === "suggested" ? "waits in its app's Suggested tray, where a person there declines it" : `is ${part.status}, so nothing of it landed`}`,
      );
      continue;
    }
    const target = await appToChange(c, part.app);
    // Its own key each time it is asked: taking back is judged again in that app on every try.
    const write: FarWrite = { ...partWrite(plan, part, "apply", mintId("undo")), act: "undo", args: {}, undo: part.undo };
    delete (write as { also?: unknown }).also;
    const written = isRefused(target) ? target : await carry(c, target.app.address, target.principal, write, opened.limits.perAppMs);
    const refused = isRefused(written) ? written.refused : written.as === "refused" ? written.error : written.as === "unknown" ? "it did not answer in time, so it may yet be taken back there; asking again says" : undefined;
    if (refused) {
      refusals.push(`${part.title} could not be taken back: ${refused}`);
      continue;
    }
    const marked = await markPart(c, opened, plan, { ...part, status: "undone", said: part.status === "suggested" ? "withdrawn from its app's Suggested tray" : "taken back", undo: [] });
    plan = marked.plan;
    if (!marked.kept) unmarked = true;
  }
  return { plan, said: `${planSaid(plan)}${refusals.length > 0 ? ` ${refusals.join("; ")}.` : ""}${unmarked ? " What was taken back could not be marked in the Graverse app just now." : ""}` };
}

/* ── cleanup and moves, planned ────────────────────────────────────────── */

/** The acts the seat is offered in an app, with their inputs: what a move reads to make a record there. */
async function actsIn<H>(c: Call<H>, address: string): Promise<{ readonly app: ReachedApp; readonly acts: AppActs } | Refused> {
  const { host, seat } = c;
  const admitted = await c.admitted();
  if (isRefused(admitted)) return admitted;
  if (!within(c, address)) return outside(address);
  const app = await appFor(host, seat, address);
  if (app === null) return { refused: `There is no app at ${address} you can reach.` };
  if (!within(c, app.address)) return outside(address);
  const principal = await host.seatIn(seat, app.address).catch((): Refused => ({ refused: "could not be opened" }));
  if (isRefused(principal)) return { refused: `${app.name}: ${principal.refused}` };
  const got = await askWithin(host, seat, app, principal, { q: "acts", budget: admitted.limits.questionBudget }, admitted.limits.perAppMs);
  return "answer" in got ? { app, acts: got.answer } : { refused: `${app.name} ${"refused" in got ? got.refused : "was slow to answer"}.` };
}

const propertiesOf = (input: Readonly<Record<string, unknown>> | undefined): readonly string[] => Object.keys(((input ?? {}) as { properties?: Record<string, unknown> }).properties ?? {});

/*
 * A KIND AN APP'S HOST KEEPS IS NOT A PLAN'S (Graview HQ feature:f-host-backed-kinds):
 * its records are read as each seat and changed only by the host's own acts,
 * so they are never merged, edited in bulk or moved by the Graverse.
 */
function keptByItsHost(found: { readonly app: ReachedApp; readonly acts: AppActs }, kind: string, done: string): Refused | undefined {
  return found.acts.hostKinds?.includes(kind) ? { refused: `${kind} records in ${found.app.name} are kept by its host, so they can't be ${done} here.` } : undefined;
}

/** Merges duplicates in one app: each of `drop` into `keep`, which takes their links; they are archived there. One part, one change. */
export async function planMerge<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly app: string; readonly kind: string; readonly keep: string; readonly drop: readonly string[]; readonly title?: string }, options: GraverseOptions = {}): Promise<Planned | Refused> {
  const drop = [...new Set(asked.drop)].filter((id) => id !== asked.keep);
  if (drop.length === 0) return { refused: "Name at least one duplicate to merge into the one kept." };
  const found = await actsIn(callOf(host, seat, options), asked.app);
  const kept = isRefused(found) ? undefined : keptByItsHost(found, asked.kind, "merged");
  if (kept) return kept;
  return planChange(
    host,
    seat,
    {
    title: asked.title ?? `Merge ${counted(drop.length, "duplicate")} into ${asked.keep}`,
    parts: [{ app: asked.app, title: `Merge ${counted(drop.length, asked.kind)} in ${asked.app}`, acts: drop.map((id) => ({ act: `merge-${asked.kind}`, args: { id, into: asked.keep } })) }],
    },
    options,
  );
}

/** Edits many records of one kind in one app at once: each set to the same values, as one change there. */
export async function planBulkEdit<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly app: string; readonly kind: string; readonly records: readonly string[]; readonly set: Readonly<Record<string, unknown>>; readonly title?: string }, options: GraverseOptions = {}): Promise<Planned | Refused> {
  const records = [...new Set(asked.records)];
  const fields = Object.keys(asked.set).filter((key) => key !== "id");
  if (records.length === 0 || fields.length === 0) return { refused: "Name the records and the fields to set on them." };
  const found = await actsIn(callOf(host, seat, options), asked.app);
  const kept = isRefused(found) ? undefined : keptByItsHost(found, asked.kind, "edited");
  if (kept) return kept;
  const set = Object.fromEntries(fields.map((key) => [key, asked.set[key]]));
  return planChange(
    host,
    seat,
    {
    title: asked.title ?? `Set ${fields.join(", ")} on ${counted(records.length, asked.kind)}`,
    parts: [{ app: asked.app, title: `Edit ${counted(records.length, asked.kind)} in ${asked.app}`, acts: records.map((id) => ({ act: `edit-${asked.kind}`, args: { id, ...set } })) }],
    },
    options,
  );
}

/**
 * MOVES RECORDS OF A KIND FROM ONE APP TO ANOTHER, KEEPING EACH ONE'S
 * IDENTITY: made in `to` under the same kind and the same id, with the
 * fields its act there takes (the rest through that app's edit), then set
 * aside in `from` (archived, with its links and history, so it can be
 * brought back), and every bookmark and link in the Graverse that named it
 * there pointed at it in `to`. With no records named, every record of the
 * kind the seat sees there, at most `MOST_PLANNED`. A kind `to` does not
 * declare is refused: the kind is added to its declaration first.
 */
export async function planMove<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, asked: { readonly from: string; readonly to: string; readonly kind: string; readonly records?: readonly string[]; readonly act?: string; readonly title?: string }, options: GraverseOptions = {}): Promise<Planned | Refused> {
  if (asked.from === asked.to) return { refused: "A record is moved to another app." };
  const c = callOf(host, seat, options);
  const target = await actsIn(c, asked.to);
  if (isRefused(target)) return target;
  const source = await actsIn(c, asked.from);
  if (isRefused(source)) return source;
  const hostKept = keptByItsHost(source, asked.kind, "moved") ?? keptByItsHost(target, asked.kind, "moved");
  if (hostKept) return hostKept;
  if (!target.acts.kinds.includes(asked.kind)) return { refused: `${target.app.name} keeps no ${asked.kind}: add the kind to its declaration first (propose_change, or the studio), then move its records.` };
  const makes = asked.act ?? [`add-${asked.kind}`, `new-${asked.kind}`, `create-${asked.kind}`].find((name) => target.acts.acts[name]);
  if (!makes || !target.acts.acts[makes]) return { refused: `${target.app.name} offers you no act that makes ${asked.kind === "" ? "one" : `${asked.kind} records`}${asked.act ? ` called ${asked.act}` : ""}: name the one that does as act.` };
  const takes = new Set(propertiesOf(target.acts.acts[makes]!.input));
  if (!takes.has("id")) return { refused: `${makes} in ${target.app.name} does not take the id of the record it makes, so a record moved there would not keep its identity.` };
  const edits = new Set(propertiesOf(target.acts.acts[`edit-${asked.kind}`]?.input));
  const archive = `archive-${asked.kind}`;
  if (!source.acts.acts[archive]) return { refused: `${source.app.name} offers you no way to set ${asked.kind} records aside (${archive}), so a record moved from there would be left in both.` };
  // The records, read in their app as the person: named, or every one of the kind they see there.
  const reader = await readerOf(c);
  if (isRefused(reader)) return reader;
  let records: LinkedRecord[];
  if (asked.records && asked.records.length > 0) {
    const answers = await reader.resolveMany([...new Set(asked.records)].slice(0, MOST_PLANNED).map((id) => ({ address: source.app.address, kind: asked.kind, id })));
    const missing = answers.findIndex((answer) => answer === null || "denied" in answer);
    if (missing !== -1) return { refused: `There is no ${asked.kind} ${asked.records[missing]} in ${source.app.name} that you can see.` };
    records = answers as LinkedRecord[];
  } else {
    const found = await reader.find({ address: source.app.address, kinds: [asked.kind], query: "", limit: MOST_PLANNED }, seat.person);
    if (!Array.isArray(found)) return { refused: `${source.app.name} is not yours to open.` };
    records = [...found];
  }
  if (records.length === 0) return { refused: `${source.app.name} has no ${asked.kind} you can see to move.` };
  const made: PlannedAct[] = [];
  for (const record of records) {
    const fields = Object.entries(record.fields).filter(([key, value]) => value !== undefined && value !== null && key !== "id" && key !== "kind");
    made.push({ act: makes, args: { id: record.id, ...Object.fromEntries(fields.filter(([key]) => takes.has(key))) } });
    const rest = fields.filter(([key]) => !takes.has(key) && edits.has(key));
    if (rest.length > 0) made.push({ act: `edit-${asked.kind}`, args: { id: record.id, ...Object.fromEntries(rest) } });
  }
  const parts: PartAsked[] = [
    { app: target.app.address, title: `Make ${counted(records.length, asked.kind)} in ${target.app.name}`, acts: made },
    { app: source.app.address, title: `Set ${counted(records.length, asked.kind)} aside in ${source.app.name}`, acts: records.map((record) => ({ act: archive, args: { id: record.id } })) },
  ];
  // What the Graverse keeps of them follows them.
  const kept = await keptWith(c);
  if (!isRefused(kept) && kept.address !== null) {
    const moved = new Map(records.map((record) => [linkedKeyOf({ address: source.app.address, kind: asked.kind, id: record.id }), linkedKeyOf({ address: target.app.address, kind: asked.kind, id: record.id })]));
    const repoint: PlannedAct[] = [
      ...kept.bookmarks.flatMap((one) => (one.record && moved.has(one.record.ref) ? [{ act: "edit-bookmark", args: { id: one.id, record: moved.get(one.record.ref)! } }] : [])),
      ...kept.links.flatMap((one) => {
        const from = one.from && moved.get(one.from.ref);
        const to = one.to && moved.get(one.to.ref);
        return from || to ? [{ act: "edit-link", args: { id: one.id, ...(from ? { from } : {}), ...(to ? { to } : {}) } }] : [];
      }),
    ];
    if (repoint.length > 0) parts.push({ app: kept.address, title: `Point ${counted(repoint.length, "bookmark or link", "bookmarks and links")} at ${target.app.name}`, acts: repoint });
  }
  return planWith(c, { title: asked.title ?? `Move ${counted(records.length, asked.kind)} from ${source.app.name} to ${target.app.name}`, parts });
}
