import { useLayoutEffect, useRef, useState } from 'react';
import { tr0, tr1 } from './format';

const nf2 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Volt/Watt/Gerilim düşüşü: 100 altında tek ondalık, üstünde tam sayı. Birim eklenir. */
export function fmtV(n: number): string {
  return `${Math.abs(n) < 100 ? tr1(n) : tr0(n)} V`;
}

export function fmtW(n: number): string {
  return `${Math.abs(n) < 100 ? tr1(n) : tr0(n)} W`;
}

/** Akım: 0,1 A altında iki ondalık, üstünde tek ondalık. Birim eklenir. */
export function fmtA(n: number): string {
  return `${Math.abs(n) < 0.1 ? nf2.format(n) : tr1(n)} A`;
}

export interface CurrentTooltipRow {
  label: string;
  value: string;
}

export interface CurrentTooltipExtra {
  label: string;
  volts: number;
  amps: number;
  watts: number;
}

interface CurrentTooltipProps {
  x: number;
  y: number;
  title: string;
  rows: CurrentTooltipRow[];
  extra?: CurrentTooltipExtra[];
}

export function CurrentTooltip({ x, y, title, rows, extra }: CurrentTooltipProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x, y });

  // İmleçten 14px sağ-alt ofsette göster; pano taşınca kenara kıstır.
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) {
      setPos({ x, y });
      return;
    }
    const maxX = Math.max(8, parent.clientWidth - el.offsetWidth - 8);
    const maxY = Math.max(8, parent.clientHeight - el.offsetHeight - 8);
    setPos({
      x: Math.min(Math.max(8, x + 14), maxX),
      y: Math.min(Math.max(8, y + 14), maxY),
    });
  }, [x, y, title, rows, extra]);

  return (
    <div ref={ref} className="currentTooltip" role="tooltip" style={{ left: pos.x, top: pos.y }}>
      <div className="currentTooltipTitle">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="currentTooltipRow">
          <span>{r.label}</span>
          <span className="currentTooltipVal">{r.value}</span>
        </div>
      ))}
      {extra?.map((b) => (
        <div key={b.label} className="currentTooltipExtra">
          <div className="currentTooltipExtraLabel">{b.label}</div>
          <div className="currentTooltipRow">
            <span>Gerilim</span>
            <span className="currentTooltipVal">{fmtV(b.volts)}</span>
          </div>
          <div className="currentTooltipRow">
            <span>Akım</span>
            <span className="currentTooltipVal">{fmtA(b.amps)}</span>
          </div>
          <div className="currentTooltipRow">
            <span>Watt</span>
            <span className="currentTooltipVal">{fmtW(b.watts)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
