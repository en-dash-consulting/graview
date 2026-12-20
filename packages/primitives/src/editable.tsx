import { defOf, fieldWords, holdsBack, humanizeField as humanize, TYPE_TEXT, whenFilled, type AnySchema } from "@graview/core";
import { failureWords, valueWords } from "@graview/core/words";
import { amountBox, amountInBox, endAfterStartMoved, pageSections, parseDuration, readableFields, readAmount, startAndEndOf, whoIn } from "@graview/core/words";
import { fileFieldsOf } from "@graview/core/blocks";
import { useEditableFields } from "@graview/react/drawing";
import { afterFirstDraw, TypingContext, useGraview, useGraviewIfAny, useNode } from "@graview/react/provider";
import type { EditableField } from "@graview/tools";
import { lazy, Suspense, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { TextBody } from "./text-body.js";
import { Files } from "./files-door.js";
import { AppLink } from "./app-link-door.js";
import { LinkedRecordView } from "./linked-record-door.js";
import { RepeatEditor } from "./repeat-picker-door.js";
import { prefetchWhenInput, WhenInput } from "./when-input-door.js";
import { todayOf, whenSaid } from "./when-words.js";

/**
 * One field's value, changeable where it is shown when something can change
 * it — and visibly read-only when nothing can.
 *
 * Read-only is stated rather than implied. A value that simply does not
 * respond to a click is indistinguishable from one that is broken, and "no
 * mutation declares this field" is a real answer — the same honesty the
 * actions strip gives when a kind has no verbs.
 *
 * The edit runs the mutation the framework found. That is not ceremony: the
 * mutation is what puts the change in the op log with an author, what makes
 * it undoable, and what the invariants judge. Writing the graph here would
 * create the one class of change nobody could take back.
 */
export function EditableValue<S extends AnySchema>({
  nodeId,
  field,
  value,
  stored = value,
  said,
  blank = false,
  late = false,
}: {
  readonly nodeId: string;
  readonly field: string;
  /** The value as a person reads it: "Aug 28, 2026", "Tue". */
  readonly value: string;
  /**
   * What a screen reader calls the control. By default the fact and its
   * value — "Stage: Shipped" — since a value read alone ("Shipped,
   * button") does not say which fact it is. A heading's words are said as
   * they are (`said={value}`): the heading already says what it is.
   */
  readonly said?: string;
  /** The value as the record keeps it, which the edit control holds and writes back: "2026-08-28", "tue". The value said, when not given. */
  readonly stored?: string;
  /**
   * HELD BLANK: the field has no value yet, and the control is an empty slot
   * — a dim "add" that opens the same editor (Roadmap
   * request:record-pages-draw-writable-but-blank-facts-as-empty-editable-slots).
   * `said` names it ("Add Allocation").
   */
  readonly blank?: boolean;
  /**
   * A DATE A RULE SAYS IS LATE (Roadmap f-facts-by-type): drawn in the
   * warning color. Said by the page from its problems — a repair that asks
   * for this field again — never guessed from the date alone: a talk given
   * in 2017 is past, not late.
   */
  readonly late?: boolean;
}) {
  const { fields, commit: send } = useEditableFields<S>(nodeId);
  const editable = fields.find((candidate) => candidate.field === field);
  // The field as the declaration says it: a tooltip read "changes "plannedAt"".
  const { store, principal } = useGraview<S>();
  const kind = store.graph.getNode(nodeId)?.kind as string | undefined;
  const definition = store.schema.definitions.find((one) => one.kind === kind);
  const fact = fieldWords(definition, field);
  const words = fact.toLowerCase();
  // An empty slot is named by what it does, with the fact where its words do not say it: "Add notes", "Due: pick a day".
  const emptied = blank && editable ? blankWords(editable, fact) : undefined;
  const named = emptied !== undefined
    ? emptied.toLowerCase().includes(words) ? emptied : `${fact.charAt(0).toUpperCase()}${fact.slice(1)}: ${emptied.charAt(0).toLowerCase()}${emptied.slice(1)}`
    : said ?? `${fact.charAt(0).toUpperCase()}${fact.slice(1)}: ${value}`;
  const [editing, setEditing] = useState(false);
  // An amount is edited as it is said, less its symbol: "10,000" beside "$", never a bare 10000 (money said as money).
  const amount = editable?.shape.type === "number" ? editable.shape.amount : undefined;
  const held = amount && stored !== "" && Number.isFinite(Number(stored)) ? amountInBox(Number(stored), amount) : stored;
  const [draft, setDraft] = useState(held);
  const input = useRef<HTMLInputElement | HTMLSelectElement | HTMLButtonElement | null>(null);
  /*
   * THE VALUE IS THE CONTROL, AND THE KEYBOARD COMES BACK TO IT.
   *
   * The editor is a field mounted in place of the value; committing or
   * abandoning it unmounts the field, and a removed element takes focus to
   * <body> with it — so a rename made from the keyboard ended six tabs from
   * where it started, or on whatever ELSE was waiting for a stray focus
   * (the actions pane reclaimed it once). The value's own button is the
   * honest home, so it is remembered across the edit and focused again —
   * but only when the editor still held the keyboard as it closed. A blur
   * is somebody leaving on purpose, and is never undone.
   */
  const opener = useRef<HTMLButtonElement | null>(null);
  const comeBack = useRef(false);
  /* What emptying a field it cannot be without said, beside the value it kept (Roadmap f-clear-date-in-place). */
  const [refused, setRefused] = useState<string | undefined>(undefined);
  /*
   * A CHANGE THE STORE REFUSES IS SAID BESIDE ITS VALUE (Roadmap
   * f-facts-by-type): a length past its longest, a rule's own refusal, in
   * the words a form would say it — never a page error with the value
   * quietly as it was.
   */
  const refusing = (run: () => void) => {
    try {
      run();
      setRefused(undefined);
    } catch (error) {
      setRefused(failureWords(store.schema, store.allMutations(), error));
    }
  };
  const commit = (writer: EditableField, next: unknown) => refusing(() => send(writer, next));
  const close = (keepTheKeyboard: boolean) => {
    comeBack.current = keepTheKeyboard;
    setEditing(false);
  };

  // The graph can change underneath an open editor — an agent turn, an undo —
  // and the draft must not silently overwrite it on blur.
  useEffect(() => setDraft(held), [held, editing]);
  // A date that can be changed here fetches its editor once the place has drawn, so it opens at once when pressed.
  const dated = editable?.shape.type === "date";
  useEffect(() => {
    // Once the place has first drawn: while it draws, the network is the parts' it waits for (FR-194).
    if (dated) return afterFirstDraw(() => void prefetchWhenInput());
    return undefined;
  }, [dated]);
  useEffect(() => {
    // A date's editor takes the keyboard itself as it arrives (`autoSelect`): it may be fetched after this.
    if (editing) input.current?.focus();
    else if (comeBack.current) {
      comeBack.current = false;
      opener.current?.focus();
    }
  }, [editing]);

  /*
   * EACH VALUE BY ITS TYPE (Roadmap f-facts-by-type). A yes or no is a
   * switch, a day is said with its weekday and how far it is, a choice of a
   * few is its options side by side and of many a menu — each still the one
   * act the framework found, so the change is in the history and can be
   * taken back. The scene's card and the record's page draw the same.
   */
  const record = store.graph.getNode(nodeId) as Record<string, unknown> | undefined;
  const kept = record?.[field];
  const declared = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[field];
  const formatted = definition?.display?.format?.[field];
  const yesNo = typeof kept === "boolean" || ((kept === undefined || kept === null) && baseTypeOf(declared) === "boolean");
  // A date that repeats says how, and the next one ("Every Tuesday, next Oct 27"): its own words, kept.
  const repeats = record?.[`${field}Repeat`] !== undefined || Object.hasOwn((definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {}, `${field}Repeat`);
  const when = formatted === undefined && !blank && !repeats && typeof kept === "string" ? whenSaid(kept, todayOf(store)) : undefined;
  const shown = when ? when.words : value;
  const lateStyle = late && when?.past ? { color: "var(--graview-warn)" } : {};
  const worked = definition?.computed !== undefined && Object.hasOwn(definition.computed, field);
  const refusal = refused ? (
    <span role="status" data-graview-refused={field} style={{ marginLeft: 6, fontSize: "0.75rem", color: "var(--graview-ink-muted)" }}>
      {refused}
    </span>
  ) : null;

  if (editable && yesNo) {
    const on = kept === true;
    const writers = [editable, ...editable.alternatives];
    const byValue = writers.find((one) => one.takesValue && one.shape.type === "boolean");
    // A writer that takes the value is sent the other one; acts that take none, the one that would change it ("Mark it done", or "Put it back").
    const call = byValue ? byValue.call(!on) : writers.map((one) => one.call(undefined)).find((one) => store.wouldChange(one, principal));
    if (call) {
      const words = value || (formatted ? formatted(on) : on ? "Yes" : "No");
      const act = writers.find((one) => one.mutation === call.name) ?? editable;
      return (
        <span style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 6, maxWidth: "100%" }}>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={`${fact.charAt(0).toUpperCase()}${fact.slice(1)}`}
            data-graview-field={field}
            data-graview-editable={act.mutation}
            data-graview-switch=""
            title={`${act.title} — changes the ${fact.toLowerCase()}, and can be undone`}
            onClick={() => refusing(() => store.apply(call, { author: principal }))}
            style={SWITCH}
          >
            <span aria-hidden="true" data-graview-track="" style={{ ...TRACK, background: on ? "var(--graview-accent)" : "color-mix(in oklab, var(--graview-ink) 24%, transparent)" }}>
              <span style={{ ...KNOB, transform: on ? "translateX(12px)" : "none", background: on ? "var(--graview-accent-ink, #fff)" : "var(--graview-ground)" }} />
            </span>
            <span aria-hidden="true">{words}</span>
          </button>
          {refusal}
        </span>
      );
    }
  }

  if (!editable) {
    return (
      <span
        data-graview-field={field}
        data-graview-readonly=""
        // Said, not merely implied: a value that ignores a click looks broken.
        title={`Read-only — nothing in this app changes the ${words}`}
        // An address, a VIN, a URL has nowhere to break: it breaks anywhere rather than run into the next column.
        style={{ color: "var(--graview-ink)", cursor: "default", overflowWrap: "anywhere", ...lateStyle }}
      >
        {shown}
        {/* Worked out from other facts, quietly said so: it changes when they do. */}
        {worked ? (
          <span data-graview-worked-out="" title="Worked out from the other facts; it changes when they do" style={{ marginLeft: 8, fontSize: "0.75rem", color: "var(--graview-ink-faint)" }}>
            worked out
          </span>
        ) : null}
      </span>
    );
  }

  /*
   * A CHOICE IS ITS OPTIONS (Roadmap f-facts-by-type): a few, side by side,
   * the one chosen pressed — one press to change; many, a menu that opens
   * at the first press. Before, the value opened a menu that then had to be
   * opened again.
   */
  if (!editing && editable.takesValue && editable.shape.type === "choice" && editable.open.length === 0) {
    const options = editable.shape.options;
    const chosen = typeof kept === "string" ? kept : "";
    const name = `${fact.charAt(0).toUpperCase()}${fact.slice(1)}`;
    const few = options.length <= 4 && options.every((option) => valueWords(definition, field, option).length <= 14);
    const pick = (next: string) => {
      if (next === chosen) return;
      if (next === "") {
        if (editable.clearable) commit(editable, null);
        return;
      }
      commit(editable, next);
    };
    return (
      <span style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 6, maxWidth: "100%" }}>
        {few ? (
          <span role="group" aria-label={name} data-graview-field={field} data-graview-editable={editable.mutation} data-graview-choices={field} style={SEGMENTS}>
            {options.map((option) => {
              const pressed = option === chosen;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={pressed}
                  data-graview-option={option}
                  title={`${editable.title} — changes the ${words}, and can be undone`}
                  onClick={() => pick(option)}
                  style={{ ...SEGMENT, ...(pressed ? SEGMENT_ON : {}) }}
                >
                  {valueWords(definition, field, option)}
                </button>
              );
            })}
          </span>
        ) : (
          <select
            aria-label={name}
            data-graview-field={field}
            data-graview-editable={editable.mutation}
            title={`${editable.title} — changes the ${words}, and can be undone`}
            value={chosen}
            onChange={(event) => pick(event.target.value)}
            style={MENU}
          >
            {chosen === "" || editable.clearable ? <option value="">{chosen === "" && !editable.clearable ? "Choose…" : "None"}</option> : null}
            {options.map((option) => (
              <option key={option} value={option}>
                {valueWords(definition, field, option)}
              </option>
            ))}
          </select>
        )}
        {refusal}
      </span>
    );
  }

  if (!editing) {
    const button = (
      <button
        ref={opener}
        type="button"
        data-graview-field={field}
        data-graview-editable={editable.mutation}
        {...(blank ? { "data-graview-blank": "" } : {})}
        // Named only where the name is more than the words it shows: a heading's words are its name already.
        {...(named === value ? {} : { "aria-label": named })}
        title={`${editable.title} — changes the ${words}, and can be undone`}
        onClick={() => {
          setRefused(undefined);
          // Opened on the whole text, never its first words (Graview HQ feature:f-page-keeps-its-copy): at once where it is here.
          if (holdsBack(store, [nodeId])) void whenFilled(store, [nodeId]).then(() => setEditing(!holdsBack(store, [nodeId])));
          else setEditing(true);
        }}
        style={{
          all: "unset",
          cursor: "text",
          /*
           * Editing in place means the VALUE is the control, so the value has
           * to be one. A dashed underline under a line of 13px text is a
           * 21-pixel target — under every guideline there is, and the sort of
           * thing you notice by missing it twice.
           */
          display: "inline-flex",
          alignItems: "flex-end",
          minHeight: 24,
          // And at least as wide: a two-letter value ("No") that became a
          // control when its field gained a writer is still a target.
          minWidth: 24,
          /*
           * NEVER WIDER THAN ITS CELL. A value with nowhere to break — an
           * email address, a VIN, a URL — made the button as wide as the
           * word and ran it under the next column of the card: a staff
           * member's address sat beneath the chips of her appointments.
           */
          maxWidth: "100%",
          overflowWrap: "anywhere",
          paddingBottom: 1,
          borderBottom: "1px dashed var(--graview-edge-bright)",
          // An empty slot says what pressing it does, dim beside the values that are there.
          color: blank ? "var(--graview-ink-muted)" : "var(--graview-ink)",
          ...lateStyle,
        }}
      >
        {blank ? blankWords(editable, fact) : shown}
        {/* A value changed by acts that take none opens onto those acts: it says it opens. */}
        {!blank && !editable.takesValue ? <span aria-hidden="true" style={{ marginLeft: 4, fontSize: "0.75em", color: "var(--graview-ink-faint)" }}>▾</span> : null}
      </button>
    );
    if (!refused) return button;
    return (
      <>
        {button}
        {refusal}
      </>
    );
  }

  /** Commit the draft. `left` says the person already moved the keyboard elsewhere. */
  const done = (next: unknown, { left = false } = {}) => {
    close(!left);
    if (next === stored) return;
    /*
     * EMPTIED, A FIELD A RECORD MAY BE WITHOUT LOSES ITS VALUE (Roadmap
     * f-clear-date-in-place): the edit is sent `null`, which clears it, so a
     * wrong date is taken away rather than kept for want of a right one. A
     * field it cannot be without keeps its value, and says why.
     */
    if (next === "" || next === undefined || next === null) {
      if (stored === "") return;
      if (editable.clearable) commit(editable, null);
      else setRefused(`${fact.charAt(0).toUpperCase()}${fact.slice(1)} can't be empty; it keeps ${value}.`);
      return;
    }
    /*
     * A NUMBER PAST ITS RANGE IS SAID SO, IN WORDS, BESIDE IT (Roadmap
     * f-facts-by-type): the box's own range stopped Enter in silence on one
     * engine and in a bubble that left on another.
     */
    if (editable.shape.type === "number" && typeof next === "number" && Number.isFinite(next)) {
      const { min, max } = editable.shape;
      const Fact = `${fact.charAt(0).toUpperCase()}${fact.slice(1)}`;
      if (max !== undefined && next > max) return void setRefused(`${Fact} is at most ${max}; it keeps ${value}.`);
      if (min !== undefined && next < min) return void setRefused(`${Fact} is at least ${min}; it keeps ${value}.`);
    }
    if (editable.shape.type === "date" && typeof next === "string" && withItsEnd(next)) return;
    commit(editable, next);
  };

  /*
   * AN END MOVES WITH ITS START (Roadmap f-date-inputs). A meeting moved an
   * hour later ends an hour later: where the kind has a start and an end
   * (its `start` and `end` roles, else fields named for them) and both can
   * be changed here, the new start and the end it carries are one change —
   * one batch, one undo.
   */
  const withItsEnd = (next: string): boolean => {
    if (editable.shape.type !== "date") return false;
    const dates = fields.filter((one) => one.shape.type === "date" && one.takesValue);
    const pair = startAndEndOf(dates.map((one) => one.field), (definition?.fieldRoles ?? {}) as Readonly<Record<string, string>>);
    const ending = pair?.start === field ? dates.find((one) => one.field === pair.end) : undefined;
    const record = store.graph.getNode(nodeId) as Record<string, unknown> | undefined;
    const end = record?.[pair?.end ?? ""];
    if (!ending || typeof end !== "string") return false;
    const moved = endAfterStartMoved(stored === "" ? undefined : stored, next, end, { time: editable.shape.time === true, instant: editable.shape.instant === true });
    if (moved === undefined || moved === end) return false;
    const starting = editable.call(next);
    const following = ending.call(moved);
    refusing(() =>
      store.applyAll(
        starting.name === following.name ? [{ name: starting.name, args: { ...starting.args, ...following.args } }] : [starting, following],
        { author: principal },
      ),
    );
    return true;
  };

  /*
   * A WRITER THAT TAKES NO VALUE is an act, not a box. `done` is written by
   * "Mark it done" and "Put it back", neither of which asks anything — so
   * the value opens onto the acts that would change it, by their own
   * titles, and choosing one runs it. Escape or a click away leaves it.
   */
  if (!editable.takesValue) {
    const acts = [editable, ...editable.alternatives];
    return (
      <span
        role="group"
        aria-label={`Change ${humanize(field).toLowerCase()}`}
        data-graview-field={field}
        style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close(true);
        }}
      >
        {acts.map((act, index) => (
          <button
            key={act.mutation}
            type="button"
            ref={index === 0 ? (input as { current: HTMLButtonElement | null }) : undefined}
            data-graview-act={act.mutation}
            onClick={() => {
              close(true);
              commit(act, undefined);
            }}
            onBlur={(event) => {
              // Leaving the group, not moving within it, closes it.
              const next = event.relatedTarget as Node | null;
              if (!next || !event.currentTarget.parentElement?.contains(next)) close(false);
            }}
            style={{ padding: "2px 9px", fontSize: "0.8125rem", borderRadius: 999 }}
          >
            {act.title}
          </button>
        ))}
      </span>
    );
  }

  /*
   * A CHOICE THAT TAKES SEVERAL OF ITS OPTIONS (FR-233) is changed as a group
   * of checkboxes, one per option, each said by its label; a box ticked or
   * cleared is the change, sent whole as the list now ticked, and leaving
   * the group closes it. Nothing ticked clears a field a record may be
   * without, as an emptied date does.
   */
  if (editable.shape.type === "several" && editable.shape.of.type === "choice") {
    const options = editable.shape.of.options;
    const held = store.graph.getNode(nodeId) as Record<string, unknown> | undefined;
    const chosen = Array.isArray(held?.[field]) ? (held![field] as unknown[]).map(String) : [];
    const sendChosen = (next: readonly string[]) => {
      const ordered = options.filter((option) => next.includes(option));
      if (ordered.length > 0) return commit(editable, ordered);
      if (editable.clearable) commit(editable, null);
      else setRefused(`${fact.charAt(0).toUpperCase()}${fact.slice(1)} can't be empty; it keeps ${value}.`);
    };
    return (
      <fieldset
        data-graview-field={field}
        data-graview-choices={field}
        style={{ display: "inline-flex", flexWrap: "wrap", gap: "4px 12px", margin: 0, padding: "2px 6px", border: "1px solid var(--graview-edge-bright)", borderRadius: 6, maxWidth: "100%" }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close(true);
        }}
        onBlur={(event) => {
          // Leaving the group, not moving within it, closes it.
          const next = event.relatedTarget as Node | null;
          if (!next || !event.currentTarget.contains(next)) close(false);
        }}
      >
        <legend style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{humanize(field)}</legend>
        {options.map((option, index) => (
          <label key={option} style={{ display: "inline-flex", alignItems: "center", gap: 4, minHeight: 24, cursor: "pointer" }}>
            <input
              ref={index === 0 ? (input as { current: HTMLInputElement | null }) : undefined}
              type="checkbox"
              value={option}
              checked={chosen.includes(option)}
              onChange={(event) => sendChosen(event.target.checked ? [...chosen, option] : chosen.filter((one) => one !== option))}
            />
            {valueWords(definition, field, option)}
          </label>
        ))}
      </fieldset>
    );
  }

  return (
    <form
      // The range is said in words beside the value when it is passed (`done`), never stopped in silence by the box.
      noValidate
      style={{ display: "inline-flex", flexWrap: "wrap", gap: 4, maxWidth: "100%" }}
      onSubmit={(event) => {
        event.preventDefault();
        done(coerce(editable, draft));
      }}
    >
      {editable.shape.type === "choice" ? (
        <select
          ref={input as { current: HTMLSelectElement | null }}
          aria-label={humanize(field)}
          data-graview-field={field}
          value={draft}
          onChange={(event) => done(event.target.value)}
          onBlur={() => close(false)}
          style={{ font: "inherit", fontSize: "inherit" }}
        >
          {/* A blank choice opens on no choice: the first option shown as chosen could never be picked. */}
          {draft === "" ? <option value="" disabled>Choose…</option> : null}
          {/* Each choice as it is declared, as the value is said when it is not being changed. */}
          {editable.shape.options.map((option) => (
            <option key={option} value={option}>
              {valueWords(definition, field, option)}
            </option>
          ))}
        </select>
      ) : editable.shape.type === "date" ? (
        // A day or a moment, typed as people say it or picked from a month (Roadmap f-date-inputs).
        <WhenInput
          inputRef={input as { current: HTMLInputElement | null }}
          label={humanize(field)}
          value={draft === "" ? undefined : draft}
          time={editable.shape.time === true}
          instant={editable.shape.instant === true}
          partial={editable.shape.partial === true}
          onChange={(next) => setDraft(next ?? "")}
          onLeave={(next) => done(next, { left: true })}
          onCancel={() => close(true)}
          autoSelect
          boxStyle={{ fontSize: "inherit", minHeight: 24, padding: "0 3px" }}
        />
      ) : (
        <>
        {amount && amountBox(amount).prefix ? <span aria-hidden="true">{amountBox(amount).prefix}</span> : null}
        <input
          ref={input as { current: HTMLInputElement | null }}
          aria-label={amount ? `${humanize(field)}, ${amountBox(amount).hint}` : humanize(field)}
          data-graview-field={field}
          {...(amount ? { inputMode: "decimal" as const, placeholder: amountBox(amount).placeholder, "data-graview-amount": amount.format ?? "unit" } : {})}
          type={
            amount
              ? "text"
              : editable.shape.type === "time"
              ? "time"
              : editable.shape.type === "number" && !editable.shape.duration
              ? "number"
              : "text"
          }
          // The field's range, as every form asks for it (FR-114).
          // A length of time is typed as one: "1h 30m", "90" or "1:30".
          {...(editable.shape.type === "number" && editable.shape.duration ? { placeholder: "1h 30m" } : {})}
          {...(editable.shape.type === "text" && editable.shape.holds === "phone" ? { inputMode: "tel" as const, autoComplete: "tel" } : {})}
          {...(editable.shape.type === "number" && editable.shape.min !== undefined && !amount ? { min: editable.shape.min } : {})}
          {...(editable.shape.type === "number" && editable.shape.max !== undefined && !amount ? { max: editable.shape.max } : {})}
          {...(editable.shape.type === "number" && editable.shape.step !== undefined && !amount ? { step: editable.shape.step } : {})}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => done(coerce(editable, draft), { left: true })}
          onKeyDown={(event) => {
            // Escape abandons the edit. Without it the only way out of a
            // field you opened by accident is to commit it.
            if (event.key === "Escape") close(true);
          }}
          style={{
            font: "inherit",
            fontSize: "inherit",
            // As wide as the value, as far as its box: a sixty-character name on a phone scrolled the page sideways (the tenth walk).
            width: `min(${Math.max(6, draft.length + 1)}ch, 100%)`,
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
            // Editing in place means the value IS the control, so it has to
            // be one: a 21-pixel target is not.
            minHeight: 24,
            display: "inline-flex",
            alignItems: "center",
            padding: "0 3px",
          }}
        />
        {amount && amountBox(amount).suffix ? <span aria-hidden="true">{amountBox(amount).suffix}</span> : null}
        </>
      )}
      {/*
        * An edit needing a second answer is still worth offering, but it
        * cannot be completed here — the strip's own argument walker is where
        * that happens, and there must not be two renderings of an action.
        */}
      {editable.open.length > 0 ? (
        <span style={{ fontSize: "0.75rem", color: "var(--graview-ink-faint)" }}>
          also needs {editable.open.map((parameter) => parameter.name).join(", ")}
        </span>
      ) : null}
    </form>
  );
}

