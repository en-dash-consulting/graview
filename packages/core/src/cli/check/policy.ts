import { AI_ROOM_ACTS, isFrameworkActName, ROOM_ACTS } from "../../rooms/shape.js";
import { PERSONA_ACTS } from "../../rooms/persona-acts.js";
import { OFFERED, permits, rolesOf } from "../../permissions/policy.js";
import { THEMSELVES } from "./people.js";
import { derivedVia } from "../../mutations/derive-edits.js";
import { nodeRefKinds } from "../../mutations/node-ref.js";
import { nearestAct } from "../../mutations/act-spelling.js";
import type { AnySchema } from "../../schema/schema.js";
import type { AnyMutationDefinition } from "../../mutations/types.js";
import { BIND_PERSON, BINDING_ACTS, isBindingAct, BIND_OWN_RECORD } from "../../binding-served.js";
import { KEEP_LINK } from "../../mutations/keep-link.js";
import { PUBLISH } from "../../publish.js";
import { PROPOSE_CHANGES } from "../../mutations/propose-changes.js";
import { VOTE_SUGGESTION } from "../../mutations/vote-suggestion.js";
import { TYPE_TEXT } from "../../text/typing-hook.js";
import { bindingActTaken, bindingUngranted } from "../../binding-ungranted.js";
import type { Grant, Sight } from "../../permissions/types.js";
import { OWNER_ROLE, ownerBoundKinds, partialSight, scopedSight } from "../../permissions/sight.js";
import { testsOf } from "../../permissions/conditions/types.js";
import { offsetOf } from "../../permissions/conditions/time.js";
import { isRoomsOwn, unfoldedApp } from "../../rooms/kind.js";
import { isStoreActName, storeActRename, storeActTaken, talkMayCome } from "../../store-act-names.js";
import { MESSAGE_KIND } from "../../rooms/shape.js";

/**
 * `note` is a QUESTION ASKED OUT LOUD, not a problem.
 *
 * Some things a checker can see are legitimate designs that the author
 * should nonetheless have looked at once: a lens written for this app and
 * never proved against another domain, a role name two vocabularies both
 * use, a kind unreachable on an empty graph. Filed as warnings they would
 * be warnings that can only ever be acknowledged, and those are the ones
 * people learn to scroll past — which costs the checker its authority on
 * the warnings that matter. So they have their own voice: counted, printed,
 * and never a failure.
 */
import type { CheckContext } from "./context.js";
import { documentOf } from "../../document/to-document.js";
import { VISITOR_SEAT } from "../../views/seen-by-role.js";
import { checkMemberships } from "./memberships.js";
import { linksOn, makesOrRestores, readBy, writesOn } from "./widens-sight.js";
import { checkCredentials } from "./credentials.js";

/*
 * THE ACTS EVERY STORE ANSWERS beside an app's own and those it derives per
 * kind and relation. Keeping a link and typing into a field are judged by
 * the policy, so a grant naming either grants it; a vote on a suggestion, a
 * proposal and publishing are judged without a grant (by who may see the
 * suggestion, by what each proposed call is, by `publishing.publishers`), so
 * a grant naming any of them grants nothing.
 */
const GRANTED_STORE_ACTS: ReadonlySet<string> = new Set([KEEP_LINK, TYPE_TEXT]);
const UNGRANTED_STORE_ACTS: ReadonlySet<string> = new Set([VOTE_SUGGESTION, PROPOSE_CHANGES, PUBLISH]);
/** The acts the framework's own grant gives (`ROOMS_GRANT`): a room's, a conversation with the AI's, a persona's, and any in its own form (`graview:<name>`). */
const frameworkGiven = (name: string): boolean => (AI_ROOM_ACTS as readonly string[]).includes(name) || (ROOM_ACTS as readonly string[]).includes(name) || (PERSONA_ACTS as readonly string[]).includes(name) || isFrameworkActName(name);

