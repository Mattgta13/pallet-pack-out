import type { Box3D, BoxKind, Strap } from './geometry';
import { paintOrder, strapQuads } from './geometry';
import { shapeInBox, type Shape } from '../dieline';

const C30 = Math.cos(Math.PI / 6);

type Tones = { top: string; right: string; left: string; edge: string };
const UNIT: Tones = { top: 'var(--kraft)', right: 'var(--kraft-side)', left: 'var(--kraft-dark)', edge: '#6e4f2b' };
const ROT: Tones = { top: 'var(--rot)', right: 'var(--rot-side)', left: 'var(--rot-dark)', edge: '#22466b' };
const WOOD: Record<Exclude<BoxKind, 'unit'>, Tones> = {
  deck: { top: 'var(--wood-top)', right: 'var(--wood-side)', left: 'var(--wood-dark)', edge: 'var(--wood-edge)' },
  stringer: { top: 'var(--wood-side)', right: 'var(--wood-dark)', left: 'var(--wood-deep)', edge: 'var(--wood-edge)' },
  block: { top: 'var(--wood-side)', right: 'var(--wood-dark)', left: 'var(--wood-deep)', edge: 'var(--wood-edge)' },
};

/** Real poly strap is about ½"–¾" wide. */
const STRAP_W = 0.75;
/** Minimum on-screen gap between drawn sheet lines. */
const SHEET_LINE_PX = 3;

interface Label {
  /** World point to anchor at. */
  at: [number, number, number];
  text: string;
  dx?: number;
  dy?: number;
  anchor?: 'start' | 'middle' | 'end';
}

interface Props {
  boxes: Box3D[];
  straps?: Strap[];
  labels?: Label[];
  width: number;
  height: number;
  pad?: number;
  /** Thin edges for very many boxes. */
  edgeWidth?: number;
  /** Write "each line = N sheets" in the corner when sheet lines are thinned out. */
  sheetCaption?: boolean;
  /** Custom die line: stacks are drawn in its shape instead of as rectangles. */
  shape?: Shape | null;
  /** Dimension lines with arrows along the load's x (length), y (width) and z (height) edges, with these texts. */
  dims?: { x: string; y: string; z: string } | null;
  /** Draw every unit in the plain (not turned) colour. */
  oneColour?: boolean;
  /** Trailer / container box drawn around the load: floor and back walls behind, open edges in front. */
  frame?: { l: number; w: number; h: number } | null;
}

