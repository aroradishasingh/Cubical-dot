"use client";

import { useEffect, useRef } from "react";

/**
 * "Follow the dot." One line runs through the whole page, from stop to stop.
 * Each chapter carries a stop (`<Stop />`), usually the period of its
 * headline. As you scroll, the lime dot draws the line down the page and
 * fills each stop as it arrives.
 *
 * The line sits above section backgrounds and below content, so it never
 * covers text. Its colour follows the section underneath (`data-tone`).
 */

const strokeFor: Record<string, string> = {
  paper: "#2c5cf6",
  cobalt: "#e1fc6d",
  ink: "#e1fc6d",
  lime: "#101012",
};

export function Stop({ className = "" }: { className?: string }) {
  return <span data-stop aria-hidden className={`story-stop ${className}`} />;
}


/* ------------------------------------------------------------------------- *
 * Routing. The line must never cross text or anything else on the page, so
 * between two stops it is routed around the content instead of drawn as a
 * free curve:
 *   1. Everything visible (each rendered line of text, images, icons,
 *      buttons, anything with a border or a fill) is rasterised into a coarse
 *      grid, grown by a clearance a little larger than the dot's glow.
 *   2. Between consecutive stops, a shortest path runs over that grid. It may
 *      only move down or sideways, never up, so scroll position still maps
 *      onto the line. Cells near content cost a little more, so the route
 *      keeps a comfortable distance instead of skimming edges.
 *   3. The cell path is pulled taut into straight runs and the corners are
 *      rounded.
 * Where there is genuinely no way round (a full-bleed logo strip), blocked
 * cells are expensive rather than forbidden, so the line crosses at the
 * thinnest point.
 * ------------------------------------------------------------------------- */

/** `soft` = a hairline rule: the line may step over it. `hard` = text,
 * images, buttons, filled cards: the line goes around. */
type Box = { x1: number; y1: number; x2: number; y2: number; soft?: boolean };
type Pt = { x: number; y: number };

const HARD = 2;
const SOFT = 1;
const HARD_COST = 80;
const SOFT_COST = 6;

/** Sum of translateY on transformed ancestors, so reveal animations
 * (lines parked below their mask before they slide in) are measured where
 * they will end up, not where they wait. */
function pendingShift(el: Element | null, stopAt: Element) {
  let dy = 0;
  for (let node = el; node && node !== stopAt; node = node.parentElement) {
    const t = getComputedStyle(node).transform;
    if (t && t !== "none") dy += new DOMMatrixReadOnly(t).m42;
  }
  return dy;
}

const visible = (color: string) => color !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(color);

function hasFill(style: CSSStyleDeclaration) {
  return style.backgroundImage !== "none" || visible(style.backgroundColor);
}

/** Visible border sides, so an outlined row or list counts as its rules,
 * not as one solid block. */
function borderSides(style: CSSStyleDeclaration) {
  return (["Top", "Right", "Bottom", "Left"] as const).filter(
    (side) =>
      parseFloat(style[`border${side}Width`]) > 0 &&
      style[`border${side}Style`] !== "none" &&
      visible(style[`border${side}Color`]),
  );
}

const REPLACED = new Set(["IMG", "VIDEO", "CANVAS", "SVG", "svg", "IFRAME", "INPUT", "TEXTAREA", "SELECT", "BUTTON"]);

