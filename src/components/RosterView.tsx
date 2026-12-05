import React, { useState } from 'react';
import { Player, PlayerAttributes, Position, Team, MAX_ROSTER_SIZE } from '../types';
import { ATTRIBUTE_META, calculateOverall, calculateQbMaxThrowYards } from '../data/teams';
import { audio } from '../utils/audio';
import { formatPlayerName, formatCrazers } from '../utils/storage';
import { PlayerPortrait } from './PlayerPortrait';
import {
  ArrowLeft,
  UserX,
  Zap,
  ArrowUpCircle,
  Lock,
  ArrowUpDown,
  Users,
  LayoutGrid,
  Plus,
  ArrowRightLeft,
  Coffee,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

const DEFAULT_DRAWING_LIMIT = 5;
const MAX_EXPANDABLE_LIMIT = 8;
const SINGLE_ATTR_COST = 30;
const EXPAND_SLOT_COST = 110;
export function getPlayerStatement(p: Player): string {
  const name = `${p.firstName} ${p.lastName}`.toLowerCase();
  if (name.includes('josh allen')) {
    return 'We come out every single Sunday ready to fight for this city. Ring or bust.';
  }
  if (name.includes('mahomes')) {
    return 'Trust the playbook, trust the guys in the huddle, and make the throw.';
  }
  if (name.includes('lamar jackson')) {
    return 'We let the scoreboard do all the talking. Every snap is a chance to make history.';
  }
  if (name.includes('justin jefferson')) {
    return 'Throw it anywhere in my zip code and I’m coming down with it.';
  }
  if (name.includes('kelce')) {
    return 'Championships are won in the clutch. That’s what we live for.';
  }
  if (name.includes('sauce gardner') || name.includes('surtain')) {
    return 'Line up whoever you want on my boundary. It’s shutdown coverage all four quarters.';
  }
  if (name.includes('bosa') || name.includes('garrett') || name.includes('watt')) {
    return 'Collapse the pocket, set the edge, and get to the quarterback.';
  }
  if (name.includes('barkley') || name.includes('mccaffrey') || name.includes('henry')) {
    return 'Give me the rock and I will find the endzone through any contact.';
  }

  switch (p.personality) {
    case 'Natural Leader':
      return 'Lead by example on every single snap. Set the tone and let everybody follow.';
    case 'Competitive':
      return 'I hate losing more than I love winning. We play to dominate every minute on that field.';
    case 'Veteran Leader':
      return 'Preparation and consistency separate contenders from champions in this league.';
    case 'Ambitious Rookie':
      return 'Ready to prove I belong with the best in the NFL. Just give me my shot.';
    case 'Quiet Professional':
      return 'Study the film, execute your assignments, and let the play on the field speak.';
    case 'Team Player':
      return 'Whatever the coaches need — blocking, special teams, or scoring — I’m all in.';
    case 'Inconsistent Performer':
      return 'Putting in extra work in practice to lock in and deliver for the team.';
    default:
      return 'Focused on executing the next play and bringing home a championship.';
  }
}

interface RosterViewProps {
  team: Team;
  crazers: number;
  onSpendCrazers: (cost: number) => boolean;
  onUpdateTeam: (updatedTeam: Team) => void;
  onOpenContracts?: () => void;
  onBack: () => void;
}

interface LineupSlot {
  label: string;
  positions: Position[];
  occurrence?: number;
}

const OFFENSE_SLOTS: LineupSlot[] = [
  { label: 'QB1', positions: ['QB'] },
  { label: 'RB1', positions: ['RB'] },
  { label: 'WR1', positions: ['WR'], occurrence: 0 },
  { label: 'WR2', positions: ['WR'], occurrence: 1 },
  { label: 'TE1', positions: ['TE'] },
  { label: 'LT', positions: ['LT', 'OL'], occurrence: 0 },
  { label: 'LG', positions: ['LG', 'OL'], occurrence: 0 },
  { label: 'C', positions: ['C', 'OL'], occurrence: 0 },
  { label: 'RG', positions: ['RG', 'OL'], occurrence: 0 },
  { label: 'RT', positions: ['RT', 'OL'], occurrence: 0 },
];

const DEFENSE_SLOTS: LineupSlot[] = [
  { label: 'DE1', positions: ['DE'], occurrence: 0 },
  { label: 'DT1', positions: ['DT'], occurrence: 0 },
  { label: 'DE2', positions: ['DE'], occurrence: 1 },
  { label: 'LB1', positions: ['LB'], occurrence: 0 },
  { label: 'LB2', positions: ['LB'], occurrence: 1 },
  { label: 'CB1', positions: ['CB'], occurrence: 0 },
  { label: 'CB2', positions: ['CB'], occurrence: 1 },
  { label: 'FS / SS', positions: ['S'], occurrence: 0 },
];

const SPECIAL_SLOTS: LineupSlot[] = [
  { label: 'K', positions: ['K'] },
  { label: 'P', positions: ['P'] },
];

export const RosterView: React.FC<RosterViewProps> = ({
  team,
  crazers,
  onSpendCrazers,
  onUpdateTeam,
  onOpenContracts,
  onBack
}) => {
  const [viewMode, setViewMode] = useState<'LINEUP' | 'BENCH' | 'ROSTER'>('LINEUP');
  const [filter, setFilter] = useState<'ALL' | 'OFFENSE' | 'DEFENSE' | 'SPECIAL'>('ALL');
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [swapSourcePlayer, setSwapSourcePlayer] = useState<Player | null>(null);
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);
  const [rosterNotice, setRosterNotice] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const totalPayroll = team.roster.reduce((acc, p) => acc + p.contractSalary, 0);
  const capSpace = team.salaryCap - totalPayroll;

  const benchedPlayers = team.roster.filter(p => Boolean(p.isBenched));
  const activeStarters = team.roster.filter(p => !p.isBenched);

  const filteredPlayers = team.roster.filter(p => {
    if (filter === 'ALL') return true;
    if (filter === 'OFFENSE') return ['QB', 'RB', 'WR', 'TE', 'OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(p.position);
    if (filter === 'DEFENSE') return ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S'].includes(p.position);
    if (filter === 'SPECIAL') return ['K', 'P'].includes(p.position);
    return true;
  });

  const getDrawingLimit = (player: Player) => player.maxUpgrades ?? DEFAULT_DRAWING_LIMIT;
  const getUpgradesUsed = (player: Player) => player.upgradesUsed ?? 0;

  const injuredPlayers = team.roster.filter(p => Boolean(p.injuryStatus));
  const medLevel = team.facilities?.medical ?? 2;
  const getRehabCost = (player: Player) => {
    const wks = player.injuryStatus?.weeksRemaining ?? 1;
    return Math.max(30, (85 - medLevel * 10) * wks);
  };

  const handleHealPlayer = (player: Player) => {
    if (!player.injuryStatus) return;
    const cost = getRehabCost(player);
    if (crazers < cost) {
      audio.playError();
      setRosterNotice({
        text: `Need ${cost} Crazers for Medical Rehab (you have ${formatCrazers(crazers)}).`,
        type: 'error'
      });
      return;
    }
    if (!onSpendCrazers(cost)) return;
    audio.playLevelUp();
    const healed: Player = { ...player, injuryStatus: undefined, morale: Math.min(100, player.morale + 5) };
    const updatedRoster = team.roster.map(p => (p.id === player.id ? healed : p));
    onUpdateTeam({ ...team, roster: updatedRoster });
    if (selectedPlayer?.id === player.id) {
      setSelectedPlayer(healed);
    }
    setRosterNotice({
      text: `${formatPlayerName(player)} cleared by Medical Staff and ready for action!`,
      type: 'success'
    });
  };

  // Position starter caps matching OFFENSE_SLOTS, DEFENSE_SLOTS, and SPECIAL_SLOTS
  const OL_GROUP: Position[] = ['LT', 'LG', 'C', 'RG', 'RT', 'OL'];
  const getStarterGroupForPos = (pos: Position): { positions: Position[]; cap: number } => {
    if (pos === 'OL') return { positions: OL_GROUP, cap: 5 };
    if (OL_GROUP.includes(pos)) return { positions: [pos], cap: 1 };
    switch (pos) {
      case 'QB': return { positions: ['QB'], cap: 1 };
      case 'RB': return { positions: ['RB'], cap: 1 };
      case 'WR': return { positions: ['WR'], cap: 2 };
      case 'TE': return { positions: ['TE'], cap: 1 };
      case 'DE': return { positions: ['DE'], cap: 2 };
      case 'DT': return { positions: ['DT'], cap: 1 };
      case 'LB': return { positions: ['LB'], cap: 2 };
      case 'CB': return { positions: ['CB'], cap: 2 };
      case 'S': return { positions: ['S'], cap: 1 };
      case 'K': return { positions: ['K'], cap: 1 };
      case 'P': return { positions: ['P'], cap: 1 };
      default: return { positions: [pos], cap: 1 };
    }
  };

  // Enforces position starter caps whenever a player is activated or promoted, moving excess starters to bench
  const enforceStarterCapsForPlayer = (
    rosterList: Player[],
    promotedId: string,
    pos: Position
  ): { roster: Player[]; displacedNames: string[] } => {
    const displacedIds = new Set<string>();
    const displacedNames: string[] = [];

    const enforceGroup = (positions: Position[], cap: number) => {
      const activeInGroup = rosterList.filter(p => !p.isBenched && positions.includes(p.position));
      if (activeInGroup.length <= cap) return;
      // Keep promoted player first, then healthy non-injured players, bench excess
      const prioritized = [
        ...activeInGroup.filter(p => p.id === promotedId),
        ...activeInGroup.filter(p => p.id !== promotedId && !p.injuryStatus),
        ...activeInGroup.filter(p => p.id !== promotedId && Boolean(p.injuryStatus))
      ];
      for (let i = cap; i < prioritized.length; i++) {
        const drop = prioritized[i];
        if (!displacedIds.has(drop.id)) {
          displacedIds.add(drop.id);
          displacedNames.push(formatPlayerName(drop));
        }
      }
    };

    const primaryGroup = getStarterGroupForPos(pos);
    enforceGroup(primaryGroup.positions, primaryGroup.cap);
    if (OL_GROUP.includes(pos)) {
      enforceGroup(OL_GROUP, 5);
    }

    if (displacedIds.size === 0) {
      return { roster: rosterList, displacedNames: [] };
    }

    return {
      roster: rosterList.map(p => (displacedIds.has(p.id) ? { ...p, isBenched: true } : p)),
      displacedNames
    };
  };

  const activatePlayerAsStarter = (
    rosterList: Player[],
    target: Player
  ): { roster: Player[]; activated: Player; displacedNames: string[] } => {
    const activated: Player = { ...target, isBenched: false };
    const rest = rosterList.filter(p => p.id !== target.id);
    const sameGroupPositions = target.position === 'OL' ? OL_GROUP : [target.position];
    const insertIdx = rest.findIndex(p => sameGroupPositions.includes(p.position));
    const ordered =
      insertIdx >= 0
        ? [...rest.slice(0, insertIdx), activated, ...rest.slice(insertIdx)]
        : [activated, ...rest];
    const enforced = enforceStarterCapsForPlayer(ordered, activated.id, activated.position);
    return { roster: enforced.roster, activated, displacedNames: enforced.displacedNames };
  };

  // Resolves starter slots from active (!isBenched) players, with emergency sub only if an active starter is injured
  const resolveSlotPlayer = (
    slot: LineupSlot,
    usedIds: Set<string>
  ): { player?: Player; isEmergencySub: boolean } => {
    for (const pos of slot.positions) {
      const candidates = team.roster.filter(
        p => p.position === pos && !p.isBenched && !p.injuryStatus && !usedIds.has(p.id)
      );
      if (candidates.length > 0) {
        const picked = candidates[0];
        usedIds.add(picked.id);
        return { player: picked, isEmergencySub: false };
      }
    }
    // Only pull a healthy bench reserve into a lineup slot if an active starter at this position is injured
    const hasInjuredActiveStarter = slot.positions.some(pos =>
      team.roster.some(p => p.position === pos && !p.isBenched && Boolean(p.injuryStatus) && !usedIds.has(p.id))
    );
    if (hasInjuredActiveStarter) {
      for (const pos of slot.positions) {
        const benchCandidates = team.roster.filter(
          p => p.position === pos && !p.injuryStatus && !usedIds.has(p.id)
        );
        if (benchCandidates.length > 0) {
          const picked = benchCandidates[0];
          usedIds.add(picked.id);
          return { player: picked, isEmergencySub: true };
        }
      }
      for (const pos of slot.positions) {
        const injuredStarter = team.roster.find(
          p => p.position === pos && !p.isBenched && !usedIds.has(p.id)
        );
        if (injuredStarter) {
          usedIds.add(injuredStarter.id);
          return { player: injuredStarter, isEmergencySub: false };
        }
      }
    }
    return { player: undefined, isEmergencySub: false };
  };

  // Toggle Bench status: Bench active player or activate bench player (auto-benching displaced starter at full cap)
  const handleToggleBench = (player: Player) => {
    if (!player.isBenched) {
      if (activeStarters.length <= 11) {
        audio.playClick();
        setRosterNotice({
          text: 'Cannot bench: Must keep at least 11 active starters on the team.',
          type: 'error'
        });
        return;
      }
      audio.playSelect();
      const updated = team.roster.map(p => (p.id === player.id ? { ...p, isBenched: true } : p));
      onUpdateTeam({ ...team, roster: updated });
      if (selectedPlayer?.id === player.id) {
        setSelectedPlayer({ ...player, isBenched: true });
      }
      setRosterNotice({
        text: `${formatPlayerName(player)} moved to the Bench.`,
        type: 'success'
      });
    } else {
      audio.playSelect();
      const { roster: updated, activated, displacedNames } = activatePlayerAsStarter(team.roster, player);
      onUpdateTeam({ ...team, roster: updated });
      if (selectedPlayer?.id === player.id) {
        setSelectedPlayer(activated);
      }
      const displacedNote = displacedNames.length > 0
        ? ` (${displacedNames.join(', ')} moved to the Bench)`
        : '';
      setRosterNotice({
        text: `${formatPlayerName(player)} activated as starting ${player.position}!${displacedNote}`,
        type: 'success'
      });
    }
  };

  // Swap Spots between two players while enforcing position starter caps
  const handleSwapPlayers = (p1: Player, p2: Player) => {
    if (p1.id === p2.id) {
      setSwapSourcePlayer(null);
      return;
    }
    const idx1 = team.roster.findIndex(p => p.id === p1.id);
    const idx2 = team.roster.findIndex(p => p.id === p2.id);
    if (idx1 < 0 || idx2 < 0) return;

    audio.playSelect();
    let updated = [...team.roster];
    const swappedP1: Player = { ...p1, isBenched: p2.isBenched };
    const swappedP2: Player = { ...p2, isBenched: p1.isBenched };
    updated[idx1] = swappedP2;
    updated[idx2] = swappedP1;

    const displacedAll: string[] = [];
    if (!swappedP1.isBenched) {
      const res1 = enforceStarterCapsForPlayer(updated, swappedP1.id, swappedP1.position);
      updated = res1.roster;
      displacedAll.push(...res1.displacedNames);
    }
    if (!swappedP2.isBenched) {
      const res2 = enforceStarterCapsForPlayer(updated, swappedP2.id, swappedP2.position);
      updated = res2.roster;
      displacedAll.push(...res2.displacedNames);
    }

    onUpdateTeam({ ...team, roster: updated });
    setSwapSourcePlayer(null);
    const latestP1 = updated.find(p => p.id === p1.id) || swappedP1;
    const latestP2 = updated.find(p => p.id === p2.id) || swappedP2;
    if (selectedPlayer?.id === p1.id) setSelectedPlayer(latestP1);
    if (selectedPlayer?.id === p2.id) setSelectedPlayer(latestP2);
    const note = displacedAll.length > 0 ? ` (${displacedAll.join(', ')} moved to Bench)` : '';
    setRosterNotice({
      text: `Swapped #${p1.number} ${formatPlayerName(p1)} with #${p2.number} ${formatPlayerName(p2)}!${note}`,
      type: 'success'
    });
  };

  const handlePromoteToStarter = (player: Player) => {
    audio.playSelect();
    const { roster: updated, activated, displacedNames } = activatePlayerAsStarter(team.roster, player);
    onUpdateTeam({ ...team, roster: updated });
    if (selectedPlayer?.id === player.id) setSelectedPlayer(activated);
    const displacedNote = displacedNames.length > 0
      ? ` (${displacedNames.join(', ')} moved to the Bench)`
      : '';
    setRosterNotice({
      text: `${formatPlayerName(player)} set as starting ${player.position}1!${displacedNote}`,
      type: 'success'
    });
  };

  const handleUpgradeSingleAttribute = (
    player: Player,
    attrKey: keyof PlayerAttributes,
    label: string,
    cost = SINGLE_ATTR_COST
  ) => {
    const used = getUpgradesUsed(player);
    const limit = getDrawingLimit(player);
    const currentVal = player.attributes[attrKey] ?? 72;

    if (currentVal >= 99) {
      audio.playClick();
      setRosterNotice({
        text: `${label} is already maxed at 99!`,
        type: 'error'
      });
      return;
    }

    if (used >= limit) {
      audio.playClick();
      setRosterNotice({
        text: `Drawing Limit reached (${used}/${limit}) for ${formatPlayerName(player)}.`,
        type: 'error'
      });
      return;
    }

    if (crazers < cost) {
      audio.playClick();
      setRosterNotice({
        text: `Need ${cost} Crazers to level up ${label} (balance: ${formatCrazers(crazers)}).`,
        type: 'error'
      });
      return;
    }

    if (!onSpendCrazers(cost)) return;

    const nextVal = Math.min(99, currentVal + 3);
    const attrs: PlayerAttributes = {
      ...player.attributes,
      [attrKey]: nextVal
    };

    const calculated = calculateOverall(player.position, attrs);
    const nextOverall = Math.min(99, Math.max(player.overall, calculated));
    const upgradedPlayer: Player = {
      ...player,
      overall: nextOverall,
      potential: Math.max(player.potential, nextOverall),
      attributes: attrs,
      upgradesUsed: used + 1,
      maxUpgrades: limit
    };

    const updatedRoster = team.roster.map(p => (p.id === player.id ? upgradedPlayer : p));
    onUpdateTeam({
      ...team,
      roster: updatedRoster
    });
    setSelectedPlayer(upgradedPlayer);
    audio.playSelect();
    setRosterNotice({
      text: `${label} +3 (${currentVal} → ${nextVal})! OVR ${nextOverall} · (${used + 1}/${limit} Drawing Limit)`,
      type: 'success'
    });
  };

  const handleExpandDrawingLimit = (player: Player, cost = EXPAND_SLOT_COST) => {
    const limit = getDrawingLimit(player);
    if (limit >= MAX_EXPANDABLE_LIMIT) {
      audio.playClick();
      setRosterNotice({ text: `Max Drawing Limit (${MAX_EXPANDABLE_LIMIT}) already unlocked.`, type: 'error' });
      return;
    }
    if (crazers < cost) {
      audio.playClick();
      setRosterNotice({ text: `Need ${cost} Crazers to unlock +1 Drawing Limit slot.`, type: 'error' });
      return;
    }
    if (!onSpendCrazers(cost)) return;

    const nextLimit = Math.min(MAX_EXPANDABLE_LIMIT, limit + 1);
    const updatedPlayer: Player = {
      ...player,
      maxUpgrades: nextLimit
    };
    const updatedRoster = team.roster.map(p => (p.id === player.id ? updatedPlayer : p));
    onUpdateTeam({ ...team, roster: updatedRoster });
    setSelectedPlayer(updatedPlayer);
    audio.playSelect();
    setRosterNotice({
      text: `Unlocked +1 Drawing Limit slot (${nextLimit}/${MAX_EXPANDABLE_LIMIT}) for ${formatPlayerName(player)}!`,
      type: 'success'
    });
  };

  const handleUpgradePlayer = (
    player: Player,
    type: 'SPEED' | 'STRENGTH' | 'SKILL' | 'OVR',
    cost: number
  ) => {
    const used = getUpgradesUsed(player);
    const limit = getDrawingLimit(player);

    if (used >= limit) {
      audio.playClick();
      setRosterNotice({
        text: `Drawing Limit reached (${used}/${limit}) for ${formatPlayerName(player)}.`,
        type: 'error'
      });
      return;
    }

    if (crazers < cost) {
      audio.playClick();
      setRosterNotice({
        text: `Not enough Crazers! Need ${cost} Crazers (you have ${formatCrazers(crazers)}).`,
        type: 'error'
      });
      return;
    }

    if (!onSpendCrazers(cost)) return;

    const attrs = { ...player.attributes };
    const clamp99 = (v: number) => Math.min(99, v);

    if (type === 'SPEED') {
      attrs.speed = clamp99(attrs.speed + 3);
      attrs.agility = clamp99(attrs.agility + 2);
      attrs.stamina = clamp99((attrs.stamina ?? 75) + 2);
      if (player.position === 'QB') {
        attrs.mobility = clamp99((attrs.mobility ?? 72) + 4);
      }
    } else if (type === 'STRENGTH') {
      attrs.strength = clamp99(attrs.strength + 3);
      attrs.stamina = clamp99((attrs.stamina ?? 75) + 3);
      attrs.jumping = clamp99((attrs.jumping ?? 74) + 2);
    } else if (type === 'SKILL') {
      if (player.position === 'QB') {
        attrs.throwPower = clamp99((attrs.throwPower ?? 75) + 3);
        attrs.throwAccuracy = clamp99((attrs.throwAccuracy ?? 75) + 3);
        attrs.vision = clamp99((attrs.vision ?? 75) + 2);
      } else if (['RB', 'WR', 'TE'].includes(player.position)) {
        attrs.catching = clamp99((attrs.catching ?? 75) + 3);
        attrs.carrying = clamp99((attrs.carrying ?? 75) + 3);
        attrs.routeRunning = clamp99((attrs.routeRunning ?? 75) + 3);
      } else if (['OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(player.position)) {
        attrs.passBlock = clamp99((attrs.passBlock ?? 75) + 3);
        attrs.runBlock = clamp99((attrs.runBlock ?? 75) + 3);
      } else if (['K', 'P'].includes(player.position)) {
        attrs.kickPower = clamp99((attrs.kickPower ?? 75) + 3);
        attrs.kickAccuracy = clamp99((attrs.kickAccuracy ?? 75) + 3);
      } else {
        attrs.tackling = clamp99((attrs.tackling ?? 75) + 3);
        attrs.coverage = clamp99((attrs.coverage ?? 74) + 3);
        attrs.passRush = clamp99((attrs.passRush ?? 74) + 2);
        attrs.runDefense = clamp99((attrs.runDefense ?? 74) + 2);
      }
    } else {
      attrs.speed = clamp99(attrs.speed + 2);
      attrs.strength = clamp99(attrs.strength + 2);
      attrs.agility = clamp99(attrs.agility + 2);
      attrs.awareness = clamp99(attrs.awareness + 3);
      attrs.stamina = clamp99((attrs.stamina ?? 75) + 2);
      attrs.jumping = clamp99((attrs.jumping ?? 74) + 2);
      if (player.position === 'QB') {
        attrs.throwPower = clamp99((attrs.throwPower ?? 75) + 2);
        attrs.throwAccuracy = clamp99((attrs.throwAccuracy ?? 75) + 2);
        attrs.mobility = clamp99((attrs.mobility ?? 72) + 2);
        attrs.vision = clamp99((attrs.vision ?? 75) + 2);
      } else if (['RB', 'WR', 'TE'].includes(player.position)) {
        attrs.catching = clamp99((attrs.catching ?? 75) + 2);
        attrs.carrying = clamp99((attrs.carrying ?? 75) + 2);
        attrs.routeRunning = clamp99((attrs.routeRunning ?? 75) + 2);
      } else if (['OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(player.position)) {
        attrs.passBlock = clamp99((attrs.passBlock ?? 75) + 2);
        attrs.runBlock = clamp99((attrs.runBlock ?? 75) + 2);
      } else if (['K', 'P'].includes(player.position)) {
        attrs.kickPower = clamp99((attrs.kickPower ?? 75) + 2);
        attrs.kickAccuracy = clamp99((attrs.kickAccuracy ?? 75) + 2);
      } else {
        attrs.tackling = clamp99((attrs.tackling ?? 75) + 2);
        attrs.coverage = clamp99((attrs.coverage ?? 74) + 2);
        attrs.passRush = clamp99((attrs.passRush ?? 74) + 2);
        attrs.runDefense = clamp99((attrs.runDefense ?? 74) + 2);
      }
    }

    const calculated = calculateOverall(player.position, attrs);
    const nextOverall = Math.min(99, Math.max(player.overall + (type === 'OVR' ? 2 : 1), calculated));
    const upgradedPlayer: Player = {
      ...player,
      overall: nextOverall,
      potential: Math.max(player.potential, nextOverall),
      attributes: attrs,
      upgradesUsed: used + 1,
      maxUpgrades: limit
    };

    const updatedRoster = team.roster.map(p => (p.id === player.id ? upgradedPlayer : p));
    onUpdateTeam({
      ...team,
      roster: updatedRoster
    });
    setSelectedPlayer(upgradedPlayer);
    audio.playSelect();
    setRosterNotice({
      text: `Upgraded ${formatPlayerName(player)} to ${nextOverall} OVR! (${used + 1}/${limit} Drawing Limit)`,
      type: 'success'
    });
  };

  const handleReleasePlayer = (player: Player) => {
    if (team.roster.length <= 11) {
      setRosterNotice({ text: 'Minimum roster size is 11 active players.', type: 'error' });
      return;
    }
    if (confirmReleaseId !== player.id) {
      audio.playClick();
      setConfirmReleaseId(player.id);
      return;
    }
    audio.playSelect();
    const updatedRoster = team.roster.filter(p => p.id !== player.id);
    onUpdateTeam({
      ...team,
      roster: updatedRoster
    });
    setConfirmReleaseId(null);
    setSelectedPlayer(null);
  };

  const handlePlayerClick = (player: Player) => {
    if (swapSourcePlayer) {
      handleSwapPlayers(swapSourcePlayer, player);
      return;
    }
    audio.playClick();
    setConfirmReleaseId(null);
    setRosterNotice(null);
    setSelectedPlayer(player);
  };

  const renderLineupSection = (title: string, slots: LineupSlot[], accentClass: string) => {
    const usedIds = new Set<string>();
    const resolved = slots.map(slot => {
      const res = resolveSlotPlayer(slot, usedIds);
      return {
        slot,
        player: res.player,
        isEmergencySub: res.isEmergencySub
      };
    });

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className={`text-xs font-pixel tracking-wider uppercase ${accentClass}`}>
            {title}
          </h2>
          <span className="text-[11px] text-slate-400">Tap to inspect, bench, swap spots or level up</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {resolved.map(({ slot, player, isEmergencySub }) =>
            player ? (
              <button
                key={`${slot.label}-${player.id}`}
                onClick={() => handlePlayerClick(player)}
                className={`retro-card group p-3 rounded-xl hover:border-amber-400 transition text-left flex flex-col gap-2.5 min-h-[104px] relative ${
                  swapSourcePlayer?.id === player.id ? 'ring-2 ring-amber-400 border-amber-400' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-pixel text-[9px] text-amber-400 whitespace-nowrap">
                      {slot.label}
                    </span>
                    {isEmergencySub && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 font-mono text-[9px] font-bold">
                        INJ SUB
                      </span>
                    )}
                    {player.injuryStatus && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 text-rose-300 font-mono text-[9px] font-bold">
                        INJ {player.injuryStatus.weeksRemaining}W
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-black text-base text-white tabular-nums">
                    {player.overall} <span className="text-[10px] text-slate-400 font-normal">OVR</span>
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <PlayerPortrait
                    portrait={player.portrait}
                    jerseyNumber={player.number}
                    teamColors={team.colors}
                    size={52}
                    playerName={formatPlayerName(player)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white text-sm truncate group-hover:text-amber-300 transition">
                      {formatPlayerName(player)}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                      #{player.number} · {player.position} · Age {player.age}
                    </div>
                    <div className="flex items-center gap-0.5 mt-1.5 w-full max-w-[116px] overflow-hidden">
                      {Array.from({ length: getDrawingLimit(player) }).map((_, i) => (
                        <span
                          key={i}
                          className={`flex-1 h-1.5 min-w-[4px] max-w-[11px] rounded-[1px] ${
                            i < getUpgradesUsed(player) ? 'bg-amber-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </button>
            ) : (
              <button
                type="button"
                key={slot.label}
                onClick={() => {
                  audio.playClick();
                  setViewMode('BENCH');
                }}
                className="p-3 rounded-xl bg-slate-900/40 hover:bg-slate-900/80 border-2 border-dashed border-slate-800 hover:border-amber-500/50 flex flex-col items-center justify-center text-center min-h-[104px] transition"
              >
                <span className="font-pixel text-[9px] text-slate-400 mb-1">{slot.label}</span>
                <span className="text-xs text-amber-300/90 font-semibold">Open Spot · Tap Bench</span>
              </button>
            )
          )}
        </div>
      </div>
    );
  };

  const renderStatBar = (player: Player, attrKey: keyof PlayerAttributes, label: string, value: number) => {
    const pct = Math.min(99, Math.max(0, value));
    const litBlocks = Math.max(1, Math.round(pct / 10));
    const activeColor = pct >= 85 ? 'bg-emerald-400' : pct >= 72 ? 'bg-amber-400' : 'bg-sky-400';
    const atCap = value >= 99;
    const atDrawingLimit = getUpgradesUsed(player) >= getDrawingLimit(player);
    const canAfford = crazers >= SINGLE_ATTR_COST;

    return (
      <div
        key={attrKey}
        className="retro-card p-2.5 rounded-lg space-y-2 flex flex-col justify-between"
      >
        <div className="flex justify-between items-center gap-2 text-xs">
          <span className="text-slate-200 font-semibold truncate">{label}</span>
          <strong className="font-mono text-amber-300 text-sm tabular-nums shrink-0">{value}</strong>
        </div>

        {/* 10-Block 16-Bit Pixel LED Meter */}
        <div className="grid grid-cols-10 gap-1" aria-label={`${label}: ${value}`}>
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className={`h-2 border border-slate-950 ${
                idx < litBlocks ? activeColor : 'bg-slate-800'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={atCap || atDrawingLimit || !canAfford}
          onClick={() => handleUpgradeSingleAttribute(player, attrKey, label, SINGLE_ATTR_COST)}
          className="min-h-[36px] w-full px-2 py-1 rounded bg-slate-900 hover:bg-amber-500/20 disabled:opacity-40 border border-slate-700 hover:border-amber-400 text-[10px] font-mono font-bold text-amber-300 flex items-center justify-between transition"
        >
          <span>{atCap ? 'MAXED 99' : '+3 LVL'}</span>
          {!atCap && <span className="text-amber-400 tabular-nums">{SINGLE_ATTR_COST}⚡</span>}
        </button>
      </div>
    );
  };

  const getPlayerAttributesList = (player: Player) => {
    return ATTRIBUTE_META.filter(meta =>
      meta.positions === 'ALL' ||
      meta.positions.includes(player.position) ||
      player.attributes[meta.key] !== undefined
    );
  };

  return (
    <div className="retro-panel w-full max-w-[1380px] mx-auto flex flex-col gap-6 p-4 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border-2 border-slate-800">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="retro-btn-dark min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black font-athletic text-white">LINEUP, BENCH &amp; ROSTER</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
              <span>{team.city} {team.name}</span>
              <span>·</span>
              <span className={`font-mono font-bold ${
                team.roster.length >= MAX_ROSTER_SIZE ? 'text-amber-400' : 'text-slate-300'
              }`}>
                ROSTER: {team.roster.length}/{MAX_ROSTER_SIZE} PLAYERS
              </span>
              <span>·</span>
              <span className="text-emerald-400">{activeStarters.length} Starters</span>
              <span>·</span>
              <span className="text-sky-400">{benchedPlayers.length} Benched</span>
            </div>
          </div>
        </div>

        {/* Crazers & Salary Cap Tracker */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border-2 border-amber-500/50 text-xs whitespace-nowrap">
            <Zap className="w-4 h-4 text-amber-400" />
            <span className="text-amber-200 font-bold font-mono tabular-nums">{formatCrazers(crazers)} CRAZERS</span>
          </div>

          <div className="retro-card flex items-center gap-3 px-4 py-2 rounded-xl text-xs whitespace-nowrap">
            <div>
              <span className="text-slate-400">Payroll:</span>{' '}
              <strong className="text-slate-200 font-mono tabular-nums">${totalPayroll.toFixed(1)}M</strong>
            </div>
            <span className="text-slate-600">/</span>
            <div>
              <span className="text-slate-400">Cap Space:</span>{' '}
              <strong className={`font-mono tabular-nums ${capSpace >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                ${capSpace.toFixed(1)}M
              </strong>
            </div>
            {onOpenContracts && (
              <button
                type="button"
                onClick={() => { audio.playClick(); onOpenContracts(); }}
                className="ml-1 px-2 py-0.5 rounded bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 border border-amber-400/40 text-[10px] font-bold cursor-pointer transition"
              >
                Contracts &amp; Extensions
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Injury Report & Medical Rehab Banner */}
      {injuredPlayers.length > 0 && (
        <div className="p-4 rounded-xl bg-rose-950/35 border-2 border-rose-500/45 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-pixel text-rose-300">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>INJURY REPORT · {injuredPlayers.length} PLAYER{injuredPlayers.length > 1 ? 'S' : ''} SIDELINED</span>
            </div>
            <span className="text-[11px] font-mono text-slate-300">
              Medical Facility Lvl {medLevel}/5 · Healthy backups automatically step into lineup
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {injuredPlayers.map(inj => {
              const rehabCost = getRehabCost(inj);
              return (
                <div
                  key={inj.id}
                  className="p-2.5 rounded-lg bg-slate-950/90 border border-rose-500/35 flex items-center justify-between gap-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => handlePlayerClick(inj)}
                    className="text-left min-w-0 flex-1 hover:text-amber-300 transition"
                  >
                    <div className="font-bold text-white truncate">
                      {inj.position} #{inj.number} {formatPlayerName(inj)}
                    </div>
                    <div className="text-[11px] text-rose-300 font-mono">
                      {inj.injuryStatus!.type} · {inj.injuryStatus!.weeksRemaining} WK{inj.injuryStatus!.weeksRemaining > 1 ? 'S' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={crazers < rehabCost}
                    onClick={() => handleHealPlayer(inj)}
                    className="min-h-[38px] px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-[10px] font-athletic whitespace-nowrap shrink-0"
                  >
                    REHAB ({rehabCost}⚡)
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Swap Mode Notice Banner */}
      {swapSourcePlayer && (
        <div className="p-3 rounded-xl bg-amber-500/15 border-2 border-amber-400 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-300">
            <ArrowRightLeft className="w-4 h-4 text-amber-400 animate-pulse" />
            <span>
              SWAP SPOTS ACTIVE: Select any player to swap with #{swapSourcePlayer.number} {formatPlayerName(swapSourcePlayer)} ({swapSourcePlayer.position})
            </span>
          </div>
          <button
            onClick={() => setSwapSourcePlayer(null)}
            className="px-3 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 hover:text-white font-bold"
          >
            Cancel Swap
          </button>
        </div>
      )}

      {/* Mode Switcher (Lineup / Bench / Full Roster) + Position Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border-2 border-slate-800">
          <button
            onClick={() => { audio.playClick(); setViewMode('LINEUP'); }}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold font-athletic tracking-wider transition flex items-center gap-2 whitespace-nowrap ${
              viewMode === 'LINEUP'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>STARTING LINEUP ({activeStarters.length})</span>
          </button>
          <button
            onClick={() => { audio.playClick(); setViewMode('BENCH'); }}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold font-athletic tracking-wider transition flex items-center gap-2 whitespace-nowrap ${
              viewMode === 'BENCH'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>THE BENCH ({benchedPlayers.length})</span>
          </button>
          <button
            onClick={() => { audio.playClick(); setViewMode('ROSTER'); }}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold font-athletic tracking-wider transition flex items-center gap-2 whitespace-nowrap ${
              viewMode === 'ROSTER'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>FULL ROSTER ({team.roster.length}/{MAX_ROSTER_SIZE})</span>
          </button>
        </div>

        {viewMode === 'ROSTER' && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border-2 border-slate-800">
            {(['ALL', 'OFFENSE', 'DEFENSE', 'SPECIAL'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => { audio.playClick(); setFilter(tab); }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wider transition whitespace-nowrap ${
                  filter === tab
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === 'LINEUP' && (
        <div className="space-y-6">
          {renderLineupSection('OFFENSIVE STARTERS', OFFENSE_SLOTS, 'text-amber-400')}
          {renderLineupSection('DEFENSIVE UNIT', DEFENSE_SLOTS, 'text-sky-400')}
          {renderLineupSection('SPECIAL TEAMS', SPECIAL_SLOTS, 'text-emerald-400')}
        </div>
      )}

      {viewMode === 'BENCH' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div>
              <h2 className="text-xs font-pixel tracking-wider uppercase text-sky-400">
                BENCH &amp; RESERVES ({benchedPlayers.length} PLAYERS)
              </h2>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Drafted rookies and reserve players stay on the bench until you activate them into the starting lineup.
              </div>
            </div>
            <span className="text-[11px] font-mono text-amber-300">
              Level up or swap into starting lineup anytime
            </span>
          </div>

          {benchedPlayers.length === 0 ? (
            <div className="retro-card p-8 text-center rounded-xl space-y-2">
              <Coffee className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="font-athletic font-bold text-white text-base">NO PLAYERS ON THE BENCH</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                All players are currently active starters. When you draft rookies or sign free agents, they go directly to the bench. You can also bench any starter in their player card.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {benchedPlayers.map(player => (
                <div
                  key={player.id}
                  className="retro-card p-3.5 rounded-xl space-y-3 hover:border-amber-400 transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded font-pixel text-[9px] bg-slate-900 border border-slate-700 text-amber-400">
                      {player.position}
                    </span>
                    <span className="font-mono font-black text-base text-white tabular-nums">
                      {player.overall} <span className="text-[10px] text-slate-400 font-normal">OVR</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <PlayerPortrait
                      portrait={player.portrait}
                      jerseyNumber={player.number}
                      teamColors={team.colors}
                      size={54}
                      playerName={formatPlayerName(player)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-white text-sm truncate">
                        #{player.number} {formatPlayerName(player)}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        Age {player.age} · Pot: {player.potential} · ${player.contractSalary}M
                      </div>
                      <div className="flex items-center gap-0.5 mt-1.5 w-full max-w-[116px] overflow-hidden">
                        {Array.from({ length: getDrawingLimit(player) }).map((_, i) => (
                          <span
                            key={i}
                            className={`flex-1 h-1.5 min-w-[4px] max-w-[11px] rounded-[1px] ${
                              i < getUpgradesUsed(player) ? 'bg-amber-400' : 'bg-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-slate-800">
                    <button
                      onClick={() => handleToggleBench(player)}
                      className="min-h-[38px] px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-[10px] font-athletic flex items-center justify-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>START</span>
                    </button>
                    <button
                      onClick={() => setSwapSourcePlayer(player)}
                      className="min-h-[38px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[10px] font-athletic flex items-center justify-center gap-1"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>SWAP</span>
                    </button>
                    <button
                      onClick={() => handlePlayerClick(player)}
                      className="min-h-[38px] px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold text-[10px] font-athletic flex items-center justify-center gap-1"
                    >
                      <Zap className="w-3 h-3" />
                      <span>LEVEL UP</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {viewMode === 'ROSTER' && (
        <div className="retro-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400 font-pixel uppercase text-[10px] tracking-wider border-b-2 border-slate-800">
              <tr>
                <th className="py-3 px-4">POS</th>
                <th className="py-3 px-4">PLAYER</th>
                <th className="py-3 px-4 text-center">STATUS</th>
                <th className="py-3 px-4 text-center">AGE</th>
                <th className="py-3 px-4 text-center">OVR</th>
                <th className="py-3 px-4 text-center">POT</th>
                <th className="py-3 px-4 text-center">DRAWING</th>
                <th className="py-3 px-4 text-right">SALARY</th>
                <th className="py-3 px-4 text-center">CONTRACT</th>
                <th className="py-3 px-4 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredPlayers.map(player => (
                <tr
                  key={player.id}
                  className={`hover:bg-slate-800/60 transition ${
                    swapSourcePlayer?.id === player.id ? 'bg-amber-500/15' : ''
                  }`}
                >
                  <td className="py-3 px-4" onClick={() => handlePlayerClick(player)}>
                    <span className="px-2 py-0.5 rounded font-pixel text-[10px] bg-slate-800 text-amber-400 border border-slate-700">
                      {player.position}
                    </span>
                  </td>
                  <td className="py-3 px-4 cursor-pointer" onClick={() => handlePlayerClick(player)}>
                    <div className="flex items-center gap-3">
                      <PlayerPortrait
                        portrait={player.portrait}
                        jerseyNumber={player.number}
                        teamColors={team.colors}
                        size={42}
                        playerName={formatPlayerName(player)}
                      />
                      <div>
                        <div className="font-bold text-white text-sm">
                          #{player.number} {formatPlayerName(player)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {player.experience === 0 ? 'Rookie' : `${player.experience} yrs exp`}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <button
                        onClick={() => handleToggleBench(player)}
                        className={`px-2 py-1 rounded text-[10px] font-pixel font-bold transition border ${
                          player.isBenched
                            ? 'bg-slate-800 text-slate-300 border-slate-700 hover:border-emerald-400'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:border-amber-400'
                        }`}
                        title="Tap to toggle Starter / Bench"
                      >
                        {player.isBenched ? 'BENCH' : 'STARTER'}
                      </button>
                      {player.injuryStatus && (
                        <span className="px-2 py-1 rounded bg-rose-500/20 border border-rose-500/50 text-rose-300 font-mono text-[10px] font-bold">
                          INJ {player.injuryStatus.weeksRemaining}W
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-slate-300 tabular-nums">{player.age}</td>
                  <td className="py-3 px-4 text-center">
                    <span className="font-bold font-mono text-sm text-amber-400 tabular-nums">
                      {player.overall}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="font-bold font-mono text-xs text-emerald-400 tabular-nums">
                      {player.potential}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className={`font-mono font-bold text-xs tabular-nums ${
                      getUpgradesUsed(player) >= getDrawingLimit(player) ? 'text-rose-400' : 'text-amber-300'
                    }`}>
                      {getUpgradesUsed(player)}/{getDrawingLimit(player)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200 tabular-nums">
                    ${player.contractSalary}M
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-slate-300 tabular-nums">
                    {player.contractYears} {player.contractYears === 1 ? 'yr' : 'yrs'}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {player.isBenched ? (
                        <button
                          onClick={() => handlePromoteToStarter(player)}
                          className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"
                          title="Start player (moves displaced starter to bench)"
                        >
                          START
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleBench(player)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-bold"
                          title="Move to Bench"
                        >
                          BENCH
                        </button>
                      )}
                      <button
                        onClick={() => setSwapSourcePlayer(player)}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-bold"
                        title="Swap spots with another player"
                      >
                        SWAP
                      </button>
                      <button
                        onClick={() => handlePlayerClick(player)}
                        className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold"
                        title="Level up with Crazers"
                      >
                        LEVEL UP
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detailed Player Profile & Full-Attribute Upgrade Studio Modal */}
      {selectedPlayer && (
        <div className="fixed inset-0 bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="retro-panel bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between pb-3 border-b-2 border-slate-800 gap-4">
              <div className="flex items-center gap-4">
                <PlayerPortrait
                  portrait={selectedPlayer.portrait}
                  jerseyNumber={selectedPlayer.number}
                  teamColors={team.colors}
                  size={76}
                  playerName={formatPlayerName(selectedPlayer)}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[10px] font-bold">
                      {selectedPlayer.position}
                    </span>
                    <span className="text-xs font-mono text-slate-400">#{selectedPlayer.number}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      selectedPlayer.isBenched
                        ? 'bg-slate-800 text-slate-300 border-slate-700'
                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    }`}>
                      {selectedPlayer.isBenched ? 'BENCH' : 'STARTER'}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black font-athletic text-white mt-1">
                    {formatPlayerName(selectedPlayer)}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                    <span>Age {selectedPlayer.age}</span>
                    <span>·</span>
                    <span>{selectedPlayer.height || "6'1\""}</span>
                    <span>·</span>
                    <span>{selectedPlayer.weight || 220} lbs</span>
                    {selectedPlayer.personality && (
                      <span className="text-indigo-300 font-semibold">· {selectedPlayer.personality}</span>
                    )}
                  </div>
                  {/* Player Statement / Quote */}
                  <div className="mt-2 text-[11px] sm:text-xs italic text-slate-300 bg-slate-950/70 px-3 py-2 rounded-lg border border-slate-800/80 flex items-start gap-1.5 max-w-xl shadow-inner">
                    <span className="text-amber-400 font-serif text-sm leading-none shrink-0 select-none">“</span>
                    <span>{getPlayerStatement(selectedPlayer)}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => { setConfirmReleaseId(null); setRosterNotice(null); setSelectedPlayer(null); }}
                className="retro-btn-dark min-h-[44px] px-4 py-2 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                Close
              </button>
            </div>

            {/* Medical Rehab Alert when injured */}
            {selectedPlayer.injuryStatus && (
              <div className="p-3.5 rounded-xl bg-rose-950/45 border-2 border-rose-500/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[10px] font-pixel text-rose-300">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>MEDICAL REPORT · SIDELINED</span>
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {selectedPlayer.injuryStatus.type} — Out {selectedPlayer.injuryStatus.weeksRemaining} Week{selectedPlayer.injuryStatus.weeksRemaining > 1 ? 's' : ''}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Sidelined players cannot take live snaps until cleared. Medical Facility Lvl {medLevel}/5.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={crazers < getRehabCost(selectedPlayer)}
                  onClick={() => handleHealPlayer(selectedPlayer)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic transition"
                >
                  CLEAR INJURY ({getRehabCost(selectedPlayer)}⚡)
                </button>
              </div>
            )}

            {/* Quick Lineup Actions: Bench / Unbench, Set #1 Starter & Swap Spots */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => handleToggleBench(selectedPlayer)}
                className={`min-h-[44px] py-2.5 rounded-xl border-2 font-bold text-xs font-athletic flex items-center justify-center gap-2 transition ${
                  selectedPlayer.isBenched
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
              >
                <Coffee className="w-4 h-4" />
                <span>{selectedPlayer.isBenched ? 'START (BENCH OLD STARTER)' : 'MOVE TO THE BENCH'}</span>
              </button>

              {!selectedPlayer.isBenched && team.roster.findIndex(p => p.position === selectedPlayer.position && !p.isBenched) !== team.roster.findIndex(p => p.id === selectedPlayer.id) ? (
                <button
                  onClick={() => handlePromoteToStarter(selectedPlayer)}
                  className="min-h-[44px] py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border-2 border-amber-500/40 text-amber-300 font-bold text-xs font-athletic flex items-center justify-center gap-2 transition"
                >
                  <ArrowUpDown className="w-4 h-4" />
                  <span>PROMOTE TO {selectedPlayer.position}1</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setSwapSourcePlayer(selectedPlayer);
                    setSelectedPlayer(null);
                    setRosterNotice({
                      text: `Swap mode activated for #${selectedPlayer.number} ${formatPlayerName(selectedPlayer)}. Tap any other player to swap!`,
                      type: 'success'
                    });
                  }}
                  className="min-h-[44px] py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border-2 border-sky-500/40 text-sky-300 font-bold text-xs font-athletic flex items-center justify-center gap-2 transition"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>SWAP SPOTS WITH ANOTHER PLAYER</span>
                </button>
              )}
            </div>

            {/* Ratings Overview */}
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="retro-card p-3 rounded-xl">
                <div className="text-slate-400">Overall</div>
                <div className="text-2xl sm:text-3xl font-black font-mono text-amber-400 tabular-nums">{selectedPlayer.overall}</div>
              </div>
              <div className="retro-card p-3 rounded-xl">
                <div className="text-slate-400">Potential</div>
                <div className="text-2xl sm:text-3xl font-black font-mono text-emerald-400 tabular-nums">{selectedPlayer.potential}</div>
              </div>
              <div className="retro-card p-3 rounded-xl">
                <div className="text-slate-400">Salary</div>
                <div className="text-xl sm:text-2xl font-black font-mono text-slate-100 tabular-nums mt-0.5">
                  ${selectedPlayer.contractSalary}M
                </div>
              </div>
            </div>

            {/* QB Throwing Limit Banner */}
            {selectedPlayer.position === 'QB' && (
              <div className="retro-card-gold p-3 rounded-xl flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="text-[10px] font-pixel text-amber-400 uppercase">QB THROWING LIMIT</div>
                  <div className="text-slate-300 mt-0.5">
                    Max Throw Range based on Throw Power ({selectedPlayer.attributes.throwPower ?? 75}) &amp; Stamina ({selectedPlayer.attributes.stamina ?? 75})
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-black font-mono text-amber-300 tabular-nums">
                    {calculateQbMaxThrowYards(selectedPlayer.attributes.throwPower ?? 75, 100)} YDS
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">FRESH ARM MAX</div>
                </div>
              </div>
            )}

            {/* Drawing Limit & Package Upgrades */}
            <div className="retro-card-gold p-3.5 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[10px] font-pixel text-amber-400 uppercase">
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    <span>CRAZERS ATTRIBUTE LEVEL-UPS</span>
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Balance: <strong className="text-amber-300 font-mono tabular-nums">{formatCrazers(crazers)} Crazers</strong> · Tap any stat below for +3 LVL ({SINGLE_ATTR_COST}⚡)
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 max-w-full min-w-0">
                  <div className="text-[11px] font-bold font-mono text-slate-200 tabular-nums">
                    Drawing Limit: {getUpgradesUsed(selectedPlayer)} / {getDrawingLimit(selectedPlayer)}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1 max-w-[160px]">
                    {Array.from({ length: getDrawingLimit(selectedPlayer) }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`w-3 h-2 rounded-[2px] shrink-0 ${
                          idx < getUpgradesUsed(selectedPlayer)
                            ? 'bg-amber-400'
                            : 'bg-slate-800 border border-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {getUpgradesUsed(selectedPlayer) >= getDrawingLimit(selectedPlayer) ? (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs font-bold font-athletic">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>DRAWING LIMIT REACHED ({getUpgradesUsed(selectedPlayer)}/{getDrawingLimit(selectedPlayer)})</span>
                  </div>
                  {getDrawingLimit(selectedPlayer) < MAX_EXPANDABLE_LIMIT && (
                    <button
                      type="button"
                      disabled={crazers < EXPAND_SLOT_COST}
                      onClick={() => handleExpandDrawingLimit(selectedPlayer, EXPAND_SLOT_COST)}
                      className="min-h-[38px] px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-[11px] flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>UNLOCK +1 SLOT ({EXPAND_SLOT_COST}⚡)</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={crazers < 50}
                    onClick={() => handleUpgradePlayer(selectedPlayer, 'SPEED', 50)}
                    className="retro-btn-dark p-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-left transition min-h-[48px]"
                  >
                    <div className="text-xs font-bold text-white">
                      {selectedPlayer.position === 'QB' ? '+4 MOB / +3 SPD / +2 STA' : '+3 SPD / +2 AGI / +2 STA'}
                    </div>
                    <div className="text-[10px] font-mono text-amber-400">50 Crazers</div>
                  </button>
                  <button
                    disabled={crazers < 50}
                    onClick={() => handleUpgradePlayer(selectedPlayer, 'STRENGTH', 50)}
                    className="retro-btn-dark p-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-left transition min-h-[48px]"
                  >
                    <div className="text-xs font-bold text-white">+3 STR / +3 STA / +2 JMP</div>
                    <div className="text-[10px] font-mono text-amber-400">50 Crazers</div>
                  </button>
                  <button
                    disabled={crazers < 65}
                    onClick={() => handleUpgradePlayer(selectedPlayer, 'SKILL', 65)}
                    className="retro-btn-dark p-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-left transition min-h-[48px]"
                  >
                    <div className="text-xs font-bold text-white">
                      {selectedPlayer.position === 'QB'
                        ? '+3 THP / +3 ACC / +2 VIS'
                        : '+3 Position Mastery'}
                    </div>
                    <div className="text-[10px] font-mono text-amber-400">65 Crazers</div>
                  </button>
                  <button
                    disabled={crazers < 90}
                    onClick={() => handleUpgradePlayer(selectedPlayer, 'OVR', 90)}
                    className="retro-btn-primary p-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-left transition min-h-[48px]"
                  >
                    <div className="text-xs font-black">+2 OVR All-Around</div>
                    <div className="text-[10px] font-mono font-bold text-slate-900">90 Crazers</div>
                  </button>
                </div>
              )}

              {getUpgradesUsed(selectedPlayer) < getDrawingLimit(selectedPlayer) && getDrawingLimit(selectedPlayer) < MAX_EXPANDABLE_LIMIT && (
                <button
                  type="button"
                  disabled={crazers < EXPAND_SLOT_COST}
                  onClick={() => handleExpandDrawingLimit(selectedPlayer, EXPAND_SLOT_COST)}
                  className="min-h-[40px] w-full px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-amber-500/35 text-[11px] font-mono font-bold text-amber-300 flex items-center justify-between transition"
                >
                  <span className="flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-amber-400" />
                    EXPAND DRAWING LIMIT (+1 SLOT · MAX {MAX_EXPANDABLE_LIMIT})
                  </span>
                  <span>{EXPAND_SLOT_COST}⚡</span>
                </button>
              )}
            </div>

            {rosterNotice && (
              <div className={`text-xs font-bold text-center px-3 py-2 rounded-lg border ${
                rosterNotice.type === 'success'
                  ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/40'
                  : 'text-rose-300 bg-rose-500/10 border-rose-500/40'
              }`}>
                {rosterNotice.text}
              </div>
            )}

            {/* ALL Player Attributes with Individual Level-Ups */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-300 uppercase tracking-wider font-pixel text-[10px]">
                  ALL PLAYER ATTRIBUTES (TAP +3 LVL TO TRAIN)
                </div>
                <div className="text-[10px] font-mono text-amber-400 tabular-nums">
                  {SINGLE_ATTR_COST}⚡ / LVL
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {getPlayerAttributesList(selectedPlayer).map(meta =>
                  renderStatBar(
                    selectedPlayer,
                    meta.key,
                    meta.label,
                    selectedPlayer.attributes[meta.key] ?? 72
                  )
                )}
              </div>
            </div>

            {/* Full Season & Career Stats Summary */}
            {(() => {
              const s = selectedPlayer.seasonStats;
              const c = selectedPlayer.careerStats || selectedPlayer.seasonStats;
              const isDef = ['DE', 'DT', 'LB', 'CB', 'S'].includes(selectedPlayer.position);
              const isKicker = ['K', 'P'].includes(selectedPlayer.position);
              const cols = isDef
                ? [
                    { label: 'GP', sea: s.games, car: c.games },
                    { label: 'TKL', sea: s.tackles, car: c.tackles },
                    { label: 'TFL', sea: s.tacklesForLoss, car: c.tacklesForLoss },
                    { label: 'SCK', sea: s.sacks, car: c.sacks },
                    { label: 'INT', sea: s.interceptions, car: c.interceptions },
                    { label: 'FF', sea: s.forcedFumbles, car: c.forcedFumbles },
                    { label: 'TD', sea: s.defensiveTds, car: c.defensiveTds }
                  ]
                : selectedPlayer.position === 'QB'
                  ? [
                      { label: 'GP', sea: s.games, car: c.games },
                      { label: 'CMP/ATT', sea: `${s.passCompletions}/${s.passAttempts}`, car: `${c.passCompletions}/${c.passAttempts}` },
                      { label: 'PASS YDS', sea: s.passYards, car: c.passYards },
                      { label: 'PASS TD', sea: s.passTds, car: c.passTds },
                      { label: 'INT', sea: s.interceptionsThrown, car: c.interceptionsThrown },
                      { label: 'SCK TKN', sea: s.sacksTaken, car: c.sacksTaken },
                      { label: 'RUSH YDS', sea: s.rushYards, car: c.rushYards },
                      { label: 'RUSH TD', sea: s.rushTds, car: c.rushTds }
                    ]
                  : selectedPlayer.position === 'RB'
                    ? [
                        { label: 'GP', sea: s.games, car: c.games },
                        { label: 'CAR', sea: s.rushCarries, car: c.rushCarries },
                        { label: 'RUSH YDS', sea: s.rushYards, car: c.rushYards },
                        { label: 'RUSH TD', sea: s.rushTds, car: c.rushTds },
                        { label: 'REC', sea: s.receptions, car: c.receptions },
                        { label: 'REC YDS', sea: s.recYards, car: c.recYards },
                        { label: 'FUM', sea: s.fumbles, car: c.fumbles }
                      ]
                    : isKicker
                      ? [
                          { label: 'GP', sea: s.games, car: c.games },
                          { label: 'FG', sea: `${s.fgMade}/${s.fgAttempts}`, car: `${c.fgMade}/${c.fgAttempts}` },
                          { label: 'PUNTS', sea: s.punts, car: c.punts },
                          { label: 'PUNT YDS', sea: s.puntYards, car: c.puntYards }
                        ]
                      : (selectedPlayer.position === 'WR' || selectedPlayer.position === 'TE')
                        ? [
                            { label: 'GP', sea: s.games, car: c.games },
                            { label: 'REC', sea: s.receptions, car: c.receptions },
                            { label: 'TGT', sea: s.targets, car: c.targets },
                            { label: 'REC YDS', sea: s.recYards, car: c.recYards },
                            { label: 'REC TD', sea: s.recTds, car: c.recTds },
                            { label: 'DRP', sea: s.drops, car: c.drops }
                          ]
                        : [
                            { label: 'GP', sea: s.games, car: c.games },
                            { label: 'PASS BLK', sea: selectedPlayer.attributes.passBlock ?? 75, car: selectedPlayer.attributes.passBlock ?? 75 },
                            { label: 'RUN BLK', sea: selectedPlayer.attributes.runBlock ?? 75, car: selectedPlayer.attributes.runBlock ?? 75 },
                            { label: 'TKL', sea: s.tackles, car: c.tackles }
                          ];

              return (
                <div className="retro-card p-3.5 rounded-xl text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-amber-400 uppercase tracking-wider font-pixel text-[10px]">
                      SEASON &amp; CAREER STATS
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {selectedPlayer.experience === 0 ? 'Rookie' : `${selectedPlayer.experience} Yrs Pro`}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-center font-mono tabular-nums text-[11px]">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="text-left py-1.5 pr-3">SPLIT</th>
                          {cols.map(col => (
                            <th key={col.label} className="py-1.5 px-2 whitespace-nowrap">{col.label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="text-slate-100 border-b border-slate-800/70">
                          <td className="text-left py-2 pr-3 font-bold text-amber-300">SEASON</td>
                          {cols.map(col => (
                            <td key={col.label} className="py-2 px-2">{col.sea}</td>
                          ))}
                        </tr>
                        <tr className="text-emerald-300 font-bold">
                          <td className="text-left py-2 pr-3">CAREER</td>
                          {cols.map(col => (
                            <td key={col.label} className="py-2 px-2">{col.car}</td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2">
              {confirmReleaseId === selectedPlayer.id ? (
                <>
                  <button
                    onClick={() => handleReleasePlayer(selectedPlayer)}
                    className="min-h-[44px] flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs font-athletic transition"
                  >
                    CONFIRM RELEASE (+${selectedPlayer.contractSalary}M CAP)
                  </button>
                  <button
                    onClick={() => setConfirmReleaseId(null)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs font-athletic transition"
                  >
                    CANCEL
                  </button>
                </>
              ) : (
                <button
                  onClick={() => handleReleasePlayer(selectedPlayer)}
                  className="min-h-[44px] flex-1 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border-2 border-rose-500/35 text-rose-400 font-bold text-xs font-athletic transition flex items-center justify-center gap-1.5"
                >
                  <UserX className="w-4 h-4" />
                  <span>RELEASE TO FREE AGENCY</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
