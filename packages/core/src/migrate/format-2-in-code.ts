import type { HandChange, SourceFile } from "./registry.js";
import { closing, codeOnly, entriesOf, indentAt, keysNamed, lineAt, propertiesOf, stringAt, type Property, type Span } from "./source.js";

/*
 * FORMAT 2, IN CODE (0.3.0). What `upgradeToFormat2` does to a document,
 * said of a `defineApp` written in TypeScript as the text to write:
 *
 *   - a lens with a title is a view: `lenses` → `viewItems`, each one's
 *     `name` → `draws`, `on` → `of`, and an `id`, its title as an address
 *     word (the address it had); a lens with no title stays in `lenses`;
 *   - `pages.lists` goes: each kind's list is a view, `{ id, of, draws:
 *     "list", options: { filters, sort, group }, … }`, first in `viewItems`;
 *   - `pages.scene` and `pages.pages` go;
 *   - a word of `pages.primary`, `order`, `hide` or `first` that named a
 *     lens by its title names its view by id;
 *   - `sceneTitle()` and `pagesTitle()` are the constants SCENE_TITLE and PAGES_TITLE.
 */

/** An address word, as format 2 makes one of a title (upgrade-to-2.ts). */
const slug = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Text with spans replaced, the latest first so the earlier offsets hold. */
function edited(text: string, from: number, edits: readonly { readonly start: number; readonly end: number; readonly write: string }[]): string {
  let out = text;
  // The latest first, and of two at one place the replacement before the insertion, so an insertion is never overwritten.
  for (const one of [...edits].sort((a, b) => b.start - a.start || b.end - a.end)) out = out.slice(0, one.start - from) + one.write + out.slice(one.end - from);
  return out;
}

const object = (code: string, span: Span): { open: number; close: number } | undefined => {
  if (code[span.start] !== "{") return undefined;
  const close = closing(code, span.start);
  return close === -1 || close + 1 !== span.end ? undefined : { open: span.start, close };
};

/** A lens object literal as a view: its id before its first key, `name` drawn, `on` the kind it is of. */
function asView(text: string, span: Span, props: readonly Property[], id: string): string {
  const first = props[0];
  const multiline = first !== undefined && text.slice(span.start, first.keyStart).includes("\n");
  const said = `id: ${JSON.stringify(id)},`;
  const edits = [
    first ? { start: first.keyStart, end: first.keyStart, write: multiline ? `${said}\n${indentAt(text, first.keyStart)}` : `${said} ` } : { start: span.start + 1, end: span.start + 1, write: ` ${said} ` },
    ...props.filter((one) => one.key === "name").map((one) => ({ start: one.keyStart, end: one.keyEnd, write: "draws" })),
    ...props.filter((one) => one.key === "on").map((one) => ({ start: one.keyStart, end: one.keyEnd, write: "of" })),
  ];
  return edited(text.slice(span.start, span.end), span.start, edits);
}

const lines = (text: string, start: number, end: number): { line: number; through?: number } => {
  const line = lineAt(text, start);
  const through = lineAt(text, end);
  return through > line ? { line, through } : { line };
};

