import { interpolateBetween, type Point } from "../math";
import { computeRunLegPose } from "./run-cycle";

export type { Point };

export interface LegConfig {
  hipRatio: Point;
  length: number;
  width: number;
  restAngle: number;
  legColor: string;
  bootColor: string;
  bootWidth: number;
  bootHeight: number;
  bootOffsetX: number;
}

export interface SoldierRigConfig {
  width: number;
  height: number;
  spineCenterRatioX: number;
  backShoulderRatio: Point;
  frontShoulderRatio: Point;
  cloakAnchorRatio: Point;
  hairAnchorRatio: Point;
  armColor: string;
  armWidth: number;
  backLeg: LegConfig;
  frontLeg: LegConfig;
  /** Converged hip center used during side-profile running */
  runHipRatio: Point;
  runThighLength: number;
  runShinLength: number;
  /** Ground line offset from top of sprite (groundY - y) */
  groundOffsetY: number;
  /** Distance from ground line up to ankle joint */
  ankleHeightAboveGround: number;
}

export interface SecondaryMotionPose {
  rotationRad: number;
  scaleX: number;
}

export interface SkirtStripTransform {
  index: number;
  scaleX: number;
  shiftX: number;
  overlapPx: number;
}

const ELF_SVG_WIDTH = 140;
const ELF_SVG_HEIGHT = 200;

function svgRatio(svgX: number, svgY: number): Point {
  return { x: svgX / ELF_SVG_WIDTH, y: svgY / ELF_SVG_HEIGHT };
}

const LIMB_STYLE_CONFIG = {
  strokeWidthPx: 1.6,
  cornerRadiusPx: 3,
  legOutlineColor: "#1e293b",
  bootOutlineColor: "#1e150e",
  bootTopOffsetPx: -2,
  standingThighRatio: 0.56,
  standingShinRatio: 0.44,
  standingShinWidthRatio: 0.9,
  runningShinWidthRatio: 0.88,
  farLegColor: "#2f3b4c",
  farBootColor: "#2b1e15",
  nearLegColor: "#475569",
  nearBootColor: "#3f2e21",
  runningBootOffsetX: -3,
  farHipOffsetX: -2,
  nearHipOffsetX: 1,
  halfCycleOffset: 0.5,
} as const;

const CLOAK_RUN_CONFIG = {
  pinSplitRatio: 92 / ELF_SVG_HEIGHT,
  centerRatioX: 56 / ELF_SVG_WIDTH,
  pinRatioX: 44 / ELF_SVG_WIDTH,
  upperOverlapPx: 2,
  lowerOverlapPx: 3,
  flutterFrequency: Math.PI * 4,
  flutterPhaseLagRad: 0.5,
  flutterAmplitudeRad: 0.09,
  forwardSwingRad: 0.36,
  backpedalSwingRad: -0.14,
  forwardFlareScaleX: 1.14,
  backpedalFlareScaleX: 0.95,
} as const;

