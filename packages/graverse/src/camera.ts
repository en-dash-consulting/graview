/*
 * THE GRAVERSE'S CAMERA, AS ARITHMETIC (Graview HQ feature:f-graverse-page).
 *
 * Moving is direct: a drag keeps the grabbed point under the pointer, a
 * zoom keeps the point under the pointer where it is, and a turn keeps the
 * pressed point where it was. Each is an exact move of one camera, worked
 * out here with no drawing library, so the drawing (`./space`) and a test
 * read one camera, and what a test holds is what a person feels.
 *
 * The camera looks at `target` from `distance` away, turned `yaw` about the
 * vertical and raised `pitch` above the ground; up is always up. It is the
 * camera a perspective drawing makes with a vertical field of view `fov`
 * (degrees) and `lookAt(target)`.
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface CameraState {
  readonly target: Vec3;
  readonly distance: number;
  readonly yaw: number;
  readonly pitch: number;
  /** The vertical field of view, in degrees. */
  readonly fov: number;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
  /**
   * What the page's panels cover at each edge, in pixels: the picture is
   * centered in what is left, so what the camera looks at stands in the
   * middle of what a person can see, not under a panel.
   */
  readonly inset?: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
}

/** How far the middle of what is seen stands from the middle of the screen. */
function shiftOf(view: Viewport): { readonly x: number; readonly y: number } {
  const inset = view.inset;
  return inset ? { x: (inset.left - inset.right) / 2, y: (inset.top - inset.bottom) / 2 } : { x: 0, y: 0 };
}

/** A point on the screen, in CSS pixels from the top left, and how far in front of the camera it stands. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, k: number): Vec3 => vec(a.x * k, a.y * k, a.z * k);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));
const normal = (a: Vec3): Vec3 => {
  const n = length(a);
  return n === 0 ? vec(0, 0, 0) : scale(a, 1 / n);
};
const UP = vec(0, 1, 0);

/** How high a camera may look from: never under the ground, never quite straight down. */
export const PITCH_LOWEST = 0.06;
export const PITCH_HIGHEST = 1.5;
/** How near and how far a camera may stand from what it looks at. */
export const NEAREST = 2;

const clamp = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));

/** Where the camera stands. */
export function positionOf(camera: CameraState): Vec3 {
  const level = Math.cos(camera.pitch);
  return add(camera.target, vec(camera.distance * level * Math.sin(camera.yaw), camera.distance * Math.sin(camera.pitch), camera.distance * level * Math.cos(camera.yaw)));
}

/** The camera's own axes: where it looks, its right and its up. */
export function axesOf(camera: CameraState): { readonly forward: Vec3; readonly right: Vec3; readonly up: Vec3 } {
  const forward = normal(sub(camera.target, positionOf(camera)));
  const right = normal(cross(forward, UP));
  return { forward, right, up: cross(right, forward) };
}

/** Where a point in the world falls on the screen. A point behind the camera has a depth of zero or less. */
export function project(camera: CameraState, view: Viewport, point: Vec3): ScreenPoint {
  const { forward, right, up } = axesOf(camera);
  const from = sub(point, positionOf(camera));
  const depth = dot(from, forward);
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const aspect = view.width / view.height;
  const nx = dot(from, right) / (depth * half * aspect);
  const ny = dot(from, up) / (depth * half);
  const shift = shiftOf(view);
  return { x: ((nx + 1) / 2) * view.width + shift.x, y: ((1 - ny) / 2) * view.height + shift.y, depth };
}

/** The ray from the camera through a pixel of the screen. */
export function rayAt(camera: CameraState, view: Viewport, x: number, y: number): { readonly origin: Vec3; readonly direction: Vec3 } {
  const { forward, right, up } = axesOf(camera);
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const shift = shiftOf(view);
  const nx = ((x - shift.x) / view.width) * 2 - 1;
  const ny = 1 - ((y - shift.y) / view.height) * 2;
  return { origin: positionOf(camera), direction: normal(add(forward, add(scale(right, nx * half * (view.width / view.height)), scale(up, ny * half)))) };
}

/**
 * THE WORLD POINT UNDER A PIXEL, at the depth of `through`: on the plane
 * through it that faces the camera. What a drag grabs and a zoom keeps.
 */
export function pointUnder(camera: CameraState, view: Viewport, x: number, y: number, through: Vec3): Vec3 {
  const { forward } = axesOf(camera);
  const ray = rayAt(camera, view, x, y);
  const facing = dot(ray.direction, forward);
  if (facing <= 1e-9) return through;
  const t = dot(sub(through, ray.origin), forward) / facing;
  return add(ray.origin, scale(ray.direction, t));
}

