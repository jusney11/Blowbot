import React from 'react';
import { Award, Coins, Sparkles, UserPlus } from 'lucide-react';

interface ReferralTierLineProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

interface TierStep {
  code: 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  rewardLabel: string;
  secondaryLabel?: string;
}

const TIER_STEPS: TierStep[] = [
  {
    code: 'A',
    title: 'Friend Registers via Link',
    subtitle: 'Instant coins sent to Exchange Coins (100 coins = ₱5.00)',
    rewardLabel: '20–100 Coins',
    secondaryLabel: '+1 Spin (Redeem ₱20)',
  },
  {
    code: 'B',
    title: 'Friend Earns ₱50',
    subtitle: 'Auto-bonus once your invite reaches ₱50 total earnings',
    rewardLabel: '+₱5.00',
    secondaryLabel: 'Tier B Milestone',
  },
  {
    code: 'C',
    title: 'Friend Earns ₱500',
    subtitle: 'Mega bonus once your invite reaches ₱500 total earnings',
    rewardLabel: '+₱79.00',
    secondaryLabel: 'Tier C Milestone',
  },
];

export function ReferralTierLine({ variant = 'light', compact = false }: ReferralTierLineProps) {
  const isLight = variant === 'light';

  const nodeCircleClass = (code: TierStep['code']) => {
    if (code === 'A') {
      return 'bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white border-sky-200/80 shadow-[0_4px_12px_rgba(37,99,235,0.32)]';
    }
    if (code === 'B') {
      return 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-emerald-200/80 shadow-[0_4px_12px_rgba(16,185,129,0.3)]';
    }
    return 'bg-gradient-to-br from-amber-500 to-orange-500 text-white border-amber-200/85 shadow-[0_4px_12px_rgba(245,158,11,0.34)]';
  };

  const renderStepIcon = (code: TierStep['code']) => {
    if (code === 'A') return <UserPlus className="w-3.5 h-3.5" />;
    if (code === 'B') return <Coins className="w-3.5 h-3.5" />;
    return <Award className="w-3.5 h-3.5" />;
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {/* Horizontal Connected A ─── B ─── C Rail */}
      <div
        className={`rounded-2xl px-3.5 py-2.5 border ${
          isLight
            ? 'bg-gradient-to-r from-blue-50 via-sky-50/90 to-amber-50/75 border-blue-200/90'
            : 'bg-[#02103B]/80 border-sky-400/25'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          {TIER_STEPS.map((step, idx) => (
            <React.Fragment key={step.code}>
              <div className="flex flex-col items-center text-center min-w-[68px] shrink-0">
                <div
                  className={`w-7 h-7 rounded-full border flex items-center justify-center font-display text-xs font-black ${nodeCircleClass(
                    step.code
                  )}`}
                >
                  {step.code}
                </div>
                <span
                  className={`mt-1 font-mono-num text-[11px] font-black whitespace-nowrap ${
                    isLight ? 'text-[#08246E]' : 'text-white'
                  }`}
                >
                  {step.rewardLabel}
                </span>
                <span
                  className={`text-[9.5px] font-semibold whitespace-nowrap ${
                    isLight ? 'text-slate-600' : 'text-sky-200/75'
                  }`}
                >
                  {step.code === 'A' ? 'Register' : step.code === 'B' ? '₱50 Earned' : '₱500 Earned'}
                </span>
              </div>

              {idx < TIER_STEPS.length - 1 && (
                <div className="flex-1 flex items-center pb-6 px-0.5 min-w-[18px]" aria-hidden="true">
                  <div
                    className={`h-[3px] w-full rounded-full ${
                      idx === 0
                        ? isLight
                          ? 'bg-gradient-to-r from-blue-500 to-emerald-500'
                          : 'bg-gradient-to-r from-sky-400 to-emerald-400'
                        : isLight
                        ? 'bg-gradient-to-r from-emerald-500 to-amber-500'
                        : 'bg-gradient-to-r from-emerald-400 to-amber-400'
                    }`}
                  />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Connected Vertical A → B → C Step Line */}
      <div className="relative pl-1">
        {TIER_STEPS.map((step, idx) => {
          const isLast = idx === TIER_STEPS.length - 1;
          return (
            <div key={step.code} className={`relative flex items-stretch gap-3 ${isLast ? '' : 'pb-2.5'}`}>
              {/* Left Node + Vertical Connector Line */}
              <div className="flex flex-col items-center shrink-0">
                <div
                  className={`w-7 h-7 rounded-full border flex items-center justify-center font-display text-xs font-black relative z-10 ${nodeCircleClass(
                    step.code
                  )}`}
                >
                  {step.code}
                </div>
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className={`w-[2.5px] flex-1 mt-1 rounded-full ${
                      idx === 0
                        ? isLight
                          ? 'bg-gradient-to-b from-blue-500 to-emerald-500'
                          : 'bg-gradient-to-b from-sky-400 to-emerald-400'
                        : isLight
                        ? 'bg-gradient-to-b from-emerald-500 to-amber-500'
                        : 'bg-gradient-to-b from-emerald-400 to-amber-400'
                    }`}
                  />
                )}
              </div>

              {/* Right Milestone Card */}
              <div
                className={`flex-1 min-w-0 rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-2.5 ${
                  isLight
                    ? 'bg-white/90 border-blue-200/85 shadow-sm'
                    : 'bg-[#031347]/75 border-sky-400/25'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`shrink-0 ${
                        step.code === 'A'
                          ? isLight
                            ? 'text-[#1D4ED8]'
                            : 'text-sky-300'
                          : step.code === 'B'
                          ? isLight
                            ? 'text-emerald-600'
                            : 'text-emerald-300'
                          : isLight
                          ? 'text-amber-600'
                          : 'text-amber-300'
                      }`}
                    >
                      {renderStepIcon(step.code)}
                    </span>
                    <p
                      className={`text-[12.5px] sm:text-[13px] font-extrabold truncate ${
                        isLight ? 'text-[#08246E]' : 'text-white'
                      }`}
                    >
                      {step.title}
                    </p>
                  </div>
                  <p
                    className={`text-[11px] leading-snug mt-0.5 ${
                      isLight ? 'text-slate-600' : 'text-sky-200/75'
                    }`}
                  >
                    {step.subtitle}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`block font-mono-num text-[13.5px] sm:text-[14.5px] font-black whitespace-nowrap ${
                      step.code === 'A'
                        ? isLight
                          ? 'text-[#1D4ED8]'
                          : 'text-sky-300'
                        : step.code === 'B'
                        ? isLight
                          ? 'text-emerald-700'
                          : 'text-emerald-300'
                        : isLight
                        ? 'text-amber-700'
                        : 'text-amber-300'
                    }`}
                  >
                    {step.rewardLabel}
                  </span>
                  {step.secondaryLabel && (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold whitespace-nowrap mt-0.5 ${
                        isLight ? 'text-slate-500' : 'text-sky-200/70'
                      }`}
                    >
                      {step.code === 'A' && <Sparkles className="w-2.5 h-2.5 text-emerald-500" />}
                      <span>{step.secondaryLabel}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
