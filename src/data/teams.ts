import { Team, Player, Position, PlayerAttributes, PlayerStats } from '../types';
import { getRandomName } from './names';
import { NFL_TEAM_ROSTERS, SeedRosterPlayer } from './nflRosters';

export const HAIR_COLORS = ['#1a1110', '#4a2f13', '#a8783e', '#e6c280', '#8b1e0f', '#555555'];

export function createEmptyStats(): PlayerStats {
  return {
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
  };
}

export interface AttributeMeta {
  key: keyof PlayerAttributes;
  label: string;
  shortLabel: string;
  positions: 'ALL' | Position[];
}

export const ATTRIBUTE_META: AttributeMeta[] = [
  { key: 'speed', label: 'Speed', shortLabel: 'SPD', positions: 'ALL' },
  { key: 'strength', label: 'Strength', shortLabel: 'STR', positions: 'ALL' },
  { key: 'agility', label: 'Agility', shortLabel: 'AGI', positions: 'ALL' },
  { key: 'awareness', label: 'Awareness', shortLabel: 'AWR', positions: 'ALL' },
  { key: 'stamina', label: 'Stamina', shortLabel: 'STA', positions: 'ALL' },
  { key: 'jumping', label: 'Jumping', shortLabel: 'JMP', positions: ['QB', 'RB', 'WR', 'TE', 'DE', 'DT', 'LB', 'CB', 'S'] },
  { key: 'throwPower', label: 'Throw Power', shortLabel: 'THP', positions: ['QB'] },
  { key: 'throwAccuracy', label: 'Throw Accuracy', shortLabel: 'THA', positions: ['QB'] },
  { key: 'mobility', label: 'Mobility', shortLabel: 'MOB', positions: ['QB'] },
  { key: 'vision', label: 'Vision', shortLabel: 'VIS', positions: ['QB', 'RB'] },
  { key: 'carrying', label: 'Carrying', shortLabel: 'CAR', positions: ['QB', 'RB', 'WR', 'TE'] },
  { key: 'catching', label: 'Catching', shortLabel: 'CTH', positions: ['RB', 'WR', 'TE', 'LB', 'CB', 'S'] },
  { key: 'routeRunning', label: 'Route Running', shortLabel: 'RTE', positions: ['RB', 'WR', 'TE'] },
  { key: 'passBlock', label: 'Pass Block', shortLabel: 'PBK', positions: ['OL', 'LT', 'LG', 'C', 'RG', 'RT', 'TE', 'RB'] },
  { key: 'runBlock', label: 'Run Block', shortLabel: 'RBK', positions: ['OL', 'LT', 'LG', 'C', 'RG', 'RT', 'TE'] },
  { key: 'passRush', label: 'Pass Rush', shortLabel: 'PRU', positions: ['DE', 'DT', 'LB'] },
  { key: 'runDefense', label: 'Run Defense', shortLabel: 'RDF', positions: ['DE', 'DT', 'LB', 'S'] },
  { key: 'coverage', label: 'Coverage', shortLabel: 'COV', positions: ['LB', 'CB', 'S'] },
  { key: 'tackling', label: 'Tackling', shortLabel: 'TAK', positions: ['DE', 'DT', 'LB', 'CB', 'S'] },
  { key: 'kickPower', label: 'Kick Power', shortLabel: 'KPW', positions: ['K', 'P'] },
  { key: 'kickAccuracy', label: 'Kick Accuracy', shortLabel: 'KAC', positions: ['K', 'P'] }
];

export function calculateOverall(pos: Position, attr: PlayerAttributes): number {
  const stamBonus = ((attr.stamina || 75) - 75) * 0.06;
  switch (pos) {
    case 'QB':
      return Math.min(99, Math.round(
        (attr.throwPower || 70) * 0.34 +
        (attr.throwAccuracy || 70) * 0.34 +
        (attr.awareness || 70) * 0.16 +
        (attr.mobility || 70) * 0.16 +
        stamBonus
      ));
    case 'RB':
      return Math.min(99, Math.round(
        attr.speed * 0.32 +
        attr.agility * 0.24 +
        attr.strength * 0.18 +
        (attr.carrying || 70) * 0.18 +
        (attr.vision || 72) * 0.08 +
        stamBonus
      ));
    case 'WR':
      return Math.min(99, Math.round(
        attr.speed * 0.32 +
        (attr.catching || 70) * 0.30 +
        (attr.routeRunning || 70) * 0.20 +
        attr.agility * 0.10 +
        (attr.jumping || 74) * 0.08 +
        stamBonus
      ));
    case 'TE':
      return Math.min(99, Math.round(
        attr.strength * 0.26 +
        (attr.catching || 70) * 0.28 +
        attr.speed * 0.20 +
        (attr.runBlock || 70) * 0.18 +
        (attr.routeRunning || 70) * 0.08 +
        stamBonus
      ));
    case 'OL':
    case 'LT':
    case 'LG':
    case 'C':
    case 'RG':
    case 'RT':
      return Math.min(99, Math.round(
        (attr.passBlock || 70) * 0.38 +
        (attr.runBlock || 70) * 0.38 +
        attr.strength * 0.18 +
        attr.awareness * 0.06 +
        stamBonus
      ));
    case 'DE':
    case 'DT':
      return Math.min(99, Math.round(
        (attr.passRush || 70) * 0.38 +
        (attr.runDefense || 70) * 0.30 +
        attr.strength * 0.20 +
        (attr.tackling || 70) * 0.12 +
        stamBonus
      ));
    case 'LB':
      return Math.min(99, Math.round(
        (attr.tackling || 70) * 0.34 +
        attr.speed * 0.24 +
        (attr.coverage || 70) * 0.18 +
        (attr.runDefense || 72) * 0.12 +
        attr.awareness * 0.12 +
        stamBonus
      ));
    case 'CB':
    case 'S':
      return Math.min(99, Math.round(
        (attr.coverage || 70) * 0.36 +
        attr.speed * 0.30 +
        attr.agility * 0.14 +
        (attr.tackling || 70) * 0.12 +
        (attr.jumping || 75) * 0.08 +
        stamBonus
      ));
    case 'K':
    case 'P':
      return Math.min(99, Math.round(
        (attr.kickPower || 75) * 0.50 +
        (attr.kickAccuracy || 75) * 0.50
      ));
    default:
      return 70;
  }
}

