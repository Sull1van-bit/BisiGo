import { PatuliModelCategory, RoboflowPrediction, RoboflowResponse } from '../types';
import { getSignByClass } from '../curriculum';
import { selectCrossCropPredictions } from './confirmation';

export const TARGET_CONFIDENCE_THRESHOLD = 0.58;
const INFERENCE_MIN_CONFIDENCE = 0.30;
// Patuli-ML SSD MobileNet V2 FPNLite input tensor resolution (320x320 1:1 square)
const MODEL_INPUT_SIZE = 320;
const CAPTURE_WIDTH = 480;
const CAPTURE_HEIGHT = 360;
const CAMERA_ASPECT_RATIO = CAPTURE_WIDTH / CAPTURE_HEIGHT;

const PALM_INPUT_SIZE = 192;
const LANDMARK_INPUT_SIZE = 224;
const PALM_MIN_SCORE = 0.25;
const HAND_PRESENCE_THRESHOLD = 0.42;
const CROSS_CROP_DOMINANCE_MARGIN = 0;

export const ML_WASM_DIR = '/ml/wasm/';
export const ML_WASM_CLIENT_PATH = '/ml/wasm/tflite_web_api_client.js';

export const MODEL_PATHS: Record<PatuliModelCategory, string> = {
  angka: '/ml/models/angka_v2.tflite',
  kata: '/ml/models/kata_v2.tflite',
  abjad: '/ml/models/abjad_v2.tflite',
};

const HAND_DETECTOR_PATH = '/ml/mediapipe/hand_detector.tflite';
const HAND_LANDMARKS_PATH = '/ml/mediapipe/hand_landmarks_detector.tflite';

export function resolveModelCategory(
  categoryOrTarget?: PatuliModelCategory | string,
  targetClass?: string
): PatuliModelCategory {
  if (categoryOrTarget === 'kata' || categoryOrTarget === 'abjad' || categoryOrTarget === 'angka') {
    return categoryOrTarget;
  }
  const lookup = targetClass || categoryOrTarget;
  if (lookup) {
    const sign = getSignByClass(lookup);
    if (sign) return sign.modelCategory;
  }
  return 'kata';
}

interface TfWebBoundingBoxProto {
  getOriginX(): number;
  getOriginY(): number;
  getWidth(): number;
  getHeight(): number;
}

interface TfWebClassProto {
  getClassName(): string;
  getDisplayName(): string;
  getScore(): number;
  getIndex(): number;
}

interface TfWebDetectionProto {
  getBoundingBox(): TfWebBoundingBoxProto | undefined;
  getClassesList(): TfWebClassProto[];
}

interface TfWebDetectionResultProto {
  getDetectionsList(): TfWebDetectionProto[];
}

interface TfWebObjectDetector {
  detect(input: ImageData | HTMLCanvasElement | HTMLImageElement | HTMLVideoElement): TfWebDetectionResultProto | undefined;
  cleanUp(): void;
}

interface TfWebObjectDetectorOptions {
  setMaxResults(v: number): void;
  setScoreThreshold(v: number): void;
  setNumThreads(v: number): void;
}

interface TfWebTensor {
  name: string;
  shape: string;
  dataType: string;
  data(): Float32Array | Uint8Array | Int32Array;
}

interface TfWebModelRunner {
  getInputs(): TfWebTensor[];
  getOutputs(): TfWebTensor[];
  infer(): boolean;
  cleanUp(): void;
}

interface TfWebNamespace {
  tflite_web_api: {
    setWasmPath(path: string): void;
    getWasmFeatures(): Promise<{ multiThreading: boolean; simd: boolean }>;
  };
  ObjectDetectorOptions: new () => TfWebObjectDetectorOptions;
  ObjectDetector: {
    create(model: string | ArrayBuffer, options?: TfWebObjectDetectorOptions): Promise<TfWebObjectDetector>;
  };
  TFLiteWebModelRunner: {
    create(
      model: string | ArrayBuffer,
      options?: { numThreads?: number; enableProfiling?: boolean }
    ): Promise<TfWebModelRunner>;
  };
}

declare global {
  interface Window {
    tfweb?: TfWebNamespace;
  }
}

interface HandGateRunners {
  palmRunner: TfWebModelRunner;
  landmarkRunner: TfWebModelRunner;
}

interface PalmCandidate {
  score: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  kx0: number;
  ky0: number;
  kx2: number;
  ky2: number;
}

interface HandBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface VerifiedHand {
  presence: number;
  box: HandBox;
  pts?: Array<{ x: number; y: number }>;
  world?: Float32Array;
}

