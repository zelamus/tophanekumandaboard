// Canlı devre şeması türetme — kablolardan (VE pano içi F3 kenarlarından)
// IEC/ANSI şema modeli çıkarır. Hiçbir hazır devre bilgisi (preset id vb.)
// kullanılmaz: kablo eklenip çıkarılınca model anında değişir.
//
// Semboller ve isimlendirme: MEB "Kumanda ve Kontrol Atölyesi 10"
//   Görsel 1.32 (s.37–39) sembol tablosu, Tablo 1.9 (s.41) isimlendirme,
//   §1.3 çizim kuralları (s.41–42), Görsel 1.42/1.44 (IEC) + 1.43/1.45 (ANSI).

export interface WireLike { a: string; b: string; color?: string }

export type ElKind =
  | 'fuseControl' | 'fusePower'
  | 'thermalNC'
  | 'buttonNC' | 'buttonNO'
  | 'coil'
  | 'contactNO' | 'contactNC'
  | 'timerNO' | 'timerNC'
  | 'lamp' | 'heater' | 'powerPole'
  | 'winding' | 'capacitor' | 'saContact';

export interface SchEl {
  kind: ElKind;
  /** cihaz: c1..c4, d1, d2, b1..b4, e, ext */
  device: string;
  /** benzersiz anahtar: c1.x3, b2.no, e.tc, ext.fazR ... */
  key: string;
  t1: string;
  t2: string;
  refIec: string;
  refAnsi: string;
  /** IEC uç numaraları (üst-alt): '13-14', 'A1-A2', '95-96' ... */
  numIec?: string;
  /** lamba rengi (tr): kırmızı | yeşil | sarı */
  color?: string;
  /** zaman kontağı etiketi (ANSI): TO | TC */
  timerTag?: 'TO' | 'TC';
  /** pano içi sanal eleman (F1 kumanda kesicisi, F3 motor kesici kutupları) */
  virtual?: boolean;
}

export interface Parallel {
  /** branch.els içindeki atlanan eleman aralığı [from..to] (dahili) */
  from: number;
  to: number;
  els: SchEl[];
}

export interface Branch {
  els: SchEl[];
  /** Kolonun ana kolun kaçıncı elemanından sonra bağlandığı (0 = faz hattı) */
  tapAfter: number;
  parallels: Parallel[];
  isMain: boolean;
}

export interface PowerCol {
  phase: 'R' | 'S' | 'T' | '';
  motorTerm: 'U' | 'V' | 'W';
  els: SchEl[];
  direct: boolean;
  unresolved: boolean;
}

export interface PowerGroup {
  contactor: string;
  refIec: string;
  refAnsi: string;
  kind: 'forward' | 'reverse' | 'direct';
  cols: PowerCol[];
}

export interface Schematic {
  controlPhaseTerm: string | null;
  controlNeutralTerm: string | null;
  branches: Branch[];
  power: PowerCol[];
  /** Kontaktör başına güç kolları (ileri/geri, tek/çok kontaktör). */
  powerGroups?: PowerGroup[];
  motor: boolean;
  unresolved: SchEl[];
  elementCount: number;
  /** Ana kol düğüm netleri (ANSI tap yerleşimi için). */
  mainNets?: string[];
  /** Tek fazlı motor bağlantısı (sup.W → sup.Mp ortak dönüş) kablodan türetildi. */
  singlePhase: boolean;
  /** Zaman rölesi (ZR) gecikme kipi; çizim on/off gecikme sembolünü seçer. */
  zrMode: 'düz' | 'ters';
  /** Tek fazlı motor sargı elemanları (SchematicDrawing.tsx bekler). */
  aux?: { winding?: SchEl; capacitor?: SchEl; saContact?: SchEl };
}

/* ---------------- yardımcılar ---------------- */

const cabledPhase = (w: WireLike[]) => {
  const s = new Set<string>();
  for (const x of w) { s.add(x.a); s.add(x.b); }
  return s;
};

class UnionFind {
  private p = new Map<string, string>();
  private root(x: string): string {
    let r = x;
    while ((this.p.get(r) ?? r) !== r) r = this.p.get(r) as string;
    let c = x;
    while ((this.p.get(c) ?? c) !== r) { const n = this.p.get(c) as string; this.p.set(c, r); c = n; }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.root(a), rb = this.root(b);
    if (ra !== rb) this.p.set(ra, rb);
  }
  net(t: string): string { return this.root(t); }
}

/* ---------------- eleman kataloğu ---------------- */

