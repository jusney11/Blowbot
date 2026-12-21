import React, { useEffect, useState } from 'react';
import {
  sendEmailVerification,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Headset,
  Link2,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth, googleProvider, phoneOtpAuth } from '../lib/firebase';
import { parseUserFriendlyError } from '../lib/format';
import {
  completeAccountOnboarding,
  completeGmailPasswordReset,
  initGmailPasswordReset,
  loginCloudAccount,
  registerCloudAccount,
  verifyGmailRecoveryToken,
} from '../services/vaulsService';
import { useVauls } from '../context/VaulsContext';
import { AuthView } from '../types/vauls';
import { GrindBotLogo } from './BrandLogo';
import { GuestCustomerServiceModal } from './CustomerServiceView';

const PENDING_PROFILE_STORAGE_KEY = 'vauls_pending_registration_v1';

interface StoredPendingRegistration {
  fullName: string;
  username: string;
  referralCodeUsed: string;
}

/* ============================================================================
   EXACT SVG ASSETS FOR LOGIN & SIGN UP HEROES (MATCHING USER REFERENCE IMAGES)
   ============================================================================ */

function PhilippineFlagCircle({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={`${className} shrink-0 rounded-full shadow-[0_2px_8px_rgba(15,30,66,0.14)]`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="phFlagClip">
          <circle cx="18" cy="18" r="17.5" />
        </clipPath>
      </defs>
      <g clipPath="url(#phFlagClip)">
        <rect x="0" y="0" width="36" height="18" fill="#0038A8" />
        <rect x="0" y="18" width="36" height="18" fill="#CE1126" />
        <polygon points="0,0 19,18 0,36" fill="#FFFFFF" />
        <circle cx="7.2" cy="18" r="3.4" fill="#FCD116" />
        <g stroke="#FCD116" strokeWidth="1.2" strokeLinecap="round">
          <line x1="7.2" y1="12.2" x2="7.2" y2="13.5" />
          <line x1="7.2" y1="22.5" x2="7.2" y2="23.8" />
          <line x1="1.6" y1="18" x2="2.9" y2="18" />
          <line x1="11.5" y1="18" x2="12.8" y2="18" />
        </g>
        <circle cx="3" cy="6.5" r="1.05" fill="#FCD116" />
        <circle cx="3" cy="29.5" r="1.05" fill="#FCD116" />
        <circle cx="14.5" cy="18" r="1.05" fill="#FCD116" />
      </g>
      <circle cx="18" cy="18" r="17.2" fill="none" stroke="#E2E8F0" strokeWidth="1" />
    </svg>
  );
}

function LoginRobotHero({ className = 'w-44 h-44' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 210 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="loginBgHalo" cx="52%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#DBEAFE" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#EFF6FF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="loginBotShell" x1="65" y1="44" x2="152" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#EBF3FF" />
          <stop offset="100%" stopColor="#BBD6FE" />
        </linearGradient>
        <linearGradient id="loginBotBlue" x1="62" y1="56" x2="148" y2="155" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="loginVisor" x1="80" y1="62" x2="138" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E1D44" />
          <stop offset="100%" stopColor="#070E28" />
        </linearGradient>
        <linearGradient id="loginOrbit" x1="40" y1="126" x2="178" y2="144" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
          <stop offset="35%" stopColor="#38BDF8" stopOpacity="0.9" />
          <stop offset="70%" stopColor="#60A5FA" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </linearGradient>
        <filter id="badgeSoftShadow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#1E3A8A" floodOpacity="0.16" />
        </filter>
      </defs>

      {/* Concentric glowing circles */}
      <circle cx="110" cy="100" r="88" fill="url(#loginBgHalo)" />
      <circle cx="110" cy="100" r="76" stroke="#93C5FD" strokeOpacity="0.32" strokeWidth="1.2" />
      <circle cx="110" cy="100" r="58" stroke="#93C5FD" strokeOpacity="0.4" strokeWidth="1.2" />

      {/* Gentle floating robot */}
      <g className="grindbot-float">
        {/* Back cyan orbit swoosh */}
        <path
          d="M42 126C56 106 164 106 176 126"
          stroke="#60A5FA"
          strokeOpacity="0.4"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Antennae */}
        <path d="M84 48L72 34" stroke="#60A5FA" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M134 48L146 34" stroke="#60A5FA" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="71" cy="33" r="3.6" fill="#93C5FD" />
        <circle cx="147" cy="33" r="3.6" fill="#93C5FD" />

        {/* Headphones */}
        <rect x="59" y="67" width="14" height="30" rx="7" fill="url(#loginBotBlue)" />
        <rect x="145" y="67" width="14" height="30" rx="7" fill="url(#loginBotBlue)" />
        <path
          d="M66 72C66 44 152 44 152 72"
          stroke="url(#loginBotBlue)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Head shell */}
        <rect
          x="68"
          y="50"
          width="82"
          height="58"
          rx="25"
          fill="url(#loginBotShell)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        {/* Dark visor */}
        <rect x="76" y="59" width="66" height="40" rx="17" fill="url(#loginVisor)" />
        {/* Visor shine */}
        <path
          d="M84 64H132"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Happy cyan ^ ^ eyes */}
        <path
          d="M88 80C90.5 73.5 98.5 73.5 101 80"
          stroke="#38BDF8"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M117 80C119.5 73.5 127.5 73.5 130 80"
          stroke="#38BDF8"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Body */}
        <rect
          x="80"
          y="110"
          width="58"
          height="46"
          rx="22"
          fill="url(#loginBotShell)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        {/* Blue collar & feet */}
        <ellipse cx="95" cy="156" rx="9" ry="6" fill="url(#loginBotBlue)" />
        <ellipse cx="123" cy="156" rx="9" ry="6" fill="url(#loginBotBlue)" />

        {/* Blue G chest badge */}
        <circle cx="109" cy="133" r="13.5" fill="url(#loginBotBlue)" />
        <text
          x="109"
          y="138.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="16"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          G
        </text>

        {/* Left tucked arm */}
        <ellipse cx="141" cy="130" rx="8" ry="12" transform="rotate(-14 141 130)" fill="url(#loginBotShell)" />
        <circle cx="143" cy="139" r="6.5" fill="url(#loginBotBlue)" />

        {/* Right arm thumbs-up */}
        <path d="M81 128C71 128 63 122 60 113" stroke="url(#loginBotShell)" strokeWidth="11" strokeLinecap="round" />
        <rect x="50" y="96" width="16" height="19" rx="7" fill="url(#loginBotBlue)" />
        <rect x="55" y="83" width="8" height="16" rx="4" fill="url(#loginBotBlue)" />
        {/* Motion lines beside thumb */}
        <path d="M41 91L48 94M38 100H45M41 109L48 106" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" />

        {/* Front glowing cyan orbit swoosh */}
        <path
          d="M40 126C60 152 158 152 178 124"
          stroke="url(#loginOrbit)"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
      </g>

      {/* Badge 1: Top-left Amber Notification Bell */}
      <g filter="url(#badgeSoftShadow)">
        <circle cx="54" cy="40" r="18" fill="#FFFFFF" />
        <circle cx="54" cy="40" r="17.2" stroke="#E0ECFF" strokeWidth="1" />
        <path
          d="M54 30.5C50.4 30.5 47.8 33.2 47.8 36.8V41.5L46 43.8V44.8H62V43.8L60.2 41.5V36.8C60.2 33.2 57.6 30.5 54 30.5Z"
          fill="#F59E0B"
        />
        <circle cx="54" cy="46.2" r="2.1" fill="#D97706" />
        <circle cx="54" cy="29.6" r="1.5" fill="#FBBF24" />
      </g>

      {/* Badge 2: Top-right Blue Users Icon */}
      <g filter="url(#badgeSoftShadow)">
        <circle cx="176" cy="54" r="17" fill="#FFFFFF" />
        <circle cx="176" cy="54" r="16.2" stroke="#E0ECFF" strokeWidth="1" />
        <circle cx="172.5" cy="50.5" r="3.4" fill="#2563EB" />
        <path d="M166.5 60.5C166.5 56.8 169 54.8 172.5 54.8C176 54.8 178.5 56.8 178.5 60.5" fill="#2563EB" />
        <circle cx="180.5" cy="51.2" r="2.8" fill="#60A5FA" />
        <path d="M177.5 60.5C177.8 57.5 179.6 55.8 182.2 55.8C184.8 55.8 186.5 57.5 186.5 60.5" fill="#60A5FA" />
      </g>

      {/* Badge 3: Bottom-right Blue Location Pin */}
      <g filter="url(#badgeSoftShadow)">
        <circle cx="158" cy="158" r="18" fill="#FFFFFF" />
        <circle cx="158" cy="158" r="17.2" stroke="#E0ECFF" strokeWidth="1" />
        <path
          d="M158 147C153.6 147 150 150.5 150 154.9C150 160.3 158 168.5 158 168.5C158 168.5 166 160.3 166 154.9C166 150.5 162.4 147 158 147Z"
          fill="#2563EB"
        />
        <circle cx="158" cy="154.8" r="3" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

