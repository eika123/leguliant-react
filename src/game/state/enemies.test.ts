import { describe, expect, test } from "bun:test";
import {
  ARROW_DAMAGE_CONFIG,
  ENEMY_DEATH_DURATION_SEC,
  ENEMY_DEFINITIONS,
  FIRE_ARROW_CONFIG,
  RAM_CREW_CONFIG,
  applyArrowHits,
  applyMeleeHits,
  calculateArrowDamage,
  createEnemy,
  createInitialEnemies,
  getEnemyCenterX,
  getEnemyHitboxes,
  getRamPusherCount,
  stepBurningEnemies,
  stepEnemies,
  stepEnemy,
} from "./enemies";

describe("enemies state logic", () => {
  test("creates enemy resting on groundY with full HP", () => {
    const enemy = createEnemy("orc-1", "orc-grunt", 600, 500);
    const definition = ENEMY_DEFINITIONS["orc-grunt"];

    expect(enemy.hp).toBe(definition.maxHp);
    expect(enemy.maxHp).toBe(definition.maxHp);
    expect(enemy.state).toBe("running");
    expect(enemy.y + definition.heightPx - definition.groundOverlapPx).toBe(
      500,
    );
  });

  test("spawns initial orc grunt and cave troll inside stage bounds", () => {
    const enemies = createInitialEnemies(1280, 576, (min) => min);
    expect(enemies.map((enemy) => enemy.type)).toEqual([
      "orc-grunt",
      "cave-troll",
    ]);

    for (const enemy of enemies) {
      const definition = ENEMY_DEFINITIONS[enemy.type];
      expect(enemy.x).toBeGreaterThanOrEqual(0);
      expect(enemy.x + definition.widthPx).toBeLessThanOrEqual(1280);
    }
  });

  test("computes enemy-specific hitboxes for trolls and spiders", () => {
    const troll = createEnemy("troll-1", "cave-troll", 400, 500);
    const spider = createEnemy("spider-1", "forest-spider", 400, 500);

    const trollHitboxes = getEnemyHitboxes(troll, 500);
    const spiderHitboxes = getEnemyHitboxes(spider, 500);

    expect(trollHitboxes.body.height).toBeGreaterThan(
      spiderHitboxes.body.height,
    );
    expect(spiderHitboxes.body.width).toBeGreaterThan(
      spiderHitboxes.head.width,
    );
  });

  test("runs toward the elf and stops at stopDistancePx in attacking state", () => {
    const orc = createEnemy("orc-1", "orc-grunt", 300, 500);
    const archerCenterX = 80;

    const moved = stepEnemy(orc, archerCenterX, 0.5);
    expect(moved.x).toBeLessThan(orc.x);
    expect(moved.walkPhase).toBeGreaterThan(0);
    expect(moved.state).toBe("running");

    const closeOrc = createEnemy("orc-2", "orc-grunt", 100, 500);
    const stopped = stepEnemy(closeOrc, archerCenterX, 1);
    const expectedCenterX =
      archerCenterX + ENEMY_DEFINITIONS["orc-grunt"].stopDistancePx;
    expect(getEnemyCenterX(stopped)).toBeCloseTo(expectedCenterX, 5);
    expect(stopped.state).toBe("attacking");
  });

  test("scales arrow damage by impactPower and doubles for headshots", () => {
    expect(calculateArrowDamage(0, "body")).toBe(
      ARROW_DAMAGE_CONFIG.minBodyDamage,
    );
    expect(calculateArrowDamage(1, "body")).toBe(
      ARROW_DAMAGE_CONFIG.maxBodyDamage,
    );
    expect(calculateArrowDamage(1, "head")).toBe(
      ARROW_DAMAGE_CONFIG.maxBodyDamage *
        ARROW_DAMAGE_CONFIG.headshotMultiplier,
    );
  });

  test("applies hit events and removes defeated enemies", () => {
    const orc = createEnemy("orc-1", "orc-grunt", 400, 500);
    const troll = createEnemy("troll-1", "cave-troll", 600, 500);

    const result = applyArrowHits(
      [orc, troll],
      [
        {
          arrowId: 1,
          targetId: "orc-1",
          hitZone: "head",
          impactPower: 1,
          isFireArrow: false,
        },
        {
          arrowId: 2,
          targetId: "troll-1",
          hitZone: "body",
          impactPower: 1,
          isFireArrow: false,
        },
        {
          arrowId: 3,
          targetId: "missing",
          hitZone: "body",
          impactPower: 1,
          isFireArrow: false,
        },
      ],
    );

    expect(result.defeatedEnemyIds).toEqual(["orc-1"]);
    expect(result.enemies.length).toBe(2);
    const dyingOrc = result.enemies.find((enemy) => enemy.id === "orc-1")!;
    expect(dyingOrc.state).toBe("dead");
    expect(dyingOrc.hp).toBe(0);

    const survivingTroll = result.enemies.find(
      (enemy) => enemy.id === "troll-1",
    )!;
    expect(survivingTroll.hp).toBe(
      troll.maxHp - ARROW_DAMAGE_CONFIG.maxBodyDamage,
    );

    const fadedOut = stepEnemies(result.enemies, 80, ENEMY_DEATH_DURATION_SEC);
    expect(fadedOut.enemies.map((enemy) => enemy.id)).toEqual(["troll-1"]);
    expect(result.appliedHits).toEqual([
      {
        targetId: "orc-1",
        damage: 120,
        isCrit: true,
        isFire: false,
        x: getEnemyCenterX(orc),
        y: orc.y,
      },
      {
        targetId: "troll-1",
        damage: 60,
        isCrit: false,
        isFire: false,
        x: getEnemyCenterX(troll),
        y: troll.y,
      },
    ]);
  });

  test("applies melee damage to hit enemies and removes defeated ones", () => {
    const orc = createEnemy("orc-1", "orc-grunt", 150, 500);
    const woundedOrc = { ...orc, hp: 30 };

    const result = applyMeleeHits([woundedOrc], ["orc-1"], 38);
    expect(result.defeatedEnemyIds).toEqual(["orc-1"]);
    expect(result.enemies.length).toBe(1);
    expect(result.enemies[0]!.state).toBe("dead");
    expect(result.enemies[0]!.hp).toBe(0);
    expect(result.appliedHits).toEqual([
      {
        targetId: "orc-1",
        damage: 38,
        isCrit: false,
        x: getEnemyCenterX(woundedOrc),
        y: woundedOrc.y,
      },
    ]);
  });

  test("swings at the elf when in range and deals damage once per swing", () => {
    const definition = ENEMY_DEFINITIONS["orc-grunt"];
    const archerCenterX = 80;
    const orcAtRange = createEnemy(
      "orc-1",
      "orc-grunt",
      archerCenterX + definition.stopDistancePx - definition.widthPx / 2,
      500,
    );

    const swingStart = stepEnemies([orcAtRange], archerCenterX, 0.05);
    expect(swingStart.enemies[0]!.isSwinging).toBe(true);
    expect(swingStart.playerDamage).toBe(0);

    const hitStep = stepEnemies(
      swingStart.enemies,
      archerCenterX,
      definition.attackDurationSec * 0.5,
    );
    expect(hitStep.playerDamage).toBe(definition.attackDamage);
    expect(hitStep.enemies[0]!.hasDealtAttackDamage).toBe(true);

    // No duplicate damage during the same swing
    const followUp = stepEnemies(hitStep.enemies, archerCenterX, 0.05);
    expect(followUp.playerDamage).toBe(0);
  });

  test("battering ram only advances when pushed by living trolls and releases pushers if destroyed", () => {
    const ram = createEnemy("ram-1", "battering-ram", 800, 576);
    const unpushed = stepEnemies([ram], 250, 1);
    expect(unpushed.enemies[0]!.x).toBe(800);
    expect(getRamPusherCount([ram], ram.id)).toBe(0);

    const pusher1 = {
      ...createEnemy("troll-1", "cave-troll", 952, 576),
      pushedRamId: ram.id,
      ramPushSlotIndex: 0,
    };
    const pusher2 = {
      ...createEnemy("troll-2", "cave-troll", 1006, 576),
      pushedRamId: ram.id,
      ramPushSlotIndex: 1,
    };

    const onePusherStep = stepEnemies([pusher1, ram], 250, 1);
    const ramAfterOne = onePusherStep.enemies.find((e) => e.id === ram.id)!;
    expect(ramAfterOne.x).toBeCloseTo(
      800 - RAM_CREW_CONFIG.speedPerPusherPxPerSec,
      5,
    );

    const twoPusherStep = stepEnemies([pusher1, pusher2, ram], 250, 1);
    const ramAfterTwo = twoPusherStep.enemies.find((e) => e.id === ram.id)!;
    const troll1After = twoPusherStep.enemies.find((e) => e.id === pusher1.id)!;
    expect(ramAfterTwo.x).toBeCloseTo(
      800 - RAM_CREW_CONFIG.speedPerPusherPxPerSec * 2,
      5,
    );
    expect(troll1After.x).toBeCloseTo(
      ramAfterTwo.x + RAM_CREW_CONFIG.slotOffsetsPx[0]!,
      5,
    );

    // If the ram is destroyed, surviving trolls release and charge on foot
    const deadRam = { ...ram, hp: 0, state: "dead" as const };
    const afterRamDeath = stepEnemies([pusher1, deadRam], 250, 0.5);
    const releasedTroll = afterRamDeath.enemies.find(
      (e) => e.id === pusher1.id,
    )!;
    expect(releasedTroll.pushedRamId).toBeUndefined();
    expect(releasedTroll.x).toBeLessThan(pusher1.x);
  });

  test("battering ram is immune to normal arrows and catches fire from fire arrows", () => {
    const ram = createEnemy("ram-1", "battering-ram", 800, 576);

    const normalHit = applyArrowHits(
      [ram],
      [
        {
          arrowId: 1,
          targetId: "ram-1",
          hitZone: "body",
          impactPower: 1,
          isFireArrow: false,
        },
      ],
    );
    expect(normalHit.enemies[0]!.hp).toBe(ram.maxHp);
    expect(normalHit.enemies[0]!.isBurning).toBeFalsy();
    expect(normalHit.appliedHits[0]!.isImmune).toBe(true);

    // Force ignition roll to succeed (0 < ignitionChance)
    const fireHit = applyArrowHits(
      [ram],
      [
        {
          arrowId: 2,
          targetId: "ram-1",
          hitZone: "body",
          impactPower: 1,
          isFireArrow: true,
        },
      ],
      () => 0,
    );
    const burningRam = fireHit.enemies[0]!;
    expect(burningRam.hp).toBeLessThan(ram.maxHp);
    expect(burningRam.isBurning).toBe(true);
    expect(burningRam.burnRemainingSec).toBe(FIRE_ARROW_CONFIG.burnDurationSec);

    const burnStep = stepBurningEnemies([burningRam], 1);
    expect(burnStep.enemies[0]!.hp).toBe(
      burningRam.hp - FIRE_ARROW_CONFIG.burnDamagePerSec,
    );
    expect(burnStep.burnHits[0]!.isFire).toBe(true);
  });
});
