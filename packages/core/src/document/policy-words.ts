import { derivedActOf, ownKindWords, relationActTitles } from "../mutations/derived-names.js";
import { documentRelationActOf } from "./relation-acts.js";
import { capitalize, listed, lowerFirst } from "../capital.js";
import { quoted, quotedAtTheEnd } from "./quote.js";
import type { GraviewDocument } from "./schema.js";
import { testsOf } from "../permissions/conditions/types.js";
import { followsOf } from "../permissions/conditions/follows.js";
import type { SightTest } from "../permissions/types.js";
import { VISITOR_SEAT } from "../visitor-seat.js";

/*
 * WHO MAY DO WHAT AND SEE WHAT, IN THE DECLARATION'S WORDS (FR-170).
 *
 * A grant, a sight and the people kind as a person reads them: a kind by
 * its noun and plural, an act by its title (a derived edit is "Change the
 * participant"), a relation by the name the declaration gives it. What an
 * edit says it did and what the preview of a change says are these same
 * sentences, so the two never tell a person different things.
 */

type Policy = NonNullable<GraviewDocument["policy"]>;
export type GrantWords = Policy["grants"][number];
export type SightWords = NonNullable<Policy["sees"]>[number];
type Kinds = GraviewDocument["kinds"];

const spoken = (name: string) => name.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`).replace(/-/g, " ");
const withA = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;

export const nounWords = (kinds: Kinds, kind: string): string => kinds[kind]?.noun ?? spoken(kind);
export function pluralWords(kinds: Kinds, kind: string): string {
  const plural = kinds[kind]?.plural;
  return plural ? lowerFirst(plural) : `${spoken(kind)}s`;
}

/** The one kind whose records are the people who sign in, when exactly one says so. */
export const peopleKinds = (kinds: Kinds): string[] => Object.keys(kinds).filter((kind) => kinds[kind]!.people === true);

/** Whoever never joined, as a roles list names them (`VISITOR_SEAT`): never a role, so never "a visitor". */
const VISITORS = "visitors (people who never joined)";

/**
 * "everyone", "an organizer", "an organizer or a participant", and visitors
 * last where it names them: "an elf or visitors (people who never joined)",
 * so the verb agrees with them (`namesVisitors`).
 */
export const whoWords = (roles: readonly string[] | "*"): string =>
  roles === "*" ? "everyone" : listed([...roles.filter((role) => role !== VISITOR_SEAT).map((role) => withA(spoken(role))), ...(roles.includes(VISITOR_SEAT) ? [VISITORS] : [])], "or");

/** Whether a roles list names visitors, said last and plural: "Visitors (people who never joined) see …". */
export const namesVisitors = (roles: readonly string[] | "*"): boolean => roles !== "*" && roles.includes(VISITOR_SEAT);

/** Who a grant reaches: "everyone", "everyone (people who came by the link too)", or the roles it names. */
export const grantWho = (grant: Pick<GrantWords, "roles" | "visitors">): string => (grant.roles === "*" && grant.visitors === true ? "everyone (people who came by the link too)" : whoWords(grant.roles));

/** An act as its button says it: its title, or a derived edit's ("Change the participant"). */
export function actWords(document: GraviewDocument, act: string): string {
  const title = document.acts?.[act]?.title;
  if (title) return quoted(title);
  const derived = derivedActOf(act);
  if (derived && document.kinds[derived.kind]) {
    const noun = nounWords(document.kinds, derived.kind);
    const words = { edit: `Change the ${noun}`, remove: `Remove the ${noun}`, archive: `Archive the ${noun}`, unarchive: `Bring back the ${noun}`, merge: `Merge the ${noun} into another`, "leave-alone": "Leave this one alone", "allow-tidying": "Allow tidying again", skip: "Skip this one", detach: "Change just this one", split: "Change from here" }[derived.act];
    return quoted(words);
  }
  // A relation's connect or disconnect, as its button says it: "Set the day", "Link a traveler".
  const relation = documentRelationActOf(act, document.kinds);
  if (relation) {
    const edges = Object.entries(document.kinds[relation.kind]?.edges ?? {});
    const reaches = (to: readonly string[] | "*") => (to === "*" ? "record" : to.map((target) => nounWords(document.kinds, target)).join(" or "));
    const edge = document.kinds[relation.kind]!.edges![relation.relation]!;
    const to = reaches(edge.to);
    const shared = edges.some(([other, spec]) => other !== relation.relation && reaches(spec.to) === to);
    const own = ownKindWords(relation.kind, relation.relation, edge, (name) => spoken(name).trim());
    return quoted(
      relationActTitles(relation.act, {
        to: own && "to" in own ? own.to : to,
        from: nounWords(document.kinds, relation.kind),
        one: edge.cardinality === "one",
        also: own && "also" in own ? own.also : shared && !own ? spoken(relation.relation).trim() : undefined,
      }).title,
    );
  }
  return quoted(act);
}

/** What a grant lets, without its stop: "a participant may "Change the participant" on participants, only on their own record". */
export function grantBody(document: GraviewDocument, grant: GrantWords): string {
  const runs = grant.mutations === "*" ? "do anything" : grant.mutations.length > 0 ? listed(grant.mutations.map((act) => actWords(document, act))) : "";
  // And what they may propose, which somebody who may run it accepts (Roadmap f-proposals-for-review).
  const proposes = grant.propose === undefined ? "" : `propose ${grant.propose === "*" ? "anything" : listed(grant.propose.map((act) => actWords(document, act)))} for review`;
  // And what it keeps out of those, which another grant may still give (Graview HQ feature:f-grants-can-deny).
  const except = grant.except && grant.except.length > 0 ? ` but ${listed(grant.except.map((act) => actWords(document, act)), "or")}` : "";
  const acts = `${[runs, proposes].filter(Boolean).join(" and ")}${except}`;
  // A grant naming no kind gives nothing (the policy matches no kind against it), and says so rather than reading as a grant on every kind.
  const kinds = !Array.isArray(grant.kinds) ? "" : grant.kinds.length > 0 ? ` on ${listed(grant.kinds.map((kind) => pluralWords(document.kinds, kind)))}` : " on no kind, so on nothing";
  const person = peopleKinds(document.kinds)[0];
  return `${grantWho(grant)} may ${acts}${kinds}${grant.self ? ", only on their own record" : ""}${grant.ownEnd ? `, only where they are the ${person ? nounWords(document.kinds, person) : "person"} at the other end of the link` : ""}${grant.heldIn ? `, only on ${heldInWords(document, grant.kinds, grant.heldIn)}` : ""}`;
}

/** A grant, said: "Everyone may "Take back a vote", only where they are the member at the other end of the link: "A vote is taken back only by whoever cast it."" */
export const grantSentence = (document: GraviewDocument, grant: GrantWords): string => `${capitalize(grantBody(document, grant))}${grant.describe ? `: ${quotedAtTheEnd(grant.describe)}` : "."}`;

export const grantGone = (document: GraviewDocument, grant: GrantWords): string => `The grant is removed that said ${grantBody(document, grant)}.`;

/** What a sight shows, without who: "matches, only those "givenBy" joins to their own participant". */
export function sightWords(document: GraviewDocument, sight: SightWords): string {
  const person = peopleKinds(document.kinds)[0];
  const fields = (names: readonly string[]) => listed(names.map((field) => spoken(field)));
  return `${listed(sight.kinds.map((kind) => pluralWords(document.kinds, kind)))}${sight.own ? ", only their own" : ""}${sight.via ? `, only those ${quoted(sight.via)} joins to their own ${person ? nounWords(document.kinds, person) : "record"}` : ""}${heldWords(document, sight, person)}${sight.fields ? `, only their ${fields(sight.fields)}` : ""}${sight.hide?.length ? `, without their ${fields(sight.hide)}` : ""}${sight.owner === "bound" ? ", the app's owner held to it too" : ""}`;
}

/**
 * What a sight asks of what a record holds (Graview HQ
 * feature:f-sight-follows-record-state): ", only those whose submitted is
 * true", ", only while they see the interview “forInterview” names".
 */
function heldWords(document: GraviewDocument, sight: SightWords, person: string | undefined): string {
  const followed = (relation: string) => {
    const to = new Set(sight.kinds.flatMap((kind) => [document.kinds[kind]?.edges?.[relation]?.to ?? []].flat()).filter((one) => one !== "*"));
    return to.size > 0 ? listed([...to].map((kind) => nounWords(document.kinds, kind)), "or") : "record";
  };
  const where = testsOf(sight.where);
  const unless = testsOf(sight.unless);
  const follows = followsOf(sight);
  const reached = sight.reachedFrom;
  // The sights that must show it, by name (Graview HQ feature:f-sights-say-a-control-plane): ", as “live-support” shows it".
  const by = (names: readonly string[] | undefined) => (names === undefined ? "" : `, as ${listed(names.map((name) => quoted(name)), "or")} shows it`);
  return [
    where.length > 0 ? `, only those ${where.map(testWords).join(" and ")}` : "",
    unless.length > 0 ? `, not those ${unless.map(testWords).join(", nor those ")}` : "",
    follows ? `, only while they see the ${followed(follows.relation)} ${quoted(follows.relation)} names${by(follows.seenBy)}` : "",
    reached ? `, only those ${reached.credential ? `the ${nounWords(document.kinds, reached.kind)} they came in on` : withA(nounWords(document.kinds, reached.kind))} names by ${quoted(reached.relation)} while they see it${by(reached.seenBy)}` : "",
    sight.mine ? `, only those whose ${quoted(sight.mine)} is their own ${person ? nounWords(document.kinds, person) : "record"}` : "",
    sight.heldIn ? `, only ${heldInWords(document, sight.kinds, sight.heldIn)}` : "",
    // The credential the seat came in on (Graview HQ feature:f-principal-names-its-grant): ", only the one they came in on", ", only while they see the agent grant they came in on".
    sight.credential ? ", only the one they came in on" : "",
    sight.whileCredential ? `, only while they see the ${nounWords(document.kinds, sight.whileCredential.kind)} they came in on${by(sight.whileCredential.seenBy)}` : "",
  ].join("");
}

/**
 * A role held in a record, said (Graview HQ feature:f-sights-say-a-control-plane):
 * "those they are an owner of", "those where they are an owner or an admin
 * of the workspace “inWorkspace” names", "those they are a member of".
 */
export function heldInWords(document: GraviewDocument, kinds: readonly string[] | "*" | undefined, heldIn: NonNullable<SightWords["heldIn"]>): string {
  const as = heldIn.as === undefined ? "a member" : listed(heldIn.as.map((role) => withA(spoken(role))), "or");
  if (heldIn.through === undefined) return `those they are ${as} of`;
  const through = heldIn.through;
  const to = new Set((Array.isArray(kinds) ? kinds : []).flatMap((kind) => [document.kinds[kind]?.edges?.[through]?.to ?? []].flat()).filter((one) => one !== "*"));
  const named = to.size > 0 ? listed([...to].map((kind) => nounWords(document.kinds, kind)), "or") : "record";
  return `those where they are ${as} of the ${named} ${quoted(through)} names`;
}

/** A kind a request is let in by, said or unsaid: "An agent grant is what a request may be let in by: a sight may ask of the one a seat came in on." (Graview HQ feature:f-principal-names-its-grant) */
export function credentialSentence(kinds: Kinds, kind: string, credential: boolean, already = false): string {
  const noun = capitalize(withA(nounWords(kinds, kind)));
  if (!credential) return already ? `${noun} already is nothing a request is let in by.` : `${noun} is no longer what a request may be let in by.`;
  return `${noun} ${already ? "already is" : "is"} what a request may be let in by: a sight may ask of the one a seat came in on.`;
}

/** A kind whose records say who holds which role, said or unsaid: "A workspace member says who holds which role in a workspace: “memberAccount” names the person, “role” the role." */
export function membershipSentence(kinds: Kinds, kind: string, membership: NonNullable<Kinds[string]["membership"]> | undefined, already = false): string {
  const noun = withA(nounWords(kinds, kind));
  if (!membership) return already ? `${capitalize(noun)} already says nobody's role in anything.` : `${capitalize(noun)} no longer says who holds a role in anything.`;
  const to = [kinds[kind]?.edges?.[membership.of]?.to ?? []].flat().filter((one) => one !== "*");
  const of = to.length > 0 ? listed(to.map((one) => withA(nounWords(kinds, one))), "or") : `what ${quoted(membership.of)} names`;
  const said = `${capitalize(noun)} ${already ? "already says" : "says"} who holds which role in ${of}: ${quoted(membership.person)} names the person${membership.role ? `, ${quoted(membership.role)} the role` : ""}.`;
  return said;
}

