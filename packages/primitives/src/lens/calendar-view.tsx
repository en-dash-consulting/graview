import { withMore } from "./more.js";
import { fieldWords, isCurrent, type AnySchema, type NodeOfSchema } from "@graview/core";
import { withWithin } from "@graview/layout";
import { useGraview, useNavigation, type ViewProps } from "@graview/react";
import { useArranging } from "./arranging.js";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { hueFor } from "../default-views.js";
import { Chip, Panel, Roster, useWidth } from "../primitives/index.js";
import { addDays, addMonths, daysBetween, knowsOnlyItsYear, minutesOf } from "./calendar-dates.js";
import { Agenda, Grid, PER_CELL, Step, stepStyle } from "./calendar-drawing.js";
import { longDay } from "./calendar-dates.js";
import {
  CALENDAR_REQUIRED_ROLES,
  type CalendarBindings,
  type CalendarGrain,
  type CalendarOptions,
  type CalendarRange,
  type PlacedEntry,
  rangesOf,
  readersToday,
  titleOf,
} from "./calendar-options.js";
import { actThatMoves } from "./calendar-placing.js";
import { withNaturalTime } from "./natural-time.js";
import { entriesOn, placeEachOnCalendar, placeOnCalendar } from "./calendar-placing.js";

/** The first and last years these entries are dated in; nothing where none is. */
function yearsOf(entries: readonly (PlacedEntry | null)[]): { readonly first: number; readonly last: number } | undefined {
  let first = Infinity;
  let last = -Infinity;
  for (const entry of entries) {
    if (!entry) continue;
    first = Math.min(first, Number(entry.from.slice(0, 4)));
    last = Math.max(last, Number(entry.to.slice(0, 4)));
  }
  return Number.isFinite(first) && Number.isFinite(last) ? { first, last } : undefined;
}
import { type CalendarCell, finerThan, spanOf } from "./calendar-spans.js";


import type { Emphasis } from "./calendar-drawing.js";

export type { Emphasis };

export interface CalendarLens<S extends AnySchema> {
  readonly name: "calendar";
  readonly requiredRoles: readonly string[];
  readonly bindings: CalendarBindings;
  readonly options: CalendarOptions;
  View(props: ViewProps<S>): ReactElement | null;
  /** Which of these nodes the lens can place. */
  place(nodes: readonly NodeOfSchema<S>[], schema?: S): PlacedEntry[];
  /**
   * THE SAME LENS, OPENING AT ONE RANGE — a titled place of its own.
   *
   * One binding and one declaration still: the horizons are not separate
   * lenses, they are the same picture at a different grain. Registering
   * them gives each its own `as` slug, so `places()` lists them, the URL
   * names which one you are in, and Back returns to the year you left.
   *
   * The range is the DEFAULT rather than a pin: drilling from a year into
   * a month is an ordinary stop that the address carries, and a place that
   * refused to be navigated within would be a dead end with a name.
   */
  at(range: CalendarRange): (props: ViewProps<S>) => ReactElement | null;
  /** The ranges it offers, each with the title its place takes. */
  ranges(): readonly { readonly range: CalendarRange; readonly title: string }[];
}

