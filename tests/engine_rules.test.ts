import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TEAMS } from '../src/data/teams';
import { FootballGameEngine, PLAYBOOK, type MatchState } from '../src/game/engine';
import type { Player } from '../src/types';

function installHeadlessBrowserShims() {
  const g = globalThis as Record<string, unknown>;
  if (!g.window) {
    g.window = {
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      AudioContext: undefined,
      webkitAudioContext: undefined,
    };
  }
  if (!g.requestAnimationFrame) {
    g.requestAnimationFrame = () => 1;
  }
  if (!g.cancelAnimationFrame) {
    g.cancelAnimationFrame = () => {};
  }
}

function createMockCanvas() {
  const gradStub = { addColorStop: () => {} };
  const fakeCtx = {
    imageSmoothingEnabled: false,
    clearRect: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    ellipse: () => {},
    fill: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    fillText: () => {},
    measureText: () => ({ width: 0 }),
    setLineDash: () => {},
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    drawImage: () => {},
  };
  return {
    width: 960,
    height: 368,
    getContext: () => fakeCtx,
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 368 }),
  } as unknown as HTMLCanvasElement;
}

function createTestMatchState(): MatchState {
  const homeTeam = structuredClone(INITIAL_TEAMS[0]);
  const awayTeam = structuredClone(INITIAL_TEAMS[1]);
  return {
    homeTeam,
    awayTeam,
    userTeamId: homeTeam.id,
    isUserHome: true,
    possession: 'HOME',
    quarter: 1,
    timeRemaining: 180,
    playClock: 40,
    quarterLengthMin: 3,
    down: 1,
    distance: 10,
    lineOfScrimmage: 25,
    firstDownLine: 35,
    stadiumType: homeTeam.stadiumType || 'OPEN',
    driveYards: 0,
    homeScore: 0,
    awayScore: 0,
    homeTimeouts: 3,
    awayTimeouts: 3,
    homeOffPlayDesignsLeft: 2,
    awayOffPlayDesignsLeft: 2,
    homeDefPlayDesignsLeft: 2,
    awayDefPlayDesignsLeft: 2,
    isClockStopped: true,
    isPlayoff: false,
    weather: 'CLEAR',
    difficulty: 'Pro',
    phase: 'PRE_PLAY',
    lastPlayResultText: 'READY',
    currentDrivePlays: 0,
    ballStyle: 'CLASSIC',
    gameplan: 'BALANCED',
    gameSpeed: 1.0,
    alternateFieldSides: true,
    showPassGuide: true,
    selectedPlay: PLAYBOOK[0],
  };
}

test('FootballGameEngine enforces mid-match difficulty lock until GAME_OVER', () => {
  installHeadlessBrowserShims();
  const engine = new FootballGameEngine(createMockCanvas(), createTestMatchState());
  try {
    assert.equal(engine.state.difficulty, 'Pro');
    assert.equal(engine.state.phase, 'COIN_FLIP');

    // Attempt mid-match difficulty mutation during COIN_FLIP -> ignored
    engine.setDifficulty('Rookie');
    assert.equal(engine.state.difficulty, 'Pro');

    // Attempt during PRE_PLAY -> ignored
    engine.state.phase = 'PRE_PLAY';
    engine.setDifficulty('Legend');
    assert.equal(engine.state.difficulty, 'Pro');

    // Finish match -> GAME_OVER unlocks difficulty change
    engine.state.phase = 'ENDING_CELEBRATION';
    engine.finishEndGameCelebration();
    assert.equal(engine.state.phase, 'GAME_OVER');

    engine.setDifficulty('All-Star');
    assert.equal(engine.state.difficulty, 'All-Star');
  } finally {
    engine.stop();
  }
});

