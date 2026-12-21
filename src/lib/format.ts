import type { Timestamp } from 'firebase/firestore';
import type { AdminSettingsDoc, WithdrawalSettingsDoc } from '../types/vauls';

export const OFFICIAL_TELEGRAM_CHANNEL_URL = 'https://t.me/+EViSvsHJaZs1YzQ1';
const LEGACY_TELEGRAM_CHANNEL_URLS = new Set<string>([
  'https://t.me/+8boS1neGwV43NzVl',
]);

export function normalizeTelegramChannelUrl(url: string | null | undefined): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  return LEGACY_TELEGRAM_CHANNEL_URLS.has(trimmed) ? OFFICIAL_TELEGRAM_CHANNEL_URL : trimmed;
}
export const TELEGRAM_POPUP_IMAGE_URL = '/assets/telegram-popup-v2.webp';
export const DAILY_SPIN_STAGE_BG_URL = '/assets/daily-spin-stage-bg-v2.webp';
export const DAILY_SPIN_DISC_URL = '/assets/daily-spin-disc-php.jpg';
export const DAILY_SPIN_FOREGROUND_URL = '/assets/daily-spin-foreground-v2.webp';
export const WATCH_AD_DURATION_SECONDS = 5;
export const WATCH_AD_DAILY_LIMIT = 10;
export const WATCH_AD_COOLDOWN_SECONDS = 0;
export const OFFICIAL_AUCTIONR_AD_URLS = [
  'https://auctionr.org/4/184a87240deeb0cc24a4773e2003cd31',
  'https://auctionr.org/4/89e3b301efea8bef1edf8efec9a2710f',
] as const;

export const DEFAULT_WITHDRAWAL_SETTINGS: WithdrawalSettingsDoc = {
  processingFeeCents: 0,
  estimatedProcessingTime: 'Processing',
  gcashEnabled: true,
  paymayaEnabled: true,
  paypalEnabled: false,
  wiseEnabled: false,
  payoneerEnabled: false,
  bankTransferEnabled: false,
  updatedBy: 'system',
  updatedAt: null,
};

const IBAN_COUNTRIES_FRONTEND = new Set([
  'united kingdom',
  'uk',
  'gb',
  'germany',
  'de',
  'france',
  'fr',
  'spain',
  'es',
  'italy',
  'it',
  'netherlands',
  'nl',
  'belgium',
  'be',
  'ireland',
  'ie',
  'portugal',
  'pt',
  'austria',
  'at',
  'switzerland',
  'ch',
  'united arab emirates',
  'uae',
  'ae',
  'saudi arabia',
  'sa',
  'qatar',
  'qa',
  'poland',
  'pl',
  'sweden',
  'se',
  'norway',
  'no',
  'denmark',
  'dk',
  'finland',
  'fi',
]);

export function doesCountryRequireIban(country: string): boolean {
  return IBAN_COUNTRIES_FRONTEND.has(country.trim().toLowerCase());
}

export function doesCountryRequireUsRouting(country: string): boolean {
  const clean = country.trim().toLowerCase();
  return clean === 'united states' || clean === 'us' || clean === 'usa';
}

export const DEFAULT_ADMIN_SETTINGS: AdminSettingsDoc = {
  dailyAdLimit: WATCH_AD_DAILY_LIMIT,
  minAdRewardCents: 100,
  maxAdRewardCents: 200,
  minReferralRewardCents: 100,
  maxReferralRewardCents: 200,
  referralBonusAds: 3,
  minWithdrawalCents: 50000,
  day1Cents: 500,
  day2Cents: 500,
  day3Cents: 0,
  day3Spins: 5,
  day4Cents: 1000,
  day5Cents: 1500,
  day6Cents: 5000,
  day7Cents: 9000,
  gamRewardedAdUnitPath: (import.meta.env.VITE_GAM_REWARDED_AD_UNIT || '').trim(),
  adWatchSeconds: 5,
  announcementTitle: '',
  announcementBody: '',
  announcementActive: false,
  updatedBy: 'system',
  updatedAt: null,
};

