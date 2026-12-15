import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createSchema, defineApp, defineNode, labelOf } from "../../src/index.js";
import { readableFields } from "../../src/words.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { editDocument } from "../../src/document/edit.js";

/**
 * A GLANCE MAY NAME A RECORD'S STAMPS (issue #734). Every record keeps when
 * it was made and last touched, and by whom (`createdAt`, `createdBy`,
 * `updatedAt`, `updatedBy`), and a card says them "unless its glance or page
 * asks for them" — but `graview check` refused the asking:
 * `display: { glance: ["status", "updatedAt"] }` was "a glance at a hive is
 * to say "updatedAt", which it does not declare". Asked for, a stamp is
 * said in words: when as a moment, under the words a list sorts by ("Last
 * changed", "Added"), and who as the person, else someone — never an id.
 */
const fields = z.object({ name: z.string(), status: z.string() });
const person = defineNode("keeper", { people: true, fields: z.object({ name: z.string() }), plural: "Keepers", label: (node: { name: string }) => node.name } as never);
const hive = defineNode("hive", { fields, plural: "Hives", label: (node) => node.name, display: { glance: ["status", "updatedAt", "updatedBy"], page: { fields: ["status", "createdAt", "createdBy"] } } });
const app = defineApp({ name: "Apiary", schema: createSchema([hive, person]) });

const documentOf = (hiveExtra: Record<string, unknown>) => ({
  format: "graview-document",
  formatVersion: 1,
  name: "Apiary",
  kinds: { hive: { noun: "hive", plural: "hives", label: "{name}", fields: { name: { type: "string", required: true }, status: { type: "string" } }, ...hiveExtra } },
});

describe("graview check", () => {
  it("lets a declaration's glance and page name the four every record keeps", () => {
    const codes = checkApp(app).findings.filter((finding) => finding.severity === "error").map((finding) => finding.code);
    expect(codes).not.toContain("glance-unknown-field");
    expect(codes).not.toContain("page-unknown-field");
  });

  it("still refuses a name nothing keeps", () => {
    const wrong = defineApp({ name: "Apiary", schema: createSchema([defineNode("hive", { fields, plural: "Hives", display: { glance: ["updatedOn"], page: { fields: ["createdOn"] } } })]) });
    const codes = checkApp(wrong).findings.map((finding) => finding.code);
    expect(codes).toContain("glance-unknown-field");
    expect(codes).toContain("page-unknown-field");
  });

  it("lets a document's glance and page name them, and refuses one named twice", () => {
    const made = compileDocument(documentOf({ glance: ["status", "updatedAt"], page: { fields: ["status", "updatedBy"] } }) as never);
    expect(made.findings.filter((finding) => finding.severity === "error")).toEqual([]);
    const twice = compileDocument(documentOf({ page: { fields: ["updatedAt", "updatedAt"] } }) as never);
    expect(twice.findings.map((finding) => finding.code)).toContain("page-field-twice");
  });

  it("lets an edit set a glance that names one", () => {
    const done = editDocument(documentOf({}) as never, [{ op: "set-glance", kind: "hive", fields: ["status", "updatedAt"] }] as never);
    expect(done.ok).toBe(true);
  });
});

describe("a card or a page that names one", () => {
  const node = { id: "hive:1", kind: "hive", name: "North hive", status: "Queenright", createdAt: "2026-11-02T09:00:00.000Z", createdBy: "keeper:ann", updatedAt: "2026-11-20T15:30:00.000Z", updatedBy: "keeper:ann" };
  const graph = new Map<string, { id: string; kind: string; name: string }>([["keeper:ann", { id: "keeper:ann", kind: "keeper", name: "Ann" }]]);
  const who = (id: string) => {
    const one = graph.get(id);
    return one ? labelOf(app.schema.tryDefinition(one.kind) as never, one) : "someone";
  };

  it("says when in the words a list sorts by, and who as the person", () => {
    const said = readableFields(node, hive as never, { glance: true, limit: 3, said: ["North hive"], noReader: true, timeZone: "UTC", locale: "en-US", who });
    expect(said.map((field) => field.key)).toEqual(["status", "updatedAt", "updatedBy"]);
    expect(said[1]!.label).toBe("Last changed");
    expect(said[1]!.value).toMatch(/Nov 20/);
    expect(said[2]!.label).toBe("Last changed by");
    expect(said[2]!.value).toBe("Ann");
    const page = readableFields(node, hive as never, { said: ["North hive"], timeZone: "UTC", locale: "en-US", who });
    expect(page.map((field) => [field.label, field.value])).toContainEqual(["Added by", "Ann"]);
    expect(page.find((field) => field.key === "createdAt")?.label).toBe("Added");
  });

  it("never says an id where nobody names who", () => {
    const said = readableFields({ ...node, updatedBy: "acct-7f3c~prof-2" }, hive as never, { glance: true, said: ["North hive"], who });
    expect(said.find((field) => field.key === "updatedBy")?.value).toBe("someone");
    const bare = readableFields(node, hive as never, { glance: true, said: ["North hive"] });
    expect(bare.map((field) => field.value).join(" ")).not.toMatch(/keeper:ann/);
  });
});
