import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agentsMd } from "../packages/core/src/scaffold/agents.js";

/*
 * NEARBY DRAWS LINES ONLY FROM PARTS MARKED WITH THEIR RECORD (Graview HQ
 * feature:f-docs-nearby-lines-need-record-marks). A custom home page showed
 * no lines at Nearby until each part was marked with its record, and the
 * rule was written only in the view-links skill, where somebody building a
 * page does not look. Each place a page's author reads says it: which mark
 * a page of their own carries (`data-graview-record`, as the built-in
 * pages do, or `data-record`), and that a worker or frame view marks
 * `data-record`, which its host reports.
 */
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const places: readonly (readonly [string, string])[] = [
  ["graview-pages", read("packages/skills/skills/graview-pages/SKILL.md") + read("packages/skills/skills/graview-pages/examples/nearby-lines.md")],
  ["graview-pages-design", read("packages/skills/skills/graview-pages-design/SKILL.md")],
  ["graview-port-app", read("packages/skills/skills/graview-port-app/SKILL.md")],
  ["the pages README", read("packages/pages/README.md")],
  ["a new project's AGENTS.md", agentsMd({ name: "Plants", packageManager: "pnpm", port: 5173 } as never, false)],
];

describe("each place a page's author reads", () => {
  it.each(places)("%s says Nearby draws lines only from parts marked with their record, and which mark", (_name, text) => {
    expect(text).toMatch(/Nearby/);
    expect(text).toContain("data-graview-record");
    expect(text).toContain("data-record");
  });

  it("graview-pages points at its example", () => {
    expect(read("packages/skills/skills/graview-pages/SKILL.md")).toContain("examples/nearby-lines.md");
  });
});
