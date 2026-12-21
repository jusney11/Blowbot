import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  emitVaulsBootstrapUpdate,
  getStoredVaulsSession,
  handleFirestoreError,
  saveStoredVaulsSession,
  type StoredVaulsCloudSession,
} from '../lib/firebase';
import {
  DEFAULT_ADMIN_SETTINGS,
  OFFICIAL_TELEGRAM_CHANNEL_URL,
  formatUsd,
  generateSafeId,
  getUtcMonthKey,
  getUtcWeekKey,
} from '../lib/format';
import {
  type AccountStatus,
  type ActiveWithdrawalMethod,
  type AdAccountDoc,
  type AdminSettingsDoc,
  type DailyBonusRecordDoc,
  type FeaturedTaskFailedStep,
  type FeaturedTaskProgressDoc,
  type FeaturedTaskRewardBreakdown,
  type NotificationDoc,
  OperationType,
  type PayoutProfileDoc,
  type PreSpinOutcome,
  type ProfileDoc,
  type ReferralRecordDoc,
  type SpinAccountDoc,
  type TaskCategory,
  type TaskDoc,
  type TaskSubmissionDoc,
  type TransactionDoc,
  type UserDoc,
  type WalletDoc,
  type WheelSpinRecordDoc,
  type UserStoryDoc,
  type DirectMessageDoc,
  type PublicUserAccountSummary,
  type FriendRequestDoc,
  type MessageThreadSummary,
  type WithdrawalMethod,
  type WithdrawalPayoutDetailsDoc,
  type WithdrawalRequestDoc,
  type WithdrawalSettingsDoc,
  type WithdrawalStatus,
  type CampaignStateDoc,
  type CellphoneGiveawayStateDoc,
  type CellphonePointTransactionDoc,
  type ShopProductDoc,
  type ShopRedemptionDoc,
  type ShopRedemptionStatus,
  type SpinBalanceDoc,
  type TemuAdminSubmissionDoc,
  type CustomerServiceMessage,
  type CustomerServiceThreadInfo,
} from '../types/vauls';