/** One test of a field, said: "whose room is "staff"", "whose revoked at is empty", "whose expires at is later than now". */
function testWords(test: SightTest): string {
  const field = `whose ${spoken(test.field)}`;
  if ("is" in test) return `${field} is ${listed(test.is.map((value) => (typeof value === "string" ? `"${value}"` : String(value))), "or")}`;
  if ("empty" in test) return `${field} is ${test.empty ? "empty" : "set"}`;
  const when = "after" in test ? `later than ${offsetWords(test.after)}` : `earlier than ${offsetWords(test.before)}`;
  return `${field} is ${when}${test.ifEmpty ? ", or is empty" : ""}`;
}

const UNITS: Readonly<Record<string, string>> = { m: "minute", h: "hour", d: "day" };

/** The clock a test reads, said: "now", "2 hours from now", "30 days ago", "7 days from today", "a day before today". */
function offsetWords(said: string): string {
  const match = /^(now|today)(?:([+-])(\d+)([mhd]))?$/.exec(said);
  if (!match) return quoted(said);
  const [, from, sign, count, unit] = match;
  if (count === undefined || Number(count) === 0) return from!;
  const amount = `${count === "1" ? (unit === "h" ? "an" : "a") : count} ${UNITS[unit!]}${count === "1" ? "" : "s"}`;
  if (from === "now") return sign === "+" ? `${amount} from now` : `${amount} ago`;
  return sign === "+" ? `${amount} from today` : `${amount} before today`;
}

