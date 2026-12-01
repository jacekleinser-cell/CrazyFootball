import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Player, Team, PlayerAttributes } from '../types';
import { calculateOverall, ATTRIBUTE_META } from '../data/teams';
import { audio } from '../utils/audio';
import { formatPlayerName, formatCrazers } from '../utils/storage';
import { PlayerPortrait } from './PlayerPortrait';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Target,
  Zap,
  Dumbbell,
  Shield,
  Trophy,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Footprints,
  Sparkles
} from 'lucide-react';

interface PracticeState {
  week: number;
  repsUsed: number;
  playerXp: Record<string, number>;
}

interface PracticeModeProps {
  slotId?: number;
  team?: Team;
  currentWeek?: number;
  practiceState?: PracticeState;
  onUpdatePracticeState?: (next: PracticeState) => void;
  onUpdateTeam?: (team: Team) => void;
  crazers?: number;
  onEarnCrazers?: (amount: number, reason: string) => void;
  onOpenSaveSlots?: () => void;
  onBack: () => void;
}

type DrillType = 'PASSING' | 'AGILITY' | 'TACKLE' | 'KICKING';

const DRILL_POSITION_FIT: Record<DrillType, { ideal: string[]; attr: keyof PlayerAttributes; label: string }> = {
  PASSING: { ideal: ['QB'], attr: 'throwAccuracy', label: 'Throw Accuracy' },
  AGILITY: { ideal: ['RB', 'WR', 'TE', 'CB', 'S'], attr: 'agility', label: 'Agility & Route Cuts' },
  TACKLE: { ideal: ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S', 'OL', 'LT', 'LG', 'C', 'RG', 'RT'], attr: 'strength', label: 'Strength & Block Shed' },
  KICKING: { ideal: ['K', 'P'], attr: 'kickPower', label: 'Kick Power & Accuracy' }
};

export const PracticeMode: React.FC<PracticeModeProps> = ({
  slotId,
  team,
  currentWeek = 1,
  practiceState,
  onUpdatePracticeState,
  onUpdateTeam,
  crazers = 0,
  onEarnCrazers,
  onOpenSaveSlots,
  onBack
}) => {
  const [drill, setDrill] = useState<DrillType>('PASSING');
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [sessionCrazers, setSessionCrazers] = useState(0);
  const [feedback, setFeedback] = useState('Select a drill and trainee to begin training!');
  const [levelUpMsg, setLevelUpMsg] = useState<string | null>(null);

  // Selected player for practice training
  const [traineeIndex, setTraineeIndex] = useState(0);
  const trainee = team?.roster[traineeIndex] || null;

  const activeWeekState: PracticeState = practiceState && practiceState.week === currentWeek
    ? practiceState
    : { week: currentWeek, repsUsed: 0, playerXp: practiceState?.playerXp || {} };

  const trainingFacilityLevel = team?.facilities?.training ?? 1;
  const maxWeeklyReps = 4 + trainingFacilityLevel; // Level 1 = 5 reps/wk, Level 5 = 9 reps/wk
  const repsRemaining = team ? Math.max(0, maxWeeklyReps - activeWeekState.repsUsed) : 99;
  const traineeXp = trainee ? (activeWeekState.playerXp[trainee.id] || 0) : 0;

  const isExactPositionFit = trainee ? DRILL_POSITION_FIT[drill].ideal.includes(trainee.position) : true;

  const onEarnCrazersRef = useRef(onEarnCrazers);
  onEarnCrazersRef.current = onEarnCrazers;
  const agilityStreakRef = useRef(0);

  // Realistic Skill XP & Weekly Fatigue progression
  const awardPlayerAttributeBoost = useCallback((attrKey: keyof PlayerAttributes, attrLabel: string) => {
    if (!team || !onUpdateTeam || !trainee) return;

    if (trainee.injuryStatus) {
      setFeedback(`${formatPlayerName(trainee)} is injured (${trainee.injuryStatus.type}) — cleared for film only!`);
      return;
    }

    if (activeWeekState.repsUsed >= maxWeeklyReps) {
      setFeedback(`Weekly camp limit reached (${maxWeeklyReps}/${maxWeeklyReps} drills). Play your next game to reset stamina!`);
      return;
    }

    // Choose position-realistic attribute; if already 99, auto-fall back to another <99 attribute for that position
    let targetAttr: keyof PlayerAttributes = isExactPositionFit ? attrKey : 'stamina';
    let targetLabel = isExactPositionFit ? attrLabel : 'Conditioning (Stamina)';

    if ((trainee.attributes[targetAttr] ?? 70) >= 99) {
      const fallbackMeta = ATTRIBUTE_META.find(
        m => (m.positions === 'ALL' || m.positions.includes(trainee.position)) && (trainee.attributes[m.key] ?? 70) < 99
      );
      if (!fallbackMeta) {
        setFeedback(`${formatPlayerName(trainee)} has already maxed out every rating at 99! Select another teammate to train.`);
        return;
      }
      targetAttr = fallbackMeta.key;
      targetLabel = fallbackMeta.label;
    }

    const currentVal = trainee.attributes[targetAttr] ?? 70;
    const baseXpGain = isExactPositionFit ? 44 + trainingFacilityLevel * 5 : 24 + trainingFacilityLevel * 3;
    const prevXp = activeWeekState.playerXp[trainee.id] || 0;
    const combinedXp = prevXp + baseXpGain;
    const nextRepsUsed = activeWeekState.repsUsed + 1;

    if (combinedXp >= 100 && currentVal < 99) {
      const leftoverXp = combinedXp - 100;
      const updatedAttrs: PlayerAttributes = {
        ...trainee.attributes,
        [targetAttr]: Math.min(99, currentVal + 1)
      };
      const newOverall = calculateOverall(trainee.position, updatedAttrs);
      const updatedTrainee: Player = {
        ...trainee,
        attributes: updatedAttrs,
        overall: newOverall
      };
      const nextRoster = team.roster.map(p => (p.id === trainee.id ? updatedTrainee : p));
      onUpdateTeam({ ...team, roster: nextRoster });
      onUpdatePracticeState?.({
        week: currentWeek,
        repsUsed: nextRepsUsed,
        playerXp: { ...activeWeekState.playerXp, [trainee.id]: leftoverXp }
      });
      audio.playLevelUp();
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
      setLevelUpMsg(`TRAINING BREAKTHROUGH! ${formatPlayerName(trainee)} earned +1 ${targetLabel} (${Math.min(99, currentVal + 1)} · OVR ${newOverall})!`);
    } else {
      onUpdatePracticeState?.({
        week: currentWeek,
        repsUsed: nextRepsUsed,
        playerXp: { ...activeWeekState.playerXp, [trainee.id]: Math.min(99, combinedXp) }
      });
      setLevelUpMsg(`+${baseXpGain} XP for ${formatPlayerName(trainee)} (${Math.min(99, combinedXp)}/100 XP toward +1 ${targetLabel}) · ${maxWeeklyReps - nextRepsUsed} camp reps left`);
    }
  }, [team, onUpdateTeam, trainee, activeWeekState, maxWeeklyReps, isExactPositionFit, trainingFacilityLevel, onUpdatePracticeState, currentWeek]);

  // -------------------------------------------------------------
  // DRILL 1: SLINGSHOT PASSING CANVAS
  // -------------------------------------------------------------
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const passingHitsRef = useRef(0);

  useEffect(() => {
    if (drill !== 'PASSING') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    let animId = 0;
    const qbPos = { x: 110, y: 220 };
    const ball = {
      sx: qbPos.x,
      sy: qbPos.y,
      x: qbPos.x,
      y: qbPos.y,
      tx: 0,
      ty: 0,
      t: 0,
      speed: 0.045,
      flying: false
    };

    const targets = [
      { x: 340, y: 120, vy: 2.0, r: 26, pts: 100 },
      { x: 540, y: 220, vy: -2.5, r: 22, pts: 200 },
      { x: 750, y: 320, vy: 2.9, r: 18, pts: 300 }
    ];

    const anchor = { x: 0, y: 0 };
    const drag = { x: 0, y: 0 };
    const aimTarget = { x: 420, y: 220 };
    let isAiming = false;
    let hitMaxLimit = false;
    let activePointerId: number | null = null;
    const starterQb = team?.roster.find(p => p.position === 'QB' && !p.isBenched) || team?.roster.find(p => p.position === 'QB');
    const qbPow = starterQb?.attributes.throwPower ?? 80;
    const maxThrowDistPx = Math.min(750, Math.max(460, 460 + (qbPow - 65) * 8));

    const getScaledCoords = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
      };
    };

    const updatePullTarget = () => {
      const rawPullX = Math.max(0, anchor.x - drag.x);
      const rawPullY = anchor.y - drag.y;
      let throwDx = Math.max(40, rawPullX * 3.1);
      let throwDy = rawPullY * 2.1;
      const dist = Math.hypot(throwDx, throwDy);
      if (dist > maxThrowDistPx && dist > 1) {
        const scale = maxThrowDistPx / dist;
        throwDx *= scale;
        throwDy *= scale;
        hitMaxLimit = true;
        // Stop pull-back drag handle cleanly at QB throwing limit
        drag.x = anchor.x - throwDx / 3.1;
        drag.y = anchor.y - throwDy / 2.1;
      } else {
        hitMaxLimit = false;
      }
      aimTarget.x = Math.max(qbPos.x + 40, Math.min(canvas.width - 20, qbPos.x + throwDx));
      aimTarget.y = Math.max(24, Math.min(canvas.height - 24, qbPos.y + throwDy));
    };

    const handleDown = (e: PointerEvent) => {
      if (ball.flying || activePointerId !== null) return;
      activePointerId = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
      isAiming = true;
      hitMaxLimit = false;
      const pt = getScaledCoords(e);
      anchor.x = pt.x;
      anchor.y = pt.y;
      drag.x = pt.x;
      drag.y = pt.y;
      updatePullTarget();
    };

    const handleMove = (e: PointerEvent) => {
      if (!isAiming || e.pointerId !== activePointerId) return;
      const pt = getScaledCoords(e);
      drag.x = pt.x;
      drag.y = pt.y;
      updatePullTarget();
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      activePointerId = null;
      if (!isAiming || ball.flying) return;
      isAiming = false;

      const pullX = anchor.x - drag.x;
      const pullDist = Math.hypot(pullX, anchor.y - drag.y);
      const wasAtLimit = hitMaxLimit;
      hitMaxLimit = false;
      if (!wasAtLimit && (pullX < 10 || pullDist < 12)) return;

      ball.flying = true;
      ball.sx = qbPos.x + 8;
      ball.sy = qbPos.y - 6;
      ball.x = ball.sx;
      ball.y = ball.sy;
      ball.tx = aimTarget.x;
      ball.ty = aimTarget.y;
      ball.t = 0;
      const dist = Math.hypot(ball.tx - ball.sx, ball.ty - ball.sy);
      ball.speed = Math.max(0.03, Math.min(0.08, 16 / Math.max(80, dist)));
      audio.playThrow();
      setAttempts(a => a + 1);
    };

    canvas.addEventListener('pointerdown', handleDown);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const stripeW = 80;
      for (let x = 0; x < canvas.width; x += stripeW) {
        ctx.fillStyle = Math.floor(x / stripeW) % 2 === 0 ? '#166534' : '#14532d';
        ctx.fillRect(x, 0, stripeW, canvas.height);
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      for (let x = 80; x < canvas.width; x += 80) {
        ctx.fillRect(x, 0, 2, canvas.height);
        ctx.fillRect(x - 4, canvas.height * 0.35, 10, 2);
        ctx.fillRect(x - 4, canvas.height * 0.65, 10, 2);
      }

      for (const t of targets) {
        t.y += t.vy;
        if (t.y < 52 || t.y > canvas.height - 52) t.vy *= -1;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(t.x, t.y + t.r + 6, t.r * 0.85, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r + 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r * 0.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r * 0.34, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 9px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${t.pts}`, t.x, t.y - t.r - 8);
      }

      const qx = qbPos.x;
      const qy = qbPos.y;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(qx, qy + 13, 10, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(qx - 3, qy + 2);
      ctx.lineTo(qx - 5, qy + 11);
      ctx.moveTo(qx + 3, qy + 2);
      ctx.lineTo(qx + 5, qy + 11);
      ctx.stroke();
      ctx.fillStyle = '#090d16';
      ctx.fillRect(qx - 7, qy + 10, 5, 3);
      ctx.fillRect(qx + 3, qy + 10, 5, 3);

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(qx - 8, qy - 9);
      ctx.lineTo(qx + 8, qy - 9);
      ctx.lineTo(qx + 5, qy + 2);
      ctx.lineTo(qx - 5, qy + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(trainee ? `${trainee.number}` : '12', qx, qy - 1);

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(qx + 0.5, qy - 15, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(qx + 0.5, qy - 15, 5.6, 0, Math.PI * 2);
      ctx.fill();

      if (isAiming) {
        ctx.strokeStyle = hitMaxLimit ? 'rgba(249, 115, 22, 0.85)' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(anchor.x, anchor.y);
        ctx.lineTo(drag.x, drag.y);
        ctx.stroke();
        ctx.setLineDash([]);

        if (hitMaxLimit) {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(drag.x, drag.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 1; i < 11; i++) {
          const t = i / 11;
          const ax = qx + 8 + (aimTarget.x - (qx + 8)) * t;
          const ay = qy - 6 + (aimTarget.y - (qy - 6)) * t - Math.sin(t * Math.PI) * 38;
          ctx.fillStyle = hitMaxLimit ? '#f97316' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.strokeStyle = hitMaxLimit ? '#f97316' : '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(aimTarget.x, aimTarget.y, 13, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (ball.flying) {
        ball.t = Math.min(1, ball.t + ball.speed);
        ball.x = ball.sx + (ball.tx - ball.sx) * ball.t;
        ball.y = ball.sy + (ball.ty - ball.sy) * ball.t;
        const z = Math.sin(ball.t * Math.PI) * 38;

        ctx.save();
        ctx.translate(ball.x, ball.y - z);
        ctx.rotate(Math.atan2(ball.ty - ball.sy, ball.tx - ball.sx));
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -1, 6, 1.5);
        ctx.restore();

        if (ball.t >= 1) {
          ball.flying = false;
          let hit = false;
          for (const t of targets) {
            if (Math.hypot(ball.x - t.x, ball.y - t.y) <= t.r + 6) {
              audio.playCatch();
              audio.playFirstDown();
              setScore(s => s + t.pts);
              setSessionCrazers(c => c + 2);
              onEarnCrazersRef.current?.(2, 'Passing Drill Bullseye');
              passingHitsRef.current += 1;
              hit = true;

              if (passingHitsRef.current % 2 === 0) {
                awardPlayerAttributeBoost(
                  passingHitsRef.current % 4 === 0 ? 'throwAccuracy' : 'throwPower',
                  passingHitsRef.current % 4 === 0 ? 'Throw Accuracy' : 'Throw Power'
                );
              }
              setFeedback(`BULLSEYE! +${t.pts} PTS · +2 CRAZERS!`);
              break;
            }
          }
          if (!hit) {
            audio.playIncomplete();
            setFeedback('MISSED TARGET! Pull back smoothly to lead the ring.');
          }
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      canvas.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [drill, trainee, team, awardPlayerAttributeBoost]);

  // -------------------------------------------------------------
  // DRILL 2: AGILITY LADDER & CONES
  // -------------------------------------------------------------
  const [lane, setLane] = useState<number>(1); // 0 = left, 1 = center, 2 = right
  const [coneLane, setConeLane] = useState<number>(0);
  const [coneProgress, setConeProgress] = useState(0);
  const [agilityStreak, setAgilityStreak] = useState(0);

  useEffect(() => {
    if (drill !== 'AGILITY') return;
    const interval = setInterval(() => {
      setConeProgress(prev => {
        if (prev >= 100) {
          // Check collision
          if (lane === coneLane) {
            audio.playTackle();
            setFeedback('CONE HIT! Stay light on your feet.');
            agilityStreakRef.current = 0;
            setAgilityStreak(0);
          } else {
            audio.playJuke();
            setScore(s => s + 80);
            const nextStreak = agilityStreakRef.current + 1;
            agilityStreakRef.current = nextStreak;
            setAgilityStreak(nextStreak);
            if (nextStreak % 4 === 0) {
              setSessionCrazers(c => c + 4);
              onEarnCrazersRef.current?.(4, 'Agility Ladder Cleared');
              awardPlayerAttributeBoost('agility', 'Agility');
              setFeedback('PERFECT LADDER SEQUENCE! +4 CRAZERS & STAT UP!');
            } else {
              setFeedback(`CLEARED CONE! Streak: ${nextStreak}`);
            }
          }
          setConeLane(Math.floor(Math.random() * 3));
          return 0;
        }
        return prev + 6;
      });
    }, 55);

    return () => clearInterval(interval);
  }, [drill, lane, coneLane, awardPlayerAttributeBoost]);

  // -------------------------------------------------------------
  // DRILL 3: OKLAHOMA SHED & TACKLE
  // -------------------------------------------------------------
  const [tacklePower, setTacklePower] = useState(0.5);
  const [tackleDir, setTackleDir] = useState(1);
  const [tackleStatus, setTackleStatus] = useState<'IDLE' | 'SHEDDING' | 'MISSED' | 'FORM_TACKLE'>('IDLE');

  useEffect(() => {
    if (drill !== 'TACKLE') return;
    const interval = setInterval(() => {
      setTacklePower(prev => {
        let next = prev + 0.045 * tackleDir;
        if (next >= 1) {
          next = 1;
          setTackleDir(-1);
        } else if (next <= 0) {
          next = 0;
          setTackleDir(1);
        }
        return next;
      });
    }, 30);
    return () => clearInterval(interval);
  }, [drill, tackleDir]);

  const handleTackleAttempt = () => {
    setAttempts(a => a + 1);
    audio.playTackle();
    // Sweet spot between 0.70 and 0.95
    if (tacklePower >= 0.72 && tacklePower <= 0.95) {
      setTackleStatus('FORM_TACKLE');
      audio.playWhistle();
      setScore(s => s + 250);
      setSessionCrazers(c => c + 3);
      onEarnCrazersRef.current?.(3, 'Oklahoma Dominant Tackle');
      awardPlayerAttributeBoost('strength', 'Strength & Tackling');
      setFeedback('DOMINANT SHED & FORM TACKLE! +250 PTS · +3 CRAZERS!');
    } else {
      setTackleStatus('MISSED');
      audio.playWhistle();
      setFeedback('OFF-BALANCE! Hit the golden zone to shed the block.');
    }
    setTimeout(() => setTackleStatus('IDLE'), 1400);
  };

  // -------------------------------------------------------------
  // DRILL 4: KICKING TIMING METER
  // -------------------------------------------------------------
  const [kickMeter, setKickMeter] = useState(0);
  const [kickDir, setKickDir] = useState(1);
  const [kickDist, setKickDist] = useState(35);

  useEffect(() => {
    if (drill !== 'KICKING') return;
    let animId = 0;
    const loop = () => {
      setKickMeter(prev => {
        let next = prev + 0.032 * kickDir;
        if (next >= 1) {
          next = 1;
          setKickDir(-1);
        } else if (next <= 0) {
          next = 0;
          setKickDir(1);
        }
        return next;
      });
      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [drill, kickDir]);

  const handleKickAttempt = useCallback(() => {
    audio.playFieldGoalKick();
    setAttempts(a => a + 1);
    const accuracy = Math.abs(kickMeter - 0.5);

    if (accuracy < 0.14) {
      audio.playFieldGoalGood();
      setScore(s => s + 300);
      setSessionCrazers(c => c + 3);
      onEarnCrazersRef.current?.(3, `${kickDist}-yd Practice Field Goal`);
      awardPlayerAttributeBoost('kickPower', 'Kick Power & Accuracy');
      setFeedback(`KICK IS GOOD FROM ${kickDist} YARDS! +300 PTS · +3 CRAZERS!`);
      setKickDist(d => Math.min(60, d + 5));
    } else {
      audio.playWhistle();
      setFeedback(`WIDE ${kickMeter < 0.5 ? 'LEFT' : 'RIGHT'}! Hit the emerald center zone.`);
    }
  }, [kickMeter, kickDist, awardPlayerAttributeBoost]);

  if (!team) {
    return (
      <div className="w-full max-w-xl mx-auto my-8 p-6 sm:p-8 rounded-2xl bg-slate-950 border-2 border-slate-800 text-center space-y-4 shadow-2xl">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
          <Dumbbell className="w-6 h-6 text-amber-400" />
        </div>
        <h2 className="text-xl sm:text-2xl font-black font-athletic text-white uppercase">
          ACTIVE SAVE SLOT REQUIRED
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
          Practice Academy trains players directly inside your franchise slot. Load or create a Save Slot (Slot 1, Slot 2, or Slot 3) first, then open Practice Academy from inside that slot&apos;s Franchise Hub.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onOpenSaveSlots && (
            <button
              onClick={() => {
                audio.playSelect();
                onOpenSaveSlots();
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic transition"
            >
              OPEN SAVE SLOTS (1 · 2 · 3)
            </button>
          )}
          <button
            onClick={() => {
              audio.playClick();
              onBack();
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs font-athletic transition"
          >
            BACK
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-4 sm:gap-5 p-4 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border-2 border-slate-800 shadow-2xl">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              audio.playClick();
              onBack();
            }}
            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-amber-400" />
              <h1 className="text-xl sm:text-2xl font-black font-athletic text-white">
                {slotId ? `SLOT #${slotId} · ` : ''}{team.abbreviation} PRACTICE ACADEMY
              </h1>
            </div>
            <div className="text-xs text-slate-400">
              Slot-Locked Interactive Training Facility · Earn Crazers &amp; Upgrade {team.name} Players
            </div>
          </div>
        </div>

        {/* 4 Drill Selectors */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            onClick={() => { audio.playClick(); setDrill('PASSING'); setScore(0); setAttempts(0); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-athletic flex items-center gap-1 transition ${
              drill === 'PASSING' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>QB PASSING</span>
          </button>
          <button
            onClick={() => { audio.playClick(); setDrill('AGILITY'); setScore(0); setAttempts(0); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-athletic flex items-center gap-1 transition ${
              drill === 'AGILITY' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Footprints className="w-3.5 h-3.5" />
            <span>AGILITY LADDER</span>
          </button>
          <button
            onClick={() => { audio.playClick(); setDrill('TACKLE'); setScore(0); setAttempts(0); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-athletic flex items-center gap-1 transition ${
              drill === 'TACKLE' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>SHED &amp; TACKLE</span>
          </button>
          <button
            onClick={() => { audio.playClick(); setDrill('KICKING'); setScore(0); setAttempts(0); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-athletic flex items-center gap-1 transition ${
              drill === 'KICKING' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>FIELD GOAL</span>
          </button>
        </div>
      </div>

      {/* Trainee Selection Card (Position-Matched Camp Drills, XP Bar & Weekly Fatigue Cap) */}
      {team && team.roster.length > 0 && trainee && (
        <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  audio.playClick();
                  setTraineeIndex(i => (i > 0 ? i - 1 : team.roster.length - 1));
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="Previous Player"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <PlayerPortrait
                portrait={trainee.portrait}
                jerseyNumber={trainee.number}
                teamColors={team.colors}
                size={46}
                playerName={formatPlayerName(trainee)}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-white text-sm">
                    {formatPlayerName(trainee)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded font-pixel text-[9px] bg-slate-800 text-amber-400">
                    {trainee.position}
                  </span>
                  <span className="font-mono font-bold text-xs text-amber-300">
                    {trainee.overall} OVR
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    trainee.injuryStatus
                      ? 'bg-rose-500/20 text-rose-300'
                      : isExactPositionFit
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-sky-500/20 text-sky-300'
                  }`}>
                    {trainee.injuryStatus
                      ? `INJURED (${trainee.injuryStatus.weeksRemaining}W)`
                      : isExactPositionFit
                        ? 'IDEAL POSITION DRILL (FULL XP)'
                        : 'CROSS-TRAINING (STAMINA XP)'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                  <div className="flex items-center gap-2">
                    <span>Skill XP:</span>
                    <div className="w-28 h-2 rounded-full bg-slate-950 border border-slate-700 overflow-hidden">
                      <div className="h-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, traineeXp)}%` }} />
                    </div>
                    <strong className="font-mono text-emerald-300">{traineeXp}/100</strong>
                  </div>
                  <span>·</span>
                  <span>
                    Camp Budget (Facility Lvl {trainingFacilityLevel}):{' '}
                    <strong className={repsRemaining > 0 ? 'text-amber-300' : 'text-rose-400'}>
                      {repsRemaining}/{maxWeeklyReps} Drills Left
                    </strong>
                  </span>
                </div>
              </div>
              <button
                onClick={() => {
                  audio.playClick();
                  setTraineeIndex(i => (i < team.roster.length - 1 ? i + 1 : 0));
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="Next Player"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['QB', 'RB', 'WR', 'TE', 'DE', 'LB', 'CB', 'K'] as const).map(posTag => {
                const idx = team.roster.findIndex(p => p.position === posTag);
                if (idx < 0) return null;
                return (
                  <button
                    key={posTag}
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setTraineeIndex(idx);
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-pixel transition ${
                      trainee.position === posTag
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {posTag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-slate-900 border border-slate-800">
        <div className="flex flex-wrap items-center gap-5 text-xs tabular-nums">
          <div>Score: <strong className="font-pixel text-sm text-amber-400 ml-1">{score}</strong></div>
          <div>Attempts: <strong className="font-pixel text-sm text-slate-300 ml-1">{attempts}</strong></div>
          <div className="flex items-center gap-1 text-amber-300 font-bold font-mono">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>{formatCrazers(crazers, slotId)} (+{sessionCrazers}) CRAZERS</span>
          </div>
        </div>

        <div className="text-xs font-bold font-athletic text-emerald-300">
          {feedback}
        </div>
      </div>

      {levelUpMsg && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400 text-amber-200 text-xs font-bold font-athletic flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{levelUpMsg}</span>
          </div>
          <button
            onClick={() => setLevelUpMsg(null)}
            className="text-[10px] uppercase font-pixel text-slate-400 hover:text-white"
          >
            DISMISS
          </button>
        </div>
      )}

      {/* ----------------- DRILL VIEWPORTS ----------------- */}
      {drill === 'PASSING' && (
        <div className="w-full aspect-[2/1] rounded-2xl overflow-hidden border-2 border-slate-700 bg-black relative shadow-2xl">
          <canvas
            ref={canvasRef}
            width={880}
            height={440}
            className="w-full h-full touch-none cursor-crosshair"
          />
        </div>
      )}

      {drill === 'AGILITY' && (
        <div className="flex flex-col items-center justify-center p-6 sm:p-8 rounded-2xl bg-slate-900 border-2 border-slate-800 gap-6">
          <div className="text-xs font-pixel text-slate-400 uppercase">
            AGILITY LADDER &amp; CONE RUN · DODGE CONES IN RHYTHM
          </div>

          {/* 3 Lane Field */}
          <div className="w-80 max-w-full h-64 rounded-2xl bg-emerald-950/70 border-2 border-emerald-800 relative overflow-hidden flex">
            {[0, 1, 2].map(l => (
              <div
                key={l}
                className={`flex-1 border-r border-emerald-800/40 relative flex items-center justify-center ${
                  lane === l ? 'bg-emerald-500/10' : ''
                }`}
              >
                {/* Approaching Cone */}
                {coneLane === l && (
                  <div
                    className="absolute w-6 h-6 rounded-full bg-orange-500 border-2 border-white shadow-lg flex items-center justify-center font-black text-[9px] text-white"
                    style={{ top: `${coneProgress}%` }}
                  >
                    ▲
                  </div>
                )}

                {/* Trainee Runner at Bottom */}
                {lane === l && (
                  <div className="absolute bottom-4 flex flex-col items-center">
                    <div className="w-7 h-7 rounded-full bg-amber-400 border-2 border-slate-950 flex items-center justify-center font-bold font-athletic text-xs text-slate-950 shadow-lg">
                      {trainee ? trainee.number : '88'}
                    </div>
                    <div className="w-5 h-1.5 rounded-full bg-black/40 mt-1" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Mobile Tap-Friendly Lane Controls */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                audio.playClick();
                setLane(l => Math.max(0, l - 1));
              }}
              className="min-h-[50px] px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 font-athletic font-bold text-sm text-white"
            >
              ◀ MOVE LEFT
            </button>
            <div className="text-xs font-mono font-bold text-amber-300">
              STREAK: {agilityStreak}
            </div>
            <button
              onClick={() => {
                audio.playClick();
                setLane(l => Math.min(2, l + 1));
              }}
              className="min-h-[50px] px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 font-athletic font-bold text-sm text-white"
            >
              MOVE RIGHT ▶
            </button>
          </div>
        </div>
      )}

      {drill === 'TACKLE' && (
        <div className="flex flex-col items-center justify-center p-6 sm:p-10 rounded-2xl bg-slate-900 border-2 border-slate-800 text-center gap-6">
          <div className="text-xs font-pixel text-slate-400 uppercase">
            OKLAHOMA BLOCK SHEDDING &amp; FORM TACKLE
          </div>

          {/* Timing sweet-spot bar */}
          <div className="w-80 max-w-full h-10 rounded-xl bg-slate-950 border-2 border-slate-700 relative overflow-hidden">
            <div className="absolute inset-y-0 left-0 right-0 bg-slate-800" />
            <div className="absolute inset-y-0 left-[72%] right-[5%] bg-amber-400/90" />
            <div
              className="absolute top-0 bottom-0 w-2.5 bg-white shadow-lg transition-transform"
              style={{ left: `${tacklePower * 96}%` }}
            />
          </div>

          <div className="text-xs text-slate-400">
            Timing Meter: Time your block explosion inside the <strong className="text-amber-400">GOLDEN ZONE</strong> to dominate!
          </div>

          <button
            onClick={handleTackleAttempt}
            className="min-h-[52px] px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic shadow-xl"
          >
            {tackleStatus === 'FORM_TACKLE' ? '💥 DOMINANT HIT!' : tackleStatus === 'MISSED' ? '❌ OFF BALANCE' : '💥 SHED & TACKLE'}
          </button>
        </div>
      )}

      {drill === 'KICKING' && (
        <div className="flex flex-col items-center justify-center p-8 sm:p-12 rounded-2xl bg-slate-900 border-2 border-slate-800 text-center gap-6">
          <div className="text-sm font-bold uppercase tracking-wider text-amber-400 font-pixel tabular-nums">
            {kickDist} YARD FIELD GOAL DRILL
          </div>

          <div className="w-80 max-w-full h-10 rounded-xl bg-slate-950 border-2 border-slate-700 relative overflow-hidden">
            <div className="absolute inset-y-0 left-0 right-0 bg-rose-600/90" />
            <div className="absolute inset-y-0 left-[37%] right-[37%] bg-emerald-500" />
            <div
              className="absolute top-0 bottom-0 w-2.5 bg-white shadow-lg"
              style={{ left: `${kickMeter * 96}%` }}
            />
          </div>

          <button
            onClick={handleKickAttempt}
            className="min-h-[50px] px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic shadow-xl"
          >
            TAP TO KICK
          </button>
        </div>
      )}
    </div>
  );
};
