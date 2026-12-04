// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, z, type Policy } from "@graview/core";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { storeOf, storeSwitches } from "../../src/frame-light.js";
import { mount, preload, type EmbedHandle, type EmbedOptions } from "../../src/index.js";

beforeAll(() => preload());
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};

/**
 * A READ-ONLY MOUNT DRAWS NO ACT (Graview HQ feature:f-embed-read-only-mount).
 * Graview Cloud ships an app as one HTML file for anybody to read. It granted
 * every act to a role nobody in the file holds, with a way in, and every act
 * then said "Make changes in the app" and a view's own buttons were drawn to
 * be refused. `readOnly: true` opens the store read-only and every face draws
 * no act, no add form and no field to edit — quietly, with no way in or
 * struck act in their place — on a list, a record and the context menu.
 */
const era = defineNode("era", { fields: z.object({ label: z.string().min(1), notes: z.string().optional() }), plural: "Eras", label: (node) => node.label });
const schema = createSchema([era]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-era", {
  title: "Add an era",
  creates: ["era"],
  input: z.object({ label: z.string().min(1) }),
  apply: (ctx, args) => void ctx.addNode({ id: ctx.freshId(args.label, "era"), kind: "era", label: args.label }),
});
const rename = defineMutation("rename-era", {
  title: "Rename it",
  subject: { kinds: ["era"], arg: "eraId" },
  writes: ["label"],
  input: z.object({ eraId: nodeRef(["era"]), label: z.string().min(1) }),
  apply: (ctx, args) => void ctx.patchNode(args.eraId, { label: args.label }),
});
const seed = { nodes: [{ id: "jurassic", kind: "era", label: "Jurassic", notes: "Long necks" }], edges: [] };
const signIn = { label: "Make changes in the app", run: () => {} };

async function settled(holds: () => void): Promise<void> {
  for (const end = Date.now() + 3000; ; ) {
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

const opened: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const done of opened.splice(0)) await done();
});

async function open(options: Partial<EmbedOptions>): Promise<{ host: HTMLElement; handle: EmbedHandle }> {
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: EmbedHandle | undefined;
  await act(async () => {
    handle = mount(host, { app: defineApp({ name: "Deep time", schema, mutations: [add, rename] }), seed, fonts: false, studio: false, ...options } as unknown as EmbedOptions);
  });
  opened.push(async () => {
    await act(async () => handle!.unmount());
    host.remove();
  });
  return { host, handle: handle! };
}

/* Graview Cloud's way before: every act granted to a role nobody in the file holds, and a way in. */
const nobodyHolds: Policy = { grants: [{ roles: ["file-owner"], mutations: "*" }] };
const cloudWay = { app: defineApp({ name: "Deep time", schema, mutations: [add, rename], policy: nobodyHolds }), signIn };

/** Nothing on the face that acts, offers a way in or says what is withheld. */
function drawsNoAct(host: HTMLElement): void {
  expect(host.textContent).not.toContain("Make changes in the app");
  expect(host.querySelector('[data-testid="sign-in"], [data-testid="withheld"], [data-testid="record-actions"], [data-testid="beginnings"], [data-testid^="act-open-"], form[data-testid^="form-"]')).toBeNull();
}

describe("a mount with readOnly", () => {
  it("opens its store read-only, so nothing is written whatever the policy grants", () => {
    const store = storeOf(defineApp({ name: "Deep time", schema, mutations: [add, rename] }), seed, storeSwitches({ readOnly: true }));
    expect(store.readOnly).toBe(true);
    expect(() => store.apply({ name: "add-era", args: { label: "Cambrian" } })).toThrow();
    expect(storeOf(defineApp({ name: "Deep time", schema, mutations: [add, rename] }), seed, storeSwitches({})).readOnly).toBe(false);
  });

  it("draws a list with no add form and no way in, where the way Cloud took before said \"Make changes in the app\"", async () => {
    const before = await open({ ...cloudWay, path: "/eras" });
    await settled(() => expect(before.host.querySelector('[data-graview-record="jurassic"]')).not.toBeNull());
    expect(before.host.querySelector('[data-testid="sign-in"]')?.textContent).toBe("Make changes in the app");

    const { host } = await open({ ...cloudWay, path: "/eras", readOnly: true });
    await settled(() => expect(host.querySelector('[data-graview-record="jurassic"]')).not.toBeNull());
    drawsNoAct(host);
    // Every record is still there to read and open.
    expect(host.querySelector('[data-testid="records"]')?.textContent).toContain("Jurassic");
  });

  it("draws a record's page with its fields to read and no act, no field to edit and no way in", async () => {
    const editable = await open({ path: "/eras/jurassic" });
    await settled(() => expect(editable.host.querySelector('[data-testid="record-fields"]')).not.toBeNull());
    expect(editable.host.querySelectorAll('[data-testid="record-fields"] button').length).toBeGreaterThan(0);

    for (const options of [{}, cloudWay]) {
      const { host } = await open({ ...options, path: "/eras/jurassic", readOnly: true });
      await settled(() => expect(host.querySelector('[data-testid="record-fields"]')).not.toBeNull());
      drawsNoAct(host);
      expect(host.querySelector('[data-testid="record-fields"]')?.textContent).toContain("Long necks");
      expect(host.querySelectorAll('[data-testid="record-fields"] button, [data-testid="record-fields"] input, [data-testid="record-fields"] textarea')).toHaveLength(0);
    }
  });

  it("draws a record's thread to read with no field to write in, where the app declares one", async () => {
    const talking = defineApp({ name: "Deep time", schema, mutations: [add, rename], rooms: { "era-talk": { title: "Comments", about: "era" } } });
    const open1 = await open({ app: talking, path: "/eras/jurassic" });
    await settled(() => expect(open1.host.querySelector('[data-testid="record-fields"]')).not.toBeNull());
    await settled(() => expect(open1.host.querySelector("textarea")).not.toBeNull());

    const { host } = await open({ app: talking, path: "/eras/jurassic", readOnly: true });
    await settled(() => expect(host.querySelector('[data-testid="record-fields"]')).not.toBeNull());
    await settled(() => expect(host.querySelector('[data-testid="record-fields"]')?.textContent).toContain("Long necks"));
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.querySelector('[data-testid="composer-closed"], [data-testid="composer-refused"], [data-testid="chat-refused"]')).toBeNull();
  });

  it("opens a context menu on a record with Open and no act, struck act or way in", async () => {
    const { host } = await open({ ...cloudWay, path: "/eras", readOnly: true });
    await settled(() => expect(host.querySelector('[data-graview-record="jurassic"]')).not.toBeNull());
    const row = host.querySelector('[data-graview-record="jurassic"]')!;
    await act(async () => void row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 60 })));
    await settled(() => expect(document.querySelector('[data-testid="context-menu"] [data-menu-item="open"]')).not.toBeNull());
    const menu = document.querySelector('[data-testid="context-menu"]')!;
    expect(menu.textContent).not.toContain("Make changes in the app");
    expect(menu.querySelector('[data-testid="sign-in"], [data-testid="withheld"], [data-testid="no-affordances"]')).toBeNull();
    expect(menu.textContent).not.toContain("Rename it");
  });
});
