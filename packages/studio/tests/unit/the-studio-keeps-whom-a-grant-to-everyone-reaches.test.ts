import { bindSchema, createSchema, defineApp, defineNode } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStudio } from "../../src/index.js";

/**
 * THE STUDIO KEEPS WHOM A GRANT TO EVERYONE REACHES. `visitors` said
 * either way — `true`, people who came by the link too, or `false`, only
 * the app's members, as the checker asks a host to say — opened in the studio and
 * written back is said the same way: a `false` dropped would be asked again.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }) });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot a note",
  creates: ["note"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("note"), kind: "note", label: args.label });
  },
});
const sign = defineMutation("sign", {
  title: "Sign the book",
  creates: ["note"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("note"), kind: "note", label: args.label });
  },
});
const app = defineApp({
  name: "Guestbook",
  schema,
  mutations: [jot, sign],
  policy: { grants: [{ roles: "*", mutations: ["jot"], visitors: false }, { roles: "*", mutations: ["sign"], visitors: true }] },
});

describe("a grant to everyone that says whom it reaches, through the studio", () => {
  it("is said the same way in the declaration and in the files it writes", () => {
    const studio = createStudio(app);
    expect(studio.declaration().policy?.grants).toEqual([
      { roles: "*", mutations: ["jot"], visitors: false },
      { roles: "*", mutations: ["sign"], visitors: true },
    ]);
    const policy = studio.files().find((file) => file.path.endsWith("policy.ts"))!.contents;
    expect(policy).toContain('{ roles: "*", mutations: ["jot"], visitors: false },');
    expect(policy).toContain('{ roles: "*", mutations: ["sign"], visitors: true },');
  });
});
