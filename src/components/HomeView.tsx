import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Gift,
  Headset,
  Link2,
  Mail,
  Megaphone,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  formatPhp,
  formatPhpWhole,
  getUtcDateParts,
  parseUserFriendlyError,
  timestampToMillis,
} from '../lib/format';
import { bindRecoveryGmail, fetchCommunityFeed } from '../services/vaulsService';
import {
  AppView,
  type CommunityWithdrawalFeedItem,
  type TransactionDoc,
} from '../types/vauls';
import { GrindBotMascot } from './BrandLogo';
import { PaymentBrandLogo } from './PaymentBrandLogos';
import {
  ActivityTransactionNeonIcon,
  RecentActivityHeaderIcon,
} from './RecentActivityIcons';

function extractReferralTokenLabel(tx: TransactionDoc): string | null {
  const match = `${tx.title} ${tx.description}`.match(/\+(\d+)\s+Watch\s+Ads?/i);
  if (!match) return null;
  const count = Number(match[1]);
  if (!Number.isFinite(count) || count <= 0) return null;
  return `+${count} Watch Ads`;
}

function extractSpinLabel(tx: TransactionDoc): string | null {
  if (typeof tx.rewardSpins === 'number' && tx.rewardSpins > 0) {
    return `+${tx.rewardSpins} ${tx.rewardSpins === 1 ? 'Spin' : 'Spins'}`;
  }
  const match = `${tx.title} ${tx.description}`.match(/\+?(\d+)\s+(?:Free\s+)?Spins?/i);
  if (match) {
    const count = Number(match[1]);
    if (Number.isFinite(count) && count > 0) {
      return `+${count} ${count === 1 ? 'Spin' : 'Spins'}`;
    }
  }
  if (tx.type === 'daily_bonus' && tx.amountCents === 0) {
    return '+5 Spins';
  }
  if ((tx.type === 'referral_spin' || tx.type === 'temu_task_spins') && tx.amountCents === 0) {
    return '+1 Spin';
  }
  return null;
}

function getTokenTxBadge(tx: TransactionDoc): string | null {
  if (tx.type === 'welcome_tokens' || tx.type === 'daily_spin_tokens') {
    return '+5 Watch Ads';
  }
  if ((tx.type === 'referral_bonus' || tx.type === 'task_reward') && tx.amountCents === 0) {
    return extractReferralTokenLabel(tx) || '+5 Watch Ads';
  }
  return null;
}

function formatActivityAmount(tx: TransactionDoc): {
  label: string;
  subLabel?: string;
  toneClass: string;
} {
  if (tx.amountCents === 0) {
    const spinBadge = extractSpinLabel(tx);
    if (spinBadge) {
      return { label: spinBadge, toneClass: 'text-sky-700' };
    }
  }
  const tokenBadge = getTokenTxBadge(tx);
  if (tokenBadge) {
    return { label: tokenBadge, toneClass: 'text-emerald-700' };
  }
  const isWithdrawal =
    tx.direction === 'debit' ||
    tx.type === 'withdrawal_hold' ||
    tx.type === 'withdrawal_paid';
  if (isWithdrawal) {
    return {
      label: `- ${formatPhp(Math.abs(tx.amountCents))}`,
      toneClass: 'text-rose-600',
    };
  }
  const referralSubLabel =
    tx.type === 'referral_bonus' ? extractReferralTokenLabel(tx) || undefined : undefined;
  return {
    label: `+ ${formatPhp(Math.abs(tx.amountCents))}`,
    subLabel: referralSubLabel,
    toneClass: 'text-amber-700',
  };
}

function formatActivityDate(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return 'Today';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatActivityStatus(status: TransactionDoc['status']): string {
  if (status === 'pending') return 'Pending';
  if (status === 'rejected') return 'Rejected';
  return 'Completed';
}

/* ============================================================================
   EXACT 3D BLUE/GOLD HOME ICONS MATCHING THE REFERENCE SCREENSHOT
   ============================================================================ */

function HomeCrownIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 17.5L2.5 7.5L8 12L12 5.5L16 12L21.5 7.5L20.5 17.5H3.5Z"
        fill="#FACC15"
        stroke="#FEF08A"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="4" y="18.5" width="16" height="2.2" rx="1.1" fill="#F59E0B" />
    </svg>
  );
}