function catalogue(cabled: Set<string>, zrMode: 'düz' | 'ters'): SchEl[] {
  const els: SchEl[] = [];
  const both = (a: string, b: string) => cabled.has(a) && cabled.has(b);
  const add = (e: SchEl) => els.push(e);

  // kontaktörler c1..c4 — IEC K1..K4, ANSI M (Tablo 1.9; Görsel 1.42/1.44)
  for (let n = 1; n <= 4; n++) {
    const c = `c${n}`;
    if (both(`${c}.a1`, `${c}.a2`))
      add({ kind: 'coil', device: c, key: `${c}.coil`, t1: `${c}.a1`, t2: `${c}.a2`, refIec: `K${n}`, refAnsi: 'M', numIec: 'A1-A2' });
    // Pano sözleşmesi (geometry.ts): güç yolu kontaktör ALT ÜÇ NO x1/x2/x3;
    // üst m1/m2 NO'lar kumandada (mühürleme/lamba) kullanılır.
    const poles: [string, string][] = [['x1', '1-2'], ['x2', '3-4'], ['x3', '5-6']];
    for (const [p, num] of poles)
      if (both(`${c}.${p}.a`, `${c}.${p}.b`))
        add({ kind: 'powerPole', device: c, key: `${c}.${p}`, t1: `${c}.${p}.a`, t2: `${c}.${p}.b`, refIec: `K${n}`, refAnsi: 'M', numIec: num });
    // Kitaptaki numaralandırma kablolu kullanıma göre: tek NO yardımcı
    // 13-14, ikincisi 43-44 (TEMRİN 5'te H2 = 13-14).
    const auxNO: [string, string][] = [['m1', '13-14'], ['m2', '43-44']];
    const wiredAux = auxNO.filter(([p]) => both(`${c}.${p}.a`, `${c}.${p}.b`));
    for (let ai = 0; ai < wiredAux.length; ai++) {
      const [p] = wiredAux[ai];
      const num = ai === 0 ? '13-14' : '43-44';
      add({ kind: 'contactNO', device: c, key: `${c}.${p}`, t1: `${c}.${p}.a`, t2: `${c}.${p}.b`, refIec: `K${n}`, refAnsi: 'M', numIec: num });
    }
    const ncAux: [string, string][] = [['k1', '21-22'], ['k2', '31-32']];
    for (const [p, num] of ncAux)
      if (both(`${c}.${p}.a`, `${c}.${p}.b`))
        add({ kind: 'contactNC', device: c, key: `${c}.${p}`, t1: `${c}.${p}.a`, t2: `${c}.${p}.b`, refIec: `K${n}`, refAnsi: 'M', numIec: num });
    void 0;
  }

  // d1 takma röle — IEC yardımcı kontaktör K5, ANSI A (Tablo 1.9 satır 2)
  if (both('d1.a1', 'd1.a2'))
    add({ kind: 'coil', device: 'd1', key: 'd1.coil', t1: 'd1.a1', t2: 'd1.a2', refIec: 'K5', refAnsi: 'A', numIec: 'A1-A2' });
  if (both('d1.com', 'd1.nc'))
    add({ kind: 'contactNC', device: 'd1', key: 'd1.nc', t1: 'd1.com', t2: 'd1.nc', refIec: 'K5', refAnsi: 'A', numIec: '11-12' });
  if (both('d1.com', 'd1.no'))
    add({ kind: 'contactNO', device: 'd1', key: 'd1.no', t1: 'd1.com', t2: 'd1.no', refIec: 'K5', refAnsi: 'A', numIec: '13-14' });

  // d2 zaman rölesi ZR — IEC TR, ANSI TR (Görsel 1.32)
  if (both('d2.a1', 'd2.a2'))
    add({ kind: 'coil', device: 'd2', key: 'd2.coil', t1: 'd2.a1', t2: 'd2.a2', refIec: 'TR', refAnsi: 'TR', numIec: 'A1-A2' });
  const tNormal: 'TO' | 'TC' = zrMode === 'düz' ? 'TO' : 'TC'; // NC kontağı etiketi
  const tDelay: 'TO' | 'TC' = zrMode === 'düz' ? 'TC' : 'TO';  // NO kontağı etiketi
  const timerPairs: [string, string, string, ElKind, string][] = [
    ['timerNO', 'd2.no.a', 'd2.no.b', 'timerNO', '13-14'],
    ['d2.c1', 'd2.c1.com', 'd2.c1.nc', 'timerNC', '11-12'],
    ['d2.c1n', 'd2.c1.com', 'd2.c1.no', 'timerNO', '13-14'],
    ['d2.c2', 'd2.c2.com', 'd2.c2.nc', 'timerNC', '11-12'],
    ['d2.c2n', 'd2.c2.com', 'd2.c2.no', 'timerNO', '13-14'],
  ];
  for (const [key, t1, t2, kind, num] of timerPairs)
    if (both(t1, t2))
      add({ kind, device: 'd2', key, t1, t2, refIec: 'TR', refAnsi: 'TR', numIec: num, timerTag: kind === 'timerNC' ? tNormal : tDelay });

  // butonlar b1..b4 — IEC S0..S3 (NC 1-2, NO 3-4), ANSI b1..b4.
  // Kataloğa yalnız simülatörün gerçek iki çifti girer (useSim.ts: c1↔c2 NC,
  // nc↔no NO). Çapraz uçlar (c1↔no vb.) simülatörde kapalı değildir; şemada
  // da yol olamazlar. Kablo stili hangi uca bağlanırsa bağlansın çift sabittir.
  for (let n = 1; n <= 4; n++) {
    const b = `b${n}`;
    const refIec = `S${n - 1}`;
    if (both(`${b}.c1`, `${b}.c2`))
      add({ kind: 'buttonNC', device: b, key: `${b}.nc`, t1: `${b}.c1`, t2: `${b}.c2`, refIec, refAnsi: b, numIec: '1-2' });
    if (both(`${b}.nc`, `${b}.no`))
      add({ kind: 'buttonNO', device: b, key: `${b}.no`, t1: `${b}.nc`, t2: `${b}.no`, refIec, refAnsi: b, numIec: '3-4' });
  }

  // termik röle e — yardımcı kontak 95-96 NC (IEC F4 / ANSI OL), ana kutuplar
  if (both('e.tc.a', 'e.tc.b'))
    add({ kind: 'thermalNC', device: 'e', key: 'e.tc', t1: 'e.tc.a', t2: 'e.tc.b', refIec: 'F4', refAnsi: 'OL', numIec: '95-96' });
  if (both('e.tn.a', 'e.tn.b'))
    add({ kind: 'thermalNC', device: 'e', key: 'e.tn', t1: 'e.tn.a', t2: 'e.tn.b', refIec: 'F4', refAnsi: 'OL' });
  for (const m of ['m1', 'm2', 'm3'])
    if (cabled.has(`e.${m}.a`) || cabled.has(`e.${m}.b`))
      add({ kind: 'heater', device: 'e', key: `e.${m}`, t1: `e.${m}.a`, t2: `e.${m}.b`, refIec: 'F4', refAnsi: 'OL' });

  // harici sinyal lambaları — IEC H1 kırmızı / H2 yeşil / H3 sarı; ANSI K / Y / S
  const lamps: [string, string, string, string][] = [
    ['ext.fazR', 'kırmızı', 'H1', 'K'],
    ['ext.fazG', 'yeşil', 'H2', 'Y'],
    ['ext.fazY', 'sarı', 'H3', 'S'],
  ];
  for (const [faz, color, refIec, refAnsi] of lamps)
    if (cabled.has(faz))
      add({ kind: 'lamp', device: 'ext', key: faz, t1: faz, t2: 'ext.gnd', refIec, refAnsi, numIec: 'x1-x2', color });

  // F3 motor kesicisi kutupları artık katalogda YOK: R/S/T → e.m*.a hattı
  // öğrenci kablosudur ve simülatör de köprülemez (useSim.ts). Sanal kenar
  // eklemek, bağlanmamış kaynak ucunu beslenmiş gibi gösterirdi. F3 glifi
  // güç türetiminde kolon başına yalnızca bağlanmış kaynakta çizilir.

  return els;
}

