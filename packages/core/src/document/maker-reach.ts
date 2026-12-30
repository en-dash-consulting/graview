import { canonicalize } from "./canonical.js";
import { actingAs, cameByLink, heldRoles, isBounded, isSystem, isVisitorSeat } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import { actsByKind, actsNamedBy, reachesAnotherApp, withoutWorkflowSetters, workflowsSetBy } from "../workflows/setter.js";
import { upgradeDocument } from "./upgrade.js";
import { actsSpelledAsGiven } from "./act-spellings.js";

/*
 * A CHANGE THE SEAT THAT MAKES IT MAY MAKE: only the app's owner changes
 * what anybody may see, do or run. Any other member's change is taken where
 * it leaves every reach as it was, judged by what each part of the app is
 * read by: a part that somebody short of everything reaches — through a
 * grant, a sight, a form, a workflow or the app's own actor, by name and
 * by everything that part names in turn — is the owner's to change. A role
 * that may run every act and sees whole every kind anybody sees reaches
 * everything before and after, so a part only it reaches is anybody's to
 * change. What cannot be read that way is the owner's.
 */

type Doc = Record<string, unknown>;
const isDoc = (value: unknown): value is Doc => typeof value === "object" && value !== null && !Array.isArray(value);
const part = (doc: Doc, key: string): Doc => (isDoc(doc[key]) ? (doc[key] as Doc) : {});
const listOf = (value: unknown): Doc[] => (Array.isArray(value) ? value.filter(isDoc) : []);

/** What any member may change without the owner: how the app looks and is laid out, never what it holds or who reaches it. */
const DRAWN = new Set(["$schema", "name", "description", "lenses", "views", "brand", "purpose", "pages"]);
/** The named parts read by name, judged one by one. */
const NAMED = ["kinds", "acts", "computed", "rules"] as const;
/** What a kind or an act says only to be read by people. */
const KIND_WORDS = ["noun", "plural", "aliases", "description", "figure", "page"];
const ACT_WORDS = ["title", "description", "fromTheOtherEnd"];
/** What a kind or an act says of who may reach it, wherever it is: the owner's to change on any of them. */
const KIND_HOLDS = ["people", "membership", "credential", "persona", "mentionable", "content", "tidying", "archives", "host", "derives", "renamedFrom"];
const ACT_HOLDS = ["host", "by"];
/** What says nothing of the parts it names. */
const QUIET = new Set(["workflows", "forms", "policy", "roles", "format", "formatVersion", "address"]);
/** A sight that says only these sees its kinds whole. */
const WHOLE_SIGHT = new Set(["name", "description", "notes", "roles", "kinds"]);

const without = (value: unknown, keys: readonly string[]): string => {
  if (!isDoc(value)) return canonicalize(value ?? null);
  const kept: Doc = {};
  for (const [key, one] of Object.entries(value)) if (!keys.includes(key)) kept[key] = one;
  return canonicalize(kept);
};
const only = (value: unknown, keys: readonly string[]): string => {
  const kept: Doc = {};
  if (!isDoc(value)) return canonicalize(kept);
  for (const key of keys) if (value[key] !== undefined) kept[key] = value[key];
  return canonicalize(kept);
};

/** How much reading one judgment may take: past it, the change cannot be read, and is the owner's. */
const MOST_WORK = 20_000_000;
let work = 0;
let mostWork = MOST_WORK;
const spend = (amount: number): void => {
  work += amount;
  if (work > mostWork) throw new Error("too large to judge");
};

/** The names a declaration gives that hold a hyphen, by their first part, with how many parts each has: the only runs of a word's parts worth reading. */
interface Named {
  readonly names: ReadonlySet<string>;
  readonly byFirst: ReadonlyMap<string, readonly number[]>;
}
let NAMED_IN = new WeakMap<Doc, Named>();
function namedIn(doc: Doc): Named {
  const kept = NAMED_IN.get(doc);
  if (kept) return kept;
  const names = new Set<string>();
  const say = (name: string) => {
    if (name.includes("-")) names.add(name);
  };
  for (const section of NAMED) for (const name of Object.keys(part(doc, section))) say(name);
  for (const spec of Object.values(part(doc, "kinds"))) for (const edge of Object.keys(isDoc(spec) ? part(spec, "edges") : {})) [edge, kebab(edge)].forEach(say);
  const lengths = new Map<string, Set<number>>();
  for (const name of names) {
    const parts = name.split("-");
    const first = parts[0]!;
    if (!lengths.has(first)) lengths.set(first, new Set());
    lengths.get(first)!.add(parts.length);
  }
  const out: Named = { names, byFirst: new Map([...lengths].map(([first, counts]) => [first, [...counts]])) };
  NAMED_IN.set(doc, out);
  return out;
}
const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** Every word in a value's strings and keys, each part of a hyphenated word, and each run of its parts the declaration gives as a name: `connect-moment-taken-on` says `moment` and `taken-on`. */
function wordsIn(doc: Doc, value: unknown, out: Set<string> = new Set()): Set<string> {
  const { names, byFirst } = namedIn(doc);
  const add = (said: string) => {
    spend(said.length);
    for (const word of said.split(/[^A-Za-z0-9_-]+/)) {
      if (!word) continue;
      out.add(word);
      if (!word.includes("-")) continue;
      const parts = word.split("-");
      for (const one of parts) out.add(one);
      for (let i = 0; i < parts.length; i++)
        for (const count of byFirst.get(parts[i]!) ?? []) {
          if (count < 2 || i + count > parts.length) continue;
          spend(count);
          const run = parts.slice(i, i + count).join("-");
          if (names.has(run)) out.add(run);
        }
    }
  };
  const walk = (one: unknown) => {
    if (typeof one === "string") add(one);
    else if (Array.isArray(one)) for (const each of one) walk(each);
    else if (isDoc(one))
      for (const [key, each] of Object.entries(one)) {
        add(key);
        walk(each);
      }
  };
  walk(value);
  return out;
}

