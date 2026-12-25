import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { CircuitBoard, Download, Pencil, Play, Save, Trash2, Upload, X } from 'lucide-react';
import { A, getState, useStore } from '../store';
import type { DocShape } from '../store';
import { PRESETS, presetCables } from '../presets';
import type { Preset } from '../presets';
import { confirmAction } from './confirm';
import { Dialog } from './Dialog';
import { SchematicDrawing } from '../schematic/SchematicDrawing';
import { deriveSchematic } from '../schematic/model';
import {
  deleteCircuit,
  exportCircuit,
  importCircuitJson,
  listUserCircuits,
  saveCurrentAsCircuit,
  updateCircuitMeta,
} from './userCircuits';
import type { UserCircuit } from './userCircuits';

/** Kart önizlemesi — kablolardan canlı türetilen şema çizimi (kâğıt zeminli kartta). */
const GlyphPreview = memo(function GlyphPreview({ cables, zrMode, norm }: {
  cables: { a: string; b: string; color?: string }[];
  zrMode: 'düz' | 'ters';
  norm: 'IEC' | 'ANSI';
}) {
  const sch = useMemo(() => deriveSchematic(cables, { zrMode }), [cables, zrMode]);
  const empty = cables.length === 0;
  return (
    <div className="cardPreview" aria-hidden="true">
      {empty ? (
        <span className="cardPreviewEmpty">Şema yok</span>
      ) : (
        <SchematicDrawing sch={sch} norm={norm} />
      )}
    </div>
  );
});

async function guardReplace(what: string): Promise<boolean> {
  if (getState().cables.length === 0) return true;
  return confirmAction({
    title: `${what} mevcut panoyu değiştirir`,
    body: `Panodaki ${getState().cables.length} kablo kalkacak. Kablo işlemlerini Ctrl+Z ile geri alabilirsiniz.`,
    confirmLabel: 'Devreyi Kur',
    cancelLabel: 'İptal',
  });
}

