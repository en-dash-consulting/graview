import type { Box, Point } from "./one-place-geometry.js";

/*
 * WHERE EVERYTHING AT THE CITY STANDS, CLEAR OF EVERYTHING ELSE
 * (Graview HQ feature:f-one-face-city-reads-clean).
 *
 * On a rich app — eleven kinds, three hundred records, ten views — the
 * City read badly: a view's board stood on a district's name, the page's
 * own shrunk board stood on a district, and most districts said no name at
 * all, because the Scene's names are a fixed size on the screen and the
 * City is fitted further out than the Scene lays them out for. So the one
 * face places the City's words itself, in one pass, in the picture's own
 * pixels as the camera has it at rest:
 *
 * - each district's NAME first, under its front corner where that ground
 *   is clear, else on its own ground — always said, never on another
 *   district's ground or another name;
 * - the board of the page being read on its building, its post as long as
 *   it takes to stand clear of every name and every other district;
 * - the views of one kind beside that kind's district, the nearest clear
 *   place to the room under its name, never nearer another district;
 * - the views of no one kind on the plaza at the city's back edge.
 *
 * Nothing placed stands on anything placed before it, nor on a district's
 * ground or buildings (a board), nor on what the caller keeps clear (the
 * page beside the city, what stands at the foot). Where nothing is clear —
 * a phone's City can run out of room — the place that covers least is
 * taken, and the camera's fit takes in all of it.
 */

/** One board to stand: what it is about decides where. */
export interface SignAsked {
  readonly key: string;
  /** The one kind it is a view of, by whose district it stands; null for the plaza. */
  readonly kind: string | null;
  /** The building it stands on: the page of one record. */
  readonly building?: Box | null;
  /** Stood before the others of no building: beside a page, a view before a kind's own list. */
  readonly first?: boolean;
}

export interface SignsAsked {
  /** Each district's ground, its box (the diamond inside it is its ground). */
  readonly tiles: ReadonlyMap<string, Box>;
  readonly buildings: readonly Box[];
  /** Each district's name, as wide and tall as it is drawn, in the picture's pixels; a district with none says none. */
  readonly names: ReadonlyMap<string, { readonly width: number; readonly height: number }>;
  readonly signs: readonly SignAsked[];
  /** A board's card, and the post it stands on at the least. */
  readonly board: { readonly width: number; readonly height: number; readonly post: number; readonly gap: number };
  /** What nothing stands on. */
  readonly reserved?: readonly Box[];
  /** Words the picture draws itself (a district's "+n"): no name touches them, as none touches another name. */
  readonly words?: readonly Box[];
  /** What the camera can show: past it is covered, as far as it reaches past. */
  readonly bounds?: Box;
  /** A board with no clear place by its district stands nowhere, rather than smaller than can be read or over something (a phone). */
  readonly dropCovered?: boolean;
  /** Whether a board may be drawn a little smaller to stand on its own district: not where its words would drop below reading. */
  readonly shrink?: boolean;
  /** The narrowest a board may be drawn (`boardLeast`, where a small window's words are still read): a board is drawn as small as this, or half its size, before it stands nowhere. */
  readonly least?: number;
  /** How many half-boards up over its district a board may stand: a small window's City, which pans, takes them higher. */
  readonly reach?: number;
  /** Whether the views of no one kind stand on the plaza: not beside a page, where the plaza is behind the city. */
  readonly plaza?: boolean;
  /** Whether the districts' names stand before the boards, which then keep clear of them (beside a page): else after, in the room the boards leave. */
  readonly namesFirst?: boolean;
  /** How far from its district a name may stand, edge to edge: past it, none (beside a page). */
  readonly nameReach?: number;
  /**
   * Whether every view's board that stands is owed its place before a name
   * placed again for a district that had none (a desk beside a page): on a
   * small window, where no board is owed, a district's name comes first.
   */
  readonly viewsOwed?: boolean;
  /**
   * WHAT ALREADY STANDS, KEPT WHERE IT STANDS (a pan let go of: Graview HQ
   * feature:f-one-face-pan-stops-still). A pan moves the camera, not the
   * city, so every board and name it carried stays where the last frame
   * drew it; only a board or a name with no place yet — a district the pan
   * brought into sight — is placed, round them.
   */
  readonly held?: {
    readonly feet: ReadonlyMap<string, Point>;
    readonly posts: ReadonlyMap<string, number>;
    readonly scales: ReadonlyMap<string, number>;
    readonly names: ReadonlyMap<string, Box>;
  };
}

export interface SignsPlaced {
  /** Each board's foot: the middle of its card's lower edge, where its post meets it. */
  readonly feet: ReadonlyMap<string, Point>;
  /** Each board's post, from its foot down to the ground or the roof it stands on. */
  readonly posts: ReadonlyMap<string, number>;
  /** A board drawn smaller than the rest to stand by its own district where the room there is short: its share of their size. */
  readonly scales: ReadonlyMap<string, number>;
  /** Each district's name, where it stands. */
  readonly names: ReadonlyMap<string, Box>;
  /** Everything placed and every district: what the City's camera fits. */
  readonly whole: Box | null;
}

