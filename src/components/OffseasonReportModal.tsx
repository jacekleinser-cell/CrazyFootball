import React from 'react';
import { OffseasonReport } from '../types';
import { Award, TrendingUp, UserMinus, FileText, ArrowRight, X } from 'lucide-react';
import { audio } from '../utils/audio';

interface OffseasonReportModalProps {
  report: OffseasonReport;
  teamAbbr: string;
  onDismiss: () => void;
}

export const OffseasonReportModal: React.FC<OffseasonReportModalProps> = ({
  report,
  teamAbbr,
  onDismiss
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-950 border-b border-slate-800">
          <div>
            <div className="text-xs font-mono text-amber-400 tabular-nums">
              Season {report.seasonEnded} Concluded · Entering Season {report.nextSeason}
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-athletic text-white mt-0.5">
              Offseason Retirement, Hall of Fame &amp; Roster Report
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onDismiss();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            aria-label="Close offseason report"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[72vh] overflow-y-auto">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left tabular-nums">
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-400">League Retirements</div>
              <div className="text-xl font-black text-white mt-0.5">{report.totalLeagueRetirements}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-400">{teamAbbr} Retirees</div>
              <div className="text-xl font-black text-amber-300 mt-0.5">{report.userRetirements.length}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-400">New HOF Class</div>
              <div className="text-xl font-black text-emerald-400 mt-0.5">{report.hofInductees.length}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-400">{teamAbbr} Contract Moves</div>
              <div className="text-xl font-black text-sky-400 mt-0.5">{report.userContractMoves.length}</div>
            </div>
          </div>

          {/* Hall of Fame Inductees */}
          {report.hofInductees.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-black font-athletic text-amber-300">
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Canton Hall of Fame Class</span>
              </div>
              <div className="divide-y divide-slate-800 border border-amber-500/35 rounded-xl bg-slate-950/75">
                {report.hofInductees.map((hof, idx) => (
                  <div key={`${hof.playerName}-${idx}`} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <div className="min-w-0">
                      <div className="font-bold text-white">
                        {hof.position} {hof.playerName} · {hof.teamAbbr}
                      </div>
                      <div className="text-slate-400 mt-0.5 truncate">{hof.highlight}</div>
                    </div>
                    <div className="font-mono text-amber-300 font-bold shrink-0">
                      {hof.overallPeak} OVR · {hof.championships} Rings · {hof.mvps} MVP
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Franchise Retirements & League Legends */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-black font-athletic text-slate-100">
              <UserMinus className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Retirements ({teamAbbr} &amp; Notable Veterans)</span>
            </div>

            {report.userRetirements.length === 0 && report.notableLeagueRetirements.length === 0 ? (
              <div className="px-4 py-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No {teamAbbr} players or marquee league veterans retired after Season {report.seasonEnded}.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950/70">
                {[...report.userRetirements, ...report.notableLeagueRetirements].map(ret => (
                  <div key={ret.playerId} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <div className="min-w-0">
                      <div className="font-bold text-white">
                        {ret.position} {ret.playerName} · {ret.teamAbbr}
                        {ret.hofInducted ? ' · Hall of Fame' : ''}
                      </div>
                      <div className="text-slate-400 mt-0.5">{ret.careerLine}</div>
                    </div>
                    <div className="font-mono text-slate-300 shrink-0">
                      Age {ret.age} · {ret.experience} Yr · {ret.overall} OVR
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Contract Expirations & Signings */}
          {report.userContractMoves.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-black font-athletic text-sky-300">
                <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{teamAbbr} Contracts &amp; Free Agency Transactions</span>
              </div>
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950/70">
                {report.userContractMoves.map((mv, idx) => (
                  <div key={`${mv.playerName}-${idx}`} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <div className="font-semibold text-white">
                      {mv.position} {mv.playerName} ({mv.overall} OVR)
                    </div>
                    <div className={`font-mono font-bold shrink-0 ${
                      mv.action === 'RE-SIGNED'
                        ? 'text-emerald-400'
                        : mv.action === 'SIGNED_FA'
                          ? 'text-sky-400'
                          : 'text-rose-400'
                    }`}>
                      {mv.action === 'RE-SIGNED' && `Re-Signed · ${mv.years}y / $${mv.salary}M`}
                      {mv.action === 'SIGNED_FA' && `Signed FA · ${mv.years}y / $${mv.salary}M`}
                      {mv.action === 'DEPARTED_FA' && 'Contract Expired · Left to FA'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Offseason Progression & Aging */}
          {report.userTopProgressions.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-black font-athletic text-emerald-300">
                <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{teamAbbr} Player Development &amp; Aging</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {report.userTopProgressions.map((prog, idx) => (
                  <div key={`${prog.playerName}-${idx}`} className="px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-slate-200 truncate">
                      {prog.position} {prog.playerName} · Age {prog.age}
                    </span>
                    <span className={`font-mono font-bold shrink-0 ml-2 ${prog.delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {prog.oldOverall} → {prog.newOverall} ({prog.delta > 0 ? `+${prog.delta}` : prog.delta})
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={() => {
              audio.playSelect();
              onDismiss();
            }}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm font-athletic flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Continue to Season {report.nextSeason} Draft</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
