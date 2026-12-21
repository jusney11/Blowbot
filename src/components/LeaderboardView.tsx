import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Eye,
  Infinity as InfinityIcon,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { formatUsd, getUtcWeekKey, parseUserFriendlyError } from '../lib/format';
import { claimLeaderboardPrizeOnServer } from '../services/vaulsService';
import { AppView, type ProfileDoc, type UserStoryDoc } from '../types/vauls';
import {
  LaurelRankBadge,
  PodiumMedalBadge,
  WeeklyBannerRobotArtwork,
} from './BrandLogo';
import { StoryCreateIcon } from './ProfessionalIcons';

type LeaderboardPeriod = 'weekly' | 'monthly' | 'all_time';

const EXCLUDED_QA_UIDS = new Set<string>([
  'vauls_a7bf6242aca8798eadaef5793e338decd44d',
  'vauls_8bed959284bcacd4b8bb0d1b2eb4ef5c6565',
  'vauls_2ab164a18f51657f82ba04969429d4c41968',
  'vauls_e36a9a037c1dd291be65910cd815c05a4aa0',
  'vauls_af140f7904f14b3a59fdd33a6615bd66b9af',
  'vauls_b269736c7b0649ba3aa4767c46a30596b0f9',
  'vauls_66b4f735fdaa454a0fb0431369f1370571fd',
  'vauls_d27b42e34e89b0f44c0b4b73f0071e86db35',
  'vauls_15c4bcc08cfc4f7bc14ac5d3df51fed62812',
  'vauls_47eac1b70a757761d2f63ad820d845705fe0',
  'vauls_7bfe4a16ca1e47cfd5646ec434a6ad106281',
  'vauls_2179e15e9616c83cfeabef749f51baab078a',
  'vauls_fccad8232663578c9819247df44005bfe9a7',
  'vauls_c7f2d4ac7a04dd96034c33e896ce7ae2e93d',
  'vauls_628c872da9ace3e084e1ed5bd81767f94b31',
  'vauls_f2ccd5aa60361f31059b79d9a3f10ef76068',
  'vauls_857f35e8f0f47a54db020264076ae51fba98',
  'vauls_3efeb2e90c85a7d032f37a446e931ccc53ec',
  'vauls_521971808cd097a636ec6fcc3e3b2fc16c71',
  'vauls_9cd78154625e0646ec8a4abf8c8fd83dd6a6',
  'vauls_1528828223e67b60bd82f2705015fbdab108',
  'vauls_293223f030186613b44ec804e7e8ca5e38b3',
  'vauls_d0f4d04c907d70e50289ac6e5a4c37968149',
  'vauls_4902051d12dcd863ef8f7a7dcdb996ebb397',
  'vauls_a03ebc94eb6a4eef7cc58c63dcc9108b819a',
  'vauls_ed47af72c6afd2539d5739d8ee77049dd978',
  'vauls_c191bca956552815c0a5bd2abd030132f2cf',
  'vauls_f333d3ed150a8a147d4ea537057e7a01eedf',
  'vauls_23490f9fbf172fa1ddf1625572fb4199f711',
  'vauls_e00fb2aea99d797631d79e343a3129289d55',
  'vauls_772be42917cec9e351502047e0e56f2fbd22',
  'vauls_b090a5a58bc2bc55afc658aa9913f05714b6',
  'vauls_e7812b479e1b6c9afd1525170c2242d48025',
  'vauls_4d73f595e479b04beedc6dad5c774ff3b65a',
  'vauls_edda7fe6199efb4c8c0e374d6ceca50cd572',
  'vauls_fe9089c6f07ca2740f8fcbcadb8d07bb080d',
  'vauls_9a86b0a427d7fb63ef6eb396f899d770d58d',
  'vauls_06436099020f514b92621134e4cd0d650920',
  'vauls_d7c10a98f02aea4625d0f4faaf83fbbbbf09',
  'vauls_17ecc8864cca3e1056a526652d046f780ac1',
  'vauls_3513c8112a7c4d6f98957b41b7212a7cd965',
  'vauls_337a437475a47688448a2c9cb508065a8977',
  'vauls_f885d1a2770287c3cac07670a8ac3a77674f',
  'vauls_b5a73a49443de3017b5a2d6325d41a6bcd9b',
  'vauls_9fcdbee34a5a15cda03755657c85c0d51d5e',
  'vauls_7c9a5ee2a4ea4ca1239d5180651b26e450dd',
  'vauls_d6d7e61d5ae46aefab4bb9489d6262ad4ca7',
  'vauls_e4998faa5d1259698bbaf386005e68662175',
  'vauls_e5ae7efd89b3b90eeb9deaa2fe416c16334e',
  'vauls_bcc9ecde8c7e6e7412f710d90545bb4ecaf1',
  'vauls_f92685755157bf7cb188a80a19fb529895eb',
  'vauls_bb3b9907011b0de09d7ffba41dac0ffe502b',
  'vauls_a5705b5f39cbfecdfc355b8ea497708001bd',
  'vauls_1fe5d17f737aed57eb6150bf33fa98ab9d00',
  'vauls_00b4b8e054e9565eda7d19ef1e9f88dde8bb',
  'vauls_439b1fb4c8d5d34f3b0b2ec149f5b34595c7',
  'vauls_0c61019745e4c40dc66642bfefa89a01a18c',
  'vauls_b1fd57c7885e69b84d994758766a077893f4',
  'vauls_7de2972a02d8698c9e414ab52ca58eef7e1e',
  'vauls_110e5deb1cb9da2394acee93dffb8bbb1fc3',
  'vauls_dbd81171eb1b8bc8ef1b1f6019106d12b1af',
]);

