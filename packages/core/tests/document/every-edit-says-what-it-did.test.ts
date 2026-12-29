import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EDIT_OPS, editDocument, readDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";

/** FR-34: every edit in the vocabulary says what it did, and the document it leaves still compiles. */
const vendors = readDocument(JSON.parse(readFileSync(new URL("./fixtures/vendors.gdd.json", import.meta.url), "utf8"))).document!;
const ONE_OF_EACH: Record<(typeof EDIT_OPS)[number], Record<string, unknown>> = {
  "add-kind": { op: "add-kind", kind: "venue", fields: { name: { type: "string", required: true } } },
  "rename-kind": { op: "rename-kind", kind: "category", to: "role" },
  "remove-kind": { op: "remove-kind", kind: "category" },
  "add-field": { op: "add-field", kind: "vendor", field: "phone", spec: { type: "string" } },
  "rename-field": { op: "rename-field", kind: "vendor", field: "quote", to: "price" },
  "retype-field": { op: "retype-field", kind: "vendor", field: "notes", type: "text" },
  "set-options": { op: "set-options", kind: "vendor", field: "status", add: ["shortlisted"] },
  "set-range": { op: "set-range", kind: "vendor", field: "quote", min: 0 },
  "set-format": { op: "set-format", kind: "vendor", field: "quote", unit: "EUR" },
  "set-required": { op: "set-required", kind: "vendor", field: "notes", required: false },
  "set-default": { op: "set-default", kind: "category", field: "budget", default: 0 },
  "set-repeats": { op: "set-repeats", kind: "vendor", field: "due", repeats: true },
  "set-cites": { op: "set-cites", kind: "vendor", field: "quote", cites: "notes" },
  "set-unique": { op: "set-unique", kind: "vendor", field: "name", unique: true },
  "remove-field": { op: "remove-field", kind: "vendor", field: "notes" },
  "add-relation": { op: "add-relation", kind: "vendor", relation: "recommendedBy", to: ["vendor"] },
  "rename-relation": { op: "rename-relation", kind: "vendor", relation: "fills", to: "covers" },
  "rename-view": { op: "rename-view", view: "eagles-nest", to: "vendor-board" },
  "remove-relation": { op: "remove-relation", kind: "vendor", relation: "fills" },
  "add-act": { op: "add-act", act: "mark-booked", title: "Mark booked", on: "vendor", sets: { status: "booked" } },
  "remove-act": { op: "remove-act", act: "decline" },
  "add-rule": { op: "add-rule", rule: "named", over: "vendor", require: "len(name) > 0" },
  "remove-rule": { op: "remove-rule", rule: "within-budget" },
  "set-brand": { op: "set-brand", accent: "#2f6f4e" },
  "set-name": { op: "set-name", name: "Our wedding" },
  "set-description": { op: "set-description", description: "Who we hire." },
  "set-notes": { op: "set-notes", kind: "vendor", field: "quote", notes: "Ask finance before changing how this is kept." },
  "set-label": { op: "set-label", kind: "vendor", label: "{name} ({status})" },
  "set-describe": { op: "set-describe", kind: "vendor", describe: "{status}" },
  "set-view": { op: "set-view", kind: "vendor", slot: "card", blocks: [{ title: "{name}" }] },
  "set-glance": { op: "set-glance", kind: "vendor", fields: ["status", "quote"] },
  "set-page-fields": { op: "set-page-fields", kind: "vendor", fields: ["quote"], groups: [{ title: "Status", fields: ["status"] }] },
  "add-view": { op: "add-view", title: "The shortlist", of: "vendor", options: { blocks: [{ headline: "{count(all('vendor')) | words} vendors" }, { list: "all('vendor')", sort: "name", as: "row" }] } },
  "remove-view": { op: "remove-view", title: "The shortlist" },
  "set-view-hidden": { op: "set-view-hidden", title: "The shortlist", hidden: true },
  "set-view-export": { op: "set-view-export", title: "vendors", export: false },
  "set-view-roles": { op: "set-view-roles", title: "The shortlist", roles: ["visitor"] },
  "set-home": { op: "set-home", blocks: [{ headline: "The wedding" }, { figure: "sum(all('vendor'), quote)", as: "money", currency: "USD", label: "Quoted so far" }] },
  "arrange-pages": { op: "arrange-pages", order: ["vendor", "category"], first: "vendors" },
  "set-computed": { op: "set-computed", kind: "category", name: "spent", expr: "sum(in('fills'), quote)", label: "Quoted" },
  "set-people": { op: "set-people", kind: "vendor", people: true },
  "set-membership": { op: "set-membership", kind: "vendor", membership: null },
  "set-credential": { op: "set-credential", kind: "vendor", credential: true },
  "set-archives": { op: "set-archives", kind: "category", archives: false },
  "set-tidying": { op: "set-tidying", kind: "vendor", tidying: "no-links" },
  "set-derives": { op: "set-derives", kind: "vendor", derives: { from: "category", via: "fills", set: { notes: { expr: "name" } } } },
  "add-grant": { op: "add-grant", roles: ["viewer"], mutations: ["book"], describe: "A viewer books what the planners chose." },
  "remove-grant": { op: "remove-grant", roles: ["viewer"], mutations: ["book"] },
  "add-sight": { op: "add-sight", roles: "*", kinds: ["vendor", "category"] },
  "remove-sight": { op: "remove-sight", roles: "*", kinds: ["category", "vendor"] },
  "set-app-tidying": { op: "set-app-tidying", autoAcceptAt: 4 },
  "set-nav": { op: "set-nav", style: "side", omit: ["people"] },
  "set-purpose": { op: "set-purpose", for: "The couple and their planner" },
  "add-job": { op: "add-job", job: { name: "unbooked", ask: "Who is still unbooked?", kind: "vendor", where: "status != 'booked'", sort: "due" } },
  "edit-job": { op: "edit-job", name: "unbooked", sort: { by: "quote", direction: "desc" } },
  "remove-job": { op: "remove-job", name: "unbooked" },
  "add-device-screen": { op: "add-device-screen", screen: { place: "vendors", label: "Vendors" } },
  "move-device-screen": { op: "move-device-screen", place: "vendors", to: 0 },
  "remove-device-screen": { op: "remove-device-screen", place: "vendors" },
  "add-alias": { op: "add-alias", kind: "vendor", alias: "supplier" },
  "set-aliases": { op: "set-aliases", kind: "vendor", field: "quote", aliases: ["cost", "fee"] },
  "set-connection": { op: "set-connection", name: "deadlines", connection: { system: "google-calendar", calendar: "primary", kind: "vendor", fields: { summary: "name", start: "due", end: "until" }, direction: "read" } },
  "add-workflow": { op: "add-workflow", name: "tidy-vendors", workflow: { title: "Tidy vendors", when: [{ every: "day 03:00" }], steps: [{ act: "edit-vendor", over: { kind: "vendor" }, args: { name: { expr: "name" } } }] } },
  "set-workflow": { op: "set-workflow", name: "tidy-vendors", workflow: { title: "Tidy vendors weekly", when: [{ every: "sunday 03:00" }], steps: [{ act: "edit-vendor", over: { kind: "vendor" }, args: { name: { expr: "name" } } }] } },
  "remove-workflow": { op: "remove-workflow", name: "tidy-vendors" },
  "pause-workflow": { op: "pause-workflow", name: "tidy-vendors" },
  "resume-workflow": { op: "resume-workflow", name: "tidy-vendors" },
  "set-form": { op: "set-form", name: "suggest", form: { act: "add-category", title: "Suggest a category", fields: ["name"] } },
  "remove-form": { op: "remove-form", name: "suggest" },
  "add-room": { op: "add-room", room: "planning", title: "Planning" },
  "set-room": { op: "set-room", room: "planning", title: "The plan", read: ["owner", "planner"] },
  "remove-room": { op: "remove-room", room: "planning" },
  "set-mentionable": { op: "set-mentionable", kind: "vendor", mentionable: true },
  "add-persona-kind": { op: "add-persona-kind" },
};
/** What a visitors' form needs first: a sight, so its visitor is served only what it names, and the act granted to the visitor. */
const FORM_FIRST = [
  { op: "add-sight", roles: ["owner", "planner"], kinds: ["vendor", "category"] },
  { op: "add-grant", roles: ["visitor"], mutations: ["add-category"] },
];
/** An edit that needs something the fixture does not have, and what to do first. */
const FIRST: Partial<Record<(typeof EDIT_OPS)[number], Record<string, unknown> | readonly Record<string, unknown>[]>> = { "remove-view": ONE_OF_EACH["add-view"], "set-view-hidden": ONE_OF_EACH["add-view"], "set-view-roles": ONE_OF_EACH["add-view"], "remove-grant": ONE_OF_EACH["add-grant"], "remove-sight": ONE_OF_EACH["add-sight"], "edit-job": ONE_OF_EACH["add-job"], "remove-job": ONE_OF_EACH["add-job"], "move-device-screen": ONE_OF_EACH["add-device-screen"], "remove-device-screen": ONE_OF_EACH["add-device-screen"], "rename-view": { op: "arrange-pages", first: "view:eagles-nest" }, "set-connection": { op: "add-field", kind: "vendor", field: "until", spec: { type: "date" } }, "set-workflow": ONE_OF_EACH["add-workflow"], "remove-workflow": ONE_OF_EACH["add-workflow"], "pause-workflow": ONE_OF_EACH["add-workflow"], "resume-workflow": ONE_OF_EACH["add-workflow"], "set-form": FORM_FIRST, "remove-form": [...FORM_FIRST, ONE_OF_EACH["set-form"]], "set-room": ONE_OF_EACH["add-room"], "remove-room": ONE_OF_EACH["add-room"] };

