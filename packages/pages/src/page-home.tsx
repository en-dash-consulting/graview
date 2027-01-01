import { counted as countOf, isCurrent, isWithheld, numberAsRead, pluralOf as pluralOfKind, type AnySchema, type Operation, type Violation } from "@graview/core";
import { changeInOneLine } from "@graview/core/words";
import { PageOfItsOwn, bleeds, bleedsFull, HomeFallsBack, HomeWaits, type ViewProps } from "@graview/react/provider";
import { useCallback, useState, type ComponentType } from "react";
import { Link, useSearchParams } from "react-router";
import { HomeLine } from "@graview/primitives/pages";
import { ViewBoundary } from "@graview/react/drawing";
import { mayChangeDeclaration } from "@graview/tools/derive";
import { kindMap } from "./facts.js";
import { pluralSlug } from "./registry.js";
import { type PageContext, useStoreTick } from "./page-context.js";
import { drawnInTheGallery, Gallery, pictureHolds, type GalleryEntry } from "./page-places.js";
import { answeredJobs, JobsOnTheHome } from "./page-jobs.js";
import {
  KindMark,
  h2,
  lede,
  link,
  Onward,
  onward,
  homeKinds,
  listDrawn,
  liveKinds,
  plain,
  pluralOf,
  quiet,
  rule,
  whoDid,
  wide,
} from "./page-typography.js";
import { Bleed, PageMain, PageTitle } from "./page-shell.js";


/**
 * WHAT TO DO, NOT HOW MANY (FR-122), about the records the home draws. The
 * app bar says the count — its standing (FR-131) — so the home points to
 * the problems rather than saying the number again. A rule the app wrote
 * that a record does not meet is the app's business, said in the page's
 * quiet ink; a rule that could not be judged at all is an error, said in
 * the warning color (Roadmap f-problems-in-context).
 */
function ProblemsHere({ violations, led = false }: { readonly violations: readonly Violation[]; /** The headline already says the rule: the line is the way to the records and their fixes. */ readonly led?: boolean }) {
  const error = violations.some((violation) => violation.status === "could-not-judge" || violation.status === "over-budget");
  // The rules broken, not the ones that could not be judged: those are the warning's.
  const rules = new Set(violations.filter((violation) => violation.status === undefined || violation.status === "violated").map((violation) => violation.invariant)).size;
  return (
    <Link to="/problems" data-testid="problems-here" data-graview-problems-tone={error ? "error" : "rule"} style={{ ...link, color: error ? "var(--graview-warn)" : "var(--graview-ink-muted)" }}>
      {/* A warning carries its mark as well as its words, never its hue alone (Roadmap f-better-bare-app-defaults). */}
      {error ? <span aria-hidden="true" data-graview-warning-mark="">⚠ </span> : null}
      {led ? `${violations.length === 1 ? "See what would fix it" : "See each one and what would fix it"}${rules > 1 ? `, and ${rules - 1 === 1 ? "one more rule" : `${rules - 1 < SMALL_NUMBERS.length ? SMALL_NUMBERS[rules - 1] : numberAsRead(rules - 1)} more rules`} broken` : ""}` : `${violations.length === 1 ? "A rule is broken" : "Rules are broken"} — see what, and what would fix it`}
    </Link>
  );
}

const SMALL_NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/**
 * THE BROKEN RULE THE HOME LEADS WITH (feature:f-designed-apps-next-pass).
 * The built-in home's headline counted every kind ("16 modules, 17 docs, 14
 * decision records and 7 people."): the largest words on the page, saying
 * nothing anyone checks. A composed home leads with what needs doing, and so
 * does this one: of the rules broken on what the home draws, the one that
 * names the most records, said once as a sentence — the rule's own sentence
 * where it names one record ("No doc covers packages/search."), else how
 * many break it ("Three modules break “Every module has a doc.”"), counting
 * only the records `counted` holds where it is given (those the home draws).
 * Ties go to the rule listed first. Undefined where none is broken.
 */
