import { useEffect, useRef, type RefObject } from "react";
import archerSvg from "../../../icons/archer/elf-archer.svg";
import elfCloakSvg from "../../../icons/archer/elf-cloak.svg";
import elfHairSvg from "../../../icons/archer/elf-hair.svg";
import elfQuiverSvg from "../../../icons/archer/elf-quiver.svg";
import recurveLongbowSvg from "../../../icons/archer/bows/recurve-longbow.svg";
import elvenLongbowSvg from "../../../icons/archer/bows/elven-longbow.svg";
import arrowSvg from "../../../icons/archer/arrow.svg";
import speedBuffSvg from "../../../icons/buffs/speed-buff.svg";
import healthBuffSvg from "../../../icons/buffs/health-buff.svg";
import regenBuffSvg from "../../../icons/buffs/regen-buff.svg";
import orcGruntSvg from "../../../icons/monsters/orcs/orc-gruntv2-side-body.svg";
import orcScimitarSvg from "../../../icons/weapons/swords/scimitar-orcish.svg";
import orcShieldSvg from "../../../icons/armor/shields/shield-wooden-orcish.svg";
import orcBerserkerSvg from "../../../icons/monsters/orcs/orc-berserker.svg";
import caveTrollSvg from "../../../icons/monsters/trolls/cave-troll.svg";
import mossTrollSvg from "../../../icons/monsters/trolls/moss-troll.svg";
import forestSpiderSvg from "../../../icons/monsters/spiders/forest-spider.svg";
import venomSpiderSvg from "../../../icons/monsters/spiders/venom-spider.svg";
import batteringRamSvg from "../../../icons/monsters/siege/battering-ram.svg";
import type { Point } from "../math";
import type { BuffType } from "../state/buffs";
import {
  ARCHER_DEATH_DURATION_SEC,
  DEFAULT_CANVAS_HEIGHT_PX,
  DEFAULT_CANVAS_WIDTH_PX,
  mapClientPointToCanvas,
  type GameWorldState,
} from "../state/combat-simulation";
import type { EnemyType } from "../state/enemies";
import type { LevelConfig } from "../state/levels";
import type { ChargePhase } from "../state/movement";
import {
  BOW_CONFIGS,
  ELF_ARCHER_RIG,
  RUNNING_TORSO_SCALE_X,
  getArcherFrontShoulder,
  getBowPivot,
  renderArcher,
  type BowId,
} from "./archer-renderer";
import type { EnemyEquipmentSprites } from "./enemy-renderer";
import {
  drawAimGuide,
  drawArrows,
  drawBloodParticles,
  drawDamageNumbers,
  drawEnemies,
  drawFortressParapetFront,
  drawFortressRampartBack,
  drawGround,
  drawGroundBuffs,
  drawRampartBackdrop,
} from "./scene-renderer";
import "./game-canvas.css";

interface GameCanvasProps {
  worldRef: RefObject<GameWorldState>;
  level: LevelConfig;
  power: number;
  phase: ChargePhase;
  bowId?: BowId;
  width?: number;
  height?: number;
  showHitboxes?: boolean;
  onAimTargetChange: (target: Point | null) => void;
}

interface SpriteAssets {
  archer: HTMLImageElement;
  cloak: HTMLImageElement;
  hair: HTMLImageElement;
  quiver: HTMLImageElement;
  bows: Record<BowId, HTMLImageElement>;
  arrow: HTMLImageElement;
  buffs: Record<BuffType, HTMLImageElement>;
  enemies: Record<EnemyType, HTMLImageElement>;
  enemyEquipment: Partial<Record<EnemyType, EnemyEquipmentSprites>>;
}

const loadImage = (src: string): HTMLImageElement => {
  const image = new Image();
  image.src = src;
  return image;
};

function getCanvasMousePosition(
  canvas: HTMLCanvasElement,
  event: MouseEvent,
  logicalWidth: number,
  logicalHeight: number,
): Point {
  const rect = canvas.getBoundingClientRect();
  return mapClientPointToCanvas(
    event.clientX,
    event.clientY,
    {
      rectLeft: rect.left,
      rectTop: rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      offsetWidth: canvas.offsetWidth,
      offsetHeight: canvas.offsetHeight,
      clientLeft: canvas.clientLeft,
      clientTop: canvas.clientTop,
      clientWidth: canvas.clientWidth,
      clientHeight: canvas.clientHeight,
    },
    logicalWidth,
    logicalHeight,
  );
}

/**
 * Pure Canvas 2D renderer: preloads SVG sprites, paints the current `worldRef`
 * snapshot every animation frame, and reports pointer aim coordinates upstream.
 */
