/**
 * WHAT ONLY A PAGE WITH A MODEL FETCHES, LENT BY WHAT DRAWS ONE (Graview HQ
 * feature:f-embed-smaller-offline-entry).
 *
 * Each AI part is a door already: the quick ask's card and plan, the inline
 * AI's menu, a panel the AI drew, "Make this better", the AI's part of
 * several records' bar, the hover chips, and the keeper that writes what
 * was said to the AI into the graph — fetched when first drawn, and drawn
 * only where the host gave a model. But a door's `import()` is still a
 * module a bundler must place, and a page built as one file, without
 * splitting, carried every one of them: a host that hands no model paid
 * for the whole AI anyway.
 *
 * So the doors ask here for what is behind them, and what draws an AI —
 * the Shell, `PagesApp`, the embed's `mount` — lends it
 * (`lendAiChunks(EVERY_AI_CHUNK)`). An entry that never offers one
 * (`@graview/embed/offline`) lends nothing, and no bundler finds the AI's
 * modules from it.
 *
 * ASKED BEFORE THE LENDING, A CHUNK WAITS FOR IT. A door may be prepared
 * before what draws it has lent, and a refusal then left its part unfetched
 * for good (the inline-ai harness pressed More… in the todo app's menu and
 * the AI's section never arrived to take the keyboard). So a door asking early is
 * answered once something lends, within `LENDING_WAITS`; past that it is
 * refused as a chunk that did not arrive, so a place a door is on still
 * says it has drawn (`data-graview-drawn`) on a page that never lends.
 */

/** The modules behind the AI's doors, each fetched by its door when first drawn. */
export interface AiChunks {
  /** The quick ask's card (`quick-ask-door.tsx`). */
  readonly quickAsk: () => Promise<typeof import("./quick-ask.js")>;
  /** The quick ask's plan, fetched with the card (`quick-ask-door.tsx`). */
  readonly quickAskPlan: () => Promise<typeof import("./quick-ask-plan.js")>;
  /** The inline AI's part of the menu (`inline-ai-door.tsx`, Activity's rows). */
  readonly inlineAiMenu: () => Promise<typeof import("./inline-ai-menu.js")>;
  /** A panel the AI drew (`draft-door.tsx`). */
  readonly draftFrame: () => Promise<typeof import("./draft-frame.js")>;
  /** "Make this better" on a section or a page (`section-door.tsx`). */
  readonly sectionMenu: () => Promise<typeof import("./section-menu.js")>;
  /** The AI's part of several records' bar (`several-bar.tsx`). */
  readonly severalAi: () => Promise<typeof import("./several-ai.js")>;
  /** The hover chips and their switch (`inspector-door.tsx`, `bar-panes.tsx`). */
  readonly hoverChips: () => Promise<typeof import("./hover-chips.js")>;
  /** What keeps what is said to the AI in the graph (`ai-keeping.ts`). */
  readonly aiKeeper: () => Promise<typeof import("./ai-keeper.js")>;
}

let lent: AiChunks | undefined;
/* The doors that asked before anything was lent, answered by the lending. */
const waiting = new Set<() => void>();
/** How long a door that asked before anything was lent waits for the lending, in milliseconds. */
export const LENDING_WAITS = 5000;

/** Lend the AI's chunks to every door on the page. Lending again replaces them. */
export function lendAiChunks(chunks: AiChunks): void {
  lent = chunks;
  for (const answer of [...waiting]) answer();
  waiting.clear();
}

/** Whether anything on the page lent the AI's chunks. */
export function aiChunksLent(): boolean {
  return lent !== undefined;
}

/** The loader a door fetches its chunk with: the lent one, or, asked before anything lent, the one lent next. */
export function aiChunk<K extends keyof AiChunks>(name: K): AiChunks[K] {
  return (() => (lent ? lent[name]() : lentWithin(name))) as AiChunks[K];
}

/** A chunk asked for before anything was lent: fetched once something lends, refused if nothing does within `LENDING_WAITS`. */
function lentWithin(name: keyof AiChunks): Promise<unknown> {
  return new Promise<void>((answer, refuse) => {
    const lending = () => (clearTimeout(late), answer());
    const late = setTimeout(() => {
      waiting.delete(lending);
      refuse(new Error(`The AI's ${name} was not lent on this page: what draws a model lends it (lendAiChunks).`));
    }, LENDING_WAITS);
    waiting.add(lending);
  }).then(() => (lent![name] as () => Promise<unknown>)());
}