const overlap = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const grow = (box: Box, by: number): Box => ({ x: box.x - by, y: box.y - by, width: box.width + 2 * by, height: box.height + 2 * by });
/** How far a board stands clear of a district's "+n", in pixels. */
const WORDS_CLEAR = 4;
/** What a pixel of that margin weighs: never as much as one pixel a board stands on, which callers count as covered. */
const WORDS_CLEAR_WEIGHT = 1e-3;

/** How far into a district's diamond a box reaches: above 1 is clear of it; the least of `|dx|/half-width + |dy|/half-height` over the box. */
export function diamondReach(box: Box, tile: Box): number {
  const cx = tile.x + tile.width / 2;
  const cy = tile.y + tile.height / 2;
  const nearest = (from: number, to: number, at: number) => Math.max(from, Math.min(to, at));
  const dx = Math.abs(nearest(box.x, box.x + box.width, cx) - cx) / Math.max(1, tile.width / 2);
  const dy = Math.abs(nearest(box.y, box.y + box.height, cy) - cy) / Math.max(1, tile.height / 2);
  return dx + dy;
}

/**
 * FROM A BOX TO A DISTRICT'S GROUND, its diamond, in pixels: none where
 * they meet. The corners of a district's box are street, not its ground: a
 * name standing at one stood half a plot from the district it named
 * (Graview HQ feature:f-one-face-home-nearby-reads-at-size).
 */
export function groundGap(box: Box, tile: Box): number {
  const c = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 };
  const ground: Point[] = [{ x: c.x, y: tile.y }, { x: tile.x + tile.width, y: c.y }, { x: c.x, y: tile.y + tile.height }, { x: tile.x, y: c.y }];
  const corners: Point[] = [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y }, { x: box.x + box.width, y: box.y + box.height }, { x: box.x, y: box.y + box.height }];
  const onGround = (p: Point) => Math.abs(p.x - c.x) / Math.max(1e-6, tile.width / 2) + Math.abs(p.y - c.y) / Math.max(1e-6, tile.height / 2) <= 1;
  const inBox = (p: Point) => p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;
  const toSegment = (p: Point, a: Point, b: Point) => {
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length));
    return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
  };
  const cross = (a: Point, b: Point, p: Point, q: Point) => {
    const side = (u: Point, v: Point, w: Point) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
    return side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0;
  };
  if (corners.some(onGround) || ground.some(inBox)) return 0;
  let least = Infinity;
  for (let i = 0; i < 4; i++) {
    const a = ground[i]!;
    const b = ground[(i + 1) % 4]!;
    const p = corners[i]!;
    const q = corners[(i + 1) % 4]!;
    for (let j = 0; j < 4; j++) if (cross(a, b, corners[j]!, corners[(j + 1) % 4]!)) return 0;
    for (const one of corners) least = Math.min(least, toSegment(one, a, b));
    for (const one of ground) least = Math.min(least, toSegment(one, p, q));
  }
  return least;
}

/** From a point to the nearest edge of a box: none inside it. */
const gapTo = (p: Point, b: Box): number => Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.width)), Math.max(b.y - p.y, 0, p.y - (b.y + b.height)));

/**
 * What a pixel of a post across a board weighs, beside a pixel of a board on
 * what it must never stand on (1 and more): a crossing the length of a card
 * weighs less than one pixel of that, and more than any distance from where
 * a board belongs.
 */
const POST_CROSSING = 1e-3;

/**
 * `early`: districts whose names stand before the views, each at the place
 * of that rank among those allowed it (the least covered first); `wanted`:
 * where the views stood when they stood first, which weighs against a place
 * for an early name, so a view gives up its place last.
 */
