import { describe, expect, it } from "vitest";
import { excerpt, firstSentence } from "../../src/excerpt.js";
import { madeByFor } from "../../src/made-by.js";
import { coerce } from "../../src/document/migrate.js";
import { createSchema, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";

/*
 * A LONG TEXT IS READ IN ONE PASS. A card's excerpt, a view's maker's name
 * and a kept email address are read from what people typed, up to a field's
 * 20,000 characters. Each is read in time that grows with the text, never
 * with its square: the limits below are generous, many times what a pass
 * takes on a loaded runner, and a reading that went back over the text
 * from every stop, bracket or letter took several times them.
 */
const LONG = 20_000;
const LIMIT_MS = 50;

function timed<T>(read: () => T): { readonly value: T; readonly ms: number } {
  const start = performance.now();
  const value = read();
  return { value, ms: performance.now() - start };
}

describe("a long text's start", () => {
  it("is read in one pass over thousands of abbreviations' stops", () => {
    const text = "e.g. ".repeat(LONG / 5);
    const { value, ms } = timed(() => excerpt(text));
    expect(value.endsWith("…")).toBe(true);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it("is read in one pass where its first word is the whole field", () => {
    const text = `${"x".repeat(LONG)}. y.`;
    const { value, ms } = timed(() => firstSentence(text));
    expect(value).toBe(text);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it("is read in one pass over thousands of link brackets that never close", () => {
    const { value, ms } = timed(() => excerpt("](".repeat(LONG / 2)));
    expect(value).toMatch(/^\(+…$/);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it("is read in one pass when it is cut on a long run of stops", () => {
    const { value, ms } = timed(() => excerpt(`${".".repeat(LONG)}xy`, LONG));
    expect(value).toBe(`${".".repeat(LONG)}x…`);
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it("still leaves a link's address out, and a bracket with no address in", () => {
    expect(excerpt("Read [the guide](https://graview.dev/docs) first, then [ask] (here).")).toBe("Read the guide first, then ask (here).");
    expect(excerpt("A [link](with no close and more words after it")).toBe("A link(with no close and more words after it");
  });
});

describe("a maker's name", () => {
  const gift = defineNode("gift", { label: (n: any) => n.title, fields: z.object({ title: z.string() }) } as never);
  const schema = createSchema([gift]);

  function madeBy(name: string) {
    const store = new Store<AnySchema>({ schema } as never);
    const maker: Principal = { kind: "human", id: "maker-1", name };
    store.applyPrimitives([{ op: "add-node", node: { id: "gift:kite", kind: "gift", title: "A kite" } }] as never, { author: maker } as never);
    const viewer: Principal = { kind: "human", id: "viewer-1", name: "Viewer" };
    // The store's log is read once for a seat: read it before the name is timed.
    madeByFor(store as never, viewer)({ id: "gift:kite", kind: "gift" });
    return timed(() => madeByFor(store as never, viewer)({ id: "gift:kite", kind: "gift" }));
  }

  it("is read in one pass when it is long and holds no @", () => {
    const name = "x".repeat(LONG);
    const { value, ms } = madeBy(name);
    expect(value.$by).toEqual({ name });
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it("is still never handed on when it is an email address", () => {
    expect(madeBy("ann@mail.example").value.$by).toBeUndefined();
    expect(madeBy("Ann").value.$by).toEqual({ name: "Ann" });
  });
});

describe("a text kept as an email address", () => {
  it("is read in one pass over thousands of stops after its @", () => {
    const text = `a@${".".repeat(LONG)}@`;
    const { value, ms } = timed(() => coerce(text, "text", { type: "email" } as never));
    expect(value).toBeUndefined();
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  it("still keeps an address and refuses what is not one", () => {
    const kept = (text: string) => coerce(text, "text", { type: "email" } as never);
    expect(kept("ann@mail.example")).toBe("ann@mail.example");
    expect(kept("ann@.example")).toBeUndefined();
    expect(kept("ann@.mail.example")).toBe("ann@.mail.example");
    expect(kept("ann@example.")).toBeUndefined();
    expect(kept("ann@example")).toBeUndefined();
    expect(kept("ann@@mail.example")).toBeUndefined();
  });
});
