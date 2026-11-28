import React, { useId } from 'react';
import { PlayerPortrait as PortraitType, TeamColors } from '../types';

interface PlayerPortraitProps {
  portrait: PortraitType;
  jerseyNumber?: number;
  teamColors?: TeamColors;
  size?: number;
  className?: string;
}

const SKIN_PALETTES = [
  { base: '#f4c7a5', hi: '#ffe2c9', mid: '#e0a984', shadow: '#b97e59', lipUpper: '#c17a6b', lipLower: '#d99382' },
  { base: '#e2aa82', hi: '#f7c8a5', mid: '#ca8f66', shadow: '#9f6440', lipUpper: '#ac6758', lipLower: '#c47d6c' },
  { base: '#c4834b', hi: '#dca06b', mid: '#a86936', shadow: '#7f481f', lipUpper: '#8f4f42', lipLower: '#a56254' },
  { base: '#965b2d', hi: '#b47442', mid: '#7d471f', shadow: '#592e10', lipUpper: '#6b372c', lipLower: '#82473a' },
  { base: '#6b3d1e', hi: '#85512d', mid: '#542d13', shadow: '#381b09', lipUpper: '#4d271f', lipLower: '#61342a' },
  { base: '#f0baa0', hi: '#ffd9c7', mid: '#d89b80', shadow: '#ad7158', lipUpper: '#b96f66', lipLower: '#d1897d' }
];

const EYE_COLORS = ['#3b2a1e', '#4d3624', '#2c5243', '#2d5882', '#1f1c1a', '#594225'];

