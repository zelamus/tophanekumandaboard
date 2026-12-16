// davranış testleri: node behave.mjs
// T6 mühürleme · T4 durdur · buton NC/NO kontakları · kısa devre termik · ZR zamanlama · kayıt API'si
import puppeteer from 'puppeteer-core';

const exe = process.env.CHROME ?? 'C:\\Users\\Walter\\AppData\\Local\\Temp\\opencode\\pw\\chrome-headless-shell\\win64-157.0.8103.38\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
const browser = await puppeteer.launch({ executablePath: exe, args: ['--no-sandbox'], defaultViewport: { width: 1500, height: 1000 } });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
await page.goto('http://localhost:5173', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 500));

const out = {};
const loadPreset = async (id) => {
  await page.evaluate(async (pid) => {
    const kka = window.__kka;
    const mod = await import('/src/presets.ts');
    const p = mod.PRESETS.find((x) => x.id === pid);
    // temrin kendi ZR/motor tipini getirirse kurulum onu uygular (T13/T19/T20); yoksa varsayılanlar
    kka.A.loadDoc({ v: 2, cables: mod.presetCables(p), breakers: { motor: true, control: true }, zr: p.zr ?? { delayMs: 3000, mode: 'düz' }, motorFaz: p.motorFaz ?? 3, presetId: p.id, termikArmed: true });
  }, id);
  await new Promise((r) => setTimeout(r, 400));
};

/* ---- T4: b1 (S0) basılıyken H1 kırmızı söner ---- */
await loadPreset('t4');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const before = kka.getState().sim?.ext.red;
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const during = kka.getState().sim?.ext.red;
    kka.A.releaseButton('b1');
    await new Promise((res) => setTimeout(res, 300));
    const after = kka.getState().sim?.ext.red;
    return { before, during, after };
  });
  out.t4 = r; // beklenen: true / false / true
}

