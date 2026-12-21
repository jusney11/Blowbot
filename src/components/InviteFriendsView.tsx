import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Gift,
  Link2,
  Share2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { formatDateTime, formatPhp, formatTimeAgo } from '../lib/format';
import { playClickSfx } from '../lib/soundEffects';
import { AppView } from '../types/vauls';
import { ExchangeCoinsModal } from './ExchangeCoinsModal';
import { ReferralTierLine } from './ReferralTierLine';

export function InviteFriendsView() {
  const {
    userDoc,
    profileDoc,
    walletDoc,
    coinsBalance,
    referralsInvited,
    wheelPayoutHistory,
    wheelRoundResetAtMs,
    setActiveView,
    pushToast,
  } = useVauls();

  const [exchangeOpen, setExchangeOpen] = useState(false);

  const referralCode = userDoc?.referralCode || profileDoc?.referralCode || 'BLOWBOT';
  const referralLink = `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`;

  const totalInvited =
    wheelRoundResetAtMs > 0
      ? referralsInvited.length
      : Math.max(referralsInvited.length, walletDoc?.totalInvited ?? 0);
  const verifiedList = referralsInvited.filter((r) => r.status === 'verified');
  const successfulReferrals =
    wheelRoundResetAtMs > 0
      ? verifiedList.length
      : Math.max(verifiedList.length, walletDoc?.successfulReferrals ?? 0);

  const totalReferralCoinsEarned = verifiedList.reduce(
    (sum, item) => sum + Math.max(0, Number(item.coinsRewardGranted || 0)),
    0
  );

  const copyText = async (value: string, label: string) => {
    playClickSfx();
    try {
      await navigator.clipboard.writeText(value);
      pushToast('success', `${label} Copied!`, value);
    } catch {
      pushToast('error', 'Clipboard Error', 'Please select and copy manually.');
    }
  };

  const handleShare = async () => {
    playClickSfx();
    const shareData = {
      title: 'Join me on BlowBot — Earn 20–100 Coins & ₱20 Rewards!',
      text: 'Register on BlowBot using my referral link to earn coins, play Mines, spin the wheel, and withdraw PHP!',
      url: referralLink,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // user cancelled share sheet or unsupported in iframe; fall back to copy
      }
    }
    await copyText(referralLink, 'Referral Link');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Header matching Challenge section */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setActiveView(AppView.HOME);
          }}
          className="h-10 px-3.5 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_4px_12px_rgba(6,78,59,0.12)] inline-flex items-center gap-1.5 text-[#081a36] text-xs font-extrabold cursor-pointer active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4 text-[#047a3b]" />
          <span>Home</span>
        </button>

        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#047a3b]" />
          <h1 className="font-display text-2xl font-black text-[#081a36] tracking-tight">
            Invite Friends
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setExchangeOpen(true);
          }}
          className="h-10 px-3 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border border-amber-100 shadow-[0_4px_14px_rgba(217,119,6,0.28)] inline-flex items-center gap-1.5 text-[#052e16] text-xs font-black cursor-pointer active:scale-95 transition"
        >
          <ArrowRightLeft className="w-3.5 h-3.5 stroke-[2.6]" />
          <span className="font-mono-num">{coinsBalance}</span>
        </button>
      </div>

      {/* Main Referral Hero + Link Card (Challenge Aesthetic) */}
      <div className="rounded-[28px] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border border-white shadow-[0_12px_30px_rgba(6,78,59,0.12),inset_0_1px_0_rgba(255,255,255,1)] p-5 sm:p-7 space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] border-2 border-[#86efac]/85 flex items-center justify-center shadow-[0_8px_22px_rgba(4,120,87,0.34)]">
            <UserPlus className="w-8 h-8 text-white" />
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-black text-[#081a36] pt-1 leading-tight">
            Earn <span className="text-[#047a3b]">20–100 Coins</span> Per Invite!
          </h2>
          <p className="text-xs sm:text-sm font-medium text-[#334e68] max-w-md mx-auto leading-relaxed">
            Every friend who registers through your link earns you{' '}
            <strong className="text-[#c25e00]">20 to 100 Coins</strong> sent straight to{' '}
            <strong className="text-[#047a3b]">Exchange Coins</strong> (100 coins = ₱5.00), separate from the{' '}
            <strong className="text-[#047a3b]">Redeem Coins (₱20)</strong> real balance wheel!
          </p>
        </div>

        {/* Glossy Emerald Hero Link Box */}
        <div className="relative rounded-[24px] overflow-hidden bg-gradient-to-r from-[#027a34] via-[#048c3e] to-[#025b29] border-2 border-[#6ee7b7]/80 shadow-[0_12px_28px_rgba(4,120,87,0.3),inset_0_2px_0_rgba(255,255,255,0.45)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-white inline-flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-[#bef264]" />
              <span>Your Personal Referral Link</span>
            </p>
            <span className="text-[11px] font-mono-num font-bold text-[#d9f99d]">
              ID: {referralCode}
            </span>
          </div>
          <div className="rounded-2xl bg-black/25 border border-emerald-200/40 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs sm:text-sm font-mono-num text-white truncate px-1">
              {referralLink}
            </span>
            <button
              type="button"
              onClick={() => void copyText(referralLink, 'Referral Link')}
              className="h-10 px-4 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 hover:brightness-105 text-[#052e16] text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow active:scale-95 transition"
            >
              <Copy className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Copy Link</span>
            </button>
          </div>
        </div>

        {/* Glossy Primary Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="w-full h-12 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] hover:brightness-110 border border-[#86efac]/85 shadow-[0_8px_20px_rgba(4,120,87,0.34),inset_0_1.5px_0_rgba(255,255,255,0.5)] text-sm font-black text-white flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Referral Link</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playClickSfx();
              setExchangeOpen(true);
            }}
            className="w-full h-12 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-emerald-300/65 shadow-[0_6px_14px_rgba(6,78,59,0.1)] text-sm font-black text-[#081a36] flex items-center justify-center gap-2 cursor-pointer hover:brightness-95 active:scale-95 transition"
          >
            <Coins className="w-4 h-4 text-[#c25e00]" />
            <span>Exchange Coins ({coinsBalance})</span>
          </button>
        </div>

        {/* Read-Only Referred Status */}
        {userDoc?.referredByCode && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-[#047a3b] font-black uppercase tracking-wider">
                  Joined via Referral Link
                </p>
                <p className="text-sm font-black text-[#081a36] truncate">
                  Referred by: @{userDoc.referredByCode}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400 text-[#045d31] text-[10px] font-black uppercase tracking-wider shrink-0">
              Verified
            </span>
          </div>
        )}

        {/* Reward Ladder */}
        <div className="rounded-2xl bg-[#f0fbf6] border border-emerald-200 p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-amber-600" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-[#081a36]">
                Referral Reward Ladder (A · B · C)
              </h3>
              <p className="text-xs text-[#334e68]">
                Signup coins go to Exchange Coins. Redeem Coins (₱20) pays real balance.
              </p>
            </div>
          </div>

          <ReferralTierLine variant="light" />
        </div>

        {/* 4 Crisp Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white border border-emerald-100 shadow-sm p-3.5 text-center">
            <p className="text-[11px] font-bold text-[#334e68]">Total Invited</p>
            <p className="font-mono-num text-xl font-black text-[#081a36] mt-0.5">
              {totalInvited}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-emerald-100 shadow-sm p-3.5 text-center">
            <p className="text-[11px] font-bold text-[#334e68]">Successful</p>
            <p className="font-mono-num text-xl font-black text-[#047a3b] mt-0.5">
              {successfulReferrals}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-amber-200 shadow-sm p-3.5 text-center">
            <p className="text-[11px] font-bold text-[#334e68]">Invite Coins</p>
            <p className="font-mono-num text-xl font-black text-[#c25e00] mt-0.5">
              +{totalReferralCoinsEarned}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-amber-200 shadow-sm p-3.5 text-center">
            <p className="text-[11px] font-bold text-[#334e68]">Exchange Balance</p>
            <p className="font-mono-num text-xl font-black text-[#047a3b] mt-0.5">
              {coinsBalance}
            </p>
          </div>
        </div>
      </div>

      {/* Referral History */}
      <div className="rounded-[28px] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border border-white shadow-[0_12px_28px_rgba(6,78,59,0.12)] p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-lg font-black text-[#081a36]">Referral History</h3>

        {referralsInvited.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <Users className="w-9 h-9 text-[#047a3b]/70 mx-auto" />
            <p className="text-sm font-black text-[#081a36]">No referral signups yet</p>
            <p className="text-xs text-[#334e68] max-w-xs mx-auto">
              Share your link above! Every registration gives <strong>20–100 Coins</strong> for
              Exchange Coins (100 coins = ₱5.00), plus +1 spin for Redeem Coins (₱20).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-emerald-100">
            {referralsInvited.map((item) => {
              const coinsGranted = Math.max(0, Number(item.coinsRewardGranted || 0));
              const cashCents = Math.max(0, Number(item.cashRewardCents || 0));
              const milestoneCents = Math.max(0, Number(item.milestoneRewardCents || 0));
              const friendEarnedCents = Math.max(0, Number(item.referredTotalEarningsCents || 0));
              const isVerified = item.status === 'verified';
              const tierBUnlocked = Boolean(item.milestone50Paid);
              const tierCUnlocked = Boolean(item.milestone500Paid);

              return (
                <div key={item.referredUid} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center shrink-0">
                        <CheckCircle2
                          className={`w-5 h-5 ${
                            isVerified ? 'text-[#047a3b]' : 'text-amber-500'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-[#081a36] truncate">
                          @{item.referredUsername}
                        </p>
                        <p className="text-xs text-[#334e68]">
                          {formatTimeAgo(item.createdAt)} ·{' '}
                          {isVerified ? 'Registered via Referral Link' : 'Under Review'}
                        </p>
                      </div>
                    </div>
                    {isVerified ? (
                      <div className="text-right shrink-0">
                        {coinsGranted > 0 ? (
                          <p className="font-mono-num text-sm font-black text-[#c25e00] whitespace-nowrap">
                            +{coinsGranted} Coins
                          </p>
                        ) : cashCents + milestoneCents > 0 ? (
                          <p className="font-mono-num text-sm font-black text-[#c25e00] whitespace-nowrap">
                            +{formatPhp(cashCents + milestoneCents)}
                          </p>
                        ) : null}
                        <p className="font-mono-num text-[11px] font-bold text-[#047a3b] whitespace-nowrap">
                          {coinsGranted > 0 ? 'Sent to Exchange' : 'Verified Invite'}
                        </p>
                      </div>
                    ) : (
                      <span className="font-mono-num text-xs font-black text-amber-600 whitespace-nowrap shrink-0">
                        Pending
                      </span>
                    )}
                  </div>

                  {isVerified && (
                    <div className="rounded-xl bg-[#f0fbf6] border border-emerald-200 px-3 py-2 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-[#047a3b] text-white text-[10px] font-black inline-flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                        <div className="leading-tight">
                          <span className="block text-[10px] font-bold text-[#081a36]">A · Signup</span>
                          <span className="block font-mono-num text-[10px] font-bold text-[#c25e00]">
                            {coinsGranted > 0 ? `+${coinsGranted} Coins` : `+${formatPhp(cashCents)}`}
                          </span>
                        </div>
                      </div>

                      <div
                        aria-hidden="true"
                        className={`h-[2px] flex-1 min-w-[12px] rounded-full ${
                          tierBUnlocked ? 'bg-emerald-500' : 'bg-emerald-200'
                        }`}
                      />

                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-black inline-flex items-center justify-center shrink-0 ${
                            tierBUnlocked
                              ? 'bg-emerald-500 text-white'
                              : 'bg-white border border-emerald-300 text-[#047a3b]'
                          }`}
                        >
                          {tierBUnlocked ? <Check className="w-3 h-3 stroke-[3]" /> : 'B'}
                        </span>
                        <div className="leading-tight">
                          <span className="block text-[10px] font-bold text-[#081a36]">
                            B · ₱50 Goal
                          </span>
                          <span className="block font-mono-num text-[10px] text-[#334e68]">
                            {tierBUnlocked
                              ? '+₱5.00 Paid'
                              : `${formatPhp(Math.min(friendEarnedCents, 5000))}/₱50`}
                          </span>
                        </div>
                      </div>

                      <div
                        aria-hidden="true"
                        className={`h-[2px] flex-1 min-w-[12px] rounded-full ${
                          tierCUnlocked ? 'bg-amber-500' : 'bg-emerald-200'
                        }`}
                      />

                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-black inline-flex items-center justify-center shrink-0 ${
                            tierCUnlocked
                              ? 'bg-amber-500 text-white'
                              : 'bg-white border border-amber-300 text-amber-600'
                          }`}
                        >
                          {tierCUnlocked ? <Check className="w-3 h-3 stroke-[3]" /> : 'C'}
                        </span>
                        <div className="leading-tight">
                          <span className="block text-[10px] font-bold text-[#081a36]">
                            C · ₱500 Goal
                          </span>
                          <span className="block font-mono-num text-[10px] text-[#334e68]">
                            {tierCUnlocked
                              ? '+₱79.00 Paid'
                              : `${formatPhp(Math.min(friendEarnedCents, 50000))}/₱500`}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Persistent Completed ₱20 Rewards History (Real Balance Payouts) */}
      {wheelPayoutHistory.length > 0 && (
        <div className="rounded-[28px] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border border-white shadow-[0_12px_28px_rgba(6,78,59,0.12)] p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <h3 className="font-display text-lg font-black text-[#081a36]">
                ₱20 Real Balance History
              </h3>
            </div>
            <span className="text-xs font-mono-num font-black text-[#047a3b]">
              {wheelPayoutHistory.length} Won
            </span>
          </div>
          <div className="divide-y divide-emerald-100">
            {wheelPayoutHistory.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-black text-[#081a36]">₱20.00 Reward Completed</p>
                  <p className="text-xs text-[#334e68] font-mono-num">
                    {formatDateTime(item.completedAtIso || item.completedAtMs)}
                  </p>
                </div>
                <span className="font-mono-num text-base font-black text-[#047a3b] shrink-0">
                  +{formatPhp(item.amountCents || 2000)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ExchangeCoinsModal isOpen={exchangeOpen} onClose={() => setExchangeOpen(false)} />
    </div>
  );
}