export function checkPolicy<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, kinds, declaredMutations, mutations, add } = ctx;
  /*
   * A policy that locks somebody out of everything, or locks everybody out of
   * something.
   *
   * Both are mistakes in the declaration rather than at runtime, and both are
   * silent: a mutation no role can run looks exactly like a mutation nobody
   * happens to have needed yet, and a role with nothing to do looks exactly
   * like a role whose grants are elsewhere. The person who finds either is
   * otherwise the person standing in front of a button they cannot press.
   */
  // A name the framework keeps for an act of its own is never the app's.
  for (const kept of BINDING_ACTS) {
    if ((app.mutations ?? []).some((mutation) => mutation.name === kept)) {
      add({ severity: "error", code: "binding-act-taken", where: `mutations.${kept}`, message: `The app declares its own "${kept}" act: ${bindingActTaken(kept)}.`, fix: `Rename the app's "${kept}" act.` });
    }
  }
  /*
   * A NAME A STORE OR A ROOM ANSWERS FOR ITSELF (Graview HQ
   * feature:f-refuse-shadowing-store-acts) is never the app's: the store
   * would keep the app's act and the framework's would never be reached. A
   * document's compile says it in its own words instead (`store-act-findings.ts`,
   * warned where the version it follows already held one), and leaves this out.
   * Where the host says the version this one follows (`CheckOptions.previous`),
   * one that version already declared is warned in the same way.
   */
  {
    const own = unfoldedApp(app);
    const talk = talkMayCome(Object.keys(own.rooms ?? {}).length > 0, (own.schema.kinds as readonly string[]).includes(MESSAGE_KIND));
    for (const mutation of own.mutations ?? []) {
      if (!isStoreActName(mutation.name, talk)) continue;
      const where = `mutations.${mutation.name}`;
      const message = `The app declares its own "${mutation.name}" act, ${storeActTaken(mutation.name)}`;
      if (ctx.previousActs?.has(mutation.name)) add({ severity: "warning", code: "store-act-taken", where, message: `${message}; an app that already declared it still loads, with its own act.`, fix: storeActRename(mutation.name) });
      else add({ severity: "error", code: "store-act-taken", where, message: `${message}.`, fix: storeActRename(mutation.name) });
    }
  }
  if (app.policy) {
    sightTestFindings(app.policy.sees ?? [], add);
    // A membership a role held in a record could write itself (Graview HQ feature:f-sights-say-a-control-plane).
    checkMemberships(ctx);
    reachedFromSelfGranted(ctx);
    // What a sight asks of the credential a seat came in on (Graview HQ feature:f-principal-names-its-grant).
    checkCredentials(ctx);
    sightNameFindings(app.policy.sees ?? [], add);
    const roles = rolesOf(app.policy);
    // A visitor is whoever never joined, not a role a member is offered (Graview HQ feature:f-visitor-grant-is-not-a-role).
    if (app.policy.roles?.includes(VISITOR_SEAT)) {
      add({
        severity: "warning",
        code: "role-visitor-declared",
        where: documentOf(app) ? "roles" : "defineApp(…).policy.roles",
        message: `"${VISITOR_SEAT}" is declared as one of the app's roles, so a host that offers its roles to members offers it too; a visitor is whoever never joined, not a role a member holds.`,
        fix: `Take "${VISITOR_SEAT}" out of the roles: a grant, a sight or a place still names it for people who never joined.`,
      });
    }
    for (const mutation of app.mutations ?? []) {
      const subjectKinds =
        mutation.subject && mutation.subject.kinds !== "*"
          ? (mutation.subject.kinds as readonly string[])
          : [undefined];
      const reachable = roles.some((role) =>
        subjectKinds.some(
          // A self grant counts: a role that may edit its own record may do
          // something, so the role is judged as somebody acting on themselves.
          (kind) =>
            permits(app.policy, { kind: "human", id: "themselves", roles: [role] }, mutation.name, kind, undefined, "themselves", undefined, THEMSELVES, undefined, undefined, OFFERED).ok,
        ),
      );
      const openToAll = subjectKinds.some(
        (kind) => permits(app.policy, { kind: "human", roles: [] }, mutation.name, kind, undefined, undefined, undefined, undefined, undefined, undefined, OFFERED).ok,
      );
      if (!reachable && !openToAll) {
        add({
          severity: "error",
          code: "mutation-unreachable-by-any-role",
          where: `policy.grants (mutation "${mutation.name}")`,
          message: `No role may ever run "${mutation.name}", so it is declared and unreachable.`,
          fix: `Grant it to a role, or remove the mutation.${
            roles.some((role) => role !== VISITOR_SEAT) ? ` Roles in this policy: ${roles.filter((role) => role !== VISITOR_SEAT).join(", ")}.` : ""
          }`,
        });
      }
    }

    for (const role of roles) {
      /*
       * Declared AND derived acts count, and a self grant counts: a role
       * that may edit its own record may do something. The role is judged
       * as somebody acting on themselves, which is the most a self grant
       * ever allows.
       */
      const canDo = [...mutations.values()].some((mutation) => {
        const subjectKinds =
          mutation.subject && mutation.subject.kinds !== "*"
            ? (mutation.subject.kinds as readonly string[])
            : [undefined];
        const via = derivedVia(app.schema, declaredMutations, mutation);
        return subjectKinds.some(
          (kind) =>
            permits(app.policy, { kind: "human", id: "themselves", roles: [role] }, mutation.name, kind, via, "themselves", undefined, THEMSELVES, undefined, undefined, OFFERED).ok,
        );
      });
      /*
       * A ROLE THAT ONLY READS IS A READER, NOT A MISTAKE. A viewer that
       * may run nothing is the point of a viewer: it reads every kind where
       * the policy keeps no kind from anybody (no `sees`), and what a sight
       * names it for where it does. Only a role that can neither act nor
       * see a thing is one nobody could use.
       */
      const canRead = !app.policy.sees?.length || app.policy.sees.some((sight) => sight.roles === "*" || sight.roles.includes(role));
      if (!canDo && !canRead) {
        add({
          severity: "warning",
          code: "role-may-do-nothing",
          where: `policy (role "${role}")`,
          message: `"${role}" may run no mutation and see no kind, so anyone holding it can do nothing at all.`,
          fix: `Grant it a mutation (policy.grants) or a kind to read (policy.sees), or drop the role.`,
        });
      }
    }

    for (const grant of app.policy.grants) {
      /*
       * BINDING AN ACCOUNT TO A PERSON IS THE HOST'S (Roadmap
       * f-invite-binds-existing-person): it runs `bind-person` as its own
       * seat when an invitation is accepted, for the app's owner. A role
       * granted it — or let propose it — could bind any account to any
       * person, its own among them, so no grant may name it.
       */
      for (const named of bindingActsIn(grant)) {
        add({
          severity: "error",
          code: "grant-gives-binding",
          where: "policy.grants",
          message: `${bindingUngranted(named)}.`,
          fix: `Drop "${named}" from the grant. The host ${named === BIND_PERSON ? "binds with bindPerson" : named === BIND_OWN_RECORD ? "merges a person's own record with mergePerson" : "moves a person with rebindPerson"} (@graview/core/binding) as its own seat.`,
        });
      }
      /*
       * WHAT A GRANT KEEPS OUT (Graview HQ feature:f-grants-can-deny): an act
       * it would give otherwise, by its own name. One no mutation declares
       * keeps nothing out, so the grant still gives the act it meant to keep.
       */
      for (const name of grant.except ?? []) {
        /* An act the framework gives every seat it lets in, by a grant of its own: one of the app's grants keeping it out keeps nothing out. */
        // An app's own act by such a name (a document that held one before it was reserved) is its grants' to keep out.
        if (frameworkGiven(name) && (!mutations.has(name) || isRoomsOwn(mutations.get(name)))) {
          add({
            severity: "warning",
            code: "grant-except-framework-act",
            where: "policy.grants",
            message: `Keeps out "${name}", which the framework gives every seat it lets in, by a grant of its own, so this keeps nothing out.`,
            fix: `Drop "${name}" from except. Who may talk in a room is said on the room (talk); every seat keeps its own conversations with the AI.`,
          });
          continue;
        }
        if (!mutations.has(name) && !GRANTED_STORE_ACTS.has(name)) {
          const near = nearestAct(name, mutations.keys());
          add({
            severity: "error",
            code: "grant-except-unknown-act",
            where: "policy.grants",
            message: `Keeps out "${name}", which no mutation declares, so the grant keeps nothing out.`,
            fix: near ? `Did you mean "${near}"? Name it as it is spelled.` : `Name an act the app has, or drop it from except.`,
          });
          continue;
        }
        const gives = (list: Grant["mutations"] | undefined) => list === "*" || (list ?? []).includes(name);
        if (!gives(grant.mutations) && !gives(grant.propose)) {
          add({
            severity: "warning",
            code: "grant-except-gives-nothing",
            where: "policy.grants",
            message: `Keeps out "${name}", which the grant does not give anyway.`,
            fix: `Drop "${name}" from except.`,
          });
        }
      }
      if (grant.mutations === "*") continue;
      for (const name of grant.mutations) {
        // The framework's acts for every app's conversations with the AI are the store's (`keep-ai-turn`, …).
        if (mutations.has(name) || isBindingAct(name) || GRANTED_STORE_ACTS.has(name) || (AI_ROOM_ACTS as readonly string[]).includes(name)) continue;
        if (UNGRANTED_STORE_ACTS.has(name)) {
          add({
            severity: "warning",
            code: "grant-names-ungranted-act",
            where: "policy.grants",
            message: `Grants "${name}", which every store answers without a grant: ${name === VOTE_SUGGESTION ? "anybody who may see a suggestion may vote on it" : name === PUBLISH ? "who may publish is the roles publishing.publishers names" : "anybody may propose the calls they may run or may propose"}, so the grant gives nothing.`,
            fix: name === PUBLISH ? `Drop "${name}" from the grant, and name who may publish in publishing.publishers.` : `Drop "${name}" from the grant.`,
          });
          continue;
        }
        /*
         * A grant written in code is matched by the act's own name, as it
         * is written: `connect-threat-partOf` grants nothing, so it is
         * refused naming the act it spells — a document's is rewritten as
         * that act when it compiles (`act-spellings.ts`).
         */
        const near = nearestAct(name, mutations.keys());
        add({
          severity: "error",
          code: "grant-unknown-mutation",
          where: "policy.grants",
          message: `Grants "${name}", which no mutation declares.`,
          fix: near ? `Did you mean "${near}"? Name it as it is spelled.` : `Register a mutation called "${name}", or drop it from the grant.`,
        });
      }
      if (grant.kinds === undefined || grant.kinds === "*") continue;
      for (const kind of grant.kinds) {
        if (kinds.has(kind)) continue;
        add({
          severity: "error",
          code: "grant-unknown-kind",
          where: "policy.grants",
          message: `Restricted to "${kind}", which no defineNode declares.`,
          fix: `Use one of: ${[...kinds].join(", ")}.`,
        });
      }
    }
    /* Who may see what: a sight naming a kind nobody declared keeps nothing, and says it does. */
    for (const sight of app.policy.sees ?? []) {
      for (const kind of sight.kinds) {
        if (kinds.has(kind)) continue;
        add({
          severity: "error",
          code: "sight-unknown-kind",
          where: "policy.sees",
          message: `Says who may see "${kind}", which no defineNode declares — so nobody sees what it meant to show.`,
          fix: `Use one of: ${[...kinds].join(", ")}.`,
        });
      }
    }
    /*
     * A KIND NO SIGHT NAMES, once some sight is declared, is seen by nobody
     * but the system (FR-02). Deliberate for a kind the host keeps to
     * itself; otherwise a kind added without saying who sees it, and every
     * page that lists it is empty for everybody.
     */
    const sights = app.policy.sees ?? [];
    if (sights.length > 0) {
      const named = new Set(sights.flatMap((sight) => sight.kinds));
      for (const kind of kinds) {
        if (named.has(kind)) continue;
        add({
          severity: "warning",
          code: "sight-unnamed-kind",
          where: "policy.sees",
          message: `No sight names "${kind}", so nobody but the system sees one: a policy that says who sees what says it for every kind.`,
          fix: `Add a sight for "${kind}" — { roles: "*", kinds: ["${kind}"] } if everybody may see it.`,
        });
      }
      /*
       * A REQUIRED REFERENCE TO WHAT A ROLE MAY NOT SEE (FR-55). A record
       * whose required field names a record its seat may not see is withheld
       * from that seat whole — clearing the field would serve a record that
       * fails its own declaration — so a role that sees the kind but not
       * what every one of its records must name sees none of them but the
       * ones it wrote itself. Asked of every role a grant or a sight names,
       * and, when a sight is for everybody, of a seat with no role at all.
       */
      const ownerBound = ownerBoundKinds({ sees: sights });
      const seesKind = (role: string | undefined, kind: string) =>
        sights.some((sight) => sight.kinds.includes(kind) && (sight.roles === "*" || (role !== undefined && sight.roles.includes(role))) && (role !== OWNER_ROLE || sight.owner === "bound" || !ownerBound.has(kind)));
      const everyRole: (string | undefined)[] = [
        ...new Set([...rolesOf(app.policy), ...sights.flatMap((sight) => (sight.roles === "*" ? [] : sight.roles))]),
      ].sort();
      if (sights.some((sight) => sight.roles === "*")) everyRole.push(undefined);
      for (const definition of app.schema.definitions) {
        const shape = (definition.fields as { shape?: Record<string, unknown> }).shape ?? {};
        for (const [field, declared] of Object.entries(shape)) {
          const targets = nodeRefKinds(declared);
          const required = !(declared as { safeParse(value: unknown): { success: boolean } }).safeParse(undefined).success;
          if (!targets || !required || targets.includes("*")) continue;
          for (const role of everyRole) {
            if (!seesKind(role, definition.kind)) continue;
            const hidden = targets.filter((target) => !seesKind(role, target));
            if (hidden.length !== targets.length) continue;
            const who = role === undefined ? "Anybody without a role" : `${/^[aeiou]/i.test(role) ? "An" : "A"} ${role}`;
            add({
              severity: "warning",
              code: "sight-hides-required-ref",
              where: "policy.sees",
              message: `${who} will never see ${definition.kind} records somebody else wrote, because each names a ${hidden.join(" or ")} (its required field "${field}") they may not see — a record that names one is withheld whole, since clearing a required field would serve it broken.`,
              fix: `Let ${role === undefined ? "everybody" : `"${role}"`} see ${hidden.map((kind) => `"${kind}"`).join(" and ")} too, make "${field}" optional so it can be cleared instead, or say the link with an edge.`,
            });
          }
        }
      }
      ownerFindings(sights, add);
    }
  }
}

