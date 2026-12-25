import type { AnyMutationDefinition, MutationContext } from "../mutations/types.js";
import { ActRefusal } from "../refused.js";
import type { AnySchema } from "../schema/schema.js";
import { FRAMEWORK_ACT_PREFIX } from "./shape.js";

/*
 * A PERSONA'S TWO ACTS, AS THE FOLD NAMES THEM (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as). Every app with a persona
 * kind is given `graview:act-as` and `graview:stop-acting-as` where
 * `persona.ts` is loaded, which lends them through `PERSONAS`: by
 * `personaKind()` (so before the app is folded), by `@graview/core/rooms`
 * and by the mentions. A page that never acts as a persona carries none of
 * it; a host that does loads it first.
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

/** Marks the framework's own two acts, as the store tells them from an act of the same name. */
export const PERSONA_ACT: unique symbol = Symbol("graview.persona-act") as never;
/** Whether a definition is one of the framework's two acts on a persona. */
export const isPersonaAct = (definition: unknown): boolean => (definition as { readonly [PERSONA_ACT]?: boolean } | undefined)?.[PERSONA_ACT] === true;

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

/** What acting as a persona does, lent by `persona.ts` once it is loaded (`personaKind`, `@graview/core/rooms`, mentions): its two acts, and the persona a post is said as. */
export const PERSONAS: {
  acts?: (schema: AnySchema) => AnyMutationDefinition<AnySchema>[];
  saidAs?: (ctx: MutationContext<AnySchema>, id: string) => { readonly id: string; readonly name: string };
} = {};

/** The persona a post is said as (`post-message`'s `as`): one the seat holds now, else a refusal. */
export function personaSaidAs(ctx: MutationContext<AnySchema>, id: string): { readonly id: string; readonly name: string } {
  if (!PERSONAS.saidAs) throw new ActRefusal("Only a host acts as a persona.", "refused");
  return PERSONAS.saidAs(ctx, id);
}
