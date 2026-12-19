import { describe, expect, test } from "bun:test";
import { createEnemy } from "./enemies";
import {
  LEVEL_CONFIGS,
  createInitialAllies,
  createLevelEnemies,
  getArcherFloorY,
  hasBatteringRamBreachedWall,
  isBatteringRamDestroyed,
  stepAllyArchers,
} from "./levels";

describe("levels and wall defense logic", () => {
  const wallLevel = LEVEL_CONFIGS["wall-defense"];
  const fieldLevel = LEVEL_CONFIGS["field-skirmish"];

  test("positions wall-defense archers above groundY and spawns battering ram + escorts", () => {
    const groundY = 576;
    expect(getArcherFloorY(wallLevel, groundY)).toBe(
      groundY - wallLevel.wallHeightPx,
    );
    expect(getArcherFloorY(fieldLevel, groundY)).toBe(groundY);

    const enemies = createLevelEnemies(wallLevel, 1280, groundY);
    const ram = enemies.find((enemy) => enemy.type === "battering-ram");
    expect(ram).toBeDefined();
    const pushers = enemies.filter((enemy) => enemy.pushedRamId === ram?.id);
    expect(pushers.length).toBe(2);
    expect(pushers.every((enemy) => enemy.type === "cave-troll")).toBe(true);
  });

  test("detects battering ram wall breach and ram destruction cleanly", () => {
    const farRam = createEnemy("ram-1", "battering-ram", 800, 576);
    expect(hasBatteringRamBreachedWall([farRam], wallLevel)).toBe(false);
    expect(isBatteringRamDestroyed([farRam], wallLevel)).toBe(false);

    const nearRam = createEnemy(
      "ram-1",
      "battering-ram",
      wallLevel.wallWidthPx + wallLevel.gateDangerBufferPx,
      576,
    );
    expect(hasBatteringRamBreachedWall([nearRam], wallLevel)).toBe(true);

    const deadRam = { ...farRam, hp: 0, state: "dead" as const };
    expect(isBatteringRamDestroyed([deadRam], wallLevel)).toBe(true);
  });

  test("fellow wall archers draw and fire arrows at the battering ram", () => {
    const allies = createInitialAllies(wallLevel, 576);
    expect(allies.length).toBe(7);
    expect(allies[0]!.hairFilter).not.toBe(allies[1]!.hairFilter);
    expect(allies[0]!.bodyFilter).not.toBe(allies[1]!.bodyFilter);
    // Perspective foreshortening: deeper elves along the rampart render smaller and higher.
    expect(allies[6]!.scale).toBeLessThan(allies[0]!.scale);
    expect(allies[6]!.y).toBeLessThan(allies[0]!.y);

    const ram = createEnemy("ram-1", "battering-ram", 900, 576);
    const startDraw = stepAllyArchers(
      [{ ...allies[0]!, cooldownSec: 0 }],
      [ram],
      0.1,
    );
    expect(startDraw.allies[0]!.isCharging).toBe(true);
    expect(startDraw.firedShots).toEqual([]);

    const release = stepAllyArchers(
      startDraw.allies,
      [ram],
      allies[0]!.drawDurationSec + 0.1,
    );
    expect(release.firedShots.length).toBe(1);
    expect(release.firedShots[0]!.scale).toBeCloseTo(allies[0]!.scale, 5);
    expect(release.allies[0]!.isCharging).toBe(false);
  });
});