export function createCalendarLens<S extends AnySchema>(options: CalendarOptions): CalendarLens<S> {
  const bound = (opening?: CalendarRange) =>
    function Bound(props: ViewProps<S>) {
      const { store } = useGraview<S>();
      const { view } = useNavigation();
      const here = opening ? { ...options, range: opening } : options;
      const range = (view.within?.["range"] as CalendarRange | undefined) ?? here.range ?? "month";
      /*
       * FILTERED EVERYWHERE, GROUPED WHERE THERE IS A PLACE. A month grid has
       * no room for group headings; the agenda is a list and does. Sorting
       * is the dates' business and is never offered.
       */
      const kinds = Object.keys(options.bindings);
      const { nodes, arranged, arrangement, bar } = useArranging<S>(props, {
        ...(options.arranging !== undefined ? { allow: options.arranging } : {}),
        lensAllows: { sort: false, group: range === "agenda" },
        ...(options.arrangedBy ? { arrangedBy: options.arrangedBy } : {}),
        ...(options.search ? { search: options.search } : {}),
        ...(options.filters ? { filters: options.filters } : {}),
        ...(kinds[0] ? { kind: ((props.nodes ?? []).find((node) => kinds.includes(String(node.kind)))?.kind as string | undefined) ?? kinds[0] } : {}),
      });
      const groups = range === "agenda" && arranged.grouped && arrangement.group ? arranged.groups.map((group) => ({ label: group.label, ids: new Set(group.nodes.map((node) => node.id)) })) : undefined;
      /*
       * EVERY KIND IT IS BOUND TO, NOT ONLY THE GROUP IT HANGS OFF. A diary
       * bound to test drives and service appointments, registered over the
       * test drives, drew the test drives: `nodes` is the group's members,
       * and the other bound kind was never read. The rest come from the
       * graph, on the same horizon the group keeps (the past only when the
       * stop asks for it), and after the group's own arranging.
       */
      const own = new Set((props.nodes ?? []).map((node) => String(node.kind)));
      const others = kinds
        .filter((kind) => !own.has(kind) && store.schema.tryDefinition(kind) !== undefined)
        .flatMap((kind) => {
          const definition = store.schema.tryDefinition(kind);
          return (store.graph.nodesOfKind(kind as never) as NodeOfSchema<S>[]).filter(
            (node) => view.past === true || isCurrent(definition, node as never),
          );
        });
      const drawn = others.length === 0 ? nodes : [...nodes, ...(props.budget !== undefined ? others.slice(0, props.budget) : others)];
      return withMore(
        props,
        store.schema,
        <CalendarView<S>
          schema={store.schema}
          {...props}
          nodes={drawn}
          options={{ ...here, today: here.today ?? store.today() ?? readersToday() }}
          {...(bar ? { bar } : {})}
          {...(groups ? { groups } : {})}
        />,
      );
    };
  return {
    name: "calendar",
    requiredRoles: [...CALENDAR_REQUIRED_ROLES],
    bindings: options.bindings,
    options,
    View: bound(),
    at: (range) => bound(range),
    ranges: () =>
      rangesOf(options).map((range) => ({ range, title: titleOf(range, options.horizon) })),
    place: (nodes, schema) =>
      nodes
        .map((node) => placeOnCalendar<S>(node, options.bindings, schema))
        .filter((entry): entry is PlacedEntry => entry !== null),
  };
}

interface CalendarViewProps<S extends AnySchema> extends ViewProps<S> {
  /** The lens's options, its day said: the store's when the app named none. */
  readonly options: CalendarOptions & { readonly today: string };
  readonly schema?: S;
  /** Kept for a host driving the lens directly, outside a scene. */
  readonly selectedIds?: readonly string[];
  /** The arrangement row, drawn in the calendar's own chrome. */
  readonly bar?: ReactNode;
  /** The agenda's groups, when one was asked for: a heading each, the entries under it. */
  readonly groups?: readonly { readonly label: string; readonly ids: ReadonlySet<string> }[];
}

