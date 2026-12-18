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
import orcGruntSvg from "../../../icons/monsters/orcs/orc-grunt.svg";
import type { Point } from "../math";
import type { BuffType, GroundBuff } from "../state/buffs";
import {
  DEFAULT_CANVAS_HEIGHT_PX,
  DEFAULT_CANVAS_WIDTH_PX,
  ORC_CONFIG,
  ORC_TARGET_ID,
  advanceWalkPhase,
  calculateAimAngle,
  createArrow,
  getArcherPositionY,
  getFigureHitboxes,
  getGroundY,
  getOrcPosition,
  mapClientPointToCanvas,
  stepArrows,
  type Arrow,
} from "../state/combat-simulation";
import { limitFrameDeltaSec, type ChargePhase } from "../state/movement";
import {
  BOW_CONFIGS,
  DEFAULT_AIM_ANGLE_RAD,
  ELF_ARCHER_RIG,
  RUNNING_TORSO_SCALE_X,
  getArcherFrontShoulder,
  getBowPivot,
  renderArcher,
  type BowId,
} from "./archer-renderer";
import {
  drawAimGuide,
  drawArrows,
  drawFigureHitboxes,
  drawGround,
  drawGroundBuffs,
  drawOrc,
} from "./scene-renderer";
import "./game-canvas.css";

interface GameCanvasProps {
  power: number;
  phase: ChargePhase;
  archerX: number;
  moveDirection?: number;
  bowId?: BowId;
  groundBuffs?: readonly GroundBuff[];
  width?: number;
  height?: number;
  showHitboxes?: boolean;
}

interface SpriteAssets {
  archer: HTMLImageElement;
  cloak: HTMLImageElement;
  hair: HTMLImageElement;
  quiver: HTMLImageElement;
  bows: Record<BowId, HTMLImageElement>;
  arrow: HTMLImageElement;
  buffs: Record<BuffType, HTMLImageElement>;
  orcGrunt: HTMLImageElement;
}

type MousePosition = Point | null;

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

function useCanvasMousePosition(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  logicalWidth: number,
  logicalHeight: number,
): RefObject<MousePosition> {
  const mousePositionRef = useRef<MousePosition>(null);

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      mousePositionRef.current = getCanvasMousePosition(
        canvas,
        event,
        logicalWidth,
        logicalHeight,
      );
    };

    window.addEventListener("mousemove", onMouseMove);
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [canvasRef, logicalWidth, logicalHeight]);

  return mousePositionRef;
}

/**
 * Renders the game scene onto a DPR-scaled `<canvas>` and tracks pointer aim coordinates.
 * Currently steps arrows and walk phase locally; Stage 2 will lift state ownership into `game-state.tsx`.
 */
