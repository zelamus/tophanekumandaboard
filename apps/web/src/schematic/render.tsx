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
      {num && T(x + 10, yTop + 10, num[0], 'start')}
      {num && T(x + 10, yBot - 1, num[1], 'start')}
    </>
  );
  const leads = (topEnd: number, botStart: number, w = W3) => (
    <path d={`M ${x} ${yTop} V ${topEnd} M ${x} ${botStart} V ${yBot}`} stroke={INK} strokeWidth={w} fill="none" />
  );
  switch (el.kind) {
    case 'fuseControl':
    case 'fusePower':
      // IEC otomatik sigorta: eğik bıçak + kutu (Görsel 1.42: F1/F2/F3)
      return <g key={el.key}>
        {leads(mid - 6, mid + 6)}
        <rect x={x - 3} y={mid - 9} width={9} height={14} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${x} ${mid - 6} L ${x + 8} ${mid + 5}`} stroke={INK} strokeWidth={W3} fill="none" />
        {labels}
      </g>;
    case 'coil':
      return <g key={el.key}>
        {leads(mid - 8, mid + 8)}
        <rect x={x - 11} y={mid - 8} width={22} height={16} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${x - 11} ${mid + 8} L ${x + 11} ${mid - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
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
      // Kitap: siyah çerçeve + X (renk yalnız etiket ipucuydu, glif siyahtır)
      return <g key={el.key}>
        {leads(mid - 9, mid + 9)}
        <circle cx={x} cy={mid} r={9} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${x - 6} ${mid - 6} L ${x + 6} ${mid + 6} M ${x + 6} ${mid - 6} L ${x - 6} ${mid + 6}`} stroke={INK} strokeWidth={1.4} fill="none" />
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
      return <g key={el.key}>
        {lead(xL, mid - 8)}
        {lead(mid + 8, xR)}
        <circle cx={mid} cy={y} r={8} fill="none" stroke={INK} strokeWidth={W3} />
        <path d={`M ${mid - 5} ${y - 5} L ${mid + 5} ${y + 5} M ${mid + 5} ${y - 5} L ${mid - 5} ${y + 5}`} stroke={INK} strokeWidth={1.4} fill="none" />
        {T(mid, y - 12, ref)}
      </g>;
    }
    case 'buttonNO':
      // ANSI buton (Görsel 1.43): üst I sabitleyici + iki bacak + açık uç halkaları
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <circle cx={xL + 8} cy={y} r={2.6} fill="none" stroke={INK} strokeWidth={1.4} />
        <circle cx={xR - 8} cy={y} r={2.6} fill="none" stroke={INK} strokeWidth={1.4} />
        <path d={`M ${mid - 6} ${y - 10} H ${mid + 6} M ${mid - 3} ${y - 10} V ${y - 2} M ${mid + 3} ${y - 10} V ${y - 2} M ${mid - 3} ${y - 2} H ${mid + 3}`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(mid, y - 14, ref)}
      </g>;
    case 'buttonNC':
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <circle cx={xL + 8} cy={y} r={2.6} fill="none" stroke={INK} strokeWidth={1.4} />
        <circle cx={xR - 8} cy={y} r={2.6} fill="none" stroke={INK} strokeWidth={1.4} />
        <path d={`M ${xL + 8} ${y} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${mid - 6} ${y - 10} H ${mid + 6} M ${mid - 3} ${y - 10} V ${y - 2} M ${mid + 3} ${y - 10} V ${y - 2} M ${mid - 3} ${y - 2} H ${mid + 3}`} stroke={INK} strokeWidth={W3} fill="none" />
        {T(mid, y - 14, ref)}
      </g>;
    case 'thermalNC':
      // ANSI OL NC: çapraz bıçak + dikey sabit çubuk (Görsel 1.43)
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <path d={`M ${xL + 8} ${y} V ${y - 9} M ${xR - 8} ${y} V ${y - 9}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${xL + 8} ${y} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${mid - 5} ${y - 9} L ${mid + 3} ${y + 1} M ${mid + 1} ${y - 11} L ${mid - 1} ${y + 1}`} stroke={INK} strokeWidth={1.4} fill="none" />
        {T(mid, y - 14, ref)}
      </g>;
    case 'contactNO':
    case 'timerNO':
      // ANSI NO: iki dikey çubuk + üst köprü (Görsel 1.45 M kontağı)
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <path d={`M ${xL + 8} ${y} V ${y - 10} M ${xR - 8} ${y} V ${y - 10} M ${xL + 8} ${y - 10} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${xL + 8} ${y - 10} V ${y - 3}`} stroke={INK} strokeWidth={1} fill="none" />
        {el.kind === 'timerNO' && <path d={`M ${mid - 2} ${y - 8} a 6 6 0 0 0 -6 6 M ${mid - 6} ${y - 6} l 5 4 M ${mid - 8} ${y - 3} l 4 -4`} stroke={INK} strokeWidth={1.4} fill="none" />}
        {el.kind === 'timerNO' ? T(mid, y - 15, el.timerTag ?? 'TC') : T(mid, y - 15, ref)}
        {T(mid, y + 17, ref)}
      </g>;
    case 'contactNC':
    case 'timerNC':
      // ANSI NC: çapraz bıçak + dikey çubuklar (Görsel 1.45 M NC)
      return <g key={el.key}>
        {lead(xL, xL + 8)}
        {lead(xR - 8, xR)}
        <path d={`M ${xL + 8} ${y} V ${y - 10} M ${xR - 8} ${y} V ${y - 10}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${xL + 8} ${y} H ${xR - 8}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${mid - 5} ${y - 10} L ${mid + 3} ${y} M ${mid + 1} ${y - 12} L ${mid - 1} ${y}`} stroke={INK} strokeWidth={1.4} fill="none" />
        {el.kind === 'timerNC' && <path d={`M ${mid - 2} ${y - 8} a 6 6 0 0 0 -6 6 M ${mid - 6} ${y - 6} l 5 4 M ${mid - 8} ${y - 3} l 4 -4`} stroke={INK} strokeWidth={1.4} fill="none" />}
        {el.kind === 'timerNC' ? T(mid, y - 15, el.timerTag ?? 'TO') : T(mid, y - 15, ref)}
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
      // ANSI M barı: tek yatay çubuk, ortada boşluk (Görsel 1.45)
      return <g key={el.key}>
        <path d={`M ${x} ${yTop} V ${mid - 4} M ${x} ${mid + 4} V ${yBot}`} stroke={INK} strokeWidth={W3} fill="none" />
        <path d={`M ${x - 12} ${mid} H ${x + 12}`} stroke={INK} strokeWidth={W2} fill="none" />
        {T(x - 16, mid + 3, el.refAnsi, 'end')}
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
    // Lamba kolları (tap F1 sonrası) kitap düzeniyle F2 sigortasından beslenir:
    // L1 hattından ayrı sigorta kolu; ana kol düğümünden DEĞİL.
    const f2Feed = b.tapAfter === 1;
    const tapY = f2Feed ? IX.railY : nodeY(Math.max(0, Math.min(b.tapAfter, main?.els.length ?? 0)));
    const y0 = tapY;
    const bys = b.els.map((_, i) => ({ top: y0 + i * branchSlotH, bot: y0 + (i + 1) * branchSlotH }));
    els.push(
      <g key={`iec-br-${bi}`}>
        {!f2Feed && (
          <>
            <path d={`M ${IX.ctrlL} ${tapY} H ${x} V ${y0} M ${x} ${bys[bys.length - 1].bot} V ${ctrlH}`} stroke={INK} strokeWidth={W3} fill="none" />
            {b.tapAfter > 0 && <circle cx={IX.ctrlL} cy={tapY} r={2.6} fill={INK} />}
          </>
        )}
        {f2Feed && (
          <>
            <path d={`M ${x} ${IX.railY} V ${bys[0].top} M ${x} ${bys[bys.length - 1].bot} V ${ctrlH}`} stroke={INK} strokeWidth={W3} fill="none" />
            {iecGlyph({ kind: 'fuseControl', device: 'F2', key: `F2.${bi}`, t1: '', t2: '', refIec: bi === 0 ? 'F2' : '', refAnsi: 'e', numIec: '1-2', virtual: true }, x, IX.railY, bys[0].top)}
          </>
        )}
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

  // Ortak hatlar (kitap Görsel 1.42): L1/L2/L3 üstte, N altta, PE kesikli.
  // Sol ○ uçlar + sağ ok uçlar; güç kolları bu hatlardan beslenir.
  const railRight = Math.max(330, colCursor + 20);
  const RAIL_L = [36, 46, 56];
  const rowsY = ctrlH;
  els.push(
    <g key="iec-rails" stroke={INK} fill="none">
      {[0, 1, 2].map((i) => (
        <g key={`rail-${i}`}>
          <path d={`M ${RAIL_L[i]} ${IX.railY + i * 10} H ${railRight}`} strokeWidth={W2} />
          <circle cx={RAIL_L[i]} cy={IX.railY + i * 10} r={3.2} fill="none" stroke={INK} strokeWidth={1.6} />
          <path d={`M ${railRight} ${IX.railY + i * 10} l 7 -3.5 V ${IX.railY + i * 10 + 7} Z`} fill={INK} stroke="none" />
          {T(RAIL_L[i] - 4, IX.railY + i * 10 - 4, ['L1', 'L2', 'L3'][i], 'end')}
          {T(railRight + 12, IX.railY + i * 10 + 3, ['L1', 'L2', 'L3'][i], 'start')}
        </g>
      ))}
      <path d={`M ${IX.ctrlL} ${rowsY} H ${railRight}`} strokeWidth={W2} />
      <circle cx={IX.ctrlL} cy={rowsY} r={3.2} fill="none" stroke={INK} strokeWidth={1.6} />
      <path d={`M ${railRight} ${rowsY} l 7 -3.5 V ${rowsY + 7} Z`} fill={INK} stroke="none" />
      {T(IX.ctrlL - 4, rowsY - 4, 'N', 'end')}
      {T(railRight + 12, rowsY + 3, 'N', 'start')}
      <path d={`M ${IX.ctrlL} ${rowsY - 10} H ${railRight}`} strokeWidth={1.4} strokeDasharray="8 3 1.5 3" fill="none" />
      <path d={`M ${railRight} ${rowsY - 10} l 7 -3.5 V ${rowsY - 3} Z`} fill={INK} stroke="none" />
      {T(railRight + 12, rowsY - 7, 'PE', 'start')}
    </g>,
  );

  // güç tarafı (§1.3.2: her zaman yukarıdan aşağı; ortak hatlardan beslenir)
  // Kitap sırası: F3 → K1 kutupları → F4 ısıtıcı (tek kutu) → motor uçları.
  const powTop = ctrlH + 34;
  const powSlot = 48;
  const powCols3 = [216, 252, 288];
  const powXof = (ci: number) => (motorFaz === 1 ? 252 : (powCols3[ci] ?? 216 + ci * 36));
  const maxRows = Math.max(1, ...sch.power.map((c) => c.els.length));
  const powBot = powTop + maxRows * powSlot;
  if (sch.power.length > 0) {
    // Kanon sıralama (görsel): sigorta → kutup → ısıtıcı (kablolama sırası
    // farkı kitap düzenine uyarlanır; seri elemanlar aynıdır).
    const rankP = (e: SchEl) => (e.kind === 'fusePower' ? 0 : e.kind === 'powerPole' ? 1 : 2);
    const sorted = sch.power.map((c) => ({ ...c, els: [...c.els].sort((a, b) => rankP(a) - rankP(b)) }));
    const heaterCount = sorted.filter((c) => c.els.some((e) => e.kind === 'heater')).length;
    const hasHeater = heaterCount > 0;
    const poleRow = sorted[0]?.els.findIndex((e) => e.kind === 'powerPole') ?? -1;
    els.push(
      <g key="iec-pow">
        {sorted.map((c, ci) => {
          const x = powXof(ci);
          const rows = Math.max(1, c.els.length);
          const railIdx = c.phase === 'R' ? 0 : c.phase === 'S' ? 1 : 2;
          return (
            <g key={`pcol-${ci}`}>
              <path d={`M ${x} ${IX.railY + railIdx * 10} V ${powTop}`} stroke={INK} strokeWidth={W2} fill="none" />
              <circle cx={x} cy={IX.railY + railIdx * 10} r={2.6} fill={INK} stroke="none" />
              {c.els.filter((el) => el.kind !== 'heater').map((el, i) => iecGlyph(powerClone(el, ci, 'IEC'), x, powTop + i * powSlot, powTop + (i + 1) * powSlot))}
              {c.els.length === 0 && <path d={`M ${x} ${powTop} V ${powTop + powSlot}`} stroke={INK} strokeWidth={W2} fill="none" />}
            </g>
          );
        })}
        {hasHeater && poleRow >= 0 && (
          <>
            <path d={`M ${powXof(0) - 14} ${powTop + poleRow * powSlot + powSlot / 2} H ${powXof(Math.max(0, sorted.length - 1)) + 14}`} stroke={INK} strokeWidth={1.2} strokeDasharray="6 4" fill="none" />
            <rect x={powXof(0) - 17} y={powTop + (maxRows - 1) * powSlot + 8} width={(powXof(Math.max(0, sorted.length - 1)) - powXof(0)) + 34} height={powSlot - 16} fill="none" stroke={INK} strokeWidth={W3} />
            {sorted.map((c, ci) => {
              const x = powXof(ci);
              const hEl = c.els.find((e) => e.kind === 'heater');
              if (!hEl) return null;
              return (
                <g key={`ht-${ci}`}>
                  <path d={`M ${x - 12} ${powTop + (maxRows - 1) * powSlot + powSlot / 2} h 8 v 8 h 8 v -8 h 8`} stroke={INK} strokeWidth={W3} fill="none" />
                  {T(x + 6, powTop + (maxRows - 1) * powSlot + 20, `${2 * ci + 1}`, 'start')}
                  {T(x + 6, powTop + maxRows * powSlot - 4, `${2 * ci + 2}`, 'start')}
                </g>
              );
            })}
            {T(powXof(0) - 24, powTop + (maxRows - 1) * powSlot + powSlot / 2 + 3, 'F4', 'end')}
          </>
        )}
        {sorted.map((c, ci) => {
          const x = powXof(ci);
          return (
            <g key={`mt-${ci}`}>
              <circle cx={x} cy={powBot + 10} r={3} fill="none" stroke={INK} strokeWidth={1.4} />
              <path d={`M ${x} ${powBot} V ${powBot + 10}`} stroke={INK} strokeWidth={W2} fill="none" />
              {T(x + 8, powBot + 13, `${c.motorTerm}1`, 'start')}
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
    // Kitap sırası (kanon): F3 → M barı → OL kutusu → motor.
    const rankA = (e: SchEl) => (e.kind === 'fusePower' ? 0 : e.kind === 'powerPole' ? 1 : 2);
    const sortedP = sch.power.map((c) => ({ ...c, els: [...c.els].sort((a, b) => rankA(a) - rankA(b)) }));
    const maxRows = Math.max(1, ...sortedP.map((c) => c.els.length));
    const baseY = powTop + maxRows * powSlot;
    sortedP.forEach((c, ci) => {
      const x = cols[ci] ?? 64 + ci * 60;
      const rows = Math.max(1, c.els.length);
      els.push(
        <g key={`ansi-pcol-${ci}`}>
          <circle cx={x} cy={powTop - 14} r={3.4} fill="none" stroke={INK} strokeWidth={1.6} />
          <path d={`M ${x} ${powTop - 10} V ${powTop}`} stroke={INK} strokeWidth={W2} fill="none" />
          {T(x, powTop - 22, c.phase || '•')}
          {c.els.filter((el) => el.kind !== 'heater').map((el, i) => ansiPowerGlyph(powerClone(el, ci, 'ANSI'), x, powTop + i * powSlot, powTop + (i + 1) * powSlot))}
          {c.els.length === 0 && <path d={`M ${x} ${powTop} V ${powTop + powSlot}`} stroke={INK} strokeWidth={W2} fill="none" />}
          {T(x, powTop + rows * powSlot + 13, c.motorTerm)}
        </g>,
      );
    });
    // Paylaşılan OL kutusu (Görsel 1.45): üç fazı tek kutu sarar.
    if (sch.power.some((c) => c.els.some((e) => e.kind === 'heater'))) {
      const hRow = Math.max(0, ...sortedP.map((c) => c.els.filter((e) => e.kind !== 'heater').length));
      const hx0 = (cols[0] ?? 64) - 18;
      const hx1 = (cols[Math.max(0, sch.power.length - 1)] ?? 124) + 18;
      const hy = powTop + hRow * powSlot + 8;
      els.push(
        <g key="ansi-olbox">
          <rect x={hx0} y={hy} width={hx1 - hx0} height={powSlot - 16} fill="none" stroke={INK} strokeWidth={W3} />
          {sch.power.map((c, ci) => {
            const x = cols[ci] ?? 64 + ci * 60;
            return <path key={ci} d={`M ${x} ${hy + (powSlot - 16) / 2 - 8} q -8 5 0 8 q 8 5 0 8`} stroke={INK} strokeWidth={W3} fill="none" />;
          })}
          {T(hx0 - 6, hy + (powSlot - 16) / 2 + 3, 'OL', 'end')}
        </g>,
      );
    }
    const mx = motorFaz === 1 ? 94 : 124;
    const my = baseY + 40;
    els.push(
      <g key="ansi-motor">
        {sortedP.map((c, ci) => {
          const x = cols[ci] ?? 64 + ci * 60;
          return <path key={ci} d={`M ${x} ${baseY - 6} V ${my - 13}`} stroke={INK} strokeWidth={W2} fill="none" />;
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