export function calculateQbMaxThrowYards(throwPower: number, stamina = 100): number {
  const safePower = Math.max(45, Math.min(99, throwPower || 75));
  const safeStamina = Math.max(40, Math.min(100, stamina ?? 100));
  const baseYards = 24 + Math.max(0, safePower - 48) * 0.68;
  const staminaFactor = 0.84 + (safeStamina / 100) * 0.16;
  return Math.round(baseYards * staminaFactor);
}

export function generatePlayer(
  pos: Position,
  targetRating: number,
  customLastName?: string,
  overrides?: {
    firstName?: string;
    number?: number;
    skinTone?: number;
    age?: number;
    isBenched?: boolean;
    attributeOverrides?: Partial<PlayerAttributes>;
  }
): Player {
  const { firstName: randFirst, lastName: randomLast } = getRandomName();
  const firstName = overrides?.firstName || randFirst;
  const lastName = customLastName || randomLast;
  const age = overrides?.age ?? (21 + Math.floor(Math.random() * 11));
  const exp = Math.max(0, age - 22);

  const clamp = (val: number) => Math.min(99, Math.max(45, Math.round(val)));
  const rand = (base: number, spread = 12) =>
    clamp(base + (Math.random() * spread * 2 - spread));

  const attr: PlayerAttributes = {
    speed: rand(targetRating),
    strength: rand(targetRating),
    agility: rand(targetRating),
    awareness: rand(targetRating),
    stamina: rand(targetRating + 4, 8),
  };

  let bodyType: Player['bodyType'] = 'BALANCED';
  let height = "6'1\"";
  let weight = 220;

  if (pos === 'QB') {
    bodyType = 'BALANCED';
    height = `6'${1 + Math.floor(Math.random() * 4)}"`;
    weight = 215 + Math.floor(Math.random() * 20);
    attr.throwPower = rand(targetRating + 2);
    attr.throwAccuracy = rand(targetRating);
    attr.vision = rand(targetRating);
    attr.mobility = rand(targetRating - 5);
    attr.carrying = rand(targetRating - 8);
    attr.jumping = rand(targetRating - 8);
  } else if (pos === 'RB') {
    bodyType = Math.random() > 0.5 ? 'POWER_BUILD' : 'AGILE';
    height = `5'${9 + Math.floor(Math.random() * 3)}"`;
    weight = 205 + Math.floor(Math.random() * 25);
    attr.speed = rand(targetRating + 7, 8);
    attr.carrying = rand(targetRating + 2);
    attr.agility = rand(targetRating + 5, 9);
    attr.vision = rand(targetRating);
    attr.catching = rand(targetRating - 4);
    attr.routeRunning = rand(targetRating - 5);
    attr.jumping = rand(targetRating - 2);
    attr.passBlock = rand(targetRating - 10);
  } else if (pos === 'WR') {
    bodyType = Math.random() > 0.5 ? 'TALL_LEAN' : 'AGILE';
    height = `6'${0 + Math.floor(Math.random() * 5)}"`;
    weight = 185 + Math.floor(Math.random() * 25);
    attr.speed = rand(targetRating + 4);
    attr.catching = rand(targetRating + 2);
    attr.routeRunning = rand(targetRating + 1);
    attr.jumping = rand(targetRating + 2);
    attr.carrying = rand(targetRating - 4);
  } else if (pos === 'TE') {
    bodyType = 'POWER_BUILD';
    height = `6'${4 + Math.floor(Math.random() * 3)}"`;
    weight = 245 + Math.floor(Math.random() * 20);
    attr.catching = rand(targetRating);
    attr.routeRunning = rand(targetRating - 2);
    attr.runBlock = rand(targetRating);
    attr.passBlock = rand(targetRating - 4);
    attr.strength = rand(targetRating + 3);
    attr.jumping = rand(targetRating);
    attr.carrying = rand(targetRating - 2);
  } else if (['OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(pos)) {
    bodyType = 'HEAVY_LINEMAN';
    height = `6'${3 + Math.floor(Math.random() * 5)}"`;
    weight = 310 + Math.floor(Math.random() * 30);
    attr.passBlock = rand(targetRating);
    attr.runBlock = rand(targetRating);
    attr.strength = rand(targetRating + 5);
    attr.speed = rand(targetRating - 20);
  } else if (pos === 'DE' || pos === 'DT') {
    bodyType = pos === 'DT' ? 'HEAVY_LINEMAN' : 'POWER_BUILD';
    height = `6'${2 + Math.floor(Math.random() * 4)}"`;
    weight = 275 + Math.floor(Math.random() * 45);
    attr.passRush = rand(targetRating + 2);
    attr.runDefense = rand(targetRating);
    attr.tackling = rand(targetRating);
    attr.strength = rand(targetRating + 4);
    attr.jumping = rand(targetRating - 4);
  } else if (pos === 'LB') {
    bodyType = 'BALANCED';
    height = `6'${0 + Math.floor(Math.random() * 4)}"`;
    weight = 230 + Math.floor(Math.random() * 25);
    attr.tackling = rand(targetRating + 2);
    attr.coverage = rand(targetRating - 1);
    attr.passRush = rand(targetRating - 2);
    attr.runDefense = rand(targetRating + 1);
    attr.speed = rand(targetRating + 1);
    attr.jumping = rand(targetRating);
    attr.catching = rand(targetRating - 8);
  } else if (pos === 'CB' || pos === 'S') {
    bodyType = 'AGILE';
    height = `5'${10 + Math.floor(Math.random() * 4)}"`;
    weight = 190 + Math.floor(Math.random() * 20);
    attr.coverage = rand(targetRating + 3);
    attr.speed = rand(targetRating + 5);
    attr.agility = rand(targetRating + 2);
    attr.tackling = rand(targetRating - 2);
    attr.jumping = rand(targetRating + 2);
    attr.catching = rand(targetRating - 3);
    if (pos === 'S') {
      attr.runDefense = rand(targetRating - 2);
    }
  } else if (pos === 'K' || pos === 'P') {
    bodyType = 'BALANCED';
    height = `6'${0 + Math.floor(Math.random() * 3)}"`;
    weight = 190 + Math.floor(Math.random() * 15);
    attr.kickPower = rand(targetRating + 2);
    attr.kickAccuracy = rand(targetRating);
  }

  const isPuka = firstName.toLowerCase() === 'puka' && (lastName.toLowerCase() === 'nacua' || lastName.toLowerCase() === 'nakua');
  if (isPuka) {
    attr.speed = 99;
    attr.catching = 99;
    attr.routeRunning = 99;
    attr.agility = 99;
    attr.jumping = 99;
    attr.awareness = 99;
    attr.stamina = 99;
    attr.strength = 95;
    attr.carrying = 98;
  }

  if (overrides?.attributeOverrides) {
    Object.assign(attr, overrides.attributeOverrides);
  }

  const overall = isPuka ? 99 : calculateOverall(pos, attr);
  const potential = isPuka ? 99 : Math.min(99, Math.max(overall, overall + Math.floor(Math.random() * Math.max(2, 35 - age))));

  let personalityPool: Player['personality'][];
  if (exp === 0) {
    personalityPool = ['Ambitious Rookie', 'Competitive', 'Team Player', 'Quiet Professional'];
  } else if (exp >= 5) {
    personalityPool = ['Veteran Leader', 'Natural Leader', 'Competitive', 'Team Player', 'Quiet Professional'];
  } else {
    personalityPool = ['Natural Leader', 'Competitive', 'Team Player', 'Quiet Professional', 'Inconsistent Performer'];
  }

  const isJoshAllen = firstName.toLowerCase() === 'josh' && lastName.toLowerCase() === 'allen';
  const chosenPersonality = isJoshAllen
    ? 'Veteran Leader'
    : isPuka
      ? 'Competitive'
      : personalityPool[Math.floor(Math.random() * personalityPool.length)];

  return {
    id: `p-${Math.random().toString(36).substring(2, 9)}`,
    firstName,
    lastName,
    position: pos,
    age,
    height,
    weight,
    bodyType,
    experience: exp,
    number: overrides?.number ?? (Math.floor(Math.random() * 98) + 1),
    overall,
    potential,
    contractYears: Math.floor(Math.random() * 3) + 1,
    contractSalary: +(Math.max(1.0, (overall - 55) * 0.45).toFixed(1)),
    morale: 80 + Math.floor(Math.random() * 15),
    personality: chosenPersonality,
    upgradesUsed: 0,
    maxUpgrades: 5,
    isBenched: overrides?.isBenched ?? false,
    equipment: {
      helmetStripe: Math.random() > 0.4,
      visor: Math.random() > 0.65,
      gloves: Math.random() > 0.3,
      armSleeves: Math.random() > 0.5,
      socksStyle: Math.random() > 0.5 ? 'HIGH' : 'LOW',
      cleatColor: Math.random() > 0.5 ? '#ffffff' : '#000000'
    },
    portrait: {
      skinTone: overrides?.skinTone ?? Math.floor(Math.random() * 5),
      hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
      hairStyle: Math.floor(Math.random() * 6),
      facialHair: Math.floor(Math.random() * 5),
    },
    attributes: attr,
    seasonStats: createEmptyStats(),
    careerStats: createEmptyStats()
  };
}

function balanceRosterSalaries(roster: Player[], maxPayroll = 250): Player[] {
  const total = roster.reduce((sum, p) => sum + (p.contractSalary || 0), 0);
  if (total > maxPayroll && total > 0) {
    const ratio = maxPayroll / total;
    return roster.map(p => ({
      ...p,
      contractSalary: Math.max(1.0, +(p.contractSalary * ratio).toFixed(1))
    }));
  }
  return roster;
}

export function generateTeamRoster(teamId: string, teamTier: number): Player[] {
  const realSeeds: SeedRosterPlayer[] | undefined = NFL_TEAM_ROSTERS[teamId];
  if (realSeeds && realSeeds.length > 0) {
    const rawRoster = realSeeds.map(seed => {
      const isPuka = seed.firstName.toLowerCase() === 'puka' && (seed.lastName.toLowerCase() === 'nacua' || seed.lastName.toLowerCase() === 'nakua');
      const maxCap = isPuka || teamTier >= 94 ? 99 : 95;
      const target = isPuka ? 99 : Math.min(maxCap, Math.max(60, teamTier + (seed.ratingOffset ?? 0)));
      return generatePlayer(seed.position, target, seed.lastName, {
        firstName: seed.firstName,
        number: seed.number,
        skinTone: seed.skinTone,
        age: seed.age,
        isBenched: seed.isBenched,
        attributeOverrides: isPuka ? {
          speed: 99,
          catching: 99,
          routeRunning: 99,
          agility: 99,
          jumping: 99,
          awareness: 99,
          stamina: 99,
          strength: 95,
          carrying: 98,
          ...seed.attributeOverrides
        } : seed.attributeOverrides
      });
    });
    return balanceRosterSalaries(rawRoster, 265);
  }
  return balanceRosterSalaries(generateStandardRoster(teamTier), 265);
}

export function generateStandardRoster(teamTier: number): Player[] {
  // Complete 18-player starting unit including all 5 OL positions
  const variance = () => teamTier + (Math.random() * 10 - 5);
  
  return [
    generatePlayer('QB', variance() + 2),
    generatePlayer('RB', variance()),
    generatePlayer('WR', variance() + 1),
    generatePlayer('WR', variance() - 2),
    generatePlayer('TE', variance() - 1),
    // 5 Offensive Linemen
    generatePlayer('LT', variance() + 1),
    generatePlayer('LG', variance()),
    generatePlayer('C', variance() + 2),
    generatePlayer('RG', variance()),
    generatePlayer('RT', variance() - 1),
    // Defensive Front
    generatePlayer('DE', variance() + 1),
    generatePlayer('DT', variance()),
    generatePlayer('DE', variance()),
    generatePlayer('LB', variance() + 1),
    generatePlayer('LB', variance() - 2),
    // Defensive Secondary
    generatePlayer('CB', variance() + 2),
    generatePlayer('CB', variance()),
    generatePlayer('S', variance()),
    // Special Teams
    generatePlayer('K', variance() - 1),
    generatePlayer('P', variance() - 1)
  ];
}

interface SeedTeamConfig {
  id: string;
  city: string;
  name: string;
  abbreviation: string;
  conference: 'AFC' | 'NFC';
  division: 'EAST' | 'NORTH' | 'SOUTH' | 'WEST';
  stadiumName: string;
  colors: Team['colors'];
  logoIcon: string;
  fanApproval: number;
  budget: number;
  tier: number;
  hcName: string;
  hcPerk: string;
  ocName: string;
  dcName: string;
  stName: string;
  stadiumType?: Team['stadiumType'];
}

const NFL_TEAM_CONFIGS: SeedTeamConfig[] = [
  // ================= AFC EAST =================
  {
    id: 'buf', city: 'Buffalo', name: 'Bills', abbreviation: 'BUF', conference: 'AFC', division: 'EAST',
    stadiumName: 'Highmark Stadium',
    colors: { primary: '#00338D', secondary: '#C60C30', accent: '#FFFFFF', helmet: '#FFFFFF', jersey: '#00338D', pants: '#FFFFFF', socks: '#00338D', text: '#FFFFFF' },
    logoIcon: 'bull', fanApproval: 91, budget: 52, tier: 85,
    hcName: 'Joe Brady', hcPerk: 'Snow Grit: +3 Weather Awareness', ocName: 'Ronald Curry', dcName: 'Bobby Babich', stName: 'Matthew Smiley',
    stadiumType: 'SNOW_COLISEUM'
  },
  {
    id: 'mia', city: 'Miami', name: 'Dolphins', abbreviation: 'MIA', conference: 'AFC', division: 'EAST',
    stadiumName: 'Hard Rock Stadium',
    colors: { primary: '#008E97', secondary: '#FC4C02', accent: '#FFFFFF', helmet: '#FFFFFF', jersey: '#008E97', pants: '#FFFFFF', socks: '#008E97', text: '#FFFFFF' },
    logoIcon: 'anchor', fanApproval: 84, budget: 50, tier: 76,
    hcName: 'Jeff Hafley', hcPerk: 'Speed Kills: +4 WR/RB Speed', ocName: 'Frank Smith', dcName: 'Anthony Weaver', stName: 'Danny Crossman',
    stadiumType: 'CHAMPIONSHIP_COLISEUM'
  },
  {
    id: 'ne', city: 'New England', name: 'Patriots', abbreviation: 'NE', conference: 'AFC', division: 'EAST',
    stadiumName: 'Gillette Stadium',
    colors: { primary: '#002244', secondary: '#C60C30', accent: '#B0B7BC', helmet: '#B0B7BC', jersey: '#002244', pants: '#B0B7BC', socks: '#002244', text: '#FFFFFF' },
    logoIcon: 'star', fanApproval: 82, budget: 48, tier: 79,
    hcName: 'Mike Vrabel', hcPerk: 'Foxborough Grit: +3 Tackling', ocName: 'Josh McDaniels', dcName: 'Terrell Williams', stName: 'Jeremy Springer',
    stadiumType: 'SNOW_COLISEUM'
  },
  {
    id: 'nyj', city: 'New York', name: 'Jets', abbreviation: 'NYJ', conference: 'AFC', division: 'EAST',
    stadiumName: 'MetLife Stadium',
    colors: { primary: '#125740', secondary: '#FFFFFF', accent: '#000000', helmet: '#125740', jersey: '#125740', pants: '#FFFFFF', socks: '#125740', text: '#FFFFFF' },
    logoIcon: 'lightning', fanApproval: 76, budget: 44, tier: 75,
    hcName: 'Aaron Glenn', hcPerk: 'Lockdown Defense: +3 Coverage', ocName: 'Tanner Engstrand', dcName: 'Steve Wilks', stName: 'Chris Banjo'
  },

  // ================= AFC NORTH =================
  {
    id: 'bal', city: 'Baltimore', name: 'Ravens', abbreviation: 'BAL', conference: 'AFC', division: 'NORTH',
    stadiumName: 'M&T Bank Stadium',
    colors: { primary: '#241773', secondary: '#9E7C0C', accent: '#000000', helmet: '#000000', jersey: '#241773', pants: '#FFFFFF', socks: '#241773', text: '#FFFFFF' },
    logoIcon: 'eagle', fanApproval: 92, budget: 54, tier: 84,
    hcName: 'Jesse Minter', hcPerk: 'Physical Dominance: +3 Strength All', ocName: 'Tee Martin', dcName: 'Zach Orr', stName: 'Chris Horton',
    stadiumType: 'CHAMPIONSHIP_COLISEUM'
  },
  {
    id: 'cin', city: 'Cincinnati', name: 'Bengals', abbreviation: 'CIN', conference: 'AFC', division: 'NORTH',
    stadiumName: 'Paycor Stadium',
    colors: { primary: '#FB4F14', secondary: '#000000', accent: '#FFFFFF', helmet: '#FB4F14', jersey: '#000000', pants: '#FFFFFF', socks: '#FB4F14', text: '#FFFFFF' },
    logoIcon: 'tiger', fanApproval: 86, budget: 49, tier: 82,
    hcName: 'Zac Taylor', hcPerk: 'Gunslinger Offense: +4 Deep Passing', ocName: 'Dan Pitcher', dcName: 'Al Golden', stName: 'Darrin Simmons'
  },
  {
    id: 'cle', city: 'Cleveland', name: 'Browns', abbreviation: 'CLE', conference: 'AFC', division: 'NORTH',
    stadiumName: 'Huntington Bank Field',
    colors: { primary: '#311D00', secondary: '#FF3C00', accent: '#FFFFFF', helmet: '#FF3C00', jersey: '#311D00', pants: '#FFFFFF', socks: '#311D00', text: '#FFFFFF' },
    logoIcon: 'shield', fanApproval: 77, budget: 43, tier: 75,
    hcName: 'Todd Monken', hcPerk: 'Outside Zone: +3 RB Cutback', ocName: 'Tommy Rees', dcName: 'Jim Schwartz', stName: 'Bubba Ventrone'
  },
  {
    id: 'pit', city: 'Pittsburgh', name: 'Steelers', abbreviation: 'PIT', conference: 'AFC', division: 'NORTH',
    stadiumName: 'Acrisure Stadium',
    colors: { primary: '#101820', secondary: '#FFB612', accent: '#FFFFFF', helmet: '#101820', jersey: '#101820', pants: '#FFB612', socks: '#101820', text: '#FFB612' },
    logoIcon: 'hammer', fanApproval: 90, budget: 50, tier: 79,
    hcName: 'Mike McCarthy', hcPerk: 'Steel Curtain: +4 Team Morale', ocName: 'Arthur Smith', dcName: 'Teryl Austin', stName: 'Danny Smith'
  },

  // ================= AFC SOUTH =================
  {
    id: 'hou', city: 'Houston', name: 'Texans', abbreviation: 'HOU', conference: 'AFC', division: 'SOUTH',
    stadiumName: 'NRG Stadium',
    colors: { primary: '#03202F', secondary: '#A71930', accent: '#FFFFFF', helmet: '#03202F', jersey: '#03202F', pants: '#FFFFFF', socks: '#03202F', text: '#FFFFFF' },
    logoIcon: 'bull', fanApproval: 87, budget: 51, tier: 79,
    hcName: 'DeMeco Ryans', hcPerk: 'Swarm Defense: +4 Tackling', ocName: 'Nick Caley', dcName: 'Matt Burke', stName: 'Frank Ross',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'ind', city: 'Indianapolis', name: 'Colts', abbreviation: 'IND', conference: 'AFC', division: 'SOUTH',
    stadiumName: 'Lucas Oil Stadium',
    colors: { primary: '#002C5F', secondary: '#A2AAAD', accent: '#FFFFFF', helmet: '#FFFFFF', jersey: '#002C5F', pants: '#FFFFFF', socks: '#002C5F', text: '#FFFFFF' },
    logoIcon: 'shield', fanApproval: 80, budget: 46, tier: 78,
    hcName: 'Shane Steichen', hcPerk: 'Dual Threat: +4 QB Mobility', ocName: 'Jim Bob Cooter', dcName: 'Lou Anarumo', stName: 'Brian Mason',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'jax', city: 'Jacksonville', name: 'Jaguars', abbreviation: 'JAX', conference: 'AFC', division: 'SOUTH',
    stadiumName: 'EverBank Stadium',
    colors: { primary: '#006778', secondary: '#D7A22A', accent: '#101820', helmet: '#101820', jersey: '#006778', pants: '#FFFFFF', socks: '#006778', text: '#FFFFFF' },
    logoIcon: 'tiger', fanApproval: 76, budget: 44, tier: 79,
    hcName: 'Liam Coen', hcPerk: 'Air Spread: +3 WR Separation', ocName: 'Grant Udinski', dcName: 'Anthony Campanile', stName: 'Heath Farwell'
  },
  {
    id: 'ten', city: 'Tennessee', name: 'Titans', abbreviation: 'TEN', conference: 'AFC', division: 'SOUTH',
    stadiumName: 'Nissan Stadium',
    colors: { primary: '#0C2340', secondary: '#4B92DB', accent: '#C8102E', helmet: '#0C2340', jersey: '#4B92DB', pants: '#FFFFFF', socks: '#0C2340', text: '#FFFFFF' },
    logoIcon: 'sword', fanApproval: 74, budget: 42, tier: 73,
    hcName: 'Robert Saleh', hcPerk: 'Pass Pro: +3 OL Pass Block', ocName: 'Nick Holz', dcName: 'Dennard Wilson', stName: 'John Fassel'
  },

  // ================= AFC WEST =================
  {
    id: 'den', city: 'Denver', name: 'Broncos', abbreviation: 'DEN', conference: 'AFC', division: 'WEST',
    stadiumName: 'Empower Field at Mile High',
    colors: { primary: '#FB4F14', secondary: '#002244', accent: '#FFFFFF', helmet: '#002244', jersey: '#FB4F14', pants: '#FFFFFF', socks: '#FB4F14', text: '#FFFFFF' },
    logoIcon: 'flame', fanApproval: 84, budget: 48, tier: 80,
    hcName: 'Sean Payton', hcPerk: 'Discipline: -2 Turnovers', ocName: 'Joe Lombardi', dcName: 'Vance Joseph', stName: 'Darren Rizzi'
  },
  {
    id: 'kc', city: 'Kansas City', name: 'Chiefs', abbreviation: 'KC', conference: 'AFC', division: 'WEST',
    stadiumName: 'GEHA Field at Arrowhead',
    colors: { primary: '#E31837', secondary: '#FFB81C', accent: '#FFFFFF', helmet: '#E31837', jersey: '#E31837', pants: '#FFFFFF', socks: '#E31837', text: '#FFFFFF' },
    logoIcon: 'crown', fanApproval: 92, budget: 55, tier: 83,
    hcName: 'Andy Reid', hcPerk: 'Tactical Edge: +3 4th Quarter Offense', ocName: 'Matt Nagy', dcName: 'Steve Spagnuolo', stName: 'Dave Toub',
    stadiumType: 'CHAMPIONSHIP_COLISEUM'
  },
  {
    id: 'lv', city: 'Las Vegas', name: 'Raiders', abbreviation: 'LV', conference: 'AFC', division: 'WEST',
    stadiumName: 'Allegiant Stadium',
    colors: { primary: '#000000', secondary: '#A5ACAF', accent: '#FFFFFF', helmet: '#A5ACAF', jersey: '#000000', pants: '#A5ACAF', socks: '#000000', text: '#FFFFFF' },
    logoIcon: 'sword', fanApproval: 81, budget: 50, tier: 74,
    hcName: 'Klint Kubiak', hcPerk: 'Win Forever: +4 Team Stamina', ocName: 'Chip Kelly', dcName: 'Patrick Graham', stName: 'Tom McMahon',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'lac', city: 'Los Angeles', name: 'Chargers', abbreviation: 'LAC', conference: 'AFC', division: 'WEST',
    stadiumName: 'SoFi Stadium',
    colors: { primary: '#0080C6', secondary: '#FFC20E', accent: '#FFFFFF', helmet: '#FFFFFF', jersey: '#0080C6', pants: '#FFFFFF', socks: '#0080C6', text: '#FFFFFF' },
    logoIcon: 'lightning', fanApproval: 83, budget: 52, tier: 80,
    hcName: 'Jim Harbaugh', hcPerk: 'Trench Power: +4 Run Blocking', ocName: 'Greg Roman', dcName: 'Steve Clinkscale', stName: 'Ryan Ficken',
    stadiumType: 'MODERN_DOME'
  },

  // ================= NFC EAST =================
  {
    id: 'dal', city: 'Dallas', name: 'Cowboys', abbreviation: 'DAL', conference: 'NFC', division: 'EAST',
    stadiumName: 'AT&T Stadium',
    colors: { primary: '#041E42', secondary: '#869397', accent: '#FFFFFF', helmet: '#869397', jersey: '#041E42', pants: '#869397', socks: '#041E42', text: '#FFFFFF' },
    logoIcon: 'star', fanApproval: 86, budget: 60, tier: 79,
    hcName: 'Brian Schottenheimer', hcPerk: 'Big Stage: +3 Prime Time Morale', ocName: 'Klayton Adams', dcName: 'Matt Eberflus', stName: 'Nick Sorensen',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'nyg', city: 'New York', name: 'Giants', abbreviation: 'NYG', conference: 'NFC', division: 'EAST',
    stadiumName: 'MetLife Stadium',
    colors: { primary: '#0B2265', secondary: '#A71930', accent: '#FFFFFF', helmet: '#0B2265', jersey: '#0B2265', pants: '#B0B7BC', socks: '#0B2265', text: '#FFFFFF' },
    logoIcon: 'shield', fanApproval: 76, budget: 45, tier: 76,
    hcName: 'John Harbaugh', hcPerk: 'Playbook Spark: +3 QB Accuracy', ocName: 'Mike Kafka', dcName: 'Shane Bowen', stName: 'Michael Ghobrial'
  },
  {
    id: 'phi', city: 'Philadelphia', name: 'Eagles', abbreviation: 'PHI', conference: 'NFC', division: 'EAST',
    stadiumName: 'Lincoln Financial Field',
    colors: { primary: '#004C54', secondary: '#A5ACAF', accent: '#000000', helmet: '#004C54', jersey: '#004C54', pants: '#FFFFFF', socks: '#004C54', text: '#FFFFFF' },
    logoIcon: 'eagle', fanApproval: 93, budget: 56, tier: 84,
    hcName: 'Nick Sirianni', hcPerk: 'Brotherly Shove: +5 Power Run', ocName: 'Kevin Patullo', dcName: 'Vic Fangio', stName: 'Michael Clay',
    stadiumType: 'CHAMPIONSHIP_COLISEUM'
  },
  {
    id: 'was', city: 'Washington', name: 'Commanders', abbreviation: 'WAS', conference: 'NFC', division: 'EAST',
    stadiumName: 'Northwest Stadium',
    colors: { primary: '#5A1414', secondary: '#FFB612', accent: '#FFFFFF', helmet: '#5A1414', jersey: '#5A1414', pants: '#FFB612', socks: '#5A1414', text: '#FFB612' },
    logoIcon: 'crown', fanApproval: 87, budget: 50, tier: 80,
    hcName: 'Dan Quinn', hcPerk: 'Fast & Physical: +3 Team Speed', ocName: 'Kliff Kingsbury', dcName: 'Joe Whitt Jr', stName: 'Larry Izzo'
  },

  // ================= NFC NORTH =================
  {
    id: 'chi', city: 'Chicago', name: 'Bears', abbreviation: 'CHI', conference: 'NFC', division: 'NORTH',
    stadiumName: 'Soldier Field',
    colors: { primary: '#0B162A', secondary: '#C83803', accent: '#FFFFFF', helmet: '#0B162A', jersey: '#0B162A', pants: '#FFFFFF', socks: '#0B162A', text: '#FFFFFF' },
    logoIcon: 'bear', fanApproval: 82, budget: 47, tier: 79,
    hcName: 'Ben Johnson', hcPerk: 'Creative Playcalling: +4 Big Plays', ocName: 'Declan Doyle', dcName: 'Dennis Allen', stName: 'Richard Hightower',
    stadiumType: 'SNOW_COLISEUM'
  },
  {
    id: 'det', city: 'Detroit', name: 'Lions', abbreviation: 'DET', conference: 'NFC', division: 'NORTH',
    stadiumName: 'Ford Field',
    colors: { primary: '#0076B6', secondary: '#B0B7BC', accent: '#000000', helmet: '#B0B7BC', jersey: '#0076B6', pants: '#B0B7BC', socks: '#0076B6', text: '#FFFFFF' },
    logoIcon: 'shield', fanApproval: 92, budget: 55, tier: 83,
    hcName: 'Dan Campbell', hcPerk: 'Motor City Grit: +4 4th Down Success', ocName: 'John Morton', dcName: 'Kelvin Sheppard', stName: 'Dave Fipp',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'gb', city: 'Green Bay', name: 'Packers', abbreviation: 'GB', conference: 'NFC', division: 'NORTH',
    stadiumName: 'Lambeau Field',
    colors: { primary: '#203731', secondary: '#FFB612', accent: '#FFFFFF', helmet: '#FFB612', jersey: '#203731', pants: '#FFB612', socks: '#203731', text: '#FFFFFF' },
    logoIcon: 'hammer', fanApproval: 94, budget: 50, tier: 81,
    hcName: 'Matt LaFleur', hcPerk: 'Rhythm Passing: +3 Route Running', ocName: 'Adam Stenavich', dcName: 'Derrick Ansley', stName: 'Rich Bisaccia',
    stadiumType: 'SNOW_COLISEUM'
  },
  {
    id: 'min', city: 'Minnesota', name: 'Vikings', abbreviation: 'MIN', conference: 'NFC', division: 'NORTH',
    stadiumName: 'U.S. Bank Stadium',
    colors: { primary: '#4F2683', secondary: '#FFC62F', accent: '#FFFFFF', helmet: '#4F2683', jersey: '#4F2683', pants: '#FFFFFF', socks: '#4F2683', text: '#FFFFFF' },
    logoIcon: 'sword', fanApproval: 85, budget: 48, tier: 80,
    hcName: 'Kevin O\'Connell', hcPerk: 'Passing Scheme: +4 QB Accuracy', ocName: 'Wes Phillips', dcName: 'Brian Flores', stName: 'Matt Daniels',
    stadiumType: 'MODERN_DOME'
  },

  // ================= NFC SOUTH =================
  {
    id: 'atl', city: 'Atlanta', name: 'Falcons', abbreviation: 'ATL', conference: 'NFC', division: 'SOUTH',
    stadiumName: 'Mercedes-Benz Stadium',
    colors: { primary: '#A71930', secondary: '#000000', accent: '#A5ACAF', helmet: '#000000', jersey: '#A71930', pants: '#FFFFFF', socks: '#A71930', text: '#FFFFFF' },
    logoIcon: 'eagle', fanApproval: 79, budget: 46, tier: 76,
    hcName: 'Kevin Stefanski', hcPerk: 'Team Chemistry: +3 Morale', ocName: 'Zac Robinson', dcName: 'Jeff Ulbrich', stName: 'Marquice Williams',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'car', city: 'Carolina', name: 'Panthers', abbreviation: 'CAR', conference: 'NFC', division: 'SOUTH',
    stadiumName: 'Bank of America Stadium',
    colors: { primary: '#0085CA', secondary: '#101820', accent: '#BFC0BF', helmet: '#BFC0BF', jersey: '#0085CA', pants: '#BFC0BF', socks: '#0085CA', text: '#FFFFFF' },
    logoIcon: 'tiger', fanApproval: 72, budget: 40, tier: 76,
    hcName: 'Dave Canales', hcPerk: 'QB Whisperer: +3 QB Development', ocName: 'Brad Idzik', dcName: 'Ejiro Evero', stName: 'Tracy Smith'
  },
  {
    id: 'no', city: 'New Orleans', name: 'Saints', abbreviation: 'NO', conference: 'NFC', division: 'SOUTH',
    stadiumName: 'Caesars Superdome',
    colors: { primary: '#D3BC8D', secondary: '#101820', accent: '#FFFFFF', helmet: '#D3BC8D', jersey: '#101820', pants: '#D3BC8D', socks: '#101820', text: '#FFFFFF' },
    logoIcon: 'crown', fanApproval: 80, budget: 43, tier: 75,
    hcName: 'Kellen Moore', hcPerk: 'Redzone Attack: +4 Passing Efficiency', ocName: 'Doug Nussmeier', dcName: 'Brandon Staley', stName: 'Phil Galiano',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'tb', city: 'Tampa Bay', name: 'Buccaneers', abbreviation: 'TB', conference: 'NFC', division: 'SOUTH',
    stadiumName: 'Raymond James Stadium',
    colors: { primary: '#D50A0A', secondary: '#34302B', accent: '#FF7900', helmet: '#34302B', jersey: '#D50A0A', pants: '#34302B', socks: '#D50A0A', text: '#FFFFFF' },
    logoIcon: 'sword', fanApproval: 85, budget: 48, tier: 79,
    hcName: 'Todd Bowles', hcPerk: 'Safety Blitz: +4 Blitz Pressure', ocName: 'Josh Grizzard', dcName: 'Larry Foote', stName: 'Keith Armstrong'
  },

  // ================= NFC WEST =================
  {
    id: 'ari', city: 'Arizona', name: 'Cardinals', abbreviation: 'ARI', conference: 'NFC', division: 'WEST',
    stadiumName: 'State Farm Stadium',
    colors: { primary: '#97233F', secondary: '#000000', accent: '#FFB612', helmet: '#FFFFFF', jersey: '#97233F', pants: '#FFFFFF', socks: '#97233F', text: '#FFFFFF' },
    logoIcon: 'flame', fanApproval: 78, budget: 45, tier: 74,
    hcName: 'Mike LaFleur', hcPerk: 'Rally Defense: +3 Coverage IQ', ocName: 'Drew Petzing', dcName: 'Nick Rallis', stName: 'Jeff Rodgers',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'la', city: 'Los Angeles', name: 'Rams', abbreviation: 'LA', conference: 'NFC', division: 'WEST',
    stadiumName: 'SoFi Stadium',
    colors: { primary: '#003594', secondary: '#FFA300', accent: '#FFFFFF', helmet: '#003594', jersey: '#003594', pants: '#FFA300', socks: '#003594', text: '#FFFFFF' },
    logoIcon: 'ram', fanApproval: 90, budget: 54, tier: 83,
    hcName: 'Sean McVay', hcPerk: 'Play-Action Genius: +4 Passing & Big Plays', ocName: 'Nate Scheelhaase', dcName: 'Chris Shula', stName: 'Chase Blackburn',
    stadiumType: 'MODERN_DOME'
  },
  {
    id: 'sf', city: 'San Francisco', name: '49ers', abbreviation: 'SF', conference: 'NFC', division: 'WEST',
    stadiumName: 'Levi\'s Stadium',
    colors: { primary: '#AA0000', secondary: '#B3995D', accent: '#FFFFFF', helmet: '#B3995D', jersey: '#AA0000', pants: '#B3995D', socks: '#AA0000', text: '#FFFFFF' },
    logoIcon: 'shield', fanApproval: 92, budget: 56, tier: 83,
    hcName: 'Kyle Shanahan', hcPerk: 'Offensive Genius: +5 YAC Bonus', ocName: 'Klay Kubiak', dcName: 'Gus Bradley', stName: 'Brant Boyer',
    stadiumType: 'CHAMPIONSHIP_COLISEUM'
  },
  {
    id: 'sea', city: 'Seattle', name: 'Seahawks', abbreviation: 'SEA', conference: 'NFC', division: 'WEST',
    stadiumName: 'Lumen Field',
    colors: { primary: '#002244', secondary: '#69BE28', accent: '#A5ACAF', helmet: '#002244', jersey: '#002244', pants: '#002244', socks: '#69BE28', text: '#FFFFFF' },
    logoIcon: 'anchor', fanApproval: 87, budget: 49, tier: 81,
    hcName: 'Mike Macdonald', hcPerk: '12th Man Roar: +4 Home Edge', ocName: 'Brian Fleury', dcName: 'Aden Durde', stName: 'Jay Harbaugh'
  }
];

function buildInitialDraftPicks(teamId: string): Team['draftPicks'] {
  // Real 2026 traded 2027 & 2028 draft pick ownership (from 2026 NFL transactions):
  // 2027 transfers:
  //   HOU 2027 R7 -> DET (trade 2042)
  //   LA  2027 R3 -> KC  (trade 2043)
  //   CHI 2027 R5 -> NE  (trade 2045)
  //   DAL 2027 R4 -> GB  (trade 2049)
  //   KC  2027 R6 -> NYJ (trade 2056)
  //   PHI 2027 R7 -> CAR (trade 2058)
  //   NE  2027 R7 -> HOU; HOU 2027 R6 -> NE (trade 2060)
  //   PHI 2027 R6 -> GB  (trade 2061)
  // 2028 transfers:
  //   NO  2028 R7 -> HOU; HOU 2028 R6 -> NO (trade 2054)
  const ownerOverride2027: Record<string, string> = {
    'hou-7': 'det',
    'la-3': 'kc',
    'chi-5': 'ne',
    'dal-4': 'gb',
    'kc-6': 'nyj',
    'phi-7': 'car',
    'ne-7': 'hou',
    'hou-6': 'ne',
    'phi-6': 'gb',
  };
  const ownerOverride2028: Record<string, string> = {
    'no-7': 'hou',
    'hou-6': 'no',
  };

  const picks: Team['draftPicks'] = [];
  for (const orig of NFL_TEAM_CONFIGS) {
    for (let r = 1; r <= 7; r++) {
      const owner2027 = ownerOverride2027[`${orig.id}-${r}`] || orig.id;
      if (owner2027 === teamId) {
        picks.push({ id: `${orig.id}-2027-r${r}`, round: r, year: 2027, originalTeamId: orig.id });
      }
      const owner2028 = ownerOverride2028[`${orig.id}-${r}`] || orig.id;
      if (owner2028 === teamId) {
        picks.push({ id: `${orig.id}-2028-r${r}`, round: r, year: 2028, originalTeamId: orig.id });
      }
    }
  }
  return picks;
}

export const INITIAL_TEAMS: Team[] = NFL_TEAM_CONFIGS.map((cfg, idx) => ({
  id: cfg.id,
  city: cfg.city,
  name: cfg.name,
  abbreviation: cfg.abbreviation,
  conference: cfg.conference,
  division: cfg.division,
  stadiumName: cfg.stadiumName,
  stadiumType:
    cfg.stadiumType ||
    (idx % 4 === 0 ? 'CHAMPIONSHIP_COLISEUM' : idx % 3 === 0 ? 'SMALL_TOWN' : 'CLASSIC_OUTDOOR'),
  colors: cfg.colors,
  logoIcon: cfg.logoIcon,
  fanApproval: cfg.fanApproval,
  chemistry: 80 + (idx % 16),
  budget: cfg.budget,
  salaryCap: 300,
  facilities: {
    stadium: cfg.tier >= 81 ? 5 : cfg.tier >= 77 ? 4 : 3,
    training: cfg.tier >= 81 ? 5 : cfg.tier >= 77 ? 4 : 3,
    medical: cfg.tier >= 83 ? 5 : cfg.tier >= 79 ? 4 : 3,
    scouting: cfg.tier >= 83 ? 5 : cfg.tier >= 78 ? 4 : 3,
    headquarters: cfg.tier >= 81 ? 5 : 4,
  },
  coaches: [
    { id: `c-${cfg.id}-1`, name: cfg.hcName, role: 'HEAD_COACH', rating: cfg.tier >= 81 ? 5 : cfg.tier >= 76 ? 4 : 3, perk: cfg.hcPerk, salary: cfg.tier >= 81 ? 7.5 : 5.5 },
    { id: `c-${cfg.id}-2`, name: cfg.ocName, role: 'OFFENSIVE_COORD', rating: cfg.tier >= 83 ? 5 : cfg.tier >= 78 ? 4 : 3, perk: 'Scheme Synergy: +3 Passing & Run Timing', salary: 3.4 },
    { id: `c-${cfg.id}-3`, name: cfg.dcName, role: 'DEFENSIVE_COORD', rating: cfg.tier >= 83 ? 5 : cfg.tier >= 78 ? 4 : 3, perk: 'Swarm Coverage: +3 Tackling & Pass Defense', salary: 3.4 },
    { id: `c-${cfg.id}-4`, name: cfg.stName, role: 'SPECIAL_TEAMS', rating: cfg.tier >= 83 ? 5 : 3, perk: 'Precision Kicks: +3 FG & Punt Range', salary: 1.6 }
  ],
  roster: generateTeamRoster(cfg.id, cfg.tier),
  draftPicks: buildInitialDraftPicks(cfg.id)
}));

export function resolveUniformColors(team: Team, variant: 'PRIMARY' | 'AWAY_WHITE' | 'ALTERNATE' | 'COLOR_RUSH'): Team['colors'] {
  const c = team.colors;
  if (variant === 'AWAY_WHITE') {
    return {
      ...c,
      jersey: '#f8fafc',
      pants: c.primary === '#FFFFFF' ? '#0f172a' : c.primary,
      socks: c.primary,
      text: c.primary === '#FFFFFF' ? '#0f172a' : c.primary
    };
  }
  if (variant === 'ALTERNATE') {
    const altJersey = c.secondary && c.secondary !== '#FFFFFF' ? c.secondary : c.accent !== '#FFFFFF' ? c.accent : c.primary;
    return {
      ...c,
      jersey: altJersey,
      pants: c.primary === altJersey ? '#0f172a' : c.primary,
      socks: altJersey,
      helmet: c.primary
    };
  }
  if (variant === 'COLOR_RUSH') {
    return {
      ...c,
      jersey: c.primary,
      pants: c.primary,
      socks: c.secondary || c.accent,
      helmet: c.primary
    };
  }
  return c;
}


