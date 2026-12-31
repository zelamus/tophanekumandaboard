// Current view proof script.
// Run with a dev server first. Run: node proof-current.mjs
// CHROME sets the browser binary path.
// BASE_URL sets the app base URL.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoDir = path.dirname(fileURLToPath(import.meta.url));
const shotDir = path.join(repoDir, 'proof-shots');
fs.mkdirSync(shotDir, { recursive: true });

function resolveChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const home = process.env.HOME ?? '/home/user';
  const pwDir = path.join(home, '.cache', 'ms-playwright');
  const candidates = [
    path.join(pwDir, 'chromium_headless_shell-1259', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(pwDir, 'chromium_headless_shell-1260', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(pwDir, 'chromium_headless_shell-1258', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
  ];
  try {
    if (fs.existsSync(pwDir)) {
      const dirs = fs.readdirSync(pwDir)
        .filter((d) => d.startsWith('chromium_headless_shell-'))
        .sort()
        .reverse();
      for (const d of dirs) {
        candidates.push(path.join(pwDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
        candidates.push(path.join(pwDir, d, 'chrome-linux', 'chrome'));
      }
    }
  } catch { /* use fixed candidates only */ }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

const exe = resolveChrome();
const browser = await puppeteer.launch({
  executablePath: exe,
  args: ['--no-sandbox'],
  defaultViewport: { width: 1500, height: 1000 },
});
const page = await browser.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scenarioStats = new Map();
let currentScenario = 'INIT';
function setScenario(name) {
  currentScenario = name;
  if (!scenarioStats.has(name)) scenarioStats.set(name, { pass: 0, fail: 0, failures: [] });
  console.log(`\n=== SCENARIO ${name} ===`);
}
function fmt(n) {
  if (typeof n === 'number' && Number.isFinite(n)) return Number(n.toFixed(4)).toString();
  return String(n);
}
function check(name, ok, detail) {
  const st = scenarioStats.get(currentScenario) ?? { pass: 0, fail: 0, failures: [] };
  if (!scenarioStats.has(currentScenario)) scenarioStats.set(currentScenario, st);
  if (ok) st.pass += 1; else { st.fail += 1; st.failures.push(`${name} :: ${detail}`); }
  console.log(`${ok ? 'PASS' : 'FAIL'} [${currentScenario}] ${name} :: ${detail}`);
  return ok;
}
function approx(name, got, expected, tol) {
  const ok = typeof got === 'number' && Number.isFinite(got) && Math.abs(got - expected) <= tol;
  return check(name, ok, `got=${fmt(got)} expected=${fmt(expected)} +/-${fmt(tol)}`);
}
function lessThan(name, got, limit) {
  const ok = typeof got === 'number' && got < limit;
  return check(name, ok, `got=${fmt(got)} expected<${fmt(limit)}`);
}
function greaterThan(name, got, limit) {
  const ok = typeof got === 'number' && got > limit;
  return check(name, ok, `got=${fmt(got)} expected>${fmt(limit)}`);
}
function eq(name, got, expected) {
  return check(name, got === expected, `got=${JSON.stringify(got)} expected=${JSON.stringify(expected)}`);
}
function eqColor(name, got, expected) {
  const ok = typeof got === 'string' && got.toLowerCase() === String(expected).toLowerCase();
  return check(name, ok, `got=${got} expected=${expected} (case-insensitive)`);
}
function range(name, got, lo, hi) {
  const ok = typeof got === 'number' && got >= lo && got <= hi;
  return check(name, ok, `got=${fmt(got)} expected in [${fmt(lo)}, ${fmt(hi)}]`);
}

try {
  const baseUrl = process.env.BASE_URL ?? 'http://localhost:5173';
  await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 30000 });
  await sleep(500);

  // Install page helpers. Pair match uses either order.
  await page.evaluate(() => {
    const st = () => window.__kka.getState();
    const pairList = () => st().cables.map((c) => `${c.a}-${c.b} (#${c.id})`);
    const findCable = (a, b) =>
      st().cables.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)) ?? null;
    const findCables = (a, b) =>
      st().cables.filter((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
    const coreStroke = (el) => el?.querySelector('path.cCore')?.getAttribute('stroke') ?? null;
    const strokeForId = (id) => {
      const gs = [...document.querySelectorAll('.cables > g.cable')];
      // Use a data attribute first when the board sets one.
      // Otherwise use cable order in state.
      let idx = gs.findIndex((g) =>
        g.dataset?.cableId === id ||
        g.getAttribute('data-cable-id') === id ||
        g.getAttribute('data-id') === id);
      if (idx < 0) idx = st().cables.findIndex((c) => c.id === id);
      if (idx < 0) return null;
      const el = gs[idx];
      const direct = coreStroke(el);
      if (direct) return direct;
      // A hovered cable sits in the top layer.
      const ghostD = el?.querySelector('path')?.getAttribute('d') ?? null;
      const tops = [...document.querySelectorAll('.cablesTop g.topCable path.cCore')];
      const top = ghostD ? tops.find((p) => p.getAttribute('d') === ghostD) : tops[0];
      return top ? top.getAttribute('stroke') : null;
    };
    window.__pf = {
      pairList,
      findCable,
      strokeForId,
      comp(key) {
        return st().sim?.analog?.components?.[key] ?? null;
      },
      cableReading(a, b) {
        const c = findCable(a, b);
        if (!c) return { missing: true, id: null, a, b, analog: null, stroke: null, available: pairList() };
        return {
          missing: false, id: c.id, a: c.a, b: c.b, color: c.color,
          analog: st().sim?.analog?.cables?.[c.id] ?? null,
          stroke: strokeForId(c.id),
        };
      },
      cableReadingById(id) {
        const c = st().cables.find((x) => x.id === id) ?? null;
        if (!c) return { missing: true, id, a: null, b: null, analog: null, stroke: null, available: pairList() };
        return {
          missing: false, id: c.id, a: c.a, b: c.b, color: c.color,
          analog: st().sim?.analog?.cables?.[c.id] ?? null,
          stroke: strokeForId(c.id),
        };
      },
      cablesByPair(a, b) {
        const list = findCables(a, b);
        if (!list.length) return { missing: true, list: [], available: pairList() };
        return {
          missing: false,
          list: list.map((c) => ({
            id: c.id, a: c.a, b: c.b, color: c.color,
            analog: st().sim?.analog?.cables?.[c.id] ?? null,
            stroke: strokeForId(c.id),
          })),
        };
      },
      strokeForPair(a, b) {
        const c = findCable(a, b);
        return c ? strokeForId(c.id) : null;
      },
      lensRedFill() {
        const el = document.querySelector('circle[cx="1176"][cy="464"][r="12"]');
        return el ? (el.getAttribute('fill') ?? getComputedStyle(el).fill) : null;
      },
    };
  });

  const loadPreset = async (id) => {
    await page.evaluate(async (pid) => {
      const mod = await import('/src/presets.ts');
      const p = mod.PRESETS.find((x) => x.id === pid);
      if (!p) throw new Error(`preset not found: ${pid}; available: ${mod.PRESETS.map((x) => x.id).join(', ')}`);
      window.__kka.A.loadDoc({
        v: 2,
        cables: mod.presetCables(p),
        breakers: { motor: true, control: true },
        zr: p.zr ?? { delayMs: 3000, mode: 'düz' },
        motorFaz: p.motorFaz ?? 3,
        presetId: p.id,
        termikArmed: true,
      });
    }, id);
    await sleep(600);
  };
  const setCurrent = async (v) => {
    await page.evaluate((val) => window.__kka.A.setCurrentView(val), v);
    await sleep(600);
  };
  const pressOnly = async (btn) => { await page.evaluate((b) => window.__kka.A.pressButton(b), btn); };
  const tap = async (btn, holdMs = 300) => {
    await pressOnly(btn);
    await sleep(holdMs);
    await page.evaluate((b) => window.__kka.A.releaseButton(b), btn);
    await sleep(700);
  };
  const hold = async (btn) => {
    await pressOnly(btn);
    await sleep(600);
  };
  const releaseBtn = async (btn) => {
    await page.evaluate((b) => window.__kka.A.releaseButton(b), btn);
    await sleep(600);
  };
  const simExt = () => page.evaluate(() => window.__kka.getState().sim?.ext ?? null);
  const simMotor = () => page.evaluate(() => window.__kka.getState().sim?.motor ?? null);
  const simDev = () => page.evaluate(() => window.__kka.getState().sim?.dev ?? null);
  const comp = (k) => page.evaluate((key) => window.__kka.getState().sim?.analog?.components?.[key] ?? null, k);
  const shade = (amps) => page.evaluate(async (v) => (await import('/src/sim/analog.ts')).currentShade(v), amps);
  const cablePair = async (a, b) => {
    const r = await page.evaluate(([x, y]) => window.__pf.cableReading(x, y), [a, b]);
    if (r?.missing) {
      console.error(`FAIL LOUDLY pair not found: ${a}-${b}`);
      console.error(`available pairs: ${(r.available ?? []).join(', ')}`);
      check(`${a}-${b} pair present`, false, `pair absent; available pairs=${JSON.stringify(r.available ?? [])}`);
    }
    return r;
  };
  const cableById = async (id) => {
    const r = await page.evaluate((x) => window.__pf.cableReadingById(x), id);
    if (r?.missing) {
      console.error(`FAIL LOUDLY cable id not found: ${id}`);
      console.error(`available pairs: ${(r.available ?? []).join(', ')}`);
      check(`cable id ${id} present`, false, `id absent; available pairs=${JSON.stringify(r.available ?? [])}`);
    }
    return r;
  };
  const cablesByPair = async (a, b) => {
    const r = await page.evaluate(([x, y]) => window.__pf.cablesByPair(x, y), [a, b]);
    if (r?.missing) {
      console.error(`FAIL LOUDLY pair not found: ${a}-${b}`);
      console.error(`available pairs: ${(r.available ?? []).join(', ')}`);
      check(`${a}-${b} pair present`, false, `pair absent; available pairs=${JSON.stringify(r.available ?? [])}`);
      return [];
    }
    return r.list ?? [];
  };
  const strokeOf = async (a, b) => {
    const r = await cablePair(a, b);
    return r?.stroke ?? null;
  };
  const strokeOfId = async (id) => {
    const r = await cableById(id);
    return r?.stroke ?? null;
  };
  const screenshot = async (name, label) => {
    const file = path.join(shotDir, name);
    await page.screenshot({ path: file, fullPage: true });
    const exists = fs.existsSync(file) && fs.statSync(file).size > 0;
    console.log(`INFO [${currentScenario}] screenshot written: ${file}`);
    check(`${label} screenshot ${name} exists and is not empty`, exists, `got exists=${exists} expected=true path=${file}`);
    return file;
  };

  /* ================= T4 ================= */
  setScenario('T4');
  await loadPreset('t4');
  await setCurrent(true);
  {
    const ext = await simExt();
    eq('T4.1 ext.red true', ext?.red, true);
  }
  {
    const r = await comp('extRed');
    approx('T4.2 extRed volts', r?.volts, 230, 25);
    approx('T4.2 extRed amps', r?.amps, 0.261, 0.07);
    approx('T4.2 extRed watts', r?.watts, 60, 14);
  }
  const t4SeriesPairs = [
    ['sup.Rc', 'b1.c1'],
    ['b1.c2', 'ext.fazR'],
    ['ext.gnd', 'sup.Mp'],
  ];
  const t4SeriesLabels = ['sup.Rc-b1.c1', 'b1.c2-ext.fazR', 'ext.gnd-sup.Mp'];
  let t4Amps = [];
  for (let i = 0; i < t4SeriesPairs.length; i++) {
    const [a, b] = t4SeriesPairs[i];
    const cr = await cablePair(a, b);
    t4Amps.push(cr?.analog?.amps);
    approx(`T4.3 cable ${t4SeriesLabels[i]} amps`, cr?.analog?.amps, 0.261, 0.07);
  }
  {
    const valid = t4Amps.every((v) => typeof v === 'number' && Number.isFinite(v));
    const spread = valid ? Math.max(...t4Amps) - Math.min(...t4Amps) : NaN;
    check('T4.3 series amps spread <=0.03', valid && spread <= 0.03, `got amps=${JSON.stringify(t4Amps)} spread=${fmt(spread)} expected<=0.03`);
  }
  {
    const cr = await cablePair('sup.Rc', 'b1.c1');
    const expected = await shade(cr?.analog?.amps);
    const stroke = await strokeOf('sup.Rc', 'b1.c1');
    eqColor('T4.4 sup.Rc-b1.c1 stroke equals currentShade(amps)', stroke, expected);
    check('T4.4 sup.Rc-b1.c1 stroke is NOT #b71c1c', !(stroke ?? '').toLowerCase().includes('#b71c1c'), `got=${stroke} expected NOT #b71c1c`);
  }
  {
    const fill = await page.evaluate(() => window.__pf.lensRedFill());
    console.log('INFO [T4] lens selector used: circle[cx="1176"][cy="464"][r="12"]');
    // Lamps are exempt from current coloring: lit lens keeps shade(#c8352b, +0.3).
    eqColor('T4.5 ext red lens fill is original lit shade (lamp exempt)', fill, 'rgb(217,114,107)');
  }
  // Hover with a real mouse move.
  {
    const pt = await page.evaluate(([a, b]) => {
      const st = window.__kka.getState();
      const idx = st.cables.findIndex((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
      if (idx < 0) return { missing: true, available: st.cables.map((c) => `${c.a}-${c.b} (#${c.id})`) };
      const el = document.querySelectorAll('.cables > g.cable')[idx];
      let pathEl = el?.querySelector('path.cCore') ?? el?.querySelector('path') ?? null;
      if (!pathEl) {
        const ghostD = el?.querySelector('path')?.getAttribute('d');
        const tops = [...document.querySelectorAll('.cablesTop g.topCable path.cCore')];
        pathEl = tops.find((p) => p.getAttribute('d') === ghostD) ?? tops[0] ?? null;
      }
      if (!pathEl) return { missing: true, available: [] };
      const len = pathEl.getTotalLength();
      const p = pathEl.getPointAtLength(len * 0.5);
      const svg = pathEl.ownerSVGElement;
      const ctm = svg.getScreenCTM();
      const client = new DOMPoint(p.x, p.y).matrixTransform(ctm);
      return { x: client.x, y: client.y, idx };
    }, ['b1.c2', 'ext.fazR']);
    if (pt?.missing) {
      console.error(`FAIL LOUDLY hover pair not found: b1.c2-ext.fazR; available: ${(pt.available ?? []).join(', ')}`);
      check('T4.6 b1.c2-ext.fazR pair present for hover', false, `pair absent; available=${JSON.stringify(pt.available ?? [])}`);
    }
    if (pt && !pt.missing) await page.mouse.move(pt.x, pt.y);
    await sleep(300);
    const tip = await page.evaluate(() => document.querySelector('.currentTooltip')?.textContent ?? null);
    check('T4.6 .currentTooltip exists on hover', tip !== null, `got=${tip === null ? 'null (absent)' : 'present'} expected=present`);
    check("T4.6 tooltip contains 'Gerilim'", typeof tip === 'string' && tip.includes('Gerilim'), `got=${JSON.stringify(tip)} expected contains Gerilim`);
    check("T4.6 tooltip contains 'Akım'", typeof tip === 'string' && tip.includes('Akım'), `got=${JSON.stringify(tip)} expected contains Akım`);
    check("T4.6 tooltip contains 'Watt'", typeof tip === 'string' && tip.includes('Watt'), `got=${JSON.stringify(tip)} expected contains Watt`);
    await page.mouse.move(5, 5);
    await sleep(200);
  }
  await hold('b1');
  {
    const ext = await simExt();
    eq('T4.7 ext.red false while b1 held', ext?.red, false);
    const r = await comp('extRed');
    lessThan('T4.7 extRed amps <0.01 while b1 held', r?.amps, 0.01);
    for (let i = 0; i < t4SeriesPairs.length; i++) {
      const [a, b] = t4SeriesPairs[i];
      const cr = await cablePair(a, b);
      lessThan(`T4.7 cable ${t4SeriesLabels[i]} amps <0.01 while b1 held`, cr?.analog?.amps, 0.01);
      eqColor(`T4.7 cable ${t4SeriesLabels[i]} stroke #000000 while b1 held`, cr?.stroke, '#000000');
    }
  }
  await releaseBtn('b1');
  {
    const ext = await simExt();
    eq('T4.8 ext.red true after b1 release', ext?.red, true);
  }
  await setCurrent(false);
  {
    const stroke = await strokeOf('sup.Rc', 'b1.c1');
    eqColor('T4.9 cable stroke #b71c1c when current view off', stroke, '#b71c1c');
    const tip = await page.evaluate(() => document.querySelector('.currentTooltip'));
    check('T4.9 .currentTooltip absent when current view off', tip === null, `got=${tip === null ? 'absent' : 'present'} expected=absent`);
    const legend = await page.evaluate(() => document.querySelector('.currentLegend'));
    check('T4.9 .currentLegend absent when current view off', legend === null, `got=${legend === null ? 'absent' : 'present'} expected=absent`);
  }
  await setCurrent(true);
  {
    const legendText = await page.evaluate(() => document.querySelector('.currentLegend')?.textContent ?? null);
    check('T4.10 .currentLegend exists when current view on', legendText !== null, `got=${legendText === null ? 'absent' : 'present'} expected=present`);
    check("T4.10 legend contains '20 A'", typeof legendText === 'string' && legendText.includes('20 A'), `got=${JSON.stringify(legendText)} expected contains 20 A`);
  }
  await page.evaluate(() => window.__kka.A.setSettings({ akimAnim: true }));
  await sleep(500);
  {
    const names = await page.evaluate(() => [...document.querySelectorAll('path.currentFlow')].map((el) => getComputedStyle(el).animationName));
    const ok = names.some((n) => n === 'currentFlowAnim');
    check("T4.11 at least one path.currentFlow has animationName 'currentFlowAnim'", ok, `got count=${names.length} animationNames=${JSON.stringify(names.slice(0, 5))} expected at least one currentFlowAnim`);
  }
  await page.evaluate(() => window.__kka.A.setSettings({ akimAnim: false }));
  await sleep(300);

  /* ================= PARALLEL ================= */
  setScenario('PARALLEL');
  await page.evaluate(async () => {
    const mod = await import('/src/presets.ts');
    const p = mod.PRESETS.find((x) => x.id === 't4');
    if (!p) throw new Error('preset not found: t4');
    window.__kka.A.loadDoc({
      v: 2,
      cables: [...mod.presetCables(p), { id: 'par1', a: 'sup.Rc', b: 'b1.c1', color: '#b71c1c' }],
      breakers: { motor: true, control: true },
      zr: p.zr ?? { delayMs: 3000, mode: 'düz' },
      motorFaz: p.motorFaz ?? 3,
      presetId: p.id,
      termikArmed: true,
    });
  });
  await sleep(600);
  await setCurrent(true);
  {
    const list = await cablesByPair('sup.Rc', 'b1.c1');
    eq('PARALLEL.1 two sup.Rc-b1.c1 cables present', list.length, 2);
    for (const cr of list) {
      range(`PARALLEL.2 cable ${cr.id} amps in 0.05..0.26`, cr.analog?.amps, 0.05, 0.26);
    }
    const sum = list.reduce((s, cr) => s + (typeof cr.analog?.amps === 'number' ? cr.analog.amps : NaN), 0);
    approx('PARALLEL.3 parallel amps sum', sum, 0.261, 0.07);
    const par = list.find((cr) => cr.id === 'par1') ?? null;
    check('PARALLEL.4 par1 cable present', par !== null, `got par1=${par ? 'present' : 'absent'} expected=present ids=${JSON.stringify(list.map((c) => c.id))}`);
    if (par) {
      const expected = await shade(par.analog?.amps);
      const stroke = await strokeOfId('par1');
      eqColor('PARALLEL.5 par1 DOM stroke equals currentShade(par1 amps)', stroke, expected);
    }
  }

  /* ================= T5 ================= */
  setScenario('T5');
  await loadPreset('t5');
  await setCurrent(true);
  {
    eq('T5.1 motor.running false at start', (await simMotor())?.running, false);
    const ext = await simExt();
    eq('T5.1 ext.red true at start', ext?.red, true);
    eq('T5.1 ext.green false at start', ext?.green, false);
    lessThan('T5.1 motor amps <0.05 at start', (await comp('motor'))?.amps, 0.05);
    lessThan('T5.1 coilC1 amps <0.01 at start', (await comp('coilC1'))?.amps, 0.01);
    approx('T5.1 paket amps approx lamp-only 0.261 at start', (await comp('paket'))?.amps, 0.261, 0.07);
    approx('T5.1 breakerMotor amps approx lamp-only 0.261 at start', (await comp('breakerMotor'))?.amps, 0.261, 0.07);
    approx('T5.1 breakerControl amps approx red-lamp path 0.261 at start', (await comp('breakerControl'))?.amps, 0.261, 0.07);
  }
  await hold('b2');
  {
    eq('T5.2 dev.contactors.c1 true while b2 held', (await simDev())?.contactors?.c1, true);
    const motor = await simMotor();
    eq('T5.2 motor.running true while b2 held', motor?.running, true);
    eq('T5.2 motor.dir 1 while b2 held', motor?.dir, 1);
    const ext = await simExt();
    eq('T5.2 ext.green true while b2 held', ext?.green, true);
    eq('T5.2 ext.red false while b2 held', ext?.red, false);
  }
  let t5Motor = null;
  {
    t5Motor = await comp('motor');
    approx('T5.3 motor amps', t5Motor?.amps, 7.7, 1.8);
    range('T5.3 motor watts in 4600..6000', t5Motor?.watts, 4600, 6000);
    range('T5.3 motor volts in 180..280', t5Motor?.volts, 180, 280);
  }
  const t5PowerPairs = [
    ['sup.R', 'e.m1.a'],
    ['e.m1.b', 'c1.x1.a'],
    ['c1.x1.b', 'sup.U'],
  ];
  const t5PowerLabels = ['sup.R-e.m1.a', 'e.m1.b-c1.x1.a', 'c1.x1.b-sup.U'];
  for (let i = 0; i < t5PowerPairs.length; i++) {
    const [a, b] = t5PowerPairs[i];
    const cr = await cablePair(a, b);
    approx(`T5.4 cable ${t5PowerLabels[i]} amps equals motor amps +/-0.8`, cr?.analog?.amps, t5Motor?.amps, 0.8);
  }
  {
    approx('T5.5 coilC1 amps', (await comp('coilC1'))?.amps, 0.087, 0.03);
    const cr = await cablePair('sup.Rc', 'e.tc.a');
    greaterThan('T5.5 cable sup.Rc-e.tc.a amps >0.05', cr?.analog?.amps, 0.05);
  }
  {
    const coil = await comp('coilC1');
    const cr = await cablePair('c1.a2', 'sup.Mp');
    approx('T5.6 cable c1.a2-sup.Mp amps approx coilC1 amps +/-0.03', cr?.analog?.amps, coil?.amps, 0.03);
    approx('T5.7 paket amps approx motor amps +/-1.5', (await comp('paket'))?.amps, t5Motor?.amps, 1.5);
    approx('T5.7 estop amps approx motor amps +/-1.5', (await comp('estop'))?.amps, t5Motor?.amps, 1.5);
    greaterThan('T5.8 termik volts >180', (await comp('termik'))?.volts, 180);
    // Exempt parts keep original colors while carrying current: b2 cap stays
    // its body green, the lit green lens keeps its lit shade, ctrl panel
    // lamp keeps its own color. None may take the purple shade.
    const exemptProbe = await page.evaluate(() => {
      const lens = document.querySelector('circle[cx="1216"][cy="464"][r="12"]');
      const uses = [...document.querySelectorAll('use[href="#bt"]')];
      const lpUses = [...document.querySelectorAll('use[href="#lp"]')];
      return {
        greenLensFill: lens ? (lens.getAttribute('fill') ?? getComputedStyle(lens).fill) : null,
        btColors: uses.map((u) => u.getAttribute('color')),
        lpColors: lpUses.map((u) => u.getAttribute('color')),
      };
    });
    eqColor('T5.8b green lens keeps original lit shade (lamp exempt)', exemptProbe.greenLensFill, 'rgb(109,187,132)');
    // Exact expected colors: off lamps take shade(color, -0.52); ctrl lamp is
    // lit in T5 (sup.Rc live). Any purple tint, intermediate or max, fails.
    const darkened = ['rgb(104,10,13)', 'rgb(11,86,36)', 'rgb(115,78,12)', 'rgb(104,10,13)', 'rgb(116,116,116)'];
    const lpExpected = ['#d9141c', '#17b34a', '#f0a21a', '#d9141c', '#f2f2f2'];
    check(
      'T5.8c button caps equal exact body colors (button exempt)',
      exemptProbe.btColors.length === 4 && exemptProbe.btColors.every((c, i) => c === ['#d9141c', '#1f9a77', '#d9141c', '#1f9a77'][i]),
      `got btColors=${JSON.stringify(exemptProbe.btColors)} expected ["#d9141c","#1f9a77","#d9141c","#1f9a77"]`,
    );
    check(
      'T5.8d panel lamps equal exact lit/darkened colors (lamp exempt)',
      exemptProbe.lpColors.length === 5 && exemptProbe.lpColors.every((c, i) => c === lpExpected[i] || c === darkened[i]),
      `got lpColors=${JSON.stringify(exemptProbe.lpColors)} expected lit colors or their -0.52 darkened shades, index by index`,
    );
  }
  await screenshot('t5-running.png', 'T5.9');
  await releaseBtn('b2');
  {
    eq('T5.10 motor.running false after b2 release', (await simMotor())?.running, false);
    const ext = await simExt();
    eq('T5.10 ext.red true after b2 release', ext?.red, true);
    lessThan('T5.10 motor amps <0.05 after b2 release', (await comp('motor'))?.amps, 0.05);
  }

  /* ================= SCHEMATIC ================= */
  setScenario('SCHEMATIC');
  await loadPreset('t5');
  await setCurrent(true);
  await hold('b2');
  {
    const probe = await page.evaluate(() => {
      const curs = [...document.querySelectorAll('.schCur')];
      const paths = [...document.querySelectorAll('.schCur path')];
      const rgb = (s) => (s ? s.match(/\d+/g)?.slice(0, 3).map(Number) ?? [] : []);
      let purplePaths = 0;
      for (const p of paths.slice(0, 60)) {
        const cs = getComputedStyle(p);
        const f = rgb(cs.fill);
        const s = rgb(cs.stroke);
        // Purple shade has blue above red; ink has r == g == b.
        if ((f[2] > f[0] + 2) || (s[2] > s[0] + 2)) purplePaths += 1;
      }
      const inCur = (sel) => document.querySelectorAll(`.schCur ${sel}`).length;
      const diffOf = (p) => {
        const cs = getComputedStyle(p);
        const chan = (s) => { const a = s.split(',').map((x) => parseInt(x.replace(/\D/g, ''), 10)); return a.every(Number.isFinite) ? a : null; };
        const f = chan(cs.fill); const s = chan(cs.stroke);
        const diffs = [];
        if (f) diffs.push(f[2] - f[0]);
        if (s) diffs.push(s[2] - s[0]);
        return diffs.length ? Math.max(...diffs) : -1;
      };
      const maxDiff = (sel) => {
        const ps = [...document.querySelectorAll(`.schCur ${sel} path`)].slice(0, 40);
        return ps.length ? Math.max(...ps.map(diffOf)) : -1;
      };
      return {
        curCount: curs.length,
        glyphCount: paths.length,
        purplePaths,
        lampInCur: inCur('[data-glyph="iecLamp"]'),
        startInCur: inCur('[data-glyph="iecStart"]'),
        stopInCur: inCur('[data-glyph="iecStop"]'),
        fuseInCur: inCur('[data-glyph="iecAutoFuse"]'),
        coilInCur: inCur('[data-glyph="iecCoil"]'),
        fuseMaxDiff: maxDiff('[data-glyph="iecAutoFuse"]'),
        startMaxDiff: maxDiff('[data-glyph="iecStart"]'),
        coilMaxDiff: maxDiff('[data-glyph="iecCoil"]'),
        contactNOMaxDiff: maxDiff('[data-glyph="iecContactNO"]'),
        contactNCMaxDiff: maxDiff('[data-glyph="iecContactNC"]'),
        thermalMaxDiff: maxDiff('[data-glyph="iecThermalNC"]'),
        lampMaxDiff: maxDiff('[data-glyph="iecLamp"]'),
        segBright: [...document.querySelectorAll('.schCur')]
          .filter((g) => !g.querySelector('[data-glyph]'))
          .some((g) => [...g.querySelectorAll('path')].some((p) => diffOf(p) > 80)),
        olLabelDiff: (() => {
          const els = [...document.querySelectorAll('.schCur text')].filter((t) => t.textContent === 'F4');
          if (!els.length) return -1;
          const cs = getComputedStyle(els[0]);
          const chan = (s) => { const a = s.split(',').map((x) => parseInt(x.replace(/\D/g, ''), 10)); return a.every(Number.isFinite) ? a : null; };
          const f = chan(cs.fill);
          return f ? f[2] - f[0] : -1;
        })(),
      };
    });
    greaterThan('SCHEMATIC.1 at least 3 purple groups in live schematic while running', probe.curCount, 2);
    greaterThan('SCHEMATIC.2 at least 5 schematic paths in purple groups', probe.glyphCount, 4);
    greaterThan('SCHEMATIC.3 at least 5 paths computed purple (blue above red)', probe.purplePaths, 4);
    greaterThan('SCHEMATIC.3b lit lamp glyph inside purple group (H2 lit)', probe.lampInCur, 0);
    greaterThan('SCHEMATIC.3b2 lit lamp paths dark purple (blue-red >20)', probe.lampMaxDiff, 20);
    eq('SCHEMATIC.3b3 rail segment paths bright purple without glyph wrapper (F3 feed)', probe.segBright, true);
    greaterThan('SCHEMATIC.3b4 F4 label text purple (blue-red >20)', probe.olLabelDiff, 20);
    greaterThan('SCHEMATIC.3c pressed start button glyph inside purple group', probe.startInCur, 0);
    greaterThan('SCHEMATIC.3d fuse glyphs inside purple groups (F1+F3 feed the circuit)', probe.fuseInCur, 1);
    greaterThan('SCHEMATIC.3e coil glyph inside purple group while energized', probe.coilInCur, 0);
    greaterThan('SCHEMATIC.3f F3 fuse paths bright purple at motor current (blue-red >80)', probe.fuseMaxDiff, 80);
    greaterThan('SCHEMATIC.3g pressed S1E button paths dark purple (blue-red >20)', probe.startMaxDiff, 20);
    greaterThan('SCHEMATIC.3h K1 coil paths dark purple (blue-red >20)', probe.coilMaxDiff, 20);
    greaterThan('SCHEMATIC.3i closed K1 NO contact paths bright purple (blue-red >80)', probe.contactNOMaxDiff, 80);
    check('SCHEMATIC.3j open K1 NC contact paths stay ink (blue-red <=2)', probe.contactNCMaxDiff <= 2, `got diff=${probe.contactNCMaxDiff} expected <=2`);
    greaterThan('SCHEMATIC.3k OL 95-96 contact paths dark purple (blue-red >20)', probe.thermalMaxDiff, 20);
  }
  await screenshot('t5-schematic-running.png', 'SCHEMATIC.4');
  await releaseBtn('b2');
  {
    // Released: start button dead (ink), F3 no longer bright (lamp-only remainder).
    const stopped = await page.evaluate(() => {
      const diffOf = (p) => {
        const cs = getComputedStyle(p);
        const chan = (s) => { const a = s.split(',').map((x) => parseInt(x.replace(/\D/g, ''), 10)); return a.every(Number.isFinite) ? a : null; };
        const f = chan(cs.fill); const s = chan(cs.stroke);
        const diffs = [];
        if (f) diffs.push(f[2] - f[0]);
        if (s) diffs.push(s[2] - s[0]);
        return diffs.length ? Math.max(...diffs) : -1;
      };
      const maxDiff = (sel) => {
        const ps = [...document.querySelectorAll(`.schCur ${sel} path`)].slice(0, 40);
        return ps.length ? Math.max(...ps.map(diffOf)) : -1;
      };
      return {
        startMaxDiff: maxDiff('[data-glyph="iecStart"]'),
        fuseMaxDiff: maxDiff('[data-glyph="iecAutoFuse"]'),
        contactNOMaxDiff: maxDiff('[data-glyph="iecContactNO"]'),
      };
    });
    check('SCHEMATIC.4b released S1E button paths back to ink (blue-red <=2)', stopped.startMaxDiff <= 2, `got diff=${stopped.startMaxDiff} expected <=2`);
    check('SCHEMATIC.4c F3 fuse paths no longer bright after release (blue-red <80)', stopped.fuseMaxDiff < 80, `got diff=${stopped.fuseMaxDiff} expected <80`);
    check('SCHEMATIC.4d K1 NO contact paths back to ink after release (blue-red <=2)', stopped.contactNOMaxDiff <= 2, `got diff=${stopped.contactNOMaxDiff} expected <=2`);
  }
  await setCurrent(false);
  await sleep(400);
  {
    const n = await page.evaluate(() => document.querySelectorAll('.schCur').length);
    eq('SCHEMATIC.5 no purple groups when current view off', n, 0);
  }

  /* ================= T6 ================= */
  setScenario('T6');
  await loadPreset('t6');
  await setCurrent(true);
  {
    eq('T6.1 motor.running false at start', (await simMotor())?.running, false);
    const ext = await simExt();
    eq('T6.1 ext.red true at start', ext?.red, true);
  }
  await tap('b2');
  {
    eq('T6.2 c1 true after b2 tap', (await simDev())?.contactors?.c1, true);
    eq('T6.2 motor.running true after b2 tap', (await simMotor())?.running, true);
    const ext = await simExt();
    eq('T6.2 ext.green true after b2 tap', ext?.green, true);
    approx('T6.2 motor amps after b2 tap', (await comp('motor'))?.amps, 7.7, 1.8);
  }
  await hold('b1');
  {
    eq('T6.3 motor.running false while b1 held', (await simMotor())?.running, false);
    const ext = await simExt();
    eq('T6.3 ext.red true while b1 held', ext?.red, true);
    eq('T6.3 ext.green false while b1 held', ext?.green, false);
    lessThan('T6.3 motor amps <0.05 while b1 held', (await comp('motor'))?.amps, 0.05);
    const powerPairs = [
      ['e.m1.b', 'c1.x1.a'],
      ['e.m2.b', 'c1.x2.a'],
      ['e.m3.b', 'c1.x3.a'],
      ['c1.x1.b', 'sup.U'],
      ['c1.x2.b', 'sup.V'],
      ['c1.x3.b', 'sup.W'],
    ];
    let blackCount = 0;
    const strokes = [];
    for (const [a, b] of powerPairs) {
      const stroke = await strokeOf(a, b);
      strokes.push(`${a}-${b}:${stroke}`);
      if ((stroke ?? '').toLowerCase() === '#000000') blackCount += 1;
    }
    check("T6.3 at least 3 power-path strokes '#000000' while b1 held", blackCount >= 3, `got blackCount=${blackCount} strokes=${JSON.stringify(strokes)} expected>=3`);
  }
  await screenshot('t6-stopped.png', 'T6.4');
  await releaseBtn('b1');
  {
    eq('T6.5 motor.running still false after b1 release', (await simMotor())?.running, false);
    eq('T6.5 c1 false after b1 release', (await simDev())?.contactors?.c1, false);
  }

  /* ================= T7 ================= */
  setScenario('T7');
  await loadPreset('t7');
  await setCurrent(true);
  {
    eq('T7.1 motor.running false at start', (await simMotor())?.running, false);
  }
  await hold('b4');
  {
    eq('T7.2 c1 true while b4 held', (await simDev())?.contactors?.c1, true);
    eq('T7.2 motor.running true while b4 held', (await simMotor())?.running, true);
  }
  await releaseBtn('b4');
  {
    eq('T7.3 motor.running false after b4 release', (await simMotor())?.running, false);
  }
  await tap('b2');
  {
    eq('T7.4 motor.running true after b2 tap', (await simMotor())?.running, true);
    eq('T7.4 c1 true after b2 tap', (await simDev())?.contactors?.c1, true);
    greaterThan('T7.4 coilD1 amps >0.01 after b2 tap', (await comp('coilD1'))?.amps, 0.01);
    approx('T7.4 coilC1 amps after b2 tap', (await comp('coilC1'))?.amps, 0.087, 0.03);
    approx('T7.4 motor amps after b2 tap', (await comp('motor'))?.amps, 7.7, 1.8);
  }
  await hold('b1');
  {
    eq('T7.5 motor.running false while b1 held', (await simMotor())?.running, false);
    eq('T7.5 c1 false while b1 held', (await simDev())?.contactors?.c1, false);
  }
  await releaseBtn('b1');

  /* ================= T8 ================= */
  setScenario('T8');
  await loadPreset('t8');
  await setCurrent(true);
  await tap('b2');
  {
    eq('T8.1 motor.running true after b2 tap', (await simMotor())?.running, true);
  }
  await hold('b3');
  {
    eq('T8.2 motor.running false while b3 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b3');
  await tap('b4');
  {
    eq('T8.3 motor.running true after b4 tap', (await simMotor())?.running, true);
  }
  await hold('b1');
  {
    eq('T8.4 motor.running false while b1 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');

  /* ================= T10 ================= */
  setScenario('T10');
  await loadPreset('t10');
  await setCurrent(true);
  await tap('b2');
  {
    eq('T10.1 c1 true after b2 tap', (await simDev())?.contactors?.c1, true);
    eq('T10.1 motor.dir 1 after b2 tap', (await simMotor())?.dir, 1);
    const ext = await simExt();
    eq('T10.1 ext.green true after b2 tap', ext?.green, true);
    approx('T10.1 motor amps after b2 tap', (await comp('motor'))?.amps, 7.7, 1.8);
  }
  await pressOnly('b4');
  await sleep(700);
  {
    const dev = await simDev();
    eq('T10.2 c2 false while b4 held forward', dev?.contactors?.c2, false);
    eq('T10.2 c1 true while b4 held forward', dev?.contactors?.c1, true);
    const motor = await simMotor();
    eq('T10.2 motor.dir 1 while b4 held forward', motor?.dir, 1);
    eq('T10.2 motor.running true while b4 held forward', motor?.running, true);
  }
  await releaseBtn('b4');
  await hold('b1');
  {
    eq('T10.3 motor.running false while b1 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');
  await tap('b4');
  {
    const dev = await simDev();
    eq('T10.4 c2 true after b4 tap', dev?.contactors?.c2, true);
    eq('T10.4 c1 false after b4 tap', dev?.contactors?.c1, false);
    eq('T10.4 motor.dir -1 after b4 tap', (await simMotor())?.dir, -1);
    const ext = await simExt();
    eq('T10.4 ext.yellow true after b4 tap', ext?.yellow, true);
    approx('T10.4 motor amps after b4 tap', (await comp('motor'))?.amps, 7.7, 1.8);
  }
  await screenshot('t10-reverse.png', 'T10.5');
  await hold('b2');
  {
    eq('T10.6 c1 false while b2 held reverse', (await simDev())?.contactors?.c1, false);
    eq('T10.6 motor.dir -1 while b2 held reverse', (await simMotor())?.dir, -1);
  }
  await releaseBtn('b2');
  await hold('b1');
  {
    eq('T10.7 motor.running false while b1 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');

  /* ================= T11 ================= */
  setScenario('T11');
  await loadPreset('t11');
  await setCurrent(true);
  await tap('b2');
  {
    const motor = await simMotor();
    eq('T11.1 motor.dir 1 after b2 tap', motor?.dir, 1);
    eq('T11.1 motor.running true after b2 tap', motor?.running, true);
  }
  await pressOnly('b4');
  await sleep(700);
  {
    const dev = await simDev();
    eq('T11.2 c1 false while b4 held', dev?.contactors?.c1, false);
    eq('T11.2 c2 true while b4 held', dev?.contactors?.c2, true);
    eq('T11.2 motor.dir -1 while b4 held', (await simMotor())?.dir, -1);
  }
  await releaseBtn('b4');
  {
    const motor = await simMotor();
    eq('T11.3 motor.dir -1 after b4 release', motor?.dir, -1);
    eq('T11.3 motor.running true after b4 release', motor?.running, true);
  }
  await hold('b1');
  {
    eq('T11.4 motor.running false while b1 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');

  /* ================= T13 ================= */
  setScenario('T13');
  await loadPreset('t13');
  await page.evaluate(() => window.__kka.A.setZr({ delayMs: 1500, mode: 'düz' }));
  await sleep(400);
  await setCurrent(true);
  const t13Start = Date.now();
  await tap('b2');
  {
    eq('T13.1 motor.running true about 700ms after tap', (await simMotor())?.running, true);
    approx('T13.1 coilZR amps while running', (await comp('coilZR'))?.amps, 0.043, 0.025);
  }
  let t13Elapsed = null;
  for (let i = 0; i < 27; i++) {
    await sleep(300);
    const motor = await simMotor();
    if (!motor?.running) {
      t13Elapsed = Date.now() - t13Start;
      break;
    }
  }
  if (t13Elapsed === null) t13Elapsed = Date.now() - t13Start;
  {
    eq('T13.2 motor stopped after ZR delay', (await simMotor())?.running, false);
    lessThan('T13.2 coilC1 amps <0.01 after ZR stop', (await comp('coilC1'))?.amps, 0.01);
    lessThan('T13.2 motor amps <0.05 after ZR stop', (await comp('motor'))?.amps, 0.05);
    check('T13.2 elapsed since tap >1.2s at stop', typeof t13Elapsed === 'number' && t13Elapsed > 1200, `got elapsedMs=${fmt(t13Elapsed)} expected>1200`);
  }
  await tap('b2');
  {
    eq('T13.3 motor.running true after second b2 tap', (await simMotor())?.running, true);
  }
  await hold('b1');
  {
    eq('T13.4 motor.running false while b1 held within settle', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');

  /* ================= T15 ================= */
  setScenario('T15');
  await loadPreset('t15');
  await setCurrent(true);
  await tap('b2');
  {
    const motor = await simMotor();
    eq('T15.1 motor.dir 1 after b2 tap', motor?.dir, 1);
    eq('T15.1 motor.running true after b2 tap', motor?.running, true);
  }
  await pressOnly('b3');
  await sleep(700);
  {
    eq('T15.2 motor.running false while b3 held 700ms', (await simMotor())?.running, false);
    eq('T15.2 dev.d1 true while b3 held', (await simDev())?.d1, true);
    greaterThan('T15.2 coilD1 amps >0.01 while b3 held', (await comp('coilD1'))?.amps, 0.01);
  }
  await releaseBtn('b3');
  {
    eq('T15.3 motor.running false after b3 release', (await simMotor())?.running, false);
  }
  await tap('b4');
  {
    eq('T15.4 motor.dir -1 after b4 tap', (await simMotor())?.dir, -1);
    eq('T15.4 motor.running true after b4 tap', (await simMotor())?.running, true);
  }
  await hold('b3');
  {
    eq('T15.5 motor.running false while b3 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b3');

  /* ================= T16 ================= */
  setScenario('T16');
  await loadPreset('t16');
  await setCurrent(true);
  await hold('b2');
  {
    const during = await simDev();
    eq('T16.1 c1 true while b2 held (start pulse)', during?.contactors?.c1, true);
    eq('T16.1 c3 true while b2 held', during?.contactors?.c3, true);
  }
  await releaseBtn('b2');
  {
    eq('T16.1 motor.running true after first b2 tap', (await simMotor())?.running, true);
    const dev = await simDev();
    // K3 NC opens the K1 start branch once K3 seals, so K1 drops after release (behave.mjs T16 design).
    eq('T16.1 c1 false after release (K1 pulse dropped, K3 sealed)', dev?.contactors?.c1, false);
    eq('T16.1 c3 true after first b2 tap', dev?.contactors?.c3, true);
    approx('T16.1 motor amps after first b2 tap', (await comp('motor'))?.amps, 7.7, 1.8);
  }
  await tap('b2');
  {
    eq('T16.2 motor.running false after second b2 tap', (await simMotor())?.running, false);
    const dev = await simDev();
    eq('T16.2 c1 false after second b2 tap', dev?.contactors?.c1, false);
    eq('T16.2 c3 false after second b2 tap', dev?.contactors?.c3, false);
    lessThan('T16.2 motor amps <0.05 after second b2 tap', (await comp('motor'))?.amps, 0.05);
  }
  await tap('b2');
  {
    eq('T16.3 motor.running true after third b2 tap', (await simMotor())?.running, true);
  }
  await hold('b1');
  await releaseBtn('b1');

  /* ================= T19 ================= */
  setScenario('T19');
  await loadPreset('t19');
  {
    eq('T19.1 motorFaz 1 after load', await page.evaluate(() => window.__kka.getState().motorFaz), 1);
  }
  await setCurrent(true);
  {
    eq('T19.2 motor.running false at start', (await simMotor())?.running, false);
  }
  await tap('b2');
  {
    eq('T19.3 motor.running true after b2 tap', (await simMotor())?.running, true);
    const motor = await comp('motor');
    range('T19.3 motor amps in 1.8..4.5', motor?.amps, 1.8, 4.5);
    range('T19.3 motor watts in 700..1800', motor?.watts, 700, 1800);
    const cr = await cablePair('sup.W', 'sup.Mp');
    greaterThan('T19.4 cable sup.W-sup.Mp amps > motor amps', cr?.analog?.amps, motor?.amps);
    range('T19.4 cable sup.W-sup.Mp amps in 3.5..7', cr?.analog?.amps, 3.5, 7);
  }
  await hold('b1');
  {
    eq('T19.5 motor.running false while b1 held', (await simMotor())?.running, false);
    lessThan('T19.5 motor amps <0.05 while b1 held', (await comp('motor'))?.amps, 0.05);
  }
  await releaseBtn('b1');

  /* ================= T20 ================= */
  setScenario('T20');
  await loadPreset('t20');
  {
    eq('T20.1 motorFaz 1 after load', await page.evaluate(() => window.__kka.getState().motorFaz), 1);
  }
  await setCurrent(true);
  await tap('b2');
  {
    eq('T20.2 motor.running true after b2 tap', (await simMotor())?.running, true);
    greaterThan('T20.2 motor amps >1.8 after b2 tap', (await comp('motor'))?.amps, 1.8);
  }
  await hold('b1');
  {
    eq('T20.3 motor.running false while b1 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');
  await tap('b4');
  {
    const dev = await simDev();
    eq('T20.4 c2 true after b4 tap', dev?.contactors?.c2, true);
    eq('T20.4 c1 false after b4 tap', dev?.contactors?.c1, false);
    eq('T20.4 motor.running true after b4 tap', (await simMotor())?.running, true);
    greaterThan('T20.4 motor amps >1.8 after b4 tap', (await comp('motor'))?.amps, 1.8);
  }
  await hold('b1');
  {
    eq('T20.5 motor.running false while b1 held', (await simMotor())?.running, false);
  }
  await releaseBtn('b1');

  /* ================= SHORT ================= */
  setScenario('SHORT');
  await page.evaluate(() => {
    window.__kka.A.loadDoc({
      v: 2,
      cables: [{ id: 's1', a: 'sup.Rc', b: 'sup.Mp', color: '#b71c1c' }],
      breakers: { motor: true, control: true },
      zr: { delayMs: 3000, mode: 'düz' },
      motorFaz: 3,
      termikArmed: true,
    });
  });
  await sleep(600);
  await setCurrent(true);
  {
    const shortsLen = await page.evaluate(() => window.__kka.getState().sim?.shorts?.length ?? null);
    check('SHORT.1 sim.shorts.length >0', typeof shortsLen === 'number' && shortsLen > 0, `got=${fmt(shortsLen)} expected>0`);
    const cr = await cablePair('sup.Rc', 'sup.Mp');
    greaterThan('SHORT.2 analog cables.s1 amps >400', cr?.analog?.amps, 400);
    const stroke = await strokeOf('sup.Rc', 'sup.Mp');
    eqColor('SHORT.2 s1 stroke #7b2ff7', stroke, '#7b2ff7');
    greaterThan('SHORT.3 breakerControl amps >400', (await comp('breakerControl'))?.amps, 400);
  }

  /* ================= SOLVER ================= */
  setScenario('SOLVER');
  {
    const out = await page.evaluate(async () => {
      const mod = await import('/src/sim/analog.ts');
      return mod.solveAnalog({
        cables: [],
        pressed: { b1: false, b2: false, b3: false, b4: false },
        breakers: { motor: true, control: true },
        paket: true,
        estop: false,
        termikArmed: true,
        dev: { contactors: { c1: false, c2: false, c3: false, c4: false }, d1: false, zr: { energized: false, elapsed: 0, closed: false }, termik: { armed: true } },
        motorMode: 3,
      });
    });
    const lw = out?.components?.lampWhite ?? null;
    approx('SOLVER.1 lampWhite volts motorMode 3', lw?.volts, 230, 15);
    approx('SOLVER.1 lampWhite amps motorMode 3', lw?.amps, 0.261, 0.05);
    approx('SOLVER.1 lampWhite watts motorMode 3', lw?.watts, 60, 10);
    lessThan('SOLVER.1 motor amps <0.01 motorMode 3 no cables', out?.components?.motor?.amps, 0.01);
  }
  {
    const out = await page.evaluate(async () => {
      const mod = await import('/src/sim/analog.ts');
      return mod.solveAnalog({
        cables: [
          { id: 'm1', a: 'sup.R', b: 'sup.U' },
          { id: 'm2', a: 'sup.W', b: 'sup.Mp' },
        ],
        pressed: { b1: false, b2: false, b3: false, b4: false },
        breakers: { motor: true, control: true },
        paket: true,
        estop: false,
        termikArmed: true,
        dev: { contactors: { c1: false, c2: false, c3: false, c4: false }, d1: false, zr: { energized: false, elapsed: 0, closed: false }, termik: { armed: true } },
        motorMode: 1,
      });
    });
    range('SOLVER.2 motor amps in 1.8..4.5 motorMode 1', out?.components?.motor?.amps, 1.8, 4.5);
    range('SOLVER.2 motor watts in 700..1800 motorMode 1', out?.components?.motor?.watts, 700, 1800);
  }
  {
    // Neutral-first cable (a = sup.Mp at 0 V): energy flows b to a, so dir must be -1.
    const out = await page.evaluate(async () => {
      const { solveAnalog } = await import('/src/sim/analog.ts');
      return solveAnalog({
        cables: [{ id: 'n1', a: 'sup.Mp', b: 'sup.Rc', color: '#b71c1c' }],
        pressed: { b1: false, b2: false, b3: false, b4: false },
        breakers: { motor: true, control: true },
        paket: true,
        estop: false,
        termikArmed: true,
        dev: { contactors: { c1: false, c2: false, c3: false, c4: false }, d1: false, zr: { energized: false, elapsed: 0, closed: false }, termik: { armed: true } },
        motorMode: 3,
      });
    });
    eq('SOLVER.3 neutral-first cable dir -1 (flow b to a)', out?.cables?.n1?.dir, -1);
    greaterThan('SOLVER.3 neutral-first cable amps >400', out?.cables?.n1?.amps, 400);
    greaterThan('SOLVER.3 byPair sup.Mp|sup.Rc amps >400', out?.byPair?.['sup.Mp|sup.Rc'], 400);
    const shades = await page.evaluate(async () => {
      const { currentShade } = await import('/src/sim/analog.ts');
      return { zero: currentShade(0), tiny: currentShade(0.004), max: currentShade(20), over: currentShade(1150) };
    });
    eqColor("SOLVER.4 currentShade(0) is '#000000'", shades.zero, '#000000');
    eqColor("SOLVER.4 currentShade(0.004) is '#000000'", shades.tiny, '#000000');
    eqColor("SOLVER.4 currentShade(20) is '#7b2ff7'", shades.max, '#7b2ff7');
    eqColor("SOLVER.4 currentShade(1150) clamps to '#7b2ff7'", shades.over, '#7b2ff7');
    const mids = await page.evaluate(async () => {
      const { currentShade } = await import('/src/sim/analog.ts');
      return { a5: currentShade(5), a10: currentShade(10), ctrl: currentShade(0.261) };
    });
    eqColor("SOLVER.4 currentShade(5) is '#5721af'", mids.a5, '#5721af');
    eqColor("SOLVER.4 currentShade(10) is '#6728d0'", mids.a10, '#6728d0');
    check(
      'SOLVER.4 control current 0.261A shades visible dark purple (blue above red by 20+)',
      (() => { const n = parseInt(mids.ctrl.slice(1), 16); const r = (n >> 16) & 255; const b = n & 255; return b > r + 20 && mids.ctrl !== '#000000'; })(),
      `got ${mids.ctrl} expected dark purple with blue above red by 20+`,
    );
  }

  /* ================= MOBILE ================= */
  setScenario('MOBILE');
  await page.setViewport({ width: 390, height: 844 });
  await loadPreset('t5');
  await setCurrent(true);
  await sleep(400);
  {
    const found = await page.evaluate(() => {
      const byClass = document.querySelector('button.currentToggle');
      if (byClass) return { selector: 'button.currentToggle', text: byClass.textContent ?? '', ariaChecked: byClass.getAttribute('aria-checked') };
      const byAria = [...document.querySelectorAll('[aria-checked]')].find((el) => (el.textContent ?? '').includes('Akım'));
      if (byAria) return { selector: '[aria-checked] with text Akım', text: byAria.textContent ?? '', ariaChecked: byAria.getAttribute('aria-checked') };
      return { selector: null, text: null, ariaChecked: null };
    });
    console.log(`INFO [MOBILE] header toggle selector found: ${found.selector}`);
    check('MOBILE.1 header current toggle button exists', found.selector !== null, `got selector=${JSON.stringify(found.selector)} text=${JSON.stringify(found.text)} ariaChecked=${JSON.stringify(found.ariaChecked)} expected=selector present`);
  }
  await screenshot('mobile-t5.png', 'MOBILE.2');
  await page.setViewport({ width: 1500, height: 1000 });
  await sleep(300);
} catch (e) {
  console.log(`FAIL [${currentScenario}] unhandled error during proof :: ${e instanceof Error ? e.stack ?? String(e) : String(e)}`);
  const st = scenarioStats.get(currentScenario) ?? { pass: 0, fail: 0, failures: [] };
  if (!scenarioStats.has(currentScenario)) scenarioStats.set(currentScenario, st);
  st.fail += 1;
  st.failures.push(`unhandled error :: ${e instanceof Error ? String(e) : String(e)}`);
} finally {
  let totalPass = 0;
  let totalFail = 0;
  console.log('\n=== SUMMARY ===');
  for (const [name, st] of scenarioStats.entries()) {
    totalPass += st.pass;
    totalFail += st.fail;
    console.log(`SUMMARY ${name}: PASS=${st.pass} FAIL=${st.fail}`);
    for (const f of st.failures) console.log(`FAILURE ${name} :: ${f}`);
  }
  console.log(`SUMMARY TOTAL: PASS=${totalPass} FAIL=${totalFail}`);
  console.log(`PAGE_ERRORS (${pageErrors.length}): ${JSON.stringify(pageErrors.slice(0, 10))}`);
  console.log(`CONSOLE_ERRORS (${consoleErrors.length}): ${JSON.stringify(consoleErrors.slice(0, 10))}`);
  await browser.close().catch(() => {});
  process.exit(totalFail > 0 ? 1 : 0);
}
