import React, { useMemo, useState } from 'react';
import { CareerSaveData, Player, Position, Team, MAX_ROSTER_SIZE } from '../types';
import { calculateOverall, calculateQbMaxThrowYards, generatePlayer } from '../data/teams';
import { formatPlayerName, formatMoney, formatCrazers, MAX_EXPANDED_SALARY_CAP } from '../utils/storage';
import { audio } from '../utils/audio';
import {
  Zap,
  X,
  UserPlus,
  DollarSign,
  Sparkles,
  TrendingUp,
  Users,
  ShoppingBag,
  Crosshair,
  ShieldCheck,
  HeartPulse,
  Award,
  Building2,
  Unlock,
  Flame,
  LayoutGrid
} from 'lucide-react';

interface CrazersShopModalProps {
  crazers: number;
  careerData: CareerSaveData;
  onApplyShopTransaction?: (cost: number, updater: (latestCareer: CareerSaveData) => CareerSaveData) => boolean;
  onSpendCrazers: (cost: number) => boolean;
  onUpdateCareer: (updated: CareerSaveData) => void;
  onOpenRoster?: () => void;
  onOpenFreeAgency?: () => void;
  onClose: () => void;
}

type ShopCategory = 'ALL' | 'PLAYERS' | 'UPGRADES' | 'FRANCHISE' | 'GEAR';

