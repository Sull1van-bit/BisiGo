import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoboflowPrediction } from '../src/types.ts';
import {
  createSignConfirmationState,
  evaluateSingleFrameMatch,
  selectCrossCropPredictions,
  stepSignConfirmation,
} from '../src/ml/confirmation.ts';

function makePred(signClass: string, confidence: number): RoboflowPrediction {
  return {
    x: 160,
    y: 160,
    width: 100,
    height: 100,
    confidence,
    class: signClass,
  };
}

test('single above-threshold spike among non-matching frames does not confirm, while sustained match does', () => {
  const threshold = 0.58;
  let state = createSignConfirmationState('Kamu');

  // Non-matching frames before spike
  let res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [],
    threshold,
    handDetected: false,
  });
  state = res.state;
  assert.equal(res.confirmed, false);
  assert.equal(res.frameConfidence, 0);

  // Single high-confidence spike frame
  res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [makePred('Kamu', 0.94)],
    threshold,
    handDetected: true,
  });
  state = res.state;
  assert.equal(res.frameQualified, true);
  assert.equal(res.confirmed, false, 'Single spike frame must NOT confirm the step');

  // Followed by non-matching frames (wrong class, then no hand)
  res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [makePred('Saya', 0.88)],
    threshold,
    handDetected: true,
  });
  state = res.state;
  assert.equal(res.confirmed, false);
  assert.equal(res.frameConfidence, 0);

  res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [],
    threshold,
    handDetected: false,
  });
  state = res.state;
  assert.equal(res.confirmed, false);

  // Even a second isolated spike does not pass if window has rolled
  res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [makePred('Kamu', 0.85)],
    threshold,
    handDetected: true,
  });
  state = res.state;
  assert.equal(res.confirmed, false);

  // Sustained matching frames confirm the step
  res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [makePred('Kamu', 0.82)],
    threshold,
    handDetected: true,
  });
  state = res.state;
  assert.equal(res.confirmed, false);

  res = stepSignConfirmation(state, {
    targetClass: 'Kamu',
    predictions: [makePred('Kamu', 0.86)],
    threshold,
    handDetected: true,
  });
  assert.equal(res.confirmed, true, 'Sustained 3 matching frames within window must confirm');
});

test('handDetected=false and competing higher-confidence wrong class are strictly rejected', () => {
  // No hand detected rejects even high-confidence prediction
  const noHand = evaluateSingleFrameMatch([makePred('Saya', 0.99)], 'Saya', 0.58, false);
  assert.equal(noHand.qualified, false);
  assert.equal(noHand.confidence, 0);

  // Wrong class outranking target class rejects target class in same frame
  const outranked = evaluateSingleFrameMatch(
    [makePred('O', 0.96), makePred('D', 0.72)],
    'D',
    0.58,
    true
  );
  assert.equal(outranked.qualified, false);
  assert.equal(outranked.confidence, 0);

  // Below threshold does not qualify, even if top-1
  const below = evaluateSingleFrameMatch([makePred('A', 0.57)], 'A', 0.58, true);
  assert.equal(below.qualified, false);
  assert.equal(below.confidence, 0.57);
});

test('switching target sign resets confirmation history cleanly for chained sentences', () => {
  const threshold = 0.58;
  let state = createSignConfirmationState('Kamu');

  for (let i = 0; i < 3; i++) {
    const step = stepSignConfirmation(state, {
      targetClass: 'Kamu',
      predictions: [makePred('Kamu', 0.91)],
      threshold,
      handDetected: true,
    });
    state = step.state;
  }

  // Transition to next slot ('Siapa'): single match must NOT carry over prior slot count
  const nextSlotFirst = stepSignConfirmation(state, {
    targetClass: 'Siapa',
    predictions: [makePred('Siapa', 0.92)],
    threshold,
    handDetected: true,
  });
  assert.equal(nextSlotFirst.matchCount, 1);
  assert.equal(nextSlotFirst.confirmed, false);
});

