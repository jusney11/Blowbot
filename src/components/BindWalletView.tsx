import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  KeyRound,
  Link2,
  Send,
  ShieldCheck,
  Smartphone,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useVauls } from '../context/VaulsContext';
import { parseUserFriendlyError } from '../lib/format';
import {
  buildEmptyPayoutProfileInput,
  saveUserPayoutProfile,
  sendPayoutBindVerificationCode,
} from '../services/vaulsService';
import { type ActiveWithdrawalMethod, AppView } from '../types/vauls';
import { PaymentBrandLogo, PH_PAYOUT_METHODS } from './PaymentBrandLogos';

function normalizeLocalPhNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('09')) return digits;
  if (digits.length === 12 && digits.startsWith('639')) return `0${digits.slice(2)}`;
  if (digits.length === 10 && digits.startsWith('9')) return `0${digits}`;
  return '';
}

function formatPhMobileDisplay(raw: string): string {
  const normalized = normalizeLocalPhNumber(raw);
  if (!normalized) return raw.trim();
  return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand copy below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function BindWalletView() {
  const {
    firebaseUser,
    userDoc,
    payoutProfileDoc,
    setActiveView,
    pushToast,
  } = useVauls();

  const methodMenuRef = useRef<HTMLDivElement | null>(null);
  const prevMethodRef = useRef<ActiveWithdrawalMethod>('GCash');
  const formErrorRef = useRef<HTMLDivElement | null>(null);

  const boundGcashNumber = normalizeLocalPhNumber(payoutProfileDoc?.gcashNumber || '');
  const boundPaymayaNumber = normalizeLocalPhNumber(payoutProfileDoc?.paymayaNumber || '');
  const boundHolderName = (payoutProfileDoc?.fullLegalName || userDoc?.fullName || '').trim();

  const [selectedMethod, setSelectedMethod] = useState<ActiveWithdrawalMethod>('GCash');
  const [methodMenuOpen, setMethodMenuOpen] = useState(false);

  const [accountHolderName, setAccountHolderName] = useState(boundHolderName);
  const [mobileNumber, setMobileNumber] = useState(boundGcashNumber);
  const [confirmMobileNumber, setConfirmMobileNumber] = useState(boundGcashNumber);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Verification Code Step State
  const [sendingCode, setSendingCode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [challengeId, setChallengeId] = useState('');
  const [popupCode, setPopupCode] = useState('');
  const [popupVisible, setPopupVisible] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');

  // Close e-wallet dropdown menu on outside click or Escape key
  useEffect(() => {
    if (!methodMenuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (methodMenuRef.current && !methodMenuRef.current.contains(event.target as Node)) {
        setMethodMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMethodMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [methodMenuOpen]);

  // Countdown timer for Resend Code button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Sync fields when switching between GCash & PayMaya or when payoutProfileDoc loads
  useEffect(() => {
    if (!accountHolderName && boundHolderName) {
      setAccountHolderName(boundHolderName);
    }
  }, [accountHolderName, boundHolderName]);

  const resetVerificationState = () => {
    setChallengeId('');
    setPopupCode('');
    setPopupVisible(false);
    setCopiedCode(false);
    setVerificationCode('');
    setResendCooldown(0);
  };

  useEffect(() => {
    const methodChanged = prevMethodRef.current !== selectedMethod;
    prevMethodRef.current = selectedMethod;
    const existingNumber = selectedMethod === 'GCash' ? boundGcashNumber : boundPaymayaNumber;
    if (methodChanged) {
      setMobileNumber(existingNumber);
      setConfirmMobileNumber(existingNumber);
      setFormError('');
      resetVerificationState();
    } else if (!challengeId && !mobileNumber && !confirmMobileNumber && existingNumber) {
      setMobileNumber(existingNumber);
      setConfirmMobileNumber(existingNumber);
    }
  }, [selectedMethod, boundGcashNumber, boundPaymayaNumber, challengeId, mobileNumber, confirmMobileNumber]);

  const showFormError = (message: string) => {
    setFormError(message);
    window.setTimeout(() => {
      formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  const handleChooseMethod = (method: ActiveWithdrawalMethod) => {
    if (method !== selectedMethod) {
      setSelectedMethod(method);
      resetVerificationState();
    }
    setMethodMenuOpen(false);
    setFormError('');
  };

  const validateFields = (): { cleanName: string; normalizedMobile: string } | null => {
    const cleanName = accountHolderName.trim();
    if (cleanName.length < 3) {
      showFormError(`Please enter your registered ${selectedMethod} Account Holder Name.`);
      return null;
    }

    const normalizedMobile = normalizeLocalPhNumber(mobileNumber);
    if (!normalizedMobile) {
      showFormError(
        `Please enter a valid 11-digit Philippine ${selectedMethod} mobile number (e.g., 0917 123 4567).`
      );
      return null;
    }

    const normalizedConfirm = normalizeLocalPhNumber(confirmMobileNumber);
    if (normalizedConfirm !== normalizedMobile) {
      showFormError(`${selectedMethod} Mobile Number and Confirm Mobile Number do not match.`);
      return null;
    }

    return { cleanName, normalizedMobile };
  };

  const handleSendCode = async () => {
    if (!firebaseUser || sendingCode || resendCooldown > 0) return;
    setFormError('');

    const validated = validateFields();
    if (!validated) return;

    setSendingCode(true);
    try {
      const resp = await sendPayoutBindVerificationCode({
        method: selectedMethod,
        accountHolderName: validated.cleanName,
        mobileNumber: validated.normalizedMobile,
      });
      setChallengeId(resp.challengeId);
      setPopupCode(resp.code);
      setPopupVisible(true);
      setCopiedCode(false);
      setVerificationCode('');
      setResendCooldown(30);
    } catch (err) {
      const msg = parseUserFriendlyError(err);
      setFormError(msg);
      pushToast('error', 'Could Not Send Code', msg);
    } finally {
      setSendingCode(false);
    }
  };

  const handleCopyCode = async () => {
    if (!popupCode) return;
    const ok = await copyTextSafe(popupCode);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleSaveBinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setFormError('');

    const validated = validateFields();
    if (!validated) return;

    const cleanCode = verificationCode.replace(/\D/g, '').trim();
    if (!challengeId || cleanCode.length !== 6) {
      showFormError('Tap Send Code, copy the 6-digit verification code above, and enter it below.');
      return;
    }

    setSaving(true);
    try {
      const base = buildEmptyPayoutProfileInput();
      const nextGcash = selectedMethod === 'GCash' ? validated.normalizedMobile : boundGcashNumber;
      const nextPaymaya = selectedMethod === 'PayMaya' ? validated.normalizedMobile : boundPaymayaNumber;
      const primaryPhone = nextGcash || nextPaymaya || validated.normalizedMobile;

      await saveUserPayoutProfile(
        firebaseUser.uid,
        {
          ...base,
          ...(payoutProfileDoc || {}),
          fullLegalName: validated.cleanName,
          countryOfResidence: 'Philippines',
          phoneNumber: primaryPhone,
          gcashNumber: nextGcash,
          paymayaNumber: nextPaymaya,
        },
        payoutProfileDoc,
        {
          challengeId,
          code: cleanCode,
        }
      );

      resetVerificationState();
      pushToast(
        'success',
        `${selectedMethod} Bound Successfully!`,
        `${selectedMethod} (${formatPhMobileDisplay(validated.normalizedMobile)}) is now linked and ready for Withdrawal.`
      );
    } catch (err) {
      const msg = parseUserFriendlyError(err);
      setFormError(msg);
      pushToast('error', 'Could Not Bind E-Wallet', msg);
    } finally {
      setSaving(false);
    }
  };

  const currentMethodBound =
    selectedMethod === 'GCash' ? Boolean(boundGcashNumber) : Boolean(boundPaymayaNumber);
  const hasAnyBoundWallet = Boolean(boundGcashNumber || boundPaymayaNumber);
  const selectedMethodMeta =
    PH_PAYOUT_METHODS.find((m) => m.method === selectedMethod) ?? PH_PAYOUT_METHODS[0];
  const cleanCodeDigits = verificationCode.replace(/\D/g, '');
  const canSubmit = Boolean(challengeId && cleanCodeDigits.length === 6 && !saving);

  const codePopupPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {popupVisible && popupCode && (
              <motion.div
                initial={{ opacity: 0, y: -24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.96 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                role="alert"
                aria-live="assertive"
                className="fixed top-3 left-1/2 -translate-x-1/2 z-[200] w-[min(360px,calc(100vw-24px))] rounded-2xl bg-[#041963] border-2 border-cyan-300/80 shadow-[0_20px_54px_rgba(2,10,42,0.92)] p-3.5 space-y-2.5 text-white"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-cyan-400/20 border border-cyan-300/40 flex items-center justify-center shrink-0">
                      <KeyRound className="w-3.5 h-3.5 text-cyan-200" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">
                        {selectedMethod} Verification Code
                      </p>
                      <p className="text-[10px] text-sky-200/85 truncate">
                        {formatPhMobileDisplay(mobileNumber)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPopupVisible(false)}
                    aria-label="Close verification code popup"
                    className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-sky-200 hover:text-white transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="rounded-xl bg-[#020E36]/90 border border-sky-300/35 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xl font-black tracking-[0.22em] text-amber-300 select-all">
                    {popupCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                      copiedCode
                        ? 'bg-emerald-500 text-white'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-2.5 py-2 flex items-start gap-2 text-[11px] text-amber-100 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    Warning: Do not share this code with anyone. Valid for 5 minutes only.
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {codePopupPortal}

      {/* Top Header */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setActiveView(AppView.WALLET)}
            className="min-h-[36px] px-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/40 inline-flex items-center gap-1 text-sky-100 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Wallet</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <Link2 className="w-4 h-4 text-sky-300 shrink-0" />
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#081a36] truncate">
              Bind E-Wallet
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveView(AppView.WALLET)}
          className="min-h-[36px] px-3 rounded-xl vauls-btn-primary text-[11px] font-bold text-white inline-flex items-center gap-1.5 shrink-0"
        >
          <WalletIcon className="w-3.5 h-3.5" />
          <span>Cashout</span>
        </button>
      </div>

      {/* Bound Accounts Status Overview */}
      <div className="vauls-hero-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-sky-200/85">
              Linked Philippine Payout Accounts
            </p>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white mt-0.5 truncate">
              Your Bound GCash &amp; PayMaya
            </h2>
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Protected Vault</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {PH_PAYOUT_METHODS.map((option) => {
            const boundNum = option.method === 'GCash' ? boundGcashNumber : boundPaymayaNumber;
            const isBound = Boolean(boundNum);
            const isEditing = selectedMethod === option.method;

            return (
              <button
                key={option.method}
                type="button"
                onClick={() => handleChooseMethod(option.method)}
                className={`rounded-xl p-3 border text-left transition-all space-y-2 ${
                  isEditing
                    ? `bg-[#031347]/85 ${option.accentBorder} ${option.accentGlow}`
                    : 'bg-[#031347]/55 border-sky-300/25 hover:border-sky-300/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <PaymentBrandLogo method={option.method} size="sm" />
                  {isBound ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Bound</span>
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-sky-200/75">Unlinked</span>
                  )}
                </div>

                {isBound ? (
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-mono-num text-xs sm:text-sm font-extrabold text-white tracking-tight truncate">
                      {formatPhMobileDisplay(boundNum)}
                    </p>
                    <p className="text-[11px] text-sky-100/80 truncate">
                      {boundHolderName || 'Account Holder'}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-sky-100/75 leading-snug">
                    Tap to link {option.method}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {hasAnyBoundWallet && (
          <div className="pt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-sky-300/20">
            <p className="text-[11px] text-sky-100/90">
              Ready to cash out? Select your bound wallet in Withdrawal.
            </p>
            <button
              type="button"
              onClick={() => setActiveView(AppView.WALLET)}
              className="min-h-[36px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <span>Go to Withdrawal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Bind E-Wallet Form */}
      <div className="vauls-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="border-b border-sky-300/20 pb-3">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
            {currentMethodBound ? `Update Bound ${selectedMethod}` : `Bind ${selectedMethod} Account`}
          </h2>
          <p className="text-[11px] sm:text-xs text-sky-100/80 mt-0.5">
            Enter your account details, tap Send Code, and verify to link your wallet.
          </p>
        </div>

        {formError && (
          <div
            ref={formErrorRef}
            role="alert"
            className="rounded-xl bg-rose-950/75 border border-rose-400/65 p-3 text-xs text-rose-100 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSaveBinding(e)} className="space-y-4">
          {/* Step 1: E-Wallet Brand Dropdown */}
          <div className="space-y-2" ref={methodMenuRef}>
            <div className="flex items-center justify-between gap-2">
              <label
                id="bind-ewallet-menu-label"
                className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-sky-100"
              >
                1. Choose E-Wallet
              </label>
              <span className="text-[11px] font-semibold text-sky-200/80">GCash · PayMaya</span>
            </div>

            <div className="relative">
              <button
                type="button"
                aria-labelledby="bind-ewallet-menu-label"
                aria-haspopup="listbox"
                aria-expanded={methodMenuOpen}
                onClick={() => setMethodMenuOpen((prev) => !prev)}
                className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                  methodMenuOpen
                    ? `${selectedMethodMeta.accentBorder} bg-[#031347]/90 ${selectedMethodMeta.accentGlow}`
                    : 'bg-[#031347]/70 border-sky-300/40 hover:border-sky-200/80'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PaymentBrandLogo method={selectedMethod} size="sm" />
                  <div className="min-w-0">
                    <p className="font-display text-sm sm:text-base font-extrabold text-white leading-tight">
                      {selectedMethod}
                    </p>
                    <p
                      className={`text-[11px] font-semibold truncate ${
                        currentMethodBound ? 'text-emerald-300' : 'text-sky-100/80'
                      }`}
                    >
                      {currentMethodBound
                        ? `Linked: ${formatPhMobileDisplay(
                            selectedMethod === 'GCash' ? boundGcashNumber : boundPaymayaNumber
                          )}`
                        : `Not bound yet · Enter your number below`}
                    </p>
                  </div>
                </div>

                <span
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                    methodMenuOpen
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-[#051F6E] border-sky-300/40 text-sky-100'
                  }`}
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      methodMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence>
                {methodMenuOpen && (
                  <motion.div
                    role="listbox"
                    aria-label="Bind E-Wallet menu"
                    initial={{ opacity: 0, y: -4, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.99 }}
                    transition={{ duration: 0.14 }}
                    className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-[#041963] border border-sky-300/50 shadow-[0_16px_40px_rgba(2,10,42,0.78)] overflow-hidden"
                  >
                    <div className="px-3.5 py-2 border-b border-sky-300/20 bg-[#052380] flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-sky-100/85">
                      <span>Select E-Wallet to Bind</span>
                      <span>Philippines</span>
                    </div>

                    <div className="divide-y divide-sky-300/15">
                      {PH_PAYOUT_METHODS.map((option) => {
                        const isSelected = selectedMethod === option.method;
                        const boundNum =
                          option.method === 'GCash' ? boundGcashNumber : boundPaymayaNumber;

                        return (
                          <button
                            key={option.method}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleChooseMethod(option.method)}
                            className={`w-full min-h-[52px] px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-2.5 ${
                              isSelected
                                ? 'bg-sky-500/25 text-white'
                                : 'hover:bg-sky-500/15 text-sky-100'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PaymentBrandLogo method={option.method} size="sm" />
                              <div className="min-w-0">
                                <p className="font-display text-sm font-extrabold text-white">
                                  {option.method}
                                </p>
                                <p
                                  className={`text-[11px] font-semibold truncate ${
                                    boundNum ? 'text-emerald-300 font-mono-num' : 'text-sky-200/80'
                                  }`}
                                >
                                  {boundNum
                                    ? `Bound · ${formatPhMobileDisplay(boundNum)}`
                                    : 'Tap to bind mobile number'}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'border-2 border-sky-300/45'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Step 2: Account Holder & Mobile Number Inputs */}
          <div
            className={`rounded-xl bg-[#031347]/65 border p-3.5 sm:p-4 space-y-3 ${
              selectedMethod === 'GCash' ? 'border-[#007DFE]/55' : 'border-[#78BE20]/55'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-sky-300/15 pb-2.5">
              <div>
                <h3 className="font-display text-sm font-extrabold text-white">
                  2. {selectedMethod} Account Information
                </h3>
                <p className="text-[11px] text-sky-100/75">
                  Exact registered name and 11-digit mobile number.
                </p>
              </div>
              <PaymentBrandLogo method={selectedMethod} size="sm" />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-sky-100/90 mb-1">
                Registered {selectedMethod} Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Juan Dela Cruz"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#020E36]/80 border border-sky-300/35 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-sky-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-sky-100/90 mb-1">
                  {selectedMethod} Mobile Number *
                </label>
                <div className="relative">
                  <Smartphone className="w-3.5 h-3.5 text-sky-300/80 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={mobileNumber}
                    onChange={(e) => {
                      setMobileNumber(e.target.value);
                      if (challengeId) resetVerificationState();
                    }}
                    placeholder="0917 123 4567"
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#020E36]/80 border border-sky-300/35 text-xs sm:text-sm font-mono-num font-bold text-white focus:outline-none focus:border-sky-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-sky-100/90 mb-1">
                  Confirm {selectedMethod} Number *
                </label>
                <div className="relative">
                  <Smartphone className="w-3.5 h-3.5 text-sky-300/80 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={confirmMobileNumber}
                    onChange={(e) => {
                      setConfirmMobileNumber(e.target.value);
                      if (challengeId) resetVerificationState();
                    }}
                    placeholder="0917 123 4567"
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#020E36]/80 border border-sky-300/35 text-xs sm:text-sm font-mono-num font-bold text-white focus:outline-none focus:border-sky-300"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Verification Code Step */}
          <div
            id="bind-wallet-verification-step"
            className="rounded-xl bg-[#042142]/85 border-2 border-emerald-300/55 p-3.5 sm:p-4 space-y-3 shadow-[0_0_20px_rgba(16,185,129,0.16)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-extrabold text-white">
                  3. Verification Code
                </h3>
                <p className="text-[11px] text-emerald-100/85">
                  Tap Send Code, copy the notification code at the top, and enter it here.
                </p>
              </div>
              {challengeId && !popupVisible && popupCode && (
                <button
                  type="button"
                  onClick={() => setPopupVisible(true)}
                  className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline shrink-0"
                >
                  Show Code
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <KeyRound className="w-3.5 h-3.5 text-cyan-300/80 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#020E36]/90 border border-sky-300/45 text-xs sm:text-sm font-mono-num font-bold tracking-[0.18em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:font-medium focus:outline-none focus:border-emerald-300"
                />
              </div>

              <button
                type="button"
                data-testid="bind-wallet-send-code"
                disabled={sendingCode || resendCooldown > 0}
                onClick={() => void handleSendCode()}
                className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shrink-0 disabled:opacity-55 transition-colors shadow"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendingCode
                    ? 'Sending...'
                    : resendCooldown > 0
                    ? `Resend (${resendCooldown}s)`
                    : challengeId
                    ? 'Resend Code'
                    : 'Send Code'}
                </span>
              </button>
            </div>

            {challengeId && (
              <p className="text-[11px] text-amber-200/95 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Code sent! Check the popup notification above. Never share this code.</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full min-h-[44px] vauls-btn-primary rounded-xl text-xs sm:text-sm font-extrabold text-white flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Link2 className="w-4 h-4" />
            <span>
              {saving
                ? `Saving ${selectedMethod} Binding...`
                : currentMethodBound
                ? `Submit & Update ${selectedMethod}`
                : `Submit & Bind ${selectedMethod}`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
