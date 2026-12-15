import React, { useEffect, useState } from 'react';
import { MatchState } from '../game/engine';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronRight, Hand, Shield, Sparkles, X } from 'lucide-react';
import { audio } from '../utils/audio';

interface FirstCareerGuideOverlayProps {
  matchState: MatchState;
  onFinishGuide: () => void;
}

type GuideStepId = 'PRE_SNAP' | 'PASSING' | 'BALL_CARRIER' | 'DEFENSE';

const GUIDE_STEPS: {
  id: GuideStepId;
  badge: string;
  title: string;
  instruction: string;
  actionHint: string;
  spotlightClass: string;
  arrowCorner: 'TOP_RIGHT' | 'CENTER_LEFT' | 'BOTTOM_CONTROLS' | 'BOTTOM_DEFENSE';
}[] = [
  {
    id: 'PRE_SNAP',
    badge: 'STEP 1 OF 4 · PRE-SNAP & TOUCH SNAP',
    title: 'Call Play, Design Routes & Tap to Snap',
    instruction:
      'Tap PLAYBOOK, let AUTO COACH pick the optimal situational play, or open DESIGN to draw custom routes. Tap SNAP (or turf) to hand off on Run plays — or pull BACK right at snap to keep it with your QB!',
    actionHint: 'Tap SNAP or tap the turf now to advance',
    spotlightClass: 'top-2 right-2 w-[280px] sm:w-[360px] h-14',
    arrowCorner: 'TOP_RIGHT'
  },
  {
    id: 'PASSING',
    badge: 'STEP 2 OF 4 · PASSING & ROLL OUT',
    title: 'Slingshot Aim, Fast Dot Swipe & Roll Out',
    instruction:
      'Drag BACK on turf to aim passes, or swipe with a second finger while aiming to fire an instant fast DOT pass! Tap ROLL OUT anytime behind the line to escape pressure and keep receivers open.',
    actionHint: 'Throw a pass or roll out to advance',
    spotlightClass: 'bottom-4 right-3 w-64 h-44',
    arrowCorner: 'CENTER_LEFT'
  },
  {
    id: 'BALL_CARRIER',
    badge: 'STEP 3 OF 4 · BALL CARRIER GESTURES',
    title: 'Steer Turf, Swipe Jukes & Rapid Swipes',
    instruction:
      'Steer by dragging anywhere on turf or thumbstick. Tap STIFF ARM, HURDLE, JUKE, or SLIDE/DIVE — or use field gestures: swipe ▲/▼ to juke, swipe forward to dive, tap to hurdle, and swipe rapidly back & forth to break tackles!',
    actionHint: 'Make a move downfield or tap Next when ready',
    spotlightClass: 'bottom-4 right-3 w-72 h-44',
    arrowCorner: 'BOTTOM_CONTROLS'
  },
  {
    id: 'DEFENSE',
    badge: 'STEP 4 OF 4 · DEFENSE & TOUCH SWITCH',
    title: 'Tap Defenders to Switch, Pick & Shed Blocks',
    instruction:
      'Tap any defender directly on turf (or SWITCH button) to take control! Tap in flight for PICK/SWAT, tap near carrier for TACKLE, and swipe back & forth (or tap SHED) to break through blocks!',
    actionHint: 'Tap Finish Tour to play uninterrupted!',
    spotlightClass: 'bottom-4 right-3 w-72 h-44',
    arrowCorner: 'BOTTOM_DEFENSE'
  }
];