/** Whether a sight keeps a kind to some of its records or fields, rather than showing every record whole. */
const keepsSome = (sight: Sight): boolean => sight.own === true || sight.via !== undefined || scopedSight(sight) || partialSight(sight);

/** What a sight shows, in a few words: "matches", "matches, only those givenBy joins to their own record". */
const shownWords = (sight: Sight, kinds: readonly string[] = sight.kinds): string =>
  `${kinds.map((kind) => `"${kind}"`).join(", ")}${sight.via ? ` only through "${sight.via}"` : sight.own ? " only where it is theirs" : sight.heldIn ? " only where they hold a role" : keepsSome(sight) ? " only in part" : ""}`;

/*
 * WHETHER THE APP'S OWNER IS HELD TO A SIGHT (Graview HQ
 * feature:f-sight-binds-the-owner). A host gives the seat holding the
 * `owner` role a sight of every record (Graview Cloud does), and sights add
 * up, so a sight that names the owner keeps nothing from them unless it
 * says `owner: "bound"`. Said plainly for each sight that binds the owner,
 * or names them: bound, exempt, or shown nothing by it.
 */
function ownerFindings(sights: readonly Sight[], add: CheckContext<AnySchema>["add"]): void {
  const bound = ownerBoundKinds({ sees: sights });
  const namesOwner = (sight: Sight) => sight.roles !== "*" && sight.roles.includes(OWNER_ROLE);
  const toEverybody = (sight: Sight) => sight.roles === "*";
  // The framework's own sights over its talk are said by their rooms, not here.
  for (const sight of sights.filter((one) => !isRoomsOwn(one))) {
    const named = sight.kinds.filter((kind) => bound.has(kind));
    if (sight.owner === "bound") {
      const admits = sight.roles === "*" || sight.roles.includes(OWNER_ROLE);
      add({
        severity: "note",
        code: "sight-binds-the-owner",
        where: "policy.sees",
        message: admits
          ? `The app's owner is bound by the sight of ${shownWords(sight)}: on ${sight.kinds.map((kind) => `"${kind}"`).join(", ")} the owner sees only what a sight that says owner: "bound" admits, never every record and never one for having made it. The host's own seat is not bound.`
          : `The app's owner is bound by the sight of ${shownWords(sight)}, which is not for the "${OWNER_ROLE}" role: unless a role the owner also holds is named, the owner sees no ${sight.kinds.map((kind) => `"${kind}"`).join(", ")} record by it. The host's own seat is not bound.`,
        fix: `Nothing to change if that is meant; leave owner out of the sight to let a host show its owners every record.`,
      });
      continue;
    }
    const unbound = sight.kinds.filter((kind) => !bound.has(kind));
    // A sight for everybody names the owner too: said quietly, since most such sights are meant to leave the owner every record.
    if (toEverybody(sight) && keepsSome(sight) && unbound.length > 0) {
      add({
        severity: "note",
        code: "sight-owner-exempt",
        where: "policy.sees",
        message: `Is for everybody and keeps ${shownWords(sight, unbound)}, but the owner is exempt: a host that gives its owners every record (Graview Cloud does) still shows the owner every one, since sights add up.`,
        fix: `Nothing to change if the owner may see them all; say owner: "bound" to hold the owner to it too.`,
      });
      continue;
    }
    if (!namesOwner(sight)) continue;
    if (named.length > 0) {
      add({
        severity: "warning",
        code: "sight-skips-a-bound-owner",
        where: "policy.sees",
        message: `Names the owner, but shows them no ${named.map((kind) => `"${kind}"`).join(", ")} record: another sight binds the owner on ${named.length === 1 ? "that kind" : "those kinds"}, and then only a sight that says owner: "bound" shows the owner one.`,
        fix: `Say owner: "bound" on this sight too, or leave "${OWNER_ROLE}" out of its roles.`,
      });
    }
    if (keepsSome(sight) && unbound.length > 0) {
      add({
        severity: "warning",
        code: "sight-owner-exempt",
        where: "policy.sees",
        message: `Names the owner and keeps ${shownWords(sight, unbound)}, but the owner is exempt: a host that gives its owners every record (Graview Cloud does) still shows the owner every one, since sights add up.`,
        fix: `Say owner: "bound" to hold the owner to it, or leave "${OWNER_ROLE}" out of its roles.`,
      });
    }
  }
}