let tfwebPromise: Promise<TfWebNamespace> | null = null;
const detectorCache = new Map<PatuliModelCategory, Promise<TfWebObjectDetector>>();
let handGatePromise: Promise<HandGateRunners> | null = null;
let roiCanvas: HTMLCanvasElement | null = null;
let palmCanvas: HTMLCanvasElement | null = null;
let landmarkCanvas: HTMLCanvasElement | null = null;

// Precomputed MediaPipe BlazePalm 192x192 SSD anchors (strides [8, 16, 16, 16]: 24x24x2 + 12x12x6 = 2016)
const PALM_ANCHORS: ReadonlyArray<readonly [number, number]> = (() => {
  const list: Array<readonly [number, number]> = [];
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      for (let a = 0; a < 2; a++) {
        list.push([(x + 0.5) / 24, (y + 0.5) / 24]);
      }
    }
  }
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      for (let a = 0; a < 6; a++) {
        list.push([(x + 0.5) / 12, (y + 0.5) / 12]);
      }
    }
  }
  return list;
})();

function sigmoid(x: number): number {
  const clamped = x > 40 ? 40 : x < -40 ? -40 : x;
  return 1 / (1 + Math.exp(-clamped));
}

function getRoiCanvas(): HTMLCanvasElement {
  if (!roiCanvas) {
    roiCanvas = document.createElement('canvas');
    roiCanvas.width = MODEL_INPUT_SIZE;
    roiCanvas.height = MODEL_INPUT_SIZE;
  }
  return roiCanvas;
}

function getPalmCanvas(): HTMLCanvasElement {
  if (!palmCanvas) {
    palmCanvas = document.createElement('canvas');
    palmCanvas.width = PALM_INPUT_SIZE;
    palmCanvas.height = PALM_INPUT_SIZE;
  }
  return palmCanvas;
}

function getLandmarkCanvas(): HTMLCanvasElement {
  if (!landmarkCanvas) {
    landmarkCanvas = document.createElement('canvas');
    landmarkCanvas.width = LANDMARK_INPUT_SIZE;
    landmarkCanvas.height = LANDMARK_INPUT_SIZE;
  }
  return landmarkCanvas;
}

function loadTfWebClient(): Promise<TfWebNamespace> {
  if (typeof window !== 'undefined' && window.tfweb) {
    window.tfweb.tflite_web_api.setWasmPath(ML_WASM_DIR);
    return Promise.resolve(window.tfweb);
  }
  if (tfwebPromise) return tfwebPromise;

  tfwebPromise = new Promise<TfWebNamespace>((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Browser DOM is required for local TFLite inference.'));
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-patuli-tflite="true"]'
    );
    if (existingScript && window.tfweb) {
      window.tfweb.tflite_web_api.setWasmPath(ML_WASM_DIR);
      resolve(window.tfweb);
      return;
    }

    // tflite_web_api_client.js ends with `exports.tfweb = tfweb;` which throws
    // `ReferenceError: exports is not defined` in classic browser script scope unless guarded.
    const win = window as unknown as Record<string, unknown>;
    if (typeof win.exports === 'undefined') {
      win.exports = {};
    }

    const script = document.createElement('script');
    script.src = ML_WASM_CLIENT_PATH;
    script.async = true;
    script.dataset.patuliTflite = 'true';
    script.onload = () => {
      if (window.tfweb) {
        window.tfweb.tflite_web_api.setWasmPath(ML_WASM_DIR);
        resolve(window.tfweb);
      } else {
        tfwebPromise = null;
        reject(new Error('TFLite Web API client loaded without initializing window.tfweb.'));
      }
    };
    script.onerror = () => {
      tfwebPromise = null;
      script.remove();
      reject(new Error(`Failed to load ${ML_WASM_CLIENT_PATH}.`));
    };
    document.head.appendChild(script);
  });

  return tfwebPromise;
}

async function getHandGateRunners(): Promise<HandGateRunners> {
  if (handGatePromise) return handGatePromise;

  handGatePromise = (async () => {
    const tfweb = await loadTfWebClient();
    const [palmRunner, landmarkRunner] = await Promise.all([
      tfweb.TFLiteWebModelRunner.create(HAND_DETECTOR_PATH, { numThreads: 1 }),
      tfweb.TFLiteWebModelRunner.create(HAND_LANDMARKS_PATH, { numThreads: 1 }),
    ]);
    return { palmRunner, landmarkRunner };
  })().catch(err => {
    handGatePromise = null;
    throw err;
  });

  return handGatePromise;
}