const names = (sight: Doc, kind: string): boolean => Array.isArray(sight["kinds"]) && (sight["kinds"] as unknown[]).includes(kind);
/** Whether a sight binds the owner on a kind (`owner: "bound"`): then nobody sees it whole by a sight alone. */
const boundOn = (sights: readonly Doc[], kind: string): boolean => sights.some((sight) => sight["owner"] !== undefined && names(sight, kind));
/** The kinds a role must see whole to reach everything: those the app had before the change, where it is judged against one; a kind the change adds starts seen by nobody. */
let judgedKinds: readonly string[] | undefined;
const kindsJudged = (doc: Doc): readonly string[] => judgedKinds ?? Object.keys(part(doc, "kinds"));

/** The roles somebody who never joined the app acts as: a visitor, and each role a visitors' form runs as. */
let OUTSIDERS = new WeakMap<Doc, Set<string>>();
function outsidersOf(doc: Doc): Set<string> {
  const kept = OUTSIDERS.get(doc);
  if (kept) return kept;
  const out = outsidersSaid(doc);
  OUTSIDERS.set(doc, out);
  return out;
}
function outsidersSaid(doc: Doc): Set<string> {
  return new Set(["visitor", ...Object.values(part(doc, "forms")).flatMap((form) => (isDoc(form) && typeof form["role"] === "string" ? [form["role"]] : []))]);
}
const namesOutsider = (doc: Doc, roles: unknown): boolean => Array.isArray(roles) && (roles as unknown[]).some((role) => outsidersOf(doc).has(String(role)));

/** What each role reaches, worked out once a judgment. */
let REACHES = new WeakMap<Doc, Map<string, boolean>>();

/** Whether a role alone — `"*"`, a member who holds none — reaches everything: runs every act on every kind (by a grant that excepts none, `except`), and sees whole each kind any sight shows. Never a visitor's role, nor one a visitors' form runs as. */
function reachesEverything(doc: Doc, role: string): boolean {
  const memo = REACHES.get(doc) ?? new Map<string, boolean>();
  REACHES.set(doc, memo);
  const kept = memo.get(role);
  if (kept !== undefined) return kept;
  const out = !outsidersOf(doc).has(role) && reachesAllAs(doc, role);
  memo.set(role, out);
  return out;
}

function reachesAllAs(doc: Doc, role: string): boolean {
  const policy = part(doc, "policy");
  const forRole = (one: Doc) => one["roles"] === "*" || (role !== "*" && Array.isArray(one["roles"]) && (one["roles"] as unknown[]).includes(role));
  const runsAll = listOf(policy["grants"]).some((grant) => forRole(grant) && grant["mutations"] === "*" && grant["except"] === undefined && (grant["kinds"] === undefined || grant["kinds"] === "*") && !grant["self"] && !grant["ownEnd"] && grant["heldIn"] === undefined);
  if (!runsAll) return false;
  const sights = listOf(policy["sees"]);
  if (sights.length === 0) return true;
  spend(kindsJudged(doc).length * sights.length);
  // Every kind there is, a kind no sight shows included (the system's and the owner's), and none a sight binds its owner on.
  return kindsJudged(doc).every((kind) => !boundOn(sights, kind) && sights.some((sight) => forRole(sight) && names(sight, kind) && Object.keys(sight).every((key) => WHOLE_SIGHT.has(key))));
}

/** Whether every member sees every kind whole, so no change can show anybody what was kept from them: no sight at all, or a whole sight for everybody on each kind. */
function everyoneSeesAll(doc: Doc): boolean {
  const sights = listOf(part(doc, "policy")["sees"]);
  if (sights.length === 0) return true;
  spend(Object.keys(part(doc, "kinds")).length * sights.length);
  return Object.keys(part(doc, "kinds")).every((kind) => !boundOn(sights, kind) && sights.some((sight) => sight["roles"] === "*" && names(sight, kind) && Object.keys(sight).every((key) => WHOLE_SIGHT.has(key))));
}

/** Something that reaches parts of the app by name, short of everything: who it is, in words, and the words it says. */
interface Reacher {
  readonly who: string;
  readonly words: Set<string>;
  readonly everyAct?: boolean;
  readonly everyKind?: boolean;
  /** Whether it acts — a grant or a form — and not only looks. */
  readonly acting?: boolean;
}

const rolesWords = (roles: unknown): string => (roles === "*" ? "every member" : Array.isArray(roles) ? `the ${(roles as unknown[]).map((role) => `“${String(role)}”`).join(" and ")} role${roles.length === 1 ? "" : "s"}` : "somebody");

