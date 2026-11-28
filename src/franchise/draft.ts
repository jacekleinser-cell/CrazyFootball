import { Position, Player, PlayerAttributes, BodyType, PlayerPersonality, PlayerEquipment, PlayerPortrait } from '../types';
import { getRandomName } from '../data/names';
import { HAIR_COLORS, calculateOverall, createEmptyStats } from '../data/teams';

export interface DraftProspect {
  id: string;
  firstName: string;
  lastName: string;
  college: string;
  position: Position;
  age: number;
  height: string;
  weight: number;
  bodyType: BodyType;
  personality: PlayerPersonality;
  equipment: PlayerEquipment;
  projectedRound: number; // 1 through 7
  scoutGrade: string; // 'A+', 'A', 'B+', 'B', 'C+', 'C'
  isScouted: boolean;
  overall: number; // true rating revealed when scouted
  potential: number;
  attributes: PlayerAttributes;
  portrait: PlayerPortrait;
}

const COLLEGES = [
  'Ohio State', 'Alabama', 'Georgia', 'Michigan', 'Texas', 'LSU', 'USC',
  'Notre Dame', 'Oregon', 'Penn State', 'Clemson', 'Oklahoma', 'Florida',
  'Tennessee', 'Florida State', 'Washington', 'Miami', 'Auburn', 'Wisconsin',
  'Iowa', 'Texas A&M', 'Utah', 'Colorado', 'Ole Miss', 'North Carolina'
];

