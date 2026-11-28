import { Team, GameScheduleMatch, TeamStanding, RivalryRecord } from '../types';
import { recordRivalryMatchResult } from '../data/rivalries';

export interface SimNewsEvent {
  id: string;
  week: number;
  category: 'INJURY' | 'RECOVERY' | 'UPSET' | 'MILESTONE';
  text: string;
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

  const trainingBonus = (team.facilities?.training || 1) * 0.5;
  const hcBonus = (team.coaches?.find(c => c.role === 'HEAD_COACH')?.rating || 3) * 0.5;

  return {
    offense: Math.round(offAvg + trainingBonus),
    defense: Math.round(defAvg + trainingBonus),
    overall: Math.round((offAvg + defAvg) / 2 + hcBonus)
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
): { homeScore: number; awayScore: number } {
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
  const spread = 14 * Math.max(0.55, Math.min(1.6, parityOdds));
  const ratingScale = 0.6 / Math.max(0.7, parityOdds * 0.95);
  const homeBase = 21 + homeNet * ratingScale + (Math.random() * spread - spread / 2);
  const awayBase = 20 + awayNet * ratingScale + (Math.random() * spread - spread / 2);

  // Quantize into realistic football scores (multiples of 3 and 7)
  const quantizeScore = (score: number) => {
    let s = Math.max(0, Math.round(score));
    // football score quantization bias
    const tds = Math.floor(s / 7);
    const remainder = s % 7;
    const fgs = remainder >= 3 ? 1 : 0;
    return Math.max(3, tds * 7 + fgs * 3);
  };

  let homeScore = quantizeScore(homeBase);
  let awayScore = quantizeScore(awayBase);

  // Resolve ties if playoff or rare regular season OT
  if (homeScore === awayScore) {
    if (isPlayoff || Math.random() > 0.15) {
      if (Math.random() > 0.48) {
        homeScore += Math.random() > 0.4 ? 6 : 3;
      } else {
        awayScore += Math.random() > 0.4 ? 6 : 3;
      }
    }
  }

  // Distribute realistic game stats to healthy players
  distributeStats(homeTeam, homeScore, awayScore, 1);
  distributeStats(awayTeam, awayScore, homeScore, 1);

  return { homeScore, awayScore };
}

export function computeSeasonAwards(
  teams: Team[],
  standings: Record<string, TeamStanding>,
  season: number
): import('../types').LeagueAward[] {
  const allEntries = teams.flatMap(team =>
    team.roster.map(player => ({ player, team, wins: standings[team.id]?.wins ?? 0 }))
  );

  const offValue = (e: { player: Team['roster'][number]; wins: number }) => {
    const s = e.player.seasonStats;
    return (
      s.passYards * 0.045 +
      s.passTds * 4.5 -
      s.interceptionsThrown * 3.2 +
      s.rushYards * 0.1 +
      s.rushTds * 6 +
      s.recYards * 0.1 +
      s.recTds * 6 +
      s.receptions * 0.4 +
      e.wins * 4
    );
  };

  const defValue = (e: { player: Team['roster'][number]; wins: number }) => {
    const s = e.player.seasonStats;
    return (
      s.tackles * 1.1 +
      s.tacklesForLoss * 2.5 +
      s.sacks * 5.5 +
      s.interceptions * 7.5 +
      s.forcedFumbles * 4.5 +
      s.defensiveTds * 10 +
      e.wins * 2
    );
  };

  const mvpPick = [...allEntries].sort((a, b) => offValue(b) - offValue(a))[0];
  const opoyCandidates = allEntries.filter(e => !mvpPick || e.player.id !== mvpPick.player.id);
  const opoyPick =
    [...opoyCandidates].sort((a, b) => offValue(b) - offValue(a))[0] || mvpPick;

  const defEntries = allEntries.filter(e =>
    ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S'].includes(e.player.position)
  );
  const dpoyPick = [...defEntries].sort((a, b) => defValue(b) - defValue(a))[0];

  const rookies = allEntries.filter(e => e.player.experience === 0);
  const royPool = rookies.length > 0 ? rookies : allEntries.filter(e => e.player.age <= 23);
  const royPick = [...royPool].sort(
    (a, b) => Math.max(offValue(b), defValue(b)) - Math.max(offValue(a), defValue(a))
  )[0];

  const coachTeam = [...teams].sort((a, b) => {
    const sa = standings[a.id];
    const sb = standings[b.id];
    const wDiff = (sb?.wins ?? 0) - (sa?.wins ?? 0);
    if (wDiff !== 0) return wDiff;
    return ((sb?.pointsFor ?? 0) - (sb?.pointsAgainst ?? 0)) - ((sa?.pointsFor ?? 0) - (sa?.pointsAgainst ?? 0));
  })[0];

  const summarizePlayer = (p: Team['roster'][number]) => {
    const s = p.seasonStats;
    if (p.position === 'QB') {
      return `${s.passYards} Pass Yds · ${s.passTds} TD · ${s.interceptionsThrown} INT`;
    }
    if (p.position === 'RB') {
      return `${s.rushYards} Rush Yds · ${s.rushTds} TD · ${s.receptions} Rec`;
    }
    if (p.position === 'WR' || p.position === 'TE') {
      return `${s.receptions} Rec · ${s.recYards} Yds · ${s.recTds} TD`;
    }
    return `${s.tackles} Tkl · ${s.sacks} Sck · ${s.interceptions} INT`;
  };

  const awards: import('../types').LeagueAward[] = [];
  if (mvpPick) {
    awards.push({
      season,
      award: 'MVP',
      winnerName: `${mvpPick.player.firstName} ${mvpPick.player.lastName}`,
      winnerTeam: mvpPick.team.abbreviation,
      statsSummary: summarizePlayer(mvpPick.player)
    });
  }
  if (opoyPick) {
    awards.push({
      season,
      award: 'OPOY',
      winnerName: `${opoyPick.player.firstName} ${opoyPick.player.lastName}`,
      winnerTeam: opoyPick.team.abbreviation,
      statsSummary: summarizePlayer(opoyPick.player)
    });
  }
  if (dpoyPick) {
    awards.push({
      season,
      award: 'DPOY',
      winnerName: `${dpoyPick.player.firstName} ${dpoyPick.player.lastName}`,
      winnerTeam: dpoyPick.team.abbreviation,
      statsSummary: summarizePlayer(dpoyPick.player)
    });
  }
  if (royPick) {
    awards.push({
      season,
      award: 'ROOKIE_OF_YEAR',
      winnerName: `${royPick.player.firstName} ${royPick.player.lastName}`,
      winnerTeam: royPick.team.abbreviation,
      statsSummary: summarizePlayer(royPick.player)
    });
  }
  if (coachTeam) {
    const hc = coachTeam.coaches.find(c => c.role === 'HEAD_COACH');
    const st = standings[coachTeam.id];
    awards.push({
      season,
      award: 'COACH_OF_YEAR',
      winnerName: hc?.name || `${coachTeam.city} Coach`,
      winnerTeam: coachTeam.abbreviation,
      statsSummary: `${st?.wins ?? 0}-${st?.losses ?? 0} Record · ${st?.pointsFor ?? 0} PF`
    });
  }
  return awards;
}

function distributeStats(
  team: Team,
  score: number,
  opponentScore: number,
  week = 1,
  newsFeed?: SimNewsEvent[]
) {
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

  const passTdRatio = 0.56 + Math.random() * 0.24;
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

  if (qb) {
    const att = Math.round(24 + Math.random() * 14 + (opponentScore > score ? 6 : 0));
    const compPct = Math.max(0.52, Math.min(0.74, 0.56 + ((qb.attributes.throwAccuracy ?? qb.overall) - 70) * 0.004));
    const comp = Math.max(10, Math.min(att - 2, Math.round(att * compPct)));
    const ypa = 6.2 + ((qb.attributes.throwPower ?? qb.overall) - 70) * 0.06 + (Math.random() * 1.8 - 0.7);
    const yards = Math.max(95, Math.round(comp * (ypa / Math.max(0.54, compPct))));
    const ints = Math.random() < (opponentScore > score + 7 ? 0.62 : 0.34) ? (Math.random() < 0.22 ? 2 : 1) : 0;
    const sacksTaken = Math.floor(Math.random() * 4);

    totalPassYards = yards;
    totalCompletions = comp;
    totalAttempts = att;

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
      const qbRushYds = Math.round(qbRuns * (3.5 + Math.random() * 4));
      qb.seasonStats.rushCarries += qbRuns;
      qb.seasonStats.rushYards += qbRushYds;
      qb.careerStats.rushCarries += qbRuns;
      qb.careerStats.rushYards += qbRushYds;
    }
  }

