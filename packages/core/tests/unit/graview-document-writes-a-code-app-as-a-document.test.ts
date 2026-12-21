import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { documentCommand } from "../../src/cli/document.js";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, z } from "../../src/index.js";

/**
 * Graview HQ feature:f-site-starter-and-site-mode. A site built in
 * TypeScript reaches a host that takes declarations from strangers as a
 * document. `graview document <entry>` writes it, checked as `graview check
 * --document` checks it, and lists what it could not say: here a rule judged
 * in code and the repair it works out.
 */
const listing = defineNode("listing", {
  fields: z.object({ name: z.string(), price: z.number().optional(), status: z.enum(["available", "sold"]).default("available") }),
  label: (node) => node.name,
  description: "A home for sale.",
  plural: "listings",
});
const schema = createSchema([listing]);
const { defineMutation, defineInvariant } = bindSchema(schema);
const addListing = defineMutation("add-listing", {
  title: "Add a listing",
  description: "Put a home on the site.",
  creates: ["listing"],
  input: z.object({ name: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("listing", args.name), kind: "listing", name: args.name, status: "available" });
  },
});
const markSold = defineMutation("mark-sold", {
  title: "Mark it sold",
  description: "Say a home has sold.",
  input: z.object({ id: nodeRef(["listing"]) }),
  apply: (ctx, args) => ctx.patchNode(args.id, { status: "sold" }),
});
const priced = defineInvariant("priced", {
  label: "A home on the market has a price",
  scope: { kind: "listing" },
  repairs: ["mark-sold"],
  evaluate({ subject }) {
    if (subject.status !== "available" || subject.price !== undefined) return [];
    return [{ invariant: "priced", subjectId: subject.id, label: subject.name, message: `${subject.name} has no price`, nodeIds: [subject.id], repairs: [{ mutation: "mark-sold", args: { id: subject.id }, label: "It sold" }] }];
  },
});
const app = defineApp({ name: "Harbor Homes", schema, mutations: [addListing, markSold], invariants: [priced] });

let scratch: string;
beforeEach(() => void (scratch = mkdtempSync(join(tmpdir(), "graview-document-"))));
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

function run(argv: readonly string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = documentCommand(app as never, "src/domain/app.ts", argv, { stdout: (text) => void out.push(text), stderr: (text) => void err.push(text) });
  return { code, out: out.join(""), err: err.join("") };
}

describe("graview document <entry>", () => {
  it("writes a document graview check accepts, and lists what it left out", () => {
    const file = join(scratch, "app.json");
    const said = run(["document", "src/domain/app.ts", "--out", file]);
    expect(said.code).toBe(0);
    const written = JSON.parse(readFileSync(file, "utf8")) as { kinds: Record<string, unknown> };
    expect(Object.keys(written.kinds)).toEqual(["listing"]);
    const compiled = compileDocument(written);
    expect(compiled.ok).toBe(true);
    if (compiled.ok) expect(checkApp(compiled.app).findings.filter((finding) => finding.severity === "error")).toEqual([]);
    // What it could not say: the acts written as functions, and the rule judged in code with the repair it works out.
    expect(said.err).toContain("It leaves out");
    expect(said.err).toContain('the rule "priced" is judged by a function');
    expect(said.err).toContain("nor the repairs it works out (mark-sold)");
    expect(said.err).toContain('the act "add-listing" is a function body');
  });

  it("prints the document to stdout without --out, and both as JSON with --json", () => {
    expect(JSON.parse(run(["document", "x"]).out).format).toBe("graview-document");
    const json = JSON.parse(run(["document", "x", "--json"]).out) as { document: { name: string }; leftOut: { code: string }[] };
    expect(json.document.name).toBe("Harbor Homes");
    expect(json.leftOut.map((one) => one.code)).toContain("rule-is-code");
    // --json beside --out still writes the file.
    const file = join(scratch, "both.json");
    run(["document", "x", "--json", "--out", file]);
    expect((JSON.parse(readFileSync(file, "utf8")) as { name: string }).name).toBe("Harbor Homes");
  });
});
