import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRightLeft, CheckCircle2, Coins, Loader2, Sparkles, X } from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { formatPhp, parseUserFriendlyError } from '../lib/format';
import { playBonusCelebrationChime, playClickSfx, playErrorSfx } from '../lib/soundEffects';
import { exchangeCoinsToPhpApi } from '../services/vaulsService';

interface ExchangeCoinsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MIN_EXCHANGE_COINS = 20;
const CENTS_PER_COIN = 5; // 100 coins = 500 cents = ₱5.00

export function ExchangeCoinsModal({ isOpen, onClose }: ExchangeCoinsModalProps) {
  const { coinsBalance, walletDoc, pushToast } = useVauls();
  const [amountInput, setAmountInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successInfo, setSuccessInfo] = useState<{ coins: number; cents: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setSuccessInfo(null);
      setAmountInput(coinsBalance >= MIN_EXCHANGE_COINS ? String(Math.min(100, coinsBalance)) : '');
    }
  }, [isOpen, coinsBalance]);

  if (!isOpen || typeof document === 'undefined') return null;

  const parsedCoins = Math.floor(Number(amountInput) || 0);
  const clampedValid = parsedCoins >= MIN_EXCHANGE_COINS && parsedCoins <= coinsBalance;
  const previewCents = Math.max(0, parsedCoins) * CENTS_PER_COIN;
  const fullBalanceCents = Math.max(0, coinsBalance) * CENTS_PER_COIN;

  const handleMax = () => {
    playClickSfx();
    setErrorMsg('');
    setSuccessInfo(null);
    setAmountInput(coinsBalance > 0 ? String(coinsBalance) : '0');
  };

  const handleQuickPreset = (val: number) => {
    playClickSfx();
    setErrorMsg('');
    setSuccessInfo(null);
    setAmountInput(String(Math.min(val, coinsBalance)));
  };

  const handleExchange = async () => {
    setErrorMsg('');
    setSuccessInfo(null);
    if (parsedCoins < MIN_EXCHANGE_COINS) {
      playErrorSfx();
      setErrorMsg(`Minimum exchange is ${MIN_EXCHANGE_COINS} coins (₱1.00).`);
      return;
    }
    if (parsedCoins > coinsBalance) {
      playErrorSfx();
      setErrorMsg(`Insufficient coins. You only have ${coinsBalance.toLocaleString()} coins.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await exchangeCoinsToPhpApi(parsedCoins);
      playBonusCelebrationChime();
      setSuccessInfo({ coins: res.coinsExchanged, cents: res.creditedCents });
      setAmountInput('');
      pushToast(
        'success',
        'Coins Exchanged!',
        `${res.coinsExchanged.toLocaleString()} coins converted to ${formatPhp(res.creditedCents)} in your Wallet!`
      );
    } catch (err) {
      playErrorSfx();
      setErrorMsg(parseUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-slate-950/78 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Exchange Coins to PHP"
    >
      <div className="relative w-full max-w-md rounded-[28px] overflow-hidden border border-emerald-300/45 bg-gradient-to-b from-[#042318] via-[#031914] to-[#021210] shadow-[0_24px_80px_rgba(0,0,0,0.72)] text-white">
        {/* Top metallic sheen */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-400" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-emerald-300/15">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 flex items-center justify-center shadow-[0_6px_18px_rgba(251,191,36,0.35)]">
              <ArrowRightLeft className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="font-display text-lg font-black tracking-tight text-white leading-none">
                Exchange Coins
              </h2>
              <p className="text-[11px] font-bold text-emerald-300 mt-1">
                100 Coins = ₱5.00 • 1 Coin = ₱0.05
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              playClickSfx();
              onClose();
            }}
            aria-label="Close exchange dialog"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/85 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Balances Summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-emerald-950/75 border border-amber-300/35 p-3.5">
              <p className="text-[11px] font-semibold text-amber-200/85 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                Your Coins
              </p>
              <p className="font-mono-num text-xl font-black text-amber-300 mt-1 leading-none">
                {coinsBalance.toLocaleString()}
              </p>
              <p className="text-[11px] font-bold text-emerald-200/80 mt-1 font-mono-num">
                ≈ {formatPhp(fullBalanceCents)}
              </p>
            </div>

            <div className="rounded-2xl bg-emerald-950/75 border border-emerald-300/30 p-3.5">
              <p className="text-[11px] font-semibold text-emerald-200/85">Wallet Balance</p>
              <p className="font-mono-num text-xl font-black text-emerald-300 mt-1 leading-none">
                {formatPhp(walletDoc?.availableBalanceCents ?? 0)}
              </p>
              <p className="text-[11px] font-semibold text-emerald-100/65 mt-1">
                Real withdrawable PHP
              </p>
            </div>
          </div>

          {/* Input + MAX */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="exchange-coins-input" className="font-bold text-emerald-100">
                Coins to Exchange
              </label>
              <span className="text-[11px] text-emerald-300/85 font-semibold">
                Min {MIN_EXCHANGE_COINS} coins (₱1.00)
              </span>
            </div>

            <div className="relative flex items-center rounded-2xl bg-black/45 border border-emerald-300/35 focus-within:border-amber-300/80 focus-within:ring-2 focus-within:ring-amber-300/25 px-3.5 py-2.5">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 flex items-center justify-center text-slate-950 font-black text-xs shrink-0 mr-2.5 shadow">
                ₱
              </span>
              <input
                id="exchange-coins-input"
                type="number"
                inputMode="numeric"
                min={MIN_EXCHANGE_COINS}
                max={coinsBalance}
                value={amountInput}
                onChange={(e) => {
                  setErrorMsg('');
                  setSuccessInfo(null);
                  setAmountInput(e.target.value.replace(/[^\d]/g, ''));
                }}
                placeholder="Enter coins (e.g. 100)"
                className="w-full bg-transparent text-white font-mono-num text-lg font-extrabold placeholder:text-white/30 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleMax}
                disabled={coinsBalance <= 0}
                className="ml-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:brightness-110 disabled:opacity-40 text-slate-950 text-[11px] font-black tracking-wide uppercase shrink-0 cursor-pointer transition"
              >
                MAX
              </button>
            </div>

            {/* Quick preset chips */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              {[20, 50, 100, 200].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleQuickPreset(preset)}
                  disabled={coinsBalance < preset}
                  className="py-1.5 rounded-xl border border-emerald-300/25 bg-emerald-900/40 hover:bg-emerald-800/60 disabled:opacity-35 text-[11px] font-bold text-emerald-100 font-mono-num cursor-pointer transition"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Live Conversion Preview */}
          <div className="rounded-2xl bg-gradient-to-r from-emerald-900/65 to-teal-900/55 border border-emerald-300/30 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-100/90">You Will Receive</span>
            <span className="font-mono-num text-xl font-black text-amber-300 drop-shadow">
              {formatPhp(previewCents)}
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          {successInfo && (
            <div className="rounded-2xl bg-emerald-500/20 border border-emerald-300/50 px-4 py-3 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
              <div className="text-xs">
                <p className="font-black text-emerald-200 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  Exchange Successful!
                </p>
                <p className="text-emerald-100/90 mt-0.5">
                  <strong className="font-mono-num">{successInfo.coins.toLocaleString()}</strong> coins →{' '}
                  <strong className="font-mono-num text-amber-300">{formatPhp(successInfo.cents)}</strong> added to your Wallet.
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={submitting || !clampedValid}
            onClick={() => void handleExchange()}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-green-400 to-emerald-500 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-display text-sm font-black tracking-wide shadow-[0_10px_28px_rgba(16,185,129,0.45)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Exchanging Coins...</span>
              </>
            ) : (
              <>
                <ArrowRightLeft className="w-4 h-4 stroke-[2.5]" />
                <span>Exchange Coins</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