export interface VaulsBootstrapPayload {
  userDoc: UserDoc | null;
  profileDoc: ProfileDoc | null;
  walletDoc: WalletDoc | null;
  adAccountDoc: AdAccountDoc | null;
  spinAccountDoc: SpinAccountDoc | null;
  payoutProfileDoc: PayoutProfileDoc | null;
  settings: AdminSettingsDoc;
  withdrawalSettings: WithdrawalSettingsDoc;
  tasks: TaskDoc[];
  leaderboardProfiles: ProfileDoc[];
  slotCompletions: Array<{
    slotDocId: string;
    uid: string;
    slotNumber: number;
    sessionId: string;
    selectedAdUrl: string;
    rewardCents: number;
    createdAt?: unknown;
  }>;
  transactions: TransactionDoc[];
  notifications: NotificationDoc[];
  dailyClaims: DailyBonusRecordDoc[];
  submissions: TaskSubmissionDoc[];
  withdrawals: WithdrawalRequestDoc[];
  wheelSpins: WheelSpinRecordDoc[];
  referralsInvited: ReferralRecordDoc[];
  shopRedemptions?: ShopRedemptionDoc[];
  featuredTaskProgress?: FeaturedTaskProgressDoc | null;
  campaignState?: CampaignStateDoc | null;
  spinBalance?: SpinBalanceDoc | null;
  wheelPayoutHistory?: Array<{
    id: string;
    amountCents: number;
    completedAtMs: number;
    completedAtIso: string;
  }>;
  wheelRoundResetAtMs?: number;
  coinsBalance?: number;
  challengeState?: {
    completed: Record<string, number>;
    timers: Record<string, number>;
  };
  minesState?: {
    freeBetsRemaining: number;
    totalGames: number;
    totalWins: number;
    activeGame: {
      gameId: string;
      betCoins: number;
      usedFreeBet: boolean;
      revealedIndices: number[];
      bombIndices?: number[];
      status: 'active' | 'cashed_out' | 'busted';
      multiplier: number;
      winCoins: number;
      nextMultiplier: number;
    } | null;
  };
  cellphoneGiveaway?: CellphoneGiveawayStateDoc | null;
  pointTransactions?: CellphonePointTransactionDoc[];
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const cloudSession = getStoredVaulsSession();
  if (cloudSession?.sessionToken) {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cloudSession.sessionToken}`,
    };
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

// ============================================================================
// 1. CLOUD ACCOUNT REGISTRATION, CROSS-DEVICE LOGIN & PASSWORD MANAGEMENT
// ============================================================================

export async function registerCloudAccount(params: {
  phoneNumber?: string;
  fullName?: string;
  username?: string;
  email?: string;
  password: string;
  referralCode?: string;
  fromReferralLink?: boolean;
}): Promise<{ session: StoredVaulsCloudSession; bootstrap: VaulsBootstrapPayload }> {
  let resp: Response;
  try {
    const cleanRef = (params.referralCode || '').trim().toUpperCase();
    resp = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phoneNumber: (params.phoneNumber || '').trim(),
        fullName: (params.fullName || '').trim(),
        username: (params.username || '').trim().replace(/^@/, ''),
        email: (params.email || '').trim().toLowerCase(),
        password: params.password,
        referralCode: cleanRef,
        fromReferralLink: Boolean(params.fromReferralLink && cleanRef.length >= 3),
      }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your connection and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    sessionToken?: string;
    authUser?: {
      uid: string;
      email: string;
      displayName: string;
      username: string;
    };
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.sessionToken || !data.authUser || !data.bootstrap) {
    throw new Error(data.error || 'Unable to create account right now. Please try again.');
  }

  const session: StoredVaulsCloudSession = {
    sessionToken: data.sessionToken,
    uid: data.authUser.uid,
    email: data.authUser.email,
    displayName: data.authUser.displayName,
    username: data.authUser.username,
    authMode: 'vauls',
  };

  saveStoredVaulsSession(session, data.bootstrap, true);
  return { session, bootstrap: data.bootstrap };
}

export async function loginCloudAccount(params: {
  identifier: string;
  password: string;
  stayLoggedIn?: boolean;
}): Promise<{ session: StoredVaulsCloudSession; bootstrap: VaulsBootstrapPayload }> {
  let resp: Response;
  try {
    resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: params.identifier.trim(),
        password: params.password,
      }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your connection and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    sessionToken?: string;
    authUser?: {
      uid: string;
      email: string;
      displayName: string;
      username: string;
    };
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.sessionToken || !data.authUser || !data.bootstrap) {
    throw new Error(data.error || 'Incorrect phone number, username, or password.');
  }

  const session: StoredVaulsCloudSession = {
    sessionToken: data.sessionToken,
    uid: data.authUser.uid,
    email: data.authUser.email,
    displayName: data.authUser.displayName,
    username: data.authUser.username,
    authMode: 'vauls',
  };

  saveStoredVaulsSession(session, data.bootstrap, params.stayLoggedIn !== false);
  return { session, bootstrap: data.bootstrap };
}

export async function changeCloudAccountPassword(params: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to update password.');
  }
}

export interface PhonePasswordResetInitResult {
  ok: true;
  deliveryMethod: 'firebase_phone' | 'sms_gateway';
  providerName?: string;
  canonicalPhone: string;
  maskedPhone: string;
  challengeId?: string;
  expiresInSeconds?: number;
}

export async function initPhonePasswordReset(
  phoneNumber: string
): Promise<PhonePasswordResetInitResult> {
  let resp: Response;
  try {
    resp = await fetch('/api/auth/forgot-password/phone-init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phoneNumber.trim() }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your internet and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as Partial<PhonePasswordResetInitResult> & {
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.deliveryMethod || !data.canonicalPhone) {
    throw new Error(data.error || 'Unable to initiate SMS verification right now.');
  }
  return data as PhonePasswordResetInitResult;
}

export async function completePhonePasswordReset(params: {
  phoneNumber: string;
  newPassword: string;
  firebaseIdToken?: string;
  challengeId?: string;
  otpCode?: string;
}): Promise<{ ok: true; message: string }> {
  let resp: Response;
  try {
    resp = await fetch('/api/auth/forgot-password/phone-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phoneNumber: params.phoneNumber.trim(),
        newPassword: params.newPassword,
        firebaseIdToken: params.firebaseIdToken,
        challengeId: params.challengeId,
        otpCode: params.otpCode,
      }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your internet and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to reset password. Please check your code and try again.');
  }
  return {
    ok: true,
    message: data.message || 'Your password has been updated. You can now log in.',
  };
}

export interface GmailPasswordResetInitResult {
  ok: true;
  method: 'google_verify' | 'email_code';
  maskedEmail: string;
  canonicalPhone: string;
  challengeId?: string;
}

export async function bindRecoveryGmail(recoveryEmail: string): Promise<{
  ok: true;
  recoveryEmail: string;
  bootstrap: VaulsBootstrapPayload;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/auth/bind-recovery-email', {
    method: 'POST',
    headers,
    body: JSON.stringify({ recoveryEmail: recoveryEmail.trim().toLowerCase() }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    recoveryEmail?: string;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.recoveryEmail || !data.bootstrap) {
    throw new Error(data.error || 'Unable to bind Gmail right now. Please try again.');
  }
  emitVaulsBootstrapUpdate(data.bootstrap);
  return {
    ok: true,
    recoveryEmail: data.recoveryEmail,
    bootstrap: data.bootstrap,
  };
}

export async function initGmailPasswordReset(
  identifier: string
): Promise<GmailPasswordResetInitResult> {
  let resp: Response;
  try {
    resp = await fetch('/api/auth/forgot-password/gmail-init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: identifier.trim() }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your internet and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as Partial<GmailPasswordResetInitResult> & {
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.method || !data.maskedEmail) {
    throw new Error(data.error || 'Unable to locate recovery Gmail for this account.');
  }
  return data as GmailPasswordResetInitResult;
}

export async function verifyGmailRecoveryToken(params: {
  identifier: string;
  googleIdToken: string;
}): Promise<{ ok: true; verifiedEmail: string }> {
  let resp: Response;
  try {
    resp = await fetch('/api/auth/forgot-password/gmail-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: params.identifier.trim(),
        googleIdToken: params.googleIdToken,
      }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your internet and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    verifiedEmail?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.verifiedEmail) {
    throw new Error(data.error || 'Google verification failed. Please select your bound Gmail.');
  }
  return { ok: true, verifiedEmail: data.verifiedEmail };
}

export async function completeGmailPasswordReset(params: {
  identifier: string;
  newPassword: string;
  googleIdToken?: string;
  challengeId?: string;
  otpCode?: string;
}): Promise<{ ok: true; message: string }> {
  let resp: Response;
  try {
    resp = await fetch('/api/auth/forgot-password/gmail-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: params.identifier.trim(),
        newPassword: params.newPassword,
        googleIdToken: params.googleIdToken,
        challengeId: params.challengeId,
        otpCode: params.otpCode,
      }),
    });
  } catch {
    throw new Error('Network connection interrupted. Please check your internet and try again.');
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to reset password right now. Please try again.');
  }
  return {
    ok: true,
    message: data.message || 'Your BlowBot password has been updated. You can now log in.',
  };
}

export async function fetchVaulsBootstrap(): Promise<VaulsBootstrapPayload> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/bootstrap', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.bootstrap) {
    throw new Error(data.error || 'Unable to load account workspace.');
  }
  return data.bootstrap;
}

export async function verifyServerAdminAccess(): Promise<boolean> {
  try {
    const headers = await getBearerHeader();
    const resp = await fetch('/api/admin/verify', { headers });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { isAdmin?: boolean };
    return Boolean(data.isAdmin);
  } catch {
    return false;
  }
}

export async function fetchServerAdConfig(): Promise<{ envAdUnitPath: string }> {
  try {
    const resp = await fetch('/api/ads/config');
    if (!resp.ok) return { envAdUnitPath: '' };
    const data = (await resp.json()) as { envAdUnitPath?: string };
    return { envAdUnitPath: (data.envAdUnitPath || '').trim() };
  } catch {
    return { envAdUnitPath: '' };
  }
}

function computeNextProfileTotals(
  existingProfile: ProfileDoc,
  newTotalEarningsCents: number,
  addedCents: number
): {
  totalEligibleEarningsCents: number;
  weeklyEarningsCents: number;
  monthlyEarningsCents: number;
  weekKey: string;
  monthKey: string;
} {
  const currentWeek = getUtcWeekKey();
  const currentMonth = getUtcMonthKey();
  const baseWeekly = existingProfile.weekKey === currentWeek ? existingProfile.weeklyEarningsCents : 0;
  const baseMonthly =
    existingProfile.monthKey === currentMonth ? existingProfile.monthlyEarningsCents : 0;

  return {
    totalEligibleEarningsCents: newTotalEarningsCents,
    weeklyEarningsCents: Math.max(0, baseWeekly + addedCents),
    monthlyEarningsCents: Math.max(0, baseMonthly + addedCents),
    weekKey: currentWeek,
    monthKey: currentMonth,
  };
}

export interface OnboardingInput {
  fullName: string;
  username: string;
  referralCodeUsed?: string;
  fromReferralLink?: boolean;
}

export async function completeAccountOnboarding(
  input: OnboardingInput,
  _settings: AdminSettingsDoc = DEFAULT_ADMIN_SETTINGS
): Promise<void> {
  const headers = await getBearerHeader();
  const cleanRef = (input.referralCodeUsed || '').trim().toUpperCase();
  const resp = await fetch('/api/vauls/onboard-google', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fullName: input.fullName.trim(),
      username: input.username.trim().replace(/^@/, ''),
      referralCode: cleanRef,
      fromReferralLink: Boolean(input.fromReferralLink && cleanRef.length >= 3),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to activate account right now.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export async function bindReferralCode(
  referralCode: string
): Promise<{ ok: boolean; inviterCode: string }> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/referrals/bind', {
    method: 'POST',
    headers,
    body: JSON.stringify({ referralCode: referralCode.trim() }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    inviterCode?: string;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to apply referral code.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  return { ok: true, inviterCode: data.inviterCode || referralCode };
}

export async function claimPendingVerifiedReferralsForInviter(
  inviterUid: string,
  uncreditedRecords: ReferralRecordDoc[]
): Promise<{ watchAdsTotal: number; cashCentsTotal: number }> {
  if (getStoredVaulsSession()) {
    // Cloud accounts settle referral bonuses atomically on the server during signup
    return { watchAdsTotal: 0, cashCentsTotal: 0 };
  }
  let creditedWatchAdsTotal = 0;
  let creditedCashCentsTotal = 0;
  for (const item of uncreditedRecords) {
    if (item.creditedToWallet || item.status !== 'verified' || item.inviterUid !== inviterUid) {
      continue;
    }
    try {
      let grantedThisRef = 0;
      let cashThisRef = 0;
      await runTransaction(db, async (tx) => {
        const refDocRef = doc(db, 'referral_records', item.referredUid);
        const walletRef = doc(db, 'wallets', inviterUid);
        const profileRef = doc(db, 'profiles', inviterUid);
        const adAccountRef = doc(db, 'ad_accounts', inviterUid);

        const [refSnap, walletSnap, profileSnap, adAccountSnap] = await Promise.all([
          tx.get(refDocRef),
          tx.get(walletRef),
          tx.get(profileRef),
          tx.get(adAccountRef),
        ]);

        if (!refSnap.exists() || !walletSnap.exists() || !profileSnap.exists()) return;
        const freshRef = refSnap.data() as ReferralRecordDoc;
        if (freshRef.creditedToWallet || freshRef.status !== 'verified') return;

        const wallet = walletSnap.data() as WalletDoc;
        const profile = profileSnap.data() as ProfileDoc;
        const reward = Math.max(0, Math.min(200, Number(freshRef.cashRewardCents || 0)));
        const bonusAds = Math.max(1, Math.min(3, Number(freshRef.bonusAdsGranted || 1)));
        const adLabel = bonusAds === 1 ? 'Watch Ad' : 'Watch Ads';
        const tokenLabel = bonusAds === 1 ? 'token' : 'tokens';
        const nextTotalEarnings = wallet.totalEarningsCents + reward;
        const nextProfile = computeNextProfileTotals(profile, nextTotalEarnings, reward);
        const txId = generateSafeId('tx');

        tx.update(refDocRef, {
          creditedToWallet: true,
          updatedAt: serverTimestamp(),
        });

        tx.update(walletRef, {
          availableBalanceCents: wallet.availableBalanceCents + reward,
          totalEarningsCents: nextTotalEarnings,
          referralEarningsCents: wallet.referralEarningsCents + reward,
          bonusAdSlots: wallet.bonusAdSlots + bonusAds,
          totalInvited: wallet.totalInvited + 1,
          successfulReferrals: wallet.successfulReferrals + 1,
          lastCreditedReferralUid: freshRef.referredUid,
          updatedAt: serverTimestamp(),
        });

        if (adAccountSnap.exists()) {
          const adAcct = adAccountSnap.data() as AdAccountDoc;
          tx.update(adAccountRef, {
            availableTokens: adAcct.availableTokens + bonusAds,
            totalTokensEarned: adAcct.totalTokensEarned + bonusAds,
            lastReferralTokenUid: freshRef.referredUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(adAccountRef, {
            uid: inviterUid,
            availableTokens: bonusAds,
            totalTokensEarned: bonusAds,
            totalTokensUsed: 0,
            freeTokensClaimed: false,
            completedSlotsCount: 0,
            totalSlots: 1000,
            lastSessionId: '',
            lastReferralTokenUid: freshRef.referredUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (reward > 0) {
          tx.update(profileRef, {
            ...nextProfile,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'transactions', txId), {
          txId,
          uid: inviterUid,
          type: 'referral_bonus',
          direction: 'credit',
          amountCents: reward,
          status: 'completed',
          title:
            reward > 0
              ? `Referral Bonus (+${formatUsd(reward)} & +${bonusAds} ${adLabel})`
              : `Referral Bonus (+${bonusAds} ${adLabel})`,
          description:
            reward > 0
              ? `@${freshRef.referredUsername} registered via your referral link! +${formatUsd(reward)} PHP credits & +${bonusAds} Watch Ads ${tokenLabel} added.`
              : `@${freshRef.referredUsername} registered via your referral link! +${bonusAds} Watch Ads ${tokenLabel} added.`,
          referenceId: freshRef.referredUid,
          createdAt: serverTimestamp(),
        });
        grantedThisRef = bonusAds;
        cashThisRef = reward;
      });
      creditedWatchAdsTotal += grantedThisRef;
      creditedCashCentsTotal += cashThisRef;
    } catch {
      // ignore non-critical client referral sync skip
    }
  }
  return { watchAdsTotal: creditedWatchAdsTotal, cashCentsTotal: creditedCashCentsTotal };
}

export async function claimDailyStreakBonus(
  _uid: string,
  _settings: AdminSettingsDoc
): Promise<{ streakDay: number; rewardCents: number; rewardSpins: number }> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/daily-bonus', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    streakDay?: number;
    rewardCents?: number;
    rewardSpins?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || typeof data.streakDay !== 'number' || typeof data.rewardCents !== 'number') {
    throw new Error(data.error || 'Unable to claim Daily Bonus right now.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  return {
    streakDay: data.streakDay,
    rewardCents: data.rewardCents,
    rewardSpins: Number(data.rewardSpins || 0),
  };
}

export async function startServerAdSession(
  adUnitPath: string,
  minWatchSec: number
): Promise<{ nonce: string; startedAtMs: number; minWatchSec: number; signature: string }> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/ads/session/start', {
    method: 'POST',
    headers,
    body: JSON.stringify({ adUnitPath, minWatchSec }),
  });
  const data = (await resp.json()) as {
    nonce?: string;
    startedAtMs?: number;
    minWatchSec?: number;
    signature?: string;
    error?: string;
  };
  if (!resp.ok || !data.nonce || !data.startedAtMs || !data.signature) {
    throw new Error(data.error || 'Could not start advertisement verification session.');
  }
  return {
    nonce: data.nonce,
    startedAtMs: data.startedAtMs,
    minWatchSec: data.minWatchSec || minWatchSec,
    signature: data.signature,
  };
}

export async function completeAndCreditVerifiedAd(params: {
  uid: string;
  adUnitPath: string;
  nonce: string;
  startedAtMs: number;
  signature: string;
  gptRewardGranted: boolean;
  settings: AdminSettingsDoc;
}): Promise<{ rewardCents: number }> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/ads/session/complete', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      nonce: params.nonce,
      adUnitPath: params.adUnitPath,
      startedAtMs: params.startedAtMs,
      signature: params.signature,
      gptRewardGranted: params.gptRewardGranted,
      minRewardCents: params.settings.minAdRewardCents,
      maxRewardCents: params.settings.maxAdRewardCents,
    }),
  });
  const verified = (await resp.json()) as {
    verified?: boolean;
    rewardCents?: number;
    error?: string;
  };
  if (!resp.ok || !verified.verified || !verified.rewardCents) {
    throw new Error(verified.error || 'Ad completion verification failed.');
  }
  return { rewardCents: verified.rewardCents };
}

export async function claimWelcomeFreeWatchAdTokens(_uid: string): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/claim-free-tokens', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Could not claim free Watch Ads tokens.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export interface ActiveSlotAdSession {
  sessionId: string;
  slotNumber: number;
  selectedAdUrl: string;
  startedAtMs: number;
  signature: string;
}

export interface WatchAdStartError extends Error {
  status?: number;
  cooldownRemainingSec?: number;
  cooldownEndsAtMs?: number;
  dailyLimitReached?: boolean;
}

export async function startWatchAdSlotSession(
  _uid: string,
  slotNumber: number,
  preferredAdUrl?: string,
  clientClickedAtMs?: number
): Promise<ActiveSlotAdSession> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/watch-ad/start', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      slotNumber,
      selectedAdUrl: preferredAdUrl,
      clientClickedAtMs,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    sessionId?: string;
    slotNumber?: number;
    selectedAdUrl?: string;
    startedAtMs?: number;
    signature?: string;
    error?: string;
    cooldownRemainingSec?: number;
    cooldownEndsAtMs?: number;
    dailyLimitReached?: boolean;
  };

  if (
    !resp.ok ||
    !data.sessionId ||
    !data.slotNumber ||
    !data.selectedAdUrl ||
    !data.startedAtMs ||
    !data.signature
  ) {
    const err = new Error(
      data.error || 'Could not start Watch Ad slot session.'
    ) as WatchAdStartError;
    err.status = resp.status;
    if (typeof data.cooldownRemainingSec === 'number') {
      err.cooldownRemainingSec = data.cooldownRemainingSec;
    }
    if (typeof data.cooldownEndsAtMs === 'number') {
      err.cooldownEndsAtMs = data.cooldownEndsAtMs;
    }
    if (data.dailyLimitReached) {
      err.dailyLimitReached = true;
    }
    throw err;
  }

  return {
    sessionId: data.sessionId,
    slotNumber: data.slotNumber,
    selectedAdUrl: data.selectedAdUrl,
    startedAtMs: data.startedAtMs,
    signature: data.signature,
  };
}

export async function markWatchAdSessionStatus(
  _sessionId: string,
  _status: 'opened' | 'awaiting_postback'
): Promise<void> {
  // Handled server-side inside /api/vauls/watch-ad/start & /complete
}

export async function completeWatchAdSlotSession(params: {
  uid: string;
  session: ActiveSlotAdSession;
  settings: AdminSettingsDoc;
}): Promise<{
  verified: boolean;
  rewardCents: number;
  remainingMs?: number;
  cooldownSeconds?: number;
  cooldownEndsAtMs?: number;
  message: string;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/watch-ad/complete', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sessionId: params.session.sessionId,
      slotNumber: params.session.slotNumber,
      selectedAdUrl: params.session.selectedAdUrl,
      startedAtMs: params.session.startedAtMs,
      signature: params.session.signature,
      minRewardCents: params.settings.minAdRewardCents,
      maxRewardCents: params.settings.maxAdRewardCents,
    }),
  });

  const result = (await resp.json().catch(() => ({}))) as {
    verified?: boolean;
    alreadyCredited?: boolean;
    reason?: string;
    remainingMs?: number;
    cooldownSeconds?: number;
    cooldownEndsAtMs?: number;
    message?: string;
    rewardCents?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };

  if (!resp.ok) {
    const err = new Error(result.error || 'Ad session verification failed.');
    (err as Error & { status?: number }).status = resp.status;
    throw err;
  }

  if (!result.verified || typeof result.rewardCents !== 'number' || result.rewardCents <= 0) {
    return {
      verified: false,
      rewardCents: 0,
      remainingMs: result.remainingMs,
      message: result.message || 'Completing 5-second ad verification...',
    };
  }

  if (result.bootstrap) {
    emitVaulsBootstrapUpdate(result.bootstrap);
  }

  return {
    verified: true,
    rewardCents: result.rewardCents,
    cooldownSeconds: result.cooldownSeconds,
    cooldownEndsAtMs: result.cooldownEndsAtMs,
    message: '',
  };
}

export async function fetchAndSyncAdminPostbackConfig(): Promise<{
  postbackUrlTemplate: string;
  adUrls: string[];
} | null> {
  if (!auth.currentUser) return null;
  try {
    const headers = await getBearerHeader();
    const resp = await fetch('/api/admin/postback-config', { headers });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      postbackUrlTemplate?: string;
      verifierSecret?: string;
      adUrls?: string[];
    };

    if (data.verifierSecret && data.verifierSecret.length >= 32) {
      try {
        await setDoc(doc(db, 'internal_config', 'ad_verifier'), {
          secretToken: data.verifierSecret,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-bootstrapped secondary admins cannot write internal_config; safe to ignore
      }
    }

    return {
      postbackUrlTemplate: data.postbackUrlTemplate || '',
      adUrls: data.adUrls || [],
    };
  } catch {
    return null;
  }
}

export async function startTaskForUser(
  _uid: string,
  _username: string,
  task: TaskDoc
): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/tasks/start', {
    method: 'POST',
    headers,
    body: JSON.stringify({ taskId: task.taskId }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
  };
  if (resp.ok && data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export async function submitTaskProofForUser(params: {
  uid: string;
  username: string;
  task: TaskDoc;
  proofText: string;
  proofImageDataUrl: string;
}): Promise<void> {
  const cleanProofText = params.proofText.trim().slice(0, 950);
  const cleanImage = params.proofImageDataUrl.trim();

  if (cleanProofText.length < 3 && !cleanImage) {
    throw new Error('Please enter proof details or upload a verification screenshot.');
  }

  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/tasks/submit', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      taskId: params.task.taskId,
      proofText: cleanProofText || 'Screenshot proof attached',
      proofImageDataUrl: cleanImage,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Could not submit task proof right now.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export async function submitWithdrawalRequest(params: {
  uid: string;
  username: string;
  method: WithdrawalMethod;
  accountName: string;
  accountNumber: string;
  amountCents: number;
  minWithdrawalCents: number;
  hasActivePendingWithdrawal?: boolean;
}): Promise<string> {
  if (!Number.isInteger(params.amountCents) || params.amountCents < 50000) {
    throw new Error('Minimum withdrawal amount is ₱500.00.');
  }
  return generateSafeId('wd');
}

export async function updateUserProfileAndAvatar(params: {
  uid: string;
  fullName: string;
  avatarUrl: string;
}): Promise<void> {
  const cleanName = params.fullName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Display name must be at least 2 characters.');
  }
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/profile/update', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fullName: cleanName,
      avatarUrl: params.avatarUrl.slice(0, 58000),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to update profile right now.');
  }
  const existingSession = getStoredVaulsSession();
  if (existingSession) {
    saveStoredVaulsSession({ ...existingSession, displayName: cleanName });
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export async function updateNotificationsPreference(_uid: string, enabled: boolean): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/notifications/preference', {
    method: 'POST',
    headers,
    body: JSON.stringify({ enabled }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to update notification preference.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export async function markNotificationAsRead(notifId: string): Promise<void> {
  try {
    const headers = await getBearerHeader();
    await fetch('/api/vauls/notifications/read', {
      method: 'POST',
      headers,
      body: JSON.stringify({ notifId }),
    });
  } catch {
    // Non-blocking read state update
  }
}

export async function markAllNotificationsAsRead(unreadIds: string[]): Promise<void> {
  if (unreadIds.length === 0) return;
  try {
    const headers = await getBearerHeader();
    await fetch('/api/vauls/notifications/read', {
      method: 'POST',
      headers,
      body: JSON.stringify({ notifIds: unreadIds.slice(0, 50) }),
    });
  } catch {
    // Non-blocking read state update
  }
}

// ============================================================================
// ADMINISTRATOR ACTIONS (Protected by Server Verification + Firestore isAdmin)
// ============================================================================

export async function adminSeedDefaultTasks(adminUid: string): Promise<void> {
  const starterTasks: Array<{
    taskId: string;
    title: string;
    description: string;
    instructions: string;
    category: TaskCategory;
    targetUrl: string;
    rewardCents: number;
  }> = [
    {
      taskId: 'task_telegram_community',
      title: 'Follow our Telegram',
      description: 'Join our Telegram channel and stay updated.',
      instructions:
        '1. Open the official BlowBot Telegram announcement channel.\n2. Tap Join Channel.\n3. Take a clear screenshot showing you have joined and upload it below with your Telegram @username.',
      category: 'telegram',
      targetUrl: OFFICIAL_TELEGRAM_CHANNEL_URL,
      rewardCents: 50,
    },
    {
      taskId: 'task_facebook_page',
      title: 'Like our Facebook Page',
      description: 'Like our Facebook page.',
      instructions:
        '1. Visit our official Facebook community page.\n2. Like and Follow the page.\n3. Upload a screenshot showing the Liked status along with your profile name.',
      category: 'facebook',
      targetUrl: 'https://facebook.com',
      rewardCents: 50,
    },
    {
      taskId: 'task_download_partner_app',
      title: 'Download App',
      description: 'Download and install the app.',
      instructions:
        '1. Visit the partner app listing link.\n2. Download, install, and open the application.\n3. Capture a screenshot of the home screen inside the app and submit it for verification.',
      category: 'download',
      targetUrl: 'https://play.google.com',
      rewardCents: 100,
    },
    {
      taskId: 'task_watch_promo_video',
      title: 'Watch 1 Minute Video',
      description: 'Watch the video until the end.',
      instructions:
        '1. Open the featured 1-minute tutorial video.\n2. Watch the entire video until the end.\n3. Upload a screenshot showing the completed progress bar.',
      category: 'video',
      targetUrl: 'https://youtube.com',
      rewardCents: 50,
    },
  ];

  try {
    const batch = writeBatch(db);
    for (const item of starterTasks) {
      const taskRef = doc(db, 'tasks', item.taskId);
      const snap = await getDoc(taskRef);
      if (snap.exists()) {
        batch.update(taskRef, {
          title: item.title,
          description: item.description,
          instructions: item.instructions,
          category: item.category,
          targetUrl: item.targetUrl,
          rewardCents: item.rewardCents,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(taskRef, {
          ...item,
          isActive: true,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tasks');
  }
}

export async function adminCreateOrUpdateTask(params: {
  taskId?: string;
  title: string;
  description: string;
  instructions: string;
  category: TaskCategory;
  targetUrl: string;
  rewardCents: number;
  isActive: boolean;
  adminUid: string;
}): Promise<void> {
  const id = params.taskId || generateSafeId('task');
  try {
    if (params.taskId) {
      await updateDoc(doc(db, 'tasks', id), {
        title: params.title.trim().slice(0, 120),
        description: params.description.trim().slice(0, 400),
        instructions: params.instructions.trim().slice(0, 1500),
        category: params.category,
        targetUrl: params.targetUrl.trim().slice(0, 500),
        rewardCents: Math.max(5, Math.round(params.rewardCents)),
        isActive: params.isActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tasks', id), {
        taskId: id,
        title: params.title.trim().slice(0, 120),
        description: params.description.trim().slice(0, 400),
        instructions: params.instructions.trim().slice(0, 1500),
        category: params.category,
        targetUrl: params.targetUrl.trim().slice(0, 500),
        rewardCents: Math.max(5, Math.round(params.rewardCents)),
        isActive: params.isActive,
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tasks/${id}`);
  }
}

