import { CircuitBoard, Eye, EyeOff, RotateCcw, TriangleAlert, Trash2 } from 'lucide-react';
import { A, useStore } from '../store';
import type { Mode, SchematicNorm } from '../store';
import { useRadioGroup } from './radioGroup';
import { useScrollFade } from './scrollFade';
import { IconBolt, IconCut, IconPan, IconRedo, IconSettings, IconUndo, IconWire } from './Icons';
import { clearWiresWithConfirm } from './clearWires';
import { sfx } from '../audio/sfx';

const COLORS: { c: string; name: string }[] = [
  { c: '#ff3b30', name: 'Kırmızı' },
  { c: '#1c1c1e', name: 'Siyah' },
  { c: '#007aff', name: 'Mavi' },
  { c: '#ffcc00', name: 'Sarı' },
  { c: '#34c759', name: 'Yeşil' },
];

const MODES: { m: Mode; label: string; icon: typeof IconWire; hint: string }[] = [
  { m: 'kablo', label: 'Kablo', icon: IconWire, hint: 'Kablo Çek — uca tıklayın, sonra diğer uca tıklayın' },
  { m: 'hareket', label: 'Taşı', icon: IconPan, hint: 'Yuva: yuvaya bağlı son kablonun ucunu eline alır · Kablo: imlece en yakın uç taşınır · Boş zemin/Esc: ucu geri koyar' },
  { m: 'sil', label: 'Sil', icon: IconCut, hint: 'Kablo Sil — kaldırmak istediğiniz kabloya tıklayın' },
];

interface HeaderProps {
  onOpenCircuits: () => void;
  onOpenSettings: () => void;
}

export function Header({ onOpenCircuits, onOpenSettings }: HeaderProps) {
  const st = useStore();
  const modeGroup = useRadioGroup<Mode>(['kablo', 'hareket', 'sil'], st.mode, (m) => A.setMode(m));
  const colorGroup = useRadioGroup(COLORS.map((c) => c.c), st.cableColor, (c) => A.setCableColor(c));
  const normGroup = useRadioGroup<SchematicNorm>(['IEC', 'ANSI'], st.settings.norm, (n) => A.setSettings({ norm: n }));
  const centerRef = useScrollFade<HTMLDivElement>();

  return (
    <header className="appHeader" role="banner">
      <div className="headerLeft">
        <span className="appBadge" aria-hidden="true">
          <img src={`${import.meta.env.BASE_URL}tophane-logo.png`} alt="" />
        </span>
        <span className="appTitles">
          <h1 className="appTitle">Tophane Kumanda Ve Kontrol Atölyesi</h1>
          <span className="appSub">Kumanda &amp; Motor Kontrol Simülatörü</span>
        </span>
      </div>

      <div className="headerCenter" ref={centerRef}>
        <div className="appleSegmented" role="radiogroup" aria-label="Çalışma modu" ref={modeGroup.groupRef}>
          {MODES.map((item) => {
            const Icon = item.icon;
            const active = st.mode === item.m;
            return (
              <button
                key={item.m}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={item.label}
                title={item.hint}
                className={`segItem ${active ? 'active' : ''}`}
                onClick={() => A.setMode(item.m)}
                {...modeGroup.itemProps(item.m)}
              >
                <Icon className="segIcon" />
                <span className="segText">{item.label}</span>
              </button>
            );
          })}
        </div>

        <span className="headerDivider" aria-hidden="true" />

        <div className="colorPalette" role="radiogroup" aria-label="Kablo rengi" ref={colorGroup.groupRef}>
          {COLORS.map((c) => {
            const active = st.cableColor === c.c;
            return (
              <button
                key={c.c}
                type="button"
                role="radio"
                aria-checked={active}
                title={`${c.name} Kablo`}
                aria-label={`${c.name} kablo rengi`}
                className={`colorDot ${active ? 'active' : ''}`}
                style={{ backgroundColor: c.c }}
                onClick={() => A.setCableColor(c.c)}
                {...colorGroup.itemProps(c.c)}
              />
            );
          })}
        </div>

        <span className="headerDivider" aria-hidden="true" />

        <div className="quickActions">
          <button type="button" className="appleButton iconOnly" disabled={st.undoDepth === 0} title="Geri al (Ctrl+Z)" aria-label="Son pano işlemini geri al" onClick={() => A.undo()}>
            <IconUndo />
          </button>
          <button type="button" className="appleButton iconOnly" disabled={st.redoDepth === 0} title="Yinele (Ctrl+Shift+Z)" aria-label="Geri alınmış işlemi yinele" onClick={() => A.redo()}>
            <IconRedo />
          </button>
          <button type="button" className="appleButton iconOnly danger" disabled={st.cables.length === 0} title="Tüm kabloları temizle" aria-label="Tüm kabloları temizle" onClick={() => void clearWiresWithConfirm()}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="headerRight">
        {/* Akım Görünümü Toggle — mor akım katmanı */}
        <button
          type="button"
          role="switch"
          aria-checked={st.currentView}
          aria-label="Akım görünümü"
          className={`breakerPill currentToggle ${st.currentView ? 'active' : ''}`}
          onClick={() => A.setCurrentView(!st.currentView)}
          title="Akım görünümü — kablo ve bileşenleri akıma göre mor gösterir"
        >
          <IconBolt />
          <span className="lbl">Akım</span>
        </button>

        {!st.termikArmed && (
          <button
            type="button"
            className="termikAlertBadge"
            title="Termik röle attı. Sıfırlamak için tıklayın."
            onClick={() => { sfx.button(true); A.termikArm(); }}
          >
            <TriangleAlert size={14} aria-hidden="true" />
            <span>Termik Attı</span>
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        )}

        <div className="appleSegmented small topbarNorm" role="radiogroup" aria-label="Şema normu" ref={normGroup.groupRef}>
          {(['IEC', 'ANSI'] as SchematicNorm[]).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={st.settings.norm === n}
              className={`segItem ${st.settings.norm === n ? 'active' : ''}`}
              onClick={() => A.setSettings({ norm: n })}
              {...normGroup.itemProps(n)}
            >
              <span className="segText">{n}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={st.settings.hidePower}
          className={`appleButton iconOnly labeled topbarToggle ${st.settings.hidePower ? 'active' : ''}`}
          title="R/S/T ve U/V/W uçlarına bağlı güç kablolarını gizle (kumanda Rc etkilenmez)"
          aria-label="R S T ve U V W güç kablolarını gizle"
          onClick={() => A.setSettings({ hidePower: !st.settings.hidePower })}
        >
          {st.settings.hidePower ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
          <span className="headerBtnLabel">RST·UVW</span>
        </button>

        <span className="headerDivider" aria-hidden="true" />

        <button type="button" className="appleButton iconOnly labeled devrelerBtn" onClick={onOpenCircuits} title="Devreler — temrinler ve kayıtlarınız" aria-label="Devreler penceresini aç">
          <CircuitBoard size={16} aria-hidden="true" />
          <span className="headerBtnLabel">Devreler</span>
        </button>
        <button type="button" className="appleButton iconOnly labeled settingsBtn" onClick={onOpenSettings} title="Ayarlar" aria-label="Ayarlar penceresini aç">
          <IconSettings />
          <span className="headerBtnLabel">Ayarlar</span>
        </button>
      </div>
    </header>
  );
}
