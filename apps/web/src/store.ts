// Uygulama durumu — useSyncExternalStore tabanlı basit tekil mağaza.

import { useSyncExternalStore } from 'react';
import type { MotorFaz, SimOutput } from './sim/model';
import { socketPos } from './board/geometry';

export type Mode = 'kablo' | 'hareket' | 'sil';

/** Kablo zamki / çekiç tipi — çekim modu: normal veya TTR (güç, yakalama destekli) */
export type CableType = 'normal' | 'güç';

export interface SfxSetting {
  on: boolean;
  vol: number;
}

export type SchematicNorm = 'IEC' | 'ANSI';

export interface SettingsShape {
  /** Kablo sarkması 0..100 — 0 düz hat, ~35 yumuşak, 100 tam asılı (eski 3 seçeneğin sürekli hali) */
  sag: number;
  cableType: CableType;
  /** Kabloya gelince uçlarını vurgula + diğerlerini kıs (hover focus) */
  vurgula: boolean;
  sfx: SfxSetting;
  /** 'system' düzenin tercihini izler (prefers-color-scheme) */
  theme: 'dark' | 'light' | 'system';
  /** Arayüz ölçeği 0.8..1.4 — uygulama kabuğuna zoom olarak uygulanır */
  uiScale: number;
  /** Şema çizim normu (üst çubuktan seçilir) */
  norm: SchematicNorm;
  /** Güç uçlarına (R/S/T ve U/V/W) bağlı kabloları panoda gizle; kumanda R'si (Rc) etkilenmez */
  hidePower: boolean;
  /** Akım animasyonu açık mı */
  akimAnim: boolean;
}

export type ThemePref = SettingsShape['theme'];

/** Gerçekten uygulanan temayı çöz (system → medya sorgusu) */
export function resolveTheme(t: ThemePref): 'dark' | 'light' {
  if (t !== 'system') return t;
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export interface Cable {
  id: string;
  a: string;
  b: string;
  color: string;
  /** güç (TTR) kablo tipi — kalın çizilir */
  güç?: boolean;
}

export interface ZrConf {
  delayMs: number;
  mode: 'düz' | 'ters';
}

export interface BreakerState { motor: boolean; control: boolean; }

/** Hareket modunda elde taşınan kablo ucu — seçim non-destrüktiftir,
 *  bırakışta bağlantı gerçekten değiştiyse tek geri alınabilir adım yazılır */
export interface Carry {
  cableId: string;
  end: 'a' | 'b';
  /** ucun alındığı soket — aynı yere bırakmak iptal sayılır */
  from: string;
}

export interface DocShape {
  /** 1 = eski buton ortak ucu + gizli RST beslemesi; 2 = dikey NC/NO + açık besleme */
  v: 1 | 2;
  cables: Cable[];
  breakers: BreakerState;
  zr: ZrConf;
  termikArmed: boolean;
  /** paket şalter (ana 0/1 seçici) — eski kayıtlarda yoksa açık varsayılır */
  paket?: boolean;
  /** acil stop basılı mı — eski kayıtlarda yoksa bırakılmış varsayılır */
  estop?: boolean;
  /** motor tipi anahtarı — eski kayıtlarda yoksa 3 fazlı varsayılır */
  motorFaz?: MotorFaz;
  /** kurulu temrin kimliği (sol panel çizimi bunu izler) — eski kayıtlarda yok */
  presetId?: string | null;
  /** ayarlar (isteğe bağlı) — yükleme bunları kabul eder, eski kayıtlar bozulmaz */
  ayar?: Partial<SettingsShape>;
  /** Devre adı (kayıtlı devre JSON'larında taşınır) */
  name?: string;
  /** Devre açıklaması (kayıtlı devre JSON'larında taşınır) */
  description?: string;
}

export interface AppState {
  mode: Mode;
  cableColor: string;
  settings: SettingsShape;
  cables: Cable[];
  pressed: { b1: boolean; b2: boolean; b3: boolean; b4: boolean };
  breakers: BreakerState;
  /** paket şalter (ana 0/1 seçici) — kapalıyken tüm besleme yok */
  paket: boolean;
  /** acil stop basılı — tüm besleme kaynaklarını keser */
  estop: boolean;
  termikArmed: boolean;
  zr: ZrConf;
  /** motor tipi anahtarı: 3 = R/S/T üç faz, 1 = bir fazlı yardımcı sargılı */
  motorFaz: MotorFaz;
  /** kurulu temrin kimliği (null = elle kurulmuş pano) */
  presetId: string | null;
  /** sol çizimden vurgulanan pano cihazı öneki (geçici, kayıtlara yazılmaz) */
  highlightDevice: string | null;
  selTerminal: string | null;
  selCable: string | null;
  /** hareket modunda elde taşınan kablo ucu (null = elde değil) */
  carry: Carry | null;
  sim: SimOutput | null;
  /** Akım görünümü açık mı — ayarlara girmez, kalıcı değildir */
  currentView: boolean;
  /** Doküman/preset yükleme ya da kablo temizliğinde artar → sim motoru sıfırlanır */
  simEpoch: number;
  /** Termik sıfırlamada artar → uğuldama sayacı yeni pencere alır (bobin/ZR İÇİNE DOKUNMAZ) */
  stallEpoch: number;
  /** Geri alma yığını derinliği (0 = geri alınacak kablo işlemi yok) */
  undoDepth: number;
  /** Yineleme yığını derinliği (0 = yinelenecek geri alınmış işlem yok) */
  redoDepth: number;
}

/* ---------------- ayarlar — kalıcılık ---------------- */

const AYAR_KEY = 'kka-ayarlar';

const DEFAULT_SETTINGS: SettingsShape = {
  sag: 100,
  cableType: 'normal',
  vurgula: true,
  sfx: { on: true, vol: 0.5 },
  theme: 'system',
  uiScale: 1,
  norm: 'IEC',
  hidePower: false,
  akimAnim: false,
};

/** Arayüz ölçeğini güvenli aralığa indirger (0.8..1.4, %5 adımlı) */
export function sanitizeUiScale(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
  const clamped = Math.min(1.4, Math.max(0.8, v));
  return Math.round(clamped * 20) / 20;
}

function sanitizeNorm(v: unknown): SchematicNorm {
  return v === 'ANSI' ? 'ANSI' : 'IEC';
}

/** Kayıtlı temayı geçerli anahtar kelimeye indirger; eski kayıtlar bozulmaz */
function sanitizeTheme(t: unknown): ThemePref {
  return t === 'light' || t === 'dark' || t === 'system' ? t : 'system';
}

export function applyTheme(corrected: 'dark' | 'light'): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = corrected;
    // Tarayıcı çerçevesi de temayı izlesin (R2 GLM #11 / DeepSeek #8)
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', corrected === 'light' ? '#fbfbfc' : '#0a0a0a');
  }
}