/**
 * A DRAG: the camera moved so the grabbed point stands under the pointer.
 * The camera only slides; nothing turns or comes nearer.
 */
export function dragTo(camera: CameraState, view: Viewport, grabbed: Vec3, x: number, y: number): CameraState {
  const under = pointUnder(camera, view, x, y, grabbed);
  return { ...camera, target: add(camera.target, sub(grabbed, under)) };
}

/**
 * A ZOOM ABOUT A POINT: the camera comes nearer (`factor` under one) or goes
 * farther, along the line to `anchor`, so the anchor, and everything at its
 * depth, stays where it is on the screen.
 */
export function zoomAbout(camera: CameraState, anchor: Vec3, factor: number, farthest = Infinity): CameraState {
  const next = clamp(camera.distance * factor, NEAREST, farthest);
  const k = next / camera.distance;
  return { ...camera, target: add(anchor, scale(sub(camera.target, anchor), k)), distance: next };
}

/** Turns a vector about an axis through the origin (Rodrigues). */
function turnVector(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const k = normal(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/**
 * A TURN ABOUT A POINT: the view swings round `pivot` (`yaw` about the
 * vertical, `pitch` up or down), and the pivot stays where it was on the
 * screen. The pitch is held between the ground and straight down.
 */
export function turnAbout(camera: CameraState, pivot: Vec3, yaw: number, pitch: number): CameraState {
  const lifted = clamp(camera.pitch + pitch, PITCH_LOWEST, PITCH_HIGHEST) - camera.pitch;
  // The whole camera turns as one body about the pivot: where it stands and what it looks at.
  let offset = turnVector(sub(camera.target, pivot), UP, yaw);
  const yawed = camera.yaw + yaw;
  const right = vec(Math.cos(yawed), 0, -Math.sin(yawed));
  offset = turnVector(offset, right, -lifted);
  return { ...camera, target: add(pivot, offset), yaw: yawed, pitch: camera.pitch + lifted };
}

/** The camera's offset for three's `setViewOffset`: the picture moved so its middle is the middle of what is seen. */
export function viewOffset(view: Viewport): { readonly x: number; readonly y: number } {
  const shift = shiftOf(view);
  return { x: -shift.x, y: -shift.y };
}

/**
 * A camera that frames a ball of `radius` about `center`, from the same
 * direction, in what the panels leave of the screen: narrower of its
 * width and height, so a phone sees all of it too.
 */
export function framing(camera: CameraState, center: Vec3, radius: number, view?: Viewport): CameraState {
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const inset = view?.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const seenHigh = view ? Math.max(1, view.height - inset.top - inset.bottom) / view.height : 1;
  const seenWide = view ? Math.max(1, view.width - inset.left - inset.right) / view.height : 1;
  const half = tan * Math.min(seenHigh, seenWide);
  return { ...camera, target: center, distance: Math.max(NEAREST, (radius / half) * 1.15) };
}

/**
 * A GLIDE from one camera to another: farther or deeper takes a little
 * longer, never long. With reduced motion it is a cut: no time at all, and
 * the first frame is the last.
 */
export interface Glide {
  readonly ms: number;
  at(elapsedMs: number): CameraState;
}

export function glide(from: CameraState, to: CameraState, options: { readonly reducedMotion?: boolean } = {}): Glide {
  if (options.reducedMotion) return { ms: 0, at: () => to };
  const across = distance(from.target, to.target) / Math.max(from.distance, to.distance, 1e-6);
  const deeper = Math.abs(Math.log(to.distance / from.distance));
  const ms = Math.round(clamp(500 + Math.log10(1 + across) * 550 + deeper * 100, 500, 1400));
  // Yaw goes the short way round.
  let turn = (to.yaw - from.yaw) % (Math.PI * 2);
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  return {
    ms,
    at(elapsed) {
      const k = clamp(elapsed / ms, 0, 1);
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      return {
        target: add(from.target, scale(sub(to.target, from.target), e)),
        // Distance moves by ratio, so a long dive feels even.
        distance: from.distance * Math.pow(to.distance / from.distance, e),
        yaw: from.yaw + turn * e,
        pitch: from.pitch + (to.pitch - from.pitch) * e,
        fov: from.fov + (to.fov - from.fov) * e,
      };
    },
  };
}
