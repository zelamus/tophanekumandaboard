// MEB "Kumanda ve Kontrol Atölyesi 10" temrin devreleri — prefabrik devre kayıtları.
// Kaynak: MEB ders materyali EET2025KKA1008 (KUMANDA VE KONTROL ATÖLYESİ-10)
//   TEMRİN 4  : s.45–46, Görsel 1.40.1 — S0 stop butonuyla lamba (H1) devresi
//   TEMRİN 5  : s.47–48, Görsel 1.42     — bastıkça çalıştırmalı (mühürleme yok)
//   TEMRİN 6  : s.49–50, Görsel 1.44     — mühürlemeli sürekli çalıştırma
//   TEMRİN 7  : s.51–52, Görsel 1.46/47  — kesik (jog) + sürekli çalıştırma
//   TEMRİN 8  : s.53–54, Görsel 1.48/49  — farklı kumanda merkezlerinden kontrol
//   TEMRİN 10 : s.57–58, Görsel 1.52/53  — devir yönü (elektriksel kilitlemeli)
//   TEMRİN 11 : s.59–60, Görsel 1.54/55  — devir yönü (butonsal kilitlemeli)
//   TEMRİN 13 : s.63–64, Görsel 1.57/58  — düz zaman rölesi ile zaman ayarlı durdurma
//   TEMRİN 15 : s.67–68, Görsel 1.61/62  — sınır anahtarı ile devir yönü değiştirme
//   TEMRİN 16 : s.69–70, Görsel 1.63/64  — bir butonla çalıştırıp durdurma (K1/K2/K3)
//   TEMRİN 19 : s.76–77, Görsel 1.68/69  — bir fazlı yardımcı sargılı motor (sürekli)
//   TEMRİN 20 : s.78–79, Görsel 1.70/71  — bir fazlı yardımcı sargılı motor (yön değiştirme)
//
// ============================================================
// BAĞLANTI KURALLARI (tüm temrinlerde geçerli — sol panelde de yazar)
// ============================================================
// 1) KAYNAK AYRIMI:
//    - Kumanda devresi ayrı tek faz R ile beslenir: sağdaki sup.Rc (F1) → Mp.
//      Kumanda asla R/S/T güç hattından köprülenmez.
//    - Güç devresi üç faz R·S·T ile beslenir. Pano içi köprü yoktur; güç
//      girişi öğrenci kablosudur: sup.R → e.m1.a, sup.S → e.m2.a,
//      sup.T → e.m3.a (güç bölümünün başında). Sonra termik çıkışı
//      (e.m*.b) kontaktöre gider.
// 2) TERMİK → KONTAKTÖR KURALI:
//    Termiğin sarı üç ana kutbu (e.m1.b / e.m2.b / e.m3.b), kontaktörün
//    ALT ÜÇ NO kontağına gider: x1 ← R→U, x2 ← S→V, x3 ← T→W.
//    (m1/m2 üst NO'lar kumandada mühürleme/lamba için kalır.)
// 3) YÖN KURALI (giriş solda, çıkış sağda):
//    - Kontaktör: .a = sol giriş, .b = sağ çıkış. Bobin a1 (giriş) → a2 (çıkış→Mp).
//    - Buton: NC blok c1 giriş / c2 çıkış (bırakınca kapalı); NO blok
//      nc giriş / no çıkış (basılınca kapalı). Çapraz yol yoktur.
//    - Termik/ZR/d1: .a veya com = giriş, .b/no/nc = çıkış.
//    - Ters yönde (K2) R ile T yer değiştirir: x1→W, x3→U (orta faz V sabit).
// 4) BİR FAZLI MOD (TEMRİN 19/20): motorFaz=1 ile kurulur. U = ana sargı
//    (U1), V = yardımcı sargı (Z1; kondansatör C + santrifüj anahtar SA pano
//    içinde modellenir), W = ortak nötr dönüşü → Mp. Sarı tek faz R, iki
//    alt NO kutba bölünür. Yön, yardımcı sargı akımının yönüyle değişir
//    (TEMRİN 20: K1 = ileri Z1, K2 = geri Z2).
// 5) BUTON RENKLERİ:
//    Buton renkleri: yeşil = başlat (NO), kırmızı = durdur/sınır (NC). Pano: b1 kırmızı, b2 yeşil, b3 kırmızı, b4 yeşil.
//
// Renk alışkanlığı: L1/R kırmızı, L2/S sarı, L3/T mavi, N/Mp siyah.

import type { Cable, ZrConf } from './store';
import type { MotorFaz } from './sim/model';

export type { MotorFaz };

/** Çizim sembol tipleri (sol paneldeki devre çizimi üreteci) */
export type SemTip =
  | 'sigorta' | 'termikNC' | 'butonNC' | 'butonNO' | 'jog' | 'jogNO'
  | 'kontakNO' | 'kontakNC' | 'bobin' | 'zamanNC' | 'zamanNO'
  | 'lamba' | 'roleNO' | 'roleNC';

export interface SemCihaz {
  /** pano cihaz öneki (vurgu eşleşmesi): c1/c2/c3, b1.., e, d1, d2, ext, sup */
  dev: string;
  etiket: string;
  tip: SemTip;
}

/** Kumanda merdiveninde bir kademe: sol raydan sağ raya seri cihazlar */
export interface SemSatir { baslik?: string; cihazlar: SemCihaz[]; }

/** Güç devresinde bir faz yolu: kaynak → zincir → motor ucu */
export interface SemGuc {
  faz: string;
  fazRenk: string;
  zincir: { dev: string; etiket: string }[];
  cikti: string;
}

export interface SemVeri {
  kumanda: SemSatir[];
  guc: SemGuc[];
  motorEtiket: string;
  not?: string;
}

export interface Preset {
  id: string;
  name: string;
  gorsel: string;
  kisa: string;
  aciklama: string[];
  wires: { a: string; b: string; color: string }[];
  /** Kurulumda motor tipi anahtarı bu değere alınır (yoksa 3 fazlı) */
  motorFaz?: MotorFaz;
  /** Kurulumda ZR ayarına uygulanır (TEMRİN 13: düz, 10 sn) */
  zr?: Pick<ZrConf, 'delayMs' | 'mode'>;
  /** Sol panel devre çiziminin verisi */
  sem?: SemVeri;
}

const K = '#b71c1c';  // kırmızı (R / L1)
const S = '#c9a227';  // sarı (S / L2)
const M = '#1e56c9';  // mavi (T / L3)
const N = '#262626';  // siyah (nötr Mp)

/** Tek kontaktörlü devrelerin ortak sinyal lambası yolları (H1 kırmızı NC, H2 yeşil NO) */
function tekKontaktorGuc(k: 'c1' | 'c2' | 'c3') {
  return [
    { a: `e.m1.b`, b: `${k}.x1.a`, color: K },
    { a: `e.m2.b`, b: `${k}.x2.a`, color: S },
    { a: `e.m3.b`, b: `${k}.x3.a`, color: M },
    { a: `${k}.x1.b`, b: 'sup.U', color: K },
    { a: `${k}.x2.b`, b: 'sup.V', color: S },
    { a: `${k}.x3.b`, b: 'sup.W', color: M },
  ];
}