/** The binding acts a grant names, to run or to propose: each once. */
function bindingActsIn(grant: Pick<Grant, "mutations" | "propose">): readonly string[] {
  const named: unknown[] = [grant.mutations, grant.propose].flatMap((list) => (Array.isArray(list) ? list : []));
  return BINDING_ACTS.filter((act) => named.includes(act));
}

/** Whether a grant names binding a person, or moving one, to run or to propose. */
export function givesBinding(grant: Pick<Grant, "mutations" | "propose">): boolean {
  return bindingActsIn(grant).length > 0;
}

/**
 * A SIGHT'S TESTS AS A POLICY DECLARED IN CODE SAYS THEM (Graview HQ
 * feature:f-sights-say-a-control-plane): a document's are refused by its
 * shape before it compiles; one in code is not, and a test a sight cannot
 * judge shows nothing (`where`) or keeps everything back (`unless`). Said
 * as an error, with the forms a sight reads.
 */
/**
 * A SIGHT REACHED FROM A RECORD ITS OWN ROLES COULD MAKE (Graview HQ
 * feature:f-sights-say-a-control-plane). `reachedFrom` shows a record
 * while some record naming it is seen, so a role that may make such a
 * record, bring one back, link one by the relation, or change what that
 * record's own sight reads of it (Graview HQ
 * feature:f-sight-sharp-edges-after-0-3-4) may show itself whatever it
 * names. A warning, since a host may mean it (a person files a request and
 * then sees it), naming exactly those acts — never one that links a
 * relation of the same name on another kind.
 */