export function format2InCode({ text, kinds }: SourceFile): HandChange[] {
  if (!/\b(lenses|lists|sceneTitle|pagesTitle|scene|pages)\b/.test(text)) return [];
  const code = codeOnly(text);
  const changes: HandChange[] = [];
  const ids = new Map<string, string>(); // a lens's title, said lowercase, to its view's id
  const pending: (readonly Property[])[] = []; // the arrangements found, read once every lens's id is known
  // Each id given once, as the document's upgrade gives them: a second of one word is "<word>-2".
  const taken = new Set<string>();
  const fresh = (wanted: string, avoid: ReadonlySet<string> = new Set()): string => {
    let id = wanted;
    for (let n = 2; taken.has(id) || avoid.has(id); n += 1) id = `${wanted}-${n}`;
    taken.add(id);
    return id;
  };

  /* A lens with a title is a view. */
  for (const at of keysNamed(code, "lenses")) {
    if (code[at.valueStart] !== "[") continue;
    const close = closing(code, at.valueStart);
    if (close === -1) continue;
    const elements = entriesOf(code, at.valueStart, close).map((span) => {
      const literal = object(code, span);
      const props = literal ? propertiesOf(text, code, literal.open, literal.close) : [];
      const title = props.find((one) => one.key === "title");
      return { span, props, title, titleText: title ? stringAt(text, title.value) : undefined };
    });
    const titled = elements.filter((one) => one.title !== undefined);
    if (titled.length === 0) continue;
    const viewText = (one: (typeof elements)[number]) => {
      const id = one.titleText !== undefined ? fresh(slug(one.titleText) || "view") : "<its title as an address word>";
      if (one.titleText !== undefined) ids.set(one.titleText.trim().toLowerCase(), id);
      return asView(text, one.span, one.props, id);
    };
    const indent = indentAt(text, at.keyStart);
    if (titled.length === elements.length) {
      // Every lens is a view: the same list, under its new name, each item rewritten in place (comments between them kept).
      const edits = elements.map((one) => ({ start: one.span.start, end: one.span.end, write: viewText(one) }));
      // The comma after the list is on the lines replaced, so the text to write ends with it too.
      const comma = /^\s*,/.exec(code.slice(close + 1))?.[0];
      const write = `viewItems: ${edited(text.slice(at.valueStart, close + 1), at.valueStart, edits)}${comma ? "," : ""}`;
      changes.push({
        ...lines(text, at.keyStart, close + (comma?.length ?? 0)),
        says: `Every lens here has a title, so each is one of the app's views: write lenses as viewItems, each lens's name as draws and on as of, with its id, the address word its title made.`,
        write: `${indent}${write}`,
      });
    } else {
      const items = titled.map((one) => `${indent}  ${viewText(one)}`).join(",\n");
      changes.push({
        ...lines(text, at.keyStart, close),
        says: `${titled.length === 1 ? "The lens" : `The ${titled.length} lenses`} with a title ${titled.length === 1 ? "is a view" : "are views"}: take ${titled.length === 1 ? "it" : "them"} out of lenses and write viewItems beside it (a lens with no title stays in lenses, bindings the checker holds).`,
        write: `${indent}viewItems: [\n${items},\n${indent}],`,
      });
    }
  }

  /* pages: its lists are views, its switch goes, and a lens's title in its arrangement is its view's id. */
  for (const at of keysNamed(code, "pages")) {
    if (code[at.valueStart] !== "{") continue;
    const close = closing(code, at.valueStart);
    if (close === -1) continue;
    const props = propertiesOf(text, code, at.valueStart, close);
    const keys = new Set(props.map((one) => one.key));
    // An arrangement, not some other object called pages: it says one of the words only an arrangement says.
    if (!["primary", "order", "first", "hide", "lists", "scene", "pages"].some((key) => keys.has(key))) continue;
    for (const one of props) {
      if (one.key === "lists" && code[one.value.start] === "{") {
        const listsClose = closing(code, one.value.start);
        // In the kinds' order, as the document's upgrade writes them: as declared where the declaration is read, else as written.
        const order = props.find((prop) => prop.key === "order");
        const ordered = order && code[order.value.start] === "[" ? entriesOf(code, order.value.start, closing(code, order.value.start)).flatMap((span) => stringAt(text, span) ?? []) : [];
        const declared = [...new Set([...ordered, ...kinds.map((one) => one.kind)])];
        // A list's id gives way to a picture's: the address a lens's title made stays the lens's.
        const pictured = new Set(taken);
        const rank = (kind: string) => (declared.includes(kind) ? declared.indexOf(kind) : declared.length);
        const said = propertiesOf(text, code, one.value.start, listsClose).map((list, index) => ({ list, index }));
        const items = said.sort((a, b) => rank(a.list.key) - rank(b.list.key) || a.index - b.index).map(({ list }) => {
          const kind = list.key;
          const plural = kinds.find((one) => one.kind === kind)?.plural;
          const id = fresh(slug(plural ?? `${kind}s`) || slug(kind) || kind, pictured);
          const literal = object(code, list.value);
          const fields = literal ? propertiesOf(text, code, literal.open, literal.close) : [];
          const said = (key: string) => fields.find((field) => field.key === key);
          const options = ["filters", "sort", "group"].flatMap((key) => (said(key) ? [`${key}: ${text.slice(said(key)!.value.start, said(key)!.value.end)}`] : []));
          const rest = fields.filter((field) => !["filters", "sort", "group"].includes(field.key)).map((field) => {
            // What a list opens as is named by its view's id, not its title.
            const opens = field.key === "opens" ? stringAt(text, field.value) : undefined;
            const id = opens === undefined ? undefined : ids.get(opens.trim().toLowerCase());
            return id !== undefined ? `opens: ${JSON.stringify(id)}` : text.slice(field.span.start, field.span.end);
          });
          const parts = [`id: ${JSON.stringify(id)}`, `of: ${JSON.stringify(kind)}`, `draws: "list"`, ...(options.length > 0 ? [`options: { ${options.join(", ")} }`] : []), ...rest];
          return `{ ${parts.join(", ")} }`;
        });
        changes.push({
          ...lines(text, one.span.start, one.span.end),
          says: `pages.lists goes: each kind's list is one of the app's views. Take lists out of pages and write these first in viewItems (each id is the kind's plural as an address word; its filters, sort and group are its options).`,
          write: items.map((item) => `${indentAt(text, one.keyStart)}${item},`).join("\n"),
        });
      }
      if (one.key === "scene" || one.key === "pages") {
        changes.push({ ...lines(text, one.span.start, one.span.end), says: `pages.${one.key} named the scene-and-pages switch, which 0.3.0 does not have: take it away.` });
      }
    }
    // The arrangement's words, read after the lenses so a title can be said as the id its view has.
    pending.push(props);
  }

  /* A lens's title in the arrangement names its view by id. */
  for (const props of pending) {
    for (const one of props) {
      if (!["primary", "order", "hide", "first"].includes(one.key)) continue;
      const spans = code[one.value.start] === "[" ? entriesOf(code, one.value.start, closing(code, one.value.start)) : [one.value];
      for (const span of spans) {
        const word = stringAt(text, span);
        const id = word === undefined ? undefined : ids.get(word.trim().toLowerCase());
        if (word === undefined || id === undefined || id === word) continue;
        changes.push({ line: lineAt(text, span.start), says: `pages.${one.key} names the view "${word}" by its id now: write ${JSON.stringify(id)} for ${text.slice(span.start, span.end)}.` });
      }
    }
  }

  /* The scene's and the pages' titles are constants. */
  for (const [name, now] of [["sceneTitle", "SCENE_TITLE"], ["pagesTitle", "PAGES_TITLE"]] as const) {
    for (const match of code.matchAll(new RegExp(`(?<![\\w$.])${name}\\s*\\(\\s*\\)`, "g"))) {
      changes.push({ line: lineAt(text, match.index), says: `${name}() is the constant ${now} now: write ${now}, and import it where ${name} was imported from.` });
    }
  }
  return changes.sort((a, b) => a.line - b.line);
}