describe("every edit says what it did", () => {
  it.each(EDIT_OPS.map((op) => [op]))("%s", (op) => {
    const first = FIRST[op];
    const base = first ? editDocument(vendors, Array.isArray(first) ? first : [first]) : undefined;
    if (base && !base.ok) throw new Error(JSON.stringify(base.findings));
    const outcome = editDocument(base?.ok ? base.document : vendors, [ONE_OF_EACH[op]]);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
    expect(outcome.said.length).toBeGreaterThan(0);
    for (const sentence of outcome.said) expect(sentence).toMatch(/\S.*([.)]|[.!?]["”])$/); // a quotation that ends the sentence carries its stop inside, as American English writes it
    const compiled = compileDocument(outcome.document);
    expect(compiled.ok, JSON.stringify(compiled.findings.filter((finding) => finding.severity === "error"))).toBe(true);
  });
});

describe("a rename that moves the tools says so", () => {
  it("rename-field: the acts that ask for it, and the derived edit", () => {
    const outcome = editDocument(vendors, [{ op: "rename-field", kind: "vendor", field: "quote", to: "price" }]);
    if (!outcome.ok) throw new Error("refused");
    const said = outcome.said.join(" ");
    expect(said).toMatch(/The tools an agent is offered change: .*set-quote is now set-price/);
    expect(said).toMatch(/edit-vendor asks for price where it asked for quote/);
    expect(outcome.document.acts?.["set-price"]).toBeDefined();
  });

  it("rename-kind: the acts named for it, and the derived edit and remove — with their grants", () => {
    const outcome = editDocument(vendors, [{ op: "rename-kind", kind: "vendor", to: "supplier" }]);
    if (!outcome.ok) throw new Error("refused");
    const said = outcome.said.join(" ");
    for (const moved of ["add-vendor is now add-supplier", "edit-vendor is now edit-supplier", "remove-vendor is now remove-supplier"]) expect(said).toContain(moved);
  });

  it("an edit that moves no tool says nothing about tools", () => {
    const outcome = editDocument(vendors, [{ op: "set-describe", kind: "vendor", describe: "{status}" }]);
    if (!outcome.ok) throw new Error("refused");
    expect(outcome.said.join(" ")).not.toMatch(/tools/);
  });
});

/*
 * WHAT GOES WITH A KIND OR A FIELD IS NAMED AS A PERSON READS IT. A kind
 * removed said "so are act draw" — the act's id, under a plural verb for
 * one thing — where removing the act itself says "The act "Draw a match"
 * is removed". An act or a rule that goes with something is said by its
 * title, as everywhere else.
 */
describe("what goes with a removed kind or field is named by its title", () => {
  const santa = readDocument(JSON.parse(readFileSync(new URL("./fixtures/secret-santa.gdd.json", import.meta.url), "utf8"))).document!;

  it("a kind removed names the act that goes with it by its title", () => {
    const outcome = editDocument(santa, [{ op: "remove-kind", kind: "match" }]);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
    expect(outcome.said).toEqual(['The match kind is removed, and every match with it; so is the act "Draw a match".']);
  });

  it("a field removed names the acts and rules that go with it by their titles", () => {
    const outcome = editDocument(vendors, [{ op: "remove-field", kind: "vendor", field: "quote" }]);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
    const [said] = outcome.said;
    expect(said).toContain('the act "Set the quote"');
    expect(said).toContain('the rule "A booked vendor has a quote"');
    expect(said).not.toMatch(/\bact set-quote\b|\brule booked-needs-quote\b/);
  });
});