function placeOnce(asked: SignsAsked, early: ReadonlyMap<string, number>, wanted: readonly Box[] = []): SignsPlaced {
  const { tiles, buildings, board } = asked;
  const reserved = asked.reserved ?? [];
  const words = asked.words ?? [];
  const bounds = asked.bounds;
  /** How much of a box the camera cannot show. */
  const outside = (box: Box): number => (bounds ? box.width * box.height - overlap(box, bounds) : 0);
  const names = new Map<string, Box>();
  const feet = new Map<string, Point>();
  const posts = new Map<string, number>();
  const scales = new Map<string, number>();
  const stood: Box[] = [];
  /** Each board's post as it stands: no other board stands across it. */
  const stoodPosts: Box[] = [];
  const kinds = [...tiles.keys()];

  const { width, height, post, gap } = board;
  const card = (foot: Point, scale = 1): Box => ({ x: foot.x - (width * scale) / 2, y: foot.y - height * scale, width: width * scale, height: height * scale });
  const taken = (box: Box, length: number) => ({ ...box, height: box.height + length });
  /** A board's post, from its foot down, as wide as it is drawn. */
  const postOf = (foot: Point, length: number): Box => ({ x: foot.x - 1, y: foot.y, width: 2, height: Math.max(0, length) });
  /** Each name as it stands: what a board weighs where the names stand first. */
  let nameBoxes: Box[] = [];
  /** What a board's card and post would stand on, weighed: another board or a name most, then ground, then what is kept clear. */
  // Past `bound` the sum is not finished: a place already worse than the best found is not weighed to the end.
  const covers = (foot: Point, length: number, ground: readonly Box[], blocks: readonly Box[], scale = 1, near?: { readonly stood: readonly Box[]; readonly posts: readonly Box[]; readonly names: readonly Box[] }, bound = Infinity): number => {
    const face = card(foot, scale);
    const cardBox = grow(face, gap / 2);
    const whole = taken(face, length);
    const named = grow(whole, 2);
    /*
     * A POST NEVER CROSSES A BOARD (Nick's decision). Each board placed is
     * an obstacle to the posts: this one's post down across a board already
     * standing, or this card across a post already standing. It is weighed
     * after what a board must never stand on — another board, a name, a
     * district's ground — and before how far a board stands from where it
     * belongs: of the places clear of those, one whose post crosses nothing
     * is always taken. Where none is, the post is drawn under the board it
     * crosses (`one-place.tsx`), never over its words.
     */
    const pole = postOf(foot, length);
    let crossed = 0;
    for (const other of near?.stood ?? stood) crossed += overlap(pole, other);
    for (const other of near?.posts ?? stoodPosts) crossed += overlap(cardBox, other);
    let sum = crossed * POST_CROSSING;
    for (const other of near?.stood ?? stood) sum += overlap(cardBox, other) * 4;
    for (const other of near?.names ?? nameBoxes) sum += overlap(named, other) * 4;
    if (sum > bound) return sum;
    // A district's ground is its diamond: the bare corners of its box are the street.
    for (const other of ground) {
      if (overlap(face, other) === 0) continue;
      const reach = diamondReach(face, other);
      if (reach < 1) sum += (1 - reach) * overlap(face, other) + 1;
    }
    if (sum > bound) return sum;
    for (const other of blocks) sum += overlap(face, other);
    /*
     * A district's "+n" is words: a card butting against it reads as one run
     * of words with it ("Extinctions+26", Deep Time's home at 768 in a
     * Linux runner's type). Kept a few pixels clear, as a name keeps clear
     * of one — weighed far below what a board stands on, so a place whose
     * only fault is that margin still ranks behind every clear one but is
     * never "covered": beside a page a board with no clear place stands
     * nowhere (`dropCovered`), and a margin is not reason enough.
     */
    for (const other of words) sum += overlap(grow(face, WORDS_CLEAR), other) * WORDS_CLEAR_WEIGHT;
    for (const other of reserved) sum += overlap(whole, other) * 2;
    return sum + outside(whole) * 4;
  };
  const stand = (key: string, foot: Point, length: number, scale = 1) => {
    feet.set(key, foot);
    posts.set(key, length);
    if (scale !== 1) scales.set(key, scale);
    stood.push(grow(card(foot, scale), gap / 2));
    stoodPosts.push(postOf(foot, length));
  };
  const allTiles = [...tiles.values()];
  /* What already stands (`held`) stands first, where it is, and nothing is placed again for it. */
  const held = asked.held;
  if (held) {
    for (const sign of asked.signs) {
      const foot = held.feet.get(sign.key);
      if (foot) stand(sign.key, foot, held.posts.get(sign.key) ?? post, held.scales.get(sign.key) ?? 1);
    }
    for (const [kind, box] of held.names) if (tiles.has(kind) && asked.names.has(kind)) names.set(kind, box);
    nameBoxes = [...names.values()];
  }

  const placeNames = (only?: ReadonlySet<string>) => {
    /*
     * THE NAMES, LAST (or, asked, before the lists): beside the district, else under its front corner,
     * and only where none of those is clear on the district's own ground —
     * never over its buildings and their names, which are what Nearby is
     * for: a name drawn as a card over its records hid them.
     */
    /*
     * A district's "+n" is words, not a building: it is kept clear as a name
     * is (`words`), never given a building's roof over it. Taken as a
     * building, its roof reached 14 pixels above it, and a name two pixels
     * into that air stood "over records" and was not drawn (Deep Time at
     * Nearby, 1440 wide: Species named nowhere, its name clear of the "+26"
     * by twelve pixels). Beside a page, where a name over records is put
     * away rather than weighed (`nameReach`); the City weighs as it did.
     */
    const isWords = (one: Box) => words.some((other) => other.x === one.x && other.y === one.y && other.width === one.width && other.height === one.height);
    const roofs = buildings.filter((one) => asked.nameReach === undefined || !isWords(one)).map((one) => ({ x: one.x - 4, y: one.y - 14, width: one.width + 8, height: one.height + 14 }));
    // And never on a board, nor across the post it stands on: the views stood first, where they belong; a name has more places to go.
    const signRooms = [...feet].flatMap(([key, foot]) => {
      const face = card(foot, scales.get(key) ?? 1);
      return [face, { x: foot.x - 3, y: foot.y, width: 6, height: posts.get(key) ?? post }];
    });
    const byFront = [...kinds].sort((a, b) => tiles.get(b)!.y + tiles.get(b)!.height - (tiles.get(a)!.y + tiles.get(a)!.height));
    for (const kind of byFront) {
      const size = asked.names.get(kind);
      if (!size || names.has(kind) || (only && !only.has(kind))) continue;
      const tile = tiles.get(kind)!;
      // A district the camera does not show says nothing: its name past the edge is a name cut off.
      if (bounds && overlap(tile, bounds) < tile.width * tile.height * 0.15) continue;
      const cx = tile.x + tile.width / 2;
      // Beside it first: the ground over its back and under its front is where its views and its front neighbor's stand.
      const middle: Box[] = [
        { x: tile.x + tile.width + 2, y: tile.y + tile.height / 2 - size.height / 2, ...size },
        { x: tile.x - size.width - 2, y: tile.y + tile.height / 2 - size.height / 2, ...size },
        { x: cx - size.width / 2, y: tile.y + tile.height + 2, ...size },
        { x: cx - size.width * 0.9, y: tile.y + tile.height + 2, ...size },
        { x: cx - size.width * 0.1, y: tile.y + tile.height + 2, ...size },
        { x: tile.x + tile.width + 2, y: tile.y + tile.height * 0.8 - size.height / 2, ...size },
        { x: tile.x - size.width - 2, y: tile.y + tile.height * 0.8 - size.height / 2, ...size },
        { x: cx - size.width / 2, y: tile.y + tile.height + size.height + 6, ...size },
        { x: tile.x + tile.width + 2, y: tile.y + tile.height / 2 - size.height * 1.5 - 2, ...size },
        { x: tile.x - size.width - 2, y: tile.y + tile.height / 2 - size.height * 1.5 - 2, ...size },
        { x: tile.x + tile.width + 2, y: tile.y + tile.height / 2 + size.height / 2 + 2, ...size },
        { x: tile.x - size.width - 2, y: tile.y + tile.height / 2 + size.height / 2 + 2, ...size },
        { x: cx - size.width / 2, y: tile.y + tile.height * 0.72 - size.height / 2, ...size },
        { x: cx - size.width / 2, y: tile.y + tile.height / 2 - size.height / 2, ...size },
      ];
      /*
       * At the edge of what is shown — a district half under the page beside
       * the city — each slid along inside it, as far as it stays under its own
       * district: the name whole, never cut by the edge.
       */
      const inside = (box: Box): Box => {
        if (!bounds) return box;
        const least = Math.max(bounds.x, tile.x + 24 - box.width);
        const most = Math.min(bounds.x + bounds.width - box.width, tile.x + tile.width - 24);
        return least <= most ? { ...box, x: Math.max(least, Math.min(most, box.x)) } : box;
      };
      const tries: Box[] = [...middle.map(inside), ...middle];
      /*
       * BESIDE ITS OWN DISTRICT OR NOWHERE (beside a page, `nameReach`): a
       * name hundreds of pixels off, over another district, named the wrong
       * one (Graview Cloud's Deep Time at 1280, "Plants" under the Tree of
       * life's district). Where no clear place is that near, the district
       * says no name here; its list's board and the bar still reach it.
       */
      const nearEnough = (box: Box) => asked.nameReach === undefined || groundGap(box, tile) <= asked.nameReach;
      const cost = (box: Box) =>
        [...names.values(), ...words].reduce((sum, other) => sum + overlap(grow(box, 3), other) * 8, 0) +
        reserved.reduce((sum, other) => sum + overlap(box, other), 0) +
        outside(box) * 2 +
        roofs.reduce((sum, roof) => sum + overlap(box, roof), 0) +
        signRooms.reduce((sum, room) => sum + overlap(grow(box, 2), room) * 8, 0) +
        (only ? wanted.reduce((sum, room) => sum + overlap(grow(box, 2), room) * 8, 0) : 0) +
        kinds.reduce((sum, other) => sum + (other !== kind && diamondReach(box, tiles.get(other)!) < 1 ? (1 - diamondReach(box, tiles.get(other)!)) * size.width * size.height : 0), 0);
      const onAnother = (box: Box) => [...names.values(), ...words].some((other) => overlap(grow(box, 2), other) > 0.5) || signRooms.some((room) => overlap(grow(box, 2), room) > 0.5);
      const overRecords = (box: Box) => roofs.some((roof) => overlap(box, roof) > 0.5);
      /** The place the search finds: the least covered by the district, kept inside what is shown and off every other name and board; null where it would stand where no name may. */
      const found = (): Box | null => {
        let best = tries[0]!;
        let least = Infinity;
        for (const box of tries) {
          if (!nearEnough(box)) continue;
          const c = cost(box);
          if (c < least - 0.5) {
            least = c;
            best = box;
          }
          if (c <= 0.5) break;
        }
        /*
         * Where every place by the district is taken (a small window's City,
         * the lattice dense), the nearest clear place round it: a little further
         * from its district, never over another name.
         */
        if (least > 0.5) {
          search: for (let ring = 1; ring <= 10; ring++) {
            for (let row = -ring; row <= ring; row++) {
              for (let col = -ring; col <= ring; col++) {
                if (Math.max(Math.abs(row), Math.abs(col)) !== ring) continue;
                const box = { x: cx - size.width / 2 + (col * (size.width + 6)) / 2, y: tile.y + tile.height / 2 - size.height / 2 + row * (size.height + 4), ...size };
                if (!nearEnough(box)) continue;
                const c = cost(box);
                if (c < least - 0.5) {
                  least = c;
                  best = box;
                }
                if (c <= 0.5) break search;
              }
            }
          }
        }
        // Never past the edge of what is shown: kept inside it, as near its district as it can stand.
        if (bounds && outside(best) > 0.5) {
          best = { ...best, x: Math.max(bounds.x, Math.min(bounds.x + bounds.width - best.width, best.x)), y: Math.max(bounds.y, Math.min(bounds.y + bounds.height - best.height, best.y)) };
          if (best.x > tile.x + tile.width || best.x + best.width < tile.x) return null;
        }
        if (!nearEnough(best)) return null;
        /*
         * NEVER ON ANOTHER NAME, NOR A BOARD. A name and its problems are
         * controls: one standing on another took the other's presses. Where
         * every place by its district is taken (a small window beside a page),
         * the nearest place clear of them both, inside what is shown, on a
         * district's ground if it must be; with none, the district says no name
         * here rather than one over another.
         */
        if (onAnother(best)) {
          let clear: Box | null = null;
          let leastClear = Infinity;
          for (let ring = 1; ring <= 10 && !clear; ring++) {
            for (let row = -ring; row <= ring; row++) {
              for (let col = -ring; col <= ring; col++) {
                if (Math.max(Math.abs(row), Math.abs(col)) !== ring) continue;
                const box = { x: best.x + (col * (size.width + 6)) / 3, y: best.y + row * (size.height + 4), ...size };
                if ((bounds && outside(box) > 0.5) || onAnother(box) || !nearEnough(box)) continue;
                const c = cost(box);
                if (c < leastClear) {
                  leastClear = c;
                  clear = box;
                }
              }
            }
          }
          if (!clear) return null;
          best = clear;
        }
        // Kept beside its district, a name never stands over records instead: with nothing clear that near, none.
        if (asked.nameReach !== undefined && overRecords(best)) return null;
        return best;
      };
      /*
       * A NAME PLACED BEFORE THE VIEWS (`placeSigns`, a district the first
       * placing left without one): every place round its district, judged by
       * the rules the search above judges the one place it finds by — inside
       * what is shown, beside its own district, on no other name or board,
       * over no records — the least covered first, and of those the one of
       * the rank asked.
       */
      // The cheap tests first: inside what is shown, and within reach of the district's box before its ground.
      const reachBox = asked.nameReach === undefined ? null : grow(tile, asked.nameReach);
      const allowed = (box: Box) => !(bounds && outside(box) > 0.5) && (!reachBox || overlap(box, reachBox) > 0) && nearEnough(box) && !onAnother(box) && !overRecords(box);
      /** Every allowed place, the least covered first, each clear of those before it by half its size at least. */
      const ranked = (): Box[] => {
        const found: { box: Box; cost: number }[] = [];
        const consider = (box: Box) => {
          if (allowed(box)) found.push({ box, cost: cost(box) });
        };
        for (const box of tries) consider(box);
        // A quarter of a name's height and a sixth of its width apart, as far as a name may stand from its district.
        const stepX = (size.width + 6) / 6;
        const stepY = (size.height + 4) / 4;
        const reachOut = asked.nameReach ?? 0;
        const cols = Math.ceil((reachOut + tile.width / 2 + size.width) / stepX);
        const rows = Math.ceil((reachOut + tile.height / 2 + size.height) / stepY);
        for (let row = -rows; row <= rows; row++) {
          {
            for (let col = -cols; col <= cols; col++) {
              consider({ x: cx - size.width / 2 + col * stepX, y: tile.y + tile.height / 2 - size.height / 2 + row * stepY, ...size });
            }
          }
        }
        found.sort((a, b) => a.cost - b.cost);
        const apart: Box[] = [];
        for (const { box } of found) if (apart.every((other) => overlap(box, other) < (box.width * box.height) / 2)) apart.push(box);
        return apart;
      };
      /* Placed before the views (`placeSigns`): the place of that rank among the allowed ones. */
      const rank = early.get(kind);
      const best = only ? (rank === undefined ? null : (ranked()[rank] ?? null)) : found();
      if (!best) continue;
      names.set(kind, best);
    }
    nameBoxes = [...names.values()];
  };

  /* THE PAGE BEING READ, ON ITS BUILDING: straight over it, on the shortest post that stands its card clear — never to one side, where its post would come down on another building. */
  for (const sign of asked.signs) {
    if (!sign.building || feet.has(sign.key)) continue;
    const roof = { x: sign.building.x + sign.building.width / 2, y: sign.building.y };
    const own = sign.kind ? tiles.get(sign.kind) : undefined;
    const ground = allTiles.filter((tile) => tile !== own);
    let best: { foot: Point; length: number; cost: number } | null = null;
    for (let raise = 0; raise <= 12; raise++) {
      const length = post + raise * (height / 3);
      const foot = { x: roof.x, y: roof.y - length };
      const cost = covers(foot, length, [...ground, ...(own ? [own] : [])], buildings) + raise * 2;
      if (!best || cost < best.cost) best = { foot, length, cost };
      if (best && best.cost <= raise * 2 + 0.5 && covers(best.foot, best.length, [...ground, ...(own ? [own] : [])], buildings) <= 0.5) break;
    }
    if (best) stand(sign.key, best.foot, best.length);
  }

  /* THE PLAZA, AND EACH KIND'S VIEWS: the nearest clear place to where they belong. */
  const city = allTiles.length > 0 ? allTiles.reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.max(a.x + a.width, b.x + b.width) - Math.min(a.x, b.x), height: Math.max(a.y + a.height, b.y + b.height) - Math.min(a.y, b.y) })) : null;
  const stepX = width + gap;
  const stepY = height + post + gap;
  /* The places a board may stand round where it is wanted, nearest first: the first clear one is taken, and only where none is, the one that covers least. */
  const around: { col: number; row: number; far: number }[] = [];
  for (let row = -10; row <= 10; row++) for (let col = -14; col <= 14; col++) around.push({ col, row, far: Math.hypot((col * stepX) / 2, ((row * stepY) / 2) * 1.2) });
  around.sort((a, b) => a.far - b.far);
  /** A district the camera shows enough of to stand anything by: one past the edge says nothing, and its views stand where it is seen. */
  const inSight = (box: Box) => !bounds || overlap(box, bounds) >= box.width * box.height * 0.15;
  const standNear = (key: string, kind: string | null, want: Point) => {
    if (feet.has(key)) return;
    const own = kind ? tiles.get(kind) : undefined;
    // Where it belongs is out of sight (a district past the window at Nearby, the plaza behind it): it stands where that is seen, not shoved into view over something else.
    if (own ? !inSight(own) : bounds && !inSight({ x: want.x - width / 2, y: want.y - height, width, height })) return;
    let best: { foot: Point; cost: number } | null = null;
    for (const { col, row, far } of around) {
      if (asked.dropCovered && best && best.cost < 1e6) break;
      if (best && far >= best.cost) break;
      const foot = { x: want.x + (col * stepX) / 2, y: want.y + (row * stepY) / 2 };
      // A view stands on its own district: a foot nearer another district's ground than its own reads as that one's — worse than far, never as bad as on top of something.
      const mine = own ? gapTo(foot, own) : 0;
      const astray = own !== undefined && kinds.some((other) => other !== kind && gapTo(foot, tiles.get(other)!) <= mine);
      const cost = (astray ? 1e5 : 0) + far;
      if (best && cost >= best.cost) continue;
      const covered = covers(foot, post, allTiles, buildings) * 1e6 + cost;
      if (!best || covered < best.cost) best = { foot, cost: covered };
    }
    if (best && !(asked.dropCovered && best.cost >= 1e6)) stand(key, best.foot, post);
  };
  /*
   * A KIND'S VIEWS STAND ON ITS DISTRICT: each card over the district's
   * back, its post coming down onto the district's own ground — never
   * beside a neighbor, never in a column off to the side, where its post
   * pointed at bare ground. The shortest post first and nearest the
   * district's middle; where the room over it is short, a little to one
   * side, then drawn a little smaller; and only where nothing there is
   * clear, the place that covers least — or, asked (a phone), none.
   */
  const tries: { scale: number; raise: number; side: number; prefer: number }[] = [];
  // Smaller, as far as its words are still read, before a board with no clear place stands nowhere.
  const smaller = asked.shrink === false ? [1] : [1, 0.85, 0.7, 0.6, 0.5, 0.42, 0.35].filter((scale) => scale === 1 || (asked.least !== undefined ? scale >= 0.5 && width * scale >= asked.least : scale >= 0.7));
  for (const scale of smaller) for (let raise = 0; raise <= (asked.reach ?? 12); raise++) for (const side of [0, -0.3, 0.3, -0.55, 0.55, -0.8, 0.8]) tries.push({ scale, raise, side, prefer: raise * 10 + Math.abs(side) * 30 + (1 - scale) * 120 });
  tries.sort((a, b) => a.prefer - b.prefer);
  const standOn = (key: string, kind: string) => {
    if (feet.has(key)) return;
    // A district with many views stops looking long before it has tried every place for the last of them.
    const cap = (ofKind(kind).length > 6 ? 48 : Infinity);
    const tile = tiles.get(kind)!;
    // A district any of which is seen keeps its views' boards: they stand where it is seen.
    if (bounds && overlap(tile, bounds) < tile.width * tile.height * 0.05) return;
    const half = { w: tile.width / 2, h: tile.height / 2 };
    const middleX = tile.x + half.w;
    const middleY = tile.y + half.h;
    const roofs = buildings.filter((one) => one.x + one.width / 2 > tile.x && one.x + one.width / 2 < tile.x + tile.width && one.y + one.height > tile.y && one.y + one.height < tile.y + tile.height);
    const top = Math.min(tile.y, ...roofs.map((one) => one.y)) - 2;
    // Only what stands near enough to be stood on is weighed: the search stays as cheap with a thousand buildings as with ten.
    // The cards stand over the district's back, at most four of their heights up and a little to either side: what can stand there is all that is weighed.
    const reachX = half.w * 0.55 + width / 2 + gap;
    const up = ((asked.reach ?? 12) / 2 + 1) * height;
    const region = { x: middleX - reachX - half.w * 0.25, y: top - gap - up, width: 2 * reachX + half.w * 0.5, height: middleY - (top - gap - up) };
    const groundNear = allTiles.filter((one) => overlap(one, region) > 0);
    const blocksNear = buildings.filter((one) => overlap(one, region) > 0);
    const near = { stood: stood.filter((one) => overlap(one, region) > 0), posts: stoodPosts.filter((one) => overlap(one, region) > 0), names: nameBoxes.filter((one) => overlap(one, region) > 0) };
    let best: { foot: Point; length: number; scale: number; cost: number } | null = null;
    // The places tried, the least to ask first, and no more than so many: a district with sixty views stops looking long before it has tried every place for the sixtieth.
    let tried = 0;
    for (const { scale, raise, side, prefer } of tries) {
      if (best && prefer >= best.cost) break;
      if (++tried > cap && best) break;
      // Where the post meets the ground: on the district's back half, inside its diamond.
      const ground = { x: middleX + side * half.w, y: middleY - half.h * (1 - Math.abs(side)) * 0.6 };
      const foot = { x: ground.x, y: top - gap - raise * ((height * scale) / 2) };
      const length = ground.y - foot.y;
      const bound: number = best ? (best.cost - prefer) / 1e6 : Infinity;
      const cost: number = covers(foot, length, groundNear, blocksNear, scale, near, bound) * 1e6 + prefer;
      if (!best || cost < best.cost) best = { foot, length, scale, cost };
    }
    if (!best || (asked.dropCovered && best.cost >= 1e6)) return;
    stand(key, best.foot, best.length, best.scale);
  };
  // A kind's views first, the kinds with most of them first: they have one district to stand on, the plaza's have the whole back edge.
  const ofKind = (kind: string) => asked.signs.filter((one) => !one.building && one.kind === kind);
  /*
   * THE BOARDS ASKED FIRST STAND FIRST (beside a page, the app's views
   * before the kinds' own lists): where the city's side is narrow, a
   * district's view is not left without room by a neighbor's list board
   * climbing over it. The district with least room over its back — the
   * nearest the top of what is shown — first: its neighbors in front have
   * room to stand higher, it has none.
   */
  const firsts = asked.signs.filter((one) => one.first && !one.building && one.kind !== null && tiles.has(one.kind));
  const roomOver = (kind: string) => tiles.get(kind)!.y - (bounds?.y ?? 0);
  /* A name the views left no room for, asked to stand before them (`placeSigns`): the views then stand round it. */
  if (early.size > 0) placeNames(new Set(early.keys()));
  for (const sign of [...firsts].sort((a, b) => roomOver(a.kind!) - roomOver(b.kind!))) standOn(sign.key, sign.kind!);
  /*
   * THE NAMES BEFORE THE LISTS (beside a page, where the city's side is
   * narrow): each beside its own district, right after the views, and the
   * kinds' list boards weighed against them. Placed after every board, a
   * district at the back found every place by it taken, and its name went
   * hundreds of pixels off over another district.
   */
  if (asked.namesFirst) placeNames();
  for (const kind of [...kinds].sort((a, b) => ofKind(b).length - ofKind(a).length)) {
    for (const sign of ofKind(kind)) if (!sign.first) standOn(sign.key, kind);
  }
  const plaza = asked.plaza === false ? [] : asked.signs.filter((sign) => !sign.building && (sign.kind === null || !tiles.has(sign.kind)));
  if (city) {
    plaza.forEach((sign, index) => standNear(sign.key, null, { x: city.x + city.width / 2 + (index - (plaza.length - 1) / 2) * stepX, y: city.y - post - 6 }));
  }


  if (!asked.namesFirst) placeNames();

  const boxes: Box[] = [...allTiles, ...names.values(), ...[...feet].map(([key, foot]) => taken(card(foot, scales.get(key) ?? 1), posts.get(key) ?? post))];
  const whole = boxes.length === 0 ? null : boxes.reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.max(a.x + a.width, b.x + b.width) - Math.min(a.x, b.x), height: Math.max(a.y + a.height, b.y + b.height) - Math.min(a.y, b.y) }));
  return { feet, posts, scales, names, whole };
}