/** The typed value the mutation's input asked for, not the string it was typed as: a length of time as its minutes ("1h 30m" is 90). */
function coerce(field: EditableField, draft: string): unknown {
  // An emptied box is no value, never a zero: `Number("")` is 0.
  if (draft.trim() === "") return "";
  // An amount is read as it was typed — "$1,250.50", "15%" — and nothing that is no number is sent.
  if (field.shape.type === "number" && field.shape.amount) return readAmount(draft, field.shape.amount);
  return field.shape.type === "number" ? (field.shape.duration ? (parseDuration(draft) ?? draft) : Number(draft)) : field.shape.type === "text" && field.shape.holds ? draft.trim() : draft;
}

/**
 * A PHONE OR A PLACE, AS WHERE IT LEADS: a `tel:` link that calls it, or a
 * link that opens the place in the reader's maps app, in a tab of its own.
 * Read-only, the value is the link. Where the value is changed in place it
 * stays the control that changes it, and the link stands beside it — one
 * target does one thing. At least 24 pixels either way, as every target is.
 */
export function FieldLink<S extends AnySchema>({
  href,
  field,
  value,
  stored,
  nodeId,
}: {
  readonly href: string;
  readonly field: string;
  /** The value as a person reads it: "(555) 123-4567". */
  readonly value: string;
  readonly stored?: string;
  /** The record whose value is changed beside the link, where this face changes values in place. */
  readonly nodeId?: string;
}) {
  const call = href.startsWith("tel:");
  const link = (words: string, label?: string) => (
    <a
      href={href}
      data-graview-link={field}
      {...(label ? { "aria-label": label } : {})}
      {...(call ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      style={{ display: "inline-flex", alignItems: "center", minHeight: 24, minWidth: 24, maxWidth: "100%", overflowWrap: "anywhere", color: "var(--graview-accent)" }}
    >
      {words}
    </a>
  );
  if (nodeId === undefined) return link(value);
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: "0 10px", maxWidth: "100%" }}>
      <EditableValue<S> nodeId={nodeId} field={field} value={value} {...(stored === undefined ? {} : { stored })} />
      {link(call ? "Call" : "Map", call ? `Call ${value}` : `Open ${value} in maps`)}
    </span>
  );
}

