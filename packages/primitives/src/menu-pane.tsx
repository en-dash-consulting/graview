import {
  humanizeField,
  type AnySchema,
} from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import {
  lazyModule,
  useGraview,
  useGraviewIfAny,
  usePlayback,
  usePopover,
} from "@graview/react/provider";
import { hoverChipsOn } from "@graview/tools/frame";
import {
  Suspense,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { aiChunk } from "./ai-chunks.js";
import type {
  BarFaces,
  BarScheme,
  BarShare,
  BarShareLink,
  BarMenuItem,
  SchemeChoice,
} from "./app-bar.js";
import { choiceStyle } from "./choice.js";
import {
  BannerPart,
  CardPart,
  HostButtons,
  HostPart,
  Items,
  MENU_ITEMS_CSS,
  NotificationsItem,
  SearchBox,
  SearchItems,
  type MenuPartProps,
} from "./menu-items.js";
import { ActivityFlyout, askForActivity } from "./activity-flyout.js";
import { useFromTheMark, useMenuOpener } from "./menu-opener.js";
import { prefetchTimeline } from "./past-bar.js";
import { Seats } from "./seats.js";
import { SIGN_IN_ROW } from "./sign-in-row.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * WHAT THE ONE MENU HOLDS (Graview HQ feature:f-one-menu-as-drawn), fetched
 * with the bar's panes when it is first reached for. The card itself — its
 * control, its parts and their heads, the avatar — is drawn at once
 * (`one-menu.tsx`); each part here fills one place in it, every item a short
 * label in its part's grid:
 *
 *   search     — a box at the card's top, where the host asks for one
 *                (`search.at: "first"`): its words go on in this app's Find;
 *   app        — Sharing (the host's Share, opened in place), the host's
 *                items about the app, the face's own (its conversations,
 *                the host's support);
 *   app-after  — the scene and the pages, History, Search where it stands
 *                here, the host's buttons where it has no part of its own,
 *                and Display — the scheme, the reader's own settings, the
 *                hover chips' switch — opened in place;
 *   card       — the workspace's card (`host.card`), a section of its own
 *                between the app's part and the host's;
 *   host       — Search where it stands here, the host's items and its
 *                buttons, and last the face's rows for it (the support chat);
 *   person     — who you are, or the host's way in for a visitor, and the
 *                seats, opened in place from the avatar;
 *   foot       — "Built with Graview", where the host asks for it.
 */

const SCHEME_WORDS: Record<SchemeChoice, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

/* The reader's switch for hover chips, fetched with them, only where the host offers them: a page whose host did not ask carries neither. */
const ChipsSwitch = /* @__PURE__ */ lazyModule(
  retryingImport(aiChunk("hoverChips")),
).part(
  (
    module,
    props: {
      readonly legend: CSSProperties;
      readonly style: CSSProperties;
      readonly choice: (chosen: boolean) => CSSProperties;
    },
  ) => <module.HoverChipsSwitch {...props} />,
  { quiet: true },
);

export function MenuPart(props: MenuPartProps) {
  const { which } = props;
  return (
    <>
      <style>{MENU_ITEMS_CSS}</style>
      {which === "banner" ? (
        <BannerPart {...props} />
      ) : which === "search" ? (
        <SearchBox {...props} />
      ) : which === "app" ? (
        <AppPart {...props} />
      ) : which === "app-after" ? (
        <AppAfter {...props} />
      ) : which === "segment" ? (
        <Segment {...props} />
      ) : which === "card" ? (
        <CardPart {...props} />
      ) : which === "host" ? (
        <HostPart {...props} />
      ) : which === "person" ? (
        <Person {...props} />
      ) : (
        <Signature />
      )}
    </>
  );
}

/** The app part's first items: Sharing, the host's items about the app, the face's own. */
function AppPart({ share, menu, appItems, close }: MenuPartProps) {
  return (
    <>
      {share ? <ShareItem share={share} close={close} /> : null}
      <Items
        items={(menu?.app ?? []).filter((one): one is BarMenuItem => !("builtIn" in one))}
        close={close}
        testId="app-menu-host-items"
      />
      <Items items={appItems} close={close} testId="app-menu-face-items" />
    </>
  );
}

/** One run of the app's part as the host ordered it (`appOrder`): its items, or one of the framework's own. */
function Segment(props: MenuPartProps) {
  const { segment, share, appItems, faces, history, searchIn, actions, scheme, close } = props;
  if (!segment) return null;
  if ("items" in segment) return <Items items={segment.items} close={close} testId="app-menu-host-items" />;
  switch (segment.builtIn) {
    case "share":
      return share ? <ShareItem share={share} close={close} /> : null;
    case "conversations":
      return <Items items={appItems} close={close} testId="app-menu-face-items" />;
    case "faces":
      return faces ? <Faces faces={faces} close={close} /> : null;
    case "tools":
      // The face's own tools are drawn by the card itself: they outlive the menu. A host's notifications, where there is no app, are drawn here.
      return <NotificationsItem {...props} />;
    case "history":
      return history ? <HistoryItem close={close} /> : null;
    case "activity":
      return <ActivityItem />;
    case "search":
      return searchIn === "app" ? <SearchItems {...props} /> : null;
    case "buttons":
      return <HostButtons actions={actions} close={close} />;
    case "display":
      return <Display scheme={scheme} />;
    default:
      // The keeper's ways in are drawn by the card itself: they outlive the menu.
      return null;
  }
}

/** The scene and the pages, as two items: the one shown pressed. */
function Faces({ faces, close }: { readonly faces: BarFaces; readonly close: () => void }) {
  return (
    <div
      role="group"
      aria-label={`${faces.scene.label} or ${faces.pages.label}`}
      data-testid="app-faces"
      className="graview-one-menu-contents"
    >
      {(["scene", "pages"] as const).map((which) => {
        const one = faces[which];
        return (
          <button
            key={which}
            type="button"
            className="graview-one-menu-item"
            data-testid={`app-face-${which}`}
            aria-pressed={one.current}
            {...(one.reach && !one.current
              ? {
                  onPointerEnter: one.reach,
                  onPointerDown: one.reach,
                  onFocus: one.reach,
                }
              : {})}
            onClick={() => {
              close();
              if (!one.current) one.go();
            }}
          >
            {one.label}
          </button>
        );
      })}
    </div>
  );
}

/** The app part's other items: the scene and the pages, History, Search where it stands here, the host's buttons, Display. */
function AppAfter(props: MenuPartProps) {
  const { faces, history, scheme, searchIn, actions, close } = props;
  return (
    <>
      {faces ? (
        <div
          role="group"
          aria-label={`${faces.scene.label} or ${faces.pages.label}`}
          data-testid="app-faces"
          className="graview-one-menu-contents"
        >
          {(["scene", "pages"] as const).map((which) => {
            const one = faces[which];
            return (
              <button
                key={which}
                type="button"
                className="graview-one-menu-item"
                data-testid={`app-face-${which}`}
                aria-pressed={one.current}
                {...(one.reach && !one.current
                  ? {
                      onPointerEnter: one.reach,
                      onPointerDown: one.reach,
                      onFocus: one.reach,
                    }
                  : {})}
                onClick={() => {
                  close();
                  if (!one.current) one.go();
                }}
              >
                {one.label}
              </button>
            );
          })}
        </div>
      ) : null}
      {history ? <HistoryItem close={close} /> : null}
      {searchIn === "app" ? <SearchItems {...props} /> : null}
      <HostButtons actions={actions} close={close} />
      <Display scheme={scheme} />
    </>
  );
}

/**
 * HISTORY, WHERE PEOPLE LOOK FOR IT (Roadmap f-host-opens-history): one
 * item of the app's part, wherever the face keeps a playback, opens the
 * timeline at now — its ticks, its player, "Restore to here" — and the
 * keyboard goes on to its scrubber as it is drawn.
 */
function HistoryItem({ close }: { readonly close: () => void }) {
  const playback = usePlayback();
  if (!playback) return null;
  return (
    <button
      type="button"
      className="graview-one-menu-item"
      data-testid="app-menu-history"
      onPointerEnter={prefetchTimeline}
      onFocus={prefetchTimeline}
      onClick={() => {
        close();
        playback.show(playback.live.log.length, { focus: true });
      }}
    >
      History
    </button>
  );
}

const NO_CALLS: readonly never[] = [];

/**
 * ACTIVITY, RIGHT AFTER HISTORY (Graview HQ feature:f-menu-activity-flyout):
 * an item of the app's part on every face. Pressed, it asks the face to open
 * Activity from the mark, with the seat and the calls the face holds
 * (`askForActivity`); a face that keeps no inbox here does not hear it, and
 * Activity opens from here, the menu put away as any pane from it puts it.
 * Nothing on a page with no app.
 */
function ActivityItem() {
  const graview = useGraviewIfAny();
  const mark = useMenuOpener();
  const popover = usePopover("menu-activity", useFromTheMark(mark));
  if (!graview) return null;
  return (
    <>
      <button
        type="button"
        className="graview-one-menu-item"
        data-testid="app-menu-activity"
        {...popover.trigger}
        onClick={() => {
          if (!askForActivity(mark)) popover.setOpen(true);
        }}
      >
        Activity
      </button>
      <ActivityFlyout popover={popover} mark={mark} calls={NO_CALLS} />
    </>
  );
}

/**
 * SHARING, OPENED IN PLACE (Roadmap f-app-bar-calm, now an item of the
 * menu): the host's word — "Sharing" unless it says other — that opens, under
 * the grid, the sentence of who can open the app and the links to where that
 * changes. Escape inside it folds it and the keyboard goes back to the item.
 */
function ShareItem({
  share,
  close,
}: {
  readonly share: BarShare;
  readonly close: () => void;
}) {
  const [open, setOpen] = useState(false);
  const item = useRef<HTMLButtonElement>(null);
  const id = `graview-one-menu-share-${useId().replace(/:/g, "")}`;
  const back = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    item.current?.focus({ preventScroll: true });
  };
  const link = (one: BarShareLink, testId: string) =>
    one.href !== undefined ? (
      <a
        href={one.href}
        data-testid={testId}
        {...(one.target ? { target: one.target, rel: "noopener" } : {})}
        onClick={() => {
          one.onSelect?.();
          close();
        }}
      >
        {one.label}
      </a>
    ) : (
      <button
        type="button"
        data-testid={testId}
        onClick={() => {
          one.onSelect?.();
          close();
        }}
      >
        {one.label}
      </button>
    );
  return (
    <div className="graview-one-menu-contents" onKeyDown={back}>
      <button
        ref={item}
        type="button"
        className="graview-one-menu-item"
        data-testid="app-share-open"
        aria-expanded={open}
        aria-controls={id}
        aria-describedby={`${id}-said`}
        onClick={() => setOpen((was) => !was)}
      >
        {share.label ?? "Sharing"}
      </button>
      <div
        id={id}
        role="group"
        aria-label={share.label ?? "Sharing"}
        className="graview-one-menu-share graview-one-menu-wide"
        data-testid="app-share"
        hidden={!open}
      >
        <p id={`${id}-said`} data-testid="app-share-said">
          {share.description}
        </p>
        {share.link || share.secondLink ? (
          <div className="graview-one-menu-share-links">
            {share.link ? link(share.link, "app-share-link") : null}
            {share.secondLink
              ? link(share.secondLink, "app-share-second-link")
              : null}
          </div>
        ) : null}
      </div>
    </div>
  );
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
        <div className="graview-one-menu-who">
          <strong
            data-testid="profile-signed-out"
            style={{ fontSize: "0.9375rem", fontWeight: 550 }}
          >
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
            <span
              data-testid="profile-seen-as"
              style={{
                fontSize: "0.8125rem",
                color: "var(--graview-ink-muted)",
              }}
            >
              {/* Never the seat's id ("anonymous") or "A visitor" said as a name. */}
              Others here see you as a visitor
            </span>
          ) : null}
        </div>
      ) : (
        <div className="graview-one-menu-who" data-testid="profile-who">
          <span className="graview-one-menu-eyebrow">Signed in as</span>
          <strong style={{ fontSize: "0.9375rem", fontWeight: 550 }}>
            {who}
          </strong>
          <span
            style={{ fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}
          >
            {/* An app with no policy has no roles to name: "no roles" would read as a deprivation, not as no permission system. */}
            {roles.length > 0
              ? roles.map((role) => humanizeField(role)).join(", ")
              : me === undefined
                ? "This app has no sign-in; everything here is yours."
                : "No role in particular"}
          </span>
          {me !== undefined && profileHref !== undefined ? (
            <a
              href={profileHref(me.id)}
              data-testid="profile-record"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 24,
                justifySelf: "start",
                fontSize: "0.875rem",
                color: "var(--graview-accent)",
              }}
            >
              Your record ↗
            </a>
          ) : null}
          {sharing ? (
            /* How the others here see you — the name on the figure that stands where you are. */
            <span
              data-testid="profile-seen-as"
              style={{
                fontSize: "0.8125rem",
                color: "var(--graview-ink-muted)",
              }}
            >
              Seen by others as {sharing.name}
            </span>
          ) : null}
        </div>
      )}
      {seats.length > 1 ? (
        <div className="graview-one-menu-who" style={{ gap: 6 }}>
          <span className="graview-one-menu-eyebrow">Sit as somebody else</span>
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
    <div
      onKeyDown={back}
      data-testid="app-menu-display-group"
      className="graview-one-menu-contents"
    >
      <button
        ref={row}
        type="button"
        className="graview-one-menu-item"
        data-testid="app-menu-display"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
      >
        Display
      </button>
      <div
        id={id}
        role="group"
        aria-label="Display"
        className="graview-one-menu-settings graview-one-menu-wide"
        data-testid="app-menu-display-pane"
        hidden={!open}
      >
        {scheme ? (
          <fieldset
            data-testid="app-menu-scheme"
            style={{
              border: 0,
              margin: 0,
              padding: 0,
              display: "grid",
              gap: 5,
            }}
          >
            <legend className="graview-one-menu-eyebrow" style={{ padding: 0 }}>
              Appearance
            </legend>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {offers.map((value) => (
                <button
                  key={value}
                  type="button"
                  data-testid={`app-menu-scheme-${value}`}
                  aria-pressed={scheme.value === value}
                  onClick={() => scheme.onChoose(value)}
                  style={choiceStyle(scheme.value === value)}
                >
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
  const { settings, settingValues, chooseSetting, ai } =
    useGraview<AnySchema>();
  const chips = hoverChipsOn(ai);
  return (
    <>
      {settings.map((setting) => (
        <fieldset
          key={setting.name}
          data-testid={`setting-${setting.name}`}
          style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 5 }}
        >
          <legend className="graview-one-menu-eyebrow" style={{ padding: 0 }}>
            {setting.title}
          </legend>
          {setting.description ? (
            <span
              style={{
                fontSize: "0.8125rem",
                color: "var(--graview-ink-muted)",
              }}
            >
              {setting.description}
            </span>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {setting.options.map((option) => {
              const chosen =
                (settingValues[setting.name] ?? setting.initial) ===
                option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={chosen}
                  data-testid={`setting-${setting.name}-${option.value}`}
                  onClick={() => chooseSetting(setting.name, option.value)}
                  style={choiceStyle(chosen)}
                >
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
    <p
      data-testid="graview-signature"
      style={{
        margin: "4px 8px",
        paddingTop: 8,
        borderTop: "1px solid var(--graview-edge)",
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: "0.75rem",
        fontWeight: 400,
        letterSpacing: "normal",
        textTransform: "none",
        color: "var(--graview-ink-faint)",
      }}
    >
      Built with
      <a
        href="https://graview.dev"
        target="_blank"
        rel="noopener"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          minHeight: 24,
          color: "var(--graview-ink-muted)",
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        <span
          data-testid="graview-mark"
          style={{ display: "inline-flex", lineHeight: 0 }}
          dangerouslySetInnerHTML={{ __html: MICRO_MARK }}
        />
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
