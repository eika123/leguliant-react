import { useEffect, useRef } from "react";
import archerSvg from "../../../icons/archer/elf-archer.svg";
import arrowSvg from "../../../icons/archer/arrow.svg";
import orcGruntSvg from "../../../icons/monsters/orcs/orc-grunt.svg";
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

const ARCHER_W = 112;
const ARCHER_H = 160;
const ORC_W = 90;
const ORC_H = 140;
const ARROW_W = 48;
const ARROW_H = 15;
const GRAVITY = 520;
const STUCK_LIFETIME = 1.2;

function getFigureHitboxes(
  x: number,
  y: number,
  width: number,
  height: number,
  groundY: number,
): FigureHitboxes {
  const headWidth = width * 0.3;
  const headHeight = height * 0.2;
  const headX = x + (width - headWidth) * 0.45;
  const headY = y + height * 0.13;

  const bodyWidth = width * 0.46;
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

  if (phase === "charging") {
    chargePowerRef.current = power;
  } else if (prevPhaseRef.current === "charging" && phase === "released") {
    const groundY = height - 64;
    const archerX = 24;
    const archerY = groundY - ARCHER_H + 10;
    // Spawn near the nocked arrow tip on the elf's bow
    const spawnX = archerX + ARCHER_W * 0.85;
    const spawnY = archerY + ARCHER_H * 0.37;

    const clampedPower = Math.max(0.05, Math.min(1, chargePowerRef.current));
    const speed = 320 + clampedPower * 640;
    const launchAngle = -0.22;

    arrowsRef.current.push({
      x: spawnX,
      y: spawnY,
      vx: Math.cos(launchAngle) * speed,
      vy: Math.sin(launchAngle) * speed,
      angle: launchAngle,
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

    const arrowImg = new Image();
    arrowImg.src = arrowSvg;

    const orcGruntImg = new Image();
    orcGruntImg.src = orcGruntSvg;

    let animationFrameId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Ground
      const groundY = height - 64;
      ctx.fillStyle = "#1d2b1f";
      ctx.fillRect(0, groundY, width, height - groundY);

      // Archer on the left side of the arena (right next to the power bar)
      if (archerImg.complete && archerImg.naturalWidth > 0) {
        ctx.drawImage(
          archerImg,
          24,
          groundY - ARCHER_H + 10,
          ARCHER_W,
          ARCHER_H,
        );
      }

      // orc grunt on opposite side
      const orcX = width - ORC_W - 24;
      const orcY = groundY - ORC_H + 10;
      const orcHitboxes = getFigureHitboxes(
        orcX,
        orcY,
        ORC_W,
        ORC_H,
        groundY,
      );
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

        const offScreen = arrow.x > width + ARROW_W || arrow.x < -ARROW_W;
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
          ctx.drawImage(arrowImg, -ARROW_W, -ARROW_H / 2, ARROW_W, ARROW_H);
          ctx.restore();
        }
      }
      arrowsRef.current = activeArrows;

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [width, height]);

  return (
    <canvas ref={canvasRef} className="game-canvas" style={{ width, height }} />
  );
}

export default GameCanvas;
