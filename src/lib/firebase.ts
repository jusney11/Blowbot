import { getApps, initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, GoogleAuthProvider, setPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { OperationType } from '../types/vauls';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated secondary Firebase Auth instance for Phone SMS OTP verification
// so confirming an SMS code never overrides primary app auth state.
const phoneOtpApp =
  getApps().find((instance) => instance.name === 'vauls-phone-otp') ||
  initializeApp(firebaseConfig, 'vauls-phone-otp');
export const phoneOtpAuth = getAuth(phoneOtpApp);

// Persist Google Auth sessions locally across reloads and browser restarts
void setPersistence(auth, browserLocalPersistence).catch(() => {});

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

// ============================================================================
// CLOUD SESSION STORAGE FOR EMAIL / USERNAME + PASSWORD ACCOUNTS
// ============================================================================
export const VAULS_SESSION_STORAGE_KEY = 'vauls_cloud_session_v1';
export const VAULS_AUTH_CHANGE_EVENT = 'vauls:auth-session-changed';
export const VAULS_BOOTSTRAP_EVENT = 'vauls:bootstrap-updated';

export interface StoredVaulsCloudSession {
  sessionToken: string;
  uid: string;
  email: string;
  displayName: string;
  username: string;
  authMode: 'vauls';
}

export function getStoredVaulsSession(): StoredVaulsCloudSession | null {
  try {
    const raw =
      localStorage.getItem(VAULS_SESSION_STORAGE_KEY) ||
      sessionStorage.getItem(VAULS_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVaulsCloudSession>;
    if (
      typeof parsed.sessionToken === 'string' &&
      parsed.sessionToken.startsWith('vauls_st.') &&
      typeof parsed.uid === 'string' &&
      typeof parsed.email === 'string'
    ) {
      return {
        sessionToken: parsed.sessionToken,
        uid: parsed.uid,
        email: parsed.email,
        displayName: String(parsed.displayName || parsed.username || 'Member'),
        username: String(parsed.username || 'member'),
        authMode: 'vauls',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredVaulsSession(
  session: StoredVaulsCloudSession,
  bootstrap?: unknown,
  stayLoggedIn = true
): void {
  try {
    const serialized = JSON.stringify(session);
    if (stayLoggedIn) {
      localStorage.setItem(VAULS_SESSION_STORAGE_KEY, serialized);
      sessionStorage.removeItem(VAULS_SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(VAULS_SESSION_STORAGE_KEY, serialized);
      localStorage.removeItem(VAULS_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
  if (bootstrap && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VAULS_BOOTSTRAP_EVENT, { detail: bootstrap }));
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VAULS_AUTH_CHANGE_EVENT));
  }
}

export function clearStoredVaulsSession(): void {
  try {
    localStorage.removeItem(VAULS_SESSION_STORAGE_KEY);
    sessionStorage.removeItem(VAULS_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VAULS_AUTH_CHANGE_EVENT));
  }
}

export function emitVaulsBootstrapUpdate(bootstrap: unknown): void {
  if (bootstrap && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VAULS_BOOTSTRAP_EVENT, { detail: bootstrap }));
  }
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const cloudSession = getStoredVaulsSession();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || cloudSession?.uid || null,
      email: auth.currentUser?.email || cloudSession?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? (cloudSession ? true : null),
      isAnonymous: auth.currentUser?.isAnonymous ?? false,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  throw new Error(JSON.stringify(errInfo));
}
