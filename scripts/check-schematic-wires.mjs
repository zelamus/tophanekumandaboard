// Wire-through-glyph check for the live schematic (IEC + ANSI, all presets).
// Loads every preset in the app, samples every non-glyph wire path in the
// rendered SVG, and fails when a wire sample lands strictly inside a glyph
// bounding box (2-unit inset, so leads that end exactly on a terminal edge
// pass). Dashed paths are skipped: they are mechanical links and the PE
// ground line, which starts at the motor ring by design.
//
// Run: npm run test:schematic   (starts the dev server itself when needed)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_BASE = process.env.SCH_URL || 'http://127.0.0.1:5180';
const PRESETS = ['t4', 't5', 't6', 't7', 't8', 't10', 't11', 't13', 't15', 't16', 't19', 't20'];

let puppeteer;
try {
  puppeteer = (await import('puppeteer-core')).default;
} catch {
  puppeteer = (await import(path.join(root, 'node_modules', 'puppeteer-core', 'lib', 'puppeteer', 'puppeteer-core.js').replace(/\\/g, '/'))).default;
}

function chromeExe() {
  const cands = [
    process.env.CHROME_EXE,
    'C:/Users/Walter/AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe',
  ].filter(Boolean);
  const base = 'C:/Users/Walter/AppData/Local/ms-playwright';
  if (fs.existsSync(base)) {
    for (const d of fs.readdirSync(base).sort().reverse()) {
      cands.push(path.join(base, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
      cands.push(path.join(base, d, 'chrome-win64', 'chrome.exe'));
    }
  }
  const hit = cands.find((c) => fs.existsSync(c));
  if (!hit) throw new Error('Chromium executable not found. Set CHROME_EXE.');
  return hit;
}

async function serverUp() {
  try {
    const r = await fetch(URL_BASE, { signal: AbortSignal.timeout(2000) });
    return r.status < 500;
  } catch {
    return false;
  }
}

let spawned = null;
if (!(await serverUp())) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  spawned = spawn(npm, ['run', 'dev', '-w', 'apps/web', '--', '--port', '5180', '--host', '127.0.0.1'], {
    cwd: root,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    if (await serverUp()) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!(await serverUp())) {
    spawned?.kill();
    throw new Error('Dev server did not start on ' + URL_BASE);
  }
}

function checkFn() {
  const svg = document.querySelector('.liveSchematicPanel .schematicSvg');
  if (!svg) return { error: 'no schematic svg' };
  const vb = svg.viewBox.baseVal;
  const r = svg.getBoundingClientRect();
  if (!r.width || !r.height) return { error: 'svg not laid out' };
  const sx = vb.width / r.width, sy = vb.height / r.height;
  const glyphs = [...svg.querySelectorAll('[data-glyph]')].map((g) => {
    const b = g.getBoundingClientRect();
    return {
      key: g.getAttribute('data-glyph'),
      x0: vb.x + (b.left - r.left) * sx, y0: vb.y + (b.top - r.top) * sy,
      x1: vb.x + (b.right - r.left) * sx, y1: vb.y + (b.bottom - r.top) * sy,
    };
  });
  const hits = [];
  const isDashed = (p) => {
    const v = p.getAttribute('stroke-dasharray') || getComputedStyle(p).strokeDasharray;
    return !!v && v !== 'none';
  };
  const paths = [...svg.querySelectorAll('path')].filter((p) => !p.closest('[data-glyph]'));
  for (const p of paths) {
    if (isDashed(p)) continue;
    let len = 0;
    try { len = p.getTotalLength(); } catch { continue; }
    if (!len) continue;
    const ctm = p.getScreenCTM();
    if (!ctm) continue;
    const step = Math.max(1.5, len / 400);
    for (let d = 0; d <= len; d += step) {
      const pt = p.getPointAtLength(d);
      const q = new DOMPoint(pt.x, pt.y).matrixTransform(ctm);
      const x = vb.x + (q.x - r.left) * sx;
      const y = vb.y + (q.y - r.top) * sy;
      for (const g of glyphs) {
        const inset = 2;
        if (x > g.x0 + inset && x < g.x1 - inset && y > g.y0 + inset && y < g.y1 - inset) {
          hits.push({
            glyph: g.key,
            box: [g.x0, g.y0, g.x1, g.y1].map((v) => +v.toFixed(1)),
            at: [+x.toFixed(1), +y.toFixed(1)],
            wire: (p.getAttribute('d') || '').slice(0, 70),
          });
          break;
        }
      }
      if (hits.length >= 20) break;
    }
    if (hits.length >= 20) break;
  }
  // Text check: no cable sample may land inside a label box. Stroked wires
  // expand by their half-width (1.2); filled glyph outlines sample at the
  // ink edge already, so they expand by 0. Rotated labels are skipped.
  const textBoxes = [...svg.querySelectorAll('text')]
    .filter((t) => t.textContent.trim() && !(t.getAttribute('transform') || '').includes('rotate'))
    .map((t) => {
      try {
        const bb = t.getBBox();
        const ctm = t.getScreenCTM();
        if (!ctm) return null;
        const corners = [
          [bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height],
        ].map(([px, py]) => {
          const q = new DOMPoint(px, py).matrixTransform(ctm);
          return [vb.x + (q.x - r.left) * sx, vb.y + (q.y - r.top) * sy];
        });
        return {
          text: t.textContent.trim(),
          x0: Math.min(...corners.map((c) => c[0])), y0: Math.min(...corners.map((c) => c[1])),
          x1: Math.max(...corners.map((c) => c[0])), y1: Math.max(...corners.map((c) => c[1])),
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const textHits = [];
  const allPaths = [...svg.querySelectorAll('path')];
  for (const p of allPaths) {
    if (textHits.length >= 20) break;
    let len = 0;
    try { len = p.getTotalLength(); } catch { continue; }
    if (!len) continue;
    const ctm = p.getScreenCTM();
    if (!ctm) continue;
    const filled = (getComputedStyle(p).fill || 'none') !== 'none';
    const exp = filled ? 0 : 1.2;
    const step = Math.max(1.5, len / 400);
    for (let d = 0; d <= len; d += step) {
      const pt = p.getPointAtLength(d);
      const q = new DOMPoint(pt.x, pt.y).matrixTransform(ctm);
      const x = vb.x + (q.x - r.left) * sx;
      const y = vb.y + (q.y - r.top) * sy;
      for (const b of textBoxes) {
        if (x > b.x0 - exp && x < b.x1 + exp && y > b.y0 - exp && y < b.y1 + exp) {
          textHits.push({
            text: b.text,
            box: [b.x0, b.y0, b.x1, b.y1].map((v) => +v.toFixed(1)),
            at: [+x.toFixed(1), +y.toFixed(1)],
            wire: (p.getAttribute('d') || '').slice(0, 70),
          });
          break;
        }
      }
      if (textHits.length >= 20) break;
    }
  }
  return { glyphCount: glyphs.length, wirePaths: paths.length, hits, textCount: textBoxes.length, textHits };
}

let exitCode = 0;
try {
  const browser = await puppeteer.launch({
    executablePath: chromeExe(),
    args: ['--no-sandbox'],
    defaultViewport: { width: 1600, height: 1200 },
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', String(e)));
  await page.goto(URL_BASE, { waitUntil: 'networkidle0' });
  await new Promise((res) => setTimeout(res, 600));
  for (const id of PRESETS) {
    await page.evaluate(async (pid) => {
      const kka = window.__kka;
      const mod = await import('/src/presets.ts');
      const p = mod.PRESETS.find((x) => x.id === pid);
      kka.A.loadDoc({
        v: 2,
        cables: mod.presetCables(p),
        breakers: { motor: true, control: true },
        zr: p.zr ?? { delayMs: 3000, mode: 'duz' },
        motorFaz: p.motorFaz ?? 3,
        presetId: p.id,
        termikArmed: true,
      });
    }, id);
    await new Promise((res) => setTimeout(res, 300));
    for (const norm of ['IEC', 'ANSI']) {
      await page.evaluate((n) => {
        const btn = [...document.querySelectorAll('.liveSchematicNorm button')].find((b) => b.textContent.trim() === n);
        btn?.click();
      }, norm);
      await new Promise((res) => setTimeout(res, 250));
      const res = await page.evaluate(checkFn);
      if (res.error) {
        exitCode = 1;
        console.log(`FAIL ${id} ${norm}: ${res.error}`);
      } else if (res.hits.length || res.textHits.length) {
        exitCode = 1;
        console.log(`FAIL ${id} ${norm}: ${res.hits.length} wire-through-glyph hit(s), ${res.textHits.length} text-on-cable hit(s), ${res.glyphCount} glyphs, ${res.textCount} texts`);
        for (const h of res.hits.slice(0, 6)) console.log(`  glyph=${h.glyph} box=${JSON.stringify(h.box)} at=${JSON.stringify(h.at)} wire="${h.wire}"`);
        for (const h of res.textHits.slice(0, 8)) console.log(`  text="${h.text}" box=${JSON.stringify(h.box)} at=${JSON.stringify(h.at)} wire="${h.wire}"`);
      } else {
        console.log(`PASS ${id} ${norm}: ${res.glyphCount} glyphs, ${res.wirePaths} wire paths, ${res.textCount} texts, no hits`);
      }
    }
  }
  await browser.close();
} finally {
  if (spawned) spawned.kill();
}
console.log(exitCode ? 'RESULT FAIL' : 'RESULT PASS');
process.exit(exitCode);
