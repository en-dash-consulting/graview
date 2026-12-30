import { type Ids, escapeComment, escapeHtml, escapeJsxText, escapeString } from "./names.js";

/*
 * WHAT A NEW PROJECT DRAWS: the page, the embed, the views the app's city
 * and its pages draw with, the pages in your own words, the seat and the
 * studio on its bar, and the entry that opens the store and mounts the one
 * face.
 */

export function indexHtml(ids: Ids): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(ids.name)}</title>
<!-- No icon of its own until the face draws the brand's mark: Chrome asks for /favicon.ico before any script runs, and a 404 there is an error on the console. -->
<link rel="icon" href="data:," />
<style>
${
    ids.site
      ? `  /* A site's public page paints its own ground (views/site.js), and a
     visitor's page carries no theme; the desk's theme is injected by
     src/main.tsx. This is only the pre-paint ground. */
  html, body { margin: 0; background: #f6f2ea; color: #1d2320; }`
      : `  /* The theme is injected by src/main.tsx from the declared brand; this is
     only the pre-paint ground so the page never flashes white. */
  html, body { margin: 0; background: #0b0d0b; color: #eaf0ea; }`
  }
</style>
<div id="root"></div>
<script type="module" src="/src/main.tsx"></script>
`;
}

/**
 * SOMEBODY ELSE'S PAGE. The `graview-embed` skill, shipped
 * as a page rather than as a paragraph — so a project has a place to put an
 * embed, and so the project's own `pnpm typecheck` covers the embed surface.
 * Delete both files if the app is never going anywhere but its own address.
 */
export function embedHtml(ids: Ids): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(ids.name)}, on somebody else's page</title>
<link rel="icon" href="data:," />
<style>
  /* THE HOST PAGE'S OWN LOOK. Nothing here is ${escapeComment(escapeHtml(ids.name))}'s, and
     nothing ${escapeComment(escapeHtml(ids.name))} draws may reach out and change it: the
     embed themes itself inside its own element. */
  body {
    margin: 0 auto;
    max-width: 44rem;
    padding: 3rem 1.25rem 6rem;
    background: #fbfaf7;
    color: #1c1b19;
    font: 17px/1.7 Georgia, "Times New Roman", serif;
  }
  h1 { font-size: 2rem; line-height: 1.15; margin: 0 0 1.2rem; }
  p { margin: 0 0 1.2rem; }
  .figure { margin: 1.5rem 0 2rem; height: 520px; }
</style>

<!-- The HOST page's own landmark. The embed brings a named region of its
     own and deliberately no <main>: the page it lands on owns that, and two
     mains is one landmark said twice. -->
<main>
  <h1>An ordinary page</h1>
  <p>
    Written in its own typeface, on its own paper. The picture below is
    ${escapeHtml(ids.name)}, mounted into one element of it.
  </p>
  <div class="figure" id="here"></div>
  <p>
    And the page carries on afterwards, untouched.
  </p>
</main>

<script type="module" src="/src/embed.tsx"></script>
`;
}

export function embedTsx(ids: Ids): string {
  return `import { mount } from "@graview/embed";
import { ${ids.appVar}, createStore } from "./domain/app.js";
import { views } from "./ui/views.js";

/**
 * ${escapeComment(ids.name).toUpperCase()} ON SOMEBODY ELSE'S PAGE.
 *
 * The embed brings its own bar, its own theme scoped to the element it is
 * given, and the one face — each page over the app's own city, Page ·
 * Nearby · Map — held to that element: nothing on the host page touched.
 * Pass \`seats\` once a policy exists and the reader can sit in each one:
 * the bar, the pages and the acts all narrow together.
 */
const store = createStore();

mount(document.getElementById("here")!, {
  app: ${ids.appVar},
  store,
  // The app's own registry, in the app's own schema — no casts.
  views,
  scheme: "auto",
  label: "${escapeString(ids.name)}",
});
`;
}

/* ------------------------------------------------------------------- ui */

