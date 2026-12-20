import "@graview/core/field-sight";
import { bindSchema, createSchema, defineApp, defineNode, Store, z, type AnySchema, type AppFindable, type GraviewApp, type Policy, type Principal } from "@graview/core";

/*
 * A CLUB WHOSE GAMES AND QUESTIONS ARE PUBLIC (Graview HQ
 * feature:f-app-found-by-search-and-ai): a signed-out visitor sees each
 * game — but not the coach's note on it — and every question; a player,
 * their phone number and the coach's notes are the coach's alone. Each
 * secret is a word written nowhere else, so an output that holds one held
 * something a visitor may not see.
 */
export const SECRETS = ["NOTE-ZEBRA-41", "PLAYER-OKAPI-77", "PHONE-555-0199", "UNPUBLISHED-IBIS-3"];

const game = defineNode("game", {
  fields: z.object({ title: z.string(), kickoff: z.string(), pitch: z.string().optional(), notes: z.string().optional() }),
  edges: { squad: { to: ["player"], cardinality: "many" } },
  label: (node) => node.title,
  describe: (node) => `${node.title}, at ${node.pitch ?? "a pitch to be named"}`,
  plural: "Games",
  description: "Saturday games for the under-tens.",
});
const player = defineNode("player", { fields: z.object({ name: z.string(), phone: z.string().optional() }), label: (node) => node.name, plural: "Players" });
const question = defineNode("question", { fields: z.object({ question: z.string(), answer: z.string() }), label: (node) => node.question, plural: "Questions" });
export const schema = createSchema([game, player, question]);
const { defineMutation } = bindSchema(schema);
const noop = defineMutation("touch", { title: "Touch", input: z.object({}), apply() {} });

export const COACH: Principal = { kind: "human", id: "coach", roles: ["coach"] };

export const policy: Policy = {
  roles: ["coach"],
  grants: [{ roles: ["coach"], mutations: "*" }],
  sees: [
    { roles: "*", kinds: ["game"], hide: ["notes"] },
    { roles: "*", kinds: ["question"] },
    { roles: ["coach"], kinds: ["game", "player", "question"] },
  ],
};

export const FINDABLE: AppFindable = {
  description: "Saturday games and what parents ask.",
  kinds: { game: { is: "event", fields: { startDate: "kickoff", location: "pitch" } }, question: { is: "faq", fields: { answer: "answer" } } },
};

export function clubApp(findable: AppFindable | false | undefined = FINDABLE, withPolicy = true): GraviewApp<AnySchema> {
  return defineApp({ name: "Lions", schema, mutations: [noop], ...(withPolicy ? { policy } : {}), ...(findable !== undefined ? { findable } : {}), purpose: { for: "Parents of the under-tens" } }) as unknown as GraviewApp<AnySchema>;
}

export function clubStore(app: GraviewApp<AnySchema> = clubApp(), more: readonly Record<string, unknown>[] = []): Store<AnySchema> {
  return new Store<AnySchema>({
    schema: schema as unknown as AnySchema,
    mutations: (app.mutations ?? []) as never,
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "game:opener", kind: "game", title: "The opener", kickoff: "2027-03-06T10:00:00Z", pitch: "Riverside", notes: SECRETS[0] },
        { id: "game:derby", kind: "game", title: "The derby", kickoff: "2027-03-13T10:00:00Z", pitch: "Hill Park", notes: "Bring oranges" },
        { id: "player:ann", kind: "player", name: SECRETS[1], phone: SECRETS[2] },
        { id: "question:boots", kind: "question", question: "Do we need boots?", answer: "Yes, studded boots." },
        ...more,
      ] as never,
      edges: [{ id: "e1", kind: "squad", from: "game:opener", to: "player:ann" }],
    },
  });
}

export const SITE = "https://club.example/a/lions";
