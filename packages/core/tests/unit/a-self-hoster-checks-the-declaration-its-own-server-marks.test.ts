import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it, vi } from "vitest";
import { main } from "../../src/cli/index.js";

/*
 * A SELF-HOSTER CHECKS THE DECLARATION ITS OWN SERVER MARKS (Graview HQ
 * feature:f-host-backed-kinds). Somebody serving their own app with records
 * in their own database backs a kind by their own KindHost, and marks the
 * declaration in their server's code. `graview check` refuses every `host`
 * on its own, and checks under the mark when `--system` names the module
 * that makes it — the same value the server hands its store. Nothing on the
 * command line, and nothing a module exports that is not that value, is one.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Shop",
  kinds: {
    customer: { host: "customers", fields: { name: { type: "string", required: true } } },
    note: { fields: { text: { type: "text", required: true } }, edges: { about: { to: ["customer"], cardinality: "one" } } },
  },
  acts: {
    "add-note": { creates: "note" },
    "refund-customer": { on: "customer", host: "customer.refund", by: ["person"], title: "Refund" },
  },
};

const host = pathToFileURL(resolve(__dirname, "../../src/host.ts")).href;

describe("graview check on a declaration that keeps a kind in its host", () => {
  const run = async (args: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (err.push(String(chunk)), true));
    try {
      return { code: await main(args), out: out.join(""), err: err.join("") };
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  };
  const scratch = mkdtempSync(join(tmpdir(), "graview-check-host-"));
  const document = join(scratch, "app.json");
  writeFileSync(document, JSON.stringify(yours, null, 2));
  // The server's own module: it reads the declaration it serves and marks it.
  writeFileSync(
    join(scratch, "mark.ts"),
    `import { readFileSync } from "node:fs";
import { declarationHash, systemDeclaration } from ${JSON.stringify(host)};
export const system = systemDeclaration({
  manifest: { collections: { customers: { fields: { name: "string" }, acts: ["customer.refund"] } } },
  hashes: [declarationHash(readFileSync(${JSON.stringify(document)}, "utf8"))],
  app: "app_shop",
});
`,
  );
  writeFileSync(join(scratch, "forged.ts"), `export const system = { manifest: { collections: { customers: { fields: { name: "string" }, acts: ["customer.refund"] } } }, hashes: [] };\n`);
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  it("refuses every host on its own", async () => {
    const { code, out } = await run(["check", document, "--json"]);
    expect(code).toBe(1);
    const said = JSON.parse(out) as { findings: { code: string; path: string }[] };
    expect(said.findings.filter((f) => f.code === "host-kind-not-system").map((f) => f.path)).toEqual(["kinds.customer.host", "acts.refund-customer.host", "acts.refund-customer.by"]);
  });

  it("checks it clean under the mark the server's module makes", async () => {
    const { code, out } = await run(["check", document, "--system", join(scratch, "mark.ts"), "--json"]);
    const said = JSON.parse(out) as { ok: boolean; findings: { code: string; severity: string }[] };
    expect(said.findings.filter((f) => f.severity === "error")).toEqual([]);
    expect(code).toBe(0);
  });

  it("refuses a module that exports anything else as its mark", async () => {
    const { code, err } = await run(["check", document, "--system", join(scratch, "forged.ts")]);
    expect(code).toBe(2);
    expect(err).toContain("exports no mark");
  });
});
