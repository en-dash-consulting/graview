import type { GraviewDocument } from "@graview/core/document";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { createStudio } from "../../src/index.js";
import { template } from "./templates.js";

/*
 * THE STUDIO JUDGES A CHANGE WITH THE FONTS ITS HOST SERVES (Graview HQ
 * feature:f-studio-takes-host-fonts). A brand naming a face the host serves
 * itself compiles when the host says so (`CompileOptions.fonts`), but the
 * studio compiled every change without being told, so the web builder
 * refused a change a chat took. Handed `fonts`, the studio's every verdict
 * takes the face; unsaid, the face is refused as `brand-font`, as before.
 */

const SERVED = "Acme Served Grotesk";
const document: GraviewDocument = { ...template("vendor-shortlist"), brand: { accent: "#a8456a", typography: { display: SERVED } } } as GraviewDocument;
const add = { name: "add-kind", args: { label: "venue", plural: "venues" } } as const;

function opened(options: { readonly fonts?: readonly string[] }) {
  const compiled = compileDocument(document, { fonts: [SERVED] });
  if (!compiled.ok) throw new Error(`the fixture must compile with its host's fonts: ${JSON.stringify(compiled.findings)}`);
  const studio = createStudio(compiled.app, { document, ...options });
  studio.store.apply(add as never);
  return studio;
}

const brandFont = (findings: readonly { readonly code: string; readonly severity: string }[]) => findings.filter((one) => one.code === "brand-font" && one.severity === "error");

describe("a change in the studio to an app whose brand names a face its host serves", () => {
  it("is accepted when the host hands the studio its fonts", () => {
    const studio = opened({ fonts: [SERVED] });
    expect(brandFont(studio.check().findings)).toEqual([]);
    const would = studio.would({ name: "add-kind", args: { label: "caterer", plural: "caterers" } } as never);
    if (!would.ok) throw new Error(would.reason);
    expect(brandFont(would.check.findings)).toEqual([]);
    const applied = studio.apply();
    if (!applied.ok) throw new Error(`refused: ${JSON.stringify(applied.check.findings.filter((one) => one.severity === "error"))}`);
    expect(applied.document?.brand?.typography).toEqual({ display: SERVED });
  });

  it("is refused with brand-font when the host says nothing of the face", () => {
    const studio = opened({});
    expect(brandFont(studio.check().findings)).toHaveLength(1);
    expect(studio.apply().ok).toBe(false);
  });
});
