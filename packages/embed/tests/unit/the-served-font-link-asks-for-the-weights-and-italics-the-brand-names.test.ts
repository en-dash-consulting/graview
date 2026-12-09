import { DARK, LIGHT } from "@graview/core";
import { describe, expect, it } from "vitest";
import { fontsLink } from "../../src/index.js";

/**
 * THE SERVED FONT LINK ASKS FOR THE WEIGHTS AND ITALICS THE BRAND NAMES
 * (HQ f-view-served-font-weights-and-frames). A face the brand lends its
 * views by its family alone was asked of the web-font service in 400–700
 * upright whatever it said, so a view drawn in its 300 or its italic got a
 * face the browser made up. Now each family is asked for the weights and
 * styles it is lent in; a stack's family, and a lent face that names no
 * weight, keep the four a page draws text in.
 */
const brand = (fonts: readonly Record<string, unknown>[], typography: Record<string, string> = {}) => ({ name: "Mill", typography, views: { fonts }, schemes: { dark: DARK, light: LIGHT } }) as never;
const query = (href: string | null) => decodeURIComponent(href!.replace("https://fonts.googleapis.com/css2?", "")).split("&");

describe("the served font link", () => {
  it("asks for the weight a face lent by its family alone names, beside upright 400, which keeps a family that lacks it from being refused whole", () => {
    expect(query(fontsLink(brand([{ family: "Merriweather", weight: 300 }])))).toEqual(["family=Merriweather:wght@300;400", "display=swap"]);
    expect(query(fontsLink(brand([{ family: "Lora", weight: "bold" }])))).toEqual(["family=Lora:wght@400;700", "display=swap"]);
  });

  it("asks for an italic face in italic, beside the family's upright weights, upright first", () => {
    const fonts = [{ family: "Lora" }, { family: "Lora", style: "italic" }, { family: "Lora", weight: 700, style: "italic" }];
    expect(query(fontsLink(brand(fonts)))).toEqual(["family=Lora:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700", "display=swap"]);
    expect(query(fontsLink(brand([{ family: "Lora", weight: 400 }, { family: "Lora", weight: 400, style: "italic" }])))).toEqual(["family=Lora:ital,wght@0,400;1,400", "display=swap"]);
    expect(query(fontsLink(brand([{ family: "Lora", weight: 300, style: "italic" }])))).toEqual(["family=Lora:ital,wght@0,400;1,300", "display=swap"]);
  });

  it("asks for a variable face's range as each weight in it, which the service leaves out one at a time where the family lacks it", () => {
    expect(query(fontsLink(brand([{ family: "Inter", weight: "300 700" }])))).toEqual(["family=Inter:wght@300;400;500;600;700", "display=swap"]);
    expect(query(fontsLink(brand([{ family: "Inter", weight: "350 650" }])))).toEqual(["family=Inter:wght@350;400;500;600;650", "display=swap"]);
  });

  it("keeps the four a page draws in for a stack's family, and adds what the views are lent in it", () => {
    const href = fontsLink(brand([{ family: "fraunces", weight: 900 }, { family: "Merriweather", style: "italic" }], { body: '"Fraunces", ui-serif' }));
    expect(query(href)).toEqual(["family=Fraunces:wght@400;500;600;700;900", "family=Merriweather:ital,wght@0,400;1,400;1,500;1,600;1,700", "display=swap"]);
  });

  it("asks a face that names no weight or style as before", () => {
    expect(query(fontsLink(brand([{ family: "Merriweather" }])))).toEqual(["family=Merriweather:wght@400;500;600;700", "display=swap"]);
  });
});
