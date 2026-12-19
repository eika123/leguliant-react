import { limitToRange, rotatePointAround, type Point } from "../math";
import { samplePelvisBob, solveTwoBoneIK } from "./run-cycle";
import {
  ELF_SOLDIER_RIG,
  drawBracer,
  drawHand,
  drawShoulderCap,
  drawSoldierBody,
  drawSoldierCloak,
  drawSoldierHair,
  drawSoldierLegs,
  drawTaperedLimb,
  getSoldierShoulder,
  svgRatio,
  type SoldierRigConfig,
} from "./soldier-renderer";

export type { Point };

export const RUNNING_TORSO_SCALE_X = 0.64;
export const DEFAULT_AIM_ANGLE_RAD = -0.12;

const RUN_FORWARD_LEAN_RAD = 0.08;
const WAIST_PIVOT_RATIO_Y = 112 / 200;

const FRONT_UPPER_ARM_LEN = 14.5;
const FRONT_FOREARM_LEN = 12.5;
const FRONT_ARM_REACH_MARGIN_PX = 0.2;
const FRONT_ARM_MAX_REACH =
  FRONT_UPPER_ARM_LEN + FRONT_FOREARM_LEN - FRONT_ARM_REACH_MARGIN_PX;

export const BACK_UPPER_ARM_LEN = 19.5;
export const BACK_FOREARM_LEN = 16.5;

const UPPER_BODY_TILT_CONFIG = {
  minRad: -0.28,
  maxRad: 0.22,
  aimScale: 0.25,
} as const;

const BACK_ELBOW_OFFSET_CONFIG = {
  basePx: 5.0,
  drawReductionPx: 1.5,
} as const;

const QUIVER_CONFIG = {
  strapOuterColor: "#23140b",
  strapOuterWidthPx: 4.2,
  strapInnerColor: "#4a2e1b",
  strapInnerWidthPx: 2.4,
  standingStrapStartRatio: svgRatio(45, 61),
  standingStrapEndRatio: svgRatio(71, 108),
  runningStrapStartRatio: svgRatio(44, 82),
  runningStrapEndRatio: svgRatio(60, 62),
  runningAnchorRatio: svgRatio(44, 82),
  runningDrawOffsetRatio: svgRatio(36, 80),
  runningTiltRad: -0.15,
} as const;

const BOW_DRAW_CONFIG = {
  tipBendStrengthPx: 85,
  stringLineWidthPx: 1.5,
  svgToWorldScale: 0.8,
} as const;

const FRONT_ARM_STYLE = {
  upperStartWidth: 8.4,
  upperEndWidth: 6.2,
  upperFillColor: "#2f7034",
  forearmStartWidth: 6.0,
  forearmEndWidth: 4.5,
  forearmFillColor: "#367d3b",
  sleeveOutlineColor: "#1b4d1e",
  shoulderCapFillColor: "#6c7788",
  shoulderCapStrokeColor: "#334155",
  shoulderCapTiltRatio: 0.2,
  bracerFillColor: "#4a2e1b",
  bracerStrokeColor: "#2e1d10",
  handRadiusPx: 3.0,
} as const;

const BACK_ARM_STYLE = {
  upperStartWidth: 8.6,
  upperEndWidth: 6.2,
  upperFillColor: "#3b8c40",
  forearmStartWidth: 6.2,
  forearmEndWidth: 4.6,
  forearmFillColor: "#449c49",
  sleeveOutlineColor: "#1b4d1e",
  shoulderCapFillColor: "#7c8798",
  shoulderCapStrokeColor: "#334155",
  shoulderCapTiltRatio: 0.12,
  bracerFillColor: "#5c3a21",
  bracerStrokeColor: "#2e1d10",
  handRadiusPx: 3.1,
} as const;

const RECURVE_BOW_STYLE = {
  strokeColor: "#8b5a2b",
  lineWidthPx: 4,
} as const;

const ELVEN_BOW_STYLE = {
  outlineColor: "#3b2214",
  outlineWidthPx: 5.8,
  woodColor: "#9a6332",
  woodWidthPx: 3.5,
  gripFillColor: "#4a2e1b",
  gripStrokeColor: "#23140b",
  gripLineWidthPx: 1.1,
  gripX: -2.2,
  gripY: -6.4,
  gripWidth: 4.4,
  gripHeight: 12.8,
  gripCornerRadiusPx: 1.8,
  nockFillColor: "#cbd5e1",
  nockStrokeColor: "#334155",
  nockLineWidthPx: 0.9,
  nockRadiusPx: 1.8,
} as const;

const ELVEN_BLADE_STYLE = {
  bladeLengthPx: 38,
  bladeWidthPx: 5.5,
  bladeFillColor: "#e2e8f0",
  bladeEdgeColor: "#f8fafc",
  bladeOutlineColor: "#334155",
  bladeOutlineWidthPx: 1.2,
  hiltLengthPx: 11,
  hiltFillColor: "#4a2e1b",
  hiltStrokeColor: "#23140b",
  guardColor: "#d97706",
  guardRadiusPx: 3.2,
  stabMaxLungePx: 32,
  stabSlashStreakColor: "rgba(224, 242, 254, 0.85)",
  stabSlashStreakLengthPx: 26,
  stabSlashStreakWidthPx: 2.8,
  offHandAngleRad: -0.75,
  offHandOffsetX: 12,
  offHandOffsetY: 10,
} as const;

