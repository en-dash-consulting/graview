import "@graview/primitives/pages"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).
import { fieldsWrittenBy, fieldWords, humanizeValue, type AnySchema, type MutationCall, type Principal, type Store } from "@graview/core";
import { columnActs, columnChoices, statusColumns, type StatusColumn } from "@graview/core/describe";
import type { MenuColumn, MenuSection } from "@graview/react/provider";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

/**
 * A CARD MOVED BETWEEN A VIEW'S COLUMNS, AND A RECORD'S CHOICE SET, FROM
 * ITS MENU (Graview HQ feature:f-menu-moves-a-card-between-columns).
 *
 * A worker view marks its columns `data-column="<field>:<value>"`, and a
 * card in one bound to a record (`data-record`) opens the menu about that
 * record. The menu now offers "Move to Next" and "Move to Later" for every
 * other column the view marks with the same field, for the same kind: the
 * act that sets the field, found as a status board finds it
 * (`columnChoices`: a named step to that value, else an act told the
 * value), run as the seat and taken back with the page's own Take back. A
 * column this seat may not move the card to is left out, never offered and
 * then refused.
 *
 * A record's choice field (an enum) with an act of its own — a declared act
 * that writes that field alone, `set-priority` — offers its choices on any
 * record's menu as one row that opens them ("Priority ›": Now, Next, Later),
 * the current one marked, the others each the same act. The field a card's
 * column marks is moved by the rows above instead, and a status board's
 * card by the board's own "Move to ›". At most `CHOICE_FIELDS` such fields,
 * in declared order, so the menu stays short.
 *
 * Fetched with the first right-click, beside the section finder
 * (`alsoWhenSectionsArrive`): a page nobody right-clicks carries none of it.
 */

/** The most choice fields a record's menu opens as rows of their own. */
export const CHOICE_FIELDS = 3;

/** The columns a view marks beside the card's own: their values in the view's order, and a label where the view gave one. */
export interface MarkedColumns {
  readonly on: string;
  readonly column: MenuColumn;
  readonly values: readonly { readonly value: string; readonly label?: string | undefined }[];
}

/** The columns a view marks beside the one under a card, with the card's field and kind: in the view's own order, each once. */
export function siblingColumns(marked: Element, column: MenuColumn, kindOf: (element: Element) => string | undefined): { readonly value: string; readonly label?: string | undefined }[] {
  const root = marked.getRootNode();
  // In the same view: its shadow root, else the region that holds the column.
  const scope: ParentNode = root instanceof ShadowRoot ? root : (marked.closest("[data-worker-view], [data-columns-kind], main") ?? document);
  const seen = new Set<string>();
  const values: { readonly value: string; readonly label?: string | undefined }[] = [];
  for (const one of scope.querySelectorAll("[data-column]")) {
    const said = one.getAttribute("data-column") ?? "";
    if (!said.startsWith(`${column.field}:`) || kindOf(one) !== column.kind) continue;
    const value = said.slice(column.field.length + 1);
    if (value === "" || seen.has(value)) continue;
    seen.add(value);
    values.push({ value, label: one.getAttribute("data-column-label") ?? undefined });
  }
  return values;
}

type Run = (call: MutationCall) => void;
type Record_ = { readonly id: string; readonly kind: string } & Readonly<Record<string, unknown>>;

/** What a column is called: what the view said, else the field's choice as the declaration says it, else the value. */
function columnLabel(store: Store<AnySchema>, kind: string, field: string, value: string, said: string | undefined): string {
  return said ?? statusColumns(store.schema, kind, field).find((column) => column.value === value)?.label ?? humanizeValue(value);
}

/** "Move to Next", "Move to Later": the card's other columns this seat may move it to. */
export function columnMoveSection(store: Store<AnySchema>, principal: Principal, marked: MarkedColumns, run: Run): MenuSection | null {
  const { column } = marked;
  const node = store.graph.getNode(marked.on) as Record_ | undefined;
  if (!node || node.kind !== column.kind) return null;
  const columns: StatusColumn[] = marked.values.filter((one) => one.value !== column.value).map((one) => ({ value: one.value, label: columnLabel(store, column.kind, column.field, one.value, one.label) }));
  if (columns.length === 0) return null;
  const items = columnChoices(store, principal, node, column.field, columns).flatMap((choice) =>
    choice.move ? [{ id: `move-to-column-${choice.to}`, label: `Move to ${choice.label}`, run: () => run(choice.move!.call) }] : [],
  );
  return items.length > 0 ? { id: "move-to-column", at: "start", items } : null;
}