function reachedFromSelfGranted<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, mutations, declaredMutations, add } = ctx;
  const policy = app.policy!;
  const schema = app.schema as AnySchema;
  (policy.sees ?? []).forEach((sight, at) => {
    const reached = sight.reachedFrom;
    if (reached === undefined || typeof reached.kind !== "string" || typeof reached.relation !== "string") return;
    const roles = sight.roles === "*" ? [...rolesOf(policy)] : [...sight.roles];
    // What the reaching record's own sights read of it: the ones `seenBy` names, or every one of its kind.
    const own = (policy.sees ?? []).filter((one) => one.kinds.includes(reached.kind) && (reached.seenBy === undefined || (one.name !== undefined && reached.seenBy.includes(one.name))));
    const read = readBy(own, schema, reached.kind);
    const relations = new Set([reached.relation, ...read.relations]);
    const found = new Map<string, Set<string>>();
    for (const mutation of mutations.values()) {
      const act = mutation as AnyMutationDefinition<AnySchema>;
      const widens = makesOrRestores(act, reached.kind) || [...relations].some((relation) => linksOn(schema, act, reached.kind, relation)) || writesOn(schema, act, reached.kind, read.fields);
      if (!widens) continue;
      const subjectKinds = mutation.subject && mutation.subject.kinds !== "*" ? (mutation.subject.kinds as readonly string[]) : [undefined];
      const via = derivedVia(app.schema, declaredMutations, mutation);
      for (const role of roles)
        // A grant held in a record lets the role run it where it holds one: offered, as the store offers it.
        if (subjectKinds.some((kind) => permits(policy, { kind: "human", id: "themselves", roles: [role] }, mutation.name, kind, via, "themselves", undefined, THEMSELVES, undefined, undefined, mutation.subject ? OFFERED : undefined).ok)) {
          if (!found.has(role)) found.set(role, new Set());
          found.get(role)!.add(mutation.name);
        }
    }
    if (found.size === 0) return;
    const acts = [...new Set([...found.values()].flatMap((names) => [...names]))].sort();
    add({
      severity: "warning",
      code: "reached-from-self-granted",
      where: `policy.sees.${at}.reachedFrom`,
      message: `The sight shows ${sight.kinds.map((kind) => `"${kind}"`).join(", ")} reached from a "${reached.kind}" naming it by "${reached.relation}", and ${[...found.keys()].map((role) => `"${role}"`).join(", ")} may ${acts.map((act) => `"${act}"`).join(", ")}: whoever does may show themselves any record that names.`,
      fix: `Grant ${acts.length === 1 ? "that act" : "those acts"} only to roles the sight does not show, or say who may make a "${reached.kind}" with a grant held to their own (self, ownEnd).`,
    });
  });
}

