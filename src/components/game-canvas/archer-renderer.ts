import { samplePelvisBob } from "./run-cycle";
import {
  ELF_SOLDIER_RIG,
  drawSoldierBody,
  drawSoldierCloak,
  drawSoldierHair,
  drawSoldierLegs,
  drawSoldierQuiver,
  type Point,
  type SoldierRigConfig,
} from "./soldier-renderer";

export type { Point };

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
  maxPullback: 14,
};

export const RECURVE_LONGBOW_CONFIG: BowConfig = {
  width: 32,
  height: 120,
  gripX: 21.6,
  gripY: 49.6,
  stringX: 8 - 21.6,
  stringTopY: 4.8 - 49.6,
  stringBottomY: 115.2 - 49.6,
  arrowTipOffset: 28,
  stringColor: "#e2e8f0",
};

export const STANDARD_ARROW_CONFIG: ArrowSpriteConfig = {
  width: 48,
  height: 15,
  nockOffsetFromTail: 6,
};

export function getArcherFrontShoulder(
  x: number,
  y: number,
  rig: ArcherRigConfig = ELF_ARCHER_RIG,
): Point {
  return {
    x: x + rig.width * rig.frontShoulderRatio.x,
    y: y + rig.height * rig.frontShoulderRatio.y,
  };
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
): Point {
  const frontShoulder = getArcherFrontShoulder(archerX, archerY, rig);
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

export function drawArcherBowArms(
  ctx: CanvasRenderingContext2D,
  rig: ArcherRigConfig,
  bow: BowConfig,
  arrow: ArrowSpriteConfig,
  drawPullback: number,
  aimAngle: number,
  x: number,
  y: number,
): {
  nockLocalX: number;
  bowPivot: Point;
} {
  const backShoulderX = x + rig.width * rig.backShoulderRatio.x;
  const backShoulderY = y + rig.height * rig.backShoulderRatio.y;
  const frontShoulder = getArcherFrontShoulder(x, y, rig);
  const bowPivot = getBowPivot(frontShoulder, aimAngle, rig);

  // Nock point where the drawing hand meets the arrow tail
  const nockLocalX =
    bow.arrowTipOffset - arrow.width + arrow.nockOffsetFromTail - drawPullback;
  const nockX = bowPivot.x + Math.cos(aimAngle) * nockLocalX;
  const nockY = bowPivot.y + Math.sin(aimAngle) * nockLocalX;
  const elbowX =
    (backShoulderX + nockX) / 2 - 8 - (drawPullback / rig.maxPullback) * 6;
  const elbowY = (backShoulderY + nockY) / 2 + 8;

  ctx.save();
  ctx.strokeStyle = rig.armColor;
  ctx.lineWidth = rig.armWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Back arm (drawing the bowstring)
  ctx.beginPath();
  ctx.moveTo(backShoulderX, backShoulderY);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(nockX, nockY);
  ctx.stroke();

  // Front arm (holding the bow)
  ctx.beginPath();
  ctx.moveTo(frontShoulder.x, frontShoulder.y);
  ctx.lineTo(bowPivot.x, bowPivot.y);
  ctx.stroke();
  ctx.restore();

  return { nockLocalX, bowPivot };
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
  const bowScaleX = 1 + (1 - bowScaleY) * 3.5;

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

  const bodyScaleX = isMoving ? 0.64 : 1;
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
  // When running, bring the sloped quiver out on top clamping the upper cloak
  if (quiverImg && isMoving) {
    drawSoldierQuiver(ctx, quiverImg, x, y, rig, true);
  }

  const effectiveAimAngle = facingLeft ? -0.12 : aimAngle;
  const { nockLocalX, bowPivot } = drawArcherBowArms(
    ctx,
    rig,
    bow,
    arrow,
    drawPullback,
    effectiveAimAngle,
    x,
    y,
  );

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
  ctx.restore();
}
