import { error, warning, type Finding } from "./findings.js";
import type { GraviewDocument } from "./schema.js";

/*
 * THE SHAPE OF AN APP'S VIEWS IN FORMAT 2, AND THE FORMAT-1 SHAPES IT
 * REFUSES. A format-1 document never meets these: `upgradeDocument` moves
 * its lists and titled lenses before it is read. A document that says it is
 * format 2 and still says them is refused, each at its path, with where the
 * thing goes now: a hand or a builder that writes the old shape is told so,
 * rather than the view quietly missing.
 */

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const words = (value: unknown, most: number): boolean => typeof value === "string" && value.trim().length > 0 && value.length <= most;
const KNOWN = new Set(["id", "title", "of", "draws", "options", "bindings", "arrangedBy", "hidden", "export", "create", "roles", "opens", "aliases", "provenBy", "binds", "requiredRoles"]);
/** What a lens declared in format 1 carried that a view now carries. */
const LENS_KEPT = new Set(["name", "requiredRoles", "options", "provenBy", "binds", "arrangedBy", "bindings"]);

export function viewItemShapeFindings(document: GraviewDocument): Finding[] {
  const findings: Finding[] = [];
  const raw = document as unknown as Record<string, unknown>;
  const pages = isObject(raw["pages"]) ? raw["pages"] : {};
  if (pages["lists"] !== undefined) {
    findings.push(error("pages-lists-moved", "pages.lists", "a kind's list is one of the app's views in format 2, not a key of pages", 'say it in views.items: {"id": "<its address word>", "of": "<kind>", "draws": "list", "options": {"filters": […], "sort": …, "group": …}}'));
  }
  for (const key of ["scene", "pages"]) {
    if (pages[key] !== undefined) findings.push(error("pages-switch-gone", `pages.${key}`, `pages.${key} named the scene-and-pages switch, which format 2 does not have`, `take pages.${key} away`));
  }
  const lenses = Array.isArray(raw["lenses"]) ? raw["lenses"] : [];
  lenses.forEach((lens, index) => {
    if (!isObject(lens)) return;
    const stray = Object.keys(lens).filter((key) => !LENS_KEPT.has(key));
    if (stray.length === 0) return;
    findings.push(
      lens["title"] !== undefined
        ? error("lens-is-a-view", `lenses.${index}.title`, `a lens with a title is one of the app's views in format 2`, `say it in views.items: {"id": "<an address word>", "title": ${JSON.stringify(lens["title"])}, "draws": ${JSON.stringify(lens["name"] ?? "<a lens>")}, …}; a lens left in lenses is bindings the checker holds, with no place`)
        : warning("lens-key-unread", `lenses.${index}`, `${stray.map((key) => `"${key}"`).join(", ")} ${stray.length === 1 ? "is" : "are"} not read on a lens with no place, so ${stray.length === 1 ? "it does" : "they do"} nothing`, "a place's hidden, export, create, roles and the kind it stands on are a view's: say it in views.items, or take them away"),
    );
  });
  // `views.items` is the app's views, so a kind may not be called "items": its views by kind would be where the list is.
  if (isObject(raw["kinds"]) && Object.hasOwn(raw["kinds"], "items")) {
    findings.push(error("kind-name-reserved", "kinds.items", 'a kind may not be called "items" in format 2: views.items is the app\'s list of views, where its cards, rows and pages would be said', 'rename the kind, "item" or "entry"'));
  }
  const views = isObject(raw["views"]) ? raw["views"] : {};
  const items = views["items"];
  if (items === undefined || isObject(items)) return findings;
  if (!Array.isArray(items)) {
    findings.push(error("view-shape", "views.items", "views.items is the app's views, a list", 'write [{"id": "…", "title": "…", "of": "<kind>", "draws": "list"}, …]'));
    return findings;
  }
  if (items.length > 80) findings.push(error("view-size", "views.items", `an app has at most 80 views, and this one says ${items.length}`, "keep the views a person comes for"));
  items.forEach((item, index) => {
    const at = `views.items.${index}`;
    if (!isObject(item)) {
      findings.push(error("view-shape", at, "a view is an object", '{"id": "the-week", "title": "The week", "of": "task", "draws": "calendar"}'));
      return;
    }
    if (!words(item["id"], 80)) findings.push(error("view-shape", `${at}.id`, "a view says its id, the address word it is reached by", 'like "the-week"'));
    if (!words(item["draws"], 80)) findings.push(error("view-shape", `${at}.draws`, "a view says what draws it", 'say "list", a lens the framework ships, or "view:<a host\'s view>"'));
    if (item["title"] !== undefined && !words(item["title"], 80)) findings.push(error("view-shape", `${at}.title`, "a view's title is words, at most 80 characters"));
    const of = item["of"];
    if (of !== undefined && !words(of, 80) && !(Array.isArray(of) && of.length > 0 && of.every((one) => words(one, 80)))) findings.push(error("view-shape", `${at}.of`, "a view stands on a kind, or a list of kinds"));
    for (const key of ["options", "bindings"]) if (item[key] !== undefined && !isObject(item[key])) findings.push(error("view-shape", `${at}.${key}`, `a view's ${key} are an object`));
    // A picture's order (`grid-sort.ts`): a field, or { by, direction }, as a format-1 lens's was typed.
    if (isObject(item["options"]) && item["draws"] !== "list") {
      for (const key of ["sort", "columnSort"]) {
        const order = item["options"][key];
        const holds = order === undefined || words(order, 120) || (isObject(order) && words(order["by"], 120) && (order["direction"] === undefined || order["direction"] === "asc" || order["direction"] === "desc") && Object.keys(order).every((one) => one === "by" || one === "direction"));
        if (!holds) findings.push(error("shape", `${at}.options.${key}`, `a ${key === "sort" ? "picture's order" : "picture's column order"} is a field, or { "by": <a field>, "direction": "asc" or "desc" }`));
      }
    }
    if (item["create"] !== undefined && typeof item["create"] !== "boolean") findings.push(error("view-shape", `${at}.create`, "create is true or false"));
    for (const key of ["roles", "aliases"]) {
      const list = item[key];
      if (list !== undefined && !(Array.isArray(list) && list.length <= 40 && list.every((one) => words(one, 80)))) findings.push(error("view-shape", `${at}.${key}`, `a view's ${key} are a list of words`));
    }
    if (item["opens"] !== undefined && !words(item["opens"], 80)) findings.push(error("view-shape", `${at}.opens`, "a list opens as a view, by its id"));
    const stray = Object.keys(item).filter((key) => !KNOWN.has(key));
    if (stray.length > 0) {
      const lensWords = stray.filter((key) => key === "name" || key === "on");
      findings.push(
        lensWords.length > 0
          ? error("unknown-key", `${at}.${lensWords[0]}`, `"${lensWords[0]}" is a format-1 lens's word`, lensWords[0] === "name" ? 'a view says what draws it as "draws"' : 'a view says the kind it stands on as "of"')
          : warning("view-key-unread", `${at}.${stray[0]}`, `${stray.map((key) => `"${key}"`).join(", ")} ${stray.length === 1 ? "is" : "are"} not part of a view, so nothing reads ${stray.length === 1 ? "it" : "them"}`, `a view says ${[...KNOWN].join(", ")}`),
      );
    }
  });
  return findings;
}
