import { Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { ADA, BO, workspaces, workspacesApp } from "../../../core/tests/support/workspaces.js";
import { createToolRuntime, mayChangeDeclaration, toolDefinitions } from "../../src/index.js";

/**
 * A ROLE HELD IN A RECORD IS OFFERED BY THE AGENT'S TOOLS (Graview HQ
 * feature:f-held-in-everywhere-it-is-judged). Ada owns North's live app and
 * only views South's: the grant "owners and editors of an app may edit it"
 * is held in the app. The tool surface an agent is handed for her — worked
 * out from the app alone, or by the runtime over her store — offers the
 * app's edit, as the store offers it, and the store judges each call: run
 * on North's app, refused on South's.
 */
const names = (definitions: readonly { readonly name: string }[]) => definitions.map((tool) => tool.name);

describe("a role held in a record, in the agent's tools", () => {
  it("offers the edit a grant held in the record gives, from the app alone and from the runtime alike", () => {
    const app = workspacesApp();
    const store = workspaces(app);
    expect(store.permittedMutations(ADA).map((act) => act.name)).toContain("edit-app");
    const { definitions, hash } = toolDefinitions(app, ADA);
    expect(names(definitions)).toContain("edit-app");
    expect(hash).toBe(createToolRuntime(store, { author: ADA }).hash);
  });

  it("runs the offered edit where she holds the role, and refuses it where she does not", async () => {
    const store = workspaces();
    const runtime = createToolRuntime(store, { author: ADA });
    expect((await runtime.call("edit-app", { id: "app:north-live", name: "Renamed" })).ok).toBe(true);
    expect((await runtime.call("edit-app", { id: "app:south", name: "Renamed" })).ok).toBe(false);
  });

  it("offers nothing a grant held in a record gives to a seat whose roles it is not for", () => {
    const app = workspacesApp();
    const nobody: Principal = { kind: "human", id: "account:cy", roles: ["guest"] };
    expect(names(toolDefinitions(app, nobody).definitions)).not.toContain("edit-app");
    expect(toolDefinitions(app, BO).hash).toBe(createToolRuntime(workspaces(app), { author: BO }).hash);
  });
});

describe("who may change the declaration", () => {
  // Declared in code: a document refuses a grant of every act held to its own end (`grant-own-end-without-link`), a policy in code is not refused.
  const storeOf = (grants: Policy["grants"]) => {
    const made = workspacesApp();
    return new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], policy: { ...made.policy!, grants } });
  };

  it("is never a role whose every act is held to its own end of a link", () => {
    expect(mayChangeDeclaration(storeOf([{ roles: ["person"], mutations: "*", ownEnd: true }]), ADA)).toBe(false);
  });

  it("is a role granted every act on every kind", () => {
    expect(mayChangeDeclaration(storeOf([{ roles: ["person"], mutations: "*" }]), ADA)).toBe(true);
  });
});
