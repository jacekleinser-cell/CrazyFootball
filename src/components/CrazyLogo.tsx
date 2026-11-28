import React from 'react';

interface CrazyLogoProps {
  size?: number;
  className?: string;
}

export const CrazyLogo: React.FC<CrazyLogoProps> = ({ size = 48, className = '' }) => {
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
      {/* Shield Outer Bevel */}
      <path
        d="M32 4L56 12V31C56 46 45 55.5 32 60C19 55.5 8 46 8 31V12L32 4Z"
        fill="#0F172A"
        stroke="#F59E0B"
        strokeWidth="3"
      />
      {/* Inner Gold Trim */}
      <path
        d="M32 9L51 15.5V31C51 43 42 50.8 32 54.8C22 50.8 13 43 13 31V15.5L32 9Z"
        fill="#1E293B"
        stroke="#FBBF24"
        strokeWidth="1.5"
        strokeOpacity="0.6"
      />
      {/* Retro Field Stripes */}
      <rect x="17" y="21" width="30" height="4" fill="#15803D" opacity="0.55" />
      <rect x="17" y="29" width="30" height="4" fill="#166534" opacity="0.55" />
      <rect x="17" y="37" width="30" height="4" fill="#15803D" opacity="0.55" />
      {/* Pixel Football */}
      <g transform="rotate(-24 32 32)">
        <ellipse cx="32" cy="32" rx="16" ry="10" fill="#92400E" stroke="#FDE68A" strokeWidth="2" />
        <path d="M21 26.5C23 29.5 23 34.5 21 37.5" stroke="#FDE68A" strokeWidth="2" />
        <path d="M43 26.5C41 29.5 41 34.5 43 37.5" stroke="#FDE68A" strokeWidth="2" />
        {/* Laces */}
        <line x1="25" y1="32" x2="39" y2="32" stroke="#FFFFFF" strokeWidth="2" />
        <line x1="28" y1="29" x2="28" y2="35" stroke="#FFFFFF" strokeWidth="1.8" />
        <line x1="32" y1="29" x2="32" y2="35" stroke="#FFFFFF" strokeWidth="1.8" />
        <line x1="36" y1="29" x2="36" y2="35" stroke="#FFFFFF" strokeWidth="1.8" />
      </g>
    </svg>
  );
};
