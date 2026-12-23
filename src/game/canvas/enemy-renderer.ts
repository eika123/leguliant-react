import { interpolateBetween, limitToRange, type Point } from "../math";
import {
  ENEMY_DEATH_DURATION_SEC,
  type Enemy,
  type EnemyType,
} from "../state/enemies";
import { samplePelvisBob, solveTwoBoneIK } from "./run-cycle";
import {
  drawHand,
  drawSoldierLegs,
  drawTaperedLimb,
  type SoldierRigConfig,
} from "./soldier-renderer";

export type HumanoidEnemyType =
  "orc-grunt" | "orc-berserker" | "cave-troll" | "moss-troll";

export type EnemyWeaponType =
  | "cleaver"
  | "scimitar"
  | "battleaxe"
  | "club"
  | "moss-club";

export interface EnemyEquipmentSprites {
  weapon?: HTMLImageElement;
  shield?: HTMLImageElement;
}

export interface EnemyRigConfig extends SoldierRigConfig {
  upperArmLength: number;
  forearmLength: number;
  upperArmWidth: number;
  forearmWidth: number;
  backArmColor: string;
  armOutlineColor: string;
  handColor: string;
  handRadiusPx: number;
  weaponType: EnemyWeaponType;
  hasShield?: boolean;
}

export interface EnemySwingPose {
  hand: Point;
  weaponAngleRad: number;
}

const ORC_SVG_WIDTH = 120;
const ORC_SVG_HEIGHT = 150;
const ORC_V2_SVG_WIDTH = 200;
const ORC_V2_SVG_HEIGHT = 220;
const TROLL_SVG_WIDTH = 160;
const TROLL_SVG_HEIGHT = 200;

const SCIMITAR_SPRITE_CONFIG = {
  drawSizePx: 54,
  gripRatioX: 63 / 140,
  gripRatioY: 95 / 140,
  /** Counter-rotates the SVG's diagonal grip-to-tip vector (-43, -81) onto +x. */
  alignRotationRad: Math.atan2(81, 43),
} as const;

const ORC_SHIELD_SPRITE_CONFIG = {
  widthPx: 26,
  heightPx: 31,
  offsetX: -6,
  offsetY: -2,
} as const;

const orcRatio = (x: number, y: number): Point => ({
  x: x / ORC_SVG_WIDTH,
  y: y / ORC_SVG_HEIGHT,
});

const orcV2Ratio = (x: number, y: number): Point => ({
  x: x / ORC_V2_SVG_WIDTH,
  y: y / ORC_V2_SVG_HEIGHT,
});

const trollRatio = (x: number, y: number): Point => ({
  x: x / TROLL_SVG_WIDTH,
  y: y / TROLL_SVG_HEIGHT,
});

const ENEMY_ANIMATION_CONFIG = {
  runForwardLeanRad: -0.06,
  pushForwardLeanRad: -0.22,
  pushHandForwardRatio: 0.88,
  pushHandDropPx: 8,
  runArmSwingHorizontalRatio: 0.58,
  runArmSwingVerticalRatio: 0.16,
  runArmRestDropRatio: 0.55,
  readyHandForwardRatio: 0.42,
  readyHandDropRatio: 0.36,
  readyWeaponAngleRad: -Math.PI * 0.72,
  windupEndProgress: 0.35,
  strikeEndProgress: 0.58,
  windupHandBackRatio: 0.14,
  windupHandLiftRatio: 0.78,
  windupWeaponAngleRad: -Math.PI * 0.28,
  strikeHandForwardRatio: 0.92,
  strikeHandDropRatio: 0.2,
  strikeWeaponAngleRad: Math.PI * 0.85,
  deathFallSplitRatio: 0.45,
  deathPivotDropPx: 8,
} as const;

