/*
 * HOW A ROW OF ACTIVITY IS DRAWN, NEVER SIDEWAYS (FR-226, Roadmap
 * f-activity-panel-no-sideways-scroll): a row is one column that may
 * shrink, its header wraps, its sentence breaks anywhere — a record named
 * in 120 characters with no space ran the sentence past the panel's edge
 * and put the row's "as it was" and undo past it, reached only by
 * scrolling sideways — and the record's name in it breaks with it. Shared by every row the panel
 * draws (`activity.tsx`) and by the AI's rows (`ai-entries.tsx`), which
 * are fetched later.
 */
export const ACTIVITY_ROW = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 3, lineHeight: 1.45, minWidth: 0 } as const;
export const ACTIVITY_HEAD = { display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 6, minWidth: 0 } as const;
/** The sentence of a row: it takes the line and breaks anywhere, so the buttons beside it stay beside it. */
export const ACTIVITY_WORDS = { flex: "1 1 0%", minWidth: 0, overflowWrap: "anywhere" } as const;
/**
 * A ROW'S VIEW, UNDO OR SHOW EACH: a word, never a box (Graview HQ
 * feature:f-activity-reads-as-sentences) — faint until its row is hovered,
 * lit where the pointer or the keyboard is (`.graview-activity-word`,
 * theme.ts), a fingertip's target round it.
 */
export const ACTIVITY_WORD = {
  display: "inline-flex",
  alignItems: "center",
  flex: "0 0 auto",
  minHeight: 24,
  minWidth: 24,
  margin: 0,
  padding: "0 4px",
  border: "none",
  borderRadius: 4,
  background: "none",
  boxShadow: "none",
  font: "inherit",
  fontSize: "0.75rem",
  fontWeight: 500,
  whiteSpace: "nowrap",
  color: "var(--graview-activity-word, var(--graview-ink-faint))",
  cursor: "pointer",
} as const;
