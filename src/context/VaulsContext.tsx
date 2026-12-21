import React, {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  clearStoredVaulsSession,
  getStoredVaulsSession,
  type StoredVaulsCloudSession,
  VAULS_AUTH_CHANGE_EVENT,
  VAULS_BOOTSTRAP_EVENT,
} from '../lib/firebase';
import {
  DEFAULT_ADMIN_SETTINGS,
  DEFAULT_WITHDRAWAL_SETTINGS,
  formatPhp,
  timestampToMillis,
} from '../lib/format';
import {
  claimPendingVerifiedReferralsForInviter,
  fetchActiveStories,
  fetchServerAdConfig,
  fetchVaulsBootstrap,
  type VaulsBootstrapPayload,
  verifyServerAdminAccess,
} from '../services/vaulsService';
import {
  type AdAccountDoc,
  type AdminSettingsDoc,
  type AdSessionDoc,
  type AdSlotCompletionDoc,
  AppView,
  type DailyBonusRecordDoc,
  type FeaturedTaskProgressDoc,
  type NotificationDoc,
  type PayoutProfileDoc,
  type ProfileDoc,
  type ReferralRecordDoc,
  type SpinAccountDoc,
  type TaskDoc,
  type TaskSubmissionDoc,
  type ToastMessage,
  type TransactionDoc,
  type UserDoc,
  type UserStoryDoc,
  type WalletDoc,
  type WheelSpinRecordDoc,
  type WheelPayoutRecordDoc,
  type ChallengeStateDoc,
  type MinesStateDoc,
  type WithdrawalRequestDoc,
  type WithdrawalSettingsDoc,
  type ShopRedemptionDoc,
  type CampaignStateDoc,
  type SpinBalanceDoc,
  type CellphoneGiveawayStateDoc,
  type CellphonePointTransactionDoc,
  type GiftsEntryMode,
  type ShopEntryMode,
} from '../types/vauls';

