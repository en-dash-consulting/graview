import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

/*
 * `graview view check --shared` (HQ feature:f-views-share-derived-logic):
 * the app's shared view script run before the view, as every page runs it,
 * and judged as a view's source is — a problem in it named as the shared
 * script's, never the view's.
 */
const fixture = (name: string) => new URL(`../fixtures/survey/${name}`, import.meta.url).pathname;
const scratch = mkdtempSync(join(tmpdir(), "graview-view-check-shared-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const file = (name: string, text: string) => {
  const at = join(scratch, name);
  writeFileSync(at, text);
  return at;
};
const view = file("station.js", `graview.onProps((props) => graview.render(graview.html\`<h2>\${headingOf(props.node)}</h2>\`));`);
const args = (...more: string[]) => ["check", view, "--app", fixture("app.mjs"), "--manifest", fixture("contact-sheet.manifest.json"), "--seed", fixture("seed.json"), "--no-presses", ...more];

async function said(argv: readonly string[]) {
  const { view: check } = await import("../../src/cli.js");
  const written: string[] = [];
  const write = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (written.push(String(chunk)), true));
  const error = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (written.push(String(chunk)), true));
  try {
    return { code: await check(argv), text: written.join("") };
  } finally {
    write.mockRestore();
    error.mockRestore();
  }
}

/* The first run loads the app and starts the isolate: on a loaded machine that is past the default five seconds. */
describe("graview view check --shared", { timeout: 30_000 }, () => {
  it("runs the shared script first, so the view draws with what it declares", async () => {
    const shared = file("shared.js", `function headingOf(node) { return "Station " + node.label; }`);
    const { code, text } = await said(args("--shared", shared));
    expect(text).toMatch(/## Station /);
    expect(code).toBe(0);
  });

  it("without it, the same view fails, naming what it threw", async () => {
    const { code, text } = await said(args());
    expect(code).toBe(1);
    expect(text).toContain("headingOf");
  });

  it("names the shared script in what it says of it", async () => {
    const shared = file("loads.js", `// import the helpers\nfunction headingOf(node) { return node.label; }`);
    const { code, text } = await said(args("--shared", shared));
    expect(code).toBe(1);
    expect(text).toContain("will not do (source): The app's shared view script says import");
  });
});