function HomeInviteUsers3DIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 36" fill="none" className={className} aria-hidden="true">
      <circle cx="15" cy="12" r="5" fill="#1D4ED8" stroke="#DBEAFE" strokeWidth="1.2" />
      <path
        d="M5.5 29C5.5 23.5 9.6 20.5 15 20.5C20.4 20.5 24.5 23.5 24.5 29"
        fill="#2563EB"
        stroke="#DBEAFE"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="26.5" cy="13.5" r="3.6" fill="#3B82F6" stroke="#DBEAFE" strokeWidth="1.1" />
      <path
        d="M23.5 27.5C24.5 23.8 27 21.8 30.2 21.8C32.4 21.8 34.2 22.7 35.4 24.5"
        stroke="#1D4ED8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="31.5" cy="24.5" r="5.5" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="1.3" />
      <path d="M31.5 22V27M29 24.5H34" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function HomeGifts3DBoxIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 38" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="16" width="24" height="16.5" rx="3.2" fill="#2563EB" stroke="#1D4ED8" strokeWidth="1.3" />
      <rect x="5" y="11" width="28" height="6" rx="2.4" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.2" />
      <rect x="16.5" y="11" width="5" height="21.5" fill="#FACC15" />
      <path d="M19 11C15.5 6 10.5 6.4 11.4 9.5C12 11 15.5 11 19 11Z" fill="#FDE047" stroke="#D97706" strokeWidth="1" />
      <path d="M19 11C22.5 6 27.5 6.4 26.6 9.5C26 11 22.5 11 19 11Z" fill="#FDE047" stroke="#D97706" strokeWidth="1" />
    </svg>
  );
}

function HomeWallet3DIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 38" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="8" width="23" height="8" rx="4" fill="#1E40AF" stroke="#93C5FD" strokeWidth="1.1" />
      <rect x="5" y="11.5" width="27" height="20" rx="5.2" fill="#2563EB" stroke="#1D4ED8" strokeWidth="1.4" />
      <rect x="22" y="17.5" width="11" height="8" rx="3.5" fill="#60A5FA" stroke="#E0F2FE" strokeWidth="1.2" />
      <circle cx="26" cy="21.5" r="1.7" fill="#FFFFFF" />
    </svg>
  );
}

function HomeShopCart3DIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#DBEAFE" />
      <path
        d="M10 14H14.5L17.8 29H34.5L37.8 17.5H15.8"
        stroke="#1D4ED8"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M19.5 21.5H35.5M20.5 25.5H34M22.5 17.5V29M27.5 17.5V29M32.2 17.5V29" stroke="#3B82F6" strokeWidth="1.5" />
      <circle cx="19.5" cy="34.5" r="2.5" fill="#1D4ED8" />
      <circle cx="32.5" cy="34.5" r="2.5" fill="#1D4ED8" />
    </svg>
  );
}

function HomeFlame3DIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FEF3C7" />
      <path
        d="M25.5 8C26 14 33.5 17.5 35.5 25.8C36.8 32.8 31.8 40 24 40C16.2 40 11.5 34 12.8 26.8C13.8 22 17 18.8 18.5 15C19.4 18.8 21.8 20 22.2 20C20.4 15 22.8 11 25.5 8Z"
        fill="#F59E0B"
        stroke="#D97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M24.2 21.5C27.2 25.2 29.3 28.4 29 32.3C28.8 35.6 26.5 37.6 24 37.6C21.3 37.6 19.2 35.2 19.6 31.8C19.9 28.8 22.2 26.2 24.2 21.5Z"
        fill="#FDE047"
      />
    </svg>
  );
}

function HomeActivityClock3DIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#DBEAFE" />
      <circle cx="20" cy="20" r="13" stroke="#1D4ED8" strokeWidth="2.4" />
      <path d="M20 12.5V20.5L25 23.8" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 12L10 8M34 12L30 8" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function HomeCommunityPayout3DIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <div className={`rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0 ${className}`}>
      <Wallet className="w-4 h-4 text-[#1D4ED8]" />
    </div>
  );
}