export interface ArcherRigConfig extends SoldierRigConfig {
  frontArmLength: number;
  maxPullback: number;
}

export interface BowConfig {
  id?: BowId;
  width: number;
  height: number;
  gripX: number;
  gripY: number;
  stringX: number;
  stringTopY: number;
  stringBottomY: number;
  arrowTipOffset: number;
  stringColor: string;
}

export interface ArrowSpriteConfig {
  width: number;
  height: number;
  nockOffsetFromTail: number;
}

export interface BowDrawGeometry {
  pullbackPx: number;
  bowScaleY: number;
  tipBendX: number;
  bentStringX: number;
  bentTopY: number;
  bentBottomY: number;
}

export interface ArmGeometry {
  backShoulder: Point;
  frontShoulder: Point;
  bowPivot: Point;
  nockLocalX: number;
  nock: Point;
}

export const ELF_ARCHER_RIG: ArcherRigConfig = {
  ...ELF_SOLDIER_RIG,
  frontArmLength: 22.5,
  maxPullback: 1.4 * 26,
};

/** Computes the subtle waist lean (radians) toward `aimAngleRad`, bounded to ergonomic limits. */
export function getUpperBodyAimTilt(aimAngleRad: number): number {
  return limitToRange(
    aimAngleRad * UPPER_BODY_TILT_CONFIG.aimScale,
    UPPER_BODY_TILT_CONFIG.minRad,
    UPPER_BODY_TILT_CONFIG.maxRad,
  );
}

function getFrontArmReach(rig: ArcherRigConfig, drawRatio: number): number {
  const boundedDrawRatio = limitToRange(drawRatio, 0, 1);
  return (
    rig.frontArmLength +
    (FRONT_ARM_MAX_REACH - rig.frontArmLength) * boundedDrawRatio
  );
}

export type BowId = "recurve-longbow" | "elven-longbow";

export const RECURVE_LONGBOW_CONFIG: BowConfig = {
  id: "recurve-longbow",
  width: 32,
  height: 120,
  gripX: 21.6,
  gripY: 49.6,
  stringX: 8 - 21.6,
  stringTopY: 4.8 - 49.6,
  stringBottomY: 115.2 - 49.6,
  arrowTipOffset: 54,
  stringColor: "#e2e8f0",
};

export const ELVEN_LONGBOW_CONFIG: BowConfig = {
  id: "elven-longbow",
  width: 32,
  height: 120,
  gripX: 16.4,
  gripY: 60.0,
  stringX: 12.8 - 16.4,
  stringTopY: 3.2 - 60.0,
  stringBottomY: 116.8 - 60.0,
  arrowTipOffset: 54,
  stringColor: "#e2e8f0",
};

export const BOW_CONFIGS: Record<BowId, BowConfig> = {
  "recurve-longbow": RECURVE_LONGBOW_CONFIG,
  "elven-longbow": ELVEN_LONGBOW_CONFIG,
};

export const STANDARD_ARROW_CONFIG: ArrowSpriteConfig = {
  width: 64,
  height: 9,
  nockOffsetFromTail: 6,
};

function scalePointAroundFeet(
  point: Point,
  x: number,
  y: number,
  rig: ArcherRigConfig,
  scale: number,
): Point {
  if (scale === 1) return point;
  const feetX = x + rig.width / 2;
  const feetY = y + rig.groundOffsetY;
  return {
    x: feetX + (point.x - feetX) * scale,
    y: feetY + (point.y - feetY) * scale,
  };
}

/** Returns the world-space position of the archer's front (bow-holding) shoulder joint. */
export function getArcherFrontShoulder(
  x: number,
  y: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
  torsoScaleX = 1,
  scale = 1,
): Point {
  const unscaled = getSoldierShoulder(
    x,
    y,
    rig.frontShoulderRatio,
    rig,
    torsoScaleX,
  );
  return scalePointAroundFeet(unscaled, x, y, rig, scale);
}

/** Returns the world-space position of the bow grip based on front shoulder, aim angle, and draw ratio. */
export function getBowPivot(
  frontShoulder: Point,
  aimAngleRad: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
  drawRatio = 0,
): Point {
  const reach = getFrontArmReach(rig, drawRatio);
  return {
    x: frontShoulder.x + Math.cos(aimAngleRad) * reach,
    y: frontShoulder.y + Math.sin(aimAngleRad) * reach,
  };
}

/**
 * Computes the world-space position of the arrow tip at spawn,
 * accounting for upper-body waist tilt and running torso narrowing.
 */
export function getArrowSpawnPoint(
  archerX: number,
  archerY: number,
  aimAngleRad: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
  bow: BowConfig = RECURVE_LONGBOW_CONFIG,
  torsoScaleX = 1,
  drawRatio = 0,
  scale = 1,
): Point {
  const torsoTiltRad = getUpperBodyAimTilt(aimAngleRad);
  const localAimAngleRad = aimAngleRad - torsoTiltRad;
  const waistPivot: Point = {
    x: archerX + rig.width * rig.spineCenterRatioX,
    y: archerY + rig.height * WAIST_PIVOT_RATIO_Y,
  };
  const frontShoulder = getArcherFrontShoulder(
    archerX,
    archerY,
    rig,
    torsoScaleX,
    1,
  );
  const bowPivot = getBowPivot(frontShoulder, localAimAngleRad, rig, drawRatio);
  const localTip: Point = {
    x: bowPivot.x + Math.cos(localAimAngleRad) * bow.arrowTipOffset,
    y: bowPivot.y + Math.sin(localAimAngleRad) * bow.arrowTipOffset,
  };
  const unscaledTip = rotatePointAround(localTip, waistPivot, torsoTiltRad);
  return scalePointAroundFeet(unscaledTip, archerX, archerY, rig, scale);
}

