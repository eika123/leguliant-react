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
import {
  RAMPART_PERSPECTIVE_CONFIG,
  getRampartGateTargetX,
  projectGateFacePoint,
  projectRampartDepth,
} from "./rampart-perspective";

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

const BUTTRESS_DEPTHS = [0.38, 0.68] as const;
const TORCH_DEPTHS = [0.16, 0.48, 0.8] as const;
const MERLON_DEPTH_SPANS: readonly [number, number][] = [
  [0.02, 0.1],
  [0.14, 0.22],
  [0.26, 0.34],
  [0.39, 0.47],
  [0.52, 0.6],
  [0.65, 0.73],
  [0.78, 0.86],
  [0.9, 0.97],
];

/** Draws a gently fluttering elven banner hanging vertically from a stone parapet or tower. */
function drawElvenBanner(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  widthPx: number,
  heightPx: number,
  elapsedTimeSec: number,
  phaseOffsetRad: number,
): void {
  const swayPx =
    Math.sin(elapsedTimeSec * 2.2 + phaseOffsetRad) * (widthPx * 0.28);

  ctx.save();
  ctx.fillStyle = "#475569";
  ctx.fillRect(anchorX - 1, anchorY - heightPx * 0.35, 2, heightPx * 0.42);

  ctx.fillStyle = "#166534";
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = Math.max(1, widthPx * 0.08);
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(anchorX + widthPx, anchorY);
  ctx.quadraticCurveTo(
    anchorX + widthPx + swayPx * 0.6,
    anchorY + heightPx * 0.5,
    anchorX + widthPx + swayPx,
    anchorY + heightPx,
  );
  ctx.lineTo(anchorX + widthPx * 0.5 + swayPx * 0.85, anchorY + heightPx * 0.82);
  ctx.lineTo(anchorX + swayPx, anchorY + heightPx);
  ctx.quadraticCurveTo(
    anchorX + swayPx * 0.6,
    anchorY + heightPx * 0.5,
    anchorX,
    anchorY,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Draws a warm flickering brazier torch mounted on the rampart walkway. */
function drawWallTorch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  elapsedTimeSec: number,
  phaseOffsetRad: number,
): void {
  const flicker =
    0.85 + 0.15 * Math.sin(elapsedTimeSec * 11 + phaseOffsetRad);
  const flameHeightPx = 18 * scale * flicker;
  const bowlWidthPx = 11 * scale;

  ctx.save();
  const glowRadiusPx = 38 * scale * flicker;
  const glow = ctx.createRadialGradient(
    x,
    y - flameHeightPx * 0.6,
    1,
    x,
    y - flameHeightPx * 0.6,
    glowRadiusPx,
  );
  glow.addColorStop(0, "rgba(251, 146, 60, 0.42)");
  glow.addColorStop(1, "rgba(251, 146, 60, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - flameHeightPx * 0.6, glowRadiusPx, 0, Math.PI * 2);
  ctx.fill();

  // Iron brazier stand & bowl
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x - 1.5 * scale, y - 6 * scale, 3 * scale, 10 * scale);
  ctx.beginPath();
  ctx.moveTo(x - bowlWidthPx * 0.55, y - 10 * scale);
  ctx.lineTo(x + bowlWidthPx * 0.55, y - 10 * scale);
  ctx.lineTo(x + bowlWidthPx * 0.35, y - 5 * scale);
  ctx.lineTo(x - bowlWidthPx * 0.35, y - 5 * scale);
  ctx.closePath();
  ctx.fill();

  // Flame plume
  ctx.fillStyle = "#ea580c";
  ctx.beginPath();
  ctx.moveTo(x - bowlWidthPx * 0.4, y - 10 * scale);
  ctx.quadraticCurveTo(
    x,
    y - 10 * scale - flameHeightPx * 1.25,
    x + bowlWidthPx * 0.4,
    y - 10 * scale,
  );
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.moveTo(x - bowlWidthPx * 0.2, y - 10 * scale);
  ctx.quadraticCurveTo(
    x,
    y - 10 * scale - flameHeightPx * 0.72,
    x + bowlWidthPx * 0.2,
    y - 10 * scale,
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the twilight sky, distant mountain ridge, receding 2.5D battlefield ground,
 * and perspective cobblestone siege road approaching the foreground fortress gate.
 */
export function drawRampartBackdrop(
  ctx: CanvasRenderingContext2D,
  canvasWidthPx: number,
  canvasHeightPx: number,
  groundY: number,
): void {
  const { horizonY } = RAMPART_PERSPECTIVE_CONFIG;

  ctx.save();
  // 1. Twilight sky gradient anchoring the distant vanishing point
  const skyGradient = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGradient.addColorStop(0, "#0b1120");
  skyGradient.addColorStop(0.6, "#1e293b");
  skyGradient.addColorStop(1, "#3b4252");
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, canvasWidthPx, horizonY + 8);

  // Subtle amber-slate dusk glow on the right horizon
  const duskGlow = ctx.createRadialGradient(
    canvasWidthPx * 0.72,
    horizonY,
    20,
    canvasWidthPx * 0.72,
    horizonY,
    canvasWidthPx * 0.52,
  );
  duskGlow.addColorStop(0, "rgba(180, 120, 82, 0.22)");
  duskGlow.addColorStop(1, "rgba(180, 120, 82, 0)");
  ctx.fillStyle = duskGlow;
  ctx.fillRect(0, 0, canvasWidthPx, horizonY + 8);

  // 2. Layered misty mountain silhouettes along the horizon
  ctx.fillStyle = "#172033";
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(140, horizonY - 58);
  ctx.lineTo(290, horizonY - 22);
  ctx.lineTo(440, horizonY - 76);
  ctx.lineTo(610, horizonY - 34);
  ctx.lineTo(790, horizonY - 88);
  ctx.lineTo(980, horizonY - 40);
  ctx.lineTo(1160, horizonY - 72);
  ctx.lineTo(canvasWidthPx, horizonY - 28);
  ctx.lineTo(canvasWidthPx, horizonY + 6);
  ctx.lineTo(0, horizonY + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#1f2a3c";
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 2);
  ctx.lineTo(210, horizonY - 30);
  ctx.lineTo(390, horizonY - 12);
  ctx.lineTo(540, horizonY - 44);
  ctx.lineTo(720, horizonY - 18);
  ctx.lineTo(920, horizonY - 52);
  ctx.lineTo(1110, horizonY - 16);
  ctx.lineTo(canvasWidthPx, horizonY - 34);
  ctx.lineTo(canvasWidthPx, horizonY + 8);
  ctx.lineTo(0, horizonY + 8);
  ctx.closePath();
  ctx.fill();

  // 3. Sweeping 2.5D battlefield ground from horizon down to the bottom edge
  const fieldGradient = ctx.createLinearGradient(0, horizonY, 0, canvasHeightPx);
  fieldGradient.addColorStop(0, "#243129");
  fieldGradient.addColorStop(0.55, SCENE_STYLE_CONFIG.groundColor);
  fieldGradient.addColorStop(1, "#0f172a");
  ctx.fillStyle = fieldGradient;
  ctx.fillRect(0, horizonY, canvasWidthPx, canvasHeightPx - horizonY);

  // Subtle horizon atmospheric mist seam
  const mistGradient = ctx.createLinearGradient(
    0,
    horizonY - 14,
    0,
    horizonY + 28,
  );
  mistGradient.addColorStop(0, "rgba(148, 163, 184, 0)");
  mistGradient.addColorStop(0.5, "rgba(148, 163, 184, 0.14)");
  mistGradient.addColorStop(1, "rgba(148, 163, 184, 0)");
  ctx.fillStyle = mistGradient;
  ctx.fillRect(0, horizonY - 14, canvasWidthPx, 42);

  // 4. Gently receding cobblestone siege road pulled deeper into the battlefield
  const nearGate = projectRampartDepth(0.06, groundY);
  const farGate = projectRampartDepth(0.32, groundY);
  const roadFarStartY = farGate.baseY - 10;
  const roadNearStartY = nearGate.baseY + 2;
  const roadFarEndY = groundY - 38;
  const roadNearEndY = groundY + 4;
  const roadGradient = ctx.createLinearGradient(
    0,
    Math.min(roadFarStartY, roadFarEndY),
    0,
    Math.max(roadNearStartY, roadNearEndY),
  );
  roadGradient.addColorStop(0, "#3f3a34");
  roadGradient.addColorStop(0.55, SCENE_STYLE_CONFIG.roadBaseColor);
  roadGradient.addColorStop(1, "#27231e");

  ctx.fillStyle = roadGradient;
  ctx.beginPath();
  ctx.moveTo(farGate.outerEdgeX - 6, roadFarStartY);
  ctx.quadraticCurveTo(
    (farGate.outerEdgeX + canvasWidthPx) * 0.45,
    roadFarStartY + 12,
    canvasWidthPx,
    roadFarEndY,
  );
  ctx.lineTo(canvasWidthPx, roadNearEndY);
  ctx.quadraticCurveTo(
    (nearGate.outerEdgeX + canvasWidthPx) * 0.48,
    roadNearStartY - 8,
    nearGate.outerEdgeX - 6,
    roadNearStartY,
  );
  ctx.closePath();
  ctx.fill();

  // Subtle recessed road curbs
  ctx.strokeStyle = "rgba(30, 27, 24, 0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(farGate.outerEdgeX - 6, roadFarStartY);
  ctx.quadraticCurveTo(
    (farGate.outerEdgeX + canvasWidthPx) * 0.45,
    roadFarStartY + 12,
    canvasWidthPx,
    roadFarEndY,
  );
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(nearGate.outerEdgeX - 6, roadNearStartY);
  ctx.quadraticCurveTo(
    (nearGate.outerEdgeX + canvasWidthPx) * 0.48,
    roadNearStartY - 8,
    canvasWidthPx,
    roadNearEndY,
  );
  ctx.stroke();

  // Smaller, perspective-spaced flagstones along the deeper road curve
  ctx.fillStyle = SCENE_STYLE_CONFIG.roadStoneColor;
  const roadStartX = nearGate.outerEdgeX + 26;
  for (let stoneX = roadStartX; stoneX < canvasWidthPx; stoneX += 52) {
    const progress = (stoneX - roadStartX) / (canvasWidthPx - roadStartX);
    const farY = roadFarStartY + (roadFarEndY - roadFarStartY) * progress;
    const nearY = roadNearStartY + (roadNearEndY - roadNearStartY) * progress;
    const midY = (farY + nearY) / 2;
    ctx.fillRect(stoneX, farY + 6, 16, 4);
    ctx.fillRect(stoneX + 18, midY - 2, 18, 4.5);
    ctx.fillRect(stoneX + 6, nearY - 9, 20, 5);
  }
  ctx.restore();
}

/** Draws the bent rear curtain wall curving backward from the bastion tower toward the left horizon. */
function drawBentRearWall(
  ctx: CanvasRenderingContext2D,
  groundY: number,
  elapsedTimeSec: number,
): void {
  const bastion = projectRampartDepth(1, groundY);
  const { backBendEndX, backBendEndY } = RAMPART_PERSPECTIVE_CONFIG;
  const startTopX = bastion.innerEdgeX + 8;
  const startTopY = bastion.deckY + 6;
  const startBaseY = bastion.baseY + 4;
  const endWallHeightPx = 56;
  const endTopY = backBendEndY - endWallHeightPx;

  ctx.save();
  const rearWallGradient = ctx.createLinearGradient(
    startTopX,
    startTopY,
    backBendEndX,
    endTopY,
  );
  rearWallGradient.addColorStop(0, "#334155");
  rearWallGradient.addColorStop(1, "#1e293b");
  ctx.fillStyle = rearWallGradient;
  ctx.beginPath();
  ctx.moveTo(startTopX, startTopY);
  ctx.lineTo(backBendEndX, endTopY);
  ctx.lineTo(backBendEndX, backBendEndY);
  ctx.lineTo(startTopX, startBaseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Horizontal receding masonry hints along the rear bend wall
  ctx.strokeStyle = "rgba(15, 23, 42, 0.45)";
  ctx.lineWidth = 1;
  for (let row = 1; row <= 4; row++) {
    const t = row / 5;
    ctx.beginPath();
    ctx.moveTo(startTopX, startTopY + (startBaseY - startTopY) * t);
    ctx.lineTo(backBendEndX, endTopY + (backBendEndY - endTopY) * t);
    ctx.stroke();
  }

  // Miniature merlons & distant archer silhouettes lining the far curved ridge
  const segmentCount = 12;
  for (let i = 0; i < segmentCount; i++) {
    const u0 = i / segmentCount;
    const u1 = (i + 0.56) / segmentCount;
    const x0 = startTopX + (backBendEndX - startTopX) * u0;
    const y0 = startTopY + (endTopY - startTopY) * u0;
    const x1 = startTopX + (backBendEndX - startTopX) * u1;
    const y1 = startTopY + (endTopY - startTopY) * u1;
    const heightPx = 7 + (1 - u0) * 5;

    if (i % 2 === 1 && i < segmentCount - 2) {
      // Distant silhouetted elf defender standing between merlons
      const defenderX = (x0 + x1) / 2;
      const defenderY = (y0 + y1) / 2;
      const defenderScale = 0.75 + (1 - u0) * 0.4;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(
        defenderX - 2 * defenderScale,
        defenderY - 12 * defenderScale,
        4 * defenderScale,
        12 * defenderScale,
      );
      ctx.beginPath();
      ctx.arc(
        defenderX,
        defenderY - 14 * defenderScale,
        2.5 * defenderScale,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1, y1 - heightPx);
    ctx.lineTo(x0, y0 - heightPx);
    ctx.closePath();
    ctx.fill();
  }

  // Distant fluttering elven banners along the bend
  drawElvenBanner(ctx, startTopX - 95, startTopY + 14, 9, 24, elapsedTimeSec, 0.7);
  drawElvenBanner(ctx, startTopX - 210, startTopY + 26, 7, 19, elapsedTimeSec, 1.9);
  ctx.restore();
}

/** Draws the tall stone bastion watchtower anchoring the bend at `depthT = 1`. */
function drawBastionTower(
  ctx: CanvasRenderingContext2D,
  groundY: number,
  elapsedTimeSec: number,
): void {
  const bastion = projectRampartDepth(1, groundY);
  const towerWidthPx = 86;
  const towerLeftX = bastion.innerEdgeX - 18;
  const towerTopY = bastion.deckY - 46;
  const towerBottomY = bastion.baseY + 6;

  ctx.save();
  // Cylindrical shaded stone tower shaft
  const towerGradient = ctx.createLinearGradient(
    towerLeftX,
    towerTopY,
    towerLeftX + towerWidthPx,
    towerTopY,
  );
  towerGradient.addColorStop(0, "#64748b");
  towerGradient.addColorStop(0.55, "#475569");
  towerGradient.addColorStop(1, "#1e293b");
  ctx.fillStyle = towerGradient;
  ctx.fillRect(towerLeftX, towerTopY, towerWidthPx, towerBottomY - towerTopY);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(towerLeftX, towerTopY, towerWidthPx, towerBottomY - towerTopY);

  // Masonry bands & dark arrow slits
  ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
  for (let bandY = towerTopY + 18; bandY < towerBottomY; bandY += 18) {
    ctx.beginPath();
    ctx.moveTo(towerLeftX, bandY);
    ctx.lineTo(towerLeftX + towerWidthPx, bandY);
    ctx.stroke();
  }
  ctx.fillStyle = "#020617";
  for (const slitOffsetX of [22, 46, 66]) {
    ctx.fillRect(towerLeftX + slitOffsetX, towerTopY + 34, 4, 18);
  }

  // Flared stone crown / battlements
  const crownLeftX = towerLeftX - 7;
  const crownWidthPx = towerWidthPx + 14;
  ctx.fillStyle = "#64748b";
  ctx.fillRect(crownLeftX, towerTopY - 12, crownWidthPx, 14);
  ctx.strokeRect(crownLeftX, towerTopY - 12, crownWidthPx, 14);

  for (let mx = crownLeftX; mx + 12 <= crownLeftX + crownWidthPx; mx += 22) {
    ctx.fillStyle = "#475569";
    ctx.fillRect(mx, towerTopY - 24, 13, 12);
    ctx.strokeRect(mx, towerTopY - 24, 13, 12);
  }

  // Tall fluttering banner atop the bastion
  drawElvenBanner(
    ctx,
    towerLeftX + towerWidthPx * 0.55,
    towerTopY - 48,
    13,
    34,
    elapsedTimeSec,
    0,
  );
  ctx.restore();
}

/** Draws the long outer right-facing curtain wall, buttresses, cast shadow, and front-facing gate. */
function drawMainCurtainWallAndGate(
  ctx: CanvasRenderingContext2D,
  groundY: number,
  gateDangerBufferPx: number,
  elapsedTimeSec: number,
): void {
  const near = projectRampartDepth(0, groundY);
  const far = projectRampartDepth(1, groundY);

  ctx.save();
  // Soft cast shadow from the curtain wall onto the siege road
  ctx.fillStyle = "rgba(2, 6, 23, 0.45)";
  ctx.beginPath();
  ctx.moveTo(near.outerEdgeX, near.baseY + 2);
  ctx.lineTo(far.outerEdgeX, far.baseY + 2);
  ctx.lineTo(far.outerEdgeX + 42, far.baseY + 8);
  ctx.lineTo(near.outerEdgeX + 105, near.baseY + 12);
  ctx.closePath();
  ctx.fill();

  // Forbidden breach line in front of the arched wooden gate
  const dangerX = getRampartGateTargetX(groundY) + gateDangerBufferPx;
  ctx.strokeStyle = SCENE_STYLE_CONFIG.gateDangerLineColor;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(dangerX, far.baseY + 2);
  ctx.lineTo(dangerX, near.baseY + 22);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer right-facing curtain wall polygon
  const outerWallGradient = ctx.createLinearGradient(
    near.outerEdgeX,
    near.deckY,
    far.outerEdgeX,
    far.deckY,
  );
  outerWallGradient.addColorStop(0, "#475569");
  outerWallGradient.addColorStop(0.55, "#334155");
  outerWallGradient.addColorStop(1, "#1e293b");
  ctx.fillStyle = outerWallGradient;
  ctx.beginPath();
  ctx.moveTo(near.outerEdgeX, near.deckY);
  ctx.lineTo(far.outerEdgeX, far.deckY);
  ctx.lineTo(far.outerEdgeX, far.baseY + 4);
  ctx.lineTo(near.outerEdgeX, near.baseY + 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SCENE_STYLE_CONFIG.wallMortarColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Projective masonry horizontal courses converging toward the vanishing point
  ctx.strokeStyle = "rgba(15, 23, 42, 0.62)";
  ctx.lineWidth = 1.1;
  const masonryRowCount = 9;
  for (let row = 1; row < masonryRowCount; row++) {
    const heightRatio = row / masonryRowCount;
    const pNear = projectGateFacePoint(0, heightRatio, groundY);
    const pFar = projectGateFacePoint(1, heightRatio, groundY);
    ctx.beginPath();
    ctx.moveTo(pNear.x, pNear.y);
    ctx.lineTo(pFar.x, pFar.y);
    ctx.stroke();
  }

  // Vertical stone seams spaced equally in physical Z (automatically tightening with distance)
  const blockCount = 12;
  for (let i = 1; i < blockCount; i++) {
    const depthT = i / blockCount;
    const topP = projectGateFacePoint(depthT, 1, groundY);
    const baseP = projectGateFacePoint(depthT, 0, groundY);
    ctx.beginPath();
    ctx.moveTo(topP.x, topP.y);
    ctx.lineTo(baseP.x, baseP.y);
    ctx.stroke();
  }

  // Projecting stone buttresses along the receding curtain wall
  for (const depthT of BUTTRESS_DEPTHS) {
    const leftTop = projectGateFacePoint(depthT - 0.02, 0.88, groundY);
    const rightTop = projectGateFacePoint(depthT + 0.025, 0.88, groundY);
    const rightBase = projectGateFacePoint(depthT + 0.025, 0, groundY);
    const leftBase = projectGateFacePoint(depthT - 0.02, 0, groundY);
    const flarePx = 12 * projectRampartDepth(depthT, groundY).scale;

    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(leftTop.x, leftTop.y);
    ctx.lineTo(rightTop.x, rightTop.y);
    ctx.lineTo(rightBase.x + flarePx, rightBase.y + 4);
    ctx.lineTo(leftBase.x + flarePx, leftBase.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.stroke();

    drawElvenBanner(
      ctx,
      (leftTop.x + rightTop.x) / 2,
      leftTop.y + 6,
      12 * projectRampartDepth(depthT, groundY).scale,
      36 * projectRampartDepth(depthT, groundY).scale,
      elapsedTimeSec,
      depthT * 5,
    );
  }

  // Front-facing arched iron-bound gate built directly into the near curtain wall
  const { gateStartT, gateEndT } = RAMPART_PERSPECTIVE_CONFIG;
  const gateMidT = (gateStartT + gateEndT) / 2;
  const shoulderRatio = 0.42;
  const peakRatio = 0.62;

  const archBottomNear = projectGateFacePoint(gateStartT - 0.02, 0, groundY);
  const archShoulderNear = projectGateFacePoint(
    gateStartT - 0.02,
    shoulderRatio,
    groundY,
  );
  const archPeak = projectGateFacePoint(gateMidT, peakRatio + 0.05, groundY);
  const archShoulderFar = projectGateFacePoint(
    gateEndT + 0.02,
    shoulderRatio,
    groundY,
  );
  const archBottomFar = projectGateFacePoint(gateEndT + 0.02, 0, groundY);

  // Outer carved stone arch surround
  ctx.fillStyle = "#64748b";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(archBottomNear.x, archBottomNear.y + 3);
  ctx.lineTo(archShoulderNear.x, archShoulderNear.y);
  ctx.quadraticCurveTo(
    archPeak.x,
    archPeak.y,
    archShoulderFar.x,
    archShoulderFar.y,
  );
  ctx.lineTo(archBottomFar.x, archBottomFar.y + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner dark recessed tunnel opening
  const doorBottomNear = projectGateFacePoint(gateStartT, 0, groundY);
  const doorShoulderNear = projectGateFacePoint(
    gateStartT,
    shoulderRatio,
    groundY,
  );
  const doorPeak = projectGateFacePoint(gateMidT, peakRatio, groundY);
  const doorShoulderFar = projectGateFacePoint(
    gateEndT,
    shoulderRatio,
    groundY,
  );
  const doorBottomFar = projectGateFacePoint(gateEndT, 0, groundY);

  ctx.fillStyle = "#020617";
  ctx.beginPath();
  ctx.moveTo(doorBottomNear.x, doorBottomNear.y + 2);
  ctx.lineTo(doorShoulderNear.x, doorShoulderNear.y);
  ctx.quadraticCurveTo(
    doorPeak.x,
    doorPeak.y,
    doorShoulderFar.x,
    doorShoulderFar.y,
  );
  ctx.lineTo(doorBottomFar.x, doorBottomFar.y + 2);
  ctx.closePath();
  ctx.fill();

  // Recessed wooden double gate doors inset inside the archway
  const insetStartT = gateStartT + 0.025;
  const insetEndT = gateEndT - 0.008;
  const insetMidT = (insetStartT + insetEndT) / 2;
  const woodBottomNear = projectGateFacePoint(insetStartT, 0, groundY);
  const woodShoulderNear = projectGateFacePoint(
    insetStartT,
    shoulderRatio - 0.02,
    groundY,
  );
  const woodPeak = projectGateFacePoint(insetMidT, peakRatio - 0.03, groundY);
  const woodShoulderFar = projectGateFacePoint(
    insetEndT,
    shoulderRatio - 0.02,
    groundY,
  );
  const woodBottomFar = projectGateFacePoint(insetEndT, 0, groundY);

  ctx.fillStyle = SCENE_STYLE_CONFIG.gateWoodColor;
  ctx.strokeStyle = SCENE_STYLE_CONFIG.gateIronColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(woodBottomNear.x, woodBottomNear.y + 2);
  ctx.lineTo(woodShoulderNear.x, woodShoulderNear.y);
  ctx.quadraticCurveTo(
    woodPeak.x,
    woodPeak.y,
    woodShoulderFar.x,
    woodShoulderFar.y,
  );
  ctx.lineTo(woodBottomFar.x, woodBottomFar.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Perspective vertical timber planks
  ctx.lineWidth = 1.6;
  for (let plankStep = 1; plankStep <= 4; plankStep++) {
    const t = insetStartT + ((insetEndT - insetStartT) * plankStep) / 5;
    const topP = projectGateFacePoint(t, peakRatio - 0.14, groundY);
    const botP = projectGateFacePoint(t, 0, groundY);
    ctx.beginPath();
    ctx.moveTo(topP.x, topP.y);
    ctx.lineTo(botP.x, botP.y + 2);
    ctx.stroke();
  }

  // Perspective riveted iron crossbars
  ctx.fillStyle = SCENE_STYLE_CONFIG.gateIronColor;
  for (const barRatio of [0.14, 0.31]) {
    const nearTop = projectGateFacePoint(insetStartT, barRatio + 0.03, groundY);
    const farTop = projectGateFacePoint(insetEndT, barRatio + 0.03, groundY);
    const farBot = projectGateFacePoint(insetEndT, barRatio, groundY);
    const nearBot = projectGateFacePoint(insetStartT, barRatio, groundY);
    ctx.beginPath();
    ctx.moveTo(nearTop.x, nearTop.y);
    ctx.lineTo(farTop.x, farTop.y);
    ctx.lineTo(farBot.x, farBot.y);
    ctx.lineTo(nearBot.x, nearBot.y);
    ctx.closePath();
    ctx.fill();
  }

  // Stone threshold step extending from the gate out onto the road
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.moveTo(archBottomNear.x, archBottomNear.y + 2);
  ctx.lineTo(archBottomFar.x, archBottomFar.y + 2);
  ctx.lineTo(archBottomFar.x + 14, archBottomFar.y + 8);
  ctx.lineTo(archBottomNear.x + 16, archBottomNear.y + 10);
  ctx.closePath();
  ctx.fill();

  // Broad, blunt foreground wing wall sweeping off the bottom-left edge of the screen
  const wingEndX = -60;
  const wingControlX = near.outerEdgeX * 0.55;
  const frontBendTopY = near.deckY + 8;
  const frontBendBaseY = near.baseY + 26;
  const wingGradient = ctx.createLinearGradient(
    near.outerEdgeX,
    near.deckY,
    wingEndX,
    frontBendTopY,
  );
  wingGradient.addColorStop(0, "#475569");
  wingGradient.addColorStop(0.55, "#334155");
  wingGradient.addColorStop(1, "#1e293b");
  ctx.fillStyle = wingGradient;
  ctx.beginPath();
  ctx.moveTo(wingEndX, frontBendTopY);
  ctx.quadraticCurveTo(
    wingControlX,
    near.deckY + 2,
    near.outerEdgeX,
    near.deckY,
  );
  ctx.lineTo(near.outerEdgeX, near.baseY + 4);
  ctx.quadraticCurveTo(
    wingControlX,
    near.baseY + 10,
    wingEndX,
    frontBendBaseY,
  );
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Masonry courses sweeping gently along the blunt wing wall off-screen
  ctx.strokeStyle = "rgba(15, 23, 42, 0.58)";
  ctx.lineWidth = 1.25;
  const wingRows = 8;
  for (let row = 1; row < wingRows; row++) {
    const t = row / wingRows;
    const rightY = near.deckY + (near.baseY + 4 - near.deckY) * t;
    const controlY =
      near.deckY + 2 + (near.baseY + 10 - (near.deckY + 2)) * t;
    const leftY = frontBendTopY + (frontBendBaseY - frontBendTopY) * t;
    ctx.beginPath();
    ctx.moveTo(wingEndX, leftY);
    ctx.quadraticCurveTo(wingControlX, controlY, near.outerEdgeX, rightY);
    ctx.stroke();
  }

  // Sunlit stone corner quoins anchoring the blunt bend between the wing wall and curtain wall
  ctx.fillStyle = "#64748b";
  ctx.fillRect(near.outerEdgeX - 8, near.deckY, 8, near.baseY + 4 - near.deckY);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.6)";
  for (let quoinY = near.deckY + 18; quoinY < near.baseY; quoinY += 22) {
    ctx.beginPath();
    ctx.moveTo(near.outerEdgeX - 8, quoinY);
    ctx.lineTo(near.outerEdgeX, quoinY);
    ctx.stroke();
  }

  // Foreground coping cap along the top rim of the curved wing wall
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(wingEndX, frontBendTopY);
  ctx.quadraticCurveTo(
    wingControlX,
    near.deckY + 2,
    near.outerEdgeX,
    near.deckY,
  );
  ctx.stroke();
  ctx.restore();
}

/** Draws the receding stone walkway deck, inner parapet ledge, and flickering wall torches. */
function drawWalkwayDeckAndTorches(
  ctx: CanvasRenderingContext2D,
  groundY: number,
  elapsedTimeSec: number,
): void {
  const near = projectRampartDepth(0, groundY);
  const far = projectRampartDepth(1, groundY);

  ctx.save();
  const deckGradient = ctx.createLinearGradient(
    near.innerEdgeX,
    near.deckY,
    far.outerEdgeX,
    far.deckY,
  );
  deckGradient.addColorStop(0, "#64748b");
  deckGradient.addColorStop(0.55, "#475569");
  deckGradient.addColorStop(1, "#334155");
  ctx.fillStyle = deckGradient;
  ctx.beginPath();
  ctx.moveTo(near.innerEdgeX, near.deckY);
  ctx.lineTo(near.outerEdgeX, near.deckY);
  ctx.lineTo(far.outerEdgeX, far.deckY);
  ctx.lineTo(far.innerEdgeX, far.deckY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Perspective flagstone cross-seams tightening with depth
  ctx.strokeStyle = "rgba(15, 23, 42, 0.4)";
  ctx.lineWidth = 1.1;
  const seamCount = 16;
  for (let i = 1; i < seamCount; i++) {
    const slice = projectRampartDepth(i / seamCount, groundY);
    ctx.beginPath();
    ctx.moveTo(slice.innerEdgeX, slice.deckY);
    ctx.lineTo(slice.outerEdgeX, slice.deckY);
    ctx.stroke();
  }

  // Low inner stone ledge framing the walkway on the left
  const nearInnerWallHeightPx = 18;
  const farInnerWallHeightPx = 18 * far.scale;
  ctx.fillStyle = "#475569";
  ctx.beginPath();
  ctx.moveTo(near.innerEdgeX, near.deckY);
  ctx.lineTo(far.innerEdgeX, far.deckY);
  ctx.lineTo(far.innerEdgeX, far.deckY - farInnerWallHeightPx);
  ctx.lineTo(near.innerEdgeX, near.deckY - nearInnerWallHeightPx);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#1e293b";
  ctx.stroke();

  // Flickering brazier torches positioned along the inner walkway edge
  for (const depthT of TORCH_DEPTHS) {
    const slice = projectRampartDepth(depthT, groundY);
    drawWallTorch(
      ctx,
      slice.innerEdgeX + 18 * slice.scale,
      slice.deckY,
      slice.scale,
      elapsedTimeSec,
      depthT * 7,
    );
  }
  ctx.restore();
}

/**
 * Renders the background half of the 2.5D fortress rampart (behind the elven archers):
 * bent rear horizon wall, bastion tower, main curtain wall with front-facing gate,
 * and receding flagstone walkway deck.
 */
export function drawFortressRampartBack(
  ctx: CanvasRenderingContext2D,
  groundY: number,
  gateDangerBufferPx: number,
  elapsedTimeSec: number,
): void {
  drawBentRearWall(ctx, groundY, elapsedTimeSec);
  drawBastionTower(ctx, groundY, elapsedTimeSec);
  drawMainCurtainWallAndGate(ctx, groundY, gateDangerBufferPx, elapsedTimeSec);
  drawWalkwayDeckAndTorches(ctx, groundY, elapsedTimeSec);
}

/**
 * Renders the outer waist-high stone breastwork and 3D-extruded perspective merlons
 * in front of the archers so their boots/shins sit naturally behind the battlements.
 */
export function drawFortressParapetFront(
  ctx: CanvasRenderingContext2D,
  groundY: number,
): void {
  const { nearParapetHeightPx, nearMerlonHeightPx } =
    RAMPART_PERSPECTIVE_CONFIG;
  const near = projectRampartDepth(0, groundY);
  const far = projectRampartDepth(1, groundY);

  ctx.save();
  // Continuous waist-high stone breastwork along the outer edge
  const breastworkGradient = ctx.createLinearGradient(
    near.outerEdgeX,
    near.deckY,
    far.outerEdgeX,
    far.deckY,
  );
  breastworkGradient.addColorStop(0, "#64748b");
  breastworkGradient.addColorStop(1, "#334155");
  ctx.fillStyle = breastworkGradient;
  ctx.beginPath();
  ctx.moveTo(near.outerEdgeX, near.deckY);
  ctx.lineTo(far.outerEdgeX, far.deckY);
  ctx.lineTo(far.outerEdgeX, far.deckY - nearParapetHeightPx * far.scale);
  ctx.lineTo(near.outerEdgeX, near.deckY - nearParapetHeightPx * near.scale);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Perspective 3D merlons ordered far-to-near so nearer blocks overlap cleanly
  for (let i = MERLON_DEPTH_SPANS.length - 1; i >= 0; i--) {
    const [startT, endT] = MERLON_DEPTH_SPANS[i]!;
    const s0 = projectRampartDepth(startT, groundY);
    const s1 = projectRampartDepth(endT, groundY);
    const baseTopY0 = s0.deckY - nearParapetHeightPx * s0.scale;
    const baseTopY1 = s1.deckY - nearParapetHeightPx * s1.scale;
    const merlonTopY0 = baseTopY0 - nearMerlonHeightPx * s0.scale;
    const merlonTopY1 = baseTopY1 - nearMerlonHeightPx * s1.scale;
    const thicknessPx0 = 12 * s0.scale;
    const thicknessPx1 = 12 * s1.scale;

    // Top horizontal cap of the merlon
    ctx.fillStyle = "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(s0.outerEdgeX, merlonTopY0);
    ctx.lineTo(s1.outerEdgeX, merlonTopY1);
    ctx.lineTo(s1.outerEdgeX - thicknessPx1, merlonTopY1);
    ctx.lineTo(s0.outerEdgeX - thicknessPx0, merlonTopY0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Near-facing shaded thickness cap
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(s0.outerEdgeX - thicknessPx0, merlonTopY0);
    ctx.lineTo(s0.outerEdgeX, merlonTopY0);
    ctx.lineTo(s0.outerEdgeX, baseTopY0);
    ctx.lineTo(s0.outerEdgeX - thicknessPx0, baseTopY0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Outer right-facing merlon stone face
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.moveTo(s0.outerEdgeX, baseTopY0);
    ctx.lineTo(s1.outerEdgeX, baseTopY1);
    ctx.lineTo(s1.outerEdgeX, merlonTopY1);
    ctx.lineTo(s0.outerEdgeX, merlonTopY0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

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

  // Depth-sort enemies far-to-near by their feet baseline for clean 2.5D overlap.
  const sortedEnemies = [...enemies].sort((a, b) => {
    const defA = ENEMY_DEFINITIONS[a.type];
    const defB = ENEMY_DEFINITIONS[b.type];
    const feetA = a.y + defA.heightPx - defA.groundOverlapPx;
    const feetB = b.y + defB.heightPx - defB.groundOverlapPx;
    return feetA - feetB;
  });

  for (const enemy of sortedEnemies) {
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

    const enemyFeetY =
      enemy.y + definition.heightPx - definition.groundOverlapPx;
    ctx.save();
    ctx.globalAlpha = deathAlpha;
    ctx.fillStyle = SCENE_STYLE_CONFIG.enemyShadowColor;
    ctx.beginPath();
    ctx.ellipse(
      centerX + (isHumanoidEnemyType(enemy.type) ? 0 : swingOffsetX * 0.5),
      enemyFeetY + 2,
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
