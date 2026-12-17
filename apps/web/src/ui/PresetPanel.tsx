import { useState } from 'react';
import { PRESETS, presetCables } from '../presets';
import type { Preset } from '../presets';
import { A, getState } from '../store';
import { confirmAction } from './confirm';
import { IconPlay } from './Icons';
import { SchematicDrawing } from '../schematic/render';
import { deriveSchematic } from '../schematic/model';

// Önizleme: preset kablolarından canlı türetme ile çizilir (statik değil).
function PresetPreview({ p }: { p: Preset }) {
  const sch = deriveSchematic(presetCables(p), { zrMode: p.zr?.mode ?? 'düz' });
  return (
    <div className="schematicFrame">
      <SchematicDrawing sch={sch} norm="IEC" motorFaz={p.motorFaz ?? 3} />
    </div>
  );
}

export function PresetPanel() {
  const [openSchematic, setOpenSchematic] = useState<string | null>(null);

  // Kurulum: temizliği + yüklemeyi TEK geri alınabilir adımda yapar.
  // Panoda iş varken açıkça sorar — öğrencinin 20 dakikalık kablosu uyarısız silinmez (R1 #5).
  const handleInstall = async (p: Preset) => {
    if (getState().cables.length > 0) {
      const ok = await confirmAction({
        title: `"${p.name}" panoya kurulacak`,
        body: `Mevcut ${getState().cables.length} kablo kalkacak. Kablo işlemlerini Ctrl+Z ile geri alabilirsiniz.`,
        confirmLabel: 'Devreyi Kur',
        cancelLabel: 'İptal',
      });
      if (!ok) return;
    }
    A.replaceDoc({
      v: 2,
      cables: presetCables(p),
      breakers: { motor: true, control: true },
      // Temrin kendi ZR/motor tipini getirirse kurulum onu uygular (TEMRİN 13/19/20)
      zr: p.zr ? { delayMs: p.zr.delayMs, mode: p.zr.mode } : getState().zr,
      motorFaz: p.motorFaz ?? 3,
      presetId: p.id,
      termikArmed: true,
    });
  };

  return (
    <section className="inspectorSection" aria-label="MEB Kitap Devreleri">
      <div className="sectionIntro">
        <h2 className="sectionIntroTitle">Milli Eğitim Müfredatı</h2>
        <span className="sectionIntroDesc">
          10. Sınıf Kumanda ve Kontrol Atölyesi temrin devrelerini tek tıklamayla panoya kurun.
        </span>
      </div>

      <div className="presetCardsList">
        {PRESETS.map((p: Preset) => {
          const isSchematicOpen = openSchematic === p.id;
          return (
            <div key={p.id} className="appleCard presetCard">
              <div className="cardHeader">
                <div>
                  <span className="presetNumber">{p.gorsel}</span>
                  <h3 className="presetTitle">{p.name}</h3>
                </div>
              </div>

              <p className="cardText">{p.kisa}</p>

              {/* Şema Önizleme Butonu & Çizim — kablolardan türetilir */}
              <div className="schematicContainer" id={`schem-${p.id}`}>
                <button
                  type="button"
                  className="schematicToggle"
                  aria-expanded={isSchematicOpen}
                  aria-controls={`schem-${p.id}`}
                  onClick={() => setOpenSchematic(isSchematicOpen ? null : p.id)}
                >
                  <span>{isSchematicOpen ? 'Şemayı Gizle' : 'Elektrik Şemasını Göster'}</span>
                </button>
                {isSchematicOpen && <PresetPreview p={p} />}
              </div>

              <ul className="presetSteps">
                {p.aciklama.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>

              <button
                type="button"
                className="appleButton primary"
                title="Mevcut kablolar silinip bu devre kurulur; önce onay ister"
                aria-label={`"${p.name}" devresini panoya kur`}
                onClick={() => void handleInstall(p)}
              >
                <IconPlay className="btnIcon" />
                <span>Devreyi Panoya Kur</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