function SignupRobotHero({ className = 'w-44 h-44' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 210 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="signupBgHalo" cx="52%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#DBEAFE" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#EFF6FF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="signupBotShell" x1="65" y1="44" x2="152" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#EBF3FF" />
          <stop offset="100%" stopColor="#BBD6FE" />
        </linearGradient>
        <linearGradient id="signupBotBlue" x1="62" y1="56" x2="148" y2="155" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="signupVisor" x1="80" y1="62" x2="138" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E1D44" />
          <stop offset="100%" stopColor="#070E28" />
        </linearGradient>
        <filter id="signupBadgeShadow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#1E3A8A" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* Soft concentric circles */}
      <circle cx="110" cy="100" r="88" fill="url(#signupBgHalo)" />
      <circle cx="110" cy="100" r="76" stroke="#93C5FD" strokeOpacity="0.32" strokeWidth="1.2" />
      <circle cx="110" cy="100" r="58" stroke="#93C5FD" strokeOpacity="0.4" strokeWidth="1.2" />

      {/* Sparkles */}
      <path d="M84 44L86 48L90 50L86 52L84 56L82 52L78 50L82 48Z" fill="#7DD3FC" />
      <path d="M174 88L176.5 93.5L182 96L176.5 98.5L174 104L171.5 98.5L166 96L171.5 93.5Z" fill="#7DD3FC" />

      {/* Cyan hover pad */}
      <ellipse cx="109" cy="166" rx="34" ry="8" stroke="#38BDF8" strokeOpacity="0.8" strokeWidth="3" />
      <ellipse cx="109" cy="166" rx="22" ry="4.5" fill="#7DD3FC" fillOpacity="0.45" />

      <g className="grindbot-float">
        {/* Top centered antenna */}
        <line x1="109" y1="50" x2="109" y2="33" stroke="#2563EB" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="109" cy="29" r="5.5" fill="url(#signupBotBlue)" />

        {/* Headphones */}
        <rect x="61" y="67" width="13" height="28" rx="6.5" fill="url(#signupBotBlue)" />
        <rect x="144" y="67" width="13" height="28" rx="6.5" fill="url(#signupBotBlue)" />
        <circle cx="151" cy="81" r="4.5" fill="#38BDF8" />

        {/* Head shell */}
        <rect
          x="68"
          y="50"
          width="82"
          height="58"
          rx="25"
          fill="url(#signupBotShell)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        {/* Dark visor */}
        <rect x="76" y="59" width="66" height="40" rx="17" fill="url(#signupVisor)" />
        {/* Happy cyan ^ ^ eyes */}
        <path
          d="M88 80C90.5 73.5 98.5 73.5 101 80"
          stroke="#38BDF8"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M117 80C119.5 73.5 127.5 73.5 130 80"
          stroke="#38BDF8"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* Body */}
        <rect
          x="81"
          y="110"
          width="56"
          height="44"
          rx="21"
          fill="url(#signupBotShell)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <ellipse cx="97" cy="154" rx="8.5" ry="5.5" fill="url(#signupBotBlue)" />
        <ellipse cx="121" cy="154" rx="8.5" ry="5.5" fill="url(#signupBotBlue)" />

        {/* Blue G chest badge */}
        <circle cx="109" cy="132" r="13.5" fill="url(#signupBotBlue)" />
        <text
          x="109"
          y="137.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="16"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          G
        </text>

        {/* Waving right hand */}
        <g className="grindbot-wave">
          <path d="M82 126C70 124 62 115 58 103" stroke="url(#signupBotShell)" strokeWidth="10" strokeLinecap="round" />
          <circle cx="55" cy="96" r="9" fill="#0F1E42" />
          <path d="M51 94V88M55 93V87M59 94V89" stroke="#0F1E42" strokeWidth="2.8" strokeLinecap="round" />
        </g>

        {/* Left arm */}
        <ellipse cx="140" cy="126" rx="7" ry="10" transform="rotate(-18 140 126)" fill="url(#signupBotShell)" />
        <circle cx="143" cy="132" r="5.5" fill="url(#signupBotBlue)" />
      </g>

      {/* Badge 1: Top-left Blue User+ Tile */}
      <g filter="url(#signupBadgeShadow)">
        <rect x="40" y="24" width="34" height="34" rx="10" fill="url(#signupBotBlue)" />
        <circle cx="54" cy="37" r="4.2" fill="#FFFFFF" />
        <path d="M46.5 49C46.5 44.8 49.8 42.5 54 42.5C58.2 42.5 61.5 44.8 61.5 49" fill="#FFFFFF" />
        <path d="M64 33V39M61 36H67" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Badge 2: Top-right Blue Shield Check */}
      <g filter="url(#signupBadgeShadow)">
        <path
          d="M172 24L188 30V41C188 50 181.2 56.5 172 59.5C162.8 56.5 156 50 156 41V30L172 24Z"
          fill="url(#signupBotBlue)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <path
          d="M166 41.5L170.2 45.8L178.5 37.2"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Badge 3: Bottom-right Rocket Circle */}
      <g filter="url(#signupBadgeShadow)">
        <circle cx="166" cy="146" r="18" fill="#EFF6FF" stroke="#FFFFFF" strokeWidth="2" />
        <path
          d="M174 137C168 137 163 141.5 161.5 147L166 151.5C171.5 150 176 145 176 139L174 137Z"
          fill="url(#signupBotBlue)"
        />
        <circle cx="169.5" cy="143.5" r="2.2" fill="#FFFFFF" />
        <path d="M161 149L157 154L163 151" fill="#38BDF8" />
      </g>
    </svg>
  );
}


