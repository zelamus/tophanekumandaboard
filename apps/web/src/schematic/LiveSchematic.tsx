// Canlı devre şeması — pano bölgesinde, panonun yanında, arka plansız durur.
// Şema ön tanımlı değildir: deriveSchematic() o anki kablolardan üretir.
// Görüntü panodaki gibi tekerlekle yakınlaştırılır, sürükleyerek kaydırılır.
import { useRef, useState } from 'react';
import { Minus, Plus, Frame } from 'lucide-react';
import { A, useStore } from '../store';
import { deriveSchematic, type SchEl } from './model';
import { SchematicDrawing } from './SchematicDrawing';
import { currentShade, pairKey } from '../sim/analog';

interface View { z: number; x: number; y: number; }

const MIN_Z = 0.4;
const MAX_Z = 4;
const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z));

export function LiveSchematic({ onOpenCircuits, statusChip }: { onOpenCircuits: () => void; statusChip: React.ReactNode }) {
  const st = useStore();
  const [view, setView] = useState<View>({ z: 1, x: 0, y: 0 });
  const drag = useRef<{ on: boolean; px: number; py: number; ox: number; oy: number } | null>(null);

  const sch = deriveSchematic(st.cables, { zrMode: st.zr.mode });
  const analog = st.sim?.analog;
  const on = st.currentView && !!analog;
  const shadeFor = (el: SchEl): string | null => {
    if (!on || !analog) return null;
    // Çizimde her eleman akımıyla renklendirilir: basılan buton, kapalı
    // kesici ve yanan lamba içinden akım geçerken mor görünmelidir.
    // (Muafiyet yalnızca pano değildir — panoda lambalar/butonlar/kesiciler
    // özgün renklerini korur.)
    let amps = analog.byPair?.[pairKey(el.t1, el.t2)];
    if (amps === undefined) {
      const c = analog.components;
      const up = el.device.toUpperCase();
      switch (el.kind) {
        // fuse cases are exempt above and never reach this switch.
        case 'fuseControl': amps = c.breakerControl?.amps; break;
        case 'fusePower': amps = c.breakerMotor?.amps; break;
        case 'thermalNC': amps = c.termik?.amps; break;
        case 'coil':
          amps = el.device === 'd1' ? c.coilD1?.amps : el.device === 'd2' ? c.coilZR?.amps : c[`coil${up}`]?.amps;
          break;
        case 'buttonNC':
        case 'buttonNO': amps = c[`btn${up}`]?.amps; break;
        case 'lamp':
          amps = el.color === 'kırmızı' ? c.extRed?.amps : el.color === 'yeşil' ? c.extGreen?.amps : el.color === 'sarı' ? c.extYellow?.amps : undefined;
          break;
        case 'timerNO':
        case 'timerNC': amps = c.devD2?.amps; break;
        case 'contactNO':
        case 'contactNC':
        case 'powerPole':
        case 'heater': amps = el.device === 'e' ? c.termik?.amps : c[`dev${up}`]?.amps; break;
        case 'winding':
          // Windings carry only t1 (sup.U main / sup.V auxiliary); take each
          // winding current from its own terminal pair to sup.W.
          amps = el.numIec === 'U'
            ? analog.byPair?.[pairKey('sup.U', 'sup.W')]
            : analog.byPair?.[pairKey('sup.V', 'sup.W')];
          break;
        case 'saContact': amps = analog.byPair?.[pairKey('sup.V', 'sup.W')]; break;
        case 'capacitor': amps = c.motor?.amps; break;
        default: amps = undefined;
      }
    }
    if (amps === undefined) return null;
    return currentShade(amps);
  };
  const motorReading = analog?.components.motor;
  const motorShade = on && motorReading && motorReading.amps > 0.005 ? currentShade(motorReading.amps) : null;
  // Heater boxes shade from main-pole currents only. The aggregate termik
  // reading also includes the 95-96 control contacts, which do not flow
  // through the heater elements.
  const heaterPoleAmps = (['e.m1', 'e.m2', 'e.m3'] as const)
    .map((m) => analog?.byPair?.[pairKey(`${m}.a`, `${m}.b`)] ?? 0)
    .reduce((a, b) => Math.max(a, b), 0);
  const heaterAmps = analog?.byPair ? heaterPoleAmps : analog?.components.termik?.amps;
  const termikShade = on && heaterAmps !== undefined && heaterAmps > 0.005 ? currentShade(heaterAmps) : null;
  const hasDrawing = sch.branches.length > 0 || sch.power.length > 0;
  const emptyBoard = st.cables.length === 0;

  const zoomAt = (cx: number, cy: number, factor: number) => {
    setView((v) => {
      const z = clampZ(v.z * factor);
      const k = z / v.z;
      return { z, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
    });
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0012));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { on: true, px: e.clientX, py: e.clientY, ox: view.x, oy: view.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d?.on) return;
    setView((v) => ({ ...v, x: d.ox + (e.clientX - d.px), y: d.oy + (e.clientY - d.py) }));
  };

  const endDrag = () => { drag.current = null; };

  const zoomCenter = (factor: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    zoomAt(r.width / 2, r.height / 2, factor);
  };

  const viewportRef = useRef<HTMLDivElement>(null);

  return (
    <aside className={`glyphZone ${emptyBoard ? 'empty' : ''}`} aria-label="Canlı devre şeması">
      <div className="glyphHead">
        <span className="glyphTitle">Canlı şema</span>
        <span className="glyphZoom" role="group" aria-label="Şema yakınlaştırma">
          <button type="button" className="glyphZoomBtn" onClick={() => zoomCenter(1 / 1.25)} aria-label="Şemayı uzaklaştır" title="Şemayı uzaklaştır"><Minus size={13} aria-hidden="true" /></button>
          <span className="glyphZoomVal" aria-live="polite" title="Şema yakınlaştırma düzeyi">%{Math.round(view.z * 100)}</span>
          <button type="button" className="glyphZoomBtn" onClick={() => zoomCenter(1.25)} aria-label="Şemayı yakınlaştır" title="Şemayı yakınlaştır"><Plus size={13} aria-hidden="true" /></button>
          <button type="button" className="glyphZoomBtn" onClick={() => setView({ z: 1, x: 0, y: 0 })} aria-label="Şema görünümünü sıfırla" title="Şema görünümünü sıfırla (%100)"><Frame size={13} aria-hidden="true" /></button>
        </span>
      </div>
      <div
        ref={viewportRef}
        className="glyphViewport"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => setView({ z: 1, x: 0, y: 0 })}
        role="application"
        aria-label="Şema görüntüsü — tekerlek yakınlaştırır, sürüklemek kaydırır, çift tıklama sıfırlar"
      >
        <div
          className="glyphCanvas"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}
        >
          {hasDrawing ? (
            <SchematicDrawing sch={sch} norm={st.settings.norm} shadeFor={shadeFor} motorShade={motorShade} termikShade={termikShade} />
          ) : (
            <div className="glyphEmptyBox">
              <p className="glyphEmpty">
                {emptyBoard
                  ? 'Kablo yok. Panoya kablo çekin, şema burada belirecektir.'
                  : 'Bağlantılar henüz çizilebilir bir yol oluşturmuyor. Kabloları tamamlayın.'}
              </p>
              <button type="button" className="appleButton glyphLoadBtn" onClick={onOpenCircuits}>
                Devreler’den yükle
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="glyphFoot">
        {statusChip}
        {sch.unresolved.length > 0 && (
          <p className="glyphWarn">Şemaya yerleşmeyen eleman: {sch.unresolved.map((e) => e.key).join(', ')}</p>
        )}
        <div className="glyphMetaRow">
          <span className="glyphMeta">{sch.elementCount} eleman</span>
          <span className="glyphControls">
            <span className="glyphMotorWrap">
              <span className="glyphMotorLabel">Motor</span>
              <span className="glyphMotor" role="group" aria-label="Motor tipi">
                <button
                  type="button"
                  aria-pressed={st.motorFaz === 1}
                  className={`segItem ${st.motorFaz === 1 ? 'active' : ''}`}
                  onClick={() => A.setMotorFaz(1)}
                >
                  1~
                </button>
                <button
                  type="button"
                  aria-pressed={st.motorFaz === 3}
                  className={`segItem ${st.motorFaz === 3 ? 'active' : ''}`}
                  onClick={() => A.setMotorFaz(3)}
                >
                  3~
                </button>
              </span>
            </span>
          </span>
        </div>
      </div>
    </aside>
  );
}
