import { callsAct } from "./acts-from-code.js";

/** A script's type a browser runs: none, a JavaScript type, or a module. A data block (JSON, a template, an import map) is not run. */
const RUNS = /^(?:|module|(?:text|application)\/(?:x-)?(?:java|ecma)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/i;
function runs(tag: string): boolean {
  const type = /\stype\s{0,8}=\s{0,8}(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/i.exec(tag);
  if (!type) return true;
  return RUNS.test((type[1] ?? type[2] ?? type[3] ?? "").trim());
}

/** What a page runs: its scripts, and its `on…` attributes. A source with no `<script` is a script itself. */
function scriptsOf(page: string): readonly [runs: string[], others: string[]] {
  const opens = /<script(?=[\s/>])/gi;
  const shuts = /<\/script/gi;
  const scripts: string[] = [];
  const others: string[] = [];
  let rest = "";
  let from = 0;
  for (let open = opens.exec(page); open; open = opens.exec(page)) {
    const starts = page.indexOf(">", open.index);
    if (starts < 0) break;
    shuts.lastIndex = starts;
    const ends = shuts.exec(page)?.index ?? page.length;
    rest += page.slice(from, open.index);
    (runs(page.slice(open.index, starts)) ? scripts : others).push(page.slice(starts + 1, ends));
    from = ends;
    opens.lastIndex = ends;
  }
  if (scripts.length === 0 && others.length === 0) return [[page], []];
  rest += page.slice(from);
  return [[...scripts, ...[...rest.matchAll(/\son[a-z]{1,40}\s{0,8}=\s{0,8}(?:"([^"]*)"|'([^']*)')/gi)].map((one) => one[1] ?? one[2] ?? "")], others];
}

/** Whether a frame view's page asks for an act: `guest.act(…)`, or `act(…)` of what `connectGuest()` answered (`GraviewGuest.connect()` in a page with no build), which the host confirms with the person where the app's sight is not total. */
export function actsFromFrame(source: string): boolean {
  const [scripts, others] = scriptsOf(source);
  /* Read together, for a name one gives and another uses; and each alone, as a browser runs it. A block of another type is read alone too, where the page was read wrong. */
  if (callsAct(scripts.join("\n;\n"), "guest", true) || [...(scripts.length > 1 ? scripts : []), ...others].some((one) => callsAct(one, "guest", true))) return true;
  /* And what such a block holds read as a page, from its first script on. */
  return others.some((one) => {
    const at = one.search(/<script(?=[\s/>])/i);
    return at >= 0 && actsFromFrame(one.slice(at));
  });
}
