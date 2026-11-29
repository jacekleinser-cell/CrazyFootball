import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CareerSaveData, GameSettings } from '../types';
import { audio } from '../utils/audio';
import { listSaveSlots, getSettings, saveSettings } from '../utils/storage';
import { CrazyLogo } from './CrazyLogo';
import {
  Play,
  Trophy,
  Zap,
  Sliders,
  Volume2,
  VolumeX,
  Music,
  FolderOpen,
  BookOpen,
  ChevronRight
} from 'lucide-react';

interface MainMenuProps {
  crazers: number;
  settings?: GameSettings;
  activeCareer?: CareerSaveData | null;
  refreshKey?: number;
  onContinueCareer: () => void;
  onNewCareer: () => void;
  onOpenSaveSlots: () => void;
  onQuickMatch: () => void;
  onOpenGuide: () => void;
  onSettings: () => void;
  onUpdateSettings?: (updated: GameSettings) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  crazers,
  settings,
  activeCareer,
  refreshKey = 0,
  onContinueCareer,
  onNewCareer,
  onOpenSaveSlots,
  onQuickMatch,
  onOpenGuide,
  onSettings,
  onUpdateSettings
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedSettings = settings || getSettings();
  const [isAudioMuted, setIsAudioMuted] = useState(
    () => resolvedSettings.soundVolume === 0 && resolvedSettings.musicVolume === 0 && resolvedSettings.crowdVolume === 0
  );
  const [isMusicOn, setIsMusicOn] = useState(false);

  const slotCount = useMemo(() => {
    const slots = listSaveSlots();
    return slots.filter(s => !s.empty).length;
  }, [refreshKey, activeCareer]);

  const activeTeam = useMemo(() => {
    if (!activeCareer) return null;
    return activeCareer.teams.find(t => t.id === activeCareer.userTeamId) || null;
  }, [activeCareer]);

  const activeStanding = useMemo(() => {
    if (!activeCareer) return null;
    return activeCareer.standings[activeCareer.userTeamId] || null;
  }, [activeCareer]);

  const activeTeamOvr = useMemo(() => {
    if (!activeTeam || activeTeam.roster.length === 0) return 0;
    const starters = activeTeam.roster.filter(p => !p.isBenched);
    const pool = starters.length > 0 ? starters : activeTeam.roster;
    const sum = pool.reduce((acc, p) => acc + p.overall, 0);
    return Math.round(sum / pool.length);
  }, [activeTeam]);

  useEffect(() => {
    const s = settings || getSettings();
    audio.setVolumes(s.soundVolume, s.musicVolume, s.crowdVolume);
    setIsAudioMuted(s.soundVolume === 0 && s.musicVolume === 0 && s.crowdVolume === 0);
    setIsMusicOn(audio.isMusicActive());
  }, [settings]);

  useEffect(() => {
    return () => {
      audio.stopMenuMusic();
    };
  }, []);

  // Stadium Night Field Backdrop Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let time = 0;