/** Computes both shoulder joints, bow pivot, and nock coordinates in local upper-body space. */
export function getArmGeometry(
  rig: ArcherRigConfig,
  bow: BowConfig,
  arrow: ArrowSpriteConfig,
  drawPullback: number,
  aimAngleRad: number,
  x: number,
  y: number,
  torsoScaleX: number,
): ArmGeometry {
  const drawRatio = rig.maxPullback > 0 ? drawPullback / rig.maxPullback : 0;
  const backShoulder = getSoldierShoulder(
    x,
    y,
    rig.backShoulderRatio,
    rig,
    torsoScaleX,
  );
  const frontShoulder = getArcherFrontShoulder(x, y, rig, torsoScaleX);
  const bowPivot = getBowPivot(frontShoulder, aimAngleRad, rig, drawRatio);
  const nockLocalX =
    bow.arrowTipOffset - arrow.width + arrow.nockOffsetFromTail - drawPullback;
  const nock: Point = {
    x: bowPivot.x + Math.cos(aimAngleRad) * nockLocalX,
    y: bowPivot.y + Math.sin(aimAngleRad) * nockLocalX,
  };
  return { backShoulder, frontShoulder, bowPivot, nockLocalX, nock };
}

/**
 * Computes bowstring pullback, vertical limb compression, and horizontal tip bend
 * by treating the fixed-length bowstring halves as right triangles.
 */
export function computeBowDrawGeometry(
  bow: BowConfig,
  nockLocalX: number,
): BowDrawGeometry {
  const pullbackPx = Math.max(0, bow.stringX - nockLocalX);
  const topStringLength = Math.abs(bow.stringTopY);
  const bottomStringLength = Math.abs(bow.stringBottomY);

  // Two right triangles formed by the fixed-length string and pullback: h = sqrt(L^2 - d^2)
  const bentTopDist = Math.sqrt(
    Math.max(0, topStringLength * topStringLength - pullbackPx * pullbackPx),
  );
  const bentBottomDist = Math.sqrt(
    Math.max(
      0,
      bottomStringLength * bottomStringLength - pullbackPx * pullbackPx,
    ),
  );
  const bowScaleY =
    (bentTopDist + bentBottomDist) / (topStringLength + bottomStringLength);
  const tipBendX = Math.max(
    0,
    (1 - bowScaleY) * BOW_DRAW_CONFIG.tipBendStrengthPx,
  );

  return {
    pullbackPx,
    bowScaleY,
    tipBendX,
    bentStringX: bow.stringX - tipBendX,
    bentTopY: bow.stringTopY * bowScaleY,
    bentBottomY: bow.stringBottomY * bowScaleY,
  };
}

export interface MeleeRenderPose {
  isActive: boolean;
  progress: number;
  bladeSide: "front" | "back";
}

export interface RenderArcherParams {
  ctx: CanvasRenderingContext2D;
  bodyImg: HTMLImageElement;
  cloakImg?: HTMLImageElement;
  hairImg?: HTMLImageElement;
  quiverImg?: HTMLImageElement;
  bowImg: HTMLImageElement;
  arrowImg: HTMLImageElement;
  x: number;
  y: number;
  aimAngle: number;
  power: number;
  isCharging: boolean;
  walkPhase?: number;
  moveDir?: number;
  meleePose?: MeleeRenderPose;
  deathProgress?: number;
  bodyFilter?: string;
  hairFilter?: string;
  cloakFilter?: string;
  scale?: number;
  rig?: ArcherRigConfig;
  bow?: BowConfig;
  arrow?: ArrowSpriteConfig;
}

/**
 * Computes back drawing arm elbow & hand while guaranteeing neither segment
 * exceeds its invariant physical length (3D foreshortening allows <= length,
 * never > length).
 */