/**
 * A field name, in words. Re-exported from the framework so a view that wants
 * only this does not have to reach past the primitive that uses it.
 */
export { humanize };

/**
 * A node's own fields, shown as a definition list and editable in place.
 *
 * One component per view rather than per field: an app says "show this node's
 * fields here" and every value that some mutation writes becomes changeable,
 * without the app knowing which mutation or naming a single field. A kind that
 * gains a mutation gains editable fields the same day.
 *
 * WHICH fields and HOW they read is `readableFields`, in the framework —
 * because the summary card asks exactly the same question, and the two used to
 * answer it separately and diverge.
 */
export function Fields<S extends AnySchema>({
  id,
  hide = [],
  limit = 10,
  labels = {},
  /**
   * What the surrounding view has already put on screen. Values matching any
   * of these are dropped, so a caller says what it drew rather than which
   * fields to suppress.
   */
  shown = [],
}: {
  readonly id: string;
  /** Fields to drop by NAME, where a value comparison would not catch it. */
  readonly hide?: readonly string[];
  readonly limit?: number;
  /** Overrides for the humanized default, by field name. */
  readonly labels?: Readonly<Record<string, string>>;
  readonly shown?: readonly (string | undefined)[];
}) {
  const { store } = useGraview<S>();
  const node = useNode<S>(id) as (Record<string, unknown> & { id: string }) | undefined;
  if (!node) return null;
  const definition = store.schema.tryDefinition(node["kind"] as string);
  const rows = readableFields(node, definition, { limit, said: shown, who: whoIn(store.graph as never, store.schema) }).filter(
    (field) => !hide.includes(field.key),
  );
  // A file field that holds nothing yet is still where one is put (FR-163): drawn, behind the files' door, when an act may write it.
  const unfilled = fileFieldsOf(definition).length > 0;
  if (rows.length === 0 && !unfilled) return null;

  /*
   * IN THE SECTIONS THE KIND'S PAGE DECLARES (FR-148): its first fields,
   * then each group under its title, the rest under "Details" — or, unsaid,
   * one run in declared order. Each section is its own list, so its labels
   * line up with each other and not with a group's below.
   */
  return (
    <div data-graview-fields={node.id} style={{ display: "grid", gap: 14, alignContent: "start", minWidth: 0, fontSize: "0.875rem" }}>
      {pageSections(definition, rows).map((section, index) => {
        const list = (
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "5px 16px", alignContent: "start", minWidth: 0 }}>
            {section.fields.map((field) =>
              field.files ? (
                <Files key={field.key} as="field" nodeId={node.id} field={field.key} label={labels[field.key] ?? field.label} files={field.files} labelStyle={LABEL} style={{ marginTop: 6 }} />
              ) : field.long ? (
                <LongValue<S> key={field.key} nodeId={node.id} field={field.key} label={labels[field.key] ?? field.label} value={field.value} markdown={field.markdown} labelStyle={LABEL} style={{ gridColumn: "1 / -1", marginTop: 6 }} />
              ) : (
                <div key={field.key} style={{ display: "contents" }}>
                  <dt style={{ ...LABEL, whiteSpace: "nowrap" }}>{labels[field.key] ?? field.label}</dt>
                  <dd style={{ margin: 0, minWidth: 0 }}>
                    {/* Another app, as the host names it (FR-171), changed beside it. */}
                    {field.linked ? (
                      // A record in another app (FR-171), with its own card, picked again beside it.
                      <LinkedRecordView relation={field.linked.relation} refs={field.linked.refs} nodeId={node.id} field={field.key} />
                    ) : field.app ? (
                      <AppLink address={field.app} as="record" nodeId={node.id} field={field.key} />
                    ) : field.href ? (
                      // A phone to call, a place to map, changed beside the link.
                      <FieldLink<S> href={field.href} field={field.key} value={field.value} stored={field.stored} nodeId={node.id} />
                    ) : (
                      <EditableValue<S> nodeId={node.id} field={field.key} value={field.value} stored={field.stored} />
                    )}
                    {/* How a date repeats, changed beside it. */}
                    {field.repeats ? <RepeatEditor nodeId={node.id} field={field.key} start={node[field.key]} value={node[`${field.key}Repeat`]} label={`${labels[field.key] ?? field.label} repeats`} /> : null}
                  </dd>
                </div>
              ),
            )}
          </dl>
        );
        if (!section.title) return <div key={index}>{list}</div>;
        const titleId = `graview-field-group-${node.id}-${index}`;
        return (
          <div key={index} role="group" aria-labelledby={titleId} style={{ display: "grid", gap: 6, minWidth: 0 }}>
            <p id={titleId} data-graview-field-group={section.title} style={GROUP_TITLE}>
              {section.title}
            </p>
            {list}
          </div>
        );
      })}
      {unfilled ? <Files as="unfilled" nodeId={node.id} skip={hide} labels={labels} labelStyle={LABEL} /> : null}
    </div>
  );
}