const HAIR_RUN_CONFIG = {
  flutterFrequency: Math.PI * 4,
  flutterPhaseLagRad: 1.1,
  flutterAmplitudeRad: 0.11,
  forwardSwingRad: 0.42,
  backpedalSwingRad: -0.1,
  forwardStretchScaleX: 1.1,
  backpedalStretchScaleX: 0.96,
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

const BODY_RUN_CONFIG = {
  headSplitRatio: 56 / ELF_SVG_HEIGHT,
  skirtSplitRatio: 115 / ELF_SVG_HEIGHT,
  hemRatio: 142 / ELF_SVG_HEIGHT,
  upperTorsoOverlapPx: 0.6,
  skirtStripCount: 8,
  skirtStripOverlapPx: 0.6,
  hemFlareBase: 1.15,
  hemFlareStrideAmplitude: 0.25,
  hemSwayAmplitudePx: 4.5,
  buckleColor: "#cbd5e1",
  buckleWidthRatio: 7 / ELF_SVG_WIDTH,
  buckleHeightRatio: 9 / ELF_SVG_HEIGHT,
  buckleTopRatio: 107 / ELF_SVG_HEIGHT,
  standingBuckleRatioX: 56 / ELF_SVG_WIDTH,
  runningBuckleRatioX: 67 / ELF_SVG_WIDTH,
  runningBuckleWidthScale: 0.75,
  buckleCornerRadiusPx: 1.2,
} as const;

const SHOULDER_CAP_CONFIG = {
  defaultFillColor: "#7c8798",
  defaultStrokeColor: "#334155",
  strokeWidthPx: 1.6,
  topY: -6.2,
  outerCtrl1X: 5.6,
  outerCtrl1Y: -5.8,
  outerCtrl2X: 6.4,
  outerCtrl2Y: 2.4,
  outerEndX: 2.2,
  outerEndY: 6.4,
  innerCtrl1X: -2.8,
  innerCtrl1Y: 6.0,
  innerCtrl2X: -4.4,
  innerCtrl2Y: 1.0,
  innerEndX: -2.6,
  innerEndY: -4.8,
} as const;

const MIN_LIMB_LENGTH_PX = 0.001;
const DEFAULT_BRACER_START_RATIO = 0.35;
const DEFAULT_BRACER_END_RATIO = 0.9;
const BRACER_PADDING_PX = 0.8;
const BRACER_LINE_WIDTH_PX = 1.3;
const DEFAULT_HAND_RADIUS_PX = 3.1;
const DEFAULT_HAND_FILL_COLOR = "#f5cfa0";
const DEFAULT_HAND_STROKE_COLOR = "#4a3525";
const HAND_LINE_WIDTH_PX = 1.3;

export const ELF_SOLDIER_RIG: SoldierRigConfig = {
  width: 112,
  height: 160,
  spineCenterRatioX: 58 / ELF_SVG_WIDTH,
  backShoulderRatio: svgRatio(43, 66),
  frontShoulderRatio: svgRatio(73, 66),
  cloakAnchorRatio: svgRatio(52, 58),
  hairAnchorRatio: svgRatio(44, 34),
  armColor: "#3b8c40",
  armWidth: 6,
  backLeg: {
    hipRatio: svgRatio(48, 132),
    length: 34,
    width: 9,
    restAngle: (8 * Math.PI) / 180,
    legColor: "#475569",
    bootColor: "#3f2e21",
    bootWidth: 13,
    bootHeight: 9.5,
    bootOffsetX: -5,
  },
  frontLeg: {
    hipRatio: svgRatio(69, 132),
    length: 31.5,
    width: 9,
    restAngle: (-8 * Math.PI) / 180,
    legColor: "#3b4759",
    bootColor: "#35261b",
    bootWidth: 13,
    bootHeight: 9.5,
    bootOffsetX: -3,
  },
  runHipRatio: svgRatio(58, 120),
  runThighLength: 26,
  runShinLength: 24,
  groundOffsetY: 150,
  ankleHeightAboveGround: 7.5,
};

export function computeCloakRunPose(
  runPhase: number,
  isBackpedaling: boolean,
): SecondaryMotionPose {
  const flutterRad =
    Math.sin(
      runPhase * CLOAK_RUN_CONFIG.flutterFrequency -
        CLOAK_RUN_CONFIG.flutterPhaseLagRad,
    ) * CLOAK_RUN_CONFIG.flutterAmplitudeRad;
  const baseSwingRad = isBackpedaling
    ? CLOAK_RUN_CONFIG.backpedalSwingRad
    : CLOAK_RUN_CONFIG.forwardSwingRad;
  const scaleX = isBackpedaling
    ? CLOAK_RUN_CONFIG.backpedalFlareScaleX
    : CLOAK_RUN_CONFIG.forwardFlareScaleX;
  return { rotationRad: baseSwingRad + flutterRad, scaleX };
}

export function computeHairRunPose(
  runPhase: number,
  isBackpedaling: boolean,
): SecondaryMotionPose {
  // Slightly phase-lagged behind the cloak flutter for organic secondary motion
  const flutterRad =
    Math.sin(
      runPhase * HAIR_RUN_CONFIG.flutterFrequency -
        HAIR_RUN_CONFIG.flutterPhaseLagRad,
    ) * HAIR_RUN_CONFIG.flutterAmplitudeRad;
  const baseSwingRad = isBackpedaling
    ? HAIR_RUN_CONFIG.backpedalSwingRad
    : HAIR_RUN_CONFIG.forwardSwingRad;
  const scaleX = isBackpedaling
    ? HAIR_RUN_CONFIG.backpedalStretchScaleX
    : HAIR_RUN_CONFIG.forwardStretchScaleX;
  return { rotationRad: baseSwingRad + flutterRad, scaleX };
}

export function computeSkirtStripTransforms(
  torsoScaleX: number,
  runPhase: number,
): SkirtStripTransform[] {
  const strideFactor = Math.sin(runPhase * Math.PI * 2);
  const hemFlare =
    BODY_RUN_CONFIG.hemFlareBase +
    Math.abs(strideFactor) * BODY_RUN_CONFIG.hemFlareStrideAmplitude;
  const hemSwayPx = strideFactor * BODY_RUN_CONFIG.hemSwayAmplitudePx;
  const stripCount = BODY_RUN_CONFIG.skirtStripCount;

  const strips: SkirtStripTransform[] = [];
  for (let index = 0; index < stripCount; index++) {
    const verticalProgress = (index + 0.5) / stripCount;
    strips.push({
      index,
      scaleX: interpolateBetween(torsoScaleX, hemFlare, verticalProgress),
      shiftX: hemSwayPx * verticalProgress * verticalProgress,
      overlapPx:
        index < stripCount - 1 ? BODY_RUN_CONFIG.skirtStripOverlapPx : 0,
    });
  }
  return strips;
}

function drawLimbSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  length: number,
  width: number,
  fillColor: string,
  strokeColor: string,
): Point {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = LIMB_STYLE_CONFIG.strokeWidthPx;
  ctx.beginPath();
  ctx.roundRect(-width / 2, 0, width, length, LIMB_STYLE_CONFIG.cornerRadiusPx);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  return {
    x: x - Math.sin(angleRad) * length,
    y: y + Math.cos(angleRad) * length,
  };
}