export function solveBackDrawArm(
  backShoulder: Point,
  nock: Point,
  aimAngleRad: number,
  drawRatio: number,
): { elbow: Point; hand: Point } {
  // Ideal 3D-projected elbow: forearm along bowstring force with slight 2D tilt
  const elbowOffsetPx =
    BACK_ELBOW_OFFSET_CONFIG.basePx -
    drawRatio * BACK_ELBOW_OFFSET_CONFIG.drawReductionPx;
  const projectedForearmLength = Math.sqrt(
    Math.max(
      0,
      BACK_FOREARM_LEN * BACK_FOREARM_LEN - elbowOffsetPx * elbowOffsetPx,
    ),
  );
  const idealElbow: Point = {
    x:
      nock.x -
      Math.cos(aimAngleRad) * projectedForearmLength -
      Math.sin(aimAngleRad) * elbowOffsetPx,
    y:
      nock.y -
      Math.sin(aimAngleRad) * projectedForearmLength +
      Math.cos(aimAngleRad) * elbowOffsetPx,
  };

  // If the ideal elbow stays within the invariant upper-arm length, use it directly
  const upperArmDistance = Math.hypot(
    idealElbow.x - backShoulder.x,
    idealElbow.y - backShoulder.y,
  );
  if (upperArmDistance <= BACK_UPPER_ARM_LEN) {
    return { elbow: idealElbow, hand: nock };
  }

  // Otherwise solve both exact 2-bone IK branches and pick the one closest to idealElbow
  // so the upper arm never flips across the bowstring when aiming downward.
  const positiveBendSolution = solveTwoBoneIK(
    backShoulder,
    nock,
    BACK_UPPER_ARM_LEN,
    BACK_FOREARM_LEN,
    1,
  );
  const negativeBendSolution = solveTwoBoneIK(
    backShoulder,
    nock,
    BACK_UPPER_ARM_LEN,
    BACK_FOREARM_LEN,
    -1,
  );
  const positiveDistance = Math.hypot(
    positiveBendSolution.knee.x - idealElbow.x,
    positiveBendSolution.knee.y - idealElbow.y,
  );
  const negativeDistance = Math.hypot(
    negativeBendSolution.knee.x - idealElbow.x,
    negativeBendSolution.knee.y - idealElbow.y,
  );
  const bestSolution =
    positiveDistance <= negativeDistance
      ? positiveBendSolution
      : negativeBendSolution;
  return { elbow: bestSolution.knee, hand: bestSolution.ankle };
}

/**
 * Draws the far/front bow arm (rendered behind the bow grip) using invariant
 * 2-bone IK lengths so the upper arm and forearm never stretch or shrink.
 */
function drawFrontBowArm(
  ctx: CanvasRenderingContext2D,
  frontShoulder: Point,
  bowPivot: Point,
  aimAngleRad: number,
): void {
  const { knee: elbow, ankle: wrist } = solveTwoBoneIK(
    frontShoulder,
    bowPivot,
    FRONT_UPPER_ARM_LEN,
    FRONT_FOREARM_LEN,
    1,
  );

  drawTaperedLimb(
    ctx,
    frontShoulder,
    elbow,
    FRONT_ARM_STYLE.upperStartWidth,
    FRONT_ARM_STYLE.upperEndWidth,
    FRONT_ARM_STYLE.upperFillColor,
    FRONT_ARM_STYLE.sleeveOutlineColor,
  );
  drawShoulderCap(
    ctx,
    frontShoulder,
    aimAngleRad * FRONT_ARM_STYLE.shoulderCapTiltRatio,
    "front",
    FRONT_ARM_STYLE.shoulderCapFillColor,
    FRONT_ARM_STYLE.shoulderCapStrokeColor,
  );
  drawTaperedLimb(
    ctx,
    elbow,
    wrist,
    FRONT_ARM_STYLE.forearmStartWidth,
    FRONT_ARM_STYLE.forearmEndWidth,
    FRONT_ARM_STYLE.forearmFillColor,
    FRONT_ARM_STYLE.sleeveOutlineColor,
  );
  drawBracer(
    ctx,
    elbow,
    wrist,
    FRONT_ARM_STYLE.forearmStartWidth,
    FRONT_ARM_STYLE.forearmEndWidth,
    FRONT_ARM_STYLE.bracerFillColor,
    FRONT_ARM_STYLE.bracerStrokeColor,
  );
  drawHand(ctx, wrist, FRONT_ARM_STYLE.handRadiusPx);
}

/**
 * Draws the near/back drawing arm aligned nearly horizontally with the arrow line
 * (matching real 3D archery draw projected into 2D): the forearm keeps a near-constant
 * length pointing along the bowstring force while the upper arm foreshortens and
 * sweeps horizontally back behind the shoulder.
 */
function drawBackDrawArm(
  ctx: CanvasRenderingContext2D,
  backShoulder: Point,
  nock: Point,
  aimAngleRad: number,
  drawRatio: number,
): void {
  const { elbow, hand } = solveBackDrawArm(
    backShoulder,
    nock,
    aimAngleRad,
    drawRatio,
  );
  const upperArmAngleRad = Math.atan2(
    elbow.y - backShoulder.y,
    elbow.x - backShoulder.x,
  );

  drawTaperedLimb(
    ctx,
    backShoulder,
    elbow,
    BACK_ARM_STYLE.upperStartWidth,
    BACK_ARM_STYLE.upperEndWidth,
    BACK_ARM_STYLE.upperFillColor,
    BACK_ARM_STYLE.sleeveOutlineColor,
  );
  drawShoulderCap(
    ctx,
    backShoulder,
    upperArmAngleRad * BACK_ARM_STYLE.shoulderCapTiltRatio,
    "back",
    BACK_ARM_STYLE.shoulderCapFillColor,
    BACK_ARM_STYLE.shoulderCapStrokeColor,
  );
  drawTaperedLimb(
    ctx,
    elbow,
    hand,
    BACK_ARM_STYLE.forearmStartWidth,
    BACK_ARM_STYLE.forearmEndWidth,
    BACK_ARM_STYLE.forearmFillColor,
    BACK_ARM_STYLE.sleeveOutlineColor,
  );
  drawBracer(
    ctx,
    elbow,
    hand,
    BACK_ARM_STYLE.forearmStartWidth,
    BACK_ARM_STYLE.forearmEndWidth,
    BACK_ARM_STYLE.bracerFillColor,
    BACK_ARM_STYLE.bracerStrokeColor,
  );
  drawHand(ctx, hand, BACK_ARM_STYLE.handRadiusPx);
}