/* A field name is a label, not a heading: it should read as quieter than its value rather than competing with it. */
const LABEL = { color: "var(--graview-ink-faint)", fontSize: "0.8125rem" } as const;
/* A group's title: one step above its labels, a step below the record's heading. */
const GROUP_TITLE = { margin: 0, fontSize: "0.75rem", letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--graview-ink-muted)", fontWeight: 560 } as const;

/**
 * A FIELD THAT IS PROSE (FR-146, FR-147): the width of the record with its
 * label above it, its paragraphs and lists kept, and changed in a text area
 * that keeps every line break.
 *
 * A row of the definition list (`<dt>` and `<dd>` in a `<div>`), so it sits
 * among the short facts in their order. A `text` field in a value column a
 * third of the page wide was a tall narrow wall with "Summary" and "Due"
 * crammed above it in the same style; here it reads like what it is.
 *
 * Changing it: the label carries an "Edit" button — the keyboard's way in,
 * named for the field — and a click on the words opens it too. The text
 * area is as tall as what it holds (`field-sizing: content`, measured where
 * an engine lacks it), Enter is a new line, Ctrl or ⌘ with Enter saves, as
 * does leaving it; Escape puts it back. Saving runs the mutation the
 * framework found, like every edit in place.
 *
 * Drawn where no store is provided — a routed face handed no views — it is
 * read, not changed: the same row, without the "Edit".
 */