export const HUMANOID_ENEMY_RIGS: Record<HumanoidEnemyType, EnemyRigConfig> = {
  "orc-grunt": {
    width: 102,
    height: 112,
    spineCenterRatioX: 98 / ORC_V2_SVG_WIDTH,
    frontShoulderRatio: orcV2Ratio(100, 108),
    backShoulderRatio: orcV2Ratio(88, 108),
    cloakAnchorRatio: orcV2Ratio(98, 96),
    hairAnchorRatio: orcV2Ratio(96, 52),
    armColor: "#7c9954",
    backArmColor: "#5e7540",
    armOutlineColor: "#1c1c1c",
    handColor: "#7c9954",
    armWidth: 8,
    upperArmLength: 13,
    forearmLength: 12,
    upperArmWidth: 8.5,
    forearmWidth: 7.2,
    handRadiusPx: 4.5,
    weaponType: "scimitar",
    hasShield: true,
    backLeg: {
      hipRatio: orcV2Ratio(92, 155),
      length: 25,
      width: 9,
      restAngle: (5 * Math.PI) / 180,
      legColor: "#5e7540",
      bootColor: "#6b442a",
      outlineColor: "#1c1c1c",
      bootOutlineColor: "#1c1c1c",
      bootWidth: 12.5,
      bootHeight: 7.5,
      bootOffsetX: -3,
    },
    frontLeg: {
      hipRatio: orcV2Ratio(103, 155),
      length: 25,
      width: 9,
      restAngle: (-5 * Math.PI) / 180,
      legColor: "#708a4c",
      bootColor: "#7a4e30",
      outlineColor: "#1c1c1c",
      bootOutlineColor: "#1c1c1c",
      bootWidth: 12.5,
      bootHeight: 7.5,
      bootOffsetX: -3,
    },
    runHipRatio: orcV2Ratio(98, 152),
    runThighLength: 16,
    runShinLength: 15,
    groundOffsetY: 104,
    ankleHeightAboveGround: 6,
  },
  "orc-berserker": {
    width: 92,
    height: 115,
    spineCenterRatioX: 60 / ORC_SVG_WIDTH,
    frontShoulderRatio: orcRatio(44, 64),
    backShoulderRatio: orcRatio(76, 64),
    cloakAnchorRatio: orcRatio(60, 58),
    hairAnchorRatio: orcRatio(56, 36),
    armColor: "#4d7c0f",
    backArmColor: "#3f6212",
    armOutlineColor: "#1a2e05",
    handColor: "#4d7c0f",
    armWidth: 8.5,
    upperArmLength: 14.5,
    forearmLength: 13.5,
    upperArmWidth: 9,
    forearmWidth: 7.5,
    handRadiusPx: 3.8,
    weaponType: "battleaxe",
    backLeg: {
      hipRatio: orcRatio(52, 102),
      length: 26,
      width: 9.5,
      restAngle: (6 * Math.PI) / 180,
      legColor: "#4d7c0f",
      bootColor: "#292524",
      outlineColor: "#1a2e05",
      bootOutlineColor: "#1c1917",
      bootWidth: 12.5,
      bootHeight: 8,
      bootOffsetX: -3,
    },
    frontLeg: {
      hipRatio: orcRatio(68, 102),
      length: 26,
      width: 9.5,
      restAngle: (-6 * Math.PI) / 180,
      legColor: "#3f6212",
      bootColor: "#1c1917",
      outlineColor: "#1a2e05",
      bootOutlineColor: "#1c1917",
      bootWidth: 12.5,
      bootHeight: 8,
      bootOffsetX: -3,
    },
    runHipRatio: orcRatio(60, 100),
    runThighLength: 16.5,
    runShinLength: 15.5,
    groundOffsetY: 107,
    ankleHeightAboveGround: 6.5,
  },
  "cave-troll": {
    width: 128,
    height: 160,
    spineCenterRatioX: 80 / TROLL_SVG_WIDTH,
    frontShoulderRatio: trollRatio(46, 68),
    backShoulderRatio: trollRatio(114, 68),
    cloakAnchorRatio: trollRatio(80, 60),
    hairAnchorRatio: trollRatio(68, 44),
    armColor: "#94a3b8",
    backArmColor: "#64748b",
    armOutlineColor: "#334155",
    handColor: "#94a3b8",
    armWidth: 14,
    upperArmLength: 22,
    forearmLength: 20,
    upperArmWidth: 15,
    forearmWidth: 12.5,
    handRadiusPx: 6,
    weaponType: "club",
    backLeg: {
      hipRatio: trollRatio(64, 136),
      length: 36,
      width: 17,
      restAngle: (5 * Math.PI) / 180,
      legColor: "#94a3b8",
      bootColor: "#475569",
      outlineColor: "#334155",
      bootOutlineColor: "#1e293b",
      bootWidth: 20,
      bootHeight: 10,
      bootOffsetX: -5,
    },
    frontLeg: {
      hipRatio: trollRatio(96, 136),
      length: 36,
      width: 17,
      restAngle: (-5 * Math.PI) / 180,
      legColor: "#64748b",
      bootColor: "#334155",
      outlineColor: "#334155",
      bootOutlineColor: "#1e293b",
      bootWidth: 20,
      bootHeight: 10,
      bootOffsetX: -5,
    },
    runHipRatio: trollRatio(80, 134),
    runThighLength: 23,
    runShinLength: 21,
    groundOffsetY: 150,
    ankleHeightAboveGround: 8,
  },
  "moss-troll": {
    width: 128,
    height: 160,
    spineCenterRatioX: 80 / TROLL_SVG_WIDTH,
    frontShoulderRatio: trollRatio(46, 68),
    backShoulderRatio: trollRatio(114, 68),
    cloakAnchorRatio: trollRatio(80, 60),
    hairAnchorRatio: trollRatio(68, 44),
    armColor: "#6b7f4e",
    backArmColor: "#4d5e3a",
    armOutlineColor: "#28331d",
    handColor: "#6b7f4e",
    armWidth: 14,
    upperArmLength: 22,
    forearmLength: 20,
    upperArmWidth: 15,
    forearmWidth: 12.5,
    handRadiusPx: 6,
    weaponType: "moss-club",
    backLeg: {
      hipRatio: trollRatio(64, 136),
      length: 36,
      width: 17,
      restAngle: (5 * Math.PI) / 180,
      legColor: "#6b7f4e",
      bootColor: "#3f4f2d",
      outlineColor: "#28331d",
      bootOutlineColor: "#1a2412",
      bootWidth: 20,
      bootHeight: 10,
      bootOffsetX: -5,
    },
    frontLeg: {
      hipRatio: trollRatio(96, 136),
      length: 36,
      width: 17,
      restAngle: (-5 * Math.PI) / 180,
      legColor: "#4d5e3a",
      bootColor: "#2d3820",
      outlineColor: "#28331d",
      bootOutlineColor: "#1a2412",
      bootWidth: 20,
      bootHeight: 10,
      bootOffsetX: -5,
    },
    runHipRatio: trollRatio(80, 134),
    runThighLength: 23,
    runShinLength: 21,
    groundOffsetY: 150,
    ankleHeightAboveGround: 8,
  },
};

