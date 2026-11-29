import React, { useState } from 'react';
import { audio } from '../utils/audio';
import {
  X,
  BookOpen,
  Gamepad2,
  Shield,
  Flag,
  ShoppingBag,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  CheckCircle2,
  Save
} from 'lucide-react';

interface GameGuideModalProps {
  onClose: () => void;
}

interface GuideStep {
  id: number;
  shortLabel: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accentColor: string;
  tip: string;
  controls: {
    action: string;
    buttons: string[];
    detail: string;
  }[];
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 1,
    shortLabel: '1. Save Slots',
    title: 'Career Save Slots & Backups',
    subtitle: 'Your franchise lives inside Slot 1, 2, or 3 — everything saves automatically.',
    icon: <Save className="w-5 h-5 text-amber-400" />,
    accentColor: 'border-amber-400/50 bg-amber-500/10 text-amber-300',
    tip: 'Every Slot keeps its own Team, Crazers Wallet, Draft Picks, Practice XP, and Gear. Always check the top-left Slot badge to see which franchise you are managing.',
    controls: [
      {
        action: 'Pick or Switch Slots',
        buttons: ['SLOT 1 / 2 / 3', 'SAVE SLOTS'],
        detail: 'Load an existing career, start a fresh team, or export/import .json backup files from your device.'
      },
      {
        action: 'Season-Start Draft & Trades',
        buttons: ['DRAFT BOARD', 'TRADES'],
        detail: 'Open your career with a 7-round draft, then deal picks or starters before the Week 9 Trade Deadline.'
      },
      {
        action: 'Live Match Lock & Difficulty',
        buttons: ['SETTINGS', 'RESUME / FORFEIT'],
        detail: 'Games lock once kicked off for realism. Tune Difficulty, Quarter Length, CPU Odds, or Controls in Settings.'
      }
    ]
  },
  {
    id: 2,
    shortLabel: '2. Passing',
    title: 'Snap, Slingshot Aim & Quick Pass',
    subtitle: 'Read the routes pre-snap, call audibles, and fire dots into tight windows.',
    icon: <Gamepad2 className="w-5 h-5 text-amber-400" />,
    accentColor: 'border-amber-400/50 bg-amber-500/10 text-amber-300',
    tip: 'Watch your QB Throw Power ring and defender leverage. Throwing off-balance or under blitz pressure adds scatter — step into throws or dump off to [3] TE / RB.',
    controls: [
      {
        action: 'Call Plays & Snap',
        buttons: ['PLAYBOOK', 'FLIP', 'AUDIBLE', 'SNAP BALL', 'Space'],
        detail: 'Pick from 68+ plays, mirror routes with FLIP, or change pre-snap with AUDIBLE. Tap SNAP BALL or press Space to hike.'
      },
      {
        action: 'Slingshot Pass (Precision)',
        buttons: ['TOUCH & PULL BACK', 'RELEASE'],
        detail: 'Touch anywhere and pull back to aim the dotted trajectory arc directly into open turf, then release to throw.'
      },
      {
        action: 'Instant Quick Throw',
        buttons: ['TAP RECEIVER', '[1] WR1', '[2] WR2', '[3] TE'],
        detail: 'Tap any route-running receiver on the field, press the on-screen [1] [2] [3] buttons, or hit number keys 1 / 2 / 3.'
      },
      {
        action: 'Custom Play A Timeout',
        buttons: ['PAUSE', 'PLAY A TIMEOUT', 'APPLY & SNAP'],
        detail: 'Once per game, draw bespoke receiver routes directly onto the turf chalkboard before snapping.'
      }
    ]
  },
  {
    id: 3,
    shortLabel: '3. Run, Hurdle & Slide',
    title: 'Ball Carrier, Hurdles & QB Slides',
    subtitle: 'Cut through holes, leap defenders mid-stride, and slide feet-first to protect your QB.',
    icon: <Sparkles className="w-5 h-5 text-emerald-400" />,
    accentColor: 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300',
    tip: 'Scrambling past the line of scrimmage turns your DIVE button into SLIDE — sliding ends the play safely feet-first with zero fumble risk!',
    controls: [
      {
        action: 'Steer & Sprint',
        buttons: ['DRAG FIELD', 'WASD / ARROWS', 'SHIFT'],
        detail: 'Ball carriers auto-advance downfield. Drag anywhere (or hold WASD/Arrows) to weave lanes; hold Shift or drag farther to sprint.'
      },
      {
        action: 'Juke Left / Right',
        buttons: ['SWIPE UP / DOWN', 'JUKE ▲ / ▼', 'Q / E'],
        detail: 'Sharp lateral cuts scaled by Agility rating make defenders whiff in the open field.'
      },
      {
        action: 'Athletic Hurdle',
        buttons: ['QUICK TAP TURF', 'HURDLE', 'Space'],
        detail: 'Time a jump cleanly over an incoming low tackler — Jumping & Agility decide whether you clear them cleanly.'
      },
      {
        action: 'QB Feet-First Slide or Dive',
        buttons: ['SLIDE / DIVE', 'SWIPE RIGHT', 'F / Enter'],
        detail: 'As a scrambling QB past the line, hit SLIDE to protect yourself (late diving defenders get flagged!). With RB/WR, DIVE for extra yardage.'
      }
    ]
  },
  {
    id: 4,
    shortLabel: '4. Defense & Picks',
    title: 'Real Defense, Sheds & Interceptions',
    subtitle: 'Track the sky-blue pass target, time your Ball-Hawk leap, and jump passing lanes.',
    icon: <Shield className="w-5 h-5 text-sky-400" />,
    accentColor: 'border-sky-400/50 bg-sky-500/10 text-sky-300',
    tip: 'When the CPU throws a pass, a glowing sky-blue PICK / LEAP ring appears where the ball will land. Sprint inside it and press PICK / LEAP (Space) right as the ball arrives for an interception!',
    controls: [
      {
        action: 'Steer & Switch Defender',
        buttons: ['DRAG / WASD', 'TAP PLAYER', 'SWITCH', 'Tab'],
        detail: 'Steer your highlighted defender manually. Tap any defender on turf or hit SWITCH (Tab) to jump to the nearest player.'
      },
      {
        action: 'Ball-Hawk Pick & Swat',
        buttons: ['PICK / LEAP', 'TAP BALL ZONE', 'Space'],
        detail: 'While the pass is airborne, press PICK / LEAP to lunge toward the sky-blue landing zone and high-point the interception.'
      },
      {
        action: 'Shed Offensive Linemen',
        buttons: ['SHED', 'SWIPE UP / DOWN', 'Q / E'],
        detail: 'When engaged by a blocker (amber BLOCKED! alert), hit SHED to rip past the OL and pressure the quarterback.'
      },
      {
        action: 'Hit-Stick Diving Tackle',
        buttons: ['HIT-STICK', 'SWIPE AT CARRIER', 'F / Enter'],
        detail: 'Launch a hard diving tackle to force fumbles — just do not dive into a sliding QB or throw-released QB!'
      }
    ]
  },
  {
    id: 5,
    shortLabel: '5. Flags & Reviews',
    title: 'Two-Way Penalties, Challenges & Replays',
    subtitle: 'Refs call fouls on BOTH teams — and close calls go under the Booth Review hood.',
    icon: <Flag className="w-5 h-5 text-rose-400" />,
    accentColor: 'border-rose-400/50 bg-rose-500/10 text-rose-300',
    tip: 'Penalties now cut both ways: Illegal Forward Pass, Offensive Holding, Roughing the Passer, Unnecessary Roughness on slides, and Defensive Pass Interference apply to both YOU and the CPU.',
    controls: [
      {
        action: 'Accept or Decline Flags',
        buttons: ['ACCEPT PENALTY', 'DECLINE PENALTY'],
        detail: 'Flags show whether the foul is on YOUR TEAM or OPPONENT. Accept yardage & auto first downs, or decline to keep the play result.'
      },
      {
        action: 'Coach Challenge Flag',
        buttons: ['CHALLENGE (2)', 'RED FLAG'],
        detail: 'On tight sideline catches, 4th-down spots, or 1-yard line stops, throw the red flag pre-snap to trigger a slow-mo Booth Review.'
      },
      {
        action: 'Instant Replays',
        buttons: ['REPLAY', '0.5X / 1.0X', 'SKIP'],
        detail: 'Big plays, TDs, and turnovers replay automatically, or tap REPLAY pre-snap to rewatch the previous snap.'
      }
    ]
  },
  {
    id: 6,
    shortLabel: '6. Roster & Slot Shop',
    title: 'Roster Stats, Practice & In-Slot Shop',
    subtitle: 'Everything you buy or train in the Slot Shop works directly on the field.',
    icon: <ShoppingBag className="w-5 h-5 text-emerald-400" />,
    accentColor: 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300',
    tip: 'The Crazers Shop lives strictly inside your active Franchise Save Slot so every player pack, attribute boost, stadium upgrade, and drip gear piece attaches to that exact slot.',
    controls: [
      {
        action: 'Slot-Scoped Crazers Shop',
        buttons: ['SHOP BUTTON (TOP BAR)', 'ELITE PACKS', 'SWAG GEAR'],
        detail: 'Open Shop from the top header inside any loaded Save Slot. Swag Gear (Visors, Gloves, Arm Sleeves, High Socks) renders live on your player sprites!'
      },
      {
        action: 'Roster & League Stats',
        buttons: ['ROSTER', 'LEADERS & HOF'],
        detail: 'Inspect full offense & defense stats for every player (formatted J. Allen), promote bench players, or boost attributes directly.'
      },
      {
        action: 'Practice Academy',
        buttons: ['PRACTICE', 'PASSING / AGILITY / DEFENSE / KICK'],
        detail: 'Earn free Crazers and fill Skill XP bars to permanently +1 attributes for players inside your current Save Slot.'
      }
    ]
  }
];