/** Everybody short of everything, and what each reaches by name, in one declaration. */
function reachersOf(doc: Doc, maker: readonly string[], me?: string): Reacher[] {
  // A workflow runs whoever presses nothing: only one run as a role that reaches everything, changed by somebody who reaches everything, does nothing more.
  const makerReachesAll = maker.some((role) => reachesEverything(doc, role)) || reachesEverything(doc, "*");
  const short = (roles: unknown): boolean => roles === "*" ? !reachesEverything(doc, "*") : !Array.isArray(roles) || (roles as unknown[]).some((role) => !reachesEverything(doc, String(role)));
  const policy = part(doc, "policy");
  const out: Reacher[] = [];
  for (const grant of listOf(policy["grants"])) {
    // A role that reaches everything gains nothing; but only a maker who reaches everything too may change what it alone reaches, or the change is a deputy's.
    if (makerReachesAll && !grant["visitors"] && !short(grant["roles"])) continue;
    const every = grant["mutations"] === "*" || grant["propose"] === "*";
    out.push({ who: `what ${grant["visitors"] ? "people who come by the app's link" : rolesWords(grant["roles"])} may do`, words: wordsIn(doc, grant), everyAct: every, everyKind: every && (grant["kinds"] === undefined || grant["kinds"] === "*") });
  }
  const allSee = makerReachesAll && everyoneSeesAll(doc);
  // A sight for a visitor, or for the role a visitors' form runs as, is somebody's who never joined, whatever every member sees.
  for (const sight of listOf(policy["sees"])) if (!makerReachesAll || namesOutsider(doc, sight["roles"]) || (short(sight["roles"]) && !allSee)) out.push({ who: `what ${rolesWords(sight["roles"])} may see`, words: wordsIn(doc, sight) });
  for (const [name, form] of Object.entries(part(doc, "forms"))) out.push({ who: `the visitors' form “${name}”`, words: wordsIn(doc, form) });
  let index: ReturnType<typeof actsByKind> | undefined;
  for (const [name, workflow] of Object.entries(part(doc, "workflows"))) {
    if (!isDoc(workflow)) continue;
    const runsAs = workflow["runsAs"];
    // Only one the maker set themselves: another's runs as they set it, whatever it runs as.
    const setBy = isDoc(workflow["setBy"]) ? (workflow["setBy"] as Doc)["id"] : undefined;
    if (makerReachesAll && typeof runsAs === "string" && reachesEverything(doc, runsAs) && me !== undefined && setBy === me) continue;
    const { setBy: _setBy, ...own } = workflow;
    const named = actsNamedBy(own, doc, (index ??= actsByKind(doc)));
    out.push({ who: `the workflow “${String(workflow["title"] ?? name)}”`, words: new Set([...wordsIn(doc, own), ...named.kinds, ...named.acts]) });
  }
  // A kind whose page copy its roles edit is edited by them through `edit-<kind>`, granted when the app is compiled.
  for (const [kind, spec] of Object.entries(part(doc, "kinds"))) if (isDoc(spec) && spec["content"] !== undefined) out.push({ who: `the roles that edit the copy of “${kind}”`, words: new Set([kind, `edit-${kind}`]) });
  // What the app shares and keeps in step, and its own actor's tidying: each part it names is held as the rest are.
  const kept: Doc = {};
  for (const key of Object.keys(doc)) if (!DRAWN.has(key) && !(NAMED as readonly string[]).includes(key) && !QUIET.has(key)) kept[key] = doc[key];
  if (isDoc(doc["pages"]) && (doc["pages"] as Doc)["site"] !== undefined) kept["site"] = (doc["pages"] as Doc)["site"];
  out.push({ who: "what the app shares, keeps in step and tidies on its own", words: wordsIn(doc, kept) });
  return out;
}

/** Who beyond the app's members reaches parts of it by name: each grant and sight to a visitor or the role a visitors' form runs as, a grant to people by its link, each sight to everybody, each visitors' form, and what the app shares and keeps in step. */
function outsidersReach(doc: Doc): Reacher[] {
  const policy = part(doc, "policy");
  const out: Reacher[] = [];
  for (const grant of listOf(policy["grants"]))
    if (grant["visitors"] || namesOutsider(doc, grant["roles"])) {
      const every = grant["mutations"] === "*" || grant["propose"] === "*";
      out.push({ who: "what people beyond the app's members may do", words: wordsIn(doc, grant), everyAct: every, everyKind: every && (grant["kinds"] === undefined || grant["kinds"] === "*"), acting: true });
    }
  for (const sight of listOf(policy["sees"]))
    // A sight for everybody is served to people on the link and the visitors' forms too.
    if (namesOutsider(doc, sight["roles"]) || sight["roles"] === "*") out.push({ who: "what people beyond the app's members may see", words: wordsIn(doc, sight) });
  for (const [name, form] of Object.entries(part(doc, "forms"))) out.push({ who: `the visitors' form “${name}”`, words: wordsIn(doc, form), acting: true });
  const kept: Doc = {};
  for (const key of Object.keys(doc)) if (!DRAWN.has(key) && !(NAMED as readonly string[]).includes(key) && !QUIET.has(key)) kept[key] = doc[key];
  if (isDoc(doc["pages"]) && (doc["pages"] as Doc)["site"] !== undefined) kept["site"] = (doc["pages"] as Doc)["site"];
  if (Object.keys(kept).length > 0) out.push({ who: "what the app shares and keeps in step", words: wordsIn(doc, kept) });
  return out;
}

/** A declaration a seat hands back as the host keeps it: who set each workflow the host's word (`workflowsSetBy`), whatever the seat was shown of it or said. */
function asKept(was: Doc, after: Doc, by: Principal): Doc {
  return workflowsSetBy(was, after, by, []).document;
}

/** Each named part (`kinds.task`) somebody short of everything reaches, by name and through what it names in turn, and who reaches it first. */
function reachedIn(doc: Doc, maker: readonly string[], me?: string): Map<string, string> {
  const reachers = reachersOf(doc, maker, me);
  return reachedBy(doc, reachers, reachers.length > 1);
}

