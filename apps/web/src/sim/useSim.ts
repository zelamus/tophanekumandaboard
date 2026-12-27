// RAF döngüsü: kablolara + cihaz durumlarına göre RelayEngine.solve çağrılır.
// Akım termik ana kutbundan geçerse kısa devre termiği atar (e.tc açılır).
// Motor faz hatası (sargı akımı, akım e.m kutbundan geçerse): faz-faz ~2 sn,
// faz-nötr dönüş yolu ~6 sn içinde termik atar (ters-zaman kaba sınıflandırma).

import { useEffect, useRef } from 'react';
import { RelayEngine } from './engine';
import type { ContactEdge, Pot } from './model';
import { A, getState } from '../store';
import type { CoilState, SolveProbes } from './engine';
import { solveAnalog } from './analog';

const PROBES: SolveProbes = {
  // R/S/T lambaları besleme uçlarını izler: paket şalter VE F3 (motor kesicisi)
  // birlikte açıkken yanar (RST kaynakları ikisine de bağlı, aşağıya bakın).
  indicators: { red: 'sup.R', green: 'sup.S', yellow: 'sup.T', ctrl: 'sup.Rc' },
  lamp5: ['sup.X', 'sup.X2'],
  ext: { yellow: 'ext.fazY', red: 'ext.fazR', green: 'ext.fazG', gnd: 'ext.gnd' },
  motor: ['sup.U', 'sup.V', 'sup.W'],
  coils: {
    c1: ['c1.a1', 'c1.a2'],
    c2: ['c2.a1', 'c2.a2'],
    c3: ['c3.a1', 'c3.a2'],
    c4: ['c4.a1', 'c4.a2'],
    d1: ['d1.a1', 'd1.a2'],
    zr: ['d2.a1', 'd2.a2'],
  },
};

const SWITCHES = ['b1', 'b2', 'b3', 'b4'] as const;
const COILS = ['c1', 'c2', 'c3', 'c4'] as const;

/** Cihaz iç bağlantılarını (kontakları) kurar.
 *  NOT: termik durumu mağazada tutulur (A.termikArm/termikTrip) ve mağazadan
 *  solve'a (termikArmed) geçer — tek doğruluk kaynağı.
 *  Termik yedek kontakları: tn + tc (95-96 NC) attığında ikisi de açılır. */
function deviceContacts(coils: CoilState, zrClosed: boolean, termikArmed: boolean): ContactEdge[] {
  const s = getState();
  const edges: ContactEdge[] = [];

  // butonlar: iki DİKEY kontak bloğu. Sol sütun c1↔c2 = NC (basılı değilken
  // kapalı), sağ sütun nc↔no = NO (basılıyken kapalı). Çapraz uçlar (c1↔no,
  // c2↔no, c1↔nc) KAPALI DEĞİLDİR — buton içinde böyle bir köprü yoktur.
  for (const b of SWITCHES) {
    const pressed = s.pressed[b];
    edges.push({ a: `${b}.c1`, b: `${b}.c2`, closed: !pressed });
    edges.push({ a: `${b}.nc`, b: `${b}.no`, closed: pressed });
  }

  // e — termik röle (95-96 NC: attığında AÇILIR)
  edges.push({ a: 'e.tn.a', b: 'e.tn.b', closed: termikArmed });
  edges.push({ a: 'e.tc.a', b: 'e.tc.b', closed: termikArmed });
  for (const m of ['m1', 'm2', 'm3'] as const) {
    edges.push({ a: `e.${m}.a`, b: `e.${m}.b`, closed: true });
  }

  // d1 — takma röle
  edges.push({ a: 'd1.com', b: 'd1.nc', closed: !coils.d1 });
  edges.push({ a: 'd1.com', b: 'd1.no', closed: coils.d1 });

  // d2 — zaman rölesi (ZR)
  edges.push({ a: 'd2.no.a', b: 'd2.no.b', closed: zrClosed });
  for (const r of ['c1', 'c2'] as const) {
    edges.push({ a: `d2.${r}.com`, b: `d2.${r}.no`, closed: zrClosed });
    edges.push({ a: `d2.${r}.com`, b: `d2.${r}.nc`, closed: !zrClosed });
  }

  // kontaktörler
  for (const k of COILS) {
    const on = coils[k];
    for (const c of ['m1', 'm2', 'x1', 'x2', 'x3'] as const) {
      edges.push({ a: `${k}.${c}.a`, b: `${k}.${c}.b`, closed: on });
    }
    for (const c of ['k1', 'k2'] as const) {
      edges.push({ a: `${k}.${c}.a`, b: `${k}.${c}.b`, closed: !on });
    }
  }

  // Güç beslemesi pano içinde KÖPRÜLENMEZ: R/S/T → e.m*.a hattı öğrenci
  // kablosudur. Böylece F3 anahtarı ve termik girişi görünür kalır; kablo
  // çekilmezse motor beslemesiz olur.
  return edges;
}

