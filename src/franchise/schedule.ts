import { Team, GameScheduleMatch, TeamStanding, CareerSaveData } from '../types';
import { generatePlayer } from '../data/teams';
import { INITIAL_HALL_OF_FAME, isPlayerHofEligible, buildHofEntry } from '../data/hallOfFame';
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

export function generateSeasonSchedule(teams: Team[]): GameScheduleMatch[] {
  const matches: GameScheduleMatch[] = [];
  const totalWeeks = 18;
  const teamMap = new Map(teams.map(t => [t.id, t]));

  // Group teams by division
  const divisions: Record<string, Team[]> = {};
  for (const team of teams) {
    const key = `${team.conference}-${team.division}`;
    if (!divisions[key]) divisions[key] = [];
    divisions[key].push(team);
  }

  // Pre-generate divisional matchups (6 games per team)
  const divMatches: { home: string; away: string }[] = [];
  for (const divKey in divisions) {
    const divTeams = divisions[divKey];
    for (let i = 0; i < divTeams.length; i++) {
      for (let j = i + 1; j < divTeams.length; j++) {
        divMatches.push({ home: divTeams[i].id, away: divTeams[j].id });
        divMatches.push({ home: divTeams[j].id, away: divTeams[i].id });
      }
    }
  }

  // Distribute matchups over 18 weeks
  const teamIds = teams.map(t => t.id);
  const matchupsPerTeam: Record<string, Set<string>> = {};
  teamIds.forEach(id => (matchupsPerTeam[id] = new Set()));

  let matchIndex = 0;
  for (let week = 1; week <= totalWeeks; week++) {
    const availableThisWeek = new Set(teamIds);
    const weekMatches: { home: string; away: string }[] = [];

    // Prioritize divisional games on specific weeks (weeks 1-3 and 15-18)
    if (week <= 3 || week >= 15) {
      for (const m of divMatches) {
        if (
          availableThisWeek.has(m.home) &&
          availableThisWeek.has(m.away) &&
          !matchupsPerTeam[m.home].has(`${m.away}-w${week}`)
        ) {
          weekMatches.push(m);
          availableThisWeek.delete(m.home);
          availableThisWeek.delete(m.away);
          matchupsPerTeam[m.home].add(m.away);
          matchupsPerTeam[m.away].add(m.home);
        }
      }
    }

    // Pair remaining teams for this week
    const remaining = Array.from(availableThisWeek);
    for (let i = 0; i < remaining.length; i += 2) {
      if (i + 1 < remaining.length) {
        const home = remaining[i];
        const away = remaining[i + 1];
        weekMatches.push({ home, away });
        matchupsPerTeam[home].add(away);
        matchupsPerTeam[away].add(home);
      }
    }

    for (const m of weekMatches) {
      matches.push({
        id: `m-w${week}-${m.home}-${m.away}-${matchIndex++}`,
        week,
        homeTeamId: m.home,
        awayTeamId: m.away,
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

export function sortStandings(
  standings: Record<string, TeamStanding>,
  teams: Team[],
  conferenceFilter?: 'AFC' | 'NFC',
  divisionFilter?: DivisionName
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

  list.sort((a, b) => {
    if (b.winPct !== a.winPct) return b.winPct - a.winPct;
    const divPctA = (a.standing.divisionWins + a.standing.divisionLosses) > 0
      ? a.standing.divisionWins / (a.standing.divisionWins + a.standing.divisionLosses)
      : 0;
    const divPctB = (b.standing.divisionWins + b.standing.divisionLosses) > 0
      ? b.standing.divisionWins / (b.standing.divisionWins + b.standing.divisionLosses)
      : 0;
    if (divisionFilter && divPctB !== divPctA) return divPctB - divPctA;
    const diffA = a.standing.pointsFor - a.standing.pointsAgainst;
    const diffB = b.standing.pointsFor - b.standing.pointsAgainst;
    if (diffB !== diffA) return diffB - diffA;
    return b.standing.pointsFor - a.standing.pointsFor;
  });

  return list;
}

export function getDivisionStandings(
  standings: Record<string, TeamStanding>,
  teams: Team[],
  conference: 'AFC' | 'NFC',
  division: DivisionName
) {
  return sortStandings(standings, teams, conference, division);
}

export function calculatePlayoffSeeds(
  standings: Record<string, TeamStanding>,
  teams: Team[],
  conference: 'AFC' | 'NFC'
): { seed: number; team: Team; standing: TeamStanding }[] {
  const confTeams = teams.filter(t => t.conference === conference);
  const divisions = ['EAST', 'NORTH', 'SOUTH', 'WEST'] as const;

  const divWinners: { team: Team; standing: TeamStanding; winPct: number }[] = [];
  const otherTeams: { team: Team; standing: TeamStanding; winPct: number }[] = [];

  for (const div of divisions) {
    const divList = confTeams
      .filter(t => t.division === div)
      .map(t => {
        const s = standings[t.id];
        const g = s ? s.wins + s.losses + s.ties : 0;
        const winPct = g > 0 && s ? (s.wins + s.ties * 0.5) / g : 0;
        return { team: t, standing: s, winPct };
      })
      .sort((a, b) => {
        if (b.winPct !== a.winPct) return b.winPct - a.winPct;
        const diffA = (a.standing?.pointsFor || 0) - (a.standing?.pointsAgainst || 0);
        const diffB = (b.standing?.pointsFor || 0) - (b.standing?.pointsAgainst || 0);
        return diffB - diffA;
      });

    if (divList.length > 0) {
      divWinners.push(divList[0]);
      for (let i = 1; i < divList.length; i++) {
        otherTeams.push(divList[i]);
      }
    }
  }

  // Sort division winners for seeds 1 - 4
  divWinners.sort((a, b) => {
    if (b.winPct !== a.winPct) return b.winPct - a.winPct;
    return ((b.standing?.pointsFor || 0) - (b.standing?.pointsAgainst || 0)) -
           ((a.standing?.pointsFor || 0) - (a.standing?.pointsAgainst || 0));
  });

  // Sort wild cards for seeds 5 - 7
  otherTeams.sort((a, b) => {
    if (b.winPct !== a.winPct) return b.winPct - a.winPct;
    return ((b.standing?.pointsFor || 0) - (b.standing?.pointsAgainst || 0)) -
           ((a.standing?.pointsFor || 0) - (a.standing?.pointsAgainst || 0));
  });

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
  return m.homeScore >= m.awayScore ? m.homeTeamId : m.awayTeamId;
}

export function ensurePlayoffWeekMatches(career: CareerSaveData): CareerSaveData {
  if (career.week < 19 || career.phase === 'OFFSEASON') return career;

  const schedule = [...career.schedule];
  const afcSeeds = calculatePlayoffSeeds(career.standings, career.teams, 'AFC');
  const nfcSeeds = calculatePlayoffSeeds(career.standings, career.teams, 'NFC');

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
        // #1 plays lowest seed (winners[2]), winners[0] hosts winners[1]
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

  // Week 22: Crazy Bowl Championship
  if (career.week >= 22 && !hasWeek(22)) {
    const afcIds = new Set(afcSeeds.map(s => s.team.id));
    const nfcIds = new Set(nfcSeeds.map(s => s.team.id));
    const afcChampMatch = schedule.find(m => m.week === 21 && afcIds.has(m.homeTeamId));
    const nfcChampMatch = schedule.find(m => m.week === 21 && nfcIds.has(m.homeTeamId));
    const afcChampId = afcChampMatch ? getWinnerId(afcChampMatch) : null;
    const nfcChampId = nfcChampMatch ? getWinnerId(nfcChampMatch) : null;

    if (afcChampId && nfcChampId) {
      schedule.push({
        id: `po-w22-crazybowl`,
        week: 22,
        homeTeamId: afcChampId,
        awayTeamId: nfcChampId,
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
    if (bowlMatch && bowlMatch.homeScore !== undefined && bowlMatch.awayScore !== undefined) {
      const homeWon = bowlMatch.homeScore >= bowlMatch.awayScore;
      const championTeamId = homeWon ? bowlMatch.homeTeamId : bowlMatch.awayTeamId;
      const runnerUpTeamId = homeWon ? bowlMatch.awayTeamId : bowlMatch.homeTeamId;
      const championScore = homeWon ? bowlMatch.homeScore : bowlMatch.awayScore;
      const runnerUpScore = homeWon ? bowlMatch.awayScore : bowlMatch.homeScore;
      const champTeam = career.teams.find(t => t.id === championTeamId);
      const mvpPlayer = champTeam?.roster.find(p => p.position === 'QB') || champTeam?.roster[0];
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

export function advanceToNextSeason(career: CareerSaveData): CareerSaveData {
  const nextSeason = career.season + 1;
  const hofList = [...(career.hallOfFame || INITIAL_HALL_OF_FAME)];
  const hofKeys = new Set(hofList.map(h => `${h.playerName.toLowerCase()}__${h.teamId}`));

  const updatedTeams = career.teams.map(team => {
    const teamChamps = (career.history || []).filter(h => h.championTeamId === team.id).length;

    const newRoster = team.roster.map(p => {
      const nextAge = p.age + 1;
      if (nextAge > 38) {
        const key = `${p.firstName} ${p.lastName}__${team.id}`.toLowerCase();
        if (isPlayerHofEligible(p) && !hofKeys.has(key)) {
          hofKeys.add(key);
          hofList.unshift(buildHofEntry(p, team, career.season, teamChamps, 0));
        }
        // Retire veteran and sign fresh drafted rookie at same position
        return generatePlayer(p.position, Math.max(70, p.overall - 2));
      }
      return {
        ...p,
        age: nextAge,
        experience: p.experience + 1,
        contractYears: Math.max(1, p.contractYears - 1),
        injuryStatus: undefined,
        seasonStats: {
          games: 0,
          passYards: 0,
          passTds: 0,
          passAttempts: 0,
          passCompletions: 0,
          interceptionsThrown: 0,
          sacksTaken: 0,
          rushCarries: 0,
          rushYards: 0,
          rushTds: 0,
          fumbles: 0,
          receptions: 0,
          recYards: 0,
          recTds: 0,
          targets: 0,
          drops: 0,
          tackles: 0,
          tacklesForLoss: 0,
          sacks: 0,
          interceptions: 0,
          forcedFumbles: 0,
          defensiveTds: 0,
          fgMade: 0,
          fgAttempts: 0,
          punts: 0,
          puntYards: 0
        }
      };
    });

    const preservedFuturePicks = (team.draftPicks || []).filter(pk => pk.year > nextSeason);
    const nextSeasonPicks = Array.from({ length: 7 }, (_, rIdx) => {
      const round = rIdx + 1;
      const existingRoundPick = (team.draftPicks || []).find(pk => pk.year === nextSeason && pk.round === round);
      return existingRoundPick || {
        id: `${team.id}-${nextSeason}-r${round}`,
        round,
        year: nextSeason,
        originalTeamId: team.id
      };
    });

    return {
      ...team,
      budget: +(team.budget + 12).toFixed(1),
      roster: newRoster,
      draftPicks: [...nextSeasonPicks, ...preservedFuturePicks]
    };
  });

  return {
    ...career,
    season: nextSeason,
    week: 0,
    phase: 'DRAFT',
    teams: updatedTeams,
    hallOfFame: hofList,
    schedule: generateSeasonSchedule(updatedTeams),
    standings: initializeStandings(updatedTeams)
  };
}

