import { useEffect, useRef, useState } from 'react';
import { A, useStore } from '../store';
import type { MotorFaz } from '../sim/model';
import { PRESETS, presetById } from '../presets';
import type { SemCihaz, SemGuc, SemSatir, SemTip } from '../presets';
import { useRadioGroup } from './radioGroup';

/*
 * Sol panel — Devre Çizimi.
 *
 * Çizim, kurulu temrinin `sem` verisinden üretilir (IEC dikey sütun biçimi):
 * her kumanda satırı bir dikey sütundur; sütunlar üstte L1 rayından başlar,
 * seri sembollerden geçer ve altta bobin/lamba yüküyle N rayına iner.
 * Güç bölümü sağdadır: R·S·T sütunları zincir kontaklarından geçip motora iner.
 * Çizimdeki bir cihaza gelinince açıklama kartı güncellenir ve pano üzerindeki
 * o cihaz + giriş/çıkış kabloları vurgulanır (store.highlightDevice → board/render.tsx).
 */

const INK = '#2c251d';
const RED = '#b71c1c';
const NEUTRAL = '#262626';
const W = 320;
const SLOT = 36;

/** Panel içi çizim tipi: sem tiplerine ek olarak güç dönüş hattı ('baglanti') ve kapalı termik güç köprüsü ('kopru'). */
type PanelTip = SemTip | 'baglanti' | 'kopru';
interface PanelCihaz {
  dev: string;
  etiket: string;
  tip: PanelTip;
}

/** Sembol tipine göre kısa açıklama (kartın ikinci satırı). */
const DESC: Record<SemTip, string> = {
  sigorta: 'Sigorta — aşırı akımda eriyip devreyi açar. Kumandada F1 olarak gösterilir.',
  termikNC: 'Termik röle NC kontağı (95-96) — aşırı yükte açılır ve kumanda devresini keser.',
  butonNC: 'Durdurma butonu (NC) — bırakıldığında kapalı, basıldığında açılır.',
  butonNO: 'Başlatma butonu (NO) — bırakıldığında açık, basıldığında kapanır.',
  jog: 'Jog butonu NC kontağı — bırakıldığında kapalı, basıldığında açılır. Karşı kolu kesmek için kullanılır.',
  jogNO: 'Jog butonu NO kontağı — basılıyken kapanır, bırakılınca açılır. Kesik çalışma için yalnızca basılıyken yolu kapatır.',
  kontakNO: 'Normalde açık yardımcı kontak (NO) — bobin çekince kapanır. Mühürleme ve sinyal yollarında kullanılır.',
  kontakNC: 'Normalde kapalı yardımcı kontak (NC) — bobin çekince açılır. Kilit ve durdu sinyalinde kullanılır.',
  bobin: 'Kontaktör bobini — enerji gelince bütün kontakları konum değiştirir.',
  zamanNC: 'Zaman rölesi gecikmeli NC kontağı — ayarlı süre dolunca açılır.',
  zamanNO: 'Zaman rölesi gecikmeli NO kontağı — ayarlı süre dolunca kapanır.',
  lamba: 'Sinyal lambası — üzerinden akım geçince yanar ve durumu gösterir.',
  roleNO: 'Röle NO kontağı — röle bobini çekince kapanır.',
  roleNC: 'Röle NC kontağı — röle bobini çekince açılır.',
};

/**
 * Açıklama: önce etikete bakan özel durumlar (güç zinciri), sonra tip açıklaması.
 * Güç zincirinde tip alanı yoktur; sentetik tip etiketle birlikte buraya gelir.
 */
function describeDevice(d: PanelCihaz): string {
  const et = d.etiket;
  if (/^e\.m\d/.test(et) || d.tip === 'kopru') {
    return 'Termik rölenin güç kontağı — motor akımı bu koldan geçer. Aşırı yükte açar ve kumandayı keser.';
  }
  if (et.includes('ortak dönüş') || d.tip === 'baglanti') {
    return 'Ortak nötr dönüşü — W ucu Mp (N) hattına döner.';
  }
  if (d.tip === 'kontakNO' && /^[CcKk]\d x\d/.test(et)) {
    return 'Kontaktör güç kontağı (NO, x1/x2/x3) — bobin çekince kapanır ve motorun bir fazını bağlar.';
  }
  return DESC[d.tip as SemTip];
}

