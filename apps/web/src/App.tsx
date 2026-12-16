import { useEffect, useRef, useState } from 'react';
import { useSimLoop } from './sim/useSim';
import type { SimOutput } from './sim/model';
import { Board } from './board/render';
import { A, useStore, resolveTheme, applyTheme } from './store';
import { sfx } from './audio/sfx';
import { Header } from './ui/Header';
import { Sidebar } from './ui/Sidebar';
import { CircuitPanel } from './ui/CircuitPanel';
import { StatusBar } from './ui/StatusBar';
import { MobileActionBar } from './ui/MobileActionBar';
import { CanvasOverlay } from './ui/CanvasOverlay';
import { ConfirmDialogHost, isConfirmActive } from './ui/confirm';

export function App() {
  useSimLoop();
  const st = useStore();
  // Tablet/telefonda çekmece kapalı başlar; masaüstünde açık (R1: tablet ilk yük perde)
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      return window.matchMedia('(min-width: 1025px)').matches;
    } catch {
      return true;
    }
  });
  // Devre çizimi masaüstünde kalıcı kenetlidir; circuitDismissed yalnız ≤640
  // kaplama modunda paneli gizler (masaüstünde etkisizdir; CSS sürer).
  // Küçük ekranda ilk yük pano görünür başlar; panel "Çizim" kenar sekmesiyle açılır.
  const [circuitDismissed, setCircuitDismissed] = useState(() => {
    try {
      return window.matchMedia('(max-width: 640px)').matches;
    } catch {
      return false;
    }
  });
  const dismissCircuit = () => {
    setCircuitDismissed(true);
    A.setHighlightDevice(null);
    // ≤640 kaplama kapanınca odak kenar sekmesine döner (odak gövdeye düşmesin)
    if (window.innerWidth <= 640) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.circuitEdgeTab')?.focus();
      });
    }
  };

  const prevW = useRef(typeof window !== 'undefined' ? window.innerWidth : 0);

  // Genişlik ≤640'a girerken denetçi açık + çizim kaplama görünürse çizimi kapat.
  // ≤640'tan çıkışta otomatik yeniden açma yok (kapatılmış durum sürer; üstü CSS sürer).
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const prev = prevW.current;
      prevW.current = w;
      if (prev > 640 && w <= 640 && sidebarOpen && !circuitDismissed) dismissCircuit();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [sidebarOpen, circuitDismissed]);

  // Mobil çekmece odak yönetimi (R5 DeepSeek #8): açılışta etkin sekme odağı alır
  useEffect(() => {
    if (!sidebarOpen || window.innerWidth > 1024) return;
    const id = window.setTimeout(() => {
      document.querySelector<HTMLElement>('.appleSidebar [role="tab"][aria-selected="true"]')?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [sidebarOpen]);

  // Tema özniteliğini documentElement üzerinde senkronize tut
  // ('system' ayarı resolve edilir; applyTheme store'da da çağrılır — tek doğruluk burada)
  useEffect(() => {
    applyTheme(resolveTheme(st.settings.theme));
  }, [st.settings]);

  // System temasında düzen tercihi değişirse yeniden çöz
  useEffect(() => {
    if (st.settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => A.refreshSystemTheme();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [st.settings.theme]);

  // Klavye kısayolları: ESC, Delete, Ctrl+Z / Cmd+Z, Alt+B
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Onay penceresi açıkken tüm global kısayollar sustu (duvar confirm.tsx'te,
      // burada ikinci bir sürgü: R2 DeepSeek #1 — Delete modal arkasında pano değiştirmesin)
      if (isConfirmActive()) return;

      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        // ≤640 kaplama çizim açıksa önce o kapansın; seçim iptali ikinci Escape'te (R3 öneri)
        if (!circuitDismissed && window.innerWidth <= 640) {
          dismissCircuit();
          return;
        }
        if (sidebarOpen && window.innerWidth <= 1024) {
          setSidebarOpen(false);
          // Klavyeyle kapanışta odağı açan düğmeye iade et (R5 DeepSeek #8)
          window.requestAnimationFrame(() => {
            document.querySelector<HTMLButtonElement>('button[aria-controls="inspector"]')?.focus();
          });
          return;
        }
        A.cancelSel();
        return;
      }

      // Alt+B / Option+B ile denetçi çubuğunu aç/kapat (AltGr = Alt+Ctrl, şişirmesin).
      // KeyB via e.code: macOS Option+B bir "∫" üretir, key değeri 'b' olmaz (R3 DeepSeek #12)
      if (e.altKey && !e.ctrlKey && (e.code === 'KeyB' || e.key.toLowerCase() === 'b')) {
        e.preventDefault();
        const next = !sidebarOpen;
        setSidebarOpen(next);
        if (next && window.innerWidth <= 640) dismissCircuit();
        return;
      }

      if (isInput) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selCable) {
        e.preventDefault();
        A.delSelected();
      }

      // Geri al: ⌘Z / Ctrl+Z; AltGr+Z bir harf üretir, kısayolu ateşlemez (R2 GLM #9)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        A.undo();
        return;
      }
      // Yinele: ⌘⇧Z / Ctrl+Shift+Z veya Ctrl+Y
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (
        (e.shiftKey && e.key.toLowerCase() === 'z') || (!e.shiftKey && e.key.toLowerCase() === 'y')
      )) {
        e.preventDefault();
        A.redo();
        return;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // sidebarOpen/circuitDismissed bağlaçta: Escape'in mobil çekmeceleri kapatması güncel durumu okur
  }, [st.selCable, sidebarOpen, circuitDismissed]);

  // Ses Sentezi Olayları (kontaktör, röle, motor döngüsü, termik atma, kısa devre)
  const prevSim = useRef<SimOutput | null>(null);
  useEffect(() => {
    const sim = st.sim;
    const prev = prevSim.current;
    prevSim.current = sim;

    sfx.configure(st.settings.sfx.on, st.settings.sfx.vol);
    if (!sim || !prev) return;

    for (const k of ['c1', 'c2', 'c3', 'c4'] as const) {
      if (prev.dev.contactors[k] !== sim.dev.contactors[k]) {
        sfx.contactor(sim.dev.contactors[k]);
      }
    }
    if (prev.dev.d1 !== sim.dev.d1) sfx.relay(sim.dev.d1);
    if (prev.motor.running !== sim.motor.running) sfx.motor(sim.motor.running);
    if (prev.dev.termik.armed && !sim.dev.termik.armed) sfx.termik();
    if (prev.shorts.length === 0 && sim.shorts.length > 0) sfx.short();
  }, [st.sim, st.settings.sfx.on, st.settings.sfx.vol]);

  // ≤640'ta iki kaplama birlikte açık kalmasın: denetçi açılınca çizim kapanır,
  // çizim kenar sekmesinden açılınca denetçi kapanır.
  const onToggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    if (next && window.innerWidth <= 640) dismissCircuit();
  };
  const onOpenCircuit = () => {
    setCircuitDismissed(false);
    if (window.innerWidth <= 640) setSidebarOpen(false);
    // Kenar sekmesi kapanınca odak panel kapat düğmesine geçer (yalnız ≤640 görünür)
    if (window.innerWidth <= 640) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('#circuit-panel .circuitClose')?.focus();
      });
    }
  };

  return (
    // sidebarOpen sınıfı masaüstü katlamayı sürer; ölü dark/light sınıfı kaldırıldı (R2 GLM #12)
    <div className={`appContainer ${sidebarOpen ? 'sidebarOpen' : 'sidebarClosed'}${circuitDismissed ? ' circuitDismissed' : ''}`}>
      {/* 1. Üst Apple macOS Navigasyon Çubuğu */}
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={onToggleSidebar}
      />

      {/* 2. Ana Çalışma Alanı: Devre Çizimi (sol, kalıcı) + Pano + Denetçi Çubuğu */}
      <div className="appBody">
        {/* Sol: Devre Çizimi paneli — çalışma alanında kalıcı kenetli (ayrı menü yok).
            IEC dikey sütun çizimi; ≤640 kaplamada kapat düğmesi panelin kendi X'idir. */}
        <CircuitPanel onClose={dismissCircuit} />

        {/* ≤640 gizliyken sol kenar sekmesi yeniden açar (kapatma panelin kendi X'i) */}
        {circuitDismissed && (
          <button
            type="button"
            className="circuitEdgeTab"
            aria-label="Devre çizimini aç"
            aria-expanded={false}
            aria-controls="circuit-panel"
            onClick={onOpenCircuit}
          >
            Çizim
          </button>
        )}

        <main className="boardZone" role="main" aria-label="Eğitim Panosu">
          {/* Pano SVG Katmanı (Birebir dokunulmaz!) */}
          <Board />
          {/* Yüzen Tuval Bilgi Katmanı */}
          <CanvasOverlay />
        </main>

        {/* Apple macOS Denetçi / Yan Çubuk */}
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* Mobil Karartma Perdesi — yalnız denetçi çekmecesi (≤1024) */}
        {sidebarOpen && (
          <div
            className="sidebarBackdrop"
            aria-hidden="true"
            onClick={() => {
              setSidebarOpen(false);
              requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('button[aria-controls="inspector"]')?.focus());
            }}
          />
        )}
      </div>

      {/* 3. Alt Apple Donanım Teşhis & Durum Çubuğu */}
      <MobileActionBar />
      <StatusBar />

      {/* Tehlikeli eylem onayları tüm app için tek noktada */}
      <ConfirmDialogHost />
    </div>
  );
}
