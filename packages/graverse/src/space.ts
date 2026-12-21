import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  FogExp2,
  Group,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  QuadraticBezierCurve3,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import type { AppAddress, AppCloud } from "@graview/hub/runtime";
import { add, distance, dragTo, framing, glide, pointUnder, positionOf, project, rayAt, scale, turnAbout, vec, viewOffset, zoomAbout, type CameraState, type Glide, type Vec3, type Viewport } from "./camera.js";
import { labelsFor, type Label } from "./labels.js";
import { between, brightnessOf, kindPlaces, mostRecentSpace, recordPlaces, type PlacedApp, type PlacedKind, type PlacedSpace, type UniverseLayout } from "./layout.js";
import { connectionsLitBy, type Connection } from "./lines.js";
import type { Chosen, Space, SpaceHost } from "./space-host.js";

/*
 * THE GRAVERSE, DRAWN (Graview HQ feature:f-graverse-page). The page's
 * `./space` entry, the only module that imports `three`, fetched by the page
 * after it is up and only where WebGL is there.
 *
 * Spaces are faint grounds that firm up when pointed at or chosen. An app far
 * away is one point of light, as bright as it is recent. Come near and its
 * records arrive, asked of the app live as this seat (its cloud), and gather
 * into its kinds where the app's own city map puts them; the point of light
 * gives way to them, one object becoming the other, never a cut. Links
 * inside an app are drawn only when near; lanes between apps only for what
 * they share. Every move is the camera's arithmetic (`./camera`): a drag
 * keeps the grabbed point under the pointer, a zoom keeps the point under
 * the pointer, a turn keeps the pressed point, a choice glides, and any
 * input stops a glide.
 *
 * It opens on what it is first handed (what this browser kept, or the
 * host's first answer) and comes in from everything to the space changed
 * most lately, one glide of the same camera (none with reduced motion),
 * where that space's apps are named and the records of those changed most
 * lately already stand, the newest brightest. As more of the universe is
 * described, what it drew slides to its new place (`relayout`): the same
 * lights throughout, never drawn again from nothing.
 *
 * A line between two apps is drawn only for a reason the page was handed
 * (`./lines`), lit with its two ends marked while one of its apps is
 * pointed at or chosen, while the line itself is, or while the index lights
 * it; pointed at, it says why, and chosen, the page says it whole and
 * offers each app and a comparison (Graview HQ feature:f-graverse-legible).
 */

const WARM = new Color(1, 0.84, 0.52);
/** How long a layout takes to become the next. */
const MORPH_MS = 700;
/** How far a point may be from a segment, on the screen: the distance from (x, y) to the segment from a to b. */
function toSegment(x: number, y: number, a: { readonly x: number; readonly y: number }, b: { readonly x: number; readonly y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = dx === 0 && dy === 0 ? 0 : clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}
/** How many of the apps of the space the page opens on are asked for their records as it opens: those changed most lately. */
const LANDING_ASKS = 8;
const clamp = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));
const v3 = (p: Vec3) => new Vector3(p.x, p.y, p.z);