/**
 * Sembol altı kısa etiket: parantez içeriğini atar, NC/NO ya da x1/m1 gibi
 * uç belirteçten sonrasını keser. Tam etiket bilgi kartında ve başlıkta durur.
 */
function shortLabel(etiket: string): string {
  const cleaned = etiket.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length <= 2) return cleaned;
  const lower = (s: string) => s.toLocaleLowerCase('tr-TR');
  const trail = new Set(['ileri', 'geri', 'ana', 'yrd.']);
  const kwIdx = words.findIndex((w) => w === 'NC' || w === 'NO');
  if (kwIdx >= 0) {
    const keep = words.slice(0, kwIdx + 1);
    const next = words[kwIdx + 1];
    if (next && (/^[mkx]\d/i.test(next) || trail.has(lower(next)))) keep.push(next);
    return keep.join(' ');
  }
  const poleIdx = words.findIndex((w, i) => i > 0 && /^[xm]\d$/i.test(w));
  if (poleIdx >= 0) {
    const keep = words.slice(0, poleIdx + 1);
    const next = words[poleIdx + 1];
    if (next && trail.has(lower(next))) keep.push(next);
    return keep.join(' ');
  }
  const dirIdx = words.findIndex((w) => trail.has(lower(w)));
  if (dirIdx > 0) return words.slice(0, dirIdx + 1).join(' ');
  return words.slice(0, 3).join(' ');
}

/** Sütun başlığını SVG üzerinde sığacak satırlara böler (en çok 3 satır). */
function wrapHeader(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if (!cur) { cur = word; continue; }
    if ((cur + ' ' + word).length <= 16) cur += ' ' + word;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  if (lines.length > 3) {
    const rest = lines.slice(2).join(' ');
    return [lines[0], lines[1], rest.length > 18 ? rest.slice(0, 17) + '…' : rest];
  }
  return lines.length > 0 ? lines : [text];
}

function headerText(row: SemSatir): string {
  return row.baslik ?? row.cihazlar[0]?.etiket ?? '';
}

/** Sembole dikey telin bağlanacağı yarı yükseklik. */
function extent(tip: PanelTip): number {
  if (tip === 'bobin') return 9;
  if (tip === 'lamba') return 10;
  if (tip === 'sigorta') return 11;
  if (tip === 'baglanti' || tip === 'kopru') return 6;
  return 14;
}