test('FootballGameEngine scales quarter clock cleanly and validates allowed lengths [1, 2, 3, 5]', () => {
  installHeadlessBrowserShims();
  const engine = new FootballGameEngine(createMockCanvas(), createTestMatchState());
  try {
    engine.state.phase = 'PRE_PLAY';
    engine.setQuarterLength(2);
    assert.equal(engine.state.quarterLengthMin, 2);
    assert.equal(engine.state.timeRemaining, 120);

    engine.setQuarterLength(5);
    assert.equal(engine.state.quarterLengthMin, 5);
    assert.equal(engine.state.timeRemaining, 300);

    // Non-canonical lengths normalize to 3 min default
    engine.setQuarterLength(99);
    assert.equal(engine.state.quarterLengthMin, 3);
    assert.equal(engine.state.timeRemaining, 180);

    engine.setQuarterLength(1);
    assert.equal(engine.state.quarterLengthMin, 1);
    assert.equal(engine.state.timeRemaining, 60);
  } finally {
    engine.stop();
  }
});

test('FootballGameEngine player substitution swaps starter and bench cleanly', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const qbs = state.homeTeam.roster.filter((p: Player) => p.position === 'QB');
  assert.ok(qbs.length >= 2, 'Expected at least 2 QBs on team roster');
  const starter = qbs.find((p: Player) => !p.isBenched) || qbs[0];
  const backup = qbs.find((p: Player) => p.id !== starter.id)!;

  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    engine.state.phase = 'PRE_PLAY';
    const swapped = engine.substitutePlayer(starter.id, backup.id);
    assert.equal(swapped, true);
    const updatedStarter = engine.state.homeTeam.roster.find((p: Player) => p.id === starter.id)!;
    const updatedBackup = engine.state.homeTeam.roster.find((p: Player) => p.id === backup.id)!;
    assert.equal(updatedStarter.isBenched, true);
    assert.equal(updatedBackup.isBenched, false);
  } finally {
    engine.stop();
  }
});

test('FootballGameEngine allows repeated offense & defense play designing and custom play snapshot round-trip', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    // Enter & exit Offense Play Designer 5 times in Q1 with no cap
    engine.state.phase = 'PRE_PLAY';
    for (let i = 0; i < 5; i++) {
      assert.equal(engine.enterPlayTimeoutDrawMode(), true);
      assert.equal(engine.state.isDrawingCustomRoutes, true);
      engine.commitCustomRoutes(false);
      assert.equal(engine.state.isDrawingCustomRoutes, false);
      assert.equal(engine.state.phase, 'PRE_PLAY');
    }

    // Configure & snapshot custom designed play, then reload into designer
    assert.equal(engine.enterPlayTimeoutDrawMode(), true);
    engine.setDesignerFormation('I_FORMATION');
    engine.setDesignerMotion('WR1');
    engine.toggleDesignerPlayAction();
    engine.setDesignerReceiverRoute(0, 'CORNER');
    const snapshot = engine.getDesignedPlaySnapshot();
    assert.ok(snapshot, 'Expected designed play snapshot');
    assert.equal(snapshot.type, 'PASS');
    assert.equal(snapshot.formation, 'I_FORMATION');
    assert.equal(snapshot.motionTarget, 'WR1');
    assert.equal(snapshot.routes.find(r => r.receiverIndex === 0)?.route, 'CORNER');

    engine.commitCustomRoutes(false);
    engine.state.phase = 'PRE_PLAY';
    assert.equal(engine.enterPlayTimeoutDrawMode(), true);
    engine.loadPlayIntoDesigner(snapshot);
    assert.equal(engine.state.isDrawingCustomRoutes, true);
    assert.equal(engine.state.selectedPlay.formation, 'I_FORMATION');
    assert.equal(engine.state.selectedPlay.routes.find(r => r.receiverIndex === 0)?.route, 'CORNER');
    engine.commitCustomRoutes(false);

    // Enter & exit Defense Play Designer 5 times in Q1 with no cap
    engine.state.possession = 'AWAY';
    engine.state.phase = 'PRE_PLAY';
    for (let i = 0; i < 5; i++) {
      assert.equal(engine.enterDefenseDesigner(), true);
      assert.equal(engine.state.isDesigningDefense, true);
      engine.updateDefenseDesignerConfig({ qbSpyEnabled: true });
      engine.commitCustomDefense(false);
      assert.equal(engine.state.isDesigningDefense, false);
      assert.equal(engine.state.phase, 'PRE_PLAY');
    }
  } finally {
    engine.stop();
  }
});

