import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * EVERY WALK DOWN A CHAIN OF AGENTS GOES THROUGH ONE HELPER. A seat acts
 * for a person through any number of agents (`Principal.onBehalfOf`), and
 * every check that reads the chain reads it through `chainOf`, `personOf`,
 * `anyInChain` or `chainMade` (`packages/core/src/permissions/policy.ts`),
 * which read at most `MOST_AGENTS` seats and say what a deeper chain is
 * read as. This reads every package's own source, from the syntax, for a
 * walk of its own: a loop that steps to `.onBehalfOf`, or a function that
 * calls itself with what a seat acts for. Only the helper walks.
 */
const root = resolve(__dirname, "..");
const ts = createRequire(join(root, "package.json"))("typescript") as typeof import("typescript");

/** The one walk there is: the helper's own, by file and function. */
const THE_HELPER = new Set(["packages/core/src/permissions/policy.ts:seatsDown"]);

type Node = import("typescript").Node;

const steps = (node: Node | undefined, property = "onBehalfOf"): boolean => {
  if (!node) return false;
  let found = false;
  const look = (at: Node) => {
    if (found) return;
    if (ts.isPropertyAccessExpression(at) && at.name.text === property) found = true;
    else if (ts.isElementAccessExpression(at) && ts.isStringLiteralLike(at.argumentExpression) && at.argumentExpression.text === property) found = true;
    else ts.forEachChild(at, look);
  };
  look(node);
  return found;
};

const isFunction = (node: Node): node is import("typescript").FunctionLikeDeclaration =>
  ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node);

/** The name a function is called by: its own, or the variable or property it is assigned to. */
function nameOfFunction(node: import("typescript").FunctionLikeDeclaration): string | undefined {
  if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isFunctionExpression(node)) && node.name && ts.isIdentifier(node.name)) return node.name.text;
  const parent = node.parent;
  if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
  if (parent && ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
  return undefined;
}

/** The function a node is written in. */
function enclosing(node: Node): import("typescript").FunctionLikeDeclaration | undefined {
  for (let at = node.parent; at; at = at.parent) if (isFunction(at)) return at;
  return undefined;
}

/** Whether a name is a variable of this function set from what a seat acts for (`const below = seat.onBehalfOf`). */
function setFromBehalf(fn: Node, name: string, property = "onBehalfOf"): boolean {
  let found = false;
  const look = (at: Node) => {
    if (found) return;
    if (ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && at.name.text === name && steps(at.initializer, property)) found = true;
    // Taken apart: `const { onBehalfOf, ...itself } = author`, or `{ onBehalfOf: below }`.
    else if (ts.isBindingElement(at) && ts.isIdentifier(at.name) && at.name.text === name && ((at.propertyName ? at.propertyName.getText() : name) === property)) found = true;
    else if (ts.isBinaryExpression(at) && at.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(at.left) && at.left.text === name && steps(at.right, property)) found = true;
    else ts.forEachChild(at, look);
  };
  look(fn);
  return found;
}

const inLoop = (node: Node): boolean => {
  for (let at = node.parent; at && !isFunction(at); at = at.parent) if (ts.isForStatement(at) || ts.isForOfStatement(at) || ts.isForInStatement(at) || ts.isWhileStatement(at) || ts.isDoStatement(at)) return true;
  return false;
};