export function CircuitsDialog({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const norm = st.settings.norm;
  const [circuits, setCircuits] = useState<UserCircuit[]>(() => listUserCircuits());
  const [saveName, setSaveName] = useState('');
  const [saveDesc, setSaveDesc] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3500);
  }, []);

  const refresh = useCallback(() => setCircuits(listUserCircuits()), []);

  const installPreset = async (p: Preset) => {
    if (!(await guardReplace(`"${p.name}" temrini`))) return;
    A.replaceDoc({
      v: 2,
      cables: presetCables(p),
      breakers: { motor: true, control: true },
      zr: p.zr ? { delayMs: p.zr.delayMs, mode: p.zr.mode } : getState().zr,
      motorFaz: p.motorFaz ?? 3,
      presetId: p.id,
      termikArmed: true,
      name: p.name,
      description: p.aciklama.join('\n'),
    });
    flash(`"${p.name}" panoya kuruldu`);
  };

  const installUser = async (c: UserCircuit) => {
    if (!(await guardReplace(`"${c.name}" devresi`))) return;
    if (A.loadDoc({ ...c.doc, name: c.name, description: c.description })) {
      flash(`"${c.name}" panoya yüklendi`);
    } else {
      flash('Devre yüklenemedi: kayıt kullanılamaz biçimde');
    }
  };

  const doSaveCurrent = () => {
    const name = saveName.trim();
    if (!name) {
      flash('Kaydetmek için bir devre adı yazın');
      return;
    }
    if (st.cables.length === 0) {
      flash('Pano boş — önce kablo çekin ya da bir temrin kurun');
      return;
    }
    const saved = saveCurrentAsCircuit(name, saveDesc.trim());
    if (!saved) {
      flash('Kaydedilemedi — tarayıcı belleğine yazılamadı');
      return;
    }
    setSaveName('');
    setSaveDesc('');
    refresh();
    flash(`"${saved.name}" Devreler listesine kaydedildi`);
  };

  const doImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      flash('Geçersiz JSON dosyası');
      return;
    }
    const imported = importCircuitJson(parsed, file.name);
    if (!imported) {
      flash('JSON yüklenemedi: geçersiz devre biçimi');
      return;
    }
    refresh();
    flash(`"${imported.name}" içe aktarıldı`);
  };

  const doDelete = async (c: UserCircuit) => {
    const ok = await confirmAction({
      title: `"${c.name}" silinsin mi?`,
      body: 'Bu kayıt kalıcı olarak silinecek; işlem geri alınamaz. Panodaki devre etkilenmez.',
      confirmLabel: 'Devreyi Sil',
      cancelLabel: 'İptal',
    });
    if (!ok) return;
    if (deleteCircuit(c.id)) {
      refresh();
      flash(`"${c.name}" silindi`);
    } else {
      flash('Silinemedi — tarayıcı belleği güncellenemedi');
    }
  };

  const startEdit = (c: UserCircuit) => {
    setEditingId(c.id);
    setEditName(c.name);
    setEditDesc(c.description);
  };

  const saveEdit = (c: UserCircuit) => {
    const name = editName.trim();
    if (!name) {
      flash('Devre adı boş olamaz');
      return;
    }
    if (updateCircuitMeta(c.id, name, editDesc.trim())) {
      setEditingId(null);
      refresh();
      flash(`"${name}" güncellendi`);
    } else {
      flash('Güncellenemedi — tarayıcı belleği yazılamadı');
    }
  };

  const q = query.trim().toLocaleLowerCase('tr-TR');
  const matchQ = (name: string, desc: string) => !q || name.toLocaleLowerCase('tr-TR').includes(q) || desc.toLocaleLowerCase('tr-TR').includes(q);
  const visiblePresets = PRESETS.filter((p) => matchQ(p.name, p.kisa));
  const visibleCircuits = circuits.filter((c) => matchQ(c.name, c.description));

  return (
    <Dialog title="Devreler" subtitle="MEB temrinleri ve kaydettiğiniz devreler" labelledBy="circuitsTitle" wide onClose={onClose}>
      {notice && <div className="dialogNotice" role="status">{notice}</div>}
      <div className="circuitSearchRow">
        <input
          type="search" className="appleInput" placeholder="Devre ara (ad veya açıklama)…"
          value={query} onChange={(e) => setQuery(e.target.value)}
          aria-label="Devre ara"
        />
      </div>

      {/* Temrinler */}
      <h3 className="dialogSectionTitle">Temrinler <span className="dialogSectionCount">{visiblePresets.length} devre</span></h3>
      {visiblePresets.length === 0 && <p className="dialogEmptyText">Aramanıza uyan temrin yok.</p>}
      <div className="circuitGrid">
        {visiblePresets.map((p) => {
          const active = st.presetId === p.id;
          return (
            <article key={p.id} className={`circuitCard ${active ? 'active' : ''}`}>
              <GlyphPreview cables={presetCables(p)} zrMode={p.zr?.mode ?? 'düz'} norm={norm} />
              <div className="circuitCardBody">
                <span className="circuitCardMeta">{p.gorsel}{active && <span className="activeBadge">Panoda</span>}</span>
                <h4 className="circuitCardTitle" title={p.name}>{p.name}</h4>
                <p className="circuitCardDesc">{p.kisa}</p>
              </div>
              <button type="button" className={`appleButton circuitInstall ${active ? 'primary' : ''}`} onClick={() => void installPreset(p)} aria-label={`"${p.name}" temrinini panoya kur`}>
                <Play size={14} aria-hidden="true" /><span>Panoya Kur</span>
              </button>
            </article>
          );
        })}
      </div>

      {/* Panoyu kaydet + JSON içe aktar */}
      <section className="circuitSaveBox" aria-label="Panodaki devreyi kaydet">
        <div className="circuitSaveText">
          <h3 className="circuitSaveTitle"><Save size={15} aria-hidden="true" /> Panodaki devreyi kaydet</h3>
          <p className="circuitSaveDesc">Şu an panoda {st.cables.length} kablo var. Kaydedilen devre, şema önizlemesiyle bu listede görünür.</p>
        </div>
        <div className="circuitSaveFields">
          <input
            type="text" className="appleInput" placeholder="Devre adı (ör. 10-A Otomatik Kumanda)"
            value={saveName} onChange={(e) => setSaveName(e.target.value)}
            aria-label="Kaydedilecek devre adı"
            onKeyDown={(e) => { if (e.key === 'Enter') doSaveCurrent(); }}
          />
          <input
            type="text" className="appleInput" placeholder="Açıklama (isteğe bağlı)"
            value={saveDesc} onChange={(e) => setSaveDesc(e.target.value)}
            aria-label="Devre açıklaması"
            onKeyDown={(e) => { if (e.key === 'Enter') doSaveCurrent(); }}
          />
          <div className="circuitSaveActions">
            <button type="button" className="appleButton primary" disabled={saveName.trim() === '' || st.cables.length === 0} onClick={doSaveCurrent}>
              <Save size={14} aria-hidden="true" /><span>Kaydet</span>
            </button>
            <button type="button" className="appleButton" onClick={() => fileRef.current?.click()}>
              <Upload size={14} aria-hidden="true" /><span>JSON İçe Aktar</span>
            </button>
            <input ref={fileRef} type="file" accept="application/json" className="visuallyHidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { void doImport(e); }} />
          </div>
        </div>
      </section>

      {/* Kaydedilen devreler */}
      <h3 className="dialogSectionTitle">Kaydedilen Devreler <span className="dialogSectionCount">{visibleCircuits.length} kayıt</span></h3>
      {circuits.length > 0 && visibleCircuits.length === 0 ? (
        <p className="dialogEmptyText">Aramanıza uyan kaydedilmiş devre yok.</p>
      ) : circuits.length === 0 ? (
        <div className="emptyState">
          <CircuitBoard className="emptyIcon" aria-hidden="true" />
          <span className="emptyText">Henüz kaydedilmiş devre yok</span>
          <span className="emptySub">Panoda kurduğunuz devreyi yukarıdan kaydedin ya da JSON dosyası içe aktarın.</span>
        </div>
      ) : (
        <div className="circuitGrid">
          {visibleCircuits.map((c) => {
            const editing = editingId === c.id;
            const doc: DocShape = c.doc;
            return (
              <article key={c.id} className="circuitCard">
                <GlyphPreview cables={doc.cables ?? []} zrMode={doc.zr?.mode === 'ters' ? 'ters' : 'düz'} norm={norm} />
                <div className="circuitCardBody">
                  {editing ? (
                    <>
                      <input type="text" className="appleInput" value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Devre adı" />
                      <textarea className="appleTextarea" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} aria-label="Devre açıklaması" rows={3} placeholder="Açıklama" />
                    </>
                  ) : (
                    <>
                      <h4 className="circuitCardTitle" title={c.name}>{c.name}</h4>
                      <p className="circuitCardDesc">{c.description || 'Açıklama yok'}</p>
                      <span className="circuitCardFootMeta">
                        {(doc.cables?.length ?? 0)} kablo · {new Date(c.updatedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}
                      </span>
                    </>
                  )}
                </div>
                {editing ? (
                  <div className="circuitCardActions">
                    <button type="button" className="appleButton primary small" onClick={() => saveEdit(c)}><span>Kaydet</span></button>
                    <button type="button" className="appleButton small" onClick={() => setEditingId(null)}><X size={14} aria-hidden="true" /><span>Vazgeç</span></button>
                  </div>
                ) : (
                  <div className="circuitCardActions">
                    <button type="button" className="appleButton primary small" onClick={() => void installUser(c)} aria-label={`"${c.name}" devresini panoya kur`}><Play size={14} aria-hidden="true" /><span>Kur</span></button>
                    <button type="button" className="appleButton small" onClick={() => startEdit(c)} aria-label={`"${c.name}" devresini düzenle`} title="Adı ve açıklamayı düzenle"><Pencil size={14} aria-hidden="true" /></button>
                    <button type="button" className="appleButton small" onClick={() => exportCircuit(c)} aria-label={`"${c.name}" devresini JSON indir`} title="JSON indir"><Download size={14} aria-hidden="true" /></button>
                    <button type="button" className="appleButton small danger" onClick={() => void doDelete(c)} aria-label={`"${c.name}" devresini sil`} title="Sil"><Trash2 size={14} aria-hidden="true" /></button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}
