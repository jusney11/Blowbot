import React from 'react';

/**
 * 3D Glossy Royal Blue & Gold Task Center Main Icon
 */
export function Task3DEmblemIcon({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="tcBlueHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.52" />
          <stop offset="60%" stopColor="#2563EB" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#041963" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tcBlueCardBody" x1="24" y1="16" x2="96" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="48%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
        <linearGradient id="tcBlueCardEdge" x1="22" y1="18" x2="96" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient id="tcGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="45%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      <circle cx="60" cy="60" r="56" fill="url(#tcBlueHalo)" />
      <rect x="30" y="25" width="66" height="78" rx="18" fill="#031347" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="1.5" />
      <rect x="24" y="20" width="66" height="78" rx="18" fill="url(#tcBlueCardBody)" stroke="url(#tcBlueCardEdge)" strokeWidth="2.2" />
      <path d="M36 22H78C84.6274 22 90 27.3726 90 34V38H24V34C24 27.3726 29.3726 22 36 22Z" fill="#FFFFFF" fillOpacity="0.14" />

      <rect x="42" y="13" width="30" height="14" rx="7" fill="url(#tcGold)" stroke="#FEF9C3" strokeWidth="1.2" />
      <circle cx="57" cy="20" r="2.6" fill="#451A03" />

      <circle cx="38" cy="46" r="5.5" fill="url(#tcGold)" />
      <path d="M35.5 46L37.3 47.8L40.8 44.2" stroke="#041963" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="48" y="43" width="32" height="6" rx="3" fill="#E0F2FE" fillOpacity="0.92" />

      <circle cx="38" cy="63" r="5.5" fill="url(#tcGold)" />
      <path d="M35.5 63L37.3 64.8L40.8 61.2" stroke="#041963" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="48" y="60" width="26" height="6" rx="3" fill="#93C5FD" fillOpacity="0.88" />

      <circle cx="38" cy="80" r="5.5" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.2" />
      <rect x="48" y="77" width="22" height="6" rx="3" fill="#60A5FA" fillOpacity="0.6" />

      <circle cx="88" cy="84" r="18" fill="url(#tcGold)" stroke="#FEF9C3" strokeWidth="2" />
      <circle cx="88" cy="84" r="13" fill="#92400E" fillOpacity="0.32" stroke="#FDE047" strokeWidth="1.2" />
      <path d="M88 75L90.4 80.5L96.3 81.1L91.8 85L93.1 90.8L88 87.7L82.9 90.8L84.2 85L79.7 81.1L85.6 80.5L88 75Z" fill="#FFFBEB" />

      <path d="M101 25L103 30L108 32L103 34L101 39L99 34L94 32L99 30L101 25Z" fill="#FDE047" />
      <path d="M18 36L19.5 39.5L23 41L19.5 42.5L18 46L16.5 42.5L13 41L16.5 39.5L18 36Z" fill="#BAE6FD" />
    </svg>
  );
}

export function Download3DIcon({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="dlBlueAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.55" />
          <stop offset="65%" stopColor="#2563EB" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#041963" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dlArrow" x1="60" y1="18" x2="60" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="dlBlueTray" x1="20" y1="74" x2="100" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>

      <circle cx="60" cy="60" r="56" fill="url(#dlBlueAura)" />
      <circle cx="60" cy="60" r="46" stroke="#7DD3FC" strokeOpacity="0.42" strokeWidth="1.5" strokeDasharray="6 6" />

      <rect x="22" y="76" width="76" height="22" rx="11" fill="url(#dlBlueTray)" stroke="#BAE6FD" strokeWidth="2" />
      <rect x="34" y="84" width="52" height="5" rx="2.5" fill="#E0F2FE" fillOpacity="0.75" />
      <circle cx="88" cy="87" r="3" fill="#FDE047" />

      <g>
        <path
          d="M50 22C50 18.6863 52.6863 16 56 16H64C67.3137 16 70 18.6863 70 22V48H82.2C85.6 48 87.4 52 85.1 54.5L63.1 77.6C61.4 79.4 58.6 79.4 56.9 77.6L34.9 54.5C32.6 52 34.4 48 37.8 48H50V22Z"
          fill="url(#dlArrow)"
          stroke="#FFFBEB"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </g>

      <path d="M98 28L100 32.5L104.5 34.5L100 36.5L98 41L96 36.5L91.5 34.5L96 32.5L98 28Z" fill="#FDE047" />
      <path d="M22 32L23.5 35.5L27 37L23.5 38.5L22 42L20.5 38.5L17 37L20.5 35.5L22 32Z" fill="#BAE6FD" />
    </svg>
  );
}

