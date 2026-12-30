import { defOf, labelOf, listSeenBy, type AnySchema, type ReadableField } from "@graview/core";
import { pageSections, failureWords, tellApart } from "@graview/core/words";
import { linkProvenance } from "@graview/core/provenance";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import type { RecordFacts } from "./facts.js";
import type { RelationFact } from "./fact-sheet-model.js";
import type { PageContext } from "./page-context.js";
import { ProvisionalMark } from "./page-provisional.js";
import { KindMark, h2, link, Onward, onward, pluralOf, quiet } from "./page-typography.js";
import { RecordField } from "./record-field.js";
// Drawn with the sheet, not fetched behind a door: a door of its own split a chunk a hosted page loads first (one more up front), for under 2 KB.
import RelationPicker from "./relation-picker.js";
import { pluralSlug, recordPath } from "./registry.js";

/*
 * THE FACTS AS A SHEET (Roadmap f-facts-by-type).
 *
 * Labels in a column on the left, each value or its control on the right —
 * a switch for a yes or no, a day with its weekday and how far off it is, a
 * choice's options, a relation's records as chips that open them — and on
 * a phone each label over its value. Nothing boxed but a chip; spacing
 * where there were borders. Every change is still the act the framework
 * found, so it is judged, kept in the history, and can be taken back.
 *
 * WHAT IS EMPTY WAITS BEHIND ONE PRESS (Graview HQ
 * feature:f-record-page-leads-with-what-it-asks). Every empty field a seat
 * could fill was drawn as a prompt where it stood — "Add public id", "Add
 * target", "Add waiting on a human for" — so a reader waded through a form
 * to find the few facts there were. The empty fields, the relations with
 * none yet and the file fields with no file are behind "More fields", one
 * press for someone filling them in; a field the kind cannot be without
 * stays where it stands, marked "Needed". Only what this seat may fill is
 * there at all (`blankWritable`), so a reader is offered no fold, and a
 * field its sight keeps from it is never named or counted.
 */


export interface FactSheetProps<S extends AnySchema> {
  readonly context: PageContext<S>;
  readonly id: string;
  readonly facts: RecordFacts;
  /** The facts drawn: the record's, less what a view above already said. */
  readonly fields: readonly ReadableField[];
  /** The relations drawn as rows (`relationFacts`). */
  readonly relations: readonly RelationFact[];
  /** Whether values are changed where they stand (a face handed the store its edits run through). */
  readonly inPlace: boolean;
  /** The sheet's heading; "The facts", in the page's heading style, unless a design says its own. */
  readonly heading?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** The file fields with no file yet that this seat may fill (FR-163): counted with the empty fields, drawn by `files`. */
  readonly emptyFiles?: readonly string[];
  /** Draws the given file fields, each as the way to put a file there. */
  readonly files?: (keys: readonly string[]) => ReactNode;
  /**
   * The fold's state, where the page around the sheet asks what it holds
   * (`useFactFold`): the page's acts offer what a relation behind the closed
   * fold would add. Unsaid, the sheet keeps its own.
   */
  readonly fold?: FactFold;
}

/**
 * WHAT THE FACTS' FOLD HOLDS, for one record: what was put behind it when it
 * was opened (`held`, none while it is closed), and what the sheet has drawn
 * where it stands, which never slips into the fold. Kept by the page that
 * draws the sheet where the page asks what is out of sight
 * (`relationsOutOfSight`), else by the sheet.
 */
export interface FactFold {
  readonly held: ReadonlySet<string> | null;
  readonly drawn: Set<string>;
  readonly open: (keys: ReadonlySet<string>) => void;
  readonly close: () => void;
}

export function useFactFold(id: string): FactFold {
  /** What the fold held when it was opened, for which record: kept in it while it is open, so a field filled there stays under the keyboard. */
  const [opened, setOpened] = useState<{ readonly id: string; readonly keys: ReadonlySet<string> } | null>(null);
  /*
   * What this record's sheet has drawn where it stands: a value emptied
   * there, a relation's last record or a field's last file taken off, stays
   * where it was, under the keyboard that emptied it, rather than slipping
   * into the fold.
   */
  const drawn = useRef<{ id: string; keys: Set<string> }>({ id, keys: new Set() });
  if (drawn.current.id !== id) drawn.current = { id, keys: new Set() };
  return {
    held: opened?.id === id ? opened.keys : null,
    drawn: drawn.current.keys,
    open: (keys) => setOpened({ id, keys }),
    close: () => setOpened(null),
  };
}

