// Live schematic drawing. IEC runs top to bottom. ANSI runs left to right.
// Symbols follow the book style in the task contract.
//
// Single-phase winding motors (TEMRİN 19) follow the book pages:
//   IEC  - one F2 fuse feeds both K1 poles through a node, the winding stacks
//          (Ana Sargı / Yardımcı Sargı + C1-C2 + SA) hang straight below the poles
//          inside a dashed box with a legend.
//   ANSI - the windings are ladder rungs on the same R / Mp rails as the control
//          rung, each starting with the M contact. No separate power section.
import type { CSSProperties, ReactNode } from 'react';
import type { SchEl, Schematic } from './model';
import { BOOK_GLYPHS, BookGlyph } from './bookGlyphs';
import { GLYPH_GEOM } from './glyphGeom';

export type Norm = 'IEC' | 'ANSI';

const INK = '#1c1c1e';
const PAPER = '#efe9d6';
const BOX_RED = '#d9392b';
const FS = 15;
// Wire width. Mutable: the single-phase winding page draws thinner wires (set per render).
let SW = 2.4;
// Timer symbol delay mode, set per render from the schematic model.
let timerOff = false;
let shadeForEl: ((el: SchEl) => string | null) | null = null;
let motorShadeNow: string | null = null;
let termikShadeNow: string | null = null;
// Dashed column guide x positions for the current IEC render (label placement).
let IEC_SEPS: number[] = [];
const SWB = 3;
const HALO = 5;
// Distance from a main column to its parallel (bypass) lane in the IEC drawing.
const PAR_DX = 64;
// Uniform glyph scale for every traced symbol, in code units per viewBox unit.
// One constant for IEC and ANSI, for every symbol kind. Slots never resize a glyph.
const GLYPH_SCALE = 0.075;

function T(
  x: number,
  y: number,
  s: string,
  anchor: 'start' | 'middle' | 'end' = 'middle',
  fs: number = FS,
  rot: number = 0,
  fill: string = INK,
) {
  if (!s) return null;
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={fs}
      fill={fill}
      fontFamily="system-ui, sans-serif"
      fontWeight={600}
      stroke={PAPER}
      strokeWidth={HALO}
      transform={rot ? `rotate(${rot} ${x} ${y})` : undefined}
      style={{ pointerEvents: 'none' }}
      paintOrder="stroke"
      strokeLinejoin="round"
    >
      {s}
    </text>
  );
}

// Open terminal circle, as drawn on the winding / capacitor / SA terminals in the book.
function term(x: number, y: number, k?: string) {
  return <circle key={k} cx={x} cy={y} r={2.8} fill={PAPER} stroke={INK} strokeWidth={1.5} />;
}

// Motor glyphs: the full supplied assets (ring, leads, baked terminal and
// M 3~ / M 1~ labels). Ring centre and top lead-tip x positions are measured
// from the source SVGs (raster scan). The motor block wires to the tips.
const MOTOR_RING: Record<string, { cx: number; cy: number; r: number; topTips: number[]; topY: number; bbox: [number, number, number, number] }> = {
  iecMotor: { cx: 676.5, cy: 597, r: 340.5, topTips: [235, 678, 1118], topY: 16.17, bbox: [16.1, 16.17, 1392, 1178.49] },
  iecMotor1: { cx: 676, cy: 598, r: 340, topTips: [235, 1116.5], topY: 16.09, bbox: [16, 16.09, 1349.77, 1179.77] },
  ansiMotor: { cx: 469.5, cy: 597, r: 339.5, topTips: [27, 471, 910], topY: 16.1, bbox: [16.38, 16.1, 1106.84, 1177.98] },
  ansiMotor1: { cx: 678, cy: 597, r: 339, topTips: [237.5, 1117.5], topY: 15.84, bbox: [16.23, 15.84, 1272.96, 1178.63] },
};

function placedMotor(
  key: string,
  mx: number,
  my: number,
): { node: ReactNode; topTip: (i: number) => [number, number]; ringR: number } | null {
  const res = placedMotorInner(key, mx, my);
  if (!res || !motorShadeNow) return res;
  return {
    ...res,
    node: (
      <g className="schCur" style={{ '--sch': motorShadeNow } as CSSProperties}>
        {res.node}
      </g>
    ),
  };
}

function placedMotorInner(
  key: string,
  mx: number,
  my: number,
): { node: ReactNode; topTip: (i: number) => [number, number]; ringR: number } | null {
  const d = BOOK_GLYPHS[key];
  const m = MOTOR_RING[key];
  if (!d || !m) return null;
  const s = GLYPH_SCALE;
  const tx = mx - s * m.cx;
  const ty = my - s * m.cy;
  return {
    node: (
      <g data-glyph={key}>
        <BookGlyph def={d} x={tx} y={ty} scale={s} sw={SW / GLYPH_SCALE} />
      </g>
    ),
    topTip: (i: number): [number, number] => [tx + s * (m.topTips[i] ?? m.cx), ty + s * m.topY],
    ringR: s * m.r,
  };
}

// Current-view wrapper for directly drawn groups (heater boxes sit outside
// iecGlyph/ansiGlyph, so they need the same schCur group placedMotor uses).
function schCurWrap(shade: string | null, children: ReactNode): ReactNode {
  if (!shade) return <>{children}</>;
  return (
    <g className="schCur" style={{ '--sch': shade } as CSSProperties}>
      {children}
    </g>
  );
}

/* ==================== Winding-motor parts (drawn symbols, no traced glyph) ==================== */

// Book labels, one string per rotated line (the auxiliary label is on two lines).
const WIND_LABEL = { U: ['Ana Sargı'], V: ['Yardımcı', 'Sargı'] } as const;

// IEC (vertical). Winding scroll with the book label rotated along it.
// side picks the label side: main winding 'left', auxiliary winding 'right'.
// terms: draw open terminal circles + names at both ends (single-phase page).
function windingIEC(
  x: number,
  yTop: number,
  yBot: number,
  label: string | readonly string[],
  k?: string,
  side: 'left' | 'right' = 'left',
  terms?: [string, string],
) {
  const mid = (yTop + yBot) / 2;
  const lines = typeof label === 'string' ? [label] : label;
  const body = Math.min(64, yBot - yTop - 20);
  const y0 = mid - body / 2;
  const y1 = mid + body / 2;
  const n = side === 'left' ? 4 : 5;
  const seg = body / n;
  const amp = 9;
  const coil = `M ${x} ${y0}` + ` a ${amp} ${seg / 2} 0 0 1 0 ${seg}`.repeat(n);
  const lx = side === 'left' ? x - 17 : x + 35;
  return (
    <g key={k}>
      <path d={`M ${x} ${yTop} V ${y0} M ${x} ${y1} V ${yBot}`} stroke={INK} strokeWidth={SW} fill="none" />
      <path d={coil} stroke={INK} strokeWidth={SW + 0.8} fill="none" />
      {lines.map((s, i) => (
        <g key={`wl-${i}`}>{T(lx + i * 19, mid, s, 'middle', 13, -90)}</g>
      ))}
      {terms && (
        <>
          {term(x, yTop)}
          {term(x, yBot)}
          {T(x + 7, yTop + 4, terms[0], 'start', 12.5)}
          {T(x + 7, yBot + 4, terms[1], 'start', 12.5)}
        </>
      )}
    </g>
  );
}

// Horizontal winding (TEMRİN 20 IEC yardımcı sargı / ANSI aux vertical rung
// drawn horizontal in the aux row): flow left→right, label below.
function windingH(xL: number, xR: number, y: number, label: string, k?: string) {
  const mid = (xL + xR) / 2;
  return (
    <g key={k}>
      <path d={`M ${xL} ${y} H ${mid - 20} M ${mid + 20} ${y} H ${xR}`} stroke={INK} strokeWidth={SW} fill="none" />
      <path
        d={`M ${mid - 20} ${y} q 5 -10 10 0 q 5 10 10 0 q 5 -10 10 0 q 5 10 10 0`}
        stroke={INK}
        strokeWidth={SW}
        fill="none"
      />
      {T(mid, y + 24, label, 'middle', 11)}
    </g>
  );
}

// ANSI (horizontal). Four humps, label under the coil, optional terminal circles above.
function windingANSI(xL: number, xR: number, y: number, label: string, k?: string, terms?: [string, string]) {
  const mid = (xL + xR) / 2;
  const n = 4;
  const hw = 11.5;
  const x0 = mid - (n * hw) / 2;
  const coil = `M ${x0} ${y}` + ` a ${hw / 2} 8 0 0 1 ${hw} 0`.repeat(n);
  return (
    <g key={k}>
      <path d={`M ${xL} ${y} H ${x0} M ${x0 + n * hw} ${y} H ${xR}`} stroke={INK} strokeWidth={SW} fill="none" />
      <path d={coil} stroke={INK} strokeWidth={SW} fill="none" />
      {T(mid, y + 26, label, 'middle', 12)}
      {terms && (
        <>
          {term(xL, y)}
          {term(xR, y)}
          {T(xL, y - 10, terms[0], 'middle', 11)}
          {T(xR, y - 10, terms[1], 'middle', 11)}
        </>
      )}
    </g>
  );
}

function capacitorIEC(x: number, yTop: number, yBot: number, k?: string, terminals: boolean = false) {
  const mid = (yTop + yBot) / 2;
  const half = terminals ? 9 : 14;
  return (
    <g key={k}>
      <path
        d={`M ${x} ${yTop} V ${mid - 4} M ${x - half} ${mid - 4} H ${x + half} M ${x - half} ${mid + 4} H ${x + half} M ${x} ${mid + 4} V ${yBot}`}
        stroke={INK}
        strokeWidth={SW}
        fill="none"
      />
      {terminals ? (
        <>
          {term(x, yTop)}
          {term(x, yBot)}
          {T(x + 7, yTop + 4, 'C1', 'start', 12.5)}
          {T(x + 7, yBot + 4, 'C2', 'start', 12.5)}
        </>
      ) : (
        <>
          {T(x + 18, mid - 2, 'C1', 'start', 11)}
          {T(x + 18, mid + 14, 'C2', 'start', 11)}
        </>
      )}
    </g>
  );
}

function capacitorANSI(xL: number, xR: number, y: number, k?: string, terminals: boolean = false) {
  const mid = (xL + xR) / 2;
  return (
    <g key={k}>
      <path
        d={`M ${xL} ${y} H ${mid - 4} M ${mid - 4} ${y - 10} V ${y + 10} M ${mid + 4} ${y - 10} V ${y + 10} M ${mid + 4} ${y} H ${xR}`}
        stroke={INK}
        strokeWidth={SW}
        fill="none"
      />
      {terminals ? (
        <>
          {term(xL, y)}
          {term(xR, y)}
          {T(xL, y - 10, 'C1', 'middle', 11)}
          {T(xR, y - 10, 'C2', 'middle', 11)}
        </>
      ) : (
        <>
          {T(mid - 12, y - 14, 'C1', 'end', 11)}
          {T(mid + 12, y - 14, 'C2', 'start', 11)}
        </>
      )}
    </g>
  );
}

// Centrifugal switch SA. terminals: normally-open blade between two open circles.
function saIEC(x: number, yTop: number, yBot: number, k?: string, terminals: boolean = false) {
  const mid = (yTop + yBot) / 2;
  if (terminals) {
    const h = yBot - yTop;
    const ya = yTop + 0.2 * h;
    const yh = yTop + 0.55 * h;
    return (
      <g key={k}>
        <path
          d={`M ${x} ${yTop} V ${ya} M ${x} ${yBot} V ${yh} M ${x} ${yh} L ${x + 8} ${ya + 3}`}
          stroke={INK}
          strokeWidth={SW}
          fill="none"
        />
        {term(x, yTop)}
        {term(x, yBot)}
        {T(x + 14, yTop + 0.4 * h + 5, 'SA', 'start', 12.5)}
      </g>
    );
  }
  return (
    <g key={k}>
      <path d={`M ${x} ${yTop} V ${mid - 8} M ${x} ${mid + 16} V ${yBot}`} stroke={INK} strokeWidth={SW} fill="none" />
      <path d={`M ${x} ${mid - 8} L ${x + 16} ${mid + 8} L ${x} ${mid + 16}`} stroke={INK} strokeWidth={SW} fill="none" />
      <circle cx={x} cy={mid - 8} r={3} fill={PAPER} stroke={INK} strokeWidth={SW} />
      {T(x + 20, mid + 6, 'SA', 'start', 12)}
    </g>
  );
}

function saANSI(xL: number, xR: number, y: number, k?: string, terminals: boolean = false) {
  const mid = (xL + xR) / 2;
  if (terminals) {
    return (
      <g key={k}>
        <path d={`M ${xL} ${y} L ${xR - 9} ${y - 14}`} stroke={INK} strokeWidth={SW} fill="none" />
        {term(xL, y)}
        {term(xR, y)}
        {T(mid, y - 20, 'SA', 'middle', 12)}
      </g>
    );
  }
  return (
    <g key={k}>
      <path d={`M ${xL} ${y} H ${mid - 12} M ${mid + 12} ${y} H ${xR}`} stroke={INK} strokeWidth={SW} fill="none" />
      <path d={`M ${mid - 12} ${y} L ${mid + 2} ${y + 12} L ${mid + 12} ${y}`} stroke={INK} strokeWidth={SW} fill="none" />
      <circle cx={mid - 12} cy={y} r={3} fill={PAPER} stroke={INK} strokeWidth={SW} />
      {T(mid + 4, y - 16, 'SA', 'middle', 12)}
    </g>
  );
}

/* ---- IEC winding stacks: layout + drawing (single-phase page) ---- */

type WindKind = 'winding' | 'capacitor' | 'saContact';
// Book spacing between the terminal circles (code units).
const WIND_LEN: Record<WindKind, number> = { winding: 114, capacitor: 36, saContact: 75 };
const WIND_GAP: Record<WindKind, number> = { winding: 57, capacitor: 57, saContact: 32 };

interface WindItem {
  el: SchEl;
  kind: WindKind;
  y0: number;
  y1: number;
}
interface WindCol {
  term: 'U' | 'V';
  x: number;
  items: WindItem[];
  end: number;
}

// Elements run top to bottom; y0/y1 are their two terminal circles.
function windStackLayout(els: SchEl[], top: number): { items: WindItem[]; end: number } {
  const items: WindItem[] = [];
  let y = top;
  els.forEach((el, i) => {
    const kind = el.kind as WindKind;
    const y0 = i === 0 ? y : y + WIND_GAP[kind];
    items.push({ el, kind, y0, y1: y0 + WIND_LEN[kind] });
    y = y0 + WIND_LEN[kind];
  });
  return { items, end: y };
}