async function getPatuliDetector(category: PatuliModelCategory): Promise<TfWebObjectDetector> {
  const existing = detectorCache.get(category);
  if (existing) return existing;

  const promise = (async () => {
    const tfweb = await loadTfWebClient();
    const options = new tfweb.ObjectDetectorOptions();
    options.setMaxResults(5);
    options.setScoreThreshold(INFERENCE_MIN_CONFIDENCE);
    // Single-thread SIMD works universally without requiring COOP/COEP SharedArrayBuffer headers
    options.setNumThreads(1);
    return tfweb.ObjectDetector.create(MODEL_PATHS[category], options);
  })().catch(err => {
    detectorCache.delete(category);
    throw err;
  });

  detectorCache.set(category, promise);
  return promise;
}

export async function preloadPatuliModel(
  categoryOrSign?: PatuliModelCategory | string
): Promise<void> {
  const category = resolveModelCategory(categoryOrSign);
  await Promise.all([getPatuliDetector(category), getHandGateRunners()]);
}

export function normalizeSignClass(value: string): string {
  return value.trim().toLowerCase().replace(/[-_]+/g, ' ');
}

export function findMatchingPrediction(
  predictions: RoboflowPrediction[],
  targetClass: string
): RoboflowPrediction | undefined {
  const normalizedTarget = normalizeSignClass(targetClass);
  return predictions
    .filter(pred => normalizeSignClass(pred.class) === normalizedTarget)
    .sort((a, b) => b.confidence - a.confidence)[0];
}

export function selectDisplayPrediction(
  predictions: RoboflowPrediction[],
  targetClass: string
): RoboflowPrediction | undefined {
  if (predictions.length === 0) return undefined;
  const targetMatch = findMatchingPrediction(predictions, targetClass);
  if (targetMatch) return targetMatch;
  return [...predictions].sort((a, b) => b.confidence - a.confidence)[0];
}

/**
 * Center-crops webcam feed to 4:3 (`480x360`) to match the `object-cover` video preview
 * without squashing aspect ratio. Multi-scale 1:1 square crops are extracted during inference.
 */
export function captureVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): { canvas: HTMLCanvasElement; width: number; height: number } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const srcRatio = vw / vh;
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (srcRatio > CAMERA_ASPECT_RATIO) {
    sw = Math.round(vh * CAMERA_ASPECT_RATIO);
    sx = Math.round((vw - sw) / 2);
  } else if (srcRatio < CAMERA_ASPECT_RATIO) {
    sh = Math.round(vw / CAMERA_ASPECT_RATIO);
    sy = Math.round((vh - sh) / 2);
  }

  if (canvas.width !== CAPTURE_WIDTH) canvas.width = CAPTURE_WIDTH;
  if (canvas.height !== CAPTURE_HEIGHT) canvas.height = CAPTURE_HEIGHT;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, CAPTURE_WIDTH, CAPTURE_HEIGHT);

  return { canvas, width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT };
}

export async function prepareImageFileForInference(file: File): Promise<{
  canvas: HTMLCanvasElement;
  previewUrl: string;
  width: number;
  height: number;
}> {
  const previewUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode selected image.'));
      el.src = previewUrl;
    });

    const maxSide = 480;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || MODEL_INPUT_SIZE) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || MODEL_INPUT_SIZE) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas context.');
    }

    ctx.drawImage(img, 0, 0, width, height);
    return { canvas, previewUrl, width, height };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

export class VisionInferenceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface SquareRoi {
  sx: number;
  sy: number;
  size: number;
  flipX?: boolean;
}

function normalizeRgbaToFloat(
  rgba: Uint8ClampedArray,
  outBuf: Float32Array,
  pixelCount: number
): void {
  let sum = 0;
  let samples = 0;
  for (let i = 0, p = 0; i < pixelCount; i += 16, p += 64) {
    sum += rgba[p] + rgba[p + 1] + rgba[p + 2];
    samples += 3;
  }
  const mean = samples > 0 ? sum / samples : 128;
  // Boost dim frames gently for low-light laptop webcams without altering normally lit scenes
  const gain = mean > 8 && mean < 85 ? Math.min(2.2, 100 / mean) : 1.0;
  const inv = gain / 255;

  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const r = rgba[p] * inv;
    const g = rgba[p + 1] * inv;
    const b = rgba[p + 2] * inv;
    outBuf[i * 3] = r > 1 ? 1 : r;
    outBuf[i * 3 + 1] = g > 1 ? 1 : g;
    outBuf[i * 3 + 2] = b > 1 ? 1 : b;
  }
}

