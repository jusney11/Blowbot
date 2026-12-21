import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Headset,
  HelpCircle,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { AppView } from '../types/vauls';
import { GrindBotLogo, GrindBotMascot } from './BrandLogo';

type AboutTab = 'overview' | 'help' | 'privacy' | 'terms';

export function AboutView() {
  const { setActiveView } = useVauls();
  const [activeTab, setActiveTab] = useState<AboutTab>('overview');

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden min-h-[calc(100vh-5.5rem)]">
      <div className="max-w-xl mx-auto space-y-5 relative z-10">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <button
            type="button"
            onClick={() => setActiveView(AppView.SETTINGS)}
            className="min-h-[42px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/45 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_4px_14px_rgba(3,24,94,0.3)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <h1 className="font-display text-lg sm:text-xl font-black tracking-tight text-[#081a36]">
            About BlowBot
          </h1>

          <span className="px-2.5 py-1 rounded-full bg-white/20 border border-sky-200/50 text-[11px] font-mono-num font-extrabold text-white">
            v2.0.0
          </span>
        </div>

        {/* Hero Mascot & Brand Card */}
        <div className="vauls-me-user-card rounded-[26px] p-5 sm:p-6 relative overflow-hidden">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2.5 min-w-0 flex-1">
              <GrindBotLogo size="md" />
              <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
                Your trusted Philippine micro-task, Daily Lucky Spin, smartphone redemption, and
                GCash / PayMaya rewards platform.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-400/20 border border-sky-200/55 text-[11px] font-bold text-white">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-200" />
                  <span>Verified Ledger &amp; Encrypted Vault</span>
                </div>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('grindbot:replay-intro'))}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-300/25 hover:bg-sky-300/40 border border-cyan-200/65 text-[11px] font-bold text-white transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-200" />
                  <span>Replay 3D Intro</span>
                </button>
              </div>
            </div>

            <div className="shrink-0">
              <GrindBotMascot className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-[0_10px_22px_rgba(3,24,94,0.5)]" pose="wave" />
            </div>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="vauls-me-glass-card rounded-full p-1 grid grid-cols-4 gap-1">
          {(
            [
              { id: 'overview', label: 'About' },
              { id: 'help', label: 'Help FAQ' },
              { id: 'privacy', label: 'Privacy' },
              { id: 'terms', label: 'Terms' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] rounded-full text-xs font-extrabold transition-all ${
                  active
                    ? 'vauls-me-primary-pill text-white'
                    : 'text-[#08349D] hover:bg-blue-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="space-y-3">
            <div className="vauls-me-glass-card rounded-[24px] p-5 space-y-4">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#062472]">
                What Makes BlowBot Different
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    Icon: Smartphone,
                    title: 'Smartphone Shop',
                    desc: 'Redeem Samsung, realme, Xiaomi, POCO, OPPO, vivo & more directly with your balance.',
                  },
                  {
                    Icon: Sparkles,
                    title: 'Daily Spin & Streaks',
                    desc: 'Claim Daily Check-In streaks and spin the Lucky Wheel every 24 hours for instant PHP credits.',
                  },
                  {
                    Icon: Trophy,
                    title: 'Weekly Podium Rewards',
                    desc: 'Compete fairly on Weekly, Monthly & All-Time real-user leaderboards for top cash prizes.',
                  },
                  {
                    Icon: Wallet,
                    title: 'GCash & PayMaya Payouts',
                    desc: 'Withdraw fixed tiers (₱500 or ₱1,000) directly to your bound Philippine e-wallet.',
                  },
                ].map(({ Icon, title, desc }) => (
                  <div
                    key={title}
                    className="rounded-2xl bg-white/85 border border-blue-200/80 p-3.5 space-y-1.5 shadow-sm"
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#041963] text-white flex items-center justify-center shadow-sm">
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <p className="font-display text-sm font-extrabold text-[#062472]">{title}</p>
                    <p className="text-xs text-[#1E3A8A]/85 leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Official Customer Service Card */}
            <div className="vauls-me-glass-card rounded-[24px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm sm:text-base font-extrabold text-[#062472]">
                  Official Customer Service
                </p>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Online
                </span>
              </div>
              <p className="text-xs text-[#1E3A8A]/85 leading-relaxed">
                Need help with your wallet, cashouts, Spin Wheel, Redeem Coins progress, or tasks?
                Start a live support conversation right inside BlowBot.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveView(AppView.CUSTOMER_SERVICE)}
                  className="min-h-[44px] px-4 rounded-xl vauls-me-primary-pill text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Headset className="w-4 h-4" />
                  <span>Open Customer Service</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('help')}
                  className="min-h-[44px] px-4 rounded-xl bg-white border border-blue-300 text-[#08349D] hover:bg-sky-50 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>View Help FAQ</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'help' && (
          <div className="vauls-me-glass-card rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#1D4ED8]" />
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#062472]">
                BlowBot Help Center
              </h2>
            </div>
            <div className="space-y-3 text-xs sm:text-sm text-[#1E3A8A]/90 leading-relaxed">
              <div className="rounded-2xl bg-white/80 border border-blue-200/75 p-3.5">
                <p className="font-extrabold text-[#062472] mb-1">
                  How does the Daily Lucky Spin work?
                </p>
                <p>
                  New verified accounts receive a special Welcome Spin plus 1 FREE Daily Lucky Spin
                  every 24 hours (UTC) for instant PHP credits or bonus tokens.
                </p>
              </div>
              <div className="rounded-2xl bg-white/80 border border-blue-200/75 p-3.5">
                <p className="font-extrabold text-[#062472] mb-1">
                  How do Referrals work?
                </p>
                <p>
                  Share your personal BlowBot referral link. Each verified signup through your
                  link rewards your account with +1 Free Spin automatically.
                </p>
              </div>
              <div className="rounded-2xl bg-white/80 border border-blue-200/75 p-3.5">
                <p className="font-extrabold text-[#062472] mb-1">
                  How do GCash &amp; PayMaya Withdrawals work?
                </p>
                <p>
                  Link your GCash or PayMaya mobile number in Bind E-Wallet. Once your Available
                  Balance reaches ₱500.00 PHP, pick ₱500 or ₱1,000 in Wallet. Processing takes 3 to
                  14 days and rejected payouts are refunded 100% automatically.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'privacy' && (
          <div className="vauls-me-glass-card rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#1D4ED8]" />
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#062472]">
                Privacy Policy
              </h2>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm text-[#1E3A8A]/90 leading-relaxed">
              <p>
                BlowBot isolates your private account information (email address and GCash /
                PayMaya wallet numbers) in encrypted owner-and-admin-only collections so other members
                can never inspect your personal details.
              </p>
              <p>
                Public leaderboards display only your chosen username, avatar, and eligible PHP
                earnings.
              </p>
              <p>
                All wallet credits, shop redemptions, and cashout requests are recorded on a tamper-resistant
                transaction ledger for security and verification.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'terms' && (
          <div className="vauls-me-glass-card rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#1D4ED8]" />
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#062472]">
                Terms &amp; Conditions
              </h2>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm text-[#1E3A8A]/90 leading-relaxed">
              <p>
                1. Each individual may register and operate strictly one BlowBot account.
                Duplicate accounts, self-referrals, automated scripts, or falsified task proof are
                prohibited and result in suspension.
              </p>
              <p>
                2. Task rewards, Wheel Spins, and Smartphone Shop redemptions are validated
                server-side to protect community integrity.
              </p>
              <p>
                3. Supported cashout tiers start at ₱500 and ₱1,000 PHP via bound GCash and PayMaya
                accounts subject to administrator review.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
