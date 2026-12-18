import { describe, expect, test } from "bun:test";
import {
  computeRunLegPose,
  sampleFootTrajectory,
  samplePelvisBob,
  solveTwoBoneIK,
} from "./run-cycle";

const HIP = { x: 100, y: 200 };
const THIGH_LEN = 26;
const SHIN_LEN = 24;
const GROUND_ANKLE_Y = HIP.y + 46.5;

describe("run-cycle kinematics", () => {
  test("preserves exact thigh and shin lengths across full cycle", () => {
    for (let i = 0; i < 50; i++) {
      const phase = i / 50;
      const bob = samplePelvisBob(phase);
      const pose = computeRunLegPose(
        HIP,
        GROUND_ANKLE_Y - bob,
        THIGH_LEN,
        SHIN_LEN,
        phase,
      );

      const actualThigh = Math.hypot(pose.knee.x - HIP.x, pose.knee.y - HIP.y);
      const actualShin = Math.hypot(
        pose.ankle.x - pose.knee.x,
        pose.ankle.y - pose.knee.y,
      );

      expect(actualThigh).toBeCloseTo(THIGH_LEN, 1);
      expect(actualShin).toBeCloseTo(SHIN_LEN, 1);
    }
  });

  test("draw angles match drawLimbSegment coordinate convention", () => {
    for (let i = 0; i < 20; i++) {
      const phase = i / 20;
      const pose = computeRunLegPose(
        HIP,
        GROUND_ANKLE_Y,
        THIGH_LEN,
        SHIN_LEN,
        phase,
      );

      const drawnKneeX = HIP.x - Math.sin(pose.thighAngle) * THIGH_LEN;
      const drawnKneeY = HIP.y + Math.cos(pose.thighAngle) * THIGH_LEN;
      expect(drawnKneeX).toBeCloseTo(pose.knee.x, 4);
      expect(drawnKneeY).toBeCloseTo(pose.knee.y, 4);

      const drawnAnkleX = pose.knee.x - Math.sin(pose.shinAngle) * SHIN_LEN;
      const drawnAnkleY = pose.knee.y + Math.cos(pose.shinAngle) * SHIN_LEN;
      expect(drawnAnkleX).toBeCloseTo(pose.ankle.x, 4);
      expect(drawnAnkleY).toBeCloseTo(pose.ankle.y, 4);
    }
  });

  test("knee always bends forward (+x side of hip-to-ankle line)", () => {
    for (let i = 0; i < 50; i++) {
      const phase = i / 50;
      const pose = computeRunLegPose(
        HIP,
        GROUND_ANKLE_Y,
        THIGH_LEN,
        SHIN_LEN,
        phase,
      );

      // In canvas coords (+x right, +y down), cross product (hip->ankle) x (hip->knee)
      // is negative when knee is on the +x (forward) side of the hip->ankle vector.
      const ax = pose.ankle.x - HIP.x;
      const ay = pose.ankle.y - HIP.y;
      const kx = pose.knee.x - HIP.x;
      const ky = pose.knee.y - HIP.y;
      const cross = ax * ky - ay * kx;

      expect(cross).toBeLessThanOrEqual(0.01);
    }
  });

  test("plants foot on ground during stance without clipping underground", () => {
    for (const phase of [0.0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4]) {
      const foot = sampleFootTrajectory(phase);
      expect(foot.lift).toBeGreaterThanOrEqual(0);
      expect(foot.lift).toBeLessThanOrEqual(1.1);
    }

    // Stance foot travels monotonically backward from contact (0.0) to kick-off (0.4)
    const contact = sampleFootTrajectory(0.0);
    const midStance = sampleFootTrajectory(0.2);
    const kickOff = sampleFootTrajectory(0.4);
    expect(contact.x).toBeGreaterThan(midStance.x);
    expect(midStance.x).toBeGreaterThan(kickOff.x);
  });

  test("kicks off behind hip with toe pitched down", () => {
    const kickOff = sampleFootTrajectory(0.4);
    expect(kickOff.x).toBeLessThanOrEqual(-18);
    expect(kickOff.bootAngle).toBeGreaterThan(0.4);
  });

  test("lifts thigh high in front during high-knee drive and reaches forward", () => {
    const standingKneeY = HIP.y + THIGH_LEN;
    const drivePose = computeRunLegPose(
      HIP,
      GROUND_ANKLE_Y,
      THIGH_LEN,
      SHIN_LEN,
      0.78,
    );
    expect(drivePose.knee.x).toBeGreaterThan(HIP.x + 12);
    expect(drivePose.knee.y).toBeLessThan(standingKneeY - 4);

    const reachFoot = sampleFootTrajectory(0.9);
    expect(reachFoot.x).toBeGreaterThanOrEqual(18);
    expect(reachFoot.lift).toBeGreaterThan(4);
  });

  test("trajectory and pelvis bob are smoothly periodic", () => {
    const f0 = sampleFootTrajectory(0);
    const f1 = sampleFootTrajectory(1);
    expect(f1.x).toBeCloseTo(f0.x, 5);
    expect(f1.lift).toBeCloseTo(f0.lift, 5);
    expect(f1.bootAngle).toBeCloseTo(f0.bootAngle, 5);

    expect(samplePelvisBob(0)).toBeCloseTo(samplePelvisBob(0.5), 5);
    expect(samplePelvisBob(0)).toBeCloseTo(samplePelvisBob(1.0), 5);
    // Down/compression at mid-stance (+y) vs airborne launch after kick-off (-y)
    expect(samplePelvisBob(0.17)).toBeGreaterThan(2.5);
    expect(samplePelvisBob(0.42)).toBeLessThan(-2.5);
  });

  test("clamps unreachable IK targets cleanly without NaN", () => {
    const far = solveTwoBoneIK(HIP, { x: HIP.x + 200, y: HIP.y + 200 }, 26, 24);
    expect(Number.isFinite(far.knee.x)).toBe(true);
    expect(Number.isFinite(far.ankle.y)).toBe(true);
    expect(Number.isFinite(far.thighAngle)).toBe(true);
    expect(Number.isFinite(far.shinAngle)).toBe(true);
  });
});
