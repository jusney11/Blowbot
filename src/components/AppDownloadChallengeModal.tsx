import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { parseUserFriendlyError } from '../lib/format';
import { playBonusCelebrationChime, playClickSfx, playErrorSfx } from '../lib/soundEffects';
import { claimChallengeTaskApi } from '../services/vaulsService';

const DOWNLOAD_URL = 'https://s.wecardgames.com/h0zyhnm_ju1';
const STEP1_WARNING_MS = 10_000;
const STEP2_DOWNLOAD_MS = 30_000;
const STEP4_BIND_BET_MS = 50_000;

type FlowStep =
  | 'warning'
  | 'download_countdown'
  | 'upload_download'
  | 'bind_bet_countdown'
  | 'upload_bind'
  | 'upload_bet'
  | 'review'
  | 'success';

interface PersistedTimerState {
  step: FlowStep;
  endsAtMs: number;
}

function getStorageKey(uid: string | undefined) {
  return `blowbot_app_dl_1000_${uid || 'anon'}`;
}

function readPersistedState(uid: string | undefined): PersistedTimerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    if (!parsed || typeof parsed.step !== 'string') return null;
    return {
      step: parsed.step as FlowStep,
      endsAtMs: Number(parsed.endsAtMs || 0),
    };
  } catch {
    return null;
  }
}

function writePersistedState(uid: string | undefined, state: PersistedTimerState | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!state) {
      window.localStorage.removeItem(getStorageKey(uid));
    } else {
      window.localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
    }
  } catch {
    // ignore storage limits
  }
}

function GoldCoinIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="shrink-0 drop-shadow-[0_2px_6px_rgba(217,119,6,0.45)]" aria-hidden="true">
      <defs>
        <radialGradient id="adcFace" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#d97706" />
        </radialGradient>
        <linearGradient id="adcRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="16.5" fill="url(#adcRim)" />
      <circle cx="18" cy="18" r="13.5" fill="url(#adcFace)" stroke="#fef08a" strokeWidth="0.9" />
      <text x="18" y="24" textAnchor="middle" fill="#92400e" fontSize="17" fontWeight="900" fontFamily="system-ui, sans-serif">
        ₱
      </text>
    </svg>
  );
}

interface AppDownloadChallengeModalProps {
  isOpen: boolean;
  onCompleteClose: () => void;
  onOpenExchange: () => void;
}

