// Kumanda ve Kontrol Atölyesi — simülasyon motoru
//
// Çalışma mantığı:
//  1. Kablolar + o an kapalı cihaz kontakları bir graf oluşturur.
//  2. Her besleme noktasından (kesici çıkışları) o potansiyelin (L1/L2/L3/N)
//     ulaştığı uçlar BFS ile bulunur.
//  3. Bobinler "faz + nötr" kuralına göre enerjilenir; bobin değişince kontak
//     konumları değişir; graf tekrar çözülür — çözüm durana kadar (en çok 12 adım).
//  4. Zaman rölesi (ZR) gerçek zamanlı çalışır: 'düz' mod enerjiliyken sayar,
//     gecikme sonunda kontak kapanır; 'ters' mod (off-delay) enerjide anında
//     kapanır, enerjisi kesildikten sonra gecikme kadar kapalı kalır.
//  5. Termik röle atınca yardımcı NC kontakları (e.tc + e.tn) açılır; ana faz
//     köprüleri (e.m1-m3) kapalı kalmaya devam eder (gerçek kart davranışı).
//     Termik durumu mağazadan (SolveArgs.termikArmed) gelir — tek doğruluk kaynağı.

import type { ContactEdge, DeviceRuntime, MotorFaz, Pot, SimOutput, TimerConfig } from './model';
import { PHASES } from './model';

/** Bobin durumları (frame'ler arasında saklanır) */
export interface CoilState {
  c1: boolean; c2: boolean; c3: boolean; c4: boolean; d1: boolean;
}

/** Motorun döndüğü yön: 1 = ileri, -1 = geri, 0 = durdu (yön anlamsız) */
export type MotorDir = 1 | 0 | -1;

export interface SolveProbes {
  /** Sabit indikatör lambalarının besleme uçları (faz varsa yanar) */
  indicators: { red: string; green: string; yellow: string; ctrl: string };
  /** Beyaz lamba: iki ucu ayrı — faz+nötr gerekir */
  lamp5: readonly [string, string];
  /** Harici sinyal lambası: faz ucu + ortak toprak ucu */
  ext: { yellow: string; red: string; green: string; gnd: string };
  /** Motor üç fazlı beslenir: [U, V, W] uçları */
  motor: readonly [string, string, string];
  /** Bobin uçları: [A1, A2] */
  coils: {
    c1: readonly [string, string];
    c2: readonly [string, string];
    c3: readonly [string, string];
    c4: readonly [string, string];
    d1: readonly [string, string];
    zr: readonly [string, string];
  };
}

export interface SolveArgs {
  /** Öğrenci kabloları — her zaman iletenkenarlar */
  wires: readonly { a: string; b: string }[];
  /** Cihaz kontakları — bobin/ZR/termik durumuna göre ileten */
  contacts: (coils: CoilState, zrClosed: boolean, termikArmed: boolean) => ContactEdge[];
  /** Termik röle durumu — mağazadan beslenir (tek doğruluk kaynağı) */
  termikArmed: boolean;
  /** Besleme uçları (kesici kapalıysa listededir) */
  sources: readonly { tid: string; pot: Pot }[];
  /** Bu çözümde geçen süre (ms) — ZR sayacı için */
  dtMs: number;
  /** ZR zaman rölesi ayarı */
  zr: TimerConfig;
  /** Motor tipi — 1 fazlı kipte U/V/W yorum değişir (aşağıdaki motor çözümü) */
  motorFaz: MotorFaz;
  probes: SolveProbes;
}

const FORWARD_ORDERS: ReadonlySet<string> = new Set(['L1,L2,L3', 'L2,L3,L1', 'L3,L1,L2']);
const REVERSE_ORDERS: ReadonlySet<string> = new Set(['L1,L3,L2', 'L3,L2,L1', 'L2,L1,L3']);

const sameCoils = (a: CoilState, b: CoilState): boolean =>
  a.c1 === b.c1 && a.c2 === b.c2 && a.c3 === b.c3 && a.c4 === b.c4 && a.d1 === b.d1;

