import React, { useState } from 'react';
import { Team, FacilityLevels } from '../types';
import { audio } from '../utils/audio';
import { formatCrazers } from '../utils/storage';
import { ArrowLeft, Building, DollarSign, Dumbbell, Stethoscope, Search, Home, Zap } from 'lucide-react';

interface FacilitiesViewProps {
  team: Team;
  crazers: number;
  onSpendCrazers: (cost: number) => boolean;
  onUpdateTeam: (updatedTeam: Team) => void;
  onBack: () => void;
}

export const FacilitiesView: React.FC<FacilitiesViewProps> = ({
  team,
  crazers,
  onSpendCrazers,
  onUpdateTeam,
  onBack
}) => {
  const [notice, setNotice] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const facilities = team.facilities || {
    stadium: 2,
    training: 2,
    medical: 2,
    scouting: 2,
    headquarters: 2
  };

  const getUpgradeCost = (currentLvl: number) => {
    return currentLvl * 6; // $6M, $12M, $18M, $24M
  };

  const getCrazersCost = (currentLvl: number) => {
    return currentLvl * 75; // 75, 150, 225, 300 Crazers
  };

  const handleUpgrade = (facilityKey: keyof FacilityLevels, payWith: 'BUDGET' | 'CRAZERS') => {
    const currentLvl = facilities[facilityKey];
    if (currentLvl >= 5) {
      setNotice({ text: 'This facility is already at maximum level 5!', type: 'error' });
      return;
    }

    if (payWith === 'BUDGET') {
      const cost = getUpgradeCost(currentLvl);
      if (team.budget < cost) {
        audio.playClick();
        setNotice({
          text: `Insufficient budget! Needs $${cost}M (you have $${team.budget}M). Try upgrading with Crazers!`,
          type: 'error'
        });
        return;
      }

      audio.playSelect();
      onUpdateTeam({
        ...team,
        budget: team.budget - cost,
        facilities: {
          ...facilities,
          [facilityKey]: currentLvl + 1
        }
      });
      setNotice({ text: `Facility upgraded to Level ${currentLvl + 1}!`, type: 'success' });
    } else {
      const crazersCost = getCrazersCost(currentLvl);
      if (!onSpendCrazers(crazersCost)) {
        audio.playClick();
        setNotice({
          text: `Need ${crazersCost} Crazers (you have ${formatCrazers(crazers)}).`,
          type: 'error'
        });
        return;
      }

      audio.playSelect();
      onUpdateTeam({
        ...team,
        facilities: {
          ...facilities,
          [facilityKey]: currentLvl + 1
        }
      });
      setNotice({
        text: `Facility upgraded to Level ${currentLvl + 1} with ${crazersCost} Crazers!`,
        type: 'success'
      });
    }
  };

  const facilityConfigs = [
    {
      key: 'stadium' as keyof FacilityLevels,
      name: 'Stadium & Arena',
      icon: <Building className="w-6 h-6 text-amber-400" />,
      benefit: 'Increases ticket revenue, crowd roar, and home-field rating advantage (+1 to +5).',
      level: facilities.stadium
    },
    {
      key: 'training' as keyof FacilityLevels,
      name: 'Training Complex',
      icon: <Dumbbell className="w-6 h-6 text-emerald-400" />,
      benefit: 'Accelerates player XP gain, progression drills, and overall rating improvements.',
      level: facilities.training
    },
    {
      key: 'medical' as keyof FacilityLevels,
      name: 'Medical & Rehab Center',
      icon: <Stethoscope className="w-6 h-6 text-rose-400" />,
      benefit: 'Decreases injury severity, reduces recovery weeks, and protects stamina.',
      level: facilities.medical
    },
    {
      key: 'scouting' as keyof FacilityLevels,
      name: 'Scouting Department',
      icon: <Search className="w-6 h-6 text-indigo-400" />,
      benefit: 'Grants +3 extra scouting points per draft round to uncover elite rookie potential.',
      level: facilities.scouting
    },
    {
      key: 'headquarters' as keyof FacilityLevels,
      name: 'Franchise Headquarters',
      icon: <Home className="w-6 h-6 text-purple-400" />,
      benefit: 'Boosts baseline squad morale and attracts premier free agent talent.',
      level: facilities.headquarters
    }
  ];

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-6 p-6 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
      {/* Header */}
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
              <Building className="w-5 h-5 text-purple-400" />
              <h1 className="text-2xl font-black font-athletic text-white">FACILITIES & STADIUM</h1>
            </div>
            <div className="text-xs text-slate-400">
              Upgrade franchise infrastructure with Team Budget or Crazers
            </div>
          </div>
        </div>

        {/* Budget & Crazers balance */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs">
            <Zap className="w-4 h-4 text-amber-400" />
            <strong className="text-amber-200 font-mono">{formatCrazers(crazers)} CRAZERS</strong>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <span className="text-slate-400">Available Capital:</span>
            <strong className="text-white font-mono text-sm">${team.budget}M</strong>
          </div>
        </div>
      </div>

      {notice && (
        <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold ${
          notice.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {notice.text}
        </div>
      )}

      {/* Facilities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {facilityConfigs.map(item => {
          const cost = getUpgradeCost(item.level);
          const crazersCost = getCrazersCost(item.level);
          const isMax = item.level >= 5;

          return (
            <div
              key={item.key}
              className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      {item.icon}
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-white">{item.name}</h3>
                      <div className="text-xs text-slate-400 font-mono">Level {item.level} of 5</div>
                    </div>
                  </div>

                  {/* Level Pips */}
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-3 h-3 rounded-sm ${
                          i < item.level ? 'bg-amber-400 shadow-sm' : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-300 mt-3">{item.benefit}</p>
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  {isMax ? (
                    <span className="text-emerald-400 font-pixel text-[10px]">MAX LEVEL</span>
                  ) : (
                    <span className="text-slate-400">
                      Lvl {item.level + 1} Cost: <strong className="text-emerald-400 font-mono">${cost}M</strong> or{' '}
                      <strong className="text-amber-400 font-mono">{crazersCost} Crazers</strong>
                    </span>
                  )}
                </div>

                {!isMax && (
                  <div className="flex items-center gap-2">
                    <button
                      disabled={team.budget < cost}
                      onClick={() => handleUpgrade(item.key, 'BUDGET')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-xs font-athletic transition shadow"
                    >
                      ${cost}M
                    </button>
                    <button
                      disabled={crazers < crazersCost}
                      onClick={() => handleUpgrade(item.key, 'CRAZERS')}
                      className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center gap-1 transition shadow"
                    >
                      <Zap className="w-3 h-3" />
                      <span>{crazersCost}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