/* ---- buton kontakları: sol sütun c1↔c2 = NC, sağ sütun nc↔no = NO.
   Çapraz bağlantı (c1 → no) buton içinde köprü DEĞİLDİR; basınca kapanmamalı. ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    // Sabit gecikme yok: sim'in hedef duruma geçtiğini sınırlı süre bekle.
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    const load = (wires) => kka.A.loadDoc({
      v: 2,
      cables: wires.map(([a, b], i) => ({ id: `bt${i}`, a, b, color: '#b71c1c' })),
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    const ncWires = [['sup.Rc', 'b2.c1'], ['b2.c2', 'ext.fazR'], ['ext.gnd', 'sup.Mp']];
    const noWires = [['sup.Rc', 'b2.nc'], ['b2.no', 'ext.fazR'], ['ext.gnd', 'sup.Mp']];
    const run = async (wires, before, held) => {
      // Önce karşı durumu kur; hedef yüklemesi gerçek bir geçiş üretsin.
      load(before ? noWires : ncWires);
      if (!(await waitFor(() => kka.getState().sim?.ext.red === !before))) throw new Error('probe');
      load(wires);
      if (!(await waitFor(() => kka.getState().sim?.ext.red === before))) throw new Error('before');
      kka.A.pressButton('b2');
      if (!(await waitFor(() => kka.getState().sim?.ext.red === held))) throw new Error('held');
      const gotHeld = kka.getState().sim?.ext.red;
      kka.A.releaseButton('b2');
      if (!(await waitFor(() => kka.getState().sim?.ext.red === before))) throw new Error('release');
      return { before: kka.getState().sim?.ext.red, held: gotHeld };
    };
    // Çapraz: c1 beslemesi doğrudan no çıkışına gider. NC lambası basınca
    // söner (sim basışı işledi); çapraz kaçak olsaydı yeşil yanardı.
    const diagonal = async () => {
      const wires = [['sup.Rc', 'b2.c1'], ['b2.c2', 'ext.fazR'], ['b2.no', 'ext.fazG'], ['ext.gnd', 'sup.Mp']];
      load(noWires);
      if (!(await waitFor(() => kka.getState().sim?.ext.red === false))) throw new Error('diag-probe');
      load(wires);
      if (!(await waitFor(() => kka.getState().sim?.ext.red === true))) throw new Error('diag-before');
      kka.A.pressButton('b2');
      if (!(await waitFor(() => kka.getState().sim?.ext.red === false))) throw new Error('diag-held');
      const green = kka.getState().sim?.ext.green;
      kka.A.releaseButton('b2');
      if (!(await waitFor(() => kka.getState().sim?.ext.red === true))) throw new Error('diag-release');
      return { before: true, held: false, green };
    };
    return {
      diagonal: await diagonal(),
      // sağ sütun NO: nc → no — yalnız basılıyken kapanır
      noBlock: await run(noWires, false, true),
      // sol sütun NC: c1 → c2 — basılı değilken kapalı, basınca açılır
      ncBlock: await run(ncWires, true, false),
    };
  });
  out.buttonContacts = r; // beklenen: diagonal {before:true,held:false,green:false}; noBlock {false,true}; ncBlock {true,false}
}

/* ---- güç beslemesi pano içinde köprülenmez: RST→e.m*.a kabloları yoksa motor dönmez ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    const mod = await import('/src/presets.ts');
    const p = mod.PRESETS.find((x) => x.id === 't5');
    const all = mod.presetCables(p);
    const hasFeed = ['sup.R', 'sup.S', 'sup.T'].every((s) => all.some((c) => c.a === s && c.b.startsWith('e.m')));
    const noFeed = all.filter((c) => !(c.a === 'sup.R' || c.a === 'sup.S' || c.a === 'sup.T'));
    kka.A.loadDoc({ v: 2, cables: noFeed, breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    if (!(await waitFor(() => kka.getState().sim?.dev.contactors.c1 === false))) throw new Error('idle');
    kka.A.pressButton('b2');
    if (!(await waitFor(() => kka.getState().sim?.dev.contactors.c1 === true))) throw new Error('pull-in');
    const stripped = {
      motor: kka.getState().sim?.motor.running,
      c1: kka.getState().sim?.dev.contactors.c1,
    };
    kka.A.releaseButton('b2');
    return { hasFeed, stripped };
  });
  out.powerFeed = r; // beklenen: hasFeed true; stripped {motor:false, c1:true} (bobin çeker, güç yolu yok)
}

/* ---- eski v1 kayıtlar: buton uçları ve gizli RST beslemesi göç eder ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    const noProbe = kka.A.loadDoc({ v: 2, cables: [
      { id: 'p1', a: 'sup.Rc', b: 'b2.nc', color: '#b71c1c' },
      { id: 'p2', a: 'b2.no', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'p3', a: 'ext.gnd', b: 'sup.Mp', color: '#262626' },
    ], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    await waitFor(() => kka.getState().sim?.ext.red === false);
    const ok = kka.A.loadDoc({ v: 1, cables: [
      { id: 'l1', a: 'sup.Rc', b: 'b1.c1', color: '#b71c1c' },
      { id: 'l2', a: 'b1.nc', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'l3', a: 'ext.gnd', b: 'sup.Mp', color: '#262626' },
    ], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    const on = await waitFor(() => kka.getState().sim?.ext.red === true);
    kka.A.pressButton('b1');
    const off = await waitFor(() => kka.getState().sim?.ext.red === false);
    kka.A.releaseButton('b1');
    const back = await waitFor(() => kka.getState().sim?.ext.red === true);
    const nc = kka.getState().cables.some((c) => c.a === 'b1.c2' && c.b === 'ext.fazR');
    return { probe: noProbe, ok, on, off, back, nc };
  });
  out.legacyT4 = r; // beklenen: ok true; on/off/back true; nc true
}

{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    kka.A.loadDoc({ v: 2, cables: [
      { id: 'p1', a: 'sup.Rc', b: 'b2.nc', color: '#b71c1c' },
      { id: 'p2', a: 'b2.no', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'p3', a: 'ext.gnd', b: 'sup.Mp', color: '#262626' },
    ], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    await waitFor(() => kka.getState().sim?.ext.red === false);
    const ok = kka.A.loadDoc({ v: 1, cables: [
      { id: 'x1', a: 'sup.Rc', b: 'b3.c1', color: '#b71c1c' },
      { id: 'x2', a: 'b3.nc', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'x3', a: 'b3.no', b: 'ext.fazG', color: '#b71c1c' },
      { id: 'x4', a: 'ext.gnd', b: 'sup.Mp', color: '#262626' },
    ], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    const redOn = await waitFor(() => kka.getState().sim?.ext.red === true);
    kka.A.pressButton('b3');
    const pressed = await waitFor(() => kka.getState().sim?.ext.red === false && kka.getState().sim?.ext.green === true);
    kka.A.releaseButton('b3');
    const released = await waitFor(() => kka.getState().sim?.ext.red === true && kka.getState().sim?.ext.green === false);
    const jumper = kka.getState().cables.some((c) => c.a === 'b3.c1' && c.b === 'b3.nc');
    return { ok, redOn, pressed, released, jumper };
  });
  out.legacyMixed = r; // beklenen: ok true; redOn/pressed/released true; jumper true
}

{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    kka.A.loadDoc({ v: 2, cables: [
      { id: 'p1', a: 'sup.Rc', b: 'b2.nc', color: '#b71c1c' },
      { id: 'p2', a: 'b2.no', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'p3', a: 'ext.gnd', b: 'sup.Mp', color: '#262626' },
    ], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    await waitFor(() => kka.getState().sim?.dev.contactors.c1 === false);
    const ok = kka.A.loadDoc({ v: 1, cables: [
      { id: 'm1', a: 'sup.Rc', b: 'e.tc.a', color: '#b71c1c' },
      { id: 'm2', a: 'e.tc.b', b: 'b2.c1', color: '#b71c1c' },
      { id: 'm3', a: 'b2.no', b: 'c1.a1', color: '#b71c1c' },
      { id: 'm4', a: 'c1.a2', b: 'sup.Mp', color: '#262626' },
      { id: 'm5', a: 'e.m1.b', b: 'c1.m1.a', color: '#b71c1c' },
      { id: 'm6', a: 'e.m2.b', b: 'c1.m2.a', color: '#c9a227' },
      { id: 'm7', a: 'e.m3.b', b: 'c1.x1.a', color: '#1e56c9' },
      { id: 'm8', a: 'c1.m1.b', b: 'sup.U', color: '#b71c1c' },
      { id: 'm9', a: 'c1.m2.b', b: 'sup.V', color: '#c9a227' },
      { id: 'm10', a: 'c1.x1.b', b: 'sup.W', color: '#1e56c9' },
    ], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true });
    if (!(await waitFor(() => kka.getState().sim?.dev.contactors.c1 === false))) throw new Error('idle');
    kka.A.pressButton('b2');
    const pulled = await waitFor(() => kka.getState().sim?.dev.contactors.c1 === true);
    const run = await waitFor(() => kka.getState().sim?.motor.running === true);
    kka.A.releaseButton('b2');
    const feed = kka.getState().cables.filter((c) => ['sup.R', 'sup.S', 'sup.T'].includes(c.a) && c.b.startsWith('e.m')).length;
    const noMap = kka.getState().cables.some((c) => (c.a === 'e.tc.b' && c.b === 'b2.nc') || (c.a === 'b2.nc' && c.b === 'e.tc.b'))
      && kka.getState().cables.some((c) => (c.a === 'b2.no' && c.b === 'c1.a1') || (c.a === 'c1.a1' && c.b === 'b2.no'));
    return { ok, pulled, run, feed, noMap };
  });
  out.legacyT5 = r; // beklenen: ok true; pulled/run true; feed 3; noMap true
}

/* ---- eski c2 çıkışı: no kablosu yokken basınca c1→c2 kapanırdı ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    const load = (tag, wires) => kka.A.loadDoc({
      v: 1,
      cables: wires.map(([a, b], i) => ({ id: `${tag}${i}`, a, b, color: '#b71c1c' })),
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    // Yalnız c1 ve c2: eski basınca kapanan yol c1 → no → c2 idi.
    const okOut = load('c2o', [['sup.Rc', 'b4.c1'], ['b4.c2', 'ext.fazR'], ['ext.gnd', 'sup.Mp']]);
    const off = await waitFor(() => kka.getState().sim?.ext.red === false);
    kka.A.pressButton('b4');
    const on = await waitFor(() => kka.getState().sim?.ext.red === true);
    kka.A.releaseButton('b4');
    const back = await waitFor(() => kka.getState().sim?.ext.red === false);
    // c2 çıkışı ve nc NC çıkışı birlikte: basınca kırmızı söner, yeşil yanar.
    const okMix = load('c2m', [['sup.Rc', 'b3.c1'], ['b3.nc', 'ext.fazR'], ['b3.c2', 'ext.fazG'], ['ext.gnd', 'sup.Mp']]);
    const redOn = await waitFor(() => kka.getState().sim?.ext.red === true && kka.getState().sim?.ext.green === false);
    kka.A.pressButton('b3');
    const pressed = await waitFor(() => kka.getState().sim?.ext.red === false && kka.getState().sim?.ext.green === true);
    kka.A.releaseButton('b3');
    const released = await waitFor(() => kka.getState().sim?.ext.red === true && kka.getState().sim?.ext.green === false);
    return { okOut, off, on, back, okMix, redOn, pressed, released };
  });
  out.legacyC2Out = r; // beklenen: hepsi true
}

{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const waitFor = async (pred, ms = 2000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (pred()) return true;
        await new Promise((res) => setTimeout(res, 40));
      }
      return false;
    };
    const base = { breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, termikArmed: true };
    const before = kka.getState().cables.length;
    const epoch = kka.getState().simEpoch;
    // c1 + c2 + nc + no, dış köprü yok: eski iki ortak uç ayrı besleniyor
    // olabilir; yeni modelde bu davranış korunamaz → yükleme reddedilir.
    const reject = kka.A.loadDoc({ v: 1, cables: [
      { id: 'r1', a: 'sup.Rc', b: 'b2.c1', color: '#b71c1c' },
      { id: 'r2', a: 'b2.c2', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'r3', a: 'b2.nc', b: 'ext.fazG', color: '#b71c1c' },
      { id: 'r4', a: 'b2.no', b: 'ext.fazG', color: '#b71c1c' },
    ], ...base });
    const unchanged = kka.getState().cables.length === before && kka.getState().simEpoch === epoch;
    // c1-c2 dış köprüsü varsa iki ortak uç aynı düğümdür; göç köprüyü
    // c1-nc'ye çevirir ve iki kontak da korunur.
    const jumpered = kka.A.loadDoc({ v: 1, cables: [
      { id: 'j1', a: 'sup.Rc', b: 'b2.c1', color: '#b71c1c' },
      { id: 'j2', a: 'b2.c1', b: 'b2.c2', color: '#b71c1c' },
      { id: 'j3', a: 'b2.nc', b: 'ext.fazR', color: '#b71c1c' },
      { id: 'j4', a: 'b2.no', b: 'ext.fazG', color: '#b71c1c' },
      { id: 'j5', a: 'ext.gnd', b: 'sup.Mp', color: '#262626' },
    ], ...base });
    const redOn = await waitFor(() => kka.getState().sim?.ext.red === true);
    kka.A.pressButton('b2');
    const pressed = await waitFor(() => kka.getState().sim?.ext.red === false && kka.getState().sim?.ext.green === true);
    kka.A.releaseButton('b2');
    const back = await waitFor(() => kka.getState().sim?.ext.red === true);
    return { reject, unchanged, jumpered, redOn, pressed, back };
  });
  out.legacyReject = r; // beklenen: reject false; unchanged true; jumpered true; redOn/pressed/back true
}

/* ---- T6: mühürleme — b2 bas-bırak → uygularda kalır; b1 → durur ---- */
await loadPreset('t6');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    // b2 bas + bırak
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const during = { c1: kka.getState().sim?.dev.contactors.c1, motor: kka.getState().sim?.motor.running };
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const latched = { c1: kka.getState().sim?.dev.contactors.c1, motor: kka.getState().sim?.motor.running, extGreen: kka.getState().sim?.ext.green };
    // b1 bas-bırak → mühür kopmalı
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const stopped = { c1: kka.getState().sim?.dev.contactors.c1, motor: kka.getState().sim?.motor.running, extRed: kka.getState().sim?.ext.red };
    kka.A.releaseButton('b1');
    await new Promise((res) => setTimeout(res, 300));
    const after_release = { c1: kka.getState().sim?.dev.contactors.c1, motor: kka.getState().sim?.motor.running };
    return { during, latched, stopped, after_release, stable: kka.getState().sim?.unstable === false };
  });
  out.t6 = r; // beklenen: during {c1:true,motor:true}; latched aynı; stopped {c1:false,motor:false,extRed:true}; after_release duruyor; stable true
}

