import { useEffect, useState } from 'react';
import { A, useStore } from '../store';
import type { MotorFaz } from '../sim/model';
import { PRESETS, presetById } from '../presets';
import type { SemCihaz, SemGuc, SemSatir, SemTip } from '../presets';
import { useRadioGroup } from './radioGroup';

/*
 * Sol panel — Devre Çizimi.
 *
 * Çizim, kurulu temrinin `sem` verisinden üretilir (ANSI merdiven biçimi):
 * kumanda ayrı R (sağda sup.Rc) hattıyla solda, güç R·S·T ile altta çizilir.
 * Çizimdeki bir cihaza gelinince pano üzerindeki o cihaz + giriş/çıkış
 * kabloları vurgulanır (store.highlightDevice → board/render.tsx).
 */

const INK = '#2c251d';
const W = 320;
const RAIL_L = 16;
const RAIL_R = 304;

function SemSymbol({ tip, x, y }: { tip: SemTip; x: number; y: number }) {
  const sw = 1.7;
  switch (tip) {
    case 'sigorta':
      return <rect x={x - 6} y={y - 10} width={12} height={20} fill="none" stroke={INK} strokeWidth={sw} />;
    case 'bobin':
      return <rect x={x - 14} y={y - 10} width={28} height={20} fill="none" stroke={INK} strokeWidth={sw} />;
    case 'lamba':
      return (
        <g stroke={INK} strokeWidth={sw} fill="none">
          <circle cx={x} cy={y} r={10} />
          <path d={`M ${x - 7} ${y - 7} L ${x + 7} ${y + 7} M ${x + 7} ${y - 7} L ${x - 7} ${y + 7}`} strokeWidth={1.3} />
        </g>
      );
    case 'kontakNO':
    case 'roleNO':
    case 'zamanNO':
      return (
        <g stroke={INK} strokeWidth={sw} fill="none">
          <path d={`M ${x - 14} ${y} H ${x - 6} M ${x - 6} ${y} L ${x + 9} ${y - 8} M ${x + 9} ${y} H ${x + 14}`} />
          {tip === 'zamanNO' && <path d={`M ${x - 10} ${y - 12} A 11 11 0 0 1 ${x + 4} ${y - 15}`} strokeWidth={1.2} />}
        </g>
      );
    case 'kontakNC':
    case 'roleNC':
    case 'termikNC':
    case 'butonNC':
    case 'jog':
    case 'zamanNC':
      return (
        <g stroke={INK} strokeWidth={sw} fill="none">
          <path d={`M ${x - 14} ${y} H ${x - 6} M ${x - 6} ${y} L ${x + 9} ${y + 7} M ${x + 9} ${y} H ${x + 14}`} />
          <path d={`M ${x + 2} ${y - 6} L ${x + 7} ${y + 2}`} strokeWidth={1.2} />
          {(tip === 'butonNC' || tip === 'jog') && (
            <path d={`M ${x - 9} ${y - 15} H ${x + 9} M ${x} ${y - 15} V ${y - 6}`} strokeWidth={1.3} />
          )}
          {tip === 'zamanNC' && <path d={`M ${x - 10} ${y - 12} A 11 11 0 0 1 ${x + 4} ${y - 15}`} strokeWidth={1.2} />}
          {tip === 'termikNC' && <rect x={x - 3} y={y - 16} width={6} height={7} strokeWidth={1.1} />}
        </g>
      );
    case 'butonNO':
    case 'jogNO':
      return (
        <g stroke={INK} strokeWidth={sw} fill="none">
          <path d={`M ${x - 14} ${y} H ${x - 6} M ${x - 6} ${y} L ${x + 9} ${y - 8} M ${x + 9} ${y} H ${x + 14}`} />
          <path d={`M ${x - 9} ${y - 15} H ${x + 9} M ${x} ${y - 15} V ${y - 5}`} strokeWidth={1.3} />
        </g>
      );
  }
}

interface DevHandlers {
  onEnter: (dev: string, key: string) => void;
  onLeave: () => void;
  onTap: (dev: string, key: string, detail?: number) => void;
  hoverKey: string | null;
}

