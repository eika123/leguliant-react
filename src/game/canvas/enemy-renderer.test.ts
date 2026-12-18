import { describe, expect, test } from "bun:test";
import {
  HUMANOID_ENEMY_RIGS,
  computeEnemyRunArmTarget,
  computeEnemySwingPose,
  isHumanoidEnemyType,
} from "./enemy-renderer";
import {
  computeRunLegPose,
  samplePelvisBob,
  solveTwoBoneIK,
} from "./run-cycle";

describe("enemy-renderer kinematics", () => {
  test("classifies orcs and trolls as humanoid and spiders as non-humanoid", () => {
    expect(isHumanoidEnemyType("orc-grunt")).toBe(true);
    expect(isHumanoidEnemyType("orc-berserker")).toBe(true);
    expect(isHumanoidEnemyType("cave-troll")).toBe(true);
    expect(isHumanoidEnemyType("moss-troll")).toBe(true);
    expect(isHumanoidEnemyType("forest-spider")).toBe(false);
    expect(isHumanoidEnemyType("venom-spider")).toBe(false);
  });

  test("running arm target is periodic and stays inside physical reach", () => {
    const shoulder = { x: 200, y: 300 };
    const reach = 26;
    const p0 = computeEnemyRunArmTarget(shoulder, 0, 0, reach);
    const p1 = computeEnemyRunArmTarget(shoulder, 1, 0, reach);
    expect(p1.x).toBeCloseTo(p0.x, 5);
    expect(p1.y).toBeCloseTo(p0.y, 5);

    for (let i = 0; i < 20; i++) {
      const target = computeEnemyRunArmTarget(shoulder, i / 20, 0, reach);
      const dist = Math.hypot(target.x - shoulder.x, target.y - shoulder.y);
      expect(dist).toBeLessThanOrEqual(reach + 0.01);
    }
  });

  test("weapon swing raises hand on wind-up and drives forward-down on strike", () => {
    const shoulder = { x: 200, y: 300 };
    const reach = 30;
    const windup = computeEnemySwingPose(shoulder, 0.35, reach);
    const strike = computeEnemySwingPose(shoulder, 0.58, reach);

    expect(windup.hand.y).toBeLessThan(shoulder.y);
    expect(strike.hand.x).toBeLessThan(shoulder.x - reach * 0.5);
    expect(strike.hand.y).toBeGreaterThan(shoulder.y);
  });

  test("all humanoid enemy rigs preserve finite 2-bone IK leg and arm lengths", () => {
    for (const rig of Object.values(HUMANOID_ENEMY_RIGS)) {
      const hip = {
        x: rig.width * rig.runHipRatio.x,
        y: rig.height * rig.runHipRatio.y,
      };
      const shoulder = {
        x: rig.width * rig.frontShoulderRatio.x,
        y: rig.height * rig.frontShoulderRatio.y,
      };
      const reach = rig.upperArmLength + rig.forearmLength - 1;

      for (let i = 0; i < 10; i++) {
        const phase = i / 10;
        const bob = samplePelvisBob(phase);
        const groundAnkleY =
          rig.groundOffsetY - rig.ankleHeightAboveGround - bob;
        const legPose = computeRunLegPose(
          hip,
          groundAnkleY,
          rig.runThighLength,
          rig.runShinLength,
          phase,
        );
        expect(Number.isFinite(legPose.knee.x)).toBe(true);
        expect(Number.isFinite(legPose.ankle.y)).toBe(true);

        const swingPose = computeEnemySwingPose(shoulder, phase, reach);
        const armIK = solveTwoBoneIK(
          shoulder,
          swingPose.hand,
          rig.upperArmLength,
          rig.forearmLength,
          -1,
        );
        const upperLen = Math.hypot(
          armIK.knee.x - shoulder.x,
          armIK.knee.y - shoulder.y,
        );
        expect(upperLen).toBeCloseTo(rig.upperArmLength, 1);
      }
    }
  });
});
