import type { ReactNode } from "react";

/*
 * A SURFACE THAT CANNOT DRAW ON WINDOWS SAYS SO IN WORDS (Graview HQ
 * feature:f-page-opens-on-windows, piece 8). A page that opens a very
 * large app a piece at a time holds only the windows it has open; a
 * surface that needs the whole app at once (the whole map, an export, a
 * view that reads every record) is drawn as this instead: what it is, that
 * it is not drawn here and why, and where to go instead. Never a blank, a
 * spinner that never ends, or a part of the app passed off as the whole.
 */

/** What `TooLargeHere` is told. */
export interface TooLargeHereProps {
  /** The surface, as a person names it: "The map", "Export". */
  readonly what: string;
  /** Why, in a sentence, where it is other than the usual one. */
  readonly why?: string;
  /** Where to go instead: a link or a button the host draws. */
  readonly children?: ReactNode;
}

/** The sentence a surface that cannot draw on windows says, unless it says its own. */
export const TOO_LARGE_HERE_WHY = "This app is opened a piece at a time, and this needs all of it at once.";

/** Said in words, in place of a surface that cannot draw on windows. Its test id is `too-large-here`. */
export function TooLargeHere({ what, why, children }: TooLargeHereProps) {
  return (
    <section data-testid="too-large-here" role="note" aria-label={`${what} is not shown here`} style={{ display: "grid", gap: 6, padding: "16px 0", maxWidth: "36rem" }}>
      <p style={{ margin: 0, fontSize: "0.9375rem", fontWeight: 600, color: "var(--graview-ink)" }}>{what} is not shown here.</p>
      <p data-testid="too-large-here-why" style={{ margin: 0, fontSize: "0.875rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}>
        {why ?? TOO_LARGE_HERE_WHY}
      </p>
      {children !== undefined ? <div data-testid="too-large-here-instead">{children}</div> : null}
    </section>
  );
}