/** A choice field opened from the menu: its label, its choices in declared order, which is current, and the act each other one runs. */
interface FieldChoices {
  readonly field: string;
  readonly label: string;
  readonly choices: readonly { readonly value: string; readonly label: string; readonly current: boolean; readonly call?: MutationCall }[];
}

/**
 * Whether a choice field has an act of its own: one the app declared (not
 * the kind's derived edit) that writes that field alone and is told the
 * value.
 */
function hasItsOwnAct(store: Store<AnySchema>, kind: string, field: string): boolean {
  const definition = store.schema.tryDefinition(kind);
  if (!definition) return false;
  return columnActs(store.schema, store.allMutations(), kind, field).some((act) => act.derived === undefined && fieldsWrittenBy(act, definition).length === 1);
}

/** "Priority ›" on a record's menu: each choice field with an act of its own that this seat may run, but `skip` (the field a column already moves). */
export function choiceSection(store: Store<AnySchema>, principal: Principal, on: string, skip: string | undefined, run: Run): MenuSection | null {
  const node = store.graph.getNode(on) as Record_ | undefined;
  const definition = node ? store.schema.tryDefinition(node.kind) : undefined;
  if (!node || !definition) return null;
  const fields: FieldChoices[] = [];
  for (const field of Object.keys(definition.fields.shape as Record<string, unknown>)) {
    if (fields.length >= CHOICE_FIELDS) break;
    if (field === skip) continue;
    const columns = statusColumns(store.schema, node.kind, field).filter((column): column is StatusColumn & { value: string } => column.value !== null);
    if (columns.length === 0 || !hasItsOwnAct(store, node.kind, field)) continue;
    const moves = new Map(columnChoices(store, principal, node, field, columns).flatMap((choice) => (choice.move ? [[choice.to, choice.move.call] as const] : [])));
    if (moves.size === 0) continue;
    const choices = columns.flatMap((column) => {
      const current = node[field] === column.value;
      const call = moves.get(column.value);
      return current || call ? [{ value: column.value, label: column.label, current, ...(call ? { call } : {}) }] : [];
    });
    fields.push({ field, label: fieldWords(definition, field), choices });
  }
  if (fields.length === 0) return null;
  return {
    id: "choices",
    at: "start",
    render: (close) => (
      <>
        {fields.map((one) => (
          <ChoiceRow key={one.field} field={one} run={run} close={close} />
        ))}
      </>
    ),
  };
}

const ROW = { padding: "5px 10px", fontSize: "0.875rem", borderRadius: 8, width: "100%", textAlign: "left", borderWidth: 1, borderStyle: "solid", borderColor: "transparent", background: "none", boxShadow: "none", display: "flex", gap: 8, alignItems: "baseline" } as const;

/**
 * ONE CHOICE FIELD, AS A ROW THAT OPENS ITS CHOICES — a card's "Move to ›"
 * on a status board opens the same way: Enter, Space or the right arrow
 * opens it with the keyboard on the current choice, the left arrow closes
 * it back to the row, and a press on another choice runs its act and
 * closes the menu.
 */
function ChoiceRow({ field, run, close }: { readonly field: FieldChoices; readonly run: Run; readonly close: () => void }) {
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLUListElement | null>(null);
  useLayoutEffect(() => {
    if (open) (list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]') ?? list.current?.querySelector<HTMLButtonElement>("button"))?.focus();
  }, [open]);
  const back = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft") return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    row.current?.focus();
  };
  const current = field.choices.find((choice) => choice.current);
  return (
    <div>
      <button
        ref={row}
        type="button"
        data-menu-item={`choose-${field.field}`}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowRight" || open) return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
        }}
        style={ROW}
      >
        <span style={{ flex: 1 }}>{field.label}</span>
        {current ? <span style={{ color: "var(--graview-ink-faint)" }}>{current.label}</span> : null}
        <span aria-hidden="true">›</span>
      </button>
      {open ? (
        <ul ref={list} aria-label={field.label} data-testid={`choices-${field.field}`} style={{ margin: "2px 0 0 12px", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 2 }}>
          {field.choices.map((choice) => (
            <li key={choice.value}>
              <button
                type="button"
                data-menu-item={`choose-${field.field}-${choice.value}`}
                {...(choice.current ? { "aria-current": "true" as const } : {})}
                onKeyDown={back}
                onClick={() => {
                  close();
                  if (!choice.current && choice.call) run(choice.call);
                }}
                style={ROW}
              >
                <span aria-hidden="true" style={{ width: "1em" }}>
                  {choice.current ? "✓" : ""}
                </span>
                {choice.label}
                {choice.current ? <span style={VISUALLY_HIDDEN}> (current)</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const VISUALLY_HIDDEN = { position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 } as const;