/** Eski 3 seçenekli kayıtları sürekli sarkmaya çevirir: düz→0, yumuşak→35, asılı→100 */
function legacySag(p: unknown): number {
  return p === 'düz' ? 0 : p === 'yumuşak' ? 35 : 100;
}

function loadAyar(): SettingsShape {
  try {
    const raw = localStorage.getItem(AYAR_KEY);
    const th = raw ? sanitizeTheme((JSON.parse(raw) as Partial<SettingsShape>).theme) : DEFAULT_SETTINGS.theme;
    applyTheme(resolveTheme(th));
    if (!raw) return { ...DEFAULT_SETTINGS };
    const j = JSON.parse(raw) as Partial<SettingsShape> & { pathStyle?: unknown };
    return {
      sag: typeof j.sag === 'number' && Number.isFinite(j.sag)
        ? Math.min(100, Math.max(0, j.sag))
        : legacySag(j.pathStyle),
      cableType: j.cableType === 'güç' ? 'güç' : 'normal',
      vurgula: j.vurgula !== false,
      sfx: { on: j.sfx?.on !== false, vol: typeof j.sfx?.vol === 'number' ? Math.min(1, Math.max(0, j.sfx.vol)) : 0.5 },
      theme: th,
      uiScale: sanitizeUiScale(j.uiScale),
      norm: sanitizeNorm(j.norm),
      hidePower: j.hidePower === true,
      akimAnim: j.akimAnim === true,
    };
  } catch {
    applyTheme(resolveTheme(DEFAULT_SETTINGS.theme));
    return { ...DEFAULT_SETTINGS };
  }
}

function saveAyar(s: SettingsShape): void {
  try {
    localStorage.setItem(AYAR_KEY, JSON.stringify(s));
  } catch { /* yoksay */ }
  applyTheme(resolveTheme(s.theme));
}

