import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  Coins,
  Gem,
  Loader2,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { formatPhp, parseUserFriendlyError } from '../lib/format';
import {
  isSoundMuted,
  playBonusCelebrationChime,
  playClickSfx,
  playErrorSfx,
  playWheelTick,
  playWheelWinFanfare,
  setSoundMuted,
} from '../lib/soundEffects';
import {
  cashoutMinesGameApi,
  revealMinesTileApi,
  startMinesGameApi,
} from '../services/vaulsService';
import { ExchangeCoinsModal } from './ExchangeCoinsModal';

interface MinesGameModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MINES_MULTIPLIERS = [
  1.1, 1.3, 1.5, 2.0, 2.5, 3.2, 4.0, 5.0, 6.5, 8.5, 11.0, 14.0, 18.0, 24.0, 32.0, 42.0, 56.0, 75.0,
  100.0, 140.0, 166.7,
];
const BOMB_COUNT = 4;
const DIAMOND_COUNT = 21;
const MAX_FREE_BETS = 30;
const BET_COINS = 30;

function DiamondIconSvg({ dimmed = false }: { dimmed?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-[74%] h-[74%] transition-all duration-300 ${
        dimmed
          ? 'opacity-45 scale-90 drop-shadow-[0_2px_6px_rgba(34,211,238,0.2)]'
          : 'drop-shadow-[0_0_16px_rgba(52,211,153,0.9)] drop-shadow-[0_0_6px_rgba(103,232,249,0.85)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="dmTopL" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="50%" stopColor="#67e8f9" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
        <linearGradient id="dmTopM" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#a5f3fc" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
        <linearGradient id="dmBotL" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="dmBotM" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2dd4bf" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>
        <linearGradient id="dmBotR" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#022c22" />
        </linearGradient>
      </defs>
      <polygon points="16,12 48,12 58,24 6,24" fill="url(#dmTopL)" />
      <polygon points="22,12 42,12 44,24 20,24" fill="url(#dmTopM)" />
      <polygon points="16,12 22,12 20,24 6,24" fill="#38bdf8" opacity="0.72" />
      <polygon points="42,12 48,12 58,24 44,24" fill="#0d9488" opacity="0.78" />
      <polygon points="6,24 20,24 32,56" fill="url(#dmBotL)" />
      <polygon points="20,24 44,24 32,56" fill="url(#dmBotM)" />
      <polygon points="44,24 58,24 32,56" fill="url(#dmBotR)" />
      <polygon points="22,12 31,12 27,24 20,24" fill="#ffffff" opacity="0.65" />
      <polygon points="20,24 27,24 32,56" fill="#a7f3d0" opacity="0.28" />
      <polyline points="6,24 32,56 58,24 48,12 16,12 6,24" fill="none" stroke="#ecfeff" strokeWidth="1.2" opacity="0.75" />
      {!dimmed && (
        <path d="M18 14 L19.5 18.5 L24 20 L19.5 21.5 L18 26 L16.5 21.5 L12 20 L16.5 18.5 Z" fill="#ffffff" opacity="0.95" />
      )}
    </svg>
  );
}

function BombMineSvg({ exploded = false }: { exploded?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-[78%] h-[78%] transition-transform duration-300 ${
        exploded
          ? 'scale-110 drop-shadow-[0_0_22px_rgba(244,63,94,0.95)]'
          : 'opacity-85 drop-shadow-[0_4px_10px_rgba(244,63,94,0.5)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="mineMetal" cx="35%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="30%" stopColor="#334155" />
          <stop offset="72%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
        <radialGradient id="mineCoreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fecdd3" />
          <stop offset="38%" stopColor="#fb7185" />
          <stop offset="75%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#881337" />
        </radialGradient>
        <linearGradient id="spikeGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="50%" stopColor="#475569" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      {exploded && (
        <>
          <circle cx="32" cy="32" r="29" fill="#f43f5e" opacity="0.28" className="animate-ping" />
          <polygon
            points="32,2 38,16 54,10 46,24 62,32 46,40 54,54 38,48 32,62 26,48 10,54 18,40 2,32 18,24 10,10 26,16"
            fill="#fb923c"
            opacity="0.4"
          />
        </>
      )}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 32 32)`}>
          <path d="M29,14 L32,4 L35,14 Z" fill="url(#spikeGrad)" stroke="#0f172a" strokeWidth="0.6" />
          <rect x="28" y="13" width="8" height="3.2" rx="1" fill="#64748b" />
        </g>
      ))}
      <circle cx="32" cy="32" r="19" fill="url(#mineMetal)" stroke="#64748b" strokeWidth="1.2" />
      <circle cx="32" cy="32" r="14.5" fill="none" stroke="#475569" strokeWidth="1" strokeDasharray="3 2.5" opacity="0.8" />
      <circle cx="32" cy="32" r="7.5" fill="#1e1b2e" stroke="#fb7185" strokeWidth="1.3" />
      <circle cx="32" cy="32" r="5.5" fill="url(#mineCoreGlow)" />
      <ellipse cx="25" cy="22" rx="4.5" ry="2.2" transform="rotate(-28 25 22)" fill="#e2e8f0" opacity="0.45" />
    </svg>
  );
}

export function MinesGameModal({ isOpen, onClose }: MinesGameModalProps) {
  const { coinsBalance, minesState, pushToast } = useVauls();
  const [starting, setStarting] = useState(false);
  const [revealingIdx, setRevealingIdx] = useState<number | null>(null);
  const [cashingOut, setCashingOut] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [shakeBoard, setShakeBoard] = useState(false);
  const [lastBanner, setLastBanner] = useState<{
    kind: 'win' | 'bust';
    title: string;
    subtitle: string;
  } | null>(null);
  const [hitBombTile, setHitBombTile] = useState<number | null>(null);

  const multStripRef = useRef<HTMLDivElement | null>(null);

  const activeGame = minesState?.activeGame || null;
  const isRoundActive = activeGame?.status === 'active';
  const revealedSet = useMemo(
    () => new Set(activeGame?.revealedIndices || []),
    [activeGame?.revealedIndices]
  );
  const bombSet = useMemo(
    () => new Set(activeGame?.bombIndices || []),
    [activeGame?.bombIndices]
  );
  const diamondsFound = activeGame?.revealedIndices.length || 0;
  const freeBetsLeft = minesState?.freeBetsRemaining ?? MAX_FREE_BETS;
  const canAffordPaidRound = coinsBalance >= BET_COINS;

  useEffect(() => {
    if (!isOpen) {
      setLastBanner(null);
      setHitBombTile(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!multStripRef.current) return;
    const activeChip = multStripRef.current.querySelector<HTMLElement>('[data-active-mult="true"]');
    if (activeChip) {
      activeChip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [diamondsFound]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) playClickSfx(false);
  };

  const handleStartGame = async () => {
    if (starting || isRoundActive) return;
    if (freeBetsLeft <= 0 && !canAffordPaidRound) {
      playErrorSfx(muted);
      pushToast(
        'error',
        `Kailangan ng ${BET_COINS} Coins`,
        'Tapusin ang Challenge tasks o mag-invite para makakuha ng mas maraming coins!'
      );
      return;
    }

    playClickSfx(muted);
    setLastBanner(null);
    setHitBombTile(null);
    setStarting(true);
    try {
      await startMinesGameApi();
    } catch (err) {
      playErrorSfx(muted);
      pushToast('error', 'Hindi masimulan ang Mines', parseUserFriendlyError(err));
    } finally {
      setStarting(false);
    }
  };

  const handleRevealTile = async (tileIdx: number) => {
    if (!isRoundActive || revealingIdx !== null || cashingOut || revealedSet.has(tileIdx)) {
      return;
    }
    setRevealingIdx(tileIdx);
    try {
      const res = await revealMinesTileApi(tileIdx);
      if (res.hitBomb) {
        setHitBombTile(tileIdx);
        setShakeBoard(true);
        window.setTimeout(() => setShakeBoard(false), 550);
        playErrorSfx(muted);
        setLastBanner({
          kind: 'bust',
          title: 'BOOM! Natamaan ang Bomba',
          subtitle: 'Naipakita ang 4 bomba at mga natitirang diamond. Pindutin ang Bet para umulit!',
        });
      } else if (res.autoCashedOut) {
        playBonusCelebrationChime(muted);
        setLastBanner({
          kind: 'win',
          title: 'MAX JACKPOT! Lahat ng 21 Diamonds!',
          subtitle: `+${res.winCoins.toLocaleString()} coins (${formatPhp(res.winCoins * 5)}) ang nadagdag sa balance mo!`,
        });
      } else {
        const step = res.minesState.activeGame?.revealedIndices.length || 1;
        playWheelTick(muted, 620 + Math.min(12, step) * 48);
      }
    } catch (err) {
      playErrorSfx(muted);
      pushToast('error', 'May aberya sa pagbukas', parseUserFriendlyError(err));
    } finally {
      setRevealingIdx(null);
    }
  };

  const handleCashOut = async () => {
    if (!isRoundActive || diamondsFound <= 0 || cashingOut || revealingIdx !== null) return;
    setCashingOut(true);
    try {
      const res = await cashoutMinesGameApi();
      playWheelWinFanfare(muted, res.multiplier >= 2);
      setLastBanner({
        kind: 'win',
        title: `CASHED OUT @ ${res.multiplier.toFixed(1)}x!`,
        subtitle: `+${res.winCoins.toLocaleString()} coins (${formatPhp(res.winCoins * 5)}) ang na-credit!`,
      });
    } catch (err) {
      playErrorSfx(muted);
      pushToast('error', 'Hindi na-cash out', parseUserFriendlyError(err));
    } finally {
      setCashingOut(false);
    }
  };

  const nextMult = isRoundActive
    ? activeGame?.nextMultiplier || MINES_MULTIPLIERS[0]
    : MINES_MULTIPLIERS[0];
  const currentMult = activeGame?.multiplier || 0;
  const currentWinCoins = activeGame?.winCoins || 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] h-[100dvh] w-screen flex flex-col overflow-hidden text-white bg-[radial-gradient(ellipse_at_top,#0b3b2e_0%,#031a17_48%,#010b0e_100%)]"
      role="dialog"
      aria-modal="true"
      aria-label="BlowBot Mines Mini Game"
    >
      {/* Animated glowing iridescent oil background aura */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 blowbot-oil-dark-bg opacity-70" />

      {/* TOP BAR (Fixed height) */}
      <header className="relative z-10 shrink-0 backdrop-blur-xl bg-[#021210]/90 border-b border-emerald-400/25 px-3 sm:px-5 py-2">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              playClickSfx(muted);
              onClose();
            }}
            className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-emerald-300/30 inline-flex items-center gap-1 text-xs font-extrabold text-white cursor-pointer transition active:scale-95"
          >
            <ArrowLeft className="w-4 h-4 blowbot-icon-wiggle-hover" />
            <span>Back</span>
          </button>

          {/* Balance Pill */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-gradient-to-r from-emerald-950/95 to-[#06241c] border border-amber-300/45 shadow-[0_0_20px_rgba(251,191,36,0.18)]">
            <Coins className="w-4 h-4 text-amber-300 shrink-0 blowbot-icon-float" />
            <div className="leading-tight">
              <p className="font-mono-num text-xs sm:text-sm font-black text-amber-300 leading-none">
                {coinsBalance.toLocaleString()} <span className="text-[9px] font-bold text-amber-100/80">coins</span>
              </p>
              <p className="font-mono-num text-[9px] font-bold text-emerald-300 mt-0.5 leading-none">
                ≈ {formatPhp(coinsBalance * 5)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                playClickSfx(muted);
                setExchangeOpen(true);
              }}
              className="blowbot-btn-glow h-9 px-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:brightness-110 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shadow-[0_4px_16px_rgba(251,191,36,0.38)] cursor-pointer transition active:scale-95"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 stroke-[2.6] blowbot-icon-pulse" />
              <span>Exchange</span>
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-emerald-300/25 flex items-center justify-center text-emerald-200 cursor-pointer transition"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* SCROLLABLE COMPACT CENTER ARENA */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 py-2.5">
        <div className="w-full max-w-md mx-auto flex flex-col gap-2.5">
          {/* Compact Title & Rate */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 p-[1.5px] shadow-[0_0_18px_rgba(16,185,129,0.5)]">
                <div className="w-full h-full rounded-[10px] bg-[#021914] flex items-center justify-center">
                  <Gem className="w-4 h-4 text-cyan-300 blowbot-icon-pulse" />
                </div>
              </div>
              <div>
                <h1 className="font-display text-lg font-black tracking-tight bg-gradient-to-r from-white via-emerald-200 to-amber-200 bg-clip-text text-transparent leading-none">
                  MINES
                </h1>
                <p className="text-[10px] font-bold text-emerald-300/90 mt-0.5 flex items-center gap-1">
                  <span className="inline-flex items-center gap-0.5 text-cyan-300">
                    <Sparkles className="w-2.5 h-2.5" /> {DIAMOND_COUNT} Diamonds
                  </span>
                  <span className="text-white/30">•</span>
                  <span className="text-rose-300">{BOMB_COUNT} Bombs</span>
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-900/75 border border-emerald-400/35 text-[10px] font-extrabold text-emerald-200">
              Min Bet: {BET_COINS} Coins
            </span>
          </div>

          {/* Compact Live HUD Bar */}
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-xl bg-[#04231b]/90 border border-emerald-300/30 px-2 py-1.5 text-center shadow-inner">
              <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300/80">
                Free Bets
              </p>
              <p className="font-mono-num text-base font-black text-white leading-tight">
                {freeBetsLeft}
                <span className="text-[10px] font-bold text-emerald-300/70">/{MAX_FREE_BETS}</span>
              </p>
              <p className="text-[9px] font-semibold text-amber-200/85 leading-none mt-0.5">
                {BET_COINS} coins / bet
              </p>
            </div>

            <div className="rounded-xl bg-[#04231b]/90 border border-cyan-300/30 px-2 py-1.5 text-center shadow-inner">
              <p className="text-[9px] font-bold uppercase tracking-wider text-cyan-200/85">
                Multiplier
              </p>
              <p className="font-mono-num text-base font-black text-cyan-300 leading-tight">
                {isRoundActive && currentMult > 0 ? `${currentMult.toFixed(1)}x` : `${nextMult.toFixed(1)}x`}
              </p>
              <p className="text-[9px] font-semibold text-cyan-100/70 leading-none mt-0.5">
                {isRoundActive && diamondsFound > 0
                  ? `Next: ${nextMult.toFixed(1)}x`
                  : `Found: ${diamondsFound}/${DIAMOND_COUNT}`}
              </p>
            </div>

            <div className="rounded-xl bg-[#04231b]/90 border border-amber-300/35 px-2 py-1.5 text-center shadow-inner">
              <p className="text-[9px] font-bold uppercase tracking-wider text-amber-200/85">
                Win Value
              </p>
              <p className="font-mono-num text-base font-black text-amber-300 leading-tight">
                {currentWinCoins > 0 ? `+${currentWinCoins}` : '0'}
              </p>
              <p className="text-[9px] font-bold text-emerald-200/80 font-mono-num leading-none mt-0.5">
                {currentWinCoins > 0 ? formatPhp(currentWinCoins * 5) : '₱0.00'}
              </p>
            </div>
          </div>

          {/* Scrollable Multiplier Ladder */}
          <div
            ref={multStripRef}
            className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar"
          >
            {MINES_MULTIPLIERS.map((m, idx) => {
              const stepNum = idx + 1;
              const hit = diamondsFound >= stepNum && activeGame?.status !== 'busted';
              const isNext = isRoundActive && diamondsFound + 1 === stepNum;
              return (
                <div
                  key={stepNum}
                  data-active-mult={isNext || (hit && diamondsFound === stepNum) ? 'true' : 'false'}
                  className={`shrink-0 px-2 py-1 rounded-lg border text-center transition-all font-mono-num ${
                    isNext
                      ? 'bg-gradient-to-b from-amber-300 to-yellow-500 border-amber-200 text-slate-950 font-black scale-105 shadow-[0_0_12px_rgba(251,191,36,0.5)]'
                      : hit
                      ? 'bg-emerald-500/30 border-emerald-300/70 text-emerald-200 font-black'
                      : 'bg-white/[0.04] border-white/10 text-white/55 font-bold'
                  }`}
                >
                  <div className="text-[7.5px] uppercase leading-none opacity-80">#{stepNum}</div>
                  <div className="text-[10px] leading-tight mt-0.5">{m.toFixed(1)}x</div>
                </div>
              );
            })}
          </div>

          {/* Result Banner (Win / Bust) */}
          {lastBanner && (
            <div
              className={`rounded-xl px-3 py-2 border flex items-center gap-2.5 shadow-lg ${
                lastBanner.kind === 'win'
                  ? 'bg-gradient-to-r from-emerald-600/35 to-amber-500/25 border-amber-300/65 text-amber-100'
                  : 'bg-gradient-to-r from-rose-700/40 to-red-900/40 border-rose-400/65 text-rose-100'
              }`}
            >
              {lastBanner.kind === 'win' ? (
                <Trophy className="w-5 h-5 text-amber-300 shrink-0 blowbot-icon-bounce" />
              ) : (
                <span className="text-xl leading-none shrink-0" aria-hidden="true">
                  💥
                </span>
              )}
              <div className="min-w-0">
                <p className="font-display text-xs font-black leading-tight">{lastBanner.title}</p>
                <p className="text-[10.5px] opacity-90 mt-0.5 leading-snug">{lastBanner.subtitle}</p>
              </div>
            </div>
          )}

          {/* 5 × 5 MINES BOARD (Sized so it never crowds out the Bet button!) */}
          <div
            className={`relative mx-auto w-full max-w-[336px] rounded-[22px] p-2 bg-gradient-to-b from-[#072b23] via-[#041d18] to-[#021210] border-2 border-emerald-400/45 shadow-[0_18px_48px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.2)] ${
              shakeBoard ? 'animate-[wiggle_0.45s_ease-in-out]' : ''
            }`}
          >
            <div className="pointer-events-none absolute -inset-0.5 rounded-[24px] border border-cyan-300/20" />

            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 25 }, (_, idx) => {
                const isRevealed = revealedSet.has(idx);
                const isRoundOver =
                  activeGame?.status === 'busted' || activeGame?.status === 'cashed_out';
                const isBomb = bombSet.has(idx);
                const showDiamond = isRevealed && !isBomb;
                const showUnrevealedDiamond = isRoundOver && !isRevealed && !isBomb;
                const showBomb = isRoundOver && isBomb;
                const isHitMine = hitBombTile === idx || (activeGame?.status === 'busted' && isBomb && isRevealed);
                const isLoadingTile = revealingIdx === idx;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!isRoundActive || isRevealed || revealingIdx !== null || cashingOut}
                    onClick={() => void handleRevealTile(idx)}
                    aria-label={`Tile ${idx + 1}`}
                    className={`relative aspect-square rounded-xl flex items-center justify-center overflow-hidden transition-all duration-200 select-none ${
                      isHitMine
                        ? 'bg-gradient-to-br from-rose-700 via-red-900 to-slate-950 border-2 border-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.85)]'
                        : showBomb
                        ? 'bg-gradient-to-br from-rose-950/90 to-slate-950 border border-rose-400/60'
                        : showDiamond
                        ? 'bg-gradient-to-br from-emerald-600/55 via-teal-700/50 to-cyan-900/70 border-2 border-emerald-300/85 shadow-[0_0_16px_rgba(52,211,153,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]'
                        : showUnrevealedDiamond
                        ? 'bg-[#06241d]/75 border border-cyan-400/20'
                        : isRoundActive
                        ? 'bg-gradient-to-b from-[#0d4637] via-[#093228] to-[#05211b] border border-emerald-300/45 border-b-[3px] border-b-[#02120e] hover:from-[#12604b] hover:border-cyan-300/70 active:translate-y-[2px] active:border-b-[1.5px] shadow-[0_4px_10px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] cursor-pointer'
                        : 'bg-gradient-to-b from-[#0b382c]/80 to-[#041d17]/90 border border-emerald-300/20 border-b-[3px] border-b-[#02100c] opacity-85'
                    }`}
                  >
                    {isLoadingTile ? (
                      <Loader2 className="w-4 h-4 text-emerald-300 animate-spin" />
                    ) : showBomb ? (
                      <BombMineSvg exploded={isHitMine} />
                    ) : showDiamond ? (
                      <DiamondIconSvg />
                    ) : showUnrevealedDiamond ? (
                      <DiamondIconSvg dimmed />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center relative">
                        <span className="w-2 h-2 rounded-full bg-emerald-300/25 ring-2 ring-emerald-200/15 shadow-[0_0_8px_rgba(52,211,153,0.35)]" />
                        <span className="pointer-events-none absolute top-1 inset-x-1.5 h-1 rounded-full bg-white/15" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Subtle overlay hint before first round */}
            {!activeGame && (
              <div className="pointer-events-none absolute inset-0 rounded-[20px] bg-slate-950/30 backdrop-blur-[0.5px] flex items-center justify-center">
                <div className="px-3.5 py-2 rounded-2xl bg-[#021a14]/92 border border-emerald-300/50 shadow-2xl text-center">
                  <p className="text-[11px] font-black text-emerald-200">
                    Pindutin ang <span className="text-amber-300">Bet {BET_COINS} Coins</span> sa ibaba!
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* PERMANENTLY DOCKED BOTTOM BET / CASH OUT ACTION BAR (NEVER COVERED) */}
      <footer className="relative z-20 shrink-0 bg-[#021210]/96 backdrop-blur-xl border-t border-emerald-400/30 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_32px_rgba(0,0,0,0.55)]">
        <div className="max-w-md mx-auto space-y-1.5">
          {isRoundActive ? (
            <button
              type="button"
              disabled={diamondsFound <= 0 || cashingOut || revealingIdx !== null}
              onClick={() => void handleCashOut()}
              className="blowbot-btn-glow w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:brightness-110 disabled:opacity-45 disabled:from-emerald-800 disabled:via-emerald-700 disabled:to-emerald-800 disabled:text-emerald-200/70 disabled:cursor-not-allowed text-slate-950 font-display text-sm sm:text-base font-black tracking-wide shadow-[0_10px_28px_rgba(251,191,36,0.45)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
            >
              {cashingOut ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Cashing Out...</span>
                </>
              ) : diamondsFound > 0 ? (
                <>
                  <Coins className="w-5 h-5 blowbot-icon-bounce" />
                  <span>
                    Cash Out +{currentWinCoins.toLocaleString()} Coins ({formatPhp(currentWinCoins * 5)})
                  </span>
                </>
              ) : (
                <span>Pumili ng Tile para Magbukas ng Diamond!</span>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={starting || (freeBetsLeft <= 0 && !canAffordPaidRound)}
              onClick={() => void handleStartGame()}
              className="blowbot-btn-glow w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-green-400 to-cyan-400 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-display text-sm sm:text-base font-black tracking-wide shadow-[0_10px_28px_rgba(16,185,129,0.5)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
            >
              {starting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Inihahanda ang Board...</span>
                </>
              ) : freeBetsLeft > 0 ? (
                <>
                  <RotateCw className="w-5 h-5 stroke-[2.6] blowbot-icon-spin-slow" />
                  <span>Bet {BET_COINS} (FREE • {freeBetsLeft}/{MAX_FREE_BETS} left)</span>
                </>
              ) : (
                <>
                  <Coins className="w-5 h-5 stroke-[2.5] blowbot-icon-bounce" />
                  <span>Bet {BET_COINS} Coins &amp; Start Round</span>
                </>
              )}
            </button>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-emerald-200/80">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
            <span>
              Min Bet: {BET_COINS} Coins • 4 Bombs • 21 Diamonds • Up to 5,000 Coins
            </span>
          </div>
        </div>
      </footer>

      <ExchangeCoinsModal isOpen={exchangeOpen} onClose={() => setExchangeOpen(false)} />
    </div>,
    document.body
  );
}