test('FootballGameEngine spawns full special-teams punt & kickoff units instead of ghost solo returners', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    engine.state.phase = 'PRE_PLAY';
    engine.executePunt();
    const puntEntities = (engine as unknown as { entities: Array<{ role: string; team: string; hasBall: boolean }> }).entities;
    assert.ok(puntEntities.length >= 16, `Expected full punt unit (>=16 players), got ${puntEntities.length}`);
    const punter = puntEntities.find(e => e.role === 'P');
    assert.ok(punter, 'Expected a Punter on field');
    assert.equal(punter.hasBall, false, 'Punter should start without ball so long snap sails visibly back');
    const rushers = puntEntities.filter(e => e.team === 'DEFENSE' && ['LE', 'DT1', 'DT2', 'RE'].includes(e.role));
    assert.equal(rushers.length, 4, 'Expected 4 punt rushers on defense');

    engine.startKickoff('AWAY');
    const koEntities = (engine as unknown as { entities: Array<{ role: string; team: string }> }).entities;
    assert.ok(koEntities.length >= 12, `Expected kicker + coverage + receiving wedge (>=12 players), got ${koEntities.length}`);
    const kickingGunners = koEntities.filter(e => e.team === 'OFFENSE');
    const receivingUnit = koEntities.filter(e => e.team === 'DEFENSE');
    assert.ok(kickingGunners.length >= 7, 'Expected kicker + 6 coverage gunners');
    assert.ok(receivingUnit.length >= 6, 'Expected 5 wedge blockers + deep returner');
  } finally {
    engine.stop();
  }
});

test('FootballGameEngine scales defense faster & tougher from Rookie -> Legend without making Rookie faster than Legend', () => {
  installHeadlessBrowserShims();
  const difficulties: Array<'Rookie' | 'Pro' | 'All-Star' | 'Legend'> = ['Rookie', 'Pro', 'All-Star', 'Legend'];
  const offSpeeds: number[] = [];
  const defSpeeds: number[] = [];
  const rushFactors: number[] = [];

  for (const diff of difficulties) {
    const st = createTestMatchState();
    st.difficulty = diff;
    const engine = new FootballGameEngine(createMockCanvas(), st);
    try {
      const prof = (engine as unknown as { getDifficultyProfile: () => { offSpeedMult: number; defSpeedMult: number; passRushFactor: number } }).getDifficultyProfile();
      offSpeeds.push(prof.offSpeedMult);
      defSpeeds.push(prof.defSpeedMult);
      rushFactors.push(prof.passRushFactor);

      const rb = (engine as unknown as { entities: Array<{ role: string; speed: number }> }).entities.find(e => e.role === 'RB');
      assert.ok(rb && rb.speed <= 2.75, `Expected realistic RB speed <= 2.75 px/frame on ${diff}, got ${rb?.speed}`);
    } finally {
      engine.stop();
    }
  }

  for (let i = 1; i < difficulties.length; i++) {
    assert.ok(defSpeeds[i] > defSpeeds[i - 1], `Expected defSpeedMult to increase for ${difficulties[i]}`);
    assert.ok(rushFactors[i] > rushFactors[i - 1], `Expected passRushFactor to increase for ${difficulties[i]}`);
    assert.ok(offSpeeds[i] >= offSpeeds[i - 1], `Expected offense not faster on lower difficulty (${difficulties[i - 1]} vs ${difficulties[i]})`);
  }
});

