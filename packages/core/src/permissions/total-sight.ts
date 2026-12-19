import { isPlaceless } from "../rooms/kind.js";
import { linkedRelations } from "../schema/linked.js";
import type { AnySchema } from "../schema/schema.js";
import type { Policy } from "./types.js";
import { scopedSight } from "./sight.js";

/**
 * WHETHER EVERY MEMBER OF THE APP SEES EVERY RECORD AND EVERY FIELD OF IT:
 * no sight is declared, or every kind is seen by everybody, whole. A sight
 * that keeps fields (`hide`, or a `fields` list) shows a kind in part, so a
 * kind only such a sight gives everybody is not seen whole.
 *
 * Nor is a record another party answers for, seat by seat: an app with a
 * relation to another app's records, or with a kind its host keeps, reads
 * those as whoever is looking, so its sight is not total, whatever its own
 * policy says. A computed value that walks such a link is read the same way.
 *
 * Where it is not, a worker view's act from its own code is refused, and
 * applies only from a press the host saw, and a frame view's is confirmed by
 * the person in the host's own dialog (`@graview/guest`'s `sightIsTotal`,
 * which asks this). A change to the app that makes it not
 * so says each kept view that acts from its code (`editDocument`'s
 * `notices`).
 */
export function everyKindSeenWhole(app: { readonly schema: AnySchema; readonly policy?: Policy | undefined }): boolean {
  if (app.schema.definitions.some((definition) => !isPlaceless(definition) && readAsTheSeat(definition))) return false;
  const sees = app.policy?.sees ?? [];
  if (sees.length === 0) return true;
  const whole = (sight: (typeof sees)[number]) => sight.fields === undefined && (sight.hide?.length ?? 0) === 0;
  // The framework's own kinds (a room's messages, a conversation with the AI) are never a view's to write.
  return (app.schema.kinds as readonly string[])
    .filter((kind) => !isPlaceless(app.schema.tryDefinition(kind)))
    .every((kind) => sees.some((sight) => sight.roles === "*" && !scopedSight(sight) && whole(sight) && sight.kinds.includes(kind)));
}

/** Whether a kind's records hold what is answered for whoever is looking: kept by the host, or linked in another app. */
const readAsTheSeat = (definition: unknown): boolean => (definition as { readonly host?: unknown }).host !== undefined || linkedRelations(definition as never).size > 0;

/**
 * A script with its comments and what its strings say taken out, so only what
 * it does is read: `x["act"]` is `x.act`, and what a template works out
 * (`${…}`) stays. An HTML page's scripts and its `on…` attributes alone.
 */