/** A sight, said: "A participant sees matches, only those "givenBy" joins to their own participant." */
export const sightSentence = (document: GraviewDocument, sight: SightWords): string => `${capitalize(whoWords(sight.roles))} ${namesVisitors(sight.roles) ? "see" : "sees"} ${sightWords(document, sight)}${sight.description ? `: ${quotedAtTheEnd(sight.description)}` : "."}`;

export const sightGone = (document: GraviewDocument, sight: SightWords): string => `The sight is removed that showed ${whoWords(sight.roles)} ${sightWords(document, sight)}.`;

/** The people kind said or unsaid: "Participants are now the people who sign in: a participant whose id is someone's is that person." */
export function peopleSentence(kinds: Kinds, kind: string, people: boolean, already = false): string {
  const plural = capitalize(pluralWords(kinds, kind));
  if (people) return already ? `${plural} are already the people who sign in.` : `${plural} are now the people who sign in: ${withA(nounWords(kinds, kind))} whose id is someone's is that person.`;
  return already ? `${plural} were not the people who sign in.` : `${plural} are no longer the people who sign in.`;
}

/** Whether a kind's records may be named in chat with `@`, beside the people (Graview HQ feature:f-personas-mentionable-edit-and-people-kind), as an edit and a preview say it. */
export function mentionableSentence(kinds: Kinds, kind: string, mentionable: boolean, already = false): string {
  const plural = capitalize(pluralWords(kinds, kind));
  if (mentionable) return already ? `${plural} may already be named in chat with “@”.` : `${plural} may be named in chat with “@”, beside the people.`;
  return already ? `${plural} were not named in chat with “@”.` : `${plural} may no longer be named in chat with “@”.`;
}

