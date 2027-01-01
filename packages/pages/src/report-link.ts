import { isSiteMember, siteOf, type Principal } from "@graview/core";

/**
 * THE HOST'S "REPORT THIS APP" LINK (Graview HQ feature:f-report-this-app-hook):
 * its words, and its address for the page a reader is on — the path on
 * the routed face (`/`, `/items/i1`), which the host puts in its own
 * address with the app it names. A host puts the same link in the one
 * menu (`menu.app`) for a reader who has one; this one is drawn where a
 * reader has no menu, at the foot of a site's visitor's page and of a
 * static page, for a reader who is no member.
 */
export interface ReportLink {
  readonly label: string;
  readonly href: (path: string) => string;
}

/** Whether a reader is drawn the link: a reader who is no member of the app, as a site counts its members (`isSiteMember`). */
export const readsTheReportLink = (pages: { readonly site?: unknown } | undefined, viewer: Principal | undefined): boolean => !isSiteMember(siteOf(pages) ?? {}, viewer);

/** The link as a static page's foot says it, its words and address escaped. */
export function reportLinkHtml(link: ReportLink, path: string): string {
  return `<footer class="gv-report" data-graview-report=""><a href="${escaped(link.href(path))}">${escaped(link.label)}</a></footer>`;
}

const escaped = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
