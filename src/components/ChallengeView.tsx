import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Gamepad2,
  Loader2,
  Play,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { parseUserFriendlyError } from '../lib/format';
import { playBonusCelebrationChime, playClickSfx, playErrorSfx } from '../lib/soundEffects';
import { claimChallengeTaskApi, startChallengeTaskApi } from '../services/vaulsService';
import type { ChallengeTaskId } from '../types/vauls';
import { AppDownloadChallengeModal } from './AppDownloadChallengeModal';
import { ExchangeCoinsModal } from './ExchangeCoinsModal';
import { MinesGameModal } from './MinesGameModal';

type ChallengeTab = 'all' | 'watch' | 'follow' | 'play';

const COUNTDOWN_MS = 14000;

interface ChallengeTaskDef {
  id: ChallengeTaskId;
  title: string;
  subtitle: string;
  rewardCoins: number;
  url: string;
  actionLabel: string;
  targetTab: 'watch' | 'follow';
}

const SOCIAL_TASKS: ChallengeTaskDef[] = [
  {
    id: 'youtube_watch',
    title: 'Watch Video Ads',
    subtitle: 'Watch a video to earn coins.',
    rewardCoins: 100,
    url: 'https://youtube.com/shorts/0QQWuWFpaC8?si=MiZeWZ-rOE-XCbAJ',
    actionLabel: 'Watch',
    targetTab: 'watch',
  },
  {
    id: 'facebook_follow',
    title: 'Follow Our Page',
    subtitle: 'Follow our official page.',
    rewardCoins: 50,
    url: 'https://www.facebook.com/profile.php?id=61597666088979',
    actionLabel: 'Follow',
    targetTab: 'follow',
  },
  {
    id: 'telegram_join',
    title: 'Join Telegram',
    subtitle: 'Join our Telegram channel.',
    rewardCoins: 50,
    url: 'https://t.me/blowbotchannel',
    actionLabel: 'Join',
    targetTab: 'follow',
  },
];

function getTimerStorageKey(uid: string, taskId: ChallengeTaskId): string {
  return `blowbot_chal_timer_${uid}_${taskId}`;
}

function readLocalTimer(uid: string | undefined, taskId: ChallengeTaskId): number {
  if (!uid || typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(getTimerStorageKey(uid, taskId));
    const num = Number(raw || 0);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function writeLocalTimer(uid: string | undefined, taskId: ChallengeTaskId, completesAtMs: number) {
  if (!uid || typeof window === 'undefined') return;
  try {
    if (completesAtMs > 0) {
      window.localStorage.setItem(getTimerStorageKey(uid, taskId), String(completesAtMs));
    } else {
      window.localStorage.removeItem(getTimerStorageKey(uid, taskId));
    }
  } catch {
    // ignore storage limits
  }
}

// Crisp gold ₱ coin icon matching the attached reference image
function GoldPesoCoinIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="shrink-0 drop-shadow-[0_2px_4px_rgba(217,119,6,0.45)]" aria-hidden="true">
      <defs>
        <radialGradient id="gpcFace" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#d97706" />
        </radialGradient>
        <linearGradient id="gpcRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="16.5" fill="url(#gpcRim)" />
      <circle cx="18" cy="18" r="13.5" fill="url(#gpcFace)" stroke="#fef08a" strokeWidth="0.9" />
      <text
        x="18"
        y="24"
        textAnchor="middle"
        fill="#92400e"
        fontSize="17"
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
      >
        ₱
      </text>
    </svg>
  );
}

// Top-right gold trophy icon matching the attached reference image
function TrophyHeaderIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 48 48" className="drop-shadow-[0_3px_6px_rgba(217,119,6,0.38)]" aria-hidden="true">
      <defs>
        <linearGradient id="trGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="trCup" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      {/* Handles */}
      <path d="M12 12 C5 12 5 24 14 25" fill="none" stroke="url(#trGold)" strokeWidth="4" strokeLinecap="round" />
      <path d="M36 12 C43 12 43 24 34 25" fill="none" stroke="url(#trGold)" strokeWidth="4" strokeLinecap="round" />
      {/* Cup */}
      <path d="M13 8 H35 V21 C35 28 30 32 24 32 C18 32 13 28 13 21 Z" fill="url(#trCup)" stroke="#fef08a" strokeWidth="1" />
      {/* Stem & Base */}
      <rect x="21" y="31" width="6" height="6" fill="url(#trGold)" />
      <rect x="14" y="37" width="20" height="5" rx="2.5" fill="url(#trGold)" stroke="#fef08a" strokeWidth="0.8" />
      {/* Peso mark */}
      <text x="24" y="24" textAnchor="middle" fill="#92400e" fontSize="14" fontWeight="900" fontFamily="system-ui, sans-serif">
        ₱
      </text>
      {/* Shine */}
      <ellipse cx="19" cy="14" rx="2.2" ry="5" fill="#ffffff" opacity="0.55" />
    </svg>
  );
}

