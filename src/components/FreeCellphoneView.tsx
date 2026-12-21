import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Gift,
  HelpCircle,
  Loader2,
  PackageCheck,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  Star,
  Timer,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  formatDateTime,
  formatPhpWhole,
  formatPointsFromBasis,
  parseUserFriendlyError,
} from '../lib/format';
import {
  getWheelSoundMuted,
  playBonusCelebrationChime,
  playClickSfx,
  playErrorSfx,
} from '../lib/soundEffects';
import {
  fetchShopProducts,
  grantCellphoneWelcomeScriptApi,
  redeemFreeCellphoneApi,
  selectCellphoneGiveawayApi,
} from '../services/vaulsService';
import { type ShopProductDoc, type ShopRedemptionDoc } from '../types/vauls';
import { GiftBannerSplash, GiftCoinBurstModal } from './GiftRewardTakeover';

const FREE_CELLPHONE_REFERENCE_IMAGE =
  '/assets/aistudio/file_0000000072a4820b8357fd1b6d194583_23a3011c.png';

const PICKER_DURATION_SECONDS = 50;

type WelcomeChoreoStage =
  | 'idle'
  | 'banner'
  | 'card_1'
  | 'meter_1'
  | 'card_2'
  | 'meter_2'
  | 'card_3'
  | 'meter_3'
  | 'prompt_4';

function formatRemainingCoinsDisplay(remainingBasis: number): string {
  const safe = Math.max(0, Math.round(remainingBasis));
  if (safe === 10000) return '100';
  return (safe / 100).toFixed(2);
}

