import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { createToolRuntime } from "../../src/index.js";

/*
 * AN AGENT IS OFFERED ONLY THE HOST'S ACTS SAID FOR AGENTS (Graview HQ
 * feature:f-host-backed-kinds). One of the host's acts says who may run it
 * (`by`): one for people alone is no tool of an agent's and no action of
 * its strip, and one for agents too says it changes records kept outside
 * the app, which no undo here takes back.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: { app: { host: "apps", fields: { name: { type: "string", required: true } } } },
  acts: {
    "leave-app": { title: "Leave", on: "app", host: "app.leave" },
    "rename-app": { title: "Rename", on: "app", host: "app.rename", by: ["person", "agent"], args: { name: { type: "string" } } },
  },
};

describe("the host's acts, offered", () => {
  it("to an agent only where by names agents, saying they cannot be undone here; to a person only where by names people", () => {
    const system = systemDeclaration({ manifest: { collections: { apps: { fields: { name: "string" }, acts: ["app.leave", "app.rename"] } } }, hashes: [declarationHash(yours)], app: "app_yours" });
    const compiled = compileDocument(yours, { system, app: "app_yours" });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const store = new Store<AnySchema>({ schema: compiled.app.schema, mutations: (compiled.app.mutations ?? []) as never });
    const agent: Principal = { kind: "agent", id: "claude" };
    const person: Principal = { kind: "human", id: "ada" };
    const visitor: Principal = { kind: "visitor", id: "v1" };
    expect(store.permittedMutations(agent).map((act) => act.name)).toEqual(["rename-app"]);
    expect(store.permittedMutations(person).map((act) => act.name).sort()).toEqual(["leave-app", "rename-app"]);
    expect(store.permittedMutations(visitor).map((act) => act.name)).toEqual([]);
    const tools = createToolRuntime(store, { author: agent }).definitions;
    expect(tools.map((tool) => tool.name)).not.toContain("leave-app");
    const rename = tools.find((tool) => tool.name === "rename-app");
    expect(rename?.description).toMatch(/changes records kept outside this app, and cannot be undone here\.$/);
  });
});
