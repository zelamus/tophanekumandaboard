// Pano SOLUNDA duran canlı devre şeması paneli.
// Şema, ön tanımlı değildir: deriveSchematic() o anki kablolardan üretir.
// Kablo eklenip çıkarılınca panel anında değişir (store aboneliği).
import { useState } from 'react';
import { useStore } from '../store';
import { deriveSchematic } from './model';
import { SchematicDrawing } from './render';
import type { Norm } from './render';

export function LiveSchematic() {
  const st = useStore();
  const [norm, setNorm] = useState<Norm>('IEC');

  const sch = deriveSchematic(st.cables, { zrMode: st.zr.mode });
  const hasDrawing = sch.branches.length > 0 || sch.power.length > 0;

  return (
    <aside className="liveSchematicPanel" aria-label="Canlı devre şeması">
      <div className="liveSchematicHead">
        <span className="liveSchematicTitle">Canlı Devre Şeması</span>
        <div className="liveSchematicNorm" role="tablist" aria-label="Şema normu">
          {(['IEC', 'ANSI'] as Norm[]).map((n) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={norm === n}
              className={norm === n ? 'segItem active' : 'segItem'}
              onClick={() => setNorm(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="liveSchematicScroll">
        {hasDrawing ? (
          <SchematicDrawing sch={sch} norm={norm} />
        ) : (
          <p className="liveSchematicEmpty">
            Kablo yok. Panoya kablo çekin, şema burada belirecektir.
          </p>
        )}
      </div>

      <div className="liveSchematicFoot">
        {sch.unresolved.length > 0 && (
          <p className="liveSchematicWarn">
            Şemaya yerleşmeyen eleman: {sch.unresolved.map((e) => e.key).join(', ')}
          </p>
        )}
        <p className="liveSchematicMeta">
          {sch.elementCount} eleman · {st.cables.length} kablo
        </p>
      </div>
    </aside>
  );
}