/** Each worker view a template came with, read from \`views/\` and registered over the registry: a home view becomes the page the app opens on. */
function templateWorkerViews(ids: Ids): { readonly imports: string; readonly register: (registry: string) => string } {
  const names = ids.workerViews ?? [];
  if (names.length === 0) return { imports: "", register: (registry) => registry };
  // By its place in the list: a view's name may start with a digit, which no identifier may.
  const id = (name: string) => `view${names.indexOf(name) + 1}`;
  return {
    imports:
      `import { registerWorkerView } from "@graview/guest/host/views";\n` +
      // The script every view runs first, where the template's views share one (views/_shared.js).
      (ids.sharedViewScript ? `import sharedSource from "../../views/_shared.js?raw";\n` : "") +
      names.map((name) => `import ${id(name)}Source from "../../views/${name}.js?raw";\nimport ${id(name)}Manifest from "../../views/${name}.manifest.json?raw";\n`).join(""),
    register: (registry) =>
      names.reduce((within, name) => `registerWorkerView(${within}, { manifest: JSON.parse(${id(name)}Manifest), worker: { source: ${id(name)}Source }${ids.sharedViewScript ? ", shared: { source: sharedSource }" : ""} })`, registry),
  };
}

export function viewsTsx(ids: Ids): string {
  const worker = templateWorkerViews(ids);
  return `import { createViews } from "@graview/react";
import { registerDeclaredLenses, registerDefaultViews, registerViewSpecs } from "@graview/primitives";
import { ${ids.appVar} } from "../domain/app.js";
import { ${ids.schemaVar} } from "../domain/schema.js";
${worker.imports}
/**
 * ${(ids.workerViews ?? []).length > 0 ? "Nothing custom yet but the views the template came with, on purpose." : "Nothing custom yet, on purpose."} \`registerDefaultViews\` renders every kind
 * at every fidelity from the declaration alone, \`registerViewSpecs\` draws
 * the cards, rows and pages the declaration writes as data (\`viewSpecs\` in
 * domain/app.ts — checked by \`graview check\`), and
 * \`registerDeclaredLenses\` draws every picture among the app's views as a
 * PLACE, listed by name in the bar:
 *
 *   viewItems: [{ id: "the-month", title: "The month", of: "${ids.kind}", draws: "calendar", bindings: { ${ids.kind}: { start: "<date field>" } } }]
 *
 * Write a view for a kind when the generic one is genuinely wrong, not on
 * principle — see the framework's \`apps/todo/src/ui/views.tsx\` for one
 * that earns its place, registered before the declared lenses are laid over.
 */
export function views() {
  const own = registerViewSpecs(registerDefaultViews(${ids.schemaVar}, createViews(${ids.schemaVar})), ${ids.schemaVar}, ${ids.appVar}.viewSpecs);
  ${(ids.workerViews ?? []).length > 0 ? `// The views the template came with (views/), each run by \`npm run check\` with \`graview view check\`.\n  return ${worker.register(`registerDeclaredLenses(own, ${ids.appVar})`)};` : `return registerDeclaredLenses(own, ${ids.appVar});`}
}
`;
}

export function pagesTsx(ids: Ids): string {
  return `import { isCurrent, nounOf, withArticle } from "@graview/core";
import { Begin, EditableValue } from "@graview/primitives";
import { useGraviewIfAny } from "@graview/react";
import {
  actsBeyondFacts,
  blankWritable,
  createPageRegistry,
  DefaultHomePage,
  DerivedForm,
  FactSheet,
  PageMain,
  pageStyles,
  recordFacts,
  relationFacts,
  relationsOutOfSight,
  Repairs,
  titleFieldOf,
  useFactFold,
  useStoreTick,
  type PageComponent,
  type PageContext,
  useParams,
} from "@graview/pages";
import { ${ids.schemaVar}, type ${ids.SchemaType} } from "../domain/schema.js";

type S = ${ids.SchemaType};

