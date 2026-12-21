/**
 * EVERY PLACE THE PACKAGES READ THE WHOLE APP (Graview HQ
 * feature:f-large-app-suite; docs/larger-apps.md section 1, "What the
 * census found").
 *
 * A whole-app read is one of six: every record (`allNodes`), every link
 * (`allEdges`), every record of a kind (`nodesOfKind`), every link of a kind
 * (`edgesOfKind`), the graph copied whole (`snapshot()`), and the whole log
 * (`all()` on an operation log).
 * 0.4 replaces each with a read that leads with an index; until then the
 * count of them in each package may only go down
 * (`tests/the-whole-app-reads-only-go-down.test.ts`).
 *
 * READ FROM THE SYNTAX, NOT THE TEXT, so a rename does not hide one:
 *   - `allNodes`, `allEdges`, `nodesOfKind` and `edgesOfKind` are counted
 *     wherever the name is used — a call, a reference passed on (`const
 *     read = graph.allNodes`), a name taken apart (`const { allNodes } =
 *     graph`), a key in brackets (`graph["allNodes"]`), a key a proxy
 *     answers (`case "allNodes":`, `prop === "allNodes"`) — and a
 *     declaration of one counts too, since a type that offers it is a door;
 *   - `snapshot()` and `all()` are counted as calls with nothing to say —
 *     no argument, or only `undefined` or an empty spread — through any
 *     receiver (`g.snapshot()`, `this.log.all()`, a name the receiver was
 *     renamed to), by bracket (`log["all"]()`), through `.call`, `.apply`
 *     or `.bind`, and when taken apart by name (`const { all } = log`,
 *     `const { snapshot: copy } = graph`). A call with something to say
 *     (`Promise.all([...])`) is not one; nor is a field named `snapshot`
 *     (`options.snapshot`), which reads no graph.
 * Comments are not code, and are never counted.
 *
 * NOT COUNTED, because the syntax cannot tell them from what is not a read
 * without the types: a method read into a variable as a plain property
 * (`const copy = graph.snapshot`, which `options.snapshot` looks like), a
 * key built at run time (`graph[name]()`, `Reflect.get(graph, name)`), a
 * function that wraps one of these (its own read is counted once, where
 * it is written, not at each call), and the log's other ways to every op
 * (`batches()`, `opsFrom(0)`, `opsInBatch`, `get(id)`). The 0.4 seams
 * (`scanKind`, `countKind`, `edgesOf`, `logPage`, each with a reason) are
 * what makes the rest countable.
 *
 * Only a package's own `src`, without its tests: what ships.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ts = createRequire(join(ROOT, "package.json"))("typescript");

/** The whole-app reads, by the name they are counted under. */
export const WHOLE_READS = Object.freeze(["allNodes(", "allEdges(", "nodesOfKind(", "edgesOfKind(", ".snapshot()", "log.all()"]);

const NAMED = { allNodes: "allNodes(", allEdges: "allEdges(", nodesOfKind: "nodesOfKind(", edgesOfKind: "edgesOfKind(" };
const CALLED = { snapshot: ".snapshot()", all: "log.all()" };

