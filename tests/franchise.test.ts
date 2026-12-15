import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TEAMS } from '../src/data/teams';
import {
  generateSeasonSchedule,
  initializeStandings,
  advancePlayoffOrSeasonState,
  advanceToNextSeason,
} from '../src/franchise/schedule';
import {
  simulateWeek,
  recoverTeamInjuries,
  type SimNewsEvent,
} from '../src/franchise/simulation';
import { CareerSaveData } from '../src/types';

function createBaselineCareer(season = 2026): CareerSaveData {
  const teams = structuredClone(INITIAL_TEAMS);
  return {
    slotId: 1,
    userTeamId: teams[0].id,
    coachName: 'Coach Test',
    season,
    week: 1,
    phase: 'REGULAR_SEASON',
    teams,
    standings: initializeStandings(teams),
    schedule: generateSeasonSchedule(teams, season),
    history: [],
    hallOfFame: [],
    awards: [],
    version: 3,
    createdAt: new Date().toISOString(),
    lastPlayedAt: new Date().toISOString(),
    settings: {
      difficulty: 'Pro',
      quarterLength: 3,
      soundVolume: 65,
      musicVolume: 30,
      crowdVolume: 40,
      weatherFrequency: 'Normal',
      crtFilter: false,
      showPassGuide: true,
      onScreenControls: true,
      gameSpeed: 1.0,
      alternateFieldSides: true,
      cpuDefenseOdds: 100,
      cpuOffenseOdds: 100,
      leagueParityOdds: 100,
    },
    recentNews: [],
    weeklyStarterUpdates: [],
  };
}

test('recoverTeamInjuries decrements BYE-week injuries and clears healed players', () => {
  const team = structuredClone(INITIAL_TEAMS[0]);
  team.roster[0].injuryStatus = { type: 'Ankle Sprain', weeksRemaining: 1 };
  team.roster[1].injuryStatus = { type: 'Hamstring Strain', weeksRemaining: 3 };

  const log: SimNewsEvent[] = [];
  recoverTeamInjuries(team, 1, log);
  assert.equal(team.roster[0].injuryStatus, undefined);
  const rem = team.roster[1].injuryStatus?.weeksRemaining;
  assert.ok(rem === 1 || rem === 2, `Expected 1 or 2 weeks remaining after BYE recovery, got ${rem}`);
  assert.equal(log.length, 1);
});

test('multi-season franchise simulation preserves championship history, career stats, and roster integrity across 3 seasons', () => {
  let career = createBaselineCareer(2026);
  const startYear = career.season;

  for (let sIdx = 0; sIdx < 3; sIdx++) {
    // Play all 18 regular-season weeks
    for (let w = 1; w <= 18; w++) {
      simulateWeek(career.week, career.schedule, career.teams, career.standings);
      career = advancePlayoffOrSeasonState(career);
    }

    assert.ok(career.phase === 'PLAYOFFS' || career.phase === 'CHAMPIONSHIP', `Expected postseason after W18, got ${career.phase}`);

    // Simulate all 4 postseason rounds (WC -> DIV -> CONF -> CRAZY BOWL)
    let guard = 0;
    while (career.phase !== 'OFFSEASON' && guard < 8) {
      simulateWeek(career.week, career.schedule, career.teams, career.standings);
      career = advancePlayoffOrSeasonState(career);
      guard++;
    }
    assert.equal(career.phase, 'OFFSEASON', `Season ${startYear + sIdx} should reach OFFSEASON`);
    assert.equal(career.history.length, sIdx + 1, `History should record season ${startYear + sIdx} champion`);

    const champEntry = career.history[career.history.length - 1];
    assert.equal(champEntry.season, startYear + sIdx);
    assert.ok(champEntry.championTeamId);
    assert.ok(champEntry.runnerUpTeamId);

    // Advance to next season (triggers aging, contract year tick, retirements, schedule regen)
    career = advanceToNextSeason(career);
    assert.equal(career.season, startYear + sIdx + 1);
    assert.equal(career.phase, 'DRAFT');
    assert.equal(career.week, 0);
    assert.equal(career.schedule.length, 272);

    // Complete offseason draft transition -> Week 1 Regular Season
    career = { ...career, week: 1, phase: 'REGULAR_SEASON' };

    // Verify all 32 teams maintain viable rosters & reset seasonStats
    for (const t of career.teams) {
      assert.ok(t.roster.length >= 15, `${t.abbreviation} roster shrank below 15 (${t.roster.length})`);
      assert.ok(t.roster.some(p => p.position === 'QB'), `${t.abbreviation} missing QB after season turnover`);
      for (const p of t.roster) {
        assert.equal(p.seasonStats.passYards, 0, 'seasonStats should reset for new season');
        assert.equal(p.seasonStats.rushYards, 0, 'seasonStats should reset for new season');
      }
    }
  }

  // Verify careerStats accumulated across seasons
  const anyPassingCareerLeader = career.teams
    .flatMap(t => t.roster)
    .some(p => (p.careerStats?.passYards || 0) > 1000);
  assert.equal(anyPassingCareerLeader, true, 'Players must carry career stats forward across seasons');
});

test('getTeamNeeds never marks QB as a need when team already has a franchise or starting QB', async () => {
  const { getTeamNeeds } = await import('../src/components/TradeView.js');

  // Buffalo has Josh Allen (88 OVR)
  const bills = structuredClone(INITIAL_TEAMS.find(t => t.id === 'buf')!);
  const billsNeeds = getTeamNeeds(bills);
  assert.equal(billsNeeds.includes('QB'), false, 'Bills with Josh Allen must not need a QB');

  // Even if Josh Allen has a 1-week injury, team does NOT need a QB
  const joshAllen = bills.roster.find(p => p.position === 'QB')!;
  joshAllen.injuryStatus = { type: 'Ankle Sprain', weeksRemaining: 1 };
  const billsInjuredNeeds = getTeamNeeds(bills);
  assert.equal(billsInjuredNeeds.includes('QB'), false, 'Bills with temporarily injured franchise QB must not need a QB');

  // KC with Mahomes (99 OVR) must never need a QB
  const chiefs = structuredClone(INITIAL_TEAMS.find(t => t.id === 'kc')!);
  assert.equal(getTeamNeeds(chiefs).includes('QB'), false, 'Chiefs with Mahomes must not need a QB');

  // If a team only has low-tier QBs (<74 OVR, low POT), they DO need a QB
  const needyTeam = structuredClone(bills);
  needyTeam.roster = needyTeam.roster.map(p => {
    if (p.position === 'QB') {
      return { ...p, overall: 68, potential: 70, injuryStatus: undefined };
    }
    return p;
  });
  const actualNeedy = getTeamNeeds(needyTeam);
  assert.equal(actualNeedy.includes('QB'), true, 'Team with only 68 OVR QB and low POT should have QB need');
});

