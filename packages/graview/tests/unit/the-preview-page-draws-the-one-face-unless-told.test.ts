import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * `graview preview` is the first app a stranger meets (graview.dev's
 * start prompt runs it), and it drew the routed face, with the old Scene
 * and Pages switch, unless its address said `?graview-one-face=1`, while
 * every embed has drawn the one face since 0.2.17. The page now asks the
 * embed for the one face unless the address says `?graview-one-face=0`,
 * as a host says `sceneUnderPages: false` (HQ
 * feature:f-preview-draws-the-one-face).
 */
type Face = { sceneUnderPages: boolean; panel?: number; hostTop?: number };
const { faceAsked, FACE_PARAMS } = (await import(new URL("../../preview/face.js", import.meta.url).href)) as {
  faceAsked: (params: URLSearchParams) => Face;
  FACE_PARAMS: readonly string[];
};
const asked = (search: string): Face => faceAsked(new URLSearchParams(search));

describe("the face the preview page asks for", () => {
  it("is the one face when the address says nothing", () => {
    expect(asked("")).toEqual({ sceneUnderPages: true });
    expect(asked("?status=open")).toEqual({ sceneUnderPages: true });
  });

  it("is the one face when the address still says =1", () => {
    expect(asked("?graview-one-face=1")).toEqual({ sceneUnderPages: true });
  });

  it("is the routed face under ?graview-one-face=0, with no panel or strip", () => {
    expect(asked("?graview-one-face=0")).toEqual({ sceneUnderPages: false });
    expect(asked("?graview-one-face=0&graview-one-face-panel=0.6&graview-host-top=48")).toEqual({ sceneUnderPages: false });
  });

  it("hands on the desk's panel and the host's strip the address says, without =1", () => {
    expect(asked("?graview-one-face-panel=0.6")).toEqual({ sceneUnderPages: true, panel: 0.6 });
    expect(asked("?graview-host-top=48")).toEqual({ sceneUnderPages: true, hostTop: 48 });
    expect(asked("?graview-one-face-panel=wide")).toEqual({ sceneUnderPages: true });
  });

  it("names every word it reads, so the page takes them all off the address", () => {
    expect([...FACE_PARAMS].sort()).toEqual(["graview-host-top", "graview-one-face", "graview-one-face-panel"]);
  });

  it("is what the page mounts with", () => {
    const page = readFileSync(new URL("../../preview/page.js", import.meta.url), "utf8");
    expect(page).toContain("faceAsked(opening.searchParams)");
    expect(page).toMatch(/mount\(root, \{[\s\S]*\.\.\.face,[\s\S]*\}\);/);
    expect(page).not.toContain(": { sceneUnderPages: false }");
  });
});