/** Isometric SVG drawing, scaled to fit the given box. Viewer looks from +x, +y, +z. */
export function Iso({ boxes, straps = [], labels = [], width, height, pad = 28, edgeWidth = 0.7, sheetCaption, shape, frame, dims, oneColour }: Props) {
  const proj = (x: number, y: number, z: number): [number, number] => [(x - y) * C30, (x + y) * 0.5 - z];

  // Fit to the view box.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const fitBoxes = frame ? [...boxes, { x: 0, y: 0, z: 0, l: frame.l, w: frame.w, h: frame.h }] : boxes;
  for (const b of fitBoxes)
    for (const [x, y, z] of [
      [b.x, b.y, b.z], [b.x + b.l, b.y, b.z], [b.x, b.y + b.w, b.z], [b.x + b.l, b.y + b.w, b.z],
      [b.x, b.y, b.z + b.h], [b.x + b.l, b.y + b.w, b.z + b.h], [b.x + b.l, b.y, b.z + b.h], [b.x, b.y + b.w, b.z + b.h],
    ]) {
      const [u, v] = proj(x, y, z);
      minX = Math.min(minX, u); maxX = Math.max(maxX, u);
      minY = Math.min(minY, v); maxY = Math.max(maxY, v);
    }
  // Room outside the load for the dimension lines and their numbers.
  if (dims) pad += 22;
  const k = Math.min((width - 2 * pad) / (maxX - minX || 1), (height - 2 * pad) / (maxY - minY || 1));
  const ox = (width - (maxX - minX) * k) / 2 - minX * k;
  const oy = (height - (maxY - minY) * k) / 2 - minY * k;
  const P = (x: number, y: number, z: number) => {
    const [u, v] = proj(x, y, z);
    return `${(ox + u * k).toFixed(2)},${(oy + v * k).toFixed(2)}`;
  };
  const poly = (...pts: string[]) => pts.join(' ');

  // Sheet lines: draw every Nth sheet so lines stay at least SHEET_LINE_PX apart.
  const sheetH = boxes.find((b) => b.sheetH)?.sheetH;
  const sheetStep = sheetH ? Math.max(1, Math.ceil(SHEET_LINE_PX / (sheetH * k))) : 0;

  // Units whose top is covered by another unit sitting on them (no die-line detail needed there).
  const units = shape ? boxes.filter((b) => b.kind === 'unit') : [];
  const covered = (b: Box3D) =>
    units.some((o) => o !== b && Math.abs(o.z - (b.z + b.h)) < 1e-6 && o.x < b.x + b.l && b.x < o.x + o.l && o.y < b.y + b.w && b.y < o.y + o.w);

  /** A stack in the die line's shape: visible walls back to front, sheet lines, then the top with its cut and crease lines. */
  const shapedBox = (b: Box3D, c: Tones, st: { stroke: string; strokeWidth: number }) => {
    const sh = shapeInBox(shape!, b, b.q ?? 0);
    const o = sh.outline;
    const n = o.length;
    let a2 = 0;
    for (let j = 0; j < n; j++) a2 += o[j][0] * o[(j + 1) % n][1] - o[(j + 1) % n][0] * o[j][1];
    const { z, h } = b;
    const walls: { p: [number, number]; q: [number, number]; key: number; right: boolean }[] = [];
    const vis: boolean[] = [];
    for (let j = 0; j < n; j++) {
      const p = o[j], q = o[(j + 1) % n];
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const nx = a2 > 0 ? dy : -dy, ny = a2 > 0 ? -dx : dx; // outward normal
      const v = nx + ny > 1e-9;
      vis.push(v);
      if (v) walls.push({ p, q, key: p[0] + p[1] + q[0] + q[1], right: nx > ny });
    }
    walls.sort((u, v) => u.key - v.key);
    const step = b.sheetH && sheetStep ? b.sheetH * sheetStep : 0;
    const zs: number[] = [];
    if (step) for (let zz = z + step; zz < z + h - step * 0.5; zz += step) zs.push(zz);
    const els: JSX.Element[] = [];
    walls.forEach((w, j) => {
      const fill = w.right ? c.right : c.left;
      els.push(<polygon key={`w${j}`} points={poly(P(w.p[0], w.p[1], z), P(w.q[0], w.q[1], z), P(w.q[0], w.q[1], z + h), P(w.p[0], w.p[1], z + h))} fill={fill} stroke={fill} strokeWidth={0.4} strokeLinejoin="round" />);
      if (zs.length) els.push(<path key={`l${j}`} d={zs.map((zz) => `M${P(w.p[0], w.p[1], zz)}L${P(w.q[0], w.q[1], zz)}`).join('')} stroke={c.edge} strokeOpacity={0.35} strokeWidth={0.45} fill="none" />);
    });
    // Silhouette: bottom edge of the visible walls and vertical edges at corners.
    let bottom = '';
    let corners = '';
    for (let j = 0; j < n; j++) {
      if (!vis[j]) continue;
      const p = o[j], q = o[(j + 1) % n];
      bottom += `M${P(p[0], p[1], z)}L${P(q[0], q[1], z)}`;
      const prev = (j - 1 + n) % n;
      const r = o[prev];
      const t1 = Math.atan2(p[1] - r[1], p[0] - r[0]), t2 = Math.atan2(q[1] - p[1], q[0] - p[0]);
      let turn = Math.abs(t2 - t1);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (!vis[prev] || turn > Math.PI / 7) corners += `M${P(p[0], p[1], z)}L${P(p[0], p[1], z + h)}`;
      if (!vis[(j + 1) % n]) corners += `M${P(q[0], q[1], z)}L${P(q[0], q[1], z + h)}`;
    }
    els.push(<path key="sil" d={bottom + corners} stroke={c.edge} strokeWidth={st.strokeWidth} fill="none" strokeLinejoin="round" />);
    const top = z + h;
    els.push(<polygon key="top" points={poly(...o.map(([x, y]) => P(x, y, top)))} fill={c.top} stroke={c.edge} strokeWidth={st.strokeWidth} strokeLinejoin="round" />);
    // Cut and crease lines on visible tops that are big enough to read.
    if (!covered(b) && Math.min(b.l, b.w) * k > 18) {
      const line = (ls: [number, number][][]) => ls.map((l) => l.map(([x, y], m) => `${m ? 'L' : 'M'}${P(x, y, top)}`).join('')).join('');
      els.push(<path key="cut" d={line(sh.cut)} stroke="var(--die-cut)" strokeOpacity={0.75} strokeWidth={0.6} fill="none" />);
      if (sh.crease.length) els.push(<path key="crease" d={line(sh.crease)} stroke="var(--die-crease)" strokeOpacity={0.8} strokeWidth={0.55} strokeDasharray="2.5 1.8" fill="none" />);
    }
    return els;
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={frame ? '3D view of the trailer load' : '3D view of the pallet load'}>
      {frame && (
        <g className="frame-back">
          <polygon points={poly(P(0, 0, 0), P(frame.l, 0, 0), P(frame.l, frame.w, 0), P(0, frame.w, 0))} fill="var(--trailer-floor)" stroke="var(--trailer-edge)" strokeWidth={0.8} />
          <polygon points={poly(P(0, 0, 0), P(0, frame.w, 0), P(0, frame.w, frame.h), P(0, 0, frame.h))} fill="var(--trailer-wall)" stroke="var(--trailer-edge)" strokeWidth={0.8} />
          <polygon points={poly(P(0, 0, 0), P(frame.l, 0, 0), P(frame.l, 0, frame.h), P(0, 0, frame.h))} fill="var(--trailer-wall-2)" stroke="var(--trailer-edge)" strokeWidth={0.8} />
        </g>
      )}
      {paintOrder(boxes).map((b, i) => {
        const c = b.kind === 'unit' ? (b.rot && !oneColour ? ROT : UNIT) : WOOD[b.kind];
        const { x, y, z, l, w, h } = b;
        const st = { stroke: c.edge, strokeWidth: b.kind === 'unit' ? edgeWidth : 0.5, strokeLinejoin: 'round' as const };
        if (shape && b.kind === 'unit') return <g key={i}>{shapedBox(b, c, st)}</g>;
        const lines: JSX.Element[] = [];
        if (b.sheetH && sheetStep) {
          const step = b.sheetH * sheetStep;
          for (let zz = z + step, j = 0; zz < z + h - step * 0.5; zz += step, j++) {
            lines.push(
              <polyline key={j} points={poly(P(x, y + w, zz), P(x + l, y + w, zz), P(x + l, y, zz))} fill="none" stroke={c.edge} strokeOpacity={0.35} strokeWidth={0.45} />,
            );
          }
        }
        return (
          <g key={i}>
            <polygon points={poly(P(x, y + w, z), P(x + l, y + w, z), P(x + l, y + w, z + h), P(x, y + w, z + h))} fill={c.left} {...st} />
            <polygon points={poly(P(x + l, y, z), P(x + l, y + w, z), P(x + l, y + w, z + h), P(x + l, y, z + h))} fill={c.right} {...st} />
            <polygon points={poly(P(x, y, z + h), P(x + l, y, z + h), P(x + l, y + w, z + h), P(x, y + w, z + h))} fill={c.top} {...st} />
            {lines}
          </g>
        );
      })}

      {/* Straps: over the top of the load and down its front faces, edge to edge. */}
      {straps.map((st, i) => (
        <g key={`s${i}`} className="strap">
          {strapQuads(boxes, st, STRAP_W).map((q, j) => (
            <polygon key={j} points={poly(...q.map((p) => P(...p)))} fill="var(--strap)" stroke="var(--strap-edge)" strokeWidth={0.5} strokeLinejoin="round" />
          ))}
        </g>
      ))}

      {frame && (
        <path
          d={`M${P(0, frame.w, frame.h)}L${P(frame.l, frame.w, frame.h)}L${P(frame.l, 0, frame.h)}M${P(frame.l, frame.w, frame.h)}L${P(frame.l, frame.w, 0)}M${P(0, frame.w, 0)}L${P(0, frame.w, frame.h)}M${P(frame.l, 0, 0)}L${P(frame.l, 0, frame.h)}`}
          fill="none"
          stroke="var(--trailer-edge)"
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />
      )}

      {labels.map((lb, i) => {
        const [sx, sy] = P(...lb.at).split(',').map(Number);
        return (
          <text key={i} className="dim" x={sx + (lb.dx ?? 0)} y={sy + (lb.dy ?? 0)} textAnchor={lb.anchor ?? 'middle'}>
            {lb.text}
          </text>
        );
      })}
      {dims && boxes.length > 0 && dimLines(boxes, dims, (x, y, z) => P(x, y, z).split(',').map(Number) as [number, number])}
      {sheetCaption && sheetStep > 1 && (
        <text x={8} y={height - 8} fontSize={9.5} fill="var(--ink-2)">
          Each line = {sheetStep} sheets
        </text>
      )}
    </svg>
  );
}

