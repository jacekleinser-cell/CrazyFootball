import {
  Team,
  GameScheduleMatch,
  TeamStanding,
  CareerSaveData,
  Player,
  Position,
  LeagueAward,
  OffseasonReport,
  RetiredPlayerSummary,
  OffseasonRosterMove,
  MAX_ROSTER_SIZE
} from '../types';
import { generatePlayer, calculateOverall, createEmptyStats } from '../data/teams';
import { INITIAL_HALL_OF_FAME, isPlayerHofEligible, buildHofEntry } from '../data/hallOfFame';
import { REAL_2026_SCHEDULE } from '../data/season2026';
import { computeSeasonAwards } from './simulation';
import { formatPlayerName } from '../utils/storage';

export function initializeStandings(teams: Team[]): Record<string, TeamStanding> {
  const standings: Record<string, TeamStanding> = {};
  for (const team of teams) {
    standings[team.id] = {
      teamId: team.id,
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      streak: 0,
      divisionWins: 0,
      divisionLosses: 0,
      confWins: 0,
      confLosses: 0
    };
  }
  return standings;
}

interface SchedulePair {
  home: string;
  away: string;
}

function pairDivisionsFor17Games(
  divGroups: Team[][],
  season: number,
  priorStandings?: Record<string, TeamStanding>
): SchedulePair[][] {
  // Rank each division's 4 teams 0..3 using prior-season standings (or season-seeded rotation)
  const rankedDivs = divGroups.map((div, dIdx) => {
    const sorted = [...div].sort((a, b) => {
      if (priorStandings) {
        const sa = priorStandings[a.id];
        const sb = priorStandings[b.id];
        const ga = sa ? sa.wins + sa.losses + sa.ties : 0;
        const gb = sb ? sb.wins + sb.losses + sb.ties : 0;
        const pa = ga > 0 && sa ? (sa.wins + sa.ties * 0.5) / ga : 0.5;
        const pb = gb > 0 && sb ? (sb.wins + sb.ties * 0.5) / gb : 0.5;
        if (pb !== pa) return pb - pa;
        const da = sa ? sa.pointsFor - sa.pointsAgainst : 0;
        const db = sb ? sb.pointsFor - sb.pointsAgainst : 0;
        if (db !== da) return db - da;
      }
      return a.id.localeCompare(b.id);
    });
    // Deterministic season shift when no standings exist so pairings vary year-to-year
    if (!priorStandings) {
      const rot = Math.abs(season + dIdx) % 4;
      return [...sorted.slice(rot), ...sorted.slice(0, rot)];
    }
    return sorted;
  });

  // 1) 6 Division Games (3 home legs + 3 away return legs -> 6 perfect matchings)
  const baseDivRounds: [number, number][][] = [
    [[0, 3], [1, 2]],
    [[0, 2], [3, 1]],
    [[0, 1], [2, 3]]
  ];
  const divShift = Math.abs(season - 2027) % 3;
  const divRounds = [
    baseDivRounds[divShift % 3],
    baseDivRounds[(divShift + 1) % 3],
    baseDivRounds[(divShift + 2) % 3]
  ];

  const divMatchingsLeg1: SchedulePair[][] = [[], [], []];
  const divMatchingsLeg2: SchedulePair[][] = [[], [], []];
  for (let r = 0; r < 3; r++) {
    for (let dIdx = 0; dIdx < rankedDivs.length; dIdx++) {
      const divTeams = rankedDivs[dIdx];
      for (const [iA, iB] of divRounds[r]) {
        const flip = (dIdx + r + season) % 2 === 1;
        const tHome = flip ? divTeams[iB].id : divTeams[iA].id;
        const tAway = flip ? divTeams[iA].id : divTeams[iB].id;
        divMatchingsLeg1[r].push({ home: tHome, away: tAway });
        divMatchingsLeg2[r].push({ home: tAway, away: tHome });
      }
    }
  }

  // Conference indices: AFC = 0..3, NFC = 4..7
  const cycle3 = Math.abs(season - 2026) % 3;
  const intraPairingsByCycle: [[number, number], [number, number]][] = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]]
  ];
  const intraPairsBase = intraPairingsByCycle[cycle3];
  const afcIntraPairs: [number, number][] = intraPairsBase;
  const nfcIntraPairs: [number, number][] = intraPairsBase.map(([a, b]) => [a + 4, b + 4]);

  // Helper: orient K4,4 bipartite shifts with exact 2 Home / 2 Away per team
  const buildDivVsDivMatchings = (pairs: [number, number][], siteSeed: number): SchedulePair[][] => {
    const rounds: SchedulePair[][] = [[], [], [], []];
    for (let shift = 0; shift < 4; shift++) {
      for (let pIdx = 0; pIdx < pairs.length; pIdx++) {
        const [dA, dB] = pairs[pIdx];
        const groupA = rankedDivs[dA];
        const groupB = rankedDivs[dB];
        for (let k = 0; k < 4; k++) {
          const teamA = groupA[k];
          const teamB = groupB[(k + shift) % 4];
          // Two shifts A hosts, two shifts B hosts -> exact 2H / 2A for EVERY team in both divisions
          const aHome = ((shift + pIdx + siteSeed) % 2) === 0;
          rounds[shift].push({
            home: aHome ? teamA.id : teamB.id,
            away: aHome ? teamB.id : teamA.id
          });
        }
      }
    }
    return rounds;
  };

  // 2) 4 Intra-Conference Division-vs-Division Matchings
  const intraDivRounds = buildDivVsDivMatchings([...afcIntraPairs, ...nfcIntraPairs], season);

  // 3) 4 Inter-Conference Division-vs-Division Matchings (4-year rotation)
  const cycle4 = Math.abs(season - 2026) % 4;
  const crossDivPairs: [number, number][] = [0, 1, 2, 3].map(i => [i, 4 + ((i + cycle4) % 4)]);
  const crossDivRounds = buildDivVsDivMatchings(crossDivPairs, season + 1);

  // 4) 2 Intra-Conference "Same-Place Finisher" Matchings (4-cycle of non-paired divisions -> exact 1H / 1A)
  const buildSamePlaceCycle = (offset: number): [SchedulePair[], SchedulePair[]] => {
    // Given cycle3 pairing (a0,a1) and (b0,b1), remaining edges form a 4-cycle:
    // edge0: (a0->b0, a1->b1), edge1: (b0->a1, b1->a0)
    const [[a0, a1], [b0, b1]] = intraPairsBase;
    const roundA: SchedulePair[] = [];
    const roundB: SchedulePair[] = [];
    const flipSite = season % 2 === 1;
    for (let rank = 0; rank < 4; rank++) {
      const m1Home = flipSite ? rankedDivs[offset + b0][rank].id : rankedDivs[offset + a0][rank].id;
      const m1Away = flipSite ? rankedDivs[offset + a0][rank].id : rankedDivs[offset + b0][rank].id;
      const m2Home = flipSite ? rankedDivs[offset + b1][rank].id : rankedDivs[offset + a1][rank].id;
      const m2Away = flipSite ? rankedDivs[offset + a1][rank].id : rankedDivs[offset + b1][rank].id;
      roundA.push({ home: m1Home, away: m1Away }, { home: m2Home, away: m2Away });

      const n1Home = flipSite ? rankedDivs[offset + a1][rank].id : rankedDivs[offset + b0][rank].id;
      const n1Away = flipSite ? rankedDivs[offset + b0][rank].id : rankedDivs[offset + a1][rank].id;
      const n2Home = flipSite ? rankedDivs[offset + a0][rank].id : rankedDivs[offset + b1][rank].id;
      const n2Away = flipSite ? rankedDivs[offset + b1][rank].id : rankedDivs[offset + a0][rank].id;
      roundB.push({ home: n1Home, away: n1Away }, { home: n2Home, away: n2Away });
    }
    return [roundA, roundB];
  };
  const [afcSameA, afcSameB] = buildSamePlaceCycle(0);
  const [nfcSameA, nfcSameB] = buildSamePlaceCycle(4);
  const samePlaceRounds: SchedulePair[][] = [
    [...afcSameA, ...nfcSameA],
    [...afcSameB, ...nfcSameB]
  ];

  // 5) 17th Inter-Conference Matched-Rank Game (never overlaps cycle4 division!)
  const extraOffset = 1 + (Math.floor(Math.abs(season - 2026) / 4) % 3); // 1, 2, or 3 (mod 4 !== 0)
  const game17Round: SchedulePair[] = [];
  const afcHosts17 = season % 2 === 1;
  for (let i = 0; i < 4; i++) {
    const nIdx = 4 + ((i + cycle4 + extraOffset) % 4);
    for (let rank = 0; rank < 4; rank++) {
      const afcTeam = rankedDivs[i][rank].id;
      const nfcTeam = rankedDivs[nIdx][rank].id;
      game17Round.push({
        home: afcHosts17 ? afcTeam : nfcTeam,
        away: afcHosts17 ? nfcTeam : afcTeam
      });
    }
  }

  return [
    ...divMatchingsLeg1,   // 0, 1, 2 (division first leg)
    ...divMatchingsLeg2,   // 3, 4, 5 (division return leg)
    ...intraDivRounds,     // 6, 7, 8, 9
    ...crossDivRounds,     // 10, 11, 12, 13
    ...samePlaceRounds,    // 14, 15
    game17Round            // 16
  ];
}