/**
 * A SIGHT'S NAME IS ITS OWN, AND A NAME A SIGHT READS IS ONE THE POLICY HAS
 * (Graview HQ feature:f-sights-say-a-control-plane), for a policy declared
 * in code as a document's is refused: two sights of one name would let a
 * `seenBy` count the wider of them, and a name no sight has counts nothing.
 */
function sightNameFindings(sights: readonly Sight[], add: CheckContext<AnySchema>["add"]): void {
  const seen = new Set<string>();
  sights.forEach((sight, at) => {
    if (sight.name === undefined) return;
    if (seen.has(sight.name)) add({ severity: "error", code: "sight-name-taken", where: `policy.sees.${at}.name`, message: `Two sights are called "${sight.name}": a sight that names it counts either, the wider among them.`, fix: "Give each sight a name of its own." });
    seen.add(sight.name);
  });
  sights.forEach((sight, at) => {
    const reads = [...(typeof sight.follows === "object" && sight.follows !== null ? [["follows", sight.follows.seenBy] as const] : []), ...(sight.reachedFrom?.seenBy ? [["reachedFrom", sight.reachedFrom.seenBy] as const] : []), ...(sight.whileCredential?.seenBy ? [["whileCredential", sight.whileCredential.seenBy] as const] : [])];
    for (const [key, names] of reads)
      for (const name of names ?? [])
        if (!seen.has(name)) add({ severity: "error", code: "sight-seen-by-unknown", where: `policy.sees.${at}.${key}.seenBy`, message: `No sight is called "${name}", so the record it reads never counts as seen by it.`, fix: `Name a sight of the policy${seen.size > 0 ? `: ${[...seen].map((one) => `"${one}"`).join(", ")}` : ", naming it first"}.` });
  });
}