export async function adminReviewTaskSubmission(params: {
  submissionId: string;
  decision: 'approved' | 'rejected';
  rejectionReason?: string;
}): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const subRef = doc(db, 'task_submissions', params.submissionId);
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) throw new Error('Submission not found.');
      const sub = subSnap.data() as {
        uid: string;
        taskTitle: string;
        rewardCents: number;
        status: string;
      };

      if (sub.status !== 'pending') {
        throw new Error('Only pending submissions can be reviewed.');
      }

      const walletRef = doc(db, 'wallets', sub.uid);
      const profileRef = doc(db, 'profiles', sub.uid);
      const [walletSnap, profileSnap] = await Promise.all([
        tx.get(walletRef),
        tx.get(profileRef),
      ]);
      if (!walletSnap.exists() || !profileSnap.exists()) {
        throw new Error('Target user wallet or profile missing.');
      }

      const wallet = walletSnap.data() as WalletDoc;
      const profile = profileSnap.data() as ProfileDoc;
      const notifId = generateSafeId('ntf');

      if (params.decision === 'approved') {
        const nextTotal = wallet.totalEarningsCents + sub.rewardCents;
        const nextProfile = computeNextProfileTotals(profile, nextTotal, sub.rewardCents);
        const txId = generateSafeId('tx');

        tx.update(subRef, {
          status: 'approved',
          rejectionReason: '',
          updatedAt: serverTimestamp(),
        });

        tx.update(walletRef, {
          availableBalanceCents: wallet.availableBalanceCents + sub.rewardCents,
          totalEarningsCents: nextTotal,
          pendingEarningsCents: Math.max(0, wallet.pendingEarningsCents - sub.rewardCents),
          updatedAt: serverTimestamp(),
        });

        tx.update(profileRef, {
          ...nextProfile,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'transactions', txId), {
          txId,
          uid: sub.uid,
          type: 'task_reward',
          direction: 'credit',
          amountCents: sub.rewardCents,
          status: 'completed',
          title: `Task Approved: ${sub.taskTitle}`.slice(0, 120),
          description: 'Verified task completion reward credited',
          referenceId: params.submissionId,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'notifications', notifId), {
          notifId,
          uid: sub.uid,
          type: 'task_approved',
          title: 'Task Approved!',
          message: `Your submission for "${sub.taskTitle}" was approved. ${formatUsd(
            sub.rewardCents
          )} added to your wallet!`,
          isRead: false,
          amountCents: sub.rewardCents,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const reason = (params.rejectionReason || 'Proof did not match task instructions.').trim().slice(0, 500);
        tx.update(subRef, {
          status: 'rejected',
          rejectionReason: reason,
          updatedAt: serverTimestamp(),
        });

        tx.update(walletRef, {
          pendingEarningsCents: Math.max(0, wallet.pendingEarningsCents - sub.rewardCents),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'notifications', notifId), {
          notifId,
          uid: sub.uid,
          type: 'task_rejected',
          title: 'Task Submission Needs Attention',
          message: `"${sub.taskTitle}" was not approved: ${reason}. You may resubmit valid proof.`,
          isRead: false,
          amountCents: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `task_submissions/${params.submissionId}`);
  }
}

export async function adminUpdateWithdrawalStatus(params: {
  withdrawalId: string;
  nextStatus: WithdrawalStatus;
  adminNote: string;
}): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const wdRef = doc(db, 'withdrawal_requests', params.withdrawalId);
      const wdSnap = await tx.get(wdRef);
      if (!wdSnap.exists()) throw new Error('Withdrawal request not found.');
      const wd = wdSnap.data() as {
        uid: string;
        method: WithdrawalMethod;
        accountNumber: string;
        amountCents: number;
        status: WithdrawalStatus;
      };

      if (wd.status === 'rejected' || wd.status === 'paid') {
        throw new Error(`This withdrawal is already finalized as "${wd.status}".`);
      }

      const walletRef = doc(db, 'wallets', wd.uid);
      const walletSnap = await tx.get(walletRef);
      if (!walletSnap.exists()) throw new Error('User wallet not found.');
      const wallet = walletSnap.data() as WalletDoc;

      const cleanNote = params.adminNote.trim().slice(0, 500);
      tx.update(wdRef, {
        status: params.nextStatus,
        adminNote: cleanNote,
        updatedAt: serverTimestamp(),
      });

      const notifId = generateSafeId('ntf');

      if (params.nextStatus === 'rejected') {
        const txId = generateSafeId('tx');
        tx.update(walletRef, {
          availableBalanceCents: wallet.availableBalanceCents + wd.amountCents,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'transactions', txId), {
          txId,
          uid: wd.uid,
          type: 'withdrawal_refund',
          direction: 'credit',
          amountCents: wd.amountCents,
          status: 'rejected',
          title: `${wd.method} Withdrawal Refunded`,
          description: cleanNote || 'Withdrawal rejected; full amount restored to Available Balance.',
          referenceId: params.withdrawalId,
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'notifications', notifId), {
          notifId,
          uid: wd.uid,
          type: 'withdrawal_rejected',
          title: 'Withdrawal Request Rejected',
          message: `Your ${formatUsd(wd.amountCents)} ${wd.method} withdrawal was rejected (${
            cleanNote || 'invalid account details'
          }). Funds have been restored to your wallet.`,
          isRead: false,
          amountCents: wd.amountCents,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (params.nextStatus === 'paid') {
        const txId = generateSafeId('tx');
        tx.update(walletRef, {
          totalWithdrawnCents: wallet.totalWithdrawnCents + wd.amountCents,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'transactions', txId), {
          txId,
          uid: wd.uid,
          type: 'withdrawal_paid',
          direction: 'debit',
          amountCents: wd.amountCents,
          status: 'completed',
          title: `${wd.method} Payout Sent`,
          description: `Disbursed ${formatUsd(wd.amountCents)} to ${wd.method} (${wd.accountNumber})`,
          referenceId: params.withdrawalId,
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'notifications', notifId), {
          notifId,
          uid: wd.uid,
          type: 'withdrawal_approved',
          title: 'Withdrawal Paid!',
          message: `Your ${formatUsd(wd.amountCents)} payout via ${wd.method} has been completed.`,
          isRead: false,
          amountCents: wd.amountCents,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (params.nextStatus === 'approved') {
        tx.set(doc(db, 'notifications', notifId), {
          notifId,
          uid: wd.uid,
          type: 'withdrawal_approved',
          title: 'Withdrawal Approved',
          message: `Your ${formatUsd(wd.amountCents)} ${wd.method} withdrawal is approved and queued for payout.`,
          isRead: false,
          amountCents: wd.amountCents,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawal_requests/${params.withdrawalId}`);
  }
}

export async function adminSetUserStatus(targetUid: string, nextStatus: AccountStatus): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'profiles', targetUid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminSaveSettings(
  adminUid: string,
  settings: Omit<AdminSettingsDoc, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'admin_settings', 'global');
  try {
    const existing = await getDoc(ref);
    const payload = {
      dailyAdLimit: Math.max(1, Math.min(100, Math.round(settings.dailyAdLimit))),
      minAdRewardCents: Math.max(100, Math.min(200, Math.round(settings.minAdRewardCents))),
      maxAdRewardCents: Math.max(
        Math.max(100, Math.min(200, Math.round(settings.minAdRewardCents))),
        Math.min(200, Math.round(settings.maxAdRewardCents))
      ),
      minReferralRewardCents: Math.max(0, Math.min(200, Math.round(settings.minReferralRewardCents))),
      maxReferralRewardCents: Math.max(
        Math.max(0, Math.min(200, Math.round(settings.minReferralRewardCents))),
        Math.min(200, Math.round(settings.maxReferralRewardCents))
      ),
      referralBonusAds: Math.max(1, Math.min(3, Math.round(settings.referralBonusAds || 3))),
      minWithdrawalCents: 50000,
      day1Cents: Math.max(100, Math.min(20000, Math.round(settings.day1Cents))),
      day2Cents: Math.max(100, Math.min(20000, Math.round(settings.day2Cents))),
      day3Cents: 0,
      day4Cents: Math.max(100, Math.min(20000, Math.round(settings.day4Cents))),
      day5Cents: Math.max(100, Math.min(20000, Math.round(settings.day5Cents))),
      day6Cents: Math.max(100, Math.min(20000, Math.round(settings.day6Cents))),
      day7Cents: Math.max(100, Math.min(20000, Math.round(settings.day7Cents))),
      gamRewardedAdUnitPath: settings.gamRewardedAdUnitPath.trim().slice(0, 200),
      adWatchSeconds: Math.max(5, Math.min(120, Math.round(settings.adWatchSeconds))),
      announcementTitle: settings.announcementTitle.trim().slice(0, 120),
      announcementBody: settings.announcementBody.trim().slice(0, 500),
      announcementActive: Boolean(settings.announcementActive),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_settings/global');
  }
}

// ============================================================================
// UPGRADED GLOBAL WITHDRAWAL, REUSABLE PAYOUT PROFILE, & ADMIN FEE SETTINGS
// ============================================================================

export type PayoutProfileFormInput = Omit<PayoutProfileDoc, 'uid' | 'updatedAt'>;

export function buildEmptyPayoutProfileInput(): PayoutProfileFormInput {
  return {
    fullLegalName: '',
    dateOfBirth: '',
    countryOfResidence: 'Philippines',
    completeAddress: '',
    houseNumber: '',
    street: '',
    barangayDistrict: '',
    cityMunicipality: '',
    provinceState: '',
    postalCode: '',
    phoneNumber: '',
    gcashNumber: '',
    paymayaNumber: '',
    paypalEmail: '',
    wiseEmail: '',
    wiseCurrency: 'PHP',
    wiseRecipientType: 'wise_email',
    wiseAccountReference: '',
    payoneerEmail: '',
    bankName: '',
    bankAccountNumber: '',
    bankAccountType: 'E-Wallet',
    bankCountry: 'Philippines',
    bankCurrency: 'PHP',
    swiftBic: '',
    iban: '',
    routingNumber: '',
    bankBranchName: '',
    bankAddress: '',
  };
}

export interface PayoutBindCodeResponse {
  challengeId: string;
  code: string;
  expiresInSeconds: number;
}

export async function sendPayoutBindVerificationCode(params: {
  method: ActiveWithdrawalMethod;
  accountHolderName: string;
  mobileNumber: string;
}): Promise<PayoutBindCodeResponse> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/payout-profile/send-code', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    challengeId?: string;
    code?: string;
    expiresInSeconds?: number;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.challengeId || !data.code) {
    throw new Error(data.error || 'Unable to send verification code right now.');
  }
  return {
    challengeId: data.challengeId,
    code: data.code,
    expiresInSeconds: data.expiresInSeconds ?? 300,
  };
}

export async function saveUserPayoutProfile(
  uid: string,
  input: Partial<PayoutProfileFormInput>,
  existing?: PayoutProfileDoc | null,
  verification?: { challengeId: string; code: string }
): Promise<void> {
  const base = existing ? { ...existing } : { ...buildEmptyPayoutProfileInput() };
  const merged = { ...base, ...input };

  const cleanCompleteAddress = (
    merged.completeAddress ||
    [merged.houseNumber, merged.street, merged.barangayDistrict]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(', ')
  )
    .trim()
    .slice(0, 240);

  const profilePayload = {
    uid,
    fullLegalName: (merged.fullLegalName || '').trim().slice(0, 120),
    dateOfBirth: (merged.dateOfBirth || '').trim().slice(0, 20),
    countryOfResidence: (merged.countryOfResidence || 'Philippines').trim().slice(0, 80),
    completeAddress: cleanCompleteAddress,
    houseNumber: (merged.houseNumber || '').trim().slice(0, 60),
    street: (merged.street || '').trim().slice(0, 120),
    barangayDistrict: (merged.barangayDistrict || '').trim().slice(0, 120),
    cityMunicipality: (merged.cityMunicipality || '').trim().slice(0, 120),
    provinceState: (merged.provinceState || '').trim().slice(0, 120),
    postalCode: (merged.postalCode || '').trim().slice(0, 30),
    phoneNumber: (merged.phoneNumber || '').trim().slice(0, 40),
    gcashNumber: (merged.gcashNumber || '').trim().slice(0, 40),
    paymayaNumber: (merged.paymayaNumber || '').trim().slice(0, 40),
    paypalEmail: (merged.paypalEmail || '').trim().toLowerCase().slice(0, 254),
    wiseEmail: (merged.wiseEmail || '').trim().toLowerCase().slice(0, 254),
    wiseCurrency: (merged.wiseCurrency || 'PHP').trim().toUpperCase().slice(0, 12),
    wiseRecipientType: (merged.wiseRecipientType || 'wise_email').trim().slice(0, 40),
    wiseAccountReference: (merged.wiseAccountReference || '').trim().slice(0, 120),
    payoneerEmail: (merged.payoneerEmail || '').trim().toLowerCase().slice(0, 254),
    bankName: (merged.bankName || '').trim().slice(0, 120),
    bankAccountNumber: (merged.bankAccountNumber || '').replace(/[\s\-]/g, '').trim().slice(0, 64),
    bankAccountType: (merged.bankAccountType || 'E-Wallet').trim().slice(0, 32),
    bankCountry: (merged.bankCountry || 'Philippines').trim().slice(0, 80),
    bankCurrency: (merged.bankCurrency || 'PHP').trim().toUpperCase().slice(0, 12),
    swiftBic: (merged.swiftBic || '').replace(/\s+/g, '').toUpperCase().slice(0, 20),
    iban: (merged.iban || '').replace(/\s+/g, '').toUpperCase().slice(0, 48),
    routingNumber: (merged.routingNumber || '').trim().slice(0, 32),
    bankBranchName: (merged.bankBranchName || '').trim().slice(0, 120),
    bankAddress: (merged.bankAddress || '').trim().slice(0, 240),
  };

  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/payout-profile/save', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      profile: profilePayload,
      ...(verification
        ? {
            verificationChallengeId: verification.challengeId,
            verificationCode: verification.code,
          }
        : {}),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to save payout profile right now.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export interface WithdrawalValidationPayload {
  method: ActiveWithdrawalMethod;
  amountCents: number;
  accountHolderName: string;
  countryOfResidence: string;
  phoneNumber: string;
  confirmPhoneNumber?: string;
  payoutEmail: string;
  confirmPayoutEmail: string;
  wiseCurrency: string;
  wiseRecipientType: string;
  wiseAccountReference: string;
  bankName: string;
  bankAccountNumber: string;
  confirmBankAccountNumber: string;
  bankAccountType: string;
  bankCountry: string;
  bankCurrency: string;
  swiftBic: string;
  iban: string;
  routingNumber: string;
  bankBranchName: string;
  bankAddress: string;
  residentialAddress: string;
  city: string;
  stateProvince: string;
  postalCode: string;
}

export interface ServerValidatedWithdrawalQuote {
  withdrawalId: string;
  method: ActiveWithdrawalMethod;
  bankName?: string;
  amountCents: number;
  feeCents: number;
  netAmountCents: number;
  processingTimeLabel: string;
  payoutDateLabel?: string;
  payoutTimeWindowLabel?: string;
  maskedDestination: string;
}

export async function validateWithdrawalOnServer(
  payload: WithdrawalValidationPayload
): Promise<ServerValidatedWithdrawalQuote> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/withdrawals/validate', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<ServerValidatedWithdrawalQuote> & {
    error?: string;
  };
  if (
    !resp.ok ||
    !data.withdrawalId ||
    !data.method ||
    typeof data.amountCents !== 'number' ||
    typeof data.feeCents !== 'number' ||
    typeof data.netAmountCents !== 'number' ||
    !data.maskedDestination
  ) {
    throw new Error(data.error || 'Withdrawal validation failed. Please review your details.');
  }
  return {
    withdrawalId: data.withdrawalId,
    method: data.method,
    bankName: data.bankName || data.method,
    amountCents: data.amountCents,
    feeCents: data.feeCents,
    netAmountCents: data.netAmountCents,
    processingTimeLabel: data.processingTimeLabel || 'Processing',
    payoutDateLabel: data.payoutDateLabel,
    payoutTimeWindowLabel: data.payoutTimeWindowLabel || 'Processing',
    maskedDestination: data.maskedDestination,
  };
}

export async function confirmValidatedWithdrawalRequest(params: {
  uid: string;
  username: string;
  quote: ServerValidatedWithdrawalQuote;
  form: WithdrawalValidationPayload;
}): Promise<string> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/withdrawals/submit', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      quote: params.quote,
      payload: params.form,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    withdrawalId?: string;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.withdrawalId) {
    throw new Error(data.error || 'Unable to submit withdrawal request right now.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  return data.withdrawalId;
}

export async function fetchWithdrawalPayoutDetails(
  withdrawalId: string
): Promise<WithdrawalPayoutDetailsDoc | null> {
  try {
    const headers = await getBearerHeader();
    const resp = await fetch(`/api/vauls/withdrawals/${encodeURIComponent(withdrawalId)}/details`, {
      headers,
    });
    if (resp.ok) {
      const data = (await resp.json()) as { details?: WithdrawalPayoutDetailsDoc | null };
      if (data.details) return data.details;
    }
  } catch {
    // Fall back to direct Firestore read for Admin Console if signed in via Google Admin
  }
  if (!auth.currentUser) return null;
  try {
    const snap = await getDoc(doc(db, 'withdrawal_payout_details', withdrawalId));
    if (!snap.exists()) return null;
    return snap.data() as WithdrawalPayoutDetailsDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `withdrawal_payout_details/${withdrawalId}`);
  }
}

export async function adminSaveWithdrawalSettings(
  adminUid: string,
  input: Omit<WithdrawalSettingsDoc, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'withdrawal_settings', 'global');
  const payload = {
    processingFeeCents: Math.max(0, Math.min(5000, Math.round(input.processingFeeCents))),
    estimatedProcessingTime: input.estimatedProcessingTime.trim().slice(0, 120),
    gcashEnabled: input.gcashEnabled !== false,
    paymayaEnabled: input.paymayaEnabled !== false,
    paypalEnabled: false,
    wiseEnabled: false,
    payoneerEnabled: false,
    bankTransferEnabled: false,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'withdrawal_settings/global');
  }
}

// ============================================================================
// SERVER-AUTHORITATIVE WHEEL SPIN & TELEGRAM ANNOUNCEMENT TRACKING
// ============================================================================

export interface WheelSpinRequestError extends Error {
  outOfSpins?: boolean;
  code?: string;
}

export async function requestServerWheelSpin(): Promise<PreSpinOutcome> {
  const headers = await getBearerHeader();
  let resp: Response;
  try {
    resp = await fetch('/api/wheel/spin', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
  } catch {
    throw new Error('Network error while connecting to the Spin Wheel server. Please try again.');
  }

  let data: Partial<PreSpinOutcome> & {
    error?: string;
    outOfSpins?: boolean;
    code?: string;
    remainingSpinsAfterClaim?: number;
  } = {};
  try {
    data = (await resp.json()) as Partial<PreSpinOutcome> & {
      error?: string;
      outOfSpins?: boolean;
      code?: string;
      remainingSpinsAfterClaim?: number;
    };
  } catch {
    throw new Error('Unexpected Spin Wheel server response. Please try again.');
  }

  const validSpinTypes = ['welcome', 'daily', 'referral', 'task', 'low_reward'];
  if (
    !resp.ok ||
    !data.spinId ||
    !data.spinType ||
    !validSpinTypes.includes(data.spinType) ||
    typeof data.segmentIndex !== 'number' ||
    !data.segmentLabel ||
    !data.rewardType ||
    typeof data.rewardCents !== 'number' ||
    typeof data.rewardTokens !== 'number' ||
    !data.dateKey
  ) {
    const err = new Error(data.error || 'Could not start Spin Wheel right now.') as WheelSpinRequestError;
    if (data.outOfSpins) err.outOfSpins = true;
    if (data.code) err.code = data.code;
    throw err;
  }

  return {
    spinId: data.spinId,
    spinType: data.spinType,
    segmentIndex: data.segmentIndex,
    segmentLabel: data.segmentLabel,
    rewardType: data.rewardType,
    rewardCents: data.rewardCents,
    rewardTokens: data.rewardTokens,
    dateKey: data.dateKey,
    isBonusSpin: data.isBonusSpin,
    remainingBonusSpins: data.remainingBonusSpins,
    remainingSpinsAfterClaim: data.remainingSpinsAfterClaim,
  };
}

export async function claimVerifiedWheelSpinReward(
  _uid: string,
  outcome: PreSpinOutcome
): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/wheel/claim', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      spinId: outcome.spinId,
      dateKey: outcome.dateKey,
      segmentIndex: outcome.segmentIndex,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to credit Daily Spin reward. Tap Retry.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
}

export async function claimLeaderboardPrizeOnServer(): Promise<{
  rank: number;
  prizeCents: number;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/leaderboard/claim-prize', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    rank?: number;
    prizeCents?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || typeof data.rank !== 'number' || typeof data.prizeCents !== 'number') {
    throw new Error(data.error || 'Unable to claim leaderboard prize right now.');
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  return { rank: data.rank, prizeCents: data.prizeCents };
}

export async function markTelegramAnnouncementSeen(_uid: string): Promise<void> {
  try {
    const headers = await getBearerHeader();
    await fetch('/api/vauls/telegram-seen', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
  } catch {
    // Non-blocking UI state persistence
  }
}

// ============================================================================
// PUBLIC USER ACCOUNT SUMMARY & LEADERBOARD VIEW
// ============================================================================
export async function fetchPublicUserAccountSummary(
  uid: string
): Promise<PublicUserAccountSummary> {
  const headers = await getBearerHeader().catch(() => ({}));
  const resp = await fetch(`/api/users/${encodeURIComponent(uid)}/account-summary`, { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    summary?: PublicUserAccountSummary;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.summary) {
    throw new Error(data.error || 'Failed to load user account.');
  }
  return data.summary;
}

// ============================================================================
// USER STORIES ("MY DAY") API CLIENT
// ============================================================================
export async function postUserStory(input: {
  text?: string;
  bgGradient?: string;
  imageUrl?: string;
}): Promise<UserStoryDoc> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/stories/create', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    story?: UserStoryDoc;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.story) {
    throw new Error(data.error || 'Unable to post story right now.');
  }
  return data.story;
}

export async function fetchActiveStories(): Promise<UserStoryDoc[]> {
  try {
    const resp = await fetch('/api/stories/active');
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      stories?: UserStoryDoc[];
    };
    if (resp.ok && data.ok && Array.isArray(data.stories)) {
      return data.stories;
    }
  } catch {
    // Non-blocking
  }
  return [];
}

export async function deleteMyStory(): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/stories/my', {
    method: 'DELETE',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to delete story.');
  }
}

// ============================================================================
// DIRECT MESSAGES ("CHAT") API CLIENT
// ============================================================================
export async function sendDirectMessage(input: {
  recipientUid: string;
  text?: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  replyTo?: {
    messageId: string;
    senderName: string;
    text?: string;
    imageUrl?: string;
  };
}): Promise<DirectMessageDoc> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/messages/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: DirectMessageDoc;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.message) {
    throw new Error(data.error || 'Unable to send direct message.');
  }
  return data.message;
}

export async function reactToMessage(
  messageId: string,
  emoji: string
): Promise<Record<string, string[]>> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/messages/react', {
    method: 'POST',
    headers,
    body: JSON.stringify({ messageId, emoji }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    reactions?: Record<string, string[]>;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.reactions) {
    throw new Error(data.error || 'Unable to react to message.');
  }
  return data.reactions;
}

export interface MessagesInboxResponse {
  threads: MessageThreadSummary[];
  unreadSenders: Array<{
    senderUid: string;
    senderUsername: string;
    senderDisplayName: string;
    senderAvatarUrl: string;
    unreadCount: number;
    lastMessageText: string;
    hasActiveStory?: boolean;
    activeStory?: UserStoryDoc | null;
  }>;
}

export async function fetchMessagesInbox(): Promise<MessagesInboxResponse> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/messages/inbox', {
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    threads?: MessageThreadSummary[];
    unreadSenders?: MessagesInboxResponse['unreadSenders'];
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to load messages.');
  }
  return {
    threads: Array.isArray(data.threads) ? data.threads : [],
    unreadSenders: Array.isArray(data.unreadSenders) ? data.unreadSenders : [],
  };
}

export async function markDirectMessagesAsRead(senderUid: string): Promise<void> {
  try {
    const headers = await getBearerHeader();
    await fetch('/api/messages/mark-read', {
      method: 'POST',
      headers,
      body: JSON.stringify({ senderUid }),
    });
  } catch {
    // Non-blocking
  }
}

export async function sendPresenceHeartbeat(isLeaving = false): Promise<void> {
  try {
    const headers = await getBearerHeader();
    await fetch('/api/users/presence', {
      method: 'POST',
      headers,
      body: JSON.stringify({ isLeaving }),
    });
  } catch {
    // Non-blocking
  }
}

// ============================================================================
// FRIEND REQUESTS & FRIENDS SYSTEM API CLIENT
// ============================================================================
export async function sendFriendRequest(targetUid: string): Promise<FriendRequestDoc> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/friends/request', {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetUid }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    request?: FriendRequestDoc;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.request) {
    throw new Error(data.error || 'Unable to send friend request.');
  }
  return data.request;
}

export async function fetchPendingFriendRequests(): Promise<FriendRequestDoc[]> {
  try {
    const headers = await getBearerHeader();
    const resp = await fetch('/api/friends/pending', { headers });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      requests?: FriendRequestDoc[];
    };
    if (resp.ok && data.ok && Array.isArray(data.requests)) {
      return data.requests;
    }
  } catch {
    // Non-blocking
  }
  return [];
}

export async function respondToFriendRequest(
  requestId: string,
  action: 'confirm' | 'delete' | 'accept' | 'decline'
): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/friends/respond', {
    method: 'POST',
    headers,
    body: JSON.stringify({ requestId, action }),
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to respond to friend request.');
  }
}

export async function fetchFriendsList(): Promise<string[]> {
  try {
    const headers = await getBearerHeader();
    const resp = await fetch('/api/friends/list', { headers });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      friendUids?: string[];
    };
    if (resp.ok && data.ok && Array.isArray(data.friendUids)) {
      return data.friendUids;
    }
  } catch {
    // Non-blocking
  }
  return [];
}

// ============================================================================
// ONE-TIME 18+ FACE SCAN VERIFICATION TO UNLOCK WITHDRAWALS
// ============================================================================
export interface FaceAgeVerificationResult {
  ok: boolean;
  alreadyVerified?: boolean;
  faceVerifiedForWithdrawal: boolean;
  faceVerifiedAt?: string;
  estimatedAgeGroup?: string;
  reason?: string;
}

export async function verifyFaceAgeForWithdrawal(
  imageBase64: string,
  mimeType: string = 'image/jpeg'
): Promise<FaceAgeVerificationResult> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/verify-face-age', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageBase64,
      mimeType,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as FaceAgeVerificationResult & {
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(
      data.error ||
        'Face verification did not pass. Please position your face clearly in good lighting and try again.'
    );
  }
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  return {
    ok: true,
    alreadyVerified: Boolean(data.alreadyVerified),
    faceVerifiedForWithdrawal: Boolean(data.faceVerifiedForWithdrawal),
    faceVerifiedAt: data.faceVerifiedAt,
    estimatedAgeGroup: data.estimatedAgeGroup,
    reason: data.reason,
  };
}

// ============================================================================
// PREMIUM FUTURISTIC TASK CENTER — STEP SAVING & BACKEND VERIFICATION
// ============================================================================
export async function saveFeaturedTaskStep(params: {
  step: 1 | 2 | 3 | 4;
  action: 'upload' | 'remove';
  imageDataUrl?: string;
}): Promise<FeaturedTaskProgressDoc> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/featured-task/save-step', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    featuredTaskProgress?: FeaturedTaskProgressDoc;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.featuredTaskProgress) {
    throw new Error(data.error || 'Could not save your screenshot right now. Please try again.');
  }
  return data.featuredTaskProgress;
}

export interface FeaturedTaskVerifyResponse {
  ok: boolean;
  verified: boolean;
  alreadyCompleted: boolean;
  pendingReview?: boolean;
  verificationStatus?: 'approved' | 'rejected' | 'pending_review';
  submissionId?: string;
  submittedAt?: string;
  rewardSpinsGranted?: number;
  rewardTokensGranted?: number;
  rewardBreakdown?: FeaturedTaskRewardBreakdown;
  verifiedAt?: string;
  verificationSummary?: string;
  failedSteps?: FeaturedTaskFailedStep[];
  message?: string;
}

export async function verifyFeaturedTaskOnServer(
  screenshots?: Partial<Record<'step1' | 'step2' | 'step3' | 'step4', string>>
): Promise<FeaturedTaskVerifyResponse> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/featured-task/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ screenshots }),
  });
  const data = (await resp.json().catch(() => ({}))) as FeaturedTaskVerifyResponse & {
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok) {
    throw new Error(
      data.error ||
        'Backend verification could not be completed right now. Please try again shortly.'
    );
  }
  return {
    ok: Boolean(data.ok),
    verified: Boolean(data.verified),
    alreadyCompleted: Boolean(data.alreadyCompleted),
    pendingReview: Boolean(data.pendingReview),
    verificationStatus: data.verificationStatus,
    submissionId: data.submissionId,
    submittedAt: data.submittedAt,
    rewardSpinsGranted: data.rewardSpinsGranted,
    rewardTokensGranted: data.rewardTokensGranted,
    rewardBreakdown: data.rewardBreakdown,
    verifiedAt: data.verifiedAt,
    verificationSummary: data.verificationSummary,
    failedSteps: Array.isArray(data.failedSteps) ? data.failedSteps : [],
    message: data.message,
  };
}

// ============================================================================
// VAULS PREMIUM SMARTPHONE REDEMPTION SHOP — CATALOG, REDEEM & ADMIN APIS
// ============================================================================
export interface ShopRedeemInsufficientError extends Error {
  code?: 'INSUFFICIENT_BALANCE' | 'OUT_OF_STOCK' | 'PRODUCT_DISABLED';
  availableBalanceCents?: number;
  requiredCents?: number;
  remainingNeededCents?: number;
}

export async function fetchShopProducts(): Promise<ShopProductDoc[]> {
  const resp = await fetch('/api/vauls/shop/products');
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    products?: ShopProductDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.products)) {
    throw new Error(data.error || 'Unable to load Smartphone Shop catalog right now.');
  }
  return data.products;
}

export async function fetchMyShopRedemptions(): Promise<ShopRedemptionDoc[]> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/shop/redemptions', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    redemptions?: ShopRedemptionDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.redemptions)) {
    throw new Error(data.error || 'Unable to load your redemption history.');
  }
  return data.redemptions;
}

export async function redeemShopSmartphone(params: {
  productId: string;
  idempotencyKey: string;
  recipientName?: string;
  contactPhone?: string;
  shippingAddress?: string;
}): Promise<{
  redemption: ShopRedemptionDoc;
  remainingStock?: number;
  duplicate?: boolean;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/shop/redeem', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    duplicate?: boolean;
    redemption?: ShopRedemptionDoc;
    remainingStock?: number;
    bootstrap?: VaulsBootstrapPayload;
    code?: 'INSUFFICIENT_BALANCE' | 'OUT_OF_STOCK' | 'PRODUCT_DISABLED';
    availableBalanceCents?: number;
    requiredCents?: number;
    remainingNeededCents?: number;
    error?: string;
  };

  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }

  if (!resp.ok || !data.ok || !data.redemption) {
    const err = new Error(
      data.error || 'Unable to complete smartphone redemption right now.'
    ) as ShopRedeemInsufficientError;
    if (data.code) err.code = data.code;
    if (typeof data.availableBalanceCents === 'number') {
      err.availableBalanceCents = data.availableBalanceCents;
    }
    if (typeof data.requiredCents === 'number') {
      err.requiredCents = data.requiredCents;
    }
    if (typeof data.remainingNeededCents === 'number') {
      err.remainingNeededCents = data.remainingNeededCents;
    }
    throw err;
  }

  return {
    redemption: data.redemption,
    remainingStock: data.remainingStock,
    duplicate: Boolean(data.duplicate),
  };
}

export async function fetchAdminShopCatalog(): Promise<ShopProductDoc[]> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/admin/shop/catalog', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    products?: ShopProductDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.products)) {
    throw new Error(data.error || 'Unable to load administrator shop catalog.');
  }
  return data.products;
}

export async function adminSaveShopProduct(input: {
  productId?: string;
  sortOrder?: number;
  brand: string;
  category: string;
  name: string;
  seriesLabel: string;
  priceCents: number;
  specs: string;
  imageUrl: string;
  stock: number;
  enabled: boolean;
}): Promise<{ product: ShopProductDoc; products: ShopProductDoc[] }> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/admin/shop/products', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    product?: ShopProductDoc;
    products?: ShopProductDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.product || !Array.isArray(data.products)) {
    throw new Error(data.error || 'Unable to save smartphone product.');
  }
  return { product: data.product, products: data.products };
}

export async function fetchAdminShopRedemptions(): Promise<ShopRedemptionDoc[]> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/admin/shop/redemptions', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    redemptions?: ShopRedemptionDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.redemptions)) {
    throw new Error(data.error || 'Unable to load redemption queue.');
  }
  return data.redemptions;
}

export async function adminUpdateShopRedemptionStatus(params: {
  redemptionId: string;
  status: ShopRedemptionStatus;
  adminNote: string;
  trackingNumber: string;
}): Promise<{ redemption: ShopRedemptionDoc; redemptions: ShopRedemptionDoc[] }> {
  const headers = await getBearerHeader();
  const resp = await fetch(
    `/api/admin/shop/redemptions/${encodeURIComponent(params.redemptionId)}/status`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        status: params.status,
        adminNote: params.adminNote,
        trackingNumber: params.trackingNumber,
      }),
    }
  );
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    redemption?: ShopRedemptionDoc;
    redemptions?: ShopRedemptionDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.redemption || !Array.isArray(data.redemptions)) {
    throw new Error(data.error || 'Unable to update redemption status.');
  }
  return { redemption: data.redemption, redemptions: data.redemptions };
}

// ============================================================================
// EXCLUSIVE 24H CAMPAIGNS, FREE CELLPHONE GIVEAWAY & TEMU ADMIN REVIEW
// ============================================================================
export async function selectCampaignApi(
  campaignType: 'redeem_coins' | 'free_cellphone'
): Promise<{
  campaignState: CampaignStateDoc;
  alreadyActive?: boolean;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/campaigns/select', {
    method: 'POST',
    headers,
    body: JSON.stringify({ campaignType }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    alreadyActive?: boolean;
    campaignState?: CampaignStateDoc;
    bootstrap?: VaulsBootstrapPayload;
    code?: string;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.campaignState) {
    const err = new Error(
      data.error || 'Only one gift can be chosen. Once you have selected a gift, you cannot choose another.'
    ) as Error & { code?: string };
    if (data.code) err.code = data.code;
    throw err;
  }
  return {
    campaignState: data.campaignState,
    alreadyActive: Boolean(data.alreadyActive),
  };
}

export async function completeCampaignApi(): Promise<CampaignStateDoc> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/campaigns/complete', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    campaignState?: CampaignStateDoc;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.campaignState) {
    throw new Error(data.error || 'Unable to complete campaign right now.');
  }
  return data.campaignState;
}

export async function cashoutWheelRewardApi(): Promise<{
  cashedOutCents: number;
  bootstrap: VaulsBootstrapPayload;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/wheel/cashout', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    cashedOutCents?: number;
    bootstrap?: VaulsBootstrapPayload;
    code?: string;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.bootstrap) {
    const err = new Error(
      data.error || 'Reach ₱500.00 on the Spin Wheel before cashing out to your Wallet.'
    ) as Error & { code?: string };
    if (data.code) err.code = data.code;
    throw err;
  }
  return {
    cashedOutCents: Number(data.cashedOutCents ?? 50000),
    bootstrap: data.bootstrap,
  };
}

export async function selectCellphoneGiveawayApi(productId: string): Promise<{
  cellphoneGiveaway: CellphoneGiveawayStateDoc;
  campaignState: CampaignStateDoc;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/cellphone/select', {
    method: 'POST',
    headers,
    body: JSON.stringify({ productId }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    cellphoneGiveaway?: CellphoneGiveawayStateDoc;
    campaignState?: CampaignStateDoc;
    bootstrap?: VaulsBootstrapPayload;
    code?: string;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.cellphoneGiveaway || !data.campaignState) {
    const err = new Error(
      data.error || 'Unable to lock your free cellphone selection right now.'
    ) as Error & { code?: string };
    if (data.code) err.code = data.code;
    throw err;
  }
  return {
    cellphoneGiveaway: data.cellphoneGiveaway,
    campaignState: data.campaignState,
  };
}

export async function grantCellphoneWelcomeScriptApi(): Promise<{
  alreadyGranted?: boolean;
  cellphoneGiveaway: CellphoneGiveawayStateDoc;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/cellphone/grant-welcome-script', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    alreadyGranted?: boolean;
    cellphoneGiveaway?: CellphoneGiveawayStateDoc;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.cellphoneGiveaway) {
    throw new Error(data.error || 'Unable to credit welcome bonus coins right now.');
  }
  return {
    alreadyGranted: Boolean(data.alreadyGranted),
    cellphoneGiveaway: data.cellphoneGiveaway,
  };
}

export async function completeCellphoneTaskBonusApi(): Promise<{
  alreadyClaimed?: boolean;
  addedPointsBasis?: number;
  cellphoneGiveaway: CellphoneGiveawayStateDoc;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/cellphone/complete-task-bonus', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    alreadyClaimed?: boolean;
    addedPointsBasis?: number;
    cellphoneGiveaway?: CellphoneGiveawayStateDoc;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.cellphoneGiveaway) {
    throw new Error(data.error || 'Unable to credit task points right now.');
  }
  return {
    alreadyClaimed: Boolean(data.alreadyClaimed),
    addedPointsBasis: data.addedPointsBasis ?? 0,
    cellphoneGiveaway: data.cellphoneGiveaway,
  };
}

export async function claimCellphoneBonusApi(milestone: 1 | 2 | 3): Promise<{
  milestone: number;
  addedPointsBasis: number;
  alreadyClaimed?: boolean;
  cellphoneGiveaway: CellphoneGiveawayStateDoc;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/cellphone/claim-bonus', {
    method: 'POST',
    headers,
    body: JSON.stringify({ milestone }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    milestone?: number;
    addedPointsBasis?: number;
    alreadyClaimed?: boolean;
    cellphoneGiveaway?: CellphoneGiveawayStateDoc;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.cellphoneGiveaway) {
    throw new Error(data.error || 'Unable to claim bonus points right now.');
  }
  return {
    milestone: data.milestone ?? milestone,
    addedPointsBasis: data.addedPointsBasis ?? 0,
    alreadyClaimed: Boolean(data.alreadyClaimed),
    cellphoneGiveaway: data.cellphoneGiveaway,
  };
}

export async function redeemFreeCellphoneApi(params: {
  fullName: string;
  contactNumber: string;
  completeAddress: string;
  barangay: string;
  city: string;
  province: string;
  zipCode: string;
}): Promise<{
  redemption: ShopRedemptionDoc;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/cellphone/redeem-free', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    redemption?: ShopRedemptionDoc;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (data.bootstrap) {
    emitVaulsBootstrapUpdate(data.bootstrap);
  }
  if (!resp.ok || !data.ok || !data.redemption) {
    throw new Error(data.error || 'Unable to complete free cellphone order right now.');
  }
  return {
    redemption: data.redemption,
  };
}

export async function fetchAdminTemuQueue(): Promise<TemuAdminSubmissionDoc[]> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/admin/tasks/temu/queue', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    submissions?: TemuAdminSubmissionDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.submissions)) {
    throw new Error(data.error || 'Unable to load Temu submission review queue.');
  }
  return data.submissions;
}

export async function adminReviewTemuSubmission(params: {
  submissionId: string;
  action: 'approve' | 'reject';
  reviewNote?: string;
}): Promise<{
  submissions: TemuAdminSubmissionDoc[];
}> {
  const headers = await getBearerHeader();
  const resp = await fetch(
    `/api/admin/tasks/temu/${encodeURIComponent(params.submissionId)}/review`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: params.action,
        reviewNote: params.reviewNote || '',
      }),
    }
  );
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    submissions?: TemuAdminSubmissionDoc[];
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.submissions)) {
    throw new Error(data.error || 'Unable to update Temu submission right now.');
  }
  return {
    submissions: data.submissions,
  };
}

export async function fetchCommunityFeed(): Promise<{
  peopleWithdrawals: Array<{
    id: string;
    displayUser: string;
    method: ActiveWithdrawalMethod;
    amountCents: 50000 | 100000;
    timeAgoLabel: string;
    statusLabel: 'Paid' | 'Completed';
  }>;
  receivePhones: Array<{
    id: string;
    displayUser: string;
    cityLabel: string;
    productId: string;
    productName: string;
    productBrand: string;
    productImageUrl: string;
    priceCents: number;
    isFreeGiftOrder: boolean;
    statusLabel: 'Delivered' | 'In Transit' | 'Shipped';
    timeAgoLabel: string;
  }>;
}> {
  const resp = await fetch('/api/vauls/community-feed');
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    peopleWithdrawals?: Array<{
      id: string;
      displayUser: string;
      method: ActiveWithdrawalMethod;
      amountCents: 50000 | 100000;
      timeAgoLabel: string;
      statusLabel: 'Paid' | 'Completed';
    }>;
    receivePhones?: Array<{
      id: string;
      displayUser: string;
      cityLabel: string;
      productId: string;
      productName: string;
      productBrand: string;
      productImageUrl: string;
      priceCents: number;
      isFreeGiftOrder: boolean;
      statusLabel: 'Delivered' | 'In Transit' | 'Shipped';
      timeAgoLabel: string;
    }>;
    error?: string;
  };
  if (!resp.ok || !data.ok || !Array.isArray(data.peopleWithdrawals) || !Array.isArray(data.receivePhones)) {
    throw new Error(data.error || 'Unable to load community activity feed right now.');
  }
  return {
    peopleWithdrawals: data.peopleWithdrawals,
    receivePhones: data.receivePhones,
  };
}

// ============================================================================
// IN-APP CUSTOMER SERVICE API CLIENT
// ============================================================================
export async function fetchCustomerServiceHistory(): Promise<{
  messages: CustomerServiceMessage[];
  thread: CustomerServiceThreadInfo | null;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/customer-service/history', { headers });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    messages?: CustomerServiceMessage[];
    thread?: CustomerServiceThreadInfo | null;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to load Customer Service conversation.');
  }
  return {
    messages: Array.isArray(data.messages) ? data.messages : [],
    thread: data.thread ?? null,
  };
}

export async function sendCustomerServiceMessage(message: string): Promise<{
  userMessage: CustomerServiceMessage;
  agentMessage: CustomerServiceMessage;
  escalationRequested: boolean;
}> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/customer-service/send', {
    method: 'POST',
    headers,
    body: JSON.stringify({ message }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    userMessage?: CustomerServiceMessage;
    agentMessage?: CustomerServiceMessage;
    escalationRequested?: boolean;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.userMessage || !data.agentMessage) {
    throw new Error(data.error || 'Unable to get a response from Customer Service.');
  }
  return {
    userMessage: data.userMessage,
    agentMessage: data.agentMessage,
    escalationRequested: Boolean(data.escalationRequested),
  };
}

export async function clearCustomerServiceHistory(): Promise<void> {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/customer-service/history', {
    method: 'DELETE',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Failed to clear support conversation.');
  }
}

export async function sendGuestCustomerServiceMessage(
  message: string,
  history: Array<{ role: 'user' | 'agent'; content: string }>
): Promise<{
  reply: string;
  needsAdminReview: boolean;
  topicTag: string;
}> {
  const resp = await fetch('/api/customer-service/guest-ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    reply?: string;
    needsAdminReview?: boolean;
    topicTag?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok || typeof data.reply !== 'string') {
    throw new Error(data.error || 'Unable to connect to Customer Service right now.');
  }
  return {
    reply: data.reply,
    needsAdminReview: Boolean(data.needsAdminReview),
    topicTag: String(data.topicTag || 'general'),
  };
}

// ============================================================================
// BLOWBOT CHALLENGE (14s PERSISTENT COUNTDOWN), MINES GAME & COINS EXCHANGE
// ============================================================================

export async function startChallengeTaskApi(
  taskId: 'youtube_watch' | 'facebook_follow' | 'telegram_join' | 'app_download_1000'
) {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/challenges/start', {
    method: 'POST',
    headers,
    keepalive: true,
    body: JSON.stringify({ taskId }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    completesAtMs?: number;
    alreadyCompleted?: boolean;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Could not start challenge timer.');
  }
  if (data.bootstrap) emitVaulsBootstrapUpdate(data.bootstrap);
  return data;
}

export async function claimChallengeTaskApi(
  taskId: 'youtube_watch' | 'facebook_follow' | 'telegram_join' | 'app_download_1000',
  startedAtMs?: number,
  proofSummary?: { screenshotsCount: number; submittedAtMs?: number }
) {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/challenges/claim', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      taskId,
      ...(startedAtMs ? { startedAtMs } : {}),
      ...(proofSummary ? { proofSummary } : {}),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    alreadyCompleted?: boolean;
    rewardCoins?: number;
    coinsBalance?: number;
    waitSec?: number;
    completesAtMs?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    if (data.error === 'countdown_pending') {
      return {
        pending: true as const,
        waitSec: Number(data.waitSec || 1),
        completesAtMs: Number(data.completesAtMs || 0),
        rewardCoins: 0,
        coinsBalance: 0,
        alreadyCompleted: false,
      };
    }
    throw new Error(data.error || 'Could not claim challenge reward.');
  }
  if (data.bootstrap) emitVaulsBootstrapUpdate(data.bootstrap);
  return {
    pending: false as const,
    waitSec: 0,
    completesAtMs: 0,
    rewardCoins: Number(data.rewardCoins || 0),
    coinsBalance: Number(data.coinsBalance || 0),
    alreadyCompleted: Boolean(data.alreadyCompleted),
  };
}

export async function startMinesGameApi() {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/mines/start', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    minesState?: NonNullable<VaulsBootstrapPayload['minesState']>;
    coinsBalance?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.minesState) {
    throw new Error(data.error || 'Could not start Mines game.');
  }
  if (data.bootstrap) emitVaulsBootstrapUpdate(data.bootstrap);
  return { minesState: data.minesState, coinsBalance: Number(data.coinsBalance || 0) };
}

export async function revealMinesTileApi(tileIndex: number) {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/mines/reveal', {
    method: 'POST',
    headers,
    body: JSON.stringify({ tileIndex }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    hitBomb?: boolean;
    autoCashedOut?: boolean;
    winCoins?: number;
    minesState?: NonNullable<VaulsBootstrapPayload['minesState']>;
    coinsBalance?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.minesState) {
    throw new Error(data.error || 'Could not reveal tile.');
  }
  if (data.bootstrap) emitVaulsBootstrapUpdate(data.bootstrap);
  return {
    hitBomb: Boolean(data.hitBomb),
    autoCashedOut: Boolean(data.autoCashedOut),
    winCoins: Number(data.winCoins || 0),
    minesState: data.minesState,
    coinsBalance: Number(data.coinsBalance || 0),
  };
}

export async function cashoutMinesGameApi() {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/mines/cashout', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    winCoins?: number;
    multiplier?: number;
    minesState?: NonNullable<VaulsBootstrapPayload['minesState']>;
    coinsBalance?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.minesState) {
    throw new Error(data.error || 'Could not cash out Mines game.');
  }
  if (data.bootstrap) emitVaulsBootstrapUpdate(data.bootstrap);
  return {
    winCoins: Number(data.winCoins || 0),
    multiplier: Number(data.multiplier || 1),
    minesState: data.minesState,
    coinsBalance: Number(data.coinsBalance || 0),
  };
}

export async function exchangeCoinsToPhpApi(coins: number) {
  const headers = await getBearerHeader();
  const resp = await fetch('/api/vauls/coins/exchange', {
    method: 'POST',
    headers,
    body: JSON.stringify({ coins: Math.floor(coins) }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    coinsExchanged?: number;
    creditedCents?: number;
    coinsBalance?: number;
    bootstrap?: VaulsBootstrapPayload;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Could not exchange coins.');
  }
  if (data.bootstrap) emitVaulsBootstrapUpdate(data.bootstrap);
  return {
    coinsExchanged: Number(data.coinsExchanged || 0),
    creditedCents: Number(data.creditedCents || 0),
    coinsBalance: Number(data.coinsBalance || 0),
  };
}


