import { useEffect, useRef } from "react";
import archerSvg from "../../../icons/archer/elf-archer.svg";
import orcGruntSvg from "../../../icons/monsters/orcs/orc-grunt.svg";
import "./game-canvas.css";

interface GameCanvasProps {
  power: number;
  phase: string;
  width?: number;
  height?: number;
}

export function GameCanvas({
  power,
  phase,
  width = 640,
  height = 480,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestRef = useRef({ power, phase });
  latestRef.current = { power, phase };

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

    const orcGruntImg = new Image();
    orcGruntImg.src = orcGruntSvg;

    let animationFrameId = 0;

    const render = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Ground
      const groundY = height - 64;
      ctx.fillStyle = "#1d2b1f";
      ctx.fillRect(0, groundY, width, height - groundY);

      // Archer on the left side of the arena (right next to the power bar)
      if (archerImg.complete && archerImg.naturalWidth > 0) {
        const archerW = 112;
        const archerH = 160;
        ctx.drawImage(archerImg, 24, groundY - archerH + 10, archerW, archerH);
      }

      // orc grunt on opposite side
      if (orcGruntImg.complete && orcGruntImg.naturalWidth > 0) {
        const orcGruntW = 90;
        const orcGruntH = 140;
        ctx.drawImage(
          orcGruntImg,
          width - orcGruntW - 24,
          groundY - orcGruntH + 10,
          orcGruntW,
          orcGruntH,
        );
      }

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