/** Each walk of its own down a chain of agents in one source: where it is, and what it is. */
function chainWalksIn(text: string, path = "source.ts"): { readonly function: string; readonly line: number; readonly walk: "loop" | "recursion" }[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: { function: string; line: number; walk: "loop" | "recursion" }[] = [];
  const at = (node: Node, walk: "loop" | "recursion") => {
    const fn = enclosing(node);
    found.push({ function: (fn && nameOfFunction(fn)) ?? "(module)", line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, walk });
  };
  const visit = (node: Node) => {
    // A step down the chain inside a loop: `at = at.onBehalfOf`, as the loop's step or in its body, or `at = next` where `next` was set from it, or taken apart into it.
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && inLoop(node)) {
      const fn = enclosing(node);
      const fromBehalf = steps(node.right) || (ts.isIdentifier(node.right) && fn !== undefined && setFromBehalf(fn, node.right.text));
      const takenApart = ts.isObjectLiteralExpression(node.left) && node.left.properties.some((one) => (ts.isPropertyAssignment(one) || ts.isShorthandPropertyAssignment(one)) && one.name.getText() === "onBehalfOf");
      if (fromBehalf || takenApart) at(node, "loop");
    }
    // A function calling itself with what a seat acts for, read there or set from it.
    // `walk(…)`, or `this.walk(…)` in a method of that name.
    const callee = ts.isCallExpression(node) ? (ts.isIdentifier(node.expression) ? node.expression.text : ts.isPropertyAccessExpression(node.expression) && node.expression.expression.kind === ts.SyntaxKind.ThisKeyword ? node.expression.name.text : undefined) : undefined;
    if (ts.isCallExpression(node) && callee !== undefined) {
      for (let fn = enclosing(node); fn; fn = enclosing(fn)) {
        if (nameOfFunction(fn) !== callee) continue;
        if (node.arguments.some((arg) => steps(arg) || (ts.isIdentifier(arg) && setFromBehalf(fn!, arg.text)))) at(node, "recursion");
        break;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The one walk down a seat's bounds: the helper's own, by file and function. */
/* And the seat seated in the graph, which seats its bounds `MOST_BOUNDS` deep and no deeper (its `depth`). */
const THE_BOUNDS_HELPER = new Set(["packages/core/src/permissions/policy.ts:made", "packages/core/src/permissions/policy.ts:seatedIn"]);

/** Each function in one source that calls itself with a seat's bound (`boundBy`), read there or set from it: a walk down bounds of its own. */
function boundWalksIn(text: string, path = "source.ts"): { readonly function: string; readonly line: number }[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: { function: string; line: number }[] = [];
  const visit = (node: Node) => {
    const callee = ts.isCallExpression(node) && ts.isIdentifier(node.expression) ? node.expression.text : undefined;
    if (ts.isCallExpression(node) && callee !== undefined) {
      for (let fn = enclosing(node); fn; fn = enclosing(fn)) {
        if (nameOfFunction(fn) !== callee) continue;
        if (node.arguments.some((arg) => steps(arg, "boundBy") || (ts.isIdentifier(arg) && (setFromBehalf(fn!, arg.text, "boundBy") || enclosingSets(node, arg.text))))) found.push({ function: callee, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 });
        break;
      }
    }
    ts.forEachChild(node, visit);
  };
  /* A name set from a bound in any function between the call and the one it calls. */
  const enclosingSets = (node: Node, name: string): boolean => {
    for (let fn = enclosing(node); fn; fn = enclosing(fn)) if (setFromBehalf(fn, name, "boundBy")) return true;
    return false;
  };
  visit(source);
  return found;
}

function sourcesOf(dir: string): string[] {
  const files: string[] = [];
  const walk = (at: string) => {
    for (const name of readdirSync(at).sort()) {
      const path = join(at, name);
      if (statSync(path).isDirectory()) {
        if (name === "tests" || name === "__tests__" || name === "node_modules") continue;
        walk(path);
      } else if (/\.tsx?$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name) && !name.endsWith(".d.ts")) files.push(path);
    }
  };
  walk(dir);
  return files;
}

describe("a walk down a chain of agents", () => {
  it("is found however it is written: a loop's step, a step in its body, a function calling itself with it or with a name set from it", () => {
    const source = `
      function a(p) { for (let at = p; at; at = at.onBehalfOf) use(at); }
      function b(p) { let at = p; while (at) { at = at.onBehalfOf as P; } }
      function c(p) { return p.onBehalfOf ? c(p.onBehalfOf) : p; }
      const d = (p) => (p ? [p, ...d(p.onBehalfOf)] : []);
      function e(p, depth) { const below = p.onBehalfOf; return below ? e(below, depth + 1) : p; }
      function l(p) { while (p) { const next = p.onBehalfOf; p = next; } }
      function m(p, xs) { for (const _ of xs) p = p.onBehalfOf; }
      class W { walk(p) { return p ? this.walk(p.onBehalfOf) : p; } }
      function n(at) { while (at) ({ onBehalfOf: at } = at); }
      function k(p) { const { onBehalfOf, ...itself } = p; return onBehalfOf ? \`\${itself.name}, for \${k(onBehalfOf)}\` : itself.name; }
      // Not one: a bound walked, a call to another, one step read.
      function f(p) { return p.boundBy ? f(p.boundBy) : p; }
      function g(p) { return chainOf(p.onBehalfOf); }
      const h = (p) => p.onBehalfOf ?? p;
    `;
    expect(chainWalksIn(source).map((one) => `${one.function}:${one.walk}`)).toEqual(["a:loop", "b:loop", "c:recursion", "d:recursion", "e:recursion", "l:loop", "m:loop", "walk:recursion", "n:loop", "k:recursion"]);
  });

  it("is the helper's alone, in every package's source", () => {
    const packages = readdirSync(join(root, "packages")).filter((name) => statSync(join(root, "packages", name, "src"), { throwIfNoEntry: false })?.isDirectory());
    const walks: string[] = [];
    for (const pkg of packages)
      for (const file of sourcesOf(join(root, "packages", pkg, "src"))) {
        const path = relative(root, file).split("\\").join("/");
        for (const one of chainWalksIn(readFileSync(file, "utf8"), file)) if (!THE_HELPER.has(`${path}:${one.function}`)) walks.push(`${path}:${one.line} ${one.function} (${one.walk})`);
      }
    expect(walks, "walk a chain of agents with chainOf, personOf, anyInChain or chainMade (@graview/core), which read at most MOST_AGENTS seats").toEqual([]);
  }, 60_000);
});

describe("a walk down a seat's bounds", () => {
  it("is found however it is written: a function calling itself with a bound, read there or set from it", () => {
    const source = `
      function a(p) { return p.boundBy ? a(p.boundBy) : p; }
      const b = (p) => { const within = p.boundBy; return within ? { ...p, boundBy: b(within) } : p; };
      function c(p) { const { boundBy } = p; return boundBy ? c(boundBy) : p; }
      const d = (p) => chainMade(p, (one) => { const within = one.boundBy; return within ? d(within) : one; });
      // Not one: a call to another, one step read.
      function f(p) { return seatsOf(p.boundBy); }
      const g = (p) => p.boundBy ?? p;
    `;
    expect(boundWalksIn(source).map((one) => one.function)).toEqual(["a", "b", "c", "d"]);
  });

  it("is the helper's alone, in every package's source", () => {
    const packages = readdirSync(join(root, "packages")).filter((name) => statSync(join(root, "packages", name, "src"), { throwIfNoEntry: false })?.isDirectory());
    const walks: string[] = [];
    for (const pkg of packages)
      for (const file of sourcesOf(join(root, "packages", pkg, "src"))) {
        const path = relative(root, file).split("\\").join("/");
        for (const one of boundWalksIn(readFileSync(file, "utf8"), file)) if (!THE_BOUNDS_HELPER.has(`${path}:${one.function}`)) walks.push(`${path}:${one.line} ${one.function}`);
      }
    expect(walks, "make a seat again with its bounds through boundsMade (@graview/core), which makes at most MOST_BOUNDS of them").toEqual([]);
  }, 60_000);
});
