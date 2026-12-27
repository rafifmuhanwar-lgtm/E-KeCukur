import React from 'react';

export default function BarberPole({ className = '', idPrefix = 'bp' }) {
  const clipId = `${idPrefix}-cylinder-clip`;
  const glassGradId = `${idPrefix}-glass-grad`;
  const glassRimId = `${idPrefix}-glass-rim`;
  const chromeGradId = `${idPrefix}-chrome-grad`;
  const chromeDarkGradId = `${idPrefix}-chrome-dark-grad`;
  const domeGradId = `${idPrefix}-dome-grad`;
  const stripePatternId = `${idPrefix}-stripe-pattern`;
  const stripeShadeId = `${idPrefix}-stripe-shade`;

  return (
    <svg
      viewBox="0 0 100 260"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none drop-shadow-[0_22px_34px_rgba(16,61,46,0.34)] ${className}`}
    >
      <defs>
        {/* Brushed Stainless Steel Cylinder Cap Gradient */}
        <linearGradient id={chromeGradId} x1="12" y1="0" x2="88" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2C3336" />
          <stop offset="12%" stopColor="#7C8589" />
          <stop offset="26%" stopColor="#EEF2F3" />
          <stop offset="36%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#C4CCD0" />
          <stop offset="68%" stopColor="#6D767A" />
          <stop offset="86%" stopColor="#B8C0C4" />
          <stop offset="100%" stopColor="#23292C" />
        </linearGradient>

        {/* Darker Machined Collar Groove */}
        <linearGradient id={chromeDarkGradId} x1="16" y1="0" x2="84" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D2224" />
          <stop offset="28%" stopColor="#70787C" />
          <stop offset="45%" stopColor="#A9B2B6" />
          <stop offset="76%" stopColor="#3B4245" />
          <stop offset="100%" stopColor="#171B1D" />
        </linearGradient>

        {/* Glossy Metallic Dome / Finial Sphere */}
        <radialGradient id={domeGradId} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="22%" stopColor="#EBF0F2" />
          <stop offset="52%" stopColor="#9DA6AB" />
          <stop offset="82%" stopColor="#464E52" />
          <stop offset="100%" stopColor="#22272A" />
        </radialGradient>

        {/* Curved Glass Shading Over Cylinder */}
        <linearGradient id={glassGradId} x1="22" y1="0" x2="78" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#08120E" stopOpacity="0.52" />
          <stop offset="12%" stopColor="#0F1F18" stopOpacity="0.18" />
          <stop offset="24%" stopColor="#FFFFFF" stopOpacity="0.42" />
          <stop offset="33%" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="46%" stopColor="#FFFFFF" stopOpacity="0.0" />
          <stop offset="68%" stopColor="#08120E" stopOpacity="0.08" />
          <stop offset="86%" stopColor="#08120E" stopOpacity="0.28" />
          <stop offset="94%" stopColor="#D7E5DE" stopOpacity="0.20" />
          <stop offset="100%" stopColor="#08120E" stopOpacity="0.56" />
        </linearGradient>

        {/* Subtle Inner Top/Bottom Vignette */}
        <linearGradient id={stripeShadeId} x1="0" y1="60" x2="0" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.34" />
          <stop offset="12%" stopColor="#000000" stopOpacity="0.0" />
          <stop offset="88%" stopColor="#000000" stopOpacity="0.0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.36" />
        </linearGradient>

        {/* Crisp Specular Rim Line */}
        <linearGradient id={glassRimId} x1="0" y1="60" x2="0" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="78%" stopColor="#FFFFFF" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.08" />
        </linearGradient>

        <clipPath id={clipId}>
          <rect x="22" y="60" width="56" height="136" rx="3" />
        </clipPath>

        {/* Editorial Deep Crimson / Ivory / Royal Navy Diagonal Stripes */}
        <pattern
          id={stripePatternId}
          width="56"
          height="44"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-26)"
        >
          <rect width="56" height="44" fill="#F8F6EE" />
          {/* Crimson stripe with subtle bevel */}
          <rect x="0" y="0" width="56" height="12.5" fill="#9E1B1B" />
          <rect x="0" y="0" width="56" height="2" fill="#C43232" fillOpacity="0.65" />
          {/* Royal navy stripe with subtle bevel */}
          <rect x="0" y="22" width="56" height="12.5" fill="#173174" />
          <rect x="0" y="22" width="56" height="2" fill="#2A4EA8" fillOpacity="0.6" />
        </pattern>
      </defs>

      {/* Top Finial Neck & Metallic Sphere */}
      <rect x="45" y="26" width="10" height="8" rx="2" fill={`url(#${chromeDarkGradId})`} />
      <circle cx="50" cy="18" r="11.5" fill={`url(#${domeGradId})`} />
      <ellipse cx="46" cy="13.5" rx="4" ry="2.4" transform="rotate(-24 46 13.5)" fill="#FFFFFF" fillOpacity="0.78" />

      {/* Top Bell Dome Cap */}
      <path d="M22 50C22 36 33 30 50 30C67 30 78 36 78 50H22Z" fill={`url(#${chromeGradId})`} />
      <path d="M27 46C29 37 37 33 48 32.5" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />

      {/* Top Stepped Chrome Collars */}
      <rect x="13" y="47" width="74" height="7" rx="3.5" fill={`url(#${chromeGradId})`} />
      <rect x="16" y="53.5" width="68" height="3.5" rx="1.75" fill={`url(#${chromeDarkGradId})`} />
      <rect x="19" y="56.5" width="62" height="5" rx="2.5" fill={`url(#${chromeGradId})`} />

      {/* Main Glass Cylinder */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="22" y="60" width="56" height="136" fill="#F8F6EE" />
        <g className="ecukur-pole-spin">
          <rect x="8" y="14" width="84" height="236" fill={`url(#${stripePatternId})`} />
        </g>

        {/* Cylindrical Volume & Depth Vignette */}
        <rect x="22" y="60" width="56" height="136" fill={`url(#${glassGradId})`} />
        <rect x="22" y="60" width="56" height="136" fill={`url(#${stripeShadeId})`} />

        {/* Sharp Vertical Glass Specular Streak */}
        <rect x="30" y="62" width="4.5" height="132" rx="2.25" fill={`url(#${glassRimId})`} />
        <rect x="36.5" y="66" width="1.6" height="124" rx="0.8" fill="#FFFFFF" fillOpacity="0.28" />
        {/* Soft Secondary Bounce Reflection on Right */}
        <rect x="70.5" y="66" width="2" height="124" rx="1" fill="#DCE9DC" fillOpacity="0.32" />
      </g>

      {/* Glass Tube Outer Rim */}
      <rect x="22" y="60" width="56" height="136" rx="3" stroke="#1E2824" strokeOpacity="0.28" strokeWidth="0.9" />

      {/* Bottom Stepped Chrome Collars */}
      <rect x="19" y="194.5" width="62" height="5" rx="2.5" fill={`url(#${chromeGradId})`} />
      <rect x="16" y="199" width="68" height="3.5" rx="1.75" fill={`url(#${chromeDarkGradId})`} />
      <rect x="13" y="202" width="74" height="7" rx="3.5" fill={`url(#${chromeGradId})`} />

      {/* Bottom Bell Dome Cap */}
      <path d="M22 208H78C78 223 67 229 50 229C33 229 22 223 22 208Z" fill={`url(#${chromeGradId})`} />
      <path d="M27 212C29 221 37 225 48 225.5" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="1.4" strokeLinecap="round" />

      {/* Bottom Finial Tip */}
      <rect x="45.5" y="228" width="9" height="6" rx="2" fill={`url(#${chromeDarkGradId})`} />
      <circle cx="50" cy="238" r="7.5" fill={`url(#${domeGradId})`} />
      <ellipse cx="47.5" cy="235" rx="2.5" ry="1.4" transform="rotate(-24 47.5 235)" fill="#FFFFFF" fillOpacity="0.7" />
    </svg>
  );
}
