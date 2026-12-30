import { describe, expect, it } from "vitest";
import { describePlace } from "../../src/describe.js";
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { arrivingWords, pageSections, readableFields } from "../../src/words.js";
import { withComputed } from "../../src/blocks.js";
import { compileDocumentWithoutCheck, diffDocuments, editDocument, toDocument, type GraviewDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";

/**
 * A RECORD'S PAGE LEADS WITH WHAT IT ASKS OF THE READER (Graview HQ
 * feature:f-record-page-leads-with-what-it-asks).
 *
 * HQ's feature page, read by Nick: the fields its page did not name fell
 * under a second "Details" beside the group already called that; worked-out
 * values of 0 ("Requests behind it 0", "Docket order 0") took a row each;
 * and the field that says what the feature waits on a person for led every
 * feature's page, a shipped one's as an empty prompt. A kind's page now
 * says which fields lead it only when they are set (`lead`), what it does
 * not name joins a group of the same title, and a worked-out value with
 * nothing in it is said only where the page names it.
 */
const roadmap = {
  format: "graview-document",
  formatVersion: 2,
  name: "Roadmap",
  kinds: {
    feature: {
      fields: {
        name: { type: "string", required: true },
        stage: { type: "enum", options: ["planned", "waiting", "shipped"], required: true, default: "planned" },
        waitingFor: { type: "text", label: "Waiting on a human for" },
        priority: { type: "enum", options: ["now", "next", "later"] },
        layer: { type: "string" },
        target: { type: "string" },
        summary: { type: "string" },
      },
      computed: {
        requestsBehind: { expr: "count(in('backs'))", label: "Requests behind it" },
        docketOrder: { expr: "0", label: "Docket order" },
        votes: { expr: "count(in('backs'))", label: "Votes behind it" },
      },
      edges: { dependsOn: { to: ["feature"], description: "what has to ship first" } },
      page: { lead: ["waitingFor"], groups: [{ title: "Details", fields: ["priority", "layer", "votes"] }] },
    },
    request: { fields: { name: { type: "string", required: true } }, edges: { backs: { to: ["feature"] } } },
  },
} as unknown as GraviewDocument;

const waiting = { id: "f-wait", kind: "feature", name: "Decide what a large app goes without", stage: "waiting", waitingFor: "Which screens go first.", priority: "now", layer: "both", summary: "Open a large app a piece at a time." };
const shipped = { id: "f-done", kind: "feature", name: "The held day everywhere", stage: "shipped", priority: "later", layer: "framework" };

function compiled(document: GraviewDocument = roadmap) {
  const made = compileDocumentWithoutCheck(document);
  if (!made.ok) throw new Error(made.findings.map((finding) => finding.message).join("; "));
  return made.app;
}

function read(record: Record<string, unknown>, document: GraviewDocument = roadmap) {
  const app = compiled(document);
  const definition = app.schema.tryDefinition("feature");
  const store = new Store<AnySchema>({ schema: app.schema as AnySchema, mutations: app.mutations ?? [], snapshot: { nodes: [waiting, shipped], edges: [] } as never });
  const worked = withComputed(store.schema, store.graph as never, store.graph.getNode(record["id"] as string) as never) as Record<string, unknown>;
  return { definition, fields: readableFields(worked, definition, { page: true }), all: readableFields(worked, definition) };
}

const sections = (definition: ReturnType<typeof read>["definition"], fields: ReturnType<typeof read>["fields"]) => pageSections(definition, fields).map((section) => [section.title ?? null, section.fields.map((field) => field.key)]);

describe("a record's page leads with what it asks", () => {
  it("leads with a lead field where it is set: before the page's first fields and every group", () => {
    const { definition, fields } = read(waiting);
    expect(fields[0]!.key).toBe("waitingFor");
    expect(sections(definition, fields)[0]).toEqual([null, ["waitingFor"]]);
  });

  it("says nothing of a lead field that is not set: a shipped feature does not open on an empty prompt", () => {
    const { definition, fields } = read(shipped);
    expect(fields.map((field) => field.key)).not.toContain("waitingFor");
    expect(sections(definition, fields).flatMap(([, keys]) => keys as string[])).not.toContain("waitingFor");
  });

  it("puts what the page does not name in the group already called Details, never under a second heading of that name", () => {
    const { definition, fields } = read(waiting);
    const titles = pageSections(definition, fields).map((section) => section.title);
    expect(titles.filter((title) => title === "Details")).toHaveLength(1);
    expect(sections(definition, fields)).toEqual([
      [null, ["waitingFor"]],
      ["Details", ["priority", "layer", "votes", "name", "stage", "summary"]],
    ]);
  });

  it("joins the same title whatever its case", () => {
    const document = { ...roadmap, kinds: { ...roadmap.kinds, feature: { ...roadmap.kinds["feature"]!, page: { groups: [{ title: "details", fields: ["priority"] }] } } } } as GraviewDocument;
    const { definition, fields } = read(waiting, document);
    expect(pageSections(definition, fields).map((section) => section.title)).toEqual(["details"]);
  });

  it("gives a worked-out value of 0 no row of its own on a page, unless the page names it", () => {
    const { fields, all } = read(waiting);
    const keys = fields.map((field) => field.key);
    expect(keys).not.toContain("requestsBehind");
    expect(keys).not.toContain("docketOrder");
    // The page names `votes`, so it is said, 0 and all.
    expect(fields.find((field) => field.key === "votes")?.value).toBe("0");
    // Read as a list or a spreadsheet reads it, a 0 is still a value.
    expect(all.map((field) => field.key)).toContain("requestsBehind");
  });

  it("describePlace reads a record as its page does: what it asks first, no 0 unasked for, one Details", () => {
    const made = compileDocument(roadmap);
    if (!made.ok) throw new Error(made.findings.map((finding) => finding.message).join("; "));
    const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
    const store = new Store<AnySchema>({ schema: made.app.schema as AnySchema, mutations: made.app.mutations ?? [], ...(made.app.policy ? { policy: made.app.policy } : {}), snapshot: { nodes: [waiting, shipped], edges: [] } as never });
    const said = describePlace(store, owner, "f-wait", { app: made.app, today: "2026-12-30" });
    if (!said.ok) throw new Error(said.error);
    const parts = said.description.parts.filter((part) => part.t === "field" || part.t === "heading").map((part) => (part.t === "field" ? part.label : `# ${part.text}`));
    expect(parts[0]).toBe("Waiting on a human for");
    expect(parts.filter((part) => part === "# Details")).toHaveLength(1);
    expect(parts).not.toContain("Requests behind it");
    expect(parts).not.toContain("Docket order");
    const done = describePlace(store, owner, "f-done", { app: made.app, today: "2026-12-30" });
    if (!done.ok) throw new Error(done.error);
    expect(done.description.parts.some((part) => part.t === "field" && part.label === "Waiting on a human for")).toBe(false);
  });
});

describe("a relation read from its far end", () => {
  it("says plainly what it lists where the declaration gives no inverse, never the near end's words", () => {
    const app = compiled();
    const declared = (app.schema.tryDefinition("feature")!.edges as Record<string, { description?: string; inverse?: string }>)["dependsOn"]!;
    expect(arrivingWords(app.schema, "feature", "dependsOn", declared)).toBe("features that list this as what has to ship first");
    expect(arrivingWords(app.schema, "feature", "dependsOn", { ...declared, inverse: "what is waiting on this" })).toBe("what is waiting on this");
    expect(arrivingWords(app.schema, "request", "backs", {})).toBe("requests linked to this by backs");
  });
});

describe("set-page-fields lead", () => {
  it("sets which fields lead the page when set, says so, and the diff says it too", () => {
    const plain = { ...roadmap, kinds: { ...roadmap.kinds, feature: { ...roadmap.kinds["feature"]!, page: undefined } } } as unknown as GraviewDocument;
    delete (plain.kinds["feature"] as { page?: unknown }).page;
    const outcome = editDocument(plain, [{ op: "set-page-fields", kind: "feature", lead: ["waitingFor"], fields: [], groups: [{ title: "Details", fields: ["priority"] }] }]);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.document.kinds["feature"]!.page).toEqual({ lead: ["waitingFor"], groups: [{ title: "Details", fields: ["priority"] }] });
    expect(outcome.said.join(" ")).toBe(`A feature's page leads with waitingFor where it is set, shows priority under "Details", and the rest under "Details".`);
    expect(diffDocuments(plain, outcome.document).sentences).toContain("How a feature's page orders its facts changes.");
    expect(compileDocument(outcome.document).ok).toBe(true);
    expect(compiled(outcome.document).schema.tryDefinition("feature")!.display?.page?.lead).toEqual(["waitingFor"]);
  });

  it("keeps the lead already set when an edit leaves it out, and takes it away when told", () => {
    const reordered = editDocument(roadmap, [{ op: "set-page-fields", kind: "feature", fields: ["priority"] }]);
    if (!reordered.ok) throw new Error("refused");
    expect(reordered.document.kinds["feature"]!.page).toEqual({ lead: ["waitingFor"], fields: ["priority"] });
    const cleared = editDocument(roadmap, [{ op: "set-page-fields", kind: "feature", lead: null, fields: [] }]);
    if (!cleared.ok) throw new Error("refused");
    expect("page" in cleared.document.kinds["feature"]!).toBe(false);
  });

  it("lead alone is a page", () => {
    const outcome = editDocument(roadmap, [{ op: "set-page-fields", kind: "feature", lead: ["waitingFor"], fields: [] }]);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.document.kinds["feature"]!.page).toEqual({ lead: ["waitingFor"] });
  });

  it("refuses a lead the kind has no field for, or one also named among the fields", () => {
    const unknown = editDocument(roadmap, [{ op: "set-page-fields", kind: "feature", lead: ["waitingOn"], fields: [] }]);
    expect(unknown.ok).toBe(false);
    const twice = editDocument(roadmap, [{ op: "set-page-fields", kind: "feature", lead: ["waitingFor"], fields: ["waitingFor"] }]);
    expect(twice.ok).toBe(false);
    const findings = compileDocument({ ...roadmap, kinds: { ...roadmap.kinds, feature: { ...roadmap.kinds["feature"]!, page: { lead: ["nothing"] } } } } as GraviewDocument);
    expect(findings.ok).toBe(false);
    if (!findings.ok) expect(findings.findings[0]).toMatchObject({ code: "page-field", path: "kinds.feature.page.lead.0" });
  });

  it("is carried by a declaration written back as a document, and follows a renamed field", () => {
    const feature = defineNode("feature", {
      fields: z.object({ name: z.string(), waitingFor: z.string().optional(), priority: z.string().optional() }),
      display: { page: { lead: ["waitingFor"], groups: [{ title: "Details", fields: ["priority"] }] } },
    });
    const { document } = toDocument(defineApp({ name: "Roadmap", schema: createSchema([feature]) }));
    expect(document.kinds["feature"]!.page).toEqual({ lead: ["waitingFor"], groups: [{ title: "Details", fields: ["priority"] }] });
    const renamed = editDocument(roadmap, [{ op: "rename-field", kind: "feature", field: "waitingFor", to: "askedFor" }]);
    if (!renamed.ok) throw new Error(renamed.findings.map((finding) => finding.message).join("; "));
    expect(renamed.document.kinds["feature"]!.page?.lead).toEqual(["askedFor"]);
    const removed = editDocument(roadmap, [{ op: "remove-field", kind: "feature", field: "waitingFor" }]);
    if (!removed.ok) throw new Error(removed.findings.map((finding) => finding.message).join("; "));
    expect(removed.document.kinds["feature"]!.page?.lead).toBeUndefined();
  });
});
