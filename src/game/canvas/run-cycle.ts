import { interpolateBetween, limitToRange, type Point } from "../math";

export type { Point };

export interface FootPose {
  /** Horizontal offset from the hip in the facing direction (+x = forward). */
  x: number;
  /** Vertical lift above the resting ground ankle height (>= 0). */
  lift: number;
  /** Ankle/boot pitch in radians (+ = toe pointing down for kick-off). */
  bootAngle: number;
}

export interface LegIKSolution {
  knee: Point;
  ankle: Point;
  /** Draw angle for thigh segment (0 = straight down, negative = forward/+x). */
  thighAngle: number;
  /** Draw angle for shin segment (0 = straight down, negative = forward/+x). */
  shinAngle: number;
}

export interface RunLegPose extends LegIKSolution {
  bootAngle: number;
}

interface FootKeyframe extends FootPose {
  phase: number;
  /** Use linear horizontal motion while foot is planted on ground. */
  isPlanted: boolean;
}

/** Horizontal pixels travelled per full 2-step run cycle (left + right). */
export const STRIDE_LENGTH_PX = 95;

const STEP_PERIOD = 0.5;
const PELVIS_BOB_AMPLITUDE_PX = 3.5;
const PELVIS_BOB_PHASE_OFFSET = 0.08;
const IK_MIN_DISTANCE_EPSILON_PX = 0.5;
const IK_MAX_DISTANCE_EPSILON_PX = 0.1;

const FOOT_KEYFRAMES: readonly FootKeyframe[] = [
  // Contact: lead foot strikes ground ahead of hip
  { phase: 0.0, x: 18, lift: 0, bootAngle: -0.18, isPlanted: true },
  // Down / Mid-Stance: foot flat on ground directly beneath hip
  { phase: 0.2, x: 0, lift: 0, bootAngle: 0.0, isPlanted: true },
  // Kick-Off / Toe-Off: leg extends back, toe pitches down pushing off ground
  { phase: 0.4, x: -20, lift: 1, bootAngle: 0.55, isPlanted: false },
  // Flight / Back-Kick: heel kicks up behind knee after leaving ground
  { phase: 0.58, x: -21, lift: 16, bootAngle: 0.65, isPlanted: false },
  // High-Knee Drive: thigh drives high forward, shin tucked beneath knee
  { phase: 0.78, x: 7, lift: 16, bootAngle: 0.1, isPlanted: false },
  // Front Reach: front foot lifts and extends forward preparing to strike
  { phase: 0.9, x: 21, lift: 7, bootAngle: -0.15, isPlanted: false },
];

function normalizeCyclePhase(phase: number): number {
  return ((phase % 1) + 1) % 1;
}

/** Smoothly eases progress from 0 to 1 using a cosine S-curve. */
function smoothEaseInOut(progress: number): number {
  return 0.5 - 0.5 * Math.cos(progress * Math.PI);
}

/**
 * Samples the foot (ankle) offset, ground lift, and boot angle at normalized
 * cycle `phase` in [0, 1).
 */
export function sampleFootTrajectory(phase: number): FootPose {
  const normalizedPhase = normalizeCyclePhase(phase);
  const keyframeCount = FOOT_KEYFRAMES.length;

  let startIndex = keyframeCount - 1;
  for (let index = 0; index < keyframeCount; index++) {
    const nextPhase =
      index + 1 < keyframeCount ? FOOT_KEYFRAMES[index + 1]!.phase : 1;
    if (
      normalizedPhase >= FOOT_KEYFRAMES[index]!.phase &&
      normalizedPhase < nextPhase
    ) {
      startIndex = index;
      break;
    }
  }

  const startKeyframe = FOOT_KEYFRAMES[startIndex]!;
  const endKeyframe = FOOT_KEYFRAMES[(startIndex + 1) % keyframeCount]!;
  const segmentEndPhase =
    startIndex + 1 < keyframeCount ? endKeyframe.phase : 1;
  const segmentProgress =
    (normalizedPhase - startKeyframe.phase) /
    (segmentEndPhase - startKeyframe.phase);
  const easedProgress = smoothEaseInOut(segmentProgress);

  return {
    // Linear x while planted keeps the stance foot locked to the ground without skating
    x: interpolateBetween(
      startKeyframe.x,
      endKeyframe.x,
      startKeyframe.isPlanted ? segmentProgress : easedProgress,
    ),
    lift: Math.max(
      0,
      interpolateBetween(startKeyframe.lift, endKeyframe.lift, easedProgress),
    ),
    bootAngle: interpolateBetween(
      startKeyframe.bootAngle,
      endKeyframe.bootAngle,
      easedProgress,
    ),
  };
}

