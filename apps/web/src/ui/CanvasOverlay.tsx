import { Cable } from 'lucide-react';
import { A, useStore } from '../store';
import { IconTrash } from './Icons';

export function CanvasOverlay() {
  const st = useStore();
  const cableCount = st.cables.length;

  return (
    <div className="canvasOverlay">
      <div className="canvasFloatingPill left">
        <Cable size={14} aria-hidden="true" />
        <span className="pillText">{cableCount} Kablo Bağlı</span>
        {st.selCable && (
          <>
            <span className="pillSeparator" />
            <span className="pillHighlight">Kablo Seçili</span>
            <button
              type="button"
              className="pillActionBtn"
              title="Seçili kabloyu sil (Delete)"
              aria-label="Seçili kabloyu sil"
              onClick={() => A.delSelected()}
            >
              <IconTrash className="btnIcon" />
              <span>Sil</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
