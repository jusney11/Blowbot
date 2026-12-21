import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Mail,
  Shield,
  Smartphone,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { auth, getStoredVaulsSession } from '../lib/firebase';
import { generateProfessionalProfileAvatar } from '../lib/avatarGenerator';
import {
  compressImageToDataUrl,
  formatPhp,
  parseUserFriendlyError,
} from '../lib/format';
import {
  bindRecoveryGmail,
  buildEmptyPayoutProfileInput,
  changeCloudAccountPassword,
  type PayoutProfileFormInput,
  saveUserPayoutProfile,
  updateNotificationsPreference,
  updateUserProfileAndAvatar,
} from '../services/vaulsService';
import { useVauls } from '../context/VaulsContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppView } from '../types/vauls';
import { AutoAvatarIcon, ProfileBadgeIcon } from './ProfessionalIcons';
import { GrindBotMascot } from './BrandLogo';

/* Crisp glossy color icons matching the Me reference collage */
function Wallet3DBlueIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="24" height="20" rx="5" fill="#1D4ED8" />
      <rect x="3" y="9" width="24" height="17" rx="5" fill="#2563EB" />
      <path d="M7 9H23" stroke="#93C5FD" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="19" y="14" width="10" height="7" rx="3" fill="#60A5FA" stroke="#E0F2FE" strokeWidth="1.2" />
      <circle cx="22.5" cy="17.5" r="1.4" fill="#FFFFFF" />
    </svg>
  );
}

function ReferralGroupBlueIcon() {
  return (
    <svg viewBox="0 0 36 32" className="w-8 h-7 shrink-0" fill="none" aria-hidden="true">
      <circle cx="10" cy="12" r="4.2" fill="#3B82F6" />
      <path d="M3 25C3 20.5 6.5 18 10 18C13.5 18 17 20.5 17 25" fill="#3B82F6" />
      <circle cx="26" cy="12" r="4.2" fill="#3B82F6" />
      <path d="M19 25C19 20.5 22.5 18 26 18C29.5 18 33 20.5 33 25" fill="#3B82F6" />
      <circle cx="18" cy="10" r="5" fill="#1D4ED8" stroke="#DBEAFE" strokeWidth="1.2" />
      <path d="M9.5 27C9.5 21.5 13 18.5 18 18.5C23 18.5 26.5 21.5 26.5 27" fill="#1D4ED8" stroke="#DBEAFE" strokeWidth="1.2" />
    </svg>
  );
}

function ActivityGoldCoinIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#F59E0B" />
      <circle cx="16" cy="16" r="10.5" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.4" />
      <path
        d="M16 9.5L17.9 13.4L22.2 14L19.1 17L19.8 21.3L16 19.3L12.2 21.3L12.9 17L9.8 14L14.1 13.4L16 9.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function PayoutRedWalletIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" fill="none" aria-hidden="true">
      <rect x="4" y="6" width="22" height="20" rx="5" fill="#DC2626" />
      <rect x="4" y="9" width="22" height="17" rx="5" fill="#EF4444" />
      <rect x="19" y="14" width="10" height="7" rx="3" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.1" />
      <circle cx="22.5" cy="17.5" r="1.4" fill="#B91C1C" />
    </svg>
  );
}

function MessagesBlueEnvelopeIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" fill="none" aria-hidden="true">
      <rect x="3" y="7" width="26" height="18" rx="4" fill="#1D4ED8" />
      <path d="M4.5 9L16 17.5L27.5 9" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.5 23L11.5 16.5M27.5 23L20.5 16.5" stroke="#60A5FA" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function DailyCheckInBlueIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <rect x="4" y="6" width="24" height="22" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.2" />
      <path d="M4 12H28" stroke="#2563EB" strokeWidth="3.5" />
      <rect x="9" y="3" width="3.5" height="6" rx="1.75" fill="#1D4ED8" />
      <rect x="19.5" y="3" width="3.5" height="6" rx="1.75" fill="#1D4ED8" />
      <path d="M11 20L14.5 23.5L21.5 16.5" stroke="#1D4ED8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ShopBlueBagIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <path d="M9 11V9C9 5.7 12.1 3.5 16 3.5C19.9 3.5 23 5.7 23 9V11" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="5" y="10.5" width="22" height="17" rx="5" fill="#2563EB" />
      <circle cx="12" cy="15" r="1.4" fill="#FFFFFF" />
      <circle cx="20" cy="15" r="1.4" fill="#FFFFFF" />
      <path d="M12.5 20.5C14 22.2 18 22.2 19.5 20.5" stroke="#BFDBFE" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ReceiptBlueHistoryIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" fill="none" aria-hidden="true">
      <path d="M7 4H25V27L21.5 24.5L18 27L14 24.5L10.5 27L7 24.5V4Z" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="2" strokeLinejoin="round" />
      <path d="M11 10H21M11 15H21M11 20H17" stroke="#2563EB" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function WithdrawalGoldDocIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" fill="none" aria-hidden="true">
      <path d="M7 4H20L25 9V27C25 27.6 24.6 28 24 28H7C6.4 28 6 27.6 6 27V5C6 4.4 6.4 4 7 4Z" fill="#FACC15" stroke="#D97706" strokeWidth="1.6" />
      <path d="M10.5 14H20.5M10.5 18.5H20.5M10.5 23H16" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function SupportHeadsetBlueIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <path d="M6 17V15C6 9.5 10.5 5 16 5C21.5 5 26 9.5 26 15V17" stroke="#1D4ED8" strokeWidth="2.8" strokeLinecap="round" />
      <rect x="4" y="14.5" width="5.5" height="9" rx="2.75" fill="#2563EB" />
      <rect x="22.5" y="14.5" width="5.5" height="9" rx="2.75" fill="#2563EB" />
      <path d="M25 23.5C25 26 22 27.5 17.5 27.5" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="14.5" y="25.8" width="4.5" height="3" rx="1.5" fill="#1D4ED8" />
    </svg>
  );
}

function AboutBlueCircleIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="12.5" fill="#1D4ED8" stroke="#60A5FA" strokeWidth="1.5" />
      <circle cx="16" cy="10.5" r="1.8" fill="#FFFFFF" />
      <rect x="14.4" y="14.5" width="3.2" height="9" rx="1.6" fill="#FFFFFF" />
    </svg>
  );
}

function ChangePasswordGoldKeyIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <circle cx="11.5" cy="11.5" r="6" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
      <circle cx="10.5" cy="10.5" r="2" fill="#FFFBEB" />
      <path d="M15.5 15.5L26 26M21.5 21.5L24.5 18.5M23.5 23.5L26.5 20.5" stroke="#EAB308" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

function EditProfileBlueCardIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <rect x="3" y="6.5" width="26" height="19" rx="4" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2" />
      <circle cx="10.5" cy="13.5" r="2.8" fill="#1D4ED8" />
      <path d="M6.5 20.5C6.5 18.2 8.3 16.8 10.5 16.8C12.7 16.8 14.5 18.2 14.5 20.5" fill="#1D4ED8" />
      <path d="M17.5 12H25M17.5 16H25M17.5 20H22" stroke="#2563EB" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function GetAppBlueDownloadIcon() {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="12.5" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1.4" />
      <path d="M16 9V20M11.5 16L16 20.5L20.5 16" stroke="#1D4ED8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 23H21" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function WingedBadgeCrestIcon() {
  return (
    <svg viewBox="0 0 38 22" className="w-7 h-4 shrink-0" fill="none" aria-hidden="true">
      <path d="M2 7L12 10L10 15L4 13Z" fill="#FACC15" />
      <path d="M36 7L26 10L28 15L34 13Z" fill="#FACC15" />
      <circle cx="19" cy="11" r="6.5" fill="#0EA5E9" stroke="#FDE047" strokeWidth="1.6" />
      <path d="M19 7.2L20.2 9.8L23 10.1L20.9 12L21.5 14.8L19 13.4L16.5 14.8L17.1 12L15 10.1L17.8 9.8L19 7.2Z" fill="#FEF08A" />
    </svg>
  );
}

function LogoutDoor3DIcon({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="logoutFrameGrad" x1="24" y1="14" x2="62" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#FFE4E6" />
          <stop offset="100%" stopColor="#FECDD3" />
        </linearGradient>
        <linearGradient id="logoutDoorGrad" x1="42" y1="12" x2="74" y2="84" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDA4AF" />
          <stop offset="45%" stopColor="#F87171" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
        <linearGradient id="logoutArrowGrad" x1="14" y1="36" x2="50" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="48%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <filter id="logoutIconDrop" x="-20%" y="-15%" width="140%" height="145%">
          <feDropShadow dx="0" dy="8" stdDeviation="5" floodColor="#0F172A" floodOpacity="0.22" />
        </filter>
      </defs>

      <g filter="url(#logoutIconDrop)">
        {/* Rounded outer white-coral doorframe */}
        <rect x="24" y="15" width="38" height="62" rx="9" fill="url(#logoutFrameGrad)" />
        {/* Inner muted doorway cavity */}
        <rect x="29" y="20" width="28" height="53" rx="6" fill="#94A3B8" fillOpacity="0.32" />

        {/* Swung open 3D coral-red door leaf */}
        <path
          d="M42 19L67 11.5C70.6 10.4 74 13 74 16.8V77.2C74 81 70.6 83.6 67 82.5L42 75V19Z"
          fill="url(#logoutDoorGrad)"
        />
        {/* Crisp left highlight edge on red door */}
        <path
          d="M69 14.5V80"
          stroke="#FFFFFF"
          strokeOpacity="0.35"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Round yellow doorknob */}
        <circle cx="51" cy="48.5" r="4.6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />

        {/* Mint-green 3D exit arrow pointing right */}
        <path
          d="M17 43.5H34V37C34 35.2 36.1 34.2 37.5 35.3L48.8 45.4C49.9 46.4 49.9 48.2 48.8 49.2L37.5 59.3C36.1 60.4 34 59.4 34 57.6V51.1H17C14.8 51.1 13 49.4 13 47.3C13 45.2 14.8 43.5 17 43.5Z"
          fill="url(#logoutArrowGrad)"
          stroke="#ECFDF5"
          strokeWidth="1.4"
        />
      </g>
    </svg>
  );
}

