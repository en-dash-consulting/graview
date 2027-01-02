import type { Author } from "../ops/types.js";
import { knownAcrossCopies } from "../across-copies.js";

/**
 * Who is acting, and what they are allowed to be.
 *
 * A principal IS an author with roles. Attribution and authorization are the
 * same fact seen twice, not two systems: every op already records `{ kind,
 * id, session }`, so adding roles to that shape means the thing the log
 * blames is the thing the policy judged, by construction. There is no way to
 * act as one participant and be authorized as another.
 */
export interface Principal extends Author {
  readonly roles?: readonly string[];
  /** The person an agent acts for: its roles bound the agent's, and a `self` grant reads their id. */
  readonly onBehalfOf?: Principal;
  /**
   * A SEAT NO ONE PERSON HOLDS (Roadmap f-votes-shared-seat): the host
   * serves every signed-out visitor as this one principal (Cloud's
   * `anonymous`), or this reader is signed out. It reads what its roles let
   * it read, and its vote on a suggestion is nobody's, so the store refuses
   * one ("Sign in to vote on this suggestion") unless the host made such
   * votes advisory (`StoreOptions.votes`) and said which visitor this is
   * (`visitorKey`). It is nobody's own: no `own` sight, `self` or
   * `ownEnd` grant finds anything of it; a grant to everybody reaches it
   * only where the grant says `visitors: true`; and it takes back only
   * what the same visitor did (`visitorKey`).
   */
  readonly shared?: true;
  /**
   * THE ONE VISITOR BEHIND A SHARED SEAT, in the host's own key (a cookie's
   * id, say): what an advisory vote is kept under, so one stranger's vote
   * is theirs to change and no other's. Read only for a seat that is
   * `shared` or a `visitor`. Never `voter~` and 24 hex, the shape of the
   * name another seat is told the vote under (`voterApart`); `visitorKeyOf`
   * makes one that cannot be.
   */
  readonly visitorKey?: string;
  /**
   * ON A SHARED LINK, NOT A MEMBER (Graview HQ
   * feature:f-talk-link-visitor-principal): a person signed in who holds the
   * role a link gives and has not joined the app. The host says it; Talk
   * holds them to `talk.visitors` as it holds a signed-out visitor, and a
   * member holding the same role is not held to it. They stay who they are
   * otherwise: their own requests are kept under their own account.
   */
  readonly linkVisitor?: true;
  /**
   * WHETHER THIS SEAT IS SERVED THE APP'S PAST (`servesPast`): the values a
   * record held before, and who made each change. Unsaid, a member is and a
   * seat that came by the link (`shared`, `linkVisitor`) is not: it is
   * served the app as it is now. The host says `true` to serve a seat that
   * came by the link the past as a member's sight shows it (an owner's
   * choice to show visitors the app's history), or `false` to serve any
   * seat the present alone. A record since removed is never served to a
   * seat that came by the link, whatever this says.
   */
  readonly seesPast?: boolean;
  /**
   * A SEAT BOUNDED BY ANOTHER SEAT'S SIGHT (Graview HQ
   * feature:f-seat-bounded-by-another-seat): served only what this seat AND
   * the bound may both see. How an owner views the app as a member without
   * being shown what is kept from the owner — a match the owner is bound
   * not to see, a member's own conversation with the AI, a room the owner
   * cannot read. A record is shown when both seats see it; a field is kept
   * when either seat has it kept, and a field naming a record either may
   * not see is cleared (or the record withheld, where it cannot be
   * without it). Judged as the store moves, on every surface a seat is
   * served by, and kept apart from the seat's own view (`viewKey`). Such a
   * seat runs no act, proposes none and votes on none: it only looks.
   * Whether anything the seat alone would see was left out is
   * `leftOut` (`@graview/core/seat`), yes or no.
   */
  readonly boundBy?: Principal;
  /**
   * THE RECORD THIS REQUEST WAS LET IN BY (Graview HQ
   * feature:f-principal-names-its-grant): a chat's grant, a token, a paired
   * device — the one record, of a kind the policy holds as a credential
   * (`Policy.credentials`), that the host authenticated the request with.
   * Which principal a request is stays the host's; the store only reads the
   * id it is handed. A sight asks of it with `credential`,
   * `reachedFrom.credential` and `whileCredential`, so two chats of one
   * person are two seats, each shown what its own credential reaches. A
   * seat that names none, or names a record that is not a live credential,
   * is shown nothing by them. An agent acting for a seat reads that seat's
   * alone, never one of its own. Never kept on an op the seat writes.
   */
  readonly credential?: string;
}

