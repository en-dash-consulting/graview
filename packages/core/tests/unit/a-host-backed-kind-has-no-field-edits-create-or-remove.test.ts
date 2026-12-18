import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { declarationHash, systemDeclaration } from "../../src/host.js";
import { nodeJsonSchema } from "../../src/json-schema.js";
import { deriveMutations } from "../../src/mutations/derive-edits.js";
import { linkedRelations } from "../../src/schema/linked.js";
import { Store } from "../../src/store.js";

/*
 * A HOST-BACKED KIND HAS NO FIELD EDITS, NO CREATE AND NO REMOVE (Graview HQ
 * feature:f-host-backed-kinds). Its records are the host's, so the framework
 * derives nothing that would change one — no edit, remove, archive, merge,
 * repeat or relation act of its own — and its JSON schema says every field
 * is read-only. Its only acts are the host's, and with no host to ask, the
 * host's act changes nothing here. A kind kept here that links to it keeps
 * its own link acts.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", fields: { name: { type: "string", required: true }, due: { type: "date", repeats: true } }, edges: { workspace: { to: ["workspace"], cardinality: "one" } } },
    workspace: { host: "workspaces", fields: { name: { type: "string", required: true } } },
    pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin" }, "leave-app": { on: "app", host: "app.leave", by: ["person", "agent"] }, "new-workspace": { creates: "workspace", host: "workspace.new", args: { name: { type: "string", required: true } } } },
};
const system = systemDeclaration({
  manifest: { collections: { apps: { fields: { name: "string", due: "date" }, relations: { workspace: "workspaces" }, acts: ["app.leave"] }, workspaces: { fields: { name: "string" }, acts: ["workspace.new"] } } },
  hashes: [declarationHash(yours)],
  app: "app_yours",
});

describe("a host-backed kind", () => {
  const compiled = compileDocument(yours, { system, app: "app_yours" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const { app } = compiled;

  it("is derived no act of its own, and the kind kept here keeps its link to it", () => {
    const derived = deriveMutations(app.schema, app.mutations ?? []).map((m) => m.name);
    expect(derived.filter((name) => /(^|-)(app|workspace)s?($|-)/.test(name) && !name.endsWith("-pin") && !/-pin-/.test(name))).toEqual([]);
    expect(derived).toEqual(expect.arrayContaining(["edit-pin", "remove-pin"]));
    // The pin's link to an app is kept on the pin, set by its own edit: no act links it as a link of the graph.
    expect(derived.some((name) => /pin/.test(name) && /app/.test(name))).toBe(false);
    expect(linkedRelations(app.schema.tryDefinition("pin") as never).get("app")).toMatchObject({ kinds: ["app"], host: true });
  });

  it("offers a store only the host's act on it, said with who may run it", () => {
    const store = new Store({ schema: app.schema, mutations: app.mutations, policy: app.policy } as never);
    const onIt = store.allMutations().filter((m) => {
      const kinds = (m.subject as { kinds?: readonly string[] | "*" } | undefined)?.kinds;
      return Array.isArray(kinds) && (kinds.includes("app") || kinds.includes("workspace"));
    });
    expect(onIt.map((m) => [m.name, m.host, m.by])).toEqual([["leave-app", "app.leave", ["person", "agent"]]]);
  });

  it("says every field is read-only in its JSON schema", () => {
    const schema = nodeJsonSchema(app.schema.tryDefinition("app")!) as { readOnly?: boolean; properties: Record<string, { readOnly?: boolean }> };
    expect(schema.readOnly).toBe(true);
    expect(schema.properties["name"]!.readOnly).toBe(true);
    expect((nodeJsonSchema(app.schema.tryDefinition("pin")!) as { readOnly?: boolean }).readOnly).toBeUndefined();
  });

  it("changes nothing here through the host's act, with no host to ask", () => {
    const store = new Store({ schema: app.schema, mutations: app.mutations, policy: app.policy } as never);
    expect(() => store.apply({ name: "leave-app", args: { id: "app-1" } } as never)).toThrow(/names a record/);
    expect(() => store.apply({ name: "new-workspace", args: { name: "Home" } } as never)).toThrow(/changes records the host keeps, and none are kept here/);
    expect(store.graph.nodesOfKind("workspace" as never)).toEqual([]);
    expect(store.graph.nodesOfKind("app" as never)).toEqual([]);
  });
});
