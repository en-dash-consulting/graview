import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createToolRuntime, toolDefinitions } from "../../src/index.js";

/*
 * AN ACT'S TOOL SAYS WHETHER IT LOSES NOTHING (HQ feature:f-act-would-change-nothing),
 * as the act says it: a host reading the tool surface offers one that does
 * in one tap, without guessing from what it does not say. The stateless
 * surface and the store's runtime agree.
 */
const compiled = compileDocument({
  format: "graview-document",
  formatVersion: 1,
  name: "Wedding",
  kinds: { vendor: { fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["asked", "declined"] }, notes: { type: "text" } } } },
  acts: {
    "add-vendor": { title: "Add a vendor", creates: "vendor", description: "Add one." },
    decline: { title: "Decline", on: "vendor", sets: { status: "declined" }, description: "Say no to it." },
    "write-notes": { title: "Write notes", on: "vendor", args: { words: { type: "string", required: true } }, sets: { notes: "$words" }, description: "Write over its notes." },
  },
} as never);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app;

describe("an act's tool says whether it loses nothing", () => {
  it("carries the act's losesNothing, on the stateless surface and the runtime alike", () => {
    const { definitions } = toolDefinitions(app);
    const by = new Map(definitions.map((d) => [d.act ?? d.name, d.losesNothing]));
    expect(by.get("decline")).toBe(true);
    expect(by.get("add-vendor")).toBe(true);
    expect(by.get("write-notes")).toBe(false);
    expect(by.get("remove-vendor")).toBe(false);
    expect(by.get("archive-vendor")).toBe(true);
    // A read tool says nothing of it.
    expect(definitions.find((d) => !d.mutating)?.losesNothing).toBeUndefined();
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [] });
    const runtime = createToolRuntime(store, { author: { kind: "agent" } });
    expect(runtime.definitions.find((d) => d.act === "decline")?.losesNothing).toBe(true);
  });
});
