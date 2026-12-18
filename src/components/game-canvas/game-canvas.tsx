import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import archerSvg from "../../../icons/archer/elf-archer.svg";
import recurveLongbowSvg from "../../../icons/archer/bows/recurve-longbow.svg";
import arrowSvg from "../../../icons/archer/arrow.svg";
import orcGruntSvg from "../../../icons/monsters/orcs/orc-grunt.svg";
import {
  ELF_ARCHER_RIG,
  STANDARD_ARROW_CONFIG,
  getArcherFrontShoulder,
  getArrowSpawnPoint,
  getBowPivot,
  renderArcher,
} from "./archer-renderer";
import "./game-canvas.css";

interface GameCanvasProps {
  power: number;
  phase: string;
  width?: number;
  height?: number;
  showHitboxes?: boolean;
}

type HitZone = "head" | "body";

interface Hitbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FigureHitboxes {
  head: Hitbox;
  body: Hitbox;
}

interface Arrow {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  stuck: boolean;
  stuckTimer: number;
  hitZone: HitZone | null;
}

const ORC_W = 90;
const ORC_H = 140;
const GRAVITY = 520;
const STUCK_LIFETIME = 2.5;

function getFigureHitboxes(
  x: number,
  y: number,
  width: number,
  height: number,
  groundY: number,
): FigureHitboxes {
  const headWidth = width * 0.2;
  const headHeight = height * 0.14;
  const headX = x + (width - headWidth) * 0.45;
  const headY = y + height * 0.13;

  const bodyWidth = width * 0.35;
  const bodyX = x + (width - bodyWidth) * 0.52;
  const bodyY = headY + headHeight;
  const bodyHeight = Math.max(0, groundY - bodyY);

  return {
    head: { x: headX, y: headY, width: headWidth, height: headHeight },
    body: { x: bodyX, y: bodyY, width: bodyWidth, height: bodyHeight },
  };
}

function pointInHitbox(px: number, py: number, box: Hitbox): boolean {
  return (
    px >= box.x &&
    px <= box.x + box.width &&
    py >= box.y &&
    py <= box.y + box.height
  );
}

function getMousePos(
  canvas: HTMLCanvasElement,
  event: MouseEvent | ReactMouseEvent<HTMLCanvasElement>,
  logicalWidth: number,
  logicalHeight: number,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();

  // Account for any CSS transform: scale(...) applied to the canvas or an ancestor
  const cssScaleX =
    canvas.offsetWidth > 0 ? rect.width / canvas.offsetWidth : 1;
  const cssScaleY =
    canvas.offsetHeight > 0 ? rect.height / canvas.offsetHeight : 1;

  // getBoundingClientRect() includes the CSS border, so offset by the scaled border width
  const innerLeft = rect.left + canvas.clientLeft * cssScaleX;
  const innerTop = rect.top + canvas.clientTop * cssScaleY;

  const innerWidth = canvas.clientWidth * cssScaleX || rect.width;
  const innerHeight = canvas.clientHeight * cssScaleY || rect.height;

  // Map from rendered inner CSS pixels to logical canvas coordinates (0..width, 0..height)
  return {
    x: (event.clientX - innerLeft) * (logicalWidth / innerWidth),
    y: (event.clientY - innerTop) * (logicalHeight / innerHeight),
  };
}