test('FootballGameEngine fields full 11-on-11 NFL units with unique jerseys across all schemes and special teams', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    const check11v11 = (label: string) => {
      const ents = (engine as unknown as { entities: Array<{ team: string; role: string; jerseyNumber: number; receiverIdx?: number; isLeadBlocker?: boolean }> }).entities;
      const off = ents.filter(e => e.team === 'OFFENSE');
      const def = ents.filter(e => e.team === 'DEFENSE');
      assert.equal(off.length, 11, `${label}: Expected 11 offensive players, got ${off.length}`);
      assert.equal(def.length, 11, `${label}: Expected 11 defensive players, got ${def.length}`);
      assert.equal(new Set(off.map(e => e.jerseyNumber)).size, 11, `${label}: Expected 11 unique offensive jersey numbers`);
      assert.equal(new Set(def.map(e => e.jerseyNumber)).size, 11, `${label}: Expected 11 unique defensive jersey numbers`);
      return { off, def };
    };

    // 1. Standard Shotgun Pass vs Nickel
    const passPlay = PLAYBOOK.find(p => p.type === 'PASS' && p.formation === 'SHOTGUN') || PLAYBOOK[0];
    engine.state.phase = 'PRE_PLAY';
    engine.state.selectedPlay = passPlay;
    engine.state.defensiveScheme = 'NICKEL_COVER_3';
    engine.setupEntities();
    const { off: shotOff, def: nickelDef } = check11v11('Shotgun vs Nickel');
    const targets = shotOff.filter(e => e.receiverIdx !== undefined);
    assert.equal(targets.length, 4, 'Expected 4 pass targets (WR1, WR2, TE, WR3)');
    assert.ok(nickelDef.filter(e => e.role === 'CB').length >= 3, 'Expected Nickel package with >= 3 CBs');

    // 2. I-Formation Run vs Goal Line (Lead Blocker FB)
    const iFormPlay = PLAYBOOK.find(p => p.formation === 'I_FORMATION' && p.type === 'RUN') || { ...passPlay, formation: 'I_FORMATION' as const, type: 'RUN' as const };
    engine.state.selectedPlay = iFormPlay;
    engine.state.defensiveScheme = 'GOAL_LINE';
    engine.setupEntities();
    const { off: iOff, def: glDef } = check11v11('I-Formation vs Goal Line');
    assert.ok(iOff.some(e => e.isLeadBlocker), 'Expected I-Formation to spawn a Lead Blocker FB');
    assert.equal(glDef.filter(e => e.role === 'LB').length, 4, 'Expected Goal Line to spawn 4 LBs');

    // 3. Singleback vs Dime & Base 4-3
    engine.state.selectedPlay = { ...passPlay, formation: 'SINGLEBACK' };
    engine.state.defensiveScheme = 'DIME_PASS_SHELL';
    engine.setupEntities();
    const { def: dimeDef } = check11v11('Singleback vs Dime');
    assert.equal(dimeDef.filter(e => e.role === 'CB').length, 4, 'Expected Dime package with 4 CBs');

    engine.state.defensiveScheme = 'COVER_2_ZONE';
    engine.setupEntities();
    const { def: baseDef } = check11v11('Singleback vs Base 4-3');
    assert.equal(baseDef.filter(e => e.role === 'LB').length, 3, 'Expected Base 4-3 with 3 LBs');

    // 4. Field Goal Special Teams
    engine.state.selectedPlay = {
      id: 'special-fg',
      name: 'FIELD GOAL',
      type: 'RUN',
      routes: [],
      description: 'FG',
      formation: 'I_FORMATION'
    };
    engine.setupEntities();
    check11v11('Field Goal 11v11');

    // 5. Punt, Kickoff & Live Return 11v11
    engine.executePunt();
    check11v11('Punt 11v11');

    engine.startKickoff('AWAY');
    check11v11('Kickoff 11v11');

    (engine as unknown as { setupLiveReturn: (k: 'PUNT' | 'KICKOFF', y: number) => void }).setupLiveReturn('KICKOFF', 15);
    check11v11('Live Return 11v11');
  } finally {
    engine.stop();
  }
});