export const CrazersShopModal: React.FC<CrazersShopModalProps> = ({
  crazers,
  careerData,
  onApplyShopTransaction,
  onSpendCrazers,
  onUpdateCareer,
  onOpenRoster,
  onOpenFreeAgency,
  onClose
}) => {
  const [category, setCategory] = useState<ShopCategory>('ALL');
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const userTeam = careerData?.teams.find(t => t.id === careerData.userTeamId) || null;
  const currentPayroll = userTeam ? userTeam.roster.reduce((sum, p) => sum + p.contractSalary, 0) : 0;
  const capSpace = userTeam ? userTeam.salaryCap - currentPayroll : 0;
  const picksBoughtThisSeason =
    careerData && careerData.firstRoundPicksBoughtSeason === careerData.season
      ? Math.max(0, careerData.firstRoundPicksBoughtCount ?? 0)
      : 0;
  const MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON = 10;
  const DRAFT_PICK_CRAZER_COST = 300;

  const defaultPlayerId = useMemo(() => {
    if (!userTeam || userTeam.roster.length === 0) return '';
    const qb = userTeam.roster.find(p => p.position === 'QB');
    return (qb || userTeam.roster[0]).id;
  }, [userTeam]);

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const activePlayer: Player | null = useMemo(() => {
    if (!userTeam || userTeam.roster.length === 0) return null;
    return (
      userTeam.roster.find(p => p.id === (selectedPlayerId || defaultPlayerId)) ||
      userTeam.roster[0]
    );
  }, [userTeam, selectedPlayerId, defaultPlayerId]);

  const runTeamPurchase = (cost: number, updater: (team: Team, latestCareer: CareerSaveData) => Team): boolean => {
    if (onApplyShopTransaction) {
      return onApplyShopTransaction(cost, (latestCareer) => ({
        ...latestCareer,
        teams: latestCareer.teams.map(t =>
          t.id === latestCareer.userTeamId ? updater(t, latestCareer) : t
        )
      }));
    }
    if (!userTeam) return false;
    if (!onSpendCrazers(cost)) return false;
    const nextTeam = updater(userTeam, careerData);
    onUpdateCareer({
      ...careerData,
      teams: careerData.teams.map(t => (t.id === nextTeam.id ? nextTeam : t))
    });
    return true;
  };

  const requireCareer = (): boolean => {
    if (!careerData || !userTeam) {
      audio.playClick();
      setNotice({
        text: 'Open or create a Save Slot first so purchases deliver directly to that slot.',
        type: 'error'
      });
      return false;
    }
    return true;
  };

  const handleBuyPlayerPack = (
    cost: number,
    minOvr: number,
    maxOvr: number,
    positions: Position[],
    packName: string
  ) => {
    if (!requireCareer() || !userTeam) return;

    if (userTeam.roster.length >= MAX_ROSTER_SIZE) {
      audio.playClick();
      setNotice({
        text: `Roster full (${userTeam.roster.length}/${MAX_ROSTER_SIZE}) in Slot #${careerData.slotId}. Release or trade a player in Roster Studio first!`,
        type: 'error'
      });
      return;
    }

    const pos = positions[Math.floor(Math.random() * positions.length)];
    const tier = minOvr + Math.floor(Math.random() * (maxOvr - minOvr + 1));
    const generated = generatePlayer(pos, tier);
    const star: Player = {
      ...generated,
      contractYears: 3,
      upgradesUsed: 0,
      maxUpgrades: 5,
      isBenched: false
    };

    if (star.contractSalary > capSpace) {
      audio.playClick();
      setNotice({
        text: `Not enough Salary Cap Space! This ${star.position} needs $${star.contractSalary}M Cap Space ($${capSpace.toFixed(1)}M open). Release or trade contracts in Roster Studio first!`,
        type: 'error'
      });
      return;
    }

    let placedAsStarter = false;
    const purchased = runTeamPurchase(cost, (team) => {
      const activeStarters = team.roster.filter(p => !p.isBenched);
      const samePosStarters = activeStarters
        .filter(p => p.position === star.position)
        .sort((a, b) => a.overall - b.overall);

      if (activeStarters.length < 22) {
        placedAsStarter = true;
        return { ...team, roster: [{ ...star, isBenched: false }, ...team.roster] };
      }

      const targetReplace = samePosStarters[0] || [...activeStarters].sort((a, b) => a.overall - b.overall)[0];
      if (targetReplace && star.overall >= targetReplace.overall) {
        placedAsStarter = true;
        return {
          ...team,
          roster: [
            { ...star, isBenched: false },
            ...team.roster.map(p => (p.id === targetReplace.id ? { ...p, isBenched: true } : p))
          ]
        };
      }

      placedAsStarter = false;
      return { ...team, roster: [...team.roster, { ...star, isBenched: true }] };
    });

    if (!purchased) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }

    audio.playSelect();
    setNotice({
      text: `${packName}: Signed #${star.number} ${formatPlayerName(star)} (${star.position}, ${star.overall} OVR · $${star.contractSalary}M Cap) as ${placedAsStarter ? 'Active Starter' : 'Bench Depth'} in Slot #${careerData.slotId}!`,
      type: 'success'
    });
  };

  const handleTrainPlayer = (mode: 'QB_ARM' | 'SPEED_AGILITY' | 'ALL_ATTRS') => {
    if (!requireCareer() || !activePlayer) return;
    const cost = mode === 'ALL_ATTRS' ? 85 : mode === 'QB_ARM' ? 75 : 55;
    const used = activePlayer.upgradesUsed ?? 0;
    const limit = activePlayer.maxUpgrades ?? 5;

    if (mode === 'QB_ARM' && activePlayer.position !== 'QB') {
      audio.playClick();
      setNotice({ text: 'Select a QB (like QB1) above to run the Arm Cannon Clinic!', type: 'error' });
      return;
    }
    if (used >= limit) {
      audio.playClick();
      setNotice({
        text: `Drawing Limit reached (${used}/${limit}) for ${formatPlayerName(activePlayer)}. Unlock +1 Slot below!`,
        type: 'error'
      });
      return;
    }

    const clamp99 = (v: number) => Math.min(99, v);
    const attrs = { ...activePlayer.attributes };
    if (mode === 'QB_ARM') {
      attrs.throwPower = clamp99((attrs.throwPower ?? 75) + 4);
      attrs.throwAccuracy = clamp99((attrs.throwAccuracy ?? 75) + 3);
      attrs.vision = clamp99((attrs.vision ?? 75) + 2);
    } else if (mode === 'ALL_ATTRS') {
      (Object.keys(attrs) as (keyof typeof attrs)[]).forEach(k => {
        const val = attrs[k];
        if (typeof val === 'number') {
          attrs[k] = clamp99(val + 2);
        }
      });
    } else {
      attrs.speed = clamp99(attrs.speed + 3);
      attrs.agility = clamp99(attrs.agility + 3);
      attrs.stamina = clamp99(attrs.stamina + 2);
      if (activePlayer.position === 'QB') {
        attrs.mobility = clamp99((attrs.mobility ?? 72) + 3);
      }
    }

    const calculated = calculateOverall(activePlayer.position, attrs);
    const nextOverall = Math.min(99, Math.max(activePlayer.overall + (mode === 'ALL_ATTRS' ? 2 : 1), calculated));
    const upgraded: Player = {
      ...activePlayer,
      overall: nextOverall,
      potential: Math.max(activePlayer.potential, nextOverall),
      attributes: attrs,
      upgradesUsed: used + 1,
      maxUpgrades: limit
    };

    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      roster: team.roster.map(p => (p.id === upgraded.id ? upgraded : p))
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();

    if (mode === 'QB_ARM') {
      const nextLimit = calculateQbMaxThrowYards(attrs.throwPower ?? 75, 100);
      setNotice({
        text: `${formatPlayerName(upgraded)}: ${attrs.throwPower} THP · Throw Limit now ${nextLimit} YDS (${nextOverall} OVR)!`,
        type: 'success'
      });
    } else if (mode === 'ALL_ATTRS') {
      setNotice({
        text: `Full-Attribute Clinic complete! +2 to ALL attributes on ${formatPlayerName(upgraded)} (${nextOverall} OVR)!`,
        type: 'success'
      });
    } else {
      setNotice({
        text: `${formatPlayerName(upgraded)} boosted to ${attrs.speed} SPD / ${attrs.agility} AGI / ${attrs.stamina} STA (${nextOverall} OVR)!`,
        type: 'success'
      });
    }
  };

  const handleUnlockDrawingLimit = () => {
    if (!requireCareer() || !activePlayer) return;
    const cost = 110;
    const currentMax = activePlayer.maxUpgrades ?? 5;
    if (currentMax >= 8) {
      audio.playClick();
      setNotice({
        text: `${formatPlayerName(activePlayer)} is already at the maximum 8 Drawing Limit slots!`,
        type: 'error'
      });
      return;
    }

    const nextMax = currentMax + 1;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      roster: team.roster.map(p => (p.id === activePlayer.id ? { ...p, maxUpgrades: nextMax } : p))
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Unlocked +1 Drawing Limit slot for ${formatPlayerName(activePlayer)} (now ${nextMax} max upgrades)!`,
      type: 'success'
    });
  };

  const handleTeamConditioning = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 70;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      roster: team.roster.map(p => ({
        ...p,
        attributes: {
          ...p.attributes,
          stamina: Math.min(99, p.attributes.stamina + 3),
          awareness: Math.min(99, p.attributes.awareness + 2),
          ...(p.attributes.jumping !== undefined ? { jumping: Math.min(99, p.attributes.jumping + 2) } : {})
        }
      }))
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Team Conditioning Surge complete! All ${userTeam.roster.length} players gained +3 Stamina, +2 Awareness & +2 Jumping!`,
      type: 'success'
    });
  };

  const handleMedicalRehab = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 50;
    let healedCount = 0;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      roster: team.roster.map(p => {
        if (p.injuryStatus) healedCount++;
        return { ...p, injuryStatus: undefined, morale: Math.min(100, p.morale + 6) };
      })
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: healedCount > 0
        ? `Cleared ${healedCount} injury(s) & restored team health +6% morale!`
        : `Roster recovery complete! Every player gained +6% morale!`,
      type: 'success'
    });
  };

  const handleBuyBudgetBoost = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 85;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      budget: team.budget + 20
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({ text: `Added +$20M Franchise Capital to ${userTeam.name}!`, type: 'success' });
  };

  const handleBuySalaryCapBoost = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 500;
    const currentCap = userTeam.salaryCap || 300;
    if (currentCap >= MAX_EXPANDED_SALARY_CAP) {
      audio.playClick();
      setNotice({
        text: `${userTeam.name} Salary Cap is already at the league maximum ($${MAX_EXPANDED_SALARY_CAP}M)!`,
        type: 'error'
      });
      return;
    }
    const nextCap = Math.min(MAX_EXPANDED_SALARY_CAP, currentCap + 100);
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      salaryCap: Math.min(MAX_EXPANDED_SALARY_CAP, (team.salaryCap || 300) + 100)
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Expanded ${userTeam.name} Salary Cap to $${nextCap}M (+$${nextCap - currentCap}M Cap Space)!`,
      type: 'success'
    });
  };

  const handleBuyDraftPick = () => {
    if (!requireCareer() || !careerData || !userTeam) return;
    if (picksBoughtThisSeason >= MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON) {
      audio.playClick();
      setNotice({
        text: `Season Limit Reached: You can buy at most ${MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON} 1st-Round Draft Picks per season (${picksBoughtThisSeason}/${MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON}).`,
        type: 'error'
      });
      return;
    }

    const cost = DRAFT_PICK_CRAZER_COST;
    const applyDraftPickUpdater = (latest: CareerSaveData): CareerSaveData => {
      const currentSeasonCount =
        latest.firstRoundPicksBoughtSeason === latest.season
          ? Math.max(0, latest.firstRoundPicksBoughtCount ?? 0)
          : 0;
      const nextCount = currentSeasonCount + 1;
      return {
        ...latest,
        firstRoundPicksBoughtSeason: latest.season,
        firstRoundPicksBoughtCount: nextCount,
        teams: latest.teams.map(team =>
          team.id === latest.userTeamId
            ? {
                ...team,
                draftPicks: [
                  {
                    id: `pick-shop-${Date.now()}`,
                    round: 1,
                    year: latest.season + (latest.phase === 'DRAFT' ? 0 : 1),
                    originalTeamId: team.id
                  },
                  ...team.draftPicks
                ]
              }
            : team
        )
      };
    };

    let ok = false;
    if (onApplyShopTransaction) {
      ok = onApplyShopTransaction(cost, (latest) => {
        const currentSeasonCount =
          latest.firstRoundPicksBoughtSeason === latest.season
            ? Math.max(0, latest.firstRoundPicksBoughtCount ?? 0)
            : 0;
        if (currentSeasonCount >= MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON) {
          return latest;
        }
        return applyDraftPickUpdater(latest);
      });
    } else if (onSpendCrazers(cost)) {
      onUpdateCareer(applyDraftPickUpdater(careerData));
      ok = true;
    }

    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Acquired extra 1st-Round Draft Pick (${picksBoughtThisSeason + 1}/${MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON} this season) for ${userTeam.name}!`,
      type: 'success'
    });
  };

  const handleFacilityFastTrack = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 115;
    const keys = ['training', 'medical', 'scouting', 'stadium', 'headquarters'] as const;
    const lowest = keys.find(k => userTeam.facilities[k] < 5);
    if (!lowest) {
      audio.playClick();
      setNotice({ text: `All ${userTeam.name} facilities are already maxed at Lv. 5!`, type: 'error' });
      return;
    }
    const nextLv = Math.min(5, userTeam.facilities[lowest] + 1);
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      facilities: {
        ...team.facilities,
        [lowest]: Math.min(5, team.facilities[lowest] + 1)
      }
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Upgraded ${lowest.toUpperCase()} Facility to Lv. ${nextLv}!`,
      type: 'success'
    });
  };

  const handleBuyMoraleBoost = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 60;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      fanApproval: Math.min(100, team.fanApproval + 12),
      chemistry: Math.min(100, (team.chemistry || 80) + 12),
      roster: team.roster.map(p => ({ ...p, morale: Math.min(100, p.morale + 12) }))
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({ text: `Boosted ${userTeam.name} Chemistry, Fan Approval & Player Morale by +12%!`, type: 'success' });
  };

  const handleEquipPlayerDrip = () => {
    if (!requireCareer() || !activePlayer) return;
    const cost = 40;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      roster: team.roster.map(p =>
        p.id === activePlayer.id
          ? {
              ...p,
              morale: Math.min(100, p.morale + 5),
              equipment: {
                ...p.equipment,
                visor: true,
                helmetStripe: true,
                gloves: true,
                armSleeves: true,
                socksStyle: 'HIGH'
              }
            }
          : p
      )
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Equipped Pro Visor, Gloves, Sleeves & High Socks on ${formatPlayerName(activePlayer)} (visible live on field)!`,
      type: 'success'
    });
  };

  const handleTeamSwagKit = () => {
    if (!requireCareer() || !userTeam) return;
    const cost = 65;
    const ok = runTeamPurchase(cost, (team) => ({
      ...team,
      fanApproval: Math.min(100, team.fanApproval + 8),
      roster: team.roster.map(p => ({
        ...p,
        equipment: {
          ...p.equipment,
          helmetStripe: true,
          gloves: true,
          armSleeves: true,
          socksStyle: 'HIGH'
        }
      }))
    }));
    if (!ok) {
      audio.playClick();
      setNotice({ text: `Need ${cost} Crazers (you have ${formatCrazers(crazers, careerData?.slotId)}).`, type: 'error' });
      return;
    }
    audio.playSelect();
    setNotice({
      text: `Equipped Game-Day Swag Gear Kit across ${userTeam.name} (+8% Fan Approval & live field gear)!`,
      type: 'success'
    });
  };

  const showSection = (sec: Exclude<ShopCategory, 'ALL'>) => category === 'ALL' || category === sec;

  const TABS: { id: ShopCategory; label: string; icon: React.ReactNode }[] = [
    { id: 'ALL', label: 'ALL', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'PLAYERS', label: 'PLAYERS', icon: <UserPlus className="w-3.5 h-3.5" /> },
    { id: 'UPGRADES', label: 'UPGRADES', icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: 'FRANCHISE', label: 'FRANCHISE', icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'GEAR', label: 'GEAR', icon: <Sparkles className="w-3.5 h-3.5" /> }
  ];

  return (
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-slate-900 border-2 border-amber-500/40 rounded-2xl max-w-4xl w-full max-h-[92vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Compact Pinned Top Title & Wallet Row */}
        <div className="shrink-0 px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shadow shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black font-athletic text-white tracking-wide truncate">
                CRAZERS EXCHANGE SHOP
              </h2>
              <p className="text-[10px] sm:text-xs text-slate-400 truncate">
                Slot #{careerData?.slotId} · Salary Cap ${userTeam?.salaryCap || 300}M / ${MAX_EXPANDED_SALARY_CAP}M
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {userTeam && (
              <div className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold tabular-nums flex items-center gap-1 ${
                capSpace >= 0
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-rose-950/80 border-rose-500/80 text-rose-200'
              }`}>
                <span className="text-[9px] text-slate-400 uppercase">Cap</span>
                <strong className={capSpace >= 0 ? 'text-emerald-400 font-black' : 'text-rose-400 font-black'}>
                  {formatMoney(capSpace)}
                </strong>
              </div>
            )}
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 border border-amber-300 text-[11px] font-mono font-black text-slate-950">
              <Zap className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{formatCrazers(crazers, careerData?.slotId)}</span>
            </div>
            <button
              onClick={() => { audio.playClick(); onClose(); }}
              className="h-8 px-2.5 flex items-center justify-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-slate-900 border border-slate-600 text-white text-[11px] font-black font-athletic cursor-pointer transition"
              aria-label="Close Shop"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">CLOSE</span>
            </button>
          </div>
        </div>

        {/* Compact Pinned Category Filter Tabs */}
        <div className="shrink-0 px-3.5 py-2 sm:px-5 sm:py-2.5 border-b border-slate-800/80 bg-slate-950/50 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => { audio.playClick(); setCategory(tab.id); }}
              className={`h-8 px-3 rounded-lg text-[11px] font-black font-athletic tracking-wider border transition whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                category === tab.id
                  ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                  : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Catalog Body */}
        <div className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 flex flex-col gap-4">

        {notice && (
          <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold ${
            notice.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
          }`}>
            {notice.text}
          </div>
        )}

        {/* Active Target Player Selector for Upgrades & Gear */}
        {userTeam && activePlayer && (category === 'ALL' || category === 'UPGRADES' || category === 'GEAR') && (
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-[10px] font-pixel text-amber-400 uppercase">TRAINING &amp; GEAR TARGET (SLOT #{careerData.slotId})</div>
              <div className="text-xs text-slate-200 font-semibold truncate">
                #{activePlayer.number} {formatPlayerName(activePlayer)} · {activePlayer.position} · {activePlayer.overall} OVR
                {activePlayer.position === 'QB' && (
                  <span className="text-amber-300 font-mono">
                    {' '}· Throw Limit {calculateQbMaxThrowYards(activePlayer.attributes.throwPower ?? 75, 100)} YDS
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Drawing Limit: {activePlayer.upgradesUsed ?? 0}/{activePlayer.maxUpgrades ?? 5}
              </div>
            </div>

            <select
              value={activePlayer.id}
              onChange={e => { audio.playClick(); setSelectedPlayerId(e.target.value); }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 border-2 border-slate-600 text-xs font-bold text-white outline-none"
            >
              {userTeam.roster.map(p => (
                <option key={p.id} value={p.id}>
                  {p.position} · #{p.number} {formatPlayerName(p)} ({p.overall} OVR)
                </option>
              ))}
            </select>
          </div>
        )}

        {!userTeam && (
          <div className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
            Load or start a Career Franchise to deliver purchased players, QB clinics &amp; cap boosts directly to your club. You earn Crazers in Quick Match, Franchise &amp; Practice Drills!
          </div>
        )}

        {/* Shop Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {showSection('PLAYERS') && (
            <>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-400 font-athletic font-black text-base">
                    <UserPlus className="w-4 h-4" />
                    <span>ROOKIE PROSPECT PACK</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Affordable 76–82 OVR high-upside prospect at a skill or defense spot (low Cap hit).
                  </p>
                </div>
                <button
                  disabled={crazers < 90}
                  onClick={() => handleBuyPlayerPack(90, 76, 82, ['RB', 'WR', 'TE', 'LB', 'CB'], 'Rookie Prospect Pack')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 90 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-orange-400 font-athletic font-black text-base">
                    <ShieldCheck className="w-4 h-4" />
                    <span>TRENCHES ENFORCER PACK</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Sign an 82–88 OVR Offensive Lineman or Pass Rusher to win the line of scrimmage.
                  </p>
                </div>
                <button
                  disabled={crazers < 120}
                  onClick={() => handleBuyPlayerPack(120, 82, 88, ['LT', 'LG', 'C', 'RG', 'RT', 'DE', 'DT'], 'Trenches Enforcer Pack')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 120 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sky-400 font-athletic font-black text-base">
                    <ShieldCheck className="w-4 h-4" />
                    <span>SHUTDOWN SECONDARY PACK</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Add an 82–89 OVR ball-hawk Cornerback, Safety, or Linebacker (uses Cap Space).
                  </p>
                </div>
                <button
                  disabled={crazers < 130}
                  onClick={() => handleBuyPlayerPack(130, 82, 89, ['CB', 'S', 'LB'], 'Shutdown Secondary Pack')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 130 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-amber-400 font-athletic font-black text-base">
                    <UserPlus className="w-4 h-4" />
                    <span>STAR PLAYER PACK</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Sign a newly scouted 83–90 OVR impact player directly to your roster (uses Cap Space).
                  </p>
                </div>
                <button
                  disabled={crazers < 140}
                  onClick={() => handleBuyPlayerPack(140, 83, 90, ['RB', 'WR', 'TE', 'DE', 'LB', 'CB', 'S'], 'Star Player Pack')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 140 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/35 flex flex-col justify-between gap-3 sm:col-span-2">
                <div>
                  <div className="flex items-center gap-2 text-indigo-400 font-athletic font-black text-base">
                    <Sparkles className="w-4 h-4" />
                    <span>FRANCHISE LEGEND PACK</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Acquire an elite 88–94 OVR offensive superstar (QB, WR, or RB) — uses real Salary Cap space.
                  </p>
                </div>
                <button
                  disabled={crazers < 195}
                  onClick={() => handleBuyPlayerPack(195, 88, 94, ['QB', 'WR', 'RB'], 'Franchise Legend Pack')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 195 CRAZERS</span>
                </button>
              </div>
            </>
          )}

          {showSection('UPGRADES') && (
            <>
              <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/35 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-amber-400 font-athletic font-black text-base">
                    <Crosshair className="w-4 h-4" />
                    <span>QB ARM CANNON CLINIC</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +4 Throw Power, +3 Accuracy &amp; +2 Vision on selected QB — extends live Throwing Limit YDS!
                  </p>
                </div>
                <button
                  disabled={crazers < 75}
                  onClick={() => handleTrainPlayer('QB_ARM')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>TRAIN QB FOR 75 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-cyan-400 font-athletic font-black text-base">
                    <Flame className="w-4 h-4" />
                    <span>SPEED, AGILITY &amp; STAMINA CAMP</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +3 Speed, +3 Agility &amp; +2 Stamina (+3 Mobility on QB) for the selected player above.
                  </p>
                </div>
                <button
                  disabled={crazers < 55}
                  onClick={() => handleTrainPlayer('SPEED_AGILITY')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>TRAIN FOR 55 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/35 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-400 font-athletic font-black text-base">
                    <Sparkles className="w-4 h-4" />
                    <span>ALL-ATTRIBUTE LEVEL-UP CLINIC</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +2 to EVERY attribute on the selected player (Speed, Stamina, Awareness, Jumping &amp; Skills).
                  </p>
                </div>
                <button
                  disabled={crazers < 85}
                  onClick={() => handleTrainPlayer('ALL_ATTRS')}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>LEVEL UP ALL FOR 85 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-violet-400 font-athletic font-black text-base">
                    <Unlock className="w-4 h-4" />
                    <span>+1 DRAWING LIMIT SLOT</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Expand the selected player's Drawing Limit by +1 upgrade slot (from 5 up to max 8!).
                  </p>
                </div>
                <button
                  disabled={crazers < 110}
                  onClick={handleUnlockDrawingLimit}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-white font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>UNLOCK FOR 110 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-400 font-athletic font-black text-base">
                    <TrendingUp className="w-4 h-4" />
                    <span>TEAM CONDITIONING SURGE</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    +3 Stamina, +2 Awareness &amp; +2 Jumping across every player on your active roster.
                  </p>
                </div>
                <button
                  disabled={crazers < 70}
                  onClick={handleTeamConditioning}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BOOST TEAM FOR 70 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3 sm:col-span-2">
                <div>
                  <div className="flex items-center gap-2 text-rose-400 font-athletic font-black text-base">
                    <HeartPulse className="w-4 h-4" />
                    <span>MEDICAL REHAB EXPRESS</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Instantly heal all active roster injuries and restore +6% Morale across the locker room.
                  </p>
                </div>
                <button
                  disabled={crazers < 50}
                  onClick={handleMedicalRehab}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>HEAL ROSTER FOR 50 CRAZERS</span>
                </button>
              </div>
            </>
          )}

          {showSection('FRANCHISE') && (
            <>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-300 font-athletic font-black text-base">
                    <DollarSign className="w-4 h-4" />
                    <span>+$20M CAPITAL INJECTION</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Convert Crazers into +$20M team budget for stadium &amp; facility construction.
                  </p>
                </div>
                <button
                  disabled={crazers < 85}
                  onClick={handleBuyBudgetBoost}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 85 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/35 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-300 font-athletic font-black text-base">
                      <Award className="w-4 h-4" />
                      <span>1ST-ROUND DRAFT PICK</span>
                    </div>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                      picksBoughtThisSeason >= MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                    }`}>
                      {picksBoughtThisSeason}/{MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON} YR
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Acquire an extra 1st-Round Draft Pick for your upcoming Draft war room (Max {MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON} per season).
                  </p>
                </div>
                <button
                  disabled={crazers < DRAFT_PICK_CRAZER_COST || picksBoughtThisSeason >= MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON}
                  onClick={handleBuyDraftPick}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>
                    {picksBoughtThisSeason >= MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON
                      ? `SEASON LIMIT REACHED (${MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON}/${MAX_SHOP_FIRST_ROUND_PICKS_PER_SEASON})`
                      : `BUY FOR ${DRAFT_PICK_CRAZER_COST} CRAZERS`}
                  </span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-indigo-300 font-athletic font-black text-base">
                    <Building2 className="w-4 h-4" />
                    <span>FACILITY FAST-TRACK (+1 LV)</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Immediately upgrade your lowest stadium, training, medical, or scouting facility by +1 Level.
                  </p>
                </div>
                <button
                  disabled={crazers < 115}
                  onClick={handleFacilityFastTrack}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>UPGRADE FOR 115 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/40 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-400 font-athletic font-black text-base">
                      <TrendingUp className="w-4 h-4" />
                      <span>+$100M SALARY CAP EXPANSION</span>
                    </div>
                    {userTeam && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                        ${userTeam.salaryCap}M/${MAX_EXPANDED_SALARY_CAP}M
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Permanently raise your franchise Salary Cap ceiling by +$100M (up to ${MAX_EXPANDED_SALARY_CAP}M max) to sign &amp; re-sign stars!
                  </p>
                </div>
                <button
                  disabled={crazers < 500 || (userTeam ? userTeam.salaryCap >= MAX_EXPANDED_SALARY_CAP : false)}
                  onClick={handleBuySalaryCapBoost}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>
                    {userTeam && userTeam.salaryCap >= MAX_EXPANDED_SALARY_CAP
                      ? `MAX CAP ($${MAX_EXPANDED_SALARY_CAP}M) REACHED`
                      : 'EXPAND CAP FOR 500 CRAZERS'}
                  </span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3 sm:col-span-2">
                <div>
                  <div className="flex items-center gap-2 text-sky-400 font-athletic font-black text-base">
                    <TrendingUp className="w-4 h-4" />
                    <span>CHEMISTRY &amp; HYPE SURGE</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Boost Team Chemistry, Fan Approval, and every player's Morale by +12%.
                  </p>
                </div>
                <button
                  disabled={crazers < 60}
                  onClick={handleBuyMoraleBoost}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>BUY FOR 60 CRAZERS</span>
                </button>
              </div>
            </>
          )}

          {showSection('GEAR') && (
            <>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-amber-300 font-athletic font-black text-base">
                    <Sparkles className="w-4 h-4" />
                    <span>PRO VISOR &amp; CHROME DRIP</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Equip tinted visor, helmet stripe, gloves, sleeves &amp; high socks on selected player (+5% Morale).
                  </p>
                </div>
                <button
                  disabled={crazers < 40}
                  onClick={handleEquipPlayerDrip}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>EQUIP FOR 40 CRAZERS</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-pink-400 font-athletic font-black text-base">
                    <Sparkles className="w-4 h-4" />
                    <span>TEAM SWAG GEAR KIT</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Outfit the entire squad with helmet stripes, pro gloves &amp; high socks (+8% Fan Approval).
                  </p>
                </div>
                <button
                  disabled={crazers < 65}
                  onClick={handleTeamSwagKit}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-40 text-white font-black text-xs font-athletic flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>OUTFIT FOR 65 CRAZERS</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Direct Links to Roster Upgrades & Free Agency */}
        {userTeam && (onOpenRoster || onOpenFreeAgency) && (
          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-400">
              Manage individual player upgrades &amp; free agent signings:
            </div>
            <div className="flex items-center gap-2">
              {onOpenRoster && (
                <button
                  onClick={() => { audio.playSelect(); onClose(); onOpenRoster(); }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs font-athletic flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>ROSTER STUDIO</span>
                </button>
              )}
              {onOpenFreeAgency && (
                <button
                  onClick={() => { audio.playSelect(); onClose(); onOpenFreeAgency(); }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-xs font-athletic flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>FREE AGENCY</span>
                </button>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
