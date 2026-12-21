import type { Timestamp } from 'firebase/firestore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export enum AppView {
  HOME = 'home',
  SHOP = 'shop',
  TASKS = 'tasks',
  DAILY_BONUS = 'daily_bonus',
  INVITE_FRIENDS = 'invite_friends',
  LEADERBOARD = 'leaderboard',
  WALLET = 'wallet',
  BIND_WALLET = 'bind_wallet',
  SETTINGS = 'settings',
  NOTIFICATIONS = 'notifications',
  CUSTOMER_SERVICE = 'customer_service',
  ABOUT = 'about',
  ADMIN = 'admin',
}

export enum AuthView {
  WELCOME = 'welcome',
  LOGIN = 'login',
  REGISTER = 'register',
  FORGOT_PASSWORD = 'forgot_password',
  RESET_PASSWORD = 'reset_password',
}

export type AccountStatus = 'active' | 'suspended';

export interface UserDoc {
  uid: string;
  email: string;
  fullName: string;
  username: string;
  referralCode: string;
  referredByUid: string;
  referredByCode: string;
  status: AccountStatus;
  notificationsEnabled: boolean;
  recoveryEmail?: string;
  faceVerifiedForWithdrawal?: boolean;
  faceVerifiedAt?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ProfileDoc {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  referralCode: string;
  totalEligibleEarningsCents: number;
  weeklyEarningsCents: number;
  monthlyEarningsCents: number;
  weekKey: string;
  monthKey: string;
  status: AccountStatus;
  hiddenFromLeaderboard?: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WalletDoc {
  uid: string;
  availableBalanceCents: number;
  totalEarningsCents: number;
  pendingEarningsCents: number;
  totalWithdrawnCents: number;
  adEarningsCents: number;
  referralEarningsCents: number;
  dailyAdsWatched: number;
  dailyAdsDateKey: string;
  bonusAdSlots: number;
  totalInvited: number;
  successfulReferrals: number;
  currentStreak: number;
  lastDailyClaimDateKey: string;
  lastAdRecordId: string;
  lastCreditedReferralUid: string;
  lastWithdrawalId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type TransactionType =
  | 'watch_ad'
  | 'welcome_tokens'
  | 'welcome_spin'
  | 'wheel_cashout'
  | 'daily_spin_cash'
  | 'daily_spin_tokens'
  | 'referral_spin'
  | 'temu_task_spins'
  | 'cellphone_points'
  | 'free_cellphone_order'
  | 'daily_bonus'
  | 'referral_bonus'
  | 'task_reward'
  | 'leaderboard_prize'
  | 'withdrawal_hold'
  | 'withdrawal_paid'
  | 'withdrawal_refund'
  | 'shop_redemption'
  | 'shop_refund';

export interface TransactionDoc {
  txId: string;
  uid: string;
  type: TransactionType;
  direction: 'credit' | 'debit';
  amountCents: number;
  rewardSpins?: number;
  status: 'completed' | 'pending' | 'rejected';
  title: string;
  description: string;
  referenceId: string;
  createdAt: Timestamp | null;
}

export interface AdAccountDoc {
  uid: string;
  availableTokens: number;
  totalTokensEarned: number;
  totalTokensUsed: number;
  freeTokensClaimed: boolean;
  completedSlotsCount: number;
  totalSlots: number;
  lastSessionId: string;
  lastReferralTokenUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FreeTokenClaimDoc {
  uid: string;
  tokensGranted: number;
  createdAt: Timestamp | null;
}

export type AdSessionStatus = 'started' | 'opened' | 'awaiting_postback' | 'completed';

export interface AdSessionDoc {
  sessionId: string;
  uid: string;
  slotNumber: number;
  selectedAdUrl: string;
  status: AdSessionStatus;
  postbackVerified: boolean;
  rewardCents: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdSlotCompletionDoc {
  slotDocId: string;
  uid: string;
  slotNumber: number;
  sessionId: string;
  selectedAdUrl: string;
  rewardCents: number;
  createdAt: Timestamp | null;
}

export interface WatchAdRecordDoc {
  recordId: string;
  uid: string;
  adUnitPath: string;
  sessionNonce: string;
  rewardCents: number;
  dateKey: string;
  watchDurationSec: number;
  createdAt: Timestamp | null;
}

export interface DailyBonusRecordDoc {
  claimId: string;
  uid: string;
  dateKey: string;
  claimYear: number;
  claimMonth: number;
  claimDay: number;
  streakDay: number;
  rewardCents: number;
  rewardSpins?: number;
  createdAt: Timestamp | null;
}

export interface ReferralRecordDoc {
  referredUid: string;
  referredUsername: string;
  inviterUid: string;
  inviterCode: string;
  cashRewardCents: number;
  coinsRewardGranted?: number;
  bonusAdsGranted: number;
  spinsGranted?: number;
  cellphonePointsBasisGranted?: number;
  referredTotalEarningsCents?: number;
  milestone50Paid?: boolean;
  milestone50PaidAt?: string;
  milestone500Paid?: boolean;
  milestone500PaidAt?: string;
  milestoneRewardCents?: number;
  status: 'verified' | 'flagged';
  creditedToWallet: boolean;
  createdAt: Timestamp | string | null;
  updatedAt: Timestamp | string | null;
}

export type TaskCategory = 'telegram' | 'facebook' | 'download' | 'video' | 'social' | 'website';

export interface TaskDoc {
  taskId: string;
  title: string;
  description: string;
  instructions: string;
  category: TaskCategory;
  targetUrl: string;
  rewardCents: number;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type TaskSubmissionStatus = 'in_progress' | 'pending' | 'approved' | 'rejected';

export interface TaskSubmissionDoc {
  submissionId: string;
  taskId: string;
  taskTitle: string;
  uid: string;
  username: string;
  rewardCents: number;
  status: TaskSubmissionStatus;
  proofText: string;
  proofImageDataUrl: string;
  rejectionReason: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type FeaturedTaskStatus =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'verified'
  | 'rejected';

export interface FeaturedTaskFailedStep {
  step: 1 | 2 | 3 | 4;
  reason: string;
}

export interface FeaturedTaskRewardBreakdown {
  baseTokens: number;
  clarityBonus: number;
  firstTryBonus: number;
}

export interface FeaturedTaskProgressDoc {
  taskId: string;
  status: FeaturedTaskStatus;
  verificationStatus?: 'not_started' | 'in_progress' | 'pending_review' | 'approved' | 'rejected';
  currentStep: 0 | 1 | 2 | 3 | 4 | 5;
  screenshots: {
    step1?: string;
    step2?: string;
    step3?: string;
    step4?: string;
  };
  uploadedSteps: number[];
  attemptCount: number;
  rewardTokensGranted: number;
  rewardSpinsGranted?: number;
  spinsAwarded?: number;
  submissionId?: string;
  submittedAt?: string;
  permanentlyCompleted?: boolean;
  rewardBreakdown?: FeaturedTaskRewardBreakdown;
  verifiedAt?: string;
  verificationSummary?: string;
  failedSteps?: FeaturedTaskFailedStep[];
  updatedAt?: string;
}

export type CampaignType = 'none' | 'redeem_coins' | 'free_cellphone';
export type CampaignStatus = 'idle' | 'active' | 'expired' | 'completed';

export interface CampaignStateDoc {
  uid: string;
  campaignType: CampaignType;
  status: CampaignStatus;
  startedAtMs: number;
  expiresAtMs: number;
  completedAtMs?: number;
}

export interface SpinBalanceDoc {
  uid: string;
  availableSpins: number;
  welcomeSpinsGranted: number;
  welcomeSequenceIndex: number;
  cumulativeWheelRewardCents: number;
  referralSpinsEarned: number;
  taskSpinsEarned: number;
  totalSpinsUsed: number;
  lastSpinId: string;
}

export interface WheelPayoutRecordDoc {
  id: string;
  amountCents: number;
  completedAtMs: number;
  completedAtIso: string;
}

export type ChallengeTaskId =
  | 'youtube_watch'
  | 'facebook_follow'
  | 'telegram_join'
  | 'app_download_1000';

export interface ChallengeStateDoc {
  completed: Record<string, number>;
  timers: Record<string, number>;
}

export interface MinesActiveGamePublic {
  gameId: string;
  betCoins: number;
  usedFreeBet: boolean;
  revealedIndices: number[];
  bombIndices?: number[];
  status: 'active' | 'cashed_out' | 'busted';
  multiplier: number;
  winCoins: number;
  nextMultiplier: number;
}

export interface MinesStateDoc {
  freeBetsRemaining: number;
  totalGames: number;
  totalWins: number;
  activeGame: MinesActiveGamePublic | null;
}

export interface CellphonePointTransactionDoc {
  pointTxId: string;
  uid: string;
  productId: string;
  source: string;
  pointsDeltaBasis: number;
  title: string;
  description: string;
  referenceId: string;
  createdAt: string;
}

export interface CellphoneGiveawayStateDoc {
  uid: string;
  selectedProductId: string;
  selectedProductName: string;
  selectedProductImageUrl: string;
  selectedProductRefPriceCents: number;
  currentPointsBasis: number;
  requiredPointsBasis: number;
  claimedBonusMilestones: number[];
  referralPointsEarnedBasis: number;
  redeemedOrderId: string;
}

export interface TemuAdminSubmissionDoc {
  submissionId: string;
  uid: string;
  username: string;
  userEmail: string;
  taskId: string;
  status: 'pending_review' | 'approved' | 'rejected';
  spinsCredited: number;
  verificationMode: string;
  reviewNote: string;
  screenshots: Partial<Record<'step1' | 'step2' | 'step3' | 'step4', string>>;
  submittedAt: string;
  updatedAt: string;
}

export type GiftsEntryMode = 'hub' | 'streak' | 'cellphone';
export type ShopEntryMode = 'catalog';

export type ActiveWithdrawalMethod = 'GCash' | 'PayMaya';
export type WithdrawalMethod =
  | ActiveWithdrawalMethod
  | 'Maya'
  | 'PayPal'
  | 'Wise'
  | 'Payoneer'
  | 'Bank Transfer';
export type WithdrawalStatus = 'pending' | 'processing' | 'approved' | 'rejected' | 'paid';

export const MIN_WITHDRAWAL_CENTS = 50000;
export const ALLOWED_WITHDRAWAL_AMOUNTS_CENTS = [50000, 100000] as const;
export type AllowedWithdrawalAmountCents = (typeof ALLOWED_WITHDRAWAL_AMOUNTS_CENTS)[number];

export interface WithdrawalRequestDoc {
  withdrawalId: string;
  uid: string;
  username: string;
  method: WithdrawalMethod;
  accountName: string;
  accountNumber: string;
  amountCents: number;
  feeCents?: number;
  netAmountCents?: number;
  processingTimeLabel?: string;
  bankName?: string;
  payoutDateLabel?: string;
  payoutTimeWindowLabel?: string;
  status: WithdrawalStatus;
  adminNote: string;
  createdAt: Timestamp | string | null;
  updatedAt: Timestamp | string | null;
}

export interface PayoutProfileDoc {
  uid: string;
  fullLegalName: string;
  dateOfBirth: string;
  countryOfResidence: string;
  completeAddress: string;
  houseNumber: string;
  street: string;
  barangayDistrict: string;
  cityMunicipality: string;
  provinceState: string;
  postalCode: string;
  phoneNumber: string;
  gcashNumber?: string;
  paymayaNumber?: string;
  paypalEmail: string;
  wiseEmail: string;
  wiseCurrency: string;
  wiseRecipientType: string;
  wiseAccountReference: string;
  payoneerEmail: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountType: string;
  bankCountry: string;
  bankCurrency: string;
  swiftBic: string;
  iban: string;
  routingNumber: string;
  bankBranchName: string;
  bankAddress: string;
  updatedAt: Timestamp | null;
}

export interface WithdrawalPayoutDetailsDoc {
  withdrawalId: string;
  uid: string;
  method: WithdrawalMethod;
  maskedDestination: string;
  amountCents: number;
  feeCents: number;
  netAmountCents: number;
  processingTimeLabel: string;
  payoutDateLabel?: string;
  payoutTimeWindowLabel?: string;
  accountHolderName: string;
  countryOfResidence: string;
  phoneNumber: string;
  payoutEmail: string;
  wiseCurrency: string;
  wiseRecipientType: string;
  wiseAccountReference: string;
  bankName: string;
  bankAccountNumber: string;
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
  createdAt: Timestamp | null;
}

export interface WithdrawalSettingsDoc {
  processingFeeCents: number;
  estimatedProcessingTime: string;
  gcashEnabled?: boolean;
  paymayaEnabled?: boolean;
  paypalEnabled: boolean;
  wiseEnabled: boolean;
  payoneerEnabled: boolean;
  bankTransferEnabled: boolean;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface SpinAccountDoc {
  uid: string;
  welcomeSpinClaimed: boolean;
  lastDailySpinDateKey: string;
  totalSpinsCount: number;
  totalSpinCashCents: number;
  totalSpinTokensEarned: number;
  lastSpinId: string;
  bonusSpins?: number;
  telegramPopupSeen: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WheelSpinRecordDoc {
  spinId: string;
  uid: string;
  spinType: 'welcome' | 'daily' | 'referral' | 'task' | 'low_reward';
  segmentIndex: number;
  segmentLabel: string;
  rewardType: 'cash' | 'tokens';
  rewardCents: number;
  rewardTokens: number;
  dateKey: string;
  createdAt: Timestamp | string | null;
}

export interface PreSpinOutcome {
  spinId: string;
  spinType: 'welcome' | 'daily' | 'referral' | 'task' | 'low_reward';
  segmentIndex: number;
  segmentLabel: string;
  rewardType: 'cash' | 'tokens';
  rewardCents: number;
  rewardTokens: number;
  dateKey: string;
  isBonusSpin?: boolean;
  remainingBonusSpins?: number;
  remainingSpinsAfterClaim?: number;
  availableSpinsAfter?: number;
  isWelcomeSpin?: boolean;
  welcomeStepNumber?: number;
  lowRewardModeActive?: boolean;
}

export type NotificationType =
  | 'watch_ad'
  | 'welcome_tokens'
  | 'welcome_spin'
  | 'daily_spin_cash'
  | 'daily_spin_tokens'
  | 'referral_spin'
  | 'temu_task_spins'
  | 'cellphone_points'
  | 'free_cellphone_order'
  | 'daily_bonus'
  | 'referral'
  | 'task_approved'
  | 'task_rejected'
  | 'leaderboard_prize'
  | 'withdrawal_approved'
  | 'withdrawal_rejected'
  | 'shop_redemption'
  | 'shop_status'
  | 'announcement';

export interface NotificationDoc {
  notifId: string;
  uid: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  amountCents: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminSettingsDoc {
  dailyAdLimit: number;
  minAdRewardCents: number;
  maxAdRewardCents: number;
  minReferralRewardCents: number;
  maxReferralRewardCents: number;
  referralBonusAds: number;
  minWithdrawalCents: number;
  day1Cents: number;
  day2Cents: number;
  day3Cents: number;
  day3Spins?: number;
  day4Cents: number;
  day5Cents: number;
  day6Cents: number;
  day7Cents: number;
  gamRewardedAdUnitPath: string;
  adWatchSeconds: number;
  announcementTitle: string;
  announcementBody: string;
  announcementActive: boolean;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface UserStoryDoc {
  storyId: string;
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  text: string;
  bgGradient: string;
  imageUrl?: string;
  createdAt: number;
  expiresAt: number;
}

export interface MessageReplySnippet {
  messageId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
}

export interface DirectMessageDoc {
  messageId: string;
  senderUid: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl: string;
  recipientUid: string;
  recipientUsername: string;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  messageType?: 'text' | 'image' | 'audio';
  replyTo?: MessageReplySnippet;
  reactions?: Record<string, string[]>;
  createdAt: number;
  isRead: boolean;
}

export interface PublicUserAccountSummary {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  availableBalanceCents: number;
  totalWithdrawnCents: number;
  totalInvited: number;
  totalAdsWatched: number;
  hasActiveStory: boolean;
  activeStory?: UserStoryDoc | null;
  friendshipStatus?: 'none' | 'pending_sent' | 'pending_received' | 'friends';
  friendRequestId?: string;
  isOnline?: boolean;
  lastActiveText?: string;
  createdAt?: string | null;
}

export interface FriendRequestDoc {
  requestId: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromAvatarUrl: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

export interface MessageThreadSummary {
  otherUid: string;
  otherUsername: string;
  otherDisplayName: string;
  otherAvatarUrl: string;
  hasActiveStory?: boolean;
  activeStory?: UserStoryDoc | null;
  unreadCount: number;
  lastMessageText: string;
  lastMessageTime: number;
  isOnline?: boolean;
  lastActiveText?: string;
  messages: DirectMessageDoc[];
}

export type ShopRedemptionStatus =
  | 'pending'
  | 'approved'
  | 'processing'
  | 'shipped'
  | 'in_transit'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export interface ShopProductDoc {
  productId: string;
  sortOrder: number;
  brand: string;
  category: string;
  name: string;
  seriesLabel: string;
  priceCents: number;
  specs: string;
  imageUrl: string;
  stock: number;
  enabled: boolean;
  updatedBy: string;
  createdAt: Timestamp | string | null;
  updatedAt: Timestamp | string | null;
}

export interface ShopRedemptionDoc {
  redemptionId: string;
  referenceNumber: string;
  uid: string;
  username: string;
  userEmail: string;
  productId: string;
  productName: string;
  productBrand: string;
  productImageUrl: string;
  amountCents: number;
  recipientName: string;
  contactPhone: string;
  shippingAddress: string;
  orderType?: 'paid_shop' | 'free_cellphone';
  barangay?: string;
  city?: string;
  province?: string;
  zipCode?: string;
  shippingFeeCents?: number;
  estimatedDeliveryLabel?: string;
  pointsUsedBasis?: number;
  status: ShopRedemptionStatus;
  adminNote: string;
  trackingNumber: string;
  refunded: boolean;
  createdAt: Timestamp | string | null;
  updatedAt: Timestamp | string | null;
}

export interface CommunityWithdrawalFeedItem {
  id: string;
  displayUser: string;
  method: ActiveWithdrawalMethod;
  amountCents: 50000 | 100000;
  timeAgoLabel: string;
  statusLabel: 'Paid' | 'Completed';
}

export interface CommunityReceivePhoneItem {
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
}

export interface CommunityFeedPayload {
  peopleWithdrawals: CommunityWithdrawalFeedItem[];
  receivePhones: CommunityReceivePhoneItem[];
}

export interface CustomerServiceMessage {
  msgId: string;
  uid: string;
  role: 'user' | 'agent';
  content: string;
  topicTag: string;
  needsAdminReview: boolean;
  createdAtMs: number;
}

export interface CustomerServiceThreadInfo {
  uid: string;
  username: string;
  lastMessagePreview: string;
  lastMessageAtMs: number;
  messageCount: number;
  escalationRequested: boolean;
  lastTopicTag: string;
}