/**
 * YOUR PAGES, IN YOUR OWN WORDS. The app is an ordinary routed web
 * application derived from the declaration, standing over its own city
 * (the control at the window's foot): a list and a record per kind,
 * forms from the mutations, a problems page from the rules. Every one of
 * those can be replaced per kind — or per surface: shell, home, problems —
 * with a page you write. This is the ${ids.spoken}'s record page; delete it
 * and the derived page takes over again. Everything it shows still comes
 * from the same derivations (\`recordFacts\`, \`DerivedForm\`), so a page
 * you write cannot drift from what the graph says.
 */
function ${ids.KindPascal}Page({ context }: { context: PageContext<S> }) {
  const { store, principal, invariantContext } = context;
  useStoreTick(store);
  // Under the provider the face draws with its views, the name is changed where it is read.
  const inPlace = useGraviewIfAny<S>() !== null;
  const id = decodeURIComponent(useParams()["id"] ?? "");
  // What the facts' "More fields" holds: kept here, so the acts below offer what a relation behind it would add.
  const fold = useFactFold(id);
  const facts = recordFacts(store, id, {
    ...(principal ? { principal } : {}),
    ...(invariantContext ? { context: invariantContext } : {}),
    // A blank this seat may fill says how to fill it ("Pick a day"), where values are changed in place.
    ...(inPlace ? { blanks: blankWritable(store, id, principal) } : {}),
  });
  const node = store.graph.getNode(id);
  if (!facts || !node) {
    return (
      <PageMain context={context}>
        <h1 style={pageStyles.h1}>Nothing lives at this address.</h1>
      </PageMain>
    );
  }
  /*
   * THE TIES, AS THE DECLARATION READS THEM.
   *
   * \`facts.links\` is every edge on this record, both directions, each
   * carrying the caption the declaration gives THAT end. Asking the graph
   * for one edge by name here instead — \`out(id, "depends-on")\` — is a
   * page that stops telling the truth the day the schema grows a second
   * edge, which is the first thing every project does.
   */
  const ties = facts.links;
  // Each relation as a row of the facts, with the act that ties and unties it.
  const relations = relationFacts(store, id, facts);
  // The name is the heading's: the field that holds it, where this seat may change it, is changed there and not said again.
  const titleField = inPlace ? titleFieldOf(store, id, facts.label, principal) : undefined;
  const fields = facts.fields.filter((field) => field.key !== titleField);
  /*
   * THE ACTS AS THE DERIVATION OFFERS THEM, not as the declaration lists
   * them. Reaching for a mutation by name gets an act that is always there;
   * an affordance is an act that can actually be taken RIGHT NOW, and it
   * carries its candidates — everything not already tied, and never this
   * record itself. With one ${ids.spoken} in the graph there is nothing to
   * point at, so there is no form, rather than a heading over a picker with
   * one wrong answer in it.
   *
   * EVERY ONE OF THEM, not only the ties: a page that kept the ties alone
   * left "Change the ${ids.spoken}" and every act of the kind's own on no
   * page at all (the tenth walk). A repair is offered beside its rule, and
   * what takes the record away comes last.
   */
  const away = (affordance: { destructive?: boolean; setsAside?: boolean }) => (affordance.destructive || affordance.setsAside ? 1 : 0);
  /*
   * AND NOT ONE A FACT ALREADY DOES: an act whose whole effect is one field
   * or one relation drawn above — a switch, a date, the heading, a chip —
   * is done there (\`actsBeyondFacts\`), where values are changed in place.
   */
  // A relation still behind the closed fold does not do its act: the act is offered here instead.
  const outOfSight = relationsOutOfSight(fold, relations, inPlace);
  const beyond = inPlace ? actsBeyondFacts(store, id, facts.actions, { fields: [...fields.map((field) => field.key), ...(titleField ? [titleField] : [])], relations: relations.filter((relation) => !outOfSight.has(relation.key)), ...(principal ? { principal } : {}) }) : facts.actions;
  const offered = beyond.affordances.filter((affordance) => affordance.provider !== "invariant").sort((a, b) => away(a) - away(b));

  return (
    <PageMain context={context} data-testid="${ids.kind}-page">
      <header style={{ display: "grid", gap: 10 }}>
        {/*
          * WHAT IT IS, asked of the declaration rather than written here:
          * give the kind a \`noun\` ("car" for a kind called vehicle) and
          * this says it, where a word typed at scaffold time would not.
          */}
        <p style={pageStyles.eyebrow}>{withArticle(nounOf(store.schema.tryDefinition(node.kind), node.kind)).replace(/^./, (first) => first.toUpperCase())} in ${escapeJsxText(ids.name)}</p>
        {/* The name, pressed, is the field that changes it — as on the derived page. */}
        <h1 style={pageStyles.h1}>{titleField ? <EditableValue<S> nodeId={id} field={titleField} value={facts.label} said={facts.label} /> : facts.label}</h1>
        {/*
          * WHERE IT IS ON THE HORIZON, asked of the declaration's own
          * lifecycle rather than of a status word written here: rename the
          * states, or retire by a date, and this still tells the truth.
          */}
        <p style={pageStyles.lede}>
          {isCurrent(store.schema.tryDefinition(node.kind), node) ? null : "In the past: out of the picture, never out of the record. "}
          {ties.length === 0 ? "Connected to nothing yet." : null}
        </p>
        {/* Where it stands in the app's city is the control at the window's foot: Nearby draws a line from this page to it. */}
      </header>
      {facts.violations.length > 0 ? (
        <section style={{ ...pageStyles.rule, display: "grid", gap: 10 }} data-testid="record-violations">
          {facts.violations.map((violation, index) => (
            <div key={index} style={{ display: "grid", gap: 8 }}>
              <p style={{ margin: 0, color: "var(--graview-warn)", fontWeight: 550 }}>{violation.message}</p>
              {/*
                * A repair that needs nothing is one press; one that still has
                * an argument to choose is an ask. \`Repairs\` is the same
                * component the derived problems page uses, so a page you
                * write cannot get this wrong on its own.
                */}
              <Repairs<S> store={store} repairs={violation.repairs} {...(principal ? { principal } : {})} />
            </div>
          ))}
        </section>
      ) : null}
      {/*
        * THE FACTS, as the derivation reads them — every field that is not
        * the name, formatted as the declaration says, and every relation as
        * a row of chips. A page that dropped them looked finished on the
        * one-kind scaffold, where the only field is the name, and hid the
        * price of every vehicle a day later. Drawn as the derived record page
        * draws them (\`FactSheet\`): a yes or no is a switch, a date is said
        * with its weekday and changed by the date editor, a choice is its
        * options, a relation's chip opens its record and its picker changes
        * it — each through the act the declaration says does it.
        */}
      <FactSheet<S> context={context} id={id} facts={facts} fields={fields} relations={relations} inPlace={inPlace} style={pageStyles.rule} fold={fold} />
      {/*
        * WITHHELD, NOT HIDDEN. The affordances above are what this seat may
        * do; an act the policy refuses is in withheld, carrying the policy's
        * own sentence. Dropping it teaches a person the software is broken —
        * they watched a colleague do this yesterday and now the control is
        * gone — so it is drawn struck through with the reason beside it, the
        * way the derived pages draw it.
        */}
      {facts.actions.withheld.length > 0 ? (
        <section style={{ ...pageStyles.rule, display: "grid", gap: 8 }} data-testid="record-withheld">
          {facts.actions.withheld.map((withheld) => (
            <p key={withheld.id} style={{ margin: 0, ...pageStyles.quiet }}>
              <s>{withheld.label}</s> — {withheld.refusal.message}
            </p>
          ))}
        </section>
      ) : null}
      {offered.length > 0 ? (
        <section style={{ ...pageStyles.rule, display: "grid", gap: 14 }} data-testid="record-actions">
          {offered.map((affordance) => {
            const act = store.allMutations().find((mutation) => mutation.name === affordance.mutation);
            return act ? (
              <div key={affordance.id} style={{ display: "grid", gap: 10 }}>
                {/* The act's own title, and the arguments the derivation
                    already settled — never a subject name written out here. */}
                <h2 style={pageStyles.h2}>{affordance.label}</h2>
                <DerivedForm<S> store={store} mutation={act} prefilled={affordance.args} open={affordance.open} label={affordance.label} {...(principal ? { principal } : {})} />
              </div>
            ) : null;
          })}
        </section>
      ) : null}
    </PageMain>
  );
}

