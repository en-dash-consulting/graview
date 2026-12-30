import { useEffect, useRef, useState } from "react";
import { PANEL_LOOK, useDock } from "./better-panel.js";
import type { PagePart } from "./page-parts.js";
import type { SectionAsk } from "./section-menu.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * BETTER UI AS A PROMPT TO COPY (Graview HQ feature:f-menu-quiet-outline-and-copy-prompt):
 * where the host says `betterUi: "prompt"`, the panel Better UI opens beside
 * the page holds a short prompt for the person's own AI, naming the page and
 * the part they opened it on, a Copy button that says "Copied" in place, a
 * line on where to paste it, and that the inline AI is coming. Nothing here
 * asks a model.
 *
 * The prompt is said only in the names the person sees on the page — the
 * page's title, the part's name — never an id, and never a record's
 * fields. A name is somebody's words, so each is quoted, kept to one line
 * and shortened where it is long, and the whole prompt is shown before it is
 * copied.
 */

/** What the prompt is about: the page's title as it is drawn, the part's name, and what kind of part it is. */
export interface PromptAbout {
  /** The page's title, as the page draws it. */
  readonly page?: string;
  /** The part's name: "Features", "This week", "Feature page". */
  readonly part: string;
  readonly slot: PagePart["slot"] | "section";
  /** What the person typed in the menu before pressing Better UI. */
  readonly words?: string;
}

/** How long a name may be in the prompt before it is shortened. */
export const PROMPT_NAME_MOST = 60;
/** How long the person's own words may be in the prompt. */
const WORDS_MOST = 400;
/** What the prompt asks for where the person typed nothing. */
export const PROMPT_ASKS = "Make it easier to understand, and beautiful.";

