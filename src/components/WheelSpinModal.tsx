import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Gift,
  Loader2,
  Share2,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  formatDateTime,
  formatPhp,
  parseUserFriendlyError,
  timestampToMillis,
} from '../lib/format';
import {
  isSoundMuted,
  playBonusCelebrationChime,
  playClickSfx,
  playErrorSfx,
  playWheelWinFanfare,
  setSoundMuted,
  startSpinTickLoop,
} from '../lib/soundEffects';
import {
  cashoutWheelRewardApi,
  claimVerifiedWheelSpinReward,
  requestServerWheelSpin,
} from '../services/vaulsService';
import { AppView, type PreSpinOutcome } from '../types/vauls';
import { GiftBannerSplash, GiftCoinBurstModal } from './GiftRewardTakeover';

const SPIN_DURATION_MS = 4200;
const WHEEL_CASHOUT_GOAL_CENTS = 2000;

interface WheelSliceSpec {
  index: number;
  label: string;
  subLabel: string;
  fillStart: string;
  fillEnd: string;
  textColor: string;
}

// Clockwise from 12 o'clock matching server.ts WHEEL_SEGMENTS (0..4)
const FIVE_WHEEL_SLICES: readonly WheelSliceSpec[] = [
  {
    index: 0,
    label: 'GRAND',
    subLabel: 'Top Tier',
    fillStart: '#FDE047',
    fillEnd: '#F59E0B',
    textColor: '#0A1026',
  },
  {
    index: 1,
    label: 'MAJOR',
    subLabel: 'High Reward',
    fillStart: '#10B981',
    fillEnd: '#047857',
    textColor: '#FFFFFF',
  },
  {
    index: 2,
    label: 'MAX WIN',
    subLabel: 'Mega Prize',
    fillStart: '#38BDF8',
    fillEnd: '#0284C7',
    textColor: '#FFFFFF',
  },
  {
    index: 3,
    label: 'MEDIUM',
    subLabel: 'Cash Boost',
    fillStart: '#22C55E',
    fillEnd: '#0F766E',
    textColor: '#FFFFFF',
  },
  {
    index: 4,
    label: 'MINI',
    subLabel: 'Instant Cash',
    fillStart: '#334155',
    fillEnd: '#0F172A',
    textColor: '#FFFFFF',
  },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngleDeg);
  const end = polarToCartesian(cx, cy, r, startAngleDeg);
  const largeArcFlag = endAngleDeg - startAngleDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

function formatPesosCompact(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  if (safe === 0) return '0';
  if (safe % 100 === 0) return String(safe / 100);
  return (safe / 100).toFixed(2);
}

function formatCountdownHms(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Crisp animated ambient background layer matching the unaltered emerald/blue/silver wallpaper.
 */
function AnimatedThemeLayer() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      <div className="vauls-theme-backdrop absolute inset-0" />
      <div className="blowbot-ambient-sweep" />
      <span
        className="blowbot-sparkle-dot w-2 h-2 left-[12%] top-[18%]"
        style={{ animationDelay: '0s', animationDuration: '5.4s' }}
      />
      <span
        className="blowbot-sparkle-dot w-2.5 h-2.5 left-[84%] top-[24%]"
        style={{ animationDelay: '1.1s', animationDuration: '6.2s' }}
      />
      <span
        className="blowbot-sparkle-dot w-1.5 h-1.5 left-[20%] top-[76%]"
        style={{ animationDelay: '2.2s', animationDuration: '4.9s' }}
      />
      <span
        className="blowbot-sparkle-dot w-2 h-2 left-[76%] top-[72%]"
        style={{ animationDelay: '0.7s', animationDuration: '5.8s' }}
      />
      <span
        className="blowbot-sparkle-dot w-1.5 h-1.5 left-[48%] top-[10%]"
        style={{ animationDelay: '2.9s', animationDuration: '5.2s' }}
      />
    </div>
  );
}

/**
 * Animated BlowBot Mascot — smiles, waves Hi, winks playfully, and greets the user by name.
 */
