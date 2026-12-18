import { computeRunLegPose, type Point } from "./run-cycle";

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

export const ELF_SOLDIER_RIG: SoldierRigConfig = {
  width: 112,
  height: 160,
  backShoulderRatio: { x: 50 / 140, y: 70 / 200 },
  frontShoulderRatio: { x: 66 / 140, y: 68 / 200 },
  cloakAnchorRatio: { x: 52 / 140, y: 58 / 200 },
  hairAnchorRatio: { x: 44 / 140, y: 34 / 200 },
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
  runHipRatio: { x: 58 / 140, y: 120 / 200 },
  runThighLength: 26,
  runShinLength: 24,
  groundOffsetY: 150,
  ankleHeightAboveGround: 7.5,
};

function drawLimbSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  fillColor: string,
  strokeColor: string,
): Point {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-width / 2, 0, width, length, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  return {
    x: x - Math.sin(angle) * length,
    y: y + Math.cos(angle) * length,
  };
}

function drawBoot(
  ctx: CanvasRenderingContext2D,
  ankle: Point,
  bootAngle: number,
  leg: LegConfig,
): void {
  ctx.save();
  ctx.translate(ankle.x, ankle.y);
  if (bootAngle !== 0) {
    ctx.rotate(bootAngle);
  }
  ctx.fillStyle = leg.bootColor;
  ctx.strokeStyle = "#1e150e";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(leg.bootOffsetX, -2, leg.bootWidth, leg.bootHeight, 3);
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
  const thighLen = leg.length * 0.56;
  const shinLen = leg.length * 0.44;

  const knee = drawLimbSegment(
    ctx,
    hipX,
    hipY,
    leg.restAngle,
    thighLen,
    leg.width,
    leg.legColor,
    "#1e293b",
  );
  const ankle = drawLimbSegment(
    ctx,
    knee.x,
    knee.y,
    leg.restAngle,
    shinLen,
    leg.width * 0.9,
    leg.legColor,
    "#1e293b",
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
    "#1e293b",
  );
  drawLimbSegment(
    ctx,
    pose.knee.x,
    pose.knee.y,
    pose.shinAngle,
    rig.runShinLength,
    leg.width * 0.88,
    leg.legColor,
    "#1e293b",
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
    legColor: "#2f3b4c",
    bootColor: "#2b1e15",
    bootOffsetX: -3,
  };
  const nearLegStyle: LegConfig = {
    ...rig.backLeg,
    legColor: "#475569",
    bootColor: "#3f2e21",
    bootOffsetX: -3,
  };

  // Draw far leg first (behind), then near leg (in front) offset by half a cycle
  drawRunningLeg(
    ctx,
    { x: hipX - 2, y: hipY },
    groundAnkleY,
    rig,
    farLegStyle,
    (runPhase + 0.5) % 1,
  );
  drawRunningLeg(
    ctx,
    { x: hipX + 1, y: hipY },
    groundAnkleY,
    rig,
    nearLegStyle,
    runPhase,
  );
}