export function LongValue<S extends AnySchema>(props: LongValueProps) {
  return useGraviewIfAny<S>() ? <EditableProse<S> {...props} /> : <ReadProse {...props} />;
}

interface LongValueProps {
  readonly nodeId: string;
  readonly field: string;
  readonly label: string;
  readonly value: string;
  readonly labelStyle?: CSSProperties;
  readonly valueStyle?: CSSProperties;
  readonly style?: CSSProperties;
  /** The field is written in Markdown (FR-180): drawn as prose, its syntax read, never shown. */
  readonly markdown?: boolean | undefined;
}

function ReadProse({ field, label, value, labelStyle, valueStyle, style, markdown }: LongValueProps) {
  return (
    <div data-graview-long={field} style={{ display: "grid", gap: 6, minWidth: 0, ...style }}>
      <dt style={labelStyle}>{label}</dt>
      <dd style={{ margin: 0, minWidth: 0, ...valueStyle }}>
        <div data-graview-field={field}>
          <TextBody text={value} markdown={markdown} />
        </div>
      </dd>
    </div>
  );
}

function EditableProse<S extends AnySchema>({ nodeId, field, label, value, labelStyle, valueStyle, style, markdown }: LongValueProps) {
  const { fields, commit } = useEditableFields<S>(nodeId);
  const { store, principal } = useGraview<S>();
  /*
   * Typed together, it is edited a keystroke at a time: offered only where
   * the store would take one (`type-text`), asked as the live editor asks,
   * once typing is loaded. Read only there is for a lock that lands while
   * it is open.
   */
  const live = useContext(TypingContext) !== null && store.collaborative(nodeId, field);
  const writer = fields.find((candidate) => candidate.field === field && candidate.takesValue);
  const editable = writer && (!live || store.permits({ name: TYPE_TEXT, args: { node: nodeId, field, at: 0, remove: 0, insert: "" } }, principal).ok) ? writer : undefined;
  const [editing, setEditing] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const comeBack = useRef(false);
  useEffect(() => {
    if (!editing && comeBack.current) {
      comeBack.current = false;
      opener.current?.focus();
    }
  }, [editing]);
  const close = (keepTheKeyboard: boolean) => {
    comeBack.current = keepTheKeyboard;
    setEditing(false);
  };
  const words = label.toLowerCase();
  const drawn = <TextBody text={value} markdown={markdown} />;

  return (
    <div data-graview-long={field} style={{ display: "grid", gap: 6, minWidth: 0, ...style }}>
      <dt style={{ display: "flex", alignItems: "baseline", gap: 10, ...labelStyle }}>
        <span>{label}</span>
        {editable && !editing ? (
          <button
            ref={opener}
            type="button"
            data-graview-editable={editable.mutation}
            aria-label={`Edit the ${words}`}
            title={`${editable.title} — changes the ${words}, and can be undone`}
            onClick={() => (holdsBack(store, [nodeId]) ? void whenFilled(store, [nodeId]).then(() => setEditing(!holdsBack(store, [nodeId]))) : setEditing(true))}
            style={EDIT_BUTTON}
          >
            Edit
          </button>
        ) : null}
      </dt>
      <dd style={{ margin: 0, minWidth: 0, ...valueStyle }}>
        {editing && editable ? (
          <Suspense fallback={drawn}>
            <ProseEditor
              nodeId={nodeId}
              field={field}
              label={label}
              value={value}
              {...(markdown ? { markdown: true } : {})}
              onCancel={() => close(true)}
              onDone={(left) => close(!left)}
              onSave={(draft, left) => {
                close(!left);
                if (draft !== value) commit(editable, draft);
              }}
            />
          </Suspense>
        ) : (
          <div
            data-graview-field={field}
            {...(editable ? {} : { "data-graview-readonly": "", title: `Read-only — nothing in this app changes the ${words}` })}
            // The words open it too, for a pointer; the keyboard's way in is the button by the label.
            {...(editable ? { onClick: () => setEditing(true) } : {})}
            style={{ cursor: editable ? "text" : "default", minWidth: 0 }}
          >
            {drawn}
          </div>
        )}
      </dd>
    </div>
  );
}

