import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AnySchema, GraviewApp } from "@graview/core";
import { compileDocumentWithoutCheck, type GraviewDocument } from "@graview/core/document";
import { act } from "react";
import { afterEach, expect, vi } from "vitest";
import { mount, type EmbedHandle, type EmbedOptions, type StudioOnApply } from "../../src/index.js";

/**
 * A BUILDER IN THE STUDIO, as the host-verdict tests drive it: the vendors
 * document mounted with the studio open, one edit made as a person makes it,
 * and Apply pressed. Each step waits on what it needs to be true, not on a
 * fixed time — the studio is a lazy chunk, and under a full `pnpm test` its
 * import alone outlasted a 1.6 s budget.
 */
const vendors = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/vendors.gdd.json"), "utf8")) as GraviewDocument;
const compiled = compileDocumentWithoutCheck(vendors);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app as GraviewApp<AnySchema>;

/** Waits, a tick at a time inside `act`, until `ready` holds or `within` milliseconds have passed. */
export async function until(ready: () => boolean, within = 15_000): Promise<void> {
  const deadline = Date.now() + within;
  while (!ready() && Date.now() < deadline) await act(async () => new Promise((wait) => setTimeout(wait, 25)));
}

// The waits above are the bound now, not the default five seconds a test is given.
vi.setConfig({ testTimeout: 30_000 });

export const handles: EmbedHandle[] = [];
afterEach(async () => {
  for (const handle of handles.splice(0)) await act(async () => handle.unmount());
  document.body.innerHTML = "";
});

export async function builder(onApply: StudioOnApply): Promise<HTMLElement> {
  const element = document.createElement("div");
  document.body.append(element);
  await act(async () => {
    handles.push(mount(element, { sceneUnderPages: false, app, principal: { kind: "human", id: "builder", roles: ["owner"] }, studio: { onApply }, stop: "#overview=1&in.studio=open", face: "graview", fonts: false } as EmbedOptions<AnySchema>));
  });
  await until(() => element.querySelector('[data-testid="studio"]') !== null);
  expect(element.querySelector('[data-testid="studio"]'), "the studio opened").not.toBeNull();
  return element;
}

export async function press(element: Element, testid: string): Promise<void> {
  const button = element.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`);
  expect(button, testid).not.toBeNull();
  await act(async () => button!.click());
  await act(async () => new Promise((wait) => setTimeout(wait, 0)));
}

/** Make a change in the studio as a person would: on its one face, the fields' page, vendor's notes, and its "Remove the field", said twice. */
export async function edit(element: Element): Promise<void> {
  const face = () => element.querySelector('[data-testid="studio"] [data-testid="studio-face"]');
  const link = (href: string) => face()?.querySelector<HTMLAnchorElement>(`a[href="${href}"]`) ?? null;
  await until(() => link("/fields") !== null);
  expect(link("/fields"), "the fields' page on the studio's face").not.toBeNull();
  await act(async () => link("/fields")!.click());
  await until(() => link("/fields/field%3Avendor.notes") !== null);
  expect(link("/fields/field%3Avendor.notes"), "vendor's notes among the fields").not.toBeNull();
  await act(async () => link("/fields/field%3Avendor.notes")!.click());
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
