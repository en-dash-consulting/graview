import { seenBy } from "../seen.js";
import type { Primitive } from "../graph/primitives.js";
import { LabelIndex } from "../labels.js";
import { editMutationName, editVia } from "../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../mutations/types.js";
import { actingAs, isSystem, permits } from "../permissions/policy.js";
import type { HeldIn, Principal } from "../permissions/types.js";
import { holdsIn } from "../permissions/conditions/held-in.js";
import { recordsOf } from "../permissions/sight.js";
import type { AnySchema } from "../schema/schema.js";
import { isHostRelation, linkedRefsOf, linkedRelations } from "../schema/linked.js";
import type { LinkWrite, Store } from "../store.js";
import { HOST_LINK_UNCHECKED, LINK_STATE, LINK_UNCHECKED, linkWriteKey } from "./common.js";

/*
 * LINKS TO ANOTHER APP'S RECORDS, AND THE HOST'S: whether a change may
 * write one, judged before it is kept (`linkRefusal`, `refusesLinked`).
 * Each is a `Store` method, moved here whole, its `this` the store.
 */

export const LINKS_METHODS = {
  /**
   * The first record linked to the subject that this principal may not
   * change, as a refusal of the act naming it (Roadmap f-acts-update-linked);
   * undefined when every record the act would carry a value to is theirs to
   * edit. Each is judged as its kind's own edit is — the grants, the acts the
   * edit rides, what the principal made — over the graph as they see it.
   */
  refusesLinked<S extends AnySchema>(this: Store<S>, mutation: AnyMutationDefinition<S>, subjectId: string, principal: Principal): ReturnType<typeof permits> | undefined {
    const served = isSystem(principal) ? this.graph : seenBy(this, principal).graph;
    const subject = served.getNode(subjectId);
    if (!subject) return undefined;
    const all = [...this.mutations.values()];
    for (const relation of Object.keys(mutation.writesLinked ?? {})) {
      const declaredHere = (this.schema.tryDefinition(subject.kind) as { edges?: Record<string, unknown> } | undefined)?.edges?.[relation] !== undefined;
      const far = declaredHere ? served.out(subject.id, relation) : served.in(subject.id, relation);
      for (const node of far) {
        const edit = editMutationName(node.kind);
        const own = this.mutations.get(edit);
        // With no edit of its own, judged by the acts that write it — and a grant held in a record on the record itself, as the store reads it.
        const held = (heldIn: HeldIn): boolean => holdsIn(this.policy, principal, heldIn, node, this.graph as never, this.modules.disabledKinds);
        const verdict = own ? this.permitsHere({ name: edit, args: { [own.subject?.arg ?? "id"]: node.id } }, principal) : permits(this.policy, principal, edit, node.kind, editVia(this.schema, all, node.kind), node.id, this.words, undefined, () => recordsOf(this.log).creatorOf(node.id), undefined, held);
        if (verdict.ok) continue;
        const title = this.words.act?.(mutation.name) ?? mutation.name;
        const label = (this.labels ??= new LabelIndex(this.graph)).labelOf(node.id) ?? node.id;
        const noun = this.words.noun?.(node.kind) ?? node.kind;
        return {
          ok: false,
          refusal: {
            mutation: mutation.name,
            kind: subject.kind,
            wouldNeed: verdict.refusal.wouldNeed,
            message: `Not permitted: “${title}” would change “${label}”, ${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun} that is not yours to change. ${verdict.refusal.message}`,
            ...(verdict.refusal.noRoleCan ? { noRoleCan: true as const } : {}),
          },
        } as ReturnType<typeof permits>;
      }
    }
    return undefined;
  },

  /**
   * THE LINKS AN ACT MAKES WITH THE RECORD IT MAKES (Graview HQ
   * feature:f-add-acts-take-links), each judged as the connect act the
   * declaration names for it (`linksMade`): the derived
   * `connect-<kind>-<relation>`, or the one declared act that does that and
   * nothing more. The first refused refuses the act with that act's
   * refusal; one the store does not answer is refused too. Undefined when
   * every link given is the principal's to make. No subject is named: the
   * record is the one the act makes, which is this principal's.
   */
  refusesLinksMade<S extends AnySchema>(this: Store<S>, mutation: AnyMutationDefinition<S>, args: Readonly<Record<string, unknown>>, principal: Principal): ReturnType<typeof permits> | undefined {
    for (const [relation, name, to] of linksGiven(mutation, args)) {
      const title = this.words.act?.(mutation.name) ?? mutation.name;
      const connect = this.mutations.get(name);
      if (!connect || this.mutationDisabled(connect)) return { ok: false, refusal: { mutation: mutation.name, kind: mutation.linksMade!.kind, wouldNeed: [], message: `Not permitted: “${title}” cannot link its ${relation}: no act links it here.` } } as ReturnType<typeof permits>;
      const verdict = this.judged({ name, args: { to } }, principal);
      if (verdict.ok) continue;
      const linking = this.words.act?.(name) ?? connect.title ?? name;
      return { ok: false, refusal: { ...verdict.refusal, mutation: mutation.name, message: `Not permitted: “${title}” would also “${linking}”. ${verdict.refusal.message.replace(/^Not permitted: /, "")}` } } as ReturnType<typeof permits>;
    }
    return undefined;
  },

  /** The host's refusal of the first record of another app these writes link, or undefined. */
  linkRefusal<S extends AnySchema>(this: Store<S>, primitives: readonly Primitive[], writer: Principal): string | undefined {
    for (const one of primitives) {
      const written = one.op === "add-node" ? one.node : one.op === "patch-node" ? one.after : undefined;
      const id = one.op === "add-node" ? one.node.id : one.op === "patch-node" ? one.id : undefined;
      const kind = one.op === "add-node" ? one.node.kind : one.op === "patch-node" ? this.graph.getNode(one.id)?.kind : undefined;
      if (!written || kind === undefined || id === undefined) continue;
      for (const [field, relation] of linkedRelations(this.schema.tryDefinition(kind as string) as never)) {
        if (!Object.hasOwn(written, field)) continue;
        const host = isHostRelation(relation);
        // Only another app's links its host judges; only a link to the host's records the host does.
        if (!host && !this.refusesLinkTo) continue;
        /*
         * A LINK TO THE HOST'S RECORDS is judged where it is made: a record it
         * already held stays without asking, so taking one off (or keeping
         * another beside it) never asks of a record the writer may no longer
         * be served, and says nothing of it.
         */
        const had = host && one.op === "patch-node" ? new Set(linkedRefsOf(one.before[field], relation).map((ref) => `${ref.kind}:${ref.id}`)) : undefined;
        for (const ref of linkedRefsOf((written as Record<string, unknown>)[field], relation)) {
          if (had?.has(`${ref.kind}:${ref.id}`)) continue;
          const link: LinkWrite = { ref, writer, by: actingAs(writer).id, record: { kind: kind as string, id }, relation: field };
          const state = this[LINK_STATE];
          if (host) {
            if (state?.gathered) {
              state.gathered.push(link);
              continue;
            }
            const key = linkWriteKey(link);
            if (state?.answered?.has(key)) {
              const refused = state.answered.get(key);
              if (refused) return refused;
              continue;
            }
            // Not asked of the host: a page lets it through for its server to judge, a preview to show; anywhere else it is refused.
            if (this.hostLinksJudgedByServer || this.rehearsing) continue;
            return HOST_LINK_UNCHECKED;
          }
          // Gathered for `askLinks`: nothing is asked yet.
          if (state?.gathered) {
            state.gathered.push(link);
            continue;
          }
          const key = linkWriteKey(link);
          const refused = state?.answered?.has(key) ? state.answered.get(key) : this.refusesLinkTo!(link);
          if (refused instanceof Promise) {
            refused.catch(() => undefined);
            // A preview cannot wait for the host's answer, and lets it through; the change itself is checked when applied.
            if (this.rehearsing) continue;
            return LINK_UNCHECKED;
          }
          if (refused) return refused;
        }
      }
    }
    return undefined;
  },
} satisfies Pick<Store<AnySchema>, "refusesLinked" | "refusesLinksMade" | "linkRefusal">;

/** Each link a call to an act that makes a record asks for (`linksMade`): its relation, the connect act it is judged as, and the record at the far end. */
export function linksGiven(mutation: { readonly linksMade?: { readonly acts: Readonly<Record<string, string>> } }, args: Readonly<Record<string, unknown>>): (readonly [relation: string, act: string, to: unknown])[] {
  return Object.entries(mutation.linksMade?.acts ?? {}).flatMap(([relation, act]) => (args[relation] === undefined || args[relation] === "" ? [] : [[relation, act, args[relation]] as const]));
}
