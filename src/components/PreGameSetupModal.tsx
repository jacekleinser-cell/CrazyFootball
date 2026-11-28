import React, { useState } from 'react';
import { BallStyle, GameplanType, PreGameConfig, RivalryRecord, Team, TeamStanding, UniformStyle, WeatherType } from '../types';
import { resolveUniformColors } from '../data/teams';
import { describeMatchupRivalry } from '../data/rivalries';
import { calculateTeamRating } from '../franchise/simulation';
import { audio } from '../utils/audio';
import { ArrowLeft, Play, Users, Sparkles, CloudSun, Flame, Shield } from 'lucide-react';

interface PreGameSetupModalProps {
  homeTeam: Team;
  awayTeam: Team;
  userTeamId: string;
  homeStanding?: TeamStanding;
  awayStanding?: TeamStanding;
  rivalrySeries?: RivalryRecord;
  initialWeather: WeatherType;
  allowWeatherChange?: boolean;
  matchLabel?: string;
  onInspectTeamRoster: (team: Team) => void;
  onConfirmKickoff: (config: PreGameConfig) => void;
  onCancel: () => void;
}

const BALL_OPTIONS: {
  id: BallStyle;
  name: string;
  desc: string;
  body: string;
  stroke: string;
  laces: string;
  stripe?: string;
}[] = [
  { id: 'CLASSIC', name: 'Pro Leather', desc: 'Official gridiron pigskin', body: '#92400e', stroke: '#fef3c7', laces: '#ffffff' },
  { id: 'RETRO_STRIPE', name: 'College Stripe', desc: 'White end-stripes for spiral sight', body: '#7c2d12', stroke: '#fde68a', laces: '#ffffff', stripe: '#ffffff' },
  { id: 'NEON_NIGHT', name: 'Night Volt', desc: 'High-contrast electric glow', body: '#0f172a', stroke: '#38bdf8', laces: '#38bdf8', stripe: '#facc15' },
  { id: 'CHAMPIONSHIP_GOLD', name: 'Crazy Gold', desc: 'Championship trophy edition', body: '#ca8a04', stroke: '#fef08a', laces: '#ffffff', stripe: '#090d16' },
  { id: 'SNOW_GRIP', name: 'Arctic Pro', desc: 'Tactical white winter grip', body: '#e2e8f0', stroke: '#0f172a', laces: '#ea580c', stripe: '#0284c7' }
];

const UNIFORM_OPTIONS: { id: UniformStyle; label: string }[] = [
  { id: 'PRIMARY', label: 'Home Primary' },
  { id: 'AWAY_WHITE', label: 'Road Whites' },
  { id: 'ALTERNATE', label: 'Alternate' },
  { id: 'COLOR_RUSH', label: 'Color Rush' }
];

const WEATHER_OPTIONS: { id: WeatherType; label: string }[] = [
  { id: 'CLEAR', label: 'Sunny Clear' },
  { id: 'CLOUDY', label: 'Overcast' },
  { id: 'NIGHT', label: 'Night Lights' },
  { id: 'RAIN', label: 'Rainstorm' },
  { id: 'FOG', label: 'Dense Fog' },
  { id: 'WINDY', label: 'Gale Winds' },
  { id: 'SNOW', label: 'Snow Bowl' }
];

const UniformSwatch: React.FC<{ team: Team; variant: UniformStyle }> = ({ team, variant }) => {
  const c = resolveUniformColors(team, variant);
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <span
        className="w-4 h-4 rounded-full border border-slate-950 shadow-sm"
        style={{ backgroundColor: c.helmet }}
        title="Helmet"
      />
      <span
        className="w-5 h-5 rounded border border-slate-950 shadow-sm flex items-center justify-center text-[8px] font-black font-athletic"
        style={{ backgroundColor: c.jersey, color: c.text }}
        title="Jersey"
      >
        88
      </span>
      <span
        className="w-3.5 h-4 rounded-sm border border-slate-950 shadow-sm"
        style={{ backgroundColor: c.pants }}
        title="Pants"
      />
    </div>
  );
};

const GAMEPLAN_OPTIONS: { id: GameplanType; label: string; desc: string }[] = [
  { id: 'BALANCED', label: 'Balanced Pro', desc: 'Standard execution' },
  { id: 'AIR_RAID', label: 'Air Raid', desc: '+WR route speed' },
  { id: 'GROUND_POUND', label: 'Ground & Pound', desc: '+Run block & stiff-arm' },
  { id: 'BLITZ_HEAVY', label: 'Heavy Blitz', desc: '+Pass rush & blitzes' },
  { id: 'PREVENT_SHELL', label: 'Ball Hawk Shell', desc: '+Deep DB coverage' }
];

