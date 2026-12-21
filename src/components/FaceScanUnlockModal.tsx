import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  LockOpen,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { parseUserFriendlyError } from '../lib/format';
import { verifyFaceAgeForWithdrawal } from '../services/vaulsService';
import { FaceScanIcon } from './ProfessionalIcons';

interface FaceScanUnlockModalProps {
  open: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}

type CameraStage = 'initializing' | 'ready' | 'scanning' | 'camera_error' | 'unlocked';

export function FaceScanUnlockModal({
  open,
  onClose,
  onUnlocked,
}: FaceScanUnlockModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [stage, setStage] = useState<CameraStage>('initializing');
  const [errorMessage, setErrorMessage] = useState('');
  const [verifiedAgeGroup, setVerifiedAgeGroup] = useState('');

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setStage('initializing');
    setErrorMessage('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setStage('camera_error');
      setErrorMessage(
        'Camera access is unavailable in this browser. Please open the app in a camera-enabled browser (Chrome/Safari) to complete the one-time 18+ Face Scan.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      setStage('ready');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      setStage('camera_error');
      if (/denied|permission|notallowed/i.test(msg)) {
        setErrorMessage(
          'Camera permission was denied. Please allow camera access in your browser settings, then tap "Retry Camera".'
        );
      } else {
        setErrorMessage(
          'Unable to start front camera. Make sure no other app is using your camera, then tap "Retry Camera".'
        );
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setErrorMessage('');
      setVerifiedAgeGroup('');
      return;
    }

    void startCamera();

    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  const handleCaptureAndVerify = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      setErrorMessage('Camera feed is still warming up. Please wait a moment and try again.');
      return;
    }

    setStage('scanning');
    setErrorMessage('');

    try {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const targetW = Math.max(240, Math.round(video.videoWidth * scale));
      const targetH = Math.max(240, Math.round(video.videoHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to capture camera frame.');
      }

      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const commaIdx = dataUrl.indexOf(',');
      const base64Payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

      const result = await verifyFaceAgeForWithdrawal(base64Payload, 'image/jpeg');

      if (result.faceVerifiedForWithdrawal) {
        stopCamera();
        setVerifiedAgeGroup(result.estimatedAgeGroup || '18+');
        setStage('unlocked');
        onUnlocked();
      } else {
        setStage('ready');
        setErrorMessage(
          result.reason ||
            'Face verification did not pass 18+ confirmation. Please ensure good lighting and face the camera clearly.'
        );
      }
    } catch (err) {
      setStage('ready');
      setErrorMessage(parseUserFriendlyError(err));
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="face-scan-modal-title"
      className="fixed inset-0 z-[70] bg-black/90 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div className="w-full sm:max-w-md max-h-[94vh] overflow-y-auto vauls-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 border border-sky-400/40 shadow-[0_25px_70px_rgba(3,17,63,0.85)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-sky-400/20 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/45 flex items-center justify-center text-amber-300 shrink-0">
              <FaceScanIcon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2
                id="face-scan-modal-title"
                className="font-display text-base sm:text-lg font-extrabold text-white leading-tight"
              >
                18+ Face Scan Verification
              </h2>
              <p className="text-xs text-emerald-300 font-semibold mt-0.5">
                One-Time Unlock · No Re-Scan Needed Later
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close face scan modal"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center text-sky-200 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clear Explanation Description (Why 18+ Face Scan is Required) */}
        <div className="rounded-2xl bg-[#041963]/70 border border-sky-400/30 p-3.5 sm:p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>18+ Adult Confirmation Only</span>
          </div>
          <p className="text-xs sm:text-[13px] text-sky-100/90 leading-relaxed">
            This face scan is{' '}
            <strong className="text-white">
              strictly to confirm that you are 18 years old or above
            </strong>{' '}
            before unlocking the Withdraw section.
          </p>
          <p className="text-[11px] text-sky-200/75 leading-relaxed">
            This is a one-time verification — once scanned and verified, Withdraw stays{' '}
            <strong className="text-emerald-300">permanently unlocked</strong> and you will not need
            to scan again. Your photo is never stored or published.
          </p>
        </div>

        {/* Unlocked Success State */}
        {stage === 'unlocked' ? (
          <div className="rounded-2xl bg-emerald-950/50 border border-emerald-400/45 p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_28px_rgba(52,211,153,0.45)]">
              <CheckCircle2 className="w-9 h-9 text-emerald-300" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-xl font-extrabold text-white">
                Withdraw Permanently Unlocked!
              </h3>
              <p className="text-xs sm:text-sm text-emerald-200/90">
                18+ Adult Verification Confirmed{verifiedAgeGroup ? ` (${verifiedAgeGroup})` : ''}.
              </p>
              <p className="text-xs text-sky-200/80 pt-1">
                You will not need to scan your face on future withdrawals.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[50px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg"
            >
              <LockOpen className="w-4 h-4" />
              <span>Continue to Withdraw</span>
            </button>
          </div>
        ) : (
          <>
            {/* Live Camera Biometric Scanner Viewport */}
            <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#03113F] border-2 border-sky-400/40 shadow-inner">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover scale-x-[-1] transition-opacity duration-300 ${
                  stage === 'ready' || stage === 'scanning' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Biometric Oval Frame & Corner Reticles Overlay */}
              {(stage === 'ready' || stage === 'scanning') && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  {/* Oval Guide */}
                  <div
                    className={`w-44 h-56 sm:w-48 sm:h-60 rounded-[50%] border-2 transition-colors duration-300 ${
                      stage === 'scanning'
                        ? 'border-emerald-400 shadow-[0_0_32px_rgba(52,211,153,0.55)]'
                        : 'border-amber-300/85 shadow-[0_0_24px_rgba(251,191,36,0.3)]'
                    }`}
                  />

                  {/* Corner Brackets */}
                  <span className="absolute top-4 left-4 w-7 h-7 border-t-[3px] border-l-[3px] border-amber-300/90 rounded-tl-xl" />
                  <span className="absolute top-4 right-4 w-7 h-7 border-t-[3px] border-r-[3px] border-amber-300/90 rounded-tr-xl" />
                  <span className="absolute bottom-4 left-4 w-7 h-7 border-b-[3px] border-l-[3px] border-amber-300/90 rounded-bl-xl" />
                  <span className="absolute bottom-4 right-4 w-7 h-7 border-b-[3px] border-r-[3px] border-amber-300/90 rounded-br-xl" />

                  {/* Live Guidance Pill */}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] font-bold text-white whitespace-nowrap">
                    {stage === 'scanning'
                      ? 'Scanning face · Confirming 18+...'
                      : 'Position your face inside the oval'}
                  </div>

                  {/* Active Scanning Beam */}
                  {stage === 'scanning' && (
                    <div className="absolute inset-0 bg-emerald-500/10 flex flex-col items-center justify-center">
                      <div className="w-full h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_18px_#34D399] animate-pulse" />
                    </div>
                  )}
                </div>
              )}

              {/* Initializing Camera Overlay */}
              {stage === 'initializing' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <Loader2 className="w-9 h-9 text-amber-300 animate-spin" />
                  <p className="text-xs font-semibold text-sky-100">
                    Opening front camera for 18+ Face Scan...
                  </p>
                </div>
              )}

              {/* Camera Error Overlay */}
              {stage === 'camera_error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-black/80">
                  <Camera className="w-10 h-10 text-rose-400" />
                  <p className="text-xs font-bold text-white">Camera Access Required</p>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Camera</span>
                  </button>
                </div>
              )}
            </div>

            {/* Error Alert (Camera denied, face unclear, or under-18 rejection) */}
            {errorMessage && (
              <div className="rounded-2xl bg-rose-950/65 border border-rose-500/45 p-3.5 text-xs text-rose-100 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={stage !== 'ready'}
                onClick={() => void handleCaptureAndVerify()}
                className="w-full min-h-[52px] vauls-btn-primary rounded-2xl text-sm sm:text-base font-extrabold text-white flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
              >
                {stage === 'scanning' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Scanning Face (Verifying 18+)...</span>
                  </>
                ) : (
                  <>
                    <FaceScanIcon className="w-5 h-5" />
                    <span>Scan Face &amp; Unlock Withdraw</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-sky-200/75">
                Make sure your face is well-lit, unobstructed, and clearly visible.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