function sightTestFindings(sights: readonly Sight[], add: CheckContext<AnySchema>["add"]): void {
  sights.forEach((sight, at) => {
    for (const key of ["where", "unless"] as const) {
      if (Array.isArray(sight[key]) && (sight[key] as readonly unknown[]).length === 0)
        add({
          severity: "error",
          code: "sight-test-unreadable",
          where: `policy.sees.${at}.${key}`,
          message: `The sight's ${key} is a list with no test in it, so it shows nothing.`,
          fix: `Give ${key} at least one test, or leave it out.`,
        });
      for (const test of testsOf(sight[key])) {
        const said = "after" in test ? test.after : "before" in test ? test.before : undefined;
        if (said !== undefined && offsetOf(said) === undefined)
          add({
            severity: "error",
            code: "sight-time-bad-offset",
            where: `policy.sees.${at}.${key}`,
            message: `${JSON.stringify(said)} is not a time a sight can read, so the sight ${key === "where" ? "shows nothing by it" : "keeps back every record it would show"}.`,
            fix: 'Say "now" or "today", moved by a count of minutes, hours or days: "now+2h", "now-30d", "today+7d" (a day moves only by days).',
          });
        else if (said === undefined && !("is" in test && Array.isArray(test.is)) && !("empty" in test && typeof test.empty === "boolean"))
          add({
            severity: "error",
            code: "sight-test-unreadable",
            where: `policy.sees.${at}.${key}`,
            message: `A test of "${String((test as { field?: unknown }).field)}" says neither is, empty, after nor before, so the sight ${key === "where" ? "shows nothing by it" : "keeps back every record it would show"}.`,
            fix: 'Say { field, is: [values] }, { field, empty: true | false }, or { field, after | before: "now" | "today" … }.',
          });
      }
    }
  });
}
