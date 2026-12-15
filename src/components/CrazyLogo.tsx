import React, { useId } from 'react';

interface CrazyLogoProps {
  size?: number;
  className?: string;
}

export const CrazyLogo: React.FC<CrazyLogoProps> = ({ size = 48, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const navyGrad = `cfNavy_${uid}`;
  const goldGrad = `cfGold_${uid}`;
  const steelGrad = `cfSteel_${uid}`;
  const crimsonGrad = `cfCrimson_${uid}`;
  const leatherGrad = `cfLeather_${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="CRAZYFOOTBALL Crest"
    >
      <defs>
        <linearGradient id={navyGrad} x1="12" y1="6" x2="68" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#172554" />
          <stop offset="52%" stopColor="#0B1328" />
          <stop offset="100%" stopColor="#040710" />
        </linearGradient>
        <linearGradient id={goldGrad} x1="10" y1="8" x2="70" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={steelGrad} x1="12" y1="8" x2="68" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id={crimsonGrad} x1="16" y1="36" x2="64" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id={leatherGrad} x1="22" y1="24" x2="58" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="42%" stopColor="#B45309" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
      </defs>

      {/* Outer Metallic Championship Shield Frame */}
      <path
        d="M40 4L69 13.5C69 13.5 72 19 72 24.5C72 47 58 64.5 40 75.5C22 64.5 8 47 8 24.5C8 19 11 13.5 11 13.5L40 4Z"
        fill={`url(#${steelGrad})`}
      />

      {/* Recessed Dark Navy Crest Field */}
      <path
        d="M40 8L65.5 16.5C65.8 18.8 67.5 21.8 67.5 25C67.5 45 55.2 60.8 40 70.6C24.8 60.8 12.5 45 12.5 25C12.5 21.8 14.2 18.8 14.5 16.5L40 8Z"
        fill={`url(#${navyGrad})`}
        stroke={`url(#${goldGrad})`}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Lower Crimson Varsity Chevron Band */}
      <path
        d="M15.5 40.5H64.5C61.2 52.8 52 62.6 40 69.2C28 62.6 18.8 52.8 15.5 40.5Z"
        fill={`url(#${crimsonGrad})`}
        fillOpacity="0.92"
      />
      <path d="M14.5 40.5H65.5" stroke={`url(#${goldGrad})`} strokeWidth="2.2" />

      {/* Top Championship Crown Stars */}
      <polygon points="40,12 41.3,15.5 45,15.5 42,17.7 43.1,21.2 40,19 36.9,21.2 38,17.7 35,15.5 38.7,15.5" fill="#FEF08A" />
      <polygon points="27,15.5 27.9,17.8 30.3,17.8 28.4,19.2 29.1,21.5 27,20.1 24.9,21.5 25.6,19.2 23.7,17.8 26.1,17.8" fill="#E2E8F0" />
      <polygon points="53,15.5 53.9,17.8 56.3,17.8 54.4,19.2 55.1,21.5 53,20.1 50.9,21.5 51.6,19.2 49.7,17.8 52.1,17.8" fill="#E2E8F0" />

      {/* Twin Gold Speed Wings Behind Football */}
      <path
        d="M16 33L29 29L25 36.5L14 37.5L16 33Z"
        fill={`url(#${goldGrad})`}
      />
      <path
        d="M64 33L51 29L55 36.5L66 37.5L64 33Z"
        fill={`url(#${goldGrad})`}
      />

      {/* Tilted Pro Gridiron Football */}
      <g transform="rotate(-24 40 39)">
        <ellipse
          cx="40"
          cy="39"
          rx="18.5"
          ry="11.2"
          fill={`url(#${leatherGrad})`}
          stroke="#FFFFFF"
          strokeWidth="2.2"
        />
        <path
          d="M27.5 32C34 29.5 46 29.5 52.5 32"
          stroke="#FDE68A"
          strokeWidth="1.4"
          strokeOpacity="0.65"
        />
        <path d="M26.5 32.5C28.8 36.6 28.8 41.4 26.5 45.5" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M53.5 32.5C51.2 36.6 51.2 41.4 53.5 45.5" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
        <line x1="32" y1="39" x2="48" y2="39" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
        <line x1="35" y1="35.6" x2="35" y2="42.4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        <line x1="40" y1="35.2" x2="40" y2="42.8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        <line x1="45" y1="35.6" x2="45" y2="42.4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Bold Varsity CF Monogram Plate */}
      <rect x="27.5" y="51.5" width="25" height="12.5" rx="3" fill="#090D16" stroke={`url(#${goldGrad})`} strokeWidth="1.6" />
      <text
        x="40"
        y="60.8"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="900"
        fontSize="9.5"
        letterSpacing="1.2"
      >
        CF
      </text>
    </svg>
  );
};