function drawRecurveLongbow(
  ctx: CanvasRenderingContext2D,
  bow: BowConfig,
  drawGeometry: BowDrawGeometry,
): void {
  const scale = BOW_DRAW_CONFIG.svgToWorldScale;
  const toWorldX = (svgX: number, bendFactor: number) =>
    svgX * scale - bow.gripX - drawGeometry.tipBendX * bendFactor;
  const toWorldY = (svgY: number) =>
    (svgY * scale - bow.gripY) * drawGeometry.bowScaleY;

  ctx.beginPath();
  ctx.moveTo(drawGeometry.bentStringX, drawGeometry.bentTopY);
  ctx.quadraticCurveTo(
    toWorldX(26, 0.55),
    toWorldY(20),
    toWorldX(18, 0.25),
    toWorldY(38),
  );
  ctx.quadraticCurveTo(
    toWorldX(38, 0.0),
    toWorldY(62),
    toWorldX(18, 0.25),
    toWorldY(92),
  );
  ctx.quadraticCurveTo(
    toWorldX(26, 0.55),
    toWorldY(116),
    drawGeometry.bentStringX,
    drawGeometry.bentBottomY,
  );
  ctx.strokeStyle = RECURVE_BOW_STYLE.strokeColor;
  ctx.lineWidth = RECURVE_BOW_STYLE.lineWidthPx;
  ctx.stroke();
}

function traceElvenBowLimb(
  ctx: CanvasRenderingContext2D,
  bow: BowConfig,
  drawGeometry: BowDrawGeometry,
  verticalSign: -1 | 1,
): void {
  const scale = BOW_DRAW_CONFIG.svgToWorldScale;
  const toWorldX = (svgX: number, bendFactor: number) =>
    svgX * scale - bow.gripX - drawGeometry.tipBendX * bendFactor;
  const toWorldY = (distanceFromMid: number) =>
    verticalSign * distanceFromMid * scale * drawGeometry.bowScaleY;
  const tipY =
    verticalSign < 0 ? drawGeometry.bentTopY : drawGeometry.bentBottomY;

  ctx.moveTo(drawGeometry.bentStringX, tipY);
  ctx.bezierCurveTo(
    toWorldX(22, 0.72),
    toWorldY(59),
    toWorldX(34, 0.45),
    toWorldY(47),
    toWorldX(27, 0.25),
    toWorldY(29),
  );
  ctx.bezierCurveTo(toWorldX(23, 0.1), toWorldY(19), 0, toWorldY(11), 0, 0);
}

function drawElvenLongbow(
  ctx: CanvasRenderingContext2D,
  bow: BowConfig,
  drawGeometry: BowDrawGeometry,
): void {
  // Symmetric vector elven longbow: crisp at any bend & DPR with constant thickness
  ctx.beginPath();
  traceElvenBowLimb(ctx, bow, drawGeometry, -1);
  traceElvenBowLimb(ctx, bow, drawGeometry, 1);
  ctx.strokeStyle = ELVEN_BOW_STYLE.outlineColor;
  ctx.lineWidth = ELVEN_BOW_STYLE.outlineWidthPx;
  ctx.stroke();
  ctx.strokeStyle = ELVEN_BOW_STYLE.woodColor;
  ctx.lineWidth = ELVEN_BOW_STYLE.woodWidthPx;
  ctx.stroke();

  // Leather-wrapped handgrip (stays rigid in the elf's hand)
  ctx.fillStyle = ELVEN_BOW_STYLE.gripFillColor;
  ctx.strokeStyle = ELVEN_BOW_STYLE.gripStrokeColor;
  ctx.lineWidth = ELVEN_BOW_STYLE.gripLineWidthPx;
  ctx.beginPath();
  ctx.roundRect(
    ELVEN_BOW_STYLE.gripX,
    ELVEN_BOW_STYLE.gripY,
    ELVEN_BOW_STYLE.gripWidth,
    ELVEN_BOW_STYLE.gripHeight,
    ELVEN_BOW_STYLE.gripCornerRadiusPx,
  );
  ctx.fill();
  ctx.stroke();

  // Silver elven tip nocks pinned directly to the bowstring endpoints
  ctx.fillStyle = ELVEN_BOW_STYLE.nockFillColor;
  ctx.strokeStyle = ELVEN_BOW_STYLE.nockStrokeColor;
  ctx.lineWidth = ELVEN_BOW_STYLE.nockLineWidthPx;
  for (const tipY of [drawGeometry.bentTopY, drawGeometry.bentBottomY]) {
    ctx.beginPath();
    ctx.arc(
      drawGeometry.bentStringX,
      tipY,
      ELVEN_BOW_STYLE.nockRadiusPx,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  }
}

function drawVectorBow(
  ctx: CanvasRenderingContext2D,
  bow: BowConfig,
  drawGeometry: BowDrawGeometry,
): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (bow.id === "recurve-longbow") {
    drawRecurveLongbow(ctx, bow, drawGeometry);
    return;
  }
  drawElvenLongbow(ctx, bow, drawGeometry);
}