/** Every `.ts` and `.tsx` file under a package's `src`, tests left out. */
function sourcesOf(dir) {
  const files = [];
  const walk = (at) => {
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

/** The name of the function, method or variable a node is written in, for a person to find it by. */
function enclosingName(node) {
  for (let at = node.parent; at; at = at.parent) {
    if ((ts.isFunctionDeclaration(at) || ts.isMethodDeclaration(at) || ts.isGetAccessorDeclaration(at) || ts.isClassDeclaration(at) || ts.isMethodSignature(at) || ts.isPropertySignature(at)) && at.name) {
      const own = at.name.getText();
      const owner = at.parent && (ts.isClassDeclaration(at.parent) || ts.isInterfaceDeclaration(at.parent)) && at.parent.name ? `${at.parent.name.getText()}.` : "";
      return `${owner}${own}`;
    }
    if (ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && at.initializer && (ts.isArrowFunction(at.initializer) || ts.isFunctionExpression(at.initializer))) return at.name.getText();
    if (ts.isPropertyAssignment(at) && at.name && (ts.isArrowFunction(at.initializer) || ts.isFunctionExpression(at.initializer))) return at.name.getText();
  }
  return "(module)";
}

/**
 * The whole-app reads in one source text: each with the read it is, the line,
 * and the function it is in. `path` names the file in what is returned.
 */
export function wholeReadsIn(text, path = "source.ts") {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const at = (node, read) => found.push({ read, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, function: enclosingName(node) });
  const nameOf = (node) => (ts.isIdentifier(node) || ts.isPrivateIdentifier(node) ? node.text : ts.isStringLiteralLike(node) ? node.text : undefined);
  // A call says nothing when it has no argument, or only `undefined` and empty spreads.
  const saysNothing = (args) => args.every((arg) => (ts.isIdentifier(arg) && arg.text === "undefined") || (ts.isSpreadElement(arg) && ts.isArrayLiteralExpression(arg.expression) && arg.expression.elements.length === 0));
  const calledName = (callee) => {
    if (ts.isPropertyAccessExpression(callee)) return nameOf(callee.name);
    if (ts.isElementAccessExpression(callee)) return nameOf(callee.argumentExpression);
    return undefined;
  };
  // Where a string is a key read by name: in brackets, a name taken apart, a case of a switch, one side of a comparison.
  const keyed = (node) => {
    const parent = node.parent;
    if (!parent) return false;
    if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return true;
    if (ts.isBindingElement(parent) && parent.propertyName === node) return true;
    if (ts.isCaseClause(parent) && parent.expression === node) return true;
    return ts.isBinaryExpression(parent) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(parent.operatorToken.kind);
  };
  const visit = (node) => {
    // Any use of the four names: an identifier (a member, a reference, a name taken apart, a declaration) or a key read by name.
    if (ts.isIdentifier(node) && Object.hasOwn(NAMED, node.text)) at(node, NAMED[node.text]);
    else if (ts.isStringLiteralLike(node) && Object.hasOwn(NAMED, node.text) && keyed(node)) at(node, NAMED[node.text]);
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = calledName(callee);
      // `x.snapshot()`, `log.all()`, `log["all"]()`, `snapshot()`, with nothing to say.
      if (name && Object.hasOwn(CALLED, name) && saysNothing(node.arguments)) at(node, CALLED[name]);
      // `log.all.call(log)`, `.apply(log)`, `.bind(log)`: the method named, called through another door.
      else if (ts.isPropertyAccessExpression(callee) && ["call", "apply", "bind"].includes(callee.name.text)) {
        const through = calledName(callee.expression);
        if (through && Object.hasOwn(CALLED, through)) at(node, CALLED[through]);
      }
    }
    // `const { all } = log`, `const { snapshot: copy } = graph`: the method taken apart by name, to be called later.
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const taken = node.propertyName ? nameOf(node.propertyName) : ts.isIdentifier(node.name) ? node.name.text : undefined;
      if (taken && Object.hasOwn(CALLED, taken)) at(node, CALLED[taken]);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Every whole-app read in every package's `src`, file by file, with the package it is in. */
export function wholeReads(root = ROOT) {
  const packages = readdirSync(join(root, "packages")).filter((name) => statSync(join(root, "packages", name, "src"), { throwIfNoEntry: false })?.isDirectory()).sort();
  const sites = [];
  for (const pkg of packages) {
    for (const file of sourcesOf(join(root, "packages", pkg, "src"))) {
      for (const site of wholeReadsIn(readFileSync(file, "utf8"), file)) sites.push({ package: pkg, file: relative(root, file).split("\\").join("/"), ...site });
    }
  }
  return sites;
}

/** The census: per package, how many of each read and in all; every package with a `src` is named, a zero too. */
export function censusOf(sites, root = ROOT) {
  const packages = readdirSync(join(root, "packages")).filter((name) => statSync(join(root, "packages", name, "src"), { throwIfNoEntry: false })?.isDirectory()).sort();
  const census = {};
  for (const pkg of packages) census[pkg] = { total: 0, ...Object.fromEntries(WHOLE_READS.map((read) => [read, 0])) };
  for (const site of sites) {
    census[site.package][site.read] += 1;
    census[site.package].total += 1;
  }
  return census;
}
