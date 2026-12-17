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
}

interface Arrow {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  stuck: boolean;
  stuckTimer: number;
}

const ARCHER_W = 112;
const ARCHER_H = 160;
const ORC_W = 90;
const ORC_H = 140;
const ARROW_W = 48;
const ARROW_H = 15;
const GRAVITY = 520;
const STUCK_LIFETIME = 1.2;

export function GameCanvas({
  power,
  phase,
  width = 640,
  height = 480,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestRef = useRef({ power, phase });
  latestRef.current = { power, phase };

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
      if (orcGruntImg.complete && orcGruntImg.naturalWidth > 0) {
        ctx.drawImage(orcGruntImg, orcX, orcY, ORC_W, ORC_H);
      }

      // Update and draw arrows
      const activeArrows: Arrow[] = [];
      for (const arrow of arrowsRef.current) {
        if (!arrow.stuck) {
          arrow.vy += GRAVITY * dt;
          arrow.x += arrow.vx * dt;
          arrow.y += arrow.vy * dt;
          arrow.angle = Math.atan2(arrow.vy, arrow.vx);

          const hitsOrc =
            arrow.x >= orcX + 16 &&
            arrow.x <= orcX + ORC_W - 12 &&
            arrow.y >= orcY + 4 &&
            arrow.y <= groundY;
          const hitsGround = arrow.y >= groundY;

          if (hitsOrc || hitsGround) {
            arrow.stuck = true;
            if (hitsGround) {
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