/**
 * THE WAY IN, on the home page, until there is a way past it.
 *
 * Every product ships empty once and it is the state its author never sees —
 * your own graph has had data in it since the first afternoon. \`Begin\` is
 * derived: it reads the chain your declaration already states (which acts
 * \`create\` which kinds, and what those acts must be handed first), offers
 * the ones that can run now, and says what everything else is waiting for.
 * It stands down on its own once every kind has something in it, which is
 * why the derived home is what it hands back to.
 */
function Home({ context }: { context: PageContext<S> }) {
  useStoreTick(context.store);
  return (
    // The routed face has no provider around it, so the store is handed over.
    <Begin
      store={context.store}
      {...(context.principal ? { principal: context.principal } : {})}
      // The derived home is a whole page — the gallery, at a page's width,
      // in its own landmark — and comes back exactly as given.
      whenFull={<DefaultHomePage context={context} />}
      // The door alone gets a page's column and landmark around it.
      frame={(door) => (
        <PageMain context={context} data-testid="home">
          {door}
        </PageMain>
      )}
    />
  );
}

/** Your pages: every derived page, with the ${ids.spoken}'s record in your own words. */
export function pages() {
  return createPageRegistry<S, PageComponent<S>>(${ids.schemaVar})
    .register("${ids.kind}", "record", ${ids.KindPascal}Page as PageComponent<S>)
    .surface("home", Home as PageComponent<S>);
}
`;
}

export function seatTsx(ids: Ids): string {
  return `import { AgentSeat } from "@graview/primitives";
