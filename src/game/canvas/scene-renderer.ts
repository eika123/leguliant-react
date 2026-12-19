import type { Point } from "../math";
import {
  BUFF_DEFINITIONS,
  type BuffType,
  type GroundBuff,
} from "../state/buffs";
import {
  ARROW_PHYSICS_CONFIG,
  type Arrow,
  type BloodParticle,
  type DamageNumber,
  type FigureHitboxes,
} from "../state/combat-simulation";
import {
  ENEMY_DEATH_DURATION_SEC,
  ENEMY_DEFINITIONS,
  getEnemyHitboxes,
  getRamPusherCount,
  type Enemy,
  type EnemyType,
} from "../state/enemies";
import { STANDARD_ARROW_CONFIG } from "./archer-renderer";
import { isHumanoidEnemyType, renderHumanoidEnemy } from "./enemy-renderer";

const SCENE_STYLE_CONFIG = {
  groundColor: "#1d2b1f",
  roadBaseColor: "#4b443c",
  roadEdgeColor: "#2f2a24",
  roadStoneColor: "#61594f",
  wallBaseColor: "#475569",
  wallDarkColor: "#334155",
  wallHighlightColor: "#64748b",
  wallMortarColor: "#1e293b",
  gateWoodColor: "#4a2e1b",
  gateIronColor: "#1e293b",
  gateDangerLineColor: "rgba(239, 68, 68, 0.55)",
  hitboxLineWidthPx: 1.5,
  headHitboxColor: "#ef4444",
  bodyHitboxColor: "#f59e0b",
  aimGuideColor: "rgba(226, 232, 240, 0.35)",
  aimGuideLineWidthPx: 1.5,
  aimGuideDashPattern: [4, 4] as number[],
  aimGuideLengthPx: 48,
  groundBuffShadowColor: "rgba(0, 0, 0, 0.35)",
  groundBuffShadowRadiusX: 16,
  groundBuffShadowRadiusY: 5,
  groundBuffHoverHeightPx: 14,
  groundBuffBobAmplitudePx: 4,
  groundBuffBobSpeedRadPerSec: 3.2,
  groundBuffPhaseSpacingRad: 1.4,
  enemyShadowColor: "rgba(0, 0, 0, 0.32)",
  enemyShadowWidthRatio: 0.32,
  enemyShadowRadiusY: 6,
  enemyRunBobAmplitudePx: 4,
  enemyRunRockAmplitudeRad: 0.045,
  enemySwingLungePx: 18,
  enemySwingTiltRad: 0.18,
  enemyHealthBarOffsetY: 10,
  enemyHealthBarHeightPx: 6,
  enemyHealthBarWidthRatio: 0.65,
  enemyHealthBarTrackColor: "#0f172a",
  enemyHealthBarFillColor: "#dc2626",
  enemyHealthBarBorderColor: "#334155",
  damageTextFontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
  damageNormalFontSizePx: 18,
  damageCritFontSizePx: 26,
  damageNormalColor: "#fef9c3",
  damageCritColor: "#facc15",
  damagePlayerColor: "#f87171",
  damageHealColor: "#4ade80",
  damageFireColor: "#fb923c",
  damageImmuneColor: "#cbd5e1",
  damageOutlineColor: "#0f172a",
  damageOutlineWidthPx: 4,
  damageCritPopDurationSec: 0.14,
  damageCritPopPeakScale: 1.38,
  damageFadeStartRatio: 0.65,
} as const;

const WALL_DEPTH_OFFSET_X = 96;
const WALL_DEPTH_OFFSET_Y = 78;
const MERLON_DEPTH_PX = 16;

/** Draws the ground strip from `groundY` down to the bottom of the canvas with subtle 2.5D depth shading. */
export function drawGround(
  ctx: CanvasRenderingContext2D,
  canvasWidthPx: number,
  canvasHeightPx: number,
  groundY: number,
): void {
  const groundHeightPx = canvasHeightPx - groundY;
  const gradient = ctx.createLinearGradient(0, groundY, 0, canvasHeightPx);
  gradient.addColorStop(0, "rgba(100, 116, 139, 0.22)");
  gradient.addColorStop(0.16, SCENE_STYLE_CONFIG.groundColor);
  gradient.addColorStop(1, "#0f172a");

  ctx.fillStyle = SCENE_STYLE_CONFIG.groundColor;
  ctx.fillRect(0, groundY, canvasWidthPx, groundHeightPx);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, groundY, canvasWidthPx, groundHeightPx);

  ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
  ctx.fillRect(0, groundY, canvasWidthPx, 2);
}

/**
 * Draws the semi-3D cobblestone road leading away from the fortress gate, the
 * bevelled stone battlement wall on the left, the recessed arched iron-bound gate,
 * and a subtle danger line showing how close the battering ram is allowed to get.
 */
