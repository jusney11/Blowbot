import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Loader2, X } from 'lucide-react';

function getShortDisplayName(fullName?: string, username?: string): string {
  const clean = (fullName || username || 'Member').trim();
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 9)}...`;
}

function getInitialChar(fullName?: string, username?: string): string {
  const clean = (fullName || username || 'M').trim();
  return (clean[0] || 'M').toUpperCase();
}

export function StarCoinsStackArt({ className = 'w-32 h-32' }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 132" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gbCoinFace" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#FFF066" />
          <stop offset="48%" stopColor="#FFC700" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="gbCoinEdge" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE135" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="gbStarFill" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF0" />
          <stop offset="45%" stopColor="#FFE44D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Stacked Back Coins */}
      <g>
        <ellipse cx="86" cy="96" rx="34" ry="13" fill="#B45309" />
        <rect x="52" y="84" width="68" height="12" rx="4" fill="#F59E0B" />
        <ellipse cx="86" cy="84" rx="34" ry="13" fill="url(#gbCoinFace)" />

        <ellipse cx="86" cy="79" rx="34" ry="13" fill="#B45309" />
        <rect x="52" y="67" width="68" height="12" rx="4" fill="#FBBF24" />
        <ellipse cx="86" cy="67" rx="34" ry="13" fill="url(#gbCoinFace)" />

        <ellipse cx="86" cy="62" rx="34" ry="13" fill="#B45309" />
        <rect x="52" y="50" width="68" height="12" rx="4" fill="#FACC15" />
        <ellipse cx="86" cy="50" rx="34" ry="13" fill="#FFE64D" />
      </g>

      {/* Foreground Vertical Star Coin */}
      <g>
        <ellipse cx="56" cy="68" rx="40" ry="42" fill="#D97706" />
        <circle cx="52" cy="68" r="40" fill="url(#gbCoinEdge)" stroke="#FFF3B0" strokeWidth="2.5" />
        <circle cx="52" cy="68" r="32" fill="url(#gbCoinFace)" stroke="#F59E0B" strokeWidth="2" />
        {/* Rounded 5-Point Star */}
        <path
          d="M52 44.5 L58.6 58 L73.5 60.1 L62.7 70.6 L65.3 85.4 L52 78.4 L38.7 85.4 L41.3 70.6 L30.5 60.1 L45.4 58 Z"
          fill="url(#gbStarFill)"
          stroke="#EA580C"
          strokeOpacity="0.35"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

interface GiftBannerSplashProps {
  topNotice?: string;
  bannerText: string;
  autoAdvanceMs?: number;
  onBack?: () => void;
  onRules?: () => void;
  onContinue?: () => void;
}

export function GiftBannerSplash({
  topNotice = 'Complete the goal to claim your free reward',
  bannerText,
  autoAdvanceMs = 1550,
  onBack,
  onRules,
  onContinue,
}: GiftBannerSplashProps) {
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    if (autoAdvanceMs <= 0) return;
    const id = window.setTimeout(() => {
      onContinueRef.current?.();
    }, autoAdvanceMs);
    return () => window.clearTimeout(id);
  }, [autoAdvanceMs, bannerText]);

  return (
    <div
      onClick={() => onContinueRef.current?.()}
      className="fixed inset-0 z-[96] bg-black/88 flex flex-col justify-between select-none gb-smooth-fade cursor-pointer"
      role="dialog"
      aria-modal="true"
      aria-label={bannerText}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onBack?.();
          }}
          aria-label="Back"
          className="w-9 h-9 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <p className="text-xs font-medium text-white/80 truncate px-2">{topNotice}</p>
        {onRules ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRules();
            }}
            className="px-3 py-1 rounded-full bg-white text-[#111827] text-xs font-black shadow"
          >
            Rules
          </button>
        ) : (
          <div className="w-9" />
        )}
      </div>

      {/* Center Full-Width Diagonal Yellow Striped Banner */}
      <div className="w-full py-6 sm:py-8 gb-striped-goal-banner gb-spring-modal flex items-center justify-center px-5">
        <p className="font-display text-2xl sm:text-3xl font-black text-center leading-tight tracking-tight gb-banner-stroke-text max-w-md">
          {bannerText}
        </p>
      </div>

      <div className="h-12" />
    </div>
  );
}

export interface InvitedUserItem {
  uid: string;
  username: string;
  displayName?: string;
  avatarUrl?: string;
}

interface GiftCoinBurstModalProps {
  topNotice?: string;
  fullName?: string;
  username?: string;
  avatarUrl?: string;
  invitedUsers?: InvitedUserItem[];
  title: string;
  subtitlePrefix: string;
  subtitleHighlight: string;
  subtitleSuffix?: string;
  bigValueText: string;
  buttonText: string;
  countdownSeconds?: number;
  loading?: boolean;
  onAction: () => void;
  onClose?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  onRules?: () => void;
}

export function GiftCoinBurstModal({
  topNotice = '24-hour limited gift event',
  fullName,
  username,
  avatarUrl,
  invitedUsers,
  title,
  subtitlePrefix,
  subtitleHighlight,
  subtitleSuffix = '',
  bigValueText,
  buttonText,
  countdownSeconds = 0,
  loading = false,
  onAction,
  onClose,
  secondaryLabel,
  onSecondaryAction,
  onRules,
}: GiftCoinBurstModalProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(countdownSeconds);
  const onActionRef = useRef(onAction);
  const firedAutoRef = useRef(false);
  onActionRef.current = onAction;

  const shortName = getShortDisplayName(fullName, username);
  const initialChar = getInitialChar(fullName, username);
  const visibleInvited = Array.isArray(invitedUsers) ? invitedUsers.slice(0, 4) : [];
  const extraInvitedCount = Array.isArray(invitedUsers)
    ? Math.max(0, invitedUsers.length - visibleInvited.length)
    : 0;

  useEffect(() => {
    firedAutoRef.current = false;
    setSecondsLeft(countdownSeconds);
  }, [countdownSeconds, title, bigValueText]);

  useEffect(() => {
    if (countdownSeconds <= 0 || loading) return;
    if (secondsLeft <= 0) {
      if (!firedAutoRef.current) {
        firedAutoRef.current = true;
        onActionRef.current();
      }
      return;
    }
    const id = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [countdownSeconds, secondsLeft, loading]);

  const handleManualAction = () => {
    if (loading) return;
    firedAutoRef.current = true;
    onActionRef.current();
  };

  return (
    <div
      className="fixed inset-0 z-[96] bg-black/84 flex flex-col justify-between select-none gb-smooth-fade"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-1">
        <div className="w-12" />
        <p className="text-[11px] sm:text-xs font-medium text-white/80 truncate px-2">
          {topNotice}
        </p>
        {onRules ? (
          <button
            type="button"
            onClick={onRules}
            className="px-3 py-1 rounded-full bg-white text-[#111827] text-xs font-black shadow"
          >
            Rules
          </button>
        ) : (
          <div className="w-12" />
        )}
      </div>

      {/* Main Floating Content Stage */}
      <div className="relative flex-1 flex flex-col items-center justify-center px-5 pb-6 max-w-md w-full mx-auto gb-spring-modal">
        {/* Top-right Circular Close Button */}
        {onClose && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              firedAutoRef.current = true;
              onClose();
            }}
            aria-label="Close"
            className="absolute right-6 top-6 w-9 h-9 rounded-full border-2 border-white/85 bg-black/35 hover:bg-white/15 flex items-center justify-center text-white transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Crown + Circular Avatar(s) + Gold Name Pill */}
        {visibleInvited.length > 0 ? (
          <div className="relative flex flex-col items-center mb-3">
            <svg width="46" height="28" viewBox="0 0 46 28" className="-mb-2 z-10" aria-hidden="true">
              <path
                d="M5 24 L2 7 L14 14 L23 3 L32 14 L44 7 L41 24 Z"
                fill="#FDE047"
                stroke="#B45309"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="23" cy="17" r="3.4" fill="#EF4444" stroke="#FEF08A" strokeWidth="1" />
            </svg>

            <div className="flex items-center justify-center flex-wrap gap-2 px-2">
              {visibleInvited.map((inv, idx) => {
                const invName = getShortDisplayName(inv.displayName, inv.username);
                const invChar = getInitialChar(inv.displayName, inv.username);
                const bgSwatches = ['#7C3AED', '#2563EB', '#059669', '#D97706'];
                return (
                  <div key={inv.uid || `${inv.username}_${idx}`} className="flex flex-col items-center">
                    <div
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-[2.5px] border-[#FDE047] shadow-[0_6px_18px_rgba(0,0,0,0.65)] overflow-hidden flex items-center justify-center"
                      style={{ backgroundColor: bgSwatches[idx % bgSwatches.length] }}
                    >
                      {inv.avatarUrl && inv.avatarUrl.startsWith('data:image/') ? (
                        <img src={inv.avatarUrl} alt={invName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="font-display text-2xl font-bold text-white leading-none">
                          {invChar}
                        </span>
                      )}
                    </div>
                    <span className="-mt-2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FFE54C] to-[#FACC15] border border-white/75 text-[#111827] text-[10px] font-extrabold shadow-md max-w-[78px] truncate">
                      {invName}
                    </span>
                  </div>
                );
              })}

              {extraInvitedCount > 0 && (
                <div className="flex flex-col items-center">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-[2.5px] border-[#FDE047] bg-[#1E1B4B] shadow-[0_6px_18px_rgba(0,0,0,0.65)] flex items-center justify-center">
                    <span className="font-mono-num text-sm font-black text-[#FFE600]">
                      +{extraInvitedCount}
                    </span>
                  </div>
                  <span className="-mt-2 px-2.5 py-0.5 rounded-full bg-[#FFE600] border border-white/75 text-[#111827] text-[10px] font-extrabold shadow-md">
                    more
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="relative flex flex-col items-center mb-3">
            <svg width="46" height="28" viewBox="0 0 46 28" className="-mb-2.5 z-10" aria-hidden="true">
              <path
                d="M5 24 L2 7 L14 14 L23 3 L32 14 L44 7 L41 24 Z"
                fill="#FDE047"
                stroke="#B45309"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="23" cy="17" r="3.4" fill="#EF4444" stroke="#FEF08A" strokeWidth="1" />
            </svg>

            <div className="w-20 h-20 rounded-full border-[3px] border-[#FDE047] bg-[#8D7868] shadow-[0_6px_22px_rgba(0,0,0,0.65)] overflow-hidden flex items-center justify-center">
              {avatarUrl && avatarUrl.startsWith('data:image/') ? (
                <img src={avatarUrl} alt={shortName} className="w-full h-full object-cover" />
              ) : (
                <span className="font-display text-4xl font-semibold text-white leading-none">
                  {initialChar}
                </span>
              )}
            </div>

            <span className="-mt-3 px-3.5 py-0.5 rounded-full bg-gradient-to-r from-[#FFE54C] to-[#FACC15] border border-white/75 text-[#111827] text-xs font-extrabold shadow-md">
              {shortName}
            </span>
          </div>
        )}

        {/* Crisp Title & Highlighted Subtitle */}
        <h2 className="font-display text-[28px] sm:text-[32px] font-black text-white text-center leading-tight tracking-tight mt-1">
          {title}
        </h2>
        <p className="text-base sm:text-lg font-extrabold text-white text-center mt-1.5">
          {subtitlePrefix}{' '}
          <span className="text-[#FFE600]">{subtitleHighlight}</span>
          {subtitleSuffix ? ` ${subtitleSuffix}` : ''}
        </p>

        {/* Radiating Starburst Light Rays + Glowing Star Coin Stack */}
        <div className="relative w-64 h-48 flex items-center justify-center my-2">
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 w-64 h-64 rounded-full gb-starburst-rays"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute w-36 h-36 rounded-full bg-[#FFE600]/25"
            style={{ filter: 'blur(22px)' }}
            aria-hidden="true"
          />
          <StarCoinsStackArt className="relative z-10 w-36 h-36 drop-shadow-[0_10px_24px_rgba(255,215,0,0.45)]" />
        </div>

        {/* Bold Glowing Value Indicator */}
        <p className="font-mono-num text-4xl sm:text-5xl font-black gb-coin-val-text tracking-tight -mt-2 mb-5">
          {bigValueText}
        </p>

        {/* Vivid Yellow Pill CTA ("Take it (3s)" / "Go") */}
        <button
          type="button"
          disabled={loading}
          onClick={handleManualAction}
          className="min-w-[230px] w-full max-w-[270px] min-h-[54px] px-7 rounded-full bg-[#FFE600] hover:bg-[#FFF140] active:scale-[0.98] text-[#111827] text-lg sm:text-xl font-black shadow-[0_10px_30px_rgba(255,230,0,0.4)] inline-flex items-center justify-center gap-2 transition-transform cursor-pointer disabled:opacity-65"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-[#111827]" />
              <span>Please wait...</span>
            </>
          ) : (
            <span>
              {countdownSeconds > 0 && secondsLeft > 0
                ? `${buttonText} (${secondsLeft}s)`
                : buttonText}
            </span>
          )}
        </button>

        {secondaryLabel && onSecondaryAction && (
          <button
            type="button"
            onClick={onSecondaryAction}
            className="mt-3 text-xs font-bold text-white/80 hover:text-white underline underline-offset-4 cursor-pointer"
          >
            {secondaryLabel}
          </button>
        )}
      </div>

      <div className="h-4" />
    </div>
  );
}
