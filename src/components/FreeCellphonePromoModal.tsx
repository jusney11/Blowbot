import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Gift,
  Home,
  Sparkles,
  User,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { timestampToMillis } from '../lib/format';
import { AppView } from '../types/vauls';
import { StarCoinsStackArt } from './GiftRewardTakeover';

const PROMO_DURATION_MS = 24_000;
const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;

interface PromoSceneSpec {
  id: string;
  startMs: number;
  endMs: number;
  shortLabel: string;
  kicker: string;
  headline: string;
  subtitle: string;
  voiceScript: string;
}

const PROMO_SCENES: PromoSceneSpec[] = [
  {
    id: 'spotlight',
    startMs: 0,
    endMs: 5_000,
    shortLabel: '₱20 Bonus',
    kicker: 'Welcome to BlowBot',
    headline: 'Redeem Coins — Cash Out Up to ₱20!',
    subtitle: 'Spin the wheel inside Gifts and collect credits straight toward your ₱20 goal.',
    voiceScript:
      'Welcome to BlowBot! Open Gifts to spin the wheel and redeem coins up to 20 pesos.',
  },
  {
    id: 'go-to-gifts',
    startMs: 5_000,
    endMs: 11_000,
    shortLabel: 'Go to Gifts',
    kicker: 'Quick Guide · Step 01 of 03',
    headline: 'Open Gifts & Tap Redeem Coins',
    subtitle: 'Tap the Gifts icon on your menu bar, then press Get now on Redeem coins.',
    voiceScript:
      'Tap Gifts on your bottom bar, then select Redeem coins to open your reward wheel.',
  },
  {
    id: 'collect-coins',
    startMs: 11_000,
    endMs: 17_000,
    shortLabel: 'Reach ₱20',
    kicker: 'Quick Guide · Step 02 of 03',
    headline: 'Spin & Stack Up to ₱20 Fast',
    subtitle: 'Use your welcome spins, complete tasks, and invite friends to unlock more spins.',
    voiceScript:
      'Use your starter spins, finish quick tasks, and invite friends to reach 20 pesos.',
  },
  {
    id: 'claim-free',
    startMs: 17_000,
    endMs: 21_500,
    shortLabel: 'Cash Out',
    kicker: 'Quick Guide · Step 03 of 03',
    headline: 'Reach ₱20 & Cash Out to Wallet!',
    subtitle: 'Tap Cash Out once you hit ₱20.00 to move your reward straight to your Wallet.',
    voiceScript:
      'Once you reach 20 pesos, tap Cash Out to send your reward straight to your wallet.',
  },
  {
    id: 'finale',
    startMs: 21_500,
    endMs: 24_000,
    shortLabel: 'Start Now',
    kicker: 'Inside BlowBot Gifts',
    headline: 'Ready to Start? Open Gifts Now!',
    subtitle: 'Your Redeem Coins ₱20 event is ready whenever you are.',
    voiceScript: 'Head to Gifts now and start earning your 20 pesos!',
  },
];

function getSceneIndexForMs(ms: number): number {
  for (let i = PROMO_SCENES.length - 1; i >= 0; i -= 1) {
    if (ms >= PROMO_SCENES[i].startMs) return i;
  }
  return 0;
}

function selectPreferredEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    const priorityPatterns = [
      /en[-_]US.*(Natural|Google|Aria|Jenny|Samantha|Guy|Neural)/i,
      /en[-_]US/i,
      /en[-_]GB/i,
      /^en/i,
    ];
    for (const pattern of priorityPatterns) {
      const match = voices.find((v) => pattern.test(`${v.lang} ${v.name}`));
      if (match) return match;
    }
    return voices[0] ?? null;
  } catch {
    return null;
  }
}

function stopVoiceNarration() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis cancellation restrictions
  }
}

