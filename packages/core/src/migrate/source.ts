/*
 * READING A SOURCE FILE'S DECLARATION WITHOUT RUNNING IT.
 *
 * `graview migrate` rewrites JSON, which it can read whole. A `defineApp` in
 * TypeScript it does not rewrite — comments, imports and expressions are the
 * author's — but it can find, in the text, the object literals an older
 * release's shapes were written as, and say the exact text to write instead.
 * These are the few pieces that takes: the text with comments and strings
 * blanked (so a brace in a comment is not a brace), the bracket that closes
 * one, an object's top-level properties, and a string literal's value.
 *
 * Every function here keeps offsets: the blanked text is the same length as
 * the text, line for line, so a span found in one is the same span in the other.
 */

/** The words after which a slash starts a regular expression rather than divides. */
const REGEX_AFTER = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "yield", "await"]);

/** The text with every comment and the inside of every string, template and regular expression blanked to spaces; newlines and length kept. */
export function codeOnly(text: string): string {
  const out = text.split("");
  const blank = (from: number, to: number) => {
    for (let i = from; i < to; i++) if (out[i] !== "\n") out[i] = " ";
  };
  let i = 0;
  let last = ""; // the last character of code that was not white space, to tell a division from a regular expression
  while (i < text.length) {
    const c = text[i]!;
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      const end = text.indexOf("\n", i);
      const stop = end === -1 ? text.length : end;
      blank(i, stop);
      i = stop;
      continue;
    }
    if (c === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      blank(i, stop);
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
      // A quote never closed on its line is no string (an apostrophe in JSX text): it is left as it is.
      if (text[j] !== c) {
        i += 1;
        continue;
      }
      blank(i + 1, j);
      i = j + 1;
      last = c;
      continue;
    }
    if (c === "`") {
      let j = i + 1;
      let depth = 0;
      while (j < text.length) {
        const d = text[j]!;
        if (d === "\\") {
          j += 2;
          continue;
        }
        if (depth === 0 && d === "`") break;
        if (d === "$" && text[j + 1] === "{") {
          depth += 1;
          j += 2;
          continue;
        }
        if (depth > 0 && d === "{") depth += 1;
        if (depth > 0 && d === "}") depth -= 1;
        j += 1;
      }
      blank(i + 1, Math.min(j, text.length));
      i = j + 1;
      last = "`";
      continue;
    }
    // A slash opens a regular expression where a value is expected: after an operator or a word like return; never in a JSX closing tag (</p>).
    const word = /([A-Za-z_$][\w$]*)\s*$/.exec(text.slice(Math.max(0, i - 12), i))?.[1];
    if (c === "/" && next !== ">" && last !== "<" && (last === "" || "(,=:[!&|?{};+-*%>~^".includes(last) || (word !== undefined && REGEX_AFTER.has(word)))) {
      // A regular expression literal: up to the unescaped slash outside a class.
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== "\n") {
        const d = text[j]!;
        if (d === "\\") {
          j += 2;
          continue;
        }
        if (d === "[") inClass = true;
        else if (d === "]") inClass = false;
        else if (d === "/" && !inClass) break;
        j += 1;
      }
      blank(i + 1, Math.min(j, text.length));
      i = j + 1;
      last = "/";
      continue;
    }
    if (!/\s/.test(c)) last = c;
    i += 1;
  }
  return out.join("");
}

const CLOSES: Readonly<Record<string, string>> = { "{": "}", "[": "]", "(": ")" };

/** The index of the bracket that closes the one at `open`, in blanked code; -1 when it is never closed. */
export function closing(code: string, open: number): number {
  const stack: string[] = [];
  for (let i = open; i < code.length; i++) {
    const c = code[i]!;
    if (CLOSES[c]) stack.push(CLOSES[c]!);
    else if (c === "}" || c === "]" || c === ")") {
      if (stack.pop() !== c) return -1;
      if (stack.length === 0) return i;
    }
  }
  return -1;
}

export interface Span {
  readonly start: number;
  readonly end: number;
}

/** The comma-separated entries between a bracket at `open` and the one at `close`, each trimmed of white space; an empty one (a trailing comma) left out. */
export function entriesOf(code: string, open: number, close: number): Span[] {
  const spans: Span[] = [];
  let depth = 0;
  let from = open + 1;
  const push = (to: number) => {
    let s = from;
    let e = to;
    while (s < e && /\s/.test(code[s]!)) s += 1;
    while (e > s && /\s/.test(code[e - 1]!)) e -= 1;
    if (e > s) spans.push({ start: s, end: e });
  };
  for (let i = open + 1; i < close; i++) {
    const c = code[i]!;
    if (c === "{" || c === "[" || c === "(") depth += 1;
    else if (c === "}" || c === "]" || c === ")") depth -= 1;
    else if (c === "," && depth === 0) {
      push(i);
      from = i + 1;
    }
  }
  push(close);
  return spans;
}

export interface Property {
  readonly key: string;
  /** The whole `key: value` entry. */
  readonly span: Span;
  readonly keyStart: number;
  readonly keyEnd: number;
  readonly value: Span;
}

