import type { GraviewTemplate } from "../document/graview-template.js";
import { siteOf } from "../site.js";
import type { Ids } from "./names.js";

/*
 * A SITE, SCAFFOLDED (Graview HQ feature:f-site-starter-and-site-mode).
 *
 * A template whose document declares `pages.site` is a public website kept
 * as an app: `graview create --template site`. Its project opens one store
 * and draws it twice by address — the design at `/` to a visitor, with no
 * bar and no theme stylesheet, and the derived pages at the desk to the
 * role that keeps the site, with the theme, the seat and the studio. As
 * scaffolded it is a preview in one browser: the store is the browser's,
 * and who is looking is said by the address, not by a sign-in. A site
 * people visit is served (`graview serve`, or a host), its store one for
 * everybody and the seat the host's. Nothing else of the project differs
 * from any template's.
 */

/** The desk and the role that keeps the site, where a template's document declares one. */
export function siteOfTemplate(template: GraviewTemplate): { readonly site?: NonNullable<Ids["site"]> } {
  const document = template.document as { readonly pages?: { readonly site?: unknown } };
  const site = siteOf(document.pages);
  if (!site) return {};
  return { site: { desk: site.desk ?? "/desk", keeper: site.members?.[0] ?? "owner" } };
}

export function siteMainTsx(ids: Ids, site: NonNullable<Ids["site"]>): string {
  return `import type { GraphSnapshot, Principal } from "@graview/core";
import { PagesApp, siteFaceFor } from "@graview/pages";
import { themeCss, type Scheme } from "@graview/primitives";
import { browserStartsFresh, createBrowserAdapter, filesAt, forgetFreshParam, openStore } from "@graview/ship/browser";
import { createRoot } from "react-dom/client";
import template from "../template.json" with { type: "json" };
import { ${ids.appVar} } from "./domain/app.js";
import { ${ids.brandVar} } from "./domain/brand.js";
import { pages } from "./ui/pages.js";
import { seat, studio } from "./ui/seat.js";
import { views } from "./ui/views.js";

/*
 * A SITE: ONE STORE, TWO FACES. The design (views/site.js) is the public
 * page at /, drawn to a visitor with no app bar, Find, way back or trail
 * and no theme stylesheet; the desk at ${site.desk} is the pages Graview
 * derives over the same store, drawn to the one who keeps the site. Which
 * face a seat gets is the declaration's \`pages.site\`, read here as any
 * host reads it (\`siteFaceFor\`, which @graview/pages hands on: a value
 * this module took from @graview/core itself would reorder the build's
 * chunks around it).
 */
const DESK = "${site.desk}";
const atDesk = window.location.pathname === DESK || window.location.pathname.startsWith(\`\${DESK}/\`);

/*
 * WHO IS LOOKING — A PREVIEW'S ANSWER. Nobody signs in here: the address
 * says it, the desk drawn as the keeper and the site as a visitor, so you
 * can see both faces in one browser. That is how the page is drawn, not who
 * may change it: a site other people visit is served by a host that signs
 * its keeper in and hands this page that person, and a member who opens /
 * is then drawn the app's face over it. The store below is this browser's
 * own, so what is changed at the desk is seen here, not by anybody else.
 */
const keeper: Principal = { kind: "human", id: "${site.keeper}", name: "The ${site.keeper}", roles: ["${site.keeper}"] };
const visitor: Principal = { kind: "visitor", id: "visitor", roles: ["visitor"] };
const principal = atDesk ? keeper : visitor;
const face = siteFaceFor(${ids.appVar}.pages, principal);

const STORED = "graview:scheme";

function initialScheme(): Scheme {
  const asked = new URLSearchParams(window.location.search).get("theme");
  if (asked === "light" || asked === "dark") return asked;
  try {
    const stored = localStorage.getItem(STORED);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // A scheme that cannot be remembered still applies for this visit.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/* The theme, on a member's page only: a visitor's carries the design's stylesheet and no other. */
const scheme = initialScheme();
if (face.themed) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(themeCss(scheme, ${ids.brandVar}));
  document.adoptedStyleSheets = [sheet];
  document.documentElement.dataset["graviewScheme"] = scheme;
}

const root = document.getElementById("root");
if (!root) throw new Error("no #root");

/*
 * THE ONE STORE. The browser adapter remembers it across both faces; the
 * template's records seed it the first time, so the page has its words and
 * its homes before anybody types one. A driven browser starts fresh unless
 * it asks to remember (\`?remember=1\`).
 */
const opened = await openStore({
  app: ${ids.appVar},
  adapter: createBrowserAdapter(),
  fresh: browserStartsFresh(),
  ...(template.seed ? { seed: template.seed as unknown as GraphSnapshot } : {}),
});
forgetFreshParam();

const devHostFiles = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ? filesAt("/__graview/files", { maxBytes: 10_000_000, kinds: ["image/*", "application/pdf"] }) : undefined;

createRoot(root).render(
  <PagesApp
    context={{
      store: opened.store,
      principal,
      brand: ${ids.brandVar},
      remembers: true,
      views: views(),
      settings: ${ids.appVar}.settings ?? [],
      app: ${ids.appVar},
      files: devHostFiles,
      // The seat and the studio are the keeper's, at the desk.
      ...(atDesk ? { seat, studio } : {}),
    }}
    registry={pages()}
    {...(atDesk ? { basename: DESK } : {})}
  />,
);

// A flag a harness can wait for, rather than a timer and a hope.
(window as unknown as Record<string, unknown>)["__graviewReady"] = { scheme, face: atDesk ? "desk" : "site" };
`;
}
