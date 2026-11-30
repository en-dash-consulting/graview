import { describe, expect, it } from "vitest";
import { dragTo, framing, glide, pointUnder, project, turnAbout, vec, zoomAbout, type CameraState } from "@graview/graverse/camera";

/*
 * MOVING IS DIRECT (Graview HQ feature:f-graverse-page): a drag keeps the
 * grabbed app under the pointer, a zoom keeps the app under the pointer
 * where it is, a turn keeps the pressed app where it was, and with reduced
 * motion a glide is a cut.
 */

const VIEW = { width: 1440, height: 900 };
const CAMERA: CameraState = { target: vec(40, 0, -30), distance: 900, yaw: 0.25, pitch: 0.42, fov: 46 };
const APP = vec(120, 14, 60);

describe("the camera", () => {
  it("a 200 by 80 pixel drag moves the grabbed app 200 by 80", () => {
    const before = project(CAMERA, VIEW, APP);
    const moved = dragTo(CAMERA, VIEW, APP, before.x + 200, before.y + 80);
    const after = project(moved, VIEW, APP);
    expect(after.x - before.x).toBeCloseTo(200, 6);
    expect(after.y - before.y).toBeCloseTo(80, 6);
    // Only slid: it neither turned nor came nearer.
    expect(moved.distance).toBe(CAMERA.distance);
    expect(moved.yaw).toBe(CAMERA.yaw);
    expect(moved.pitch).toBe(CAMERA.pitch);
  });

  it("a drag grabbed off the app's middle keeps that point under the pointer", () => {
    const grabbed = pointUnder(CAMERA, VIEW, 300, 220, APP);
    const moved = dragTo(CAMERA, VIEW, grabbed, 900, 610);
    const after = project(moved, VIEW, grabbed);
    expect(after.x).toBeCloseTo(900, 6);
    expect(after.y).toBeCloseTo(610, 6);
  });

  it("a zoom leaves the app under the pointer within 2 pixels", () => {
    const at = project(CAMERA, VIEW, APP);
    // The pointer a few pixels off the app's middle, as a person's is: the app under it is what the zoom holds.
    const pointer = { x: at.x + 6, y: at.y - 4 };
    for (const factor of [0.5, 0.2, 1.8, 0.05]) {
      const zoomed = zoomAbout(CAMERA, APP, factor);
      const after = project(zoomed, VIEW, APP);
      expect(Math.hypot(after.x - at.x, after.y - at.y)).toBeLessThanOrEqual(2);
      expect(Math.hypot(after.x - pointer.x, after.y - pointer.y)).toBeLessThanOrEqual(Math.hypot(6, 4) + 2);
      expect(zoomed.distance).toBeCloseTo(Math.max(2, CAMERA.distance * factor), 6);
    }
  });

  it("a zoom over nothing keeps the point under the pointer where it is", () => {
    const anchor = pointUnder(CAMERA, VIEW, 1100, 200, CAMERA.target);
    const zoomed = zoomAbout(CAMERA, anchor, 0.3);
    const after = project(zoomed, VIEW, anchor);
    expect(after.x).toBeCloseTo(1100, 6);
    expect(after.y).toBeCloseTo(200, 6);
  });

  it("a turn leaves the pressed app where it was", () => {
    const at = project(CAMERA, VIEW, APP);
    for (const [yaw, pitch] of [
      [0.6, 0],
      [0, 0.3],
      [-1.2, -0.2],
      [2.5, 0.5],
    ] as const) {
      const turned = turnAbout(CAMERA, APP, yaw, pitch);
      const after = project(turned, VIEW, APP);
      expect(Math.hypot(after.x - at.x, after.y - at.y)).toBeLessThan(1e-6);
      expect(turned.yaw).toBeCloseTo(CAMERA.yaw + yaw, 9);
    }
  });

  it("a turn never looks from under the ground", () => {
    const turned = turnAbout(CAMERA, APP, 0, -5);
    expect(turned.pitch).toBeGreaterThan(0);
    // Held at the lowest pitch, the pressed app still stays put.
    const at = project(CAMERA, VIEW, APP);
    const after = project(turned, VIEW, APP);
    expect(Math.hypot(after.x - at.x, after.y - at.y)).toBeLessThan(1e-6);
  });

  it("with reduced motion, a click arrives without a glide", () => {
    const to: CameraState = { ...CAMERA, target: APP, distance: 120 };
    const cut = glide(CAMERA, to, { reducedMotion: true });
    expect(cut.ms).toBe(0);
    expect(cut.at(0)).toEqual(to);
    const moving = glide(CAMERA, to);
    expect(moving.ms).toBeGreaterThanOrEqual(500);
    expect(moving.ms).toBeLessThanOrEqual(1400);
    expect(moving.at(0).target).toEqual(CAMERA.target);
    expect(moving.at(moving.ms)).toEqual(expect.objectContaining({ target: APP }));
    expect(moving.at(moving.ms).distance).toBeCloseTo(120, 6);
  });
});

describe("the camera beside the page's panels", () => {
  const PANELED = { ...VIEW, inset: { top: 60, right: 340, bottom: 40, left: 340 } };
  const PHONE = { width: 390, height: 844, inset: { top: 56, right: 0, bottom: 480, left: 0 } };

  it("what the camera looks at stands in the middle of what the panels leave", () => {
    const at = project(CAMERA, PANELED, CAMERA.target);
    expect(at.x).toBeCloseTo(720, 6);
    expect(at.y).toBeCloseTo((60 + 860) / 2, 6);
    const phone = project(CAMERA, PHONE, CAMERA.target);
    expect(phone.y).toBeCloseTo((56 + 364) / 2, 6);
  });

  it("a drag, a zoom and a turn are as direct beside the panels", () => {
    const before = project(CAMERA, PHONE, APP);
    const moved = dragTo(CAMERA, PHONE, APP, before.x + 40, before.y - 30);
    const after = project(moved, PHONE, APP);
    expect(after.x - before.x).toBeCloseTo(40, 6);
    expect(after.y - before.y).toBeCloseTo(-30, 6);
    const zoomed = project(zoomAbout(CAMERA, APP, 0.3), PHONE, APP);
    expect(Math.hypot(zoomed.x - before.x, zoomed.y - before.y)).toBeLessThanOrEqual(2);
    const turned = project(turnAbout(CAMERA, APP, 0.7, 0.2), PHONE, APP);
    expect(Math.hypot(turned.x - before.x, turned.y - before.y)).toBeLessThan(1e-6);
  });

  it("a phone frames all of what it is shown, in the strip the sheet leaves", () => {
    const framed = framing(CAMERA, vec(0, 0, 0), 300, PHONE);
    for (const edge of [vec(300, 0, 0), vec(-300, 0, 0), vec(0, 0, 300), vec(0, 0, -300)]) {
      const seen = project(framed, PHONE, edge);
      expect(seen.x).toBeGreaterThanOrEqual(0);
      expect(seen.x).toBeLessThanOrEqual(390);
      expect(seen.y).toBeGreaterThanOrEqual(56);
      expect(seen.y).toBeLessThanOrEqual(364);
    }
  });
});
