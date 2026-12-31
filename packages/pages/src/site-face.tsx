import { layer, siteFaceFor, type AnySchema, type SiteDeclaration, type SiteFace } from "@graview/core";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import type { ReportLink } from "./report-link.js";
import type { PageContext } from "./page-context.js";
import { createPageRegistry, type PageRegistry, type ShellComponent } from "./registry.js";
import type { FaceControl } from "./face-placed.js";

/**
 * A SITE'S VISITOR, DRAWN THE DESIGN ALONE (Graview HQ
 * feature:f-site-starter-and-site-mode).
 *
 * An app whose pages declare `site` (or whose host hands `PagesApp` one)
 * draws a visitor no bar, no Find, no way back and no trail, and routes
 * them only the home and the app's own routes: the registry
 * the routes read goes without all four, the app's own shell (or a plain
 * `main` where it has none) owning the window. The city under the pages,
 * the quick ask, the agent's seat and the studio are a member's, and are
 * not handed to a visitor's face. The theme's stylesheet is the host's to
 * leave off (`siteFaceFor(…).themed`); the face draws none of its own.
 * A member is drawn the app as it always was.
 */
/** How a seat is drawn a site, as `@graview/core` says it: re-exported here, so a page that draws `PagesApp` reads it from the face it already imports. */
export { siteFaceFor };

export function siteFaceOf<S extends AnySchema>(context: PageContext<S>, site: SiteDeclaration | false | undefined): SiteFace {
  if (site === false) return siteFaceFor(undefined, context.principal);
  return siteFaceFor(context.app?.pages ?? context.views?.arrangement?.(), context.principal, site);
}

/**
 * WHAT A VISITOR'S PAGE IS HANDED: named one by one, so whatever a host puts
 * on one context for everybody — the AI and its doors, the people and who is
 * here, a member's kept views, exports, subscriptions, files, history, the
 * seat and the studio — reaches only a member's. The store, the seat, the
 * app, its words and its look, a visitor's forms and the sign-in are all a
 * design draws with.
 */
const VISITOR_HANDED = [
  "store", "principal", "brand", "locale", "timeZone", "inBox", "panel", "sceneRules", "invariantContext", "remembers", "embedded", "framed",
  "barAbove", "titleLevel", "views", "settings", "displayOptions", "signature", "viewerState", "reel", "forms", "assetsAt", "resolveApp",
  "linkedRecords", "app", "signIn", "support", "reportLink",
] as const satisfies readonly (keyof PageContext<AnySchema>)[];

/** A visitor's context: only what `VISITOR_HANDED` names, with no city under the page and no quick ask. */
export function visitorContext<S extends AnySchema>(context: PageContext<S>): PageContext<S> {
  const handed = Object.fromEntries(VISITOR_HANDED.flatMap((key) => (context[key] === undefined ? [] : [[key, context[key]]])));
  return { ...handed, sceneUnderPages: false, quickAsk: false } as PageContext<S>;
}

/** The registries `visitorRegistry` made: a visitor's routes are the home and the app's own, and every other address lands home. */
const VISITORS = new WeakSet<object>();
export const isVisitorRegistry = (registry: object | undefined): boolean => registry !== undefined && VISITORS.has(registry);

/** The window a visitor's page owns where the app has no shell of its own: the one landmark, and the mark where the site asks for one. */
function bareShell<S extends AnySchema>(Own: ShellComponent<S> | undefined, mark: SiteFace["mark"]): ShellComponent<S> {
  return function SiteShell({ context, children }: { readonly context: PageContext<S>; readonly children: ReactNode }) {
    return (
      <>
        {Own ? (
          <Own context={context}>{children}</Own>
        ) : (
          <main data-graview-site="visitor" style={{ display: "block", minHeight: "100vh" }}>
            {children}
          </main>
        )}
        {context.reportLink ? <ReportFoot link={context.reportLink} /> : null}
        {mark ? <SiteMark href={mark.href} name={context.brand?.name} /> : null}
      </>
    );
  };
}

/**
 * THE HOST'S "REPORT THIS APP" AT A VISITOR'S FOOT (Graview HQ
 * feature:f-report-this-app-hook): a visitor has no menu to find it in, so
 * the one link the host hands is drawn small under the design, in the
 * page's flow, to the page the visitor is on.
 */
function ReportFoot({ link }: { readonly link: ReportLink }) {
  const { pathname, search } = useLocation();
  return (
    <footer className="gv-report" data-graview-report="" style={{ padding: "16px 20px 24px", textAlign: "center", font: "0.75rem/1.4 system-ui, sans-serif" }}>
      <a href={link.href(`${pathname}${search}`)} style={{ color: "inherit", opacity: 0.72 }}>
        {link.label}
      </a>
    </footer>
  );
}

/**
 * THE ONE SMALL MARK at a visitor's corner, where the site asks for it: a
 * link to the members' desk, small and quiet, standing over the design
 * rather than in its flow.
 */
function SiteMark({ href, name }: { readonly href: string; readonly name: string | undefined }) {
  return (
    <a
      href={href}
      data-graview-site-mark=""
      aria-label={name ? `${name}: the desk` : "The desk"}
      style={{ position: "fixed", right: 12, bottom: 12, zIndex: layer("rail"), padding: "6px 10px", borderRadius: 999, font: "600 12px/1.2 system-ui, sans-serif", color: "#1b1b1b", background: "rgba(255,255,255,.86)", boxShadow: "0 1px 4px rgba(0,0,0,.18)", textDecoration: "none" }}
    >
      Desk
    </a>
  );
}

/**
 * The registry a visitor's routes read: the app's own, going without the
 * bar, Find, the way back and the trail, its shell (or a bare one) owning
 * the window.
 */
export function visitorRegistry<S extends AnySchema, P>(registry: PageRegistry<S, P> | undefined, schema: S, face: SiteFace): PageRegistry<S, P> {
  const base = registry ?? createPageRegistry<S, P>(schema);
  const Own = base.lookupSurface("shell") as unknown as ShellComponent<S> | undefined;
  const Shell = bareShell(Own, face.mark);
  const without: ReadonlySet<FaceControl> = new Set<FaceControl>([...base.without(), ...face.without]);
  const made: PageRegistry<S, P> = {
    ...base,
    lookupSurface: (surface) => (surface === "shell" ? (Shell as unknown as P) : base.lookupSurface(surface)),
    without: () => without,
  };
  VISITORS.add(made);
  return made;
}

