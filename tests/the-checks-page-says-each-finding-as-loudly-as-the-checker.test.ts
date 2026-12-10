import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * THE CHECKS PAGE SAYS EACH FINDING AS LOUDLY AS THE CHECKER DOES.
 *
 * `scripts/site-docs.mjs` reads every code the checker can produce, and how
 * loudly it says it, out of the checker's source. It once read a severity
 * only when `severity` and `code` sat on lines of their own, so a warning
 * written `{ severity: "warning", code: … }` on one line was listed on
 * graview.dev's checks page as an error. The page's `--check` only says
 * the page matches what the script reads, never that the script read it
 * right.
 *
 * So this reads the checker's files as TypeScript, each object literal with
 * a `code` and a `severity` in either order, on one line or several, and
 * holds the generated page (`docs/site/docs/checks.md`) to it, code by
 * code: a script that goes back to reading lines lists one of them wrong.
 * The page also names no code the checker's source does not.
 */

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const at = (...parts: string[]) => resolve(repoRoot, ...parts);

type Severity = "error" | "warning" | "note";
const SEVERITIES = new Set<string>(["error", "warning", "note"]);

/** The checker's own files, the ones the site reads. */
function checkerFiles(): string[] {
  const dir = at("packages/core/src/cli/check");
  return [
    at("packages/core/src/cli/check.ts"),
    ...readdirSync(dir).map((name) => resolve(dir, name)),
    at("packages/core/src/document/facts-and-roles.ts"),
  ];
}

/** A string literal, or each branch of `a ? "x" : "y"`. */
function strings(expression: ts.Expression): string[] {
  if (ts.isStringLiteral(expression)) return [expression.text];
  if (ts.isParenthesizedExpression(expression)) return strings(expression.expression);
  if (ts.isConditionalExpression(expression)) return [...strings(expression.whenTrue), ...strings(expression.whenFalse)];
  return [];
}

/** Every code with a literal severity beside it in one object, in source order, and each severity it is said with. */
function declared(): Map<string, Severity[]> {
  const out = new Map<string, Severity[]>();
  for (const file of checkerFiles()) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isObjectLiteralExpression(node)) {
        const literal = (key: string): string[] => {
          for (const property of node.properties) {
            if (!ts.isPropertyAssignment(property)) continue;
            const name = property.name;
            if (!(ts.isIdentifier(name) || ts.isStringLiteral(name)) || name.text !== key) continue;
            return strings(property.initializer);
          }
          return [];
        };
        const [severity] = literal("severity");
        if (severity !== undefined && SEVERITIES.has(severity)) {
          for (const code of literal("code")) {
            const said = out.get(code) ?? [];
            if (!said.includes(severity as Severity)) said.push(severity as Severity);
            out.set(code, said);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return out;
}

/** What the generated checks page lists each code as. */
function listed(): Map<string, Severity> {
  const page = readFileSync(at("docs/site/docs/checks.md"), "utf8");
  const out = new Map<string, Severity>();
  const heading: Record<string, Severity> = { errors: "error", error: "error", warnings: "warning", warning: "warning", notes: "note", note: "note" };
  let current: Severity | undefined;
  for (const line of page.split("\n")) {
    const section = /^## \d+ (errors?|warnings?|notes?)$/.exec(line);
    if (section) {
      current = heading[section[1]!];
      continue;
    }
    if (line.startsWith("#") || line.startsWith("---")) current = undefined;
    if (current === undefined) continue;
    for (const m of line.matchAll(/`([a-z0-9-]+)`/g)) out.set(m[1]!, current);
  }
  return out;
}

describe("the checks page says each finding as loudly as the checker", () => {
  const source = declared();
  const page = listed();

  it("reads codes out of the checker at all", () => {
    expect(source.size).toBeGreaterThan(50);
    expect(page.size).toBeGreaterThan(50);
  });

  it("lists every code the checker says one way under that severity", () => {
    const wrong: string[] = [];
    for (const [code, said] of source) {
      if (said.length !== 1) continue;
      const shown = page.get(code);
      if (shown !== said[0]) wrong.push(`${code}: the checker says ${said[0]}, the page lists ${shown ?? "nothing"}`);
    }
    expect(wrong).toEqual([]);
  });

  it("names no code the checker's source does not", () => {
    const text = checkerFiles().map((file) => readFileSync(file, "utf8")).join("\n");
    expect([...page.keys()].filter((code) => !text.includes(`"${code}"`))).toEqual([]);
  });

  it("lists a code the checker says several ways under one of them", () => {
    const wrong: string[] = [];
    for (const [code, said] of source) {
      if (said.length < 2) continue;
      const shown = page.get(code);
      if (shown === undefined || !said.includes(shown)) wrong.push(`${code}: the checker says ${said.join(" or ")}, the page lists ${shown ?? "nothing"}`);
    }
    expect(wrong).toEqual([]);
  });
});