function isikYollari(k: string) {
  return [
    { a: 'e.tc.b', b: `${k}.k1.a`, color: K },
    { a: `${k}.k1.b`, b: 'ext.fazR', color: K },
    { a: 'ext.gnd', b: 'sup.Mp', color: N },
    { a: 'e.tc.b', b: `${k}.m2.a`, color: K },
    { a: `${k}.m2.b`, b: 'ext.fazG', color: K },
  ];
}

const TEK_GUC_SEM: SemGuc[] = [
  { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x1' }], cikti: 'U' },
  { faz: 'S', fazRenk: S, zincir: [{ dev: 'e', etiket: 'e.m2' }, { dev: 'c1', etiket: 'K1 x2' }], cikti: 'V' },
  { faz: 'T', fazRenk: M, zincir: [{ dev: 'e', etiket: 'e.m3' }, { dev: 'c1', etiket: 'K1 x3' }], cikti: 'W' },
];

const TEK_ISIK_SEM: SemSatir[] = [
  {
    baslik: 'H1 kırmızı — durdu',
    cihazlar: [
      { dev: 'c1', etiket: 'K1 NC k1', tip: 'kontakNC' },
      { dev: 'ext', etiket: 'H1', tip: 'lamba' },
    ],
  },
  {
    baslik: 'H2 yeşil — çalışıyor',
    cihazlar: [
      { dev: 'c1', etiket: 'K1 NO m2', tip: 'kontakNO' },
      { dev: 'ext', etiket: 'H2', tip: 'lamba' },
    ],
  },
];

export const PRESETS: Preset[] = [
  {
    id: 't4',
    name: 'ÇEŞİTLİ BUTON UYGULAMALARI',
    gorsel: 'Görsel 1.40.1 (s.45)',
    kisa: 'b1 (S0) durdur butonuyla harici kırmızı lamba (H1) yanar; S0 basılıyken lamba söner.',
    aciklama: [
      'Kumanda sigortasını (F1) kapalı tut.',
      'Fazı (R) S0 butonunun NC girişine çek: sup.Rc → b1.c1',
      'S0 NC çıkışından harici lambanın (H1) faz ucuna: b1.c2 → ext.fazR',
      'Lambanın toprak ucunu nötr Mp’ye bağla: ext.gnd → sup.Mp',
      'b1’e (S0) bas → NC kontak açılır → H1 söner.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'b1.c1', color: K },
      { a: 'b1.c2', b: 'ext.fazR', color: K },
      { a: 'ext.gnd', b: 'sup.Mp', color: N },
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'ext', etiket: 'H1 kırmızı', tip: 'lamba' },
          ],
        },
      ],
      guc: [],
      motorEtiket: 'Motor yok',
    },
  },
  {
    id: 't5',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN KESİK ÇALIŞTIRILMASI',
    gorsel: 'Görsel 1.42 (s.47)',
    kisa: 'b2 (S1) basılıyken motor çalışır (mühürleme yok); H1 kırmızı = durdu, H2 yeşil = çalışıyor.',
    aciklama: [
      'Kumanda devresi (ayrı R, sağda): Rc → e.tc.a | e.tc.b → b2.nc (NO giriş) | b2.no (NO çıkış) → c1.a1 | c1.a2 → Mp',
      'H1 kırmızı (K1 NC k1): e.tc.b → c1.k1.a | c1.k1.b → ext.fazR | ext.gnd → Mp',
      'H2 yeşil (K1 NO m2): e.tc.b → c1.m2.a | c1.m2.b → ext.fazG',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a (öğrenci kablosu; pano içi köprü yok)',
      'Termik çıkışından kontaktöre: e.m1.b → c1.x1.a (R→U) | e.m2.b → c1.x2.a (S→V) | e.m3.b → c1.x3.a (T→W)',
      'Çıkışlar: c1.x1.b → U | c1.x2.b → V | c1.x3.b → W  (alt üç NO = güç kutupları)',
      'b2 basılı kaldıkça motor döner; bırakınca durur.',
    ],
    wires: [
      // kumanda (ayrı R → Rc)
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c1.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      // H1 kırmızı: durdu · H2 yeşil: çalışıyor
      ...isikYollari('c1'),
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      // güç — termik sarı üçlü → kontaktör alt üç NO x1/x2/x3 → U/V/W
      ...tekKontaktorGuc('c1'),
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b2', etiket: 'S1 (b2) NO', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        ...TEK_ISIK_SEM,
      ],
      guc: TEK_GUC_SEM,
      motorEtiket: 'M 3~',
    },
  },
  {
    id: 't6',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN SÜREKLİ ÇALIŞTIRILMASI',
    gorsel: 'Görsel 1.44 (s.49)',
    kisa: 'b2 (S1) ile başlatılır; c1.m1 mühürleme kontağı sürekli çalışmayı sağlar; b1 (S0) ile durur.',
    aciklama: [
      'Kumanda: Rc → e.tc.a → b1.c1 (S0 durdur NC giriş) → b1.c2 (NC çıkış) → b2.nc (S1 başlat NO giriş) → b2.no → c1.a1',
      'c1.a2 → Mp; mühürleme: b1.c2 → c1.m1.a | c1.m1.b → c1.a1 (K1 NO m1, S1’e paralel)',
      'H1 kırmızı / H2 yeşil sinyal lambaları TEMRİN 5 gibi bağlanır.',
      'Güç: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a; sonra e.m*.b → c1.x1/x2/x3.a → U/V/W (alt üç NO).',
      'b2’ye bas → K1 çeker → m1 mühürler → butondan el çekilir, motor çalışır.',
      'b1’e (S0) bas → mühür ve bobin devresi kopar → motor durur; kırmızı H1 yanar.',
    ],
    wires: [
      // kumanda zinciri: S0 → S1 → bobin (ayrı R)
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c1.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      // mühürleme (S1'e paralel K1 NO m1; besleme b1.c2 düğümü)
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c1.a1', color: K },
      // H1 kırmızı: durdu · H2 yeşil: çalışıyor
      ...isikYollari('c1'),
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      // güç — termik sarı üçlü → kontaktör alt üç NO x1/x2/x3 → U/V/W
      ...tekKontaktorGuc('c1'),
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'S1 (b2) NO', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürleme (S1’e paralel)',
          cihazlar: [{ dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' }],
        },
        ...TEK_ISIK_SEM,
      ],
      guc: TEK_GUC_SEM,
      motorEtiket: 'M 3~',
    },
  },
  {
    id: 't7',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN KESİK VE SÜREKLİ ÇALIŞTIRILMASI',
    gorsel: 'Görsel 1.46 (s.51)',
    kisa: 'b4 yeşil (S1 jog) basılıyken kesik çalışma; b2 (S2 start) ile mühürlemeli sürekli çalışma; b1 (S0) durdurur.',
    aciklama: [
      'Kumanda (ayrı R): Rc → e.tc.a → b1.c1 (S0 NC giriş) → b1.c2 (NC çıkış, ortak hat); S2 start NO: ortak → b2.nc | b2.no → c1.a1.',
      'Mühürleme d1 rölesi üzerinden geçer: ortak → d1.com | d1.no → c1.m1.a | c1.m1.b → c1.a1.',
      'Jog NO kolu bobine doğrudan gider: ortak → b4.nc (yeşil jog NO giriş) | b4.no → c1.a1. d1 bobini jog NC bloğu üzerinden beslenir: ortak → b4.c1 | b4.c2 → d1.a1 | d1.a2 → Mp (jog basılıyken NC açılır, d1 düşer, mühür yolu kesilir, motor mühürleyemez).',
      'c1.a2 → Mp. S0 (b1) her iki kolu da keser.',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç: e.m1.b → c1.x1.a → U | e.m2.b → c1.x2.a → V | e.m3.b → c1.x3.a → W.',
      'b4’e (yeşil jog) basılı tut → motor döner, bırak → durur. b2’ye (start) bas-bırak → m1 mühürler, sürekli döner.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      // start b2 NO blok: ortak (b1.c2) → b2.nc giriş, b2.no → c1.a1
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c1.a1', color: K },
      // jog b4 NC blok → d1 ayna bobini (jog basılıyken NC açılır, d1 düşer)
      { a: 'b1.c2', b: 'b4.c1', color: K },
      { a: 'b4.c2', b: 'd1.a1', color: K },
      // mühürleme: ortak → d1.com, d1.no → c1.m1.a, c1.m1.b → c1.a1
      { a: 'b1.c2', b: 'd1.com', color: K },
      { a: 'd1.no', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c1.a1', color: K },
      // jog b4 NO blok: ortak → b4.nc giriş, b4.no → c1.a1
      { a: 'b1.c2', b: 'b4.nc', color: K },
      { a: 'b4.no', b: 'c1.a1', color: K },
      { a: 'd1.a2', b: 'sup.Mp', color: N },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      ...isikYollari('c1'),
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      ...tekKontaktorGuc('c1'),
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'S2 (b2) NO', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Kesik kol (jog — mühürü bozar)',
          cihazlar: [
            { dev: 'b4', etiket: 'S1 jog (b4) NO yeşil', tip: 'jogNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürleme (d1 NO üzerinden; d1 jog NC ile beslenir)',
          cihazlar: [
            { dev: 'b4', etiket: 'S1 jog (b4) NC', tip: 'jog' },
            { dev: 'd1', etiket: 'd1 bobin', tip: 'bobin' },
            { dev: 'd1', etiket: 'd1 NO', tip: 'roleNO' },
            { dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' },
          ],
        },
        ...TEK_ISIK_SEM,
      ],
      guc: TEK_GUC_SEM,
      motorEtiket: 'M 3~',
      not: 'Jog (b4 yeşil) basılıyken d1 düşer ve mühür yolu kesilir; NO kolu bobini doğrudan çeker. Bırakılınca motor durur.',
    },
  },
  {
    id: 't8',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN FARKLI KUMANDA MERKEZLERİNDEN KONTROLÜ',
    gorsel: 'Görsel 1.48 (s.53)',
    kisa: 'İki merkez: b1+b3 kırmızı durdur (S1/S2 seri NC), b2+b4 yeşil başlat (S3/S4 paralel NO), m1 mühürler.',
    aciklama: [
      'Durdur butonları SERİ (kırmızı NC bloklar): Rc → e.tc.a → b1.c1 (S1 kırmızı NC giriş) → b1.c2 → b3.c1 (S2 kırmızı NC giriş) → b3.c2 (ortak hat).',
      'Başlat butonları PARALEL (yeşil NO bloklar): ortak → b2.nc (S3 yeşil) | b2.no → c1.a1 ve ortak → b4.nc (S4 yeşil) | b4.no → c1.a1.',
      'Mühürleme ortak hattan (b3.c2): b3.c2 → c1.m1.a | c1.m1.b → c1.a1 (S3/S4 koluna paralel). c1.a2 → Mp.',
      'Herhangi bir durdur (b1 ya da b3) motoru durdurur; herhangi bir başlat (b2 ya da b4) çalıştırır.',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç: e.m1.b → c1.x1.a → U | e.m2.b → c1.x2.a → V | e.m3.b → c1.x3.a → W.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      // durdur SERİ NC bloklar: b1.c1→b1.c2→b3.c1→b3.c2 (ortak)
      { a: 'b1.c2', b: 'b3.c1', color: K },
      { a: 'b3.c2', b: 'b2.nc', color: K },
      { a: 'b3.c2', b: 'b4.nc', color: K },
      { a: 'b2.no', b: 'c1.a1', color: K },
      { a: 'b4.no', b: 'c1.a1', color: K },
      // mühürleme ortak hattan (b3.c2)
      { a: 'b3.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c1.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      ...isikYollari('c1'),
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      ...tekKontaktorGuc('c1'),
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S1 (b1) NC kırmızı durdur', tip: 'butonNC' },
            { dev: 'b3', etiket: 'S2 (b3) NC kırmızı durdur', tip: 'butonNC' },
            { dev: 'b2', etiket: 'S3 (b2) NO yeşil başlat', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: '2. merkez başlat (S4 yeşil, paralel)',
          cihazlar: [
            { dev: 'b4', etiket: 'S4 (b4) NO yeşil başlat', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürleme',
          cihazlar: [{ dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' }],
        },
        ...TEK_ISIK_SEM,
      ],
      guc: TEK_GUC_SEM,
      motorEtiket: 'M 3~',
    },
  },
  {
    id: 't10',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN DEVİR YÖNÜNÜN DEĞİŞTİRİLMESİ (ELEKTRİKSEL KİLİTLEMELİ)',
    gorsel: 'Görsel 1.52 (s.57)',
    kisa: 'b2 ileri K1, b4 yeşil geri K2 çalıştırır; karşılıklı NC kontaklar iki kontaktörü kilitler. b1 durdurur.',
    aciklama: [
      'Kumanda (ayrı R): Rc → e.tc.a → b1.c1 (S0 NC giriş) → b1.c2 (NC çıkış, ortak hat).',
      'İleri kol: ortak → b2.nc (S1 NO giriş) → b2.no → c2.k1.a (K2 NC kilit) → c1.a1; mühür c1.m1 ortak→c2.k1.a koluna.',
      'Geri kol: ortak → b4.nc (yeşil S2 NO giriş) → b4.no → c1.k1.a (K1 NC kilit) → c2.a1; mühür c2.m1 ortak→c1.k1.a koluna.',
      'c1.a2 ve c2.a2 → Mp. Lambalar: H1 kırmızı (K1 NC k2 + K2 NC k2 seri), H2 yeşil (K1 NO m2), H3 sarı (K2 NO m2).',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç ileri (K1): e.m1.b→c1.x1.a→U | e.m2.b→c1.x2.a→V | e.m3.b→c1.x3.a→W.',
      'Güç geri (K2, R↔T yer değiştirir): e.m1.b→c2.x1.a→W | e.m2.b→c2.x2.a→V | e.m3.b→c2.x3.a→U.',
      'Bir yöne dönerken diğer başlata basılsa bile motor yön değiştirmez; önce b1 (S0) ile durdur.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      // ortak hat = b1.c2 (S0 NC çıkış)
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c2.k1.a', color: K },
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c2.k1.a', color: K },
      { a: 'c2.k1.b', b: 'c1.a1', color: K },
      { a: 'b1.c2', b: 'b4.nc', color: K },
      { a: 'b4.no', b: 'c1.k1.a', color: K },
      { a: 'b1.c2', b: 'c2.m1.a', color: K },
      { a: 'c2.m1.b', b: 'c1.k1.a', color: K },
      { a: 'c1.k1.b', b: 'c2.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      { a: 'c2.a2', b: 'sup.Mp', color: N },
      // H1 kırmızı: K1 NC + K2 NC seri
      { a: 'e.tc.b', b: 'c1.k2.a', color: K },
      { a: 'c1.k2.b', b: 'c2.k2.a', color: K },
      { a: 'c2.k2.b', b: 'ext.fazR', color: K },
      { a: 'ext.gnd', b: 'sup.Mp', color: N },
      // H2 yeşil ileri · H3 sarı geri
      { a: 'e.tc.b', b: 'c1.m2.a', color: K },
      { a: 'c1.m2.b', b: 'ext.fazG', color: K },
      { a: 'e.tc.b', b: 'c2.m2.a', color: K },
      { a: 'c2.m2.b', b: 'ext.fazY', color: K },
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      // güç ileri
      ...tekKontaktorGuc('c1'),
      // güç geri (R→W, T→U)
      { a: 'e.m1.b', b: 'c2.x1.a', color: K },
      { a: 'e.m2.b', b: 'c2.x2.a', color: S },
      { a: 'e.m3.b', b: 'c2.x3.a', color: M },
      { a: 'c2.x1.b', b: 'sup.W', color: K },
      { a: 'c2.x2.b', b: 'sup.V', color: S },
      { a: 'c2.x3.b', b: 'sup.U', color: M },
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'İleri (b2) NO', tip: 'butonNO' },
            { dev: 'c2', etiket: 'K2 NC kilit', tip: 'kontakNC' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          cihazlar: [
            { dev: 'b4', etiket: 'Geri (b4) NO yeşil', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1 NC kilit', tip: 'kontakNC' },
            { dev: 'c2', etiket: 'K2', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürlemeler',
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' },
            { dev: 'c2', etiket: 'K2 NO m1', tip: 'kontakNO' },
          ],
        },
        {
          baslik: 'H1 kırmızı (durdu) · H2 yeşil (ileri) · H3 sarı (geri)',
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NC k2', tip: 'kontakNC' },
            { dev: 'c2', etiket: 'K2 NC k2', tip: 'kontakNC' },
            { dev: 'ext', etiket: 'H1', tip: 'lamba' },
          ],
        },
        {
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NO m2', tip: 'kontakNO' },
            { dev: 'ext', etiket: 'H2', tip: 'lamba' },
          ],
        },
        {
          cihazlar: [
            { dev: 'c2', etiket: 'K2 NO m2', tip: 'kontakNO' },
            { dev: 'ext', etiket: 'H3', tip: 'lamba' },
          ],
        },
      ],
      guc: [
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x1 ileri' }, { dev: 'c2', etiket: 'K2 x1 geri' }], cikti: 'U / W' },
        { faz: 'S', fazRenk: S, zincir: [{ dev: 'e', etiket: 'e.m2' }, { dev: 'c1', etiket: 'K1 x2' }, { dev: 'c2', etiket: 'K2 x2' }], cikti: 'V' },
        { faz: 'T', fazRenk: M, zincir: [{ dev: 'e', etiket: 'e.m3' }, { dev: 'c1', etiket: 'K1 x3 ileri' }, { dev: 'c2', etiket: 'K2 x3 geri' }], cikti: 'W / U' },
      ],
      motorEtiket: 'M 3~',
      not: 'Geri yönde R ile T yer değiştirir (K2: x1→W, x3→U). Elektriksel kilit: her kontaktörün NC kontağı diğerinin bobin yolundadır.',
    },
  },
  {
    id: 't11',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN DEVİR YÖNÜNÜN DEĞİŞTİRİLMESİ (BUTONSAL KİLİTLEMELİ)',
    gorsel: 'Görsel 1.54 (s.59)',
    kisa: 'İleri/geri jogları NC bloklarıyla birbirinin yolunu keser; diğer joga basınca yön anında değişir.',
    aciklama: [
      'Kumanda (ayrı R): Rc → e.tc.a → b1.c1 (S0 NC giriş) → b1.c2 (NC çıkış, ortak hat).',
      'İleri kol: ortak → b2.nc (ileri jog NO giriş) → b2.no (düğüm A) → b4.c1 (geri jog NC blok giriş) → b4.c2 → c1.a1.',
      'Geri kol: ortak → b4.nc (geri jog NO giriş) → b4.no (düğüm B) → b2.c1 (ileri jog NC blok giriş) → b2.c2 → c2.a1.',
      'İleri mührü: ortak → c1.m1.a | c1.m1.b → düğüm A (b2.no). Geri mührü: ortak → c2.m1.a | c2.m1.b → düğüm B (b4.no).',
      'Karşı joga basınca onun NC bloğu açılır, karşı kol (ve mührü) kesilir; yön anında değişir.',
      'c1.a2 ve c2.a2 → Mp. Lambalar TEMRİN 10 gibi: H1 kırmızı, H2 yeşil (ileri), H3 sarı (geri).',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç TEMRİN 10 ile aynı: K1 düz (x1→U,x2→V,x3→W), K2 ters (x1→W,x2→V,x3→U).',
      'İleri çalışırken b4’e (yeşil geri jog) bas: b4 NC bloğu ileri kolu keser, K1 düşer, K2 çeker — yön anında değişir. Tersi de aynıdır.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      // ortak hat = b1.c2 (S0 NC çıkış)
      // ileri kol: ortak → b2.nc (NO giriş), b2.no = düğüm A → b4.c1 (geri jog NC giriş), b4.c2 → c1.a1
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'b4.c1', color: K },
      { a: 'b4.c2', b: 'c1.a1', color: K },
      // ileri mührü: ortak → c1.m1.a, c1.m1.b → düğüm A (b2.no soketi)
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'b2.no', color: K },
      // geri kol: ortak → b4.nc (NO giriş), b4.no = düğüm B → b2.c1 (ileri jog NC giriş), b2.c2 → c2.a1
      { a: 'b1.c2', b: 'b4.nc', color: K },
      { a: 'b4.no', b: 'b2.c1', color: K },
      { a: 'b2.c2', b: 'c2.a1', color: K },
      // geri mührü: ortak → c2.m1.a, c2.m1.b → düğüm B (b4.no soketi)
      { a: 'b1.c2', b: 'c2.m1.a', color: K },
      { a: 'c2.m1.b', b: 'b4.no', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      { a: 'c2.a2', b: 'sup.Mp', color: N },
      { a: 'e.tc.b', b: 'c1.k2.a', color: K },
      { a: 'c1.k2.b', b: 'c2.k2.a', color: K },
      { a: 'c2.k2.b', b: 'ext.fazR', color: K },
      { a: 'ext.gnd', b: 'sup.Mp', color: N },
      { a: 'e.tc.b', b: 'c1.m2.a', color: K },
      { a: 'c1.m2.b', b: 'ext.fazG', color: K },
      { a: 'e.tc.b', b: 'c2.m2.a', color: K },
      { a: 'c2.m2.b', b: 'ext.fazY', color: K },
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      ...tekKontaktorGuc('c1'),
      { a: 'e.m1.b', b: 'c2.x1.a', color: K },
      { a: 'e.m2.b', b: 'c2.x2.a', color: S },
      { a: 'e.m3.b', b: 'c2.x3.a', color: M },
      { a: 'c2.x1.b', b: 'sup.W', color: K },
      { a: 'c2.x2.b', b: 'sup.V', color: S },
      { a: 'c2.x3.b', b: 'sup.U', color: M },
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'İleri jog (b2) NO yeşil', tip: 'jogNO' },
            { dev: 'b4', etiket: 'Geri jog (b4) NC', tip: 'jog' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          cihazlar: [
            { dev: 'b4', etiket: 'Geri jog (b4) NO yeşil', tip: 'jogNO' },
            { dev: 'b2', etiket: 'İleri jog (b2) NC', tip: 'jog' },
            { dev: 'c2', etiket: 'K2', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürler (c1/c2 m1) · H1/H2/H3',
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' },
            { dev: 'c2', etiket: 'K2 NO m1', tip: 'kontakNO' },
            { dev: 'ext', etiket: 'H1·H2·H3', tip: 'lamba' },
          ],
        },
      ],
      guc: [
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x1' }, { dev: 'c2', etiket: 'K2 x1' }], cikti: 'U / W' },
        { faz: 'S', fazRenk: S, zincir: [{ dev: 'e', etiket: 'e.m2' }, { dev: 'c1', etiket: 'K1 x2' }, { dev: 'c2', etiket: 'K2 x2' }], cikti: 'V' },
        { faz: 'T', fazRenk: M, zincir: [{ dev: 'e', etiket: 'e.m3' }, { dev: 'c1', etiket: 'K1 x3' }, { dev: 'c2', etiket: 'K2 x3' }], cikti: 'W / U' },
      ],
      motorEtiket: 'M 3~',
      not: 'Butonsal kilit: her jogun NC bloğu karşı kolu ve mührü keser. Diğer joga basmak yönü anında değiştirir.',
    },
  },
  {
    id: 't13',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN ZAMAN AYARLI DURDURULMASI (DÜZ ZAMAN RÖLELİ)',
    gorsel: 'Görsel 1.57 (s.63)',
    kisa: 'b2 başlatır; ZR (d2, düz 10 sn) sayar, dolunca NC kontağı K1’i düşürür. b1 ile süre beklemeden durur.',
    aciklama: [
      'Kurulum ZR’yi DÜZ kipte 10 sn’ye ayarlar (Cihazlar sekmesinden değiştirilebilir).',
      'Kumanda (ayrı R): Rc → e.tc.a → b1.c1 (S0 NC giriş) → b1.c2 → b2.nc (S1 NO giriş) → b2.no (düğüm X).',
      'Zaman kolu seri: X → d2.c1.com | d2.c1.nc → c1.a1 (K1). Mühür c1.m1: b1.c2 → c1.m1.a | c1.m1.b → X (b2.no soketi).',
      'ZR bobini K1 ile paralel: X → d2.a1 | d2.a2 → Mp; c1.a2 → Mp.',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç: e.m1.b → c1.x1.a → U | e.m2.b → c1.x2.a → V | e.m3.b → c1.x3.a → W.',
      'b2’ye bas → motor + ZR çalışır; 10 sn sonunda ZR NC açılır → K1 düşer, motor durur.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'd2.c1.com', color: K },
      { a: 'd2.c1.nc', b: 'c1.a1', color: K },
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'b2.no', color: K },
      { a: 'b2.no', b: 'd2.a1', color: K },
      { a: 'd2.a2', b: 'sup.Mp', color: N },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      ...isikYollari('c1'),
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      ...tekKontaktorGuc('c1'),
    ],
    zr: { delayMs: 10000, mode: 'düz' },
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'S1 (b2) NO', tip: 'butonNO' },
            { dev: 'd2', etiket: 'TR NC gecikmeli', tip: 'zamanNC' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: 'ZR bobini (K1 ile paralel) · mühür K1 m1',
          cihazlar: [
            { dev: 'd2', etiket: 'TR bobin', tip: 'bobin' },
            { dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' },
          ],
        },
        ...TEK_ISIK_SEM,
      ],
      guc: TEK_GUC_SEM,
      motorEtiket: 'M 3~',
      not: 'Düz zaman rölesi: enerji varken sayar; süre dolunca NC kontak açılır, K1 düşer, motor durur.',
    },
  },
  {
    id: 't15',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN DEVİR YÖNÜNÜN SINIR ANAHTARIYLA DEĞİŞTİRİLMESİ',
    gorsel: 'Görsel 1.61 (s.67)',
    kisa: 'b2 ileri / b4 yeşil geri başlatır; sınır butonu b3 kırmızı (ve d1 röle) uç konuma gelince motoru durdurur.',
    aciklama: [
      'Elektriksel kilit TEMRİN 10 ile aynıdır; ayrıca her bobin yoluna sınır anahtarı NC’si girer.',
      'İleri kol: ortak (b1.c2) → b2.nc (NO giriş) → b2.no → c2.k1.a (K2 NC) → b3.c1 (LS1 kırmızı NC giriş) → b3.c2 → c1.a1. Mühür c1.m1, b3.c1 düğümüne bağlanır.',
      'Geri kol: ortak → b4.nc (yeşil NO giriş) → b4.no → c1.k1.a (K1 NC) → d1.com | d1.nc → c2.a1. Mühür c2.m1, d1.com düğümüne bağlanır.',
      'Sınır temsili: b3 = LS1 (kırmızı, ileri uç). b3’e basınca d1 çeker, d1 NC açılır = LS2 (geri uç). Panoda 4 buton vardır; iki sınır tek buton + d1 ile temsil edilir.',
      'Sınır bobin beslemesi: ortak → b3.nc (LS1 NO giriş) | b3.no → d1.a1 | d1.a2 → Mp. c1.a2/c2.a2 → Mp.',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç TEMRİN 10 ile aynı (K1 düz, K2’de R↔T değişir). b3’e bas → o yönde durur; b1 (S0) her an durdurur.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      // ortak hat = b1.c2 (S0 NC çıkış)
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c2.k1.a', color: K },
      { a: 'c2.k1.b', b: 'b3.c1', color: K },
      { a: 'b3.c2', b: 'c1.a1', color: K },
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'b3.c1', color: K },
      { a: 'b1.c2', b: 'b4.nc', color: K },
      { a: 'b4.no', b: 'c1.k1.a', color: K },
      { a: 'c1.k1.b', b: 'd1.com', color: K },
      { a: 'd1.nc', b: 'c2.a1', color: K },
      { a: 'b1.c2', b: 'c2.m1.a', color: K },
      { a: 'c2.m1.b', b: 'd1.com', color: K },
      // LS aynası: ortak → b3.nc (LS1 NO giriş) → b3.no → d1.a1
      { a: 'b1.c2', b: 'b3.nc', color: K },
      { a: 'b3.no', b: 'd1.a1', color: K },
      { a: 'd1.a2', b: 'sup.Mp', color: N },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      { a: 'c2.a2', b: 'sup.Mp', color: N },
      { a: 'e.tc.b', b: 'c1.k2.a', color: K },
      { a: 'c1.k2.b', b: 'c2.k2.a', color: K },
      { a: 'c2.k2.b', b: 'ext.fazR', color: K },
      { a: 'ext.gnd', b: 'sup.Mp', color: N },
      { a: 'e.tc.b', b: 'c1.m2.a', color: K },
      { a: 'c1.m2.b', b: 'ext.fazG', color: K },
      { a: 'e.tc.b', b: 'c2.m2.a', color: K },
      { a: 'c2.m2.b', b: 'ext.fazY', color: K },
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      ...tekKontaktorGuc('c1'),
      { a: 'e.m1.b', b: 'c2.x1.a', color: K },
      { a: 'e.m2.b', b: 'c2.x2.a', color: S },
      { a: 'e.m3.b', b: 'c2.x3.a', color: M },
      { a: 'c2.x1.b', b: 'sup.W', color: K },
      { a: 'c2.x2.b', b: 'sup.V', color: S },
      { a: 'c2.x3.b', b: 'sup.U', color: M },
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'İleri (b2) NO yeşil', tip: 'butonNO' },
            { dev: 'b3', etiket: 'LS1 (b3) NC kırmızı', tip: 'jog' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          cihazlar: [
            { dev: 'b4', etiket: 'Geri (b4) NO yeşil', tip: 'butonNO' },
            { dev: 'd1', etiket: 'LS2 (d1) NC', tip: 'roleNC' },
            { dev: 'c2', etiket: 'K2', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Sınır tetikleme: b3 → d1 bobin (LS2) · mühürler · lambalar',
          cihazlar: [
            { dev: 'b3', etiket: 'LS (b3) NO', tip: 'jogNO' },
            { dev: 'd1', etiket: 'd1 bobin', tip: 'bobin' },
            { dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' },
            { dev: 'c2', etiket: 'K2 NO m1', tip: 'kontakNO' },
            { dev: 'ext', etiket: 'H1·H2·H3', tip: 'lamba' },
          ],
        },
      ],
      guc: [
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x1' }, { dev: 'c2', etiket: 'K2 x1' }], cikti: 'U / W' },
        { faz: 'S', fazRenk: S, zincir: [{ dev: 'e', etiket: 'e.m2' }, { dev: 'c1', etiket: 'K1 x2' }, { dev: 'c2', etiket: 'K2 x2' }], cikti: 'V' },
        { faz: 'T', fazRenk: M, zincir: [{ dev: 'e', etiket: 'e.m3' }, { dev: 'c1', etiket: 'K1 x3' }, { dev: 'c2', etiket: 'K2 x3' }], cikti: 'W / U' },
      ],
      motorEtiket: 'M 3~',
      not: 'Kapı ileri uçta LS1’e (b3 kırmızı NC) basar, K1 düşer. Geri uç LS2, b3 + d1 röle ile temsil edilir (pano sınırı).',
    },
  },
  {
    id: 't16',
    name: 'ÜÇ FAZLI ASENKRON MOTORUN BİR BUTONLA ÇALIŞTIRILIP DURDURULMASI',
    gorsel: 'Görsel 1.63 (s.69)',
    kisa: 'Tek buton b2: ilk basışta K1→K3 motoru çalıştırır; ikinci basışta K2 her şeyi düşürür.',
    aciklama: [
      'K1 başlatma (c1), K2 durdurma (c2), K3 motor kontaktörü (c3). Tek buton: b2 (S1 START).',
      'Başlatma kolu: X → c3.k1.a (K3 NC) | c3.k1.b → c2.k1.a (K2 NC) | c2.k1.b → c1.a1. Mühür c1.m1, X→c2.k1.a koluna paralel.',
      'Durdurma kolu: X → c3.m1.a (K3 NO) ∥ c2.m1 (K2 NO mühür) → c1.k1.a (K1 NC) → c2.a1.',
      'Motor kolu (butonsuz): e.tc.b → c1.m2.a (K1 NO) ∥ c3.m2 (K3 NO mühür) → c2.k2.a (K2 NC) → c3.a1.',
      'Bobin çıkışları c1/c2/c3.a2 → Mp. Lambalar: H1 kırmızı c3.k2 NC, H2 yeşil c1.x1 NO.',
      'Güç girişi: sup.R → e.m1.a | sup.S → e.m2.a | sup.T → e.m3.a. Güç K3 ile: e.m1.b → c3.x1.a → U | e.m2.b → c3.x2.a → V | e.m3.b → c3.x3.a → W.',
      'b2’ye bas-bırak → çalışır. Tekrar bas-bırak → K2 çeker, K1/K3 düşer, motor durur.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      // tek buton NO blok: e.tc.b → b2.nc (NO giriş); b2.no soketi = düğüm X
      { a: 'e.tc.b', b: 'b2.nc', color: K },
      // başlatma K1: X → K3 NC → K2 NC → c1.a1 (+ mühür c1.m1)
      { a: 'b2.no', b: 'c3.k1.a', color: K },
      { a: 'c3.k1.b', b: 'c2.k1.a', color: K },
      { a: 'b2.no', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c2.k1.a', color: K },
      { a: 'c2.k1.b', b: 'c1.a1', color: K },
      // durdurma K2: X → K3 NO ∥ K2 NO → K1 NC → c2.a1
      { a: 'b2.no', b: 'c3.m1.a', color: K },
      { a: 'c3.m1.b', b: 'c1.k1.a', color: K },
      { a: 'b2.no', b: 'c2.m1.a', color: K },
      { a: 'c2.m1.b', b: 'c1.k1.a', color: K },
      { a: 'c1.k1.b', b: 'c2.a1', color: K },
      // motor K3: OL hattı → K1 NO ∥ K3 NO → K2 NC → c3.a1
      { a: 'e.tc.b', b: 'c1.m2.a', color: K },
      { a: 'c1.m2.b', b: 'c2.k2.a', color: K },
      { a: 'e.tc.b', b: 'c3.m2.a', color: K },
      { a: 'c3.m2.b', b: 'c2.k2.a', color: K },
      { a: 'c2.k2.b', b: 'c3.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      { a: 'c2.a2', b: 'sup.Mp', color: N },
      { a: 'c3.a2', b: 'sup.Mp', color: N },
      // lambalar: H1 kırmızı (K3 NC k2) · H2 yeşil (K1 NO x1)
      { a: 'e.tc.b', b: 'c3.k2.a', color: K },
      { a: 'c3.k2.b', b: 'ext.fazR', color: K },
      { a: 'e.tc.b', b: 'c1.x1.a', color: K },
      { a: 'c1.x1.b', b: 'ext.fazG', color: K },
      { a: 'ext.gnd', b: 'sup.Mp', color: N },
      // güç girişi: R/S/T → termik giriş (öğrenci kablosu, pano içi köprü yok)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      { a: 'sup.S', b: 'e.m2.a', color: S },
      { a: 'sup.T', b: 'e.m3.a', color: M },
      // güç: termik sarı üçlü → K3 alt üç NO
      ...tekKontaktorGuc('c3'),
    ],
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b2', etiket: 'S1 (b2) tek buton', tip: 'butonNO' },
            { dev: 'c3', etiket: 'K3 NC k1', tip: 'kontakNC' },
            { dev: 'c2', etiket: 'K2 NC k1', tip: 'kontakNC' },
            { dev: 'c1', etiket: 'K1 başlat', tip: 'bobin' },
          ],
        },
        {
          baslik: 'K2 durdurma kolu (K3 NO + K1 NC)',
          cihazlar: [
            { dev: 'c3', etiket: 'K3 NO m1', tip: 'kontakNO' },
            { dev: 'c1', etiket: 'K1 NC k1', tip: 'kontakNC' },
            { dev: 'c2', etiket: 'K2 durdur', tip: 'bobin' },
          ],
        },
        {
          baslik: 'K3 motor kolu (K1 NO, butonsuz hat)',
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NO m2', tip: 'kontakNO' },
            { dev: 'c2', etiket: 'K2 NC k2', tip: 'kontakNC' },
            { dev: 'c3', etiket: 'K3 motor', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürler · H1 kırmızı · H2 yeşil',
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' },
            { dev: 'c2', etiket: 'K2 NO m1', tip: 'kontakNO' },
            { dev: 'c3', etiket: 'K3 NO m2', tip: 'kontakNO' },
            { dev: 'ext', etiket: 'H1·H2', tip: 'lamba' },
          ],
        },
      ],
      guc: [
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c3', etiket: 'K3 x1' }], cikti: 'U' },
        { faz: 'S', fazRenk: S, zincir: [{ dev: 'e', etiket: 'e.m2' }, { dev: 'c3', etiket: 'K3 x2' }], cikti: 'V' },
        { faz: 'T', fazRenk: M, zincir: [{ dev: 'e', etiket: 'e.m3' }, { dev: 'c3', etiket: 'K3 x3' }], cikti: 'W' },
      ],
      motorEtiket: 'M 3~',
      not: 'İlk basış: K1 çeker, K3’ü çalıştırır. İkinci basış: K3 NO üzerinden K2 çeker; K2 NC kontakları K1 ve K3’ü düşürür.',
    },
  },
  {
    id: 't19',
    name: 'BİR FAZLI, YARDIMCI SARGILI ASENKRON MOTORUN SÜREKLİ ÇALIŞTIRILMASI',
    gorsel: 'Görsel 1.68 (s.76)',
    kisa: 'Bir fazlı yardımcı sargılı motor: ana sargı U, yardımcı sargı V (C+SA iç model), ortak N W’den.',
    aciklama: [
      'Kurulum motor anahtarını 1 FAZLI yapar (sol panelden de değiştirilebilir).',
      'Kumanda (ayrı R): Rc → e.tc.a → b1.c1 (S0 NC giriş) → b1.c2 → b2.nc (S1 NO giriş) → b2.no → c1.a1; mühür c1.m1 S1’e paralel (b1.c2’den); c1.a2 → Mp.',
      'Güç girişi: sup.R → e.m1.a (yalnız R; 1 fazda S/T bağlanmaz). Güç 1 faz: termik sarı tek faz (R) iki alt NO kutba bölünür: e.m1.b → c1.x1.a → U (ana sargı U1).',
      'Yardımcı sargı: aynı R → c1.x2.a → V (Z1). Kondansatör C1-C2 ve santrifüj anahtar SA motor içinde modellenir.',
      'Ortak nötr dönüşü: sup.W → sup.Mp (siyah kablo). Motor durunca SA eski konumuna döner, yardımcı devreye hazırdır.',
      'Üç fazlı tele takılıysa (R/S/T→U/V/W) motor 1 fazlı kipte çalışmaz, termik atar — anahtarı 3 FAZLI’ya getir.',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c1.a1', color: K },
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c1.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      // güç girişi 1 faz: yalnız R → e.m1.a (S/T bağlanmaz)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      // güç 1 faz: R (e.m1.b) → x1 → U (ana) · R → x2 → V (yardımcı) · W → Mp (ortak N)
      { a: 'e.m1.b', b: 'c1.x1.a', color: K },
      { a: 'c1.x1.b', b: 'sup.U', color: K },
      { a: 'e.m1.b', b: 'c1.x2.a', color: K },
      { a: 'c1.x2.b', b: 'sup.V', color: K },
      { a: 'sup.W', b: 'sup.Mp', color: N },
    ],
    motorFaz: 1,
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'S1 (b2) NO', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          baslik: 'Mühürleme (S1’e paralel)',
          cihazlar: [{ dev: 'c1', etiket: 'K1 NO m1', tip: 'kontakNO' }],
        },
      ],
      guc: [
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x1 ana' }], cikti: 'U' },
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x2 yrd. C+SA' }], cikti: 'V' },
        { faz: 'N', fazRenk: N, zincir: [{ dev: 'sup', etiket: 'ortak dönüş' }], cikti: 'W' },
      ],
      motorEtiket: 'M 1~',
      not: 'U = ana sargı U1-U2 · V = yardımcı sargı Z1-Z2 (C1-C2 kondansatör + SA santrifüj anahtar motor içinde) · W = ortak N.',
    },
  },
  {
    id: 't20',
    name: 'BİR FAZLI, YARDIMCI SARGILI ASENKRON MOTORUN DEVİR YÖNÜNÜN DEĞİŞTİRİLMESİ',
    gorsel: 'Görsel 1.70 (s.78)',
    kisa: 'Ana sargı sabit; yardımcı sargı akım yönü K1/K2 ile değişir: K1 ileri, K2 geri. Elektriksel kilitli.',
    aciklama: [
      'Kurulum motor anahtarını 1 FAZLI yapar. U ana sargı, V yardımcı sargı, W ortak N’dir (TEMRİN 19).',
      'Kumanda elektriksel kilitlidir (TEMRİN 10 ile aynı): b2 ileri→K1, b4 yeşil geri→K2, b1 durdurur; mühürler m1.',
      'Güç girişi: sup.R → e.m1.a (yalnız R; 1 fazda S/T bağlanmaz). Ana sargı iki kontaktörden de beslenir: e.m1.b → c1.x1.a → U ve e.m1.b → c2.x1.a → U.',
      'Yardımcı ileri: e.m1.b → c1.x2.a → V (Z1 yönü). Yardımcı geri: e.m1.b → c2.x2.a → V (Z2 yönü, akım ters).',
      'Ortak nötr: sup.W → sup.Mp. Lambalar: H1 kırmızı, H2 yeşil (ileri), H3 sarı (geri).',
      'Panoda yardımcı sargının tek ucu (V) vardır; yön, hangi kontaktörün çektiğiyle modellenir (K2 = geri).',
    ],
    wires: [
      { a: 'sup.Rc', b: 'e.tc.a', color: K },
      { a: 'e.tc.b', b: 'b1.c1', color: K },
      // ortak hat = b1.c2 (S0 NC çıkış)
      { a: 'b1.c2', b: 'b2.nc', color: K },
      { a: 'b2.no', b: 'c2.k1.a', color: K },
      { a: 'b1.c2', b: 'c1.m1.a', color: K },
      { a: 'c1.m1.b', b: 'c2.k1.a', color: K },
      { a: 'c2.k1.b', b: 'c1.a1', color: K },
      { a: 'b1.c2', b: 'b4.nc', color: K },
      { a: 'b4.no', b: 'c1.k1.a', color: K },
      { a: 'b1.c2', b: 'c2.m1.a', color: K },
      { a: 'c2.m1.b', b: 'c1.k1.a', color: K },
      { a: 'c1.k1.b', b: 'c2.a1', color: K },
      { a: 'c1.a2', b: 'sup.Mp', color: N },
      { a: 'c2.a2', b: 'sup.Mp', color: N },
      { a: 'e.tc.b', b: 'c1.k2.a', color: K },
      { a: 'c1.k2.b', b: 'c2.k2.a', color: K },
      { a: 'c2.k2.b', b: 'ext.fazR', color: K },
      { a: 'ext.gnd', b: 'sup.Mp', color: N },
      { a: 'e.tc.b', b: 'c1.m2.a', color: K },
      { a: 'c1.m2.b', b: 'ext.fazG', color: K },
      { a: 'e.tc.b', b: 'c2.m2.a', color: K },
      { a: 'c2.m2.b', b: 'ext.fazY', color: K },
      // güç girişi 1 faz: yalnız R → e.m1.a (S/T bağlanmaz)
      { a: 'sup.R', b: 'e.m1.a', color: K },
      // güç 1 faz: ana sargı U (K1/K2 x1) · yardımcı V (K1 x2 ileri / K2 x2 geri) · ortak N W→Mp
      { a: 'e.m1.b', b: 'c1.x1.a', color: K },
      { a: 'c1.x1.b', b: 'sup.U', color: K },
      { a: 'e.m1.b', b: 'c2.x1.a', color: K },
      { a: 'c2.x1.b', b: 'sup.U', color: K },
      { a: 'e.m1.b', b: 'c1.x2.a', color: K },
      { a: 'c1.x2.b', b: 'sup.V', color: K },
      { a: 'e.m1.b', b: 'c2.x2.a', color: K },
      { a: 'c2.x2.b', b: 'sup.V', color: K },
      { a: 'sup.W', b: 'sup.Mp', color: N },
    ],
    motorFaz: 1,
    sem: {
      kumanda: [
        {
          cihazlar: [
            { dev: 'sup', etiket: 'F1 (Rc)', tip: 'sigorta' },
            { dev: 'e', etiket: 'OL e.tc', tip: 'termikNC' },
            { dev: 'b1', etiket: 'S0 (b1) NC', tip: 'butonNC' },
            { dev: 'b2', etiket: 'İleri (b2) NO', tip: 'butonNO' },
            { dev: 'c2', etiket: 'K2 NC kilit', tip: 'kontakNC' },
            { dev: 'c1', etiket: 'K1', tip: 'bobin' },
          ],
        },
        {
          cihazlar: [
            { dev: 'b4', etiket: 'Geri (b4) NO yeşil', tip: 'butonNO' },
            { dev: 'c1', etiket: 'K1 NC kilit', tip: 'kontakNC' },
            { dev: 'c2', etiket: 'K2', tip: 'bobin' },
          ],
        },
        {
          baslik: 'H1 kırmızı · H2 yeşil (ileri) · H3 sarı (geri)',
          cihazlar: [
            { dev: 'c1', etiket: 'K1 NC k2', tip: 'kontakNC' },
            { dev: 'c2', etiket: 'K2 NC k2', tip: 'kontakNC' },
            { dev: 'ext', etiket: 'H1', tip: 'lamba' },
          ],
        },
      ],
      guc: [
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x1 ana' }, { dev: 'c2', etiket: 'K2 x1 ana' }], cikti: 'U' },
        { faz: 'R', fazRenk: K, zincir: [{ dev: 'e', etiket: 'e.m1' }, { dev: 'c1', etiket: 'K1 x2 yrd. ileri' }, { dev: 'c2', etiket: 'K2 x2 yrd. geri' }], cikti: 'V' },
        { faz: 'N', fazRenk: N, zincir: [{ dev: 'sup', etiket: 'ortak dönüş' }], cikti: 'W' },
      ],
      motorEtiket: 'M 1~',
      not: 'Yön yardımcı sargı akımıyla değişir: K1 = Z1 ileri, K2 = Z2 geri. Ana sargıda akım U1-U2 yönünde sabit kalır.',
    },
  },
];

export function presetCables(p: Preset): Cable[] {
  return p.wires.map((w, i) => ({ id: `pk${p.id}_${i}`, a: w.a, b: w.b, color: w.color }));
}

export function presetById(id: string | null): Preset | undefined {
  return id ? PRESETS.find((p) => p.id === id) : undefined;
}