test('All 32 NFL teams have exact 4-team divisions, 52 players, unique team jerseys, unique players, and unique coaches', () => {
  assert.equal(INITIAL_TEAMS.length, 32);

  const divCounts = new Map<string, number>();
  const globalPlayerNames = new Map<string, string>();
  const globalCoachNames = new Map<string, string>();

  for (const team of INITIAL_TEAMS) {
    assert.equal(team.roster.length, 52, `${team.id} should have 52-player roster`);
    const divKey = `${team.conference}_${team.division}`;
    divCounts.set(divKey, (divCounts.get(divKey) || 0) + 1);

    const jerseys = new Map<number, string>();
    for (const p of team.roster) {
      const fullName = `${p.firstName} ${p.lastName}`;
      assert.equal(
        jerseys.has(p.number),
        false,
        `${team.id} has duplicate jersey #${p.number} (${jerseys.get(p.number)} & ${fullName})`
      );
      jerseys.set(p.number, fullName);

      assert.equal(
        globalPlayerNames.has(fullName),
        false,
        `Duplicate player "${fullName}" on both ${globalPlayerNames.get(fullName)} and ${team.id}`
      );
      globalPlayerNames.set(fullName, team.id);
    }

    for (const coach of team.coaches) {
      assert.equal(
        globalCoachNames.has(coach.name),
        false,
        `Duplicate coach "${coach.name}" on both ${globalCoachNames.get(coach.name)} and ${team.id}`
      );
      globalCoachNames.set(coach.name, `${team.id}:${coach.role}`);
    }
  }

  assert.equal(divCounts.size, 8, 'Expected 8 NFL divisions');
  for (const [div, count] of divCounts.entries()) {
    assert.equal(count, 4, `Division ${div} should have 4 teams`);
  }
});

test('Auto Coach callAutoCoachPlay selects personnel-fitting plays and customizes routes without mutating PLAYBOOK', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const playbookBefore = JSON.stringify(PLAYBOOK);

  // Boost WR1 speed + QB arm + TE catching so Auto Coach leans into their strengths
  const wr1 = state.homeTeam.roster.find(p => p.position === 'WR' && !p.isBenched)!;
  const qb = state.homeTeam.roster.find(p => p.position === 'QB' && !p.isBenched)!;
  const te = state.homeTeam.roster.find(p => p.position === 'TE' && !p.isBenched)!;
  wr1.attributes.speed = 97;
  qb.attributes.throwPower = 96;
  qb.attributes.throwAccuracy = 93;
  te.attributes.catching = 94;
  te.attributes.routeRunning = 91;

  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    engine.state.phase = 'PRE_PLAY';
    engine.state.down = 3;
    engine.state.distance = 9;
    engine.state.lineOfScrimmage = 35;

    const picked = engine.callAutoCoachPlay();
    assert.ok(picked, 'Expected Auto Coach to return a play');
    assert.equal(picked.type, 'PASS', 'Expected passing play on 3rd & 9');
    assert.ok(engine.state.autoCoachCall, 'Expected autoCoachCall info populated');
    assert.equal(engine.state.autoCoachCall?.playName, picked.name);
    assert.ok(engine.state.autoCoachCall!.reason.length > 3);
    assert.equal(JSON.stringify(PLAYBOOK), playbookBefore, 'PLAYBOOK constants must never be mutated');
  } finally {
    engine.stop();
  }
});