// Hero banner stacked gold ₱ coins + green up arrow
function HeroCoinsArrowSvg() {
  return (
    <svg viewBox="0 0 150 118" className="w-[116px] sm:w-[132px] h-auto shrink-0 drop-shadow-[0_8px_18px_rgba(0,0,0,0.28)]" aria-hidden="true">
      <defs>
        <linearGradient id="hcRim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#b45309" />
          <stop offset="40%" stopColor="#fbbf24" />
          <stop offset="70%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <radialGradient id="hcTop" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#d97706" />
        </radialGradient>
        <linearGradient id="hcArrow" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="55%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#d9f99d" />
        </linearGradient>
      </defs>
      {/* Glowing ring base */}
      <ellipse cx="76" cy="94" rx="64" ry="16" fill="none" stroke="#86efac" strokeWidth="2" opacity="0.7" />
      <ellipse cx="76" cy="94" rx="50" ry="11" fill="#22c55e" opacity="0.22" />

      {/* Rising Emerald Arrow */}
      <path d="M108 88 L120 34 L109 34 L126 10 L143 34 L132 34 L120 88 Z" fill="url(#hcArrow)" stroke="#ecfdf5" strokeWidth="1.2" />

      {/* Left Stack */}
      {[84, 75, 66, 57].map((y, idx) => (
        <g key={`ls-${idx}`}>
          <ellipse cx="38" cy={y + 5} rx="22" ry="7.5" fill="url(#hcRim)" />
          <rect x="16" y={y} width="44" height="5" fill="url(#hcRim)" />
          <ellipse cx="38" cy={y} rx="22" ry="7.5" fill="url(#hcTop)" />
        </g>
      ))}
      <text x="38" y="60.5" textAnchor="middle" fill="#92400e" fontSize="11" fontWeight="900">₱</text>

      {/* Center Tall Stack */}
      {[86, 77, 68, 59, 50, 41, 32, 23].map((y, idx) => (
        <g key={`cs-${idx}`}>
          <ellipse cx="76" cy={y + 5} rx="23" ry="7.8" fill="url(#hcRim)" />
          <rect x="53" y={y} width="46" height="5" fill="url(#hcRim)" />
          <ellipse cx="76" cy={y} rx="23" ry="7.8" fill="url(#hcTop)" />
        </g>
      ))}
      <text x="76" y="26.5" textAnchor="middle" fill="#92400e" fontSize="11.5" fontWeight="900">₱</text>

      {/* Front Hero Upright Coin */}
      <circle cx="80" cy="79" r="24" fill="url(#hcRim)" stroke="#fef9c3" strokeWidth="1.4" />
      <circle cx="80" cy="79" r="19.5" fill="url(#hcTop)" stroke="#f59e0b" strokeWidth="1" />
      <text x="80" y="88" textAnchor="middle" fill="#92400e" fontSize="26" fontWeight="900" fontFamily="system-ui, sans-serif">
        ₱
      </text>

      {/* Sparkles */}
      <path d="M22 28 L24 34 L30 36 L24 38 L22 44 L20 38 L14 36 L20 34 Z" fill="#fef08a" />
      <path d="M48 16 L49.5 20.5 L54 22 L49.5 23.5 L48 28 L46.5 23.5 L42 22 L46.5 20.5 Z" fill="#d9f99d" />
      <path d="M104 20 L105 23 L108 24 L105 25 L104 28 L103 25 L100 24 L103 23 Z" fill="#ffffff" />
    </svg>
  );
}

