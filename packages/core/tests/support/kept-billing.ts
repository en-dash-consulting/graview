import { bindSchema, createSchema, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";

/*
 * A DIRECTORY WHERE VISITORS SEE A WORKSPACE'S NAME BUT NOT ITS BILLING
 * CONTACT (Graview HQ feature:f-sights-say-a-control-plane): every
 * workspace needs a billing contact, and a sight that lists only the name
 * and the slug keeps it from visitors. The record is served to them
 * without it, not kept from them whole. A member sees everything. The
 * world with one billing contact and the same world with another, for
 * every surface a seat reads through.
 */
const workspace = defineNode("workspace", {
  fields: z.object({ name: z.string(), slug: z.string(), billing: z.string(), note: z.string().optional() }),
  edges: { members: { to: ["person"], cardinality: "many" } },
  plural: "Workspaces",
});
const person = defineNode("person", {
  fields: z.object({ name: z.string() }),
  people: true,
  plural: "People",
});
export const schema = createSchema([workspace, person]);
const { defineMutation } = bindSchema(schema);

export const addWorkspace = defineMutation("add-workspace", {
  title: "Add a workspace",
  creates: ["workspace"],
  input: z.object({ name: z.string(), slug: z.string(), billing: z.string() }),
  describe: (args) => `Add ${args.name}`,
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.slug, "workspace"), kind: "workspace", name: args.name, slug: args.slug, billing: args.billing });
  },
});
export const setBilling = defineMutation("set-billing", {
  title: "Set the billing contact",
  subject: { kinds: ["workspace"], arg: "id" },
  writes: ["billing"],
  input: z.object({ id: nodeRef(["workspace"]), billing: z.string() }),
  describe: (args, graph) => `Set ${(graph.getNode(args.id) as { name?: string } | undefined)?.name ?? args.id}'s billing contact`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { billing: args.billing });
  },
});
export const rename = defineMutation("rename-workspace", {
  title: "Rename the workspace",
  subject: { kinds: ["workspace"], arg: "id" },
  writes: ["name"],
  input: z.object({ id: nodeRef(["workspace"]), name: z.string() }),
  describe: (args, graph) => `Rename ${(graph.getNode(args.id) as { name?: string } | undefined)?.name ?? args.id} to ${args.name}`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { name: args.name });
  },
});
export const annotate = defineMutation("annotate-workspace", {
  title: "Write a note",
  subject: { kinds: ["workspace"], arg: "id" },
  writes: ["note"],
  input: z.object({ id: nodeRef(["workspace"]), note: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { note: args.note });
  },
});
/** An act that writes the note and, when handed one, the billing contact: left out, the contact is no write. */
export const tidy = defineMutation("tidy-workspace", {
  title: "Tidy the workspace",
  subject: { kinds: ["workspace"], arg: "id" },
  writes: ["note", "billing"],
  input: z.object({ id: nodeRef(["workspace"]), note: z.string(), billing: z.string().optional() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { note: args.note, billing: args.billing });
  },
});
export const MUTATIONS = [addWorkspace, setBilling, rename, annotate, tidy];

export const policy: Policy = {
  roles: ["member", "visitor"],
  grants: [
    { roles: ["member"], mutations: "*" },
    { roles: ["visitor"], mutations: ["rename-workspace", "annotate-workspace", "set-billing", "add-workspace", "tidy-workspace"] },
  ],
  sees: [
    { roles: ["member"], kinds: ["workspace", "person"] },
    { roles: ["visitor"], kinds: ["workspace"], fields: ["name", "slug", "note"] },
    { roles: ["visitor"], kinds: ["person"] },
  ],
};
export const member: Principal = { kind: "human", id: "person:mia", roles: ["member"] };
export const visitor: Principal = { kind: "human", id: "person:vic", roles: ["visitor"] };

/** The world, with Acme's billing contact `billing`, set when it is made and changed after to `changed`, by a member. */
export function world(billing: string, changed?: string): Store<AnySchema> {
  const store = new Store<AnySchema>({
    schema: schema as unknown as AnySchema,
    mutations: MUTATIONS as never,
    policy,
    snapshot: {
      nodes: [
        { id: "person:mia", kind: "person", name: "Mia" },
        { id: "person:vic", kind: "person", name: "Vic" },
      ],
      edges: [],
    } as never,
  });
  const by = { author: member };
  store.apply({ name: "add-workspace", args: { name: "Acme", slug: "acme", billing } }, by);
  if (changed !== undefined) store.apply({ name: "set-billing", args: { id: "workspace:acme", billing: changed } }, by);
  store.apply({ name: "rename-workspace", args: { id: "workspace:acme", name: "Acme Co" } }, by);
  return store;
}
