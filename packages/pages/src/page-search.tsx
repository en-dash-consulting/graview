import {
  nounOf,
  recordFriction,
  withArticle,
  type AnyMutationDefinition,
  type AnySchema,
  type Hit,
  type Principal,
  type Store,
} from "@graview/core";
import { describeSearched, search } from "@graview/core/search";
import { formFields } from "@graview/core/forms";
import type { Affordance } from "@graview/tools";
import { useGraviewIfAny, useWholeTextFor, type AiDesk } from "@graview/react/provider";
import { openQuickAsk, useQuickAskDrawn } from "@graview/primitives/pages";
import { useEffect } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { kindFacts } from "./facts.js";
import { DerivedForm } from "./form.js";
import { type PageContext, useStoreTick } from "./page-context.js";
import { PageMain, PageTitle } from "./page-shell.js";
import { pathOfPlace, placesOf } from "./page-places.js";
import { KindMark, ROWS_CSS, capitalize, eyebrow, h2, lede, link, listDrawn, pluralOf, quiet, rule } from "./page-typography.js";
import { pluralSlug, recordPath } from "./registry.js";

/**
 * `/search?q=` — WHAT THE WORDS FIND, grouped by kind.
 *
 * The scene's Find box and this page are one matcher and one address: the
 * same hits, the same why, the same `key:value` conditions. Each kind's
 * heading is a link to its list with the words carried, so "the three tasks
 * about the van" is one press from here and arranged from there. The record
 * is the destination; this page only says where things are.
 *
 * AND THE LAST LINE ASKS: words that are a question rather than a name find
 * little, so "Ask: ‘…’" opens the seat with them, where a seat is drawn.
 */