function BlowBotGreetingMascot({ firstName }: { firstName: string }) {
  const greetings = useMemo(
    () => [
      `Hi ${firstName}! Goodluck!`,
      `Smile & Spin, ${firstName}!`,
      `₱20 waits for you!`,
      `Goodluck, ${firstName}! ;)`,
    ],
    [firstName]
  );
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIdx((prev) => (prev + 1) % greetings.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [greetings.length]);

  return (
    <div className="flex items-center justify-center gap-2.5 px-2 select-none">
      {/* Animated Waving, Smiling & Winking Robot */}
      <div className="relative w-16 h-16 sm:w-[70px] sm:h-[70px] shrink-0 blowbot-mascot-bob">
        <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_8px_18px_rgba(16,185,129,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="bbHeadGrad" x1="15%" y1="10%" x2="85%" y2="90%">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="55%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
            <linearGradient id="bbScreenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#042F2E" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <linearGradient id="bbTrimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>

          {/* Antenna */}
          <line x1="60" y1="18" x2="60" y2="30" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
          <circle cx="60" cy="14" r="6" fill="url(#bbTrimGrad)" />
          <circle cx="58" cy="12" r="2" fill="#FFFFFF" opacity="0.9" />

          {/* Waving Right Arm */}
          <g className="grindbot-mascot-wave" style={{ transformOrigin: '92px 84px' }}>
            <path d="M90 84 Q104 72 106 54" stroke="#E2E8F0" strokeWidth="9" strokeLinecap="round" fill="none" />
            <circle cx="106" cy="51" r="7" fill="url(#bbTrimGrad)" stroke="#FFFFFF" strokeWidth="2" />
          </g>

          {/* Left Arm */}
          <path d="M30 84 Q18 90 16 100" stroke="#CBD5E1" strokeWidth="8.5" strokeLinecap="round" fill="none" />
          <circle cx="16" cy="102" r="6" fill="#94A3B8" stroke="#FFFFFF" strokeWidth="1.5" />

          {/* Rounded Torso */}
          <rect x="34" y="80" width="52" height="30" rx="14" fill="url(#bbHeadGrad)" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="60" cy="95" r="8" fill="#042F2E" stroke="#34D399" strokeWidth="2" />
          <text x="60" y="99" textAnchor="middle" fill="#6EE7B7" fontSize="10" fontWeight="900">B</text>

          {/* Ear Pods */}
          <rect x="19" y="45" width="9" height="22" rx="4.5" fill="url(#bbTrimGrad)" />
          <rect x="92" y="45" width="9" height="22" rx="4.5" fill="url(#bbTrimGrad)" />

          {/* Robot Head */}
          <rect x="26" y="28" width="68" height="52" rx="22" fill="url(#bbHeadGrad)" stroke="#FFFFFF" strokeWidth="2.5" />

          {/* Face Screen */}
          <rect x="33" y="36" width="54" height="36" rx="14" fill="url(#bbScreenGrad)" stroke="url(#bbTrimGrad)" strokeWidth="2" />

          {/* Left Eye (normal bright eye) */}
          <ellipse cx="49" cy="51" rx="5.2" ry="6.2" fill="#34D399" />
          <circle cx="47.5" cy="48.5" r="2" fill="#FFFFFF" />

          {/* Right Eye (playful animated wink) */}
          <g className="blowbot-mascot-wink">
            <ellipse cx="71" cy="51" rx="5.2" ry="6.2" fill="#38BDF8" />
            <circle cx="69.5" cy="48.5" r="2" fill="#FFFFFF" />
          </g>

          {/* Rosy Cheeks */}
          <ellipse cx="42" cy="59" rx="4" ry="2.2" fill="#F472B6" opacity="0.55" />
          <ellipse cx="78" cy="59" rx="4" ry="2.2" fill="#F472B6" opacity="0.55" />

          {/* Big Happy Smile */}
          <path
            d="M50 61 Q60 69 70 61"
            stroke="#6EE7B7"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </div>

      {/* Personalized Speech Bubble */}
      <div
        key={idx}
        className="relative max-w-[230px] px-3.5 py-2 rounded-2xl bg-[#021226]/82 border border-emerald-300/60 shadow-[0_8px_24px_rgba(2,10,28,0.65)] blowbot-bubble-pop"
      >
        <span
          aria-hidden="true"
          className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rotate-45 bg-[#021226]/82 border-l border-b border-emerald-300/60"
        />
        <p className="relative z-10 text-xs sm:text-[13px] font-black text-white leading-tight tracking-tight">
          {greetings[idx]}
        </p>
        <p className="relative z-10 text-[10px] font-bold text-emerald-300 mt-0.5 flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5" />
          <span>BlowBot wishes you luck!</span>
        </p>
      </div>
    </div>
  );
}

/**
 * Shared styled modal wrapper using the exact animated emerald/blue/silver wallpaper.
 */
function CrispThemedPopup({
  children,
  ariaLabel,
  zClass = 'z-[72]',
  maxWidth = 'max-w-sm',
  onClose,
}: {
  children: React.ReactNode;
  ariaLabel: string;
  zClass?: string;
  maxWidth?: string;
  onClose: () => void;
}) {
  return (
    <div
      className={`fixed inset-0 ${zClass} flex items-center justify-center p-4 gb-smooth-fade overflow-y-auto`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-[#010b16]/72"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full ${maxWidth} rounded-[28px] overflow-hidden border border-emerald-300/60 shadow-[0_26px_70px_rgba(0,0,0,0.85)] gb-spring-modal max-h-[90vh] flex flex-col`}
      >
        {/* Crisp unaltered emerald/blue/silver banner image backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none overflow-hidden"
        >
          <div className="vauls-theme-backdrop absolute inset-0" />
          <div className="blowbot-ambient-sweep" />
          <div className="absolute inset-0 bg-[#021226]/52" />
        </div>
        <div className="relative z-10 p-5 sm:p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function WheelSpinModal() {
  const {
    firebaseUser,
    userDoc,
    profileDoc,
    walletDoc,
    campaignState,
    spinBalance,
    referralsInvited,
    wheelSpins,
    wheelPayoutHistory,
    wheelRoundResetAtMs,
    wheelModalOpen,
    setWheelModalOpen,
    wheelShowWelcomeIntro,
    setWheelShowWelcomeIntro,
    navigateToTemuTaskFullscreen,
    setActiveView,
    setGiftsEntryMode,
    refreshAuthUser,
    pushToast,
  } = useVauls();

  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelRotationDeg, setWheelRotationDeg] = useState(0);
  const [lockedOutcome, setLockedOutcome] = useState<PreSpinOutcome | null>(null);
  const [celebrationOutcome, setCelebrationOutcome] = useState<PreSpinOutcome | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [isRetryingClaim, setIsRetryingClaim] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Interactive Modal States
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [outOfSpinsModalOpen, setOutOfSpinsModalOpen] = useState(false);
  const [cashoutBlockerOpen, setCashoutBlockerOpen] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);
  const [autoWinCongrats, setAutoWinCongrats] = useState<{
    amountCents: number;
    completedAtIso: string;
  } | null>(null);
  const [welcomeStep, setWelcomeStep] = useState<'banner' | 'gift'>('banner');

  const actualCumulativeCents = Math.min(
    WHEEL_CASHOUT_GOAL_CENTS,
    Math.max(0, spinBalance?.cumulativeWheelRewardCents ?? 0)
  );
  const [displayCents, setDisplayCents] = useState<number>(actualCumulativeCents);
  const displayCentsRef = useRef<number>(actualCumulativeCents);

  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const expiryTriggeredRef = useRef<number>(0);

  const settleTimerRef = useRef<number | null>(null);
  const stopTickLoopRef = useRef<(() => void) | null>(null);
  const currentRotationRef = useRef(0);

  const availableSpins = spinBalance?.availableSpins ?? 0;
  const firstName = useMemo(() => {
    const raw = (userDoc?.fullName || profileDoc?.displayName || userDoc?.username || 'Friend').trim();
    const token = raw.split(/\s+/)[0] || 'Friend';
    return token.length > 14 ? token.slice(0, 14) : token;
  }, [userDoc?.fullName, profileDoc?.displayName, userDoc?.username]);

  const referralCode = userDoc?.referralCode || '';
  const referralLink = useMemo(() => {
    if (typeof window === 'undefined' || !referralCode) return '';
    return `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`;
  }, [referralCode]);

  const sortedInvitedUsers = useMemo(() => {
    return [...referralsInvited].sort(
      (a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)
    );
  }, [referralsInvited]);

  const recentWheelWins = useMemo(() => {
    return [...wheelSpins]
      .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt))
      .slice(0, 6);
  }, [wheelSpins]);

  useEffect(() => {
    if (wheelModalOpen) {
      setMuted(isSoundMuted());
      setNowTickMs(Date.now());
      if (wheelShowWelcomeIntro) {
        setWelcomeStep('banner');
      }
    } else {
      setInviteModalOpen(false);
      setOutOfSpinsModalOpen(false);
      setCashoutBlockerOpen(false);
      setAutoWinCongrats(null);
      setCelebrationOutcome(null);
    }
  }, [wheelModalOpen, wheelShowWelcomeIntro]);

  // Smooth odometer animation for meter
  useEffect(() => {
    const from = displayCentsRef.current;
    const to = actualCumulativeCents;
    if (from === to) return;

    if (to < from) {
      displayCentsRef.current = to;
      setDisplayCents(to);
      return;
    }

    const durationMs = 780;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(from + (to - from) * eased);
      displayCentsRef.current = val;
      setDisplayCents(val);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        displayCentsRef.current = to;
        setDisplayCents(to);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [actualCumulativeCents]);

  // Live 1s countdown
  useEffect(() => {
    if (!wheelModalOpen) return;
    if (campaignState?.status !== 'active' || !campaignState.expiresAtMs) return;

    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTickMs(now);
      if (
        campaignState.expiresAtMs > 0 &&
        now >= campaignState.expiresAtMs &&
        expiryTriggeredRef.current !== campaignState.expiresAtMs
      ) {
        expiryTriggeredRef.current = campaignState.expiresAtMs;
        void refreshAuthUser()
          .then(() => {
            pushToast(
              'info',
              '24-Hour Redeem Coins Round Reset',
              'Your round restarted back to 0 / 20 with 5 fresh free spins!'
            );
          })
          .catch(() => {});
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    wheelModalOpen,
    campaignState?.status,
    campaignState?.expiresAtMs,
    refreshAuthUser,
    pushToast,
  ]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      stopTickLoopRef.current?.();
      stopTickLoopRef.current = null;
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) {
      playClickSfx();
    }
  };

  const closeModal = () => {
    if (isSpinning || isRetryingClaim || cashingOut) return;
    stopTickLoopRef.current?.();
    stopTickLoopRef.current = null;
    setCelebrationOutcome(null);
    setClaimError(null);
    setInviteModalOpen(false);
    setOutOfSpinsModalOpen(false);
    setCashoutBlockerOpen(false);
    setAutoWinCongrats(null);
    setWheelShowWelcomeIntro(false);
    setWheelModalOpen(false);
  };

  const triggerAutoCashoutAndRestart = useCallback(async () => {
    if (cashingOut) return;
    setCashingOut(true);
    try {
      const res = await cashoutWheelRewardApi();
      setCelebrationOutcome(null);
      setCashoutBlockerOpen(false);
      playBonusCelebrationChime(muted);
      setAutoWinCongrats({
        amountCents: res.cashedOutCents,
        completedAtIso: new Date().toISOString(),
      });
      pushToast(
        'success',
        'Congratulations! ₱20.00 Won!',
        '₱20.00 credited to your Wallet and your wheel automatically restarted to 0 / 20 with 5 fresh spins!'
      );
    } catch (err) {
      playErrorSfx();
      const friendly = parseUserFriendlyError(err);
      pushToast('error', 'Cash Out Unavailable', friendly);
    } finally {
      setCashingOut(false);
    }
  }, [cashingOut, muted, pushToast]);

  const commitWheelReward = useCallback(
    async (outcome: PreSpinOutcome) => {
      if (!firebaseUser) return;
      setClaimError(null);
      try {
        await claimVerifiedWheelSpinReward(firebaseUser.uid, outcome);
        playWheelWinFanfare();
        const projectedTotal = Math.min(
          WHEEL_CASHOUT_GOAL_CENTS,
          actualCumulativeCents + outcome.rewardCents
        );
        if (projectedTotal >= WHEEL_CASHOUT_GOAL_CENTS) {
          await triggerAutoCashoutAndRestart();
        } else {
          setCelebrationOutcome(outcome);
          pushToast(
            'success',
            `${outcome.segmentLabel} +${formatPhp(outcome.rewardCents)}!`,
            'Added to your Redeem Coins meter. Reach ₱20.00 to win!'
          );
        }
      } catch (err) {
        playErrorSfx();
        const friendly = parseUserFriendlyError(err);
        if (friendly.toLowerCase().includes('expired')) {
          void refreshAuthUser().catch(() => {});
        }
        setClaimError(friendly);
      } finally {
        setIsSpinning(false);
        setIsRetryingClaim(false);
      }
    },
    [firebaseUser, actualCumulativeCents, triggerAutoCashoutAndRestart, pushToast, refreshAuthUser]
  );

  const handleSpin = async () => {
    if (!firebaseUser || isSpinning || isRetryingClaim || cashingOut) return;

    if (availableSpins <= 0) {
      playClickSfx();
      setOutOfSpinsModalOpen(true);
      return;
    }

    playClickSfx();
    setClaimError(null);
    setCelebrationOutcome(null);
    setOutOfSpinsModalOpen(false);
    setIsSpinning(true);

    try {
      const outcome = await requestServerWheelSpin();
      setLockedOutcome(outcome);

      const desiredOffsetMod = (360 - ((outcome.segmentIndex * 72) % 360)) % 360;
      const currentMod = ((currentRotationRef.current % 360) + 360) % 360;
      const deltaMod = (desiredOffsetMod - currentMod + 360) % 360;
      const nextAngle = currentRotationRef.current + 5 * 360 + deltaMod;

      currentRotationRef.current = nextAngle;
      setWheelRotationDeg(nextAngle);

      stopTickLoopRef.current?.();
      stopTickLoopRef.current = startSpinTickLoop(SPIN_DURATION_MS);

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        stopTickLoopRef.current?.();
        stopTickLoopRef.current = null;
        void commitWheelReward(outcome);
      }, SPIN_DURATION_MS + 80);
    } catch (err) {
      playErrorSfx();
      setIsSpinning(false);
      const friendly = parseUserFriendlyError(err);
      if (friendly.toLowerCase().includes('expired')) {
        void refreshAuthUser().catch(() => {});
      }
      if (friendly.toLowerCase().includes('completed') || availableSpins <= 0) {
        setOutOfSpinsModalOpen(true);
      } else {
        pushToast('error', 'Unable to Spin', friendly);
      }
    }
  };

  const handleRetryClaim = () => {
    if (!lockedOutcome || isRetryingClaim) return;
    setIsRetryingClaim(true);
    void commitWheelReward(lockedOutcome);
  };

  const handleCashOutClick = async () => {
    if (isSpinning || isRetryingClaim || cashingOut) return;
    playClickSfx();
    if (actualCumulativeCents < WHEEL_CASHOUT_GOAL_CENTS) {
      setCashoutBlockerOpen(true);
      return;
    }
    await triggerAutoCashoutAndRestart();
  };

  const handleGoToTasks = () => {
    playClickSfx();
    stopTickLoopRef.current?.();
    stopTickLoopRef.current = null;
    setCelebrationOutcome(null);
    setOutOfSpinsModalOpen(false);
    navigateToTemuTaskFullscreen();
  };

  const handleCopyInviteLink = async () => {
    if (!referralLink) return;
    playClickSfx();
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopiedInvite(true);
      pushToast(
        'success',
        'Invite Link Copied!',
        'Share it with friends to earn +1 Spin per registration.'
      );
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      pushToast('error', 'Copy Failed', 'Please select and copy your referral link manually.');
    }
  };

  const handleNativeShare = async () => {
    if (!referralLink) return;
    playClickSfx();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Win ₱20 on BlowBot!',
          text: 'Register with my invite link to help unlock spins and earn cash rewards!',
          url: referralLink,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopyInviteLink();
  };

  if (!wheelModalOpen) return null;

  const isCashoutUnlocked = actualCumulativeCents >= WHEEL_CASHOUT_GOAL_CENTS;
  const displayRemainingCents = Math.max(0, WHEEL_CASHOUT_GOAL_CENTS - displayCents);
  const progressPct = Math.min(100, (displayCents / WHEEL_CASHOUT_GOAL_CENTS) * 100);
  const expiresAtMs =
    campaignState?.status === 'active' && campaignState.campaignType === 'redeem_coins'
      ? campaignState.expiresAtMs
      : 0;
  const remainingExpiryMs = expiresAtMs > 0 ? Math.max(0, expiresAtMs - nowTickMs) : 0;

  return (
    <div
      className="fixed inset-0 z-50 w-screen h-screen overflow-y-auto flex flex-col gb-smooth-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Redeem Coins ₱20 Spin Wheel"
    >
      {/* FULLSCREEN CRISP EMERALD/BLUE/SILVER ANIMATED WALLPAPER */}
      <AnimatedThemeLayer />

      {/* MAIN FULLSCREEN FOREGROUND */}
      <div className="relative z-10 flex-1 w-full max-w-[480px] mx-auto px-3.5 pt-3 pb-5 flex flex-col justify-between gap-2.5">
        {/* TOP ACTION BAR: Mute, Invite, Cash Out, Close */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute spin sound effects' : 'Mute spin sound effects'}
            className="w-9 h-9 rounded-full bg-[#021226]/78 hover:bg-[#052340] border border-emerald-300/50 flex items-center justify-center text-emerald-100 shrink-0 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-300" />
            )}
          </button>

          <div className="flex-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setInviteModalOpen(true);
              }}
              className="relative min-h-[38px] px-3 rounded-full bg-gradient-to-r from-emerald-500/85 via-teal-500/85 to-cyan-500/85 hover:brightness-110 border border-emerald-100/70 text-[#021226] text-xs font-black flex items-center justify-center gap-1.5 shadow-[0_6px_18px_rgba(16,185,129,0.45)] cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Invite</span>
              {sortedInvitedUsers.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#021226] text-emerald-300 text-[10px] font-mono-num font-black">
                  {sortedInvitedUsers.length}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={isSpinning || cashingOut}
              onClick={() => void handleCashOutClick()}
              className={`relative min-h-[38px] px-3 rounded-full bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 hover:brightness-105 border border-white/80 text-[#021226] text-xs font-black flex items-center justify-center gap-1.5 shadow-[0_6px_18px_rgba(250,204,21,0.45)] cursor-pointer disabled:opacity-65 ${
                isCashoutUnlocked ? 'ring-2 ring-white' : ''
              }`}
            >
              {cashingOut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wallet className="w-3.5 h-3.5" />
              )}
              <span>Cash Out</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isSpinning || isRetryingClaim || cashingOut}
            onClick={closeModal}
            aria-label="Close Spin Wheel"
            className="w-9 h-9 rounded-full bg-[#021226]/78 hover:bg-[#052340] border border-emerald-300/50 flex items-center justify-center text-white shrink-0 disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PROGRESS BAR & TITLE */}
        <div className="space-y-1.5 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#021226]/72 border border-emerald-300/45 text-[10px] font-black uppercase tracking-widest text-emerald-300">
            <Sparkles className="w-3 h-3" />
            <span>BlowBot · Redeem Coins ₱20</span>
          </div>

          <div className="relative w-full h-9 rounded-full bg-[#021226]/86 border-2 border-emerald-300/65 overflow-hidden flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 transition-[width] duration-700 ease-out gb-meter-shine"
              style={{ width: `${progressPct}%` }}
            />
            <span className="relative z-10 font-mono-num text-sm sm:text-base font-black text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tracking-wide">
              ₱{formatPesosCompact(displayCents)} / ₱20
            </span>
          </div>

          <p
            className={`text-xs sm:text-sm font-black tracking-tight drop-shadow ${
              isCashoutUnlocked ? 'text-amber-300' : 'text-white'
            }`}
          >
            {isCashoutUnlocked
              ? 'Congratulations! ₱20.00 Unlocked!'
              : `Only ₱${formatPesosCompact(displayRemainingCents)} more to win ₱20.00!`}
          </p>
        </div>

        {/* ANIMATED WAVING, SMILING & WINKING BLOWBOT MASCOT */}
        <BlowBotGreetingMascot firstName={firstName} />

        {/* LIVE 5-SLICE ROTATING SPIN WHEEL */}
        <div className="relative mx-auto w-[min(86vw,340px)] aspect-square flex items-center justify-center my-auto">
          {/* Ambient glow halo behind wheel */}
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-full bg-gradient-to-br from-emerald-400/30 via-cyan-400/20 to-amber-300/25 blowbot-corner-glow"
          />

          {/* Metallic outer rim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-[5px] border-emerald-200/80 shadow-[0_18px_46px_rgba(0,0,0,0.75),0_0_32px_rgba(16,185,129,0.38)]"
          />

          {/* Top 12 o'clock Shield Pointer */}
          <div
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-4 z-30 w-11 h-12 flex items-start justify-center"
            aria-hidden="true"
          >
            <svg viewBox="0 0 44 48" className="w-full h-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]">
              <defs>
                <linearGradient id="bbPtrGold" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="55%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
              </defs>
              <path
                d="M6 5 L38 5 L38 24 L22 44 L6 24 Z"
                fill="url(#bbPtrGold)"
                stroke="#FFFFFF"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M13 11 L31 11 L31 22 L22 34 L13 22 Z" fill="#047857" />
            </svg>
          </div>

          {/* Rotating Wheel Disc */}
          <div
            className="w-[95%] h-[95%] rounded-full overflow-hidden shadow-[inset_0_0_20px_rgba(2,10,28,0.85)]"
            style={{
              transform: `rotate(${wheelRotationDeg}deg)`,
              transition: `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.88, 0.14, 1)`,
              willChange: 'transform',
            }}
          >
            <svg viewBox="0 0 320 320" className="w-full h-full block">
              <defs>
                {FIVE_WHEEL_SLICES.map((slice) => (
                  <linearGradient
                    key={slice.index}
                    id={`bbWheelSlice_${slice.index}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor={slice.fillStart} />
                    <stop offset="100%" stopColor={slice.fillEnd} />
                  </linearGradient>
                ))}
              </defs>

              <circle cx="160" cy="160" r="158" fill="#021226" stroke="#E2E8F0" strokeWidth="3.5" />

              {FIVE_WHEEL_SLICES.map((slice) => {
                const centerAngle = slice.index * 72;
                const startAngle = centerAngle - 36;
                const endAngle = centerAngle + 36;
                const pathD = describeSlicePath(160, 160, 152, startAngle, endAngle);
                return (
                  <g key={slice.index}>
                    <path
                      d={pathD}
                      fill={`url(#bbWheelSlice_${slice.index})`}
                      stroke="#E2E8F0"
                      strokeWidth="2.4"
                    />
                    <g transform={`rotate(${centerAngle} 160 160)`}>
                      <text
                        x="160"
                        y="56"
                        textAnchor="middle"
                        fill={slice.textColor}
                        fontSize="17"
                        fontWeight="900"
                        letterSpacing="0.05em"
                      >
                        {slice.label}
                      </text>
                      <text
                        x="160"
                        y="74"
                        textAnchor="middle"
                        fill={slice.textColor}
                        fillOpacity="0.92"
                        fontSize="9.8"
                        fontWeight="800"
                      >
                        {slice.subLabel}
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* CENTER SPIN BUTTON */}
          <button
            type="button"
            disabled={isSpinning || isRetryingClaim || cashingOut}
            onClick={() => void handleSpin()}
            aria-label={`Spin wheel (${availableSpins} left)`}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[33%] h-[33%] rounded-full border-[4px] border-white bg-[radial-gradient(circle_at_32%_28%,#6EE7B7_0%,#059669_58%,#022C22_100%)] shadow-[0_0_28px_rgba(52,211,153,0.85),inset_0_2px_6px_rgba(255,255,255,0.75)] hover:brightness-110 active:scale-95 transition-transform flex flex-col items-center justify-center text-white cursor-pointer disabled:opacity-70"
          >
            <span className="text-xl sm:text-2xl font-black italic tracking-wider leading-none drop-shadow">
              {isSpinning ? '...' : 'SPIN'}
            </span>
            <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-100 mt-1 font-mono-num leading-none drop-shadow">
              {isSpinning ? 'Spinning' : `${availableSpins} left`}
            </span>
          </button>

          {/* Animated Hand Pointer */}
          {availableSpins > 0 && !isSpinning && !wheelShowWelcomeIntro && (
            <div
              className="pointer-events-none absolute left-[57%] top-[56%] z-30 w-[22%] aspect-square gb-hand-point drop-shadow-[0_6px_14px_rgba(0,0,0,0.8)]"
              aria-hidden="true"
            >
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <path
                  d="M14 10 C11 10 9 13 11 16 L24 31 L18 33 C14 34 13 39 17 42 L31 53 C35 56 41 55 45 51 L54 42 C57 38 56 32 52 29 L33 17 C29 14 25 17 26 20 L18 11 C17 10 15.5 10 14 10 Z"
                  fill="#FFFFFF"
                  stroke="#021226"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                <circle cx="15" cy="14" r="3" fill="#34D399" opacity="0.7" />
              </svg>
            </div>
          )}
        </div>

        {/* Claim Retry Banner */}
        {claimError && (
          <div className="rounded-2xl bg-rose-950/92 border border-rose-400 p-3 text-center space-y-2 shadow-2xl gb-spring-modal">
            <p className="text-xs font-bold text-rose-100">{claimError}</p>
            <button
              type="button"
              onClick={handleRetryClaim}
              disabled={isRetryingClaim}
              className="px-4 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-xs font-black text-white"
            >
              {isRetryingClaim ? 'Retrying...' : 'Retry Recording Spin'}
            </button>
          </div>
        )}

        {/* BOTTOM FOOTER: Timer + Completed ₱20 Wins Shortcut */}
        <div className="flex items-center justify-between gap-2 pt-1">
          {expiresAtMs > 0 ? (
            <div className="px-3 py-1 rounded-full bg-[#021226]/78 border border-emerald-300/45 inline-flex items-center gap-1.5 shadow">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-mono-num text-[11px] font-extrabold text-white whitespace-nowrap">
                {formatCountdownHms(remainingExpiryMs)}
              </span>
            </div>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={() => {
              playClickSfx();
              setInviteModalOpen(true);
            }}
            className="px-3 py-1 rounded-full bg-[#021226]/78 hover:bg-[#062138] border border-emerald-300/45 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-200 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300" />
            <span>{wheelPayoutHistory.length} Won ₱20</span>
          </button>
        </div>
      </div>

      {/* ================================================================
          MODAL A: INVITE FRIENDS & ₱20 REWARDS HISTORY (THEMED)
         ================================================================ */}
      {inviteModalOpen && (
        <CrispThemedPopup
          ariaLabel="Invite Friends & Earned Spins"
          maxWidth="max-w-md"
          zClass="z-[72]"
          onClose={() => setInviteModalOpen(false)}
        >
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setInviteModalOpen(false)}
              aria-label="Close Invite modal"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#021226]/70 hover:bg-[#021226] border border-emerald-300/50 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-[#021226] shrink-0 shadow-lg">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-black text-white">
                  Invite Friends (+1 Spin Each)
                </h3>
                <p className="text-xs text-emerald-100/90">
                  Invite spins reward ₱0.90–₱2.00 on MINI &amp; MAJOR!
                </p>
              </div>
            </div>

            {/* Stats Summary */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-[#021226]/75 border border-emerald-300/35 p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-emerald-200">Invited</p>
                <p className="font-mono-num text-xl font-black text-white mt-0.5">
                  {wheelRoundResetAtMs > 0
                    ? sortedInvitedUsers.length
                    : Math.max(walletDoc?.totalInvited ?? 0, sortedInvitedUsers.length)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#021226]/75 border border-emerald-300/35 p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-emerald-200">Spins Got</p>
                <p className="font-mono-num text-xl font-black text-amber-300 mt-0.5">
                  +{spinBalance?.referralSpinsEarned ?? 0}
                </p>
              </div>
              <div className="rounded-2xl bg-[#021226]/75 border border-amber-300/45 p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-amber-200">₱20 Won</p>
                <p className="font-mono-num text-xl font-black text-emerald-300 mt-0.5">
                  {wheelPayoutHistory.length}
                </p>
              </div>
            </div>

            {/* Referral Link Box */}
            <div className="rounded-2xl bg-[#021226]/78 border border-emerald-300/40 p-3 space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-200">
                Your Referral Link
              </p>
              <input
                type="text"
                readOnly
                value={referralLink}
                aria-label="Your referral link"
                className="w-full min-h-[40px] px-3 rounded-xl bg-black/45 border border-emerald-300/35 text-xs font-mono-num text-white select-all"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  className="min-h-[40px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-105 text-xs font-black text-[#021226] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedInvite ? 'Copied!' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="min-h-[40px] rounded-xl bg-gradient-to-r from-amber-300 to-yellow-400 hover:brightness-105 text-xs font-black text-[#021226] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share Link</span>
                </button>
              </div>
            </div>

            {/* Active-Round Invite Record */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-200">
                  Invite Record ({sortedInvitedUsers.length})
                </p>
              </div>
              {sortedInvitedUsers.length === 0 ? (
                <div className="rounded-2xl bg-[#021226]/72 border border-emerald-300/25 p-3.5 text-center">
                  <p className="text-xs text-emerald-100/85">
                    No invites in this round yet. Share your link to earn extra spins!
                  </p>
                </div>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {sortedInvitedUsers.map((ref) => (
                    <div
                      key={ref.referredUid}
                      className="rounded-xl bg-[#021226]/78 border border-emerald-300/30 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">@{ref.referredUsername}</p>
                        <p className="text-[10px] text-emerald-200/80">
                          {formatDateTime(ref.createdAt)}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 font-mono-num text-[10px] font-black text-amber-300 shrink-0">
                        +{ref.spinsGranted ?? 1} Spin
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Completed ₱20 Rewards History (Always Preserved with Date & Time) */}
            {wheelPayoutHistory.length > 0 && (
              <div className="rounded-2xl bg-[#021226]/82 border border-amber-300/45 p-3 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Completed ₱20 Rewards ({wheelPayoutHistory.length})</span>
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {wheelPayoutHistory.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-white/8 border border-emerald-200/20 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-[11px] font-mono-num text-emerald-100 truncate">
                        {formatDateTime(item.completedAtIso || item.completedAtMs)}
                      </span>
                      <span className="font-mono-num font-black text-amber-300 shrink-0">
                        +{formatPhp(item.amountCents || 2000)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Spin History */}
            {recentWheelWins.length > 0 && (
              <div className="rounded-2xl bg-[#021226]/72 border border-emerald-300/25 p-3 space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-200">
                  Recent Spin Results
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {recentWheelWins.map((spin) => (
                    <div
                      key={spin.spinId}
                      className="rounded-lg bg-black/40 px-2.5 py-1.5 flex items-center justify-between gap-1 text-[11px]"
                    >
                      <span className="font-bold text-white truncate">{spin.segmentLabel}</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        +{formatPhp(spin.rewardCents)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CrispThemedPopup>
      )}

      {/* ================================================================
          MODAL B: OUT OF SPINS (THEMED)
         ================================================================ */}
      {outOfSpinsModalOpen && (
        <CrispThemedPopup
          ariaLabel="Unlock More Free Spins"
          zClass="z-[74]"
          onClose={() => setOutOfSpinsModalOpen(false)}
        >
          <div className="text-center space-y-4">
            <button
              type="button"
              onClick={() => setOutOfSpinsModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#021226]/70 hover:bg-[#021226] border border-emerald-300/50 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border border-amber-300/60 flex items-center justify-center mx-auto">
              <Gift className="w-8 h-8 text-amber-300" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                0 Spins Left
              </p>
              <h3 className="font-display text-2xl font-black text-white">
                Unlock More Spins!
              </h3>
              <p className="text-xs text-emerald-100/90 leading-relaxed">
                Progress:{' '}
                <strong className="text-amber-300 font-mono-num">
                  ₱{formatPesosCompact(actualCumulativeCents)} / ₱20
                </strong>
                . Invite friends for <strong className="text-white">+1 Spin</strong> each or complete the task for <strong className="text-white">+5 Spins</strong>!
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  setOutOfSpinsModalOpen(false);
                  setInviteModalOpen(true);
                }}
                className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-105 text-[#021226] text-xs font-black inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Invite Friends (+1 Spin Each)</span>
              </button>
              <button
                type="button"
                onClick={handleGoToTasks}
                className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 hover:brightness-105 text-[#021226] text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <span>Go to Task (+5 Spins)</span>
                <ArrowRight className="w-4 h-4 stroke-[2.6]" />
              </button>
            </div>
          </div>
        </CrispThemedPopup>
      )}

      {/* ================================================================
          MODAL C: CASH OUT PROGRESS (THEMED)
         ================================================================ */}
      {cashoutBlockerOpen && (
        <CrispThemedPopup
          ariaLabel="Reach ₱20 to Cash Out"
          zClass="z-[74]"
          onClose={() => setCashoutBlockerOpen(false)}
        >
          <div className="text-center space-y-4">
            <button
              type="button"
              onClick={() => setCashoutBlockerOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#021226]/70 hover:bg-[#021226] border border-emerald-300/50 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-16 h-16 rounded-2xl bg-emerald-400/20 border border-emerald-300/55 flex items-center justify-center mx-auto">
              <Wallet className="w-8 h-8 text-amber-300" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                Keep Spinning to Reach ₱20
              </p>
              <h3 className="font-display text-2xl font-black text-white">
                {formatPhp(actualCumulativeCents)}{' '}
                <span className="text-emerald-300 text-base font-bold">/ ₱20.00</span>
              </h3>
              <p className="text-xs text-emerald-100/90 leading-relaxed">
                Collect{' '}
                <strong className="text-amber-300 font-mono-num">
                  {formatPhp(Math.max(0, WHEEL_CASHOUT_GOAL_CENTS - actualCumulativeCents))}
                </strong>{' '}
                more. Once you hit ₱20.00, it transfers straight to your Wallet and restarts automatically!
              </p>
            </div>

            <div className="space-y-1.5 text-left">
              <div className="h-3 w-full rounded-full bg-[#021226]/85 border border-emerald-300/45 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 gb-meter-shine"
                  style={{
                    width: `${Math.min(100, (actualCumulativeCents / WHEEL_CASHOUT_GOAL_CENTS) * 100)}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-bold text-emerald-100">
                <span>Wallet Balance</span>
                <span className="font-mono-num text-white">
                  {formatPhp(walletDoc?.availableBalanceCents ?? 0)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  setCashoutBlockerOpen(false);
                  if (availableSpins <= 0) {
                    setOutOfSpinsModalOpen(true);
                  }
                }}
                className="min-h-[44px] rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 text-xs font-black text-[#021226] cursor-pointer"
              >
                {availableSpins > 0 ? 'Keep Spinning' : 'Get Spins'}
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  setCashoutBlockerOpen(false);
                  setInviteModalOpen(true);
                }}
                className="min-h-[44px] rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-xs font-black text-[#021226] cursor-pointer"
              >
                Invite Friends
              </button>
            </div>
          </div>
        </CrispThemedPopup>
      )}

      {/* ================================================================
          MODAL D: SPIN RESULT POPUP (THEMED)
         ================================================================ */}
      {celebrationOutcome && (
        <GiftCoinBurstModal
          topNotice={`Progress: ₱${formatPesosCompact(actualCumulativeCents)} / ₱20`}
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title={`${celebrationOutcome.segmentLabel} Reward!`}
          subtitlePrefix="Directly give you"
          subtitleHighlight={formatPhp(celebrationOutcome.rewardCents)}
          bigValueText={`+${formatPhp(celebrationOutcome.rewardCents)}`}
          buttonText="Take it"
          countdownSeconds={3}
          onClose={() => {
            playClickSfx();
            setCelebrationOutcome(null);
          }}
          onAction={() => {
            playClickSfx();
            setCelebrationOutcome(null);
            if (availableSpins <= 0) {
              setOutOfSpinsModalOpen(true);
            }
          }}
        />
      )}

      {/* ================================================================
          MODAL E: CONGRATULATIONS! ₱20.00 WON & AUTO-RESTARTED
         ================================================================ */}
      {autoWinCongrats && (
        <CrispThemedPopup
          ariaLabel="Congratulations ₱20 Won"
          zClass="z-[80]"
          onClose={() => setAutoWinCongrats(null)}
        >
          <div className="text-center space-y-4">
            <div className="w-18 h-18 rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-400 to-emerald-400 border-2 border-white flex items-center justify-center mx-auto shadow-[0_0_32px_rgba(250,204,21,0.65)]">
              <Trophy className="w-10 h-10 text-[#021226]" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-widest text-emerald-300">
                Round Completed
              </p>
              <h3 className="font-display text-3xl font-black text-white">
                Congratulations!
              </h3>
              <p className="font-mono-num text-4xl font-black text-amber-300">
                +{formatPhp(autoWinCongrats.amountCents)}
              </p>
              <p className="text-xs text-emerald-100/95 leading-relaxed">
                Added to your Wallet Balance! Your spin wheel restarted automatically with{' '}
                <strong className="text-white">5 fresh free spins</strong>.
              </p>
              <p className="text-[11px] font-mono-num text-emerald-200/85 pt-1">
                {formatDateTime(autoWinCongrats.completedAtIso)}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  setAutoWinCongrats(null);
                }}
                className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 text-[#021226] text-sm font-black shadow-lg cursor-pointer"
              >
                Play Fresh Round (5 Spins)
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  setAutoWinCongrats(null);
                  setWheelModalOpen(false);
                  setActiveView(AppView.WALLET);
                }}
                className="w-full min-h-[42px] rounded-full bg-[#021226]/78 border border-emerald-300/45 text-xs font-bold text-white cursor-pointer"
              >
                Open Wallet Balance
              </button>
            </div>
          </div>
        </CrispThemedPopup>
      )}

      {/* WELCOME INTRO OVERLAYS */}
      {wheelShowWelcomeIntro && welcomeStep === 'banner' && (
        <GiftBannerSplash
          topNotice="Collect ₱20.00 to win directly to your Wallet"
          bannerText="Collect ₱20 to cash out for free"
          autoAdvanceMs={1500}
          onBack={closeModal}
          onContinue={() => setWelcomeStep('gift')}
        />
      )}

      {wheelShowWelcomeIntro && welcomeStep === 'gift' && (
        <GiftCoinBurstModal
          topNotice="BlowBot · Redeem Coins ₱20"
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title="Surprise! You Got Picked!"
          subtitlePrefix="Directly give you"
          subtitleHighlight={`${availableSpins} free spins`}
          bigValueText={`+${availableSpins}`}
          buttonText="Take it"
          countdownSeconds={3}
          onClose={() => {
            playClickSfx();
            setWheelShowWelcomeIntro(false);
          }}
          onAction={() => {
            playClickSfx();
            setWheelShowWelcomeIntro(false);
          }}
        />
      )}
    </div>
  );
}
