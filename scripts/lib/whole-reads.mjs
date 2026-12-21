/**
 * EVERY PLACE THE PACKAGES READ THE WHOLE APP (Graview HQ
 * feature:f-large-app-suite; docs/larger-apps.md section 1, "What the
 * census found").
 *
 * A whole-app read is one of five: every record (`allNodes`), every link
 * (`allEdges`), every record of a kind (`nodesOfKind`), the graph copied
 * whole (`snapshot()`), and the whole log (`all()` on an operation log).
 * 0.4 replaces each with a read that leads with an index; until then the
 * count of them in each package may only go down
 * (`tests/the-whole-app-reads-only-go-down.test.ts`).
 *
 * READ FROM THE SYNTAX, NOT THE TEXT, so a rename does not hide one:
 *   - `allNodes`, `allEdges` and `nodesOfKind` are counted wherever the
 *     name is used — a call, a reference passed on (`const read =
 *     graph.allNodes`), a name taken apart (`const { allNodes } = graph`),
 *     a key in brackets (`graph["allNodes"]`) — and a declaration of one
 *     counts too, since a type that offers it is a door to it;
 *   - `snapshot()` and `all()` are counted as calls with no argument,
 *     through any receiver (`g.snapshot()`, `this.log.all()`, a name the
 *     receiver was renamed to), by bracket (`log["all"]()`), and
 *     `snapshot()` as a bare call (a method taken apart). A call with
 *     arguments (`Promise.all([...])`) is not one; nor is a field named
 *     `snapshot` (`options.snapshot`), which reads no graph.
 * Comments are not code, and are never counted.
 *
 * Only a package's own `src`, without its tests: what ships.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ts = createRequire(join(ROOT, "package.json"))("typescript");

/** The five whole-app reads, by the name they are counted under. */
export const WHOLE_READS = Object.freeze(["allNodes(", "allEdges(", "nodesOfKind(", ".snapshot()", "log.all()"]);

const NAMED = { allNodes: "allNodes(", allEdges: "allEdges(", nodesOfKind: "nodesOfKind(" };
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
  const visit = (node) => {
    // Any use of the three names: an identifier (a member, a reference, a name taken apart, a declaration) or a key in brackets.
    if (ts.isIdentifier(node) && Object.hasOwn(NAMED, node.text)) at(node, NAMED[node.text]);
    else if (ts.isStringLiteralLike(node) && Object.hasOwn(NAMED, node.text) && node.parent && ((ts.isElementAccessExpression(node.parent) && node.parent.argumentExpression === node) || (ts.isBindingElement(node.parent) && node.parent.propertyName === node))) at(node, NAMED[node.text]);
    // A call with no argument of `snapshot` or `all`, through any receiver or none.
    if (ts.isCallExpression(node) && node.arguments.length === 0) {
      const callee = node.expression;
      let name;
      if (ts.isPropertyAccessExpression(callee)) name = nameOf(callee.name);
      else if (ts.isElementAccessExpression(callee)) name = nameOf(callee.argumentExpression);
      else if (ts.isIdentifier(callee) && callee.text === "snapshot") name = "snapshot";
      if (name && Object.hasOwn(CALLED, name)) at(node, CALLED[name]);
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