export function AppDownloadChallengeModal({
  isOpen,
  onCompleteClose,
  onOpenExchange,
}: AppDownloadChallengeModalProps) {
  const { userDoc, pushToast } = useVauls();
  const uid = userDoc?.uid;

  const [step, setStep] = useState<FlowStep>('warning');
  const [endsAtMs, setEndsAtMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [downloadShot, setDownloadShot] = useState<string>('');
  const [bindShot, setBindShot] = useState<string>('');
  const [betShot, setBetShot] = useState<string>('');
  const [uploadError, setUploadError] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const advanceTimerRef = useRef<number | null>(null);
  const fileInputDownloadRef = useRef<HTMLInputElement | null>(null);
  const fileInputBindRef = useRef<HTMLInputElement | null>(null);
  const fileInputBetRef = useRef<HTMLInputElement | null>(null);

  // Initialize / resume step when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const saved = readPersistedState(uid);
    if (saved && saved.step !== 'success') {
      // Only resume screenshot-dependent steps if image is already present in memory
      if (
        (saved.step === 'bind_bet_countdown' ||
          saved.step === 'upload_bind' ||
          saved.step === 'upload_bet' ||
          saved.step === 'review') &&
        !downloadShot
      ) {
        setStep('upload_download');
        setEndsAtMs(0);
      } else {
        setStep(saved.step);
        setEndsAtMs(saved.endsAtMs);
      }
    } else {
      const warnEnd = Date.now() + STEP1_WARNING_MS;
      setStep('warning');
      setEndsAtMs(warnEnd);
      writePersistedState(uid, { step: 'warning', endsAtMs: warnEnd });
    }
    setNowMs(Date.now());
    setUploadError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, uid]);

  // Lock page scroll while fullscreen modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, [isOpen]);

  // Persistent 1s timer that survives switching out to external app link
  useEffect(() => {
    if (!isOpen) return;
    const tick = () => {
      const current = Date.now();
      setNowMs(current);

      if (step === 'download_countdown' && endsAtMs > 0 && current >= endsAtMs) {
        setStep('upload_download');
        setEndsAtMs(0);
        writePersistedState(uid, { step: 'upload_download', endsAtMs: 0 });
      } else if (step === 'bind_bet_countdown' && endsAtMs > 0 && current >= endsAtMs) {
        setStep('upload_bind');
        setEndsAtMs(0);
        writePersistedState(uid, { step: 'upload_bind', endsAtMs: 0 });
      }
    };

    const id = window.setInterval(tick, 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    window.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, [endsAtMs, isOpen, step, uid]);

  if (!isOpen || typeof document === 'undefined') return null;

  const secsLeft = endsAtMs > 0 ? Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000)) : 0;

  const handleStartDownload = () => {
    playClickSfx();
    const nextEnd = Date.now() + STEP2_DOWNLOAD_MS;
    setStep('download_countdown');
    setEndsAtMs(nextEnd);
    setNowMs(Date.now());
    writePersistedState(uid, { step: 'download_countdown', endsAtMs: nextEnd });
  };

  const handleImagePick = (
    event: React.ChangeEvent<HTMLInputElement>,
    slot: 'download' | 'bind' | 'bet',
    autoAdvanceTo?: FlowStep
  ) => {
    setUploadError('');
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      playErrorSfx();
      setUploadError('Mangyaring pumili ng totoong larawan o screenshot (PNG, JPG, o WEBP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      playErrorSfx();
      setUploadError('Masyadong malaki ang file. Pumili ng screenshot na mas maliit sa 12 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setUploadError('Hindi mabasa ang larawan. Pakisubukan muli.');
        return;
      }
      playClickSfx();
      if (slot === 'download') setDownloadShot(dataUrl);
      if (slot === 'bind') setBindShot(dataUrl);
      if (slot === 'bet') setBetShot(dataUrl);

      if (autoAdvanceTo) {
        if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = window.setTimeout(() => {
          if (autoAdvanceTo === 'bind_bet_countdown') {
            const nextEnd = Date.now() + STEP4_BIND_BET_MS;
            setStep('bind_bet_countdown');
            setEndsAtMs(nextEnd);
            setNowMs(Date.now());
            writePersistedState(uid, { step: 'bind_bet_countdown', endsAtMs: nextEnd });
          } else {
            setStep(autoAdvanceTo);
            setEndsAtMs(0);
            writePersistedState(uid, { step: autoAdvanceTo, endsAtMs: 0 });
          }
        }, 650);
      }
    };
    reader.onerror = () => {
      playErrorSfx();
      setUploadError('Nagkaroon ng error sa pagbasa ng screenshot. Subukan muli.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReview = async () => {
    if (submitting) return;
    if (!downloadShot || !bindShot || !betShot) {
      playErrorSfx();
      setUploadError('Kailangan mong i-upload ang lahat ng tatlong (3) screenshot bago isumite.');
      return;
    }

    playClickSfx();
    setSubmitting(true);
    setUploadError('');
    try {
      await claimChallengeTaskApi('app_download_1000', undefined, {
        screenshotsCount: 3,
        submittedAtMs: Date.now(),
      });
      writePersistedState(uid, null);
      playBonusCelebrationChime();
      setStep('success');
    } catch (err) {
      playErrorSfx();
      const msg = parseUserFriendlyError(err);
      setUploadError(msg);
      pushToast('error', 'Hindi naisumite ang review', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const progressIndex =
    step === 'warning'
      ? 1
      : step === 'download_countdown'
      ? 2
      : step === 'upload_download'
      ? 3
      : step === 'bind_bet_countdown'
      ? 4
      : step === 'upload_bind'
      ? 5
      : step === 'upload_bet'
      ? 6
      : 7;

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] h-[100dvh] w-screen flex flex-col overflow-hidden text-white bg-gradient-to-b from-[#022c1f] via-[#041d17] to-[#010d0b]"
      role="dialog"
      aria-modal="true"
      aria-label="Download App Challenge 1,000 Coins"
    >
      {/* Glowing iridescent oil-flow animated background */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 blowbot-oil-dark-bg opacity-80" />

      {/* Top progress bar (NO close / NO skip button as requested) */}
      <header className="relative z-10 shrink-0 px-4 pt-4 pb-3 border-b border-emerald-400/25 bg-[#021712]/88 backdrop-blur-xl">
        <div className="max-w-lg mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-[0_0_16px_rgba(16,185,129,0.5)]">
                <Download className="w-4.5 h-4.5 text-slate-950 blowbot-icon-bounce" />
              </div>
              <div>
                <h1 className="font-display text-sm sm:text-base font-black leading-none text-white">
                  Hamon: Mag-download ng App
                </h1>
                <p className="text-[11px] font-bold text-emerald-300 mt-0.5">
                  Hakbang {Math.min(progressIndex, 7)} ng 7 • Walang laktaw hanggang matapos
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 shrink-0">
              <GoldCoinIcon size={18} />
              <span className="font-mono-num text-xs font-black text-amber-300">+1,000</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i <= progressIndex
                    ? 'bg-gradient-to-r from-emerald-400 to-amber-300 shadow-[0_0_8px_rgba(52,211,153,0.65)]'
                    : 'bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      {/* Main Scrollable Step Content */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 py-5">
        <div className="max-w-lg mx-auto space-y-4 pb-8">
          {/* STEP 1: WARNING (10 SECONDS, NO CLOSE/SKIP) */}
          {step === 'warning' && (
            <div className="rounded-[26px] border-2 border-amber-300/65 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-5 sm:p-6 shadow-[0_18px_50px_rgba(0,0,0,0.55)] space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-[0_0_28px_rgba(251,191,36,0.55)]">
                <AlertTriangle className="w-9 h-9 text-slate-950 blowbot-icon-pulse" />
              </div>

              <div className="text-center space-y-1.5">
                <h2 className="font-display text-2xl font-black text-amber-300">
                  Mahalagang Babala
                </h2>
                <p className="text-xs font-bold text-emerald-200">
                  Basahing mabuti bago magpatuloy
                </p>
              </div>

              <div className="rounded-2xl bg-black/40 border border-amber-300/35 p-4 space-y-2.5 text-sm leading-relaxed text-emerald-50">
                <p>
                  <strong className="text-amber-300">1.</strong> I-download muna ang app gamit ang button sa ibaba.
                </p>
                <p>
                  <strong className="text-amber-300">2.</strong> Kapag na-install na, <strong>kunan ng screenshot</strong> ang app sa iyong <strong>home screen</strong> at i-upload ito rito.
                </p>
                <p>
                  <strong className="text-amber-300">3.</strong> Pagkatapos, i-bind ang iyong numero ng telepono o Google account at itaya ang libreng credits.
                </p>
                <p className="text-rose-300 font-bold pt-1 border-t border-white/10">
                  Paalala: Mahigpit na susuriin ang lahat ng ipinasang screenshot. Ang peke, mali, o edited na larawan ay hindi tatanggapin at hindi mabibigyan ng 1,000 coins.
                </p>
              </div>

              {secsLeft > 0 ? (
                <div className="w-full py-4 rounded-2xl bg-white/10 border border-amber-300/40 text-center font-display text-base font-black text-amber-200 flex items-center justify-center gap-2 font-mono-num">
                  <Clock className="w-5 h-5 text-amber-300 animate-pulse" />
                  <span>Maghintay ng {secsLeft} segundo...</span>
                </div>
              ) : (
                <a
                  href={DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleStartDownload}
                  className="blowbot-btn-glow w-full py-4 rounded-2xl bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] hover:brightness-110 active:scale-[0.98] transition border border-[#86efac]/85 text-white font-display text-base font-black shadow-[0_12px_32px_rgba(4,120,87,0.5)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-5 h-5 blowbot-icon-bounce" />
                  <span>I-download Ngayon</span>
                </a>
              )}
            </div>
          )}

          {/* STEP 2: 30-SECOND DOWNLOAD COUNTDOWN */}
          {step === 'download_countdown' && (
            <div className="rounded-[26px] border-2 border-emerald-300/60 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-6 text-center space-y-5 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
              <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-emerald-400/25 to-cyan-400/20 border-4 border-emerald-300 flex flex-col items-center justify-center shadow-[0_0_32px_rgba(16,185,129,0.5)]">
                <span className="font-mono-num text-3xl font-black text-white leading-none">
                  {secsLeft}s
                </span>
                <span className="text-[10px] font-bold text-emerald-300 uppercase mt-1">
                  Natitira
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-xl font-black text-white">
                  I-download at I-install ang App
                </h2>
                <p className="text-sm text-emerald-100/90 leading-relaxed">
                  Hintayin matapos ang pag-download ng app. Kapag nasa <strong>home screen</strong> mo na ito, <strong>kunan agad ng screenshot</strong> upang mai-upload mo sa susunod na hakbang.
                </p>
              </div>

              <a
                href={DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-emerald-300/45 text-xs font-bold text-emerald-100 transition"
              >
                <ExternalLink className="w-3.5 h-3.5 blowbot-icon-pulse" />
                <span>Buksan muli ang download link</span>
              </a>
            </div>
          )}

          {/* STEP 3: UPLOAD SCREENSHOT #1 (DOWNLOADED APP) */}
          {step === 'upload_download' && (
            <div className="rounded-[26px] border-2 border-emerald-300/60 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
              <div className="text-center space-y-1.5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-[0_0_24px_rgba(16,185,129,0.45)] mb-2">
                  <ImagePlus className="w-7 h-7 text-slate-950 blowbot-icon-bounce" />
                </div>
                <span className="inline-block px-3 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/50 text-[11px] font-black text-emerald-200">
                  Screenshot 1 ng 3
                </span>
                <h2 className="font-display text-xl font-black text-white">
                  I-upload ang Screenshot ng Na-download na App
                </h2>
                <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
                  Mangyaring i-upload ang malinaw na screenshot sa iyong <strong>home screen</strong> na nagpapakitang na-download at na-install na ang app.
                </p>
              </div>

              <input
                ref={fileInputDownloadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'download', 'bind_bet_countdown')}
              />

              {downloadShot ? (
                <div className="rounded-2xl overflow-hidden border-2 border-emerald-300/75 bg-black/40 p-2 text-center space-y-2">
                  <img
                    src={downloadShot}
                    alt="Screenshot ng na-download na app"
                    className="w-full max-h-60 object-contain rounded-xl mx-auto"
                  />
                  <p className="text-xs font-black text-emerald-300 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Na-upload na! Dadalhin ka sa susunod na hakbang...
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputDownloadRef.current?.click()}
                  className="blowbot-btn-glow w-full py-10 rounded-2xl border-2 border-dashed border-emerald-300/65 bg-emerald-950/50 hover:bg-emerald-900/55 flex flex-col items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
                >
                  <Upload className="w-9 h-9 text-emerald-300 blowbot-icon-bounce" />
                  <span className="font-display text-base font-black text-white">
                    Pumili at I-upload ang Screenshot
                  </span>
                  <span className="text-[11px] font-medium text-emerald-200/80">
                    PNG, JPG, o WEBP (malinaw na home screen)
                  </span>
                </button>
              )}

              {uploadError && (
                <p className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3 py-2 text-xs font-bold text-rose-200 text-center">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {/* STEP 4: BIND MOBILE / GOOGLE & BET FREE CREDITS (50s + RED WARNING) */}
          {step === 'bind_bet_countdown' && (
            <div className="rounded-[26px] border-2 border-rose-400/65 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-5 sm:p-6 text-center space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
              <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-rose-500/25 to-amber-500/20 border-4 border-rose-400 flex flex-col items-center justify-center shadow-[0_0_32px_rgba(244,63,94,0.45)]">
                <span className="font-mono-num text-3xl font-black text-white leading-none">
                  {secsLeft}s
                </span>
                <span className="text-[10px] font-bold text-rose-200 uppercase mt-1">
                  Natitira
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-xl font-black text-white">
                  I-bind ang Account at Itaya ang Free Credits
                </h2>
                <p className="text-sm text-emerald-100/95 leading-relaxed">
                  Buksan ang app na na-download mo. I-bind ang iyong <strong>Mobile Number</strong> o <strong>Google account</strong>, pagkatapos ay <strong>itaya ang iyong libreng credits (free credits)</strong> sa loob ng app.
                </p>
              </div>

              {/* PULANG BABALA (Red Warning Text) */}
              <div className="rounded-2xl bg-rose-950/85 border-2 border-rose-400/80 p-4 text-left space-y-1.5 shadow-[0_0_24px_rgba(244,63,94,0.28)]">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-rose-300">
                  <ShieldAlert className="w-4 h-4 shrink-0 blowbot-icon-pulse" />
                  <span>Babala — Kailangang Sundin Lahat</span>
                </p>
                <p className="text-xs sm:text-sm font-bold text-rose-200 leading-relaxed">
                  Siguraduhing pareho mong na-bind ang iyong numero ng telepono o Google account AT naitaya na ang libreng credits bago matapos ang 50 segundo. Hindi tatanggapin ang kulang, peke, o maling screenshot.
                </p>
              </div>

              <a
                href={DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-emerald-300/45 text-xs font-bold text-emerald-100 transition"
              >
                <ExternalLink className="w-3.5 h-3.5 blowbot-icon-pulse" />
                <span>Buksan muli ang app link</span>
              </a>
            </div>
          )}

          {/* STEP 5A: UPLOAD SCREENSHOT #2 (BOUND ACCOUNT) */}
          {step === 'upload_bind' && (
            <div className="rounded-[26px] border-2 border-cyan-300/60 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
              <div className="text-center space-y-1.5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-500 flex items-center justify-center shadow-[0_0_24px_rgba(6,182,212,0.45)] mb-2">
                  <ImagePlus className="w-7 h-7 text-slate-950 blowbot-icon-bounce" />
                </div>
                <span className="inline-block px-3 py-0.5 rounded-full bg-cyan-500/25 border border-cyan-300/50 text-[11px] font-black text-cyan-200">
                  Screenshot 2 ng 3
                </span>
                <h2 className="font-display text-xl font-black text-white">
                  I-upload ang Screenshot ng Naka-bind na Account
                </h2>
                <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
                  I-upload ang malinaw na screenshot na nagpapakitang <strong>naka-bind na ang iyong Mobile Number o Google account</strong> sa loob ng app.
                </p>
              </div>

              <input
                ref={fileInputBindRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'bind', 'upload_bet')}
              />

              {bindShot ? (
                <div className="rounded-2xl overflow-hidden border-2 border-cyan-300/75 bg-black/40 p-2 text-center space-y-2">
                  <img
                    src={bindShot}
                    alt="Screenshot ng naka-bind na account"
                    className="w-full max-h-60 object-contain rounded-xl mx-auto"
                  />
                  <p className="text-xs font-black text-cyan-300 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Na-upload na! Awtomatikong lilipat sa susunod na screenshot...
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputBindRef.current?.click()}
                  className="blowbot-btn-glow w-full py-10 rounded-2xl border-2 border-dashed border-cyan-300/65 bg-cyan-950/35 hover:bg-cyan-900/45 flex flex-col items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
                >
                  <Upload className="w-9 h-9 text-cyan-300 blowbot-icon-bounce" />
                  <span className="font-display text-base font-black text-white">
                    I-upload ang Screenshot (Naka-bind)
                  </span>
                  <span className="text-[11px] font-medium text-cyan-100/80">
                    Mobile Number o Google Account Proof
                  </span>
                </button>
              )}

              {uploadError && (
                <p className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3 py-2 text-xs font-bold text-rose-200 text-center">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {/* STEP 5B: UPLOAD SCREENSHOT #3 (FREE CREDITS BET) */}
          {step === 'upload_bet' && (
            <div className="rounded-[26px] border-2 border-amber-300/65 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
              <div className="text-center space-y-1.5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-300 to-emerald-400 flex items-center justify-center shadow-[0_0_24px_rgba(251,191,36,0.45)] mb-2">
                  <ImagePlus className="w-7 h-7 text-slate-950 blowbot-icon-bounce" />
                </div>
                <span className="inline-block px-3 py-0.5 rounded-full bg-amber-500/25 border border-amber-300/50 text-[11px] font-black text-amber-200">
                  Screenshot 3 ng 3
                </span>
                <h2 className="font-display text-xl font-black text-white">
                  I-upload ang Screenshot ng Pagtaya
                </h2>
                <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
                  I-upload ang malinaw na screenshot na nagpapakitang <strong>naitaya mo na ang iyong libreng credits (free credits)</strong> sa loob ng app.
                </p>
              </div>

              <input
                ref={fileInputBetRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'bet', 'review')}
              />

              {betShot ? (
                <div className="rounded-2xl overflow-hidden border-2 border-amber-300/75 bg-black/40 p-2 text-center space-y-2">
                  <img
                    src={betShot}
                    alt="Screenshot ng pagtaya ng free credits"
                    className="w-full max-h-60 object-contain rounded-xl mx-auto"
                  />
                  <p className="text-xs font-black text-amber-300 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Kumpleto na ang lahat ng screenshot! Naghahanda ng review...
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputBetRef.current?.click()}
                  className="blowbot-btn-glow w-full py-10 rounded-2xl border-2 border-dashed border-amber-300/65 bg-amber-950/30 hover:bg-amber-900/40 flex flex-col items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
                >
                  <Upload className="w-9 h-9 text-amber-300 blowbot-icon-bounce" />
                  <span className="font-display text-base font-black text-white">
                    I-upload ang Screenshot (Free Credits Bet)
                  </span>
                  <span className="text-[11px] font-medium text-amber-100/80">
                    Patunay na naitaya na ang libreng credits
                  </span>
                </button>
              )}

              {uploadError && (
                <p className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3 py-2 text-xs font-bold text-rose-200 text-center">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {/* STEP 6: REVIEW & WARNING / AWARENESS + BIG SUBMIT BUTTON */}
          {step === 'review' && (
            <div className="rounded-[26px] border-2 border-emerald-300/70 bg-gradient-to-b from-[#073023]/95 via-[#041f18]/95 to-[#02120f]/95 p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
              <div className="text-center space-y-1.5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-amber-300 flex items-center justify-center shadow-[0_0_26px_rgba(52,211,153,0.45)] mb-2">
                  <Eye className="w-7 h-7 text-slate-950 blowbot-icon-pulse" />
                </div>
                <h2 className="font-display text-2xl font-black text-white">
                  Suriin Bago Isumite
                </h2>
                <p className="text-xs text-emerald-200">
                  Pakitiyak na tama, malinaw, at totoo ang lahat ng iyong screenshot.
                </p>
              </div>

              {/* Hidden file inputs for replacing any screenshot */}
              <input
                ref={fileInputDownloadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'download')}
              />
              <input
                ref={fileInputBindRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'bind')}
              />
              <input
                ref={fileInputBetRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImagePick(e, 'bet')}
              />

              {/* 3 Screenshots Preview Grid */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: '1. Na-download', src: downloadShot, ref: fileInputDownloadRef },
                  { label: '2. Naka-bind', src: bindShot, ref: fileInputBindRef },
                  { label: '3. Naitaya Na', src: betShot, ref: fileInputBetRef },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-black/45 border border-emerald-300/35 p-1.5 flex flex-col gap-1.5"
                  >
                    <p className="text-[10px] font-black text-emerald-200 text-center truncate">
                      {item.label}
                    </p>
                    <div className="aspect-[3/4] rounded-lg overflow-hidden bg-slate-900 flex items-center justify-center">
                      {item.src ? (
                        <img src={item.src} alt={item.label} className="w-full h-full object-cover" />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-white/30" />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => item.ref.current?.click()}
                      className="w-full py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer transition"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Palitan</span>
                    </button>
                  </div>
                ))}
              </div>

              {/* Babala at Paalala (Awareness) */}
              <div className="rounded-2xl bg-amber-950/60 border border-amber-300/60 p-4 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-black text-amber-300 uppercase tracking-wide">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Paalala at Pagsusuri (Review)</span>
                </p>
                <p className="text-xs text-amber-100/95 leading-relaxed">
                  Kapag pinindot mo ang <strong>Isumite ang Review</strong>, susuriin ang lahat ng tatlong screenshot kung may mali, peke, edited na larawan, o kung hindi talaga na-download ang app. Tanging tama at kumpletong patunay lamang ang karapat-dapat sa gantimpalang <strong>1,000 coins</strong>.
                </p>
              </div>

              {uploadError && (
                <p className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3 py-2 text-xs font-bold text-rose-200 text-center">
                  {uploadError}
                </p>
              )}

              {/* Malaking Button: Isumite ang Review */}
              <button
                type="button"
                disabled={submitting || !downloadShot || !bindShot || !betShot}
                onClick={() => void handleSubmitReview()}
                className="blowbot-btn-glow w-full py-5 rounded-2xl bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition border-2 border-[#86efac] text-white font-display text-lg font-black tracking-wide shadow-[0_14px_36px_rgba(16,185,129,0.55)] flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>Sinusuri at Isinusumite...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-6 h-6 blowbot-icon-bounce" />
                    <span>Isumite ang Review</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* STEP 7: CONGRATULATIONS + EXCHANGE TUTORIAL (TAGALOG) */}
          {step === 'success' && (
            <div className="rounded-[28px] border-2 border-amber-300/80 bg-gradient-to-b from-[#043927] via-[#03261b] to-[#021411] p-6 text-center space-y-4 shadow-[0_24px_70px_rgba(0,0,0,0.7)]">
              <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 flex items-center justify-center shadow-[0_0_38px_rgba(251,191,36,0.65)]">
                <Sparkles className="w-10 h-10 text-slate-950 blowbot-icon-pulse" />
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-2xl sm:text-3xl font-black bg-gradient-to-r from-amber-200 via-yellow-300 to-emerald-300 bg-clip-text text-transparent">
                  Binabati Kita!
                </h2>
                <p className="text-sm font-bold text-emerald-100">
                  Matagumpay mong natapos ang Download App Challenge!
                </p>
              </div>

              <div className="inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-black/45 border border-amber-300/60 shadow-inner">
                <GoldCoinIcon size={32} />
                <div className="text-left leading-tight">
                  <p className="font-mono-num text-2xl font-black text-amber-300 leading-none">
                    +1,000 Coins
                  </p>
                  <p className="text-[11px] font-bold text-emerald-300 mt-1">
                    Katumbas ng ₱50.00 sa iyong Wallet!
                  </p>
                </div>
              </div>

              {/* Exchange Tutorial Card (Tagalog) */}
              <div className="rounded-2xl bg-white/10 border border-emerald-300/40 p-4 text-left space-y-2">
                <p className="flex items-center gap-1.5 font-display text-sm font-black text-amber-300">
                  <ArrowRightLeft className="w-4 h-4 blowbot-icon-pulse" />
                  <span>Paano I-exchange ang Iyong Coins?</span>
                </p>
                <ol className="text-xs sm:text-sm text-emerald-50 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Pindutin ang button na <strong>&ldquo;I-exchange ang Coins Ngayon&rdquo;</strong> sa ibaba.
                  </li>
                  <li>
                    Ilagay ang dami ng coins o pindutin ang <strong>MAX</strong> upang makuha ang buong 1,000 coins.
                  </li>
                  <li>
                    Pindutin ang <strong>Exchange Coins</strong> — agad itong mapupunta sa iyong totoong wallet balance (<strong>100 coins = ₱5.00</strong>).
                  </li>
                </ol>
              </div>

              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  onCompleteClose();
                  onOpenExchange();
                }}
                className="blowbot-btn-glow w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 hover:brightness-110 active:scale-[0.98] transition text-slate-950 font-display text-base font-black shadow-[0_12px_32px_rgba(251,191,36,0.45)] flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowRightLeft className="w-5 h-5 stroke-[2.6] blowbot-icon-bounce" />
                <span>I-exchange ang Coins Ngayon</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playClickSfx();
                  onCompleteClose();
                }}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-emerald-100 cursor-pointer transition"
              >
                Bumalik sa Challenge
              </button>
            </div>
          )}
        </div>
      </main>
    </div>,
    document.body
  );
}