/** Each named part the reachers reach, by name and through what it names in turn; where anybody among them acts (`acting`), the kinds that say who people are and every rule too. */
function reachedBy(doc: Doc, reachers: readonly Reacher[], acting: boolean): Map<string, string> {
  const reached = new Map<string, string>();
  const kinds = part(doc, "kinds");
  const acts = part(doc, "acts");
  const queue: [string, string][] = [];
  // Relations by name, and the kinds that point at each kind: a rule, a condition or an act walks a relation by its name alone.
  const declaring = new Map<string, string[]>();
  const pointing = new Map<string, string[]>();
  const pointingAtAll: string[] = [];
  const listed = (map: Map<string, string[]>, key: string, kind: string) => {
    const list = map.get(key);
    if (list) list.push(kind);
    else map.set(key, [kind]);
  };
  for (const [kind, spec] of Object.entries(kinds))
    for (const [edge, one] of Object.entries(isDoc(spec) ? part(spec, "edges") : {})) {
      // By its name, and as a derived act spells it (`assignedTo`, `assigned-to`).
      for (const said of new Set([edge, kebab(edge)])) listed(declaring, said, kind);
      const to = isDoc(one) ? one["to"] : undefined;
      if (to === "*") pointingAtAll.push(kind);
      else for (const target of Array.isArray(to) ? to.map(String) : typeof to === "string" ? [to] : []) listed(pointing, target, kind);
    }
  // The acts that name each kind, in what they say or in their own name.
  const naming = new Map<string, string[]>();
  for (const [act, spec] of Object.entries(acts)) for (const word of wordsIn(doc, [act, spec])) if (Object.hasOwn(kinds, word)) listed(naming, word, act);
  let everyKind = false;
  let everyAct = false;
  let anyKind = false;
  const reach = (key: string, who: string) => {
    if (reached.has(key)) return;
    reached.set(key, who);
    const [section, name] = [key.slice(0, key.indexOf(".")), key.slice(key.indexOf(".") + 1)];
    for (const word of wordsIn(doc, part(doc, section)[name])) queue.push([word, who]);
    if (section === "kinds") {
      // A kind reached brings each act that names it: what an act writes there, whoever presses it, is read there.
      for (const act of naming.get(name) ?? []) reach(`acts.${act}`, who);
      // And each kind that points at it, whose relation reads it or writes through to it.
      for (const kind of pointing.get(name) ?? []) reach(`kinds.${kind}`, who);
      if (!anyKind) {
        anyKind = true;
        for (const kind of pointingAtAll) reach(`kinds.${kind}`, who);
      }
    }
    // An act that takes a record as an argument may be pressed on a record of any kind.
    if (section === "acts" && !everyKind && Object.values(part(isDoc(acts[name]) ? (acts[name] as Doc) : {}, "args")).some((arg) => isDoc(arg) && arg["type"] === undefined)) reachEveryKind(who);
  };
  const reachEveryKind = (who: string) => {
    if (everyKind) return;
    everyKind = true;
    for (const kind of Object.keys(kinds)) reach(`kinds.${kind}`, who);
  };
  // The kinds that say who people are and what they hold are read by every policy.
  for (const [kind, spec] of Object.entries(kinds)) if (acting && isDoc(spec) && (spec["people"] || spec["membership"] || spec["credential"] || spec["persona"])) reach(`kinds.${kind}`, "who the app's people are");
  for (const reacher of reachers) {
    if (reacher.everyAct && !everyAct) {
      everyAct = true;
      for (const act of Object.keys(acts)) reach(`acts.${act}`, reacher.who);
    }
    if (reacher.everyKind) reachEveryKind(reacher.who);
    for (const word of reacher.words) queue.push([word, reacher.who]);
  }
  // A rule holds whatever any act does, so it is held wherever anybody short of everything acts.
  if (acting) for (const rule of Object.keys(part(doc, "rules"))) reach(`rules.${rule}`, "what anybody may do");
  for (let at = 0; at < queue.length; at++) {
    const [word, who] = queue[at]!;
    for (const section of NAMED) if (Object.hasOwn(part(doc, section), word)) reach(`${section}.${word}`, who);
    for (const kind of declaring.get(word) ?? []) reach(`kinds.${kind}`, who);
  }
  return reached;
}

/** Whether a change is the app's owner's to make whatever it does: unsaid who makes it (the declaration's author), the host's own system, or one of the app's owners as it stood before. */
export function isOwnersChange(before: Doc | undefined, by: Principal | undefined): boolean {
  if (!by || isSystem(by)) return true;
  if (cameByLink(by) || isVisitorSeat(by) || isBounded(by)) return false;
  if (seatHoldsOwner(by)) return true;
  try {
    return judging(() => ownersChange(upgraded(before ?? {}), by));
  } catch {
    // What cannot be read is no owner's word.
    return false;
  }
}

export { heldRoles };

/**
 * WHETHER A DECLARATION CAN BE JUDGED AT ALL, on its own: read in full
 * within one side's share of the work. A change that leaves the app past
 * it is refused as it is made, so the app it leaves is one every later
 * change can still be judged against (each side its own share).
 */
function judgedAlone(doc: Doc, _by: Principal): boolean {
  try {
    return judging(() => {
      const now = upgraded(doc);
      judgedKinds = Object.keys(part(now, "kinds"));
      // As the seat that reaches least sees it, for whom nothing is set aside: what any later change is judged by.
      reachedIn(now, [], undefined);
      const outsiders = outsidersReach(now);
      reachedBy(now, outsiders, outsiders.some((one) => one.acting));
      forWhom(now["views"]);
      forWhom(now["lenses"]);
      forWhom(now["purpose"]);
      return true;
    });
  } catch {
    return false;
  } finally {
    judgedKinds = undefined;
  }
}
/** What judging a change may take in all: each side's share, and what comparing them takes. */
const MOST_FOR_A_CHANGE = 3 * MOST_WORK;
const TOO_COSTLY: ChangeBeyondItsMaker = { code: "change-beyond-its-maker", path: "", why: "Only the app's owner may make this change: the app it leaves is too large to say what each part reaches." };

/** Whether a member holds the role called the owner (`ownerRolesOf`): never a visitor, a person on the link or a bounded seat. */
const seatHoldsOwner = (by: Principal): boolean => {
  if (cameByLink(by) || isVisitorSeat(by) || isBounded(by)) return false;
  return heldRoles(by).includes("owner");
};

function ownersChange(was: Doc, by: Principal): boolean {
  // The role called the owner is the owner, named in the declaration or not (`ownerRolesOf`).
  const roles = heldRoles(by);
  if (roles.includes("owner")) return true;
  // No policy: every member may do everything, and so may change everything but who beyond the members reaches it (beyondMembers).
  if (!isDoc(was["policy"])) return true;
  // The app's own policy, never read as none: where it names the owner, nobody else is; where none is, a role that may run every act and sees everything.
  if (ownerNamed(was)) return false;
  return reachesEverything(was, "*") || roles.some((role) => reachesEverything(was, role));
}

