import React from 'react';
import type { TransactionDoc } from '../types/vauls';

/**
 * Top center glowing electric-blue futuristic cyber-core emblem perched on the Recent Activity border (replaces old crown).
 */
export function RecentActivityBotCrest({ className = 'w-14 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 88 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gbActCoreFill" x1="22" y1="6" x2="66" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="40%" stopColor="#BAE6FD" />
          <stop offset="80%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
        <radialGradient id="gbActCoreFlare" cx="50%" cy="75%" r="55%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="42%" stopColor="#38BDF8" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="44" cy="30" rx="34" ry="8" fill="url(#gbActCoreFlare)" />
      {/* Sleek futuristic visor wing crest */}
      <path
        d="M16 28L25 14H63L72 28H16Z"
        fill="#041963"
        stroke="#7DD3FC"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect x="29" y="17" width="30" height="8" rx="4" fill="#020B2B" stroke="#38BDF8" strokeWidth="1.2" />
      <circle cx="38" cy="21" r="2.2" fill="#38BDF8" />
      <circle cx="50" cy="21" r="2.2" fill="#38BDF8" />
      <circle cx="44" cy="9" r="3" fill="url(#gbActCoreFill)" stroke="#E0F2FE" strokeWidth="1" />
    </svg>
  );
}

/**
 * Glowing electric-blue Activity Ledger + Clock icon
 */
export function RecentActivityHeaderIcon({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gbActHdrCard" x1="8" y1="6" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#08349D" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#03154D" stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id="gbActHdrEdge" x1="8" y1="6" x2="46" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <radialGradient id="gbActHdrGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="28" cy="28" r="26" fill="url(#gbActHdrGlow)" />
      <rect
        x="9"
        y="9"
        width="34"
        height="34"
        rx="9"
        fill="url(#gbActHdrCard)"
        stroke="url(#gbActHdrEdge)"
        strokeWidth="2.1"
      />
      <path d="M16 11H36" stroke="#FFFFFF" strokeOpacity="0.68" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="17.5" cy="19.5" r="2" fill="#BAE6FD" />
      <rect x="22" y="18" width="14" height="3" rx="1.5" fill="#F0F9FF" />
      <rect x="16" y="25.5" width="17" height="3" rx="1.5" fill="#E0F2FE" />
      <rect x="16" y="33" width="11" height="3" rx="1.5" fill="#7DD3FC" />
      <circle
        cx="39.5"
        cy="39.5"
        r="10"
        fill="#041963"
        stroke="url(#gbActHdrEdge)"
        strokeWidth="2.1"
      />
      <path
        d="M39.5 34.8V39.7L43 41.8"
        stroke="#F0F9FF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ActivityPlayBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="gbActPlayGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.62" />
          <stop offset="65%" stopColor="#2563EB" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gbActPlayBox" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="48%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#gbActPlayGlow)" />
      <ellipse cx="32" cy="34" rx="28" ry="10.5" transform="rotate(-17 32 34)" stroke="#BAE6FD" strokeWidth="2.1" strokeOpacity="0.72" />
      <rect x="12.5" y="12.5" width="39" height="39" rx="12" fill="url(#gbActPlayBox)" stroke="#E0F2FE" strokeOpacity="0.88" strokeWidth="1.75" />
      <path d="M21 15H43" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M27.2 22.8C27.2 21.3 28.8 20.4 30.1 21.1L42.8 28.8C44 29.5 44 31.3 42.8 32L30.1 39.7C28.8 40.4 27.2 39.5 27.2 38V22.8Z" fill="#FFFFFF" fillOpacity="0.22" stroke="#FFFFFF" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}

function ActivityGiftBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="gbActGiftGlow" cx="50%" cy="52%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.6" />
          <stop offset="65%" stopColor="#2563EB" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gbActGiftBody" x1="16" y1="22" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="50%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
        <linearGradient id="gbActGiftRibbon" x1="32" y1="12" x2="32" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="52%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="33" r="29" fill="url(#gbActGiftGlow)" />
      <ellipse cx="32" cy="37" rx="26.5" ry="10.5" transform="rotate(-14 32 37)" stroke="#7DD3FC" strokeOpacity="0.7" strokeWidth="1.9" />
      <rect x="16.5" y="29" width="31" height="22" rx="5" fill="url(#gbActGiftBody)" stroke="#E0F2FE" strokeOpacity="0.86" strokeWidth="1.5" />
      <rect x="14" y="21.5" width="36" height="9" rx="4" fill="url(#gbActGiftBody)" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="1.5" />
      <rect x="29" y="21.5" width="6" height="29.5" rx="1.2" fill="url(#gbActGiftRibbon)" />
      <rect x="14.5" y="24.5" width="35" height="3.2" fill="url(#gbActGiftRibbon)" fillOpacity="0.92" />
      <path d="M32 21.5C28.2 14 21 13.5 21 18C21 21 26.8 21.5 32 21.5Z" fill="url(#gbActGiftRibbon)" stroke="#FEF9C3" strokeWidth="1.2" />
      <path d="M32 21.5C35.8 14 43 13.5 43 18C43 21 37.2 21.5 32 21.5Z" fill="url(#gbActGiftRibbon)" stroke="#FEF9C3" strokeWidth="1.2" />
      <circle cx="32" cy="21" r="2.7" fill="#FEF9C3" />
    </svg>
  );
}

function ActivitySpinStarBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="gbActStarOrb" cx="42%" cy="34%" r="60%">
          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.95" />
          <stop offset="58%" stopColor="#08349D" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#031347" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="gbActStarGold" x1="32" y1="15" x2="32" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEFCE8" />
          <stop offset="42%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#38BDF8" fillOpacity="0.26" />
      <ellipse cx="32" cy="34" rx="27.5" ry="10.5" transform="rotate(-18 32 34)" stroke="#BAE6FD" strokeOpacity="0.75" strokeWidth="2" />
      <circle cx="32" cy="32" r="20.5" fill="url(#gbActStarOrb)" stroke="#E0F2FE" strokeOpacity="0.86" strokeWidth="1.7" />
      <path d="M32 16.5L35.6 27.4L46.5 31L35.6 34.6L32 45.5L28.4 34.6L17.5 31L28.4 27.4L32 16.5Z" fill="url(#gbActStarGold)" stroke="#FEFCE8" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="42.5" cy="21" r="1.8" fill="#FEF08A" />
      <circle cx="21.5" cy="41.5" r="1.4" fill="#FDE047" />
    </svg>
  );
}

