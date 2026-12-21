import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  HOSTED_PAGE_COMPILED_ENTRY,
  HOSTED_PAGE_ENTRY,
  measureHostedPage,
  // @ts-expect-error — a plain .mjs module, without types.
} from "../scripts/lib/hosted-page.mjs";

/**
 * A HOSTED PAGE CARRIES ONLY THE VIEW LIMITS IT ENFORCES (Graview HQ
 * feature:f-view-checks-off-the-page). A page that compiles its document
 * refuses a view past the depth and the size a drawing holds to
 * (`view-limits.ts`); what a view's blocks say, name and are shaped as is
 * told to their author by the checker (`view-check.ts`), which the page
 * leaves to its host. Built as Cloud builds it, the page's first chunks
 * hold the limits' words and none of the check's.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Measured = { upFront: { modules: Record<string, number> }; files: { path: string; text: string }[]; metafile: { outputs: Record<string, { entryPoint?: string; imports: { path: string; kind: string }[] }> } };

/** The text of every chunk the page runs before anything is asked of it. */
function upFrontText(measured: Measured): string {
  const outputs = measured.metafile.outputs;
  const [entry] = Object.entries(outputs).find(([, output]) => output.entryPoint === "<stdin>")!;
  const eager = new Set([entry]);
  for (const file of eager) for (const one of outputs[file]!.imports) if (one.kind === "import-statement" && outputs[one.path]) eager.add(one.path);
  const names = new Set([...eager].map((file) => file.split("/").pop()));
  return measured.files.filter((file) => names.has(file.path.split(/[\\/]/).pop())).map((file) => file.text).join("\n");
}

/** A sentence each check says, and only it. */
const LIMIT_WORDS = ["blocks nest at most", "blocks counting the ones inside its groups and conditions"];
const CHECK_WORDS = ['is not a tone"', "a view is a list of blocks", "is not a block Graview knows", "names nothing here: these blocks are about no one record"];

let compiles: Measured;
let handed: Measured;
beforeAll(async () => {
  [compiles, handed] = (await Promise.all([measureHostedPage(repo, HOSTED_PAGE_ENTRY), measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY)])) as [Measured, Measured];
}, 240_000);

describe("a hosted page that compiles its document", () => {
  it("carries the limits a view is drawn within, up front", () => {
    expect(compiles.upFront.modules).toHaveProperty(["core/src/document/view-limits.ts"]);
    const text = upFrontText(compiles);
    for (const words of LIMIT_WORDS) expect(text).toContain(words);
  });

  it("carries none of the view check's words up front", () => {
    expect(compiles.upFront.modules).not.toHaveProperty(["core/src/document/view-check.ts"]);
    const text = upFrontText(compiles);
    expect(CHECK_WORDS.filter((words) => text.includes(words))).toEqual([]);
  });
});

describe("a hosted page handed a compiled app", () => {
  it("carries neither up front", () => {
    for (const module of ["core/src/document/view-limits.ts", "core/src/document/view-check.ts"]) expect(handed.upFront.modules).not.toHaveProperty([module]);
  });
});