export function generateDraftClass(season: number): DraftProspect[] {
  const prospects: DraftProspect[] = [];
  const baseDistribution: Position[] = [
    'QB', 'QB', 'QB', 'QB', 'QB', 'QB', 'QB', 'QB',
    'RB', 'RB', 'RB', 'RB', 'RB', 'RB', 'RB', 'RB', 'RB', 'RB',
    'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR', 'WR',
    'TE', 'TE', 'TE', 'TE', 'TE', 'TE', 'TE',
    'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL',
    'DE', 'DE', 'DE', 'DE', 'DE', 'DE', 'DE', 'DE', 'DE', 'DE',
    'DT', 'DT', 'DT', 'DT', 'DT', 'DT', 'DT', 'DT',
    'LB', 'LB', 'LB', 'LB', 'LB', 'LB', 'LB', 'LB', 'LB', 'LB', 'LB',
    'CB', 'CB', 'CB', 'CB', 'CB', 'CB', 'CB', 'CB', 'CB', 'CB', 'CB', 'CB',
    'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S',
    'K', 'K', 'P', 'P'
  ];
  // Deep 7-round class (~250 prospects for 224 draft slots + UDFAs)
  const positions: Position[] = [
    ...baseDistribution,
    ...baseDistribution,
    'QB', 'QB', 'QB', 'RB', 'RB', 'RB', 'WR', 'WR', 'WR', 'WR', 'TE', 'TE',
    'OL', 'OL', 'OL', 'OL', 'DE', 'DE', 'DT', 'DT', 'LB', 'LB', 'LB', 'CB', 'CB', 'CB', 'S', 'S'
  ];

  let idCounter = 1;
  for (let idx = 0; idx < positions.length; idx++) {
    const pos = positions[idx];
    const { firstName, lastName } = getRandomName();
    const college = COLLEGES[Math.floor(Math.random() * COLLEGES.length)];
    const age = 21 + Math.floor(Math.random() * 3);

    // 7-round realistic talent curve (~35 players per round bucket)
    const bucket = Math.min(7, Math.floor((idx / positions.length) * 7) + 1);
    const tierJitter = Math.random();
    let baseRating = 62;
    const round = bucket;
    let scoutGrade = 'C+';

    if (bucket === 1) {
      baseRating = (tierJitter > 0.55 ? 79 : 76) + Math.floor(Math.random() * 6);
      scoutGrade = baseRating >= 81 ? 'A+' : 'A';
    } else if (bucket === 2) {
      baseRating = 72 + Math.floor(Math.random() * 6);
      scoutGrade = baseRating >= 76 ? 'A-' : 'B+';
    } else if (bucket === 3) {
      baseRating = 68 + Math.floor(Math.random() * 6);
      scoutGrade = 'B';
    } else if (bucket === 4) {
      baseRating = 65 + Math.floor(Math.random() * 6);
      scoutGrade = 'B-';
    } else if (bucket === 5) {
      baseRating = 62 + Math.floor(Math.random() * 5);
      scoutGrade = 'C+';
    } else if (bucket === 6) {
      baseRating = 59 + Math.floor(Math.random() * 5);
      scoutGrade = 'C';
    } else {
      baseRating = 56 + Math.floor(Math.random() * 5);
      scoutGrade = 'C-';
    }

    const attr: PlayerAttributes = {
      speed: Math.min(99, Math.max(50, baseRating + Math.floor(Math.random() * 10 - 5))),
      strength: Math.min(99, Math.max(50, baseRating + Math.floor(Math.random() * 10 - 5))),
      agility: Math.min(99, Math.max(50, baseRating + Math.floor(Math.random() * 10 - 5))),
      awareness: Math.min(99, Math.max(45, baseRating - 5 + Math.floor(Math.random() * 10))),
      stamina: Math.min(99, Math.max(60, baseRating + Math.floor(Math.random() * 10))),
    };

    if (pos === 'QB') {
      attr.throwPower = baseRating + Math.floor(Math.random() * 8 - 2);
      attr.throwAccuracy = baseRating + Math.floor(Math.random() * 8 - 4);
      attr.mobility = baseRating + Math.floor(Math.random() * 14 - 10);
    } else if (pos === 'RB') {
      attr.speed = baseRating + Math.floor(Math.random() * 6);
      attr.carrying = baseRating + Math.floor(Math.random() * 6 - 2);
    } else if (pos === 'WR') {
      attr.speed = baseRating + Math.floor(Math.random() * 7);
      attr.catching = baseRating + Math.floor(Math.random() * 7 - 2);
      attr.routeRunning = baseRating + Math.floor(Math.random() * 6 - 3);
    } else if (pos === 'TE') {
      attr.catching = baseRating + Math.floor(Math.random() * 6 - 2);
      attr.runBlock = baseRating + Math.floor(Math.random() * 6 - 2);
    } else if (pos === 'OL') {
      attr.passBlock = baseRating + Math.floor(Math.random() * 6);
      attr.runBlock = baseRating + Math.floor(Math.random() * 6);
    } else if (pos === 'DE' || pos === 'DT') {
      attr.passRush = baseRating + Math.floor(Math.random() * 7);
      attr.tackling = baseRating + Math.floor(Math.random() * 6);
    } else if (pos === 'LB') {
      attr.tackling = baseRating + Math.floor(Math.random() * 7);
      attr.coverage = baseRating + Math.floor(Math.random() * 6 - 2);
    } else if (pos === 'CB' || pos === 'S') {
      attr.coverage = baseRating + Math.floor(Math.random() * 7);
      attr.speed = baseRating + Math.floor(Math.random() * 6);
    } else if (pos === 'K' || pos === 'P') {
      attr.kickPower = baseRating + Math.floor(Math.random() * 8);
      attr.kickAccuracy = baseRating + Math.floor(Math.random() * 8);
    }

    let bodyType: BodyType = 'BALANCED';
    let height = "6'1\"";
    let weight = 220;

    if (pos === 'QB') {
      bodyType = 'BALANCED';
      height = `6'${1 + Math.floor(Math.random() * 4)}"`;
      weight = 215 + Math.floor(Math.random() * 18);
    } else if (pos === 'RB') {
      bodyType = Math.random() > 0.5 ? 'POWER_BUILD' : 'AGILE';
      height = `5'${9 + Math.floor(Math.random() * 4)}"`;
      weight = 205 + Math.floor(Math.random() * 22);
    } else if (pos === 'WR') {
      bodyType = Math.random() > 0.5 ? 'TALL_LEAN' : 'AGILE';
      height = `6'${0 + Math.floor(Math.random() * 5)}"`;
      weight = 185 + Math.floor(Math.random() * 25);
    } else if (pos === 'TE') {
      bodyType = 'POWER_BUILD';
      height = `6'${4 + Math.floor(Math.random() * 3)}"`;
      weight = 245 + Math.floor(Math.random() * 20);
    } else if (['OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(pos)) {
      bodyType = 'HEAVY_LINEMAN';
      height = `6'${3 + Math.floor(Math.random() * 4)}"`;
      weight = 300 + Math.floor(Math.random() * 30);
    } else if (['DE', 'DT', 'LE', 'RE', 'DT1', 'DT2'].includes(pos)) {
      bodyType = pos.includes('DT') ? 'HEAVY_LINEMAN' : 'POWER_BUILD';
      height = `6'${2 + Math.floor(Math.random() * 4)}"`;
      weight = 275 + Math.floor(Math.random() * 40);
    } else if (pos === 'LB') {
      bodyType = 'POWER_BUILD';
      height = `6'${1 + Math.floor(Math.random() * 3)}"`;
      weight = 235 + Math.floor(Math.random() * 20);
    } else if (['CB', 'S'].includes(pos)) {
      bodyType = 'AGILE';
      height = `5'${11 + Math.floor(Math.random() * 3)}"`;
      weight = 195 + Math.floor(Math.random() * 18);
    } else {
      bodyType = 'BALANCED';
      height = `6'${0 + Math.floor(Math.random() * 3)}"`;
      weight = 195 + Math.floor(Math.random() * 15);
    }

    const personalities: PlayerPersonality[] = [
      'Natural Leader', 'Competitive', 'Quiet Professional', 'Team Player', 'Ambitious Rookie', 'Veteran Leader', 'Inconsistent Performer'
    ];
    const personality = personalities[Math.floor(Math.random() * personalities.length)];

    const equipment: PlayerEquipment = {
      helmetStripe: Math.random() > 0.35,
      visor: Math.random() > 0.7,
      gloves: Math.random() > 0.25,
      armSleeves: Math.random() > 0.5,
      socksStyle: Math.random() > 0.5 ? 'HIGH' : 'LOW',
      cleatColor: Math.random() > 0.5 ? '#ffffff' : '#111827'
    };

    const overall = calculateOverall(pos, attr);
    const potential = Math.min(99, overall + 8 + Math.floor(Math.random() * 12));

    prospects.push({
      id: `draft-${season}-${idCounter++}`,
      firstName,
      lastName,
      college,
      position: pos,
      age,
      height,
      weight,
      bodyType,
      personality,
      equipment,
      projectedRound: round,
      scoutGrade,
      isScouted: false,
      overall,
      potential,
      attributes: attr,
      portrait: {
        skinTone: Math.floor(Math.random() * 5),
        hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
        hairStyle: Math.floor(Math.random() * 6),
        facialHair: Math.floor(Math.random() * 5),
      }
    });
  }

  // Sort by projected round and scout grade
  return prospects.sort((a, b) => b.overall - a.overall);
}

export function convertProspectToPlayer(prospect: DraftProspect, round: number): Player {
  const salaryByRound: Record<number, number> = {
    1: 4.5,
    2: 2.6,
    3: 1.5,
    4: 1.1,
    5: 0.9,
    6: 0.8,
    7: 0.7
  };
  const salary = salaryByRound[round] ?? 0.7;
  return {
    id: `p-draft-${prospect.id}`,
    firstName: prospect.firstName,
    lastName: prospect.lastName,
    position: prospect.position,
    age: prospect.age,
    height: prospect.height,
    weight: prospect.weight,
    bodyType: prospect.bodyType,
    experience: 0,
    number: Math.floor(Math.random() * 98) + 1,
    overall: prospect.overall,
    potential: prospect.potential,
    contractYears: 4,
    contractSalary: salary,
    morale: 95,
    personality: prospect.personality,
    equipment: prospect.equipment,
    portrait: prospect.portrait,
    attributes: prospect.attributes,
    seasonStats: createEmptyStats(),
    careerStats: createEmptyStats()
  };
}