/** Draws the bow (vector or raster fallback), flexed bowstring, and nocked arrow rotated to `aimAngleRad`. */
export function animateBowDraw(
  ctx: CanvasRenderingContext2D,
  bow: BowConfig,
  bowImg: HTMLImageElement,
  bowPivot: Point,
  arrow: ArrowSpriteConfig,
  arrowImg: HTMLImageElement,
  aimAngleRad: number,
  nockLocalX: number,
  drawPullback: number,
): void {
  const drawGeometry = computeBowDrawGeometry(bow, nockLocalX);

  ctx.save();
  ctx.translate(bowPivot.x, bowPivot.y);
  ctx.rotate(aimAngleRad);
  if (bow.id === "elven-longbow" || bow.id === "recurve-longbow") {
    drawVectorBow(ctx, bow, drawGeometry);
  } else if (bowImg.complete && bowImg.naturalWidth > 0) {
    ctx.drawImage(bowImg, -bow.gripX, -bow.gripY, bow.width, bow.height);
  }
  ctx.strokeStyle = bow.stringColor;
  ctx.lineWidth = BOW_DRAW_CONFIG.stringLineWidthPx;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(drawGeometry.bentStringX, drawGeometry.bentTopY);
  ctx.lineTo(Math.min(drawGeometry.bentStringX, nockLocalX), 0);
  ctx.lineTo(drawGeometry.bentStringX, drawGeometry.bentBottomY);
  ctx.stroke();
  if (arrowImg.complete && arrowImg.naturalWidth > 0) {
    ctx.drawImage(
      arrowImg,
      bow.arrowTipOffset - arrow.width - drawPullback,
      -arrow.height / 2,
      arrow.width,
      arrow.height,
    );
  }
  ctx.restore();
}

function drawLeatherStrap(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = QUIVER_CONFIG.strapOuterColor;
  ctx.lineWidth = QUIVER_CONFIG.strapOuterWidthPx;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.strokeStyle = QUIVER_CONFIG.strapInnerColor;
  ctx.lineWidth = QUIVER_CONFIG.strapInnerWidthPx;
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the diagonal cross-body leather quiver strap over the vest/tunic
 * when standing (so it remains visible even while the quiver sits under the hair).
 */
export function drawQuiverStrap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rig: SoldierRigConfig,
): void {
  drawLeatherStrap(
    ctx,
    x + rig.width * QUIVER_CONFIG.standingStrapStartRatio.x,
    y + rig.height * QUIVER_CONFIG.standingStrapStartRatio.y,
    x + rig.width * QUIVER_CONFIG.standingStrapEndRatio.x,
    y + rig.height * QUIVER_CONFIG.standingStrapEndRatio.y,
  );
}

/**
 * Renders the archer's quiver on the back, pinning the upper cloak.
 */
export function drawQuiver(
  ctx: CanvasRenderingContext2D,
  quiverImg: HTMLImageElement,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  isRunning = false,
): void {
  if (!quiverImg.complete || quiverImg.naturalWidth <= 0) return;

  if (!isRunning) {
    ctx.drawImage(quiverImg, x, y, rig.width, rig.height);
    return;
  }

  // Leather shoulder strap visually pinning the upper cloak to the elf's back/shoulder
  drawLeatherStrap(
    ctx,
    x + rig.width * QUIVER_CONFIG.runningStrapStartRatio.x,
    y + rig.height * QUIVER_CONFIG.runningStrapStartRatio.y,
    x + rig.width * QUIVER_CONFIG.runningStrapEndRatio.x,
    y + rig.height * QUIVER_CONFIG.runningStrapEndRatio.y,
  );

  // Keep the '\' slant and tilt further back when running (net ~ -26 deg after runLean)
  const anchorX = x + rig.width * QUIVER_CONFIG.runningAnchorRatio.x;
  const anchorY = y + rig.height * QUIVER_CONFIG.runningAnchorRatio.y;
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(QUIVER_CONFIG.runningTiltRad);
  ctx.drawImage(
    quiverImg,
    -rig.width * QUIVER_CONFIG.runningDrawOffsetRatio.x,
    -rig.height * QUIVER_CONFIG.runningDrawOffsetRatio.y,
    rig.width,
    rig.height,
  );
  ctx.restore();
}

