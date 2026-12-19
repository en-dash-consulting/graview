import { callsAct } from "./acts-from-code.js";

/** What a page runs: its scripts, and its `on…` attributes. A source with no `<script` is a script itself. */
function scriptsOf(page: string): string[] {
  const opens = /<script(?=[\s/>])/gi;
  const shuts = /<\/script/gi;
  const scripts: string[] = [];
  let rest = "";
  let from = 0;
  for (let open = opens.exec(page); open; open = opens.exec(page)) {
    const starts = page.indexOf(">", open.index);
    if (starts < 0) break;
    shuts.lastIndex = starts;
    const ends = shuts.exec(page)?.index ?? page.length;
    rest += page.slice(from, open.index);
    scripts.push(page.slice(starts + 1, ends));
    from = ends;
    opens.lastIndex = ends;
  }
  if (scripts.length === 0) return [page];
  rest += page.slice(from);
  return [...scripts, ...[...rest.matchAll(/\son[a-z]{1,40}\s{0,8}=\s{0,8}(?:"([^"]*)"|'([^']*)')/gi)].map((one) => one[1] ?? one[2] ?? "")];
}

/** Whether a frame view's page asks for an act: `guest.act(…)`, or `act(…)` of what `connectGuest()` answered (`GraviewGuest.connect()` in a page with no build), which the host confirms with the person where the app's sight is not total. */
export const actsFromFrame = (source: string): boolean => callsAct(scriptsOf(source).join("\n;\n"), "guest", true);