/** Every visible thing inside `root`, in container coordinates. */
function collectObstacles(root: HTMLElement, skip: Element[], origin: Pt, w: number) {
  const boxes: Box[] = [];
  const range = document.createRange();
  const measure = document.createElement("canvas").getContext("2d");
  type Rect = { left: number; right: number; top: number; bottom: number };
  // Content scrolled or clipped out of view (a sideways-scrolling filter row)
  // is not on screen, so it is not an obstacle.
  let clip: Rect = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
  const add = (raw: Rect, dy: number, soft = false) => {
    const r = {
      left: Math.max(raw.left, clip.left),
      right: Math.min(raw.right, clip.right),
      top: Math.max(raw.top, clip.top),
      bottom: Math.min(raw.bottom, clip.bottom),
    };
    if (r.right - r.left < 1 || r.bottom - r.top < 1) return;
    boxes.push({
      x1: r.left - origin.x,
      x2: r.right - origin.x,
      y1: r.top + window.scrollY - origin.y - dy,
      y2: r.bottom + window.scrollY - origin.y - dy,
      soft,
    });
  };
  const walk = (el: Element) => {
    if (skip.some((s) => s === el) || el.hasAttribute("data-stop")) return;
    const style = getComputedStyle(el);
    // Hidden-for-now content (the hero's lines and buttons before they fade
    // in) still counts: it will be there. Only things that take no space or
    // ride along with the viewport are skipped.
    if (style.display === "none" || style.position === "fixed") return;
    const r = el.getBoundingClientRect();
    // Full-bleed decoration (the hero's grid field) is background, not content.
    const backdrop = r.width >= w * 0.9 && r.height >= window.innerHeight * 0.5;
    const section = el.tagName === "SECTION" || el.hasAttribute("data-tone");
    if (!backdrop && !section && r.width >= 2 && r.height >= 2) {
      const dy = pendingShift(el, root);
      // Fully rounded outlines (pills, chips) read as objects, not rules.
      const pill = parseFloat(style.borderTopLeftRadius) >= Math.min(r.width, r.height) / 2 - 1;
      if (REPLACED.has(el.tagName) || hasFill(style) || (pill && borderSides(style).length)) {
        add(r, dy);
      } else {
        // Outlined boxes: only their rules are obstacles, and soft ones.
        for (const side of borderSides(style)) {
          const t = Math.max(1, parseFloat(style[`border${side}Width`]));
          if (side === "Top") add({ left: r.left, right: r.right, top: r.top, bottom: r.top + t }, dy, true);
          if (side === "Bottom") add({ left: r.left, right: r.right, top: r.bottom - t, bottom: r.bottom }, dy, true);
          if (side === "Left") add({ left: r.left, right: r.left + t, top: r.top, bottom: r.bottom }, dy, true);
          if (side === "Right") add({ left: r.right - t, right: r.right, top: r.top, bottom: r.bottom }, dy, true);
        }
      }
    }
    if (el.tagName === "svg" || el.tagName === "SVG") return;
    const outer = clip;
    // Only horizontal clipping: vertical overflow-hidden wrappers are the
    // reveal masks, and their text is measured where it will land.
    if (style.overflowX !== "visible") clip = { ...clip, left: Math.max(clip.left, r.left), right: Math.min(clip.right, r.right) };
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent?.trim();
        if (!text) continue;
        range.selectNodeContents(child);
        const dy = pendingShift(el, root);
        // A text line's box spans the font's full height, well above the
        // capitals and below the baseline. Trim it to the ink of these
        // letters, so the line can pass through the visible gap between a
        // headline and what sits under it.
        let inkTop = 0;
        let inkBottom: number | null = null;
        if (measure) {
          measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const m = measure.measureText(text);
          if (m.fontBoundingBoxAscent) {
            inkTop = Math.max(0, m.fontBoundingBoxAscent - m.actualBoundingBoxAscent);
            inkBottom = m.fontBoundingBoxAscent + m.actualBoundingBoxDescent;
          }
        }
        for (const rect of Array.from(range.getClientRects())) {
          add(
            {
              left: rect.left,
              right: rect.right,
              top: rect.top + Math.min(inkTop, rect.height / 2),
              bottom: inkBottom === null ? rect.bottom : Math.min(rect.bottom, rect.top + inkBottom),
            },
            dy,
          );
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child as Element);
      }
    }
    clip = outer;
  };
  for (const child of Array.from(root.children)) walk(child);
  return boxes;
}