function CalendarView<S extends AnySchema>({
  nodes,
  label,
  fidelity,
  mode,
  options,
  schema,
  selectedIds = [],
  implicated = [],
  flagged = [],
  bar,
  groups,
}: CalendarViewProps<S>) {
  /*
   * WHERE THE CALENDAR IS, IN THE STOP.
   *
   * The month you are looking at is a place: a URL somebody can be sent,
   * a history entry Back returns to, a thing a harness can photograph
   * twice. Component state would have made it the one part of this
   * interface you could not link to.
   */
  const { view, go } = useNavigation();
  const { store, principal } = useGraview<S>();
  const at = view.within?.["at"] ?? options.today;
  const range = (view.within?.["range"] as CalendarRange | undefined) ?? options.range ?? "month";
  const weekStartsOn = options.weekStartsOn ?? 1;

  const highlit = new Set([...implicated, ...selectedIds]);
  const emphasisOf = (id: string): Emphasis =>
    highlit.size === 0 ? "plain" : highlit.has(id) ? "lit" : "dimmed";
  const broken = new Set(flagged);
  /* The years the records are dated in, which a span of years reaches until the reader steps away from where it opened. */
  const fit = range === "years" && view.within?.["at"] === undefined ? yearsOf((nodes ?? []).map((node) => placeOnCalendar<S>(node, options.bindings, schema))) : undefined;
  const span = spanOf(range, at, { weekStartsOn, ...(options.horizon ? { horizon: options.horizon } : {}), ...(fit ? { fit } : {}) });
  /*
   * A DATE THAT REPEATS is drawn at every occurrence the grid shows, each
   * marked as a repeat; a glance at the calendar counts it once, at its next.
   */
  const brief = fidelity === "glyph" || fidelity === "summary";
  const window = brief ? { next: options.today } : { from: span.cells[0]?.from ?? at, to: span.cells[span.cells.length - 1]?.to ?? at };
  const entries = (nodes ?? []).flatMap((node) => placeEachOnCalendar<S>(node, options.bindings, schema, window));
  const hue = options.hueOf ?? ((entry: PlacedEntry) => hueFor(entry.kind));
  /*
   * A DATE THAT KNOWS ONLY ITS YEAR is not placed (Roadmap
   * f-partial-dates-arithmetic): a bar across a whole year says nothing a
   * grid can place, and a day picked for it would be a false exact date.
   * A month alone is drawn across its month. The lens says once how many
   * it left off, rather than losing them without a word.
   */
  const yearOnly = (nodes ?? []).filter((node) => {
    const roles = withNaturalTime(options.bindings[node.kind as string], schema?.tryDefinition(node.kind as string));
    return roles !== undefined && knowsOnlyItsYear((node as Record<string, unknown>)[roles.start]);
  }).length;

  if (fidelity === "glyph") {
    return <Chip label={`${label ?? "Calendar"} · ${entries.length}`} hue={hueFor("calendar")} />;
  }

  if (fidelity === "summary") {
    const soon = entriesOn(entries, options.today);
    return (
      <Panel title={label ?? "Calendar"} meta={`${entries.length} dated`} tone="muted">
        <Roster
          max={6}
          items={
            soon.length > 0
              ? soon.map((entry) => ({ id: entry.id, label: entry.label, hue: hue(entry) }))
              : entries
                  .filter((entry) => daysBetween(options.today, entry.from) >= 0)
                  .sort((a, b) => a.from.localeCompare(b.from))
                  .slice(0, 6)
                  .map((entry) => ({ id: entry.id, label: `${entry.from.slice(5)} ${entry.label}`, hue: hue(entry) }))
          }
        />
      </Panel>
    );
  }

  const page = mode === "fullscreen";

  /*
   * DRAGGING AN ENTRY TO A DAY IS AN ACT, not a special case.
   *
   * The declaration is asked which act writes the bound date; the store
   * judges whether this seat may run it; the log records it with an author
   * and an inverse, so one undo puts it back. A seat that may not is told
   * so in the policy's own words rather than finding the entry silently
   * snapping back — a drag that appears to work and does not is worse than
   * one that refuses.
   */
  const [said, setSaid] = useState<{ readonly text: string; readonly tone: "refused" | "rounded" } | null>(null);
  const moveTo = (id: string, cell: CalendarCell, grain: CalendarGrain) => {
    const node = store.graph.getNode(id);
    if (!node) return;
    const roles = withNaturalTime(options.bindings[node.kind as string], store.schema.tryDefinition(node.kind as string));
    if (!roles) return;
    const act = actThatMoves(store, node.kind as string, roles.start);
    if (!act) {
      setSaid({ text: `Nothing declared writes the ${fieldWords(store.schema.definitions.find((d) => d.kind === node.kind), roles.start).toLowerCase()}, so this cannot be moved from here.`, tone: "refused" });
      return;
    }
    const day = cell.from;
    // A date-time keeps its time: moving "Tuesday at 09:30" to Thursday
    // means Thursday at 09:30, not Thursday at midnight.
    const was = (node as Record<string, unknown>)[roles.start];
    const minutes = minutesOf(was);
    const value = minutes === null ? day : `${day}${String(was).slice(10)}`;
    const call = { name: act.name, args: { [act.arg]: id, [roles.start]: value } };
    const verdict = store.permits(call, principal);
    if (!verdict.ok) {
      // A read-only store moves nothing, quietly (Graview HQ feature:f-embed-read-only-mount).
      if (!verdict.refusal.readOnly) setSaid({ text: verdict.refusal.message, tone: "refused" });
      return;
    }
    try {
      store.apply(call, { author: principal });
      /*
       * A COARSE CELL ROUNDS, AND SAYS SO.
       *
       * The act writes a DAY; a month cell is thirty of them. Dropping a
       * planting on "March" and silently writing the first was the lens
       * making a decision on the person's behalf and hiding it — so the
       * drop lands, the trail carries it, undo takes it back, and the lens
       * says exactly which date it wrote.
       */
      setSaid(
        grain === "day"
          ? null
          : {
              text: `Moved to ${longDay(day)} — a ${grain} is coarser than the ${fieldWords(store.schema.definitions.find((d) => d.kind === node.kind), roles.start).toLowerCase()} holds, so it takes the first day of the cell. Undo puts it back.`,
              tone: "rounded",
            },
      );
    } catch (error) {
      setSaid({ text: error instanceof Error ? error.message : String(error), tone: "refused" });
    }
  };
  const move = (step: number) => {
    const next =
      range === "years"
        ? addMonths(`${span.years?.[0] ?? at.slice(0, 4)}${at.slice(4)}`, step * 12 * Math.max(1, span.years?.length ?? options.horizon?.years ?? 1))
        : range === "year"
          ? addMonths(at, step * 12)
          : range === "quarter"
            ? addMonths(at, step * 3)
            : range === "month"
              ? addMonths(at, step)
              : range === "week"
                ? addDays(at, step * 7)
                : addDays(at, step);
    go(withWithin(view, "at", next));
  };
  const show = (nextRange: CalendarRange, day?: string) => {
    let next = withWithin(view, "range", nextRange);
    if (day !== undefined) next = withWithin(next, "at", day);
    go(next);
  };
  /*
   * THE RANGES AS ONE CONTROL WHEN THERE IS NO ROW FOR THEM. Six chips —
   * Day, Week, Month, Quarter, Year, the horizon — wrapped to three rows in
   * a 300px card and left the calendar itself a strip under them. A select
   * says the same six things in one row; the buttons stay wherever a row
   * holds them, since a row of pressable words is quicker to read.
   */
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const rangesAsSelect = width !== null && width < 420;
  const rangeName = (candidate: CalendarRange) =>
    candidate === "years" ? (options.horizon?.title ?? "years") : candidate.charAt(0).toUpperCase() + candidate.slice(1);

  return (
    <Panel
      title={label ?? "Calendar"}
      meta={span.title}
      style={{ gap: 10, ...(page ? { flex: "1 1 auto", minHeight: 0, height: "100%" } : {}) }}
    >
      <div
        ref={box}
        data-testid="calendar"
        data-calendar-range={range}
        data-calendar-at={at}
        style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, gap: 8 }}
      >
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          <nav aria-label="When" style={{ display: "flex", gap: 4 }}>
            <Step label="Previous" glyph="‹" onPress={() => move(-1)} />
            <button
              type="button"
              data-testid="calendar-today"
              onClick={() => go(withWithin(view, "at", options.today))}
              style={stepStyle}
            >
              Today
            </button>
            <Step label="Next" glyph="›" onPress={() => move(1)} />
          </nav>
          {rangesAsSelect ? (
            <select
              aria-label="Range"
              data-testid="calendar-ranges"
              value={range}
              onChange={(event) => show(event.target.value as CalendarRange)}
              /*
               * THE NATIVE LOOK OFF, so the floor holds in WebKit: it draws a
               * select at its own height and ignored the 24 asked of it — the
               * range picker was 21 pixels tall on a phone in Safari (the
               * W-121 lesson, one select over). The chevron is drawn instead.
               */
              style={{
                ...stepStyle,
                // The range is a choice, so it keeps a choice's capsule (FR-117).
                borderRadius: 999,
                borderColor: "var(--graview-edge)",
                background: undefined,
                backgroundColor: "transparent",
                marginLeft: "auto",
                maxWidth: "50%",
                paddingRight: 24,
                appearance: "none",
                WebkitAppearance: "none",
                backgroundImage: "linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%)",
                backgroundPosition: "calc(100% - 13px) 55%, calc(100% - 9px) 55%",
                backgroundSize: "4px 4px, 4px 4px",
                backgroundRepeat: "no-repeat",
              }}
            >
              {rangesOf(options).map((candidate) => (
                <option key={candidate} value={candidate}>
                  {rangeName(candidate)}
                </option>
              ))}
            </select>
          ) : (
          <div role="group" aria-label="Range" data-testid="calendar-ranges" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginLeft: "auto" }}>
            {rangesOf(options).map((candidate) => (
              <button
                key={candidate}
                type="button"
                aria-pressed={candidate === range}
                data-testid={`calendar-range-${candidate}`}
                onClick={() => show(candidate)}
                style={{
                  ...stepStyle,
                  borderRadius: 999,
                  borderColor: "var(--graview-edge)",
                  // The range names are the framework's own words and read as
                  // buttons capitalized; the horizon's name is the APP's, and
                  // "The rotation" is not "The Rotation".
                  ...(candidate === "years" ? {} : { textTransform: "capitalize" as const }),
                  ...(candidate === range
                    ? { borderColor: "var(--graview-accent)", color: "var(--graview-accent)", background: "var(--graview-panel)" }
                    : {}),
                }}
              >
                {candidate === "years" ? (options.horizon?.title ?? "years") : candidate}
              </button>
            ))}
          </div>
          )}
        </div>

        {yearOnly > 0 ? (
          <p data-testid="calendar-year-only" style={{ margin: 0, fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>
            {yearOnly === 1 ? "1 knows only its year, so it is not placed." : `${yearOnly} know only their year, so they are not placed.`}
          </p>
        ) : null}

        {said ? (
          <p
            data-testid={said.tone === "refused" ? "calendar-refused" : "calendar-rounded"}
            role="status"
            style={{
              margin: 0,
              fontSize: "0.8125rem",
              color: said.tone === "refused" ? "var(--graview-warn)" : "var(--graview-ink-muted)",
            }}
          >
            {said.text}
          </p>
        ) : null}

        {/*
          * THE WAY DOWN FROM A HORIZON, as ordinary stops. Each year is a
          * press that goes there, and Back returns to the span you left.
          */}
        {span.years ? (
          <nav aria-label="Years" data-testid="calendar-years" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {span.years.map((year) => (
              <button
                key={year}
                type="button"
                data-testid={`calendar-year-${year}`}
                onClick={() => show("year", `${year}-01-01`)}
                style={stepStyle}
              >
                {year}
              </button>
            ))}
          </nav>
        ) : null}

        {bar}
        {range === "agenda" && groups ? (
          <div data-testid="calendar-groups" style={{ display: "grid", gap: 10, minHeight: 0, overflow: "auto" }}>
            {groups.map((group) => (
              <section key={group.label} data-testid="calendar-group" style={{ display: "grid", gap: 4 }}>
                <h3 style={{ margin: 0, fontSize: "0.8125rem", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--graview-ink-muted)" }}>
                  {group.label} <span style={{ fontWeight: 400 }}>{group.ids.size}</span>
                </h3>
                <Agenda
                  days={span.cells.map((cell) => cell.from)}
                  entries={entries.filter((entry) => group.ids.has(entry.id))}
                  today={options.today}
                  emphasisOf={emphasisOf}
                  broken={broken}
                  hue={hue}
                  onMove={(id, day) => moveTo(id, { from: day, to: day, label: day }, "day")}
                />
              </section>
            ))}
          </div>
        ) : range === "agenda" ? (
          <Agenda
            days={span.cells.map((cell) => cell.from)}
            entries={entries}
            today={options.today}
            emphasisOf={emphasisOf}
            broken={broken}
            hue={hue}
            onMove={(id, day) => moveTo(id, { from: day, to: day, label: day }, "day")}
          />
        ) : (
          <Grid
            span={span}
            weekStartsOn={weekStartsOn}
            entries={entries}
            today={options.today}
            perCell={options.perCell ?? PER_CELL[span.grain]}
            emphasisOf={emphasisOf}
            broken={broken}
            hue={hue}
            /* A press on a cell is a stop one level finer: a month opens a
               month, a week opens a week, a day opens the day. */
            onOpen={(cell) => show(finerThan(span.grain), cell.from)}
            onMove={moveTo}
          />
        )}
      </div>
    </Panel>
  );
}
