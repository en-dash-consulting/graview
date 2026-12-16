import { humanizeField, isInlineSvg, type AnyGraphNode, type AnySchema } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { lazyModule, useGraview, useGraviewIfAny, usePlayback } from "@graview/react/provider";
import { hoverChipsOn } from "@graview/tools/frame";
import { Suspense, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { aiChunk } from "./ai-chunks.js";
import type { BarFaces, BarMenu, BarScheme, MenuRow, SchemeChoice } from "./app-bar.js";
import { choiceStyle } from "./choice.js";
import { useMarkup } from "./markup.js";
import { prefetchTimeline } from "./past-bar.js";
import { Seats } from "./seats.js";
import { SIGN_IN_ROW } from "./sign-in-row.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * WHAT THE ONE MENU HOLDS (Graview HQ feature:f-one-menu-top-right), fetched
 * with the bar's panes when it is first reached for. The menu itself — its
 * control, its sections and their heads — is drawn at once (`one-menu.tsx`);
 * each part here fills one section:
 *
 *   search     — the box that hands its words to this app's Find, and the
 *                host's search beyond it;
 *   app        — the scene and the pages, History, the face's own rows
 *                (its conversations, or the host's support), the host's
 *                rows about the app;
 *   app-after  — Display: one row that opens, in place, the scheme, the
 *                reader's own settings the app declares and the hover
 *                chips' switch where the host offers them;
 *   workspace  — the host's rows;
 *   person     — who you are, or the host's way in for a visitor, and the
 *                seats;
 *   global     — the host's rows;
 *   foot       — "Built with Graview", where the host asks for it.
 */

/* The menu's own rules, fetched with its rows. */
const MENU_CSS = `
.graview-app-menu-group{display:grid;margin:0;padding:0;list-style:none}
.graview-one-menu-search{display:grid;gap:2px;padding:0 4px}
.graview-one-menu-search input{box-sizing:border-box;width:100%;height:32px;margin:0;padding:0 10px;border:1px solid var(--graview-edge);border-radius:8px;background:var(--graview-ground);color:var(--graview-ink);font:inherit;font-size:.875rem}
.graview-one-menu-person{display:grid;gap:3px;margin:0 8px 4px}
.graview-one-menu-settings{display:grid;gap:10px;margin:4px 8px 6px 32px}
.graview-one-menu-settings[hidden]{display:none}
.graview-one-menu-display[aria-expanded=true] .graview-one-menu-chevron{transform:rotate(90deg)}
.graview-one-menu-chevron{margin-left:auto;transition:transform .12s}
@media (prefers-reduced-motion:reduce){.graview-one-menu-chevron{transition:none}}
:root[data-motion=reduce] .graview-one-menu-chevron{transition:none}`;

const SCHEME_WORDS: Record<SchemeChoice, string> = { system: "System", light: "Light", dark: "Dark" };

/* The reader's switch for hover chips, fetched with them, only where the host offers them: a page whose host did not ask carries neither. */
const ChipsSwitch = /* @__PURE__ */ lazyModule(retryingImport(aiChunk("hoverChips"))).part(
  (module, props: { readonly legend: CSSProperties; readonly style: CSSProperties; readonly choice: (chosen: boolean) => CSSProperties }) => <module.HoverChipsSwitch {...props} />,
  { quiet: true },
);

export interface MenuPartProps {
  readonly which: "search" | "app" | "app-after" | "workspace" | "person" | "global" | "foot";
  readonly appName: string;
  readonly menu?: BarMenu | undefined;
  readonly faces?: BarFaces | undefined;
  readonly scheme?: BarScheme | undefined;
  readonly history: boolean;
  readonly appRows: readonly MenuRow[];
  /** Hands what is typed to this app's Find on the bar; none where the bar has no Find. */
  readonly findWith?: ((words: string) => void) | undefined;
  readonly me: AnyGraphNode | undefined;
  readonly who: string;
  readonly profileHref?: ((userId: string) => string) | undefined;
  readonly close: () => void;
}

export function MenuPart(props: MenuPartProps) {
  const { which } = props;
  return (
    <>
      <style>{MENU_CSS}</style>
      {which === "search" ? (
        <SearchPart {...props} />
      ) : which === "app" ? (
        <AppPart {...props} />
      ) : which === "app-after" ? (
        <Display scheme={props.scheme} />
      ) : which === "person" ? (
        <Person {...props} />
      ) : which === "foot" ? (
        <Signature />
      ) : (
        <Rows rows={props.menu?.[which]?.rows ?? []} close={props.close} testId={`app-menu-rows-${which}`} />
      )}
    </>
  );
}

/**
 * SEARCH, FIRST (Graview HQ feature:f-one-menu-top-right): a box whose first
 * keystroke closes the menu and goes on in this app's Find on the bar, the
 * words and the keyboard with it — one search, its answers Find's — and,
 * where the host reaches further, its search, handed the words typed (the
 * box then keeps them until Enter takes them to Find, or the host's row
 * is pressed).
 */
function SearchPart({ appName, menu, findWith, close }: MenuPartProps) {
  const [words, setWords] = useState("");
  const beyond = menu?.search;
  return (
    <div className="graview-one-menu-search">
      {findWith ? (
        <input
          type="search"
          data-testid="app-menu-search-box"
          aria-label={`Search ${appName}`}
          placeholder={`Search ${appName}…`}
          autoComplete="off"
          value={words}
          onChange={(event) => {
            const typed = event.currentTarget.value;
            if (!beyond) {
              close();
              findWith(typed);
              return;
            }
            setWords(typed);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            close();
            findWith(words);
          }}
        />
      ) : null}
      {beyond ? (
        <button
          type="button"
          className="graview-bar-item"
          data-testid="app-menu-search-beyond"
          onClick={() => {
            close();
            beyond.onSearch(words);
          }}
        >
          <span className="graview-bar-mark">
            <FindMark />
          </span>
          <span>{words ? `${beyond.label}: “${words}”` : beyond.label}</span>
        </button>
      ) : null}
    </div>
  );
}

/** This app's own rows: the scene and the pages, History, the face's rows, the host's rows. */
function AppPart({ faces, history, appRows, menu, close }: MenuPartProps) {
  const rows = [...appRows, ...(menu?.app?.rows ?? [])];
  return (
    <>
      {faces ? (
        <div role="group" aria-label={`${faces.scene.label} or ${faces.pages.label}`} data-testid="app-faces" className="graview-app-menu-group">
          {(["scene", "pages"] as const).map((which) => {
            const one = faces[which];
            return (
              <button
                key={which}
                type="button"
                className="graview-bar-item"
                data-testid={`app-face-${which}`}
                aria-pressed={one.current}
                {...(one.reach && !one.current ? { onPointerEnter: one.reach, onPointerDown: one.reach, onFocus: one.reach } : {})}
                onClick={() => {
                  close();
                  if (!one.current) one.go();
                }}
              >
                <span className="graview-bar-mark">{which === "scene" ? <SceneMark /> : <PagesMark />}</span>
                <span style={{ flex: "1 1 auto" }}>{one.label}</span>
                {one.current ? (
                  <span className="graview-bar-mark" aria-hidden="true">
                    <Check />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
      {history ? <HistoryRow close={close} /> : null}
      <Rows rows={rows} close={close} testId="app-menu-rows" />
    </>
  );
}

/**
 * HISTORY, WHERE PEOPLE LOOK FOR IT (Roadmap f-host-opens-history): one
 * plain row of This app, wherever the face keeps a playback, opens the
 * timeline at now — its ticks, its player, "Restore to here" — and the
 * keyboard goes on to its scrubber as it is drawn.
 */
function HistoryRow({ close }: { readonly close: () => void }) {
  const playback = usePlayback();
  if (!playback) return null;
  return (
    <button
      type="button"
      className="graview-bar-item"
      data-testid="app-menu-history"
      onPointerEnter={prefetchTimeline}
      onFocus={prefetchTimeline}
      onClick={() => {
        close();
        playback.show(playback.live.log.length, { focus: true });
      }}
    >
      <span className="graview-bar-mark">
        <HistoryMark />
      </span>
      <span>History</span>
    </button>
  );
}

/** A section's rows: each a link where it has an address, else a press; its mark beside its words where it gives one. Nothing where there are none. */
function Rows({ rows, close, testId }: { readonly rows: readonly MenuRow[]; readonly close: () => void; readonly testId: string }) {
  if (rows.length === 0) return null;
  return (
    <ul data-testid={testId} className="graview-app-menu-group">
      {rows.map((row) => (
        <li key={row.label}>
          <Row row={row} close={close} />
        </li>
      ))}
    </ul>
  );
}

function Row({ row, close }: { readonly row: MenuRow; readonly close: () => void }) {
  const Entry = (row.href !== undefined ? "a" : "button") as "a";
  return (
    <Entry
      className="graview-bar-item"
      data-testid="app-menu-row"
      {...(row.href !== undefined ? { href: row.href, ...(row.target ? { target: row.target, rel: "noopener" } : {}) } : { type: "button" as const })}
      onClick={() => {
        close();
        row.onSelect?.();
      }}
    >
      <span className="graview-bar-mark">{row.icon ? <RowMark icon={row.icon} /> : null}</span>
      <span>{row.label}</span>
    </Entry>
  );
}

function RowMark({ icon }: { readonly icon: string }) {
  const markup = useMarkup(isInlineSvg(icon) ? icon : undefined);
  return markup ? <span className="graview-bar-host-mark" aria-hidden="true" dangerouslySetInnerHTML={markup} /> : <span className="graview-bar-host-mark" aria-hidden="true">{icon}</span>;
}

/**
 * WHO YOU ARE (FR-131, Graview HQ f-profile-pane-says-signed-out): the
 * seat's own name and roles, the way to your own record, how the others
 * here see you — or, for a visitor the host offers a way in, that they are
 * not signed in and the way in — and the seats, where there is a choice.
 */
function Person({ me, who, profileHref, close }: MenuPartProps) {
  const { principal, seats, sharing, signIn } = useGraview<AnySchema>();
  const roles = principal.roles ?? [];
  return (
    <>
      {signIn ? (
        <div className="graview-one-menu-person">
          <strong data-testid="profile-signed-out" style={{ fontSize: "0.9375rem", fontWeight: 550 }}>
            Not signed in
          </strong>
          <button
            type="button"
            data-testid="profile-sign-in"
            onClick={() => {
              close();
              signIn.run();
            }}
            style={SIGN_IN_ROW}
          >
            {signIn.label}
          </button>
          {sharing ? (
            <span data-testid="profile-seen-as" style={{ fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>
              {/* Never the seat's id ("anonymous") or "A visitor" said as a name. */}
              Others here see you as a visitor
            </span>
          ) : null}
        </div>
      ) : (
        <div className="graview-one-menu-person" data-testid="profile-who">
          <span className="graview-one-menu-head" style={{ margin: 0, minHeight: 0 }}>
            Signed in as
          </span>
          <strong style={{ fontSize: "0.9375rem", fontWeight: 550 }}>{who}</strong>
          <span style={{ fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>
            {/* An app with no policy has no roles to name: "no roles" would read as a deprivation, not as no permission system. */}
            {roles.length > 0 ? roles.map((role) => humanizeField(role)).join(", ") : me === undefined ? "This app has no sign-in; everything here is yours." : "No role in particular"}
          </span>
          {me !== undefined && profileHref !== undefined ? (
            <a href={profileHref(me.id)} data-testid="profile-record" style={{ display: "inline-flex", alignItems: "center", minHeight: 24, justifySelf: "start", fontSize: "0.875rem", color: "var(--graview-accent)" }}>
              Your record ↗
            </a>
          ) : null}
          {sharing ? (
            /* How the others here see you — the name on the figure that stands where you are. */
            <span data-testid="profile-seen-as" style={{ fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>
              Seen by others as {sharing.name}
            </span>
          ) : null}
        </div>
      )}
      {seats.length > 1 ? (
        <div className="graview-one-menu-person" style={{ gap: 6 }}>
          <span className="graview-one-menu-head" style={{ margin: 0 }}>
            Sit as somebody else
          </span>
          <Seats<AnySchema> />
        </div>
      ) : null}
    </>
  );
}

/**
 * DISPLAY, ONE ROW THAT OPENS IN PLACE (Graview HQ feature:f-one-menu-top-right):
 * the scheme, the reader's own settings the app declares — text size and
 * motion, say — and the hover chips' switch where the host offers them,
 * behind one row, so the menu reads at a glance. Enter opens it where it
 * stands and Tab goes on into it; Escape inside it folds it and the
 * keyboard goes back to the row, the menu still open. What it holds is
 * drawn hidden while it is folded, so nothing is fetched again on opening.
 */
function Display({ scheme }: { readonly scheme: BarScheme | undefined }) {
  const graview = useGraviewIfAny();
  const settings = graview?.settings ?? [];
  const chips = graview ? hoverChipsOn(graview.ai) : false;
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const id = `graview-one-menu-display-${useId().replace(/:/g, "")}`;
  if (!scheme && settings.length === 0 && !chips) return null;
  const offers = scheme?.offers ?? (["system", "light", "dark"] as const);
  const back = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !open) return;
    // Back to the row, the menu still open: the menu's own Escape is not reached.
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    row.current?.focus({ preventScroll: true });
  };
  return (
    <div onKeyDown={back} data-testid="app-menu-display-group">
      <button ref={row} type="button" className="graview-bar-item graview-one-menu-display" data-testid="app-menu-display" aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)}>
        <span className="graview-bar-mark">
          <DisplayMark />
        </span>
        <span>Display</span>
        <span className="graview-bar-mark graview-one-menu-chevron" aria-hidden="true">
          <Chevron />
        </span>
      </button>
      <div id={id} role="group" aria-label="Display" className="graview-one-menu-settings" data-testid="app-menu-display-pane" hidden={!open}>
        {scheme ? (
          <fieldset data-testid="app-menu-scheme" style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 5 }}>
            <legend className="graview-one-menu-head" style={{ margin: 0, padding: 0 }}>
              Appearance
            </legend>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {offers.map((value) => (
                <button key={value} type="button" data-testid={`app-menu-scheme-${value}`} aria-pressed={scheme.value === value} onClick={() => scheme.onChoose(value)} style={choiceStyle(scheme.value === value)}>
                  {SCHEME_WORDS[value]}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        {graview ? <Settings /> : null}
      </div>
    </div>
  );
}

/** The reader's own settings the app declares, and the hover chips' switch where the host offers them. */
function Settings() {
  const { settings, settingValues, chooseSetting, ai } = useGraview<AnySchema>();
  const chips = hoverChipsOn(ai);
  return (
    <>
      {settings.map((setting) => (
        <fieldset key={setting.name} data-testid={`setting-${setting.name}`} style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 5 }}>
          <legend className="graview-one-menu-head" style={{ margin: 0, padding: 0 }}>
            {setting.title}
          </legend>
          {setting.description ? <span style={{ fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>{setting.description}</span> : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {setting.options.map((option) => {
              const chosen = (settingValues[setting.name] ?? setting.initial) === option.value;
              return (
                <button key={option.value} type="button" aria-pressed={chosen} data-testid={`setting-${setting.name}-${option.value}`} onClick={() => chooseSetting(setting.name, option.value)} style={choiceStyle(chosen)}>
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {chips ? (
        <Suspense fallback={null}>
          <ChipsSwitch legend={eyebrow} style={{}} choice={choiceStyle} />
        </Suspense>
      ) : null}
    </>
  );
}

/**
 * A GRAVIEW SIGNATURE, WHEN THE HOST ASKS FOR ONE: last, small and in the
 * faint ink, because the app leads with its own name and mark. The link is
 * named "Graview" — the mark beside the word is decorative — and goes to
 * graview.dev.
 */
function Signature() {
  return (
    <p data-testid="graview-signature" style={{ margin: "4px 8px", paddingTop: 8, borderTop: "1px solid var(--graview-edge)", display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", fontWeight: 400, letterSpacing: "normal", textTransform: "none", color: "var(--graview-ink-faint)" }}>
      Built with
      <a href="https://graview.dev" target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 4, minHeight: 24, color: "var(--graview-ink-muted)", fontWeight: 600, textDecoration: "none" }}>
        <span data-testid="graview-mark" style={{ display: "inline-flex", lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: MICRO_MARK }} />
        Graview
      </a>
    </p>
  );
}

/*
 * The kit's micro cut at 14 px, decorative beside the word — exactly what
 * `graviewSymbol({ size: 14 })` draws (a test holds them equal). Written
 * out rather than imported: the symbol's outlines sit beside the identity
 * a page loads up front.
 */
const MICRO_MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="14" height="14" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M13 11 L3 8 L14 3 H29 L21 9"/><path d="M10 18 L3 23 L16.5 28 L29 21 L22 19"/><path d="M16.5 18.5 V23.5" stroke-linecap="round"/></g><circle cx="16.5" cy="13.5" r="2" fill="var(--graview-mark-point, currentColor)"/></svg>';

const eyebrow: CSSProperties = {
  fontSize: "0.6875rem",
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "var(--graview-ink-muted)",
};

function Mark({ children }: { readonly children: ReactNode }) {
  return (
    <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true" focusable="false" style={{ flex: "0 0 auto" }}>
      {children}
    </svg>
  );
}

/** The scene's mark: a plot of the city, seen from above at an angle. */
function SceneMark() {
  return (
    <Mark>
      <path d="M7 1.5 L12.5 4.5 L7 7.5 L1.5 4.5 Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M1.5 7.5 L7 10.5 L12.5 7.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
    </Mark>
  );
}

/** History's mark: a clock with its hand turned back. */
function HistoryMark() {
  return (
    <Mark>
      <path d="M2.25 7 a4.75 4.75 0 1 0 1.4-3.35" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M1.75 2.25 V4.75 H4.25" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 4.25 V7 L8.75 8" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </Mark>
  );
}

/** The pages' mark: a page of lines. */
function PagesMark() {
  return (
    <Mark>
      <rect x="2.25" y="1.75" width="9.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M4.5 5 H9.5 M4.5 7.25 H9.5 M4.5 9.5 H7.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </Mark>
  );
}

/** A magnifier: the host's search beyond this app. */
function FindMark() {
  return (
    <Mark>
      <circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M9 9 L12.5 12.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </Mark>
  );
}

/** Display's mark: a screen on its stand. */
function DisplayMark() {
  return (
    <Mark>
      <rect x="1.75" y="2.25" width="10.5" height="7.5" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5 12.25 H9 M7 9.75 V12.25" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </Mark>
  );
}

/** A disclosure's chevron, pointing at what it opens. */
function Chevron() {
  return (
    <Mark>
      <path d="M5.25 3.5 L8.75 7 L5.25 10.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </Mark>
  );
}

function Check() {
  return (
    <Mark>
      <path d="M3 7.25 L5.75 10 L11 4.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </Mark>
  );
}
