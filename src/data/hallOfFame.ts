import { HallOfFameEntry, Player, Team } from '../types';
import { createEmptyStats } from './teams';

export const INITIAL_HALL_OF_FAME: HallOfFameEntry[] = [
  {
    id: 'hof-legend-12',
    playerName: 'Tom Brady',
    position: 'QB',
    teamId: 'ne',
    teamName: 'New England Patriots',
    teamAbbr: 'NE',
    teamColors: { primary: '#002244', secondary: '#C60C30', accent: '#B0B7BC', helmet: '#B0B7BC', jersey: '#002244', pants: '#B0B7BC', socks: '#002244', text: '#FFFFFF' },
    inductedSeason: 2023,
    yearsPlayed: 23,
    championships: 7,
    mvps: 3,
    portrait: { skinTone: 0, hairColor: '#4a2f13', hairStyle: 1, facialHair: 1 },
    jerseyNumber: 12,
    overallPeak: 99,
    careerHighlight: '7x Champion · All-Time Passing Yards & TDs Leader',
    careerStats: { ...createEmptyStats(), games: 335, passYards: 89214, passTds: 649, passCompletions: 7753, passAttempts: 12050 }
  },
  {
    id: 'hof-legend-80',
    playerName: 'Jerry Rice',
    position: 'WR',
    teamId: 'sf',
    teamName: 'San Francisco 49ers',
    teamAbbr: 'SF',
    teamColors: { primary: '#AA0000', secondary: '#B3995D', accent: '#FFFFFF', helmet: '#B3995D', jersey: '#AA0000', pants: '#B3995D', socks: '#AA0000', text: '#FFFFFF' },
    inductedSeason: 2010,
    yearsPlayed: 20,
    championships: 3,
    mvps: 1,
    portrait: { skinTone: 3, hairColor: '#1a1110', hairStyle: 0, facialHair: 2 },
    jerseyNumber: 80,
    overallPeak: 99,
    careerHighlight: '3x Champion · All-Time Receiving Yards & TDs King',
    careerStats: { ...createEmptyStats(), games: 303, receptions: 1549, recYards: 22895, recTds: 197 }
  },
  {
    id: 'hof-legend-20',
    playerName: 'Barry Sanders',
    position: 'RB',
    teamId: 'det',
    teamName: 'Detroit Lions',
    teamAbbr: 'DET',
    teamColors: { primary: '#0076B6', secondary: '#B0B7BC', accent: '#000000', helmet: '#B0B7BC', jersey: '#0076B6', pants: '#B0B7BC', socks: '#0076B6', text: '#FFFFFF' },
    inductedSeason: 2004,
    yearsPlayed: 10,
    championships: 0,
    mvps: 1,
    portrait: { skinTone: 4, hairColor: '#1a1110', hairStyle: 0, facialHair: 1 },
    jerseyNumber: 20,
    overallPeak: 99,
    careerHighlight: '2,053-Yard Season · Unmatched Open-Field Juke Icon',
    careerStats: { ...createEmptyStats(), games: 153, rushCarries: 3062, rushYards: 15269, rushTds: 99 }
  },
  {
    id: 'hof-legend-52',
    playerName: 'Ray Lewis',
    position: 'LB',
    teamId: 'bal',
    teamName: 'Baltimore Ravens',
    teamAbbr: 'BAL',
    teamColors: { primary: '#241773', secondary: '#9E7C0C', accent: '#000000', helmet: '#000000', jersey: '#241773', pants: '#FFFFFF', socks: '#241773', text: '#FFFFFF' },
    inductedSeason: 2018,
    yearsPlayed: 17,
    championships: 2,
    mvps: 1,
    portrait: { skinTone: 4, hairColor: '#1a1110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 52,
    overallPeak: 98,
    careerHighlight: '2x Champion · Defensive Heartbeat & Tackle Machine',
    careerStats: { ...createEmptyStats(), games: 228, tackles: 2059, sacks: 41, interceptions: 31 }
  },
  {
    id: 'hof-legend-99',
    playerName: 'Aaron Donald',
    position: 'DT',
    teamId: 'la',
    teamName: 'Los Angeles Rams',
    teamAbbr: 'LA',
    teamColors: { primary: '#003594', secondary: '#FFA300', accent: '#FFFFFF', helmet: '#003594', jersey: '#003594', pants: '#FFA300', socks: '#003594', text: '#FFFFFF' },
    inductedSeason: 2025,
    yearsPlayed: 10,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#1a1110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 99,
    overallPeak: 99,
    careerHighlight: '3x Defensive Player of the Year · Interior Wrecking Ball',
    careerStats: { ...createEmptyStats(), games: 154, tackles: 543, sacks: 111 }
  }
];

export function isPlayerHofEligible(player: Player): boolean {
  const c = player.careerStats;
  const highProduction =
    c.passYards >= 12000 ||
    c.rushYards >= 4000 ||
    c.recYards >= 4000 ||
    c.tackles >= 220 ||
    c.sacks >= 28 ||
    c.interceptions >= 14;
  return player.overall >= 88 || player.experience >= 8 || highProduction;
}

export function buildHofEntry(
  player: Player,
  team: Team,
  season: number,
  championships = 0,
  mvps = 0,
  customHighlight?: string
): HallOfFameEntry {
  const c = player.careerStats;
  let highlight = customHighlight;
  if (!highlight) {
    if (player.position === 'QB') {
      highlight = `${c.passYards.toLocaleString()} Pass Yds · ${c.passTds} Pass TDs`;
    } else if (player.position === 'RB') {
      highlight = `${c.rushYards.toLocaleString()} Rush Yds · ${c.rushTds} Rush TDs`;
    } else if (player.position === 'WR' || player.position === 'TE') {
      highlight = `${c.receptions} Rec · ${c.recYards.toLocaleString()} Rec Yds · ${c.recTds} TDs`;
    } else {
      highlight = `${c.tackles} Tackles · ${c.sacks} Sacks · ${c.interceptions} INTs`;
    }
    if (championships > 0) {
      highlight = `${championships}x Crazy Bowl Champ · ${highlight}`;
    }
  }

  return {
    id: `hof-${player.id}-${season}`,
    playerName: `${player.firstName} ${player.lastName}`,
    position: player.position,
    teamId: team.id,
    teamName: `${team.city} ${team.name}`,
    teamAbbr: team.abbreviation,
    teamColors: { ...team.colors },
    inductedSeason: season,
    yearsPlayed: Math.max(1, player.experience),
    championships,
    mvps,
    portrait: { ...player.portrait },
    jerseyNumber: player.number,
    overallPeak: player.overall,
    careerHighlight: highlight,
    careerStats: { ...player.careerStats }
  };
}