/* ---- kısa devre: e.m1.b → e.m2.b köprüsü → termik atar → e.tc açılır → K1 düşer ---- */
await loadPreset('t6');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 400));
    const pre = {
      c1: kka.getState().sim?.dev.contactors.c1,
      devArmed: kka.getState().sim?.dev.termik.armed,
    };
    kka.A.clickTerminal('e.m1.b');
    kka.A.clickTerminal('e.m2.b');
    // atışın motora yansıması bir sonraki çözüme kadar bekle (yavaş karede yarış yok)
    for (let i = 0; i < 25; i++) {
      await new Promise((res) => setTimeout(res, 200));
      if (kka.getState().sim?.dev.termik.armed === false) break;
    }
    const st = kka.getState();
    // temizle
    kka.A.clearWires();
    kka.A.termikArm();
    kka.A.releaseButton('b2');
    return {
      pre,
      post: {
        storeArmed: st.termikArmed,                    // false (mağaza)
        devArmed: st.sim?.dev.termik.armed,            // false (motor gördü!) — split-brain testi
        c1Dropped: st.sim?.dev.contactors.c1 === false, // e.tc açıldı → kumanda koparı
        motorStopped: st.sim?.motor.running === false,
        shorts: st.sim?.shorts.length ?? 0,
        shortsThroughE: st.sim?.shortsThroughE.length ?? 0,
      },
    };
  });
  out.short = r; // beklenen: pre {c1:true,devArmed:true}; post {storeArmed:false,devArmed:false,c1Dropped:true,motorStopped:true,shorts>0,shortsThroughE>0}
}

/* ---- ZR: d2 bobinine güç → süre sonunda kontak kapanır ---- */
await loadPreset('t4');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    // gecikmeyi 1 sn'ye çek (min 200)
    kka.A.setZr({ delayMs: 1000 });
    // d2 bobinine faz-wire: sup.Rc → d2.a1, d2.a2 → sup.Mp  (ZR çekilir)
    kka.A.clickTerminal('sup.Rc');
    kka.A.clickTerminal('d2.a1');
    kka.A.clickTerminal('d2.a2');
    kka.A.clickTerminal('sup.Mp');
    await new Promise((res) => setTimeout(res, 350));
    const t0 = kka.getState().sim?.dev.zr;
    await new Promise((res) => setTimeout(res, 1400));
    const t1 = kka.getState().sim?.dev.zr;
    return { duringRun: { energized: t0.energized, closed: t0.closed, elapsed: Math.round(t0.elapsed) }, after: { energized: t1.energized, closed: t1.closed, elapsed: Math.round(t1.elapsed) } };
  });
  out.zr = r; // beklenen: duringRun.energized=true ve 1s sonrasında closed=true
}

/* ---- ZR 'ters' (off-delay): enerjide anında kapatır; enerji kesilince gecikmeli açar ---- */
await loadPreset('t4');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.setZr({ delayMs: 800, mode: 'ters' });
    kka.A.clickTerminal('sup.Rc');
    kka.A.clickTerminal('d2.a1');
    kka.A.clickTerminal('d2.a2');
    kka.A.clickTerminal('sup.Mp');
    await new Promise((res) => setTimeout(res, 350));
    const on = kka.getState().sim?.dev.zr; // closed: true (hemen)
    kka.A.toggleBreaker('control');        // F1 off → bobin ölür, kontak tutmaya devam eder
    await new Promise((res) => setTimeout(res, 200));
    const holdEarly = kka.getState().sim?.dev.zr; // closed: true, elapsed = kalan süre
    await new Promise((res) => setTimeout(res, 1100));
    const holdLate = kka.getState().sim?.dev.zr;  // closed: false (gecikme doldu)
    kka.A.toggleBreaker('control');               // F1 geri on
    kka.A.setZr({ delayMs: 3000, mode: 'düz' });
    return {
      onClosed: on?.closed,
      holdEarlyClosed: holdEarly?.closed,
      holdEarlyRemaining: Math.round(holdEarly?.elapsed ?? -1),
      holdLateClosed: holdLate?.closed,
    };
  });
  out.zrTers = r; // beklenen: true / true / <800 / false
}