/** A declaration in this build's format, with each act a grant or a repair names written as the act it spells, as the compile reads it: so a change is judged on what it changes and not on how it was spelled; as handed where it cannot be read. */
let UPGRADED = new WeakMap<object, Doc>();
function upgraded(doc: Doc): Doc {
  const kept = isDoc(doc) ? UPGRADED.get(doc) : undefined;
  if (kept) return kept;
  const out = upgradedNow(doc);
  if (isDoc(doc)) {
    UPGRADED.set(doc, out);
    UPGRADED.set(out, out);
  }
  return out;
}
function upgradedNow(doc: Doc): Doc {
  let out: unknown = doc;
  try {
    out = upgradeDocument(doc).document;
  } catch {
    out = doc;
  }
  spend(spellingWork(out));
  try {
    return actsSpelledAsGiven(out) as Doc;
  } catch {
    return out as Doc;
  }
}

/** What reading each act a grant or a repair names against every act the app gives costs, roughly. */
function spellingWork(doc: unknown): number {
  if (!isDoc(doc)) return 0;
  const kinds = part(doc, "kinds");
  let given = Object.keys(part(doc, "acts")).length;
  for (const spec of Object.values(kinds)) given += 12 + 4 * Object.keys(isDoc(spec) ? part(spec, "edges") : {}).length;
  let said = 0;
  for (const grant of listOf(part(doc, "policy")["grants"])) for (const key of ["mutations", "except"]) if (Array.isArray(grant[key])) said += (grant[key] as unknown[]).length;
  for (const rule of Object.values(part(doc, "rules"))) if (isDoc(rule) && Array.isArray(rule["repairs"])) said += rule["repairs"].length;
  // Read by each act's words once (`actsSpelledAsGiven`): what is said and what is given, each once.
  return said + given;
}

/** One judgment at a time: what it may read, and what it has worked out, start afresh with it. */
let depth = 0;
function judging<T>(run: () => T, most = MOST_WORK): T {
  if (depth === 0) {
    work = 0;
    mostWork = most;
    REACHES = new WeakMap();
    NAMED_IN = new WeakMap();
    OUTSIDERS = new WeakMap();
    UPGRADED = new WeakMap();
  }
  depth += 1;
  try {
    return run();
  } finally {
    depth -= 1;
  }
}

/** One part of a change only the app's owner may make, and why, in the words the owner reads. */
export interface ChangeBeyondItsMaker {
  readonly code: "change-beyond-its-maker" | "workflow-beyond-its-setter";
  readonly path: string;
  readonly why: string;
}

const ownersOnly = (what: string, why: string) => `Only the app's owner may change ${what}: ${why}, and a change to it could let somebody see, do or run more than before.`;

/**
 * WHAT A CHANGE TO THE DECLARATION DOES BEYOND THE SEAT THAT MAKES IT: none
 * where the seat is the host's own system or one of the app's owners (as the
 * app stood before the change); everything a seat that only looks, a visitor
 * or a person on the link changes; else each part the change touches that
 * reaches beyond it — who may do and see what, a visitor's form, what the
 * app shares or keeps in step, a kind, an act, a value worked out or a rule
 * that somebody short of everything reaches (before or after), what a kind
 * or an act says of who reaches it, and each workflow its seat could not set
 * (`workflowsSetBy`). A host refuses a change for any of them.
 */
export function changeBeyondItsMaker(before: Doc | undefined, after: Doc, by: Principal | undefined): readonly ChangeBeyondItsMaker[] {
  if (!by || isSystem(by)) return [];
  try {
    if (!isDoc(after)) throw new Error("not a declaration");
    // An app made now is its maker's: there is nobody yet whose reach it could change.
    if (before === undefined && !cameByLink(by) && !isVisitorSeat(by) && !isBounded(by)) return [];
    // The role called the owner may change anything, before anything is read.
    if (seatHoldsOwner(by)) return [];
    // An owner found by reach changes their own app as they please; anybody else leaves it one every member can still be judged against.
    if (!isOwnersChange(before, by) && !judgedAlone(after, by)) return [TOO_COSTLY];
    return judging(() => {
      const [was, now] = [upgraded(before ?? {}), upgraded(after)];
      judgedKinds = Object.keys(part(was, "kinds"));
      if (!isOwnersChange(was, by)) return beyondItsMaker(was, now, by);
      // The role called the owner may change anything; an owner found as a member who may do everything, all but what reaches beyond the members.
      return heldRoles(by).includes("owner") ? [] : beyondMembers(was, now, by);
    }, MOST_FOR_A_CHANGE);
  } catch {
    // What cannot be read is the owner's.
    return [{ code: "change-beyond-its-maker", path: "", why: "Only the app's owner may make this change: it could not be read to say what it reaches." }];
  } finally {
    judgedKinds = undefined;
  }
}

/** Whether a declaration calls a role the owner, in its roles or its grants. */
function ownerNamed(doc: Doc): boolean {
  const roles = Array.isArray(doc["roles"]) ? (doc["roles"] as unknown[]).map(String) : [];
  return roles.includes("owner") || listOf(part(doc, "policy")["grants"]).some((grant) => Array.isArray(grant["roles"]) && (grant["roles"] as unknown[]).includes("owner"));
}

