import React from 'react';
import { PlayerPortrait as PortraitType, TeamColors } from '../types';

export interface PlayerPortraitProps {
  portrait?: PortraitType;
  jerseyNumber?: number;
  teamColors?: TeamColors;
  size?: number;
  className?: string;
  playerName?: string;
}

interface PixelFaceConfig {
  skinBase: string;
  skinShadow: string;
  skinHighlight: string;
  hairColor: string;
  hairShadow: string;
  hairHighlight: string;
  hairStyle: 'WAVY_PART' | 'HIGH_FADE' | 'CURLY_MOHAWK' | 'DREADS' | 'BRAIDS' | 'BUZZ' | 'LONG_CURLS' | 'SHAVED';
  facialHair: 'CLEAN' | 'STUBBLE' | 'GOATEE' | 'FULL_BEARD' | 'MUSTACHE_CHIN';
  facialColor?: string;
  eyeColor: string;
  eyeBlack: boolean;
  headband?: string;
  eyebrowStyle?: 'NORMAL' | 'FIERCE';
  jawWidth: 'NORMAL' | 'CHISELED' | 'HEAVY';
}

function normalizeName(name?: string): string {
  return (name || '').toLowerCase().replace(/[^a-z]/g, '');
}

function resolveStarPixelConfig(name?: string, jerseyNumber?: number, teamColors?: TeamColors): PixelFaceConfig | null {
  const norm = normalizeName(name);
  const num = jerseyNumber;

  // Josh Allen (Bills QB #17) - Fair skin, wavy parted brown hair, jawline stubble
  if (norm.includes('joshallen') || norm.includes('jallen') || (norm.includes('allen') && num === 17)) {
    return {
      skinBase: '#f6cbb3',
      skinShadow: '#dfa688',
      skinHighlight: '#ffe2d1',
      hairColor: '#533522',
      hairShadow: '#361e11',
      hairHighlight: '#744a30',
      hairStyle: 'WAVY_PART',
      facialHair: 'STUBBLE',
      facialColor: '#67432d',
      eyeColor: '#2563eb',
      eyeBlack: false,
      jawWidth: 'CHISELED'
    };
  }

  // Patrick Mahomes (Chiefs QB #15) - Caramel skin, iconic curly fade, red headband, goatee
  if (norm.includes('mahomes') || (norm.includes('patrick') && num === 15)) {
    return {
      skinBase: '#d29668',
      skinShadow: '#b07347',
      skinHighlight: '#e5ad82',
      hairColor: '#24140d',
      hairShadow: '#120804',
      hairHighlight: '#3d2518',
      hairStyle: 'CURLY_MOHAWK',
      facialHair: 'GOATEE',
      facialColor: '#170b06',
      eyeColor: '#451a03',
      eyeBlack: false,
      headband: '#dc2626',
      jawWidth: 'NORMAL'
    };
  }

  // Lamar Jackson (Ravens QB #8) - Deep brown skin, braids/locs, sharp goatee
  if (norm.includes('lamar') || (norm.includes('jackson') && num === 8)) {
    return {
      skinBase: '#694129',
      skinShadow: '#492a18',
      skinHighlight: '#825336',
      hairColor: '#160e0a',
      hairShadow: '#0a0604',
      hairHighlight: '#291c14',
      hairStyle: 'DREADS',
      facialHair: 'GOATEE',
      facialColor: '#0a0604',
      eyeColor: '#1c1917',
      eyeBlack: true,
      headband: '#7e22ce',
      jawWidth: 'CHISELED'
    };
  }

  // Matthew Stafford (Rams QB #9) - Fair skin, classic cropped brown hair, calm focused jaw
  if (norm.includes('stafford') || (norm.includes('matthew') && num === 9)) {
    return {
      skinBase: '#f7ccb2',
      skinShadow: '#dca082',
      skinHighlight: '#ffe1cf',
      hairColor: '#4d3627',
      hairShadow: '#301f15',
      hairHighlight: '#6d4c38',
      hairStyle: 'BUZZ',
      facialHair: 'STUBBLE',
      facialColor: '#5c4130',
      eyeColor: '#1e3a8a',
      eyeBlack: false,
      jawWidth: 'NORMAL'
    };
  }

  // Cooper Kupp (Rams WR #10) - Fair skin, dirty blonde/light brown flow, iconic full beard
  if (norm.includes('kupp') || (norm.includes('cooper') && num === 10)) {
    return {
      skinBase: '#f5cbaf',
      skinShadow: '#d89e7e',
      skinHighlight: '#fee2ce',
      hairColor: '#8a653d',
      hairShadow: '#694a28',
      hairHighlight: '#a87f52',
      hairStyle: 'WAVY_PART',
      facialHair: 'FULL_BEARD',
      facialColor: '#7d5934',
      eyeColor: '#1e40af',
      eyeBlack: false,
      jawWidth: 'CHISELED'
    };
  }

  // Puka Nacua (Rams WR #17) - Polynesian/olive tone, voluminous dark curls, headband, chin beard
  if (norm.includes('puka') || norm.includes('nacua')) {
    return {
      skinBase: '#c6946e',
      skinShadow: '#a67550',
      skinHighlight: '#deb08c',
      hairColor: '#1f140e',
      hairShadow: '#0d0704',
      hairHighlight: '#35241b',
      hairStyle: 'LONG_CURLS',
      facialHair: 'MUSTACHE_CHIN',
      facialColor: '#150c07',
      eyeColor: '#292524',
      eyeBlack: true,
      headband: '#fbbf24',
      jawWidth: 'NORMAL'
    };
  }

  // Aaron Donald (Rams DT #99) - Powerhouse dark skin, shaved/buzz cut, menacing goatee & eye black
  if (norm.includes('donald') || (norm.includes('aaron') && num === 99)) {
    return {
      skinBase: '#583925',
      skinShadow: '#3b2314',
      skinHighlight: '#744d33',
      hairColor: '#180e07',
      hairShadow: '#0c0603',
      hairHighlight: '#2a1a0f',
      hairStyle: 'SHAVED',
      facialHair: 'GOATEE',
      facialColor: '#0c0603',
      eyeColor: '#1c1917',
      eyeBlack: true,
      eyebrowStyle: 'FIERCE',
      jawWidth: 'HEAVY'
    };
  }

  // Travis Kelce (Chiefs TE #87) - Fair skin, high fade, signature full thick beard
  if (norm.includes('kelce') || (norm.includes('travis') && num === 87)) {
    return {
      skinBase: '#f6c8ac',
      skinShadow: '#dca084',
      skinHighlight: '#ffe1cf',
      hairColor: '#634734',
      hairShadow: '#422c1e',
      hairHighlight: '#805d45',
      hairStyle: 'HIGH_FADE',
      facialHair: 'FULL_BEARD',
      facialColor: '#533b2a',
      eyeColor: '#1e3a8a',
      eyeBlack: false,
      jawWidth: 'CHISELED'
    };
  }

  // Christian McCaffrey (49ers RB #23) - Fair skin, short brown hair, chiseled cheekbones, stubble
  if (norm.includes('mccaffrey') || norm.includes('cmc')) {
    return {
      skinBase: '#f7ceb5',
      skinShadow: '#dba487',
      skinHighlight: '#fee3d2',
      hairColor: '#563825',
      hairShadow: '#372113',
      hairHighlight: '#754f36',
      hairStyle: 'BUZZ',
      facialHair: 'STUBBLE',
      facialColor: '#6b4731',
      eyeColor: '#0284c7',
      eyeBlack: false,
      jawWidth: 'CHISELED'
    };
  }

  // Justin Jefferson (Vikings WR #18) - Warm brown skin, styled dreads, headband
  if (norm.includes('jefferson') || (norm.includes('justin') && num === 18)) {
    return {
      skinBase: '#71482e',
      skinShadow: '#50301d',
      skinHighlight: '#8f5d3d',
      hairColor: '#1f130b',
      hairShadow: '#0d0704',
      hairHighlight: '#d97706',
      hairStyle: 'DREADS',
      facialHair: 'GOATEE',
      facialColor: '#140c06',
      eyeColor: '#1c1917',
      eyeBlack: true,
      headband: '#7e22ce',
      jawWidth: 'NORMAL'
    };
  }

  // Derrick Henry (Ravens RB #22) - Dark skin, long braid/dread topknot, full chin beard
  if (norm.includes('henry') || (norm.includes('derrick') && num === 22)) {
    return {
      skinBase: '#523420',
      skinShadow: '#361f11',
      skinHighlight: '#6d462c',
      hairColor: '#140c06',
      hairShadow: '#090502',
      hairHighlight: '#25160d',
      hairStyle: 'BRAIDS',
      facialHair: 'FULL_BEARD',
      facialColor: '#0e0804',
      eyeColor: '#1c1917',
      eyeBlack: true,
      eyebrowStyle: 'FIERCE',
      jawWidth: 'HEAVY'
    };
  }

  // Jalen Hurts (Eagles QB #1) - Light-medium brown skin, pristine fade, goatee
  if (norm.includes('hurts') || (norm.includes('jalen') && num === 1)) {
    return {
      skinBase: '#b7835b',
      skinShadow: '#95643e',
      skinHighlight: '#cca07b',
      hairColor: '#19110a',
      hairShadow: '#0b0603',
      hairHighlight: '#2f2015',
      hairStyle: 'HIGH_FADE',
      facialHair: 'GOATEE',
      facialColor: '#120b06',
      eyeColor: '#292524',
      eyeBlack: false,
      jawWidth: 'CHISELED'
    };
  }

  // Joe Burrow (Bengals QB #9) - Fair skin, blonde swoop hair, clean face
  if (norm.includes('burrow') || (norm.includes('joe') && num === 9)) {
    return {
      skinBase: '#faebd7',
      skinShadow: '#dfbe9e',
      skinHighlight: '#fff8ef',
      hairColor: '#cb9e54',
      hairShadow: '#a67d36',
      hairHighlight: '#e7bf79',
      hairStyle: 'WAVY_PART',
      facialHair: 'CLEAN',
      eyeColor: '#0284c7',
      eyeBlack: false,
      jawWidth: 'CHISELED'
    };
  }

  // Tyreek Hill (Dolphins WR #10) - Dark skin, short fade, eye black
  if (norm.includes('tyreek') || (norm.includes('hill') && num === 10)) {
    return {
      skinBase: '#4a2f1c',
      skinShadow: '#301d0f',
      skinHighlight: '#634027',
      hairColor: '#120b05',
      hairShadow: '#070301',
      hairHighlight: '#22150b',
      hairStyle: 'BUZZ',
      facialHair: 'GOATEE',
      facialColor: '#0e0703',
      eyeColor: '#1c1917',
      eyeBlack: true,
      eyebrowStyle: 'FIERCE',
      jawWidth: 'NORMAL'
    };
  }

  return null;
}

