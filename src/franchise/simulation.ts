import { Team, GameScheduleMatch, TeamStanding, RivalryRecord, MatchBoxScore, Position, Player } from '../types';
import { recordRivalryMatchResult } from '../data/rivalries';
import { formatPlayerName } from '../utils/storage';

export interface SimNewsEvent {
  id: string;
  week: number;
  category: 'INJURY' | 'RECOVERY' | 'UPSET' | 'MILESTONE' | 'STARTER';
  text: string;
}

export interface StarterUpdateEvent {
  id: string;
  week: number;
  teamId: string;
  teamAbbr: string;
  position: Position;
  playerInName: string;
  playerInNumber: number;
  playerInOverall: number;
  playerOutName?: string;
  reason: string;
  headline: string;
}

export function calculateTeamRating(team: Team): { overall: number; offense: number; defense: number } {
  const offPositions = ['QB', 'RB', 'WR', 'TE', 'OL', 'LT', 'LG', 'C', 'RG', 'RT'];
  const defPositions = ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S'];

  const healthyOff = team.roster.filter(p => offPositions.includes(p.position) && !p.injuryStatus && !p.isBenched);
  const healthyDef = team.roster.filter(p => defPositions.includes(p.position) && !p.injuryStatus && !p.isBenched);

  const offPlayers = healthyOff.length >= 4 ? healthyOff : team.roster.filter(p => offPositions.includes(p.position) && !p.injuryStatus);
  const defPlayers = healthyDef.length >= 4 ? healthyDef : team.roster.filter(p => defPositions.includes(p.position) && !p.injuryStatus);

  const offAvg = offPlayers.length > 0
    ? offPlayers.reduce((acc, p) => acc + p.overall, 0) / offPlayers.length
    : 70;

  const defAvg = defPlayers.length > 0
    ? defPlayers.reduce((acc, p) => acc + p.overall, 0) / defPlayers.length
    : 70;

  const trainingBonus = ((team.facilities?.training ?? 3) - 3) * 0.5;
  const hcBonus = ((team.coaches?.find(c => c.role === 'HEAD_COACH')?.rating ?? 3) - 3) * 0.5;

  return {
    offense: Math.min(99, Math.round(offAvg + trainingBonus)),
    defense: Math.min(99, Math.round(defAvg + trainingBonus)),
    overall: Math.min(99, Math.round((offAvg + defAvg) / 2 + hcBonus))
  };
}

export interface LeagueOddsConfig {
  cpuDefenseOdds?: number;
  cpuOffenseOdds?: number;
  leagueParityOdds?: number;
  userTeamId?: string;
}

export function simulateGame(
  homeTeam: Team,
  awayTeam: Team,
  isPlayoff = false,
  odds?: LeagueOddsConfig
): { homeScore: number; awayScore: number; boxScore?: MatchBoxScore } {
  const homeRatings = calculateTeamRating(homeTeam);
  const awayRatings = calculateTeamRating(awayTeam);

  const defOdds = (odds?.cpuDefenseOdds ?? 100) / 100;
  const offOdds = (odds?.cpuOffenseOdds ?? 100) / 100;
  const parityOdds = (odds?.leagueParityOdds ?? 100) / 100;

  // Apply CPU odds shift when simulating against user's team or overall scoring parity
  const homeOffMod = odds?.userTeamId && homeTeam.id !== odds.userTeamId ? (offOdds - 1) * 14 : 0;
  const homeDefMod = odds?.userTeamId && homeTeam.id !== odds.userTeamId ? (defOdds - 1) * 14 : 0;
  const awayOffMod = odds?.userTeamId && awayTeam.id !== odds.userTeamId ? (offOdds - 1) * 14 : 0;
  const awayDefMod = odds?.userTeamId && awayTeam.id !== odds.userTeamId ? (defOdds - 1) * 14 : 0;

  // Home field advantage (+3 rating points)
  const homeAdvantage = 3 + (homeTeam.facilities?.stadium || 1);
  const homeNet = (homeRatings.offense + homeOffMod) - (awayRatings.defense + awayDefMod) + homeAdvantage;
  const awayNet = (awayRatings.offense + awayOffMod) - (homeRatings.defense + homeDefMod);

  // League parity controls upset variance (higher parity = wider swings / upsets)
  // Team quality genuinely matters: offensive edge adds authentic scoring separation
  const spread = (isPlayoff ? 16 : 14) * Math.max(0.6, Math.min(1.5, parityOdds));
  const ratingScale = 0.68 / Math.max(0.7, parityOdds * 0.95);

  // Authentic NFL baseline scoring: ~26-28 points average per team with high-scoring ceilings (35-48 pts)
  const homeBase = 26 + homeNet * ratingScale + (Math.random() * spread - spread / 2);
  const awayBase = 24 + awayNet * ratingScale + (Math.random() * spread - spread / 2);

  // Quantize into authentic football scores (combinations of 7-pt TDs and 3-pt FGs)
  const quantizeScore = (score: number) => {
    let s = Math.max(7, Math.round(score));
    const tds = Math.floor(s / 7);
    const rem = s % 7;
    let fgs = 0;
    if (rem >= 4) {
      fgs = 2; // e.g., 3 TD + 2 FG = 27
    } else if (rem >= 2) {
      fgs = 1; // e.g., 3 TD + 1 FG = 24
    }
    let res = Math.max(7, tds * 7 + fgs * 3);
    // Rare missed PAT or 2-point conversion
    if (tds >= 3 && Math.random() < 0.12) {
      res += Math.random() < 0.4 ? 1 : -1;
    }
    return Math.max(7, res);
  };

  let homeScore = quantizeScore(homeBase);
  let awayScore = quantizeScore(awayBase);

  // Resolve ties if playoff or regular season OT
  if (homeScore === awayScore) {
    if (isPlayoff || Math.random() > 0.12) {
      if (Math.random() > 0.48) {
        homeScore += Math.random() > 0.4 ? 6 : 3;
      } else {
        awayScore += Math.random() > 0.4 ? 6 : 3;
      }
    }
  }

  // Distribute realistic game stats to healthy players and collect box score
  const homeStats = distributeStats(homeTeam, homeScore, awayScore, 1);
  const awayStats = distributeStats(awayTeam, awayScore, homeScore, 1);

  const boxScore: MatchBoxScore = {
    homeScore,
    awayScore,
    homeTotalYards: homeStats.totalYards,
    awayTotalYards: awayStats.totalYards,
    homePassYards: homeStats.passYards,
    awayPassYards: awayStats.passYards,
    homeRushYards: homeStats.rushYards,
    awayRushYards: awayStats.rushYards,
    homeTurnovers: homeStats.turnovers,
    awayTurnovers: awayStats.turnovers,
    homePasser: homeStats.passer,
    awayPasser: awayStats.passer,
    homeRusher: homeStats.rusher,
    awayRusher: awayStats.rusher,
    homeReceiver: homeStats.receiver,
    awayReceiver: awayStats.receiver,
    homeDefender: homeStats.defender,
    awayDefender: awayStats.defender
  };

  return { homeScore, awayScore, boxScore };
}

