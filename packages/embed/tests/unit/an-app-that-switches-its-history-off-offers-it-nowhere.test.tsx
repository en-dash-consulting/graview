// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineApp, defineNode, Store, z, type GraviewApp } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { registerDeclaredLenses, registerDefaultViews, Shell } from "@graview/primitives";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { mount, preload, type EmbedHandle, type EmbedOptions } from "../../src/index.js";
import { mount as mountPages, type PagesEmbedHandle, type PagesEmbedOptions } from "../../src/pages.js";

beforeAll(() => preload());
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};

/**
 * AN APP THAT SWITCHES ITS HISTORY OFF OFFERS IT NOWHERE. An app whose
 * graph is its seed alone has nothing to look back on: its timeline only
 * says "No changes yet". Its declaration says `pages: { history: false }`,
 * and every way into the timeline is closed on every face — no History in
 * the app menu (and no chevron where History would be its only row), no
 * "As it was" on a row of Activity, and a host's `showHistory()` answers
 * `false` and opens nothing; switched off while the timeline is open, the
 * face comes back to now. Each case is run on the same app with History
 * unsaid too, which offers it, so no claim here holds by drawing nothing.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const addNote = defineMutation("add-note", {
  title: "Add a note",
  description: "Bring a note in.",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  describe: (args) => `Add “${args.label}”`,
  apply(ctx, args) {
    ctx.addNode({ id: `note-${args.label}`, kind: "note", label: args.label } as never);
  },
});
const offered = defineApp({ name: "Field notes", schema, mutations: [addNote] });
const switchedOff = defineApp({ name: "Field notes", schema, mutations: [addNote], pages: { history: false } });
const both = [
  { said: "unsaid", app: offered, history: true },
  { said: "switched off", app: switchedOff, history: false },
] as const;
const me = { kind: "human" as const, id: "me" };

/** Three notes, each its own change: Activity has rows to offer "As it was" on. */
function written() {
  const store = new Store({ schema, mutations: [addNote], invariants: [], snapshot: { nodes: [], edges: [] } });
  for (const label of ["First", "Second", "Third"]) store.apply({ name: "add-note", args: { label } }, { author: me });
  return store;
}