/** Returns `true` when `type` is a bipedal humanoid enemy rendered with soldier kinematics. */
export function isHumanoidEnemyType(
  type: EnemyType,
): type is HumanoidEnemyType {
  return type in HUMANOID_ENEMY_RIGS;
}

/**
 * Computes an enemy hand target while running, swinging arms in counter-phase
 * to `walkPhase` while staying inside physical arm reach.
 */
export function computeEnemyRunArmTarget(
  shoulder: Point,
  walkPhase: number,
  phaseOffset: number,
  reachPx: number,
): Point {
  const angle = (walkPhase + phaseOffset) * Math.PI * 2;
  const swingX =
    Math.sin(angle) *
    reachPx *
    ENEMY_ANIMATION_CONFIG.runArmSwingHorizontalRatio;
  const swingLiftY =
    -Math.abs(Math.sin(angle)) *
    reachPx *
    ENEMY_ANIMATION_CONFIG.runArmSwingVerticalRatio;

  return {
    x: shoulder.x + swingX,
    y:
      shoulder.y +
      reachPx * ENEMY_ANIMATION_CONFIG.runArmRestDropRatio +
      swingLiftY,
  };
}

/**
 * Computes the weapon-hand target and weapon rotation (radians) across a melee
 * swing `[0, 1]`: wind-up overhead, chop downward through the strike frame, then recover.
 */