/** Dikey sütun sembolü: tel üstten girer, alttan çıkar. Merkez (x, y). */
function SemSymbol({ tip, x, y }: { tip: PanelTip; x: number; y: number }) {
  const sw = 1.7;
  if (tip === 'sigorta') {
    return (
      <g stroke={INK} strokeWidth={sw} fill="none">
        <rect x={x - 5} y={y - 11} width={10} height={22} />
        <path d={`M ${x} ${y - 11} V ${y + 11}`} strokeWidth={1.2} />
      </g>
    );
  }
  if (tip === 'bobin') {
    return <rect x={x - 13} y={y - 9} width={26} height={18} fill="none" stroke={INK} strokeWidth={sw} />;
  }
  if (tip === 'lamba') {
    return (
      <g stroke={INK} strokeWidth={sw} fill="none">
        <circle cx={x} cy={y} r={10} />
        <path d={`M ${x - 7} ${y - 7} L ${x + 7} ${y + 7} M ${x + 7} ${y - 7} L ${x - 7} ${y + 7}`} strokeWidth={1.3} />
      </g>
    );
  }
  if (tip === 'baglanti') {
    return (
      <g stroke={INK} strokeWidth={sw} fill="none">
        <path d={`M ${x} ${y - 6} V ${y + 6}`} />
        <circle cx={x} cy={y} r={1.8} fill={INK} stroke="none" />
      </g>
    );
  }
  if (tip === 'kopru') {
    return (
      <g stroke={INK} strokeWidth={2.1} fill="none">
        <path d={`M ${x} ${y - 6} V ${y + 6}`} />
        <circle cx={x} cy={y} r={2.6} fill={INK} stroke="none" />
      </g>
    );
  }
  const isNO = tip === 'kontakNO' || tip === 'roleNO' || tip === 'zamanNO' || tip === 'butonNO' || tip === 'jogNO';
  const actuator = tip === 'butonNC' || tip === 'butonNO' || tip === 'jog' || tip === 'jogNO';
  return (
    <g stroke={INK} strokeWidth={sw} fill="none">
      {/* üst uç + terminal çizgisi */}
      <path d={`M ${x} ${y - 14} V ${y - 7}`} />
      <path d={`M ${x - 4} ${y - 7} H ${x + 4}`} strokeWidth={1.3} />
      {/* bıçak: NO açık (çapraz, uç boşta), NC kapalı (neredeyse düz) */}
      {isNO
        ? <path d={`M ${x} ${y - 7} L ${x + 9} ${y + 5}`} />
        : <path d={`M ${x} ${y - 7} L ${x + 3} ${y + 7}`} />}
      {!isNO && <path d={`M ${x - 6} ${y + 3} L ${x + 6} ${y - 4}`} strokeWidth={1.2} />}
      {/* alt uç + terminal çizgisi */}
      <path d={`M ${x - 4} ${y + 7} H ${x + 4}`} strokeWidth={1.3} />
      <path d={`M ${x} ${y + 7} V ${y + 14}`} />
      {actuator && (
        <g strokeWidth={1.3}>
          <path d={`M ${x - 12} ${y - 10} V ${y + 10} M ${x - 12} ${y} H ${x - 4}`} />
        </g>
      )}
      {(tip === 'zamanNO' || tip === 'zamanNC') && (
        <path d={`M ${x - 12} ${y + 2} A 9 9 0 0 0 ${x - 5} ${y - 10}`} strokeWidth={1.2} />
      )}
      {tip === 'termikNC' && <rect x={x - 17} y={y - 3} width={6} height={6} strokeWidth={1.1} />}
    </g>
  );
}

interface DevHandlers {
  onEnter: (d: PanelCihaz, key: string) => void;
  onLeave: () => void;
  onTap: (d: PanelCihaz, key: string, detail?: number, pointerType?: string) => void;
  hoverKey: string | null;
}

