import { isArchived, isLeftAlone, isWithheld, labelOf, nounOf, type AnySchema, type Place, type Principal, type Violation } from "@graview/core";
import { changeInOneLine } from "@graview/core/words";
import { describeNode, keptInStepWith } from "@graview/core/words";
import { lineageWords } from "@graview/core/provenance";
import { DefaultViewElsewhere, RecordInteractionsDoor, EditableValue, Files, NotifyButton, pageSays, ROVING_ITEM, useLined, useRoving } from "@graview/primitives/pages";
import { PageOfItsOwn, bleeds, bleedsFull, isDefaultView, replacesPage, useGraviewIfAny, type ViewProps } from "@graview/react/provider";
import { ViewBoundary } from "@graview/react/drawing";
import type { ComponentType } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useRef, useState } from "react";
import { blankWritable, rankedRepairs, recordFacts } from "./facts.js";
import { fileFieldsOf } from "@graview/core/blocks";
import { DerivedForm } from "./form.js";
import { WithheldActs, withheldToldTo } from "./withheld-acts.js";
import { recordPath } from "./registry.js";
import { SceneLink, type PageContext, useStoreTick } from "./page-context.js";
import { pathOfPlace, placeKey, placesOf } from "./page-places.js";
import { ProblemSaid, Repairs } from "./page-problems.js";
import { FactSheet, LeadFacts, LABEL, QUIET_PRESS, ACT, relationsOutOfSight, useFactFold } from "./fact-sheet.js";
import { editableFields } from "@graview/tools/edit";
import { actsBeyondFacts, relationFacts, titleFieldOf } from "./fact-sheet-model.js";
import {
  button,
  h2,
  lede,
  link,
  onward,
  quiet,
  rule,
  whoDid,
} from "./page-typography.js";
import { Bleed, PageMain, PageTitle } from "./page-shell.js";
import { HeadTrail } from "./place-here.js";


/**
 * A record opens with the thing: its kind as an eyebrow, its name in the
 * display face, and what the declaration says it is. What is wrong with it
 * comes next, because it is the one thing a reader must not miss. Then the
 * facts, the things it is related to — each captioned in the declared
 * words for that relation — and, beneath the content, what can be done and
 * what has happened.
 */
const NO_PROBLEMS: readonly Violation[] = [];