export const GameGuideModal: React.FC<GameGuideModalProps> = ({ onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const step = GUIDE_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === GUIDE_STEPS.length - 1;

  return (
    <div className="fixed inset-0 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 z-50">
      <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Header + Prominent Skip Button */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/85">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-xl font-black font-athletic text-white tracking-wide truncate">
                  HOW TO PLAY CRAZYFOOTBALL
                </h2>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-pixel text-[9px] shrink-0">
                  {stepIdx + 1}/{GUIDE_STEPS.length}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 font-athletic truncate">
                Interactive Controls, Defense Picks, Penalties &amp; Franchise Walkthrough
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-athletic font-bold text-xs transition"
            >
              <SkipForward className="w-3.5 h-3.5 text-amber-400" />
              <span>Skip Guide</span>
            </button>
            <button
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
              aria-label="Close guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Step Pills */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 bg-slate-950/60 border-b border-slate-800 overflow-x-auto">
          {GUIDE_STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => {
                audio.playClick();
                setStepIdx(idx);
              }}
              className={`min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold font-athletic whitespace-nowrap transition shrink-0 border ${
                idx === stepIdx
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                  : idx < stepIdx
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/60'
                    : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-800'
              }`}
            >
              {idx < stepIdx && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              <span>{s.shortLabel}</span>
            </button>
          ))}
        </div>

        {/* Active Step Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className={`rounded-xl border p-4 ${step.accentColor}`}>
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-700 shrink-0">
                {step.icon}
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black font-athletic text-white tracking-wide">
                  {step.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
                  {step.subtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Visual Button & Action Cards */}
          <div className="space-y-2.5">
            {step.controls.map(ctrl => (
              <div
                key={ctrl.action}
                className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black font-athletic text-sm text-white">
                    {ctrl.action}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ctrl.buttons.map(btn => (
                      <span
                        key={btn}
                        className="px-2.5 py-1 rounded-md bg-slate-800 border border-amber-400/50 text-amber-300 font-pixel text-[9px] tracking-wide shadow-sm"
                      >
                        {btn}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {ctrl.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-slate-950/90 border border-sky-500/35 rounded-xl p-3.5 text-xs sm:text-sm text-sky-200 leading-relaxed">
            <strong className="text-sky-300 uppercase font-athletic tracking-wider">Pro Tip:</strong>{' '}
            {step.tip}
          </div>
        </div>

        {/* Footer Stepper + Skip */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/95 flex items-center justify-between gap-3">
          <button
            onClick={() => {
              audio.playClick();
              if (!isFirst) setStepIdx(s => s - 1);
            }}
            disabled={isFirst}
            className="min-h-[42px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-100 border border-slate-600 font-athletic font-bold text-xs sm:text-sm transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <button
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            className="hidden sm:inline-flex min-h-[42px] items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 font-athletic font-bold text-xs transition"
          >
            <SkipForward className="w-3.5 h-3.5 text-amber-400" />
            <span>Skip Guide</span>
          </button>

          <button
            onClick={() => {
              audio.playSelect();
              if (isLast) onClose();
              else setStepIdx(s => s + 1);
            }}
            className="min-h-[42px] flex items-center gap-1.5 px-6 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm font-athletic tracking-wider transition shadow"
          >
            <span>{isLast ? 'DONE — LET’S PLAY' : 'NEXT STEP'}</span>
            {!isLast && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
