import React, { useState } from 'react';
import { audio } from '../utils/audio';
import {
  X,
  BookOpen,
  Gamepad2,
  Shield,
  Target,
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
    shortLabel: '1. 6 Save Slots',
    title: '6 Independent Slots & Auto Backups',
    subtitle: 'Slots 1–6 stay completely separate — including controls, Crazers, and on-device backups.',
    icon: <Save className="w-5 h-5 text-amber-400" />,
    accentColor: 'border-amber-400/50 bg-amber-500/10 text-amber-300',
    tip: 'Your device automatically backs up every career inside CrazyFootball/slots.js. Even if you delete a slot in-game, that backup stays safe in your files.',
    controls: [
      {
        action: '6 Isolated Franchises',
        buttons: ['SAVE SLOTS 1–6', 'PER-SLOT SETTINGS'],
        detail: 'Each slot keeps its own team, roster, Crazers wallet, shop boosts, quarter length, and custom touch control layout.'
      },
      {
        action: 'Auto-Backup & File Recovery',
        buttons: ['CrazyFootball/slots.js', 'EXPORT / IMPORT'],
        detail: 'Every save updates CrazyFootball/slots.js on your device so you can restore or transfer any dynasty anytime.'
      },
      {
        action: 'Live Match Lock & Difficulty',
        buttons: ['SETTINGS', '3 MIN DEFAULT'],
        detail: 'Quarters default to 3 minutes with full realistic clock rules. Tune difficulty, quarter clock, or touch button positions per slot.'
      }
    ]
  },
  {
    id: 2,
    shortLabel: '2. Offense & Designer',
    title: 'Auto Coach, Pro Play Designer & Passing',
    subtitle: 'Let Auto Coach pick smart situational calls or draw custom offense schemes twice per quarter.',
    icon: <Gamepad2 className="w-5 h-5 text-amber-400" />,
    accentColor: 'border-amber-400/50 bg-amber-500/10 text-amber-300',
    tip: 'On running plays, always tap your Running Back (RB) on the turf before tapping SNAP BALL so the handoff triggers cleanly.',
    controls: [
      {
        action: 'Situational Auto Coach & Snap',
        buttons: ['AUTO COACH', 'PLAYBOOK', 'FLIP', 'SNAP BALL'],
        detail: 'AUTO COACH detects your yard line, down & distance, and clock urgency to select the sharpest play. Use FLIP or AUDIBLE before snapping.'
      },
      {
        action: 'Offense Pro Play Designer (2/Qtr)',
        buttons: ['DESIGN (2/QTR)', 'FORMATION', 'MOTION / PA FAKE', 'DRAW ROUTE'],
        detail: 'Pick Formation, toggle Pre-Snap Motion or Play Action Fake, pick from 9 route presets, or drag directly on the turf to draw custom receiver paths.'
      },
      {
        action: 'Slingshot Aim & Quick Tap Pass',
        buttons: ['PULL BACK & RELEASE', 'WR1', 'WR2', 'TE'],
        detail: 'Pull back anywhere on the field with your finger to aim the dotted throw arc and release, or tap WR1 / WR2 / TE (or the receiver directly) for fast throws.'
      }
    ]
  },
  {
    id: 3,
    shortLabel: '3. Ball Carrier',
    title: 'Touch Thumbstick, Stiff Arm & Swipes',
    subtitle: 'Shred tacklers with agile jukes, stiff arms, athletic hurdles, and safe QB slides.',
    icon: <Sparkles className="w-5 h-5 text-emerald-400" />,
    accentColor: 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300',
    tip: 'Scrambling past the line of scrimmage turns DIVE into SLIDE — slide feet-first to protect your QB and draw flags on late hits!',
    controls: [
      {
        action: 'Steer & Sprint by Touch',
        buttons: ['THUMBSTICK', 'DRAG FIELD'],
        detail: 'Use the bottom-left touch stick or drag anywhere on the turf to cut through blocks and sprint away from pursuit.'
      },
      {
        action: 'Stiff Arm & Break Tackles',
        buttons: ['STIFF ARM', 'SWIPE BACK & FORTH'],
        detail: 'Tap STIFF ARM to shove off approaching defenders, or swipe your finger back and forth quickly when wrapped up to break free.'
      },
      {
        action: 'Juke, Hurdle & Slide / Dive',
        buttons: ['JUKE ▲ / ▼', 'HURDLE', 'SLIDE / DIVE'],
        detail: 'Swipe up/down or tap JUKE to make defenders miss, tap HURDLE to leap low tacklers, or tap SLIDE / DIVE to finish runs cleanly.'
      }
    ]
  },
  {
    id: 4,
    shortLabel: '4. Defense & Designer',
    title: 'Defense Play Designer, Picks & Sheds',
    subtitle: 'Call shells and blitzes, draw defensive assignments twice a quarter, and jump routes.',
    icon: <Shield className="w-5 h-5 text-sky-400" />,
    accentColor: 'border-sky-400/50 bg-sky-500/10 text-sky-300',
    tip: 'When the opponent throws a pass, sprint into the glowing sky-blue target ring and tap PICK / LEAP right as the football arrives.',
    controls: [
      {
        action: 'Defense Pro Play Designer (2/Qtr)',
        buttons: ['DESIGN (2/QTR)', 'SHELL / SHADE', 'QB SPY', 'DRAW BLITZ/ZONE'],
        detail: 'Set coverage shell (Cover 1/2/3/4/Zero), cushion or press, shade inside/outside, toggle QB Spy, or draw custom blitz lanes and zone drops right on turf.'
      },
      {
        action: 'Switch Defender & Ball-Hawk',
        buttons: ['SWITCH', 'TAP DEFENDER', 'PICK / LEAP'],
        detail: 'Tap any defender or press SWITCH to take control nearest the ball. Tap PICK / LEAP inside the blue pass circle to swat or intercept.'
      },
      {
        action: 'Shed Blockers & Hit-Stick',
        buttons: ['SHED', 'SWIPE BACK & FORTH', 'HIT-STICK'],
        detail: 'Swipe back and forth or tap SHED when blocked to disengage offensive linemen, and tap HIT-STICK for big tackles.'
      }
    ]
  },
  {
    id: 5,
    shortLabel: '5. Kicking, Clock & Playoffs',
    title: 'Dual-Stage FGs, Running Clock & Playoffs',
    subtitle: 'Nail two-step field goals, manage two-minute warnings, and fight through every playoff round.',
    icon: <Target className="w-5 h-5 text-rose-400" />,
    accentColor: 'border-rose-400/50 bg-rose-500/10 text-rose-300',
    tip: 'The clock keeps running between plays unless you run out of bounds, call a timeout, hit the Two-Minute Warning, punt, score, or commit a penalty.',
    controls: [
      {
        action: '2-Stage Field Goal Meter',
        buttons: ['1/2 LOCK AIM', '2/2 SET POWER'],
        detail: 'First tap locks your horizontal aim line against stadium wind; second tap locks kick power in the green sweet spot.'
      },
      {
        action: 'Running Clock & Challenges',
        buttons: ['LIVE / STOP CLOCK', 'CHALLENGE (2)', 'ACCEPT / DECLINE FLAG'],
        detail: 'Watch the scorebug clock badge (LIVE vs STOP), manage timeouts & 2-minute stops, and challenge tight spots pre-snap.'
      },
      {
        action: 'Playoffs Clinched & Full Postseason',
        buttons: ['YOUR PLAYOFF ROAD', 'PLAY EVERY ROUND'],
        detail: 'Making the postseason triggers PLAYOFFS CLINCHED! Play every single round—from Wild Card (#2–#7) or Divisional after #1 Bye—all the way to the title.'
      }
    ]
  },
  {
    id: 6,
    shortLabel: '6. Shop, Cap & Cards',
    title: 'Crazers Purchases, Salary Cap & Career Cards',
    subtitle: 'Spend Crazers anywhere while keeping cap compliance and tracking lifetime defensive & offensive stats.',
    icon: <ShoppingBag className="w-5 h-5 text-emerald-400" />,
    accentColor: 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300',
    tip: 'Tap any player card on your Roster or Draft Board to open full Season vs. Career stats — including Tackles, TFL, Sacks, INTs, and Forced Fumbles on defense.',
    controls: [
      {
        action: 'Cap-Safe Crazers Purchases',
        buttons: ['500 CRZ -> +$100M CAP', '300 CRZ -> 1ST RD PICK', 'FREE AGENCY'],
        detail: 'Expand your salary cap by $100M for 500 Crazers, buy up to 10 extra 1st-round picks/year for 300 Crazers, or sign players & coaches with Crazers inside cap space.'
      },
      {
        action: 'Full Player Cards (Offense & Defense)',
        buttons: ['TAP PLAYER CARD', 'SEASON VS CAREER'],
        detail: 'Click any player to compare current season totals against full career stats (GP, TKL, TFL, SCK, INT, FF, TD for defenders + passing/rushing/receiving).'
      },
      {
        action: 'Practice & Live Gear',
        buttons: ['PRACTICE', 'SLOT SHOP', 'SWAG GEAR'],
        detail: 'Earn Crazers in touch drills, permanently upgrade +1 stats, and equip visors, gloves, sleeves, and socks visible on-field.'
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
                  CRAZYFOOTBALL v2.0.0 MOBILE GUIDE
                </h2>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-pixel text-[9px] shrink-0">
                  {stepIdx + 1}/{GUIDE_STEPS.length}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 font-athletic truncate">
                Touch Controls, Play Designers, Dual-Stage FGs, Playoffs &amp; Franchise Walkthrough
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

        {/* Interactive Step Tabs */}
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

          {/* Visual Button & Gesture Cards */}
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
            <strong className="text-sky-300 uppercase font-athletic tracking-wider">Coach Tip:</strong>{' '}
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