export function GameCanvas({
  worldRef,
  level,
  power,
  phase,
  bowId = "elven-longbow",
  width = DEFAULT_CANVAS_WIDTH_PX,
  height = DEFAULT_CANVAS_HEIGHT_PX,
  showHitboxes = false,
  onAimTargetChange,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spritesRef = useRef<SpriteAssets | null>(null);
  const latestRenderPropsRef = useRef({
    level,
    power,
    phase,
    bowId,
    showHitboxes,
  });
  latestRenderPropsRef.current = { level, power, phase, bowId, showHitboxes };

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      onAimTargetChange(getCanvasMousePosition(canvas, event, width, height));
    };

    window.addEventListener("mousemove", onMouseMove);
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [width, height, onAimTargetChange]);

  useEffect(() => {
    spritesRef.current = {
      archer: loadImage(archerSvg),
      cloak: loadImage(elfCloakSvg),
      hair: loadImage(elfHairSvg),
      quiver: loadImage(elfQuiverSvg),
      bows: {
        "recurve-longbow": loadImage(recurveLongbowSvg),
        "elven-longbow": loadImage(elvenLongbowSvg),
      },
      arrow: loadImage(arrowSvg),
      buffs: {
        speed: loadImage(speedBuffSvg),
        health: loadImage(healthBuffSvg),
        regen: loadImage(regenBuffSvg),
      },
      enemies: {
        "orc-grunt": loadImage(orcGruntSvg),
        "orc-berserker": loadImage(orcBerserkerSvg),
        "cave-troll": loadImage(caveTrollSvg),
        "moss-troll": loadImage(mossTrollSvg),
        "forest-spider": loadImage(forestSpiderSvg),
        "venom-spider": loadImage(venomSpiderSvg),
        "battering-ram": loadImage(batteringRamSvg),
      },
      enemyEquipment: {
        "orc-grunt": {
          weapon: loadImage(orcScimitarSvg),
          shield: loadImage(orcShieldSvg),
        },
      },
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const devicePixelRatio = window.devicePixelRatio || 1;
    canvas.width = width * devicePixelRatio;
    canvas.height = height * devicePixelRatio;

    let animationFrameId = 0;

    const renderFrame = () => {
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const world = worldRef.current;
      const sprites = spritesRef.current;
      const {
        level: currentLevel,
        power: currentPower,
        phase: currentPhase,
        bowId: currentBowId,
        showHitboxes: shouldShowHitboxes,
      } = latestRenderPropsRef.current;

      if (currentLevel.isWallLevel) {
        drawRampartBackdrop(
          ctx,
          width,
          height,
          world.groundY,
          world.elapsedTimeSec,
        );
        drawFortressRampartBack(
          ctx,
          world.groundY,
          currentLevel.gateDangerBufferPx,
          world.elapsedTimeSec,
        );
      } else {
        drawGround(ctx, width, height, world.groundY);
      }
      drawGroundBuffs(
        ctx,
        world.groundBuffs,
        sprites?.buffs,
        world.groundY,
        world.elapsedTimeSec,
      );

      if (sprites) {
        const meleeProgress =
          world.meleeAttack.durationSec > 0
            ? world.meleeAttack.elapsedSec / world.meleeAttack.durationSec
            : 0;
        const renderLegolas = () => {
          renderArcher({
            ctx,
            bodyImg: sprites.archer,
            cloakImg: sprites.cloak,
            hairImg: sprites.hair,
            quiverImg: sprites.quiver,
            bowImg: sprites.bows[currentBowId],
            arrowImg: sprites.arrow,
            x: world.archerX,
            y: world.archerY,
            aimAngle: world.aimAngleRad,
            power: currentPower,
            isCharging: currentPhase === "charging",
            walkPhase: world.walkPhase,
            moveDir: world.moveDirection,
            scale: world.archerScale,
            meleePose: {
              isActive: world.meleeAttack.isActive,
              progress: meleeProgress,
              bladeSide: world.meleeAttack.bladeSide,
            },
            deathProgress:
              ARCHER_DEATH_DURATION_SEC > 0
                ? world.archerDeathElapsedSec / ARCHER_DEATH_DURATION_SEC
                : 0,
            bow: BOW_CONFIGS[currentBowId],
          });
        };

        if (currentLevel.isWallLevel) {
          // Depth-sort all wall defenders far-to-near so foreground elves overlap distant ones cleanly.
          const renderEntries: { depth: number; draw: () => void }[] = [
            ...world.allies.map((ally) => ({
              depth: ally.rampartDepth,
              draw: () =>
                renderArcher({
                  ctx,
                  bodyImg: sprites.archer,
                  cloakImg: sprites.cloak,
                  hairImg: sprites.hair,
                  quiverImg: sprites.quiver,
                  bowImg: sprites.bows[currentBowId],
                  arrowImg: sprites.arrow,
                  x: ally.x,
                  y: ally.y,
                  aimAngle: ally.aimAngleRad,
                  power: ally.power,
                  isCharging: ally.isCharging,
                  scale: ally.scale,
                  bodyFilter: ally.bodyFilter,
                  hairFilter: ally.hairFilter,
                  cloakFilter: ally.cloakFilter,
                  bow: BOW_CONFIGS[currentBowId],
                }),
            })),
            { depth: world.archerRampartDepth, draw: renderLegolas },
          ];
          renderEntries.sort((a, b) => b.depth - a.depth);
          for (const entry of renderEntries) {
            entry.draw();
          }
        } else {
          renderLegolas();
        }
      }

      if (currentLevel.isWallLevel) {
        drawFortressParapetFront(ctx, world.groundY);
      }

      drawEnemies(
        ctx,
        world.enemies,
        sprites?.enemies,
        world.groundY,
        shouldShowHitboxes,
        world.elapsedTimeSec,
        sprites?.enemyEquipment,
      );

      const torsoScaleX = world.moveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        world.archerX,
        world.archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
        world.archerScale,
      );
      if (!world.meleeAttack.isActive && world.archerDeathElapsedSec <= 0) {
        const aimOrigin = getBowPivot(frontShoulder, world.aimAngleRad);
        drawAimGuide(ctx, aimOrigin, world.aimAngleRad);
      }
      drawArrows(ctx, sprites?.arrow, world.arrows);
      drawBloodParticles(ctx, world.bloodParticles);
      drawDamageNumbers(ctx, world.damageNumbers);

      animationFrameId = requestAnimationFrame(renderFrame);
    };

    animationFrameId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animationFrameId);
  }, [worldRef, width, height]);

  return (
    <canvas ref={canvasRef} className="game-canvas" style={{ width, height }} />
  );
}

export default GameCanvas;