function DevGroup({ d, x, y, keyId, h, labelAlt }: {
  d: SemCihaz; x: number; y: number; keyId: string; h: DevHandlers; labelAlt?: boolean;
}) {
  const on = h.hoverKey === keyId;
  return (
    <g
      className={`semDev${on ? ' on' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={`${d.etiket} — panoda vurgula`}
      onPointerEnter={(e) => { if (e.pointerType !== 'touch') h.onEnter(d.dev, keyId); }}
      onPointerLeave={() => h.onLeave()}
      onClick={(e) => h.onTap(d.dev, keyId, e.detail)}
      onFocus={() => h.onEnter(d.dev, keyId)}
      onBlur={() => h.onLeave()}
    >
      <title>{d.etiket} — cihazın giriş/çıkış kabloları panoda vurgulanır</title>
      <rect x={x - 20} y={y - 20} width={40} height={40} fill="transparent" stroke="none" />
      <SemSymbol tip={d.tip} x={x} y={y} />
      <text
        x={x}
        y={labelAlt ? y - 18 : y + 24}
        textAnchor="middle"
        fontSize={8.4}
        fontWeight={on ? 700 : 400}
        fill={INK}
        fontFamily="system-ui"
      >
        {d.etiket}
      </text>
    </g>
  );
}

function wireSeg(x0: number, x1: number, y: number, key: string | number) {
  return <path key={key} d={`M ${x0} ${y} H ${x1}`} stroke={INK} strokeWidth={1.5} fill="none" />;
}

function KumandaRows({ rows, y0, h }: { rows: SemSatir[]; y0: number; h: DevHandlers }) {
  const RH = 46;
  return (
    <g>
      <path d={`M ${RAIL_L} ${y0 - 8} V ${y0 + rows.length * RH + 4}`} stroke="#b71c1c" strokeWidth={2} fill="none" />
      <path d={`M ${RAIL_R} ${y0 - 8} V ${y0 + rows.length * RH + 4}`} stroke="#262626" strokeWidth={2} fill="none" />
      <text x={RAIL_L} y={y0 - 12} textAnchor="middle" fontSize={8} fontWeight={700} fill="#b71c1c" fontFamily="system-ui">R</text>
      <text x={RAIL_R} y={y0 - 12} textAnchor="middle" fontSize={8} fontWeight={700} fill="#262626" fontFamily="system-ui">Mp</text>
      {rows.map((row, ri) => {
        const cy = y0 + ri * RH + 20;
        const n = row.cihazlar.length;
        const xs = row.cihazlar.map((_, i) => (n === 1 ? 160 : 52 + i * ((268 - 52) / (n - 1))));
        const segs: React.ReactNode[] = [];
        segs.push(wireSeg(RAIL_L, xs[0] - 16, cy, 'a'));
        for (let i = 0; i < n - 1; i++) segs.push(wireSeg(xs[i] + 16, xs[i + 1] - 16, cy, `s${i}`));
        segs.push(wireSeg(xs[n - 1] + 16, RAIL_R, cy, 'b'));
        return (
          <g key={ri}>
            {row.baslik && (
              <text x={RAIL_L + 2} y={cy - 25} fontSize={7.4} fill="#6b5b3e" fontFamily="system-ui">{row.baslik}</text>
            )}
            {segs}
            {row.cihazlar.map((d, i) => (
              <DevGroup key={i} d={d} x={xs[i]} y={cy} keyId={`k${ri}-${i}`} h={h} labelAlt={i % 2 === 1} />
            ))}
          </g>
        );
      })}
    </g>
  );
}

function GucRows({ rows, y0, motorEtiket, h }: { rows: SemGuc[]; y0: number; motorEtiket: string; h: DevHandlers }) {
  const RH = 40;
  const my = y0 + ((rows.length - 1) * RH) / 2 + 20;
  const mx = 284;
  const mr = 21;
  return (
    <g>
      <text x={RAIL_L} y={y0 - 6} fontSize={8.5} fontWeight={700} fill={INK} fontFamily="system-ui">Güç yolu</text>
      {rows.map((row, ri) => {
        const cy = y0 + ri * RH + 20;
        const n = row.zincir.length;
        const xs = row.zincir.map((_, i) => (n === 1 ? 120 : 78 + i * ((196 - 78) / (n - 1))));
        const segs: React.ReactNode[] = [];
        segs.push(<path key="a" d={`M 40 ${cy} H ${xs[0] - 16}`} stroke={row.fazRenk} strokeWidth={2} fill="none" />);
        for (let i = 0; i < n - 1; i++) {
          segs.push(<path key={`s${i}`} d={`M ${xs[i] + 16} ${cy} H ${xs[i + 1] - 16}`} stroke={row.fazRenk} strokeWidth={2} fill="none" />);
        }
        segs.push(<path key="b" d={`M ${xs[n - 1] + 16} ${cy} H 228`} stroke={row.fazRenk} strokeWidth={2} fill="none" />);
        const dx = mx - 240;
        const dy = my - cy;
        const len = Math.hypot(dx, dy);
        const ex = mx - (mr * dx) / len;
        const ey = my - (mr * dy) / len;
        return (
          <g key={ri}>
            <circle cx={26} cy={cy} r={11} fill={row.fazRenk} stroke={INK} strokeWidth={1.2} />
            <text x={26} y={cy + 3.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff" fontFamily="system-ui">{row.faz}</text>
            {segs}
            <path d={`M 252 ${cy} L ${ex} ${ey}`} stroke={row.fazRenk} strokeWidth={2} fill="none" />
            <g key={`out${ri}`}>
              <rect x={228} y={cy - 10} width={24} height={20} fill="#fff" stroke={INK} strokeWidth={1.4} />
              <text x={240} y={cy + 4} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={INK} fontFamily="system-ui">{row.cikti}</text>
            </g>
            {row.zincir.map((d, i) => (
              <DevGroup
                key={i}
                d={{ dev: d.dev, etiket: d.etiket, tip: d.dev === 'e' ? 'sigorta' : d.dev === 'sup' ? 'sigorta' : 'kontakNO' }}
                x={xs[i]} y={cy} keyId={`g${ri}-${i}`} h={h} labelAlt={i % 2 === 1}
              />
            ))}
          </g>
        );
      })}
      <circle cx={mx} cy={my} r={mr} fill="#fff" stroke={INK} strokeWidth={1.8} />
      <text x={mx} y={my + 4} textAnchor="middle" fontSize={9} fontWeight={700} fill={INK} fontFamily="system-ui">{motorEtiket}</text>
    </g>
  );
}

export function CircuitPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const st = useStore();
  const [sel, setSel] = useState<string>(() => st.presetId ?? 't6');
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  // Kurulu temrin değişince çizim onu izler
  useEffect(() => {
    if (st.presetId) setSel(st.presetId);
  }, [st.presetId]);

  // Panel kapanınca vurgu kalmasın
  useEffect(() => {
    if (!open) {
      setHoverKey(null);
      A.setHighlightDevice(null);
    }
  }, [open]);

  const fazGroup = useRadioGroup<string>(['3', '1'], String(st.motorFaz), (m) => A.setMotorFaz(m === '1' ? 1 : 3));
  const preset = presetById(sel) ?? PRESETS[0];
  const sem = preset.sem;

  const handlers: DevHandlers = {
    hoverKey,
    onEnter: (dev, key) => {
      setHoverKey(key);
      A.setHighlightDevice(dev);
    },
    onLeave: () => {
      setHoverKey(null);
      A.setHighlightDevice(null);
    },
    onTap: (dev, key, detail) => {
      // hover/focus zaten vurguyu açtıysa (detail=0 sentetik/klavye) kapatma işareti
      // sayılmaz; gerçek tıklama/dokunma (detail>=1) aç/kapa yapar.
      if (detail === 0) { handlers.onEnter(dev, key); return; }
      if (hoverKey === key) handlers.onLeave();
      else handlers.onEnter(dev, key);
    },
  };

  if (!open) return null;

  const kumandaH = sem ? sem.kumanda.length * 46 + 18 : 0;
  const gucH = sem && sem.guc.length > 0 ? sem.guc.length * 40 + 26 : 0;
  const svgH = 26 + kumandaH + (gucH ? 18 + gucH : 0) + 8;

  return (
    <aside className="circuitPanel open" id="circuit-panel" aria-label="Devre Çizimi">
      <div className="sidebarTopBar circuitHead">
        <span className="cardTitle">Devre Çizimi</span>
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
            <div className="schematicFrame circuitFrame">
              <svg viewBox={`0 0 ${W} ${svgH}`} className="schematicSvg circuitSvg" role="img" aria-label={`${preset.name} devre çizimi`}>
                <text x={RAIL_L} y={16} fontSize={9} fontWeight={700} fill={INK} fontFamily="system-ui">
                  KUMANDA DEVRESİ (ayrı R)
                </text>
                <KumandaRows rows={sem.kumanda} y0={26} h={handlers} />
                {sem.guc.length > 0 && (
                  <GucRows rows={sem.guc} y0={26 + kumandaH + 14} motorEtiket={sem.motorEtiket} h={handlers} />
                )}
              </svg>
            </div>
          )}
          {sem?.not && <p className="cardText subtle circuitNot">{sem.not}</p>}
          <p className="cardText subtle">İpucu: çizimdeki cihaza gel — panodaki cihaz ve giriş/çıkış kabloları parlasın.</p>
        </div>

        {/* Bağlantı kuralları */}
        <div className="appleCard">
          <div className="cardHeader">
            <span className="cardTitle">Bağlantı Kuralları</span>
          </div>
          <ul className="presetSteps circuitRules">
            <li>Kumanda ayrı R (sağda Rc) ile beslenir; güç R·S·T hattıdır.</li>
            <li>Üç fazlılarda: termik sarı üçlüsü (e.m1.b · e.m2.b · e.m3.b) → kontaktör ALT ÜÇ NO (x1/x2/x3) → U/V/W. Bir fazlılarda (TEMRİN 19/20) tek R iki kutba bölünür, W→Mp ortak dönüş.</li>
            <li>Giriş solda, çıkış sağda: kontaktörde .a giriş, .b çıkış; buton NC bloğu c1→c2, NO bloğu nc→no.</li>
            <li>Ters yönde R ile T yer değiştirir (K2: x1→W, x3→U).</li>
          </ul>
        </div>
      </div>
    </aside>
  );
}