export function useSimLoop(): void {
  const engineRef = useRef<RelayEngine>(new RelayEngine());
  const sigRef = useRef<string>('');
  const epochRef = useRef<number>(-1);
  const stallRef = useRef(0);
  const stallEpochRef = useRef<number>(-1);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const st = getState();

      // Doküman/preset yükleme veya kabloları temizleme simEpoch'u arttırdıysa:
      // bobin + ZR iç durumunu sıfırla, imza önbelleğini boşalt ve uğuldama
      // sayacını da sıfırla (yoksa kablo bozuksa sıfırlama sonraki frame'de yine atar)
      if (epochRef.current !== st.simEpoch) {
        epochRef.current = st.simEpoch;
        engineRef.current.reset();
        sigRef.current = '';
        stallRef.current = 0;
      }

      // Termik "Sıfırla": bobin + ZR'ye dokunmadan yalnız uğuldama penceresini tazeler
      if (stallEpochRef.current !== st.stallEpoch) {
        stallEpochRef.current = st.stallEpoch;
        stallRef.current = 0;
      }

      // RAf zaman damgası monotondur: gizli sekmede geçen gerçek süre dahil,
      // ZR sayacı ve uğuldama sayacı zamanı tam olarak alır (tavan yok —
      // uzun duraklamada kontağın devreye girmesi fiziksel davranıştır).
      const dt = Math.max(0, t - last);
      last = t;

      // F3 açık değilken sup.R/S/T'ye değen HER öğrenci kablosu solve'a
      // girmez: doğrudan R→U kablosu da motoru besleyemez. RST kaynakları
      // da F3 kapalıyken verilmez; R/S/T lambaları paketle birlikte söner.
      const isRstWire = (w: { a: string; b: string }): boolean =>
        ['sup.R', 'sup.S', 'sup.T'].includes(w.a) || ['sup.R', 'sup.S', 'sup.T'].includes(w.b);

      const out = engineRef.current.solve({
        wires: st.cables
          .filter((w) => st.breakers.motor || !isRstWire(w))
          .map((w) => ({ a: w.a, b: w.b })),
        contacts: deviceContacts,
        termikArmed: st.termikArmed,
        sources: (() => {
          // Paket şalter yalnız GÜÇ tarafını (R/S/T) keser; kumanda devresi
          // (Mp/X/X2 + F1 çıkışı Rc) paketten bağımsızdır. Acil stop basılıyken
          // pano TAMAMEN beslemesiz kalır. F3 RST kaynaklarını ve RST → e.m
          // yolunu, F1 Rc'yi keser; R/S/T lambaları paket ve F3 birlikte
          // açıkken yanar.
          const motorFeed = st.paket && !st.estop;
          const ctrlFeed = !st.estop;
          const list: { tid: string; pot: Pot }[] = [];
          if (motorFeed && st.breakers.motor) {
            list.push({ tid: 'sup.R', pot: 'L1' }, { tid: 'sup.S', pot: 'L2' }, { tid: 'sup.T', pot: 'L3' });
          }
          if (ctrlFeed) {
            list.push({ tid: 'sup.Mp', pot: 'N' }, { tid: 'sup.X', pot: 'L1' }, { tid: 'sup.X2', pot: 'N' });
          }
          if (ctrlFeed && st.breakers.control) list.push({ tid: 'sup.Rc', pot: 'L1' });
          return list;
        })(),
        dtMs: dt,
        zr: st.zr,
        motorFaz: st.motorFaz,
        probes: PROBES,
      });

      out.analog = solveAnalog({
        cables: st.cables.filter((w) => st.breakers.motor || !isRstWire(w)),
        pressed: st.pressed,
        breakers: st.breakers,
        paket: st.paket,
        estop: st.estop,
        termikArmed: st.termikArmed,
        dev: out.dev,
        motorMode: st.motorFaz,
      });

      // kısa devre akımı termik ana kutbundan geçtiyse termik hemen atar
      if (out.shortsThroughE.length > 0 && st.termikArmed) A.termikTrip();

      // sargı akımı (uğuldama) — ters-zaman kaba sınıf: kilitli rotor (faz-faz)
      // ~2 sn'de atar; faz-nötr dönüş yolu ~6 sn'de; arıza kalkınca sayaç sıfırlanır
      if (out.motor.overCurrent && out.motor.throughE) {
        stallRef.current += dt;
        if (stallRef.current >= out.motor.stallTripDelayMs && st.termikArmed) A.termikTrip();
      } else {
        stallRef.current = 0;
      }

      // değişim imzası — aynıysa mağaza güncellenmez
      const potKey = [...out.pot].map(([k, v]) => `${k}:${v.join('')}`).join('|');
      const d = out.dev;
      const sig = [
        out.lamps.red, out.lamps.green, out.lamps.yellow, out.lamps.ctrl, out.lamps.white,
        out.ext.yellow, out.ext.red, out.ext.green,
        d.contactors.c1, d.contactors.c2, d.contactors.c3, d.contactors.c4,
        d.d1, d.zr.closed, d.zr.energized, Math.round(d.zr.elapsed),
        d.termik.armed, out.motor.running, out.motor.dir, out.motor.missingPhase,
        out.motor.directFeed, st.motorFaz,
        out.shorts.length,
        out.unstable,
        potKey,
        out.analog
          ? Object.keys(out.analog.cables)
              .sort()
              .map((id) => `${id}:${out.analog!.cables[id]!.amps.toFixed(3)}`)
              .join('|')
          : '',
      ].join(',');
      if (sig !== sigRef.current) {
        sigRef.current = sig;
        A.setSim(out);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); engineRef.current.reset(); };
  }, []);
}