function formatExpiryHms(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FreeCellphoneView() {
  const {
    userDoc,
    profileDoc,
    payoutProfileDoc,
    campaignState,
    cellphoneGiveaway,
    pointTransactions,
    shopRedemptions,
    referralsInvited,
    setGiftsEntryMode,
    navigateToTemuTaskFullscreen,
    cellphoneTaskCelebratePending,
    setCellphoneTaskCelebratePending,
    refreshAuthUser,
    pushToast,
  } = useVauls();

  // 50-second animated smartphone picker state (when no phone locked for this round)
  const [products, setProducts] = useState<ShopProductDoc[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [pickerSeconds, setPickerSeconds] = useState<number>(PICKER_DURATION_SECONDS);
  const [confirmPickProduct, setConfirmPickProduct] = useState<ShopProductDoc | null>(null);
  const [lockingModel, setLockingModel] = useState(false);

  // Choreographed welcome sequence:
  // Card 1 (+50) -> watch meter rise 0/100 -> 50/100 -> Card 2 (+10 no issue) -> watch 50/100 -> 60/100
  // -> Card 3 (+20 free points) -> watch 60/100 -> 80/100 -> Prompt 4 ("You want Free 10 Points? [Go]")
  const [choreoStage, setChoreoStage] = useState<WelcomeChoreoStage>('idle');
  const [savingScriptCoins, setSavingScriptCoins] = useState(false);
  const scriptTriggeredKeyRef = useRef<string>('');
  const scriptPersistedRef = useRef<boolean>(false);

  // Smooth 60fps requestAnimationFrame counter & floating delta indicator
  const [displayBasis, setDisplayBasis] = useState<number>(0);
  const displayBasisRef = useRef<number>(0);
  const [floatingDelta, setFloatingDelta] = useState<{
    key: number;
    label: string;
    tone: 'gold' | 'emerald' | 'blue';
  } | null>(null);

  // Fullscreen "+10 Points" Task Completion Celebration (triggered AFTER meter fills 80 -> 90/100)
  const [taskCelebrateOpen, setTaskCelebrateOpen] = useState(false);
  const taskCelebrationHoldRef = useRef<boolean>(false);

  // Fullscreen Invite Rewards Celebration (shows invited user profiles + invite count + earned coins)
  const [inviteCelebrateOpen, setInviteCelebrateOpen] = useState(false);
  const [inviteCelebrateSnapshot, setInviteCelebrateSnapshot] = useState<{
    users: Array<{ uid: string; username: string; displayName?: string }>;
    coinsBasis: number;
  } | null>(null);

  // UI Overlays & Modals on the exact-artwork screen
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [shippingInfoOpen, setShippingInfoOpen] = useState(false);
  const [referModalOpen, setReferModalOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);

  // Claim / Delivery Address Modal (at 100/100) + Order Success Modal
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [freeFullName, setFreeFullName] = useState('');
  const [freeContactNumber, setFreeContactNumber] = useState('');
  const [freeCompleteAddress, setFreeCompleteAddress] = useState('');
  const [freeBarangay, setFreeBarangay] = useState('');
  const [freeCity, setFreeCity] = useState('');
  const [freeProvince, setFreeProvince] = useState('');
  const [freeZipCode, setFreeZipCode] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [orderConfirmed, setOrderConfirmed] = useState<ShopRedemptionDoc | null>(null);

  const selectedProductId = cellphoneGiveaway?.selectedProductId || '';
  const claimedMilestones = useMemo(
    () => new Set(cellphoneGiveaway?.claimedBonusMilestones || []),
    [cellphoneGiveaway?.claimedBonusMilestones]
  );
  const requiredBasis = Math.max(100, cellphoneGiveaway?.requiredPointsBasis || 10000);
  const actualBasis = Math.max(0, cellphoneGiveaway?.currentPointsBasis || 0);

  const roundKey = useMemo(() => {
    const uid = userDoc?.uid || 'guest';
    const start = campaignState?.startedAtMs || 0;
    return `${uid}_${start}_${selectedProductId || 'none'}`;
  }, [userDoc?.uid, campaignState?.startedAtMs, selectedProductId]);

  const referralShareLink = useMemo(() => {
    const code = userDoc?.referralCode || '';
    if (typeof window === 'undefined') return `https://blowbot.app/?ref=${code}`;
    return `${window.location.origin}/?ref=${code}`;
  }, [userDoc?.referralCode]);

  const triggerDeltaBadge = useCallback(
    (label: string, tone: 'gold' | 'emerald' | 'blue' = 'gold') => {
      setFloatingDelta({ key: Date.now() + Math.random(), label, tone });
    },
    []
  );

  // Determine the visual target basis based on choreography stage so user ALWAYS watches
  // points fill visibly on the main meter BEFORE the next additional reward card appears.
  const targetBasis = useMemo(() => {
    if (!selectedProductId) return 0;
    if (choreoStage === 'banner' || choreoStage === 'card_1') return 0;
    if (choreoStage === 'meter_1' || choreoStage === 'card_2') return Math.max(actualBasis, 5000);
    if (choreoStage === 'meter_2' || choreoStage === 'card_3') return Math.max(actualBasis, 6000);
    if (choreoStage === 'meter_3' || choreoStage === 'prompt_4') return Math.max(actualBasis, 8000);
    return actualBasis;
  }, [selectedProductId, choreoStage, actualBasis]);

  // Smooth 60fps eased interpolation from displayBasisRef -> targetBasis
  useEffect(() => {
    if (taskCelebrationHoldRef.current) return;
    const from = displayBasisRef.current;
    const to = targetBasis;
    if (from === to) return;

    const delta = Math.abs(to - from);
    // Reset instantaneously on round clear (10000 -> 0) or large drop
    if (to < from) {
      displayBasisRef.current = to;
      setDisplayBasis(to);
      return;
    }

    const durationMs = Math.min(1150, Math.max(520, (delta / 1000) * 260));
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for crisp fintech odometer smoothness
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(from + (to - from) * eased);
      displayBasisRef.current = nextVal;
      setDisplayBasis(nextVal);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        displayBasisRef.current = to;
        setDisplayBasis(to);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetBasis]);

  // Clear floating delta toast cleanly
  useEffect(() => {
    if (!floatingDelta) return;
    const id = window.setTimeout(() => setFloatingDelta(null), 1650);
    return () => window.clearTimeout(id);
  }, [floatingDelta]);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    setProductsError(null);
    try {
      const list = await fetchShopProducts();
      setProducts(list);
    } catch (err) {
      setProductsError(parseUserFriendlyError(err));
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  // Load smartphone catalog whenever user enters picker stage (no model selected yet)
  useEffect(() => {
    if (!selectedProductId) {
      void loadProducts();
    }
  }, [selectedProductId, loadProducts]);

  // 50-second animated picker countdown
  useEffect(() => {
    if (selectedProductId) return;
    if (pickerSeconds <= 0) return;
    const id = window.setTimeout(() => {
      setPickerSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [selectedProductId, pickerSeconds]);

  // 24-hour campaign expiration live countdown + automatic server reset
  const [expiryNowMs, setExpiryNowMs] = useState<number>(() => Date.now());
  const cellphoneExpiryTriggeredRef = useRef<number>(0);

  useEffect(() => {
    if (campaignState?.status !== 'active' || campaignState.campaignType !== 'free_cellphone' || !campaignState.expiresAtMs) {
      return;
    }
    const id = window.setInterval(() => {
      const now = Date.now();
      setExpiryNowMs(now);
      if (
        campaignState.expiresAtMs > 0 &&
        now >= campaignState.expiresAtMs &&
        cellphoneExpiryTriggeredRef.current !== campaignState.expiresAtMs
      ) {
        cellphoneExpiryTriggeredRef.current = campaignState.expiresAtMs;
        void refreshAuthUser()
          .then(() => {
            setChoreoStage('idle');
            setConfirmPickProduct(null);
            setPickerSeconds(PICKER_DURATION_SECONDS);
            pushToast(
              'info',
              '24-Hour Free Cellphone Reset',
              'Your 24-hour Free Cellphone round expired and restarted from 0/100!'
            );
          })
          .catch(() => {});
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [campaignState?.status, campaignState?.campaignType, campaignState?.expiresAtMs, refreshAuthUser, pushToast]);

  // Trigger choreographed welcome sequence once a phone is locked and script hasn't completed yet
  useEffect(() => {
    if (!selectedProductId) {
      setChoreoStage('idle');
      displayBasisRef.current = 0;
      setDisplayBasis(0);
      scriptTriggeredKeyRef.current = '';
      scriptPersistedRef.current = false;
      return;
    }

    if (claimedMilestones.has(3)) {
      return;
    }

    if (scriptTriggeredKeyRef.current !== roundKey) {
      scriptTriggeredKeyRef.current = roundKey;
      scriptPersistedRef.current = false;
      displayBasisRef.current = 0;
      setDisplayBasis(0);
      setChoreoStage('banner');
      playBonusCelebrationChime(getWheelSoundMuted());
    }
  }, [selectedProductId, claimedMilestones, roundKey]);

  // Auto-advance choreography:
  // card_1 (+50 banner) -> meter_1 (watch 0 -> 50/100) -> card_2 (+10 banner) -> meter_2 (watch 50 -> 60/100)
  // -> card_3 (+20 banner) -> meter_3 (watch 60 -> 80/100) -> prompt_4 ("You want Free 10 Points? [Go]")
  useEffect(() => {
    if (choreoStage === 'card_3' && !scriptPersistedRef.current) {
      scriptPersistedRef.current = true;
      void grantCellphoneWelcomeScriptApi().catch(() => {
        scriptPersistedRef.current = false;
      });
    }

    if (choreoStage !== 'meter_1' && choreoStage !== 'meter_2' && choreoStage !== 'meter_3') {
      return;
    }

    const id = window.setTimeout(() => {
      if (choreoStage === 'meter_1') {
        setChoreoStage('card_2');
        playBonusCelebrationChime(getWheelSoundMuted());
      } else if (choreoStage === 'meter_2') {
        setChoreoStage('card_3');
        playBonusCelebrationChime(getWheelSoundMuted());
      } else if (choreoStage === 'meter_3') {
        setChoreoStage('prompt_4');
        playBonusCelebrationChime(getWheelSoundMuted());
      }
    }, 1350);

    return () => window.clearTimeout(id);
  }, [choreoStage]);

  // Task completion choreography upon returning with milestone 4:
  // Step A: Set display to 80/100 (actualBasis - 1000) & animate visibly up to 90/100 with "+10 Points!" pill
  // Step B: Open sleek "Task Successfully Completed! You got 10 Points!" modal AFTER meter reaches 90/100
  useEffect(() => {
    if (!selectedProductId || !claimedMilestones.has(4)) return;
    const storageKey = `gb_cell_task_celebrated_${roundKey}`;
    let alreadySeen = false;
    try {
      alreadySeen = localStorage.getItem(storageKey) === '1';
    } catch {
      alreadySeen = false;
    }

    if (!alreadySeen || cellphoneTaskCelebratePending) {
      setCellphoneTaskCelebratePending(false);
      try {
        localStorage.setItem(storageKey, '1');
      } catch {
        // ignore storage restrictions
      }

      const preTaskBasis = Math.max(0, actualBasis - 1000);
      taskCelebrationHoldRef.current = true;
      displayBasisRef.current = preTaskBasis;
      setDisplayBasis(preTaskBasis);

      let rafId = 0;
      let modalTimerId = 0;

      const startTimer = window.setTimeout(() => {
        triggerDeltaBadge('+10 Points Task Completed!', 'emerald');
        const animStart = performance.now();
        const animDur = 1100;

        const step = (now: number) => {
          const t = Math.min(1, (now - animStart) / animDur);
          const eased = 1 - Math.pow(1 - t, 3);
          const nextVal = Math.round(preTaskBasis + (actualBasis - preTaskBasis) * eased);
          displayBasisRef.current = nextVal;
          setDisplayBasis(nextVal);
          if (t < 1) {
            rafId = window.requestAnimationFrame(step);
          } else {
            taskCelebrationHoldRef.current = false;
            modalTimerId = window.setTimeout(() => {
              setTaskCelebrateOpen(true);
              playBonusCelebrationChime(getWheelSoundMuted());
            }, 420);
          }
        };

        rafId = window.requestAnimationFrame(step);
      }, 220);

      return () => {
        window.clearTimeout(startTimer);
        window.clearTimeout(modalTimerId);
        window.cancelAnimationFrame(rafId);
        taskCelebrationHoldRef.current = false;
      };
    }
  }, [
    selectedProductId,
    claimedMilestones,
    roundKey,
    actualBasis,
    cellphoneTaskCelebratePending,
    setCellphoneTaskCelebratePending,
    triggerDeltaBadge,
  ]);

  const cellphoneInviteRecords = useMemo(() => {
    const withCellphoneCoins = referralsInvited.filter(
      (r) => Number(r.cellphonePointsBasisGranted ?? 0) > 0
    );
    if (withCellphoneCoins.length > 0) return withCellphoneCoins;
    if ((cellphoneGiveaway?.referralPointsEarnedBasis ?? 0) > 0) {
      return referralsInvited;
    }
    return [];
  }, [referralsInvited, cellphoneGiveaway?.referralPointsEarnedBasis]);

  const inviteCoinsBasisTotal = useMemo(() => {
    const sumRecords = cellphoneInviteRecords.reduce(
      (sum, r) => sum + Math.max(0, Number(r.cellphonePointsBasisGranted ?? 0)),
      0
    );
    return Math.max(sumRecords, cellphoneGiveaway?.referralPointsEarnedBasis ?? 0);
  }, [cellphoneInviteRecords, cellphoneGiveaway?.referralPointsEarnedBasis]);

  useEffect(() => {
    if (!selectedProductId || choreoStage !== 'idle' || taskCelebrateOpen) return;
    if (cellphoneInviteRecords.length === 0 || inviteCoinsBasisTotal <= 0) return;

    const seenKey = `gb_cell_invite_seen_${roundKey}`;
    let seenCount = 0;
    let seenBasis = 0;
    try {
      const raw = localStorage.getItem(seenKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { count?: number; basis?: number };
        seenCount = Number(parsed?.count ?? 0);
        seenBasis = Number(parsed?.basis ?? 0);
      }
    } catch {
      seenCount = 0;
      seenBasis = 0;
    }

    if (cellphoneInviteRecords.length > seenCount || inviteCoinsBasisTotal > seenBasis) {
      try {
        localStorage.setItem(
          seenKey,
          JSON.stringify({ count: cellphoneInviteRecords.length, basis: inviteCoinsBasisTotal })
        );
      } catch {
        // ignore storage errors
      }
      setInviteCelebrateSnapshot({
        users: cellphoneInviteRecords.map((r) => ({
          uid: r.referredUid,
          username: r.referredUsername,
          displayName: r.referredUsername,
        })),
        coinsBasis: inviteCoinsBasisTotal,
      });
      setInviteCelebrateOpen(true);
      playBonusCelebrationChime(getWheelSoundMuted());
    }
  }, [selectedProductId, choreoStage, taskCelebrateOpen, cellphoneInviteRecords, inviteCoinsBasisTotal, roundKey]);

  const handleRestartPickerTimer = () => {
    playClickSfx();
    setConfirmPickProduct(null);
    setPickerSeconds(PICKER_DURATION_SECONDS);
  };

  const handleLockSelectedPhone = async (product: ShopProductDoc) => {
    if (lockingModel || pickerSeconds <= 0) return;
    playClickSfx();
    setLockingModel(true);
    try {
      await selectCellphoneGiveawayApi(product.productId);
      setConfirmPickProduct(null);
      playBonusCelebrationChime(getWheelSoundMuted());
    } catch (err) {
      playErrorSfx();
      pushToast('error', 'Unable to Select Phone', parseUserFriendlyError(err));
    } finally {
      setLockingModel(false);
    }
  };

  const handleGoToTaskFromScript = async () => {
    if (savingScriptCoins) return;
    playClickSfx();
    setSavingScriptCoins(true);
    try {
      if (!claimedMilestones.has(3)) {
        await grantCellphoneWelcomeScriptApi();
      }
      setChoreoStage('idle');
      navigateToTemuTaskFullscreen();
    } catch (err) {
      playErrorSfx();
      pushToast('error', 'Unable to Start Task', parseUserFriendlyError(err));
    } finally {
      setSavingScriptCoins(false);
    }
  };

  const handleCopyShareValue = async (value: string, kind: 'link' | 'code', label: string) => {
    playClickSfx();
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      pushToast('success', `${label} Copied!`, value);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      pushToast('info', label, value);
    }
  };

  const effectiveBasis = Math.max(0, displayBasis);
  const effectiveRemainingBasis = Math.max(0, requiredBasis - effectiveBasis);
  const actualRemainingBasis = Math.max(0, requiredBasis - actualBasis);
  const progressPct = Math.min(100, (effectiveBasis / requiredBasis) * 100);
  const isReadyToClaim = Boolean(selectedProductId) && actualBasis >= requiredBasis;

  const handleOpenClaimForm = () => {
    playClickSfx();
    if (!isReadyToClaim) {
      const needText = formatRemainingCoinsDisplay(actualRemainingBasis);
      pushToast(
        'info',
        'Keep Collecting Coins',
        `Collect ${needText} more coins to reach 100/100 and claim your free ${
          cellphoneGiveaway?.selectedProductName || 'smartphone'
        }!`
      );
      return;
    }
    setFreeFullName(payoutProfileDoc?.fullLegalName || userDoc?.fullName || '');
    setFreeContactNumber(
      payoutProfileDoc?.phoneNumber ||
        payoutProfileDoc?.gcashNumber ||
        payoutProfileDoc?.paymayaNumber ||
        ''
    );
    setFreeCompleteAddress(
      payoutProfileDoc?.completeAddress ||
        [payoutProfileDoc?.houseNumber, payoutProfileDoc?.street].filter(Boolean).join(' ')
    );
    setFreeBarangay(payoutProfileDoc?.barangayDistrict || '');
    setFreeCity(payoutProfileDoc?.cityMunicipality || '');
    setFreeProvince(payoutProfileDoc?.provinceState || '');
    setFreeZipCode(payoutProfileDoc?.postalCode || '');
    setClaimModalOpen(true);
  };

  const handleSubmitClaimOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingClaim) return;
    setSubmittingClaim(true);
    try {
      const res = await redeemFreeCellphoneApi({
        fullName: freeFullName.trim(),
        contactNumber: freeContactNumber.trim(),
        completeAddress: freeCompleteAddress.trim(),
        barangay: freeBarangay.trim(),
        city: freeCity.trim(),
        province: freeProvince.trim(),
        zipCode: freeZipCode.trim(),
      });
      playBonusCelebrationChime(getWheelSoundMuted());
      setClaimModalOpen(false);
      setOrderConfirmed(res.redemption);
    } catch (err) {
      playErrorSfx();
      pushToast('error', 'Order Could Not Be Placed', parseUserFriendlyError(err));
    } finally {
      setSubmittingClaim(false);
    }
  };

  const freeCellphoneOrders = useMemo(
    () => shopRedemptions.filter((r) => r.amountCents === 0 || r.orderType === 'free_cellphone'),
    [shopRedemptions]
  );

  // ============================================================================
  // STAGE 1: 50-SECOND ANIMATED PHONE PICKER (NO SWITCHING ALLOWED ONCE CHOSEN)
  // ============================================================================
  if (!selectedProductId) {
    const isUrgent = pickerSeconds <= 15 && pickerSeconds > 0;
    const isExpired = pickerSeconds <= 0;

    return (
      <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden">
        <div className="max-w-3xl mx-auto space-y-5 relative z-10">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setGiftsEntryMode('hub')}
              className="min-h-[42px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/45 inline-flex items-center gap-1.5 text-white text-xs font-extrabold transition-colors"
            >
              <X className="w-4 h-4" />
              <span>Free Gifts</span>
            </button>

            <div
              className={`px-4 py-1.5 rounded-full border font-mono-num text-sm font-black inline-flex items-center gap-2 shadow-lg transition-colors ${
                isExpired
                  ? 'bg-rose-600 border-rose-300 text-white'
                  : isUrgent
                  ? 'bg-gradient-to-r from-rose-500 to-amber-500 border-amber-200 text-white'
                  : 'bg-gradient-to-r from-amber-400 to-yellow-400 border-white text-slate-950'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span>{isExpired ? 'TIME EXPIRED' : `HURRY! ${pickerSeconds}s LEFT`}</span>
            </div>
          </div>

          {/* Urgent Animated Picker Header */}
          <div className="vauls-me-user-card rounded-[26px] p-5 sm:p-6 text-center space-y-2.5 border border-sky-200/40 gb-smooth-fade">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 text-[11px] font-black uppercase tracking-wider text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Free Cellphone Selection</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-white">
              Pick Your FREE Smartphone Now!
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 max-w-lg mx-auto">
              Choose within <strong className="text-amber-300 font-mono-num">{pickerSeconds}s</strong> to start at{' '}
              <strong className="text-white">0/100 coins</strong> and unlock your instant welcome rewards.{' '}
              <strong className="text-amber-200">Once chosen, switching models is not allowed.</strong>
            </p>
            <div className="max-w-xs mx-auto pt-1">
              <div className="h-2.5 w-full rounded-full bg-[#020C32] border border-sky-300/40 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-700 ease-linear ${
                    isUrgent
                      ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                      : 'bg-gradient-to-r from-amber-300 to-yellow-400'
                  }`}
                  style={{ width: `${Math.max(0, (pickerSeconds / PICKER_DURATION_SECONDS) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {isExpired ? (
            <div className="vauls-me-glass-card rounded-3xl p-8 text-center space-y-4 gb-spring-modal">
              <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center mx-auto">
                <Timer className="w-8 h-8 text-amber-700" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-xl font-black text-[#08246E]">
                  50-Second Picker Ended
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto">
                  Tap Retry Selection to restart the 50-second timer and lock in your free smartphone.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRestartPickerTimer}
                className="vauls-me-primary-pill min-h-[48px] px-6 rounded-2xl text-sm font-black text-white inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Selection (50s)</span>
              </button>
            </div>
          ) : loadingProducts ? (
            <div className="py-14 text-center space-y-2">
              <Loader2 className="w-8 h-8 text-white animate-spin mx-auto" />
              <p className="text-xs font-bold text-sky-100">Loading available free smartphones...</p>
            </div>
          ) : productsError ? (
            <div className="vauls-me-glass-card rounded-3xl p-6 text-center space-y-3">
              <p className="text-sm font-bold text-rose-700">{productsError}</p>
              <button
                type="button"
                onClick={() => void loadProducts()}
                className="vauls-me-primary-pill min-h-[42px] px-5 rounded-xl text-xs font-extrabold text-white"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {products.map((product, idx) => {
                const inStock = product.stock > 0;
                return (
                  <article
                    key={product.productId}
                    className="vauls-me-glass-card rounded-[20px] p-3 flex flex-col justify-between gap-2 transition-transform duration-200 hover:-translate-y-0.5 gb-smooth-fade"
                    style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#1D4ED8] truncate">
                          {product.brand}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-[9px] font-black uppercase text-emerald-800 shrink-0">
                          FREE ₱0
                        </span>
                      </div>
                      <div className="bg-[#F0F7FF] border border-blue-100 rounded-2xl py-2 px-1 flex items-center justify-center h-[110px]">
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="max-h-[96px] w-auto object-contain"
                        />
                      </div>
                    </div>

                    <div className="text-center space-y-0.5">
                      <h3 className="font-display text-xs sm:text-[13px] font-extrabold text-[#08246E] line-clamp-2 min-h-[2rem]">
                        {product.name}
                      </h3>
                      <p className="text-[10px] text-slate-500">
                        Value {formatPhpWhole(product.priceCents)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!inStock}
                      onClick={() => {
                        playClickSfx();
                        setConfirmPickProduct(product);
                      }}
                      className={`w-full min-h-[40px] rounded-full text-xs font-black uppercase tracking-wider transition-transform active:scale-[0.98] ${
                        inStock
                          ? 'vauls-me-primary-pill text-white hover:brightness-105'
                          : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {inStock ? 'PICK NOW' : 'OUT OF STOCK'}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Confirm Permanent Model Selection Modal */}
        {confirmPickProduct && (
          <div
            className="fixed inset-0 z-[85] bg-[#04123D]/88 flex items-center justify-center p-4 gb-smooth-fade"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Free Smartphone Choice"
          >
            <div className="vauls-me-glass-card w-full max-w-md rounded-3xl p-6 space-y-4 text-center relative gb-spring-modal">
              <button
                type="button"
                disabled={lockingModel}
                onClick={() => setConfirmPickProduct(null)}
                aria-label="Close"
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8]"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-xs font-mono-num font-black text-amber-800">
                <Timer className="w-3.5 h-3.5" />
                <span>{pickerSeconds}s remaining</span>
              </div>

              <div className="bg-[#F0F7FF] w-32 h-36 mx-auto rounded-2xl border border-blue-200 p-2 flex items-center justify-center">
                <img
                  src={confirmPickProduct.imageUrl}
                  alt={confirmPickProduct.name}
                  referrerPolicy="no-referrer"
                  className="max-h-full w-auto object-contain"
                />
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-xl font-black text-[#08246E]">
                  {confirmPickProduct.name}
                </h2>
                <p className="text-xs text-slate-600">{confirmPickProduct.specs}</p>
                <p className="text-[11px] font-bold text-rose-700 pt-1">
                  Important: You cannot switch smartphones once confirmed for this round.
                </p>
              </div>

              <button
                type="button"
                disabled={lockingModel || pickerSeconds <= 0}
                onClick={() => void handleLockSelectedPhone(confirmPickProduct)}
                className="vauls-me-primary-pill w-full min-h-[50px] rounded-2xl text-sm font-black uppercase tracking-wider text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {lockingModel ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Locking Model...</span>
                  </>
                ) : (
                  <>
                    <Gift className="w-4 h-4" />
                    <span>CONFIRM FREE PHONE</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // STAGE 4: EXACT REFERENCE ARTWORK VIEW + CHOREOGRAPHED METER & OVERLAYS
  // ============================================================================
  const collectedLabel = formatPointsFromBasis(effectiveBasis);
  const remainingLabel = formatRemainingCoinsDisplay(effectiveRemainingBasis);
  const actualCollectedLabel = formatPointsFromBasis(actualBasis);
  const actualRemainingLabel = formatRemainingCoinsDisplay(actualRemainingBasis);
  const needsTaskStep = claimedMilestones.has(3) && !claimedMilestones.has(4);

  return (
    <div className="max-w-[440px] mx-auto space-y-3 pb-6 gb-smooth-fade">
      {/* Main Frame Matching Reference Screenshot 1:1 */}
      <div className="relative rounded-[28px] overflow-hidden border border-sky-300/45 shadow-[0_20px_50px_rgba(3,24,94,0.58)] select-none">
        <img
          src={FREE_CELLPHONE_REFERENCE_IMAGE}
          alt="Free Cellphone Giveaway"
          className="w-full h-auto block"
          draggable={false}
        />

        {/* Top Bar Hotspots: Back (<), Records, Rules */}
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setGiftsEntryMode('hub');
          }}
          aria-label="Back to Free Gifts"
          className="absolute left-[2.8%] top-[1.2%] w-[11.5%] h-[5.2%] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        />
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setRecordsOpen(true);
          }}
          aria-label="Records"
          className="absolute left-[66.5%] top-[1.2%] w-[16%] h-[5.2%] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        />
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setRulesOpen(true);
          }}
          aria-label="Rules"
          className="absolute left-[83.2%] top-[1.2%] w-[14.2%] h-[5.2%] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        />

        {/* 24-Hour Expiration Countdown Badge */}
        {campaignState?.status === 'active' &&
          campaignState.campaignType === 'free_cellphone' &&
          campaignState.expiresAtMs > 0 && (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[1.2%] z-20">
              <div className="px-3 py-0.5 rounded-full bg-[#031043]/92 border border-sky-300/45 inline-flex items-center gap-1.5 shadow-md">
                <Timer className="w-3 h-3 text-amber-300" />
                <span className="font-mono-num text-[10px] font-extrabold text-sky-100 whitespace-nowrap">
                  Expires in {formatExpiryHms(Math.max(0, campaignState.expiresAtMs - expiryNowMs))}
                </span>
              </div>
            </div>
          )}

        {/* Search Banner Dismiss Hotspot (×) */}
        {bannerDismissed ? (
          <div className="absolute left-[4%] right-[4%] top-[7.4%] h-[4.2%] rounded-full bg-[#1256EC]/92 border border-sky-200/40 flex items-center justify-center px-3 gb-smooth-fade">
            <span className="text-[11px] font-bold text-white truncate">
              Selected Prize: {cellphoneGiveaway?.selectedProductName} (Locked)
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              playClickSfx();
              setBannerDismissed(true);
            }}
            aria-label="Dismiss search tip"
            className="absolute right-[4.5%] top-[7.5%] w-[8%] h-[3.8%] rounded-full cursor-pointer focus:outline-none"
          />
        )}

        {/* Top White Card "Claim" Pill Hotspot */}
        <button
          type="button"
          onClick={handleOpenClaimForm}
          aria-label="Claim Free Cellphone"
          className={`absolute left-[72%] top-[13%] w-[23.5%] h-[6.4%] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            isReadyToClaim ? 'ring-2 ring-amber-300' : ''
          }`}
        />

        {/* Blue Hero Card Hotspots: Reward Tips & (?) Shipping Info */}
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setRulesOpen(true);
          }}
          aria-label="Reward Tips"
          className="absolute left-[5.2%] top-[21.8%] w-[23%] h-[3.8%] rounded-full cursor-pointer focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setShippingInfoOpen(true);
          }}
          aria-label="Free Shipping Info"
          className="absolute left-[82.5%] top-[49.1%] w-[7%] h-[4.3%] rounded-full cursor-pointer focus:outline-none"
        />

        {/* Floating Animated Points Increment Chip (Visibly pops above meter during fills) */}
        {floatingDelta && (
          <div
            key={floatingDelta.key}
            className={`pointer-events-none absolute left-1/2 top-[51.5%] z-20 px-4 py-1.5 rounded-full border text-xs sm:text-sm font-black shadow-lg whitespace-nowrap gb-float-delta ${
              floatingDelta.tone === 'emerald'
                ? 'bg-emerald-500 border-emerald-200 text-white'
                : 'bg-gradient-to-r from-amber-400 to-yellow-300 border-white text-slate-950'
            }`}
          >
            {floatingDelta.label}
          </div>
        )}

        {/* Dynamic Overlay over Lower Coins Text Region (Masks static 99.3 / 0.7 cleanly) */}
        <div
          className="absolute left-[9.5%] right-[9.5%] top-[54.8%] h-[13.5%] rounded-2xl flex flex-col items-center justify-center text-center px-2"
          style={{
            background: 'linear-gradient(180deg, #F9FCFF 0%, #F8FBFE 65%, #F2F8FE 100%)',
          }}
        >
          <p className="text-[14px] sm:text-[15px] font-extrabold text-[#111827] leading-tight">
            You&apos;ve collected{' '}
            <span className="text-[#EA580C] font-mono-num">{collectedLabel} coins</span>
          </p>
          <p className="text-[13px] sm:text-[14px] font-bold text-[#1F2937] leading-tight mt-0.5">
            {isReadyToClaim
              ? 'Goal reached! Tap Claim above for ₱0 delivery'
              : 'Claim it by collecting another'}
          </p>
          <div className="flex items-baseline justify-center gap-1.5 mt-0.5">
            <span className="font-display text-[32px] sm:text-[36px] font-black text-[#0F172A] leading-none font-mono-num tracking-tight">
              {remainingLabel}
            </span>
            <span className="text-[16px] sm:text-[18px] font-black text-[#0F172A]">
              coins
            </span>
          </div>
        </div>

        {/* Dynamic Overlay over Progress Bar Region (60fps smooth rAF fill + subtle sheen) */}
        <div className="absolute left-[7.2%] right-[7.2%] top-[68.4%] h-[5.3%] rounded-full bg-gradient-to-r from-[#CFE7FE] via-[#BCE0FE] to-[#A6D3FE] p-[3px] shadow-inner flex items-center">
          <div className="relative w-full h-full rounded-full overflow-hidden flex items-center">
            <div
              className="relative overflow-hidden gb-meter-shine h-full rounded-full bg-gradient-to-r from-[#FF6A00] via-[#FF8800] to-[#FFB020] flex items-center justify-end pr-2"
              style={{
                width: `${Math.max(24, progressPct)}%`,
              }}
            >
              <span className="font-mono-num text-[12px] sm:text-[13px] font-black text-white whitespace-nowrap">
                {collectedLabel}/100
              </span>
              <span className="ml-1 w-5 h-5 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 border border-yellow-100 flex items-center justify-center shrink-0">
                <Star className="w-3 h-3 text-amber-800 fill-amber-100" />
              </span>
            </div>
          </div>
        </div>

        {/* Yellow "Refer friends to get more coins" Button Hotspot */}
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setReferModalOpen(true);
          }}
          aria-label="Refer friends to get more coins"
          className="absolute left-[8.5%] right-[8.5%] top-[74.5%] h-[9.2%] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] transition-transform"
        />

        {/* White "Copy your Code or Link to share, Get More Coins" Pill Hotspot */}
        <button
          type="button"
          onClick={() => {
            playClickSfx();
            setReferModalOpen(true);
          }}
          aria-label="Copy your Code or Link to share, Get More Coins"
          className="absolute left-[8.5%] right-[8.5%] top-[85%] h-[5%] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 active:scale-[0.99] transition-transform"
        />
      </div>

      {/* Selected Smartphone Summary Strip + Pending Task Shortcut */}
      <div className="vauls-me-glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-12 rounded-xl bg-[#F0F7FF] border border-blue-200 p-1 flex items-center justify-center shrink-0">
            <img
              src={cellphoneGiveaway?.selectedProductImageUrl || ''}
              alt={cellphoneGiveaway?.selectedProductName || 'Selected smartphone'}
              referrerPolicy="no-referrer"
              className="max-h-full w-auto object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
              Locked Giveaway Model
            </p>
            <p className="text-xs sm:text-sm font-black text-[#08246E] truncate">
              {cellphoneGiveaway?.selectedProductName}
            </p>
          </div>
        </div>

        {isReadyToClaim ? (
          <button
            type="button"
            onClick={handleOpenClaimForm}
            className="vauls-me-primary-pill min-h-[38px] px-4 rounded-xl text-xs font-black text-white shrink-0"
          >
            Claim Now
          </button>
        ) : needsTaskStep ? (
          <button
            type="button"
            onClick={() => {
              playClickSfx();
              navigateToTemuTaskFullscreen();
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1 shrink-0"
          >
            <span>+10 Pts Task</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playClickSfx();
              setReferModalOpen(true);
            }}
            className="vauls-me-primary-pill min-h-[38px] px-3.5 rounded-xl text-xs font-black text-white shrink-0"
          >
            Invite Friends
          </button>
        )}
      </div>

      {/* ====================================================================
          TEMU-STYLE FULLSCREEN GOAL BANNER & CROWN-AVATAR COIN BURST OVERLAYS
         ==================================================================== */}
      {choreoStage === 'banner' && (
        <GiftBannerSplash
          topNotice="Collect 100 coins to claim your Free Cellphone"
          bannerText={`Collect 100 coins to claim your Free ${
            cellphoneGiveaway?.selectedProductName || 'Smartphone'
          }`}
          autoAdvanceMs={1550}
          onBack={() => setGiftsEntryMode('hub')}
          onRules={() => setRulesOpen(true)}
          onContinue={() => {
            setChoreoStage('card_1');
            playBonusCelebrationChime(getWheelSoundMuted());
          }}
        />
      )}

      {choreoStage === 'card_1' && (
        <GiftCoinBurstModal
          topNotice="Free Cellphone · Welcome Reward"
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title="Welcome Reward!"
          subtitlePrefix="Directly give you"
          subtitleHighlight="50 coins"
          bigValueText="+50"
          buttonText="Take it"
          countdownSeconds={3}
          onRules={() => setRulesOpen(true)}
          onAction={() => {
            playClickSfx();
            setChoreoStage('meter_1');
            triggerDeltaBadge('+50 Coins Added!', 'gold');
          }}
        />
      )}

      {choreoStage === 'card_2' && (
        <GiftCoinBurstModal
          topNotice="Account Verified · Clean Standing Bonus"
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title="No-Issue User Reward!"
          subtitlePrefix="Directly give you"
          subtitleHighlight="10 points"
          subtitleSuffix="for clean account"
          bigValueText="+10"
          buttonText="Take it"
          countdownSeconds={3}
          onRules={() => setRulesOpen(true)}
          onAction={() => {
            playClickSfx();
            setChoreoStage('meter_2');
            triggerDeltaBadge('+10 Points Verified!', 'emerald');
          }}
        />
      )}

      {choreoStage === 'card_3' && (
        <GiftCoinBurstModal
          topNotice="Special Selected User Bonus"
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title="Surprise! You Got Picked!"
          subtitlePrefix="Directly give you"
          subtitleHighlight="20 free points"
          bigValueText="+20"
          buttonText="Take it"
          countdownSeconds={3}
          onRules={() => setRulesOpen(true)}
          onAction={() => {
            playClickSfx();
            setChoreoStage('meter_3');
            triggerDeltaBadge('+20 Free Points!', 'gold');
          }}
        />
      )}

      {choreoStage === 'prompt_4' && (
        <GiftCoinBurstModal
          topNotice="80 / 100 Coins Collected · Only 1 Quick Task Left"
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title="You want Free 10 Points?"
          subtitlePrefix="Complete 1 task to reach"
          subtitleHighlight="90/100 points"
          bigValueText="+10"
          buttonText="Go"
          loading={savingScriptCoins}
          onRules={() => setRulesOpen(true)}
          onClose={() => {
            playClickSfx();
            setChoreoStage('idle');
          }}
          onAction={() => void handleGoToTaskFromScript()}
        />
      )}

      {/* ====================================================================
          FULLSCREEN TASK COMPLETED CELEBRATION (OPENS AFTER METER FILLS 90/100)
         ==================================================================== */}
      {taskCelebrateOpen && (
        <GiftCoinBurstModal
          topNotice={`Progress: ${actualCollectedLabel}/100 · Only ${actualRemainingLabel} coins left`}
          fullName={userDoc?.fullName || profileDoc?.displayName}
          username={userDoc?.username}
          avatarUrl={profileDoc?.avatarUrl}
          title="Task Completed!"
          subtitlePrefix="Directly give you"
          subtitleHighlight="10 Points"
          bigValueText="+10"
          buttonText="Take it"
          countdownSeconds={0}
          onRules={() => setRulesOpen(true)}
          onClose={() => {
            playClickSfx();
            setTaskCelebrateOpen(false);
          }}
          onAction={() => {
            playClickSfx();
            setTaskCelebrateOpen(false);
          }}
        />
      )}

      {/* ====================================================================
          FULLSCREEN INVITE FRIENDS REWARD OVERLAY (USERS + COUNT + COINS)
         ==================================================================== */}
      {inviteCelebrateOpen && inviteCelebrateSnapshot && (
        <GiftCoinBurstModal
          topNotice={`Invite Reward · ${inviteCelebrateSnapshot.users.length} Friend${
            inviteCelebrateSnapshot.users.length === 1 ? '' : 's'
          } Registered`}
          invitedUsers={inviteCelebrateSnapshot.users}
          title={`${inviteCelebrateSnapshot.users.length} Friend${
            inviteCelebrateSnapshot.users.length === 1 ? '' : 's'
          } Invited!`}
          subtitlePrefix="Coins earned from"
          subtitleHighlight={`${inviteCelebrateSnapshot.users.length} invited user${
            inviteCelebrateSnapshot.users.length === 1 ? '' : 's'
          }`}
          bigValueText={`+${formatPointsFromBasis(inviteCelebrateSnapshot.coinsBasis)}`}
          buttonText="Take it"
          countdownSeconds={3}
          onRules={() => setRulesOpen(true)}
          onClose={() => {
            playClickSfx();
            setInviteCelebrateOpen(false);
          }}
          onAction={() => {
            playClickSfx();
            setInviteCelebrateOpen(false);
            triggerDeltaBadge(
              `+${formatPointsFromBasis(inviteCelebrateSnapshot.coinsBasis)} Coins from ${
                inviteCelebrateSnapshot.users.length
              } Invite${inviteCelebrateSnapshot.users.length === 1 ? '' : 's'}!`,
              'gold'
            );
          }}
        />
      )}

      {/* ====================================================================
          FULLSCREEN REFER FRIENDS / COPY LINK MODAL (+0.10 TO +0.20 COINS)
         ==================================================================== */}
      {referModalOpen && (
        <div
          className="fixed inset-0 z-[90] bg-[#04123D]/88 flex items-center justify-center p-4 gb-smooth-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Refer Friends to Get More Coins"
        >
          <div className="vauls-me-glass-card w-full max-w-md rounded-[28px] p-6 space-y-5 relative gb-spring-modal">
            <button
              type="button"
              onClick={() => setReferModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-2 pt-1">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 flex items-center justify-center mx-auto shadow-md">
                <Users className="w-8 h-8" />
              </div>
              <h2 className="font-display text-2xl font-black text-[#08246E]">
                Refer Friends &amp; Get Coins
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Copy and share your invite link below. Every new friend who signs up grants{' '}
                <strong className="text-amber-700">+0.10 to +0.20 coins</strong> directly toward your{' '}
                <strong className="text-[#08246E]">{cellphoneGiveaway?.selectedProductName}</strong>!
              </p>
            </div>

            <div className="rounded-2xl bg-[#F0F7FF] border border-blue-200 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-[#08246E]">
                <span>Current Progress</span>
                <span className="font-mono-num text-amber-700">
                  {actualCollectedLabel}/100 ({actualRemainingLabel} coins left)
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Your Invite Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={referralShareLink}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-white border border-blue-200 text-xs font-mono-num text-[#08246E]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyShareValue(referralShareLink, 'link', 'Invite Link')}
                    className="vauls-me-primary-pill min-h-[44px] px-4 rounded-xl text-xs font-black text-white inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedKey === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedKey === 'link' ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Invite Code
                  </p>
                  <p className="font-mono-num text-base font-black text-[#08246E]">
                    {userDoc?.referralCode || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyShareValue(userDoc?.referralCode || '', 'code', 'Invite Code')
                  }
                  className="min-h-[38px] px-3.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 text-xs font-extrabold text-[#1D4ED8] inline-flex items-center gap-1.5"
                >
                  {copiedKey === 'code' ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-2xl bg-white border border-blue-100 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">Friends Joined</p>
                <p className="font-mono-num text-xl font-black text-[#08246E]">
                  {referralsInvited.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-blue-100 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">Referral Coins</p>
                <p className="font-mono-num text-xl font-black text-amber-700">
                  +{formatPointsFromBasis(cellphoneGiveaway?.referralPointsEarnedBasis ?? 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          RECORDS MODAL (POINTS LOG & FREE CELLPHONE ORDERS)
         ==================================================================== */}
      {recordsOpen && (
        <div
          className="fixed inset-0 z-[90] bg-[#04123D]/84 flex items-end sm:items-center justify-center p-0 sm:p-4 gb-smooth-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Free Cellphone Coin Records"
        >
          <div className="vauls-me-glass-card w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-4 gb-spring-modal">
            <div className="flex items-center justify-between border-b border-blue-200 pb-3">
              <h3 className="font-display text-lg font-black text-[#08246E]">
                Free Cellphone Records
              </h3>
              <button
                type="button"
                onClick={() => setRecordsOpen(false)}
                className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {freeCellphoneOrders.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
                  Claimed Smartphone Orders
                </p>
                {freeCellphoneOrders.map((ord) => (
                  <div
                    key={ord.redemptionId}
                    className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#08246E] truncate">{ord.productName}</p>
                      <p className="font-mono-num text-[11px] text-emerald-700">
                        Ref: {ord.referenceNumber} · {ord.status.toUpperCase()}
                      </p>
                    </div>
                    <span className="font-black text-amber-700 shrink-0">FREE ₱0</span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#1D4ED8]">
                Coin History
              </p>
              {pointTransactions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No coin transactions recorded yet for this account.
                </p>
              ) : (
                pointTransactions.slice(0, 25).map((pt) => (
                  <div
                    key={pt.pointTxId}
                    className="rounded-xl bg-white border border-blue-100 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#08246E] truncate">{pt.title}</p>
                      <p className="text-[10px] text-slate-500">{formatDateTime(pt.createdAt)}</p>
                    </div>
                    <span className="font-mono-num font-black text-amber-700 shrink-0">
                      {pt.pointsDeltaBasis >= 0 ? '+' : ''}
                      {formatPointsFromBasis(pt.pointsDeltaBasis)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          RULES / REWARD TIPS MODAL
         ==================================================================== */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-[90] bg-[#04123D]/84 flex items-center justify-center p-4 gb-smooth-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Free Cellphone Rules"
        >
          <div className="vauls-me-glass-card w-full max-w-md rounded-3xl p-6 space-y-4 relative gb-spring-modal">
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8]"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-display text-lg font-black text-[#08246E]">
              Free Cellphone Giveaway Rules
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
              <li className="flex items-start gap-2">
                <Smartphone className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                <span>Pick one smartphone within the 50-second timer. Model changes are locked per round.</span>
              </li>
              <li className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>Collect 100/100 coins via welcome rewards (+80), quick verification task (+10), and inviting friends (+0.10 to +0.20 per invite).</span>
              </li>
              <li className="flex items-start gap-2">
                <Truck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Once you reach 100/100, tap Claim to enter your Philippine shipping address for ₱0 delivery!</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="vauls-me-primary-pill w-full min-h-[44px] rounded-2xl text-xs font-black uppercase text-white"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          SHIPPING INFO (?) MODAL
         ==================================================================== */}
      {shippingInfoOpen && (
        <div
          className="fixed inset-0 z-[90] bg-[#04123D]/84 flex items-center justify-center p-4 gb-smooth-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Free Shipping Info"
        >
          <div className="vauls-me-glass-card w-full max-w-sm rounded-3xl p-6 text-center space-y-4 relative gb-spring-modal">
            <button
              type="button"
              onClick={() => setShippingInfoOpen(false)}
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-[#1D4ED8]"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-14 h-14 rounded-2xl bg-blue-100 flex items-center justify-center mx-auto text-[#1D4ED8]">
              <HelpCircle className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-black text-[#08246E]">
                Free Philippine Shipping (₱0)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                When you reach 100/100 coins and submit your delivery address, shipping is 100% free nationwide (18–27 days estimated once confirmed).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShippingInfoOpen(false)}
              className="vauls-me-primary-pill w-full min-h-[42px] rounded-xl text-xs font-black text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          7-FIELD PHILIPPINE DELIVERY CLAIM MODAL (100/100 REACHED)
         ==================================================================== */}
      {claimModalOpen && (
        <div
          className="fixed inset-0 z-[92] bg-[#04123D]/86 flex items-end sm:items-center justify-center p-0 sm:p-4 gb-smooth-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Claim Your Free Cellphone"
        >
          <div className="vauls-me-glass-card w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 gb-spring-modal">
            <div className="flex items-center justify-between border-b border-blue-200/80 pb-3.5">
              <div>
                <h3 className="font-display text-lg font-black text-[#08246E] uppercase">
                  Claim Your Free Cellphone
                </h3>
                <p className="text-xs text-slate-600">
                  Enter your complete Philippine shipping details below.
                </p>
              </div>
              <button
                type="button"
                disabled={submittingClaim}
                onClick={() => setClaimModalOpen(false)}
                aria-label="Close"
                className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-extrabold text-[#08246E]">
                  {cellphoneGiveaway?.selectedProductName}
                </p>
                <p className="text-emerald-700 font-semibold">
                  Estimated Delivery: 18–27 days (once confirmed by fulfillment)
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[10px] uppercase text-slate-500">Shipping Fee</p>
                <p className="font-mono-num text-base font-black text-amber-700">₱0</p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSubmitClaimOrder(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={freeFullName}
                    onChange={(e) => setFreeFullName(e.target.value)}
                    placeholder="Juan Dela Cruz"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">
                    Contact Number *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={freeContactNumber}
                    onChange={(e) => setFreeContactNumber(e.target.value)}
                    placeholder="09171234567"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm font-mono-num text-[#08246E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#08246E] mb-1">
                  Complete Street Address *
                </label>
                <input
                  type="text"
                  required
                  maxLength={220}
                  value={freeCompleteAddress}
                  onChange={(e) => setFreeCompleteAddress(e.target.value)}
                  placeholder="123 Rizal St., Blk 4 Lot 9"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">Barangay *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={freeBarangay}
                    onChange={(e) => setFreeBarangay(e.target.value)}
                    placeholder="Barangay San Antonio"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">
                    City / Municipality *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={freeCity}
                    onChange={(e) => setFreeCity(e.target.value)}
                    placeholder="Makati City"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">Province *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={freeProvince}
                    onChange={(e) => setFreeProvince(e.target.value)}
                    placeholder="Metro Manila"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">ZIP Code *</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    pattern="\d{4}"
                    value={freeZipCode}
                    onChange={(e) => setFreeZipCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="1203"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm font-mono-num text-[#08246E]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingClaim}
                className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black uppercase tracking-wider text-sm flex items-center justify-center gap-2 shadow-lg"
              >
                {submittingClaim ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Placing Free Order...</span>
                  </>
                ) : (
                  <>
                    <Gift className="w-4 h-4" />
                    <span>CLAIM FREE PHONE (₱0)</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          ORDER CONFIRMED -> RETURN TO GIFTS HUB (BOTH GIFTS UNLOCKED AGAIN)
         ==================================================================== */}
      {orderConfirmed && (
        <div
          className="fixed inset-0 z-[95] bg-[#04123D]/88 flex items-center justify-center p-4 gb-smooth-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Free Cellphone Order Confirmed"
        >
          <div className="vauls-me-glass-card w-full max-w-md rounded-3xl p-6 text-center space-y-4 gb-spring-modal">
            <div className="w-16 h-16 rounded-full bg-emerald-100 border-2 border-emerald-400 flex items-center justify-center mx-auto">
              <PackageCheck className="w-8 h-8 text-emerald-600" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-700">
                Order Confirmed · ₱0 Free Shipping
              </p>
              <h3 className="font-display text-2xl font-black text-[#08246E]">
                {orderConfirmed.productName}
              </h3>
              <p className="text-xs text-slate-600">
                Reference:{' '}
                <strong className="font-mono-num text-[#1D4ED8]">
                  {orderConfirmed.referenceNumber}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setOrderConfirmed(null);
                setGiftsEntryMode('hub');
              }}
              className="vauls-me-primary-pill w-full min-h-[50px] rounded-2xl text-sm font-black uppercase tracking-wider text-white"
            >
              Back to Free Gifts
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
