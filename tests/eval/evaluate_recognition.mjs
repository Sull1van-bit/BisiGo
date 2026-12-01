#!/usr/bin/env node
/**
 * Reproducible headless Firefox evaluation script for BisiGo sign recognition.
 *
 * Compares the legacy pipeline (single-frame >= 0.38, 0.22 floor, rotating 6-crop,
 * no hand gate) against the new pipeline (two-stage CPU-WASM hand verification,
 * hand-centered ROI + mirror fallback, spatial hand overlap, top-1 / dominance
 * guard, >= 0.58 threshold, and 3-of-4 multi-frame confirmation) in headless Firefox
 * with WebGL disabled (`webgl.disabled = true`).
 *
 * Usage:
 *   node tests/eval/evaluate_recognition.mjs
 *   node tests/eval/evaluate_recognition.mjs --assert
 *   node tests/eval/evaluate_recognition.mjs --json /tmp/eval_results.json
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const REF_DIR = path.join(ROOT_DIR, 'public', 'roboflow-reference');
const NEG_DIR = path.join(__dirname, 'negatives');
const FIREFOX_BIN = process.env.FIREFOX_BIN || '/usr/bin/firefox';

const ARGS = process.argv.slice(2);
const SHOULD_ASSERT = ARGS.includes('--assert');
const JSON_IDX = ARGS.indexOf('--json');
const JSON_OUT = JSON_IDX !== -1 && ARGS[JSON_IDX + 1] ? ARGS[JSON_IDX + 1] : null;

const ABJAD_CLASSES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const ANGKA_CLASSES = [
  'Nol', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima',
  'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh',
];
const KATA_CLASSES = [
  'Kiri', 'Kanan', 'Atas', 'Bawah', 'Kamu', 'Saya', 'Siapa', 'Mana',
  'Menulis', 'Terima Kasih', 'Sama-sama', 'Apa', 'Betul', 'Salah', 'Lagi',
  'Laki-laki', 'Perempuan', 'Sahabat', 'Hubungan', 'Cinta', 'Kuat', 'Waktu', 'Ingin',
];

const CATEGORY_CLASSES = {
  abjad: ABJAD_CLASSES,
  angka: ANGKA_CLASSES,
  kata: KATA_CLASSES,
};

const ABJAD_SET = new Set(ABJAD_CLASSES);
const ANGKA_SET = new Set(ANGKA_CLASSES);
function getCategory(cls) {
  if (ABJAD_SET.has(cls)) return 'abjad';
  if (ANGKA_SET.has(cls)) return 'angka';
  return 'kata';
}

async function loadPuppeteerCore() {
  try {
    const mod = await import('puppeteer-core');
    return mod.default || mod;
  } catch {
    // Fallback to ~/.npm/_npx
  }
  const candidates = ['/home/sullivan/.npm/_npx/0f94ee7615faf582/node_modules/puppeteer-core'];
  const npxRoot = path.join(os.homedir(), '.npm', '_npx');
  if (fs.existsSync(npxRoot)) {
    for (const entry of fs.readdirSync(npxRoot)) {
      const candidate = path.join(npxRoot, entry, 'node_modules', 'puppeteer-core');
      if (!candidates.includes(candidate)) candidates.push(candidate);
    }
  }
  for (const dir of candidates) {
    const pkgPath = path.join(dir, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const entryAbs = path.resolve(dir, pkg.main || './lib/puppeteer/puppeteer-core.js');
    if (fs.existsSync(entryAbs)) {
      const mod = await import(pathToFileURL(entryAbs).href);
      return mod.default || mod;
    }
  }
  throw new Error('Could not locate puppeteer-core');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(err => (err ? reject(err) : resolve(port)));
    });
  });
}

async function startViteDev() {
  const port = await getFreePort();
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none' } }
  );
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) {
        return {
          url,
          stop: () => {
            if (!child.killed) child.kill('SIGTERM');
          },
        };
      }
    } catch {
      // Wait for socket
    }
    await new Promise(r => setTimeout(r, 150));
  }
  child.kill('SIGKILL');
  throw new Error('Timed out starting Vite dev server');
}

const posFiles = fs.readdirSync(REF_DIR).filter(f => f.endsWith('.jpg')).sort();
const posItems = posFiles.map(f => {
  const cls = f.replace(/\.jpg$/, '');
  return { file: f, cls, cat: getCategory(cls), url: `/roboflow-reference/${encodeURIComponent(f)}` };
});

const negFiles = fs.readdirSync(NEG_DIR).filter(f => f.endsWith('.jpg')).sort();
const negItems = negFiles.map(f => ({
  file: f,
  dataUrl: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(NEG_DIR, f)).toString('base64'),
}));

const server = await startViteDev();
const puppeteer = await loadPuppeteerCore();
const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: FIREFOX_BIN,
  headless: true,
  protocolTimeout: 300_000,
  extraPrefsFirefox: { 'webgl.disabled': true },
});

const externalRequests = [];
const pageErrors = [];

try {
  const page = await browser.newPage();
  page.on('pageerror', err => pageErrors.push(err?.message || String(err)));
  page.on('request', req => {
    const u = req.url();
    if (/^https?:\/\//i.test(u)) {
      try {
        const host = new URL(u).hostname;
        if (host !== '127.0.0.1' && host !== 'localhost') externalRequests.push(u);
      } catch {
        externalRequests.push(u);
      }
    }
  });

  await page.goto(server.url, { waitUntil: 'load', timeout: 30_000 });
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3000))]));
  await new Promise(r => setTimeout(r, 300));
  externalRequests.length = 0; // Reset after initial index.html/font load; track all model preload & recognition requests

  // Initialize shared helpers and models once in window.__evalHarness
  await page.evaluate(async () => {
    const visionMod = await import('/src/ml/detector.ts');
    const confirmMod = await import('/src/ml/confirmation.ts');

    await Promise.all([
      visionMod.preloadPatuliModel('kata'),
      visionMod.preloadPatuliModel('abjad'),
      visionMod.preloadPatuliModel('angka'),
    ]);

    const tfweb = window.tfweb;
    const legacyDetectors = {};
    for (const cat of ['kata', 'abjad', 'angka']) {
      const opts = new tfweb.ObjectDetectorOptions();
      opts.setMaxResults(5);
      opts.setScoreThreshold(0.22);
      opts.setNumThreads(1);
      legacyDetectors[cat] = await tfweb.ObjectDetector.create(`/ml/models/${cat}_v2.tflite`, opts);
    }

    const legacyRoiCanvas = document.createElement('canvas');
    legacyRoiCanvas.width = 320;
    legacyRoiCanvas.height = 320;
    const legacyCtx = legacyRoiCanvas.getContext('2d');
    let legacyCycleCounter = 0;

    function runLegacyOnRoi(detector, source, roi) {
      legacyCtx.save();
      legacyCtx.clearRect(0, 0, 320, 320);
      if (roi.flipX) {
        legacyCtx.translate(320, 0);
        legacyCtx.scale(-1, 1);
      }
      legacyCtx.drawImage(source, roi.sx, roi.sy, roi.size, roi.size, 0, 0, 320, 320);
      legacyCtx.restore();
      const proto = detector.detect(legacyRoiCanvas);
      const list = proto ? proto.getDetectionsList() : [];
      const preds = [];
      for (const det of list) {
        const top = det.getClassesList()?.[0];
        if (!top) continue;
        const cls = (top.getDisplayName() || top.getClassName() || '').trim();
        if (!cls) continue;
        preds.push({ class: cls, confidence: top.getScore(), x: 160, y: 160, width: 100, height: 100 });
      }
      return preds;
    }

    function detectLegacyFrame(source, cat, targetClass) {
      const t0 = performance.now();
      const detector = legacyDetectors[cat];
      const sw = source.width, sh = source.height;
      const minSide = Math.min(sw, sh);
      const centerRoi = { sx: Math.round((sw - minSide) / 2), sy: Math.round((sh - minSide) / 2), size: minSide };
      const zoomSize = Math.round(minSide * 0.62);
      const zoomY = Math.min(sh - zoomSize, Math.max(0, Math.round(sh * 0.54 - zoomSize / 2)));
      const extraRois = [
        { sx: Math.round((sw - zoomSize) / 2), sy: zoomY, size: zoomSize },
        { sx: Math.max(0, Math.round(sw * 0.28 - zoomSize / 2)), sy: zoomY, size: zoomSize },
        { sx: Math.min(sw - zoomSize, Math.round(sw * 0.72 - zoomSize / 2)), sy: zoomY, size: zoomSize },
        { ...centerRoi, flipX: true },
        { sx: Math.round((sw - Math.round(minSide * 0.54)) / 2), sy: Math.round((sh - Math.round(minSide * 0.54)) / 2), size: Math.round(minSide * 0.54) },
      ];

      const qualifies = preds => {
        if (!targetClass) return preds.some(p => p.confidence >= 0.38);
        const m = visionMod.findMatchingPrediction(preds, targetClass);
        return Boolean(m && m.confidence >= 0.38);
      };

      let best = runLegacyOnRoi(detector, source, centerRoi);
      if (!qualifies(best)) {
        const toTry = [
          extraRois[legacyCycleCounter % extraRois.length],
          extraRois[(legacyCycleCounter + 1) % extraRois.length],
        ];
        legacyCycleCounter = (legacyCycleCounter + 2) % extraRois.length;
        for (const roi of toTry) {
          const cand = runLegacyOnRoi(detector, source, roi);
          if (qualifies(cand)) { best = cand; break; }
          if ((cand[0]?.confidence ?? 0) > (best[0]?.confidence ?? 0)) best = cand;
        }
      }
      return { ms: performance.now() - t0, predictions: best };
    }

    function getLegacyAllCropsMaxByClass(source, cat) {
      const detector = legacyDetectors[cat];
      const sw = source.width, sh = source.height;
      const minSide = Math.min(sw, sh);
      const centerRoi = { sx: Math.round((sw - minSide) / 2), sy: Math.round((sh - minSide) / 2), size: minSide };
      const zoomSize = Math.round(minSide * 0.62);
      const zoomY = Math.min(sh - zoomSize, Math.max(0, Math.round(sh * 0.54 - zoomSize / 2)));
      const allRois = [
        centerRoi,
        { sx: Math.round((sw - zoomSize) / 2), sy: zoomY, size: zoomSize },
        { sx: Math.max(0, Math.round(sw * 0.28 - zoomSize / 2)), sy: zoomY, size: zoomSize },
        { sx: Math.min(sw - zoomSize, Math.round(sw * 0.72 - zoomSize / 2)), sy: zoomY, size: zoomSize },
        { ...centerRoi, flipX: true },
        { sx: Math.round((sw - Math.round(minSide * 0.54)) / 2), sy: Math.round((sh - Math.round(minSide * 0.54)) / 2), size: Math.round(minSide * 0.54) },
      ];
      const maxByClass = new Map();
      for (const roi of allRois) {
        for (const pr of runLegacyOnRoi(detector, source, roi)) {
          const norm = visionMod.normalizeSignClass(pr.class);
          maxByClass.set(norm, Math.max(maxByClass.get(norm) ?? 0, pr.confidence));
        }
      }
      return maxByClass;
    }

    function loadImg(src) {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = src;
      });
    }

    function renderPositiveCanvas(img, mode) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 360;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 0, 480, 360);
      ctx.save();
      if (mode === 'darker') ctx.filter = 'brightness(0.5)';
      if (mode === 'mirror' || mode === 'mirror_scaled') {
        ctx.translate(480, 0);
        ctx.scale(-1, 1);
      }
      if (mode === 'scaled' || mode === 'mirror_scaled') {
        ctx.drawImage(img, 135, 75, 210, 210);
      } else {
        ctx.drawImage(img, 60, 0, 360, 360);
      }
      ctx.restore();
      return c;
    }

    window.__evalHarness = {
      visionMod,
      confirmMod,
      detectLegacyFrame,
      getLegacyAllCropsMaxByClass,
      loadImg,
      renderPositiveCanvas,
    };
  });

  console.log('[Eval] Running negative set (40 images x 3 categories x 4 frames)...');
  // 1. NEGATIVES (40 images x 3 categories x 4 real repeated frames)
  const negDetails = await page.evaluate(async ({ negItems, CATEGORY_CLASSES }) => {
    const { visionMod, confirmMod, detectLegacyFrame, loadImg } = window.__evalHarness;
    const SEQ_FRAMES = 4;
    const out = [];
    for (const n of negItems) {
      const img = await loadImg(n.dataUrl);
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 360;
      c.getContext('2d').drawImage(img, 0, 0, 480, 360);

      const perCat = {};
      for (const cat of ['kata', 'abjad', 'angka']) {
        let oldAcc = false, oldClass = null, oldScore = 0, oldMs = 0;
        for (let f = 0; f < SEQ_FRAMES; f++) {
          const r = detectLegacyFrame(c, cat, undefined);
          oldMs += r.ms;
          for (const p of r.predictions) {
            if (p.confidence >= 0.38) {
              oldAcc = true;
              if (p.confidence > oldScore) { oldScore = p.confidence; oldClass = p.class; }
            }
          }
        }

        let newHandFrames = 0, newMs = 0, newAcc = false, newClass = null;
        const classStates = new Map();
        for (const cls of CATEGORY_CLASSES[cat]) {
          classStates.set(cls, confirmMod.createSignConfirmationState(cls));
        }
        for (let f = 0; f < SEQ_FRAMES; f++) {
          const t0 = performance.now();
          const res = await visionMod.detectPatuliSignFromCanvas(c, cat, undefined, false);
          newMs += performance.now() - t0;
          if (res.handDetected) newHandFrames++;
          const preds = res.predictions || [];
          if (preds.length > 0 && res.handDetected) {
            for (const cls of CATEGORY_CLASSES[cat]) {
              const st = confirmMod.stepSignConfirmation(classStates.get(cls), {
                targetClass: cls,
                predictions: preds,
                threshold: visionMod.TARGET_CONFIDENCE_THRESHOLD,
                handDetected: res.handDetected,
              });
              classStates.set(cls, st.state);
              if (st.confirmed) { newAcc = true; newClass = cls; }
            }
          }
        }
        perCat[cat] = {
          oldAcc,
          oldClass,
          oldScore: +oldScore.toFixed(3),
          oldMs: +(oldMs / SEQ_FRAMES).toFixed(1),
          newAcc,
          newClass,
          newHandFrames,
          newMs: +(newMs / SEQ_FRAMES).toFixed(1),
        };
      }
      out.push({ file: n.file, perCat });
    }
    return out;
  }, { negItems, CATEGORY_CLASSES });
  console.log('[Eval] Negatives complete.');

  // 2. POSITIVES + AUGMENTATIONS (55 x 5 modes, batched)
  const posDetails = [];
  for (let start = 0; start < posItems.length; start += 20) {
    const batch = posItems.slice(start, start + 20);
    console.log(`[Eval] Running positives batch ${Math.floor(start / 20) + 1}/${Math.ceil(posItems.length / 20)}...`);
    const batchRes = await page.evaluate(async ({ batch }) => {
      const { visionMod, confirmMod, detectLegacyFrame, loadImg, renderPositiveCanvas } = window.__evalHarness;
      const SEQ_FRAMES = 4;
      const MODES = ['orig', 'mirror', 'scaled', 'darker', 'mirror_scaled'];
      const out = [];

      for (const p of batch) {
        const img = await loadImg(p.url);
        const modeRes = {};
        for (const mode of MODES) {
          const c = renderPositiveCanvas(img, mode);

          let oldAcc = false, oldTotalMs = 0, oldMaxConf = 0;
          for (let f = 0; f < SEQ_FRAMES; f++) {
            const r = detectLegacyFrame(c, p.cat, p.cls);
            oldTotalMs += r.ms;
            const m = visionMod.findMatchingPrediction(r.predictions, p.cls);
            if (m && m.confidence > oldMaxConf) oldMaxConf = m.confidence;
            if (m && m.confidence >= 0.38) { oldAcc = true; oldTotalMs /= (f + 1); break; }
            if (f === SEQ_FRAMES - 1) oldTotalMs /= SEQ_FRAMES;
          }

          let state = confirmMod.createSignConfirmationState(p.cls);
          let newAcc = false, newTotalMs = 0, handDetectedAny = false, newMaxConf = 0;
          for (let f = 0; f < SEQ_FRAMES; f++) {
            const t0 = performance.now();
            const res = await visionMod.detectPatuliSignFromCanvas(c, p.cat, p.cls, false);
            newTotalMs += performance.now() - t0;
            if (res.handDetected) handDetectedAny = true;
            const step = confirmMod.stepSignConfirmation(state, {
              targetClass: p.cls,
              predictions: res.predictions || [],
              threshold: visionMod.TARGET_CONFIDENCE_THRESHOLD,
              handDetected: res.handDetected,
            });
            state = step.state;
            if (step.frameConfidence > newMaxConf) newMaxConf = step.frameConfidence;
            if (step.confirmed) { newAcc = true; newTotalMs /= (f + 1); break; }
            if (f === SEQ_FRAMES - 1) newTotalMs /= SEQ_FRAMES;
          }

          modeRes[mode] = {
            oldAcc,
            oldConf: +oldMaxConf.toFixed(3),
            oldMs: +oldTotalMs.toFixed(1),
            newAcc,
            newConf: +newMaxConf.toFixed(3),
            newMs: +newTotalMs.toFixed(1),
            handOk: handDetectedAny,
          };
        }
        out.push({ cls: p.cls, cat: p.cat, modes: modeRes });
      }
      return out;
    }, { batch });
    posDetails.push(...batchRes);
  }

  // 3. WRONG-CLASS MATRIX (batched 8 images at a time)
  const wrongClassStats = {
    byCat: {
      abjad: { pairs: 0, oldFA: 0, newFA: 0 },
      angka: { pairs: 0, oldFA: 0, newFA: 0 },
      kata: { pairs: 0, oldFA: 0, newFA: 0 },
    },
    newFalsePairs: [],
    oldFalsePairs: [],
  };

  for (let start = 0; start < posItems.length; start += 8) {
    const batch = posItems.slice(start, start + 8);
    console.log(`[Eval] Running wrong-class batch ${Math.floor(start / 8) + 1}/${Math.ceil(posItems.length / 8)}...`);
    const batchOut = await page.evaluate(async ({ batch, CATEGORY_CLASSES }) => {
      const { visionMod, confirmMod, getLegacyAllCropsMaxByClass, loadImg, renderPositiveCanvas } = window.__evalHarness;
      const rows = [];
      for (const p of batch) {
        const img = await loadImg(p.url);
        const c = renderPositiveCanvas(img, 'orig');
        const oldPredsByClass = getLegacyAllCropsMaxByClass(c, p.cat);
        const others = CATEGORY_CLASSES[p.cat].filter(cls => cls.toLowerCase() !== p.cls.toLowerCase());
        for (const wrongTarget of others) {
          const oldConf = oldPredsByClass.get(visionMod.normalizeSignClass(wrongTarget)) ?? 0;
          const oldAcc = oldConf >= 0.38;

          const res = await visionMod.detectPatuliSignFromCanvas(c, p.cat, wrongTarget, false);
          let st = confirmMod.createSignConfirmationState(wrongTarget);
          let newAcc = false, newConf = 0;
          for (let f = 0; f < 4; f++) {
            const step = confirmMod.stepSignConfirmation(st, {
              targetClass: wrongTarget,
              predictions: res.predictions || [],
              threshold: visionMod.TARGET_CONFIDENCE_THRESHOLD,
              handDetected: res.handDetected,
            });
            st = step.state;
            if (step.frameConfidence > newConf) newConf = step.frameConfidence;
            if (step.confirmed) { newAcc = true; break; }
          }
          rows.push({ cat: p.cat, cls: p.cls, wrongTarget, oldAcc, oldConf, newAcc, newConf });
        }
      }
      return rows;
    }, { batch, CATEGORY_CLASSES });

    for (const r of batchOut) {
      wrongClassStats.byCat[r.cat].pairs++;
      if (r.oldAcc) {
        wrongClassStats.byCat[r.cat].oldFA++;
        wrongClassStats.oldFalsePairs.push(`${r.cls}->${r.wrongTarget}(${r.oldConf.toFixed(2)})`);
      }
      if (r.newAcc) {
        wrongClassStats.byCat[r.cat].newFA++;
        wrongClassStats.newFalsePairs.push(`${r.cls}->${r.wrongTarget}(${r.newConf.toFixed(2)})`);
      }
    }
  }

  const evalResults = {
    thresholdOld: 0.38,
    thresholdNew: 0.58,
    negDetails,
    posDetails,
    wrongClassStats,
  };

  // Summarize & print report
  console.log('\n======================================================================');
  console.log('BisiGo Sign Recognition Evaluation (Headless Firefox, webgl.disabled=true)');
  console.log('======================================================================');
  console.log(`Positives: ${posItems.length} classes | Negatives: ${negItems.length} images | Confirm: 3-of-4 frames`);

  // Negatives summary
  const negSummary = {
    byCat: { kata: { old: 0, new: 0 }, abjad: { old: 0, new: 0 }, angka: { old: 0, new: 0 } },
    anyCatOld: 0,
    anyCatNew: 0,
    oldMsList: [],
    newMsList: [],
  };
  for (const n of evalResults.negDetails) {
    let anyOld = false;
    let anyNew = false;
    for (const cat of ['kata', 'abjad', 'angka']) {
      const d = n.perCat[cat];
      negSummary.oldMsList.push(d.oldMs);
      negSummary.newMsList.push(d.newMs);
      if (d.oldAcc) { negSummary.byCat[cat].old++; anyOld = true; }
      if (d.newAcc) { negSummary.byCat[cat].new++; anyNew = true; }
    }
    if (anyOld) negSummary.anyCatOld++;
    if (anyNew) negSummary.anyCatNew++;
  }

  console.log('\n--- 1. Negative Set (40 no-hand images, 4-frame sequence per category) ---');
  for (const cat of ['kata', 'abjad', 'angka']) {
    console.log(
      `  ${cat.padEnd(6)}: Old FA = ${negSummary.byCat[cat].old}/${negItems.length} | New FA = ${negSummary.byCat[cat].new}/${negItems.length}`
    );
  }
  console.log(
    `  ANY   : Old FA = ${negSummary.anyCatOld}/${negItems.length} (${((negSummary.anyCatOld / negItems.length) * 100).toFixed(1)}%) | New FA = ${negSummary.anyCatNew}/${negItems.length} (${((negSummary.anyCatNew / negItems.length) * 100).toFixed(1)}%)`
  );

  // Per-class positive table
  console.log('\n--- 2. Positive & Augmented Per-Class Results (O=orig, M=mirror, S=scaled, D=darker, MS=mirror+scaled) ---');
  console.log('Class           Cat    | Old [O M S D MS]     | New [O M S D MS]     | New Avg ms');
  console.log('-----------------------+----------------------+----------------------+-----------');
  const modes = ['orig', 'mirror', 'scaled', 'darker', 'mirror_scaled'];
  const modeTotals = Object.fromEntries(modes.map(m => [m, { old: 0, new: 0, oldMs: 0, newMs: 0 }]));
  for (const row of evalResults.posDetails) {
    const oldFlags = modes.map(m => (row.modes[m].oldAcc ? '✓' : '·')).join(' ');
    const newFlags = modes.map(m => (row.modes[m].newAcc ? '✓' : '·')).join(' ');
    const avgNewMs = (modes.reduce((s, m) => s + row.modes[m].newMs, 0) / modes.length).toFixed(1);
    console.log(
      `${row.cls.padEnd(15)} ${row.cat.padEnd(6)} |     ${oldFlags}        |     ${newFlags}        | ${avgNewMs.padStart(6)} ms`
    );
    for (const m of modes) {
      if (row.modes[m].oldAcc) modeTotals[m].old++;
      if (row.modes[m].newAcc) modeTotals[m].new++;
      modeTotals[m].oldMs += row.modes[m].oldMs;
      modeTotals[m].newMs += row.modes[m].newMs;
    }
  }

  console.log('\n--- 3. Overall Positive & Augmented Summary ---');
  const totalPos = evalResults.posDetails.length;
  for (const m of modes) {
    const o = modeTotals[m].old;
    const n = modeTotals[m].new;
    const oMs = (modeTotals[m].oldMs / totalPos).toFixed(1);
    const nMs = (modeTotals[m].newMs / totalPos).toFixed(1);
    console.log(
      `  ${m.padEnd(14)}: Old = ${o}/${totalPos} (${((o / totalPos) * 100).toFixed(1)}%, ${oMs}ms) | New = ${n}/${totalPos} (${((n / totalPos) * 100).toFixed(1)}%, ${nMs}ms)`
    );
  }
  const augOld = modeTotals.mirror.old + modeTotals.scaled.old + modeTotals.mirror_scaled.old;
  const augNew = modeTotals.mirror.new + modeTotals.scaled.new + modeTotals.mirror_scaled.new;
  const augTotal = totalPos * 3;
  const msOld = modeTotals.mirror.old + modeTotals.scaled.old;
  const msNew = modeTotals.mirror.new + modeTotals.scaled.new;
  const msTotal = totalPos * 2;
  console.log(
    `  Aug (M+S)     : Old = ${msOld}/${msTotal} (${((msOld / msTotal) * 100).toFixed(1)}%) | New = ${msNew}/${msTotal} (${((msNew / msTotal) * 100).toFixed(1)}%)`
  );
  console.log(
    `  Aug (M+S+MS)  : Old = ${augOld}/${augTotal} (${((augOld / augTotal) * 100).toFixed(1)}%) | New = ${augNew}/${augTotal} (${((augNew / augTotal) * 100).toFixed(1)}%)`
  );

  // Wrong-class summary
  console.log('\n--- 4. Wrong-Class Cross-Evaluation (55 orig images x all other classes in category) ---');
  let wcTotalPairs = 0;
  let wcOldFA = 0;
  let wcNewFA = 0;
  for (const cat of ['kata', 'abjad', 'angka']) {
    const c = evalResults.wrongClassStats.byCat[cat];
    wcTotalPairs += c.pairs;
    wcOldFA += c.oldFA;
    wcNewFA += c.newFA;
    console.log(
      `  ${cat.padEnd(6)}: Old FA = ${c.oldFA}/${c.pairs} (${((c.oldFA / c.pairs) * 100).toFixed(2)}%) | New FA = ${c.newFA}/${c.pairs} (${((c.newFA / c.pairs) * 100).toFixed(2)}%)`
    );
  }
  console.log(
    `  TOTAL : Old FA = ${wcOldFA}/${wcTotalPairs} (${((wcOldFA / wcTotalPairs) * 100).toFixed(2)}%) | New FA = ${wcNewFA}/${wcTotalPairs} (${((wcNewFA / wcTotalPairs) * 100).toFixed(2)}%)`
  );
  if (evalResults.wrongClassStats.newFalsePairs.length > 0) {
    console.log(`  New false pairs: ${evalResults.wrongClassStats.newFalsePairs.join(', ')}`);
  }

  // Average cycle time across negatives + positives
  const allNewMs = [
    ...negSummary.newMsList,
    ...evalResults.posDetails.flatMap(r => modes.map(m => r.modes[m].newMs)),
  ];
  const avgCycleMs = allNewMs.reduce((a, b) => a + b, 0) / allNewMs.length;
  console.log(`\n--- 5. Latency & Network Isolation ---`);
  console.log(`  Average per-cycle inference time (New, Firefox CPU-WASM): ${avgCycleMs.toFixed(1)} ms (limit <= 200 ms)`);
  console.log(`  External network requests during recognition: ${externalRequests.length}`);
  console.log(`  Page errors: ${pageErrors.length}`);

  if (JSON_OUT) {
    fs.writeFileSync(
      JSON_OUT,
      JSON.stringify({ evalResults, negSummary, modeTotals, wcTotalPairs, wcOldFA, wcNewFA, avgCycleMs, externalRequests, pageErrors }, null, 2)
    );
    console.log(`Saved JSON report to ${JSON_OUT}`);
  }

  if (SHOULD_ASSERT) {
    assert.equal(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.join(' | ')}`);
    assert.equal(externalRequests.length, 0, `Expected 0 external requests, got: ${externalRequests.join(', ')}`);
    assert.ok(negItems.length >= 30, `Expected >= 30 negative images, got ${negItems.length}`);
    assert.equal(negSummary.anyCatNew, 0, `Expected 0 negative false accepts, got ${negSummary.anyCatNew}`);
    assert.ok(wcNewFA / wcTotalPairs <= 0.02, `Wrong-class FA ${(wcNewFA / wcTotalPairs * 100).toFixed(2)}% exceeds 2%`);
    assert.ok(modeTotals.orig.new >= modeTotals.orig.old, `New orig (${modeTotals.orig.new}) < Old orig (${modeTotals.orig.old})`);
    assert.ok(msNew >= msOld, `New mirrored+scaled (${msNew}) < Old (${msOld})`);
    assert.ok(msNew / msTotal >= 0.80, `New mirrored+scaled rate ${(msNew / msTotal * 100).toFixed(1)}% < 80%`);
    assert.ok(avgCycleMs <= 200, `Avg cycle ms ${avgCycleMs.toFixed(1)} exceeds 200 ms`);
    console.log('\n[ASSERT] ALL ACCEPTANCE CRITERIA PASSED!');
  }
} finally {
  await browser.close();
  server.stop();
}