export class RelayEngine {
  coils: CoilState = { c1: false, c2: false, c3: false, c4: false, d1: false };
  zrElapsed = 0;
  zrClosed = false;
  /** 'ters' modda enerji kesildikten sonra kontağın kapalı kalacağı kalan süre (ms) */
  zrTail = 0;
  /** Aktif ZR kipi — kip değişince iç ZR durumu sıfırlanır */
  private zrMode: TimerConfig['mode'] | null = null;
  /** ters kipte enerji kesilip tail sayarken re-enerjilemeyi ayırt eder */
  private zrHolding = false;
  /** Çakışan bobinlerin frame'den frame'e ters döndürülmesi (görünür çakışma) */
  private chatterFlip = false;
  /** SA modeli: yardımcı sargı yalnız kalkışta gereklidir; kalkış kilitlenince ana sargı taşır */
  private auxLatchedOut = false;
  /** Bir fazlı motorun kalkış anında donan yönü */
  private dirLatched: MotorDir = 0;
  /** Önceki karede bir fazlı motor dönüyor muydu (kalkış geçişini bulmak için) */
  private motor1WasRunning = false;

  reset(): void {
    this.coils = { c1: false, c2: false, c3: false, c4: false, d1: false };
    this.zrElapsed = 0;
    this.zrClosed = false;
    this.zrTail = 0;
    this.zrMode = null;
    this.zrHolding = false;
    this.chatterFlip = false;
    this.auxLatchedOut = false;
    this.dirLatched = 0;
    this.motor1WasRunning = false;
  }

