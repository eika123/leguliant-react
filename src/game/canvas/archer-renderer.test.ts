import { describe, expect, test } from "bun:test";
import {
  BACK_FOREARM_LEN,
  BACK_UPPER_ARM_LEN,
  ELF_ARCHER_RIG,
  ELVEN_LONGBOW_CONFIG,
  RECURVE_LONGBOW_CONFIG,
  STANDARD_ARROW_CONFIG,
  computeBowDrawGeometry,
  getArmGeometry,
  getArrowSpawnPoint,
  getUpperBodyAimTilt,
  solveBackDrawArm,
} from "./archer-renderer";

describe("archer-renderer geometry", () => {
  test("limits upper-body aim tilt to ergonomic bounds", () => {
    expect(getUpperBodyAimTilt(0)).toBe(0);
    expect(getUpperBodyAimTilt(-5)).toBe(-0.28);
    expect(getUpperBodyAimTilt(5)).toBe(0.22);
  });

  test("computes bow draw bend without NaN across pullbacks", () => {
    const rest = computeBowDrawGeometry(
      ELVEN_LONGBOW_CONFIG,
      ELVEN_LONGBOW_CONFIG.stringX,
    );
    expect(rest.pullbackPx).toBe(0);
    expect(rest.bowScaleY).toBeCloseTo(1, 5);
    expect(rest.tipBendX).toBe(0);

    const drawn = computeBowDrawGeometry(
      ELVEN_LONGBOW_CONFIG,
      ELVEN_LONGBOW_CONFIG.stringX - 30,
    );
    expect(drawn.pullbackPx).toBeCloseTo(30, 5);
    expect(drawn.bowScaleY).toBeLessThan(1);
    expect(drawn.bowScaleY).toBeGreaterThan(0);
    expect(drawn.tipBendX).toBeGreaterThan(0);
    expect(drawn.bentStringX).toBeLessThan(ELVEN_LONGBOW_CONFIG.stringX);
  });

  test("returns finite arrow spawn points for standing and running poses", () => {
    const spawn = getArrowSpawnPoint(
      24,
      266,
      -0.3,
      ELF_ARCHER_RIG,
      ELVEN_LONGBOW_CONFIG,
      1,
      0.5,
    );
    expect(Number.isFinite(spawn.x)).toBe(true);
    expect(Number.isFinite(spawn.y)).toBe(true);
  });

  test("back arm never exceeds physical limb lengths across all aim angles and draw ratios", () => {
    for (let deg = -90; deg <= 60; deg += 15) {
      const worldAimRad = (deg * Math.PI) / 180;
      const localAimRad = worldAimRad - getUpperBodyAimTilt(worldAimRad);

      for (const drawRatio of [0, 0.25, 0.5, 0.75, 1]) {
        const drawPullback = drawRatio * ELF_ARCHER_RIG.maxPullback;
        const { backShoulder, nock } = getArmGeometry(
          ELF_ARCHER_RIG,
          RECURVE_LONGBOW_CONFIG,
          STANDARD_ARROW_CONFIG,
          drawPullback,
          localAimRad,
          24,
          266,
          1,
        );
        const { elbow, hand } = solveBackDrawArm(
          backShoulder,
          nock,
          localAimRad,
          drawRatio,
        );
        const upperLen = Math.hypot(
          elbow.x - backShoulder.x,
          elbow.y - backShoulder.y,
        );
        const forearmLen = Math.hypot(hand.x - elbow.x, hand.y - elbow.y);

        expect(upperLen).toBeLessThanOrEqual(BACK_UPPER_ARM_LEN + 0.05);
        expect(forearmLen).toBeLessThanOrEqual(BACK_FOREARM_LEN + 0.05);

        // At full draw, elbow must stay behind the nock along the arrow line (never flip across bowstring)
        if (drawRatio === 1) {
          const alongArrow =
            (elbow.x - nock.x) * Math.cos(localAimRad) +
            (elbow.y - nock.y) * Math.sin(localAimRad);
          expect(alongArrow).toBeLessThan(0);
        }
      }
    }
  });
});
