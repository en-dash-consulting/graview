import type { DescribedProblem } from "@graview/core/describe";
import { TreeElement, TreeText, type TreeNode } from "./tree.js";

/*
 * A COUNT OF A KIND'S RECORDS THAT LEADS NOWHERE (Graview HQ
 * feature:f-summary-figure-links-its-records).
 *
 * A view that draws "15 slides" has told a person there are fifteen of
 * something and given them no way to see them. The check says so, and how
 * to fix it: make the figure a link to the kind's list.
 *
 * Quiet rather than noisy, so it is said only where it is sure: a number
 * drawn right before a kind's plural ("15 slides", "1,204 work items"),
 * where that number is exactly how many records of the kind the seat sees,
 * and two or more of them — "1 slide" and "0 slides" match by chance too
 * often to be worth a sentence. A figure is no problem when it is a link,
 * a press or a control the view hears a click on, sits inside one, or holds
 * one; once one figure of a kind leads somewhere, a second copy of it is
 * not said; and each kind is said once. A view of one record is not judged
 * by it (the caller's to leave out): its "4 ingredients" counts that
 * record's own, which the whole list is not.
 */

/** A kind's list, with how many of its records the seat sees. */
export interface CountedKind {
  readonly kind: string;
  /** Its plural, as the app says it in a sentence ("slides", "work items"). */
  readonly plural: string;
  /** Its list's slug: what `data-place` names it by. */
  readonly slug: string;
  readonly count: number;
}

export interface CountsOptions {
  /** The elements the view hears a click on (`graview.on("click", …)`): each leads where the view's code sends it. */
  readonly clicked?: ReadonlySet<TreeElement>;
}

/** What makes an element lead somewhere: a link the host follows, a press, a field, or a control the view drew itself. */
const LEADS = ["data-record", "data-place", "data-file", "data-act", "data-graview-link", "data-graview-press", "href", "tabindex", "aria-pressed", "aria-expanded"];
const LEADING_ELEMENTS = new Set(["a", "button", "select", "input", "textarea", "summary", "label"]);
const LEADING_ROLES = new Set(["button", "link", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "checkbox", "switch", "radio", "treeitem"]);
/** What flows inside a line of text: anything else stands apart from its neighbors, as a page lays it out. */
const INLINE = new Set(["a", "abbr", "b", "bdi", "bdo", "cite", "code", "data", "del", "dfn", "em", "i", "ins", "kbd", "q", "s", "samp", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr", "label"]);
const SKIPPED = new Set(["style", "template", "datalist", "option", "script"]);
const ACROSS_CELLS = new Set(["tr", "thead", "tbody", "tfoot", "table", "dl"]);
/** Below two, a number before a plural is too often there by chance. */
const FEWEST = 2;

const isElement = (node: TreeNode): node is TreeElement => node instanceof TreeElement;
const hidden = (element: TreeElement) => element.hasAttribute("hidden") || element.getAttribute("aria-hidden") === "true";
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A number, then the plural, as words of their own: "15 slides", "1,204 Work items"; never "1.5 slides" or "v15 slides". */
const figureOf = (plural: string) => new RegExp(`(?<![\\p{L}\\p{N}_.,])(\\d{1,3}(?:,\\d{3})+|\\d+)\\s+${plural.trim().split(/\s+/).map(escaped).join("\\s+")}(?![\\p{L}\\p{N}_-])`, "giu");

/** The figures that count a kind's records and lead nowhere, each kind once, said as a problem with its fix. */
export function countsLeadingNowhere(root: TreeElement, kinds: readonly CountedKind[], view: string, options: CountsOptions = {}): DescribedProblem[] {
  const candidates = kinds.filter((one) => one.count >= FEWEST && one.plural.trim().length > 0);
  if (candidates.length === 0) return [];
  const leads = (element: TreeElement) =>
    LEADING_ELEMENTS.has(element.localName) || LEADING_ROLES.has(element.getAttribute("role")?.trim().toLowerCase() ?? "") || LEADS.some((name) => element.hasAttribute(name)) || options.clicked?.has(element) === true;
  /* Each element's text, read once, bottom up: a hidden part and a stylesheet say nothing, and blocks stand apart from each other. */
  const texts = new Map<TreeElement, string>();
  const textOf = (node: TreeNode): string => {
    if (node instanceof TreeText) return node.data;
    if (!isElement(node)) return "";
    const inner = hidden(node) || SKIPPED.has(node.localName) ? "" : node.localName === "br" ? " " : node.localName === "img" ? (node.getAttribute("alt") ?? "") : node.childNodes.map(textOf).join("");
    const text = inner && !INLINE.has(node.localName) ? ` ${inner} ` : inner;
    texts.set(node, text);
    return text;
  };
  textOf(root);
  /* Only the kinds whose count the drawing says somewhere are looked for below. */
  const holds = (element: TreeElement, one: { readonly count: number; readonly figure: RegExp }): string | undefined => {
    for (const match of (texts.get(element) ?? "").matchAll(one.figure)) {
      if (Number(match[1]!.replace(/,/g, "")) === one.count) return match[0];
    }
    return undefined;
  };
  const counted = candidates.map((one) => ({ ...one, figure: figureOf(one.plural) })).filter((one) => holds(root, one) !== undefined);
  if (counted.length === 0) return [];
  const leadsWithin = (element: TreeElement): boolean => element.childNodes.some((child) => isElement(child) && (leads(child) || leadsWithin(child)));
  /* Each kind's figures: the first one drawn, and whether any of them leads somewhere. */
  const figures = new Map<string, { readonly shown: string; leads: boolean }>();
  const walk = (element: TreeElement, inLink: boolean, looking: readonly (typeof counted)[number][]): void => {
    const here = looking.filter((one) => holds(element, one) !== undefined);
    if (here.length === 0) return;
    const linked = inLink || leads(element);
    for (const one of here) {
      if (element.childNodes.some((child) => isElement(child) && holds(child, one) !== undefined)) continue;
      /* A number in one cell and a word in the next are two columns, not a figure. */
      if (ACROSS_CELLS.has(element.localName)) continue;
      const leadsHere = linked || leadsWithin(element);
      const seen = figures.get(one.kind);
      if (seen) seen.leads ||= leadsHere;
      else figures.set(one.kind, { shown: holds(element, one)!.trim().replace(/\s+/g, " "), leads: leadsHere });
    }
    for (const child of element.childNodes) if (isElement(child)) walk(child, linked, here);
  };
  walk(root, false, counted);
  return counted.flatMap((one): DescribedProblem[] => {
    const figure = figures.get(one.kind);
    if (!figure || figure.leads) return [];
    return [
      {
        at: `figure ${JSON.stringify(figure.shown)}`,
        key: `count-leads-nowhere:${view}:${one.kind}`,
        says: `It draws ${JSON.stringify(figure.shown)}, the count of the ${one.plural} this seat sees, and it leads nowhere: a person told how many cannot open them. Make the figure a link to their list: <a data-place="${one.slug}">${figure.shown}</a>.`,
      },
    ];
  });
}
