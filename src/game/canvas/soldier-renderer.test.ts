import { describe, expect, test } from "bun:test";
import {
  ELF_SOLDIER_RIG,
  computeCloakRunPose,
  computeHairRunPose,
  computeSkirtStripTransforms,
  getSoldierShoulder,
} from "./soldier-renderer";

describe("soldier-renderer pose math", () => {
  test("narrows shoulder offset symmetrically around spine center when running", () => {
    const standingFront = getSoldierShoulder(
      24,
      266,
      ELF_SOLDIER_RIG.frontShoulderRatio,
      ELF_SOLDIER_RIG,
      1,
    );
    const runningFront = getSoldierShoulder(
      24,
      266,
      ELF_SOLDIER_RIG.frontShoulderRatio,
      ELF_SOLDIER_RIG,
      0.64,
    );
    const spineX =
      24 + ELF_SOLDIER_RIG.width * ELF_SOLDIER_RIG.spineCenterRatioX;

    expect(runningFront.y).toBe(standingFront.y);
    expect(runningFront.x - spineX).toBeCloseTo(
      (standingFront.x - spineX) * 0.64,
      5,
    );
  });

  test("computes forward vs backpedaling cloak and hair poses periodically", () => {
    const forwardCloak = computeCloakRunPose(0.25, false);
    const backpedalCloak = computeCloakRunPose(0.25, true);
    expect(forwardCloak.rotationRad).toBeGreaterThan(
      backpedalCloak.rotationRad,
    );
    expect(computeCloakRunPose(0, false)).toEqual(
      computeCloakRunPose(1, false),
    );

    const forwardHair = computeHairRunPose(0.25, false);
    const backpedalHair = computeHairRunPose(0.25, true);
    expect(forwardHair.rotationRad).toBeGreaterThan(backpedalHair.rotationRad);
    expect(computeHairRunPose(0, false).rotationRad).toBeCloseTo(
      computeHairRunPose(1, false).rotationRad,
      5,
    );
  });

  test("flares skirt strips outward from waist to hem with zero sway at neutral stride", () => {
    const strips = computeSkirtStripTransforms(0.64, 0);
    expect(strips.length).toBe(8);
    expect(strips[0]!.scaleX).toBeGreaterThan(0.64);
    expect(strips[strips.length - 1]!.scaleX).toBeGreaterThan(
      strips[0]!.scaleX,
    );
    expect(strips[strips.length - 1]!.shiftX).toBeCloseTo(0, 5);
    expect(strips[0]!.overlapPx).toBeGreaterThan(0);
    expect(strips[strips.length - 1]!.overlapPx).toBe(0);
  });
});