test('Pre-snap special-punt fields 11v11 formation and RUN plays allow direct RB handoff or QB pullback pass', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const runPlay = PLAYBOOK.find(p => p.type === 'RUN' && !p.isQbBootleg)!;
  assert.ok(runPlay, 'Expected a standard RUN play in PLAYBOOK');
  state.selectedPlay = runPlay;

  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    // 1. Pre-snap punt formation fields 11v11 with unique jerseys
    engine.state.phase = 'PRE_PLAY';
    engine.state.selectedPlay = {
      id: 'special-punt',
      name: 'Punt Formation',
      type: 'PASS',
      formation: 'SINGLEBACK',
      description: '11-man punt unit.',
      routes: []
    };
    engine.setupEntities(false);
    const puntEnts = (engine as unknown as { entities: Array<{ team: string; role: string; jerseyNumber: number }> }).entities;
    const puntOff = puntEnts.filter(e => e.team === 'OFFENSE');
    const puntDef = puntEnts.filter(e => e.team === 'DEFENSE');
    assert.equal(puntOff.length, 11, 'Expected 11 offensive players on pre-snap punt formation');
    assert.equal(puntDef.length, 11, 'Expected 11 defensive players on pre-snap punt formation');
    assert.equal(new Set(puntOff.map(e => e.jerseyNumber)).size, 11);
    assert.equal(new Set(puntDef.map(e => e.jerseyNumber)).size, 11);
    assert.ok(puntOff.some(e => e.role === 'P'), 'Expected Punter lined up deep pre-snap');

    // 2. Direct RB run snap without requiring prior RB tap
    engine.state.phase = 'PRE_PLAY';
    engine.state.selectedPlay = runPlay;
    engine.setupEntities(false);
    engine.startPlay(false, false);
    const handoffRb = (engine as unknown as { handoffTargetRb: { role: string } | null }).handoffTargetRb;
    assert.equal(engine.state.phase, 'PLAY_ACTIVE');
    assert.ok(handoffRb && handoffRb.role === 'RB', 'Expected direct snap on RUN play to target RB handoff');

    // 3. Pullback QB pass override on RUN play keeps ball with QB
    engine.state.phase = 'PRE_PLAY';
    engine.state.selectedPlay = runPlay;
    engine.setupEntities(false);
    engine.startPlay(true, true);
    const passEnts = (engine as unknown as { entities: Array<{ role: string; hasBall: boolean }> }).entities;
    const qb = passEnts.find(e => e.role === 'QB')!;
    const handoffAfterPassSnap = (engine as unknown as { handoffTargetRb: unknown }).handoffTargetRb;
    assert.equal(qb.hasBall, true, 'Expected QB to keep the ball when pulling back on a RUN play');
    assert.equal(handoffAfterPassSnap, null, 'Expected no RB handoff when qbPassOverride is active');
  } finally {
    engine.stop();
  }
});

test('skipTouchdownToConversion advances TOUCHDOWN immediately and dive misses enforce ~0.7s recovery cooldown', () => {
  installHeadlessBrowserShims();
  const state = createTestMatchState();
  const engine = new FootballGameEngine(createMockCanvas(), state);
  try {
    // 1. Touchdown tap-skip advances straight from 7s TD hold to EXTRA_POINT_CHOICE
    engine.state.phase = 'PLAY_ACTIVE';
    engine.setupEntities(false);
    engine.state.phase = 'PLAY_ACTIVE';
    (engine as unknown as { endPlay: (outcome: 'TOUCHDOWN', yards: number) => void }).endPlay('TOUCHDOWN', 25);
    assert.equal(engine.state.phase, 'TOUCHDOWN');
    assert.equal(engine.skipTouchdownToConversion(), true);
    assert.equal(engine.state.phase, 'EXTRA_POINT_CHOICE');
    assert.equal(engine.skipTouchdownToConversion(), false, 'Should return false outside TOUCHDOWN phase');

    // 2. Missed defense dive and non-sliding offense dive apply recovery knockdownTimer (~42-45 frames)
    const diveEngine = new FootballGameEngine(createMockCanvas(), createTestMatchState());
    try {
      diveEngine.state.phase = 'PRE_PLAY';
      diveEngine.setupEntities(false);
      diveEngine.state.phase = 'PLAY_ACTIVE';
      const ents = (diveEngine as unknown as {
        entities: Array<{
          team: string;
          role: string;
          hasBall: boolean;
          isDiving: boolean;
          isSliding?: boolean;
          diveTimer: number;
          knockdownTimer: number;
        }>;
      });

      const def = ents.entities.find(e => e.team === 'DEFENSE')!;
      def.isDiving = true;
      def.diveTimer = 0.5;
      def.knockdownTimer = 0;

      const carrier = ents.entities.find(e => e.hasBall)!;
      carrier.isDiving = true;
      carrier.isSliding = false;
      carrier.diveTimer = 0.5;
      carrier.knockdownTimer = 0;

      (diveEngine as unknown as { hitStopFrames: number }).hitStopFrames = 0;
      diveEngine.update(1 / 60);

      assert.equal(def.isDiving, false);
      assert.ok(def.knockdownTimer >= 35 && def.knockdownTimer <= 60, `Expected defender dive recovery cooldown in 0.5-1.0s range, got ${def.knockdownTimer}`);
      assert.equal(carrier.isDiving, false);
      assert.ok(carrier.knockdownTimer >= 35 && carrier.knockdownTimer <= 60, `Expected offense dive recovery cooldown in 0.5-1.0s range, got ${carrier.knockdownTimer}`);
    } finally {
      diveEngine.stop();
    }
  } finally {
    engine.stop();
  }
});