/**
 * One permission: these roles may run these mutations, optionally only
 * against subjects of certain kinds.
 *
 * Deliberately small. A grant is a fact about the declaration — mutation
 * names and node kinds, both of which `graview check` can see — so "a
 * mutation no role can ever run" and "a role that may do nothing" are
 * build-time findings rather than things discovered by a person who cannot
 * press a button.
 */
export interface Grant {
  /**
   * Roles this grant is for. `"*"` means every member, including one with
   * no roles at all — and people who came by the app's link (the seat
   * every signed-out visitor shares, `Principal.shared`, and a person
   * signed in who is not a member, `Principal.linkVisitor`) only with
   * `visitors: true`.
   */
  readonly roles: readonly string[] | "*";
  /**
   * A GRANT TO EVERYBODY THAT REACHES PEOPLE WHO CAME BY THE LINK TOO:
   * with `roles: "*"`, the seat a host serves every signed-out visitor as
   * and a person signed in who is not a member run these acts as well.
   * Unsaid, it is the app's members. Read only with
   * `roles: "*"`; a role named outright reaches whoever holds it.
   */
  readonly visitors?: boolean;
  readonly mutations: readonly string[] | "*";
  /**
   * ACTS THIS GRANT DOES NOT GIVE (Graview HQ feature:f-grants-can-deny),
   * by name, though `mutations` names them or says `"*"`: how a policy
   * keeps an act to one role while another may run every other act —
   * `{ roles: ["editor"], mutations: "*", except: ["add-persona"] }`. It
   * narrows this grant alone: a role another grant gives the act still
   * runs it. A derived act is named as it is spelled (`edit-persona`), and
   * one excepted act is not a kind's every act: name each. A grant that
   * excepts any act gives no role everything, so it never makes anybody
   * the app's owner by reach.
   */
  readonly except?: readonly string[];
  /** Restricts the grant to subjects of these kinds. Defaults to all of them. */
  readonly kinds?: readonly string[] | "*";
  /** Shown when an action is withheld, so a refusal can say something useful. */
  readonly describe?: string;
  /**
   * Only on the principal's OWN record: the call's subject must be the node
   * whose id is the principal's. This is how a person edits their profile
   * without a role that edits everyone's — the grant reads "you, on yours".
   */
  readonly self?: boolean;
  /**
   * Only on the principal's OWN END of the link the act makes or breaks:
   * every record the call names at the far end of what it connects or
   * severs must be the principal's own (Roadmap f-own-end-grants). How a
   * voter takes back their own vote and nobody else's — the act is on the
   * idea, so `self` cannot say it. `graview check` refuses it on an act
   * that connects and severs nothing (`grant-own-end-without-link`).
   */
  readonly ownEnd?: boolean;
  /**
   * WHAT THESE ROLES MAY PROPOSE (Roadmap f-proposals-for-review): acts, by
   * name or `"*"`, that a seat holding the grant may not run but may ask
   * for — its call kept as a suggestion with the person as its author
   * (`propose`, `@graview/core/tidying`), made when somebody who may run it
   * accepts it. On the grant's `kinds`, as `mutations` are; `self` and
   * `ownEnd` hold what it runs, not what it proposes. A grant that only
   * proposes says `mutations: []`.
   */
  readonly propose?: readonly string[] | "*";
  /**
   * ONLY WHERE THE PRINCIPAL HOLDS A ROLE IN A RECORD (Graview HQ
   * feature:f-sights-say-a-control-plane): the call's subject — or the one
   * record its relation `through` names — has a live membership naming the
   * principal's own person, with a role among `as`. Judged of the call's
   * subject, as `self` is: an act that names no subject is never run by it.
   */
  readonly heldIn?: HeldIn;
}

/**
 * A ROLE HELD IN ONE RECORD (Graview HQ feature:f-sights-say-a-control-plane):
 * what a sight or a grant asks of the memberships the app keeps
 * (`Policy.memberships`). The record judged is T — the record itself, or,
 * with `through`, the one record its relation of that name names, one hop
 * and no further. It is met when a record M of a membership kind exists
 * whose `of` relation names T, whose `person` relation names the seat's own
 * record of the people kind, that is not archived, and whose role is one of
 * `as` (any role, without `as`).
 */
export interface HeldIn {
  /** The relation of the judged record that names the record the role is held in; absent, the record itself. */
  readonly through?: string;
  /** The roles that count, matched against the membership's role field; absent, any. */
  readonly as?: readonly string[];
  /** The membership kind to read, where more than one is of the same kind. */
  readonly by?: string;
}

