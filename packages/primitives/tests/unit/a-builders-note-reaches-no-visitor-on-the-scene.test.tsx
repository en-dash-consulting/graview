// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { bindSchema, createSchema, defineNode, Store, type Principal } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { Begin, fetchInspector, Inspector, registerDefaultViews } from "../../src/index.js";

/*
 * A BUILDER'S NOTE REACHES NO VISITOR ON THE SCENE EITHER. An act no role
 * can take — "no role can" — is the declaration's own gap: the Inspector's
 * struck acts and the first screen's way in say it to whoever may change
 * the app, and never to a visitor; nor does a struck act name a visitor
 * the roles that could take it.
 */

beforeAll(() => fetchInspector());

const zone = defineNode("zone", { fields: z.object({ label: z.string() }), plural: "Zones" });
const schema = createSchema([zone]);
const { defineMutation } = bindSchema(schema);
const stakeOut = defineMutation("stake-out", {
  title: "Stake out some ground",
  creates: ["zone"],
  input: z.object({ label: z.string() }),
  apply: (ctx, args) => void ctx.addNode({ id: ctx.freshId(args.label, "zone"), kind: "zone", label: args.label } as never),
});
const rename = defineMutation("rename-zone", {
  title: "Rename the zone",
  subject: { kinds: ["zone"], arg: "zoneId" },
  input: z.object({ zoneId: z.string(), label: z.string() }),
  apply: () => undefined,
});
/** Nobody is given the acts: the gap a builder is told of. */
const gapped = (nodes: readonly unknown[] = []) =>
  new Store({ schema, mutations: [stakeOut, rename], policy: { roles: ["keeper"], grants: [{ roles: ["keeper"], mutations: [] }] }, snapshot: { nodes: nodes as never, edges: [] } });
/** The keeper renames; a visitor may not. */
const kept = () =>
  new Store({ schema, mutations: [stakeOut, rename], policy: { roles: ["keeper"], grants: [{ roles: ["keeper"], mutations: ["rename-zone"] }] }, snapshot: { nodes: [{ id: "lawn", kind: "zone", label: "Back Lawn" }] as never, edges: [] } });
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };

const inspect = (store: Store<typeof schema>, principal: Principal) =>
  renderToStaticMarkup(
    <GraviewProvider store={store} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, focusId: "lawn" }} initialSelection={["lawn"]} principal={principal}>
      <Inspector />
    </GraviewProvider>,
  );

let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(() => host.remove());

describe("a builder's note on the scene", () => {
  it("the Inspector says no visitor an act no role can take", () => {
    const html = inspect(gapped([{ id: "lawn", kind: "zone", label: "Back Lawn" }]), visitor);
    expect(html).toContain('data-testid="inspector-strip"');
    expect(html).not.toMatch(/no role can/);
  });

  it("the Inspector names a visitor no role that could take a struck act, in its mark or its words, and names it to a member", () => {
    const html = inspect(kept(), visitor);
    expect(html).not.toContain('data-withheld="keeper"');
    expect(html).toContain('data-withheld="members"');
    // Nor in the words beside it.
    expect(html).not.toMatch(/keeper/);
    expect(html).toContain("only the app&#x27;s members may");
    expect(inspect(kept(), { kind: "human", id: "lee", roles: [], linkVisitor: true })).not.toMatch(/keeper/);
    const member = inspect(kept(), { kind: "human", id: "m", roles: [] });
    expect(member).toContain('data-withheld="keeper"');
    expect(member).toContain("a keeper can");
  });

  it("the first screen's way in says no visitor an act no role can take", async () => {
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <GraviewProvider store={gapped()} views={registerDefaultViews(schema, createViews(schema))} initialView={EMPTY_VIEW} principal={visitor}>
          <Begin />
        </GraviewProvider>,
      );
    });
    expect(host.textContent).toContain("Zones");
    expect(host.textContent).not.toMatch(/no role can/);
    await act(async () => root.unmount());
  });

});
