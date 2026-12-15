// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { ANY_APP, createSchema, defineNode, Store, type LinkedRecords, type LinkedSearch } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { LinkedPicker } from "../../src/linked-record.js";

/**
 * A PICKER FOR ANY RECORD IN ANY APP ASKS WHICH APP FIRST (Graview HQ
 * feature:f-any-record-reference). A relation to one app's kinds searches
 * that app; one to any record in any app has no app to search until the
 * person says which app's kind, `@nick/house/house` — and then what it
 * picks is the record named whole, `@nick/house/house:h1`, never `house:h1`.
 */
const shelf = defineNode("shelf", { fields: z.object({ name: z.string() }) });
const schema = createSchema([shelf]);

let host: HTMLDivElement;
afterEach(() => host?.remove());

const tick = () => new Promise((done) => setTimeout(done, 200));

describe("a picker for a relation to any record in any app", () => {
  it("asks nothing until the person names an app's kind, then searches there and picks the record named whole", async () => {
    const asked: LinkedSearch[] = [];
    const linkedRecords: LinkedRecords = {
      resolve: async () => null,
      find: async (search) => {
        asked.push(search);
        return [{ address: search.address, kind: search.kinds[0]!, id: "h1", label: "12 Elm Street", fields: {} }];
      },
    };
    const picked: unknown[] = [];
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const store = new Store({ schema });
    await act(async () =>
      root.render(
        <GraviewProvider store={store} views={createViews(schema)} initialView={EMPTY_VIEW} linkedRecords={linkedRecords}>
          <LinkedPicker relation={{ address: ANY_APP, kinds: [], cardinality: "one" }} value={undefined} label="Bookmark" onChange={(next) => picked.push(next)} />
        </GraviewProvider>,
      ),
    );
    await act(tick);
    expect(asked).toEqual([]);
    const where = host.querySelector<HTMLInputElement>("[data-graview-linked-in]")!;
    expect(where).not.toBeNull();
    const type = async (input: HTMLInputElement, value: string) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      await act(async () => {
        set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(tick);
    };
    await type(where, "not an app");
    expect(asked).toEqual([]);
    expect(host.textContent).toContain("That is not an app's kind");
    await type(where, "@nick/house/house");
    expect(asked.at(-1)).toMatchObject({ address: "@nick/house", kinds: ["house"] });
    const candidate = host.querySelector<HTMLButtonElement>("[data-graview-linked-candidate]")!;
    expect(candidate.getAttribute("data-graview-linked-candidate")).toBe("@nick/house/house:h1");
    await act(async () => candidate.click());
    expect(picked).toEqual(["@nick/house/house:h1"]);
    await act(async () => root.unmount());
  });
});