/** An object literal's own properties, `key: value` each; a spread, a method or a shorthand is not one. */
export function propertiesOf(text: string, code: string, open: number, close: number): Property[] {
  const found: Property[] = [];
  for (const span of entriesOf(code, open, close)) {
    const head = /^([A-Za-z_$][\w$]*|"[^"\n]*"|'[^'\n]*')\s*:/.exec(code.slice(span.start, span.end));
    if (!head) continue;
    const keyEnd = span.start + head[1]!.length;
    const raw = text.slice(span.start, keyEnd);
    const key = raw.startsWith('"') || raw.startsWith("'") ? raw.slice(1, -1) : raw;
    let valueStart = span.start + head[0].length;
    while (valueStart < span.end && /\s/.test(code[valueStart]!)) valueStart += 1;
    found.push({ key, span, keyStart: span.start, keyEnd, value: { start: valueStart, end: span.end } });
  }
  return found;
}

/** A string literal's value, when the span is one string literal and nothing else. */
export function stringAt(text: string, span: Span): string | undefined {
  const said = text.slice(span.start, span.end);
  const match = /^(["'])((?:\\.|(?!\1).)*)\1$/s.exec(said);
  if (!match) return undefined;
  try {
    return match[1] === '"' ? (JSON.parse(said) as string) : (JSON.parse(`"${match[2]!.replace(/\\'/g, "'").replace(/"/g, '\\"')}"`) as string);
  } catch {
    return match[2];
  }
}

/** The line a character is on, from 1. */
export const lineAt = (text: string, at: number): number => text.slice(0, at).split("\n").length;

/** The white space a line starts with. */
export const indentAt = (text: string, at: number): string => {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  return /^[ \t]*/.exec(text.slice(start))![0];
};

/** Every `key:` property (or `key=` attribute, when asked) of that name in the code, with the bracket its value opens when it opens one. */
export function keysNamed(code: string, key: string, options: { readonly attribute?: boolean } = {}): { readonly keyStart: number; readonly valueStart: number }[] {
  const found: { keyStart: number; valueStart: number }[] = [];
  const pattern = new RegExp(`(?<![\\w$.])${key.replace(/[$]/g, "\\$")}\\s*(${options.attribute ? ":|=(?!=|>)" : ":"})\\s*`, "g");
  for (const match of code.matchAll(pattern)) {
    // `a ? key : b` is not a property: the character before the key, skipping white space, opens or separates an object.
    let before = match.index - 1;
    while (before >= 0 && /\s/.test(code[before]!)) before -= 1;
    const prior = before >= 0 ? code[before]! : "";
    if (match[1] === ":" && prior !== "{" && prior !== ",") continue;
    if (match[1] === ":" && inTypeLiteral(code, match.index)) continue;
    // An attribute follows its tag's name or another attribute; "const key =" and "key = …;" are a variable.
    if (match[1] !== ":" && (!/[\w$}"')]/.test(prior) || /\b(?:const|let|var)\s*$/.test(code.slice(Math.max(0, match.index - 8), match.index)))) continue;
    found.push({ keyStart: match.index, valueStart: match.index + match[0].length });
  }
  return found;
}

/** Whether the brace a key stands in opens a type: an interface's body, a type alias, a generic's argument or a union or intersection. */
function inTypeLiteral(code: string, at: number): boolean {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    const c = code[i]!;
    if (c === "}" || c === "]" || c === ")") depth += 1;
    else if (c === "{" || c === "[" || c === "(") {
      if (depth === 0) {
        if (c !== "{") return false;
        const before = code.slice(Math.max(0, i - 200), i);
        return /(?:\binterface\s+[\w$]+(?:<[^{}]*>)?(?:\s+extends\s+[^{}]+)?|\btype\s+[\w$]+(?:<[^{}]*>)?\s*=|[<&|])\s*$/.test(before);
      }
      depth -= 1;
    }
  }
  return false;
}

/** Where a value that starts at `start` ends: its closing bracket when it opens one, else the next comma or closing bracket at its own depth. */
export function valueEnd(code: string, start: number): number {
  const c = code[start];
  if (c === "{" || c === "[" || c === "(") {
    const close = closing(code, start);
    if (close !== -1 && !/^\s*[.?([]/.test(code.slice(close + 1, close + 3))) return close + 1;
  }
  let depth = 0;
  for (let i = start; i < code.length; i++) {
    const d = code[i]!;
    if (d === "{" || d === "[" || d === "(") depth += 1;
    else if (d === "}" || d === "]" || d === ")") {
      if (depth === 0) return trimEnd(code, start, i);
      depth -= 1;
    } else if ((d === "," || d === ";") && depth === 0) return trimEnd(code, start, i);
  }
  return code.length;
}

const trimEnd = (code: string, start: number, end: number): number => {
  let e = end;
  while (e > start && /\s/.test(code[e - 1]!)) e -= 1;
  return e;
};

/** Each kind a text declares (`defineNode("<kind>", { plural: "…" })`), in order, with the plural it says. */
export function kindsIn(text: string, code: string = codeOnly(text)): { readonly kind: string; readonly plural?: string }[] {
  const found: { kind: string; plural?: string }[] = [];
  for (const match of code.matchAll(/\bdefineNode\s*(?:<[^>]*>)?\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const close = closing(code, open);
    if (close === -1) continue;
    const [kindSpan, specSpan] = entriesOf(code, open, close);
    if (!kindSpan || !specSpan || code[specSpan.start] !== "{") continue;
    const kind = stringAt(text, kindSpan);
    const specClose = closing(code, specSpan.start);
    if (kind === undefined || specClose === -1) continue;
    const plural = propertiesOf(text, code, specSpan.start, specClose).find((one) => one.key === "plural");
    const said = plural ? stringAt(text, plural.value) : undefined;
    found.push(said !== undefined ? { kind, plural: said } : { kind });
  }
  return found;
}