const BOT_USERNAME_PREFIXES = [
  'inv_',
  'usr_',
  'user_',
  'user1_',
  'f1_',
  'f2_',
  'v_',
  'story_',
  'bob_',
];

const BOT_NAME_KEYWORDS = [
  'test inviter',
  'user obj',
  'user one',
  'friend one',
  'friend two',
  'story alice',
  'alice wonder',
  'justine tester',
  'justine qa',
  'alice test',
  'bob builder',
];

function isExcludedFromPublicLeaderboard(p: ProfileDoc): boolean {
  if (p.hiddenFromLeaderboard === true) return true;
  if (EXCLUDED_QA_UIDS.has(p.uid)) return true;
  const uname = (p.username || '').trim().toLowerCase();
  const dname = (p.displayName || '').trim().toLowerCase();

  if (
    uname === 'vauls_admin' ||
    uname === 'barrientosjustine51' ||
    uname === 'admin_justine'
  ) {
    return true;
  }

  // Filter test, synthetic, bot, AI, and computer accounts
  if (BOT_USERNAME_PREFIXES.some((pre) => uname.startsWith(pre))) return true;
  if (BOT_NAME_KEYWORDS.some((kw) => dname.includes(kw) || uname.includes(kw))) return true;

  // AI, Bot, or Computer indicators
  if (
    uname.includes('bot') ||
    uname.includes('robot') ||
    uname.includes('ai_') ||
    uname.includes('_ai') ||
    uname.startsWith('ai') ||
    uname.includes('computer') ||
    dname.includes('bot') ||
    dname.includes('robot') ||
    dname.includes('ai ') ||
    dname.includes(' ai') ||
    dname.includes('computer')
  ) {
    return true;
  }

  // Keyboard spam / consonant cluster heuristic (random gibberish)
  const cleanU = uname.replace(/[^a-z]/g, '');
  if (cleanU.length >= 6) {
    const vowels = (cleanU.match(/[aeiou]/g) || []).length;
    if (vowels / cleanU.length < 0.18) return true;
    if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(cleanU)) return true;
  }

  return false;
}

