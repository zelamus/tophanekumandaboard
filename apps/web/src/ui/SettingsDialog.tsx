import type { ReactNode } from 'react';
import { Cable, Gauge, Keyboard, Monitor, Sun, Moon, Timer, Volume2, Zap } from 'lucide-react';
import { A, resolveTheme, sanitizeUiScale, useStore } from '../store';
import type { ThemePref } from '../store';
import { useRadioGroup } from './radioGroup';
import { Dialog } from './Dialog';
import { tr0, tr1 } from './format';

const THEME_OPTIONS: { id: ThemePref; label: string; icon: ReactNode }[] = [
  { id: 'system', label: 'Sistem', icon: <Monitor size={14} aria-hidden="true" /> },
  { id: 'light', label: 'Açık', icon: <Sun size={14} aria-hidden="true" /> },
  { id: 'dark', label: 'Koyu', icon: <Moon size={14} aria-hidden="true" /> },
];

function Row({ icon, tint, title, desc, control, children }: {
  icon: ReactNode;
  tint: string;
  title: string;
  desc?: string;
  control?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="settingRow">
      <div className="settingMain">
        <span className="settingIcon" style={{ '--tint': tint } as React.CSSProperties} aria-hidden="true">{icon}</span>
        <span className="settingText">
          <span className="settingLabel">{title}</span>
          {desc && <span className="settingDesc">{desc}</span>}
        </span>
        {control && <span className="settingControl">{control}</span>}
      </div>
      {children}
    </div>
  );
}

