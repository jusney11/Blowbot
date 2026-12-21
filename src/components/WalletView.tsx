import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  Info,
  Link2,
  Send,
  ShieldCheck,
  Wallet as WalletIcon,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useVauls } from '../context/VaulsContext';
import {
  computeWithdrawalPayoutSchedule,
  formatDateTime,
  formatPhp,
  formatPhpWhole,
  parseUserFriendlyError,
} from '../lib/format';
import {
  confirmValidatedWithdrawalRequest,
  fetchWithdrawalPayoutDetails,
  type ServerValidatedWithdrawalQuote,
  validateWithdrawalOnServer,
  type WithdrawalValidationPayload,
} from '../services/vaulsService';
import {
  ALLOWED_WITHDRAWAL_AMOUNTS_CENTS,
  type ActiveWithdrawalMethod,
  type AllowedWithdrawalAmountCents,
  AppView,
  type WithdrawalPayoutDetailsDoc,
  type WithdrawalRequestDoc,
  type WithdrawalStatus,
} from '../types/vauls';
import { PaymentBrandLogo, PH_PAYOUT_METHODS } from './PaymentBrandLogos';

const WITHDRAWAL_TIER_OPTIONS: readonly {
  amountCents: AllowedWithdrawalAmountCents;
  label: string;
  tag: string;
}[] = [
  { amountCents: 50000, label: '₱500', tag: 'Minimum' },
  { amountCents: 100000, label: '₱1,000', tag: 'Max Cashout' },
] as const;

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

function getWithdrawalStatusPresentation(status: WithdrawalStatus) {
  switch (status) {
    case 'paid':
      return {
        label: 'Paid',
        pillCls: 'bg-emerald-100 border-emerald-300 text-emerald-800',
        Icon: CheckCircle2,
      };
    case 'approved':
      return {
        label: 'Approved',
        pillCls: 'bg-sky-100 border-sky-300 text-sky-800',
        Icon: CheckCircle2,
      };
    case 'processing':
    case 'pending':
    default:
      return {
        label: 'Processing',
        pillCls: 'bg-amber-100 border-amber-300 text-amber-800',
        Icon: Clock,
      };
    case 'rejected':
      return {
        label: 'Rejected',
        pillCls: 'bg-rose-100 border-rose-300 text-rose-800',
        Icon: XCircle,
      };
  }
}