export function simulateRemainingFromSnapshot(
  homeTeam: Team,
  awayTeam: Team,
  snapshot: import('../types').SavedMatchSnapshot,
  quarterLengthMin = 5,
  isPlayoff = false,
  odds?: LeagueOddsConfig
): { homeScore: number; awayScore: number } {
  const fullSim = simulateGame(homeTeam, awayTeam, isPlayoff, odds);
  const qLenSec = Math.max(60, quarterLengthMin * 60);
  const totalSec = qLenSec * 4;
  const remSec = Math.max(0, (4 - Math.min(4, Math.max(1, snapshot.quarter || 1))) * qLenSec + Math.max(0, snapshot.timeRemaining || 0));
  const rawFraction = totalSec > 0 ? remSec / totalSec : 0.5;
  // Ensure authentic scoring pacing for remaining quarters (never artificial 7-pt cap)
  const fraction = Math.min(1, Math.max(0.38, rawFraction));

  const quantizeDelta = (raw: number) => {
    if (raw < 2.5) return 0;
    const tds = Math.floor(raw / 7);
    const rem = raw - tds * 7;
    const fgs = rem >= 2.2 ? 1 : 0;
    return Math.max(tds > 0 ? tds * 7 + fgs * 3 : fgs * 3, 0);
  };

  let addHome = quantizeDelta(fullSim.homeScore * fraction);
  let addAway = quantizeDelta(fullSim.awayScore * fraction);

  // If match was basically at the beginning (Q1 or early Q2 with low scores), ensure full NFL high scores
  if ((snapshot.homeScore || 0) <= 7 && (snapshot.awayScore || 0) <= 7 && (snapshot.quarter || 1) <= 2) {
    addHome = Math.max(17, addHome);
    addAway = Math.max(14, addAway);
  }

  let homeScore = (snapshot.homeScore || 0) + addHome;
  let awayScore = (snapshot.awayScore || 0) + addAway;

  if (homeScore === awayScore && (isPlayoff || remSec > 0)) {
    if (Math.random() > 0.48) {
      homeScore += Math.random() > 0.35 ? 6 : 3;
    } else {
      awayScore += Math.random() > 0.35 ? 6 : 3;
    }
  }

  return { homeScore, awayScore };
}