/** Whether a kind's records are archived and merged, or only kept and removed (FR-173), as an edit and a preview say it. */
export function archivesSentence(kinds: Kinds, kind: string, archives: boolean, already = false): string {
  const plural = capitalize(pluralWords(kinds, kind));
  const acts = (and: string) => `archive-${kind}, unarchive-${kind} ${and} merge-${kind}`;
  if (archives) return already ? `${plural} can already be archived and merged.` : `${plural} can be archived and merged again: the app offers ${acts("and")}.`;
  return already
    ? `${plural} are already kept or removed, never archived.`
    : `${plural} are kept or removed, never archived: the app no longer offers ${acts("or")}, and ${withA(nounWords(kinds, kind))} archived before is brought back when the change lands.`;
}

/** What the app's own actor may do to a kind, or to one relation of it, on its own, as an edit and a preview say it. */
export function tidyingSentence(kinds: Kinds, kind: string, relation: string | undefined, tidying: "never" | "no-links" | "allowed", already = false): string {
  const plural = capitalize(pluralWords(kinds, kind));
  if (relation !== undefined) {
    const link = `${withA(nounWords(kinds, kind))}'s “${relation}” links`;
    if (tidying === "never") return already ? `${capitalize(link)} were already never made or broken automatically.` : `${capitalize(link)} are never made or broken automatically: tidying may suggest one, and a person decides.`;
    return already ? `${capitalize(link)} could already be tidied.` : `${capitalize(link)} can be tidied again.`;
  }
  if (tidying === "never") return already ? `${plural} were already never tidied.` : `${plural} are never tidied: nothing automated changes them or their links on its own, and tidying may only suggest.`;
  if (tidying === "no-links") return already ? `${plural} were already never linked automatically.` : `${plural} are never linked or unlinked automatically: tidying may change them, and only suggest a link.`;
  return already ? `${plural} could already be tidied.` : `${plural} can be tidied again.`;
}

