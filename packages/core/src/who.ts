import { authorKindOf, type Author } from "./ops/types.js";
import { chainOf, profileOf, seatPersonOf } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";
import { labelOf } from "./schema/define-node.js";
import type { AnySchema } from "./schema/schema.js";

/**
 * SOMEBODY THE APP MAY NAME, and nothing more (FR-13). A host knows the
 * people of a hosted app, every member and every agent that has acted, and
 * the app has no record of most of them. They are named through a
 * directory, which is not a list of seats: a seat is somewhere a reader may
 * sit, and a hosted reader sits only as who they signed in as.
 */
export interface Person {
  /** The principal id the person acts under. */
  readonly id: string;
  /** What to call them. */
  readonly name: string;
  /** Said when one id could be a person and an agent; absent, any kind. */
  readonly kind?: Principal["kind"];
  /**
   * WHETHER `@` OFFERS THEM IN CHAT (Graview HQ
   * feature:f-at-offers-an-apps-members), in an app that declares no people
   * kind. Unsaid, a person is offered and an agent is not: a person hears of
   * it on their own bell, an agent only where the host delivers it. `true`
   * for an agent the host tells; `false` for somebody named in the history
   * who is told nothing any more.
   */
  readonly mentionable?: boolean;
}

/**
 * AN AUTHOR BY NAME. A principal's id is its user node's id where the app
 * has an installation; where it has seats and no installation, the seat
 * carries the name the person was offered it under. The rail said
 * "user-lena Hometown (Again) no longer features Mara Vey" and the profile
 * "U user-june" — ids, in two places a person reads — while the seats had
 * been handed to the provider as "Lena, the label" and "June Arlo,
 * producer".
 */
export function nameOfAuthor(
  author: Pick<Author, "kind" | "id" | "name" | "onBehalfOf" | "profile">,
  where: {
    readonly graph: { getNode(id: string): ({ id: string; kind: string } & Record<string, unknown>) | undefined; personBoundTo?(seat: string): string | undefined };
    readonly schema: AnySchema;
    readonly seats?: readonly { readonly label: string; readonly principal: Principal }[];
    /** The host's directory of people, for authors nothing else here knows. */
    readonly people?: readonly Person[];
  },
): string {
  /*
   * FOR WHOM. An agent acting for a person is both of them — "Claude, for
   * Nick" — in the rail and in history alike (FR-06).
   */
  if (author.onBehalfOf) {
    // Each down the chain, "Claude, for Nick"; past `MOST_AGENTS`, the first and somebody.
    const chain = chainOf(author as Principal);
    const said = (chain ?? [author as Principal]).map(({ onBehalfOf: _for, ...one }) => nameOfAuthor(one, where));
    return `${said.join(", for ")}${chain ? "" : ", for somebody"}`;
  }
  /* A SEAT BOUND TO A PERSON ENTERED FOR IT (Roadmap f-invite-binds-existing-person) is that person: "Bud", not his account. */
  const joined = author.kind === "human" ? seatPersonOf(author) : undefined;
  const bound = joined === undefined ? undefined : where.graph.personBoundTo?.(joined);
  const boundTo = bound === undefined ? undefined : where.graph.getNode(bound);
  const profile = author.profile && profileOf(author);
  if (boundTo) {
    const label = labelOf(where.schema.tryDefinition(boundTo.kind), boundTo);
    // A profile's own person, to whoever is told the account (the seat itself, the host): "Mia (Nick)", as below.
    if (!profile || label !== profile.name) return label;
  }
  /* WHO AT THE SCREEN: "Mia (Nick)"; on an account nothing here names, or one named as the profile is, just "Mia". */
  if (profile) {
    const { profile: _said, ...account } = author;
    const named = nameOfAuthor(account, where);
    return named === "somebody" || named === profile.name ? profile.name : `${profile.name} (${named})`;
  }
  // A kind a newer build wrote reads as the app itself (`authorKindOf`).
  const kind = authorKindOf(author);
  if (author.id === undefined) return author.name ?? (kind === "agent" ? "an agent" : kind === "visitor" ? "a visitor" : kind);
  const node = where.graph.getNode(author.id);
  if (node) return labelOf(where.schema.tryDefinition(node.kind), node);
  const seat = where.seats?.find((one) => one.principal.id === author.id);
  if (seat) return seat.label;
  const person = where.people?.find((one) => one.id === author.id && (one.kind === undefined || one.kind === author.kind));
  if (person) return person.name;
  // The author's own name, where nothing here knows them: another person in a hosted app, an agent from a chat (FR-17).
  if (author.name) return author.name;
  /*
   * NEVER THE ID. An author nothing names — the store's own migration
   * ("ship:migration"), a seat the app did not list, a sync — is said by
   * what it is; its id is an identifier, and the activity rail printed
   * "ship:migration" above the upgrade it made (the seventh walk).
   */
  if (/(^|:)migration$/.test(author.id)) return "the upgrade";
  // A visitor a host minted for one answer to a form (Roadmap f-public-forms), where it gave no name: never the token.
  if (author.id.startsWith("form:")) return "a visitor via a form";
  // A plain name ("kai") is how a host without seats names somebody; a namespaced id is not a name.
  if (/[:_/]/.test(author.id)) return { human: "somebody", visitor: "a visitor", agent: "an agent", rule: "a rule", system: "the system" }[kind];
  return author.id;
}
