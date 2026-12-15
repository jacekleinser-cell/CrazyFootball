import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TEAMS } from '../src/data/teams';
import {
  generateSeasonSchedule,
  initializeStandings,
  calculatePlayoffSeeds,
  sortStandings,
} from '../src/franchise/schedule';
import { simulateGame, updateStandingsWithMatch } from '../src/franchise/simulation';

function verifySeasonScheduleInvariants(season: number) {
  const schedule = generateSeasonSchedule(INITIAL_TEAMS, season);
  assert.equal(schedule.length, 272, `Season ${season} must have exactly 272 regular-season games`);

  const teamIds = new Set(INITIAL_TEAMS.map(t => t.id));
  const gamesPerTeam = new Map<string, number>();
  const homePerTeam = new Map<string, number>();
  const awayPerTeam = new Map<string, number>();
  const weeksPerTeam = new Map<string, Set<number>>();
  const seenMatchupKeys = new Set<string>();

  for (const id of teamIds) {
    gamesPerTeam.set(id, 0);
    homePerTeam.set(id, 0);
    awayPerTeam.set(id, 0);
    weeksPerTeam.set(id, new Set());
  }

  for (const m of schedule) {
    assert.ok(m.week >= 1 && m.week <= 18, `Invalid week ${m.week} in season ${season}`);
    assert.ok(teamIds.has(m.homeTeamId), `Unknown homeTeamId ${m.homeTeamId}`);
    assert.ok(teamIds.has(m.awayTeamId), `Unknown awayTeamId ${m.awayTeamId}`);
    assert.notEqual(m.homeTeamId, m.awayTeamId, `Self-matchup found in season ${season}: ${m.homeTeamId}`);

    const homeWeeks = weeksPerTeam.get(m.homeTeamId)!;
    const awayWeeks = weeksPerTeam.get(m.awayTeamId)!;
    assert.ok(!homeWeeks.has(m.week), `${m.homeTeamId} plays twice in week ${m.week} (S${season})`);
    assert.ok(!awayWeeks.has(m.week), `${m.awayTeamId} plays twice in week ${m.week} (S${season})`);
    homeWeeks.add(m.week);
    awayWeeks.add(m.week);

    gamesPerTeam.set(m.homeTeamId, (gamesPerTeam.get(m.homeTeamId) || 0) + 1);
    gamesPerTeam.set(m.awayTeamId, (gamesPerTeam.get(m.awayTeamId) || 0) + 1);
    homePerTeam.set(m.homeTeamId, (homePerTeam.get(m.homeTeamId) || 0) + 1);
    awayPerTeam.set(m.awayTeamId, (awayPerTeam.get(m.awayTeamId) || 0) + 1);

    const exactKey = `${m.week}:${m.homeTeamId}:${m.awayTeamId}`;
    assert.ok(!seenMatchupKeys.has(exactKey), `Duplicate game entry ${exactKey}`);
    seenMatchupKeys.add(exactKey);
  }

  for (const team of INITIAL_TEAMS) {
    const count = gamesPerTeam.get(team.id) || 0;
    const weeks = weeksPerTeam.get(team.id)!;
    const homes = homePerTeam.get(team.id) || 0;
    const aways = awayPerTeam.get(team.id) || 0;
    assert.equal(count, 17, `${team.abbreviation} has ${count} games in season ${season} (expected 17)`);
    assert.equal(weeks.size, 17, `${team.abbreviation} should have 17 distinct game weeks + 1 bye in season ${season}`);
    assert.equal(homes + aways, 17);
    assert.ok(homes === 8 || homes === 9, `${team.abbreviation} has unbalanced home games ${homes} in S${season}`);

    // Division opponents must appear twice (once home, once away)
    const divOpponents = INITIAL_TEAMS.filter(
      t => t.id !== team.id && t.conference === team.conference && t.division === team.division
    );
    assert.equal(divOpponents.length, 3);
    for (const opp of divOpponents) {
      const meetings = schedule.filter(
        m =>
          (m.homeTeamId === team.id && m.awayTeamId === opp.id) ||
          (m.homeTeamId === opp.id && m.awayTeamId === team.id)
      );
      assert.equal(meetings.length, 2, `${team.abbreviation} vs ${opp.abbreviation} should meet twice in S${season}`);
      const homeCountVsOpp = meetings.filter(m => m.homeTeamId === team.id).length;
      assert.equal(homeCountVsOpp, 1, `${team.abbreviation} vs ${opp.abbreviation} must split home/away in S${season}`);
    }
  }
}

test('2026 schedule preserves authentic 272-game / 18-week invariants', () => {
  verifySeasonScheduleInvariants(2026);
});

test('12 consecutive future seasons (2027-2038) pass full NFL scheduling invariants', () => {
  for (let season = 2027; season <= 2038; season++) {
    verifySeasonScheduleInvariants(season);
  }
});

test('standings and 7-seed conference playoff seeding compute accurately', () => {
  const teams = structuredClone(INITIAL_TEAMS);
  const schedule = generateSeasonSchedule(teams, 2027);
  let standings = initializeStandings(teams);
  const teamMap = new Map(teams.map(t => [t.id, t]));

  for (const match of schedule) {
    const home = teamMap.get(match.homeTeamId)!;
    const away = teamMap.get(match.awayTeamId)!;
    const sim = simulateGame(home, away, false, undefined, match.week);
    match.isPlayed = true;
    match.homeScore = sim.homeScore;
    match.awayScore = sim.awayScore;
    updateStandingsWithMatch(match, sim.homeScore, sim.awayScore, standings, teams);
  }

  for (const team of teams) {
    const st = standings[team.id];
    assert.equal(st.wins + st.losses + st.ties, 17, `${team.abbreviation} standing should sum to 17`);
  }

  const afcSeeds = calculatePlayoffSeeds(standings, teams, 'AFC', schedule);
  const nfcSeeds = calculatePlayoffSeeds(standings, teams, 'NFC', schedule);
  assert.equal(afcSeeds.length, 7);
  assert.equal(nfcSeeds.length, 7);
  assert.deepEqual(afcSeeds.map(s => s.seed), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(nfcSeeds.map(s => s.seed), [1, 2, 3, 4, 5, 6, 7]);

  // First 4 seeds must cover all 4 unique divisions in the conference
  assert.equal(new Set(afcSeeds.slice(0, 4).map(s => s.team.division)).size, 4);
  assert.equal(new Set(nfcSeeds.slice(0, 4).map(s => s.team.division)).size, 4);

  const sortedAfc = sortStandings(standings, teams, 'AFC', undefined, schedule);
  assert.equal(sortedAfc.length, 16);
});