function resolveProceduralPixelConfig(
  portrait?: PortraitType,
  jerseyNumber?: number,
  playerName?: string,
  teamColors?: TeamColors
): PixelFaceConfig {
  const seed = Math.abs(
    (jerseyNumber ?? 12) * 31 +
    (playerName || '').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) +
    (portrait?.skinTone ?? 1) * 17
  );

  const skinToneIndex = portrait?.skinTone !== undefined
    ? Math.abs(portrait.skinTone) % 6
    : seed % 6;

  const SKIN_PALETTES = [
    { base: '#f7cdb5', shadow: '#dea285', highlight: '#ffe3d4' }, // 0: Fair peach
    { base: '#e6af8c', shadow: '#c78964', highlight: '#f3c7a9' }, // 1: Olive / warm tan
    { base: '#c78e65', shadow: '#a76f47', highlight: '#dca984' }, // 2: Golden caramel
    { base: '#996342', shadow: '#784729', highlight: '#b17c59' }, // 3: Medium brown
    { base: '#684028', shadow: '#4a2916', highlight: '#845336' }, // 4: Deep espresso
    { base: '#482c1b', shadow: '#2f1b0e', highlight: '#623d26' }  // 5: Obsidian / rich dark
  ];
  const skin = SKIN_PALETTES[skinToneIndex];

  const HAIR_PALETTES = [
    { base: '#17110c', shadow: '#0b0704', highlight: '#291e16' }, // Jet black
    { base: '#3b2518', shadow: '#22140c', highlight: '#543724' }, // Dark brown
    { base: '#5c3d28', shadow: '#3c2415', highlight: '#795337' }, // Chestnut brown
    { base: '#88623b', shadow: '#634424', highlight: '#a67d51' }, // Dirty blonde
    { base: '#cb9e54', shadow: '#a67d36', highlight: '#e7bf79' }, // Golden blonde
    { base: '#6b321a', shadow: '#481f0d', highlight: '#8d4425' }  // Auburn red
  ];
  const hairColorIndex = skinToneIndex >= 3
    ? seed % 2
    : (seed % HAIR_PALETTES.length);
  const hairPalette = HAIR_PALETTES[hairColorIndex];

  const STYLES: PixelFaceConfig['hairStyle'][] = [
    'HIGH_FADE',
    'CURLY_MOHAWK',
    'DREADS',
    'BRAIDS',
    'WAVY_PART',
    'BUZZ',
    'LONG_CURLS',
    'SHAVED'
  ];
  const hairStyle = STYLES[(portrait?.hairStyle !== undefined ? portrait.hairStyle : seed) % STYLES.length];

  const BEARDS: PixelFaceConfig['facialHair'][] = [
    'CLEAN',
    'STUBBLE',
    'GOATEE',
    'FULL_BEARD',
    'MUSTACHE_CHIN'
  ];
  const facialHair = BEARDS[(portrait?.facialHair !== undefined ? portrait.facialHair : seed >> 2) % BEARDS.length];

  const eyeBlack = (seed % 10) < 4;
  const hasHeadband = (seed % 10) > 6;
  const headbandColor = hasHeadband
    ? ((seed % 2 === 0 ? teamColors?.accent : teamColors?.primary) || '#facc15')
    : undefined;

  const jawWidth: PixelFaceConfig['jawWidth'] = (seed % 3 === 0) ? 'CHISELED' : (seed % 3 === 1) ? 'NORMAL' : 'HEAVY';

  return {
    skinBase: skin.base,
    skinShadow: skin.shadow,
    skinHighlight: skin.highlight,
    hairColor: hairPalette.base,
    hairShadow: hairPalette.shadow,
    hairHighlight: hairPalette.highlight,
    hairStyle,
    facialHair,
    facialColor: hairPalette.base,
    eyeColor: skinToneIndex <= 1 ? (seed % 2 === 0 ? '#1e40af' : '#451a03') : '#1c1917',
    eyeBlack,
    headband: headbandColor,
    eyebrowStyle: (seed % 5 === 0) ? 'FIERCE' : 'NORMAL',
    jawWidth
  };
}