/* The text area, fetched the first time somebody opens one (FR-57's way: a page's first load carries what it draws). */
const ProseEditor = lazy(() => import("./prose-editor.js"));

const EDIT_BUTTON: CSSProperties = {
  all: "unset",
  cursor: "pointer",
  fontSize: "0.75rem",
  letterSpacing: "normal",
  textTransform: "none",
  color: "var(--graview-accent)",
  borderBottom: "1px dashed currentColor",
  minHeight: 24,
  minWidth: 24,
  display: "inline-flex",
  alignItems: "flex-end",
};

/**
 * A heading you can change by clicking it.
 *
 * Dropping a field because the heading already said it is right — a record
 * that lists its own title reads as a debug dump — but it took the rename
 * control with it, because the field the heading came from was usually the
 * only editable one. Two things wanted the same row.
 *
 * So the HEADING becomes the control. That is better than either: the thing
 * you click to rename something is its name, and there is no second copy of
 * it anywhere on the page. Falls back to plain text when nothing writes the
 * field, which is the same honesty `EditableValue` gives a read-only value.
 */
export function EditableTitle<S extends AnySchema>({
  nodeId,
  children,
}: {
  readonly nodeId: string;
  /** What the view decided the heading is. Matched against the node's fields. */
  readonly children: string;
}) {
  const { fields } = useEditableFields<S>(nodeId);
  const node = useNode<S>(nodeId) as (Record<string, unknown> & { id: string }) | undefined;
  if (!node) return <>{children}</>;

  const writable = fields.find((field) => {
    const value = node[field.field];
    return typeof value === "string" && value === children;
  });
  if (!writable) return <>{children}</>;
  // A heading's words, said as they are: the heading says what it is.
  return <EditableValue<S> nodeId={nodeId} field={writable.field} value={children} said={children} />;
}