const listeners = new Set<() => void>();
let seq = 0;

/** benzersiz kablo id — yüklenen dokümanlardaki özel id'ler (ör. k1) ile
 *  çakışmasın: aynı id iki kabloda olursa seçim/silme ikisini birden tutar */
function nextCableId(): string {
  for (;;) {
    const id = `k${(++seq).toString(36)}`;
    if (!state.cables.some((c) => c.id === id)) return id;
  }
}

/* Geri alma yığını — kablo ekleme/silme/temizleme/yüklemeden önceki KABLO
   dilimini tutar. Yalnız belge değişimi (loadDoc/replaceDoc) ZR + motor tipi
   + temrin kimliğini de geri/yineletebilir; kablo düzenlemeleri bunlara hiç
   dokunmaz. Acil stop, kesici, paket, termik ve pano ayarları geri sarmaz
   (güvenlik: geri alma acil stopu bırakmaz; tema/ses tercihi de dönmez). */
const MAX_UNDO = 40;

interface BoardSnap {
  cables: Cable[];
  /** Yalnız belge değişimi taşır — üçlü birlikte geri/yinele; kablo işi dokunmaz */
  doc?: { zr: ZrConf; motorFaz: MotorFaz; presetId: string | null };
  /** Kablo işi snapshot'ı: anlık motor tipi — undo kabloyu geri alırken kullanıcının sonraki anahtar seçimini korur */
  motorFaz?: MotorFaz;
}

let undoStack: BoardSnap[] = [];
let redoStack: BoardSnap[] = [];

/** Anlık kablo dilimini yakalar; includeDoc ise ZR + motor tipi + temrin de eklenir */
function captureSnap(includeDoc = false): BoardSnap {
  return includeDoc
    ? { cables: state.cables.slice(), doc: { zr: { ...state.zr }, motorFaz: state.motorFaz, presetId: state.presetId } }
    : { cables: state.cables.slice(), motorFaz: state.motorFaz };
}

/** Snapshot'ı durum yamasına çevirir (sim motoru topoloji değişince yeniden başlar) */
function snapPatch(snap: BoardSnap): Partial<AppState> {
  return {
    cables: snap.cables,
    ...(snap.doc
      ? { zr: snap.doc.zr, motorFaz: snap.doc.motorFaz, presetId: snap.doc.presetId }
      : snap.motorFaz !== undefined
        ? { motorFaz: snap.motorFaz }
        : {}),
    pressed: { b1: false, b2: false, b3: false, b4: false },
    highlightDevice: null,
    selTerminal: null,
    selCable: null,
    carry: null,
    simEpoch: state.simEpoch + 1,
  };
}

function pushHistory(includeDoc = false): void {
  undoStack.push(captureSnap(includeDoc));
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  // Yeni bir eylem, yinelenebilir geçmişi geçersiz kılar
  redoStack = [];
}

/** Yinelenebilir geçmişi geçersiz kılar — geri alınmış bir işlemi izleyen
 *  yeni bir durum değişikliği (mod, şalter, termik, ZR) yinelemeyi düşürür */
function clearRedo(): void {
  redoStack = [];
}

/** Kayıt/preset şema doğrulaması — doğrulama onay SORUSUNDAN önce gelir (R2 DeepSeek #12) */
export function isDocShape(d: unknown): d is DocShape {
  if (!d || typeof d !== 'object') return false;
  const o = d as Partial<DocShape>;
  return (
    (o.v === 1 || o.v === 2) &&
    Array.isArray(o.cables) &&
    o.cables.every((c) => !!c && typeof c === 'object' && typeof (c as Cable).a === 'string' && typeof (c as Cable).b === 'string')
  );
}

/** v1 → v2 göçü: eski kayıtların davranışını korur.
 *  Eski buton: c1 ortak, c2 NO ortak, nc NC çıkışı, no NO çıkışı.
 *  Yeni buton: c1-c2 NC, nc-no NO. Belirsiz eski bağlantı yüklenmez. */
