import { isDeclaredAddress, normalizeAppAddress } from "../app-address.js";
import { accentProblem, documentSchemes } from "../theme/accent.js";
/*
 * WHAT A NEW PROJECT IS CALLED, and every way that name is spelled: a slug
 * for paths, a title for people, camel and pascal for code, and the escapes
 * that let a name sit safely inside the files written about it.
 */

export const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function titleCase(slug: string): string {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function camel(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

export function pascal(slug: string): string {
  const c = camel(slug);
  return c.charAt(0).toUpperCase() + c.slice(1);
}

/**
 * The stem of the identifiers a project's name is written into (its app,
 * brand and schema): camel case, starting with a letter. "109 Colleton
 * Lane" is a street address and a fine name, but `109ColletonLaneApp` is
 * not JavaScript, so a stem that would start with a digit (or be empty, for
 * a name with no Latin letter or digit) is led by "app": `app109ColletonLane`.
 * The name people read is not touched.
 */
export function codeStem(name: string): string {
  const stem = camel(slugify(name));
  return /^[a-z]/.test(stem) ? stem : `app${stem.charAt(0).toUpperCase()}${stem.slice(1)}`;
}

/**
 * The reasons a name or a kind cannot be used, said before any file exists.
 * A kind is a TypeScript identifier and a URL segment and an edge target,
 * so it is held to the strictest of those. Asked of the parts of a
 * project's options (`ScaffoldOptions`) that a name, a kind or a number
 * can be wrong in.
 */
export function validateScaffoldOptions(options: {
  readonly name: string;
  readonly kind?: string;
  readonly plural?: string;
  readonly packageName?: string;
  readonly port?: number;
  readonly accent?: string;
  readonly address?: string;
}): readonly string[] {
  const problems: string[] = [];
  if (!options.name || options.name.trim().length === 0) {
    problems.push("a name is required — the product's name, as a person would say it");
  } else if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(options.name)) {
    // The name is written into comments and string literals of the files
    // made; a line break or a control character in it would end one.
    problems.push("the name has a line break or a control character in it; a name is one line of text");
  }
  const kind = options.kind ?? "item";
  if (!SLUG.test(kind)) {
    problems.push(`the kind "${kind}" must be a slug: lowercase letters, digits and hyphens, starting with a letter`);
  }
  const plural = options.plural ?? `${kind}s`;
  if (!SLUG.test(plural)) {
    problems.push(`the plural "${plural}" must be a slug like the kind: lowercase letters, digits and hyphens`);
  }
  if (["kind", "edge", "node", "rule", "graph"].includes(kind)) {
    problems.push(`the kind "${kind}" is a word the framework uses for itself; pick the thing your product is about`);
  }
  if (options.packageName !== undefined && !/^(@[a-z0-9-]+\/)?[a-z0-9][a-z0-9-._]*$/.test(options.packageName)) {
    problems.push(`the package name "${options.packageName}" is not one npm accepts`);
  }
  if (options.port !== undefined && !(Number.isInteger(options.port) && options.port > 0 && options.port < 65536)) {
    problems.push(`the port ${String(options.port)} is not a port`);
  }
  if (options.accent !== undefined && !/^#[0-9a-fA-F]{6}$/.test(options.accent)) {
    problems.push(`the accent "${options.accent}" must be a six-digit hex color like #2e7d32`);
  } else if (options.accent !== undefined && !documentSchemes(options.accent).ok) {
    // The brand the project writes would throw on it: said here, with a shade that works.
    problems.push(`the accent cannot be used: ${accentProblem(options.accent)?.sentence ?? "no scheme derives from it, so pick another color."}`);
  }
  if (options.address !== undefined && !isDeclaredAddress(options.address)) {
    const better = normalizeAppAddress(options.address);
    problems.push(`the address "${options.address}" is not @<space>/<app> in lower case letters, digits and dashes${better ? `; try ${better}` : ""}`);
  }
  return problems;
}

export type Ids = {
  name: string;
  kind: string;
  plural: string;
  spoken: string;
  spokenPlural: string;
  /** The kind spoken with its article: "an item", "a work order". */
  aSpoken: string;
  /** The same, capitalized for the head of a sentence. */
  ASpoken: string;
  Kind: string;
  Plural: string;
  kindVar: string;
  KindPascal: string;
  appVar: string;
  brandVar: string;
  schemaVar: string;
  SchemaType: string;
  StoreType: string;
  accent: string;
  port: number;
  link: string | undefined;
  frameworkRepo: string | undefined;
  range: string;
  packageManager: "pnpm" | "npm";
  /** The vite and vitest the project takes (`DEV_TOOLS`). */
  devTools: "current" | "npm-10";
  packageName: string;
  /** The act the starter seat is gated on: one that creates the kind. */
  gate: string;
  /** Made from a template (FR-08): the declaration is the document in src/domain/app.json. */
  fromTemplate: boolean;
  /** The worker views the template came with and whose code was found, by name: each drawn by the app and run by its check. */
  workerViews?: readonly string[];
  /** Whether the template's worker views share a script whose code was found (views/_shared.js): every view runs it first, and the check runs it with each. */
  sharedViewScript?: boolean;
  /** The address the app claims (FR-243), or none. */
  address: string | undefined;
  /**
   * A site (Graview HQ feature:f-site-starter-and-site-mode): the template's
   * document says `pages.site`, so the design is drawn at `/` to a visitor
   * and the derived pages at `desk` to the role that keeps it, over one store.
   */
  site?: { readonly desk: string; readonly keeper: string };
};

/* -------------------------------------------------------------- escapes */

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Text for inside a double-quoted string literal. */
export function escapeString(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Text for inside a backtick template literal: a backtick and `${` stay text. */
export function escapeTemplate(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
}

/** Text for inside a block comment (JS or CSS): nothing in it can close the comment. */
export function escapeComment(text: string): string {
  return text.replace(/\*\//g, "* /").replace(/[\r\n\u2028\u2029]/g, " ");
}

/**
 * Text for between two JSX tags: plain words stay plain, and a name with a
 * brace, an angle bracket or an ampersand in it is written as a string
 * expression, so JSX reads none of them as markup or code.
 */
export function escapeJsxText(text: string): string {
  return /[{}<>&]/.test(text) ? `{${JSON.stringify(text)}}` : text;
}