export function FreeCredits3DIcon({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="fcBlueAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#2563EB" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#041963" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fcCoin" x1="28" y1="20" x2="92" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="45%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="fcBlueCoin" x1="16" y1="36" x2="72" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>

      <circle cx="60" cy="60" r="56" fill="url(#fcBlueAura)" />
      <circle cx="43" cy="68" r="28" fill="url(#fcBlueCoin)" stroke="#E0F2FE" strokeWidth="2.2" />
      <circle cx="43" cy="68" r="20" stroke="#BAE6FD" strokeOpacity="0.58" strokeWidth="1.5" strokeDasharray="4 4" />

      <g>
        <circle cx="72" cy="54" r="32" fill="#92400E" transform="translate(0 5)" />
        <circle cx="72" cy="54" r="32" fill="url(#fcCoin)" stroke="#FFFBEB" strokeWidth="2.4" />
        <circle cx="72" cy="54" r="24" fill="#D97706" fillOpacity="0.28" stroke="#FEF08A" strokeWidth="1.5" />
        <path
          d="M72 37L76.4 46.8L87 47.9L79 55L81.3 65.4L72 60L62.7 65.4L65 55L57 47.9L67.6 46.8L72 37Z"
          fill="#FFFBEB"
        />
      </g>

      <path d="M24 26L26 31L31 33L26 35L24 40L22 35L17 33L22 31L24 26Z" fill="#FDE047" />
      <path d="M100 84L101.8 88.2L106 90L101.8 91.8L100 96L98.2 91.8L94 90L98.2 88.2L100 84Z" fill="#BAE6FD" />
    </svg>
  );
}

export function DemoChallenge3DIcon({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="dcBlueAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#041963" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dcBlueTicket" x1="18" y1="26" x2="102" y2="94" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="52%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
        <linearGradient id="dcGold" x1="28" y1="36" x2="92" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      <circle cx="60" cy="60" r="56" fill="url(#dcBlueAura)" />

      <g>
        <rect x="24" y="28" width="74" height="54" rx="14" transform="rotate(-8 61 55)" fill="#041963" stroke="#7DD3FC" strokeWidth="1.6" />
        <rect x="20" y="34" width="80" height="54" rx="14" fill="url(#dcBlueTicket)" stroke="url(#dcGold)" strokeWidth="2.4" />
        <rect x="30" y="44" width="60" height="34" rx="8" fill="url(#dcGold)" />
        <path d="M44 54L45.8 58.2L50.3 58.6L46.8 61.6L47.9 66L44 63.6L40.1 66L41.2 61.6L37.7 58.6L42.2 58.2L44 54Z" fill="#041963" />
        <path d="M60 51L62.3 56.5L68.2 57L63.7 61L65.1 66.8L60 63.7L54.9 66.8L56.3 61L51.8 57L57.7 56.5L60 51Z" fill="#041963" />
        <path d="M76 54L77.8 58.2L82.3 58.6L78.8 61.6L79.9 66L76 63.6L72.1 66L73.2 61.6L69.7 58.6L74.2 58.2L76 54Z" fill="#041963" />
      </g>

      <path d="M98 22L100 26.5L104.5 28.5L100 30.5L98 35L96 30.5L91.5 28.5L96 26.5L98 22Z" fill="#FDE047" />
    </svg>
  );
}

export function VictoryTrophy3DIcon({ className = 'w-32 h-32' }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="vtBlueHalo" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#FDE047" stopOpacity="0.62" />
          <stop offset="48%" stopColor="#38BDF8" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#041963" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vtGoldMain" x1="36" y1="22" x2="104" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="30%" stopColor="#FDE047" />
          <stop offset="68%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="vtBlueBase" x1="42" y1="98" x2="98" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="50%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>

      <circle cx="70" cy="68" r="66" fill="url(#vtBlueHalo)" />

      <path
        d="M42 36H29C25.7 36 23 38.7 23 42V49C23 61.5 32.2 71.2 44.5 72.5"
        stroke="url(#vtGoldMain)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M98 36H111C114.3 36 117 38.7 117 42V49C117 61.5 107.8 71.2 95.5 72.5"
        stroke="url(#vtGoldMain)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />

      <path
        d="M40 24H100V53C100 71.8 86.6 86 70 86C53.4 86 40 71.8 40 53V24Z"
        fill="url(#vtGoldMain)"
        stroke="#FFFBEB"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      <path d="M49 32H58V52C58 63 62 72 68 77C56 75 49 65 49 52V32Z" fill="#FFFFFF" fillOpacity="0.28" />

      <path
        d="M70 39L73.6 47.4L82.7 48.2L75.8 54.2L77.9 63.1L70 58.4L62.1 63.1L64.2 54.2L57.3 48.2L66.4 47.4L70 39Z"
        fill="#041963"
        stroke="#FEF9C3"
        strokeWidth="1.5"
      />

      <rect x="62" y="84" width="16" height="18" rx="4" fill="url(#vtGoldMain)" stroke="#FEF9C3" strokeWidth="1.5" />

      <path d="M44 102C44 98.7 46.7 96 50 96H90C93.3 96 96 98.7 96 102V114H44V102Z" fill="url(#vtBlueBase)" stroke="#FBBF24" strokeWidth="2.2" />
      <rect x="36" y="112" width="68" height="11" rx="5.5" fill="url(#vtGoldMain)" stroke="#FFFBEB" strokeWidth="1.8" />
      <rect x="56" y="102" width="28" height="5" rx="2.5" fill="#FDE047" />

      <path d="M114 18L116.4 23.6L122 26L116.4 28.4L114 34L111.6 28.4L106 26L111.6 23.6L114 18Z" fill="#FDE047" />
      <path d="M24 18L26 22.5L30.5 24.5L26 26.5L24 31L22 26.5L17.5 24.5L22 22.5L24 18Z" fill="#BAE6FD" />
      <path d="M118 82L119.5 85.5L123 87L119.5 88.5L118 92L116.5 88.5L113 87L116.5 85.5L118 82Z" fill="#FDE047" />
    </svg>
  );
}