function usePingPongAutoScroll(
  enabled: boolean,
  itemCount: number,
  speedPxPerSec = 26,
  onScrollTopChange?: (scrollTop: number) => void
) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hoverRef = useRef(false);
  const pauseUntilRef = useRef(0);
  const virtualPosRef = useRef(0);
  const lastWrittenRef = useRef(0);
  const onScrollTopChangeRef = useRef(onScrollTopChange);
  onScrollTopChangeRef.current = onScrollTopChange;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !enabled || itemCount === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = 0;
    let direction: 1 | -1 = 1;
    let holdUntil = performance.now() + 900;
    virtualPosRef.current = el.scrollTop;
    lastWrittenRef.current = el.scrollTop;

    const step = (now: number) => {
      const dt = lastTs > 0 ? Math.min(48, Math.max(0, now - lastTs)) / 1000 : 0;
      lastTs = now;

      if (document.hidden || hoverRef.current || now < pauseUntilRef.current) {
        virtualPosRef.current = el.scrollTop;
        lastWrittenRef.current = el.scrollTop;
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 4) {
        rafId = window.requestAnimationFrame(step);
        return;
      }

      if (now < holdUntil) {
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const easeZone = Math.min(72, maxScroll * 0.3);
      const nearestEdgeDist = Math.min(
        virtualPosRef.current,
        maxScroll - virtualPosRef.current
      );
      const edgeT = easeZone > 0 ? Math.max(0, Math.min(1, nearestEdgeDist / easeZone)) : 1;
      const speedFactor = 0.28 + 0.72 * (0.5 - 0.5 * Math.cos(Math.PI * edgeT));

      let nextPos = virtualPosRef.current + direction * speedPxPerSec * speedFactor * dt;

      if (nextPos >= maxScroll) {
        nextPos = maxScroll;
        direction = -1;
        holdUntil = now + 1100;
      } else if (nextPos <= 0) {
        nextPos = 0;
        direction = 1;
        holdUntil = now + 1100;
      }

      virtualPosRef.current = nextPos;
      lastWrittenRef.current = nextPos;
      el.scrollTop = nextPos;
      onScrollTopChangeRef.current?.(nextPos);

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled, itemCount, speedPxPerSec]);

  const scrollHandlers = {
    onPointerEnter: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') {
        hoverRef.current = true;
      }
    },
    onPointerLeave: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') {
        hoverRef.current = false;
        pauseUntilRef.current = performance.now() + 450;
      }
    },
    onTouchStart: () => {
      pauseUntilRef.current = performance.now() + 2600;
    },
    onTouchMove: () => {
      pauseUntilRef.current = performance.now() + 2600;
    },
    onTouchEnd: () => {
      pauseUntilRef.current = performance.now() + 2200;
    },
    onWheel: () => {
      pauseUntilRef.current = performance.now() + 2400;
    },
    onScroll: (e: React.UIEvent<HTMLDivElement>) => {
      const currentTop = e.currentTarget.scrollTop;
      onScrollTopChangeRef.current?.(currentTop);
      if (Math.abs(currentTop - lastWrittenRef.current) > 2.5) {
        virtualPosRef.current = currentTop;
        lastWrittenRef.current = currentTop;
        pauseUntilRef.current = performance.now() + 2400;
      }
    },
  };

  return { scrollRef, scrollHandlers };
}