async function settled(holds: () => void, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    try {
      holds();
      return;
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

/** Long enough for a face to have drawn and anything waiting on it to have opened. */
const awhile = async () => {
  for (let turn = 0; turn < 30; turn++)
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
};

const click = (element: Element | null | undefined) => act(async () => (element as HTMLElement).click());
const timeline = () => document.querySelector('[data-testid="timeline"]');

function placed() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  return host;
}

/** The faces a host mounts: each alone, and the one face the scaffold opens on (the city under the pages). */
const FACES = [
  { name: "the routed face", options: { sceneUnderPages: false, face: "pages", path: "/notes" } },
  { name: "the scene", options: { sceneUnderPages: false, face: "scene" } },
  { name: "the one face", options: { face: "pages", path: "/notes" } },
] as const;

const options = (app: GraviewApp<typeof schema>, face: object, more: object = {}) => ({ app, fonts: false, store: written(), principal: me, ...face, ...more }) as unknown as EmbedOptions;

/** Whether the one menu offers History: opened where the bar draws its control, and every row of it drawn. */
async function historyInTheMenu(host: Element): Promise<boolean> {
  await awhile();
  const control = host.querySelector('[data-testid="app-menu-open"]');
  if (!control) return false;
  await click(control);
  await settled(() => expect(host.querySelector('[data-testid="app-menu"] :is(.graview-bar-item, input, [data-testid="profile-who"])')).not.toBeNull());
  await awhile();
  return host.querySelector('[data-testid="app-menu"] [data-testid="app-menu-history"]') !== null;
}

/** Activity open in the inbox, its changes listed: how many offer "As it was". */
async function asItWasInActivity(host: Element): Promise<number> {
  await settled(() => expect(host.querySelector('[data-testid="inbox-button"]')).not.toBeNull());
  await click(host.querySelector('[data-testid="inbox-button"]'));
  await settled(() => expect(document.querySelectorAll('[data-testid="activity-record"]').length).toBeGreaterThanOrEqual(3));
  await awhile();
  return document.querySelectorAll('[data-testid="show-past"]').length;
}

async function mounted<H extends { unmount(): void }>(open: (host: HTMLElement) => H, use: (host: HTMLElement, handle: H) => Promise<void>): Promise<void> {
  const host = placed();
  let handle: H | undefined;
  await act(async () => {
    handle = open(host);
  });
  try {
    await settled(() => expect(host.textContent).toContain("Field notes"));
    await use(host, handle!);
  } finally {
    await act(async () => handle!.unmount());
    host.remove();
    sessionStorage.clear();
  }
}

/** A Shell over the app, as a whole page draws it: the app handed to the provider, the views as given. */
async function inAShell(app: GraviewApp<typeof schema>, views: ReturnType<typeof createViews<typeof schema>>, use: (host: HTMLElement, redraw: (app: GraviewApp<typeof schema>) => Promise<void>) => Promise<void>): Promise<void> {
  const host = placed();
  const root = createRoot(host);
  const store = written();
  const draw = (handed: GraviewApp<typeof schema>) =>
    root.render(
      <GraviewProvider store={store} principal={me} app={handed} views={views} initialView={{ ...EMPTY_VIEW, overview: true }} brand={{ name: "Field notes" } as never}>
        <Shell<typeof schema> scheme="light" onScheme={() => {}} />
      </GraviewProvider>,
    );
  await act(async () => draw(app));
  try {
    await use(host, (handed) => act(async () => draw(handed)));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
}

describe("an app whose declaration switches History off", () => {
  it("offers no History in the one menu, on the routed face, the scene and the one face", { timeout: 60_000 }, async () => {
    for (const face of FACES) {
      for (const one of both) {
        await mounted(
          (host) => mount(host, options(one.app, face.options)),
          async (host) => expect(await historyInTheMenu(host), `History in the one menu on ${face.name}, ${one.said}`).toBe(one.history),
        );
      }
    }
  });

  it("leaves History out of the app's part where the scene and the pages are not offered either, the part kept for the rest", { timeout: 30_000 }, async () => {
    for (const one of both) {
      await mounted(
        (host) => mount(host, options(one.app, FACES[0].options, { bar: { faces: false } })),
        async (host) => {
          expect(await historyInTheMenu(host), `History, ${one.said}`).toBe(one.history);
          const part = host.querySelector('[data-testid="app-menu"] [data-menu-part="app"]');
          expect(part, `the app's part, ${one.said}`).not.toBeNull();
          expect(part!.querySelector('[data-testid="app-menu-history"]') !== null, `History in the app's part, ${one.said}`).toBe(one.history);
          expect(part!.querySelector('[data-testid="app-faces"]'), `the scene and the pages, ${one.said}`).toBeNull();
        },
      );
    }
  });

  it("lists Activity's changes with no way to show the app as it was, on the routed face", { timeout: 30_000 }, async () => {
    for (const one of both) {
      await mounted(
        (host) => mount(host, options(one.app, FACES[0].options)),
        async (host) => expect(await asItWasInActivity(host), `"As it was" in Activity, ${one.said}`).toBe(one.history ? 3 : 0),
      );
    }
  });

  it("is read by a Shell from the declared views, and from the app it is handed when the views were never told", { timeout: 60_000 }, async () => {
    const plain = () => registerDefaultViews(schema, createViews(schema));
    for (const [how, views] of [
      ["the declared views", (app: GraviewApp<typeof schema>) => registerDeclaredLenses(plain(), app)],
      ["the app alone", () => plain()],
    ] as const) {
      for (const one of both) {
        await inAShell(one.app, views(one.app), async (host) => {
          expect(await asItWasInActivity(host), `"As it was" in a Shell over ${how}, ${one.said}`).toBe(one.history ? 3 : 0);
          // The inbox put away, the app menu read.
          await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
          expect(await historyInTheMenu(host), `History in a Shell's app menu over ${how}, ${one.said}`).toBe(one.history);
        });
      }
    }
  });

  it("comes back to now when it is switched off while the timeline is open", { timeout: 30_000 }, async () => {
    const views = registerDefaultViews(schema, createViews(schema));
    await inAShell(offered, views, async (host, redraw) => {
      expect(await asItWasInActivity(host)).toBe(3);
      await click([...document.querySelectorAll('[data-testid="show-past"]')].at(-1));
      await settled(() => expect(timeline()).not.toBeNull());
      expect(host.querySelector('[data-testid="past-read-only"]')).not.toBeNull();
      // The declaration changed in place: History is switched off under the open timeline.
      await redraw(switchedOff);
      await settled(() => expect(timeline()).toBeNull());
      expect(host.querySelector('[data-testid="past-read-only"]'), "the face drawn at now again").toBeNull();
    });
  });

  it("answers a host's showHistory() with false and opens no timeline, on every face and on the pages alone", { timeout: 60_000 }, async () => {
    for (const face of FACES) {
      for (const one of both) {
        await mounted(
          (host) => mount(host, options(one.app, face.options)),
          async (_host, handle: EmbedHandle) => {
            await awhile();
            let heard: boolean | undefined;
            await act(async () => {
              heard = handle.showHistory();
            });
            expect(heard, `showHistory() on ${face.name}, ${one.said}`).toBe(one.history);
            await awhile();
            expect(timeline() !== null, `a timeline on ${face.name}, ${one.said}`).toBe(one.history);
          },
        );
      }
    }
    for (const one of both) {
      await mounted(
        (host) => mountPages(host, { app: one.app, fonts: false, path: "/notes", store: written(), principal: me } as unknown as PagesEmbedOptions),
        async (_host, handle: PagesEmbedHandle) => {
          await awhile();
          let heard: boolean | undefined;
          await act(async () => {
            heard = handle.showHistory();
          });
          expect(heard, `showHistory() on the pages alone, ${one.said}`).toBe(one.history);
          await awhile();
          expect(timeline() !== null, `a timeline on the pages alone, ${one.said}`).toBe(one.history);
        },
      );
    }
  });
});