function drawBoot(
  ctx: CanvasRenderingContext2D,
  ankle: Point,
  bootAngleRad: number,
  leg: LegConfig,
): void {
  ctx.save();
  ctx.translate(ankle.x, ankle.y);
  if (bootAngleRad !== 0) {
    ctx.rotate(bootAngleRad);
  }
  ctx.fillStyle = leg.bootColor;
  ctx.strokeStyle = LIMB_STYLE_CONFIG.bootOutlineColor;
  ctx.lineWidth = LIMB_STYLE_CONFIG.strokeWidthPx;
  ctx.beginPath();
  ctx.roundRect(
    leg.bootOffsetX,
    LIMB_STYLE_CONFIG.bootTopOffsetPx,
    leg.bootWidth,
    leg.bootHeight,
    LIMB_STYLE_CONFIG.cornerRadiusPx,
  );
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawStandingLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  leg: LegConfig,
): void {
  const thighLength = leg.length * LIMB_STYLE_CONFIG.standingThighRatio;
  const shinLength = leg.length * LIMB_STYLE_CONFIG.standingShinRatio;

  const knee = drawLimbSegment(
    ctx,
    hipX,
    hipY,
    leg.restAngle,
    thighLength,
    leg.width,
    leg.legColor,
    LIMB_STYLE_CONFIG.legOutlineColor,
  );
  const ankle = drawLimbSegment(
    ctx,
    knee.x,
    knee.y,
    leg.restAngle,
    shinLength,
    leg.width * LIMB_STYLE_CONFIG.standingShinWidthRatio,
    leg.legColor,
    LIMB_STYLE_CONFIG.legOutlineColor,
  );
  drawBoot(ctx, ankle, 0, leg);
}

function drawRunningLeg(
  ctx: CanvasRenderingContext2D,
  hip: Point,
  groundAnkleY: number,
  rig: SoldierRigConfig,
  leg: LegConfig,
  phase: number,
): void {
  const pose = computeRunLegPose(
    hip,
    groundAnkleY,
    rig.runThighLength,
    rig.runShinLength,
    phase,
  );

  drawLimbSegment(
    ctx,
    hip.x,
    hip.y,
    pose.thighAngle,
    rig.runThighLength,
    leg.width,
    leg.legColor,
    LIMB_STYLE_CONFIG.legOutlineColor,
  );
  drawLimbSegment(
    ctx,
    pose.knee.x,
    pose.knee.y,
    pose.shinAngle,
    rig.runShinLength,
    leg.width * LIMB_STYLE_CONFIG.runningShinWidthRatio,
    leg.legColor,
    LIMB_STYLE_CONFIG.legOutlineColor,
  );
  drawBoot(ctx, pose.ankle, pose.bootAngle, leg);
}