function getWeeklyResetCountdownLabel(nowMs: number): string {
  const now = new Date(nowMs);
  const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const daysUntilMonday = utcDay === 0 ? 1 : 8 - utcDay;
  const nextMondayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + daysUntilMonday,
    0,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMondayUtcMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h ${mins}m`;
}

function UserAvatar({
  profile,
  sizeClass = 'w-12 h-12',
  ringClass = 'ring-2 ring-sky-400/60',
  hasStory = false,
  onClick,
}: {
  profile: ProfileDoc;
  sizeClass?: string;
  ringClass?: string;
  hasStory?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const initial = (profile.username || profile.displayName || 'G')[0].toUpperCase();
  const effectiveRing = hasStory
    ? 'ring-[3px] ring-cyan-300 ring-offset-2 ring-offset-[#041963] shadow-[0_0_20px_rgba(56,189,248,0.7)] cursor-pointer hover:scale-105 active:scale-95 transition-all'
    : ringClass;

  const avatarElement = profile.avatarUrl ? (
    <img
      src={profile.avatarUrl}
      alt={`${profile.username} avatar`}
      referrerPolicy="no-referrer"
      className={`${sizeClass} rounded-full object-cover ${effectiveRing} bg-[#041963] shrink-0`}
    />
  ) : (
    <div
      className={`${sizeClass} rounded-full ${effectiveRing} ${
        hasStory
          ? 'bg-gradient-to-br from-cyan-400 via-blue-600 to-indigo-800'
          : 'bg-gradient-to-br from-sky-400 via-blue-600 to-blue-900'
      } flex items-center justify-center font-display font-extrabold text-white shrink-0 shadow-[inset_0_2px_10px_rgba(255,255,255,0.28)]`}
    >
      {initial}
    </div>
  );

  return (
    <div className="relative inline-block shrink-0" onClick={onClick}>
      {avatarElement}
      {hasStory && (
        <span
          title="Active Story"
          className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-cyan-400 border-2 border-[#041963] shadow-[0_0_8px_rgba(56,189,248,0.9)] animate-pulse"
        />
      )}
    </div>
  );
}

export function LeaderboardView() {
  const {
    firebaseUser,
    profileDoc,
    walletDoc,
    leaderboardProfiles,
    transactions,
    setActiveView,
    pushToast,
    setSelectedProfileUid,
    setSelectedStory,
    activeStories,
    setPostStoryOpen,
  } = useVauls();
  const [period, setPeriod] = useState<LeaderboardPeriod>('weekly');
  const [claimingPrize, setClaimingPrize] = useState(false);
  const [showAllRanks, setShowAllRanks] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const storiesByUid = useMemo(() => {
    const map = new Map<string, UserStoryDoc>();
    for (const s of activeStories) {
      map.set(s.uid, s);
    }
    return map;
  }, [activeStories]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const currentWeekKey = getUtcWeekKey();
  const weeklyCountdown = useMemo(() => getWeeklyResetCountdownLabel(nowMs), [nowMs]);

  // Live balance based on active period tab: weekly, monthly, or all-time
  const getLiveBalanceCents = (p: ProfileDoc): number => {
    if (period === 'weekly') {
      return Math.max(0, p.weeklyEarningsCents ?? p.totalEligibleEarningsCents);
    }
    if (period === 'monthly') {
      return Math.max(0, p.monthlyEarningsCents ?? p.totalEligibleEarningsCents);
    }
    if (firebaseUser?.uid && p.uid === firebaseUser.uid && walletDoc) {
      return Math.max(0, walletDoc.availableBalanceCents);
    }
    return Math.max(0, p.totalEligibleEarningsCents);
  };

  // Real human users sorted strictly highest-to-lowest by live balance
  const realUsersSorted = useMemo(() => {
    const merged = [...leaderboardProfiles];
    if (
      firebaseUser?.uid &&
      profileDoc &&
      !isExcludedFromPublicLeaderboard(profileDoc) &&
      !merged.some((item) => item.uid === profileDoc.uid)
    ) {
      merged.push(profileDoc);
    }

    return merged
      .filter((p) => !isExcludedFromPublicLeaderboard(p) && getLiveBalanceCents(p) >= 0)
      .sort((a, b) => {
        const diff = getLiveBalanceCents(b) - getLiveBalanceCents(a);
        if (diff !== 0) return diff;
        return a.username.localeCompare(b.username);
      });
  }, [leaderboardProfiles, profileDoc, firebaseUser?.uid, walletDoc?.availableBalanceCents, period]);

  // Natural Top 1, Top 2, Top 3 podium placement for real users
  const { top1, top2, top3, rest } = useMemo(() => {
    const slot1 = realUsersSorted[0] || null;
    const slot2 = realUsersSorted[1] || null;
    const slot3 = realUsersSorted[2] || null;
    const remaining = realUsersSorted.slice(3, 50);

    return { top1: slot1, top2: slot2, top3: slot3, rest: remaining };
  }, [realUsersSorted]);

  const myPodiumRank = useMemo(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return 0;
    if (top1?.uid === uid) return 1;
    if (top2?.uid === uid) return 2;
    if (top3?.uid === uid) return 3;
    return 0;
  }, [firebaseUser?.uid, top1, top2, top3]);

  const alreadyClaimedThisWeek = useMemo(() => {
    return transactions.some(
      (tx) => tx.type === 'leaderboard_prize' && tx.referenceId === currentWeekKey
    );
  }, [transactions, currentWeekKey]);

  const myPublicProfile = useMemo(() => {
    if (!firebaseUser?.uid) return null;
    if (profileDoc && isExcludedFromPublicLeaderboard(profileDoc)) return null;
    return realUsersSorted.find((p) => p.uid === firebaseUser.uid) || profileDoc || null;
  }, [firebaseUser?.uid, profileDoc, realUsersSorted]);

  const myDisplayRankLabel = useMemo(() => {
    if (!myPublicProfile || isExcludedFromPublicLeaderboard(myPublicProfile)) return '';
    if (myPodiumRank > 0) return `#${myPodiumRank}`;
    const restIdx = rest.findIndex((p) => p.uid === myPublicProfile.uid);
    if (restIdx >= 0) return `#${restIdx + 4}`;
    return '—';
  }, [myPublicProfile, myPodiumRank, rest]);

  const handleClaimPrize = async () => {
    if (claimingPrize || myPodiumRank === 0 || alreadyClaimedThisWeek) return;
    setClaimingPrize(true);
    try {
      const result = await claimLeaderboardPrizeOnServer();
      pushToast(
        'success',
        `Weekly Top #${result.rank} Reward Credited!`,
        `+${formatUsd(result.prizeCents)} PHP has been added to your Available Balance.`
      );
    } catch (err) {
      pushToast('error', 'Weekly Reward Unavailable', parseUserFriendlyError(err));
    } finally {
      setClaimingPrize(false);
    }
  };

  // Show first 5 ranked rows by default (matching reference) and ensure current user stays visible; "View All" reveals full standings
  const visibleRestRows = useMemo(() => {
    if (showAllRanks || rest.length <= 5) {
      return rest.map((prof, idx) => ({ prof, rankNumber: idx + 4 }));
    }
    const sliced = rest.slice(0, 5).map((prof, idx) => ({ prof, rankNumber: idx + 4 }));
    if (firebaseUser?.uid) {
      const myIdx = rest.findIndex((p) => p.uid === firebaseUser.uid);
      if (myIdx >= 5) {
        sliced.push({ prof: rest[myIdx], rankNumber: myIdx + 4 });
      }
    }
    return sliced;
  }, [rest, showAllRanks, firebaseUser?.uid]);

  const primaryViewAccountUid = top1?.uid || myPublicProfile?.uid || null;

  return (
    <div className="max-w-2xl lg:max-w-3xl mx-auto space-y-5 vauls-lb-stage-bg pb-4">
      {/* Subtle Cosmic Neon Particles & Ambient Glow Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden -z-10"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[540px] h-[360px] rounded-full vauls-glow-orb-purple" />
        <div className="absolute top-[36%] left-1/2 -translate-x-1/2 w-[420px] h-[300px] rounded-full vauls-glow-orb-fuchsia" />
        <span className="vauls-lb-particle top-[14%] left-[8%] w-1.5 h-1.5" />
        <span className="vauls-lb-particle vauls-lb-particle--gold vauls-lb-particle--d1 top-[26%] right-[10%] w-2 h-2" />
        <span className="vauls-lb-particle vauls-lb-particle--d2 top-[48%] left-[6%] w-2 h-2" />
        <span className="vauls-lb-particle vauls-lb-particle--gold vauls-lb-particle--d3 top-[52%] right-[8%] w-1.5 h-1.5" />
        <span className="vauls-lb-particle vauls-lb-particle--d1 bottom-[24%] left-[12%] w-1.5 h-1.5" />
        <span className="vauls-lb-particle vauls-lb-particle--d2 bottom-[20%] right-[14%] w-2 h-2" />
      </div>

      {/* 1. HEADER — Back + Home | Gold Trophy + Leaderboard | Glowing Post Story */}
      <header className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => setActiveView(AppView.HOME)}
          className="min-h-[42px] -ml-1 px-1.5 inline-flex items-center gap-1.5 text-sky-100/90 hover:text-white transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-sky-200" />
          <span className="text-sm sm:text-base font-semibold tracking-tight">Home</span>
        </button>

        <div className="flex items-center justify-center gap-2 min-w-0">
          <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#081a36] truncate">
            Leaderboard
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setPostStoryOpen(true)}
          className="vauls-lb-post-btn min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 rounded-full text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shrink-0"
        >
          <StoryCreateIcon className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Post Story</span>
        </button>
      </header>

      {/* 2. WEEKLY TOP REWARDS BANNER — Traveling Electric-Blue Border + GrindBot Mascot Pedestal + Gold ₱20,000 */}
      <section className="vauls-neon-balance-outer">
        <div aria-hidden="true" className="vauls-neon-balance-aura" />
        <div className="vauls-neon-balance-frame">
          <div aria-hidden="true" className="vauls-neon-perimeter-pulse" />
          <div
            aria-hidden="true"
            className="vauls-neon-comet-rotor vauls-neon-comet-rotor--border"
          />

          <div className="vauls-lb-banner-surface px-4 py-4 sm:px-6 sm:py-5">
            <div aria-hidden="true" className="vauls-neon-glass-sheen" />
            <span
              aria-hidden="true"
              className="vauls-lb-particle vauls-lb-particle--gold top-3 right-10 w-1.5 h-1.5"
            />
            <span
              aria-hidden="true"
              className="vauls-lb-particle vauls-lb-particle--d2 bottom-5 left-12 w-1.5 h-1.5"
            />

            <div className="relative z-10 flex items-center gap-3 sm:gap-5">
              {/* Left Animated GrindBot Mascot on Electric-Blue Pedestal */}
              <div className="shrink-0 -ml-1 sm:ml-0">
                <WeeklyBannerRobotArtwork className="w-24 h-24 sm:w-32 sm:h-28" />
              </div>

              {/* Right Weekly Top Rewards Headline & Countdown */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#031347]/75 border border-amber-400/75 shadow-[0_0_16px_rgba(251,191,36,0.3)]">
                  <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300/30 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-300 whitespace-nowrap">
                    Weekly Top Rewards
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-sky-100/90 font-medium pt-0.5">
                  <Clock className="w-3.5 h-3.5 text-sky-200/85 shrink-0" />
                  <span>Resets in {weeklyCountdown}</span>
                </div>

                <p className="text-sm sm:text-base font-bold text-white leading-tight">
                  Top winners can win up to
                </p>

                <p className="font-display font-mono-num text-4xl sm:text-5xl font-black tracking-tight vauls-lb-gold-amount leading-none pt-0.5">
                  ₱20,000
                </p>
              </div>
            </div>

            <p className="relative z-10 text-[11px] sm:text-xs text-sky-100/85 text-center leading-relaxed mt-3 max-w-md mx-auto">
              Top 1, Top 2, and Top 3 podium holders receive Weekly Top Rewards every week.
            </p>

            {/* Preserved Dynamic Weekly Reward Claim Action for Podium Holders */}
            {myPodiumRank > 0 && (
              <div className="relative z-10 mt-3.5 flex justify-center">
                <button
                  type="button"
                  disabled={claimingPrize || alreadyClaimedThisWeek}
                  onClick={() => void handleClaimPrize()}
                  className="min-h-[42px] px-5 py-2 rounded-full vauls-btn-gold text-xs sm:text-sm font-extrabold text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {alreadyClaimedThisWeek
                      ? `Top #${myPodiumRank} Weekly Claimed`
                      : claimingPrize
                      ? 'Claiming...'
                      : `Claim Weekly Top #${myPodiumRank} Reward`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. LEADERBOARD PERIOD TABS — Weekly / Monthly / All-Time */}
      <div className="vauls-lb-tabs-shell rounded-full p-1 grid grid-cols-3 gap-1">
        {(
          [
            { key: 'weekly', label: 'Weekly', Icon: Trophy },
            { key: 'monthly', label: 'Monthly', Icon: Calendar },
            { key: 'all_time', label: 'All-Time', Icon: InfinityIcon },
          ] as const
        ).map(({ key, label, Icon }) => {
          const isActive = period === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`min-h-[40px] sm:min-h-[44px] px-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                isActive
                  ? 'vauls-lb-tab-active text-white'
                  : 'text-sky-200/80 hover:text-white'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  isActive ? 'text-white' : 'text-sky-300/80'
                }`}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* 4. TOP 3 PODIUM — Futuristic 3D Pedestals (#2 Left | #1 Center Elevated | #3 Right) */}
      <section className="relative pt-3 pb-1 px-0.5 sm:px-3">
        {/* Radial Gold + Electric Blue Stage Backlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-56 h-56 sm:w-72 sm:h-72 rounded-full vauls-glow-orb-gold"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 w-[92%] h-32 rounded-full vauls-glow-orb-violet-wide"
        />
        <span
          aria-hidden="true"
          className="vauls-lb-particle vauls-lb-particle--gold top-6 left-[34%] w-1.5 h-1.5"
        />
        <span
          aria-hidden="true"
          className="vauls-lb-particle vauls-lb-particle--gold vauls-lb-particle--d1 top-8 right-[34%] w-1.5 h-1.5"
        />
        <span
          aria-hidden="true"
          className="vauls-lb-particle vauls-lb-particle--d2 top-20 left-[12%] w-1.5 h-1.5"
        />
        <span
          aria-hidden="true"
          className="vauls-lb-particle vauls-lb-particle--d3 top-20 right-[12%] w-1.5 h-1.5"
        />

        <div className="relative z-10 grid grid-cols-3 gap-1.5 sm:gap-4 items-end text-center">
          {/* #2 SILVER PODIUM (Left) */}
          <div className="flex flex-col items-center min-w-0">
            <div className="mb-1">
              <PodiumMedalBadge rank={2} />
            </div>

            {top2 ? (
              (() => {
                const story2 = storiesByUid.get(top2.uid);
                const hasStory2 = Boolean(story2);
                return (
                  <>
                    <div className="relative z-20 -mb-4">
                      <UserAvatar
                        profile={top2}
                        sizeClass="w-16 h-16 sm:w-20 sm:h-20 text-2xl sm:text-3xl"
                        ringClass="ring-[2.5px] ring-slate-200/95 shadow-[0_0_22px_rgba(226,232,240,0.55),0_0_32px_rgba(56,189,248,0.5)] cursor-pointer hover:scale-105 transition-transform"
                        hasStory={hasStory2}
                        onClick={() => {
                          if (story2) setSelectedStory(story2);
                          else setSelectedProfileUid(top2.uid);
                        }}
                      />
                    </div>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedProfileUid(top2.uid)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedProfileUid(top2.uid);
                        }
                      }}
                      className="vauls-podium-pedestal-silver w-full rounded-t-2xl rounded-b-xl pt-6 pb-3 px-1.5 sm:px-3 min-h-[138px] sm:min-h-[164px] flex flex-col items-center justify-end cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      <LaurelRankBadge rank={2} />
                      <p className="text-[11px] sm:text-sm font-bold text-white truncate max-w-full mt-1">
                        {top2.username}
                      </p>
                      <p className="font-mono-num text-xs sm:text-base font-extrabold text-white mt-0.5 whitespace-nowrap">
                        {formatUsd(getLiveBalanceCents(top2))}
                      </p>
                      <div className="mt-2 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#041963]/90 border border-sky-300/50 text-[9px] sm:text-[11px] font-bold text-sky-100 inline-flex items-center gap-1 max-w-full shadow-[0_0_12px_rgba(37,99,235,0.35)]">
                        <Trophy className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-300 shrink-0" />
                        <span className="truncate">Top 2 Reward</span>
                      </div>
                    </div>
                  </>
                );
              })()
            ) : (
              <>
                <div className="relative z-20 -mb-4 w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-dashed border-slate-300/45 bg-[#041963]/85 flex items-center justify-center font-mono-num text-sm font-bold text-slate-200/80">
                  #2
                </div>
                <div className="vauls-podium-pedestal-silver w-full rounded-t-2xl rounded-b-xl pt-6 pb-3 px-1.5 sm:px-3 min-h-[138px] sm:min-h-[164px] flex flex-col items-center justify-end">
                  <LaurelRankBadge rank={2} />
                  <p className="text-[11px] sm:text-sm font-semibold text-slate-200/80 mt-1">
                    Open Spot
                  </p>
                  <div className="mt-2 px-2 py-0.5 rounded-full bg-[#041963]/85 border border-sky-300/40 text-[9px] sm:text-[11px] font-bold text-sky-100/85 inline-flex items-center gap-1 max-w-full">
                    <Trophy className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                    <span className="truncate">Top 2 Reward</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* #1 GOLD CHAMPION PODIUM (Center — Elevated & Radiant Gold) */}
          <div className="flex flex-col items-center min-w-0 -mt-3">
            <div className="mb-1">
              <PodiumMedalBadge rank={1} />
            </div>

            {top1 ? (
              (() => {
                const story1 = storiesByUid.get(top1.uid);
                const hasStory1 = Boolean(story1);
                return (
                  <>
                    <div className="relative z-20 -mb-4">
                      <UserAvatar
                        profile={top1}
                        sizeClass="w-20 h-20 sm:w-24 sm:h-24 text-3xl sm:text-4xl"
                        ringClass="ring-[3px] ring-amber-300 shadow-[0_0_32px_rgba(251,191,36,0.78),0_0_46px_rgba(245,158,11,0.45)] cursor-pointer hover:scale-105 transition-transform"
                        hasStory={hasStory1}
                        onClick={() => {
                          if (story1) setSelectedStory(story1);
                          else setSelectedProfileUid(top1.uid);
                        }}
                      />
                    </div>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedProfileUid(top1.uid)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedProfileUid(top1.uid);
                        }
                      }}
                      className="vauls-podium-pedestal-gold w-full rounded-t-2xl rounded-b-xl pt-7 pb-3.5 px-1.5 sm:px-3.5 min-h-[164px] sm:min-h-[192px] flex flex-col items-center justify-end cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      <LaurelRankBadge rank={1} />
                      <p className="text-xs sm:text-base font-extrabold text-white truncate max-w-full mt-1">
                        {top1.username}
                      </p>
                      <p className="font-mono-num text-sm sm:text-xl font-black text-amber-300 vauls-activity-amount-gold mt-0.5 whitespace-nowrap">
                        {formatUsd(getLiveBalanceCents(top1))}
                      </p>
                      <div className="mt-2.5 px-2 sm:px-3 py-1 rounded-full bg-gradient-to-r from-amber-700/90 via-amber-500/90 to-yellow-600/90 border border-amber-200/85 shadow-[0_0_18px_rgba(251,191,36,0.5)] text-[9px] sm:text-[11px] font-extrabold text-amber-50 inline-flex items-center gap-1 max-w-full">
                        <Trophy className="w-3 h-3 text-amber-100 shrink-0" />
                        <span className="truncate">Top 1 Reward</span>
                      </div>
                    </div>
                  </>
                );
              })()
            ) : (
              <>
                <div className="relative z-20 -mb-4 w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-dashed border-amber-300/55 bg-[#041963]/90 flex items-center justify-center font-mono-num text-base font-extrabold text-amber-300/90">
                  #1
                </div>
                <div className="vauls-podium-pedestal-gold w-full rounded-t-2xl rounded-b-xl pt-7 pb-3.5 px-1.5 sm:px-3.5 min-h-[164px] sm:min-h-[192px] flex flex-col items-center justify-end">
                  <LaurelRankBadge rank={1} />
                  <p className="text-xs sm:text-base font-bold text-amber-200/90 mt-1">Open Spot</p>
                  <div className="mt-2.5 px-2.5 py-1 rounded-full bg-amber-600/40 border border-amber-300/60 text-[9px] sm:text-[11px] font-extrabold text-amber-100 inline-flex items-center gap-1 max-w-full">
                    <Trophy className="w-3 h-3 text-amber-200 shrink-0" />
                    <span className="truncate">Top 1 Reward</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* #3 BRONZE PODIUM (Right) */}
          <div className="flex flex-col items-center min-w-0">
            <div className="mb-1">
              <PodiumMedalBadge rank={3} />
            </div>

            {top3 ? (
              (() => {
                const story3 = storiesByUid.get(top3.uid);
                const hasStory3 = Boolean(story3);
                return (
                  <>
                    <div className="relative z-20 -mb-4">
                      <UserAvatar
                        profile={top3}
                        sizeClass="w-16 h-16 sm:w-20 sm:h-20 text-2xl sm:text-3xl"
                        ringClass="ring-[2.5px] ring-amber-400/90 shadow-[0_0_22px_rgba(245,158,11,0.52),0_0_30px_rgba(56,189,248,0.45)] cursor-pointer hover:scale-105 transition-transform"
                        hasStory={hasStory3}
                        onClick={() => {
                          if (story3) setSelectedStory(story3);
                          else setSelectedProfileUid(top3.uid);
                        }}
                      />
                    </div>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedProfileUid(top3.uid)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedProfileUid(top3.uid);
                        }
                      }}
                      className="vauls-podium-pedestal-bronze w-full rounded-t-2xl rounded-b-xl pt-6 pb-3 px-1.5 sm:px-3 min-h-[138px] sm:min-h-[164px] flex flex-col items-center justify-end cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      <LaurelRankBadge rank={3} />
                      <p className="text-[11px] sm:text-sm font-bold text-white truncate max-w-full mt-1">
                        {top3.username}
                      </p>
                      <p className="font-mono-num text-xs sm:text-base font-extrabold text-white mt-0.5 whitespace-nowrap">
                        {formatUsd(getLiveBalanceCents(top3))}
                      </p>
                      <div className="mt-2 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#041963]/90 border border-amber-400/55 text-[9px] sm:text-[11px] font-bold text-amber-100 inline-flex items-center gap-1 max-w-full shadow-[0_0_12px_rgba(245,158,11,0.28)]">
                        <Trophy className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-300 shrink-0" />
                        <span className="truncate">Top 3 Reward</span>
                      </div>
                    </div>
                  </>
                );
              })()
            ) : (
              <>
                <div className="relative z-20 -mb-4 w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-dashed border-orange-400/45 bg-[#041963]/85 flex items-center justify-center font-mono-num text-sm font-bold text-orange-300/80">
                  #3
                </div>
                <div className="vauls-podium-pedestal-bronze w-full rounded-t-2xl rounded-b-xl pt-6 pb-3 px-1.5 sm:px-3 min-h-[138px] sm:min-h-[164px] flex flex-col items-center justify-end">
                  <LaurelRankBadge rank={3} />
                  <p className="text-[11px] sm:text-sm font-semibold text-orange-200/80 mt-1">
                    Open Spot
                  </p>
                  <div className="mt-2 px-2 py-0.5 rounded-full bg-[#041963]/85 border border-amber-400/40 text-[9px] sm:text-[11px] font-bold text-amber-200/80 inline-flex items-center gap-1 max-w-full">
                    <Trophy className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                    <span className="truncate">Top 3 Reward</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Glowing Curved Stage Base Ring */}
        <div
          aria-hidden="true"
          className="vauls-podium-stage-floor h-5 sm:h-6 -mt-2 mx-2 rounded-[100%]"
        />

        {/* Centered Glowing Gold View Account CTA Flanked by Neon Chevrons */}
        {primaryViewAccountUid && (
          <div className="relative z-10 mt-2.5 flex items-center justify-center gap-3 sm:gap-4">
            <ChevronsRight
              aria-hidden="true"
              className="w-6 h-6 text-sky-400"
            />
            <button
              type="button"
              onClick={() => setSelectedProfileUid(primaryViewAccountUid)}
              className="vauls-podium-view-gold-btn min-h-[42px] px-6 sm:px-8 py-2 rounded-full text-xs sm:text-sm font-extrabold text-amber-100 inline-flex items-center gap-2"
            >
              <Eye className="w-4 h-4 text-amber-300 shrink-0" />
              <span>View Account</span>
            </button>
            <ChevronsLeft
              aria-hidden="true"
              className="w-6 h-6 text-amber-400"
            />
          </div>
        )}
      </section>

      {/* 5. RANKED USER LIST PANEL — Traveling Electric-Blue Border + Pill User Rows */}
      <section className="vauls-neon-balance-outer">
        <div aria-hidden="true" className="vauls-neon-balance-aura" />
        <div className="vauls-neon-balance-frame">
          <div aria-hidden="true" className="vauls-neon-perimeter-pulse" />
          <div
            aria-hidden="true"
            className="vauls-neon-comet-rotor vauls-neon-comet-rotor--border"
          />

          <div className="vauls-lb-list-surface p-4 sm:p-5 space-y-3.5">
            {/* List Panel Header */}
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <Star className="w-6 h-6 text-amber-300 fill-amber-400/20 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-extrabold text-amber-300 leading-tight truncate">
                    Weekly Podium Rewards
                  </h2>
                  <p className="text-[11px] sm:text-xs text-sky-200/80 truncate">
                    Top 1, Top 2 &amp; Top 3 Winners
                  </p>
                </div>
              </div>

              {rest.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllRanks((prev) => !prev)}
                  className="text-xs sm:text-sm font-bold text-sky-100 hover:text-amber-300 inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>{showAllRanks ? 'Show Less' : 'View All'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Pill-Shaped Ranked User Rows (#4+) */}
            {visibleRestRows.length > 0 ? (
              <div className="space-y-2.5">
                {visibleRestRows.map(({ prof, rankNumber }) => {
                  const isMe = prof.uid === firebaseUser?.uid;
                  const profStory = storiesByUid.get(prof.uid);
                  const hasStory = Boolean(profStory);

                  return (
                    <div
                      key={prof.uid}
                      onClick={() => setSelectedProfileUid(prof.uid)}
                      className={`rounded-full px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3 cursor-pointer ${
                        isMe ? 'vauls-lb-row-highlight' : 'vauls-lb-row'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                        <div className="flex items-center justify-center gap-1 min-w-[28px] sm:min-w-[34px] shrink-0">
                          {isMe && (
                            <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                          )}
                          <span
                            className={`font-mono-num text-sm font-extrabold text-center ${
                              isMe ? 'text-white' : 'text-sky-200/90'
                            }`}
                          >
                            {rankNumber}
                          </span>
                        </div>

                        <UserAvatar
                          profile={prof}
                          sizeClass="w-10 h-10 text-base"
                          ringClass={
                            isMe
                              ? 'ring-2 ring-cyan-300 shadow-[0_0_14px_rgba(56,189,248,0.75)]'
                              : 'ring-[1.5px] ring-sky-300/65 shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                          }
                          hasStory={hasStory}
                          onClick={(e) => {
                            if (hasStory && profStory) {
                              e.stopPropagation();
                              setSelectedStory(profStory);
                            }
                          }}
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs sm:text-sm font-bold text-white truncate">
                              {prof.username}
                            </p>
                            {hasStory && (
                              <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/35 shrink-0">
                                Story
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] sm:text-[11px] text-sky-200/70 leading-tight">
                            Balance
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
                        <span className="font-mono-num text-xs sm:text-sm font-extrabold text-white whitespace-nowrap">
                          {formatUsd(getLiveBalanceCents(prof))}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedProfileUid(prof.uid);
                          }}
                          className="vauls-lb-view-pill px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-100 shrink-0" />
                          <span>View</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : !top1 && !top2 && !top3 ? (
              <div className="py-8 text-center space-y-2">
                <Trophy className="w-9 h-9 text-amber-300 mx-auto" />
                <p className="text-sm sm:text-base font-bold text-white">
                  Weekly Leaderboard Standings
                </p>
                <p className="text-xs text-sky-200/75">
                  Grow your balance to climb the podium and unlock Weekly Top Rewards.
                </p>
              </div>
            ) : (
              <p className="text-xs text-sky-200/75 text-center py-4">
                Top 3 podium leaders are currently holding all active leaderboard ranks.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 6. CURRENT USER SUMMARY CARD ("You") — Dynamic Live Rank, Balance & Claim Action */}
      {myPublicProfile && !isExcludedFromPublicLeaderboard(myPublicProfile) && (
        (() => {
          const myStory = storiesByUid.get(myPublicProfile.uid);
          const hasMyStory = Boolean(myStory);
          return (
            <div className="vauls-lb-row-highlight rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono-num text-sm sm:text-base font-extrabold text-amber-300 px-2.5 py-1 rounded-xl bg-[#031347]/70 border border-amber-400/50 shrink-0">
                  {myDisplayRankLabel}
                </span>
                <UserAvatar
                  profile={myPublicProfile}
                  sizeClass="w-10 h-10 text-base"
                  ringClass="ring-2 ring-cyan-300/85 shadow-[0_0_12px_rgba(56,189,248,0.65)]"
                  hasStory={hasMyStory}
                  onClick={() => {
                    if (myStory) setSelectedStory(myStory);
                    else setSelectedProfileUid(myPublicProfile.uid);
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-white truncate">
                      You (@{myPublicProfile.username})
                    </p>
                    {hasMyStory && (
                      <span className="text-[9px] uppercase font-black px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/35">
                        Story
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-sky-100/80">
                    {myPodiumRank > 0
                      ? `Top #${myPodiumRank} Weekly Reward Unlocked`
                      : 'Your Live Balance'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                <button
                  type="button"
                  onClick={() => setSelectedProfileUid(myPublicProfile.uid)}
                  className="vauls-lb-view-pill px-3 py-1.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5 text-sky-100" />
                  <span>My Account</span>
                </button>

                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-sky-200/80 font-semibold">
                    Balance
                  </p>
                  <p className="font-mono-num text-base sm:text-lg font-extrabold text-amber-300 whitespace-nowrap">
                    {formatUsd(getLiveBalanceCents(myPublicProfile))}
                  </p>
                </div>

                {myPodiumRank > 0 && !alreadyClaimedThisWeek && (
                  <button
                    type="button"
                    disabled={claimingPrize}
                    onClick={() => void handleClaimPrize()}
                    className="min-h-[40px] px-3.5 py-2 rounded-full vauls-btn-gold text-xs font-extrabold text-slate-950 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {claimingPrize ? 'Claiming...' : 'Claim Reward'}
                  </button>
                )}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