/**
 * Renders the soldier's cloak behind the body and legs.
 * When running, the upper cloak stays clamped flush to the narrowed torso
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
  backpedaling = false,
  torsoScaleX = 1,
): void {
  if (!cloakImg.complete || cloakImg.naturalWidth <= 0) return;

  if (!isRunning) {
    ctx.drawImage(cloakImg, x, y, rig.width, rig.height);
    return;
  }

  const clampSplitRatio = 92 / 200;
  const srcSplitY = cloakImg.naturalHeight * clampSplitRatio;
  const destSplitY = rig.height * clampSplitRatio;
  const cloakCenterX = x + rig.width * (56 / 140);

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
    -rig.width * (56 / 140),
    0,
    rig.width,
    destSplitY + 2,
  );
  ctx.restore();

  // 2. Lower cloak: pivots below the quiver clamp and billows behind the runner
  const clampX = x + rig.width * (44 / 140);
  const clampY = y + destSplitY;
  const flutter = Math.sin(runPhase * Math.PI * 4 - 0.5) * 0.09;
  const baseSwing = backpedaling ? -0.14 : 0.36;
  const flareScaleX = backpedaling ? 0.95 : 1.14;

  ctx.save();
  ctx.translate(clampX, clampY);
  ctx.rotate(baseSwing + flutter);
  ctx.scale(flareScaleX, 1);
  ctx.drawImage(
    cloakImg,
    0,
    srcSplitY - 3,
    cloakImg.naturalWidth,
    cloakImg.naturalHeight - srcSplitY + 3,
    -rig.width * (44 / 140),
    -3,
    rig.width,
    rig.height - destSplitY + 3,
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
  backpedaling = false,
): void {
  if (!hairImg.complete || hairImg.naturalWidth <= 0) return;

  if (!isRunning) {
    ctx.drawImage(hairImg, x, y, rig.width, rig.height);
    return;
  }

  const anchorX = x + rig.width * rig.hairAnchorRatio.x;
  const anchorY = y + rig.height * rig.hairAnchorRatio.y;
  // Slightly phase-lagged behind the cloak flutter for organic secondary motion
  const flutter = Math.sin(runPhase * Math.PI * 4 - 1.1) * 0.11;
  const baseSwing = backpedaling ? -0.1 : 0.42;
  const stretchX = backpedaling ? 0.96 : 1.1;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(baseSwing + flutter);
  ctx.scale(stretchX, 1);
  ctx.drawImage(
    hairImg,
    -rig.width * rig.hairAnchorRatio.x,
    -rig.height * rig.hairAnchorRatio.y,
    rig.width,
    rig.height,
  );
  ctx.restore();
}

/**
 * Renders the soldier's quiver on the back, clamping the upper cloak.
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
  const strapStartX = x + rig.width * (45 / 140);
  const strapStartY = y + rig.height * (84 / 200);
  const strapEndX = x + rig.width * (60 / 140);
  const strapEndY = y + rig.height * (62 / 200);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "#23140b";
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(strapStartX, strapStartY);
  ctx.lineTo(strapEndX, strapEndY);
  ctx.stroke();
  ctx.strokeStyle = "#4a2e1b";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // Slope diagonally across the back (-0.28 rad + SVG's -16 deg = ~-32 deg) so arrows stay clear of face
  const anchorX = x + rig.width * (44 / 140);
  const anchorY = y + rig.height * (86 / 200);
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(-0.28);
  ctx.drawImage(
    quiverImg,
    -rig.width * (36 / 140),
    -rig.height * (80 / 200),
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
  const skirtSplitRatio = 115 / 200;
  const hemRatio = 142 / 200;

  const srcHeadY = bodyImg.naturalHeight * headSplitRatio;
  const destHeadY = rig.height * headSplitRatio;
  const srcSkirtY = bodyImg.naturalHeight * skirtSplitRatio;
  const destSkirtY = rig.height * skirtSplitRatio;
  const srcHemY = bodyImg.naturalHeight * hemRatio;
  const destHemY = rig.height * hemRatio;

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

  // 2. Upper torso (belt & above, narrowed around spine/head center 58/140)
  const torsoCenterX = x + rig.width * (58 / 140);
  const torsoAnchorOffsetX = -rig.width * (58 / 140);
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
    destSkirtY - destHeadY + 0.6,
  );
  ctx.restore();

  // 3. Lower tunic skirt (flares outward from waist + wobbles in sync with the running legs)
  const strideFactor = Math.sin(runPhase * Math.PI * 2);
  const hemFlare = 1.15 + Math.abs(strideFactor) * 0.25;
  const hemSway = strideFactor * 4.5;
  const stripCount = 8;
  const srcStripH = (srcHemY - srcSkirtY) / stripCount;
  const destStripH = (destHemY - destSkirtY) / stripCount;

  for (let i = 0; i < stripCount; i++) {
    const u = (i + 0.5) / stripCount;
    const stripScaleX = torsoScaleX + (hemFlare - torsoScaleX) * u;
    const stripShiftX = hemSway * u * u;
    const overlap = i < stripCount - 1 ? 0.6 : 0;

    ctx.save();
    ctx.translate(torsoCenterX + stripShiftX, y + destSkirtY + i * destStripH);
    ctx.scale(stripScaleX, 1);
    ctx.drawImage(
      bodyImg,
      0,
      srcSkirtY + i * srcStripH,
      bodyImg.naturalWidth,
      srcStripH + overlap,
      torsoAnchorOffsetX,
      0,
      rig.width,
      destStripH + overlap,
    );
    ctx.restore();
  }

  // 4. Belt buckle (drawn on top of the belt/skirt seam so it never gets clipped)
  ctx.save();
  ctx.translate(torsoCenterX, y + destHeadY);
  ctx.scale(torsoScaleX, 1);
  ctx.fillStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.roundRect(
    torsoAnchorOffsetX + rig.width * (67 / 140),
    buckleY - destHeadY,
    buckleW * 0.75,
    buckleH,
    1.2,
  );
  ctx.fill();
  ctx.restore();
}