/* ---- stall: önce tek faz (akım yok), 2. fazla faz-faz hatası → ~2 sn'de termik atar ----
   Besleme termik ana kutbundan geçer: R→e.m1.a, e.m1.b→U / S→e.m2.a, e.m2.b→V */
await loadPreset('t4');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.clickTerminal('sup.R');
    kka.A.clickTerminal('e.m1.a');
    kka.A.clickTerminal('e.m1.b');
    kka.A.clickTerminal('sup.U'); // yalnız 1 faz → akım yolu yok, termik ısınmaz
    await new Promise((res) => setTimeout(res, 1500));
    const early = kka.getState(); // ~1.5 sn: hâlâ armed
    kka.A.clickTerminal('sup.S');
    kka.A.clickTerminal('e.m2.a');
    kka.A.clickTerminal('e.m2.b');
    kka.A.clickTerminal('sup.V'); // 2 faz e.m üzerinden → sargıdan akım akar (uğuldama)
    await new Promise((res) => setTimeout(res, 5300)); // 2 sn faz-faz eşiği İKİNCİ fazdan sonra başlar (5.3 sn bekleme rahat kapsar)
    const late = kka.getState(); // termik atmış olmalı
    kka.A.clearWires();
    kka.A.termikArm();
    return {
      early: { missing: early.sim?.motor.missingPhase, overCurrent: early.sim?.motor.overCurrent, throughE: early.sim?.motor.throughE, armed: early.termikArmed },
      late: { storeArmed: late.termikArmed, devArmed: late.sim?.dev.termik.armed, throughE: late.sim?.motor.throughE },
    };
  });
  out.stall = r; // beklenen: early {missing:true, overCurrent:false, throughE:true, armed:true}; late {storeArmed:false, devArmed:false, throughE:true}
}

/* ---- S1: arıza yalnız e.m*.b ucunda iki faz → throughE yok, termik atmaz ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 's11', a: 'sup.R', b: 'e.m1.b', color: '#b71c1c' },
        { id: 's12', a: 'sup.S', b: 'e.m1.b', color: '#c9a227' },
      ],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    await new Promise((res) => setTimeout(res, 2500)); // 2 sn stall eşiğini de aş
    const st = kka.getState();
    return {
      ok,
      armed: st.termikArmed,
      shortsThroughE: st.sim?.shortsThroughE ?? null,
      shorts: st.sim?.shorts ?? null,
      throughE: st.sim?.motor.throughE,
    };
  });
  out.bSideFault = r; // beklenen: ok true; armed true; shortsThroughE []; shorts içinde e.m1.b var
}

/* ---- S5: seri iki e.m kutbundan geçen yol → throughE true → termik atar ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 'sp1', a: 'sup.R', b: 'e.m1.a', color: '#b71c1c' },
        { id: 'sp2', a: 'e.m1.b', b: 'e.m2.a', color: '#b71c1c' },
        { id: 'sp3', a: 'e.m2.b', b: 'sup.U', color: '#b71c1c' },
        { id: 'sp4', a: 'sup.S', b: 'sup.V', color: '#c9a227' },
      ],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    await new Promise((res) => setTimeout(res, 500));
    const settled = kka.getState();
    const throughE = settled.sim?.motor.throughE;
    const overCurrent = settled.sim?.motor.overCurrent;
    const t0 = Date.now();
    let tripped = false;
    while (Date.now() - t0 < 8000) {
      if (kka.getState().termikArmed === false) { tripped = true; break; }
      await new Promise((res) => setTimeout(res, 40));
    }
    const st = kka.getState();
    const res = { ok, throughE, overCurrent, tripped, armed: st.termikArmed };
    kka.A.clearWires();
    kka.A.termikArm();
    return res;
  });
  out.seriesPoles = r; // beklenen: ok true; throughE true; overCurrent true; tripped true; armed false
}

/* ---- S4a: X–X2 köprüsü varken L1+N arızası e.m1 kutbundan geçerse termik atar ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 's4a1', a: 'sup.X', b: 'sup.X2', color: '#b71c1c' },
        { id: 's4a2', a: 'sup.R', b: 'e.m1.a', color: '#b71c1c' },
        { id: 's4a3', a: 'e.m1.b', b: 'sup.Mp', color: '#262626' },
      ],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    const t0 = Date.now();
    let tripped = false;
    while (Date.now() - t0 < 3000) {
      if (kka.getState().termikArmed === false) { tripped = true; break; }
      await new Promise((res) => setTimeout(res, 40));
    }
    const st = kka.getState();
    const res = {
      ok,
      tripped,
      armed: st.termikArmed,
      shortsThroughE: st.sim?.shortsThroughE ?? null,
      shorts: st.sim?.shorts ?? null,
    };
    kka.A.clearWires();
    kka.A.termikArm();
    return res;
  });
  out.spurBridgeLN = r; // beklenen: ok true; tripped true; armed false; shortsThroughE içinde e.m1.b ve/veya sup.Mp
}

/* ---- S4b: R–S yukarıda kısa ise e.m1 çıkışı spur uçtur → kısa devre atışı yok ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 's4b1', a: 'sup.R', b: 'sup.S', color: '#b71c1c' },
        { id: 's4b2', a: 'sup.S', b: 'e.m1.a', color: '#c9a227' },
        { id: 's4b3', a: 'e.m1.b', b: 'sup.U', color: '#b71c1c' },
      ],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    await new Promise((res) => setTimeout(res, 500));
    const st = kka.getState();
    const res = {
      ok,
      armed: st.termikArmed,
      shortsThroughE: st.sim?.shortsThroughE ?? null,
      shorts: st.sim?.shorts ?? null,
    };
    kka.A.clearWires();
    kka.A.termikArm();
    return res;
  });
  out.upstreamSpur = r; // beklenen: ok true; armed true; shortsThroughE []; shorts dolu
}

/* ---- S2: F3 kapalıyken doğrudan R→U / S→V kabloları motoru besleyemez ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 's21', a: 'sup.R', b: 'sup.U', color: '#b71c1c' },
        { id: 's22', a: 'sup.S', b: 'sup.V', color: '#c9a227' },
      ],
      breakers: { motor: false, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    await new Promise((res) => setTimeout(res, 500));
    const st = kka.getState();
    return {
      ok,
      running: st.sim?.motor.running,
      throughE: st.sim?.motor.throughE,
      overCurrent: st.sim?.motor.overCurrent,
      uHasL1: (st.sim?.pot.get('sup.U') ?? []).includes('L1'),
      vHasL2: (st.sim?.pot.get('sup.V') ?? []).includes('L2'),
      lampRed: st.sim?.lamps.red,
    };
  });
  out.motorBreakerDirect = r; // beklenen: ok true; running false; uHasL1 false; vHasL2 false; lampRed true
}

/* ---- nötr çakışması: faz-faz yukarıda kısa, nötr kutuptan geçer → termik atar ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 'nc1', a: 'sup.R', b: 'sup.S', color: '#b71c1c' },
        { id: 'nc2', a: 'sup.S', b: 'e.m1.a', color: '#c9a227' },
        { id: 'nc3', a: 'e.m1.b', b: 'sup.Mp', color: '#262626' },
      ],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    const t0 = Date.now();
    let tripped = false;
    while (Date.now() - t0 < 3000) {
      if (kka.getState().termikArmed === false) { tripped = true; break; }
      await new Promise((res) => setTimeout(res, 40));
    }
    const st = kka.getState();
    const res = {
      ok,
      tripped,
      armed: st.termikArmed,
      shortsThroughE: [...(st.sim?.shortsThroughE ?? [])],
      shorts: [...(st.sim?.shorts ?? [])],
    };
    kka.A.clearWires();
    kka.A.termikArm();
    return res;
  });
  out.neutralConflict = r; // beklenen: ok true; tripped true; armed false; shortsThroughE dolu
}

/* ---- öğrenci köprüsü kutbu atlar: e.m1.a–e.m1.b kablosu pole sayılmaz → termik atmaz ---- */
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const ok = kka.A.loadDoc({
      v: 2,
      cables: [
        { id: 'jb1', a: 'sup.R', b: 'e.m1.a', color: '#b71c1c' },
        { id: 'jb2', a: 'e.m1.a', b: 'e.m1.b', color: '#b71c1c' },
        { id: 'jb3', a: 'e.m1.b', b: 'sup.U', color: '#b71c1c' },
        { id: 'jb4', a: 'sup.S', b: 'sup.V', color: '#c9a227' },
      ],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      termikArmed: true,
    });
    await new Promise((res) => setTimeout(res, 2500));
    const st = kka.getState();
    return {
      ok,
      overCurrent: st.sim?.motor.overCurrent,
      throughE: st.sim?.motor.throughE,
      armed: st.termikArmed,
      shortsThroughE: [...(st.sim?.shortsThroughE ?? [])],
    };
  });
  out.jumperBypass = r; // beklenen: ok true; overCurrent true; throughE false; armed true; shortsThroughE []
}

