import type { CSSProperties } from "react";
import "./bar.css";

export interface BarProps {
  value: number;
  max?: number;
  orientation?: "vertical" | "horizontal";
  size?: "sm" | "md" | "lg";
  fillColor?: string;
  trackColor?: string;
  transitionMs?: number;
  className?: string;
}

/** Accessible horizontal or vertical progress bar filled proportionally to `value / max`. */
export function Bar({
  value,
  max = 1,
  orientation = "horizontal",
  size = "lg",
  fillColor,
  trackColor,
  transitionMs = 0,
  className,
}: BarProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;

  const classes = [
    "bar",
    orientation === "vertical" ? "bar-vertical" : "bar-horizontal",
    `bar-${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const style: CSSProperties & Record<string, string | number> = {
    "--bar-ratio": ratio,
    "--bar-transition": `${transitionMs}ms`,
  };
  if (fillColor) style["--bar-fill"] = fillColor;
  if (trackColor) style["--bar-track"] = trackColor;

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={classes}
      style={style}
    >
      <div className="bar-fill" />
    </div>
  );
}

export default Bar;