export function drawFortressWallAndRoad(
  ctx: CanvasRenderingContext2D,
  canvasWidthPx: number,
  groundY: number,
  wallWidthPx: number,
  wallHeightPx: number,
  gateDangerBufferPx: number,
): void {
  const wallTopY = groundY - wallHeightPx;

  // 1. Perspective cobblestone road extending from the fortress gate to the right edge
  const roadBackY = groundY - 14;
  const roadFrontY = groundY + 28;
  const roadStartX = wallWidthPx - 16;
  ctx.save();
  const roadGradient = ctx.createLinearGradient(0, roadBackY, 0, roadFrontY);
  roadGradient.addColorStop(0, "#475569");
  roadGradient.addColorStop(0.55, SCENE_STYLE_CONFIG.roadBaseColor);
  roadGradient.addColorStop(1, "#1e293b");
  ctx.fillStyle = roadGradient;
  ctx.beginPath();
  ctx.moveTo(roadStartX, roadBackY);
  ctx.lineTo(canvasWidthPx, roadBackY - 4);
  ctx.lineTo(canvasWidthPx, roadFrontY + 6);
  ctx.lineTo(roadStartX, roadFrontY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = SCENE_STYLE_CONFIG.roadEdgeColor;
  ctx.fillRect(roadStartX, roadBackY, canvasWidthPx - roadStartX, 2.5);
  ctx.fillRect(roadStartX, roadFrontY - 3, canvasWidthPx - roadStartX, 3.5);

  ctx.fillStyle = SCENE_STYLE_CONFIG.roadStoneColor;
  for (let stoneX = wallWidthPx + 6; stoneX < canvasWidthPx; stoneX += 38) {
    ctx.fillRect(stoneX, roadBackY + 7, 18, 5);
    ctx.fillRect(stoneX + 12, roadBackY + 17, 22, 6);
    ctx.fillRect(stoneX + 4, roadBackY + 29, 26, 7);
  }

  // Soft cast shadow falling from the fortress wall onto the road and ground
  const shadowGradient = ctx.createLinearGradient(
    wallWidthPx,
    groundY,
    wallWidthPx + 95,
    groundY,
  );
  shadowGradient.addColorStop(0, "rgba(2, 6, 23, 0.55)");
  shadowGradient.addColorStop(1, "rgba(2, 6, 23, 0)");
  ctx.fillStyle = shadowGradient;
  ctx.beginPath();
  ctx.moveTo(wallWidthPx - 4, roadBackY);
  ctx.lineTo(wallWidthPx + 95, roadBackY + 4);
  ctx.lineTo(wallWidthPx + 75, roadFrontY + 4);
  ctx.lineTo(wallWidthPx - 4, roadFrontY);
  ctx.closePath();
  ctx.fill();

  // Subtle forbidden-zone line in front of the gate for the battering ram
  const dangerX = wallWidthPx + gateDangerBufferPx;
  ctx.strokeStyle = SCENE_STYLE_CONFIG.gateDangerLineColor;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(dangerX, roadBackY - 4);
  ctx.lineTo(dangerX, roadFrontY + 4);
  ctx.stroke();
  ctx.setLineDash([]);

  // 2. Receding 3D right side face of the fortress wall (facing the road & ram)
  const sideGradient = ctx.createLinearGradient(
    wallWidthPx,
    wallTopY,
    wallWidthPx + WALL_DEPTH_OFFSET_X,
    wallTopY,
  );
  sideGradient.addColorStop(0, "#334155");
  sideGradient.addColorStop(1, "#0f172a");
  ctx.fillStyle = sideGradient;
  ctx.beginPath();
  ctx.moveTo(wallWidthPx, wallTopY - 8);
  ctx.lineTo(
    wallWidthPx + WALL_DEPTH_OFFSET_X,
    wallTopY - 8 - WALL_DEPTH_OFFSET_Y,
  );
  ctx.lineTo(
    wallWidthPx + WALL_DEPTH_OFFSET_X,
    groundY - WALL_DEPTH_OFFSET_Y + 8,
  );
  ctx.lineTo(wallWidthPx, groundY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SCENE_STYLE_CONFIG.wallMortarColor;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const rowHeightPx = 22;
  const blockWidthPx = 44;
  ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
  ctx.lineWidth = 1.2;
  for (let row = 0; row * rowHeightPx < wallHeightPx; row++) {
    const frontY = wallTopY + row * rowHeightPx;
    ctx.beginPath();
    ctx.moveTo(wallWidthPx, frontY);
    ctx.lineTo(wallWidthPx + WALL_DEPTH_OFFSET_X, frontY - WALL_DEPTH_OFFSET_Y);
    ctx.stroke();
  }

  // Helper projecting a point on the side face plane: u in [0, 1] recedes into the distance
  const projectSidePoint = (u: number, localY: number) => ({
    x: wallWidthPx + u * WALL_DEPTH_OFFSET_X,
    y: localY - u * WALL_DEPTH_OFFSET_Y,
  });

  // 2b. Perspective arched iron-bound gate built into the receding side face (facing the battering ram)
  const gateStartU = 0.22;
  const gateEndU = 0.78;
  const gateMidU = (gateStartU + gateEndU) / 2;
  const gateBaseY = groundY + 2;
  const gateArchShoulderY = groundY - 68;
  const gateArchPeakY = groundY - 102;

  const archOuterBottomNear = projectSidePoint(gateStartU - 0.06, gateBaseY + 2);
  const archOuterShoulderNear = projectSidePoint(
    gateStartU - 0.06,
    gateArchShoulderY,
  );
  const archOuterPeak = projectSidePoint(gateMidU, gateArchPeakY - 10);
  const archOuterShoulderFar = projectSidePoint(
    gateEndU + 0.06,
    gateArchShoulderY,
  );
  const archOuterBottomFar = projectSidePoint(gateEndU + 0.06, gateBaseY + 2);

  // Outer carved stone arch surround
  ctx.fillStyle = "#64748b";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(archOuterBottomNear.x, archOuterBottomNear.y);
  ctx.lineTo(archOuterShoulderNear.x, archOuterShoulderNear.y);
  ctx.quadraticCurveTo(
    archOuterPeak.x,
    archOuterPeak.y,
    archOuterShoulderFar.x,
    archOuterShoulderFar.y,
  );
  ctx.lineTo(archOuterBottomFar.x, archOuterBottomFar.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner dark recessed doorway opening
  const doorBottomNear = projectSidePoint(gateStartU, gateBaseY);
  const doorShoulderNear = projectSidePoint(gateStartU, gateArchShoulderY + 2);
  const doorPeak = projectSidePoint(gateMidU, gateArchPeakY);
  const doorShoulderFar = projectSidePoint(gateEndU, gateArchShoulderY + 2);
  const doorBottomFar = projectSidePoint(gateEndU, gateBaseY);

  ctx.fillStyle = "#020617";
  ctx.beginPath();
  ctx.moveTo(doorBottomNear.x, doorBottomNear.y);
  ctx.lineTo(doorShoulderNear.x, doorShoulderNear.y);
  ctx.quadraticCurveTo(
    doorPeak.x,
    doorPeak.y,
    doorShoulderFar.x,
    doorShoulderFar.y,
  );
  ctx.lineTo(doorBottomFar.x, doorBottomFar.y);
  ctx.closePath();
  ctx.fill();

  // Recessed wooden iron-bound double gate slightly inset inside the archway
  const insetStartU = gateStartU + 0.06;
  const insetEndU = gateEndU - 0.02;
  const insetMidU = (insetStartU + insetEndU) / 2;
  const woodBottomNear = projectSidePoint(insetStartU, gateBaseY);
  const woodShoulderNear = projectSidePoint(insetStartU, gateArchShoulderY + 4);
  const woodPeak = projectSidePoint(insetMidU, gateArchPeakY + 4);
  const woodShoulderFar = projectSidePoint(insetEndU, gateArchShoulderY + 4);
  const woodBottomFar = projectSidePoint(insetEndU, gateBaseY);

  ctx.fillStyle = SCENE_STYLE_CONFIG.gateWoodColor;
  ctx.strokeStyle = SCENE_STYLE_CONFIG.gateIronColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(woodBottomNear.x, woodBottomNear.y);
  ctx.lineTo(woodShoulderNear.x, woodShoulderNear.y);
  ctx.quadraticCurveTo(
    woodPeak.x,
    woodPeak.y,
    woodShoulderFar.x,
    woodShoulderFar.y,
  );
  ctx.lineTo(woodBottomFar.x, woodBottomFar.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Perspective vertical planks along the gate
  ctx.lineWidth = 1.6;
  for (let plankStep = 1; plankStep <= 4; plankStep++) {
    const u = insetStartU + ((insetEndU - insetStartU) * plankStep) / 5;
    const topPoint = projectSidePoint(u, gateArchPeakY + 18);
    const bottomPoint = projectSidePoint(u, gateBaseY);
    ctx.beginPath();
    ctx.moveTo(topPoint.x, topPoint.y);
    ctx.lineTo(bottomPoint.x, bottomPoint.y);
    ctx.stroke();
  }

  // Perspective iron crossbars with rivets
  ctx.fillStyle = SCENE_STYLE_CONFIG.gateIronColor;
  for (const barY of [groundY - 52, groundY - 22]) {
    const nearTop = projectSidePoint(insetStartU, barY);
    const farTop = projectSidePoint(insetEndU, barY);
    const farBottom = projectSidePoint(insetEndU, barY + 6);
    const nearBottom = projectSidePoint(insetStartU, barY + 6);
    ctx.beginPath();
    ctx.moveTo(nearTop.x, nearTop.y);
    ctx.lineTo(farTop.x, farTop.y);
    ctx.lineTo(farBottom.x, farBottom.y);
    ctx.lineTo(nearBottom.x, nearBottom.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#94a3b8";
    for (let rivetStep = 1; rivetStep <= 3; rivetStep++) {
      const u = insetStartU + ((insetEndU - insetStartU) * rivetStep) / 4;
      const rivet = projectSidePoint(u, barY + 3);
      ctx.fillRect(rivet.x - 1, rivet.y - 1, 2.5, 2.5);
    }
    ctx.fillStyle = SCENE_STYLE_CONFIG.gateIronColor;
  }

  // Stone threshold step extending from the side gate out onto the cobblestone road
  const stepNear = projectSidePoint(gateStartU - 0.06, gateBaseY + 2);
  const stepFar = projectSidePoint(gateEndU + 0.06, gateBaseY + 2);
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.moveTo(stepNear.x, stepNear.y);
  ctx.lineTo(stepFar.x, stepFar.y);
  ctx.lineTo(stepFar.x + 12, stepFar.y + 6);
  ctx.lineTo(stepNear.x + 12, stepNear.y + 6);
  ctx.closePath();
  ctx.fill();

  // 3. Fortress wall top walkway deck (semi-3D receding surface with flagstones)
  const deckGradient = ctx.createLinearGradient(
    0,
    wallTopY - 8 - WALL_DEPTH_OFFSET_Y,
    0,
    wallTopY - 8,
  );
  deckGradient.addColorStop(0, "#334155");
  deckGradient.addColorStop(0.6, "#64748b");
  deckGradient.addColorStop(1, SCENE_STYLE_CONFIG.wallHighlightColor);
  ctx.fillStyle = deckGradient;
  ctx.beginPath();
  ctx.moveTo(0, wallTopY - 8);
  ctx.lineTo(wallWidthPx, wallTopY - 8);
  ctx.lineTo(
    wallWidthPx + WALL_DEPTH_OFFSET_X,
    wallTopY - 8 - WALL_DEPTH_OFFSET_Y,
  );
  ctx.lineTo(0, wallTopY - 8 - WALL_DEPTH_OFFSET_Y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SCENE_STYLE_CONFIG.wallMortarColor;
  ctx.stroke();

  ctx.strokeStyle = "rgba(30, 41, 59, 0.45)";
  for (let deckX = 36; deckX < wallWidthPx; deckX += 42) {
    ctx.beginPath();
    ctx.moveTo(deckX, wallTopY - 8);
    ctx.lineTo(deckX + WALL_DEPTH_OFFSET_X, wallTopY - 8 - WALL_DEPTH_OFFSET_Y);
    ctx.stroke();
  }

  // 4. Fortress wall front masonry body with subtle horizontal light falloff
  const wallFaceGradient = ctx.createLinearGradient(
    0,
    wallTopY,
    wallWidthPx,
    groundY,
  );
  wallFaceGradient.addColorStop(0, SCENE_STYLE_CONFIG.wallBaseColor);
  wallFaceGradient.addColorStop(1, SCENE_STYLE_CONFIG.wallDarkColor);
  ctx.fillStyle = wallFaceGradient;
  ctx.fillRect(0, wallTopY, wallWidthPx, wallHeightPx + 8);
  ctx.strokeStyle = SCENE_STYLE_CONFIG.wallMortarColor;
  ctx.lineWidth = 1.5;

  for (let row = 0; row * rowHeightPx < wallHeightPx; row++) {
    const y = wallTopY + row * rowHeightPx;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(wallWidthPx, y);
    ctx.stroke();
    const rowOffset = (row % 2) * (blockWidthPx / 2);
    for (let x = rowOffset; x < wallWidthPx; x += blockWidthPx) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, Math.min(groundY, y + rowHeightPx));
      ctx.stroke();
    }
  }

  // Drop shadow directly underneath the parapet overhang + stone corbel brackets
  ctx.fillStyle = "rgba(2, 6, 23, 0.48)";
  ctx.fillRect(0, wallTopY + 2, wallWidthPx, 14);
  for (let corbelX = 14; corbelX < wallWidthPx - 12; corbelX += 34) {
    ctx.fillStyle = "#475569";
    ctx.fillRect(corbelX, wallTopY + 2, 12, 12);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(corbelX + 10, wallTopY + 2, 4, 12);
    ctx.fillStyle = "rgba(2, 6, 23, 0.5)";
    ctx.fillRect(corbelX + 2, wallTopY + 14, 12, 5);
  }

  // Right vertical stone corner edge highlight
  ctx.fillStyle = SCENE_STYLE_CONFIG.wallDarkColor;
  ctx.fillRect(wallWidthPx - 10, wallTopY, 10, wallHeightPx + 8);
  ctx.fillStyle = "rgba(226, 232, 240, 0.2)";
  ctx.fillRect(wallWidthPx - 11, wallTopY, 2, wallHeightPx + 8);

  // 5. Battlement parapet ledge & 3D-extruded merlons along the top
  ctx.fillStyle = SCENE_STYLE_CONFIG.wallHighlightColor;
  ctx.fillRect(0, wallTopY - 8, wallWidthPx + 6, 10);
  ctx.strokeRect(0, wallTopY - 8, wallWidthPx + 6, 10);

  const merlonWidthPx = 28;
  const merlonGapPx = 18;
  const merlonHeightPx = 18;
  for (
    let x = 8;
    x + merlonWidthPx <= wallWidthPx;
    x += merlonWidthPx + merlonGapPx
  ) {
    const merlonTopY = wallTopY - 8 - merlonHeightPx;
    // Right shaded side of merlon
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(x + merlonWidthPx, merlonTopY);
    ctx.lineTo(
      x + merlonWidthPx + MERLON_DEPTH_PX,
      merlonTopY - MERLON_DEPTH_PX,
    );
    ctx.lineTo(
      x + merlonWidthPx + MERLON_DEPTH_PX,
      merlonTopY + merlonHeightPx - MERLON_DEPTH_PX,
    );
    ctx.lineTo(x + merlonWidthPx, merlonTopY + merlonHeightPx);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright top cap of merlon
    ctx.fillStyle = "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(x, merlonTopY);
    ctx.lineTo(x + MERLON_DEPTH_PX, merlonTopY - MERLON_DEPTH_PX);
    ctx.lineTo(
      x + merlonWidthPx + MERLON_DEPTH_PX,
      merlonTopY - MERLON_DEPTH_PX,
    );
    ctx.lineTo(x + merlonWidthPx, merlonTopY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front face of merlon
    ctx.fillStyle = SCENE_STYLE_CONFIG.wallBaseColor;
    ctx.fillRect(x, merlonTopY, merlonWidthPx, merlonHeightPx);
    ctx.strokeRect(x, merlonTopY, merlonWidthPx, merlonHeightPx);
  }

  // 6. Receding merlons along the far right side edge of the wall
  for (const u of [0.22, 0.56]) {
    const baseNear = projectSidePoint(u, wallTopY - 8);
    const baseFar = projectSidePoint(u + 0.2, wallTopY - 8);
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = SCENE_STYLE_CONFIG.wallMortarColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(baseNear.x, baseNear.y);
    ctx.lineTo(baseFar.x, baseFar.y);
    ctx.lineTo(baseFar.x, baseFar.y - merlonHeightPx);
    ctx.lineTo(baseNear.x, baseNear.y - merlonHeightPx);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws debug outlines around a figure's head (red) and body (amber) hitboxes. */
export function drawFigureHitboxes(
  ctx: CanvasRenderingContext2D,
  hitboxes: FigureHitboxes,
): void {
  ctx.save();
  ctx.lineWidth = SCENE_STYLE_CONFIG.hitboxLineWidthPx;
  ctx.strokeStyle = SCENE_STYLE_CONFIG.headHitboxColor;
  ctx.strokeRect(
    hitboxes.head.x,
    hitboxes.head.y,
    hitboxes.head.width,
    hitboxes.head.height,
  );
  ctx.strokeStyle = SCENE_STYLE_CONFIG.bodyHitboxColor;
  ctx.strokeRect(
    hitboxes.body.x,
    hitboxes.body.y,
    hitboxes.body.width,
    hitboxes.body.height,
  );
  ctx.restore();
}

function drawEnemyHealthBar(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  widthPx: number,
): void {
  if (enemy.state === "dead" || enemy.hp >= enemy.maxHp) return;

  const barWidthPx = widthPx * SCENE_STYLE_CONFIG.enemyHealthBarWidthRatio;
  const barX = enemy.x + (widthPx - barWidthPx) / 2;
  const barY = enemy.y - SCENE_STYLE_CONFIG.enemyHealthBarOffsetY;
  const hpRatio = enemy.maxHp > 0 ? Math.max(0, enemy.hp / enemy.maxHp) : 0;

  ctx.save();
  ctx.fillStyle = SCENE_STYLE_CONFIG.enemyHealthBarTrackColor;
  ctx.strokeStyle = SCENE_STYLE_CONFIG.enemyHealthBarBorderColor;
  ctx.lineWidth = 1;
  ctx.fillRect(
    barX,
    barY,
    barWidthPx,
    SCENE_STYLE_CONFIG.enemyHealthBarHeightPx,
  );
  ctx.fillStyle = SCENE_STYLE_CONFIG.enemyHealthBarFillColor;
  ctx.fillRect(
    barX,
    barY,
    barWidthPx * hpRatio,
    SCENE_STYLE_CONFIG.enemyHealthBarHeightPx,
  );
  ctx.strokeRect(
    barX,
    barY,
    barWidthPx,
    SCENE_STYLE_CONFIG.enemyHealthBarHeightPx,
  );
  ctx.restore();
}

function drawBurningFlames(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  widthPx: number,
  heightPx: number,
  elapsedTimeSec: number,
): void {
  const flameCount = 5;
  ctx.save();
  for (let index = 0; index < flameCount; index++) {
    const ratioX = 0.16 + (index / (flameCount - 1)) * 0.68;
    const flicker =
      Math.sin(elapsedTimeSec * 14 + index * 2.1) * 0.25 +
      Math.cos(elapsedTimeSec * 9 - index * 1.4) * 0.15;
    const flameHeightPx = (24 + (index % 2) * 10) * (1 + flicker);
    const flameWidthPx = 12 + (index % 3) * 3;
    const baseX = enemy.x + widthPx * ratioX;
    const baseY = enemy.y + heightPx * (index % 2 === 0 ? 0.34 : 0.62);

    ctx.fillStyle = "rgba(234, 88, 12, 0.9)";
    ctx.beginPath();
    ctx.moveTo(baseX - flameWidthPx / 2, baseY);
    ctx.quadraticCurveTo(
      baseX - flameWidthPx * 0.35,
      baseY - flameHeightPx * 0.7,
      baseX + flicker * 6,
      baseY - flameHeightPx,
    );
    ctx.quadraticCurveTo(
      baseX + flameWidthPx * 0.35,
      baseY - flameHeightPx * 0.7,
      baseX + flameWidthPx / 2,
      baseY,
    );
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(250, 204, 21, 0.9)";
    ctx.beginPath();
    ctx.moveTo(baseX - flameWidthPx * 0.26, baseY);
    ctx.quadraticCurveTo(
      baseX,
      baseY - flameHeightPx * 0.65,
      baseX + flameWidthPx * 0.26,
      baseY,
    );
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws all living enemies with grounded shadows, a subtle running bob/rock
 * driven by `walkPhase`, overhead health bars once damaged, and optional hitboxes.
 */
export function drawEnemies(
  ctx: CanvasRenderingContext2D,
  enemies: readonly Enemy[],
  enemyImages: Record<EnemyType, HTMLImageElement> | undefined,
  groundY: number,
  shouldShowHitboxes: boolean,
  elapsedTimeSec = 0,
): void {
  if (!enemyImages) return;

  for (const enemy of enemies) {
    const image = enemyImages[enemy.type];
    if (!image.complete || image.naturalWidth <= 0) continue;

    const definition = ENEMY_DEFINITIONS[enemy.type];
    const centerX = enemy.x + definition.widthPx / 2;
    const isRamMoving =
      enemy.type === "battering-ram" &&
      enemy.state === "running" &&
      getRamPusherCount(enemies, enemy.id) > 0;
    const isRunning =
      enemy.type === "battering-ram" ? isRamMoving : enemy.state === "running";
    const isPushingRam =
      enemy.state !== "dead" &&
      enemy.pushedRamId !== undefined &&
      enemies.some(
        (candidate) =>
          candidate.id === enemy.pushedRamId &&
          candidate.type === "battering-ram" &&
          candidate.state !== "dead",
      );
    const isDead = enemy.state === "dead";
    const deathProgress = isDead
      ? Math.min(1, enemy.deathElapsedSec / ENEMY_DEATH_DURATION_SEC)
      : 0;
    // Tip backward over the first 45%, then fade smoothly out over the rest
    const fallProgress = Math.min(1, deathProgress / 0.45);
    const easedFall = 1 - (1 - fallProgress) * (1 - fallProgress);
    const deathAlpha =
      deathProgress <= 0.45
        ? 1
        : Math.max(0, 1 - (deathProgress - 0.45) / 0.55);

    const bobY = isRunning
      ? -Math.abs(Math.sin(enemy.walkPhase * Math.PI * 2)) *
        SCENE_STYLE_CONFIG.enemyRunBobAmplitudePx
      : 0;
    const swingProgress =
      enemy.isSwinging && definition.attackDurationSec > 0
        ? enemy.attackElapsedSec / definition.attackDurationSec
        : 0;
    const swingThrust = enemy.isSwinging
      ? Math.sin(swingProgress * Math.PI)
      : 0;
    const swingOffsetX = -swingThrust * SCENE_STYLE_CONFIG.enemySwingLungePx;
    const rockAngleRad = isDead
      ? easedFall * (Math.PI / 2)
      : enemy.isSwinging
        ? -swingThrust * SCENE_STYLE_CONFIG.enemySwingTiltRad
        : isRunning
          ? Math.sin(enemy.walkPhase * Math.PI * 2) *
            SCENE_STYLE_CONFIG.enemyRunRockAmplitudeRad
          : 0;

    ctx.save();
    ctx.globalAlpha = deathAlpha;
    ctx.fillStyle = SCENE_STYLE_CONFIG.enemyShadowColor;
    ctx.beginPath();
    ctx.ellipse(
      centerX + (isHumanoidEnemyType(enemy.type) ? 0 : swingOffsetX * 0.5),
      groundY + 2,
      definition.widthPx *
        SCENE_STYLE_CONFIG.enemyShadowWidthRatio *
        (1 + easedFall * 0.35),
      SCENE_STYLE_CONFIG.enemyShadowRadiusY,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    if (isHumanoidEnemyType(enemy.type)) {
      renderHumanoidEnemy(
        ctx,
        enemy,
        image,
        definition.attackDurationSec,
        isPushingRam,
      );
    } else {
      ctx.save();
      ctx.globalAlpha = deathAlpha;
      const pivotY = enemy.y + definition.heightPx;
      ctx.translate(centerX + swingOffsetX, pivotY + bobY - easedFall * 8);
      if (rockAngleRad !== 0) {
        ctx.rotate(rockAngleRad);
      }
      ctx.drawImage(
        image,
        -definition.widthPx / 2,
        -definition.heightPx,
        definition.widthPx,
        definition.heightPx,
      );
      ctx.restore();
    }

    if (!isDead && enemy.isBurning) {
      drawBurningFlames(
        ctx,
        enemy,
        definition.widthPx,
        definition.heightPx,
        elapsedTimeSec,
      );
    }

    drawEnemyHealthBar(ctx, enemy, definition.widthPx);

    if (shouldShowHitboxes && !isDead) {
      drawFigureHitboxes(ctx, getEnemyHitboxes(enemy, groundY));
    }
  }
}

/** Draws a short dashed line from `origin` along `aimAngleRad` to indicate aiming direction. */
export function drawAimGuide(
  ctx: CanvasRenderingContext2D,
  origin: Point,
  aimAngleRad: number,
): void {
  ctx.save();
  ctx.strokeStyle = SCENE_STYLE_CONFIG.aimGuideColor;
  ctx.lineWidth = SCENE_STYLE_CONFIG.aimGuideLineWidthPx;
  ctx.setLineDash(SCENE_STYLE_CONFIG.aimGuideDashPattern);
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y);
  ctx.lineTo(
    origin.x + Math.cos(aimAngleRad) * SCENE_STYLE_CONFIG.aimGuideLengthPx,
    origin.y + Math.sin(aimAngleRad) * SCENE_STYLE_CONFIG.aimGuideLengthPx,
  );
  ctx.stroke();
  ctx.restore();
}

/** Draws all active arrows, fading stuck arrows out linearly over their remaining lifetime. */
export function drawArrows(
  ctx: CanvasRenderingContext2D,
  arrowImg: HTMLImageElement | undefined,
  arrows: readonly Arrow[],
): void {
  if (!arrowImg || !arrowImg.complete || arrowImg.naturalWidth <= 0) return;

  for (const arrow of arrows) {
    ctx.save();
    if (arrow.isStuck) {
      ctx.globalAlpha = Math.max(
        0,
        1 - arrow.stuckElapsedSec / ARROW_PHYSICS_CONFIG.stuckLifetimeSec,
      );
    }
    ctx.translate(arrow.x, arrow.y);
    ctx.rotate(arrow.angleRad);
    ctx.drawImage(
      arrowImg,
      -STANDARD_ARROW_CONFIG.width,
      -STANDARD_ARROW_CONFIG.height / 2,
      STANDARD_ARROW_CONFIG.width,
      STANDARD_ARROW_CONFIG.height,
    );
    if (arrow.isFireArrow) {
      ctx.fillStyle = "rgba(234, 88, 12, 0.9)";
      ctx.beginPath();
      ctx.ellipse(-4, 0, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(250, 204, 21, 0.95)";
      ctx.beginPath();
      ctx.ellipse(-2, 0, 6.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Draws floating ground buff pickups with a gentle bobbing shadow on the ground plane. */
export function drawGroundBuffs(
  ctx: CanvasRenderingContext2D,
  groundBuffs: readonly GroundBuff[],
  buffImages: Record<BuffType, HTMLImageElement> | undefined,
  groundY: number,
  elapsedTimeSec: number,
): void {
  if (!buffImages || groundBuffs.length === 0) return;

  groundBuffs.forEach((groundBuff, index) => {
    const buffImage = buffImages[groundBuff.type];
    if (!buffImage.complete || buffImage.naturalWidth <= 0) return;

    const iconSizePx = BUFF_DEFINITIONS[groundBuff.type].iconSizePx;
    const bobOffsetPx =
      Math.sin(
        elapsedTimeSec * SCENE_STYLE_CONFIG.groundBuffBobSpeedRadPerSec +
          index * SCENE_STYLE_CONFIG.groundBuffPhaseSpacingRad,
      ) * SCENE_STYLE_CONFIG.groundBuffBobAmplitudePx;

    ctx.save();
    ctx.fillStyle = SCENE_STYLE_CONFIG.groundBuffShadowColor;
    ctx.beginPath();
    ctx.ellipse(
      groundBuff.x,
      groundY + 2,
      SCENE_STYLE_CONFIG.groundBuffShadowRadiusX - bobOffsetPx * 0.4,
      SCENE_STYLE_CONFIG.groundBuffShadowRadiusY,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    const drawX = groundBuff.x - iconSizePx / 2;
    const drawY =
      groundY -
      iconSizePx -
      SCENE_STYLE_CONFIG.groundBuffHoverHeightPx +
      bobOffsetPx;
    ctx.drawImage(buffImage, drawX, drawY, iconSizePx, iconSizePx);
    ctx.restore();
  });
}

/**
 * Draws WoW-style floating combat damage numbers above enemies.
 * Normal hits render in warm ivory; headshots render larger in gold with a brief pop-in scale.
 */
export function drawDamageNumbers(
  ctx: CanvasRenderingContext2D,
  damageNumbers: readonly DamageNumber[],
): void {
  if (damageNumbers.length === 0) return;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  for (const entry of damageNumbers) {
    const progress =
      entry.lifetimeSec > 0 ? entry.elapsedSec / entry.lifetimeSec : 1;
    const fadeStart = SCENE_STYLE_CONFIG.damageFadeStartRatio;
    const alpha =
      progress <= fadeStart
        ? 1
        : Math.max(0, 1 - (progress - fadeStart) / (1 - fadeStart));

    let scale = 1;
    if (
      entry.isCrit &&
      entry.elapsedSec < SCENE_STYLE_CONFIG.damageCritPopDurationSec
    ) {
      const popProgress =
        entry.elapsedSec / SCENE_STYLE_CONFIG.damageCritPopDurationSec;
      scale =
        SCENE_STYLE_CONFIG.damageCritPopPeakScale -
        (SCENE_STYLE_CONFIG.damageCritPopPeakScale - 1) * popProgress;
    }

    const fontSizePx = entry.isImmune
      ? 14
      : entry.isCrit
        ? SCENE_STYLE_CONFIG.damageCritFontSizePx
        : SCENE_STYLE_CONFIG.damageNormalFontSizePx;
    const text =
      entry.textOverride ??
      (entry.isImmune
        ? "IMMUNE"
        : entry.isHeal
          ? `+${entry.value}`
          : String(entry.value));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(entry.x, entry.y);
    ctx.scale(scale, scale);
    ctx.font = `800 ${fontSizePx}px ${SCENE_STYLE_CONFIG.damageTextFontFamily}`;
    ctx.strokeStyle = SCENE_STYLE_CONFIG.damageOutlineColor;
    ctx.lineWidth = SCENE_STYLE_CONFIG.damageOutlineWidthPx;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = entry.isImmune
      ? SCENE_STYLE_CONFIG.damageImmuneColor
      : entry.isHeal
        ? SCENE_STYLE_CONFIG.damageHealColor
        : entry.isPlayerDamage
          ? SCENE_STYLE_CONFIG.damagePlayerColor
          : entry.isFire
            ? SCENE_STYLE_CONFIG.damageFireColor
            : entry.isCrit
              ? SCENE_STYLE_CONFIG.damageCritColor
              : SCENE_STYLE_CONFIG.damageNormalColor;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

/** Draws airborne blood droplets (stretched along velocity) and flattened ground stains. */
export function drawBloodParticles(
  ctx: CanvasRenderingContext2D,
  particles: readonly BloodParticle[],
): void {
  if (particles.length === 0) return;

  ctx.save();
  for (const particle of particles) {
    const progress =
      particle.lifetimeSec > 0 ? particle.elapsedSec / particle.lifetimeSec : 1;
    const fadeStart = SCENE_STYLE_CONFIG.damageFadeStartRatio;
    const alpha =
      progress <= fadeStart
        ? 1
        : Math.max(0, 1 - (progress - fadeStart) / (1 - fadeStart));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();

    if (particle.isGrounded) {
      ctx.ellipse(
        particle.x,
        particle.y,
        particle.radiusPx * 1.8,
        particle.radiusPx * 0.55,
        0,
        0,
        Math.PI * 2,
      );
    } else {
      const speed = Math.hypot(particle.velocityX, particle.velocityY);
      const stretch = Math.min(2.2, 1 + speed / 260);
      const angleRad = Math.atan2(particle.velocityY, particle.velocityX);
      ctx.translate(particle.x, particle.y);
      ctx.rotate(angleRad);
      ctx.ellipse(
        0,
        0,
        particle.radiusPx * stretch,
        particle.radiusPx * 0.75,
        0,
        0,
        Math.PI * 2,
      );
    }

    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