/* ---------------- yol bulma (Dijkstra-benzeri gevşetme) ---------------- */

interface PathState { els: SchEl[]; cost: number; hasCoil: boolean; tapAfter: number }

const elCost = (e: SchEl) =>
  e.kind === 'lamp' ? 5
  : e.kind.startsWith('contact') || e.kind.startsWith('timer') ? 3
  : e.kind === 'buttonNO' || e.kind === 'buttonNC' || e.kind === 'thermalNC' ? 1.5
  : e.kind === 'coil' ? 0
  : 1;

const endsCoil = (a: PathState) => a.els.length > 0 && a.els[a.els.length - 1].kind === 'coil';

const better = (a: PathState, b: PathState) => {
  // ana kol: bobinle BITEN yol (kitap: faz → ... → bobin → N);
  // sonra bobinli yol; sonra en çok eleman; sonra en düşük maliyet.
  const ka = [endsCoil(a) ? 0 : 1, a.hasCoil ? 0 : 1, -a.els.length, a.cost, a.tapAfter];
  const kb = [endsCoil(b) ? 0 : 1, b.hasCoil ? 0 : 1, -b.els.length, b.cost, b.tapAfter];
  for (let i = 0; i < 5; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i];
  return false;
};

const seriesRank = (e: SchEl) =>
  e.kind === 'fuseControl' ? 0
  : e.kind === 'thermalNC' ? 1
  : e.kind === 'buttonNC' ? 2
  : e.kind === 'buttonNO' ? 3
  : e.kind.startsWith('timer') ? 3.5
  : e.kind.startsWith('contact') ? 4
  : e.kind === 'coil' ? 6
  : e.kind === 'lamp' ? 7
  : 5;

