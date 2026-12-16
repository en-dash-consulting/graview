import { PagesApp } from "@graview/pages";
import { themeCss, type Brand, type Scheme } from "@graview/primitives";
import { applySettings, GraviewProvider, useAttention, useGraph, useGraview } from "@graview/react";
import { aiThroughDevServer, createInAppAdapter, createToolRuntime, type HostAi, type ToolCall } from "@graview/tools";
import { SeedbedFace } from "@graview/seedbed/face";
import { ThingsFace } from "@graview/todo/face";
import { open as openTodo } from "@graview/todo/open";
import { open as openSeedbed } from "@graview/seedbed/open";
import { RotaFace } from "@graview/rota/face";
import { open as openRota } from "@graview/rota/open";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { createLauncherStore, launcherApp, type LauncherStore } from "./domain/app.js";
import { APPS } from "./domain/survey.js";
import { launcherSchema, type LauncherSchema } from "./domain/schema.js";
import { LivenessProvider } from "./ui/liveness.js";
import { deskPages } from "./ui/pages.js";
import { launcherViews } from "./ui/views.js";

type S = LauncherSchema;

/**
 * The desk, and it is a Graview app now rather than a Graview scene.
 *
 * Which changes one thing that matters: WHICH APP IS IN FRONT OF YOU LIVES IN
 * THE GRAPH. It was React state and a query string, so the single most
 * interesting thing this surface does was invisible to the op log, could not
 * be undone, and sat outside the model. It is a `showing` edge now, so
 * opening an app appears in the activity rail with an author, undo closes it,
 * and the agent seat can do it — through exactly the same mutation a person
 * uses.
 */


/*
 * A MODEL IN DEVELOPMENT, for every app the desk opens in place: the dev
 * server lends one through its door when it was started with
 * `ANTHROPIC_API_KEY` (`aiDevProxy`), and a built desk asks no door.
 */
const lentAi: Promise<HostAi | undefined> = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ? aiThroughDevServer() : Promise.resolve(undefined);

/**
 * WHAT THE DESK MOUNTS: each demo's ONE FACE, the same component its own
 * `main.tsx` draws at its root (`ui/face.tsx` in each), at `/<id>/` under
 * the desk's address, so its pages are ordinary addresses here too and a
 * reload stays where it was. Never the Scene's own face, which each demo
 * keeps at `/scene/` for its own harnesses alone.
 */
interface MountProps {
  readonly store: never;
  readonly principal?: never;
  readonly remembers: boolean;
  readonly presence?: never;
  readonly ai?: HostAi;
  readonly basename: string;
}
const MOUNTS: Record<string, (props: MountProps) => ReactElement> = {
  todo: (props) => <ThingsFace {...props} />,
  // The finished garden, with its way to an empty garden and back, since the desk opens it the way its own port does.
  seedbed: (props) => <SeedbedFace {...props} />,
  rota: (props) => <RotaFace {...props} />,
};

/** The demo an address names: `/<id>/…`, the address the desk mounts it at, or `?app=<id>`. */
function demoAt(location: { readonly pathname: string; readonly search: string }): string | undefined {
  const first = location.pathname.split("/")[1] ?? "";
  if (first && Object.hasOwn(MOUNTS, first)) return first;
  return new URLSearchParams(location.search).get("app") ?? undefined;
}

/**
 * HOW EACH DEMO OPENS ITSELF — the same function its own `main.tsx` runs.
 *
 * Mounted with no store, an app builds an in-memory one from its example
 * and forgets on reload. So the desk — the first thing anybody opens —
 * hid the one persistence capability every demo already had, and there was
 * no way to tell from inside it whether Things persisted anything at all.
 * Each app exports `open()` now: its adapter, its scope, its seat, its
 * brand. Two demos mounted here keep two stores, because each names its own
 * scope, and an edit made on the desk is there at the app's own port.
 */
const OPENS: Record<string, () => Promise<OpenedDemo>> = {
  todo: openTodo,
  seedbed: openSeedbed,
  rota: openRota,
};

interface OpenedDemo {
  readonly store?: unknown;
  readonly opened?: { readonly store: unknown };
  readonly principal?: unknown;
  /** The app's own brand: while it is on screen, the page is painted in it, not in the desk's. */
  readonly brand?: Brand;
  readonly remembers: boolean;
}

/**
 * The demo, opened once and kept while it is on screen.
 *
 * `null` while it is opening — reading a store from disk is asynchronous
 * and a mount that rendered before it finished would show the example and
 * then jump, which looks exactly like losing your edits.
 */