test('Defense moves at same speed as offense across all difficulties and Puka Nacua is 99 overall', () => {
  installHeadlessBrowserShims();

  // 1. Equalized offense and defense speeds across all difficulties
  const difficulties: Array<'Rookie' | 'Pro' | 'All-Star' | 'Legend'> = ['Rookie', 'Pro', 'All-Star', 'Legend'];
  for (const diff of difficulties) {
    const st = createTestMatchState();
    st.difficulty = diff;
    const engine = new FootballGameEngine(createMockCanvas(), st);
    try {
      const prof = (engine as unknown as { getDifficultyProfile: () => { offSpeedMult: number; defSpeedMult: number; passRushFactor: number } }).getDifficultyProfile();
      assert.equal(prof.defSpeedMult, prof.offSpeedMult, `Expected defSpeedMult (${prof.defSpeedMult}) === offSpeedMult (${prof.offSpeedMult}) on ${diff}`);
    } finally {
      engine.stop();
    }
  }

  // 2. Puka Nacua is 99 overall everywhere on Los Angeles Rams
  const rams = INITIAL_TEAMS.find(t => t.id === 'la');
  assert.ok(rams, 'Expected Rams team in INITIAL_TEAMS');
  const puka = rams.roster.find(p => `${p.firstName} ${p.lastName}`.toLowerCase().includes('puka'));
  assert.ok(puka, 'Expected Puka Nacua in Rams roster');
  assert.equal(puka.overall, 99, `Expected Puka Nacua overall to be 99, got ${puka.overall}`);
  assert.equal(puka.potential, 99, `Expected Puka Nacua potential to be 99, got ${puka.potential}`);
  assert.equal(puka.attributes.speed, 99, `Expected Puka Nacua speed to be 99, got ${puka.attributes.speed}`);
  assert.equal(puka.attributes.catching, 99, `Expected Puka Nacua catching to be 99, got ${puka.attributes.catching}`);
  assert.equal(puka.attributes.routeRunning, 99, `Expected Puka Nacua routeRunning to be 99, got ${puka.attributes.routeRunning}`);
  assert.equal(puka.attributes.agility, 99, `Expected Puka Nacua agility to be 99, got ${puka.attributes.agility}`);
  assert.equal(puka.attributes.awareness, 99, `Expected Puka Nacua awareness to be 99, got ${puka.attributes.awareness}`);

  // Rams 52 players and unique jerseys
  assert.equal(rams.roster.length, 52, 'Expected 52 players on Rams');
  assert.equal(new Set(rams.roster.map(p => p.number)).size, 52, 'Expected 52 unique jersey numbers on Rams');
});



