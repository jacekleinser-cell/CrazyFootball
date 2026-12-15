import React, { useState, useRef, useEffect } from 'react';
import { DraftPick, GameDifficulty, Player, Team, TeamStanding, MAX_ROSTER_SIZE } from '../types';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { ArrowLeft, ArrowRightLeft, ChevronDown, Search, Check, Users, BatteryCharging, Inbox, X, RefreshCw, TrendingUp, Lock, AlertTriangle } from 'lucide-react';
import confetti from 'canvas-confetti';

interface TradeViewProps {
  userTeam: Team;
  allTeams: Team[];
  standings?: Record<string, TeamStanding>;
  currentWeek?: number;
  difficulty?: GameDifficulty;
  onInspectTeam?: (team: Team) => void;
  onTradeCompleted: (userTeam: Team, targetTeam: Team) => void;
  onBack: () => void;
}

export interface IncomingOffer {
  id: string;
  fromTeam: Team;
  offeredPlayers: Player[];
  offeredPicks: DraftPick[];
  requestedPlayers: Player[];
  requestedPicks: DraftPick[];
  note: string;
}

const DIVISION_ORDER: { conference: 'AFC' | 'NFC'; division: 'EAST' | 'NORTH' | 'SOUTH' | 'WEST'; label: string }[] = [
  { conference: 'AFC', division: 'EAST', label: 'AFC EAST' },
  { conference: 'AFC', division: 'NORTH', label: 'AFC NORTH' },
  { conference: 'AFC', division: 'SOUTH', label: 'AFC SOUTH' },
  { conference: 'AFC', division: 'WEST', label: 'AFC WEST' },
  { conference: 'NFC', division: 'EAST', label: 'NFC EAST' },
  { conference: 'NFC', division: 'NORTH', label: 'NFC NORTH' },
  { conference: 'NFC', division: 'SOUTH', label: 'NFC SOUTH' },
  { conference: 'NFC', division: 'WEST', label: 'NFC WEST' }
];

const getTeamOverall = (team: Team): number => {
  if (!team.roster.length) return 75;
  return Math.round(team.roster.reduce((sum, p) => sum + p.overall, 0) / team.roster.length);
};

const getTeamWinPct = (teamId: string, standings?: Record<string, TeamStanding>): number => {
  const st = standings?.[teamId];
  if (!st) return 0.5;
  const gp = st.wins + st.losses + st.ties;
  if (gp === 0) return 0.5;
  return (st.wins + st.ties * 0.5) / gp;
};

const getTeamMode = (team: Team, standings?: Record<string, TeamStanding>): 'CONTENDER' | 'REBUILDER' | 'BALANCED' => {
  const pct = getTeamWinPct(team.id, standings);
  const ovr = getTeamOverall(team);
  if (pct >= 0.56 || (pct >= 0.5 && ovr >= 82)) return 'CONTENDER';
  if (pct <= 0.39 || (pct < 0.45 && ovr <= 77)) return 'REBUILDER';
  return 'BALANCED';
};

export const getTeamNeeds = (team: Team): string[] => {
  const needs: string[] = [];
  const roster = team.roster || [];

  // 1. Quarterback:
  // QB is a single-starter franchise position. A team NEVER needs a QB if they
  // already have a franchise/starting QB (74+ OVR) or a promising young talent (age <= 25, POT >= 76),
  // even if they are temporarily sidelined with a short-term injury.
  const allQbs = roster.filter(p => p.position === 'QB');
  const hasGoodQb = allQbs.some(
    p => p.overall >= 74 || (p.age <= 25 && p.potential >= 76)
  );
  if (!hasGoodQb) {
    needs.push('QB');
  }

  // 2. Running Back:
  // Need RB if the top RB is below 76 or has 0 active RBs
  const allRbs = roster.filter(p => p.position === 'RB');
  const bestRbOvr = allRbs.reduce((max, p) => Math.max(max, p.overall), 0);
  if (allRbs.length === 0 || bestRbOvr < 76) {
    needs.push('RB');
  }

  // 3. Wide Receiver:
  // Teams start 2-3 WRs. Need WR if fewer than 2 WRs or top 2 WRs average below 75 OVR
  const allWrs = roster.filter(p => p.position === 'WR').sort((a, b) => b.overall - a.overall);
  if (allWrs.length < 2 || (allWrs[0].overall < 78 && (allWrs[1]?.overall ?? 0) < 74)) {
    needs.push('WR');
  }

  // 4. Tight End:
  // Need TE if best TE is below 74 or 0 TEs
  const allTes = roster.filter(p => p.position === 'TE');
  const bestTeOvr = allTes.reduce((max, p) => Math.max(max, p.overall), 0);
  if (allTes.length === 0 || bestTeOvr < 74) {
    needs.push('TE');
  }

  // 5. Defensive End / Pass Rusher:
  // Multiple starters. Need DE if fewer than 2 DEs or best DE is below 76
  const allDes = roster.filter(p => p.position === 'DE').sort((a, b) => b.overall - a.overall);
  if (allDes.length < 2 || (allDes[0]?.overall ?? 0) < 76) {
    needs.push('DE');
  }

  // 6. Linebacker:
  // Multiple starters. Need LB if fewer than 2 LBs or best LB is below 76
  const allLbs = roster.filter(p => p.position === 'LB').sort((a, b) => b.overall - a.overall);
  if (allLbs.length < 2 || (allLbs[0]?.overall ?? 0) < 76) {
    needs.push('LB');
  }

  // 7. Cornerback:
  // Starts 2+ CBs. Need CB if fewer than 2 CBs or top 2 CBs average below 76
  const allCbs = roster.filter(p => p.position === 'CB').sort((a, b) => b.overall - a.overall);
  if (allCbs.length < 2 || (allCbs[0]?.overall ?? 0) < 77) {
    needs.push('CB');
  }

  // 8. Safety:
  // Starts 2 Safeties. Need S if fewer than 1 S or best S is below 75
  const allSafeties = roster.filter(p => p.position === 'S');
  const bestSOvr = allSafeties.reduce((max, p) => Math.max(max, p.overall), 0);
  if (allSafeties.length === 0 || bestSOvr < 75) {
    needs.push('S');
  }

  return needs;
};

