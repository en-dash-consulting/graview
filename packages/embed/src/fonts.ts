import { DOCUMENT_FONTS, GRAVIEW_FACE, isSystemFamily, type Brand } from "@graview/core";

/**
 * The families a brand names, in the order it names them — the first family
 * of each stack, which is the one that has to be fetched, then the web fonts
 * it lends its views by family alone. `ui-sans-serif`
 * and friends are the browser's own and are left out.
 */
export function familiesOf(brand: Brand | undefined): readonly string[] {
  const stacks = [brand?.typography?.body, brand?.typography?.display, brand?.typography?.mono];
  const out: string[] = [];
  for (const stack of stacks) {
    const first = stack?.split(",")[0]?.trim().replace(/^["']|["']$/g, "");
    // A face the reader's system has (Georgia, Menlo, a `system-serif` stack) is never fetched (FR-124).
    if (!first || isSystemFamily(first)) continue;
    // Nor the framework's own face: Montserrat is named by `TYPOGRAPHY`, and the host loads it (`@graview/primitives/montserrat.css`) or the system sans stands in.
    if (first.toLowerCase() === GRAVIEW_FACE.toLowerCase()) continue;
    if (!out.includes(first)) out.push(first);
  }
  /*
   * And the faces it lends its views by family alone (HQ f-view-brand-fonts):
   * web fonts the host serves, loaded into the page as the brand's own are,
   * so a view's stylesheet names them as it names any face. A face lent with
   * its own file (src) is the view's host's to load, and a web font the host
   * serves beyond the list (or Montserrat) the host's own.
   */
  for (const font of brand?.views?.fonts ?? []) {
    if (font.src !== undefined) continue;
    // Only the web fonts on the list, by the list's spelling: one the host serves itself is the host's to load.
    const listed = DOCUMENT_FONTS.find((one) => one.toLowerCase() === font.family.toLowerCase());
    if (listed && !out.some((one) => one.toLowerCase() === listed.toLowerCase())) out.push(listed);
  }
  return out;
}

/** A Google Fonts stylesheet URL for those families, or null when there is nothing to fetch. */
export function fontsLink(brand: Brand | undefined): string | null {
  const families = familiesOf(brand);
  if (families.length === 0) return null;
  const query = families.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}
