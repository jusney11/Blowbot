/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Bell,
  CheckCircle2,
  Gift,
  Headset,
  Info,
  Link2,
  LogOut,
  Shield,
  ShieldAlert,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { VaulsProvider, useVauls } from './context/VaulsContext';
import { formatUsd, getUtcDateParts, parseUserFriendlyError } from './lib/format';
import { AppView } from './types/vauls';
import { GrindBotLogo } from './components/BrandLogo';
import {
  Nav3DGiftIcon,
  Nav3DHomeIcon,
  Nav3DRankIcon,
  Nav3DUserBotIcon,
  Nav3DWalletIcon,
} from './components/ProfessionalIcons';
import {
  AuthFlowScreen,
  CompleteOnboardingScreen,
  EmailVerificationScreen,
} from './components/AuthViews';
import { HomeView } from './components/HomeView';
import { ChallengeView } from './components/ChallengeView';
import { DailyBonusView } from './components/DailyBonusView';
import { InviteFriendsView } from './components/InviteFriendsView';
import { LeaderboardView } from './components/LeaderboardView';
import { WalletView } from './components/WalletView';
import { BindWalletView } from './components/BindWalletView';
import { SettingsView } from './components/SettingsView';
import { NotificationsView } from './components/NotificationsView';
import { AboutView } from './components/AboutView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { WheelSpinModal } from './components/WheelSpinModal';
import { FloatingChatHeads } from './components/FloatingChatHeads';
import { CustomerServiceView } from './components/CustomerServiceView';
import { UserProfileModal } from './components/UserProfileModal';
import { DirectMessageModal } from './components/DirectMessageModal';
import { StoryViewerModal } from './components/StoryViewerModal';
import { PostStoryModal } from './components/PostStoryModal';
import { FriendRequestSideOverlay } from './components/FriendRequestSideOverlay';
import { FuturisticLoadingScreen } from './components/FuturisticLoadingScreen';
import { FreeCellphonePromoModal } from './components/FreeCellphonePromoModal';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, message: parseUserFriendlyError(error) };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen vauls-bg flex items-center justify-center p-6">
          <div className="max-w-md w-full vauls-card rounded-3xl p-7 text-center space-y-4">
            <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
            <h1 className="font-display text-xl font-bold text-white">Something went wrong</h1>
            <p className="text-xs text-sky-100/85 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="vauls-btn-primary px-6 py-2.5 rounded-xl text-xs font-bold text-white"
            >
              Reload BlowBot
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ToastContainer() {
  const { toasts, dismissToast } = useVauls();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'success'
            ? CheckCircle2
            : toast.kind === 'error'
            ? XCircle
            : Info;
        const iconColor =
          toast.kind === 'success'
            ? 'text-emerald-400'
            : toast.kind === 'error'
            ? 'text-rose-400'
            : 'text-sky-300';
        return (
          <div
            key={toast.id}
            className="pointer-events-auto rounded-2xl p-4 shadow-[0_12px_28px_rgba(6,78,59,0.2)] bg-gradient-to-b from-white via-[#f9fcfd] to-[#ebf4f8] border border-emerald-300/60 flex items-start gap-3"
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-black text-[#081a36]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[#334e68] mt-0.5 leading-snug">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-slate-400 hover:text-[#081a36] p-1"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

const DESKTOP_NAV_ITEMS = [
  { view: AppView.HOME, label: 'Home', Icon: Nav3DHomeIcon },
  { view: AppView.TASKS, label: 'Challenge', Icon: Gift },
  { view: AppView.DAILY_BONUS, label: 'Gifts', Icon: Nav3DGiftIcon },
  { view: AppView.INVITE_FRIENDS, label: 'Invite Friends', Icon: Users },
  { view: AppView.LEADERBOARD, label: 'Leaderboard', Icon: Nav3DRankIcon },
  { view: AppView.WALLET, label: 'Wallet', Icon: Nav3DWalletIcon },
  { view: AppView.BIND_WALLET, label: 'Bind E-Wallet', Icon: Link2 },
  { view: AppView.NOTIFICATIONS, label: 'Notifications', Icon: Bell },
  { view: AppView.CUSTOMER_SERVICE, label: 'Customer Service', Icon: Headset },
  { view: AppView.SETTINGS, label: 'Me', Icon: Nav3DUserBotIcon },
  { view: AppView.ABOUT, label: 'About BlowBot', Icon: Info },
] as const;

// Clean 5-Slot Mobile Fixed Bottom Navigation (exact attached image)
const BOTTOM_NAV_IMAGE_URL =
  '/assets/aistudio/file_00000000046482099dfa573d4ffc6a57_1ced56fa.png';

function VaulsWorkspaceShell() {
  const {
    firebaseUser,
    userDoc,
    walletDoc,
    needsOnboarding,
    isInitialLoading,
    loadingProgress,
    isAdmin,
    unreadCount,
    actionableTasksCount,
    activeView,
    setActiveView,
    navigateToGifts,
    logout,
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
    refreshActiveStories,
  } = useVauls();

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeView]);

  if (isInitialLoading) {
    return <div className="min-h-screen vauls-bg" />;
  }

  if (!firebaseUser) {
    return <AuthFlowScreen />;
  }

  if (!firebaseUser.emailVerified) {
    return <EmailVerificationScreen />;
  }

  if (needsOnboarding || !userDoc) {
    return <CompleteOnboardingScreen />;
  }

  if (userDoc.status === 'suspended') {
    return (
      <div className="min-h-screen vauls-bg flex items-center justify-center p-6">
        <div className="max-w-md w-full vauls-card rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">Account Suspended</h1>
          <p className="text-sm text-sky-100/85 leading-relaxed">
            Your BlowBot account (@{userDoc.username}) has been suspended by an administrator due to a
            policy or verification violation.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="vauls-btn-primary px-6 py-3 rounded-2xl text-sm font-bold text-white inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const { dateKey } = getUtcDateParts();
  const dailyBonusClaimable = walletDoc?.lastDailyClaimDateKey !== dateKey;

  return (
    <div className="min-h-screen vauls-bg flex relative">
      {/* Desktop Navigation Sidebar (lg+) */}
      <aside className="hidden lg:flex lg:w-64 xl:w-72 flex-col justify-between border-r border-emerald-200/85 bg-white/85 backdrop-blur-md p-6 shrink-0 sticky top-0 h-screen overflow-y-auto shadow-[4px_0_24px_rgba(6,78,59,0.08)]">
        <div className="space-y-7">
          <GrindBotLogo size="md" showTagline />

          <div className="vauls-hero-card rounded-2xl p-4">
            <p className="text-xs text-emerald-100 font-semibold">Available Balance</p>
            <p className="font-mono-num text-2xl font-extrabold text-white mt-0.5">
              {formatUsd(walletDoc?.availableBalanceCents ?? 0)}
            </p>
          </div>

          <nav className="space-y-1">
            {DESKTOP_NAV_ITEMS.map(({ view, label, Icon }) => {
              const active = activeView === view;
              const showTasksBadge = view === AppView.TASKS && actionableTasksCount > 0;
              const showStreakBadge = view === AppView.DAILY_BONUS && dailyBonusClaimable;
              const showNotifBadge = view === AppView.NOTIFICATIONS && unreadCount > 0;
              return (
                <button
                  key={view}
                  type="button"
                  onClick={() => {
                    if (view === AppView.DAILY_BONUS) {
                      navigateToGifts('hub');
                    } else {
                      setActiveView(view);
                    }
                  }}
                  className={`w-full min-h-[44px] px-4 rounded-full flex items-center justify-between gap-3 text-sm font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'vauls-btn-primary text-white'
                      : 'text-[#081a36] hover:text-[#047a3b] hover:bg-emerald-50'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="relative inline-flex items-center justify-center shrink-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          view === AppView.NOTIFICATIONS && unreadCount > 0
                            ? 'grindbot-bell-ring'
                            : ''
                        }`}
                      />
                    </span>
                    <span>{label}</span>
                  </span>
                  {showTasksBadge && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-[10px] font-extrabold text-white flex items-center justify-center font-mono-num">
                      {actionableTasksCount > 9 ? '9+' : actionableTasksCount}
                    </span>
                  )}
                  {showStreakBadge && (
                    <span className="min-w-[18px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center font-mono-num">
                      1
                    </span>
                  )}
                  {showNotifBadge && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-[10px] font-extrabold text-white flex items-center justify-center font-mono-num">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView(AppView.ADMIN)}
                className={`w-full min-h-[44px] px-4 rounded-full flex items-center justify-between gap-3 text-sm font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                  activeView === AppView.ADMIN
                    ? 'vauls-btn-primary text-white'
                    : 'text-amber-700 hover:bg-amber-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin Console</span>
                </span>
              </button>
            )}
          </nav>
        </div>

        <div className="pt-4 border-t border-emerald-200/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-black text-[#081a36] truncate">@{userDoc.username}</p>
            <p className="text-[11px] text-[#334e68] truncate">{userDoc.email}</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView(AppView.NOTIFICATIONS)}
            aria-label="Open notifications"
            className="relative min-h-[40px] min-w-[40px] rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#047a3b] hover:bg-emerald-100 shrink-0 cursor-pointer"
          >
            <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'grindbot-bell-ring' : ''}`} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center font-mono-num">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="blowbot-challenge-theme flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-24 lg:py-8">
          <div key={activeView} className="grindbot-page-enter">
            {(activeView === AppView.HOME || activeView === AppView.SHOP) && <HomeView />}
            {activeView === AppView.TASKS && <ChallengeView />}
            {activeView === AppView.DAILY_BONUS && <DailyBonusView />}
            {activeView === AppView.INVITE_FRIENDS && <InviteFriendsView />}
            {activeView === AppView.LEADERBOARD && <LeaderboardView />}
            {activeView === AppView.WALLET && <WalletView />}
            {activeView === AppView.BIND_WALLET && <BindWalletView />}
            {activeView === AppView.SETTINGS && <SettingsView />}
            {activeView === AppView.CUSTOMER_SERVICE && <CustomerServiceView />}
            {activeView === AppView.NOTIFICATIONS && <NotificationsView />}
            {activeView === AppView.ABOUT && <AboutView />}
            {activeView === AppView.ADMIN && <AdminDashboardView />}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation — Exact Unaltered 5-Slot Glowing Bar Artwork */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-1 pb-1 pt-0 pointer-events-none select-none vauls-gpu-layer"
      >
        <div className="relative mx-auto max-w-[480px] w-full pointer-events-auto rounded-[22px] overflow-hidden shadow-[0_-6px_28px_rgba(0,0,0,0.68)]">
          <img
            src={BOTTOM_NAV_IMAGE_URL}
            alt="Home, Gifts, Challenge, Wallet, Me navigation"
            className="w-full h-auto block"
            draggable={false}
          />
          <div className="absolute inset-0 grid grid-cols-5 items-stretch">
            <button
              type="button"
              onClick={() => setActiveView(AppView.HOME)}
              aria-label="Home"
              className="relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            />
            <button
              type="button"
              onClick={() => navigateToGifts('hub')}
              aria-label="Gifts"
              className="relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            />
            <button
              type="button"
              onClick={() => setActiveView(AppView.TASKS)}
              aria-label="Challenge"
              className="relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 rounded-full"
            />
            <button
              type="button"
              onClick={() => setActiveView(AppView.WALLET)}
              aria-label="Wallet"
              className="relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            />
            <button
              type="button"
              onClick={() => setActiveView(AppView.SETTINGS)}
              aria-label="Me"
              className="relative cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            />
          </div>
        </div>
      </nav>

      <WheelSpinModal />
      <FreeCellphonePromoModal />
      <FriendRequestSideOverlay />

      {/* Floating Bottom Direct Message Chat Heads with Red Indicator */}
      <FloatingChatHeads
        onOpenChat={(user) => setSelectedChatUser(user)}
        refreshTrigger={chatHeadsRefreshTrigger}
      />

      {/* User Account Modal (Balance & Total Withdrawn) */}
      <UserProfileModal
        targetUid={selectedProfileUid}
        onClose={() => setSelectedProfileUid(null)}
        onOpenMessage={(u) => setSelectedChatUser(u)}
        onOpenStory={(s) => setSelectedStory(s)}
        onOpenCreateStory={() => setPostStoryOpen(true)}
      />

      {/* Direct Messaging Conversation Modal */}
      <DirectMessageModal
        chatUser={selectedChatUser}
        onClose={() => setSelectedChatUser(null)}
        onOpenStory={(s) => setSelectedStory(s)}
        onMessageSent={() => triggerChatHeadsRefresh()}
      />

      {/* Story Viewer Modal ("My Day") */}
      <StoryViewerModal
        story={selectedStory}
        onClose={() => setSelectedStory(null)}
        onReply={(s) =>
          setSelectedChatUser({
            uid: s.uid,
            username: s.username,
            displayName: s.displayName,
            avatarUrl: s.avatarUrl,
            hasActiveStory: true,
            activeStory: s,
          })
        }
        onStoryDeleted={() => void refreshActiveStories()}
      />

      {/* Create / Post My Day Modal */}
      <PostStoryModal
        isOpen={postStoryOpen}
        onClose={() => setPostStoryOpen(false)}
        onStoryCreated={() => void refreshActiveStories()}
      />
      </div>
  );
}

function FuturisticLoadingHost() {
  const { isInitialLoading, loadingProgress, userDoc } = useVauls();
  return (
    <FuturisticLoadingScreen
      active={isInitialLoading}
      progress={isInitialLoading ? loadingProgress : 100}
      userUid={userDoc?.uid}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <VaulsProvider>
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        >
          <div className="vauls-theme-backdrop absolute inset-0" />
          <div className="absolute top-0 left-0 w-48 h-16 bg-gradient-to-br from-[#059669] via-[#10b981] to-transparent opacity-80 -skew-x-[35deg] -translate-x-10" />
          <div className="absolute top-2 left-8 w-28 h-6 bg-gradient-to-r from-white/90 to-transparent -skew-x-[35deg]" />
          <div className="absolute bottom-14 right-0 w-60 h-28 bg-gradient-to-tl from-[#047857]/75 via-[#10b981]/40 to-transparent -skew-x-[25deg] translate-x-6" />
          <div className="blowbot-ambient-sweep opacity-55" />
          <span className="blowbot-sparkle-dot w-2 h-2 left-[14%] top-[22%]" style={{ animationDelay: '0s', animationDuration: '5.8s' }} />
          <span className="blowbot-sparkle-dot w-1.5 h-1.5 left-[78%] top-[18%]" style={{ animationDelay: '1.2s', animationDuration: '4.9s' }} />
          <span className="blowbot-sparkle-dot w-2.5 h-2.5 left-[84%] top-[62%]" style={{ animationDelay: '2.4s', animationDuration: '6.4s' }} />
          <span className="blowbot-sparkle-dot w-1.5 h-1.5 left-[18%] top-[74%]" style={{ animationDelay: '0.8s', animationDuration: '5.2s' }} />
        </div>
        <div className="relative z-10 min-h-screen">
          <FuturisticLoadingHost />
          <ToastContainer />
          <VaulsWorkspaceShell />
        </div>
      </VaulsProvider>
    </AppErrorBoundary>
  );
}