export function formatPhp(cents: number): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  const amount = safeCents / 100;
  const absFormatted = Math.abs(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-₱${absFormatted}` : `₱${absFormatted}`;
}

export function formatPhpWhole(cents: number): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  const amount = Math.round(safeCents / 100);
  return `₱${amount.toLocaleString('en-PH')}`;
}

export function formatSignedPhp(cents: number, direction: 'credit' | 'debit' = 'credit'): string {
  const prefix = direction === 'credit' ? '+ ' : '- ';
  return `${prefix}${formatPhp(Math.abs(cents))}`;
}

export function formatPointsFromBasis(basis: number): string {
  const safe = Number.isFinite(basis) ? Math.max(0, basis) : 0;
  const pts = safe / 100;
  return Number.isInteger(pts) ? pts.toFixed(0) : pts.toFixed(2).replace(/0$/, '');
}

export function formatDurationHhMmSs(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

// Backwards-compatible aliases (all amounts across VAULS are now formatted in PHP ₱)
export const formatUsd = formatPhp;
export const formatSignedUsd = formatSignedPhp;

/**
 * Matches Firestore request.time UTC formatting: string(year) + '-' + string(month) + '-' + string(day)
 * Note: Firestore Timestamp.month() is 1-12 without leading zeros, and day() is 1-31 without leading zeros!
 */
export function getUtcDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  dateKey: string;
} {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return {
    year,
    month,
    day,
    dateKey: `${year}-${month}-${day}`,
  };
}

export function getYesterdayUtcDateKey(now: Date = new Date()): string {
  const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  return getUtcDateParts(yesterday).dateKey;
}

export function getUtcWeekKey(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getUtcMonthKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getNextUtcMidnightCountdown(now: Date = new Date()): string {
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const hours = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hours}:${mins}:${secs}`;
}

export function timestampToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof ts === 'object') {
    const maybeTs = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return 0;
}

export function formatTimeAgo(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const GMT_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function computeWithdrawalPayoutSchedule(
  createdAt: unknown,
  savedDateLabel?: string,
  savedTimeWindowLabel?: string
): { dateRangeLabel: string; timeWindowLabel: string } {
  const cleanSavedWindow = (savedTimeWindowLabel || '').trim();
  const isLegacyWindow =
    !cleanSavedWindow ||
    cleanSavedWindow.includes('9 AM') ||
    cleanSavedWindow.includes('19') ||
    cleanSavedWindow.includes('20');
  const timeWindowLabel = isLegacyWindow ? 'Processing' : cleanSavedWindow;

  const cleanSavedDate = (savedDateLabel || '').trim();
  if (cleanSavedDate && !isLegacyWindow && !cleanSavedDate.includes(' or ')) {
    return { dateRangeLabel: cleanSavedDate, timeWindowLabel };
  }

  const baseMs = timestampToMillis(createdAt) || Date.now();
  const day3 = new Date(baseMs + 3 * 24 * 60 * 60 * 1000);
  const day14 = new Date(baseMs + 14 * 24 * 60 * 60 * 1000);

  const m1 = GMT_SHORT_MONTHS[day3.getUTCMonth()];
  const d1 = day3.getUTCDate();
  const m2 = GMT_SHORT_MONTHS[day14.getUTCMonth()];
  const d2 = day14.getUTCDate();

  const dateRangeLabel = m1 === m2 ? `${m1} ${d1}–${d2}` : `${m1} ${d1} – ${m2} ${d2}`;
  return { dateRangeLabel, timeWindowLabel };
}

export function generateReferralCode(username: string): string {
  const cleanPrefix = username
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 5)
    .padEnd(3, 'V');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randomBytes = new Uint8Array(5);
  crypto.getRandomValues(randomBytes);
  let suffix = '';
  for (let i = 0; i < randomBytes.length; i++) {
    suffix += alphabet[randomBytes[i] % alphabet.length];
  }
  return `V${cleanPrefix}${suffix}`.slice(0, 12);
}

export function generateSafeId(prefix: string): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}