import { useGraph, useGraview } from "@graview/react";
import { templateIntelligence, type ToolCall } from "@graview/tools";
import { lazy, Suspense } from "react";
import { ${ids.appVar} } from "../domain/app.js";
import type { ${ids.SchemaType} } from "../domain/schema.js";

type S = ${ids.SchemaType};

/*
 * THE SEAT AND THE STUDIO, ON THE APP'S BAR. The bell's Activity holds the
 * seat under "The agent's seat", with every call it makes; the person's
 * menu holds the studio as "Edit this app". \`src/main.tsx\` hands
 * both to the face.
 */

/** The agent's seat, handed the call recorder Activity shows its calls with. */
export function seat(onCall: (call: ToolCall) => void) {
  return <Starter onCall={onCall} />;
}

/**
 * The seat at zero. An empty graph plus a seat that proposes starter data is
 * the "describe your domain, get a working app" moment. Every proposal is an
 * ordinary mutation through the derived tool surface — logged, attributed to
 * the seat, reviewable, undoable.
 */
function Starter({ onCall }: { onCall: (call: ToolCall) => void }) {
  const { store } = useGraview<S>();
  const nodes = useGraph();
  const empty = nodes.length === 0;
  return (
    <AgentSeat<S>
      who="starter"
      testId="agent-starter"
      count={empty ? 1 : 0}
      gate="${ids.gate}"
      label={() => "Add some starter data"}
      busyLabel="Adding…"
      idle="There is something here already"
      onCall={onCall}
      run={async (agent) => {
        const starter = templateIntelligence<S>();
        for (const proposal of await starter.propose(store)) {
          await agent.run(proposal.mutation, { ...proposal.args });
        }
      }}
    />
  );
}

/*
 * THE APP'S OWN DECLARATION, one press away and in place. The kinds,
 * fields, edges, acts and rules of \`src/domain\` are a graph here: change
 * one with the ordinary acts, watch the checker judge it, and Apply writes
 * the files back into \`src/domain\` through the dev server's door
 * (\`studioDoor\` in vite.config.ts). Offered to the seat that administers
 * where there is one, and to whoever is here where there is not — which is
 * this project, today. In a chunk of its own, never the page's first load.
 */