export function DefaultRecordPage<S extends AnySchema>({ context }: { context: PageContext<S> }) {
  const { store, brand, principal, invariantContext } = context;
  const tick = useStoreTick(store);
  // A value is changed where it stands where the face provides the store its edits run through (a face handed views).
  const inPlace = useGraviewIfAny<S>() !== null;
  const params = useParams();
  /* The page the app draws by itself, though a view replaces it, reached under "Also as" (Roadmap f-make-any-page-better). */
  const builtIn = useSearchParams()[0].get("drawn") === "built-in";
  const id = decodeURIComponent(params["id"] ?? "");
  const facts = recordFacts(store, id, {
    ...(principal ? { principal } : {}),
    ...(invariantContext ? { context: invariantContext } : {}),
    // A blank this seat may fill is an empty slot where values are changed in place.
    ...(inPlace ? { blanks: blankWritable(store, id, principal) } : {}),
  });
  // Its problems, each with its rule's line once the words are here.
  const lined = useLined(store, facts?.violations ?? NO_PROBLEMS);
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  /** The act whose form was just done here: "Notify me when someone else does this" stands under the acts (Roadmap f-notify-subscriptions). */
  const [doneAct, setDoneAct] = useState<string | null>(null);
  /**
   * The record whose own view threw here, and at which version of the store: its page is drawn as it would be
   * without that view, its heading and its facts. Another record, or any change to the store, draws the view again.
   */
  const [threwOn, setThrewOn] = useState<{ readonly id: string; readonly tick: number } | null>(null);
  const threw = threwOn !== null && threwOn.id === id && threwOn.tick === tick;
  const actsHeading = useRef<HTMLHeadingElement | null>(null);
  /** The fields that lead this record's page (`display.page.lead`), as they were set when it was opened. */
  const leads = useRef<{ id: string; keys: ReadonlySet<string> }>({ id: "", keys: new Set() });
  const actForm = useRef<HTMLDivElement | null>(null);
  /** What the facts' "More fields" holds for this record: kept here, so the acts below know which relation rows are out of sight. */
  const fold = useFactFold(id);
  /*
   * THE ACTS ARE ONE STOP FOR TAB (`useRoving`), as a chosen card's are on
   * the scene: the arrows go along them and a letter to the next that
   * begins with it, where each act was a Tab stop of its own and the tenth
   * was ten Tabs from the first (the journeys' relate on the pages).
   */
  const roving = useRoving<HTMLDivElement>({ flow: "both", letters: true });
  /** The act that opened the form, given the keyboard back. */
  const backTo = (asked: string) => {
    const opener = actsHeading.current?.parentElement?.querySelector<HTMLElement>(`[data-affordance="${asked.replace(/["\\]/g, "\\$&")}"]`);
    // An act a fact's row now does (a tie made from here) leaves no opener, and maybe no acts: the keyboard goes to the facts, never <body>.
    (opener ?? actsHeading.current ?? document.querySelector<HTMLElement>('[data-testid="record-fields"]'))?.focus();
  };
  if (!facts) {
    return (
      <PageMain context={context}>
        <PageTitle context={context}>Nothing lives at this address.</PageTitle>
      </PageMain>
    );
  }
  const node = store.graph.getNode(id) as (Record<string, unknown> & { id: string; kind: string }) | undefined;
  const definition = store.schema.tryDefinition(facts.kind);
  // The declaration's own sentence for this thing, when it has one and it
  // says more than the name.
  const described = definition?.describe && node ? describeNode(definition, node) : null;
  const history = [...store.log.all()]
    // A change this seat may not see is not part of a record's history as told to it (FR-16).
    .filter((op) => !isWithheld(op) && (op.writes.includes(id) || op.reads.includes(id)))
    .slice(-8)
    .reverse();
  // The op that made this record, as this seat is told it: its lineage is the record's own (FR-172).
  const madeOn = store.log.all().find((op) => !isWithheld(op) && op.undoes === undefined && op.primitives.some((primitive) => primitive.op === "add-node" && primitive.node.id === id));
  /*
   * A repair is offered ONCE, beside the rule that named it. The derived
   * set still carries it — parity with the scene is a claim about the
   * facts, not the rendering — but listing it again under "what can be
   * done" is the same button twice on one page.
   */
  /*
   * AND WHAT THIS SEAT MAY PROPOSE AND MAY NOT RUN (Roadmap
   * f-proposals-for-review): offered beside the rest, its form's button
   * reading "Propose", rather than struck through.
   */
  const asking = principal ?? (store as { readonly seenFor?: Principal }).seenFor;
  const proposable = asking ? facts.actions.withheld.filter((affordance) => affordance.provider !== "invariant" && store.mayPropose({ name: affordance.mutation, args: { ...affordance.args } }, asking)) : [];
  // What it may not, as it is told: an act no role can take is a note for whoever may change the app, and nobody else's.
  const told = withheldToldTo(context, asking, facts.actions.withheld.filter((affordance) => !proposable.includes(affordance)));
  /*
   * THE KIND'S OWN PAGE VIEW, AT THE HEAD (FR-35). A view the app gave the
   * kind at one × full — a component, or a spec's `page` — is drawn under
   * the heading, where the scene draws it in focus. This page IS the
   * framework's own record, so a view that wraps the default
   * (`DefaultView`) draws only what it adds to it here.
   */
  const ownPage = context.views?.lookup(facts.kind, { cardinality: "one", fidelity: "full" });
  const PageView = ownPage !== undefined && !isDefaultView(ownPage) && !(builtIn && replacesPage(ownPage)) ? (ownPage as ComponentType<ViewProps<S>>) : undefined;
  /*
   * WHAT THE PAGE VIEW ALREADY SAYS IS NOT SAID AGAIN (FR-141). A kind's
   * declared page heads this record, and the facts and the related records
   * under it said its goal and its four topics a second time. The facts it
   * read and the records it listed are left out below; a relation left with
   * nothing to list has no heading.
   */
  const said = PageView && node && !threw ? pageSays(ownPage, node as never, store.graph as never) : undefined;
  /*
   * THE HEADING IS THE NAME, AND RENAMED WHERE IT STANDS (Roadmap
   * f-rename-in-place, f-facts-by-type): the field that holds the name —
   * `label`, a talk's `title` — is the heading's control where this seat may
   * change it, and is not said again among the facts.
   */
  const titleField = inPlace ? titleFieldOf(store, id, facts.label, principal) : undefined;
  const drawnFields = facts.fields.filter((field) => !said?.fields.has(field.key) && field.key !== titleField);
  /*
   * WHAT THE RECORD ASKS OF ITS READER LEADS THE PAGE WHERE IT IS SET
   * (Graview HQ feature:f-record-page-leads-with-what-it-asks): the kind's
   * `display.page.lead`, under the name and above its own view. HQ put
   * "Waiting on a human for" first for every feature, so a shipped one
   * opened on an empty prompt.
   */
  // Decided once a record: a lead filled from the fold stays where it was filled, and one emptied where it leads stays there, under the keyboard.
  if (leads.current.id !== id) leads.current = { id, keys: new Set(drawnFields.filter((field) => (definition?.display?.page?.lead ?? []).includes(field.key) && !field.blank).map((field) => field.key)) };
  const leading = drawnFields.filter((field) => leads.current.keys.has(field.key));
  // The sheet's: the rest.
  const fields = drawnFields.filter((field) => !leading.includes(field));
  /*
   * EACH RELATION AS A ROW OF THE FACTS (Roadmap f-facts-by-type): the ones
   * it has, and the ones an act here could give it, each with the act that
   * ties and unties it. What a view above already listed is left out; a
   * relation left with nothing to list and no way to add one is not drawn.
   */
  const relations = relationFacts(store, id, facts).flatMap((relation) => {
    if (!said) return [relation];
    const targets = relation.targets.filter((target) => !said.records.has(target.id));
    return targets.length > 0 || (relation.targets.length === 0 && relation.set) ? [{ ...relation, targets }] : [];
  });
  /*
   * WHAT CAN BE DONE BEYOND THE FACTS. An act whose whole effect is one
   * fact's control — "Mark it done" is the switch, "Move the date" the
   * date, "Rename" the heading, "Move it to another list" the list's chip —
   * is done there and not offered again below (`foldedActs`) — where the
   * face changes values in place; a face that only reads them offers every
   * act here.
   */
  // A relation's row behind the closed fold does not do its act: the act is offered here, so tying this record to another takes no press on "More fields".
  const outOfSight = relationsOutOfSight(fold, relations, inPlace);
  const beyond = !inPlace ? facts.actions : actsBeyondFacts(store, id, facts.actions, { fields: [...drawnFields.map((field) => field.key), ...(titleField ? [titleField] : [])], relations: relations.filter((relation) => !outOfSight.has(relation.key)), ...(principal ? { principal } : {}) });
  const offered = [...beyond.affordances.filter((affordance) => affordance.provider !== "invariant"), ...proposable];
  // An act's form open here whose act the facts now do (its row drawn as "More fields" opens) closes, and does not come back open with the act.
  if (open !== null && !offered.some((affordance) => affordance.id === open)) setOpen(null);
  /*
   * WHAT TAKES A RECORD AWAY WAITS ONE PRESS BEHIND THE REST (FR-173):
   * archive, merge and remove, the tail of the ranked list, behind "Show N
   * more". Drawn beside the record's own acts they stood between "Change
   * the song" and its form, and every keyboard walk to either crossed them.
   */
  const aside = offered.filter((affordance) => affordance.destructive || affordance.setsAside);
  // Nothing else left to offer, they are not held back behind a press that hides everything.
  const shown = more || aside.length < 2 || aside.length === offered.length ? offered : offered.filter((affordance) => !aside.includes(affordance));
  /*
   * A view that says it IS the record's page (FR-149: a worker view whose
   * manifest says `replaces: "page"`) is drawn alone under the heading,
   * with what is wrong and what has happened: no facts, no links, nothing
   * to be done but what it offers. Any other view sits above all of those.
   */
  // One that threw is no page: the record's own heading and facts are drawn around its panel, as a page without it would be.
  const whole = PageView !== undefined && replacesPage(ownPage) && !threw;
  /*
   * AND ONE THAT DRAWS ITS OWN HEADING (Roadmap f-replacing-view-own-heading):
   * a view that replaces the page and says `heading: "own"` titles the record
   * itself, so the head over it said the name twice. Nothing of the head is
   * drawn over it — the name, the kind's line, "In the scene", "Seen in" —
   * and the name is the page's heading still, said to a screen reader and
   * the keyboard only. The trail stays: a person keeps where they are.
   */
  const ownHeading = whole && node !== undefined && (ownPage as { ownHeading?: boolean }).ownHeading === true;
  /*
   * A file field that holds nothing yet is where one is put (FR-163): drawn where the face changes values in place and an act this seat may
   * run writes it — behind the facts' fold with the other empty fields, and never one the seat's sight keeps from it (`editableFields`).
   */
  const fileFields = inPlace ? fileFieldsOf(definition) : [];
  const writable = fileFields.length > 0 ? new Set(editableFields(store, id, principal ? { principal } : {}).map((field) => field.field)) : new Set<string>();
  const emptyFiles = fileFields.filter((key) => writable.has(key) && !said?.fields.has(key) && !(definition?.display?.hide ?? []).includes(key) && !hasFiles(node?.[key]));
  const unfilled = emptyFiles.length > 0;
  /*
   * WHERE IT IS SEEN: the pictures of its kind, or across it — never one
   * kept off the lists (`set-view-hidden`). A lens hidden is reached by its
   * address and a link, and listed nowhere; a record's page had listed the
   * hidden ones first, ahead of the pictures the app meant to show.
   */
  // THE OTHER SYSTEM IT IS KEPT IN STEP WITH: a Notion data source, a calendar or a Todoist project, and where it is there.
  const kept = node ? keptInStepWith(context.app?.connections, facts.kind, id) : undefined;
  const seenIn = placesOf(context).filter((place) => !place.hidden && (place.kind === facts.kind || place.across === facts.kind));
  // Across the whole page at every width, under the record's own heading, where the view says `bleed: "full"`.
  const full = PageView !== undefined && node !== undefined && bleedsFull(ownPage);

  return (
    <PageMain context={context} spans={full} {...(full && ownHeading ? { bleedTop: "full" as const } : {})}>
      <header style={{ display: "grid", gap: 12 }}>
        {/* Where it is (Roadmap gv-pages-where-am-i): its section, if the app named one, and its kind's list, over its name. */}
        <HeadTrail context={context} />
        {ownHeading ? (
          <PageTitle context={context} unseen>
            {facts.label}
          </PageTitle>
        ) : (
          <>
            {/* The name is changed where it stands, as the scene's record changes it: a shelf renamed on its page took "Change the category" (W-181). */}
            <PageTitle context={context}>{titleField ? <EditableValue<S> nodeId={id} field={titleField} value={facts.label} said={facts.label} /> : facts.label}</PageTitle>
            {described && described !== facts.label ? <p style={lede}>{described}</p> : null}
            {/* WHAT IT WAS MADE ON (FR-172): the record's own beginning, when its maker said what it was based on. */}
            {madeOn?.lineage ? (
              <p style={{ ...quiet, margin: 0 }} data-testid="record-lineage">
                Made by {whoDid(madeOn, principal, { graph: store.graph as never, schema: store.schema, ...(context.seats ? { seats: context.seats } : {}), ...(context.people ? { people: context.people } : {}) })}, {lineageWords(madeOn.lineage)}
              </p>
            ) : null}
            {/* Where it stands in the scene, and being told when it changes: quiet, beside each other, under the name — the name is the one thing to look at (Roadmap f-facts-by-type). */}
            <div style={{ ...quiet, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 20px" }} data-graview-record-asides="">
              <SceneLink context={context} stop={`#focus=${encodeURIComponent(id)}`} style={{ ...onward, ...quiet }} data-testid="spatial-link" />
              {/* NOTIFY ME (Roadmap f-notify-subscriptions): told when somebody else changes it, or does something to it. */}
              {inPlace && node ? (
                <NotifyButton
                  choices={[{ on: "changed", record: id }, { on: "act", record: id }, { on: "reaches", kind: facts.kind, condition: "", record: id }]}
                  label="Notify me when this changes"
                  testId="record-notify"
                  style={QUIET_PRESS}
                />
              ) : null}
            </div>
            {seenIn.length > 0 ? <SeenIn context={context} places={seenIn} /> : null}
            {kept ? (
              <p style={{ ...quiet, margin: 0 }} data-testid="record-kept-in-step" data-graview-system={kept.system}>
                Kept in step with {kept.words}
                {kept.href ? (
                  <>
                    {" · "}
                    <a href={kept.href} target="_blank" rel="noopener noreferrer" style={link}>
                      Open in {{ notion: "Notion", "google-calendar": "Google Calendar", todoist: "Todoist" }[kept.system]}
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </>
        )}
      </header>

      {node && isArchived(node) ? <ArchivedSaid context={context} id={id} kind={facts.kind} /> : null}
      {node && isLeftAlone(store, id) ? <LeftAloneSaid context={context} id={id} kind={facts.kind} /> : null}

      {!whole ? <LeadFacts<S> id={id} node={node} fields={leading} inPlace={inPlace} /> : null}

      {PageView && node ? (
        // The whole page a view's (`whole`): the one face puts what the record is connected to where it is seen without scrolling past the view.
        <section data-testid="record-view" {...(whole ? { "data-graview-whole-view": "" } : {})} style={{ display: "grid", minWidth: 0 }}>
          <DefaultViewElsewhere>
            {/* Edge to edge on a phone, where the view says `bleed` (Bleed). */}
            <Bleed when={bleeds(ownPage)} full={full}>
              {/* A view that throws says so in its own slot, and the slot is the column again; the record's facts stand under it. */}
              {/* Keyed by the record, so a panel one record's view left is not what the next record's page opens on. */}
              <ViewBoundary key={id} kind={facts.kind} view={`This ${nounOf(definition, facts.kind)}'s view`} said="" reset={[tick]} onCaught={() => setThrewOn({ id, tick })}>
                <PageOfItsOwn.Provider value={`record ${id}`}>
                  <PageView node={node as never} cardinality="one" fidelity="full" mode="fullscreen" selected={false} {...(facts.violations.length > 0 ? { flagged: [id] } : {})} />
                </PageOfItsOwn.Provider>
              </ViewBoundary>
            </Bleed>
          </DefaultViewElsewhere>
          {whole ? (
            <p style={{ margin: "8px 0 0", color: "var(--graview-ink-muted)", fontSize: "0.875rem" }} data-testid="record-original">
              <Link to={`${recordPath(store.schema, facts.kind, id)}?drawn=built-in`} style={{ color: "inherit" }} data-testid="built-in-page" aria-label="The original page">
                Original
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {facts.violations.length > 0 ? (
        <section
          data-testid="record-violations"
          style={{
            display: "grid",
            gap: 12,
            padding: "16px 18px",
            // One hairline all round and the tinted panel (FR-236): no thick border on one side.
            border: "1px solid var(--graview-edge)",
            background: "var(--graview-panel-warning)",
            borderRadius: "var(--graview-radius, 12px)",
          }}
        >
          {lined.map((violation, index) => (
            <div key={index} style={{ display: "grid", gap: 8 }}>
              {/* The rule's shape with this record's values; the page already names the record. */}
              <ProblemSaid violation={violation} schema={store.schema} {...(brand ? { brand } : {})} />

              {/* Ranked by the same derivation the strip reads: this
                  record's own repair leads, whichever subject the rule
                  happened to walk first. */}
              <Repairs<S>
                store={store}
                repairs={rankedRepairs(facts.actions, violation.repairs)}
                {...(principal ? { principal } : {})}
              />
            </div>
          ))}
        </section>
      ) : null}

      {/*
        * THE FACTS, AS ONE SHEET (Roadmap f-facts-by-type): each field drawn
        * and changed by its type, in the sections the kind's page declares
        * (FR-148), and each relation a row of chips — the ones it has, and
        * the ones an act here could give it.
        */}
      {!whole && (fields.length > 0 || unfilled || relations.length > 0) ? (
        <FactSheet<S> context={context} id={id} facts={facts} fields={fields} relations={relations} inPlace={inPlace} style={rule} fold={fold} emptyFiles={emptyFiles} files={(keys) => <Files as="unfilled" nodeId={id} skip={fileFields.filter((key) => !keys.includes(key))} labelStyle={LABEL} style={{ gap: 4 }} />} />
      ) : null}

      {!whole && (offered.length > 0 || told.length > 0) ? (
        <section style={{ ...rule, display: "grid", gap: 14 }} data-testid="record-actions">
          <h2 style={h2} ref={actsHeading} tabIndex={-1}>What can be done</h2>
          {/* A QUIET LIST, NOT A WALL OF BUTTONS (Roadmap f-facts-by-type): what the facts cannot say, one under another. */}
          <div role="toolbar" aria-label="What can be done" aria-orientation="vertical" {...roving} style={{ display: "grid", justifyItems: "start", gap: 2 }}>
            {shown.map((affordance) => {
              const opened = open === affordance.id;
              return (
                <button
                  key={affordance.id}
                  type="button"
                  /*
                   * The derivation's own name and place, carried onto the
                   * page. The strip and the pointer menu already marked
                   * their rows this way; this face rendered the same
                   * ranked list anonymously, so nothing could check that
                   * the three agree about what comes first.
                   */
                  data-affordance={affordance.id}
                  data-rank={affordance.rank}
                  // The act it runs, so a right-click on it can offer "Notify me when someone does this" (Roadmap f-notify-subscriptions).
                  data-graview-act={affordance.mutation}
                  {...{ [ROVING_ITEM]: "" }}
                  // Shown by "Show N more", the first of them takes the keyboard, never <body>.
                  autoFocus={more && affordance === aside[0]}
                  aria-expanded={opened}
                  onClick={() => setOpen(opened ? null : affordance.id)}
                  style={{ ...ACT, ...(opened ? { color: "var(--graview-accent)" } : {}) }}
                >
                  {affordance.label}
                </button>
              );
            })}
            {shown.length < offered.length ? (
              <button type="button" aria-expanded={false} onClick={() => setMore(true)} style={{ ...ACT, ...quiet }} data-testid="record-actions-more" {...{ [ROVING_ITEM]: "" }}>
                Show {offered.length - shown.length} more
              </button>
            ) : null}
          </div>
          {offered.map((affordance) => {
            if (open !== affordance.id) return null;
            const mutation = store.allMutations().find((m) => m.name === affordance.mutation);
            if (!mutation) return null;
            return (
              <div
                key={affordance.id}
                ref={actForm}
                // Escape puts the form away and gives the keyboard back to the act that opened it.
                onKeyDown={(event) => {
                  if (event.key !== "Escape" || event.defaultPrevented) return;
                  event.preventDefault();
                  setOpen(null);
                  const asked = affordance.id;
                  requestAnimationFrame(() => backTo(asked));
                }}
                style={{
                  display: "grid",
                  gap: 10,
                  padding: 18,
                  border: "1px solid var(--graview-edge)",
                  borderRadius: "var(--graview-radius, 12px)",
                  background: "var(--graview-panel)",
                }}
              >
                <h3 style={h2}>{affordance.label}</h3>
                {mutation.description ? <p style={{ ...quiet, margin: 0 }}>{mutation.description}</p> : null}
                <DerivedForm
                  store={store}
                  mutation={mutation}
                  prefilled={affordance.args}
                  // The candidates the derivation narrowed, not every node.
                  open={affordance.open}
                  // The button says what the heading says: this end's words.
                  label={affordance.label}
                  /*
                   * THE KEYBOARD GOES INTO THE FORM IT OPENED, at what it
                   * asks, as a list's own beginning does: a reader heard
                   * "expanded" and then had to find the form by hand, past
                   * every act after it.
                   */
                  autoFocus
                  onDone={() => {
                    setOpen(null);
                    setDoneAct(affordance.mutation);
                    /*
                     * THE KEYBOARD GOES BACK TO THE ACT THAT ASKED. The form
                     * unmounts on done and took the keyboard to <body>; the
                     * button that opened it is where it belongs, and when the
                     * act is no longer offered, the heading of the acts.
                     */
                    const asked = affordance.id;
                    requestAnimationFrame(() => backTo(asked));
                  }}
                  {...(principal ? { principal } : {})}
                />
              </div>
            );
          })}
          {/* After an act's form is done: told the next time somebody else does it here. */}
          {inPlace && doneAct !== null && open === null ? (
            <NotifyButton
              choices={[{ on: "act", act: doneAct, record: id }, { on: "act", act: doneAct }]}
              label="Notify me when someone else does this"
              testId="notify-after-act"
              style={{ ...button, ...quiet, justifySelf: "start" }}
            />
          ) : null}
          <WithheldActs context={context} withheld={told} />
        </section>
      ) : null}

      {/* What AI was asked about it and what came of it (Roadmap f-activity-ai-entries): none where AI is off. */}
      {inPlace ? <RecordInteractionsDoor id={id} style={rule} headingStyle={h2} /> : null}
      {history.length > 0 ? (
        <section style={{ ...rule, display: "grid", gap: 10 }} data-testid="record-history">
          <h2 style={h2}>What has happened</h2>
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
            {history.map((op) => (
              <li key={op.id} style={quiet}>
                <span style={{ color: "var(--graview-ink)" }}>{changeInOneLine(store, op.intent, [op])}</span>
                {/* What it was based on, when its maker said (FR-172). */}
                {op.lineage ? <span data-graview-lineage=""> · {lineageWords(op.lineage)}</span> : null} — {whoDid(op, principal, { graph: store.graph as never, schema: store.schema, ...(context.seats ? { seats: context.seats } : {}), ...(context.people ? { people: context.people } : {}) })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageMain>
  );
}

/**
 * WHERE IT IS SEEN: the pictures this kind of thing appears in, each once,
 * as a link to its page — the record's own "In the scene" above says where
 * it stands there (Roadmap f-seen-in-phone-length: ten places, each with an
 * arrow to the scene beside it, were five lines and twenty stops on a
 * phone before the record's view). On a phone, past four, the first three
 * are said and a button says how many more, and opens them.
 */
function SeenIn<S extends AnySchema>({ context, places }: { context: PageContext<S>; places: readonly Place[] }) {
  const [open, setOpen] = useState(false);
  const said = useRef<HTMLParagraphElement>(null);
  // One more is said, not folded: a button for a single place is no shorter than the place.
  const more = open || places.length <= SEEN_FIRST + 1 ? 0 : places.length - SEEN_FIRST;
  return (
    <p ref={said} style={{ ...quiet, margin: 0 }} data-testid="seen-in" {...(open ? { "data-open": "" } : {})}>
      Seen in:{" "}
      {places.map((place, index) => (
        <span key={placeKey(place)} {...(more > 0 && index >= SEEN_FIRST ? { "data-graview-later": "" } : {})}>
          {index > 0 ? <span aria-hidden="true"> · </span> : null}
          <Link to={pathOfPlace(context, place)} style={link}>
            {place.title}
          </Link>
        </span>
      ))}
      {more > 0 ? (
        <>
          {" "}
          <button type="button" data-graview-seen-more="" aria-expanded="false" style={{ ...link, ...quiet, font: "inherit", background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => {
              setOpen(true);
              // The button goes with what it opened: the keyboard goes on to the first place it opened, never to the page's body.
              requestAnimationFrame(() => said.current?.querySelectorAll<HTMLElement>("a")[SEEN_FIRST]?.focus());
            }}>
            {more} more
          </button>
          <style>{SEEN_CSS}</style>
        </>
      ) : null}
    </p>
  );
}
const SEEN_FIRST = 3;
const SEEN_CSS = `[data-graview-seen-more]{display:none!important}@media (max-width:680px){[data-graview-seen-more]{display:inline!important}[data-testid=seen-in] [data-graview-later]{display:none}}`;

/**
 * A RECORD A PERSON SAID TO LEAVE ALONE SAYS SO, AT THE HEAD OF ITS PAGE:
 * nothing automated changes it — the app's own actor passes it by — and
 * the way to let it be tidied again, where the seat may take it. Set from
 * "What can be done", as any act is.
 */
function LeftAloneSaid<S extends AnySchema>({ context, id, kind }: { context: PageContext<S>; id: string; kind: string }) {
  const { store, principal } = context;
  const call = { name: `allow-tidying-${kind}`, args: { id } };
  const may = store.allMutations().some((mutation) => mutation.name === call.name) && store.permits(call, principal).ok;
  return (
    <section
      data-testid="record-left-alone"
      style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "12px 16px", border: "1px solid var(--graview-edge)", borderRadius: "var(--graview-radius, 12px)", background: "var(--graview-panel)" }}
    >
      <p style={{ margin: 0, flex: "1 1 16rem" }}>
        <strong>Left alone.</strong> Nothing automated changes it; tidying passes it by.
      </p>
      {may ? (
        <button type="button" style={button} data-testid="allow-tidying" onClick={() => store.apply(call, principal ? { author: principal } : {})}>
          Allow tidying again
        </button>
      ) : null}
    </section>
  );
}

/**
 * AN ARCHIVED RECORD SAYS SO, AT THE HEAD OF ITS PAGE (FR-173): kept, with
 * its fields, ties and history, and out of lists and counts — and the way
 * back, where the seat may take it. A merged record names the one it went
 * into, from its op.
 */
function ArchivedSaid<S extends AnySchema>({ context, id, kind }: { context: PageContext<S>; id: string; kind: string }) {
  const { store, principal } = context;
  const call = { name: `unarchive-${kind}`, args: { id } };
  const may = store.allMutations().some((mutation) => mutation.name === call.name) && store.permits(call, principal).ok;
  const merged = [...store.log.all()].reverse().find((op) => !isWithheld(op) && op.mergedInto !== undefined && op.writes.includes(id));
  const into = merged?.mergedInto !== undefined ? store.graph.getNode(merged.mergedInto) : undefined;
  return (
    <section
      data-testid="record-archived"
      style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "12px 16px", border: "1px solid var(--graview-edge)", borderRadius: "var(--graview-radius, 12px)", background: "var(--graview-panel)" }}
    >
      <p style={{ margin: 0, flex: "1 1 16rem" }}>
        <strong>Archived.</strong> Kept with its ties and history, and out of lists, counts and rules.
        {into ? (
          <>
            {" "}Merged into <Link to={recordPath(store.schema, into.kind, into.id)} style={link}>{labelOf(store.schema.tryDefinition(into.kind), into as never)}</Link>.
          </>
        ) : null}
      </p>
      {may ? (
        <button type="button" style={button} data-testid="bring-it-back" onClick={() => store.apply(call, principal ? { author: principal } : {})}>
          Bring it back
        </button>
      ) : null}
    </section>
  );
}

/** Whether a file field holds a file (FR-162): one, or a list with any in it. */
function hasFiles(value: unknown): boolean {
  return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== "";
}
