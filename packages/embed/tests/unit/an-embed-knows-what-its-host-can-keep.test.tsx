// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z, type GraviewApp } from "@graview/core";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, type EmbedHandle, type EmbedOptions } from "../../src/index.js";
import { mount as mountPages, type PagesEmbedHandle } from "@graview/embed/pages";

/**
 * AN EMBED KNOWS WHAT ITS HOST CAN KEEP (FR-19).
 *
 * Mounted over a hosted store, the strip still offered the Studio, whose
 * changes can only be written through a dev server's door, so a hosted
 * reader could change a declaration that would never be saved. A host
 * either hides the studio or takes what it applies: a hosted app turns an
 * applied declaration into a proposal of its own.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), notes: z.string().optional() }), plural: "Tasks", label: (node: { label: string }) => node.label });
const schema = createSchema([task]);
const app = defineApp({ name: "Errands", schema, mutations: [] });
const seed = { nodes: [{ id: "t1", kind: "task", label: "Post the letter" }], edges: [] };

const mounted: { handle: EmbedHandle; host: HTMLElement }[] = [];
afterEach(async () => {
  for (const { handle, host } of mounted.splice(0)) {
    await act(async () => handle.unmount());
    host.remove();
  }
  vi.unstubAllGlobals();
});
async function mounting(options: Omit<EmbedOptions<typeof schema>, "app">) {
  const host = document.createElement("div");
  document.body.append(host);
  let handle!: EmbedHandle;
  await act(async () => {
    handle = mount(host, { sceneUnderPages: false, app, seed, face: "graview", fonts: false, ...options });
  });
  mounted.push({ handle, host });
  return { handle, host };
}

/** The studio is imported when it is turned on, so it arrives a moment after the embed does. */
async function untilTheStudioArrives(host: HTMLElement) {
  // Up to ten seconds, not a hundred tries of ten milliseconds: on a loaded runner the import arrives late.
  for (let waited = 0; waited < 10_000 && !host.querySelector("[data-testid=studio-place]"); waited += 20) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
}

describe("@graview/embed/pages", () => {
  it("mounts the routed face alone: the strip and the pages, no scene and no studio", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    let handle!: PagesEmbedHandle;
    await act(async () => {
      handle = mountPages(host, { app, seed, fonts: false, people: [{ id: "acct_7f3", name: "Nick" }] });
    });
    const root = host.querySelector("[data-graview-embed]");
    expect(root?.getAttribute("data-graview-embed")).toBe("pages");
    expect(host.textContent).toContain("Tasks");
    expect(host.querySelector("[data-testid=app-bar]"), "the bar").not.toBeNull();
    expect(host.querySelector("[data-testid=app-face-scene]")).toBeNull();
    expect(host.querySelector("[data-testid=studio-place]")).toBeNull();
    await act(async () => handle.setHostContext({ theme: "dark" }));
    expect(root?.getAttribute("data-graview-scheme")).toBe("dark");
    await act(async () => handle.unmount());
    host.remove();
  });
});

/** Remove task's notes as a person would: on the studio's one face, the fields' page, task's notes, and its "Remove the field", said twice. */
async function removeTheNotes(host: HTMLElement) {
  const face = () => host.querySelector('[data-testid="studio"] [data-testid="studio-face"]');
  const link = (href: string) => face()?.querySelector<HTMLAnchorElement>(`a[href="${href}"]`) ?? null;
  const until = async (ready: () => boolean) => {
    for (let waited = 0; waited < 10_000 && !ready(); waited += 25) await act(async () => new Promise((wait) => setTimeout(wait, 25)));
  };
  await until(() => link("/fields") !== null);
  expect(link("/fields"), "the fields' page on the studio's face").not.toBeNull();
  await act(async () => link("/fields")!.click());
  await until(() => link("/fields/field%3Atask.notes") !== null);
  expect(link("/fields/field%3Atask.notes"), "task's notes among the fields").not.toBeNull();
  await act(async () => link("/fields/field%3Atask.notes")!.click());
  const removing = () => [...(face()?.querySelectorAll<HTMLButtonElement>("[data-affordance]") ?? [])].find((button) => button.textContent?.startsWith("Remove the field"));
  await until(() => removing() !== undefined);
  expect(removing(), "the act that removes the field").toBeDefined();
  await act(async () => removing()!.click());
  // A destructive act asks once more, in its own words.
  const confirming = () => [...(face()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].filter((button) => button.textContent?.trim() === "Remove the field" && !button.hasAttribute("data-affordance")).at(-1);
  await until(() => confirming() !== undefined);
  expect(confirming(), "the act asked once more").toBeDefined();
  await act(async () => confirming()!.click());
}

describe("an embed's studio", { timeout: 30_000 }, () => {
  it("is offered by default, and not at all with studio: false", async () => {
    const offered = await mounting({});
    await untilTheStudioArrives(offered.host);
    expect(offered.host.querySelector("[data-testid=studio-place]")).not.toBeNull();
    const hidden = await mounting({ studio: false });
    for (let waited = 0; waited < 10_000 && !hidden.host.querySelector("[data-testid=app-bar]"); waited += 20) {
      await act(async () => {
        await vi.dynamicImportSettled();
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    }
    // As long as the offered one took to arrive, and then some: it is not late, it is not coming.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(hidden.host.querySelector("[data-testid=app-bar]"), "the bar is still there").not.toBeNull();
    expect(hidden.host.querySelector("[data-testid=studio-place]")).toBeNull();
  });

  it("hands what it applies to the host's onApply and writes nothing itself", async () => {
    const fetches: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => (fetches.push(String(input)), new Response("{}", { status: 404 }))));
    const handed: { app: GraviewApp; migration: unknown }[] = [];
    const { host } = await mounting({ studio: { onApply: (applied) => void handed.push(applied) } });
    await untilTheStudioArrives(host);
    await act(async () => host.querySelector<HTMLButtonElement>("[data-testid=studio-place]")!.click());
    expect(host.querySelector("[data-testid=studio]"), "the studio opened").not.toBeNull();
    // A change to hand over, made as a person would: with nothing changed the host is not asked (FR-65).
    await removeTheNotes(host);
    await act(async () => host.querySelector<HTMLButtonElement>("[data-testid=studio-apply]")!.click());

    expect(handed).toHaveLength(1);
    expect(handed[0]!.app.name).toBe("Errands");
    expect(handed[0]!.app.schema.kinds).toContain("task");
    const said = host.querySelector("[data-testid=studio-applied]");
    expect(said?.textContent).toContain("Handed to");
    expect(said?.querySelector("a[download]"), "no files offered to download").toBeNull();
    expect(fetches, "no door asked after, nothing sent").toEqual([]);
  });
});
