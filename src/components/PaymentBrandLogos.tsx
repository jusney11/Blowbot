import React from 'react';
import type { ActiveWithdrawalMethod, WithdrawalMethod } from '../types/vauls';

interface BrandLogoProps {
  method: WithdrawalMethod;
  bankName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

interface BankBrandVisual {
  shortCode: string;
  displayName: string;
  containerCls: string;
  badgeCls: string;
  textCls: string;
}

function resolveBankBrandVisual(rawBankName: string): BankBrandVisual | null {
  const clean = rawBankName.trim();
  if (!clean || clean.toLowerCase() === 'bank transfer') return null;
  const lower = clean.toLowerCase();

  if (lower.includes('bdo') || lower.includes('banco de oro')) {
    return {
      shortCode: 'BDO',
      displayName: clean,
      containerCls: 'bg-[#003399] border-[#FDB913]/80',
      badgeCls: 'bg-[#FDB913] text-[#003399]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('bpi') || lower.includes('bank of the philippine')) {
    return {
      shortCode: 'BPI',
      displayName: clean,
      containerCls: 'bg-[#9E1B32] border-[#D4AF37]/75',
      badgeCls: 'bg-[#D4AF37] text-[#5C0B19]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('metrobank') || lower.includes('metropolitan bank')) {
    return {
      shortCode: 'MBTC',
      displayName: clean,
      containerCls: 'bg-[#0046AD] border-sky-300/60',
      badgeCls: 'bg-white text-[#0046AD]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('unionbank') || lower.includes('union bank')) {
    return {
      shortCode: 'UB',
      displayName: clean,
      containerCls: 'bg-[#FF6B00] border-orange-200/70',
      badgeCls: 'bg-white text-[#CC5200]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('landbank') || lower.includes('land bank')) {
    return {
      shortCode: 'LBP',
      displayName: clean,
      containerCls: 'bg-[#007A33] border-emerald-300/60',
      badgeCls: 'bg-[#FCD116] text-[#005221]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('security bank')) {
    return {
      shortCode: 'SBC',
      displayName: clean,
      containerCls: 'bg-[#0A2240] border-[#8DC63F]/75',
      badgeCls: 'bg-[#8DC63F] text-[#0A2240]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('rcbc') || lower.includes('rizal commercial')) {
    return {
      shortCode: 'RCBC',
      displayName: clean,
      containerCls: 'bg-[#005EB8] border-sky-200/65',
      badgeCls: 'bg-white text-[#005EB8]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('pnb') || lower.includes('philippine national')) {
    return {
      shortCode: 'PNB',
      displayName: clean,
      containerCls: 'bg-[#002D72] border-amber-300/70',
      badgeCls: 'bg-[#FFC72C] text-[#002D72]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('chinabank') || lower.includes('china bank')) {
    return {
      shortCode: 'CBC',
      displayName: clean,
      containerCls: 'bg-[#B91C1C] border-red-200/65',
      badgeCls: 'bg-white text-[#991B1B]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('eastwest') || lower.includes('east west')) {
    return {
      shortCode: 'EWB',
      displayName: clean,
      containerCls: 'bg-[#4C1D95] border-amber-300/60',
      badgeCls: 'bg-[#F59E0B] text-slate-950',
      textCls: 'text-white',
    };
  }
  if (lower.includes('gcash')) {
    return {
      shortCode: 'GC',
      displayName: 'GCash',
      containerCls: 'bg-[#007DFE] border-sky-200/75',
      badgeCls: 'bg-white text-[#007DFE]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('maya') || lower.includes('paymaya')) {
    return {
      shortCode: 'MY',
      displayName: 'Maya Bank',
      containerCls: 'bg-slate-950 border-emerald-400/70',
      badgeCls: 'bg-emerald-400 text-slate-950',
      textCls: 'text-emerald-300',
    };
  }
  if (lower.includes('chase') || lower.includes('jpmorgan')) {
    return {
      shortCode: 'CH',
      displayName: clean,
      containerCls: 'bg-[#117ACA] border-sky-200/70',
      badgeCls: 'bg-white text-[#117ACA]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('bank of america') || lower === 'bofa') {
    return {
      shortCode: 'BOA',
      displayName: clean,
      containerCls: 'bg-[#012169] border-[#E31837]/80',
      badgeCls: 'bg-[#E31837] text-white',
      textCls: 'text-white',
    };
  }
  if (lower.includes('citi')) {
    return {
      shortCode: 'CITI',
      displayName: clean,
      containerCls: 'bg-[#003B70] border-[#D9261C]/75',
      badgeCls: 'bg-white text-[#003B70]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('hsbc')) {
    return {
      shortCode: 'HSBC',
      displayName: clean,
      containerCls: 'bg-white border-[#DB0011]/80',
      badgeCls: 'bg-[#DB0011] text-white',
      textCls: 'text-slate-950',
    };
  }
  if (lower.includes('wells fargo')) {
    return {
      shortCode: 'WF',
      displayName: clean,
      containerCls: 'bg-[#D71E28] border-[#FFFF00]/80',
      badgeCls: 'bg-[#FFCD41] text-[#8B0000]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('barclays')) {
    return {
      shortCode: 'BARC',
      displayName: clean,
      containerCls: 'bg-[#00AEEF] border-white/70',
      badgeCls: 'bg-white text-[#00395D]',
      textCls: 'text-white',
    };
  }
  if (lower.includes('standard chartered')) {
    return {
      shortCode: 'SCB',
      displayName: clean,
      containerCls: 'bg-[#0B2D71] border-[#00A859]/80',
      badgeCls: 'bg-[#00A859] text-white',
      textCls: 'text-white',
    };
  }

  const words = clean.replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const monogram =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : clean.slice(0, 3).toUpperCase();

  return {
    shortCode: monogram,
    displayName: clean,
    containerCls: 'bg-gradient-to-r from-[#031347] to-[#072b8f] border-sky-300/50',
    badgeCls: 'bg-amber-400 text-slate-950',
    textCls: 'text-white',
  };
}

interface OfficialBrandImageBadgeProps {
  src: string;
  alt: string;
  fallbackText: string;
  fallbackColorClass: string;
  size: 'sm' | 'md' | 'lg';
  boxClass: string;
}

function OfficialBrandImageBadge({
  src,
  alt,
  fallbackText,
  fallbackColorClass,
  size,
  boxClass,
}: OfficialBrandImageBadgeProps) {
  const [failed, setFailed] = React.useState(false);

  const imgClass =
    size === 'sm'
      ? 'h-[17px] w-auto max-w-[100px] object-contain select-none'
      : size === 'lg'
      ? 'h-[26px] sm:h-[28px] w-auto max-w-[156px] object-contain select-none'
      : 'h-[21px] w-auto max-w-[126px] object-contain select-none';

  return (
    <div
      className={`inline-flex items-center justify-center bg-white border border-slate-200/95 shadow-[0_4px_14px_rgba(15,23,42,0.22)] shrink-0 ${boxClass}`}
      aria-label={alt}
    >
      {failed ? (
        <span
          className={`font-display font-extrabold tracking-tight leading-none select-none ${fallbackColorClass} ${
            size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm'
          }`}
        >
          {fallbackText}
        </span>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className={imgClass}
        />
      )}
    </div>
  );
}

export function PaymentBrandLogo({
  method,
  bankName,
  size = 'md',
  showWordmark = true,
}: BrandLogoProps) {
  const boxClass =
    size === 'sm'
      ? 'h-8 px-2.5 rounded-lg'
      : size === 'lg'
      ? 'h-12 px-4 rounded-xl'
      : 'h-10 px-3 rounded-xl';

  if (method === 'PayPal') {
    return (
      <div
        className={`inline-flex items-center gap-2 bg-white border border-slate-200/90 shadow-sm shrink-0 ${boxClass}`}
        aria-label="PayPal official logo"
      >
        <svg
          viewBox="0 0 32 32"
          className={size === 'sm' ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'}
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M22.85 6.4C21.65 5.05 19.45 4.5 16.6 4.5H9.15C8.55 4.5 8.05 4.94 7.95 5.53L4.42 27.9C4.35 28.34 4.69 28.75 5.14 28.75H10.35L11.66 20.44L11.62 20.7C11.72 20.11 12.22 19.67 12.82 19.67H15.32C20.22 19.67 24.06 17.68 25.18 11.92C25.21 11.75 25.27 11.42 25.27 11.42C25.6 9.33 25.26 7.91 22.85 6.4Z"
            fill="#003087"
          />
          <path
            d="M25.27 11.42C24.15 17.18 20.31 19.67 15.32 19.67H12.82C12.22 19.67 11.72 20.11 11.62 20.7L9.97 31.15C9.91 31.54 10.21 31.9 10.6 31.9H15.02C15.55 31.9 16 31.51 16.08 30.99L16.13 30.76L16.97 25.43L17.02 25.14C17.1 24.62 17.55 24.23 18.08 24.23H18.75C23.05 24.23 26.42 22.48 27.4 17.42C27.81 15.31 27.6 13.55 26.51 12.31C26.17 11.93 25.75 11.64 25.27 11.42Z"
            fill="#0070BA"
          />
          <path
            d="M24.06 10.95C23.7 10.85 23.32 10.77 22.91 10.71C22.49 10.65 22.04 10.62 21.55 10.62H14.55C14.04 10.62 13.6 10.99 13.51 11.5L12.02 20.93L11.98 21.2C12.08 20.61 12.58 20.17 13.18 20.17H15.68C20.58 20.17 24.42 18.18 25.54 12.42C25.58 12.23 25.61 12.05 25.63 11.88C25.21 11.48 24.68 11.16 24.06 10.95Z"
            fill="#001C64"
          />
        </svg>
        {showWordmark && (
          <span className="font-display font-extrabold italic tracking-tight text-sm sm:text-base leading-none select-none">
            <span className="text-[#003087]">Pay</span>
            <span className="text-[#0070BA]">Pal</span>
          </span>
        )}
      </div>
    );
  }

  if (method === 'Wise') {
    return (
      <div
        className={`inline-flex items-center gap-2 bg-[#163300] border border-[#9FE870]/45 shadow-sm shrink-0 ${boxClass}`}
        aria-label="Wise official logo"
      >
        <svg
          viewBox="0 0 28 24"
          className={size === 'sm' ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'}
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6.4 3H24.2L15.1 21H11.5L18.45 7.2H10.55L12.45 10.6L8.2 14.2H4.2L9.3 9.7L6.4 3Z"
            fill="#9FE870"
          />
        </svg>
        {showWordmark && (
          <span className="font-display font-extrabold tracking-wider text-sm sm:text-base text-[#9FE870] leading-none select-none">
            WISE
          </span>
        )}
      </div>
    );
  }

  if (method === 'Payoneer') {
    return (
      <div
        className={`inline-flex items-center gap-2 bg-white border border-slate-200/90 shadow-sm shrink-0 ${boxClass}`}
        aria-label="Payoneer official logo"
      >
        <svg
          viewBox="0 0 28 28"
          className={size === 'sm' ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'}
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="payoneerRingGrad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF4800" />
              <stop offset="28%" stopColor="#FF9E00" />
              <stop offset="52%" stopColor="#E6007E" />
              <stop offset="76%" stopColor="#6D28D9" />
              <stop offset="100%" stopColor="#00A3FF" />
            </linearGradient>
          </defs>
          <circle
            cx="14"
            cy="14"
            r="9.5"
            stroke="url(#payoneerRingGrad)"
            strokeWidth="4.2"
          />
        </svg>
        {showWordmark && (
          <span className="font-display font-extrabold tracking-tight text-sm sm:text-base text-[#191C21] leading-none select-none">
            Payoneer
          </span>
        )}
      </div>
    );
  }

  if (method === 'Bank Transfer') {
    const bankBrand = bankName ? resolveBankBrandVisual(bankName) : null;
    if (bankBrand) {
      return (
        <div
          className={`inline-flex items-center gap-2 border shadow-sm shrink-0 ${bankBrand.containerCls} ${boxClass}`}
          aria-label={`${bankBrand.displayName} logo`}
        >
          <span
            className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-md font-display font-extrabold text-[10px] tracking-tight leading-none shrink-0 ${bankBrand.badgeCls}`}
          >
            {bankBrand.shortCode}
          </span>
          {showWordmark && (
            <span
              className={`font-display font-bold tracking-tight text-xs sm:text-sm leading-none truncate max-w-[140px] select-none ${bankBrand.textCls}`}
            >
              {bankBrand.displayName}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        className={`inline-flex items-center gap-2 bg-gradient-to-r from-[#041963] to-[#0b3ba8] border border-sky-300/50 shadow-sm shrink-0 ${boxClass}`}
        aria-label="International Bank Transfer logo"
      >
        <svg
          viewBox="0 0 28 28"
          className={size === 'sm' ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'}
          fill="none"
          aria-hidden="true"
        >
          <path d="M14 3L3 8.5V10.5H25V8.5L14 3Z" fill="#7DD3FC" />
          <rect x="5.5" y="12" width="3" height="9.5" rx="0.8" fill="#E0F2FE" />
          <rect x="12.5" y="12" width="3" height="9.5" rx="0.8" fill="#E0F2FE" />
          <rect x="19.5" y="12" width="3" height="9.5" rx="0.8" fill="#E0F2FE" />
          <rect x="3" y="23" width="22" height="2.5" rx="1" fill="#38BDF8" />
        </svg>
        {showWordmark && (
          <span className="font-display font-bold tracking-tight text-xs sm:text-sm text-white leading-none select-none">
            Bank Transfer
          </span>
        )}
      </div>
    );
  }

  if (method === 'GCash') {
    return (
      <OfficialBrandImageBadge
        key="gcash"
        src="/assets/gcash-logo-official.png"
        alt="GCash official logo"
        fallbackText="GCash"
        fallbackColorClass="text-[#0033A0]"
        size={size}
        boxClass={boxClass}
      />
    );
  }

  // Official PayMaya logo (also handles legacy 'Maya' records cleanly)
  return (
    <OfficialBrandImageBadge
      key="paymaya"
      src="/assets/paymaya-logo-official.png"
      alt="PayMaya official logo"
      fallbackText="PayMaya"
      fallbackColorClass="text-[#003850]"
      size={size}
      boxClass={boxClass}
    />
  );
}

export interface PayoutMethodOptionMeta {
  method: ActiveWithdrawalMethod;
  title: string;
  shortDescription: string;
  badgeText: string;
  accentBorder: string;
  accentGlow: string;
}

export const PH_PAYOUT_METHODS: readonly PayoutMethodOptionMeta[] = [
  {
    method: 'GCash',
    title: 'GCash',
    shortDescription: 'Direct PHP payout straight to your verified GCash mobile wallet (09XX).',
    badgeText: 'PH E-Wallet',
    accentBorder: 'border-[#007DFE]',
    accentGlow: 'shadow-[0_0_24px_rgba(0,125,254,0.28)]',
  },
  {
    method: 'PayMaya',
    title: 'PayMaya',
    shortDescription: 'Fast PHP cashout directly to your registered PayMaya mobile number (09XX).',
    badgeText: 'PH E-Wallet',
    accentBorder: 'border-[#78BE20]',
    accentGlow: 'shadow-[0_0_24px_rgba(120,190,32,0.28)]',
  },
] as const;

export const GLOBAL_PAYOUT_METHODS = PH_PAYOUT_METHODS;