// Karşılıklı dışlama: aynı cihazın aynı ortak ucu paylaşan yardımcı kontakları
// (ör. c1.k1 NC ile c1.x2 NO) aynı yolda olamaz. Yılan yolu kombinasyonlarını eler.
const conflict = (a: SchEl, b: SchEl) => {
  if (a.device !== b.device || a.key === b.key) return a.key === b.key && a.device === b.device;
  const share = a.t1 === b.t1 || a.t1 === b.t2 || a.t2 === b.t1 || a.t2 === b.t2;
  if (!share) return false;
  const c = (e: SchEl) => e.kind.startsWith('contact') || e.kind.startsWith('timer') || e.kind.startsWith('button');
  return c(a) && c(b);
};

/** Kaynak kümelerinden hedef nete en iyi yolu bulur (eleman tekrarı yok). */
function bestPath(
  adj: Map<string, { el: SchEl; to: string }[]>,
  sources: { net: string; tapAfter: number }[],
  target: string,
  blockedNets: Set<string>,
  netOf: (t: string) => string = (t) => t,
): PathState | null {
  const best = new Map<string, PathState>();
  for (const s of sources) {
    const cur = best.get(s.net);
    const cand: PathState = { els: [], cost: 0, hasCoil: false, tapAfter: s.tapAfter };
    if (!cur || better(cand, cur)) best.set(s.net, cand);
  }
  for (let round = 0; round < 60; round++) {
    let changed = false;
    for (const [net, st] of [...best.entries()]) {
      // Hedef terminal durumdur: Mp'a ulaşan yol genişletilmez. Aksi halde
      // yol bobinlere sızıp Mp ötesinde devam ederdi (CR minor bulgu).
      if (net === target) continue;
      for (const { el, to } of adj.get(net) ?? []) {
        if (st.els.some((x) => x.key === el.key)) continue;
        if (st.els.some((x) => conflict(x, el))) continue;
        // hedef dışında tekrar ziyaret: yılan yolu (N'e gidip L'e dönme) yasağı
        if (to !== target && st.els.some((x) => netOf(x.t1) === to || netOf(x.t2) === to)) continue;
        if (blockedNets.has(to) && to !== target) continue;
        const cand: PathState = {
          els: [...st.els, el],
          cost: st.cost + elCost(el),
          hasCoil: st.hasCoil || el.kind === 'coil',
          tapAfter: st.tapAfter,
        };
        const cur = best.get(to);
        if (!cur || better(cand, cur)) { best.set(to, cand); changed = true; }
      }
    }
    if (!changed) break;
  }
  return best.get(target) ?? null;
}

/* ---------------- türetme ---------------- */

