import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  compressImageToDataUrl,
  formatDateTime,
  parseUserFriendlyError,
} from '../lib/format';
import {
  playCelebrationChime,
  playClickSfx,
  playErrorSfx,
} from '../lib/soundEffects';
import {
  completeCellphoneTaskBonusApi,
  type FeaturedTaskVerifyResponse,
  saveFeaturedTaskStep,
  verifyFeaturedTaskOnServer,
} from '../services/vaulsService';
import type { FeaturedTaskFailedStep } from '../types/vauls';

export const TEMU_PROMO_LINK = 'https://temu.com/s/57ZmWLQJPGKl5DD';
export const FEATURED_TASK_DOWNLOAD_URL = TEMU_PROMO_LINK;
export const TEMU_INVITE_CODE = '143818905';

// Exact user-provided Temu guide screenshot (embedded unaltered)
const TEMU_GUIDE_IMAGE_URL =
  '/assets/aistudio/Messenger_creation_B2C7FF09-C630-4674-8E09-3271EA217682_b2f8aa0e.jpeg';

const WARNING_DURATION_SECONDS = 10;

const STEP_COUNTDOWN_SECONDS: Record<1 | 2 | 3 | 4, number> = {
  1: 10,
  2: 20,
  3: 10,
  4: 10,
};

const STEP_WARNING_CONFIG: Record<
  1 | 2 | 3 | 4,
  {
    badge: string;
    title: string;
    body: string;
    highlight: string;
  }
> = {
  1: {
    badge: 'STEP 1 SAFETY WARNING',
    title: 'Use Official Link & Hide Sensitive Info',
    body: 'Download and open Temu only through our official promo link, then copy invitation code 143818905. Never show personal passwords, OTP codes, or private financial numbers in your screenshot.',
    highlight: 'After the timer ends, upload your Step 1 screenshot to automatically continue to Step 2.',
  },
  2: {
    badge: 'STEP 2 PRIVACY WARNING',
    title: 'Complete Registration & Protect Your Data',
    body: 'Install Temu, paste code 143818905, and finish creating your account during the 20-second timer. Crop or blur phone digits and email details before taking your registration screenshot.',
    highlight: 'Uploading your Step 2 screenshot will automatically take you directly to Step 3.',
  },
  3: {
    badge: 'STEP 3 VERIFICATION WARNING',
    title: 'Match the Temu Partnership Guide',
    body: 'Check the "How It Looks" preview carefully before capturing your screen. Duplicate, blurry, or edited screenshots from other apps will be declined automatically.',
    highlight: 'Uploading your Step 3 screenshot moves you immediately to Final Step 4.',
  },
  4: {
    badge: 'STEP 4 FINAL SUBMISSION WARNING',
    title: 'Final Confirmation Before Instant Completion',
    body: 'Ensure your Temu Partnership confirmation screen is clear and genuine. Once you upload your Step 4 screenshot, this task completes and credits your reward immediately.',
    highlight: 'Upload your final screenshot right after the countdown to complete the task!',
  },
};

type WizardStage =
  | 'closed'
  | 'step1'
  | 'step2'
  | 'step3'
  | 'step4'
  | 'verifying'
  | 'pending_review'
  | 'rejected'
  | 'verify_error'
  | 'success';

/* ============================================================================
   COSMIC PURPLE & METALLIC GOLD HERO ARTWORK — "TEMU PARTNERSHIP"
   Exact cosmic violet-indigo + metallic gold style with zero baked bottom nav
   ============================================================================ */