type Pt = [number, number];

/**
 * Dimension lines for the product stack: its length and width measured along the two
 * front bottom edges, drawn on the floor just outside the pallet, and the overall height
 * (floor to top) up the right-hand corner. Each has extension lines, arrowheads and its number.
 */
function dimLines(boxes: Box3D[], text: { x: string; y: string; z: string }, S: (x: number, y: number, z: number) => Pt) {
  const bb = (bs: Box3D[]) => {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const b of bs) {
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); z0 = Math.min(z0, b.z);
      x1 = Math.max(x1, b.x + b.l); y1 = Math.max(y1, b.y + b.w); z1 = Math.max(z1, b.z + b.h);
    }
    return { x0, y0, z0, x1, y1, z1 };
  };
  const all = bb(boxes);
  const units = boxes.filter((b) => b.kind === 'unit');
  const st = units.length ? bb(units) : all;
  const GAP = 3, OFF = 13, OVER = 3, HEAD = 5, HALF = 2;
  const add = (p: Pt, n: Pt, d: number): Pt => [p[0] + n[0] * d, p[1] + n[1] * d];
  /** Line A–B with arrowheads; extension lines from the measured points a, b; number beside the middle. */
  const dim = (a: Pt, b: Pt, A: Pt, B: Pt, n: Pt, label: string, anchor: 'start' | 'end', key: string) => {
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const u: Pt = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
    const head = (tip: Pt, dir: number) => {
      const base: Pt = [tip[0] - u[0] * HEAD * dir, tip[1] - u[1] * HEAD * dir];
      return `${tip[0]},${tip[1]} ${base[0] - u[1] * HALF},${base[1] + u[0] * HALF} ${base[0] + u[1] * HALF},${base[1] - u[0] * HALF}`;
    };
    const ext = (p: Pt, q: Pt) => {
      const v: Pt = [q[0] - p[0], q[1] - p[1]];
      const m = Math.hypot(v[0], v[1]);
      if (m < GAP + 1) return '';
      const e: Pt = [v[0] / m, v[1] / m];
      const s0 = add(p, e, GAP), s1 = add(q, e, OVER);
      return `M${s0[0]},${s0[1]}L${s1[0]},${s1[1]}`;
    };
    const mid = add([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], n, 9);
    return (
      <g key={key} className="dimline">
        <path d={ext(a, A) + ext(b, B) + `M${A[0]},${A[1]}L${B[0]},${B[1]}`} stroke="var(--ink-2)" strokeWidth={0.7} fill="none" />
        <polygon points={head(A, -1)} fill="var(--ink-2)" />
        <polygon points={head(B, 1)} fill="var(--ink-2)" />
        <text className="dim" x={mid[0]} y={mid[1] + 3.5} textAnchor={anchor}>{label}</text>
      </g>
    );
  };
  // Screen directions of world +x and +y (outward from the two visible faces).
  const o = S(0, 0, 0);
  const dir = (p: Pt): Pt => { const v: Pt = [p[0] - o[0], p[1] - o[1]]; const m = Math.hypot(v[0], v[1]) || 1; return [v[0] / m, v[1] / m]; };
  const ny = dir(S(0, 1, 0)), nx = dir(S(1, 0, 0));
  const yOut = Math.max(all.y1, st.y1), xOut = Math.max(all.x1, st.x1);
  // Every measured point sits on an edge of the pallet or stack, and its extension line runs
  // along a world axis (+y for length, +x for width and height), so it stays in perspective.
  const z0 = all.z0;
  const l0 = S(st.x0, yOut, z0), l1 = S(st.x1, yOut, z0);
  const w0 = S(xOut, st.y0, z0), w1 = S(xOut, st.y1, z0);
  const h0 = S(xOut, st.y0, z0), h1 = S(st.x1, st.y0, st.z1);
  // Height line: both ends pushed out along +x to the same spot, so the line stays vertical.
  const hTop = S(xOut, st.y0, st.z1);
  return (
    <g>
      {dim(l0, l1, add(l0, ny, OFF), add(l1, ny, OFF), ny, text.x, 'end', 'dx')}
      {dim(w0, w1, add(w0, nx, OFF), add(w1, nx, OFF), nx, text.y, 'start', 'dy')}
      {dim(h0, h1, add(h0, nx, OFF + 8), add(hTop, nx, OFF + 8), [1, 0], text.z, 'start', 'dz')}
    </g>
  );
}
