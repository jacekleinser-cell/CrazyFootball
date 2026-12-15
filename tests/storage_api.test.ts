import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

// Install global localStorage before loading storage module
const mockStorage = createMemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  configurable: true,
});

const storageMod = await import('../src/utils/storage');
const { INITIAL_TEAMS } = await import('../src/data/teams');
const { createApiApp } = await import('../server');

test('all 6 career save slots isolate saves, settings, and resist corruption', () => {
  mockStorage.clear();

  for (let slot = 1; slot <= 6; slot++) {
    const team = INITIAL_TEAMS[(slot - 1) % INITIAL_TEAMS.length];
    const career = storageMod.createNewCareer(slot, team.id, `Coach ${slot}`);
    storageMod.saveCareer(career);
    storageMod.saveSettings(
      {
        ...storageMod.DEFAULT_SETTINGS,
        difficulty: slot % 2 === 0 ? 'All-Star' : 'Rookie',
        soundVolume: 40 + slot,
      },
      slot
    );
  }

  const slots = storageMod.listSaveSlots();
  assert.equal(slots.length, 6);
  for (let slot = 1; slot <= 6; slot++) {
    const loaded = storageMod.loadCareer(slot);
    assert.ok(loaded, `Slot ${slot} failed to load`);
    assert.equal(loaded.coachName, `Coach ${slot}`);
    assert.equal(loaded.schedule.length, 272);

    const s = storageMod.getSettings(slot);
    assert.equal(s.soundVolume, 40 + slot);
    assert.equal(s.difficulty, slot % 2 === 0 ? 'All-Star' : 'Rookie');
  }

  // Simulate localStorage corruption on Slot 2 key while leaving good in-memory cache intact
  mockStorage.setItem('crazyfootball_slot_2', '{CORRUPT_NOT_JSON');
  const recovered = storageMod.loadCareer(2);
  assert.ok(recovered, 'Corrupted raw storage must recover cleanly from cache without crashing');
  assert.equal(recovered.coachName, 'Coach 2');

  // Verify fast per-play live snapshot persistence & load reattachment
  const slot3Career = storageMod.loadCareer(3)!;
  slot3Career.inProgressMatch = {
    matchId: 'w1-match',
    week: 1,
    homeTeamId: slot3Career.userTeamId,
    awayTeamId: INITIAL_TEAMS[1].id,
    weather: 'CLEAR',
    ballStyle: 'CLASSIC',
    gameplan: 'BALANCED',
    difficulty: 'Pro',
  };
  storageMod.saveCareer(slot3Career);
  storageMod.saveCareerLiveMatchSnapshot(3, {
    quarter: 2,
    timeRemaining: 95,
    playClock: 25,
    homeScore: 14,
    awayScore: 7,
    homeTimeouts: 3,
    awayTimeouts: 2,
    possession: 'HOME',
    down: 2,
    distance: 4,
    lineOfScrimmage: 52,
    firstDownLine: 56,
    weather: 'CLEAR',
  });
  const reloaded3 = storageMod.loadCareer(3);
  assert.equal(reloaded3?.inProgressMatch?.liveState?.homeScore, 14);
  assert.equal(reloaded3?.inProgressMatch?.liveState?.quarter, 2);
  storageMod.clearCareerLiveMatchSnapshot(3);
  assert.equal(storageMod.loadCareerLiveMatchSnapshot(3), null);

  // Verify CF3 backup export & tamper detection
  const backupCode = storageMod.exportCareerBackupCode(1);
  assert.ok(backupCode.startsWith('CF3:'), 'Expected CF3: signed backup token');
  const importRes = storageMod.importCareerFromJson(5, backupCode);
  assert.equal(importRes.ok, true, 'Valid CF3 token should import cleanly into target slot');
  const importedSlot5 = storageMod.loadCareer(5);
  assert.ok(importedSlot5);
  assert.equal(importedSlot5.slotId, 5);
  assert.equal(importedSlot5.coachName, 'Coach 1');

  const tampered = `${backupCode.slice(0, -4)}XXXX`;
  const tamperedRes = storageMod.importCareerFromJson(5, tampered);
  assert.equal(tamperedRes.ok, false);
  assert.match(tamperedRes.error || '', /tamper|signature|corrupt/i);
});

test('repairCareerScheduleIfNeeded fixes corrupt non-2026 schedule without losing franchise', () => {
  const team = INITIAL_TEAMS[0];
  const broken = storageMod.createNewCareer(3, team.id, 'Coach Repair');
  broken.season = 2028;
  broken.schedule = broken.schedule.slice(0, 120); // Corrupted incomplete schedule

  const res = storageMod.repairCareerScheduleIfNeeded(broken);
  assert.equal(res.repaired, true);
  assert.equal(res.career.schedule.length, 272);
});

test('Express API server runs cleanly and responds to health check', async () => {
  const app = createApiApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string; engine: string };
    assert.equal(healthJson.status, 'ok');
    assert.match(healthJson.engine, /CRAZYFOOTBALL/i);
  } finally {
    server.close();
  }
});

test('default settings disable on-screen controls and crazyjace unlocks only targeted slot', () => {
  mockStorage.clear();
  assert.equal(storageMod.DEFAULT_SETTINGS.onScreenControls, false);

  const s1 = storageMod.createNewCareer(1, INITIAL_TEAMS[0].id, 'Coach One');
  const s2 = storageMod.createNewCareer(2, INITIAL_TEAMS[1].id, 'Coach Two');
  storageMod.saveCareer(s1);
  storageMod.saveCareer(s2);

  const res = storageMod.redeemSecretCode('crazyjace', 1);
  assert.equal(res.ok, true);
  assert.equal(storageMod.isUnlimitedCrazers(1), true);
  assert.equal(storageMod.isUnlimitedCrazers(2), false);
});
