import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * NO SOURCE CARRIES A SYNTAX ERROR THE TYPECHECK CAN MISS. A CSS template
 * literal in the todo example said a no-break space as CSS writes it,
 * `"⚠\00a0"`: in a JavaScript template that is a legacy octal escape, which
 * Vite refused at runtime and the page did not draw. `pnpm typecheck` reaches
 * only the apps it names and only when it is run; this parses every package's
 * and every app's sources, as the TypeScript parser reads them, and names
 * any file whose words a browser's bundler would refuse. Write CSS's escape
 * as `\\00a0`, or the character itself (`\u00a0`).
 */
const root = resolve(__dirname, "..");
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" || name === "dist" ? [] : sources(path);
    return /\.(ts|tsx|mts)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
const every = ["packages", "apps"].flatMap((top) =>
  readdirSync(join(root, top))
    .map((one) => join(root, top, one, "src"))
    .filter((src) => existsSync(src))
    .flatMap(sources),
);

/** What the parser alone says of a source: no types, no program — what a bundler refuses too. */
const parseErrors = (path: string, text: string): string[] => {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  return (file as unknown as { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.map((diagnostic) => {
    const { line } = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
    return `${relative(root, path)}:${line + 1} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`;
  });
};

describe("no source carries a syntax error the typecheck can miss", () => {
  it("finds a legacy octal escape in a CSS template literal", () => {
    expect(parseErrors("x.ts", 'const CSS = `.row .name::before { content: "⚠\\00a0"; }`;')).toHaveLength(1);
    expect(parseErrors("x.ts", 'const CSS = `.row .name::before { content: "⚠\\\\00a0"; }`;')).toEqual([]);
  });

  it("parses every package's and every app's sources clean", () => {
    expect(every.length).toBeGreaterThan(500);
    expect(every.flatMap((path) => parseErrors(path, readFileSync(path, "utf8")))).toEqual([]);
  });
});
