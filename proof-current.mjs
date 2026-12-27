// Akim (current) view proof: node proof-current.mjs  (CHROME env = linux chrome binary)
// Modeled on behave.mjs. Scenarios: T4, T5, T6, SHORT, SOLVER.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const exe = process.env.CHROME ?? 'C:\\Users\\Walter\\AppData\\Local\\Temp\\opencode\\pw\\chrome-headless-shell\\win64-157.0.8103.38\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
const browser = await puppeteer.launch({ executablePath: exe, args: ['--no-sandbox'], defaultViewport: { width: 1500, height: 1000 } });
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
  return check(name, got === expected, `got=${fmt(got)} expected=${fmt(expected)}`);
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

  // Install page-side helpers. Pair match is either order.
  // Lens selector used below: circle[cx="1176"][cy="464"][r="12"]
  // It is the red lens: EXT_LAMP.lenses[1], lensY=464, lensR=12 in geometry.ts.
  await page.evaluate(() => {
    const findPair = (a, b) => {
      const st = window.__kka.getState();
      return st.cables.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)) ?? null;
    };
    const strokeForPair = (a, b) => {
      const st = window.__kka.getState();
      const idx = st.cables.findIndex((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
      if (idx < 0) return null;
      const main = document.querySelectorAll('.cables > g.cable')[idx];
      let core = main?.querySelector('path.cCore') ?? null;
      if (!core) {
        const ghostD = main?.querySelector('path')?.getAttribute('d');
        const tops = [...document.querySelectorAll('.cablesTop g.topCable path.cCore')];
        core = tops.find((p) => p.getAttribute('d') === ghostD) ?? tops[0] ?? null;
      }
      return core ? core.getAttribute('stroke') : null;
    };
    window.__pf = {
      findPair,
      strokeForPair,
      comp(key) {
        return window.__kka.getState().sim?.analog?.components?.[key] ?? null;
      },
      cableReading(a, b) {
        const c = findPair(a, b);
        if (!c) return null;
        return { id: c.id, a: c.a, b: c.b, color: c.color, analog: window.__kka.getState().sim?.analog?.cables?.[c.id] ?? null, stroke: strokeForPair(a, b) };
      },
      lensRedFill() {
        const el = document.querySelector('circle[cx="1176"][cy="464"][r="12"]');
        return el ? (el.getAttribute('fill') ?? getComputedStyle(el).fill) : null;
      },
    };
  });

  const loadPreset = async (id) => {
    await page.evaluate(async (pid) => {
      const kka = window.__kka;
      const mod = await import('/src/presets.ts');
      const p = mod.PRESETS.find((x) => x.id === pid);
      kka.A.loadDoc({ v: 1, cables: mod.presetCables(p), breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'd\u00fcz' }, termikArmed: true });
    }, id);
    await sleep(600);
  };
  const setCurrent = async (v) => {
    await page.evaluate((val) => window.__kka.A.setCurrentView(val), v);
    await sleep(600);
  };
  const press = async (id) => { await page.evaluate((b) => window.__kka.A.pressButton(b), id); await sleep(450); };
  const release = async (id) => { await page.evaluate((b) => window.__kka.A.releaseButton(b), id); await sleep(450); };
  const snap = async () => page.evaluate(async () => {
    const st = window.__kka.getState();
    const pf = window.__pf;
    return {
      ext: st.sim?.ext ?? null,
      motorRunning: st.sim?.motor?.running ?? null,
      c1: st.sim?.dev?.contactors?.c1 ?? null,
      shorts: st.sim?.shorts ?? null,
      comp: (k) => pf.comp(k),
      // functions do not survive evaluate return; caller uses pf helpers directly instead
    };
  });
  // Direct helpers (each call is a fresh evaluate, no stale snapshot).
  const simExt = () => page.evaluate(() => window.__kka.getState().sim?.ext ?? null);
  const simMotorRunning = () => page.evaluate(() => window.__kka.getState().sim?.motor?.running ?? null);
  const simC1 = () => page.evaluate(() => window.__kka.getState().sim?.dev?.contactors?.c1 ?? null);
  const comp = (k) => page.evaluate((key) => window.__kka.getState().sim?.analog?.components?.[key] ?? null, k);
  const cablePair = (a, b) => page.evaluate(([x, y]) => window.__pf.cableReading(x, y), [a, b]);
  const shade = (amps) => page.evaluate(async (v) => (await import('/src/sim/analog.ts')).currentShade(v), amps);

  /* ================= T4 ================= */
  setScenario('T4');
  await loadPreset('t4');
  await setCurrent(true);

  {
    const ext = await simExt();
    eq('T4.2 sim.ext.red true', ext?.red, true);
  }
  {
    const r = await comp('extRed');
    approx('T4.3 extRed volts', r?.volts, 230, 25);
    approx('T4.3 extRed amps', r?.amps, 0.261, 0.07);
    approx('T4.3 extRed watts', r?.watts, 60, 14);
  }
  const t4SeriesPairs = [
    ['sup.Rc', 'b1.c1'],
    ['b1.nc', 'ext.fazR'],
    ['ext.gnd', 'sup.Mp'],
  ];
  const t4SeriesLabels = ['sup.Rc-b1.c1', 'b1.nc-ext.fazR', 'ext.gnd-sup.Mp'];
  let t4Amps = [];
  for (let i = 0; i < t4SeriesPairs.length; i++) {
    const [a, b] = t4SeriesPairs[i];
    const cr = await cablePair(a, b);
    t4Amps.push(cr?.analog?.amps);
    approx(`T4.4 cable ${t4SeriesLabels[i]} amps`, cr?.analog?.amps, 0.261, 0.07);
  }
  {
    const valid = t4Amps.every((v) => typeof v === 'number' && Number.isFinite(v));
    const spread = valid ? Math.max(...t4Amps) - Math.min(...t4Amps) : NaN;
    check('T4.4 series cables mutually within 0.03', valid && spread <= 0.03, `got amps=${JSON.stringify(t4Amps)} spread=${fmt(spread)} expected<=0.03`);
  }
  {
    const cr = await cablePair('sup.Rc', 'b1.c1');
    const expected = await shade(cr?.analog?.amps);
    eqColor('T4.5 sup.Rc-b1.c1 DOM stroke equals currentShade(amps)', cr?.stroke, expected);
    check('T4.5 sup.Rc-b1.c1 DOM stroke is NOT #b71c1c', !(cr?.stroke ?? '').toLowerCase().includes('#b71c1c'), `got=${cr?.stroke} expected NOT #b71c1c`);
  }
  {
    const r = await comp('extRed');
    const expected = await shade(r?.amps);
    const fill = await page.evaluate(() => window.__pf.lensRedFill());
    console.log(`INFO [T4] lens selector used: circle[cx="1176"][cy="464"][r="12"]`);
    eqColor('T4.6 ext red lens fill equals currentShade(extRed amps)', fill, expected);
  }
  // Hover proof with real mouse.
  {
    const pt = await page.evaluate(([a, b]) => {
      const st = window.__kka.getState();
      const idx = st.cables.findIndex((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
      const el = document.querySelectorAll('.cables > g.cable')[idx];
      const path = el?.querySelector('path.cCore') ?? el?.querySelector('path');
      if (!path) return null;
      const len = path.getTotalLength();
      const p = path.getPointAtLength(len * 0.5);
      const svg = path.ownerSVGElement;
      const ctm = svg.getScreenCTM();
      const client = new DOMPoint(p.x, p.y).matrixTransform(ctm);
      return { x: client.x, y: client.y, idx };
    }, ['b1.nc', 'ext.fazR']);
    if (pt) await page.mouse.move(pt.x, pt.y);
    await sleep(300);
    const tip = await page.evaluate(() => document.querySelector('.currentTooltip')?.textContent ?? null);
    check('T4.7 .currentTooltip exists on hover', tip !== null, `got=${tip === null ? 'null (absent)' : 'present'} expected=present`);
    check("T4.7 tooltip contains 'Gerilim'", typeof tip === 'string' && tip.includes('Gerilim'), `got=${JSON.stringify(tip)} expected contains Gerilim`);
    check("T4.7 tooltip contains 'Ak\u0131m'", typeof tip === 'string' && tip.includes('Ak\u0131m'), `got=${JSON.stringify(tip)} expected contains Ak\u0131m`);
    check("T4.7 tooltip contains 'Watt'", typeof tip === 'string' && tip.includes('Watt'), `got=${JSON.stringify(tip)} expected contains Watt`);
    // Move away so the hovered cable returns to the main layer for later stroke reads.
    await page.mouse.move(5, 5);
    await sleep(200);
  }
  await press('b1');
  {
    const ext = await simExt();
    eq('T4.8 sim.ext.red false while b1 pressed', ext?.red, false);
    const r = await comp('extRed');
    lessThan('T4.8 extRed amps <0.01 while b1 pressed', r?.amps, 0.01);
    for (let i = 0; i < t4SeriesPairs.length; i++) {
      const [a, b] = t4SeriesPairs[i];
      const cr = await cablePair(a, b);
      lessThan(`T4.8 cable ${t4SeriesLabels[i]} amps <0.01 while b1 pressed`, cr?.analog?.amps, 0.01);
      eqColor(`T4.8 cable ${t4SeriesLabels[i]} DOM stroke #ffffff while b1 pressed`, cr?.stroke, '#ffffff');
    }
  }
  await release('b1');
  {
    const ext = await simExt();
    eq('T4.9 sim.ext.red true after b1 release', ext?.red, true);
  }
  await setCurrent(false);
  {
    const cr = await cablePair('sup.Rc', 'b1.c1');
    eqColor('T4.10 cable stroke back to #b71c1c when current view off', cr?.stroke, '#b71c1c');
    const tip = await page.evaluate(() => document.querySelector('.currentTooltip'));
    check('T4.10 .currentTooltip absent when current view off', tip === null, `got=${tip === null ? 'absent' : 'present'} expected=absent`);
    const legend = await page.evaluate(() => document.querySelector('.currentLegend'));
    check('T4.10 .currentLegend absent when current view off', legend === null, `got=${legend === null ? 'absent' : 'present'} expected=absent`);
  }
  await setCurrent(true);
  {
    const legendText = await page.evaluate(() => document.querySelector('.currentLegend')?.textContent ?? null);
    check('T4.11 .currentLegend exists when current view on', legendText !== null, `got=${legendText === null ? 'absent' : 'present'} expected=present`);
    check("T4.11 legend text contains '20 A' or '20A'", typeof legendText === 'string' && (legendText.includes('20 A') || legendText.includes('20A')), `got=${JSON.stringify(legendText)} expected contains 20 A/20A`);
  }
  await page.evaluate(() => window.__kka.A.setSettings({ akimAnim: true }));
  await sleep(500);
  {
    const flows = await page.evaluate(() => {
      const els = [...document.querySelectorAll('path.currentFlow')];
      return els.map((el) => getComputedStyle(el).animationName);
    });
    const ok = flows.some((n) => n && n !== 'none' && n !== '');
    check('T4.12 at least one path.currentFlow with animationName not none/empty when akimAnim on', ok, `got count=${flows.length} animationNames=${JSON.stringify(flows.slice(0, 5))} expected at least one not none/''`);
  }
  await page.evaluate(() => window.__kka.A.setSettings({ akimAnim: false }));
  await sleep(300);

  /* ================= T5 ================= */
  setScenario('T5');
  await loadPreset('t5');
  await setCurrent(true);
  {
    eq('T5.1 motor.running false at start', await simMotorRunning(), false);
    const ext = await simExt();
    eq('T5.1 ext.red true at start', ext?.red, true);
    eq('T5.1 ext.green false at start', ext?.green, false);
    lessThan('T5.1 motor amps <0.05 at start', (await comp('motor'))?.amps, 0.05);
    lessThan('T5.1 coilC1 amps <0.01 at start', (await comp('coilC1'))?.amps, 0.01);
  }
  await press('b2');
  {
    eq('T5.2 contacts c1 true while b2 held', await simC1(), true);
    eq('T5.2 motor.running true while b2 held', await simMotorRunning(), true);
    const ext = await simExt();
    eq('T5.2 ext.green true while b2 held', ext?.green, true);
    eq('T5.2 ext.red false while b2 held', ext?.red, false);
  }
  let t5Motor = null;
  {
    t5Motor = await comp('motor');
    approx('T5.3 motor amps', t5Motor?.amps, 7.94, 1.8);
    approx('T5.3 motor watts', t5Motor?.watts, 5463, 1000);
    range('T5.3 motor volts in 180..280', t5Motor?.volts, 180, 280);
  }
  {
    const p1 = await cablePair('e.m1.b', 'c1.m1.a');
    const p2 = await cablePair('c1.m1.b', 'sup.U');
    const diff1 = typeof p1?.analog?.amps === 'number' && typeof t5Motor?.amps === 'number' ? Math.abs(p1.analog.amps - t5Motor.amps) : NaN;
    const diff2 = typeof p2?.analog?.amps === 'number' && typeof t5Motor?.amps === 'number' ? Math.abs(p2.analog.amps - t5Motor.amps) : NaN;
    check('T5.4 cable e.m1.b-c1.m1.a amps equals motor amps +/-0.6', Number.isFinite(diff1) && diff1 <= 0.6, `got cable=${fmt(p1?.analog?.amps)} motor=${fmt(t5Motor?.amps)} diff=${fmt(diff1)} expected<=0.6`);
    check('T5.4 cable c1.m1.b-sup.U amps equals motor amps +/-0.6', Number.isFinite(diff2) && diff2 <= 0.6, `got cable=${fmt(p2?.analog?.amps)} motor=${fmt(t5Motor?.amps)} diff=${fmt(diff2)} expected<=0.6`);
  }
  {
    const coil = await comp('coilC1');
    approx('T5.5 coilC1 amps', coil?.amps, 0.087, 0.03);
    const cr = await cablePair('sup.Rc', 'e.tc.a');
    greaterThan('T5.5 cable sup.Rc-e.tc.a amps >0.05', cr?.analog?.amps, 0.05);
  }
  {
    const coil = await comp('coilC1');
    const cr = await cablePair('c1.a2', 'sup.Mp');
    const diff = typeof cr?.analog?.amps === 'number' && typeof coil?.amps === 'number' ? Math.abs(cr.analog.amps - coil.amps) : NaN;
    check('T5.6 cable c1.a2-sup.Mp amps approx coilC1 amps +/-0.03', Number.isFinite(diff) && diff <= 0.03, `got cable=${fmt(cr?.analog?.amps)} coilC1=${fmt(coil?.amps)} diff=${fmt(diff)} expected<=0.03`);
  }
  fs.mkdirSync('/tmp/opencode', { recursive: true });
  await page.screenshot({ path: '/tmp/opencode/proof-t5-running.png', fullPage: true });
  console.log('INFO [T5] screenshot written: /tmp/opencode/proof-t5-running.png');
  {
    const exists = fs.existsSync('/tmp/opencode/proof-t5-running.png') && fs.statSync('/tmp/opencode/proof-t5-running.png').size > 0;
    check('T5.7 screenshot file exists and non-empty', exists, `got exists=${exists} expected=true path=/tmp/opencode/proof-t5-running.png`);
  }
  await release('b2');
  {
    eq('T5.8 motor stopped after b2 release', await simMotorRunning(), false);
    const ext = await simExt();
    eq('T5.8 ext.red true after b2 release', ext?.red, true);
    lessThan('T5.8 motor amps <0.05 after b2 release', (await comp('motor'))?.amps, 0.05);
  }

  /* ================= T6 ================= */
  setScenario('T6');
  await loadPreset('t6');
  await setCurrent(true);
  {
    eq('T6.1 motor off at start', await simMotorRunning(), false);
    const ext = await simExt();
    eq('T6.1 ext.red on at start', ext?.red, true);
  }
  await page.evaluate(() => window.__kka.A.pressButton('b2'));
  await sleep(300);
  await page.evaluate(() => window.__kka.A.releaseButton('b2'));
  await sleep(600);
  {
    eq('T6.2 c1 true after b2 tap', await simC1(), true);
    eq('T6.2 motor.running true after b2 tap', await simMotorRunning(), true);
    const ext = await simExt();
    eq('T6.2 ext.green true after b2 tap', ext?.green, true);
    approx('T6.2 motor amps after b2 tap', (await comp('motor'))?.amps, 7.94, 1.8);
  }
  await press('b1');
  {
    eq('T6.3 motor off while b1 held', await simMotorRunning(), false);
    const ext = await simExt();
    eq('T6.3 ext.red true while b1 held', ext?.red, true);
    eq('T6.3 ext.green false while b1 held', ext?.green, false);
    lessThan('T6.3 motor amps <0.05 while b1 held', (await comp('motor'))?.amps, 0.05);
    const powerPairs = [
      ['e.m1.b', 'c1.m1.a'],
      ['e.m2.b', 'c1.m2.a'],
      ['e.m3.b', 'c1.x1.a'],
      ['c1.m1.b', 'sup.U'],
      ['c1.m2.b', 'sup.V'],
      ['c1.x1.b', 'sup.W'],
    ];
    let whiteCount = 0;
    const strokes = [];
    for (const [a, b] of powerPairs) {
      const cr = await cablePair(a, b);
      strokes.push(`${a}-${b}:${cr?.stroke}`);
      if ((cr?.stroke ?? '').toLowerCase() === '#ffffff') whiteCount += 1;
    }
    check("T6.3 at least 3 power-path cable strokes '#ffffff' while b1 held", whiteCount >= 3, `got whiteCount=${whiteCount} strokes=${JSON.stringify(strokes)} expected>=3`);
  }
  await page.screenshot({ path: '/tmp/opencode/proof-t6-stopped.png', fullPage: true });
  console.log('INFO [T6] screenshot written: /tmp/opencode/proof-t6-stopped.png');
  {
    const exists = fs.existsSync('/tmp/opencode/proof-t6-stopped.png') && fs.statSync('/tmp/opencode/proof-t6-stopped.png').size > 0;
    check('T6.4 screenshot file exists and non-empty', exists, `got exists=${exists} expected=true path=/tmp/opencode/proof-t6-stopped.png`);
  }
  await release('b1');
  {
    eq('T6.5 motor still off after b1 release (seal broken)', await simMotorRunning(), false);
    eq('T6.5 c1 false after b1 release', await simC1(), false);
  }

  /* ================= SHORT ================= */
  setScenario('SHORT');
  await page.evaluate(() => {
    window.__kka.A.loadDoc({ v: 1, cables: [{ id: 's1', a: 'sup.Rc', b: 'sup.Mp', color: '#b71c1c' }], breakers: { motor: true, control: true }, zr: { delayMs: 3000, mode: 'd\u00fcz' }, termikArmed: true });
  });
  await setCurrent(true);
  {
    const shortsLen = await page.evaluate(() => window.__kka.getState().sim?.shorts?.length ?? null);
    check('SHORT.2 sim.shorts.length >0', typeof shortsLen === 'number' && shortsLen > 0, `got=${fmt(shortsLen)} expected>0`);
    const cr = await cablePair('sup.Rc', 'sup.Mp');
    greaterThan('SHORT.2 analog.cables.s1 amps >400', cr?.analog?.amps, 400);
    eqColor('SHORT.2 s1 DOM stroke clamped #7b2ff7', cr?.stroke, '#7b2ff7');
    greaterThan('SHORT.2 components.breakerControl amps >400', (await comp('breakerControl'))?.amps, 400);
  }

  /* ================= SOLVER DIRECT ================= */
  setScenario('SOLVER');
  {
    const out = await page.evaluate(async () => {
      const mod = await import('/src/sim/analog.ts');
      const solveAnalog = mod.solveAnalog;
      return solveAnalog({
        cables: [],
        pressed: { b1: false, b2: false, b3: false, b4: false },
        breakers: { motor: true, control: true },
        paket: true,
        estop: false,
        termikArmed: true,
        dev: { contactors: { c1: false, c2: false, c3: false, c4: false }, d1: false, zr: { energized: false, elapsed: 0, closed: false }, termik: { armed: true } },
      });
    });
    const lw = out?.components?.lampWhite ?? null;
    approx('SOLVER.2 lampWhite volts', lw?.volts, 230, 15);
    approx('SOLVER.2 lampWhite amps', lw?.amps, 0.261, 0.05);
    approx('SOLVER.2 lampWhite watts', lw?.watts, 60, 10);
    lessThan('SOLVER.2 motor amps <0.01 with no cables', out?.components?.motor?.amps, 0.01);
  }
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
