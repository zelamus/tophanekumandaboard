import { useCallback, useEffect, useRef, useState } from 'react';
import { useSimLoop } from './sim/useSim';
import type { SimOutput } from './sim/model';
import { Board } from './board/render';
import { A, useStore, resolveTheme, applyTheme } from './store';
import { sfx } from './audio/sfx';
import { Header } from './ui/Header';
import { LiveSchematic } from './schematic/LiveSchematic';
import { MobileActionBar } from './ui/MobileActionBar';
import { CanvasOverlay } from './ui/CanvasOverlay';
import { ConfirmDialogHost, isConfirmActive } from './ui/confirm';
import { SettingsDialog } from './ui/SettingsDialog';
import { CircuitsDialog } from './ui/CircuitsDialog';
import { Notifications, pushNotice, useSimNotices } from './ui/Notifications';
import type { Notice, NoticeKind } from './ui/Notifications';

export function App() {
  useSimLoop();
  const st = useStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [circuitsOpen, setCircuitsOpen] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setNotices((list) => list.filter((n) => n.id !== id));
    const t = timers.current.get(id);
    if (t !== undefined) {
      window.clearTimeout(t);
      timers.current.delete(id);
    }
  }, []);

  const notify = useCallback((kind: NoticeKind, text: string) => {
    setNotices((list) => {
      const next = pushNotice(list, kind, text);
      const item = next[next.length - 1]!;
      timers.current.set(item.id, window.setTimeout(() => dismiss(item.id), 4200));
      return next;
    });
  }, [dismiss]);

  useSimNotices(notify);

  useEffect(() => () => {
    timers.current.forEach((t) => window.clearTimeout(t));
  }, []);

  // Tema özniteliğini documentElement üzerinde senkronize tut
  useEffect(() => {
    applyTheme(resolveTheme(st.settings.theme));
  }, [st.settings]);

  // Arayüz ölçeği: kabuğun tamamına zoom uygular (pano vektörü de ölçeklenir)
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(st.settings.uiScale));
  }, [st.settings.uiScale]);

  // System temasında düzen tercihi değişirse yeniden çöz
  useEffect(() => {
    if (st.settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => A.refreshSystemTheme();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [st.settings.theme]);

  // Klavye kısayolları: ESC, Delete, Ctrl+Z
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isConfirmActive()) return;
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (e.key === 'Escape') {
        A.cancelSel();
        return;
      }
      if (isInput) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selCable) {
        e.preventDefault();
        A.delSelected();
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        A.undo();
        return;
      }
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
  }, [st.selCable]);

  // Ses sentezi olayları (kontaktör, röle, motor, termik, kısa devre)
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

  return (
    <div className="appContainer" style={{ zoom: st.settings.uiScale }}>
      <Header onOpenCircuits={() => setCircuitsOpen(true)} onOpenSettings={() => setSettingsOpen(true)} />

      <div className="appBody">
        <main className="boardZone" role="main" aria-label="Eğitim Panosu">
          <LiveSchematic onOpenCircuits={() => setCircuitsOpen(true)} statusChip={<CanvasOverlay />} />
          <div className="boardWrap">
            <Board />
          </div>
        </main>
      </div>

      <MobileActionBar />
      <Notifications notices={notices} dismiss={dismiss} />

      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      {circuitsOpen && <CircuitsDialog onClose={() => setCircuitsOpen(false)} />}
      <ConfirmDialogHost />
    </div>
  );
}