function Switch({ on, label, describedBy, onToggle }: {
  on: boolean;
  label: string;
  describedBy?: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-describedby={describedBy}
      className={`appleSwitch ${on ? 'on' : ''}`}
      onClick={onToggle}
    >
      <span className="switchThumb" />
    </button>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const s = st.settings;
  const themeGroup = useRadioGroup<ThemePref>(['system', 'light', 'dark'], s.theme, (v) => A.setTheme(v));
  const zrGroup = useRadioGroup<'düz' | 'ters'>(['düz', 'ters'], st.zr.mode, (m) => A.setZr({ mode: m }));

  return (
    <Dialog title="Ayarlar" subtitle="Pano ve arayüz tercihleri" labelledBy="settingsTitle" onClose={onClose}>
      {/* Zaman rölesi */}
      <Row
        icon={<Timer size={16} aria-hidden="true" />}
        tint="#8b7cf6"
        title="Zaman Rölesi (ZR)"
        desc={st.zr.mode === 'ters' ? 'Ters kip: bobin bırakılınca kontak gecikmeli açılır.' : 'Düz kip: bobin çekilince kontak gecikmeli kapanır.'}
        control={
          <span className="appleSegmented small" role="radiogroup" aria-label="ZR gecikme modu" ref={zrGroup.groupRef}>
            <button type="button" role="radio" aria-checked={st.zr.mode === 'düz'} className={`segItem ${st.zr.mode === 'düz' ? 'active' : ''}`} onClick={() => A.setZr({ mode: 'düz' })} {...zrGroup.itemProps('düz')}>
              <span className="segText">Düz</span>
            </button>
            <button type="button" role="radio" aria-checked={st.zr.mode === 'ters'} className={`segItem ${st.zr.mode === 'ters' ? 'active' : ''}`} onClick={() => A.setZr({ mode: 'ters' })} {...zrGroup.itemProps('ters')}>
              <span className="segText">Ters</span>
            </button>
          </span>
        }
      >
        <div className="settingSub">
          <div className="sliderLabels">
            <span className="sliderSub" id="zr-delay-label">Gecikme süresi</span>
            <span className="sliderValue">{tr1(st.zr.delayMs / 1000)} sn</span>
          </div>
          <input
            type="range" min={200} max={15000} step={100} value={st.zr.delayMs}
            className="appleRange" aria-labelledby="zr-delay-label"
            aria-valuetext={`${tr1(st.zr.delayMs / 1000)} saniye`}
            onChange={(e) => A.setZr({ delayMs: Number(e.target.value) })}
          />
        </div>
      </Row>

      {/* Kablo çizim geometrisi */}
      <Row
        icon={<Cable size={16} aria-hidden="true" />}
        tint="#38bdf8"
        title="Kablo Çizim Geometrisi"
        desc="Kabloların sarkma biçimi"
        control={<span className="sliderValue">{tr0(s.sag)}</span>}
      >
        <div className="settingSub">
          <input
            type="range" min={0} max={100} step={1} value={Math.round(s.sag)}
            className="appleRange" aria-label="Kablo çizim geometrisi"
            aria-valuetext={`${tr0(s.sag)} — ${s.sag === 0 ? 'düz' : s.sag <= 55 ? 'yumuşak' : 'asılı'}`}
            onChange={(e) => A.setSettings({ sag: Number(e.target.value) })}
          />
          <div className="sliderTicks"><span>Düz (0)</span><span>Yumuşak (35)</span><span>Asılı (100)</span></div>
          <div className="switchRow settingSwitchRow">
            <span className="settingText">
              <span className="switchLabel" id="sw-vurgula">Terminal Uç Vurgusu</span>
              <span className="switchDesc" id="sw-vurgula-desc">İmleç kablonun üzerindeyken bağlı soketleri aydınlatır, ötekileri kısar</span>
            </span>
            <Switch on={s.vurgula} label="Terminal Uç Vurgusu" describedBy="sw-vurgula-desc" onToggle={() => A.setSettings({ vurgula: !s.vurgula })} />
          </div>
          <div className="switchRow settingSwitchRow">
            <span className="settingText">
              <span className="switchLabel" id="sw-akim-anim">Akım Akış Animasyonu <span className="settingBadge">Deneysel</span></span>
              <span className="switchDesc" id="sw-akim-anim-desc">Deneysel — Akım görünümü açıkken hareketli akış çizgileri gösterir</span>
            </span>
            <Switch on={s.akimAnim} label="Akım Akış Animasyonu" describedBy="sw-akim-anim-desc" onToggle={() => A.setSettings({ akimAnim: !s.akimAnim })} />
          </div>
        </div>
      </Row>

      {/* Mekanik sesler */}
      <Row
        icon={<Volume2 size={16} aria-hidden="true" />}
        tint="#f5a623"
        title="Mekanik Sesler"
        desc="Kontaktör çakısı, motor uğultusu, termik atma ve sigorta sesi"
        control={<Switch on={s.sfx.on} label="Cihaz Ses Sentezi" onToggle={() => A.setSettings({ sfx: { ...s.sfx, on: !s.sfx.on } })} />}
      >
        {s.sfx.on && (
          <div className="settingSub">
            <div className="sliderLabels">
              <span className="sliderSub" id="sfx-vol-label">Ses seviyesi</span>
              <span className="sliderValue">%{tr0(s.sfx.vol * 100)}</span>
            </div>
            <input
              type="range" min={0} max={1} step={0.05} value={s.sfx.vol}
              className="appleRange" aria-labelledby="sfx-vol-label"
              aria-valuetext={`%${tr0(s.sfx.vol * 100)}`}
              onChange={(e) => A.setSettings({ sfx: { ...s.sfx, vol: Number(e.target.value) } })}
            />
          </div>
        )}
      </Row>

      {/* Arayüz görünümü */}
      <Row
        icon={<Monitor size={16} aria-hidden="true" />}
        tint="#34d399"
        title="Arayüz Görünümü"
        desc={s.theme === 'system' ? `Sistemi izliyor: şu an ${resolveTheme('system') === 'light' ? 'Açık' : 'Koyu'}` : 'Açık veya koyu tema sabit uygulanır'}
        control={
          <span className="appleSegmented small" role="radiogroup" aria-label="Arayüz görünümü" ref={themeGroup.groupRef}>
            {THEME_OPTIONS.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={s.theme === t.id} className={`segItem ${s.theme === t.id ? 'active' : ''}`} onClick={() => A.setTheme(t.id)} {...themeGroup.itemProps(t.id)}>
                {t.icon}<span className="segText">{t.label}</span>
              </button>
            ))}
          </span>
        }
      />

      {/* Arayüz ölçeği */}
      <Row
        icon={<Gauge size={16} aria-hidden="true" />}
        tint="#fb7185"
        title="Arayüz Ölçeği"
        desc="Pencere ve düğme boyutlarını büyütür veya küçültür"
        control={<span className="sliderValue">%{tr0(s.uiScale * 100)}</span>}
      >
        <div className="settingSub">
          <input
            type="range" min={0.8} max={1.4} step={0.05} value={s.uiScale}
            className="appleRange" aria-label="Arayüz ölçeği"
            aria-valuetext={`%${tr0(s.uiScale * 100)}`}
            onChange={(e) => A.setSettings({ uiScale: sanitizeUiScale(Number(e.target.value)) })}
          />
          <div className="sliderTicks"><span>Küçük (%80)</span><span>Normal (%100)</span><span>Büyük (%140)</span></div>
        </div>
      </Row>

      {/* Kısayollar */}
      <div className="settingRow">
        <div className="settingMain">
          <span className="settingIcon" style={{ '--tint': '#5ea2ff' } as React.CSSProperties} aria-hidden="true"><Keyboard size={16} aria-hidden="true" /></span>
          <span className="settingText">
            <span className="settingLabel">Klavye Kısayolları</span>
            <span className="settingDesc">Sık kullanılan işlemler</span>
          </span>
        </div>
        <div className="settingSub">
          <div className="shortcutList">
            <div className="shortcutRow"><span className="shortcutName">Zincirleme kablo çek</span><span className="shortcutKey"><kbd>Shift</kbd> + Tık</span></div>
            <div className="shortcutRow"><span className="shortcutName">Seçili kabloyu sil</span><span className="shortcutKey"><kbd>Delete</kbd> / <kbd>Backspace</kbd></span></div>
            <div className="shortcutRow"><span className="shortcutName">Geri al</span><span className="shortcutKey"><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>⌘</kbd><kbd>Z</kbd></span></div>
            <div className="shortcutRow"><span className="shortcutName">Yinele</span><span className="shortcutKey"><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd></span></div>
            <div className="shortcutRow"><span className="shortcutName">Seçimi iptal et / pencereyi kapat</span><span className="shortcutKey"><kbd>Esc</kbd></span></div>
            <div className="shortcutRow"><span className="shortcutName">Yakınlaştır / kaydır</span><span className="shortcutKey">Fare tekerleği / sürükle</span></div>
          </div>
        </div>
      </div>

      <p className="dialogFootNote"><Zap size={13} aria-hidden="true" /> Tercihler bu tarayıcıda saklanır. Devreleri <b>Devreler</b> penceresinden kaydedebilirsiniz.</p>
    </Dialog>
  );
}