  solve(args: SolveArgs): SimOutput {
    const dev: DeviceRuntime = {
      contactors: { c1: this.coils.c1, c2: this.coils.c2, c3: this.coils.c3, c4: this.coils.c4 },
      d1: this.coils.d1,
      zr: { energized: false, elapsed: this.zrElapsed, closed: this.zrClosed },
      termik: { armed: args.termikArmed },
    };

    // --- 1) Kablolar sabit graf: her adımda kontaklar yeniden kurulur ---
    const adj = new Map<string, string[]>();
    const link = (a: string, b: string): void => {
      if (a === b) return;
      let list = adj.get(a);
      if (!list) adj.set(a, list = []);
      if (!list.includes(b)) list.push(b);
      list = adj.get(b);
      if (!list) adj.set(b, list = []);
      if (!list.includes(a)) list.push(a);
    };
    for (const w of args.wires) link(w.a, w.b);

    // --- 2) Bobin çözümleninceye kadar graf + BFS tekrar edilir ---
    let reach: Map<string, Set<Pot>> = new Map();
    let throughReach: Map<string, Set<Pot>> = new Map();
    let noPoleReach: Map<string, Set<Pot>> = new Map();
    let reachByPole: Array<Map<string, Set<Pot>>> = [];
    let fullGraph: Map<string, string[]> = new Map();
    let unstable = false;
    let prev: CoilState = this.coils;
    for (let iter = 0; iter < 12; iter++) {
      const solved = this.reachable(adj, args.contacts(this.coils, this.zrClosed, args.termikArmed), args.sources);
      reach = solved.reach;
      throughReach = solved.throughE;
      noPoleReach = solved.noPoleReach;
      reachByPole = solved.reachByPole;
      fullGraph = solved.full;
      const energize = makeEnergizer(reach);
      const next: CoilState = {
        c1: energize(...args.probes.coils.c1),
        c2: energize(...args.probes.coils.c2),
        c3: energize(...args.probes.coils.c3),
        c4: energize(...args.probes.coils.c4),
        d1: energize(...args.probes.coils.d1),
      };
      const stable = sameCoils(next, this.coils);
      prev = this.coils;
      this.coils = next;
      dev.contactors = { c1: next.c1, c2: next.c2, c3: next.c3, c4: next.c4 };
      dev.d1 = next.d1;
      if (stable) break;
      if (iter === 11) unstable = true;
    }
    if (unstable) {
      // Çözüm 12 adımda oturmadı (bobin kendi NC kontağıyla besleniyordu vb.):
      // gerçek panoda bu devre ÇAKAR — armatür hızla çeker/düşer. Görünür kıl-
      // mak için son adımda hâlâ değişen bobinler her çözümde (frame'de) ters
      // çevrilir: kontaktör kare dalga ile çakar (yaklaşık 30 Hz).
      this.chatterFlip = !this.chatterFlip;
      if (this.chatterFlip) {
        for (const k of ['c1', 'c2', 'c3', 'c4', 'd1'] as const) {
          if (prev[k] !== this.coils[k]) this.coils[k] = !this.coils[k];
        }
        dev.contactors = { c1: this.coils.c1, c2: this.coils.c2, c3: this.coils.c3, c4: this.coils.c4 };
        dev.d1 = this.coils.d1;
      }
      // SON bobin durumuyla kontak grafiğini bir kez daha kur — böylece
      // pot/lamba/motor çıktıları görüntülenen bobinlerle tutarlı kalır.
      const solved = this.reachable(adj, args.contacts(this.coils, this.zrClosed, args.termikArmed), args.sources);
      reach = solved.reach;
      throughReach = solved.throughE;
      noPoleReach = solved.noPoleReach;
      reachByPole = solved.reachByPole;
      fullGraph = solved.full;
    }

    // --- 3) Zaman rölesi zamanlaması (gerçek zaman, frame başına bir kez) ---
    //  düz  (on-delay):  enerjide sayaç akar; delayMs sonunda kontak kapanır,
    //                    enerji kesilince sayaç ve kontak sıfırlanır.
    //  ters (off-delay): enerjide kontak HEMEN kapanır; enerji kesilince
    //                    delayMs kadar kapalı kalır, sonra açılır.
    const zrClosedBefore = this.zrClosed; // relaxation'da kullanılan kontak değeri
    const zrEn = makeEnergizer(reach)(...args.probes.coils.zr);
    // Kip değişimi (düz↔ters): iç ZR durumunu sıfırla — eski tail yeni kipe sızmasın
    if (this.zrMode !== args.zr.mode) {
      this.zrMode = args.zr.mode;
      this.zrElapsed = 0;
      this.zrTail = 0;
      this.zrClosed = false;
      this.zrHolding = false;
    }
    if (args.zr.mode === 'düz') {
      if (zrEn) {
        this.zrElapsed += args.dtMs;
        this.zrClosed = this.zrElapsed >= args.zr.delayMs;
      } else {
        this.zrElapsed = 0;
        this.zrClosed = false;
      }
      dev.zr = { energized: zrEn, elapsed: this.zrElapsed, closed: this.zrClosed };
    } else {
      if (zrEn) {
        if (this.zrHolding) this.zrElapsed = 0; // tail'lerken yeniden enerjilendi → yeni sayım
        this.zrHolding = false;
        this.zrElapsed += args.dtMs;
        this.zrTail = args.zr.delayMs; // enerjiliyken tutma süresi hep taze
        this.zrClosed = true;
      } else if (this.zrTail > 0) {
        this.zrHolding = true;
        this.zrTail -= args.dtMs;
        this.zrClosed = true;
        if (this.zrTail <= 0) {
          this.zrTail = 0;
          this.zrElapsed = 0;
          this.zrClosed = false;
        }
      } else {
        this.zrClosed = false;
        this.zrElapsed = 0;
      }
      dev.zr = {
        energized: zrEn,
        elapsed: zrEn ? this.zrElapsed : this.zrTail, // enerjide sayaç, tutarken kalan süre
        closed: this.zrClosed,
      };
    }
    // ZR kontağı bu karede değiştiyse: devre eşdeğerini yeniden kur — lamba/
    // motor/pot çıktıları YENİ kontakla aynı karede gelsin (1 kare gecikme yok).
    if (this.zrClosed !== zrClosedBefore) {
      const solved = this.reachable(adj, args.contacts(this.coils, this.zrClosed, args.termikArmed), args.sources);
      reach = solved.reach;
      throughReach = solved.throughE;
      noPoleReach = solved.noPoleReach;
      reachByPole = solved.reachByPole;
      fullGraph = solved.full;
    }

    // --- 4) Lamba / motor çıktıları ---
    const hasPhase = (t: string): boolean =>
      reach.get(t)?.has('L1') === true || reach.get(t)?.has('L2') === true || reach.get(t)?.has('L3') === true;
    // Beyaz lamba (5): iki ucu son grafikte bağlı olmalı ve faz+nötr taşımalı.
    const lampConnected = ((): boolean => {
      const [a, b] = args.probes.lamp5;
      const seen = new Set<string>([a]);
      const q: string[] = [a];
      while (q.length) {
        const cur = q.shift()!;
        if (cur === b) return true;
        for (const nx of fullGraph.get(cur) ?? []) {
          if (!seen.has(nx)) {
            seen.add(nx);
            q.push(nx);
          }
        }
      }
      return seen.has(b);
    })();
    const lamps = {
      red: hasPhase(args.probes.indicators.red),
      green: hasPhase(args.probes.indicators.green),
      yellow: hasPhase(args.probes.indicators.yellow),
      ctrl: hasPhase(args.probes.indicators.ctrl),
      white: lampConnected && (hasPhase(args.probes.lamp5[0]) && reach.get(args.probes.lamp5[1])?.has('N') === true ||
             hasPhase(args.probes.lamp5[1]) && reach.get(args.probes.lamp5[0])?.has('N') === true),
    };
    // Harici sinyal lambaları simetrik: lambaden faz+N hangi uçtan gelirse
    // gelsin yanmalıdır (gerçekte kutup yönü önemsiz).
    const extEn = makeEnergizer(reach);
    const eg = args.probes.ext;
    const ext = {
      yellow: extEn(eg.yellow, eg.gnd),
      red: extEn(eg.red, eg.gnd),
      green: extEn(eg.green, eg.gnd),
    };

    // Motor: üç uçta da faz olmalı; faz sırası yönü belirler. Gerçek üç fazlı
    // asenkron motor hem ileri hem geri (döngüsel) sırada döner; birbiriyle
    // tekrar eden faz dizisi (ör. L1,L1,L2) ise motor dönmez.
    // Bir fazlı yardımcı sargılı motorda (TEMRİN 19/20) uçlar şöyledir:
    // U ana sargı, V yardımcı sargı (kondansatör C + santrifüj SA motor
    // içinde modellenir), W ortak nötr dönüşü. Motor ana+yardımcı aynı
    // fazda ve W'den N dönüşü varken kalkar; yön yardımcı akımın yönüyle
    // değişir — pano yardımcı sargıya tek uç (V) verir, o yüzden yön V'yi
    // besleyen kapalı x2 kontağından okunur (c2.x2 yolu ve c1.x2 yolu yoksa geri).
    // SA modeli: yardımcı sargı yalnız kalkışta gereklidir; kalkıştan sonra
    // ana sargı + N dönüşü taşır ve yön kalkış değerinde donar.
    const [u, v, w] = args.probes.motor;
    const up = firstPhase(reach, u);
    const vp = firstPhase(reach, v);
    const wp = firstPhase(reach, w);
    const wHasN = reach.get(w)?.has('N') === true;
    const anyKontaktor1 =
      dev.contactors.c1 || dev.contactors.c2 || dev.contactors.c3 || dev.contactors.c4;
    let motorOut: SimOutput['motor'] | null = null;
    if (args.motorFaz !== 1) {
      // Tip değişince SA kilidi ve donmuş yön yeni kipe sızmasın
      this.auxLatchedOut = false;
      this.dirLatched = 0;
      this.motor1WasRunning = false;
    }
    if (args.motorFaz === 1) {
      const phasesOf = (t: string): Pot[] => PHASES.filter((p) => reach.get(t)?.has(p));
      const uPh = phasesOf(u);
      const vPh = phasesOf(v);
      const wPh = phasesOf(w);
      const uHasN = reach.get(u)?.has('N') === true;
      const vHasN = reach.get(v)?.has('N') === true;
      const auxContactor = dev.contactors.c1 || dev.contactors.c2;
      // Tam potansiyel kümeleri: U ve V tek ve aynı fazı taşır, U/V'de N yoktur,
      // W'de faz yoktur ve W'den N dönüşü vardır.
      const running1 =
        uPh.length === 1 && vPh.length === 1 && uPh[0] === vPh[0] &&
        wp === null && wPh.length === 0 && wHasN && !uHasN && !vHasN;
      // SA modeli: yardımcı sargı kalkışta gereklidir. Kontaktörle kalkan motor
      // kilitlenir; sonrasında ana sargı + N dönüşü taşır. Yardımcı besleme
      // kaybı (vPh boş) tek başına motoru durdurmaz; V'de farklı ya da çoklu
      // faz veya N varsa motor yine durur.
      if (running1 && auxContactor) this.auxLatchedOut = true;
      const running1Eff = this.auxLatchedOut
        ? uPh.length === 1 && !uHasN && wPh.length === 0 && wp === null && wHasN &&
          (vPh.length === 0 || (vPh.length === 1 && vPh[0] === uPh[0] && !vHasN))
        : running1;
      // Yön: V'den tam grafikte (kablolar + kapalı kontaklar) c1.x2 kenarı
      // geçilmeden c2.x2 kenarı geçiliyorsa geri, değilse ileri. Kenar yalnız
      // kontaktör çekiliyken kapalıdır; bu nedenle t20'de yalnız çekili
      // kontaktörün x2 kenarı V yolundadır.
      const feedsAuxVia = (k: 'c1' | 'c2'): boolean => {
        const a = `${k}.x2.a`;
        const b = `${k}.x2.b`;
        const seen = new Set<string>([v]);
        const q: string[] = [v];
        while (q.length) {
          const cur = q.shift()!;
          for (const nx of fullGraph.get(cur) ?? []) {
            if ((cur === a && nx === b) || (cur === b && nx === a)) return true;
            if (!seen.has(nx)) {
              seen.add(nx);
              q.push(nx);
            }
          }
        }
        return false;
      };
      const dirNow: MotorDir = feedsAuxVia('c2') && !feedsAuxVia('c1') ? -1 : 1;
      if (running1Eff && !this.motor1WasRunning) this.dirLatched = dirNow;
      this.motor1WasRunning = running1Eff;
      // Motor durdu ve ana sargıda besleme kalmadıysa kilit ve yön sıfırlanır
      if (!anyKontaktor1 && !running1Eff && up === null) {
        this.auxLatchedOut = false;
        this.dirLatched = 0;
      }
      const distinctPhases1 = new Set<Pot>([...uPh, ...vPh, ...wPh]).size;
      // ana sargı enerjili ama motor kalkmadı (yardımcı/nötr eksik) → kilitli uğultu
      const faultPhases1 = !running1Eff && distinctPhases1 >= 2;
      const faultNeutral1 = !running1Eff && up !== null && wHasN;
      motorOut = {
        running: running1Eff,
        dir: (running1Eff ? this.dirLatched : 0) as MotorDir,
        // W→Mp kalıcı kablosu wHasN'i hep doğru yapar; yoksa motor dururken bile "faz eksik" görünür
        missingPhase: !running1Eff && (up !== null || vp !== null || wp !== null),
        overCurrent: !(this.auxLatchedOut && running1Eff) && (faultPhases1 || faultNeutral1),
        throughE: false, // aşağıda gerçek throughE ile değiştirilir
        stallTripDelayMs: faultPhases1 ? 2000 : 6000,
        directFeed: running1Eff && !anyKontaktor1,
      };
    }
    const all = up !== null && vp !== null && wp !== null;
    const distinct = all ? new Set([up, vp, wp]).size === 3 : false;
    const seq = all ? `${up},${vp},${wp}` : '';
    const fwd = all && distinct && FORWARD_ORDERS.has(seq);
    const bwd = all && distinct && REVERSE_ORDERS.has(seq);
    const running = motorOut ? motorOut.running : fwd || bwd;
    // Sargı akımı modeli (ters-zaman kaba sınıflandırma):
    //  • uçlarda ≥2 FARKLI faz ve motor dönmüyor (faz-faz hatası / kilitli rotor):
    //    akım ~5×In → termik ~2 sn'de atar.
    //  • ≥1 faz VE bir terminalde N: akım L→sargı→star→sargı→N yolunu tamamlar
    //    (iki sargı seri, ~2.5×In) → termik ~6 sn'de atar.
    //  • yalnız 1 faz (nötr yok): dönüş yolu yok → akım yok → termik ısınmaz.
    //  • ÇAKIŞMA: faz-faz ve faz-nötr koşulları aynı anda mümkünse EN KÖTÜ
    //    (en hızlı) sınıf geçerli → 2 sn (faultNeutral'dan üstün alır).
    const distinctPhases = new Set([up, vp, wp].filter((p): p is Pot => p !== null)).size;
    const neutralReturn = [u, v, w].some((tid) => reach.get(tid)?.has('N') === true);
    const faultPhases = !running && distinctPhases >= 2;
    const faultNeutral = !running && distinctPhases >= 1 && neutralReturn;
    // Kontaktör çekili değilken motor dönüyorsa U/V/W doğrudan besleniyordur:
    // stop butonu ve termik röle motoru durduramaz (kontaktör baypas).
    const anyContactor =
      dev.contactors.c1 || dev.contactors.c2 || dev.contactors.c3 || dev.contactors.c4;
    const directFeed = running && !anyContactor;
    const motorThroughE = [u, v, w].some((tid) => (throughReach.get(tid)?.size ?? 0) > 0);
    const motor: SimOutput['motor'] = motorOut ? { ...motorOut, throughE: motorThroughE } : {
      running,
      dir: (all && distinct ? (fwd ? 1 : -1) : 0) as MotorDir,
      missingPhase: (!all && (up !== null || vp !== null || wp !== null)) || (all && !distinct),
      overCurrent: faultPhases || faultNeutral,
      throughE: motorThroughE,
      stallTripDelayMs: faultPhases ? 2000 : 6000,
      directFeed,
    };

    // --- 5) Kısa devre tespiti: aynı uçta çakışan potansiyeller ---
    // X–X2 köprüsü beyaz lamba devresidir: iki uç bağlı ve yalnız L1/N varsa
    // kısa devre sayılmaz.
    const [lampA, lampB] = args.probes.lamp5;
    const onlyL1N = (tid: string): boolean => {
      const set = reach.get(tid);
      return !set || (!set.has('L2') && !set.has('L3'));
    };
    const lampExempt = lampConnected && onlyL1N(lampA) && onlyL1N(lampB);
    const shorts: string[] = [];
    for (const [tid, set] of reach) {
      if ((tid === lampA || tid === lampB) && lampExempt) continue;
      const nPhases = PHASES.filter((p) => set.has(p)).length;
      const hasN = set.has('N');
      if (nPhases >= 2 || (nPhases >= 1 && hasN)) shorts.push(tid);
    }
    // Spur koruması kutba göre uygulanır: P yalnız X kutbundan ulaştıysa
    // ve Q kutupsuz grafikte X girişinde (e.mX.a) zaten yoksa çakışma
    // kutuptan geçer. Küresel çift kümesi kullanılmaz: X–X2 köprüsü
    // L1|N çiftini her yerde bastırmamalı, gerçek arıza kutuptan geçer.
    const POLE_INPUTS = ['e.m1.a', 'e.m2.a', 'e.m3.a'] as const;
    const POLE_OUTPUTS = ['e.m1.b', 'e.m2.b', 'e.m3.b'] as const;
    const shortsThroughE: string[] = [];
    for (const tid of shorts) {
      const set = reach.get(tid);
      if (!set) continue;
      const phasesPresent = PHASES.filter((p) => set.has(p));
      const conflict = new Set<Pot>();
      if (phasesPresent.length >= 1) {
        for (const p of phasesPresent) conflict.add(p);
        if (set.has('N')) conflict.add('N');
      }
      let qualified = false;
      for (let pole = 0; pole < POLE_INPUTS.length && !qualified; pole++) {
        const atInput = noPoleReach.get(POLE_INPUTS[pole]);
        const atOutput = noPoleReach.get(POLE_OUTPUTS[pole]);
        for (const p of conflict) {
          if (qualified) break;
          // P yalnız girişten (a) çıkışa (b) geçen kutupta sayılır:
          // çıkışta zaten olan potansiyel a ucunda geri beslemedir.
          const viaPole = (reachByPole[pole]?.get(tid)?.has(p) ?? false) &&
            !(noPoleReach.get(tid)?.has(p) ?? false) &&
            !(atOutput?.has(p) ?? false);
          if (!viaPole) continue;
          for (const q of conflict) {
            if (q !== p && !(atInput?.has(q) ?? false)) qualified = true;
          }
        }
      }
      if (qualified) shortsThroughE.push(tid);
    }

    const pot = new Map<string, Pot[]>();
    for (const [k, set] of reach) pot.set(k, [...set].sort());

    return { pot, dev, lamps, ext, motor, shorts, shortsThroughE, unstable };
  }

