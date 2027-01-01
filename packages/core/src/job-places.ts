import { jobIsFor, type JobDeclaration } from "./job-shape.js";

/*
 * A PLACE THAT ANSWERS A JOB (Graview HQ feature:f-declared-job-drawn-somewhere).
 *
 * A job (`purpose.jobs`) is the records of one kind a rule holds for. A
 * titled blocks place whose every list is exactly those records — the
 * kind's `all('<kind>')`, narrowed by the job's `where`, sorted or not —
 * is that job given a place of its own. The bar offers the place, not a
 * second entry for the job, and the design check counts the place as the
 * job's rather than as a column of a board drawn again.
 *
 * Read by the words, not by the rule language's parser: the bar asks it on
 * every page, and the parser is fetched only with what evaluates. Two
 * spellings are one when they differ only in spaces outside a quote, the
 * quote marks around a word, parentheses around the whole condition, or a
 * `sort(…)` around the list.
 */

/** What this reads of a lens declaration. */
interface LensLike {
  readonly name?: unknown;
  /** What draws it, where it is one of the app's views (format 2). */
  readonly draws?: unknown;
  readonly title?: unknown;
  readonly hidden?: unknown;
  readonly options?: unknown;
}

/** The source with every space outside a quote dropped, and each quoted word in single quotes. */
function squeezed(source: string): string {
  let out = "";
  for (let at = 0; at < source.length; at += 1) {
    const char = source[at]!;
    if (char === "'" || char === '"') {
      const end = source.indexOf(char, at + 1);
      if (end < 0) return out + source.slice(at);
      const word = source.slice(at + 1, end);
      out += word.includes("'") ? `"${word}"` : `'${word}'`;
      at = end;
    } else if (!/\s/.test(char)) out += char;
  }
  return out;
}

/** Where the parenthesis opening at `open` closes, quotes skipped; -1 when it does not. */
function closing(source: string, open: number): number {
  let depth = 0;
  for (let at = open; at < source.length; at += 1) {
    const char = source[at]!;
    if (char === "'" || char === '"') {
      const end = source.indexOf(char, at + 1);
      if (end < 0) return -1;
      at = end;
    } else if (char === "(") depth += 1;
    else if (char === ")" && --depth === 0) return at;
  }
  return -1;
}

/** The first top-level comma after `from`, quotes and parentheses skipped; -1 when there is none. */
function topComma(source: string, from: number): number {
  for (let at = from; at < source.length; at += 1) {
    const char = source[at]!;
    if (char === "'" || char === '"') at = source.indexOf(char, at + 1);
    else if (char === "(") at = closing(source, at);
    else if (char === ",") return at;
    if (at < 0) return -1;
  }
  return -1;
}

/** Parentheses around the whole of a squeezed source, taken off. */
function bare(source: string): string {
  let out = source;
  while (out.startsWith("(") && closing(out, 0) === out.length - 1) out = out.slice(1, -1);
  return out;
}

/** A squeezed list with a `sort(…)` around it taken off: the records it holds, not their order. */
function unsorted(source: string): string {
  const out = bare(source);
  if (!out.startsWith("sort(") || closing(out, 4) !== out.length - 1) return out;
  const comma = topComma(out, 5);
  return unsorted(comma < 0 ? out.slice(5, -1) : out.slice(5, comma));
}

/** Whether a list, as a blocks place writes it, holds exactly the records a job asks for. */
export function listAnswersJob(list: string, job: Pick<JobDeclaration, "kind" | "where">): boolean {
  const records = unsorted(squeezed(list));
  const all = `all('${job.kind}')`;
  if (job.where === undefined || job.where.trim().length === 0) return records === all;
  if (!records.startsWith(`${all}where`)) return false;
  return bare(records.slice(all.length + "where".length)) === bare(squeezed(job.where));
}

/** Every list block of a place, those inside a group or a `when` among them. */
function listsOf(blocks: readonly unknown[]): string[] {
  return blocks.flatMap((raw): string[] => {
    if (!raw || typeof raw !== "object") return [];
    const block = raw as Record<string, unknown>;
    if (Array.isArray(block["group"])) return listsOf(block["group"]);
    if (Array.isArray(block["show"])) return listsOf(block["show"]);
    return typeof block["list"] === "string" ? [block["list"]] : [];
  });
}

/**
 * THE PLACE THAT ANSWERS A JOB: the first titled blocks view, not kept off
 * the lists, whose every list is the job's records. Undefined when none is.
 */
export function placeAnsweringJob<L extends LensLike>(lenses: readonly L[] | undefined, job: Pick<JobDeclaration, "kind" | "where">): L | undefined {
  return (lenses ?? []).find((lens) => {
    if ((lens.draws ?? lens.name) !== "blocks" || typeof lens.title !== "string" || lens.title.trim().length === 0 || lens.hidden === true) return false;
    const blocks = (lens.options as { blocks?: unknown } | undefined)?.blocks;
    const lists = Array.isArray(blocks) ? listsOf(blocks) : [];
    return lists.length > 0 && lists.every((list) => listAnswersJob(list, job));
  });
}

/** A job the bar offers as a place of its own: its name, its question, its kind. */
export interface OfferedJob {
  readonly name: string;
  readonly ask: string;
  readonly kind: string;
  /** What the bar says of it, where the job says (`JobDeclaration.bar`): a short name, or `false` to stand nowhere on the bar. */
  readonly bar?: string | false;
}

/**
 * THE JOBS A SEAT IS OFFERED AS PLACES: the app's declared jobs this seat's
 * roles hold, read as loosely as a page reads `purpose` (one without a
 * name, a question or a kind is the checker's to refuse), less each one a
 * place already answers that this seat is offered (`offered`, by the
 * place's title; every one where unsaid) — that place is offered instead.
 * Whether the kind is kept from the seat is the caller's to ask, with the
 * store.
 */
export function jobsOffered(
  app: { readonly purpose?: { readonly jobs?: readonly JobDeclaration[] } | undefined; readonly viewItems?: readonly LensLike[] | undefined },
  roles: readonly string[] | undefined,
  offered: (title: string) => boolean = () => true,
): readonly OfferedJob[] {
  const declared = Array.isArray(app.purpose?.jobs) ? app.purpose.jobs : [];
  return declared.flatMap((job): OfferedJob[] => {
    if (typeof job !== "object" || job === null || typeof job.name !== "string" || typeof job.ask !== "string" || typeof job.kind !== "string") return [];
    const answering = placeAnsweringJob(app.viewItems, job);
    if (!jobIsFor(job, roles) || (answering && offered(answering.title as string))) return [];
    const bar = job.bar === false || (typeof job.bar === "string" && job.bar.trim() !== "") ? { bar: job.bar } : {};
    return [{ name: job.name, ask: job.ask, kind: job.kind, ...bar }];
  });
}

/** The address of a job's own page on the routed face. */
export const jobPath = (name: string): string => `/~jobs/${encodeURIComponent(name)}`;
