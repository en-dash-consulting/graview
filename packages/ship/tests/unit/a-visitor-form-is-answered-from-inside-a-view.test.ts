import { createMemoryAdapter } from "@graview/core";
import { describe, expect, it } from "vitest";
import { remoteForms } from "../../src/browser.js";
import { createStoreHandler, SEAT_HEADERS } from "../../src/runtime.js";
import { fairApp, fairSeed } from "../../../../scripts/fixtures/fair-app.js";

/**
 * A VISITOR'S ANSWER SENT FROM INSIDE A VIEW (HQ
 * feature:f-frame-view-window-open-form-file) goes to a served store as its
 * form's own page sends one: a visitor made for it, the form's own fields,
 * the host's limits; and nothing of the record, nor of anybody else's,
 * comes back.
 */
const passing = { "content-type": "application/json", [SEAT_HEADERS.seat]: "visitor", [SEAT_HEADERS.kind]: "visitor", [SEAT_HEADERS.roles]: "visitor" };
const serving = async (more: object = {}) => {
  const handler = await createStoreHandler({ app: fairApp as never, adapter: createMemoryAdapter(), seed: fairSeed as never, trustSeatHeaders: true, forms: true, ...more });
  const forms = remoteForms({ url: "https://fair.example", headers: passing, fetch: ((at: string, init: RequestInit) => handler.handle(new Request(at, init))) as typeof fetch });
  return { handler, forms, answers: () => handler.store.graph.nodesOfKind("coming" as never) as unknown as { label: string }[] };
};

describe("a visitor form sent from a view over a served store", () => {
  it("makes its record as a visitor made for the answer, and is told what the form's page says", async () => {
    const { handler, forms, answers } = await serving();
    expect(await forms.submit!("coming", { label: "Ada Byron", people: "2" }, { view: "home" })).toEqual({ ok: true, said: "Received — thank you.", next: "The gate opens at ten." });
    expect(answers().map((one) => one.label)).toContain("Ada Byron");
    const author = handler.store.log.all().at(-1)!.author;
    expect(author).toMatchObject({ kind: "visitor", name: "a visitor via the Are you coming? form" });
    expect(author.id).toMatch(/^form:/);
  });

  it("refuses a field the form does not ask for, a form there is none of, and an answer the act does not take, in a sentence", async () => {
    const { forms, answers } = await serving();
    expect(await forms.submit!("coming", { label: "Ada", people: 2, seatedBy: "Omar" }, { view: "home" })).toEqual({ ok: false, sentence: "“Are you coming?” does not ask for “seatedBy”." });
    expect(await forms.submit!("constructor", {}, { view: "home" })).toEqual({ ok: false, sentence: "This form is not open here." });
    expect(await forms.submit!("coming", { label: "Ada", people: 99 }, { view: "home" })).toMatchObject({ ok: false, sentence: expect.stringContaining("was not made") });
    expect(await forms.submit!("coming", { label: "x".repeat(200_000), people: 1 }, { view: "home" })).toMatchObject({ ok: false });
    expect(answers()).toHaveLength(1);
  });

  it("is held to the host's own limit, as a change is", async () => {
    const asked: string[] = [];
    const { forms, answers } = await serving({ limit: ({ seat }: { seat: { kind: string } }) => (asked.push(seat.kind), { retryAfter: 30 }) });
    expect(await forms.submit!("coming", { label: "Ada", people: 2 }, { view: "home" })).toEqual({ ok: false, sentence: "Too many answers at once. Try again in a moment." });
    expect(asked).toEqual(["visitor"]);
    expect(answers()).toHaveLength(1);
  });

  it("takes none where the host has not said so, nor one the host has closed", async () => {
    const closed = await serving({ forms: undefined });
    expect(await closed.forms.submit!("coming", { label: "Ada", people: 2 }, { view: "home" })).toEqual({ ok: false, sentence: "This form is not open here." });
    expect(await (await closed.handler.handle(new Request("https://fair.example/graview/forms", { headers: passing }))).json()).toEqual({ forms: [] });
    const asked: unknown[] = [];
    const says = await serving({ forms: (form: string, asker: { kind: string }) => (asked.push([form, asker.kind]), false) });
    expect(await says.forms.submit!("coming", { label: "Ada", people: 2 }, { view: "home" })).toMatchObject({ ok: false });
    expect(asked).toEqual([["coming", "visitor"]]);
    expect([...closed.answers(), ...says.answers()]).toHaveLength(2);
  });

  it("is told to wait where the host has had too many from whoever is asking", async () => {
    const { forms, answers } = await serving({ forms: () => ({ retryAfter: 60 }) });
    expect(await forms.submit!("coming", { label: "Ada", people: 2 }, { view: "home" })).toEqual({ ok: false, sentence: "Too many answers at once. Try again in a moment." });
    expect(answers()).toHaveLength(1);
  });

  it("answers nobody the host does not seat", async () => {
    const handler = await createStoreHandler({ app: fairApp as never, adapter: createMemoryAdapter(), seed: fairSeed as never });
    const answer = await handler.handle(new Request("https://fair.example/graview/forms/coming", { method: "POST", body: JSON.stringify({ values: { label: "Ada", people: 1 } }) }));
    expect(answer.status).toBe(401);
  });
});