export function computeAwardRaces(
  teams: Team[],
  standings: Record<string, TeamStanding>,
  _season = 1
): import('../types').AwardRaceCategory[] {
  const allEntries = teams.flatMap(team => {
    const st = standings[team.id];
    const wins = st?.wins ?? 0;
    const losses = st?.losses ?? 0;
    const ties = st?.ties ?? 0;
    const teamRecord = `${wins}-${losses}${ties > 0 ? `-${ties}` : ''}`;
    return team.roster.map(player => ({ player, team, wins, losses, st, teamRecord }));
  });

  const isOffPos = (pos: string) => ['QB', 'RB', 'WR', 'TE', 'OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(pos);
  const isDefPos = (pos: string) => ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S'].includes(pos);
  const isSpecPos = (pos: string) => pos === 'K' || pos === 'P';

  const offValue = (e: { player: Team['roster'][number]; wins: number }) => {
    const s = e.player.seasonStats;
    const efficiencyBonus = e.player.position === 'QB' ? (s.passTds - s.interceptionsThrown * 1.6) * 2.2 : 0;
    const statScore =
      s.passYards * 0.042 +
      s.passTds * 4.4 -
      s.interceptionsThrown * 3.6 +
      efficiencyBonus +
      s.rushYards * 0.095 +
      s.rushTds * 5.8 +
      s.recYards * 0.095 +
      s.recTds * 5.8 +
      s.receptions * 0.38 +
      e.wins * 6.8;
    return statScore + e.player.overall * 0.14;
  };

  // OPOY rewards explosive yardage/TD volume & skill-position dominance distinctly from team-win MVP voting
  const opoyValue = (e: { player: Team['roster'][number]; wins: number }) => {
    const s = e.player.seasonStats;
    const isQb = e.player.position === 'QB';
    const scrimmageScore =
      s.rushYards * 0.155 +
      s.rushTds * 8.2 +
      s.recYards * 0.155 +
      s.recTds * 8.2 +
      s.receptions * 0.78;
    const passScore =
      (s.passYards * 0.032 + s.passTds * 3.1 - s.interceptionsThrown * 2.4) * (isQb ? 0.92 : 1.0);
    return passScore + scrimmageScore + e.wins * 1.4 + e.player.overall * 0.12;
  };

  const defValue = (e: { player: Team['roster'][number]; wins: number }) => {
    const s = e.player.seasonStats;
    const statScore =
      s.tackles * 1.15 +
      s.tacklesForLoss * 2.7 +
      s.sacks * 5.8 +
      s.interceptions * 7.8 +
      s.forcedFumbles * 4.5 +
      s.defensiveTds * 11 +
      e.wins * 2.2;
    return statScore + e.player.overall * 0.12;
  };

  const specValue = (e: { player: Team['roster'][number]; wins: number }) => {
    const s = e.player.seasonStats;
    const fgAcc = s.fgAttempts > 0 ? s.fgMade / s.fgAttempts : 0.8;
    const puntAvg = s.punts > 0 ? s.puntYards / s.punts : 40;
    return (
      s.fgMade * 4.8 -
      (s.fgAttempts - s.fgMade) * 2.2 +
      fgAcc * 18 +
      s.punts * 1.1 +
      (puntAvg - 35) * 0.9 +
      e.wins * 1.5 +
      e.player.overall * 0.15
    );
  };

  const summarizePlayer = (p: Team['roster'][number]) => {
    const s = p.seasonStats;
    if (p.position === 'QB') {
      return `${s.passYards.toLocaleString()} Yds · ${s.passTds} TD · ${s.interceptionsThrown} INT`;
    }
    if (p.position === 'RB') {
      return `${s.rushYards.toLocaleString()} Rush Yds · ${s.rushTds} TD · ${s.receptions} Rec`;
    }
    if (p.position === 'WR' || p.position === 'TE') {
      return `${s.receptions} Rec · ${s.recYards.toLocaleString()} Yds · ${s.recTds} TD`;
    }
    if (p.position === 'K') {
      const pct = s.fgAttempts > 0 ? Math.round((s.fgMade / s.fgAttempts) * 100) : 0;
      return `${s.fgMade}/${s.fgAttempts} FG (${pct}%) · ${p.overall} OVR`;
    }
    if (p.position === 'P') {
      const avg = s.punts > 0 ? (s.puntYards / s.punts).toFixed(1) : '0.0';
      return `${s.punts} Punts · ${avg} Yd Avg · ${p.overall} OVR`;
    }
    return `${s.tackles} Tkl · ${s.sacks} Sck · ${s.interceptions} INT · ${s.tacklesForLoss} TFL`;
  };

  const toCandidates = (
    items: (typeof allEntries[number] & { score: number })[]
  ): import('../types').AwardCandidate[] =>
    items.slice(0, 5).map((e, idx) => ({
      rank: idx + 1,
      id: e.player.id,
      name: formatPlayerName(e.player),
      position: e.player.position,
      teamId: e.team.id,
      teamAbbr: e.team.abbreviation,
      teamName: `${e.team.city} ${e.team.name}`,
      teamColors: e.team.colors,
      teamRecord: e.teamRecord,
      score: Math.round(e.score * 10) / 10,
      statsSummary: summarizePlayer(e.player),
      portrait: e.player.portrait,
      jerseyNumber: e.player.number
    }));

  const mvpSorted = [...allEntries]
    .map(e => ({ ...e, score: isDefPos(e.player.position) ? defValue(e) * 0.88 : offValue(e) }))
    .sort((a, b) => b.score - a.score);

  const mvpWinnerId = mvpSorted[0]?.player.id;
  const rawOpoySorted = [...allEntries]
    .filter(e => isOffPos(e.player.position))
    .map(e => ({ ...e, score: opoyValue(e) }))
    .sort((a, b) => b.score - a.score);

  // Like real AP voting, if the MVP already took top spot and a dominant non-MVP offensive star is close, highlight that runner-up for OPOY
  const opoySorted =
    mvpWinnerId &&
    rawOpoySorted[0]?.player.id === mvpWinnerId &&
    rawOpoySorted.length > 1 &&
    rawOpoySorted[1].score >= rawOpoySorted[0].score * 0.72
      ? [
          rawOpoySorted[1],
          rawOpoySorted[0],
          ...rawOpoySorted.slice(2)
        ]
      : rawOpoySorted;

  const dpoySorted = [...allEntries]
    .filter(e => isDefPos(e.player.position))
    .map(e => ({ ...e, score: defValue(e) }))
    .sort((a, b) => b.score - a.score);

  const offRookiesPool = allEntries.filter(
    e => isOffPos(e.player.position) && (e.player.experience === 0 || e.player.age <= 22)
  );
  const oroySorted = (offRookiesPool.length > 0 ? offRookiesPool : allEntries.filter(e => isOffPos(e.player.position)))
    .map(e => ({ ...e, score: offValue(e) }))
    .sort((a, b) => b.score - a.score);

  const defRookiesPool = allEntries.filter(
    e => isDefPos(e.player.position) && (e.player.experience === 0 || e.player.age <= 22)
  );
  const droySorted = (defRookiesPool.length > 0 ? defRookiesPool : allEntries.filter(e => isDefPos(e.player.position)))
    .map(e => ({ ...e, score: defValue(e) }))
    .sort((a, b) => b.score - a.score);

  // Comeback Player of the Year: experienced veterans (age >= 27 or exp >= 4) posting elite rebound numbers
  const comebackPool = allEntries.filter(
    e => e.player.experience >= 4 || e.player.age >= 27
  );
  const cpoySorted = (comebackPool.length > 0 ? comebackPool : allEntries)
    .map(e => {
      const base = isDefPos(e.player.position) ? defValue(e) : offValue(e);
      const vetBonus = Math.min(18, Math.max(0, (e.player.age - 26) * 2.5));
      return { ...e, score: base * 0.96 + vetBonus };
    })
    .sort((a, b) => b.score - a.score);

  // Special Teams Player of the Year (K & P)
  const specPool = allEntries.filter(e => isSpecPos(e.player.position));
  const specSorted = specPool
    .map(e => ({ ...e, score: specValue(e) }))
    .sort((a, b) => b.score - a.score);

  // Coach of the Year
  const coachCandidates: import('../types').AwardCandidate[] = [...teams]
    .map(team => {
      const st = standings[team.id];
      const wins = st?.wins ?? 0;
      const losses = st?.losses ?? 0;
      const ties = st?.ties ?? 0;
      const diff = (st?.pointsFor ?? 0) - (st?.pointsAgainst ?? 0);
      const hc = team.coaches.find(c => c.role === 'HEAD_COACH');
      const hcRating = hc?.rating ?? 3;
      const score = wins * 12 + ties * 5 + diff * 0.14 + hcRating * 2;
      return {
        team,
        hcName: hc?.name || `${team.city} Head Coach`,
        wins,
        losses,
        ties,
        pf: st?.pointsFor ?? 0,
        pa: st?.pointsAgainst ?? 0,
        score
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((c, idx) => ({
      rank: idx + 1,
      id: `hc-${c.team.id}`,
      name: c.hcName,
      position: 'HC',
      teamId: c.team.id,
      teamAbbr: c.team.abbreviation,
      teamName: `${c.team.city} ${c.team.name}`,
      teamColors: c.team.colors,
      teamRecord: `${c.wins}-${c.losses}${c.ties > 0 ? `-${c.ties}` : ''}`,
      score: Math.round(c.score * 10) / 10,
      statsSummary: `${c.wins}-${c.losses}${c.ties > 0 ? `-${c.ties}` : ''} Record · ${c.pf} PF / ${c.pa} PA (${c.pf - c.pa >= 0 ? '+' : ''}${c.pf - c.pa})`,
      isCoach: true
    }));

  return [
    {
      category: 'MVP',
      title: 'MOST VALUABLE PLAYER',
      subtitle: 'Premier all-around impact & team success across all 32 teams',
      candidates: toCandidates(mvpSorted)
    },
    {
      category: 'OPOY',
      title: 'OFFENSIVE PLAYER OF THE YEAR',
      subtitle: 'Highest offensive production regardless of MVP balloting',
      candidates: toCandidates(opoySorted)
    },
    {
      category: 'DPOY',
      title: 'DEFENSIVE PLAYER OF THE YEAR',
      subtitle: 'Sacks, turnovers, tackles for loss & lockdown coverage',
      candidates: toCandidates(dpoySorted)
    },
    {
      category: 'OROY',
      title: 'OFFENSIVE ROOKIE OF THE YEAR',
      subtitle: 'Top first-year & rising offensive stars under age 23',
      candidates: toCandidates(oroySorted)
    },
    {
      category: 'DROY',
      title: 'DEFENSIVE ROOKIE OF THE YEAR',
      subtitle: 'Top young defensive playmakers making instant impact',
      candidates: toCandidates(droySorted)
    },
    {
      category: 'CPOY',
      title: 'COMEBACK PLAYER OF THE YEAR',
      subtitle: 'Veteran leaders delivering dominant late-career resurgence',
      candidates: toCandidates(cpoySorted)
    },
    {
      category: 'COACH_OF_YEAR',
      title: 'COACH OF THE YEAR',
      subtitle: 'Top sideline tacticians driving wins & point differential',
      candidates: coachCandidates
    },
    {
      category: 'SPECIAL_TEAMS_POTY',
      title: 'SPECIAL TEAMS PLAYER OF THE YEAR',
      subtitle: 'Clutch field goals, accuracy & field-flipping punting',
      candidates: toCandidates(specSorted)
    }
  ];
}

export function computeSeasonAwards(
  teams: Team[],
  standings: Record<string, TeamStanding>,
  season: number
): import('../types').LeagueAward[] {
  const races = computeAwardRaces(teams, standings, season);
  const awards: import('../types').LeagueAward[] = [];
  for (const race of races) {
    const winner = race.candidates[0];
    if (!winner) continue;
    awards.push({
      season,
      award: race.category,
      winnerName: winner.name,
      winnerTeam: winner.teamAbbr,
      statsSummary: winner.statsSummary
    });
  }
  return awards;
}

export interface TeamGameStatsSummary {
  totalYards: number;
  passYards: number;
  rushYards: number;
  turnovers: number;
  passer?: { name: string; number: number; comp: number; att: number; yards: number; tds: number; ints: number };
  rusher?: { name: string; number: number; carries: number; yards: number; tds: number };
  receiver?: { name: string; number: number; receptions: number; yards: number; tds: number };
  defender?: { name: string; number: number; tackles: number; sacks: number; ints: number };
}

function distributeStats(
  team: Team,
  score: number,
  opponentScore: number,
  week = 1,
  newsFeed?: SimNewsEvent[]
): TeamGameStatsSummary {
  const pickHealthy = (posList: string[], count = 1) => {
    const active = team.roster.filter(p => posList.includes(p.position) && !p.injuryStatus && !p.isBenched);
    const reserve = team.roster.filter(p => posList.includes(p.position) && !p.injuryStatus && p.isBenched);
    const fallback = team.roster.filter(p => posList.includes(p.position));
    const seen = new Set<string>();
    const combined = [...active, ...reserve, ...fallback].filter(p => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
    return combined.slice(0, count);
  };

  const qb = pickHealthy(['QB'], 1)[0];
  const rbs = pickHealthy(['RB'], 2);
  const rb1 = rbs[0];
  const rb2 = rbs[1];
  const wrs = pickHealthy(['WR'], 2);
  const te = pickHealthy(['TE'], 1)[0];
  const olCount = pickHealthy(['OL', 'LT', 'LG', 'C', 'RG', 'RT'], 5);
  const k = pickHealthy(['K'], 1)[0];
  const punter = pickHealthy(['P'], 1)[0] || k;
  const defenders = pickHealthy(['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S'], 9);

  const totalTds = Math.max(0, Math.floor(score / 7));
  const fgs = Math.max(0, Math.floor((score - totalTds * 7) / 3));

  const passTdRatio = 0.58 + Math.random() * 0.22;
  const passTds = qb ? Math.min(totalTds, Math.max(0, Math.round(totalTds * passTdRatio))) : 0;
  const rushTds = Math.max(0, totalTds - passTds);

  // Credit games played for active starters
  for (const ol of olCount) {
    ol.seasonStats.games += 1;
    ol.careerStats.games += 1;
  }

  // QB + Receiver linked passing accumulation
  const receiverPool = [...wrs, ...(te ? [te] : []), ...(rb1 ? [rb1] : [])];
  let totalPassYards = 0;
  let totalCompletions = 0;
  let totalAttempts = 0;
  let qbInts = 0;

  if (qb) {
    const att = Math.round(25 + Math.random() * 13 + (opponentScore > score ? 5 : 0));
    const compPct = Math.max(0.55, Math.min(0.75, 0.59 + ((qb.attributes.throwAccuracy ?? qb.overall) - 70) * 0.0038));
    const comp = Math.max(12, Math.min(att - 2, Math.round(att * compPct)));
    // Realistic NFL YPA (6.1 - 7.7 YPA -> ~200-275 pass yds/game, ~3,600-4,750 yds/season)
    const ypa = 6.15 + ((qb.attributes.throwPower ?? qb.overall) - 70) * 0.038 + (Math.random() * 1.45 - 0.65);
    const yards = Math.max(115, Math.min(410, Math.round(att * ypa)));
    const ints = Math.random() < (opponentScore > score + 7 ? 0.52 : 0.28) ? (Math.random() < 0.2 ? 2 : 1) : 0;
    const sacksTaken = Math.floor(Math.random() * 4);

    totalPassYards = yards;
    totalCompletions = comp;
    totalAttempts = att;
    qbInts = ints;

    qb.seasonStats.games += 1;
    qb.seasonStats.passYards += yards;
    qb.seasonStats.passTds += passTds;
    qb.seasonStats.passAttempts += att;
    qb.seasonStats.passCompletions += comp;
    qb.seasonStats.interceptionsThrown += ints;
    qb.seasonStats.sacksTaken += sacksTaken;

    qb.careerStats.games += 1;
    qb.careerStats.passYards += yards;
    qb.careerStats.passTds += passTds;
    qb.careerStats.passAttempts += att;
    qb.careerStats.passCompletions += comp;
    qb.careerStats.interceptionsThrown += ints;
    qb.careerStats.sacksTaken += sacksTaken;

    // Occasional QB scramble yardage
    if ((qb.attributes.mobility ?? 70) >= 75) {
      const qbRuns = 2 + Math.floor(Math.random() * 4);
      const qbRushYds = Math.round(qbRuns * (3.8 + Math.random() * 4));
      qb.seasonStats.rushCarries += qbRuns;
      qb.seasonStats.rushYards += qbRushYds;
      qb.careerStats.rushCarries += qbRuns;
      qb.careerStats.rushYards += qbRushYds;
    }
  }

  // Distribute Receptions, Receiving Yards, Targets, Drops, & Receiving TDs cleanly
  let topReceiverInfo: { name: string; number: number; receptions: number; yards: number; tds: number } | undefined;
  if (receiverPool.length > 0) {
    const weights = receiverPool.map((rec, idx) =>
      Math.max(1, (rec.overall - 50) * (idx === 0 ? 1.4 : idx === 1 ? 1.05 : idx === 2 ? 0.85 : 0.45))
    );
    const weightSum = weights.reduce((a, b) => a + b, 0);

    let remainingPassTds = passTds;
    let remainingRec = Math.max(receiverPool.length, totalCompletions);
    let remainingYds = Math.max(40, totalPassYards);
    let bestRecYards = -1;

    receiverPool.forEach((rec, idx) => {
      if (rec !== rb1) {
        rec.seasonStats.games += 1;
        rec.careerStats.games += 1;
      }
      const isLast = idx === receiverPool.length - 1;
      const share = weights[idx] / weightSum;
      const catches = isLast ? remainingRec : Math.max(1, Math.round(totalCompletions * share));
      const recYds = isLast ? remainingYds : Math.max(catches * 5, Math.round(totalPassYards * share));
      remainingRec = Math.max(0, remainingRec - catches);
      remainingYds = Math.max(0, remainingYds - recYds);

      const misses = Math.max(0, Math.round((totalAttempts - totalCompletions) * share));
      const drop = misses > 0 && Math.random() < 0.16 ? 1 : 0;
      const targets = catches + misses;

      let recTd = 0;
      if (remainingPassTds > 0) {
        if (isLast) {
          recTd = remainingPassTds;
        } else {
          recTd = Math.min(remainingPassTds, Math.random() < 0.55 + share * 0.5 ? 1 : 0);
        }
        remainingPassTds -= recTd;
      }

      rec.seasonStats.receptions += catches;
      rec.seasonStats.recYards += recYds;
      rec.seasonStats.recTds += recTd;
      rec.seasonStats.targets += targets;
      rec.seasonStats.drops += drop;

      rec.careerStats.receptions += catches;
      rec.careerStats.recYards += recYds;
      rec.careerStats.recTds += recTd;
      rec.careerStats.targets += targets;
      rec.careerStats.drops += drop;

      if (recYds > bestRecYards) {
        bestRecYards = recYds;
        topReceiverInfo = {
          name: formatPlayerName(rec),
          number: rec.number,
          receptions: catches,
          yards: recYds,
          tds: recTd
        };
      }
    });
  }

  // RB1 + RB2 Rushing Stats
  let rb1Carries = 0;
  let rb1Yds = 0;
  let rb1Fum = 0;
  if (rb1) {
    rb1Carries = Math.round(14 + Math.random() * 10 + (score > opponentScore ? 5 : 0));
    const ypc1 = 3.8 + (rb1.overall - 70) * 0.055 + (Math.random() * 1.4 - 0.4);
    rb1Yds = Math.max(28, Math.round(rb1Carries * ypc1));
    rb1Fum = Math.random() < 0.05 ? 1 : 0;

    rb1.seasonStats.games += 1;
    rb1.seasonStats.rushCarries += rb1Carries;
    rb1.seasonStats.rushYards += rb1Yds;
    rb1.seasonStats.rushTds += rushTds;
    rb1.seasonStats.fumbles += rb1Fum;

    rb1.careerStats.games += 1;
    rb1.careerStats.rushCarries += rb1Carries;
    rb1.careerStats.rushYards += rb1Yds;
    rb1.careerStats.rushTds += rushTds;
    rb1.careerStats.fumbles += rb1Fum;
  }
  let rb2Yds = 0;
  if (rb2) {
    const rb2Carries = Math.round(4 + Math.random() * 5);
    rb2Yds = Math.max(10, Math.round(rb2Carries * (3.6 + (rb2.overall - 68) * 0.04)));
    rb2.seasonStats.games += 1;
    rb2.seasonStats.rushCarries += rb2Carries;
    rb2.seasonStats.rushYards += rb2Yds;
    rb2.careerStats.games += 1;
    rb2.careerStats.rushCarries += rb2Carries;
    rb2.careerStats.rushYards += rb2Yds;
  }

  // Kicker & Punter stats (keep season & career in strict parity)
  if (k) {
    const missedFg = Math.random() > 0.82 ? 1 : 0;
    const fgAtt = fgs + missedFg;
    k.seasonStats.games += 1;
    k.careerStats.games += 1;
    k.seasonStats.fgMade += fgs;
    k.seasonStats.fgAttempts += fgAtt;
    k.careerStats.fgMade += fgs;
    k.careerStats.fgAttempts += fgAtt;
  }
  if (punter) {
    if (punter !== k) {
      punter.seasonStats.games += 1;
      punter.careerStats.games += 1;
    }
    const punts = Math.max(1, Math.round(2 + (24 - Math.min(24, score)) / 6 + Math.random() * 2));
    const puntYards = Math.round(punts * (42 + ((punter.attributes.kickPower ?? 75) - 70) * 0.25 + Math.random() * 5));
    punter.seasonStats.punts += punts;
    punter.seasonStats.puntYards += puntYards;
    punter.careerStats.punts += punts;
    punter.careerStats.puntYards += puntYards;
  }

  // Defense stats across DL, LB, DB
  let topDefenderInfo: { name: string; number: number; tackles: number; sacks: number; ints: number } | undefined;
  let bestDefScore = -1;

  defenders.forEach((def, defIdx) => {
    def.seasonStats.games += 1;
    def.careerStats.games += 1;
    const isDL = ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2'].includes(def.position);
    const isEdge = ['DE', 'LE', 'RE'].includes(def.position);
    const isLB = def.position === 'LB';
    const isDB = def.position === 'CB' || def.position === 'S';
    const passRushSkill = def.attributes.passRush ?? def.overall;
    const passRushNorm = Math.max(0, Math.min(1, (passRushSkill - 64) / 34));

    const tackles = isLB
      ? Math.round(4 + Math.random() * 5)
      : isDB
        ? Math.round(3 + Math.random() * 4)
        : Math.round(2 + Math.random() * 4);
    const tfl = (isDL || isLB) && Math.random() < 0.28 + passRushNorm * 0.28 ? (Math.random() < 0.22 ? 2 : 1) : 0;

    let sack = 0;
    if (isEdge) {
      // Top edge rushers (90+ rush) average ~1.05 sacks/gm (16-21 sacks/17g); depth rushers get 5-10
      const baseProb = 0.28 + passRushNorm * 0.52 + (defIdx < 2 ? 0.06 : 0);
      if (Math.random() < baseProb) {
        sack = 1;
        if (Math.random() < 0.14 + passRushNorm * 0.28) sack += 1;
        if (passRushNorm > 0.72 && Math.random() < 0.08) sack += 1;
      }
    } else if (isDL) {
      const dtProb = 0.16 + passRushNorm * 0.34;
      if (Math.random() < dtProb) {
        sack = Math.random() < 0.16 + passRushNorm * 0.14 ? 2 : 1;
      }
    } else if (isLB) {
      const lbProb = 0.14 + passRushNorm * 0.28;
      if (Math.random() < lbProb) {
        sack = Math.random() < 0.18 * passRushNorm ? 2 : 1;
      }
    }
    const int = isDB && Math.random() < 0.24 ? 1 : isLB && Math.random() < 0.08 ? 1 : 0;
    const ff = Math.random() < 0.09 + (sack > 0 ? 0.08 : 0) ? 1 : 0;
    const defTd = int > 0 && Math.random() < 0.12 ? 1 : 0;

    def.seasonStats.tackles += tackles;
    def.seasonStats.tacklesForLoss += tfl;
    def.seasonStats.sacks += sack;
    def.seasonStats.interceptions += int;
    def.seasonStats.forcedFumbles += ff;
    def.seasonStats.defensiveTds += defTd;

    def.careerStats.tackles += tackles;
    def.careerStats.tacklesForLoss += tfl;
    def.careerStats.sacks += sack;
    def.careerStats.interceptions += int;
    def.careerStats.forcedFumbles += ff;
    def.careerStats.defensiveTds += defTd;

    const defScore = tackles * 1 + sack * 3 + int * 4;
    if (defScore > bestDefScore) {
      bestDefScore = defScore;
      topDefenderInfo = {
        name: formatPlayerName(def),
        number: def.number,
        tackles,
        sacks: sack,
        ints: int
      };
    }
  });

  // Recover existing injuries first (accelerated by Medical & Rehab Center level)
  const medLevel = team.facilities?.medical || 2;
  recoverTeamInjuries(team, week, newsFeed);

  // Realistic weekly injury check scaled down by Medical Facility level & player stamina
  const healthyCandidates = team.roster.filter(p => !p.injuryStatus && !p.isBenched);
  const injuryChance = Math.max(0.015, 0.065 - medLevel * 0.01);
  if (healthyCandidates.length > 13 && Math.random() < injuryChance) {
    const picked = healthyCandidates[Math.floor(Math.random() * healthyCandidates.length)];
    const staminaProt = (picked.attributes.stamina ?? 75) / 100;
    if (Math.random() < 1.15 - staminaProt * 0.45) {
      const severityRoll = Math.random();
      const injuryTypes = severityRoll > 0.72
        ? ['High Ankle Sprain', 'Hamstring Tear', 'MCL Sprain', 'AC Joint Sprain']
        : ['Ankle Sprain', 'Shoulder Stinger', 'Hamstring Strain', 'Turf Toe', 'Rib Bruise'];
      const rawWeeks =
        severityRoll > 0.90 ? 5 :
        severityRoll > 0.75 ? 4 :
        severityRoll > 0.50 ? 3 :
        severityRoll > 0.22 ? 2 : 1;
      const weeks = Math.max(1, medLevel >= 5 && rawWeeks > 2 ? rawWeeks - 1 : rawWeeks);
      const type = injuryTypes[Math.floor(Math.random() * injuryTypes.length)];
      picked.injuryStatus = { type, weeksRemaining: weeks };
      newsFeed?.push({
        id: `inj-${week}-${picked.id}`,
        week,
        category: 'INJURY',
        text: `${team.abbreviation} ${picked.position} #${picked.number} ${formatPlayerName(picked)} suffered a ${type} (Out ${weeks} wk${weeks > 1 ? 's' : ''}).`
      });
    }
  }

  const totalRushYards = rb1Yds + rb2Yds;
  const turnovers = qbInts + rb1Fum;
  const totalYards = totalPassYards + totalRushYards;

  return {
    totalYards,
    passYards: totalPassYards,
    rushYards: totalRushYards,
    turnovers,
    passer: qb ? {
      name: formatPlayerName(qb),
      number: qb.number,
      comp: totalCompletions,
      att: totalAttempts,
      yards: totalPassYards,
      tds: passTds,
      ints: qbInts
    } : undefined,
    rusher: rb1 ? {
      name: formatPlayerName(rb1),
      number: rb1.number,
      carries: rb1Carries,
      yards: rb1Yds,
      tds: rushTds
    } : undefined,
    receiver: topReceiverInfo,
    defender: topDefenderInfo
  };
}

export function recoverTeamInjuries(
  team: Team,
  week = 1,
  newsFeed?: SimNewsEvent[],
  skipPlayerIds?: Set<string>
) {
  const medLevel = team.facilities?.medical || 2;
  const bonusHealChance = medLevel >= 5 ? 0.35 : medLevel >= 4 ? 0.22 : medLevel === 3 ? 0.1 : 0;

  team.roster.forEach(p => {
    if (p.injuryStatus) {
      if (skipPlayerIds && skipPlayerIds.has(p.id)) {
        return;
      }
      const recoveryStep = p.injuryStatus.weeksRemaining > 1 && Math.random() < bonusHealChance ? 2 : 1;
      p.injuryStatus.weeksRemaining -= recoveryStep;
      if (p.injuryStatus.weeksRemaining <= 0) {
        const oldType = p.injuryStatus.type;
        delete p.injuryStatus;
        newsFeed?.push({
          id: `rec-${week}-${p.id}`,
          week,
          category: 'RECOVERY',
          text: `${team.abbreviation} ${p.position} ${formatPlayerName(p)} cleared from ${oldType} injury.`
        });
      }
    }
  });
}

export function updateStandingsWithMatch(
  match: GameScheduleMatch,
  homeScore: number,
  awayScore: number,
  standings: Record<string, TeamStanding>,
  teams: Team[]
) {
  const homeStanding = standings[match.homeTeamId];
  const awayStanding = standings[match.awayTeamId];
  if (!homeStanding || !awayStanding) return;

  const teamMap = new Map(teams.map(t => [t.id, t]));
  const homeTeam = teamMap.get(match.homeTeamId);
  const awayTeam = teamMap.get(match.awayTeamId);

  homeStanding.pointsFor += homeScore;
  homeStanding.pointsAgainst += awayScore;
  awayStanding.pointsFor += awayScore;
  awayStanding.pointsAgainst += homeScore;

  const isDivMatch = homeTeam && awayTeam && homeTeam.division === awayTeam.division && homeTeam.conference === awayTeam.conference;
  const isConfMatch = homeTeam && awayTeam && homeTeam.conference === awayTeam.conference;

  if (homeScore > awayScore) {
    homeStanding.wins += 1;
    homeStanding.streak = homeStanding.streak > 0 ? homeStanding.streak + 1 : 1;
    awayStanding.losses += 1;
    awayStanding.streak = awayStanding.streak < 0 ? awayStanding.streak - 1 : -1;

    if (isDivMatch) {
      homeStanding.divisionWins += 1;
      awayStanding.divisionLosses += 1;
    }
    if (isConfMatch) {
      homeStanding.confWins += 1;
      awayStanding.confLosses += 1;
    }
  } else if (awayScore > homeScore) {
    awayStanding.wins += 1;
    awayStanding.streak = awayStanding.streak > 0 ? awayStanding.streak + 1 : 1;
    homeStanding.losses += 1;
    homeStanding.streak = homeStanding.streak < 0 ? homeStanding.streak - 1 : -1;

    if (isDivMatch) {
      awayStanding.divisionWins += 1;
      homeStanding.divisionLosses += 1;
    }
    if (isConfMatch) {
      awayStanding.confWins += 1;
      homeStanding.confLosses += 1;
    }
  } else {
    homeStanding.ties += 1;
    awayStanding.ties += 1;
    homeStanding.streak = 0;
    awayStanding.streak = 0;
  }
}

export function updateWeeklyStarters(
  teams: Team[],
  week: number,
  newsFeed?: SimNewsEvent[]
): StarterUpdateEvent[] {
  const updates: StarterUpdateEvent[] = [];
  const keyPositions: Position[] = ['QB', 'RB', 'WR', 'DE', 'LB', 'CB'];

  for (const team of teams) {
    for (const pos of keyPositions) {
      const posPlayers = team.roster.filter(p => p.position === pos);
      if (posPlayers.length < 2) continue;

      // 1. If an active starter is injured: bench them and promote best healthy backup
      const activeStarters = posPlayers.filter(p => !p.isBenched);
      const injuredStarter = activeStarters.find(p => Boolean(p.injuryStatus));
      if (injuredStarter) {
        injuredStarter.isBenched = true;
        const healthyBackups = posPlayers.filter(p => !p.injuryStatus && p.id !== injuredStarter.id).sort((a, b) => b.overall - a.overall);
        if (healthyBackups.length > 0) {
          const newStarter = healthyBackups[0];
          newStarter.isBenched = false;
          const ev: StarterUpdateEvent = {
            id: `start-inj-${week}-${team.id}-${pos}`,
            week,
            teamId: team.id,
            teamAbbr: team.abbreviation,
            position: pos,
            playerInName: formatPlayerName(newStarter),
            playerInNumber: newStarter.number,
            playerInOverall: newStarter.overall,
            playerOutName: formatPlayerName(injuredStarter),
            reason: `Injured starter (${injuredStarter.injuryStatus?.type})`,
            headline: `${team.abbreviation} named ${formatPlayerName(newStarter)} (#${newStarter.number}, ${newStarter.overall} OVR) starting ${pos} while ${formatPlayerName(injuredStarter)} recovers.`
          };
          updates.push(ev);
          newsFeed?.push({
            id: ev.id,
            week,
            category: 'STARTER',
            text: ev.headline
          });
        }
      }

      // 2. If a recovered star is benched behind a lower-rated replacement: reinstate star
      const healthyBenched = posPlayers.filter(p => p.isBenched && !p.injuryStatus).sort((a, b) => b.overall - a.overall);
      const healthyActive = posPlayers.filter(p => !p.isBenched && !p.injuryStatus).sort((a, b) => a.overall - b.overall);
      if (healthyBenched.length > 0 && healthyActive.length > 0) {
        const topBenched = healthyBenched[0];
        const lowestActive = healthyActive[0];
        if (topBenched.overall >= lowestActive.overall + 3) {
          topBenched.isBenched = false;
          lowestActive.isBenched = true;
          const ev: StarterUpdateEvent = {
            id: `start-rec-${week}-${team.id}-${pos}`,
            week,
            teamId: team.id,
            teamAbbr: team.abbreviation,
            position: pos,
            playerInName: formatPlayerName(topBenched),
            playerInNumber: topBenched.number,
            playerInOverall: topBenched.overall,
            playerOutName: formatPlayerName(lowestActive),
            reason: 'Returned to lineup / Depth chart promotion',
            headline: `${team.abbreviation} promoted ${formatPlayerName(topBenched)} (#${topBenched.number}, ${topBenched.overall} OVR) to starting ${pos} over ${formatPlayerName(lowestActive)}.`
          };
          updates.push(ev);
          newsFeed?.push({
            id: ev.id,
            week,
            category: 'STARTER',
            text: ev.headline
          });
        }
      }
    }

    // 3. Dynamic weekly starter adjustments for the Rams and notable quarterback situations across the NFL
    if (team.abbreviation === 'LAR' || ['PIT', 'CLE', 'CAR', 'NE', 'LV'].includes(team.abbreviation)) {
      if (Math.random() < 0.15) {
        const qbs = team.roster.filter(p => p.position === 'QB' && !p.injuryStatus);
        if (qbs.length >= 2) {
          const starter = qbs.find(p => !p.isBenched) || qbs[0];
          const backup = qbs.find(p => p.id !== starter.id);
          if (backup && Math.abs(starter.overall - backup.overall) <= 7) {
            starter.isBenched = true;
            backup.isBenched = false;
            const ev: StarterUpdateEvent = {
              id: `start-rot-${week}-${team.id}-QB`,
              week,
              teamId: team.id,
              teamAbbr: team.abbreviation,
              position: 'QB',
              playerInName: formatPlayerName(backup),
              playerInNumber: backup.number,
              playerInOverall: backup.overall,
              playerOutName: formatPlayerName(starter),
              reason: 'Weekly tactical QB adjustment',
              headline: `${team.abbreviation} QB UPDATE: Coach named ${formatPlayerName(backup)} (#${backup.number}, ${backup.overall} OVR) starting quarterback for Week ${week}!`
            };
            updates.push(ev);
            newsFeed?.push({
              id: ev.id,
              week,
              category: 'STARTER',
              text: ev.headline
            });
          }
        }
      }
    }
  }

  return updates;
}

export function simulateWeek(
  week: number,
  schedule: GameScheduleMatch[],
  teams: Team[],
  standings: Record<string, TeamStanding>,
  skipUserTeamId?: string,
  odds?: LeagueOddsConfig,
  rivalries?: Record<string, RivalryRecord>,
  newsOut?: SimNewsEvent[],
  starterUpdatesOut?: StarterUpdateEvent[]
): SimNewsEvent[] {
  const teamMap = new Map(teams.map(t => [t.id, t]));
  const events: SimNewsEvent[] = newsOut || [];

  // Evaluate and update dynamic weekly starters across all teams (Rams, QBs, injury replacements)
  const starterMoves = updateWeeklyStarters(teams, week, events);
  if (starterUpdatesOut) {
    starterUpdatesOut.push(...starterMoves);
  }

  for (const match of schedule) {
    if (match.week === week && !match.isPlayed) {
      // If one of the teams is the user's team and we want to skip user (for manual play)
      if (skipUserTeamId && (match.homeTeamId === skipUserTeamId || match.awayTeamId === skipUserTeamId)) {
        continue;
      }

      const home = teamMap.get(match.homeTeamId);
      const away = teamMap.get(match.awayTeamId);
      if (home && away) {
        const homeRatingBefore = calculateTeamRating(home).overall;
        const awayRatingBefore = calculateTeamRating(away).overall;
        const result = simulateGame(home, away, !!match.isPlayoff, odds);

        match.homeScore = result.homeScore;
        match.awayScore = result.awayScore;
        match.boxScore = result.boxScore;
        match.isPlayed = true;

        // Also run week-tagged injury check on news feed
        if (Math.abs(result.homeScore - result.awayScore) >= 10) {
          if (awayRatingBefore + 5 <= homeRatingBefore && result.awayScore > result.homeScore) {
            events.push({
              id: `upset-${week}-${away.id}`,
              week,
              category: 'UPSET',
              text: `UPSET ALERT: ${away.city} (${awayRatingBefore} OVR) stunned ${home.city} ${result.awayScore}-${result.homeScore}!`
            });
          } else if (homeRatingBefore + 5 <= awayRatingBefore && result.homeScore > result.awayScore) {
            events.push({
              id: `upset-${week}-${home.id}`,
              week,
              category: 'UPSET',
              text: `UPSET ALERT: ${home.city} (${homeRatingBefore} OVR) knocked off ${away.city} ${result.homeScore}-${result.awayScore}!`
            });
          }
        }

        // Check for key injuries generated this sim game for user visibility
        for (const t of [home, away]) {
          const medLvl = t.facilities?.medical || 2;
          if (Math.random() < Math.max(0.015, 0.055 - medLvl * 0.008)) {
            const healthy = t.roster.filter(p => !p.injuryStatus && !p.isBenched);
            if (healthy.length > 13) {
              const target = healthy[Math.floor(Math.random() * healthy.length)];
              const type = ['Ankle Sprain', 'Hamstring Pull', 'Shoulder Contusion'][Math.floor(Math.random() * 3)];
              const weeks = Math.random() > 0.65 && medLvl < 4 ? 2 : 1;
              target.injuryStatus = { type, weeksRemaining: weeks };
              if (t.id === skipUserTeamId || target.overall >= 82) {
                events.push({
                  id: `inj-wk-${week}-${target.id}`,
                  week,
                  category: 'INJURY',
                  text: `${t.abbreviation} ${target.position} #${target.number} ${formatPlayerName(target)} out ${weeks} wk${weeks > 1 ? 's' : ''} (${type}).`
                });
              }
            }
          }
        }

        if (!match.isPlayoff) {
          updateStandingsWithMatch(match, result.homeScore, result.awayScore, standings, teams);
        }
        if (rivalries) {
          const updatedRivalries = recordRivalryMatchResult(rivalries, home, away, result.homeScore, result.awayScore);
          Object.assign(rivalries, updatedRivalries);
        }
      }
    }
  }

  return events;
}