// Color a 9-regular simple graph on 32 teams using 10 colors (Weeks 5..14)
// via Misra-Gries fan + Kempe alternating-path edge coloring (guaranteed success for Delta+1 colors).
function colorMiddleWeeks(
  teamIds: string[],
  edges: SchedulePair[],
  weekColors: number[]
): Record<number, SchedulePair[]> {
  const idToIdx = new Map<string, number>();
  teamIds.forEach((id, i) => idToIdx.set(id, i));
  const n = teamIds.length;
  const k = weekColors.length; // 10

  // colorAdj[u][cIdx] = neighbor index v, or -1 if color cIdx is free at u
  const colorAdj: number[][] = Array.from({ length: n }, () => Array(k).fill(-1));
  const edgeColor: Map<string, number> = new Map();
  const colorCounts: number[] = Array(k).fill(0);

  const edgeKey = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`);
  const freeColor = (u: number, preferBalanced = true): number => {
    let best = -1;
    let bestCount = Infinity;
    for (let c = 0; c < k; c++) {
      if (colorAdj[u][c] === -1) {
        if (!preferBalanced) return c;
        if (colorCounts[c] < bestCount) {
          bestCount = colorCounts[c];
          best = c;
        }
      }
    }
    return best;
  };

  const setEdgeColor = (u: number, v: number, c: number) => {
    const key = edgeKey(u, v);
    const prev = edgeColor.get(key);
    if (prev !== undefined && prev >= 0) {
      colorAdj[u][prev] = -1;
      colorAdj[v][prev] = -1;
      colorCounts[prev]--;
    }
    edgeColor.set(key, c);
    colorAdj[u][c] = v;
    colorAdj[v][c] = u;
    colorCounts[c]++;
  };

  const uncolorEdge = (u: number, v: number) => {
    const key = edgeKey(u, v);
    const prev = edgeColor.get(key);
    if (prev !== undefined && prev >= 0) {
      colorAdj[u][prev] = -1;
      colorAdj[v][prev] = -1;
      colorCounts[prev]--;
      edgeColor.delete(key);
    }
  };

  const invertKempePath = (start: number, c1: number, c2: number) => {
    // Walk alternating path from start starting on c1 -> c2 -> c1 ...
    const path: { u: number; v: number; oldC: number; newC: number }[] = [];
    let curr = start;
    let expectC = c1;
    const visited = new Set<number>([curr]);
    while (true) {
      const next = colorAdj[curr][expectC];
      if (next === -1) break;
      const swapC = expectC === c1 ? c2 : c1;
      path.push({ u: curr, v: next, oldC: expectC, newC: swapC });
      curr = next;
      expectC = swapC;
      if (visited.has(curr)) break;
      visited.add(curr);
    }
    for (const step of path) uncolorEdge(step.u, step.v);
    for (const step of path) setEdgeColor(step.u, step.v, step.newC);
  };

  const rotateFan = (u: number, fan: number[]) => {
    const oldColors: number[] = [];
    for (let i = 1; i < fan.length; i++) {
      oldColors.push(edgeColor.get(edgeKey(u, fan[i]))!);
    }
    for (let i = 1; i < fan.length; i++) {
      uncolorEdge(u, fan[i]);
    }
    for (let i = 0; i < fan.length - 1; i++) {
      setEdgeColor(u, fan[i], oldColors[i]);
    }
  };

  for (const e of edges) {
    const u = idToIdx.get(e.home)!;
    const v = idToIdx.get(e.away)!;

    // Fast path: common free color preferring least-loaded week so byes balance nicely
    let commonColor = -1;
    let bestCommonCount = Infinity;
    for (let c = 0; c < k; c++) {
      if (colorAdj[u][c] === -1 && colorAdj[v][c] === -1) {
        if (colorCounts[c] < bestCommonCount) {
          bestCommonCount = colorCounts[c];
          commonColor = c;
        }
      }
    }
    if (commonColor !== -1) {
      setEdgeColor(u, v, commonColor);
      continue;
    }

    // Misra-Gries fan + Kempe path
    const fan: number[] = [v];
    const inFan = new Set<number>([v]);
    while (true) {
      const last = fan[fan.length - 1];
      const c = freeColor(last, false);
      const next = colorAdj[u][c];
      if (next === -1 || inFan.has(next)) break;
      fan.push(next);
      inFan.add(next);
    }

    const c = freeColor(u, false);
    const d = freeColor(fan[fan.length - 1], false);
    if (colorAdj[u][d] === -1) {
      rotateFan(u, fan);
      setEdgeColor(u, fan[fan.length - 1], d);
      continue;
    }

    invertKempePath(u, d, c);

    // Find prefix of fan ending at vertex w where d is now free
    let subLen = fan.length;
    for (let i = 0; i < fan.length; i++) {
      if (colorAdj[fan[i]][d] === -1) {
        subLen = i + 1;
        break;
      }
    }
    const subFan = fan.slice(0, subLen);
    rotateFan(u, subFan);
    setEdgeColor(u, subFan[subFan.length - 1], d);
  }

  const result: Record<number, SchedulePair[]> = {};
  for (const w of weekColors) result[w] = [];
  for (const e of edges) {
    const u = idToIdx.get(e.home)!;
    const v = idToIdx.get(e.away)!;
    const c = edgeColor.get(edgeKey(u, v))!;
    result[weekColors[c]].push(e);
  }
  return result;
}

export function generateSeasonSchedule(
  teams: Team[],
  season = 2026,
  priorStandings?: Record<string, TeamStanding>
): GameScheduleMatch[] {
  const matches: GameScheduleMatch[] = [];
  const totalWeeks = 18;
  if (teams.length < 2) return matches;

  const teamIdSet = new Set(teams.map(t => t.id));
  if (
    season === 2026 &&
    REAL_2026_SCHEDULE.length > 0 &&
    REAL_2026_SCHEDULE.every(([, awayId, homeId]) => teamIdSet.has(awayId) && teamIdSet.has(homeId))
  ) {
    return REAL_2026_SCHEDULE.map(([week, awayId, homeId], idx) => ({
      id: `m2026-w${week}-${homeId}-${awayId}-${idx}`,
      week,
      homeTeamId: homeId,
      awayTeamId: awayId,
      isPlayed: false
    }));
  }

  // Group teams by NFL division in deterministic order
  const divisionKeys = [
    'AFC-EAST', 'AFC-NORTH', 'AFC-SOUTH', 'AFC-WEST',
    'NFC-EAST', 'NFC-NORTH', 'NFC-SOUTH', 'NFC-WEST'
  ];
  const divisions: Record<string, Team[]> = {};
  for (const team of teams) {
    const key = `${team.conference}-${team.division}`;
    if (!divisions[key]) divisions[key] = [];
    divisions[key].push(team);
  }

  const allDivKeysPresent =
    teams.length === 32 &&
    divisionKeys.every(k => divisions[k] && divisions[k].length === 4);

  const weeklyPairs: Record<number, SchedulePair[]> = {};
  for (let w = 1; w <= totalWeeks; w++) weeklyPairs[w] = [];

  if (allDivKeysPresent) {
    const divGroups = divisionKeys.map(k => [...divisions[k]]);
    const perfectMatchings = pairDivisionsFor17Games(divGroups, season, priorStandings);

    // Fix Weeks 1, 2, 3 (Division First Leg), Weeks 16, 17, 18 (Division Return Leg),
    // Week 4 (1st Cross-Conf Matching), Week 15 (17th Game Matching) -> 8 full 16-game weeks
    weeklyPairs[1] = perfectMatchings[0];
    weeklyPairs[2] = perfectMatchings[1];
    weeklyPairs[3] = perfectMatchings[2];
    weeklyPairs[4] = perfectMatchings[10];
    weeklyPairs[15] = perfectMatchings[16];
    weeklyPairs[16] = perfectMatchings[3];
    weeklyPairs[17] = perfectMatchings[4];
    weeklyPairs[18] = perfectMatchings[5];

    // Middle 9 perfect matchings form a 9-regular simple graph (zero divisional edges, zero repeats)
    const middleIndices = [6, 7, 8, 9, 11, 12, 13, 14, 15];
    // Deterministic season shuffle of middle edge order so week-to-week matchups rotate smoothly
    const middleEdges = middleIndices.flatMap((mIdx, offset) => {
      const m = perfectMatchings[mIdx];
      const rot = (season + offset) % m.length;
      return [...m.slice(rot), ...m.slice(0, rot)];
    });
    const middleWeeks = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    const coloredMiddle = colorMiddleWeeks(
      teams.map(t => t.id),
      middleEdges,
      middleWeeks
    );
    for (const w of middleWeeks) {
      weeklyPairs[w] = coloredMiddle[w];
    }
  } else {
    // Fallback for custom non-32-team leagues: round-robin up to min(17, n-1) games
    const ids = teams.map(t => t.id);
    if (ids.length % 2 === 1) ids.push('BYE');
    const n = ids.length;
    const fixed = ids[0];
    const rot = ids.slice(1);
    const maxRounds = Math.min(totalWeeks, n - 1);
    for (let w = 1; w <= maxRounds; w++) {
      const line = [fixed, ...rot];
      for (let i = 0; i < n / 2; i++) {
        const a = line[i];
        const b = line[n - 1 - i];
        if (a !== 'BYE' && b !== 'BYE') {
          const flip = (w + i) % 2 === 1;
          weeklyPairs[w].push({ home: flip ? b : a, away: flip ? a : b });
        }
      }
      rot.unshift(rot.pop()!);
    }
  }

  let matchIndex = 0;
  for (let week = 1; week <= totalWeeks; week++) {
    for (const pair of weeklyPairs[week]) {
      matches.push({
        id: `m-s${season}-w${week}-${pair.home}-${pair.away}-${matchIndex++}`,
        week,
        homeTeamId: pair.home,
        awayTeamId: pair.away,
        isPlayed: false
      });
    }
  }

  return matches;
}

export const CONFERENCE_DIVISIONS = ['EAST', 'NORTH', 'SOUTH', 'WEST'] as const;
export type DivisionName = (typeof CONFERENCE_DIVISIONS)[number];

export const DIVISION_ORDER: { conference: 'AFC' | 'NFC'; division: DivisionName; label: string }[] = [
  { conference: 'AFC', division: 'EAST', label: 'AFC EAST' },
  { conference: 'AFC', division: 'NORTH', label: 'AFC NORTH' },
  { conference: 'AFC', division: 'SOUTH', label: 'AFC SOUTH' },
  { conference: 'AFC', division: 'WEST', label: 'AFC WEST' },
  { conference: 'NFC', division: 'EAST', label: 'NFC EAST' },
  { conference: 'NFC', division: 'NORTH', label: 'NFC NORTH' },
  { conference: 'NFC', division: 'SOUTH', label: 'NFC SOUTH' },
  { conference: 'NFC', division: 'WEST', label: 'NFC WEST' }
];

function computeH2HWinPct(
  teamAId: string,
  teamBId: string,
  schedule?: GameScheduleMatch[]
): number | null {
  if (!schedule || schedule.length === 0) return null;
  let winsA = 0;
  let winsB = 0;
  let games = 0;
  for (const m of schedule) {
    if (!m.isPlayed || m.isPlayoff || m.homeScore === undefined || m.awayScore === undefined) continue;
    if (
      (m.homeTeamId === teamAId && m.awayTeamId === teamBId) ||
      (m.homeTeamId === teamBId && m.awayTeamId === teamAId)
    ) {
      games++;
      const aScore = m.homeTeamId === teamAId ? m.homeScore : m.awayScore;
      const bScore = m.homeTeamId === teamBId ? m.homeScore : m.awayScore;
      if (aScore > bScore) winsA++;
      else if (bScore > aScore) winsB++;
      else {
        winsA += 0.5;
        winsB += 0.5;
      }
    }
  }
  if (games === 0) return null;
  if (winsA === winsB) return null;
  return winsA - winsB; // > 0 means A won H2H, < 0 means B won H2H
}

function compareTeamRecords(
  a: { team: Team; standing: TeamStanding; winPct: number },
  b: { team: Team; standing: TeamStanding; winPct: number },
  schedule?: GameScheduleMatch[]
): number {
  if (Math.abs(b.winPct - a.winPct) > 1e-6) return b.winPct - a.winPct;

  // 1. Head-to-Head tiebreaker
  const h2h = computeH2HWinPct(a.team.id, b.team.id, schedule);
  if (h2h !== null) return h2h > 0 ? -1 : 1;

  // 2. Division record (if same division)
  if (a.team.conference === b.team.conference && a.team.division === b.team.division) {
    const dgA = a.standing.divisionWins + a.standing.divisionLosses;
    const dgB = b.standing.divisionWins + b.standing.divisionLosses;
    const divPctA = dgA > 0 ? a.standing.divisionWins / dgA : 0;
    const divPctB = dgB > 0 ? b.standing.divisionWins / dgB : 0;
    if (Math.abs(divPctB - divPctA) > 1e-6) return divPctB - divPctA;
  }

  // 3. Conference record (if same conference)
  if (a.team.conference === b.team.conference) {
    const cgA = a.standing.confWins + a.standing.confLosses;
    const cgB = b.standing.confWins + b.standing.confLosses;
    const confPctA = cgA > 0 ? a.standing.confWins / cgA : 0;
    const confPctB = cgB > 0 ? b.standing.confWins / cgB : 0;
    if (Math.abs(confPctB - confPctA) > 1e-6) return confPctB - confPctA;
  }

  // 4. Point differential
  const diffA = a.standing.pointsFor - a.standing.pointsAgainst;
  const diffB = b.standing.pointsFor - b.standing.pointsAgainst;
  if (diffB !== diffA) return diffB - diffA;

  // 5. Points scored
  if (b.standing.pointsFor !== a.standing.pointsFor) {
    return b.standing.pointsFor - a.standing.pointsFor;
  }

  return a.team.id.localeCompare(b.team.id);
}

export function sortStandings(
  standings: Record<string, TeamStanding>,
  teams: Team[],
  conferenceFilter?: 'AFC' | 'NFC',
  divisionFilter?: DivisionName,
  schedule?: GameScheduleMatch[]
): { team: Team; standing: TeamStanding; winPct: number; seed?: number }[] {
  const teamMap = new Map(teams.map(t => [t.id, t]));

  let list = Object.values(standings).map(standing => {
    const team = teamMap.get(standing.teamId)!;
    const totalGames = standing.wins + standing.losses + standing.ties;
    const winPct = totalGames > 0 ? (standing.wins + standing.ties * 0.5) / totalGames : 0;
    return {
      team,
      standing,
      winPct
    };
  }).filter(item => Boolean(item.team));

  if (conferenceFilter) {
    list = list.filter(item => item.team.conference === conferenceFilter);
  }
  if (divisionFilter) {
    list = list.filter(item => item.team.division === divisionFilter);
  }

  list.sort((a, b) => compareTeamRecords(a, b, schedule));

  return list;
}

export function getDivisionStandings(
  standings: Record<string, TeamStanding>,
  teams: Team[],
  conference: 'AFC' | 'NFC',
  division: DivisionName,
  schedule?: GameScheduleMatch[]
) {
  return sortStandings(standings, teams, conference, division, schedule);
}

export function calculatePlayoffSeeds(
  standings: Record<string, TeamStanding>,
  teams: Team[],
  conference: 'AFC' | 'NFC',
  schedule?: GameScheduleMatch[]
): { seed: number; team: Team; standing: TeamStanding }[] {
  const confTeams = teams.filter(t => t.conference === conference);
  const divisions = ['EAST', 'NORTH', 'SOUTH', 'WEST'] as const;

  const divWinners: { team: Team; standing: TeamStanding; winPct: number }[] = [];
  const otherTeams: { team: Team; standing: TeamStanding; winPct: number }[] = [];

  for (const div of divisions) {
    const divList = confTeams
      .filter(t => t.division === div)
      .map(t => {
        const s = standings[t.id] || {
          teamId: t.id, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0,
          streak: 0, divisionWins: 0, divisionLosses: 0, confWins: 0, confLosses: 0
        };
        const g = s.wins + s.losses + s.ties;
        const winPct = g > 0 ? (s.wins + s.ties * 0.5) / g : 0;
        return { team: t, standing: s, winPct };
      })
      .sort((a, b) => compareTeamRecords(a, b, schedule));

    if (divList.length > 0) {
      divWinners.push(divList[0]);
      for (let i = 1; i < divList.length; i++) {
        otherTeams.push(divList[i]);
      }
    }
  }

  // Sort division winners for seeds 1 - 4
  divWinners.sort((a, b) => compareTeamRecords(a, b, schedule));

  // Sort wild cards for seeds 5 - 7
  otherTeams.sort((a, b) => compareTeamRecords(a, b, schedule));

  const seeded: { seed: number; team: Team; standing: TeamStanding }[] = [];
  divWinners.forEach((item, idx) => {
    seeded.push({ seed: idx + 1, team: item.team, standing: item.standing });
  });

  otherTeams.slice(0, 3).forEach((item, idx) => {
    seeded.push({ seed: idx + 5, team: item.team, standing: item.standing });
  });

  return seeded;
}

function getWinnerId(m: GameScheduleMatch): string | null {
  if (!m.isPlayed || m.homeScore === undefined || m.awayScore === undefined) return null;
  if (m.homeScore === m.awayScore) return null;
  return m.homeScore > m.awayScore ? m.homeTeamId : m.awayTeamId;
}

export function ensurePlayoffWeekMatches(career: CareerSaveData): CareerSaveData {
  if (career.week < 19 || career.phase === 'OFFSEASON') return career;

  const schedule = [...career.schedule];
  const afcSeeds = calculatePlayoffSeeds(career.standings, career.teams, 'AFC', career.schedule);
  const nfcSeeds = calculatePlayoffSeeds(career.standings, career.teams, 'NFC', career.schedule);

  const seedMap = new Map<string, number>();
  afcSeeds.forEach(s => seedMap.set(s.team.id, s.seed));
  nfcSeeds.forEach(s => seedMap.set(s.team.id, s.seed));

  const hasWeek = (w: number) => schedule.some(m => m.week === w);

  // Week 19: Wild Card (#2v#7, #3v#6, #4v#5 in both conferences)
  if (career.week >= 19 && !hasWeek(19)) {
    const addWC = (seeds: { seed: number; team: Team }[], prefix: string) => {
      if (seeds.length < 7) return;
      const pairs: [number, number][] = [[1, 6], [2, 5], [3, 4]]; // 0-indexed for #2v#7, #3v#6, #4v#5
      pairs.forEach(([hIdx, aIdx], idx) => {
        schedule.push({
          id: `po-w19-${prefix}-${idx}`,
          week: 19,
          homeTeamId: seeds[hIdx].team.id,
          awayTeamId: seeds[aIdx].team.id,
          isPlayed: false,
          isPlayoff: true,
          playoffRound: 'WILD_CARD'
        });
      });
    };
    addWC(afcSeeds, 'afc');
    addWC(nfcSeeds, 'nfc');
  }

  // Week 20: Divisional (#1 hosts lowest surviving seed, remaining two winners play at higher seed)
  if (career.week >= 20 && !hasWeek(20)) {
    const buildDiv = (seeds: { seed: number; team: Team }[], prefix: string) => {
      if (seeds.length < 7) return;
      const confIds = new Set(seeds.map(s => s.team.id));
      const wcMatches = schedule.filter(m => m.week === 19 && confIds.has(m.homeTeamId));
      const winners = wcMatches
        .map(m => getWinnerId(m))
        .filter((id): id is string => Boolean(id))
        .sort((a, b) => (seedMap.get(a) || 99) - (seedMap.get(b) || 99));

      if (winners.length === 3) {
        const oneSeedId = seeds[0].team.id;
        schedule.push({
          id: `po-w20-${prefix}-0`,
          week: 20,
          homeTeamId: oneSeedId,
          awayTeamId: winners[2],
          isPlayed: false,
          isPlayoff: true,
          playoffRound: 'DIVISIONAL'
        });
        schedule.push({
          id: `po-w20-${prefix}-1`,
          week: 20,
          homeTeamId: winners[0],
          awayTeamId: winners[1],
          isPlayed: false,
          isPlayoff: true,
          playoffRound: 'DIVISIONAL'
        });
      }
    };
    buildDiv(afcSeeds, 'afc');
    buildDiv(nfcSeeds, 'nfc');
  }

  // Week 21: Conference Championships
  if (career.week >= 21 && !hasWeek(21)) {
    const buildConf = (seeds: { seed: number; team: Team }[], prefix: string) => {
      const confIds = new Set(seeds.map(s => s.team.id));
      const divMatches = schedule.filter(m => m.week === 20 && confIds.has(m.homeTeamId));
      const winners = divMatches
        .map(m => getWinnerId(m))
        .filter((id): id is string => Boolean(id))
        .sort((a, b) => (seedMap.get(a) || 99) - (seedMap.get(b) || 99));

      if (winners.length === 2) {
        schedule.push({
          id: `po-w21-${prefix}`,
          week: 21,
          homeTeamId: winners[0],
          awayTeamId: winners[1],
          isPlayed: false,
          isPlayoff: true,
          playoffRound: 'CONFERENCE'
        });
      }
    };
    buildConf(afcSeeds, 'afc');
    buildConf(nfcSeeds, 'nfc');
  }

  // Week 22: Crazy Bowl Championship (alternates designated AFC/NFC home team by season)
  if (career.week >= 22 && !hasWeek(22)) {
    const afcIds = new Set(afcSeeds.map(s => s.team.id));
    const nfcIds = new Set(nfcSeeds.map(s => s.team.id));
    const afcChampMatch = schedule.find(m => m.week === 21 && afcIds.has(m.homeTeamId));
    const nfcChampMatch = schedule.find(m => m.week === 21 && nfcIds.has(m.homeTeamId));
    const afcChampId = afcChampMatch ? getWinnerId(afcChampMatch) : null;
    const nfcChampId = nfcChampMatch ? getWinnerId(nfcChampMatch) : null;

    if (afcChampId && nfcChampId) {
      const afcHome = career.season % 2 === 0;
      schedule.push({
        id: `po-w22-crazybowl`,
        week: 22,
        homeTeamId: afcHome ? afcChampId : nfcChampId,
        awayTeamId: afcHome ? nfcChampId : afcChampId,
        isPlayed: false,
        isPlayoff: true,
        playoffRound: 'CRAZY_BOWL'
      });
    }
  }

  return {
    ...career,
    phase: career.week === 22 ? 'CHAMPIONSHIP' : 'PLAYOFFS',
    schedule
  };
}

export function advancePlayoffOrSeasonState(career: CareerSaveData): CareerSaveData {
  // Check if all matches of the current week are completed
  const currentWeekMatches = career.schedule.filter(m => m.week === career.week);
  const allPlayed = currentWeekMatches.length > 0 && currentWeekMatches.every(m => m.isPlayed);

  if (!allPlayed) {
    return career;
  }

  if (career.week < 18) {
    return {
      ...career,
      week: career.week + 1,
      phase: 'REGULAR_SEASON'
    };
  }

  if (career.week === 18) {
    return ensurePlayoffWeekMatches({
      ...career,
      week: 19,
      phase: 'PLAYOFFS'
    });
  }

  if (career.week >= 19 && career.week < 22) {
    return ensurePlayoffWeekMatches({
      ...career,
      week: career.week + 1,
      phase: career.week + 1 === 22 ? 'CHAMPIONSHIP' : 'PLAYOFFS'
    });
  }

  if (career.week === 22) {
    // Crazy Bowl completed! Record Champion and enter Offseason
    const bowlMatch = currentWeekMatches[0];
    if (bowlMatch && bowlMatch.homeScore !== undefined && bowlMatch.awayScore !== undefined && bowlMatch.homeScore !== bowlMatch.awayScore) {
      const homeWon = bowlMatch.homeScore > bowlMatch.awayScore;
      const championTeamId = homeWon ? bowlMatch.homeTeamId : bowlMatch.awayTeamId;
      const runnerUpTeamId = homeWon ? bowlMatch.awayTeamId : bowlMatch.homeTeamId;
      const championScore = homeWon ? bowlMatch.homeScore : bowlMatch.awayScore;
      const runnerUpScore = homeWon ? bowlMatch.awayScore : bowlMatch.homeScore;
      const champTeam = career.teams.find(t => t.id === championTeamId);
      const champActivePool = champTeam
        ? (champTeam.roster.filter(p => !p.isBenched && !p.injuryStatus).length > 0
            ? champTeam.roster.filter(p => !p.isBenched && !p.injuryStatus)
            : champTeam.roster)
        : [];
      const mvpPlayer = [...champActivePool].sort((a, b) => {
        const scorePlayer = (p: Player) => {
          const s = p.seasonStats;
          return (
            p.overall * 1.4 +
            s.passTds * 4 +
            s.passYards * 0.015 +
            s.rushTds * 6 +
            s.rushYards * 0.04 +
            s.recTds * 6 +
            s.recYards * 0.04 +
            s.sacks * 5 +
            s.interceptions * 7 +
            (p.position === 'QB' ? 18 : 0)
          );
        };
        return scorePlayer(b) - scorePlayer(a);
      })[0] || champTeam?.roster[0];
      const alreadyRecorded = (career.history || []).some(h => h.season === career.season);
      const alreadyAwarded = (career.awards || []).some(a => a.season === career.season);
      const seasonAwards = alreadyAwarded
        ? career.awards
        : [
            ...(career.awards || []),
            ...computeSeasonAwards(career.teams, career.standings, career.season)
          ];

      const history = alreadyRecorded
        ? career.history
        : [
            ...(career.history || []),
            {
              season: career.season,
              championTeamId,
              runnerUpTeamId,
              championScore,
              runnerUpScore,
              mvpName: mvpPlayer ? formatPlayerName(mvpPlayer) : 'Team MVP'
            }
          ];

      return {
        ...career,
        week: 23,
        phase: 'OFFSEASON',
        history,
        awards: seasonAwards
      };
    }
  }

  return career;
}

function getPositionRetirementChance(player: Player): number {
  const nextAge = player.age + 1;
  const ovr = player.overall;
  const pos = player.position;
  const lowMoraleFactor = player.morale < 60 ? 0.04 : 0;

  // Star players (78+ OVR) don't hang it up early in their career
  if (ovr >= 78 && nextAge < 35) return 0;
  if (ovr >= 74 && nextAge < 33) return 0;

  if (pos === 'QB' || pos === 'K' || pos === 'P') {
    if (nextAge >= 43) return 1.0;
    if (nextAge <= 36) return ovr < 70 && nextAge >= 34 ? 0.04 : 0;
    const baseByAge: Record<number, number> = {
      37: 0.03,
      38: 0.07,
      39: 0.14,
      40: 0.25,
      41: 0.44,
      42: 0.70
    };
    const eliteDiscount = ovr >= 85 ? -0.10 : ovr < 75 ? 0.10 : 0;
    return Math.max(0, Math.min(0.95, (baseByAge[nextAge] ?? 0.25) + eliteDiscount + lowMoraleFactor));
  }

  if (pos === 'RB' || pos === 'WR' || pos === 'CB') {
    if (nextAge >= 38) return 1.0;
    if (nextAge <= 32) return 0;
    const baseByAge: Record<number, number> = {
      33: 0.02,
      34: 0.05,
      35: 0.12,
      36: 0.26,
      37: 0.52
    };
    const ratingAdj = ovr >= 85 ? -0.08 : ovr < 75 ? 0.12 : 0;
    return Math.max(0, Math.min(0.95, (baseByAge[nextAge] ?? 0.25) + ratingAdj + lowMoraleFactor));
  }

  // TE, LB, S, DE, DT, OL
  if (nextAge >= 39) return 1.0;
  if (nextAge <= 33) return 0;
  const baseByAge: Record<number, number> = {
    34: 0.02,
    35: 0.06,
    36: 0.15,
    37: 0.32,
    38: 0.58
  };
  const ratingAdj = ovr >= 85 ? -0.08 : ovr < 75 ? 0.12 : 0;
  return Math.max(0, Math.min(0.95, (baseByAge[nextAge] ?? 0.25) + ratingAdj + lowMoraleFactor));
}

function getCorePositions(pos: Position): (keyof Player['attributes'])[] {
  switch (pos) {
    case 'QB': return ['throwPower', 'throwAccuracy', 'awareness', 'mobility', 'stamina'];
    case 'RB': return ['speed', 'agility', 'carrying', 'vision', 'strength'];
    case 'WR': return ['speed', 'catching', 'routeRunning', 'agility', 'jumping'];
    case 'TE': return ['catching', 'strength', 'routeRunning', 'runBlock', 'speed'];
    case 'OL': case 'LT': case 'LG': case 'C': case 'RG': case 'RT':
      return ['passBlock', 'runBlock', 'strength', 'awareness'];
    case 'DE': case 'DT':
      return ['passRush', 'runDefense', 'strength', 'tackling'];
    case 'LB':
      return ['tackling', 'speed', 'coverage', 'runDefense', 'awareness'];
    case 'CB': case 'S':
      return ['coverage', 'speed', 'agility', 'tackling', 'jumping'];
    case 'K': case 'P':
      return ['kickPower', 'kickAccuracy', 'awareness'];
    default:
      return ['speed', 'strength', 'agility', 'awareness'];
  }
}

function applyOffseasonProgression(player: Player): Player {
  const nextAge = player.age + 1;
  const attrs = { ...player.attributes };
  const clampAttr = (v: number) => Math.max(45, Math.min(99, Math.round(v)));
  const coreKeys = getCorePositions(player.position);

  if (nextAge <= 25) {
    // Young players develop briskly toward their ceiling so drafted talent replaces aging veterans
    const gap = Math.max(0, player.potential - player.overall);
    const boostCount = gap >= 6 ? 4 : gap >= 2 ? 3 : 2;
    for (let i = 0; i < boostCount; i++) {
      const k = coreKeys[Math.floor(Math.random() * coreKeys.length)];
      const cur = attrs[k] ?? player.overall;
      const gain = gap >= 7 ? 2 : 1;
      if (cur < 99) attrs[k] = clampAttr(cur + gain);
    }
    attrs.awareness = clampAttr((attrs.awareness ?? 70) + 2);
  } else if (nextAge <= 28) {
    if (player.overall < player.potential) {
      const k = coreKeys[Math.floor(Math.random() * coreKeys.length)];
      attrs[k] = clampAttr((attrs[k] ?? player.overall) + 1);
      const k2 = coreKeys[Math.floor(Math.random() * coreKeys.length)];
      attrs[k2] = clampAttr((attrs[k2] ?? player.overall) + 1);
    }
    if (Math.random() < 0.65) {
      attrs.awareness = clampAttr((attrs.awareness ?? 73) + 1);
    }
  } else if (nextAge <= 31) {
    // Prime years (29-31): hold athletic ratings steady; awareness sharpens
    if (player.morale >= 78 && Math.random() < 0.65) {
      attrs.awareness = clampAttr((attrs.awareness ?? 75) + 1);
    }
  } else {
    // Age 32+ gradual decline curve (softer on QB/K/P and elite veterans)
    const isLongevityPos = player.position === 'QB' || player.position === 'K' || player.position === 'P';
    const decaySeverity = nextAge >= 36 ? 2 : nextAge >= 32 ? 1 : 0;
    if (decaySeverity > 0) {
      if (Math.random() < (isLongevityPos ? 0.3 : 0.58)) {
        attrs.speed = clampAttr((attrs.speed ?? 75) - (nextAge >= 35 && !isLongevityPos ? 2 : 1));
      }
      if (Math.random() < (isLongevityPos ? 0.25 : 0.52)) {
        attrs.agility = clampAttr((attrs.agility ?? 75) - (nextAge >= 35 && !isLongevityPos ? 2 : 1));
      }
      if (nextAge >= 34 && Math.random() < 0.55) {
        attrs.stamina = clampAttr((attrs.stamina ?? 75) - (nextAge >= 36 ? 2 : 1));
      }
      if (!isLongevityPos && nextAge >= 35 && Math.random() < 0.4) {
        const physicalAttr = coreKeys[0];
        attrs[physicalAttr] = clampAttr((attrs[physicalAttr] ?? 75) - 1);
      }
    }
    if (nextAge <= 36 && Math.random() < 0.5) {
      attrs.awareness = clampAttr((attrs.awareness ?? 78) + 1);
    }
  }

  const nextOverall = calculateOverall(player.position, attrs);
  return {
    ...player,
    age: nextAge,
    experience: player.experience + 1,
    attributes: attrs,
    overall: nextOverall,
    injuryStatus: undefined,
    seasonStats: createEmptyStats()
  };
}

function estimateMarketSalary(player: Player): number {
  const base = Math.max(1.2, (player.overall - 54) * 0.48);
  const posMult =
    player.position === 'QB' ? 1.38
    : (player.position === 'WR' || player.position === 'DE' || player.position === 'CB') ? 1.12
    : (player.position === 'K' || player.position === 'P') ? 0.38
    : 1.0;
  const ageMult = player.age >= 33 ? 0.78 : player.age <= 25 ? 1.06 : 1.0;
  return +Math.max(1.0, Math.min(48, base * posMult * ageMult)).toFixed(1);
}

function countPlayerMvps(player: Player, teamAbbr: string, awards: LeagueAward[]): number {
  const fullName = `${player.firstName} ${player.lastName}`.toLowerCase();
  const shortName = formatPlayerName(player).toLowerCase();
  return (awards || []).filter(a => {
    if (a.award !== 'MVP') return false;
    const wName = (a.winnerName || '').toLowerCase();
    const sameTeam = !a.winnerTeam || a.winnerTeam.toUpperCase() === teamAbbr.toUpperCase();
    return sameTeam && (wName === fullName || wName === shortName);
  }).length;
}

function countPlayerChampionshipsDuringCareer(
  player: Player,
  teamId: string,
  endedSeason: number,
  history: CareerSaveData['history']
): number {
  const earliestCareerSeason = Math.max(1, endedSeason - player.experience);
  return (history || []).filter(
    h => h.championTeamId === teamId && h.season >= earliestCareerSeason && h.season <= endedSeason
  ).length;
}

function formatRetiredCareerLine(p: Player): string {
  const c = p.careerStats;
  if (p.position === 'QB' && (c.passYards > 0 || c.passTds > 0)) {
    return `${c.passYards.toLocaleString()} Pass Yds · ${c.passTds} TD · ${c.games} GP`;
  }
  if (p.position === 'RB' && (c.rushYards > 0 || c.rushTds > 0)) {
    return `${c.rushYards.toLocaleString()} Rush Yds · ${c.rushTds} TD · ${c.games} GP`;
  }
  if ((p.position === 'WR' || p.position === 'TE') && (c.recYards > 0 || c.receptions > 0)) {
    return `${c.receptions} Rec · ${c.recYards.toLocaleString()} Yds · ${c.recTds} TD`;
  }
  if ((p.position === 'K' || p.position === 'P') && (c.fgMade > 0 || c.punts > 0)) {
    return p.position === 'K'
      ? `${c.fgMade}/${c.fgAttempts} FG · ${c.games} GP`
      : `${c.punts} Punts · ${c.puntYards.toLocaleString()} Yds`;
  }
  if (c.tackles > 0 || c.sacks > 0 || c.interceptions > 0) {
    return `${c.tackles} TKL · ${c.sacks} SCK · ${c.interceptions} INT`;
  }
  return `${Math.max(1, p.experience)} Seasons · Peak ${p.overall} OVR`;
}

export function advanceToNextSeason(career: CareerSaveData): CareerSaveData {
  const nextSeason = career.season + 1;
  const hofList = [...(career.hallOfFame || INITIAL_HALL_OF_FAME)];
  const hofKeys = new Set(hofList.map(h => `${h.playerName.toLowerCase()}__${h.teamId}`));
  const seasonAlreadyHasInductee = hofList.some(
    h => h.inductedSeason === career.season && !h.id.startsWith('hof-legend-')
  );

  interface HofCandidate {
    player: Player;
    team: Team;
    champs: number;
    mvps: number;
    score: number;
    summaryRef: RetiredPlayerSummary;
    isUserTeam: boolean;
  }
  const hofCandidates: HofCandidate[] = [];

  const userRetirements: RetiredPlayerSummary[] = [];
  const notableLeagueRetirements: RetiredPlayerSummary[] = [];
  let totalLeagueRetirements = 0;
  const hofInductees: OffseasonReport['hofInductees'] = [];
  const userContractMoves: OffseasonRosterMove[] = [];
  const userTopProgressions: OffseasonReport['userTopProgressions'] = [];
  const offseasonNews: NonNullable<CareerSaveData['recentNews']> = [];

  const claimedOriginalsByRound = new Set<string>();
  career.teams.forEach(t => {
    (t.draftPicks || []).forEach(pk => {
      if (pk.year === nextSeason && pk.originalTeamId) {
        claimedOriginalsByRound.add(`${pk.round}__${pk.originalTeamId}`);
      }
    });
  });

  const updatedTeams = career.teams.map(team => {
    const isUserTeam = team.id === career.userTeamId;
    const capLimit = team.salaryCap || 300;
    const retainedPool: Player[] = [];
    const expiredPool: Player[] = [];

    // 1. Evaluate Retirements + Offseason Progression + Contract Countdown
    for (const p of team.roster) {
      const retireProb = getPositionRetirementChance(p);
      if (Math.random() < retireProb) {
        totalLeagueRetirements += 1;
        const playerChamps = countPlayerChampionshipsDuringCareer(p, team.id, career.season, career.history);
        const playerMvps = countPlayerMvps(p, team.abbreviation, career.awards);
        const key = `${p.firstName} ${p.lastName}__${team.id}`.toLowerCase();

        const retiredSummary: RetiredPlayerSummary = {
          playerId: p.id,
          playerName: `${p.firstName} ${p.lastName}`,
          position: p.position,
          teamId: team.id,
          teamAbbr: team.abbreviation,
          age: p.age,
          experience: p.experience,
          overall: p.overall,
          hofInducted: false,
          careerLine: formatRetiredCareerLine(p)
        };

        if (!seasonAlreadyHasInductee && isPlayerHofEligible(p) && !hofKeys.has(key)) {
          const cs = p.careerStats;
          const score =
            p.overall * 3 +
            playerMvps * 50 +
            playerChamps * 25 +
            p.experience * 2.5 +
            cs.passYards / 500 +
            cs.rushYards / 180 +
            cs.recYards / 180 +
            cs.tackles / 14 +
            cs.sacks * 1.6 +
            cs.interceptions * 3.5 +
            cs.fgMade * 0.4 +
            (isUserTeam ? 10 : 0);

          hofCandidates.push({
            player: p,
            team,
            champs: playerChamps,
            mvps: playerMvps,
            score,
            summaryRef: retiredSummary,
            isUserTeam
          });
        }

        if (isUserTeam) {
          userRetirements.push(retiredSummary);
        } else if (p.overall >= 82) {
          notableLeagueRetirements.push(retiredSummary);
        }
        continue;
      }

      const prevOvr = p.overall;
      const progressed = applyOffseasonProgression(p);
      const nextContractYears = p.contractYears - 1;

      if (isUserTeam && progressed.overall !== prevOvr) {
        userTopProgressions.push({
          playerName: formatPlayerName(progressed),
          position: progressed.position,
          oldOverall: prevOvr,
          newOverall: progressed.overall,
          delta: progressed.overall - prevOvr,
          age: progressed.age
        });
      }

      if (nextContractYears <= 0) {
        expiredPool.push({ ...progressed, contractYears: 0 });
      } else {
        retainedPool.push({ ...progressed, contractYears: nextContractYears });
      }
    }

    // 2. Real Contract Expirations: Re-sign core players inside Cap / release excess expirations
    const payrollFromRetained = () => retainedPool.reduce((s, pl) => s + (pl.contractSalary || 0), 0);
    const hasActiveAtPos = (pos: Position) => retainedPool.some(pl => pl.position === pos);

    expiredPool.sort((a, b) => {
      const aStarter = a.isBenched ? 0 : 1;
      const bStarter = b.isBenched ? 0 : 1;
      if (aStarter !== bStarter) return bStarter - aStarter;
      return b.overall - a.overall;
    });

    for (const expPlayer of expiredPool) {
      const marketSalary = estimateMarketSalary(expPlayer);
      const curPayroll = payrollFromRetained();
      const capRoom = +(capLimit - curPayroll).toFixed(1);
      const isNeededStarter = !expPlayer.isBenched || !hasActiveAtPos(expPlayer.position);
      const minFitSalary = 1.0;
      const shouldKeep =
        capRoom >= minFitSalary &&
        ((isNeededStarter && (curPayroll + marketSalary <= capLimit || capRoom >= 1.0)) ||
          (!isNeededStarter && expPlayer.overall >= 76 && expPlayer.age <= 30 && curPayroll + marketSalary <= capLimit - 8 && retainedPool.length < MAX_ROSTER_SIZE - 3));

      if (shouldKeep) {
        const maxAffordable = Math.max(1.0, capRoom);
        const clampedSalary = +Math.max(1.0, Math.min(marketSalary, maxAffordable)).toFixed(1);
        const newYears = expPlayer.age >= 33 ? 1 : expPlayer.overall >= 85 ? 3 : 2;
        retainedPool.push({
          ...expPlayer,
          contractSalary: clampedSalary,
          contractYears: newYears
        });
        if (isUserTeam) {
          userContractMoves.push({
            playerName: formatPlayerName(expPlayer),
            position: expPlayer.position,
            action: 'RE-SIGNED',
            salary: clampedSalary,
            years: newYears,
            overall: expPlayer.overall
          });
        }
      } else if (isUserTeam) {
        userContractMoves.push({
          playerName: formatPlayerName(expPlayer),
          position: expPlayer.position,
          action: 'DEPARTED_FA',
          salary: marketSalary,
          years: 0,
          overall: expPlayer.overall
        });
      }
    }

    // 3. Ensure every core position is filled with competitive FA talent so rosters stay strong over 10+ seasons
    const teamCultureBoost = Math.round(((team.facilities?.scouting || 2) - 2) * 1.4);
    const coreRequirements: { pos: Position; minCount: number; targetRating: number }[] = [
      { pos: 'QB', minCount: 1, targetRating: 80 + teamCultureBoost },
      { pos: 'RB', minCount: 1, targetRating: 78 + teamCultureBoost },
      { pos: 'WR', minCount: 2, targetRating: 79 + teamCultureBoost },
      { pos: 'TE', minCount: 1, targetRating: 77 + teamCultureBoost },
      { pos: 'LT', minCount: 1, targetRating: 77 + teamCultureBoost },
      { pos: 'LG', minCount: 1, targetRating: 76 + teamCultureBoost },
      { pos: 'C', minCount: 1, targetRating: 77 + teamCultureBoost },
      { pos: 'RG', minCount: 1, targetRating: 76 + teamCultureBoost },
      { pos: 'RT', minCount: 1, targetRating: 77 + teamCultureBoost },
      { pos: 'DE', minCount: 2, targetRating: 79 + teamCultureBoost },
      { pos: 'DT', minCount: 1, targetRating: 77 + teamCultureBoost },
      { pos: 'LB', minCount: 2, targetRating: 78 + teamCultureBoost },
      { pos: 'CB', minCount: 2, targetRating: 79 + teamCultureBoost },
      { pos: 'S', minCount: 1, targetRating: 78 + teamCultureBoost },
      { pos: 'K', minCount: 1, targetRating: 77 },
      { pos: 'P', minCount: 1, targetRating: 76 }
    ];

    for (const req of coreRequirements) {
      while (retainedPool.filter(p => p.position === req.pos).length < req.minCount && retainedPool.length < MAX_ROSTER_SIZE) {
        const capRoom = Math.max(0, +(capLimit - payrollFromRetained()).toFixed(1));
        const rookieAge = 22 + Math.floor(Math.random() * 4);
        const signed = generatePlayer(req.pos, Math.min(86, req.targetRating), undefined, { age: rookieAge, isBenched: false });
        // Always fit core vacancy within remaining cap room (vet min $1.0M if cap is tight)
        signed.contractSalary = capRoom >= 1.0
          ? +Math.max(1.0, Math.min(signed.contractSalary, capRoom * 0.35)).toFixed(1)
          : 1.0;
        signed.contractYears = 2;
        retainedPool.push(signed);
        if (isUserTeam) {
          userContractMoves.push({
            playerName: formatPlayerName(signed),
            position: signed.position,
            action: 'SIGNED_FA',
            salary: signed.contractSalary,
            years: signed.contractYears,
            overall: signed.overall
          });
        }
      }
    }

    // For CPU teams that end up over cap due to multi-year contracts + core signings, release redundant bench depth
    if (!isUserTeam) {
      while (payrollFromRetained() > capLimit) {
        const expendable = [...retainedPool]
          .filter(p => p.isBenched && retainedPool.filter(r => r.position === p.position).length > 1)
          .sort((a, b) => (b.contractSalary / Math.max(50, b.overall)) - (a.contractSalary / Math.max(50, a.overall)))[0];
        if (!expendable) break;
        const idx = retainedPool.findIndex(r => r.id === expendable.id);
        if (idx >= 0) retainedPool.splice(idx, 1);
        else break;
      }
    }

    // Ensure starters are set cleanly; for CPU teams automatically start the highest-OVR players so drafted stars actually play!
    for (const req of coreRequirements) {
      const posPlayers = retainedPool.filter(p => p.position === req.pos);
      if (posPlayers.length === 0) continue;
      if (!isUserTeam) {
        const sorted = [...posPlayers].sort((a, b) => b.overall - a.overall);
        sorted.forEach((pl, idx) => {
          pl.isBenched = idx >= req.minCount;
        });
      } else if (posPlayers.filter(p => !p.isBenched).length < req.minCount) {
        const best = [...posPlayers].sort((a, b) => b.overall - a.overall).slice(0, req.minCount);
        best.forEach(b => { b.isBenched = false; });
      }
    }

    // Preserve ALL traded / acquired / extra picks for nextSeason without dropping multi-pick trades!
    const preservedFuturePicks = (team.draftPicks || []).filter(pk => pk.year > nextSeason);
    const ownedNextSeasonPicks = (team.draftPicks || []).filter(pk => pk.year === nextSeason);
    const defaultNextPicks: Team['draftPicks'] = [];
    for (let rIdx = 0; rIdx < 7; rIdx++) {
      const round = rIdx + 1;
      const key = `${round}__${team.id}`;
      if (!claimedOriginalsByRound.has(key)) {
        defaultNextPicks.push({
          id: `${team.id}-${nextSeason}-r${round}`,
          round,
          year: nextSeason,
          originalTeamId: team.id
        });
      }
    }

    return {
      ...team,
      budget: +(team.budget + 12).toFixed(1),
      roster: retainedPool.slice(0, MAX_ROSTER_SIZE),
      draftPicks: [...ownedNextSeasonPicks, ...defaultNextPicks, ...preservedFuturePicks]
    };
  });

  // Enforce strictly at most 1 Hall of Fame inductee per season year
  if (!seasonAlreadyHasInductee && hofCandidates.length > 0) {
    hofCandidates.sort((a, b) => b.score - a.score);
    const top = hofCandidates[0];
    const entry = buildHofEntry(top.player, top.team, career.season, top.champs, top.mvps);
    hofList.unshift(entry);
    top.summaryRef.hofInducted = true;
    if (!top.isUserTeam && !notableLeagueRetirements.some(r => r.playerId === top.player.id)) {
      notableLeagueRetirements.push(top.summaryRef);
    }
    hofInductees.push({
      playerName: entry.playerName,
      position: entry.position,
      teamAbbr: top.team.abbreviation,
      championships: top.champs,
      mvps: top.mvps,
      overallPeak: entry.overallPeak,
      highlight: entry.careerHighlight
    });
    offseasonNews.push({
      id: `hof-${career.season}-${top.player.id}`,
      week: 0,
      category: 'MILESTONE',
      text: `HALL OF FAME CLASS OF ${career.season}: ${top.team.abbreviation} ${top.player.position} ${entry.playerName} enshrined (1/yr)!`
    });
  }

  notableLeagueRetirements.sort((a, b) => b.overall - a.overall);
  userTopProgressions.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const offseasonReport: OffseasonReport = {
    seasonEnded: career.season,
    nextSeason,
    userRetirements,
    notableLeagueRetirements: notableLeagueRetirements.slice(0, 12),
    totalLeagueRetirements,
    hofInductees,
    userContractMoves,
    userTopProgressions: userTopProgressions.slice(0, 10)
  };

  if (userRetirements.length > 0) {
    offseasonNews.unshift({
      id: `ret-${career.season}-user`,
      week: 0,
      category: 'MILESTONE',
      text: `OFFSEASON RETIREMENTS: ${userRetirements.map(r => `${r.position} ${r.playerName} (Age ${r.age})`).slice(0, 3).join(', ')} hung up the cleats.`
    });
  }

  // Compute authentic NFL reverse-standings draft order BEFORE wiping regular-season standings
  const endedBowl = (career.history || []).find(h => h.season === career.season);
  const reverseByRecord = sortStandings(career.standings, career.teams, undefined, undefined, career.schedule)
    .reverse()
    .map(item => item.team.id);
  const lastSeasonDraftOrder = reverseByRecord.filter(
    id => id !== endedBowl?.championTeamId && id !== endedBowl?.runnerUpTeamId
  );
  if (endedBowl?.runnerUpTeamId && !lastSeasonDraftOrder.includes(endedBowl.runnerUpTeamId)) {
    lastSeasonDraftOrder.push(endedBowl.runnerUpTeamId);
  }
  if (endedBowl?.championTeamId && !lastSeasonDraftOrder.includes(endedBowl.championTeamId)) {
    lastSeasonDraftOrder.push(endedBowl.championTeamId);
  }

  return {
    ...career,
    season: nextSeason,
    week: 0,
    phase: 'DRAFT',
    teams: updatedTeams,
    hallOfFame: hofList,
    offseasonReport,
    inProgressMatch: undefined,
    activeDraftState: undefined,
    freeAgentPool: undefined,
    lastSeasonStandings: career.standings,
    lastSeasonDraftOrder,
    schedule: generateSeasonSchedule(updatedTeams, nextSeason, career.standings),
    standings: initializeStandings(updatedTeams),
    recentNews: [...offseasonNews, ...(career.recentNews || [])].slice(0, 12)
  };
}