function windStacksIEC(cols: WindCol[], nY: number, top: number): ReactNode {
  if (cols.length === 0) return null;
  const xs = cols.map((c) => c.x);
  const left = Math.min(...xs) - 38;
  const right = Math.max(...xs) + 65;
  const boxTop = top - 24;
  const boxBot = nY - 30;
  const legend: string[] = [];
  if (cols.some((c) => c.items.some((i) => i.kind === 'capacitor'))) legend.push('C1 - C2 : Kondansatör');
  if (cols.some((c) => c.items.some((i) => i.kind === 'saContact'))) legend.push('SA : Santrifüj ( Merkezkaç )', 'Anahtar');
  const ly = boxBot - 5.5 - (legend.length - 1) * 18;
  const indent = (s: string) => (s === 'Anahtar' ? 75 : s.startsWith('SA') ? 41 : 5);
  return (
    <g key="iec-windstacks">
      <rect
        x={left}
        y={boxTop}
        width={right - left}
        height={boxBot - boxTop}
        fill="none"
        stroke={BOX_RED}
        strokeWidth={1.6}
        strokeDasharray="6 4"
      />
      {legend.map((s, i) => (
        <g key={`iec-leg-${i}`}>{T(right + indent(s), ly + i * 18, s, 'start', 12.5, 0, BOX_RED)}</g>
      ))}
      {cols.map((c) => (
        <g key={`iec-wstack-${c.term}`}>
          {c.items.map((it, i) => {
            const kk = `iec-wst-${c.term}-${i}-${it.el.key}`;
            let sym: ReactNode = null;
            if (it.kind === 'winding') {
              sym = windingIEC(c.x, it.y0, it.y1, WIND_LABEL[c.term], kk, c.term === 'U' ? 'left' : 'right', c.term === 'U' ? ['U1', 'U2'] : ['Z1', 'Z2']);
            } else if (it.kind === 'capacitor') {
              sym = capacitorIEC(c.x, it.y0, it.y1, kk, true);
            } else {
              sym = saIEC(c.x, it.y0, it.y1, kk, true);
            }
            return (
              <g key={`${kk}-g`}>
                {i > 0 && <path d={`M ${c.x} ${c.items[i - 1].y1} V ${it.y0}`} stroke={INK} strokeWidth={SW} fill="none" />}
                {sym}
              </g>
            );
          })}
          <path d={`M ${c.x} ${c.end} V ${nY}`} stroke={INK} strokeWidth={SW} fill="none" />
          <circle cx={c.x} cy={nY} r={3.2} fill={INK} stroke="none" />
        </g>
      ))}
    </g>
  );
}

/* ---- ANSI winding rung (single-phase page): M contact, then the winding parts ---- */

function windRungANSI(
  t: 'U' | 'V',
  y: number,
  xL: number,
  xMp: number,
  contactRef: string | string[],
  els: SchEl[],
): ReactNode {
  const refs = Array.isArray(contactRef) ? contactRef : [contactRef];
  const xC = xL + 100;
  const contactOf = (ref: string, k: string) =>
    ({
      kind: 'contactNO',
      device: 'M',
      key: k,
      t1: '',
      t2: '',
      refIec: '',
      refAnsi: ref,
    }) as unknown as SchEl;
  const wire = (a: number, b: number, k: string, yy = y) => (
    <path key={k} d={`M ${a} ${yy} H ${b}`} stroke={INK} strokeWidth={SW} fill="none" />
  );
  const parts: ReactNode[] = [
    wire(xL, xC - 30, 'w-in'),
    ansiGlyph(contactOf(refs[0], `ansi-windc-${t}-0`), y, xC - 30, xC + 30, `ansi-windc-${t}-0`),
  ];
  if (refs.length > 1) {
    const yP = y + 66;
    parts.push(
      <path
        key={`ansi-windc-${t}-par`}
        d={`M ${xL} ${y} V ${yP} H ${xC - 30} M ${xC + 30} ${yP} V ${y}`}
        stroke={INK}
        strokeWidth={SW}
        fill="none"
      />,
      ansiGlyph(contactOf(refs[1], `ansi-windc-${t}-1`), yP, xC - 30, xC + 30, `ansi-windc-${t}-1`),
      <circle key={`ansi-windc-${t}-dot`} cx={xC + 30} cy={y} r={3.2} fill={INK} stroke="none" />,
    );
  }
  let x = xC + 30;
  els.forEach((el, i) => {
    const kk = `ansi-wind-${t}-${i}-${el.key}`;
    if (el.kind === 'winding') {
      const x0 = x + 48;
      const x1 = x0 + 90;
      parts.push(wire(x, x0, `${kk}-w`), windingANSI(x0, x1, y, WIND_LABEL[t].join(' '), kk, t === 'U' ? ['U1', 'U2'] : ['Z1', 'Z2']));
      x = x1;
    } else if (el.kind === 'capacitor') {
      const x0 = x + 56;
      const x1 = x0 + 44;
      parts.push(wire(x, x0, `${kk}-w`), capacitorANSI(x0, x1, y, kk, true));
      x = x1;
    } else if (el.kind === 'saContact') {
      const x0 = x + 40;
      const x1 = x0 + 34;
      parts.push(wire(x, x0, `${kk}-w`), saANSI(x0, x1, y, kk, true));
      x = x1;
    }
  });
  parts.push(wire(x, xMp, 'w-out'));
  return (
    <g key={`ansi-windrung-${t}`}>
      {parts}
      <circle cx={xL} cy={y} r={3.2} fill={INK} stroke="none" />
      <circle cx={xMp} cy={y} r={3.2} fill={INK} stroke="none" />
    </g>
  );
}

interface Anchored {
  node: ReactNode;
  topX: number;
  topY: number;
  botX: number;
  botY: number;
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  bbox: [number, number, number, number];
}

// Anchored placement: a clean glyph is placed so its terminal points
// (from GLYPH_GEOM) sit on the wire. Leads then touch the symbol exactly,
// whatever the glyph internal geometry is.
function anchoredIEC(key: string, x: number, yTop: number, yBot: number, _maxW: number): Anchored | null {
  const d = BOOK_GLYPHS[key];
  const g = GLYPH_GEOM[key];
  if (!d || !g) return null;
  // Uniform scale for every glyph. The slot only positions the symbol.
  const s = GLYPH_SCALE;
  const tx = x - s * g.top[0];
  const ty = (yTop + yBot) / 2 - s * ((g.top[1] + g.bot[1]) / 2);
  return {
    node: (
      <g data-glyph={key}>
        <BookGlyph def={d} x={tx} y={ty} scale={s} sw={SW / GLYPH_SCALE} />
      </g>
    ),
    topX: x,
    topY: ty + s * g.top[1],
    botX: tx + s * g.bot[0],
    botY: ty + s * g.bot[1],
    leftX: tx + s * g.left[0],
    leftY: ty + s * g.left[1],
    rightX: tx + s * g.right[0],
    rightY: ty + s * g.right[1],
    bbox: [tx + s * g.bbox[0], ty + s * g.bbox[1], tx + s * g.bbox[2], ty + s * g.bbox[3]],
  };
}

function anchoredANSIFlat(key: string, y: number, xL: number, xR: number, _maxH: number): Anchored | null {
  const d = BOOK_GLYPHS[key];
  const g = GLYPH_GEOM[key];
  if (!d || !g) return null;
  const s = GLYPH_SCALE;
  const tx = (xL + xR) / 2 - s * ((g.left[0] + g.right[0]) / 2);
  const ty = y - s * ((g.left[1] + g.right[1]) / 2);
  return {
    node: (
      <g data-glyph={key}>
        <BookGlyph def={d} x={tx} y={ty} scale={s} sw={SW / GLYPH_SCALE} />
      </g>
    ),
    topX: tx + s * g.top[0],
    topY: ty + s * g.top[1],
    botX: tx + s * g.bot[0],
    botY: ty + s * g.bot[1],
    leftX: tx + s * g.left[0],
    leftY: ty + s * g.left[1],
    rightX: tx + s * g.right[0],
    rightY: ty + s * g.right[1],
    bbox: [tx + s * g.bbox[0], ty + s * g.bbox[1], tx + s * g.bbox[2], ty + s * g.bbox[3]],
  };
}

// Rotated glyphs: source top terminal points right, source bottom points left.
function anchoredANSIRot(key: string, y: number, xL: number, xR: number, _maxH: number): Anchored | null {
  const d = BOOK_GLYPHS[key];
  const g = GLYPH_GEOM[key];
  if (!d || !g) return null;
  const s = GLYPH_SCALE;
  const cx = (xL + xR) / 2;
  const aMidU = (g.top[0] + g.bot[0]) / 2;
  const aMidV = (g.top[1] + g.bot[1]) / 2;
  const scr = (p: [number, number]): [number, number] => [cx - s * (p[1] - aMidV), y + s * (p[0] - aMidU)];
  const rTop = scr(g.top);
  const rBot = scr(g.bot);
  const corners = [
    scr([g.bbox[0], g.bbox[1]]),
    scr([g.bbox[2], g.bbox[1]]),
    scr([g.bbox[0], g.bbox[3]]),
    scr([g.bbox[2], g.bbox[3]]),
  ];
  return {
    node: (
      <g data-glyph={key} transform={`translate(${cx} ${y}) rotate(90) translate(${-s * aMidU} ${-s * aMidV})`}>
        <BookGlyph def={d} x={0} y={0} scale={s} sw={SW / GLYPH_SCALE} />
      </g>
    ),
    topX: rTop[0],
    topY: rTop[1],
    botX: rBot[0],
    botY: rBot[1],
    leftX: rBot[0],
    leftY: rBot[1],
    rightX: rTop[0],
    rightY: rTop[1],
    bbox: [
      Math.min(...corners.map((c) => c[0])),
      Math.min(...corners.map((c) => c[1])),
      Math.max(...corners.map((c) => c[0])),
      Math.max(...corners.map((c) => c[1])),
    ],
  };
}

function laneAssign(pars: { from: number; to: number }[]): number[] {
  const lanes: { from: number; to: number }[] = [];
  const out: number[] = [];
  for (const p of pars) {
    let li = lanes.findIndex((l) => p.from > l.to || l.from > p.to);
    if (li < 0) {
      lanes.push({ from: p.from, to: p.to });
      li = lanes.length - 1;
    } else {
      lanes[li] = { from: Math.min(lanes[li].from, p.from), to: Math.max(lanes[li].to, p.to) };
    }
    out.push(li);
  }
  return out;
}

function clampIdx(v: number, max: number): number {
  return Math.max(0, Math.min(v, max));
}

interface PowColLike {
  phase: 'R' | 'S' | 'T' | '';
  motorTerm: 'U' | 'V' | 'W';
  els: SchEl[];
  direct: boolean;
  unresolved: boolean;
}

interface PowGroupLike {
  contactor: string;
  refIec: string;
  refAnsi: string;
  kind: 'forward' | 'reverse' | 'direct';
  cols: PowColLike[];
}

interface FlatCol {
  col: PowColLike;
  group: PowGroupLike | null;
  groupIdx: number;
  colIdxInGroup: number;
  flatIdx: number;
  x: number;
  firstPoleInGroup: boolean;
}

function flattenPower(
  sch: Schematic,
  startX: number,
  step: number,
  groupGap: number,
): { flat: FlatCol[]; showOL: boolean; hasGroups: boolean } {
  const groups: PowGroupLike[] = (sch as Schematic & { powerGroups?: PowGroupLike[] }).powerGroups ?? [];
  const flat: FlatCol[] = [];
  let x = startX;
  const addGroup = (cols: PowColLike[], group: PowGroupLike | null, gi: number) => {
    cols.forEach((col, ci) => {
      flat.push({ col, group, groupIdx: gi, colIdxInGroup: ci, flatIdx: flat.length, x, firstPoleInGroup: false });
      x += step;
    });
    x += groupGap;
  };
  if (groups.length > 0) {
    groups.forEach((g, gi) => addGroup(g.cols, g, gi));
  } else if (sch.power.length > 0) {
    addGroup(sch.power, null, 0);
  }
  const seen = new Set<number>();
  for (const f of flat) {
    if (f.col.els.some((e) => e.kind === 'powerPole') && !seen.has(f.groupIdx)) {
      f.firstPoleInGroup = true;
      seen.add(f.groupIdx);
    }
  }
  const showOL =
    groups.length > 0 ? groups.some((g) => g.cols.some((c) => !c.direct)) : flat.some((f) => !f.col.direct);
  return { flat, showOL, hasGroups: groups.length > 0 };
}

function phaseIdxOf(col: PowColLike, fallback: number): number {
  return col.phase === 'R' ? 0 : col.phase === 'S' ? 1 : col.phase === 'T' ? 2 : fallback;
}

function railArrow(x: number, y: number): string {
  // Tip points right, base sits on the rail end.
  return `M ${x} ${y - 5} L ${x + 14} ${y} L ${x} ${y + 5} Z`;
}

/* IEC boundaries B[i]: y of the net before els[i]. Skipped prefix rows collapse to the first drawn row top. */
function iecBoundaries(
  elsLen: number,
  rowByOrig: Map<number, { top: number; bot: number }>,
  fallbackTop: number,
  fallbackBot: number,
): number[] {
  const B: number[] = [];
  for (let i = 0; i <= elsLen; i++) {
    if (i < elsLen && rowByOrig.has(i)) {
      B[i] = rowByOrig.get(i)!.top;
    } else if (i > 0 && rowByOrig.has(i - 1)) {
      B[i] = rowByOrig.get(i - 1)!.bot;
    } else if (i === elsLen) {
      B[i] = fallbackBot;
    } else {
      let found = fallbackTop;
      for (let j = i + 1; j < elsLen; j++) {
        if (rowByOrig.has(j)) {
          found = rowByOrig.get(j)!.top;
          break;
        }
      }
      B[i] = found;
    }
  }
  return B;
}

/* ==================== IEC glyphs ==================== */

function iecGlyph(el: SchEl, x: number, yTop: number, yBot: number, k?: string): ReactNode {
  const sh = shadeForEl?.(el) ?? null;
  const node = iecGlyphInner(el, x, yTop, yBot, k);
  return sh ? (
    <g key={k ?? el.key} className="schCur" style={{ '--sch': sh } as CSSProperties}>
      {node}
    </g>
  ) : node;
}

