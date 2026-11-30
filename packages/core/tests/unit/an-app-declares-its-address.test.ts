import { describe, expect, it } from "vitest";
import { addressPart, formatAppAddress, isDeclaredAddress, normalizeAppAddress, parseAppAddress } from "../../src/app-address.js";
import { checkApp, compileDocument, describeApp } from "../../src/check.js";
import { compileDocumentWithoutCheck } from "../../src/document/compile.js";
import { toDocument } from "../../src/document/to-document.js";
import { LINKED_TARGET, parseLinkedTarget } from "../../src/schema/linked.js";
import type { AnySchema, GraviewApp } from "../../src/index.js";

/*
 * AN APP DECLARES ITS ADDRESS (FR-243, Graview HQ
 * feature:f-app-declares-its-address): `@<space>/<app>` in its own files,
 * judged by `graview check` (`address-*`) and said by `graview describe`.
 * A claim the host may override; nothing here routes by it.
 */

/** A price list whose quotes link a product: here, and in another app. */
const pricing = (address?: unknown, to = "@neumo/catalog/product") => ({
  format: "graview-document",
  formatVersion: 1,
  name: "Pricing",
  ...(address !== undefined ? { address } : {}),
  kinds: {
    product: { label: "{name}", fields: { name: { type: "string", required: true } } },
    quote: {
      label: "{name}",
      fields: { name: { type: "string", required: true } },
      edges: { forProduct: { to: [to], cardinality: "one" } },
    },
  },
  acts: { "add-product": { title: "Add a product", creates: "product" }, "add-quote": { title: "Add a quote", creates: "quote" } },
});

/** The same app as TypeScript declares it: compiled, then held apart from the document it came from. */
function declared(address?: string, to?: string): GraviewApp<AnySchema> {
  const compiled = compileDocumentWithoutCheck(pricing(undefined, to));
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const { address: _none, ...app } = compiled.app as GraviewApp<AnySchema>;
  return { ...app, ...(address !== undefined ? { address } : {}) };
}

const codes = (findings: readonly { readonly code: string }[]) => findings.map((f) => f.code).filter((code) => code.includes("address-"));