export function WalletView() {
  const {
    firebaseUser,
    userDoc,
    walletDoc,
    payoutProfileDoc,
    withdrawalSettings,
    withdrawals,
    setActiveView,
    pushToast,
  } = useVauls();

  const withdrawFormRef = useRef<HTMLDivElement | null>(null);
  const amountMenuRef = useRef<HTMLDivElement | null>(null);
  const walletMenuRef = useRef<HTMLDivElement | null>(null);

  const availableCents = walletDoc?.availableBalanceCents ?? 0;
  const totalEarningsCents = walletDoc?.totalEarningsCents ?? 0;
  const pendingEarningsCents = walletDoc?.pendingEarningsCents ?? 0;
  const totalWithdrawnCents = walletDoc?.totalWithdrawnCents ?? 0;
  const minWithdrawalCents = ALLOWED_WITHDRAWAL_AMOUNTS_CENTS[0]; // ₱500.00 (50000 centavos)

  const enabledMethodSet = useMemo(() => {
    const enabled = new Set<ActiveWithdrawalMethod>();
    if (withdrawalSettings.gcashEnabled !== false) enabled.add('GCash');
    if (withdrawalSettings.paymayaEnabled !== false) enabled.add('PayMaya');
    if (enabled.size === 0) enabled.add('GCash');
    return enabled;
  }, [withdrawalSettings.gcashEnabled, withdrawalSettings.paymayaEnabled]);

  const boundGcashNumber = normalizeLocalPhNumber(payoutProfileDoc?.gcashNumber || '');
  const boundPaymayaNumber = normalizeLocalPhNumber(payoutProfileDoc?.paymayaNumber || '');
  const boundAccountHolderName = (payoutProfileDoc?.fullLegalName || userDoc?.fullName || '').trim();
  const hasAnyBoundWallet = Boolean(boundGcashNumber || boundPaymayaNumber);

  // Fixed menu-selection-only amount state (ONLY ₱500 or ₱1,000)
  const [selectedAmountCents, setSelectedAmountCents] =
    useState<AllowedWithdrawalAmountCents>(50000);
  const [amountMenuOpen, setAmountMenuOpen] = useState(false);

  // Bound e-wallet dropdown selection state (binding happens ONLY in the separate Bind E-Wallet menu)
  const [selectedMethod, setSelectedMethod] = useState<ActiveWithdrawalMethod>(() => {
    if (boundGcashNumber) return 'GCash';
    if (boundPaymayaNumber) return 'PayMaya';
    return 'GCash';
  });
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);

  // Validation & Confirmation Modal
  const [formError, setFormError] = useState('');
  const [validatingQuote, setValidatingQuote] = useState(false);
  const [validatedQuote, setValidatedQuote] = useState<ServerValidatedWithdrawalQuote | null>(null);
  const [validatedPayload, setValidatedPayload] = useState<WithdrawalValidationPayload | null>(null);
  const [submittingConfirm, setSubmittingConfirm] = useState(false);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<{
    withdrawalId: string;
    amountCents: number;
    method: string;
  } | null>(null);

  // Transaction Details Modal
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<WithdrawalRequestDoc | null>(null);
  const [selectedHistoryDetails, setSelectedHistoryDetails] =
    useState<WithdrawalPayoutDetailsDoc | null>(null);
  const [loadingHistoryDetails, setLoadingHistoryDetails] = useState(false);

  // Close withdrawal amount dropdown menu on outside click or Escape key
  useEffect(() => {
    if (!amountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (amountMenuRef.current && !amountMenuRef.current.contains(event.target as Node)) {
        setAmountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAmountMenuOpen(false);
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
  }, [amountMenuOpen]);

  // Close bound e-wallet dropdown menu on outside click or Escape key
  useEffect(() => {
    if (!walletMenuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (walletMenuRef.current && !walletMenuRef.current.contains(event.target as Node)) {
        setWalletMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setWalletMenuOpen(false);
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
  }, [walletMenuOpen]);

  // Auto-select an enabled & bound method when profile data hydrates
  useEffect(() => {
    const selectedBoundNum = selectedMethod === 'GCash' ? boundGcashNumber : boundPaymayaNumber;
    if (!enabledMethodSet.has(selectedMethod) || !selectedBoundNum) {
      if (boundGcashNumber && enabledMethodSet.has('GCash')) {
        setSelectedMethod('GCash');
      } else if (boundPaymayaNumber && enabledMethodSet.has('PayMaya')) {
        setSelectedMethod('PayMaya');
      } else {
        const firstActive = PH_PAYOUT_METHODS.find((m) => enabledMethodSet.has(m.method));
        if (firstActive) {
          setSelectedMethod(firstActive.method);
        }
      }
    }
  }, [boundGcashNumber, boundPaymayaNumber, enabledMethodSet, selectedMethod]);

  const selectedBoundNumber = selectedMethod === 'GCash' ? boundGcashNumber : boundPaymayaNumber;
  const selectedMethodMeta =
    PH_PAYOUT_METHODS.find((m) => m.method === selectedMethod) ?? PH_PAYOUT_METHODS[0];

  const handleSelectBoundMethod = (method: ActiveWithdrawalMethod) => {
    if (!enabledMethodSet.has(method)) {
      pushToast(
        'info',
        `${method} Temporarily Unavailable`,
        'Please select the other active Philippine e-wallet method.'
      );
      return;
    }
    const boundNum = method === 'GCash' ? boundGcashNumber : boundPaymayaNumber;
    if (!boundNum) {
      setWalletMenuOpen(false);
      setActiveView(AppView.BIND_WALLET);
      return;
    }
    setSelectedMethod(method);
    setWalletMenuOpen(false);
    setFormError('');
  };

  const scrollToWithdrawalForm = () => {
    setFormError('');
    withdrawFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleContinueToConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!firebaseUser || !userDoc) return;

    if (!ALLOWED_WITHDRAWAL_AMOUNTS_CENTS.includes(selectedAmountCents)) {
      setFormError('Please select a valid withdrawal amount: ₱500 or ₱1,000 only.');
      return;
    }

    if (selectedAmountCents > availableCents) {
      setFormError(
        `Insufficient balance for ${formatPhpWhole(selectedAmountCents)}. Your Available Balance is ${formatPhp(
          availableCents
        )}.`
      );
      return;
    }

    if (!selectedBoundNumber) {
      setFormError(
        `No bound ${selectedMethod} account found. Please bind your GCash or PayMaya wallet first in the Bind E-Wallet menu.`
      );
      return;
    }

    const cleanName = boundAccountHolderName.trim();
    if (cleanName.length < 3) {
      setFormError(
        `Please update your registered ${selectedMethod} Account Name in the Bind E-Wallet menu first.`
      );
      return;
    }

    const payload: WithdrawalValidationPayload = {
      method: selectedMethod,
      amountCents: selectedAmountCents,
      accountHolderName: cleanName,
      countryOfResidence: 'Philippines',
      phoneNumber: selectedBoundNumber,
      confirmPhoneNumber: selectedBoundNumber,
      payoutEmail: '',
      confirmPayoutEmail: '',
      wiseCurrency: 'PHP',
      wiseRecipientType: '',
      wiseAccountReference: '',
      bankName: selectedMethod,
      bankAccountNumber: selectedBoundNumber,
      confirmBankAccountNumber: selectedBoundNumber,
      bankAccountType: 'E-Wallet',
      bankCountry: 'Philippines',
      bankCurrency: 'PHP',
      swiftBic: '',
      iban: '',
      routingNumber: '',
      bankBranchName: '',
      bankAddress: '',
      residentialAddress: '',
      city: '',
      stateProvince: '',
      postalCode: '',
    };

    setValidatingQuote(true);
    try {
      const quote = await validateWithdrawalOnServer(payload);
      setValidatedPayload(payload);
      setValidatedQuote(quote);
    } catch (err) {
      setFormError(parseUserFriendlyError(err));
    } finally {
      setValidatingQuote(false);
    }
  };

  const handleConfirmWithdrawal = async () => {
    if (!firebaseUser || !userDoc || !validatedQuote || !validatedPayload) return;
    setSubmittingConfirm(true);
    setFormError('');
    try {
      const withdrawalId = await confirmValidatedWithdrawalRequest({
        uid: firebaseUser.uid,
        username: userDoc.username,
        quote: validatedQuote,
        form: validatedPayload,
      });
      const submittedAmount = validatedQuote.amountCents;
      const submittedMethod = validatedQuote.method;
      setValidatedQuote(null);
      setValidatedPayload(null);
      setSubmittedConfirmation({
        withdrawalId,
        amountCents: submittedAmount,
        method: submittedMethod,
      });
      pushToast(
        'success',
        'Withdrawal Submitted!',
        `${formatPhp(submittedAmount)} via ${submittedMethod} is now Processing.`
      );
    } catch (err) {
      setFormError(parseUserFriendlyError(err));
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const handleOpenTransactionDetails = async (wd: WithdrawalRequestDoc) => {
    setSelectedHistoryItem(wd);
    setSelectedHistoryDetails(null);
    setLoadingHistoryDetails(true);
    try {
      const details = await fetchWithdrawalPayoutDetails(wd.withdrawalId);
      setSelectedHistoryDetails(details);
    } catch {
      setSelectedHistoryDetails(null);
    } finally {
      setLoadingHistoryDetails(false);
    }
  };

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-4 pb-8 sm:mx-0 sm:mt-0 sm:px-5 sm:pt-5 sm:pb-8 sm:rounded-[24px] relative overflow-hidden">
      <div className="max-w-xl mx-auto space-y-4 relative z-10">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView(AppView.HOME)}
              className="min-h-[36px] px-3 rounded-full bg-gradient-to-b from-white via-[#f8fafc] to-[#e2eef5] border border-white shadow-[0_4px_12px_rgba(6,78,59,0.12)] inline-flex items-center gap-1 text-[#081a36] transition lg:hidden shrink-0 cursor-pointer"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#047a3b]" />
              <span className="text-[11px] font-extrabold">Home</span>
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              <WalletIcon className="w-5 h-5 text-[#047a3b] shrink-0" />
              <h1 className="font-display text-lg sm:text-xl font-black text-[#081a36] truncate">
                Wallet &amp; Cashout
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveView(AppView.BIND_WALLET)}
            className="min-h-[36px] px-3.5 rounded-full bg-gradient-to-b from-[#16a34a] via-[#047a3b] to-[#02552a] border border-[#86efac]/85 shadow-[0_6px_14px_rgba(4,120,87,0.3)] text-[11px] font-black text-white inline-flex items-center gap-1.5 shrink-0 transition active:scale-95 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[#bef264]" />
            <span>Bind E-Wallet</span>
          </button>
        </div>

        {/* Main Balance Hero Card (Medium Proportions) */}
        <div className="vauls-me-user-card rounded-[20px] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-sky-200/90 font-bold">
                Available Balance (PHP)
              </p>
              <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5 truncate">
                {formatPhp(availableCents)}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-sky-500/25 border border-cyan-300/50 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(56,189,248,0.24)]">
              <WalletIcon className="w-5 h-5 text-amber-300" />
            </div>
          </div>

          {/* 3 Secondary Ledger Balances */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-sky-300/25">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] text-sky-200/80 font-semibold truncate">
                Total Earnings
              </p>
              <p className="font-mono-num text-xs sm:text-sm font-extrabold text-white mt-0.5 truncate">
                {formatPhp(totalEarningsCents)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] text-sky-200/80 font-semibold truncate">
                Pending Review
              </p>
              <p className="font-mono-num text-xs sm:text-sm font-extrabold text-amber-300 mt-0.5 truncate">
                {formatPhp(pendingEarningsCents)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] text-sky-200/80 font-semibold truncate">
                Total Withdrawn
              </p>
              <p className="font-mono-num text-xs sm:text-sm font-extrabold text-emerald-300 mt-0.5 truncate">
                {formatPhp(totalWithdrawnCents)}
              </p>
            </div>
          </div>

          {/* Cashout Tiers & Processing Callout */}
          <div className="rounded-xl bg-[#031347]/70 border border-sky-300/25 p-3 flex items-center justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-sky-100/95 font-semibold">
                <Info className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="truncate">GCash &amp; PayMaya Cashout</span>
              </div>
            </div>
            <p className="font-mono-num text-sm font-extrabold text-amber-300 shrink-0">
              ₱500 · ₱1,000
            </p>
          </div>

          <button
            type="button"
            onClick={scrollToWithdrawalForm}
            className="w-full min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors vauls-me-primary-pill border border-sky-300/40 text-white"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Withdraw to GCash / PayMaya</span>
          </button>
        </div>

        {/* Cashout Request Card */}
        <div ref={withdrawFormRef}>
          <div className="vauls-me-section-tab inline-flex items-center px-3 py-1 rounded-t-lg">
            <span className="text-[10px] font-black italic tracking-wider text-white uppercase">
              CASHOUT REQUEST
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[18px] rounded-b-[18px] p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-2.5 border-b border-blue-200/80 pb-3">
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-black text-[#08246E]">
                  Request PHP Cashout
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 leading-snug">
                  Pick ₱500 or ₱1,000 and choose your bound GCash or PayMaya wallet.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 shrink-0 pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified</span>
              </div>
            </div>

            {formError && !validatedQuote && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleContinueToConfirmation(e)} className="space-y-4">
              {/* Step 1: Withdrawal Amount Selector */}
              <div className="space-y-2" ref={amountMenuRef}>
                <div className="flex items-center justify-between gap-2">
                  <label
                    id="withdrawal-amount-menu-label"
                    className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#08246E]"
                  >
                    1. Select Amount (PHP)
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Min ₱500 · Max ₱1,000
                  </span>
                </div>

                {(() => {
                  const selectedTier =
                    WITHDRAWAL_TIER_OPTIONS.find((t) => t.amountCents === selectedAmountCents) ??
                    WITHDRAWAL_TIER_OPTIONS[0];
                  const selectedCanAfford = availableCents >= selectedTier.amountCents;
                  const selectedShortfall = Math.max(0, selectedTier.amountCents - availableCents);

                  return (
                    <div className="relative">
                      <button
                        type="button"
                        aria-labelledby="withdrawal-amount-menu-label"
                        aria-haspopup="listbox"
                        aria-expanded={amountMenuOpen}
                        onClick={() => {
                          setWalletMenuOpen(false);
                          setAmountMenuOpen((prev) => !prev);
                        }}
                        className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                          amountMenuOpen
                            ? 'bg-white border-[#1D4ED8] shadow-[0_6px_18px_rgba(29,78,216,0.14)]'
                            : 'bg-[#F0F7FF] border-blue-200 hover:border-[#1D4ED8]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono-num text-lg sm:text-xl font-black text-[#08246E] tracking-tight leading-none">
                              {formatPhp(selectedTier.amountCents)}
                            </span>
                            <span className="text-[11px] font-bold text-amber-700">
                              {selectedTier.tag}
                            </span>
                          </div>
                          <p
                            className={`text-[11px] font-semibold mt-0.5 ${
                              selectedCanAfford ? 'text-emerald-700' : 'text-slate-600'
                            }`}
                          >
                            {selectedCanAfford
                              ? 'Sufficient balance · Ready to withdraw'
                              : `Need ${formatPhp(selectedShortfall)} more to unlock`}
                          </p>
                        </div>

                        <span
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            amountMenuOpen
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                              : 'bg-white border-blue-200 text-[#1D4ED8]'
                          }`}
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-150 ${
                              amountMenuOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </span>
                      </button>

                      <AnimatePresence>
                        {amountMenuOpen && (
                          <motion.div
                            role="listbox"
                            aria-label="Withdrawal amount menu"
                            initial={{ opacity: 0, y: -4, scale: 0.99 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -4, scale: 0.99 }}
                            transition={{ duration: 0.14 }}
                            className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-white border border-blue-200 shadow-[0_14px_32px_rgba(8,36,110,0.2)] overflow-hidden"
                          >
                            <div className="px-3.5 py-2 border-b border-blue-100 bg-blue-50 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#08246E]">
                              <span>Cashout Amount</span>
                              <span>Fixed PHP Tiers</span>
                            </div>

                            <div className="divide-y divide-blue-100">
                              {WITHDRAWAL_TIER_OPTIONS.map((tier) => {
                                const isSelected = selectedAmountCents === tier.amountCents;
                                const canAfford = availableCents >= tier.amountCents;
                                const shortfall = Math.max(0, tier.amountCents - availableCents);

                                return (
                                  <button
                                    key={tier.amountCents}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      setSelectedAmountCents(tier.amountCents);
                                      setFormError('');
                                      setAmountMenuOpen(false);
                                    }}
                                    className={`w-full min-h-[48px] px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-2.5 ${
                                      isSelected
                                        ? 'bg-blue-50 text-[#08246E]'
                                        : 'hover:bg-blue-50/60 text-[#08246E]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-baseline gap-2">
                                        <span className="font-mono-num text-base font-black text-[#08246E]">
                                          {formatPhp(tier.amountCents)}
                                        </span>
                                        <span
                                          className={`text-[11px] font-bold ${
                                            isSelected ? 'text-amber-700' : 'text-slate-600'
                                          }`}
                                        >
                                          {tier.tag}
                                        </span>
                                      </div>
                                      <p
                                        className={`text-[11px] font-semibold ${
                                          canAfford ? 'text-emerald-700' : 'text-slate-500'
                                        }`}
                                      >
                                        {canAfford
                                          ? 'Eligible now'
                                          : `Need ${formatPhp(shortfall)} more`}
                                      </p>
                                    </div>

                                    <span
                                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                        isSelected
                                          ? 'bg-[#1D4ED8] text-white'
                                          : 'border-2 border-blue-200'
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
                  );
                })()}

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-0.5">
                  <span>
                    Fee:{' '}
                    <strong className="font-mono-num text-[#08246E]">
                      {formatPhp(withdrawalSettings.processingFeeCents || 0)}
                    </strong>
                  </span>
                  <span>
                    Payout:{' '}
                    <strong className="text-emerald-700">Processing</strong>
                  </span>
                  <span>
                    Selected:{' '}
                    <strong className="font-mono-num text-amber-700">
                      {formatPhp(selectedAmountCents)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Step 2: Bound E-Wallet Selector */}
              <div className="space-y-2" ref={walletMenuRef}>
                <div className="flex items-center justify-between gap-2">
                  <label
                    id="bound-wallet-menu-label"
                    className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#08246E]"
                  >
                    2. Select Bound E-Wallet
                  </label>
                  <button
                    type="button"
                    onClick={() => setActiveView(AppView.BIND_WALLET)}
                    className="text-[11px] font-bold text-[#1D4ED8] hover:text-blue-800 inline-flex items-center gap-1 transition-colors"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Manage Wallet</span>
                  </button>
                </div>

                {!hasAnyBoundWallet ? (
                  <div className="rounded-xl bg-[#F0F7FF] border border-blue-200 p-4 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <PaymentBrandLogo method="GCash" size="sm" />
                      <PaymentBrandLogo method="PayMaya" size="sm" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-display text-sm font-black text-[#08246E]">
                        No E-Wallet Bound Yet
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Bind your GCash or PayMaya number first before requesting a withdrawal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView(AppView.BIND_WALLET)}
                      className="w-full min-h-[40px] rounded-xl vauls-me-primary-pill text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Open Bind E-Wallet</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <button
                      type="button"
                      aria-labelledby="bound-wallet-menu-label"
                      aria-haspopup="listbox"
                      aria-expanded={walletMenuOpen}
                      onClick={() => {
                        setAmountMenuOpen(false);
                        setWalletMenuOpen((prev) => !prev);
                      }}
                      className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                        walletMenuOpen
                          ? `${selectedMethodMeta.accentBorder} bg-white shadow-[0_6px_18px_rgba(29,78,216,0.14)]`
                          : 'bg-[#F0F7FF] border-blue-200 hover:border-[#1D4ED8]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PaymentBrandLogo method={selectedMethod} size="sm" />
                        <div className="min-w-0">
                          <p className="font-mono-num text-sm sm:text-base font-black text-[#08246E] leading-tight truncate">
                            {selectedBoundNumber
                              ? formatPhMobileDisplay(selectedBoundNumber)
                              : `${selectedMethod} not bound`}
                          </p>
                          <p className="text-[11px] text-slate-600 font-semibold truncate">
                            {boundAccountHolderName || 'Account Holder'} · {selectedMethod}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          walletMenuOpen
                            ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                            : 'bg-white border-blue-200 text-[#1D4ED8]'
                        }`}
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-150 ${
                            walletMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>

                    <AnimatePresence>
                      {walletMenuOpen && (
                        <motion.div
                          role="listbox"
                          aria-label="Bound e-wallet menu"
                          initial={{ opacity: 0, y: -4, scale: 0.99 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.99 }}
                          transition={{ duration: 0.14 }}
                          className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-white border border-blue-200 shadow-[0_14px_32px_rgba(8,36,110,0.2)] overflow-hidden"
                        >
                          <div className="px-3.5 py-2 border-b border-blue-100 bg-blue-50 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#08246E]">
                            <span>Bound E-Wallets</span>
                            <span>GCash · PayMaya</span>
                          </div>

                          <div className="divide-y divide-blue-100">
                            {PH_PAYOUT_METHODS.map((option) => {
                              const boundNum =
                                option.method === 'GCash' ? boundGcashNumber : boundPaymayaNumber;
                              const isBound = Boolean(boundNum);
                              const isEnabled = enabledMethodSet.has(option.method);
                              const isSelected = selectedMethod === option.method && isBound;

                              return (
                                <button
                                  key={option.method}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  disabled={!isEnabled}
                                  onClick={() => handleSelectBoundMethod(option.method)}
                                  className={`w-full min-h-[52px] px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-2.5 ${
                                    !isEnabled
                                      ? 'opacity-45 cursor-not-allowed'
                                      : isSelected
                                      ? 'bg-blue-50 text-[#08246E]'
                                      : 'hover:bg-blue-50/60 text-[#08246E]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <PaymentBrandLogo method={option.method} size="sm" />
                                    <div className="min-w-0">
                                      <p className="font-display text-sm font-black text-[#08246E]">
                                        {option.method}
                                      </p>
                                      {isBound ? (
                                        <p className="text-[11px] font-mono-num font-semibold text-emerald-700 truncate">
                                          {formatPhMobileDisplay(boundNum)} · {boundAccountHolderName}
                                        </p>
                                      ) : (
                                        <p className="text-[11px] font-semibold text-amber-700">
                                          Not bound · Tap to bind
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {isBound ? (
                                    <span
                                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                        isSelected
                                          ? 'bg-[#1D4ED8] text-white'
                                          : 'border-2 border-blue-200'
                                      }`}
                                    >
                                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                    </span>
                                  ) : (
                                    <ArrowRight className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={validatingQuote || !selectedBoundNumber}
                className="w-full min-h-[44px] vauls-me-primary-pill rounded-xl text-xs sm:text-sm font-extrabold text-white flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>
                  {validatingQuote
                    ? 'Validating Cashout Details...'
                    : !selectedBoundNumber
                    ? 'Bind E-Wallet First to Withdraw'
                    : `Withdraw ${formatPhpWhole(selectedAmountCents)} via ${selectedMethod}`}
                </span>
              </button>
            </form>
          </div>
        </div>

        {/* Withdrawal History & Status */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-3 py-1 rounded-t-lg">
            <span className="text-[10px] font-black italic tracking-wider text-white uppercase">
              WITHDRAWAL HISTORY
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[18px] rounded-b-[18px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-base font-black text-[#08246E]">
                  Withdrawal History &amp; Status
                </h2>
                <p className="text-[11px] text-slate-600">
                  Tap any record to inspect payout details
                </p>
              </div>
              <span className="font-mono-num text-[11px] font-extrabold text-[#1D4ED8] shrink-0">
                {withdrawals.length} {withdrawals.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {withdrawals.length === 0 ? (
              <div className="py-7 text-center space-y-2">
                <Clock className="w-7 h-7 text-[#1D4ED8]/70 mx-auto" />
                <p className="text-xs sm:text-sm font-extrabold text-[#08246E]">
                  No withdrawals submitted yet
                </p>
                <p className="text-[11px] text-slate-600 max-w-xs mx-auto leading-relaxed">
                  Reach {formatPhp(minWithdrawalCents)}, bind your GCash or PayMaya wallet, and cash
                  out ₱500 or ₱1,000 above.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {withdrawals.map((wd) => {
                  const { label, pillCls, Icon } = getWithdrawalStatusPresentation(wd.status);
                  const payoutSchedule = computeWithdrawalPayoutSchedule(
                    wd.createdAt,
                    wd.payoutDateLabel,
                    wd.payoutTimeWindowLabel
                  );
                  const isInProgress = wd.status === 'processing' || wd.status === 'pending';

                  return (
                    <div
                      key={wd.withdrawalId}
                      className="rounded-xl bg-white/90 border border-blue-200 p-3.5 space-y-2.5 shadow-sm"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                          <PaymentBrandLogo
                            method={wd.method}
                            bankName={wd.bankName || wd.method}
                            size="sm"
                            showWordmark
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-num text-base font-black text-[#08246E]">
                                {formatPhp(wd.amountCents)}
                              </span>
                              <span className="text-[11px] font-mono-num text-slate-600 truncate">
                                {wd.accountNumber}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 truncate">
                              {wd.accountName} ·{' '}
                              <span className="font-mono-num">{formatDateTime(wd.createdAt)}</span>
                            </p>
                            <p className="text-[10px] text-[#1D4ED8] font-code truncate">
                              Ref: {wd.withdrawalId}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${pillCls}`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{label}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleOpenTransactionDetails(wd)}
                            className="min-h-[34px] px-3 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold text-[#08246E] inline-flex items-center gap-1 transition-colors"
                          >
                            <Eye className="w-3 h-3 text-[#1D4ED8]" />
                            <span>More</span>
                          </button>
                        </div>
                      </div>

                      {isInProgress && (
                        <div className="rounded-lg bg-[#F0F7FF] border border-blue-200 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                          <div className="space-y-0.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Estimated Payout Window
                            </p>
                            <p className="text-xs font-extrabold text-[#08246E]">
                              {payoutSchedule.dateRangeLabel}
                            </p>
                            <p className="text-[11px] font-mono-num text-emerald-700 font-semibold">
                              {payoutSchedule.timeWindowLabel}
                            </p>
                          </div>
                          {typeof wd.netAmountCents === 'number' && (
                            <div className="sm:text-right">
                              <p className="text-[10px] text-slate-500">Net Payout</p>
                              <p className="font-mono-num text-xs font-black text-amber-700">
                                {formatPhp(wd.netAmountCents)}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {wd.adminNote && (
                        <p className="text-[11px] text-slate-700 pt-1 border-t border-blue-100">
                          Note: {wd.adminNote}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Server-Validated Withdrawal Confirmation Modal */}
        {validatedQuote && validatedPayload && (
          <div className="fixed inset-0 z-50 bg-[#04123D]/84 gb-smooth-fade vauls-gpu-layer flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-sm max-h-[90vh] overflow-y-auto vauls-me-glass-card rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-blue-200/80 pb-3">
                <div>
                  <h3 className="font-display text-base font-black text-[#08246E]">
                    Confirm PHP Cashout
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Review your {validatedQuote.method} payout summary
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submittingConfirm}
                  onClick={() => setValidatedQuote(null)}
                  className="min-h-[36px] min-w-[36px] -mr-1 rounded-lg flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="rounded-xl bg-[#F0F7FF] border border-blue-200 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-200/70">
                  <span className="text-slate-600">Payout Method</span>
                  <PaymentBrandLogo method={validatedQuote.method} size="sm" />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Account Name</span>
                  <span className="font-bold text-[#08246E] text-right">
                    {validatedPayload.accountHolderName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Mobile Number</span>
                  <span className="font-mono-num font-bold text-[#08246E] text-right">
                    {validatedQuote.maskedDestination}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Cashout Amount</span>
                  <span className="font-mono-num font-bold text-[#08246E]">
                    {formatPhp(validatedQuote.amountCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Processing Fee</span>
                  <span className="font-mono-num font-semibold text-slate-700">
                    {formatPhp(validatedQuote.feeCents)}
                  </span>
                </div>

                <div className="pt-2 border-t border-blue-200/70 flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#08246E]">Net Payout (PHP)</span>
                  <span className="font-mono-num text-lg font-black text-amber-700">
                    {formatPhp(validatedQuote.netAmountCents)}
                  </span>
                </div>

                <div className="pt-2 border-t border-blue-200/70 flex items-start justify-between gap-2 text-[11px]">
                  <span className="text-slate-600">Processing Time</span>
                  <div className="text-right">
                    <p className="font-bold text-[#08246E]">
                      {
                        computeWithdrawalPayoutSchedule(
                          Date.now(),
                          validatedQuote.payoutDateLabel,
                          validatedQuote.payoutTimeWindowLabel
                        ).dateRangeLabel
                      }
                    </p>
                    <p className="font-mono-num font-semibold text-emerald-700">
                      {
                        computeWithdrawalPayoutSchedule(
                          Date.now(),
                          validatedQuote.payoutDateLabel,
                          validatedQuote.payoutTimeWindowLabel
                        ).timeWindowLabel
                      }
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                Confirming places{' '}
                <strong className="font-mono-num text-[#08246E]">
                  {formatPhp(validatedQuote.amountCents)}
                </strong>{' '}
                into <strong className="text-amber-700">Processing</strong> status for
                your bound {validatedQuote.method} wallet.
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <button
                  type="button"
                  disabled={submittingConfirm}
                  onClick={() => setValidatedQuote(null)}
                  className="min-h-[42px] rounded-xl bg-white border border-blue-200 text-xs sm:text-sm font-bold text-[#08246E] hover:bg-blue-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingConfirm}
                  onClick={() => void handleConfirmWithdrawal()}
                  className="min-h-[42px] vauls-me-primary-pill rounded-xl text-xs sm:text-sm font-extrabold text-white"
                >
                  {submittingConfirm ? 'Submitting...' : 'Confirm Cashout'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Withdrawal Transaction Details Modal */}
        {selectedHistoryItem && (
          <div className="fixed inset-0 z-50 bg-[#04123D]/84 gb-smooth-fade vauls-gpu-layer flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-sm max-h-[90vh] overflow-y-auto vauls-me-glass-card rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-blue-200/80 pb-3">
                <div>
                  <h3 className="font-display text-base font-black text-[#08246E]">
                    Cashout Receipt Details
                  </h3>
                  <p className="text-[11px] font-code text-[#1D4ED8]">
                    {selectedHistoryItem.withdrawalId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHistoryItem(null);
                    setSelectedHistoryDetails(null);
                  }}
                  className="min-h-[36px] min-w-[36px] -mr-1 rounded-lg flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-[#F0F7FF] border border-blue-200 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-200/70">
                  <span className="text-slate-600">Payout Method</span>
                  <PaymentBrandLogo
                    method={selectedHistoryItem.method}
                    bankName={selectedHistoryItem.bankName || selectedHistoryItem.method}
                    size="sm"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Status</span>
                  <span className="font-extrabold uppercase text-amber-700">
                    {getWithdrawalStatusPresentation(selectedHistoryItem.status).label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Submitted</span>
                  <span className="font-mono-num text-[#08246E]">
                    {formatDateTime(selectedHistoryItem.createdAt)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2 py-1.5 border-y border-blue-200/70">
                  <span className="text-slate-600">Processing Time</span>
                  <div className="text-right">
                    <p className="font-extrabold text-[#08246E]">
                      {
                        computeWithdrawalPayoutSchedule(
                          selectedHistoryItem.createdAt,
                          selectedHistoryItem.payoutDateLabel ||
                            selectedHistoryDetails?.payoutDateLabel,
                          selectedHistoryItem.payoutTimeWindowLabel ||
                            selectedHistoryDetails?.payoutTimeWindowLabel
                        ).dateRangeLabel
                      }
                    </p>
                    <p className="text-[11px] font-mono-num font-semibold text-emerald-700">
                      {
                        computeWithdrawalPayoutSchedule(
                          selectedHistoryItem.createdAt,
                          selectedHistoryItem.payoutDateLabel ||
                            selectedHistoryDetails?.payoutDateLabel,
                          selectedHistoryItem.payoutTimeWindowLabel ||
                            selectedHistoryDetails?.payoutTimeWindowLabel
                        ).timeWindowLabel
                      }
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Account Holder</span>
                  <span className="font-bold text-[#08246E]">{selectedHistoryItem.accountName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Destination</span>
                  <span className="font-mono-num text-[#08246E]">
                    {selectedHistoryItem.accountNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Cashout Amount</span>
                  <span className="font-mono-num font-bold text-[#08246E]">
                    {formatPhp(selectedHistoryItem.amountCents)}
                  </span>
                </div>
                {typeof selectedHistoryItem.feeCents === 'number' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Processing Fee</span>
                    <span className="font-mono-num text-slate-700">
                      {formatPhp(selectedHistoryItem.feeCents)}
                    </span>
                  </div>
                )}
                {typeof selectedHistoryItem.netAmountCents === 'number' && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-200/70">
                    <span className="font-extrabold text-[#08246E]">Net Payout (PHP)</span>
                    <span className="font-mono-num font-black text-amber-700">
                      {formatPhp(selectedHistoryItem.netAmountCents)}
                    </span>
                  </div>
                )}
                {selectedHistoryItem.adminNote && (
                  <div className="pt-2 border-t border-blue-200/70">
                    <p className="text-slate-600 text-[11px]">Administrator Note</p>
                    <p className="text-[#08246E] text-xs mt-0.5">{selectedHistoryItem.adminNote}</p>
                  </div>
                )}
              </div>

              {loadingHistoryDetails ? (
                <p className="text-[11px] text-center text-slate-600">
                  Loading encrypted recipient details...
                </p>
              ) : selectedHistoryDetails ? (
                <div className="rounded-xl bg-[#F0F7FF] border border-blue-200 p-3 space-y-1 text-xs text-slate-700">
                  <p className="font-bold text-[#08246E]">Submitted Recipient Details</p>
                  <p>
                    Account Name:{' '}
                    <strong className="text-[#08246E]">{selectedHistoryDetails.accountHolderName}</strong>
                  </p>
                  {selectedHistoryDetails.phoneNumber && (
                    <p className="font-mono-num">
                      Mobile Number:{' '}
                      <strong className="text-[#08246E]">{selectedHistoryDetails.phoneNumber}</strong>
                    </p>
                  )}
                  {selectedHistoryDetails.payoutEmail && (
                    <p>Email: {selectedHistoryDetails.payoutEmail}</p>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* Withdrawal Submitted Confirmation Modal */}
        <AnimatePresence>
          {submittedConfirmation && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#04123D]/84 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Withdrawal Submitted"
            >
              <motion.div
                initial={{ scale: 0.92, opacity: 0, y: 10 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="w-full max-w-xs vauls-me-glass-card rounded-2xl p-5 text-center space-y-3.5 border-emerald-300"
              >
                <div className="w-12 h-12 rounded-full bg-emerald-100 border-2 border-emerald-400 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-black text-[#08246E]">
                    Cashout Request Submitted!
                  </h3>
                  <p className="font-mono-num text-xl font-black text-amber-700">
                    {formatPhp(submittedConfirmation.amountCents)}
                  </p>
                  <p className="text-xs text-slate-600">
                    Queued via <strong className="text-[#08246E]">{submittedConfirmation.method}</strong>.
                  </p>
                  <p className="text-[10px] font-code text-[#1D4ED8] pt-0.5">
                    Ref: {submittedConfirmation.withdrawalId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmittedConfirmation(null)}
                  className="w-full min-h-[42px] vauls-me-primary-pill rounded-xl text-xs sm:text-sm font-extrabold text-white"
                >
                  Done
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