export function GameCanvas({
  power,
  phase,
  archerX,
  moveDirection = 0,
  bowId = "elven-longbow",
  groundBuffs = [],
  width = DEFAULT_CANVAS_WIDTH_PX,
  height = DEFAULT_CANVAS_HEIGHT_PX,
  showHitboxes = false,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestPropsRef = useRef({
    power,
    phase,
    showHitboxes,
    archerX,
    moveDirection,
    bowId,
    groundBuffs,
  });
  latestPropsRef.current = {
    power,
    phase,
    showHitboxes,
    archerX,
    moveDirection,
    bowId,
    groundBuffs,
  };

  // Stage 2 will lift arrow/walk-phase ownership and hit-event handling into game-state.tsx.
  const arrowsRef = useRef<Arrow[]>([]);
  const nextArrowIdRef = useRef(1);
  const previousPhaseRef = useRef<ChargePhase>(phase);
  const chargePowerRef = useRef(0);
  const spritesRef = useRef<SpriteAssets | null>(null);

  const groundY = getGroundY(height);
  const archerY = getArcherPositionY(groundY, ELF_ARCHER_RIG.height);
  const mousePositionRef = useCanvasMousePosition(canvasRef, width, height);

  useEffect(() => {
    if (phase === "charging") {
      chargePowerRef.current = power;
    } else if (previousPhaseRef.current === "charging" && phase === "released") {
      const torsoScaleX = moveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        archerX,
        archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
      );
      const aimAngleRad = mousePositionRef.current
        ? calculateAimAngle(frontShoulder, mousePositionRef.current)
        : DEFAULT_AIM_ANGLE_RAD;

      const arrowId = nextArrowIdRef.current++;
      arrowsRef.current = [
        ...arrowsRef.current,
        createArrow(
          arrowId,
          archerX,
          archerY,
          aimAngleRad,
          chargePowerRef.current,
          BOW_CONFIGS[bowId],
          torsoScaleX,
        ),
      ];
      chargePowerRef.current = 0;
    }
    previousPhaseRef.current = phase;
  }, [phase, power, archerX, archerY, moveDirection, bowId, mousePositionRef]);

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
      },
      orcGrunt: loadImage(orcGruntSvg),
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
    let lastTimeMs = performance.now();
    let prevArcherX = latestPropsRef.current.archerX;
    let walkPhase = 0;

    const renderFrame = (nowMs: number) => {
      const deltaTimeSec = limitFrameDeltaSec(nowMs - lastTimeMs);
      lastTimeMs = nowMs;

      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      ctx.clearRect(0, 0, width, height);

      drawGround(ctx, width, height, groundY);

      const {
        archerX: currentArcherX,
        moveDirection: currentMoveDirection,
        bowId: currentBowId,
        power: currentPower,
        phase: currentPhase,
        showHitboxes: shouldShowHitboxes,
        groundBuffs: currentGroundBuffs,
      } = latestPropsRef.current;

      const movedDistancePx = Math.abs(currentArcherX - prevArcherX);
      prevArcherX = currentArcherX;
      walkPhase = advanceWalkPhase(
        walkPhase,
        movedDistancePx,
        currentMoveDirection,
        deltaTimeSec,
      );

      const torsoScaleX =
        currentMoveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        currentArcherX,
        archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
      );
      const aimAngleRad = mousePositionRef.current
        ? calculateAimAngle(frontShoulder, mousePositionRef.current)
        : DEFAULT_AIM_ANGLE_RAD;

      const sprites = spritesRef.current;
      drawGroundBuffs(
        ctx,
        currentGroundBuffs,
        sprites?.buffs,
        groundY,
        nowMs / 1000,
      );

      if (sprites) {
        renderArcher({
          ctx,
          bodyImg: sprites.archer,
          cloakImg: sprites.cloak,
          hairImg: sprites.hair,
          quiverImg: sprites.quiver,
          bowImg: sprites.bows[currentBowId],
          arrowImg: sprites.arrow,
          x: currentArcherX,
          y: archerY,
          aimAngle: aimAngleRad,
          power: currentPower,
          isCharging: currentPhase === "charging",
          walkPhase,
          moveDir: currentMoveDirection,
          bow: BOW_CONFIGS[currentBowId],
        });
      }

      const orcPosition = getOrcPosition(width, groundY);
      const orcHitboxes = getFigureHitboxes(
        orcPosition.x,
        orcPosition.y,
        ORC_CONFIG.width,
        ORC_CONFIG.height,
        groundY,
      );
      drawOrc(ctx, sprites?.orcGrunt, orcPosition);
      if (shouldShowHitboxes) {
        drawFigureHitboxes(ctx, orcHitboxes);
      }

      const aimOrigin = getBowPivot(frontShoulder, aimAngleRad);
      drawAimGuide(ctx, aimOrigin, aimAngleRad);

      const { arrows: nextArrows } = stepArrows(
        arrowsRef.current,
        deltaTimeSec,
        width,
        groundY,
        ORC_TARGET_ID,
        orcHitboxes,
      );
      arrowsRef.current = nextArrows;
      drawArrows(ctx, sprites?.arrow, nextArrows);

      animationFrameId = requestAnimationFrame(renderFrame);
    };

    animationFrameId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animationFrameId);
  }, [width, height, groundY, archerY, mousePositionRef]);

  return (
    <canvas ref={canvasRef} className="game-canvas" style={{ width, height }} />
  );
}

export default GameCanvas;