/**
 * Renders the soldier's legs and boots.
 * - When `isRunning` is false: preserves the standing sideways stance.
 * - When `isRunning` is true: uses 2-bone IK from a converged profile hip,
 *   drawing the darker far leg behind the lighter near leg so one crosses in front of the other.
 */
export function drawSoldierLegs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  runPhase = 0,
  isRunning = false,
  pelvisBobY = 0,
): void {
  if (!isRunning) {
    drawStandingLeg(
      ctx,
      x + rig.width * rig.backLeg.hipRatio.x,
      y + rig.height * rig.backLeg.hipRatio.y,
      rig.backLeg,
    );
    drawStandingLeg(
      ctx,
      x + rig.width * rig.frontLeg.hipRatio.x,
      y + rig.height * rig.frontLeg.hipRatio.y,
      rig.frontLeg,
    );
    return;
  }

  const hipX = x + rig.width * rig.runHipRatio.x;
  const hipY = y + rig.height * rig.runHipRatio.y;
  // Compensate for pelvis bob applied to the parent transform so planted feet stay on groundY
  const groundAnkleY =
    y + rig.groundOffsetY - rig.ankleHeightAboveGround - pelvisBobY;

  const farLegStyle: LegConfig = {
    ...rig.frontLeg,
    legColor: LIMB_STYLE_CONFIG.farLegColor,
    bootColor: LIMB_STYLE_CONFIG.farBootColor,
    bootOffsetX: LIMB_STYLE_CONFIG.runningBootOffsetX,
  };
  const nearLegStyle: LegConfig = {
    ...rig.backLeg,
    legColor: LIMB_STYLE_CONFIG.nearLegColor,
    bootColor: LIMB_STYLE_CONFIG.nearBootColor,
    bootOffsetX: LIMB_STYLE_CONFIG.runningBootOffsetX,
  };

  // Draw far leg first (behind), then near leg (in front) offset by half a cycle
  drawRunningLeg(
    ctx,
    { x: hipX + LIMB_STYLE_CONFIG.farHipOffsetX, y: hipY },
    groundAnkleY,
    rig,
    farLegStyle,
    (runPhase + LIMB_STYLE_CONFIG.halfCycleOffset) % 1,
  );
  drawRunningLeg(
    ctx,
    { x: hipX + LIMB_STYLE_CONFIG.nearHipOffsetX, y: hipY },
    groundAnkleY,
    rig,
    nearLegStyle,
    runPhase,
  );
}

/**
 * Renders the soldier's cloak behind the body and legs.
 * When running, the upper cloak stays pinned flush to the narrowed torso
 * under the quiver while the lower cloak swings and flutters behind the runner.
 */