export function GameCanvas({
  power,
  phase,
  width = 640,
  height = 480,
  showHitboxes = false,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestRef = useRef({ power, phase, showHitboxes });
  latestRef.current = { power, phase, showHitboxes };

  const arrowsRef = useRef<Arrow[]>([]);
  const prevPhaseRef = useRef(phase);
  const chargePowerRef = useRef(0);
  const launchAngle = useRef(-0.12);

  const groundY = height - 64;
  const archerX = 24;
  const archerY = groundY - ELF_ARCHER_RIG.height + 10;
  const frontShoulder = getArcherFrontShoulder(archerX, archerY);

  if (phase === "charging") {
    chargePowerRef.current = power;
  } else if (prevPhaseRef.current === "charging" && phase === "released") {
    const clampedPower = Math.max(0.05, Math.min(1, chargePowerRef.current));
    const speed = 500 + clampedPower * 1640;
    const angle = launchAngle.current;
    const spawn = getArrowSpawnPoint(archerX, archerY, angle);

    arrowsRef.current.push({
      x: spawn.x,
      y: spawn.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      stuck: false,
      stuckTimer: 0,
      hitZone: null,
    });
    chargePowerRef.current = 0;
  }
  prevPhaseRef.current = phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const archerImg = new Image();
    archerImg.src = archerSvg;

    const bowImg = new Image();
    bowImg.src = recurveLongbowSvg;

    const arrowImg = new Image();
    arrowImg.src = arrowSvg;

    const orcGruntImg = new Image();
    orcGruntImg.src = orcGruntSvg;

    let animationFrameId = 0;
    let lastTime = performance.now();

    //// ------------ mouse aim listener -------------------------------
    let mousePos: { x: number; y: number } | null = null;

    const onMouseMove = (e: MouseEvent) => {
      mousePos = getMousePos(canvas, e, width, height);
      const dx = Math.max(0, mousePos.x - frontShoulder.x);
      const dy = mousePos.y - frontShoulder.y;
      launchAngle.current = Math.atan2(dy, dx);
    };

    window.addEventListener("mousemove", onMouseMove);
    // --------------------------------------------------------------

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Ground
      const groundY = height - 64;
      ctx.fillStyle = "#1d2b1f";
      ctx.fillRect(0, groundY, width, height - groundY);

      // Archer, animated arms, bow, and nocked arrow
      renderArcher({
        ctx,
        bodyImg: archerImg,
        bowImg,
        arrowImg,
        x: archerX,
        y: archerY,
        aimAngle: launchAngle.current,
        power: latestRef.current.power,
        isCharging: latestRef.current.phase === "charging",
      });

      // orc grunt on opposite side
      const orcX = width - ORC_W - 24;
      const orcY = groundY - ORC_H + 10;
      const orcHitboxes = getFigureHitboxes(orcX, orcY, ORC_W, ORC_H, groundY);
      if (orcGruntImg.complete && orcGruntImg.naturalWidth > 0) {
        ctx.drawImage(orcGruntImg, orcX, orcY, ORC_W, ORC_H);
      }

      if (latestRef.current.showHitboxes) {
        ctx.save();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#ef4444";
        ctx.strokeRect(
          orcHitboxes.head.x,
          orcHitboxes.head.y,
          orcHitboxes.head.width,
          orcHitboxes.head.height,
        );
        ctx.strokeStyle = "#f59e0b";
        ctx.strokeRect(
          orcHitboxes.body.x,
          orcHitboxes.body.y,
          orcHitboxes.body.width,
          orcHitboxes.body.height,
        );
        ctx.restore();
      }

      // Aim line from the bow along launchAngle
      const aimOrigin = getBowPivot(frontShoulder, launchAngle.current);
      ctx.save();
      ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(aimOrigin.x, aimOrigin.y);
      ctx.lineTo(
        aimOrigin.x + Math.cos(launchAngle.current) * 48,
        aimOrigin.y + Math.sin(launchAngle.current) * 48,
      );
      ctx.stroke();
      ctx.restore();

      // Update and draw arrows
      const activeArrows: Arrow[] = [];
      for (const arrow of arrowsRef.current) {
        if (!arrow.stuck) {
          arrow.vy += GRAVITY * dt;
          arrow.x += arrow.vx * dt;
          arrow.y += arrow.vy * dt;
          arrow.angle = Math.atan2(arrow.vy, arrow.vx);

          const hitZone: HitZone | null = pointInHitbox(
            arrow.x,
            arrow.y,
            orcHitboxes.head,
          )
            ? "head"
            : pointInHitbox(arrow.x, arrow.y, orcHitboxes.body)
              ? "body"
              : null;
          const hitsGround = arrow.y >= groundY;

          if (hitZone || hitsGround) {
            arrow.stuck = true;
            arrow.hitZone = hitZone;
            if (hitsGround && !hitZone) {
              arrow.y = groundY;
            }
          }
        } else {
          arrow.stuckTimer += dt;
        }

        const offScreen =
          arrow.x > width + STANDARD_ARROW_CONFIG.width ||
          arrow.x < -STANDARD_ARROW_CONFIG.width;
        const expired = arrow.stuck && arrow.stuckTimer >= STUCK_LIFETIME;
        if (offScreen || expired) continue;

        activeArrows.push(arrow);

        if (arrowImg.complete && arrowImg.naturalWidth > 0) {
          ctx.save();
          if (arrow.stuck) {
            ctx.globalAlpha = Math.max(
              0,
              1 - arrow.stuckTimer / STUCK_LIFETIME,
            );
          }
          ctx.translate(arrow.x, arrow.y);
          ctx.rotate(arrow.angle);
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
      arrowsRef.current = activeArrows;

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [width, height]);

  return (
    <canvas ref={canvasRef} className="game-canvas" style={{ width, height }} />
  );
}

export default GameCanvas;