export const PreGameSetupModal: React.FC<PreGameSetupModalProps> = ({
  homeTeam,
  awayTeam,
  userTeamId,
  homeStanding,
  awayStanding,
  rivalrySeries,
  initialWeather,
  allowWeatherChange = true,
  matchLabel = 'PRE-GAME MATCHUP SETUP',
  onInspectTeamRoster,
  onConfirmKickoff,
  onCancel
}) => {
  const isUserHome = homeTeam.id === userTeamId;
  const [ballStyle, setBallStyle] = useState<BallStyle>('CLASSIC');
  const [awayUniform, setAwayUniform] = useState<UniformStyle>('AWAY_WHITE');
  const [homeUniform, setHomeUniform] = useState<UniformStyle>('PRIMARY');
  const [weather, setWeather] = useState<WeatherType>(initialWeather);
  const [gameplan, setGameplan] = useState<GameplanType>('BALANCED');

  const awayRating = calculateTeamRating(awayTeam);
  const homeRating = calculateTeamRating(homeTeam);
  const awayInjuredCount = awayTeam.roster.filter(p => Boolean(p.injuryStatus)).length;
  const homeInjuredCount = homeTeam.roster.filter(p => Boolean(p.injuryStatus)).length;
  const rivalryInfo = describeMatchupRivalry(homeTeam, awayTeam);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border-2 border-slate-800 rounded-2xl max-w-5xl w-full p-4 sm:p-6 shadow-2xl flex flex-col gap-4 my-2">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <button
              onClick={() => { audio.playClick(); onCancel(); }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[10px] font-pixel text-amber-400 uppercase">{matchLabel}</div>
              <h2 className="text-xl sm:text-2xl font-black font-athletic text-white">
                GAMEDAY GEAR, UNIFORMS &amp; SCOUTING
              </h2>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-mono">
            {homeTeam.stadiumName}
          </div>
        </div>

        {rivalryInfo.isRivalry && (
          <div className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-950/70 via-slate-900 to-amber-950/40 border border-rose-500/45 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-200">
              <Flame className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{rivalryInfo.rivalryName}</span>
              <span className="text-amber-300">· {rivalryInfo.trophyName}</span>
            </div>
            <div className="text-[11px] font-mono font-bold text-amber-300 tabular-nums">
              {rivalrySeries ? `H2H ${rivalrySeries.winsA}-${rivalrySeries.winsB}${rivalrySeries.ties ? `-${rivalrySeries.ties}` : ''} · ` : ''}
              +100 CRAZERS WIN BONUS
            </div>
          </div>
        )}

        {/* Clickable Team Matchup Cards (Click either team to inspect full roster!) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Away Team Card */}
          <button
            type="button"
            onClick={() => { audio.playClick(); onInspectTeamRoster(awayTeam); }}
            className={`group p-4 rounded-xl border-2 text-left transition flex items-center justify-between gap-3 ${
              !isUserHome
                ? 'border-amber-400/70 bg-amber-500/10 hover:bg-amber-500/15'
                : 'border-slate-800 bg-slate-950/80 hover:border-sky-400/70'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center font-athletic font-black text-lg shrink-0 shadow"
                style={{
                  backgroundColor: awayTeam.colors.primary,
                  color: awayTeam.colors.text,
                  border: `2px solid ${awayTeam.colors.accent}`
                }}
              >
                {awayTeam.abbreviation}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-pixel text-slate-400">
                  AWAY {!isUserHome ? '· YOU' : '· CPU'}
                </div>
                <div className="font-black text-base text-white truncate group-hover:text-amber-300 transition">
                  {awayTeam.city} {awayTeam.name}
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums">
                  {awayStanding ? `${awayStanding.wins}-${awayStanding.losses} · ` : ''}OVR {awayRating.overall} (OFF {awayRating.offense} / DEF {awayRating.defense})
                  {awayInjuredCount > 0 && <span className="text-rose-400"> · {awayInjuredCount} INJ</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0 gap-1">
              <span className="px-2.5 py-1 rounded-lg bg-slate-800 group-hover:bg-sky-500 group-hover:text-slate-950 text-[11px] font-bold text-sky-300 flex items-center gap-1 transition">
                <Users className="w-3.5 h-3.5" />
                <span>Roster</span>
              </span>
            </div>
          </button>

          {/* Home Team Card */}
          <button
            type="button"
            onClick={() => { audio.playClick(); onInspectTeamRoster(homeTeam); }}
            className={`group p-4 rounded-xl border-2 text-left transition flex items-center justify-between gap-3 ${
              isUserHome
                ? 'border-amber-400/70 bg-amber-500/10 hover:bg-amber-500/15'
                : 'border-slate-800 bg-slate-950/80 hover:border-sky-400/70'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center font-athletic font-black text-lg shrink-0 shadow"
                style={{
                  backgroundColor: homeTeam.colors.primary,
                  color: homeTeam.colors.text,
                  border: `2px solid ${homeTeam.colors.accent}`
                }}
              >
                {homeTeam.abbreviation}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-pixel text-amber-400">
                  HOME {isUserHome ? '· YOU' : '· CPU'}
                </div>
                <div className="font-black text-base text-white truncate group-hover:text-amber-300 transition">
                  {homeTeam.city} {homeTeam.name}
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums">
                  {homeStanding ? `${homeStanding.wins}-${homeStanding.losses} · ` : ''}OVR {homeRating.overall} (OFF {homeRating.offense} / DEF {homeRating.defense})
                  {homeInjuredCount > 0 && <span className="text-rose-400"> · {homeInjuredCount} INJ</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0 gap-1">
              <span className="px-2.5 py-1 rounded-lg bg-slate-800 group-hover:bg-amber-400 group-hover:text-slate-950 text-[11px] font-bold text-amber-300 flex items-center gap-1 transition">
                <Users className="w-3.5 h-3.5" />
                <span>Roster</span>
              </span>
            </div>
          </button>
        </div>

        {/* Football Selection */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-[10px] font-pixel text-amber-400 uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            <span>CHOOSE GAME FOOTBALL</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {BALL_OPTIONS.map(ball => {
              const selected = ballStyle === ball.id;
              return (
                <button
                  key={ball.id}
                  type="button"
                  onClick={() => { audio.playClick(); setBallStyle(ball.id); }}
                  className={`p-3 rounded-xl border text-left transition flex flex-col items-center text-center gap-2 ${
                    selected
                      ? 'border-amber-400 bg-amber-500/15 shadow-lg'
                      : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                  }`}
                >
                  <svg viewBox="0 0 60 36" className="w-14 h-9">
                    <ellipse cx="30" cy="18" rx="22" ry="12" fill={ball.body} stroke={ball.stroke} strokeWidth="2" />
                    {ball.stripe && (
                      <>
                        <rect x="13" y="9" width="3.5" height="18" rx="1" fill={ball.stripe} />
                        <rect x="43.5" y="9" width="3.5" height="18" rx="1" fill={ball.stripe} />
                      </>
                    )}
                    <line x1="21" y1="18" x2="39" y2="18" stroke={ball.laces} strokeWidth="2" strokeLinecap="round" />
                    <line x1="24" y1="14.5" x2="24" y2="21.5" stroke={ball.laces} strokeWidth="1.5" />
                    <line x1="28" y1="14.5" x2="28" y2="21.5" stroke={ball.laces} strokeWidth="1.5" />
                    <line x1="32" y1="14.5" x2="32" y2="21.5" stroke={ball.laces} strokeWidth="1.5" />
                    <line x1="36" y1="14.5" x2="36" y2="21.5" stroke={ball.laces} strokeWidth="1.5" />
                  </svg>
                  <div>
                    <div className={`text-xs font-bold font-athletic ${selected ? 'text-amber-300' : 'text-white'}`}>
                      {ball.name}
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">{ball.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Uniforms Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Away Uniforms */}
          <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5">
            <div className="text-[10px] font-pixel text-slate-400 uppercase">
              {awayTeam.abbreviation} UNIFORM (AWAY)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {UNIFORM_OPTIONS.map(u => {
                const active = awayUniform === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => { audio.playClick(); setAwayUniform(u.id); }}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                      active
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-bold font-athletic truncate">{u.label}</span>
                    <UniformSwatch team={awayTeam} variant={u.id} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Home Uniforms */}
          <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5">
            <div className="text-[10px] font-pixel text-amber-400 uppercase">
              {homeTeam.abbreviation} UNIFORM (HOME)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {UNIFORM_OPTIONS.map(u => {
                const active = homeUniform === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => { audio.playClick(); setHomeUniform(u.id); }}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                      active
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-bold font-athletic truncate">{u.label}</span>
                    <UniformSwatch team={homeTeam} variant={u.id} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Coach Gameday Strategy */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[10px] font-pixel text-emerald-400 uppercase">
            <Shield className="w-3.5 h-3.5" />
            <span>GAMEDAY COACH STRATEGY</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {GAMEPLAN_OPTIONS.map(gp => {
              const active = gameplan === gp.id;
              return (
                <button
                  key={gp.id}
                  type="button"
                  onClick={() => { audio.playClick(); setGameplan(gp.id); }}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className={`text-xs font-bold font-athletic ${active ? 'text-emerald-300' : 'text-white'}`}>
                    {gp.label}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">{gp.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Weather & Kickoff CTA */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 flex items-center gap-1.5 mr-1">
              <CloudSun className="w-4 h-4 text-amber-400" />
              <span>Conditions:</span>
            </span>
            {allowWeatherChange ? (
              <div className="flex flex-wrap gap-1.5">
                {WEATHER_OPTIONS.map(w => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => { audio.playClick(); setWeather(w.id); }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold font-athletic transition ${
                      weather === w.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="px-3 py-1 rounded-lg bg-slate-800 text-amber-300 text-xs font-bold font-athletic">
                {WEATHER_OPTIONS.find(w => w.id === weather)?.label || weather}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playSelect();
              onConfirmKickoff({ ballStyle, homeUniform, awayUniform, weather, gameplan });
            }}
            className="min-h-[48px] px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic flex items-center gap-2 shadow-xl transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>KICK OFF GAME</span>
          </button>
        </div>
      </div>
    </div>
  );
};
