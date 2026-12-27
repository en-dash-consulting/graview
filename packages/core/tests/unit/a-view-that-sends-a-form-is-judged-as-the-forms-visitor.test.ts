import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocumentWithoutCheck } from "../../src/document/index.js";
import { viewsPolicyBreaks, viewsRefusedByPolicy } from "../../src/revisions.js";

/*
 * A VIEW THAT SENDS A FORM IS JUDGED AS THE FORM'S VISITOR. What a view
 * calls and reads is judged as the seats it is drawn for — a visitor as the
 * seat a host serves every signed-out visitor as — and a form it sends
 * (`forms` in its manifest) as the visitor a host mints for each answer,
 * with the form's role, whoever presses.
 */

const rsvp = JSON.parse(readFileSync(new URL("../document/fixtures/rsvp.gdd.json", import.meta.url), "utf8"));
const appWith = (answerer: boolean) => {
  const document = structuredClone(rsvp);
  document.roles = ["host", "answerer"];
  document.policy.grants = [{ roles: ["host"], mutations: "*" }, ...(answerer ? [{ roles: ["answerer"], mutations: ["add-guest"] }] : [])];
  document.forms.rsvp.role = "answerer";
  const compiled = compileDocumentWithoutCheck(document);
  if (!compiled.ok) throw new Error("the rsvp document does not compile");
  return compiled.app as never;
};
const SENDS = { name: "door", title: "The door", attach: "home", cardinality: "one", forms: ["rsvp"], roles: ["visitor"] } as const;
const CALLS = { name: "desk", title: "The desk", attach: "home", cardinality: "one", acts: ["add-guest"], roles: ["visitor"] } as const;

describe("a view drawn for visitors", () => {
  it("sends a form whose visitor may run its act", () => {
    expect(viewsRefusedByPolicy(appWith(true), [SENDS as never])).toEqual([]);
  });

  it("is refused a form whose visitor may not run its act", () => {
    expect(viewsRefusedByPolicy(appWith(false), [SENDS as never]).map((one) => one.key)).toEqual(["view-form-refused:door:rsvp"]);
  });

  it("is refused an act only the form's role may run, called as itself", () => {
    expect(viewsRefusedByPolicy(appWith(true), [CALLS as never]).map((one) => one.key)).toEqual(["view-act-refused:desk:add-guest"]);
  });
});

describe("a change to the policy", () => {
  it("says the view loses a form it sends whose act the form's visitor can no longer run", () => {
    const breaks = viewsPolicyBreaks(appWith(true), appWith(false), [SENDS as never]);
    expect(breaks.views.map((one) => one.forms)).toEqual([["rsvp"]]);
    expect(breaks.said[0]).toMatch(/the form "rsvp"/);
  });
});