/**
 * A KIND WHOSE RECORDS SAY WHO HOLDS WHICH ROLE IN WHICH RECORD (Graview HQ
 * feature:f-sights-say-a-control-plane): a team's member, a workspace's
 * member. `of` and `person` are relations of one, `role` a field.
 */
export interface Membership {
  /** The membership kind. */
  readonly kind: string;
  /** Its relation to the record the role is held in. */
  readonly of: string;
  /** Its relation to the person who holds it, of the people kind. */
  readonly person: string;
  /** Its field that holds the role; absent, a membership with no role. */
  readonly role?: string;
}

/**
 * A policy is deny-by-default, and its ABSENCE lets the app's members do
 * everything (people who came by its link only read).
 *
 * The second half matters as much as the first: a store with no policy is not
 * a store where nothing works, it is a store where permission is not a
 * concern yet. An app opts in by declaring one.
 */
/**
 * WHO MAY SEE WHAT. A grant says who may DO an act; a sight says who may
 * see the records of a kind at all. Like grants, sights are deny by
 * default once there are any (FR-02): a kind no sight names is seen by
 * nobody but the system, so a kind added tomorrow is kept from everybody
 * until somebody says who sees it, rather than shown to everybody. A kind
 * a sight names is seen by the roles it lists (`"*"`: everybody), and with
 * `own` only when it is theirs: their own record, one joined to it by an
 * edge (a shopper's test drive, their enquiry), or one they made.
 */