/* ---- kayıt API'si ---- */
{
  const doc = await page.evaluate(() => {
    const kka = window.__kka;
    kka.A.clearWires();
    kka.A.clickTerminal('sup.Rc');
    kka.A.clickTerminal('e.tc.a');
    return kka.A.exportDoc();
  });
  const postRes = await page.evaluate(async (d) => {
    const r = await fetch('/api/saves', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'test-behave-1', name: 'Test davranış', doc: d }) });
    return { ok: r.ok, status: r.status };
  }, doc);
  const list = await page.evaluate(async () => (await (await fetch('/api/saves')).json()));
  const got = await page.evaluate(async () => (await (await fetch('/api/saves/test-behave-1')).json()));
  const del = await page.evaluate(async () => (await (await fetch('/api/saves/test-behave-1', { method: 'DELETE' })).status));
  out.saveApi = { postRes, listCount: list.length, roundTrip: JSON.stringify(got.doc) === JSON.stringify(doc), deleteStatus: del };
}

/* ---- T5 tekrar hızlı duman ---- */
await loadPreset('t5');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 400));
    const s = kka.getState();
    kka.A.releaseButton('b2');
    return { c1: s.sim?.dev.contactors.c1, motor: s.sim?.motor.running, green: s.sim?.ext.green };
  });
  out.t5smoke = r;
}

/* ---- doğrudan besleme: RST → UVW kontaktörsüz → motor döner + directFeed ---- */
await loadPreset('t4');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.clearWires();
    // R→U, S→V, T→W: kontaktör yok, motor doğrudan besleniyor
    kka.A.clickTerminal('sup.R'); kka.A.clickTerminal('sup.U');
    kka.A.clickTerminal('sup.S'); kka.A.clickTerminal('sup.V');
    kka.A.clickTerminal('sup.T'); kka.A.clickTerminal('sup.W');
    await new Promise((res) => setTimeout(res, 500));
    const s = kka.getState();
    const direct = { run: s.sim?.motor.running, directFeed: s.sim?.motor.directFeed, c1: s.sim?.dev.contactors.c1 };
    kka.A.clearWires();
    await new Promise((res) => setTimeout(res, 300));
    return direct;
  });
  out.directFeed = r; // beklenen: {run:true, directFeed:true, c1:false}
}

/* ---- kontaktörlü besleme: motor döner ama directFeed false ---- */
await loadPreset('t5');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const s = kka.getState();
    const viaContactor = { run: s.sim?.motor.running, directFeed: s.sim?.motor.directFeed, c1: s.sim?.dev.contactors.c1 };
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 300));
    return viaContactor;
  });
  out.contactorFeed = r; // beklenen: {run:true, directFeed:false, c1:true}
}

/* ---- motor faz dizileri: ileri / geri / tekrarlı faz / eksik faz (sentezik) ---- */
{
  const r = await page.evaluate(async () => {
    const { RelayEngine } = await import('/src/sim/engine.ts');
    const potOf = { L1: 'sup.R', L2: 'sup.S', L3: 'sup.T', N: 'sup.Mp' };
    const mt = ['sup.U', 'sup.V', 'sup.W'];
    const mk = (orders) => {
      const wires = [];
      for (let i = 0; i < 3; i++) {
        if (orders[i]) wires.push({ a: mt[i], b: potOf[orders[i]] });
      }
      const e = new RelayEngine();
      return e.solve({
        wires,
        contacts: () => [],
        termikArmed: true,
        sources: [
          { tid: 'sup.R', pot: 'L1' }, { tid: 'sup.S', pot: 'L2' },
          { tid: 'sup.T', pot: 'L3' }, { tid: 'sup.Mp', pot: 'N' },
        ],
        dtMs: 0,
        zr: { delayMs: 1000, mode: 'düz' },
        probes: {
          indicators: { red: 'x.a', green: 'x.b', yellow: 'x.c', ctrl: 'x.d' },
          lamp5: ['x.e', 'x.f'],
          ext: { yellow: 'x.g', red: 'x.h', green: 'x.i', gnd: 'x.j' },
          motor: ['sup.U', 'sup.V', 'sup.W'],
          coils: { c1: ['x.1', 'x.2'], c2: ['x.3', 'x.4'], c3: ['x.5', 'x.6'], c4: ['x.7', 'x.8'], d1: ['x.9', 'x.10'], zr: ['x.11', 'x.12'] },
        },
      }).motor;
    };
    return {
      forward: mk(['L1', 'L2', 'L3']),    // running: true, dir: 1, overCurrent: false
      reverse: mk(['L1', 'L3', 'L2']),    // running: true, dir: -1, overCurrent: false
      duplicate: mk(['L1', 'L1', 'L3']),  // running: false, missingPhase: true, overCurrent: true, delay ~2000
      missing: mk(['L1', 'L2', null]),    // running: false, missingPhase: true, overCurrent: true, delay ~2000
      onePhase: mk(['L1', null, null]),   // running: false, missingPhase: true, overCurrent: false (akım yolu yok)
      phaseN: mk(['L1', 'N', null]),      // faz+nötr dönüş yolu → overCurrent: true, delay ~6000
    };
  });
  out.motorOrders = r;
}