/** One line, no quote marks of its own and no control characters. */
const oneLine = (text: string) =>
  text
    // Controls and line breaks are a space; what draws nothing, or turns the words around, is taken out, so what is shown is what is copied.
    .replace(/[\p{Cc}\u2028\u2029]+/gu, " ")
    .replace(/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/gu, "")
    // Quote marks go, but an apostrophe within a word stays: “Nick’s tasks”.
    .replace(/[\p{Pi}\p{Pf}"`„‟«»‹›「」『』＂]/gu, (mark, at: number, all: string) => (mark === "’" && /\p{L}/u.test(all[at - 1] ?? "") && /\p{L}/u.test(all[at + 1] ?? "") ? mark : ""))
    .replace(/\s+/g, " ")
    .trim();

/** A name as the prompt says it: quoted, one line, shortened where it is long. */
export function promptName(name: string): string {
  const said = [...oneLine(name)];
  return `“${said.length > PROMPT_NAME_MOST ? `${said.slice(0, PROMPT_NAME_MOST - 1).join("").trimEnd()}…` : said.join("")}”`;
}

/** The prompt for the person's own AI, in their words. */
export function betterUiPrompt(about: PromptAbout): string {
  const part = oneLine(about.part) ? promptName(about.part) : "";
  const page = about.page && oneLine(about.page) ? promptName(about.page) : undefined;
  const where =
    about.slot === "list"
      ? page
        ? `the ${page} page, in its list${part ? ` of ${part}` : ""}`
        : part
          ? `the list of ${part}`
          : "this list"
      : about.slot === "group"
        ? page
          ? `the ${page} page, in its group ${part}`
          : `the group ${part}`
        : about.slot === "section"
          ? page
            ? `the ${page} page, in its section ${part}`
            : `the section ${part}`
          : about.slot === "record"
            ? `the ${part}`
            : `the ${part} page`;
  const typed = about.words ? [...oneLine(about.words)].slice(0, WORDS_MOST).join("") : "";
  const asks = typed ? (/[.!?]$/.test(typed) ? typed : `${typed}.`) : PROMPT_ASKS;
  return `Improve the UI of ${where}. ${asks.charAt(0).toUpperCase()}${asks.slice(1)}`;
}

/** The title a list's own page draws, read inside that page alone. */
function pageTitle(main: Element | null | undefined): string | undefined {
  const said = main?.querySelector("[data-graview-page-title]")?.textContent?.trim();
  return said || undefined;
}

/** What a Better UI ask is about, read from the page as it stands. */
export function promptAboutOf(ask: SectionAsk): PromptAbout {
  const words = ask.mode === "describe" && ask.words ? { words: ask.words } : {};
  if (ask.part) {
    // A record's page is said by its kind ("Feature page"), never by the record's own title.
    const page = ask.part.slot === "record" || ask.part.slot === "home" || ask.part.slot === "place" ? undefined : pageTitle(ask.part.main);
    // A group is said as its list: its heading may be another record's name or a field's value.
    if (ask.part.slot === "group") return { part: page ?? "", slot: "list", ...(page ? { page } : {}), ...words };
    return { part: ask.part.name, slot: ask.part.slot, ...(page ? { page } : {}), ...words };
  }
  // A section of a view is said on the page it is drawn on by that page's name in the declaration, never a record's title.
  return { part: ask.section.name, slot: "section", ...(ask.page ? { page: ask.page } : {}), ...words };
}

/** Puts text on the clipboard: the browser's own, else the older way through a selection. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused (no permission, not a secure page): the older way below.
  }
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const done = document.execCommand?.("copy") ?? false;
    field.remove();
    return done;
  } catch {
    return false;
  }
}

/** How long the Copy button says "Copied". */
export const COPIED_MS = 2000;

/** Better UI's panel as a prompt to copy: the prompt whole, Copy, where to paste it, and that the inline AI is coming. */
export function BetterPromptPanel({ ask, close }: { readonly ask: SectionAsk; readonly close: () => void }) {
  const panel = useRef<HTMLElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const dock = useDock(panel);
  const [prompt] = useState(() => betterUiPrompt(promptAboutOf(ask)));
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const name = ask.part?.name ?? ask.section!.name;
  const putAway = () => {
    close();
    const back = ask.returnTo?.isConnected ? ask.returnTo : document.querySelector<HTMLElement>("[data-graview-page-title], main h1");
    back?.focus?.({ preventScroll: true });
  };
  const away = useRef(putAway);
  away.current = putAway;
  /* The keyboard on Copy as it opens; Escape puts it away. */
  useEffect(() => {
    copyButton.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || (event.target instanceof Element && event.target.closest('[data-testid="context-menu"], [role="dialog"]'))) return;
      event.preventDefault();
      away.current();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    // "Copied" is said for a moment; that it could not copy stands until the next press.
    if (copied !== "yes") return;
    const timer = setTimeout(() => setCopied("no"), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const look = dock === "sheet" ? PANEL_LOOK.SHEET : dock === "drawer" ? PANEL_LOOK.DRAWER_STYLE : PANEL_LOOK.SIDE;
  return (
    <aside ref={panel} role="complementary" aria-label={`Change how “${name}” looks`} data-testid="better-prompt-panel" data-better-dock={dock} data-graview-popover="" style={look}>
      <header style={PANEL_LOOK.HEAD}>
        <p style={{ margin: 0, fontWeight: 600 }}>Change how “{name}” looks</p>
        <button type="button" data-testid="better-close" aria-label="Close" onClick={putAway} style={PANEL_LOOK.ICON}>
          ×
        </button>
      </header>
      <p data-testid="better-prompt-how" style={PANEL_LOOK.QUIET_LINE}>
        Copy this prompt and paste it into your own AI, such as Claude or ChatGPT, with Graview's connector.
      </p>
      <p data-testid="better-prompt" style={PROMPT}>
        {prompt}
      </p>
      <div style={PANEL_LOOK.ROW}>
        <button
          ref={copyButton}
          type="button"
          data-testid="better-prompt-copy"
          onClick={() =>
            void copyText(prompt).then((done) => {
              // The older way selects a field of its own and takes it away: the keyboard comes back here.
              copyButton.current?.focus({ preventScroll: true });
              setCopied(done ? "yes" : "failed");
            })
          }
          style={PANEL_LOOK.PRIMARY}
        >
          {copied === "yes" ? "Copied" : "Copy"}
        </button>
        <span role="status" aria-live="polite" style={PANEL_LOOK.QUIET_LINE}>
          {copied === "failed" ? "Couldn't copy here: select the prompt and copy it." : copied === "yes" ? "Copied" : ""}
        </span>
      </div>
      <p data-testid="better-prompt-soon" style={PANEL_LOOK.QUIET_LINE}>
        Inline AI is coming soon.
      </p>
    </aside>
  );
}

const PROMPT = { flexShrink: 0, margin: 0, padding: "10px 12px", borderRadius: 10, background: "var(--graview-ground)", border: "1px solid var(--graview-edge)", whiteSpace: "pre-wrap", userSelect: "all", overflowWrap: "anywhere" } as const;