/** What a declared field holds under optional, default and nullable: "boolean", "string", "enum". */
function baseTypeOf(schema: unknown): string | undefined {
  const def = defOf(schema) as { type?: string; innerType?: unknown } | undefined;
  if (!def) return undefined;
  return def.type === "optional" || def.type === "nullable" || def.type === "default" ? baseTypeOf(def.innerType) : def.type;
}

/**
 * WHAT AN EMPTY SLOT SAYS PRESSING IT DOES (Roadmap f-facts-by-type): "Pick
 * a day" beside "Due", "Choose…" beside a choice, "Add notes" beside
 * "Notes" — not a bare "add" that names nothing.
 */
function blankWords(editable: EditableField, fact: string): string {
  const shape = editable.shape;
  if (shape.type === "date") return shape.time ? "Pick a day and time" : "Pick a day";
  if (shape.type === "time") return "Pick a time";
  if (shape.type === "choice" || (shape.type === "several" && shape.of.type === "choice")) return "Choose…";
  return `Add ${fact.toLowerCase()}`;
}

/* A yes or no: a switch with its word beside it, at least 24 pixels tall like every target here. */
const SWITCH: CSSProperties = { all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8, minHeight: 24, minWidth: 24, color: "var(--graview-ink)" };
const TRACK: CSSProperties = { position: "relative", display: "inline-block", width: 28, height: 16, borderRadius: 8, flex: "none", transition: "background 120ms" };
const KNOB: CSSProperties = { position: "absolute", top: 2, left: 2, width: 12, height: 12, borderRadius: 6, background: "var(--graview-ground)", transition: "transform 120ms" };
/* A choice of a few: its options side by side, the chosen one filled — one hairline round them, no box per option. */
const SEGMENTS: CSSProperties = { display: "inline-flex", flexWrap: "wrap", gap: 2, padding: 2, borderRadius: 8, border: "1px solid var(--graview-edge)", maxWidth: "100%" };
const SEGMENT: CSSProperties = { all: "unset", cursor: "pointer", minHeight: 24, minWidth: 24, padding: "0 10px", display: "inline-flex", alignItems: "center", borderRadius: 6, fontSize: "0.875em", color: "var(--graview-ink-muted)" };
const SEGMENT_ON: CSSProperties = { background: "var(--graview-accent)", color: "var(--graview-accent-ink, #fff)" };
/* A choice of many: the menu itself, as quiet as a value, open at a press. */
const MENU: CSSProperties = { font: "inherit", fontSize: "inherit", color: "var(--graview-ink)", background: "transparent", border: 0, borderBottom: "1px dashed var(--graview-edge-bright)", borderRadius: 0, padding: "0 2px", minHeight: 24, maxWidth: "100%", cursor: "pointer" };