function drawElvenBlade(
  ctx: CanvasRenderingContext2D,
  hand: Point,
  angleRad: number,
  showSlashStreak = false,
): void {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(angleRad);

  // Dark leather-wrapped elven hilt
  ctx.fillStyle = ELVEN_BLADE_STYLE.hiltFillColor;
  ctx.strokeStyle = ELVEN_BLADE_STYLE.hiltStrokeColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(
    -ELVEN_BLADE_STYLE.hiltLengthPx,
    -2.2,
    ELVEN_BLADE_STYLE.hiltLengthPx,
    4.4,
    1.8,
  );
  ctx.fill();
  ctx.stroke();

  // Slightly curved silver elven white knife blade
  const len = ELVEN_BLADE_STYLE.bladeLengthPx;
  const halfW = ELVEN_BLADE_STYLE.bladeWidthPx / 2;
  ctx.fillStyle = ELVEN_BLADE_STYLE.bladeFillColor;
  ctx.strokeStyle = ELVEN_BLADE_STYLE.bladeOutlineColor;
  ctx.lineWidth = ELVEN_BLADE_STYLE.bladeOutlineWidthPx;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, -halfW);
  ctx.quadraticCurveTo(len * 0.55, -halfW * 1.15, len, -0.5);
  ctx.quadraticCurveTo(len * 0.65, halfW * 1.35, 0, halfW);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bright blade highlight along the cutting edge
  ctx.strokeStyle = ELVEN_BLADE_STYLE.bladeEdgeColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(3, halfW * 0.45);
  ctx.quadraticCurveTo(len * 0.6, halfW * 0.7, len - 3, -0.2);
  ctx.stroke();

  // Gold cross-guard / collar
  ctx.fillStyle = ELVEN_BLADE_STYLE.guardColor;
  ctx.beginPath();
  ctx.roundRect(
    -1.5,
    -ELVEN_BLADE_STYLE.guardRadiusPx,
    3,
    ELVEN_BLADE_STYLE.guardRadiusPx * 2,
    1.2,
  );
  ctx.fill();

  if (showSlashStreak) {
    ctx.strokeStyle = ELVEN_BLADE_STYLE.stabSlashStreakColor;
    ctx.lineWidth = ELVEN_BLADE_STYLE.stabSlashStreakWidthPx;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(len - 4, 0);
    ctx.lineTo(len + ELVEN_BLADE_STYLE.stabSlashStreakLengthPx, 0);
    ctx.stroke();
  }

  ctx.restore();
}

function drawMeleeArm(
  ctx: CanvasRenderingContext2D,
  shoulder: Point,
  hand: Point,
  side: "front" | "back",
  bladeAngleRad: number,
  showSlashStreak: boolean,
): void {
  const isFront = side === "front";
  const style = isFront ? FRONT_ARM_STYLE : BACK_ARM_STYLE;
  const upperLen = isFront ? FRONT_UPPER_ARM_LEN : BACK_UPPER_ARM_LEN;
  const forearmLen = isFront ? FRONT_FOREARM_LEN : BACK_FOREARM_LEN;
  const { knee: elbow, ankle: wrist } = solveTwoBoneIK(
    shoulder,
    hand,
    upperLen,
    forearmLen,
    1,
  );
  const armAngleRad = Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x);

  drawTaperedLimb(
    ctx,
    shoulder,
    elbow,
    style.upperStartWidth,
    style.upperEndWidth,
    style.upperFillColor,
    style.sleeveOutlineColor,
  );
  drawShoulderCap(
    ctx,
    shoulder,
    armAngleRad * style.shoulderCapTiltRatio,
    side,
    style.shoulderCapFillColor,
    style.shoulderCapStrokeColor,
  );
  drawTaperedLimb(
    ctx,
    elbow,
    wrist,
    style.forearmStartWidth,
    style.forearmEndWidth,
    style.forearmFillColor,
    style.sleeveOutlineColor,
  );
  drawBracer(
    ctx,
    elbow,
    wrist,
    style.forearmStartWidth,
    style.forearmEndWidth,
    style.bracerFillColor,
    style.bracerStrokeColor,
  );
  drawElvenBlade(ctx, wrist, bladeAngleRad, showSlashStreak);
  drawHand(ctx, wrist, style.handRadiusPx);
}

function drawMeleeBladeArms(
  ctx: CanvasRenderingContext2D,
  frontShoulder: Point,
  backShoulder: Point,
  meleePose: MeleeRenderPose,
): void {
  const thrust = Math.sin(
    Math.max(0, Math.min(1, meleePose.progress)) * Math.PI,
  );
  const isPeak = meleePose.progress >= 0.2 && meleePose.progress <= 0.7;

  const frontIsStabbing = meleePose.bladeSide === "front";
  const stabShoulder = frontIsStabbing ? frontShoulder : backShoulder;
  const stabHand: Point = {
    x: stabShoulder.x + 12 + thrust * ELVEN_BLADE_STYLE.stabMaxLungePx,
    y: stabShoulder.y + 4 - thrust * 3,
  };

  const guardShoulder = frontIsStabbing ? backShoulder : frontShoulder;
  const guardHand: Point = {
    x: guardShoulder.x + ELVEN_BLADE_STYLE.offHandOffsetX,
    y: guardShoulder.y + ELVEN_BLADE_STYLE.offHandOffsetY,
  };

  if (frontIsStabbing) {
    drawMeleeArm(ctx, frontShoulder, stabHand, "front", -0.05, isPeak);
    drawMeleeArm(
      ctx,
      backShoulder,
      guardHand,
      "back",
      ELVEN_BLADE_STYLE.offHandAngleRad,
      false,
    );
  } else {
    drawMeleeArm(
      ctx,
      frontShoulder,
      guardHand,
      "front",
      ELVEN_BLADE_STYLE.offHandAngleRad,
      false,
    );
    drawMeleeArm(ctx, backShoulder, stabHand, "back", 0.04, isPeak);
  }
}

/**
 * Renders an archer soldier with animated legs, drawing/aiming arms,
 * a tilting/bending bow, a flexing bowstring, and a nocked arrow.
 */