/** In an app with no policy, what a member who is not its named owner may not change: what people beyond its members may do. */
function beyondMembers(was: Doc, now: Doc, by: Principal): ChangeBeyondItsMaker[] {
  const out: ChangeBeyondItsMaker[] = [...settersSaid(was, now, by)];
  // A policy where there was none says who the owner is from then on: the owner's to write.
  if (!isDoc(was["policy"]) && now["policy"] !== undefined) out.push({ code: "change-beyond-its-maker", path: "policy", why: ownersOnly("who may see and do what", "it says who the app's owner is") });
  // Every grant and sight that reaches whoever is not a member: everybody's, the visitor's, and each role a visitors' form runs as.
  const outsiders = outsidersOf;
  const reachesOut = (doc: Doc, one: Doc) => one["visitors"] || one["roles"] === "*" || (Array.isArray(one["roles"]) && (one["roles"] as unknown[]).some((role) => outsiders(was).has(String(role)) || outsiders(doc).has(String(role))));
  const visitors = (doc: Doc) => canonicalize([...listOf(part(doc, "policy")["grants"]), ...listOf(part(doc, "policy")["sees"])].filter((one) => reachesOut(doc, one)));
  if (out.length === 0 && visitors(was) !== visitors(now)) out.push({ code: "change-beyond-its-maker", path: "policy", why: ownersOnly("what people who come by the app's link may do", "they only read") });
  if (canonicalize(part(was, "pages")["site"] ?? null) !== canonicalize(part(now, "pages")["site"] ?? null)) out.push({ code: "change-beyond-its-maker", path: "pages.site", why: ownersOnly("who is shown the app's own face", "it says who is a visitor") });
  // Whether the votes of people who came by the link count toward a suggestion being made: what they may do.
  if (canonicalize(part(was, "tidying")["countVisitorVotes"] ?? null) !== canonicalize(part(now, "tidying")["countVisitorVotes"] ?? null)) out.push({ code: "change-beyond-its-maker", path: "tidying.countVisitorVotes", why: ownersOnly("whether the votes of people who come by the app's link count", "they only read") });
  const then = part(was, "workflows");
  for (const [name, workflow] of Object.entries(part(now, "workflows"))) {
    if (!isDoc(workflow)) continue;
    const { setBy: _a, status: _b, ...own } = workflow;
    const prior = isDoc(then[name]) ? (({ setBy: _c, status: _d, ...rest }) => rest)(then[name] as Doc) : undefined;
    if (reachesAnotherApp(Array.isArray(own["steps"]) ? (own["steps"] as unknown[]) : []) && canonicalize(prior ?? null) !== canonicalize(own)) out.push({ code: "workflow-beyond-its-setter", path: `workflows.${name}`, why: ownersOnly(`“${String(own["title"] ?? name)}”`, "it reaches another app") });
  }
  // Kept the named owner's whoever else may change everything, by design: what these say reaches past the members (a module's kinds and acts, a setting a host reads, a screen whoever stands before it reads) and is not read part by part.
  for (const key of ["forms", "findable", "connections", "publishing", "rooms", "version", "migrations", "modules", "settings", "devices"]) if (canonicalize(was[key] ?? null) !== canonicalize(now[key] ?? null)) out.push({ code: "change-beyond-its-maker", path: key, why: ownersOnly(key === "forms" ? "a visitors' form" : `the app's ${key}`, "it says what people beyond the app's members reach") });
  // And each kind, act, value worked out and rule those grants, sights, forms and shares read, before or after.
  const [before, after] = [outsidersReach(was), outsidersReach(now)];
  const reached = new Map([...reachedBy(was, before, before.some((one) => one.acting)), ...reachedBy(now, after, after.some((one) => one.acting))]);
  out.push(...namedChanged(was, now, reached));
  return out;
}

/** Each kind, act, value worked out or rule a change touches, beyond the words people read, that somebody in `reached` reaches. */
function namedChanged(was: Doc, after: Doc, reached: ReadonlyMap<string, string>): ChangeBeyondItsMaker[] {
  const out: ChangeBeyondItsMaker[] = [];
  for (const section of NAMED) {
    const [then, now] = [part(was, section), part(after, section)];
    const words = section === "kinds" ? KIND_WORDS : section === "acts" ? ACT_WORDS : [];
    for (const name of new Set([...Object.keys(then), ...Object.keys(now)])) {
      const path = `${section}.${name}`;
      const who = reached.get(path);
      if (who !== undefined && without(then[name], words) !== without(now[name], words)) out.push({ code: "change-beyond-its-maker", path, why: ownersOnly(`“${name}”`, `${who} reaches it`) });
    }
  }
  return out;
}

/** Each value under a key that says who a place or a view is for, anywhere in what the app draws. */
const FOR_WHOM = ["roles", "hidden", "visitors", "members", "export", "opens"];
function forWhom(value: unknown, at = "", out: string[] = []): string[] {
  spend(at.length + 1);
  if (Array.isArray(value)) value.forEach((one, i) => forWhom(one, isDoc(one) && typeof one["id"] === "string" ? `${at}.${one["id"]}` : `${at}.${i}`, out));
  else if (isDoc(value)) {
    // A place says who it is for even where it says nothing: unsaid, it is for everybody.
    if (typeof value["id"] === "string")
      for (const key of FOR_WHOM) {
        spend(at.length);
        out.push(`${at}.${key}=${canonicalize(value[key] ?? null)}`);
      }
    for (const [key, one] of Object.entries(value)) if (!FOR_WHOM.includes(key)) forWhom(one, `${at}.${key}`, out);
    else if (typeof value["id"] !== "string") out.push(`${at}.${key}=${canonicalize(one ?? null)}`);
  }
  return out.sort();
}

/** A workflow as it says what it does: without who set it, or whether it is paused. */
const withoutSetter = (workflow: unknown): unknown => {
  if (!isDoc(workflow)) return workflow ?? null;
  const { setBy: _setBy, status: _status, ...rest } = workflow;
  return rest;
};

/** Each workflow a change says was set by somebody other than the seat making it, or with roles it does not hold, where it says so anew: who set a workflow is the host's word (`workflowsSetBy`), never the declaration's. */
function settersSaid(was: Doc, after: Doc, by: Principal): ChangeBeyondItsMaker[] {
  const me = actingAs(by).id;
  const before = part(was, "workflows");
  const out: ChangeBeyondItsMaker[] = [];
  for (const [name, workflow] of Object.entries(part(after, "workflows"))) {
    if (!isDoc(workflow) || workflow["setBy"] === undefined) continue;
    const prior = before[name];
    // Handed back as it was told, whatever else of the workflow changed: the host writes who set it from then on.
    const told = isDoc(prior) && canonicalize(prior["setBy"] ?? null) === canonicalize(workflow["setBy"]);
    const said = isDoc(workflow["setBy"]) ? (workflow["setBy"] as Doc) : undefined;
    // Said anew, only as the host writes it for this seat (`workflowSetterOf`): its id, or none where it has none, and no role it does not hold.
    const asThisSeat = said !== undefined && said["id"] === me && (said["roles"] === undefined || (Array.isArray(said["roles"]) && (said["roles"] as unknown[]).every((role) => heldRoles(by).includes(String(role)))));
    if (!told && !asThisSeat) out.push({ code: "workflow-beyond-its-setter", path: `workflows.${name}`, why: ownersOnly(`who set “${String(workflow["title"] ?? name)}”`, "the host says who set a workflow") });
  }
  return out;
}

