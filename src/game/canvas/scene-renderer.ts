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
  type Enemy,
  type EnemyType,
} from "../state/enemies";
import { STANDARD_ARROW_CONFIG } from "./archer-renderer";
import { isHumanoidEnemyType, renderHumanoidEnemy } from "./enemy-renderer";

const SCENE_STYLE_CONFIG = {
  groundColor: "#1d2b1f",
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
  damageOutlineColor: "#0f172a",
  damageOutlineWidthPx: 4,
  damageCritPopDurationSec: 0.14,
  damageCritPopPeakScale: 1.38,
  damageFadeStartRatio: 0.65,
} as const;

/** Draws the ground strip from `groundY` down to the bottom of the canvas. */
export function drawGround(
  ctx: CanvasRenderingContext2D,
  canvasWidthPx: number,
  canvasHeightPx: number,
  groundY: number,
): void {
  ctx.fillStyle = SCENE_STYLE_CONFIG.groundColor;
  ctx.fillRect(0, groundY, canvasWidthPx, canvasHeightPx - groundY);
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
  ctx.fillRect(barX, barY, barWidthPx, SCENE_STYLE_CONFIG.enemyHealthBarHeightPx);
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
): void {
  if (!enemyImages) return;

  for (const enemy of enemies) {
    const image = enemyImages[enemy.type];
    if (!image.complete || image.naturalWidth <= 0) continue;

    const definition = ENEMY_DEFINITIONS[enemy.type];
    const centerX = enemy.x + definition.widthPx / 2;
    const isRunning = enemy.state === "running";
    const isDead = enemy.state === "dead";
    const deathProgress = isDead
      ? Math.min(1, enemy.deathElapsedSec / ENEMY_DEATH_DURATION_SEC)
      : 0;
    // Tip backward over the first 45%, then fade smoothly out over the rest
    const fallProgress = Math.min(1, deathProgress / 0.45);
    const easedFall = 1 - (1 - fallProgress) * (1 - fallProgress);
    const deathAlpha =
      deathProgress <= 0.45 ? 1 : Math.max(0, 1 - (deathProgress - 0.45) / 0.55);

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
      renderHumanoidEnemy(ctx, enemy, image, definition.attackDurationSec);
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
    const progress = entry.lifetimeSec > 0 ? entry.elapsedSec / entry.lifetimeSec : 1;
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

    const fontSizePx = entry.isCrit
      ? SCENE_STYLE_CONFIG.damageCritFontSizePx
      : SCENE_STYLE_CONFIG.damageNormalFontSizePx;
    const text = entry.isHeal ? `+${entry.value}` : String(entry.value);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(entry.x, entry.y);
    ctx.scale(scale, scale);
    ctx.font = `800 ${fontSizePx}px ${SCENE_STYLE_CONFIG.damageTextFontFamily}`;
    ctx.strokeStyle = SCENE_STYLE_CONFIG.damageOutlineColor;
    ctx.lineWidth = SCENE_STYLE_CONFIG.damageOutlineWidthPx;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = entry.isHeal
      ? SCENE_STYLE_CONFIG.damageHealColor
      : entry.isPlayerDamage
        ? SCENE_STYLE_CONFIG.damagePlayerColor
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