function DevGroup({ d, x, y, keyId, h, labelSize = 6.6 }: {
  d: PanelCihaz; x: number; y: number; keyId: string; h: DevHandlers; labelSize?: number;
}) {
  const on = h.hoverKey === keyId;
  const tapType = useRef<string>('');
  return (
    <g
      className={`semDev${on ? ' on' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={`${d.etiket} — ${describeDevice(d)} — panoda vurgula`}
      onPointerDown={(e) => { tapType.current = e.pointerType; }}
      onPointerEnter={(e) => { if (e.pointerType !== 'touch') h.onEnter(d, keyId); }}
      // Dokunma bırakışı yapışkandır: pointerleave vurguyu hemen silmesin; ikinci dokunma kapatır.
      onPointerLeave={(e) => { if (e.pointerType !== 'touch') h.onLeave(); }}
      onClick={(e) => h.onTap(d, keyId, e.detail, tapType.current || undefined)}
      // Odak vurgusu yalnız klavye odağında (:focus-visible) — dokunma odağı tıklamayı kapatmasın.
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) h.onEnter(d, keyId); }}
      onBlur={() => h.onLeave()}
    >
      <title>{d.etiket} — {describeDevice(d)}</title>
      <rect x={x - 15} y={y - 18} width={30} height={42} fill="transparent" stroke="none" />
      <SemSymbol tip={d.tip} x={x} y={y} />
      <text
        x={x}
        y={y + 21}
        textAnchor="middle"
        fontSize={labelSize}
        fontWeight={on ? 700 : 400}
        fill={INK}
        fontFamily="system-ui"
      >
        {shortLabel(d.etiket)}
      </text>
    </g>
  );
}

function vWire(x: number, y0: number, y1: number, key: string | number, stroke: string, width = 1.5) {
  return <path key={key} d={`M ${x} ${y0} V ${y1}`} stroke={stroke} strokeWidth={width} fill="none" />;
}

/** Kumanda: L1 (üst) ve N (alt) yatay rayları arasında dikey sütunlar. */
function KumandaColumns({ rows, xs, headers, l1y, loadY, ny, left, right, headerFirstY, h }: {
  rows: SemSatir[]; xs: number[]; headers: string[][]; l1y: number; loadY: number; ny: number;
  left: number; right: number; headerFirstY: number; h: DevHandlers;
}) {
  return (
    <g>
      <path d={`M ${left - 2} ${l1y} H ${right + 2}`} stroke={RED} strokeWidth={2} fill="none" />
      <path d={`M ${left - 2} ${ny} H ${right + 2}`} stroke={NEUTRAL} strokeWidth={2} fill="none" />
      <text x={left} y={l1y + 10} fontSize={8} fontWeight={700} fill={RED} fontFamily="system-ui">L1</text>
      <text x={left} y={ny + 10} fontSize={8} fontWeight={700} fill={NEUTRAL} fontFamily="system-ui">N</text>
      {rows.map((row, ri) => {
        const x = xs[ri];
        const n = row.cihazlar.length;
        // Son cihaz (bobin/lamba) ortak yük satırında; öncekiler yukarı dizilir.
        const centres = row.cihazlar.map((_, ci) => loadY - (n - 1 - ci) * SLOT);
        const segs: React.ReactNode[] = [];
        if (n === 0) {
          segs.push(vWire(x, l1y, ny, 'full', INK));
        } else {
          segs.push(vWire(x, l1y, centres[0] - extent(row.cihazlar[0].tip), 'top', INK));
          for (let ci = 0; ci < n - 1; ci++) {
            segs.push(vWire(x, centres[ci] + extent(row.cihazlar[ci].tip), centres[ci + 1] - extent(row.cihazlar[ci + 1].tip), `s${ci}`, INK));
          }
          segs.push(vWire(x, centres[n - 1] + extent(row.cihazlar[n - 1].tip), ny, 'bot', INK));
        }
        return (
          <g key={ri}>
            {headers[ri].map((line, li) => (
              <text
                key={li}
                x={x}
                y={headerFirstY + li * 8}
                textAnchor="middle"
                fontSize={6.8}
                fontWeight={600}
                fill="#6b5b3e"
                fontFamily="system-ui"
              >
                {line}
              </text>
            ))}
            <circle cx={x} cy={l1y} r={2} fill={RED} />
            <circle cx={x} cy={ny} r={2} fill={NEUTRAL} />
            {segs}
            {row.cihazlar.map((d, ci) => (
              <DevGroup key={ci} d={d} x={x} y={centres[ci]} keyId={`k${ri}-${ci}`} h={h} />
            ))}
          </g>
        );
      })}
    </g>
  );
}

/** Güç zinciri girdisi tip taşımaz; termik güç kutbu ve dönüş hattı ayrıca çizilir. */
function powerDev(d: { dev: string; etiket: string }): PanelCihaz {
  if (d.dev === 'sup' || d.etiket.includes('ortak dönüş')) {
    return { dev: d.dev, etiket: d.etiket, tip: 'baglanti' };
  }
  if (d.dev === 'e' || /^e\.m\d/.test(d.etiket)) {
    return { dev: d.dev, etiket: d.etiket, tip: 'kopru' };
  }
  return { dev: d.dev, etiket: d.etiket, tip: 'kontakNO' };
}

function motorTerminalLabel(cikti: string): string {
  return cikti.split('/').map((p) => p.trim()).filter(Boolean).map((p) => `${p}1`).join('/');
}

/** Güç: sağda dikey R·S·T sütunları, altta üç sütunu kapsayan motor çemberi. */
function GucColumns({ rows, xs, l1y, motorCx, motorCy, motorR, motorEtiket, h }: {
  rows: SemGuc[]; xs: number[]; l1y: number; motorCx: number; motorCy: number; motorR: number;
  motorEtiket: string; h: DevHandlers;
}) {
  const firstY = l1y + 26;
  const entryY = (x: number) => motorCy - Math.sqrt(Math.max(motorR * motorR - (x - motorCx) ** 2, 0));
  return (
    <g>
      {rows.map((row, ri) => {
        const x = xs[ri];
        const devs = row.zincir.map(powerDev);
        const ey = entryY(x);
        const segs: React.ReactNode[] = [];
        if (devs.length === 0) {
          segs.push(vWire(x, l1y - 1, ey, 'full', row.fazRenk, 2));
        } else {
          segs.push(vWire(x, l1y - 1, firstY - extent(devs[0].tip), 'top', row.fazRenk, 2));
          for (let ci = 0; ci < devs.length - 1; ci++) {
            const y0 = firstY + ci * SLOT;
            segs.push(vWire(x, y0 + extent(devs[ci].tip), y0 + SLOT - extent(devs[ci + 1].tip), `s${ci}`, row.fazRenk, 2));
          }
          segs.push(vWire(x, firstY + (devs.length - 1) * SLOT + extent(devs[devs.length - 1].tip), ey, 'bot', row.fazRenk, 2));
        }
        return (
          <g key={ri}>
            <circle cx={x} cy={l1y - 9} r={8} fill={row.fazRenk} stroke={INK} strokeWidth={1.2} />
            <text x={x} y={l1y - 6} textAnchor="middle" fontSize={8} fontWeight={700} fill="#fff" fontFamily="system-ui">{row.faz}</text>
            {segs}
            <text
              x={x}
              y={ey - 5}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight={700}
              fill={row.fazRenk}
              fontFamily="system-ui"
              stroke="#efe9d6"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {row.cikti}
            </text>
            <text x={x} y={motorCy + motorR + 11} textAnchor="middle" fontSize={7} fontWeight={700} fill={INK} fontFamily="system-ui">
              {motorTerminalLabel(row.cikti)}
            </text>
            {devs.map((d, ci) => (
              <DevGroup key={ci} d={d} x={x} y={firstY + ci * SLOT} keyId={`g${ri}-${ci}`} h={h} labelSize={6.2} />
            ))}
          </g>
        );
      })}
      <circle cx={motorCx} cy={motorCy} r={motorR} fill="#fff" stroke={INK} strokeWidth={1.8} />
      <text x={motorCx} y={motorCy + 4} textAnchor="middle" fontSize={9} fontWeight={700} fill={INK} fontFamily="system-ui">{motorEtiket}</text>
    </g>
  );
}

export function CircuitPanel({ onClose }: { onClose?: () => void } = {}) {
  const st = useStore();
  const [sel, setSel] = useState<string>(() => st.presetId ?? 't6');
  const [hover, setHover] = useState<{ d: PanelCihaz; key: string } | null>(null);

  // Kurulu temrin değişince çizim onu izler
  useEffect(() => {
    if (st.presetId) setSel(st.presetId);
  }, [st.presetId]);

  // Çizim değişince vurgu kalmasın (panel çalışma alanında sabit durur)
  useEffect(() => {
    setHover(null);
    A.setHighlightDevice(null);
  }, [sel]);

  const fazGroup = useRadioGroup<string>(['3', '1'], String(st.motorFaz), (m) => A.setMotorFaz(m === '1' ? 1 : 3));
  const preset = presetById(sel) ?? PRESETS[0];
  const sem = preset.sem;

  const onEnter = (d: PanelCihaz, key: string) => {
    setHover({ d, key });
    A.setHighlightDevice(d.dev);
  };
  const onLeave = () => {
    setHover(null);
    A.setHighlightDevice(null);
  };
  const handlers: DevHandlers = {
    hoverKey: hover?.key ?? null,
    onEnter,
    onLeave,
    onTap: (d, key, detail, pointerType) => {
      // Fare: hover zaten açık — tıklama kapatmasın. Dokunma: yapışkan aç/kapa.
      // Klavye/sentetik (detail=0): aç.
      if (detail === 0 || pointerType === 'mouse' || pointerType === 'pen') { onEnter(d, key); return; }
      if (hover?.key === key) onLeave();
      else onEnter(d, key);
    },
  };

  // --- IEC yerleşimi: kumanda solda, güç sağda ---
  const rows = sem?.kumanda ?? [];
  const gucRows = sem?.guc ?? [];
  const hasPower = gucRows.length > 0;
  const ctlLeft = 14;
  const ctlRight = hasPower ? 204 : 306;
  const pwrLeft = 220;
  const pwrRight = 306;
  const ctlXs = rows.map((_, i) => ctlLeft + ((ctlRight - ctlLeft) * (i + 0.5)) / Math.max(rows.length, 1));
  const headerList = rows.map((r) => wrapHeader(headerText(r)));
  const headerLineCount = Math.max(1, ...headerList.map((l) => l.length));
  const headerFirstY = 23;
  const l1y = headerFirstY + headerLineCount * 8 + 2;
  const maxCtl = Math.max(1, ...rows.map((r) => r.cihazlar.length));
  const loadY = l1y + 26 + (maxCtl - 1) * SLOT;
  const ny = loadY + 30;
  const pwrXs = gucRows.map((_, i) => pwrLeft + ((pwrRight - pwrLeft) * (i + 0.5)) / Math.max(gucRows.length, 1));
  const maxPwr = Math.max(1, ...gucRows.map((r) => r.zincir.length));
  const motorCx = gucRows.length > 0 ? (pwrXs[0] + pwrXs[pwrXs.length - 1]) / 2 : 0;
  const motorR = gucRows.length > 0
    ? Math.max(19, Math.max(...pwrXs.map((x) => Math.abs(x - motorCx))) + 9)
    : 19;
  const motorCy = hasPower ? Math.max(l1y + 26 + (maxPwr - 1) * SLOT + 42, loadY + 38) : 0;
  const svgH = Math.max(ny + 14, hasPower ? motorCy + motorR + 18 : 0) + 4;

  return (
    <aside className="circuitPanel" id="circuit-panel" aria-label="Devre Çizimi">
      <div className="sidebarTopBar circuitHead">
        <span className="cardTitle">Devre Çizimi</span>
        {onClose && (
          <button
            type="button"
            className="appleButton iconOnly circuitClose"
            title="Çizimi kapat"
            aria-label="Devre çizimini kapat"
            onClick={onClose}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        )}
      </div>

      <div className="circuitBody">
        {/* Motor tipi anahtarı */}
        <div className="appleCard">
          <div className="cardHeader">
            <span className="cardTitle">Motor Tipi</span>
            <span className="cardBadge">{st.motorFaz === 1 ? '1~' : '3~'}</span>
          </div>
          <div className="appleSegmented small" role="radiogroup" aria-label="Motor Tipi" ref={fazGroup.groupRef}>
            <button
              type="button" role="radio" aria-checked={st.motorFaz === 3}
              className={`segItem ${st.motorFaz === 3 ? 'active' : ''}`}
              onClick={() => A.setMotorFaz(3)} {...fazGroup.itemProps('3')}
            >
              <span className="segText">3 Fazlı</span>
            </button>
            <button
              type="button" role="radio" aria-checked={st.motorFaz === 1}
              className={`segItem ${st.motorFaz === 1 ? 'active' : ''}`}
              onClick={() => A.setMotorFaz(1)} {...fazGroup.itemProps('1')}
            >
              <span className="segText">1 Fazlı</span>
            </button>
          </div>
          <p className="cardText subtle">
            {st.motorFaz === 1
              ? 'Bir fazlı yardımcı sargılı: U ana sargı, V yardımcı sargı (kondansatör + santrifüj iç model), W ortak N. Sarı tek faz R iki NO kutba bölünür (TEMRİN 19/20).'
              : 'Üç fazlı: güç R·S·T ile beslenir; kontaktörlerin alt üç NO kontağı (x1/x2/x3) güç kutuplarıdır.'}
          </p>
        </div>

        {/* Çizim seçimi */}
        <div className="appleCard">
          <div className="cardHeader">
            <span className="cardTitle">Çizim</span>
            <span className="presetNumber">{preset.gorsel}</span>
          </div>
          <label className="circuitSelectLabel" htmlFor="circuit-preset-select">Devre</label>
          <select
            id="circuit-preset-select"
            className="circuitSelect"
            value={preset.id}
            onChange={(e) => setSel(e.target.value)}
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <h3 className="presetTitle circuitPresetTitle">{preset.name}</h3>
          <p className="cardText circuitPresetKisa">{preset.kisa}</p>
          {st.presetId !== preset.id && (
            <p className="cardText subtle">Önizleme — kurmak için Devreler sekmesinden “Devreyi Panoya Kur”.</p>
          )}

          {sem && (
            <>
              <div className="schematicFrame circuitFrame">
                <svg viewBox={`0 0 ${W} ${svgH}`} className="schematicSvg circuitSvg" role="img" aria-label={`${preset.name} devre çizimi`}>
                  <text x={ctlLeft} y={11} fontSize={8} fontWeight={700} fill={INK} fontFamily="system-ui">KUMANDA</text>
                  {hasPower && (
                    <text x={pwrLeft} y={11} fontSize={8} fontWeight={700} fill={INK} fontFamily="system-ui">GÜÇ</text>
                  )}
                  {hasPower && (
                    <path d={`M 212 ${l1y - 14} V ${svgH - 14}`} stroke="#c9b781" strokeWidth={1} strokeDasharray="3 4" fill="none" />
                  )}
                  <KumandaColumns
                    rows={rows}
                    xs={ctlXs}
                    headers={headerList}
                    l1y={l1y}
                    loadY={loadY}
                    ny={ny}
                    left={ctlLeft}
                    right={ctlRight}
                    headerFirstY={headerFirstY}
                    h={handlers}
                  />
                  {hasPower && (
                    <GucColumns
                      rows={gucRows}
                      xs={pwrXs}
                      l1y={l1y}
                      motorCx={motorCx}
                      motorCy={motorCy}
                      motorR={motorR}
                      motorEtiket={sem.motorEtiket}
                      h={handlers}
                    />
                  )}
                </svg>
              </div>
              <div className="appleCard" style={{ minHeight: 92 }} aria-live="polite">
                <span className="cardTitle">{hover ? hover.d.etiket : 'Cihaz bilgisi'}</span>
                <p className="cardText">
                  {hover
                    ? describeDevice(hover.d)
                    : 'Çizimdeki bir sembole gel — cihazın ne olduğu ve ne işe yaradığı burada yazılır.'}
                </p>
                <p className="cardText subtle">
                  {hover
                    ? 'Panoda vurgulanıyor — cihaz ve giriş/çıkış kabloları parlar.'
                    : 'Sembol fare ile gelindiğinde, dokunulduğunda ya da odaklanıldığında açıklanır ve pano vurgulanır.'}
                </p>
              </div>
            </>
          )}
          {sem?.not && <p className="cardText subtle circuitNot">{sem.not}</p>}
          <p className="cardText subtle">İpucu: çizimdeki cihaza gel — açıklaması çizimin altında gösterilir, pano cihazı parlar.</p>
        </div>

        {/* Bağlantı kuralları */}
        <div className="appleCard">
          <div className="cardHeader">
            <span className="cardTitle">Bağlantı Kuralları</span>
          </div>
          <ul className="presetSteps circuitRules">
            <li>Kumanda L1 (panoda Rc) ile N (Mp) arasında çizilir. Güç R·S·T hattıdır.</li>
            <li>Yeşil buton = başlat (NO), kırmızı = durdur/sınır (NC).</li>
            <li>Üç fazlılarda: termik sarı üçlüsü (e.m1.b · e.m2.b · e.m3.b) → kontaktör ALT ÜÇ NO (x1/x2/x3) → U/V/W. Bir fazlılarda (TEMRİN 19/20) tek R iki kutba bölünür, W→Mp ortak dönüş.</li>
            <li>Giriş solda, çıkış sağda: kontaktörde .a giriş, .b çıkış; buton NC bloğu c1→c2, NO bloğu nc→no.</li>
            <li>Ters yönde R ile T yer değiştirir (K2: x1→W, x3→U).</li>
          </ul>
        </div>
      </div>
    </aside>
  );
}