async function loadImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const tryDecodeBitmap = async (blob: Blob) => {
    if (typeof createImageBitmap !== 'function') return null;
    try {
      const bitmap = await createImageBitmap(blob);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap as CanvasImageSource,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            try {
              bitmap.close();
            } catch {
              // ignore
            }
          },
        };
      }
      bitmap.close();
    } catch {
      // fall through
    }
    return null;
  };

  const loadViaImgElement = (src: string, onDone?: () => void) =>
    new Promise<{
      source: CanvasImageSource;
      width: number;
      height: number;
      cleanup: () => void;
    }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          onDone?.();
          reject(new Error('Selected image has invalid dimensions.'));
          return;
        }
        resolve({
          source: img,
          width: w,
          height: h,
          cleanup: () => onDone?.(),
        });
      };
      img.onerror = () => {
        onDone?.();
        reject(new Error('Selected file could not be decoded as an image.'));
      };
      img.src = src;
    });

  // 1. Prefer createImageBitmap directly (fast, EXIF-orientation aware, low RAM on Android)
  const directBitmap = await tryDecodeBitmap(file);
  if (directBitmap) return directBitmap;

  // 2. Fallback: URL.createObjectURL directly
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await loadViaImgElement(objectUrl, () => URL.revokeObjectURL(objectUrl));
    } catch {
      // fall through
    }
  }

  // 3. Fallback for Android WebViews / Downloads that omit or mislabel file.type:
  //    wrap the raw bytes in explicit image MIME types and retry decoding.
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > 0) {
      const probeMimes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
      for (const mime of probeMimes) {
        const typedBlob = new Blob([buffer], { type: mime });
        const probedBitmap = await tryDecodeBitmap(typedBlob);
        if (probedBitmap) return probedBitmap;
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const blobUrl = URL.createObjectURL(typedBlob);
          try {
            return await loadViaImgElement(blobUrl, () => URL.revokeObjectURL(blobUrl));
          } catch {
            // try next MIME
          }
        }
      }
    }
  } catch {
    // fall through to FileReader
  }

  // 4. Final decode fallback: FileReader.readAsDataURL -> <img>
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  return loadViaImgElement(rawDataUrl);
}

function readRawFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function renderFallbackReceiptDataUrl(file: File): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 280;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    // Valid minimal 1x1 JPEG fallback if canvas is somehow unavailable
    return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  }
  const grad = ctx.createLinearGradient(0, 0, 480, 280);
  grad.addColorStop(0, '#1B0B38');
  grad.addColorStop(1, '#090418');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 480, 280);
  ctx.strokeStyle = '#C084FC';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 452, 252);
  ctx.fillStyle = '#F5D0FE';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('SCREENSHOT ATTACHED', 32, 86);
  ctx.fillStyle = '#E9D5FF';
  ctx.font = '15px sans-serif';
  const safeName = (file.name || 'mobile-screenshot.jpg').slice(0, 38);
  ctx.fillText(`File: ${safeName}`, 32, 134);
  ctx.fillText(`Size: ${Math.max(1, Math.round(file.size / 1024))} KB`, 32, 168);
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Ready for Task Verification', 32, 218);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  quality: number,
  maxChars: number
): Promise<string> {
  if (!file || file.size === 0) {
    throw new Error('The selected file is empty. Please choose a screenshot.');
  }

  let loaded: {
    source: CanvasImageSource;
    width: number;
    height: number;
    cleanup: () => void;
  } | null = null;

  try {
    loaded = await loadImageSource(file);
  } catch {
    // Uncommon device formats (e.g. HEIC on older Android/Chrome WebViews):
    // Keep raw data URL if it is an image within maxChars; otherwise generate a clean receipt preview.
    try {
      const raw = await readRawFileAsDataUrl(file);
      if (raw.startsWith('data:image/') && raw.length <= maxChars) {
        return raw;
      }
    } catch {
      // fall through to clean receipt thumbnail
    }
    return renderFallbackReceiptDataUrl(file);
  }

  try {
    let targetMaxDim = Math.max(220, maxDimension);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return renderFallbackReceiptDataUrl(file);
    }

    // Multi-pass adaptive resize + JPEG quality sweep guarantees every valid mobile screenshot
    // (even 24MP / 25MB PNGs) compresses cleanly beneath maxChars without rejecting the user.
    const qualitySteps = [
      Math.min(0.88, Math.max(0.45, quality)),
      0.56,
      0.44,
      0.34,
      0.26,
      0.19,
    ];

    let bestDataUrl = '';

    for (let dimPass = 0; dimPass < 8; dimPass++) {
      let width = loaded.width;
      let height = loaded.height;
      if (width > targetMaxDim || height > targetMaxDim) {
        if (width >= height) {
          height = Math.max(1, Math.round((height * targetMaxDim) / width));
          width = targetMaxDim;
        } else {
          width = Math.max(1, Math.round((width * targetMaxDim) / height));
          height = targetMaxDim;
        }
      }

      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      ctx.fillStyle = '#0B061A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(loaded.source, 0, 0, canvas.width, canvas.height);

      for (const q of qualitySteps) {
        const candidate = canvas.toDataURL('image/jpeg', q);
        bestDataUrl = candidate;
        if (candidate.length <= maxChars) {
          return candidate;
        }
      }

      // Reduce dimensions progressively on next pass if still above maxChars
      targetMaxDim = Math.max(140, Math.round(targetMaxDim * 0.74));
    }

    if (bestDataUrl && bestDataUrl.length <= maxChars) {
      return bestDataUrl;
    }

    // Final ultra-compact pass guaranteed to fit under maxChars
    const tinyScale = Math.min(1, 140 / Math.max(loaded.width, loaded.height));
    canvas.width = Math.max(1, Math.round(loaded.width * tinyScale));
    canvas.height = Math.max(1, Math.round(loaded.height * tinyScale));
    ctx.fillStyle = '#0B061A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(loaded.source, 0, 0, canvas.width, canvas.height);
    const finalUrl = canvas.toDataURL('image/jpeg', 0.18);
    if (finalUrl.length <= maxChars) {
      return finalUrl;
    }

    return renderFallbackReceiptDataUrl(file);
  } finally {
    loaded.cleanup();
  }
}

