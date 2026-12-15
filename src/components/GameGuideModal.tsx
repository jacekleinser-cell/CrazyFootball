import React, { useState } from 'react';
import { audio } from '../utils/audio';
import {
  X,
  BookOpen,
  Gamepad2,
  Shield,
  Target,
  Trophy,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  CheckCircle2,
  Hand,
  Keyboard,
  Smartphone,
  Play,
  Crown,
  Sparkles,
  Save,
  Sliders
} from 'lucide-react';

interface GameGuideModalProps {
  onClose: () => void;
}

type GuideTabId = 'FIRST_STEPS' | 'OFFENSE' | 'DEFENSE' | 'KICKING' | 'FRANCHISE_ONLINE';

interface ActionGuideRow {
  action: string;
  touchNoButtons: string;
  buttonsAndKeys: string[];
  whenToUse: string;
}

interface GuideTabConfig {
  id: GuideTabId;
  shortLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accentCard: string;
  visualTitle: string;
  visualCaption: string;
  rows: ActionGuideRow[];
  proTip: string;
}

const GUIDE_TABS: GuideTabConfig[] = [
  {
    id: 'FIRST_STEPS',
    shortLabel: '1. Start Here',
    badge: 'WHAT TO DO FIRST',
    title: 'Welcome to CRAZYFOOTBALL — Your First 60 Seconds',
    subtitle: 'Follow these 4 exact steps to launch your franchise, snap your first play, and start winning.',
    icon: <Play className="w-5 h-5 text-amber-400" />,
    accentCard: 'border-amber-400/50 bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-950',
    visualTitle: 'STEP-BY-STEP LAUNCH FLOW',
    visualCaption: 'Everything works right out of the box on iOS, Android & Desktop with clean touch controls.',
    rows: [
      {
        action: 'Step 1 · Pick a Save Slot (1–6)',
        touchNoButtons: 'Tap Continue Career or New Career, then pick any slot #1–#6.',
        buttonsAndKeys: ['CAREER SLOTS 1–6', 'QUICK MATCH', 'ONLINE MP'],
        whenToUse: 'First launch — each slot saves separate rosters, Crazers, settings & stats.'
      },
      {
        action: 'Step 2 · Call Your First Play',
        touchNoButtons: 'Tap PLAYBOOK or AUTO COACH on the top/bottom bar to pick Run, Pass, or Blitz.',
        buttonsAndKeys: ['AUTO COACH', 'PLAYBOOK', 'DESIGN'],
        whenToUse: 'Before every snap — open DESIGN to draw your own custom routes or blitz lanes!'
      },
      {
        action: 'Step 3 · Snap, Run or Pass Anywhere',
        touchNoButtons: 'Pass: Drag BACK on the turf & release to throw (swipe while aiming for an instant DOT pass!). Run: Tap SNAP for direct RB handoff — or pull BACK at snap to pass with your QB!',
        buttonsAndKeys: ['SNAP / TURF', 'PULL BACK = PASS', 'SPACEBAR'],
        whenToUse: 'Pure Touch + the clean ROLL OUT button work automatically with On-Screen Buttons OFF.'
      },
      {
        action: 'Step 4 · Pause, Settings & Controls',
        touchNoButtons: 'Tap PAUSE (top-right) to freeze all play & sound, adjust difficulty, or turn Action Buttons ON.',
        buttonsAndKeys: ['PAUSE', 'SETTINGS', 'ON-SCREEN BUTTONS'],
        whenToUse: 'Default controls keep only the ROLL OUT pocket button on-field for maximum turf visibility.'
      }
    ],
    proTip: 'New to mobile touch? Drag BACK anywhere on the turf to pull a slingshot pass arrow — release to throw, or swipe on screen while holding to fire a flat DOT pass!'
  },
  {
    id: 'OFFENSE',
    shortLabel: '2. Offense & Passing',
    badge: 'OFFENSE & PLAY DESIGNER',
    title: '11-on-11 NFL Formations, Passing, Running & Moves',
    subtitle: 'Full 11-man units on field: 5 OL, QB, RB, WRs, TE & FB lead blockers with authentic assignments.',
    icon: <Gamepad2 className="w-5 h-5 text-emerald-400" />,
    accentCard: 'border-emerald-400/50 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-950',
    visualTitle: 'OFFENSE FIELD GESTURE MAP',
    visualCaption: 'Drag Left = Aim Pass · Swipe While Aiming = Fast Dot · Tap ROLL OUT = Escape Pocket',
    rows: [
      {
        action: 'Slingshot Aim & Instant Dot Pass',
        touchNoButtons: 'Pull BACK (left) to aim your throw and release — or swipe while holding back to launch an instant flat BULLET DOT pass!',
        buttonsAndKeys: ['DRAG BACK -> RELEASE', 'SWIPE = BULLET DOT'],
        whenToUse: 'Thread tight windows before the safety closes or trigger a diving catch downfield.'
      },
      {
        action: 'Roll Out & Quick Target Throw',
        touchNoButtons: 'Tap ROLL OUT (always visible behind the line) to move your QB outside the pocket while receivers stay live — or tap any WR/TE directly to pass.',
        buttonsAndKeys: ['ROLL OUT', 'TAP WR / TE', 'KEYS 1 / 2 / 3 / 4'],
        whenToUse: 'Escape edge blitzers and throw on the run without taking a sack.'
      },
      {
        action: 'Run Handoffs or QB Pass Audible',
        touchNoButtons: 'On any Run play, tap SNAP or drag forward for an instant RB handoff — or pull BACK at the snap to keep it with the QB and pass!',
        buttonsAndKeys: ['TAP SNAP = RB RUN', 'PULL BACK = QB PASS', 'FB LEAD BLOCK'],
        whenToUse: 'Read the defensive box at the snap and punish stacked fronts.'
      },
      {
        action: 'Juke, Stiff Arm, Hurdle & Slide',
        touchNoButtons: 'Swipe UP/DOWN = Juke · Tap turf = Hurdle · Swipe FORWARD = Dive/Slide · Swipe Back & Forth = Break Tackle!',
        buttonsAndKeys: ['JUKE ▲▼', 'STIFF ARM', 'HURDLE', 'SLIDE / DIVE'],
        whenToUse: 'Use Stiff Arm near a solo corner, Juke in open space, and QB Slide to avoid fumbles!'
      },
      {
        action: 'Pro Play Designer',
        touchNoButtons: 'Tap DESIGN pre-snap, pick WR1/WR2/TE/WR3, and trace custom routes directly across the turf.',
        buttonsAndKeys: ['DESIGN', 'FORMATION', 'PA FAKE / MOTION'],
        whenToUse: 'Create custom beaters against Blitz or Cover 2/3/Nickel shells.'
      }
    ],
    proTip: 'When defenders wrap you up, swipe your finger rapidly back and forth to power through for a broken tackle!'
  },
  {
    id: 'DEFENSE',
    shortLabel: '3. Defense & Picks',
    badge: 'DEFENSE & BALL-HAWK',
    title: 'Switching Defenders, Shedding Blocks, Big Hits & Picks',
    subtitle: 'Shut down offenses by switching defenders, jumping routes, and shedding offensive linemen.',
    icon: <Shield className="w-5 h-5 text-sky-400" />,
    accentCard: 'border-sky-400/50 bg-gradient-to-br from-sky-500/15 via-slate-900 to-slate-950',
    visualTitle: 'DEFENSE TOUCH & SWITCH MAP',
    visualCaption: 'Tap Any Defender = Switch · Tap Pass Circle = Intercept/Swat · Swipe = Dive/Shed',
    rows: [
      {
        action: 'Switch Controlled Defender',
        touchNoButtons: 'Tap directly on any defender on the turf to take control immediately.',
        buttonsAndKeys: ['TAP DEFENDER', 'SWITCH', 'TAB / E'],
        whenToUse: 'Grab a faster DB when a pass goes deep or click nearest the ball carrier.'
      },
      {
        action: 'Steer & Sprint Coverage',
        touchNoButtons: 'Drag anywhere on the left steering side (or use virtual stick) toward the play.',
        buttonsAndKeys: ['DRAG TURF', 'WASD / ARROWS', 'SHIFT SPRINT'],
        whenToUse: 'Play underneath slant/post routes or contain the edge against fast RBs.'
      },
      {
        action: 'Intercept & Swat (Ball-Hawk)',
        touchNoButtons: 'When the ball is in the air, tap inside the blue pass circle to leap for a PICK or swat!',
        buttonsAndKeys: ['TAP IN FLIGHT', 'PICK / SWAT', 'SPACEBAR'],
        whenToUse: 'Timing your leap right as the football arrives triggers an interception.'
      },
      {
        action: 'Block Shed & Hit-Stick Tackle',
        touchNoButtons: 'When engaged with a blocker, swipe back & forth rapidly to shed. Tap/swipe toward carrier to tackle.',
        buttonsAndKeys: ['SHED', 'TACKLE / DIVE', 'SWIPE AT CARRIER'],
        whenToUse: 'Free up your pass rushers for sacks and force fumbles on big hit-sticks!'
      }
    ],
    proTip: 'Open Defense DESIGN pre-snap to draw custom blitz lanes straight at the QB or drop linebackers into custom zone pockets!'
  },
  {
    id: 'KICKING',
    shortLabel: '4. Kicking & Rules',
    badge: 'SPECIAL TEAMS & CLOCK',
    title: '2-Stage Field Goals, Punts, Challenges & Real Clock Rules',
    subtitle: 'Understand the 2-tap kick meter, wind drift, two-minute warnings, and coach challenges.',
    icon: <Target className="w-5 h-5 text-rose-400" />,
    accentCard: 'border-rose-400/50 bg-gradient-to-br from-rose-500/15 via-slate-900 to-slate-950',
    visualTitle: '2-STEP KICK METER GUIDE',
    visualCaption: 'Tap 1: Lock Horizontal Aim Against Wind · Tap 2: Lock Kick Power in the Green Sweet Spot',
    rows: [
      {
        action: 'Stage 1/2 — Lock Kick Aim',
        touchNoButtons: 'Watch the arrow sweep side-to-side, then tap anywhere on turf (or LOCK AIM) toward center posts.',
        buttonsAndKeys: ['TAP TURF', 'LOCK AIM', 'SPACEBAR'],
        whenToUse: 'Account for stadium wind direction shown at the top bar.'
      },
      {
        action: 'Stage 2/2 — Lock Kick Power',
        touchNoButtons: 'Wait for the meter bar to climb into the green target zone and tap again (or KICK!).',
        buttonsAndKeys: ['TAP TURF', 'KICK!', 'SPACEBAR'],
        whenToUse: 'Long 50+ yarders need max green power; extra points are forgiving.'
      },
      {
        action: 'Real Football Clock & Challenges',
        touchNoButtons: 'Clock runs after inbounds tackles! Stop it with Out of Bounds, Timeouts, Penalties, or Two-Minute Warning.',
        buttonsAndKeys: ['TIMEOUT (3)', 'CHALLENGE (2)', 'SPIKE / KNEEL'],
        whenToUse: 'Use Auto Coach late in the 4th quarter for Hurry-Up, Spike, or Victory Kneel.'
      },
      {
        action: 'Difficulty Scales Smartly',
        touchNoButtons: 'Adjust Rookie, Pro, All-Star, or Legend in Settings. Higher tiers tighten coverage and pass rush — never unreadable speed.',
        buttonsAndKeys: ['ROOKIE', 'PRO', 'ALL-STAR', 'LEGEND'],
        whenToUse: 'Start on Pro; climb to Legend when your squad OVR rises.'
      }
    ],
    proTip: 'Watch the LIVE / STOP indicator on the top scorebug — it tells you whether the game clock is running between plays!'
  },
  {
    id: 'FRANCHISE_ONLINE',
    shortLabel: '5. Franchise & Monthly #1',
    badge: 'CAREER, ONLINE & REWARDS',
    title: 'Dynasty Building, Online Multiplayer & Monthly Top 50 Charts',
    subtitle: 'Upgrade facilities, inspect rosters, talk in Lobby/Room voice & text chat, and chase #1 monthly!',
    icon: <Crown className="w-5 h-5 text-amber-400" />,
    accentCard: 'border-amber-400/50 bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-950',
    visualTitle: 'FRANCHISE TO CHAMPIONSHIP ROAD',
    visualCaption: 'Draft Rookies -> Play 17 Weeks -> Clinch Playoffs -> Win Super Bowl -> Top Monthly Charts!',
    rows: [
      {
        action: 'Crazers, Cap & Extra 1st Round Picks',
        touchNoButtons: 'Spend earned Crazers in Franchise Hub to expand salary cap (+$100M), sign FAs, or add 1st-round draft picks.',
        buttonsAndKeys: ['500 CRZ CAP BOOST', '300 CRZ 1ST RD PICK', 'SWAG GEAR'],
        whenToUse: 'Check Team Roster cards anytime to compare Season vs. full Career stats.'
      },
      {
        action: 'Online Multiplayer & Voice/Text Chat',
        touchNoButtons: 'Tap ONLINE MULTIPLAYER: Find Opponent (Quick Match), Host Public/Private Room, or inspect any roster before kickoff.',
        buttonsAndKeys: ['FIND OPPONENT', 'HOST ROOM', 'MIC / TEXT CHAT'],
        whenToUse: 'Works live across iOS, Android, and desktop browsers with Lobby Chat & Room Mic.'
      },
      {
        action: 'Top Your Charts (Monthly Top 50)',
        touchNoButtons: 'Open TOP YOUR CHARTS in Multiplayer to see the Top 50 coaches this month AND your exact personal rank!',
        buttonsAndKeys: ['TOP 50 CHARTS', 'YOUR RANK #X', 'ELO RATING'],
        whenToUse: 'Every ranked online match updates monthly ELO, W-L-T, and streaks.'
      },
      {
        action: '#1 Monthly Champion One-Time Code',
        touchNoButtons: 'Finish #1 at the end of a month to receive a unique one-time reward code inside Top Your Charts. Redeem it in Main Menu -> Enter Code!',
        buttonsAndKeys: ['MPTOP1-...', 'MAIN MENU -> CODE', '1-TIME UNLOCK'],
        whenToUse: 'Code unlocks Unlimited Everything on 1 save slot and self-expires after 1 redemption.'
      }
    ],
    proTip: 'Only the #1 finisher of a month sees and receives their secret one-time reward code right at the top of Top Your Charts!'
  }
];

