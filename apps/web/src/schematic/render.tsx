// Canlı şema çizimi (IEC yukarıdan aşağıya · ANSI soldan sağa).
// Semboller: MEB Görsel 1.32 (s.37–39) + çizim kuralları §1.3 (s.41–42).
// İsimlendirme: Tablo 1.9 (s.41). Ek (bağlantı noktası) işareti: Görsel 1.33
// — IEC ve ANSI'de dolu nokta (ortak eklemede nokta, geçişte noktasız).
import type { ReactNode } from 'react';
import type { SchEl, Schematic } from './model';

export type Norm = 'IEC' | 'ANSI';

const INK = '#1c1c1e';
const PAPER = '#efe9d6';
const LAMP_COLOR: Record<string, string> = { 'kırmızı': '#c62828', 'yeşil': '#1e7a34', 'sarı': '#c9a227' };

const FS = 9;
const W3 = 1.6;
const W2 = 2.2;

function T(x: number, y: number, s: string, anchor: 'start' | 'middle' | 'end' = 'middle') {
  if (!s) return null;
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={FS} fill={INK} fontFamily="system-ui, sans-serif" fontWeight={600}>
      {s}
    </text>
  );
}

/* ==================== IEC (dikey) glifler — sabit boyut ====================
   Glif (x, yTop, yBot): üst uç yTop, alt uç yBot; gövde mid etrafında sabit. */