export function deriveSchematic(wires: WireLike[], opts?: { zrMode?: 'düz' | 'ters' }): Schematic {
  const cabled = cabledPhase(wires);
  const uf = new UnionFind();
  for (const w of wires) uf.union(w.a, w.b);
  const net = (t: string) => uf.net(t);

  const zrMode = opts?.zrMode ?? 'düz';
  const cat = catalogue(cabled, zrMode);
  const used = new Set<string>();
  const markUsed = (els: SchEl[]) => els.forEach((e) => used.add(e.key));

  const isControl = (e: SchEl) =>
    e.kind !== 'heater' && e.kind !== 'fusePower' &&
    e.kind !== 'winding' && e.kind !== 'capacitor' && e.kind !== 'saContact';
  const isPower = (e: SchEl) => e.kind === 'powerPole' || e.kind === 'heater';

  const buildAdj = (filter: (e: SchEl) => boolean) => {
    const adj = new Map<string, { el: SchEl; to: string }[]>();
    for (const e of cat) {
      if (!filter(e) || used.has(e.key)) continue;
      const n1 = net(e.t1), n2 = net(e.t2);
      if (n1 === n2) continue;
      if (!adj.has(n1)) adj.set(n1, []);
      if (!adj.has(n2)) adj.set(n2, []);
      adj.get(n1)!.push({ el: e, to: n2 });
      adj.get(n2)!.push({ el: e, to: n1 });
    }
    return adj;
  };

  /* --- güç tarafı (ÖNCE: kontrol kutbu kumandada kullanıldı mı belli olsun) --- */
  const power: PowerCol[] = [];
  const powerGroups: PowerGroup[] = [];
  const phaseOf: Record<string, PowerCol['phase']> = { 'sup.R': 'R', 'sup.S': 'S', 'sup.T': 'T' };
  const phaseTerms = ['sup.R', 'sup.S', 'sup.T'] as const;
  const powerKeys = new Set<string>();
  // Tek fazlı motor (TEMRİN 19/20): ortak nötr dönüşü sup.W → sup.Mp.
  const singlePhase = cabled.has('sup.W') && net('sup.W') === net('sup.Mp');
  const motorTerms: ('U' | 'V' | 'W')[] = singlePhase ? ['U', 'V'] : ['U', 'V', 'W'];

  // Güç bağıntısı: termik ısıtıcılar + kontaktör ana kutupları.
  const powerAdj = buildAdj(isPower);

  // Motor uçları yol sonudur: bu netlerden öteye geçilmez (yılan yol olmaz).
  const targetOfNet = new Map<string, 'U' | 'V' | 'W'>();
  const terminalNets = new Set<string>();
  for (const mt of ['U', 'V', 'W'] as const) {
    if (!cabled.has(`sup.${mt}`)) continue;
    const n = net(`sup.${mt}`);
    terminalNets.add(n);
    if (motorTerms.includes(mt) && !targetOfNet.has(n)) targetOfNet.set(n, mt);
  }

  // Kaynak fazdan motor ucuna tüm basit yollar; yol başına tek kontaktör.
  type RawPath = { term: 'U' | 'V' | 'W'; phase: PowerCol['phase']; els: SchEl[] };
  const rawPaths: RawPath[] = [];
  for (const sTerm of phaseTerms) {
    if (!cabled.has(sTerm)) continue;
    const start = net(sTerm);
    const stack: { net: string; els: SchEl[]; visited: Set<string> }[] = [
      { net: start, els: [], visited: new Set([start]) },
    ];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      const hit = targetOfNet.get(cur.net);
      if (hit) {
        rawPaths.push({ term: hit, phase: phaseOf[sTerm], els: cur.els });
        continue;
      }
      for (const edge of powerAdj.get(cur.net) ?? []) {
        if (cur.els.some((e) => e.key === edge.el.key)) continue;
        if (cur.visited.has(edge.to)) continue;
        const nextEls = [...cur.els, edge.el];
        if (terminalNets.has(edge.to)) {
          const t = targetOfNet.get(edge.to);
          if (t) rawPaths.push({ term: t, phase: phaseOf[sTerm], els: nextEls });
          continue;
        }
        const devs = new Set(nextEls.filter((e) => e.kind === 'powerPole').map((e) => e.device));
        if (devs.size > 1) continue;
        const vis = new Set(cur.visited);
        vis.add(edge.to);
        stack.push({ net: edge.to, els: nextEls, visited: vis });
      }
    }
  }

  // Tek fazlı motor iç modeli: ana sargı U, yardımcı sargı V + C + SA.
  const singlePhaseMotor = singlePhase && rawPaths.some((p) => p.term === 'U' || p.term === 'V');
  let aux: Schematic['aux'] | undefined;
  const windMain: SchEl | null = singlePhaseMotor
    ? { kind: 'winding', device: 'motor', key: 'motor.windU', t1: 'sup.U', t2: '', refIec: 'Ana Sargı', refAnsi: 'Ana Sargı', numIec: 'U' }
    : null;
  const windAux: SchEl | null = singlePhaseMotor
    ? { kind: 'winding', device: 'motor', key: 'motor.windV', t1: 'sup.V', t2: '', refIec: 'Yardımcı Sargı', refAnsi: 'Yardımcı Sargı', numIec: 'V' }
    : null;
  const capEl: SchEl | null = singlePhaseMotor
    ? { kind: 'capacitor', device: 'motor', key: 'motor.cap', t1: '', t2: '', refIec: 'C1-C2', refAnsi: 'C1-C2', numIec: 'C1-C2' }
    : null;
  const saEl: SchEl | null = singlePhaseMotor
    ? { kind: 'saContact', device: 'motor', key: 'motor.sa', t1: '', t2: '', refIec: 'SA', refAnsi: 'SA', numIec: 'SA' }
    : null;
  if (windMain && windAux && capEl && saEl) {
    cat.push(windMain, windAux, capEl, saEl);
    aux = { winding: windMain, capacitor: capEl, saContact: saEl };
  }

  // Yolları kontaktöre göre grupla; aynı kontaktör + aynı motor ucunda kısa yol kalır.
  const rawGroups = new Map<string, Map<'U' | 'V' | 'W', RawPath>>();
  for (const p of rawPaths) {
    const dev = p.els.find((e) => e.kind === 'powerPole')?.device ?? '';
    if (!rawGroups.has(dev)) rawGroups.set(dev, new Map());
    const cols = rawGroups.get(dev)!;
    const prev = cols.get(p.term);
    if (!prev || p.els.length < prev.els.length) cols.set(p.term, p);
  }
  const entries = [...rawGroups.entries()].filter(([, cols]) => cols.size > 0);
  const numericDev = (dev: string) => {
    const m = /^c(\d+)$/.exec(dev);
    return m ? Number(m[1]) : 99;
  };
  // Üç fazlı geri yönde K1 düz (U←R, W←T), K2 ters (U←T, W←R): düz önce.
  const fwdRank = (cols: Map<'U' | 'V' | 'W', RawPath>) => {
    if (singlePhase) return 0;
    const up = cols.get('U')?.phase;
    const wp = cols.get('W')?.phase;
    return up === 'R' && wp !== 'R' ? 0 : 1;
  };
  entries.sort((a, b) => fwdRank(a[1]) - fwdRank(b[1]) || numericDev(a[0]) - numericDev(b[0]));

  const fusePowerEl = (term: string, gi: number): SchEl => ({
    kind: 'fusePower',
    device: 'F3',
    key: entries.length > 1 ? `F3.${gi}.${term}` : `F3.${term}`,
    t1: '',
    t2: '',
    refIec: 'F3',
    refAnsi: 'e2',
    numIec: '1-2',
    virtual: true,
  });

  let singlePhaseFuseAssigned = false;
  let singlePhaseHeaterKept = false;
  for (let gi = 0; gi < entries.length; gi++) {
    const [dev, colMap] = entries[gi];
    const cols: PowerCol[] = [];
    const pushSinglePhaseFuse = (els: SchEl[], term: string, rp: RawPath) => {
      if (singlePhaseFuseAssigned || !cabled.has(`sup.${rp.phase}`)) return;
      els.unshift(fusePowerEl(term, gi));
      singlePhaseFuseAssigned = true;
    };
    for (const term of motorTerms) {
      const rp = colMap.get(term);
      if (!rp) continue;
      const pole = rp.els.find((e) => e.kind === 'powerPole');
      let els: SchEl[];
      if (singlePhaseMotor) {
        // Tek fazlı motor: sanal F3/F2 sigortası yalnız ilk besleme kolu için
        // eklenir; çizim tüm kutupları tek sigortadan besler (TEMRİN 19/20).
        if (gi === 0 && term === 'U') {
          els = [...rp.els];
          pushSinglePhaseFuse(els, term, rp);
          if (windMain) els.push(windMain);
        } else if (gi === 0 && term === 'V' && entries.length === 1) {
          // Tek fazlı sürekli (TEMRİN 19): tek sigorta düğümünden tap; V kolu
          // yalnız kutup + yardımcı sargı / kondansatör / santrifüj anahtar.
          els = pole ? [pole] : [];
          if (windAux) els.push(windAux);
          if (capEl) els.push(capEl);
          if (saEl) els.push(saEl);
        } else if (gi === 0 && term === 'V') {
          els = [...rp.els];
          pushSinglePhaseFuse(els, term, rp);
          if (windAux) els.push(windAux);
          if (capEl) els.push(capEl);
          if (saEl) els.push(saEl);
        } else {
          els = [...rp.els];
          pushSinglePhaseFuse(els, term, rp);
        }
      } else {
        els = [...rp.els];
        if (cabled.has(`sup.${rp.phase}`)) els.unshift(fusePowerEl(term, gi));
      }
      // Tek fazlı motor: ortak termik ısıtıcı (e.m1) tüm kollarda tekrar
      // etmez; modelde yalnız ilk karşılaşılan kolda kalır.
      if (singlePhaseMotor) {
        els = els.filter((e) => {
          if (e.kind !== 'heater') return true;
          if (singlePhaseHeaterKept) return false;
          singlePhaseHeaterKept = true;
          return true;
        });
      }
      cols.push({ phase: rp.phase, motorTerm: term, els, direct: rp.els.length === 0, unresolved: false });
    }
    if (cols.length === 0) continue;
    const firstPole = cols.flatMap((c) => c.els).find((e) => e.kind === 'powerPole');
    const refIec = firstPole?.refIec ?? '';
    const refAnsi =
      singlePhaseMotor && entries.length > 1
        ? gi === 0 ? 'I' : 'G'
        : (firstPole?.refAnsi ?? 'M');
    const kind: PowerGroup['kind'] =
      entries.length <= 1 ? 'direct' : gi === 0 ? 'forward' : gi === 1 ? 'reverse' : 'direct';
    for (const c of cols) for (const e of c.els) if (!e.virtual) powerKeys.add(e.key);
    powerGroups.push({ contactor: dev, refIec, refAnsi, kind, cols });
  }
  if (windMain && windAux && capEl && saEl)
    for (const e of [windMain, windAux, capEl, saEl]) powerKeys.add(e.key);

  // Kablo bağlı olup yolu bulunamayan motor uçları boş kol olarak kalır.
  const unresolvedCols: PowerCol[] = [];
  for (const term of motorTerms) {
    if (!cabled.has(`sup.${term}`)) continue;
    if (!rawPaths.some((p) => p.term === term))
      unresolvedCols.push({ phase: '', motorTerm: term, els: [], direct: false, unresolved: true });
  }
  if (unresolvedCols.length > 0) {
    if (powerGroups.length === 0)
      powerGroups.push({ contactor: '', refIec: '', refAnsi: 'M', kind: 'direct', cols: unresolvedCols });
    else powerGroups[powerGroups.length - 1].cols.push(...unresolvedCols);
  }
  power.push(...(powerGroups[0]?.cols ?? []));

  /* --- kumanda tarafı --- */
  // Güçte kullanılan NO kutuplar kumandaya gizlenir; kumandada kullanılan
  // kutup (örn. TEMRİN 16 c1.x1 → H2) güçte yer almaz. Güç arama önce
  // koştuğu için kumanda elenmiş kümeyi görür.
  const controlFilter = (e: SchEl) => isControl(e) && !powerKeys.has(e.key);
  const branches: Branch[] = [];
  const mainNets: string[] = [];
  // Beslemeler bağımsız denenir: Rc/Mp eksikse X/X2 kolu gizlenmez.
  // İlki tam yol bulunca kullanılır; ikisi de denenir.
  const feeds: { phase: string; neutral: string }[] = [];
  if (cabled.has('sup.Rc') && cabled.has('sup.Mp')) feeds.push({ phase: 'sup.Rc', neutral: 'sup.Mp' });
  if (cabled.has('sup.X') && cabled.has('sup.X2')) feeds.push({ phase: 'sup.X', neutral: 'sup.X2' });

  let controlPhaseTerm: string | null = null;
  let controlNeutralTerm: string | null = null;

  const attachParallels = (nets: string[]) => {
    const pars: Parallel[] = [];
    // tek elemanlı köprüler (mühürleme gibi) — nötre ulaşan yol paralel
    // DEĞİL, ayrı bir koldur; o yüzden j son düğüm (N) olamaz.
    for (const e of cat) {
      if (!controlFilter(e) || used.has(e.key) || e.kind === 'lamp') continue;
      const n1 = net(e.t1), n2 = net(e.t2);
      const i = nets.indexOf(n1), j = nets.indexOf(n2);
      if (i < 0 || j < 0 || i === j) continue;
      if (i === nets.length - 1 || j === nets.length - 1) continue;
      const [from, to] = i < j ? [i, j - 1] : [j, i - 1];
      pars.push({ from, to, els: [e] });
      used.add(e.key);
    }
    // iki-üç elemanlı alt yollar (yalnız ana kol için, iç düğümler ana kol dışı)
    for (let i = 0; i < nets.length - 2; i++) {
      for (let j = i + 2; j < Math.min(i + 4, nets.length - 1); j++) {
        const adj2 = buildAdj(controlFilter);
        const blocked = new Set(nets.filter((n, k) => k !== i && k !== j));
        const p = bestPath(adj2, [{ net: nets[i], tapAfter: 0 }], nets[j], blocked, net);
        if (p && p.els.length >= 2 && p.els.length <= 3 && !p.els.some((e) => e.kind === 'lamp') && !p.els.some((e) => pars.some((q) => q.els.includes(e)))) {
          pars.push({ from: i, to: j - 1, els: p.els });
          markUsed(p.els);
        }
      }
    }
    return pars;
  };

  outer: for (const feed of feeds) {
    const Lnet = net(feed.phase), Nnet = net(feed.neutral);
    const adj = buildAdj(controlFilter);
    const main = bestPath(adj, [{ net: Lnet, tapAfter: 0 }], Nnet, new Set(), net);
    if (!main || main.els.length === 0) continue;
    controlPhaseTerm = feed.phase;
    controlNeutralTerm = feed.neutral;
    markUsed(main.els);
    const br: Branch = { els: main.els, tapAfter: 0, parallels: [], isMain: true };
    branches.push(br);
    const nets: string[] = [Lnet];
    let cur = Lnet;
    for (const e of br.els) { cur = net(e.t1) === cur ? net(e.t2) : net(e.t1); nets.push(cur); }
    mainNets.push(...nets);

    br.parallels = attachParallels(nets);

    // ek kollar: ana kol düğümlerinden (ya da faz hattından) nötre
    for (let guard = 0; guard < 10; guard++) {
      const adj2 = buildAdj(controlFilter);
      const sources = nets.slice(0, -1).map((n, idx) => ({ net: n, tapAfter: idx }));
      const p = bestPath(adj2, sources, Nnet, new Set(), net);
      if (!p || p.els.length === 0) break;
      markUsed(p.els);
      const b2: Branch = { els: p.els, tapAfter: p.tapAfter, parallels: [], isMain: false };
      const nets2: string[] = [];
      let cn = sources.find((s) => s.net === (nets[p.tapAfter] ?? ''))?.net ?? Lnet;
      nets2.push(cn);
      for (const e of p.els) { cn = net(e.t1) === cn ? net(e.t2) : net(e.t1); nets2.push(cn); }
      b2.parallels = attachParallels(nets2);
      branches.push(b2);
    }
    break outer; // ilk tam besleme kullanılır
  }

  if (branches.length > 0) {
    // ana kol = bobinli kol (kitap: kumanda kolu önde). Yol araması lamba
    // kolunu ana seçtiyse bobinli kolu ana yap (T6 durumu).
    {
      const coilBranch = branches.find((b) => b.els.some((e) => e.kind === 'coil'));
      const curMain = branches.find((b) => b.isMain);
      if (coilBranch && curMain && !curMain.els.some((e) => e.kind === 'coil') && coilBranch !== curMain) {
        curMain.isMain = false;
        coilBranch.isMain = true;
        curMain.tapAfter = 0;
        // ana kol düğümlerini yeni ana kola göre tazele (ANSI tap için)
        const mb = coilBranch;
        mainNets.length = 0;
        let cur2 = net(controlPhaseTerm ?? '');
        mainNets.push(cur2);
        for (const e of mb.els) { cur2 = net(e.t1) === cur2 ? net(e.t2) : net(e.t1); mainNets.push(cur2); }
      }
    }

    // sıralama: ana kol, bobinli kollar, lamba kolları (kırmızı→yeşil→sarı)
    const lampRank = (b: Branch) => {
      const l = b.els.find((e) => e.kind === 'lamp');
      return l ? (l.color === 'kırmızı' ? 0 : l.color === 'yeşil' ? 1 : 2) : 3;
    };
    branches.sort((a, b) =>
      Number(b.isMain) - Number(a.isMain) ||
      Number(b.els.some((e) => e.kind === 'coil')) - Number(a.els.some((e) => e.kind === 'coil')) ||
      lampRank(a) - lampRank(b) ||
      a.tapAfter - b.tapAfter);

    // F1 kumanda kesicisi ana kolun başına (Rc pano içi F1 çıkışından beslenir)
    if (controlPhaseTerm === 'sup.Rc') {
      const mb = branches.find((b) => b.isMain);
      if (mb) {
        mb.els.unshift({ kind: 'fuseControl', device: 'F1', key: 'F1.ctrl', t1: 'sup.Rc', t2: 'sup.Rc', refIec: 'F1', refAnsi: 'e1', numIec: '1-2', virtual: true });
        for (const pr of mb.parallels) { pr.from++; pr.to++; }
        for (const b of branches) if (!b.isMain) b.tapAfter++;
      }
    }
  }

  const unresolved = cat.filter((e) => !e.virtual && !used.has(e.key) && !powerKeys.has(e.key));
  // paralel elemanlar da used işaretli; ikinci kez sayma (inceleme S5).
  // Güç elemanları da sayılır (powerKeys); sanal F1/F3 ayrıca sayılır.
  const elementCount = cat.filter((e) => !e.virtual && (used.has(e.key) || powerKeys.has(e.key))).length
    + (branches.some((b) => b.els[0]?.kind === 'fuseControl') ? 1 : 0)
    + power.filter((c) => c.els.some((e) => e.kind === 'fusePower')).length;

  return {
    controlPhaseTerm,
    controlNeutralTerm,
    branches,
    power,
    powerGroups: powerGroups.length > 0 ? powerGroups : undefined,
    singlePhase,
    zrMode,
    aux,
    motor: power.length > 0,
    unresolved,
    elementCount,
    mainNets,
  };
}