/* ---- ZR kip değişimi: eski tail yeni kipe sızmamalı (sentezik) ---- */
{
  const r = await page.evaluate(async () => {
    const { RelayEngine } = await import('/src/sim/engine.ts');
    const probes = {
      indicators: { red: 'x.a', green: 'x.b', yellow: 'x.c', ctrl: 'x.d' },
      lamp5: ['x.e', 'x.f'],
      ext: { yellow: 'x.g', red: 'x.h', green: 'x.i', gnd: 'x.j' },
      motor: ['sup.U', 'sup.V', 'sup.W'],
      coils: { c1: ['x.1', 'x.2'], c2: ['x.3', 'x.4'], c3: ['x.5', 'x.6'], c4: ['x.7', 'x.8'], d1: ['x.9', 'x.10'], zr: ['d2.a1', 'd2.a2'] },
    };
    const src = [{ tid: 'sup.Rc', pot: 'L1' }, { tid: 'sup.Mp', pot: 'N' }];
    const onWires = [{ a: 'sup.Rc', b: 'd2.a1' }, { a: 'd2.a2', b: 'sup.Mp' }];
    const e = new RelayEngine();
    const arg = (mode, wires, dt) => ({
      wires, contacts: () => [], termikArmed: true, sources: src, dtMs: dt,
      zr: { delayMs: 800, mode }, probes,
    });
    const t1 = e.solve(arg('ters', onWires, 100)); // enerjide → anında kapalı, tail tazelendi
    const t2 = e.solve(arg('düz', [], 100));       // kip düz'e döndü → iç durum sıfır; bobinsiz
    const t3 = e.solve(arg('ters', [], 100));      // tekrar ters; bobinsiz, tail 0 → kapalı OLMAMALI
    return { t1: t1.dev.zr.closed, t2: t2.dev.zr.closed, t3: t3.dev.zr.closed };
  });
  out.zrModeSwitch = r; // beklenen: true / false / false (fix yoksa t3: true sızardı)
}

/* ---- harici lamba kutup simetrisi: ters bağlantıda da yanmalı (sentezik) ---- */
{
  const r = await page.evaluate(async () => {
    const { RelayEngine } = await import('/src/sim/engine.ts');
    const e = new RelayEngine();
    const out = e.solve({
      wires: [
        { a: 'ext.fazR', b: 'sup.Mp' }, // lambanın "faz" ucuna nötr!
        { a: 'ext.gnd', b: 'sup.Rc' },  // "toprak" ucuna faz!
      ],
      contacts: () => [],
      termikArmed: true,
      sources: [{ tid: 'sup.Rc', pot: 'L1' }, { tid: 'sup.Mp', pot: 'N' }],
      dtMs: 0,
      zr: { delayMs: 1000, mode: 'düz' },
      probes: {
        indicators: { red: 'x.a', green: 'x.b', yellow: 'x.c', ctrl: 'x.d' },
        lamp5: ['x.e', 'x.f'],
        ext: { yellow: 'x.g', red: 'ext.fazR', green: 'x.i', gnd: 'ext.gnd' },
        motor: ['sup.U', 'sup.V', 'sup.W'],
        coils: { c1: ['x.1', 'x.2'], c2: ['x.3', 'x.4'], c3: ['x.5', 'x.6'], c4: ['x.7', 'x.8'], d1: ['x.9', 'x.10'], zr: ['x.11', 'x.12'] },
      },
    });
    return { red: out.ext.red };
  });
  out.extPolarity = r; // beklenen: true (gerçekte lamba faz-N arası yanar, kutup yönü önemsiz)
}

/* ---- salınım tespiti: kendi NC kontağıyla beslenen bobin → unstable ---- */
{
  const r = await page.evaluate(async () => {
    const { RelayEngine } = await import('/src/sim/engine.ts');
    const e = new RelayEngine();
    const out = e.solve({
      wires: [
        { a: 'sup.Rc', b: 'c1.k1.a' },
        { a: 'c1.k1.b', b: 'c1.a1' },
        { a: 'c1.a2', b: 'sup.Mp' },
      ],
      contacts: (coils) => [{ a: 'c1.k1.a', b: 'c1.k1.b', closed: !coils.c1 }],
      termikArmed: true,
      sources: [{ tid: 'sup.Rc', pot: 'L1' }, { tid: 'sup.Mp', pot: 'N' }],
      dtMs: 0,
      zr: { delayMs: 1000, mode: 'düz' },
      probes: {
        indicators: { red: 'x.a', green: 'x.b', yellow: 'x.c', ctrl: 'x.d' },
        lamp5: ['x.e', 'x.f'],
        ext: { yellow: 'x.g', red: 'x.h', green: 'x.i', gnd: 'x.j' },
        motor: ['sup.U', 'sup.V', 'sup.W'],
        coils: { c1: ['c1.a1', 'c1.a2'], c2: ['x.3', 'x.4'], c3: ['x.5', 'x.6'], c4: ['x.7', 'x.8'], d1: ['x.9', 'x.10'], zr: ['x.11', 'x.12'] },
      },
    });
    return { unstable: out.unstable };
  });
  out.unstableDetect = r; // beklenen: true
}

/* ---- T7: b4 (yeşil) jog kesik çalışma; b2 bas-bırak mühürlü sürekli; b1 durdur; b3 (kırmızı) kullanılmaz ---- */
await loadPreset('t7');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({ c1: kka.getState().sim?.dev.contactors.c1, motor: kka.getState().sim?.motor.running });
    // b4 (yeşil jog) basılı tut → kesik çalışma
    kka.A.pressButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const during = oku();
    kka.A.releaseButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const released = oku();
    // b2 (start) bas-bırak → mühürlenir, çalışmaya devam eder
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const latched = oku();
    // b1 (S0) → durur
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const stopped = oku();
    kka.A.releaseButton('b1');
    return { during, released, latched, stopped };
  });
  out.t7 = r; // beklenen: during {c1:true,motor:true}; released {c1:false,motor:false}; latched {c1:true,motor:true}; stopped {c1:false,motor:false}
}

