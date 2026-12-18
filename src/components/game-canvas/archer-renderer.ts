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
  drawSoldierQuiver,
  drawSoldierQuiverStrap,
  drawTaperedLimb,
  getSoldierShoulder,
  type Point,
  type SoldierRigConfig,
} from "./soldier-renderer";

export type { Point };

export const RUNNING_TORSO_SCALE_X = 0.64;

export interface ArcherRigConfig extends SoldierRigConfig {
  frontArmLength: number;
  maxPullback: number;
}

export interface BowConfig {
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

export const ELF_ARCHER_RIG: ArcherRigConfig = {
  ...ELF_SOLDIER_RIG,
  frontArmLength: 23,
  maxPullback: 1.4 * 26,
};

const FRONT_UPPER_ARM_LEN = 14.5;
const FRONT_FOREARM_LEN = 12.5;
const BACK_FOREARM_PROJ_LEN = 16.0;

export const RECURVE_LONGBOW_CONFIG: BowConfig = {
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

export const STANDARD_ARROW_CONFIG: ArrowSpriteConfig = {
  width: 74,
  height: 9,
  nockOffsetFromTail: 6,
};

export function getArcherFrontShoulder(
  x: number,
  y: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
  torsoScaleX = 1,
): Point {
  return getSoldierShoulder(x, y, rig.frontShoulderRatio, rig, torsoScaleX);
}

export function getBowPivot(
  frontShoulder: Point,
  aimAngle: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
): Point {
  return {
    x: frontShoulder.x + Math.cos(aimAngle) * rig.frontArmLength,
    y: frontShoulder.y + Math.sin(aimAngle) * rig.frontArmLength,
  };
}

export function getArrowSpawnPoint(
  archerX: number,
  archerY: number,
  aimAngle: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
  bow: BowConfig = RECURVE_LONGBOW_CONFIG,
  torsoScaleX = 1,
): Point {
  const frontShoulder = getArcherFrontShoulder(
    archerX,
    archerY,
    rig,
    torsoScaleX,
  );
  const bowPivot = getBowPivot(frontShoulder, aimAngle, rig);
  return {
    x: bowPivot.x + Math.cos(aimAngle) * bow.arrowTipOffset,
    y: bowPivot.y + Math.sin(aimAngle) * bow.arrowTipOffset,
  };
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
  rig?: ArcherRigConfig;
  bow?: BowConfig;
  arrow?: ArrowSpriteConfig;
}

function getArmGeometry(
  rig: ArcherRigConfig,
  bow: BowConfig,
  arrow: ArrowSpriteConfig,
  drawPullback: number,
  aimAngle: number,
  x: number,
  y: number,
  torsoScaleX: number,
) {
  const backShoulder = getSoldierShoulder(
    x,
    y,
    rig.backShoulderRatio,
    rig,
    torsoScaleX,
  );
  const frontShoulder = getArcherFrontShoulder(x, y, rig, torsoScaleX);
  const bowPivot = getBowPivot(frontShoulder, aimAngle, rig);
  const nockLocalX =
    bow.arrowTipOffset - arrow.width + arrow.nockOffsetFromTail - drawPullback;
  const nock: Point = {
    x: bowPivot.x + Math.cos(aimAngle) * nockLocalX,
    y: bowPivot.y + Math.sin(aimAngle) * nockLocalX,
  };
  return { backShoulder, frontShoulder, bowPivot, nockLocalX, nock };
}

/**
 * Draws the far/front bow arm (rendered behind the bow grip) using invariant
 * 2-bone IK lengths so the upper arm and forearm never stretch or shrink.
 */
function drawFrontBowArm(
  ctx: CanvasRenderingContext2D,
  frontShoulder: Point,
  bowPivot: Point,
  aimAngle: number,
): void {
  const { knee: elbow, ankle: wrist } = solveTwoBoneIK(
    frontShoulder,
    bowPivot,
    FRONT_UPPER_ARM_LEN,
    FRONT_FOREARM_LEN,
    1,
  );

  drawTaperedLimb(ctx, frontShoulder, elbow, 8.4, 6.2, "#2f7034", "#1b4d1e");
  drawShoulderCap(
    ctx,
    frontShoulder,
    aimAngle * 0.2,
    "front",
    "#6c7788",
    "#334155",
  );
  drawTaperedLimb(ctx, elbow, wrist, 6.0, 4.5, "#367d3b", "#1b4d1e");
  drawBracer(ctx, elbow, wrist, 6.0, 4.5, "#4a2e1b", "#2e1d10");
  drawHand(ctx, wrist, 3.0);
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
  aimAngle: number,
  drawRatio: number,
): void {
  // Small perpendicular offset keeps the elbow readable in 2D while staying nearly level with the force
  const elbowOffset = 5.0 - drawRatio * 1.5;
  const elbow: Point = {
    x:
      nock.x -
      Math.cos(aimAngle) * BACK_FOREARM_PROJ_LEN -
      Math.sin(aimAngle) * elbowOffset,
    y:
      nock.y -
      Math.sin(aimAngle) * BACK_FOREARM_PROJ_LEN +
      Math.cos(aimAngle) * elbowOffset,
  };
  const upperAngle = Math.atan2(
    elbow.y - backShoulder.y,
    elbow.x - backShoulder.x,
  );

  drawTaperedLimb(ctx, backShoulder, elbow, 8.6, 6.2, "#3b8c40", "#1b4d1e");
  drawShoulderCap(
    ctx,
    backShoulder,
    upperAngle * 0.12,
    "back",
    "#7c8798",
    "#334155",
  );
  drawTaperedLimb(ctx, elbow, nock, 6.2, 4.6, "#449c49", "#1b4d1e");
  drawBracer(ctx, elbow, nock, 6.2, 4.6, "#5c3a21", "#2e1d10");
  drawHand(ctx, nock, 3.1);
}

export function animateBowDraw(
  ctx: CanvasRenderingContext2D,
  bow: BowConfig,
  bowImg: HTMLImageElement,
  bowPivot: Point,
  arrow: ArrowSpriteConfig,
  arrowImg: HTMLImageElement,
  aimAngle: number,
  nockLocalX: number,
  drawPullback: number,
): void {
  const pullback = Math.max(0, bow.stringX - nockLocalX);
  const topLen = Math.abs(bow.stringTopY);
  const bottomLen = Math.abs(bow.stringBottomY);

  // Two right triangles formed by the fixed-length string and pullback: h = sqrt(L^2 - d^2)
  const bentTopDist = Math.sqrt(
    Math.max(0, topLen * topLen - pullback * pullback),
  );
  const bentBottomDist = Math.sqrt(
    Math.max(0, bottomLen * bottomLen - pullback * pullback),
  );
  const bowScaleY = (bentTopDist + bentBottomDist) / (topLen + bottomLen);
  const bowScaleX = 1 + (1 - bowScaleY) * 3.0;

  const bentStringX = bow.stringX * bowScaleX;
  const bentTopY = bow.stringTopY * bowScaleY;
  const bentBottomY = bow.stringBottomY * bowScaleY;

  ctx.save();
  ctx.translate(bowPivot.x, bowPivot.y);
  ctx.rotate(aimAngle);
  if (bowImg.complete && bowImg.naturalWidth > 0) {
    ctx.save();
    ctx.scale(bowScaleX, bowScaleY);
    ctx.drawImage(bowImg, -bow.gripX, -bow.gripY, bow.width, bow.height);
    ctx.restore();
  }
  ctx.strokeStyle = bow.stringColor;
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(bentStringX, bentTopY);
  ctx.lineTo(Math.min(bentStringX, nockLocalX), 0);
  ctx.lineTo(bentStringX, bentBottomY);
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
  rig = ELF_ARCHER_RIG,
  bow = RECURVE_LONGBOW_CONFIG,
  arrow = STANDARD_ARROW_CONFIG,
}: RenderArcherParams): void {
  const drawPower = isCharging ? power : 0;
  const drawPullback = drawPower * rig.maxPullback;
  const isMoving = moveDir !== 0;
  const facingLeft = moveDir < 0 && !isCharging;
  const backpedaling = moveDir < 0 && isCharging;

  const runBobY = isMoving ? samplePelvisBob(walkPhase) : 0;
  const runLean = isMoving ? 0.08 : 0;
  const centerX = x + rig.width / 2;
  const centerY = y + rig.height / 2;

  ctx.save();
  if (isMoving) {
    ctx.translate(centerX, centerY + runBobY);
    if (facingLeft) {
      ctx.scale(-1, 1);
    }
    ctx.rotate(runLean);
    ctx.translate(-centerX, -centerY);
  }

  const bodyScaleX = isMoving ? RUNNING_TORSO_SCALE_X : 1;
  if (cloakImg) {
    drawSoldierCloak(
      ctx,
      cloakImg,
      x,
      y,
      rig,
      walkPhase,
      isMoving,
      backpedaling,
      bodyScaleX,
    );
  }
  // Draw legs behind the tunic so the skirt covers the upper thighs while staying in front of the cloak
  drawSoldierLegs(ctx, x, y, rig, walkPhase, isMoving, runBobY);
  // When standing, keep the quiver mostly tucked under the flowing hair
  if (quiverImg && !isMoving) {
    drawSoldierQuiver(ctx, quiverImg, x, y, rig, false);
  }
  if (hairImg) {
    drawSoldierHair(ctx, hairImg, x, y, rig, walkPhase, isMoving, backpedaling);
  }
  drawSoldierBody(ctx, bodyImg, x, y, rig, bodyScaleX, walkPhase);
  // When standing, draw the cross-body strap over the vest while the quiver body stays under the hair
  if (quiverImg && !isMoving) {
    drawSoldierQuiverStrap(ctx, x, y, rig);
  }
  // When running, bring the sloped quiver out on top clamping the upper cloak
  if (quiverImg && isMoving) {
    drawSoldierQuiver(ctx, quiverImg, x, y, rig, true);
  }

  const effectiveAimAngle = facingLeft ? -0.12 : aimAngle;
  const { backShoulder, frontShoulder, bowPivot, nockLocalX, nock } =
    getArmGeometry(
      rig,
      bow,
      arrow,
      drawPullback,
      effectiveAimAngle,
      x,
      y,
      bodyScaleX,
    );

  // Layer order: front arm (behind bow grip) → bow/string/arrow → back arm (hand over arrow tail)
  drawFrontBowArm(ctx, frontShoulder, bowPivot, effectiveAimAngle);
  animateBowDraw(
    ctx,
    bow,
    bowImg,
    bowPivot,
    arrow,
    arrowImg,
    effectiveAimAngle,
    nockLocalX,
    drawPullback,
  );
  drawBackDrawArm(
    ctx,
    backShoulder,
    nock,
    effectiveAimAngle,
    drawPullback / rig.maxPullback,
  );
  ctx.restore();
}