function TaskBadgeIcon({ type }: { type: ChallengeTaskId | 'mini_game' }) {
  if (type === 'app_download_1000') {
    return (
      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center blowbot-icon-float">
        <div className="absolute inset-0.5 rounded-full bg-emerald-400/35 blur-md" />
        <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-[#22c55e] via-[#059669] to-[#0284c7] flex items-center justify-center shadow-[0_8px_20px_rgba(5,150,105,0.48)] border-2 border-emerald-200/90">
          <Download className="w-7 h-7 text-white stroke-[2.6] blowbot-icon-bounce" />
        </div>
        <span className="absolute -bottom-0.5 right-0 text-amber-500 text-xs font-black blowbot-icon-pulse" aria-hidden="true">✦</span>
      </div>
    );
  }
  if (type === 'youtube_watch') {
    return (
      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center blowbot-icon-float">
        <div className="absolute inset-1 rounded-full bg-rose-400/25 blur-md" />
        <div className="absolute inset-0 rounded-full border-2 border-pink-300/60 bg-gradient-to-br from-pink-100/80 to-rose-200/40 shadow-[0_6px_18px_rgba(244,63,94,0.28)]" />
        <div className="relative w-12 h-9 rounded-xl bg-gradient-to-b from-red-500 to-red-600 flex items-center justify-center shadow-[0_4px_12px_rgba(220,38,38,0.5)]">
          <div className="w-0 h-0 border-t-[7px] border-t-transparent border-b-[7px] border-b-transparent border-l-[12px] border-l-white ml-1" />
        </div>
        <span className="absolute -bottom-0.5 right-0 text-emerald-500 text-xs font-black blowbot-icon-pulse" aria-hidden="true">✦</span>
      </div>
    );
  }
  if (type === 'facebook_follow') {
    return (
      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center blowbot-icon-float">
        <div className="w-14 h-14 rounded-full bg-gradient-to-b from-[#2f80ed] to-[#0a58ca] flex items-center justify-center shadow-[0_8px_18px_rgba(37,99,235,0.42)] border-2 border-sky-200/80">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
            <path d="M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L13.17 1 6.59 7.59C6.22 7.95 6 8.45 6 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" />
          </svg>
        </div>
        <span className="absolute -bottom-0.5 right-0 text-emerald-500 text-xs font-black blowbot-icon-pulse" aria-hidden="true">✦</span>
      </div>
    );
  }
  if (type === 'telegram_join') {
    return (
      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center blowbot-icon-float">
        <div className="w-14 h-14 rounded-full bg-gradient-to-b from-[#38bdf8] to-[#0284c7] flex items-center justify-center shadow-[0_8px_18px_rgba(14,165,233,0.42)] border-2 border-sky-100/85">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
            <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
          </svg>
        </div>
        <span className="absolute -bottom-0.5 right-0 text-emerald-500 text-xs font-black blowbot-icon-pulse" aria-hidden="true">✦</span>
      </div>
    );
  }
  // Mini Game Purple Controller
  return (
    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center blowbot-icon-float">
      <div className="absolute inset-1 rounded-full bg-purple-400/35 blur-md" />
      <div className="relative w-14 h-14 rounded-full bg-gradient-to-b from-[#a855f7] to-[#6d28d9] flex items-center justify-center shadow-[0_8px_20px_rgba(124,58,237,0.45)] border-2 border-purple-200/80">
        <svg width="32" height="32" viewBox="0 0 36 36" aria-hidden="true" className="blowbot-icon-wiggle">
          <path
            d="M11 11h14c3.3 0 6 2.7 6 6 0 4.5-2.1 9-4.5 9-1.8 0-3-1.8-4.5-3h-8c-1.5 1.2-2.7 3-4.5 3-2.4 0-4.5-4.5-4.5-9 0-3.3 2.7-6 6-6z"
            fill="#f8fafc"
          />
          <path d="M10.5 17.5h5M13 15v5" stroke="#475569" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="24" cy="16" r="1.2" fill="#22c55e" />
          <circle cx="26.5" cy="18.2" r="1.2" fill="#ef4444" />
          <circle cx="21.5" cy="18.2" r="1.2" fill="#3b82f6" />
          <circle cx="24" cy="20.4" r="1.2" fill="#eab308" />
        </svg>
      </div>
      <span className="absolute -bottom-0.5 right-0 text-emerald-500 text-xs font-black blowbot-icon-pulse" aria-hidden="true">✦</span>
    </div>
  );
}

export function ChallengeView() {
  const { userDoc, coinsBalance, challengeState, pushToast } = useVauls();
  const uid = userDoc?.uid;

  const [activeTab, setActiveTab] = useState<ChallengeTab>('all');
  const [minesOpen, setMinesOpen] = useState(false);
  const [appDownloadOpen, setAppDownloadOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [startingId, setStartingId] = useState<ChallengeTaskId | null>(null);
  const [claimingIds, setClaimingIds] = useState<Record<string, boolean>>({});
  const [localTimers, setLocalTimers] = useState<Record<string, number>>({});
  const [congratsModal, setCongratsModal] = useState<{
    title: string;
    rewardCoins: number;
    targetTab: 'watch' | 'follow';
  } | null>(null);

  const autoClaimingRef = useRef<Set<string>>(new Set());

  // Hydrate persistent local timers whenever UID or server challengeState changes
  useEffect(() => {
    const merged: Record<string, number> = {};
    for (const t of SOCIAL_TASKS) {
      const serverTs = Number(challengeState?.timers?.[t.id] || 0);
      const localTs = readLocalTimer(uid, t.id);
      const completed = Boolean(challengeState?.completed?.[t.id]);
      if (completed) {
        writeLocalTimer(uid, t.id, 0);
        continue;
      }
      const best = serverTs > 0 ? serverTs : localTs;
      if (best > 0) {
        merged[t.id] = best;
        if (localTs === 0 && serverTs > 0) {
          writeLocalTimer(uid, t.id, serverTs);
        }
      }
    }
    setLocalTimers(merged);
  }, [uid, challengeState]);

  const performAutoClaim = useCallback(
    async (task: ChallengeTaskDef) => {
      if (autoClaimingRef.current.has(task.id)) return;
      if (challengeState?.completed?.[task.id]) return;

      autoClaimingRef.current.add(task.id);
      setClaimingIds((prev) => ({ ...prev, [task.id]: true }));
      try {
        const completesAt =
          Number(localTimers[task.id] || 0) ||
          Number(challengeState?.timers?.[task.id] || 0) ||
          readLocalTimer(uid, task.id);
        const startedAtMs = completesAt > COUNTDOWN_MS ? completesAt - COUNTDOWN_MS : undefined;
        const res = await claimChallengeTaskApi(task.id, startedAtMs);
        if (res.pending) {
          if (res.completesAtMs > 0) {
            writeLocalTimer(uid, task.id, res.completesAtMs);
            setLocalTimers((prev) => ({ ...prev, [task.id]: res.completesAtMs }));
          }
          return;
        }
        writeLocalTimer(uid, task.id, 0);
        setLocalTimers((prev) => {
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
        if (!res.alreadyCompleted) {
          playBonusCelebrationChime();
          setCongratsModal({
            title: task.title,
            rewardCoins: res.rewardCoins || task.rewardCoins,
            targetTab: task.targetTab,
          });
        }
      } catch (err) {
        const msg = parseUserFriendlyError(err);
        if (!/seconds remaining|wait|countdown/i.test(msg)) {
          playErrorSfx();
          pushToast('error', 'Reward Claim Issue', msg);
        }
      } finally {
        autoClaimingRef.current.delete(task.id);
        setClaimingIds((prev) => {
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
      }
    },
    [challengeState?.completed, challengeState?.timers, localTimers, pushToast, uid]
  );

  // Live 1s countdown ticker that survives tab switching & returning from external links
  useEffect(() => {
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      for (const task of SOCIAL_TASKS) {
        if (challengeState?.completed?.[task.id]) continue;
        const completesAt =
          Number(localTimers[task.id] || 0) ||
          Number(challengeState?.timers?.[task.id] || 0) ||
          readLocalTimer(uid, task.id);
        if (completesAt > 0 && current >= completesAt) {
          void performAutoClaim(task);
        }
      }
    };

    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    window.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
    };
  }, [challengeState?.completed, challengeState?.timers, localTimers, performAutoClaim, uid]);

  const handleStartSocialTask = (task: ChallengeTaskDef) => {
    const alreadyDone = Boolean(challengeState?.completed?.[task.id]);
    if (alreadyDone) return;

    playClickSfx();
    // Immediately store optimistic 14s countdown so returning from YouTube/FB/TG never loses it
    const existingEnd =
      Number(localTimers[task.id] || 0) ||
      Number(challengeState?.timers?.[task.id] || 0) ||
      readLocalTimer(uid, task.id);

    if (existingEnd <= nowMs) {
      const optimisticEnd = Date.now() + COUNTDOWN_MS;
      writeLocalTimer(uid, task.id, optimisticEnd);
      setLocalTimers((prev) => ({ ...prev, [task.id]: optimisticEnd }));
    }

    setStartingId(task.id);
    void startChallengeTaskApi(task.id)
      .then((res) => {
        if (res.completesAtMs && res.completesAtMs > 0) {
          writeLocalTimer(uid, task.id, res.completesAtMs);
          setLocalTimers((prev) => ({ ...prev, [task.id]: res.completesAtMs! }));
        }
      })
      .catch(() => {
        // Keep optimistic local timer running cleanly; retry on claim
      })
      .finally(() => {
        setStartingId((prev) => (prev === task.id ? null : prev));
      });
  };

  const getTaskSecondsLeft = (taskId: ChallengeTaskId): number => {
    const completesAt =
      Number(localTimers[taskId] || 0) ||
      Number(challengeState?.timers?.[taskId] || 0) ||
      readLocalTimer(uid, taskId);
    if (!completesAt) return 0;
    const diff = completesAt - nowMs;
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  };

  const visibleSocialTasks = useMemo(() => {
    return SOCIAL_TASKS.filter((task) => {
      const completed = Boolean(challengeState?.completed?.[task.id]);
      if (activeTab === 'all') return !completed;
      if (activeTab === 'watch') return task.targetTab === 'watch';
      if (activeTab === 'follow') return task.targetTab === 'follow';
      return false;
    });
  }, [activeTab, challengeState?.completed]);

  const showMiniGameCard = activeTab === 'all' || activeTab === 'play';

  return (
    <div className="relative -mx-4 sm:-mx-6 lg:-mx-10 -mt-5 lg:-mt-8 min-h-[calc(100vh-5rem)] pb-28 px-4 sm:px-6 pt-4 overflow-x-clip bg-gradient-to-b from-[#d8f8ee] via-[#effcf8] to-[#cbf5e6]">
      {/* Exact bright crystalline emerald/silver top & bottom corner accents matching reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-16 -left-20 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,rgba(255,255,255,0)_70%)]" />
        <div className="absolute -top-12 -right-24 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(14,165,233,0.2)_0%,rgba(255,255,255,0)_70%)]" />
        <div className="absolute top-0 left-0 w-44 h-16 bg-gradient-to-br from-[#059669] via-[#10b981] to-transparent opacity-80 -skew-x-[35deg] -translate-x-10" />
        <div className="absolute top-2 left-8 w-28 h-6 bg-gradient-to-r from-white/90 to-transparent -skew-x-[35deg]" />
        <div className="absolute bottom-24 left-0 w-36 h-36 bg-[radial-gradient(circle,rgba(16,185,129,0.22)_0%,transparent_70%)]" />
        <div className="absolute bottom-12 right-0 w-56 h-24 bg-gradient-to-tl from-[#047857]/80 via-[#10b981]/45 to-transparent -skew-x-[25deg] translate-x-6" />
        <div className="absolute right-3 top-1/2 w-24 h-64 bg-[radial-gradient(circle,rgba(52,211,153,0.22)_0%,transparent_72%)]" />
      </div>

      <div className="relative z-10 max-w-lg mx-auto space-y-4">
        {/* TOP HEADER: Centered "Challenge" + Gold Trophy Button */}
        <header className="relative flex items-center justify-center min-h-[54px]">
          <h1 className="font-display text-[28px] font-black tracking-tight text-[#081a36] drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
            Challenge
          </h1>

          <button
            type="button"
            onClick={() => {
              playClickSfx();
              setExchangeOpen(true);
            }}
            aria-label="Open Coins Balance and Exchange"
            className="blowbot-btn-glow absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-b from-white/95 to-[#e6f6f0]/90 border border-white shadow-[0_6px_18px_rgba(6,78,59,0.16),inset_0_1px_0_rgba(255,255,255,1)] hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            <span className="blowbot-icon-bounce inline-flex">
              <TrophyHeaderIcon />
            </span>
            {coinsBalance > 0 && (
              <span className="absolute -bottom-1.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 text-[#052e16] text-[9px] font-black font-mono-num shadow border border-white">
                {coinsBalance}
              </span>
            )}
          </button>
        </header>

        {/* GLOWING LIQUID-OIL EMERALD HERO BANNER */}
        <section className="blowbot-oil-banner relative rounded-[26px] overflow-hidden border-2 border-[#a7f3d0]/85 px-5 py-4 flex items-center justify-between gap-2">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent z-[2]" />
          <div className="pointer-events-none absolute -left-8 bottom-0 w-44 h-16 bg-[#34d399]/35 blur-2xl rounded-full z-[1]" />
          <div className="pointer-events-none absolute right-6 top-2 w-24 h-24 bg-[#bef264]/35 blur-2xl rounded-full z-[1]" />

          <div className="relative z-10 min-w-0">
            <h2 className="font-display text-[21px] sm:text-[23px] font-black tracking-tight text-white leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.34)]">
              Do Tasks,{' '}
              <span className="text-[#fef08a] drop-shadow-[0_0_12px_rgba(254,240,138,0.65)]">Earn Coins!</span>
            </h2>
            <p className="text-[12.5px] sm:text-[13px] font-semibold text-emerald-50/95 mt-1 leading-snug">
              Complete tasks to get rewards.
            </p>
          </div>

          <div className="relative z-10 -my-2 -mr-2 blowbot-icon-float">
            <HeroCoinsArrowSvg />
          </div>
        </section>

        {/* 4 PILL TABS: All | Watch | Follow | Play */}
        <nav aria-label="Challenge categories" className="grid grid-cols-4 gap-2 pt-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'watch', label: 'Watch' },
              { id: 'follow', label: 'Follow' },
              { id: 'play', label: 'Play' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClickSfx();
                  setActiveTab(tab.id);
                }}
                className={`relative h-11 rounded-full text-[15px] font-extrabold tracking-tight transition-all cursor-pointer active:scale-95 ${
                  isActive
                    ? 'bg-gradient-to-b from-[#16a34a] via-[#04783a] to-[#025429] text-white border border-[#86efac]/85 shadow-[0_8px_18px_rgba(4,120,87,0.34),inset_0_2px_1px_rgba(255,255,255,0.55)]'
                    : 'bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] text-[#0c2340] border border-white/90 shadow-[0_4px_12px_rgba(15,23,42,0.1),inset_0_1px_0_rgba(255,255,255,1)] hover:brightness-[0.98]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* TASK CARDS LIST */}
        <div className="space-y-3 pt-1">
          {/* FEATURED 1,000-COIN APP DOWNLOAD CHALLENGE CARD */}
          {(activeTab === 'all' || activeTab === 'play') && (() => {
            const isAppDone = Boolean(challengeState?.completed?.app_download_1000);
            return (
              <article
                key="app_download_1000"
                className="relative rounded-[26px] bg-gradient-to-b from-[#fefce8] via-white to-[#ecfdf5] border-2 border-emerald-300/80 shadow-[0_12px_28px_rgba(4,120,87,0.18),inset_0_1px_0_rgba(255,255,255,1)] px-3.5 py-3 flex items-center gap-3 overflow-hidden"
              >
                <div className="pointer-events-none absolute -top-6 -right-6 w-24 h-24 rounded-full bg-amber-300/25 blur-xl" />
                <TaskBadgeIcon type="app_download_1000" />

                <div className="min-w-0 flex-1 pr-1 relative z-10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-[#052e16] text-[9px] font-black uppercase tracking-wider mb-0.5 shadow-sm">
                        HOT CHALLENGE
                      </span>
                      <h3 className="font-display text-[17px] font-black text-[#081a36] leading-tight truncate">
                        Download App Task
                      </h3>
                      <p className="text-[12px] font-semibold text-[#334e68] mt-0.5 leading-snug">
                        Complete task and get 1000 coins
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 shrink-0 pt-0.5">
                      <span className="blowbot-icon-pulse inline-flex">
                        <GoldPesoCoinIcon size={22} />
                      </span>
                      <span className="font-mono-num text-[16px] font-black text-[#c25e00]">
                        +1,000
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-end gap-2">
                    {isAppDone ? (
                      <span className="h-9 px-4 rounded-full bg-gradient-to-b from-emerald-100 to-emerald-200 border border-emerald-400/70 text-[#045d31] text-xs font-black inline-flex items-center gap-1.5 shadow-sm">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Completed</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSfx();
                          setAppDownloadOpen(true);
                        }}
                        className="blowbot-btn-glow h-9 min-w-[120px] px-4 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] hover:brightness-110 active:scale-95 transition border border-[#86efac]/90 text-white text-[13.5px] font-black inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(4,120,87,0.38),inset_0_1.5px_0_rgba(255,255,255,0.5)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 stroke-[2.6] blowbot-icon-bounce" />
                        <span>Start Now</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })()}

          {visibleSocialTasks.map((task) => {
            const isCompleted = Boolean(challengeState?.completed?.[task.id]);
            const secsLeft = getTaskSecondsLeft(task.id);
            const isCountingDown = !isCompleted && secsLeft > 0;
            const isClaiming = Boolean(claimingIds[task.id]);

            return (
              <article
                key={task.id}
                className="relative rounded-[26px] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border border-white shadow-[0_10px_26px_rgba(6,78,59,0.12),inset_0_1px_0_rgba(255,255,255,1)] px-3.5 py-3 flex items-center gap-3"
              >
                <TaskBadgeIcon type={task.id} />

                <div className="min-w-0 flex-1 pr-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-[17px] font-black text-[#081a36] leading-tight truncate">
                        {task.title}
                      </h3>
                      <p className="text-[12px] font-medium text-[#334e68] mt-0.5 leading-snug">
                        {task.subtitle}
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 shrink-0 pt-0.5">
                      <GoldPesoCoinIcon size={21} />
                      <span className="font-mono-num text-[16px] font-black text-[#c25e00]">
                        +{task.rewardCoins}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-end gap-2">
                    {isCompleted ? (
                      <div className="flex items-center gap-2">
                        <a
                          href={task.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold text-[#0f5c4d] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <span className="h-9 px-4 rounded-full bg-gradient-to-b from-emerald-100 to-emerald-200 border border-emerald-400/70 text-[#045d31] text-xs font-black inline-flex items-center gap-1.5 shadow-sm">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Completed</span>
                        </span>
                      </div>
                    ) : isClaiming ? (
                      <span className="h-9 px-5 rounded-full bg-gradient-to-b from-[#16a34a] to-[#02612f] border border-[#86efac]/70 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_14px_rgba(4,120,87,0.3)]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Claiming...</span>
                      </span>
                    ) : isCountingDown ? (
                      <a
                        href={task.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-5 rounded-full bg-gradient-to-b from-[#f59e0b] to-[#d97706] border border-[#fef08a]/80 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_14px_rgba(217,119,6,0.32)] font-mono-num"
                      >
                        <Clock className="w-3.5 h-3.5 animate-pulse" />
                        <span>Wait {secsLeft}s</span>
                      </a>
                    ) : (
                      <a
                        href={task.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleStartSocialTask(task)}
                        className="blowbot-btn-glow h-9 min-w-[112px] px-4 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] hover:brightness-110 active:scale-95 transition border border-[#86efac]/85 text-white text-[13.5px] font-black inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(4,120,87,0.36),inset_0_1.5px_0_rgba(255,255,255,0.5)] cursor-pointer"
                      >
                        {startingId === task.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : task.id === 'youtube_watch' ? (
                          <Play className="w-3.5 h-3.5 fill-white blowbot-icon-pulse" />
                        ) : task.id === 'facebook_follow' ? (
                          <UserPlus className="w-3.5 h-3.5 stroke-[2.6] blowbot-icon-bounce" />
                        ) : (
                          <ExternalLink className="w-3.5 h-3.5 stroke-[2.6] blowbot-icon-wiggle" />
                        )}
                        <span>{task.actionLabel}</span>
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {/* PLAY MINI GAME (MINES) CARD */}
          {showMiniGameCard && (
            <article className="relative rounded-[26px] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border border-white shadow-[0_10px_26px_rgba(6,78,59,0.12),inset_0_1px_0_rgba(255,255,255,1)] px-3.5 py-3 flex items-center gap-3">
              <TaskBadgeIcon type="mini_game" />

              <div className="min-w-0 flex-1 pr-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-[17px] font-black text-[#081a36] leading-tight truncate">
                      Play Mini Game
                    </h3>
                    <p className="text-[12px] font-medium text-[#334e68] mt-0.5 leading-snug">
                      Try our fun game.
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 shrink-0 pt-0.5">
                    <GoldPesoCoinIcon size={21} />
                    <span className="font-mono-num text-[13.5px] font-black text-[#c25e00] whitespace-nowrap">
                      Up to 5,000
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      playClickSfx();
                      setMinesOpen(true);
                    }}
                    className="blowbot-btn-glow h-9 min-w-[112px] px-4 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] hover:brightness-110 active:scale-95 transition border border-[#86efac]/85 text-white text-[13.5px] font-black inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(4,120,87,0.36),inset_0_1.5px_0_rgba(255,255,255,0.5)] cursor-pointer"
                  >
                    <Gamepad2 className="w-4 h-4 stroke-[2.5] blowbot-icon-wiggle" />
                    <span>Play</span>
                  </button>
                </div>
              </div>
            </article>
          )}

          {/* Friendly notice when all social tasks in "All" are done */}
          {activeTab === 'all' && visibleSocialTasks.length === 0 && (
            <div className="rounded-2xl bg-white/80 border border-emerald-200 px-4 py-3 text-center text-xs font-bold text-[#045d31] shadow-sm">
              All social tasks completed! View them anytime in <strong>Watch</strong> &amp; <strong>Follow</strong>, or keep winning in <strong>Mines</strong>!
            </div>
          )}
        </div>
      </div>

      {/* CONGRATULATIONS CELEBRATION POPUP */}
      {congratsModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[1250] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Congratulations reward earned"
        >
          {/* Floating confetti sparkles */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
            {Array.from({ length: 18 }, (_, idx) => (
              <span
                key={idx}
                className="blowbot-sparkle-dot absolute rounded-full"
                style={{
                  left: `${(idx * 17 + 8) % 94}%`,
                  top: `${(idx * 23 + 12) % 86}%`,
                  width: `${idx % 2 === 0 ? 10 : 7}px`,
                  height: `${idx % 2 === 0 ? 10 : 7}px`,
                  background:
                    idx % 3 === 0 ? '#facc15' : idx % 3 === 1 ? '#34d399' : '#38bdf8',
                  animationDelay: `${(idx % 5) * 0.25}s`,
                  animationDuration: '2.2s',
                }}
              />
            ))}
          </div>

          <div className="relative w-full max-w-sm rounded-[30px] overflow-hidden border-2 border-amber-300/80 bg-gradient-to-b from-[#043927] via-[#03261b] to-[#021411] p-6 text-center text-white shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
            <button
              type="button"
              onClick={() => setCongratsModal(null)}
              aria-label="Close celebration"
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 flex items-center justify-center shadow-[0_0_36px_rgba(251,191,36,0.65)] mb-4">
              <Sparkles className="w-10 h-10 text-slate-950 blowbot-icon-pulse" />
            </div>

            <h2 className="font-display text-2xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-yellow-300 to-emerald-300 bg-clip-text text-transparent">
              Congratulations!
            </h2>
            <p className="text-xs font-semibold text-emerald-100/85 mt-1">
              You completed <strong className="text-white">{congratsModal.title}</strong>!
            </p>

            <div className="my-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-black/40 border border-amber-300/50">
              <GoldPesoCoinIcon size={28} />
              <span className="font-mono-num text-2xl font-black text-amber-300">
                +{congratsModal.rewardCoins} Coins
              </span>
            </div>

            <p className="text-[11px] font-medium text-emerald-200/80 mb-5">
              Moved to the <strong className="text-white capitalize">{congratsModal.targetTab}</strong> tab. Exchange anytime: 100 coins = ₱5.00!
            </p>

            <button
              type="button"
              onClick={() => {
                playClickSfx();
                const tab = congratsModal.targetTab;
                setCongratsModal(null);
                setActiveTab(tab);
              }}
              className="blowbot-btn-glow w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-green-400 to-amber-300 text-slate-950 font-display text-sm font-black shadow-[0_10px_28px_rgba(16,185,129,0.45)] cursor-pointer transition active:scale-[0.98]"
            >
              Awesome! Claimed
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Fullscreen Tagalog 1,000-Coin App Download Challenge */}
      <AppDownloadChallengeModal
        isOpen={appDownloadOpen}
        onCompleteClose={() => setAppDownloadOpen(false)}
        onOpenExchange={() => setExchangeOpen(true)}
      />

      {/* Fullscreen MINES Mini Game */}
      <MinesGameModal isOpen={minesOpen} onClose={() => setMinesOpen(false)} />

      {/* Coins Balance & Exchange Modal (Top-right Trophy Button) */}
      <ExchangeCoinsModal isOpen={exchangeOpen} onClose={() => setExchangeOpen(false)} />
    </div>
  );
}
