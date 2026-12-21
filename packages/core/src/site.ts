import { actingAs, isLinkVisitor, isVisitorSeat } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";

/**
 * A SITE (Graview HQ feature:f-site-starter-and-site-mode): an app whose
 * home is a public website. Its visitors get the app's own design and
 * nothing of the app around it — no bar, no Find, no way back, no trail,
 * and no theme stylesheet over the design's own — while its members keep
 * every one of them.
 *
 *   pages: { site: { desk: "/desk", mark: true } }
 *
 * Declared once, read by whoever draws the app: `PagesApp` reads it to draw
 * a visitor's face, and a host that serves the page reads it the same way
 * (`siteFaceFor`), to leave the bar and the theme's stylesheet off for a
 * visitor and keep them for a member.
 */
export interface SiteDeclaration {
  /**
   * THE ROLES THAT KEEP THE APP'S OWN FACE: a seat holding one of them is
   * a member, and sees the bar, Find, the way back and the trail as on any
   * app. Unsaid, a member is a seat holding any role but `visitor`.
   */
  readonly members?: readonly string[];
  /**
   * WHERE THE MEMBERS' DESK IS, as an address on the app's own site
   * ("/desk"): the derived pages over the same store. The corner mark links
   * there.
   */
  readonly desk?: string;
  /** One small mark at a corner of a visitor's page, linking to the desk. No mark when unsaid. */
  readonly mark?: boolean;
  /**
   * `true`: a visitor's page carries the app's theme stylesheet too. Unsaid,
   * it does not: the design's stylesheet and the theme's would share one
   * document, and the design's own is the one a visitor came for.
   */
  readonly theme?: boolean;
}

/** The face's own controls a visitor's page goes without. */
export const SITE_VISITOR_WITHOUT = ["bar", "find", "undo", "trail"] as const;
export type SiteVisitorWithout = (typeof SITE_VISITOR_WITHOUT)[number];

/** How one seat is drawn the app: a site's visitor, or the app's own face. */
export interface SiteFace {
  /** Whether the app declares itself a site at all. */
  readonly site: boolean;
  /** Whether this seat is a visitor of the site: drawn the design alone. Never true where `site` is false. */
  readonly visitor: boolean;
  /** The face's own controls this seat's page goes without: every one of `SITE_VISITOR_WITHOUT` for a visitor, none for a member. */
  readonly without: readonly SiteVisitorWithout[];
  /** Whether this seat's page carries the app's theme stylesheet: false only for a site's visitor, unless the site says `theme: true`. */
  readonly themed: boolean;
  /** The corner mark a visitor's page draws, where the site asks for one and says where its desk is. */
  readonly mark?: { readonly href: string };
  /** The members' desk, where the site says one. */
  readonly desk?: string;
}

/** The site an app's pages declare, read loosely: what is not one is no site. */
export function siteOf(pages: { readonly site?: unknown } | undefined): SiteDeclaration | undefined {
  const said: unknown = pages?.site;
  if (typeof said !== "object" || said === null || Array.isArray(said)) return undefined;
  const { members, desk, mark, theme } = said as Record<string, unknown>;
  return {
    ...(Array.isArray(members) ? { members: members.filter((role): role is string => typeof role === "string") } : {}),
    ...(typeof desk === "string" && desk.startsWith("/") ? { desk } : {}),
    ...(mark === true ? { mark: true } : {}),
    ...(theme === true ? { theme: true } : {}),
  };
}

/**
 * WHETHER A SEAT IS A MEMBER OF A SITE. Nobody signed in, the one seat a
 * host serves every signed-out visitor as (`shared`), and a visitor are
 * never members. The system is. Anybody else is one where they hold a role
 * the site names in `members`, or, where it names none, any role but
 * `visitor`. An agent is a member as the person it acts for is.
 */
export function isSiteMember(site: SiteDeclaration, principal: Principal | undefined): boolean {
  if (!principal) return false;
  if (principal.kind === "system") return true;
  // Somebody who never joined (shared, a `visitor`, or an agent for one), or a person on a shared link who is no member: the design alone.
  if (isVisitorSeat(principal) || isLinkVisitor(principal) || principal.shared === true || principal.kind === "visitor") return false;
  // An agent is judged by the roles it holds for the person it acts for (`actingAs`), never by theirs alone.
  const roles = actingAs(principal).roles ?? [];
  return site.members !== undefined ? roles.some((role) => site.members!.includes(role)) : roles.some((role) => role !== "visitor");
}

/** How a seat is drawn an app whose pages declare (or do not declare) a site: what `PagesApp` and a host serving the page both read. */
export function siteFaceFor(pages: { readonly site?: unknown } | undefined, principal: Principal | undefined, declared?: SiteDeclaration): SiteFace {
  const site = declared ?? siteOf(pages);
  if (!site) return { site: false, visitor: false, without: [], themed: true };
  const desk = site.desk !== undefined ? { desk: site.desk } : {};
  if (isSiteMember(site, principal)) return { site: true, visitor: false, without: [], themed: true, ...desk };
  return {
    site: true,
    visitor: true,
    without: SITE_VISITOR_WITHOUT,
    themed: site.theme === true,
    ...(site.mark && site.desk !== undefined ? { mark: { href: site.desk } } : {}),
    ...desk,
  };
}
