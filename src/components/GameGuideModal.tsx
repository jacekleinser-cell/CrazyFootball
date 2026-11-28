import React, { useState } from 'react';
import { audio } from '../utils/audio';
import {
  X,
  BookOpen,
  Gamepad2,
  ClipboardList,
  Trophy,
  Dumbbell,
  Zap,
  Shield,
  Users,
  Sparkles,
  CheckCircle2,
  Timer
} from 'lucide-react';

interface GameGuideModalProps {
  onClose: () => void;
}

type GuideTab = 'START' | 'CONTROLS' | 'TIMEOUTS' | 'FRANCHISE' | 'TRAINING';

const TABS: { id: GuideTab; label: string; icon: React.ReactNode }[] = [
  { id: 'START', label: 'Start & Slots', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'CONTROLS', label: 'Touch Controls', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
  { id: 'TIMEOUTS', label: 'Plays & Timeouts', icon: <ClipboardList className="w-3.5 h-3.5" /> },
  { id: 'FRANCHISE', label: 'Draft & Trades', icon: <Trophy className="w-3.5 h-3.5" /> },
  { id: 'TRAINING', label: 'Training & Shop', icon: <Dumbbell className="w-3.5 h-3.5" /> }
];

export const GameGuideModal: React.FC<GameGuideModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('START');

  return (
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 z-50">
      <div className="bg-slate-900 border border-slate-700/90 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black font-athletic text-white tracking-wide">
                CRAZYFOOTBALL HANDBOOK
              </h2>
              <p className="text-[11px] text-slate-400 font-athletic">
                Complete Guide to Touch Controls, Strategy &amp; Franchise Management
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 bg-slate-950/50 border-b border-slate-800 overflow-x-auto">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                audio.playClick();
                setActiveTab(tab.id);
              }}
              className={`min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold font-athletic whitespace-nowrap transition shrink-0 ${
                activeTab === tab.id
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs sm:text-sm text-slate-200 leading-relaxed">
          {activeTab === 'START' && (
            <div className="space-y-4">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  1. Independent Save Slots (Slots 1, 2 &amp; 3)
                </h3>
                <p className="text-slate-300">
                  Every save slot is a completely separate franchise universe. Slot 1, Slot 2, and Slot 3 each keep their own team, roster, draft picks, schedule, standings, coaching staff, practice XP, and Crazers wallet.
                </p>
                <ul className="space-y-1.5 text-slate-300 pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Switch between slots anytime from <strong>Save Slots</strong>, or export/import <strong>.json</strong> backup files straight from your device.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Careers auto-save after every play decision, trade, draft pick, and finished game.</span>
                  </li>
                </ul>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  2. Season Flow &amp; Pre-Game Setup
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                    <div className="font-bold text-white mb-1">Season-Start Draft</div>
                    <div className="text-xs text-slate-400">Every new career &amp; offseason opens with a 7-round draft before Week 1 kicks off.</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                    <div className="font-bold text-white mb-1">18-Week Regular Season</div>
                    <div className="text-xs text-slate-400">Play weekly matchups or simulate. Rivalry wins grant an extra +100 Crazers bonus.</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                    <div className="font-bold text-white mb-1">Playoffs &amp; Crazy Bowl</div>
                    <div className="text-xs text-slate-400">Top division &amp; wild-card seeds battle through 4 rounds for the Crazy Bowl ring.</div>
                  </div>
                </div>
                <p className="text-xs text-slate-400 pt-1">
                  Before every game, the <strong>Pre-Game Setup</strong> screen lets you choose Home/Away/Alternate uniforms, football style, gameplan, weather, and tap either team to scout their full roster.
                </p>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-1.5">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  3. Realistic In-Game Lock
                </h3>
                <p className="text-slate-300">
                  Once a season match kicks off, closing or exiting mid-game locks that matchup until you either <strong>Resume</strong> or <strong>Forfeit</strong> — no free restarts. Adjust CPU Defense, CPU Offense, and Parity odds anytime in <strong>Settings</strong>.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'CONTROLS' && (
            <div className="space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3.5 text-amber-200 text-xs font-semibold">
                CRAZYFOOTBALL uses 100% mobile touch &amp; drag gestures on the field — no clutter, no keyboard controls.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 font-black font-athletic text-amber-400 text-sm">
                    <Zap className="w-4 h-4" />
                    <span>OFFENSE · PASSING</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li><strong>Snap:</strong> Tap your play card or the Snap prompt on the field.</li>
                    <li><strong>Aim &amp; Throw:</strong> Touch anywhere and <strong>pull back</strong> (slingshot) to aim the dotted trajectory arc, then release to throw.</li>
                    <li><strong>Quick Throw:</strong> Tap near an open receiver after the snap to fire toward their stride.</li>
                    <li><strong>Throw Limit &amp; Realism:</strong> Your QB&apos;s Throw Power sets max range. Throwing off-balance or under blitz pressure adds realistic scatter; receivers can drop tough passes or get broken up by DBs.</li>
                    <li><strong>QB Scramble:</strong> Pull forward past the line of scrimmage or steer with the left thumb pad to tuck and run.</li>
                  </ul>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 font-black font-athletic text-emerald-400 text-sm">
                    <Sparkles className="w-4 h-4" />
                    <span>OFFENSE · BALL CARRIER</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li><strong>Auto-Run &amp; Steer:</strong> Runners automatically sprint forward downfield — drag up/down or use the thumb pad to weave through lanes.</li>
                    <li><strong>Juke Left / Right:</strong> Quick <strong>Swipe Up</strong> or <strong>Swipe Down</strong> across the turf to cut past tacklers.</li>
                    <li><strong>Dive Forward:</strong> <strong>Swipe Forward</strong> (right) for extra yards, first downs, or goal-line TDs.</li>
                    <li><strong>Hurdle / Stiff-Arm:</strong> Short <strong>Tap</strong> on the right side of the field when closing in on a defender.</li>
                  </ul>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 font-black font-athletic text-sky-400 text-sm">
                    <Shield className="w-4 h-4" />
                    <span>DEFENSE</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li><strong>Control Defender:</strong> Steer the highlighted defender with the left thumb pad; tap another defender to switch closest to the ball.</li>
                    <li><strong>Shed Blocks:</strong> Offensive linemen can engage and hold you — <strong>Swipe Up/Down</strong> to spin/shed off blocks.</li>
                    <li><strong>Diving Tackle:</strong> <strong>Swipe toward</strong> the ball carrier to lunge for a hit-stick stop or forced fumble.</li>
                    <li><strong>Pass Coverage:</strong> Stay in the throwing lane and tap when the ball arrives to swat or pick it off.</li>
                  </ul>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 font-black font-athletic text-rose-400 text-sm">
                    <Timer className="w-4 h-4" />
                    <span>SPECIAL TEAMS &amp; KICKING</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li><strong>Field Goals &amp; PATs:</strong> Choose Kick or Go For It on 4th down. Aim direction and tap at the sweet spot on the power arc to split the uprights.</li>
                    <li><strong>Punts &amp; Kickoffs:</strong> Tap to launch high-hangtime kicks; wind speed and weather visibly push the ball flight.</li>
                    <li><strong>2-Point Conversions:</strong> After any touchdown, go for 1-pt PAT or call an offensive play for 2 points.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'TIMEOUTS' && (
            <div className="space-y-4">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  Playbook, Audibles &amp; 68+ Formations
                </h3>
                <p className="text-slate-300">
                  Between snaps you get 4 tailored play calls spanning Inside/Outside Runs, Quick Slants, Screens, Play Action, Deep Posts, Four Verticals, RPOs, and Blitzes. Use your <strong>Audible</strong> charges pre-snap to switch the play if the defense shows heavy coverage or stacks the box.
                </p>
              </div>

              <div className="bg-slate-950 border border-amber-500/35 rounded-xl p-4 space-y-2.5">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  3 Standard Timeouts + 1 &ldquo;Play A Timeout&rdquo; Custom Route Designer
                </h3>
                <p className="text-slate-300">
                  Each half gives you <strong>3 Regular Timeouts</strong> to stop the game clock, plus <strong>1 special &ldquo;Play A Timeout&rdquo;</strong> per game:
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 pl-1">
                  <li>Open the in-game <strong>Pause</strong> menu while on offense and tap <strong>Play A Timeout</strong>.</li>
                  <li>Pick a receiver slot (<strong>[1] WR1</strong>, <strong>[2] WR2</strong>, or <strong>[3] TE/RB</strong>).</li>
                  <li>Draw their custom route path directly on the tactical turf board with your finger.</li>
                  <li>Tap <strong>Apply &amp; Snap</strong> — your receivers run the exact routes you drew!</li>
                </ol>
                <p className="text-[11px] text-slate-400">
                  Note: Custom route drawing respects the QB&apos;s maximum throw-range boundary so routes stay realistic and catchable.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'FRANCHISE' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 font-black font-athletic text-amber-400 text-sm">
                    <Users className="w-4 h-4" />
                    <span>22-MAN ROSTER, BENCH &amp; UPGRADES</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Manage up to <strong>22 players</strong> across Active Starters and your Bench. Newly drafted or signed players start on the bench until you promote or swap them into a starting slot.
                  </p>
                  <p className="text-xs text-slate-300">
                    Open <strong>Lineup &amp; Roster</strong> to upgrade individual attributes (Speed, Catching, Throw Power, Accuracy, Strength, Stamina, Tackling) directly using <strong>Crazers</strong>.
                  </p>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 font-black font-athletic text-emerald-400 text-sm">
                    <Trophy className="w-4 h-4" />
                    <span>REALISTIC CONTENDER / REBUILDER TRADES</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    The Trade Engine inspects each AI GM&apos;s live <strong>record and positional needs</strong>:
                  </p>
                  <ul className="space-y-1 text-xs text-slate-300">
                    <li><strong>Contenders</strong> chase win-now starters at needed positions and trade away draft picks.</li>
                    <li><strong>Rebuilders</strong> demand young prospects and high-value projected 7-round draft picks.</li>
                    <li><strong>Week 9 Trade Deadline:</strong> Player &amp; pick trades are open during Pre-Season &amp; Weeks 1–9, locking after Week 9.</li>
                    <li><strong>Cap &amp; Star Tax:</strong> Salaries count against your Salary Cap; 90+ OVR cornerstones require strong multi-asset packages.</li>
                  </ul>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-1.5">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  Draft, Free Agency, Coaching Staff &amp; Hall of Fame
                </h3>
                <p className="text-xs text-slate-300">
                  Scout prospects only if you want deeper insight, trade picks for Crazers or extra selections, hire real Head Coaches &amp; Coordinators for scheme boosts, and enshrine retired franchise icons into the Hall of Fame.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'TRAINING' && (
            <div className="space-y-4">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  Practice Academy &amp; Skill XP Progression
                </h3>
                  <p className="text-xs text-slate-300">
                    Open Practice Academy directly inside your loaded Franchise Save Slot to run Passing, Agility, Block-Shed/Tackle, and Kicking drills for that slot&apos;s roster:
                  </p>
                <ul className="space-y-1.5 text-xs text-slate-300 pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong>Position-Matched Drills:</strong> Training a QB in Passing or WR/RB in Agility earns full Skill XP toward their core attribute. Off-position drills focus on Stamina conditioning.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong>100 XP = Real +1 Attribute Upgrade:</strong> Filling a player&apos;s XP bar permanently boosts their attribute and OVR inside that save slot!</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong>Weekly Camp Rep Budget:</strong> Upgrading your <strong>Training Facility</strong> increases weekly camp reps (5 reps/wk at Lv.1 up to 9 reps/wk at Lv.5).</span>
                  </li>
                </ul>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-sm font-black font-athletic text-amber-400 uppercase tracking-wider">
                  Facilities, Medical Rehab &amp; Crazers Economy
                </h3>
                <p className="text-xs text-slate-300">
                  Invest Crazers into your <strong>Training Center</strong> (XP &amp; reps), <strong>Medical Rehab</strong> (faster injury recovery), and <strong>Stadium</strong> (fan approval &amp; home-field edge). Earn Crazers from wins, stats, Practice Drills, Rivalry trophies (+100 Crazers), and Crazy Bowl titles (+300 Crazers). Note: free-agent/roster Crazers purchases still count toward your team&apos;s Salary Cap!
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/90 flex items-center justify-end">
          <button
            onClick={() => {
              audio.playSelect();
              onClose();
            }}
            className="min-h-[42px] px-6 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm font-athletic tracking-wider transition shadow"
          >
            GOT IT — BACK TO FIELD
          </button>
        </div>
      </div>
    </div>
  );
};