export const FirstCareerGuideOverlay: React.FC<FirstCareerGuideOverlayProps> = ({
  matchState,
  onFinishGuide
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [completedMask, setCompletedMask] = useState<Record<GuideStepId, boolean>>({
    PRE_SNAP: false,
    PASSING: false,
    BALL_CARRIER: false,
    DEFENSE: false
  });
  const [sawBallAirborne, setSawBallAirborne] = useState(false);

  const isUserOffense =
    (matchState.possession === 'HOME' && matchState.isUserHome) ||
    (matchState.possession === 'AWAY' && !matchState.isUserHome);
  const live = matchState.liveControls;

  // Auto-advance interactively based on real live gameplay actions!
  useEffect(() => {
    const step = GUIDE_STEPS[stepIndex];
    if (!step) return;

    if (step.id === 'PRE_SNAP' && matchState.phase === 'PLAY_ACTIVE') {
      setCompletedMask(prev => ({ ...prev, PRE_SNAP: true }));
      setStepIndex(isUserOffense ? (live?.isQbBehindLos ? 1 : 2) : 3);
      return;
    }

    if (step.id === 'PASSING') {
      if (live?.isBallAirborne) {
        setSawBallAirborne(true);
      }
      if (
        matchState.phase === 'PLAY_ACTIVE' &&
        isUserOffense &&
        (sawBallAirborne || !live?.isQbBehindLos)
      ) {
        setCompletedMask(prev => ({ ...prev, PASSING: true }));
        setStepIndex(2);
        return;
      }
    }

    if (step.id === 'BALL_CARRIER' && matchState.phase === 'PLAY_ACTIVE' && !isUserOffense) {
      setCompletedMask(prev => ({ ...prev, BALL_CARRIER: true }));
      setStepIndex(3);
    }
  }, [stepIndex, matchState.phase, isUserOffense, live?.isBallAirborne, live?.isQbBehindLos, sawBallAirborne]);

  if (matchState.phase === 'GAME_OVER' || matchState.phase === 'ENDING_CELEBRATION') {
    return null;
  }

  const currentStep = GUIDE_STEPS[stepIndex] || GUIDE_STEPS[0];
  const isLastStep = stepIndex >= GUIDE_STEPS.length - 1;

  return (
    <div className="absolute inset-0 z-30 pointer-events-none select-none overflow-hidden">
      {/* Spotlight Box over the exact active HUD/Field Zone */}
      <div
        className={`absolute rounded-2xl border-2 border-amber-400 ring-2 ring-amber-400/30 pointer-events-none transition-all duration-300 ${currentStep.spotlightClass}`}
      />

      {/* Contextual Animated On-Field Gesture Cue */}
      {currentStep.id === 'PRE_SNAP' && matchState.phase === 'PRE_PLAY' && (
        <div className="hidden sm:flex absolute top-16 right-6 items-center gap-2 px-3 py-1.5 rounded-full bg-amber-400 text-slate-950 font-athletic font-black text-[11px] shadow-xl">
          <ArrowUpRight className="w-4 h-4" />
          <span>CALL PLAY OR TAP SNAP HERE</span>
        </div>
      )}

      {currentStep.id === 'PASSING' && (
        <div className="hidden sm:flex absolute left-[22%] top-[44%] items-center gap-2 px-3 py-1.5 rounded-full bg-sky-400/95 text-slate-950 font-athletic font-black text-[11px] shadow-xl">
          <Hand className="w-4 h-4" />
          <span>DRAG BACK TO AIM · RELEASE TO THROW</span>
        </div>
      )}

      {(currentStep.id === 'BALL_CARRIER' || currentStep.id === 'DEFENSE') && (
        <>
          <div className="hidden sm:flex absolute bottom-28 left-4 items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-400/95 text-slate-950 font-athletic font-black text-[10px] shadow-xl animate-bounce">
            <ArrowDownRight className="w-3.5 h-3.5" />
            <span>MOVE STICK</span>
          </div>
          <div className="hidden sm:flex absolute bottom-48 right-6 items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/95 text-slate-950 font-athletic font-black text-[10px] shadow-xl animate-bounce">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {currentStep.id === 'DEFENSE'
                ? 'SWIPE BACK & FORTH TO SHED BLOCKERS'
                : 'STIFF ARM / HURDLE / SWIPE TO BREAK FREE'}
            </span>
          </div>
        </>
      )}

      {/* Compact Non-Blocking Interactive Coach Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 sm:left-3 sm:translate-x-0 sm:top-14 sm:bottom-auto w-[94%] sm:w-[345px] pointer-events-auto">
        <div className="bg-slate-950/94 backdrop-blur-md border-2 border-amber-400/90 rounded-2xl p-3 sm:p-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[9px] font-pixel text-amber-400 tracking-wider">
              {currentStep.id === 'DEFENSE' ? (
                <Shield className="w-3.5 h-3.5 text-sky-400" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>{currentStep.badge}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onFinishGuide();
              }}
              className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 hover:text-white flex items-center gap-1"
              title="Skip interactive field guide"
            >
              <X className="w-3 h-3" />
              <span>Skip</span>
            </button>
          </div>

          <h4 className="text-xs sm:text-sm font-black font-athletic text-white leading-tight">
            {currentStep.title}
          </h4>
          <p className="text-[11px] sm:text-xs text-slate-300 mt-1 leading-snug">
            {currentStep.instruction}
          </p>

          {/* Progress Dots + Action Status */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {GUIDE_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setStepIndex(idx);
                  }}
                  aria-label={`Jump to ${s.title}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-5 bg-amber-400'
                      : completedMask[s.id]
                        ? 'w-2 bg-emerald-400'
                        : 'w-2 bg-slate-700'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setStepIndex(i => Math.max(0, i - 1));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold font-athletic"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  audio.playSelect();
                  if (isLastStep) {
                    onFinishGuide();
                  } else {
                    setCompletedMask(prev => ({ ...prev, [currentStep.id]: true }));
                    setStepIndex(i => Math.min(GUIDE_STEPS.length - 1, i + 1));
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black font-athletic flex items-center gap-1 shadow"
              >
                {isLastStep ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>FINISH TOUR</span>
                  </>
                ) : (
                  <>
                    <span>NEXT</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
