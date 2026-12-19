import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { declarationHash, hostKindFindings, systemDeclaration, type HostManifest } from "../../src/host.js";

/*
 * WHAT THE CHECKER SAYS OF A HOST-BACKED KIND, under its host's own mark
 * (Graview HQ feature:f-host-backed-kinds): a field, a type, a relation or an
 * act the host's manifest does not promise; and each thing that would read
 * every record of the kind at once, or as somebody else, or change it on its
 * own — none of which the app can do with records it never holds.
 */

const manifest: HostManifest = {
  collections: {
    apps: { fields: { name: "string", role: "enum" }, relations: { workspace: "workspaces" }, acts: ["app.leave"] },
    workspaces: { fields: { name: "string" }, acts: [] },
  },
};

type Doc = Record<string, unknown> & { kinds: Record<string, Record<string, unknown>>; acts: Record<string, Record<string, unknown>> };
const base = (): Doc => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", fields: { name: { type: "string", required: true }, role: { type: "enum", options: ["owner", "viewer"] } }, edges: { workspace: { to: ["workspace"], cardinality: "one" } } },
    workspace: { host: "workspaces", fields: { name: { type: "string", required: true } } },
    pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: {
    "add-pin": { creates: "pin" },
    "leave-app": { on: "app", host: "app.leave", by: ["person", "agent"] },
  },
});

/** The codes a document compiled under its own mark is refused or warned with. */
const codesOf = (doc: Doc, more: HostManifest = manifest): string[] => {
  const system = systemDeclaration({ manifest: more, hashes: [declarationHash(doc)], app: "app_yours" });
  return compileDocument(doc, { system, app: "app_yours" }).findings.map((f) => f.code);
};

describe("a host-backed kind, checked under its host's mark", () => {
  it("compiles when it names only what the manifest promises", () => {
    const doc = base();
    const system = systemDeclaration({ manifest, hashes: [declarationHash(doc)], app: "app_yours" });
    const compiled = compileDocument(doc, { system, app: "app_yours" });
    expect(compiled.findings.filter((f) => f.severity === "error")).toEqual([]);
    expect(compiled.ok).toBe(true);
  });

  it("refuses a collection, a field, a type, a relation and an act the manifest does not promise", () => {
    const doc = base();
    doc.kinds["app"]!["host"] = "apps";
    (doc.kinds["app"]!["fields"] as Record<string, unknown>)["secret"] = { type: "string" };
    (doc.kinds["app"]!["fields"] as Record<string, unknown>)["role"] = { type: "string" };
    (doc.kinds["app"]!["edges"] as Record<string, unknown>)["owner"] = { to: ["workspace"] };
    doc.acts["rename-app"] = { on: "app", host: "app.rename" };
    doc.kinds["workspace"]!["host"] = "teams";
    expect(codesOf(doc)).toEqual(expect.arrayContaining(["host-field-unknown", "host-field-type", "host-relation-unknown", "host-act-unknown", "host-collection-unknown"]));
  });

  it("refuses a host act that changes records here, an act here that changes the host's, and a relation from the host's to the app's", () => {
    const doc = base();
    doc.acts["leave-app"] = { on: "app", host: "app.leave", sets: { name: "gone" } };
    doc.acts["rename-app"] = { on: "app", writes: ["name"] };
    doc.acts["make-app"] = { creates: "app" };
    doc.acts["note"] = { creates: "pin", by: ["agent"] };
    (doc.kinds["workspace"]!["edges"] as unknown) = { pins: { to: ["pin"] } };
    expect(codesOf(doc)).toEqual(expect.arrayContaining(["host-act-shape", "host-kind-written", "act-by-without-host", "host-kind-points-at-stored"]));
  });

  it("refuses what makes no sense of records the app never holds: computed values, following, tidying, the people", () => {
    const doc = base();
    Object.assign(doc.kinds["app"]!, { computed: { loud: "upper(name)" }, tidying: "no-links", people: true });
    expect(codesOf(doc)).toEqual(expect.arrayContaining(["host-kind-computed", "host-kind-tidied", "host-kind-people"]));
  });

  it("refuses a rule, a computed value or a condition that reads every record of it, or walks to one", () => {
    const doc = base();
    doc.rules = { "named": { over: "app", require: "name != ''" }, "few": { over: "graph", require: "count(all('app')) < 100" } };
    Object.assign(doc.kinds["pin"]!, { computed: { appName: "first(out('app')).name" } });
    expect(codesOf(doc)).toEqual(expect.arrayContaining(["host-kind-in-rule", "host-kind-read-by-rule"]));
  });

  it("refuses a workflow, a connection and a visitor's form over it, and a sight that follows a link to it", () => {
    const doc = base();
    doc.workflows = { tidy: { title: "Tidy", when: [{ every: "day" }], runsAs: "member", steps: [{ archive: "app" }] } };
    doc.connections = { calendar: { type: "google-calendar", kind: "app", calendar: "primary", fields: { title: "name" } } };
    doc.forms = { leave: { act: "leave-app" } };
    doc.roles = ["member"];
    doc.policy = { grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["app"], own: true }, { roles: ["member"], kinds: ["pin"], follows: "app" }] };
    expect(codesOf(doc)).toEqual(expect.arrayContaining(["host-kind-in-workflow", "host-kind-connected", "host-kind-in-form", "host-kind-sight", "host-kind-followed"]));
  });

  it("refuses a sight that reads a host-backed kind through another record, said by name or held in a membership", () => {
    const doc = base();
    doc.roles = ["member"];
    doc.policy = {
      grants: [{ roles: ["member"], mutations: "*" }],
      sees: [
        { roles: ["member"], kinds: ["app"], name: "apps", heldIn: { through: "workspace" } },
        { roles: ["member"], kinds: ["pin"], follows: { relation: "app", seenBy: ["apps"] } },
      ],
    };
    const system = systemDeclaration({ manifest, hashes: [declarationHash(doc)], app: "app_yours" });
    const findings = compileDocument(doc, { system, app: "app_yours" }).findings.map((f) => `${f.code} ${f.path}`);
    expect(findings).toEqual(expect.arrayContaining(["host-kind-sight policy.sees.0.heldIn", "host-kind-followed policy.sees.1"]));
  });

  it("warns of a host-backed kind no sight names", () => {
    const doc = base();
    doc.roles = ["member"];
    doc.policy = { grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["pin"] }] };
    expect(codesOf(doc)).toContain("host-kind-unseen");
  });

  it("refuses another app's link into a kind that app's host keeps", () => {
    const doc = base();
    (doc.kinds["pin"]!["edges"] as Record<string, unknown>)["far"] = { to: ["@someone/yours/app"] };
    const found = hostKindFindings(doc as never, { resolveFarApp: (address) => (address === "someone/yours" || address === "@someone/yours" ? { name: "Yours", kinds: ["app"], acts: {}, hostKinds: ["app"] } : undefined) });
    expect(found.map((f) => f.code)).toContain("host-kind-not-linkable");
  });
});