    const drawRunner = (
      x: number,
      y: number,
      jersey: string,
      helmet: string,
      pants: string,
      stride: number,
      hasBall = false,
      num = 12,
      throwing = false
    ) => {
      const px = Math.round(x);
      const py = Math.round(y);
      const swing = Math.sin(stride);

      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(px, py + 12, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawLeg = (hipOffset: number, legSwing: number) => {
        const kneeX = px + hipOffset + legSwing * 2.5;
        const kneeY = py + 5.5;
        const footX = px + hipOffset + legSwing * 5.2;
        const footY = py + 11 - Math.max(0, Math.abs(legSwing)) * 1.5;

        ctx.strokeStyle = pants;
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px + hipOffset, py + 1);
        ctx.lineTo(kneeX, kneeY);
        ctx.stroke();

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.ellipse(footX + 1.5, footY + 0.5, 3.5, 2, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      drawLeg(-2.5, -swing);
      drawLeg(2.5, swing);

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.moveTo(px - 8, py - 9);
      ctx.lineTo(px + 8, py - 9);
      ctx.lineTo(px + 6, py + 2.5);
      ctx.lineTo(px - 6, py + 2.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = jersey;
      ctx.beginPath();
      ctx.moveTo(px - 7, py - 8);
      ctx.lineTo(px + 7, py - 8);
      ctx.lineTo(px + 5, py + 1.5);
      ctx.lineTo(px - 5, py + 1.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(px - 7, py - 7, 2.5, 3);
      ctx.fillRect(px + 4.5, py - 7, 2.5, 3);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6.5px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), px, py - 3.5);

      ctx.strokeStyle = '#e8b48e';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (throwing) {
        ctx.moveTo(px - 5, py - 6.5);
        ctx.lineTo(px - 9, py - 11);
      } else {
        ctx.moveTo(px + 5, py - 6);
        ctx.lineTo(px + 7.5 + swing * 2, py - 1);
      }
      ctx.stroke();

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(px + 0.5, py - 13.5, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = helmet;
      ctx.beginPath();
      ctx.arc(px + 0.5, py - 13.5, 5.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e8b48e';
      ctx.fillRect(px + 2, py - 15, 3, 3.8);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px + 3, py - 15);
      ctx.lineTo(px + 6.5, py - 14.5);
      ctx.lineTo(px + 6.5, py - 10.8);
      ctx.lineTo(px + 2.8, py - 10.8);
      ctx.stroke();

      if (hasBall) {
        const bx = throwing ? px - 9 : px + 7.5;
        const by = throwing ? py - 12 : py - 2.5;
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.ellipse(bx, by, 4.5, 2.8, throwing ? -0.4 : 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx - 1.5, by - 0.5, 3, 1);
      }
    };

    const render = () => {
      time += 0.025;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.42);
      skyGrad.addColorStop(0, '#03060c');
      skyGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.42);

      const fieldTop = Math.floor(h * 0.42);
      for (let row = 0; row < 5; row++) {
        const rowY = fieldTop - (row + 1) * 14;
        ctx.fillStyle = row % 2 === 0 ? '#111827' : '#0b1220';
        ctx.fillRect(0, rowY, w, 14);
        ctx.fillStyle = '#060a12';
        ctx.fillRect(0, rowY + 12, w, 2);
      }

      ctx.fillStyle = '#0b1322';
      ctx.fillRect(0, fieldTop - 8, w, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, fieldTop - 8, w, 2);

      const drawFloodlight = (lx: number) => {
        ctx.save();
        const beam = ctx.createRadialGradient(lx, 24, 12, lx, h * 0.72, 460);
        beam.addColorStop(0, 'rgba(254, 243, 199, 0.24)');
        beam.addColorStop(0.55, 'rgba(254, 243, 199, 0.04)');
        beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(lx - 26, 20);
        ctx.lineTo(lx + 26, 20);
        ctx.lineTo(lx + 280, h);
        ctx.lineTo(lx - 280, h);
        ctx.fill();

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx - 4, 16, 8, 44);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(lx - 20, 10, 40, 12);
        ctx.fillStyle = '#fef9c3';
        for (let b = -16; b <= 12; b += 7) {
          ctx.fillRect(lx + b, 13, 4, 3);
          ctx.fillRect(lx + b, 17, 4, 3);
        }
        ctx.restore();
      };

      drawFloodlight(w * 0.18);
      drawFloodlight(w * 0.82);

      const turfH = h - fieldTop;
      const bandW = 64;
      for (let x = 0; x < w; x += bandW) {
        const idx = Math.floor(x / bandW);
        ctx.fillStyle = idx % 2 === 0 ? '#14532d' : '#114424';
        ctx.fillRect(x, fieldTop, bandW, turfH);
      }

      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(0, fieldTop, w, 3);
      for (let x = 64; x < w; x += 64) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, fieldTop + 3, 2, turfH - 6);
        ctx.fillRect(x - 4, fieldTop + turfH * 0.38, 10, 2);
        ctx.fillRect(x - 4, fieldTop + turfH * 0.65, 10, 2);
      }

      const cycle = (time * 0.32) % 1;
      const qbX = 160;
      const qbY = fieldTop + 175;
      const jerseyColor = activeTeam?.colors.primary || '#f59e0b';
      const helmetColor = activeTeam?.colors.helmet || '#b45309';

      for (let i = 0; i < 3; i++) {
        const ly = fieldTop + 140 + i * 32;
        drawRunner(230, ly, jerseyColor, helmetColor, '#f8fafc', time * 3.8 + i, false, 70 + i);
        drawRunner(256, ly, '#b91c1c', '#7f1d1d', '#cbd5e1', time * 4 + i + 1, false, 90 + i);
      }

      const wrX = 245 + cycle * 610;
      const wrY = fieldTop + 95 + Math.sin(cycle * Math.PI * 2) * 12;
      drawRunner(wrX, wrY, jerseyColor, helmetColor, '#f8fafc', time * 10, cycle >= 0.62, 84);
      drawRunner(wrX - 44, wrY + 12, '#b91c1c', '#7f1d1d', '#cbd5e1', time * 10 + 1.4, false, 24);
      drawRunner(qbX - Math.min(26, cycle * 85), qbY, jerseyColor, helmetColor, '#f8fafc', time * 4.5, cycle < 0.22, 12, cycle >= 0.14 && cycle < 0.28);

      if (cycle >= 0.22 && cycle < 0.62) {
        const t = (cycle - 0.22) / 0.4;
        const startX = qbX - 18;
        const endX = 245 + 0.62 * 610;
        const endY = fieldTop + 95 + Math.sin(0.62 * Math.PI * 2) * 12;
        const bx = startX + (endX - startX) * t;
        const by = qbY + (endY - qbY) * t;
        const peakZ = 56;
        const bz = Math.sin(t * Math.PI) * peakZ;
        const tangentAngle = Math.atan2((endY - qbY) - Math.PI * peakZ * Math.cos(t * Math.PI), Math.max(10, endX - startX));
        const spiralPhase = time * 18;

        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(bx, by + 10, 7, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(bx, by - bz);
        ctx.rotate(tangentAngle);
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.ellipse(0, 0, 8.2, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();

        const spinCos = Math.cos(spiralPhase);
        if (spinCos > -0.25) {
          const laceY = Math.sin(spiralPhase) * 3.1;
          ctx.fillStyle = `rgba(255,255,255,${Math.max(0.3, spinCos).toFixed(2)})`;
          ctx.fillRect(-3.2, laceY - 0.7, 6.4, 1.4);
        }
        ctx.restore();
      }

      const overlayGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, w * 0.68);
      overlayGrad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
      overlayGrad.addColorStop(1, 'rgba(2, 6, 23, 0.88)');
      ctx.fillStyle = overlayGrad;
      ctx.fillRect(0, 0, w, h);

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [activeTeam]);

  const handleAudioToggle = () => {
    const base = settings || getSettings();
    if (isAudioMuted) {
      const next: GameSettings = {
        ...base,
        soundVolume: 65,
        musicVolume: 30,
        crowdVolume: 40
      };
      saveSettings(next);
      onUpdateSettings?.(next);
      audio.setVolumes(next.soundVolume, next.musicVolume, next.crowdVolume);
      setIsAudioMuted(false);
      audio.playClick();
    } else {
      const next: GameSettings = {
        ...base,
        soundVolume: 0,
        musicVolume: 0,
        crowdVolume: 0
      };
      saveSettings(next);
      onUpdateSettings?.(next);
      audio.setVolumes(0, 0, 0);
      audio.stopMenuMusic();
      setIsAudioMuted(true);
      setIsMusicOn(false);
    }
  };

  const handleMusicToggle = () => {
    const base = settings || getSettings();
    if (audio.isMusicActive()) {
      audio.playClick();
      audio.stopMenuMusic();
      setIsMusicOn(false);
    } else {
      const next: GameSettings = {
        ...base,
        soundVolume: base.soundVolume || 65,
        musicVolume: Math.max(25, base.musicVolume || 30),
        crowdVolume: base.crowdVolume || 40
      };
      saveSettings(next);
      onUpdateSettings?.(next);
      audio.setVolumes(next.soundVolume, next.musicVolume, next.crowdVolume);
      audio.startMenuMusic();
      audio.playClick();
      setIsAudioMuted(false);
      setIsMusicOn(true);
    }
  };

  const phaseLabel = activeCareer
    ? activeCareer.phase === 'DRAFT'
      ? `Season ${activeCareer.season} · Pre-Season Draft`
      : activeCareer.phase === 'PLAYOFFS'
        ? `Season ${activeCareer.season} · Playoffs (Wk ${activeCareer.week})`
        : activeCareer.phase === 'OFFSEASON'
          ? `Season ${activeCareer.season} · Offseason`
          : `Season ${activeCareer.season} · Week ${activeCareer.week}`
    : '';

  return (
    <div className="relative w-full min-h-[calc(100vh-88px)] flex flex-col justify-between p-4 sm:p-7 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl">
      {/* Live Stadium Floodlit Backdrop */}
      <canvas
        ref={canvasRef}
        width={1024}
        height={640}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Top Broadcast Controls */}
      <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => {
            audio.playClick();
            onOpenSaveSlots();
          }}
          className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/95 hover:bg-slate-700 border-2 border-slate-500 text-white text-xs font-bold font-athletic shadow-lg transition"
          title="Switch or Create Franchise Save Slots"
        >
          <FolderOpen className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{activeCareer && activeTeam ? `SLOT #${activeCareer.slotId} · ${activeTeam.abbreviation}` : 'SAVE SLOTS'}</span>
          {activeCareer && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-mono font-black text-[11px] tabular-nums">
              <Zap className="w-3 h-3 fill-current" />
              {crazers}
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleMusicToggle}
            className={`min-h-[42px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 text-xs font-black font-athletic shadow-lg transition ${
              isMusicOn
                ? 'bg-amber-400 border-amber-300 text-slate-950'
                : 'bg-slate-800/95 hover:bg-slate-700 border-slate-500 text-white'
            }`}
            title="Toggle Stadium Music"
          >
            <Music className="w-4 h-4" />
            <span>{isMusicOn ? 'MUSIC ON' : 'MUSIC'}</span>
          </button>

          <button
            onClick={handleAudioToggle}
            className={`min-h-[42px] flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 text-xs font-black font-athletic shadow-lg transition ${
              isAudioMuted
                ? 'bg-rose-950/90 hover:bg-rose-900 border-rose-500 text-rose-200'
                : 'bg-slate-800/95 hover:bg-slate-700 border-slate-500 text-amber-300'
            }`}
            title={isAudioMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden xs:inline">{isAudioMuted ? 'MUTED' : 'SFX'}</span>
          </button>

          <button
            onClick={() => {
              audio.playClick();
              onSettings();
            }}
            className="min-h-[42px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-amber-300 text-slate-950 text-xs font-black font-athletic shadow-lg transition"
            title="Settings"
          >
            <Sliders className="w-4 h-4" />
            <span>SETTINGS</span>
          </button>
        </div>
      </div>

      {/* Center Front-Office Console */}
      <div className="relative z-10 w-full max-w-2xl mx-auto my-auto py-5 flex flex-col items-center">
        {/* Clean Brand Title */}
        <div className="flex items-center gap-3 mb-5">
          <div className="drop-shadow-[0_6px_18px_rgba(245,158,11,0.3)]">
            <CrazyLogo size={54} />
          </div>
          <h1 className="text-4xl sm:text-6xl font-black italic tracking-tighter text-white font-athletic drop-shadow-[0_4px_0_#020617]">
            CRAZY<span className="text-amber-400">FOOTBALL</span>
          </h1>
        </div>

        {/* Active Save Slot Card */}
        {activeCareer && activeTeam ? (
          <div className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/90 p-4 sm:p-5 mb-4 shadow-xl backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center font-black font-athletic text-sm border-2 shadow shrink-0"
                  style={{
                    backgroundColor: activeTeam.colors.primary,
                    color: '#ffffff',
                    borderColor: activeTeam.colors.secondary
                  }}
                >
                  {activeTeam.abbreviation}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      SLOT #{activeCareer.slotId}
                    </span>
                    <span className="text-xs text-slate-400 font-athletic font-semibold truncate">
                      {phaseLabel}
                    </span>
                  </div>
                  <div className="text-lg sm:text-xl font-black font-athletic text-white truncate mt-0.5">
                    {activeTeam.city} {activeTeam.name}
                  </div>
                  <div className="text-xs text-slate-400 font-athletic flex items-center gap-3 flex-wrap">
                    <span>
                      Record: <strong className="text-white">{activeStanding ? `${activeStanding.wins}-${activeStanding.losses}${activeStanding.ties ? `-${activeStanding.ties}` : ''}` : '0-0'}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      OVR: <strong className="text-emerald-400">{activeTeamOvr}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      HC: <strong className="text-slate-200">{activeCareer.coachName}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  audio.playSelect();
                  onContinueCareer();
                }}
                className="w-full sm:w-auto min-h-[46px] flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic transition shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>CONTINUE SLOT #{activeCareer.slotId}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full rounded-2xl bg-slate-900/90 border border-slate-700/90 p-4 sm:p-5 mb-4 text-center shadow-xl backdrop-blur-md">
            <div className="text-sm font-black font-athletic text-white">NO ACTIVE FRANCHISE SLOT</div>
            <p className="text-xs text-slate-400 mt-1 mb-3">
              Start a new dynasty or load one of your independent Save Slots (1, 2, or 3).
            </p>
            <button
              onClick={() => {
                audio.playSelect();
                onNewCareer();
              }}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic transition shadow-lg"
            >
              <Trophy className="w-4 h-4" />
              <span>START NEW CAREER</span>
            </button>
          </div>
        )}

        {/* Primary Menu Grid */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeCareer && (
            <button
              onClick={() => {
                audio.playSelect();
                onNewCareer();
              }}
              className="min-h-[50px] flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 text-left transition"
            >
              <div className="flex items-center gap-3">
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-sm font-black font-athletic text-white">NEW CAREER</div>
                  <div className="text-[11px] text-slate-400">Open a fresh draft in an open slot</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </button>
          )}

          <button
            onClick={() => {
              audio.playSelect();
              onOpenSaveSlots();
            }}
            className={`min-h-[50px] flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 text-left transition ${!activeCareer ? 'sm:col-span-2' : ''}`}
          >
            <div className="flex items-center gap-3">
              <FolderOpen className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="text-sm font-black font-athletic text-white">SAVE SLOTS (1 · 2 · 3)</div>
                <div className="text-[11px] text-slate-400">{slotCount} of 3 slots saved · Upload/Export JSON</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={() => {
              audio.playSelect();
              onQuickMatch();
            }}
            className={`min-h-[50px] flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 text-left transition ${activeCareer ? 'sm:col-span-2' : ''}`}
          >
            <div className="flex items-center gap-3">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-sm font-black font-athletic text-white">QUICK MATCH</div>
                <div className="text-[11px] text-slate-400">Pick any two teams &amp; weather</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={() => {
              audio.playSelect();
              onOpenGuide();
            }}
            className="sm:col-span-2 min-h-[52px] flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border-2 border-emerald-400/70 text-left transition shadow-lg"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-emerald-300 shrink-0" />
              <div>
                <div className="text-sm font-black font-athletic text-white">INTERACTIVE GAME GUIDE · BUTTON WALKTHROUGH</div>
                <div className="text-[11px] text-emerald-200/90">Step-by-step buttons for Passing, Defense Picks, Hurdles/Slides, Flags &amp; Slot Shop</div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-emerald-300" />
          </button>
        </div>
      </div>

      {/* Subtle Bottom Spacing */}
      <div className="relative z-10 h-1" />
    </div>
  );
};