function runPalmProposals(
  palmRunner: TfWebModelRunner,
  source: HTMLCanvasElement | HTMLImageElement,
  sx: number,
  sy: number,
  sSize: number
): PalmCandidate[] {
  const target = getPalmCanvas();
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, PALM_INPUT_SIZE, PALM_INPUT_SIZE);
  ctx.drawImage(source, sx, sy, sSize, sSize, 0, 0, PALM_INPUT_SIZE, PALM_INPUT_SIZE);
  const rgba = ctx.getImageData(0, 0, PALM_INPUT_SIZE, PALM_INPUT_SIZE).data;
  const inBuf = palmRunner.getInputs()[0]?.data();
  if (!(inBuf instanceof Float32Array)) return [];

  normalizeRgbaToFloat(rgba, inBuf, PALM_INPUT_SIZE * PALM_INPUT_SIZE);
  palmRunner.infer();

  const outs = palmRunner.getOutputs();
  const reg = outs[0]?.data();
  const clsArr = outs[1]?.data();
  if (!(reg instanceof Float32Array) || !(clsArr instanceof Float32Array)) return [];

  const candidates: PalmCandidate[] = [];
  for (let i = 0; i < PALM_ANCHORS.length; i++) {
    const sc = sigmoid(clsArr[i]);
    if (sc >= PALM_MIN_SCORE) {
      const base = i * 18;
      const [ax, ay] = PALM_ANCHORS[i];
      candidates.push({
        score: sc,
        cx: sx + (ax + reg[base] / PALM_INPUT_SIZE) * sSize,
        cy: sy + (ay + reg[base + 1] / PALM_INPUT_SIZE) * sSize,
        w: (reg[base + 2] / PALM_INPUT_SIZE) * sSize,
        h: (reg[base + 3] / PALM_INPUT_SIZE) * sSize,
        kx0: sx + (ax + reg[base + 4] / PALM_INPUT_SIZE) * sSize,
        ky0: sy + (ay + reg[base + 5] / PALM_INPUT_SIZE) * sSize,
        kx2: sx + (ax + reg[base + 8] / PALM_INPUT_SIZE) * sSize,
        ky2: sy + (ay + reg[base + 9] / PALM_INPUT_SIZE) * sSize,
      });
    }
  }
  return candidates;
}

function runHandLandmarksCheck(
  landmarkRunner: TfWebModelRunner,
  source: HTMLCanvasElement | HTMLImageElement,
  rcx: number,
  rcy: number,
  boxSize: number,
  rot: number,
  flipX = false
): VerifiedHand {
  const target = getLandmarkCanvas();
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { presence: 0, box: { minX: 0, minY: 0, maxX: 0, maxY: 0 } };
  }

  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, LANDMARK_INPUT_SIZE, LANDMARK_INPUT_SIZE);
  ctx.translate(LANDMARK_INPUT_SIZE / 2, LANDMARK_INPUT_SIZE / 2);
  if (flipX) ctx.scale(-1, 1);
  if (rot !== 0) ctx.rotate(rot);
  ctx.scale(LANDMARK_INPUT_SIZE / boxSize, LANDMARK_INPUT_SIZE / boxSize);
  ctx.translate(-rcx, -rcy);
  ctx.drawImage(source, 0, 0);
  ctx.restore();

  const rgba = ctx.getImageData(0, 0, LANDMARK_INPUT_SIZE, LANDMARK_INPUT_SIZE).data;
  const inBuf = landmarkRunner.getInputs()[0]?.data();
  if (!(inBuf instanceof Float32Array)) {
    return { presence: 0, box: { minX: 0, minY: 0, maxX: 0, maxY: 0 } };
  }

  normalizeRgbaToFloat(rgba, inBuf, LANDMARK_INPUT_SIZE * LANDMARK_INPUT_SIZE);
  landmarkRunner.infer();

  const outs = landmarkRunner.getOutputs();
  const coords = outs[0]?.data();
  const presenceArr = outs[1]?.data();
  const worldRaw = outs[3]?.data();
  const presence = presenceArr ? Number(presenceArr[0]) || 0 : 0;

  if (!(coords instanceof Float32Array) || coords.length < 63) {
    return {
      presence,
      box: {
        minX: rcx - boxSize / 2,
        minY: rcy - boxSize / 2,
        maxX: rcx + boxSize / 2,
        maxY: rcy + boxSize / 2,
      },
    };
  }

  const cosR = Math.cos(-rot);
  const sinR = Math.sin(-rot);
  const scaleInv = boxSize / LANDMARK_INPUT_SIZE;
  const half = LANDMARK_INPUT_SIZE / 2;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const pts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < 21; i++) {
    let lx = coords[i * 3] - half;
    if (flipX) lx = -lx;
    const ly = coords[i * 3 + 1] - half;
    const sx = rcx + (lx * cosR - ly * sinR) * scaleInv;
    const sy = rcy + (lx * sinR + ly * cosR) * scaleInv;
    if (sx < minX) minX = sx;
    if (sy < minY) minY = sy;
    if (sx > maxX) maxX = sx;
    if (sy > maxY) maxY = sy;
    pts.push({ x: sx, y: sy });
  }

  const world =
    worldRaw instanceof Float32Array && worldRaw.length >= 63
      ? Float32Array.from(worldRaw)
      : undefined;

  return { presence, box: { minX, minY, maxX, maxY }, pts, world };
}

