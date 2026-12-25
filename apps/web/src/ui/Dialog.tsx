import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  /** Geniş pencere (Devreler ızgarası için) */
  wide?: boolean;
  labelledBy: string;
}

/**
 * T3 Code tarzı merkez pencere: koyu perde, ince kenarlık, başlık + kapat düğmesi.
 * Esc / perde tıklaması kapatır; Tab odağı pencere içinde tutar; kapanışta
 * odağı açan öğeye iade eder.
 */
export function Dialog({ title, subtitle, onClose, children, wide, labelledBy }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const ae = document.activeElement;
    openerRef.current = ae instanceof HTMLElement ? ae : null;
    panelRef.current?.querySelector<HTMLElement>('button, input, select, [tabindex]')?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])'),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      openerRef.current?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="dialogBackdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`dialogPanel ${wide ? 'wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        <div className="dialogHead">
          <div className="dialogHeadText">
            <h2 className="dialogTitle" id={labelledBy}>{title}</h2>
            {subtitle && <p className="dialogSub">{subtitle}</p>}
          </div>
          <button type="button" className="appleButton iconOnly dialogClose" onClick={onClose} aria-label="Pencereyi kapat" title="Kapat (Esc)">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="dialogBody">{children}</div>
      </div>
    </div>
  );
}