export function SettingsView() {
  const {
    firebaseUser,
    userDoc,
    profileDoc,
    walletDoc,
    adAccountDoc,
    payoutProfileDoc,
    unreadCount,
    isAdmin,
    setActiveView,
    navigateToGifts,
    navigateToShop,
    setNotificationsOpen,
    logout,
    pushToast,
    activeStories,
    setPostStoryOpen,
    setSelectedStory,
    setSelectedProfileUid,
  } = useVauls();

  const [showBalance, setShowBalance] = useState(true);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [payoutProfileModalOpen, setPayoutProfileModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [copiedAppUrl, setCopiedAppUrl] = useState(false);

  const { isInstallable, isInstalled, isIOS, isEmbeddedIframe, install } = usePWAInstall();

  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [generatedStyleLabel, setGeneratedStyleLabel] = useState('');
  const [quickGeneratingAvatar, setQuickGeneratingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [payoutDraft, setPayoutDraft] = useState<PayoutProfileFormInput>(() =>
    buildEmptyPayoutProfileInput()
  );
  const [savingPayoutProfile, setSavingPayoutProfile] = useState(false);

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [gmailModalOpen, setGmailModalOpen] = useState(false);
  const [recoveryGmailDraft, setRecoveryGmailDraft] = useState('');
  const [savingRecoveryGmail, setSavingRecoveryGmail] = useState(false);

  const openEditProfile = () => {
    setEditName(userDoc?.fullName || profileDoc?.displayName || '');
    setEditAvatar(profileDoc?.avatarUrl || '');
    setGeneratedStyleLabel('');
    setEditModalOpen(true);
  };

  const handleAutoGenerateInModal = () => {
    try {
      const generated = generateProfessionalProfileAvatar({
        fullName: editName || userDoc?.fullName || profileDoc?.displayName,
        username: userDoc?.username || profileDoc?.username,
      });
      setEditAvatar(generated.dataUrl);
      setGeneratedStyleLabel(generated.styleName);
    } catch (err) {
      pushToast('error', 'Auto Generate Failed', parseUserFriendlyError(err));
    }
  };

  const handleQuickAutoGenerateProfile = async () => {
    if (!firebaseUser || quickGeneratingAvatar) return;
    setQuickGeneratingAvatar(true);
    try {
      const fullName = (userDoc?.fullName || profileDoc?.displayName || userDoc?.username || 'Member').trim();
      const generated = generateProfessionalProfileAvatar({
        fullName,
        username: userDoc?.username || profileDoc?.username,
      });
      await updateUserProfileAndAvatar({
        uid: firebaseUser.uid,
        fullName: fullName.length >= 2 ? fullName : 'BlowBot Member',
        avatarUrl: generated.dataUrl,
      });
      pushToast(
        'success',
        'Profile Auto-Generated!',
        `Applied "${generated.styleName}" professional profile avatar.`
      );
    } catch (err) {
      pushToast('error', 'Auto Generate Failed', parseUserFriendlyError(err));
    } finally {
      setQuickGeneratingAvatar(false);
    }
  };

  const openPayoutProfileEditor = () => {
    const base = buildEmptyPayoutProfileInput();
    setPayoutDraft({
      ...base,
      ...(payoutProfileDoc || {}),
      fullLegalName: payoutProfileDoc?.fullLegalName || userDoc?.fullName || '',
    });
    setPayoutProfileModalOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 220, 0.72, 50000);
      setEditAvatar(dataUrl);
      setGeneratedStyleLabel('');
    } catch (err) {
      pushToast('error', 'Avatar Upload Failed', parseUserFriendlyError(err));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingProfile(true);
    try {
      await updateUserProfileAndAvatar({
        uid: firebaseUser.uid,
        fullName: editName,
        avatarUrl: editAvatar,
      });
      setEditModalOpen(false);
      pushToast('success', 'Profile Updated', 'Your display name and avatar have been saved.');
    } catch (err) {
      pushToast('error', 'Update Failed', parseUserFriendlyError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePayoutProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingPayoutProfile(true);
    try {
      await saveUserPayoutProfile(firebaseUser.uid, payoutDraft, payoutProfileDoc);
      setPayoutProfileModalOpen(false);
      pushToast(
        'success',
        'Payout Profile Saved',
        'Your personal & residential details are synced for future withdrawals.'
      );
    } catch (err) {
      pushToast('error', 'Save Failed', parseUserFriendlyError(err));
    } finally {
      setSavingPayoutProfile(false);
    }
  };

  const handleToggleNotifications = async () => {
    if (!firebaseUser || !userDoc) return;
    const next = !userDoc.notificationsEnabled;
    try {
      await updateNotificationsPreference(firebaseUser.uid, next);
      pushToast(
        'info',
        next ? 'Notifications Enabled' : 'Notifications Muted',
        'Preference synced across your devices.'
      );
    } catch (err) {
      pushToast('error', 'Could not update preference', parseUserFriendlyError(err));
    }
  };

  const cloudSession = getStoredVaulsSession();
  const hasPasswordProvider =
    Boolean(cloudSession) ||
    Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'password'));

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPw.length < 6) {
      pushToast('error', 'Weak Password', 'New password must be at least 6 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      pushToast('error', 'Mismatch', 'New password and confirmation do not match.');
      return;
    }

    setSavingPw(true);
    try {
      if (getStoredVaulsSession()) {
        await changeCloudAccountPassword({
          currentPassword: currentPw,
          newPassword: newPw,
        });
      } else if (auth.currentUser && auth.currentUser.email) {
        if (hasPasswordProvider) {
          const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPw);
          await reauthenticateWithCredential(auth.currentUser, cred);
        }
        await updatePassword(auth.currentUser, newPw);
      } else {
        throw new Error('Please sign in again before updating your password.');
      }
      setPasswordModalOpen(false);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      pushToast('success', 'Password Changed', 'Your BlowBot password has been updated.');
    } catch (err) {
      pushToast('error', 'Password Update Failed', parseUserFriendlyError(err));
    } finally {
      setSavingPw(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!firebaseUser?.email) return;
    setSavingPw(true);
    try {
      await sendPasswordResetEmail(auth, firebaseUser.email);
      setPasswordModalOpen(false);
      pushToast('success', 'Password Link Sent', `Sent password setup link to ${firebaseUser.email}.`);
    } catch (err) {
      pushToast('error', 'Error', parseUserFriendlyError(err));
    } finally {
      setSavingPw(false);
    }
  };

  const myStory = activeStories.find((s) => s.uid === firebaseUser?.uid);
  const hasMyStory = Boolean(myStory);
  const displayName = userDoc?.fullName || profileDoc?.displayName || 'User';
  const accountCode = userDoc?.referralCode || `@${userDoc?.username || 'grindbotmember'}`;
  const initialLetter = displayName.trim().charAt(0).toUpperCase() || 'U';
  const balanceCents = walletDoc?.availableBalanceCents ?? 0;
  const referralCount = walletDoc?.successfulReferrals ?? 0;
  const tokenCount = adAccountDoc?.availableTokens ?? 0;

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden">
      <div className="max-w-xl mx-auto space-y-4 relative z-10">
        {/* Top "Me" Header Bar + Peeking Robot Mascot */}
        <div className="relative flex items-start justify-between pt-0.5 pb-1">
          <div className="space-y-1.5">
            <h1 className="font-display text-[28px] sm:text-3xl font-black italic tracking-tight text-[#081a36] leading-none">
              Me
            </h1>
            <div className="w-12 h-[3.5px] rounded-full bg-gradient-to-r from-cyan-300 via-sky-400 to-transparent shadow-[0_0_12px_rgba(56,189,248,0.95)]" />
          </div>

          <div className="flex items-center gap-2 pr-24 sm:pr-28">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Notifications & Messages"
              className="relative w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/40 flex items-center justify-center text-white shadow-[0_4px_16px_rgba(3,24,94,0.35)] transition-colors"
            >
              <Bell className="w-5 h-5 fill-white/90 text-white grindbot-bell-ring" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-black text-white flex items-center justify-center border border-white font-mono-num">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>

          {/* Animated Futuristic GrindBot Mascot peeking over top-right of the User Banner */}
          <div className="pointer-events-none absolute -top-4 -right-1 w-28 h-24 sm:w-32 sm:h-28 z-20">
            <GrindBotMascot
              className="w-full h-full drop-shadow-[0_6px_16px_rgba(3,24,94,0.55)]"
              pose="wave"
            />
          </div>
        </div>

        {/* Glowing Cobalt User Banner Card */}
        <div className="vauls-me-user-card rounded-[24px] p-4 sm:p-5 relative overflow-hidden z-10">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (myStory) setSelectedStory(myStory);
                  else if (firebaseUser?.uid) setSelectedProfileUid(firebaseUser.uid);
                }}
                className="relative shrink-0 group focus:outline-none"
                title={hasMyStory ? 'View My Story' : 'View Profile'}
              >
                {profileDoc?.avatarUrl ? (
                  <img
                    src={profileDoc.avatarUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className={`w-[60px] h-[60px] sm:w-[66px] sm:h-[66px] rounded-full object-cover bg-white transition-transform group-hover:scale-105 ${
                      hasMyStory
                        ? 'ring-4 ring-cyan-300 shadow-[0_0_22px_rgba(56,189,248,0.85)]'
                        : 'ring-2 ring-cyan-200/85 shadow-[0_0_18px_rgba(125,211,252,0.75)]'
                    }`}
                  />
                ) : (
                  <div
                    className={`w-[60px] h-[60px] sm:w-[66px] sm:h-[66px] rounded-full bg-white flex items-center justify-center transition-transform group-hover:scale-105 ${
                      hasMyStory
                        ? 'ring-4 ring-cyan-300 shadow-[0_0_22px_rgba(56,189,248,0.85)]'
                        : 'ring-2 ring-cyan-200/85 shadow-[0_0_18px_rgba(125,211,252,0.75)]'
                    }`}
                  >
                    <span className="font-display text-2xl sm:text-3xl font-black text-[#08349D]">
                      {initialLetter}
                    </span>
                  </div>
                )}
                {hasMyStory && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-cyan-300 text-[#041963] font-black text-[9px] uppercase tracking-wider border border-white shadow">
                    Story
                  </span>
                )}
              </button>

              <div className="min-w-0 space-y-1">
                <p className="font-display text-lg sm:text-xl font-extrabold text-white truncate leading-tight">
                  {displayName}
                </p>
                <p className="text-[11px] sm:text-xs font-mono-num text-sky-200/90 tracking-wide truncate">
                  {accountCode}
                </p>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#04185E]/80 border border-cyan-300/60 shadow-[0_0_12px_rgba(56,189,248,0.35)]">
                  <WingedBadgeCrestIcon />
                  <span className="text-[11px] font-bold text-white tracking-tight">
                    {isAdmin ? 'BlowBot Admin' : 'BlowBot Member'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200/80">
                  TOKENS
                </p>
                <p className="text-sm sm:text-base font-black text-white font-mono-num leading-tight">
                  {tokenCount} {tokenCount === 1 ? 'token' : 'tokens'}
                </p>
              </div>
              <button
                type="button"
                onClick={openEditProfile}
                aria-label="Edit profile"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Split Row: WALLET + MY REFERRAL */}
        <div className="grid grid-cols-2 gap-3">
          {/* WALLET Card */}
          <div className="vauls-me-glass-card rounded-[22px] p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Wallet3DBlueIcon />
                  <span className="text-[11px] font-black tracking-wide text-[#0B338C] uppercase truncate">
                    WALLET
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBalance((prev) => !prev)}
                  aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                  className="p-1 rounded-full text-[#1D4ED8] hover:bg-blue-100 transition-colors shrink-0"
                >
                  {showBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              </div>

              <p className="font-mono-num text-[21px] sm:text-2xl font-black text-[#062472] tracking-tight my-2.5 truncate">
                {showBalance ? formatPhp(balanceCents) : '₱ •••••'}
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setActiveView(AppView.TASKS)}
                className="vauls-me-primary-pill w-full h-[38px] rounded-full text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98]"
              >
                <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Earn Tasks</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView(AppView.WALLET)}
                className="w-full h-[38px] rounded-full bg-white hover:bg-sky-50 border border-blue-200/80 text-xs font-extrabold text-[#0A308C] inline-flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-[0.98]"
              >
                <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Withdraw</span>
              </button>
            </div>
          </div>

          {/* MY REFERRAL Card */}
          <button
            type="button"
            onClick={() => setActiveView(AppView.INVITE_FRIENDS)}
            className="vauls-me-referral-card rounded-[22px] p-3.5 text-left relative overflow-hidden flex flex-col justify-between min-h-[168px] transition-transform active:scale-[0.99]"
          >
            <div className="relative z-10">
              <p className="text-[11px] font-black tracking-wide text-[#0B338C] uppercase">
                MY REFERRAL
              </p>
              <p className="font-mono-num text-3xl sm:text-4xl font-black text-[#062472] leading-none mt-2">
                {referralCount}
              </p>
              <p className="text-xs font-bold text-[#1D408D] mt-1">
                {referralCount === 1 ? 'Referral' : 'Referrals'}
              </p>
            </div>

            {/* Bottom cobalt wave & animated GrindBot mascot */}
            <div
              aria-hidden="true"
              className="absolute -bottom-3 -left-3 -right-3 h-14 bg-gradient-to-tr from-[#09329E] via-[#1D63EB] to-[#38BDF8] rounded-t-[60%] opacity-90"
            />
            <div className="pointer-events-none absolute -bottom-1 -right-1 w-24 h-24 z-10">
              <GrindBotMascot
                className="w-full h-full drop-shadow-[0_4px_12px_rgba(3,24,94,0.35)]"
                pose="thumbs"
              />
            </div>
          </button>
        </div>

        {/* 2x2 Frosted White Quick Action Pills */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setActiveView(AppView.INVITE_FRIENDS)}
            className="vauls-me-glass-card rounded-[20px] px-3 py-3 flex flex-col items-center justify-center gap-1.5 hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <ReferralGroupBlueIcon />
            <span className="text-xs font-extrabold text-[#0A2E87] tracking-tight">MY REFERRAL</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView(AppView.TASKS)}
            className="vauls-me-glass-card rounded-[20px] px-3 py-3 flex flex-col items-center justify-center gap-1.5 hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <ActivityGoldCoinIcon />
            <span className="text-xs font-extrabold text-[#0A2E87] tracking-tight">ACTIVITY</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView(AppView.BIND_WALLET)}
            className="vauls-me-glass-card rounded-[20px] px-3.5 py-2.5 flex items-center justify-center gap-2.5 hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <PayoutRedWalletIcon />
            <span className="text-xs font-extrabold text-[#0A2E87] leading-tight text-left">
              Payout wallet
            </span>
          </button>

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="vauls-me-glass-card rounded-[20px] px-3.5 py-2.5 relative flex items-center justify-center gap-2.5 hover:brightness-[1.02] transition-transform active:scale-[0.98]"
          >
            <MessagesBlueEnvelopeIcon />
            <span className="text-xs font-extrabold text-[#0A2E87] leading-tight">Messages</span>
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-black text-white flex items-center justify-center shadow font-mono-num">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* ACTIVITIES Section */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-4 py-1 rounded-t-xl">
            <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
              ACTIVITIES
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[20px] rounded-b-[20px] divide-y divide-blue-900/10 overflow-hidden">
            <button
              type="button"
              onClick={() => navigateToGifts('streak')}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <DailyCheckInBlueIcon />
                <span className="text-sm font-bold text-[#08246E]">Daily check-in</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>



            <button
              type="button"
              onClick={() => setActiveView(AppView.LEADERBOARD)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-white shadow-sm shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold text-[#08246E]">Leaderboard</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setPostStoryOpen(true)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center text-white shadow-sm shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#08246E]">
                    {hasMyStory ? 'Update My Day Story' : 'Post My Day Story'}
                  </span>
                  {hasMyStory && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-[#08349D] text-[10px] font-black uppercase">
                      Active
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>
          </div>
        </div>

        {/* HISTORY Section */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-4 py-1 rounded-t-xl">
            <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
              HISTORY
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[20px] rounded-b-[20px] divide-y divide-blue-900/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveView(AppView.WALLET)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <ReceiptBlueHistoryIcon />
                <span className="text-sm font-bold text-[#08246E]">Earnings &amp; task history</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveView(AppView.WALLET)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <WithdrawalGoldDocIcon />
                <span className="text-sm font-bold text-[#08246E]">Withdrawal history</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>
          </div>
        </div>

        {/* SERVICES Section */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-4 py-1 rounded-t-xl">
            <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
              SERVICES
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[20px] rounded-b-[20px] divide-y divide-blue-900/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveView(AppView.CUSTOMER_SERVICE)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <SupportHeadsetBlueIcon />
                <div>
                  <span className="text-sm font-bold text-[#08246E] block">Customer Service</span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Online · Live Support Desk
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveView(AppView.ABOUT)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <AboutBlueCircleIcon />
                <span className="text-sm font-bold text-[#08246E]">About BlowBot</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>
          </div>
        </div>

        {/* SETTINGS Section */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-4 py-1 rounded-t-xl">
            <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
              SETTINGS
            </span>
          </div>
          <div className="vauls-me-glass-card rounded-tl-none rounded-tr-[20px] rounded-b-[20px] divide-y divide-blue-900/10 overflow-hidden">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView(AppView.ADMIN)}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-amber-50/70 transition-colors text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-8 h-8 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-bold text-[#08246E]">BlowBot Admin Console</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <ChangePasswordGoldKeyIcon />
                <span className="text-sm font-bold text-[#08246E]">Change password</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>

            {userDoc?.email?.endsWith('@phone.gridbot.app') &&
              (userDoc?.recoveryEmail ? (
                <div className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600 shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-[#08246E] block">Recovery Gmail</span>
                      <span className="text-[11px] font-semibold text-slate-600 truncate block">
                        {userDoc.recoveryEmail}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold shrink-0">
                    <Check className="w-3 h-3" />
                    Bound
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryGmailDraft('');
                    setGmailModalOpen(true);
                  }}
                  className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600 shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-[#08246E] block">Recovery Gmail</span>
                      <span className="text-[11px] font-semibold text-slate-500 truncate block">
                        Not bound · Bind for free password recovery
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                </button>
              ))}

            <button
              type="button"
              onClick={openEditProfile}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <EditProfileBlueCardIcon />
                <span className="text-sm font-bold text-[#08246E]">Edit profile</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openPayoutProfileEditor}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-full bg-blue-100 border border-blue-300 flex items-center justify-center text-[#1D4ED8] font-black text-xs shrink-0">
                  ID
                </div>
                <span className="text-sm font-bold text-[#08246E]">
                  Personal &amp; Payout Info
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            </button>

            <div className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-full bg-blue-100 border border-blue-300 flex items-center justify-center text-[#1D4ED8] shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold text-[#08246E]">Notifications</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={userDoc?.notificationsEnabled ?? true}
                onClick={() => void handleToggleNotifications()}
                className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                  userDoc?.notificationsEnabled !== false
                    ? 'bg-[#1256EC] justify-end'
                    : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                if (isInstalled) {
                  pushToast(
                    'info',
                    'BlowBot Already Installed',
                    'You are running the installed BlowBot app.'
                  );
                  return;
                }
                if (isInstallable) {
                  const outcome = await install();
                  if (outcome === 'accepted') {
                    pushToast(
                      'success',
                      'Installing BlowBot App',
                      'BlowBot is being added to your device home screen.'
                    );
                    return;
                  }
                  if (outcome === 'dismissed') {
                    return;
                  }
                }
                setInstallModalOpen(true);
              }}
              className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <GetAppBlueDownloadIcon />
                <span className="text-sm font-bold text-[#08246E]">Get the app</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide ${
                    isInstalled
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                      : 'bg-blue-100 text-[#1D4ED8] border border-blue-200'
                  }`}
                >
                  {isInstalled ? 'Installed' : isInstallable ? 'Install App' : 'Download'}
                </span>
                <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              </div>
            </button>
          </div>
        </div>

        {/* Frosted White Log out Pill */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className="vauls-me-logout-pill w-full h-[52px] rounded-full text-rose-600 hover:text-rose-700 font-extrabold text-sm flex items-center justify-center gap-2.5 transition-transform active:scale-[0.99]"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
              <path
                d="M14 4H7C5.9 4 5 4.9 5 6V18C5 19.1 5.9 20 7 20H14"
                stroke="#E11D48"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M11 12H20M20 12L17 9M20 12L17 15"
                stroke="#E11D48"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Log out</span>
          </button>
        </div>
      </div>

      {/* Log Out Confirmation Modal Portaled to document.body so fixed centering is never clipped */}
      {logoutConfirmOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#0B1530]/65 backdrop-blur-[2px] flex items-center justify-center p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Log out confirmation"
            onClick={() => {
              if (!loggingOut) setLogoutConfirmOpen(false);
            }}
          >
            <div
              className="relative w-full max-w-[350px] rounded-[34px] bg-white px-7 pt-14 pb-7 text-center shadow-[0_24px_60px_rgba(3,18,62,0.42)] vauls-pop-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Floating 3D Door & Exit Arrow Icon overlapping top edge */}
              <div className="pointer-events-none absolute -top-11 left-1/2 -translate-x-1/2">
                <LogoutDoor3DIcon className="w-24 h-24" />
              </div>

              <h3 className="font-display text-[26px] font-extrabold text-[#111C3D] tracking-tight leading-tight">
                Log out
              </h3>
              <p className="text-[15px] font-medium text-[#475569] mt-2">
                Do you really want to log out?
              </p>

              <button
                type="button"
                disabled={loggingOut}
                onClick={async () => {
                  setLoggingOut(true);
                  try {
                    await logout();
                    setLogoutConfirmOpen(false);
                  } finally {
                    setLoggingOut(false);
                  }
                }}
                className="w-full h-[52px] mt-7 rounded-full bg-[#CF3438] hover:bg-[#B92B2F] active:scale-[0.98] text-white font-bold text-[16px] shadow-[0_10px_22px_rgba(207,52,56,0.32)] transition-all disabled:opacity-70"
              >
                {loggingOut ? 'Logging out...' : 'Confirm'}
              </button>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="mt-4 w-full py-2 text-[15px] font-bold text-[#3B4A6B] hover:text-[#111C3D] transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Edit Profile Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#020A26]/88 vauls-gpu-layer flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto vauls-card rounded-t-3xl sm:rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-4">
              <h3 className="font-display text-lg font-bold text-white">Edit Profile</h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-sky-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex flex-col items-center gap-3">
                {editAvatar ? (
                  <img
                    src={editAvatar}
                    alt="Profile preview"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-full object-cover ring-2 ring-amber-300/75 shadow-[0_8px_24px_rgba(37,99,235,0.45)]"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#08349D] via-[#041963] to-[#020B2B] ring-2 ring-amber-300/60 flex items-center justify-center">
                    <ProfileBadgeIcon className="w-16 h-16 text-amber-200" />
                  </div>
                )}

                {generatedStyleLabel && (
                  <p className="text-[11px] font-bold text-amber-300">
                    Style: {generatedStyleLabel} — tap again for a new look
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoGenerateInModal}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-xs font-extrabold text-slate-950 shadow-md transition-all"
                  >
                    <AutoAvatarIcon className="w-4 h-4 shrink-0" />
                    <span>Auto Generate Profile</span>
                  </button>

                  <label className="min-h-[40px] cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#052380]/70 border border-sky-400/35 text-xs font-semibold text-white hover:bg-[#07359E] transition-colors">
                    <Camera className="w-4 h-4 text-sky-300" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={quickGeneratingAvatar}
                    onClick={() => void handleQuickAutoGenerateProfile()}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-amber-200 transition-colors disabled:opacity-60"
                  >
                    {quickGeneratingAvatar ? 'Applying...' : 'Instant Auto-Apply Avatar'}
                  </button>
                  {hasMyStory && myStory && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditModalOpen(false);
                        setSelectedStory(myStory);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-[11px] font-bold text-sky-200 transition-colors"
                    >
                      View My Story
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-sky-200/65 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  disabled
                  value={`@${userDoc?.username || ''}`}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#031347]/45 border border-sky-400/20 text-sm text-sky-200/65"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white"
              >
                {savingProfile ? 'Saving Changes...' : 'Save Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Personal Information & Reusable Payout Profile Modal */}
      {payoutProfileModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#020A26]/88 vauls-gpu-layer flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[88vh] overflow-y-auto vauls-card rounded-t-3xl sm:rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Personal Information &amp; Payout Profile
                </h3>
                <p className="text-xs text-sky-200/75">
                  Private identity &amp; address profile used to auto-populate global withdrawals
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayoutProfileModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-sky-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePayoutProfile(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={payoutDraft.fullLegalName}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, fullLegalName: e.target.value })
                    }
                    placeholder="Juan Dela Cruz"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={payoutDraft.dateOfBirth}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, dateOfBirth: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Country of Residence *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={payoutDraft.countryOfResidence}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, countryOfResidence: e.target.value })
                    }
                    placeholder="Philippines"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Active Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={40}
                    value={payoutDraft.phoneNumber}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, phoneNumber: e.target.value })
                    }
                    placeholder="+63 9XX XXX XXXX"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm font-mono-num text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    House Number
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={payoutDraft.houseNumber}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, houseNumber: e.target.value })
                    }
                    placeholder="123"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Street
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={payoutDraft.street}
                    onChange={(e) => setPayoutDraft({ ...payoutDraft, street: e.target.value })}
                    placeholder="Rizal Street"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Barangay / District
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={payoutDraft.barangayDistrict}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, barangayDistrict: e.target.value })
                    }
                    placeholder="Brgy. San Antonio"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1">
                  Complete Residential Address
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={payoutDraft.completeAddress}
                  onChange={(e) =>
                    setPayoutDraft({ ...payoutDraft, completeAddress: e.target.value })
                  }
                  placeholder="House No., Street, Barangay / District"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    City / Municipality
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={payoutDraft.cityMunicipality}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, cityMunicipality: e.target.value })
                    }
                    placeholder="Quezon City"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Province / State
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={payoutDraft.provinceState}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, provinceState: e.target.value })
                    }
                    placeholder="Metro Manila"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={payoutDraft.postalCode}
                    onChange={(e) =>
                      setPayoutDraft({ ...payoutDraft, postalCode: e.target.value })
                    }
                    placeholder="1105"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm font-mono-num text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPayoutProfile}
                className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white"
              >
                {savingPayoutProfile ? 'Saving...' : 'Save Personal & Payout Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#020A26]/88 vauls-gpu-layer flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto vauls-card rounded-t-3xl sm:rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-4">
              <h3 className="font-display text-lg font-bold text-white">Change Password</h3>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-sky-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {hasPasswordProvider ? (
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200/85 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-300"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPw}
                  className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white"
                >
                  {savingPw ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-sm text-sky-100/85">
                <p>
                  Your account is signed in via Google Authentication ({firebaseUser?.email}). You can
                  send a password setup link to your email to also enable direct password login.
                </p>
                <button
                  type="button"
                  disabled={savingPw}
                  onClick={() => void handleSendResetEmail()}
                  className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white"
                >
                  {savingPw ? 'Sending...' : 'Send Password Setup Email'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bind Recovery Gmail Modal (only available before a Gmail is bound) */}
      {gmailModalOpen && !String(userDoc?.recoveryEmail || '').trim() && (
        <div
          className="fixed inset-0 z-50 bg-[#020A26]/88 vauls-gpu-layer flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Bind Recovery Gmail"
        >
          <div className="w-full sm:max-w-md vauls-card rounded-t-3xl sm:rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-200">
                  <Mail className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-white">Recovery Gmail</h3>
              </div>
              <button
                type="button"
                onClick={() => setGmailModalOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center text-sky-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-sky-100/80 leading-relaxed">
              Bind your Gmail address so you can reset your BlowBot password for free anytime
              you forget it.
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingRecoveryGmail(true);
                try {
                  const res = await bindRecoveryGmail(recoveryGmailDraft);
                  if (userDoc?.uid) {
                    try {
                      localStorage.setItem(`grindbot_gmail_bound_${userDoc.uid}`, '1');
                    } catch {
                      // ignore
                    }
                  }
                  setGmailModalOpen(false);
                  pushToast(
                    'success',
                    'Bound Successfully!',
                    `Gmail bound to ${res.recoveryEmail}.`
                  );
                } catch (err) {
                  pushToast('error', 'Bind Failed', parseUserFriendlyError(err));
                } finally {
                  setSavingRecoveryGmail(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1.5">
                  Gmail Address
                </label>
                <input
                  type="email"
                  required
                  value={recoveryGmailDraft}
                  onChange={(e) => setRecoveryGmailDraft(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/70 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-300"
                />
              </div>

              <button
                type="submit"
                disabled={savingRecoveryGmail}
                className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white inline-flex items-center justify-center gap-2"
              >
                <Link2 className="w-4 h-4" />
                <span>{savingRecoveryGmail ? 'Binding...' : 'Bind Gmail'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Install / Download BlowBot App Modal */}
      {installModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Download BlowBot App"
            className="fixed inset-0 z-[120] bg-[#0B1530]/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setInstallModalOpen(false)}
          >
            <div
              className="w-full max-w-md vauls-me-glass-card rounded-[28px] p-6 space-y-5 text-left relative"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-blue-900/10 pb-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="BlowBot App Icon"
                    className="w-11 h-11 rounded-2xl border border-blue-200 shadow-sm shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-extrabold text-[#08246E] truncate">
                      Install BlowBot App
                    </h3>
                    <p className="text-xs text-slate-600">
                      Add BlowBot directly to your home screen
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(false)}
                  aria-label="Close app install dialog"
                  className="w-9 h-9 rounded-full bg-blue-100/80 hover:bg-blue-200/80 flex items-center justify-center text-[#08246E] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInstallable ? (
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await install();
                    if (outcome === 'accepted') {
                      setInstallModalOpen(false);
                      pushToast(
                        'success',
                        'Installing BlowBot App',
                        'BlowBot has been queued for installation on your device.'
                      );
                    }
                  }}
                  className="vauls-me-primary-pill w-full min-h-[48px] rounded-2xl text-sm font-extrabold text-white flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Install Now</span>
                </button>
              ) : (
                <div className="space-y-3">
                  {isEmbeddedIframe && (
                    <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3.5 space-y-2.5">
                      <p className="text-xs font-bold text-[#08246E]">
                        Open in a standalone browser tab to trigger instant installation:
                      </p>
                      <a
                        href={typeof window !== 'undefined' ? window.location.origin : '/'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="vauls-me-primary-pill w-full min-h-[42px] rounded-xl text-xs font-extrabold text-white flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Standalone App Tab</span>
                      </a>
                    </div>
                  )}

                  <div className="rounded-2xl bg-white/85 border border-blue-200/80 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#08246E]">
                      <Smartphone className="w-4 h-4 text-[#1D4ED8]" />
                      <span>
                        {isIOS
                          ? 'How to Install on iPhone / iPad (Safari)'
                          : 'How to Install on Android / Desktop'}
                      </span>
                    </div>
                    {isIOS ? (
                      <ol className="text-xs text-slate-600 space-y-1.5 list-decimal pl-4">
                        <li>Open this app in Safari (use the standalone tab button above if needed).</li>
                        <li>Tap the Share icon at the bottom of Safari.</li>
                        <li>Select <strong>Add to Home Screen</strong> and tap <strong>Add</strong>.</li>
                      </ol>
                    ) : (
                      <ol className="text-xs text-slate-600 space-y-1.5 list-decimal pl-4">
                        <li>Open your browser menu (three dots in Chrome or Edge).</li>
                        <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                        <li>Confirm <strong>Install</strong> to launch BlowBot like a native app.</li>
                      </ol>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const url = typeof window !== 'undefined' ? window.location.origin : '';
                      if (!url) return;
                      try {
                        await navigator.clipboard.writeText(url);
                        setCopiedAppUrl(true);
                        pushToast('success', 'App Link Copied', 'Paste in Chrome or Safari to install.');
                        window.setTimeout(() => setCopiedAppUrl(false), 2000);
                      } catch {
                        pushToast('info', 'App URL', url);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-xs font-extrabold text-[#08246E] flex items-center justify-center gap-1.5"
                  >
                    {copiedAppUrl ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-[#1D4ED8]" />}
                    <span>{copiedAppUrl ? 'App Link Copied!' : 'Copy Direct App Link'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