export const PlayerPortrait: React.FC<PlayerPortraitProps> = ({
  portrait,
  jerseyNumber,
  teamColors,
  size = 44,
  className = '',
  playerName
}) => {
  const config = resolveStarPixelConfig(playerName, jerseyNumber, teamColors) ||
    resolveProceduralPixelConfig(portrait, jerseyNumber, playerName, teamColors);

  const jerseyColor = teamColors?.jersey || teamColors?.primary || '#1e3a8a';
  const primaryColor = teamColors?.primary || '#0f172a';
  const accentColor = teamColors?.accent || '#f59e0b';
  const textColor = teamColors?.text || '#ffffff';
  const helmetColor = teamColors?.helmet || teamColors?.primary || '#1e40af';

  const numText = jerseyNumber !== undefined ? String(jerseyNumber % 100) : '';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-xl border border-slate-700/80 bg-slate-950 shrink-0 overflow-hidden shadow-inner select-none ${className}`}
      title={playerName ? `${playerName} #${numText}` : undefined}
    >
      {/* 32x32 SVG Pixel Grid with Crisp Pixel Art */}
      <svg
        viewBox="0 0 32 32"
        className="w-full h-full block"
        style={{ shapeRendering: 'crispEdges' }}
      >
        {/* Background Locker / Stadium Glow */}
        <rect x="0" y="0" width="32" height="32" fill="#080e18" />
        <rect x="2" y="2" width="28" height="28" fill="#0c1626" />
        <rect x="6" y="4" width="20" height="12" fill={accentColor} opacity="0.12" />

        {/* 1. Neck & Upper Chest */}
        <rect x="12" y="19" width="8" height="4" fill={config.skinBase} />
        <rect x="12" y="21" width="8" height="2" fill={config.skinShadow} />

        {/* 2. Head / Face Shape */}
        {/* Face Base */}
        <rect x="10" y="8" width="12" height="11" fill={config.skinBase} />
        {/* Jaw Tapering / Contours */}
        <rect x="11" y="18" width="10" height="2" fill={config.skinBase} />
        <rect x="12" y="19" width="8" height="1" fill={config.skinShadow} />

        {/* Cheekbone & Jaw Shadows */}
        <rect x="10" y="9" width="1" height="9" fill={config.skinShadow} />
        <rect x="21" y="9" width="1" height="9" fill={config.skinShadow} />
        <rect x="11" y="17" width="1" height="2" fill={config.skinShadow} />
        <rect x="20" y="17" width="1" height="2" fill={config.skinShadow} />

        {/* Forehead Highlight */}
        <rect x="12" y="8" width="8" height="2" fill={config.skinHighlight} opacity="0.65" />

        {/* 3. Ears */}
        <rect x="8" y="11" width="2" height="4" fill={config.skinBase} />
        <rect x="8" y="12" width="1" height="2" fill={config.skinShadow} />
        <rect x="22" y="11" width="2" height="4" fill={config.skinBase} />
        <rect x="23" y="12" width="1" height="2" fill={config.skinShadow} />

        {/* 4. Headband (if active) */}
        {config.headband && (
          <>
            <rect x="9" y="8" width="14" height="2" fill={config.headband} />
            <rect x="9" y="9" width="14" height="1" fill="#000000" opacity="0.2" />
          </>
        )}

        {/* 5. Hair (Base, Texture & Silhouette) */}
        {config.hairStyle === 'WAVY_PART' && (
          <>
            <rect x="9" y="4" width="14" height="4" fill={config.hairColor} />
            <rect x="8" y="6" width="3" height="4" fill={config.hairColor} />
            <rect x="21" y="6" width="3" height="4" fill={config.hairColor} />
            <rect x="10" y="7" width="4" height="2" fill={config.hairColor} />
            <rect x="11" y="4" width="8" height="1" fill={config.hairHighlight} />
            <rect x="9" y="5" width="2" height="2" fill={config.hairShadow} />
          </>
        )}

        {config.hairStyle === 'CURLY_MOHAWK' && (
          <>
            <rect x="11" y="3" width="10" height="5" fill={config.hairColor} />
            <rect x="12" y="2" width="8" height="2" fill={config.hairColor} />
            <rect x="13" y="1" width="6" height="2" fill={config.hairHighlight} />
            <rect x="9" y="7" width="2" height="3" fill={config.hairShadow} opacity="0.7" />
            <rect x="21" y="7" width="2" height="3" fill={config.hairShadow} opacity="0.7" />
          </>
        )}

        {config.hairStyle === 'HIGH_FADE' && (
          <>
            <rect x="10" y="4" width="12" height="4" fill={config.hairColor} />
            <rect x="11" y="3" width="10" height="2" fill={config.hairHighlight} />
            <rect x="9" y="7" width="2" height="3" fill={config.hairShadow} opacity="0.8" />
            <rect x="21" y="7" width="2" height="3" fill={config.hairShadow} opacity="0.8" />
          </>
        )}

        {config.hairStyle === 'DREADS' && (
          <>
            <rect x="9" y="4" width="14" height="4" fill={config.hairColor} />
            <rect x="7" y="6" width="3" height="7" fill={config.hairColor} />
            <rect x="22" y="6" width="3" height="7" fill={config.hairColor} />
            <rect x="10" y="6" width="2" height="3" fill={config.hairHighlight} />
            <rect x="14" y="6" width="2" height="2" fill={config.hairHighlight} />
            <rect x="20" y="6" width="2" height="3" fill={config.hairHighlight} />
            {/* Hanging loc tips */}
            <rect x="7" y="12" width="2" height="2" fill={config.hairHighlight} />
            <rect x="23" y="12" width="2" height="2" fill={config.hairHighlight} />
          </>
        )}

        {config.hairStyle === 'BRAIDS' && (
          <>
            <rect x="9" y="4" width="14" height="4" fill={config.hairColor} />
            <rect x="11" y="3" width="2" height="2" fill={config.hairShadow} />
            <rect x="15" y="3" width="2" height="2" fill={config.hairShadow} />
            <rect x="19" y="3" width="2" height="2" fill={config.hairShadow} />
            <rect x="8" y="7" width="2" height="6" fill={config.hairColor} />
            <rect x="22" y="7" width="2" height="6" fill={config.hairColor} />
          </>
        )}

        {config.hairStyle === 'LONG_CURLS' && (
          <>
            <rect x="9" y="4" width="14" height="4" fill={config.hairColor} />
            <rect x="7" y="6" width="3" height="10" fill={config.hairColor} />
            <rect x="22" y="6" width="3" height="10" fill={config.hairColor} />
            <rect x="6" y="10" width="2" height="5" fill={config.hairHighlight} />
            <rect x="24" y="10" width="2" height="5" fill={config.hairHighlight} />
          </>
        )}

        {config.hairStyle === 'BUZZ' && (
          <>
            <rect x="10" y="5" width="12" height="3" fill={config.hairColor} />
            <rect x="9" y="6" width="2" height="3" fill={config.hairShadow} />
            <rect x="21" y="6" width="2" height="3" fill={config.hairShadow} />
            <rect x="12" y="5" width="8" height="1" fill={config.hairHighlight} />
          </>
        )}

        {config.hairStyle === 'SHAVED' && (
          <>
            <rect x="10" y="6" width="12" height="2" fill={config.hairShadow} opacity="0.45" />
            <rect x="12" y="6" width="8" height="1" fill={config.skinHighlight} opacity="0.6" />
          </>
        )}

        {/* 6. Eyebrows */}
        <rect x="11" y="11" width="4" height="1" fill={config.hairColor} />
        <rect x="17" y="11" width="4" height="1" fill={config.hairColor} />
        {config.eyebrowStyle === 'FIERCE' && (
          <>
            <rect x="14" y="12" width="1" height="1" fill={config.hairColor} />
            <rect x="17" y="12" width="1" height="1" fill={config.hairColor} />
          </>
        )}

        {/* 7. Eyes */}
        {/* Eye Whites */}
        <rect x="12" y="12" width="3" height="2" fill="#ffffff" />
        <rect x="17" y="12" width="3" height="2" fill="#ffffff" />
        {/* Iris / Pupils */}
        <rect x="13" y="12" width="2" height="2" fill={config.eyeColor} />
        <rect x="18" y="12" width="2" height="2" fill={config.eyeColor} />
        {/* Catchlight */}
        <rect x="14" y="12" width="1" height="1" fill="#ffffff" />
        <rect x="19" y="12" width="1" height="1" fill="#ffffff" />

        {/* 8. Eye Black Strips (Athletic grease marks) */}
        {config.eyeBlack && (
          <>
            <rect x="11" y="14" width="4" height="1" fill="#000000" />
            <rect x="17" y="14" width="4" height="1" fill="#000000" />
          </>
        )}

        {/* 9. Nose Bridge & Nostrils */}
        <rect x="15" y="13" width="2" height="3" fill={config.skinShadow} />
        <rect x="14" y="15" width="4" height="1" fill={config.skinShadow} />
        <rect x="14" y="16" width="1" height="1" fill="#000000" opacity="0.28" />
        <rect x="17" y="16" width="1" height="1" fill="#000000" opacity="0.28" />

        {/* 10. Mouth & Lips */}
        <rect x="14" y="17" width="4" height="1" fill="#843d2c" />

        {/* 11. Facial Hair Layers */}
        {config.facialHair === 'STUBBLE' && (
          <g fill={config.facialColor || config.hairShadow} opacity="0.45">
            <rect x="12" y="16" width="2" height="1" />
            <rect x="18" y="16" width="2" height="1" />
            <rect x="11" y="17" width="1" height="2" />
            <rect x="20" y="17" width="1" height="2" />
            <rect x="13" y="18" width="6" height="1" />
          </g>
        )}

        {config.facialHair === 'GOATEE' && (
          <g fill={config.facialColor || config.hairColor}>
            <rect x="14" y="16" width="4" height="1" />
            <rect x="14" y="17" width="1" height="2" />
            <rect x="17" y="17" width="1" height="2" />
            <rect x="14" y="18" width="4" height="2" />
          </g>
        )}

        {config.facialHair === 'FULL_BEARD' && (
          <g fill={config.facialColor || config.hairColor}>
            <rect x="10" y="14" width="2" height="5" />
            <rect x="20" y="14" width="2" height="5" />
            <rect x="13" y="16" width="6" height="1" />
            <rect x="11" y="17" width="10" height="3" />
            <rect x="12" y="19" width="8" height="2" />
          </g>
        )}

        {config.facialHair === 'MUSTACHE_CHIN' && (
          <g fill={config.facialColor || config.hairColor}>
            <rect x="13" y="16" width="6" height="1" />
            <rect x="14" y="18" width="4" height="2" />
          </g>
        )}

        {/* 12. Team Jersey, Shoulder Pads & V-Neck Collar */}
        {/* Shoulder Pads Base */}
        <path
          d="M0,32 L2,24 L8,21 L13,20 L19,20 L24,21 L30,24 L32,32 Z"
          fill={jerseyColor}
        />
        {/* Shoulder Accent Stripes */}
        <polygon points="2,24 7,21 8,24 3,27" fill={accentColor} />
        <polygon points="30,24 25,21 24,24 29,27" fill={accentColor} />

        {/* V-Neck Collar */}
        <polygon points="12,21 16,26 20,21 18,21 16,24 14,21" fill={accentColor} />

        {/* Jersey Number on Chest */}
        {numText && (
          <text
            x="16"
            y="30"
            textAnchor="middle"
            fill={textColor}
            fontSize="5.5"
            fontWeight="900"
            fontFamily="'Chakra Petch', sans-serif"
            letterSpacing="-0.5"
          >
            {numText}
          </text>
        )}

        {/* Crisp Border Frame */}
        <rect x="0" y="0" width="32" height="32" fill="none" stroke="#1e293b" strokeWidth="1" />
      </svg>
    </div>
  );
};
