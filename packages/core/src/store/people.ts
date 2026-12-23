import { everBound, hidesFrom, seesId } from "../seen.js";
import { normalize } from "../graph/primitives.js";
import { mintPersonId } from "../mutations/define-mutation.js";
import type { Author, Operation } from "../ops/types.js";
import { PERSON_SEAT, isArchived, personSeatOf } from "../graph/archived.js";
import { actingAs, asBoundTo, bindable, isSharedSeat, isSystem, meOf, profileOf, seatPersonOf } from "../permissions/policy.js";
import { fieldsJudged, holdsOwner, recordsOf, sees, sightOptions } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import type { ApplyOptions, Store } from "../store.js";
import { PREVIEW_BATCH, given, keptAuthor } from "./common.js";

/*
 * THE PERSON A SEAT IS: the record a seat is bound to, made for it when an
 * act needs one (`personFor`, `personToMake`), and whether it has one.
 * Each is a `Store` method, moved here whole, its `this` the store.
 */

export const PEOPLE_METHODS = {
  /**
   * THE RECORD A PROFILE'S PERSON WOULD BE, where one can be made: of the
   * people kind, its name in the kind's name field, and the seat as its mark
   * (`PERSON_SEAT`), which is what ties it to the profile and is served to
   * that seat and the host alone. Its id is its own (`mintPersonId`, from
   * the batch it is made in). As Graview Cloud makes a
   * member's: the id and the name, and where the kind asks for more, none,
   * since nobody is there to answer. And none where the seat was ever bound
   * to a record: one removed stays removed, one unbound stays unbound.
   */
  personFor<S extends AnySchema>(this: Store<S>, author: Author | Principal, batch: string = PREVIEW_BATCH): { readonly id: string; readonly name: string; readonly node: unknown; readonly entered?: true } | undefined {
    author = this.seated(author);
    const profile = profileOf(author);
    const seat = bindable(author) ? seatPersonOf(author) : undefined;
    if (!profile || seat === undefined || meOf(author) !== undefined) return undefined;
    const people = this.schema.definitions.find((definition) => definition.people);
    if (!people || this.graph.personBoundTo(seat) !== undefined || everBound(this as never).has(seat)) return undefined;
    // A record an earlier version made, not yet migrated (`@graview/ship`'s `migrateProfilePeople`): never a second one beside it.
    const records = recordsOf(this.log);
    if (this.graph.has(seat) || records.kindOf(seat) !== undefined) return undefined;
    const fields = people.fields as unknown as { readonly shape?: Readonly<Record<string, { safeParse(value: unknown): { readonly success: boolean } }>>; safeParse(value: unknown): { readonly success: boolean } };
    const shape = fields.shape ?? {};
    const words = Object.keys(shape).filter((field) => shape[field]!.safeParse("x").success && !shape[field]!.safeParse(1).success);
    const named = words.includes("name") ? "name" : (words.find((field) => !shape[field]!.safeParse(undefined).success) ?? words[0]);
    /*
     * THE OWNER, ENTERED ALREADY (Graview HQ feature:f-sights-sharp-edges): a
     * kind made the people once it held records may hold the owner's, under
     * their name and nobody's. The owner is that record, bound to their seat,
     * rather than a second one beside it. Only the owner, only one record by
     * that name, one they see, and one they made or none did here.
     */
    if (named && holdsOwner(author as Principal)) {
      const said = (value: unknown) => (typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() : undefined);
      const bound = new Set(everBound(this as never).values());
      const account = actingAs(author as Principal).id;
      const seen = seesId(this, author as Principal);
      const madeBy = (id: string) => records.creatorOf(id);
      const theirs = this.graph.nodesOfKind(people.kind as never).filter((node) => said((node as Record<string, unknown>)[named]) === said(profile.name) && !isArchived(node) && personSeatOf(node) === undefined && !bound.has(node.id) && (madeBy(node.id) === undefined || madeBy(node.id) === account) && seen(node.id));
      if (theirs.length === 1) return { id: theirs[0]!.id, name: profile.name, node: theirs[0], entered: true };
    }
    const id = mintPersonId(people.kind, batch, profile.id, (one) => this.graph.has(one) || records.kindOf(one) !== undefined);
    const node = { ...people.defaults, id, kind: people.kind, ...(named ? { [named]: profile.name } : {}) };
    return fields.safeParse(node).success ? { id, name: profile.name, node: { ...node, [PERSON_SEAT]: seat } } : undefined;
  },

  /**
   * A SEAT THAT CAN BE NOBODY HERE, where a kind is the people: a profile with
   * no person of that kind and none to be had (a record of another kind at its
   * id, from a restore or a host's own change, is not one), or an account whose
   * own id reads as a person's. With no people kind, nobody is asked to be one.
   *
   * AND A SEAT WHOSE SIGHT KEEPS ITS OWN PERSON FROM IT. An act runs under its
   * author's sight (`sighted`), where a record the author may not see is no
   * record: `$me` resolves to nothing there, so the act is not offered, and is
   * refused in the words it would refuse in, with a profile or without.
   */
  hasNoRecord<S extends AnySchema>(this: Store<S>, author: Author | Principal, bySight = true): boolean {
    author = this.seated(author);
    // The seat every signed-out visitor shares has no record of its own here, whoever it names.
    if (isSharedSeat(author)) return true;
    const people = this.schema.definitions.find((definition) => definition.people);
    if (!people) return false;
    // Kept from its own person by its sight: a seat with no id of its own sees one only through a sight of the whole kind.
    const kept = (person: { readonly id: string; readonly kind: string }) => bySight && !this.seesOwnPerson(author as Principal, person);
    if (actingAs(author as Principal).id === undefined) return kept({ id: "", kind: people.kind });
    const id = meOf(author);
    if (id === undefined && !profileOf(author)) return true;
    const kind = id === undefined ? undefined : (this.graph.getNode(id)?.kind as string | undefined);
    if (id !== undefined && kind !== undefined && this.schema.tryDefinition(kind)?.people) return kept({ id, kind });
    if (!profileOf(author)) return false;
    const person = this.personFor(author);
    return !person || kept({ id: person.id, kind: (person.node as { readonly kind: string }).kind });
  },

  /** Whether a seat's sight shows it its own person, there or about to be made: one with no links yet is judged as one. */
  seesOwnPerson<S extends AnySchema>(this: Store<S>, author: Principal, person: { readonly id: string; readonly kind: string }): boolean {
    if (!hidesFrom(this, author)) return true;
    if (this.modules.disabledKinds.has(person.kind) && !isSystem(author)) return false;
    // A person not made yet is judged as the seat's own: the seat bound to it, as it will be.
    return this.graph.has(person.id) ? seesId(this, author)(person.id) : sees(this.policy, asBoundTo(author, person.id), person, { out: () => [], in: () => [] }, { records: recordsOf(this.log), judged: fieldsJudged(this), ...sightOptions(this) });
  },

  /** The op that makes a profile's person on first use: by the account's own hand, so it is what the account made (`own`), and no other's. */
  personToMake<S extends AnySchema>(this: Store<S>, author: Author | Principal, batch: string, options: ApplyOptions): Operation | undefined {
    const person = this.personFor(author, batch);
    if (!person) return undefined;
    const seat = seatPersonOf(this.seated(author))!;
    return {
      id: this.nextId(),
      seq: this.log.length,
      batch,
      author: keptAuthor(author),
      intent: `${person.name} joins`,
      mutation: null,
      // The owner entered already is bound to their seat; anybody else's person is made.
      primitives: [normalize(person.entered ? { op: "patch-node", id: person.id, before: { [PERSON_SEAT]: undefined }, after: { [PERSON_SEAT]: seat } } : { op: "add-node", node: person.node as never })],
      reads: [],
      writes: [person.id],
      at: this.now(),
      ...given("via", options.via),
    };
  },
} satisfies Pick<Store<AnySchema>, "personFor" | "hasNoRecord" | "seesOwnPerson" | "personToMake">;