export function migrateDoc(doc: DocShape): DocShape | null {
  if (doc.v === 2) return doc;
  if (doc.v !== 1) return null;

  const cables: Cable[] = doc.cables.map((c) => ({ ...c }));
  const added: Cable[] = [];
  let seq = 0;
  const nextId = (): string => {
    for (;;) {
      const id = `mig${++seq}`;
      if (!cables.some((c) => c.id === id) && !added.some((c) => c.id === id)) return id;
    }
  };
  const hasWire = (a: string, b: string): boolean =>
    [...cables, ...added].some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));

  for (const b of ['b1', 'b2', 'b3', 'b4'] as const) {
    const used = new Set<string>();
    for (const c of cables) {
      for (const end of [c.a, c.b]) {
        const [dev, term, extra] = end.split('.');
        if (dev === b && term && !extra) used.add(term);
      }
    }
    const hasC1 = used.has('c1');
    const hasC2 = used.has('c2');
    const hasNc = used.has('nc');
    const hasNo = used.has('no');

    // Eski c1 NC ve NO beslemesiydi; c2 ikinci NO ucuydu. no bağlıysa c2
    // bir NO girişidir; no bağlı değilse basınca c1'i c2'ye bağlayan NO
    // çıkışıdır. İki besleme (c1 ve c2) NO'ya gidiyorsa ve dışarıda c1-c2
    // köprüsü yoksa uçların rolü belirsizdir → yükleme reddedilir.
    if (hasNo && hasC1 && hasC2 && !hasWire(`${b}.c1`, `${b}.c2`)) return null;

    const map: Record<string, string> = {};
    if (hasC2 && !hasNo) {
      // Basınca kapanan yol c1 → no → c2: c2 çıkış, c1 NO girişi olur.
      map.c2 = 'no';
      if (hasNc) map.nc = 'c2';
      if (hasC1) {
        if (hasNc) {
          const color = cables.find((c) => c.a === `${b}.c1` || c.b === `${b}.c1`)?.color ?? '#b71c1c';
          added.push({ id: nextId(), a: `${b}.c1`, b: `${b}.nc`, color });
        } else {
          map.c1 = 'nc';
        }
      }
    } else {
      if (hasNc) map.nc = 'c2';
      if (hasC2) map.c2 = 'nc';
      if (hasNo && hasC1 && !hasC2) {
        if (hasNc) {
          // NC ve NO aynı c1 beslemesini paylaşıyor: dış köprü ekle.
          const color = cables.find((c) => c.a === `${b}.c1` || c.b === `${b}.c1`)?.color ?? '#b71c1c';
          added.push({ id: nextId(), a: `${b}.c1`, b: `${b}.nc`, color });
        } else {
          map.c1 = 'nc';
        }
      }
    }
    if (Object.keys(map).length === 0) continue;
    for (const c of cables) {
      for (const key of ['a', 'b'] as const) {
        const parts = c[key].split('.');
        if (parts[0] === b && parts.length === 2 && map[parts[1]]) {
          c[key] = `${b}.${map[parts[1]]}`;
        }
      }
    }
  }

  // Eski pano içi R/S/T → e.m*.a beslemesini görünür kabloya çevir.
  const phases = [
    { src: 'sup.R', dst: 'e.m1.a', color: '#b71c1c', match: ['e.m1.', 'c1.m1.', 'sup.U'] },
    { src: 'sup.S', dst: 'e.m2.a', color: '#c9a227', match: ['e.m2.', 'c1.m2.', 'sup.V'] },
    { src: 'sup.T', dst: 'e.m3.a', color: '#1e56c9', match: ['e.m3.', 'c1.x1.', 'sup.W'] },
  ] as const;
  for (const p of phases) {
    const uses = cables.some((c) => [c.a, c.b].some((end) => p.match.some((m) => end.startsWith(m))));
    if (uses && !hasWire(p.src, p.dst)) {
      added.push({ id: nextId(), a: p.src, b: p.dst, color: p.color });
    }
  }

  return { ...doc, v: 2, cables: [...cables, ...added] };
}

let state: AppState = {
  mode: 'kablo',
  cableColor: '#ff3b30',
  settings: loadAyar(),
  cables: [],
  pressed: { b1: false, b2: false, b3: false, b4: false },
  breakers: { motor: true, control: true },
  paket: true,
  estop: false,
  termikArmed: true,
  zr: { delayMs: 3000, mode: 'düz' },
  motorFaz: 3,
  presetId: null,
  highlightDevice: null,
  selTerminal: null,
  selCable: null,
  carry: null,
  sim: null,
  currentView: false,
  simEpoch: 0,
  stallEpoch: 0,
  undoDepth: 0,
  redoDepth: 0,
};

function notify(): void { listeners.forEach((f) => f()); }

