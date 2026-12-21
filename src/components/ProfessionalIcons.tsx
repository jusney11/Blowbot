import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Glossy 3D Blue-and-White Story Creation Icon
 */
export function StoryCreateIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5.5"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeOpacity="0.96"
      />
      <path
        d="M12 8.25V15.75M8.25 12H15.75"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="17.6" cy="6.4" r="1.4" fill="#BAE6FD" />
    </svg>
  );
}

/**
 * Glossy 3D Blue-and-White Member Profile Badge Icon
 */
export function ProfileBadgeIcon({
  className = 'w-6 h-6',
  showVerifiedDot = false,
}: IconProps & { showVerifiedDot?: boolean }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="18"
        cy="18"
        r="16.5"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="1.25"
      />
      <circle
        cx="18"
        cy="13.2"
        r="4.6"
        fill="currentColor"
        fillOpacity="0.96"
      />
      <path
        d="M9.4 27.2C10.35 22.85 13.7 20.2 18 20.2C22.3 20.2 25.65 22.85 26.6 27.2"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M11.6 26.9C12.55 23.8 14.95 22.1 18 22.1C21.05 22.1 23.45 23.8 24.4 26.9"
        fill="currentColor"
        fillOpacity="0.24"
      />
      {showVerifiedDot && (
        <circle cx="28.5" cy="8.5" r="3" fill="#38BDF8" stroke="#041963" strokeWidth="1.5" />
      )}
    </svg>
  );
}

/**
 * Studio Avatar Generator Icon
 */
export function AutoAvatarIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <circle cx="10.5" cy="9" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M4.5 19C5.3 15.8 7.6 14.2 10.5 14.2C12.3 14.2 13.9 14.8 15 16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M17.5 3.5L18.35 5.65L20.5 6.5L18.35 7.35L17.5 9.5L16.65 7.35L14.5 6.5L16.65 5.65L17.5 3.5Z"
        fill="currentColor"
      />
      <path
        d="M19 13.5L19.6 15L21.1 15.6L19.6 16.2L19 17.7L18.4 16.2L16.9 15.6L18.4 15L19 13.5Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
}

/**
 * Biometric Face Scan Viewfinder Icon
 */
export function FaceScanIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 8.5V6.5C4 5.12 5.12 4 6.5 4H8.5M15.5 4H17.5C18.88 4 20 5.12 20 6.5V8.5M20 15.5V17.5C20 18.88 18.88 20 17.5 20H15.5M8.5 20H6.5C5.12 20 4 18.88 4 17.5V15.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="9.4" cy="10.2" r="1.05" fill="currentColor" />
      <circle cx="14.6" cy="10.2" r="1.05" fill="currentColor" />
      <path
        d="M9.4 14.7C10.15 15.55 11.05 15.95 12 15.95C12.95 15.95 13.85 15.55 14.6 14.7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M6.8 12.2H17.2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.5"
        strokeDasharray="2 2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Glossy 3D Blue-and-White Navigation & Dashboard Icons (matching Me section style)
 */
export function Nav3DHomeIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 12.6L14 4.5L23.5 12.6V22C23.5 23.1 22.6 24 21.5 24H6.5C5.4 24 4.5 23.1 4.5 22V12.6Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="11" y="15.5" width="6" height="8.5" rx="2" fill="currentColor" />
    </svg>
  );
}

export function Nav3DShopIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M9.5 10.5V8.5C9.5 6 11.5 4 14 4C16.5 4 18.5 6 18.5 8.5V10.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="5"
        y="10"
        width="18"
        height="14"
        rx="4.2"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="10.5" cy="14" r="1.3" fill="currentColor" />
      <circle cx="17.5" cy="14" r="1.3" fill="currentColor" />
    </svg>
  );
}

export function Nav3DRankIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 5.5H20V11.5C20 14.8 17.3 17.5 14 17.5C10.7 17.5 8 14.8 8 11.5V5.5Z"
        fill="currentColor"
        fillOpacity="0.24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M8 7.5H5C5 11.2 6.5 13 8.5 13.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20 7.5H23C23 11.2 21.5 13 19.5 13.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M14 17.5V21.5M10 22.5H18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function Nav3DWalletIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect
        x="4"
        y="6.5"
        width="20"
        height="16"
        rx="4.5"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="16" y="11.5" width="8.5" height="6" rx="2.5" fill="currentColor" />
      <circle cx="19" cy="14.5" r="1.1" fill="#03185E" />
    </svg>
  );
}

export function Nav3DGiftIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect
        x="5.5"
        y="12"
        width="17"
        height="11.5"
        rx="2.6"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <rect
        x="4"
        y="8.5"
        width="20"
        height="4.2"
        rx="1.6"
        fill="currentColor"
        fillOpacity="0.34"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M14 8.5V23.5" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M14 8.5C11.4 4.8 7.5 5 8.2 7.6C8.6 8.6 11.4 8.5 14 8.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M14 8.5C16.6 4.8 20.5 5 19.8 7.6C19.4 8.6 16.6 8.5 14 8.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Nav3DUserBotIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle
        cx="14"
        cy="9.5"
        r="4.2"
        fill="currentColor"
        fillOpacity="0.26"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M6.5 22.5C7.6 18.2 10.4 16.2 14 16.2C17.6 16.2 20.4 18.2 21.5 22.5"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