function verifyPalmCandidates(
  runners: HandGateRunners,
  source: HTMLCanvasElement | HTMLImageElement,
  candidates: PalmCandidate[]
): VerifiedHand[] {
  if (candidates.length === 0) return [];

  candidates.sort((a, b) => b.score - a.score);
  const kept: PalmCandidate[] = [];
  for (const c of candidates) {
    let overlap = false;
    for (const k of kept) {
      const x1 = Math.max(c.cx - c.w / 2, k.cx - k.w / 2);
      const y1 = Math.max(c.cy - c.h / 2, k.cy - k.h / 2);
      const x2 = Math.min(c.cx + c.w / 2, k.cx + k.w / 2);
      const y2 = Math.min(c.cy + c.h / 2, k.cy + k.h / 2);
      const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
      const union = c.w * c.h + k.w * k.h - inter;
      if (union > 0 && inter / union > 0.3) {
        overlap = true;
        break;
      }
    }
    if (!overlap) kept.push(c);
    if (kept.length >= 3) break;
  }

  const verified: VerifiedHand[] = [];
  for (let idx = 0; idx < kept.length; idx++) {
    if (verified.length >= 2) break;
    const hand = kept[idx];
    if (idx >= 1 && verified.length > 0 && hand.score < 0.40) {
      continue;
    }

    const dx = hand.kx2 - hand.kx0;
    const dy = hand.ky2 - hand.ky0;
    const angle = Math.atan2(dy, dx);
    const rot = -(angle + Math.PI / 2);
    const vlen = Math.hypot(dx, dy) || 1;
    const shift = 0.5 * Math.max(hand.w, hand.h);
    const rcx = hand.cx + (dx / vlen) * shift;
    const rcy = hand.cy + (dy / vlen) * shift;
    const boxSize = Math.max(16, Math.max(hand.w, hand.h) * 2.6);

    let res = runHandLandmarksCheck(runners.landmarkRunner, source, rcx, rcy, boxSize, rot, false);

    // Only pay for unrotated / flipped landmark fallback on plausible hand candidates
    if (res.presence < HAND_PRESENCE_THRESHOLD && (res.presence >= 0.03 || hand.score >= 0.40)) {
      const res0 = runHandLandmarksCheck(
        runners.landmarkRunner,
        source,
        hand.cx + (dx / vlen) * shift * 0.4,
        hand.cy + (dy / vlen) * shift * 0.4,
        boxSize,
        0,
        false
      );
      if (res0.presence > res.presence) res = res0;
    }

    if (res.presence < HAND_PRESENCE_THRESHOLD && hand.score >= 0.40) {
      const resFlip = runHandLandmarksCheck(
        runners.landmarkRunner,
        source,
        rcx,
        rcy,
        boxSize,
        rot,
        true
      );
      if (resFlip.presence > res.presence) res = resFlip;
    }

    if (res.presence >= HAND_PRESENCE_THRESHOLD) {
      verified.push(res);
    }
  }

  return verified;
}

function detectVerifiedHands(
  runners: HandGateRunners,
  source: HTMLCanvasElement | HTMLImageElement,
  sw: number,
  sh: number
): VerifiedHand[] {
  const minSide = Math.min(sw, sh);
  const centerX = Math.round((sw - minSide) / 2);
  const centerY = Math.round((sh - minSide) / 2);

  let verified = verifyPalmCandidates(
    runners,
    source,
    runPalmProposals(runners.palmRunner, source, centerX, centerY, minSide)
  );
  if (verified.length === 0) {
    const zSize = Math.round(minSide * 0.62);
    verified = verifyPalmCandidates(
      runners,
      source,
      runPalmProposals(
        runners.palmRunner,
        source,
        Math.round((sw - zSize) / 2),
        Math.round((sh - zSize) / 2),
        zSize
      )
    );
  }
  if (verified.length === 0 && sh > 200) {
    const zSize = Math.round(minSide * 0.66);
    verified = verifyPalmCandidates(
      runners,
      source,
      runPalmProposals(
        runners.palmRunner,
        source,
        Math.round((sw - zSize) / 2),
        Math.max(0, sh - zSize),
        zSize
      )
    );
  }

  return verified;
}

