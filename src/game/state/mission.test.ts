import { describe, expect, test } from "bun:test";
import {
  MISSION_CONFIG,
  createInitialMissionState,
  formatMissionClock,
  getCurrentSpawnIntervalSec,
  getEnemyPoolForProgress,
  stepMission,
} from "./mission";

describe("mission timer and spawn director", () => {
  test("shortens spawn interval monotonically as mission progresses", () => {
    const startInterval = getCurrentSpawnIntervalSec(0);
    const midInterval = getCurrentSpawnIntervalSec(0.5);
    const endInterval = getCurrentSpawnIntervalSec(1);

    expect(startInterval).toBeCloseTo(
      MISSION_CONFIG.initialSpawnIntervalSec,
      5,
    );
    expect(endInterval).toBeCloseTo(MISSION_CONFIG.minSpawnIntervalSec, 5);
    expect(midInterval).toBeLessThan(startInterval);
    expect(endInterval).toBeLessThan(midInterval);
  });

  test("escalates enemy roster across early, mid, and late phases", () => {
    const early = getEnemyPoolForProgress(0.1);
    const mid = getEnemyPoolForProgress(0.5);
    const late = getEnemyPoolForProgress(0.9);

    expect(early).toContain("orc-grunt");
    expect(early).not.toContain("moss-troll");
    expect(mid).toContain("cave-troll");
    expect(late).toContain("moss-troll");
    expect(late).toContain("venom-spider");
  });

  test("spawns enemies when cooldown expires and respects maxActiveEnemies", () => {
    const readyState = {
      ...createInitialMissionState(),
      spawnCooldownSec: 0.05,
    };

    const spawned = stepMission(readyState, 0.1, 2, true, () => 0);
    expect(spawned.spawnType).toBe("orc-grunt");
    expect(spawned.state.nextEnemyId).toBe(readyState.nextEnemyId + 1);
    expect(spawned.state.spawnCooldownSec).toBeGreaterThan(0);

    const capped = stepMission(
      readyState,
      0.1,
      MISSION_CONFIG.maxActiveEnemies,
      true,
      () => 0,
    );
    expect(capped.spawnType).toBeNull();
  });

  test("transitions to victory at 0s and defeated when player falls", () => {
    const almostDone = {
      ...createInitialMissionState(),
      elapsedSec: MISSION_CONFIG.durationSec - 0.1,
      remainingSec: 0.1,
    };
    const won = stepMission(almostDone, 0.5, 1, true);
    expect(won.state.status).toBe("victory");
    expect(won.state.remainingSec).toBe(0);
    expect(won.spawnType).toBeNull();

    const lost = stepMission(createInitialMissionState(), 0.1, 1, false);
    expect(lost.state.status).toBe("defeated");
    expect(lost.spawnType).toBeNull();
  });

  test("formats mission clock as M:SS", () => {
    expect(formatMissionClock(120)).toBe("2:00");
    expect(formatMissionClock(64.2)).toBe("1:05");
    expect(formatMissionClock(0)).toBe("0:00");
  });
});
