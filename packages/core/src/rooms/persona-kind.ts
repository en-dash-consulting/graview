import * as z from "zod";
import { defineNode } from "../schema/define-node.js";
import { PERSONA_OWNER } from "./persona-acts.js";
// Lends a persona's acts before the app is folded: an app that turns personas on carries them.
import "./persona.js";

/**
 * THE DEFAULT PERSONA KIND, for an app to turn on:
 * `createSchema([...yours, ...installation.kinds, personaKind()])`. `people`
 * names the kind its owner is a record of (the installation's `user`
 * unless said); `kind` and `plural` rename it. Its claim's fields are never
 * shown as they are kept: who acts as it is said by name.
 */
export function personaKind<const K extends string = "persona", const P extends string = "user">(options: { readonly kind?: K; readonly people?: P; readonly plural?: string } = {}) {
  const kind = (options.kind ?? "persona") as K;
  const people = (options.people ?? "user") as P;
  return defineNode(kind, {
    description: "An agent's persona: a name people can mention, whose it is, what it is for, and who acts as it now.",
    fields: z.object({
      name: z.string().min(1).max(80),
      rules: z.string().max(4000).optional(),
      heldBy: z.string().optional(),
      heldByName: z.string().optional(),
      heldFor: z.string().optional(),
      heldUntil: z.string().optional(),
    }),
    edges: {
      [PERSONA_OWNER]: { to: [people], cardinality: "one", description: "whose persona it is", inverse: "the personas they own" },
    } as { readonly owner: { readonly to: readonly [P]; readonly cardinality: "one"; readonly description: string; readonly inverse: string } },
    plural: options.plural ?? "Personas",
    persona: true,
    label: (node) => node.name,
    display: { hide: ["heldBy", "heldFor"], labels: { rules: "What it is for", heldByName: "Acting as it now", heldUntil: "Until" } },
  });
}

