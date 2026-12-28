import { ARCHIVED, isArchived, LEFT_ALONE, PERSON_SEAT, personSeatOf } from "../graph/archived.js";
import { UNSET, type Primitive } from "../graph/primitives.js";
import { touchedOf } from "../graph/touched.js";
import type { AnyGraphNode, GraphEdge } from "../graph/types.js";
import { memorySharedKeep, relationWithin, sharedValueFeed, uniqueFieldsOf, type SharedValue, type SharedValueKeep } from "../unique.js";
import { canonicalize } from "./canonical.js";
import { hasRange, outsideRange, rangeWords } from "./range.js";
import type { FieldSpec, FieldType, GraviewDocument } from "./schema.js";
import { fileOfKind, filesOf, isFileValue, type FileValue } from "../schema/files.js";
import { isAppAddress } from "../schema/app-link.js";
import { PHONE } from "../schema/typed-fields.js";
import { parseDuration } from "../schema/field-words.js";
import { instantIn, ISO_DAY, ISO_MOMENT, PARTIAL_DAY, usableZone, wallIn } from "../days.js";
import { readDateTime, readDay } from "../days-written.js";
import { parseTimeOfDay } from "../time-typed.js";
import { linkedEdges } from "../schema/linked.js";
import { MESSAGE_KIND, type AppRooms, type RoomDeclaration } from "../rooms/shape.js";
import { talkOptionsOf, talkRooms } from "../rooms/talk.js";
import type { TalkSwitch } from "../rooms/talk-shape.js";

/*
 * A CHANGE TO AN APP THAT KEEPS ITS DATA (docs/operations.md §4).
 *
 * Given the declaration before and after, and the records as they stand,
 * planMigration says — in primitives the room applies as one attributed op,
 * and in words the preview shows — what happens to every record:
 *
 *   renamed   `renamedFrom` on a field, a relation or a kind: values move.
 *   coerced   a field whose type changed keeps its value where the meaning
 *             survives (text→number when it parses, datetime→date, a word→
 *             an enum option it names, a value→a list of one, and back).
 *   defaulted a field that became required takes its declared default.
 *   cleared   what cannot survive — a dropped field, a value that does not
 *             coerce, an enum option no longer offered — is cleared, counted.
 *   removed   records of a removed kind, links of a removed relation.
 *
 * The framework's own kind, `message` (what people said in a room or a
 * thread, and to the app's AI), is folded into the store and never written
 * in a document, so a change to the app never touches its records: they
 * stay as they are, a comment on a record the change removes included
 * (kept, and said). A message in a room the change removes is the one
 * exception: its room would no longer fit, and nobody could read it, so it
 * is taken out in the same op, counted and said (`counts.talkRemoved`).
 * Handed the host's talk (`options.talk`), one in a room of the host's the
 * change displaces — "everyone", once the app has a room for the whole app
 * of its own — is moved into the app's room that takes its place, counted
 * and said (`counts.talkMoved`).
 * An app that declares a kind of its own by that name migrates it as any
 * other.
 *
 * A relation to another app's kind (FR-171) is kept on the record that links
 * it rather than as a link: its value stays, moves with its rename, and goes
 * with the relation.
 *
 * Pure: no store, no clock.
 */

export interface StoredGraph {
  readonly nodes: readonly Record<string, unknown>[];
  readonly edges: readonly GraphEdge[];
}

export interface MigrationPlan {
  readonly primitives: readonly Primitive[];
  /** What happens, counted, in sentences. Empty when nothing moves. */
  readonly words: readonly string[];
  readonly counts: { readonly moved: number; readonly coerced: number; readonly defaulted: number; readonly filled: number; readonly cleared: number; readonly removedNodes: number; readonly removedEdges: number; readonly broughtBack: number; readonly talkTaken: number; readonly talkRemoved: number; readonly talkMoved: number };
  /** Values a field that is required (and has no default) would still lack after the migration. */
  readonly missingRequired: number;
  /**
   * THE FILES NO RECORD HOLDS AFTERWARDS (FR-162): a removed field's, a
   * removed kind's records', a value that did not fit. Their bytes are the
   * host's, and what becomes of them is the host's to decide.
   */
  readonly files: readonly FileValue[];
  /**
   * RECORDS THAT WOULD SHARE A VALUE THE CHANGE MAKES UNIQUE
   * (docs/larger-apps.md, D10): a field that becomes `unique`, or that
   * compares by name where it compared as written, over records that hold
   * the same value, near duplicates included; and, of a field already
   * unique, records the change brings to one value (a value converted by
   * a retype, a record brought back). They are kept as they are
   * and said; the field is held unique from then on, so the next act that
   * gives one of them that value again is refused (`validateGraph` says
   * `unique-shared` of each until they are told apart).
   */
  readonly shared: readonly SharedValue[];
}

/** Whether a plan loses anything: a value cleared, a record or link removed, a required value left missing, the framework's messages taken by a kind of the app's (`counts.talkTaken`) or taken out with a room the change removes (`counts.talkRemoved`). */
export function losesData(plan: MigrationPlan): boolean {
  return plan.counts.cleared + plan.counts.removedNodes + plan.counts.removedEdges + plan.counts.talkTaken + plan.counts.talkRemoved + plan.missingRequired > 0;
}

/**
 * A value for existing records in a field the change adds (structural edits' `fill`):
 * a constant, or a copy of another field of the same record. Applied only where the
 * record has no value after the rest of the migration.
 */
export interface MigrationFill {
  readonly kind: string;
  readonly field: string;
  readonly value?: unknown;
  readonly from?: string;
}

type Kinds = GraviewDocument["kinds"];

/** Where a field in `after` takes its value from in `before`: itself, or what it was renamed from. */
function sourceField(beforeFields: Readonly<Record<string, FieldSpec>> | undefined, name: string, spec: FieldSpec & { renamedFrom?: string }): string | undefined {
  if (!beforeFields) return undefined;
  if (spec.renamedFrom && beforeFields[spec.renamedFrom] && !beforeFields[name]) return spec.renamedFrom;
  return beforeFields[name] ? name : undefined;
}