function HomeActivityOrbIcon({ tx }: { tx: TransactionDoc }) {
  if (tx.type === 'referral_bonus' || tx.type === 'referral_spin') {
    return (
      <div className="w-10 h-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6" aria-hidden="true">
          <circle cx="11.5" cy="10.5" r="3.4" fill="#1D4ED8" />
          <path d="M5.5 21.5C5.5 17.8 8.1 15.8 11.5 15.8C14.9 15.8 17.5 17.8 17.5 21.5" fill="#2563EB" />
          <circle cx="19" cy="11.5" r="2.6" fill="#0EA5E9" />
          <path d="M17.5 20.8C18.2 18.2 19.8 16.8 22.5 16.8" stroke="#0EA5E9" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  if (tx.type === 'daily_spin_cash' || tx.type === 'welcome_spin' || tx.type === 'watch_ad') {
    return (
      <div className="w-10 h-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6" aria-hidden="true">
          <rect x="6" y="7" width="16" height="14" rx="4" fill="#2563EB" />
          <path d="M11.8 11.2L17.4 14L11.8 16.8V11.2Z" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }
  if (
    tx.type === 'welcome_tokens' ||
    tx.type === 'daily_spin_tokens' ||
    tx.type === 'daily_bonus' ||
    tx.type === 'task_reward' ||
    tx.type === 'temu_task_spins'
  ) {
    return (
      <div className="w-10 h-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6" aria-hidden="true">
          <rect x="6.5" y="12" width="15" height="10.5" rx="2.4" fill="#2563EB" />
          <rect x="5.5" y="8.5" width="17" height="4.2" rx="1.5" fill="#1D4ED8" />
          <rect x="12.3" y="8.5" width="3.4" height="14" fill="#FACC15" />
          <path d="M14 8.5C11.5 5 8 5.4 8.8 7.6C9.3 8.5 11.6 8.5 14 8.5Z" fill="#F59E0B" />
          <path d="M14 8.5C16.5 5 20 5.4 19.2 7.6C18.7 8.5 16.4 8.5 14 8.5Z" fill="#F59E0B" />
        </svg>
      </div>
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-[#08246E] border border-blue-200 flex items-center justify-center shrink-0">
      <ActivityTransactionNeonIcon tx={tx} className="w-7 h-7" />
    </div>
  );
}

export function HomeView() {
  const {
    userDoc,
    profileDoc,
    walletDoc,
    transactions,
    unreadCount,
    settings,
    setActiveView,
    navigateToGifts,
    setNotificationsOpen,
  } = useVauls();
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);

  const recentActivities = transactions.slice(0, 15);
  const { scrollRef: activityScrollRef, scrollHandlers: activityScrollHandlers } =
    usePingPongAutoScroll(!ledgerModalOpen, recentActivities.length, 28);

  const [peopleWithdrawals, setPeopleWithdrawals] = useState<CommunityWithdrawalFeedItem[]>([]);
  const [communityLoaded, setCommunityLoaded] = useState(false);

  const WD_ROW_STRIDE = 74;
  const WD_VISIBLE_COUNT = 10;
  const [wdStartIdx, setWdStartIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchCommunityFeed()
      .then((res) => {
        if (cancelled) return;
        setPeopleWithdrawals(res.peopleWithdrawals);
        setCommunityLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCommunityLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleWdScrollTop = React.useCallback((top: number) => {
    const nextStart = Math.max(0, Math.floor(top / WD_ROW_STRIDE) - 2);
    setWdStartIdx((prev) => (prev === nextStart ? prev : nextStart));
  }, []);

  const { scrollRef: peopleWdScrollRef, scrollHandlers: peopleWdScrollHandlers } =
    usePingPongAutoScroll(!ledgerModalOpen && communityLoaded, peopleWithdrawals.length, 28, handleWdScrollTop);

  const visiblePeopleWithdrawals = peopleWithdrawals.slice(wdStartIdx, wdStartIdx + WD_VISIBLE_COUNT);

  const { dateKey } = getUtcDateParts();
  const dailyBonusClaimable = walletDoc?.lastDailyClaimDateKey !== dateKey;
  const displayName = userDoc?.fullName || profileDoc?.displayName || userDoc?.username || 'Member';

  // Side floating Bind Gmail overlay for phone-registered accounts without a bound Gmail yet
  const [gmailInput, setGmailInput] = useState('');
  const [gmailBinding, setGmailBinding] = useState(false);
  const [gmailBindError, setGmailBindError] = useState('');
  const [gmailBindSuccess, setGmailBindSuccess] = useState(false);
  const [gmailOverlayDismissed, setGmailOverlayDismissed] = useState(false);

  const boundGmailAddress = String(userDoc?.recoveryEmail || '').trim().toLowerCase();
  const [gmailLocallyBound, setGmailLocallyBound] = useState(false);

  useEffect(() => {
    if (!userDoc?.uid) return;
    try {
      const dismissed = sessionStorage.getItem(`vauls_bind_gmail_dismissed_${userDoc.uid}`) === '1';
      const boundFlag = localStorage.getItem(`grindbot_gmail_bound_${userDoc.uid}`) === '1';
      setGmailOverlayDismissed(dismissed);
      setGmailLocallyBound(boundFlag);
      if (boundGmailAddress) {
        localStorage.setItem(`grindbot_gmail_bound_${userDoc.uid}`, '1');
        setGmailLocallyBound(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [userDoc?.uid, boundGmailAddress]);

  const needsRecoveryGmail =
    Boolean(userDoc?.uid) &&
    Boolean(userDoc?.email?.endsWith('@phone.gridbot.app')) &&
    !boundGmailAddress &&
    !gmailLocallyBound;

  const showBindGmailSideOverlay =
    Boolean(gmailBindSuccess) || (needsRecoveryGmail && !gmailOverlayDismissed);

  const handleDismissGmailOverlay = () => {
    setGmailOverlayDismissed(true);
    if (userDoc?.uid) {
      try {
        sessionStorage.setItem(`vauls_bind_gmail_dismissed_${userDoc.uid}`, '1');
      } catch {
        // ignore
      }
    }
  };

  const handleBindGmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (boundGmailAddress || gmailLocallyBound) return;
    const clean = gmailInput.trim().toLowerCase();
    if (!/^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$/.test(clean)) {
      setGmailBindError('Please enter a valid @gmail.com address.');
      return;
    }
    setGmailBinding(true);
    setGmailBindError('');
    try {
      await bindRecoveryGmail(clean);
      if (userDoc?.uid) {
        try {
          localStorage.setItem(`grindbot_gmail_bound_${userDoc.uid}`, '1');
        } catch {
          // ignore
        }
      }
      setGmailLocallyBound(true);
      setGmailBindSuccess(true);
      setGmailInput('');
      window.setTimeout(() => {
        setGmailBindSuccess(false);
        setGmailOverlayDismissed(true);
      }, 1400);
    } catch (err) {
      setGmailBindError(parseUserFriendlyError(err));
    } finally {
      setGmailBinding(false);
    }
  };

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden">
      <div className="max-w-xl mx-auto space-y-4 relative z-10">
        {/* Top Header matching Me Section Cobalt Aura */}
        <div className="vauls-me-user-card rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {/* Glowing Animated GrindBot Hero Mascot */}
            <div className="relative w-[72px] h-[72px] sm:w-[82px] sm:h-[82px] shrink-0 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-1 rounded-full bg-sky-400/25 blur-xl"
              />
              <GrindBotMascot className="w-full h-full relative z-10" pose="wave" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="font-display text-[22px] sm:text-[26px] font-black tracking-tight leading-none whitespace-nowrap">
                <span className="text-[#081a36]">Blow</span>
                <span className="text-[#047a3b]">Bot</span>
              </div>
              <p className="text-[12px] sm:text-[13px] font-semibold text-[#334e68] mt-1 truncate">
                Complete Tasks, Earn Rewards!
              </p>
              <div className="mt-2 inline-flex max-w-full items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#027a34] to-[#048c3e] border border-[#6ee7b7]/80 shadow-[0_4px_12px_rgba(4,120,87,0.26)]">
                <HomeCrownIcon className="w-4 h-4 shrink-0" />
                <span className="text-[11px] sm:text-xs text-emerald-50 truncate">
                  Welcome back, <strong className="font-black text-white">{displayName}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Top Right Frosted Circular Customer Service, Bell & Profile Triggers */}
          <div className="flex items-center gap-2 shrink-0 self-start">
            <button
              type="button"
              onClick={() => setActiveView(AppView.CUSTOMER_SERVICE)}
              aria-label="Open Customer Service"
              title="Customer Service"
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_6px_14px_rgba(6,78,59,0.14)] flex items-center justify-center text-[#047a3b] hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              <Headset className="w-5 h-5" />
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notifications"
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_6px_14px_rgba(6,78,59,0.14)] flex items-center justify-center text-[#081a36] hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              <Bell className={`w-5 h-5 text-[#047a3b] ${unreadCount > 0 ? 'grindbot-bell-ring' : ''}`} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 border-2 border-white shadow" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveView(AppView.SETTINGS)}
              aria-label="Open Me profile"
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_6px_14px_rgba(6,78,59,0.14)] flex items-center justify-center text-[#047a3b] hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              <User className="w-5 h-5" />
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
            </button>
          </div>
        </div>

        {/* Optional Live Admin Announcement Banner */}
        {settings.announcementActive && settings.announcementTitle && (
          <div className="vauls-me-glass-card rounded-[20px] px-4 py-3 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4 text-[#1D4ED8]" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-extrabold text-[#08246E]">{settings.announcementTitle}</h2>
              {settings.announcementBody && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {settings.announcementBody}
                </p>
              )}
            </div>
          </div>
        )}

        {/* 3 Frosted White Quick Action Cards Row (Invite Friends | Gifts | Wallet) */}
        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setActiveView(AppView.INVITE_FRIENDS)}
            className="vauls-me-glass-card rounded-[20px] px-2 py-3.5 flex flex-col items-center justify-center gap-2 min-h-[94px] hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <HomeInviteUsers3DIcon className="w-9 h-8" />
            <span className="text-[12.5px] font-extrabold text-[#0A2E87] leading-tight text-center">
              Invite
              <br />
              Friends
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigateToGifts('hub')}
            className="vauls-me-glass-card rounded-[20px] px-2 py-3.5 flex flex-col items-center justify-center gap-2 min-h-[94px] hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <HomeGifts3DBoxIcon className="w-9 h-9" />
            <span className="text-[12.5px] font-extrabold text-[#0A2E87] leading-tight text-center">
              Gifts
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView(AppView.WALLET)}
            className="vauls-me-glass-card rounded-[20px] px-2 py-3.5 flex flex-col items-center justify-center gap-2 min-h-[94px] hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <HomeWallet3DIcon className="w-9 h-9" />
            <span className="text-[12.5px] font-extrabold text-[#0A2E87] leading-tight text-center">
              Wallet
            </span>
          </button>
        </div>



        {/* Daily Streak Bonus Banner Card */}
        <div
          onClick={() => navigateToGifts('streak')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigateToGifts('streak');
            }
          }}
          className="vauls-me-glass-card rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:brightness-[1.02] transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <HomeFlame3DIcon className="w-10 h-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[14px] sm:text-[15px] font-black text-[#08246E] leading-snug">
                {dailyBonusClaimable ? 'Daily Streak Bonus is Ready!' : 'Daily Streak Bonus Active!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigateToGifts('streak');
            }}
            className="vauls-me-primary-pill h-10 px-3.5 rounded-full text-xs font-extrabold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>{dailyBonusClaimable ? 'Claim Bonus' : 'View Streak'}</span>
            <ChevronRight className="w-4 h-4 stroke-[2.6]" />
          </button>
        </div>

        {/* Recent Activity Section (Me-Style Tab + Frosted White Card + Smooth Auto-Scroll) */}
        <section aria-label="Recent Activity">
          <div className="flex items-end justify-between gap-2">
            <div className="vauls-me-section-tab inline-flex items-center gap-2 px-4 py-1.5 rounded-t-xl">
              <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
                RECENT ACTIVITY
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLedgerModalOpen(true)}
              className="mb-1 h-8 px-3 rounded-full bg-white/85 hover:bg-white border border-blue-200 text-xs font-extrabold text-[#08246E] inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-sm transition-colors"
            >
              <span>See All</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#1D4ED8]" />
            </button>
          </div>

          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[22px] rounded-b-[22px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <HomeActivityClock3DIcon className="w-8 h-8 shrink-0" />
              <h2 className="font-display text-lg sm:text-xl font-black text-[#08246E] tracking-tight truncate">
                Recent Activity
              </h2>
            </div>

            {recentActivities.length === 0 ? (
              <div className="py-7 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-100 border border-blue-200 flex items-center justify-center mx-auto text-[#1D4ED8]">
                  <Gift className="w-6 h-6" />
                </div>
                <p className="text-sm font-extrabold text-[#08246E]">No activity recorded yet</p>
                <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
                  Claim your Daily Streak Bonus, spin the Daily Wheel, or invite friends to see your live rewards here!
                </p>
                <button
                  type="button"
                  onClick={() => navigateToGifts('streak')}
                  className="vauls-me-primary-pill px-5 py-2 rounded-full text-xs font-extrabold text-white"
                >
                  Claim Daily Bonus
                </button>
              </div>
            ) : (
              <div className="vauls-activity-scroll-shell">
                <div
                  ref={activityScrollRef}
                  {...activityScrollHandlers}
                  className="vauls-activity-scroll-viewport max-h-[296px] py-0.5 space-y-2.5"
                >
                  {recentActivities.map((tx) => {
                    const isPending = tx.status === 'pending';
                    const isRejected = tx.status === 'rejected';
                    const amountDisplay = formatActivityAmount(tx);

                    return (
                      <button
                        key={tx.txId}
                        type="button"
                        onClick={() => setLedgerModalOpen(true)}
                        className="w-full text-left rounded-[16px] bg-white/85 hover:bg-white border border-blue-200/80 shadow-sm px-3 py-2.5 flex items-center gap-3 cursor-pointer transition-colors"
                      >
                        <HomeActivityOrbIcon tx={tx} />

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[13.5px] sm:text-[14.5px] font-extrabold text-[#08246E] truncate leading-snug">
                            {tx.title}
                          </p>
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isPending ? (
                              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            ) : isRejected ? (
                              <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <span className="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                              </span>
                            )}
                            <span
                              className={`text-[11.5px] font-semibold truncate ${
                                isPending
                                  ? 'text-amber-700'
                                  : isRejected
                                  ? 'text-rose-600'
                                  : 'text-slate-600'
                              }`}
                            >
                              {formatActivityDate(tx.createdAt)} · {formatActivityStatus(tx.status)}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0 leading-tight pl-1">
                          <span
                            className={`block font-mono-num text-[14px] sm:text-[15.5px] font-black tracking-tight whitespace-nowrap ${amountDisplay.toneClass}`}
                          >
                            {amountDisplay.label}
                          </span>
                          {amountDisplay.subLabel && (
                            <span className="block font-mono-num text-[10.5px] font-bold whitespace-nowrap mt-0.5 text-emerald-700">
                              {amountDisplay.subLabel}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* People Withdrawals Section (1,000+ Users · Strictly ₱500 & ₱1,000 via Official GCash & PayMaya Logos) */}
        <section aria-label="People Withdrawals">
          <div className="flex items-end justify-between gap-2">
            <div className="vauls-me-section-tab inline-flex items-center gap-2 px-4 py-1.5 rounded-t-xl">
              <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
                PEOPLE WITHDRAWALS
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveView(AppView.WALLET)}
              className="mb-1 h-8 px-3 rounded-full bg-white/85 hover:bg-white border border-blue-200 text-xs font-extrabold text-[#08246E] inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-sm transition-colors"
            >
              <span>Withdraw</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#1D4ED8]" />
            </button>
          </div>

          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[22px] rounded-b-[22px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <HomeCommunityPayout3DIcon className="w-8 h-8" />
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-black text-[#08246E] tracking-tight truncate">
                    People Withdrawals
                  </h2>
                  <p className="text-[11.5px] text-slate-600 truncate">
                    {peopleWithdrawals.length >= 1000
                      ? '1,000+ users · GCash & PayMaya (₱500 · ₱1,000)'
                      : 'Member payouts via GCash & PayMaya (₱500 · ₱1,000)'}
                  </p>
                </div>
              </div>
            </div>

            {!communityLoaded ? (
              <div className="space-y-2.5">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-[64px] rounded-[16px] bg-blue-100/70 border border-blue-200/70 animate-pulse"
                  />
                ))}
              </div>
            ) : peopleWithdrawals.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-600">
                Recent GCash and PayMaya cashouts will appear here.
              </p>
            ) : (
              <div className="vauls-activity-scroll-shell">
                <div
                  ref={peopleWdScrollRef}
                  {...peopleWdScrollHandlers}
                  className="vauls-activity-scroll-viewport h-[296px] py-0.5 relative"
                >
                  <div
                    className="relative w-full"
                    style={{ height: `${peopleWithdrawals.length * WD_ROW_STRIDE}px` }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 space-y-2.5 will-change-transform"
                      style={{ transform: `translate3d(0, ${wdStartIdx * WD_ROW_STRIDE}px, 0)` }}
                    >
                      {visiblePeopleWithdrawals.map((item) => (
                        <div
                          key={item.id}
                          className="w-full h-[64px] rounded-[16px] bg-white/90 border border-blue-200/80 shadow-sm px-3 flex items-center gap-3"
                        >
                          <PaymentBrandLogo method={item.method} size="sm" />

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[13.5px] sm:text-[14.5px] font-extrabold text-[#08246E] truncate leading-snug">
                              @{item.displayUser}
                            </p>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                              </span>
                              <span className="text-[11.5px] font-semibold text-slate-600 truncate">
                                {item.timeAgoLabel} · {item.method} · {item.statusLabel}
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0 leading-tight pl-1">
                            <span className="block font-mono-num text-[15px] sm:text-[16px] font-black tracking-tight whitespace-nowrap text-[#08246E]">
                              {formatPhpWhole(item.amountCents)}
                            </span>
                            <span className="block text-[10.5px] font-bold whitespace-nowrap mt-0.5 text-emerald-700">
                              Cashout {item.statusLabel}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>



        {/* Full Transaction Ledger Modal ("See All") Portaled to document.body */}
        {ledgerModalOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-[110] bg-[#04123D]/84 gb-smooth-fade flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Complete Activity Ledger"
              onClick={() => setLedgerModalOpen(false)}
            >
              <div
                className="w-full sm:max-w-lg max-h-[86vh] vauls-me-glass-card rounded-t-[28px] sm:rounded-[28px] p-4 sm:p-6 flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-blue-200/80">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RecentActivityHeaderIcon className="w-9 h-9 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="font-display text-lg sm:text-xl font-black text-[#08246E] truncate">
                        Complete Activity Ledger
                      </h3>
                      <p className="text-xs text-slate-600 font-mono-num">
                        {transactions.length} recorded transaction{transactions.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLedgerModalOpen(false)}
                    aria-label="Close complete activity ledger"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100 transition-colors shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="overflow-y-auto flex-1 space-y-2.5 pt-4 pr-0.5">
                  {transactions.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-600">
                      No transactions recorded yet.
                    </p>
                  ) : (
                    transactions.map((tx) => {
                      const isPending = tx.status === 'pending';
                      const isRejected = tx.status === 'rejected';
                      const amountDisplay = formatActivityAmount(tx);
                      return (
                        <div
                          key={tx.txId}
                          className="rounded-[16px] bg-white/90 border border-blue-200/80 px-3 py-3 flex items-center gap-3 shadow-sm"
                        >
                          <HomeActivityOrbIcon tx={tx} />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-sm font-extrabold text-[#08246E] truncate">{tx.title}</p>
                            {tx.description && (
                              <p className="text-[11.5px] text-slate-600 truncate">
                                {tx.description}
                              </p>
                            )}
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {isPending ? (
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              ) : isRejected ? (
                                <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              ) : (
                                <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0">
                                  <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-semibold truncate ${
                                  isPending
                                    ? 'text-amber-700'
                                    : isRejected
                                    ? 'text-rose-600'
                                    : 'text-slate-600'
                                }`}
                              >
                                {formatActivityDate(tx.createdAt)} · {formatActivityStatus(tx.status)}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span
                              className={`block font-mono-num text-sm sm:text-base font-black whitespace-nowrap ${amountDisplay.toneClass}`}
                            >
                              {amountDisplay.label}
                            </span>
                            {amountDisplay.subLabel && (
                              <span className="block font-mono-num text-[11px] font-bold whitespace-nowrap mt-0.5 text-emerald-700">
                                {amountDisplay.subLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Side Floating Bind Gmail Overlay for New / Unbound Phone Accounts */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {showBindGmailSideOverlay && (
                <motion.aside
                  initial={{ opacity: 0, x: 56, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 56, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                  aria-label="Bind Gmail for account recovery"
                  className="fixed right-3 bottom-24 sm:right-5 sm:bottom-6 z-[65] w-[min(320px,calc(100vw-24px))] rounded-[24px] bg-white border border-[#BFDBFE] shadow-[0_18px_48px_rgba(11,30,89,0.28),0_0_0_1px_rgba(34,211,238,0.22)] p-4 overflow-hidden"
                >
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#2563EB] via-[#22D3EE] to-[#1D4ED8]" />

                  {gmailBindSuccess ? (
                    <div className="py-3 flex flex-col items-center text-center gap-2">
                      <div className="w-11 h-11 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-600 shadow-sm">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <p className="font-display text-[15px] font-black text-[#0F1E42]">
                        Bound Successfully!
                      </p>
                      <p className="text-[11.5px] font-medium text-emerald-700 leading-snug">
                        Your Gmail is now saved for free password recovery.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 pt-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] border border-[#BFDBFE] flex items-center justify-center shrink-0 shadow-sm">
                            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                              <path
                                fill="#EA4335"
                                d="M4 7.5V17a1 1 0 0 0 1 1h2.5v-6.6L12 14.8l4.5-3.4V18H19a1 1 0 0 0 1-1V7.5c0-1.1-1.26-1.72-2.13-1.05L12 11 6.13 6.45C5.26 5.78 4 6.4 4 7.5Z"
                              />
                              <path fill="#4285F4" d="M4 7.5V17a1 1 0 0 0 1 1h2.5v-6.6L4 8.75Z" />
                              <path fill="#34A853" d="M16.5 11.4V18H19a1 1 0 0 0 1-1V8.75Z" />
                            </svg>
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display text-[14px] font-black text-[#0F1E42] leading-tight">
                              Bind Gmail
                            </h3>
                            <p className="text-[10.5px] font-bold text-[#165DFC] leading-tight">
                              Free Password Recovery
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleDismissGmailOverlay}
                          aria-label="Close Bind Gmail prompt"
                          className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[11.5px] text-[#475569] leading-relaxed">
                        Bind your Gmail so if you ever forget your password, you can recover your
                        account for free.
                      </p>

                      {gmailBindError && (
                        <p className="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                          {gmailBindError}
                        </p>
                      )}

                      <form onSubmit={(e) => void handleBindGmailSubmit(e)} className="space-y-2">
                        <div className="flex items-center gap-2 rounded-xl bg-[#F4F8FF] border border-[#DBEAFE] focus-within:border-[#2563EB] px-3 py-2 transition-colors">
                          <Mail className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <input
                            type="email"
                            required
                            value={gmailInput}
                            onChange={(e) => {
                              setGmailInput(e.target.value);
                              if (gmailBindError) setGmailBindError('');
                            }}
                            placeholder="Enter your Gmail"
                            className="w-full bg-transparent text-xs font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={gmailBinding}
                          className="w-full h-[38px] rounded-xl bg-gradient-to-b from-[#3F91FF] via-[#1C66F5] to-[#0D4EE0] shadow-[0_8px_18px_rgba(27,102,246,0.34)] text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all disabled:opacity-65 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>{gmailBinding ? 'Binding Gmail...' : 'Bind Gmail'}</span>
                        </button>
                      </form>
                    </div>
                  )}
                </motion.aside>
              )}
            </AnimatePresence>,
            document.body
          )}
      </div>
    </div>
  );
}