function patch(p: Partial<AppState>): void {
  state = { ...state, ...p };
  notify();
}

export function getState(): AppState {
  return state;
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function useStore(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/* ---------------- eylemler ---------------- */

export const A = {
  setMode(mode: Mode): void { patch({ mode, selCable: null, carry: null }); },

  setCableColor(cableColor: string): void { patch({ cableColor }); },

  setSettings(p: Partial<SettingsShape>): void {
    const settings = { ...state.settings, ...p };
    saveAyar(settings);
    patch({ settings });
  },

  setTheme(theme: ThemePref): void {
    A.setSettings({ theme });
  },

  /** System temasındayken düzen görünümü değişince yeniden çözer */
  refreshSystemTheme(): void {
    patch({ settings: { ...state.settings } });
  },

  /** Bir kablodan uzaklaştırmadan uç yakalamayı isteyeceğim; yoksa aynen */
  setCableType(cableType: CableType): void { A.setSettings({ cableType }); },

  clickTerminal(id: string, zincir = false): void {
    if (state.selTerminal === id) { patch({ selTerminal: null }); return; }
    if (!state.selTerminal) {
      patch({ selTerminal: id, selCable: null });
      return;
    }
    const kpcTipi = state.settings.cableType === 'güç' || undefined;
    const cable: Cable = {
      id: nextCableId(), a: state.selTerminal, b: id,
      color: state.cableColor, güç: kpcTipi,
    };
    // Shift ile çekim zinciri: ikinci uç yeni taslak başlangıcı olur
    pushHistory();
    patch({
      cables: [...state.cables, cable],
      presetId: null,
      selTerminal: zincir ? id : null,
      undoDepth: undoStack.length,
      redoDepth: redoStack.length,
    });
  },

  clickCable(id: string, pt?: { x: number; y: number }): void {
    // hareket modunda kablo tıkı = imlece en yakın ucu eline al (bağlantıyı bozmaz)
    if (state.mode === 'hareket' && !state.carry && pt) {
      A.pickCableEnd(id, pt);
      return;
    }
    // elde uç varken kablo tıkı bir şey yapmaz — bırakış yalnız soketledir
    if (state.mode === 'hareket' && state.carry) return;
    if (state.mode === 'sil') {
      A.delCable(id);
      return;
    }
    patch({ selCable: state.selCable === id ? null : id, selTerminal: null });
  },

  delCable(id: string): void {
    pushHistory();
    patch({ cables: state.cables.filter((c) => c.id !== id), presetId: null, selCable: null, undoDepth: undoStack.length, redoDepth: redoStack.length });
  },

  delSelected(): void {
    if (state.selCable) A.delCable(state.selCable);
  },

  /** Son pano işlemini geri al — kablo işi yalnız kabloyu, belge kurulumu doc üçlüsünü de döndürür */
  undo(): void {
    const snap = undoStack.pop();
    if (!snap) return;
    // Geri alınan anlık görüntü, yineleme yığınına yazılır (doc varsa doc'la)
    redoStack.push(captureSnap(!!snap.doc));
    if (redoStack.length > MAX_UNDO) redoStack.shift();
    patch({
      ...snapPatch(snap),
      undoDepth: undoStack.length,
      redoDepth: redoStack.length,
    });
  },

  /** Geri alınmış son işlemi yinele — kablo işi yalnız kabloyu, belge kurulumu doc üçlüsünü de getirir */
  redo(): void {
    const snap = redoStack.pop();
    if (!snap) return;
    undoStack.push(captureSnap(!!snap.doc));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    patch({
      ...snapPatch(snap),
      undoDepth: undoStack.length,
      redoDepth: redoStack.length,
    });
  },

  cancelSel(): void { patch({ selTerminal: null, selCable: null, carry: null }); },

  clearWires(): void {
    pushHistory();
    patch({ cables: [], presetId: null, selTerminal: null, selCable: null, carry: null, simEpoch: state.simEpoch + 1, undoDepth: undoStack.length, redoDepth: redoStack.length });
  },

  /* ---- paket şalter (ana 0/1 seçici) + acil stop ---- */

  setPaket(paket: boolean): void { patch({ paket }); },

  /** Acil stop basılıyken TÜM besleme kaynakları kesilir; taşınan uç da geri konur */
  setEstop(estop: boolean): void {
    patch(estop ? { estop: true, carry: null, selTerminal: null } : { estop: false });
  },

  /* ---- hareket modu: uç taşıma ----
     Sokete tık → o sokete bağlı EN SON konmuş kablonun ucunu alır.
     Kabloya tık → imlece en yakın uç taşınır. Bırakış bağlantıyı
     gerçekten değiştirirse TEK geri alınabilir adım yazılır. */

  /** Soket tıklarını moduna göre yönlendirir (kablo çekme / taşıma) */
  socketTap(id: string, zincir = false): void {
    if (state.mode === 'hareket') {
      if (state.carry) A.dropCarry(id);
      else A.pickFromSocket(id);
      return;
    }
    A.clickTerminal(id, zincir);
  },

  pickFromSocket(socketId: string): void {
    for (let i = state.cables.length - 1; i >= 0; i--) {
      const c = state.cables[i];
      if (c.a === socketId || c.b === socketId) {
        patch({
          carry: { cableId: c.id, end: c.a === socketId ? 'a' : 'b', from: socketId },
          selCable: c.id,
          selTerminal: null,
        });
        return;
      }
    }
  },

  pickCableEnd(cableId: string, pt: { x: number; y: number }): void {
    const c = state.cables.find((k) => k.id === cableId);
    if (!c) return;
    const pa = socketPos(c.a), pb = socketPos(c.b);
    const end = Math.hypot(pt.x - pa.x, pt.y - pa.y) <= Math.hypot(pt.x - pb.x, pt.y - pb.y) ? 'a' : 'b';
    patch({
      carry: { cableId, end, from: end === 'a' ? c.a : c.b },
      selCable: cableId,
      selTerminal: null,
    });
  },

  dropCarry(target: string | null): void {
    const carry = state.carry;
    if (!carry) return;
    const c = state.cables.find((k) => k.id === carry.cableId);
    if (!c) { patch({ carry: null }); return; }
    const other = carry.end === 'a' ? c.b : c.a;
    // boş zemin / aynı soket / kendi diğer ucu → iptal: bağlantı değişmedi, geçmiş yazılmaz
    if (!target || target === carry.from || target === other) {
      patch({ carry: null });
      return;
    }
    pushHistory();
    patch({
      cables: state.cables.map((k) => (k.id === carry.cableId
        ? (carry.end === 'a' ? { ...k, a: target } : { ...k, b: target })
        : k)),
      presetId: null,
      carry: null,
      selTerminal: null,
      selCable: null,
      undoDepth: undoStack.length,
      redoDepth: redoStack.length,
    });
  },

  pressButton(id: 'b1' | 'b2' | 'b3' | 'b4'): void {
    if (state.pressed[id]) return;
    patch({ pressed: { ...state.pressed, [id]: true } });
  },

  releaseButton(id: 'b1' | 'b2' | 'b3' | 'b4'): void {
    if (!state.pressed[id]) return;
    patch({ pressed: { ...state.pressed, [id]: false } });
  },

  toggleBreaker(k: keyof BreakerState): void {
    patch({ breakers: { ...state.breakers, [k]: !state.breakers[k] } });
  },

  // Termik sıfırlama: bobin/ZR durumuna DOKUNMAZ (fizikte termik reseti ZR'yi
  // etkilemez); yalnız uğuldama sayacına yeni pencere açar (stallEpoch).
  termikArm(): void { patch({ termikArmed: true, stallEpoch: state.stallEpoch + 1 }); },
  termikTrip(): void { patch({ termikArmed: false }); },

  setZr(zr: Partial<ZrConf>): void {
    patch({ zr: { ...state.zr, ...zr } });
  },

  /** Motor tipi anahtarı (sol panel) — sim her karede st.motorFaz okur */
  setMotorFaz(motorFaz: MotorFaz): void {
    if (state.motorFaz === motorFaz) return;
    patch({ motorFaz });
  },

  /** Sol çizimdeki cihaz üzerine gelince pano cihazı + giriş/çıkış kablolarını vurgula */
  setHighlightDevice(dev: string | null): void {
    if (state.highlightDevice === dev) return;
    patch({ highlightDevice: dev });
  },

  setSim(sim: SimOutput): void { patch({ sim }); },

  setCurrentView(v: boolean): void { patch({ currentView: v }); },

  /** Kayıt yüklemesi — mevcut pano dilimi geri alınabilir yığına yazılır; gerçekten yüklediyse true */
  loadDoc(doc: DocShape | null): boolean {
    const migrated = doc ? migrateDoc(doc) : null;
    if (!migrated) return false;
    pushHistory(true);
    this.applyDoc(migrated);
    return true;
  },

  /** Preset kurulumu — TEK geri alınabilir adım: bir snapshot, tek patch.
      (R3 Nemotron'ın "çift undo girdisi" bulgusu kaynakta yanlıştı — pushHistory
      bir kez alınıyor; çift applyDoc patch'i artıklardı, kaldırıldı) */
  replaceDoc(doc: DocShape | null): void {
    const migrated = doc ? migrateDoc(doc) : null;
    if (!migrated) return;
    pushHistory(true);
    this.applyDoc(migrated);
  },

  /** loadDoc iç skeci — snapshot zaten alınmış olmalı */
  applyDoc(doc: DocShape): void {
    if (doc.v !== 2) return;
    // Doğrudan çağrı (window.__kka) da dahil: yeni pano eski yinelemeyi düşürür
    clearRedo();
    const ayar: Partial<SettingsShape> = doc.ayar ?? {};
    // Güven küresi: bilinmeyen/arsız değerleri varsayılana geri döndür — aksi
    // durumda bir radyo grubunda hiçbir öge gezinti taşıyamaz (R3 DeepSeek #9)
    const sfxAyar = ayar.sfx;
    const safeSettings: SettingsShape = {
      sag: typeof ayar.sag === 'number' && Number.isFinite(ayar.sag)
        ? Math.min(100, Math.max(0, ayar.sag))
        : legacySag((ayar as { pathStyle?: unknown }).pathStyle),
      cableType: ayar.cableType === 'güç' ? 'güç' : 'normal',
      vurgula: typeof ayar.vurgula === 'boolean' ? ayar.vurgula : state.settings.vurgula,
      sfx: {
        on: sfxAyar && typeof sfxAyar.on === 'boolean' ? sfxAyar.on : state.settings.sfx.on,
        vol: sfxAyar && typeof sfxAyar.vol === 'number'
          ? Math.min(1, Math.max(0, sfxAyar.vol))
          : state.settings.sfx.vol,
      },
      theme: ayar.theme === 'dark' || ayar.theme === 'light' || ayar.theme === 'system'
        ? ayar.theme
        : state.settings.theme,
      uiScale: typeof ayar.uiScale === 'number' ? sanitizeUiScale(ayar.uiScale) : state.settings.uiScale,
      norm: sanitizeNorm(ayar.norm ?? state.settings.norm),
      hidePower: typeof ayar.hidePower === 'boolean' ? ayar.hidePower : state.settings.hidePower,
      akimAnim: typeof ayar.akimAnim === 'boolean' ? ayar.akimAnim : state.settings.akimAnim,
    };
    patch({
      cables: (doc.cables ?? []).filter((c) => c && c.a && c.b),
      pressed: { b1: false, b2: false, b3: false, b4: false },
      breakers: { motor: doc.breakers?.motor ?? true, control: doc.breakers?.control ?? true },
      paket: doc.paket ?? true,
      estop: doc.estop ?? false,
      carry: null,
      zr: {
        delayMs: typeof doc.zr?.delayMs === 'number' && doc.zr.delayMs >= 200 && doc.zr.delayMs <= 15000
          ? doc.zr.delayMs
          : 3000,
        mode: doc.zr?.mode === 'ters' ? 'ters' : 'düz',
      },
      termikArmed: doc.termikArmed ?? true,
      motorFaz: doc.motorFaz === 1 ? 1 : 3,
      presetId: typeof doc.presetId === 'string' ? doc.presetId : null,
      highlightDevice: null,
      settings: safeSettings,
      selTerminal: null,
      selCable: null,
      mode: 'kablo',
      simEpoch: state.simEpoch + 1,
      undoDepth: undoStack.length,
      redoDepth: redoStack.length,
    });
    saveAyar(state.settings);
  },

  exportDoc(name?: string, description?: string): DocShape {
    return {
      v: 2,
      cables: state.cables,
      breakers: state.breakers,
      paket: state.paket,
      estop: state.estop,
      zr: state.zr,
      termikArmed: state.termikArmed,
      motorFaz: state.motorFaz,
      presetId: state.presetId,
      ayar: state.settings,
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
    };
  },
};

// hata ayıklama köprüsü (geliştirme)
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__kka = { A, getState };
}
