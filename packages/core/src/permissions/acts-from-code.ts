/*
 * WHETHER A VIEW'S CODE ASKS FOR ACTS, read from its text before it is
 * drawn: its names, marks and words taken one after another, then each
 * thing said of a name followed from what it is said of. Each step reads
 * the text once, so a view of any size is read while a person waits. Code
 * past what it reads is taken as asking, so the check says the view rather
 * than passes over it.
 */

/** What stands for a string, a template's words or a pattern among the marks: no name, and an end a value may have. */
const WORDS = '"';
const isName = (token: string | undefined): token is string => token !== undefined && /^[A-Za-z_$\u00aa-\uffff]/.test(token);
const NAME = /[\w$\u00aa-\u1fff\u200c\u200d\u2c00-\uffff]+/y;
const MARK = /=>|[=!<>]={1,2}|(?:\?\?|\|\||&&)=?|\?\.(?!\d)|[^]/y;
const NAMED_KEY = /\[\s{0,8}(["'`])([\w$]{1,64})\1\s{0,8}\]/y;
/** After these words comes a value, so a `/` there begins a pattern. */
const BEFORE_A_VALUE = /^(?:return|typeof|case|in|of|do|else|void|delete|throw|await|yield|new|instanceof)$/;
/** What these words' parentheses hold is asked, and a statement follows them. */
const BEFORE_A_STATEMENT = /^(?:if|while|for|with)$/;
const GLOBALS = /^(?:globalThis|window|self)$/;
/** How many characters it reads in search of a pattern's end where there is none. */
const MOST_READ_FOR_NO_PATTERN = 2_000_000;

/** A script as its names and marks, and where each `(` is closed: nothing of its comments, and one mark for whatever words it holds. `undefined` past what is read. */
function tokensOf(source: string): readonly [tokens: string[], closes: Map<number, number>] | undefined {
  const tokens: string[] = [];
  const closes = new Map<number, number>();
  /* Each `(` still open, and whether a statement follows its `)`. */
  const opened: (readonly [at: number, statement: boolean])[] = [];
  /* The depth of braces at which each template goes on being words. */
  const templates: number[] = [];
  let depth = 0;
  let statement = false;
  let spent = 0;
  const words = (from: number, quote: string): number => {
    tokens.push(WORDS);
    for (let at = from; at < source.length; at += 1) {
      const one = source[at];
      if (one === "\\") at += 1;
      else if (one === quote) return at + 1;
      else if (quote === "`" && one === "$" && source[at + 1] === "{") {
        templates.push((depth += 1));
        tokens.push("{");
        return at + 2;
      } else if (quote !== "`" && one === "\n") return at;
    }
    return source.length;
  };
  /* Where a pattern that begins here ends, or nothing where the line ends first. */
  const patternEnd = (from: number): number | undefined => {
    let among = false;
    let at = from + 1;
    for (; at < source.length && source[at] !== "\n"; at += 1) {
      const one = source[at];
      if (one === "\\") at += 1;
      else if (one === "[") among = true;
      else if (one === "]") among = false;
      else if (one === "/" && !among) return at + 1;
    }
    spent += at - from;
    return undefined;
  };
  const patternMayBegin = (): boolean => {
    const last = tokens.at(-1);
    if (last === undefined) return true;
    if (last === ")") return statement;
    if (last === "]" || last === WORDS) return false;
    if ((last === "+" || last === "-") && tokens.at(-2) === last) return false;
    if (/^[\w$\u00aa-\uffff]/.test(last)) return BEFORE_A_VALUE.test(last) && tokens.at(-2) !== ".";
    return true;
  };
  for (let at = 0; at < source.length; ) {
    const one = source[at]!;
    if (/\s/.test(one)) {
      at += 1;
      continue;
    }
    NAME.lastIndex = at;
    const name = NAME.exec(source)?.[0];
    if (name !== undefined) {
      tokens.push(name);
      at += name.length;
      continue;
    }
    if (one === "/" && (source[at + 1] === "/" || source[at + 1] === "*")) {
      const line = source[at + 1] === "/";
      const end = line ? source.indexOf("\n", at) : source.indexOf("*/", at + 2);
      at = end < 0 ? source.length : line ? end : end + 2;
      continue;
    }
    if (one === '"' || one === "'" || one === "`") {
      at = words(at + 1, one);
      continue;
    }
    if (one === "[") {
      NAMED_KEY.lastIndex = at;
      const key = NAMED_KEY.exec(source);
      if (key) {
        const last = tokens.at(-1);
        if (last === ")" || last === "]" || isName(last)) tokens.push(".");
        tokens.push(key[2]!);
        at += key[0].length;
        continue;
      }
    }
    if (one === "/" && patternMayBegin()) {
      const end = patternEnd(at);
      if (end !== undefined) {
        tokens.push(WORDS);
        at = end;
        continue;
      }
      if (spent > MOST_READ_FOR_NO_PATTERN) return undefined;
    }
    if (one === "(") opened.push([tokens.length, BEFORE_A_STATEMENT.test(tokens.at(-1) ?? "") && tokens.at(-2) !== "."]);
    if (one === ")") {
      const its = opened.pop();
      if (its) closes.set(its[0], tokens.length);
      statement = its?.[1] ?? false;
    }
    if (one === "{") depth += 1;
    if (one === "}") {
      const ends = templates.at(-1) === depth;
      depth -= 1;
      tokens.push("}");
      at += 1;
      if (ends) {
        templates.pop();
        at = words(at, "`");
      }
      continue;
    }
    MARK.lastIndex = at;
    const mark = MARK.exec(source)![0];
    tokens.push(mark === "?." ? "." : mark);
    at += mark.length;
  }
  return [tokens, closes];
}

/** A value as far as a name's is read: the name, or what is called and of what, and where it ends. */
type Value = readonly [name: string, of: string | undefined, called: boolean, end: number];

/**
 * Whether the code calls `act(…)` of `root`, under whatever name it gives
 * either. A frame's page is also given one by `connectGuest()`, or by
 * `GraviewGuest.connect()` in a page with no build.
 */
export function callsAct(source: string, root: string, frame: boolean): boolean {
  const read = tokensOf(source);
  if (read === undefined) return true;
  const [tokens, closes] = read;
  const follows = new Map<string, string[]>();
  /* Every name that is one of these, by another name or its own. */
  const everyNameOf = (names: Set<string>) => {
    const waiting = [...names];
    for (let one = waiting.pop(); one !== undefined; one = waiting.pop())
      for (const next of follows.get(one) ?? [])
        if (!names.has(next)) {
          names.add(next);
          waiting.push(next);
        }
  };
  const guests = new Set([root]);
  const pages = new Set(frame ? ["GraviewGuest"] : []);
  const makers = new Set(frame ? ["connectGuest"] : []);
  const acts = new Set<string>();
  const makes = (name: string, of?: string) => frame && (of === undefined ? makers.has(name) : name === "connectGuest" || (name === "connect" && pages.has(of)));

  const valueAt = (from: number): Value | undefined => {
    let at = from;
    let opened = 0;
    for (; tokens[at] === "(" || tokens[at] === "await"; at += 1) if (tokens[at] === "(") opened += 1;
    if (GLOBALS.test(tokens[at] ?? "") && tokens[at + 1] === ".") at += 2;
    let name = tokens[at];
    if (!isName(name)) return undefined;
    let of: string | undefined;
    if (tokens[at + 1] === "." && isName(tokens[at + 2]) && tokens[at + 3] === "(") [of, name, at] = [name, tokens[at + 2]!, at + 2];
    const called = tokens[at + 1] === "(";
    const closed = called ? closes.get(at + 1) : at;
    if (closed === undefined) return undefined;
    let end = closed;
    for (; opened > 0 && tokens[end + 1] === ")"; end += 1) opened -= 1;
    return [name, of, called, end];
  };

  /* Names given as a property of something: read as one whatever they are read from. */
  const properties = new Set<string>();
  /* Each thing given a value: the names given it whole, and the parts a pattern takes of it. */
  const given: (readonly [names: readonly string[], parts: readonly (readonly [part: string, as: string])[], value: Value])[] = [];
  /* A name with its type said, until what it is given. */
  let typed: string | undefined;
  for (let at = 0; at < tokens.length; at += 1) {
    const token = tokens[at]!;
    const before = tokens[at - 1];
    if (token === ":" && isName(before) && tokens[at - 2] !== ".") typed = before;
    if (frame && (token === "as" || token === ":") && before === "connectGuest" && isName(tokens[at + 1])) makers.add(tokens[at + 1]!);
    if (token === "=" || token === "??=" || token === "||=" || token === "&&=") {
      const value = valueAt(at + 1);
      if (value) {
        /* `this.g = graview`, `window.g = graview`: the property is a name of it too, wherever it is read from. */
        const property = isName(before) && tokens[at - 2] === ".";
        if (property) properties.add(before);
        const names = [...(isName(before) ? [before] : []), ...(typed !== undefined ? [typed] : [])];
        const parts: (readonly [string, string])[] = [];
        if (before === "}")
          for (let back = at - 2; back >= 0 && tokens[back] !== "{" && tokens[back] !== "}"; back -= 1)
            if (isName(tokens[back]) && (tokens[back - 1] === "{" || tokens[back - 1] === ",")) parts.push([tokens[back]!, tokens[back + 1] === ":" && isName(tokens[back + 2]) ? tokens[back + 2]! : tokens[back]!]);
        given.push([names, parts, value]);
        const [from, , called, end] = value;
        if (!called && tokens[end + 1] !== ".") {
          const its = follows.get(from);
          if (its) its.push(...names);
          else follows.set(from, [...names]);
        }
      }
    }
    if (token === "=" || token === ";" || token === "{" || token === "}") typed = undefined;
  }

  if (frame) {
    everyNameOf(pages);
    for (const [names, parts, [from, , called, end]] of given) {
      if (called) continue;
      const part = tokens[end + 1] === "." ? tokens[end + 2] : undefined;
      if (part === "connectGuest" || (part === "connect" && pages.has(from))) for (const name of names) makers.add(name);
      if (part === undefined && pages.has(from)) for (const [taken, as] of parts) if (taken === "connect") makers.add(as);
    }
    everyNameOf(makers);
    for (const [names, , [from, of, called, end]] of given) if (called && tokens[end + 1] !== "." && makes(from, of)) for (const name of names) guests.add(name);
  }

  /* Each call that gives a guest: what it is asked at once, and what is told of it. */
  for (let at = 0; frame && at < tokens.length; at += 1) {
    if (tokens[at + 1] !== "(" || !makes(tokens[at]!, tokens[at - 1] === "." ? (tokens[at - 2] ?? "") : undefined)) continue;
    let end = closes.get(at + 1);
    if (end === undefined) continue;
    let start = at;
    while (tokens[start - 1] === "." && isName(tokens[start - 2])) start -= 2;
    while (tokens[start - 1] === "await") start -= 1;
    /* `(await connectGuest())`, and not what it is handed to: `open(connectGuest())`. */
    for (let around = 0; around < 4 && tokens[start - 1] === "(" && tokens[end + 1] === ")" && !(isName(tokens[start - 2]) && !BEFORE_A_VALUE.test(tokens[start - 2]!)) && tokens[start - 2] !== ")"; around += 1) [start, end] = [start - 1, end + 1];
    if (tokens[end + 1] !== ".") continue;
    if (tokens[end + 2] === "act") return true;
    if (tokens[end + 2] === "then" && tokens[end + 3] === "(") {
      let heard = end + 4;
      while (tokens[heard] === "async" || tokens[heard] === "(") heard += 1;
      if (isName(tokens[heard])) guests.add(tokens[heard]!);
    }
  }
  everyNameOf(guests);

  for (const [names, parts, [from, of, called, end]] of given) {
    const isGuest = called ? makes(from, of) : guests.has(from);
    if (!isGuest) continue;
    if (tokens[end + 1] !== ".") for (const [taken, as] of parts) if (taken === "act") acts.add(as);
    if (tokens[end + 1] === "." && tokens[end + 2] === "act") for (const name of names) acts.add(name);
  }
  everyNameOf(acts);

  const callAt = (at: number) => tokens[at] === "(" || (tokens[at] === "." && tokens[at + 1] === "(");
  return tokens.some((token, at) => {
    /* `(graview).act(…)`, `((act))(…)`: what parentheses hold alone is what they hold. */
    let [back, after] = [at - 1, at + 1];
    while (tokens[back] === "(" && tokens[after] === ")") [back, after] = [back - 1, after + 1];
    const own = tokens[back] !== "." || properties.has(token);
    if (own && acts.has(token) && callAt(after)) return true;
    return (own || GLOBALS.test(tokens[back - 1] ?? "")) && guests.has(token) && tokens[after] === "." && tokens[after + 1] === "act" && callAt(after + 2);
  });
}

/**
 * WHETHER A WORKER VIEW'S SCRIPT ASKS FOR AN ACT FROM ITS OWN CODE:
 * `graview.act(…)`, under whatever name it gives either. A press bound with
 * `data-act` is the host's, and is not one. Its comments and its words are
 * left out.
 */
export const actsFromCode = (source: string): boolean => callsAct(source, "graview", false);
