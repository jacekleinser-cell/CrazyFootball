import { RivalryRecord, Team } from '../types';

export interface RivalryDefinition {
  teamAId: string;
  teamBId: string;
  rivalryName: string;
  trophyName: string;
  baseIntensity: number;
}

export const HISTORIC_RIVALRIES: RivalryDefinition[] = [
  { teamAId: 'bal', teamBId: 'pit', rivalryName: 'Black & Blue North War', trophyName: 'Iron Belt Trophy', baseIntensity: 96 },
  { teamAId: 'gb', teamBId: 'chi', rivalryName: 'Classic North Grudge', trophyName: 'Halas-Lombardi Cup', baseIntensity: 95 },
  { teamAId: 'dal', teamBId: 'phi', rivalryName: 'NFC East Showdown', trophyName: 'Liberty Star Shield', baseIntensity: 94 },
  { teamAId: 'kc', teamBId: 'lv', rivalryName: 'Arrowhead vs Vegas Clash', trophyName: 'West Crown Cup', baseIntensity: 93 },
  { teamAId: 'sf', teamBId: 'sea', rivalryName: 'Pacific Coast Battle', trophyName: 'Cascade Trophy', baseIntensity: 90 },
  { teamAId: 'buf', teamBId: 'kc', rivalryName: 'Modern AFC Clash', trophyName: 'High-Voltage Bowl', baseIntensity: 92 },
  { teamAId: 'ne', teamBId: 'nyj', rivalryName: 'I-95 Border War', trophyName: 'Atlantic Shield', baseIntensity: 88 },
  { teamAId: 'cin', teamBId: 'cle', rivalryName: 'Battle of Ohio', trophyName: 'Buckeye Banner', baseIntensity: 89 },
  { teamAId: 'no', teamBId: 'atl', rivalryName: 'Deep South Rivalry', trophyName: 'Bayou Peach Trophy', baseIntensity: 91 },
  { teamAId: 'la', teamBId: 'sf', rivalryName: 'California Crown', trophyName: 'Golden State Cup', baseIntensity: 90 }
];

export function getRivalryKey(teamAId: string, teamBId: string): string {
  return teamAId < teamBId ? `${teamAId}__${teamBId}` : `${teamBId}__${teamAId}`;
}

export function describeMatchupRivalry(teamA: Team, teamB: Team): {
  isRivalry: boolean;
  isHistoric: boolean;
  isDivisional: boolean;
  isToughMatchup: boolean;
  rivalryName: string;
  trophyName: string;
  baseIntensity: number;
} {
  const match = HISTORIC_RIVALRIES.find(
    r =>
      (r.teamAId === teamA.id && r.teamBId === teamB.id) ||
      (r.teamAId === teamB.id && r.teamBId === teamA.id)
  );
  const isDivisional = teamA.conference === teamB.conference && teamA.division === teamB.division;
  const oppAvgOvr = teamB.roster.length
    ? Math.round(teamB.roster.reduce((s, p) => s + p.overall, 0) / teamB.roster.length)
    : 75;
  const isToughMatchup = oppAvgOvr >= 88;

  if (match) {
    return {
      isRivalry: true,
      isHistoric: true,
      isDivisional,
      isToughMatchup,
      rivalryName: match.rivalryName,
      trophyName: match.trophyName,
      baseIntensity: match.baseIntensity
    };
  }

  return {
    isRivalry: false,
    isHistoric: false,
    isDivisional,
    isToughMatchup,
    rivalryName: '',
    trophyName: '',
    baseIntensity: 50
  };
}

export function initializeRivalries(teams: Team[]): Record<string, RivalryRecord> {
  const teamMap = new Map(teams.map(t => [t.id, t]));
  const records: Record<string, RivalryRecord> = {};

  for (const def of HISTORIC_RIVALRIES) {
    if (!teamMap.has(def.teamAId) || !teamMap.has(def.teamBId)) continue;
    const key = getRivalryKey(def.teamAId, def.teamBId);
    const [a, b] = def.teamAId < def.teamBId ? [def.teamAId, def.teamBId] : [def.teamBId, def.teamAId];
    records[key] = {
      key,
      teamAId: a,
      teamBId: b,
      rivalryName: def.rivalryName,
      trophyName: def.trophyName,
      intensity: def.baseIntensity,
      winsA: 0,
      winsB: 0,
      ties: 0
    };
  }

  return records;
}

export function recordRivalryMatchResult(
  rivalries: Record<string, RivalryRecord> | undefined,
  homeTeam: Team,
  awayTeam: Team,
  homeScore: number,
  awayScore: number
): Record<string, RivalryRecord> {
  const next: Record<string, RivalryRecord> = { ...(rivalries || {}) };
  const info = describeMatchupRivalry(homeTeam, awayTeam);
  if (!info.isRivalry) return next;

  const key = getRivalryKey(homeTeam.id, awayTeam.id);
  const [teamAId, teamBId] = homeTeam.id < awayTeam.id ? [homeTeam.id, awayTeam.id] : [awayTeam.id, homeTeam.id];
  const existing: RivalryRecord = next[key] || {
    key,
    teamAId,
    teamBId,
    rivalryName: info.rivalryName,
    trophyName: info.trophyName,
    intensity: info.baseIntensity,
    winsA: 0,
    winsB: 0,
    ties: 0
  };

  const winnerId = homeScore > awayScore ? homeTeam.id : awayScore > homeScore ? awayTeam.id : undefined;
  const closeGameBoost = Math.abs(homeScore - awayScore) <= 7 ? 3 : 1;

  next[key] = {
    ...existing,
    winsA: existing.winsA + (winnerId === teamAId ? 1 : 0),
    winsB: existing.winsB + (winnerId === teamBId ? 1 : 0),
    ties: existing.ties + (!winnerId ? 1 : 0),
    intensity: Math.min(100, existing.intensity + closeGameBoost),
    lastWinnerId: winnerId,
    lastScore: `${awayTeam.abbreviation} ${awayScore} - ${homeTeam.abbreviation} ${homeScore}`
  };

  return next;
}
