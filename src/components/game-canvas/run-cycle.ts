export interface Point {
  x: number;
  y: number;
}

export interface FootPose {
  /** Horizontal offset from the hip in the facing direction (+x = forward) */
  x: number;
  /** Vertical lift above the resting ground ankle height (>= 0) */
  lift: number;
  /** Ankle/boot pitch in radians (+ = toe pointing down for kick-off) */
  bootAngle: number;
}

export interface LegIKSolution {
  knee: Point;
  ankle: Point;
  /** Draw angle for thigh segment (0 = straight down, negative = forward/+x) */
  thighAngle: number;
  /** Draw angle for shin segment (0 = straight down, negative = forward/+x) */
  shinAngle: number;
}

export interface RunLegPose extends LegIKSolution {
  bootAngle: number;
}

interface FootKeyframe extends FootPose {
  t: number;
  /** Use linear horizontal motion while foot is planted on ground */
  planted: boolean;
}

/** Horizontal pixels travelled per full 2-step run cycle (left + right). */
export const STRIDE_LENGTH_PX = 95;

const FOOT_KEYFRAMES: readonly FootKeyframe[] = [
  // Contact: lead foot strikes ground ahead of hip
  { t: 0.0, x: 18, lift: 0, bootAngle: -0.18, planted: true },
  // Down / Mid-Stance: foot flat on ground directly beneath hip
  { t: 0.2, x: 0, lift: 0, bootAngle: 0.0, planted: true },
  // Kick-Off / Toe-Off: leg extends back, toe pitches down pushing off ground
  { t: 0.4, x: -20, lift: 1, bootAngle: 0.55, planted: false },
  // Flight / Back-Kick: heel kicks up behind knee after leaving ground
  { t: 0.58, x: -21, lift: 16, bootAngle: 0.65, planted: false },
  // High-Knee Drive: thigh drives high forward, shin tucked beneath knee
  { t: 0.78, x: 7, lift: 16, bootAngle: 0.1, planted: false },
  // Front Reach: front foot lifts and extends forward preparing to strike
  { t: 0.9, x: 21, lift: 7, bootAngle: -0.15, planted: false },
];

function wrapPhase(t: number): number {
  return ((t % 1) + 1) % 1;
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function cosineEase(u: number): number {
  return 0.5 - 0.5 * Math.cos(u * Math.PI);
}

/**
 * Samples the foot (ankle) offset, ground lift, and boot angle at normalized
 * cycle phase `t` in [0, 1).
 */
export function sampleFootTrajectory(t: number): FootPose {
  const phase = wrapPhase(t);
  const count = FOOT_KEYFRAMES.length;

  let i = count - 1;
  for (let idx = 0; idx < count; idx++) {
    const nextT = idx + 1 < count ? FOOT_KEYFRAMES[idx + 1]!.t : 1.0;
    if (phase >= FOOT_KEYFRAMES[idx]!.t && phase < nextT) {
      i = idx;
      break;
    }
  }

  const k0 = FOOT_KEYFRAMES[i]!;
  const k1 = FOOT_KEYFRAMES[(i + 1) % count]!;
  const t1 = i + 1 < count ? k1.t : 1.0;
  const u = (phase - k0.t) / (t1 - k0.t);
  const smooth = cosineEase(u);

  return {
    // Linear x while planted keeps the stance foot locked to the ground without skating
    x: lerp(k0.x, k1.x, k0.planted ? u : smooth),
    lift: Math.max(0, lerp(k0.lift, k1.lift, smooth)),
    bootAngle: lerp(k0.bootAngle, k1.bootAngle, smooth),
  };
}

/**
 * Synchronized vertical pelvis bob (in px, +y = down compression, -y = upward launch).
 * Period is 0.5 (one bounce per footstep): lowest during down/mid-stance (t≈0.17, 0.67),
 * highest during kick-off/flight (t≈0.42, 0.92).
 */
export function samplePelvisBob(t: number): number {
  const stepPhase = ((t % 0.5) + 0.5) % 0.5;
  return 3.5 * Math.sin((stepPhase / 0.5 - 0.08) * Math.PI * 2);
}

/**
 * Solves 2-bone analytical Inverse Kinematics (Law of Cosines) in canvas
 * coordinates (+x forward, +y down), enforcing a forward-bending human knee.
 */
export function solveTwoBoneIK(
  hip: Point,
  target: Point,
  thighLen: number,
  shinLen: number,
): LegIKSolution {
  const dx = target.x - hip.x;
  const dy = target.y - hip.y;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(thighLen - shinLen) + 0.5;
  const maxDist = thighLen + shinLen - 0.1;
  const dist = Math.max(minDist, Math.min(maxDist, rawDist));

  const baseAngle = Math.atan2(dy, dx);
  const cosAlpha =
    (thighLen * thighLen + dist * dist - shinLen * shinLen) /
    (2 * thighLen * dist);
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosAlpha)));

  // Subtracting alpha bends the knee toward +x (forward in the running direction)
  const thighFromX = baseAngle - alpha;
  const knee: Point = {
    x: hip.x + Math.cos(thighFromX) * thighLen,
    y: hip.y + Math.sin(thighFromX) * thighLen,
  };

  const ankle: Point =
    rawDist > maxDist
      ? {
          x: hip.x + Math.cos(baseAngle) * maxDist,
          y: hip.y + Math.sin(baseAngle) * maxDist,
        }
      : { x: target.x, y: target.y };

  const shinFromX = Math.atan2(ankle.y - knee.y, ankle.x - knee.x);

  return {
    knee,
    ankle,
    thighAngle: thighFromX - Math.PI / 2,
    shinAngle: shinFromX - Math.PI / 2,
  };
}

/**
 * Computes the complete IK leg pose (knee, ankle, limb angles, boot pitch) for
 * a single leg at normalized phase `t` in [0, 1).
 */
export function computeRunLegPose(
  hip: Point,
  groundAnkleY: number,
  thighLen: number,
  shinLen: number,
  t: number,
): RunLegPose {
  const foot = sampleFootTrajectory(t);
  const target: Point = {
    x: hip.x + foot.x,
    y: groundAnkleY - foot.lift,
  };
  const ik = solveTwoBoneIK(hip, target, thighLen, shinLen);
  return {
    ...ik,
    bootAngle: foot.bootAngle,
  };
}
