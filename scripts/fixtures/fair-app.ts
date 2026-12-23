/**
 * A VILLAGE FAIR: its stalls, each with a site, an email, a phone and a
 * price list, and the people who said they are coming, who answer a form
 * without joining. The fixture of what a view asks its host to do (HQ
 * feature:f-frame-view-window-open-form-file), for `guest-sandbox` and the
 * guest's unit tests.
 *
 * A visitor sees the stalls that are open and nobody's answer; a member of
 * the committee sees every stall and every answer.
 */
import { bindSchema, createSchema, defineApp, defineNode, fileField, nodeRef, phoneField, z, type Policy, type Principal } from "@graview/core";

const stall = defineNode("stall", {
  fields: z.object({ label: z.string().min(1).max(60), site: z.url().optional(), email: z.email().optional(), phone: phoneField().optional(), prices: fileField().optional(), note: z.string().max(400).optional() }),
  plural: "Stalls",
  label: (node) => node.label,
});
const plan = defineNode("plan", {
  fields: z.object({ label: z.string().min(1).max(60), site: z.url().optional(), prices: fileField().optional() }),
  plural: "Plans",
  label: (node) => node.label,
});
const coming = defineNode("coming", {
  noun: "answer",
  fields: z.object({ label: z.string().min(1).max(60), people: z.number().int().min(1).max(12), lunch: z.enum(["pie", "salad"]).optional() }),
  plural: "Answers",
  label: (node) => node.label,
});

export const fairSchema = createSchema([stall, plan, coming]);
const { defineMutation } = bindSchema(fairSchema);

const say = defineMutation("say-coming", {
  title: "Say you are coming",
  creates: ["coming"],
  input: z.object({ label: z.string().min(1).max(60), people: z.number().int().min(1).max(12), lunch: z.enum(["pie", "salad"]).optional(), seatedBy: z.string().max(60).optional() }),
  describe: (args) => `${args.label} is coming`,
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "coming"), kind: "coming", label: args.label, people: args.people, ...(args.lunch ? { lunch: args.lunch } : {}) });
  },
});

const policy: Policy = {
  grants: [{ roles: ["committee"], mutations: "*" }, { roles: ["visitor"], mutations: ["say-coming"] }],
  sees: [
    { roles: "*", kinds: ["stall"] },
    { roles: ["committee"], kinds: ["plan", "coming"] },
  ],
};
const forms = { coming: { act: "say-coming", title: "Are you coming?", fields: ["label", "people", "lunch"], say: "The gate opens at ten." } };

const edit = defineMutation("edit-stall", {
  title: "Edit a stall",
  subject: { kinds: ["stall"], arg: "id" },
  writes: ["site", "prices"],
  input: z.object({ id: nodeRef(["stall"]), site: z.url().optional(), prices: fileField().optional() }),
  apply(ctx, { id, ...fields }) {
    ctx.patchNode(id, Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)));
  },
});

export const fairApp = defineApp({ name: "The fair", schema: fairSchema, mutations: [say, edit], policy, forms });

/** Somebody who never joined, as a host seats everybody signed out. */
export const passerBy: Principal = { kind: "visitor", id: "visitor", shared: true, roles: ["visitor"] };
export const committee: Principal = { kind: "human", id: "person:ines", roles: ["committee"] };

const stored = (name: string, bytes: number) => ({ href: `/graview/assets/${name}`, name, type: "text/csv", bytes });
export const PRICES = "item,price\npie,4\n";

export const fairSeed = {
  nodes: [
    { id: "stall:pies", kind: "stall", label: "Pies", site: "https://pies.example/menu", email: "hello@pies.example", phone: "+44 20 7946 0958", prices: stored("prices.csv", PRICES.length), note: "https://elsewhere.example/" },
    { id: "stall:books", kind: "stall", label: "Books" },
    { id: "plan:rain", kind: "plan", label: "If it rains", site: "https://plans.example/rain", prices: stored("rain.csv", 8) },
    { id: "coming:omar", kind: "coming", label: "Omar Haddad", people: 3 },
  ],
  edges: [],
};