/** Whether a relation waits behind the fold while it is closed: none yet, and this seat may add one where values change in place. */
function foldsAway(fold: FactFold, relation: RelationFact, inPlace: boolean): boolean {
  return relation.targets.length === 0 && inPlace && relation.set !== undefined && !fold.drawn.has(relation.key);
}

/**
 * THE RELATIONS THE CLOSED FOLD KEEPS OUT OF SIGHT, by key. The act that
 * ties one ("This has to happen first") is done from its row where the row
 * is drawn; while the row is behind "More fields" the page offers the act
 * among its own, so tying a record to another is never a press on a fold a
 * person had no reason to open. Open, the fold draws every row it holds.
 */
export function relationsOutOfSight(fold: FactFold, relations: readonly RelationFact[], inPlace: boolean): ReadonlySet<string> {
  if (fold.held) return new Set();
  return new Set(relations.filter((relation) => foldsAway(fold, relation, inPlace)).map((relation) => relation.key));
}

export function FactSheet<S extends AnySchema>({ context, id, facts, fields, relations, inPlace, heading, className, style, emptyFiles = [], files, fold: given }: FactSheetProps<S>) {
  const { store } = context;
  const own = useFactFold(id);
  const fold = given ?? own;
  const held = fold.held;
  const panel = useId();
  const sheetRef = useRef<HTMLElement | null>(null);
  const node = store.graph.getNode(id) as Record<string, unknown> | undefined;
  const definition = store.schema.tryDefinition(facts.kind);
  const shape = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  /*
   * LATE IS A RULE'S WORD, NOT THE CALENDAR'S: a date is drawn in the
   * warning color where a problem with this record asks for that field
   * again ("Give it a new date"), never merely for being past.
   */
  const late = new Set(
    facts.violations.flatMap((violation) =>
      violation.repairs.filter((repair) => Object.values(repair.args ?? {}).includes(id)).flatMap((repair) => repair.missing ?? []),
    ),
  );
  const required = (field: ReadableField) => field.blank === true && isRequired(shape[field.key]);
  // Empty, and nothing this seat may do about it, a relation is not said: "None" is no fact.
  const emptyRelation = (relation: RelationFact) => relation.targets.length === 0;
  const fileKeys = inPlace && files ? emptyFiles : [];
  const empty = [
    ...fields.filter((field) => field.blank === true && !required(field)).map((field) => field.key),
    ...relations.filter((relation) => foldsAway(fold, relation, inPlace)).map((relation) => relation.key),
    ...fileKeys,
  ].filter((key) => !fold.drawn.has(key));
  const folded = (key: string) => (held ? held.has(key) : empty.includes(key));
  const sheet = fields.filter((field) => !folded(field.key));
  const rows = relations.filter((relation) => !folded(relation.key) && (!emptyRelation(relation) || (inPlace && relation.set)));
  const inlineFiles = fileKeys.filter((key) => !folded(key));
  const behind = { fields: fields.filter((field) => folded(field.key)), relations: relations.filter((relation) => folded(relation.key)), files: fileKeys.filter((key) => folded(key)) };
  const count = empty.length;
  if (sheet.length === 0 && rows.length === 0 && inlineFiles.length === 0 && count === 0 && !held) return null;
  for (const key of [...sheet.map((field) => field.key), ...rows.map((relation) => relation.key), ...inlineFiles]) fold.drawn.add(key);
  const toggle = () => {
    if (!held) return fold.open(new Set(empty));
    fold.close();
    // Nothing left to fill, the press goes with the fold: the keyboard goes to the facts, never <body>.
    if (count === 0) requestAnimationFrame(() => sheetRef.current?.focus());
  };
  return (
    <section ref={sheetRef} tabIndex={-1} data-testid="record-fields" data-graview-fact-sheet="" className={className} style={{ display: "grid", gap: 16, minWidth: 0, outline: "none", ...style }}>
      <style>{SHEET_CSS}</style>
      {heading ?? <h2 style={h2}>The facts</h2>}
      {/*
        * IN THE SECTIONS THE KIND'S PAGE DECLARES (FR-148) — its first
        * fields, each group under its title, the rest under "Details" — or,
        * unsaid, in declared order.
        */}
      {pageSections(definition, sheet).map((section, index) => (
        <div key={index} style={{ display: "grid", gap: 8, minWidth: 0 }}>
          {section.title ? (
            <h3 data-graview-field-group={section.title} style={GROUP}>
              {section.title}
            </h3>
          ) : null}
          <dl data-graview-sheet="">
            {section.fields.map((field) => (
              <RecordField<S>
                key={field.key}
                nodeId={id}
                node={node}
                field={field}
                inPlace={inPlace}
                labelStyle={LABEL}
                late={late.has(field.key)}
                required={required(field)}
              />
            ))}
          </dl>
        </div>
      ))}
      {inlineFiles.length > 0 && files ? <dl data-graview-sheet="">{files(inlineFiles)}</dl> : null}
      {rows.length > 0 ? (
        <dl data-graview-sheet="" data-graview-relations="">
          {rows.map((relation) => (
            <RelationRow key={relation.key} context={context} id={id} relation={relation} inPlace={inPlace} />
          ))}
        </dl>
      ) : null}
      {count > 0 || held ? (
        <div data-graview-empty-fold="" style={{ display: "grid", gap: 12, minWidth: 0 }}>
          <button
            type="button"
            data-testid="record-empty-fields"
            aria-expanded={held !== null}
            {...(held ? { "aria-controls": panel } : {})}
            onClick={toggle}
            style={{ ...QUIET_PRESS, justifySelf: "start", color: "var(--graview-ink-muted)" }}
          >
            {held ? "Fewer fields" : `More fields (${count} empty)`}
          </button>
          {held ? (
            <div id={panel} data-graview-empty-fields="" style={{ display: "grid", gap: 12, minWidth: 0 }}>
              {behind.fields.length > 0 ? (
                <dl data-graview-sheet="">
                  {behind.fields.map((field) => (
                    <RecordField<S> key={field.key} nodeId={id} node={node} field={field} inPlace={inPlace} labelStyle={LABEL} late={late.has(field.key)} />
                  ))}
                </dl>
              ) : null}
              {behind.files.length > 0 && files ? <dl data-graview-sheet="">{files(behind.files)}</dl> : null}
              {behind.relations.length > 0 ? (
                <dl data-graview-sheet="" data-graview-relations="">
                  {behind.relations.map((relation) => (
                    <RelationRow key={relation.key} context={context} id={id} relation={relation} inPlace={inPlace} />
                  ))}
                </dl>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/**
 * WHAT LEADS A RECORD'S PAGE WHERE IT IS SET (`display.page.lead`): what the
 * record asks of its reader — a feature's "Waiting on a human for" — under
 * its name, above the kind's own view and the facts, each drawn and changed
 * as the facts draw it. Unset, it is not said here; someone who may fill it
 * finds it behind the facts' fold.
 */
export function LeadFacts<S extends AnySchema>({ id, node, fields, inPlace }: { id: string; node: Record<string, unknown> | undefined; fields: readonly ReadableField[]; inPlace: boolean }) {
  if (fields.length === 0) return null;
  return (
    <section data-testid="record-lead" style={{ display: "grid", gap: 8, minWidth: 0 }}>
      <style>{SHEET_CSS}</style>
      <dl data-graview-sheet="">
        {fields.map((field) => (
          <RecordField<S> key={field.key} nodeId={id} node={node} field={field} inPlace={inPlace} labelStyle={LABEL} />
        ))}
      </dl>
    </section>
  );
}

/** The records a relation's picker may name, less those already tied, each by its name and what tells it from a namesake, in order. */
function pickable<S extends AnySchema>(store: PageContext<S>["store"], candidates: readonly string[], tied: readonly string[]) {
  const nodes = candidates.filter((id) => !tied.includes(id)).flatMap((id) => {
    const node = store.graph.getNode(id) as ({ id: string; kind: string } & Record<string, unknown>) | undefined;
    return node ? [node] : [];
  });
  const apart = tellApart(nodes, (kind) => store.schema.tryDefinition(kind));
  return nodes.map((node) => ({ id: node.id, label: labelOf(store.schema.tryDefinition(node.kind), node), apart: apart.get(node.id) })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Whether a declared field must hold a value: not optional, nullable or defaulted. */
function isRequired(schema: unknown): boolean {
  const type = (defOf(schema) as { type?: string } | undefined)?.type;
  return type !== undefined && type !== "optional" && type !== "nullable" && type !== "default";
}

/**
 * ONE RELATION, AS A ROW: its records as chips, each opening its record;
 * one held alone changed from its chip ("Someday ▾"), several added to and
 * removed from — each through the act the declaration says makes or breaks
 * the tie, run with the record picked.
 */
function RelationRow<S extends AnySchema>({ context, id, relation, inPlace }: { context: PageContext<S>; id: string; relation: RelationFact; inPlace: boolean }) {
  const { store, brand, principal } = context;
  const [picking, setPicking] = useState(false);
  const [refused, setRefused] = useState<string | undefined>(undefined);
  const row = useRef<HTMLDivElement | null>(null);
  const set = inPlace ? relation.set : undefined;
  const remove = inPlace ? relation.remove : undefined;
  /** Where the keyboard goes once the row has changed: the press that changes it again, else its first record. */
  const settle = () =>
    requestAnimationFrame(() => {
      // Only where the keyboard was lost with what it pressed: a press made since keeps it.
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      const here = row.current;
      (here?.querySelector<HTMLElement>("[data-graview-relation-set]") ?? here?.querySelector<HTMLElement>("a, button"))?.focus();
    });
  const run = (call: { name: string; args: Record<string, unknown> }) => {
    try {
      store.apply(call, principal ? { author: principal } : {});
      setRefused(undefined);
    } catch (error) {
      setRefused(failureWords(store.schema, store.allMutations(), error));
    }
  };
  const empty = relation.targets.length === 0;
  // The way to add one says it in the act's own words ("This has to happen first", "Add a presenter"): what pressing it does, named as the app named it.
  const opener = (text: string) => (
    <button
      type="button"
      data-graview-relation-set={set!.affordance.mutation}
      aria-expanded={picking}
      title={`${set!.affordance.label} — an act, so it is in the history and can be taken back`}
      onClick={() => {
        setRefused(undefined);
        setPicking(!picking);
      }}
      style={ADD}
    >
      {text}
    </button>
  );
  return (
    <div ref={row} data-graview-relation={relation.edgeKind} data-graview-direction={relation.direction} {...(relation.one ? { "data-graview-one": "" } : {})}>
      <dt style={LABEL}>{relation.label}</dt>
      <dd style={{ margin: 0, minWidth: 0 }}>
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          {relation.targets.map((target) => {
            // A link made less than sure and not yet kept by a person is marked as such (FR-172).
            const provenance = linkProvenance(store, relation.direction === "in" ? { kind: relation.edgeKind, from: target.id, to: id } : { kind: relation.edgeKind, from: id, to: target.id });
            return (
              <span key={target.id} data-graview-chip={target.id} style={CHIP}>
                <KindMark kind={target.kind} {...(brand ? { brand } : {})} schema={store.schema} size={6} />
                <Link to={recordPath(store.schema, target.kind, target.id)} style={CHIP_LINK}>
                  {target.label}
                  {target.apart ? <span style={{ color: "var(--graview-ink-muted)" }}> · {target.apart}</span> : null}
                </Link>
                {provenance?.provisional ? <ProvisionalMark store={store} link={provenance} {...(principal ? { principal } : {})} /> : null}
                {/* One held alone is changed from its chip. */}
                {relation.one && set ? (
                  <button
                    type="button"
                    data-graview-relation-set={set.affordance.mutation}
                    aria-label={set.affordance.label}
                    aria-expanded={picking}
                    title={`${set.affordance.label} — an act, so it is in the history and can be taken back`}
                    onClick={() => {
                      setRefused(undefined);
                      setPicking(!picking);
                    }}
                    style={CARET}
                  >
                    <span aria-hidden="true">▾</span>
                  </button>
                ) : null}
                {/* One of several is taken off by the act that unties it, named for it. */}
                {!relation.one && remove ? (
                  <button
                    type="button"
                    data-graview-relation-remove={remove.affordance.mutation}
                    aria-label={`${remove.affordance.label}: ${target.label}`}
                    title={`${remove.affordance.label} — an act, so it is in the history and can be taken back`}
                    onClick={() => {
                      run({ name: remove.affordance.mutation, args: { ...remove.affordance.args, [remove.arg]: target.id } });
                      settle();
                    }}
                    style={CARET}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                ) : null}
              </span>
            );
          })}
          {/* None yet, or room for another: the way to add one, quiet beside what is there, in the act's own words. */}
          {set && (empty || !relation.one) ? opener(set.affordance.label) : null}
          {empty && !set ? <span style={{ color: "var(--graview-ink-faint)" }}>None</span> : null}
          {refused ? (
            <span role="status" data-graview-refused={relation.edgeKind} style={{ fontSize: "0.75rem", color: "var(--graview-ink-muted)" }}>
              {refused}
            </span>
          ) : null}
        </span>
        {picking && set ? (
            <RelationPicker
              label={set.affordance.label}
              offered={pickable(store, set.candidates, relation.targets.map((target) => target.id))}
              onPick={(picked) => {
                setPicking(false);
                run({ name: set.affordance.mutation, args: { ...set.affordance.args, [set.arg]: picked } });
                settle();
              }}
              onClose={() => {
                setPicking(false);
                settle();
              }}
            />
        ) : null}
        {/* THE OTHER WAY ROUND: the far kind's list, narrowed to this record — not for a relation that holds one. */}
        {!relation.one && relation.targets.length > 0
          ? [...new Set(relation.targets.map((target) => target.kind))].filter((farKind) => listSeenBy(context.views?.items?.(), farKind, context.principal)).map((farKind) => (
              <Link
                key={farKind}
                to={`/${pluralSlug(store.schema, farKind)}?${encodeURIComponent(relation.edgeKind)}=${encodeURIComponent(id)}`}
                style={{ ...onward, ...quiet, display: "inline-flex", marginTop: 4 }}
                data-testid="related-all"
              >
                <Onward>
                  Sort and filter {relation.description ?? `these ${pluralOf(store, farKind).toLowerCase()}`}
                  {relation.targets.some((target) => target.kind !== farKind) ? ` (${pluralOf(store, farKind).toLowerCase()})` : ""}
                </Onward>
              </Link>
            ))
          : null}
      </dd>
    </div>
  );
}

/* A label: quieter than its value, sentence case, in the left column. */
export const LABEL: CSSProperties = { margin: 0, color: "var(--graview-ink-muted)", fontSize: "var(--graview-text-small)", lineHeight: 1.5, paddingTop: 2 };
const GROUP: CSSProperties = { margin: 0, fontSize: "var(--graview-text-small)", color: "var(--graview-ink)", fontWeight: "var(--graview-weight-label)" as never };
const CHIP: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", minHeight: 28, padding: "0 4px 0 10px", borderRadius: 999, background: "var(--graview-panel)", color: "var(--graview-ink)" };
const CHIP_LINK: CSSProperties = { ...link, color: "var(--graview-ink)", textDecoration: "none", overflowWrap: "anywhere", minHeight: 24, display: "inline-flex", alignItems: "center", paddingRight: 6 };
const CARET: CSSProperties = { all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: 24, minHeight: 24, borderRadius: 999, color: "var(--graview-ink-muted)" };
const ADD: CSSProperties = { all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 28, padding: 0, color: "var(--graview-ink-muted)", borderBottom: "1px dashed var(--graview-edge-bright)" };
/* "Notify me when this changes": a quiet press beside "In the scene", not a second button under the name. */
export const QUIET_PRESS: CSSProperties = { font: "inherit", fontSize: "inherit", color: "inherit", background: "none", border: 0, padding: 0, minHeight: 24, cursor: "pointer", textDecoration: "underline", textDecorationColor: "var(--graview-edge-bright)", textUnderlineOffset: "0.2em" };
/* One act under "What can be done": its words, a target as tall as a line, no box — the list is quiet and the facts above it are the page. */
export const ACT: CSSProperties = { font: "inherit", fontSize: "var(--graview-text-body)", color: "var(--graview-ink)", background: "none", border: 0, borderRadius: "var(--graview-radius-sm, 8px)", padding: "4px 0", minHeight: 32, cursor: "pointer", textAlign: "start", textDecoration: "underline", textDecorationColor: "var(--graview-edge)", textUnderlineOffset: "0.25em" };

/*
 * The sheet's columns: one label column every section shares, so the
 * labels line up down the page; each row's label and value sit on the same
 * line (a subgrid of the sheet). Prose and files are read, not glanced at:
 * they span the sheet under their label (FR-147), as they did.
 * A phone stacks each label over its value.
 */
const SHEET_CSS = `[data-graview-sheet]{margin:0;display:grid;grid-template-columns:minmax(0,10rem) minmax(0,1fr);column-gap:28px;row-gap:12px;align-items:baseline;min-width:0}
[data-graview-sheet]>*{display:grid!important;grid-column:1/-1!important;grid-template-columns:subgrid;column-gap:28px!important;row-gap:4px!important;align-items:baseline;min-width:0}
[data-graview-sheet]>*>dt{grid-column:1}[data-graview-sheet]>*>dd{grid-column:2;margin:0}
[data-graview-sheet]>[data-graview-long]>dt,[data-graview-sheet]>[data-graview-long]>dd,[data-graview-sheet]>[data-graview-files]>dt,[data-graview-sheet]>[data-graview-files]>dd{grid-column:1/-1}
[data-graview-chip] a:hover{text-decoration:underline}[data-graview-chip] button:hover,[data-graview-relation-set]:hover{color:var(--graview-ink)}
@media (max-width:560px){[data-graview-sheet]{grid-template-columns:minmax(0,1fr)}[data-graview-sheet]>*>dt,[data-graview-sheet]>*>dd{grid-column:1}}`;