/**
 * Synchronized vertical pelvis bob (in px, +y = down compression, -y = upward launch).
 * Period is 0.5 (one bounce per footstep): lowest during down/mid-stance (phase≈0.17, 0.67),
 * highest during kick-off/flight (phase≈0.42, 0.92).
 */
export function samplePelvisBob(phase: number): number {
  const stepPhase = ((phase % STEP_PERIOD) + STEP_PERIOD) % STEP_PERIOD;
  return (
    PELVIS_BOB_AMPLITUDE_PX *
    Math.sin((stepPhase / STEP_PERIOD - PELVIS_BOB_PHASE_OFFSET) * Math.PI * 2)
  );
}

/**
 * Solves 2-bone analytical Inverse Kinematics (Law of Cosines) in canvas
 * coordinates (+x forward, +y down).
 * `bendSign = -1` (default) bends knees forward (+x); `+1` bends elbows down/outward.
 */
export function solveTwoBoneIK(
  hip: Point,
  target: Point,
  thighLength: number,
  shinLength: number,
  bendSign: -1 | 1 = -1,
): LegIKSolution {
  const dx = target.x - hip.x;
  const dy = target.y - hip.y;
  const rawDistance = Math.hypot(dx, dy);
  const minDistance =
    Math.abs(thighLength - shinLength) + IK_MIN_DISTANCE_EPSILON_PX;
  const maxDistance = thighLength + shinLength - IK_MAX_DISTANCE_EPSILON_PX;
  const boundedDistance = limitToRange(rawDistance, minDistance, maxDistance);

  const baseAngleRad = Math.atan2(dy, dx);
  const cosAlpha =
    (thighLength * thighLength +
      boundedDistance * boundedDistance -
      shinLength * shinLength) /
    (2 * thighLength * boundedDistance);
  const alphaRad = Math.acos(limitToRange(cosAlpha, -1, 1));

  const thighFromXRad = baseAngleRad + bendSign * alphaRad;
  const knee: Point = {
    x: hip.x + Math.cos(thighFromXRad) * thighLength,
    y: hip.y + Math.sin(thighFromXRad) * thighLength,
  };

  let ankle: Point = { x: target.x, y: target.y };
  if (rawDistance > maxDistance) {
    ankle = {
      x: hip.x + Math.cos(baseAngleRad) * maxDistance,
      y: hip.y + Math.sin(baseAngleRad) * maxDistance,
    };
  }

  const shinFromXRad = Math.atan2(ankle.y - knee.y, ankle.x - knee.x);

  return {
    knee,
    ankle,
    thighAngle: thighFromXRad - Math.PI / 2,
    shinAngle: shinFromXRad - Math.PI / 2,
  };
}

/**
 * Computes the complete IK leg pose (knee, ankle, limb angles, boot pitch) for
 * a single leg at normalized cycle `phase` in [0, 1).
 */
export function computeRunLegPose(
  hip: Point,
  groundAnkleY: number,
  thighLength: number,
  shinLength: number,
  phase: number,
): RunLegPose {
  const foot = sampleFootTrajectory(phase);
  const target: Point = {
    x: hip.x + foot.x,
    y: groundAnkleY - foot.lift,
  };
  const ikSolution = solveTwoBoneIK(hip, target, thighLength, shinLength);
  return {
    ...ikSolution,
    bootAngle: foot.bootAngle,
  };
}