  // Distribute Receptions, Receiving Yards, Targets, Drops, & Receiving TDs cleanly
  if (receiverPool.length > 0) {
    const weights = receiverPool.map((rec, idx) =>
      Math.max(1, (rec.overall - 50) * (idx === 0 ? 1.35 : idx === 1 ? 1.05 : idx === 2 ? 0.85 : 0.45))
    );
    const weightSum = weights.reduce((a, b) => a + b, 0);

    let remainingPassTds = passTds;
    let remainingRec = Math.max(receiverPool.length, totalCompletions);
    let remainingYds = Math.max(40, totalPassYards);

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
    });
  }

  // RB1 + RB2 Rushing Stats
  if (rb1) {
    const rb1Carries = Math.round(13 + Math.random() * 9 + (score > opponentScore ? 4 : 0));
    const ypc1 = 3.6 + (rb1.overall - 70) * 0.055 + (Math.random() * 1.4 - 0.4);
    const rb1Yds = Math.max(24, Math.round(rb1Carries * ypc1));
    const rb1Fum = Math.random() < 0.07 ? 1 : 0;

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
  if (rb2) {
    const rb2Carries = Math.round(4 + Math.random() * 5);
    const rb2Yds = Math.max(8, Math.round(rb2Carries * (3.4 + (rb2.overall - 68) * 0.04)));
    rb2.seasonStats.games += 1;
    rb2.seasonStats.rushCarries += rb2Carries;
    rb2.seasonStats.rushYards += rb2Yds;
    rb2.careerStats.games += 1;
    rb2.careerStats.rushCarries += rb2Carries;
    rb2.careerStats.rushYards += rb2Yds;
  }

  // Kicker & Punter stats (keep season & career in strict parity)
  if (k) {
    const missedFg = Math.random() > 0.78 ? 1 : 0;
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
    const punts = Math.max(1, Math.round(3 + (21 - Math.min(21, score)) / 6 + Math.random() * 2));
    const puntYards = Math.round(punts * (40 + ((punter.attributes.kickPower ?? 75) - 70) * 0.25 + Math.random() * 5));
    punter.seasonStats.punts += punts;
    punter.seasonStats.puntYards += puntYards;
    punter.careerStats.punts += punts;
    punter.careerStats.puntYards += puntYards;
  }

  // Defense stats across DL, LB, DB
  defenders.forEach(def => {
    def.seasonStats.games += 1;
    def.careerStats.games += 1;
    const isDL = ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2'].includes(def.position);
    const isLB = def.position === 'LB';
    const isDB = def.position === 'CB' || def.position === 'S';

    const tackles = isLB
      ? Math.round(4 + Math.random() * 5)
      : isDB
        ? Math.round(3 + Math.random() * 4)
        : Math.round(2 + Math.random() * 3.5);
    const tfl = (isDL || isLB) && Math.random() < 0.34 ? 1 : 0;
    const sack = isDL && Math.random() < 0.42 ? 1 : isLB && Math.random() < 0.18 ? 1 : 0;
    const int = isDB && Math.random() < 0.24 ? 1 : isLB && Math.random() < 0.08 ? 1 : 0;
    const ff = Math.random() < 0.09 ? 1 : 0;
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
        ? ['High Ankle Sprain', 'Hamstring Tear', 'MCL Sprain']
        : ['Ankle Sprain', 'Shoulder Stinger', 'Hamstring Strain', 'Turf Toe', 'Rib Bruise'];
      const rawWeeks = severityRoll > 0.78 ? 3 : severityRoll > 0.42 ? 2 : 1;
      const weeks = Math.max(1, medLevel >= 4 && rawWeeks > 1 ? rawWeeks - 1 : rawWeeks);
      const type = injuryTypes[Math.floor(Math.random() * injuryTypes.length)];
      picked.injuryStatus = { type, weeksRemaining: weeks };
      newsFeed?.push({
        id: `inj-${week}-${picked.id}`,
        week,
        category: 'INJURY',
        text: `${team.abbreviation} ${picked.position} #${picked.number} ${picked.firstName} ${picked.lastName} suffered a ${type} (Out ${weeks} wk${weeks > 1 ? 's' : ''}).`
      });
    }
  }
}