/**
 * WHO IS SHOWN WHO SET EACH WORKFLOW (`setBy`): the host's own system,
 * which runs the workflows by it, and the app's owners as a change to the
 * app judges them (`isOwnersChange`, the app as `document` — the one its
 * store was compiled from — says it) —
 * the role called the owner, every member where there is no policy, and
 * where none is named, a role that may run every act and sees every kind
 * whole. Nobody else: not a member who may run every act but is kept from
 * some of what there is, not a visitor, not a seat that only looks.
 */
export function seesWorkflowSetters(seat: Principal, document: Doc | undefined): boolean {
  // Without the declaration to judge by, nobody but the host's system.
  return isSystem(seat) || (isDoc(document) && isOwnersChange(document, seat));
}

/** The declaration as `seat` is shown its workflows: whole for whoever `seesWorkflowSetters` names (or the host says, `sees`), else without who set each (`withoutWorkflowSetters`). */
export function workflowSettersSeenBy<D>(document: D, seat: Principal, sees?: boolean): D {
  return (sees ?? seesWorkflowSetters(seat, isDoc(document) ? document : undefined)) ? document : withoutWorkflowSetters(document);
}

/** Each relation and field a kind takes from another kind's by its old name (`renamedFrom`). */
function takenFrom(doc: Doc): Set<string> {
  const out = new Set<string>();
  for (const [kind, spec] of Object.entries(part(doc, "kinds")))
    for (const section of ["fields", "edges"])
      for (const [name, one] of Object.entries(isDoc(spec) ? part(spec, section) : {})) if (isDoc(one) && typeof one["renamedFrom"] === "string") out.add(`${kind}.${section}.${name}<${one["renamedFrom"]}`);
  return out;
}

function beyondItsMaker(was: Doc, after: Doc, by: Principal): ChangeBeyondItsMaker[] {
  const out: ChangeBeyondItsMaker[] = [];
  if (cameByLink(by) || isVisitorSeat(by) || isBounded(by) || heldRoles(by).length === 0) {
    if (canonicalize(was) !== canonicalize(after)) out.push({ code: "change-beyond-its-maker", path: "", why: "Only a member who may change the app may change it." });
    return out;
  }
  for (const key of new Set([...Object.keys(was), ...Object.keys(after)])) {
    if ((NAMED as readonly string[]).includes(key) || key === "workflows") continue;
    if (key === "pages") {
      if (canonicalize(part(was, "pages")["site"] ?? null) !== canonicalize(part(after, "pages")["site"] ?? null)) out.push({ code: "change-beyond-its-maker", path: "pages.site", why: ownersOnly("who is shown the app's own face", "it says who is a visitor") });
      if (canonicalize(part(was, "pages")["history"] ?? null) !== canonicalize(part(after, "pages")["history"] ?? null)) out.push({ code: "change-beyond-its-maker", path: "pages.history", why: ownersOnly("whether the app offers its history", "it says what everybody is shown of what was") });
      continue;
    }
    if (key === "brand") {
      // The app's clock: a sight, a rule or an act that reads today reads it in this zone.
      for (const key of ["timeZone", "locale"]) if (canonicalize(part(was, "brand")[key] ?? null) !== canonicalize(part(after, "brand")[key] ?? null)) out.push({ code: "change-beyond-its-maker", path: `brand.${key}`, why: ownersOnly(key === "timeZone" ? "the app's time zone" : "the app's locale", "what is shown and allowed by the day is read in it") });
      continue;
    }
    if ((key === "views" || key === "lenses" || key === "purpose") && forWhom(was[key]).join("\n") !== forWhom(after[key]).join("\n")) out.push({ code: "change-beyond-its-maker", path: key, why: ownersOnly(key === "purpose" ? "who a job is for" : "who a place is for", "it says who is shown it") });
    if (DRAWN.has(key)) continue;
    if (canonicalize(was[key] ?? null) !== canonicalize(after[key] ?? null)) out.push({ code: "change-beyond-its-maker", path: key, why: ownersOnly(key === "policy" || key === "roles" ? "who may see and do what" : key === "forms" ? "a visitors' form" : `the app's ${key}`, "it says what somebody reaches") });
  }
  const roles = heldRoles(by);
  const reached = new Map([...reachedIn(was, roles, actingAs(by).id), ...reachedIn(asKept(was, after, by), roles, actingAs(by).id)]);
  // What the maker is not shown whole is not theirs to change, though nobody else is shown it either; nor the kind the app's conversations are kept as.
  const sights = listOf(part(was, "policy")["sees"]);
  const forMaker = (sight: Doc) => sight["roles"] === "*" || (Array.isArray(sight["roles"]) && (sight["roles"] as unknown[]).some((role) => roles.includes(String(role))));
  for (const kind of Object.keys(part(was, "kinds"))) if (sights.length > 0 && (boundOn(sights, kind) || !sights.some((sight) => forMaker(sight) && names(sight, kind) && Object.keys(sight).every((key) => WHOLE_SIGHT.has(key))))) reached.set(`kinds.${kind}`, reached.get(`kinds.${kind}`) ?? "what you are not shown whole");
  if (!Object.hasOwn(part(was, "kinds"), "message")) reached.set("kinds.message", "the app's conversations");
  // A relation or a field that takes another's by its old name takes that one's values or links: held as a change to the one it takes from.
  const taken = takenFrom(was);
  for (const one of takenFrom(after)) {
    if (taken.has(one)) continue;
    const [kind, section, name] = one.slice(0, one.indexOf("<")).split(".") as [string, string, string];
    const from = one.slice(one.indexOf("<") + 1);
    const elsewhere = Object.entries(part(was, "kinds")).some(([other, spec]) => other !== kind && isDoc(spec) && Object.hasOwn(part(spec, section), from));
    if (elsewhere) out.push({ code: "change-beyond-its-maker", path: `kinds.${kind}.${section}.${name}`, why: ownersOnly(`“${from}”`, "another kind's values or links would move to this one") });
  }
  // A kind taken away, or renamed, takes its records with it: the owner's, whoever reaches it.
  for (const kind of Object.keys(part(was, "kinds"))) if (!Object.hasOwn(part(after, "kinds"), kind)) out.push({ code: "change-beyond-its-maker", path: `kinds.${kind}`, why: ownersOnly(`whether “${kind}” is kept`, "its records go with it") });
  out.push(...settersSaid(was, after, by));
  // A workflow somebody else set is theirs: changed or taken away only by the app's owner or by whoever set it.
  const me = actingAs(by).id;
  const flowsAfter = part(after, "workflows");
  for (const [name, workflow] of Object.entries(part(was, "workflows"))) {
    const setBy = isDoc(workflow) && isDoc(workflow["setBy"]) ? (workflow["setBy"] as Doc)["id"] : undefined;
    // Pausing it changes when it runs, not what it does; resuming it sets it running again.
    const resumed = isDoc(workflow) && workflow["status"] === "paused" && !(isDoc(flowsAfter[name]) && (flowsAfter[name] as Doc)["status"] === "paused");
    const kept = Object.hasOwn(flowsAfter, name) && !resumed && canonicalize(withoutSetter(workflow)) === canonicalize(withoutSetter(flowsAfter[name]));
    if (!kept && (me === undefined || setBy !== me)) out.push({ code: "workflow-beyond-its-setter", path: `workflows.${name}`, why: ownersOnly(`“${String((isDoc(workflow) ? workflow["title"] : undefined) ?? name)}”`, "somebody else set it") });
  }
  for (const section of NAMED) {
    const [then, now] = [part(was, section), part(after, section)];
    for (const name of new Set([...Object.keys(then), ...Object.keys(now)])) {
      const path = `${section}.${name}`;
      const holds = section === "kinds" ? KIND_HOLDS : section === "acts" ? ACT_HOLDS : [];
      if (holds.length > 0 && only(then[name], holds) !== only(now[name], holds)) {
        out.push({ code: "change-beyond-its-maker", path, why: ownersOnly(`what “${name}” says of who reaches it`, "it is part of who may see and do what") });
        continue;
      }
      const words = section === "kinds" ? KIND_WORDS : section === "acts" ? ACT_WORDS : [];
      const who = reached.get(path);
      if (who !== undefined && without(then[name], words) !== without(now[name], words)) out.push({ code: "change-beyond-its-maker", path, why: ownersOnly(`“${name}”`, `${who} reaches it`) });
    }
  }
  // Judged as a seat that is not the app's owner, whatever roles the policy grants every act.
  for (const one of workflowsSetBy(was, after, by, []).beyond) out.push({ code: "workflow-beyond-its-setter", path: `workflows.${one.name}`, why: one.why });
  return out;
}