function ActivityWalletBlueIcon({
  pending,
  className,
}: {
  pending: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gbActWGlass" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={pending ? '#5C3B14' : '#1D4ED8'} stopOpacity="0.9" />
          <stop offset="100%" stopColor={pending ? '#1C1108' : '#041963'} stopOpacity="0.96" />
        </linearGradient>
        <linearGradient id="gbActGoldWallet" x1="16" y1="18" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill={pending ? '#F59E0B' : '#38BDF8'} fillOpacity="0.24" />
      <rect x="10.5" y="10.5" width="43" height="43" rx="13" fill="url(#gbActWGlass)" stroke={pending ? '#FCD34D' : '#BAE6FD'} strokeOpacity="0.78" strokeWidth="1.75" />
      <path d="M19 25C19 22.2 21.2 20 24 20H41.5C43.7 20 45.5 21.8 45.5 24V26.5H19V25Z" fill="#F59E0B" />
      <rect x="18.5" y="24.5" width="28" height="20" rx="5" fill="url(#gbActGoldWallet)" stroke="#FEF9C3" strokeOpacity="0.85" strokeWidth="1.2" />
      <rect x="36" y="31" width="11" height="7" rx="3" fill="#B45309" stroke="#FEF08A" strokeWidth="1" />
      <circle cx="39.5" cy="34.5" r="1.5" fill="#FEFCE8" />
      <circle cx="45" cy="45" r="9.5" fill="#041963" stroke={pending ? '#FCD34D' : '#34D399'} strokeWidth="2.1" />
      {pending ? (
        <path d="M45 40.5V45.3L48.4 47.2" stroke="#FEF08A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M41.3 45.2L43.8 47.7L48.8 42.5" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function ActivityTaskBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gbActTaskBox" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#38BDF8" fillOpacity="0.24" />
      <ellipse cx="32" cy="34" rx="27.5" ry="10" transform="rotate(-16 32 34)" stroke="#BAE6FD" strokeOpacity="0.72" strokeWidth="1.9" />
      <rect x="13" y="13" width="38" height="38" rx="12" fill="url(#gbActTaskBox)" stroke="#E0F2FE" strokeOpacity="0.88" strokeWidth="1.7" />
      <path d="M23.5 32.5L29.2 38.2L41 25.5" stroke="#FDE047" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ActivityReferralBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gbActRefBox" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#60A5FA" fillOpacity="0.24" />
      <ellipse cx="32" cy="34" rx="27.5" ry="10" transform="rotate(-16 32 34)" stroke="#BAE6FD" strokeOpacity="0.72" strokeWidth="1.9" />
      <rect x="13" y="13" width="38" height="38" rx="12" fill="url(#gbActRefBox)" stroke="#E0F2FE" strokeOpacity="0.88" strokeWidth="1.7" />
      <circle cx="28" cy="27" r="4.8" fill="#FFFFFF" />
      <path d="M19.5 41C19.5 36.6 23.3 33.8 28 33.8C32.7 33.8 36.5 36.6 36.5 41" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="40.5" cy="28" r="3.4" fill="#FDE047" />
      <path d="M38.5 35C41.8 35.4 44.5 37.5 44.5 40.5" stroke="#FDE047" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

function ActivityTrophyBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gbActTrophyGold" x1="32" y1="16" x2="32" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#F59E0B" fillOpacity="0.22" />
      <ellipse cx="32" cy="35" rx="27.5" ry="10" transform="rotate(-15 32 35)" stroke="#FCD34D" strokeOpacity="0.65" strokeWidth="1.9" />
      <rect x="13" y="13" width="38" height="38" rx="12" fill="#06257A" stroke="#FCD34D" strokeOpacity="0.78" strokeWidth="1.7" />
      <path d="M23 21H41V27C41 32 37 36 32 36C27 36 23 32 23 27V21Z" fill="url(#gbActTrophyGold)" stroke="#FEFCE8" strokeWidth="1.3" />
      <path d="M23 23H19.5C19.5 27.5 21 30 24 30.5" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
      <path d="M41 23H44.5C44.5 27.5 43 30 40 30.5" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
      <rect x="29.5" y="36" width="5" height="5" fill="#F59E0B" />
      <rect x="25" y="41" width="14" height="3.5" rx="1.7" fill="#FEF08A" />
    </svg>
  );
}

function ActivitySmartphoneBlueIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gbActPhoneBox" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="52%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#38BDF8" fillOpacity="0.28" />
      <ellipse cx="32" cy="34" rx="27.5" ry="10" transform="rotate(-16 32 34)" stroke="#BAE6FD" strokeOpacity="0.75" strokeWidth="1.9" />
      <rect x="13" y="13" width="38" height="38" rx="12" fill="url(#gbActPhoneBox)" stroke="#E0F2FE" strokeOpacity="0.88" strokeWidth="1.7" />
      <rect x="23.5" y="19" width="17" height="26" rx="3.4" fill="#031347" stroke="#FDE047" strokeWidth="1.9" />
      <rect x="26.5" y="22.5" width="11" height="16.5" rx="1.2" fill="#38BDF8" fillOpacity="0.45" />
      <circle cx="32" cy="41.8" r="1.3" fill="#FEF08A" />
    </svg>
  );
}

export function ActivityTransactionNeonIcon({
  tx,
  className = 'w-12 h-12 sm:w-[54px] sm:h-[54px]',
}: {
  tx: TransactionDoc;
  className?: string;
}) {
  switch (tx.type) {
    case 'watch_ad':
      return <ActivityPlayBlueIcon className={className} />;
    case 'daily_bonus':
    case 'welcome_tokens':
    case 'daily_spin_tokens':
      return <ActivityGiftBlueIcon className={className} />;
    case 'daily_spin_cash':
    case 'welcome_spin':
      return <ActivitySpinStarBlueIcon className={className} />;
    case 'task_reward':
      return <ActivityTaskBlueIcon className={className} />;
    case 'referral_bonus':
      return <ActivityReferralBlueIcon className={className} />;
    case 'leaderboard_prize':
      return <ActivityTrophyBlueIcon className={className} />;
    case 'shop_redemption':
    case 'shop_refund':
      return <ActivitySmartphoneBlueIcon className={className} />;
    case 'withdrawal_hold':
    case 'withdrawal_paid':
    case 'withdrawal_refund':
    default:
      return <ActivityWalletBlueIcon pending={tx.status === 'pending'} className={className} />;
  }
}