function codeOf(source: string): string {
  if (/<script\b/i.test(source)) {
    const scripts = [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map((one) => one[1]!);
    const heard = [...source.replace(/<script\b[\s\S]*?<\/script\s*>/gi, "").matchAll(/\son[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((one) => one[1] ?? one[2] ?? "");
    return [...scripts, ...heard].map(codeOf).join("\n;\n");
  }
  let out = "";
  /* The depth of braces at which each template goes on being words. */
  const templates: number[] = [];
  let depth = 0;
  const words = (from: number, quote: string): number => {
    let at = from;
    for (; at < source.length; at += 1) {
      if (source[at] === "\\") at += 1;
      else if (source[at] === quote) return at + 1;
      else if (quote === "`" && source[at] === "$" && source[at + 1] === "{") {
        templates.push((depth += 1));
        out += " ${";
        return at + 2;
      } else if (quote !== "`" && source[at] === "\n") return at;
    }
    return at;
  };
  for (let at = 0; at < source.length; ) {
    const one = source[at]!;
    const two = source.slice(at, at + 2);
    if (two === "//" || two === "/*") {
      const end = two === "//" ? source.indexOf("\n", at) : source.indexOf("*/", at + 2);
      at = end < 0 ? source.length : two === "//" ? end : end + 2;
      out += " ";
    } else if (one === "[" && /^\[\s*(["'`])[\w$]+\1\s*\]/.test(source.slice(at, at + 80))) {
      const [whole, , name] = /^\[\s*(["'`])([\w$]+)\1\s*\]/.exec(source.slice(at, at + 80))!;
      out += `${/[\w$)\]]\s*$/.test(out) ? "." : ""}${name!}`;
      at += whole.length;
    } else if (one === '"' || one === "'" || one === "`") {
      out += '""';
      at = words(at + 1, one);
    } else if (one === "/" && /(?:^|[(,=:[!&|?{};+\-*%~^<>\n]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw))\s*$/.test(out.slice(-40))) {
      const pattern = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/.exec(source.slice(at, at + 2_000));
      out += pattern ? '""' : one;
      at += pattern ? pattern[0].length : 1;
    } else {
      if (one === "{") depth += 1;
      if (one === "}") {
        if (templates.at(-1) === depth) {
          templates.pop();
          depth -= 1;
          out += "}";
          at = words(at + 1, "`");
          continue;
        }
        depth -= 1;
      }
      out += one;
      at += 1;
    }
  }
  return out;
}

/** Whether the code calls `act(…)` of one of these, under whatever name it gives it. */
function callsAct(source: string, root: string, made?: string): boolean {
  const code = codeOf(source);
  const name = "[A-Za-z_$][\\w$]*";
  const safe = (one: string) => one.replace(/\$/g, "\\$");
  const makers = new Set(made === undefined ? [] : [made]);
  if (made !== undefined) for (const [, as] of code.matchAll(new RegExp(`\\b${made}\\s+as\\s+(${name})|\\b${made}\\s*:\\s*(${name})`, "g"))) if (as) makers.add(as);
  const of = (names: Iterable<string>) => [...names].map(safe).join("|");
  const named = new Set([root]);
  /* What it is: the global, what the maker answers, or a name already given either. */
  const it = () => `(?:await\\s+)?(?:(?:globalThis|window|self)\\s*\\??\\.\\s*)?(?:${of(named)})(?![\\w$]|\\s*(?:\\?\\.|\\.|\\())${makers.size > 0 ? `|(?:await\\s+)?(?:${name}\\s*\\.\\s*)?(?:${of(makers)})\\s*\\([^()]*\\)(?!\\s*\\??\\.)` : ""}`;
  for (let before = 0; before !== named.size; ) {
    before = named.size;
    for (const [, as] of code.matchAll(new RegExp(`(?<![\\w$.])(${name})\\s*(?::[^=;{}]*)?=\\s*(?:${it()})`, "g"))) named.add(as!);
    if (makers.size > 0) for (const [, as] of code.matchAll(new RegExp(`(?:${of(makers)})\\s*\\([^()]*\\)\\s*\\.\\s*then\\s*\\(\\s*(?:async\\s*)?\\(?\\s*(${name})`, "g"))) named.add(as!);
  }
  const whole = `(?:(?<![\\w$.])(?:(?:globalThis|window|self)\\s*\\??\\.\\s*)?(?:${of(named)})${makers.size > 0 ? `|(?:${of(makers)})\\s*\\([^()]*\\)\\s*\\)?` : ""})`;
  if (new RegExp(`${whole}\\s*(?:\\?\\.|\\.)\\s*act\\s*(?:\\?\\.\\s*)?\\(`).test(code)) return true;
  /* `const { act } = …` or `{ act: ask }`, or `const ask = ….act`, then called. */
  const calls = new Set<string>();
  for (const [, inside] of code.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*=\\s*(?:${it()})`, "g"))) {
    const act = /(?:^|,)\s*act\b(?:\s*:\s*([A-Za-z_$][\w$]*))?/.exec(inside!);
    if (act) calls.add(act[1] ?? "act");
  }
  for (const [, as] of code.matchAll(new RegExp(`(${name})\\s*=\\s*${whole}\\s*(?:\\?\\.|\\.)\\s*act\\b`, "g"))) calls.add(as!);
  return calls.size > 0 && new RegExp(`(?<![\\w$.])(?:${of(calls)})\\s*(?:\\?\\.\\s*)?\\(`).test(code);
}

/**
 * WHETHER A WORKER VIEW'S SCRIPT ASKS FOR AN ACT FROM ITS OWN CODE:
 * `graview.act(…)`, under whatever name it gives either. A press bound with
 * `data-act` is the host's, and is not one. Read from the text, its comments
 * and its words left out, so a view is judged before it is drawn.
 */
export const actsFromCode = (source: string): boolean => callsAct(source, "graview");

/** Whether a frame view's page asks for an act: `guest.act(…)`, or `act(…)` of what `connectGuest()` answered (`GraviewGuest.connect()` in a page with no build), which the host confirms with the person where the app's sight is not total. */
export const actsFromFrame = (source: string): boolean => callsAct(source, "guest", "connectGuest") || callsAct(source, "guest", "connect");
