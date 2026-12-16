import { normalizeAppAddress } from "./app-address.js";
import { isAnyRecordRelation, linkedRelations } from "./schema/linked.js";
import type { AnySchema } from "./schema/schema.js";

/*
 * A SHARED APP CANNOT POINT AT A PERSONAL ONE (Graview HQ
 * feature:f-any-record-reference).
 *
 * An app kept in a repository travels with it: everyone with the repository
 * has the app. An app kept outside any repository — the Graverse app in
 * `~/.graview/graverse/`, a scratch app in a home folder — is this machine's
 * alone. A link from the first to the second reads for its author and
 * breaks for everyone else, so it is refused.
 *
 * The declaration cannot know where apps live; the host that registered
 * them can (`@graview/hub`'s registry: each app's checkouts, and whether
 * each is in a repository). So this is judged where a host says it
 * (`AppPlaces`): by `graview check`, run where the local hub's registry is,
 * of what the declaration names (a relation to one app's kinds); and by
 * the store, at write time, of what a value names (`refusesLinkTo`, every
 * record a relation to any app is set to). No `node:` builtin here: the
 * host reads the registry and hands in what it found.
 */

/** Where an app lives: in a repository, traveling with it (`shared`), or outside any, this machine's alone (`personal`). */
export type AppPlace = "shared" | "personal";

/** Where apps live, as a host that registered them says. */
export interface AppPlaces {
  /** Where the app judged lives; undefined where the host cannot say. */
  readonly here: AppPlace | undefined;
  /** Where the app at an address lives; undefined for one the host does not hold (an app on Cloud, on another machine). */
  readonly placeOf: (address: string) => AppPlace | undefined;
}

/** One relation of a declaration that points a shared app at a personal one. */
export interface PersonalLink {
  readonly kind: string;
  readonly relation: string;
  readonly address: string;
  readonly message: string;
  readonly fix: string;
}

const keyOf = (address: string): string => normalizeAppAddress(address) ?? address;

/** Whether `address` names an app personal to this machine, as `places` says, while the app judged is shared. */
const personal = (places: AppPlaces, address: string): boolean => places.here === "shared" && places.placeOf(keyOf(address)) === "personal";

/** The sentence a link from a shared app to a personal one is refused in. */
export const personalLinkSentence = (address: string): string =>
  `${address} is an app personal to this machine (it is in no repository), and this app is shared with its repository, so the link would break for everyone else who has it`;

/**
 * THE RELATIONS A DECLARATION POINTS AT A PERSONAL APP (code
 * `linked-personal`): each relation to one app's kinds whose app is
 * personal, where the app judged is shared. A relation to any record in any
 * app names no app, so its values are judged as they are written
 * (`personalLinkRefusal`).
 */
export function personalLinks(schema: AnySchema, places: AppPlaces): readonly PersonalLink[] {
  if (places.here !== "shared") return [];
  const found: PersonalLink[] = [];
  for (const kind of schema.kinds as readonly string[]) {
    for (const [relation, link] of linkedRelations(schema.tryDefinition(kind) as never)) {
      if (isAnyRecordRelation(link) || !personal(places, link.address)) continue;
      found.push({
        kind,
        relation,
        address: link.address,
        message: `${kind}'s ${relation} links records of ${link.address}: ${personalLinkSentence(link.address)}`,
        fix: `keep ${link.address} in a repository the people with this one can reach (or on Cloud), or drop ${relation}`,
      });
    }
  }
  return found;
}

/**
 * THE STORE'S REFUSAL OF A VALUE THAT POINTS A SHARED APP AT A PERSONAL ONE
 * (`StoreOptions.refusesLinkTo`): undefined where the app is not shared,
 * which leaves every link to the host's reading.
 */
export function personalLinkRefusal(places: AppPlaces): ((link: { readonly ref: { readonly address: string } }) => string | undefined) | undefined {
  if (places.here !== "shared") return undefined;
  return ({ ref }) => (personal(places, ref.address) ? personalLinkSentence(ref.address) : undefined);
}
