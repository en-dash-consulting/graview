import { NAV_PART_WORDS, NAV_PARTS, NAV_STYLES } from "./nav.js";

/*
 * WHAT AN APP'S NAV SAYS THAT IS NOT THERE (Graview HQ feature:f-nav-styles-declared):
 * a style that is not one of the three, a part to leave out that the nav
 * does not draw, and a side nav that would leave out the views it lists.
 * The checker's and the edit's (`set-nav`), on no page.
 */

export interface NavFinding {
  readonly severity: "error";
  readonly code: "nav-not-an-object" | "nav-style-unknown" | "nav-omit-unknown" | "nav-omit-not-a-list" | "nav-side-omits-places";
  readonly path: string;
  readonly message: string;
  readonly fix: string;
}

const listed = (words: readonly string[]): string => words.map((word) => `"${word}"`).join(", ");

/** What `pages.nav` names that is not there, each said in a sentence with its fix. */
export function navFindings(nav: unknown, at = "pages.nav"): readonly NavFinding[] {
  if (nav === undefined) return [];
  if (typeof nav !== "object" || nav === null || Array.isArray(nav)) {
    return [{ severity: "error", code: "nav-not-an-object", path: at, message: `${at} is ${JSON.stringify(nav)}, which does not say how the nav is drawn.`, fix: `Write { "style": "bar" | "pill" | "side", "omit": [...] }, or take it away for the bar.` }];
  }
  const { style, omit } = nav as { style?: unknown; omit?: unknown };
  const findings: NavFinding[] = [];
  if (style !== undefined && !(NAV_STYLES as readonly unknown[]).includes(style)) {
    findings.push({ severity: "error", code: "nav-style-unknown", path: `${at}.style`, message: `${at}.style is ${JSON.stringify(style)}, which is not a way the nav is drawn.`, fix: `Say one of ${listed(NAV_STYLES)}: the full-width bar, a pill that ends before the menu, or a side nav listing the app's views.` });
  }
  if (omit !== undefined && !Array.isArray(omit)) {
    findings.push({ severity: "error", code: "nav-omit-not-a-list", path: `${at}.omit`, message: `${at}.omit is ${JSON.stringify(omit)}, which is not a list of the nav's parts.`, fix: `Write a list of the parts to leave out, from ${listed(NAV_PARTS)}.` });
    return findings;
  }
  for (const [index, part] of ((omit as readonly unknown[] | undefined) ?? []).entries()) {
    if (!(NAV_PARTS as readonly unknown[]).includes(part)) {
      findings.push({
        severity: "error",
        code: "nav-omit-unknown",
        path: `${at}.omit.${index}`,
        message: `${at}.omit names ${JSON.stringify(part)}, which is not a part the nav draws, so there is nothing to leave out.`,
        fix: `Name one of ${NAV_PARTS.map((one) => `"${one}" (${NAV_PART_WORDS[one]})`).join(", ")}. The menu is never left out.`,
      });
    } else if (part === "places" && style === "side") {
      findings.push({ severity: "error", code: "nav-side-omits-places", path: `${at}.omit.${index}`, message: `${at} is a side nav, which is the app's places listed down the page, and leaves out "places".`, fix: `Take "places" out of omit, or draw the nav as a "bar" or a "pill".` });
    }
  }
  return findings;
}

const STYLE_WORDS: Readonly<Record<string, string>> = {
  bar: "the full-width bar",
  pill: "a pill that ends before the menu",
  side: "a side nav listing the app's views",
};

type NavSaid = { readonly style?: unknown; readonly omit?: unknown } | undefined;
const partsOf = (nav: NavSaid): readonly string[] => (Array.isArray(nav?.omit) ? (nav.omit as unknown[]).filter((one): one is string => typeof one === "string") : []);
const styleOf = (nav: NavSaid): string => (typeof nav?.style === "string" ? nav.style : "bar");

/** What changed of the nav, in sentences: `set-nav`'s, and `diffDocuments`' for the same change. */
export function navSentences(before: unknown, after: unknown): string[] {
  const was = (typeof before === "object" && before !== null ? before : undefined) as NavSaid;
  const now = (typeof after === "object" && after !== null ? after : undefined) as NavSaid;
  const out: string[] = [];
  if (styleOf(was) !== styleOf(now)) out.push(`The nav is drawn as ${STYLE_WORDS[styleOf(now)] ?? `"${styleOf(now)}"`}; on a phone it is the pill.`);
  const left = partsOf(was);
  const leaves = partsOf(now);
  const newly = leaves.filter((part) => !left.includes(part));
  const back = left.filter((part) => !leaves.includes(part));
  if (newly.length > 0) out.push(`The nav leaves out ${newly.join(", ")}.`);
  if (back.length > 0) out.push(leaves.length === 0 ? "The nav draws every part again." : `The nav draws ${back.join(", ")} again.`);
  return out;
}
