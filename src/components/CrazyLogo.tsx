import React, { useId } from 'react';

interface CrazyLogoProps {
  size?: number;
  className?: string;
}

export const CrazyLogo: React.FC<CrazyLogoProps> = ({ size = 48, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const shieldGrad = `cfShield_${uid}`;
  const goldGrad = `cfGold_${uid}`;
  const turfGrad = `cfTurf_${uid}`;
  const ballGrad = `cfBall_${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="CRAZYFOOTBALL Crest"
    >
      <defs>
        <linearGradient id={shieldGrad} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="55%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
        <linearGradient id={goldGrad} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={turfGrad} x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#14532D" />
        </linearGradient>
        <linearGradient id={ballGrad} x1="18" y1="22" x2="46" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="55%" stopColor="#92400E" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
      </defs>

      {/* Bold Outer Crest Shield */}
      <path
        d="M32 3L57 11.5V31.5C57 46.5 45.5 56.2 32 61C18.5 56.2 7 46.5 7 31.5V11.5L32 3Z"
        fill={`url(#${shieldGrad})`}
        stroke={`url(#${goldGrad})`}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Inner Stadium Turf Field */}
      <path
        d="M32 8.5L51.5 15V31.2C51.5 43.2 42.4 51.2 32 55.2C21.6 51.2 12.5 43.2 12.5 31.2V15L32 8.5Z"
        fill={`url(#${turfGrad})`}
        stroke="#FBBF24"
        strokeWidth="1.2"
        strokeOpacity="0.65"
      />

      {/* Crisp Yardlines inside Crest */}
      <line x1="15" y1="22" x2="49" y2="22" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.4" />
      <line x1="14" y1="31" x2="50" y2="31" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1.6" />
      <line x1="16" y1="40" x2="48" y2="40" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.4" />

      {/* Speed Bolt Behind Football */}
      <path
        d="M36 10L24 30H33L27 52L43 29H34L36 10Z"
        fill="#FACC15"
        fillOpacity="0.92"
        stroke="#0F172A"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* Pro Leather Football */}
      <g transform="rotate(-24 32 32)">
        <ellipse
          cx="32"
          cy="32"
          rx="16.5"
          ry="10.2"
          fill={`url(#${ballGrad})`}
          stroke="#FEF3C7"
          strokeWidth="2"
        />
        {/* Highlight seam */}
        <path d="M21 25.8C26.5 23.4 37.5 23.4 43 25.8" stroke="#FCD34D" strokeWidth="1.2" strokeOpacity="0.65" />
        {/* End stripes */}
        <path d="M20.2 26.2C22.4 29.8 22.4 34.2 20.2 37.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M43.8 26.2C41.6 29.8 41.6 34.2 43.8 37.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        {/* Crisp Laces */}
        <line x1="25" y1="32" x2="39" y2="32" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="27.8" y1="28.8" x2="27.8" y2="35.2" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
        <line x1="32" y1="28.5" x2="32" y2="35.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
        <line x1="36.2" y1="28.8" x2="36.2" y2="35.2" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
      </g>

      {/* Crown Notch */}
      <circle cx="32" cy="8.5" r="2.1" fill="#FDE68A" stroke="#0F172A" strokeWidth="1" />
    </svg>
  );
};
