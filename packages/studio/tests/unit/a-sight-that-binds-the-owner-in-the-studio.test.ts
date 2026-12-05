import { unfoldedApp } from "@graview/core/rooms";
import { createSchema, defineApp, defineNode } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStudio } from "../../src/index.js";

/**
 * A SIGHT THAT BINDS THE OWNER, IN THE STUDIO (Graview HQ
 * feature:f-sight-binds-the-owner). `owner: "bound"` is carried in from a
 * checkout and written back into the declaration and the policy file, so
 * opening an app in the studio never quietly lets its owner see again what
 * the sight kept from them.
 */
const participant = defineNode("participant", { fields: z.object({ label: z.string().min(1) }), people: true });
const match = defineNode("match", { fields: z.object({ label: z.string().min(1) }), edges: { givenBy: { to: ["participant"], cardinality: "one", description: "who gives" } } });
const app = defineApp({
  name: "exchange",
  schema: createSchema([participant, match]),
  policy: {
    roles: ["owner", "viewer"],
    grants: [{ roles: ["owner"], mutations: "*" }],
    sees: [
      { roles: "*", kinds: ["participant"] },
      { roles: ["owner", "viewer"], kinds: ["match"], via: "givenBy", owner: "bound" },
    ],
  },
});

describe("a sight that binds the owner, in the studio", () => {
  it("is carried through from the checkout and written back as it was", () => {
    const studio = createStudio(app);
    expect(studio.declaration().policy?.sees).toEqual(unfoldedApp(app).policy!.sees);
    const policyFile = studio.files().find((file) => file.path.endsWith("policy.ts"))!.contents;
    expect(policyFile).toContain('{ roles: ["owner", "viewer"], kinds: ["match"], via: "givenBy", owner: "bound" },');
  });
});
