import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TOO_LARGE_HERE_WHY, TooLargeHere } from "../../src/index.js";

/*
 * A SURFACE THAT CANNOT DRAW ON WINDOWS SAYS SO IN WORDS (Graview HQ
 * feature:f-page-opens-on-windows, piece 8): on a page that holds only the
 * windows it has open, a surface that needs the whole app is drawn as
 * `TooLargeHere`, never as a blank or a part passed off as the whole.
 */
describe("TooLargeHere", () => {
  it("says what is not shown here and why, under a test id a harness can find", () => {
    const html = renderToStaticMarkup(<TooLargeHere what="The map" />);
    expect(html).toContain('data-testid="too-large-here"');
    expect(html).toContain('role="note"');
    expect(html).toContain('aria-label="The map is not shown here"');
    expect(html).toContain("The map is not shown here.");
    expect(html).toContain(TOO_LARGE_HERE_WHY);
    expect(html).not.toContain("too-large-here-instead");
  });

  it("says a surface's own reason, and where to go instead, when it is handed them", () => {
    const html = renderToStaticMarkup(
      <TooLargeHere what="Export" why="An export holds every record, and this page holds a few at a time.">
        <a href="/tasks">Open the tasks instead</a>
      </TooLargeHere>,
    );
    expect(html).toContain("An export holds every record, and this page holds a few at a time.");
    expect(html).not.toContain(TOO_LARGE_HERE_WHY);
    expect(html).toContain('data-testid="too-large-here-instead"');
    expect(html).toContain("Open the tasks instead");
  });
});
