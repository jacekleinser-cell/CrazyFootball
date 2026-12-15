import React, { useState, useMemo, useEffect, useRef } from 'react';
import { DraftProspect, generateDraftClass, convertProspectToPlayer } from '../franchise/draft';
import { Team, Player, TeamStanding, MAX_ROSTER_SIZE, CareerSaveData, SavedDraftLogEntry } from '../types';
import { audio } from '../utils/audio';
import { formatPlayerName, formatCrazers } from '../utils/storage';
import { PlayerPortrait } from './PlayerPortrait';
import confetti from 'canvas-confetti';
import { ArrowLeft, Sparkles, FastForward, Play, CheckCircle2, Lock, Coins, Zap, Eye, TrendingUp } from 'lucide-react';

interface DraftSlot {
  overallPick: number;
  round: number;
  pickInRound: number;
  teamId: string;
  pickId?: string;
}

interface DraftLogEntry {
  overallPick: number;
  round: number;
  pickInRound: number;
  teamId: string;
  teamAbbr: string;
  playerName: string;
  position: string;
  college: string;
  overall: number;
  isUser: boolean;
}

interface DraftViewProps {
  team: Team;
  allTeams: Team[];
  standings: Record<string, TeamStanding>;
  season: number;
  isDraftPhase: boolean;
  crazers: number;
  initialDraftState?: CareerSaveData['activeDraftState'];
  lastSeasonDraftOrder?: string[];
  lastSeasonStandings?: Record<string, TeamStanding>;
  onSaveDraftState?: (draftState: CareerSaveData['activeDraftState']) => void;
  onSpendCrazers: (cost: number) => boolean;
  onAddCrazers?: (amount: number, reason: string) => void;
  onUpdateTeams: (updatedTeams: Team[]) => void;
  onInspectTeam?: (team: Team) => void;
  onCompleteDraft: () => void;
  onBack: () => void;
}

function normalizeLoadedLogs(logs: SavedDraftLogEntry[] | undefined): DraftLogEntry[] {
  if (!Array.isArray(logs)) return [];
  return logs.map(l => ({
    overallPick: l.overallPick ?? l.pickNumber ?? 0,
    round: l.round,
    pickInRound: l.pickInRound ?? 1,
    teamId: l.teamId || '',
    teamAbbr: l.teamAbbr,
    playerName: l.playerName,
    position: l.position,
    college: l.college || '',
    overall: l.overall,
    isUser: l.isUser
  }));
}