export function renderArcher({
  ctx,
  bodyImg,
  cloakImg,
  hairImg,
  quiverImg,
  bowImg,
  arrowImg,
  x,
  y,
  aimAngle,
  power,
  isCharging,
  walkPhase = 0,
  moveDir = 0,
  meleePose,
  deathProgress = 0,
  bodyFilter,
  hairFilter,
  cloakFilter,
  scale = 1,
  rig = ELF_ARCHER_RIG,
  bow = RECURVE_LONGBOW_CONFIG,
  arrow = STANDARD_ARROW_CONFIG,
}: RenderArcherParams): void {
  const drawPower = isCharging ? power : 0;
  const drawPullback = drawPower * rig.maxPullback;
  const isMoving = moveDir !== 0;
  const isFacingLeft = moveDir < 0 && !isCharging;
  const isBackpedaling = moveDir < 0 && isCharging;

  const isDead = deathProgress > 0;
  const clampedDeath = Math.max(0, Math.min(1, deathProgress));
  const easedDeathFall = 1 - (1 - clampedDeath) * (1 - clampedDeath);

  const runBobY = !isDead && isMoving ? samplePelvisBob(walkPhase) : 0;
  const runLeanRad = !isDead && isMoving ? RUN_FORWARD_LEAN_RAD : 0;
  const centerX = x + rig.width / 2;
  const centerY = y + rig.height / 2;

  ctx.save();
  if (scale !== 1) {
    const feetY = y + rig.groundOffsetY;
    ctx.translate(centerX, feetY);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -feetY);
  }
  if (isDead) {
    const feetY = y + rig.groundOffsetY;
    ctx.globalAlpha = 1 - easedDeathFall * 0.2;
    ctx.translate(centerX, feetY - easedDeathFall * 10);
    ctx.rotate(-easedDeathFall * (Math.PI / 2));
    ctx.translate(-centerX, -feetY);
  } else if (isMoving) {
    ctx.translate(centerX, centerY + runBobY);
    if (isFacingLeft) {
      ctx.scale(-1, 1);
    }
    ctx.rotate(runLeanRad);
    ctx.translate(-centerX, -centerY);
  }

  const bodyScaleX = isMoving ? RUNNING_TORSO_SCALE_X : 1;
  const effectiveAimAngleRad = isFacingLeft ? DEFAULT_AIM_ANGLE_RAD : aimAngle;
  const torsoAimTiltRad = isFacingLeft
    ? 0
    : getUpperBodyAimTilt(effectiveAimAngleRad);
  const localAimAngleRad = effectiveAimAngleRad - torsoAimTiltRad;
  const waistX = x + rig.width * rig.spineCenterRatioX;
  const waistY = y + rig.height * WAIST_PIVOT_RATIO_Y;

  // 1. Cloak & legs stay grounded below the waist bend
  if (cloakImg) {
    ctx.save();
    if (cloakFilter) ctx.filter = cloakFilter;
    drawSoldierCloak(
      ctx,
      cloakImg,
      x,
      y,
      rig,
      walkPhase,
      isMoving,
      isBackpedaling,
      bodyScaleX,
    );
    ctx.restore();
  }
  drawSoldierLegs(ctx, x, y, rig, walkPhase, isMoving, runBobY);

  // 2. Upper body (torso, head, hair, quiver, arms, bow) tilts naturally from the waist toward aimAngle
  ctx.save();
  if (torsoAimTiltRad !== 0) {
    ctx.translate(waistX, waistY);
    ctx.rotate(torsoAimTiltRad);
    ctx.translate(-waistX, -waistY);
  }

  if (hairImg) {
    ctx.save();
    if (hairFilter) ctx.filter = hairFilter;
    drawSoldierHair(
      ctx,
      hairImg,
      x,
      y,
      rig,
      walkPhase,
      isMoving,
      isBackpedaling,
    );
    ctx.restore();
  }
  ctx.save();
  if (bodyFilter) ctx.filter = bodyFilter;
  drawSoldierBody(ctx, bodyImg, x, y, rig, bodyScaleX, walkPhase);
  ctx.restore();
  // Render quiver & strap on the near (drawing-arm) side in front of hair/body, behind the drawing arm
  if (quiverImg && !isMoving) {
    drawQuiverStrap(ctx, x, y, rig);
    drawQuiver(ctx, quiverImg, x, y, rig, false);
  }
  if (quiverImg && isMoving) {
    drawQuiver(ctx, quiverImg, x, y, rig, true);
  }

  const { backShoulder, frontShoulder, bowPivot, nockLocalX, nock } =
    getArmGeometry(
      rig,
      bow,
      arrow,
      drawPullback,
      localAimAngleRad,
      x,
      y,
      bodyScaleX,
    );

  if (meleePose?.isActive) {
    drawMeleeBladeArms(ctx, frontShoulder, backShoulder, meleePose);
  } else {
    // Layer order: front arm (behind bow grip) → bow/string/arrow → back arm (hand over arrow tail)
    drawFrontBowArm(ctx, frontShoulder, bowPivot, localAimAngleRad);
    animateBowDraw(
      ctx,
      bow,
      bowImg,
      bowPivot,
      arrow,
      arrowImg,
      localAimAngleRad,
      nockLocalX,
      drawPullback,
    );
    drawBackDrawArm(
      ctx,
      backShoulder,
      nock,
      localAimAngleRad,
      drawPullback / rig.maxPullback,
    );
  }
  ctx.restore();
  ctx.restore();
}