export function brokenRuleSentence(violations: readonly Violation[], schema: { tryDefinition(kind: string): { readonly noun?: string; readonly plural?: string } | undefined }, kindOf: (id: string) => string | undefined, counted?: ReadonlySet<string>): string | undefined {
  /*
   * The records a violation is about: its subject, where the subject is one of
   * the records it names — a task that breaks a rule names the project it is
   * in too, and the project did not break it — else every record it names,
   * as a rule over the whole graph (a rule record whose subject is itself)
   * names the records it found.
   */
  const about = (violation: Violation): readonly string[] =>
    violation.subjectId !== undefined && violation.nodeIds.includes(violation.subjectId) ? [violation.subjectId] : violation.nodeIds;
  const byRule = new Map<string, Violation[]>();
  for (const violation of violations) if (violation.status === undefined || violation.status === "violated") byRule.set(violation.invariant, [...(byRule.get(violation.invariant) ?? []), violation]);
  let lead: Violation[] | undefined;
  let most = 0;
  for (const broken of byRule.values()) {
    const records = new Set(broken.flatMap(about).filter((id) => !counted || counted.has(id))).size;
    if (records > most) [lead, most] = [broken, records];
  }
  if (!lead) return undefined;
  const sentence = (words: string) => {
    const said = words.trim();
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[.!?…”"]$/.test(said) ? "" : "."}`;
  };
  if (most <= 1 || lead.length === 1) return sentence(lead[0]!.message);
  const kinds = new Set(lead.flatMap(about).filter((id) => !counted || counted.has(id)).map(kindOf).filter((kind): kind is string => kind !== undefined));
  const [kind] = kinds;
  const records = kinds.size === 1 && kind !== undefined ? (most < SMALL_NUMBERS.length ? `${SMALL_NUMBERS[most]} ${inSentence(pluralOfKind(schema, kind))}` : countOf(schema, kind, most)) : `${most < SMALL_NUMBERS.length ? SMALL_NUMBERS[most] : numberAsRead(most)} records`;
  // The rule as it is written, quoted, its stop inside the quotes as American English sets it.
  const rule = lead[0]!.label.trim().replace(/\.$/, "");
  return sentence(`${records} break “${rule}${/[!?…]$/.test(rule) ? "" : "."}”`);
}

/** A kind's plural inside a sentence: "Modules" as "modules", but "APIs" and "URLs" as written. */
const inSentence = (plural: string): string => (/^[A-Z][A-Z]/.test(plural) ? plural : `${plural.charAt(0).toLowerCase()}${plural.slice(1)}`);

/**
 * RECENTLY SAYS ONLY WHAT THE READER MAY SEE (Roadmap f-recently-hides-unseen).
 * The log is served to a seat with the ops it may not see withheld in place
 * (FR-16), each saying only "A change you cannot see — Someone"; a stranger
 * on a Secret Santa's public page, from whom every match is kept, read five
 * such lines — a list that looked broken and said activity existed that was
 * never theirs to know of. The rows are the last five ops the reader can
 * see; what was withheld across the span those rows cover (the whole log,
 * when fewer than five are visible) is counted and said once at the foot,
 * never a row per op.
 */
export function recently(log: readonly Operation[], rows = 5): { readonly recent: readonly Operation[]; readonly kept: number } {
  const recent: Operation[] = [];
  let kept = 0;
  for (let at = log.length - 1; at >= 0; at--) {
    const op = log[at]!;
    if (isWithheld(op)) kept++;
    else if (recent.length < rows) recent.push(op);
    else break;
  }
  return { recent, kept };
}

/**
 * HOW MANY RECORDS ARE A FEW (Roadmap f-built-in-home-few-records-no-zeros): while the built-in home lists one
 * to this many, it says only what is here — no job with nothing waiting. Past it, a quiet job is said again
 * (Graview HQ feature:f-built-in-home-quiet-jobs-past-a-few-records).
 */
export const A_FEW_RECORDS = 3;

/**
 * THE FRONT PAGE IS THE GALLERY.
 *
 * It opens with the standing as its headline — what this installation holds,
 * in a sentence made of its own plurals, and whether its rules hold — and
 * then the pictures: every lens the app named, large and live, and a card
 * for every kind that has none, so no app lands on an empty page. What used
 * to follow — one section per kind with its description and four members,
 * the relations in full — read as a readme under two small cards, and it
 * has gone to where it is read: the kinds are one row of counts that opens
 * each list, the relations live at /map, and Recently stays short at the
 * foot.
 */
/** The home views that stopped in this page, and why: the built-in home stands in each one's place while the page lives. */
const STOPPED_HOMES = new WeakMap<object, { readonly name: string; readonly reason: string }>();

export function DefaultHomePage<S extends AnySchema>({ context }: { context: PageContext<S> }) {
  const { principal } = context;
  const { store, brand, invariantContext } = context;
  const tick = useStoreTick(store);
  /* The home the app draws by itself, though a host's view is its body, reached under "Also as" (Roadmap f-make-any-page-better). */
  const builtIn = useSearchParams()[0].get("drawn") === "built-in";
  /*
   * A HOME'S VIEW THAT STOPPED, ON AN APP WITH NO HOME OF ITS OWN (Roadmap
   * f-view-budget-fair-to-visitors): the built-in home is drawn in its place,
   * marked with the view's name and why — for as long as the page lives,
   * however often the home is left and come back to, so it never flaps
   * between the two. A different view handed as the home is drawn.
   */
  const given = context.views?.homeView?.();
  const [, heard] = useState(0);
  const fellBack = given ? STOPPED_HOMES.get(given) : undefined;
  const fallsBack = useCallback(
    (name: string, reason: string) => {
      if (!given) return;
      STOPPED_HOMES.set(given, { name, reason });
      heard((n) => n + 1);
    },
    [given],
  );
  const violations = store.violations(invariantContext);
  const { recent, kept } = recently(store.log.all());
  // In the declaration's order, less what it leaves off the home (FR-80).
  const kinds = homeKinds(context);
  const counted = kinds.map((kind) => ({
    kind,
    members: store.graph
      .nodesOfKind(kind)
      .filter((node) => isCurrent(store.schema.tryDefinition(kind), node)),
  }));
  const present = counted.filter((entry) => entry.members.length > 0);
  /*
   * THE SEAT'S OWN RECORD IS NOT SOMETHING HERE (Roadmap f-built-in-home-few-records-no-zeros). A
   * member who sees only themselves — the graph holding records their seat may not see — is shown the
   * way in, an act they may take, never a home of blocks whose beginning names one they may not.
   */
  const me = principal ? store.personOf(principal) : undefined;
  const others = (members: readonly { readonly id: string }[]) => members.some((node) => node.id !== me);
  const onlyMe = !counted.some((entry) => others(entry.members));
  // An empty installation says where to begin, in the act's own words.
  // The beginning it names is one THIS seat may take.
  const beginning = counted
    .map((entry) => ({
      entry,
      creator: store
        .allMutations()
        .find(
          (mutation) =>
            (mutation.creates ?? []).includes(entry.kind) &&
            store.permits({ name: mutation.name, args: {} }, context.principal).ok,
        ),
    }))
    .find((candidate) => candidate.creator !== undefined);
  const beginsHere = onlyMe && beginning !== undefined;
  const summary =
    present.length === 0 || beginsHere
      ? "Nothing here yet."
      : `${present
          // Each kind counted as every face counts it, in the page's locale (W-198): "7,540 inspections".
          .map((entry) => countOf(store.schema, entry.kind, entry.members.length))
          .join(", ")
          .replace(/, ([^,]*)$/, " and $1")}.`;
  /*
   * THE HOME'S OWN VIEW (FR-81). A declaration that writes its home as
   * blocks gets them here in place of this body — the shell stays — once
   * there is anything this seat can see. An empty graph keeps the way in
   * below: blocks about records that do not exist yet would be a page of
   * dashes, and the beginning is what an empty installation needs.
   *
   * Any other home view — one the host keeps, one the app's code registers —
   * is drawn whether or not there are records (Graview HQ
   * feature:f-home-view-draws-on-an-empty-app): a design says its own empty
   * state, and a view applied to the home that the home then did not draw
   * read as a change that had not happened.
   */
  const homeName = context.views?.homes?.().at(-1)?.name;
  const hostsHome = homeName !== undefined;
  // Where the host's view stopped, the home the app wrote, once it has a record to draw; the built-in one where it wrote none.
  const body = fellBack ? context.views?.homes?.().filter((one) => one.name === undefined).at(-1)?.view : given;
  const HomeView = builtIn && hostsHome ? undefined : (body as ComponentType<ViewProps<S>> | undefined);
  // A home written as blocks says the app's line under its own headline (`HomeLine`), and waits for a record; any other home view, neither.
  const placesItsLine = (HomeView as unknown as Record<symbol, unknown> | undefined)?.[Symbol.for("graview.home-blocks")] === true;
  // Anything this seat may open, from a list it is drawn: not a kind kept from it, and not its own record alone.
  const anything = liveKinds(store, principal).some((kind) => others(store.graph.nodesOfKind(kind as never)));
  if (HomeView && (anything || !placesItsLine)) {
    /*
     * A HOME OF ITS OWN MARKS ITS OWN RECORDS (Roadmap f-problems-in-context).
     * What it draws is the view's to know, so it is handed the records a
     * broken rule names (`flagged`), as a place's lens is, and marks them
     * where it draws them; the page says nothing over it. The bar's count
     * still says how many and opens every one.
     */
    const flagged = [...new Set(violations.flatMap((violation) => violation.nodeIds))];
    // Across the whole page at every width and from right under the bar, where the view says `bleed: "full"`: the app's line over it is said to a screen reader only (`BLEED_TOP_FULL_CSS`).
    const full = bleedsFull(HomeView);
    const line = brand?.subtitle && brand.subtitleDrawn !== false ? <p style={{ ...quiet, margin: 0 }} data-testid="app-subtitle" {...(full ? { "data-graview-line-over-view": "" } : {})}>{brand.subtitle}</p> : null;
    return (
      <PageMain context={context} style={wide} bleedTop={full ? "full" : bleeds(HomeView)} spans={full}>
        <div style={{ display: "grid", gap: 12 }} data-testid="home-view" {...(fellBack ? { "data-worker-view-fell-back": fellBack.name, "data-worker-view-failed": fellBack.reason } : {})}>
          {placesItsLine ? null : line}
          <HomeLine.Provider value={placesItsLine ? line : null}>
            {/* Edge to edge on a phone, where the view says `bleed` (Bleed); across the page at every width, where it says "full". */}
            <Bleed when={bleeds(HomeView)} full={full}>
              {/* A view that throws says so in its own slot, and the slot is the column again: what gives a view the page's width sees it did not draw. */}
              <ViewBoundary kind="home" view="The home's view" said="" reset={[tick, HomeView]}>
                <HomeFallsBack.Provider value={fallsBack}>
                  <HomeWaits.Provider value={!anything}>
                    <PageOfItsOwn.Provider value="home">
                      <HomeView cardinality="many" fidelity="full" mode="fullscreen" selected={false} {...(flagged.length > 0 ? { flagged } : {})} />
                    </PageOfItsOwn.Provider>
                  </HomeWaits.Provider>
                </HomeFallsBack.Provider>
              </ViewBoundary>
            </Bleed>
          </HomeLine.Provider>
          {/* The home the app draws by itself, for a seat that may change the app: to anybody else it is a page nobody chose for them. */}
          {hostsHome && mayChangeDeclaration(store, principal) ? (
            <p style={{ ...quiet, margin: 0 }} data-testid="home-original">
              {/* A target 24 pixels tall: on the one face it can stand by the level control at the window's foot (HQ feature:f-preview-draws-the-one-face). */}
              <Link to="/?drawn=built-in" style={{ color: "inherit", display: "inline-flex", alignItems: "center", minHeight: 24 }} data-testid="built-in-home" aria-label="The original home page">
                Original
              </Link>
            </p>
          ) : null}
        </div>
      </PageMain>
    );
  }
  const live = new Set(liveKinds(store, context.principal));
  const relations = kindMap(store).relations.filter((relation) => live.has(relation.from) && (relation.to === "*" || live.has(relation.to)));
  /*
   * THE JOBS LEAD (Roadmap f-design-composer). An app that says what its
   * people come to do opens on it: the first job with records waiting is
   * the page's title, and what the app holds — the standing, the pictures —
   * follows, smaller. An app with no jobs keeps this home as it was.
   */
  const answered = answeredJobs(context);
  const leads = answered.some((one) => one.count > 0);
  /*
   * A FEW RECORDS SAY ONLY WHAT IS HERE (Roadmap f-built-in-home-few-records-no-zeros): once
   * anything is, the home stands nothing with nothing in it, as the composed home stands none — no job
   * with nothing waiting ("No designs right now."), no picture of a kind with none, no chip saying
   * "none yet". The bar still opens every list.
   */
  const pictured = present.length > 0 ? (entry: GalleryEntry) => pictureHolds(context, entry) : undefined;
  /*
   * …BUT ONLY WHILE THERE ARE A FEW (Graview HQ feature:f-built-in-home-quiet-jobs-past-a-few-records):
   * once the app holds more than `A_FEW_RECORDS`, a job with nothing waiting is information — "What's due
   * today? No tasks right now." — and is said again in its quiet line, under the jobs.
   */
  // Counted as the few-records rule counts what is here: not the seat's own record.
  const held = counted.reduce((sum, entry) => sum + entry.members.filter((node) => node.id !== me).length, 0);
  const waiting = held > 0 && held <= A_FEW_RECORDS ? answered.filter((one) => one.count > 0) : answered;
  const chips = present.length > 0 ? present : counted;
  /*
   * THE PROBLEMS OF WHAT THE HOME DRAWS (Roadmap f-problems-in-context): a
   * rule broken on a record its pictures or its jobs show. One broken on a
   * record the home leaves off is the bar's count's, which opens the whole
   * list; the home says nothing of it, and does not say all rules hold.
   */
  const drawn = new Set([...drawnInTheGallery(context), ...waiting.flatMap((one) => one.ids)]);
  const here = violations.filter((violation) => violation.nodeIds.some((id) => drawn.has(id)));
  // Said under the headline when there is a beginning, a problem here, or nothing broken anywhere and no job leads.
  const standingCard = beginsHere || here.length > 0 || (violations.length === 0 && !leads);
  /*
   * ONE SENTENCE, ONE FOCAL POINT (feature:f-designed-apps-next-pass): where
   * no job leads, a rule broken on what the home draws is the page's title
   * (`brokenRuleSentence`) and the way to its fixes the line under it; with
   * nothing broken, what the app holds is said as a quiet line, and the
   * pictures are what the eye goes to.
   */
  const ruleLeads = !beginsHere && !leads ? brokenRuleSentence(here, store.schema, (id) => store.graph.getNode(id)?.kind, drawn) : undefined;

  const page = (
    <PageMain context={context} style={wide}>
      <header style={{ display: "grid", gap: 12 }}>
        {/* The app is named once, on the bar (FR-131); the line under its name is said here, where it is about the app. */}
        {brand?.subtitle && brand.subtitleDrawn !== false ? <p style={{ ...quiet, margin: 0 }} data-testid="app-subtitle">{brand.subtitle}</p> : null}
        {/* THE NUMBERS ARE THE HEADLINE: what is here, said once, as big as the page says anything. */}
        {leads && !beginsHere ? null : ruleLeads !== undefined ? (
          <PageTitle context={context} data-testid="home-lead">{ruleLeads}</PageTitle>
        ) : (
          <PageTitle context={context} data-testid="standing" {...(beginsHere || violations.length > 0 ? {} : { look: "quiet" as const })}>{summary}</PageTitle>
        )}
        {standingCard ? <p style={{ ...lede, display: "grid", gap: 4 }} data-testid="standing-card">
          {beginsHere && beginning ? (
            <span>
              Begin with “{beginning.creator?.title ?? beginning.creator?.name}”, under{" "}
              {listDrawn(context, beginning.entry.kind) ? (
                <Link to={`/${pluralSlug(store.schema, beginning.entry.kind)}`} style={link}>
                  {pluralOf(store, beginning.entry.kind)}
                </Link>
              ) : (
                pluralOf(store, beginning.entry.kind)
              )}
              .
            </span>
          ) : null}
          {violations.length === 0 ? <span>All rules hold.</span> : here.length > 0 ? <ProblemsHere violations={here} led={ruleLeads !== undefined} /> : null}
        </p> : null}
      </header>

      {/*
       * AN EMPTY INSTALLATION IS ITS WAY IN, ALONE (Roadmap f-first-home-leads-with-jobs-not-zeros): no
       * job with "No designs right now.", no picture of nothing, no row of "none yet" — what to add first,
       * and where. The bar still opens every list.
       */}
      {beginsHere ? null : waiting.length > 0 ? (
        <>
          <JobsOnTheHome context={context} answered={waiting} />
          {/* What the app holds, after what its people came to do: the standing in a line, the pictures smaller. */}
          <section style={{ display: "grid", gap: 20 }} data-testid="after-the-jobs">
            {leads ? (
              <p style={{ ...quiet, margin: 0 }} data-testid="standing">
                {summary}
                {violations.length === 0 ? " All rules hold." : ""}
              </p>
            ) : null}
            <Gallery context={context} small {...(pictured ? { only: pictured } : {})} />
          </section>
        </>
      ) : (
        <Gallery context={context} {...(pictured ? { only: pictured } : {})} />
      )}

      {/* THE KINDS, AS ONE ROW OF COUNTS: each the way into its list; the rest of what a kind is, is said there. */}
      {beginsHere ? null : <section style={{ ...rule, display: "grid", gap: 14 }} data-testid="kinds">
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <h2 style={h2}>What is here</h2>
          {relations.length > 0 ? (
            <Link to="/map" style={{ ...onward, ...quiet, marginLeft: "auto" }} data-testid="map-link">
              <Onward>Connections · {relations.length === 1 ? "1 relation" : `${relations.length} relations`}</Onward>
            </Link>
          ) : null}
        </div>
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: "6px 28px" }}>
          {chips.map(({ kind, members }) => (
            <li key={kind} style={{ maxWidth: "100%" }}>
              <Link
                to={`/${pluralSlug(store.schema, kind)}`}
                style={{
                  ...plain,
                  // A long plural and its count wrap rather than push the page sideways (320 wide, 32px text).
                  flexWrap: "wrap",
                  gap: 8,
                  // A way to a kind's list is words and a count, not a card: spacing parts them (feature:f-start-apps-look-designed), and the target stays a hand's size.
                  minHeight: 32,
                }}
              >
                <KindMark kind={kind} brand={brand} schema={store.schema} size={7} />
                <span style={{ fontWeight: 550, overflowWrap: "anywhere", textDecoration: "underline", textDecorationColor: "color-mix(in srgb, currentColor 30%, transparent)", textDecorationThickness: 1, textUnderlineOffset: "0.2em" }}>{pluralOf(store, kind)}</span>
                <span style={{ ...quiet, fontVariantNumeric: "tabular-nums" }}>{members.length === 0 ? "none yet" : numberAsRead(members.length)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>}

      {recent.length > 0 || kept > 0 ? (
        <section style={{ ...rule, display: "grid", gap: 10 }} data-testid="recently">
          <h2 style={h2}>Recently</h2>
          {recent.length > 0 ? (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
              {recent.map((op) => (
                <li key={op.id} style={quiet} data-testid="recently-row">
                  <span style={{ color: "var(--graview-ink)" }}>{changeInOneLine(store, op.intent, [op])}</span> — {whoDid(op, principal, { graph: store.graph as never, schema: store.schema, ...(context.seats ? { seats: context.seats } : {}), ...(context.people ? { people: context.people } : {}) })}
                </li>
              ))}
            </ul>
          ) : null}
          {/* WHAT WAS KEPT FROM THE READER, ONCE (Roadmap f-recently-hides-unseen): plain words, no author, no time, never a row per op. */}
          {kept > 0 ? (
            <p style={{ ...quiet, margin: 0 }} data-testid="recently-kept">
              {recent.length > 0 ? "and " : ""}
              {kept === 1 ? "1 change" : `${numberAsRead(kept)} changes`} kept from you
            </p>
          ) : null}
        </section>
      ) : null}
    </PageMain>
  );
  /* Drawn in a stopped view's place: which view, and why, said to whoever looks. */
  return fellBack ? (
    <div data-worker-view-fell-back={fellBack.name} data-worker-view-failed={fellBack.reason} style={{ display: "contents" }}>
      {page}
    </div>
  ) : (
    page
  );
}