/* ---- T10: ileri K1 mühürlenir; çalışırken b4 (geri, yeşil) kilitli; b1 sonrası geri K2 ---- */
await loadPreset('t10');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({
      c1: kka.getState().sim?.dev.contactors.c1,
      c2: kka.getState().sim?.dev.contactors.c2,
      motorRunning: kka.getState().sim?.motor.running,
      dir: kka.getState().sim?.motor.dir,
      extGreen: kka.getState().sim?.ext.green,
      extYellow: kka.getState().sim?.ext.yellow,
      extRed: kka.getState().sim?.ext.red,
    });
    // b2 (ileri) bas → K1 çeker, motor ileri döner, yeşil yanar
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const started = oku();
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const sealed = oku(); // mühür: bırakınca da aynı kalmalı
    // çalışırken b4 (yeşil geri) → elektriksel kilit: K2 çekmemeli
    kka.A.pressButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const interlock = oku();
    kka.A.releaseButton('b4');
    await new Promise((res) => setTimeout(res, 300));
    // b1 (S0) → hepsi söner, kırmızı yanar
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const stopped = oku();
    kka.A.releaseButton('b1');
    await new Promise((res) => setTimeout(res, 300));
    // b4 (yeşil geri) → K2 çeker, motor geri döner, sarı yanar
    kka.A.pressButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const reversed = oku();
    kka.A.releaseButton('b4');
    return { started, sealed, interlock, stopped, reversed };
  });
  out.t10 = r; // beklenen: started {c1:true,motorRunning:true,dir:1,extGreen:true}; sealed aynı; interlock c2:false; stopped {motorRunning:false,extRed:true}; reversed {c2:true,dir:-1,extYellow:true}
}

/* ---- T13: ZR düz 10000ms — b2 bas-bırak çalışır, süre dolunca motor durur ---- */
await loadPreset('t13');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const wasRunning = kka.getState().sim?.motor.running;
    // 10 sn'lik ZR süresi dolana kadar 500 ms aralıkla yokla (en fazla ~13 sn)
    let polls = 0;
    while (polls < 26) {
      await new Promise((res) => setTimeout(res, 500));
      polls++;
      if (!kka.getState().sim?.motor.running) break;
    }
    const finalSim = kka.getState().sim;
    return { wasRunning, polls, final: { motor: finalSim?.motor.running, c1: finalSim?.dev.contactors.c1 } };
  });
  out.t13 = r; // beklenen: wasRunning true; final {motor:false,c1:false}
}

/* ---- T16: b2 bas-bırak çalıştırır (K3); b2 tekrar bas-bırak durdurur ---- */
await loadPreset('t16');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({
      c1: kka.getState().sim?.dev.contactors.c1,
      c2: kka.getState().sim?.dev.contactors.c2,
      c3: kka.getState().sim?.dev.contactors.c3,
      motorRunning: kka.getState().sim?.motor.running,
      unstable: kka.getState().sim?.unstable,
    });
    // b2 bas-bırak → motor çalışır, K3 tutar (K1 bırakınca düşebilir)
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const duringFirst = oku();
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const first = oku();
    // b2 tekrar bas-bırak → durur
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const duringSecond = oku();
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const second = oku();
    return { duringFirst, first, duringSecond, second, settledStable: first.unstable === false && second.unstable === false };
  });
  out.t16 = r; // beklenen: first motorRunning:true, c3:true; second {motorRunning:false,c3:false,c2:false}; settledStable true
}

/* ---- T19: bir fazlı motor (motorFaz=1) — b2 bas-bırak ileri çalıştırır, b1 durdur ---- */
await loadPreset('t19');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({
      c1: kka.getState().sim?.dev.contactors.c1,
      motorRunning: kka.getState().sim?.motor.running,
      dir: kka.getState().sim?.motor.dir,
    });
    const motorFaz = kka.getState().motorFaz;
    // b2 (start) bas-bırak → mühürlenir, ileri döner
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const started = oku();
    // b1 (S0) → durur
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const stopped = oku();
    kka.A.releaseButton('b1');
    return { motorFaz, started, stopped };
  });
  out.t19 = r; // beklenen: motorFaz 1; started {c1:true,motorRunning:true,dir:1}; stopped {motorRunning:false}
}

/* ---- T20: bir fazlı motor (motorFaz=1) — ileri ve geri bas-bırak çalıştırma ---- */
await loadPreset('t20');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({
      c1: kka.getState().sim?.dev.contactors.c1,
      c2: kka.getState().sim?.dev.contactors.c2,
      motorRunning: kka.getState().sim?.motor.running,
      dir: kka.getState().sim?.motor.dir,
    });
    const motorFaz = kka.getState().motorFaz;
    // b2 (ileri) bas-bırak → ileri döner
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const forward = oku();
    // b1 (S0) → durur
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const stopped = oku();
    kka.A.releaseButton('b1');
    await new Promise((res) => setTimeout(res, 300));
    // b4 (yeşil geri) bas-bırak → geri döner (K2)
    kka.A.pressButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const reverse = oku();
    return { motorFaz, forward, stopped, reverse };
  });
  out.t20 = r; // beklenen: motorFaz 1; forward {dir:1,motorRunning:true}; reverse {c2:true,dir:-1,motorRunning:true}
}

/* ---- T11: butonsal kilit — jog ile anında yön değişimi, iki kontaktör aynı anda çekmez ---- */
await loadPreset('t11');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const motor = () => kka.getState().sim?.motor;
    const ct = () => kka.getState().sim?.dev.contactors;
    const armed = () => kka.getState().sim?.dev.termik.armed;
    // ileri jog b2 bas-bırak → K1 mühürlenir
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const fwd = { c1: ct()?.c1, c2: ct()?.c2, running: motor()?.running, dir: motor()?.dir, armed: armed() };
    // geri jog b4 (yeşil) bas (ileri çalışırken) → K1 düşmeli, K2 çekmeli
    kka.A.pressButton('b4');
    await new Promise((res) => setTimeout(res, 600));
    const transfer = { c1: ct()?.c1, c2: ct()?.c2, running: motor()?.running, dir: motor()?.dir, armed: armed() };
    kka.A.releaseButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const revLatched = { c1: ct()?.c1, c2: ct()?.c2, running: motor()?.running, dir: motor()?.dir };
    // ileri jog b2 bas → geri mühür bozulmalı, K1 çekmeli
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 600));
    const back = { c1: ct()?.c1, c2: ct()?.c2, running: motor()?.running, dir: motor()?.dir, armed: armed() };
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 400));
    // S0 durdur
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 400));
    const stopped = { c1: ct()?.c1, c2: ct()?.c2, running: motor()?.running };
    kka.A.releaseButton('b1');
    return { fwd, transfer, revLatched, back, stopped, stable: kka.getState().sim?.unstable === false };
  });
  out.t11 = r; // beklenen: fwd{c1:true,dir:1}; transfer{c1:false,c2:true,dir:-1,armed:true}; back{c1:true,dir:1,armed:true}; stopped{running:false}
}