interface VaulsContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  userDoc: UserDoc | null;
  profileDoc: ProfileDoc | null;
  walletDoc: WalletDoc | null;
  adAccountDoc: AdAccountDoc | null;
  freeTokensClaimed: boolean;
  slotCompletions: AdSlotCompletionDoc[];
  adSessions: AdSessionDoc[];
  payoutProfileDoc: PayoutProfileDoc | null;
  withdrawalSettings: WithdrawalSettingsDoc;
  spinAccountDoc: SpinAccountDoc | null;
  wheelSpins: WheelSpinRecordDoc[];
  wheelPayoutHistory: WheelPayoutRecordDoc[];
  wheelRoundResetAtMs: number;
  coinsBalance: number;
  challengeState: ChallengeStateDoc;
  minesState: MinesStateDoc;
  campaignState: CampaignStateDoc | null;
  spinBalance: SpinBalanceDoc | null;
  cellphoneGiveaway: CellphoneGiveawayStateDoc | null;
  pointTransactions: CellphonePointTransactionDoc[];
  actionableTasksCount: number;
  needsOnboarding: boolean;
  profileLoading: boolean;
  isInitialLoading: boolean;
  loadingProgress: number;
  isAdmin: boolean;
  settings: AdminSettingsDoc;
  envAdUnitPath: string;
  transactions: TransactionDoc[];
  notifications: NotificationDoc[];
  unreadCount: number;
  tasks: TaskDoc[];
  submissions: TaskSubmissionDoc[];
  featuredTaskProgress: FeaturedTaskProgressDoc | null;
  dailyClaims: DailyBonusRecordDoc[];
  referralsInvited: ReferralRecordDoc[];
  withdrawals: WithdrawalRequestDoc[];
  shopRedemptions: ShopRedemptionDoc[];
  leaderboardProfiles: ProfileDoc[];
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  giftsEntryMode: GiftsEntryMode;
  setGiftsEntryMode: (mode: GiftsEntryMode) => void;
  navigateToGifts: (mode?: GiftsEntryMode) => void;
  shopEntryMode: ShopEntryMode;
  setShopEntryMode: (mode: ShopEntryMode) => void;
  navigateToShop: (mode?: ShopEntryMode) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  wheelModalOpen: boolean;
  setWheelModalOpen: (open: boolean) => void;
  wheelShowWelcomeIntro: boolean;
  setWheelShowWelcomeIntro: (show: boolean) => void;
  featuredTaskAutoOpen: boolean;
  setFeaturedTaskAutoOpen: (open: boolean) => void;
  navigateToTemuTaskFullscreen: () => void;
  cellphoneTaskCelebratePending: boolean;
  setCellphoneTaskCelebratePending: (pending: boolean) => void;
  telegramPopupOpen: boolean;
  setTelegramPopupOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  pushToast: (kind: ToastMessage['kind'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;

  // User Profile, Stories, and Direct Messaging State
  activeStories: UserStoryDoc[];
  refreshActiveStories: () => Promise<void>;
  selectedProfileUid: string | null;
  setSelectedProfileUid: (uid: string | null) => void;
  selectedChatUser: {
    uid: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    hasActiveStory?: boolean;
    activeStory?: UserStoryDoc | null;
  } | null;
  setSelectedChatUser: (
    user: {
      uid: string;
      username: string;
      displayName: string;
      avatarUrl: string;
      hasActiveStory?: boolean;
      activeStory?: UserStoryDoc | null;
    } | null
  ) => void;
  selectedStory: UserStoryDoc | null;
  setSelectedStory: (story: UserStoryDoc | null) => void;
  postStoryOpen: boolean;
  setPostStoryOpen: (open: boolean) => void;
  chatHeadsRefreshTrigger: number;
  triggerChatHeadsRefresh: () => void;
}

const VaulsContext = createContext<VaulsContextValue | null>(null);

function buildCloudFirebaseUserShim(session: StoredVaulsCloudSession): FirebaseUser {
  return {
    uid: session.uid,
    email: session.email,
    displayName: session.displayName,
    emailVerified: true,
    isAnonymous: false,
    photoURL: null,
    phoneNumber: null,
    providerId: 'password',
    tenantId: null,
    metadata: {},
    providerData: [
      {
        providerId: 'password',
        uid: session.email,
        displayName: session.displayName,
        email: session.email,
        phoneNumber: null,
        photoURL: null,
      },
    ],
    refreshToken: '',
    delete: async () => {},
    getIdToken: async () => session.sessionToken,
    getIdTokenResult: async () => ({
      token: session.sessionToken,
      authTime: new Date().toISOString(),
      issuedAtTime: new Date().toISOString(),
      expirationTime: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      signInProvider: 'password',
      signInSecondFactor: null,
      claims: {},
    }),
    reload: async () => {},
    toJSON: () => ({ uid: session.uid, email: session.email }),
  } as unknown as FirebaseUser;
}

function computeBootstrapSignature(p: VaulsBootstrapPayload): string {
  const u = p.userDoc;
  const pr = p.profileDoc;
  const w = p.walletDoc;
  const a = p.adAccountDoc;
  const s = p.spinAccountDoc;
  const pp = p.payoutProfileDoc;
  const fp = p.featuredTaskProgress;
  const tx0 = p.transactions?.[0];
  const n0 = p.notifications?.[0];
  const unreadNotifs = (p.notifications || []).filter((n) => !n.isRead).length;
  const subSig = (p.submissions || []).map((x) => `${x.submissionId}:${x.status}`).join(',');
  const wdSig = (p.withdrawals || []).map((x) => `${x.withdrawalId}:${x.status}`).join(',');
  const shopSig = (p.shopRedemptions || [])
    .map((x) => `${x.redemptionId}:${x.status}:${x.trackingNumber ?? ''}`)
    .join(',');
  const lbSig = (p.leaderboardProfiles || [])
    .slice(0, 15)
    .map(
      (x) =>
        `${x.uid}:${x.totalEligibleEarningsCents}:${x.weeklyEarningsCents}:${x.monthlyEarningsCents}:${x.username}`
    )
    .join(',');
  const stepSig = fp
    ? `${fp.status}:${fp.verificationStatus ?? ''}:${fp.currentStep}:${fp.rewardSpinsGranted ?? fp.rewardTokensGranted}:${(fp.uploadedSteps || []).join('.')}:${fp.updatedAt ?? ''}`
    : '';
  const campSig = p.campaignState
    ? `${p.campaignState.campaignType}:${p.campaignState.status}:${p.campaignState.expiresAtMs}`
    : '';
  const sb = p.spinBalance;
  const spinBalSig = sb
    ? `${sb.availableSpins}:${sb.welcomeSequenceIndex}:${sb.cumulativeWheelRewardCents}:${sb.referralSpinsEarned}:${sb.taskSpinsEarned}:${sb.totalSpinsUsed}`
    : '';
  const cg = p.cellphoneGiveaway;
  const cgSig = cg
    ? `${cg.selectedProductId}:${cg.currentPointsBasis}:${(cg.claimedBonusMilestones || []).join('.')}:${cg.referralPointsEarnedBasis}:${cg.redeemedOrderId}`
    : '';
  return [
    u?.uid ?? '',
    u?.status ?? '',
    u?.username ?? '',
    u?.recoveryEmail ?? '',
    u?.faceVerifiedForWithdrawal ? 1 : 0,
    pr?.displayName ?? '',
    pr?.avatarUrl?.length ?? 0,
    w?.availableBalanceCents ?? 0,
    w?.totalEarningsCents ?? 0,
    w?.pendingEarningsCents ?? 0,
    w?.totalWithdrawnCents ?? 0,
    w?.lastDailyClaimDateKey ?? '',
    w?.currentStreak ?? 0,
    w?.dailyAdsWatched ?? 0,
    a?.availableTokens ?? 0,
    a?.freeTokensClaimed ? 1 : 0,
    a?.completedSlotsCount ?? 0,
    (p.slotCompletions || []).length,
    s?.welcomeSpinClaimed ? 1 : 0,
    s?.lastDailySpinDateKey ?? '',
    s?.totalSpinsCount ?? 0,
    s?.bonusSpins ?? 0,
    s?.telegramPopupSeen ? 1 : 0,
    pp?.gcashNumber ?? '',
    pp?.paymayaNumber ?? '',
    pp?.fullLegalName ?? '',
    (p.transactions || []).length,
    tx0?.txId ?? '',
    tx0?.status ?? '',
    (p.notifications || []).length,
    unreadNotifs,
    n0?.notifId ?? '',
    (p.tasks || []).length,
    subSig,
    wdSig,
    shopSig,
    (p.dailyClaims || []).length,
    (p.wheelSpins || []).length,
    (p.wheelPayoutHistory || []).length,
    p.wheelRoundResetAtMs ?? 0,
    p.coinsBalance ?? 0,
    Object.keys(p.challengeState?.completed || {}).sort().join(','),
    Object.entries(p.challengeState?.timers || {}).map(([k, v]) => `${k}:${v}`).join(','),
    p.minesState?.freeBetsRemaining ?? 30,
    p.minesState?.activeGame?.gameId ?? '',
    p.minesState?.activeGame?.status ?? '',
    (p.minesState?.activeGame?.revealedIndices || []).length,
    (p.referralsInvited || []).length,
    stepSig,
    campSig,
    spinBalSig,
    cgSig,
    (p.pointTransactions || []).length,
    p.settings?.announcementTitle ?? '',
    p.settings?.announcementActive ? 1 : 0,
    lbSig,
  ].join('|');
}

export function VaulsProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [rawFirebaseUser, setRawFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudSession, setCloudSession] = useState<StoredVaulsCloudSession | null>(() =>
    getStoredVaulsSession()
  );

  const [profileLoading, setProfileLoading] = useState(false);
  const [docReady, setDocReady] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.readyState !== 'loading' : true
  );
  const [fontsReady, setFontsReady] = useState<boolean>(() =>
    typeof document === 'undefined' || !('fonts' in document)
  );
  const [adConfigLoaded, setAdConfigLoaded] = useState(false);
  const [initialStoriesLoaded, setInitialStoriesLoaded] = useState(false);
  const [bootstrapSettledUid, setBootstrapSettledUid] = useState<string | null>(null);
  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);
  const [profileDoc, setProfileDoc] = useState<ProfileDoc | null>(null);
  const [walletDoc, setWalletDoc] = useState<WalletDoc | null>(null);
  const [adAccountDoc, setAdAccountDoc] = useState<AdAccountDoc | null>(null);
  const [slotCompletions, setSlotCompletions] = useState<AdSlotCompletionDoc[]>([]);
  const [adSessions, setAdSessions] = useState<AdSessionDoc[]>([]);
  const [payoutProfileDoc, setPayoutProfileDoc] = useState<PayoutProfileDoc | null>(null);
  const [withdrawalSettings, setWithdrawalSettings] = useState<WithdrawalSettingsDoc>(
    DEFAULT_WITHDRAWAL_SETTINGS
  );
  const [spinAccountDoc, setSpinAccountDoc] = useState<SpinAccountDoc | null>(null);
  const [spinAccountLoaded, setSpinAccountLoaded] = useState(false);
  const [wheelSpins, setWheelSpins] = useState<WheelSpinRecordDoc[]>([]);
  const [wheelPayoutHistory, setWheelPayoutHistory] = useState<WheelPayoutRecordDoc[]>([]);
  const [wheelRoundResetAtMs, setWheelRoundResetAtMs] = useState<number>(0);
  const [coinsBalance, setCoinsBalance] = useState<number>(0);
  const [challengeState, setChallengeState] = useState<ChallengeStateDoc>({ completed: {}, timers: {} });
  const [minesState, setMinesState] = useState<MinesStateDoc>({
    freeBetsRemaining: 30,
    totalGames: 0,
    totalWins: 0,
    activeGame: null,
  });
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [settings, setSettings] = useState<AdminSettingsDoc>(DEFAULT_ADMIN_SETTINGS);
  const [envAdUnitPath, setEnvAdUnitPath] = useState<string>(() =>
    (import.meta.env.VITE_GAM_REWARDED_AD_UNIT || '').trim()
  );
  const [transactions, setTransactions] = useState<TransactionDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [tasks, setTasks] = useState<TaskDoc[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmissionDoc[]>([]);
  const [featuredTaskProgress, setFeaturedTaskProgress] =
    useState<FeaturedTaskProgressDoc | null>(null);
  const [dailyClaims, setDailyClaims] = useState<DailyBonusRecordDoc[]>([]);
  const [referralsInvited, setReferralsInvited] = useState<ReferralRecordDoc[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequestDoc[]>([]);
  const [shopRedemptions, setShopRedemptions] = useState<ShopRedemptionDoc[]>([]);
  const [leaderboardProfiles, setLeaderboardProfiles] = useState<ProfileDoc[]>([]);
  const [campaignState, setCampaignState] = useState<CampaignStateDoc | null>(null);
  const [spinBalance, setSpinBalance] = useState<SpinBalanceDoc | null>(null);
  const [cellphoneGiveaway, setCellphoneGiveaway] = useState<CellphoneGiveawayStateDoc | null>(null);
  const [pointTransactions, setPointTransactions] = useState<CellphonePointTransactionDoc[]>([]);

  const [activeView, setActiveView] = useState<AppView>(AppView.HOME);
  const [giftsEntryMode, setGiftsEntryMode] = useState<GiftsEntryMode>('hub');
  const [shopEntryMode, setShopEntryMode] = useState<ShopEntryMode>('catalog');
  const navigateToGifts = useCallback((mode: GiftsEntryMode = 'hub') => {
    setGiftsEntryMode(mode === 'cellphone' ? 'hub' : mode);
    setActiveView(AppView.DAILY_BONUS);
  }, []);
  const navigateToShop = useCallback((mode: ShopEntryMode = 'catalog') => {
    setShopEntryMode(mode);
    setActiveView(AppView.HOME);
  }, []);

  const [notificationsOpen, setNotificationsOpenState] = useState(false);
  const setNotificationsOpen = useCallback((open: boolean) => {
    if (open) {
      setActiveView(AppView.NOTIFICATIONS);
      setNotificationsOpenState(false);
    } else {
      setNotificationsOpenState(false);
    }
  }, []);
  const [wheelModalOpen, setWheelModalOpen] = useState(false);
  const [wheelShowWelcomeIntro, setWheelShowWelcomeIntro] = useState(false);
  const [featuredTaskAutoOpen, setFeaturedTaskAutoOpen] = useState(false);
  const [cellphoneTaskCelebratePending, setCellphoneTaskCelebratePending] = useState(false);
  const navigateToTemuTaskFullscreen = useCallback(() => {
    setWheelModalOpen(false);
    setWheelShowWelcomeIntro(false);
    setFeaturedTaskAutoOpen(true);
    setActiveView(AppView.TASKS);
  }, []);
  const [telegramPopupOpen, setTelegramPopupOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // User Profile, Stories, and Direct Messaging State
  const [activeStories, setActiveStories] = useState<UserStoryDoc[]>([]);
  const [selectedProfileUid, setSelectedProfileUid] = useState<string | null>(null);
  const [selectedChatUser, setSelectedChatUser] = useState<{
    uid: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    hasActiveStory?: boolean;
    activeStory?: UserStoryDoc | null;
  } | null>(null);
  const [selectedStory, setSelectedStory] = useState<UserStoryDoc | null>(null);
  const [postStoryOpen, setPostStoryOpen] = useState(false);
  const [chatHeadsRefreshTrigger, setChatHeadsRefreshTrigger] = useState(0);

  const triggerChatHeadsRefresh = useCallback(() => {
    setChatHeadsRefreshTrigger((prev) => prev + 1);
  }, []);

  const storiesSigRef = useRef('');
  const bootstrapSigRef = useRef('');

  const refreshActiveStories = useCallback(async () => {
    try {
      const list = await fetchActiveStories();
      const sig = list
        .map(
          (s) =>
            `${s.storyId}:${s.uid}:${s.createdAt}:${s.text?.length || 0}:${s.imageUrl?.length || 0}`
        )
        .join('|');
      if (sig !== storiesSigRef.current) {
        storiesSigRef.current = sig;
        startTransition(() => {
          setActiveStories(list);
        });
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    let active = true;
    void refreshActiveStories().finally(() => {
      if (active) setInitialStoriesLoaded(true);
    });
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshActiveStories();
      }
    }, 45000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [refreshActiveStories]);

  // Track real browser document & font readiness for live loading progress
  useEffect(() => {
    if (document.readyState !== 'loading') {
      setDocReady(true);
    } else {
      const markReady = () => setDocReady(true);
      window.addEventListener('DOMContentLoaded', markReady, { once: true });
      window.addEventListener('load', markReady, { once: true });
      return () => {
        window.removeEventListener('DOMContentLoaded', markReady);
        window.removeEventListener('load', markReady);
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!('fonts' in document)) {
      setFontsReady(true);
      return;
    }
    let mounted = true;
    void document.fonts.ready.then(() => {
      if (mounted) setFontsReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const claimingReferralsRef = useRef(false);
  const autoShownTelegramUidRef = useRef<string>('');
  const hydratedViaEventUidRef = useRef<string>('');

  const firebaseUser = useMemo<FirebaseUser | null>(() => {
    if (cloudSession) {
      return buildCloudFirebaseUserShim(cloudSession);
    }
    return rawFirebaseUser;
  }, [cloudSession, rawFirebaseUser]);

  const resetAllAccountState = useCallback(() => {
    setUserDoc(null);
    setProfileDoc(null);
    setWalletDoc(null);
    setAdAccountDoc(null);
    setSlotCompletions([]);
    setAdSessions([]);
    setPayoutProfileDoc(null);
    setWithdrawalSettings(DEFAULT_WITHDRAWAL_SETTINGS);
    setSpinAccountDoc(null);
    setSpinAccountLoaded(false);
    setWheelSpins([]);
    setWheelPayoutHistory([]);
    setWheelRoundResetAtMs(0);
    setCoinsBalance(0);
    setChallengeState({ completed: {}, timers: {} });
    setMinesState({ freeBetsRemaining: 30, totalGames: 0, totalWins: 0, activeGame: null });
    setNeedsOnboarding(false);
    setIsAdmin(false);
    setTransactions([]);
    setNotifications([]);
    setTasks([]);
    setSubmissions([]);
    setFeaturedTaskProgress(null);
    setDailyClaims([]);
    setReferralsInvited([]);
    setWithdrawals([]);
    setShopRedemptions([]);
    setLeaderboardProfiles([]);
    setCampaignState(null);
    setSpinBalance(null);
    setCellphoneGiveaway(null);
    setPointTransactions([]);
    setGiftsEntryMode('hub');
    setShopEntryMode('catalog');
    setWheelModalOpen(false);
    setWheelShowWelcomeIntro(false);
    setFeaturedTaskAutoOpen(false);
    setCellphoneTaskCelebratePending(false);
    setTelegramPopupOpen(false);
    autoShownTelegramUidRef.current = '';
    hydratedViaEventUidRef.current = '';
    bootstrapSigRef.current = '';
    setBootstrapSettledUid(null);
    setActiveView(AppView.HOME);
  }, []);

  const applyBootstrapPayload = useCallback(
    (payload: VaulsBootstrapPayload, options?: { isBackgroundPoll?: boolean }) => {
      const nextSig = computeBootstrapSignature(payload);
      if (options?.isBackgroundPoll && nextSig === bootstrapSigRef.current) {
        return;
      }
      bootstrapSigRef.current = nextSig;

      const commitState = () => {
        setUserDoc(payload.userDoc || null);
        setProfileDoc(payload.profileDoc || null);
        setWalletDoc(payload.walletDoc || null);
        setAdAccountDoc(payload.adAccountDoc || null);
        setSpinAccountDoc(payload.spinAccountDoc || null);
        setSpinAccountLoaded(true);
        setPayoutProfileDoc(payload.payoutProfileDoc || null);
        setSettings(
          payload.settings
            ? { ...DEFAULT_ADMIN_SETTINGS, ...payload.settings }
            : DEFAULT_ADMIN_SETTINGS
        );
        setWithdrawalSettings(
          payload.withdrawalSettings
            ? { ...DEFAULT_WITHDRAWAL_SETTINGS, ...payload.withdrawalSettings }
            : DEFAULT_WITHDRAWAL_SETTINGS
        );
        setNeedsOnboarding(!payload.userDoc && !payload.profileDoc);

        const sortedTasks = [...(payload.tasks || [])].sort(
          (a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)
        );
        setTasks(sortedTasks);

        setLeaderboardProfiles(payload.leaderboardProfiles || []);

        const sortedSlots = [...((payload.slotCompletions || []) as AdSlotCompletionDoc[])].sort(
          (a, b) => a.slotNumber - b.slotNumber
        );
        setSlotCompletions(sortedSlots);

        const sortedTx = [...(payload.transactions || [])].sort(
          (a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)
        );
        setTransactions(sortedTx);

        const sortedNotifs = [...(payload.notifications || [])].sort(
          (a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)
        );
        setNotifications(sortedNotifs);

        setDailyClaims(payload.dailyClaims || []);
        setSubmissions(payload.submissions || []);
        setFeaturedTaskProgress(payload.featuredTaskProgress || null);
        setWithdrawals(payload.withdrawals || []);
        setShopRedemptions(payload.shopRedemptions || []);
        setWheelSpins(payload.wheelSpins || []);
        setWheelPayoutHistory(payload.wheelPayoutHistory || []);
        setWheelRoundResetAtMs(Number(payload.wheelRoundResetAtMs || 0));
        setCoinsBalance(Math.max(0, Math.floor(Number(payload.coinsBalance || 0))));
        setChallengeState(payload.challengeState || { completed: {}, timers: {} });
        setMinesState(
          payload.minesState || { freeBetsRemaining: 30, totalGames: 0, totalWins: 0, activeGame: null }
        );
        setReferralsInvited(payload.referralsInvited || []);
        setCampaignState(payload.campaignState || null);
        setSpinBalance(payload.spinBalance || null);
        setCellphoneGiveaway(payload.cellphoneGiveaway || null);
        setPointTransactions(payload.pointTransactions || []);
        if (payload.userDoc?.uid) {
          setBootstrapSettledUid(payload.userDoc.uid);
        } else if (payload.profileDoc?.uid) {
          setBootstrapSettledUid(payload.profileDoc.uid);
        }
        setProfileLoading(false);
      };

      if (options?.isBackgroundPoll) {
        startTransition(commitState);
      } else {
        commitState();
      }
    },
    []
  );

  const pushToast = useCallback(
    (kind: ToastMessage['kind'], title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, kind, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Capture ?ref=CODE from referral link URL on initial visit
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    if (refParam && /^[a-zA-Z0-9_]{3,24}$/.test(refParam.trim())) {
      try {
        localStorage.setItem('vauls_pending_ref', refParam.trim().toUpperCase());
        localStorage.setItem('vauls_pending_ref_source', 'referral_link');
      } catch {
        // ignore storage restrictions
      }
    }
    void fetchServerAdConfig()
      .then((cfg) => {
        if (cfg.envAdUnitPath) {
          setEnvAdUnitPath(cfg.envAdUnitPath);
        }
      })
      .finally(() => {
        setAdConfigLoaded(true);
      });
  }, []);

  // Listen to instant bootstrap state updates from server mutations (0ms UI updates, zero WebSocket lag)
  useEffect(() => {
    const onBootstrapEvent = (ev: Event) => {
      const custom = ev as CustomEvent<VaulsBootstrapPayload>;
      if (custom.detail) {
        if (custom.detail.userDoc?.uid) {
          hydratedViaEventUidRef.current = custom.detail.userDoc.uid;
        }
        applyBootstrapPayload(custom.detail);
      }
    };

    const onSessionChange = () => {
      const nextCloud = getStoredVaulsSession();
      setCloudSession(nextCloud);
      if (!nextCloud && !auth.currentUser) {
        resetAllAccountState();
      }
    };

    window.addEventListener(VAULS_BOOTSTRAP_EVENT, onBootstrapEvent);
    window.addEventListener(VAULS_AUTH_CHANGE_EVENT, onSessionChange);
    window.addEventListener('storage', onSessionChange);

    return () => {
      window.removeEventListener(VAULS_BOOTSTRAP_EVENT, onBootstrapEvent);
      window.removeEventListener(VAULS_AUTH_CHANGE_EVENT, onSessionChange);
      window.removeEventListener('storage', onSessionChange);
    };
  }, [applyBootstrapPayload, resetAllAccountState]);

  // Listen to Firebase Google Auth state
  useEffect(() => {
    if (getStoredVaulsSession()) {
      setAuthReady(true);
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setRawFirebaseUser(u);
      setAuthReady(true);
      if (!u && !getStoredVaulsSession()) {
        resetAllAccountState();
      }
    });
    return () => unsub();
  }, [resetAllAccountState]);

  const refreshAuthUser = useCallback(async () => {
    const stored = getStoredVaulsSession();
    if (stored) {
      const fresh = await fetchVaulsBootstrap();
      applyBootstrapPayload(fresh);
      return;
    }
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setRawFirebaseUser({ ...auth.currentUser } as FirebaseUser);
    const fresh = await fetchVaulsBootstrap();
    applyBootstrapPayload(fresh);
  }, [applyBootstrapPayload]);

  const logout = useCallback(async () => {
    clearStoredVaulsSession();
    setCloudSession(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    resetAllAccountState();
  }, [resetAllAccountState]);

  // Verify Admin status server-side for all authenticated admins
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setIsAdmin(false);
      return;
    }
    const emailLower = (firebaseUser.email || '').toLowerCase();
    const isKnownAdmin =
      emailLower === 'barrientosjustine51@gmail.com' ||
      emailLower === 'admin@vauls.app' ||
      userDoc?.username === 'vauls_admin' ||
      userDoc?.username === 'barrientosjustine51' ||
      userDoc?.username === 'admin_justine';

    if (isKnownAdmin) {
      setIsAdmin(true);
      return;
    }

    let cancelled = false;
    void verifyServerAdminAccess().then((allowed) => {
      if (!cancelled) setIsAdmin(allowed);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.email, userDoc?.username]);

  // Hydrate account state cleanly via single fast HTTP bootstrap + periodic background refresh
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      setProfileLoading(false);
      return;
    }

    let cancelled = false;
    const uid = firebaseUser.uid;

    // If register/login already hydrated this exact UID synchronously, skip redundant loading spinner
    if (hydratedViaEventUidRef.current !== uid) {
      setProfileLoading(true);
    }

    const loadState = async () => {
      try {
        const payload = await fetchVaulsBootstrap();
        if (!cancelled) {
          hydratedViaEventUidRef.current = uid;
          applyBootstrapPayload(payload);
        }
      } catch (err) {
        if (!cancelled) {
          setBootstrapSettledUid(uid);
          setProfileLoading(false);
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('Authentication required') && getStoredVaulsSession()) {
            clearStoredVaulsSession();
            setCloudSession(null);
            resetAllAccountState();
          }
        }
      } finally {
        if (!cancelled) {
          setBootstrapSettledUid(uid);
        }
      }
    };

    void loadState();

    // Lightweight 60-second background sync when tab is visible (0 re-renders if unchanged)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchVaulsBootstrap()
          .then((payload) => {
            if (!cancelled) applyBootstrapPayload(payload, { isBackgroundPoll: true });
          })
          .catch(() => {});
      }
    }, 60000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    authReady,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    applyBootstrapPayload,
    resetAllAccountState,
  ]);

  // Automatically settle any uncredited referrals for Google-authenticated accounts
  useEffect(() => {
    if (cloudSession || !firebaseUser?.emailVerified || !walletDoc || claimingReferralsRef.current) {
      return;
    }
    const uncredited = referralsInvited.filter(
      (r) => r.status === 'verified' && !r.creditedToWallet
    );
    if (uncredited.length === 0) return;

    claimingReferralsRef.current = true;
    void claimPendingVerifiedReferralsForInviter(firebaseUser.uid, uncredited)
      .then(({ watchAdsTotal, cashCentsTotal }) => {
        if (watchAdsTotal > 0 || cashCentsTotal > 0) {
          void fetchVaulsBootstrap().then(applyBootstrapPayload).catch(() => {});
          const parts: string[] = [];
          if (cashCentsTotal > 0) parts.push(`+${formatPhp(cashCentsTotal)} PHP credits`);
          if (watchAdsTotal > 0) {
            parts.push(
              `+${watchAdsTotal} Bonus Task ${watchAdsTotal === 1 ? 'token' : 'tokens'}`
            );
          }
          pushToast(
            'success',
            'Referral Bonus Credited!',
            `You received ${parts.join(' and ')} from referral link signups.`
          );
        }
      })
      .finally(() => {
        claimingReferralsRef.current = false;
      });
  }, [
    cloudSession,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    walletDoc,
    referralsInvited,
    pushToast,
    applyBootstrapPayload,
  ]);

  // Telegram announcement popup is retired; in-app Customer Service handles support directly.

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const freeTokensClaimed = Boolean(adAccountDoc?.freeTokensClaimed);

  const actionableTasksCount = useMemo(() => {
    const submissionByTaskId = new Map<string, TaskSubmissionDoc>();
    for (const sub of submissions) {
      submissionByTaskId.set(sub.taskId, sub);
    }
    let availableTaskItems = 0;
    for (const task of tasks) {
      if (!task.isActive) continue;
      const sub = submissionByTaskId.get(task.taskId);
      if (!sub || sub.status === 'in_progress' || sub.status === 'rejected') {
        availableTaskItems += 1;
      }
    }
    const temuDoneOrPending =
      featuredTaskProgress?.status === 'verified' ||
      featuredTaskProgress?.verificationStatus === 'approved' ||
      featuredTaskProgress?.verificationStatus === 'pending_review';
    const featuredPending = temuDoneOrPending ? 0 : 1;
    return featuredPending + availableTaskItems;
  }, [featuredTaskProgress?.status, featuredTaskProgress?.verificationStatus, tasks, submissions]);

  const isInitialLoading = useMemo(() => {
    if (!authReady) return true;
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    if (profileLoading) return true;
    if (!userDoc && !needsOnboarding && bootstrapSettledUid !== firebaseUser.uid) {
      return true;
    }
    return false;
  }, [authReady, firebaseUser, profileLoading, userDoc, needsOnboarding, bootstrapSettledUid]);

  const loadingProgress = useMemo(() => {
    if (!isInitialLoading) return 100;
    let pct = 12; // Core React runtime initialized
    if (docReady) pct += 14;
    if (fontsReady) pct += 10;
    if (adConfigLoaded) pct += 12;
    if (initialStoriesLoaded) pct += 12;
    if (authReady) pct += 24;
    if (userDoc || profileDoc) pct += 12;
    return Math.min(96, pct);
  }, [
    isInitialLoading,
    docReady,
    fontsReady,
    adConfigLoaded,
    initialStoriesLoaded,
    authReady,
    userDoc,
    profileDoc,
  ]);

  const value = useMemo<VaulsContextValue>(
    () => ({
      authReady,
      firebaseUser,
      userDoc,
      profileDoc,
      walletDoc,
      adAccountDoc,
      freeTokensClaimed,
      slotCompletions,
      adSessions,
      payoutProfileDoc,
      withdrawalSettings,
      spinAccountDoc,
      wheelSpins,
      wheelPayoutHistory,
      wheelRoundResetAtMs,
      coinsBalance,
      challengeState,
      minesState,
      campaignState,
      spinBalance,
      cellphoneGiveaway,
      pointTransactions,
      actionableTasksCount,
      needsOnboarding,
      profileLoading,
      isInitialLoading,
      loadingProgress,
      isAdmin,
      settings,
      envAdUnitPath,
      transactions,
      notifications,
      unreadCount,
      tasks,
      submissions,
      featuredTaskProgress,
      dailyClaims,
      referralsInvited,
      withdrawals,
      shopRedemptions,
      leaderboardProfiles,
      activeView,
      setActiveView,
      giftsEntryMode,
      setGiftsEntryMode,
      navigateToGifts,
      shopEntryMode,
      setShopEntryMode,
      navigateToShop,
      notificationsOpen,
      setNotificationsOpen,
      wheelModalOpen,
      setWheelModalOpen,
      wheelShowWelcomeIntro,
      setWheelShowWelcomeIntro,
      featuredTaskAutoOpen,
      setFeaturedTaskAutoOpen,
      navigateToTemuTaskFullscreen,
      cellphoneTaskCelebratePending,
      setCellphoneTaskCelebratePending,
      telegramPopupOpen,
      setTelegramPopupOpen,
      toasts,
      pushToast,
      dismissToast,
      refreshAuthUser,
      logout,
      activeStories,
      refreshActiveStories,
      selectedProfileUid,
      setSelectedProfileUid,
      selectedChatUser,
      setSelectedChatUser,
      selectedStory,
      setSelectedStory,
      postStoryOpen,
      setPostStoryOpen,
      chatHeadsRefreshTrigger,
      triggerChatHeadsRefresh,
    }),
    [
      authReady,
      firebaseUser,
      userDoc,
      profileDoc,
      walletDoc,
      adAccountDoc,
      freeTokensClaimed,
      slotCompletions,
      adSessions,
      payoutProfileDoc,
      withdrawalSettings,
      spinAccountDoc,
      wheelSpins,
      wheelPayoutHistory,
      wheelRoundResetAtMs,
      coinsBalance,
      challengeState,
      minesState,
      campaignState,
      spinBalance,
      cellphoneGiveaway,
      pointTransactions,
      actionableTasksCount,
      needsOnboarding,
      profileLoading,
      isInitialLoading,
      loadingProgress,
      isAdmin,
      settings,
      envAdUnitPath,
      transactions,
      notifications,
      unreadCount,
      tasks,
      submissions,
      featuredTaskProgress,
      dailyClaims,
      referralsInvited,
      withdrawals,
      shopRedemptions,
      leaderboardProfiles,
      activeView,
      giftsEntryMode,
      navigateToGifts,
      shopEntryMode,
      navigateToShop,
      notificationsOpen,
      wheelModalOpen,
      wheelShowWelcomeIntro,
      featuredTaskAutoOpen,
      navigateToTemuTaskFullscreen,
      cellphoneTaskCelebratePending,
      telegramPopupOpen,
      toasts,
      pushToast,
      dismissToast,
      refreshAuthUser,
      logout,
      activeStories,
      refreshActiveStories,
      selectedProfileUid,
      selectedChatUser,
      selectedStory,
      postStoryOpen,
      chatHeadsRefreshTrigger,
      triggerChatHeadsRefresh,
    ]
  );

  return <VaulsContext.Provider value={value}>{children}</VaulsContext.Provider>;
}

export function useVauls(): VaulsContextValue {
  const ctx = useContext(VaulsContext);
  if (!ctx) {
    throw new Error('useVauls must be used inside VaulsProvider.');
  }
  return ctx;
}
