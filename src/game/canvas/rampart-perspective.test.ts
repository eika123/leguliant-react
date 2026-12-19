import { describe, expect, test } from "bun:test";
import { ELF_ARCHER_RIG } from "./archer-renderer";
import {
  RAMPART_PERSPECTIVE_CONFIG,
  getRampartArcherPlacement,
  projectGateFacePoint,
  projectRampartDepth,
} from "./rampart-perspective";

describe("rampart-perspective projection", () => {
  const groundY = 576;

  test("scales monotonically downward from foreground to bastion tower", () => {
    const near = projectRampartDepth(0, groundY);
    const mid = projectRampartDepth(0.5, groundY);
    const far = projectRampartDepth(1, groundY);

    expect(near.scale).toBeCloseTo(1, 5);
    expect(far.scale).toBeCloseTo(
      RAMPART_PERSPECTIVE_CONFIG.nearZ / RAMPART_PERSPECTIVE_CONFIG.farZ,
      5,
    );
    expect(mid.scale).toBeLessThan(near.scale);
    expect(mid.scale).toBeGreaterThan(far.scale);

    // Projective foreshortening compresses the far half more than the near half.
    const nearStepX = mid.outerEdgeX - near.outerEdgeX;
    const farStepX = far.outerEdgeX - mid.outerEdgeX;
    expect(farStepX).toBeLessThan(nearStepX);
  });

  test("keeps walkway deck strictly above wall base across the entire rampart", () => {
    for (const depthT of [0, 0.25, 0.5, 0.75, 1]) {
      const slice = projectRampartDepth(depthT, groundY);
      expect(slice.deckY).toBeLessThan(slice.baseY);
      expect(slice.innerEdgeX).toBeLessThan(slice.outerEdgeX);
    }

    const basePoint = projectGateFacePoint(0.2, 0, groundY);
    const topPoint = projectGateFacePoint(0.2, 1, groundY);
    expect(basePoint.x).toBeCloseTo(topPoint.x, 5);
    expect(topPoint.y).toBeLessThan(basePoint.y);
  });

  test("places archers inside the walkway with feet grounded on deckY", () => {
    for (const depthT of [0.1, 0.4, 0.8]) {
      const slice = projectRampartDepth(depthT, groundY);
      const placement = getRampartArcherPlacement(
        depthT,
        groundY,
        ELF_ARCHER_RIG.width,
        ELF_ARCHER_RIG.groundOffsetY,
      );
      const footCenterX = placement.x + ELF_ARCHER_RIG.width / 2;
      const feetY = placement.y + ELF_ARCHER_RIG.groundOffsetY;

      expect(footCenterX).toBeGreaterThan(slice.innerEdgeX);
      expect(footCenterX).toBeLessThan(slice.outerEdgeX);
      expect(feetY).toBeCloseTo(slice.deckY, 5);
      expect(placement.scale).toBeCloseTo(slice.scale, 5);
    }
  });
});
