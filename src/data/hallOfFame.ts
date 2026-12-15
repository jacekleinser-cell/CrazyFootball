import { HallOfFameEntry, Player, Team, TeamColors } from '../types';
import { createEmptyStats } from './teams';

const C = (primary: string, secondary: string, accent: string, text = '#FFFFFF'): TeamColors => ({
  primary,
  secondary,
  accent,
  helmet: primary,
  jersey: primary,
  pants: secondary,
  socks: primary,
  text
});

export const INITIAL_HALL_OF_FAME: HallOfFameEntry[] = [
  // ================= QUARTERBACKS =================
  {
    id: 'hof-legend-12',
    playerName: 'Tom Brady',
    position: 'QB',
    teamId: 'ne',
    teamName: 'New England Patriots',
    teamAbbr: 'NE',
    teamColors: C('#002244', '#B0B7BC', '#C60C30'),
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
    id: 'hof-legend-18-pm',
    playerName: 'Peyton Manning',
    position: 'QB',
    teamId: 'ind',
    teamName: 'Indianapolis Colts',
    teamAbbr: 'IND',
    teamColors: C('#002C5F', '#FFFFFF', '#A2AAAD'),
    inductedSeason: 2021,
    yearsPlayed: 18,
    championships: 2,
    mvps: 5,
    portrait: { skinTone: 0, hairColor: '#5c3c1e', hairStyle: 2, facialHair: 0 },
    jerseyNumber: 18,
    overallPeak: 99,
    careerHighlight: '5x League MVP · Single-Season 55 Passing TDs Icon',
    careerStats: { ...createEmptyStats(), games: 266, passYards: 71940, passTds: 539, passCompletions: 6125, passAttempts: 9380 }
  },
  {
    id: 'hof-legend-16-jm',
    playerName: 'Joe Montana',
    position: 'QB',
    teamId: 'sf',
    teamName: 'San Francisco 49ers',
    teamAbbr: 'SF',
    teamColors: C('#AA0000', '#B3995D', '#FFFFFF'),
    inductedSeason: 2000,
    yearsPlayed: 16,
    championships: 4,
    mvps: 2,
    portrait: { skinTone: 5, hairColor: '#7a5a32', hairStyle: 1, facialHair: 0 },
    jerseyNumber: 16,
    overallPeak: 99,
    careerHighlight: '4-0 in Championship Games · Zero Interceptions on Big Stage',
    careerStats: { ...createEmptyStats(), games: 192, passYards: 40551, passTds: 273, passCompletions: 3409, passAttempts: 5391 }
  },
  {
    id: 'hof-legend-9-db',
    playerName: 'Drew Brees',
    position: 'QB',
    teamId: 'no',
    teamName: 'New Orleans Saints',
    teamAbbr: 'NO',
    teamColors: C('#101820', '#D3BC8D', '#D3BC8D'),
    inductedSeason: 2025,
    yearsPlayed: 20,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 0, hairColor: '#50341a', hairStyle: 0, facialHair: 1 },
    jerseyNumber: 9,
    overallPeak: 98,
    careerHighlight: '5x 5,000-Yard Passing Seasons · 67.7% Career Accuracy',
    careerStats: { ...createEmptyStats(), games: 287, passYards: 80358, passTds: 571, passCompletions: 7142, passAttempts: 10551 }
  },
  {
    id: 'hof-legend-13-dm',
    playerName: 'Dan Marino',
    position: 'QB',
    teamId: 'mia',
    teamName: 'Miami Dolphins',
    teamAbbr: 'MIA',
    teamColors: C('#008E97', '#FFFFFF', '#FC4C02'),
    inductedSeason: 2005,
    yearsPlayed: 17,
    championships: 0,
    mvps: 1,
    portrait: { skinTone: 1, hairColor: '#3a2210', hairStyle: 2, facialHair: 0 },
    jerseyNumber: 13,
    overallPeak: 98,
    careerHighlight: 'Quickest Release Ever · First QB to Eclipse 5,000 Yards',
    careerStats: { ...createEmptyStats(), games: 242, passYards: 61361, passTds: 420, passCompletions: 4967, passAttempts: 8358 }
  },
  {
    id: 'hof-legend-7-je',
    playerName: 'John Elway',
    position: 'QB',
    teamId: 'den',
    teamName: 'Denver Broncos',
    teamAbbr: 'DEN',
    teamColors: C('#FB4F14', '#FFFFFF', '#002244'),
    inductedSeason: 2004,
    yearsPlayed: 16,
    championships: 2,
    mvps: 1,
    portrait: { skinTone: 5, hairColor: '#b38b4d', hairStyle: 1, facialHair: 0 },
    jerseyNumber: 7,
    overallPeak: 97,
    careerHighlight: 'Back-to-Back Champion · 47 Fourth-Quarter Comebacks',
    careerStats: { ...createEmptyStats(), games: 234, passYards: 51475, passTds: 300, rushYards: 3407, rushTds: 33 }
  },
  {
    id: 'hof-legend-4-bf',
    playerName: 'Brett Favre',
    position: 'QB',
    teamId: 'gb',
    teamName: 'Green Bay Packers',
    teamAbbr: 'GB',
    teamColors: C('#203731', '#FFB612', '#FFB612'),
    inductedSeason: 2016,
    yearsPlayed: 20,
    championships: 1,
    mvps: 3,
    portrait: { skinTone: 0, hairColor: '#6b4f34', hairStyle: 1, facialHair: 4 },
    jerseyNumber: 4,
    overallPeak: 98,
    careerHighlight: '3 Consecutive MVPs · 297 Straight Regular Season Starts',
    careerStats: { ...createEmptyStats(), games: 302, passYards: 71838, passTds: 508, passCompletions: 6300, passAttempts: 10169 }
  },
  {
    id: 'hof-legend-8-sy',
    playerName: 'Steve Young',
    position: 'QB',
    teamId: 'sf',
    teamName: 'San Francisco 49ers',
    teamAbbr: 'SF',
    teamColors: C('#AA0000', '#B3995D', '#FFFFFF'),
    inductedSeason: 2005,
    yearsPlayed: 15,
    championships: 3,
    mvps: 2,
    portrait: { skinTone: 0, hairColor: '#4c321a', hairStyle: 2, facialHair: 1 },
    jerseyNumber: 8,
    overallPeak: 97,
    careerHighlight: 'Dual-Threat Precision · 6 TD Passes in Championship Game',
    careerStats: { ...createEmptyStats(), games: 169, passYards: 33124, passTds: 232, rushYards: 4239, rushTds: 43 }
  },

  // ================= RUNNING BACKS =================
  {
    id: 'hof-legend-20',
    playerName: 'Barry Sanders',
    position: 'RB',
    teamId: 'det',
    teamName: 'Detroit Lions',
    teamAbbr: 'DET',
    teamColors: C('#0076B6', '#B0B7BC', '#000000'),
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
    id: 'hof-legend-34-wp',
    playerName: 'Walter Payton',
    position: 'RB',
    teamId: 'chi',
    teamName: 'Chicago Bears',
    teamAbbr: 'CHI',
    teamColors: C('#0B162A', '#FFFFFF', '#C83803'),
    inductedSeason: 1993,
    yearsPlayed: 13,
    championships: 1,
    mvps: 1,
    portrait: { skinTone: 4, hairColor: '#18100f', hairStyle: 1, facialHair: 3 },
    jerseyNumber: 34,
    overallPeak: 99,
    careerHighlight: '"Sweetness" · 16,726 Rush Yards & Stiff-Arm Pioneer',
    careerStats: { ...createEmptyStats(), games: 190, rushCarries: 3838, rushYards: 16726, rushTds: 110, recYards: 4538, recTds: 15 }
  },
  {
    id: 'hof-legend-22-es',
    playerName: 'Emmitt Smith',
    position: 'RB',
    teamId: 'dal',
    teamName: 'Dallas Cowboys',
    teamAbbr: 'DAL',
    teamColors: C('#041E42', '#869397', '#FFFFFF'),
    inductedSeason: 2010,
    yearsPlayed: 15,
    championships: 3,
    mvps: 1,
    portrait: { skinTone: 3, hairColor: '#171110', hairStyle: 0, facialHair: 2 },
    jerseyNumber: 22,
    overallPeak: 98,
    careerHighlight: 'All-Time Rushing King (18,355 Yds) · 3x Champion',
    careerStats: { ...createEmptyStats(), games: 226, rushCarries: 4409, rushYards: 18355, rushTds: 164, recYards: 3224, recTds: 11 }
  },
  {
    id: 'hof-legend-32-jb',
    playerName: 'Jim Brown',
    position: 'RB',
    teamId: 'cle',
    teamName: 'Cleveland Browns',
    teamAbbr: 'CLE',
    teamColors: C('#311D00', '#FF3C00', '#FF3C00'),
    inductedSeason: 1971,
    yearsPlayed: 9,
    championships: 1,
    mvps: 3,
    portrait: { skinTone: 4, hairColor: '#181110', hairStyle: 0, facialHair: 2 },
    jerseyNumber: 32,
    overallPeak: 99,
    careerHighlight: '8x Rushing Leader in 9 Seasons · 5.2 Yards Per Carry',
    careerStats: { ...createEmptyStats(), games: 118, rushCarries: 2359, rushYards: 12312, rushTds: 106, recYards: 2499, recTds: 20 }
  },
  {
    id: 'hof-legend-21-lt',
    playerName: 'LaDainian Tomlinson',
    position: 'RB',
    teamId: 'lac',
    teamName: 'Los Angeles Chargers',
    teamAbbr: 'LAC',
    teamColors: C('#0080C6', '#FFFFFF', '#FFC20E'),
    inductedSeason: 2017,
    yearsPlayed: 11,
    championships: 0,
    mvps: 1,
    portrait: { skinTone: 3, hairColor: '#181110', hairStyle: 0, facialHair: 1 },
    jerseyNumber: 21,
    overallPeak: 98,
    careerHighlight: 'Record 31 Total TDs in One Season · Elite Dual-Threat Back',
    careerStats: { ...createEmptyStats(), games: 170, rushCarries: 3174, rushYards: 13684, rushTds: 145, receptions: 624, recYards: 4772, recTds: 17 }
  },
  {
    id: 'hof-legend-28-mf',
    playerName: 'Marshall Faulk',
    position: 'RB',
    teamId: 'la',
    teamName: 'Los Angeles Rams',
    teamAbbr: 'LA',
    teamColors: C('#003594', '#FFA300', '#FFFFFF'),
    inductedSeason: 2011,
    yearsPlayed: 12,
    championships: 1,
    mvps: 1,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 2, facialHair: 1 },
    jerseyNumber: 28,
    overallPeak: 97,
    careerHighlight: 'Engine of the Greatest Show on Turf · 19,154 Scrimmage Yards',
    careerStats: { ...createEmptyStats(), games: 176, rushCarries: 2836, rushYards: 12279, rushTds: 100, receptions: 767, recYards: 6875, recTds: 36 }
  },

  // ================= WIDE RECEIVERS & TIGHT ENDS =================
  {
    id: 'hof-legend-80',
    playerName: 'Jerry Rice',
    position: 'WR',
    teamId: 'sf',
    teamName: 'San Francisco 49ers',
    teamAbbr: 'SF',
    teamColors: C('#AA0000', '#B3995D', '#FFFFFF'),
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
    id: 'hof-legend-84-rm',
    playerName: 'Randy Moss',
    position: 'WR',
    teamId: 'min',
    teamName: 'Minnesota Vikings',
    teamAbbr: 'MIN',
    teamColors: C('#4F2683', '#FFFFFF', '#FFC62F'),
    inductedSeason: 2018,
    yearsPlayed: 14,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#191110', hairStyle: 3, facialHair: 3 },
    jerseyNumber: 84,
    overallPeak: 99,
    careerHighlight: 'Deep-Ball Phenom · Single-Season Record 23 Receiving TDs',
    careerStats: { ...createEmptyStats(), games: 218, receptions: 982, recYards: 15292, recTds: 156 }
  },
  {
    id: 'hof-legend-81-cj',
    playerName: 'Calvin Johnson',
    position: 'WR',
    teamId: 'det',
    teamName: 'Detroit Lions',
    teamAbbr: 'DET',
    teamColors: C('#0076B6', '#B0B7BC', '#000000'),
    inductedSeason: 2021,
    yearsPlayed: 9,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 4 },
    jerseyNumber: 81,
    overallPeak: 98,
    careerHighlight: '"Megatron" · Unstoppable 1,964-Yard Single Season Record',
    careerStats: { ...createEmptyStats(), games: 135, receptions: 731, recYards: 11619, recTds: 83 }
  },
  {
    id: 'hof-legend-11-lf',
    playerName: 'Larry Fitzgerald',
    position: 'WR',
    teamId: 'ari',
    teamName: 'Arizona Cardinals',
    teamAbbr: 'ARI',
    teamColors: C('#97233F', '#FFFFFF', '#FFB612'),
    inductedSeason: 2025,
    yearsPlayed: 17,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#191110', hairStyle: 4, facialHair: 4 },
    jerseyNumber: 11,
    overallPeak: 97,
    careerHighlight: '1,432 Receptions · More Tackles (41) Than Career Drops (29)',
    careerStats: { ...createEmptyStats(), games: 263, receptions: 1432, recYards: 17492, recTds: 121 }
  },
  {
    id: 'hof-legend-81-to',
    playerName: 'Terrell Owens',
    position: 'WR',
    teamId: 'phi',
    teamName: 'Philadelphia Eagles',
    teamAbbr: 'PHI',
    teamColors: C('#004C54', '#FFFFFF', '#A5ACAF'),
    inductedSeason: 2018,
    yearsPlayed: 15,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 81,
    overallPeak: 97,
    careerHighlight: '15,934 Receiving Yards · 5x First-Team All-Pro Dominance',
    careerStats: { ...createEmptyStats(), games: 219, receptions: 1078, recYards: 15934, recTds: 153 }
  },
  {
    id: 'hof-legend-88-tg',
    playerName: 'Tony Gonzalez',
    position: 'TE',
    teamId: 'kc',
    teamName: 'Kansas City Chiefs',
    teamAbbr: 'KC',
    teamColors: C('#E31837', '#FFFFFF', '#FFB81C'),
    inductedSeason: 2019,
    yearsPlayed: 17,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 2, hairColor: '#1f1612', hairStyle: 0, facialHair: 1 },
    jerseyNumber: 88,
    overallPeak: 97,
    careerHighlight: '14x Pro Bowl TE · Redefining Tight End Route Mastery',
    careerStats: { ...createEmptyStats(), games: 270, receptions: 1325, recYards: 15127, recTds: 111 }
  },
  {
    id: 'hof-legend-87-rg',
    playerName: 'Rob Gronkowski',
    position: 'TE',
    teamId: 'ne',
    teamName: 'New England Patriots',
    teamAbbr: 'NE',
    teamColors: C('#002244', '#B0B7BC', '#C60C30'),
    inductedSeason: 2025,
    yearsPlayed: 11,
    championships: 4,
    mvps: 0,
    portrait: { skinTone: 5, hairColor: '#48331c', hairStyle: 0, facialHair: 1 },
    jerseyNumber: 87,
    overallPeak: 98,
    careerHighlight: '4x Champion · Dominant Red-Zone Target & Edge Blocker',
    careerStats: { ...createEmptyStats(), games: 143, receptions: 621, recYards: 9286, recTds: 92 }
  },
  {
    id: 'hof-legend-84-ss',
    playerName: 'Shannon Sharpe',
    position: 'TE',
    teamId: 'den',
    teamName: 'Denver Broncos',
    teamAbbr: 'DEN',
    teamColors: C('#FB4F14', '#FFFFFF', '#002244'),
    inductedSeason: 2011,
    yearsPlayed: 14,
    championships: 3,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#16100f', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 84,
    overallPeak: 96,
    careerHighlight: '3x Champion · First Tight End to Reach 10,000 Yards',
    careerStats: { ...createEmptyStats(), games: 204, receptions: 815, recYards: 10060, recTds: 62 }
  },

  // ================= OFFENSIVE LINEMEN =================
  {
    id: 'hof-legend-78-am',
    playerName: 'Anthony Munoz',
    position: 'LT',
    teamId: 'cin',
    teamName: 'Cincinnati Bengals',
    teamAbbr: 'CIN',
    teamColors: C('#FB4F14', '#000000', '#000000'),
    inductedSeason: 1998,
    yearsPlayed: 13,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 2, hairColor: '#1c1512', hairStyle: 1, facialHair: 2 },
    jerseyNumber: 78,
    overallPeak: 99,
    careerHighlight: '9x First-Team All-Pro LT · Gold Standard of Blindside Protection',
    careerStats: { ...createEmptyStats(), games: 185 }
  },
  {
    id: 'hof-legend-75-jo',
    playerName: 'Jonathan Ogden',
    position: 'LT',
    teamId: 'bal',
    teamName: 'Baltimore Ravens',
    teamAbbr: 'BAL',
    teamColors: C('#241773', '#FFFFFF', '#9E7C0C'),
    inductedSeason: 2013,
    yearsPlayed: 12,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#191210', hairStyle: 0, facialHair: 4 },
    jerseyNumber: 75,
    overallPeak: 98,
    careerHighlight: '11x Pro Bowl Anchor · 6\'9" Fortress on Baltimore Offensive Line',
    careerStats: { ...createEmptyStats(), games: 177 }
  },
  {
    id: 'hof-legend-73-jt',
    playerName: 'Joe Thomas',
    position: 'LT',
    teamId: 'cle',
    teamName: 'Cleveland Browns',
    teamAbbr: 'CLE',
    teamColors: C('#311D00', '#FF3C00', '#FF3C00'),
    inductedSeason: 2023,
    yearsPlayed: 11,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 5, hairColor: '#8d6d3b', hairStyle: 2, facialHair: 4 },
    jerseyNumber: 73,
    overallPeak: 97,
    careerHighlight: '10,363 Consecutive Snaps Played · 10x Pro Bowl Ironman',
    careerStats: { ...createEmptyStats(), games: 167 }
  },
  {
    id: 'hof-legend-52-mw',
    playerName: 'Mike Webster',
    position: 'C',
    teamId: 'pit',
    teamName: 'Pittsburgh Steelers',
    teamAbbr: 'PIT',
    teamColors: C('#101820', '#FFB612', '#FFB612'),
    inductedSeason: 1997,
    yearsPlayed: 17,
    championships: 4,
    mvps: 0,
    portrait: { skinTone: 0, hairColor: '#3f2a18', hairStyle: 0, facialHair: 2 },
    jerseyNumber: 52,
    overallPeak: 97,
    careerHighlight: '4x Champion · "Iron Mike" Anchored the 1970s Dynasty Line',
    careerStats: { ...createEmptyStats(), games: 245 }
  },

  // ================= DEFENSIVE LINE =================
  {
    id: 'hof-legend-99',
    playerName: 'Aaron Donald',
    position: 'DT',
    teamId: 'la',
    teamName: 'Los Angeles Rams',
    teamAbbr: 'LA',
    teamColors: C('#003594', '#FFA300', '#FFFFFF'),
    inductedSeason: 2025,
    yearsPlayed: 10,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#1a1110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 99,
    overallPeak: 99,
    careerHighlight: '3x Defensive Player of the Year · Interior Wrecking Ball',
    careerStats: { ...createEmptyStats(), games: 154, tackles: 543, tacklesForLoss: 176, sacks: 111, forcedFumbles: 24 }
  },
  {
    id: 'hof-legend-92-rw',
    playerName: 'Reggie White',
    position: 'DE',
    teamId: 'phi',
    teamName: 'Philadelphia Eagles',
    teamAbbr: 'PHI',
    teamColors: C('#004C54', '#FFFFFF', '#A5ACAF'),
    inductedSeason: 2006,
    yearsPlayed: 15,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 4 },
    jerseyNumber: 92,
    overallPeak: 99,
    careerHighlight: '"Minister of Defense" · 198 Sacks & Signature Hump Move',
    careerStats: { ...createEmptyStats(), games: 232, tackles: 1112, sacks: 198, forcedFumbles: 33 }
  },
  {
    id: 'hof-legend-78-bs',
    playerName: 'Bruce Smith',
    position: 'DE',
    teamId: 'buf',
    teamName: 'Buffalo Bills',
    teamAbbr: 'BUF',
    teamColors: C('#00338D', '#FFFFFF', '#C60C30'),
    inductedSeason: 2009,
    yearsPlayed: 19,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 78,
    overallPeak: 99,
    careerHighlight: 'All-Time NFL Sacks King (200) · 2x Defensive Player of the Year',
    careerStats: { ...createEmptyStats(), games: 279, tackles: 1225, sacks: 200, forcedFumbles: 43 }
  },
  {
    id: 'hof-legend-99-jw',
    playerName: 'J.J. Watt',
    position: 'DE',
    teamId: 'hou',
    teamName: 'Houston Texans',
    teamAbbr: 'HOU',
    teamColors: C('#03202F', '#FFFFFF', '#A71930'),
    inductedSeason: 2025,
    yearsPlayed: 12,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 0, hairColor: '#4e351e', hairStyle: 1, facialHair: 1 },
    jerseyNumber: 99,
    overallPeak: 98,
    careerHighlight: '3x Defensive Player of the Year · Two 20.5-Sack Campaigns',
    careerStats: { ...createEmptyStats(), games: 151, tackles: 586, tacklesForLoss: 195, sacks: 114, forcedFumbles: 27 }
  },
  {
    id: 'hof-legend-75-jg',
    playerName: 'Joe Greene',
    position: 'DT',
    teamId: 'pit',
    teamName: 'Pittsburgh Steelers',
    teamAbbr: 'PIT',
    teamColors: C('#101820', '#FFB612', '#FFB612'),
    inductedSeason: 1987,
    yearsPlayed: 13,
    championships: 4,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 2 },
    jerseyNumber: 75,
    overallPeak: 98,
    careerHighlight: '"Mean Joe" · Foundation of the Legendary Steel Curtain',
    careerStats: { ...createEmptyStats(), games: 181, tackles: 745, sacks: 78 }
  },

  // ================= LINEBACKERS =================
  {
    id: 'hof-legend-52',
    playerName: 'Ray Lewis',
    position: 'LB',
    teamId: 'bal',
    teamName: 'Baltimore Ravens',
    teamAbbr: 'BAL',
    teamColors: C('#241773', '#FFFFFF', '#9E7C0C'),
    inductedSeason: 2018,
    yearsPlayed: 17,
    championships: 2,
    mvps: 1,
    portrait: { skinTone: 4, hairColor: '#1a1110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 52,
    overallPeak: 98,
    careerHighlight: '2x Champion · Defensive Heartbeat & Tackle Machine',
    careerStats: { ...createEmptyStats(), games: 228, tackles: 2059, sacks: 41, interceptions: 31, forcedFumbles: 19 }
  },
  {
    id: 'hof-legend-56-lt',
    playerName: 'Lawrence Taylor',
    position: 'LB',
    teamId: 'nyg',
    teamName: 'New York Giants',
    teamAbbr: 'NYG',
    teamColors: C('#0B2265', '#FFFFFF', '#A71930'),
    inductedSeason: 1999,
    yearsPlayed: 13,
    championships: 2,
    mvps: 1,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 2 },
    jerseyNumber: 56,
    overallPeak: 99,
    careerHighlight: '1986 Unanimous MVP · Forever Changed Edge Pass Rushing',
    careerStats: { ...createEmptyStats(), games: 184, tackles: 1089, sacks: 142, interceptions: 9, forcedFumbles: 33 }
  },
  {
    id: 'hof-legend-54-bu',
    playerName: 'Brian Urlacher',
    position: 'LB',
    teamId: 'chi',
    teamName: 'Chicago Bears',
    teamAbbr: 'CHI',
    teamColors: C('#0B162A', '#FFFFFF', '#C83803'),
    inductedSeason: 2018,
    yearsPlayed: 13,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 0, hairColor: '#3a2515', hairStyle: 6, facialHair: 1 },
    jerseyNumber: 54,
    overallPeak: 97,
    careerHighlight: '2005 DPOY · Sideline-to-Sideline Tampa-2 Field General',
    careerStats: { ...createEmptyStats(), games: 182, tackles: 1361, sacks: 41, interceptions: 22, forcedFumbles: 12 }
  },
  {
    id: 'hof-legend-59-lk',
    playerName: 'Luke Kuechly',
    position: 'LB',
    teamId: 'car',
    teamName: 'Carolina Panthers',
    teamAbbr: 'CAR',
    teamColors: C('#0085CA', '#101820', '#BFC0BF'),
    inductedSeason: 2025,
    yearsPlayed: 8,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 5, hairColor: '#664a28', hairStyle: 1, facialHair: 0 },
    jerseyNumber: 59,
    overallPeak: 97,
    careerHighlight: '5x First-Team All-Pro · Elite Pre-Snap Diagnostic Brain',
    careerStats: { ...createEmptyStats(), games: 118, tackles: 1092, tacklesForLoss: 75, sacks: 12, interceptions: 18 }
  },

  // ================= DEFENSIVE BACKS =================
  {
    id: 'hof-legend-21-ds',
    playerName: 'Deion Sanders',
    position: 'CB',
    teamId: 'dal',
    teamName: 'Dallas Cowboys',
    teamAbbr: 'DAL',
    teamColors: C('#041E42', '#869397', '#FFFFFF'),
    inductedSeason: 2011,
    yearsPlayed: 14,
    championships: 2,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#181110', hairStyle: 5, facialHair: 3 },
    jerseyNumber: 21,
    overallPeak: 99,
    careerHighlight: '"Prime Time" · 53 INTs & 9 Pick-Sixes · Ultimate Lockdown Island',
    careerStats: { ...createEmptyStats(), games: 188, tackles: 512, interceptions: 53, defensiveTds: 9 }
  },
  {
    id: 'hof-legend-24-cb',
    playerName: 'Charles Woodson',
    position: 'CB',
    teamId: 'lv',
    teamName: 'Las Vegas Raiders',
    teamAbbr: 'LV',
    teamColors: C('#000000', '#A5ACAF', '#A5ACAF'),
    inductedSeason: 2021,
    yearsPlayed: 18,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#191210', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 24,
    overallPeak: 98,
    careerHighlight: '65 Career INTs · 20 Sacks & 13 Pick-Sixes Ballhawk',
    careerStats: { ...createEmptyStats(), games: 254, tackles: 1220, sacks: 20, interceptions: 65, forcedFumbles: 33, defensiveTds: 13 }
  },
  {
    id: 'hof-legend-24-dr',
    playerName: 'Darrelle Revis',
    position: 'CB',
    teamId: 'nyj',
    teamName: 'New York Jets',
    teamAbbr: 'NYJ',
    teamColors: C('#125740', '#FFFFFF', '#FFFFFF'),
    inductedSeason: 2023,
    yearsPlayed: 11,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 3, hairColor: '#191110', hairStyle: 0, facialHair: 4 },
    jerseyNumber: 24,
    overallPeak: 98,
    careerHighlight: '"Revis Island" · Erased Every WR1 Without Safety Help',
    careerStats: { ...createEmptyStats(), games: 145, tackles: 497, interceptions: 29, defensiveTds: 3 }
  },
  {
    id: 'hof-legend-20-er',
    playerName: 'Ed Reed',
    position: 'S',
    teamId: 'bal',
    teamName: 'Baltimore Ravens',
    teamAbbr: 'BAL',
    teamColors: C('#241773', '#FFFFFF', '#9E7C0C'),
    inductedSeason: 2019,
    yearsPlayed: 12,
    championships: 1,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 3, facialHair: 4 },
    jerseyNumber: 20,
    overallPeak: 99,
    careerHighlight: '64 INTs & 1,590 Return Yds · Master of Disguising Coverages',
    careerStats: { ...createEmptyStats(), games: 174, tackles: 643, interceptions: 64, forcedFumbles: 11, defensiveTds: 7 }
  },
  {
    id: 'hof-legend-43-tp',
    playerName: 'Troy Polamalu',
    position: 'S',
    teamId: 'pit',
    teamName: 'Pittsburgh Steelers',
    teamAbbr: 'PIT',
    teamColors: C('#101820', '#FFB612', '#FFB612'),
    inductedSeason: 2020,
    yearsPlayed: 12,
    championships: 2,
    mvps: 0,
    portrait: { skinTone: 2, hairColor: '#181110', hairStyle: 4, facialHair: 3 },
    jerseyNumber: 43,
    overallPeak: 98,
    careerHighlight: '2x Champion · Instinctive Snap-Timing & Flying Goal-Line Stops',
    careerStats: { ...createEmptyStats(), games: 158, tackles: 783, sacks: 12, interceptions: 32, forcedFumbles: 14, defensiveTds: 3 }
  },
  {
    id: 'hof-legend-20-bd',
    playerName: 'Brian Dawkins',
    position: 'S',
    teamId: 'phi',
    teamName: 'Philadelphia Eagles',
    teamAbbr: 'PHI',
    teamColors: C('#004C54', '#FFFFFF', '#A5ACAF'),
    inductedSeason: 2018,
    yearsPlayed: 16,
    championships: 0,
    mvps: 0,
    portrait: { skinTone: 4, hairColor: '#171110', hairStyle: 0, facialHair: 3 },
    jerseyNumber: 20,
    overallPeak: 97,
    careerHighlight: '"Weapon X" · First Player in 30+ Sacks / 30+ INTs / 30+ FF Club',
    careerStats: { ...createEmptyStats(), games: 224, tackles: 1131, sacks: 26, interceptions: 37, forcedFumbles: 36 }
  },

  // ================= SPECIAL TEAMS =================
  {
    id: 'hof-legend-4-av',
    playerName: 'Adam Vinatieri',
    position: 'K',
    teamId: 'ne',
    teamName: 'New England Patriots',
    teamAbbr: 'NE',
    teamColors: C('#002244', '#B0B7BC', '#C60C30'),
    inductedSeason: 2025,
    yearsPlayed: 24,
    championships: 4,
    mvps: 0,
    portrait: { skinTone: 0, hairColor: '#5c4b37', hairStyle: 0, facialHair: 1 },
    jerseyNumber: 4,
    overallPeak: 97,
    careerHighlight: 'All-Time Scoring Leader (2,673 Pts) · Snow-Bowl Clutch Legend',
    careerStats: { ...createEmptyStats(), games: 365, fgMade: 599, fgAttempts: 715 }
  },
  {
    id: 'hof-legend-8-rg',
    playerName: 'Ray Guy',
    position: 'P',
    teamId: 'lv',
    teamName: 'Las Vegas Raiders',
    teamAbbr: 'LV',
    teamColors: C('#000000', '#A5ACAF', '#A5ACAF'),
    inductedSeason: 2014,
    yearsPlayed: 14,
    championships: 3,
    mvps: 0,
    portrait: { skinTone: 5, hairColor: '#7a5d3b', hairStyle: 2, facialHair: 2 },
    jerseyNumber: 8,
    overallPeak: 96,
    careerHighlight: '3x Champion · First Pure Punter Enshrined in Canton',
    careerStats: { ...createEmptyStats(), games: 207, punts: 1049, puntYards: 44493 }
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

export function getPlayerArchetype(player: Player): string {
  const p = player.position;
  const a = player.attributes;
  if (p === 'QB') {
    if (a.speed >= 84) return 'Scrambler';
    if ((a.throwPower || 0) >= 93) return 'Gunslinger';
    return 'Field General';
  }
  if (p === 'RB') {
    if (a.strength >= 85 || (a.carrying || 0) >= 88) return 'Power Back';
    if ((a.catching || 0) >= 75) return 'Receiving Back';
    return 'Elusive Speedster';
  }
  if (p === 'WR') {
    if (a.speed >= 93) return 'Deep Threat';
    if ((a.catching || 0) >= 90) return 'Possession Target';
    return 'Slot Technician';
  }
  if (p === 'TE') {
    if ((a.runBlock || 0) >= 78 || (a.passBlock || 0) >= 78) return 'Blocking Enforcer';
    return 'Vertical Seam Threat';
  }
  if (p === 'OL' || p === 'LT' || p === 'LG' || p === 'C' || p === 'RG' || p === 'RT') {
    return a.strength >= 90 ? 'Power Maul' : 'Pass Protector';
  }
  if (p === 'DE' || p === 'DT') {
    return (a.passRush || 0) >= 85 ? 'Pass Rusher' : 'Run Stopper';
  }
  if (p === 'LB') {
    return (a.tackling || 0) >= 90 ? 'Middle Thumper' : 'Coverage Hybrid';
  }
  if (p === 'CB') {
    return (a.coverage || 0) >= 88 ? 'Shutdown Island' : 'Zone Ballhawk';
  }
  if (p === 'S') {
    return (a.tackling || 0) >= 84 ? 'Box Enforcer' : 'Center Fielder';
  }
  if (p === 'K') return 'Clutch Specialist';
  if (p === 'P') return 'Pinpoint Punter';
  return 'All-Around';
}

export function buildHofEntry(
  player: Player,
  team: Team,
  season: number,
  championships = 0,
  mvps = 0,
  customHighlight?: string,
  allProSelections?: number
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
    } else if (player.position === 'K' || player.position === 'P') {
      highlight = player.position === 'K'
        ? `${c.fgMade}/${c.fgAttempts} FG · ${c.games} Games Played`
        : `${c.punts} Punts · ${c.puntYards.toLocaleString()} Punt Yds`;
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
    allProSelections,
    height: player.height,
    weight: player.weight,
    archetype: getPlayerArchetype(player),
    attributes: { ...player.attributes },
    portrait: { ...player.portrait },
    jerseyNumber: player.number,
    overallPeak: player.overall,
    careerHighlight: highlight,
    careerStats: { ...player.careerStats }
  };
}