  /** Bir potansiyelin graf üzerinde ulaştığı tüm uçlar.
   *  throughE: P tam ulaşımda var ama kutupsuz ulaşımda yoksa P uca ancak
   *  ana kutuplardan (birden çok kutup seri de olabilir) geçerek ulaşır.
   *  reachByPole[X] kutupsuz graf + yalnız X kutbu kenarıdır (X = m1, m2,
   *  m3) ve yalnız shortsThroughE kutup-başına korumasında kullanılır. */
  private reachable(
    adj: Map<string, string[]>,
    contacts: ContactEdge[],
    sources: readonly { tid: string; pot: Pot }[],
  ): {
    reach: Map<string, Set<Pot>>;
    throughE: Map<string, Set<Pot>>;
    noPoleReach: Map<string, Set<Pot>>;
    reachByPole: Array<Map<string, Set<Pot>>>;
    full: Map<string, string[]>;
  } {
    // Temel graf (kablolar) kopyalanır; kapalı kontaklar üzerine eklenir
    const full = new Map<string, string[]>();
    for (const [k, list] of adj) full.set(k, [...list]);
    const link = (a: string, b: string): void => {
      if (a === b) return;
      let list = full.get(a);
      if (!list) full.set(a, list = []);
      if (!list.includes(b)) list.push(b);
      list = full.get(b);
      if (!list) full.set(b, list = []);
      if (!list.includes(a)) list.push(a);
    };
    for (const c of contacts) if (c.closed) link(c.a, c.b);

    const addPot = (map: Map<string, Set<Pot>>, t: string, p: Pot): void => {
      let set = map.get(t);
      if (!set) map.set(t, set = new Set());
      set.add(p);
    };
    const POLES: ReadonlyArray<readonly [string, string]> = [
      ['e.m1.a', 'e.m1.b'],
      ['e.m2.a', 'e.m2.b'],
      ['e.m3.a', 'e.m3.b'],
    ];
    const poleIndex = (a: string, b: string): number => {
      for (let i = 0; i < POLES.length; i++) {
        if ((a === POLES[i][0] && b === POLES[i][1]) || (a === POLES[i][1] && b === POLES[i][0])) return i;
      }
      return -1;
    };
    // allowPole(i): i kutbu bu ulaşımda kullanılabilir mi
    const spread = (
      allowPole: (pole: number) => boolean,
      out: Map<string, Set<Pot>>,
    ): void => {
      for (const s of sources) {
        addPot(out, s.tid, s.pot);
        const seen = new Set<string>([s.tid]);
        const q: string[] = [s.tid];
        while (q.length) {
          const cur = q.shift()!;
          for (const nx of full.get(cur) ?? []) {
            const pole = poleIndex(cur, nx);
            const isWire = adj.get(cur)?.includes(nx) ?? false;
            if (pole >= 0 && !allowPole(pole) && !isWire) continue;
            addPot(out, nx, s.pot);
            if (!seen.has(nx)) {
              seen.add(nx);
              q.push(nx);
            }
          }
        }
      }
    };

    const reach = new Map<string, Set<Pot>>();
    spread(() => true, reach);
    const noPoleReach = new Map<string, Set<Pot>>();
    spread(() => false, noPoleReach);
    const reachByPole = POLES.map((_, pole) => {
      const byPole = new Map<string, Set<Pot>>();
      spread((i) => i === pole, byPole);
      return byPole;
    });
    const throughE = new Map<string, Set<Pot>>();
    for (const [tid, set] of reach) {
      for (const p of set) {
        if (!(noPoleReach.get(tid)?.has(p) ?? false)) addPot(throughE, tid, p);
      }
    }
    return { reach, throughE, noPoleReach, reachByPole, full };
  }
}

function makeEnergizer(reach: Map<string, Set<Pot>>): (a: string, b: string) => boolean {
  const has = (t: string, p: Pot): boolean => reach.get(t)?.has(p) === true;
  return (a, b) => {
    if (!reach.has(a) || !reach.has(b)) return false;
    const aPhase = PHASES.some((p) => has(a, p));
    const bPhase = PHASES.some((p) => has(b, p));
    return (aPhase && has(b, 'N')) || (bPhase && has(a, 'N'));
  };
}

function firstPhase(reach: Map<string, Set<Pot>>, t: string): Pot | null {
  const set = reach.get(t);
  if (!set) return null;
  for (const p of PHASES) if (set.has(p)) return p;
  return null;
}