export interface Sight {
  readonly roles: readonly string[] | "*";
  readonly kinds: readonly string[];
  /** Only the principal's own records: their own record, what an edge joins to it, and what they made. */
  readonly own?: boolean;
  /**
   * Only the records this relation joins to the principal's own record (of
   * the people kind), at either end: `{ kinds: ["match"], via: "givenBy" }`
   * shows each giver their own match and not the one they receive in, which
   * `own` would (it reads every edge). `graview check` holds the relation
   * to one that reaches the people kind (`sight-via-misses-people`).
   */
  readonly via?: string;
  /**
   * ONLY THE RECORDS WHOSE FIELD HOLDS ONE OF THESE VALUES (Graview HQ
   * feature:f-chat-rooms): `{ kinds: ["message"], where: { field: "room",
   * is: ["staff"] } }` shows the staff room's messages and no other room's.
   * A record whose field holds none of them, or that is gone, is not shown
   * by this sight.
   */
  readonly where?: SightTest | readonly SightTest[];
  /**
   * NOT THE RECORDS WHOSE FIELD HOLDS ONE OF THESE VALUES (Graview HQ
   * feature:f-talk-request-status-and-moderation): `{ kinds: ["message"],
   * where: { field: "room", is: ["owners"] }, unless: { field: "hidden",
   * is: [true] } }` shows the owners' room without what its host held back.
   * A list keeps back a record that meets ANY of its tests: `unless: [{
   * field: "status", is: ["archived"] }, { field: "revokedAt", empty: false
   * }]` keeps back what is archived and what was revoked. `where` as a list
   * shows a record only when it meets EVERY test.
   */
  readonly unless?: SightTest | readonly SightTest[];
  /**
   * ONLY THE RECORDS WHOSE FIELD NAMES A RECORD THE SEAT SEES, or names
   * none: a thread's message follows the sight of the record it is on
   * (`follows: "about"`), so a seat that may not see the record sees none
   * of what was said about it. A record with no such field — a document's,
   * whose links are relations — follows the records its relation of that
   * name joins it to (`follows: "forInterview"`: an answer is seen once its
   * interview is).
   *
   * Said as `{ relation, seenBy }` (Graview HQ
   * feature:f-sights-say-a-control-plane), the record it names counts only
   * when one of the sights `seenBy` names shows it to the seat, judged in
   * full: `{ relation: "inWorkspace", seenBy: ["workspace-people"] }` shows
   * an app while its workspace is seen as one of its people, and not while
   * it is seen only as a public page is. Said bare, by any sight.
   */
  readonly follows?: string | SightFollows;
  /**
   * ONLY THE RECORDS ANOTHER RECORD THE SEAT SEES NAMES (Graview HQ
   * feature:f-sights-say-a-control-plane): `{ kind: "support-grant",
   * relation: "supportFor", seenBy: ["live-support"] }` shows an app while
   * some support grant whose `supportFor` names it is seen by the seat —
   * by one of the sights `seenBy` names, or by any sight when it names
   * none. Where `follows` asks that EVERY record this one names is seen,
   * this asks that SOME record naming it is. A record set aside (archived)
   * names nothing here.
   */
  readonly reachedFrom?: SightReachedFrom;
  /**
   * ONLY THE RECORDS WHOSE FIELD NAMES THE SEAT (Graview HQ
   * feature:f-conversations-in-the-graph): its account, or the person it is
   * bound to. A conversation with the AI is its asker's (`mine: "asker"`).
   * A record with no such field reads its relation of that name, as
   * `follows` does.
   */
  readonly mine?: string;
  /**
   * ONLY THE RECORDS THE SEAT HOLDS A ROLE IN (Graview HQ
   * feature:f-sights-say-a-control-plane): a live membership names the
   * record — or the record its relation `through` names — and the seat's
   * own person, with a role among `as` (`HeldIn`).
   */
  readonly heldIn?: HeldIn;
  /**
   * ONLY THE SEAT'S OWN CREDENTIAL (Graview HQ
   * feature:f-principal-names-its-grant): the one record the request was
   * let in by (`Principal.credential`), and no other record of its kind —
   * a chat sees its own grant, never another grant of the same person. A
   * seat that names no credential is shown nothing by it.
   */
  readonly credential?: true;
  /**
   * ONLY WHILE THE SEAT'S CREDENTIAL IS SEEN (Graview HQ
   * feature:f-principal-names-its-grant): the sight holds while the record
   * the request was let in by is a record of `kind`, not set aside, that
   * the seat sees — by one of the sights `seenBy` names, or by any sight.
   * How a role given for one grant (an all-apps chat's) is taken away the
   * moment the grant is revoked or runs out, on every surface, though no
   * record the sight shows was touched. A seat that names no credential is
   * shown nothing by it.
   */
  readonly whileCredential?: SightWhileCredential;
  /**
   * ONLY THESE FIELDS of the records it shows (Roadmap f-field-sight): an
   * allow list, so a field added tomorrow is kept from these roles until a
   * sight shows it. Absent, every field.
   */
  readonly fields?: readonly string[];
  /**
   * EVERY FIELD BUT THESE of the records it shows: `{ roles: ["parent"],
   * kinds: ["player"], hide: ["phone"] }` shows parents each player
   * without a phone number. With `fields`, the fields it lists but these.
   *
   * SIGHTS ADD UP. A role is shown a field of a record when ANY sight that
   * shows it that record shows that field: a second sight `{ roles:
   * ["parent"], kinds: ["player"], own: true }` gives each parent their own
   * child's phone back, and a person with two roles sees what either
   * shows. A hidden field is not in anything the seat is served — the
   * record, the log, a search, a form, a label — and the seat cannot set
   * it: it reads as a field the record does not have. The id and the kind
   * are never hidden.
   */
  readonly hide?: readonly string[];
  /**
   * THE APP'S OWNER IS HELD TO IT TOO (Graview HQ
   * feature:f-sight-binds-the-owner). A host gives its owners — a seat
   * holding the `owner` role (`OWNER_ROLE`) — a sight of every record
   * (Graview Cloud does), and sights add up, so a sight that keeps a kind
   * to each seat's own keeps nothing from the owner. `owner: "bound"` binds
   * the owner on every kind the sight names: for those kinds a seat
   * holding the `owner` role, or an agent acting for one, is shown a
   * record only by a sight that says `owner: "bound"`, and never because
   * it made the record — the owner who drew the matches sees the one they
   * give, not the ones they made. Every other seat reads it as any sight.
   * The host's own seat (the system) is never bound.
   */
  readonly owner?: "bound";
  readonly describe?: string;
  /**
   * WHAT THE SIGHT IS CALLED (Graview HQ feature:f-sights-say-a-control-plane):
   * kebab-case, unique in its policy, so a check, a change and a person
   * can name one sight among several on the same kinds.
   */
  readonly name?: string;
  /** What the sight is for, in a sentence a person reads where the policy is said in words. */
  readonly description?: string;
  /** Notes for the app's maintainers: kept with the declaration, never told to a model nor drawn on a page. */
  readonly notes?: string;
}

/**
 * ONE TEST OF A RECORD'S FIELD, in a sight's `where` or `unless` (Graview
 * HQ feature:f-sights-say-a-control-plane):
 *
 *   - `is`: the field holds one of these values;
 *   - `empty`: the field is absent, null or "" (`true`), or holds anything
 *     else (`false`);
 *   - `after` / `before`: the field's time is later or earlier than the
 *     sight clock moved by an offset — `"now"`, `"now+2h"`, `"now-30d"` on a
 *     date and time (minutes `m`, hours `h`, days `d`), or `"today"`,
 *     `"today+3d"` on a date, read in the app's time zone as `today()`
 *     reads it. An empty field meets neither unless `ifEmpty: true`; a value
 *     that is no time meets neither, ever.
 *
 * The clock is the store's sight clock (`Store.sightClock`), never the
 * wall clock read in the middle of a judgment, so every surface judges a
 * moment alike.
 */