const getPickValue = (pick: DraftPick, standings?: Record<string, TeamStanding>): number => {
  const origPct = getTeamWinPct(pick.originalTeamId || '', standings);
  const slotMod = origPct <= 0.35 ? 1.24 : origPct >= 0.62 ? 0.85 : 1.0;
  const baseByRound: Record<number, number> = {
    1: 200,
    2: 135,
    3: 88,
    4: 58,
    5: 40,
    6: 28,
    7: 18
  };
  const base = baseByRound[pick.round] ?? 18;
  return Math.round(base * slotMod);
};

const getPickKey = (pick: DraftPick, idx: number): string =>
  pick.id || `${pick.year}-r${pick.round}-${pick.originalTeamId || idx}-${idx}`;

export const TradeView: React.FC<TradeViewProps> = ({
  userTeam,
  allTeams,
  standings,
  currentWeek = 1,
  difficulty = 'Pro',
  onInspectTeam,
  onTradeCompleted,
  onBack
}) => {
  const otherTeams = allTeams.filter(t => t.id !== userTeam.id);
  const [targetTeamId, setTargetTeamId] = useState<string>(otherTeams[0]?.id || '');

  // Tab switcher
  const [activeTab, setActiveTab] = useState<'PROPOSE' | 'INCOMING'>('PROPOSE');

  // Multi-select players & picks
  const [userSelectedPlayerIds, setUserSelectedPlayerIds] = useState<string[]>([]);
  const [targetSelectedPlayerIds, setTargetSelectedPlayerIds] = useState<string[]>([]);
  const [userSelectedPickKeys, setUserSelectedPickKeys] = useState<string[]>([]);
  const [targetSelectedPickKeys, setTargetSelectedPickKeys] = useState<string[]>([]);
  const [tradeMessage, setTradeMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const isTradeDeadlinePassed = currentWeek > 9;
  const isDeadlineWeek = currentWeek === 9;

  // Incoming trade offers from other franchises
  const generateIncomingOffers = (): IncomingOffer[] => {
    if (isTradeDeadlinePassed) return [];
    const list: IncomingOffer[] = [];
    const candidates = otherTeams.filter(t => t.roster.length >= 14);
    if (!candidates.length || userTeam.roster.length < 13) return list;

    const shuffled = [...candidates].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, 3);

    chosen.forEach((cTeam, idx) => {
      const criticalSolePositions = new Set(['QB', 'K', 'P']);
      const tradablePool = cTeam.roster.filter(p => {
        if (p.overall < 73 || p.overall > 89) return false;
        if (criticalSolePositions.has(p.position) && cTeam.roster.filter(x => x.position === p.position).length <= 1) {
          return false;
        }
        return true;
      });
      if (!tradablePool.length) return;
      const offered = tradablePool[Math.floor(Math.random() * tradablePool.length)];

      const userPool = userTeam.roster.filter((p, i) => {
        if (i === 0) return false;
        if (criticalSolePositions.has(p.position) && userTeam.roster.filter(x => x.position === p.position).length <= 1) {
          return false;
        }
        return true;
      });
      const requested = userPool[Math.floor(Math.random() * userPool.length)] || userTeam.roster[userTeam.roster.length - 1];
      if (!requested || !offered) return;

      const cPicks = cTeam.draftPicks || [];
      const offeredPick = idx === 0 && cPicks.length > 0 ? cPicks[Math.floor(Math.random() * cPicks.length)] : undefined;

      const uPicks = userTeam.draftPicks || [];
      const requestedPick = idx === 1 && uPicks.length > 0 ? uPicks[Math.floor(Math.random() * uPicks.length)] : undefined;

      const notes = [
        `"We're looking to bolster our ${requested.position} depth and are prepared to send ${offered.position} ${formatPlayerName(offered)} (${offered.overall} OVR)${offeredPick ? ` plus a Rnd ${offeredPick.round} pick` : ''}."`,
        `"Our coaching staff believes ${formatPlayerName(requested)} fits our scheme perfectly. Take a look at this offer."`,
        `"Need a reliable playmaker? We are offering ${formatPlayerName(offered)} (${offered.overall} OVR). Let's make this deal happen."`
      ];

      list.push({
        id: `offer-${cTeam.id}-${idx}-${Date.now()}`,
        fromTeam: cTeam,
        offeredPlayers: [offered],
        offeredPicks: offeredPick ? [offeredPick] : [],
        requestedPlayers: [requested],
        requestedPicks: requestedPick ? [requestedPick] : [],
        note: notes[idx % notes.length]
      });
    });

    return list;
  };

  const [incomingOffers, setIncomingOffers] = useState<IncomingOffer[]>(() => generateIncomingOffers());

  const handleRefreshOffers = () => {
    if (isTradeDeadlinePassed) return;
    audio.playClick();
    setIncomingOffers(generateIncomingOffers());
    setTradeMessage({ ok: true, text: 'Scouted fresh incoming trade offers from NFL front offices!' });
  };

  const handleAcceptIncomingOffer = (offer: IncomingOffer) => {
    if (isTradeDeadlinePassed) {
      audio.playClick();
      setTradeMessage({ ok: false, text: 'TRADE DEADLINE CLOSED: Trades are only allowed during the first 9 weeks.' });
      return;
    }
    const projectedUserCount = userTeam.roster.length - offer.requestedPlayers.length + offer.offeredPlayers.length;
    if (projectedUserCount > MAX_ROSTER_SIZE) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `ROSTER LIMIT: Accepting this trade would give you ${projectedUserCount} players (max ${MAX_ROSTER_SIZE}). Release or trade away a player first!`
      });
      return;
    }
    if (projectedUserCount < 12) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `ROSTER MINIMUM: Accepting this trade would leave you below 12 players.`
      });
      return;
    }

    const projectedCpuCount = offer.fromTeam.roster.length - offer.offeredPlayers.length + offer.requestedPlayers.length;
    if (projectedCpuCount > MAX_ROSTER_SIZE || projectedCpuCount < 12) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `${offer.fromTeam.abbreviation} ROSTER LIMIT: Deal would put ${offer.fromTeam.abbreviation} outside 12–${MAX_ROSTER_SIZE} players.`
      });
      return;
    }

    const currentPayroll = userTeam.roster.reduce((sum, p) => sum + p.contractSalary, 0);
    const outSal = offer.requestedPlayers.reduce((sum, p) => sum + p.contractSalary, 0);
    const inSal = offer.offeredPlayers.reduce((sum, p) => sum + p.contractSalary, 0);
    const postCap = userTeam.salaryCap - (currentPayroll - outSal + inSal);

    if (postCap < 0) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `CAP VIOLATION: Deal would put you $${Math.abs(postCap).toFixed(1)}M over the Salary Cap!`
      });
      return;
    }

    const cpuPayroll = offer.fromTeam.roster.reduce((sum, p) => sum + p.contractSalary, 0);
    const postCpuCap = offer.fromTeam.salaryCap - (cpuPayroll - inSal + outSal);
    if (postCpuCap < 0) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `CPU CAP BLOCK: Deal would push ${offer.fromTeam.abbreviation} $${Math.abs(postCpuCap).toFixed(1)}M over their Salary Cap.`
      });
      return;
    }

    for (const pos of ['QB', 'K', 'P'] as const) {
      const uAfter =
        userTeam.roster.filter(p => p.position === pos && !offer.requestedPlayers.some(rp => rp.id === p.id)).length +
        offer.offeredPlayers.filter(p => p.position === pos).length;
      if (userTeam.roster.some(p => p.position === pos) && uAfter === 0) {
        audio.playClick();
        setTradeMessage({
          ok: false,
          text: `ROSTER REQUIREMENT: You cannot trade away your only ${pos} without acquiring a ${pos} back.`
        });
        return;
      }
      const cAfter =
        offer.fromTeam.roster.filter(p => p.position === pos && !offer.offeredPlayers.some(op => op.id === p.id)).length +
        offer.requestedPlayers.filter(p => p.position === pos).length;
      if (offer.fromTeam.roster.some(p => p.position === pos) && cAfter === 0) {
        audio.playClick();
        setTradeMessage({
          ok: false,
          text: `${offer.fromTeam.abbreviation} ROSTER BLOCK: ${offer.fromTeam.abbreviation} cannot move their sole ${pos}.`
        });
        return;
      }
    }

    audio.playSelect();
    confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });

    // Incoming players go to bench by default so starting lineup is preserved
    const benchedIncoming = offer.offeredPlayers.map(p => ({ ...p, isBenched: true }));
    const updatedUserRoster = userTeam.roster
      .filter(p => !offer.requestedPlayers.some(rp => rp.id === p.id))
      .concat(benchedIncoming);

    const updatedCpuRoster = offer.fromTeam.roster
      .filter(p => !offer.offeredPlayers.some(op => op.id === p.id))
      .concat(offer.requestedPlayers);

    const updatedUserPicks = (userTeam.draftPicks || [])
      .filter(pk => !offer.requestedPicks.some(rp => rp.id === pk.id))
      .concat(offer.offeredPicks);

    const updatedCpuPicks = (offer.fromTeam.draftPicks || [])
      .filter(pk => !offer.offeredPicks.some(op => op.id === pk.id))
      .concat(offer.requestedPicks);

    onTradeCompleted(
      { ...userTeam, roster: updatedUserRoster, draftPicks: updatedUserPicks },
      { ...offer.fromTeam, roster: updatedCpuRoster, draftPicks: updatedCpuPicks }
    );

    setIncomingOffers(prev => prev.filter(o => o.id !== offer.id));
    setTradeMessage({
      ok: true,
      text: `TRADE COMPLETED with ${offer.fromTeam.city} ${offer.fromTeam.name}! Acquired players are placed on bench depth.`
    });
  };

  const handleDeclineIncomingOffer = (offerId: string) => {
    audio.playWhistle();
    setIncomingOffers(prev => prev.filter(o => o.id !== offerId));
    setTradeMessage({
      ok: false,
      text: 'Declined incoming trade offer.'
    });
  };

  // Custom Trading Partner Picker state (sorted by Division!)
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerConfFilter, setPartnerConfFilter] = useState<'ALL' | 'AFC' | 'NFC'>('ALL');
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setIsPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const targetTeam = otherTeams.find(t => t.id === targetTeamId) || otherTeams[0];
  const targetMode = targetTeam ? getTeamMode(targetTeam, standings) : 'BALANCED';
  const targetNeeds = targetTeam ? getTeamNeeds(targetTeam) : [];
  const userNeeds = getTeamNeeds(userTeam);

  const calculatePlayerValue = (p: Player, evaluatingForTeam?: Team): number => {
    const ageFactor = Math.max(0.52, 1.38 - (p.age - 21) * 0.048);
    const contractSurplus = Math.max(-22, Math.min(24, (p.overall - 72) * 1.15 - p.contractSalary * 0.9));
    let val = (p.overall * 1.55 + p.potential * 0.78) * ageFactor + contractSurplus;

    // Positional value weight (QBs & pass rushers command real NFL trade market premiums)
    if (p.position === 'QB') val *= 1.18;
    else if (['DE', 'CB', 'WR'].includes(p.position)) val *= 1.07;

    if (evaluatingForTeam) {
      const evMode = getTeamMode(evaluatingForTeam, standings);
      const evNeeds = getTeamNeeds(evaluatingForTeam);
      if (evNeeds.includes(p.position)) val *= 1.18; // Fills genuine roster hole
      if (evMode === 'REBUILDER' && p.age <= 24 && p.potential >= 82) val *= 1.15;
      if (evMode === 'REBUILDER' && p.age >= 29) val *= 0.84;
      if (evMode === 'CONTENDER' && p.overall >= 83 && p.age <= 31) val *= 1.12;
      if (p.overall >= 90 && evaluatingForTeam.id === targetTeam?.id) val *= 1.2; // Franchise cornerstone tax
    }

    return Math.max(12, Math.round(val));
  };

  const userOfferedPlayers = userTeam.roster.filter(p => userSelectedPlayerIds.includes(p.id));
  const targetRequestedPlayers = (targetTeam?.roster || []).filter(p => targetSelectedPlayerIds.includes(p.id));

  const userPicksList = userTeam.draftPicks || [];
  const targetPicksList = targetTeam?.draftPicks || [];

  const userOfferedPicks = userPicksList.filter((pk, idx) => userSelectedPickKeys.includes(getPickKey(pk, idx)));
  const targetRequestedPicks = targetPicksList.filter((pk, idx) => targetSelectedPickKeys.includes(getPickKey(pk, idx)));

  const pickMultForTarget = targetMode === 'REBUILDER' ? 1.18 : targetMode === 'CONTENDER' ? 0.94 : 1.0;

  const userValue =
    userOfferedPlayers.reduce((sum, p) => sum + calculatePlayerValue(p, targetTeam), 0) +
    Math.round(userOfferedPicks.reduce((sum, pk) => sum + getPickValue(pk, standings), 0) * pickMultForTarget);

  const targetValue =
    targetRequestedPlayers.reduce((sum, p) => sum + calculatePlayerValue(p, targetTeam), 0) +
    targetRequestedPicks.reduce((sum, pk) => sum + getPickValue(pk, standings), 0);

  // Difficulty-scaled GM Trade Battery!
  const getDifficultyTradeConfig = (diff: GameDifficulty) => {
    const d = diff as string;
    if (d === 'Rookie' || d === 'Easy') return { tolerance: 42, label: 'Rookie (Forgiving GM)' };
    if (d === 'All-Star' || d === 'Hard') return { tolerance: -15, label: 'All-Star (Tough GM)' };
    if (d === 'Legend' || d === 'Expert') return { tolerance: -32, label: 'Legend (Strict GM)' };
    return { tolerance: 12, label: 'Pro (Realistic NFL GM)' };
  };

  const tradeConfig = getDifficultyTradeConfig(difficulty);
  const gmBias = targetTeam ? ((targetTeam.id.charCodeAt(0) * 3) % 11) - 5 : 0;
  const effectiveThreshold = Math.max(12, targetValue - tradeConfig.tolerance + gmBias);

  const hasSelection =
    (userOfferedPlayers.length + userOfferedPicks.length > 0) &&
    (targetRequestedPlayers.length + targetRequestedPicks.length > 0);

  // Battery Percentage (0 to 100)
  const rawRatio = targetValue === 0
    ? (userValue > 0 ? 1 : 0)
    : userValue / Math.max(1, effectiveThreshold);
  const batteryPercent = !hasSelection ? 0 : Math.min(100, Math.max(8, Math.round(rawRatio * 82)));
  const activeBars = Math.round((batteryPercent / 100) * 8);

  const getBatteryStatus = () => {
    if (!hasSelection) return { label: 'SELECT ASSETS', color: 'text-slate-400', barColor: 'bg-slate-600' };
    if (batteryPercent >= 84) return { label: 'DEAL READY!', color: 'text-emerald-400', barColor: 'bg-emerald-400' };
    if (batteryPercent >= 64) return { label: 'CLOSE — ADD A SWEETENER', color: 'text-amber-300', barColor: 'bg-amber-400' };
    if (batteryPercent >= 40) return { label: 'LOW INTEREST', color: 'text-orange-400', barColor: 'bg-orange-500' };
    return { label: 'GM REJECTS', color: 'text-rose-400', barColor: 'bg-rose-500' };
  };
  const batteryInfo = getBatteryStatus();

  // Salary cap check on user's side
  const userPayroll = userTeam.roster.reduce((sum, p) => sum + p.contractSalary, 0);
  const incomingSal = targetRequestedPlayers.reduce((sum, p) => sum + p.contractSalary, 0);
  const outgoingSal = userOfferedPlayers.reduce((sum, p) => sum + p.contractSalary, 0);
  const projectedUserCapSpace = userTeam.salaryCap - (userPayroll - outgoingSal + incomingSal);

  const toggleItem = (list: string[], id: string, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    audio.playClick();
    setTradeMessage(null);
    setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  };

  const handleProposeTrade = () => {
    if (isTradeDeadlinePassed) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `TRADE DEADLINE CLOSED: Trading is only permitted through Week 9 (currently Week ${currentWeek}).`
      });
      return;
    }
    if (!hasSelection || !targetTeam) return;

    if (projectedUserCapSpace < 0) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `CAP VIOLATION: Incoming salary puts ${userTeam.abbreviation} $${Math.abs(projectedUserCapSpace).toFixed(1)}M over the $${userTeam.salaryCap}M Salary Cap!`
      });
      return;
    }

    const projectedCount = userTeam.roster.length - userOfferedPlayers.length + targetRequestedPlayers.length;
    if (projectedCount > MAX_ROSTER_SIZE) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `ROSTER LIMIT: Deal would put you at ${projectedCount} players (max ${MAX_ROSTER_SIZE}). Offer more players in the trade to clear space!`
      });
      return;
    }

    if (projectedCount < 12) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `ROSTER MINIMUM: You need at least 12 active players on your roster after a trade.`
      });
      return;
    }

    const projectedTargetCount = targetTeam.roster.length - targetRequestedPlayers.length + userOfferedPlayers.length;
    if (projectedTargetCount > MAX_ROSTER_SIZE) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `${targetTeam.abbreviation} ROSTER LIMIT: Deal would put ${targetTeam.abbreviation} at ${projectedTargetCount} players (max ${MAX_ROSTER_SIZE}).`
      });
      return;
    }
    if (projectedTargetCount < 12) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `${targetTeam.abbreviation} ROSTER MINIMUM: ${targetTeam.abbreviation} must keep at least 12 players.`
      });
      return;
    }

    const targetPayroll = targetTeam.roster.reduce((sum, p) => sum + p.contractSalary, 0);
    const projectedTargetCapSpace = targetTeam.salaryCap - (targetPayroll - incomingSal + outgoingSal);
    if (projectedTargetCapSpace < 0) {
      audio.playClick();
      setTradeMessage({
        ok: false,
        text: `CPU CAP BLOCK: Deal would put ${targetTeam.abbreviation} $${Math.abs(projectedTargetCapSpace).toFixed(1)}M over their $${targetTeam.salaryCap}M Salary Cap!`
      });
      return;
    }

    for (const pos of ['QB', 'K', 'P'] as const) {
      const userPosAfter =
        userTeam.roster.filter(p => p.position === pos && !userSelectedPlayerIds.includes(p.id)).length +
        targetRequestedPlayers.filter(p => p.position === pos).length;
      if (userTeam.roster.some(p => p.position === pos) && userPosAfter === 0) {
        audio.playClick();
        setTradeMessage({
          ok: false,
          text: `ROSTER REQUIREMENT: You cannot trade away your only ${pos} without getting a ${pos} in return.`
        });
        return;
      }
      const targetPosAfter =
        targetTeam.roster.filter(p => p.position === pos && !targetSelectedPlayerIds.includes(p.id)).length +
        userOfferedPlayers.filter(p => p.position === pos).length;
      if (targetTeam.roster.some(p => p.position === pos) && targetPosAfter === 0) {
        audio.playClick();
        setTradeMessage({
          ok: false,
          text: `GM PROTECTION: ${targetTeam.abbreviation} will not leave their roster with zero ${pos}s.`
        });
        return;
      }
    }

    audio.playClick();
    const borderlineRoll = batteryPercent >= 72 && Math.random() < 0.4;
    if (batteryPercent >= 82 || borderlineRoll) {
      audio.playSelect();
      const benchedIncoming = targetRequestedPlayers.map(p => ({ ...p, isBenched: true }));
      const updatedUserRoster = userTeam.roster
        .filter(p => !userSelectedPlayerIds.includes(p.id))
        .concat(benchedIncoming);
      const updatedTargetRoster = targetTeam.roster
        .filter(p => !targetSelectedPlayerIds.includes(p.id))
        .concat(userOfferedPlayers);

      const updatedUserPicks = userPicksList
        .filter((pk, idx) => !userSelectedPickKeys.includes(getPickKey(pk, idx)))
        .concat(targetRequestedPicks);
      const updatedTargetPicks = targetPicksList
        .filter((pk, idx) => !targetSelectedPickKeys.includes(getPickKey(pk, idx)))
        .concat(userOfferedPicks);

      onTradeCompleted(
        { ...userTeam, roster: updatedUserRoster, draftPicks: updatedUserPicks },
        { ...targetTeam, roster: updatedTargetRoster, draftPicks: updatedTargetPicks }
      );

      setUserSelectedPlayerIds([]);
      setTargetSelectedPlayerIds([]);
      setUserSelectedPickKeys([]);
      setTargetSelectedPickKeys([]);
      setTradeMessage({
        ok: true,
        text: `TRADE ACCEPTED! ${targetTeam.city} ${targetTeam.name} agreed to the deal (${difficulty} difficulty GM). Acquired players are placed on bench depth.`
      });
    } else {
      audio.playWhistle();
      const gap = Math.max(5, effectiveThreshold - userValue);
      setTradeMessage({
        ok: false,
        text: `TRADE DECLINED. ${targetTeam.abbreviation} GM: "Charge the battery a bit more — add a depth player or draft pick (~${gap} value short)."`
      });
    }
  };

  // Filter & Group Partner Teams by Division
  const matchesSearch = (t: Team) => {
    if (partnerConfFilter !== 'ALL' && t.conference !== partnerConfFilter) return false;
    if (!partnerSearch.trim()) return true;
    const q = partnerSearch.trim().toLowerCase();
    return (
      t.city.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      t.abbreviation.toLowerCase().includes(q) ||
      `${t.conference} ${t.division}`.toLowerCase().includes(q)
    );
  };

  const divisionGroups = DIVISION_ORDER.map(div => ({
    ...div,
    teams: otherTeams.filter(t => t.conference === div.conference && t.division === div.division && matchesSearch(t))
  })).filter(g => g.teams.length > 0);

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-5 p-5 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-sky-400" />
              <h1 className="text-2xl font-black font-athletic text-white">TRADE MACHINE</h1>
            </div>
            <div className="text-xs text-slate-400">
              Division-Sorted Franchises · Multi-Player &amp; Draft Pick Deals · Difficulty: <strong className="text-amber-300">{tradeConfig.label}</strong>
            </div>
          </div>
        </div>

        {/* Tab Switcher & Roster Counter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => { audio.playClick(); setActiveTab('PROPOSE'); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold font-athletic flex items-center gap-1.5 transition ${
                activeTab === 'PROPOSE' ? 'bg-sky-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>PROPOSE TRADE</span>
            </button>
            <button
              type="button"
              onClick={() => { audio.playClick(); setActiveTab('INCOMING'); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold font-athletic flex items-center gap-1.5 transition ${
                activeTab === 'INCOMING' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>OFFERS</span>
              {incomingOffers.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold">
                  {incomingOffers.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono">
            <Users className="w-4 h-4 text-slate-400" />
            <span className="text-slate-400">Roster:</span>
            <strong className={userTeam.roster.length >= MAX_ROSTER_SIZE ? 'text-rose-400' : 'text-emerald-400'}>
              {userTeam.roster.length}/{MAX_ROSTER_SIZE}
            </strong>
          </div>
        </div>
      </div>

      {isTradeDeadlinePassed ? (
        <div className="p-5 rounded-2xl bg-rose-500/10 border-2 border-rose-500/40 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-6 h-6 text-rose-400 shrink-0" />
            <div>
              <div className="text-sm font-black font-athletic text-rose-300 uppercase">
                NFL TRADE DEADLINE PASSED (WEEKS 1–9 ONLY · CURRENTLY WEEK {currentWeek})
              </div>
              <div className="text-xs text-slate-300">
                Front offices are locked from executing trades after Week 9. Trading re-opens at the start of next season!
              </div>
            </div>
          </div>
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold font-athletic transition"
          >
            RETURN TO HUB
          </button>
        </div>
      ) : isDeadlineWeek && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/60 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="text-xs font-bold text-amber-200">
            FINAL TRADE DEADLINE WEEK (WEEK 9): All trades lock as soon as Week 9 concludes!
          </div>
        </div>
      )}

      {tradeMessage && (
        <div className={`p-4 rounded-xl border text-xs font-bold font-athletic ${
          tradeMessage.ok
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
        }`}>
          {tradeMessage.text}
        </div>
      )}

      {isTradeDeadlinePassed ? null : activeTab === 'INCOMING' ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2">
              <Inbox className="w-5 h-5 text-amber-400" />
              <div className="text-sm font-bold text-white font-athletic">
                NFL CPU TRADE PROPOSALS ({incomingOffers.length} PENDING)
              </div>
            </div>
            <button
              onClick={handleRefreshOffers}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold font-athletic flex items-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>SCOUT NEW OFFERS</span>
            </button>
          </div>

          {incomingOffers.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-900/40 border border-slate-800 space-y-3">
              <p className="text-sm text-slate-400">No pending trade offers right now.</p>
              <button
                onClick={handleRefreshOffers}
                className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic"
              >
                REQUEST PROPOSALS FROM OTHER TEAMS
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {incomingOffers.map(offer => (
                <div key={offer.id} className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center font-black font-athletic text-sm shadow"
                        style={{
                          backgroundColor: offer.fromTeam.colors.primary,
                          color: offer.fromTeam.colors.text,
                          border: `1.5px solid ${offer.fromTeam.colors.accent}`
                        }}
                      >
                        {offer.fromTeam.abbreviation}
                      </div>
                      <div>
                        <div className="font-bold text-white text-sm">
                          {offer.fromTeam.city} {offer.fromTeam.name} Front Office
                        </div>
                        <div className="text-xs text-slate-400 italic">
                          {offer.note}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleAcceptIncomingOffer(offer)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 shadow transition"
                      >
                        <Check className="w-4 h-4" />
                        <span>ACCEPT TRADE</span>
                      </button>
                      <button
                        onClick={() => handleDeclineIncomingOffer(offer.id)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-rose-300 text-xs font-bold font-athletic flex items-center gap-1 transition"
                      >
                        <X className="w-4 h-4" />
                        <span>DECLINE</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                      <div className="text-[10px] font-pixel text-emerald-400 uppercase">
                        YOU RECEIVE (PLACED ON BENCH)
                      </div>
                      {offer.offeredPlayers.map(p => (
                        <div key={p.id} className="flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-white">{formatPlayerName(p)}</span>
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-pixel">{p.position}</span>
                          </div>
                          <span className="font-mono font-bold text-emerald-400">{p.overall} OVR · ${p.contractSalary}M</span>
                        </div>
                      ))}
                      {offer.offeredPicks.map((pk, idx) => (
                        <div key={idx} className="text-xs font-mono text-emerald-300">
                          + {pk.year} Round {pk.round} Draft Pick
                        </div>
                      ))}
                    </div>

                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                      <div className="text-[10px] font-pixel text-rose-400 uppercase">
                        YOU SEND
                      </div>
                      {offer.requestedPlayers.map(p => (
                        <div key={p.id} className="flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-white">{formatPlayerName(p)}</span>
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-pixel">{p.position}</span>
                          </div>
                          <span className="font-mono font-bold text-slate-300">{p.overall} OVR · ${p.contractSalary}M</span>
                        </div>
                      ))}
                      {offer.requestedPicks.map((pk, idx) => (
                        <div key={idx} className="text-xs font-mono text-rose-300">
                          - {pk.year} Round {pk.round} Draft Pick
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Custom Styled Division-Sorted Trading Partner Picker Bar */}
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-pixel uppercase text-slate-400 mb-1">SELECTED TRADING PARTNER</div>
              <div className="text-xs text-slate-400">Choose any franchise from any division to negotiate directly</div>
            </div>
            <div className="relative" ref={pickerRef}>
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setIsPickerOpen(prev => !prev);
                }}
                className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-850 border border-slate-700 hover:border-amber-400/70 transition min-w-[280px] shadow-md"
              >
                {targetTeam && (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs font-athletic shrink-0 shadow"
                      style={{
                        backgroundColor: targetTeam.colors.primary,
                        color: targetTeam.colors.text,
                        border: `1.5px solid ${targetTeam.colors.accent}`
                      }}
                    >
                      {targetTeam.abbreviation}
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {targetTeam.city} {targetTeam.name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {targetTeam.conference} {targetTeam.division} · OVR {getTeamOverall(targetTeam)}
                      </div>
                    </div>
                  </div>
                )}
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isPickerOpen ? 'rotate-180 text-amber-400' : ''}`} />
              </button>

          {isPickerOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl z-40 overflow-hidden">
              <div className="p-3 border-b border-slate-800 space-y-2.5 bg-slate-950/60">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={partnerSearch}
                    onChange={e => setPartnerSearch(e.target.value)}
                    placeholder="Search team or division (e.g. NFC North)..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {(['ALL', 'AFC', 'NFC'] as const).map(conf => (
                    <button
                      key={conf}
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setPartnerConfFilter(conf);
                      }}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold font-athletic transition ${
                        partnerConfFilter === conf
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {conf === 'ALL' ? 'ALL DIVISIONS' : conf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto">
                {divisionGroups.map(group => (
                  <div key={group.label}>
                    <div className="sticky top-0 px-3.5 py-1.5 bg-slate-950 border-y border-slate-800/90 text-[10px] font-pixel text-amber-400 tracking-wider z-10">
                      {group.label}
                    </div>
                    <div className="divide-y divide-slate-800/60">
                      {group.teams.map(t => {
                        const active = t.id === targetTeam?.id;
                        const teamOvr = getTeamOverall(t);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              setTargetTeamId(t.id);
                              setTargetSelectedPlayerIds([]);
                              setTargetSelectedPickKeys([]);
                              setTradeMessage(null);
                              setIsPickerOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                              active ? 'bg-amber-500/15' : 'hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs font-athletic shrink-0"
                                style={{
                                  backgroundColor: t.colors.primary,
                                  color: t.colors.text,
                                  border: `1.5px solid ${t.colors.accent}`
                                }}
                              >
                                {t.abbreviation}
                              </div>
                              <div className="min-w-0">
                                <div className={`text-xs font-bold truncate ${active ? 'text-amber-300' : 'text-white'}`}>
                                  {t.city} {t.name}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono">
                                  Picks: {(t.draftPicks || []).length}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[11px] font-bold tabular-nums">
                                {teamOvr} OVR
                              </span>
                              {active && <Check className="w-3.5 h-3.5 text-amber-400" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {divisionGroups.length === 0 && (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No matching franchises found.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Realistic GM Market Context & Trade Battery Meter */}
      <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BatteryCharging className={`w-5 h-5 ${batteryInfo.color}`} />
            <div>
              <div className="text-[10px] font-pixel text-slate-400 uppercase">GM TRADE BATTERY ({difficulty.toUpperCase()})</div>
              <div className={`text-sm font-black font-athletic ${batteryInfo.color}`}>
                {batteryInfo.label} {hasSelection ? `(${batteryPercent}% CHARGED)` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1.5 rounded-xl bg-slate-950 border-2 border-slate-700 shadow-inner">
              {Array.from({ length: 8 }).map((_, i) => {
                const lit = i < activeBars;
                return (
                  <div
                    key={i}
                    className={`w-5 sm:w-6 h-5 rounded-sm transition-all ${
                      lit ? batteryInfo.barColor : 'bg-slate-800/70'
                    }`}
                  />
                );
              })}
            </div>
            <div className="w-1.5 h-4 rounded-r bg-slate-600" />
          </div>

          <div className="text-xs font-mono text-slate-400 tabular-nums">
            Cap After Trade:{' '}
            <strong className={projectedUserCapSpace >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              ${projectedUserCapSpace.toFixed(1)}M
            </strong>
          </div>
        </div>

        {targetTeam && (
          <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded font-pixel text-[9px] ${
                targetMode === 'CONTENDER'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : targetMode === 'REBUILDER'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-slate-800 text-slate-300'
              }`}>
                <TrendingUp className="w-3 h-3 inline mr-1" />
                {targetTeam.abbreviation}: {targetMode}
              </span>
              <span className="text-slate-400">
                {targetMode === 'REBUILDER'
                  ? 'Values Draft Picks (+18%) & Young Talent (<=24)'
                  : targetMode === 'CONTENDER'
                    ? 'Seeking Win-Now Starters (83+ OVR)'
                    : 'Balanced Cap & Positional Value'}
              </span>
            </div>
            <div className="text-slate-400 font-mono">
              {targetTeam.abbreviation} Needs:{' '}
              <strong className="text-amber-300">
                {targetNeeds.length > 0 ? targetNeeds.slice(0, 4).join(', ') : 'Best Player Available'}
              </strong>
              {' · '}
              Your Needs:{' '}
              <strong className="text-emerald-300">
                {userNeeds.length > 0 ? userNeeds.slice(0, 3).join(', ') : 'Depth'}
              </strong>
            </div>
          </div>
        )}
      </div>

      {tradeMessage && (
        <div className={`p-4 rounded-xl border text-xs font-bold font-athletic ${
          tradeMessage.ok
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
        }`}>
          {tradeMessage.text}
        </div>
      )}

      {/* Trade Workbench Two-Column */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* User Team Side */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-amber-400 font-pixel uppercase">
                {userTeam.name} OFFER
              </span>
              {onInspectTeam && (
                <button
                  onClick={() => { audio.playClick(); onInspectTeam(userTeam); }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 font-semibold flex items-center gap-1"
                >
                  <Users className="w-3 h-3 text-amber-400" />
                  <span>Roster</span>
                </button>
              )}
            </div>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Selected: <strong className="text-amber-400">{userOfferedPlayers.length + userOfferedPicks.length} Assets ({userValue} pts)</strong>
            </span>
          </div>

          {/* User Draft Picks Row */}
          {userPicksList.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-800/70">
              {userPicksList.map((pk, idx) => {
                const key = getPickKey(pk, idx);
                const selected = userSelectedPickKeys.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleItem(userSelectedPickKeys, key, setUserSelectedPickKeys)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition ${
                      selected
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {pk.year} Rnd {pk.round} ({getPickValue(pk, standings)})
                  </button>
                );
              })}
            </div>
          )}

          <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
            {userTeam.roster.map(p => {
              const isSelected = userSelectedPlayerIds.includes(p.id);
              const val = calculatePlayerValue(p, targetTeam);
              const fitsTargetNeed = targetNeeds.includes(p.position);
              return (
                <div
                  key={p.id}
                  onClick={() => toggleItem(userSelectedPlayerIds, p.id, setUserSelectedPlayerIds)}
                  className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/20'
                      : 'border-slate-800 bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="px-1.5 py-0.5 rounded font-pixel text-[9px] bg-slate-800 text-amber-400">
                      {p.position}
                    </span>
                    <div>
                      <div className="font-bold text-white text-xs">{formatPlayerName(p)}</div>
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                        OVR: {p.overall} · Age: {p.age} · ${p.contractSalary}M
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {fitsTargetNeed && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-pixel text-[8px]">
                        NEED
                      </span>
                    )}
                    <span className="text-xs font-mono font-bold text-slate-300 tabular-nums">{val} pts</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Target Team Side */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-sky-400 font-pixel uppercase">
                {targetTeam?.name} REQUEST
              </span>
              {onInspectTeam && targetTeam && (
                <button
                  onClick={() => { audio.playClick(); onInspectTeam(targetTeam); }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-sky-300 font-semibold flex items-center gap-1"
                >
                  <Users className="w-3 h-3 text-sky-400" />
                  <span>View Roster</span>
                </button>
              )}
            </div>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Selected: <strong className="text-sky-400">{targetRequestedPlayers.length + targetRequestedPicks.length} Assets ({targetValue} pts)</strong>
            </span>
          </div>

          {/* Target Draft Picks Row */}
          {targetPicksList.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-800/70">
              {targetPicksList.map((pk, idx) => {
                const key = getPickKey(pk, idx);
                const selected = targetSelectedPickKeys.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleItem(targetSelectedPickKeys, key, setTargetSelectedPickKeys)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition ${
                      selected
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {pk.year} Rnd {pk.round} ({getPickValue(pk, standings)})
                  </button>
                );
              })}
            </div>
          )}

          <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
            {targetTeam?.roster.map(p => {
              const isSelected = targetSelectedPlayerIds.includes(p.id);
              const val = calculatePlayerValue(p, targetTeam);
              const fitsUserNeed = userNeeds.includes(p.position);
              return (
                <div
                  key={p.id}
                  onClick={() => toggleItem(targetSelectedPlayerIds, p.id, setTargetSelectedPlayerIds)}
                  className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/20'
                      : 'border-slate-800 bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="px-1.5 py-0.5 rounded font-pixel text-[9px] bg-slate-800 text-sky-400">
                      {p.position}
                    </span>
                    <div>
                      <div className="font-bold text-white text-xs">{formatPlayerName(p)}</div>
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                        OVR: {p.overall} · Age: {p.age} · ${p.contractSalary}M
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.overall >= 90 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-pixel text-[8px]">
                        STAR
                      </span>
                    )}
                    {fitsUserNeed && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-pixel text-[8px]">
                        FIT
                      </span>
                    )}
                    <span className="text-xs font-mono font-bold text-slate-300 tabular-nums">{val} pts</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Propose Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          {hasSelection
            ? `Your Offer (${userValue} pts)  ⇄  Request (${targetValue} pts) · Battery: ${batteryPercent}%`
            : 'Select players or draft picks from both teams to charge the Trade Battery'}
        </div>
        <button
          disabled={!hasSelection || isTradeDeadlinePassed}
          onClick={handleProposeTrade}
          className="px-8 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-sm tracking-wider font-athletic transition shadow-xl"
        >
          {isTradeDeadlinePassed ? 'TRADE DEADLINE CLOSED' : 'SUBMIT TRADE PROPOSAL'}
        </button>
      </div>
        </>
      )}
    </div>
  );
};