describe("an app's address", () => {
  it("is read, written and tidied the same way by every host", () => {
    expect(parseAppAddress("@neumo/pricing")).toEqual({ kind: "declared", space: "neumo", app: "pricing" });
    expect(formatAppAddress({ space: "neumo", app: "pricing" })).toBe("@neumo/pricing");
    for (const wrong of ["neumo/pricing", "@Neumo/pricing", "@neumo/pricing/quote", "@-neumo/pricing", "@neumo/pricing-", "@neumo/", `@${"a".repeat(41)}/b`, 7]) expect(isDeclaredAddress(wrong), String(wrong)).toBe(false);
    expect(isDeclaredAddress(`@${"a".repeat(40)}/b-2`)).toBe(true);
    expect(normalizeAppAddress("@Neumo/Pricing Tool")).toBe("@neumo/pricing-tool");
    expect(normalizeAppAddress("neumo/Café")).toBe("@neumo/cafe");
    expect(normalizeAppAddress("@neumo/pricing")).toBe("@neumo/pricing");
    expect(normalizeAppAddress("pricing")).toBeUndefined();
    expect(normalizeAppAddress("@!!/pricing")).toBeUndefined();
    expect(addressPart("  Field Notes!  ")).toBe("field-notes");
    expect(addressPart("x".repeat(39) + " y")).toBe("x".repeat(39));
  });

  it("every address an app may declare is a target LINKED_TARGET accepts", () => {
    const parts = ["a", "0", "neumo", "en-dash", "a1-b2", "x".repeat(40), "9-lives", "a--b"];
    for (const space of parts) {
      for (const app of parts) {
        const address = formatAppAddress({ space, app });
        expect(isDeclaredAddress(address), address).toBe(true);
        for (const kind of ["quote", "work-order"]) {
          expect(LINKED_TARGET.test(`${address}/${kind}`), `${address}/${kind}`).toBe(true);
          expect(parseLinkedTarget(`${address}/${kind}`)).toEqual({ address, kind });
        }
      }
    }
  });

  it("an address that is not @<space>/<app> is refused by graview check with the address it should be", () => {
    const typed = checkApp(declared("@Neumo/Pricing Tool"));
    const shape = typed.findings.find((f) => f.code === "address-shape");
    expect(typed.ok).toBe(false);
    expect(shape).toMatchObject({ severity: "error", where: "defineApp(…).address", fix: 'address: "@neumo/pricing-tool"' });
    expect(shape?.message).toContain('try "@neumo/pricing-tool"');

    const document = compileDocument(pricing("@Neumo/Pricing Tool"));
    expect(document.ok).toBe(false);
    expect(document.findings.find((f) => f.code === "address-shape")).toMatchObject({ severity: "error", path: "address" });
    expect(document.findings.find((f) => f.code === "address-shape")?.message).toContain('try "@neumo/pricing-tool"');

    // One that cannot be tidied says how an address is written.
    expect(checkApp(declared("pricing")).findings.find((f) => f.code === "address-shape")?.fix).toContain('like "@neumo/pricing"');
  });

  it("says the address is the one the app claims, which a host may give another", () => {
    const shape = checkApp(declared("@Neumo/Pricing")).findings.find((f) => f.code === "address-shape");
    expect(shape?.message).toContain("this app claims");
    expect(shape?.message).toContain("A host may still give the app an address of its own");
  });

  it("a relation naming the app's own address is a warning that names the local kind", () => {
    const typed = checkApp(declared("@neumo/pricing", "@neumo/pricing/product"));
    const self = typed.findings.find((f) => f.code === "address-self");
    expect(self).toMatchObject({ severity: "warning", where: 'defineNode("quote").fields.forProduct' });
    expect(self?.message).toBe('Relation quote.forProduct names "@neumo/pricing/product", which is this app; name "product" instead.');

    const document = compileDocument(pricing("@neumo/pricing", "@neumo/pricing/product"));
    expect(document.findings.find((f) => f.code === "address-self")).toMatchObject({ severity: "warning", path: "kinds.quote.edges.forProduct.to" });
    // In another case it is still this app; and a kind this app lacks is said to be lacking.
    expect(checkApp(declared("@neumo/pricing", "@Neumo/Pricing/product")).findings.find((f) => f.code === "address-self")?.message).toBe('Relation quote.forProduct names "@Neumo/Pricing/product", which is this app; name "product" instead.');
    expect(checkApp(declared("@neumo/pricing", "@neumo/pricing/invoice")).findings.find((f) => f.code === "address-self")?.message).toBe('Relation quote.forProduct names "@neumo/pricing/invoice", which is this app; name "invoice" instead, which this app does not declare yet.');
    // Another app's kind is no finding.
    expect(codes(checkApp(declared("@neumo/pricing")).findings)).toEqual([]);
  });

  it("an app that declares no address checks exactly as it did", () => {
    const none = checkApp(declared());
    expect(codes(none.findings)).toEqual([]);
    expect(checkApp(declared("@neumo/pricing")).findings).toEqual(none.findings);
    const document = compileDocument(pricing());
    const claimed = compileDocument(pricing("@neumo/pricing"));
    expect(document.ok && claimed.ok).toBe(true);
    expect(claimed.findings).toEqual(document.findings);
    // And is said as it was: the address only beside the name.
    expect(describeApp(declared("@neumo/pricing"))).toBe(describeApp(declared()).replace(/^Pricing /, "Pricing (@neumo/pricing) "));
  });

  it("is kept by a document's compile and written back by toDocument", () => {
    const compiled = compileDocument(pricing("@neumo/pricing"));
    if (!compiled.ok) throw new Error("compiles");
    expect((compiled.app as GraviewApp).address).toBe("@neumo/pricing");
    expect(toDocument(compiled.app as GraviewApp).document.address).toBe("@neumo/pricing");
    // A page draws an app whatever it claims: the compile without the checker does not refuse one.
    expect(compileDocumentWithoutCheck(pricing("@Neumo/Pricing Tool")).ok).toBe(true);
  });

  it("is what graview describe leads with", () => {
    expect(describeApp(declared("@neumo/pricing")).split("\n")[0]).toMatch(/^Pricing \(@neumo\/pricing\) — 2 kinds/);
  });
});