function useOpened(id: string | null): OpenedDemo | null {
  const [held, setHeld] = useState<{ id: string; demo: OpenedDemo } | null>(null);
  useEffect(() => {
    if (!id || !OPENS[id]) return;
    let live = true;
    void OPENS[id]!().then((demo) => {
      if (live) setHeld({ id, demo });
    });
    return () => {
      live = false;
    };
  }, [id]);
  return held?.id === id ? held.demo : null;
}

/* ------------------------------------------------------------------- theme */

const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [...(document.adoptedStyleSheets ?? []), sheet];
const STORED = "graview:scheme";

function initialScheme(): Scheme {
  const forced = new URLSearchParams(window.location.search).get("theme");
  if (forced === "light" || forced === "dark") return forced;
  try {
    const stored = localStorage.getItem(STORED);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Private windows and blocked storage are ordinary, not exceptional.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyScheme(scheme: Scheme, brand?: Brand): void {
  sheet.replaceSync(themeCss(scheme, brand));
  document.documentElement.dataset["graviewScheme"] = scheme;
  try {
    localStorage.setItem(STORED, scheme);
  } catch {
    // A scheme that cannot be remembered still applies for this visit.
  }
}

/* -------------------------------------------------------------------- desk */

/** What the graph says is in front of you. */
function useShowing(): string | null {
  const { store } = useGraview<S>();
  const nodes = useGraph<S>();
  return useMemo(() => {
    const desk = store.graph.nodesOfKind("desk")[0];
    return desk ? (store.graph.out(desk.id, "showing")[0]?.id ?? null) : null;
  }, [store, nodes]);
}

/**
 * WHERE THE KEYBOARD GOES WHEN THE FACE CHANGES.
 *
 * Pressing an app's button takes the desk's bar away with the button in it,
 * and the keyboard was left on `<body>`: a person who opened Things by
 * keyboard then had to Tab in from the top of a page they had not seen. So
 * whenever what is in front of you changes — an app opened, a switch
 * sideways, back to all apps — the keyboard lands on the new face's own
 * region: its `<main>` (the scene's is focusable for exactly this), or its
 * first heading. Only when the keyboard is on nothing: an app that put it
 * somewhere itself is left alone, and the page's first load is no change.
 */
function useKeyboardFollowsTheFace(showing: string | null, drawn: boolean): void {
  const before = useRef(showing);
  const owed = useRef(false);
  /* When the switch was made: an app's own main may come a while after it opens, and is waited for this long from the press, not from any load. */
  const since = useRef(0);
  if (before.current !== showing) {
    before.current = showing;
    owed.current = true;
    since.current = Date.now();
  }
  useEffect(() => {
    if (!owed.current || (showing && !drawn)) return;
    let frame = 0;
    const until = since.current + 15_000;
    const land = () => {
      const active = document.activeElement;
      if (active && active !== document.body && active !== document.documentElement) {
        owed.current = false;
        return;
      }
      const target = document.querySelector<HTMLElement>("#root main") ?? document.querySelector<HTMLElement>("#root h1");
      if (target) {
        // A region made focusable only to hold the keyboard draws no ring round the whole of itself, as the desk's own main never did.
        if (!target.matches("a[href],button,input,select,textarea,[tabindex]")) {
          target.tabIndex = -1;
          target.style.outline = "none";
        }
        target.focus({ preventScroll: true });
        owed.current = false;
        return;
      }
      if (Date.now() < until) frame = requestAnimationFrame(land);
    };
    frame = requestAnimationFrame(land);
    return () => cancelAnimationFrame(frame);
  }, [showing, drawn]);
}

/** Runs a launcher mutation as a person would: through the store, into the log. */
function useDesk() {
  const { store } = useGraview<S>();
  return useMemo(
    () => ({
      show: (appId: string) =>
        store.apply({ name: "show-app", args: { appId } }, { author: { kind: "human" } }),
      close: () => {
        const desk = store.graph.nodesOfKind("desk")[0];
        if (desk) {
          store.apply({ name: "close-app", args: { deskId: desk.id } }, { author: { kind: "human" } });
        }
      },
    }),
    [store],
  );
}

function Desk({ scheme, views }: { scheme: Scheme; views: ReturnType<typeof launcherViews> }) {
  const { store } = useGraview<S>();
  const [ai, setAi] = useState<HostAi>();
  useEffect(() => {
    void lentAi.then((lent) => setAi(lent));
  }, []);
  const showing = useShowing();
  const demo = useOpened(showing);
  const desk = useDesk();
  useKeyboardFollowsTheFace(showing, demo !== null);
  /* The page's colors are whoever is on screen: a mounted app in its own brand, the desk in the framework's. */
  const brand = showing ? demo?.brand : undefined;
  useEffect(() => applyScheme(scheme, brand), [scheme, brand]);

  /*
   * The graph decides; the URL follows, so a link still lands where it says.
   * An app on screen is at `/<id>/`, where its face is mounted, and keeps
   * whatever page of it the address already names; the desk is at its own
   * addresses, `/` once an app is put away.
   * Said while the switch renders, not after: whichever face is drawn next
   * reads the address as it mounts (its router's first location), so the
   * address must already be its own.
   *
   * The hash is cleared on the way in and out because it belongs to whoever
   * is on screen: the desk's own `#focus=aggregate:app+capability` names a
   * node that does not exist in the household example, and the mounted app adopts the
   * fragment on load — so leaving it there pointed a freshly opened app at
   * nothing.
   */
  useMemo(() => {
    const url = new URL(window.location.href);
    const arrived = showing !== null && demoAt(url) === showing;
    url.searchParams.delete("app");
    // Leaving a demo for the desk: off its `/<id>/`. A page of the desk's own (a view, an app's record) keeps its address.
    if (!showing) {
      if (demoAt({ pathname: url.pathname, search: "" })) url.pathname = "/";
    } else if (!(url.pathname === `/${showing}` || url.pathname.startsWith(`/${showing}/`))) url.pathname = `/${showing}/`;
    if (!arrived && (showing !== null || demoAt({ pathname: window.location.pathname, search: window.location.search }))) url.hash = "";
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [showing]);

  if (showing) {
    const Mounted = MOUNTS[showing];
    const entry = APPS.find((candidate) => candidate.id === showing);
    if (Mounted && entry) {
      return (
        <>
          {demo ? (
            <Mounted
              key={entry.id}
              /* The demo's own store, its own seat, and the fact that it
                 remembers — the same three the app gets at its own port. */
              store={(demo.store ?? demo.opened?.store) as never}
              {...(ai ? { ai } : {})}
              {...(demo.principal ? { principal: demo.principal as never } : {})}
              /* And who else is here, for the demos whose open() carries a channel. */
              {...("presence" in demo && demo.presence ? { presence: demo.presence as never } : {})}
              remembers={demo.remembers}
              basename={`/${entry.id}`}
            />
          ) : (
            <p
              data-testid="opening"
              style={{ padding: "2rem", fontSize: "0.875rem", color: "var(--graview-ink-muted)" }}
            >
              Opening {entry.label}…
            </p>
          )}
          <Switcher current={entry.id} onShow={desk.show} onClose={desk.close} />
        </>
      );
    }
  }

  /*
   * THE DESK ITSELF, ON ONE FACE: the desk's own declaration drawn as a
   * `PagesApp`, as `graview create` writes one. Its home lists every example
   * with the way into each (`ui/pages.tsx`); "What each app exercises" is a
   * view of its own, standing in the desk's city between the apps and the
   * capabilities; the seat that opens the thinnest app is in the bell's
   * Activity, and every app is in the one menu's card, The apps on this desk.
   */
  return (
    <PagesApp<S>
      context={{
        store,
        views,
        app: launcherApp,
        settings: launcherApp.settings ?? [],
        remembers: false,
        seat: (onCall) => <AuditButton onCall={onCall} />,
        menu: { host: { label: "This desk", card: { label: "The apps on this desk", items: APPS.map((entry) => ({ label: entry.label, onSelect: () => desk.show(entry.id) })) } } },
      }}
      registry={deskPages(launcherSchema)}
    />
  );
}

/**
 * An agent seat for the desk, and the least comfortable one here.
 *
 * It reads the survey and opens the app with the most unexercised
 * capabilities — the app most likely to be worth working on next. Its edits
 * are `show-app` calls, so they arrive in the activity rail exactly like a
 * person's and undo takes them back.
 */
function AuditButton({ onCall }: { onCall: (call: ToolCall) => void }) {
  const { store } = useGraview<S>();
  const runtime = useMemo(
    () => createToolRuntime(store, { author: { kind: "agent", id: "claude", session: "desk" } }),
    [store],
  );
  const agent = useMemo(() => createInAppAdapter(runtime), [runtime]);
  const [busy, setBusy] = useState(false);
  useEffect(() => runtime.onCall(onCall), [runtime, onCall]);
  // What it LOOKED AT, into the picture. A read produces no diff, so the
  // runtime is the only thing that can say it happened.
  useAttention(runtime);

  return (
    <button
      type="button"
      data-testid="agent-audit"
      disabled={busy}
      title="Open whichever app exercises the least of the framework"
      onClick={() => {
        setBusy(true);
        void (async () => {
          try {
            // The graph a page at a time, as a read answers it (FR-167).
            type Page = { nodes: ({ id: string; kind: string } & Record<string, unknown>)[]; edges: { kind: string; from: string; to: string }[]; more?: string };
            const graph: Page = { nodes: [], edges: [] };
            for (let offset = 0; ; ) {
              const page = (await agent.run("get_graph", { offset })) as Page;
              graph.nodes.push(...page.nodes);
              graph.edges.push(...page.edges);
              if (!page.more || page.nodes.length === 0) break;
              offset += page.nodes.length;
            }
            const uses = graph.edges.filter((edge) => edge.kind === "uses");
            const ranked = graph.nodes
              .filter((node) => node.kind === "app")
              .map((node) => ({ node, used: uses.filter((edge) => edge.from === node.id).length }))
              .sort((a, b) => a.used - b.used);
            const thinnest = ranked[0];
            if (!thinnest) return;
            await agent.run("get_node", { id: thinnest.node.id });
            await agent.run("show-app", { appId: thinnest.node.id });
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      {busy ? "Looking…" : "Show me the thinnest"}
    </button>
  );
}

/** A way back, and a way sideways, from inside a mounted app. */
function Switcher({
  current,
  onShow,
  onClose,
}: {
  current: string;
  onShow: (id: string) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(false);
  /*
   * Out of the app's way. The foot of the picture holds the ghost of what
   * the AI proposed and the notices, so a switcher there sat on them; the
   * bottom right corner is the scene's zoom.
   * Above both, on the right, is clear in every app the desk mounts.
   */
  return (
    <div
      style={{
        position: "fixed",
        right: 20,
        bottom: 72,
        zIndex: 60,
        display: "flex",
        flexDirection: "column-reverse",
        alignItems: "flex-end",
        gap: 6,
      }}
    >
      <button
        type="button"
        data-testid="switcher"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        title="Switch app"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: 999,
          fontSize: "0.78125rem",
          background: "var(--graview-float)",
          boxShadow: "var(--graview-lift-high)",
        }}
      >
        <span aria-hidden="true" style={{ letterSpacing: "0.2em", fontSize: "0.5625rem" }}>
          GV
        </span>
        {APPS.find((entry) => entry.id === current)?.label ?? current}
      </button>
      {open ? (
        <div
          style={{
            display: "grid",
            gap: 4,
            padding: 8,
            borderRadius: 12,
            border: "1px solid var(--graview-edge)",
            background: "var(--graview-float)",
            boxShadow: "var(--graview-lift-high)",
          }}
        >
          {APPS.filter((entry) => entry.id !== current).map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`switch-${entry.id}`}
              onClick={() => {
                setOpen(false);
                onShow(entry.id);
              }}
              style={{ fontSize: "0.78125rem", textAlign: "left", whiteSpace: "nowrap" }}
            >
              {entry.label}
            </button>
          ))}
          <button
            type="button"
            data-testid="switch-home"
            onClick={() => {
              setOpen(false);
              onClose();
            }}
            style={{ fontSize: "0.78125rem", textAlign: "left" }}
          >
            All apps
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Launcher() {
  // The reader's scheme, as the page opened; the face it mounts is painted in it.
  const scheme = useMemo(initialScheme, []);
  const store: LauncherStore = useMemo(
    () => createLauncherStore(demoAt(window.location)),
    [],
  );
  const views = useMemo(() => launcherViews(), []);

  return (
    <GraviewProvider
      store={store}
      views={views}
      scheme={scheme}
      settings={launcherApp.settings ?? []}
      app={launcherApp}
    >
      <LivenessProvider>
        <Desk scheme={scheme} views={views} />
      </LivenessProvider>
    </GraviewProvider>
  );
}

applyScheme(initialScheme());
/*
 * THE READER'S OWN SETTINGS, APPLIED BEFORE ANYTHING RENDERS.
 *
 * Here rather than in a component, for the same reason the scheme is here:
 * it is a fact about the person and their browser, it belongs to the
 * document, and this app has two faces on two paths that must not disagree
 * about how big the words are.
 */
applySettings(launcherApp.settings ?? []);

const root = document.getElementById("root");
if (!root) throw new Error("no #root");
createRoot(root).render(<Launcher />);

/*
 * A flag a harness can wait for.
 *
 * The other apps have one and this did not, so every harness pointed at
 * the desk had to wait on a timer and hope — which is how a screenshot of a
 * half-painted page gets taken and believed.
 */
(window as unknown as Record<string, unknown>)["__launcherReady"] = { renderer: "dom" };
