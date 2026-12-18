import type { ArchivedOption } from "../../graph/archived.js";
import type { Policy, Principal, Sight, SightTest } from "../types.js";

/** The edges a graph can be asked about, to say what is joined to whom. */
export interface Joined {
  out(id: string, kind?: string, options?: ArchivedOption): readonly { readonly id: string }[];
  /** What links to a record; `{ archived: "all" }` asks for every link, a record set aside or not (what `reachedFrom` reads). */
  in(id: string, kind?: string, options?: ArchivedOption): readonly { readonly id: string }[];
  /** The record an id names, where the reader can say: what a sight that `follows` a field reads. */
  getNode?(id: string): ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
  /** What the graph holds, where it says: whether a kind declares a relation of a name a sight reads. */
  readonly schema?: { tryDefinition(kind: string): { readonly edges?: Readonly<Record<string, unknown>> } | undefined };
}

/**
 * WHAT A JUDGMENT OF SIGHT IS HANDED BESIDE THE RECORD (`sees`): who made
 * each record, whether a sight that shows only some fields may show it,
 * whether the record's links to the seat's own were judged by its host,
 * and the sight clock — the instant time tests are judged at, and the
 * zone a day is read in.
 */
export interface SeesOptions {
  /** Who made a record, from the log; without it, `own` reads the graph alone. */
  readonly records?: { creatorOf(id: string): string | undefined } | undefined;
  /** Whether a sight that shows only some fields may show the record (`fieldsJudged`); without it, only when field sight is loaded. */
  readonly judged?: boolean | undefined;
  /** Whether the record's links to the seat's own were judged by the host that served it and cannot be read here (`ownLinksJudgedThere`); for a bounded seat, one answer a seat (`linksJudgedEach`). */
  readonly linksJudged?: boolean | readonly boolean[] | undefined;
  /**
   * THE SIGHT CLOCK, in milliseconds since the epoch: the instant a time
   * test (`after`, `before`) is judged at. Without it a time test is met
   * by nothing — a sight that reads the clock shows nothing until it is
   * given one, and a sight that keeps back by the clock keeps everything.
   */
  readonly now?: number | undefined;
  /** The zone a `today` test reads the day in: the app's, as `today()` reads it. UTC when unsaid. */
  readonly timeZone?: string | undefined;
  /**
   * THE KINDS TURNED OFF HERE (FR-12): a record of one is seen by no seat
   * but the host's own, so a sight that reads another record — what it
   * follows, what reaches it, the membership a role is held in — reads none
   * of these (Graview HQ feature:f-sight-sharp-edges-after-0-3-4).
   */
  readonly turnedOff?: ReadonlySet<string> | undefined;
}

/** One record judged by one sight's conditions. */
export interface Judging {
  readonly policy: Policy;
  /** The seat as it acts (`actingAs`): the person an agent acts for. */
  readonly principal: Principal;
  readonly sight: Sight;
  readonly node: { readonly id: string; readonly kind: string };
  readonly graph: Joined;
  readonly options: SeesOptions;
  /** Whether this seat's own links were judged where the store was served (one seat's answer). */
  readonly linksJudged: boolean;
  /** Whether the owner's binding holds this seat on the record's kind. */
  readonly bound: boolean;
  /**
   * Ask again of another record: whether the seat sees it, by any sight, or
   * only by the sights `by` names (`Sight.name`) — judged in full, as `sees`
   * judges a record. What `follows` and `reachedFrom` read.
   */
  again(node: { readonly id: string; readonly kind: string }, by?: readonly string[]): boolean;
}

/**
 * ONE KIND OF CONDITION A SIGHT MAY CARRY (Graview HQ
 * feature:f-sights-say-a-control-plane). Every surface that asks what a
 * sight can show reads the registry (`SIGHT_CONDITIONS`), so a condition
 * added tomorrow cannot be judged by `sees` and forgotten by the rest:
 *
 *   - `scoped`: whether a sight carrying it shows only SOME records of a
 *     kind. Such a sight never makes a kind whole for a seat
 *     (`seesEveryRecord`), so ids are never minted past what it keeps.
 *   - `moves`: the kinds whose records can change its answer for a record
 *     WITHOUT an op touching that record — `"any"` where it reads another
 *     record's sight. A cache that re-judges only what an op touched
 *     (the served log, `logSeenBy`) re-judges a sight's kinds whenever an
 *     op touches one of these.
 *   - `readsClock`: whether its answer can change with the sight clock
 *     alone. A store that holds a policy with one keeps a clock, and moves
 *     every reading when it passes the next instant a record's answer flips.
 */
/** The names the registry knows its conditions by: a module each (`SIGHT_CONDITIONS`). */
export type SightConditionName = "field" | "time" | "follows" | "reached-from" | "mine" | "via-own" | "held-in" | "credential";

export interface SightCondition {
  /** What the registry calls it. */
  readonly name: SightConditionName;
  /** Whether a sight carries it. */
  carried(sight: Sight): boolean;
  readonly scoped: boolean;
  /** Read with the sight's policy where the kinds that move it are the policy's to say (the membership kinds `heldIn` reads); without it, a condition that needs it says `"any"`. */
  moves(sight: Sight, policy?: Pick<Policy, "memberships">): readonly string[] | "any";
  readonly readsClock: boolean;
  /** Whether the record meets it. A sight shows a record only when it meets every condition the sight carries. */
  judge(judging: Judging): boolean;
}

/**
 * WHAT A CONDITION SAYS OF A SIGHT, WITHOUT JUDGING A RECORD: whether a
 * sight carries it, and what moves it. What a page reads to tell a scoped
 * sight, or one that reads the clock, from the rest (`SIGHT_CONDITIONS_SAID`)
 * — a guest host or a composer that never judges a record carries no
 * judgment, and none of the clock's day math.
 */
export type SightConditionSaid = Omit<SightCondition, "judge">;

/** A condition with its judgment. Called as pure, so a bundle that reads only what the conditions say leaves every judgment out. */
export const judgedBy = (said: SightConditionSaid, judge: SightCondition["judge"]): SightCondition => ({ ...said, judge });

/** A sight's `where` or `unless` as a list of tests: one test said alone is a list of one. */
export const testsOf = (tests: SightTest | readonly SightTest[] | undefined): readonly SightTest[] =>
  tests === undefined ? [] : Array.isArray(tests) ? (tests as readonly SightTest[]) : [tests as SightTest];

/** A test of the clock (`after`, `before`), not of a value. */
export const isTimeTest = (test: SightTest): test is Extract<SightTest, { after: string }> | Extract<SightTest, { before: string }> => "after" in test || "before" in test;

/**
 * Whether a value reads as empty: absent, null or "". What `empty` tests,
 * and what a time test reads as no time at all (`ifEmpty`).
 */
export const isEmptyValue = (value: unknown): boolean => value === undefined || value === null || value === "";

/** A field's value on a record, read as its own property only. */
export const fieldOf = (node: { readonly id: string; readonly kind: string }, field: string): unknown => (Object.hasOwn(node, field) ? (node as Record<string, unknown>)[field] : undefined);