/**
 * WHAT A CHANGE WRITES INTO RECORDS AS IT IS MADE (`EditOutcome.fills`),
 * BEYOND THE SEAT THAT MAKES IT: each fill into a kind somebody short of
 * everything reaches, by anybody but the app's owner, which a host refuses
 * the change for as it refuses the rest.
 */
export function fillsBeyondItsMaker(before: Doc | undefined, after: Doc, by: Principal | undefined, fills: readonly { readonly kind: string; readonly field: string }[]): readonly ChangeBeyondItsMaker[] {
  if (!by || isSystem(by) || fills.length === 0) return [];
  try {
    if (before === undefined && !cameByLink(by) && !isVisitorSeat(by) && !isBounded(by)) return [];
    if (seatHoldsOwner(by)) return [];
    if (!isOwnersChange(before, by) && !judgedAlone(after, by)) return [{ ...TOO_COSTLY, path: `kinds.${fills[0]!.kind}.fields.${fills[0]!.field}` }];
    return judging(() => {
      const [was, now] = [upgraded(before ?? {}), upgraded(after)];
      judgedKinds = Object.keys(part(was, "kinds"));
      if (isOwnersChange(was, by)) return [];
      const roles = heldRoles(by);
      const reached = new Map([...reachedIn(was, roles, actingAs(by).id), ...reachedIn(asKept(was, now, by), roles, actingAs(by).id)]);
      return fills.flatMap((fill) => (cameByLink(by) || isVisitorSeat(by) || isBounded(by) || reached.has(`kinds.${fill.kind}`) ? [{ code: "change-beyond-its-maker" as const, path: `kinds.${fill.kind}.fields.${fill.field}`, why: ownersOnly(`the values of “${fill.field}”`, `${reached.get(`kinds.${fill.kind}`) ?? "somebody"} reaches it`) }] : []));
    }, MOST_FOR_A_CHANGE);
  } catch {
    return [{ code: "change-beyond-its-maker", path: "", why: "Only the app's owner may make this change: it could not be read to say what it reaches." }];
  } finally {
    judgedKinds = undefined;
  }
}

/**
 * A DECLARATION A SEAT HANDS WHOLE, JUDGED AS AN EDIT BY IT IS: who set each
 * workflow written from the host's word (`workflowsSetBy`), and beside it
 * every part of the change beyond the seat (`changeBeyondItsMaker`), which
 * a host refuses the change for.
 */
export function changeSetBy(before: Doc | undefined, after: Doc, by: Principal | undefined): { readonly document: Doc; readonly beyond: readonly ChangeBeyondItsMaker[] } {
  const beyond = changeBeyondItsMaker(before, after, by);
  if (!isDoc(after)) return { document: after, beyond };
  try {
    return { document: workflowsSetBy(before, after, by).document, beyond };
  } catch {
    return { document: after, beyond: [...beyond, { code: "change-beyond-its-maker", path: "", why: "Only the app's owner may make this change: it could not be read to say what it reaches." }] };
  }
}
