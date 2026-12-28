// Simülasyon modeli — pano elemanlarının elektriksel davranış tanımları

export type Pot = 'L1' | 'L2' | 'L3' | 'N';

/** Motor tipi: 3 = üç fazlı (R/S/T → U/V/W), 1 = bir fazlı yardımcı sargılı
 *  (U ana sargı, V yardımcı sargı C+SA iç model, W ortak nötr dönüşü) */
export type MotorFaz = 1 | 3;

export const PHASES: readonly Pot[] = ['L1', 'L2', 'L3'];

export interface Wire {
  id: string;
  a: string; // terminal ıd
  b: string;
  color: string; // kablo rengi (hex)
}

export interface Breakers {
  motor: boolean;    // 3 fazlı motor kesicisi (R-S-T besleme)
  control: boolean;  // tek fazlı kontrol kesicisi (R-Mp besleme)
}

export interface Buttons {
  b1: boolean; b2: boolean; b3: boolean; b4: boolean;
}

/** Aynı anda ileten iki uçlu kontak tanımı */
export interface ContactEdge {
  a: string;
  b: string;
  closed: boolean;
}

export interface DeviceRuntime {
  contactors: Record<'c1' | 'c2' | 'c3' | 'c4', boolean>; // bobin enerjili mi
  d1: boolean;
  zr: { energized: boolean; elapsed: number; closed: boolean };
  termik: { armed: boolean }; // atmadı = armed
}

export interface TimerConfig {
  delayMs: number;
  mode: 'düz' | 'ters'; // düz: enerjide gecikmeli kapanır (on-delay); ters: enerjide hemen kapanır, enerjiden sonra gecikmeli açılır (off-delay)
}

export interface AnalogReading {
  volts: number;
  amps: number;
  watts: number;
  drop: number;
  dir: 1 | -1;
}

export interface AnalogOutput {
  cables: Record<string, AnalogReading>;
  components: Record<string, AnalogReading>;
  byPair?: Record<string, number>;
}

export interface SimOutput {
  /** terminal → ulaşılabilen potansiyeller */
  pot: Map<string, Pot[]>;
  /** kısa devre: aynı uçta iki çakışan potansiyel birbirine değer */
  shorts: string[];
  /** termik ana kutbundan (e.m1-m3.a→b) gelen çakışan potansiyelli kısa devre uçları */
  shortsThroughE: string[];
  /** cihaz durumları (görsel + SimOutput'larda kullanılır) */
  dev: DeviceRuntime;
  /** sabit indikatör lambaları (1-4.) + beyaz lamba (5) */
  lamps: { red: boolean; green: boolean; yellow: boolean; ctrl: boolean; white: boolean };
  /** harici sinyal lambası LED'leri */
  ext: { yellow: boolean; red: boolean; green: boolean };
  /** motor */
  motor: {
    running: boolean;
    dir: 1 | 0 | -1;
    missingPhase: boolean;
    overCurrent: boolean;
    /** U/V/W uçlarından en az biri potansiyeli termik ana kutbundan aldı */
    throughE: boolean;
    stallTripDelayMs: number;
    /** Motor kontaktör çekili değilken de dönüyor: U/V/W doğrudan besleniyor. */
    directFeed: boolean;
  };
  /** bobin relaxation 12 adımda oturmadı (kontaktör çakması — devre salınıyor) */
  unstable: boolean;
  /** Analog akım çözümü — her kablo ve bileşen için okumalar */
  analog?: AnalogOutput;
}