function routeLine(points: Pt[], heads: Box[], boxes: Box[], w: number, h: number, clearance: number, lane: number) {
  const cell = w < 640 ? 6 : 10;
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell) + 1;
  const blocked = new Uint8Array(cols * rows);
  for (const b of boxes) {
    const grow = b.soft ? 2 : clearance;
    const c1 = Math.max(0, Math.floor((b.x1 - grow) / cell));
    const c2 = Math.min(cols - 1, Math.floor((b.x2 + grow) / cell));
    const r1 = Math.max(0, Math.floor((b.y1 - grow) / cell));
    const r2 = Math.min(rows - 1, Math.floor((b.y2 + grow) / cell));
    const v = b.soft ? SOFT : HARD;
    for (let r = r1; r <= r2; r++)
      for (let i = r * cols + c1; i <= r * cols + c2; i++) if (blocked[i] < v) blocked[i] = v;
  }
  // The shape: down the left margin, over each headline, round its
  // right-hand end, into the full stop, back under the headline to the
  // margin. The margin is cheaper to travel (see cost), so the line keeps to
  // it between headlines. Each waypoint sits in the clearest nearby row, so the loop slips
  // between the headline and whatever is above or below it.
  const laneX = Math.max(4, (lane - clearance) / 2);
  const colOf = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor(x / cell)));
  const laneCol = colOf(laneX);
  const rowHard = (r: number, c1: number, c2: number) => {
    let n = 0;
    for (let c = c1; c <= c2; c++) if (blocked[r * cols + c] === HARD) n++;
    return n;
  };
  const pickRow = (lo: number, hi: number, near: number, c1: number, c2: number) => {
    let best = lo;
    let bestScore = Infinity;
    for (let r = Math.max(0, lo); r <= Math.min(rows - 1, hi); r++) {
      const score = rowHard(r, c1, c2) * 1000 + Math.abs(r - near);
      if (score < bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return best * cell + cell / 2;
  };
  const wps: { p: Pt; exact: boolean }[] = [{ p: points[0], exact: true }];
  for (let s = 0; s < points.length; s++) {
    const head = heads[s];
    if (s > 0) {
      const lo = Math.floor(wps[wps.length - 1].p.y / cell) + 2;
      const hi = Math.floor((head.y1 - clearance) / cell) - 1;
      if (hi >= lo) {
        const rx = Math.min(w - laneX, head.x2 + clearance + cell);
        const y = pickRow(lo, hi, hi, laneCol, colOf(rx));
        wps.push({ p: { x: rx, y }, exact: false });
      }
      wps.push({ p: points[s], exact: true });
    }
    if (s < points.length - 1) {
      const lo = Math.ceil((Math.max(head.y2, points[s].y) + clearance) / cell) + 1;
      const hi = Math.min(Math.floor((heads[s + 1].y1 - clearance) / cell) - 4, lo + Math.ceil(240 / cell));
      if (hi >= lo) wps.push({ p: { x: laneX, y: pickRow(lo, hi, lo, laneCol, colOf(points[s].x)) }, exact: false });
    }
  }

  // Each stop sits at the end of its headline: open a small pocket so the
  // line can reach it, then let the router pick the clear way out.
  const pocket = Math.ceil((clearance + cell) / cell);
  for (const { p } of wps) {
    const pc = Math.floor(p.x / cell);
    const pr = Math.floor(p.y / cell);
    for (let r = pr - pocket; r <= pr + pocket; r++)
      for (let c = pc - pocket; c <= pc + pocket; c++)
        if (r >= 0 && r < rows && c >= 0 && c < cols && (r - pr) ** 2 + (c - pc) ** 2 <= pocket * pocket)
          blocked[r * cols + c] = 0;
  }

  // Distance to the nearest blocked cell (two-pass chamfer), for the cost field.
  const dist = new Float32Array(cols * rows);
  for (let i = 0; i < dist.length; i++) dist[i] = blocked[i] === HARD ? 0 : 1e6;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1);
      if (r > 0) dist[i] = Math.min(dist[i], dist[i - cols] + 1);
      if (r > 0 && c > 0) dist[i] = Math.min(dist[i], dist[i - cols - 1] + 1.414);
      if (r > 0 && c < cols - 1) dist[i] = Math.min(dist[i], dist[i - cols + 1] + 1.414);
    }
  for (let r = rows - 1; r >= 0; r--)
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      if (c < cols - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1);
      if (r < rows - 1) dist[i] = Math.min(dist[i], dist[i + cols] + 1);
      if (r < rows - 1 && c < cols - 1) dist[i] = Math.min(dist[i], dist[i + cols + 1] + 1.414);
      if (r < rows - 1 && c > 0) dist[i] = Math.min(dist[i], dist[i + cols - 1] + 1.414);
    }
  // The left page margin is the line's main road: cheaper to travel, so the
  // line runs down it and loops out over and under each headline to reach
  // its full stop, then comes back.
  const laneCols = Math.max(1, Math.floor(lane / cell));
  const cost = (i: number) => {
    if (blocked[i] === HARD) return HARD_COST;
    const base = (blocked[i] === SOFT ? SOFT_COST : 0) + 1 + 3 / (1 + Math.min(dist[i], 14));
    return i % cols < laneCols ? base * 0.35 : base;
  };

  const at = (i: number): Pt => ({ x: (i % cols) * cell + cell / 2, y: Math.floor(i / cols) * cell + cell / 2 });

  // A straight run is allowed only if it touches no hard cell: shortcuts
  // never cut through content, even where the route itself had to.
  const clear = (a: Pt, b: Pt) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (cell / 2));
    for (let k = 0; k <= steps; k++) {
      const t = steps ? k / steps : 0;
      const c = Math.min(cols - 1, Math.max(0, Math.floor((a.x + (b.x - a.x) * t) / cell)));
      const r = Math.min(rows - 1, Math.max(0, Math.floor((a.y + (b.y - a.y) * t) / cell)));
      if (blocked[r * cols + c] === HARD) return false;
    }
    return true;
  };

  const moves = [
    [0, 1, 1],
    [1, 0, 1],
    [-1, 0, 1],
    [1, 1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
  ] as const;

  const all: Pt[] = [wps[0].p];
  // Indices in `all` that are stops: the line must pass exactly through them.
  const exact = new Set<number>([0]);
  for (let s = 1; s < wps.length; s++) {
    const a = wps[s - 1].p;
    const b = wps[s].p;
    const keep = wps[s].exact;
    const ra = Math.floor(a.y / cell);
    const rb = Math.max(ra, Math.floor(b.y / cell));
    const start = ra * cols + Math.min(cols - 1, Math.floor(a.x / cell));
    const goal = rb * cols + Math.min(cols - 1, Math.floor(b.x / cell));
    const band = (rb - ra + 1) * cols;
    const best = new Float64Array(band).fill(Infinity);
    const prev = new Int32Array(band).fill(-1);
    const local = (i: number) => i - ra * cols;
    // Binary heap of [cost, index].
    const heap: number[] = [];
    const push = (k: number, i: number) => {
      heap.push(k, i);
      let n = heap.length / 2 - 1;
      while (n > 0) {
        const up = (n - 1) >> 1;
        if (heap[up * 2] <= heap[n * 2]) break;
        [heap[up * 2], heap[n * 2]] = [heap[n * 2], heap[up * 2]];
        [heap[up * 2 + 1], heap[n * 2 + 1]] = [heap[n * 2 + 1], heap[up * 2 + 1]];
        n = up;
      }
    };
    const pop = () => {
      const key = heap[0];
      const idx = heap[1];
      const lastIdx = heap.pop()!;
      const lastKey = heap.pop()!;
      if (heap.length) {
        heap[0] = lastKey;
        heap[1] = lastIdx;
        let n = 0;
        const size = heap.length / 2;
        for (;;) {
          const l = n * 2 + 1;
          const r = l + 1;
          let m = n;
          if (l < size && heap[l * 2] < heap[m * 2]) m = l;
          if (r < size && heap[r * 2] < heap[m * 2]) m = r;
          if (m === n) break;
          [heap[m * 2], heap[n * 2]] = [heap[n * 2], heap[m * 2]];
          [heap[m * 2 + 1], heap[n * 2 + 1]] = [heap[n * 2 + 1], heap[m * 2 + 1]];
          n = m;
        }
      }
      return [key, idx] as const;
    };
    best[local(start)] = 0;
    push(0, start);
    while (heap.length) {
      const [k, i] = pop();
      if (i === goal) break;
      if (k > best[local(i)]) continue;
      const c = i % cols;
      const r = Math.floor(i / cols);
      for (const [dc, dr, len] of moves) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nc >= cols || nr > rb) continue;
        const j = nr * cols + nc;
        const nk = k + len * cost(j);
        if (nk < best[local(j)]) {
          best[local(j)] = nk;
          prev[local(j)] = i;
          push(nk, j);
        }
      }
    }

    // Cells from a to b; then pull taut.
    const cells: number[] = [];
    for (let i = goal; i !== -1 && cells.length <= band; i = prev[local(i)]) cells.push(i);
    cells.reverse();
    if (cells[0] !== start) {
      // No route found (should not happen: blocked cells are only costly).
      all.push(b);
      if (keep) exact.add(all.length - 1);
      continue;
    }
    const raw: Pt[] = [a, ...cells.slice(1, -1).map(at), b];
    const hard = [false, ...cells.slice(1, -1).map((c) => blocked[c] === HARD), false];
    let i = 0;
    while (i < raw.length - 1) {
      let j = i + 1;
      // Through an unavoidable crossing, keep every cell; elsewhere pull taut.
      if (!hard[i] && !hard[j]) {
        while (j + 1 < raw.length && !hard[j + 1] && clear(raw[i], raw[j + 1])) j++;
      }
      all.push(raw[j]);
      i = j;
    }
    if (keep) exact.add(all.length - 1);
  }

  // Smooth the route into one flowing curve: a centripetal Catmull-Rom
  // spline through its turning points, so it glides through every bend and
  // every full stop instead of meeting them at corners. Each piece is checked
  // against the page; where the full curve would clip something, that piece
  // is eased toward straight until it is clear.
  const edge = Math.min(4, laneX / 2);
  const hitCount = (f: (t: number) => Pt, samples: number) => {
    let n = 0;
    for (let k = 1; k < samples; k++) {
      const q = f(k / samples);
      // The screen edge is a wall too: a curve must not bulge off-screen.
      if (q.x < edge || q.x > w - edge) {
        n++;
        continue;
      }
      const c = Math.min(cols - 1, Math.max(0, Math.floor(q.x / cell)));
      const r = Math.min(rows - 1, Math.max(0, Math.floor(q.y / cell)));
      if (blocked[r * cols + c] === HARD) n++;
    }
    return n;
  };
  const segHits = (a: Pt, b: Pt) =>
    hitCount((t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (cell / 2))));

  let pts: Pt[] = all.slice();
  let isStop: boolean[] = all.map((_, k) => exact.has(k));
  // Drop a point (never a stop) when the shortcut past it is no worse.
  const tidy = (drop: (k: number) => boolean) => {
    for (let changed = true; changed; ) {
      changed = false;
      for (let k = 1; k < pts.length - 1; k++) {
        if (isStop[k] || !drop(k)) continue;
        const before = segHits(pts[k - 1], pts[k]) + segHits(pts[k], pts[k + 1]);
        if (segHits(pts[k - 1], pts[k + 1]) > before) continue;
        pts.splice(k, 1);
        isStop.splice(k, 1);
        changed = true;
      }
    }
  };
  const turn = (k: number) => {
    const ax = pts[k].x - pts[k - 1].x;
    const ay = pts[k].y - pts[k - 1].y;
    const bx = pts[k + 1].x - pts[k].x;
    const by = pts[k + 1].y - pts[k].y;
    const cos = (ax * bx + ay * by) / Math.max(1e-6, Math.hypot(ax, ay) * Math.hypot(bx, by));
    return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  };
  // Hairpins first (the line doubling back on itself), then points crowded
  // so close together that a curve through them would pinch.
  tidy((k) => turn(k) > 120);
  tidy((k) => Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y) < cell * 3 || Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y) < cell * 3);
  pts = pts.slice();
  isStop = isStop.slice();

  const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const handle = (p0: Pt, p1: Pt, p2: Pt) => {
    // Centripetal (alpha = 0.5) control point leaving p1 towards p2.
    const d1 = Math.sqrt(Math.hypot(p1.x - p0.x, p1.y - p0.y)) || 1e-3;
    const d2 = Math.sqrt(Math.hypot(p2.x - p1.x, p2.y - p1.y)) || 1e-3;
    const a = d1 * d1;
    const b = d2 * d2;
    const k = 3 * d1 * (d1 + d2);
    return {
      x: (a * p2.x - b * p0.x + (2 * a + 3 * d1 * d2 + b) * p1.x) / k,
      y: (a * p2.y - b * p0.y + (2 * a + 3 * d1 * d2 + b) * p1.y) / k,
    };
  };

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let k = 0; k < pts.length - 1; k++) {
    const p1 = pts[k];
    const p2 = pts[k + 1];
    const p0 = pts[k - 1] ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
    const p3 = pts[k + 2] ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
    const full1 = handle(p0, p1, p2);
    const full2 = handle(p3, p2, p1);
    // The most curve that touches nothing; failing that, the least contact.
    let c1 = p1;
    let c2 = p2;
    let best = Infinity;
    for (const tension of [1, 0.75, 0.5, 0.3, 0.15, 0]) {
      const t1 = lerp(p1, full1, tension);
      const t2 = lerp(p2, full2, tension);
      const n = hitCount((t) => {
        const u = 1 - t;
        return {
          x: u * u * u * p1.x + 3 * u * u * t * t1.x + 3 * u * t * t * t2.x + t * t * t * p2.x,
          y: u * u * u * p1.y + 3 * u * u * t * t1.y + 3 * u * t * t * t2.y + t * t * t * p2.y,
        };
      }, 32);
      if (n < best) {
        best = n;
        c1 = t1;
        c2 = t2;
      }
      if (n === 0) break;
    }
    d += ` C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`;
  }
  return d;
}