const NONE: ReadonlyMap<string, number> = new Map();

/** The first placing alone: the views, then each name beside its district or nowhere, then the lists. `placeSigns` places a name it left out again. */
export function placeSignsOnce(asked: SignsAsked): SignsPlaced {
  return placeOnce(asked, NONE);
}
/** How many of the places allowed a name are tried before the views, the least covered first, before its district says no name. */
const EARLY_TRIES = 4;

/**
 * EVERY DISTRICT IN SIGHT BESIDE A PAGE SAYS ITS NAME (Graview HQ
 * feature:f-nearby-names-every-district-in-view). Beside a page the views
 * stand first and each name after them, beside its own district or nowhere.
 * Where a view's board took the one clear place by a district (Deep Time at
 * Nearby, 1100 wide: Species, the room beside it taken by the Extinctions
 * board over the event district's back and the Dig map over the site's),
 * that district said no name though all of it was in sight. A board has a
 * post and can stand higher or to one side; a name has only the few places
 * beside its district. So a district left without a name is placed again
 * with its name standing first, in each of the places allowed it in turn,
 * and the views standing round it: the first that keeps every view's board
 * where one is owed (`viewsOwed`) and every name already said is kept.
 */
export function placeSigns(asked: SignsAsked): SignsPlaced {
  const placed = placeSignsOnce(asked);
  if (!asked.namesFirst) return placed;
  const bounds = asked.bounds;
  const seen = (tile: Box) => !bounds || overlap(tile, bounds) >= tile.width * tile.height * 0.15;
  const unnamed = [...asked.tiles].filter(([kind, tile]) => asked.names.has(kind) && !placed.names.has(kind) && seen(tile)).map(([kind]) => kind);
  if (unnamed.length === 0) return placed;
  const views = asked.signs.filter((sign) => sign.first && placed.feet.has(sign.key)).map((sign) => sign.key);
  // Where each view stood, its card and its post: weighed against a place for a name placed first, so a view gives up its place last.
  const { width, height, post } = asked.board;
  const wanted = views.flatMap((key) => {
    const foot = placed.feet.get(key)!;
    const scale = placed.scales.get(key) ?? 1;
    return [
      { x: foot.x - (width * scale) / 2, y: foot.y - height * scale, width: width * scale, height: height * scale },
      { x: foot.x - 3, y: foot.y, width: 6, height: placed.posts.get(key) ?? post },
    ];
  });
  let best = placed;
  const early = new Map<string, number>();
  for (const kind of unnamed) {
    for (let rank = 0; rank < EARLY_TRIES; rank++) {
      const again = placeOnce(asked, new Map([...early, [kind, rank]]), wanted);
      // No place of this rank: none of a later one either.
      if (!again.names.has(kind)) break;
      // And no board drawn over the name placed first: beside a page a covered board stands nowhere, but under the page one may stand where it covers least.
      const own = again.names.get(kind)!;
      const clear = [...again.feet].every(([key, foot]) => {
        if (asked.signs.some((sign) => sign.key === key && sign.building)) return true;
        const scale = again.scales.get(key) ?? 1;
        return overlap(own, { x: foot.x - (width * scale) / 2, y: foot.y - height * scale, width: width * scale, height: height * scale + (again.posts.get(key) ?? post) }) <= 0.5;
      });
      const keeps = clear && (asked.viewsOwed === false || views.every((key) => again.feet.has(key))) && [...best.names.keys()].every((one) => again.names.has(one));
      if (keeps) {
        early.set(kind, rank);
        best = again;
        break;
      }
    }
  }
  return best;
}