export type SightTest =
  | { readonly field: string; readonly is: readonly unknown[] }
  | { readonly field: string; readonly empty: boolean }
  | { readonly field: string; readonly after: string; readonly ifEmpty?: boolean }
  | { readonly field: string; readonly before: string; readonly ifEmpty?: boolean };

/** A sight's `follows` said with why the record it names counts: the relation, and the sights (by `name`) that must show that record. */
export interface SightFollows {
  readonly relation: string;
  readonly seenBy: readonly string[];
}

/** A sight's `reachedFrom`: the kind whose records name this one, the relation they name it by, and the sights (by `name`) that must show one of them; any sight when unsaid. */
export interface SightReachedFrom {
  readonly kind: string;
  readonly relation: string;
  readonly seenBy?: readonly string[];
  /** Only the seat's own credential counts as what reaches the record (`Principal.credential`, Graview HQ feature:f-principal-names-its-grant). */
  readonly credential?: true;
}

/** A sight's `whileCredential`: the kind the seat's credential must be, and the sights (by `name`) that must show it; any sight when unsaid. */
export interface SightWhileCredential {
  readonly kind: string;
  readonly seenBy?: readonly string[];
}

export interface Policy {
  readonly grants: readonly Grant[];
  /**
   * Who may see the records of which kinds. Absent, everybody sees
   * everything — a storefront that declares none shows every customer's
   * name, email and finance question to whoever opens it. Present, every
   * kind is kept from everybody but the system until a sight names it.
   */
  readonly sees?: readonly Sight[];
  /**
   * Roles the policy knows about, so `graview check` can report a role that
   * may do nothing. Derived from the grants when absent.
   */
  readonly roles?: readonly string[];
  /**
   * THE KINDS WHOSE RECORDS SAY WHO HOLDS WHICH ROLE IN WHICH RECORD
   * (`Membership`): what a sight's or a grant's `heldIn` reads. A document
   * says it on each such kind (`membership`), and the compile gathers it here.
   */
  readonly memberships?: readonly Membership[];
  /**
   * THE KINDS A HOST MAY NAME AS THE RECORD A REQUEST WAS LET IN BY
   * (`Principal.credential`, Graview HQ feature:f-principal-names-its-grant):
   * a chat's grant, a token. A credential of any other kind is none. A
   * document says it on each such kind (`credential: true`), and the
   * compile gathers it here.
   */
  readonly credentials?: readonly string[];
}

/** Why an action is not available, in terms someone can act on. */
export interface Refusal {
  readonly mutation: string;
  /** The subject kind that was refused, when the call names one. */
  readonly kind?: string;
  readonly message: string;
  /**
   * The roles that WOULD be allowed to do it. Empty means nobody can, which
   * is a different problem and says so.
   */
  readonly wouldNeed: readonly string[];
  /**
   * Refused by the rule that a derived edit, remove, archive, bring-back or
   * merge riding a grant to make the kind reaches only the records this
   * principal made (W-201): the seat may run the act on its own records.
   */
  readonly onlyWhatYouMade?: true;
  /**
   * Refused because no role can take it at all: no grant reaches it, or no
   * declared act creates or changes what it changes. The declaration's own
   * gap, a note for whoever builds the app: a face says it only to a seat
   * that may change the app, never to a reader who could do nothing of it.
   */
  readonly noRoleCan?: true;
  /**
   * Refused because no act is taken in this store at all
   * (`StoreOptions.readOnly`, Graview HQ feature:f-embed-read-only-mount):
   * nothing anybody could gain, so a face draws nothing of it — no struck
   * act, no way in.
   */
  readonly readOnly?: true;
}

/**
 * Thrown when a principal runs a mutation they may not.
 *
 * An error rather than a silent no-op: enforcement lives at the store, and a
 * store that quietly did nothing would be indistinguishable from one that
 * worked. Every caller — a person's click, an agent's tool call, a sync
 * adapter's inbound change — hits the same wall in the same way.
 */
export class PermissionDeniedError extends Error {
  readonly refusal: Refusal;
  constructor(refusal: Refusal) {
    super(refusal.message);
    this.name = "PermissionDeniedError";
    this.refusal = refusal;
  }
}

// Known by what it is from whichever copy of core made it (`across-copies.ts`).
knownAcrossCopies(PermissionDeniedError, "PermissionDeniedError");
