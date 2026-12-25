import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useStore } from '../store';
import type { SimOutput } from '../sim/model';

export type NoticeKind = 'success' | 'warning' | 'danger' | 'info';

export interface Notice {
  id: number;
  kind: NoticeKind;
  text: string;
}

const ICONS: Record<NoticeKind, typeof Info> = {
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
  info: Info,
};

let seq = 0;

/** Simülasyon geçişlerini üst solda kayan bildirimlere çevirir. */
export function useSimNotices(onNotice: (kind: NoticeKind, text: string) => void) {
  const st = useStore();
  const prev = useRef<SimOutput | null>(null);
  const cb = useRef(onNotice);
  cb.current = onNotice;

  useEffect(() => {
    const sim = st.sim;
    const p = prev.current;
    prev.current = sim;
    if (!sim || !p) return;
    const say = (k: NoticeKind, t: string) => cb.current(k, t);

    if (!p.motor.running && sim.motor.running) {
      say('success', sim.motor.dir === -1 ? 'Motor sol yöne döndü' : sim.motor.dir === 1 ? 'Motor sağ yöne döndü' : 'Motor çalışmaya başladı');
    } else if (p.motor.running && !sim.motor.running) {
      say('info', 'Motor durdu');
    }
    if (p.dev.termik.armed && !sim.dev.termik.armed) say('danger', 'Aşırı akım rölesi attı');
    if (!p.dev.termik.armed && sim.dev.termik.armed) say('success', 'Termik sıfırlandı');
    if (p.shorts.length === 0 && sim.shorts.length > 0) say('danger', 'Kısa devre algılandı');
    if (!p.motor.missingPhase && sim.motor.missingPhase && !sim.motor.running) say('warning', 'Motor: faz eksik');
    if (!p.motor.overCurrent && sim.motor.overCurrent && !sim.motor.running) say('warning', 'Motor uğultusu: aşırı akım');
    if (!(p.dev.zr.energized && p.dev.zr.closed) && sim.dev.zr.energized && sim.dev.zr.closed) say('info', 'Zaman rölesi kontağı kapandı');
    if (sim.motor.directFeed && !p.motor.directFeed) say('warning', 'Motor doğrudan besleniyor — buton durdurmaz');
  }, [st.sim]);
}

export function Notifications({ notices, dismiss }: { notices: Notice[]; dismiss: (id: number) => void }) {
  return (
    <div className="noticeStack" aria-live="polite">
      {notices.map((n) => {
        const Icon = ICONS[n.kind];
        return (
          <div key={n.id} className={`noticeItem ${n.kind}`} role="status">
            <Icon size={16} className="noticeIcon" aria-hidden="true" />
            <span className="noticeText">{n.text}</span>
            <button type="button" className="noticeClose" onClick={() => dismiss(n.id)} aria-label="Bildirimi kapat">
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function pushNotice(list: Notice[], kind: NoticeKind, text: string): Notice[] {
  const item: Notice = { id: ++seq, kind, text };
  return [...list.slice(-2), item];
}