function PointerHandSvg({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M14 10 C11 10 9 13 11 16 L24 31 L18 33 C14 34 13 39 17 42 L31 53 C35 56 41 55 45 51 L54 42 C57 38 56 32 52 29 L33 17 C29 14 25 17 26 20 L18 11 C17 10 15.5 10 14 10 Z"
        fill="#FFFFFF"
        stroke="#0B1730"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M36 47 L49 34"
        stroke="#94A3B8"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="15" cy="14" r="3" fill="#38BDF8" opacity="0.7" />
    </svg>
  );
}

export function FreeCellphonePromoModal() {
  const {
    firebaseUser,
    userDoc,
    needsOnboarding,
    isInitialLoading,
    activeView,
    navigateToGifts,
    wheelModalOpen,
    telegramPopupOpen,
    selectedProfileUid,
    selectedChatUser,
    selectedStory,
    postStoryOpen,
  } = useVauls();

  const [isOpen, setIsOpen] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(24);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [introActive, setIntroActive] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.body.dataset.grindbotIntroActive === '1'
  );
  const [reducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  const timelineBarRef = useRef<HTMLDivElement | null>(null);
  const coinMeterBarRef = useRef<HTMLDivElement | null>(null);
  const coinMeterValueRef = useRef<HTMLSpanElement | null>(null);
  const coinMeterRemainRef = useRef<HTMLSpanElement | null>(null);

  const startPerfRef = useRef<number>(0);
  const baseOffsetMsRef = useRef<number>(0);
  const sceneIdxRef = useRef<number>(0);
  const secondsLeftRef = useRef<number>(24);
  const lastSpokenSceneRef = useRef<number>(-1);
  const shownForSessionRef = useRef<boolean>(false);
  const voiceMutedRef = useRef<boolean>(voiceMuted);
  voiceMutedRef.current = voiceMuted;

  const isEligible =
    !isInitialLoading &&
    !!firebaseUser &&
    firebaseUser.emailVerified &&
    !needsOnboarding &&
    !!userDoc &&
    userDoc.status !== 'suspended';

  const isOverlayBlocked =
    introActive ||
    wheelModalOpen ||
    telegramPopupOpen ||
    !!selectedProfileUid ||
    !!selectedChatUser ||
    !!selectedStory ||
    postStoryOpen ||
    activeView === AppView.ADMIN;

  // Listen to FuturisticLoadingScreen lifecycle so tutorial waits until startup intro ends
  useEffect(() => {
    const syncIntroState = () => {
      setIntroActive(document.body.dataset.grindbotIntroActive === '1');
    };
    syncIntroState();
    const onIntroClosed = () => {
      setIntroActive(false);
    };
    window.addEventListener('grindbot:intro-closed', onIntroClosed);
    return () => {
      window.removeEventListener('grindbot:intro-closed', onIntroClosed);
    };
  }, []);

  // Preload Web Speech API voices list when browser populates it asynchronously
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const handleVoices = () => {
      selectPreferredEnglishVoice();
    };
    handleVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoices);
    };
  }, []);

  const speakScene = useCallback((idx: number) => {
    if (voiceMutedRef.current) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const scene = PROMO_SCENES[idx];
    if (!scene) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(scene.voiceScript);
      utterance.lang = 'en-US';
      utterance.rate = 1.03;
      utterance.pitch = 1.02;
      utterance.volume = 1;
      const preferredVoice = selectPreferredEnglishVoice();
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      // Autoplay speech may require user gesture on strict browsers; captions stay visible
    }
  }, []);

  const markTutorialSeen = useCallback(() => {
    if (!userDoc?.uid) return;
    try {
      localStorage.setItem(`grindbot_tutorial_seen_${userDoc.uid}`, '1');
    } catch {
      // ignore storage errors
    }
  }, [userDoc?.uid]);

  const openPromo = useCallback(() => {
    startPerfRef.current = performance.now();
    baseOffsetMsRef.current = 0;
    sceneIdxRef.current = 0;
    secondsLeftRef.current = 24;
    lastSpokenSceneRef.current = 0;
    shownForSessionRef.current = true;
    markTutorialSeen();
    setSceneIdx(0);
    setSecondsLeft(24);
    setIsOpen(true);
    speakScene(0);
  }, [speakScene, markTutorialSeen]);

  const closePromo = useCallback(() => {
    stopVoiceNarration();
    lastSpokenSceneRef.current = -1;
    markTutorialSeen();
    setIsOpen(false);
  }, [markTutorialSeen]);

  const handleGoToGifts = useCallback(() => {
    closePromo();
    navigateToGifts('hub');
  }, [closePromo, navigateToGifts]);

  const handleJumpToScene = useCallback(
    (idx: number) => {
      const target = PROMO_SCENES[idx];
      if (!target) return;
      baseOffsetMsRef.current = target.startMs;
      startPerfRef.current = performance.now();
      sceneIdxRef.current = idx;
      lastSpokenSceneRef.current = idx;
      const nextSec = Math.max(0, Math.ceil((PROMO_DURATION_MS - target.startMs) / 1000));
      secondsLeftRef.current = nextSec;
      setSceneIdx(idx);
      setSecondsLeft(nextSec);
      speakScene(idx);
    },
    [speakScene]
  );

  const handleToggleVoice = useCallback(() => {
    setVoiceMuted((prev) => {
      const next = !prev;
      voiceMutedRef.current = next;
      if (next) {
        stopVoiceNarration();
      } else {
        speakScene(sceneIdxRef.current);
      }
      return next;
    });
  }, [speakScene]);

  // Show ONCE ONLY for brand-new accounts (never repeats for returning/existing users)
  useEffect(() => {
    if (!isEligible || !userDoc?.uid || isOpen || isOverlayBlocked || shownForSessionRef.current) {
      return;
    }

    let isNewUnseen = false;
    try {
      const alreadySeen = localStorage.getItem(`grindbot_tutorial_seen_${userDoc.uid}`) === '1';
      if (!alreadySeen) {
        const flaggedNewUid = localStorage.getItem('grindbot_new_account_uid');
        const createdMs = timestampToMillis(userDoc.createdAt);
        const recentlyCreated = createdMs > 0 && Date.now() - createdMs < NEW_ACCOUNT_WINDOW_MS;
        isNewUnseen = flaggedNewUid === userDoc.uid || recentlyCreated;
      }
    } catch {
      isNewUnseen = false;
    }

    if (!isNewUnseen) return;

    const timerId = window.setTimeout(() => {
      openPromo();
    }, 900);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isEligible, userDoc?.uid, userDoc?.createdAt, isOpen, isOverlayBlocked, openPromo]);

  // Allow programmatic trigger when testing or from deep links
  useEffect(() => {
    const onManualTrigger = () => {
      if (isEligible && !isOverlayBlocked) {
        openPromo();
      }
    };
    window.addEventListener('grindbot:open-cellphone-promo', onManualTrigger);
    return () => {
      window.removeEventListener('grindbot:open-cellphone-promo', onManualTrigger);
    };
  }, [isEligible, isOverlayBlocked, openPromo]);

  // Keyboard Escape handler while fullscreen promo is visible
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePromo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closePromo]);

  // Cleanup Web Speech on unmount
  useEffect(() => {
    return () => {
      stopVoiceNarration();
    };
  }, []);

  // 60fps 30-second timeline loop using requestAnimationFrame & direct DOM transforms
  useEffect(() => {
    if (!isOpen) return;

    let rafId = 0;
    let closedByTimer = false;

    const tick = (now: number) => {
      const elapsedMs = Math.min(
        PROMO_DURATION_MS,
        Math.max(0, baseOffsetMsRef.current + (now - startPerfRef.current))
      );
      const progressRatio = elapsedMs / PROMO_DURATION_MS;

      if (timelineBarRef.current) {
        timelineBarRef.current.style.transform = `scaleX(${progressRatio.toFixed(4)})`;
      }

      // Smoothly animate the Scene 3 meter from 0 -> ₱20
      if (coinMeterBarRef.current && coinMeterValueRef.current && coinMeterRemainRef.current) {
        const s3 = PROMO_SCENES[2];
        const rawPct = Math.max(
          0,
          Math.min(1, (elapsedMs - s3.startMs) / (s3.endMs - s3.startMs - 500))
        );
        const eased = 1 - Math.pow(1 - rawPct, 3);
        const pesos = Math.round(eased * 20);
        coinMeterBarRef.current.style.transform = `scaleX(${eased.toFixed(4)})`;
        coinMeterValueRef.current.textContent = `₱${pesos} / ₱20`;
        coinMeterRemainRef.current.textContent =
          pesos >= 20 ? 'Goal Reached · Ready!' : `₱${20 - pesos} to go`;
      }

      const nextSeconds = Math.max(0, Math.ceil((PROMO_DURATION_MS - elapsedMs) / 1000));
      if (nextSeconds !== secondsLeftRef.current) {
        secondsLeftRef.current = nextSeconds;
        setSecondsLeft(nextSeconds);
      }

      const nextScene = getSceneIndexForMs(elapsedMs);
      if (nextScene !== sceneIdxRef.current) {
        sceneIdxRef.current = nextScene;
        setSceneIdx(nextScene);
        if (lastSpokenSceneRef.current !== nextScene) {
          lastSpokenSceneRef.current = nextScene;
          speakScene(nextScene);
        }
      }

      if (elapsedMs >= PROMO_DURATION_MS && !closedByTimer) {
        closedByTimer = true;
        closePromo();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isOpen, closePromo, speakScene]);

  const activeScene = useMemo(() => PROMO_SCENES[sceneIdx] ?? PROMO_SCENES[0], [sceneIdx]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="free-cellphone-promo-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[150] bg-[#020A29]/95 backdrop-blur-xl flex flex-col justify-between overflow-hidden select-none vauls-gpu-layer"
          role="dialog"
          aria-modal="true"
          aria-label="Redeem Coins ₱20 Interactive Guide"
        >
          {/* Ambient Emerald, Blue & Cyan Spotlight Layers */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="gb-promo-aura-breathe absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] h-[540px] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,rgba(37,99,235,0.14)_44%,transparent_72%)]" />
            <div className="gb-promo-aura-breathe absolute -bottom-36 left-1/2 -translate-x-1/2 w-[580px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.18)_0%,rgba(16,185,129,0.12)_48%,transparent_75%)]" />
          </div>

          {/* Main Animated Stage Container */}
          <motion.div
            initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.92, y: reducedMotion ? 0 : 28 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.94, y: reducedMotion ? 0 : -24 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.62, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-4 pb-5 flex flex-col justify-between min-h-0"
          >
            {/* Top Header Bar */}
            <header className="flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm text-sky-100/85">
                <Gift className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="font-semibold text-white truncate">Redeem Coins Guide</span>
                <span aria-hidden="true" className="text-sky-300/50">·</span>
                <span className="font-mono-num tabular-nums font-bold text-emerald-300 whitespace-nowrap">
                  {secondsLeft}s
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-label={voiceMuted ? 'Unmute English voice guide' : 'Mute English voice guide'}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 border border-sky-300/25 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  {voiceMuted ? (
                    <>
                      <VolumeX className="w-4 h-4 text-rose-300" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-cyan-300" />
                      <span>Voice On</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={closePromo}
                  aria-label="Close Free Cellphone promotion"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-white/12 hover:bg-white/20 active:scale-95 border border-white/25 text-white flex items-center justify-center transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Center Animated Tutorial Stage */}
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center py-3 sm:py-4 overflow-y-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScene.id}
                  initial={{
                    opacity: 0,
                    y: reducedMotion ? 0 : 18,
                    scale: reducedMotion ? 1 : 0.97,
                  }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    y: reducedMotion ? 0 : -14,
                    scale: reducedMotion ? 1 : 0.98,
                  }}
                  transition={{ duration: reducedMotion ? 0.12 : 0.42, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full flex flex-col items-center text-center"
                >
                  {/* Clean Editorial Kicker (Zero-Pill Rule) */}
                  <p className="text-xs sm:text-sm font-semibold text-cyan-300 tracking-wide">
                    {activeScene.kicker}
                  </p>

                  {/* Balanced Display Headline */}
                  <h2
                    className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight tracking-tight max-w-lg"
                    style={{ textWrap: 'balance' }}
                  >
                    {activeScene.headline}
                  </h2>

                  <p className="mt-2 text-xs sm:text-sm text-sky-100/85 max-w-md leading-relaxed">
                    {activeScene.subtitle}
                  </p>

                  {/* Scene-Specific Animated Visual Stage */}
                  <div className="mt-5 w-full max-w-md">
                    {sceneIdx === 0 && (
                      <div className="relative flex flex-col items-center justify-center py-4">
                        <div
                          aria-hidden="true"
                          className="gb-starburst-rays pointer-events-none absolute top-1/2 left-1/2 w-[300px] h-[300px] rounded-full opacity-75"
                        />

                        <div className="gb-promo-coin-a absolute left-4 sm:left-8 top-6 z-20 pointer-events-none">
                          <StarCoinsStackArt className="w-16 h-16 sm:w-20 sm:h-20 drop-shadow-[0_10px_20px_rgba(250,204,21,0.45)]" />
                        </div>

                        <div className="gb-promo-phone-float relative z-10 w-44 h-44 sm:w-48 sm:h-48 rounded-3xl bg-gradient-to-b from-[#064e3b] via-[#062d5c] to-[#04154A] border border-emerald-300/55 shadow-[0_24px_60px_rgba(16,185,129,0.35)] flex flex-col items-center justify-center gap-1 p-4">
                          <Gift className="w-12 h-12 text-amber-300" />
                          <span className="font-mono-num text-4xl font-black text-white leading-none">
                            ₱20
                          </span>
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                            Redeem Coins
                          </span>
                        </div>

                        <div className="relative z-10 mt-4 flex items-center gap-3 text-xs sm:text-sm font-bold text-emerald-300">
                          <span>Spin Wheel</span>
                          <span aria-hidden="true" className="text-sky-300/50">·</span>
                          <span>Only in Gifts</span>
                          <span aria-hidden="true" className="text-sky-300/50">·</span>
                          <span>Direct to Wallet</span>
                        </div>
                      </div>
                    )}

                    {sceneIdx === 1 && (
                      <div className="rounded-3xl bg-[#061C63]/85 border border-emerald-300/35 p-4 sm:p-5 shadow-2xl space-y-4">
                        <div className="rounded-2xl bg-gradient-to-r from-[#064e3b]/90 to-[#0E3CB3]/90 border border-emerald-300/45 p-3.5 flex items-center justify-between gap-3 text-left">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-xl bg-[#031243] border border-emerald-300/40 flex items-center justify-center shrink-0">
                              <span className="font-mono-num text-sm font-black text-amber-300">₱20</span>
                            </div>
                            <div className="min-w-0">
                              <p className="font-display text-sm font-extrabold text-white truncate">
                                Redeem coins
                              </p>
                              <p className="text-[11px] text-sky-100/80">
                                Redeem up to ₱20 credit
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-400 text-[#021226] text-[11px] font-black shrink-0">
                            Get now
                          </span>
                        </div>

                        {/* Simulated 4-Tab Bottom Navigation Bar Highlighting "Gifts" */}
                        <div className="relative pt-2">
                          <p className="text-[11px] font-semibold text-sky-200/80 mb-2">
                            Look for Gifts on your menu bar:
                          </p>
                          <div className="relative grid grid-cols-4 items-center rounded-2xl bg-[#031243] border border-sky-300/25 py-2.5 px-1.5">
                            {[
                              { label: 'Home', Icon: Home, active: false },
                              { label: 'Gifts', Icon: Gift, active: true },
                              { label: 'Wallet', Icon: Wallet, active: false },
                              { label: 'Me', Icon: User, active: false },
                            ].map(({ label, Icon, active }) => (
                              <div
                                key={label}
                                className={`relative flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-transform ${
                                  active
                                    ? 'bg-emerald-400/20 ring-2 ring-emerald-300 text-white scale-105'
                                    : 'text-sky-200/55'
                                }`}
                              >
                                {active && (
                                  <span
                                    aria-hidden="true"
                                    className="gb-promo-ring-pulse pointer-events-none absolute top-1/2 left-1/2 w-10 h-10 rounded-full border-2 border-emerald-300"
                                  />
                                )}
                                <Icon className={`w-4 h-4 ${active ? 'text-amber-300' : ''}`} />
                                <span className="text-[10px] font-bold">{label}</span>
                              </div>
                            ))}

                            <div
                              aria-hidden="true"
                              className="gb-hand-point absolute -bottom-5 left-[34%] pointer-events-none z-20 drop-shadow-[0_6px_12px_rgba(2,10,45,0.8)]"
                            >
                              <PointerHandSvg className="w-9 h-9" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {sceneIdx === 2 && (
                      <div className="rounded-3xl bg-[#061C63]/85 border border-emerald-300/30 p-4 sm:p-5 shadow-2xl space-y-4">
                        <div className="space-y-2 text-left">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-semibold text-sky-100/85">
                              Redeem Coins Meter
                            </span>
                            <div className="flex items-baseline gap-1.5 font-mono-num tabular-nums">
                              <span
                                ref={coinMeterValueRef}
                                className="text-lg font-black text-amber-300"
                              >
                                ₱0 / ₱20
                              </span>
                            </div>
                          </div>
                          <div className="relative h-4 w-full rounded-full bg-[#020B2E] border border-emerald-300/30 overflow-hidden gb-meter-shine">
                            <div
                              ref={coinMeterBarRef}
                              style={{ transform: 'scaleX(0)', transformOrigin: 'left center' }}
                              className="absolute inset-0 bg-gradient-to-r from-emerald-400 via-cyan-300 to-sky-300"
                            />
                          </div>
                          <p className="text-[11px] font-semibold text-emerald-200 text-right font-mono-num tabular-nums">
                            <span ref={coinMeterRemainRef}>₱20 to go</span>
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-left">
                          <div className="rounded-2xl bg-[#031243]/90 border border-sky-300/20 p-2.5 space-y-1">
                            <Sparkles className="w-4 h-4 text-amber-300" />
                            <p className="text-[11px] font-bold text-white leading-tight">
                              Welcome Spins
                            </p>
                            <p className="text-[10px] font-semibold text-amber-300 font-mono-num">
                              5 Free Spins
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#031243]/90 border border-sky-300/20 p-2.5 space-y-1">
                            <CheckCircle2 className="w-4 h-4 text-cyan-300" />
                            <p className="text-[11px] font-bold text-white leading-tight">
                              Quick Tasks
                            </p>
                            <p className="text-[10px] font-semibold text-cyan-300 font-mono-num">
                              Bonus Spins
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#031243]/90 border border-sky-300/20 p-2.5 space-y-1">
                            <Users className="w-4 h-4 text-emerald-300" />
                            <p className="text-[11px] font-bold text-white leading-tight">
                              Invite Friends
                            </p>
                            <p className="text-[10px] font-semibold text-emerald-300 font-mono-num">
                              +1 Spin Each
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {sceneIdx === 3 && (
                      <div className="rounded-3xl bg-[#061C63]/85 border border-emerald-300/35 p-5 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-left">
                            <p className="text-xs font-bold text-emerald-300">Goal Unlocked</p>
                            <p className="font-display text-xl font-black text-white font-mono-num tabular-nums">
                              ₱20.00 / ₱20.00
                            </p>
                          </div>
                          <div className="px-3.5 py-2 rounded-2xl bg-emerald-400/20 border border-emerald-300/45 text-emerald-200 font-display text-lg font-black">
                            READY
                          </div>
                        </div>

                        <div className="relative rounded-2xl bg-gradient-to-r from-emerald-400 via-cyan-300 to-sky-400 text-[#021226] py-3 px-4 font-display text-sm font-black flex items-center justify-center gap-2 shadow-lg">
                          <span>Cash Out ₱20 to Wallet</span>
                          <ArrowRight className="w-4 h-4" />
                          <div
                            aria-hidden="true"
                            className="gb-hand-point absolute -bottom-4 right-5 pointer-events-none drop-shadow-[0_6px_12px_rgba(2,10,45,0.75)]"
                          >
                            <PointerHandSvg className="w-8 h-8" />
                          </div>
                        </div>

                        <div className="flex items-center justify-center gap-2 text-xs text-sky-100/85 pt-1">
                          <Wallet className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>Transferred straight into your BlowBot Wallet balance</span>
                        </div>
                      </div>
                    )}

                    {sceneIdx === 4 && (
                      <div className="rounded-3xl bg-[#061C63]/85 border border-emerald-300/35 p-5 shadow-2xl flex items-center gap-4 text-left">
                        <div className="gb-promo-phone-float w-20 h-20 rounded-2xl bg-[#031243] border border-emerald-300/40 flex flex-col items-center justify-center shrink-0">
                          <Gift className="w-7 h-7 text-amber-300" />
                          <span className="font-mono-num text-sm font-black text-white">₱20</span>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-display text-base font-extrabold text-white">
                            Gifts → Redeem coins
                          </p>
                          <p className="text-xs text-sky-100/85 leading-relaxed">
                            Open Gifts anytime to spin the wheel and collect up to ₱20 credit.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Controls: Synchronized English Voice Caption + Step Nav + 30s Progress + Primary CTA */}
            <footer className="shrink-0 space-y-3 pt-2">
              {/* Live Synchronized English Caption */}
              <p className="text-center text-xs sm:text-sm text-sky-100/90 leading-snug px-2 max-w-lg mx-auto">
                “{activeScene.voiceScript}”
              </p>

              {/* Interactive Tutorial Step Selector */}
              <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Tutorial chapters">
                {PROMO_SCENES.map((scene, idx) => {
                  const isActive = idx === sceneIdx;
                  const isDone = idx < sceneIdx;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleJumpToScene(idx)}
                      className={`min-h-[44px] px-1.5 rounded-xl text-[11px] font-bold transition-all truncate cursor-pointer ${
                        isActive
                          ? 'bg-cyan-400/25 border border-cyan-300/70 text-white'
                          : isDone
                          ? 'bg-white/10 border border-white/15 text-sky-200'
                          : 'bg-white/5 border border-white/10 text-sky-200/65 hover:text-white'
                      }`}
                    >
                      {scene.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* 60fps Continuous 30-Second Timeline Progress Bar */}
              <div
                aria-hidden="true"
                className="relative h-1.5 w-full rounded-full bg-white/15 overflow-hidden"
              >
                <div
                  ref={timelineBarRef}
                  style={{ transform: 'scaleX(0)', transformOrigin: 'left center' }}
                  className="absolute inset-0 bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#FACC15]"
                />
              </div>

              {/* Single Primary CTA */}
              <button
                type="button"
                onClick={handleGoToGifts}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl vauls-btn-primary text-white font-display text-sm sm:text-base font-extrabold shadow-[0_12px_32px_rgba(37,99,235,0.5)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.985] transition-transform"
              >
                <Gift className="w-5 h-5 text-amber-300 shrink-0" />
                <span>Go to Gifts · Redeem Coins (₱20)</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