export function drawSoldierCloak(
  ctx: CanvasRenderingContext2D,
  cloakImg: HTMLImageElement,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  runPhase = 0,
  isRunning = false,
  isBackpedaling = false,
  torsoScaleX = 1,
): void {
  if (!cloakImg.complete || cloakImg.naturalWidth <= 0) return;

  if (!isRunning) {
    ctx.drawImage(cloakImg, x, y, rig.width, rig.height);
    return;
  }

  const srcSplitY = cloakImg.naturalHeight * CLOAK_RUN_CONFIG.pinSplitRatio;
  const destSplitY = rig.height * CLOAK_RUN_CONFIG.pinSplitRatio;
  const cloakCenterX = x + rig.width * CLOAK_RUN_CONFIG.centerRatioX;

  // 1. Upper cloak: narrowed with the torso around spine center so it stays flush under the quiver
  ctx.save();
  ctx.translate(cloakCenterX, y);
  ctx.scale(torsoScaleX, 1);
  ctx.drawImage(
    cloakImg,
    0,
    0,
    cloakImg.naturalWidth,
    srcSplitY,
    -rig.width * CLOAK_RUN_CONFIG.centerRatioX,
    0,
    rig.width,
    destSplitY + CLOAK_RUN_CONFIG.upperOverlapPx,
  );
  ctx.restore();

  // 2. Lower cloak: pivots below the quiver pin and billows behind the runner
  const cloakPinX = x + rig.width * CLOAK_RUN_CONFIG.pinRatioX;
  const cloakPinY = y + destSplitY;
  const lowerPose = computeCloakRunPose(runPhase, isBackpedaling);
  const overlapPx = CLOAK_RUN_CONFIG.lowerOverlapPx;

  ctx.save();
  ctx.translate(cloakPinX, cloakPinY);
  ctx.rotate(lowerPose.rotationRad);
  ctx.scale(lowerPose.scaleX, 1);
  ctx.drawImage(
    cloakImg,
    0,
    srcSplitY - overlapPx,
    cloakImg.naturalWidth,
    cloakImg.naturalHeight - srcSplitY + overlapPx,
    -rig.width * CLOAK_RUN_CONFIG.pinRatioX,
    -overlapPx,
    rig.width,
    rig.height - destSplitY + overlapPx,
  );
  ctx.restore();
}

/**
 * Renders the soldier's long flowing hair anchored at the back of the head.
 * When running, streams and flutters behind the head without being clipped at the neck.
 */