/** What the app says of suggestions as a whole: the votes at which its own actor makes one, or none. */
export function appTidyingSentence(autoAcceptAt: number | undefined, already = false): string {
  if (autoAcceptAt === undefined) return already ? "A suggestion already waited for somebody who may decide, however many voted for it." : "A suggestion now waits for somebody who may decide, however many vote for it.";
  const people = autoAcceptAt === 1 ? "one person" : `${autoAcceptAt} people`;
  return already ? `The app already made a suggestion on its own once ${people} voted for it.` : `The app makes a suggestion on its own once ${people} ${autoAcceptAt === 1 ? "votes" : "vote"} for it.`;
}

/** Whether the votes of people who came only by the app's link count toward a suggestion being made, said (Graview HQ feature:f-link-visitor-votes-and-auto-accept). */
export function visitorVotesSentence(counts: boolean, already = false): string {
  if (counts) return already ? "Votes from people who came by the app's link already counted toward a suggestion being made." : "Votes from people who came by the app's link now count toward a suggestion being made.";
  return already ? "Only members' votes already counted toward a suggestion being made; votes from people who came by the link are shown." : "Only members' votes now count toward a suggestion being made; votes from people who came by the link are still shown.";
}

/** Said where a stored document declared "visitor" among its roles and is read without it (Graview HQ feature:f-visitor-grant-is-not-a-role). */
export const VISITOR_UNDECLARED = "Visitors are no longer declared among the roles: a visitor is whoever never joined, and every grant and sight that names visitors still does.";
export const FIRST_GRANT = "The app gets a policy: from now on, only what a grant gives is allowed.";
export const FIRST_SIGHT = "From now on, a kind no sight names is seen by nobody but the system.";
export const NO_GRANT_LEFT = "No grant is left, so nobody but the system may do anything.";
export const NO_SIGHT_LEFT = "With no sight left, everyone sees everything.";