function renderInteractiveFieldDiagram(tabId: GuideTabId) {
  if (tabId === 'FIRST_STEPS') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { num: '1', label: 'Pick Slot', desc: 'Save Slot 1–6 or Quick Match', icon: <Save className="w-4 h-4 text-amber-300" /> },
          { num: '2', label: 'Call Play', desc: 'Playbook, Auto Coach or Design', icon: <Sliders className="w-4 h-4 text-emerald-300" /> },
          { num: '3', label: 'Touch Field', desc: 'Drag back to pass · Tap RB on runs', icon: <Hand className="w-4 h-4 text-sky-300" /> },
          { num: '4', label: 'Top Charts', desc: 'Win Bowls & climb Monthly Top 50', icon: <Trophy className="w-4 h-4 text-amber-400" /> }
        ].map((step) => (
          <div key={step.num} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] flex items-center justify-center">
                {step.num}
              </span>
              {step.icon}
            </div>
            <div className="text-xs font-black font-athletic text-white mt-0.5">{step.label}</div>
            <div className="text-[10px] text-slate-400 leading-tight">{step.desc}</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="w-full rounded-xl bg-[#133d20] border-2 border-emerald-500/40 p-3 relative overflow-hidden">
      <svg viewBox="0 0 600 130" className="w-full h-24 sm:h-28 block" aria-hidden="true">
        {/* Field turf stripes & yard lines */}
        <rect x="0" y="0" width="600" height="130" rx="8" fill="#165a2b" />
        {[60, 140, 220, 300, 380, 460, 540].map((x) => (
          <line key={x} x1={x} y1="6" x2={x} y2="124" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
        ))}
        <line x1="220" y1="6" x2="220" y2="124" stroke="#60a5fa" strokeWidth="2.5" />
        <line x1="380" y1="6" x2="380" y2="124" stroke="#facc15" strokeWidth="2.5" strokeDasharray="6 4" />

        {tabId === 'OFFENSE' && (
          <>
            {/* QB */}
            <circle cx="170" cy="68" r="11" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <text x="170" y="72" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="900">QB</text>
            {/* Pull-back Slingshot Arrow */}
            <path d="M 152 68 L 86 68" stroke="#38bdf8" strokeWidth="3" strokeDasharray="4 3" />
            <circle cx="84" cy="68" r="8" fill="#38bdf8" opacity="0.35" stroke="#38bdf8" strokeWidth="2" />
            <text x="108" y="92" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontWeight="700">DRAG BACK</text>
            {/* Forward Pass Arc to WR */}
            <path d="M 182 62 Q 300 12 410 34" fill="none" stroke="#fde047" strokeWidth="2.5" strokeDasharray="5 4" />
            <circle cx="420" cy="34" r="11" fill="#22c55e" stroke="#fff" strokeWidth="2" />
            <text x="420" y="38" textAnchor="middle" fill="#0f172a" fontSize="8.5" fontWeight="900">WR1</text>
            <text x="420" y="57" textAnchor="middle" fill="#86efac" fontSize="8.5" fontWeight="700">TAP RECEIVER</text>
            {/* RB Arm */}
            <circle cx="145" cy="96" r="10" fill="#fb923c" stroke="#fff" strokeWidth="2" />
            <text x="145" y="100" textAnchor="middle" fill="#0f172a" fontSize="8.5" fontWeight="900">RB</text>
            <text x="145" y="118" textAnchor="middle" fill="#fed7aa" fontSize="8" fontWeight="700">TAP FIRST ON RUNS</text>
          </>
        )}

        {tabId === 'DEFENSE' && (
          <>
            {/* Ball target circle */}
            <circle cx="385" cy="52" r="24" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 3" />
            <text x="385" y="90" textAnchor="middle" fill="#7dd3fc" fontSize="8.5" fontWeight="700">TAP IN FLIGHT = PICK</text>
            {/* Defender Star */}
            <circle cx="355" cy="54" r="12" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
            <text x="355" y="58" textAnchor="middle" fill="#0f172a" fontSize="8.5" fontWeight="900">DB</text>
            <text x="275" y="42" textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="700">TAP ANY DEFENDER = SWITCH</text>
            {/* Blocker Shed */}
            <circle cx="230" cy="92" r="10" fill="#ef4444" stroke="#fff" strokeWidth="2" />
            <text x="230" y="96" textAnchor="middle" fill="#fff" fontSize="8.5" fontWeight="900">DL</text>
            <text x="230" y="115" textAnchor="middle" fill="#fca5a5" fontSize="8" fontWeight="700">SWIPE L↔R = SHED</text>
          </>
        )}

        {tabId === 'KICKING' && (
          <>
            {/* Goalpost */}
            <path d="M 520 26 L 520 74 M 520 74 L 560 74 M 560 26 L 560 74 M 540 74 L 540 112" stroke="#facc15" strokeWidth="4" fill="none" />
            {/* Aim & Power Bar */}
            <rect x="80" y="34" width="260" height="16" rx="8" fill="#0f172a" stroke="#475569" strokeWidth="2" />
            <rect x="180" y="36" width="60" height="12" rx="5" fill="#22c55e" />
            <line x1="210" y1="28" x2="210" y2="56" stroke="#facc15" strokeWidth="3" />
            <text x="210" y="74" textAnchor="middle" fill="#fde047" fontSize="9.5" fontWeight="800">TAP 1: LOCK AIM · TAP 2: GREEN POWER ZONE</text>
            <text x="210" y="96" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="700">WATCH TOP-BAR WIND MPH + CLOCK LIVE/STOP BADGE</text>
          </>
        )}

        {tabId === 'FRANCHISE_ONLINE' && (
          <>
            <rect x="40" y="20" width="145" height="86" rx="10" fill="rgba(15,23,42,0.88)" stroke="#f59e0b" strokeWidth="2" />
            <text x="112" y="54" textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="900">TOP 50 CHARTS</text>
            <text x="112" y="72" textAnchor="middle" fill="#e2e8f0" fontSize="8.5">Ranked Monthly ELO</text>
            <text x="112" y="88" textAnchor="middle" fill="#6ee7b7" fontSize="8.5">Shows Your Rank #X</text>

            <path d="M 195 64 L 245 64" stroke="#facc15" strokeWidth="2.5" />

            <rect x="255" y="20" width="145" height="86" rx="10" fill="rgba(15,23,42,0.88)" stroke="#10b981" strokeWidth="2" />
            <text x="327" y="54" textAnchor="middle" fill="#6ee7b7" fontSize="11" fontWeight="900">FINISH #1</text>
            <text x="327" y="72" textAnchor="middle" fill="#e2e8f0" fontSize="8.5">Unique MPTOP1 Code</text>
            <text x="327" y="88" textAnchor="middle" fill="#fde047" fontSize="8.5">Strict 1-Time Redeem</text>

            <path d="M 410 64 L 455 64" stroke="#facc15" strokeWidth="2.5" />

            <rect x="465" y="20" width="105" height="86" rx="10" fill="rgba(15,23,42,0.88)" stroke="#38bdf8" strokeWidth="2" />
            <text x="517" y="54" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontWeight="900">UNLOCKED</text>
            <text x="517" y="74" textAnchor="middle" fill="#e2e8f0" fontSize="8.5">Unlimited Crazers</text>
            <text x="517" y="89" textAnchor="middle" fill="#6ee7b7" fontSize="8.5">& Max Facilities</text>
          </>
        )}
      </svg>
    </div>
  );
}

