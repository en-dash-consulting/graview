import * as mini from "../schema/zod.js";
// The type defineMutation reads an input by; the runtime is zod/mini.
import type { ZodType as ClassicType } from "zod";
import { defineMutation } from "../mutations/define-mutation.js";
import { refTo } from "../mutations/node-ref.js";
import type { ActingSeat, AnyMutationDefinition, MutationContext } from "../mutations/types.js";
import { ActRefusal } from "../refused.js";
import { labelOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import { PERSONA_ACT, PERSONAS, personaKindsOf, PERSONA_OWNER, PERSONA_HELD_FIELDS, CLAIM_MINUTES, LONGEST_CLAIM_MINUTES, ACT_AS, STOP_ACTING_AS, type PersonaHolder, type PersonaRecord } from "./persona-acts.js";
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

export { ACT_AS, CLAIM_MINUTES, isPersonaKind, LONGEST_CLAIM_MINUTES, PERSONA_ACTS, PERSONA_HELD_FIELDS, PERSONA_OWNER, PERSONA_RULES, personaKindsOf, STOP_ACTING_AS, type PersonaHolder, type PersonaRecord } from "./persona-acts.js";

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
 * THE TWO ACTS ON A PERSONA, AS THEY RUN: claim it (`graview:act-as`), and
 * let it go (`graview:stop-acting-as`). Only an agent acting for its owner,
 * or the host's own seat, claims one; while another seat holds it, nobody
 * else does until the claim runs out. Its holder, its owner or the host
 * lets it go. The fold names the acts (`persona-acts.ts`); this lends them
 * their bodies, where `@graview/core/rooms` is loaded: a host's, never a
 * page's first load.
 */
function claim(ctx: MutationContext<AnySchema>, args: { readonly id: string; readonly minutes?: number }): void {
  const kinds = personaKindsOf(ctx.schema);
  const persona = personaNamed(ctx, args.id, kinds);
  const now = ctx.now ?? new Date().toISOString();
  const me = personOf(ctx.by, ctx.me);
  const seat = seatIdOf(ctx.by, () => ctx.me);
  const owners = ownersOf(ctx.graph as never, persona.id).map((one) => one.id);
  // A persona is an agent's: a person names theirs and is reached by it, and their agent acts as it.
  if (ctx.by?.system !== true && (ctx.by?.kind !== "agent" || me === undefined || !owners.includes(me))) throw new ActRefusal(`Only an agent acting for ${nameOf(ctx, persona)}'s owner may act as it.`, "forbidden");
  const held = holderOf(persona, now);
  if (held && held.seat !== seat) throw new ActRefusal(`${held.name ?? "Another seat"} is acting as ${nameOf(ctx, persona)} until ${clockOf(held.until)}.`, "refused");
  ctx.patchNode(persona.id, { heldBy: seat, heldByName: ctx.by?.name ?? "An agent", heldFor: me, heldUntil: untilOf(now, args.minutes) } as never);
}

function letGo(ctx: MutationContext<AnySchema>, args: { readonly id: string }): void {
  const kinds = personaKindsOf(ctx.schema);
  const persona = personaNamed(ctx, args.id, kinds);
  if (persona.heldBy === undefined) return;
  const me = personOf(ctx.by, ctx.me);
  const mine = persona.heldBy === seatIdOf(ctx.by, () => ctx.me) || (me !== undefined && ownersOf(ctx.graph as never, persona.id).some((one) => one.id === me));
  if (ctx.by?.system !== true && !mine) throw new ActRefusal(`Only whoever acts as ${nameOf(ctx, persona)}, or its owner, may let it go.`, "forbidden");
  ctx.patchNode(persona.id, { heldBy: undefined, heldByName: undefined, heldFor: undefined, heldUntil: undefined } as never);
}

/**
 * THE PERSONA A POST IS SAID AS (`post-message`'s `as`): one the acting seat
 * holds now, else a refusal that says why. Its name, as the message keeps it.
 */
function saidAs(ctx: MutationContext<AnySchema>, id: string): { readonly id: string; readonly name: string } {
  const kinds = personaKindsOf(ctx.schema);
  const persona = personaNamed(ctx, id, kinds);
  const held = holderOf(persona, ctx.now ?? new Date().toISOString());
  // The seat that claimed it, for the same person: two people's agents sharing one id are two seats.
  const owned = held?.for === undefined || ownersOf(ctx.graph as never, persona.id).some((one) => one.id === held.for);
  if (!held || !owned || held.seat !== seatIdOf(ctx.by, () => ctx.me) || (held.for !== undefined && held.for !== personOf(ctx.by, ctx.me))) throw new ActRefusal(`Act as ${nameOf(ctx, persona)} first (${ACT_AS}): only the seat acting as a persona posts as it.`, "forbidden");
  return { id: persona.id, name: nameOf(ctx, persona) };
}

/** The two acts, for a schema with a persona kind; none for one without. */
function personaActs(schema: AnySchema): AnyMutationDefinition<AnySchema>[] {
  const kinds = personaKindsOf(schema);
  if (kinds.length === 0) return [];
  const id = refTo(kinds);
  return [
    defineMutation(ACT_AS, {
      title: "Act as this persona",
      description: "As an agent, hold your person's persona for a while: your posts may be said as it, and a mention of it reaches you. One seat at a time; claim it again to keep it. It grants nothing.",
      subject: { kinds, arg: "id" },
      writes: [...PERSONA_HELD_FIELDS],
      idempotent: true,
      input: mini.object({ id, minutes: mini.optional(mini.number()) }) as unknown as ClassicType<{ id: string; minutes?: number }>,
      describe: () => "Act as a persona",
      apply: (ctx, args) => claim(ctx as never, args),
    }),
    defineMutation(STOP_ACTING_AS, {
      title: "Stop acting as this persona",
      description: "Let a persona go, so another seat may act as it: its holder, its owner or the host.",
      subject: { kinds, arg: "id" },
      writes: [...PERSONA_HELD_FIELDS],
      idempotent: true,
      input: mini.object({ id }) as unknown as ClassicType<{ id: string }>,
      describe: () => "Stop acting as a persona",
      apply: (ctx, args) => letGo(ctx as never, args),
    }),
  ].map((act) => Object.assign(act, { [PERSONA_ACT]: true })) as unknown as AnyMutationDefinition<AnySchema>[];
}

PERSONAS.acts = personaActs;
PERSONAS.saidAs = saidAs;

/**
 * LOAD ACTING AS A PERSONA, for a host that applies acts: called at the top
 * of the host's own module, before it loads or compiles an app, so an app
 * with a persona kind is given `graview:act-as` with no import of its own.
 * `graview serve`, `preview`, `mcp`, the dev server and the hub's in-app
 * answer call it. Says whether the acts are there (always, once called).
 */
export const loadPersonas = (): boolean => PERSONAS.acts !== undefined;

/** A persona's two acts, for a schema with a persona kind; none for one without, or where `persona.ts` is not loaded. */
export const personaActsOf = (schema: AnySchema): AnyMutationDefinition<AnySchema>[] => personaActs(schema);