function disc(stops: readonly (readonly [number, number])[]): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, alpha] of stops) r.addColorStop(at, `rgba(255,255,255,${alpha})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function ringTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.strokeStyle = "#fff";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(32, 32, 25, 0, Math.PI * 2);
  g.stroke();
  return new CanvasTexture(canvas);
}

function circle(radius: number, segments = 128): BufferGeometry {
  const points: Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    points.push(new Vector3(Math.cos(t) * radius, 0, Math.sin(t) * radius));
  }
  return new BufferGeometry().setFromPoints(points);
}

interface AppDrawn {
  placed: PlacedApp;
  readonly hue: number;
  readonly core: Sprite;
  readonly coreColor: Color;
  readonly haze: Sprite;
  /** An app that cannot be read now: a dashed ring, drawn at the radius it was made for and scaled from there. */
  readonly ring?: { readonly loop: LineLoop; readonly radius: number };
  /** When it was added to a drawing already up: it comes in, rather than appearing. */
  readonly born: number;
  cloud?: {
    readonly source: AppCloud;
    readonly kinds: readonly PlacedKind[];
    /** Each record's place from the app's middle, for the radius the app had when its records came. */
    readonly at: readonly Vec3[];
    readonly radius: number;
    readonly group: Group;
    readonly points: Points;
    readonly base: Float32Array;
    readonly links?: LineSegments;
    readonly born: number;
    readonly size: number;
  };
}

/** A line between two apps, drawn for its reasons. */
interface Lane {
  readonly line: Connection;
  readonly object: Line;
  /** Where it runs, in the world, as last placed. */
  points: Vector3[];
}

interface Picked {
  readonly at: Vec3;
  readonly space: string;
  readonly app?: AppAddress;
  /** A record of the app's cloud, by its index there. */
  readonly point?: number;
  /** A line between two apps, by its key. */
  readonly line?: string;
}

export function mountSpace(stage: HTMLElement, host: SpaceHost): Space | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  const first = host.view();
  /** Where everything stands now: the layout handed, or one becoming the next (`relayout`). */
  let layout: UniverseLayout = first.layout;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", "Every app, drawn as points of light. Arrow keys move, plus and minus zoom, Q and E turn, Enter opens what is chosen. The list holds the same apps.");
  stage.append(canvas);
  const labelsLayer = document.createElement("div");
  labelsLayer.className = "gv-labels";
  labelsLayer.setAttribute("aria-hidden", "true");
  stage.append(labelsLayer);
  const tip = document.createElement("div");
  tip.className = "gv-tip";
  tip.hidden = true;
  stage.append(tip);

  const scene = new Scene();
  // Depth said by fog, measured from where the camera looks: what it looks at is clear at any distance, what lies far behind fades.
  const fog = new FogExp2(0x070910, 0.32 / Math.max(layout.extent, 200));
  scene.fog = fog;
  const camera3 = new PerspectiveCamera(46, 1, 1, 200_000);
  const POINT = disc([
    [0, 1],
    [0.22, 0.9],
    [0.5, 0.18],
    [1, 0],
  ]);
  const HAZE = disc([
    [0, 0.5],
    [0.4, 0.18],
    [1, 0],
  ]);
  const RING = ringTexture();

  /* ── the camera ───────────────────────────────────────────────────── */

  type Inset = NonNullable<Viewport["inset"]>;
  const size = () => ({ width: stage.clientWidth || window.innerWidth, height: stage.clientHeight || window.innerHeight });
  /** What the panels cover now, eased toward what they will cover, so the picture slides aside rather than jumps. */
  let inset: Inset = host.inset();
  const view = (): Viewport => ({ ...size(), inset });
  /** The view once the panels have settled: what a glide aims for. */
  const settled = (): Viewport => ({ ...size(), inset: host.inset() });
  const base: CameraState = { target: layout.center, distance: 1000, yaw: 0.32, pitch: 0.78, fov: 46 };
  const homeOf = (): CameraState => framing(base, layout.center, layout.extent, settled());
  let home = homeOf();
  /** Where the page opens: the space changed most lately, framed as choosing it frames it. */
  let landed = mostRecentSpace(layout);
  const landing: CameraState = landed ? framing(base, landed.at, landed.radius * 1.05, settled()) : home;
  /** Whether a person has moved the camera themselves: until they have, a new layout is followed to where the page opens. */
  let touched = false;
  let cam: CameraState = host.reducedMotion() ? { ...landing } : { ...home };
  let gliding: { readonly glide: Glide; readonly started: number } | null = host.reducedMotion() || !landed ? null : { glide: glide(home, landing), started: performance.now() };
  const farthest = () => home.distance * 2.5;

  /* ── spaces ───────────────────────────────────────────────────────── */

  /** Each space's hue, by its place among the spaces first drawn (by name); one that comes later takes the next, so none changes color. */
  const hues = new Map(layout.spaces.map((space, i) => [space.space, (i * 0.618034 + 0.58) % 1]));
  const hueOf = (space: string): number => hues.get(space) ?? hues.set(space, (hues.size * 0.618034 + 0.58) % 1).get(space)!;
  // One ring and one floor of radius one, scaled to each space: a space that grows is the same ground, larger.
  const UNIT_RING = circle(1);
  const UNIT_FLOOR = new CircleGeometry(1, 96);
  /**
   * What a thing taken away held on the GPU is given back: its materials,
   * and each geometry of its own (a sprite's quad, the unit ring and floor
   * and the textures are shared, and stay).
   */
  const SHARED = new Set<unknown>([UNIT_RING, UNIT_FLOOR]);
  const disposeObject = (object: { traverse(each: (one: unknown) => void): void }): void =>
    object.traverse((one) => {
      const held = one as { isSprite?: boolean; geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
      if (held.geometry && !held.isSprite && !SHARED.has(held.geometry)) held.geometry.dispose();
      for (const material of Array.isArray(held.material) ? held.material : held.material ? [held.material] : []) material.dispose();
    });
  const grounds = new Map<string, { space: PlacedSpace; readonly group: Group; readonly ring: LineLoop; readonly floor: Mesh }>();
  function addGround(space: PlacedSpace): void {
    const group = new Group();
    const ring = new LineLoop(UNIT_RING, new LineBasicMaterial({ color: 0xaab8dc, transparent: true, opacity: 0.1, depthWrite: false }));
    const floor = new Mesh(UNIT_FLOOR, new MeshBasicMaterial({ color: 0x8fa3d8, transparent: true, opacity: 0.012, depthWrite: false, side: DoubleSide }));
    floor.rotation.x = -Math.PI / 2;
    group.add(ring, floor);
    scene.add(group);
    grounds.set(space.space, { space, group, ring, floor });
  }
  for (const space of layout.spaces) addGround(space);

  /* ── apps ─────────────────────────────────────────────────────────── */

  const apps = new Map<AppAddress, AppDrawn>();
  function addApp(placed: PlacedApp, born: number): void {
    const hue = hueOf(placed.space);
    const coreColor = new Color().setHSL(hue, 0.5, 0.82);
    const core = new Sprite(new SpriteMaterial({ map: POINT, color: coreColor.clone(), transparent: true, depthWrite: false, sizeAttenuation: false, blending: AdditiveBlending }));
    const haze = new Sprite(new SpriteMaterial({ map: HAZE, color: new Color().setHSL(hue, 0.55, 0.6), transparent: true, opacity: 0.12, depthWrite: false, blending: AdditiveBlending }));
    scene.add(haze, core);
    let ring: AppDrawn["ring"];
    if (!placed.readable) {
      const loop = new LineLoop(circle(placed.radius * 0.55, 48), new LineDashedMaterial({ color: 0x9aa8cc, dashSize: 4, gapSize: 5, transparent: true, opacity: 0.5 }));
      loop.computeLineDistances();
      scene.add(loop);
      ring = { loop, radius: placed.radius };
    }
    apps.set(placed.address, { placed, hue, core, coreColor, haze, born, ...(ring ? { ring } : {}) });
  }
  function removeApp(address: AppAddress): void {
    const drawn = apps.get(address);
    if (!drawn) return;
    scene.remove(drawn.core, drawn.haze);
    disposeObject(drawn.core);
    disposeObject(drawn.haze);
    if (drawn.ring) {
      scene.remove(drawn.ring.loop);
      disposeObject(drawn.ring.loop);
    }
    if (drawn.cloud) {
      scene.remove(drawn.cloud.group);
      disposeObject(drawn.cloud.group);
    }
    const ring = endRings.get(address);
    if (ring) {
      scene.remove(ring);
      disposeObject(ring);
      endRings.delete(address);
    }
    apps.delete(address);
  }
  for (const placed of layout.apps) addApp(placed, -Infinity);

  /** Every drawn thing stood where the layout says now: grounds, apps, their records, the lines between them. */
  function place(): void {
    for (const space of layout.spaces) {
      const ground = grounds.get(space.space);
      if (!ground) continue;
      ground.space = space;
      ground.group.position.copy(v3(space.at));
      ground.group.scale.setScalar(space.radius);
    }
    for (const placed of layout.apps) {
      const drawn = apps.get(placed.address);
      if (!drawn) continue;
      drawn.placed = placed;
      drawn.core.position.copy(v3(placed.at));
      drawn.haze.position.copy(v3(placed.at));
      drawn.haze.scale.setScalar(placed.radius * 2.6);
      if (drawn.ring) {
        drawn.ring.loop.position.copy(v3(placed.at));
        drawn.ring.loop.scale.setScalar(placed.radius / drawn.ring.radius);
      }
      if (drawn.cloud) {
        drawn.cloud.group.position.copy(v3(placed.at));
        drawn.cloud.group.scale.setScalar(placed.radius / drawn.cloud.radius);
      }
    }
    placeLanes();
    markedFor = "";
  }

  /* ── lines: only for a reason the page was handed ─────────────────── */

  const lanes = new Map<string, Lane>();
  let lanesFor: readonly Connection[] | null = null;
  /** The curve a line runs along between its two apps: lifted in the middle, so it reads as a bridge over the ground. */
  const curveOf = (a: PlacedApp, b: PlacedApp): Vector3[] => {
    const from = v3(a.at);
    const to = v3(b.at);
    const lift = from.distanceTo(to) * 0.18;
    return new QuadraticBezierCurve3(from, from.clone().lerp(to, 0.5).setY(lift * 2), to).getPoints(60);
  };
  /** The lines made again for the lines the page has now: one for each, none for a pair it gives no reason. */
  function makeLanes(lines: readonly Connection[]): void {
    for (const lane of lanes.values()) {
      scene.remove(lane.object);
      disposeObject(lane.object);
    }
    lanes.clear();
    lanesFor = lines;
    for (const line of lines) {
      if (line.reasons.length === 0 || !apps.has(line.a) || !apps.has(line.b) || line.a === line.b) continue;
      const object = new Line(new BufferGeometry(), new LineDashedMaterial({ color: 0xe2bd78, dashSize: 9, gapSize: 9, transparent: true, opacity: 0.55 }));
      object.visible = false;
      scene.add(object);
      lanes.set(line.key, { line, object, points: [] });
    }
    placeLanes();
  }
  function placeLanes(): void {
    for (const lane of lanes.values()) {
      const A = apps.get(lane.line.a);
      const B = apps.get(lane.line.b);
      if (!A || !B) continue;
      lane.points = curveOf(A.placed, B.placed);
      lane.object.geometry.dispose();
      lane.object.geometry = new BufferGeometry().setFromPoints(lane.points);
      lane.object.computeLineDistances();
    }
  }
  // Rings that mark a shown line's two ends, one kept per app.
  const endRings = new Map<AppAddress, Sprite>();
  const endRing = (address: AppAddress): Sprite => {
    let ring = endRings.get(address);
    if (!ring) {
      ring = new Sprite(new SpriteMaterial({ map: RING, color: 0xe2bd78, transparent: true, depthTest: false, sizeAttenuation: false }));
      ring.scale.setScalar(0.036);
      scene.add(ring);
      endRings.set(address, ring);
    }
    return ring;
  };

  /* ── a record chosen: its ring and its links ──────────────────────── */

  const marked = new Group();
  scene.add(marked);
  let markedFor = "";
  makeLanes(first.lines);
  place();

  function drawCloud(drawn: AppDrawn, source: AppCloud): void {
    const kinds = kindPlaces(host.view().description.apps.find((one) => one.app.address === drawn.placed.address) ?? { app: { address: drawn.placed.address, name: "", url: "", space: drawn.placed.space } }, source, drawn.placed.radius);
    const at = recordPlaces(drawn.placed.address, source, kinds);
    const n = at.length;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const kindColors = source.kinds.map((_, i) => new Color().setHSL((drawn.hue + (source.kinds.length === 1 ? 0 : (i / (source.kinds.length - 1) - 0.5) * 0.16) + 1) % 1, 0.6, i % 2 ? 0.74 : 0.62));
    // A record is as bright as it is recent, as an app is: what changed lately stands out among what did not.
    const today = host.view().today ?? new Date().toISOString();
    const dated = source.points.some((point) => point.at);
    // From the app's middle, in a group that stands there: an app that moves or grows carries its records with it.
    at.forEach((p, i) => {
      positions.set([p.x, p.y, p.z], i * 3);
      const c = kindColors[source.points[i]!.k] ?? new Color(0.7, 0.75, 0.9);
      const lit = dated ? 0.35 + 0.65 * brightnessOf(source.points[i]!.at, today) : 1;
      colors.set([c.r * lit, c.g * lit, c.b * lit], i * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("color", new BufferAttribute(colors.slice(), 3));
    const size = clamp(drawn.placed.radius * 0.13, 4, 11);
    const points = new Points(geometry, new PointsMaterial({ size, map: POINT, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
    const group = new Group();
    group.position.copy(v3(drawn.placed.at));
    group.add(points);
    scene.add(group);
    let links: LineSegments | undefined;
    const pairs: number[] = [];
    source.points.forEach((point, i) => {
      for (const j of point.to) if (j > i) pairs.push(i, j);
    });
    if (pairs.length > 0) {
      const lp = new Float32Array(pairs.length * 3);
      pairs.forEach((index, k) => lp.set(positions.subarray(index * 3, index * 3 + 3), k * 3));
      const lg = new BufferGeometry();
      lg.setAttribute("position", new BufferAttribute(lp, 3));
      links = new LineSegments(lg, new LineBasicMaterial({ color: new Color().setHSL(drawn.hue, 0.5, 0.75), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
      group.add(links);
    }
    drawn.cloud = { source, kinds, at, radius: drawn.placed.radius, group, points, base: colors, ...(links ? { links } : {}), born: performance.now(), size };
  }

  /** Where a record of an app's cloud stands in the world. */
  const recordAt = (drawn: AppDrawn, index: number): Vec3 => add(drawn.placed.at, scale(drawn.cloud!.at[index]!, drawn.placed.radius / drawn.cloud!.radius));

  /* ── picking, in the camera's own arithmetic ──────────────────────── */

  function pick(x: number, y: number): Picked | null {
    const v = view();
    const eye = positionOf(cam);
    let best: { picked: Picked; by: number } | null = null;
    // Records first, in an app near enough to read them.
    for (const drawn of apps.values()) {
      if (!drawn.cloud || distance(eye, drawn.placed.at) / drawn.placed.radius > 8) continue;
      drawn.cloud.at.forEach((_, i) => {
        const at = recordAt(drawn, i);
        const seen = project(cam, v, at);
        if (seen.depth <= 0) return;
        const by = Math.hypot(seen.x - x, seen.y - y);
        if (by < 9 && (!best || by < best.by)) best = { picked: { at, space: drawn.placed.space, app: drawn.placed.address, point: i }, by };
      });
    }
    if (best) return (best as { picked: Picked }).picked;
    const half = Math.tan((cam.fov * Math.PI) / 360);
    for (const drawn of apps.values()) {
      const seen = project(cam, v, drawn.placed.at);
      if (seen.depth <= 0) continue;
      const reach = Math.max(14, (drawn.placed.radius / (seen.depth * half)) * (v.height / 2) * 0.9);
      const by = Math.hypot(seen.x - x, seen.y - y);
      if (by < reach && (!best || by < best.by)) best = { picked: { at: drawn.placed.at, space: drawn.placed.space, app: drawn.placed.address }, by };
    }
    if (best) return (best as { picked: Picked }).picked;
    // A line that is showing, within a few pixels of where it runs.
    for (const lane of lanes.values()) {
      if (!lane.object.visible) continue;
      let previous: { x: number; y: number } | null = null;
      for (const point of lane.points) {
        const seen = project(cam, v, { x: point.x, y: point.y, z: point.z });
        if (seen.depth <= 0) {
          previous = null;
          continue;
        }
        if (previous) {
          const by = toSegment(x, y, previous, seen);
          if (by < 7 && (!best || by < best.by)) {
            const middle = lane.points[Math.floor(lane.points.length / 2)]!;
            best = { picked: { at: { x: middle.x, y: middle.y, z: middle.z }, space: "", line: lane.line.key }, by };
          }
        }
        previous = seen;
      }
    }
    if (best) return (best as { picked: Picked }).picked;
    // A label under the pointer: what it names.
    const box = canvas.getBoundingClientRect();
    for (const [key, node] of [...shown].reverse()) {
      const r = node.getBoundingClientRect();
      if (x + box.left < r.left || x + box.left > r.right || y + box.top < r.top || y + box.top > r.bottom) continue;
      const label = lastLabels.find((one) => one.key === key);
      if (!label) continue;
      if (label.line) return { at: cam.target, space: "", line: label.line };
      const drawn = label.app ? apps.get(label.app) : undefined;
      if (drawn && key.startsWith("record:") && drawn.cloud) {
        const index = drawn.cloud.source.points.findIndex((point) => `record:${drawn.placed.address}#${point.id}` === key);
        if (index !== -1) return { at: recordAt(drawn, index), space: label.space, app: drawn.placed.address, point: index };
      }
      if (drawn) return { at: drawn.placed.at, space: label.space, app: drawn.placed.address };
      const space = layout.spaces.find((one) => one.space === label.space);
      if (space) return { at: space.at, space: space.space };
    }
    // The ground of a space, where the ray from the pointer meets it.
    const ray = rayAt(cam, v, x, y);
    if (Math.abs(ray.direction.y) > 1e-9) {
      const t = -ray.origin.y / ray.direction.y;
      if (t > 0) {
        const at = vec(ray.origin.x + ray.direction.x * t, 0, ray.origin.z + ray.direction.z * t);
        const space = layout.spaces.find((one) => distance(one.at, at) <= one.radius);
        if (space) return { at, space: space.space };
      }
    }
    return null;
  }

  /* ── where a choice is framed ─────────────────────────────────────── */

  function goalFor(chosen: Chosen): CameraState {
    // A line: both its apps in view.
    const lane = chosen.line ? lanes.get(chosen.line) : undefined;
    const [A, B] = lane ? [apps.get(lane.line.a), apps.get(lane.line.b)] : [];
    if (A && B) {
      const middle = scale(add(A.placed.at, B.placed.at), 0.5);
      return framing(cam, middle, distance(A.placed.at, B.placed.at) / 2 + Math.max(A.placed.radius, B.placed.radius) * 1.3, settled());
    }
    const drawn = chosen.app ? apps.get(chosen.app) : undefined;
    if (drawn && chosen.record && drawn.cloud) {
      const index = drawn.cloud.source.points.findIndex((point) => point.id === chosen.record!.id);
      if (index !== -1) return { ...cam, target: recordAt(drawn, index), distance: Math.max(24, drawn.placed.radius * 0.7) };
    }
    if (drawn) return framing(cam, drawn.placed.at, drawn.placed.radius * (drawn.cloud ? 0.95 : 1.3), settled());
    const space = layout.spaces.find((one) => one.space === chosen.space);
    if (space) return framing(cam, space.at, space.radius * 1.05, settled());
    home = homeOf();
    return { ...home, yaw: cam.yaw, pitch: home.pitch };
  }

  function frame(chosen: Chosen): void {
    const goal = goalFor(chosen);
    gliding = { glide: glide(cam, goal, { reducedMotion: host.reducedMotion() }), started: performance.now() };
    wake();
  }

  const halt = () => {
    gliding = null;
  };

  /* ── input ────────────────────────────────────────────────────────── */

  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; grab: Vec3; turn: boolean; moved: number; button: number; pinch?: { span: number; anchor: Vec3 } } | null = null;
  let pointed: Picked | null = null;
  let mouse: { x: number; y: number } | null = null;

  const local = (event: { clientX: number; clientY: number }) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => {
    halt();
    touched = true;
    const at = local(event);
    pointers.set(event.pointerId, at);
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      drag = { x: middle.x, y: middle.y, grab: pointUnder(cam, view(), middle.x, middle.y, cam.target), turn: false, moved: 99, button: 0, pinch: { span: Math.hypot(a.x - b.x, a.y - b.y), anchor: pointUnder(cam, view(), middle.x, middle.y, cam.target) } };
      return;
    }
    const picked = pick(at.x, at.y);
    drag = { x: at.x, y: at.y, // The pressed pixel itself, at the depth of what it pressed: a drag holds that point, and a turn swings about it.
      grab: pointUnder(cam, view(), at.x, at.y, picked?.at ?? cam.target), turn: event.button !== 0 || event.altKey || event.shiftKey, moved: 0, button: event.button };
  });
  canvas.addEventListener("pointermove", (event) => {
    const at = local(event);
    mouse = at;
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, at);
    if (!drag) {
      wake();
      return;
    }
    if (drag.pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      if (span > 0) cam = zoomAbout(cam, drag.pinch.anchor, drag.pinch.span / span, farthest());
      drag.pinch = { span, anchor: drag.pinch.anchor };
      wake();
      return;
    }
    const dx = at.x - drag.x;
    const dy = at.y - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < 5) return;
    if (drag.turn) {
      cam = turnAbout(cam, drag.grab, -dx * 0.0052, dy * 0.0052);
      drag.x = at.x;
      drag.y = at.y;
    } else cam = dragTo(cam, view(), drag.grab, at.x, at.y);
    wake();
  });
  const release = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    // One finger lifted from a pinch: the other carries on as a fresh drag from where it is, never a jump.
    if (pointers.size === 1 && drag?.pinch) {
      const [left] = [...pointers.values()] as [{ x: number; y: number }];
      drag = { x: left.x, y: left.y, grab: pointUnder(cam, view(), left.x, left.y, drag.pinch.anchor), turn: false, moved: 99, button: 0 };
      return;
    }
    const was = drag;
    if (pointers.size > 0) return;
    drag = null;
    if (!was || was.moved >= 5 || was.button !== 0 || event.type === "pointercancel") return;
    const at = local(event);
    const picked = pick(at.x, at.y);
    if (!picked) return;
    const now = host.view().chosen;
    // A line: chosen, and said whole beside the drawing.
    if (picked.line) {
      host.choose({ line: picked.line });
      frame(host.view().chosen);
      return;
    }
    if (picked.app && picked.point !== undefined) {
      const drawn = apps.get(picked.app)!;
      const record = host.recordOf(picked.app, drawn.cloud!.source.points[picked.point]!);
      if (!record) return;
      // A record chosen again opens.
      if (now.record?.id === record.id && now.app === picked.app) return host.open(record.url);
      host.choose({ space: picked.space, app: picked.app, record });
      frame(host.view().chosen);
      return;
    }
    if (picked.app) {
      const app = host.view().description.apps.find((one) => one.app.address === picked.app);
      // An app chosen again is entered: its own page, through the hub.
      if (now.app === picked.app && !now.record && app && (app.state === "ready" || app.state === "seed-only")) return host.open(app.app.url);
      host.choose({ space: picked.space, app: picked.app });
      frame(host.view().chosen);
      return;
    }
    host.choose({ space: picked.space });
    frame(host.view().chosen);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    mouse = null;
    wake();
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      halt();
      touched = true;
      const at = local(event);
      const dy = clamp(event.deltaY * (event.ctrlKey ? 4 : 1) * (event.deltaMode === 1 ? 32 : 1), -240, 240);
      // The app under the pointer is held where it is; over nothing, the point under the pointer is.
      const anchor = pick(at.x, at.y)?.at ?? pointUnder(cam, view(), at.x, at.y, cam.target);
      cam = zoomAbout(cam, anchor, Math.exp(dy * 0.0021), farthest());
      wake();
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const step = cam.distance * 0.08;
    const forward = vec(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    const right = vec(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const move = (by: Vec3) => {
      halt();
      touched = true;
      cam = { ...cam, target: add(cam.target, by) };
      wake();
    };
    const key = event.key.toLowerCase();
    if (key === "arrowup" || key === "w") move({ x: forward.x * step, y: 0, z: forward.z * step });
    else if (key === "arrowdown" || key === "s") move({ x: -forward.x * step, y: 0, z: -forward.z * step });
    else if (key === "arrowleft" || key === "a") move({ x: -right.x * step, y: 0, z: -right.z * step });
    else if (key === "arrowright" || key === "d") move({ x: right.x * step, y: 0, z: right.z * step });
    else if (key === "+" || key === "=") {
      halt();
      cam = zoomAbout(cam, cam.target, 0.8, farthest());
      wake();
    } else if (key === "-" || key === "_") {
      halt();
      cam = zoomAbout(cam, cam.target, 1.25, farthest());
      wake();
    } else if (key === "q" || key === "e") {
      halt();
      cam = turnAbout(cam, cam.target, key === "q" ? 0.12 : -0.12, 0);
      wake();
    } else if (key === "enter") {
      const now = host.view();
      const app = now.description.apps.find((one) => one.app.address === now.chosen.app);
      if (now.chosen.record) host.open(now.chosen.record.url);
      else if (app && (app.state === "ready" || app.state === "seed-only")) host.open(app.app.url);
      else return;
    } else return;
    event.preventDefault();
  });

  /* ── labels ───────────────────────────────────────────────────────── */

  const shown = new Map<string, HTMLDivElement>();
  let lastLabels: Label[] = [];
  /*
   * HOW WIDE A LABEL IS DRAWN, measured once for each wording in a twin
   * nobody sees, so no name is placed over another by a guess.
   */
  const ruler = document.createElement("div");
  ruler.className = "gv-lb";
  ruler.style.visibility = "hidden";
  labelsLayer.append(ruler);
  const widths = new Map<string, number>();
  const measure = (label: Label): number | undefined => {
    const html = `${escapeText(label.text)}${label.sub ? `<small>${escapeText(label.sub)}</small>` : ""}`;
    const key = `${label.kind}${label.side ?? ""}\n${html}`;
    let width = widths.get(key);
    if (width === undefined) {
      ruler.className = `gv-lb ${label.kind}${label.side === "left" ? " left" : ""}`;
      ruler.innerHTML = html;
      width = ruler.offsetWidth;
      if (widths.size > 2000) widths.clear();
      widths.set(key, width);
    }
    // Where layout is not measured (a page drawn before its style), the letters' estimate stands.
    return width > 0 ? width : undefined;
  };
  /** The lines showing now, and which of them are asked to say why (pointed at, chosen or lit). */
  let showing: { readonly lane: Lane; readonly asked: boolean }[] = [];
  function placeLabels(): void {
    const state = host.view();
    const v = view();
    const kinds = new Map<AppAddress, readonly PlacedKind[]>();
    for (const [address, drawn] of apps) if (drawn.cloud) kinds.set(address, drawn.cloud.kinds);
    // A line's ends are named while it is asked about, or while so few show that naming them crowds nothing.
    const named = showing.filter((one) => one.asked || showing.length <= 3);
    const labels: (Label | (Omit<Label, "kind"> & { kind: "record"; hit?: boolean; url?: string }))[] = labelsFor(layout, cam, v, {
      selected: { ...(state.chosen.space ? { space: state.chosen.space } : {}), ...(state.chosen.app ? { app: state.chosen.app } : {}) },
      matches: state.matches,
      ...(state.names ? { names: state.names } : {}),
      ...(state.today ? { today: state.today } : {}),
      ...(pointed?.app || pointed?.space ? { pointed: { ...(pointed.space ? { space: pointed.space } : {}), ...(pointed.app ? { app: pointed.app } : {}) } } : {}),
      kinds,
      ends: [...new Set(named.flatMap((one) => [one.lane.line.a, one.lane.line.b]))],
      lines: named.flatMap(({ lane, asked }) => {
        /*
         * Said where the line can be seen: its reason at the middle of what
         * shows of it, and an end that is off the screen named where the
         * line leaves it, so what it joins is never a guess.
         */
        const inset = v.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
        const inView = (p: { x: number; y: number; depth: number }) => p.depth > 0 && p.x >= inset.left + 12 && p.x <= v.width - inset.right - 12 && p.y >= inset.top + 12 && p.y <= v.height - inset.bottom - 12;
        const seen = lane.points.map((point) => project(cam, v, { x: point.x, y: point.y, z: point.z }));
        const shown = seen.flatMap((point, i) => (inView(point) ? [i] : []));
        if (shown.length === 0) return [];
        const mid = Math.floor(shown.length / 2);
        const middle = seen[shown[mid]!]!;
        // Other places on the line, nearest its middle first: where its reason goes when the middle is not clear.
        const along = shown
          .map((index, i) => ({ index, by: Math.abs(i - mid) }))
          .filter(({ by }) => by > 0)
          .sort((p, q) => p.by - q.by)
          .map(({ index }) => ({ x: seen[index]!.x, y: seen[index]!.y }));
        const space = apps.get(lane.line.a)?.placed.space ?? "";
        const out: { key: string; line: string; text: string; space: string; x: number; y: number; asked: boolean; along: { x: number; y: number }[] }[] = [{ key: lane.line.key, line: lane.line.key, text: lane.line.reasons[0]!.short, space, x: middle.x, y: middle.y - 12, asked: true, along }];
        for (const [end, at] of [
          [lane.line.a, shown[0]!],
          [lane.line.b, shown.at(-1)!],
        ] as const) {
          const drawn = apps.get(end);
          if (!drawn || inView(project(cam, v, drawn.placed.at))) continue;
          const edge = seen[at]!;
          // Inward from where the line leaves the screen, when the edge itself is not clear.
          const inward = (end === lane.line.a ? shown.slice(1, 8) : shown.slice(-8, -1).reverse()).map((index) => ({ x: seen[index]!.x, y: seen[index]!.y + 12 }));
          out.push({ key: `${lane.line.key}#${end}`, line: lane.line.key, text: `to ${state.names?.get(end) ?? drawn.placed.name}`, space, x: edge.x, y: edge.y + 12, asked: true, along: inward });
        }
        return out.map((one) => ({ ...one, asked: asked || one.asked }));
      }),
      measure,
    });
    // Inside the chosen app: its matches named where they stand, and the chosen record with what it links.
    const drawn = state.chosen.app ? apps.get(state.chosen.app) : undefined;
    if (drawn?.cloud) {
      const names = new Set<number>();
      const hits = state.hits.get(drawn.placed.address) ?? [];
      if (state.matches) {
        const ids = new Set(hits.map((hit) => hit.id));
        drawn.cloud.source.points.forEach((point, i) => ids.has(point.id) && names.size < 18 && names.add(i));
      }
      const index = state.chosen.record ? drawn.cloud.source.points.findIndex((point) => point.id === state.chosen.record!.id) : -1;
      if (index !== -1) {
        names.add(index);
        for (const j of drawn.cloud.source.points[index]!.to.slice(0, 12)) names.add(j);
        drawn.cloud.source.points.forEach((point, i) => point.to.includes(index) && names.size < 26 && names.add(i));
      }
      for (const i of names) {
        const seen = project(cam, v, recordAt(drawn, i));
        if (seen.depth <= 0) continue;
        const point = drawn.cloud.source.points[i]!;
        labels.push({ key: `record:${drawn.placed.address}#${point.id}`, kind: "record", text: point.label, space: drawn.placed.space, app: drawn.placed.address, x: seen.x + 10, y: seen.y, ...(state.matches && hits.some((hit) => hit.id === point.id) ? { hit: true } : {}) });
      }
    }
    lastLabels = labels as Label[];
    const keep = new Set<string>();
    for (const label of labels) {
      keep.add(label.key);
      let node = shown.get(label.key);
      if (!node) {
        // Words, not controls: a press on one is the canvas's, which reads what it names (`pick`), so a label never stands over another app's light.
        node = document.createElement("div");
        labelsLayer.append(node);
        shown.set(label.key, node);
      }
      const html = `${escapeText(label.text)}${label.sub ? `<small>${escapeText(label.sub)}</small>` : ""}`;
      if (node.dataset["html"] !== html) {
        node.innerHTML = html;
        node.dataset["html"] = html;
      }
      const record = label.kind === ("record" as Label["kind"]);
      if (label.kind === "line") node.dataset["line"] = (label as Label).line ?? "";
      node.className = `gv-lb ${label.kind}${label.found ? " found" : ""}${record && (label as { hit?: boolean }).hit ? " hit" : ""}${label.side === "left" ? " left" : ""}${(label.app && pointed?.app === label.app) || (label.kind === "space" && pointed?.space === label.space && !pointed.app) ? " on" : ""}`;
      node.dataset["label"] = label.kind;
      node.dataset["space"] = label.space;
      if (label.app) node.dataset["app"] = label.app;
      node.style.transform =
        label.kind === "space" || label.kind === "kind" || label.kind === "line"
          ? `translate(${label.x}px, ${label.y}px) translate(-50%, -50%)`
          : label.side === "left"
            ? `translate(${label.x - 8}px, ${label.y}px) translate(-100%, -50%)`
            : `translate(${label.x + 8}px, ${label.y}px) translateY(-50%)`;
    }
    for (const [key, node] of shown) {
      if (keep.has(key)) continue;
      node.remove();
      shown.delete(key);
    }
  }

  /* ── each frame ───────────────────────────────────────────────────── */

  let awake = false;
  let raf = 0;
  let destroyed = false;
  let fading = 0;
  function wake(): void {
    if (awake || destroyed) return;
    awake = true;
    raf = requestAnimationFrame(tick);
  }

  function resize(): void {
    const v = view();
    home = homeOf();
    renderer.setSize(v.width, v.height, false);
    camera3.aspect = v.width / v.height;
    camera3.updateProjectionMatrix();
    wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  let last = 0;
  /** The apps asked for their records on this approach. */
  const approached = new Set<AppAddress>();
  /** The picture still sliding aside for a panel. */
  let sliding = false;
  function tick(now: number): void {
    awake = false;
    if (destroyed) return;
    let again = false;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    // The panels' cover, eased: the picture slides aside as a panel opens, the same picture throughout.
    const goal = host.inset();
    const ease = host.reducedMotion() ? 1 : 1 - Math.exp(-dt * 12);
    const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
    if (!near(goal.top, inset.top) || !near(goal.right, inset.right) || !near(goal.bottom, inset.bottom) || !near(goal.left, inset.left)) {
      inset = { top: inset.top + (goal.top - inset.top) * ease, right: inset.right + (goal.right - inset.right) * ease, bottom: inset.bottom + (goal.bottom - inset.bottom) * ease, left: inset.left + (goal.left - inset.left) * ease };
      again = true;
      sliding = true;
    } else {
      inset = goal;
      sliding = false;
    }
    if (gliding) {
      cam = gliding.glide.at(now - gliding.started);
      if (now - gliding.started >= gliding.glide.ms) gliding = null;
      else again = true;
    }
    // A layout becoming the next: everything slides, eased, from where it stood to where it goes.
    if (morph) {
      const t = clamp((now - morph.started) / MORPH_MS, 0, 1);
      layout = between(morph.from, morph.to, 1 - (1 - t) ** 3);
      place();
      if (t >= 1) morph = null;
      else again = true;
    }
    const state = host.view();
    if (state.lines !== lanesFor) makeLanes(state.lines);
    const eye = positionOf(cam);
    fog.density = 0.42 / Math.max(cam.distance * 2.2, 1);
    camera3.fov = cam.fov;
    {
      const v = view();
      const offset = viewOffset(v);
      camera3.setViewOffset(v.width, v.height, offset.x, offset.y, v.width, v.height);
    }
    camera3.position.copy(v3(eye));
    camera3.up.set(0, 1, 0);
    camera3.lookAt(v3(cam.target));
    camera3.updateMatrixWorld();

    if (!drag && mouse) {
      const was = pointed;
      pointed = pick(mouse.x, mouse.y);
      canvas.style.cursor = pointed ? "pointer" : "grab";
      const record = pointed?.app && pointed.point !== undefined ? apps.get(pointed.app)?.cloud?.source.points[pointed.point] : undefined;
      // A line pointed at says every reason it is drawn, and what a press does.
      const line = pointed?.line ? lanes.get(pointed.line)?.line : undefined;
      tip.hidden = !record && !line;
      if (record || line) {
        tip.textContent = record ? record.label : `${line!.said} Click to see both.`;
        tip.style.transform = `translate(${mouse.x + 14}px, ${mouse.y + 14}px)`;
      }
      if (was?.app !== pointed?.app || was?.space !== pointed?.space || was?.line !== pointed?.line) again = true;
    } else if (!mouse && pointed) {
      pointed = null;
      tip.hidden = true;
    }

    const searching = state.matches !== null;
    const height = view().height;
    for (const [address, drawn] of apps) {
      const near = distance(eye, drawn.placed.at) / drawn.placed.radius;
      const found = state.matches?.get(address) ?? 0;
      const dim = searching && found === 0;
      const cloud = state.clouds.get(address);
      // The camera came near: the app's records are asked for, live, as this seat.
      // Asked once each approach: one refused or slow is asked again when the camera has gone and come back.
      if (near > 12) approached.delete(address);
      else if (drawn.placed.readable && near < 9 && !approached.has(address) && (cloud === undefined || (typeof cloud === "object" && "refused" in cloud))) {
        approached.add(address);
        host.ask(address);
      }
      if (cloud && typeof cloud === "object" && "points" in cloud && !drawn.cloud) drawCloud(drawn, cloud);
      const chosen = state.chosen.app === address;
      // One object becoming another: the point of light gives way to the records as they arrive and as the camera nears.
      const arrived = drawn.cloud ? clamp((now - drawn.cloud.born) / 600, 0, 1) : 0;
      if (arrived < 1 && drawn.cloud) {
        again = true;
        fading = now;
      }
      // The records show as the app's ground grows big enough on the screen to tell them apart: from a radius of about 24 pixels, whole from 72.
      const onScreen = height / 2 / (Math.max(near, 1e-6) * Math.tan((cam.fov * Math.PI) / 360));
      const recordsShow = drawn.cloud ? arrived * clamp((onScreen - 24) / 48, 0, 1) : 0;
      const coreMaterial = drawn.core.material;
      coreMaterial.color.copy(searching && found > 0 ? WARM : drawn.coreColor);
      // An app added to a drawing already up comes in over a moment, where it stands.
      const coming = clamp((now - drawn.born) / 600, 0, 1);
      if (coming < 1) again = true;
      coreMaterial.opacity = (drawn.placed.readable ? 0.4 + 0.6 * drawn.placed.brightness : 0.25) * (dim ? 0.15 : 1) * (1 - recordsShow * 0.85) * coming;
      const coreSize = (0.02 + 0.008 * Math.log10(1 + drawn.placed.records)) * (searching && found > 0 ? 1.3 + Math.log10(1 + found) * 0.3 : 1) * (chosen ? 1.25 : 1);
      drawn.core.scale.setScalar(coreSize);
      drawn.haze.material.opacity = 0.12 * drawn.placed.brightness * (dim ? 0.25 : 1) * (1 - recordsShow * 0.6);
      if (drawn.cloud) {
        const material = drawn.cloud.points.material as PointsMaterial;
        material.opacity = recordsShow * (dim ? 0.25 : 1);
        material.size = drawn.cloud.size * clamp(near / 1.8, 0.35, 1);
        drawn.cloud.points.visible = material.opacity > 0.01;
        // While searching, the matches are lit and the rest are dimmed, in place.
        const colors = drawn.cloud.points.geometry.getAttribute("color") as BufferAttribute;
        const hits = searching ? new Set((state.hits.get(address) ?? []).map((hit) => hit.id)) : null;
        const key = hits ? [...hits].join("\n") : "";
        if (drawn.cloud.points.userData["lit"] !== key) {
          drawn.cloud.points.userData["lit"] = key;
          drawn.cloud.source.points.forEach((point, i) => {
            if (!hits) colors.setXYZ(i, drawn.cloud!.base[i * 3]!, drawn.cloud!.base[i * 3 + 1]!, drawn.cloud!.base[i * 3 + 2]!);
            else if (hits.has(point.id)) colors.setXYZ(i, WARM.r, WARM.g, WARM.b);
            else colors.setXYZ(i, drawn.cloud!.base[i * 3]! * 0.12, drawn.cloud!.base[i * 3 + 1]! * 0.12, drawn.cloud!.base[i * 3 + 2]! * 0.12);
          });
          colors.needsUpdate = true;
        }
        if (drawn.cloud.links) {
          (drawn.cloud.links.material as LineBasicMaterial).opacity = recordsShow * clamp((5 - near) / 3, 0, 1) * (searching ? 0.04 : 0.16);
          drawn.cloud.links.visible = (drawn.cloud.links.material as LineBasicMaterial).opacity > 0.005;
        }
      }
    }
    for (const { space, ring, floor } of grounds.values()) {
      const active = (state.chosen.space === space.space && !state.chosen.app) || (pointed?.space === space.space && !pointed.app);
      (ring.material as LineBasicMaterial).opacity = (active ? 0.42 : 0.1) * (searching ? 0.5 : 1);
      (floor.material as MeshBasicMaterial).opacity = active ? 0.04 : 0.012;
    }
    // A line shows while one of its apps is pointed at or chosen, while it is, or while the index lights it; its two ends are marked.
    const litLines = new Set(connectionsLitBy([...lanes.values()].map((lane) => lane.line), state.lit ?? []).map((line) => line.key));
    const marks = new Set<AppAddress>();
    showing = [];
    for (const lane of lanes.values()) {
      const involved = (address: AppAddress | undefined) => address === lane.line.a || address === lane.line.b;
      const asked = state.chosen.line === lane.line.key || pointed?.line === lane.line.key || litLines.has(lane.line.key);
      const shows = !searching && (asked || involved(state.chosen.app) || involved(pointed?.app));
      lane.object.visible = shows;
      (lane.object.material as LineDashedMaterial).opacity = asked ? 0.9 : 0.55;
      if (!shows) continue;
      showing.push({ lane, asked });
      marks.add(lane.line.a);
      marks.add(lane.line.b);
    }
    for (const [address, ring] of endRings) ring.visible = marks.has(address);
    for (const address of marks) {
      const drawn = apps.get(address);
      if (drawn) endRing(address).position.copy(v3(drawn.placed.at));
    }
    // The chosen record: a ring, and lines to what it links.
    const drawn = state.chosen.app ? apps.get(state.chosen.app) : undefined;
    const recordKey = drawn?.cloud && state.chosen.record ? `${drawn.placed.address}#${state.chosen.record.id}` : "";
    if (recordKey !== markedFor) {
      markedFor = recordKey;
      for (const child of [...marked.children]) {
        marked.remove(child);
        disposeObject(child);
      }
      if (drawn?.cloud && state.chosen.record) {
        const index = drawn.cloud.source.points.findIndex((point) => point.id === state.chosen.record!.id);
        if (index !== -1) {
          const at = v3(recordAt(drawn, index));
          const ring = new Sprite(new SpriteMaterial({ map: RING, color: 0xffffff, transparent: true, depthTest: false, sizeAttenuation: false }));
          ring.scale.setScalar(0.032);
          ring.position.copy(at);
          marked.add(ring);
          const linked = [...new Set([...drawn.cloud.source.points[index]!.to, ...drawn.cloud.source.points.flatMap((point, i) => (point.to.includes(index) ? [i] : []))])];
          if (linked.length > 0) {
            const lines = linked.slice(0, 400).flatMap((j) => [at, v3(recordAt(drawn, j))]);
            marked.add(new LineSegments(new BufferGeometry().setFromPoints(lines), new LineBasicMaterial({ color: 0xdfe6ff, transparent: true, opacity: 0.6, depthTest: false })));
          }
        }
      }
    }

    renderer.render(scene, camera3);
    placeLabels();
    published = cam;
    if (again || gliding || now - fading < 700) wake();
  }

  /** A layout becoming the next, while it does. */
  let morph: { readonly from: UniverseLayout; readonly to: UniverseLayout; readonly started: number } | null = null;
  let relayouts = 0;

  /**
   * THE UNIVERSE LAID OUT AGAIN: an app or a space no longer in it is taken
   * away, a new one comes in where it stands, and everything else slides
   * from where it stood to its new place, the same lights throughout (at
   * once with reduced motion). Until a person moves the camera themselves,
   * it follows to where the page opens, or to what is chosen.
   */
  function relayout(next: UniverseLayout): void {
    relayouts++;
    const from = layout;
    const now = performance.now();
    for (const address of [...apps.keys()]) if (!next.apps.some((one) => one.address === address)) removeApp(address);
    for (const [name, ground] of [...grounds]) {
      if (next.spaces.some((one) => one.space === name)) continue;
      scene.remove(ground.group);
      disposeObject(ground.group);
      grounds.delete(name);
    }
    for (const space of next.spaces) if (!grounds.has(space.space)) addGround(space);
    for (const placed of next.apps) if (!apps.has(placed.address)) addApp(placed, now);
    morph = host.reducedMotion() ? null : { from, to: next, started: now };
    layout = morph ? between(from, next, 0) : next;
    place();
    makeLanes(host.view().lines);
    landed = mostRecentSpace(next);
    if (!touched) {
      // Aimed at where things will stand once they have moved, and glided to over the same moment.
      const chosen = host.view().chosen;
      const app = chosen.app ? next.apps.find((one) => one.address === chosen.app) : undefined;
      const space = chosen.space ? next.spaces.find((one) => one.space === chosen.space) : undefined;
      home = framing(base, next.center, next.extent, settled());
      const goal = app
        ? framing(cam, app.at, app.radius * 1.3, settled())
        : space
          ? framing(cam, space.at, space.radius * 1.05, settled())
          : landed
            ? framing(base, landed.at, landed.radius * 1.05, settled())
            : home;
      gliding = { glide: glide(cam, goal, { reducedMotion: host.reducedMotion() }), started: now };
    }
    wake();
  }

  let published: CameraState = cam;
  const debug = {
    camera: () => published,
    project: (address: AppAddress) => {
      const drawn = apps.get(address);
      return drawn ? project(cam, view(), drawn.placed.at) : null;
    },
    labels: () => lastLabels.map((label) => ({ kind: label.kind, text: label.text, sub: label.sub ?? null, space: label.space, app: label.app ?? null })),
    /** Whether the picture is still moving on its own: a glide, or sliding aside for a panel. */
    gliding: () => gliding !== null || sliding,
    /** What a press at a point of the screen would choose. */
    pick: (x: number, y: number) => {
      const picked = pick(x, y);
      return picked ? { space: picked.space, app: picked.app ?? null, point: picked.point ?? null } : null;
    },
    /** Where what the camera looks at stands on the screen: the middle of what the panels leave. */
    middle: () => project(cam, view(), cam.target),
    /** The space the page opened on, and where its middle stands on the screen. */
    landed: () => (landed ? { space: landed.space, at: project(cam, view(), landed.at) } : null),
    /** How many times the drawing was handed a new layout and slid to it. */
    relayouts: () => relayouts,
    /** Every line drawn, with its reasons: none is drawn without one. */
    lines: () => [...lanes.values()].map((lane) => ({ key: lane.line.key, a: lane.line.a, b: lane.line.b, reasons: lane.line.reasons.map((reason) => reason.said), shown: lane.object.visible })),
    /** The lines showing now: each with whether both its ends are marked, and where its middle stands on the screen. */
    showing: () =>
      showing.map(({ lane, asked }) => {
        const middle = lane.points[Math.floor(lane.points.length / 2)]!;
        return {
          key: lane.line.key,
          asked,
          marked: [lane.line.a, lane.line.b].every((address) => endRings.get(address)?.visible === true),
          a: project(cam, view(), apps.get(lane.line.a)!.placed.at),
          b: project(cam, view(), apps.get(lane.line.b)!.placed.at),
          middle: project(cam, view(), { x: middle.x, y: middle.y, z: middle.z }),
        };
      }),
    /** The apps whose records are showing now, and how many of each. */
    stirring: () =>
      [...apps.values()].flatMap((drawn) => (drawn.cloud && drawn.cloud.points.visible && (drawn.cloud.points.material as PointsMaterial).opacity > 0.2 ? [{ app: drawn.placed.address, records: drawn.cloud.source.points.length }] : [])),
  };
  (window as unknown as { __graverse?: unknown }).__graverse = debug;

  resize();
  // Come into the space changed most lately: its apps changed last are asked for their records at once, so they stand there as it arrives.
  const opened = landed;
  if (opened) {
    const recent = layout.apps.filter((one) => one.space === opened.space && one.readable).sort((a, b) => (b.changed ?? "").localeCompare(a.changed ?? "") || a.address.localeCompare(b.address));
    for (const one of recent.slice(0, LANDING_ASKS)) host.ask(one.address);
  }
  wake();

  return {
    changed: () => wake(),
    frame,
    relayout,
    camera: () => cam,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.dispose();
      canvas.remove();
      labelsLayer.remove();
      tip.remove();
    },
  };
}

function escapeText(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