export const PlayerPortrait: React.FC<PlayerPortraitProps> = ({
  portrait,
  jerseyNumber,
  teamColors,
  size = 44,
  className = ''
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');

  const seed = Math.abs((jerseyNumber ?? 11) * 13 + portrait.skinTone * 7 + portrait.hairStyle * 5 + portrait.facialHair * 3);
  const toneIdx = Math.abs(portrait.skinTone) % SKIN_PALETTES.length;
  const palette = SKIN_PALETTES[toneIdx] || SKIN_PALETTES[1];
  const eyeColor = EYE_COLORS[(toneIdx + portrait.hairStyle + (seed % 3)) % EYE_COLORS.length];

  const jerseyColor = teamColors?.jersey || '#1e40af';
  const accentColor = teamColors?.accent || '#f59e0b';
  const primaryColor = teamColors?.primary || '#1e3a8a';
  const textColor = teamColors?.text || '#ffffff';

  const hasEyeBlack = ((jerseyNumber ?? 0) + portrait.facialHair) % 3 === 0;
  const jawAdjust = (seed % 3) - 1; // -1 slim, 0 balanced, +1 broad
  const browTilt = seed % 2 === 0 ? 0.6 : -0.4;
  const hairVariant = Math.abs(portrait.hairStyle) % 8;
  const facialVariant = Math.abs(portrait.facialHair) % 5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`rounded-xl border border-slate-700/90 bg-slate-950 shrink-0 overflow-hidden shadow-inner ${className}`}
      aria-label="Player portrait"
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#131c31" />
          <stop offset="65%" stopColor="#090e1a" />
          <stop offset="100%" stopColor="#04070e" />
        </linearGradient>

        <radialGradient id={`spot-${uid}`} cx="50%" cy="32%" r="55%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
          <stop offset="45%" stopColor={primaryColor} stopOpacity="0.32" />
          <stop offset="100%" stopColor={primaryColor} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`skin-${uid}`} cx="46%" cy="34%" r="60%">
          <stop offset="0%" stopColor={palette.hi} />
          <stop offset="48%" stopColor={palette.base} />
          <stop offset="85%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.shadow} />
        </radialGradient>

        <linearGradient id={`neck-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.shadow} />
          <stop offset="55%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.base} />
        </linearGradient>

        <linearGradient id={`hair-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={portrait.hairColor} />
          <stop offset="55%" stopColor={portrait.hairColor} />
          <stop offset="100%" stopColor="#090d16" stopOpacity="0.92" />
        </linearGradient>

        <linearGradient id={`jersey-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={jerseyColor} />
          <stop offset="100%" stopColor={primaryColor} />
        </linearGradient>
      </defs>

      {/* Broadcast Studio Backdrop */}
      <rect x="0" y="0" width="100" height="100" fill={`url(#bg-${uid})`} />
      <circle cx="50" cy="36" r="52" fill={`url(#spot-${uid})`} />

      {/* Back Hair Layer for longer/fuller styles */}
      {hairVariant === 3 && (
        <g fill={portrait.hairColor}>
          <circle cx="50" cy="34" r="26.5" />
          <circle cx="29" cy="30" r="9" />
          <circle cx="71" cy="30" r="9" />
          <circle cx="38" cy="14" r="9" />
          <circle cx="62" cy="14" r="9" />
          <circle cx="50" cy="12" r="10" />
        </g>
      )}
      {hairVariant === 4 && (
        <g fill={portrait.hairColor}>
          <rect x="23.5" y="34" width="6.5" height="39" rx="3.2" />
          <rect x="70" y="34" width="6.5" height="39" rx="3.2" />
          <rect x="26.5" y="42" width="5.5" height="33" rx="2.7" opacity="0.88" />
          <rect x="68" y="42" width="5.5" height="33" rx="2.7" opacity="0.88" />
          <line x1="26.5" y1="44" x2="26.5" y2="70" stroke="#ffffff" strokeWidth="0.6" opacity="0.16" />
          <line x1="73.2" y1="44" x2="73.2" y2="70" stroke="#ffffff" strokeWidth="0.6" opacity="0.16" />
        </g>
      )}
      {hairVariant === 5 && (
        <path
          d="M26,35 C23,49 24,62 28,69 L34,69 L34,35 Z M74,35 C77,49 76,62 72,69 L66,69 L66,35 Z"
          fill={portrait.hairColor}
        />
      )}

      {/* Athletic Trapezius, Shoulder Pads & Jersey */}
      <path
        d="M4,100 L8,81 C12,72 25,67 37,65.5 L63,65.5 C75,67 88,72 92,81 L96,100 Z"
        fill={`url(#jersey-${uid})`}
      />
      {/* Pad contour highlights */}
      <path d="M9,81 C14,73 25,68.5 36,67 L33,84 L10,87 Z" fill="#ffffff" opacity="0.09" />
      <path d="M91,81 C86,73 75,68.5 64,67 L67,84 L90,87 Z" fill="#000000" opacity="0.18" />
      <path d="M13,77 L23.5,72.5 L25.5,84.5 L15,87 Z" fill={accentColor} opacity="0.92" />
      <path d="M87,77 L76.5,72.5 L74.5,84.5 L85,87 Z" fill={accentColor} opacity="0.92" />

      {/* Jersey Collar V-Neck */}
      <path d="M34.5,66 L50,83.5 L65.5,66 L61,66 L50,77.5 L39,66 Z" fill={accentColor} />
      <path d="M38.5,66 L50,78 L61.5,66 Z" fill="#090d16" opacity="0.35" />

      {jerseyNumber !== undefined && (
        <text
          x="50"
          y="96"
          textAnchor="middle"
          fill={textColor}
          fontSize="13.5"
          fontWeight="900"
          fontFamily="'Chakra Petch', sans-serif"
          opacity="0.96"
        >
          {jerseyNumber % 100}
        </text>
      )}

      {/* Sculpted Neck with Sternocleidomastoid Shading */}
      <path d="M38.5,56 L37.5,71 C43,76 57,76 62.5,71 L61.5,56 Z" fill={`url(#neck-${uid})`} />
      {/* Under-chin Cast Shadow */}
      <path d="M39,58 Q50,67 61,58 L61,63.5 Q50,70 39,63.5 Z" fill={palette.shadow} opacity="0.68" />
      <path d="M44,62 L46,72 M56,62 L54,72" stroke={palette.shadow} strokeWidth="1" opacity="0.35" strokeLinecap="round" />

      {/* Ears with Outer Helix & Inner Concha */}
      <g>
        <ellipse cx={29.2 - jawAdjust * 0.4} cy="43" rx="3.5" ry="6.4" fill={palette.mid} />
        <ellipse cx={29.7 - jawAdjust * 0.4} cy="43" rx="2.1" ry="4.5" fill={palette.shadow} opacity="0.45" />
        <ellipse cx={70.8 + jawAdjust * 0.4} cy="43" rx="3.5" ry="6.4" fill={palette.mid} />
        <ellipse cx={70.3 + jawAdjust * 0.4} cy="43" rx="2.1" ry="4.5" fill={palette.shadow} opacity="0.45" />
      </g>

      {/* Cranium & Sculpted Jawline */}
      <path
        d={`M${30.5 - jawAdjust},34 C${30.5 - jawAdjust},18.5 39.5,14.5 50,14.5 C60.5,14.5 ${69.5 + jawAdjust},18.5 ${69.5 + jawAdjust},34 L${68.5 + jawAdjust},46.5 C${67.5 + jawAdjust},56 59.2,64.5 50,64.5 C40.8,64.5 ${32.5 - jawAdjust},56 ${31.5 - jawAdjust},46.5 Z`}
        fill={`url(#skin-${uid})`}
      />

      {/* Temple & Cheekbone Anatomical Contours */}
      <path
        d={`M${32.5 - jawAdjust},45 C${34 - jawAdjust},54.5 41.5,62 50,62 C58.5,62 ${66 + jawAdjust},54.5 ${67.5 + jawAdjust},45 C64,51.5 57.5,58 50,58 C42.5,58 36,51.5 ${32.5 - jawAdjust},45 Z`}
        fill={palette.shadow}
        opacity="0.28"
      />
      {/* Forehead & Cheek Highlights */}
      <ellipse cx="50" cy="26.5" rx="10" ry="4" fill={palette.hi} opacity="0.28" />
      <ellipse cx="37.5" cy="44.2" rx="4.2" ry="2.3" fill={palette.hi} opacity="0.26" />
      <ellipse cx="62.5" cy="44.2" rx="4.2" ry="2.3" fill={palette.hi} opacity="0.26" />

      {/* Under-eye Tear Trough & Cheek Contour */}
      <path d="M35.5,41.5 Q40,42.8 44,41.5" fill="none" stroke={palette.shadow} strokeWidth="0.9" opacity="0.38" />
      <path d="M56,41.5 Q60,42.8 64.5,41.5" fill="none" stroke={palette.shadow} strokeWidth="0.9" opacity="0.38" />

      {/* Pro Athletic Eye Black */}
      {hasEyeBlack && (
        <g fill="#090d16" opacity="0.78">
          <path d="M35,43 L43.5,42.2 L43,44.4 L34.5,44.8 Z" />
          <path d="M56.5,42.2 L65,43 L65.5,44.8 L57,44.4 Z" />
        </g>
      )}

      {/* Expressive Multi-Layer Eyes */}
      <g>
        {/* Upper Eyelid Creases */}
        <path d="M35,35.6 Q39.8,33.6 44.6,35.8" fill="none" stroke={palette.shadow} strokeWidth="0.85" opacity="0.55" />
        <path d="M55.4,35.8 Q60.2,33.6 65,35.6" fill="none" stroke={palette.shadow} strokeWidth="0.85" opacity="0.55" />

        {/* Left Eye */}
        <path d="M35.2,38.4 Q39.8,35.3 44.5,38.4 Q39.8,40.9 35.2,38.4 Z" fill="#f8fafc" />
        <circle cx="39.9" cy="38.3" r="2.25" fill={eyeColor} />
        <circle cx="39.9" cy="38.3" r="1.2" fill="#090d16" />
        <circle cx="40.6" cy="37.6" r="0.65" fill="#ffffff" />
        <circle cx="39.1" cy="38.9" r="0.3" fill="#ffffff" opacity="0.7" />
        <path d="M35,38.1 Q39.8,35 44.8,38.2" fill="none" stroke="#1b1512" strokeWidth="1.25" strokeLinecap="round" />

        {/* Right Eye */}
        <path d="M55.5,38.4 Q60.2,35.3 64.8,38.4 Q60.2,40.9 55.5,38.4 Z" fill="#f8fafc" />
        <circle cx="60.1" cy="38.3" r="2.25" fill={eyeColor} />
        <circle cx="60.1" cy="38.3" r="1.2" fill="#090d16" />
        <circle cx="60.8" cy="37.6" r="0.65" fill="#ffffff" />
        <circle cx="59.3" cy="38.9" r="0.3" fill="#ffffff" opacity="0.7" />
        <path d="M55.2,38.2 Q60.2,35 65,38.1" fill="none" stroke="#1b1512" strokeWidth="1.25" strokeLinecap="round" />
      </g>

      {/* Expressive Textured Eyebrows */}
      <path
        d={`M34.2,${33.5 + browTilt} Q39.6,31.2 45.2,33.4`}
        fill="none"
        stroke={portrait.hairColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d={`M54.8,33.4 Q60.4,31.2 65.8,${33.5 + browTilt}`}
        fill="none"
        stroke={portrait.hairColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Sculpted Nose (Bridge highlight + Tip + Nostril shadow) */}
      <path d="M50,36.5 L49.6,45.5" fill="none" stroke={palette.hi} strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />
      <path d="M48.5,38.5 L47.6,45.8 Q50,48 52.8,46" fill="none" stroke={palette.shadow} strokeWidth="1.45" strokeLinecap="round" />
      <path d="M46.3,46.2 Q47.8,47.6 49,47 M51,47 Q52.4,47.6 53.7,46.2" fill="none" stroke={palette.shadow} strokeWidth="1.35" strokeLinecap="round" />

      {/* Natural Lips (Philtrum, Upper Cupid's Bow, Lower Lip Volume) */}
      <path d="M48.5,48.5 L49,50.5 M51.5,48.5 L51,50.5" stroke={palette.shadow} strokeWidth="0.65" opacity="0.35" />
      <path d="M43.5,52.6 Q47,50.9 50,52 Q53,50.9 56.5,52.6 Q50,53.4 43.5,52.6 Z" fill={palette.lipUpper} />
      <path d="M44.5,52.9 Q50,56.2 55.5,52.9 Q50,54.4 44.5,52.9 Z" fill={palette.lipLower} />
      <path d="M43.5,52.6 Q50,54.2 56.5,52.6" fill="none" stroke="#361c17" strokeWidth="0.85" strokeLinecap="round" opacity="0.65" />

      {/* Realistic Facial Hair (0=clean, 1=stubble, 2=chevron mustache, 3=goatee, 4=full sculpted beard) */}
      {facialVariant === 1 && (
        <g opacity="0.32">
          <path
            d={`M${32.5 - jawAdjust},46 C${34 - jawAdjust},56 41.5,64.2 50,64.2 C58.5,64.2 ${66 + jawAdjust},56 ${67.5 + jawAdjust},46 L${65 + jawAdjust},47 C63,53.5 57.5,57.5 55,58 C53.5,55 46.5,55 45,58 C42.5,57.5 37,53.5 ${35 - jawAdjust},47 Z`}
            fill={portrait.hairColor}
          />
          <path d="M43.5,50.5 Q50,48.5 56.5,50.5 L55.5,51.6 Q50,50 44.5,51.6 Z" fill={portrait.hairColor} opacity="0.7" />
        </g>
      )}
      {facialVariant === 2 && (
        <path
          d="M41.5,51.2 Q46,47.5 50,49.2 Q54,47.5 58.5,51.2 Q54,52.2 50,51 Q46,52.2 41.5,51.2 Z"
          fill={portrait.hairColor}
        />
      )}
      {facialVariant === 3 && (
        <g fill={portrait.hairColor}>
          <path d="M42,51 Q46,47.8 50,49.4 Q54,47.8 58,51 Q53.5,51.9 50,50.9 Q46.5,51.9 42,51 Z" />
          <path d="M42.5,56.5 C44,63.2 56,63.2 57.5,56.5 L55.5,55.2 C53.5,58.5 46.5,58.5 44.5,55.2 Z" />
          <path d="M48.5,54.2 L51.5,54.2 L50.5,56.8 L49.5,56.8 Z" />
        </g>
      )}
      {facialVariant === 4 && (
        <g>
          <path
            d={`M${31 - jawAdjust},42.5 C${31 - jawAdjust},57.5 40,66 50,66 C60,66 ${69 + jawAdjust},57.5 ${69 + jawAdjust},42.5 L${66.5 + jawAdjust},44 C64.5,50.5 60,54 56.5,54.2 C54.5,48.5 45.5,48.5 43.5,54.2 C40,54 35.5,50.5 ${33.5 - jawAdjust},44 Z`}
            fill={portrait.hairColor}
          />
          <path d="M44,52.8 Q50,55.2 56,52.6 Q50,53.8 44,52.8 Z" fill={palette.lipLower} />
          <path d="M44,52.6 Q50,51.3 56,52.6" fill="none" stroke="#181210" strokeWidth="0.9" opacity="0.7" />
        </g>
      )}

      {/* Textured Hairstyles (0..7) */}
      {hairVariant === 0 && (
        <path
          d={`M${30.5 - jawAdjust},35 C${30 - jawAdjust},19 39,13.5 50,13.5 C61,13.5 ${70 + jawAdjust},19 ${69.5 + jawAdjust},35 C67.5,25.5 61,22 50,22 C39,22 32.5,25.5 ${30.5 - jawAdjust},35 Z`}
          fill={`url(#hair-${uid})`}
        />
      )}
      {hairVariant === 1 && (
        <g>
          <path
            d={`M${30 - jawAdjust},35.5 L${30 - jawAdjust},18.5 C${30 - jawAdjust},13.5 34.5,11 50,11 C65.5,11 ${70 + jawAdjust},13.5 ${70 + jawAdjust},18.5 L${70 + jawAdjust},35.5 C67.5,25.5 61.5,23 50,23 C38.5,23 32.5,25.5 ${30 - jawAdjust},35.5 Z`}
            fill={`url(#hair-${uid})`}
          />
          <path d="M34,15.5 L66,15.5" stroke="#ffffff" strokeWidth="1" opacity="0.14" strokeLinecap="round" />
        </g>
      )}
      {hairVariant === 2 && (
        <g>
          <path
            d={`M${29.5 - jawAdjust},36.5 C${28.5 - jawAdjust},19.5 37.5,12 51.5,12 C63.5,12 ${70.5 + jawAdjust},18.5 ${70 + jawAdjust},34.5 C66,25 59.5,23 52.5,23 C44.5,23 36.5,25 ${29.5 - jawAdjust},36.5 Z`}
            fill={`url(#hair-${uid})`}
          />
          <path d="M36,19.5 Q49,15.5 64,19.5" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.14" strokeLinecap="round" />
        </g>
      )}
      {hairVariant === 3 && (
        <g>
          <path
            d="M27,36 C25,18 35,9.5 50,9.5 C65,9.5 75,18 73,36 C68,26 60,22.5 50,22.5 C40,22.5 32,26 27,36 Z"
            fill={`url(#hair-${uid})`}
          />
          <circle cx="42" cy="16" r="3" fill="#ffffff" opacity="0.08" />
          <circle cx="56" cy="15" r="3.5" fill="#ffffff" opacity="0.08" />
        </g>
      )}
      {hairVariant === 4 && (
        <g>
          <path
            d={`M${29 - jawAdjust},36.5 C${29 - jawAdjust},19 38,13 50,13 C62,13 ${71 + jawAdjust},19 ${71 + jawAdjust},36.5 C67,26.5 60,23 50,23 C40,23 33,26.5 ${29 - jawAdjust},36.5 Z`}
            fill={`url(#hair-${uid})`}
          />
          <path d="M40,16 L38,24 M50,15 L50,23 M60,16 L62,24" stroke="#ffffff" strokeWidth="0.8" opacity="0.16" strokeLinecap="round" />
        </g>
      )}
      {hairVariant === 5 && (
        <g>
          <path
            d={`M${29.5 - jawAdjust},31.5 C${29.5 - jawAdjust},17 39,12 50,12 C61,12 ${70.5 + jawAdjust},17 ${70.5 + jawAdjust},31.5 Z`}
            fill={`url(#hair-${uid})`}
          />
          <path d={`M${29.2 - jawAdjust},26.5 Q50,24 ${70.8 + jawAdjust},26.5 L${70.8 + jawAdjust},31.8 Q50,29 ${29.2 - jawAdjust},31.8 Z`} fill={accentColor} />
          <path d={`M${32 - jawAdjust},28.5 Q50,26.3 ${68 + jawAdjust},28.5`} fill="none" stroke="#ffffff" strokeWidth="0.9" opacity="0.4" />
        </g>
      )}
      {hairVariant === 6 && (
        <ellipse cx="45" cy="19.5" rx="7.5" ry="2.2" fill={palette.hi} opacity="0.34" />
      )}
      {hairVariant === 7 && (
        <g>
          <path
            d={`M${30 - jawAdjust},35.5 C${29.5 - jawAdjust},18 39,11.5 50,11.5 C61,11.5 ${70.5 + jawAdjust},18 ${70 + jawAdjust},35.5 C66.5,24.5 60,20.5 50,20.5 C40,20.5 33.5,24.5 ${30 - jawAdjust},35.5 Z`}
            fill={`url(#hair-${uid})`}
          />
          <path d="M38,17 Q50,13.5 62,17" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.18" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