export function computeEnemySwingPose(
  shoulder: Point,
  swingProgress: number,
  reachPx: number,
): EnemySwingPose {
  const progress = limitToRange(swingProgress, 0, 1);

  const readyHand: Point = {
    x: shoulder.x - reachPx * ENEMY_ANIMATION_CONFIG.readyHandForwardRatio,
    y: shoulder.y + reachPx * ENEMY_ANIMATION_CONFIG.readyHandDropRatio,
  };
  const windupHand: Point = {
    x: shoulder.x + reachPx * ENEMY_ANIMATION_CONFIG.windupHandBackRatio,
    y: shoulder.y - reachPx * ENEMY_ANIMATION_CONFIG.windupHandLiftRatio,
  };
  const strikeHand: Point = {
    x: shoulder.x - reachPx * ENEMY_ANIMATION_CONFIG.strikeHandForwardRatio,
    y: shoulder.y + reachPx * ENEMY_ANIMATION_CONFIG.strikeHandDropRatio,
  };

  if (progress <= ENEMY_ANIMATION_CONFIG.windupEndProgress) {
    const phase = progress / ENEMY_ANIMATION_CONFIG.windupEndProgress;
    return {
      hand: {
        x: interpolateBetween(readyHand.x, windupHand.x, phase),
        y: interpolateBetween(readyHand.y, windupHand.y, phase),
      },
      weaponAngleRad: interpolateBetween(
        ENEMY_ANIMATION_CONFIG.readyWeaponAngleRad,
        ENEMY_ANIMATION_CONFIG.windupWeaponAngleRad,
        phase,
      ),
    };
  }

  if (progress <= ENEMY_ANIMATION_CONFIG.strikeEndProgress) {
    const phase =
      (progress - ENEMY_ANIMATION_CONFIG.windupEndProgress) /
      (ENEMY_ANIMATION_CONFIG.strikeEndProgress -
        ENEMY_ANIMATION_CONFIG.windupEndProgress);
    // Interpolate counterclockwise through -PI/2 -> -PI -> -1.15*PI (= +0.85*PI)
    const targetStrikeAngleRad =
      ENEMY_ANIMATION_CONFIG.strikeWeaponAngleRad - Math.PI * 2;
    return {
      hand: {
        x: interpolateBetween(windupHand.x, strikeHand.x, phase),
        y: interpolateBetween(windupHand.y, strikeHand.y, phase),
      },
      weaponAngleRad: interpolateBetween(
        ENEMY_ANIMATION_CONFIG.windupWeaponAngleRad,
        targetStrikeAngleRad,
        phase,
      ),
    };
  }

  const phase =
    (progress - ENEMY_ANIMATION_CONFIG.strikeEndProgress) /
    (1 - ENEMY_ANIMATION_CONFIG.strikeEndProgress);
  const startRecoverAngleRad =
    ENEMY_ANIMATION_CONFIG.strikeWeaponAngleRad - Math.PI * 2;
  return {
    hand: {
      x: interpolateBetween(strikeHand.x, readyHand.x, phase),
      y: interpolateBetween(strikeHand.y, readyHand.y, phase),
    },
    weaponAngleRad: interpolateBetween(
      startRecoverAngleRad,
      ENEMY_ANIMATION_CONFIG.readyWeaponAngleRad,
      phase,
    ),
  };
}