export function recoverTeamInjuries(team: Team, week = 1, newsFeed?: SimNewsEvent[]) {
  const medLevel = team.facilities?.medical || 2;
  const bonusHealChance = medLevel >= 4 ? 0.38 : medLevel === 3 ? 0.16 : 0;

  team.roster.forEach(p => {
    if (p.injuryStatus) {
      const recoveryStep = Math.random() < bonusHealChance ? 2 : 1;
      p.injuryStatus.weeksRemaining -= recoveryStep;
      if (p.injuryStatus.weeksRemaining <= 0) {
        const oldType = p.injuryStatus.type;
        delete p.injuryStatus;
        newsFeed?.push({
          id: `rec-${week}-${p.id}`,
          week,
          category: 'RECOVERY',
          text: `${team.abbreviation} ${p.position} ${p.firstName} ${p.lastName} cleared from ${oldType} injury.`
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

export function simulateWeek(
  week: number,
  schedule: GameScheduleMatch[],
  teams: Team[],
  standings: Record<string, TeamStanding>,
  skipUserTeamId?: string,
  odds?: LeagueOddsConfig,
  rivalries?: Record<string, RivalryRecord>,
  newsOut?: SimNewsEvent[]
): SimNewsEvent[] {
  const teamMap = new Map(teams.map(t => [t.id, t]));
  const events: SimNewsEvent[] = newsOut || [];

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
                  text: `${t.abbreviation} ${target.position} #${target.number} ${target.firstName} ${target.lastName} out ${weeks} wk${weeks > 1 ? 's' : ''} (${type}).`
                });
              }
            }
          }
        }

        match.homeScore = result.homeScore;
        match.awayScore = result.awayScore;
        match.isPlayed = true;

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
