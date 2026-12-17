// Pano SOLUNDA duran canlı devre şeması paneli.
// Şema, ön tanımlı değildir: deriveSchematic() o anki kablolardan üretir.
// Kablo eklenip çıkarılınca panel anında değişir (store aboneliği).
import { useRef, useState } from 'react';
import { A, useStore } from '../store';
import { deriveSchematic } from './model';
import { SchematicDrawing } from './render';
import type { Norm } from './render';

const NORMS: Norm[] = ['IEC', 'ANSI'];

export function LiveSchematic() {
  const st = useStore();
  const [norm, setNorm] = useState<Norm>('IEC');
  const normRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const sch = deriveSchematic(st.cables, { zrMode: st.zr.mode });
  const hasDrawing = sch.branches.length > 0 || sch.power.length > 0;
  const emptyBoard = st.cables.length === 0;

  // Norm seçici: iki ayrı Tab durağı yerine tek odak + ok tuşları (ARIA sekme deseni).
  const onNormKey = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (idx + (e.key === 'ArrowRight' ? 1 : NORMS.length - 1)) % NORMS.length;
    setNorm(NORMS[next]);
    normRefs.current[next]?.focus();
  };

  return (
    <aside className="liveSchematicPanel" aria-label="Canlı devre şeması">
      <div className="liveSchematicHead">
        <span className="liveSchematicTitle">Canlı Devre Şeması</span>
        <div className="liveSchematicNorm" role="tablist" aria-label="Şema normu">
          {NORMS.map((n, idx) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={norm === n}
              tabIndex={norm === n ? 0 : -1}
              ref={(el) => { normRefs.current[idx] = el; }}
              className={norm === n ? 'segItem active' : 'segItem'}
              onClick={() => setNorm(n)}
              onKeyDown={(e) => onNormKey(e, idx)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="liveSchematicScroll">
        {hasDrawing ? (
          <SchematicDrawing sch={sch} norm={norm} motorFaz={st.motorFaz} />
        ) : (
          <p className="liveSchematicEmpty">
            {emptyBoard
              ? 'Kablo yok. Panoya kablo çekin, şema burada belirecektir.'
              : 'Bağlantılar henüz çizilebilir bir yol oluşturmuyor. Kabloları tamamlayın.'}
          </p>
        )}
      </div>

      <div className="liveSchematicFoot">
        {sch.unresolved.length > 0 && (
          <p className="liveSchematicWarn">
            Şemaya yerleşmeyen eleman: {sch.unresolved.map((e) => e.key).join(', ')}
          </p>
        )}
        <div className="liveSchematicMetaRow">
          <p className="liveSchematicMeta">
            {sch.elementCount} eleman · {st.cables.length} kablo
          </p>
          <span className="liveSchematicMotor" role="group" aria-label="Motor tipi">
            <button
              type="button"
              aria-pressed={st.motorFaz === 1}
              className={st.motorFaz === 1 ? 'segItem active' : 'segItem'}
              onClick={() => A.setMotorFaz(1)}
            >
              1~
            </button>
            <button
              type="button"
              aria-pressed={st.motorFaz === 3}
              className={st.motorFaz === 3 ? 'segItem active' : 'segItem'}
              onClick={() => A.setMotorFaz(3)}
            >
              3~
            </button>
          </span>
        </div>
      </div>
    </aside>
  );
}
