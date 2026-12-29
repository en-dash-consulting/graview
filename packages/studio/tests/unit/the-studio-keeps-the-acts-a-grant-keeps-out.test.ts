import { bindSchema, createSchema, defineApp, defineNode } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStudio } from "../../src/index.js";

/**
 * THE STUDIO KEEPS THE ACTS A GRANT KEEPS OUT (Graview HQ
 * feature:f-grants-can-deny). A grant of every act but some — `except` —
 * opened in the studio and written back says the same `except`, in the
 * declaration and in the files it writes, and its node says what it keeps
 * out: dropped, the role would be handed every act again.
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
const app = defineApp({
  name: "Notes",
  schema,
  mutations: [jot],
  policy: { roles: ["keeper", "helper", "aide"], grants: [{ roles: ["keeper"], mutations: "*" }, { roles: ["helper"], mutations: "*", except: ["jot"] }, { roles: ["aide"], mutations: "*", except: ["remove-note", "jot"] }] },
});

describe("a grant that keeps an act out, through the studio", () => {
  it("is said the same way in the declaration, the files it writes and its node's name", () => {
    const studio = createStudio(app);
    expect(studio.declaration().policy?.grants).toEqual([
      { roles: ["keeper"], mutations: "*" },
      { roles: ["helper"], mutations: "*", except: ["jot"] },
      { roles: ["aide"], mutations: "*", except: ["remove-note", "jot"] },
    ]);
    const policy = studio.files().find((file) => file.path.endsWith("policy.ts"))!.contents;
    expect(policy).toContain('{ roles: ["helper"], mutations: "*", except: ["jot"] },');
    expect(JSON.stringify(studio.store.graph.nodesOfKind("grant" as never))).toContain("do anything but jot");
  });

  it("keeps the same acts out once the kind they are derived from is renamed", () => {
    const studio = createStudio(app);
    studio.store.apply({ name: "rename-kind", args: { id: "declared:note", label: "memo" } } as never);
    expect(studio.declaration().policy?.grants[2]).toEqual({ roles: ["aide"], mutations: "*", except: ["remove-memo", "jot"] });
    const policy = studio.files().find((file) => file.path.endsWith("policy.ts"))!.contents;
    expect(policy).toContain('except: ["remove-memo", "jot"]');
  });
});
