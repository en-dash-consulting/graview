/*
 * HOW AN APP'S NAV IS DRAWN (Graview HQ feature:f-nav-styles-declared).
 *
 * Declared once, beside the rest of the arrangement:
 *
 *   pages: { nav: { style: "side", omit: ["people"] } }
 *
 * `style` is one of three: the full-width `bar` (unsaid), a `pill` that
 * ends before the one menu's control at the bar's right end, or a `side`
 * nav — a rail at the page's left that lists the app's views in order
 * (`appViews`). On a phone every style draws as the pill, and a side nav's
 * views open as a sheet from it: there is no rail on a phone.
 *
 * `omit` names parts of the nav the app leaves out, from a closed set
 * (`NAV_PARTS`); `graview check` refuses a word that is not one of them.
 * The one menu is never left out: it holds the app's search, its scheme and
 * who you are.
 *
 * This module names no checker: a page reads the nav through `navOf`.
 */

/** The ways an app's nav is drawn. */
export const NAV_STYLES = ["bar", "pill", "side"] as const;
export type NavStyle = (typeof NAV_STYLES)[number];

/** The parts of the nav an app may leave out. */
export const NAV_PARTS = ["places", "people", "inbox", "talk"] as const;
export type NavPart = (typeof NAV_PARTS)[number];

/** What each part of the nav is, said to whoever declares an omission. */
export const NAV_PART_WORDS: Readonly<Record<NavPart, string>> = {
  places: "the app's places on the bar: Home, each list and each view, and More",
  people: "who else is here, beside the tools",
  inbox: "the bell: what waits for you, what has happened, what you asked",
  talk: "Talk, the button that opens every conversation in the app",
};

/** What a declaration says of its nav (`pages.nav`). */
export interface NavDeclaration {
  readonly style?: NavStyle;
  readonly omit?: readonly NavPart[];
}

/** The nav as a face draws it: one style, and the parts left out. */
export interface Nav {
  readonly style: NavStyle;
  readonly omit: ReadonlySet<NavPart>;
}

/** The nav an app draws when it says nothing: the full-width bar, every part drawn. */
export const DEFAULT_NAV: Nav = { style: "bar", omit: new Set() };

const isStyle = (word: unknown): word is NavStyle => typeof word === "string" && (NAV_STYLES as readonly string[]).includes(word);
const isPart = (word: unknown): word is NavPart => typeof word === "string" && (NAV_PARTS as readonly string[]).includes(word);

/**
 * THE NAV AS A FACE READS IT, from the arrangement: a style it does not
 * know is the bar, and a part it does not know is drawn (the checker says
 * which, `nav-style-unknown` and `nav-omit-unknown`). A side nav lists the
 * views, so it never leaves the places out.
 */
export function navOf(pages: { readonly nav?: unknown } | undefined): Nav {
  const said: unknown = pages?.nav;
  if (typeof said !== "object" || said === null || Array.isArray(said)) return DEFAULT_NAV;
  const { style, omit } = said as { style?: unknown; omit?: unknown };
  const drawn: NavStyle = isStyle(style) ? style : "bar";
  const parts = Array.isArray(omit) ? omit.filter(isPart).filter((part) => !(drawn === "side" && part === "places")) : [];
  if (drawn === "bar" && parts.length === 0) return DEFAULT_NAV;
  return { style: drawn, omit: new Set(parts) };
}

/** The style drawn at a width: every style is the pill on a phone. */
export const navDrawnAs = (nav: Nav, phone: boolean): NavStyle => (phone ? "pill" : nav.style);
