import React, { memo, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Flame,
  Gift,
  Loader2,
  RotateCw,
  Trophy,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  formatDateTime,
  formatPhpWhole,
  getNextUtcMidnightCountdown,
  getUtcDateParts,
  getYesterdayUtcDateKey,
  parseUserFriendlyError,
} from '../lib/format';
import { playClickSfx, playErrorSfx } from '../lib/soundEffects';
import { claimDailyStreakBonus, selectCampaignApi } from '../services/vaulsService';
import { AppView } from '../types/vauls';
import { GiftBoxCoinsArtwork } from './BrandLogo';

const DailyBonusCountdown = memo(function DailyBonusCountdown() {
  const [countdownText, setCountdownText] = useState(() => getNextUtcMidnightCountdown());

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdownText(getNextUtcMidnightCountdown());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return <span>{countdownText}</span>;
});



function formatCampaignExpiryHms(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function DailyBonusView() {
  const {
    firebaseUser,
    walletDoc,
    settings,
    campaignState,
    spinBalance,
    wheelPayoutHistory,
    giftsEntryMode,
    setGiftsEntryMode,
    setActiveView,
    setWheelModalOpen,
    setWheelShowWelcomeIntro,
    refreshAuthUser,
    pushToast,
  } = useVauls();

  const [claiming, setClaiming] = useState(false);
  const [selectingCampaign, setSelectingCampaign] = useState<'redeem_coins' | null>(null);
  const [hubNowMs, setHubNowMs] = useState<number>(() => Date.now());
  const hubExpiryTriggeredRef = useRef<number>(0);

  useEffect(() => {
    if (giftsEntryMode === 'cellphone') {
      setGiftsEntryMode('hub');
    }
  }, [giftsEntryMode, setGiftsEntryMode]);

  // Live 1-second ticker so the Redeem coins billboard clock always counts down live
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setHubNowMs(now);
      if (
        campaignState?.status === 'active' &&
        campaignState.expiresAtMs > 0 &&
        now >= campaignState.expiresAtMs &&
        hubExpiryTriggeredRef.current !== campaignState.expiresAtMs
      ) {
        hubExpiryTriggeredRef.current = campaignState.expiresAtMs;
        void refreshAuthUser()
          .then(() => {
            pushToast(
              'info',
              '24-Hour Gift Timer Expired',
              'Your previous gift timer expired and restarted! You can open Redeem Coins (₱20) again.'
            );
          })
          .catch(() => {});
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [campaignState?.status, campaignState?.expiresAtMs, refreshAuthUser, pushToast]);

  const { dateKey } = getUtcDateParts();
  const yesterdayKey = getYesterdayUtcDateKey();

  const lastClaimDate = walletDoc?.lastDailyClaimDateKey || '';
  const claimedToday = lastClaimDate === dateKey;
  const savedStreak = walletDoc?.currentStreak ?? 0;

  let displayStreak = 0;
  let targetDay = 1;
  if (claimedToday) {
    displayStreak = savedStreak;
    targetDay = savedStreak;
  } else if (lastClaimDate === yesterdayKey && savedStreak >= 1 && savedStreak < 7) {
    displayStreak = savedStreak;
    targetDay = savedStreak + 1;
  } else {
    displayStreak = 0;
    targetDay = 1;
  }

  const rewardDays = [
    { day: 1, cents: settings.day1Cents || 500, spins: 0 },
    { day: 2, cents: settings.day2Cents || 500, spins: 0 },
    { day: 3, cents: 0, spins: settings.day3Spins || 5 },
    { day: 4, cents: settings.day4Cents || 1000, spins: 0 },
    { day: 5, cents: settings.day5Cents || 1500, spins: 0 },
    { day: 6, cents: settings.day6Cents || 5000, spins: 0 },
    { day: 7, cents: settings.day7Cents || 9000, spins: 0 },
  ];

  const todaysReward = rewardDays[Math.max(0, targetDay - 1)] ?? rewardDays[0];
  const todaysRewardLabel =
    todaysReward.spins > 0
      ? `${todaysReward.spins} Spins`
      : formatPhpWhole(todaysReward.cents);

  const isCampaignUnexpired =
    campaignState?.status === 'active' &&
    (campaignState.expiresAtMs === 0 || hubNowMs < campaignState.expiresAtMs);

  const chosenCampaignType =
    isCampaignUnexpired &&
    (campaignState.campaignType === 'redeem_coins' || campaignState.campaignType === 'free_cellphone')
      ? campaignState.campaignType
      : null;

  // Live ticking countdown: uses server campaign expiresAtMs when active,
  // or counts down to next UTC midnight so the billboard timer NEVER freezes at 23:47:11.
  const activeExpiryLabel =
    isCampaignUnexpired && campaignState?.expiresAtMs
      ? formatCampaignExpiryHms(Math.max(0, campaignState.expiresAtMs - hubNowMs))
      : (() => {
          const d = new Date(hubNowMs);
          const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
          return formatCampaignExpiryHms(Math.max(0, nextMidnight - hubNowMs));
        })();

  const handleSelectRedeemCoins = async () => {
    playClickSfx();
    setSelectingCampaign('redeem_coins');
    try {
      const res = await selectCampaignApi('redeem_coins');
      const shouldShowWelcomeIntro =
        !res.alreadyActive || (spinBalance?.totalSpinsUsed ?? 0) === 0;
      setWheelShowWelcomeIntro(shouldShowWelcomeIntro);
      setWheelModalOpen(true);
    } catch (err) {
      playErrorSfx();
      const friendly = parseUserFriendlyError(err);
      pushToast('error', 'Unable to open Redeem Coins', friendly);
    } finally {
      setSelectingCampaign(null);
    }
  };

  const handleClaim = async () => {
    if (!firebaseUser || claimedToday) return;
    setClaiming(true);
    try {
      const res = await claimDailyStreakBonus(firebaseUser.uid, settings);
      pushToast(
        'success',
        `Day ${res.streakDay} Bonus Claimed!`,
        res.rewardSpins > 0
          ? `+${res.rewardSpins} Free Spins credited directly to your Spin Wheel.`
          : `+${formatPhpWhole(res.rewardCents)} credited directly to your BlowBot wallet.`
      );
    } catch (err) {
      pushToast('error', 'Could not claim bonus', parseUserFriendlyError(err));
    } finally {
      setClaiming(false);
    }
  };

  // ============================================================================
  // MODE A: EARN CREDITS & GIFTS HUB (Exact Unaltered Redeem Coins ₱20 Billboard)
  // ============================================================================
  if (giftsEntryMode === 'hub' || giftsEntryMode === 'cellphone') {
    return (
      <div className="max-w-md mx-auto space-y-4 pb-6">
        {/* Header matching Challenge section */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveView(AppView.HOME)}
            className="min-h-[38px] px-3.5 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_4px_12px_rgba(6,78,59,0.12)] inline-flex items-center gap-1.5 text-[#081a36] text-xs font-extrabold cursor-pointer transition active:scale-95"
          >
            <ArrowLeft className="w-4 h-4 text-[#047a3b]" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-1.5">
            <Gift className="w-5 h-5 text-[#047a3b]" />
            <h1 className="font-display text-xl font-black text-[#081a36] tracking-tight">
              Gifts &amp; Rewards
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setGiftsEntryMode('streak')}
            className="min-h-[38px] px-3.5 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] border border-[#86efac]/85 shadow-[0_6px_14px_rgba(4,120,87,0.3)] inline-flex items-center gap-1 text-white text-xs font-black cursor-pointer transition active:scale-95"
          >
            <Flame className="w-3.5 h-3.5 text-[#fef08a]" />
            <span>Streak</span>
          </button>
        </div>

        {/* Exact Attached Billboard Image — Live Ticking Clock Overlays Baked 23:47:11 */}
        <div className="relative w-full rounded-[26px] overflow-hidden shadow-[0_22px_54px_rgba(2,10,30,0.75)] select-none">
          <img
            src="/assets/aistudio/file_000000006d848209a2eaf036de3a3202_5f424233.png"
            alt="Redeem coins ₱20 & Daily Streak Bonus"
            className="w-full h-auto block"
            draggable={false}
          />

          {/* Live Ticking Timer Cover directly over baked 23:47:11 digits */}
          <div
            aria-live="off"
            className="pointer-events-none absolute left-[14.2%] top-[53.8%] w-[26.5%] h-[7.8%] z-10 flex items-center bg-[#022116] rounded-md px-1"
          >
            <span className="font-mono-num text-[clamp(14px,4.5vw,21px)] font-extrabold tracking-[0.04em] text-[#a3ff3c] leading-none tabular-nums drop-shadow-[0_0_6px_rgba(163,255,60,0.4)]">
              {activeExpiryLabel}
            </span>
          </div>

          {/* Top Interactive Hitbox: Redeem Coins / Get now > */}
          <button
            type="button"
            disabled={selectingCampaign !== null}
            onClick={() => void handleSelectRedeemCoins()}
            aria-label="Open Redeem coins ₱20 Spin Wheel"
            className="absolute left-[2.5%] top-[15%] w-[95%] h-[54%] z-20 rounded-[24px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-wait"
          >
            {selectingCampaign === 'redeem_coins' && (
              <span className="absolute right-[6%] bottom-[12%] px-3.5 py-2 rounded-full bg-[#021226]/90 border border-emerald-300/60 inline-flex items-center gap-1.5 text-xs font-black text-emerald-200 shadow-lg">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Opening...</span>
              </span>
            )}
          </button>

          {/* Bottom Interactive Hitbox: Daily Streak Bonus */}
          <button
            type="button"
            onClick={() => setGiftsEntryMode('streak')}
            aria-label="Open Daily Streak Bonus"
            className="absolute left-[2.5%] top-[72%] w-[95%] h-[23%] z-20 rounded-[20px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          />
        </div>

        {/* Live round timer readout neatly below image when active */}
        {chosenCampaignType === 'redeem_coins' && (
          <div className="flex items-center justify-center">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/95 border border-emerald-200 text-xs font-mono-num font-black text-[#081a36] shadow-[0_6px_18px_rgba(4,120,87,0.16)]">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Active round ends in {activeExpiryLabel}</span>
            </span>
          </div>
        )}

        {/* Persistent History of Completed ₱20 Rewards (Date & Time) */}
        {wheelPayoutHistory.length > 0 && (
          <div className="rounded-[24px] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border-2 border-white p-4 space-y-2.5 shadow-[0_10px_26px_rgba(4,120,87,0.16)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h2 className="font-display text-sm font-black text-[#081a36]">
                  ₱20 Rewards History
                </h2>
              </div>
              <span className="text-[11px] font-mono-num font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                {wheelPayoutHistory.length} Won
              </span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              {wheelPayoutHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-white border border-emerald-100 px-3 py-2 flex items-center justify-between gap-2 text-xs shadow-sm"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#081a36] truncate">₱20.00 Reward Claimed</p>
                    <p className="text-[11px] text-[#334e68] font-mono-num">
                      {formatDateTime(item.completedAtIso || item.completedAtMs)}
                    </p>
                  </div>
                  <span className="font-mono-num font-black text-emerald-700 shrink-0">
                    +{formatPhpWhole(item.amountCents || 2000)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // MODE C: 7-DAY DAILY STREAK CALENDAR VIEW ("Me"-Styled Blue + White)
  // ============================================================================
  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden">
      <div className="max-w-xl mx-auto space-y-5 relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setGiftsEntryMode('hub')}
            className="min-h-[42px] px-3.5 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_4px_12px_rgba(6,78,59,0.12)] inline-flex items-center gap-1.5 text-[#081a36] font-extrabold transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-xs font-bold">Free Gifts</span>
          </button>
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-cyan-200" />
            <h1 className="font-display text-xl font-black text-white">Daily Bonus</h1>
          </div>
          <button
            type="button"
            onClick={() => setActiveView(AppView.HOME)}
            className="min-h-[42px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/40 text-xs font-bold text-white transition-colors"
          >
            Home
          </button>
        </div>

        {/* Streak Summary Hero Card */}
        <div className="vauls-me-user-card rounded-[24px] p-5 text-center space-y-3">
          <div className="flex justify-center">
            <GiftBoxCoinsArtwork className="w-28 h-24" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-sky-200/90">
              Daily Streak
            </p>
            <div className="inline-flex items-center justify-center gap-2">
              <Flame className="w-6 h-6 text-amber-300 fill-amber-400" />
              <span className="font-display text-3xl font-black text-amber-300">
                {displayStreak} {displayStreak === 1 ? 'Day' : 'Days'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-sky-100/90 pt-0.5">
              Keep logging in daily to unlock bigger rewards! Today&apos;s reward:{' '}
              <strong className="font-mono-num text-white">{todaysRewardLabel}</strong>
            </p>
          </div>
        </div>

        {/* White Frosted Calendar Card */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-4 py-1 rounded-t-xl">
            <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
              7-DAY STREAK REWARDS
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[22px] rounded-b-[22px] p-4 sm:p-6 space-y-5 text-center">
            {!claimedToday && (
              <div className="rounded-2xl p-3.5 border border-amber-300 bg-amber-50 flex items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0">
                    <Flame className="w-5 h-5 fill-slate-950" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-amber-800 uppercase tracking-wider">
                      Streak Bonus Available
                    </p>
                    <p className="text-xs text-[#08246E] font-semibold truncate">
                      Ready to claim Day {targetDay} reward (+{todaysRewardLabel})
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider whitespace-nowrap shrink-0">
                  Claim Now
                </span>
              </div>
            )}

            {/* 7-Day Reward Calendar: Row 1 (Days 1-4) + Row 2 (Days 5-7) */}
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {rewardDays.slice(0, 4).map((item) => {
                  const isClaimed = claimedToday ? item.day <= displayStreak : item.day < targetDay;
                  const isCurrent = !claimedToday && item.day === targetDay;
                  const isSpinsDay = item.spins > 0;
                  const rewardText = isSpinsDay ? `${item.spins} Spins` : formatPhpWhole(item.cents);
                  return (
                    <div
                      key={item.day}
                      className={`relative rounded-2xl p-3 border transition-all flex flex-col items-center justify-center gap-1.5 ${
                        isClaimed
                          ? 'bg-emerald-50 border-emerald-300'
                          : isCurrent
                          ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/70 shadow-sm'
                          : isSpinsDay
                          ? 'bg-sky-50 border-sky-300'
                          : 'bg-white/85 border-blue-200/80'
                      }`}
                    >
                      {isCurrent && (
                        <span className="absolute -top-2 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow">
                          TODAY
                        </span>
                      )}
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${
                          isClaimed
                            ? 'bg-emerald-500 text-white'
                            : isCurrent
                            ? 'bg-amber-400 text-slate-950 font-bold'
                            : isSpinsDay
                            ? 'bg-sky-500 text-white'
                            : 'bg-blue-100 text-[#1D4ED8]'
                        }`}
                      >
                        {isClaimed ? (
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        ) : isSpinsDay ? (
                          <RotateCw className="w-3.5 h-3.5" />
                        ) : (
                          <Gift className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold ${
                          isCurrent ? 'text-amber-800 font-bold' : 'text-slate-600'
                        }`}
                      >
                        Day {item.day}
                      </span>
                      <span
                        className={`font-mono-num text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                          isCurrent
                            ? 'text-amber-700'
                            : isSpinsDay
                            ? 'text-sky-700'
                            : 'text-[#08246E]'
                        }`}
                      >
                        {rewardText}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {rewardDays.slice(4, 7).map((item) => {
                  const isClaimed = claimedToday ? item.day <= displayStreak : item.day < targetDay;
                  const isCurrent = !claimedToday && item.day === targetDay;
                  const isDay7 = item.day === 7;
                  return (
                    <div
                      key={item.day}
                      className={`relative rounded-2xl p-3.5 border transition-all flex flex-col items-center justify-center gap-1.5 ${
                        isClaimed
                          ? 'bg-emerald-50 border-emerald-300'
                          : isCurrent
                          ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/75 shadow-sm'
                          : isDay7
                          ? 'bg-blue-50 border-blue-300'
                          : 'bg-white/85 border-blue-200/80'
                      }`}
                    >
                      {isCurrent && (
                        <span className="absolute -top-2 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow">
                          TODAY
                        </span>
                      )}
                      {isDay7 && !isClaimed ? (
                        <Trophy className="w-6 h-6 text-amber-500" />
                      ) : (
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center ${
                            isClaimed
                              ? 'bg-emerald-500 text-white'
                              : isCurrent
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'bg-blue-100 text-[#1D4ED8]'
                          }`}
                        >
                          {isClaimed ? (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          ) : (
                            <Gift className="w-3.5 h-3.5" />
                          )}
                        </div>
                      )}
                      <span
                        className={`text-xs font-semibold ${
                          isCurrent ? 'text-amber-800 font-bold' : 'text-slate-600'
                        }`}
                      >
                        Day {item.day}
                      </span>
                      <span
                        className={`font-mono-num text-sm sm:text-base font-extrabold ${
                          isDay7 || isCurrent ? 'text-amber-700' : 'text-[#08246E]'
                        }`}
                      >
                        {formatPhpWhole(item.cents)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Claim Button */}
            <button
              type="button"
              disabled={claimedToday || claiming}
              onClick={() => void handleClaim()}
              className={`w-full min-h-[54px] rounded-full text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 transition-all ${
                claimedToday
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'vauls-me-primary-pill text-white hover:brightness-105'
              }`}
            >
              {claimedToday ? (
                <Gift className="w-5 h-5" />
              ) : (
                <Flame className="w-5 h-5 text-amber-300 fill-amber-300" />
              )}
              <span>
                {claimedToday
                  ? `Day ${displayStreak} Claimed Today`
                  : claiming
                  ? 'Claiming Reward...'
                  : `Claim Day ${targetDay} Reward (${todaysRewardLabel})`}
              </span>
            </button>

            {/* Next Reward Countdown */}
            <div className="pt-1 space-y-1">
              <p className="text-xs text-slate-500">Next reward in:</p>
              <div className="inline-flex items-center gap-2 font-mono-num text-xl sm:text-2xl font-extrabold text-[#08246E]">
                <Clock className="w-5 h-5 text-[#1D4ED8]" />
                <DailyBonusCountdown />
              </div>
              <p className="text-[11px] text-slate-500">
                Missing a consecutive UTC day resets the streak back to Day 1.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