function iecGlyphInner(el: SchEl, x: number, yTop: number, yBot: number, k?: string): ReactNode {
  const mid = (yTop + yBot) / 2;
  const ref = el.refIec;
  const numParts = el.numIec ? el.numIec.split('-') : undefined;
  const isTimer = el.kind === 'timerNO' || el.kind === 'timerNC';
  const leads = (topEnd: number, botStart: number, w: number = SW) => (
    <path d={`M ${x} ${yTop} V ${topEnd} M ${x} ${botStart} V ${yBot}`} stroke={INK} strokeWidth={w} fill="none" />
  );
  const buttonShaft = `M ${x - 14} ${mid - 2} H ${x + 6}`;
  const timerAct = `M ${x - 16} ${mid - 4} H ${x + 6} M ${x - 16} ${mid + 4} H ${x + 13} M ${x - 7} ${mid - 4} a 4 4 0 0 0 0 8`;
  const fuseTrip = `M ${x - 12} ${mid - 2} h 6 v -6 h 6 H ${x + 16}`;
  // Fallback drawings carry their own pin numbers; traced glyphs bake them in.
  const labels = numParts ? (
    el.kind === 'coil' ? (
      <>
        {T(x + 9, mid - 16, numParts[0] ?? '', 'start')}
        {T(x + 9, mid + 20, numParts[1] ?? '', 'start')}
      </>
    ) : (
      <>
        {T(el.kind === 'fuseControl' || el.kind === 'fusePower' ? x + 14 : x + 12, yTop + 16, numParts[0] ?? '', 'start')}
        {T(el.kind === 'fuseControl' || el.kind === 'fusePower' ? x + 14 : x + 12, yBot - 4, numParts[1] ?? '', 'start')}
      </>
    )
  ) : null;

  // Traced book glyphs: anchored placement on real terminal points.
  // Renderer draws short leads to the terminals and correct model labels.
  {
    const isLS = (el.refIec || '').startsWith('LS') || (el.refAnsi || '').startsWith('LS');
    let key = '';
    let maxW = 60;
    if (el.kind === 'fuseControl' || el.kind === 'fusePower') { key = 'iecAutoFuse'; maxW = 62; }
    else if (el.kind === 'coil' && el.device === 'd2') { key = timerOff ? 'iecTimerCoilOff' : 'iecTimerCoil'; maxW = 64; }
    else if (el.kind === 'coil') { key = 'iecCoil'; maxW = 60; }
    else if (el.kind === 'lamp') { key = 'iecLamp'; maxW = 58; }
    else if (isLS && (el.kind === 'buttonNC' || el.kind === 'contactNC')) { key = 'iecLimitNC'; maxW = 48; }
    else if (isLS) { key = 'iecLimitNO'; maxW = 48; }
    else if (el.kind === 'thermalNC') { key = 'iecThermalNC'; maxW = 54; }
    else if (el.kind === 'buttonNC') { key = 'iecStop'; maxW = 52; }
    else if (el.kind === 'buttonNO') { key = 'iecStart'; maxW = 52; }
    else if (el.kind === 'contactNC') { key = 'iecContactNC'; maxW = 46; }
    else if (el.kind === 'contactNO') { key = 'iecContactNO'; maxW = 46; }
    else if (el.kind === 'timerNC') { key = timerOff ? 'iecTimerNCO' : 'iecTimerNC'; maxW = 60; }
    else if (el.kind === 'timerNO') { key = timerOff ? 'iecTimerNOO' : 'iecTimerNO'; maxW = 60; }
    else if (el.kind === 'powerPole') { key = 'iecContactNO'; maxW = 36; }
    if (key) {
      const a = anchoredIEC(key, x, yTop, yBot, maxW);
      if (a) {
        const bl = a.bbox[0];
        const br = a.bbox[2];
        const btnNum =
          (el.kind === 'buttonNC' || el.kind === 'buttonNO') && !(ref || '').startsWith('LS')
            ? iecButtonNumbers.get(el.device)
            : undefined;
        const refText =
          btnNum !== undefined
            ? `S${btnNum}E`
            : (el.kind === 'buttonNC' || el.kind === 'buttonNO') && /^S\d+$/.test(ref)
                ? `${ref}E`
                : ref;
        // Reference label placement: pick the first candidate slot whose box
        // touches no cable. Obstacles: own and neighbour column wires at the
        // lane pitch, slot-boundary horizontals, dashed column guides, glyph.
        const refW = refText ? refText.length * 8.2 : 0;
        const keyK = k ?? '';
        let pitchL = 1000;
        let pitchR = 64;
        if (keyK.includes('-par-')) { pitchL = 44; pitchR = 20; }
        else if (keyK.includes('-other-')) { pitchL = 24; pitchR = 64; }
        else if (keyK.includes('-lamp-')) { pitchL = 76; pitchR = 76; }
        else if (keyK.includes('-pow-')) { pitchL = 34; pitchR = 34; }
        type Box2 = [number, number, number, number];
        const boxHit = (b: Box2): boolean => {
          const [x0, y0, x1, y1] = b;
          const e = 1.5;
          const vHit = (vx: number, va: number, vb2: number) => vx > x0 - e && vx < x1 + e && va < y1 + e && vb2 > y0 - e;
          const hHit = (hy: number, ha: number, hb2: number) => hy > y0 - e && hy < y1 + e && ha < x1 + e && hb2 > x0 - e;
          if (vHit(x, yTop, yBot)) return true;
          if (pitchL < 1000 && vHit(x - pitchL, yTop, yBot)) return true;
          if (vHit(x + pitchR, yTop, yBot)) return true;
          for (const sx of IEC_SEPS) if (vHit(sx, 0, 10000)) return true;
          const hx0 = x - Math.min(pitchL, 200);
          const hx1 = keyK.includes('-other-') || keyK.includes('-lamp-') ? x + pitchR : x;
          if (hHit(yTop, hx0, hx1) || hHit(yBot, hx0, hx1)) return true;
          if (bl < x1 + e && br > x0 - e && a.bbox[1] < y1 + e && a.bbox[3] > y0 - e) return true;
          return false;
        };
        let refNode: ReactNode = null;
        if (refText) {
          const w = refW;
          const gMidX = (bl + br) / 2;
          const cands: { node: ReactNode; box: Box2 }[] = [
            { node: T(bl - 6, mid + 5, refText, 'end', 14), box: [bl - 6 - w, mid - 11, bl - 6, mid + 9] },
            { node: T(br + 6, a.bbox[1] - 2, refText, 'start', 14), box: [br + 6, a.bbox[1] - 18, br + 6 + w, a.bbox[1] + 2] },
          ];
          if (!el.timerTag) cands.push({ node: T(br + 6, mid + 5, refText, 'start', 14), box: [br + 6, mid - 11, br + 6 + w, mid + 9] });
          cands.push(
            { node: T(gMidX, a.bbox[1] - 30, refText, 'middle', 14), box: [gMidX - w / 2, a.bbox[1] - 46, gMidX + w / 2, a.bbox[1] - 26] },
            { node: T(gMidX + 8, a.bbox[1] - 30, refText, 'middle', 14), box: [gMidX + 8 - w / 2, a.bbox[1] - 46, gMidX + 8 + w / 2, a.bbox[1] - 26] },
            { node: T(gMidX - 8, a.bbox[1] - 30, refText, 'middle', 14), box: [gMidX - 8 - w / 2, a.bbox[1] - 46, gMidX - 8 + w / 2, a.bbox[1] - 26] },
            { node: T(bl - 6, a.bbox[1] - 30, refText, 'end', 14), box: [bl - 6 - w, a.bbox[1] - 46, bl - 6, a.bbox[1] - 26] },
            { node: T(x - 4, a.bbox[1] - 52, refText, 'end', 14), box: [x - 4 - w, a.bbox[1] - 68, x - 4, a.bbox[1] - 48] },
            { node: T(br + 6, a.bbox[3] + 20, refText, 'start', 14), box: [br + 6, a.bbox[3] + 4, br + 6 + w, a.bbox[3] + 24] },
          );
          const pick = cands.find((c) => !boxHit(c.box));
          refNode = pick ? pick.node : cands[0].node;
        }
        // Pin numbers and timer tags sit right of the glyph. Shift them past
        // any dashed column guide that would cross the text box.
        const sepShift = (nx: number, w: number): number => {
          let v = nx;
          for (const sx of IEC_SEPS) if (sx > v - 4 && sx < v + w + 1.2) v = sx + 6;
          return v;
        };
        return (
          <g key={k ?? el.key}>
            <path d={`M ${x} ${yTop} V ${a.topY} M ${a.botX} ${a.botY} V ${yBot} H ${x}`} stroke={INK} strokeWidth={SW} fill="none" />
            {a.node}
            {refNode}
            {numParts && numParts[0] && T(sepShift(br + 5, numParts[0].length * 6.5), a.topY + 12, numParts[0], 'start', 11.5)}
            {numParts && numParts[1] && T(sepShift(br + 5, numParts[1].length * 6.5), a.botY - 4, numParts[1], 'start', 11.5)}
            {isTimer && el.timerTag && T(sepShift(br + 5, el.timerTag.length * 6.5), mid + 5, el.timerTag, 'start', 11.5)}
          </g>
        );
      }
    }
  }

  switch (el.kind) {
    case 'fuseControl':
    case 'fusePower':
      return (
        <g key={k ?? el.key}>
          <path
            d={`M ${x} ${yTop} H ${x + 14} V ${mid - 13} M ${x + 14} ${mid - 13} L ${x + 8} ${mid + 6} V ${mid + 12} M ${x + 8} ${mid + 12} V ${yBot} H ${x}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <path d={fuseTrip} stroke={INK} strokeWidth={SW} fill="none" />
          <path d={`M ${x - 14} ${mid - 1} L ${x - 4} ${mid + 3} L ${x - 9} ${mid + 3} Z`} fill={INK} stroke={INK} strokeWidth={SW} />
          {labels}
        </g>
      );
    case 'coil':
      return (
        <g key={k ?? el.key}>
          <path
            d={`M ${x} ${yTop} H ${x + 3} V ${mid - 12} M ${x + 3} ${mid + 12} V ${yBot} H ${x}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <rect x={x - 17} y={mid - 12} width={34} height={24} fill="none" stroke={INK} strokeWidth={SW} />
          {el.device === 'd2' && (
            <path
              d={`M ${x - 6} ${mid - 12} V ${mid + 12} M ${x - 17} ${mid - 12} L ${x - 6} ${mid + 12} M ${x - 6} ${mid - 12} L ${x - 17} ${mid + 12}`}
              stroke={INK}
              strokeWidth={2}
              fill="none"
            />
          )}
          {labels}
        </g>
      );
    case 'winding':
      return windingIEC(x, yTop, yBot, el.refIec, k ?? el.key, el.numIec === 'U' ? 'left' : 'right');
    case 'capacitor':
      return capacitorIEC(x, yTop, yBot, k ?? el.key);
    case 'saContact':
      return saIEC(x, yTop, yBot, k ?? el.key);
    case 'heater':
      return null;
    case 'lamp':
      return (
        <g key={k ?? el.key}>
          {leads(mid - 13, mid + 13)}
          <circle cx={x} cy={mid} r={13} fill="none" stroke={INK} strokeWidth={SW} />
          <path
            d={`M ${x - 9} ${mid - 9} L ${x + 9} ${mid + 9} M ${x + 9} ${mid - 9} L ${x - 9} ${mid + 9}`}
            stroke={INK}
            strokeWidth={2}
            fill="none"
          />
          {labels}
        </g>
      );
    case 'buttonNO':
    case 'contactNO':
    case 'timerNO':
    case 'powerPole': {
      const w = el.kind === 'powerPole' ? SWB : SW;
      return (
        <g key={k ?? el.key}>
          <path
            d={`M ${x} ${yTop} H ${x + 14} V ${mid - 16} M ${x} ${mid - 11} L ${x + 14} ${mid + 5} V ${mid + 16} M ${x + 14} ${mid + 16} V ${yBot} H ${x}`}
            stroke={INK}
            strokeWidth={w}
            fill="none"
          />
          {el.kind === 'buttonNO' && <path d={buttonShaft} stroke={INK} strokeWidth={SW} fill="none" />}
          {isTimer && <path d={timerAct} stroke={INK} strokeWidth={2} fill="none" />}
          {labels}
        </g>
      );
    }
    case 'buttonNC':
    case 'contactNC':
    case 'timerNC':
      return (
        <g key={k ?? el.key}>
          <path
            d={`M ${x} ${yTop} H ${x + 14} V ${mid - 14} M ${x} ${mid - 11} L ${x + 14} ${mid + 5} V ${mid + 16} M ${x + 14} ${mid + 16} V ${yBot} H ${x} M ${x - 2} ${mid - 9} H ${x + 16}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {el.kind === 'buttonNC' && <path d={buttonShaft} stroke={INK} strokeWidth={SW} fill="none" />}
          {isTimer && <path d={timerAct} stroke={INK} strokeWidth={2} fill="none" />}
          {labels}
        </g>
      );
    case 'thermalNC':
      return (
        <g key={k ?? el.key}>
          <path
            d={`M ${x} ${yTop} H ${x + 14} V ${mid - 14} M ${x} ${mid - 11} L ${x + 14} ${mid + 5} V ${mid + 16} M ${x + 14} ${mid + 16} V ${yBot} H ${x} M ${x - 2} ${mid - 9} H ${x + 16}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <path
            d={`M ${x - 16} ${mid} H ${x - 11} V ${mid + 6} H ${x - 5} V ${mid} H ${x + 12}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {labels}
        </g>
      );
    default:
      return null;
  }
}

/* ==================== ANSI glyphs ==================== */

// Timer and single-phase temrins keep device references (b1, b2, ...).
// Other temrins use sequential labels. Set per renderANSI call.
let ansiKeepDeviceRefs = false;
// Sequential ANSI button labels (b1, b2, ...) by first appearance.
let ansiButtonLabels = new Map<string, string>();
// IEC button numbers: stops first, then starts (book numbering per temrin).
let iecButtonNumbers = new Map<string, number>();

function ansiGlyph(el: SchEl, y: number, xL: number, xR: number, k?: string): ReactNode {
  const sh = shadeForEl?.(el) ?? null;
  const node = ansiGlyphInner(el, y, xL, xR, k);
  return sh ? (
    <g key={k ?? el.key} className="schCur" style={{ '--sch': sh } as CSSProperties}>
      {node}
    </g>
  ) : node;
}

function ansiGlyphInner(el: SchEl, y: number, xL: number, xR: number, k?: string): ReactNode {
  const mid = (xL + xR) / 2;
  const ref = el.refAnsi;
  const lead = (a: number, b: number, w: number = SW) => (
    <path d={`M ${a} ${y} H ${b}`} stroke={INK} strokeWidth={w} fill="none" />
  );

  // Traced book glyphs: anchored placement on real terminal points.
  // Vertical source glyphs rotate 90 degrees; horizontal sources stay flat.
  {
    const isLS2 = (ref || '').startsWith('LS');
    let a: Anchored | null = null;
    let labelRef = ref;
    if (isLS2 && el.kind.endsWith('NC')) a = anchoredANSIFlat('ansiLimitNC', y, xL, xR, 50);
    else if (isLS2) a = anchoredANSIFlat('ansiLimitNO', y, xL, xR, 50);
    else if (el.kind === 'fuseControl' || el.kind === 'fusePower') a = anchoredANSIRot('ansiAutoFuse', y, xL, xR, 50);
    else if (el.kind === 'coil') a = anchoredANSIFlat(el.device === 'd2' ? (timerOff ? 'ansiTimerCoilOff' : 'ansiTimerCoil') : 'ansiCoil', y, xL, xR, 42);
    else if (el.kind === 'heater') a = anchoredANSIFlat('ansiHeater', y, xL, xR, 44);
    else if (el.kind === 'lamp') a = anchoredANSIFlat('ansiLamp', y, xL, xR, 44);
    else if (el.kind === 'thermalNC') a = anchoredANSIFlat('ansiThermalNC', y, xL, xR, 50);
    else if (el.kind === 'buttonNC') { a = anchoredANSIFlat('ansiStop', y, xL, xR, 50); if (!ansiKeepDeviceRefs) { const l = ansiButtonLabels.get(el.device); if (l) labelRef = l; } }
    else if (el.kind === 'buttonNO') { a = anchoredANSIFlat('ansiStart', y, xL, xR, 50); if (!ansiKeepDeviceRefs) { const l = ansiButtonLabels.get(el.device); if (l) labelRef = l; } }
    else if (el.kind === 'contactNC' || el.kind === 'timerNC') a = anchoredANSIFlat(el.kind === 'timerNC' ? (timerOff ? 'ansiTimerNCO' : 'ansiTimerNC') : 'ansiContactNC', y, xL, xR, 50);
    else if (el.kind === 'contactNO' || el.kind === 'timerNO' || el.kind === 'powerPole') a = anchoredANSIFlat(el.kind === 'timerNO' ? (timerOff ? 'ansiTimerNOO' : 'ansiTimerNO') : 'ansiContactNO', y, xL, xR, 50);
    if (a) {
      const isJogDup = (k ?? '').includes('-par-') && /b\d+/.test(labelRef);
      const showRef = el.kind !== 'coil' && !!labelRef && !isJogDup;
      return (
        <g key={k ?? el.key}>
          <path d={`M ${xL} ${y} H ${a.leftX} V ${a.leftY} M ${a.rightX} ${a.rightY} V ${y} H ${xR}`} stroke={INK} strokeWidth={SW} fill="none" />
          {a.node}
          {showRef && T(mid, a.bbox[1] - 9, labelRef)}
          {el.kind === 'coil' && labelRef && T(mid, y + 5, labelRef, 'middle', 13)}
          {(el.kind === 'timerNC' || el.kind === 'timerNO') && el.timerTag && T(mid, a.bbox[3] + 17, el.timerTag)}
        </g>
      );
    }
  }

  if (ref && ref.startsWith('LS')) {
    const isNC = el.kind.endsWith('NC');
    return (
      <g key={k ?? el.key}>
        {lead(xL, mid - 20)}
        {lead(mid + 20, xR)}
        <rect
          x={mid - 20}
          y={y - 18}
          width={40}
          height={18}
          fill={PAPER}
          stroke={INK}
          strokeWidth={SW}
          strokeDasharray="5 3"
        />
        <path
          d={`M ${mid - 20} ${y - 6} H ${mid - 8} M ${mid + 8} ${y - 6} H ${mid + 20} M ${mid - 8} ${y} V ${y - 12} M ${mid + 8} ${y} V ${y - 12}`}
          stroke={INK}
          strokeWidth={SW}
          fill="none"
        />
        {isNC && <path d={`M ${mid - 14} ${y + 3} L ${mid + 14} ${y - 15}`} stroke={INK} strokeWidth={SW} fill="none" />}
        {T(mid, y - 26, ref)}
      </g>
    );
  }

  switch (el.kind) {
    case 'fuseControl':
    case 'fusePower':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 12)}
          {lead(mid + 12, xR)}
          <rect x={mid - 12} y={y - 8} width={24} height={16} fill="none" stroke={INK} strokeWidth={SW} />
          <path
            d={`M ${mid - 7} ${y - 8} V ${y + 8} M ${mid + 7} ${y - 8} V ${y + 8}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {T(mid, y - 16, ref)}
        </g>
      );
    case 'coil':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 15)}
          {lead(mid + 15, xR)}
          <circle cx={mid} cy={y} r={15} fill="none" stroke={INK} strokeWidth={SW} />
          {T(mid, y + 5, ref, 'middle', 13)}
        </g>
      );
    case 'winding':
      return windingANSI(xL, xR, y, el.refAnsi, k ?? el.key);
    case 'capacitor':
      return capacitorANSI(xL, xR, y, k ?? el.key);
    case 'saContact':
      return saANSI(xL, xR, y, k ?? el.key);
    case 'heater':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 22)}
          {lead(mid + 22, xR)}
          <path
            d={`M ${mid - 22} ${y} q 5.5 -10 11 0 q 5.5 10 11 0 q 5.5 -10 11 0 q 5.5 10 11 0`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {T(mid, y - 14, ref || 'OL')}
        </g>
      );
    case 'lamp':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 12)}
          {lead(mid + 12, xR)}
          <circle cx={mid} cy={y} r={12} fill="none" stroke={INK} strokeWidth={SW} />
          <path
            d={`M ${mid - 8} ${y - 8} L ${mid + 8} ${y + 8} M ${mid + 8} ${y - 8} L ${mid - 8} ${y + 8}`}
            stroke={INK}
            strokeWidth={2}
            fill="none"
          />
          {T(mid, y - 18, ref)}
        </g>
      );
    case 'buttonNO':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 20)}
          {lead(mid + 20, xR)}
          <circle cx={mid - 20} cy={y} r={3.4} fill={PAPER} stroke={INK} strokeWidth={SW} />
          <circle cx={mid + 20} cy={y} r={3.4} fill={PAPER} stroke={INK} strokeWidth={SW} />
          <path d={`M ${mid - 22} ${y - 12} H ${mid + 22}`} stroke={INK} strokeWidth={SWB} fill="none" />
          <path
            d={`M ${mid - 10} ${y - 24} H ${mid + 10} M ${mid - 6} ${y - 24} V ${y - 12} M ${mid + 6} ${y - 24} V ${y - 12}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {T(mid, y - 32, ref)}
        </g>
      );
    case 'buttonNC':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 14)}
          {lead(mid + 14, xR)}
          <path d={`M ${mid - 22} ${y} H ${mid + 22}`} stroke={INK} strokeWidth={SWB} fill="none" />
          <circle cx={mid - 14} cy={y} r={3.4} fill={PAPER} stroke={INK} strokeWidth={SW} />
          <circle cx={mid + 14} cy={y} r={3.4} fill={PAPER} stroke={INK} strokeWidth={SW} />
          <path
            d={`M ${mid - 10} ${y - 14} H ${mid + 10} M ${mid - 6} ${y - 14} V ${y - 2} M ${mid + 6} ${y - 14} V ${y - 2}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {T(mid, y - 32, ref)}
        </g>
      );
    case 'thermalNC':
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 18)}
          {lead(mid + 18, xR)}
          <path
            d={`M ${mid - 18} ${y + 9} V ${y - 16} M ${mid + 18} ${y + 9} V ${y - 16}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <path d={`M ${mid - 24} ${y + 4} L ${mid + 24} ${y - 20}`} stroke={INK} strokeWidth={SW} fill="none" />
          {T(mid, y - 24, ref || 'OL')}
        </g>
      );
    case 'contactNO':
    case 'timerNO':
    case 'powerPole': {
      const isTimer = el.kind === 'timerNO';
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 18)}
          {lead(mid + 18, xR)}
          <path
            d={`M ${mid - 18} ${y + 9} V ${y - 16} M ${mid + 18} ${y + 9} V ${y - 16}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          {isTimer ? (
            <>
              {T(mid, y - 24, 'TR')}
              {T(mid, y + 26, el.timerTag ?? '')}
            </>
          ) : (
            T(mid, y - 24, ref)
          )}
        </g>
      );
    }
    case 'contactNC':
    case 'timerNC': {
      const isTimer = el.kind === 'timerNC';
      return (
        <g key={k ?? el.key}>
          {lead(xL, mid - 18)}
          {lead(mid + 18, xR)}
          <path
            d={`M ${mid - 18} ${y + 9} V ${y - 16} M ${mid + 18} ${y + 9} V ${y - 16}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <path d={`M ${mid - 24} ${y + 4} L ${mid + 24} ${y - 20}`} stroke={INK} strokeWidth={SW} fill="none" />
          {isTimer ? (
            <>
              {T(mid, y - 24, 'TR')}
              {T(mid, y + 26, el.timerTag ?? '')}
            </>
          ) : (
            T(mid, y - 24, ref)
          )}
        </g>
      );
    }
    default:
      return null;
  }
}

// Glyph centred in a slot. When the glyph is shorter than the slot (single-phase winding
// page), wires fill the rest. gh = Infinity means the glyph takes the whole slot.
function slotGlyph(el: SchEl, x: number, top: number, bot: number, gh: number, k: string): ReactNode {
  const c = (top + bot) / 2;
  const gT = Math.max(top, c - gh / 2);
  const gB = Math.min(bot, c + gh / 2);
  return (
    <g key={k}>
      {gT > top && <path d={`M ${x} ${top} V ${gT}`} stroke={INK} strokeWidth={SW} fill="none" />}
      {gB < bot && <path d={`M ${x} ${gB} V ${bot}`} stroke={INK} strokeWidth={SW} fill="none" />}
      {iecGlyph(el, x, gT, gB, `${k}-g`)}
    </g>
  );
}

// Book metrics of the single-phase winding page (IEC), in code units. Symbols are drawn
// smaller than the row slots and the sheet is taller / wider than the other pages.
const WP = {
  fuseC: 107, fuseG: 44, // F1 / F2 centre and glyph height
  mid0: 238.5, midStep: 112.5, rowG: 44, rowHalf: 52, // S0E, S1E ... centres, glyph height, slot half height
  coilOff: 77, minNY: 693, // K1 coil centre sits this far above N
  parUp: 51, parDown: 54, parDX: 94, parG: 44, // K1 bypass: node offsets, lane distance, glyph height
  node: 190, poleTop: 226, poleBot: 294, poleG: 54, // F2 node and K1 pole slot
  pitch: 79, powerX: 408, // pole pitch and first power column x
} as const;

/* ==================== IEC drawing ==================== */

function renderIEC(sch: Schematic): { node: ReactNode; w: number; h: number } {
  const els: ReactNode[] = [];
  const singlePhase = sch.singlePhase;
  timerOff = sch.zrMode === 'ters';
  // IEC button numbering (book): stops first in appearance order, then starts.
  // One stop starts at S0. Several stops start at S1. Changeover devices
  // (both NC and NO present) count as starts.
  {
    const stopDevs: string[] = [];
    const startDevs: string[] = [];
    const lsDevices = new Set<string>();
    for (const b of sch.branches) {
      for (const e of [...b.els, ...b.parallels.flatMap((p) => p.els)]) {
        if ((e.refIec || '').startsWith('LS')) lsDevices.add(e.device);
      }
    }
    const visit = (e: SchEl) => {
      if (e.kind !== 'buttonNC' && e.kind !== 'buttonNO') return;
      if ((e.refIec || '').startsWith('LS') || lsDevices.has(e.device)) return;
      if (e.kind === 'buttonNC' && !stopDevs.includes(e.device)) stopDevs.push(e.device);
      if (e.kind === 'buttonNO' && !startDevs.includes(e.device)) startDevs.push(e.device);
    };
    for (const b of sch.branches) {
      b.els.forEach(visit);
      b.parallels.forEach((p) => p.els.forEach(visit));
    }
    iecButtonNumbers = new Map();
    const stops = stopDevs.filter((d) => !startDevs.includes(d));
    let n = stops.length === 1 ? 0 : 1;
    for (const d of stops) iecButtonNumbers.set(d, n++);
    if (stops.length === 0) n = 1;
    for (const d of startDevs) if (!iecButtonNumbers.has(d)) iecButtonNumbers.set(d, n++);
  }
  const L1Y = 30;
  const railYs = singlePhase ? [30] : [30, 44, 58];
  const railLabels = singlePhase ? ['L1'] : ['L1', 'L2', 'L3'];
  const railX0 = 45.4; // rails start here; their open circles sit at x=42
  const mainX = 96;
  const colPitch = 128;
  const fuseTop = 84;
  const fuseH = 54;
  const fuseBot = fuseTop + fuseH;
  const slotH = 64;
  const laneGap = 76;

  const main = sch.branches.find((b) => b.isMain) ?? sch.branches[0];
  const extras = sch.branches.filter((b) => b !== main);

  /* Group lamp branches that tap the same node: the book draws one F2 fuse
     per group and the branches as parallel lanes. */
  type LampGroup = { tapAfter: number; branches: Schematic['branches']; x: number };
  const lampGroups: LampGroup[] = [];
  const otherExtras: Schematic['branches'] = [];
  for (const b of extras) {
    const isLamp = b.els[b.els.length - 1]?.kind === 'lamp';
    if (isLamp) {
      const g = lampGroups.find((x) => x.tapAfter === b.tapAfter);
      if (g) g.branches.push(b);
      else lampGroups.push({ tapAfter: b.tapAfter, branches: [b], x: 0 });
    } else {
      otherExtras.push(b);
    }
  }

  const mainBranch0 = sch.branches.find((b) => b.isMain) ?? sch.branches[0];
  const mainParN = mainBranch0?.parallels.length ?? 0;
  const otherX = new Map<Schematic['branches'][number], number>();
  let cursor = mainX + colPitch;
  let prevColX = mainX;
  for (const b of otherExtras) {
    otherX.set(b, cursor);
    prevColX = cursor;
    cursor += colPitch;
  }
  for (const g of lampGroups) {
    const half = ((g.branches.length - 1) / 2) * laneGap;
    let gx = cursor;
    let minFirstLane = prevColX + 100;
    if (otherExtras.length === 0 && mainParN > 0) {
      minFirstLane = Math.max(minFirstLane, mainX + PAR_DX + (mainParN - 1) * 44 + 104);
    }
    if (gx - half < minFirstLane) gx = minFirstLane + half;
    g.x = gx;
    const groupRight = gx + half;
    prevColX = groupRight;
    cursor = groupRight + 100;
  }
  const controlEndX = cursor;

  /* Power section geometry: right of the control columns, top aligned with the fuses.
     Computed before the control rows because the single-phase winding page pushes the
     K1 coil down to sit just above N (as in the book). */
  const hasWindIEC = !!sch.aux?.winding;
  // One contactor group + auxiliary winding = the single-phase page (the reversing page has two).
  const windPageGuess = hasWindIEC && ((sch as Schematic & { powerGroups?: unknown[] }).powerGroups?.length ?? 0) <= 1;
  const iecWindPitch = windPageGuess ? WP.pitch : hasWindIEC ? 64 : 34;
  const flatRes = flattenPower(sch, windPageGuess ? Math.max(controlEndX + 46, WP.powerX) : controlEndX + 46, iecWindPitch, 44);
  const flat = flatRes.flat;
  const groupCountIEC = new Set(flat.map((f) => f.groupIdx)).size;
  const isRevWindIEC = hasWindIEC && groupCountIEC > 1;
  const windSingleIEC = hasWindIEC && !isRevWindIEC && flat.length > 0;
  // Three-phase reversing (T10/T11/T15): two contactor groups on the power side.
  const multiGroupIEC = !hasWindIEC && groupCountIEC > 1;
  SW = windSingleIEC ? 1.8 : 2.4;
  // Power terminals: OL box, motor and winding stacks sit under the first contactor group columns.
  const powerTermsIEC = Array.from(new Set(flat.map((f) => f.col.motorTerm)));
  const termX = new Map<string, number>();
  for (const t of powerTermsIEC) {
    const f0 = flat.find((f) => f.col.motorTerm === t && f.groupIdx === 0) ?? flat.find((f) => f.col.motorTerm === t);
    if (f0) termX.set(t, f0.x);
  }
  const centerX = powerTermsIEC.length
    ? powerTermsIEC.reduce((s, t) => s + (termX.get(t) ?? 0), 0) / powerTermsIEC.length
    : 0;
  // Single-phase winding pages: one fuse feeds the poles through a node below it.
  const fuseGTop = windSingleIEC ? WP.fuseC - WP.fuseG / 2 : fuseTop; // power fuse glyph slot
  const fuseGBot = windSingleIEC ? WP.fuseC + WP.fuseG / 2 : fuseBot;
  const windHeaterIEC = hasWindIEC && flat.some((f) => f.col.els.some((e) => e.kind === 'heater'));
  const hBoxTop = fuseGBot + 14;
  const hBoxH = 34;
  const hBoxBot = hBoxTop + hBoxH;
  const hBoxCy = hBoxTop + hBoxH / 2;
  const revHeaterShift = isRevWindIEC && windHeaterIEC ? 52 : 0;
  const poleTop = windSingleIEC ? WP.poleTop : multiGroupIEC ? fuseBot + 46 : isRevWindIEC ? fuseBot + 46 + revHeaterShift : fuseBot;
  const tapNodeY = windSingleIEC ? WP.node : fuseBot + 16;
  const poleBot = windSingleIEC ? WP.poleBot : poleTop + 54;
  const mergeY = poleBot + 16;
  const multiMergeY = (ti: number) => poleBot + 10 + ti * 10;
  const olY = multiGroupIEC ? multiMergeY(Math.max(0, powerTermsIEC.length - 1)) + 34 : mergeY + 14;
  const olH = 44;
  const olBot = olY + olH;
  const showOL = flatRes.showOL && flat.length > 0 && !hasWindIEC;
  const windHeaterBox = (x: number, k: string) => (
    <g key={k}>
      {schCurWrap(termikShadeNow, (
        <>
          <rect x={x - 20} y={hBoxTop} width={40} height={hBoxH} fill="none" stroke={INK} strokeWidth={SW} />
          <path
            d={`M ${x} ${hBoxTop} V ${hBoxCy - 8} M ${x} ${hBoxCy + 8} V ${hBoxBot}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <path d={`M ${x} ${hBoxCy - 8} h -10 v 16 h 10`} stroke={INK} strokeWidth={SW} fill="none" />
        </>
      ))}
      {schCurWrap(termikShadeNow, (<>
        {T(x + 7, hBoxTop - 6, '1', 'start', 12)}
        {T(x + 7, hBoxBot + 36, '2', 'start', 12)}
        {T(x - 25, hBoxCy + 4, 'F4', 'end', 13)}
      </>))}
    </g>
  );
  const belowY = showOL ? olBot : poleBot;
  const motorMy = belowY + 92;
  const motorR = 48;

  // Winding stacks (single-phase pages): U = main winding, V = auxiliary branch.
  const wsTop = poleBot + (windSingleIEC ? 46 : 66);
  const windCols: WindCol[] = [];
  if (windSingleIEC || isRevWindIEC) {
    for (const t of ['U', 'V'] as const) {
      const f0 = flat.find((f) => f.col.motorTerm === t && f.groupIdx === 0) ?? flat.find((f) => f.col.motorTerm === t);
      if (!f0) continue;
      const parts = f0.col.els.filter((e) => e.kind === 'winding' || e.kind === 'capacitor' || e.kind === 'saContact');
      if (parts.length === 0) continue;
      const lay = windStackLayout(parts, wsTop);
      windCols.push({ term: t, x: isRevWindIEC ? (termX.get(t) ?? f0.x) : f0.x, items: lay.items, end: lay.end });
    }
  }
  const windEndY = windCols.length ? Math.max(...windCols.map((c) => c.end)) : 0;
  const windMinNY = windCols.length ? windEndY + 39 : 0;
  const powerBottom = windCols.length
    ? windEndY
    : sch.motor && flat.length > 0
      ? motorMy + motorR
      : belowY;

  const mainN = main ? main.els.length : 0;
  // Rows: slot (top/bot, used for wiring and nodes) and glyph height gh. Normal pages stack equal
  // slots. The winding page puts the rows at the book's positions with small glyphs and the K1
  // coil just above N.
  type MainRow = { el: SchEl; top: number; bot: number; c: number; gh: number };
  let nYWind = 0;
  const mainRows: MainRow[] = [];
  if (main && windSingleIEC) {
    const cs = main.els.map((_, i) => (i === 0 ? WP.fuseC : WP.mid0 + (i - 1) * WP.midStep));
    if (mainN > 1) {
      const lastMid = mainN > 2 ? cs[mainN - 2] : WP.fuseC;
      cs[mainN - 1] = Math.max(WP.minNY - WP.coilOff, lastMid + 130);
    }
    nYWind = Math.max(WP.minNY, cs[Math.max(0, mainN - 1)] + WP.coilOff);
    main.els.forEach((el, i) => {
      const isFuse = el.kind === 'fuseControl' || el.kind === 'fusePower';
      mainRows.push({ el, c: cs[i], top: cs[i] - WP.rowHalf, bot: cs[i] + WP.rowHalf, gh: isFuse ? WP.fuseG : WP.rowG });
    });
  } else if (main) {
    main.els.forEach((el, i) => {
      const top = fuseTop + i * slotH;
      mainRows.push({ el, top, bot: top + slotH, c: top + slotH / 2, gh: slotH });
    });
  }
  const mainBottom = mainRows.length ? mainRows[mainRows.length - 1].bot : fuseTop;
  const mainRowByOrig = new Map(mainRows.map((r, i) => [i, { top: r.top, bot: r.bot }]));
  const mainBounds = main ? iecBoundaries(main.els.length, mainRowByOrig, fuseTop, mainBottom) : [fuseTop];
  const nodeY = (k: number): number => mainBounds[clampIdx(k, main ? main.els.length : 0)] ?? fuseTop;

  const mainLanes = main ? laneAssign(main.parallels) : [];

  const prefixOf = (tapAfter: number) =>
    new Set(main ? main.els.slice(0, clampIdx(tapAfter, main.els.length)).map((e) => e.key) : []);

  type Row = { el: SchEl; orig: number; top: number; bot: number };
  type Lane = { b: Schematic['branches'][number]; x: number; rows: Row[]; bottom: number };

  const lampLayouts: { g: LampGroup; lanes: Lane[]; joinY: number; bottom: number }[] = [];
  for (const g of lampGroups) {
    const n = g.branches.length;
    const lanes: Lane[] = g.branches.map((b, li) => {
      const prefix = prefixOf(b.tapAfter);
      const kept = b.els.map((el, orig) => ({ el, orig })).filter((r) => !prefix.has(r.el.key));
      const top = fuseBot + 10;
      const rows = kept.map((r, j) => ({ el: r.el, orig: r.orig, top: top + j * slotH, bot: top + (j + 1) * slotH }));
      const bottom = rows.length > 0 ? rows[rows.length - 1].bot : top;
      return { b, x: g.x + (li - (n - 1) / 2) * laneGap, rows, bottom };
    });
    const joinY = Math.max(fuseBot + 10, ...lanes.map((l) => l.bottom)) + 8;
    lampLayouts.push({ g, lanes, joinY, bottom: joinY });
  }

  const otherLayouts: Lane[] = otherExtras.map((b) => {
    const prefix = prefixOf(b.tapAfter);
    const kept = b.els.map((el, orig) => ({ el, orig })).filter((r) => !prefix.has(r.el.key));
    const tapY = nodeY(b.tapAfter);
    const rows = kept.map((r, j) => ({ el: r.el, orig: r.orig, top: tapY + j * slotH, bot: tapY + (j + 1) * slotH }));
    const bottom = rows.length > 0 ? rows[rows.length - 1].bot : tapY;
    return { b, x: otherX.get(b) ?? mainX, rows, bottom };
  });

  const ctrlBottom = Math.max(
    mainBottom,
    ...lampLayouts.map((l) => l.bottom),
    ...otherLayouts.map((l) => l.bottom),
    fuseBot,
  );

  const nY = Math.max(
    ctrlBottom + 20,
    powerBottom + 12,
    windMinNY,
    nYWind,
  );
  const lastFlatX = flat.length > 0 ? flat[flat.length - 1].x : 0;
  const windBoxRight = windCols.length ? Math.max(...windCols.map((c) => c.x)) + 65 : 0;
  const railRight = Math.max(
    controlEndX + 8,
    flat.length > 0 ? lastFlatX + (isRevWindIEC ? 60 : 40) : 0,
    windSingleIEC ? lastFlatX + 133 : 0,
    360,
  );

  /* Column separators, like the dashed guides in the book (not on the winding pages). */
  if (!hasWindIEC) {
    const sepXs = [mainX, ...lampGroups.map((g) => g.x), ...otherLayouts.map((l) => l.x)];
    IEC_SEPS = [
      ...sepXs.map((x) => x - colPitch / 2 + 12),
      ...(sepXs.length ? [sepXs[sepXs.length - 1] + colPitch / 2 - 12] : []),
    ];
    els.push(
      <g key="iec-seps" stroke="#c9a6c9" strokeWidth={1.4} strokeDasharray="7 5" fill="none">
        {sepXs.map((x, i) => (
          <path key={`iec-sep-${i}`} d={`M ${x - colPitch / 2 + 12} ${railYs[railYs.length - 1] + 10} V ${nY - 6}`} />
        ))}
        {sepXs.length > 0 && (
          <path d={`M ${sepXs[sepXs.length - 1] + colPitch / 2 - 12} ${railYs[railYs.length - 1] + 10} V ${nY - 6}`} />
        )}
      </g>,
    );
  } else {
    IEC_SEPS = [];
  }

  /* Rails: L1 and N start on the same x, like the book. */
  const railFs = windSingleIEC ? 19 : FS;
  els.push(
    <g key="iec-rails" stroke={INK} fill="none">
      {railYs.map((y, i) => (
        <g key={`iec-lrail-${i}`}>
          <path d={`M ${railX0} ${y} H ${railRight}`} strokeWidth={SWB} />
          <circle cx={42} cy={y} r={windSingleIEC ? 5.5 : 3.4} fill="none" stroke={INK} strokeWidth={2} />
          <path d={railArrow(railRight, y)} fill={INK} stroke="none" />
          {T(windSingleIEC ? 31 : 34, y + (windSingleIEC ? 7 : 5), railLabels[i], 'end', railFs)}
          {T(railRight + 24, y + (windSingleIEC ? 7 : 5), railLabels[i], 'start', railFs)}
        </g>
      ))}
      <g key="iec-nrail">
        <path d={`M ${railX0} ${nY} H ${railRight}`} strokeWidth={SWB} />
        <circle cx={42} cy={nY} r={windSingleIEC ? 5.5 : 3.4} fill="none" stroke={INK} strokeWidth={2} />
        <path d={railArrow(railRight, nY)} fill={INK} stroke="none" />
        {T(windSingleIEC ? 31 : 34, nY + (windSingleIEC ? 7 : 5), 'N', 'end', railFs)}
        {T(railRight + 24, nY + (windSingleIEC ? 7 : 5), 'N', 'start', railFs)}
      </g>
    </g>,
  );

  /* Main column */
  if (main && main.els.length > 0) {
    els.push(
      <g key="iec-main">
        {schCurWrap(shadeForEl?.(mainRows[0].el) ?? null, (<path d={`M ${mainX} ${L1Y} V ${mainRows[0].top} M ${mainX} ${mainBottom} V ${nY}`} stroke={INK} strokeWidth={SW} fill="none" />))}
        <circle cx={mainX} cy={L1Y} r={3.2} fill={INK} stroke="none" />
        <circle cx={mainX} cy={nY} r={3.2} fill={INK} stroke="none" />
        {mainRows.slice(1).map((r, i) =>
          r.top > mainRows[i].bot ? schCurWrap(shadeForEl?.(r.el) ?? null, (
            <path key={`iec-main-gap-${i}`} d={`M ${mainX} ${mainRows[i].bot} V ${r.top}`} stroke={INK} strokeWidth={SW} fill="none" />
          )) : null,
        )}
        {mainRows.map((r, i) => slotGlyph(r.el, mainX, r.top, r.bot, r.gh, `iec-main-${i}-${r.el.key}`))}
      </g>,
    );
    main.parallels.forEach((p, pi) => {
      const lane = mainLanes[pi] ?? 0;
      const xP = mainX + (windSingleIEC ? WP.parDX : PAR_DX) + lane * 44;
      // Winding page: the bypass nodes bracket the bypassed row closely, as in the book.
      const yA = windSingleIEC ? mainRows[clampIdx(p.from, mainN - 1)].c - WP.parUp : mainBounds[clampIdx(p.from, main.els.length)];
      const yB = windSingleIEC ? mainRows[clampIdx(p.to, mainN - 1)].c + WP.parDown : mainBounds[clampIdx(p.to + 1, main.els.length)];
      const pSlot = (yB - yA) / Math.max(1, p.els.length);
      els.push(
        <g key={`iec-main-par-${pi}`}>
          <path
            d={`M ${mainX} ${yA} H ${xP} M ${mainX} ${yB} H ${xP}${p.els.length === 0 ? ` M ${xP} ${yA} V ${yB}` : ''}`}
            stroke={INK}
            strokeWidth={SW}
            fill="none"
          />
          <circle cx={mainX} cy={yA} r={3.2} fill={INK} stroke="none" />
          <circle cx={mainX} cy={yB} r={3.2} fill={INK} stroke="none" />
          {p.els.map((el, k) => slotGlyph(el, xP, yA + k * pSlot, yA + (k + 1) * pSlot, windSingleIEC ? WP.parG : Infinity, `iec-main-par-${pi}-${k}-${el.key}`))}
        </g>,
      );
    });
  }

  /* Lamp groups: one F2 fuse, branches as parallel lanes. */
  lampLayouts.forEach((L, gi) => {
    const g = L.g;
    const f2El: SchEl = {
      kind: 'fuseControl',
      device: 'F2',
      key: `virt-f2-${gi}`,
      t1: '',
      t2: '',
      refIec: 'F2',
      refAnsi: '',
      numIec: '1-2',
      virtual: true,
    };
    const minX = Math.min(...L.lanes.map((l) => l.x));
    const maxX = Math.max(...L.lanes.map((l) => l.x));
    els.push(
      <g key={`iec-lampgrp-${gi}`}>
        {schCurWrap(shadeForEl?.(f2El) ?? null, (<path d={`M ${g.x} ${L1Y} V ${fuseTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
        <circle cx={g.x} cy={L1Y} r={3.2} fill={INK} stroke="none" />
        {iecGlyph(f2El, g.x, fuseTop, fuseBot, `iec-f2-${gi}`)}
        {schCurWrap(shadeForEl?.(f2El) ?? null, (<path d={`M ${minX} ${fuseBot + 10} H ${maxX}`} stroke={INK} strokeWidth={SW} fill="none" />))}
        <circle cx={g.x} cy={fuseBot + 10} r={3.2} fill={INK} stroke="none" />
        {L.lanes.map((lane, li) => {
          // Spine segments only in the gaps between glyph rows. The glyph
          // leads drawn by iecGlyph cover each row interior, so no wire
          // passes through a glyph.
          const spine = [
            `M ${lane.x} ${fuseBot + 10} V ${lane.rows[0] ? lane.rows[0].top : nY}`,
            ...lane.rows.map((r, j) => `M ${lane.x} ${r.bot} V ${lane.rows[j + 1] ? lane.rows[j + 1].top : nY}`),
          ].join(' ');
          return (
            <g key={`iec-lane-${gi}-${li}`}>
              {schCurWrap(shadeForEl?.(lane.rows[0]?.el) ?? null, (<path d={spine} stroke={INK} strokeWidth={SW} fill="none" />))}
              <circle cx={lane.x} cy={nY} r={3.2} fill={INK} stroke="none" />
              {lane.rows.map((r, j) => iecGlyph(r.el, lane.x, r.top, r.bot, `iec-lamp-${gi}-${li}-${j}-${r.el.key}`))}
            </g>
          );
        })}
      </g>,
    );
  });

  /* Other tap columns: branch from the main column at the tap node. */
  otherLayouts.forEach((L, oi) => {
    const tapY = L.rows.length > 0 ? L.rows[0].top : nodeY(L.b.tapAfter);
    const rowByOrig2 = new Map(L.rows.map((r) => [r.orig, { top: r.top, bot: r.bot }]));
    const bTop = L.rows.length > 0 ? L.rows[0].top : tapY;
    const bBot = L.rows.length > 0 ? L.rows[L.rows.length - 1].bot : tapY;
    const bounds = iecBoundaries(L.b.els.length, rowByOrig2, bTop, bBot);
    const lanes2 = laneAssign(L.b.parallels);
    // Spine segments only in the gaps between glyph rows (see lamp lanes).
    const spineOther = [
      `M ${L.x} ${tapY} V ${L.rows[0] ? L.rows[0].top : nY}`,
      ...L.rows.map((r, j) => `M ${L.x} ${r.bot} V ${L.rows[j + 1] ? L.rows[j + 1].top : nY}`),
    ].join(' ');
    els.push(
      <g key={`iec-other-${oi}`}>
        <path d={`M ${mainX} ${tapY} H ${L.x} ${spineOther}`} stroke={INK} strokeWidth={SW} fill="none" />
        {L.b.tapAfter > 0 && <circle cx={mainX} cy={tapY} r={3.2} fill={INK} stroke="none" />}
        <circle cx={L.x} cy={nY} r={3.2} fill={INK} stroke="none" />
        {L.rows.map((r, j) => iecGlyph(r.el, L.x, r.top, r.bot, `iec-other-${oi}-${j}-${r.el.key}`))}
        {L.b.parallels.map((p, pi) => {
          const xP = L.x + PAR_DX + (lanes2[pi] ?? 0) * 44;
          const yA = bounds[clampIdx(p.from, L.b.els.length)];
          const yB = bounds[clampIdx(p.to + 1, L.b.els.length)];
          const pSlot = (yB - yA) / Math.max(1, p.els.length);
          return (
            <g key={`iec-other-par-${oi}-${pi}`}>
              <path
                d={`M ${L.x} ${yA} H ${xP} M ${L.x} ${yB} H ${xP}${p.els.length === 0 ? ` M ${xP} ${yA} V ${yB}` : ''}`}
                stroke={INK}
                strokeWidth={SW}
                fill="none"
              />
              <circle cx={L.x} cy={yA} r={3.2} fill={INK} stroke="none" />
              <circle cx={L.x} cy={yB} r={3.2} fill={INK} stroke="none" />
              {p.els.map((el, k2) =>
                iecGlyph(el, xP, yA + k2 * pSlot, yA + (k2 + 1) * pSlot, `iec-other-par-${oi}-${pi}-${k2}-${el.key}`),
              )}
            </g>
          );
        })}
      </g>,
    );
  });

  /* Power columns */
  if (flat.length > 0) {
    const suppressFuse = singlePhase && !hasWindIEC;
    // T20 draws a lamp-group F2 fuse; the single-phase power fuse then takes F3.
    const singlePhaseFuseRef = lampGroups.length === 0 ? 'F2' : 'F3';
    const terms = powerTermsIEC;
    const motorX = centerX;
    const phaseYOf = (ph: string) => (singlePhase ? L1Y : ph === 'S' ? 44 : ph === 'T' ? 58 : L1Y);
    const tapYOf = (ph: string) => fuseBot + 10 + (ph === 'S' ? 1 : ph === 'T' ? 2 : 0) * 10;
    const windRevMergeY = (ti: number) => poleBot + 10 + ti * 10;

    els.push(
      <g key="iec-power">
        {Array.from(new Set(flat.map((f) => f.groupIdx))).map((gi) => {
          const xs = flat.filter((f) => f.groupIdx === gi).map((f) => f.x);
          if (xs.length < 2) return null;
          const linkY = (poleTop + poleBot) / 2;
          return (
            <path
              key={`iec-powlink-${gi}`}
              d={`M ${Math.min(...xs)} ${linkY} H ${Math.max(...xs)}`}
              stroke={INK}
              strokeWidth={2}
              strokeDasharray="6 4"
              fill="none"
            />
          );
        })}
        {multiGroupIEC ? (
          <g key="iec-pow-multi">
            {flat.map((f) => {
              const fuseEl = f.col.els.find((e) => e.kind === 'fusePower');
              const poleEl = f.col.els.find((e) => e.kind === 'powerPole');
              const laterGroup = f.groupIdx > 0;
              const kk = `iec-pow-${f.groupIdx}-${f.colIdxInGroup}-${f.flatIdx}`;
              if (!laterGroup) {
                const phaseY = phaseYOf(f.col.phase);
                return (
                  <g key={kk}>
                    {!suppressFuse && (
                      <>
                        {schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${phaseY} V ${fuseGTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                        <circle cx={f.x} cy={phaseY} r={3.2} fill={INK} stroke="none" />
                      </>
                    )}
                    {suppressFuse && schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${L1Y} V ${fuseGTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                    {fuseEl && !suppressFuse ? (
                      <>
                        {iecGlyph(
                          {
                            ...fuseEl,
                            refIec: f.flatIdx === 0 ? (singlePhase ? singlePhaseFuseRef : fuseEl.refIec || 'F3') : '',
                            numIec: ['1-2', '3-4', '5-6'][f.colIdxInGroup] ?? fuseEl.numIec,
                          },
                          f.x,
                          fuseGTop,
                          fuseGBot,
                          `${kk}-fuse-${fuseEl.key}`,
                        )}
                        <path d={`M ${f.x} ${fuseGBot} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />
                      </>
                    ) : (
                      <path d={`M ${f.x} ${fuseGTop} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />
                    )}
                    {poleEl ? (
                      slotGlyph(
                        { ...poleEl, refIec: f.colIdxInGroup === 0 ? poleEl.refIec : '' },
                        f.x,
                        poleTop,
                        poleBot,
                        Infinity,
                        `${kk}-pole-${poleEl.key}`,
                      )
                    ) : (
                      <path d={`M ${f.x} ${poleTop} V ${poleBot}`} stroke={INK} strokeWidth={SW} fill="none" />
                    )}
                  </g>
                );
              }
              // Reverse contactor column: tapped from the forward column of the same phase.
              const src =
                flat.find((x) => x.groupIdx === 0 && x.col.phase === f.col.phase) ??
                flat.find((x) => x.groupIdx === 0 && x.colIdxInGroup === f.colIdxInGroup) ??
                flat[0];
              const tapY = tapYOf(f.col.phase);
              return (
                <g key={kk}>
                  {src && (
                    <>
                      <path d={`M ${src.x} ${tapY} H ${f.x}`} stroke={INK} strokeWidth={SW} fill="none" />
                      <circle cx={src.x} cy={tapY} r={3.2} fill={INK} stroke="none" />
                    </>
                  )}
                  <path d={`M ${f.x} ${tapY} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />
                  <circle cx={f.x} cy={tapY} r={3.2} fill={INK} stroke="none" />
                  {poleEl ? (
                    slotGlyph(
                      { ...poleEl, refIec: f.colIdxInGroup === 0 ? poleEl.refIec : '' },
                      f.x,
                      poleTop,
                      poleBot,
                      Infinity,
                      `${kk}-pole-${poleEl.key}`,
                    )
                  ) : (
                    <path d={`M ${f.x} ${poleTop} V ${poleBot}`} stroke={INK} strokeWidth={SW} fill="none" />
                  )}
                </g>
              );
            })}
            {terms.map((t, ti) => {
              const tx = termX.get(t) ?? centerX;
              const my = multiMergeY(ti);
              const cols = flat.filter((f) => f.col.motorTerm === t);
              return (
                <g key={`iec-mm-${t}`}>
                  {cols.map((f) => schCurWrap(motorShadeNow, (
                    <path
                      key={`iec-mmw-${f.groupIdx}-${f.colIdxInGroup}`}
                      d={`M ${f.x} ${poleBot} V ${my} H ${tx}`}
                      stroke={INK}
                      strokeWidth={SW}
                      fill="none"
                    />
                  )))}
                  {cols.length > 0 && <circle cx={tx} cy={my} r={3.2} fill={INK} stroke="none" />}
                  {showOL && schCurWrap(termikShadeNow, (<path d={`M ${tx} ${my} V ${olY}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                </g>
              );
            })}
          </g>
        ) : isRevWindIEC ? (
          <g key="iec-pow-windrev">
            {(() => {
              const fuseCol = flat.find((f) => f.col.els.some((e) => e.kind === 'fusePower')) ?? flat[0];
              const fuseEl = fuseCol.col.els.find((e) => e.kind === 'fusePower');
              const feedX = fuseCol.x;
              const lastX = flat[flat.length - 1].x;
              const busY = fuseBot + 12 + revHeaterShift;
              return (
                <>
                  {schCurWrap(fuseEl ? (shadeForEl?.(fuseEl) ?? motorShadeNow) : motorShadeNow, (<path d={`M ${feedX} ${L1Y} V ${fuseGTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                  <circle cx={feedX} cy={L1Y} r={3.2} fill={INK} stroke="none" />
                  {fuseEl &&
                    iecGlyph(
                      { ...fuseEl, refIec: singlePhase ? singlePhaseFuseRef : fuseEl.refIec || 'F3', numIec: '1-2' },
                      feedX,
                      fuseGTop,
                      fuseGBot,
                      `iec-pow-wind-fuse-${fuseEl.key}`,
                    )}
                  {windHeaterIEC ? (
                    <>
                      {schCurWrap(termikShadeNow, (<path d={`M ${feedX} ${fuseGBot} V ${hBoxTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                      {schCurWrap(motorShadeNow, (<path d={`M ${feedX} ${hBoxBot} V ${busY}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                    </>
                  ) : (
                    <path d={`M ${feedX} ${fuseGBot} V ${busY}`} stroke={INK} strokeWidth={SW} fill="none" />
                  )}
                  <path d={`M ${feedX} ${busY} H ${lastX}`} stroke={INK} strokeWidth={SW} fill="none" />
                  {windHeaterIEC && windHeaterBox(feedX, 'iec-pow-rev-heater')}
                  {flat.map((f) => {
                    const poleEl = f.col.els.find((e) => e.kind === 'powerPole');
                    const kk = `iec-pow-wind-${f.groupIdx}-${f.colIdxInGroup}`;
                    return (
                      <g key={kk}>
                        <path d={`M ${f.x} ${busY} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />
                        <circle cx={f.x} cy={busY} r={3.2} fill={INK} stroke="none" />
                        {poleEl ? (
                          slotGlyph(
                            { ...poleEl, refIec: f.colIdxInGroup === 0 ? poleEl.refIec : '' },
                            f.x,
                            poleTop,
                            poleBot,
                            Infinity,
                            `${kk}-pole-${poleEl.key}`,
                          )
                        ) : (
                          <path d={`M ${f.x} ${poleTop} V ${poleBot}`} stroke={INK} strokeWidth={SW} fill="none" />
                        )}
                      </g>
                    );
                  })}
                  {terms.map((t, ti) => {
                    const tx = termX.get(t) ?? centerX;
                    const my = windRevMergeY(ti);
                    const cols = flat.filter((f) => f.col.motorTerm === t);
                    return (
                      <g key={`iec-wm-${t}`}>
                        {cols.map((f) => schCurWrap(motorShadeNow, (
                          <path
                            key={`iec-wmw-${f.groupIdx}-${f.colIdxInGroup}`}
                            d={`M ${f.x} ${poleBot} V ${my} H ${tx}`}
                            stroke={INK}
                            strokeWidth={SW}
                            fill="none"
                          />
                        )))}
                        {cols.length > 0 && <circle cx={tx} cy={my} r={3.2} fill={INK} stroke="none" />}
                        {schCurWrap(motorShadeNow, (<path d={`M ${tx} ${my} V ${wsTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                      </g>
                    );
                  })}
                </>
              );
            })()}
          </g>
        ) : (
          <>
            {flat.map((f) => {
              const fuseEl = f.col.els.find((e) => e.kind === 'fusePower');
              const poleEl = f.col.els.find((e) => e.kind === 'powerPole');
              const phaseY = phaseYOf(f.col.phase);
              const laterGroup = f.groupIdx > 0;
              // Winding page: only the first column takes the F2 fuse from L1; the rest tap below it.
              const tapCol = windSingleIEC && f.flatIdx > 0;
              const feeds = !laterGroup && !tapCol;
              return (
                <g key={`iec-pow-${f.groupIdx}-${f.colIdxInGroup}-${f.flatIdx}`}>
                  {feeds && !suppressFuse && (
                    <>
                      {schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${phaseY} V ${fuseGTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                      <circle cx={f.x} cy={phaseY} r={3.2} fill={INK} stroke="none" />
                    </>
                  )}
                  {feeds && suppressFuse && schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${L1Y} V ${fuseGTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                  {fuseEl && feeds && !suppressFuse ? (
                    <>
                      {iecGlyph(
                        {
                          ...fuseEl,
                          refIec: f.flatIdx === 0 ? (singlePhase ? singlePhaseFuseRef : fuseEl.refIec || 'F3') : '',
                          numIec: ['1-2', '3-4', '5-6'][f.colIdxInGroup] ?? fuseEl.numIec,
                        },
                        f.x,
                        fuseGTop,
                        fuseGBot,
                        `iec-pow-${f.groupIdx}-${f.colIdxInGroup}-fuse-${fuseEl.key}`,
                      )}
                      {windHeaterIEC ? (
                        <>
                          {schCurWrap(termikShadeNow, (<path d={`M ${f.x} ${fuseGBot} V ${hBoxTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                          {schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${hBoxBot} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                        </>
                      ) : (
                        poleTop > fuseGBot && schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${fuseGBot} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />))
                      )}
                    </>
                  ) : tapCol ? schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${tapNodeY} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />))
                  : schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${fuseGTop} V ${poleTop}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                  {poleEl ? (
                    slotGlyph(
                      { ...poleEl, refIec: f.colIdxInGroup === 0 ? poleEl.refIec : '' },
                      f.x,
                      poleTop,
                      poleBot,
                      windSingleIEC ? WP.poleG : Infinity,
                      `iec-pow-${f.groupIdx}-${f.colIdxInGroup}-pole-${poleEl.key}`,
                    )
                  ) : (
                    <path d={`M ${f.x} ${poleTop} V ${poleBot}`} stroke={INK} strokeWidth={SW} fill="none" />
                  )}
                  {windSingleIEC ? schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${poleBot} V ${wsTop}`} stroke={INK} strokeWidth={SW} fill="none" />))
                  : showOL ? schCurWrap(termikShadeNow, (<path d={`M ${f.x} ${poleBot} V ${olY}`} stroke={INK} strokeWidth={SW} fill="none" />))
                  : schCurWrap(motorShadeNow, (<path d={`M ${f.x} ${poleBot} V ${belowY}`} stroke={INK} strokeWidth={SW} fill="none" />))}
                </g>
              );
            })}
            {windSingleIEC && (
              <g key="iec-fusetap">
                <path d={`M ${flat[0].x} ${tapNodeY} H ${flat[flat.length - 1].x}`} stroke={INK} strokeWidth={SW} fill="none" />
                <circle cx={flat[0].x} cy={tapNodeY} r={3.2} fill={INK} stroke="none" />
              </g>
            )}
            {windHeaterIEC && windHeaterBox(flat[0].x, 'iec-wind-heater')}
          </>
        )}
        {showOL && (
          <g key="iec-olbox">
            {schCurWrap(termikShadeNow, (
              <rect
                x={Math.min(...terms.map((t) => termX.get(t) ?? centerX)) - 26}
                y={olY}
                width={Math.max(...terms.map((t) => termX.get(t) ?? centerX)) - Math.min(...terms.map((t) => termX.get(t) ?? centerX)) + 52}
                height={olH}
                fill="none"
                stroke={INK}
                strokeWidth={SW}
              />
            ))}
            {terms.map((t) => {
              const tx = termX.get(t) ?? centerX;
              const pIdx = t === 'U' ? 0 : t === 'V' ? 1 : 2;
              const hyMid = olY + olH / 2;
              return (
                <g key={`iec-ol-${t}`}>
                  {schCurWrap(termikShadeNow, (
                    <>
                      <path d={`M ${tx} ${olY} V ${hyMid - 8} M ${tx} ${hyMid + 8} V ${olBot}`} stroke={INK} strokeWidth={SW} fill="none" />
                      <path d={`M ${tx} ${hyMid - 8} h -10 v 16 h 10`} stroke={INK} strokeWidth={SW} fill="none" />
                    </>
                  ))}
                  {schCurWrap(termikShadeNow, (<>
                    {T(tx + 7, olY - 10, `${2 * pIdx + 1}`, 'start')}
                    {T(tx + 7, olBot + 17, `${2 * pIdx + 2}`, 'start')}
                  </>))}
                </g>
              );
            })}
            {schCurWrap(termikShadeNow, (<>{T(Math.min(...terms.map((t) => termX.get(t) ?? centerX)) - 34, olY + olH / 2 + 5, 'F4', 'end')}</>))}
          </g>
        )}
        {windCols.length > 0 && windStacksIEC(windCols, nY, wsTop)}
        {sch.motor &&
          !hasWindIEC &&
          (() => {
            const pm = placedMotor(singlePhase ? 'iecMotor1' : 'iecMotor', motorX, motorMy);
            if (!pm) return null;
            const jogY = belowY + 24;
            return (
              <g key="iec-motor">
                {terms.map((t, i) => {
                  const tx = termX.get(t) ?? centerX;
                  const [tipX, tipY] = pm.topTip(i);
                  return schCurWrap(motorShadeNow, (
                    <path
                      key={`iec-mw-${t}`}
                      d={`M ${tx} ${belowY} V ${jogY} H ${tipX} V ${tipY}`}
                      stroke={INK}
                      strokeWidth={SW}
                      fill="none"
                    />
                  ));
                })}
                {pm.node}
                {T(motorX - pm.ringR - 6, motorMy + 5, 'M1', 'end')}
                <path
                  d={`M ${motorX + pm.ringR * 0.72} ${motorMy + pm.ringR * 0.7} H ${railRight} V ${nY - 10}`}
                  stroke={INK}
                  strokeWidth={1.8}
                  strokeDasharray="7 4"
                  fill="none"
                />
                <path d={railArrow(railRight, nY - 10)} fill={INK} stroke="none" />
                {T(railRight + 20, nY - 5, 'PE', 'start')}
              </g>
            );
          })()}
      </g>,
    );
  }

  // The dashed box legend sits right of the box: keep it inside the sheet.
  const w = Math.max(railRight + 60, 380, windCols.length ? windBoxRight + 5 + 41 + 200 : 0);
  const h = nY + 34;
  return {
    node: (
      <svg viewBox={`0 0 ${w} ${h}`} className="schematicSvg" role="img" aria-label="Devre şeması IEC">
        <rect x={0} y={0} width={w} height={h} fill={PAPER} />
        {els}
      </svg>
    ),
    w,
    h,
  };
}

/* ==================== ANSI drawing ==================== */

function renderANSI(sch: Schematic): { node: ReactNode; w: number; h: number } {
  const els: ReactNode[] = [];
  const singlePhase = sch.singlePhase;
  SW = 2.4;
  timerOff = sch.zrMode === 'ters';
  ansiKeepDeviceRefs =
    singlePhase ||
    sch.branches.some((b) =>
      [...b.els, ...b.parallels.flatMap((p) => p.els)].some(
        (e) => e.kind === 'timerNC' || e.kind === 'timerNO',
      ),
    );
  ansiButtonLabels = new Map();
  if (!ansiKeepDeviceRefs) {
    const devs: string[] = [];
    const allElsNow = sch.branches.flatMap((b) => [...b.els, ...b.parallels.flatMap((p) => p.els)]);
    for (const e of allElsNow) {
      if ((e.kind === 'buttonNC' || e.kind === 'buttonNO') && !(e.refIec || '').startsWith('LS') && !devs.includes(e.device)) devs.push(e.device);
    }
    const soleNc = devs.length === 1 && !allElsNow.some((e) => e.device === devs[0] && e.kind === 'buttonNO');
    devs.forEach((d, i) => ansiButtonLabels.set(d, soleNc ? 'b0' : 'b' + (i + 1)));
  }
  const xL = 84;
  const innerL = 108;
  const top = 92;

  const mainIdxRaw = sch.branches.findIndex((b) => b.isMain);
  const mainIdx = mainIdxRaw >= 0 ? mainIdxRaw : sch.branches.length > 0 ? 0 : -1;
  const main = mainIdx >= 0 ? sch.branches[mainIdx] : undefined;
  const mainHasFuse = main?.els[0]?.kind === 'fuseControl';

  type Rung = {
    b: Schematic['branches'][number];
    bi: number;
    rungEls: SchEl[];
    origIdx: number[];
  };
  const rungs: Rung[] = sch.branches.map((b, bi) => {
    if (bi === mainIdx) {
      const rungEls = mainHasFuse ? b.els.slice(1) : b.els.slice();
      const origIdx = rungEls.map((_, j) => j + (mainHasFuse ? 1 : 0));
      return { b, bi, rungEls, origIdx };
    }
    const prefixKeys = new Set(main ? main.els.slice(0, clampIdx(b.tapAfter, main.els.length)).map((e) => e.key) : []);
    const kept: { el: SchEl; orig: number }[] = [];
    b.els.forEach((el, orig) => {
      if (!prefixKeys.has(el.key)) kept.push({ el, orig });
    });
    return { b, bi, rungEls: kept.map((k2) => k2.el), origIdx: kept.map((k2) => k2.orig) };
  });

  const maxEls = rungs.reduce((m, r) => Math.max(m, r.rungEls.length), 0);
  const innerW = Math.max(520, maxEls * 92);
  const xR = innerL + innerW;
  const xMp = xR + 24;
  const maxPar = sch.branches.reduce((m, b) => Math.max(m, b.parallels.length), 0);
  const rungH = Math.max(140, 78 + maxPar * 62);
  const ctrlBot = top + sch.branches.length * rungH + 8;
  const mainRung = mainIdx >= 0 ? rungs[mainIdx] : undefined;
  const mainSlotW = mainRung && mainRung.rungEls.length > 0 ? innerW / mainRung.rungEls.length : 0;
  const mainY = mainIdx >= 0 ? top + mainIdx * rungH : top;

  const rungBoundary = (rung: Rung, xStart: number, slotW: number, origBoundary: number): number => {
    const sIdx = rung.origIdx.findIndex((o) => o >= origBoundary);
    if (sIdx >= 0) return xStart + sIdx * slotW;
    return xStart + rung.rungEls.length * slotW;
  };

  const flatRes = flattenPower(sch, xMp + 64, 48, 28);
  const flat = flatRes.flat;
  const powTop = top;
  const hasWindA = !!sch.aux?.winding;
  const groupCountA = new Set(flat.map((f) => f.groupIdx)).size;
  const isRevWindA = hasWindA && groupCountA > 1;
  const windSingleA = hasWindA && !isRevWindA && flat.length > 0;
  // Three-phase reversing (T10/T11/T15): two contactor groups on the power side.
  const multiGroupA = !hasWindA && groupCountA > 1;
  const powerTermsA = Array.from(new Set(flat.map((f) => f.col.motorTerm)));
  const termXA = new Map<string, number>();
  for (const t of powerTermsA) {
    const f0 =
      flat.find((f) => f.col.motorTerm === t && f.groupIdx === 0) ?? flat.find((f) => f.col.motorTerm === t);
    if (f0) termXA.set(t, f0.x);
  }
  const powCenterA = powerTermsA.length
    ? powerTermsA.reduce((s, t) => s + (termXA.get(t) ?? 0), 0) / powerTermsA.length
    : flat.length
      ? flat.reduce((s, f) => s + f.x, 0) / flat.length
      : 0;
  const poleBotA = multiGroupA ? powTop + 110 : powTop + 96;
  const lastMergeA = multiGroupA ? poleBotA + 10 + Math.max(0, powerTermsA.length - 1) * 10 : poleBotA;
  const olYA = multiGroupA ? lastMergeA + 12 : powTop + 102;
  const olBotA = olYA + 40;
  const showOLA = flatRes.showOL && flat.length > 0 && !hasWindA;
  const belowYA = showOLA ? olBotA : multiGroupA ? lastMergeA + 10 : poleBotA;
  const motorMyA = belowYA + 96;
  const lastColXA = flat.length > 0 ? flat[flat.length - 1].x : 0;
  const windElsA = (f: FlatCol) => f.col.els.filter((e) => e.kind === 'winding' || e.kind === 'capacitor' || e.kind === 'saContact');
  const windHeaterA = hasWindA && flat.some((f) => f.col.els.some((e) => e.kind === 'heater'));
  const windTermA = (t: string) =>
    hasWindA ? (flat.find((f) => f.col.motorTerm === t && f.groupIdx === 0) ?? flat.find((f) => f.col.motorTerm === t) ?? flat[0]) : null;

  // Winding pages (single-phase and its reversing variant): the windings are ladder rungs
  // below the control rungs, on the same R / Mp rails (no separate power section).
  const lastRung = rungs[rungs.length - 1];
  const lastRungY = top + (rungs.length - 1) * rungH;
  const lastPar = lastRung ? lastRung.b.parallels.length : 0;
  const windY0 =
    lastRungY + (lastPar > 0 ? 66 + (lastPar - 1) * 62 + 82 : 104) + (windHeaterA ? 34 : 0);
  const windRowStep = isRevWindA ? 132 : 104;
  const olWindH = 32;
  const olWindTop = windY0 - 56;
  const olWindBot = olWindTop + olWindH;
  const windRows: { t: 'U' | 'V'; y: number }[] = [];
  if (hasWindA) {
    (['U', 'V'] as const).forEach((t) => {
      if (flat.some((f) => f.col.motorTerm === t)) windRows.push({ t, y: windY0 + windRows.length * windRowStep });
    });
  }
  const railBot = windRows.length ? windRows[windRows.length - 1].y + (isRevWindA ? 112 : 60) : ctrlBot;

  /* Rails */
  els.push(
    <g key="ansi-rails" stroke={INK} fill="none">
      {windHeaterA ? (
        <>
          {mainHasFuse ? (
            <>
              <path d={`M ${xL} ${top - 22} V ${top - 20}`} strokeWidth={SW} />
              <path d={`M ${xL} ${top - 4} V ${olWindTop}`} strokeWidth={SW} />
            </>
          ) : (
            <path d={`M ${xL} ${top - 22} V ${olWindTop}`} strokeWidth={SW} />
          )}
          <path d={`M ${xL} ${olWindBot} V ${railBot}`} strokeWidth={SW} />
          <g key="ansi-wind-heater">
            {schCurWrap(termikShadeNow, (
              <>
                <rect x={xL - 22} y={olWindTop} width={44} height={olWindH} stroke={INK} strokeWidth={SW} />
                <path
                  d={`M ${xL} ${olWindTop} q -10 8 0 16 q 10 8 0 16`}
                  stroke={INK}
                  strokeWidth={SW}
                  fill="none"
                />
              </>
            ))}
            {T(xL - 28, olWindTop + 20, 'OL', 'end', 13)}
          </g>
        </>
      ) : mainHasFuse ? (
        <>
          <path d={`M ${xL} ${top - 22} V ${top - 20}`} strokeWidth={SW} />
          <path d={`M ${xL} ${top - 4} V ${railBot}`} strokeWidth={SW} />
        </>
      ) : (
        <path d={`M ${xL} ${top - 22} V ${railBot}`} strokeWidth={SW} />
      )}
      <circle cx={xL} cy={top - 26} r={4} fill={PAPER} stroke={INK} strokeWidth={2} />
      {T(xL, top - 36, 'R')}
      {mainHasFuse && (
        <>
          <rect x={xL - 6} y={top - 20} width={12} height={16} fill={PAPER} stroke={INK} strokeWidth={SW} />
          <path d={`M ${xL - 6} ${top - 15} H ${xL + 6} M ${xL - 6} ${top - 9} H ${xL + 6}`} stroke={INK} strokeWidth={SW} />
          {T(xL - 10, top - 3, 'e1', 'end')}
        </>
      )}
      <path d={`M ${xMp} ${top - 22} V ${railBot}`} strokeWidth={SW} />
      <circle cx={xMp} cy={top - 26} r={4} fill={PAPER} stroke={INK} strokeWidth={2} />
      {T(xMp, top - 36, 'Mp')}
    </g>,
  );

  /* Rungs */
  rungs.forEach((rung) => {
    const b = rung.b;
    const bi = rung.bi;
    const y = top + bi * rungH;
    const isMainRung = bi === mainIdx;
    const tapNodeX = innerL + clampIdx(b.tapAfter - (mainHasFuse ? 1 : 0), mainRung ? mainRung.rungEls.length : 0) * mainSlotW;
    const xStart = !isMainRung && b.tapAfter > 0 ? tapNodeX : innerL;
    const slotW = rung.rungEls.length > 0 ? (xR - xStart) / rung.rungEls.length : xR - xStart;
    els.push(
      <g key={`ansi-rung-${bi}`}>
        {!isMainRung && b.tapAfter > 0 ? (
          <>
            <path d={`M ${xStart} ${mainY} V ${y}`} stroke={INK} strokeWidth={SW} fill="none" />
            <circle cx={xStart} cy={mainY} r={3.2} fill={INK} stroke="none" />
          </>
        ) : (
          <>
            <path d={`M ${xL} ${y} H ${innerL}`} stroke={INK} strokeWidth={SW} fill="none" />
            <circle cx={xL} cy={y} r={3.2} fill={INK} stroke="none" />
          </>
        )}
        {rung.rungEls.length === 0 && <path d={`M ${xStart} ${y} H ${xR}`} stroke={INK} strokeWidth={SW} fill="none" />}
        {rung.rungEls.map((el, i) =>
          ansiGlyph(el, y, xStart + i * slotW, xStart + (i + 1) * slotW, `ansi-r${bi}-${i}-${el.key}`),
        )}
        <path d={`M ${xR} ${y} H ${xMp}`} stroke={INK} strokeWidth={SW} fill="none" />
        <circle cx={xMp} cy={y} r={3.2} fill={INK} stroke="none" />
        {b.parallels.map((p, pi) => {
          const yP = y + 66 + pi * 62;
          const xA = rungBoundary(rung, xStart, slotW, clampIdx(p.from, b.els.length));
          const xB = rungBoundary(rung, xStart, slotW, clampIdx(p.to + 1, b.els.length));
          const seg = (xB - xA) / Math.max(1, p.els.length);
          return (
            <g key={`ansi-r${bi}-par-${pi}`}>
              <path d={`M ${xA} ${y} V ${yP} M ${xB} ${y} V ${yP}`} stroke={INK} strokeWidth={SW} fill="none" />
              {p.els.length === 0 && <path d={`M ${xA} ${yP} H ${xB}`} stroke={INK} strokeWidth={SW} fill="none" />}
              {p.els.map((el, k2) =>
                ansiGlyph(el, yP, xA + k2 * seg, xA + (k2 + 1) * seg, `ansi-r${bi}-par-${pi}-${k2}-${el.key}`),
              )}
              <circle cx={xA} cy={y} r={3.2} fill={INK} stroke="none" />
              <circle cx={xB} cy={y} r={3.2} fill={INK} stroke="none" />
            </g>
          );
        })}
      </g>,
    );
  });

  /* Winding rungs (winding pages): contactor contact(s), then Ana Sargı / Yardımcı Sargı chain. */
  if (windRows.length > 0) {
    const revRefs = Array.from(
      new Set(flat.map((f) => f.group?.refAnsi).filter((r): r is string => !!r)),
    );
    els.push(
      <g key="ansi-windrungs">
        {windRows.map(({ t, y }) => {
          const f0 = windTermA(t);
          if (!f0) return null;
          const poleEl = f0.col.els.find((e) => e.kind === 'powerPole');
          const contactRefs = isRevWindA
            ? revRefs
            : [f0.group ? f0.group.refAnsi : (poleEl?.refAnsi ?? 'M')];
          return windRungANSI(t, y, xL, xMp, contactRefs.length ? contactRefs.slice(0, 2) : 'M', windElsA(f0));
        })}
      </g>,
    );
  }

  /* Power */
  if (flat.length > 0 && !hasWindA) {
    const suppressFuseA = singlePhase && !hasWindA;
    const mx = powCenterA;
    els.push(
      <g key="ansi-power">
        {flat.map((f) => {
          const fuseEl = f.col.els.find((e) => e.kind === 'fusePower');
          const poleEl = f.col.els.find((e) => e.kind === 'powerPole');
          const fuseMid = powTop + 24;
          const poleMid = multiGroupA ? powTop + 94 : powTop + 72;
          const laterGroup = f.groupIdx > 0;
          const tapped = multiGroupA && laterGroup;
          const tapY = powTop + 54 + (f.col.phase === 'S' ? 8 : f.col.phase === 'T' ? 16 : 0);
          const poleFeedY = multiGroupA ? poleMid - 6 : powTop + 48;
          return (
            <g key={`ansi-pow-${f.groupIdx}-${f.colIdxInGroup}-${f.flatIdx}`}>
              {!laterGroup && (
                <>
                  <circle cx={f.x} cy={powTop - 24} r={4} fill={PAPER} stroke={INK} strokeWidth={2} />
                  {T(f.x, powTop - 34, f.col.phase || '•')}
                  <path d={`M ${f.x} ${powTop - 20} V ${powTop}`} stroke={INK} strokeWidth={SW} fill="none" />
                </>
              )}
              {!tapped &&
                (fuseEl && !suppressFuseA ? (
                  <>
                    <path
                      d={`M ${f.x} ${powTop} V ${fuseMid - 9} M ${f.x} ${fuseMid + 9} V ${poleFeedY}`}
                      stroke={INK}
                      strokeWidth={SW}
                      fill="none"
                    />
                    <rect x={f.x - 6} y={fuseMid - 9} width={12} height={18} fill={PAPER} stroke={INK} strokeWidth={SW} />
                    <path d={`M ${f.x - 6} ${fuseMid - 4} H ${f.x + 6} M ${f.x - 6} ${fuseMid + 4} H ${f.x + 6}`} stroke={INK} strokeWidth={SW} fill="none" />
                    {f.flatIdx === 0 && T(f.x - 10, fuseMid + 5, 'e2', 'end')}
                  </>
                ) : (
                  <path d={`M ${f.x} ${powTop} V ${poleFeedY}`} stroke={INK} strokeWidth={SW} fill="none" />
                ))}
              {tapped && <path d={`M ${f.x} ${tapY} V ${poleFeedY}`} stroke={INK} strokeWidth={SW} fill="none" />}
              {poleEl ? (
                <>
                  <path
                    d={`M ${f.x} ${poleFeedY} V ${poleMid - 6} M ${f.x} ${poleMid + 6} V ${poleBotA}`}
                    stroke={INK}
                    strokeWidth={SW}
                    fill="none"
                  />
                  <path
                    d={`M ${f.x - 16} ${poleMid - 5} H ${f.x + 16} M ${f.x - 16} ${poleMid + 5} H ${f.x + 16}`}
                    stroke={INK}
                    strokeWidth={SWB}
                    fill="none"
                  />
                  {f.firstPoleInGroup &&
                    T(f.x - 20, poleMid + 5, f.group ? f.group.refAnsi : poleEl.refAnsi, 'end')}
                </>
              ) : (
                <path d={`M ${f.x} ${poleFeedY} V ${poleBotA}`} stroke={INK} strokeWidth={SW} fill="none" />
              )}
              {showOLA && !multiGroupA && (
                <path d={`M ${f.x} ${poleBotA} V ${olYA}`} stroke={INK} strokeWidth={SW} fill="none" />
              )}
            </g>
          );
        })}
        {multiGroupA &&
          flat
            .filter((f) => f.groupIdx > 0)
            .map((f) => {
              const src =
                flat.find((x) => x.groupIdx === 0 && x.col.phase === f.col.phase) ??
                flat.find((x) => x.groupIdx === 0 && x.colIdxInGroup === f.colIdxInGroup) ??
                flat[0];
              if (!src) return null;
              const tapY = powTop + 54 + (f.col.phase === 'S' ? 8 : f.col.phase === 'T' ? 16 : 0);
              return (
                <g key={`ansi-tap-${f.groupIdx}-${f.colIdxInGroup}`}>
                  <path d={`M ${src.x} ${tapY} H ${f.x}`} stroke={INK} strokeWidth={SW} fill="none" />
                  <circle cx={src.x} cy={tapY} r={3.2} fill={INK} stroke="none" />
                  <circle cx={f.x} cy={tapY} r={3.2} fill={INK} stroke="none" />
                </g>
              );
            })}
        {multiGroupA &&
          powerTermsA.map((t, ti) => {
            const tx = termXA.get(t) ?? powCenterA;
            const my = poleBotA + 10 + ti * 10;
            const cols = flat.filter((f) => f.col.motorTerm === t);
            return (
              <g key={`ansi-mm-${t}`}>
                {cols.map((f) => (
                  <path
                    key={`ansi-mmw-${f.groupIdx}-${f.colIdxInGroup}`}
                    d={`M ${f.x} ${poleBotA} V ${my} H ${tx}`}
                    stroke={INK}
                    strokeWidth={SW}
                    fill="none"
                  />
                ))}
                {cols.length > 0 && <circle cx={tx} cy={my} r={3.2} fill={INK} stroke="none" />}
                {schCurWrap(showOLA ? termikShadeNow : motorShadeNow, (<path
                  d={`M ${tx} ${my} V ${showOLA ? olYA : belowYA}`}
                  stroke={INK}
                  strokeWidth={SW}
                  fill="none"
                />))}
              </g>
            );
          })}
        {showOLA &&
          (() => {
            const olXs = multiGroupA
              ? powerTermsA.map((t) => termXA.get(t) ?? powCenterA)
              : flat.map((f) => f.x);
            const boxL = Math.min(...olXs) - 24;
            const boxR = Math.max(...olXs) + 24;
            return (
              <g key="ansi-olbox">
                {schCurWrap(termikShadeNow, (
                  <>
                    <rect
                      x={boxL}
                      y={olYA}
                      width={boxR - boxL}
                      height={40}
                      fill="none"
                      stroke={INK}
                      strokeWidth={SW}
                    />
                    {olXs.map((x, i) => (
                      <path
                        key={`ansi-ol-${i}`}
                        d={`M ${x} ${olYA} q -10 10 0 20 q 10 10 0 20`}
                        stroke={INK}
                        strokeWidth={SW}
                        fill="none"
                      />
                    ))}
                  </>
                ))}
                {schCurWrap(termikShadeNow, (<>{T(boxL - 8, olYA + 25, 'OL', 'end')}</>))}
              </g>
            );
          })()}
        {sch.motor &&
          (() => {
            const pm = placedMotor(singlePhase ? 'ansiMotor1' : 'ansiMotor', mx, motorMyA);
            if (!pm) return null;
            const jogY = belowYA + 18;
            const wires = multiGroupA
              ? powerTermsA.map((t, i) => ({ x: termXA.get(t) ?? mx, i, key: t }))
              : flat.map((f, i) => ({ x: f.x, i, key: `${f.groupIdx}-${f.colIdxInGroup}-${f.flatIdx}` }));
            return (
              <g key="ansi-motor">
                {wires.map(({ x, i, key }) => {
                  const [tipX, tipY] = pm.topTip(i);
                  return schCurWrap(motorShadeNow, (
                    <path
                      key={`ansi-mw-${key}`}
                      d={`M ${x} ${belowYA} V ${jogY} H ${tipX} V ${tipY}`}
                      stroke={INK}
                      strokeWidth={SW}
                      fill="none"
                    />
                  ));
                })}
                {pm.node}
                {T(mx - pm.ringR - 6, motorMyA + 5, 'M1', 'end')}
              </g>
            );
          })()}
      </g>,
    );
  }

  const w = Math.max(xMp + 40, flat.length > 0 && !hasWindA ? lastColXA + 36 : 0);
  const h = Math.max(
    ctrlBot + 16,
    windRows.length > 0
      ? railBot + 20
      : flat.length > 0
        ? sch.motor
          ? motorMyA + 54
          : belowYA + 40
        : 0,
  );
  return {
    node: (
      <svg viewBox={`0 0 ${w} ${h}`} className="schematicSvg" role="img" aria-label="Devre şeması ANSI">
        <rect x={0} y={0} width={w} height={h} fill={PAPER} />
        {els}
      </svg>
    ),
    w,
    h,
  };
}

export function SchematicDrawing({
  sch,
  norm,
  shadeFor,
  motorShade,
  termikShade,
}: {
  sch: Schematic;
  norm: Norm;
  shadeFor?: (el: SchEl) => string | null;
  motorShade?: string | null;
  termikShade?: string | null;
}) {
  shadeForEl = shadeFor ?? null;
  motorShadeNow = motorShade ?? null;
  termikShadeNow = termikShade ?? null;
  const r = norm === 'IEC' ? renderIEC(sch) : renderANSI(sch);
  return <>{r.node}<style>{`.schematicSvg text{pointer-events:none}`}</style></>;
}