const StudioPlace = lazy(() => import("@graview/studio").then((studio) => ({ default: studio.StudioPlace })));

export const studio = (
  <Suspense fallback={null}>
    <StudioPlace app={${ids.appVar}} />
  </Suspense>
);
`;
}

export function mainTsx(ids: Ids): string {
  return `import { PagesApp } from "@graview/pages";
import { themeCss, type Scheme } from "@graview/primitives";
import { browserStartsFresh, createBrowserAdapter, filesAt, forgetFreshParam, openStore } from "@graview/ship/browser";
import { createRoot } from "react-dom/client";
import { ${ids.appVar} } from "./domain/app.js";
import { ${ids.brandVar} } from "./domain/brand.js";
import { pages } from "./ui/pages.js";
import { seat, studio } from "./ui/seat.js";
import { views } from "./ui/views.js";

const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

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

function applyScheme(scheme: Scheme): void {
  sheet.replaceSync(themeCss(scheme, ${ids.brandVar}));
  document.documentElement.dataset["graviewScheme"] = scheme;
  try {
    localStorage.setItem(STORED, scheme);
  } catch {
    // Same again: not being able to remember is not a reason to fail.
  }
}

const scheme = initialScheme();
applyScheme(scheme);

const root = document.getElementById("root");
if (!root) throw new Error("no #root");

/*
 * THE APP REMEMBERS. Persistence is the op log; \`openStore\` is the lifecycle
 * every deployment repeats. Here it is the browser adapter, so an edit
 * survives a reload, attributed and undoable. "Start fresh" returns to empty
 * (the address it goes to carries a value only this tab knows, so a link to
 * \`?fresh=1\` from elsewhere discards nothing); a driven browser starts fresh unless it asks to remember (\`?remember=1\`),
 * so a harness specifies the app rather than its own residue.
 */
const opened = await openStore({
  app: ${ids.appVar},
  adapter: createBrowserAdapter(),
  fresh: browserStartsFresh(),
});
forgetFreshParam();

/*
 * WHERE A PICTURE OR A FILE PUT ON A RECORD GOES (an \`imageField()\`, a
 * \`videoField()\`, a \`fileField()\`). In development, the dev server's door
 * (\`devFiles\` in vite.config.ts), which keeps them in memory while it runs;
 * a built page has no door, hands no \`files\`, and the editor says this host
 * takes none. Deployed, hand your host's own (\`graview-ship\`).
 */
const devHostFiles = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ? filesAt("/__graview/files", { maxBytes: 10_000_000, kinds: ["image/*", "video/*", "application/pdf", "text/plain"] }) : undefined;

/*
 * ONE FACE. The app's pages are ordinary addresses — a list and a record
 * per kind, the places you title, the problems — and they stand over the
 * app's own city: the control at the bottom left (Page · Nearby · Map, or
 * Alt+↑ and Alt+↓, or a pinch) moves the page you are on out into a panel
 * beside the records it shows, then to the whole map of the app. Handed
 * \`views\`, the registry the city draws with, the pages land on a gallery
 * of them — every kind as a card until you title a lens, then the lens by
 * its name. The bar's bell holds the agent's seat in its Activity, and the
 * one menu the studio (see ui/seat.tsx). \`sceneUnderPages: false\`
 * would keep the pages alone, without the city.
 */
createRoot(root).render(
  <PagesApp
    context={{
      store: opened.store,
      brand: ${ids.brandVar},
      remembers: true,
      views: views(),
      settings: ${ids.appVar}.settings ?? [],
      app: ${ids.appVar},
      files: devHostFiles,
      seat,
      studio,
    }}
    // Your own pages over the derived ones: see ui/pages.tsx.
    registry={pages()}
  />,
);

// A flag a harness can wait for, rather than a timer and a hope.
(window as unknown as Record<string, unknown>)["__graviewReady"] = { scheme };
`;
}