function drawEnemyWeapon(
  ctx: CanvasRenderingContext2D,
  hand: Point,
  weaponAngleRad: number,
  weaponType: EnemyWeaponType,
  weaponImage?: HTMLImageElement,
): void {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(weaponAngleRad);

  if (
    weaponType === "scimitar" &&
    weaponImage &&
    weaponImage.complete &&
    weaponImage.naturalWidth > 0
  ) {
    ctx.rotate(SCIMITAR_SPRITE_CONFIG.alignRotationRad);
    const sizePx = SCIMITAR_SPRITE_CONFIG.drawSizePx;
    ctx.drawImage(
      weaponImage,
      -sizePx * SCIMITAR_SPRITE_CONFIG.gripRatioX,
      -sizePx * SCIMITAR_SPRITE_CONFIG.gripRatioY,
      sizePx,
      sizePx,
    );
    ctx.restore();
    return;
  }

  if (weaponType === "cleaver" || weaponType === "scimitar") {
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-8, -2.5, 12, 5, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.lineTo(28, -7);
    ctx.lineTo(32, 3);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (weaponType === "battleaxe") {
    ctx.strokeStyle = "#5c3a21";
    ctx.lineWidth = 3.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(34, 0);
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(22, -2);
    ctx.quadraticCurveTo(32, -16, 36, -6);
    ctx.quadraticCurveTo(36, 8, 22, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Heavy troll club (plain or mossy)
  const isMossy = weaponType === "moss-club";
  ctx.fillStyle = isMossy ? "#4d321c" : "#5c3a21";
  ctx.strokeStyle = isMossy ? "#29180b" : "#2e1d10";
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.lineTo(44, -10);
  ctx.lineTo(48, 8);
  ctx.lineTo(-10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isMossy) {
    ctx.fillStyle = "#3f6212";
    ctx.beginPath();
    ctx.arc(36, -4, 5, 0, Math.PI * 2);
    ctx.arc(24, 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEnemyArm(
  ctx: CanvasRenderingContext2D,
  shoulder: Point,
  targetHand: Point,
  rig: EnemyRigConfig,
  fillColor: string,
  weaponAngleRad: number | null,
  equipmentSprites?: EnemyEquipmentSprites,
  drawShield = false,
): void {
  // Bend elbow slightly outward/back (+x, +y) for left-facing humanoid arms
  const { knee: elbow, ankle: wrist } = solveTwoBoneIK(
    shoulder,
    targetHand,
    rig.upperArmLength,
    rig.forearmLength,
    -1,
  );

  drawTaperedLimb(
    ctx,
    shoulder,
    elbow,
    rig.upperArmWidth,
    rig.forearmWidth,
    fillColor,
    rig.armOutlineColor,
  );
  drawTaperedLimb(
    ctx,
    elbow,
    wrist,
    rig.forearmWidth,
    rig.forearmWidth * 0.82,
    fillColor,
    rig.armOutlineColor,
  );
  if (weaponAngleRad !== null) {
    drawEnemyWeapon(
      ctx,
      wrist,
      weaponAngleRad,
      rig.weaponType,
      equipmentSprites?.weapon,
    );
  }
  drawHand(ctx, wrist, rig.handRadiusPx, rig.handColor, rig.armOutlineColor);
  if (
    drawShield &&
    equipmentSprites?.shield &&
    equipmentSprites.shield.complete &&
    equipmentSprites.shield.naturalWidth > 0
  ) {
    ctx.drawImage(
      equipmentSprites.shield,
      wrist.x -
        ORC_SHIELD_SPRITE_CONFIG.widthPx / 2 +
        ORC_SHIELD_SPRITE_CONFIG.offsetX,
      wrist.y -
        ORC_SHIELD_SPRITE_CONFIG.heightPx / 2 +
        ORC_SHIELD_SPRITE_CONFIG.offsetY,
      ORC_SHIELD_SPRITE_CONFIG.widthPx,
      ORC_SHIELD_SPRITE_CONFIG.heightPx,
    );
  }
}

/**
 * Renders a bipedal humanoid enemy (orc or troll) reusing `soldier-renderer.ts`
 * 2-bone IK legs, `samplePelvisBob`, and 2-bone IK swinging weapon arms.
 */
export function renderHumanoidEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  bodyImage: HTMLImageElement,
  attackDurationSec: number,
  isPushingRam = false,
  equipmentSprites?: EnemyEquipmentSprites,
): void {
  if (!isHumanoidEnemyType(enemy.type)) return;
  const rig = HUMANOID_ENEMY_RIGS[enemy.type];
  const isRunning = enemy.state === "running";
  const isDead = enemy.state === "dead";

  const deathProgress = isDead
    ? limitToRange(enemy.deathElapsedSec / ENEMY_DEATH_DURATION_SEC, 0, 1)
    : 0;
  const fallProgress = limitToRange(
    deathProgress / ENEMY_ANIMATION_CONFIG.deathFallSplitRatio,
    0,
    1,
  );
  const easedFall = 1 - (1 - fallProgress) * (1 - fallProgress);
  const deathAlpha =
    deathProgress <= ENEMY_ANIMATION_CONFIG.deathFallSplitRatio
      ? 1
      : Math.max(
          0,
          1 -
            (deathProgress - ENEMY_ANIMATION_CONFIG.deathFallSplitRatio) /
              (1 - ENEMY_ANIMATION_CONFIG.deathFallSplitRatio),
        );

  const pelvisBobY = isRunning ? samplePelvisBob(enemy.walkPhase) : 0;
  const centerX = enemy.x + rig.width / 2;
  const centerY = enemy.y + rig.height / 2;

  ctx.save();
  ctx.globalAlpha = deathAlpha;

  if (isDead) {
    const feetY = enemy.y + rig.groundOffsetY;
    ctx.translate(
      centerX,
      feetY - easedFall * ENEMY_ANIMATION_CONFIG.deathPivotDropPx,
    );
    ctx.rotate(easedFall * (Math.PI / 2));
    ctx.translate(-centerX, -feetY);
  } else if (isPushingRam) {
    ctx.translate(centerX, centerY + pelvisBobY * 0.5);
    ctx.rotate(ENEMY_ANIMATION_CONFIG.pushForwardLeanRad);
    ctx.translate(-centerX, -centerY);
  } else if (isRunning) {
    ctx.translate(centerX, centerY + pelvisBobY);
    ctx.rotate(ENEMY_ANIMATION_CONFIG.runForwardLeanRad);
    ctx.translate(-centerX, -centerY);
  }

  const armReachPx = rig.upperArmLength + rig.forearmLength - 1;
  const backShoulder: Point = {
    x: enemy.x + rig.width * rig.backShoulderRatio.x,
    y: enemy.y + rig.height * rig.backShoulderRatio.y,
  };
  const frontShoulder: Point = {
    x: enemy.x + rig.width * rig.frontShoulderRatio.x,
    y: enemy.y + rig.height * rig.frontShoulderRatio.y,
  };

  const resolveWeaponArmPose = (): {
    hand: Point;
    weaponAngleRad: number | null;
  } => {
    if (isPushingRam) {
      return {
        hand: {
          x:
            frontShoulder.x -
            armReachPx * ENEMY_ANIMATION_CONFIG.pushHandForwardRatio,
          y: frontShoulder.y + ENEMY_ANIMATION_CONFIG.pushHandDropPx,
        },
        weaponAngleRad: null,
      };
    }
    if (enemy.isSwinging && attackDurationSec > 0) {
      const swingProgress = enemy.attackElapsedSec / attackDurationSec;
      return computeEnemySwingPose(frontShoulder, swingProgress, armReachPx);
    }
    if (isRunning) {
      return {
        hand: computeEnemyRunArmTarget(
          frontShoulder,
          enemy.walkPhase,
          0,
          armReachPx,
        ),
        weaponAngleRad:
          ENEMY_ANIMATION_CONFIG.readyWeaponAngleRad +
          Math.sin(enemy.walkPhase * Math.PI * 2) * 0.2,
      };
    }
    return computeEnemySwingPose(frontShoulder, 0, armReachPx);
  };

  // Shielded enemies (orc-grunt v2) hold their scimitar in the back arm forward-left
  // and their wooden shield on the near-side front arm.
  const backHandTarget = isPushingRam
    ? {
        x:
          backShoulder.x -
          armReachPx * ENEMY_ANIMATION_CONFIG.pushHandForwardRatio,
        y: backShoulder.y + ENEMY_ANIMATION_CONFIG.pushHandDropPx - 6,
      }
    : isRunning
      ? computeEnemyRunArmTarget(backShoulder, enemy.walkPhase, 0.5, armReachPx)
      : {
          x: backShoulder.x + armReachPx * 0.2,
          y: backShoulder.y + armReachPx * 0.65,
        };

  if (rig.hasShield) {
    const weaponPose = resolveWeaponArmPose();
    drawEnemyArm(
      ctx,
      backShoulder,
      weaponPose.hand,
      rig,
      rig.backArmColor,
      weaponPose.weaponAngleRad,
      equipmentSprites,
    );
  } else {
    drawEnemyArm(
      ctx,
      backShoulder,
      backHandTarget,
      rig,
      rig.backArmColor,
      null,
    );
  }

  // 2. Articulated 2-bone IK soldier legs mirrored to face left
  drawSoldierLegs(
    ctx,
    enemy.x,
    enemy.y,
    rig,
    enemy.walkPhase,
    isRunning,
    pelvisBobY,
    -1,
  );

  // 3. Torso + head SVG
  ctx.drawImage(bodyImage, enemy.x, enemy.y, rig.width, rig.height);

  // 4. Front arm (shield arm on shielded enemies, weapon arm otherwise)
  if (rig.hasShield) {
    const shieldHandTarget = isPushingRam
      ? {
          x:
            frontShoulder.x -
            armReachPx * ENEMY_ANIMATION_CONFIG.pushHandForwardRatio,
          y: frontShoulder.y + ENEMY_ANIMATION_CONFIG.pushHandDropPx,
        }
      : isRunning
        ? computeEnemyRunArmTarget(
            frontShoulder,
            enemy.walkPhase,
            0.5,
            armReachPx * 0.72,
          )
        : {
            x: frontShoulder.x + armReachPx * 0.14,
            y: frontShoulder.y + armReachPx * 0.68,
          };
    drawEnemyArm(
      ctx,
      frontShoulder,
      shieldHandTarget,
      rig,
      rig.armColor,
      null,
      equipmentSprites,
      !isPushingRam,
    );
  } else {
    const weaponPose = resolveWeaponArmPose();
    drawEnemyArm(
      ctx,
      frontShoulder,
      weaponPose.hand,
      rig,
      rig.armColor,
      weaponPose.weaponAngleRad,
      equipmentSprites,
    );
  }

  ctx.restore();
}