/** The kind in `before` a kind in `after` continues. */
function sourceKind(before: Kinds, name: string, spec: Kinds[string] & { renamedFrom?: string }): string | undefined {
  if (spec.renamedFrom && before[spec.renamedFrom] && !before[name]) return spec.renamedFrom;
  return before[name] ? name : undefined;
}

/** A number alone: never a date, whatever `Date.parse` makes of "36". A year alone ("2006") is a day of its own (`PARTIAL_DAY`), read before this. */
const BARE_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
/** A moment that names its instant: an ISO day and time with a `Z` (either case) or an offset, a space before it allowed. */
const INSTANT = /^(\d{4}-\d{2}-\d{2})[T ]((\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?) ?([Zz]|[+-]\d{2}:?\d{2})$/;
/** The instant a moment that names one says, or undefined for anything else: its day on the calendar and its time on a clock, never rolled over ("2026-02-30T10:00Z"). */
function instantWritten(t: string): number | undefined {
  const at = INSTANT.exec(t);
  if (!at || readDay(at[1], { whole: true }) !== at[1] || Number(at[3]) > 23 || Number(at[4]) > 59) return undefined;
  const ms = Date.parse(`${at[1]}T${at[2]}${at[5]!.toUpperCase()}`);
  return Number.isNaN(ms) ? undefined : ms;
}
/** An ISO day and a time of day with no zone, its seconds where written. */
const WALL = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/;
/** A day and a time of day written with no zone, by their letters alone: an ISO day and time (seconds kept), or what an import reads ("Dec 28, 2026 3 PM"), with nothing after it that is not read. */
function wallWritten(t: string): { readonly day: string; readonly minutes: number; readonly ms: number } | undefined {
  const iso = WALL.exec(t);
  if (iso) {
    const [day, hour, minute, ms] = [readDay(iso[1]), Number(iso[2]), Number(iso[3]), Math.round(Number(iso[4] ?? 0) * 1000)];
    return day && hour <= 23 && minute <= 59 && ms < 60_000 ? { day, minutes: hour * 60 + minute, ms } : undefined;
  }
  const read = readDateTime(t, { whole: true });
  // `readDateTime` keeps an instant as written: one this far is one `instantWritten` could not read.
  if (read === undefined || read.length !== 16) return undefined;
  return { day: read.slice(0, 10), minutes: Number(read.slice(11, 13)) * 60 + Number(read.slice(14, 16)), ms: 0 };
}
/** The instant a wall time names in a zone, or undefined where no clock there can say it (a year before 1000, near enough that the zone's clock is in another). */
function instantOrNone(day: string, minutes: number, zone: string): number | undefined {
  if (!/^[1-9]/.test(day)) return undefined;
  try {
    const at = instantIn(day, minutes, zone);
    return Number.isFinite(at) ? at : undefined;
  } catch {
    return undefined;
  }
}
/** An instant as a date and time keeps it, in the years 1000 to 9999 a day is written in; undefined outside them. */
function momentOf(stamp: number | undefined): string | undefined {
  if (stamp === undefined || !Number.isFinite(stamp)) return undefined;
  const iso = new Date(stamp).toISOString();
  return /^[1-9]\d{3}-/.test(iso) ? iso : undefined;
}
/** The zone a value with none is read in: the app's, where its brand declares one Intl knows, else UTC — never the machine's. */
const zoneOfApp = (zone: string | undefined): string => usableZone(zone) ?? "UTC";

/**
 * A value of type `from` as type `to`, or `undefined` when its meaning does
 * not survive. A date or a date and time reads the same on every machine:
 * a day written is that day, a time written with no zone is on the wall of
 * `zone` (the app's `brand.timeZone`; UTC when it has none), and a number
 * alone, or a word `Date.parse` happens to take, is no date.
 */
export function coerce(value: unknown, from: FieldType, to: FieldSpec, zone?: string): unknown {
  if (value === undefined || value === null) return undefined;
  const type = to.type;
  // A number with a range (FR-114) is judged against it, whatever it was before.
  if (from === type && type !== "enum" && type !== "list" && !hasRange(to)) return value;
  const asText = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : undefined);
  switch (type) {
    case "string":
    case "text": {
      if (Array.isArray(value)) return value.length === 1 ? asText(value[0]) : value.map(asText).filter((x) => x !== undefined).join(", ");
      const t = asText(value);
      return t === undefined ? undefined : type === "string" ? t.slice(0, 500) : t;
    }
    case "number":
    case "integer": {
      const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value.replace(/[, _]/g, "")) : NaN;
      if (!Number.isFinite(n) || outsideRange(n, to, "") !== undefined) return undefined;
      return type === "integer" ? (Number.isInteger(n) ? n : undefined) : n;
    }
    case "boolean": {
      if (typeof value === "boolean") return value;
      const t = asText(value)?.trim().toLowerCase();
      return t === "true" || t === "yes" ? true : t === "false" || t === "no" ? false : undefined;
    }
    case "date":
    case "datetime": {
      const t = asText(value)?.trim();
      if (!t || typeof value === "number") return undefined;
      // A month or a year alone is a day a date keeps (Roadmap f-partial-dates), and a date and time takes its first day.
      // A year before 1000 is no day a clock is read on here (`instantIn` cannot say one), and is cleared from a date and time.
      if (PARTIAL_DAY.test(t)) return type === "date" ? t : momentOf(instantOrNone(t.length === 4 ? `${t}-01-01` : `${t}-01`, 0, zoneOfApp(zone)));
      if (BARE_NUMBER.test(t)) return undefined;
      // An instant keeps its instant, and is on the day it is in the app's zone.
      const ms = instantWritten(t);
      if (ms !== undefined) {
        if (type === "datetime") return momentOf(ms);
        const day = wallIn(ms, zoneOfApp(zone)).day;
        return ISO_DAY.test(day) ? day : undefined;
      }
      // Any other day is the day written, never moved by the clock it is read on; a time with no zone is on the app's wall (UTC when it says none).
      const wall = wallWritten(t);
      if (!wall) return undefined;
      if (type === "date") return wall.day;
      const at = instantOrNone(wall.day, wall.minutes, zoneOfApp(zone));
      return at === undefined ? undefined : momentOf(at + wall.ms);
    }
    case "enum": {
      const options = to.options ?? [];
      const option = (one: unknown) => {
        const t = asText(one);
        return t === undefined ? undefined : (options.find((o) => o === t) ?? options.find((o) => o.toLowerCase() === t.trim().toLowerCase()));
      };
      // A choice that takes several (FR-233) keeps each value that is an option: a list's, or the words of one written "cto, qa"; one that takes one keeps the first that fits.
      const given = Array.isArray(value) ? value : typeof value === "string" && to.multiple ? value.split(/[,;\n]/) : [value];
      const kept = given.map(option).filter((o): o is string => o !== undefined);
      if (to.multiple) return kept.length > 0 || Array.isArray(value) ? [...new Set(kept)] : undefined;
      return kept[0];
    }
    case "list": {
      const items = Array.isArray(value) ? value : [value];
      const of = to.of ?? "string";
      const coerced = items.map((v) => coerce(v, typeof v === "number" ? "number" : "string", { type: of } as FieldSpec, zone));
      return coerced.every((v) => v !== undefined) ? coerced : undefined;
    }
    case "image":
    case "video":
    case "file":
      return isFileValue(value) && fileOfKind(value, type) ? value : undefined;
    case "app-link": {
      // Another app's address (FR-171): a word that is one is kept as it is.
      const t = asText(value)?.trim();
      return isAppAddress(t) ? t : undefined;
    }
    case "phone": {
      // Words that can be a phone number are kept as they were written.
      const t = asText(value)?.trim();
      return t && t.length <= 40 && PHONE.test(t) ? t : undefined;
    }
    case "place": {
      const t = asText(value)?.trim();
      return t && t.length <= 300 ? t : undefined;
    }
    case "duration": {
      // A number is minutes; words are read as a length of time is typed: "1h 30m", "1:30", "1.5 h".
      const n = parseDuration(value);
      return n === undefined || outsideRange(n, to, "") !== undefined ? undefined : n;
    }
    case "time": {
      // A time of day as it is typed ("3 PM"), or the time on the wall of a moment kept without a zone.
      const t = asText(value)?.trim();
      if (!t) return undefined;
      return ISO_MOMENT.test(t) && !/[Z+-][\d:]*$/.test(t.slice(16)) ? t.slice(11, 16) : parseTimeOfDay(t);
    }
    case "url":
    case "email": {
      const t = asText(value)?.trim();
      if (!t) return undefined;
      // A stop in the part after the "@", neither its first letter nor its last: read in one pass.
      if (type === "email") return /^[^\s@]+@[^\s@][^\s@.]*\.[^\s@]+$/.test(t) ? t : undefined;
      try {
        return new URL(t).toString() === t || new URL(t).toString() === `${t}/` ? t : undefined;
      } catch {
        return undefined;
      }
    }
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The framework's own kinds, which the store folds in and no document declares: a room's messages, a conversation with the AI. */
const FRAMEWORK_KINDS: readonly string[] = [MESSAGE_KIND];

/** What a plan is handed beside the declarations and the records. */
export interface MigrationOptions {
  /** Values for existing records in fields the change adds (structural edits' `fill`). */
  readonly fills?: readonly MigrationFill[];
  /**
   * THE HOST'S TALK (Graview HQ feature:f-host-room-messages-fit-after-change):
   * the same switch the host opens the store with (`StoreOptions.talk`,
   * `withTalk`). Handed, the plan judges the framework's messages against
   * the rooms the host folds in before and after (`talkRooms`); unsaid, it
   * knows only the rooms the app declares.
   */
  readonly talk?: TalkSwitch;
}

/** Whether a room stands in for a room of the host's standard set: one for the whole app, or one to the owners (what `talkRooms` leaves the host's out for). */
const standsFor = (room: RoomDeclaration, host: RoomDeclaration): boolean => room.about === undefined && host.about === undefined && room.to === host.to;

/**
 * WHAT A PLANNER ASKS OF A RECORD AT A LINK'S END, or of the record a
 * message is about: its kind, and its room where it is the framework's
 * message. Undefined where no record has the id. Every decision the plan
 * makes of a record turns on the record itself and these facts of the
 * records it names, so a planner handed records in pieces needs no more
 * than this of the rest.
 */
export type MigrationEnds = (id: string) => { readonly kind: unknown; readonly room?: unknown } | undefined;

/**
 * THE PARTS A PLAN'S PRIMITIVES COME IN, in the order the plan says them:
 * messages moved into the room that takes their host's room's place, the
 * records patched, the links removed, the records removed, the records made
 * again under a renamed kind, the links made again. Within a part, the
 * order the records (or the links) were handed to the planner.
 */
export const MIGRATION_PARTS = ["talkMoved", "patched", "unlinked", "removed", "rekinded", "relinked"] as const;
export type MigrationPart = (typeof MIGRATION_PARTS)[number];

/** What one record or one link adds to a plan: its primitives, by the part each belongs in. */
export type MigrationStep = { readonly [Part in MigrationPart]?: readonly Primitive[] };

/**
 * A PLAN MADE RECORD BY RECORD (Cloud PS-9): `planMigration` is this,
 * handed the whole graph. Hand it every record (`node`), then every link
 * (`edge`), in any number of pieces, then `finish`: each step's primitives
 * concatenated part by part (`MIGRATION_PARTS`), and the rest of the plan
 * from `finish`, are the plan `planMigration` makes of the same records
 * and links in the same order. What the plan says over the whole graph —
 * counts, words, the files let go, the values a unique field would see
 * shared — is kept here as records come, never re-read. A store keeps one
 * record to an id, and so does a planner: two records handed under one id
 * are judged each by its own kind, where `planMigration` once judged them
 * by every record of that id.
 */
export interface MigrationPlanner {
  /** A stored record: what becomes of it. Every record comes before any link. */
  node(node: Readonly<Record<string, unknown>>, ends: MigrationEnds): MigrationStep;
  /** A stored link: what becomes of it. */
  edge(edge: GraphEdge, ends: MigrationEnds): MigrationStep;
  /**
   * Everything the plan says but its primitives. Once, after the last record
   * and link. A planner kept by the caller (`MigrationKeeping`) is handed
   * what its keeping holds, read back (`MigrationKept`); one kept in memory
   * reads its own.
   */
  finish(kept?: MigrationKept): Omit<MigrationPlan, "primitives">;
  /** What the planner has said so far, as plain data: handed to `migrationPlanner` again with the same keeping, it goes on where this one stopped. */
  state(): MigrationPlannerState;
}

/**
 * WHAT A PLANNER HAS SAID SO FAR, AS PLAIN DATA (Cloud PS-9): its counts
 * and the sentences it will say, each with how many records it was said
 * of, in the order each was first said. Small whatever the app's size:
 * bounded by the declarations, not the records. What grows with the
 * records — the files held, the values a unique field holds — is the
 * keeping's (`MigrationKeeping`).
 */
export interface MigrationPlannerState {
  readonly counts: MigrationPlan["counts"];
  readonly missingRequired: number;
  readonly said: readonly (readonly [sentence: string, records: number])[];
  readonly movedByRoom: readonly (readonly [room: string, messages: number])[];
  readonly takenByRoom: readonly (readonly [room: string, messages: number])[];
  readonly frameworkRecords: number;
  readonly orphaned: number;
  /** Whether a link has been handed, so no more records may be. */
  readonly linking: boolean;
}

/**
 * WHERE A PLANNER KEEPS WHAT GROWS WITH THE RECORDS (Cloud PS-9): every
 * file a record holds before the change and every one a record holds
 * after, and the values unique fields hold as the declaration before held
 * them (`stood`) and as the change leaves them (`comes`). `planMigration`
 * keeps them in memory; a migration planned in steps keeps them in the
 * port, and reads them back for `finish` (`MigrationKept`).
 */
export interface MigrationKeeping {
  /** A file a record holds before the change: the first held first, and the last held at an address its value. */
  heldBefore(file: FileValue): void;
  /** The address of a file a record holds after the change. */
  held(href: string): void;
  readonly stood: SharedValueKeep;
  readonly comes: SharedValueKeep;
}

/** What a keeping holds, read back for `finish`: the files held before that none holds after, first held first, and each side's shared values as `sharedGroupsSaid` says them. */
export interface MigrationKept {
  readonly files: readonly FileValue[];
  readonly stood: readonly SharedValue[];
  readonly comes: readonly SharedValue[];
}

/** A planner's keeping in memory, and what it holds read back. */
function memoryKeeping(): MigrationKeeping & { kept(): MigrationKept } {
  // Every file a record holds afterwards, by its address; what a record held before and none holds after is lost.
  const held = new Set<string>();
  // Every file a record holds before, by its address, first held first.
  const heldBefore = new Map<string, FileValue>();
  const stood = memorySharedKeep();
  const comes = memorySharedKeep();
  return {
    heldBefore: (file) => void heldBefore.set(file.href, file),
    held: (href) => void held.add(href),
    stood,
    comes,
    kept: () => ({ files: [...heldBefore.values()].filter((file) => !held.has(file.href)), stood: stood.said(), comes: comes.said() }),
  };
}

/** The plan of a change to an app over its stored records (see the note above). */
export function planMigration(before: GraviewDocument, after: GraviewDocument, graph: StoredGraph, options: MigrationOptions = {}): MigrationPlan {
  const planner = migrationPlanner(before, after, options);
  const byId = new Map<string, Record<string, unknown>>();
  for (const node of graph.nodes) if (!byId.has(String(node["id"]))) byId.set(String(node["id"]), node);
  const ends: MigrationEnds = (id) => byId.get(id) as { readonly kind: unknown } | undefined;
  const parts = new Map<MigrationPart, Primitive[]>(MIGRATION_PARTS.map((part) => [part, []]));
  const take = (step: MigrationStep) => {
    for (const part of MIGRATION_PARTS) if (step[part]) parts.get(part)!.push(...step[part]);
  };
  for (const node of graph.nodes) take(planner.node(node, ends));
  for (const edge of graph.edges) take(planner.edge(edge, ends));
  const rest = planner.finish();
  return { primitives: MIGRATION_PARTS.flatMap((part) => parts.get(part)!), ...rest };
}

/** What a change does to a record, as the records at a link's end are asked of. */
type Fate = "framework" | "taken" | "removed" | "rekinded" | "kept";

/** The planner `planMigration` runs over the whole graph (see `MigrationPlanner`). */
export function migrationPlanner(before: GraviewDocument, after: GraviewDocument, options: MigrationOptions = {}, resume?: { readonly keeping: MigrationKeeping; readonly state?: MigrationPlannerState }): MigrationPlanner {
  // A framework kind the app did not declare before is the framework's, whatever the change does: kept as it is. One the app declared is the app's.
  const frameworkKinds = new Set(FRAMEWORK_KINDS.filter((kind) => before.kinds[kind] === undefined));
  const resumed = resume?.state;
  const counts = resumed ? { ...resumed.counts } : { moved: 0, coerced: 0, defaulted: 0, filled: 0, cleared: 0, removedNodes: 0, removedEdges: 0, broughtBack: 0, talkTaken: 0, talkRemoved: 0, talkMoved: 0 };
  let missingRequired = resumed?.missingRequired ?? 0;
  // A date or a time a value is retyped into is read on the app's wall, as the declaration after the change says it: the same plan wherever it is made.
  const zone = after.brand?.timeZone;
  const fills = options.fills ?? [];
  const tally = new Map<string, number>(resumed?.said);
  const note = (sentence: string) => tally.set(sentence, (tally.get(sentence) ?? 0) + 1);

  // Which after-kind each before-kind continues as (identity or rename), and which edge names map.
  const kindAfter = new Map<string, string>();
  for (const [name, spec] of Object.entries(after.kinds)) {
    const src = sourceKind(before.kinds, name, spec as Kinds[string] & { renamedFrom?: string });
    if (src) kindAfter.set(src, name);
  }
  const edgeAfter = new Map<string, string>();
  for (const spec of Object.values(after.kinds)) {
    for (const [name, e] of Object.entries(spec.edges ?? {})) {
      const from = (e as { renamedFrom?: string }).renamedFrom;
      if (from && !Object.values(before.kinds).some((k) => k.edges?.[name])) edgeAfter.set(from, name);
    }
  }
  for (const spec of Object.values(before.kinds)) for (const name of Object.keys(spec.edges ?? {})) if (!edgeAfter.has(name) && Object.values(after.kinds).some((k) => k.edges?.[name])) edgeAfter.set(name, name);

  /*
   * A MESSAGE IN A ROOM THE CHANGE REMOVES IS TAKEN OUT WITH IT. Its room
   * field names one of the app's rooms, so it would not fit the new
   * declaration, and with no room to read it in nobody could. Moving it into
   * another room would show it to that room's readers, whom its own room may
   * have kept out — a room the host folds in under the same id included,
   * whose readers are the host's. So it goes in the same op, with its links,
   * and an undo of the change brings it back with the room, its pictures
   * held for it. The framework's own rooms (`~asks`, `~design`) are never an
   * app's to declare, so never removed.
   * Only a message somebody could read counts: one already removed (a
   * tombstone) goes unsaid.
   */
  const roomsBefore = before.rooms ?? {};
  const roomsAfter = after.rooms ?? {};
  const hostTalk = talkOptionsOf(options.talk);
  const talkedBefore: AppRooms = hostTalk ? talkRooms(before.rooms, hostTalk) : roomsBefore;
  const talkedAfter: AppRooms = hostTalk ? talkRooms(after.rooms, hostTalk) : roomsAfter;
  const roomGone = (room: unknown): room is string => typeof room === "string" && Object.hasOwn(roomsBefore, room) && !Object.hasOwn(roomsAfter, room);
  /*
   * A ROOM OF THE HOST'S THE CHANGE DISPLACES HANDS ITS MESSAGES TO THE
   * APP'S ROOM THAT TAKES ITS PLACE. With the host's talk on, an app with no
   * room for the whole app of its own talks in the host's "everyone" (and
   * one with no room to the owners, in the host's "owners"); a change that
   * adds one makes `talkRooms` leave the host's out, so its messages would
   * no longer fit. They were the whole app's conversation (or what was said
   * to the owners), and the app's new room is where that is had now: they
   * move into it in the same op — into one everybody reads where the change
   * adds several, since the host's was read by everybody, and no reader of
   * the new room was kept out of the host's. Only where no room stands in
   * for it are they taken out, as a removed room's are.
   * A room of the app's that takes the word of a host's room for another
   * purpose displaces it too: its messages would still fit, but be read by
   * the new room's readers — a request only its sender and the owners saw,
   * or a comment only those who see its record saw, by everybody. A thread
   * stands in for no room, so a displaced thread's messages are taken out.
   */
  const takenOver = (room: string): boolean => Object.hasOwn(roomsAfter, room) && (roomsAfter[room]!.about !== talkedBefore[room]!.about || roomsAfter[room]!.to !== talkedBefore[room]!.to);
  const hostGone = (room: unknown): room is string => typeof room === "string" && !Object.hasOwn(roomsBefore, room) && Object.hasOwn(talkedBefore, room) && (!Object.hasOwn(talkedAfter, room) || takenOver(room));
  const movedTo = new Map<string, string>();
  for (const [id, host] of Object.entries(talkedBefore)) {
    if (!hostGone(id)) continue;
    const standing = Object.keys(roomsAfter).filter((own) => standsFor(roomsAfter[own]!, host));
    const into = standing.find((own) => roomsAfter[own]!.read === undefined) ?? standing[0];
    if (into !== undefined) movedTo.set(id, into);
  }
  const foldedAfter = frameworkKinds.has(MESSAGE_KIND) && after.kinds[MESSAGE_KIND] === undefined;
  // A framework message taken out with its room: one the change removes, or one of the host's that no room of the app's stands in for.
  const takenWithRoom = (kind: unknown, room: unknown): boolean => foldedAfter && kind === MESSAGE_KIND && (roomGone(room) || (hostGone(room) && !movedTo.has(room)));
  // What the change does to a record, read from its kind and its room alone.
  const fateOf = (end: { readonly kind: unknown; readonly room?: unknown } | undefined): Fate => {
    if (end === undefined) return "kept";
    const kind = String(end.kind);
    if (frameworkKinds.has(kind)) return takenWithRoom(end.kind, end.room) ? "taken" : "framework";
    const to = kindAfter.get(kind);
    return to === undefined ? "removed" : to !== kind ? "rekinded" : "kept";
  };
  // Removed with nothing made again in its place: a record of a removed kind, or a message taken out with its room.
  const gone = (fate: Fate) => fate === "removed" || fate === "taken";
  const movedByRoom = new Map<string, number>(resumed?.movedByRoom);
  const takenByRoom = new Map<string, number>(resumed?.takenByRoom);
  let frameworkRecords = resumed?.frameworkRecords ?? 0;
  let orphaned = resumed?.orphaned ?? 0;

  // The files records hold before and after, and the values a unique field holds, as the declaration before held them over the stored records, and as the change leaves them.
  const inMemory = resume ? undefined : memoryKeeping();
  const keeping: MigrationKeeping = resume?.keeping ?? inMemory!;
  const stood = sharedValueFeed((kind) => uniqueOf(before.kinds, kind), Object.keys(before.kinds), keeping.stood);
  const comes = sharedValueFeed((kind) => uniqueOf(after.kinds, kind), Object.keys(after.kinds), keeping.comes);
  let linking = resumed?.linking ?? false;
  let finished = false;
  const open = (what: string) => {
    if (finished) throw new Error(`A migration planner takes no ${what} once finished.`);
  };

  return {
    node(node, ends) {
      open("record");
      if (linking) throw new Error("A migration planner is handed every record before any link.");
      const id = String(node["id"]);
      const oldKind = String(node["kind"]);
      const fate = fateOf(node as { readonly kind: unknown });
      for (const file of Object.values(node).flatMap(filesOf)) keeping.heldBefore(file);
      stood.node(node as AnyGraphNode);
      // The framework's message, which no document declares, holds its pictures for as long as the change keeps it (Graview HQ feature:f-chat-pictures), and while one taken out with its room can come back with an undo: never said to be let go.
      if (before.kinds[MESSAGE_KIND] === undefined && node["kind"] === MESSAGE_KIND) for (const file of Object.values(node).flatMap(filesOf)) keeping.held(file.href);
      if (fate === "framework" || fate === "taken") return frameworkNode(node, id, fate, ends);

      if (fate === "removed") {
        counts.removedNodes++;
        note(`${oldKind} record(s) removed with their kind`);
        return { removed: [{ op: "remove-node", node } as Primitive] };
      }
      const newKind = kindAfter.get(oldKind)!;
      const was = before.kinds[oldKind]!.fields;
      const now = after.kinds[newKind]!.fields;
      const next: Record<string, unknown> = {};
      const patchBefore: Record<string, unknown> = {};
      const patchAfter: Record<string, unknown> = {};
      for (const [field, spec] of Object.entries(now)) {
        const src = sourceField(was, field, spec as FieldSpec & { renamedFrom?: string });
        const old = src ? node[src] : undefined;
        let value: unknown = undefined;
        if (old !== undefined && old !== null && src) {
          value = coerce(old, was[src]!.type, spec, zone);
          if (value === undefined) {
            counts.cleared++;
            note(`${newKind}'s ${field}: value(s) that do not fit ${spec.type === "enum" ? "its options" : hasRange(spec) ? `${rangeWords(spec)}` : spec.type} cleared`);
          } else if (src !== field) {
            counts.moved++;
            note(`${newKind}'s ${src} renamed to ${field}, values kept`);
          } else if (canonicalize(value) !== canonicalize(old)) {
            counts.coerced++;
            note(`${newKind}'s ${field} converted to ${spec.type}`);
          }
        }
        if (value === undefined && spec.required && spec.default !== undefined) {
          value = spec.default;
          counts.defaulted++;
          note(`${newKind}'s ${field} filled with its default`);
        }
        if (value !== undefined) next[field] = value;
        for (const file of filesOf(value)) keeping.held(file.href);
        // How a date repeats goes with it, renamed with it; a date that no longer repeats loses it.
        const repeat = src && was[src]!.repeats ? node[`${src}Repeat`] : undefined;
        if (repeat !== undefined && value !== undefined && spec.repeats) next[`${field}Repeat`] = repeat;
        else if (repeat !== undefined) {
          counts.cleared++;
          note(`${newKind}'s ${field} no longer repeats: how it repeated is removed`);
        }
      }
      const farBefore = linkedEdges(before.kinds[oldKind]!.edges);
      const farNow = linkedEdges(after.kinds[newKind]!.edges);
      const farKept = new Set<string>();
      for (const name of farNow.keys()) {
        const from = (after.kinds[newKind]!.edges![name] as { renamedFrom?: string }).renamedFrom;
        const src = farBefore.has(name) ? name : from && farBefore.has(from) ? from : undefined;
        if (!src) continue;
        farKept.add(src);
        if (node[src] === undefined || node[src] === null) continue;
        next[name] = node[src];
        if (src !== name) {
          counts.moved++;
          note(`"${src}" renamed to "${name}", links kept`);
        }
      }
      for (const name of farBefore.keys()) {
        if (farKept.has(name) || node[name] === undefined || node[name] === null) continue;
        counts.removedEdges++;
        note(`"${name}" link(s) removed with their relation`);
      }
      for (const fill of fills) {
        const spec = now[fill.field];
        if (fill.kind !== newKind || !spec || next[fill.field] !== undefined) continue;
        const source = fill.from !== undefined ? next[fill.from] : fill.value;
        const fromType: FieldType = fill.from !== undefined ? (now[fill.from]?.type ?? "string") : typeof source === "number" ? "number" : typeof source === "boolean" ? "boolean" : Array.isArray(source) ? "list" : "string";
        const value = coerce(source, fromType, spec, zone);
        if (value === undefined) continue;
        next[fill.field] = value;
        counts.filled++;
        note(`${newKind}'s ${fill.field} filled in${fill.from !== undefined ? ` from ${fill.from}` : ""}`);
      }
      /*
       * AN ARCHIVED RECORD STAYS ARCHIVED (FR-173) — unless its kind is now
       * never archived, when nothing could bring it back: it is brought back
       * in the same op, and said.
       */
      // A record a person said to leave alone stays so, whatever its kind is called now.
      if (node[LEFT_ALONE] === true) next[LEFT_ALONE] = true;
      // When it was made and last touched goes with it, a record made again under a renamed kind too (`touched.ts`): a migration that changes nothing of it touches nothing.
      // A field the kind kept under one of the names before this version is its own, renamed or cleared above, and never taken for a stamp.
      for (const [key, value] of Object.entries(touchedOf(node))) if (!(key in was)) next[key] = value;
      // A person bound to an account stays theirs while their kind is still the people (Roadmap f-invite-binds-existing-person).
      if (personSeatOf(node) !== undefined && after.kinds[newKind]!.people === true) next[PERSON_SEAT] = personSeatOf(node);
      if (isArchived(node)) {
        if (after.kinds[newKind]!.archives !== false) next[ARCHIVED] = true;
        else {
          counts.broughtBack++;
          note(`archived ${newKind} record(s) brought back, since ${newKind} is now kept or removed, never archived`);
        }
      }
      // Only what this change brings counts: a requirement new to the field, or a required value it clears (a narrowed range, a dropped option). A record that already lacked one is not made worse.
      for (const [field, spec] of Object.entries(now)) {
        if (!spec.required || next[field] !== undefined) continue;
        const src = sourceField(was, field, spec as FieldSpec & { renamedFrom?: string });
        if (!src || !was[src]!.required || (node[src] !== undefined && node[src] !== null)) missingRequired++;
      }
      for (const field of Object.keys(was)) {
        const kept = Object.entries(now).some(([f, spec]) => sourceField(was, f, spec as FieldSpec & { renamedFrom?: string }) === field);
        if (!kept && node[field] !== undefined) {
          counts.cleared++;
          note(`${newKind}'s ${field} removed, with its value(s)`);
        }
      }
      // The record as the change leaves it, for what it would hold unique.
      comes.node({ ...next, id, kind: newKind } as AnyGraphNode);
      if (fate === "rekinded") {
        // A kind cannot change in place: the record is made again under the new kind, with the same id.
        counts.moved++;
        note(`${oldKind} renamed to ${newKind}, records kept`);
        return { removed: [{ op: "remove-node", node } as Primitive], rekinded: [{ op: "add-node", node: { id, kind: newKind, ...next } } as Primitive] };
      }
      for (const key of new Set([...Object.keys(node), ...Object.keys(next)])) {
        if (key === "id" || key === "kind") continue;
        const a = node[key];
        const b = next[key];
        if (canonicalize(a) === canonicalize(b)) continue;
        patchBefore[key] = a === undefined ? UNSET : a;
        patchAfter[key] = b === undefined ? UNSET : b;
      }
      return Object.keys(patchAfter).length > 0 ? { patched: [{ op: "patch-node", id, before: patchBefore, after: patchAfter } as Primitive] } : {};
    },

    edge(edge, ends) {
      open("link");
      linking = true;
      stood.edge(edge);
      const from = fateOf(ends(edge.from));
      const to = fateOf(ends(edge.to));
      // A link of a message taken out with its room goes with it, whatever its relation, said with it.
      if (from === "taken" || to === "taken") return { unlinked: [{ op: "remove-edge", edge } as Primitive] };
      // A link of the framework's own record, which no document declares, stays with it: made again where its other end is, and removed only with a record the change removes.
      if ((from === "framework" || to === "framework") && !edgeAfter.has(edge.kind)) {
        if (gone(from) || gone(to)) {
          counts.removedEdges++;
          note(`link(s) to removed records removed`);
          return { unlinked: [{ op: "remove-edge", edge } as Primitive] };
        }
        if (from === "rekinded" || to === "rekinded") {
          comes.edge(edge);
          return { unlinked: [{ op: "remove-edge", edge } as Primitive], relinked: [{ op: "add-edge", edge } as Primitive] };
        }
        comes.edge(edge);
        return {};
      }
      const name = edgeAfter.get(edge.kind);
      if (!name || gone(from) || gone(to)) {
        counts.removedEdges++;
        note(!name ? `"${edge.kind}" link(s) removed with their relation` : `link(s) to removed records removed`);
        return { unlinked: [{ op: "remove-edge", edge } as Primitive] };
      }
      if (name !== edge.kind || from === "rekinded" || to === "rekinded") {
        const again: GraphEdge = { kind: name, from: edge.from, to: edge.to };
        comes.edge(again);
        if (name !== edge.kind) {
          counts.moved++;
          note(`"${edge.kind}" renamed to "${name}", links kept`);
        }
        return { unlinked: [{ op: "remove-edge", edge } as Primitive], relinked: [{ op: "add-edge", edge: again } as Primitive] };
      }
      comes.edge(edge);
      return {};
    },

    state() {
      return { counts: { ...counts }, missingRequired, said: [...tally], movedByRoom: [...movedByRoom], takenByRoom: [...takenByRoom], frameworkRecords, orphaned, linking };
    },

    finish(given) {
      open("second finish");
      const kept = given ?? inMemory?.kept();
      if (kept === undefined) throw new Error("A migration planner kept by its caller is handed what its keeping holds to finish.");
      finished = true;
      const words: string[] = [];
      /*
       * A KIND OF THE APP'S OWN NAMED `message`, brought in by the change (added
       * or renamed to it) while the store keeps the framework's messages, would
       * read them as the app's records: a store refuses to open so
       * (`refuseKeptTalkTaken`). The plan says so, and counts it as breaking.
       */
      if (frameworkKinds.has(MESSAGE_KIND) && after.kinds[MESSAGE_KIND] !== undefined && frameworkRecords > 0) counts.talkTaken = frameworkRecords;
      for (const [sentence, n] of tally) words.push(sentence.includes("record(s)") || sentence.includes("link(s)") || sentence.includes("value(s)") ? `${n} ${sentence.replace(/\(s\)/g, n === 1 ? "" : "s")}.` : `${sentence} (${plural(n, "record")}).`);
      if (orphaned > 0) words.push(orphaned === 1 ? "1 message about a removed record is kept; it shows again with the record if the change is undone." : `${orphaned} messages about removed records are kept; they show again with the records if the change is undone.`);
      for (const [room, n] of movedByRoom) {
        const into = movedTo.get(room)!;
        words.push(`${plural(n, "message")} in the host's room "${talkedBefore[room]!.title}" ${n === 1 ? "is" : "are"} moved into "${roomsAfter[into]!.title}", the app's own room ${roomsAfter[into]!.to === "owners" ? "to the owners" : "for the whole app"}, which takes its place.`);
      }
      for (const [room, n] of takenByRoom) {
        if (!Object.hasOwn(roomsBefore, room)) {
          words.push(`${plural(n, "message")} in the host's room "${talkedBefore[room]!.title}" ${n === 1 ? "is" : "are"} taken out: the app's own rooms leave it out now and none stands in for it; undoing the change brings ${n === 1 ? "it" : "them"} back.`);
          continue;
        }
        words.push(`${plural(n, "message")} in the removed room "${roomsBefore[room]!.title}" ${n === 1 ? "is" : "are"} taken out with it; nobody could read ${n === 1 ? "it" : "them"} without the room, and undoing the change brings ${n === 1 ? "it" : "them"} back.`);
      }
      if (counts.talkTaken > 0) words.push(`The app would declare a kind named "${MESSAGE_KIND}", the name the framework keeps its ${plural(counts.talkTaken, "message")} under; the app could not be opened over them. Give the kind another name.`);
      if (missingRequired > 0) words.push(`${plural(missingRequired, "required value")} would be missing; those records need ${missingRequired === 1 ? "it" : "them"} filled in.`);
      const files = [...kept.files];
      if (files.length > 0) words.push(`${plural(files.length, "file")} no record would hold any more (${files.map((file) => file.name).join(", ")}); the host decides what becomes of ${files.length === 1 ? "it" : "them"}.`);
      const { shared, already } = sharedOnceUnique(before, after, kindAfter, edgeAfter, kept.stood, kept.comes);
      for (const group of new Map(shared.map((one) => [`${one.kind}.${one.field}`, one])).values()) {
        const groups = shared.filter((one) => one.kind === group.kind && one.field === group.field);
        const records = groups.reduce((n, one) => n + one.ids.length, 0);
        // A number compares by value: only a text is compared as a name.
        const how = group.asWritten || after.kinds[group.kind]?.fields[group.field]?.type === "number" || after.kinds[group.kind]?.fields[group.field]?.type === "integer" ? "" : ", case, accents and spacing aside";
        words.push(
          already.has(`${group.kind}.${group.field}`)
            ? `${plural(records, `${group.kind} record`)} would come to share their ${group.field} with another${how} (${plural(groups.length, "value")}), as the change converts or brings them together: they are kept, and the ${group.field} is still unique, so tell them apart or merge them.`
            : `${plural(records, `${group.kind} record`)} share their ${group.field} with another${how} (${plural(groups.length, "value")}): they are kept, and the ${group.field} is unique from now on, so tell them apart or merge them.`,
        );
      }
      return { words, counts, missingRequired, files, shared };
    },
  };

  /** The framework's own record: kept as it is, moved into the room that takes its host's room's place, or taken out with its room. */
  function frameworkNode(node: Readonly<Record<string, unknown>>, id: string, fate: "framework" | "taken", ends: MigrationEnds): MigrationStep {
    frameworkRecords++;
    const room = node["room"];
    const removed = node["removed"] === true;
    if (fate === "taken") {
      if (!removed) {
        takenByRoom.set(String(room), (takenByRoom.get(String(room)) ?? 0) + 1);
        counts.talkRemoved++;
      }
      return { removed: [{ op: "remove-node", node } as Primitive] };
    }
    if (node["kind"] !== MESSAGE_KIND) return {};
    /*
     * A MESSAGE ABOUT A RECORD THE CHANGE REMOVES IS KEPT: what somebody said
     * is never lost with the record it was said on. It keeps the record it
     * was about as it was, so it shows again if the change is undone and the
     * record is back. It is said, and not counted as lost. One in a room the
     * change removes is taken out with the room (above), and said so instead.
     */
    const about = node["about"];
    if (!removed && typeof about === "string" && gone(fateOf(ends(about)))) orphaned++;
    if (!foldedAfter || typeof room !== "string" || !movedTo.has(room)) return {};
    // A removed message moves with the rest, so it fits too, unsaid.
    if (!removed) {
      movedByRoom.set(room, (movedByRoom.get(room) ?? 0) + 1);
      counts.talkMoved++;
    }
    return { talkMoved: [{ op: "patch-node", id, before: { room }, after: { room: movedTo.get(room) } } as Primitive] };
  }
}

/** How each kind of a document holds its fields unique, as `uniqueFieldsOf` reads a kind. */
const uniqueOf = (kinds: Kinds, kind: string): { readonly unique?: Readonly<Record<string, unknown>> } => ({ unique: Object.fromEntries(Object.entries(kinds[kind]?.fields ?? {}).flatMap(([field, spec]) => (spec.unique !== undefined ? [[field, spec.unique]] : []))) });

/**
 * The records, as the change leaves them, that share a value a field holds
 * unique and did not share it before: where the field did not hold it
 * unique before, or held it as written and by name now (each group then),
 * and where it did, each group the change makes — a value converted to
 * one another record holds ("5" and "5.0" as numbers), records brought
 * back or brought into one kind. `already`: the fields that were unique
 * before, said as the change leaves them. `stoodGroups`: what the stored
 * records shared as the declaration before held them; `cameGroups`: what
 * the records share as the change leaves them.
 */
function sharedOnceUnique(
  before: GraviewDocument,
  after: GraviewDocument,
  kindAfter: ReadonlyMap<string, string>,
  edgeAfter: ReadonlyMap<string, string>,
  stoodGroups: readonly SharedValue[],
  cameGroups: readonly SharedValue[],
): { readonly shared: SharedValue[]; readonly already: ReadonlySet<string> } {
  const was = new Map<string, boolean>();
  // Held within a relation before: the relation as the change names it after, by field.
  const wasWithin = new Map<string, string>();
  // Which before-kind's field each after-kind's field continues, for the groups that stood before.
  const fieldAfter = new Map<string, string>();
  for (const [from, to] of kindAfter) {
    const beforeFields = before.kinds[from]?.fields;
    for (const [field, spec] of Object.entries(after.kinds[to]?.fields ?? {})) {
      const src = sourceField(beforeFields, field, spec as FieldSpec & { renamedFrom?: string });
      if (src) fieldAfter.set(`${from}\u0000${src}`, `${to}.${field}`);
      // Held across the app before, and whether as written: a field held within each seat's sight was held across nothing the stored records say.
      const held = src && beforeFields![src]!.unique !== undefined ? uniqueFieldsOf({ unique: { [src]: beforeFields![src]!.unique } })[0] : undefined;
      if (held !== undefined && held.within !== "sight") was.set(`${to}.${field}`, held.asWritten);
      const relation = relationWithin(held?.within);
      if (relation !== undefined) wasWithin.set(`${to}.${field}`, edgeAfter.get(relation) ?? relation);
    }
  }
  // Newly held, or held more closely: by name where it was held as written, or across more than the one relation it was held within.
  const tighter = (kind: string, field: string, asWritten: boolean, within?: SharedValue["within"]) => !was.has(`${kind}.${field}`) || (was.get(`${kind}.${field}`) === true && !asWritten) || (wasWithin.has(`${kind}.${field}`) && wasWithin.get(`${kind}.${field}`) !== within?.relation);
  // The records that shared a value before, as the declaration before held it: each one's group, by the field it continues as.
  const stood = new Map<string, number>();
  stoodGroups.forEach((group, at) => {
    const into = fieldAfter.get(`${group.kind}\u0000${group.field}`);
    if (into !== undefined) for (const id of group.ids) stood.set(`${into}\u0000${id}`, at);
  });
  // A group the change makes: two of its records did not share the value before.
  const made = (one: SharedValue) => {
    const first = stood.get(`${one.kind}.${one.field}\u0000${one.ids[0]}`);
    return first === undefined || one.ids.some((id) => stood.get(`${one.kind}.${one.field}\u0000${id}`) !== first);
  };
  const shared = cameGroups.filter((one) => tighter(one.kind, one.field, one.asWritten, one.within) || made(one));
  return { shared, already: new Set(shared.filter((one) => !tighter(one.kind, one.field, one.asWritten, one.within)).map((one) => `${one.kind}.${one.field}`)) };
}
