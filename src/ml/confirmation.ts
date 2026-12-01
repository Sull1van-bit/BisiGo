import type { RoboflowPrediction } from '../types.ts';

export const DEFAULT_CONFIRMATION_FRAMES = 3;
export const DEFAULT_CONFIRMATION_WINDOW = 4;

export interface SignConfirmationState {
  targetClass: string;
  recentMatches: boolean[];
}

export interface SignConfirmationStepInput {
  targetClass: string;
  predictions: RoboflowPrediction[];
  threshold: number;
  handDetected?: boolean;
  requiredFrames?: number;
  windowSize?: number;
}

export interface SignConfirmationStepResult {
  state: SignConfirmationState;
  confirmed: boolean;
  frameQualified: boolean;
  frameConfidence: number;
  matchCount: number;
  requiredFrames: number;
}

export function normalizeSignLabel(value: string): string {
  return value.trim().toLowerCase().replace(/[-_]+/g, ' ');
}

export function createSignConfirmationState(targetClass = ''): SignConfirmationState {
  return {
    targetClass,
    recentMatches: [],
  };
}

/**
 * Evaluates a single frame's predictions for a target sign.
 * Rejects the frame if no hand is verified (`handDetected === false`) or if
 * another sign class outranks the target class in the same frame.
 */
export function evaluateSingleFrameMatch(
  predictions: RoboflowPrediction[],
  targetClass: string,
  threshold: number,
  handDetected?: boolean
): { qualified: boolean; confidence: number } {
  if (handDetected === false || !targetClass.trim() || predictions.length === 0) {
    return { qualified: false, confidence: 0 };
  }

  const normalizedTarget = normalizeSignLabel(targetClass);
  const validPreds = predictions
    .filter(p => Number.isFinite(p.confidence) && p.confidence > 0 && p.class.trim().length > 0)
    .sort((a, b) => b.confidence - a.confidence);

  const top = validPreds[0];
  if (!top || normalizeSignLabel(top.class) !== normalizedTarget) {
    return { qualified: false, confidence: 0 };
  }

  const hasTiedCompetitor = validPreds.some(
    p => p.confidence === top.confidence && normalizeSignLabel(p.class) !== normalizedTarget
  );
  if (hasTiedCompetitor) {
    return { qualified: false, confidence: 0 };
  }

  return {
    qualified: top.confidence >= threshold,
    confidence: top.confidence,
  };
}

export function stepSignConfirmation(
  prevState: SignConfirmationState,
  input: SignConfirmationStepInput
): SignConfirmationStepResult {
  const requiredFrames = Math.max(1, input.requiredFrames ?? DEFAULT_CONFIRMATION_FRAMES);
  const windowSize = Math.max(requiredFrames, input.windowSize ?? DEFAULT_CONFIRMATION_WINDOW);

  const sameTarget =
    normalizeSignLabel(prevState.targetClass) === normalizeSignLabel(input.targetClass);
  const baseMatches = sameTarget ? prevState.recentMatches : [];

  const { qualified, confidence } = evaluateSingleFrameMatch(
    input.predictions,
    input.targetClass,
    input.threshold,
    input.handDetected
  );

  const nextMatches = [...baseMatches, qualified].slice(-windowSize);
  const matchCount = nextMatches.reduce((acc, ok) => acc + (ok ? 1 : 0), 0);

  return {
    state: {
      targetClass: input.targetClass,
      recentMatches: nextMatches,
    },
    confirmed: matchCount >= requiredFrames,
    frameQualified: qualified,
    frameConfidence: confidence,
    matchCount,
    requiredFrames,
  };
}

/**
 * Selects the final prediction list across multiple ROI crops for a single frame.
 * Enforces cross-crop dominance and ensures exact ties (within or across crops)
 * never fall through to an uncontested target prediction due to ROI ordering.
 */
export function selectCrossCropPredictions(
  cropPredictions: RoboflowPrediction[][],
  targetClass?: string,
  threshold = 0.58,
  dominanceMargin = 0
): RoboflowPrediction[] {
  const normalizedTarget = targetClass ? normalizeSignLabel(targetClass) : '';
  let globalBestNonTargetConf = 0;
  let bestNonTargetPreds: RoboflowPrediction[] | null = null;
  let bestOverallPreds: RoboflowPrediction[] = [];
  let bestOverallTopConf = 0;
  let bestTargetPreds: RoboflowPrediction[] | null = null;
  let bestTargetTopConf = 0;

  for (const rawCrop of cropPredictions) {
    const filtered = rawCrop
      .filter(p => Number.isFinite(p.confidence) && p.confidence > 0 && p.class.trim().length > 0)
      .sort((a, b) => b.confidence - a.confidence);
    const top = filtered[0];
    if (!top) continue;

    if (top.confidence > bestOverallTopConf) {
      bestOverallTopConf = top.confidence;
      bestOverallPreds = filtered;
    }

    if (normalizedTarget) {
      const topNorm = normalizeSignLabel(top.class);
      const tiedNonTargetInCrop = filtered.find(
        p => p.confidence === top.confidence && normalizeSignLabel(p.class) !== normalizedTarget
      );

      if (topNorm === normalizedTarget && !tiedNonTargetInCrop) {
        if (top.confidence > bestTargetTopConf) {
          bestTargetTopConf = top.confidence;
          bestTargetPreds = filtered;
        }
      } else {
        const nonTargetConf = tiedNonTargetInCrop ? tiedNonTargetInCrop.confidence : top.confidence;
        if (nonTargetConf > globalBestNonTargetConf) {
          globalBestNonTargetConf = nonTargetConf;
          bestNonTargetPreds = tiedNonTargetInCrop
            ? [tiedNonTargetInCrop, ...filtered.filter(p => p !== tiedNonTargetInCrop)]
            : filtered;
        }
      }
    }
  }

  const margin = Number.isFinite(dominanceMargin) ? Math.max(0, dominanceMargin) : 0;

  if (normalizedTarget) {
    if (
      bestTargetPreds &&
      bestTargetTopConf >= threshold &&
      globalBestNonTargetConf + margin < bestTargetTopConf
    ) {
      return bestTargetPreds;
    }
    if (bestNonTargetPreds && globalBestNonTargetConf + margin >= bestTargetTopConf) {
      return bestNonTargetPreds;
    }
  }

  return bestOverallPreds;
}