const GRIDBOT_AUTH_BG_STYLE: React.CSSProperties = {
  backgroundColor: '#F3F7FF',
  backgroundImage:
    'radial-gradient(rgba(59, 130, 246, 0.16) 1.5px, transparent 1.5px), linear-gradient(180deg, #E7F0FF 0%, #F4F8FF 52%, #FFFFFF 100%)',
  backgroundSize: '20px 20px, 100% 100%',
};

export function AuthFlowScreen() {
  const { pushToast } = useVauls();
  const [view, setView] = useState<AuthView>(AuthView.LOGIN);

  // Form states
  const [phoneInput, setPhoneInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [invitationCode, setInvitationCode] = useState('');
  const [fromReferralLink, setFromReferralLink] = useState(false);
  const [stayLoggedIn, setStayLoggedIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot password modal state (100% Free Gmail Recovery)
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<'request' | 'verify_gmail'>('request');
  const [forgotInput, setForgotInput] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotStatusMsg, setForgotStatusMsg] = useState('');
  const [forgotErrorMsg, setForgotErrorMsg] = useState('');
  const [forgotMethod, setForgotMethod] = useState<'google_verify' | 'email_code' | null>(null);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotCanonicalPhone, setForgotCanonicalPhone] = useState('');
  const [forgotMaskedEmail, setForgotMaskedEmail] = useState('');
  const [forgotChallengeId, setForgotChallengeId] = useState('');
  const [forgotEmailCode, setForgotEmailCode] = useState('');
  const [forgotGoogleIdToken, setForgotGoogleIdToken] = useState('');
  const [forgotEmailVerified, setForgotEmailVerified] = useState(false);
  const [forgotVerifiedEmailHint, setForgotVerifiedEmailHint] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotShowNewPassword, setForgotShowNewPassword] = useState(false);
  const [forgotResendSec, setForgotResendSec] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Capture ?ref=CODE strictly from referral links and persist across navigation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryRef = params.get('ref')?.trim() || '';
    if (queryRef && /^[a-zA-Z0-9_]{3,24}$/.test(queryRef)) {
      const normalized = queryRef.toUpperCase();
      try {
        localStorage.setItem('vauls_pending_ref', normalized);
        localStorage.setItem('vauls_pending_ref_source', 'referral_link');
      } catch {
        // ignore storage errors
      }
      setInvitationCode(normalized);
      setFromReferralLink(true);
      setView(AuthView.REGISTER);
      return;
    }

    try {
      const storedRef = (localStorage.getItem('vauls_pending_ref') || '').trim().toUpperCase();
      const storedSource = localStorage.getItem('vauls_pending_ref_source');
      if (storedRef && storedSource === 'referral_link') {
        setInvitationCode(storedRef);
        setFromReferralLink(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const switchView = (next: AuthView) => {
    setErrorMessage('');
    setView(next);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const rawDigits = phoneInput.replace(/[\s\-().+]/g, '');
    if (rawDigits.length < 8 || !/^\d+$/.test(rawDigits)) {
      setErrorMessage('Please enter a valid phone number.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    const cleanRef = invitationCode.trim().replace(/^@/, '').toUpperCase();

    setSubmitting(true);
    try {
      const res = await registerCloudAccount({
        phoneNumber: phoneInput.trim(),
        password,
        referralCode: cleanRef,
        fromReferralLink: Boolean(fromReferralLink && cleanRef.length >= 3),
      });
      localStorage.removeItem(PENDING_PROFILE_STORAGE_KEY);
      localStorage.removeItem('vauls_pending_ref');
      localStorage.removeItem('vauls_pending_ref_source');
      try {
        localStorage.setItem('grindbot_new_account_uid', res.session.uid);
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent('grindbot:play-new-user-intro', {
          detail: { uid: res.session.uid },
        })
      );
      pushToast(
        'success',
        'Account Created!',
        `Welcome to BlowBot, @${res.session.username}!`
      );
    } catch (err) {
      setErrorMessage(parseUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanId = phoneInput.trim();
    if (!cleanId || !password) {
      setErrorMessage('Please enter your phone number and password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginCloudAccount({
        identifier: cleanId,
        password,
        stayLoggedIn,
      });
      localStorage.removeItem('vauls_pending_ref');
      localStorage.removeItem('vauls_pending_ref_source');
      pushToast('success', 'Welcome back!', `Signed in as @${res.session.username}.`);
    } catch (err) {
      setErrorMessage(parseUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (forgotResendSec <= 0) return;
    const id = window.setInterval(() => {
      setForgotResendSec((sec) => (sec > 0 ? sec - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [forgotResendSec]);

  const openForgotModal = () => {
    setForgotStep('request');
    setForgotInput(phoneInput);
    setForgotStatusMsg('');
    setForgotErrorMsg('');
    setForgotMethod(null);
    setForgotIdentifier('');
    setForgotCanonicalPhone('');
    setForgotMaskedEmail('');
    setForgotChallengeId('');
    setForgotEmailCode('');
    setForgotGoogleIdToken('');
    setForgotEmailVerified(false);
    setForgotVerifiedEmailHint('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotResendSec(0);
    setForgotModalOpen(true);
  };

  const startGmailRecovery = async (rawVal: string) => {
    setForgotSending(true);
    setForgotStatusMsg('');
    setForgotErrorMsg('');
    try {
      const initRes = await initGmailPasswordReset(rawVal);
      setForgotIdentifier(rawVal);
      setForgotMethod(initRes.method);
      setForgotCanonicalPhone(initRes.canonicalPhone || '');
      setForgotMaskedEmail(initRes.maskedEmail);
      setForgotChallengeId(initRes.challengeId || '');
      setForgotEmailCode('');
      setForgotGoogleIdToken('');
      setForgotEmailVerified(false);
      setForgotVerifiedEmailHint('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setForgotStep('verify_gmail');
      if (initRes.method === 'email_code') {
        setForgotResendSec(45);
        setForgotStatusMsg(
          `BlowBot sent a 6-digit recovery code to ${initRes.maskedEmail}. Check your Gmail inbox.`
        );
      }
    } catch (err) {
      setForgotErrorMsg(parseUserFriendlyError(err));
    } finally {
      setForgotSending(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = forgotInput.trim();
    if (!val) return;
    await startGmailRecovery(val);
  };

  const handleGoogleRecoveryVerify = async () => {
    setForgotSending(true);
    setForgotErrorMsg('');
    setForgotStatusMsg('');
    try {
      const cred = await signInWithPopup(phoneOtpAuth, googleProvider);
      const idToken = await cred.user.getIdToken(true);
      const verifyRes = await verifyGmailRecoveryToken({
        identifier: forgotIdentifier,
        googleIdToken: idToken,
      });
      setForgotGoogleIdToken(idToken);
      setForgotEmailVerified(true);
      setForgotVerifiedEmailHint(verifyRes.verifiedEmail);
      setForgotStatusMsg('Gmail verified! Enter your new password below.');
    } catch (err) {
      setForgotGoogleIdToken('');
      setForgotEmailVerified(false);
      setForgotErrorMsg(parseUserFriendlyError(err));
    } finally {
      void signOut(phoneOtpAuth).catch(() => {});
      setForgotSending(false);
    }
  };

  const handleCompleteGmailReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErrorMsg('');

    if (forgotMethod === 'email_code') {
      const cleanCode = forgotEmailCode.replace(/\D/g, '').trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        setForgotErrorMsg('Please enter the 6-digit recovery code sent to your Gmail.');
        return;
      }
    } else if (!forgotEmailVerified || !forgotGoogleIdToken) {
      setForgotErrorMsg('Please verify your bound Gmail with Google first.');
      return;
    }

    if (forgotNewPassword.length < 6) {
      setForgotErrorMsg('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotErrorMsg('Passwords do not match.');
      return;
    }

    setForgotSending(true);
    try {
      const resetRes = await completeGmailPasswordReset({
        identifier: forgotIdentifier,
        newPassword: forgotNewPassword,
        ...(forgotMethod === 'email_code'
          ? {
              challengeId: forgotChallengeId,
              otpCode: forgotEmailCode.replace(/\D/g, '').trim(),
            }
          : {
              googleIdToken: forgotGoogleIdToken,
            }),
      });

      if (forgotCanonicalPhone) {
        setPhoneInput(forgotCanonicalPhone);
      }
      setPassword('');
      setForgotModalOpen(false);
      pushToast('success', 'Password Updated!', resetRes.message);
    } catch (err) {
      setForgotErrorMsg(parseUserFriendlyError(err));
    } finally {
      setForgotSending(false);
    }
  };

  const [guestSupportOpen, setGuestSupportOpen] = useState(false);

  return (
    <div style={GRIDBOT_AUTH_BG_STYLE} className="min-h-screen w-full flex flex-col justify-center">
      <div className="w-full max-w-[440px] mx-auto px-5 py-6 sm:py-8 flex flex-col justify-between min-h-screen sm:min-h-0">
        <div>
          {/* Top bar: Brand mark + Customer Service shortcut */}
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="font-display text-[24px] font-black tracking-tight text-[#0F1E42]">
              Blow<span className="text-emerald-500">Bot</span>
            </span>

            <button
              type="button"
              onClick={() => setGuestSupportOpen(true)}
              className="min-h-[38px] px-3 rounded-xl bg-white/95 hover:bg-white border border-[#DBEAFE] shadow-[0_4px_14px_rgba(37,99,235,0.1)] inline-flex items-center gap-2 text-xs font-extrabold text-[#0F1E42] transition-colors cursor-pointer"
            >
              <span className="relative flex items-center justify-center">
                <Headset className="w-4 h-4 text-[#165DFC]" />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
              </span>
              <span>Customer Service</span>
            </button>
          </div>

          {view === AuthView.LOGIN ? (
            <>
              {/* Hero Header Row: Title + Robot */}
              <div className="grid grid-cols-12 items-center gap-1 mb-5">
                <div className="col-span-6 pr-1">
                  <h1 className="font-display text-[36px] sm:text-[40px] font-black text-[#0F1E42] leading-[1.03] tracking-tight">
                    Welcome
                    <br />
                    back
                  </h1>
                  <p className="text-[14.5px] font-medium text-[#52627F] leading-[1.38] mt-3">
                    Log in with your phone number to check on your fleet.
                  </p>
                </div>
                <div className="col-span-6 flex justify-end -mr-2">
                  <LoginRobotHero className="w-[176px] h-[168px] sm:w-[192px] sm:h-[182px]" />
                </div>
              </div>

              {errorMessage && (
                <div className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700 shadow-sm">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                {/* PHONE NUMBER Pill Card */}
                <div className="rounded-[20px] bg-white border border-[#E2ECFF] shadow-[0_8px_24px_rgba(37,99,235,0.08)] focus-within:border-[#3B82F6] focus-within:shadow-[0_10px_28px_rgba(37,99,235,0.16)] px-4 py-3 flex items-center transition-all">
                  <div className="flex items-center gap-2.5 shrink-0">
                    <PhilippineFlagCircle className="w-8 h-8" />
                    <span className="text-[15px] font-extrabold text-[#0F1E42]">+63</span>
                  </div>
                  <div className="w-px h-8 bg-[#E2E8F0] mx-3.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="login-phone"
                      className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998]"
                    >
                      PHONE NUMBER
                    </label>
                    <input
                      id="login-phone"
                      type="text"
                      inputMode="tel"
                      required
                      autoComplete="username"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="Your number"
                      className="w-full bg-transparent text-[16.5px] font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none mt-0.5"
                    />
                  </div>
                </div>

                {/* PASSWORD Pill Card */}
                <div className="rounded-[20px] bg-white border border-[#E2ECFF] shadow-[0_8px_24px_rgba(37,99,235,0.08)] focus-within:border-[#3B82F6] focus-within:shadow-[0_10px_28px_rgba(37,99,235,0.16)] px-4 py-3 flex items-center gap-2 transition-all">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="login-password"
                      className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998]"
                    >
                      PASSWORD
                    </label>
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Your password"
                      className="w-full bg-transparent text-[16.5px] font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none mt-0.5"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="p-1.5 text-[#475569] hover:text-[#1D4ED8] transition-colors shrink-0"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {/* Stay logged in + Forgot password? */}
                <div className="flex items-center justify-between px-1 pt-1 pb-2">
                  <button
                    type="button"
                    onClick={() => setStayLoggedIn((v) => !v)}
                    className="inline-flex items-center gap-2.5 text-[14px] font-medium text-[#475569]"
                  >
                    <span
                      className={`w-[22px] h-[22px] rounded-[6px] flex items-center justify-center transition-colors ${
                        stayLoggedIn
                          ? 'bg-[#2563EB] text-white shadow-[0_3px_10px_rgba(37,99,235,0.35)]'
                          : 'bg-white border-2 border-[#CBD5E1]'
                      }`}
                    >
                      {stayLoggedIn && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                    <span>Stay logged in</span>
                  </button>

                  <button
                    type="button"
                    onClick={openForgotModal}
                    className="text-[14px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* Primary Glossy 3D Blue Pill CTA */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="relative w-full h-[58px] rounded-full bg-gradient-to-b from-[#3F91FF] via-[#1C66F5] to-[#0D4EE0] shadow-[0_14px_30px_rgba(27,102,246,0.42),inset_0_2px_2px_rgba(255,255,255,0.42)] flex items-center justify-center text-white font-extrabold text-[18px] active:scale-[0.99] transition-all disabled:opacity-65"
                >
                  <span>{submitting ? 'Logging In...' : 'Log In'}</span>
                  <span className="absolute right-3.5 w-8 h-8 rounded-full bg-white/20 border border-white/30 flex items-center justify-center">
                    <ChevronRight className="w-4 h-4 stroke-[2.8]" />
                  </span>
                </button>
              </form>

              {/* Bottom Switcher Row */}
              <div className="mt-8 flex items-center justify-center gap-3">
                <span className="text-[14px] font-medium text-[#475569]">
                  Don&apos;t have an account?
                </span>
                <button
                  type="button"
                  onClick={() => switchView(AuthView.REGISTER)}
                  className="px-4 py-2 rounded-full bg-white border border-[#DBEAFE] shadow-[0_6px_18px_rgba(37,99,235,0.12)] text-[14px] font-extrabold text-[#165DFC] hover:bg-sky-50 inline-flex items-center gap-1 transition-all"
                >
                  <span>Sign Up</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </>
          ) : (
            <>
              {/* CREATE ACCOUNT VIEW (IMAGE 2) */}
              <div className="grid grid-cols-12 items-center gap-1 mb-4">
                <div className="col-span-6 pr-1">
                  <h1 className="font-display text-[36px] sm:text-[40px] font-black text-[#0F1E42] leading-[1.03] tracking-tight">
                    Create
                    <br />
                    Account
                  </h1>
                  <p className="text-[14.5px] font-medium text-[#52627F] leading-[1.38] mt-2.5">
                    Join BlowBot and start your journey today!
                  </p>
                </div>
                <div className="col-span-6 flex justify-end -mr-2">
                  <SignupRobotHero className="w-[176px] h-[168px] sm:w-[192px] sm:h-[182px]" />
                </div>
              </div>

              {errorMessage && (
                <div className="mb-3.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700 shadow-sm">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="space-y-3">
                {/* PHONE NUMBER Pill Card */}
                <div className="rounded-[20px] bg-white border border-[#E2ECFF] shadow-[0_6px_20px_rgba(37,99,235,0.08)] focus-within:border-[#3B82F6] focus-within:shadow-[0_8px_24px_rgba(37,99,235,0.16)] px-4 py-2.5 flex items-center transition-all">
                  <div className="flex items-center gap-2.5 shrink-0">
                    <PhilippineFlagCircle className="w-8 h-8" />
                    <span className="text-[15px] font-extrabold text-[#0F1E42]">+63</span>
                  </div>
                  <div className="w-px h-8 bg-[#E2E8F0] mx-3.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="signup-phone"
                      className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998]"
                    >
                      PHONE NUMBER
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      required
                      autoComplete="tel-national"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="Your number"
                      className="w-full bg-transparent text-[16px] font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none mt-0.5"
                    />
                  </div>
                </div>

                {/* PASSWORD Pill Card */}
                <div className="rounded-[20px] bg-white border border-[#E2ECFF] shadow-[0_6px_20px_rgba(37,99,235,0.08)] focus-within:border-[#3B82F6] focus-within:shadow-[0_8px_24px_rgba(37,99,235,0.16)] px-4 py-2.5 flex items-center gap-2 transition-all">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="signup-password"
                      className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998]"
                    >
                      PASSWORD
                    </label>
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password"
                      className="w-full bg-transparent text-[16px] font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none mt-0.5"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="p-1.5 text-[#475569] hover:text-[#1D4ED8] transition-colors shrink-0"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {/* CONFIRM PASSWORD Pill Card */}
                <div className="rounded-[20px] bg-white border border-[#E2ECFF] shadow-[0_6px_20px_rgba(37,99,235,0.08)] focus-within:border-[#3B82F6] focus-within:shadow-[0_8px_24px_rgba(37,99,235,0.16)] px-4 py-2.5 flex items-center gap-2 transition-all">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="signup-confirm-password"
                      className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998]"
                    >
                      CONFIRM PASSWORD
                    </label>
                    <input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm your password"
                      className="w-full bg-transparent text-[16px] font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none mt-0.5"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((s) => !s)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="p-1.5 text-[#475569] hover:text-[#1D4ED8] transition-colors shrink-0"
                  >
                    {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {/* INVITATION CODE (OPTIONAL) Pill Card */}
                <div className="rounded-[20px] bg-white border border-[#E2ECFF] shadow-[0_6px_20px_rgba(37,99,235,0.08)] focus-within:border-[#3B82F6] focus-within:shadow-[0_8px_24px_rgba(37,99,235,0.16)] px-4 py-2.5 transition-all">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="signup-invite-code"
                      className="text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998]"
                    >
                      INVITATION CODE
                    </label>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#60A5FA] text-[10px] font-extrabold uppercase tracking-wider">
                      OPTIONAL
                    </span>
                  </div>
                  <input
                    id="signup-invite-code"
                    type="text"
                    maxLength={24}
                    value={invitationCode}
                    onChange={(e) => setInvitationCode(e.target.value.toUpperCase())}
                    placeholder="Enter the code"
                    className="w-full bg-transparent text-[16px] font-semibold text-[#0F1E42] placeholder:text-[#94A3B8] focus:outline-none mt-0.5"
                  />
                </div>

                {/* Primary Glossy 3D Blue Sign Up Pill */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-[56px] mt-1 rounded-full bg-gradient-to-b from-[#3F91FF] via-[#1C66F5] to-[#0D4EE0] shadow-[0_14px_30px_rgba(27,102,246,0.42),inset_0_2px_2px_rgba(255,255,255,0.42)] flex items-center justify-center gap-2 text-white font-extrabold text-[18px] active:scale-[0.99] transition-all disabled:opacity-65"
                >
                  <span>{submitting ? 'Signing Up...' : 'Sign Up'}</span>
                  <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                </button>
              </form>

              {/* Bottom Switcher Row */}
              <div className="mt-5 flex items-center justify-center gap-3">
                <span className="text-[14px] font-medium text-[#475569]">
                  Already have an account?
                </span>
                <button
                  type="button"
                  onClick={() => switchView(AuthView.LOGIN)}
                  className="px-4 py-2 rounded-full bg-white border border-[#DBEAFE] shadow-[0_6px_18px_rgba(37,99,235,0.12)] text-[14px] font-extrabold text-[#165DFC] hover:bg-sky-50 inline-flex items-center gap-1 transition-all"
                >
                  <span>Log In</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 100% Free Gmail Recovery Forgot Password Modal */}
      {forgotModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1530]/60 backdrop-blur-[2px] flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Recover Password"
        >
          <div className="w-full max-w-[390px] rounded-[28px] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#165DFC] shrink-0">
                  {forgotStep === 'verify_gmail' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Mail className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0F1E42] leading-tight">
                    {forgotStep === 'verify_gmail' ? 'Verify Bound Gmail' : 'Forgot password?'}
                  </h2>
                  <p className="text-[11px] font-semibold text-[#64748B]">
                    Free BlowBot Gmail Recovery
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {forgotStep === 'request' ? (
              <>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Enter your registered <strong className="text-[#0F1E42]">+63 mobile number</strong>{' '}
                  or your <strong className="text-[#0F1E42]">bound Gmail</strong> to verify your
                  account for free and set a new password.
                </p>

                {forgotErrorMsg && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700 leading-relaxed space-y-1.5">
                    <p>{forgotErrorMsg}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotModalOpen(false);
                        setGuestSupportOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 font-bold text-[#1D4ED8] hover:text-[#1E40AF] underline cursor-pointer"
                    >
                      <Headset className="w-3.5 h-3.5" />
                      <span>Ask Customer Service</span>
                    </button>
                  </div>
                )}

                <form onSubmit={(e) => void handleForgotSubmit(e)} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={forgotInput}
                    onChange={(e) => setForgotInput(e.target.value)}
                    placeholder="+63 9XX XXX XXXX or yourname@gmail.com"
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F4F8FF] border border-[#DBEAFE] text-sm font-semibold text-[#0F1E42] focus:outline-none focus:border-[#3B82F6]"
                  />
                  <button
                    type="submit"
                    disabled={forgotSending}
                    className="w-full h-[48px] rounded-full bg-gradient-to-b from-[#3F91FF] to-[#0D4EE0] shadow-[0_10px_24px_rgba(27,102,246,0.3)] text-sm font-extrabold text-white disabled:opacity-65 cursor-pointer"
                  >
                    {forgotSending ? 'Checking Account...' : 'Continue with Bound Gmail'}
                  </button>
                </form>

                <div className="pt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Haven&apos;t bound a Gmail yet?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotModalOpen(false);
                      setGuestSupportOpen(true);
                    }}
                    className="inline-flex items-center gap-1 font-bold text-[#165DFC] hover:underline cursor-pointer"
                  >
                    <Headset className="w-3.5 h-3.5" />
                    <span>Customer Service</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-[#F4F8FF] border border-[#DBEAFE] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#3B5998]">
                      Bound Gmail
                    </p>
                    <p className="text-xs font-extrabold text-[#0F1E42] truncate">
                      {forgotMaskedEmail}
                    </p>
                  </div>
                  {forgotEmailVerified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10.5px] font-extrabold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  )}
                </div>

                {forgotErrorMsg && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700 leading-relaxed">
                    {forgotErrorMsg}
                  </div>
                )}

                {forgotStatusMsg && !forgotErrorMsg && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-semibold text-emerald-800 leading-relaxed">
                    {forgotStatusMsg}
                  </div>
                )}

                {forgotMethod === 'google_verify' && !forgotEmailVerified ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Tap below to confirm you own{' '}
                      <strong className="text-[#0F1E42]">{forgotMaskedEmail}</strong> via Google
                      Sign-In. Once verified, you can set a new password right away.
                    </p>
                    <button
                      type="button"
                      disabled={forgotSending}
                      onClick={() => void handleGoogleRecoveryVerify()}
                      className="w-full min-h-[48px] px-4 rounded-2xl bg-white hover:bg-slate-50 border border-[#CBD5E1] shadow-[0_6px_18px_rgba(15,30,66,0.08)] flex items-center justify-center gap-2.5 text-sm font-extrabold text-[#0F1E42] transition-all disabled:opacity-60 cursor-pointer"
                    >
                      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                      <span>{forgotSending ? 'Verifying Gmail...' : 'Verify Gmail with Google'}</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleCompleteGmailReset(e)} className="space-y-3">
                    {forgotMethod === 'email_code' && (
                      <div>
                        <label
                          htmlFor="forgot-gmail-code"
                          className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998] mb-1"
                        >
                          6-Digit BlowBot Code
                        </label>
                        <input
                          id="forgot-gmail-code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          required
                          maxLength={6}
                          value={forgotEmailCode}
                          onChange={(e) =>
                            setForgotEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="••••••"
                          className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F4F8FF] border border-[#DBEAFE] text-center font-mono text-lg font-extrabold tracking-[0.35em] text-[#0F1E42] focus:outline-none focus:border-[#3B82F6]"
                        />
                      </div>
                    )}

                    {forgotEmailVerified && forgotVerifiedEmailHint && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center gap-2 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Verified: {forgotVerifiedEmailHint}</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="forgot-new-password"
                        className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998] mb-1"
                      >
                        New Password
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="forgot-new-password"
                          type={forgotShowNewPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full min-h-[44px] pl-4 pr-10 rounded-2xl bg-[#F4F8FF] border border-[#DBEAFE] text-sm font-semibold text-[#0F1E42] focus:outline-none focus:border-[#3B82F6]"
                        />
                        <button
                          type="button"
                          onClick={() => setForgotShowNewPassword((v) => !v)}
                          aria-label={forgotShowNewPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 text-[#475569] hover:text-[#1D4ED8] cursor-pointer"
                        >
                          {forgotShowNewPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="forgot-confirm-password"
                        className="block text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-[#3B5998] mb-1"
                      >
                        Confirm New Password
                      </label>
                      <input
                        id="forgot-confirm-password"
                        type={forgotShowNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={forgotConfirmPassword}
                        onChange={(e) => setForgotConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full min-h-[44px] px-4 rounded-2xl bg-[#F4F8FF] border border-[#DBEAFE] text-sm font-semibold text-[#0F1E42] focus:outline-none focus:border-[#3B82F6]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={forgotSending}
                      className="w-full h-[48px] rounded-full bg-gradient-to-b from-[#3F91FF] to-[#0D4EE0] shadow-[0_10px_24px_rgba(27,102,246,0.3)] text-sm font-extrabold text-white disabled:opacity-65 cursor-pointer"
                    >
                      {forgotSending
                        ? 'Updating Password...'
                        : forgotMethod === 'email_code'
                        ? 'Verify Code & Reset Password'
                        : 'Update Password'}
                    </button>
                  </form>
                )}

                <div className="flex items-center justify-between pt-1 text-xs">
                  {forgotMethod === 'email_code' ? (
                    <button
                      type="button"
                      disabled={forgotSending || forgotResendSec > 0}
                      onClick={() => void startGmailRecovery(forgotIdentifier)}
                      className="font-bold text-[#165DFC] disabled:text-slate-400 hover:underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      {forgotResendSec > 0 ? `Resend in ${forgotResendSec}s` : 'Resend Email Code'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotModalOpen(false);
                        setGuestSupportOpen(true);
                      }}
                      className="inline-flex items-center gap-1 font-bold text-[#165DFC] hover:underline cursor-pointer"
                    >
                      <Headset className="w-3.5 h-3.5" />
                      <span>Customer Service</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={forgotSending}
                    onClick={() => {
                      setForgotStep('request');
                      setForgotErrorMsg('');
                      setForgotStatusMsg('');
                      setForgotGoogleIdToken('');
                      setForgotEmailVerified(false);
                    }}
                    className="font-semibold text-[#64748B] hover:text-[#0F1E42] cursor-pointer"
                  >
                    Change account
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <GuestCustomerServiceModal
        isOpen={guestSupportOpen}
        onClose={() => setGuestSupportOpen(false)}
      />
    </div>
  );
}

export function EmailVerificationScreen() {
  const { firebaseUser, refreshAuthUser, logout, pushToast } = useVauls();
  const [busy, setBusy] = useState(false);
  const [guestSupportOpen, setGuestSupportOpen] = useState(false);

  const handleCheckVerified = async () => {
    setBusy(true);
    try {
      await refreshAuthUser();
      if (!auth.currentUser?.emailVerified) {
        pushToast(
          'info',
          'Not Verified Yet',
          'Please click the verification link in your email inbox first, then tap Refresh.'
        );
      } else {
        pushToast('success', 'Email Verified!', 'Activating your BlowBot account...');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast('success', 'Verification Sent', `Sent a fresh link to ${auth.currentUser.email}.`);
    } catch (err) {
      pushToast('error', 'Could not resend', parseUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen vauls-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md vauls-card rounded-3xl p-7 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-500/25 border border-sky-400/35 flex items-center justify-center">
          <Mail className="w-7 h-7 text-sky-300" />
        </div>
        <h1 className="font-display text-2xl font-bold text-white">Verify Your Email</h1>
        <p className="text-sm text-sky-100/80 leading-relaxed">
          We sent a verification link to{' '}
          <strong className="text-white">{firebaseUser?.email}</strong>. Click the link in your
          inbox to activate your wallet.
        </p>

        <div className="space-y-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCheckVerified()}
            className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            <span>I&apos;ve Verified My Email — Continue</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResend()}
            className="w-full min-h-[44px] rounded-2xl bg-[#041963]/70 border border-sky-400/25 text-xs font-semibold text-sky-100 hover:text-white transition-colors"
          >
            Resend Verification Email
          </button>

          <div className="pt-2 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setGuestSupportOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 hover:text-white transition-colors cursor-pointer"
            >
              <Headset className="w-3.5 h-3.5" />
              <span>Need help? Contact Customer Service</span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="text-xs text-sky-200/70 hover:text-white pt-1 transition-colors"
            >
              Sign out or use a different account
            </button>
          </div>
        </div>
      </div>

      <GuestCustomerServiceModal
        isOpen={guestSupportOpen}
        onClose={() => setGuestSupportOpen(false)}
      />
    </div>
  );
}

export function CompleteOnboardingScreen() {
  const { firebaseUser, settings, logout, pushToast } = useVauls();
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [username, setUsername] = useState('');
  const [referralCodeUsed, setReferralCodeUsed] = useState('');
  const [fromReferralLink, setFromReferralLink] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const queryRef = params.get('ref')?.trim() || '';
      const storedRef = (localStorage.getItem('vauls_pending_ref') || '').trim().toUpperCase();
      const storedSource = localStorage.getItem('vauls_pending_ref_source');

      if (queryRef && /^[a-zA-Z0-9_]{3,24}$/.test(queryRef)) {
        const normalized = queryRef.toUpperCase();
        setReferralCodeUsed(normalized);
        setFromReferralLink(true);
      } else if (storedRef && storedSource === 'referral_link') {
        setReferralCodeUsed(storedRef);
        setFromReferralLink(true);
      }

      const savedRaw = localStorage.getItem(PENDING_PROFILE_STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw) as StoredPendingRegistration;
        if (saved.fullName) setFullName(saved.fullName);
        if (saved.username) setUsername(saved.username);
      } else if (firebaseUser?.email) {
        const base = firebaseUser.email
          .split('@')[0]
          .replace(/[^a-zA-Z0-9_]/g, '')
          .slice(0, 18);
        if (base.length >= 3) setUsername(base);
      }
    } catch {
      // ignore local storage parse issues
    }
  }, [firebaseUser?.email]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await completeAccountOnboarding(
        {
          fullName,
          username,
          referralCodeUsed: fromReferralLink ? referralCodeUsed : '',
          fromReferralLink: Boolean(fromReferralLink && referralCodeUsed.trim().length >= 3),
        },
        settings
      );
      localStorage.removeItem(PENDING_PROFILE_STORAGE_KEY);
      localStorage.removeItem('vauls_pending_ref');
      localStorage.removeItem('vauls_pending_ref_source');
      if (firebaseUser?.uid) {
        try {
          localStorage.setItem('grindbot_new_account_uid', firebaseUser.uid);
        } catch {
          // ignore storage errors
        }
        window.dispatchEvent(
          new CustomEvent('grindbot:play-new-user-intro', {
            detail: { uid: firebaseUser.uid },
          })
        );
      }
      pushToast('success', 'BlowBot Wallet Activated!', 'Complete tasks and earn rewards!');
    } catch (err) {
      setErrorMsg(parseUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen vauls-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md vauls-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <GrindBotLogo size="sm" />
          <button
            type="button"
            onClick={() => void logout()}
            className="text-xs text-sky-200/75 hover:text-white transition-colors"
          >
            Sign Out
          </button>
        </div>

        <div>
          <h1 className="font-display text-2xl font-bold text-white">Finalize Your Profile</h1>
          <p className="text-sm text-sky-200/75 mt-1">
            Claim your unique BlowBot username and generate your personal referral link.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-red-950/60 border border-red-500/40 p-3.5 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleActivate(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-sky-100/85 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your Full Name"
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/80 border border-sky-400/25 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-sky-100/85 mb-1.5">
              Unique Username
            </label>
            <input
              type="text"
              required
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              placeholder="Player007"
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#031347]/80 border border-sky-400/25 text-sm text-white focus:outline-none focus:border-sky-400"
            />
            <p className="text-[11px] text-sky-200/65 mt-1">
              3–24 letters, numbers, or underscores. Shown on the BlowBot Leaderboard.
            </p>
          </div>

          {fromReferralLink && referralCodeUsed && (
            <div className="rounded-xl bg-emerald-950/40 border border-emerald-400/35 px-3.5 py-2.5 flex items-center gap-2.5">
              <Link2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-300 truncate">
                  Invited via Referral Link · {referralCodeUsed}
                </p>
                <p className="text-[11px] text-emerald-100/75">
                  Your inviter will automatically receive 1–3 Bonus Tokens &amp; ₱1–₱3 PHP
                  credits.
                </p>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] vauls-btn-primary rounded-2xl text-sm font-bold text-white"
          >
            {submitting ? 'Activating Wallet...' : 'Activate BlowBot Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
