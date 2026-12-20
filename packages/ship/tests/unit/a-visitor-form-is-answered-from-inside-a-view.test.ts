import { createMemoryAdapter } from "@graview/core";
import { describe, expect, it } from "vitest";
import { remoteForms } from "../../src/browser.js";
import { createStoreHandler, SEAT_HEADERS } from "../../src/runtime.js";
import { viewClaimed } from "../../src/serve.js";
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

  it("is counted as whoever sent it, by the host's limit or by the handler's own where the host has none", async () => {
    const seats: (string | undefined)[] = [];
    const counted = new Map<string, number>();
    const limited = await serving({
      limit: ({ seat }: { seat: { id?: string } }) => {
        seats.push(seat.id);
        counted.set(seat.id!, (counted.get(seat.id!) ?? 0) + 1);
        return counted.get(seat.id!)! > 3 ? { retryAfter: 2_500 } : undefined;
      },
    });
    for (let at = 0; at < 5; at += 1) await limited.forms.submit!("coming", { label: `Ada ${at}`, people: 1 }, { view: "home" });
    expect(new Set(seats)).toEqual(new Set(["visitor"]));
    expect(limited.answers()).toHaveLength(4);
    const own = await serving();
    for (let at = 0; at < 121; at += 1) await own.forms.submit!("coming", { label: `Ada ${at}`, people: 1 }, { view: "home" });
    expect(own.answers()).toHaveLength(121);
  });

  it("is told to wait as any change is: milliseconds in the body, seconds in the header", async () => {
    const post = async (more: object) => {
      const { handler } = await serving(more);
      const at = (path: string, body: object) => handler.handle(new Request(`https://fair.example${path}`, { method: "POST", headers: passing, body: JSON.stringify(body) }));
      return Promise.all([at("/graview/forms/coming", { values: { label: "Ada", people: 1 } }), at("/graview/ops", { calls: [{ name: "say-coming", args: { label: "Ada", people: 1 } }] })]);
    };
    for (const [answer, ops] of [await post({ limit: () => ({ retryAfter: 2_500 }) }), [(await post({ forms: () => ({ retryAfter: 2.5 }) }))[0], undefined]]) {
      expect([answer!.status, answer!.headers.get("retry-after")]).toEqual([429, "3"]);
      const said = await answer!.json();
      expect(said).toMatchObject({ error: expect.any(String), busy: true, retryAfter: 2_500 });
      if (ops) expect(Object.keys((await ops.json()) as object).sort()).toEqual(Object.keys(said as object).sort());
    }
  });

  it("is taken as JSON said to be JSON, and as nothing else", async () => {
    const { handler, answers } = await serving();
    const body = JSON.stringify({ values: { label: "Ada", people: 1 } });
    const post = (type?: string) => handler.handle(new Request("https://fair.example/graview/forms/coming", { method: "POST", headers: { ...passing, "content-type": type ?? "" }, body }));
    for (const type of ["text/plain", "text/plain;charset=UTF-8", "application/x-www-form-urlencoded", "application/jsonp", "text/plain; application/json", undefined]) expect((await post(type)).status).toBe(415);
    expect(answers()).toHaveLength(1);
    expect((await post("application/json; charset=utf-8")).status).toBe(200);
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
    const answer = await handler.handle(new Request("https://fair.example/graview/forms/coming", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ values: { label: "Ada", people: 1 } }) }));
    expect(answer.status).toBe(401);
  });
});

describe("what a served store keeps of where a change came through", () => {
  it.each([["by default", {}], ["asked for by name", { viaClaimed: viewClaimed }]])("is the view its page says, and no other word of the page's: %s", async (_how, asked) => {
    const { handler } = await serving(asked);
    const through = async (via: string) => {
      await handler.handle(new Request("https://fair.example/graview/ops", { method: "POST", headers: passing, body: JSON.stringify({ calls: [{ name: "say-coming", args: { label: "Ada", people: 1 } }], via }) }));
      return handler.store.log.all().at(-1)!.via;
    };
    expect(await through("view:home")).toBe("view:home");
    for (const other of ["cli", "view:", "view:Home page", "mcp:view:home"]) expect(await through(other)).toBe("api");
  });
});
