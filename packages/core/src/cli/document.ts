import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { GraviewApp } from "../app.js";
import { compileDocument } from "../document/compile-checked.js";
import { sayFindings } from "../document/findings.js";
import { toDocument } from "../document/to-document.js";

/**
 * `graview document <entry>`: A CODE APP, WRITTEN AS THE DOCUMENT A HOST
 * TAKES (Graview HQ feature:f-site-starter-and-site-mode).
 *
 * A product built in TypeScript reaches Graview Cloud, or any host that
 * accepts a declaration from a stranger, as a document: JSON that runs no
 * code of its own. This writes it, from whatever the entry exports, and
 * says what it left out — a label or an act's body written as a function,
 * a rule judged in code and the repairs it works out, a migration — each at
 * the path it would have had, so moving an app is a list read once rather
 * than a surprise on the host. The document is compiled as `graview check
 * --document` compiles it before it is written: one that would not compile
 * is not written.
 */
export const DOCUMENT_USAGE = `  graview document <entry> [--out <app.json>] [--json]
      Writes the app's declaration as a document — the JSON a host such as
      Graview Cloud takes, which runs no code of its own — to --out, or to
      stdout, and lists what the document cannot say (a label or an act
      written as a function, a rule judged in code and the repairs it works
      out, a migration), each at the path it would have had. It is compiled
      as graview check --document compiles it first, and not written where
      it would not compile. --json prints { document, leftOut } (and still
      writes --out where it is given).
`;

export interface DocumentIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const standard: DocumentIo = { stdout: (text) => void process.stdout.write(text), stderr: (text) => void process.stderr.write(text) };

function flag(argv: readonly string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : (argv[index + 1] ?? "");
}

export function documentCommand(app: GraviewApp, entry: string, argv: readonly string[], io: DocumentIo = standard): number {
  const { document, findings } = toDocument(app);
  const compiled = compileDocument(document);
  if (!compiled.ok) {
    io.stderr(`graview document: ${entry} written as a document would not compile, so nothing was written:\n${sayFindings(compiled.findings)}\n`);
    if (findings.length > 0) io.stderr(`What it could not say, which may be why:\n${sayFindings(findings)}\n`);
    return 1;
  }
  const text = `${JSON.stringify(document, null, 2)}\n`;
  const out = flag(argv, "--out");
  if (out === "" || out?.startsWith("--")) {
    io.stderr("graview document: --out names the file to write, like --out app.json\n");
    return 2;
  }
  // The file where --out names one, with --json too: --json says what was written on stdout, it never stands in for the file.
  if (out !== undefined) {
    const path = resolve(process.cwd(), out);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, "utf8");
  }
  if (argv.includes("--json")) {
    io.stdout(`${JSON.stringify({ document, leftOut: findings }, null, 2)}\n`);
    return 0;
  }
  if (out === undefined) io.stdout(text);
  const kinds = Object.keys(document.kinds).length;
  const acts = Object.keys(document.acts ?? {}).length;
  const wrote = `${out === undefined ? "wrote the document" : `wrote ${out}`} — ${kinds} ${kinds === 1 ? "kind" : "kinds"}, ${acts} ${acts === 1 ? "act" : "acts"}`;
  io.stderr(
    findings.length === 0
      ? `graview document: ${wrote}, and it says everything the app does.\n`
      : `graview document: ${wrote}. It leaves out ${findings.length} ${findings.length === 1 ? "thing" : "things"} the app says in code:\n${sayFindings(findings)}\n`,
  );
  return 0;
}