/* ---- T15: sınır anahtarı — b3 (kırmızı limit) basınca o yön durur; geri b4 (yeşil) ---- */
await loadPreset('t15');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const motor = () => kka.getState().sim?.motor;
    const ct = () => kka.getState().sim?.dev.contactors;
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const fwd = { c1: ct()?.c1, running: motor()?.running, dir: motor()?.dir };
    // sınır b3 (kırmızı limit) bas → LS1 NC açılır, K1 düşer
    kka.A.pressButton('b3');
    await new Promise((res) => setTimeout(res, 500));
    const atLimit = { c1: ct()?.c1, running: motor()?.running, d1: kka.getState().sim?.dev.d1 };
    kka.A.releaseButton('b3');
    await new Promise((res) => setTimeout(res, 400));
    // geri b4 (yeşil) ile başlat → sonra b3 tekrar: d1 ayna beslemesiyle LS2 düşürmeli
    kka.A.pressButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b4');
    await new Promise((res) => setTimeout(res, 500));
    const rev = { c2: ct()?.c2, running: motor()?.running, dir: motor()?.dir };
    kka.A.pressButton('b3');
    await new Promise((res) => setTimeout(res, 500));
    const revLimit = { c2: ct()?.c2, running: motor()?.running };
    kka.A.releaseButton('b3');
    await new Promise((res) => setTimeout(res, 300));
    return { fwd, atLimit, rev, revLimit };
  });
  out.t15 = r; // beklenen: fwd{running:true,dir:1}; atLimit{running:false}; rev{running:true,dir:-1}; revLimit{running:false}
}

/* ---- cihaz vurgusu: T10 başlat → c1 vurgusu kablo + çerçeve çizer ---- */
await loadPreset('t10');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    // b2 bas-bırak → başlat ve mühürle
    kka.A.pressButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    kka.A.releaseButton('b2');
    await new Promise((res) => setTimeout(res, 500));
    const motorRunning = kka.getState().sim?.motor.running;
    kka.A.setHighlightDevice('c1');
    await new Promise((res) => setTimeout(res, 300));
    const highlightDevice = kka.getState().highlightDevice;
    const hasDevHit = !!document.querySelector('.cable.devHit');
    const hasDevOutline = !!document.querySelector('.devOutline');
    kka.A.setHighlightDevice(null);
    const cleared = kka.getState().highlightDevice;
    return { motorRunning, highlightDevice, hasDevHit, hasDevOutline, ok: highlightDevice === 'c1' && hasDevHit && hasDevOutline, cleared };
  });
  out.highlight = r; // beklenen: {highlightDevice:'c1',hasDevHit:true,hasDevOutline:true,ok:true,cleared:null}
}

/* ---- sol-loop S1/S3: 1 faz boşta faz-eksik görünmez; geri alma motor tipini de döndürür ---- */
await loadPreset('t19');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    await new Promise((res) => setTimeout(res, 400));
    const idle = { motorFaz: kka.getState().motorFaz, running: kka.getState().sim?.motor.running, missingPhase: kka.getState().sim?.motor.missingPhase };
    const t19Ends = kka.getState().cables.map((c) => `${c.a}|${c.b}`).sort().join(';');
    // t6 kur (3 faz) → geri al → t19'a (1 faz) dönmeli (kabolar + motorFaz + presetId)
    const mod = await import('/src/presets.ts');
    const p6 = mod.PRESETS.find((x) => x.id === 't6');
    kka.A.replaceDoc({ v: 2, cables: mod.presetCables(p6), breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'düz' }, motorFaz: 3, presetId: 't6', termikArmed: true });
    await new Promise((res) => setTimeout(res, 300));
    const afterT6 = { motorFaz: kka.getState().motorFaz, presetId: kka.getState().presetId };
    kka.A.undo();
    await new Promise((res) => setTimeout(res, 400));
    const undoneEnds = kka.getState().cables.map((c) => `${c.a}|${c.b}`).sort().join(';');
    const undone = { motorFaz: kka.getState().motorFaz, presetId: kka.getState().presetId, cables: kka.getState().cables.length };
    return { idle, afterT6, undone, ok: idle.motorFaz === 1 && idle.running === false && idle.missingPhase === false && afterT6.motorFaz === 3 && undone.motorFaz === 1 && undone.presetId === 't19' && undone.cables > 0 && undoneEnds === t19Ends };
  });
  out.solLoopFix = r; // beklenen: ok:true
}

/* ---- renk rolleri: yeşil (b2/b4) başlatır, kırmızı (b1/b3) durdurur/sınır.
   Kullanılmayan kırmızı buton motoru başlatmamalı; boşta kırmızı durdur sorunsuz olmalı. ---- */
await loadPreset('t10');
let colourT10;
{
  colourT10 = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({
      c1: kka.getState().sim?.dev.contactors.c1,
      c2: kka.getState().sim?.dev.contactors.c2,
      contactors: { ...(kka.getState().sim?.dev.contactors ?? {}) },
      motorRunning: kka.getState().sim?.motor.running,
    });
    const idle = oku();
    // b3 (kırmızı, t10'da kullanılmaz) basılı → motor çalışmamalı, hiçbir kontaktör çekmemeli
    kka.A.pressButton('b3');
    await new Promise((res) => setTimeout(res, 600));
    const duringRedUnused = oku();
    kka.A.releaseButton('b3');
    await new Promise((res) => setTimeout(res, 500));
    const afterRedUnused = oku();
    // b1 (kırmızı durdur) boşta bas-bırak → hiçbir şey bozulmamalı
    kka.A.pressButton('b1');
    await new Promise((res) => setTimeout(res, 600));
    const duringStopIdle = oku();
    kka.A.releaseButton('b1');
    await new Promise((res) => setTimeout(res, 500));
    const afterStopIdle = oku();
    const stopped = (s) => s.motorRunning === false && Object.values(s.contactors).every((v) => !v);
    const ok = stopped(duringRedUnused) && stopped(afterRedUnused) && stopped(duringStopIdle) && stopped(afterStopIdle);
    return { idle, duringRedUnused, afterRedUnused, duringStopIdle, afterStopIdle, ok };
  });
}
await loadPreset('t7');
{
  const r = await page.evaluate(async () => {
    const kka = window.__kka;
    const oku = () => ({
      c1: kka.getState().sim?.dev.contactors.c1,
      contactors: { ...(kka.getState().sim?.dev.contactors ?? {}) },
      motorRunning: kka.getState().sim?.motor.running,
    });
    const idle = oku();
    // b3 (kırmızı, yeni eşlemede t7'de kullanılmaz) basılı → motor durmalı kalmalı
    kka.A.pressButton('b3');
    await new Promise((res) => setTimeout(res, 600));
    const duringRedUnused = oku();
    kka.A.releaseButton('b3');
    await new Promise((res) => setTimeout(res, 500));
    const afterRedUnused = oku();
    const stopped = (s) => s.motorRunning === false && Object.values(s.contactors).every((v) => !v);
    const ok = stopped(duringRedUnused) && stopped(afterRedUnused);
    return { idle, duringRedUnused, afterRedUnused, ok };
  });
  out.colourRoles = { t10: colourT10, t7: r, ok: colourT10.ok === true && r.ok === true }; // beklenen: ok:true; kullanılmayan kırmızıda ve boşta b1'de motor/kontaktörler kapalı
}

console.log(JSON.stringify(out, null, 1));
console.log('PAGE_ERRORS:', JSON.stringify(errs.slice(0, 6)));
await browser.close();
