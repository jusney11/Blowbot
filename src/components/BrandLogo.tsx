import React from 'react';

/**
 * Animated Futuristic GrindBotPHP Robot Mascot
 * Features gentle floating, greeting hand wave, natural eye blinking, glowing cyan/blue eyes, and subtle particles.
 * Used consistently across Header, Home, Me, Loading, Leaderboards, and About pages.
 */
export function GrindBotMascot({
  className = 'w-14 h-14',
  pose = 'wave',
}: {
  className?: string;
  pose?: 'wave' | 'thumbs' | 'hero';
}) {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 128 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} grindbot-mascot-float select-none`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`gbAura_${uid}`} cx="50%" cy="54%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.48" />
          <stop offset="55%" stopColor="#2563EB" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#03113F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`gbBody_${uid}`} x1="28" y1="20" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="58%" stopColor="#DCEBFF" />
          <stop offset="100%" stopColor="#93C5FD" />
        </linearGradient>
        <linearGradient id={`gbVisor_${uid}`} x1="40" y1="42" x2="88" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#071E5E" />
          <stop offset="100%" stopColor="#020B2B" />
        </linearGradient>
        <linearGradient id={`gbBlueTrim_${uid}`} x1="36" y1="24" x2="94" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>

      {/* Ambient electric-blue glow aura */}
      <circle cx="64" cy="64" r="54" fill={`url(#gbAura_${uid})`} />

      {/* Subtle orbiting particles */}
      <circle cx="18" cy="36" r="2.2" fill="#BAE6FD" opacity="0.9" />
      <circle cx="110" cy="30" r="2" fill="#38BDF8" opacity="0.85" />
      <path d="M107 46L109 50.5L113.5 52.5L109 54.5L107 59L105 54.5L100.5 52.5L105 50.5L107 46Z" fill="#E0F2FE" />
      <path d="M20 74L21.5 77.5L25 79L21.5 80.5L20 84L18.5 80.5L15 79L18.5 77.5L20 74Z" fill="#7DD3FC" />

      {/* Left Waving or Thumbs-Up Arm */}
      {pose === 'thumbs' ? (
        <g transform="translate(8, 56)">
          <rect x="6" y="18" width="23" height="20" rx="9" fill={`url(#gbBody_${uid})`} stroke="#93C5FD" strokeWidth="1.5" />
          <path d="M14 20V8C14 4.5 21 4.5 21 8V18" fill={`url(#gbBody_${uid})`} stroke="#93C5FD" strokeWidth="1.5" />
          <circle cx="13.5" cy="24.5" r="3" fill="#38BDF8" opacity="0.55" />
        </g>
      ) : (
        <g className="grindbot-mascot-wave">
          {/* Shoulder joint + forearm */}
          <path
            d="M36 80C27 76 20 67 19 54"
            stroke="#93C5FD"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M36 80C27 76 20 67 19 54"
            stroke={`url(#gbBody_${uid})`}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Greeting Mitt Hand */}
          <rect
            x="10.5"
            y="41"
            width="16"
            height="17"
            rx="8"
            fill={`url(#gbBody_${uid})`}
            stroke="#60A5FA"
            strokeWidth="1.5"
          />
          <circle cx="18.5" cy="49.5" r="3.2" fill="#38BDF8" />
        </g>
      )}

      {/* Right Resting Arm */}
      <path
        d="M92 80C100 84 104 92 103 101"
        stroke={`url(#gbBody_${uid})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />

      {/* Torso */}
      <rect
        x="40"
        y="78"
        width="48"
        height="30"
        rx="15"
        fill={`url(#gbBody_${uid})`}
        stroke="#FFFFFF"
        strokeWidth="1.8"
      />
      {/* Chest Core with G Badge */}
      <circle cx="64" cy="93" r="10.5" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="1.2" />
      <circle cx="64" cy="93" r="8" fill={`url(#gbBlueTrim_${uid})`} />
      <text
        x="64"
        y="97"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11.5"
        fontWeight="900"
        fontFamily="Sora, Plus Jakarta Sans, sans-serif"
      >
        G
      </text>

      {/* Futuristic Antenna with Glowing Node (Replaces any crown!) */}
      <rect x="61.5" y="16" width="5" height="12" rx="2.5" fill={`url(#gbBlueTrim_${uid})`} />
      <circle cx="64" cy="14" r="5.5" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.6" />
      <circle cx="62.5" cy="12.5" r="1.8" fill="#FFFFFF" />

      {/* Ear Pods */}
      <rect x="29" y="47" width="10" height="24" rx="5" fill={`url(#gbBlueTrim_${uid})`} stroke="#BAE6FD" strokeWidth="1.4" />
      <rect x="89" y="47" width="10" height="24" rx="5" fill={`url(#gbBlueTrim_${uid})`} stroke="#BAE6FD" strokeWidth="1.4" />

      {/* Sculpted Glossy White Robot Head */}
      <rect
        x="34"
        y="26"
        width="60"
        height="54"
        rx="24"
        fill={`url(#gbBody_${uid})`}
        stroke="#FFFFFF"
        strokeWidth="2"
      />
      {/* Top Cobalt Forehead Accent */}
      <rect x="52" y="27.5" width="24" height="5.5" rx="2.75" fill={`url(#gbBlueTrim_${uid})`} />

      {/* Deep Sapphire Visor Screen */}
      <rect
        x="41"
        y="38"
        width="46"
        height="33"
        rx="16"
        fill={`url(#gbVisor_${uid})`}
        stroke="#38BDF8"
        strokeWidth="1.7"
      />

      {/* Glowing Blinking Electric-Blue Eyes */}
      <g className="grindbot-mascot-eye">
        <ellipse cx="55" cy="52" rx="4.4" ry="6" fill="#38BDF8" />
        <circle cx="53.6" cy="49.8" r="1.6" fill="#E0F2FE" />
      </g>
      <g className="grindbot-mascot-eye">
        <ellipse cx="73" cy="52" rx="4.4" ry="6" fill="#38BDF8" />
        <circle cx="71.6" cy="49.8" r="1.6" fill="#E0F2FE" />
      </g>

      {/* Friendly Smile */}
      <path d="M58.5 62C61.5 65.2 66.5 65.2 69.5 62" stroke="#38BDF8" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * GrindBotPHP Flagship Brand Logo (Animated Mini Robot Crest + Wordmark)
 */
export function GrindBotLogo({
  size = 'md',
  showTagline = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}) {
  const iconDims =
    size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-8 h-8' : 'w-11 h-11';
  const textSize =
    size === 'lg' ? 'text-3xl sm:text-4xl' : size === 'sm' ? 'text-xl' : 'text-2xl';

  return (
    <div className="inline-flex flex-col items-start">
      <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
        <GrindBotMascot className={`${iconDims} shrink-0`} pose="wave" />
        <span
          className={`font-display font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(3,24,94,0.65)] ${textSize}`}
        >
          Blow<span className="text-emerald-300">Bot</span>
        </span>
      </div>
      {showTagline && (
        <p className="text-xs sm:text-sm text-sky-200/85 mt-0.5 font-medium pl-1">
          Complete Tasks, Earn Rewards!
        </p>
      )}
    </div>
  );
}

export function GoldenWalletArtwork({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="goldWalletBody" x1="8" y1="14" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="blueWalletClasp" x1="42" y1="30" x2="66" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>
      <rect x="10" y="14" width="48" height="16" rx="6" fill="#D97706" />
      <rect x="8" y="20" width="54" height="40" rx="11" fill="url(#goldWalletBody)" />
      <rect x="42" y="32" width="22" height="16" rx="6" fill="url(#blueWalletClasp)" />
      <circle cx="49" cy="40" r="3" fill="#FDE047" />
    </svg>
  );
}

/**
 * Premium 3D Glossy Royal-Blue Stitched Wallet with Luminous Sky-Blue Orbital Swirl & Golden Stud
 */
export function FuturisticNeonWallet3D({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 128 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="fnwBlueAura" cx="50%" cy="54%" r="48%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.58" />
          <stop offset="52%" stopColor="#2563EB" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#03113F" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="fnwBlueBackFlap" x1="22" y1="30" x2="92" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#072169" />
        </linearGradient>

        <linearGradient id="fnwBlueWalletFace" x1="24" y1="36" x2="96" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="22%" stopColor="#2563EB" />
          <stop offset="62%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>

        <linearGradient id="fnwBlueWalletBevel" x1="22" y1="38" x2="92" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.88" />
        </linearGradient>

        <linearGradient id="fnwBlueClaspGrad" x1="68" y1="50" x2="104" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#072169" />
        </linearGradient>

        <radialGradient id="fnwBlueGoldButton" cx="35%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="38%" stopColor="#FACC15" />
          <stop offset="78%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </radialGradient>

        <linearGradient id="fnwBlueOrbitBack" x1="16" y1="88" x2="112" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.14" />
          <stop offset="50%" stopColor="#BAE6FD" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.18" />
        </linearGradient>

        <linearGradient id="fnwBlueOrbitFront" x1="12" y1="74" x2="108" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.25" />
          <stop offset="32%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="58%" stopColor="#38BDF8" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse cx="62" cy="64" rx="56" ry="46" fill="url(#fnwBlueAura)" />

      {/* Back portion of luminous cyan-blue orbital ring */}
      <path
        d="M19 82C11 65 27 38 58 27C89 16 112 25 112 42C112 52 105 62 94 70"
        stroke="#7DD3FC"
        strokeOpacity="0.3"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M19 82C11 65 27 38 58 27C89 16 112 25 112 42C112 52 105 62 94 70"
        stroke="url(#fnwBlueOrbitBack)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      <ellipse cx="64" cy="96" rx="34" ry="8" fill="#020B2B" fillOpacity="0.55" />

      {/* 3D Tilted Glossy Royal Blue Leather Wallet */}
      <g transform="rotate(-11 62 62)">
        <rect
          x="26"
          y="42"
          width="74"
          height="55"
          rx="14"
          fill="#031245"
          stroke="#1D4ED8"
          strokeWidth="1.2"
        />
        <rect
          x="26"
          y="33"
          width="68"
          height="20"
          rx="9"
          fill="url(#fnwBlueBackFlap)"
          stroke="#BAE6FD"
          strokeOpacity="0.52"
          strokeWidth="1.2"
        />
        <rect
          x="33"
          y="37"
          width="54"
          height="6"
          rx="3"
          fill="#E0F2FE"
          fillOpacity="0.35"
        />
        <rect
          x="23"
          y="39"
          width="74"
          height="52"
          rx="13.5"
          fill="url(#fnwBlueWalletFace)"
          stroke="url(#fnwBlueWalletBevel)"
          strokeWidth="1.6"
        />
        <path
          d="M34 41.2H85C90.2 41.2 94.5 44.4 95.3 49C80 47.5 48 49 26.5 56C26.5 47.4 29.8 41.2 34 41.2Z"
          fill="#FFFFFF"
          fillOpacity="0.22"
        />
        <rect
          x="27.5"
          y="43.5"
          width="65"
          height="43"
          rx="10"
          stroke="#E0F2FE"
          strokeOpacity="0.55"
          strokeWidth="1.15"
          strokeDasharray="3.2 3.2"
        />
        {/* Sculpted Clasp Strap */}
        <rect
          x="67"
          y="55"
          width="34"
          height="22"
          rx="11"
          fill="#020B2B"
          fillOpacity="0.55"
          transform="translate(0 3)"
        />
        <rect
          x="67"
          y="54"
          width="34"
          height="21"
          rx="10.5"
          fill="url(#fnwBlueClaspGrad)"
          stroke="#BAE6FD"
          strokeOpacity="0.82"
          strokeWidth="1.4"
        />
        {/* Golden Snap Stud */}
        <circle cx="77.5" cy="64.5" r="6.6" fill="#031245" fillOpacity="0.55" />
        <circle
          cx="77.5"
          cy="64.5"
          r="5.6"
          fill="url(#fnwBlueGoldButton)"
          stroke="#FEF08A"
          strokeWidth="0.9"
        />
        <circle cx="75.8" cy="62.8" r="1.7" fill="#FFFFFF" fillOpacity="0.88" />
      </g>

      {/* Foreground Luminous Cyan Orbital Sweep */}
      <path
        d="M19 82C26 95 54 98 82 87C94 82 103 75 109 67"
        stroke="#38BDF8"
        strokeOpacity="0.34"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path
        d="M19 82C26 95 54 98 82 87C94 82 103 75 109 67"
        stroke="url(#fnwBlueOrbitFront)"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <path
        d="M20 83C29 94 52 96 76 88"
        stroke="#FFFFFF"
        strokeOpacity="0.9"
        strokeWidth="1.15"
        strokeLinecap="round"
      />

      {/* Micro Sparkles */}
      <circle cx="20" cy="44" r="1.8" fill="#E0F2FE" />
      <circle cx="107" cy="36" r="1.4" fill="#38BDF8" />
      <circle cx="96" cy="92" r="1.7" fill="#FDE047" />
      <path
        d="M28 24L29.1 26.9L32 28L29.1 29.1L28 32L26.9 29.1L24 28L26.9 26.9L28 24Z"
        fill="#BAE6FD"
        fillOpacity="0.95"
      />
    </svg>
  );
}

export function GiftBoxCoinsArtwork({ className = 'w-32 h-28' }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 128" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="giftBlueBody" x1="44" y1="36" x2="116" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#072475" />
        </linearGradient>
        <linearGradient id="ribbonGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="112" rx="64" ry="10" fill="#38BDF8" fillOpacity="0.28" />
      <circle cx="34" cy="96" r="13" fill="url(#ribbonGold)" />
      <circle cx="128" cy="94" r="14" fill="url(#ribbonGold)" />
      <rect
        x="46"
        y="50"
        width="68"
        height="56"
        rx="10"
        fill="url(#giftBlueBody)"
        stroke="#BAE6FD"
        strokeOpacity="0.6"
        strokeWidth="1.5"
      />
      <rect x="40" y="36" width="80" height="18" rx="6" fill="#1D4ED8" stroke="#E0F2FE" strokeOpacity="0.65" />
      <rect x="73" y="36" width="14" height="70" fill="url(#ribbonGold)" />
      <path
        d="M80 36C66 20 52 24 58 36H80ZM80 36C94 20 108 24 102 36H80Z"
        fill="url(#ribbonGold)"
      />
    </svg>
  );
}

/**
 * 3D Glossy Metallic Podium Rank Medal Crest (Replaces old crowns on Top 3 podium)
 */
export function PodiumMedalBadge({ rank }: { rank: 1 | 2 | 3 }) {
  const isGold = rank === 1;
  const isSilver = rank === 2;
  const gradId = `podiumMedalGrad_${rank}`;
  const jewelColor = isGold ? '#38BDF8' : isSilver ? '#BAE6FD' : '#FDE047';
  const sizeClass = isGold ? 'w-12 h-11 sm:w-14 sm:h-12' : 'w-10 h-9 sm:w-11 sm:h-10';

  return (
    <svg viewBox="0 0 56 48" fill="none" className={`${sizeClass} mx-auto`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="8" y1="6" x2="48" y2="42" gradientUnits="userSpaceOnUse">
          {isGold ? (
            <>
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="38%" stopColor="#FACC15" />
              <stop offset="78%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#92400E" />
            </>
          ) : isSilver ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="42%" stopColor="#E0F2FE" />
              <stop offset="78%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#334155" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FED7AA" />
              <stop offset="40%" stopColor="#F59E0B" />
              <stop offset="78%" stopColor="#C2410C" />
              <stop offset="100%" stopColor="#7C2D12" />
            </>
          )}
        </linearGradient>
      </defs>
      {/* Ribbon Wings */}
      <path d="M18 4L25 14H15L11 4H18Z" fill="#2563EB" stroke="#BAE6FD" strokeWidth="0.9" />
      <path d="M38 4L31 14H41L45 4H38Z" fill="#0EA5E9" stroke="#BAE6FD" strokeWidth="0.9" />
      {/* 3D Star Crest Medallion */}
      <circle
        cx="28"
        cy="27"
        r="16"
        fill={`url(#${gradId})`}
        stroke={isGold ? '#FEF9C3' : isSilver ? '#F8FAFC' : '#FFEDD5'}
        strokeWidth="1.6"
      />
      <circle cx="28" cy="27" r="12" fill="#041963" fillOpacity="0.22" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.9" />
      <path
        d="M28 17L30.8 23.2L37.5 23.9L32.4 28.3L33.9 34.8L28 31.4L22.1 34.8L23.6 28.3L18.5 23.9L25.2 23.2L28 17Z"
        fill={jewelColor}
        stroke="#FFFFFF"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Animated GrindBotPHP Mascot on a Glowing Electric-Blue Cylindrical Pedestal
 * Replaces the old Weekly Crown Banner centerpiece.
 */
export function WeeklyBannerRobotArtwork({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <svg
        viewBox="0 0 132 124"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="wbrGlow" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.5" />
            <stop offset="48%" stopColor="#2563EB" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#04154F" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="wbrPedestalBody" x1="34" y1="74" x2="96" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="52%" stopColor="#08349D" />
            <stop offset="100%" stopColor="#031447" />
          </linearGradient>
          <linearGradient id="wbrPedestalTop" x1="34" y1="68" x2="94" y2="84" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="55%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>
        <ellipse cx="66" cy="60" rx="58" ry="52" fill="url(#wbrGlow)" />
        {/* Cylindrical Electric-Blue Pedestal */}
        <path
          d="M36 78H96V104C96 110.5 82.6 115.5 66 115.5C49.4 115.5 36 110.5 36 104V78Z"
          fill="url(#wbrPedestalBody)"
          stroke="#7DD3FC"
          strokeOpacity="0.75"
          strokeWidth="1.4"
        />
        <ellipse
          cx="66"
          cy="78"
          rx="30"
          ry="9"
          fill="url(#wbrPedestalTop)"
          stroke="#E0F2FE"
          strokeWidth="1.4"
        />
        {/* Sparkle glints */}
        <circle cx="22" cy="40" r="2" fill="#FEF08A" />
        <circle cx="108" cy="30" r="1.8" fill="#BAE6FD" />
        <circle cx="104" cy="86" r="1.8" fill="#38BDF8" />
      </svg>
      <div className="absolute inset-x-0 -top-2 flex justify-center pointer-events-none">
        <GrindBotMascot className="w-[78%] h-[78%]" pose="wave" />
      </div>
    </div>
  );
}

/**
 * Metallic Rank Number flanked by symmetric Laurel Wreaths for Podium #1, #2, #3.
 */
export function LaurelRankBadge({ rank }: { rank: 1 | 2 | 3 }) {
  const isGold = rank === 1;
  const isSilver = rank === 2;
  const leafColor = isGold ? '#FBBF24' : isSilver ? '#CBD5E1' : '#FB923C';
  const numClass = isGold
    ? 'text-2xl sm:text-3xl font-black text-amber-200 vauls-activity-amount-gold'
    : isSilver
    ? 'text-lg sm:text-2xl font-black text-slate-100'
    : 'text-lg sm:text-2xl font-black text-orange-200';
  const wreathSize = isGold ? 'w-5 h-6 sm:w-6 sm:h-7' : 'w-4 h-5 sm:w-5 sm:h-6';

  return (
    <div className="inline-flex items-center justify-center gap-1 sm:gap-1.5 leading-none">
      <svg viewBox="0 0 24 30" fill="none" className={wreathSize} aria-hidden="true">
        <path
          d="M19 26C11 23 7 15 9 4"
          stroke={leafColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <ellipse cx="7" cy="9" rx="3.2" ry="1.8" transform="rotate(-35 7 9)" fill={leafColor} />
        <ellipse cx="6.5" cy="15" rx="3.4" ry="1.9" transform="rotate(-18 6.5 15)" fill={leafColor} />
        <ellipse cx="9" cy="21" rx="3.3" ry="1.8" transform="rotate(8 9 21)" fill={leafColor} />
        <ellipse cx="14" cy="25.5" rx="3" ry="1.6" transform="rotate(28 14 25.5)" fill={leafColor} />
      </svg>
      <span className={`font-display ${numClass}`}>{rank}</span>
      <svg viewBox="0 0 24 30" fill="none" className={`${wreathSize} -scale-x-100`} aria-hidden="true">
        <path
          d="M19 26C11 23 7 15 9 4"
          stroke={leafColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <ellipse cx="7" cy="9" rx="3.2" ry="1.8" transform="rotate(-35 7 9)" fill={leafColor} />
        <ellipse cx="6.5" cy="15" rx="3.4" ry="1.9" transform="rotate(-18 6.5 15)" fill={leafColor} />
        <ellipse cx="9" cy="21" rx="3.3" ry="1.8" transform="rotate(8 9 21)" fill={leafColor} />
        <ellipse cx="14" cy="25.5" rx="3" ry="1.6" transform="rotate(28 14 25.5)" fill={leafColor} />
      </svg>
    </div>
  );
}