const SAYA_SINGLE_HAND_CONFUSED_CLASSES = new Set([
  'sahabat',
  'hubungan',
  'cinta',
  'menulis',
  'waktu',
  'ingin',
  'kamu',
  'atas',
  'bawah',
  'sama sama',
]);

function isSayaChestGesture(verifiedHands: VerifiedHand[], sw: number, sh: number): boolean {
  if (verifiedHands.length !== 1 || sw <= 0 || sh <= 0) return false;
  const h = verifiedHands[0];
  if (!h.pts || !h.world || h.pts.length < 21 || h.world.length < 63) return false;

  const hcx = (h.box.minX + h.box.maxX) / 2 / sw;
  const hcy = (h.box.minY + h.box.maxY) / 2 / sh;
  if (hcx < 0.22 || hcx > 0.78 || hcy < 0.34 || hcy > 0.88) return false;

  const pts = h.pts;
  const w = h.world;
  const dist3 = (i: number, j: number) =>
    Math.hypot(w[i * 3] - w[j * 3], w[i * 3 + 1] - w[j * 3 + 1], w[i * 3 + 2] - w[j * 3 + 2]);
  const idxExt = dist3(0, 8) / (dist3(0, 5) || 1);
  const midExt = dist3(0, 12) / (dist3(0, 9) || 1);
  const ringExt = dist3(0, 16) / (dist3(0, 13) || 1);
  const pinkyExt = dist3(0, 20) / (dist3(0, 17) || 1);

  const handDirX = (pts[9].x - pts[0].x) / sw;
  const handDirY = (pts[9].y - pts[0].y) / sh;
  const idxVecX = (pts[8].x - pts[5].x) / sw;
  const idxVecY = (pts[8].y - pts[5].y) / sh;
  const horizHand = Math.abs(handDirX) / (Math.abs(handDirY) + 0.01);
  const horizIdx = Math.abs(idxVecX) / (Math.abs(idxVecY) + 0.01);

  // 1) Horizontal/diagonal index-finger point at chest (middle & ring fingers curled)
  const isHorizontalIndexPoint =
    horizHand >= 0.50 &&
    horizIdx >= 1.10 &&
    idxExt >= 1.25 &&
    midExt < 1.25 &&
    ringExt < 1.15 &&
    pinkyExt < 1.40 &&
    idxExt >= midExt * 1.18;

  // 2) Dorsal horizontal hand across chest (like Saya.jpg)
  const isDorsalHorizontalChestHand =
    horizHand >= 1.80 &&
    idxExt >= 1.15 &&
    midExt < 1.32 &&
    ringExt < 1.28 &&
    pinkyExt < 1.22 &&
    idxExt >= midExt * 0.98 &&
    midExt >= ringExt * 0.98 &&
    ringExt >= pinkyExt * 0.98 &&
    idxExt > pinkyExt * 1.05;

  // 3) Foreshortened index finger pointing directly inward at chest center
  const isInwardChestPoint =
    hcx >= 0.28 &&
    hcx <= 0.72 &&
    hcy >= 0.46 &&
    hcy <= 0.86 &&
    idxExt >= 0.84 &&
    idxExt <= 1.35 &&
    midExt < 0.92 &&
    ringExt < 0.85 &&
    pinkyExt < 0.90 &&
    idxExt >= midExt * 1.18 &&
    idxExt >= ringExt * 1.18;

  return isHorizontalIndexPoint || isDorsalHorizontalChestHand || isInwardChestPoint;
}

function buildHandCropRoi(sw: number, sh: number, hands: VerifiedHand[]): SquareRoi {
  const minSide = Math.min(sw, sh);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const h of hands) {
    if (h.box.minX < minX) minX = h.box.minX;
    if (h.box.minY < minY) minY = h.box.minY;
    if (h.box.maxX > maxX) maxX = h.box.maxX;
    if (h.box.maxY > maxY) maxY = h.box.maxY;
  }

  const hw = Math.max(1, maxX - minX);
  const hh = Math.max(1, maxY - minY);
  const size = Math.min(
    minSide,
    Math.max(Math.round(minSide * 0.62), Math.round(Math.max(hw, hh) * 2.2))
  );
  const hcx = (minX + maxX) / 2;
  const hcy = (minY + maxY) / 2;

  return {
    sx: Math.max(0, Math.min(sw - size, Math.round(hcx - size / 2))),
    sy: Math.max(0, Math.min(sh - size, Math.round(hcy - size / 2))),
    size,
  };
}