function iecGlyph(el: SchEl, x: number, yTop: number, yBot: number): ReactNode {
  const mid = (yTop + yBot) / 2;
  const ref = el.refIec;
  const num = el.numIec?.split('-');
  const labels = (
    <>
      {T(x - 13, mid + 3, ref, 'end')}
      {num && T(x + 8, yTop + 10, num[0], 'start')}
      {num && T(x + 8, yBot - 1, num[1], 'start')}
    </>
  );
  const leads = (topEnd: number, botStart: number, w = W3) => (
    <path d={`M ${x} ${yTop} V ${topEnd} M ${x} ${botStart} V ${yBot}`} stroke={INK} strokeWidth={w} fill="none" />
  );
  switch (el.kind) {
    case 'fuseControl':
    case 'fusePower':
      return <g key={el.key}>
        {leads(mid - 9, mid + 9)}
        <rect x={x - 5} y={mid - 9} width={10} height={18} fill="none" stroke={INK} strokeWidth={W3} />
        {labels}
      </g>;
    case 'coil':
      return <g key={el.key}>
        {leads(mid - 8, mid + 8)}
        <rect x={x - 8} y={mid - 8} width={16} height={16} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${x - 8} ${mid + 8} L ${x + 8} ${mid - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        {labels}
      </g>;
    case 'heater':
      return <g key={el.key}>
        {leads(mid - 10, mid + 10, W2)}
        <rect x={x - 15} y={mid - 10} width={30} height={20} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${x - 15} ${mid} h 7 v 6 h 8 v -6 h 8`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(x - 19, mid + 3, ref, 'end')}
        {num && T(x + 8, yTop + 10, num[0], 'start')}
        {num && T(x + 8, yBot - 1, num[1], 'start')}
      </g>;
    case 'lamp': {
      const c = LAMP_COLOR[el.color ?? ''] ?? INK;
      return <g key={el.key}>
        {leads(mid - 9, mid + 9)}
        <circle cx={x} cy={mid} r={9} fill="none" stroke={c} strokeWidth={W3} />
        <path d={`M ${x - 6} ${mid - 6} L ${x + 6} ${mid + 6} M ${x + 6} ${mid - 6} L ${x - 6} ${mid + 6}`} stroke={c} strokeWidth={1.4} fill="none" />
        {labels}
      </g>;
    }
    case 'buttonNO':
      return <g key={el.key}>
        {leads(mid - 4, mid + 8)}
        <path d={`M ${x} ${mid - 4} L ${x + 9} ${mid + 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${x} ${mid + 11} V ${yBot}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${x - 13} ${mid + 2} H ${x - 2} M ${x - 13} ${mid + 2} V ${mid - 8} M ${x - 9} ${mid - 3} H ${x - 2}`} stroke={INK} strokeWidth={W3} fill="none" />
        {labels}
      </g>;
    case 'buttonNC':
      return <g key={el.key}>
        {leads(mid - 4, mid + 8)}
        <path d={`M ${x} ${mid - 4} V ${mid + 8} M ${x} ${mid + 5} H ${x + 5}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${x - 13} ${mid + 2} H ${x - 2} M ${x - 13} ${mid + 2} V ${mid - 8} M ${x - 9} ${mid - 3} H ${x - 2}`} stroke={INK} strokeWidth={W3} fill="none" />
        {labels}
      </g>;
    case 'thermalNC':
      return <g key={el.key}>
        {leads(mid - 4, mid + 8)}
        <path d={`M ${x} ${mid - 4} V ${mid + 8} M ${x} ${mid + 5} H ${x + 5}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${x - 2} ${mid - 5} h -8 M ${x - 10} ${mid - 9} v 8 M ${x - 6} ${mid - 5} l -4 6`} stroke={INK} strokeWidth={W3} fill="none" />
        {labels}
      </g>;
    case 'contactNO':
    case 'timerNO':
      return <g key={el.key}>
        {leads(mid - 4, mid + 8)}
        <path d={`M ${x} ${mid - 4} L ${x + 9} ${mid + 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${x} ${mid + 11} V ${yBot}`} stroke={INK} strokeWidth={W3} fill="none" />
        {el.kind === 'timerNO' && <path d={`M ${x - 3} ${mid - 5} a 7 7 0 0 0 -7 7 M ${x - 7} ${mid - 3} l 5 4 M ${x - 9} ${mid} l 4 -4`} stroke={INK} strokeWidth={1.4} fill="none" />}
        {labels}
      </g>;
    case 'contactNC':
    case 'timerNC':
      return <g key={el.key}>
        {leads(mid - 4, mid + 8)}
        <path d={`M ${x} ${mid - 4} V ${mid + 8} M ${x} ${mid + 5} H ${x + 5}`} stroke={INK} strokeWidth={W3} fill="none" />
        {el.kind === 'timerNC' && <path d={`M ${x - 3} ${mid - 5} a 7 7 0 0 0 -7 7 M ${x - 7} ${mid - 3} l 5 4 M ${x - 9} ${mid} l 4 -4`} stroke={INK} strokeWidth={1.4} fill="none" />}
        {labels}
      </g>;
    case 'powerPole':
      return <g key={el.key}>
        {leads(mid - 4, mid + 8, W2)}
        <path d={`M ${x} ${mid - 4} L ${x + 9} ${mid + 8}`} stroke={INK} strokeWidth={W2} fill="none" />
        <path d={`M ${x} ${mid + 11} V ${yBot}`} stroke={INK} strokeWidth={W2} fill="none" />
        {labels}
      </g>;
    default:
      return null;
  }
}

/* ==================== ANSI (yatay) glifler — sabit boyut + uç hatları ====================
   Glif (y, xL, xR): sol uç xL, sağ uç xR; her glif kendi uç hatlarını çizer. */

function ansiGlyph(el: SchEl, y: number, xL: number, xR: number): ReactNode {
  const mid = (xL + xR) / 2;
  const ref = el.refAnsi;
  const lead = (a: number, b: number, w = W3) => (
    <path d={`M ${a} ${y} H ${b}`} stroke={INK} strokeWidth={w} fill="none" />
  );
  switch (el.kind) {
    case 'fuseControl':
    case 'fusePower':
      return <g key={el.key}>
        {lead(xL, mid - 8)}
        {lead(mid + 8, xR)}
        <rect x={mid - 8} y={y - 6} width={16} height={12} fill="none" stroke={INK} strokeWidth={W3} />
        {T(mid, y - 10, ref)}
      </g>;
    case 'coil':
      return <g key={el.key}>
        {lead(xL, mid - 11)}
        {lead(mid + 11, xR)}
        <circle cx={mid} cy={y} r={11} fill="none" stroke={INK} strokeWidth={W3} />
        {T(mid, y + 3, ref)}
      </g>;
    case 'heater':
      return <g key={el.key}>
        {lead(xL, xL + 6)}
        {lead(xR - 6, xR)}
        <path d={`M ${xL + 6} ${y} q 4 -9 8 0 q 4 9 8 0 q 4 -9 8 0 q 4 9 8 0`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(mid, y - 10, 'OL')}
      </g>;
    case 'lamp': {
      const c = LAMP_COLOR[el.color ?? ''] ?? INK;
      return <g key={el.key}>
        {lead(xL, mid - 8)}
        {lead(mid + 8, xR)}
        <circle cx={mid} cy={y} r={8} fill="none" stroke={c} strokeWidth={W3} />
        <path d={`M ${mid - 5} ${y - 5} L ${mid + 5} ${y + 5} M ${mid + 5} ${y - 5} L ${mid - 5} ${y + 5}`} stroke={c} strokeWidth={1.4} fill="none" />
        {T(mid, y - 12, ref)}
      </g>;
    }
    case 'buttonNO':
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <circle cx={xL + 8} cy={y} r={2.4} fill="none" stroke={INK} strokeWidth={1.4} />
        <circle cx={xR - 8} cy={y} r={2.4} fill="none" stroke={INK} strokeWidth={1.4} />
        <path d={`M ${mid - 5} ${y} V ${y - 8} H ${mid + 5} V ${y}`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(mid, y - 13, ref)}
      </g>;
    case 'buttonNC':
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <circle cx={xL + 8} cy={y} r={2.4} fill="none" stroke={INK} strokeWidth={1.4} />
        <circle cx={xR - 8} cy={y} r={2.4} fill="none" stroke={INK} strokeWidth={1.4} />
        <path d={`M ${xL + 8} ${y} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${mid - 6} ${y - 4} L ${mid + 2} ${y + 5} M ${mid} ${y - 6} L ${mid - 2} ${y + 5}`} stroke={INK} strokeWidth={1.4} fill="none" />
        <path d={`M ${mid - 5} ${y + 6} V ${y + 12} H ${mid + 5} V ${y + 6}`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(mid, y - 12, ref)}
      </g>;
    case 'thermalNC':
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <circle cx={xL + 8} cy={y} r={2.4} fill="none" stroke={INK} strokeWidth={1.4} />
        <circle cx={xR - 8} cy={y} r={2.4} fill="none" stroke={INK} strokeWidth={1.4} />
        <path d={`M ${xL + 8} ${y} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${mid - 6} ${y - 4} L ${mid + 2} ${y + 5} M ${mid} ${y - 6} L ${mid - 2} ${y + 5}`} stroke={INK} strokeWidth={1.4} fill="none" />
        {T(mid, y - 12, ref)}
      </g>;
    case 'contactNO':
    case 'timerNO':
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <path d={`M ${xL + 8} ${y} V ${y - 9} M ${xL + 8} ${y - 9} L ${xR - 16} ${y - 1}`} stroke={INK} strokeWidth={W3} fill="none" />
        {el.kind === 'timerNO' && <path d={`M ${mid - 2} ${y - 7} a 6 6 0 0 0 -6 6 M ${mid - 6} ${y - 5} l 5 4 M ${mid - 8} ${y - 2} l 4 -4`} stroke={INK} strokeWidth={1.4} fill="none" />}
        {el.kind === 'timerNO' && T(mid, y - 13, el.timerTag ?? 'TC')}
        {T(mid, y + 17, ref)}
      </g>;
    case 'contactNC':
    case 'timerNC':
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <path d={`M ${xL + 8} ${y} V ${y - 9} M ${xR - 8} ${y} V ${y - 9}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${xL + 8} ${y} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${mid - 6} ${y - 4} L ${mid + 2} ${y + 5} M ${mid} ${y - 6} L ${mid - 2} ${y + 5}`} stroke={INK} strokeWidth={1.4} fill="none" />
        {el.kind === 'timerNC' && <path d={`M ${mid - 2} ${y - 7} a 6 6 0 0 0 -6 6 M ${mid - 6} ${y - 5} l 5 4 M ${mid - 8} ${y - 2} l 4 -4`} stroke={INK} strokeWidth={1.4} fill="none" />}
        {el.kind === 'timerNC' && T(mid, y - 13, el.timerTag ?? 'TO')}
        {T(mid, y + 17, ref)}
      </g>;
    case 'powerPole':
      return <g key={el.key}>
        {lead(xL, xL + 8, W2)}
        {lead(xR - 8, xR, W2)}
        <path d={`M ${xL + 8} ${y} V ${y - 6} M ${xR - 8} ${y} V ${y - 6}`} stroke={INK} strokeWidth={W2} fill="none" />
        <path d={`M ${xL + 8} ${y - 6} L ${xR - 16} ${y + 1}`} stroke={INK} strokeWidth={W2} fill="none" />
        {T(mid, y - 11, 'M')}
      </g>;
    default:
      return null;
  }
}

/* ANSI güç kolonu (dikey) glifi: sigorta kutusu / kontaktör barı / OL ısıtıcı */
function ansiPowerGlyph(el: SchEl, x: number, yTop: number, yBot: number): ReactNode {
  const mid = (yTop + yBot) / 2;
  switch (el.kind) {
    case 'fusePower':
      return <g key={el.key}>
        <path d={`M ${x} ${yTop} V ${mid - 8} M ${x} ${mid + 8} V ${yBot}`} stroke={INK} strokeWidth={W3} fill="none" />
        <rect x={x - 5} y={mid - 8} width={10} height={16} fill="none" stroke={INK} strokeWidth={W3} />
        {T(x - 10, mid + 3, el.refAnsi, 'end')}
      </g>;
    case 'powerPole':
      return <g key={el.key}>
        <path d={`M ${x} ${yTop} V ${mid - 5} M ${x} ${mid + 5} V ${yBot}`} stroke={INK} strokeWidth={W2} fill="none" />
        <path d={`M ${x - 11} ${mid - 3} H ${x + 11} M ${x - 11} ${mid + 3} H ${x + 11}`} stroke={INK} strokeWidth={W2} fill="none" />
        {T(x - 15, mid + 3, el.refAnsi, 'end')}
      </g>;
    case 'heater':
      return <g key={el.key}>
        <path d={`M ${x} ${yTop} V ${mid - 10} M ${x} ${mid + 10} V ${yBot}`} stroke={INK} strokeWidth={W2} fill="none" />
        <rect x={x - 15} y={mid - 10} width={30} height={20} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${x} ${mid - 10} q -8 5 0 10 q 8 5 0 10`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(x - 19, mid + 3, el.refAnsi, 'end')}
      </g>;
    default:
      return iecGlyph(el, x, yTop, yBot);
  }
}

/* Güç kolonunda tekrar eden referansları ilk kolonda bırak (kitap: F3/K1/F4 bir kez) */
function powerClone(el: SchEl, ci: number, norm: Norm): SchEl {
  const first = ci === 0;
  if (norm === 'IEC') {
    if (el.kind === 'fusePower')
      return { ...el, refIec: first ? el.refIec : '', numIec: `${2 * ci + 1}-${2 * ci + 2}` };
    if (el.kind === 'powerPole' || el.kind === 'heater')
      return { ...el, refIec: first ? el.refIec : '', numIec: el.kind === 'powerPole' ? el.numIec : undefined };
  } else {
    if (el.kind === 'fusePower') return { ...el, refAnsi: first ? el.refAnsi : '' };
    if (el.kind === 'powerPole') return { ...el, refAnsi: first ? 'M' : '' };
    if (el.kind === 'heater') return { ...el, refAnsi: first ? 'OL' : '' };
  }
  return el;
}

/* ==================== IEC çizimi ==================== */

const IX = { ctrlL: 52, ctrlR: 188, powX: [216, 252, 288], railY: 14 };

/* Paralel şerit yerleşimi: aynı aralıkta çakışan şeritler ayrı sütuna gider;
   çakışmayanlar (farklı y aralığı) aynı sütunu paylaşır. */
function laneAssign(pars: { from: number; to: number }[]): number[] {
  const lanes: { from: number; to: number }[] = [];
  const out: number[] = [];
  for (const p of pars) {
    let li = lanes.findIndex((l) => p.from > l.to || l.from > p.to);
    if (li < 0) { lanes.push({ from: p.from, to: p.to }); li = lanes.length - 1; }
    else lanes[li] = { from: Math.min(lanes[li].from, p.from), to: Math.max(lanes[li].to, p.to) };
    out.push(li);
  }
  return out;
}

function renderIEC(sch: Schematic, motorFaz: 1 | 3 = 3): { node: ReactNode; w: number; h: number } {
  const els: ReactNode[] = [];
  const controlTop = 30;
  const slotH = 54;
  const branchSlotH = 46;
  const main = sch.branches.find((b) => b.isMain) ?? sch.branches[0];
  const extras = sch.branches.filter((b) => !b.isMain);

  // düğüm Y'leri: nodeY[k] = k'ncı elemandan önceki sınır (1..len arası eleman altı)
  const ys = main ? main.els.map((_, i) => ({ top: controlTop + i * slotH, bot: controlTop + (i + 1) * slotH })) : [];
  const nodeY = (k: number) => (k <= 0 ? IX.railY : (ys[Math.min(k - 1, ys.length - 1)]?.bot ?? controlTop));

  let ctrlBot = main ? (ys[ys.length - 1]?.bot ?? controlTop) : controlTop;
  const branchBottoms = extras.map((b) => nodeY(Math.max(0, Math.min(b.tapAfter, main?.els.length ?? 0))) + b.els.length * branchSlotH);
  ctrlBot = Math.max(ctrlBot, ...branchBottoms, controlTop + slotH);
  const ctrlH = ctrlBot + 16;

  if (main) {
    const xMain = IX.ctrlL;
    els.push(
      <g key="iec-main">
        {main.els.map((el, i) => iecGlyph(el, xMain, ys[i].top, ys[i].bot))}
        <path d={`M ${xMain} ${IX.railY} V ${ys[0].top} M ${xMain} ${ys[ys.length - 1].bot} V ${ctrlH}`} stroke={INK} strokeWidth={W3} fill="none" />
      </g>,
    );
    const mainLanes = laneAssign(main.parallels);
    main.parallels.forEach((p, pi) => {
      const xP = xMain + 32 + mainLanes[pi] * 26;
      const yA = nodeY(p.from);
      const yB = nodeY(Math.min(p.to + 1, main.els.length));
      const pN = Math.max(1, p.els.length);
      const pSlot = (yB - yA) / pN;
      els.push(
        <g key={`iec-par-${pi}`} stroke={INK} strokeWidth={W3} fill="none">
          <path d={`M ${xMain} ${yA} H ${xP} V ${yA + 3} M ${xP} ${yB - 3} V ${yB} H ${xMain}`} />
          {p.els.map((el, k) => iecGlyph(el, xP, yA + k * pSlot, yA + (k + 1) * pSlot))}
          <circle cx={xMain} cy={yA} r={2.6} fill={INK} stroke="none" />
          <circle cx={xMain} cy={yB} r={2.6} fill={INK} stroke="none" />
        </g>,
      );
    });
  }

  // Sütun yerleşimi: ana kol şeritleri + ek kollar aynı yatay düzende.
  // İmleç: her sütun, bir öncekinin şerit genişliğini aşacak kadar ilerler;
  // böylece hiçbir şerit komşu kolun üstüne binmez (F2 inceleme bulgusu).
  const mainLaneCount = main ? laneAssign(main.parallels).reduce((m, l) => Math.max(m, l + 1), 0) : 0;
  let colCursor = IX.ctrlL + 32 + mainLaneCount * 26 + 14;
  extras.forEach((b, bi) => {
    const x = colCursor;
    const bLanes = laneAssign(b.parallels).reduce((m, l) => Math.max(m, l + 1), 0);
    colCursor += 30 + bLanes * 24 + 26;
    const tapY = nodeY(Math.max(0, Math.min(b.tapAfter, main?.els.length ?? 0)));
    const y0 = tapY;
    const bys = b.els.map((_, i) => ({ top: y0 + i * branchSlotH, bot: y0 + (i + 1) * branchSlotH }));
    els.push(
      <g key={`iec-br-${bi}`}>
        <path d={`M ${IX.ctrlL} ${tapY} H ${x} V ${y0} M ${x} ${bys[bys.length - 1].bot} V ${ctrlH}`} stroke={INK} strokeWidth={W3} fill="none" />
        {b.tapAfter > 0 && <circle cx={IX.ctrlL} cy={tapY} r={2.6} fill={INK} />}
        {b.els.map((el, i) => iecGlyph(el, x, bys[i].top, bys[i].bot))}
        {b.parallels.map((p, pi) => {
          const xP = x + 26 + laneAssign(b.parallels)[pi] * 24;
          const bNodeY = (k: number) => (k <= 0 ? y0 : (bys[Math.min(k - 1, bys.length - 1)]?.bot ?? y0));
          const yA = bNodeY(p.from);
          const yB = bNodeY(Math.min(p.to + 1, b.els.length));
          const pSlot = (yB - yA) / Math.max(1, p.els.length);
          return (
            <g key={`iec-brpar-${bi}-${pi}`} stroke={INK} strokeWidth={W3} fill="none">
              <path d={`M ${x} ${yA} H ${xP} V ${yA + 3} M ${xP} ${yB - 3} V ${yB} H ${x}`} />
              {p.els.map((el, k) => iecGlyph(el, xP, yA + k * pSlot, yA + (k + 1) * pSlot))}
              <circle cx={x} cy={yA} r={2.6} fill={INK} stroke="none" />
              <circle cx={x} cy={yB} r={2.6} fill={INK} stroke="none" />
            </g>
          );
        })}
      </g>,
    );
  });

  // L1 (üst) ve N (alt) ortak hatları
  els.push(
    <g key="iec-rails" stroke={INK} fill="none">
      <path d={`M ${IX.ctrlL} ${IX.railY} H ${Math.max(IX.ctrlR, colCursor + 20)}`} strokeWidth={W2} />
      <path d={`M ${IX.ctrlL} ${ctrlH} H ${Math.max(IX.ctrlR, colCursor + 20)}`} strokeWidth={W2} />
      {T(IX.ctrlL, IX.railY - 4, 'L1')}
      {T(IX.ctrlL, ctrlH + 15, 'N')}
    </g>,
  );

  // güç tarafı (§1.3.2: her zaman yukarıdan aşağı)
  const powTop = ctrlH + 34;
  const powSlot = 48;
  const maxRows = Math.max(1, ...sch.power.map((c) => c.els.length));
  const powBot = powTop + maxRows * powSlot;
  if (sch.power.length > 0) {
    const powCols = motorFaz === 1 ? [252] : IX.powX;
    els.push(
      <g key="iec-pow">
        {sch.power.map((c, ci) => {
          const x = powCols[ci] ?? 216 + ci * 36;
          const rows = Math.max(1, c.els.length);
          return (
            <g key={`pcol-${ci}`}>
              <circle cx={x} cy={powTop - 10} r={3.2} fill="none" stroke={INK} strokeWidth={1.6} />
              <path d={`M ${x} ${powTop - 7} V ${powTop}`} stroke={INK} strokeWidth={W2} fill="none" />
              {T(x, powTop - 16, c.phase === 'R' ? 'L1' : c.phase === 'S' ? 'L2' : c.phase === 'T' ? 'L3' : '')}
              {c.els.map((el, i) => iecGlyph(powerClone(el, ci, 'IEC'), x, powTop + i * powSlot, powTop + (i + 1) * powSlot))}
              {c.els.length === 0 && <path d={`M ${x} ${powTop} V ${powTop + powSlot}`} stroke={INK} strokeWidth={W2} fill="none" />}
              {T(x + 10, powTop + rows * powSlot + 3, `${c.motorTerm}1`, 'start')}
            </g>
          );
        })}
      </g>,
    );
  }

  let h = ctrlH + 22;
  if (sch.motor) {
    const mx = motorFaz === 1 ? 252 : 252;
    const my = powBot + 42;
    els.push(
      <g key="iec-motor">
        {sch.power.map((c, ci) => {
          const x = motorFaz === 1 ? 252 : (IX.powX[ci] ?? 216 + ci * 36);
          const off = (ci - 1) * 12;
          const rows = Math.max(1, c.els.length);
          return <path key={ci} d={`M ${x} ${powTop + rows * powSlot} V ${my - 30} H ${mx + off} V ${my - 13}`} stroke={INK} strokeWidth={W2} fill="none" />;
        })}
        <circle cx={mx} cy={my} r={20} fill="none" stroke={INK} strokeWidth={W2} />
        {T(mx, my - 1, 'M')}
        {T(mx, my + 11, motorFaz === 1 ? '1~' : '3~', 'middle')}
        {T(mx - 34, my + 4, 'M1', 'end')}
      </g>,
    );
    h = my + 28;
  }

  // viewBox genişliği: en sağdaki kol + etiket payı (CR minor bulgu).
  const w = Math.max(330, colCursor + 30, ...IX.powX.map((x) => x + 24));
  return {
    node: (
      <svg viewBox={`0 0 ${w} ${h}`} className="schematicSvg" role="img" aria-label="Devre şeması IEC">
        <rect x={0} y={0} width={w} height={h} fill={PAPER} />
        {els}
      </svg>
    ),
    w, h,
  };
}

/* ==================== ANSI çizimi ==================== */

function renderANSI(sch: Schematic, motorFaz: 1 | 3 = 3): { node: ReactNode; w: number; h: number } {
  const els: ReactNode[] = [];
  const xL = 44, xR = 268;
  const rungH = 64;
  const top = 36;
  const branches = sch.branches.map((b) => {
    // F1 (kumanda sigortası) ANSI'de R hattının üstünde tek başına çizilir (Görsel 1.43)
    if (b.isMain && b.els[0]?.kind === 'fuseControl') {
      const els2 = b.els.slice(1);
      const pars = b.parallels
        .map((p) => ({ ...p, from: Math.max(0, p.from - 1), to: p.to - 1 }))
        .filter((p) => p.to >= 0 && p.from <= p.to);
      return { ...b, els: els2, parallels: pars };
    }
    return b;
  });
  const hasCtrlFuse = sch.branches.some((b) => b.isMain && b.els[0]?.kind === 'fuseControl');
  // ANSI tap: ek kol, ana kolun tapAfter noktasındaki düğümden beslenir
  // (örn. TEMRİN 5 lambaları e.tc SONRASI). Ana kol slot genişliği referans.
  const mainB = branches.find((b) => b.isMain) ?? branches[0];
  const mainSlotW = mainB ? ((xR - 14) - (xL + 14)) / Math.max(1, mainB.els.length) : 0;
  const maxRungs = Math.max(1, branches.length);
  // paralel şeritler rung arasına sığmazsa rung yüksekliği büyür (çakışma yok)
  const maxPar = Math.max(0, ...branches.map((b) => b.parallels.length));
  const effRungH = Math.max(rungH, 26 + maxPar * 26 + 18);
  const ctrlH = top + maxRungs * effRungH + 6;

  // Mp (nötr) sağ dikey hat
  els.push(
    <g key="ansi-rails" stroke={INK} fill="none">
      <path d={`M ${xR} ${top - 16} V ${ctrlH}`} strokeWidth={W2} />
      <circle cx={xR} cy={top - 16} r={3.4} fill="none" stroke={INK} strokeWidth={1.6} />
      {T(xR, top - 24, 'Mp')}
    </g>,
  );

  branches.forEach((b, bi) => {
    const y = top + bi * effRungH;
    const n = b.els.length;
    const innerL = xL + 14;
    const innerR = xR - 14;
    const slotW = (innerR - innerL) / Math.max(1, n);
    els.push(
      <g key={`ansi-rung-${bi}`}>
        {!b.isMain && b.tapAfter > 0 ? (
          <path d={`M ${xL + 14 + b.tapAfter * mainSlotW} ${top} V ${y} H ${innerL}`} stroke={INK} strokeWidth={W3} fill="none" />
        ) : (
          <path d={`M ${xL} ${y} H ${innerL}`} stroke={INK} strokeWidth={W3} fill="none" />
        )}
        {b.els.map((el, i) => ansiGlyph(el, y, innerL + i * slotW, innerL + (i + 1) * slotW))}
        <path d={`M ${innerR} ${y} H ${xR}`} stroke={INK} strokeWidth={W3} fill="none" />
        <circle cx={xL} cy={y} r={2.6} fill={INK} />
        <circle cx={xR} cy={y} r={2.6} fill={INK} />
        {!b.isMain && b.tapAfter > 0 && (
          <circle cx={xL + 14 + b.tapAfter * mainSlotW} cy={top} r={2.6} fill={INK} stroke="none" />
        )}
        {b.parallels.map((p, pi) => {
          const xA = innerL + p.from * slotW;
          const xB = innerL + (p.to + 1) * slotW;
          const yP = y + 26 + pi * 26;
          const seg = (xB - xA) / Math.max(1, p.els.length);
          return (
            <g key={`ansi-par-${pi}`} stroke={INK} strokeWidth={W3} fill="none">
              <path d={`M ${xA} ${y} V ${yP} H ${xA + 3} M ${xB - 3} ${yP} H ${xB} V ${y}`} />
              {p.els.map((el, k) => ansiGlyph(el, yP, xA + k * seg, xA + (k + 1) * seg))}
              <circle cx={xA} cy={y} r={2.6} fill={INK} stroke="none" />
              <circle cx={xB} cy={y} r={2.6} fill={INK} stroke="none" />
            </g>
          );
        })}
      </g>,
    );
  });

  // sol dikey R hattı + e1 sigortası (Görsel 1.43)
  els.push(
    <g key="ansi-left" stroke={INK} fill="none">
      <path d={`M ${xL} ${top - 16} V ${ctrlH}`} strokeWidth={W2} />
      <circle cx={xL} cy={top - 16} r={3.4} fill="none" stroke={INK} strokeWidth={1.6} />
      {T(xL, top - 24, 'R')}
      {hasCtrlFuse && (
        <>
          <rect x={xL - 5} y={top - 13} width={10} height={13} fill="none" stroke={INK} strokeWidth={W3} />
          {T(xL - 10, top - 3, 'e1', 'end')}
        </>
      )}
    </g>,
  );

  let h = ctrlH + 16;
  if (sch.motor) {
    const powTop = ctrlH + 36;
    const powSlot = 48;
    const cols = motorFaz === 1 ? [94] : [64, 124, 184];
    const maxRows = Math.max(1, ...sch.power.map((c) => c.els.length));
    const baseY = powTop + maxRows * powSlot;
    sch.power.forEach((c, ci) => {
      const x = cols[ci] ?? 64 + ci * 60;
      const rows = Math.max(1, c.els.length);
      els.push(
        <g key={`ansi-pcol-${ci}`}>
          <circle cx={x} cy={powTop - 14} r={3.4} fill="none" stroke={INK} strokeWidth={1.6} />
          <path d={`M ${x} ${powTop - 10} V ${powTop}`} stroke={INK} strokeWidth={W2} fill="none" />
          {T(x, powTop - 22, c.phase || '•')}
          {c.els.map((el, i) => ansiPowerGlyph(powerClone(el, ci, 'ANSI'), x, powTop + i * powSlot, powTop + (i + 1) * powSlot))}
          {c.els.length === 0 && <path d={`M ${x} ${powTop} V ${powTop + powSlot}`} stroke={INK} strokeWidth={W2} fill="none" />}
          {T(x, powTop + rows * powSlot + 13, c.motorTerm)}
        </g>,
      );
    });
    const mx = motorFaz === 1 ? 94 : 124;
    const my = baseY + 40;
    els.push(
      <g key="ansi-motor">
        {sch.power.map((c, ci) => {
          const x = cols[ci] ?? 64 + ci * 60;
          const off = (ci - 1) * 12;
          const rows = Math.max(1, c.els.length);
          return <path key={ci} d={`M ${x} ${powTop + rows * powSlot} V ${my - 28} H ${mx + off} V ${my - 13}`} stroke={INK} strokeWidth={W2} fill="none" />;
        })}
        <circle cx={mx} cy={my} r={20} fill="none" stroke={INK} strokeWidth={W2} />
        {T(mx, my - 1, 'M')}
        {T(mx, my + 11, motorFaz === 1 ? '1~' : '3~')}
        {T(mx - 34, my + 4, 'M1', 'end')}
      </g>,
    );
    h = my + 28;
  }

  return {
    node: (
      <svg viewBox={`0 0 312 ${h}`} className="schematicSvg" role="img" aria-label="Devre şeması ANSI">
        <rect x={0} y={0} width={312} height={h} fill={PAPER} />
        {els}
      </svg>
    ),
    w: 312, h,
  };
}

export function SchematicDrawing({ sch, norm, motorFaz = 3 }: { sch: Schematic; norm: Norm; motorFaz?: 1 | 3 }) {
  const r = norm === 'IEC' ? renderIEC(sch, motorFaz) : renderANSI(sch, motorFaz);
  return r.node;
}
