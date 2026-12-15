import { OffensivePlay } from '../types';

export const PLAYBOOK: OffensivePlay[] = [
  // === 1-16: CORE PRO PLAYBOOK ===
  {
    id: 'play-slant',
    name: 'Quick Slants',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Rapid inside cuts designed to beat pressure and hit receivers in stride.',
    routes: [
      { receiverIndex: 0, route: 'SLANT' },
      { receiverIndex: 1, route: 'SLANT' },
      { receiverIndex: 2, route: 'CURL' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-verts',
    name: 'Four Verticals',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Deep seam and sideline streaks challenging the secondary.',
    routes: [
      { receiverIndex: 0, route: 'STREAK' },
      { receiverIndex: 1, route: 'POST' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'STREAK' }
    ]
  },
  {
    id: 'play-out',
    name: 'Corner & Out',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Sideline boundary cuts engineered to move the chains.',
    routes: [
      { receiverIndex: 0, route: 'OUT' },
      { receiverIndex: 1, route: 'CORNER' },
      { receiverIndex: 2, route: 'OUT' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-hb-dive',
    name: 'HB Power Dive',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Hard-nosed inside rush straight through the A-gap.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-hb-sweep',
    name: 'HB Perimeter Sweep',
    type: 'RUN',
    formation: 'SINGLEBACK',
    description: 'Speed toss stretching the right defensive edge.',
    routes: [],
    isRunLeft: false
  },
  {
    id: 'play-pa-cross',
    name: 'Play Action Post',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Play-action draw opening huge lanes deep over the middle.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'IN' },
      { receiverIndex: 2, route: 'STREAK' },
      { receiverIndex: 3, route: 'CURL' }
    ]
  },
  {
    id: 'play-mesh',
    name: 'Mesh Crossers',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Shallow crossing picks paired with a reliable tight-end hitch.',
    routes: [
      { receiverIndex: 0, route: 'DRAG' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'HITCH' },
      { receiverIndex: 3, route: 'SEAM' }
    ]
  },
  {
    id: 'play-comeback',
    name: 'Deep Comeback',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Vertical stems breaking hard back toward the sidelines.',
    routes: [
      { receiverIndex: 0, route: 'COMEBACK' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'COMEBACK' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-wheel-seam',
    name: 'Wheel & Seam',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Sideline wheel burst paired with an inside seam stretch.',
    routes: [
      { receiverIndex: 0, route: 'WHEEL' },
      { receiverIndex: 1, route: 'OUT' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-curl-flats',
    name: 'Curl Flats',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'High-percentage curls to beat soft zone coverage.',
    routes: [
      { receiverIndex: 0, route: 'CURL' },
      { receiverIndex: 1, route: 'FLAT' },
      { receiverIndex: 2, route: 'CURL' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-hail-mary',
    name: 'Hail Mary Bomb',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'All receivers sprint straight into the endzone for a deep shot.',
    routes: [
      { receiverIndex: 0, route: 'FADE' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-texas-post',
    name: 'Texas & Posts',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Layered high-low posts and corners flooding deep zones.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'CORNER' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'IN' }
    ]
  },
  {
    id: 'play-hitch-go',
    name: 'Hitch & Go',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Quick stutter hitches with a deep middle post checkdown.',
    routes: [
      { receiverIndex: 0, route: 'HITCH' },
      { receiverIndex: 1, route: 'COMEBACK' },
      { receiverIndex: 2, route: 'POST' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-hb-counter',
    name: 'HB Counter Left',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Misdirection handoff hitting the left edge behind pulling blockers.',
    routes: [],
    isRunLeft: true
  },
  {
    id: 'play-hb-trap',
    name: 'HB Inside Trap',
    type: 'RUN',
    formation: 'SINGLEBACK',
    description: 'Quick downhill burst slicing right past aggressive pass rushers.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-qb-boot',
    name: 'QB Bootleg Roll',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'QB rolls out of the pocket with layered corner and crossing targets.',
    routes: [
      { receiverIndex: 0, route: 'CORNER' },
      { receiverIndex: 1, route: 'IN' },
      { receiverIndex: 2, route: 'WHEEL' },
      { receiverIndex: 3, route: 'FLAT' }
    ],
    isQbBootleg: true
  },

  // === 17-34: QUICK GAME, SCREENS & WEST COAST ===
  {
    id: 'play-stick',
    name: 'Y-Stick Concept',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Classic quick stick paired with a sideline flat and fade.',
    routes: [
      { receiverIndex: 0, route: 'FADE' },
      { receiverIndex: 1, route: 'FLAT' },
      { receiverIndex: 2, route: 'HITCH' },
      { receiverIndex: 3, route: 'SLANT' }
    ]
  },
  {
    id: 'play-smash-left',
    name: 'Smash Concept',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Short hitch pulls the corner down while the TE bends to the corner.',
    routes: [
      { receiverIndex: 0, route: 'HITCH' },
      { receiverIndex: 1, route: 'CURL' },
      { receiverIndex: 2, route: 'CORNER' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-smash-right',
    name: 'Spread Smash',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Bottom hitch freezes the flat defender under a deep corner.',
    routes: [
      { receiverIndex: 0, route: 'DIG' },
      { receiverIndex: 1, route: 'HITCH' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'CORNER' }
    ]
  },
  {
    id: 'play-flood-top',
    name: 'Flood Left',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Three-level flood stretching flat, out, and go lanes along the top sideline.',
    routes: [
      { receiverIndex: 0, route: 'FADE' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'OUT' },
      { receiverIndex: 3, route: 'CURL' }
    ]
  },
  {
    id: 'play-flood-bot',
    name: 'Sail Flood Right',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Clear-out streak, deep corner, and quick flat on the bottom hash.',
    routes: [
      { receiverIndex: 0, route: 'DRAG' },
      { receiverIndex: 1, route: 'CORNER' },
      { receiverIndex: 2, route: 'FLAT' },
      { receiverIndex: 3, route: 'IN' }
    ]
  },
  {
    id: 'play-drive',
    name: 'Shallow Drive',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'High-low dig and shallow drag attacking linebackers in space.',
    routes: [
      { receiverIndex: 0, route: 'DIG' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-levels',
    name: 'Levels Concept',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Stacked in-breaking routes at 5, 10, and 15 yards.',
    routes: [
      { receiverIndex: 0, route: 'IN' },
      { receiverIndex: 1, route: 'DIG' },
      { receiverIndex: 2, route: 'DRAG' },
      { receiverIndex: 3, route: 'HITCH' }
    ]
  },
  {
    id: 'play-dagger',
    name: 'Dagger Seam',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'TE clears the safety up the seam for a deep dig behind him.',
    routes: [
      { receiverIndex: 0, route: 'DIG' },
      { receiverIndex: 1, route: 'COMEBACK' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-spacing',
    name: 'Quick Spacing',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Horizontally spaced hitches and flats for instant 6-yard completions.',
    routes: [
      { receiverIndex: 0, route: 'HITCH' },
      { receiverIndex: 1, route: 'FLAT' },
      { receiverIndex: 2, route: 'CURL' },
      { receiverIndex: 3, route: 'SLANT' }
    ]
  },
  {
    id: 'play-snag',
    name: 'Triangle Snag',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Corner, spot snag, and flat triangle to shred Cover 3.',
    routes: [
      { receiverIndex: 0, route: 'CORNER' },
      { receiverIndex: 1, route: 'FLAT' },
      { receiverIndex: 2, route: 'HITCH' },
      { receiverIndex: 3, route: 'IN' }
    ]
  },
  {
    id: 'play-screen-wr',
    name: 'WR Tunnel Screen',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Quick perimeter screen set up behind downfield blockers.',
    routes: [
      { receiverIndex: 0, route: 'SCREEN' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'SLANT' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-screen-double',
    name: 'Twin Bubble Screen',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Dual quick screens to get playmakers the ball in space.',
    routes: [
      { receiverIndex: 0, route: 'SCREEN' },
      { receiverIndex: 1, route: 'SCREEN' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'SLANT' }
    ]
  },
  {
    id: 'play-double-drag',
    name: 'Double Drag Cross',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Crisscrossing underneath drags under a deep post safety beater.',
    routes: [
      { receiverIndex: 0, route: 'DRAG' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'POST' },
      { receiverIndex: 3, route: 'CURL' }
    ]
  },
  {
    id: 'play-slant-flat',
    name: 'Slant & Flat',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Timing slant inside paired with a quick flat outlet.',
    routes: [
      { receiverIndex: 0, route: 'SLANT' },
      { receiverIndex: 1, route: 'FLAT' },
      { receiverIndex: 2, route: 'IN' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-all-curls',
    name: 'All Curls Blitz Beater',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Every receiver breaks back to the QB to neutralize heavy blitzes.',
    routes: [
      { receiverIndex: 0, route: 'CURL' },
      { receiverIndex: 1, route: 'CURL' },
      { receiverIndex: 2, route: 'HITCH' },
      { receiverIndex: 3, route: 'CURL' }
    ]
  },
  {
    id: 'play-glance-post',
    name: 'RPO Glance Post',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Skinny post inside behind a quick flat decoy.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'OUT' },
      { receiverIndex: 2, route: 'FLAT' },
      { receiverIndex: 3, route: 'SEAM' }
    ]
  },
  {
    id: 'play-double-out',
    name: 'Speed Outs',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Sideline speed outs built for two-minute drills and clock stops.',
    routes: [
      { receiverIndex: 0, route: 'OUT' },
      { receiverIndex: 1, route: 'OUT' },
      { receiverIndex: 2, route: 'DIG' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-china',
    name: 'China In-Corner',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Short inside hitch under a deep corner to defeat Cover 2.',
    routes: [
      { receiverIndex: 0, route: 'IN' },
      { receiverIndex: 1, route: 'COMEBACK' },
      { receiverIndex: 2, route: 'CORNER' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },

  // === 35-52: PLAY ACTION, DEEP SHOTS & CREATIVE PASSES ===
  {
    id: 'play-yankee',
    name: 'PA Yankee Shot',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Max-protect play action post & deep over route for explosive gains.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'DIG' },
      { receiverIndex: 2, route: 'DRAG' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-pa-boot-left',
    name: 'PA Naked Boot',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Rollout play action with high-low corner and flat reads.',
    routes: [
      { receiverIndex: 0, route: 'CORNER' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'FLAT' },
      { receiverIndex: 3, route: 'OUT' }
    ],
    isQbBootleg: true
  },
  {
    id: 'play-pa-deep-wheel',
    name: 'PA Wheel Burner',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Sideline wheel release designed to roast biting safeties.',
    routes: [
      { receiverIndex: 0, route: 'WHEEL' },
      { receiverIndex: 1, route: 'POST' },
      { receiverIndex: 2, route: 'HITCH' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-pa-seam',
    name: 'PA TE Seam Pop',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Heavy run fake freezes linebackers so the TE splits the safeties.',
    routes: [
      { receiverIndex: 0, route: 'COMEBACK' },
      { receiverIndex: 1, route: 'IN' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-double-post',
    name: 'Double Post Attack',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Dual inside posts attacking the deep middle third.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'POST' },
      { receiverIndex: 2, route: 'FLAT' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-double-corner',
    name: 'Twin Corners',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Both outside weapons angle deep to the pylons.',
    routes: [
      { receiverIndex: 0, route: 'CORNER' },
      { receiverIndex: 1, route: 'CORNER' },
      { receiverIndex: 2, route: 'DRAG' },
      { receiverIndex: 3, route: 'SEAM' }
    ]
  },
  {
    id: 'play-redzone-fade',
    name: 'Goal Line Fade',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'High-arc back-shoulder fades to the endzone corners.',
    routes: [
      { receiverIndex: 0, route: 'FADE' },
      { receiverIndex: 1, route: 'FADE' },
      { receiverIndex: 2, route: 'SLANT' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-double-wheel',
    name: 'Twin Wheels',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Dual sideline wheel sprints challenging flat defenders vertically.',
    routes: [
      { receiverIndex: 0, route: 'WHEEL' },
      { receiverIndex: 1, route: 'WHEEL' },
      { receiverIndex: 2, route: 'DIG' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-scissor',
    name: 'Scissors Switch',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Post and corner cross paths deep downfield to confuse man coverage.',
    routes: [
      { receiverIndex: 0, route: 'CORNER' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'POST' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-sluggo',
    name: 'Slant & Go',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Double-move slant stem breaking vertical up the seam.',
    routes: [
      { receiverIndex: 0, route: 'SEAM' },
      { receiverIndex: 1, route: 'SLANT' },
      { receiverIndex: 2, route: 'OUT' },
      { receiverIndex: 3, route: 'DRAG' }
    ]
  },
  {
    id: 'play-all-in',
    name: 'Deep Dig Drive',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Deep 15-yard digs crossing the hash marks against Cover 4.',
    routes: [
      { receiverIndex: 0, route: 'DIG' },
      { receiverIndex: 1, route: 'DIG' },
      { receiverIndex: 2, route: 'HITCH' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-air-raid-95',
    name: 'Air Raid 95 Y-Cross',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Classic Air Raid boundary go paired with deep crossers.',
    routes: [
      { receiverIndex: 0, route: 'FADE' },
      { receiverIndex: 1, route: 'IN' },
      { receiverIndex: 2, route: 'DIG' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-air-raid-6',
    name: 'Air Raid 6 Four-Verts',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Outside fades with twin inside seam threats.',
    routes: [
      { receiverIndex: 0, route: 'FADE' },
      { receiverIndex: 1, route: 'FADE' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-pa-comeback',
    name: 'PA Sideline Curl',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Deep comebacks outside with a TE checkdown drag.',
    routes: [
      { receiverIndex: 0, route: 'COMEBACK' },
      { receiverIndex: 1, route: 'COMEBACK' },
      { receiverIndex: 2, route: 'DRAG' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-qb-roll-screen',
    name: 'Bootleg Screen',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Rollout pass option with quick screen and deep corner.',
    routes: [
      { receiverIndex: 0, route: 'CORNER' },
      { receiverIndex: 1, route: 'SCREEN' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'OUT' }
    ],
    isQbBootleg: true
  },
  {
    id: 'play-pa-waggle',
    name: 'PA Waggle Roll',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Classic bootleg waggle flooding the sideline with three targets.',
    routes: [
      { receiverIndex: 0, route: 'OUT' },
      { receiverIndex: 1, route: 'DIG' },
      { receiverIndex: 2, route: 'CORNER' },
      { receiverIndex: 3, route: 'FLAT' }
    ],
    isQbBootleg: true
  },
  {
    id: 'play-hank',
    name: 'Hank Spot Curl',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Dual outside curls sandwiching a middle spot curl.',
    routes: [
      { receiverIndex: 0, route: 'CURL' },
      { receiverIndex: 1, route: 'CURL' },
      { receiverIndex: 2, route: 'FLAT' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-bench',
    name: 'Double Bench Outs',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Sharp 10-yard outs paired with a clearing middle streak.',
    routes: [
      { receiverIndex: 0, route: 'OUT' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'OUT' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },

  // === 53-68: EXPANDED RUN PLAYBOOK ===
  {
    id: 'play-inside-zone',
    name: 'HB Inside Zone',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Patient zone read up the gut looking for cutback lanes.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-outside-zone-r',
    name: 'HB Outside Zone Right',
    type: 'RUN',
    formation: 'SINGLEBACK',
    description: 'Stretch run attacking the right tackle flank.',
    routes: [],
    isRunLeft: false
  },
  {
    id: 'play-outside-zone-l',
    name: 'HB Outside Zone Left',
    type: 'RUN',
    formation: 'SINGLEBACK',
    description: 'Stretch run forcing linebackers to chase toward the top sideline.',
    routes: [],
    isRunLeft: true
  },
  {
    id: 'play-i-toss-r',
    name: 'I-Form Pitch Right',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Quick pitch outside behind lead-blocking tight end and tackle.',
    routes: [],
    isRunLeft: false
  },
  {
    id: 'play-i-toss-l',
    name: 'I-Form Toss Left',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Edge-sealing toss to the top boundary.',
    routes: [],
    isRunLeft: true
  },
  {
    id: 'play-hb-draw',
    name: 'Shotgun HB Draw',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Pass set lures pass rushers upfield before the RB explodes through.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-hb-stretch',
    name: 'Weak Side Stretch',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Downhill stretch probing the weak-side C-gap.',
    routes: [],
    isRunLeft: true
  },
  {
    id: 'play-hb-power-r',
    name: 'Strong Power Right',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Downhill power rush behind a wall of heavy blockers.',
    routes: [],
    isRunLeft: false
  },
  {
    id: 'play-hb-iso',
    name: 'HB Lead Iso',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Old-school isolation blast straight between the guard and center.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-hb-cutback',
    name: 'Shotgun Counter Right',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Backside counter hitting the bottom seam.',
    routes: [],
    isRunLeft: false
  },
  {
    id: 'play-hb-buck-sweep',
    name: 'Buck Sweep Left',
    type: 'RUN',
    formation: 'SINGLEBACK',
    description: 'Classic wing sweep racing around the left edge.',
    routes: [],
    isRunLeft: true
  },
  {
    id: 'play-hb-slam',
    name: 'Goal Line Slam',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'Low pad-level short-yardage plunge for tough inches.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-hb-delay',
    name: 'Delayed Halfback Draw',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Beats aggressive blitzes with a delayed interior burst.',
    routes: [],
    isRunInside: true
  },
  {
    id: 'play-qb-draw',
    name: 'QB Spread Draw',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Receivers clear the box vertically so the QB keeps it up the middle.',
    routes: [
      { receiverIndex: 0, route: 'STREAK' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'CORNER' },
      { receiverIndex: 3, route: 'SEAM' }
    ],
    isQbBootleg: true,
    isRunInside: true
  },
  {
    id: 'play-qb-sweep',
    name: 'QB Keep Roll Right',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Designed QB perimeter keeper around the bottom edge.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'FADE' },
      { receiverIndex: 2, route: 'DRAG' },
      { receiverIndex: 3, route: 'CURL' }
    ],
    isQbBootleg: true,
    isRunLeft: false
  },
  {
    id: 'play-qb-sneak',
    name: 'QB Wedge Sneak',
    type: 'RUN',
    formation: 'I_FORMATION',
    description: 'QB surges behind the center for 1st-down or goal-line yardage.',
    routes: [],
    isQbBootleg: false,
    isRunInside: true
  },

  // === 69+: SIGNATURE & ELITE SPECIALTY PLAYS ===
  {
    id: 'play-hail-mary-pure',
    name: 'Hail Mary',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Classic all-out deep heave straight into the endzone.',
    routes: [
      { receiverIndex: 0, route: 'STREAK' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'FADE' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-four-stream',
    name: 'Four Stream',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Four vertical streams splitting every coverage lane deep.',
    routes: [
      { receiverIndex: 0, route: 'SEAM' },
      { receiverIndex: 1, route: 'STREAK' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-texas-angle',
    name: 'Texas Angle',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Sharp outside stem breaking violently inside upfield on a Texas angle.',
    routes: [
      { receiverIndex: 0, route: 'TEXAS' },
      { receiverIndex: 1, route: 'POST' },
      { receiverIndex: 2, route: 'DRAG' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-twin-texas',
    name: 'Twin Texas Drive',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Dual Texas angle cuts carving underneath deep safeties.',
    routes: [
      { receiverIndex: 0, route: 'TEXAS' },
      { receiverIndex: 1, route: 'TEXAS' },
      { receiverIndex: 2, route: 'CORNER' },
      { receiverIndex: 3, route: 'SEAM' }
    ]
  },
  {
    id: 'play-philly-special',
    name: 'Philly Special',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Trick reverse pass leaving the tight end wide open in the flat.',
    routes: [
      { receiverIndex: 0, route: 'SLANT' },
      { receiverIndex: 1, route: 'WHEEL' },
      { receiverIndex: 2, route: 'CORNER' },
      { receiverIndex: 3, route: 'POST' }
    ],
    isQbBootleg: true
  },
  {
    id: 'play-flea-flicker',
    name: 'Flea Flicker Bomb',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Pitchback trick play pulling the secondary up before bombing deep.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'FADE' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'CORNER' }
    ]
  },
  {
    id: 'play-spider-2-y',
    name: 'Spider 2 Y Banana',
    type: 'PASS',
    formation: 'I_FORMATION',
    description: 'Classic West Coast Y-corner and flat leak off play-action.',
    routes: [
      { receiverIndex: 0, route: 'POST' },
      { receiverIndex: 1, route: 'DRAG' },
      { receiverIndex: 2, route: 'FLAT' },
      { receiverIndex: 3, route: 'OUT' }
    ]
  },
  {
    id: 'play-double-sluggo',
    name: 'Double Sluggo Deep',
    type: 'PASS',
    formation: 'SINGLEBACK',
    description: 'Double slant-and-go vertical shots burning press corners.',
    routes: [
      { receiverIndex: 0, route: 'SEAM' },
      { receiverIndex: 1, route: 'WHEEL' },
      { receiverIndex: 2, route: 'POST' },
      { receiverIndex: 3, route: 'FLAT' }
    ]
  },
  {
    id: 'play-mesh-rail',
    name: 'Mesh Rail',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'Underneath mesh drags with a sideline rail wheel shot.',
    routes: [
      { receiverIndex: 0, route: 'DRAG' },
      { receiverIndex: 1, route: 'WHEEL' },
      { receiverIndex: 2, route: 'TEXAS' },
      { receiverIndex: 3, route: 'POST' }
    ]
  },
  {
    id: 'play-jet-sweep-r',
    name: 'Jet Sweep Right',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'High-speed perimeter jet motion bursting around the right edge.',
    routes: [],
    isRunLeft: false
  },
  {
    id: 'play-jet-sweep-l',
    name: 'Jet Sweep Left',
    type: 'RUN',
    formation: 'SHOTGUN',
    description: 'Explosive top-sideline jet sweep turning the corner.',
    routes: [],
    isRunLeft: true
  },
  {
    id: 'play-crazy-miracle',
    name: 'Crazy Miracle (Always Works)',
    type: 'PASS',
    formation: 'SHOTGUN',
    description: 'UNSTOPPABLE MIRACLE: Iron-wall protection, turbo separation, and guaranteed catch!',
    routes: [
      { receiverIndex: 0, route: 'TEXAS' },
      { receiverIndex: 1, route: 'POST' },
      { receiverIndex: 2, route: 'SEAM' },
      { receiverIndex: 3, route: 'CORNER' }
    ],
    isAlwaysWorks: true
  }
];