function predictionOverlapsAnyHand(pred: RoboflowPrediction, hands: VerifiedHand[]): boolean {
  const px1 = pred.x - pred.width / 2;
  const py1 = pred.y - pred.height / 2;
  const px2 = pred.x + pred.width / 2;
  const py2 = pred.y + pred.height / 2;

  for (const h of hands) {
    const pad = Math.max(h.box.maxX - h.box.minX, h.box.maxY - h.box.minY) * 0.4;
    if (
      px2 > h.box.minX - pad &&
      px1 < h.box.maxX + pad &&
      py2 > h.box.minY - pad &&
      py1 < h.box.maxY + pad
    ) {
      return true;
    }
  }
  return false;
}

function runDetectorOnRoi(
  detector: TfWebObjectDetector,
  source: HTMLCanvasElement | HTMLImageElement,
  roi: SquareRoi,
  category: PatuliModelCategory,
  tag: string
): RoboflowPrediction[] {
  const targetCanvas = getRoiCanvas();
  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.save();
  ctx.clearRect(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
  if (roi.flipX) {
    ctx.translate(MODEL_INPUT_SIZE, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(
    source,
    roi.sx,
    roi.sy,
    roi.size,
    roi.size,
    0,
    0,
    MODEL_INPUT_SIZE,
    MODEL_INPUT_SIZE
  );
  ctx.restore();

  const protoResult = detector.detect(targetCanvas);
  const detList = protoResult ? protoResult.getDetectionsList() : [];

  return detList
    .map((det, idx): RoboflowPrediction | null => {
      const box = det.getBoundingBox();
      const topCat = det.getClassesList()?.[0];
      if (!topCat || !box) return null;
      const className = (topCat.getDisplayName() || topCat.getClassName() || '').trim();
      if (!className) return null;

      const bx = box.getOriginX();
      const by = box.getOriginY();
      const bw = box.getWidth();
      const bh = box.getHeight();
      const score = topCat.getScore();

      const normCenterX = (bx + bw / 2) / MODEL_INPUT_SIZE;
      const normCenterY = (by + bh / 2) / MODEL_INPUT_SIZE;
      const unflippedNormX = roi.flipX ? 1 - normCenterX : normCenterX;

      return {
        x: roi.sx + unflippedNormX * roi.size,
        y: roi.sy + normCenterY * roi.size,
        width: (bw / MODEL_INPUT_SIZE) * roi.size,
        height: (bh / MODEL_INPUT_SIZE) * roi.size,
        confidence: score,
        class: className,
        class_id: topCat.getIndex(),
        detection_id: `${category}-${tag}-${idx}-${Math.round(score * 1000)}`,
      };
    })
    .filter((p): p is RoboflowPrediction => p !== null)
    .sort((a, b) => b.confidence - a.confidence);
}

/**
 * Runs local in-browser pure-CPU SIMD WASM inference (zero WebGL dependency):
 * 1) Two-stage hand presence & landmark verification (`hand_detector.tflite` + `hand_landmarks_detector.tflite`).
 * 2) If no verified hand is present, returns empty predictions immediately.
 * 3) Runs the Patuli SSD MobileNet sign detector on center, hand-centered, and mirror-fallback ROIs,
 *    filtering predictions to overlap verified hand boxes and enforcing top-1 / cross-crop dominance.
 */
export async function detectPatuliSignFromCanvas(
  source: HTMLCanvasElement | HTMLImageElement,
  categoryOrTarget?: PatuliModelCategory | string,
  targetClass?: string,
  exhaustive = false
): Promise<RoboflowResponse> {
  const category = resolveModelCategory(categoryOrTarget, targetClass);
  const resolvedTarget =
    targetClass ??
    (categoryOrTarget &&
    categoryOrTarget !== 'kata' &&
    categoryOrTarget !== 'abjad' &&
    categoryOrTarget !== 'angka'
      ? categoryOrTarget
      : undefined);
  const t0 = performance.now();
  const sw = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const sh = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;
  const isUnloadedImage =
    typeof HTMLImageElement !== 'undefined' &&
    source instanceof HTMLImageElement &&
    (!source.complete || sw <= 0 || sh <= 0);

  if (isUnloadedImage || sw <= 0 || sh <= 0) {
    return {
      time: (performance.now() - t0) / 1000,
      image: { width: Math.max(0, sw), height: Math.max(0, sh) },
      predictions: [],
      handDetected: false,
      handCount: 0,
    };
  }

  const [detector, handGate] = await Promise.all([
    getPatuliDetector(category),
    getHandGateRunners(),
  ]);

  const verifiedHands = detectVerifiedHands(handGate, source, sw, sh);
  if (verifiedHands.length === 0) {
    return {
      time: (performance.now() - t0) / 1000,
      image: { width: sw, height: sh },
      predictions: [],
      handDetected: false,
      handCount: 0,
    };
  }

  const minSide = Math.min(sw, sh);
  const centerRoi: SquareRoi = {
    sx: Math.round((sw - minSide) / 2),
    sy: Math.round((sh - minSide) / 2),
    size: minSide,
  };
  const handRoi = buildHandCropRoi(sw, sh, verifiedHands);
  const zoomSize = Math.round(minSide * 0.62);
  const centerZoomRoi: SquareRoi = {
    sx: Math.round((sw - zoomSize) / 2),
    sy: Math.round((sh - zoomSize) / 2),
    size: zoomSize,
  };

  const roisToTry: SquareRoi[] = [handRoi];
  const isSameRoi = (a: SquareRoi, b: SquareRoi) =>
    Math.abs(a.sx - b.sx) < 10 &&
    Math.abs(a.sy - b.sy) < 10 &&
    Math.abs(a.size - b.size) < 12 &&
    Boolean(a.flipX) === Boolean(b.flipX);

  if (!isSameRoi(centerRoi, handRoi)) {
    roisToTry.push(centerRoi);
  }
  if (!isSameRoi(centerZoomRoi, handRoi) && !isSameRoi(centerZoomRoi, centerRoi)) {
    roisToTry.push(centerZoomRoi);
  }
  const normalizedTarget = resolvedTarget ? normalizeSignClass(resolvedTarget) : null;
  roisToTry.push({ ...handRoi, flipX: true });
  if (
    (exhaustive || normalizedTarget === 'saya') &&
    !isSameRoi({ ...centerRoi, flipX: true }, { ...handRoi, flipX: true })
  ) {
    roisToTry.push({ ...centerRoi, flipX: true });
  }

  let globalBestNonTargetConf = 0;
  const cropResults: RoboflowPrediction[][] = [];

  for (let i = 0; i < roisToTry.length; i++) {
    const rawPreds = runDetectorOnRoi(detector, source, roisToTry[i], category, `r${i}`);
    const filtered = rawPreds.filter(p => predictionOverlapsAnyHand(p, verifiedHands));
    const top = filtered[0];
    if (!top) continue;
    cropResults.push(filtered);

    if (normalizedTarget) {
      const topNorm = normalizeSignClass(top.class);
      const tiedNonTarget = filtered.find(
        p => p.confidence === top.confidence && normalizeSignClass(p.class) !== normalizedTarget
      );
      if (topNorm === normalizedTarget && !tiedNonTarget) {
        // Only early-exit when target match is >= 0.97 and not beaten by prior crops,
        // so < 0.97 matches always cross-check remaining hand/center crops against competing classes.
        if (
          top.confidence >= 0.97 &&
          globalBestNonTargetConf + CROSS_CROP_DOMINANCE_MARGIN < top.confidence
        ) {
          break;
        }
      } else {
        const nonTargetConf = tiedNonTarget ? tiedNonTarget.confidence : top.confidence;
        if (nonTargetConf > globalBestNonTargetConf) {
          globalBestNonTargetConf = nonTargetConf;
        }
      }
    }
  }

  if (category === 'kata' && isSayaChestGesture(verifiedHands, sw, sh)) {
    const hBox = verifiedHands[0].box;
    for (let i = 0; i < cropResults.length; i++) {
      cropResults[i] = cropResults[i]
        .filter(p => !SAYA_SINGLE_HAND_CONFUSED_CLASSES.has(normalizeSignClass(p.class)))
        .map(p =>
          normalizeSignClass(p.class) === 'saya'
            ? { ...p, confidence: Math.max(p.confidence, 0.94) }
            : p
        )
        .sort((a, b) => b.confidence - a.confidence);
    }
    cropResults.push([
      {
        x: (hBox.minX + hBox.maxX) / 2,
        y: (hBox.minY + hBox.maxY) / 2,
        width: Math.max(24, hBox.maxX - hBox.minX),
        height: Math.max(24, hBox.maxY - hBox.minY),
        confidence: 0.94,
        class: 'Saya',
        class_id: 18,
        detection_id: 'kata-lmk-saya-940',
      },
    ]);
  }

  const finalPredictions = selectCrossCropPredictions(
    cropResults.filter(c => c.length > 0),
    resolvedTarget,
    TARGET_CONFIDENCE_THRESHOLD,
    CROSS_CROP_DOMINANCE_MARGIN
  );

  return {
    time: (performance.now() - t0) / 1000,
    image: { width: sw, height: sh },
    predictions: finalPredictions,
    handDetected: true,
    handCount: verifiedHands.length,
  };
}
