export interface Point {
  x: number;
  y: number;
}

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
  backShoulderRatio: Point;
  frontShoulderRatio: Point;
  armColor: string;
  armWidth: number;
  backLeg: LegConfig;
  frontLeg: LegConfig;
}

export const ELF_SOLDIER_RIG: SoldierRigConfig = {
  width: 112,
  height: 160,
  backShoulderRatio: { x: 50 / 140, y: 70 / 200 },
  frontShoulderRatio: { x: 66 / 140, y: 68 / 200 },
  armColor: "#94a3b8",
  armWidth: 6,
  backLeg: {
    hipRatio: { x: 48 / 140, y: 132 / 200 },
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
    hipRatio: { x: 69 / 140, y: 132 / 200 },
    length: 31.5,
    width: 9,
    restAngle: (-8 * Math.PI) / 180,
    legColor: "#3b4759",
    bootColor: "#35261b",
    bootWidth: 13,
    bootHeight: 9.5,
    bootOffsetX: -3,
  },
};

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  leg: LegConfig,
  strideAngle: number,
): void {
  const angle = leg.restAngle + strideAngle;
  const ankleX = hipX - Math.sin(angle) * leg.length;
  const ankleY = hipY + Math.cos(angle) * leg.length;

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(angle);
  ctx.fillStyle = leg.legColor;
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-leg.width / 2, 0, leg.width, leg.length, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = leg.bootColor;
  ctx.strokeStyle = "#1e150e";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(
    ankleX + leg.bootOffsetX,
    ankleY - 2,
    leg.bootWidth,
    leg.bootHeight,
    3,
  );
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the soldier's legs and boots. Pass `walkPhase` (in radians) to
 * animate a walking stride, or omit / pass `0` for the standing stance.
 */
export function drawSoldierLegs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  walkPhase = 0,
): void {
  const stride = walkPhase === 0 ? 0 : Math.sin(walkPhase) * 0.55;

  drawLeg(
    ctx,
    x + rig.width * rig.backLeg.hipRatio.x,
    y + rig.height * rig.backLeg.hipRatio.y,
    rig.backLeg,
    stride,
  );
  drawLeg(
    ctx,
    x + rig.width * rig.frontLeg.hipRatio.x,
    y + rig.height * rig.frontLeg.hipRatio.y,
    rig.frontLeg,
    -stride,
  );
}

/**
 * Renders the soldier's body sprite (head + torso).
 * Optional `torsoScaleX` narrows only the torso (below the neck) for running poses,
 * keeping the head un-squashed.
 */
export function drawSoldierBody(
  ctx: CanvasRenderingContext2D,
  bodyImg: HTMLImageElement,
  x: number,
  y: number,
  rig: SoldierRigConfig,
  torsoScaleX = 1,
): void {
  if (!bodyImg.complete || bodyImg.naturalWidth <= 0) return;

  const buckleW = rig.width * (7 / 140);
  const buckleH = rig.height * (9 / 200);
  const buckleY = rig.height * (107 / 200);

  if (torsoScaleX === 1) {
    ctx.drawImage(bodyImg, x, y, rig.width, rig.height);
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.roundRect(
      x + rig.width * (56 / 140),
      y + buckleY,
      buckleW,
      buckleH,
      1.2,
    );
    ctx.fill();
    return;
  }

  const headSplitRatio = 56 / 200;
  const srcSplitY = bodyImg.naturalHeight * headSplitRatio;
  const destSplitY = rig.height * headSplitRatio;

  // 1. Head (unscaled)
  ctx.drawImage(
    bodyImg,
    0,
    0,
    bodyImg.naturalWidth,
    srcSplitY,
    x,
    y,
    rig.width,
    destSplitY,
  );

  // 2. Torso (narrowed horizontally around its center) + forward-facing belt buckle
  const centerX = x + rig.width / 2;
  ctx.save();
  ctx.translate(centerX, y + destSplitY);
  ctx.scale(torsoScaleX, 1);
  ctx.drawImage(
    bodyImg,
    0,
    srcSplitY,
    bodyImg.naturalWidth,
    bodyImg.naturalHeight - srcSplitY,
    -rig.width / 2,
    0,
    rig.width,
    rig.height - destSplitY,
  );
  ctx.fillStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.roundRect(
    -rig.width / 2 + rig.width * (68 / 140),
    buckleY - destSplitY,
    buckleW * 0.75,
    buckleH,
    1.2,
  );
  ctx.fill();
  ctx.restore();
}