export function parseUserFriendlyError(err: unknown): string {
  if (!err) return 'An unexpected error occurred.';
  const raw = err instanceof Error ? err.message : String(err);

  // Check if wrapped in FirestoreErrorInfo JSON
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error?.includes('Quota exceeded')) {
        return 'Daily database quota has been reached. Quota resets tomorrow.';
      }
      if (parsed.error?.includes('Missing or insufficient permissions')) {
        return 'Security verification denied this request. Ensure your email is verified and your account is active.';
      }
      return parsed.error || 'Database operation could not be completed.';
    } catch {
      // fall through
    }
  }

  if (raw.includes('auth/email-already-in-use') || raw.includes('auth/email-already-exists')) {
    return 'An account with this email address already exists. Please sign in instead.';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/invalid-login-credentials') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'Invalid phone number or password. Please double-check your credentials.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (raw.includes('auth/missing-password')) {
    return 'Please enter your password to continue.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password is too weak. Please use at least 6 characters.';
  }
  if (raw.includes('auth/user-disabled')) {
    return 'This account has been disabled. Please contact support for assistance.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'SMS verification is not active yet. Enable the Phone provider in Firebase Console (Authentication > Sign-in method > Phone) or configure Semaphore/Twilio SMS.';
  }
  if (raw.includes('auth/billing-not-enabled')) {
    return 'Firebase Phone SMS requires the project to be on the Blaze plan (first 10 SMS/day free). Enable Blaze in Firebase Console or configure an SMS API key.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'This app domain is not authorized yet in Firebase Console > Authentication > Settings > Authorized domains.';
  }
  if (raw.includes('auth/invalid-phone-number')) {
    return 'Please enter a valid +63 mobile number.';
  }
  if (raw.includes('auth/invalid-verification-code')) {
    return 'The 6-digit SMS code is incorrect. Please check your messages and try again.';
  }
  if (raw.includes('auth/code-expired')) {
    return 'That SMS code has expired. Tap Resend Code to get a new text message.';
  }
  if (raw.includes('auth/captcha-check-failed') || raw.includes('auth/missing-client-identifier')) {
    return 'Security verification failed. Please close and reopen Forgot Password, then try again.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing authentication.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts detected. Please wait a few minutes and try again.';
  }
  if (
    raw.includes('auth/network-request-failed') ||
    raw.includes('Failed to fetch') ||
    raw.includes('Load failed') ||
    raw.includes('NetworkError')
  ) {
    return 'Network connection error. Please check your internet connection and try again.';
  }
  if (raw.includes('AbortError') || raw.toLowerCase().includes('timed out')) {
    return 'The request timed out. Please try again.';
  }
  if (raw.includes('requires-recent-login')) {
    return 'For security, please sign out and sign back in before changing your password.';
  }
  if (raw.startsWith('Firebase: Error (') || /\b(auth|firestore|functions|storage)\/[a-z-]+/i.test(raw)) {
    return 'Unable to complete this request right now. Please try again.';
  }
  const stripped = raw
    .replace(/\b(?:HTTP|Status|Error Code|Code)\s*[:#]?\s*\d{3,5}\b/gi, '')
    .replace(/\([A-Z0-9_/-]{4,}\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return stripped || 'Something went wrong. Please try again.';
}