export const DraftView: React.FC<DraftViewProps> = ({
  team,
  allTeams,
  standings,
  season,
  isDraftPhase,
  crazers,
  initialDraftState,
  lastSeasonDraftOrder,
  lastSeasonStandings,
  onSaveDraftState,
  onSpendCrazers,
  onAddCrazers,
  onUpdateTeams,
  onInspectTeam,
  onCompleteDraft,
  onBack
}) => {
  const hasSavedDraft = Boolean(
    isDraftPhase &&
      initialDraftState &&
      initialDraftState.season === season &&
      Array.isArray(initialDraftState.prospects) &&
      initialDraftState.prospects.length > 0
  );

  const [prospects, setProspects] = useState<DraftProspect[]>(() =>
    hasSavedDraft ? (initialDraftState!.prospects as DraftProspect[]) : generateDraftClass(season)
  );
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [roundFilter, setRoundFilter] = useState<number | 'ALL'>('ALL');
  const [draftIndex, setDraftIndex] = useState(() =>
    hasSavedDraft ? Math.max(0, initialDraftState!.currentPickIndex || 0) : 0
  );
  const [draftHistory, setDraftHistory] = useState<DraftLogEntry[]>(() =>
    hasSavedDraft ? normalizeLoadedLogs(initialDraftState!.history) : []
  );
  const [userDraftedRookies, setUserDraftedRookies] = useState<Player[]>(() =>
    hasSavedDraft && Array.isArray(initialDraftState!.userDraftedRookies)
      ? initialDraftState!.userDraftedRookies
      : []
  );
  const [starterIds, setStarterIds] = useState<string[]>(() =>
    hasSavedDraft && Array.isArray(initialDraftState!.starterIds)
      ? initialDraftState!.starterIds
      : []
  );
  const [boostedIds, setBoostedIds] = useState<string[]>(() =>
    hasSavedDraft && Array.isArray(initialDraftState!.boostedIds)
      ? initialDraftState!.boostedIds
      : []
  );
  const [slotOverrides, setSlotOverrides] = useState<Record<number, string>>(() =>
    hasSavedDraft && initialDraftState!.slotOverrides ? initialDraftState!.slotOverrides : {}
  );
  const [notice, setNotice] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const skipInitialPersistRef = useRef(hasSavedDraft);
  useEffect(() => {
    if (!isDraftPhase || !onSaveDraftState) return;
    if (skipInitialPersistRef.current) {
      skipInitialPersistRef.current = false;
      return;
    }
    onSaveDraftState({
      season,
      currentPickIndex: draftIndex,
      prospects,
      history: draftHistory,
      userDraftedRookies,
      starterIds,
      boostedIds,
      slotOverrides
    });
  }, [isDraftPhase, season, draftIndex, prospects, draftHistory, userDraftedRookies, starterIds, boostedIds, slotOverrides]);

  // Build real 32-team 7-round draft order (#1 through #224) using last season's reverse order/standings + traded draft picks!
  const draftOrder: DraftSlot[] = useMemo(() => {
    const orderStandings =
      lastSeasonStandings && Object.keys(lastSeasonStandings).length > 0
        ? lastSeasonStandings
        : standings;
    const getWinPct = (t: Team) => {
      const st = orderStandings[t.id];
      if (!st) return 0.5;
      const gp = st.wins + st.losses + st.ties;
      return gp === 0 ? 0.5 : (st.wins + st.ties * 0.5) / gp;
    };
    const getAvgOvr = (t: Team) =>
      t.roster.length ? t.roster.reduce((s, p) => s + p.overall, 0) / t.roster.length : 75;

    // Worst team picks #1, strongest (or Crazy Bowl champion) picks #32
    const orderRank = new Map<string, number>();
    if (Array.isArray(lastSeasonDraftOrder) && lastSeasonDraftOrder.length > 0) {
      lastSeasonDraftOrder.forEach((id, idx) => orderRank.set(id, idx));
    }
    const baseTeamOrder = [...allTeams].sort((a, b) => {
      const rA = orderRank.get(a.id);
      const rB = orderRank.get(b.id);
      if (rA !== undefined && rB !== undefined) return rA - rB;
      if (rA !== undefined) return -1;
      if (rB !== undefined) return 1;
      const pctDiff = getWinPct(a) - getWinPct(b);
      if (Math.abs(pctDiff) > 0.001) return pctDiff;
      return getAvgOvr(a) - getAvgOvr(b);
    });

    const slots: DraftSlot[] = [];
    let overallCounter = 1;

    // Identify the active draft year (lowest year present in team picks, e.g. current season)
    const allYears = allTeams.flatMap(t => (t.draftPicks || []).map(p => p.year)).filter(Boolean);
    const activeDraftYear = allYears.length > 0 ? Math.min(...allYears) : undefined;

    for (let round = 1; round <= 7; round++) {
      const assignedByOrig: { origIdx: number; ownerId: string; pickId?: string }[] = [];
      const extraBonusPicks: { ownerId: string; pickId?: string }[] = [];

      allTeams.forEach(owner => {
        // Use active draft year picks if year-filtered picks exist, plus any bonus picks tagged for active year
        const ownerPicks = (owner.draftPicks || []).filter(p => p.round === round);
        const yearPicks =
          activeDraftYear !== undefined && ownerPicks.some(p => p.year <= activeDraftYear)
            ? ownerPicks.filter(p => p.year <= activeDraftYear)
            : ownerPicks.slice(0, Math.max(1, ownerPicks.filter(p => !activeDraftYear || p.year === ownerPicks[0]?.year).length));

        yearPicks.forEach(pk => {
          const origIdx = baseTeamOrder.findIndex(bt => bt.id === pk.originalTeamId);
          if (origIdx >= 0 && !assignedByOrig.some(a => a.origIdx === origIdx)) {
            assignedByOrig.push({ origIdx, ownerId: owner.id, pickId: pk.id });
          } else {
            extraBonusPicks.push({ ownerId: owner.id, pickId: pk.id });
          }
        });
      });

      const resolvedSlots: { ownerId: string; pickId?: string }[] = [];
      for (let i = 0; i < baseTeamOrder.length; i++) {
        const found = assignedByOrig.find(a => a.origIdx === i);
        if (found) {
          resolvedSlots.push({ ownerId: found.ownerId, pickId: found.pickId });
        } else if (extraBonusPicks.length > 0) {
          resolvedSlots.push(extraBonusPicks.shift()!);
        } else {
          resolvedSlots.push({ ownerId: baseTeamOrder[i].id });
        }
      }

      // Append any remaining traded/shop compensatory picks at the end of this round so they are NEVER dropped!
      while (extraBonusPicks.length > 0) {
        resolvedSlots.push(extraBonusPicks.shift()!);
      }

      resolvedSlots.forEach((slotEntry, idx) => {
        const overallPick = overallCounter++;
        slots.push({
          overallPick,
          round,
          pickInRound: idx + 1,
          teamId: slotOverrides[overallPick] || slotEntry.ownerId,
          pickId: slotEntry.pickId
        });
      });
    }

    return slots;
  }, [allTeams, standings, lastSeasonStandings, lastSeasonDraftOrder, slotOverrides]);

  const isDraftComplete = draftIndex >= draftOrder.length || prospects.length === 0;
  const currentSlot = !isDraftComplete ? draftOrder[draftIndex] : null;
  const onClockTeam = currentSlot ? allTeams.find(t => t.id === currentSlot.teamId) : null;
  const isUserOnClock = currentSlot?.teamId === team.id;

  const filteredProspects = prospects.filter(p => {
    if (posFilter !== 'ALL' && p.position !== posFilter) return false;
    if (roundFilter !== 'ALL' && p.projectedRound !== roundFilter) return false;
    return true;
  });

  const SCOUT_COST = 15;
  const ROOKIE_BOOST_COST = 35;
  const getBuyPickCost = (round: number) => {
    const table: Record<number, number> = { 1: 300, 2: 120, 3: 85, 4: 60, 5: 45, 6: 35, 7: 25 };
    return table[round] ?? 30;
  };

  const handleOptionalScout = (prospect: DraftProspect) => {
    if (prospect.isScouted) return;
    if (!onSpendCrazers(SCOUT_COST)) {
      audio.playError();
      setNotice({
        text: `Need ${SCOUT_COST}⚡ Crazers to unlock full combine scouting report (You have ${formatCrazers(crazers)}⚡).`,
        type: 'error'
      });
      return;
    }
    audio.playSuccess();
    setProspects(prev =>
      prev.map(p => (p.id === prospect.id ? { ...p, isScouted: true } : p))
    );
    setNotice({
      text: `Scouted ${prospect.position} ${formatPlayerName(prospect)}: True ${prospect.overall} OVR / ${prospect.potential} POT unlocked!`,
      type: 'success'
    });
  };

  const handleBuyCurrentCpuPick = () => {
    if (!currentSlot || !onClockTeam || isUserOnClock) return;
    if (team.roster.length >= MAX_ROSTER_SIZE) {
      audio.playError();
      setNotice({
        text: `Roster is full (${team.roster.length}/${MAX_ROSTER_SIZE}). Cannot acquire another pick.`,
        type: 'error'
      });
      return;
    }
    const cost = getBuyPickCost(currentSlot.round);
    if (!onSpendCrazers(cost)) {
      audio.playError();
      setNotice({
        text: `Need ${cost}⚡ Crazers to acquire Pick #${currentSlot.overallPick} from ${onClockTeam.abbreviation} (Balance: ${formatCrazers(crazers)}⚡).`,
        type: 'error'
      });
      return;
    }
    audio.playSuccess();
    confetti({ particleCount: 55, spread: 55, origin: { y: 0.7 } });

    const transferPick = (onClockTeam.draftPicks || []).find(pk => pk.round === currentSlot.round);
    if (transferPick) {
      const nextTeams = allTeams.map(t => {
        if (t.id === onClockTeam.id) {
          const idx = (t.draftPicks || []).indexOf(transferPick);
          return { ...t, draftPicks: (t.draftPicks || []).filter((_, i) => i !== idx) };
        }
        if (t.id === team.id) {
          return { ...t, draftPicks: [...(t.draftPicks || []), transferPick] };
        }
        return t;
      });
      onUpdateTeams(nextTeams);
    }
    setSlotOverrides(prev => ({ ...prev, [currentSlot.overallPick]: team.id }));
    setNotice({
      text: `Acquired Pick #${currentSlot.overallPick} (Round ${currentSlot.round}) from ${onClockTeam.abbreviation} for ${cost}⚡ Crazers! You are ON THE CLOCK!`,
      type: 'success'
    });
  };

  const handleBoostRookie = (rookie: Player) => {
    if (boostedIds.includes(rookie.id)) return;
    if (!onSpendCrazers(ROOKIE_BOOST_COST)) {
      audio.playError();
      setNotice({
        text: `Need ${ROOKIE_BOOST_COST}⚡ Crazers for Rookie Pro Mini-Camp Boost (Balance: ${formatCrazers(crazers)}⚡).`,
        type: 'error'
      });
      return;
    }
    audio.playSuccess();
    const boosted: Player = {
      ...rookie,
      overall: Math.min(99, rookie.overall + 3),
      potential: Math.min(99, rookie.potential + 3),
      morale: Math.min(100, rookie.morale + 5)
    };
    setBoostedIds(prev => [...prev, rookie.id]);
    setUserDraftedRookies(prev => prev.map(r => (r.id === rookie.id ? boosted : r)));
    onUpdateTeams(
      allTeams.map(t =>
        t.id === team.id
          ? { ...t, roster: t.roster.map(p => (p.id === rookie.id ? boosted : p)) }
          : t
      )
    );
    setNotice({
      text: `${formatPlayerName(rookie)} completed Pro Camp (+3 OVR → ${boosted.overall}, +3 POT → ${boosted.potential})!`,
      type: 'success'
    });
  };

  // Pick best positional need for CPU team
  const chooseCpuProspect = (cpuTeam: Team, pool: DraftProspect[]): DraftProspect => {
    const posCounts: Record<string, number> = {};
    cpuTeam.roster.forEach(p => {
      posCounts[p.position] = (posCounts[p.position] || 0) + 1;
    });
    const hasFranchiseQb = cpuTeam.roster.some(
      p => p.position === 'QB' && (p.overall >= 78 || (p.age <= 25 && p.potential >= 80))
    );
    const topPool = pool.slice(0, Math.min(10, pool.length));
    let best = topPool[0];
    let bestScore = -999;
    for (const candidate of topPool) {
      const needBonus = (posCounts[candidate.position] || 0) === 0 ? 9 : 0;
      const qbPenalty = candidate.position === 'QB' && hasFranchiseQb ? -14 : 0;
      const score = candidate.overall + needBonus + qbPenalty + Math.random() * 4;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  };

  const getPickCrazersValue = (round: number) => {
    const table: Record<number, number> = { 1: 30, 2: 20, 3: 14, 4: 10, 5: 7, 6: 5, 7: 3 };
    return table[round] ?? 3;
  };

  const remainingUserSlots = useMemo(() => {
    return draftOrder.slice(draftIndex).filter(s => s.teamId === team.id);
  }, [draftOrder, draftIndex, team.id]);

  const handleUserDraft = (prospect: DraftProspect) => {
    if (!currentSlot || !isUserOnClock) return;
    if (team.roster.length >= MAX_ROSTER_SIZE) {
      audio.playError();
      setNotice({
        text: `Roster is at capacity (${team.roster.length}/${MAX_ROSTER_SIZE} max). Exchange this pick for Crazers to proceed!`,
        type: 'error'
      });
      return;
    }
    audio.playSelect();
    confetti({
      particleCount: 80,
      spread: 60,
      origin: { y: 0.7 }
    });

    // Rookie enters as benched depth by default so starting lineup is preserved
    const rookie: Player = {
      ...convertProspectToPlayer(prospect, currentSlot.round),
      isBenched: true
    };

    const nextTeams = allTeams.map(t => {
      if (t.id !== team.id) return t;
      const pickIdx = currentSlot.pickId
        ? (t.draftPicks || []).findIndex(pk => pk.id === currentSlot.pickId)
        : (t.draftPicks || []).findIndex(pk => pk.round === currentSlot.round);
      const fallbackIdx = pickIdx >= 0 ? pickIdx : (t.draftPicks || []).findIndex(pk => pk.round === currentSlot.round);
      const nextPicks = fallbackIdx >= 0
        ? t.draftPicks.filter((_, i) => i !== fallbackIdx)
        : t.draftPicks;
      return {
        ...t,
        roster: [...t.roster, rookie],
        draftPicks: nextPicks
      };
    });

    onUpdateTeams(nextTeams);
    setUserDraftedRookies(prev => [rookie, ...prev]);

    setDraftHistory(prev => [
      {
        overallPick: currentSlot.overallPick,
        round: currentSlot.round,
        pickInRound: currentSlot.pickInRound,
        teamId: team.id,
        teamAbbr: team.abbreviation,
        playerName: formatPlayerName(prospect),
        position: prospect.position,
        college: prospect.college,
        overall: rookie.overall,
        isUser: true
      },
      ...prev
    ]);

    setProspects(prev => prev.filter(p => p.id !== prospect.id));
    setDraftIndex(prev => prev + 1);
    setNotice({
      text: `Pick #${currentSlot.overallPick}: Drafted ${prospect.position} ${formatPlayerName(prospect)} (${rookie.overall} OVR) — assigned to your bench depth!`,
      type: 'success'
    });
  };

  const handleExchangeCurrentPick = () => {
    if (!currentSlot || !isUserOnClock) return;
    const crazersValue = getPickCrazersValue(currentSlot.round);
    audio.playSuccess();
    confetti({ particleCount: 50, spread: 50, origin: { y: 0.7 } });

    const nextTeams = allTeams.map(t => {
      if (t.id !== team.id) return t;
      const pickIdx = currentSlot.pickId
        ? (t.draftPicks || []).findIndex(pk => pk.id === currentSlot.pickId)
        : (t.draftPicks || []).findIndex(pk => pk.round === currentSlot.round);
      const fallbackIdx = pickIdx >= 0 ? pickIdx : (t.draftPicks || []).findIndex(pk => pk.round === currentSlot.round);
      const nextPicks = fallbackIdx >= 0 ? t.draftPicks.filter((_, i) => i !== fallbackIdx) : t.draftPicks;
      return { ...t, draftPicks: nextPicks };
    });
    onUpdateTeams(nextTeams);
    onAddCrazers?.(crazersValue, `Exchanged Pick #${currentSlot.overallPick}`);

    setDraftHistory(prev => [
      {
        overallPick: currentSlot.overallPick,
        round: currentSlot.round,
        pickInRound: currentSlot.pickInRound,
        teamId: team.id,
        teamAbbr: team.abbreviation,
        playerName: `Exchanged for ${crazersValue} Crazers`,
        position: 'CRAZERS',
        college: 'Front Office Cash-In',
        overall: crazersValue,
        isUser: true
      },
      ...prev
    ]);

    setDraftIndex(prev => prev + 1);
    setNotice({
      text: `Pick #${currentSlot.overallPick} (Round ${currentSlot.round}) exchanged for +${crazersValue} Crazers!`,
      type: 'success'
    });
  };

  const handleExchangeAllRemainingPicksAndStart = () => {
    let totalCrazers = 0;
    remainingUserSlots.forEach(sl => {
      totalCrazers += getPickCrazersValue(sl.round);
    });
    audio.playSuccess();
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });

    const remainingPickIds = new Set(remainingUserSlots.map(s => s.pickId).filter(Boolean));
    const allYears = allTeams.flatMap(t => (t.draftPicks || []).map(p => p.year)).filter(Boolean);
    const activeDraftYear = allYears.length > 0 ? Math.min(...allYears) : undefined;
    const nextTeams = allTeams.map(t => {
      if (t.id !== team.id) return t;
      return {
        ...t,
        draftPicks: (t.draftPicks || []).filter(pk => {
          if (pk.id && remainingPickIds.has(pk.id)) return false;
          if (activeDraftYear !== undefined && pk.year > activeDraftYear) return true;
          return false;
        })
      };
    });
    onUpdateTeams(nextTeams);
    if (totalCrazers > 0) {
      onAddCrazers?.(totalCrazers, `Exchanged ${remainingUserSlots.length} Draft Picks`);
    }
    onCompleteDraft();
  };

  const simulateCpuPicks = (stopAtUser: boolean) => {
    if (isDraftComplete) return;
    audio.playClick();

    let workingIdx = draftIndex;
    let workingPool = [...prospects];
    let workingTeams = allTeams.map(t => ({ ...t, roster: [...t.roster], draftPicks: [...(t.draftPicks || [])] }));
    const newLogs: DraftLogEntry[] = [];

    while (workingIdx < draftOrder.length && workingPool.length > 0) {
      const slot = draftOrder[workingIdx];
      if (stopAtUser && slot.teamId === team.id) break;

      const draftingTeam = workingTeams.find(t => t.id === slot.teamId);
      if (!draftingTeam) {
        workingIdx++;
        continue;
      }

      const isUserPick = slot.teamId === team.id;
      if (isUserPick && draftingTeam.roster.length >= MAX_ROSTER_SIZE) {
        const crazersValue = getPickCrazersValue(slot.round);
        const exactIdx = slot.pickId
          ? draftingTeam.draftPicks.findIndex(pk => pk.id === slot.pickId)
          : -1;
        const pickIdx = exactIdx >= 0 ? exactIdx : draftingTeam.draftPicks.findIndex(pk => pk.round === slot.round);
        if (pickIdx >= 0) draftingTeam.draftPicks.splice(pickIdx, 1);
        onAddCrazers?.(crazersValue, `Exchanged Pick #${slot.overallPick} (Roster Full)`);
        newLogs.unshift({
          overallPick: slot.overallPick,
          round: slot.round,
          pickInRound: slot.pickInRound,
          teamId: draftingTeam.id,
          teamAbbr: draftingTeam.abbreviation,
          playerName: `Exchanged for ${crazersValue} Crazers`,
          position: 'CRAZERS',
          college: 'Full Roster Cap Exchange',
          overall: crazersValue,
          isUser: true
        });
        workingIdx++;
        if (!stopAtUser) break;
        continue;
      }

      const chosen = isUserPick
        ? workingPool[0]
        : chooseCpuProspect(draftingTeam, workingPool);

      const rookie: Player = {
        ...convertProspectToPlayer(chosen, slot.round),
        isBenched: true
      };
      draftingTeam.roster = [...draftingTeam.roster, rookie];
      if (!isUserPick && draftingTeam.roster.length > MAX_ROSTER_SIZE) {
        const cutCandidate = [...draftingTeam.roster]
          .filter(pl => {
            if (pl.id === rookie.id) return false;
            const samePosCount = draftingTeam.roster.filter(x => x.position === pl.position).length;
            if (['QB', 'K', 'P'].includes(pl.position) && samePosCount <= 1) return false;
            return true;
          })
          .sort((a, b) => {
            if (Boolean(a.isBenched) !== Boolean(b.isBenched)) return a.isBenched ? -1 : 1;
            return a.overall - b.overall;
          })[0];
        if (cutCandidate) {
          draftingTeam.roster = draftingTeam.roster.filter(pl => pl.id !== cutCandidate.id);
        }
      }

      const exactIdx = slot.pickId
        ? draftingTeam.draftPicks.findIndex(pk => pk.id === slot.pickId)
        : -1;
      const pickIdx = exactIdx >= 0 ? exactIdx : draftingTeam.draftPicks.findIndex(pk => pk.round === slot.round);
      if (pickIdx >= 0) draftingTeam.draftPicks.splice(pickIdx, 1);

      if (isUserPick) {
        setUserDraftedRookies(prev => [rookie, ...prev]);
      }

      newLogs.unshift({
        overallPick: slot.overallPick,
        round: slot.round,
        pickInRound: slot.pickInRound,
        teamId: draftingTeam.id,
        teamAbbr: draftingTeam.abbreviation,
        playerName: formatPlayerName(chosen),
        position: chosen.position,
        college: chosen.college,
        overall: rookie.overall,
        isUser: isUserPick
      });

      workingPool = workingPool.filter(p => p.id !== chosen.id);
      workingIdx++;

      if (!stopAtUser) break; // Sim single pick
    }

    onUpdateTeams(workingTeams);
    setProspects(workingPool);
    setDraftHistory(prev => [...newLogs, ...prev]);
    setDraftIndex(workingIdx);
  };

  const handleToggleStarter = (rookie: Player) => {
    audio.playSelect();
    const isStarter = starterIds.includes(rookie.id);
    if (isStarter) {
      const updatedRookie: Player = { ...rookie, isBenched: true };
      const samePos = team.roster.filter(p => p.position === rookie.position && p.id !== rookie.id);
      const others = team.roster.filter(p => p.position !== rookie.position && p.id !== rookie.id);
      onUpdateTeams(
        allTeams.map(t => (t.id === team.id ? { ...t, roster: [...samePos, updatedRookie, ...others] } : t))
      );
      setStarterIds(prev => prev.filter(id => id !== rookie.id));
    } else {
      // Promote rookie to active starter (isBenched: false) and place at front of position group
      const updatedRookie: Player = { ...rookie, isBenched: false };
      const nextRoster = [updatedRookie, ...team.roster.filter(p => p.id !== rookie.id)];
      onUpdateTeams(
        allTeams.map(t => (t.id === team.id ? { ...t, roster: nextRoster } : t))
      );
      setStarterIds(prev => [...prev, rookie.id]);
    }
  };

  const upcomingSlots = draftOrder.slice(draftIndex, draftIndex + 7);

  if (!isDraftPhase) {
    return (
      <div className="w-full max-w-3xl mx-auto flex flex-col items-center text-center gap-4 p-8 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
        <Lock className="w-10 h-10 text-amber-400" />
        <h2 className="text-xl sm:text-2xl font-black font-athletic text-white">
          SEASON-START DRAFT ONLY
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md">
          The Rookie Draft takes place exclusively at the start of each season before Week 1 kicks off — never mid-season. Finish the current season to enter the next Rookie Draft.
        </p>
        <button
          onClick={() => {
            audio.playClick();
            onBack();
          }}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic transition"
        >
          RETURN TO FRANCHISE HUB
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-5 p-4 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              <h1 className="text-xl sm:text-2xl font-black font-athletic text-white">
                {season} SEASON-START ROOKIE DRAFT (#1–#224 · 7 ROUNDS)
              </h1>
            </div>
            <div className="text-xs text-slate-400">
              Official 7-Round Pre-Season Draft · Draft your rookies or exchange remaining picks for Crazers
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/45 text-amber-300 font-mono font-black text-xs flex items-center gap-1.5 tabular-nums">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>{formatCrazers(crazers)}⚡</span>
          </div>
          {remainingUserSlots.length > 0 && (
            <button
              onClick={handleExchangeAllRemainingPicksAndStart}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400 text-amber-300 font-black text-xs font-athletic flex items-center gap-1.5 transition"
              title="Cash in all your remaining picks for Crazers and kick off Week 1"
            >
              <Coins className="w-4 h-4 text-amber-400" />
              <span>CASH IN ALL ({remainingUserSlots.length}) &amp; PLAY</span>
            </button>
          )}
          <button
            disabled={remainingUserSlots.length > 0}
            onClick={() => { audio.playSelect(); onCompleteDraft(); }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 shadow transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {remainingUserSlots.length > 0
                ? `FINISH ${remainingUserSlots.length} PICKS FIRST`
                : 'START WEEK 1 SEASON'}
            </span>
          </button>
        </div>
      </div>

      {/* On-The-Clock War Room Banner + Upcoming Pick Numbers (#1, #2, #3...) */}
      {!isDraftComplete && currentSlot && onClockTeam ? (
        <div className={`p-4 rounded-2xl border-2 flex flex-col gap-3 ${
          isUserOnClock
            ? 'border-amber-400 bg-amber-500/10'
            : 'border-slate-800 bg-slate-900/80'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => { audio.playClick(); onInspectTeam?.(onClockTeam); }}
                className="w-12 h-12 rounded-xl flex items-center justify-center font-athletic font-black text-base shadow hover:scale-105 transition"
                style={{
                  backgroundColor: onClockTeam.colors.primary,
                  color: onClockTeam.colors.text,
                  border: `2px solid ${onClockTeam.colors.accent}`
                }}
                title="Click to view team roster"
              >
                {onClockTeam.abbreviation}
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded font-pixel text-[9px] font-bold ${
                    isUserOnClock ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-sky-400'
                  }`}>
                    {isUserOnClock ? 'YOU ARE ON THE CLOCK' : 'CPU ON THE CLOCK'}
                  </span>
                  <span className="font-mono font-black text-amber-300 text-sm tabular-nums">
                    PICK #{currentSlot.overallPick} (RND {currentSlot.round} · #{currentSlot.pickInRound})
                  </span>
                </div>
                <div className="font-bold text-base text-white mt-0.5">
                  {onClockTeam.city} {onClockTeam.name}
                </div>
              </div>
            </div>

            {isUserOnClock ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleExchangeCurrentPick}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black font-athletic flex items-center gap-1.5 shadow transition"
                >
                  <Coins className="w-4 h-4 text-slate-950" />
                  <span>EXCHANGE PICK FOR +{getPickCrazersValue(currentSlot.round)}⚡ CRAZERS</span>
                </button>
                <div className="text-[11px] font-mono font-bold text-slate-300 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
                  ROSTER: <span className={team.roster.length >= MAX_ROSTER_SIZE ? 'text-rose-400' : 'text-emerald-400'}>{team.roster.length}/{MAX_ROSTER_SIZE}</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleBuyCurrentCpuPick}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/60 text-indigo-200 text-xs font-black font-athletic flex items-center gap-1.5 transition"
                  title="Spend Crazers to acquire this pick from the CPU team"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>ACQUIRE PICK ({getBuyPickCost(currentSlot.round)}⚡)</span>
                </button>
                <button
                  onClick={() => simulateCpuPicks(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold font-athletic transition"
                >
                  SIM PICK #{currentSlot.overallPick}
                </button>
                <button
                  onClick={() => simulateCpuPicks(true)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black font-athletic flex items-center gap-1.5 transition shadow"
                >
                  <FastForward className="w-4 h-4" />
                  <span>SIM TO MY NEXT PICK</span>
                </button>
              </div>
            )}
          </div>

          {/* Live Pick Order Ticker */}
          <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-slate-800/80">
            {upcomingSlots.map((sl, i) => {
              const t = allTeams.find(x => x.id === sl.teamId);
              if (!t) return null;
              const isUser = t.id === team.id;
              return (
                <button
                  key={sl.overallPick}
                  type="button"
                  onClick={() => { audio.playClick(); onInspectTeam?.(t); }}
                  className={`px-2.5 py-1.5 rounded-lg border text-left shrink-0 flex items-center gap-2 transition ${
                    i === 0
                      ? 'border-amber-400 bg-slate-950'
                      : isUser
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                  }`}
                >
                  <span className="font-mono font-black text-[11px] text-amber-400 tabular-nums">#{sl.overallPick}</span>
                  <span
                    className="px-1.5 py-0.5 rounded font-athletic font-bold text-[10px]"
                    style={{ backgroundColor: t.colors.primary, color: t.colors.text }}
                  >
                    {t.abbreviation}
                  </span>
                  {isUser && <span className="font-pixel text-[8px] text-emerald-400">YOU</span>}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-400" />
            <div>
              <div className="text-lg font-black font-athletic text-white">DRAFT CLASS COMPLETE!</div>
              <div className="text-xs text-slate-300">
                Your drafted rookies are on your active roster and ready to take the field.
              </div>
            </div>
          </div>
          <button
            onClick={() => { audio.playSelect(); onCompleteDraft(); }}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 shadow"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>KICK OFF SEASON {season} (WEEK 1)</span>
          </button>
        </div>
      )}

      {/* User's Drafted Rookies (Immediate Starter Control!) */}
      {userDraftedRookies.length > 0 && (
        <div className="p-4 rounded-2xl bg-slate-900/75 border border-emerald-500/35 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-pixel text-emerald-400 uppercase">
              YOUR {season} DRAFTED ROOKIES (ACTIVE FOR WEEK 1)
            </span>
            <button
              onClick={() => { audio.playSelect(); onCompleteDraft(); }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>START WEEK 1</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {userDraftedRookies.map(r => {
              const isStarter = starterIds.includes(r.id);
              const isBoosted = boostedIds.includes(r.id);
              return (
                <div key={r.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerPortrait
                      portrait={r.portrait}
                      jerseyNumber={r.number}
                      teamColors={team.colors}
                      size={42}
                      playerName={formatPlayerName(r)}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-white truncate">{formatPlayerName(r)}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{r.position} · {r.overall} OVR</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      disabled={isBoosted}
                      onClick={() => handleBoostRookie(r)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold font-athletic flex items-center gap-1 transition ${
                        isBoosted
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                      title="Pro Mini-Camp: +3 OVR & +3 POT"
                    >
                      <TrendingUp className="w-3 h-3" />
                      <span>{isBoosted ? 'CAMPED' : `${ROOKIE_BOOST_COST}⚡`}</span>
                    </button>
                    <button
                      onClick={() => handleToggleStarter(r)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-athletic transition ${
                        isStarter ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {isStarter ? 'STARTER' : 'START'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {notice && (
        <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold ${
          notice.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {notice.text}
        </div>
      )}

      {/* Position & Round Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800 w-fit">
          {['ALL', 'QB', 'RB', 'WR', 'TE', 'OL', 'DE', 'DT', 'LB', 'CB', 'S', 'K', 'P'].map(pos => (
            <button
              key={pos}
              onClick={() => { audio.playClick(); setPosFilter(pos); }}
              className={`px-3 py-1 rounded-lg text-xs font-bold font-athletic transition ${
                posFilter === pos ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              {pos}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800 w-fit">
          {(['ALL', 1, 2, 3, 4, 5, 6, 7] as const).map(rnd => (
            <button
              key={String(rnd)}
              onClick={() => { audio.playClick(); setRoundFilter(rnd); }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono transition ${
                roundFilter === rnd ? 'bg-sky-400 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              {rnd === 'ALL' ? 'ALL RNDS' : `R${rnd}`}
            </button>
          ))}
        </div>
      </div>

      {/* Prospects Table */}
      <div className="overflow-x-auto max-h-[420px] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="bg-slate-900 text-slate-400 font-pixel uppercase text-[10px] tracking-wider border-b border-slate-800 sticky top-0 z-10">
            <tr>
              <th className="py-3 px-4">PROJ</th>
              <th className="py-3 px-4">POS</th>
              <th className="py-3 px-4">PROSPECT</th>
              <th className="py-3 px-4">COLLEGE</th>
              <th className="py-3 px-4 text-center">AGE</th>
              <th className="py-3 px-4 text-center">GRADE</th>
              <th className="py-3 px-4 text-center">OVR</th>
              <th className="py-3 px-4 text-center">POT</th>
              <th className="py-3 px-4 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {filteredProspects.map(prospect => (
              <tr
                key={prospect.id}
                className="hover:bg-slate-800/50 transition"
              >
                <td className="py-2.5 px-4 font-mono text-slate-400">Rnd {prospect.projectedRound}</td>
                <td className="py-2.5 px-4">
                  <span className="px-2 py-0.5 rounded font-pixel text-[10px] bg-slate-800 text-amber-400 border border-slate-700">
                    {prospect.position}
                  </span>
                </td>
                <td className="py-2.5 px-4 font-bold text-white text-sm">
                  {formatPlayerName(prospect)}
                </td>
                <td className="py-2.5 px-4 text-slate-300">{prospect.college}</td>
                <td className="py-2.5 px-4 text-center font-mono text-slate-400">{prospect.age}</td>
                <td className="py-2.5 px-4 text-center">
                  <span className="font-bold font-athletic text-amber-400 text-sm">
                    {prospect.isScouted ? prospect.scoutGrade : `${prospect.scoutGrade.charAt(0)}?`}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-center">
                  <span className="font-bold font-mono text-amber-400 text-sm">
                    {prospect.isScouted
                      ? prospect.overall
                      : `${Math.max(52, prospect.overall - 3)}–${Math.min(95, prospect.overall + 4)}`}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-center">
                  <span className="font-bold font-mono text-emerald-400 text-sm">
                    {prospect.isScouted ? prospect.potential : '??'}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    {!prospect.isScouted ? (
                      <button
                        onClick={() => handleOptionalScout(prospect)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[11px] font-bold border border-indigo-500/35 flex items-center gap-1 transition"
                        title={`Spend ${SCOUT_COST}⚡ Crazers to reveal true OVR, POT & Scout Grade`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>Scout ({SCOUT_COST}⚡)</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-pixel text-emerald-400 px-2">SCOUTED</span>
                    )}
                    <button
                      disabled={!isUserOnClock || isDraftComplete || team.roster.length >= MAX_ROSTER_SIZE}
                      onClick={() => handleUserDraft(prospect)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-slate-950 font-bold text-xs font-athletic transition"
                    >
                      {team.roster.length >= MAX_ROSTER_SIZE
                        ? 'ROSTER FULL'
                        : isUserOnClock && currentSlot
                          ? `PICK #${currentSlot.overallPick}`
                          : 'WAIT'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Draft History Feed */}
      {draftHistory.length > 0 && (
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs">
          <div className="text-slate-400 font-pixel text-[10px] mb-2 uppercase">OFFICIAL DRAFT SELECTIONS LOG</div>
          <div className="max-h-40 overflow-y-auto space-y-1 font-mono text-slate-300 tabular-nums">
            {draftHistory.map(item => (
              <div key={item.overallPick} className={item.isUser ? 'text-amber-300 font-bold' : 'text-slate-300'}>
                Pick #{item.overallPick} (R{item.round}.{item.pickInRound}) · {item.teamAbbr} select {item.position} {item.playerName} ({item.college}, {item.overall} OVR)
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
