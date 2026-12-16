import * as mini from "../schema/zod.js";
// The type defineMutation reads an input by; the runtime is zod/mini.
import type { ZodType as ClassicType } from "zod";
import { defineMutation } from "../mutations/define-mutation.js";
import { refTo } from "../mutations/node-ref.js";
import type { ActingSeat, AnyMutationDefinition, MutationContext } from "../mutations/types.js";
import { ActRefusal } from "../refused.js";
import { labelOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import { FRAMEWORK_ACT_PREFIX } from "./shape.js";
import { seatIdOf } from "./seat.js";

/*
 * AN AGENT'S PERSONA, AND ACTING AS ONE (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as).
 *
 * A persona is a record of a kind marked `persona: true`: a name, an owner
 * (its `owner` relation to a record of the people), what it is for
 * (`rules`), and who acts as it now. A seat its owner's — the owner, or an
 * agent acting for them — claims it with `graview:act-as`, as a lease: one
 * holder at a time, until a moment it names, renewed by claiming again and
 * let go with `graview:stop-acting-as`. While it holds it, its posts may be
 * said as the persona (`post-message`'s `as`), and they still say whose
 * agent said them. A mention of the persona reaches whoever acts as it,
 * else its owner. Claiming a persona grants nothing: the seat acts with
 * its own roles, as before.
 */

/** The fields a persona's claim is kept in: who holds it, by id and by name, for whom, and until when. */
export const PERSONA_HELD_FIELDS = ["heldBy", "heldByName", "heldFor", "heldUntil"] as const;
/** The relation from a persona to the person who owns it. */
export const PERSONA_OWNER = "owner";
/** What a persona is for, in words its holder reads. */
export const PERSONA_RULES = "rules";

/** The acts every app with a persona kind is given: claim one, and let it go. */
export const ACT_AS = `${FRAMEWORK_ACT_PREFIX}act-as`;
export const STOP_ACTING_AS = `${FRAMEWORK_ACT_PREFIX}stop-acting-as`;
export const PERSONA_ACTS = [ACT_AS, STOP_ACTING_AS] as const;

/** How long a claim lasts when its seat names no time, and the longest it may name: a claim is renewed, never held forever. */
export const CLAIM_MINUTES = 60;
export const LONGEST_CLAIM_MINUTES = 24 * 60;

/** A persona's record, as the framework reads it. */
export interface PersonaRecord {
  readonly id: string;
  readonly kind: string;
  readonly heldBy?: string;
  readonly heldByName?: string;
  readonly heldFor?: string;
  readonly heldUntil?: string;
  readonly [field: string]: unknown;
}

/** Who acts as a persona now: the seat, its name and whom it acts for — none once its claim has run out. */
export interface PersonaHolder {
  readonly seat: string;
  readonly name?: string;
  readonly for?: string;
  readonly until: string;
}

/** Whether a kind's definition is a persona's. */
export const isPersonaKind = (definition: unknown): boolean => (definition as { readonly persona?: boolean } | undefined)?.persona === true;

/** The kinds of a schema that are personas. */
export const personaKindsOf = (schema: AnySchema): readonly string[] => schema.definitions.filter(isPersonaKind).map((definition) => definition.kind);

/** Who acts as a persona at `now`, an ISO instant: none where nobody claimed it, or the claim has run out. */
export function holderOf(record: PersonaRecord | undefined, now: string): PersonaHolder | undefined {
  if (!record || typeof record.heldBy !== "string" || record.heldBy === "" || typeof record.heldUntil !== "string") return undefined;
  if (!(Date.parse(record.heldUntil) > Date.parse(now))) return undefined;
  return { seat: record.heldBy, ...(record.heldByName ? { name: record.heldByName } : {}), ...(record.heldFor ? { for: record.heldFor } : {}), until: record.heldUntil };
}

interface GraphLike {
  getNode(id: string): unknown;
  out?(id: string, kind?: string): readonly unknown[];
}

/** The people who own a persona: the records its `owner` relation reaches. */
export function ownersOf(graph: GraphLike, id: string): readonly { readonly id: string; readonly kind: string }[] {
  return (graph.out?.(id, PERSONA_OWNER) ?? []) as { readonly id: string; readonly kind: string }[];
}

/** The person a seat is, as a persona's owner is read: an agent's person, else the seat's own record. */
const personOf = (by: ActingSeat | undefined, me: string | undefined): string | undefined => me ?? (by?.kind === "agent" ? by.person?.id : by?.id);

/** The persona an act names, as the seat sees it. */
function personaNamed(ctx: MutationContext<AnySchema>, id: string, kinds: readonly string[]): PersonaRecord {
  const node = ctx.graph.getNode(id) as unknown as PersonaRecord | undefined;
  if (!node || !kinds.includes(node.kind)) throw new ActRefusal(`There is no persona "${id}" here.`, "missing");
  return node;
}

const nameOf = (ctx: MutationContext<AnySchema>, record: PersonaRecord): string => labelOf(ctx.schema.tryDefinition(record.kind) as never, record as never);

/** The time a claim runs out, for the minutes asked: one hour unsaid, a day at most. */
function untilOf(now: string, minutes: number | undefined): string {
  const asked = minutes === undefined ? CLAIM_MINUTES : Math.round(minutes);
  if (!(asked >= 1 && asked <= LONGEST_CLAIM_MINUTES)) throw new ActRefusal(`A persona is held for between a minute and ${LONGEST_CLAIM_MINUTES / 60} hours; claim it again to keep it.`, "invalid");
  return new Date(Date.parse(now) + asked * 60_000).toISOString();
}

/** When a claim runs out, as a person reads it: "10:42 UTC". */
const clockOf = (at: string): string => `${at.slice(11, 16)} UTC`;

/**
 * THE TWO ACTS ON A PERSONA: claim it (`graview:act-as`), and let it go
 * (`graview:stop-acting-as`). Only its owner, an agent acting for its
 * owner, or the host's own seat claims one; while another seat holds it,
 * nobody else does until the claim runs out. Its holder, its owner or the
 * host lets it go.
 */
export function personaActs(schema: AnySchema): AnyMutationDefinition<AnySchema>[] {
  const kinds = personaKindsOf(schema);
  if (kinds.length === 0) return [];
  const actAs = defineMutation(ACT_AS, {
    title: "Act as this persona",
    description: "As an agent, hold your person's persona for a while: your posts may then be said as it, and a mention of it reaches you. One seat holds it at a time; claim it again to keep it. It grants nothing.",
    subject: { kinds, arg: "id" },
    writes: [...PERSONA_HELD_FIELDS],
    idempotent: true,
    input: mini.object({ id: refTo(kinds), minutes: mini.optional(mini.number()) }) as unknown as ClassicType<{ id: string; minutes?: number }>,
    describe: () => "Act as a persona",
    apply(ctx, args) {
      const persona = personaNamed(ctx as never, args.id, kinds);
      const now = ctx.now ?? new Date().toISOString();
      const me = personOf(ctx.by, ctx.me);
      const seat = seatIdOf(ctx.by, ctx.me);
      const owners = ownersOf(ctx.graph as never, persona.id).map((one) => one.id);
      // A persona is an agent's: a person names theirs and is reached by it, and their agent acts as it.
      if (ctx.by?.system !== true && (ctx.by?.kind !== "agent" || me === undefined || !owners.includes(me))) throw new ActRefusal(`Only an agent acting for ${nameOf(ctx as never, persona)}'s owner may act as it.`, "forbidden");
      const held = holderOf(persona, now);
      if (held && held.seat !== seat) throw new ActRefusal(`${held.name ?? "Another seat"} is acting as ${nameOf(ctx as never, persona)} until ${clockOf(held.until)}.`, "refused");
      ctx.patchNode(persona.id, { heldBy: seat, heldByName: ctx.by?.name ?? seat, heldFor: me, heldUntil: untilOf(now, args.minutes) } as never);
    },
  });
  const stop = defineMutation(STOP_ACTING_AS, {
    title: "Stop acting as this persona",
    description: "Let a persona go, so another seat may act as it. Its holder, its owner or the host lets it go.",
    subject: { kinds, arg: "id" },
    writes: [...PERSONA_HELD_FIELDS],
    idempotent: true,
    input: mini.object({ id: refTo(kinds) }) as unknown as ClassicType<{ id: string }>,
    describe: () => "Stop acting as a persona",
    apply(ctx, args) {
      const persona = personaNamed(ctx as never, args.id, kinds);
      if (persona.heldBy === undefined) return;
      const me = personOf(ctx.by, ctx.me);
      const mine = persona.heldBy === seatIdOf(ctx.by, ctx.me) || (me !== undefined && ownersOf(ctx.graph as never, persona.id).some((one) => one.id === me));
      if (ctx.by?.system !== true && !mine) throw new ActRefusal(`Only whoever acts as ${nameOf(ctx as never, persona)}, or its owner, may let it go.`, "forbidden");
      ctx.patchNode(persona.id, { heldBy: undefined, heldByName: undefined, heldFor: undefined, heldUntil: undefined } as never);
    },
  });
  return [actAs, stop] as unknown as AnyMutationDefinition<AnySchema>[];
}

/**
 * THE PERSONA A POST IS SAID AS (`post-message`'s `as`): one the acting seat
 * holds now, else a refusal that says why. Its name, as the message keeps it.
 */
export function personaSaidAs(ctx: MutationContext<AnySchema>, id: string): { readonly id: string; readonly name: string } {
  const kinds = personaKindsOf(ctx.schema);
  const persona = personaNamed(ctx, id, kinds);
  const held = holderOf(persona, ctx.now ?? new Date().toISOString());
  // The seat that claimed it, for the same person: two people's agents sharing one id are two seats.
  if (!held || held.seat !== seatIdOf(ctx.by, ctx.me) || (held.for !== undefined && held.for !== personOf(ctx.by, ctx.me))) throw new ActRefusal(`Act as ${nameOf(ctx, persona)} first (${ACT_AS}): only the seat acting as a persona posts as it.`, "forbidden");
  return { id: persona.id, name: nameOf(ctx, persona) };
}
