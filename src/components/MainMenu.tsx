import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CareerSaveData, GameSettings } from '../types';
import { audio } from '../utils/audio';
import { listSaveSlots, getSettings, saveSettings, redeemPromoCode, formatCrazers, SavedQuickMatch, APP_VERSION } from '../utils/storage';
import { CrazyLogo } from './CrazyLogo';
import { TeamLogo } from './TeamLogo';
import {
  Play,
  Trophy,
  Zap,
  Sliders,
  Volume2,
  VolumeX,
  Music,
  Save,
  BookOpen,
  ChevronRight,
  KeyRound,
  X,
  CheckCircle2,
  AlertCircle,
  FastForward,
  Globe
} from 'lucide-react';

interface MainMenuProps {
  crazers: number;
  settings?: GameSettings;
  activeCareer?: CareerSaveData | null;
  savedQuickMatch?: SavedQuickMatch | null;
  lastSimulatedQuickResult?: {
    awayAbbr: string;
    homeAbbr: string;
    awayScore: number;
    homeScore: number;
    userWon: boolean;
    wasTie?: boolean;
  } | null;
  refreshKey?: number;
  isOnline?: boolean;
  onOpenMultiplayer?: () => void;
  onContinueCareer: () => void;
  onSimulateCareerMatch?: () => void;
  onNewCareer: () => void;
  onOpenSaveSlots: () => void;
  onQuickMatch: () => void;
  onResumeQuickMatch?: () => void;
  onSimulateQuickMatch?: () => void;
  onDiscardQuickMatch?: () => void;
  onDismissSimulatedQuickResult?: () => void;
  onOpenGuide: () => void;
  onSettings: () => void;
  onUpdateSettings?: (updated: GameSettings) => void;
  onCodeRedeemed?: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  crazers,
  settings,
  activeCareer,
  savedQuickMatch,
  lastSimulatedQuickResult,
  refreshKey = 0,
  isOnline = true,
  onOpenMultiplayer,
  onContinueCareer,
  onSimulateCareerMatch,
  onNewCareer,
  onOpenSaveSlots,
  onQuickMatch,
  onResumeQuickMatch,
  onSimulateQuickMatch,
  onDiscardQuickMatch,
  onDismissSimulatedQuickResult,
  onOpenGuide,
  onSettings,
  onUpdateSettings,
  onCodeRedeemed
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeSlotId = activeCareer?.slotId ?? null;
  const resolvedSettings = settings || getSettings(activeSlotId);
  const [isAudioMuted, setIsAudioMuted] = useState(
    () => resolvedSettings.soundVolume === 0 && resolvedSettings.musicVolume === 0 && resolvedSettings.crowdVolume === 0
  );
  const [isMusicOn, setIsMusicOn] = useState(() => resolvedSettings.musicVolume > 0);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [targetCodeSlotId, setTargetCodeSlotId] = useState<number>(() => activeCareer?.slotId ?? 1);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [codeFeedback, setCodeFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [redeemBusy, setRedeemBusy] = useState(false);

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
    const s = settings || getSettings(activeSlotId);
    audio.setVolumes(s.soundVolume, s.musicVolume, s.crowdVolume);
    setIsAudioMuted(s.soundVolume === 0 && s.musicVolume === 0 && s.crowdVolume === 0);
    setIsMusicOn(s.musicVolume > 0);
  }, [settings, activeSlotId]);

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
      throwPhase = -1
    ) => {
      // throwPhase in [0..1] drives biomechanical cocked windup -> whip release -> follow-through
      const px = Math.round(x);
      const py = Math.round(y);
      const swing = Math.sin(stride);
      const isThrowing = throwPhase >= 0;

      // Forward torso lean on sprint or throw release
      const lean = isThrowing
        ? (throwPhase < 0.36 ? -1.4 : (throwPhase - 0.36) * 5.2)
        : Math.min(2.2, Math.abs(swing) * 1.1);

      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(px, py + 12, 9.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawLeg = (hipOffset: number, legSwing: number) => {
        const kneeX = px + hipOffset + legSwing * 2.7;
        const kneeY = py + 5.5;
        const footX = px + hipOffset + legSwing * 5.6;
        const footY = py + 11 - Math.max(0, Math.abs(legSwing)) * 1.7;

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

      if (isThrowing) {
        // Planted rear foot + forward stepping stride foot during throw
        const plantSpread = Math.min(1, throwPhase * 2.2);
        drawLeg(-3.2, -0.55 - plantSpread * 0.35);
        drawLeg(2.8, 0.5 + plantSpread * 0.48);
      } else {
        drawLeg(-2.5, -swing);
        drawLeg(2.5, swing);
      }

      // Back / off-ball balancing arm
      ctx.strokeStyle = '#e8b48e';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (isThrowing) {
        // Front shoulder points downfield then pulls down through torso on release
        const frontPull = throwPhase < 0.35 ? 0 : Math.min(1, (throwPhase - 0.35) * 3.5);
        ctx.moveTo(px + 4 + lean * 0.4, py - 6.5);
        ctx.lineTo(px + 9.5 - frontPull * 4, py - 5 + frontPull * 5.5);
      } else {
        ctx.moveTo(px - 4.5, py - 6);
        ctx.lineTo(px - 7.2 - swing * 2.2, py - 1.2);
      }
      ctx.stroke();

      // Jersey & shoulder pads
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.moveTo(px - 8 + lean * 0.6, py - 9);
      ctx.lineTo(px + 8 + lean * 0.6, py - 9);
      ctx.lineTo(px + 6, py + 2.5);
      ctx.lineTo(px - 6, py + 2.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = jersey;
      ctx.beginPath();
      ctx.moveTo(px - 7 + lean * 0.6, py - 8);
      ctx.lineTo(px + 7 + lean * 0.6, py - 8);
      ctx.lineTo(px + 5, py + 1.5);
      ctx.lineTo(px - 5, py + 1.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(px - 7 + lean * 0.5, py - 7, 2.5, 3);
      ctx.fillRect(px + 4.5 + lean * 0.5, py - 7, 2.5, 3);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6.5px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), px + lean * 0.35, py - 3.5);

      // Throwing / primary arm with shoulder-elbow-hand articulation
      const shoulderX = px - 4.5 + lean * 0.5;
      const shoulderY = py - 6.8;
      let handX = px + 7.5 + swing * 2;
      let handY = py - 1;
      let handAngle = 0.25;

      ctx.strokeStyle = '#e8b48e';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (isThrowing) {
        if (throwPhase < 0.35) {
          // Stage 1: Cocking ball back high behind ear
          const p = throwPhase / 0.35;
          const elbowX = shoulderX - 4.5 * p;
          const elbowY = shoulderY - 3.5 * p;
          handX = shoulderX - 5.5 * p - 1.5;
          handY = shoulderY - 7.8 * p;
          handAngle = -0.35;
          ctx.moveTo(shoulderX, shoulderY);
          ctx.lineTo(elbowX, elbowY);
          ctx.lineTo(handX, handY);
        } else if (throwPhase < 0.52) {
          // Stage 2: Rapid whip forward past helmet to release point
          const p = (throwPhase - 0.35) / 0.17;
          const elbowX = shoulderX - 4.5 + p * 11;
          const elbowY = shoulderY - 3.5 - p * 1.2;
          handX = shoulderX - 7 + p * 20;
          handY = shoulderY - 7.8 + Math.sin(p * Math.PI) * -2.2 + p * 1.5;
          handAngle = -0.25 + p * 0.35;
          ctx.moveTo(shoulderX, shoulderY);
          ctx.lineTo(elbowX, elbowY);
          ctx.lineTo(handX, handY);
        } else {
          // Stage 3: Smooth follow-through across hip
          const p = Math.min(1, (throwPhase - 0.52) / 0.48);
          handX = px + 8.5 - p * 3.5;
          handY = py - 9 + p * 11;
          ctx.moveTo(px + 4.5 + lean * 0.5, shoulderY);
          ctx.lineTo(handX, handY);
        }
      } else {
        ctx.moveTo(px + 5, py - 6);
        ctx.lineTo(handX, handY);
      }
      ctx.stroke();

      // Helmet & facemask
      const hx = px + 0.5 + lean * 0.7;
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(hx, py - 13.5, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = helmet;
      ctx.beginPath();
      ctx.arc(hx, py - 13.5, 5.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e8b48e';
      ctx.fillRect(hx + 1.5, py - 15, 3, 3.8);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(hx + 2.5, py - 15);
      ctx.lineTo(hx + 6, py - 14.5);
      ctx.lineTo(hx + 6, py - 10.8);
      ctx.lineTo(hx + 2.3, py - 10.8);
      ctx.stroke();

      if (hasBall) {
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.ellipse(handX, handY - 1, 4.5, 2.8, handAngle, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(handX - 1.5, handY - 1.5, 3, 1);
      }
    };

    // Cache static sky, stands, floodlights & turf so gradients are computed once instead of 60x/sec
    let backdropCanvas: HTMLCanvasElement | null = null;
    let backdropOverlayCanvas: HTMLCanvasElement | null = null;
    let cachedW = 0;
    let cachedH = 0;

    const ensureBackdrop = (w: number, h: number, fieldTop: number) => {
      if (backdropCanvas && backdropOverlayCanvas && cachedW === w && cachedH === h) return;
      cachedW = w;
      cachedH = h;

      backdropCanvas = document.createElement('canvas');
      backdropCanvas.width = w;
      backdropCanvas.height = h;
      const bctx = backdropCanvas.getContext('2d');
      if (bctx) {
        const skyGrad = bctx.createLinearGradient(0, 0, 0, h * 0.42);
        skyGrad.addColorStop(0, '#03060c');
        skyGrad.addColorStop(1, '#0f172a');
        bctx.fillStyle = skyGrad;
        bctx.fillRect(0, 0, w, h * 0.42);

        for (let row = 0; row < 5; row++) {
          const rowY = fieldTop - (row + 1) * 14;
          bctx.fillStyle = row % 2 === 0 ? '#111827' : '#0b1220';
          bctx.fillRect(0, rowY, w, 14);
          bctx.fillStyle = '#060a12';
          bctx.fillRect(0, rowY + 12, w, 2);
        }

        bctx.fillStyle = '#0b1322';
        bctx.fillRect(0, fieldTop - 8, w, 8);
        bctx.fillStyle = '#334155';
        bctx.fillRect(0, fieldTop - 8, w, 2);

        const drawFloodlight = (lx: number) => {
          bctx.save();
          const beam = bctx.createRadialGradient(lx, 24, 12, lx, h * 0.72, 460);
          beam.addColorStop(0, 'rgba(254, 243, 199, 0.24)');
          beam.addColorStop(0.55, 'rgba(254, 243, 199, 0.04)');
          beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
          bctx.fillStyle = beam;
          bctx.beginPath();
          bctx.moveTo(lx - 26, 20);
          bctx.lineTo(lx + 26, 20);
          bctx.lineTo(lx + 280, h);
          bctx.lineTo(lx - 280, h);
          bctx.fill();

          bctx.fillStyle = '#1e293b';
          bctx.fillRect(lx - 4, 16, 8, 44);
          bctx.fillStyle = '#0f172a';
          bctx.fillRect(lx - 20, 10, 40, 12);
          bctx.fillStyle = '#fef9c3';
          for (let b = -16; b <= 12; b += 7) {
            bctx.fillRect(lx + b, 13, 4, 3);
            bctx.fillRect(lx + b, 17, 4, 3);
          }
          bctx.restore();
        };

        drawFloodlight(w * 0.18);
        drawFloodlight(w * 0.82);

        const turfH = h - fieldTop;
        const bandW = 64;
        for (let x = 0; x < w; x += bandW) {
          const idx = Math.floor(x / bandW);
          bctx.fillStyle = idx % 2 === 0 ? '#14532d' : '#114424';
          bctx.fillRect(x, fieldTop, bandW, turfH);
        }

        bctx.fillStyle = 'rgba(255,255,255,0.5)';
        bctx.fillRect(0, fieldTop, w, 3);
        for (let x = 64; x < w; x += 64) {
          bctx.fillStyle = 'rgba(255,255,255,0.22)';
          bctx.fillRect(x, fieldTop + 3, 2, turfH - 6);
          bctx.fillRect(x - 4, fieldTop + turfH * 0.38, 10, 2);
          bctx.fillRect(x - 4, fieldTop + turfH * 0.65, 10, 2);
        }
      }

      backdropOverlayCanvas = document.createElement('canvas');
      backdropOverlayCanvas.width = w;
      backdropOverlayCanvas.height = h;
      const octx = backdropOverlayCanvas.getContext('2d');
      if (octx) {
        const overlayGrad = octx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, w * 0.68);
        overlayGrad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
        overlayGrad.addColorStop(1, 'rgba(2, 6, 23, 0.88)');
        octx.fillStyle = overlayGrad;
        octx.fillRect(0, 0, w, h);
      }
    };

    const render = () => {
      time += 0.025;
      const w = canvas.width;
      const h = canvas.height;
      const fieldTop = Math.floor(h * 0.42);
      ensureBackdrop(w, h, fieldTop);
      if (backdropCanvas) {
        ctx.drawImage(backdropCanvas, 0, 0);
      } else {
        ctx.clearRect(0, 0, w, h);
      }

      const cycle = (time * 0.34) % 1;
      const qbBaseX = 165;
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
      drawRunner(wrX, wrY, jerseyColor, helmetColor, '#f8fafc', time * 10, cycle >= 0.74, 84);
      drawRunner(wrX - 44, wrY + 12, '#b91c1c', '#7f1d1d', '#cbd5e1', time * 10 + 1.4, false, 24);

      // QB dropback -> plant & hitch -> cocked windup -> whip release -> follow-through
      const dropX =
        cycle < 0.22
          ? qbBaseX - (cycle / 0.22) * 32
          : cycle < 0.36
            ? qbBaseX - 32 + ((cycle - 0.22) / 0.14) * 6
            : qbBaseX - 26;
      const qbThrowPhase =
        cycle >= 0.20 && cycle < 0.56 ? (cycle - 0.20) / 0.36 : -1;
      const qbHasBall = cycle < 0.38;
      drawRunner(
        dropX,
        qbY,
        jerseyColor,
        helmetColor,
        '#f8fafc',
        cycle < 0.22 ? time * 9.5 : time * 2.5,
        qbHasBall,
        12,
        qbThrowPhase
      );

      if (cycle >= 0.38 && cycle < 0.74) {
        const t = (cycle - 0.38) / 0.36;
        const startX = dropX + 10;
        const startY = qbY - 12;
        const endX = 245 + 0.74 * 610;
        const endY = fieldTop + 95 + Math.sin(0.74 * Math.PI * 2) * 12;
        const bx = startX + (endX - startX) * t;
        const by = startY + (endY - startY) * t;
        const peakZ = 58;
        const bz = Math.sin(t * Math.PI) * peakZ;
        const tangentAngle = Math.atan2((endY - startY) - Math.PI * peakZ * Math.cos(t * Math.PI), Math.max(10, endX - startX));
        const spiralPhase = time * 22;

        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(bx, by + 12, 7, 3, 0, 0, Math.PI * 2);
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

      if (backdropOverlayCanvas) {
        ctx.drawImage(backdropOverlayCanvas, 0, 0);
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [activeTeam]);

  const handleAudioToggle = () => {
    const base = settings || getSettings(activeSlotId);
    if (isAudioMuted) {
      const next: GameSettings = {
        ...base,
        soundVolume: 65,
        musicVolume: 30,
        crowdVolume: 40,
      };
      saveSettings(next, activeSlotId);
      onUpdateSettings?.(next);
      audio.setVolumes(next.soundVolume, next.musicVolume, next.crowdVolume);
      setIsAudioMuted(false);
      audio.playClick();
    } else {
      const next: GameSettings = {
        ...base,
        soundVolume: 0,
        musicVolume: 0,
        crowdVolume: 0,
      };
      saveSettings(next, activeSlotId);
      onUpdateSettings?.(next);
      audio.setVolumes(0, 0, 0);
      audio.stopMenuMusic();
      setIsAudioMuted(true);
      setIsMusicOn(false);
    }
  };

  const handleMusicToggle = () => {
    const base = settings || getSettings(activeSlotId);
    if (isMusicOn || base.musicVolume > 0) {
      audio.playClick();
      const next: GameSettings = {
        ...base,
        musicVolume: 0,
      };
      saveSettings(next, activeSlotId);
      onUpdateSettings?.(next);
      audio.setVolumes(next.soundVolume, 0, next.crowdVolume);
      audio.stopMenuMusic();
      setIsMusicOn(false);
    } else {
      const next: GameSettings = {
        ...base,
        soundVolume: base.soundVolume || 65,
        musicVolume: 30,
        crowdVolume: base.crowdVolume || 40
      };
      saveSettings(next, activeSlotId);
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
          className="min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0b1220]/90 hover:bg-slate-800 border border-slate-700 text-white text-xs font-bold font-athletic transition cursor-pointer"
          title="Switch or Create Franchise Save Slots"
        >
          <Save className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{activeCareer && activeTeam ? `SLOT #${activeCareer.slotId} · ${activeTeam.abbreviation}` : 'SAVE SLOTS'}</span>
          {activeCareer && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono font-black text-[11px] tabular-nums">
              <Zap className="w-3 h-3 fill-current" />
              {formatCrazers(crazers, activeCareer.slotId)}
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              audio.playClick();
              setCodeFeedback(null);
              setPromoCodeInput('');
              const firstOccupied = listSaveSlots().find(s => !s.empty)?.slotId ?? 1;
              setTargetCodeSlotId(activeCareer?.slotId ?? firstOccupied);
              setShowCodeModal(true);
            }}
            className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b1220]/90 hover:bg-slate-800 border border-slate-700 text-emerald-300 text-xs font-bold font-athletic transition cursor-pointer"
            title="Redeem Code"
          >
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <span>CODE</span>
          </button>

          <button
            onClick={handleMusicToggle}
            className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold font-athletic transition cursor-pointer ${
              isMusicOn
                ? 'bg-slate-800 border-amber-400/70 text-amber-300'
                : 'bg-[#0b1220]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Toggle Stadium Music"
          >
            <Music className="w-4 h-4" />
            <span>{isMusicOn ? 'MUSIC ON' : 'MUSIC'}</span>
          </button>

          <button
            onClick={handleAudioToggle}
            className={`min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold font-athletic transition cursor-pointer ${
              isAudioMuted
                ? 'bg-rose-950/90 hover:bg-rose-900 border-rose-500/70 text-rose-200'
                : 'bg-[#0b1220]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title={isAudioMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            <span className="hidden xs:inline">{isAudioMuted ? 'MUTED' : 'SFX'}</span>
          </button>

          <button
            onClick={() => {
              audio.playClick();
              onSettings();
            }}
            className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1220]/90 hover:bg-slate-800 border border-slate-700 text-white text-xs font-bold font-athletic transition cursor-pointer"
            title="Settings"
          >
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>SETTINGS</span>
          </button>
        </div>
      </div>

      {/* Center Front-Office Console */}
      <div className="relative z-10 w-full max-w-2xl mx-auto my-auto py-5 flex flex-col items-center">
        {/* Clean Brand Title */}
        <div className="flex flex-col items-center gap-1 mb-5 max-w-full">
          <div className="flex items-center justify-center gap-2.5 sm:gap-3">
            <div className="drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] shrink-0">
              <CrazyLogo size={44} className="w-10 h-10 sm:w-[52px] sm:h-[52px]" />
            </div>
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-black italic tracking-tighter text-white font-athletic drop-shadow-[0_4px_0_#020617]">
              CRAZY<span className="text-amber-400">FOOTBALL</span>
            </h1>
          </div>
          <div className="text-[11px] font-mono font-bold text-slate-300/85 tracking-[0.22em] uppercase">
            PRO GRIDIRON EDITION · v{APP_VERSION}
          </div>
        </div>

        {/* Active Save Slot Card */}
        {activeCareer && activeTeam ? (
          <div className="w-full rounded-2xl bg-slate-900/95 border border-slate-700/90 p-4 sm:p-5 mb-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <TeamLogo team={activeTeam} size={48} className="shadow" />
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

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {activeCareer.inProgressMatch && onSimulateCareerMatch && (
                  <button
                    onClick={() => {
                      audio.playSelect();
                      onSimulateCareerMatch();
                    }}
                    className="flex-1 sm:flex-initial min-h-[46px] flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs tracking-wider font-athletic transition shadow-lg"
                    title="Simulate the started career game to final"
                  >
                    <FastForward className="w-4 h-4" />
                    <span>SIM GAME</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    audio.playSelect();
                    onContinueCareer();
                  }}
                  className="flex-1 sm:flex-initial min-h-[46px] flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic transition shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>CONTINUE SLOT #{activeCareer.slotId}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full rounded-2xl bg-slate-900/95 border border-slate-700/90 p-4 sm:p-5 mb-4 text-center shadow-xl">
            <div className="text-sm font-black font-athletic text-white">NO ACTIVE FRANCHISE SLOT</div>
            <p className="text-xs text-slate-400 mt-1 mb-3">
              Start a new dynasty or load one of your 6 independent Save Slots.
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

        {/* Saved In-Progress Quick Match Card */}
        {savedQuickMatch && (
          <div className="w-full rounded-2xl bg-sky-950/90 border-2 border-sky-400/60 p-3.5 sm:p-4 mb-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-pixel text-sky-300 uppercase">QUICK MATCH IN PROGRESS</span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 font-mono text-[10px] font-bold">
                    Q{savedQuickMatch.liveState.quarter} · {Math.floor(savedQuickMatch.liveState.timeRemaining / 60)}:{String(Math.floor(savedQuickMatch.liveState.timeRemaining % 60)).padStart(2, '0')}
                  </span>
                </div>
                <div className="text-sm sm:text-base font-black font-athletic text-white mt-0.5">
                  {savedQuickMatch.awayTeam.abbreviation} {savedQuickMatch.liveState.awayScore} — {savedQuickMatch.homeTeam.abbreviation} {savedQuickMatch.liveState.homeScore}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onResumeQuickMatch && (
                  <button
                    onClick={() => { audio.playSelect(); onResumeQuickMatch(); }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 shadow transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>RESUME</span>
                  </button>
                )}
                {onSimulateQuickMatch && (
                  <button
                    onClick={() => { audio.playSelect(); onSimulateQuickMatch(); }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 shadow transition"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>SIMULATE FINAL</span>
                  </button>
                )}
                {onDiscardQuickMatch && (
                  <button
                    onClick={() => { audio.playClick(); onDiscardQuickMatch(); }}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950 border border-slate-700 text-slate-300 hover:text-rose-300 font-bold text-xs font-athletic transition"
                  >
                    DISCARD
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Simulated Quick Match Final Banner */}
        {lastSimulatedQuickResult && (
          <div className="w-full rounded-2xl bg-emerald-950/60 border border-emerald-400/50 px-4 py-3 mb-4 flex items-center justify-between gap-3">
            <div className="text-xs sm:text-sm font-athletic font-bold text-white">
              <span className="text-emerald-300 uppercase font-pixel text-[10px] mr-2">SIM FINAL</span>
              {lastSimulatedQuickResult.awayAbbr} {lastSimulatedQuickResult.awayScore} — {lastSimulatedQuickResult.homeAbbr} {lastSimulatedQuickResult.homeScore}
              <span
                className={`ml-2 text-xs font-mono ${
                  lastSimulatedQuickResult.wasTie
                    ? 'text-amber-300'
                    : lastSimulatedQuickResult.userWon
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                }`}
              >
                ({lastSimulatedQuickResult.wasTie ? 'TIE' : lastSimulatedQuickResult.userWon ? 'WIN' : 'LOSS'})
              </span>
            </div>
            {onDismissSimulatedQuickResult && (
              <button
                onClick={onDismissSimulatedQuickResult}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            )}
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
            className="min-h-[50px] flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 text-left transition"
          >
            <div className="flex items-center gap-3">
              <Save className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="text-sm font-black font-athletic text-white">SAVE SLOTS (1 – 6)</div>
                <div className="text-[11px] text-slate-400">{slotCount} of 6 career slots saved</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={() => {
              audio.playSelect();
              onQuickMatch();
            }}
            className="min-h-[50px] flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 text-left transition"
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

          {/* ONLINE MULTIPLAYER 1v1 - STRICT ONLINE/OFFLINE GATE */}
          {isOnline ? (
            <button
              onClick={() => {
                audio.playSelect();
                onOpenMultiplayer?.();
              }}
              className="sm:col-span-2 min-h-[54px] flex items-center justify-between px-4 py-3 rounded-xl bg-[#0c1528]/95 hover:bg-[#111d36] border border-sky-400/45 border-l-4 border-l-sky-400 text-left transition cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <Globe className="w-5 h-5 text-sky-400 shrink-0 transition-transform group-hover:scale-105" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black font-athletic text-white tracking-wide">
                      MULTIPLAYER 1v1 HEAD-TO-HEAD
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Host a room, join by code, or quick-match 1v1
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-sky-400 group-hover:translate-x-0.5 transition-transform" />
            </button>
          ) : (
            <button
              disabled
              aria-disabled="true"
              className="sm:col-span-2 min-h-[54px] flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/70 border border-slate-800 text-slate-500 cursor-not-allowed opacity-70"
              title="Multiplayer requires an active internet connection. Single-player modes are 100% available offline."
            >
              <div className="flex items-center gap-3">
                <Globe className="w-5 h-5 text-slate-600 shrink-0" />
                <div className="text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black font-athletic text-slate-400">
                      MULTIPLAYER 1v1 HEAD-TO-HEAD
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-400 border border-slate-700">
                      OFFLINE
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Connect to internet to play real-time live matches
                  </div>
                </div>
              </div>
            </button>
          )}

          <button
            onClick={() => {
              audio.playSelect();
              onOpenGuide();
            }}
            className="sm:col-span-2 min-h-[52px] flex items-center justify-between px-4 py-3 rounded-xl bg-[#0c1322]/95 hover:bg-slate-800/95 border border-slate-700 border-l-4 border-l-emerald-400 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-black font-athletic text-white">INTERACTIVE GAME GUIDE · CONTROLS &amp; WALKTHROUGH</div>
                <div className="text-[11px] text-slate-400">Passing, Defense Picks, Hurdles/Slides, Flags &amp; Franchise Tips</div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-400 transition-colors" />
          </button>
        </div>
      </div>

      {/* Subtle Bottom Spacing */}
      <div className="relative z-10 h-1" />

      {/* Secret Code Redemption Modal */}
      {showCodeModal && (
        <div className="fixed inset-0 bg-slate-950/92 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border-2 border-emerald-500/60 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-emerald-400" />
                <h2 className="text-lg font-black font-athletic text-white tracking-wide">ENTER CODE</h2>
              </div>
              <button
                onClick={() => {
                  audio.playClick();
                  setShowCodeModal(false);
                }}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (redeemBusy) return;
                const chosenSlot = activeCareer?.slotId ?? targetCodeSlotId;
                setRedeemBusy(true);
                setCodeFeedback(null);
                try {
                  const res = await redeemPromoCode(promoCodeInput, chosenSlot);
                  if (res.ok) {
                    audio.playSelect();
                    setCodeFeedback({ ok: true, text: res.message });
                    setPromoCodeInput('');
                    onCodeRedeemed?.();
                  } else {
                    audio.playClick();
                    setCodeFeedback({ ok: false, text: res.message });
                  }
                } finally {
                  setRedeemBusy(false);
                }
              }}
              className="space-y-3"
            >
              {activeCareer ? (
                <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-bold font-athletic text-amber-300">
                  TARGET SAVE SLOT: #{activeCareer.slotId}
                </div>
              ) : (() => {
                const occupiedSlots = listSaveSlots().filter(s => !s.empty);
                if (occupiedSlots.length === 0) {
                  return (
                    <div className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
                      Start a New Career in a Save Slot first before entering a code.
                    </div>
                  );
                }
                return (
                  <div className="space-y-1">
                    <div className="text-[10px] font-pixel text-slate-400">SELECT TARGET SLOT</div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {occupiedSlots.map(s => (
                        <button
                          key={s.slotId}
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setTargetCodeSlotId(s.slotId);
                          }}
                          className={`min-h-[36px] rounded-lg text-xs font-black font-athletic border transition ${
                            targetCodeSlotId === s.slotId
                              ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          SLOT {s.slotId} · {s.teamAbbr}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <input
                type="text"
                autoFocus
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value)}
                placeholder="Type code..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border-2 border-slate-700 focus:border-emerald-400 text-white font-mono text-sm focus:outline-none"
              />

              {codeFeedback && (
                <div
                  className={`px-3 py-2 rounded-lg border text-xs font-bold font-athletic flex items-center gap-2 ${
                    codeFeedback.ok
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/50 text-rose-300'
                  }`}
                >
                  {codeFeedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{codeFeedback.text}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setShowCodeModal(false);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold font-athletic"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={redeemBusy}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black font-athletic shadow-lg"
                >
                  {redeemBusy ? 'CHECKING...' : 'REDEEM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