function TemuPartnershipHero({ rewardRibbonText }: { rewardRibbonText: string }) {
  return (
    <div
      className="relative overflow-hidden rounded-t-[24px] px-4 pt-4 pb-3 select-none"
      style={{
        background:
          'radial-gradient(ellipse 90% 75% at 50% 10%, rgba(139, 92, 246, 0.45) 0%, rgba(88, 28, 135, 0.25) 48%, transparent 78%), linear-gradient(160deg, #1E0E4F 0%, #140B3B 52%, #0D0728 100%)',
      }}
    >
      {/* Subtle Cosmic Star Particles */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-6 w-1.5 h-1.5 rounded-full bg-amber-300/80 shadow-[0_0_8px_#fde047]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-7 right-8 w-1.5 h-1.5 rounded-full bg-violet-300/80 shadow-[0_0_8px_#c4b5fd]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 left-12 w-1 h-1 rounded-full bg-amber-200/70"
      />

      <div className="relative z-10 flex items-center justify-between gap-2 max-w-md mx-auto">
        {/* Left Crown + Floating Gift Box Emblem */}
        <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-1 rounded-full bg-amber-400/25 blur-md"
          />
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#B45309] border-2 border-[#FEF08A] shadow-[0_0_20px_rgba(251,191,36,0.55)] flex flex-col items-center justify-center">
            <Crown className="w-6 h-6 sm:w-7 sm:h-7 text-[#2E1065] fill-[#FEF08A]" />
          </div>
        </div>

        {/* Center Metallic-Gold 3D Italic Title: TEMU PARTNERSHIP */}
        <div className="flex-1 text-center min-w-0">
          <p className="font-display italic font-black text-[18px] sm:text-[22px] tracking-tight leading-none uppercase text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
            TEMU
          </p>
          <p
            className="font-display italic font-black text-[20px] sm:text-[25px] tracking-tight leading-tight uppercase"
            style={{
              background: 'linear-gradient(180deg, #FFFDF0 0%, #FFE047 45%, #F59E0B 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'drop-shadow(0 2px 6px rgba(245,158,11,0.55))',
            }}
          >
            PARTNERSHIP
          </p>
        </div>

        {/* Right Floating Purple Ticket + Gift Accent */}
        <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-1 rounded-full bg-fuchsia-500/25 blur-md"
          />
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#4C1D95] border-2 border-amber-300/80 shadow-[0_0_20px_rgba(167,139,250,0.45)] flex items-center justify-center">
            <Gift className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300" />
          </div>
        </div>
      </div>

      {/* Purple Ribbon Banner */}
      <div className="relative z-10 mt-2.5 mx-auto max-w-sm rounded-full bg-gradient-to-r from-[#4C1D95] via-[#7C3AED] to-[#4C1D95] border border-amber-300/65 px-4 py-1.5 text-center shadow-[0_6px_18px_rgba(91,33,182,0.55)]">
        <p className="text-[11px] sm:text-xs font-extrabold tracking-wide text-amber-200 truncate">
          {rewardRibbonText}
        </p>
      </div>
    </div>
  );
}

/* ============================================================================
   FULLSCREEN 10-SECOND AUTO-DISMISSING STEP WARNING OVERLAY
   ============================================================================ */
function StepFullscreenWarningOverlay({
  stepNumber,
  secondsLeft,
}: {
  stepNumber: 1 | 2 | 3 | 4;
  secondsLeft: number;
}) {
  const cfg = STEP_WARNING_CONFIG[stepNumber];
  const pct = Math.max(0, Math.min(100, (secondsLeft / WARNING_DURATION_SECONDS) * 100));

  return (
    <div
      className="fixed inset-0 z-[98] flex flex-col items-center justify-center p-5 select-none gb-smooth-fade"
      style={{
        background:
          'radial-gradient(ellipse 80% 55% at 50% 25%, rgba(124, 58, 237, 0.35) 0%, rgba(20, 11, 59, 0.96) 62%, #070317 100%)',
      }}
      role="alertdialog"
      aria-modal="true"
      aria-label={`Step ${stepNumber} Important Warning`}
    >
      <div className="w-full max-w-md rounded-[28px] p-[2px] bg-gradient-to-b from-[#FDE047] via-[#F59E0B] to-[#7C3AED] shadow-[0_0_46px_rgba(245,158,11,0.38)] gb-spring-modal">
        <div
          className="rounded-[26px] p-6 sm:p-7 space-y-5 text-center relative overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse 85% 45% at 50% 0%, rgba(245, 158, 11, 0.16) 0%, transparent 65%), linear-gradient(175deg, #1E104E 0%, #120933 65%, #0B0524 100%)',
          }}
        >
          {/* Warning Badge */}
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/75 text-[11px] font-black uppercase tracking-[0.16em] text-amber-200">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
            <span>{cfg.badge}</span>
          </div>

          {/* Pulsing Gold Warning Shield Icon */}
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-amber-400/25 blur-xl"
            />
            <div className="relative w-[72px] h-[72px] rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 border-2 border-[#FEF08A] shadow-[0_0_26px_rgba(251,191,36,0.5)] flex items-center justify-center">
              <AlertTriangle className="w-9 h-9 text-[#1E104E]" />
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="font-display text-2xl font-black text-white leading-tight">
              {cfg.title}
            </h2>
            <p className="text-xs sm:text-sm text-violet-100/95 leading-relaxed">
              {cfg.body}
            </p>
            <div className="rounded-2xl bg-[#2A176E]/75 border border-violet-400/45 px-4 py-3 text-xs font-bold text-amber-200 leading-relaxed">
              {cfg.highlight}
            </div>
          </div>

          {/* Smooth 10-Second Auto-Dismiss Countdown */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-violet-200 inline-flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-amber-300" />
                <span>Read carefully before uploading</span>
              </span>
              <span className="font-mono-num text-amber-300 text-sm">
                Closing in {secondsLeft}s
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#09041E] border border-violet-400/40 overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FDE047] to-[#FEF08A] transition-[width] duration-700 ease-linear"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   COSMIC PURPLE-GOLD SCREENSHOT UPLOAD PANEL
   ============================================================================ */
interface StepUploadPanelProps {
  stepNumber: 1 | 2 | 3 | 4;
  label: string;
  helperText: string;
  countdownSecondsLeft: number;
  screenshotUrl?: string;
  uploading: boolean;
  removing: boolean;
  rejectionReason?: string;
  uploadError?: string;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
}

function StepUploadPanel({
  stepNumber,
  label,
  helperText,
  countdownSecondsLeft,
  screenshotUrl,
  uploading,
  removing,
  rejectionReason,
  uploadError,
  onFileSelected,
  onRemove,
}: StepUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const lockedByTimer = countdownSecondsLeft > 0;
  const isDisabled = uploading || removing || lockedByTimer;

  const openFilePicker = () => {
    if (isDisabled) return;
    const input = inputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !isDisabled) {
      onFileSelected(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (isDisabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        disabled={isDisabled}
        onChange={handleChange}
        className="sr-only"
        aria-label={`Select screenshot image for Step ${stepNumber}`}
      />

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs sm:text-sm font-bold text-violet-100">{label}</p>
        {screenshotUrl ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Uploaded</span>
          </span>
        ) : lockedByTimer ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-bold text-amber-300">
            <Timer className="w-3.5 h-3.5" />
            <span>Wait {countdownSecondsLeft}s</span>
          </span>
        ) : (
          <span className="text-[11px] font-bold text-amber-300">Required to Advance</span>
        )}
      </div>

      {rejectionReason && (
        <div className="rounded-2xl bg-rose-950/75 border border-rose-400/60 p-3.5 flex items-start gap-2.5 text-xs text-rose-100">
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold text-rose-200">Screenshot Needs Update</p>
            <p className="text-rose-100/90 leading-relaxed">{rejectionReason}</p>
          </div>
        </div>
      )}

      {uploadError && (
        <div className="rounded-2xl bg-amber-950/75 border border-amber-400/60 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold text-amber-200">Upload Issue</p>
            <p className="text-amber-100/95 leading-relaxed">{uploadError}</p>
          </div>
        </div>
      )}

      {!screenshotUrl ? (
        <button
          type="button"
          disabled={isDisabled}
          onClick={openFilePicker}
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isDisabled && !dragActive) setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(false);
          }}
          className={`w-full rounded-2xl p-5 sm:p-6 flex flex-col items-center justify-center text-center gap-2.5 border-2 border-dashed transition-colors ${
            lockedByTimer
              ? 'bg-[#110830]/70 border-violet-500/35 opacity-70 cursor-not-allowed'
              : dragActive
              ? 'bg-[#2B176D]/85 border-amber-300 cursor-pointer'
              : 'bg-[#190D47]/80 border-amber-300/65 hover:border-amber-200 hover:bg-[#22125C] cursor-pointer'
          }`}
        >
          <div
            className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${
              lockedByTimer
                ? 'bg-violet-900/50 border-violet-500/40'
                : 'bg-gradient-to-br from-amber-400/25 to-violet-600/35 border-amber-300/65'
            }`}
          >
            {uploading ? (
              <Loader2 className="w-6 h-6 text-amber-300 animate-spin" />
            ) : lockedByTimer ? (
              <Timer className="w-6 h-6 text-amber-300" />
            ) : (
              <ImagePlus className="w-6 h-6 text-amber-300" />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-white">
              {uploading
                ? stepNumber === 4
                  ? 'Uploading & Completing Task...'
                  : `Uploading & Moving to Step ${stepNumber + 1}...`
                : lockedByTimer
                ? `Screenshot Upload Unlocks in ${countdownSecondsLeft}s`
                : stepNumber === 4
                ? 'Tap to Upload Final Screenshot & Complete'
                : `Tap to Upload Step ${stepNumber} Screenshot`}
            </p>
            <p className="text-xs text-violet-200/85 max-w-xs mx-auto leading-relaxed">
              {helperText}
            </p>
          </div>
        </button>
      ) : (
        <div className="rounded-2xl p-3.5 space-y-3 bg-[#170C42] border border-emerald-400/60">
          <div className="relative rounded-xl overflow-hidden bg-black/75 border border-violet-400/35 flex items-center justify-center">
            <img
              src={screenshotUrl}
              alt={`Temu screenshot Step ${stepNumber} preview`}
              className="max-h-52 w-auto object-contain mx-auto"
            />
            {(uploading || removing) && (
              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-7 h-7 text-amber-300 animate-spin" />
                <span className="text-xs font-bold text-white">
                  {removing ? 'Removing...' : 'Updating Screenshot...'}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={uploading || removing}
              onClick={() => {
                const input = inputRef.current;
                if (!input || uploading || removing) return;
                input.value = '';
                input.click();
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[#2A176E] border border-violet-400/50 hover:border-amber-300 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>Replace Image</span>
            </button>
            <button
              type="button"
              disabled={uploading || removing}
              onClick={onRemove}
              className="min-h-[44px] px-3 rounded-xl bg-rose-950/75 border border-rose-400/50 hover:border-rose-300 text-xs font-bold text-rose-100 inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-300" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function FeaturedTaskCenter({
  onWizardActiveChange,
}: {
  onWizardActiveChange?: (active: boolean) => void;
} = {}) {
  const {
    featuredTaskProgress,
    spinBalance,
    campaignState,
    cellphoneGiveaway,
    navigateToGifts,
    setWheelModalOpen,
    setWheelShowWelcomeIntro,
    featuredTaskAutoOpen,
    setFeaturedTaskAutoOpen,
    setCellphoneTaskCelebratePending,
    pushToast,
  } = useVauls();

  const isFreeCellphoneMode =
    campaignState?.campaignType === 'free_cellphone' && campaignState?.status === 'active';
  const hasCellphoneTaskBonus = Boolean(
    cellphoneGiveaway?.claimedBonusMilestones?.includes(4)
  );

  const [stage, setStage] = useState<WizardStage>('closed');
  const [localScreenshots, setLocalScreenshots] = useState<
    Partial<Record<'step1' | 'step2' | 'step3' | 'step4', string>>
  >({});
  const [stepUploadErrors, setStepUploadErrors] = useState<
    Partial<Record<1 | 2 | 3 | 4, string>>
  >({});
  const [uploadingStep, setUploadingStep] = useState<number | null>(null);
  const [removingStep, setRemovingStep] = useState<number | null>(null);
  const [zoomedGuideOpen, setZoomedGuideOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Per-step 10s auto-dismiss fullscreen warning + per-step countdown
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [warningSecondsLeft, setWarningSecondsLeft] = useState(WARNING_DURATION_SECONDS);
  const [stepCountdownSec, setStepCountdownSec] = useState(0);

  // Server verification state
  const [verifyServerOutcome, setVerifyServerOutcome] =
    useState<FeaturedTaskVerifyResponse | null>(null);
  const [verifyServerError, setVerifyServerError] = useState<string>('');
  const [isFreshSuccess, setIsFreshSuccess] = useState<boolean>(false);

  const verifyRequestIdRef = useRef<number>(0);

  useEffect(() => {
    onWizardActiveChange?.(stage !== 'closed');
  }, [stage, onWizardActiveChange]);

  useEffect(() => {
    return () => {
      onWizardActiveChange?.(false);
    };
  }, [onWizardActiveChange]);

  useEffect(() => {
    if (!featuredTaskProgress?.screenshots) return;
    setLocalScreenshots({
      step1: featuredTaskProgress.screenshots.step1 || undefined,
      step2: featuredTaskProgress.screenshots.step2 || undefined,
      step3: featuredTaskProgress.screenshots.step3 || undefined,
      step4: featuredTaskProgress.screenshots.step4 || undefined,
    });
  }, [featuredTaskProgress]);

  const activeNumericStep: 1 | 2 | 3 | 4 | null =
    stage === 'step1'
      ? 1
      : stage === 'step2'
      ? 2
      : stage === 'step3'
      ? 3
      : stage === 'step4'
      ? 4
      : null;

  // Trigger fresh 10s Fullscreen Warning + Step Countdown on EVERY step transition (Steps 1-4)
  useEffect(() => {
    if (!activeNumericStep) {
      setWarningModalOpen(false);
      setWarningSecondsLeft(0);
      setStepCountdownSec(0);
      return;
    }
    setWarningSecondsLeft(WARNING_DURATION_SECONDS);
    setWarningModalOpen(true);
    setStepCountdownSec(STEP_COUNTDOWN_SECONDS[activeNumericStep]);
  }, [activeNumericStep]);

  // 10-second auto-dismiss tick for the Fullscreen Warning Overlay
  useEffect(() => {
    if (!warningModalOpen) return;
    if (warningSecondsLeft <= 0) {
      setWarningModalOpen(false);
      return;
    }
    const id = window.setTimeout(() => {
      setWarningSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [warningModalOpen, warningSecondsLeft]);

  // Step Countdown tick (begins right after the 10s fullscreen warning closes)
  useEffect(() => {
    if (!activeNumericStep || warningModalOpen) return;
    if (stepCountdownSec <= 0) return;
    const id = window.setTimeout(() => {
      setStepCountdownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [activeNumericStep, warningModalOpen, stepCountdownSec]);

  const isApproved =
    featuredTaskProgress?.status === 'verified' ||
    featuredTaskProgress?.verificationStatus === 'approved';
  const isPendingReview =
    !isApproved && featuredTaskProgress?.verificationStatus === 'pending_review';
  const isRejected =
    !isApproved &&
    !isPendingReview &&
    (featuredTaskProgress?.status === 'rejected' ||
      featuredTaskProgress?.verificationStatus === 'rejected');

  const screenshots = useMemo(
    () => ({
      step1: featuredTaskProgress?.screenshots?.step1 || localScreenshots.step1 || '',
      step2: featuredTaskProgress?.screenshots?.step2 || localScreenshots.step2 || '',
      step3: featuredTaskProgress?.screenshots?.step3 || localScreenshots.step3 || '',
      step4: featuredTaskProgress?.screenshots?.step4 || localScreenshots.step4 || '',
    }),
    [featuredTaskProgress?.screenshots, localScreenshots]
  );

  const hasAnyScreenshot = Boolean(
    screenshots.step1 || screenshots.step2 || screenshots.step3 || screenshots.step4
  );

  // Max unlocked step based on sequentially uploaded screenshots
  const maxUnlockedStep: 1 | 2 | 3 | 4 = useMemo(() => {
    if (screenshots.step3) return 4;
    if (screenshots.step2) return 3;
    if (screenshots.step1) return 2;
    return 1;
  }, [screenshots.step1, screenshots.step2, screenshots.step3]);

  const failedByStep = useMemo(() => {
    const map = new Map<number, string>();
    const list: FeaturedTaskFailedStep[] =
      verifyServerOutcome?.failedSteps?.length
        ? verifyServerOutcome.failedSteps
        : featuredTaskProgress?.failedSteps || [];
    for (const item of list) {
      map.set(item.step, item.reason);
    }
    return map;
  }, [featuredTaskProgress?.failedSteps, verifyServerOutcome?.failedSteps]);

  const handleCopyCode = async () => {
    playClickSfx();
    try {
      await navigator.clipboard.writeText(TEMU_INVITE_CODE);
      setCopiedCode(true);
      pushToast(
        'success',
        'Invitation Code Copied!',
        `Code ${TEMU_INVITE_CODE} is copied. Paste it inside Temu after installing.`
      );
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      pushToast('error', 'Copy Failed', `Copy code manually: ${TEMU_INVITE_CODE}`);
    }
  };

  const openWizardAtFirstIncompleteStep = useCallback(() => {
    if (isApproved) {
      setIsFreshSuccess(false);
      setStage('success');
      return;
    }
    if (isPendingReview) {
      setStage('pending_review');
      return;
    }
    if (!screenshots.step1) {
      setStage('step1');
      return;
    }
    if (!screenshots.step2) {
      setStage('step2');
      return;
    }
    if (!screenshots.step3) {
      setStage('step3');
      return;
    }
    setStage('step4');
  }, [isApproved, isPendingReview, screenshots.step1, screenshots.step2, screenshots.step3]);

  useEffect(() => {
    if (!featuredTaskAutoOpen) return;
    setFeaturedTaskAutoOpen(false);
    openWizardAtFirstIncompleteStep();
  }, [featuredTaskAutoOpen, setFeaturedTaskAutoOpen, openWizardAtFirstIncompleteStep]);

  const handleOpenWizard = () => {
    playClickSfx();
    openWizardAtFirstIncompleteStep();
  };

  const handleSubmitVerification = useCallback(
    async (overrideShots?: Partial<Record<'step1' | 'step2' | 'step3' | 'step4', string>>) => {
      const merged = {
        ...screenshots,
        ...(overrideShots || {}),
      };
      const hasShot = Boolean(merged.step1 || merged.step2 || merged.step3 || merged.step4);
      if (!hasShot) {
        playErrorSfx();
        pushToast(
          'error',
          'Screenshot Required',
          'Please upload your Temu Partnership verification screenshot first.'
        );
        return;
      }

      playClickSfx();
      const requestId = verifyRequestIdRef.current + 1;
      verifyRequestIdRef.current = requestId;

      setVerifyServerOutcome(null);
      setVerifyServerError('');
      setStage('verifying');

      try {
        const result = await verifyFeaturedTaskOnServer({
          ...(merged.step1 ? { step1: merged.step1 } : {}),
          ...(merged.step2 ? { step2: merged.step2 } : {}),
          ...(merged.step3 ? { step3: merged.step3 } : {}),
          ...(merged.step4 ? { step4: merged.step4 } : {}),
        });
        if (verifyRequestIdRef.current !== requestId) return;
        setVerifyServerOutcome(result);

        if (result.verificationStatus === 'approved' || result.verified) {
          playCelebrationChime();
          setIsFreshSuccess(!result.alreadyCompleted);
          if (isFreeCellphoneMode) {
            setCellphoneTaskCelebratePending(true);
          }
          setStage('success');
          pushToast(
            'success',
            isFreeCellphoneMode ? '+10 Points Credited!' : '+5 Free Spins Credited!',
            isFreeCellphoneMode
              ? 'Temu Partnership completed! Return to Free Cellphone for your +10 Points.'
              : 'Temu Partnership completed! +5 Free Spins added to your Spin Wheel.'
          );
        } else if (result.verificationStatus === 'pending_review' || result.pendingReview) {
          setStage('pending_review');
        } else {
          playErrorSfx();
          setStage('rejected');
        }
      } catch (err) {
        if (verifyRequestIdRef.current !== requestId) return;
        playErrorSfx();
        setVerifyServerError(parseUserFriendlyError(err));
        setStage('verify_error');
      }
    },
    [isFreeCellphoneMode, pushToast, screenshots, setCellphoneTaskCelebratePending]
  );

  // Upload screenshot on ANY step (1-4) -> saves cleanly -> directly advances to next step (or completes immediately on Step 4!)
  const handleUploadScreenshot = async (step: 1 | 2 | 3 | 4, file: File) => {
    if (!file || file.size === 0) {
      const msg = 'The selected file is empty. Please choose a valid screenshot.';
      setStepUploadErrors((prev) => ({ ...prev, [step]: msg }));
      pushToast('error', 'Empty File', msg);
      return;
    }
    setStepUploadErrors((prev) => {
      const next = { ...prev };
      delete next[step];
      return next;
    });
    setUploadingStep(step);
    try {
      const compressed = await compressImageToDataUrl(file, 820, 0.72, 110000);
      await saveFeaturedTaskStep({
        step,
        action: 'upload',
        imageDataUrl: compressed,
      });
      const key = `step${step}` as 'step1' | 'step2' | 'step3' | 'step4';
      const nextShots = { ...localScreenshots, [key]: compressed };
      setLocalScreenshots(nextShots);
      playCelebrationChime();

      if (step < 4) {
        const nextStage = (`step${step + 1}` as 'step2' | 'step3' | 'step4');
        pushToast(
          'success',
          `Step ${step} Screenshot Saved`,
          `Advancing directly to Step ${step + 1}...`
        );
        setStage(nextStage);
      } else {
        await handleSubmitVerification({ [key]: compressed });
      }
    } catch (err) {
      playErrorSfx();
      const friendly = parseUserFriendlyError(err);
      setStepUploadErrors((prev) => ({ ...prev, [step]: friendly }));
      pushToast('error', 'Upload Failed', friendly);
    } finally {
      setUploadingStep(null);
    }
  };

  const handleRemoveScreenshot = async (step: 1 | 2 | 3 | 4) => {
    setRemovingStep(step);
    try {
      await saveFeaturedTaskStep({
        step,
        action: 'remove',
      });
      const key = `step${step}` as 'step1' | 'step2' | 'step3' | 'step4';
      setLocalScreenshots((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      pushToast('info', 'Screenshot Removed', 'Upload a new screenshot to proceed.');
    } catch (err) {
      const friendly = parseUserFriendlyError(err);
      setStepUploadErrors((prev) => ({ ...prev, [step]: friendly }));
      pushToast('error', 'Remove Failed', friendly);
    } finally {
      setRemovingStep(null);
    }
  };

  const submissionIdDisplay =
    verifyServerOutcome?.submissionId || featuredTaskProgress?.submissionId || '';
  const submittedAtDisplay =
    verifyServerOutcome?.submittedAt || featuredTaskProgress?.submittedAt || '';

  const rewardRibbonText = isFreeCellphoneMode
    ? 'Complete All Steps & Earn +10 Free Points!'
    : 'Complete All Steps & Earn +5 Spins!';

  return (
    <>
      {/* ====================================================================
          MAIN TEMU PARTNERSHIP CARD (EXACT COSMIC PURPLE & GOLD ARTWORK STYLE)
          ==================================================================== */}
      <section aria-label="Temu Partnership Featured Task">
        <div
          className="rounded-[26px] p-[2px] bg-gradient-to-b from-[#FDE047] via-[#F59E0B] to-[#6D28D9] shadow-[0_14px_40px_rgba(88,28,135,0.45)]"
        >
          <div className="rounded-[24px] bg-[#140B3B] overflow-hidden">
            {/* Cosmic Purple + Gold Header Hero */}
            <TemuPartnershipHero rewardRibbonText={rewardRibbonText} />

            {/* Inner Body Content */}
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-200 inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  <span>Temu Partnership Event</span>
                </span>

                <span className="text-xs font-mono-num font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                  {isApproved ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                      <span>
                        {isFreeCellphoneMode ? '+10 Points Credited' : '+5 Free Spins Credited'}
                      </span>
                    </>
                  ) : isPendingReview ? (
                    <>
                      <Clock className="w-3.5 h-3.5 text-amber-300" />
                      <span>Pending Review</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>
                        {isFreeCellphoneMode ? 'Reward: +10 Free Points' : 'Reward: +5 Free Spins'}
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="text-center space-y-1.5">
                <h2 className="font-display text-xl sm:text-2xl font-black text-white leading-tight">
                  Download Temu &amp; Complete Registration
                </h2>
                <p className="text-xs sm:text-sm text-violet-200/90 max-w-md mx-auto">
                  Complete the 4-step Temu Partnership using invitation code{' '}
                  <strong className="font-mono-num text-amber-300">{TEMU_INVITE_CODE}</strong> to
                  unlock{' '}
                  <strong className="text-white">
                    {isFreeCellphoneMode ? '+10 Free Points' : '+5 Free Spins'}
                  </strong>
                  .
                </p>
              </div>

              {/* Status Banners */}
              {isApproved && (
                <div className="rounded-2xl bg-emerald-950/60 border border-emerald-400/55 p-4 text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300 uppercase">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Partnership Completed</span>
                  </div>
                  <p className="text-xs text-violet-100">
                    {isFreeCellphoneMode
                      ? '+10 Points have been credited directly toward your Free Cellphone goal!'
                      : '+5 Free Spins have been credited to your Spin Wheel balance.'}
                  </p>
                </div>
              )}

              {isPendingReview && (
                <div className="rounded-2xl bg-amber-950/55 border border-amber-400/55 p-4 text-center space-y-1">
                  <p className="text-xs font-black text-amber-200 uppercase">Pending Review</p>
                  <p className="text-xs text-violet-100">
                    Submission{' '}
                    <strong className="font-mono-num text-white">
                      {submissionIdDisplay || 'Queued'}
                    </strong>{' '}
                    {submittedAtDisplay ? `(${formatDateTime(submittedAtDisplay)}) ` : ''}
                    is queued for verification.
                  </p>
                </div>
              )}

              {isRejected && (
                <div className="rounded-2xl bg-rose-950/65 border border-rose-400/60 p-4 text-center space-y-1">
                  <p className="text-xs font-extrabold text-rose-200 uppercase">
                    Previous Submission Rejected
                  </p>
                  <p className="text-xs text-rose-100/90 leading-relaxed">
                    {featuredTaskProgress?.verificationSummary ||
                      'Please follow the Temu guide and upload a clear registration confirmation screenshot.'}
                  </p>
                </div>
              )}

              {/* Purple Ticket Invitation Code Card */}
              {!isApproved && !isPendingReview && (
                <div className="relative rounded-2xl bg-gradient-to-r from-[#3B1787] via-[#4C1D95] to-[#3B1787] border border-amber-300/60 p-3.5 flex items-center justify-between gap-3 shadow-inner">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-violet-200">
                      Invitation Code
                    </p>
                    <p className="font-mono-num text-xl sm:text-2xl font-black text-amber-300 tracking-wider">
                      {TEMU_INVITE_CODE}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-[42px] px-4 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] hover:brightness-110 border border-violet-200/70 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 shadow-[0_0_16px_rgba(139,92,246,0.5)] cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                  </button>
                </div>
              )}

              {/* Gold Primary Action CTA */}
              <div className="relative pt-1">
                {isApproved ? (
                  isFreeCellphoneMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          if (!hasCellphoneTaskBonus) {
                            try {
                              await completeCellphoneTaskBonusApi();
                            } catch {
                              // ignore if already credited
                            }
                          }
                          setCellphoneTaskCelebratePending(true);
                          navigateToGifts('cellphone');
                        })();
                      }}
                      className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FFE047] to-[#F59E0B] hover:brightness-105 text-[#1E104E] text-sm sm:text-base font-black tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,158,11,0.45)] cursor-pointer"
                    >
                      <Sparkles className="w-5 h-5" />
                      <span>RETURN TO FREE CELLPHONE (+10 Points)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setWheelShowWelcomeIntro(false);
                        setWheelModalOpen(true);
                      }}
                      className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FFE047] to-[#F59E0B] hover:brightness-105 text-[#1E104E] text-sm sm:text-base font-black tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,158,11,0.45)] cursor-pointer"
                    >
                      <Sparkles className="w-5 h-5" />
                      <span>OPEN SPIN WHEEL ({spinBalance?.availableSpins ?? 0} Spins Ready)</span>
                    </button>
                  )
                ) : isPendingReview ? (
                  <button
                    type="button"
                    onClick={handleOpenWizard}
                    className="w-full min-h-[52px] rounded-full bg-[#2A176E] border border-amber-300/65 text-sm font-extrabold text-amber-200 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    <span>VIEW SUBMISSION STATUS</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenWizard}
                    className="w-full min-h-[54px] rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FFE047] to-[#F59E0B] hover:brightness-105 border border-[#FEF08A] text-[#1E104E] text-base sm:text-lg font-black tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_8px_26px_rgba(245,158,11,0.5)] cursor-pointer"
                  >
                    <span>
                      {isRejected
                        ? 'REUPLOAD TEMU PARTNERSHIP PROOF'
                        : hasAnyScreenshot
                        ? 'RESUME TEMU PARTNERSHIP'
                        : 'START TEMU PARTNERSHIP'}
                    </span>
                    <ArrowRight className="w-5 h-5 stroke-[2.75]" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          4-STEP TEMU PARTNERSHIP FULLSCREEN STAGE (COSMIC PURPLE & GOLD)
          No Continue Buttons · Per-Step 10s Warning · Per-Step Countdown ·
          Auto-Advance Upon Screenshot Upload
          ==================================================================== */}
      {stage !== 'closed' && (
        <div
          className="fixed inset-0 z-[75] overflow-y-auto"
          style={{
            background:
              'radial-gradient(ellipse 85% 45% at 50% 6%, rgba(124, 58, 237, 0.36) 0%, transparent 62%), radial-gradient(ellipse 65% 45% at 85% 88%, rgba(245, 158, 11, 0.14) 0%, transparent 58%), linear-gradient(180deg, #160C3F 0%, #0D0628 52%, #130938 100%)',
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Temu Partnership 4-Step Wizard"
        >
          <div className="min-h-full max-w-xl mx-auto px-4 py-4 sm:py-6 flex flex-col gap-3.5 pb-10">
            {/* Persistent Top Bar */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={stage === 'verifying'}
                onClick={() => setStage('closed')}
                className="min-h-[42px] px-3 rounded-xl bg-[#221258] border border-violet-400/45 text-xs font-bold text-violet-100 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>

              <div className="text-center">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
                  {isFreeCellphoneMode
                    ? 'TEMU PARTNERSHIP · +10 POINTS'
                    : 'TEMU PARTNERSHIP · +5 SPINS'}
                </p>
                <p className="text-xs font-bold text-white">
                  {stage === 'verifying'
                    ? 'Verifying Your Screenshots'
                    : stage === 'pending_review'
                    ? 'Pending Manual Review'
                    : stage === 'success'
                    ? 'Partnership Completed'
                    : stage === 'rejected'
                    ? 'Resubmission Required'
                    : `Step ${activeNumericStep || 4} of 4`}
                </p>
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-[#221258] border border-amber-300/45 text-[11px] font-mono-num font-extrabold text-amber-300">
                {isFreeCellphoneMode ? '+10 Pts' : `${spinBalance?.availableSpins ?? 0} Spins`}
              </div>
            </div>

            {/* Gold-Highlighted 4-Tab Step Bar (Strict Upload-Gated Progression) */}
            {activeNumericStep && (
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'step1' as const, num: 1 as const, label: 'Open Link' },
                  { id: 'step2' as const, num: 2 as const, label: 'Register' },
                  { id: 'step3' as const, num: 3 as const, label: 'Accept Code' },
                  { id: 'step4' as const, num: 4 as const, label: 'Final Proof' },
                ].map((item) => {
                  const isCurrent = stage === item.id;
                  const shotDone = Boolean(screenshots[`step${item.num}`]);
                  const canVisit = item.num <= maxUnlockedStep || shotDone;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!canVisit || uploadingStep !== null}
                      onClick={() => {
                        if (!canVisit) return;
                        playClickSfx();
                        setStage(item.id);
                      }}
                      className={`rounded-xl py-2 px-1 text-center border text-[10px] font-extrabold transition-all ${
                        isCurrent
                          ? 'bg-gradient-to-b from-[#FFE047] to-[#F59E0B] border-[#FEF08A] text-[#1E104E] shadow-[0_0_16px_rgba(245,158,11,0.55)]'
                          : shotDone
                          ? 'bg-[#281568] border-emerald-400/65 text-emerald-200 cursor-pointer'
                          : canVisit
                          ? 'bg-[#1B0E49] border-violet-400/40 text-violet-200 hover:text-white cursor-pointer'
                          : 'bg-[#120833] border-violet-500/20 text-violet-400/50 cursor-not-allowed'
                      }`}
                    >
                      <div className="font-mono-num font-black text-xs flex items-center justify-center gap-0.5">
                        <span>#{item.num}</span>
                        {shotDone && <Check className="w-3 h-3" />}
                      </div>
                      <div className="truncate mt-0.5">{item.label}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main Cosmic Purple + Gold Card for Active Step 1–4 */}
            {activeNumericStep && (
              <div className="rounded-[26px] p-[2px] bg-gradient-to-b from-[#FDE047] via-[#F59E0B] to-[#6D28D9] shadow-[0_14px_45px_rgba(88,28,135,0.55)] gb-smooth-fade">
                <div className="rounded-[24px] bg-[#140B3B] overflow-hidden">
                  <TemuPartnershipHero rewardRibbonText={rewardRibbonText} />

                  <div className="p-4 sm:p-6 space-y-4">
                    {/* Gold Step Pill + Step Title */}
                    <div className="text-center space-y-1.5">
                      <span className="inline-block px-3.5 py-1 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FDE047] text-[#1E104E] text-[11px] font-black uppercase tracking-[0.18em] shadow">
                        STEP {activeNumericStep} OF 4
                      </span>
                      <h2 className="font-display text-xl sm:text-2xl font-black text-white">
                        {activeNumericStep === 1 && 'Open Temu Partnership Link & Copy Code'}
                        {activeNumericStep === 2 && 'Install Temu & Complete Registration'}
                        {activeNumericStep === 3 && 'Accept Code & Follow Temu Guide'}
                        {activeNumericStep === 4 && 'Final Confirmation Screenshot'}
                      </h2>
                      <p className="text-xs sm:text-sm text-violet-200/90 leading-relaxed">
                        {activeNumericStep === 1 &&
                          `Tap the golden link below, download/open Temu, enter code ${TEMU_INVITE_CODE}, and upload a screenshot once the timer finishes.`}
                        {activeNumericStep === 2 &&
                          `Complete your registration inside Temu with code ${TEMU_INVITE_CODE} while the 20s timer runs, then upload your registration screenshot.`}
                        {activeNumericStep === 3 &&
                          'Match the "How It Looks" preview below showing your accepted invitation reward, then upload your Step 3 screenshot.'}
                        {activeNumericStep === 4 &&
                          'Upload your final confirmation screenshot below after the timer finishes to complete Temu Partnership immediately!'}
                      </p>
                    </div>

                    {/* Active Per-Step Countdown Timer Card */}
                    <div className="rounded-2xl bg-[#1D0F52] border border-amber-300/60 p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/65 flex items-center justify-center shrink-0">
                          <Timer className="w-5 h-5 text-amber-300" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                            {stepCountdownSec > 0
                              ? `Step ${activeNumericStep} Timer Active`
                              : `Step ${activeNumericStep} Ready`}
                          </p>
                          <p className="text-xs text-violet-200 truncate">
                            {stepCountdownSec > 0
                              ? warningModalOpen
                                ? 'Starts right after the 10s warning closes'
                                : 'Upload opens automatically at 00:00'
                              : activeNumericStep === 4
                              ? 'Upload final screenshot to finish now!'
                              : `Upload screenshot to jump straight to Step ${activeNumericStep + 1}`}
                          </p>
                        </div>
                      </div>

                      <div className="px-3.5 py-1.5 rounded-xl bg-[#0D0628] border border-amber-300/70 font-mono-num text-xl font-black text-amber-300 shrink-0">
                        00:{String(stepCountdownSec).padStart(2, '0')}
                      </div>
                    </div>

                    {/* Purple Ticket Invitation Code Card */}
                    <div className="relative rounded-2xl bg-gradient-to-r from-[#3B1787] via-[#5B21B6] to-[#3B1787] border border-amber-300/65 p-3.5 flex items-center justify-between gap-3 shadow-md">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-violet-200">
                          Invitation Code
                        </p>
                        <p className="font-mono-num text-2xl font-black text-amber-300 tracking-wider">
                          {TEMU_INVITE_CODE}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className="min-h-[44px] px-4 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] hover:brightness-110 border border-violet-200/70 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shadow-[0_0_16px_rgba(139,92,246,0.55)] cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                      </button>
                    </div>

                    {/* Glowing Gold "Open Temu Promo Link >" Pill + Animated Pointing Hand */}
                    <div className="relative">
                      <a
                        href={TEMU_PROMO_LINK}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          playClickSfx();
                        }}
                        className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FFE047] to-[#F59E0B] hover:brightness-105 border border-[#FEF08A] text-[#1E104E] text-sm sm:text-base font-black tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(245,158,11,0.5)]"
                      >
                        <span>Open Temu Promo Link</span>
                        <ExternalLink className="w-4 h-4 stroke-[2.5]" />
                      </a>
                      {activeNumericStep === 1 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -bottom-2 right-5 text-2xl gb-hand-point select-none"
                        >
                          👆
                        </span>
                      )}
                    </div>

                    {/* "How It Looks:" Guide Preview Box (Visible cleanly on Steps 1, 2, 3) */}
                    {activeNumericStep <= 3 && (
                      <div className="rounded-2xl bg-[#1D0F52] border border-violet-400/50 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-extrabold text-amber-300 px-1">
                          <span>How It Looks:</span>
                          <button
                            type="button"
                            onClick={() => setZoomedGuideOpen(true)}
                            className="inline-flex items-center gap-1 text-violet-200 hover:text-white cursor-pointer"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                            <span>Zoom Guide</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setZoomedGuideOpen(true)}
                          className="w-full rounded-xl overflow-hidden bg-black/80 block cursor-zoom-in"
                        >
                          <img
                            src={TEMU_GUIDE_IMAGE_URL}
                            alt="Temu Partnership visual guide"
                            className="w-full max-h-[240px] object-contain mx-auto"
                          />
                        </button>
                      </div>
                    )}

                    {/* Screenshot Upload Zone (Direct Auto-Advance / Auto-Complete) */}
                    <StepUploadPanel
                      stepNumber={activeNumericStep}
                      label={
                        activeNumericStep === 1
                          ? 'Step 1 Screenshot (Temu Opened)'
                          : activeNumericStep === 2
                          ? 'Step 2 Screenshot (Registered Account)'
                          : activeNumericStep === 3
                          ? 'Step 3 Screenshot (Accepted Invitation Guide)'
                          : 'Step 4 Screenshot (Final Confirmation)'
                      }
                      helperText={
                        activeNumericStep === 4
                          ? 'Uploading this final screenshot completes your task and credits your reward immediately.'
                          : `Uploading your Step ${activeNumericStep} screenshot automatically takes you straight to Step ${
                              activeNumericStep + 1
                            }.`
                      }
                      countdownSecondsLeft={stepCountdownSec}
                      screenshotUrl={screenshots[`step${activeNumericStep}`]}
                      uploading={uploadingStep === activeNumericStep}
                      removing={removingStep === activeNumericStep}
                      rejectionReason={failedByStep.get(activeNumericStep)}
                      uploadError={stepUploadErrors[activeNumericStep]}
                      onFileSelected={(file) =>
                        void handleUploadScreenshot(activeNumericStep, file)
                      }
                      onRemove={() => void handleRemoveScreenshot(activeNumericStep)}
                    />

                    {/* Clean Gift Footer Strip (Replaces any fake bottom nav bar) */}
                    <div className="rounded-2xl bg-[#1D0F52]/90 border border-violet-400/40 px-4 py-3 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 text-violet-100 font-bold">
                        <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>Reward Upon Step 4 Upload</span>
                      </span>
                      <span className="font-mono-num font-black text-amber-300">
                        {isFreeCellphoneMode ? '+10 Free Points' : '+5 Free Spins'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CHECKING YOUR SUBMISSION */}
            {stage === 'verifying' && (
              <div className="rounded-3xl bg-[#140B3B] border border-amber-300/60 p-7 sm:p-9 text-center space-y-5 shadow-xl">
                <Loader2 className="w-14 h-14 text-amber-300 animate-spin mx-auto" />
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    Completing Temu Partnership
                  </h2>
                  <p className="text-xs sm:text-sm text-violet-200 max-w-sm mx-auto leading-relaxed">
                    Finalizing your uploaded Temu screenshots and crediting your reward...
                  </p>
                </div>
              </div>
            )}

            {/* PENDING REVIEW */}
            {stage === 'pending_review' && (
              <div className="rounded-3xl bg-[#140B3B] border border-amber-300/60 p-6 sm:p-8 text-center space-y-5 shadow-xl">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-300/60 flex items-center justify-center mx-auto text-amber-300">
                  <Clock className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Pending Review
                  </p>
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    Submission Queued for Review
                  </h2>
                  <p className="text-xs sm:text-sm text-violet-200 max-w-sm mx-auto leading-relaxed">
                    Your Temu Partnership screenshots are saved. Your reward will credit once
                    approved.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('closed')}
                  className="w-full min-h-[50px] rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-sm font-extrabold text-white cursor-pointer"
                >
                  Back to Tasks
                </button>
              </div>
            )}

            {/* REJECTED SCREEN */}
            {stage === 'rejected' && (
              <div className="rounded-3xl bg-[#140B3B] border border-rose-400/60 p-6 sm:p-8 text-center space-y-5 shadow-xl">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center mx-auto text-rose-300">
                  <AlertTriangle className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    Verification Did Not Pass
                  </h2>
                  <p className="text-xs sm:text-sm text-rose-100/90 leading-relaxed max-w-sm mx-auto">
                    {verifyServerOutcome?.verificationSummary ||
                      'Your screenshots could not be verified. Please upload clear Temu Partnership screenshots.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('step3')}
                  className="w-full min-h-[50px] rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FFE047] text-[#1E104E] text-sm font-black cursor-pointer"
                >
                  Replace Screenshot &amp; Try Again
                </button>
              </div>
            )}

            {/* NETWORK / VERIFY ERROR SCREEN */}
            {stage === 'verify_error' && (
              <div className="rounded-3xl bg-[#140B3B] border border-amber-400/60 p-6 sm:p-8 text-center space-y-4 shadow-xl">
                <AlertTriangle className="w-12 h-12 text-amber-300 mx-auto" />
                <h2 className="font-display text-xl font-extrabold text-white">
                  Unable to Reach Verification Server
                </h2>
                <p className="text-xs text-violet-200 leading-relaxed">{verifyServerError}</p>
                <button
                  type="button"
                  onClick={() => void handleSubmitVerification()}
                  className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FFE047] text-[#1E104E] text-sm font-black cursor-pointer"
                >
                  Retry Verification
                </button>
              </div>
            )}

            {/* APPROVED / PERMANENTLY COMPLETED SCREEN */}
            {stage === 'success' && (
              <div className="gb-spring-modal rounded-3xl bg-[#140B3B] border-2 border-amber-300/75 p-6 sm:p-8 text-center space-y-5 shadow-[0_0_40px_rgba(245,158,11,0.3)]">
                <div className="w-20 h-20 rounded-2xl bg-emerald-500/20 border border-emerald-400/65 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-10 h-10 text-emerald-300" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                    {isFreeCellphoneMode
                      ? '+10 Free Cellphone Points'
                      : isFreshSuccess
                      ? '+5 Free Spins Credited'
                      : 'Task Completed'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                    Temu Partnership Verified!
                  </h2>
                  <p className="text-xs sm:text-sm text-violet-200 leading-relaxed">
                    {isFreeCellphoneMode
                      ? 'Task verified! Tap below to return to Free Cellphone and collect your +10 Points.'
                      : '+5 Free Spins have been added to your Spin Wheel account. Head back to spin and win!'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {isFreeCellphoneMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          if (!hasCellphoneTaskBonus) {
                            try {
                              await completeCellphoneTaskBonusApi();
                            } catch {
                              // ignore if already credited
                            }
                          }
                          setCellphoneTaskCelebratePending(true);
                          setStage('closed');
                          navigateToGifts('cellphone');
                        })();
                      }}
                      className="bg-gradient-to-r from-[#F59E0B] to-[#FFE047] text-[#1E104E] min-h-[50px] px-4 rounded-full text-sm font-black cursor-pointer"
                    >
                      RETURN TO FREE CELLPHONE (+10 Points)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setStage('closed');
                        setWheelShowWelcomeIntro(false);
                        setWheelModalOpen(true);
                      }}
                      className="bg-gradient-to-r from-[#F59E0B] to-[#FFE047] text-[#1E104E] min-h-[50px] rounded-full text-sm font-black cursor-pointer"
                    >
                      SPIN NOW (+5 Spins)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStage('closed')}
                    className="min-h-[50px] rounded-full bg-[#241362] border border-violet-400/50 text-sm font-bold text-white cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen 10-Second Auto-Dismiss Step Warning Overlay */}
      {activeNumericStep && warningModalOpen && (
        <StepFullscreenWarningOverlay
          stepNumber={activeNumericStep}
          secondsLeft={warningSecondsLeft}
        />
      )}

      {/* Zoom Modal for Temu Guide Image */}
      {zoomedGuideOpen && (
        <div
          className="fixed inset-0 z-[99] bg-black/92 gb-smooth-fade flex items-center justify-center p-4"
          onClick={() => setZoomedGuideOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed Temu Partnership Guide"
        >
          <div className="relative max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomedGuideOpen(false)}
              className="absolute -top-12 right-0 w-10 h-10 rounded-full bg-white/15 border border-white/40 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={TEMU_GUIDE_IMAGE_URL}
              alt="Full-size Temu Partnership guide"
              className="w-full max-h-[82vh] object-contain rounded-2xl border border-amber-300/60"
            />
          </div>
        </div>
      )}
    </>
  );
}