export function drawSoldierHair(
  ctx: CanvasRenderingContext2D,
  hairImg: HTMLImageElement,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  runPhase = 0,
  isRunning = false,
  isBackpedaling = false,
): void {
  if (!hairImg.complete || hairImg.naturalWidth <= 0) return;

  if (!isRunning) {
    ctx.drawImage(hairImg, x, y, rig.width, rig.height);
    return;
  }

  const anchorX = x + rig.width * rig.hairAnchorRatio.x;
  const anchorY = y + rig.height * rig.hairAnchorRatio.y;
  const hairPose = computeHairRunPose(runPhase, isBackpedaling);

  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(hairPose.rotationRad);
  ctx.scale(hairPose.scaleX, 1);
  ctx.drawImage(
    hairImg,
    -rig.width * rig.hairAnchorRatio.x,
    -rig.height * rig.hairAnchorRatio.y,
    rig.width,
    rig.height,
  );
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

export function getSoldierShoulder(
  x: number,
  y: number,
  shoulderRatio: Point,
  rig: SoldierRigConfig,
  torsoScaleX = 1,
): Point {
  const spineX = x + rig.width * rig.spineCenterRatioX;
  const unscaledX = x + rig.width * shoulderRatio.x;
  return {
    x: spineX + (unscaledX - spineX) * torsoScaleX,
    y: y + rig.height * shoulderRatio.y,
  };
}

/**
 * Draws a tapered capsule limb from `start` to `end` (thicker `startWidth`
 * narrowing smoothly to `endWidth`), with rounded end caps and an outline.
 */
export function drawTaperedLimb(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  startWidth: number,
  endWidth: number,
  fillColor: string,
  strokeColor: string,
  lineWidth = 1.5,
): void {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const segmentLength = Math.hypot(dx, dy);
  if (segmentLength < MIN_LIMB_LENGTH_PX) return;

  const angleRad = Math.atan2(dy, dx);
  const startRadius = startWidth / 2;
  const endRadius = endWidth / 2;

  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(angleRad);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(0, 0, startRadius, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.lineTo(segmentLength, -endRadius);
  ctx.arc(segmentLength, 0, endRadius, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a leather bracer covering the lower portion of a forearm (`startRatio..endRatio`).
 */
export function drawBracer(
  ctx: CanvasRenderingContext2D,
  elbow: Point,
  wrist: Point,
  elbowWidth: number,
  wristWidth: number,
  fillColor: string,
  strokeColor: string,
  startRatio = DEFAULT_BRACER_START_RATIO,
  endRatio = DEFAULT_BRACER_END_RATIO,
): void {
  const start: Point = {
    x: interpolateBetween(elbow.x, wrist.x, startRatio),
    y: interpolateBetween(elbow.y, wrist.y, startRatio),
  };
  const end: Point = {
    x: interpolateBetween(elbow.x, wrist.x, endRatio),
    y: interpolateBetween(elbow.y, wrist.y, endRatio),
  };
  drawTaperedLimb(
    ctx,
    start,
    end,
    interpolateBetween(elbowWidth, wristWidth, startRatio) + BRACER_PADDING_PX,
    interpolateBetween(elbowWidth, wristWidth, endRatio) + BRACER_PADDING_PX,
    fillColor,
    strokeColor,
    BRACER_LINE_WIDTH_PX,
  );
}

function traceShoulderCapOuterEdge(
  ctx: CanvasRenderingContext2D,
  sideSign: -1 | 1,
): void {
  ctx.moveTo(0, SHOULDER_CAP_CONFIG.topY);
  ctx.bezierCurveTo(
    sideSign * SHOULDER_CAP_CONFIG.outerCtrl1X,
    SHOULDER_CAP_CONFIG.outerCtrl1Y,
    sideSign * SHOULDER_CAP_CONFIG.outerCtrl2X,
    SHOULDER_CAP_CONFIG.outerCtrl2Y,
    sideSign * SHOULDER_CAP_CONFIG.outerEndX,
    SHOULDER_CAP_CONFIG.outerEndY,
  );
}

/**
 * Draws an egg-shaped shoulder cap matching the vest/mantle.
 * Only strokes the outer curve (`side`) so the inner edge blends smoothly into the torso.
 */
export function drawShoulderCap(
  ctx: CanvasRenderingContext2D,
  shoulder: Point,
  angleRad: number,
  side: "back" | "front",
  fillColor: string = SHOULDER_CAP_CONFIG.defaultFillColor,
  strokeColor: string = SHOULDER_CAP_CONFIG.defaultStrokeColor,
): void {
  const sideSign: -1 | 1 = side === "back" ? -1 : 1;

  ctx.save();
  ctx.translate(shoulder.x, shoulder.y);
  ctx.rotate(angleRad);

  // Egg silhouette: wider/fuller on the outer upper curve, tapered softly inward
  ctx.beginPath();
  traceShoulderCapOuterEdge(ctx, sideSign);
  ctx.bezierCurveTo(
    sideSign * SHOULDER_CAP_CONFIG.innerCtrl1X,
    SHOULDER_CAP_CONFIG.innerCtrl1Y,
    sideSign * SHOULDER_CAP_CONFIG.innerCtrl2X,
    SHOULDER_CAP_CONFIG.innerCtrl2Y,
    sideSign * SHOULDER_CAP_CONFIG.innerEndX,
    SHOULDER_CAP_CONFIG.innerEndY,
  );
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  // Stroke only the outer edge away from the torso
  ctx.beginPath();
  traceShoulderCapOuterEdge(ctx, sideSign);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = SHOULDER_CAP_CONFIG.strokeWidthPx;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a small skin-toned hand circle.
 */
export function drawHand(
  ctx: CanvasRenderingContext2D,
  position: Point,
  radius = DEFAULT_HAND_RADIUS_PX,
  fillColor = DEFAULT_HAND_FILL_COLOR,
  strokeColor = DEFAULT_HAND_STROKE_COLOR,
): void {
  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = HAND_LINE_WIDTH_PX;
  ctx.beginPath();
  ctx.arc(position.x, position.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the diagonal cross-body leather quiver strap over the vest/tunic
 * when standing (so it remains visible even while the quiver sits under the hair).
 */
export function drawSoldierQuiverStrap(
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
 * Renders the soldier's quiver on the back, pinning the upper cloak.
 */
export function drawSoldierQuiver(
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

/**
 * Renders the soldier's body sprite (head + torso + tunic skirt).
 * Optional `torsoScaleX` narrows the upper torso (below the neck) for running poses,
 * keeping the head un-squashed and flaring/wobbling the tunic skirt with `runPhase`.
 */
export function drawSoldierBody(
  ctx: CanvasRenderingContext2D,
  bodyImg: HTMLImageElement,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  torsoScaleX = 1,
  runPhase = 0,
): void {
  if (!bodyImg.complete || bodyImg.naturalWidth <= 0) return;

  const buckleWidth = rig.width * BODY_RUN_CONFIG.buckleWidthRatio;
  const buckleHeight = rig.height * BODY_RUN_CONFIG.buckleHeightRatio;
  const buckleY = rig.height * BODY_RUN_CONFIG.buckleTopRatio;

  if (torsoScaleX === 1) {
    ctx.drawImage(bodyImg, x, y, rig.width, rig.height);
    ctx.fillStyle = BODY_RUN_CONFIG.buckleColor;
    ctx.beginPath();
    ctx.roundRect(
      x + rig.width * BODY_RUN_CONFIG.standingBuckleRatioX,
      y + buckleY,
      buckleWidth,
      buckleHeight,
      BODY_RUN_CONFIG.buckleCornerRadiusPx,
    );
    ctx.fill();
    return;
  }

  const srcHeadY = bodyImg.naturalHeight * BODY_RUN_CONFIG.headSplitRatio;
  const destHeadY = rig.height * BODY_RUN_CONFIG.headSplitRatio;
  const srcSkirtY = bodyImg.naturalHeight * BODY_RUN_CONFIG.skirtSplitRatio;
  const destSkirtY = rig.height * BODY_RUN_CONFIG.skirtSplitRatio;
  const srcHemY = bodyImg.naturalHeight * BODY_RUN_CONFIG.hemRatio;
  const destHemY = rig.height * BODY_RUN_CONFIG.hemRatio;

  // 1. Head (unscaled)
  ctx.drawImage(
    bodyImg,
    0,
    0,
    bodyImg.naturalWidth,
    srcHeadY,
    x,
    y,
    rig.width,
    destHeadY,
  );

  // 2. Upper torso (belt & above, narrowed around spine/head center)
  const torsoCenterX = x + rig.width * rig.spineCenterRatioX;
  const torsoAnchorOffsetX = -rig.width * rig.spineCenterRatioX;
  ctx.save();
  ctx.translate(torsoCenterX, y + destHeadY);
  ctx.scale(torsoScaleX, 1);
  ctx.drawImage(
    bodyImg,
    0,
    srcHeadY,
    bodyImg.naturalWidth,
    srcSkirtY - srcHeadY,
    torsoAnchorOffsetX,
    0,
    rig.width,
    destSkirtY - destHeadY + BODY_RUN_CONFIG.upperTorsoOverlapPx,
  );
  ctx.restore();

  // 3. Lower tunic skirt (flares outward from waist + wobbles in sync with the running legs)
  const stripCount = BODY_RUN_CONFIG.skirtStripCount;
  const srcStripHeight = (srcHemY - srcSkirtY) / stripCount;
  const destStripHeight = (destHemY - destSkirtY) / stripCount;
  const stripTransforms = computeSkirtStripTransforms(torsoScaleX, runPhase);

  for (const strip of stripTransforms) {
    ctx.save();
    ctx.translate(
      torsoCenterX + strip.shiftX,
      y + destSkirtY + strip.index * destStripHeight,
    );
    ctx.scale(strip.scaleX, 1);
    ctx.drawImage(
      bodyImg,
      0,
      srcSkirtY + strip.index * srcStripHeight,
      bodyImg.naturalWidth,
      srcStripHeight + strip.overlapPx,
      torsoAnchorOffsetX,
      0,
      rig.width,
      destStripHeight + strip.overlapPx,
    );
    ctx.restore();
  }

  // 4. Belt buckle (drawn on top of the belt/skirt seam so it never gets clipped)
  ctx.save();
  ctx.translate(torsoCenterX, y + destHeadY);
  ctx.scale(torsoScaleX, 1);
  ctx.fillStyle = BODY_RUN_CONFIG.buckleColor;
  ctx.beginPath();
  ctx.roundRect(
    torsoAnchorOffsetX + rig.width * BODY_RUN_CONFIG.runningBuckleRatioX,
    buckleY - destHeadY,
    buckleWidth * BODY_RUN_CONFIG.runningBuckleWidthScale,
    buckleHeight,
    BODY_RUN_CONFIG.buckleCornerRadiusPx,
  );
  ctx.fill();
  ctx.restore();
}