export const GameGuideModal: React.FC<GameGuideModalProps> = ({ onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const tab = GUIDE_TABS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === GUIDE_TABS.length - 1;

  return (
    <div className="fixed inset-0 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 z-50">
      <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-xl font-black font-athletic text-white tracking-wide truncate">
                  CRAZYFOOTBALL HANDBOOK
                </h2>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-300 font-pixel text-[9px] shrink-0">
                  {stepIdx + 1}/{GUIDE_TABS.length}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 font-athletic truncate">
                What To Do First, Pure Touch Controls, Buttons &amp; Keys, Play Designer &amp; Monthly Top 50
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-athletic font-bold text-xs transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5 text-amber-400" />
              <span>Done / Play</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
              aria-label="Close guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Tab Stepper */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 bg-slate-950/70 border-b border-slate-800 overflow-x-auto">
          {GUIDE_TABS.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                audio.playClick();
                setStepIdx(idx);
              }}
              className={`min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold font-athletic whitespace-nowrap transition shrink-0 border cursor-pointer ${
                idx === stepIdx
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                  : idx < stepIdx
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/60'
                    : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-800'
              }`}
            >
              {idx < stepIdx && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              <span>{t.shortLabel}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Top Hero Header */}
          <div className={`rounded-2xl border p-4 ${tab.accentCard}`}>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-700 shrink-0">
                {tab.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-pixel text-amber-300 uppercase tracking-widest">
                  {tab.badge}
                </div>
                <h3 className="text-base sm:text-xl font-black font-athletic text-white tracking-wide mt-0.5">
                  {tab.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-200 mt-0.5 leading-snug">
                  {tab.subtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Visual Diagram */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-pixel text-slate-400 uppercase px-0.5">
              <span>{tab.visualTitle}</span>
              <span className="hidden sm:inline text-emerald-300">{tab.visualCaption}</span>
            </div>
            {renderInteractiveFieldDiagram(tab.id)}
          </div>

          {/* Action Cards showing Touch + Buttons/Keys side by side */}
          <div className="space-y-2.5">
            {tab.rows.map((row) => (
              <div
                key={row.action}
                className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black font-athletic text-sm sm:text-base text-white">
                    {row.action}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {row.buttonsAndKeys.map((b) => (
                      <span
                        key={b}
                        className="px-2 py-0.5 rounded-md bg-slate-800 border border-amber-400/50 text-amber-300 font-pixel text-[9px] tracking-wide"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="px-3 py-2 rounded-lg bg-slate-900/90 border border-sky-500/25 flex items-start gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[10px] font-bold text-sky-300 uppercase">Touch / On-Field</div>
                      <div className="text-slate-200 leading-snug">{row.touchNoButtons}</div>
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-lg bg-slate-900/90 border border-emerald-500/25 flex items-start gap-2">
                    <Keyboard className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[10px] font-bold text-emerald-300 uppercase">When To Use</div>
                      <div className="text-slate-300 leading-snug">{row.whenToUse}</div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pro Coach Tip */}
          <div className="bg-sky-950/40 border border-sky-400/40 rounded-xl p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-sky-100 leading-relaxed">
            <Sparkles className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            <div>
              <strong className="text-sky-300 uppercase font-athletic tracking-wider mr-1.5">Coach Tip:</strong>
              {tab.proTip}
            </div>
          </div>
        </div>

        {/* Footer Nav */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/95 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              if (!isFirst) setStepIdx((s) => s - 1);
            }}
            disabled={isFirst}
            className="min-h-[42px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-100 border border-slate-600 font-athletic font-bold text-xs sm:text-sm transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="hidden sm:flex items-center gap-1.5">
            {GUIDE_TABS.map((t, i) => (
              <button
                key={t.id}
                type="button"
                aria-label={`Page ${i + 1}`}
                onClick={() => {
                  audio.playClick();
                  setStepIdx(i);
                }}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  i === stepIdx ? 'w-6 bg-amber-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playSelect();
              if (isLast) onClose();
              else setStepIdx((s) => s + 1);
            }}
            className="min-h-[42px] flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-athletic font-black text-xs sm:text-sm shadow-lg transition cursor-pointer"
          >
            <span>{isLast ? 'Start Playing!' : 'Next Step'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