export function DefaultSearchPage<S extends AnySchema>({ context }: { context: PageContext<S> }) {
  const { store, brand, principal, invariantContext } = context;
  useStoreTick(store);
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  // Long text not here yet is asked for, and said to be read, before nothing is said to be found (Graview HQ feature:f-page-keeps-its-copy).
  const reading = useWholeTextFor(store, q);
  /* Reached by typing in the Find box: what is chosen here takes the search's place, and Back goes where Find was opened. */
  const fromFind = (useLocation().state as { found?: boolean } | null)?.found === true;
  const today = typeof invariantContext?.["today"] === "string" ? (invariantContext["today"] as string) : undefined;
  const found = search(store, q, {
    ...(principal ? { principal } : {}),
    // A place kept off the lists is not one to be found: still at its address, and drawn there, but not offered.
    places: placesOf(context).filter((place) => !place.hidden),
    flagged: new Set(store.violations(invariantContext).flatMap((violation) => violation.nodeIds)),
    ...(today ? { today } : {}),
    limit: 200,
  });
  const records = found.hits.filter((hit): hit is Extract<Hit, { about: "node" }> => hit.about === "node");
  const named = found.hits.filter((hit) => hit.about === "kind" || hit.about === "place" || hit.about === "rule");
  const kinds = [...new Set(records.map((hit) => hit.kind))];
  const asked = q.trim();
  const nothing = asked.length >= 2 && found.hits.length === 0 && !reading;
  const onlyKind = found.searched.kinds.length === 1 ? found.searched.kinds[0] : undefined;
  /*
   * WORDS THAT FOUND NOTHING ARE WHAT SOMEBODY COULD NOT FIND (Roadmap
   * f-friction-log): recorded once they settle — the box writes the address
   * at every keystroke, and "inv" on the way to "invoice" is no miss — as
   * the store's host keeps them, if it keeps them at all.
   */
  useEffect(() => {
    if (!nothing) return;
    const settled = setTimeout(() => recordFriction(store, { type: "search-miss", words: asked, ...(onlyKind ? { kind: onlyKind } : {}) }, principal), SEARCH_SETTLED_MS);
    return () => clearTimeout(settled);
  }, [store, asked, nothing, onlyKind, principal]);

  return (
    <PageMain context={context}>
      <style>{ROWS_CSS}</style>
      {/* The arrows walk the results, as they came from the Find box: up from the first goes back to the box. */}
      <HitKeys />
      <header style={{ display: "grid", gap: 12 }}>
        <p style={eyebrow}>Search</p>
        <PageTitle context={context} data-testid="search-heading">
          {asked.length === 0
            ? "Find anything by its name"
            : found.hits.length === 0
              ? <>Nothing here is called “{asked}”.</>
              : <>{countSentence(store, found.byKind)} for “{asked}”</>}
        </PageTitle>
        {asked.length > 0 ? (
          <p style={{ ...quiet, margin: 0 }} data-testid="search-searched">
            {describeSearched(store.schema, found.searched)}
            {found.conditions
              .filter((condition) => condition.key !== "is" && condition.admittedBy.length < found.searched.kinds.length)
              .map((condition) => (
                <span key={`${condition.key}:${condition.value}`}>
                  {" "}
                  {condition.key}:{condition.value} narrows{" "}
                  {condition.admittedBy.length === 0 ? "nothing here" : condition.admittedBy.map((kind) => pluralOf(store, kind).toLowerCase()).join(" and ")}.
                </span>
              ))}
          </p>
        ) : (
          <p style={lede}>
            Type in the box above. Words find the start of words in names and in what each record says;{" "}
            <code>done:false</code> and the like narrow as a list does, and <code>is:any</code> includes what is past.
          </p>
        )}
      </header>

      {named.length > 0 ? (
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }} data-testid="search-named">
          {named.filter((hit) => hit.about !== "kind" || listDrawn(context, hit.kind)).map((hit) => (
            <li key={`${hit.about}:${hit.about === "rule" ? hit.name : hit.about === "place" ? hit.as : hit.kind}`} data-testid="search-hit" data-about={hit.about}>
              {hit.about === "kind" ? (
                <Link replace={fromFind} to={`/${pluralSlug(store.schema, hit.kind)}`} style={link}>
                  {hit.label}
                  {hit.count > 0 ? <span style={quiet}> · {hit.count} match</span> : null}
                </Link>
              ) : hit.about === "place" ? (
                <Link replace={fromFind} to={pathOfPlace(context, hit)} style={link}>
                  Go to {hit.title}
                </Link>
              ) : hit.about === "rule" ? (
                <Link replace={fromFind} to="/problems" style={link}>
                  The rule “{hit.label}”
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {kinds.map((kind) => (
        // A track the width it was given, and words that break: a hit told apart by its VIN at a
        // reader's 200% was a word wider than a phone, and the whole page scrolled sideways.
        <section key={kind} className="graview-list" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }} data-testid="search-group" data-kind={kind}>
          <h2 className="graview-group-head" style={{ alignItems: "center" }}>
            <KindMark kind={kind} brand={brand} schema={store.schema} size={8} />
            {/* The heading is the kind's list, narrowed by the same words. */}
            {listDrawn(context, kind) ? (
              <Link to={`/${pluralSlug(store.schema, kind)}?${new URLSearchParams({ q: asked }).toString()}`} style={link} data-testid="search-kind-link">
                {pluralOf(store, kind)}
              </Link>
            ) : (
              <span>{pluralOf(store, kind)}</span>
            )}
            <span>{found.byKind[kind]}</span>
          </h2>
          <ul className="graview-rows">
            {records
              .filter((hit) => hit.kind === kind)
              .map((hit) => (
                <li key={hit.id} data-testid="search-hit" data-about="node" className="graview-row">
                  <Link replace={fromFind} to={recordPath(store.schema, kind, hit.id)} className="graview-row-title" {...(hit.label.length > 60 ? { title: hit.label } : {})}>
                    {hit.flagged ? <><span role="img" aria-label="Breaks a rule:" style={{ color: "var(--graview-warn)" }}>⚠</span>{" "}</> : null}
                    {hit.label}
                  </Link>
                  {hit.apart || !hit.current ? <span className="graview-row-glance">{[hit.apart, hit.current ? "" : "past"].filter(Boolean).join(" · ")}</span> : null}
                  <WhyLine why={hit.why} />
                </li>
              ))}
          </ul>
        </section>
      ))}

      {asked.length > 0 ? <AskTheSeat asked={asked} /> : null}

      {asked.length > 0 && found.hits.length === 0 ? (
        <SearchToCreate store={store} kinds={found.searched.kinds} words={found.words} {...(principal ? { principal } : {})} {...(invariantContext ? { invariantContext } : {})} />
      ) : null}
    </PageMain>
  );
}

/** How long words stand before a search that found nothing is recorded as a miss. */
const SEARCH_SETTLED_MS = 1500;

/** What made a hit a hit, when it was not the name: "Notes: …the van on Friday…". */
export function WhyLine({ why }: { why: Hit["why"] }) {
  // A record a near word found says so, and which word of it answered: "Near “florist” — Tags: flowers".
  if (why.strength === "near") {
    return (
      <span style={quiet} data-testid="search-why" data-near="">
        Near “{why.asked}”{why.field === "label" ? "" : ` — ${why.reading}: ${why.fragment}`}
      </span>
    );
  }
  if (why.field === "label") return null;
  return (
    <span style={quiet} data-testid="search-why">
      {why.reading}: {why.fragment}
    </span>
  );
}

function countSentence<S extends AnySchema>(store: Store<S>, byKind: Readonly<Record<string, number>>): string {
  const parts = Object.entries(byKind).map(
    ([kind, count]) => `${count} ${count === 1 ? nounOf(store.schema.tryDefinition(kind), kind) : pluralOf(store, kind).toLowerCase()}`,
  );
  if (parts.length === 0) return "Found";
  return parts.length === 1 ? capitalize(parts[0]!) : capitalize(`${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
}

/**
 * THE WAY FORWARD FROM NOTHING. Every act the seat may run that begins one
 * of the searched kinds and takes a name, offered with the words already in
 * it — "A task called “zzz”", pressed with the act's own title. Every piece is derived already: the
 * beginnings, the form, the policy.
 */
export interface Beginning<S extends AnySchema> {
  readonly kind: string;
  readonly affordance: Affordance;
  readonly mutation: AnyMutationDefinition<S>;
  /** The argument the words go into. */
  readonly arg: string;
}

export function beginningsFor<S extends AnySchema>(
  store: Store<S>,
  kinds: readonly string[],
  options: { readonly principal?: Principal; readonly invariantContext?: Readonly<Record<string, unknown>> } = {},
): readonly Beginning<S>[] {
  const out: Beginning<S>[] = [];
  for (const kind of kinds) {
    const facts = kindFacts(store, kind, {
      ...(options.principal ? { principal: options.principal } : {}),
      ...(options.invariantContext ? { context: options.invariantContext } : {}),
    });
    for (const beginning of beginningsFrom(store, kind, facts.actions.affordances)) {
      if (!out.some((held) => held.mutation.name === beginning.mutation.name)) out.push(beginning);
    }
  }
  return out;
}

/**
 * The same, from affordances a page already derived for the kind — a list
 * page has asked `kindFacts` once, and asking again on every keystroke of
 * its box is work for nothing.
 */
export function beginningsFrom<S extends AnySchema>(
  store: Store<S>,
  kind: string,
  affordances: readonly Affordance[],
): readonly Beginning<S>[] {
  const named = store.schema.tryDefinition(kind)?.fieldRoles?.["label"];
  const out: Beginning<S>[] = [];
  for (const affordance of affordances) {
    const mutation = store.allMutations().find((candidate) => candidate.name === affordance.mutation);
    if (!mutation || !(mutation.creates as readonly string[] | undefined)?.includes(kind)) continue;
    if (out.some((held) => held.mutation.name === mutation.name)) continue;
    const args = formFields(mutation.input).map((field) => field.name);
    const arg = args.includes("label") ? "label" : named && args.includes(named) ? named : undefined;
    if (!arg || affordance.args[arg] !== undefined) continue;
    out.push({ kind, affordance, mutation, arg });
  }
  return out;
}

export function SearchToCreate<S extends AnySchema>({
  store,
  kinds,
  words,
  principal,
  invariantContext,
}: {
  store: Store<S>;
  kinds: readonly string[];
  words: string;
  principal?: Principal;
  invariantContext?: Readonly<Record<string, unknown>>;
}) {
  const offered = beginningsFor(store, kinds, {
    ...(principal ? { principal } : {}),
    ...(invariantContext ? { invariantContext } : {}),
  });
  if (offered.length === 0 || words.trim().length === 0) return null;
  return (
    <div style={{ display: "grid", gap: 24 }} data-testid="search-to-create">
      {offered.map(({ kind, affordance, mutation, arg }) => (
        <section key={`${affordance.id}|${words}`} style={{ ...rule, display: "grid", gap: 14 }}>
          {/* The thing, named: an act's title need not say its kind ("Welcome them in"), so the heading does and the button keeps the act's own words. */}
          <h2 style={h2}>
            {capitalize(withArticle(nounOf(store.schema.tryDefinition(kind), kind)))} called “{words}”
          </h2>
          <DerivedForm
            store={store}
            mutation={mutation}
            prefilled={affordance.args}
            open={affordance.open}
            initial={{ [arg]: words }}
            {...(principal ? { principal } : {})}
          />
        </section>
      ))}
    </div>
  );
}

/** "Ask: ‘…’" — the words, asked of the quick ask, where the face draws one: answered on a card beside the page's heading. */
function AskTheSeat({ asked }: { readonly asked: string }) {
  const here = useGraviewIfAny();
  return here ? <AskLine asked={asked} desk={here.aiDesk} /> : null;
}

function AskLine({ asked, desk }: { readonly asked: string; readonly desk: AiDesk }) {
  const drawn = useQuickAskDrawn(desk);
  if (!drawn) return null;
  return (
    <p style={{ margin: 0 }}>
      <button
        type="button"
        data-testid="search-ask"
        onClick={(event) => openQuickAsk(desk, { pointed: { about: [] }, asked, returnTo: event.currentTarget })}
        style={{ ...link, font: "inherit", padding: 0, border: 0, background: "transparent", cursor: "pointer", textAlign: "start" }}
      >
        Ask: ‘{asked}’
      </button>
    </p>
  );
}

/** Up and down among the results, by the keyboard: the order they are read in. */
function HitKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Taken already — the Find box's own arrow onto the first result — is not taken twice.
      if (event.defaultPrevented || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const hits = [...document.querySelectorAll<HTMLAnchorElement>('[data-testid="search-hit"] a[href]')];
      const at = hits.indexOf(document.activeElement as HTMLAnchorElement);
      if (at < 0) return;
      event.preventDefault();
      if (event.key === "ArrowDown") hits[Math.min(hits.length - 1, at + 1)]?.focus();
      else if (at > 0) hits[at - 1]?.focus();
      else document.querySelector<HTMLInputElement>('[data-testid="nav-find"]')?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