test('exact confidence tie against competing sign and non-finite scores are rejected', () => {
  const tied = evaluateSingleFrameMatch(
    [makePred('Kamu', 0.80), makePred('Saya', 0.80)],
    'Kamu',
    0.58,
    true
  );
  assert.equal(tied.qualified, false);
  assert.equal(tied.confidence, 0);

  const nonFinite = evaluateSingleFrameMatch(
    [makePred('Kamu', Number.NaN), makePred('Kamu', Number.POSITIVE_INFINITY), makePred('  ', 0.95)],
    'Kamu',
    0.58,
    true
  );
  assert.equal(nonFinite.qualified, false);
  assert.equal(nonFinite.confidence, 0);

  const emptyTarget = evaluateSingleFrameMatch([makePred('Kamu', 0.95)], '   ', 0.58, true);
  assert.equal(emptyTarget.qualified, false);
  assert.equal(emptyTarget.confidence, 0);
});

test('selectCrossCropPredictions rejects cross-crop and intra-crop exact ties regardless of ROI order', () => {
  // Cross-crop exact tie: target in ROI 0 (0.85) vs competitor in ROI 1 (0.85)
  const crossTie = selectCrossCropPredictions(
    [[makePred('Kamu', 0.85)], [makePred('Saya', 0.85)]],
    'Kamu',
    0.58,
    0
  );
  const crossEval = evaluateSingleFrameMatch(crossTie, 'Kamu', 0.58, true);
  assert.equal(crossEval.qualified, false, 'Cross-crop exact tie must not qualify target');
  assert.equal(crossEval.confidence, 0);

  // Sub-threshold cross-crop tie: target 0.50 in ROI 0 vs competitor 0.50 in ROI 1
  const subTie = selectCrossCropPredictions(
    [[makePred('Kamu', 0.50)], [makePred('Saya', 0.50)]],
    'Kamu',
    0.58,
    0
  );
  const subEval = evaluateSingleFrameMatch(subTie, 'Kamu', 0.58, true);
  assert.equal(subEval.qualified, false);
  assert.equal(subEval.confidence, 0);

  // Intra-crop exact tie with target listed first
  const intraTie = selectCrossCropPredictions(
    [[makePred('Kamu', 0.88), makePred('Saya', 0.88)]],
    'Kamu',
    0.58,
    0
  );
  const intraEval = evaluateSingleFrameMatch(intraTie, 'Kamu', 0.58, true);
  assert.equal(intraEval.qualified, false, 'Intra-crop exact tie must not qualify target');

  // Strictly dominant secondary crop passes when beating all competing crops
  const dominantSecondary = selectCrossCropPredictions(
    [[makePred('Saya', 0.72)], [makePred('Kamu', 0.89)]],
    'Kamu',
    0.58,
    0
  );
  const dominantEval = evaluateSingleFrameMatch(dominantSecondary, 'Kamu', 0.58, true);
  assert.equal(dominantEval.qualified, true);
  assert.equal(dominantEval.confidence, 0.89);

  // Secondary crop beaten by stronger competitor in another crop is rejected
  const beatenSecondary = selectCrossCropPredictions(
    [[makePred('Kamu', 0.85)], [makePred('Saya', 0.91)]],
    'Kamu',
    0.58,
    0
  );
  const beatenEval = evaluateSingleFrameMatch(beatenSecondary, 'Kamu', 0.58, true);
  assert.equal(beatenEval.qualified, false);
});

test('selectCrossCropPredictions enforces positive dominanceMargin strictly against competing crops', () => {
  // Exact tie with positive dominanceMargin (0.05) must still reject
  const tieWithMargin = selectCrossCropPredictions(
    [[makePred('Kamu', 0.80)], [makePred('Saya', 0.80)]],
    'Kamu',
    0.58,
    0.05
  );
  assert.equal(evaluateSingleFrameMatch(tieWithMargin, 'Kamu', 0.58, true).qualified, false);

  // Narrow lead (0.85 vs 0.82 < 0.05 margin) must be rejected
  const narrowLead = selectCrossCropPredictions(
    [[makePred('Kamu', 0.85)], [makePred('Saya', 0.82)]],
    'Kamu',
    0.58,
    0.05
  );
  assert.equal(evaluateSingleFrameMatch(narrowLead, 'Kamu', 0.58, true).qualified, false);

  // Clear lead (0.85 vs 0.75 > 0.05 margin) must pass
  const clearLead = selectCrossCropPredictions(
    [[makePred('Kamu', 0.85)], [makePred('Saya', 0.75)]],
    'Kamu',
    0.58,
    0.05
  );
  const clearEval = evaluateSingleFrameMatch(clearLead, 'Kamu', 0.58, true);
  assert.equal(clearEval.qualified, true);
  assert.equal(clearEval.confidence, 0.85);
});

