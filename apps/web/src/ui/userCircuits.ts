// Kullanıcı devreleri — Devreler penceresinde saklanan, panoya kurulabilen
// kayıtlı devreler. Ön kurulu temrinler buraya hiç girmez; onlar yalnız okunur.
import { A, isDocShape } from '../store';
import type { DocShape } from '../store';

export interface UserCircuit {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  doc: DocShape;
}

const LS_KEY = 'kka-devreler';
const LEGACY_KEY = 'kayitlar';

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* düş */ }
  return `devre-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readList(): UserCircuit[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as UserCircuit[];
    return Array.isArray(parsed) ? parsed.filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string' && isDocShape(c.doc)) : [];
  } catch {
    return [];
  }
}

/** Eski Kayıtlar deposunu (kayitlar) tek seferlik Devreler listesine taşır. */
function migratedLegacy(): UserCircuit[] {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return [];
    const rows = JSON.parse(raw) as { id: string; name: string; updatedAt?: string; doc?: DocShape }[];
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r) => r && r.id && r.name && isDocShape(r.doc))
      .map((r) => ({
        id: r.id,
        name: r.name,
        description: typeof r.doc!.description === 'string' ? r.doc!.description : '',
        updatedAt: r.updatedAt ?? new Date().toISOString(),
        doc: r.doc!,
      }));
  } catch {
    return [];
  }
}

export function listUserCircuits(): UserCircuit[] {
  const current = readList();
  if (current.length > 0) return current;
  const legacy = migratedLegacy();
  if (legacy.length > 0) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(legacy)); } catch { /* yoksay */ }
    return legacy;
  }
  return current;
}

function writeList(list: UserCircuit[]): boolean {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(list.slice(0, 100)));
    return true;
  } catch {
    return false;
  }
}

/** Panodaki anlık devreyi ad/açıklama ile kaydeder. */
export function saveCurrentAsCircuit(name: string, description: string): UserCircuit | null {
  const doc = A.exportDoc(name, description);
  const circuit: UserCircuit = {
    id: newId(),
    name: name || 'Adsız Devre',
    description,
    updatedAt: new Date().toISOString(),
    doc,
  };
  const list = [circuit, ...listUserCircuits()];
  return writeList(list) ? circuit : null;
}

/** İçe aktarılan JSON'u (saf DocShape veya {doc,name,description} zarflı) listeye ekler. */
export function importCircuitJson(parsed: unknown, fallbackName: string): UserCircuit | null {
  let doc: DocShape | null = null;
  let name = '';
  let description = '';
  if (isDocShape(parsed)) {
    doc = parsed;
    name = typeof parsed.name === 'string' ? parsed.name : '';
    description = typeof parsed.description === 'string' ? parsed.description : '';
  } else if (parsed && typeof parsed === 'object' && isDocShape((parsed as { doc?: unknown }).doc)) {
    const o = parsed as { doc: DocShape; name?: unknown; description?: unknown };
    doc = o.doc;
    name = typeof o.name === 'string' ? o.name : typeof o.doc.name === 'string' ? o.doc.name : '';
    description = typeof o.description === 'string' ? o.description : typeof o.doc.description === 'string' ? o.doc.description : '';
  }
  if (!doc) return null;
  const circuit: UserCircuit = {
    id: newId(),
    name: name || fallbackName.replace(/\.json$/i, '').trim() || 'İçe Aktarılan Devre',
    description,
    updatedAt: new Date().toISOString(),
    doc: { ...doc, name: name || fallbackName, description },
  };
  return writeList([circuit, ...listUserCircuits()]) ? circuit : null;
}

export function updateCircuitMeta(id: string, name: string, description: string): boolean {
  const list = listUserCircuits().map((c) =>
    c.id === id
      ? { ...c, name, description, updatedAt: new Date().toISOString(), doc: { ...c.doc, name, description } }
      : c,
  );
  return writeList(list);
}

export function deleteCircuit(id: string): boolean {
  return writeList(listUserCircuits().filter((c) => c.id !== id));
}

export function exportCircuit(circuit: UserCircuit): void {
  const doc: DocShape = { ...circuit.doc, name: circuit.name, description: circuit.description };
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${circuit.name.trim().replace(/[^\w\-]+/g, '-').toLowerCase() || 'devre'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
