import { checkApp } from "@graview/core/check";
import { createSchema, defineApp, defineMutation, defineNode, KEEP_LINK, type AnySchema, type GraviewApp } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStudio, createStudioLens } from "../../src/index.js";

/*
 * AN APP THAT ALREADY HOLDS A STORE ACT'S NAME IS WARNED IN THE STUDIO
 * (Graview HQ feature:f-refuse-shadowing-store-acts). Opened on an app that
 * declares its own `keep-link`, the studio's check and its check lens judge
 * it as a document's compile judges one the document already held: a
 * warning, so the app still opens and its other changes still apply. An act
 * the studio adds under such a name is still an error.
 */

const task = defineNode("task", { fields: z.object({ title: z.string().min(1) }), plural: "Tasks" });
const own = (name: string) =>
  defineMutation(name, {
    title: "Mine",
    creates: ["task"],
    input: z.object({ title: z.string().min(1) }),
    apply(ctx, args) {
      ctx.addNode({ id: ctx.freshId(args.title, "task"), kind: "task", title: args.title } as never);
    },
  });
const holding = defineApp({ name: "shadow", schema: createSchema([task]), mutations: [own(KEEP_LINK), own("add-task")] as never }) as GraviewApp<AnySchema>;
const plain = defineApp({ name: "plain", schema: createSchema([task]), mutations: [own("add-task")] as never }) as GraviewApp<AnySchema>;

const taken = (findings: readonly { readonly code: string; readonly severity: string }[]) => findings.filter((one) => one.code.endsWith("store-act-taken")).map((one) => one.severity);

describe("an app that already holds a store act's name, in the studio", () => {
  it("is warned by the studio's check, as the checked compile warns of a document that held it", () => {
    const studio = createStudio(holding);
    expect(taken(studio.check().findings)).toEqual(["warning"]);
    expect(studio.check().ok).toBe(true);
    // Said without the version it follows, the checker still refuses it.
    expect(taken(checkApp(holding).findings)).toEqual(["error"]);
  });

  it("is still refused where the studio adds an act under such a name", () => {
    const studio = createStudio(plain);
    studio.store.apply({ name: "add-act", args: { kind: "declared:task", label: KEEP_LINK, title: "Mine" } });
    expect(taken(studio.check().findings)).toEqual(["error"]);
  });

  it("is warned by the check lens, which says no error", () => {
    const studio = createStudio(holding);
    // Drawn as a place draws it, with only what the lens reads.
    const View = createStudioLens(holding).View as unknown as (props: { readonly fidelity: string; readonly mode: string }) => ReactElement | null;
    const views = createViews(studio.store.schema as never);
    const html = renderToStaticMarkup(
      <GraviewProvider store={studio.store as never} views={views} initialView={EMPTY_VIEW}>
        <View fidelity="glyph" mode="inline" />
      </GraviewProvider>,
    );
    expect(html).toContain('data-graview-check="ok"');
  });
});