export function StoryLine({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const dotLayer = useRef<SVGSVGElement>(null);
  const dot = useRef<SVGGElement>(null);

  useEffect(() => {
    const container = root.current;
    const line = path.current;
    const pen = dot.current;
    const canvas = svg.current;
    const dotCanvas = dotLayer.current;
    if (!container || !line || !pen || !canvas || !dotCanvas) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let stops: HTMLElement[] = [];
    let stopLengths: number[] = [];
    let stopYs: number[] = [];
    let total = 0;
    let current = 0;

    const build = () => {
      const box = container.getBoundingClientRect();
      const top = box.top + window.scrollY;
      canvas.setAttribute("viewBox", `0 0 ${box.width} ${container.scrollHeight}`);
      canvas.style.height = `${container.scrollHeight}px`;
      dotCanvas.setAttribute("viewBox", `0 0 ${box.width} ${container.scrollHeight}`);
      dotCanvas.style.height = `${container.scrollHeight}px`;

      container.classList.add("story-measuring");
      stops = Array.from(container.querySelectorAll<HTMLElement>("[data-stop]"));
      const points = stops.map((el) => {
        const r = el.getBoundingClientRect();
        const dy = pendingShift(el, container);
        return { x: r.left + r.width / 2 - box.left, y: r.top + window.scrollY - top + r.height / 2 - dy };
      });
      if (points.length < 2) {
        container.classList.remove("story-measuring");
        return;
      }
      // Each stop's headline, as the extent of its rendered text lines.
      const headRange = document.createRange();
      const heads = stops.map((el, i): Box => {
        const head = el.closest("h1, h2, h3, p") ?? el;
        const dy = pendingShift(el, container);
        headRange.selectNodeContents(head);
        const b = { x1: points[i].x, y1: points[i].y, x2: points[i].x, y2: points[i].y };
        for (const r of Array.from(headRange.getClientRects())) {
          if (r.width < 1 || r.height < 1) continue;
          b.x1 = Math.min(b.x1, r.left - box.left);
          b.x2 = Math.max(b.x2, r.right - box.left);
          b.y1 = Math.min(b.y1, r.top + window.scrollY - top - dy);
          b.y2 = Math.max(b.y2, r.bottom + window.scrollY - top - dy);
        }
        return b;
      });

      // Route around everything on the page; see routeLine above.
      const w = box.width;
      const margin = parseFloat(getComputedStyle(container.querySelector(".shell") ?? container).paddingLeft) || 20;
      // Clear of the dot's glow (11px) on wide screens; on phones the page
      // margin is only ~20px, so the clearance shrinks to keep a lane there.
      const clearance = Math.max(8, Math.min(16, margin - 6));
      const obstacles = collectObstacles(container, [canvas, dotCanvas], { x: box.left, y: top }, w);
      container.classList.remove("story-measuring");
      const d = routeLine(points, heads, obstacles, w, container.scrollHeight, clearance, margin);
      line.setAttribute("d", d);

      total = line.getTotalLength();
      line.style.strokeDasharray = `${total}`;

      // Where along the line each stop sits (nearest point, in order).
      const steps = Math.max(400, Math.round(total / 3));
      stopLengths = [];
      let from = 0;
      for (const p of points) {
        let bestLen = from;
        let bestDist = Infinity;
        for (let k = Math.round((from / total) * steps); k <= steps; k++) {
          const len = (k / steps) * total;
          const q = line.getPointAtLength(len);
          const dist = Math.hypot(q.x - p.x, q.y - p.y);
          if (dist < bestDist) {
            bestDist = dist;
            bestLen = len;
          }
          if (bestDist < 1.5 && dist > 60) break;
        }
        stopLengths.push(bestLen);
        from = bestLen;
      }
      stopYs = points.map((p) => p.y);

      // Colour the line by the section beneath it: hard stops in a vertical gradient.
      const gradient = canvas.querySelector("linearGradient");
      if (gradient) {
        gradient.setAttribute("y2", String(container.scrollHeight));
        gradient.innerHTML = "";
        const bands = Array.from(container.querySelectorAll<HTMLElement>("[data-tone]"));
        const h = container.scrollHeight;
        for (const band of bands) {
          const r = band.getBoundingClientRect();
          const y1 = (r.top + window.scrollY - top) / h;
          const y2 = (r.bottom + window.scrollY - top) / h;
          const color = strokeFor[band.dataset.tone ?? "paper"] ?? strokeFor.paper;
          for (const offset of [y1, y2]) {
            const stop = document.createElementNS("http://www.w3.org/2000/svg", "stop");
            stop.setAttribute("offset", String(Math.min(1, Math.max(0, offset))));
            stop.setAttribute("stop-color", color);
            gradient.appendChild(stop);
          }
        }
      }
      update(true);
    };

    // Scroll drives the dot evenly along the line from one stop to the next,
    // so it travels each loop in full and rests on each period on arrival.
    const lengthAtY = (y: number) => {
      if (!stopYs.length) return 0;
      if (y <= stopYs[0]) return 0;
      const last = stopYs.length - 1;
      if (y >= stopYs[last]) return stopLengths[last];
      let i = 0;
      while (i < last - 1 && y >= stopYs[i + 1]) i++;
      const t = (y - stopYs[i]) / Math.max(1e-6, stopYs[i + 1] - stopYs[i]);
      return stopLengths[i] + t * (stopLengths[i + 1] - stopLengths[i]);
    };

    const update = (snap = false) => {
      if (!total) return;
      const box = container.getBoundingClientRect();
      const penY = window.innerHeight * 0.62 - box.top;
      const target = reduced ? total : lengthAtY(penY);
      current = snap ? target : current + (target - current) * 0.18;
      line.style.strokeDashoffset = `${total - current}`;

      // Magnetic snap: within reach of a stop, draw the dot exactly on it
      // rather than at the fixed viewport line, so "arriving" always reads
      // as one dot landing on the period, never two circles near each other.
      let drawLen = current;
      for (const len of stopLengths) {
        if (Math.abs(current - len) < 40) {
          drawLen = len;
          break;
        }
      }
      const p = line.getPointAtLength(drawLen);
      pen.setAttribute("transform", `translate(${p.x} ${p.y})`);
      pen.style.opacity = current > 1 && current < total - 1 ? "1" : "0";
      stops.forEach((el, i) => el.classList.toggle("is-lit", current >= stopLengths[i] - 2));
    };

    let raf = 0;
    const tick = () => {
      update();
      raf = requestAnimationFrame(tick);
    };
    build();
    if (!reduced) raf = requestAnimationFrame(tick);

    const rebuild = () => requestAnimationFrame(build);
    const observer = new ResizeObserver(rebuild);
    observer.observe(container);
    document.fonts?.ready.then(rebuild);
    window.addEventListener("resize", rebuild);
    // Late layout changes (the intro screen lifting, images arriving).
    window.addEventListener("load", rebuild);
    window.addEventListener("cubical:intro-done", rebuild);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", rebuild);
      window.removeEventListener("load", rebuild);
      window.removeEventListener("cubical:intro-done", rebuild);
    };
  }, []);

  return (
    <div ref={root} className="relative">
      {/*
        Two layers, both above section content (z-[2]): opaque cards and
        images used to sit on top of the line at z-[1] and swallow long
        stretches of it, so both the line and the travelling dot now live
        above everything a section draws, staying under the header/cursor/
        loader (z-70+). The route itself keeps clear of text, images and
        cards (see routeLine), so nothing needs to be masked out.
      */}
      <svg ref={svg} className="pointer-events-none absolute inset-x-0 top-0 z-[20] w-full" aria-hidden>
        <defs>
          <linearGradient id="story-tone" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1" />
        </defs>
        <path ref={path} fill="none" stroke="url(#story-tone)" strokeWidth="2" strokeLinecap="round" data-story-line />
      </svg>
      <svg ref={dotLayer} className="pointer-events-none absolute inset-x-0 top-0 z-30 w-full" aria-hidden>
        <g ref={dot} style={{ opacity: 0 }}>
          {/* Glow kept small: on narrow screens body copy runs nearly edge
              to edge, and a wide halo sat on top of words as the dot passed. */}
          <circle r="11" fill="#e1fc6d" opacity="0.25" />
          <circle r="8" fill="#e1fc6d" stroke="#101012" strokeWidth="2" />
        </g>
      </svg>
      {children}
    </div>
  );
}
