export interface Point {
  x: number;
  y: number;
}

export interface ArcherRigConfig {
  width: number;
  height: number;
  backShoulderRatio: Point;
  frontShoulderRatio: Point;
  frontArmLength: number;
  armColor: string;
  armWidth: number;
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
  width: 112,
  height: 160,
  backShoulderRatio: { x: 50 / 140, y: 70 / 200 },
  frontShoulderRatio: { x: 66 / 140, y: 68 / 200 },
  frontArmLength: 23,
  armColor: "#94a3b8",
  armWidth: 6,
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
  bowImg: HTMLImageElement;
  arrowImg: HTMLImageElement;
  x: number;
  y: number;
  aimAngle: number;
  power: number;
  isCharging: boolean;
  rig?: ArcherRigConfig;
  bow?: BowConfig;
  arrow?: ArrowSpriteConfig;
}

export function drawArcherBody(
  ctx: CanvasRenderingContext2D,
  bodyImg: HTMLImageElement,
  rig: ArcherRigConfig,
  bow: BowConfig,
  arrow: ArrowSpriteConfig,
  drawPullback: number,
  aimAngle: number,
  x: number,
  y: number,
): {
  drawPullback: number;
  nockLocalX: number;
  bowPivot: Point;
} {
  // 1. Archer body
  if (bodyImg.complete && bodyImg.naturalWidth > 0) {
    ctx.drawImage(bodyImg, x, y, rig.width, rig.height);
  }

  // Shoulder anchors in canvas space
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

  // 2. Back arm (drawing the bowstring)
  ctx.beginPath();
  ctx.moveTo(backShoulderX, backShoulderY);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(nockX, nockY);
  ctx.stroke();

  // 3. Front arm (holding the bow)
  ctx.beginPath();
  ctx.moveTo(frontShoulder.x, frontShoulder.y);
  ctx.lineTo(bowPivot.x, bowPivot.y);
  ctx.stroke();
  ctx.restore();

  return { drawPullback, nockLocalX, bowPivot };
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
  // 4. Bow, animated bowstring, and nocked arrow rotated around the front hand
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
}

/**
 * Renders an archer body with animated drawing/aiming arms, a tilting/bending
 * bow, a flexing bowstring, and a nocked arrow.
 */
export function renderArcher({
  ctx,
  bodyImg,
  bowImg,
  arrowImg,
  x,
  y,
  aimAngle,
  power,
  isCharging,
  rig = ELF_ARCHER_RIG,
  bow = RECURVE_LONGBOW_CONFIG,
  arrow = STANDARD_ARROW_CONFIG,
}: RenderArcherParams): void {
  const drawPower = isCharging ? power : 0;
  const drawPullback = drawPower * rig.maxPullback;

  const { nockLocalX, bowPivot } = drawArcherBody(
    ctx,
    bodyImg,
    rig,
    bow,
    arrow,
    drawPullback,
    aimAngle,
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
    aimAngle,
    nockLocalX,
    drawPullback,
  );
  ctx.restore();
}
