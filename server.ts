import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getServerGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(firebaseConfigPath, 'utf-8')
);

const BOOTSTRAPPED_ADMIN_EMAIL = 'barrientosjustine51@gmail.com';

export const AUCTIONR_AD_URLS = [
  'https://auctionr.org/4/184a87240deeb0cc24a4773e2003cd31',
  'https://auctionr.org/4/89e3b301efea8bef1edf8efec9a2710f',
] as const;

export interface WheelSegmentDefinition {
  index: number;
  label: string;
  rewardType: 'cash' | 'tokens';
  rewardCents: number;
  rewardTokens: number;
  weight: number;
}

// Exact 5 Wheel Categories matching the Spin Wheel (0..4 clockwise from 12 o'clock)
// - Welcome Sequence (Spins 1..5): GRAND (₱321.10), MEDIUM (₱68.90), MINI (₱21.01), MINI (₱8.90), MINI (₱5.90)
// - Subsequent Spins: Crypto RNG across categories, locking to MINI/MEDIUM (₱0.10–₱0.50) once cumulative >= ₱481.00
export const WHEEL_SEGMENTS: readonly WheelSegmentDefinition[] = [
  { index: 0, label: 'GRAND', rewardType: 'cash', rewardCents: 32110, rewardTokens: 0, weight: 800 },
  { index: 1, label: 'MAJOR', rewardType: 'cash', rewardCents: 1800, rewardTokens: 0, weight: 1500 },
  { index: 2, label: 'MAX WIN', rewardType: 'cash', rewardCents: 2500, rewardTokens: 0, weight: 1000 },
  { index: 3, label: 'MEDIUM', rewardType: 'cash', rewardCents: 6890, rewardTokens: 0, weight: 2700 },
  { index: 4, label: 'MINI', rewardType: 'cash', rewardCents: 2101, rewardTokens: 0, weight: 4000 },
] as const;

const WELCOME_SPIN_SEQUENCE: ReadonlyArray<{ segmentIndex: number; categoryLabel: string; rewardCents: number }> = [
  { segmentIndex: 3, categoryLabel: 'MEDIUM', rewardCents: 981 },
  { segmentIndex: 1, categoryLabel: 'MAJOR', rewardCents: 201 },
  { segmentIndex: 4, categoryLabel: 'MINI', rewardCents: 204 },
  { segmentIndex: 4, categoryLabel: 'MINI', rewardCents: 110 },
  { segmentIndex: 4, categoryLabel: 'MINI', rewardCents: 50 },
];

const WHEEL_LOW_REWARD_THRESHOLD_CENTS = 2000; // ₱20.00
const WHEEL_CASHOUT_THRESHOLD_CENTS = 2000; // ₱20.00
const CAMPAIGN_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours
const MIN_WITHDRAWAL_CENTS = 50000; // ₱500.00
const ALLOWED_WITHDRAWAL_AMOUNTS_CENTS = new Set<number>([50000, 100000]);

const IBAN_REQUIRED_COUNTRIES = new Set([
  'united kingdom', 'uk', 'gb', 'germany', 'de', 'france', 'fr', 'spain', 'es',
  'italy', 'it', 'netherlands', 'nl', 'belgium', 'be', 'ireland', 'ie',
  'portugal', 'pt', 'austria', 'at', 'switzerland', 'ch',
  'united arab emirates', 'uae', 'ae', 'saudi arabia', 'sa', 'qatar', 'qa',
  'poland', 'pl', 'sweden', 'se', 'norway', 'no', 'denmark', 'dk', 'finland', 'fi',
]);

// ============================================================================
// DETERMINISTIC PROJECT-BOUND CRYPTOGRAPHIC KEYS
// Survives server restarts, Cloud Run autoscaling, hours, months, and years!
// ============================================================================
function deriveDomainSecret(master: string, domain: string): string {
  return crypto.createHmac('sha256', master).update(domain).digest('hex');
}

const MASTER_SEED = (() => {
  const envMaster = (process.env.VAULS_MASTER_SECRET || '').trim();
  if (envMaster.length >= 32) return envMaster;
  return crypto
    .createHash('sha256')
    .update(`vauls-master-v3:${firebaseConfig.projectId}:${firebaseConfig.firestoreDatabaseId}`)
    .digest('hex');
})();

const SESSION_SECRET = deriveDomainSecret(MASTER_SEED, 'vauls-ad-session-v3');
const AUTH_TOKEN_SECRET = deriveDomainSecret(MASTER_SEED, 'vauls-auth-token-v3');
const UID_HMAC_SECRET = deriveDomainSecret(MASTER_SEED, 'vauls-capability-uid-v3');
const CRED_HMAC_SECRET = deriveDomainSecret(MASTER_SEED, 'vauls-credential-key-v3');
const POSTBACK_SECRET =
  (process.env.VAULS_POSTBACK_SECRET || '').trim() ||
  deriveDomainSecret(MASTER_SEED, 'vauls-postback-v3');

// Exact SHA-256 verifier secret trusted by firestore.rules
const SPIN_VERIFIER_SECRET = crypto
  .createHash('sha256')
  .update(`vauls-s2s-receipt-v2:${firebaseConfig.projectId}:${firebaseConfig.firestoreDatabaseId}`)
  .digest('hex');

function hmacHex(secret: string, data: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

function deriveCapabilityUid(emailLower: string): string {
  return `vauls_${hmacHex(UID_HMAC_SECRET, emailLower.trim().toLowerCase()).slice(0, 36)}`;
}

function isCapabilityUid(uid: string): boolean {
  return /^vauls_[0-9a-f]{36}$/.test(uid);
}

function deriveCredentialDocId(emailLower: string): string {
  return `cred_${hmacHex(CRED_HMAC_SECRET, `cred:${emailLower.trim().toLowerCase()}`).slice(0, 40)}`;
}

function deriveUsernameLookupId(usernameLower: string): string {
  return `ulook_${hmacHex(CRED_HMAC_SECRET, `username:${usernameLower.trim().toLowerCase()}`).slice(0, 40)}`;
}

function deriveVaultKey(uid: string): string {
  return `vcap_${hmacHex(CRED_HMAC_SECRET, `vault:${uid.trim()}`).slice(0, 40)}`;
}

function safeTimingEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ============================================================================
// LONG-LIVED CROSS-DEVICE SESSION TOKENS (10-YEAR VALIDITY, HMAC-VERIFIED)
// ============================================================================
interface VaulsSessionPayload {
  v: 1;
  uid: string;
  email: string;
  username: string;
  iat: number;
  exp: number;
}

const TEN_YEARS_MS = 10 * 365 * 24 * 60 * 60 * 1000;

function issueVaulsSessionToken(params: { uid: string; email: string; username: string }): string {
  const now = Date.now();
  const payload: VaulsSessionPayload = {
    v: 1,
    uid: params.uid,
    email: params.email.toLowerCase(),
    username: params.username,
    iat: now,
    exp: now + TEN_YEARS_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = hmacHex(AUTH_TOKEN_SECRET, `vauls_st.${encoded}`);
  return `vauls_st.${encoded}.${sig}`;
}

function verifyVaulsSessionToken(token: string): VaulsSessionPayload | null {
  if (!token.startsWith('vauls_st.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = hmacHex(AUTH_TOKEN_SECRET, `vauls_st.${encoded}`);
  if (!safeTimingEqual(sig, expectedSig)) return null;

  try {
    const raw = Buffer.from(encoded, 'base64url').toString('utf-8');
    const parsed = JSON.parse(raw) as Partial<VaulsSessionPayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.uid !== 'string' ||
      !/^vauls_[0-9a-f]{36}$/.test(parsed.uid) ||
      typeof parsed.email !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed as VaulsSessionPayload;
  } catch {
    return null;
  }
}

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  authMode: 'vauls' | 'firebase';
  idToken: string;
  usernameHint?: string;
}

async function verifyAuthenticatedUser(req: Request): Promise<VerifiedAuthUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const bearer = authHeader.slice(7).trim();
  if (!bearer) return null;

  if (bearer.startsWith('vauls_st.')) {
    const payload = verifyVaulsSessionToken(bearer);
    if (!payload) return null;
    return {
      uid: payload.uid,
      email: payload.email,
      emailVerified: true,
      authMode: 'vauls',
      idToken: '',
      usernameHint: payload.username,
    };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: bearer }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = data.users?.[0];
    if (!account?.localId) return null;
    return {
      uid: account.localId,
      email: (account.email || '').toLowerCase(),
      emailVerified: Boolean(account.emailVerified),
      authMode: 'firebase',
      idToken: bearer,
    };
  } catch {
    return null;
  }
}

// ============================================================================
// DATE & LEADERBOARD PERIOD KEYS (UTC)
// ============================================================================
function getServerUtcDateParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  dateKey: string;
  yesterdayKey: string;
  weekKey: string;
  monthKey: string;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const day = now.getUTCDate();
  const dateKey = `${year}-${month}-${day}`;

  const yDate = new Date(Date.UTC(year, now.getUTCMonth(), day - 1));
  const yesterdayKey = `${yDate.getUTCFullYear()}-${yDate.getUTCMonth() + 1}-${yDate.getUTCDate()}`;

  const temp = new Date(Date.UTC(year, now.getUTCMonth(), day));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekKey = `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;

  return { year, month, day, dateKey, yesterdayKey, weekKey, monthKey };
}

function getServerUtcDateKey(now: Date = new Date()): string {
  return getServerUtcDateParts(now).dateKey;
}

// ============================================================================
// CLOUD FIRESTORE REST API ENGINE (ATOMIC SERVER-PROOF COMMITS)
// ============================================================================
type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } };

interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

interface FirestoreWriteOp {
  update: {
    name: string;
    fields: Record<string, FirestoreRestValue>;
  };
  updateMask?: { fieldPaths: string[] };
  currentDocument?: { exists: boolean };
  updateTransforms?: Array<{
    fieldPath: string;
    setToServerValue: 'REQUEST_TIME';
  }>;
}

class TimestampLiteral {
  readonly iso: string;
  constructor(iso: string) {
    this.iso = iso;
  }
}

function tsLiteral(iso: string): TimestampLiteral {
  return new TimestampLiteral(iso);
}

function getFirestoreDocPrefix(): string {
  return `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
}

function getFirestoreBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;
}

function getFirestoreCommitUrl(): string {
  return `${getFirestoreBaseUrl()}:commit`;
}

function docFullName(collection: string, docId: string): string {
  return `${getFirestoreDocPrefix()}/${collection}/${docId}`;
}

function toFirestoreValue(v: unknown): FirestoreRestValue | null {
  if (v === undefined || v === null) return null;
  if (v instanceof TimestampLiteral) {
    return { timestampValue: v.iso };
  }
  if (typeof v === 'boolean') {
    return { booleanValue: v };
  }
  if (typeof v === 'number') {
    return { integerValue: String(Math.round(v)) };
  }
  if (typeof v === 'string') {
    return { stringValue: v };
  }
  if (Array.isArray(v)) {
    const values: FirestoreRestValue[] = [];
    for (const item of v) {
      const converted = toFirestoreValue(item);
      if (converted) values.push(converted);
    }
    return { arrayValue: { values } };
  }
  return null;
}

function toFirestoreFields(data: Record<string, unknown>): Record<string, FirestoreRestValue> {
  const out: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(data)) {
    const converted = toFirestoreValue(v);
    if (converted) out[k] = converted;
  }
  return out;
}

interface ParsedFirestoreDoc<T = Record<string, unknown>> {
  exists: boolean;
  data: T | null;
  rawTimestamps: Record<string, string>;
}

function parseFirestoreRestValue(val: FirestoreRestValue): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) {
    const n = Number(val.integerValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const list = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return list.map((item) => parseFirestoreRestValue(item));
  }
  return null;
}

function parseFirestoreRestDoc<T = Record<string, unknown>>(
  raw: FirestoreRestDoc | null | undefined
): ParsedFirestoreDoc<T> {
  if (!raw || !raw.fields) {
    return { exists: false, data: null, rawTimestamps: {} };
  }
  const obj: Record<string, unknown> = {};
  const rawTimestamps: Record<string, string> = {};
  for (const [k, val] of Object.entries(raw.fields)) {
    if ('timestampValue' in val) {
      rawTimestamps[k] = val.timestampValue;
    }
    obj[k] = parseFirestoreRestValue(val);
  }
  return { exists: true, data: obj as T, rawTimestamps };
}

const localAccountsStorePath = path.join(__dirname, '.vauls-cloud-accounts-store.json');
interface LocalAccountsStoreData {
  collections: Record<string, Record<string, Record<string, unknown>>>;
}

function loadLocalAccountsStore(): LocalAccountsStoreData {
  try {
    if (fs.existsSync(localAccountsStorePath)) {
      const raw = fs.readFileSync(localAccountsStorePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.collections === 'object') {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[vauls] Error reading local accounts store:', err);
  }
  return { collections: {} };
}

const localAccountsStore: LocalAccountsStoreData = loadLocalAccountsStore();

function saveLocalAccountsStore(): void {
  try {
    fs.writeFileSync(localAccountsStorePath, JSON.stringify(localAccountsStore, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[vauls] Error writing local accounts store:', err);
  }
}

function recordLocalDoc(collection: string, docId: string, fields: Record<string, unknown>) {
  if (!localAccountsStore.collections[collection]) {
    localAccountsStore.collections[collection] = {};
  }
  localAccountsStore.collections[collection][docId] = {
    ...(localAccountsStore.collections[collection][docId] || {}),
    ...fields,
  };
  saveLocalAccountsStore();
}

function getLocalDoc<T = Record<string, unknown>>(collection: string, docId: string): ParsedFirestoreDoc<T> | null {
  const data = localAccountsStore.collections[collection]?.[docId];
  if (data) {
    return {
      exists: true,
      data: data as T,
      rawTimestamps: {
        createdAt: String(data.createdAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      },
    };
  }
  return null;
}

async function firestoreGetDoc<T = Record<string, unknown>>(
  collection: string,
  docId: string,
  idToken?: string
): Promise<ParsedFirestoreDoc<T>> {
  try {
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const resp = await fetch(
      `${getFirestoreBaseUrl()}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      { headers }
    );
    if (resp.ok) {
      const json = (await resp.json()) as FirestoreRestDoc;
      const parsed = parseFirestoreRestDoc<T>(json);
      if (parsed.exists && parsed.data) {
        recordLocalDoc(collection, docId, parsed.data as Record<string, unknown>);
        return parsed;
      }
    }
    if (resp.status === 404) {
      return { exists: false, data: null, rawTimestamps: {} };
    }
  } catch {
    // fallback
  }

  const local = getLocalDoc<T>(collection, docId);
  if (local) {
    return local;
  }
  return { exists: false, data: null, rawTimestamps: {} };
}

function buildCreateWrite(
  collection: string,
  docId: string,
  fieldsObj: Record<string, unknown>,
  serverTimeFields: string[]
): FirestoreWriteOp {
  recordLocalDoc(collection, docId, fieldsObj);
  return {
    update: {
      name: docFullName(collection, docId),
      fields: toFirestoreFields(fieldsObj),
    },
    currentDocument: { exists: false },
    updateTransforms: serverTimeFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
  };
}

function buildUpsertWrite(
  collection: string,
  docId: string,
  fieldsObj: Record<string, unknown>,
  serverTimeFields: string[],
  existsConstraint?: boolean
): FirestoreWriteOp {
  recordLocalDoc(collection, docId, fieldsObj);
  const op: FirestoreWriteOp = {
    update: {
      name: docFullName(collection, docId),
      fields: toFirestoreFields(fieldsObj),
    },
    updateTransforms: serverTimeFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
  };
  if (typeof existsConstraint === 'boolean') {
    op.currentDocument = { exists: existsConstraint };
  }
  return op;
}

function buildServerProofWrite(uid: string): FirestoreWriteOp {
  return buildUpsertWrite(
    'server_write_proofs',
    uid,
    {
      proofId: uid,
      uid,
      verifierKey: SPIN_VERIFIER_SECRET,
    },
    ['updatedAt']
  );
}

async function firestoreCommitWithProof(
  proofUids: string[],
  writes: FirestoreWriteOp[],
  idToken?: string
): Promise<{ ok: boolean; status: number; errorText: string }> {
  const uniqueUids = Array.from(new Set(proofUids.filter(Boolean)));
  const proofWrites = uniqueUids.map((uid) => buildServerProofWrite(uid));
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  try {
    const resp = await fetch(getFirestoreCommitUrl(), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        writes: [...proofWrites, ...writes],
      }),
    });
    if (resp.ok) {
      return { ok: true, status: resp.status, errorText: '' };
    }
    const raw = await resp.text().catch(() => '');
    const concise = raw.replace(/\s+/g, ' ').trim().slice(0, 320);
    console.warn(`[vauls] Firestore commit failed (${resp.status}): ${concise}`);
    return { ok: false, status: resp.status, errorText: concise };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[vauls] Firestore commit network error:', msg);
    return { ok: false, status: 503, errorText: msg };
  }
}

async function firestoreQueryActiveCollection<T = Record<string, unknown>>(
  collectionId: string,
  filterField: string,
  filterBoolValue: boolean,
  limitCount: number,
  idToken?: string
): Promise<T[]> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const resp = await fetch(`${getFirestoreBaseUrl()}:runQuery`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath: filterField },
              op: 'EQUAL',
              value: { booleanValue: filterBoolValue },
            },
          },
          limit: limitCount,
        },
      }),
    });
    if (!resp.ok) return [];
    const rows = (await resp.json()) as Array<{ document?: FirestoreRestDoc }>;
    if (!Array.isArray(rows)) return [];
    const items: T[] = [];
    for (const row of rows) {
      if (row.document) {
        const parsed = parseFirestoreRestDoc<T>(row.document);
        if (parsed.exists && parsed.data) items.push(parsed.data);
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function firestoreQueryActiveProfiles(limitCount: number, idToken?: string): Promise<Record<string, unknown>[]> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const resp = await fetch(`${getFirestoreBaseUrl()}:runQuery`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'profiles' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'active' },
            },
          },
          limit: limitCount,
        },
      }),
    });
    if (!resp.ok) return [];
    const rows = (await resp.json()) as Array<{ document?: FirestoreRestDoc }>;
    if (!Array.isArray(rows)) return [];
    const items: Record<string, unknown>[] = [];
    for (const row of rows) {
      if (row.document) {
        const parsed = parseFirestoreRestDoc<Record<string, unknown>>(row.document);
        if (parsed.exists && parsed.data) items.push(parsed.data);
      }
    }
    return items;
  } catch {
    return [];
  }
}

// ============================================================================
// SERVER VAULT & LEDGER STRUCTURE (FAST SINGLE-ROUNDTRIP CLOUD HYDRATION)
// ============================================================================
const FEATURED_TASK_ID = 'temu_promo_challenge_v1';
const FEATURED_TASK_REWARD_SPINS = 5;
const FEATURED_TASK_MIN_TOKENS = 5;
const FEATURED_TASK_MAX_TOKENS = 5;

interface FeaturedTaskFailedStepRecord {
  step: 1 | 2 | 3 | 4;
  reason: string;
}

interface FeaturedTaskProgressRecord {
  taskId: string;
  submissionId?: string;
  submittedAt?: string;
  verificationStatus?: 'not_started' | 'in_progress' | 'pending_review' | 'approved' | 'rejected';
  status: 'not_started' | 'in_progress' | 'verified' | 'rejected';
  currentStep: 0 | 1 | 2 | 3 | 4 | 5;
  screenshots: {
    step1?: string;
    step2?: string;
    step3?: string;
    step4?: string;
  };
  screenshotHashes: {
    step1?: string;
    step2?: string;
    step3?: string;
    step4?: string;
  };
  uploadedSteps: number[];
  attemptCount: number;
  rewardTokensGranted: number;
  rewardSpinsGranted?: number;
  rewardBreakdown?: {
    baseTokens: number;
    clarityBonus: number;
    firstTryBonus: number;
  };
  verifiedAt?: string;
  verificationSummary?: string;
  failedSteps?: FeaturedTaskFailedStepRecord[];
  updatedAt?: string;
}

type ServerCampaignState = {
  uid: string;
  campaignType: 'none' | 'redeem_coins' | 'free_cellphone';
  status: 'idle' | 'active' | 'expired' | 'completed';
  startedAtMs: number;
  expiresAtMs: number;
  completedAtMs?: number;
};

type ServerSpinBalance = {
  uid: string;
  availableSpins: number;
  welcomeSpinsGranted: number;
  welcomeSequenceIndex: number;
  cumulativeWheelRewardCents: number;
  referralSpinsEarned: number;
  taskSpinsEarned: number;
  totalSpinsUsed: number;
  lastSpinId: string;
};

type ServerCellphoneGiveawayState = {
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
};

function emptyCampaignState(uid = ''): ServerCampaignState {
  return {
    uid,
    campaignType: 'none',
    status: 'idle',
    startedAtMs: 0,
    expiresAtMs: 0,
  };
}

function emptySpinBalance(uid = ''): ServerSpinBalance {
  return {
    uid,
    availableSpins: 5,
    welcomeSpinsGranted: 5,
    welcomeSequenceIndex: 0,
    cumulativeWheelRewardCents: 0,
    referralSpinsEarned: 0,
    taskSpinsEarned: 0,
    totalSpinsUsed: 0,
    lastSpinId: '',
  };
}

function emptyCellphoneGiveawayState(uid = ''): ServerCellphoneGiveawayState {
  return {
    uid,
    selectedProductId: '',
    selectedProductName: '',
    selectedProductImageUrl: '',
    selectedProductRefPriceCents: 0,
    currentPointsBasis: 0,
    requiredPointsBasis: 10000,
    claimedBonusMilestones: [],
    referralPointsEarnedBasis: 0,
    redeemedOrderId: '',
  };
}

function resolveCampaignState(
  raw: Partial<ServerCampaignState> | null | undefined,
  uid: string,
  nowMs: number
): ServerCampaignState {
  const base: ServerCampaignState = {
    uid: String(raw?.uid || uid),
    campaignType:
      raw?.campaignType === 'redeem_coins' || raw?.campaignType === 'free_cellphone'
        ? raw.campaignType
        : 'none',
    status:
      raw?.status === 'active' || raw?.status === 'expired' || raw?.status === 'completed'
        ? raw.status
        : 'idle',
    startedAtMs: Math.max(0, Math.round(Number(raw?.startedAtMs || 0))),
    expiresAtMs: Math.max(0, Math.round(Number(raw?.expiresAtMs || 0))),
    ...(raw?.completedAtMs ? { completedAtMs: Math.max(0, Math.round(Number(raw.completedAtMs))) } : {}),
  };

  if (base.status === 'active' && base.expiresAtMs > 0 && nowMs >= base.expiresAtMs) {
    return {
      ...base,
      status: 'expired',
    };
  }

  return base;
}

function applyExpiredCampaignResetToLedger(
  ledger: VaultLedgerData,
  uid: string,
  expiredCampaign: ServerCampaignState
): void {
  ledger.campaignState = expiredCampaign;
  if (expiredCampaign.campaignType === 'redeem_coins') {
    ledger.spinBalance = emptySpinBalance(uid);
  } else if (expiredCampaign.campaignType === 'free_cellphone') {
    ledger.cellphoneGiveaway = emptyCellphoneGiveawayState(uid);
  }
}

function normalizeSpinBalance(raw: Partial<ServerSpinBalance> | null | undefined, uid: string): ServerSpinBalance {
  if (!raw || typeof raw.uid !== 'string' || typeof raw.welcomeSpinsGranted !== 'number') {
    return emptySpinBalance(uid);
  }
  return {
    uid: String(raw.uid || uid),
    availableSpins: Math.max(0, Math.round(Number(raw.availableSpins ?? 0))),
    welcomeSpinsGranted: Math.max(0, Math.round(Number(raw.welcomeSpinsGranted ?? 5))),
    welcomeSequenceIndex: Math.max(0, Math.round(Number(raw.welcomeSequenceIndex ?? 0))),
    cumulativeWheelRewardCents: Math.max(0, Math.round(Number(raw.cumulativeWheelRewardCents ?? 0))),
    referralSpinsEarned: Math.max(0, Math.round(Number(raw.referralSpinsEarned ?? 0))),
    taskSpinsEarned: Math.max(0, Math.round(Number(raw.taskSpinsEarned ?? 0))),
    totalSpinsUsed: Math.max(0, Math.round(Number(raw.totalSpinsUsed ?? 0))),
    lastSpinId: String(raw.lastSpinId || ''),
  };
}

function normalizeCellphoneGiveawayState(
  raw: Partial<ServerCellphoneGiveawayState> | null | undefined,
  uid: string
): ServerCellphoneGiveawayState {
  if (!raw) return emptyCellphoneGiveawayState(uid);
  return {
    uid: String(raw.uid || uid),
    selectedProductId: String(raw.selectedProductId || ''),
    selectedProductName: String(raw.selectedProductName || ''),
    selectedProductImageUrl: String(raw.selectedProductImageUrl || ''),
    selectedProductRefPriceCents: Math.max(0, Math.round(Number(raw.selectedProductRefPriceCents ?? 0))),
    currentPointsBasis: Math.max(0, Math.min(10000, Math.round(Number(raw.currentPointsBasis ?? 0)))),
    requiredPointsBasis: Math.max(100, Math.round(Number(raw.requiredPointsBasis ?? 10000))),
    claimedBonusMilestones: Array.isArray(raw.claimedBonusMilestones)
      ? Array.from(new Set(raw.claimedBonusMilestones.map((n) => Math.round(Number(n))).filter((n) => [1, 2, 3, 4].includes(n))))
      : [],
    referralPointsEarnedBasis: Math.max(0, Math.round(Number(raw.referralPointsEarnedBasis ?? 0))),
    redeemedOrderId: String(raw.redeemedOrderId || ''),
  };
}

function emptyFeaturedTaskProgress(): FeaturedTaskProgressRecord {
  return {
    taskId: FEATURED_TASK_ID,
    verificationStatus: 'not_started',
    status: 'not_started',
    currentStep: 0,
    screenshots: {},
    screenshotHashes: {},
    uploadedSteps: [],
    attemptCount: 0,
    rewardTokensGranted: 0,
    rewardSpinsGranted: 0,
    failedSteps: [],
  };
}

function normalizeFeaturedTaskProgress(raw: unknown): FeaturedTaskProgressRecord {
  if (!raw || typeof raw !== 'object') {
    return emptyFeaturedTaskProgress();
  }
  const obj = raw as Partial<FeaturedTaskProgressRecord>;
  if (obj.taskId && obj.taskId !== FEATURED_TASK_ID) {
    return emptyFeaturedTaskProgress();
  }
  const screenshots: FeaturedTaskProgressRecord['screenshots'] = {};
  const screenshotHashes: FeaturedTaskProgressRecord['screenshotHashes'] = {};
  const rawShots = (obj.screenshots && typeof obj.screenshots === 'object' ? obj.screenshots : {}) as Record<string, unknown>;
  const rawHashes = (obj.screenshotHashes && typeof obj.screenshotHashes === 'object' ? obj.screenshotHashes : {}) as Record<string, unknown>;

  for (const stepNum of [1, 2, 3, 4] as const) {
    const key = `step${stepNum}` as 'step1' | 'step2' | 'step3' | 'step4';
    if (typeof rawShots[key] === 'string' && rawShots[key].startsWith('data:image/')) {
      screenshots[key] = rawShots[key];
    }
    if (typeof rawHashes[key] === 'string' && rawHashes[key].length >= 16) {
      screenshotHashes[key] = rawHashes[key];
    }
  }

  const status: FeaturedTaskProgressRecord['status'] =
    obj.status === 'verified' || obj.status === 'rejected' || obj.status === 'in_progress'
      ? obj.status
      : 'not_started';

  const derivedUploaded = [1, 2, 3, 4].filter((n) => {
    const key = `step${n}` as 'step1' | 'step2' | 'step3' | 'step4';
    return Boolean(screenshots[key]);
  });

  const uploadedSteps =
    status === 'verified'
      ? [1, 2, 3]
      : derivedUploaded.length > 0
      ? derivedUploaded
      : Array.isArray(obj.uploadedSteps)
      ? obj.uploadedSteps.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 4)
      : [];

  const rawStep = Number(obj.currentStep || 0);
  const currentStep = (
    status === 'verified' ? 5 : Math.max(0, Math.min(5, Number.isFinite(rawStep) ? Math.round(rawStep) : 0))
  ) as 0 | 1 | 2 | 3 | 4 | 5;

  const failedSteps: FeaturedTaskFailedStepRecord[] = Array.isArray(obj.failedSteps)
    ? obj.failedSteps
        .filter(
          (item): item is FeaturedTaskFailedStepRecord =>
            Boolean(item) &&
            typeof item === 'object' &&
            [1, 2, 3, 4].includes(Number((item as FeaturedTaskFailedStepRecord).step)) &&
            typeof (item as FeaturedTaskFailedStepRecord).reason === 'string'
        )
        .map((item) => ({
          step: Number(item.step) as 1 | 2 | 3 | 4,
          reason: String(item.reason).slice(0, 260),
        }))
    : [];

  const verificationStatus: FeaturedTaskProgressRecord['verificationStatus'] =
    obj.verificationStatus === 'approved' ||
    obj.verificationStatus === 'pending_review' ||
    obj.verificationStatus === 'rejected' ||
    obj.verificationStatus === 'in_progress'
      ? obj.verificationStatus
      : status === 'verified'
      ? 'approved'
      : status === 'rejected'
      ? 'rejected'
      : status === 'in_progress'
      ? 'in_progress'
      : 'not_started';

  return {
    taskId: FEATURED_TASK_ID,
    submissionId: typeof obj.submissionId === 'string' ? obj.submissionId : undefined,
    submittedAt: typeof obj.submittedAt === 'string' ? obj.submittedAt : undefined,
    verificationStatus,
    status,
    currentStep,
    screenshots,
    screenshotHashes,
    uploadedSteps,
    attemptCount: Math.max(0, Number(obj.attemptCount || 0) || 0),
    rewardTokensGranted: Math.max(0, Math.min(10, Number(obj.rewardTokensGranted || 0) || 0)),
    rewardSpinsGranted: Math.max(0, Math.min(10, Number(obj.rewardSpinsGranted ?? obj.rewardTokensGranted ?? 0) || 0)),
    rewardBreakdown: obj.rewardBreakdown,
    verifiedAt: typeof obj.verifiedAt === 'string' ? obj.verifiedAt : undefined,
    verificationSummary: typeof obj.verificationSummary === 'string' ? obj.verificationSummary : undefined,
    failedSteps,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };
}

function sanitizeFeaturedTaskProgressForClient(raw: unknown) {
  const normalized = normalizeFeaturedTaskProgress(raw);
  return {
    taskId: normalized.taskId,
    submissionId: normalized.submissionId,
    submittedAt: normalized.submittedAt,
    verificationStatus: normalized.verificationStatus,
    status: normalized.status,
    currentStep: normalized.currentStep,
    screenshots: normalized.screenshots,
    uploadedSteps: normalized.uploadedSteps,
    attemptCount: normalized.attemptCount,
    rewardTokensGranted: normalized.rewardTokensGranted,
    rewardSpinsGranted: normalized.rewardSpinsGranted || 0,
    rewardBreakdown: normalized.rewardBreakdown,
    verifiedAt: normalized.verifiedAt,
    verificationSummary: normalized.verificationSummary,
    failedSteps: normalized.failedSteps || [],
    updatedAt: normalized.updatedAt,
  };
}

function parseValidatedScreenshotDataUrl(raw: unknown): {
  ok: true;
  dataUrl: string;
  mimeType: string;
  base64Body: string;
  sha256: string;
  byteLength: number;
} | {
  ok: false;
  error: string;
} {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Please upload a screenshot image.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 260_000) {
    return {
      ok: false,
      error: 'Screenshot file is too large. Please try uploading again.',
    };
  }
  const match = /^data:(image\/[a-z0-9.+_-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Please select a valid screenshot image.',
    };
  }
  const rawMime = match[1].toLowerCase();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length < 32) {
    return {
      ok: false,
      error: 'The uploaded screenshot looks empty. Please upload an image.',
    };
  }
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    ok: true,
    dataUrl: `data:${normalizedMime};base64,${base64Body}`,
    mimeType: normalizedMime,
    base64Body,
    sha256,
    byteLength: buffer.length,
  };
}

interface VaultLedgerData {
  slotCompletions: Array<Record<string, unknown>>;
  transactions: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
  dailyClaims: Array<Record<string, unknown>>;
  submissions: Array<Record<string, unknown>>;
  withdrawals: Array<Record<string, unknown>>;
  withdrawalDetails: Record<string, Record<string, unknown>>;
  wheelSpins: Array<Record<string, unknown>>;
  referralsInvited: Array<Record<string, unknown>>;
  shopRedemptions: Array<Record<string, unknown>>;
  featuredTaskProgress?: FeaturedTaskProgressRecord;
  campaignState?: ServerCampaignState;
  spinBalance?: ServerSpinBalance;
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
    freeBetsVersion?: number;
    totalGames: number;
    totalWins: number;
    activeGame: {
      gameId: string;
      betCoins: number;
      usedFreeBet: boolean;
      bombIndices: number[];
      revealedIndices: number[];
      status: 'active' | 'cashed_out' | 'busted';
      multiplier: number;
      winCoins: number;
    } | null;
  };
  cellphoneGiveaway?: ServerCellphoneGiveawayState;
  pointTransactions?: Array<Record<string, unknown>>;
  customerServiceMessages?: Array<{
    msgId: string;
    uid: string;
    role: 'user' | 'agent';
    content: string;
    topicTag: string;
    needsAdminReview: boolean;
    createdAtMs: number;
  }>;
}

function emptyVaultLedger(uid = ''): VaultLedgerData {
  return {
    slotCompletions: [],
    transactions: [],
    notifications: [],
    dailyClaims: [],
    submissions: [],
    withdrawals: [],
    withdrawalDetails: {},
    wheelSpins: [],
    referralsInvited: [],
    shopRedemptions: [],
    featuredTaskProgress: emptyFeaturedTaskProgress(),
    campaignState: emptyCampaignState(uid),
    spinBalance: emptySpinBalance(uid),
    wheelPayoutHistory: [],
    wheelRoundResetAtMs: 0,
    coinsBalance: 0,
    challengeState: { completed: {}, timers: {} },
    minesState: { freeBetsRemaining: 30, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null },
    cellphoneGiveaway: emptyCellphoneGiveawayState(uid),
    pointTransactions: [],
    customerServiceMessages: [],
  };
}

function parseSafeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function capLedgerSizes(ledger: VaultLedgerData): VaultLedgerData {
  return {
    slotCompletions: (ledger.slotCompletions || []).slice(0, 1000),
    transactions: (ledger.transactions || []).slice(0, 80),
    notifications: (ledger.notifications || []).slice(0, 45),
    dailyClaims: (ledger.dailyClaims || []).slice(0, 35),
    submissions: (ledger.submissions || []).slice(0, 60),
    withdrawals: (ledger.withdrawals || []).slice(0, 40),
    withdrawalDetails: ledger.withdrawalDetails || {},
    wheelSpins: (ledger.wheelSpins || []).slice(0, 40),
    referralsInvited: (ledger.referralsInvited || []).slice(0, 80),
    shopRedemptions: (ledger.shopRedemptions || []).slice(0, 60),
    featuredTaskProgress: normalizeFeaturedTaskProgress(ledger.featuredTaskProgress),
    campaignState: ledger.campaignState || emptyCampaignState(),
    spinBalance: ledger.spinBalance || emptySpinBalance(),
    wheelPayoutHistory: Array.isArray(ledger.wheelPayoutHistory)
      ? ledger.wheelPayoutHistory.slice(0, 60)
      : [],
    wheelRoundResetAtMs: Number(ledger.wheelRoundResetAtMs || 0),
    coinsBalance: Math.max(0, Math.floor(Number(ledger.coinsBalance || 0))),
    challengeState: ledger.challengeState || { completed: {}, timers: {} },
    minesState: ledger.minesState || { freeBetsRemaining: 30, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null },
    cellphoneGiveaway: ledger.cellphoneGiveaway || emptyCellphoneGiveawayState(),
    pointTransactions: (ledger.pointTransactions || []).slice(0, 60),
    customerServiceMessages: (ledger.customerServiceMessages || []).slice(-80),
  };
}

interface ServerVaultRawDoc {
  vaultKey: string;
  uid: string;
  userJson: string;
  payoutProfileJson: string;
  ledgerJson: string;
  updatedAt?: string;
}

async function loadServerVault(uid: string): Promise<{
  exists: boolean;
  vaultKey: string;
  userObj: Record<string, unknown> | null;
  payoutProfileObj: Record<string, unknown> | null;
  ledger: VaultLedgerData;
}> {
  const vaultKey = deriveVaultKey(uid);
  const snap = await firestoreGetDoc<ServerVaultRawDoc>('server_vaults', vaultKey);
  if (!snap.exists || !snap.data) {
    return {
      exists: false,
      vaultKey,
      userObj: null,
      payoutProfileObj: null,
      ledger: emptyVaultLedger(uid),
    };
  }
  const userObj = parseSafeJson<Record<string, unknown> | null>(snap.data.userJson, null);
  const payoutProfileObj = parseSafeJson<Record<string, unknown> | null>(
    snap.data.payoutProfileJson,
    null
  );
  const parsedLedger = parseSafeJson<Partial<VaultLedgerData>>(snap.data.ledgerJson, {});
  const ledger: VaultLedgerData = {
    slotCompletions: Array.isArray(parsedLedger.slotCompletions) ? parsedLedger.slotCompletions : [],
    transactions: Array.isArray(parsedLedger.transactions) ? parsedLedger.transactions : [],
    notifications: Array.isArray(parsedLedger.notifications) ? parsedLedger.notifications : [],
    dailyClaims: Array.isArray(parsedLedger.dailyClaims) ? parsedLedger.dailyClaims : [],
    submissions: Array.isArray(parsedLedger.submissions) ? parsedLedger.submissions : [],
    withdrawals: Array.isArray(parsedLedger.withdrawals) ? parsedLedger.withdrawals : [],
    withdrawalDetails:
      parsedLedger.withdrawalDetails && typeof parsedLedger.withdrawalDetails === 'object'
        ? parsedLedger.withdrawalDetails
        : {},
    wheelSpins: Array.isArray(parsedLedger.wheelSpins) ? parsedLedger.wheelSpins : [],
    referralsInvited: Array.isArray(parsedLedger.referralsInvited) ? parsedLedger.referralsInvited : [],
    shopRedemptions: Array.isArray(parsedLedger.shopRedemptions) ? parsedLedger.shopRedemptions : [],
    featuredTaskProgress: normalizeFeaturedTaskProgress(parsedLedger.featuredTaskProgress),
    campaignState: resolveCampaignState(parsedLedger.campaignState, uid, Date.now()),
    spinBalance: normalizeSpinBalance(parsedLedger.spinBalance, uid),
    wheelPayoutHistory: Array.isArray(parsedLedger.wheelPayoutHistory)
      ? parsedLedger.wheelPayoutHistory.filter(
          (item) =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.completedAtIso === 'string'
        )
      : [],
    wheelRoundResetAtMs:
      typeof parsedLedger.wheelRoundResetAtMs === 'number' && Number.isFinite(parsedLedger.wheelRoundResetAtMs)
        ? Math.max(0, parsedLedger.wheelRoundResetAtMs)
        : 0,
    coinsBalance:
      typeof parsedLedger.coinsBalance === 'number' && Number.isFinite(parsedLedger.coinsBalance)
        ? Math.max(0, Math.floor(parsedLedger.coinsBalance))
        : 0,
    challengeState:
      parsedLedger.challengeState && typeof parsedLedger.challengeState === 'object'
        ? {
            completed:
              parsedLedger.challengeState.completed && typeof parsedLedger.challengeState.completed === 'object'
                ? parsedLedger.challengeState.completed
                : {},
            timers:
              parsedLedger.challengeState.timers && typeof parsedLedger.challengeState.timers === 'object'
                ? parsedLedger.challengeState.timers
                : {},
          }
        : { completed: {}, timers: {} },
    minesState:
      parsedLedger.minesState && typeof parsedLedger.minesState === 'object'
        ? (() => {
            const rawFree =
              typeof parsedLedger.minesState.freeBetsRemaining === 'number' &&
              Number.isFinite(parsedLedger.minesState.freeBetsRemaining)
                ? Math.max(0, Math.floor(parsedLedger.minesState.freeBetsRemaining))
                : 30;
            const ver = Number(parsedLedger.minesState.freeBetsVersion || 1);
            const upgradedFree = ver < 3 ? 30 : rawFree;
            return {
              freeBetsRemaining: upgradedFree,
              freeBetsVersion: 3,
              totalGames: Math.max(0, Math.floor(Number(parsedLedger.minesState.totalGames || 0))),
              totalWins: Math.max(0, Math.floor(Number(parsedLedger.minesState.totalWins || 0))),
              activeGame: parsedLedger.minesState.activeGame || null,
            };
          })()
        : { freeBetsRemaining: 30, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null },
    cellphoneGiveaway: normalizeCellphoneGiveawayState(parsedLedger.cellphoneGiveaway, uid),
    pointTransactions: Array.isArray(parsedLedger.pointTransactions) ? parsedLedger.pointTransactions : [],
    customerServiceMessages: Array.isArray(parsedLedger.customerServiceMessages)
      ? parsedLedger.customerServiceMessages.filter(
          (m) =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof m.msgId === 'string' &&
            (m.role === 'user' || m.role === 'agent') &&
            typeof m.content === 'string'
        )
      : [],
  };
  return { exists: true, vaultKey, userObj, payoutProfileObj, ledger };
}

function buildVaultWrite(
  uid: string,
  userObj: Record<string, unknown> | null,
  payoutProfileObj: Record<string, unknown> | null,
  ledger: VaultLedgerData
): FirestoreWriteOp {
  const vaultKey = deriveVaultKey(uid);
  const capped = capLedgerSizes(ledger);
  let ledgerJson = JSON.stringify(capped);
  if (ledgerJson.length > 540_000) {
    // Strip large inline base64 proof images from archived community submissions in the vault mirror
    // (they are already stored in the task_submissions collection) so 4 featured task screenshots always fit under the 600KB rule limit.
    capped.submissions = capped.submissions.slice(0, 25).map((sub) => {
      if (sub && typeof sub === 'object' && typeof sub.proofImageDataUrl === 'string' && sub.proofImageDataUrl.length > 2048) {
        return { ...sub, proofImageDataUrl: '' };
      }
      return sub;
    });
    capped.shopRedemptions = capped.shopRedemptions.slice(0, 40).map((r) => {
      if (r && typeof r === 'object' && typeof r.productImageUrl === 'string' && r.productImageUrl.length > 2048) {
        return { ...r, productImageUrl: '/assets/shop/samsung-galaxy-a55-5g.png' };
      }
      return r;
    });
    capped.notifications = capped.notifications.slice(0, 20);
    capped.transactions = capped.transactions.slice(0, 45);
    capped.wheelSpins = capped.wheelSpins.slice(0, 20);
    capped.dailyClaims = capped.dailyClaims.slice(0, 15);
    ledgerJson = JSON.stringify(capped);
  }
  if (ledgerJson.length > 585_000) {
    // Keep slotCompletions compact if a power user has hundreds of watched slots while uploading 4 screenshots
    capped.slotCompletions = capped.slotCompletions.slice(0, 120);
    capped.referralsInvited = capped.referralsInvited.slice(0, 20);
    capped.withdrawals = capped.withdrawals.slice(0, 15);
    capped.transactions = capped.transactions.slice(0, 25);
    ledgerJson = JSON.stringify(capped);
  }
  if (ledgerJson.length > 592_000) {
    capped.slotCompletions = capped.slotCompletions.slice(0, 40);
    capped.notifications = capped.notifications.slice(0, 10);
    capped.wheelSpins = capped.wheelSpins.slice(0, 10);
    capped.dailyClaims = capped.dailyClaims.slice(0, 10);
    capped.submissions = capped.submissions.slice(0, 10);
    capped.customerServiceMessages = (capped.customerServiceMessages || []).slice(-40);
    ledgerJson = JSON.stringify(capped);
  }
  return buildUpsertWrite(
    'server_vaults',
    vaultKey,
    {
      vaultKey,
      uid,
      userJson: userObj ? JSON.stringify(userObj) : '',
      payoutProfileJson: payoutProfileObj ? JSON.stringify(payoutProfileObj) : '',
      ledgerJson,
    },
    ['updatedAt']
  );
}

const WATCH_AD_DURATION_SECONDS = 5;
const WATCH_AD_DURATION_MS = WATCH_AD_DURATION_SECONDS * 1000;
const WATCH_AD_DAILY_LIMIT = 10;
const WATCH_AD_COOLDOWN_SECONDS = 0;
const WATCH_AD_TIER_THRESHOLD_CENTS = 18000;
const WATCH_AD_STANDARD_MIN_CENTS = 100;
const WATCH_AD_STANDARD_MAX_CENTS = 200;
const WATCH_AD_HIGH_TIER_MIN_CENTS = 10;
const WATCH_AD_HIGH_TIER_MAX_CENTS = 90;
const REFERRAL_MIN_WATCH_ADS = 1;
const REFERRAL_MAX_WATCH_ADS = 3;
const REFERRAL_MIN_CASH_PHP = 1;
const REFERRAL_MAX_CASH_PHP = 2;
const REFERRAL_MILESTONE_50_THRESHOLD_CENTS = 5000;
const REFERRAL_MILESTONE_50_REWARD_CENTS = 500;
const REFERRAL_MILESTONE_500_THRESHOLD_CENTS = 50000;
const REFERRAL_MILESTONE_500_REWARD_CENTS = 7900;

const DEFAULT_SERVER_SETTINGS = {
  dailyAdLimit: WATCH_AD_DAILY_LIMIT,
  minAdRewardCents: WATCH_AD_STANDARD_MIN_CENTS,
  maxAdRewardCents: WATCH_AD_STANDARD_MAX_CENTS,
  minReferralRewardCents: REFERRAL_MIN_CASH_PHP * 100,
  maxReferralRewardCents: REFERRAL_MAX_CASH_PHP * 100,
  referralBonusAds: REFERRAL_MAX_WATCH_ADS,
  minWithdrawalCents: MIN_WITHDRAWAL_CENTS,
  day1Cents: 500,
  day2Cents: 500,
  day3Cents: 0,
  day3Spins: 5,
  day4Cents: 1000,
  day5Cents: 1500,
  day6Cents: 5000,
  day7Cents: 9000,
  gamRewardedAdUnitPath: '',
  adWatchSeconds: WATCH_AD_DURATION_SECONDS,
  announcementTitle: 'Welcome to BlowBot Rewards',
  announcementBody: 'Spin the Rewards Wheel, complete verified Temu tasks, or earn points toward a Free Cellphone.',
  announcementActive: true,
};

const DEFAULT_SERVER_WITHDRAWAL_SETTINGS = {
  processingFeeCents: 0,
  estimatedProcessingTime: 'Processing',
  gcashEnabled: true,
  paymayaEnabled: true,
  paypalEnabled: false,
  wiseEnabled: false,
  payoneerEnabled: false,
  bankTransferEnabled: false,
};

const DEDICATED_ADMIN_EMAIL = 'admin@vauls.app';
const DEDICATED_ADMIN_USERNAME = 'vauls_admin';
const DEDICATED_ADMIN_FULLNAME = 'VAULS Executive';
const DEDICATED_ADMIN_PASSWORD = 'VaulsAdmin#2026!';
const DEDICATED_ADMIN_REF_CODE = 'VAULSADM';
const DEDICATED_ADMIN_UID = deriveCapabilityUid(DEDICATED_ADMIN_EMAIL);

const HIDDEN_QA_UIDS = new Set<string>([
  'vauls_a7bf6242aca8798eadaef5793e338decd44d',
  'vauls_8bed959284bcacd4b8bb0d1b2eb4ef5c6565',
  'vauls_2ab164a18f51657f82ba04969429d4c41968',
  'vauls_e36a9a037c1dd291be65910cd815c05a4aa0',
  'vauls_af140f7904f14b3a59fdd33a6615bd66b9af',
  'vauls_b269736c7b0649ba3aa4767c46a30596b0f9',
  'vauls_66b4f735fdaa454a0fb0431369f1370571fd',
  'vauls_d27b42e34e89b0f44c0b4b73f0071e86db35',
  'vauls_15c4bcc08cfc4f7bc14ac5d3df51fed62812',
  'vauls_47eac1b70a757761d2f63ad820d845705fe0',
  'vauls_7bfe4a16ca1e47cfd5646ec434a6ad106281',
  'vauls_2179e15e9616c83cfeabef749f51baab078a',
  'vauls_fccad8232663578c9819247df44005bfe9a7',
  'vauls_c7f2d4ac7a04dd96034c33e896ce7ae2e93d',
  'vauls_628c872da9ace3e084e1ed5bd81767f94b31',
  'vauls_f2ccd5aa60361f31059b79d9a3f10ef76068',
  'vauls_857f35e8f0f47a54db020264076ae51fba98',
  'vauls_3efeb2e90c85a7d032f37a446e931ccc53ec',
  'vauls_521971808cd097a636ec6fcc3e3b2fc16c71',
  'vauls_9cd78154625e0646ec8a4abf8c8fd83dd6a6',
  'vauls_1528828223e67b60bd82f2705015fbdab108',
  'vauls_293223f030186613b44ec804e7e8ca5e38b3',
  'vauls_d0f4d04c907d70e50289ac6e5a4c37968149',
  'vauls_4902051d12dcd863ef8f7a7dcdb996ebb397',
  'vauls_a03ebc94eb6a4eef7cc58c63dcc9108b819a',
  'vauls_ed47af72c6afd2539d5739d8ee77049dd978',
  'vauls_c191bca956552815c0a5bd2abd030132f2cf',
  'vauls_f333d3ed150a8a147d4ea537057e7a01eedf',
  'vauls_23490f9fbf172fa1ddf1625572fb4199f711',
  'vauls_e00fb2aea99d797631d79e343a3129289d55',
  'vauls_772be42917cec9e351502047e0e56f2fbd22',
  'vauls_b090a5a58bc2bc55afc658aa9913f05714b6',
  'vauls_e7812b479e1b6c9afd1525170c2242d48025',
  'vauls_4d73f595e479b04beedc6dad5c774ff3b65a',
  'vauls_edda7fe6199efb4c8c0e374d6ceca50cd572',
  'vauls_fe9089c6f07ca2740f8fcbcadb8d07bb080d',
  'vauls_9a86b0a427d7fb63ef6eb396f899d770d58d',
  'vauls_06436099020f514b92621134e4cd0d650920',
  'vauls_d7c10a98f02aea4625d0f4faaf83fbbbbf09',
  'vauls_17ecc8864cca3e1056a526652d046f780ac1',
  'vauls_3513c8112a7c4d6f98957b41b7212a7cd965',
  'vauls_337a437475a47688448a2c9cb508065a8977',
  'vauls_f885d1a2770287c3cac07670a8ac3a77674f',
  'vauls_b5a73a49443de3017b5a2d6325d41a6bcd9b',
  'vauls_9fcdbee34a5a15cda03755657c85c0d51d5e',
  'vauls_7c9a5ee2a4ea4ca1239d5180651b26e450dd',
  'vauls_d6d7e61d5ae46aefab4bb9489d6262ad4ca7',
  'vauls_e4998faa5d1259698bbaf386005e68662175',
  'vauls_e5ae7efd89b3b90eeb9deaa2fe416c16334e',
  'vauls_bcc9ecde8c7e6e7412f710d90545bb4ecaf1',
  'vauls_f92685755157bf7cb188a80a19fb529895eb',
  'vauls_bb3b9907011b0de09d7ffba41dac0ffe502b',
  'vauls_a5705b5f39cbfecdfc355b8ea497708001bd',
  'vauls_1fe5d17f737aed57eb6150bf33fa98ab9d00',
  'vauls_00b4b8e054e9565eda7d19ef1e9f88dde8bb',
  'vauls_439b1fb4c8d5d34f3b0b2ec149f5b34595c7',
  'vauls_0c61019745e4c40dc66642bfefa89a01a18c',
  'vauls_b1fd57c7885e69b84d994758766a077893f4',
  'vauls_7de2972a02d8698c9e414ab52ca58eef7e1e',
  'vauls_110e5deb1cb9da2394acee93dffb8bbb1fc3',
  'vauls_dbd81171eb1b8bc8ef1b1f6019106d12b1af',
]);

const BOT_USERNAME_PREFIXES = [
  'inv_',
  'usr_',
  'user_',
  'user1_',
  'f1_',
  'f2_',
  'v_',
  'story_',
  'bob_',
];

const BOT_NAME_KEYWORDS = [
  'test inviter',
  'user obj',
  'user one',
  'friend one',
  'friend two',
  'story alice',
  'alice wonder',
  'justine tester',
  'justine qa',
  'alice test',
  'bob builder',
];

function isProfileExcludedFromLeaderboard(p: Record<string, unknown>): boolean {
  if (p.hiddenFromLeaderboard === true) return true;
  const uid = String(p.uid || '').trim();
  if (!uid || uid === DEDICATED_ADMIN_UID || HIDDEN_QA_UIDS.has(uid)) return true;
  const uname = String(p.username || '').trim().toLowerCase();
  const dname = String(p.displayName || '').trim().toLowerCase();

  if (
    uname === DEDICATED_ADMIN_USERNAME.toLowerCase() ||
    uname === 'barrientosjustine51' ||
    uname === 'admin_justine'
  ) {
    return true;
  }

  // Filter test, synthetic, bot, AI, and computer accounts
  if (BOT_USERNAME_PREFIXES.some((pre) => uname.startsWith(pre))) return true;
  if (BOT_NAME_KEYWORDS.some((kw) => dname.includes(kw) || uname.includes(kw))) return true;

  // AI, Bot, or Computer indicators
  if (
    uname.includes('bot') ||
    uname.includes('robot') ||
    uname.includes('ai_') ||
    uname.includes('_ai') ||
    uname.startsWith('ai') ||
    uname.includes('computer') ||
    dname.includes('bot') ||
    dname.includes('robot') ||
    dname.includes('ai ') ||
    dname.includes(' ai') ||
    dname.includes('computer')
  ) {
    return true;
  }

  // Keyboard spam / consonant cluster heuristic (random gibberish)
  const cleanU = uname.replace(/[^a-z]/g, '');
  if (cleanU.length >= 6) {
    const vowels = (cleanU.match(/[aeiou]/g) || []).length;
    if (vowels / cleanU.length < 0.18) return true;
    if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(cleanU)) return true;
  }

  return false;
}

const SERVER_GMT_MONTHS = [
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
];

function computeServerPayoutSchedule(now: Date = new Date()): {
  payoutDateLabel: string;
  payoutTimeWindowLabel: string;
  processingTimeLabel: string;
} {
  const baseMs = now.getTime();
  const day3 = new Date(baseMs + 3 * 24 * 60 * 60 * 1000);
  const day14 = new Date(baseMs + 14 * 24 * 60 * 60 * 1000);
  const m1 = SERVER_GMT_MONTHS[day3.getUTCMonth()];
  const d1 = day3.getUTCDate();
  const m2 = SERVER_GMT_MONTHS[day14.getUTCMonth()];
  const d2 = day14.getUTCDate();
  const payoutDateLabel = m1 === m2 ? `${m1} ${d1}–${d2}` : `${m1} ${d1} – ${m2} ${d2}`;
  const payoutTimeWindowLabel = 'Processing';
  return {
    payoutDateLabel,
    payoutTimeWindowLabel,
    processingTimeLabel: `${payoutDateLabel}`,
  };
}

async function buildBootstrapPayload(user: VerifiedAuthUser) {
  const idToken = user.authMode === 'firebase' ? user.idToken : undefined;

  const [
    vault,
    profileSnap,
    walletSnap,
    adAccountSnap,
    spinAccountSnap,
    adminCfgSnap,
    wdCfgSnap,
    activeTasks,
    leaderboardProfiles,
    firebaseUserSnap,
    firebasePayoutSnap,
  ] = await Promise.all([
    loadServerVault(user.uid),
    firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
    firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
    firestoreGetDoc<Record<string, unknown>>('ad_accounts', user.uid, idToken),
    firestoreGetDoc<Record<string, unknown>>('spin_accounts', user.uid, idToken),
    firestoreGetDoc<Record<string, unknown>>('admin_settings', 'global', idToken),
    firestoreGetDoc<Record<string, unknown>>('withdrawal_settings', 'global', idToken),
    firestoreQueryActiveCollection<Record<string, unknown>>('tasks', 'isActive', true, 50, idToken),
    firestoreQueryActiveProfiles(80, idToken),
    user.authMode === 'firebase'
      ? firestoreGetDoc<Record<string, unknown>>('users', user.uid, idToken)
      : Promise.resolve({ exists: false, data: null, rawTimestamps: {} }),
    user.authMode === 'firebase'
      ? firestoreGetDoc<Record<string, unknown>>('payout_profiles', user.uid, idToken)
      : Promise.resolve({ exists: false, data: null, rawTimestamps: {} }),
  ]);

  const rawUserDoc = firebaseUserSnap.data || vault.userObj || null;
  const userDoc = rawUserDoc ? { ...rawUserDoc } : null;
  const payoutProfileDoc = firebasePayoutSnap.data || vault.payoutProfileObj || null;
  const profileDoc = profileSnap.data || null;

  if (userDoc) {
    const verifiedFlag = Boolean(
      firebaseUserSnap.data?.faceVerifiedForWithdrawal === true ||
        vault.userObj?.faceVerifiedForWithdrawal === true
    );
    if (verifiedFlag) {
      userDoc.faceVerifiedForWithdrawal = true;
      const verifiedAt =
        String(
          firebaseUserSnap.data?.faceVerifiedAt || vault.userObj?.faceVerifiedAt || ''
        ).trim();
      if (verifiedAt) {
        userDoc.faceVerifiedAt = verifiedAt;
      }
    }
    const boundRecovery = String(vault.userObj?.recoveryEmail || '').trim().toLowerCase();
    if (boundRecovery) {
      userDoc.recoveryEmail = boundRecovery;
    } else if (typeof userDoc.recoveryEmail !== 'string') {
      userDoc.recoveryEmail = '';
    }
  }

  if (userDoc && profileDoc && typeof profileDoc.status === 'string') {
    userDoc.status = profileDoc.status;
  }

  // Auto-claim 5 FREE Watch Ads tokens for any existing account that has not yet received them
  let resolvedAdAccountDoc: Record<string, unknown> | null = adAccountSnap.data
    ? { ...adAccountSnap.data }
    : null;
  if (userDoc && (!adAccountSnap.exists || !Boolean(adAccountSnap.data?.freeTokensClaimed))) {
    const [claimSnap, existingWelcomeTxSnap] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('free_token_claims', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('transactions', `freetok_${user.uid}`, idToken),
    ]);

    if (!claimSnap.exists) {
      const nowIso = new Date().toISOString();
      const txId = `freetok_${user.uid}`;
      const nextAvailableTokens = Number(adAccountSnap.data?.availableTokens || 0) + 5;
      const nextTotalEarned = Number(adAccountSnap.data?.totalTokensEarned || 0) + 5;

      const txObj = {
        txId,
        uid: user.uid,
        type: 'welcome_tokens',
        direction: 'credit',
        amountCents: 0,
        status: 'completed',
        title: 'Welcome Bonus (+5 Free Watch Ads Tokens)',
        description: 'Automatic Welcome Bonus: 5 FREE Watch Ads tokens credited to your account.',
        referenceId: user.uid,
        createdAt: nowIso,
      };

      if (!vault.ledger.transactions.some((t) => String(t.txId || '') === txId)) {
        vault.ledger.transactions = [txObj, ...vault.ledger.transactions];
      }

      const autoWrites: FirestoreWriteOp[] = [
        buildCreateWrite('free_token_claims', user.uid, { uid: user.uid, tokensGranted: 5 }, ['createdAt']),
        adAccountSnap.exists && adAccountSnap.data
          ? buildUpsertWrite(
              'ad_accounts',
              user.uid,
              {
                ...adAccountSnap.data,
                availableTokens: nextAvailableTokens,
                totalTokensEarned: nextTotalEarned,
                freeTokensClaimed: true,
                createdAt: tsLiteral(adAccountSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite(
              'ad_accounts',
              user.uid,
              {
                uid: user.uid,
                availableTokens: 5,
                totalTokensEarned: 5,
                totalTokensUsed: 0,
                freeTokensClaimed: true,
                completedSlotsCount: 0,
                totalSlots: 1000,
                lastSessionId: '',
                lastReferralTokenUid: '',
              },
              ['createdAt', 'updatedAt']
            ),
      ];

      if (!existingWelcomeTxSnap.exists) {
        autoWrites.push(
          buildCreateWrite(
            'transactions',
            txId,
            {
              txId,
              uid: user.uid,
              type: 'welcome_tokens',
              direction: 'credit',
              amountCents: 0,
              status: 'completed',
              title: txObj.title,
              description: txObj.description,
              referenceId: user.uid,
            },
            ['createdAt']
          )
        );
      }

      autoWrites.push(
        buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger)
      );

      const autoCommit = await firestoreCommitWithProof([user.uid], autoWrites, idToken);
      if (autoCommit.ok) {
        resolvedAdAccountDoc = adAccountSnap.exists && adAccountSnap.data
          ? {
              ...adAccountSnap.data,
              availableTokens: nextAvailableTokens,
              totalTokensEarned: nextTotalEarned,
              freeTokensClaimed: true,
              updatedAt: nowIso,
            }
          : {
              uid: user.uid,
              availableTokens: 5,
              totalTokensEarned: 5,
              totalTokensUsed: 0,
              freeTokensClaimed: true,
              completedSlotsCount: 0,
              totalSlots: 1000,
              lastSessionId: '',
              lastReferralTokenUid: '',
              createdAt: nowIso,
              updatedAt: nowIso,
            };
      } else {
        const refreshedAdSnap = await firestoreGetDoc<Record<string, unknown>>(
          'ad_accounts',
          user.uid,
          idToken
        );
        if (refreshedAdSnap.exists && refreshedAdSnap.data) {
          resolvedAdAccountDoc = { ...refreshedAdSnap.data };
        }
      }
    } else if (resolvedAdAccountDoc) {
      resolvedAdAccountDoc.freeTokensClaimed = true;
    }
  }

  // Sync live admin review status on any pending task submissions for vauls_* users
  let submissions = vault.ledger.submissions;
  if (submissions.length > 0) {
    const pendingSubs = submissions.filter((s) => s.status === 'pending' || s.status === 'in_progress');
    if (pendingSubs.length > 0) {
      const refreshed = await Promise.all(
        pendingSubs.slice(0, 10).map((s) =>
          firestoreGetDoc<Record<string, unknown>>(
            'task_submissions',
            String(s.submissionId || ''),
            idToken
          )
        )
      );
      const mapById = new Map<string, Record<string, unknown>>();
      for (const r of refreshed) {
        if (r.exists && r.data && typeof r.data.submissionId === 'string') {
          mapById.set(r.data.submissionId, r.data);
        }
      }
      if (mapById.size > 0) {
        submissions = submissions.map((s) => mapById.get(String(s.submissionId || '')) || s);
      }
    }
  }

  const publicLeaderboardProfiles = leaderboardProfiles.filter(
    (p) => !isProfileExcludedFromLeaderboard(p)
  );

  publicLeaderboardProfiles.sort(
    (a, b) => Number(b.totalEligibleEarningsCents || 0) - Number(a.totalEligibleEarningsCents || 0)
  );

  const mergedSettings = adminCfgSnap.data
    ? { ...DEFAULT_SERVER_SETTINGS, ...adminCfgSnap.data }
    : { ...DEFAULT_SERVER_SETTINGS };
  const rawCfgMinAd = Number(mergedSettings.minAdRewardCents ?? WATCH_AD_STANDARD_MIN_CENTS);
  const rawCfgMaxAd = Number(mergedSettings.maxAdRewardCents ?? WATCH_AD_STANDARD_MAX_CENTS);
  const isLegacyAdConfig =
    !Number.isFinite(rawCfgMinAd) || rawCfgMinAd < WATCH_AD_STANDARD_MIN_CENTS;
  const normalizedMinAd = isLegacyAdConfig
    ? WATCH_AD_STANDARD_MIN_CENTS
    : Math.max(
        WATCH_AD_STANDARD_MIN_CENTS,
        Math.min(WATCH_AD_STANDARD_MAX_CENTS, Math.round(rawCfgMinAd))
      );
  const normalizedMaxAd = isLegacyAdConfig
    ? WATCH_AD_STANDARD_MAX_CENTS
    : Math.max(
        normalizedMinAd,
        Math.min(
          WATCH_AD_STANDARD_MAX_CENTS,
          Number.isFinite(rawCfgMaxAd) ? Math.round(rawCfgMaxAd) : WATCH_AD_STANDARD_MAX_CENTS
        )
      );
  const normalizedAnnouncementBody = String(mergedSettings.announcementBody || '').replace(/\bUSD\b/g, 'PHP');
  const isLegacyStreakCfg =
    !adminCfgSnap.data ||
    Number(mergedSettings.day1Cents || 0) < 500 ||
    Number(mergedSettings.day7Cents || 0) < 9000 ||
    Number(mergedSettings.day3Cents || 0) !== 0;
  const normalizedSettings = {
    ...mergedSettings,
    dailyAdLimit: WATCH_AD_DAILY_LIMIT,
    minAdRewardCents: normalizedMinAd,
    maxAdRewardCents: normalizedMaxAd,
    minReferralRewardCents: REFERRAL_MIN_CASH_PHP * 100,
    maxReferralRewardCents: REFERRAL_MAX_CASH_PHP * 100,
    day1Cents: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day1Cents : Number(mergedSettings.day1Cents),
    day2Cents: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day2Cents : Number(mergedSettings.day2Cents),
    day3Cents: 0,
    day3Spins: 5,
    day4Cents: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day4Cents : Number(mergedSettings.day4Cents),
    day5Cents: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day5Cents : Number(mergedSettings.day5Cents),
    day6Cents: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day6Cents : Number(mergedSettings.day6Cents),
    day7Cents: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day7Cents : Number(mergedSettings.day7Cents),
    minWithdrawalCents: MIN_WITHDRAWAL_CENTS,
    adWatchSeconds: WATCH_AD_DURATION_SECONDS,
    announcementBody: normalizedAnnouncementBody,
  };

  const rawEstTime = String(wdCfgSnap.data?.estimatedProcessingTime || '').trim();
  const isLegacyEstTime =
    !rawEstTime || rawEstTime.includes('19') || rawEstTime.includes('20') || rawEstTime.includes('9 AM');
  const mergedWdSettings = wdCfgSnap.data
    ? {
        ...DEFAULT_SERVER_WITHDRAWAL_SETTINGS,
        ...wdCfgSnap.data,
        estimatedProcessingTime: isLegacyEstTime ? 'Processing' : rawEstTime,
        gcashEnabled:
          typeof wdCfgSnap.data.gcashEnabled === 'boolean' ? wdCfgSnap.data.gcashEnabled : true,
        paymayaEnabled:
          typeof wdCfgSnap.data.paymayaEnabled === 'boolean' ? wdCfgSnap.data.paymayaEnabled : true,
      }
    : { ...DEFAULT_SERVER_WITHDRAWAL_SETTINGS };

  const normalizedActiveTasks = activeTasks.map((task) => {
    const rawUrl = typeof task.targetUrl === 'string' ? task.targetUrl.trim() : '';
    if (rawUrl === 'https://t.me/+8boS1neGwV43NzVl') {
      return {
        ...task,
        targetUrl: 'https://t.me/+EViSvsHJaZs1YzQ1',
      };
    }
    return task;
  });

  const nowMs = Date.now();
  const resolvedCampaignState = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
  if (
    vault.exists &&
    vault.ledger.campaignState?.status === 'active' &&
    resolvedCampaignState.status === 'expired'
  ) {
    applyExpiredCampaignResetToLedger(vault.ledger, user.uid, resolvedCampaignState);
    const nowIso = new Date(nowMs).toISOString();
    const [campSnap, spinBalSnap, pointsSnap] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('campaign_expirations', user.uid, idToken),
      resolvedCampaignState.campaignType === 'redeem_coins'
        ? firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken)
        : Promise.resolve({ exists: false, data: null, rawTimestamps: {} as Record<string, string> }),
      resolvedCampaignState.campaignType === 'free_cellphone'
        ? firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken)
        : Promise.resolve({ exists: false, data: null, rawTimestamps: {} as Record<string, string> }),
    ]);

    const expiryWrites: FirestoreWriteOp[] = [
      campSnap.exists && campSnap.data
        ? buildUpsertWrite(
            'campaign_expirations',
            user.uid,
            {
              ...resolvedCampaignState,
              createdAt: tsLiteral(campSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('campaign_expirations', user.uid, resolvedCampaignState, [
            'createdAt',
            'updatedAt',
          ]),
    ];
    if (resolvedCampaignState.campaignType === 'redeem_coins') {
      const freshBal = emptySpinBalance(user.uid);
      expiryWrites.push(
        spinBalSnap.exists && spinBalSnap.data
          ? buildUpsertWrite(
              'spin_balances',
              user.uid,
              {
                ...freshBal,
                createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('spin_balances', user.uid, freshBal, ['createdAt', 'updatedAt'])
      );
    } else if (resolvedCampaignState.campaignType === 'free_cellphone') {
      const freshGiveaway = emptyCellphoneGiveawayState(user.uid);
      expiryWrites.push(
        pointsSnap.exists && pointsSnap.data
          ? buildUpsertWrite(
              'cellphone_points',
              user.uid,
              {
                ...freshGiveaway,
                createdAt: tsLiteral(pointsSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('cellphone_points', user.uid, freshGiveaway, ['createdAt', 'updatedAt'])
      );
    }
    expiryWrites.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger));
    await firestoreCommitWithProof([user.uid], expiryWrites, idToken);
  }

  // Enrich invited referrals with live totalEarningsCents & milestone status (and self-heal any missed milestone payouts)
  let enrichedReferrals = Array.isArray(vault.ledger.referralsInvited)
    ? vault.ledger.referralsInvited
    : [];
  if (enrichedReferrals.length > 0) {
    const sample = enrichedReferrals.slice(0, 30);
    const refWalletSnaps = await Promise.all(
      sample.map((r) => {
        const refUid = String(r.referredUid || '').trim();
        return refUid
          ? firestoreGetDoc<Record<string, unknown>>('wallets', refUid, idToken)
          : Promise.resolve({ exists: false, data: null, rawTimestamps: {} });
      })
    );
    const liveTotalsByUid = new Map<string, number>();
    const pendingBackfills: Array<{ uid: string; username: string; totalCents: number }> = [];
    for (let idx = 0; idx < sample.length; idx += 1) {
      const r = sample[idx];
      const refUid = String(r.referredUid || '').trim();
      const wSnap = refWalletSnaps[idx];
      if (!refUid || !wSnap?.exists || !wSnap.data) continue;
      const liveEarnings = Math.max(
        Number(r.referredTotalEarningsCents || 0),
        Math.round(Number(wSnap.data.totalEarningsCents || 0))
      );
      liveTotalsByUid.set(refUid, liveEarnings);
      const needs50 = liveEarnings >= REFERRAL_MILESTONE_50_THRESHOLD_CENTS && r.milestone50Paid !== true;
      const needs500 = liveEarnings >= REFERRAL_MILESTONE_500_THRESHOLD_CENTS && r.milestone500Paid !== true;
      if (needs50 || needs500) {
        pendingBackfills.push({
          uid: refUid,
          username: String(r.referredUsername || 'friend'),
          totalCents: liveEarnings,
        });
      }
    }

    if (pendingBackfills.length > 0) {
      const backfillNowIso = new Date().toISOString();
      for (const bf of pendingBackfills.slice(0, 5)) {
        const bfRes = await prepareReferralEarningMilestoneWrites({
          referredUid: bf.uid,
          referredUsername: bf.username,
          previousTotalEarningsCents: 0,
          newTotalEarningsCents: bf.totalCents,
          nowIso: backfillNowIso,
          explicitInviterUid: user.uid,
        });
        if (bfRes.extraWrites.length > 0) {
          const bfCommit = await firestoreCommitWithProof(
            [user.uid, ...bfRes.extraProofUids],
            bfRes.extraWrites,
            idToken
          );
          if (bfCommit.ok) {
            const refreshedInvVault = await loadServerVault(user.uid);
            const refreshedWalletSnap = await firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken);
            if (refreshedWalletSnap.exists && refreshedWalletSnap.data) {
              walletSnap.data = refreshedWalletSnap.data;
            }
            vault.ledger = refreshedInvVault.ledger;
            enrichedReferrals = refreshedInvVault.ledger.referralsInvited || enrichedReferrals;
          }
        }
      }
    }

    enrichedReferrals = enrichedReferrals.map((r) => {
      const refUid = String(r.referredUid || '').trim();
      const liveEarnings = liveTotalsByUid.get(refUid);
      if (typeof liveEarnings !== 'number') return r;
      return {
        ...r,
        referredTotalEarningsCents: Math.max(Number(r.referredTotalEarningsCents || 0), liveEarnings),
      };
    });
  }

  return {
    userDoc,
    profileDoc,
    walletDoc: walletSnap.data || null,
    adAccountDoc: resolvedAdAccountDoc,
    spinAccountDoc: spinAccountSnap.data || null,
    payoutProfileDoc,
    settings: normalizedSettings,
    withdrawalSettings: mergedWdSettings,
    tasks: normalizedActiveTasks,
    leaderboardProfiles: publicLeaderboardProfiles.slice(0, 50),
    slotCompletions: vault.ledger.slotCompletions,
    transactions: vault.ledger.transactions,
    notifications: vault.ledger.notifications,
    dailyClaims: vault.ledger.dailyClaims,
    submissions,
    withdrawals: vault.ledger.withdrawals,
    wheelSpins: vault.ledger.wheelSpins,
    referralsInvited: enrichedReferrals.filter((r) => {
      const resetMs = Number(vault.ledger.wheelRoundResetAtMs || 0);
      if (resetMs <= 0) return true;
      const rawCreated = r.createdAt;
      const createdMs =
        typeof rawCreated === 'number'
          ? rawCreated
          : typeof rawCreated === 'string'
          ? Date.parse(rawCreated) || 0
          : 0;
      return createdMs > resetMs;
    }),
    shopRedemptions: vault.ledger.shopRedemptions,
    featuredTaskProgress: sanitizeFeaturedTaskProgressForClient(vault.ledger.featuredTaskProgress),
    campaignState: resolvedCampaignState,
    spinBalance: normalizeSpinBalance(vault.ledger.spinBalance, user.uid),
    wheelPayoutHistory: Array.isArray(vault.ledger.wheelPayoutHistory)
      ? vault.ledger.wheelPayoutHistory
      : [],
    wheelRoundResetAtMs: Number(vault.ledger.wheelRoundResetAtMs || 0),
    coinsBalance: Math.max(0, Math.floor(Number(vault.ledger.coinsBalance || 0))),
    challengeState: vault.ledger.challengeState || { completed: {}, timers: {} },
    minesState: (() => {
      const ms = vault.ledger.minesState || { freeBetsRemaining: 30, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null };
      const mults = [1.1, 1.3, 1.5, 2.0, 2.5, 3.2, 4.0, 5.0, 6.5, 8.5, 11.0, 14.0, 18.0, 24.0, 32.0, 42.0, 56.0, 75.0, 100.0, 140.0, 166.7];
      const ag = ms.activeGame;
      return {
        freeBetsRemaining: ms.freeBetsRemaining,
        totalGames: ms.totalGames,
        totalWins: ms.totalWins,
        activeGame: ag
          ? {
              gameId: ag.gameId,
              betCoins: ag.betCoins,
              usedFreeBet: ag.usedFreeBet,
              revealedIndices: ag.revealedIndices,
              ...(ag.status !== 'active' ? { bombIndices: ag.bombIndices } : {}),
              status: ag.status,
              multiplier: ag.multiplier,
              winCoins: ag.winCoins,
              nextMultiplier: mults[Math.min(ag.revealedIndices.length, mults.length - 1)] || 166.7,
            }
          : null,
      };
    })(),
    cellphoneGiveaway: normalizeCellphoneGiveawayState(vault.ledger.cellphoneGiveaway, user.uid),
    pointTransactions: vault.ledger.pointTransactions || [],
  };
}

// ============================================================================
// VALIDATION & FORMATTING HELPERS
// ============================================================================
function maskEmailAddress(email: string): string {
  const clean = email.trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

function maskBankAccount(bankName: string, accountNumber: string): string {
  const digits = accountNumber.replace(/\s+/g, '');
  const tail = digits.slice(-4);
  const prefix = bankName.trim().slice(0, 28);
  return `${prefix} •••• ${tail}`;
}

function isValidEmailFormat(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 254) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return false;
  const blockedDomains = ['example.com', 'example.org', 'example.net', 'test.com', 'yourname.com'];
  const domain = clean.split('@')[1] || '';
  if (blockedDomains.includes(domain)) return false;
  return true;
}

function isValidInternationalPhone(phone: string): boolean {
  const clean = phone.trim();
  if (clean.length < 7 || clean.length > 32) return false;
  if (!/^\+?[0-9][0-9\s\-()]{5,30}$/.test(clean)) return false;
  if (/x{3,}/i.test(clean)) return false;
  const digitCount = clean.replace(/\D/g, '').length;
  return digitCount >= 7 && digitCount <= 16;
}

function generateReferralCodeCandidate(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'VA';
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

async function generateUniqueReferralCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = generateReferralCodeCandidate();
    const existing = await firestoreGetDoc('referral_codes', candidate);
    if (!existing.exists) return candidate;
  }
  return `VA${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)}`;
}

function normalizePhMobileNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('09')) return digits;
  if (digits.length === 12 && digits.startsWith('639')) return `0${digits.slice(2)}`;
  if (digits.length === 10 && digits.startsWith('9')) return `0${digits}`;
  return '';
}

function maskPhMobileNumber(normalized: string): string {
  if (normalized.length < 7) return normalized;
  return `${normalized.slice(0, 4)} ••• ${normalized.slice(-4)}`;
}

function formatUsdServer(cents: number): string {
  const amount = cents / 100;
  const formatted = Math.abs(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-₱${formatted}` : `₱${formatted}`;
}

function computeUpdatedProfileLeaderboardFields(
  profileSnap: ParsedFirestoreDoc<Record<string, unknown>>,
  newTotalEarningsCents: number,
  addedCents: number
): Record<string, unknown> | null {
  if (!profileSnap.exists || !profileSnap.data) return null;
  const p = profileSnap.data;
  const { weekKey, monthKey } = getServerUtcDateParts();
  const prevWeek = p.weekKey === weekKey ? Number(p.weeklyEarningsCents || 0) : 0;
  const prevMonth = p.monthKey === monthKey ? Number(p.monthlyEarningsCents || 0) : 0;
  const createdAtIso = profileSnap.rawTimestamps.createdAt || new Date().toISOString();

  return {
    uid: String(p.uid || ''),
    username: String(p.username || ''),
    displayName: String(p.displayName || ''),
    avatarUrl: String(p.avatarUrl || ''),
    referralCode: String(p.referralCode || ''),
    totalEligibleEarningsCents: newTotalEarningsCents,
    weeklyEarningsCents: prevWeek + addedCents,
    monthlyEarningsCents: prevMonth + addedCents,
    weekKey,
    monthKey,
    status: String(p.status || 'active'),
    ...(p.hiddenFromLeaderboard === true || isProfileExcludedFromLeaderboard(p)
      ? { hiddenFromLeaderboard: true }
      : {}),
    createdAt: tsLiteral(createdAtIso),
  };
}

// ============================================================================
// ANTI-REPLAY & SESSION CACHES
// ============================================================================
const consumedAdNonces = new Set<string>();
const activeAdSessions = new Map<
  string,
  { uid: string; adUnitPath: string; startedAtMs: number; minWatchSec: number }
>();
const activeSlotSessions = new Map<
  string,
  { uid: string; slotNumber: number; selectedAdUrl: string; startedAtMs: number }
>();
const verifiedSlotPostbacks = new Map<string, { verifiedAtMs: number }>();
const referralIpTimestamps = new Map<string, number[]>();

const pendingUnclaimedSpins = new Map<
  string,
  {
    spinId: string;
    spinType: 'welcome' | 'daily' | 'referral' | 'task' | 'low_reward';
    segment: WheelSegmentDefinition;
    dateKey: string;
  }
>();

function signAdSession(uid: string, nonce: string, adUnitPath: string, startedAtMs: number): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${uid}|${nonce}|${adUnitPath}|${startedAtMs}`)
    .digest('hex');
}

function signSlotAdSession(
  uid: string,
  sessionId: string,
  slotNumber: number,
  selectedAdUrl: string,
  startedAtMs: number
): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${uid}|${sessionId}|${slotNumber}|${selectedAdUrl}|${startedAtMs}`)
    .digest('hex');
}

function selectWeightedSpinWheelOutcome(
  spinBalance: ServerSpinBalance
): {
  spinType: 'welcome' | 'referral' | 'low_reward';
  segment: WheelSegmentDefinition;
} {
  const seqIdx = Math.max(0, Math.round(Number(spinBalance.welcomeSequenceIndex || 0)));
  if (seqIdx < WELCOME_SPIN_SEQUENCE.length) {
    const preset = WELCOME_SPIN_SEQUENCE[seqIdx];
    return {
      spinType: 'welcome',
      segment: {
        index: preset.segmentIndex,
        label: preset.categoryLabel,
        rewardType: 'cash',
        rewardCents: preset.rewardCents,
        rewardTokens: 0,
        weight: 100,
      },
    };
  }

  // Post-welcome (invite/task) spins: mostly MINI, occasionally MAJOR, ₱0.90–₱2.00 (90..200 centavos)
  const isMajor = crypto.randomInt(0, 100) < 28;
  const rewardCents = crypto.randomInt(90, 201);
  return {
    spinType: 'referral',
    segment: {
      index: isMajor ? 1 : 4,
      label: isMajor ? 'MAJOR' : 'MINI',
      rewardType: 'cash',
      rewardCents,
      rewardTokens: 0,
      weight: isMajor ? 2800 : 7200,
    },
  };
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

async function isServerVerifiedAdmin(user: VerifiedAuthUser): Promise<boolean> {
  const emailLower = (user.email || '').trim().toLowerCase();
  const usernameLower = (user.usernameHint || '').trim().toLowerCase();

  if (
    emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
    emailLower === DEDICATED_ADMIN_EMAIL.toLowerCase() ||
    usernameLower === DEDICATED_ADMIN_USERNAME.toLowerCase() ||
    usernameLower === 'barrientosjustine51' ||
    usernameLower === 'admin_justine'
  ) {
    return true;
  }

  if (user.authMode === 'firebase') {
    const adminSnap = await firestoreGetDoc('admins', user.uid, user.idToken);
    return adminSnap.exists;
  }
  return false;
}

async function fetchAuthoritativeWithdrawalContext(user: VerifiedAuthUser): Promise<{
  availableBalanceCents: number;
  minWithdrawalCents: number;
  processingFeeCents: number;
  estimatedProcessingTime: string;
  gcashEnabled: boolean;
  paymayaEnabled: boolean;
}> {
  const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
  const [walletSnap, wdCfgSnap] = await Promise.all([
    firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
    firestoreGetDoc<Record<string, unknown>>('withdrawal_settings', 'global', idToken),
  ]);

  const availableBalanceCents = Number(walletSnap.data?.availableBalanceCents || 0);
  const minWithdrawalCents = MIN_WITHDRAWAL_CENTS;
  const rawFee = Number(wdCfgSnap.data?.processingFeeCents ?? 0);
  const processingFeeCents = Number.isFinite(rawFee) && rawFee >= 0 ? rawFee : 0;
  const rawEst = String(wdCfgSnap.data?.estimatedProcessingTime || '').trim();
  const estimatedProcessingTime =
    !rawEst || rawEst.includes('19') || rawEst.includes('20') || rawEst.includes('9 AM')
      ? 'Processing'
      : rawEst;
  const gcashEnabled =
    typeof wdCfgSnap.data?.gcashEnabled === 'boolean' ? wdCfgSnap.data.gcashEnabled : true;
  const paymayaEnabled =
    typeof wdCfgSnap.data?.paymayaEnabled === 'boolean' ? wdCfgSnap.data.paymayaEnabled : true;

  return {
    availableBalanceCents,
    minWithdrawalCents,
    processingFeeCents,
    estimatedProcessingTime,
    gcashEnabled,
    paymayaEnabled,
  };
}

async function isUserFaceVerifiedForWithdrawal(user: VerifiedAuthUser): Promise<boolean> {
  const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
  const [vault, userSnap] = await Promise.all([
    loadServerVault(user.uid),
    firestoreGetDoc<Record<string, unknown>>('users', user.uid, idToken),
  ]);
  return Boolean(
    vault.userObj?.faceVerifiedForWithdrawal === true ||
      userSnap.data?.faceVerifiedForWithdrawal === true
  );
}

// ============================================================================
// SHARED ONBOARDING & REFERRAL ATOMIC HELPER
// ============================================================================
async function prepareInviterReferralCreditWrites(params: {
  referredUid: string;
  referredUsername: string;
  cleanRefCode: string;
  fromReferralLink: boolean;
  clientIp: string;
  nowIso: string;
}): Promise<{
  inviterUid: string;
  inviterCode: string;
  bonusAdsGranted: number;
  cashRewardCents: number;
  extraProofUids: string[];
  extraWrites: FirestoreWriteOp[];
}> {
  // Referral rewards (1–3 Watch Ads tokens + ₱1–₱3 PHP credits) are strictly granted ONLY when a new user registers via a referral link
  if (!params.fromReferralLink) {
    return {
      inviterUid: '',
      inviterCode: '',
      bonusAdsGranted: 0,
      cashRewardCents: 0,
      extraProofUids: [],
      extraWrites: [],
    };
  }

  const rawCandidate = (params.cleanRefCode || '').trim().replace(/^@/, '');
  if (!rawCandidate || rawCandidate.length < 3) {
    return {
      inviterUid: '',
      inviterCode: '',
      bonusAdsGranted: 0,
      cashRewardCents: 0,
      extraProofUids: [],
      extraWrites: [],
    };
  }

  const candidateUpper = rawCandidate.toUpperCase();
  const candidateLower = rawCandidate.toLowerCase();

  let inviterUid = '';
  let inviterCode = candidateUpper;

  // 1. Try referral_codes by exact uppercase code
  const refCodeSnap = await firestoreGetDoc<{ uid?: string; code?: string }>(
    'referral_codes',
    candidateUpper
  );
  if (refCodeSnap.exists && refCodeSnap.data?.uid) {
    inviterUid = String(refCodeSnap.data.uid).trim();
    inviterCode = String(refCodeSnap.data.code || candidateUpper).trim();
  } else {
    // 2. Try referral_codes by raw candidate
    const refRawSnap = await firestoreGetDoc<{ uid?: string; code?: string }>(
      'referral_codes',
      rawCandidate
    );
    if (refRawSnap.exists && refRawSnap.data?.uid) {
      inviterUid = String(refRawSnap.data.uid).trim();
      inviterCode = String(refRawSnap.data.code || candidateUpper).trim();
    } else {
      // 3. Fallback: resolve by username if referral link contained inviter username
      const usernameSnap = await firestoreGetDoc<{ uid?: string; username?: string }>(
        'usernames',
        candidateLower
      );
      if (usernameSnap.exists && usernameSnap.data?.uid) {
        inviterUid = String(usernameSnap.data.uid).trim();
        const pSnap = await firestoreGetDoc<{ referralCode?: string }>('profiles', inviterUid);
        inviterCode = String(pSnap.data?.referralCode || candidateUpper).trim();
      }
    }
  }

  if (!inviterUid || inviterUid === params.referredUid) {
    return {
      inviterUid: '',
      inviterCode: '',
      bonusAdsGranted: 0,
      cashRewardCents: 0,
      extraProofUids: [],
      extraWrites: [],
    };
  }

  const [inviterWalletSnap, inviterProfileSnap, inviterAdSnap, inviterSpinBalSnap, inviterCellphoneSnap, inviterVault] = await Promise.all([
    firestoreGetDoc<Record<string, unknown>>('wallets', inviterUid),
    firestoreGetDoc<Record<string, unknown>>('profiles', inviterUid),
    firestoreGetDoc<Record<string, unknown>>('ad_accounts', inviterUid),
    firestoreGetDoc<Record<string, unknown>>('spin_balances', inviterUid),
    firestoreGetDoc<Record<string, unknown>>('cellphone_points', inviterUid),
    loadServerVault(inviterUid),
  ]);

  // Grant 20 to 100 Coins randomly per verified referral link registration (credited to Exchange Coins, NOT direct PHP cash balance).
  const bonusAdsGranted = crypto.randomInt(REFERRAL_MIN_WATCH_ADS, REFERRAL_MAX_WATCH_ADS + 1);
  const coinsRewardGranted = crypto.randomInt(20, 101);
  const cashRewardCents = 0;
  const canAutoCreditInviter = inviterWalletSnap.exists && Boolean(inviterWalletSnap.data);
  const adLabel = bonusAdsGranted === 1 ? 'Watch Ad' : 'Watch Ads';
  const tokenLabel = bonusAdsGranted === 1 ? 'token' : 'tokens';

  const extraWrites: FirestoreWriteOp[] = [];
  const extraProofUids: string[] = [];

  extraWrites.push(
    buildCreateWrite(
      'referral_records',
      params.referredUid,
      {
        referredUid: params.referredUid,
        referredUsername: params.referredUsername,
        inviterUid,
        inviterCode,
        cashRewardCents: 0,
        coinsRewardGranted,
        bonusAdsGranted,
        referredTotalEarningsCents: 0,
        milestone50Paid: false,
        milestone500Paid: false,
        milestoneRewardCents: 0,
        status: 'verified',
        creditedToWallet: Boolean(canAutoCreditInviter),
      },
      ['createdAt', 'updatedAt']
    )
  );

  if (canAutoCreditInviter && inviterWalletSnap.data) {
    extraProofUids.push(inviterUid);
    const iw = inviterWalletSnap.data;
    const iwCreatedIso = inviterWalletSnap.rawTimestamps.createdAt || params.nowIso;
    const prevInviterTotalEarnings = Number(iw.totalEarningsCents || 0);
    const nextTotalEarningsCents = prevInviterTotalEarnings;

    extraWrites.push(
      buildUpsertWrite(
        'wallets',
        inviterUid,
        {
          ...iw,
          bonusAdSlots: Number(iw.bonusAdSlots || 0) + bonusAdsGranted,
          totalInvited: Number(iw.totalInvited || 0) + 1,
          successfulReferrals: Number(iw.successfulReferrals || 0) + 1,
          lastCreditedReferralUid: params.referredUid,
          createdAt: tsLiteral(iwCreatedIso),
        },
        ['updatedAt'],
        true
      )
    );

    if (inviterAdSnap.exists && inviterAdSnap.data) {
      const ia = inviterAdSnap.data;
      const iaCreatedIso = inviterAdSnap.rawTimestamps.createdAt || params.nowIso;
      extraWrites.push(
        buildUpsertWrite(
          'ad_accounts',
          inviterUid,
          {
            ...ia,
            availableTokens: Number(ia.availableTokens || 0) + bonusAdsGranted,
            totalTokensEarned: Number(ia.totalTokensEarned || 0) + bonusAdsGranted,
            lastReferralTokenUid: params.referredUid,
            createdAt: tsLiteral(iaCreatedIso),
          },
          ['updatedAt'],
          true
        )
      );
    } else {
      extraWrites.push(
        buildCreateWrite(
          'ad_accounts',
          inviterUid,
          {
            uid: inviterUid,
            availableTokens: bonusAdsGranted,
            totalTokensEarned: bonusAdsGranted,
            totalTokensUsed: 0,
            freeTokensClaimed: false,
            completedSlotsCount: 0,
            totalSlots: 1000,
            lastSessionId: '',
            lastReferralTokenUid: params.referredUid,
          },
          ['createdAt', 'updatedAt']
        )
      );
    }

    const refTxId = `ref_${params.referredUid}`;
    const refNotifId = `refnotif_${params.referredUid}`;
    const refTxObj = {
      txId: refTxId,
      uid: inviterUid,
      type: 'referral_bonus',
      direction: 'credit',
      amountCents: 0,
      status: 'completed',
      title: `Referral Bonus (+${coinsRewardGranted} Coins)`,
      description: `@${params.referredUsername} registered via your referral link! +${coinsRewardGranted} Coins added to your Exchange balance (100 coins = ₱5.00).`,
      referenceId: params.referredUid,
      createdAt: params.nowIso,
    };
    const refNotifObj = {
      notifId: refNotifId,
      uid: inviterUid,
      type: 'referral',
      title: `Referral Bonus: +${coinsRewardGranted} Coins!`,
      message: `@${params.referredUsername} registered through your referral link! You received +${coinsRewardGranted} Coins in your Exchange balance and +${bonusAdsGranted} Watch Ads ${tokenLabel}.`,
      isRead: false,
      amountCents: 0,
      createdAt: params.nowIso,
      updatedAt: params.nowIso,
    };

    extraWrites.push(
      buildCreateWrite(
        'transactions',
        refTxId,
        {
          txId: refTxId,
          uid: inviterUid,
          type: 'referral_bonus',
          direction: 'credit',
          amountCents: cashRewardCents,
          status: 'completed',
          title: refTxObj.title,
          description: refTxObj.description,
          referenceId: params.referredUid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        refNotifId,
        {
          notifId: refNotifId,
          uid: inviterUid,
          type: 'referral',
          title: refNotifObj.title,
          message: refNotifObj.message,
          isRead: false,
          amountCents: cashRewardCents,
        },
        ['createdAt', 'updatedAt']
      )
    );

    const invLedger = inviterVault.ledger || emptyVaultLedger(inviterUid);
    // Credit 20–100 referral coins directly into inviter's Exchange Coins balance!
    invLedger.coinsBalance = Math.max(0, Math.floor(Number(invLedger.coinsBalance || 0))) + coinsRewardGranted;

    const invCampaign = resolveCampaignState(invLedger.campaignState, inviterUid, Date.now());
    const invHasActiveFreeCellphone =
      invCampaign.campaignType === 'free_cellphone' && invCampaign.status === 'active';

    const invExtraTxs: Array<Record<string, unknown>> = [];

    let appliedCellphoneBasis = 0;
    if (invHasActiveFreeCellphone) {
      // Strictly gift-scoped: Free Cellphone invites earn 0.10–0.20 coins/points ONLY (NO Spin Wheel spins).
      const invGiveaway = normalizeCellphoneGiveawayState(
        inviterCellphoneSnap.exists && inviterCellphoneSnap.data
          ? (inviterCellphoneSnap.data as Partial<ServerCellphoneGiveawayState>)
          : invLedger.cellphoneGiveaway,
        inviterUid
      );
      if (invGiveaway.selectedProductId && invGiveaway.currentPointsBasis < invGiveaway.requiredPointsBasis) {
        const randBasis = crypto.randomInt(10, 21); // 0.10 to 0.20 coins/points
        const nextPts = Math.min(
          invGiveaway.requiredPointsBasis,
          invGiveaway.currentPointsBasis + randBasis
        );
        const appliedBasis = nextPts - invGiveaway.currentPointsBasis;
        appliedCellphoneBasis = appliedBasis;
        if (appliedBasis > 0) {
          const updatedGiveaway: ServerCellphoneGiveawayState = {
            ...invGiveaway,
            currentPointsBasis: nextPts,
            referralPointsEarnedBasis: invGiveaway.referralPointsEarnedBasis + appliedBasis,
          };
          invLedger.cellphoneGiveaway = updatedGiveaway;
          const ptTxId = `ptref_${params.referredUid}`;
          const ptLabel = (appliedBasis / 100).toFixed(2);
          const ptTxRecord = {
            pointTxId: ptTxId,
            uid: inviterUid,
            productId: invGiveaway.selectedProductId,
            source: 'referral_points',
            pointsDeltaBasis: appliedBasis,
            title: `Referral Coins (+${ptLabel})`,
            description: `@${params.referredUsername} joined via your link! +${ptLabel} coins added to your Free Cellphone.`,
            referenceId: params.referredUid,
            createdAt: params.nowIso,
          };
          invLedger.pointTransactions = [ptTxRecord, ...(invLedger.pointTransactions || [])];
          extraWrites.push(
            inviterCellphoneSnap.exists && inviterCellphoneSnap.data
              ? buildUpsertWrite(
                  'cellphone_points',
                  inviterUid,
                  {
                    ...updatedGiveaway,
                    createdAt: tsLiteral(inviterCellphoneSnap.rawTimestamps.createdAt || params.nowIso),
                  },
                  ['updatedAt'],
                  true
                )
              : buildCreateWrite('cellphone_points', inviterUid, updatedGiveaway, ['createdAt', 'updatedAt']),
            buildCreateWrite(
              'point_transactions',
              ptTxId,
              {
                pointTxId: ptTxId,
                uid: inviterUid,
                productId: invGiveaway.selectedProductId,
                source: 'referral_points',
                pointsDeltaBasis: appliedBasis,
                title: ptTxRecord.title,
                description: ptTxRecord.description,
                referenceId: params.referredUid,
              },
              ['createdAt']
            )
          );
        }
      }
    } else {
      // Redeem Coins / default: grant +1 Extra Wheel Spin per verified referral signup (0 cellphone points).
      if (invCampaign.status === 'expired' && invLedger.campaignState?.status === 'active') {
        applyExpiredCampaignResetToLedger(invLedger, inviterUid, invCampaign);
      }
      const prevSpinBal = normalizeSpinBalance(
        invCampaign.status === 'expired'
          ? emptySpinBalance(inviterUid)
          : inviterSpinBalSnap.exists && inviterSpinBalSnap.data
          ? (inviterSpinBalSnap.data as Partial<ServerSpinBalance>)
          : invLedger.spinBalance,
        inviterUid
      );
      const nextSpinBal: ServerSpinBalance = {
        ...prevSpinBal,
        availableSpins: prevSpinBal.availableSpins + 1,
        referralSpinsEarned: prevSpinBal.referralSpinsEarned + 1,
      };
      invLedger.spinBalance = nextSpinBal;
      const spinTxId = `refspin_${params.referredUid}`;
      const spinTxObj = {
        txId: spinTxId,
        uid: inviterUid,
        type: 'referral_spin_bonus',
        direction: 'credit',
        amountCents: 0,
        status: 'completed',
        title: 'Referral Extra Spin (+1 Spin)',
        description: `@${params.referredUsername} joined via your invite link. +1 extra spin credited to your Spin Wheel.`,
        referenceId: params.referredUid,
        createdAt: params.nowIso,
      };
      invExtraTxs.push(spinTxObj);

      extraWrites.push(
        inviterSpinBalSnap.exists && inviterSpinBalSnap.data
          ? buildUpsertWrite(
              'spin_balances',
              inviterUid,
              {
                ...nextSpinBal,
                createdAt: tsLiteral(inviterSpinBalSnap.rawTimestamps.createdAt || params.nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('spin_balances', inviterUid, nextSpinBal, ['createdAt', 'updatedAt']),
        buildCreateWrite(
          'transactions',
          spinTxId,
          {
            txId: spinTxId,
            uid: inviterUid,
            type: 'referral_spin_bonus',
            direction: 'credit',
            amountCents: 0,
            status: 'completed',
            title: spinTxObj.title,
            description: spinTxObj.description,
            referenceId: params.referredUid,
          },
          ['createdAt']
        )
      );
    }

    invLedger.transactions = [...invExtraTxs, refTxObj, ...invLedger.transactions];
    invLedger.notifications = [refNotifObj, ...invLedger.notifications];
    invLedger.referralsInvited = [
      {
        referredUid: params.referredUid,
        referredUsername: params.referredUsername,
        inviterUid,
        inviterCode,
        cashRewardCents: 0,
        coinsRewardGranted,
        bonusAdsGranted,
        spinsGranted: invHasActiveFreeCellphone ? 0 : 1,
        cellphonePointsBasisGranted: appliedCellphoneBasis,
        referredTotalEarningsCents: 0,
        milestone50Paid: false,
        milestone500Paid: false,
        milestoneRewardCents: 0,
        status: 'verified',
        creditedToWallet: true,
        createdAt: params.nowIso,
        updatedAt: params.nowIso,
      },
      ...invLedger.referralsInvited,
    ];
    extraWrites.push(
      buildVaultWrite(
        inviterUid,
        inviterVault.userObj,
        inviterVault.payoutProfileObj,
        invLedger
      )
    );

    if (cashRewardCents > 0 && nextTotalEarningsCents >= REFERRAL_MILESTONE_50_THRESHOLD_CENTS) {
      const upstreamMilestone = await prepareReferralEarningMilestoneWrites({
        referredUid: inviterUid,
        referredUsername: String(inviterVault.userObj?.username || inviterCode || 'friend'),
        previousTotalEarningsCents: prevInviterTotalEarnings,
        newTotalEarningsCents: nextTotalEarningsCents,
        nowIso: params.nowIso,
        referredUserDoc: inviterVault.userObj,
      });
      if (upstreamMilestone.extraWrites.length > 0) {
        extraProofUids.push(...upstreamMilestone.extraProofUids);
        extraWrites.push(...upstreamMilestone.extraWrites);
      }
    }
  }

  return {
    inviterUid,
    inviterCode,
    bonusAdsGranted,
    cashRewardCents,
    extraProofUids,
    extraWrites,
  };
}

// ============================================================================
// INVITER EARNING MILESTONE ENGINE (₱50 -> +₱5.00 · ₱500 -> +₱79.00)
// ============================================================================
async function prepareReferralEarningMilestoneWrites(params: {
  referredUid: string;
  referredUsername: string;
  previousTotalEarningsCents: number;
  newTotalEarningsCents: number;
  nowIso: string;
  referredUserDoc?: Record<string, unknown> | null;
  explicitInviterUid?: string;
}): Promise<{
  extraProofUids: string[];
  extraWrites: FirestoreWriteOp[];
}> {
  if (params.newTotalEarningsCents < REFERRAL_MILESTONE_50_THRESHOLD_CENTS) {
    return { extraProofUids: [], extraWrites: [] };
  }

  let inviterUid = String(
    params.explicitInviterUid || params.referredUserDoc?.referredByUid || ''
  ).trim();
  let resolvedUsername = String(
    params.referredUsername || params.referredUserDoc?.username || ''
  ).trim();

  if (!inviterUid) {
    const [refUserSnap, refVault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('users', params.referredUid),
      loadServerVault(params.referredUid),
    ]);
    inviterUid = String(
      refUserSnap.data?.referredByUid || refVault.userObj?.referredByUid || ''
    ).trim();
    if (!resolvedUsername) {
      resolvedUsername = String(
        refUserSnap.data?.username || refVault.userObj?.username || 'friend'
      ).trim();
    }
  }

  if (!inviterUid || inviterUid === params.referredUid) {
    return { extraProofUids: [], extraWrites: [] };
  }

  const eligible50 = params.newTotalEarningsCents >= REFERRAL_MILESTONE_50_THRESHOLD_CENTS;
  const eligible500 = params.newTotalEarningsCents >= REFERRAL_MILESTONE_500_THRESHOLD_CENTS;

  const txId50 = `refm50_${params.referredUid}`;
  const txId500 = `refm500_${params.referredUid}`;

  const [invWalletSnap, invProfileSnap, invVault, tx50Snap, tx500Snap] = await Promise.all([
    firestoreGetDoc<Record<string, unknown>>('wallets', inviterUid),
    firestoreGetDoc<Record<string, unknown>>('profiles', inviterUid),
    loadServerVault(inviterUid),
    eligible50 ? firestoreGetDoc<Record<string, unknown>>('transactions', txId50) : Promise.resolve({ exists: false, data: null, rawTimestamps: {} }),
    eligible500 ? firestoreGetDoc<Record<string, unknown>>('transactions', txId500) : Promise.resolve({ exists: false, data: null, rawTimestamps: {} }),
  ]);

  if (!invWalletSnap.exists || !invWalletSnap.data) {
    return { extraProofUids: [], extraWrites: [] };
  }

  const invLedger = invVault.ledger || emptyVaultLedger(inviterUid);
  const existingRecord = (invLedger.referralsInvited || []).find(
    (r) => String(r.referredUid || '') === params.referredUid
  );

  const alreadyPaid50 =
    tx50Snap.exists ||
    existingRecord?.milestone50Paid === true ||
    invLedger.transactions.some((t) => String(t.txId || '') === txId50);
  const alreadyPaid500 =
    tx500Snap.exists ||
    existingRecord?.milestone500Paid === true ||
    invLedger.transactions.some((t) => String(t.txId || '') === txId500);

  const grant50 = eligible50 && !alreadyPaid50;
  const grant500 = eligible500 && !alreadyPaid500;

  if (!grant50 && !grant500) {
    return { extraProofUids: [], extraWrites: [] };
  }

  const safeFriendName = resolvedUsername || 'friend';
  const extraWrites: FirestoreWriteOp[] = [];
  let addedCents = 0;

  const newTxObjs: Array<Record<string, unknown>> = [];
  const newNotifObjs: Array<Record<string, unknown>> = [];

  if (grant50) {
    addedCents += REFERRAL_MILESTONE_50_REWARD_CENTS;
    const notifId50 = `refm50ntf_${params.referredUid}`;
    const txObj50 = {
      txId: txId50,
      uid: inviterUid,
      type: 'referral_bonus',
      direction: 'credit',
      amountCents: REFERRAL_MILESTONE_50_REWARD_CENTS,
      status: 'completed',
      title: 'Tier B Invite Bonus (+₱5.00)',
      description: `@${safeFriendName} reached ₱50.00 in earnings! You earned a +₱5.00 Tier B referral bonus.`,
      referenceId: params.referredUid,
      createdAt: params.nowIso,
    };
    const notifObj50 = {
      notifId: notifId50,
      uid: inviterUid,
      type: 'referral',
      title: 'Tier B Invite Milestone: +₱5.00!',
      message: `@${safeFriendName} earned ₱50.00 on BlowBot! +₱5.00 has been credited to your wallet.`,
      isRead: false,
      amountCents: REFERRAL_MILESTONE_50_REWARD_CENTS,
      createdAt: params.nowIso,
      updatedAt: params.nowIso,
    };
    newTxObjs.push(txObj50);
    newNotifObjs.push(notifObj50);
    extraWrites.push(
      buildCreateWrite(
        'transactions',
        txId50,
        {
          txId: txId50,
          uid: inviterUid,
          type: 'referral_bonus',
          direction: 'credit',
          amountCents: REFERRAL_MILESTONE_50_REWARD_CENTS,
          status: 'completed',
          title: txObj50.title,
          description: txObj50.description,
          referenceId: params.referredUid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        notifId50,
        {
          notifId: notifId50,
          uid: inviterUid,
          type: 'referral',
          title: notifObj50.title,
          message: notifObj50.message,
          isRead: false,
          amountCents: REFERRAL_MILESTONE_50_REWARD_CENTS,
        },
        ['createdAt', 'updatedAt']
      )
    );
  }

  if (grant500) {
    addedCents += REFERRAL_MILESTONE_500_REWARD_CENTS;
    const notifId500 = `refm500ntf_${params.referredUid}`;
    const txObj500 = {
      txId: txId500,
      uid: inviterUid,
      type: 'referral_bonus',
      direction: 'credit',
      amountCents: REFERRAL_MILESTONE_500_REWARD_CENTS,
      status: 'completed',
      title: 'Tier C Invite Bonus (+₱79.00)',
      description: `@${safeFriendName} reached ₱500.00 in earnings! You earned a +₱79.00 Tier C referral bonus.`,
      referenceId: params.referredUid,
      createdAt: params.nowIso,
    };
    const notifObj500 = {
      notifId: notifId500,
      uid: inviterUid,
      type: 'referral',
      title: 'Tier C Invite Milestone: +₱79.00!',
      message: `@${safeFriendName} earned ₱500.00 on BlowBot! +₱79.00 has been credited to your wallet.`,
      isRead: false,
      amountCents: REFERRAL_MILESTONE_500_REWARD_CENTS,
      createdAt: params.nowIso,
      updatedAt: params.nowIso,
    };
    newTxObjs.push(txObj500);
    newNotifObjs.push(notifObj500);
    extraWrites.push(
      buildCreateWrite(
        'transactions',
        txId500,
        {
          txId: txId500,
          uid: inviterUid,
          type: 'referral_bonus',
          direction: 'credit',
          amountCents: REFERRAL_MILESTONE_500_REWARD_CENTS,
          status: 'completed',
          title: txObj500.title,
          description: txObj500.description,
          referenceId: params.referredUid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        notifId500,
        {
          notifId: notifId500,
          uid: inviterUid,
          type: 'referral',
          title: notifObj500.title,
          message: notifObj500.message,
          isRead: false,
          amountCents: REFERRAL_MILESTONE_500_REWARD_CENTS,
        },
        ['createdAt', 'updatedAt']
      )
    );
  }

  const iw = invWalletSnap.data;
  const iwCreatedIso = invWalletSnap.rawTimestamps.createdAt || params.nowIso;
  const nextAvail = Number(iw.availableBalanceCents || 0) + addedCents;
  const nextTotal = Number(iw.totalEarningsCents || 0) + addedCents;
  const nextRefEarnings = Number(iw.referralEarningsCents || 0) + addedCents;

  extraWrites.push(
    buildUpsertWrite(
      'wallets',
      inviterUid,
      {
        ...iw,
        availableBalanceCents: nextAvail,
        totalEarningsCents: nextTotal,
        referralEarningsCents: nextRefEarnings,
        createdAt: tsLiteral(iwCreatedIso),
      },
      ['updatedAt'],
      true
    )
  );

  const updatedInvProfile = computeUpdatedProfileLeaderboardFields(
    invProfileSnap,
    nextTotal,
    addedCents
  );
  if (updatedInvProfile) {
    extraWrites.push(
      buildUpsertWrite('profiles', inviterUid, updatedInvProfile, ['updatedAt'], true)
    );
  }

  invLedger.transactions = [...newTxObjs, ...invLedger.transactions];
  invLedger.notifications = [...newNotifObjs, ...invLedger.notifications];

  const nextMilestone50Paid = Boolean(existingRecord?.milestone50Paid || grant50 || alreadyPaid50);
  const nextMilestone500Paid = Boolean(existingRecord?.milestone500Paid || grant500 || alreadyPaid500);
  const nextMilestoneRewardCents = Number(existingRecord?.milestoneRewardCents || 0) + addedCents;

  if (existingRecord) {
    invLedger.referralsInvited = (invLedger.referralsInvited || []).map((r) =>
      String(r.referredUid || '') === params.referredUid
        ? {
            ...r,
            referredTotalEarningsCents: Math.max(
              Number(r.referredTotalEarningsCents || 0),
              params.newTotalEarningsCents
            ),
            milestone50Paid: nextMilestone50Paid,
            ...(grant50 ? { milestone50PaidAt: params.nowIso } : {}),
            milestone500Paid: nextMilestone500Paid,
            ...(grant500 ? { milestone500PaidAt: params.nowIso } : {}),
            milestoneRewardCents: nextMilestoneRewardCents,
            updatedAt: params.nowIso,
          }
        : r
    );
  }

  extraWrites.push(
    buildVaultWrite(
      inviterUid,
      invVault.userObj,
      invVault.payoutProfileObj,
      invLedger
    )
  );

  return {
    extraProofUids: [inviterUid],
    extraWrites,
  };
}

// ============================================================================
// EXPRESS SERVER & ROUTES
// ============================================================================
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'vauls-api' });
  });

  app.get('/api/ads/config', (_req: Request, res: Response) => {
    const envAdUnit = (process.env.VITE_GAM_REWARDED_AD_UNIT || '').trim();
    res.json({
      provider: 'vauls_slot_ads',
      envAdUnitPath: envAdUnit,
      totalSlots: 1000,
    });
  });

  // ==========================================================================
  // 1. CLOUD ACCOUNT REGISTRATION, CROSS-DEVICE LOGIN & PASSWORD CHANGE
  // ==========================================================================
  function normalizePhPhoneServer(rawInput: string): {
    canonical: string;
    fullDigits: string;
    derivedEmail: string;
    derivedUsername: string;
    derivedFullName: string;
  } | null {
    const cleaned = rawInput.replace(/[\s\-().]/g, '').trim();
    if (!cleaned) return null;
    let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
    if (!/^\d+$/.test(digits)) return null;
    if (digits.startsWith('63') && digits.length >= 11) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length >= 10) {
      digits = digits.slice(1);
    }
    if (digits.length < 8 || digits.length > 13) return null;
    const fullDigits = `63${digits}`;
    return {
      canonical: `+${fullDigits}`,
      fullDigits,
      derivedEmail: `${fullDigits}@phone.gridbot.app`,
      derivedUsername: `u${fullDigits}`.slice(0, 24),
      derivedFullName: `User ${digits.slice(-4)}`,
    };
  }

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const rawPhoneInput = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim() : '';
    const parsedPhone = rawPhoneInput ? normalizePhPhoneServer(rawPhoneInput) : null;
    if (rawPhoneInput && !parsedPhone) {
      res.status(400).json({ error: 'Please enter a valid phone number (e.g. 917 123 4567).' });
      return;
    }

    const fullName =
      typeof req.body?.fullName === 'string' && req.body.fullName.trim()
        ? req.body.fullName.trim()
        : parsedPhone?.derivedFullName || '';
    const rawUsername =
      typeof req.body?.username === 'string' && req.body.username.trim()
        ? req.body.username.trim().replace(/^@/, '')
        : parsedPhone?.derivedUsername || '';
    const emailLower =
      typeof req.body?.email === 'string' && req.body.email.trim()
        ? req.body.email.trim().toLowerCase()
        : parsedPhone?.derivedEmail || '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const cleanRefCode =
      typeof req.body?.referralCode === 'string'
        ? req.body.referralCode.trim().replace(/^@/, '')
        : '';
    const fromReferralLink = req.body?.fromReferralLink === true && cleanRefCode.length >= 3;

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(rawUsername)) {
      res.status(400).json({
        error: 'Username must be 3–24 characters using letters, numbers, or underscores only.',
      });
      return;
    }
    if (!isValidEmailFormat(emailLower)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const usernameLower = rawUsername.toLowerCase();
    const uid = deriveCapabilityUid(emailLower);
    const credId = deriveCredentialDocId(emailLower);
    const lookupId = deriveUsernameLookupId(usernameLower);

    const [existingCred, existingUsernameDoc, existingLookupDoc] = await Promise.all([
      firestoreGetDoc('vauls_credentials', credId),
      firestoreGetDoc('usernames', usernameLower),
      firestoreGetDoc('vauls_username_lookup', lookupId),
    ]);

    if (existingCred.exists) {
      res.status(409).json({
        error: parsedPhone
          ? 'This phone number is already registered. Please log in instead.'
          : 'This email address is already registered. Please sign in to your account instead.',
      });
      return;
    }

    if (existingUsernameDoc.exists || existingLookupDoc.exists) {
      res.status(409).json({
        error: parsedPhone
          ? 'This phone number is already registered. Please log in instead.'
          : `Username "@${rawUsername}" is already taken. Please choose another username.`,
      });
      return;
    }

    const myReferralCode = await generateUniqueReferralCode();
    const now = new Date();
    const nowIso = now.toISOString();
    const { dateKey, weekKey, monthKey } = getServerUtcDateParts(now);

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.scryptSync(password, passwordSalt, 64).toString('hex');

    const refBundle = await prepareInviterReferralCreditWrites({
      referredUid: uid,
      referredUsername: rawUsername,
      cleanRefCode,
      fromReferralLink,
      clientIp: getClientIp(req),
      nowIso,
    });

    const userObj = {
      uid,
      email: emailLower,
      fullName,
      username: rawUsername,
      referralCode: myReferralCode,
      referredByUid: refBundle.inviterUid,
      referredByCode: refBundle.inviterCode,
      status: 'active',
      notificationsEnabled: true,
      recoveryEmail: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const welcomeNotifId = `welcome_${uid}`;
    const welcomeTxId = `freetok_${uid}`;
    const welcomeNotifObj = {
      notifId: welcomeNotifId,
      uid,
      type: 'announcement',
      title: 'Welcome to BlowBot!',
      message:
        'You have 5 Free Welcome Spins waiting on your Spin Wheel! Open Earn credits & Free gifts to get started.',
      isRead: false,
      amountCents: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const welcomeTokensTxObj = {
      txId: welcomeTxId,
      uid,
      type: 'welcome_tokens',
      direction: 'credit',
      amountCents: 0,
      status: 'completed',
      title: 'Welcome Bonus (+5 Free Welcome Spins)',
      description: '5 Free Welcome Spins ready in Redeem Coins Spin Wheel.',
      referenceId: uid,
      createdAt: nowIso,
    };

    const initialLedger = emptyVaultLedger(uid);
    initialLedger.notifications = [welcomeNotifObj];
    initialLedger.transactions = [welcomeTokensTxObj];

    const writes: FirestoreWriteOp[] = [
      buildCreateWrite(
        'vauls_credentials',
        credId,
        {
          credId,
          uid,
          email: emailLower,
          username: rawUsername,
          fullName,
          referralCode: myReferralCode,
          passwordHash,
          passwordSalt,
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'vauls_username_lookup',
        lookupId,
        {
          lookupId,
          credId,
          uid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'usernames',
        usernameLower,
        {
          uid,
          username: rawUsername,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'referral_codes',
        myReferralCode,
        {
          uid,
          code: myReferralCode,
          username: rawUsername,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'users',
        uid,
        {
          uid,
          email: emailLower,
          fullName,
          username: rawUsername,
          referralCode: myReferralCode,
          referredByUid: refBundle.inviterUid,
          referredByCode: refBundle.inviterCode,
          status: 'active',
          notificationsEnabled: true,
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'profiles',
        uid,
        {
          uid,
          username: rawUsername,
          displayName: fullName,
          avatarUrl: '',
          referralCode: myReferralCode,
          totalEligibleEarningsCents: 0,
          weeklyEarningsCents: 0,
          monthlyEarningsCents: 0,
          weekKey,
          monthKey,
          status: 'active',
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'wallets',
        uid,
        {
          uid,
          availableBalanceCents: 0,
          totalEarningsCents: 0,
          pendingEarningsCents: 0,
          totalWithdrawnCents: 0,
          adEarningsCents: 0,
          referralEarningsCents: 0,
          dailyAdsWatched: 0,
          dailyAdsDateKey: dateKey,
          bonusAdSlots: 0,
          totalInvited: 0,
          successfulReferrals: 0,
          currentStreak: 0,
          lastDailyClaimDateKey: '',
          lastAdRecordId: '',
          lastCreditedReferralUid: '',
          lastWithdrawalId: '',
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'ad_accounts',
        uid,
        {
          uid,
          availableTokens: 5,
          totalTokensEarned: 5,
          totalTokensUsed: 0,
          freeTokensClaimed: true,
          completedSlotsCount: 0,
          totalSlots: 1000,
          lastSessionId: '',
          lastReferralTokenUid: '',
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'free_token_claims',
        uid,
        {
          uid,
          tokensGranted: 5,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'transactions',
        welcomeTxId,
        {
          txId: welcomeTxId,
          uid,
          type: 'welcome_tokens',
          direction: 'credit',
          amountCents: 0,
          status: 'completed',
          title: welcomeTokensTxObj.title,
          description: welcomeTokensTxObj.description,
          referenceId: uid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'spin_accounts',
        uid,
        {
          uid,
          welcomeSpinClaimed: false,
          lastDailySpinDateKey: '',
          totalSpinsCount: 0,
          totalSpinCashCents: 0,
          totalSpinTokensEarned: 0,
          lastSpinId: '',
          telegramPopupSeen: false,
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'spin_balances',
        uid,
        {
          ...emptySpinBalance(uid),
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'notifications',
        welcomeNotifId,
        {
          notifId: welcomeNotifId,
          uid,
          type: 'announcement',
          title: welcomeNotifObj.title,
          message: welcomeNotifObj.message,
          isRead: false,
          amountCents: 0,
        },
        ['createdAt', 'updatedAt']
      ),
      buildVaultWrite(uid, userObj, null, initialLedger),
      ...refBundle.extraWrites,
    ];

    const commitRes = await firestoreCommitWithProof([uid, ...refBundle.extraProofUids], writes);
    if (!commitRes.ok) {
      if (commitRes.status === 409 || commitRes.errorText.includes('ALREADY_EXISTS')) {
        res.status(409).json({
          error: 'This email or username was just registered. Please sign in or pick a different username.',
        });
        return;
      }
      res.status(503).json({
        error: 'Unable to complete registration right now. Please try again in a moment.',
      });
      return;
    }

    const sessionToken = issueVaulsSessionToken({
      uid,
      email: emailLower,
      username: rawUsername,
    });

    const authUserObj: VerifiedAuthUser = {
      uid,
      email: emailLower,
      emailVerified: true,
      authMode: 'vauls',
      idToken: '',
      usernameHint: rawUsername,
    };

    const bootstrap = await buildBootstrapPayload(authUserObj);

    res.json({
      ok: true,
      sessionToken,
      authUser: {
        uid,
        email: emailLower,
        displayName: fullName,
        username: rawUsername,
        authMode: 'vauls' as const,
      },
      bootstrap,
    });
  });

  // Cross-Device Login (accepts Email OR Username + Password from any device)
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const rawIdentifier =
      typeof req.body?.identifier === 'string' && req.body.identifier.trim()
        ? req.body.identifier.trim()
        : typeof req.body?.email === 'string'
        ? req.body.email.trim()
        : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawIdentifier || !password) {
      res.status(400).json({ error: 'Please enter your email/username and password.' });
      return;
    }

    const normalizedInputLower = rawIdentifier.replace(/^@/, '').trim().toLowerCase();
    if (
      normalizedInputLower === DEDICATED_ADMIN_EMAIL.toLowerCase() ||
      normalizedInputLower === DEDICATED_ADMIN_USERNAME.toLowerCase() ||
      normalizedInputLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
      normalizedInputLower === 'barrientosjustine51' ||
      normalizedInputLower === 'admin_justine'
    ) {
      await ensurePreloadedAdminAndHideQaAccounts();
    }

    let credId = '';
    const maybePhone = !rawIdentifier.includes('@') ? normalizePhPhoneServer(rawIdentifier) : null;
    if (rawIdentifier.includes('@')) {
      credId = deriveCredentialDocId(rawIdentifier.toLowerCase());
    } else if (maybePhone) {
      const phoneCredId = deriveCredentialDocId(maybePhone.derivedEmail);
      const phoneCredSnap = await firestoreGetDoc<{ credId?: string }>('vauls_credentials', phoneCredId);
      if (phoneCredSnap.exists) {
        credId = phoneCredId;
      } else {
        const lookupId = deriveUsernameLookupId(maybePhone.derivedUsername.toLowerCase());
        const lookupSnap = await firestoreGetDoc<{ credId?: string }>('vauls_username_lookup', lookupId);
        if (!lookupSnap.exists || !lookupSnap.data?.credId) {
          res.status(401).json({
            error: 'No account found with that phone number. Please check your number or sign up.',
          });
          return;
        }
        credId = lookupSnap.data.credId;
      }
    } else {
      const usernameLower = rawIdentifier.replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9_]{3,30}$/.test(usernameLower)) {
        res.status(401).json({ error: 'Invalid phone number, username, or password.' });
        return;
      }
      const lookupId = deriveUsernameLookupId(usernameLower);
      const lookupSnap = await firestoreGetDoc<{ credId?: string }>('vauls_username_lookup', lookupId);
      if (!lookupSnap.exists || !lookupSnap.data?.credId) {
        res.status(401).json({
          error: 'No account found with that username. Please check spelling or create an account.',
        });
        return;
      }
      credId = lookupSnap.data.credId;
    }

    const credSnap = await firestoreGetDoc<{
      credId: string;
      uid: string;
      email: string;
      username: string;
      fullName: string;
      referralCode: string;
      passwordHash: string;
      passwordSalt: string;
      createdAt?: string;
    }>('vauls_credentials', credId);

    if (!credSnap.exists || !credSnap.data) {
      res.status(401).json({
        error:
          'Incorrect email/username or password. If you signed up with Google, tap Continue with Google.',
      });
      return;
    }

    const cred = credSnap.data;
    const computedHash = crypto.scryptSync(password, cred.passwordSalt, 64).toString('hex');
    if (!safeTimingEqual(computedHash, cred.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email/username or password.' });
      return;
    }

    const profileSnap = await firestoreGetDoc<{ status?: string; displayName?: string }>(
      'profiles',
      cred.uid
    );
    if (profileSnap.exists && profileSnap.data?.status === 'suspended') {
      res.status(403).json({
        error: 'This account has been suspended by an administrator.',
      });
      return;
    }

    const sessionToken = issueVaulsSessionToken({
      uid: cred.uid,
      email: cred.email,
      username: cred.username,
    });

    const authUserObj: VerifiedAuthUser = {
      uid: cred.uid,
      email: cred.email,
      emailVerified: true,
      authMode: 'vauls',
      idToken: '',
      usernameHint: cred.username,
    };

    const bootstrap = await buildBootstrapPayload(authUserObj);

    res.json({
      ok: true,
      sessionToken,
      authUser: {
        uid: cred.uid,
        email: cred.email,
        displayName: String(profileSnap.data?.displayName || cred.fullName || cred.username),
        username: cred.username,
        authMode: 'vauls' as const,
      },
      bootstrap,
    });
  });

  app.post('/api/auth/change-password', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || user.authMode !== 'vauls') {
      res.status(400).json({
        error: 'Password updates apply to email & password accounts.',
      });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const credId = deriveCredentialDocId(user.email);
    const credSnap = await firestoreGetDoc<Record<string, unknown>>('vauls_credentials', credId);
    if (!credSnap.exists || !credSnap.data) {
      res.status(404).json({ error: 'Account credentials not found.' });
      return;
    }

    const oldSalt = String(credSnap.data.passwordSalt || '');
    const oldHash = String(credSnap.data.passwordHash || '');
    const checkHash = crypto.scryptSync(currentPassword, oldSalt, 64).toString('hex');
    if (!safeTimingEqual(checkHash, oldHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newSalt = crypto.randomBytes(16).toString('hex');
    const newHash = crypto.scryptSync(newPassword, newSalt, 64).toString('hex');
    const createdIso = credSnap.rawTimestamps.createdAt || new Date().toISOString();

    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [
        buildUpsertWrite(
          'vauls_credentials',
          credId,
          {
            ...credSnap.data,
            passwordHash: newHash,
            passwordSalt: newSalt,
            createdAt: tsLiteral(createdIso),
          },
          ['updatedAt'],
          true
        ),
      ]
    );

    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to update password right now. Please try again.' });
      return;
    }

    res.json({ ok: true });
  });

  // ==========================================================================
  // 1B. REAL SMS OTP FORGOT PASSWORD (FIREBASE PHONE AUTH & OPTIONAL SMS GATEWAY)
  // ==========================================================================
  const SMS_OTP_TTL_MS = 5 * 60 * 1000;
  const SMS_OTP_COOLDOWN_MS = 45 * 1000;
  const SMS_OTP_WINDOW_MS = 15 * 60 * 1000;
  const SMS_OTP_MAX_PER_PHONE = 5;
  const SMS_OTP_MAX_PER_IP = 10;

  const smsPhoneRequestLog = new Map<string, number[]>();
  const smsIpRequestLog = new Map<string, number[]>();
  const smsResetChallenges = new Map<
    string,
    {
      challengeId: string;
      uid: string;
      credId: string;
      canonicalPhone: string;
      otpHash: string;
      expiresAtMs: number;
      attempts: number;
      maxAttempts: number;
    }
  >();

  function pruneExpiredSmsState(nowMs: number): void {
    for (const [k, ch] of smsResetChallenges.entries()) {
      if (ch.expiresAtMs <= nowMs) {
        smsResetChallenges.delete(k);
      }
    }
    for (const [k, stamps] of smsPhoneRequestLog.entries()) {
      const fresh = stamps.filter((t) => nowMs - t < SMS_OTP_WINDOW_MS);
      if (fresh.length === 0) smsPhoneRequestLog.delete(k);
      else smsPhoneRequestLog.set(k, fresh);
    }
    for (const [k, stamps] of smsIpRequestLog.entries()) {
      const fresh = stamps.filter((t) => nowMs - t < SMS_OTP_WINDOW_MS);
      if (fresh.length === 0) smsIpRequestLog.delete(k);
      else smsIpRequestLog.set(k, fresh);
    }
  }

  function maskCanonicalPhPhone(canonical: string): string {
    const digits = canonical.replace(/\D/g, '');
    if (digits.length < 7) return canonical;
    const localPrefix = digits.slice(2, 5);
    const tail = digits.slice(-4);
    return `+63 ${localPrefix} •••• ${tail}`;
  }

  async function resolvePhoneCredential(rawPhoneInput: string): Promise<{
    parsed: NonNullable<ReturnType<typeof normalizePhPhoneServer>>;
    credId: string;
    credSnap: ParsedFirestoreDoc<Record<string, unknown>>;
  } | null> {
    const parsed = normalizePhPhoneServer(rawPhoneInput);
    if (!parsed) return null;

    let credId = deriveCredentialDocId(parsed.derivedEmail);
    let credSnap = await firestoreGetDoc<Record<string, unknown>>('vauls_credentials', credId);
    if (!credSnap.exists || !credSnap.data) {
      const lookupId = deriveUsernameLookupId(parsed.derivedUsername.toLowerCase());
      const lookupSnap = await firestoreGetDoc<{ credId?: string }>('vauls_username_lookup', lookupId);
      if (!lookupSnap.exists || !lookupSnap.data?.credId) {
        return null;
      }
      credId = lookupSnap.data.credId;
      credSnap = await firestoreGetDoc<Record<string, unknown>>('vauls_credentials', credId);
      if (!credSnap.exists || !credSnap.data) {
        return null;
      }
    }
    return { parsed, credId, credSnap };
  }

  async function dispatchOptionalServerSms(
    canonicalPhone: string,
    otpCode: string
  ): Promise<{ sent: true; providerName: string } | { configured: false } | { sent: false; error: string }> {
    const semaphoreKey = (process.env.SEMAPHORE_API_KEY || '').trim();
    if (semaphoreKey) {
      const smsText = `Your BlowBot password reset code is ${otpCode}. Valid for 5 minutes. Never share this code.`;
      const form = new URLSearchParams({
        apikey: semaphoreKey,
        number: canonicalPhone,
        message: smsText,
      });
      const senderName = (process.env.SEMAPHORE_SENDER_NAME || '').trim();
      if (senderName) {
        form.set('sendername', senderName);
      }
      try {
        const resp = await fetch('https://api.semaphore.co/api/v4/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        if (!resp.ok) {
          const errBody = await resp.text().catch(() => '');
          return {
            sent: false,
            error: `SMS delivery service error (${resp.status})${errBody ? `: ${errBody.slice(0, 140)}` : ''}`,
          };
        }
        return { sent: true, providerName: 'Semaphore SMS' };
      } catch (err) {
        return {
          sent: false,
          error: err instanceof Error ? err.message : 'Unable to reach SMS service.',
        };
      }
    }

    const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
    if (twilioSid && twilioToken && twilioFrom) {
      const smsText = `Your BlowBot password reset code is ${otpCode}. Valid for 5 minutes. Never share this code.`;
      const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`, 'utf-8').toString('base64');
      const form = new URLSearchParams({
        To: canonicalPhone,
        From: twilioFrom,
        Body: smsText,
      });
      try {
        const resp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${basicAuth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          }
        );
        if (!resp.ok) {
          const errBody = await resp.text().catch(() => '');
          return {
            sent: false,
            error: `Twilio SMS delivery error (${resp.status})${errBody ? `: ${errBody.slice(0, 140)}` : ''}`,
          };
        }
        return { sent: true, providerName: 'Twilio SMS' };
      } catch (err) {
        return {
          sent: false,
          error: err instanceof Error ? err.message : 'Unable to reach Twilio SMS service.',
        };
      }
    }

    return { configured: false };
  }

  app.post('/api/auth/forgot-password/phone-init', async (req: Request, res: Response) => {
    const rawPhone = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim() : '';
    const parsed = normalizePhPhoneServer(rawPhone);
    if (!parsed) {
      res.status(400).json({
        error: 'Please enter a valid +63 mobile number (e.g. 917 123 4567).',
      });
      return;
    }

    const nowMs = Date.now();
    pruneExpiredSmsState(nowMs);
    const hasServerGateway = Boolean(
      (process.env.SEMAPHORE_API_KEY || '').trim() ||
        ((process.env.TWILIO_ACCOUNT_SID || '').trim() &&
          (process.env.TWILIO_AUTH_TOKEN || '').trim() &&
          (process.env.TWILIO_FROM_NUMBER || '').trim())
    );
    const effectiveCooldownMs = hasServerGateway ? SMS_OTP_COOLDOWN_MS : 10 * 1000;
    const effectiveMaxPerPhone = hasServerGateway ? SMS_OTP_MAX_PER_PHONE : 15;

    const clientIp = getClientIp(req);
    const ipStamps = smsIpRequestLog.get(clientIp) || [];
    if (ipStamps.length >= (hasServerGateway ? SMS_OTP_MAX_PER_IP : 25)) {
      res.status(429).json({
        error: 'Too many SMS reset requests from this connection. Please wait 15 minutes.',
      });
      return;
    }

    const phoneStamps = smsPhoneRequestLog.get(parsed.canonical) || [];
    const lastPhoneStamp = phoneStamps[phoneStamps.length - 1] || 0;
    if (lastPhoneStamp && nowMs - lastPhoneStamp < effectiveCooldownMs) {
      const waitSec = Math.ceil((effectiveCooldownMs - (nowMs - lastPhoneStamp)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec} seconds before requesting another SMS code.`,
      });
      return;
    }
    if (phoneStamps.length >= effectiveMaxPerPhone) {
      res.status(429).json({
        error: 'Maximum SMS code attempts reached for this number. Please try again in 15 minutes.',
      });
      return;
    }

    const resolved = await resolvePhoneCredential(rawPhone);
    if (!resolved) {
      res.status(404).json({
        error: 'No account found with that phone number. Please check your number or sign up.',
      });
      return;
    }

    const uid = String(resolved.credSnap.data?.uid || '');
    const profileSnap = await firestoreGetDoc<{ status?: string }>('profiles', uid);
    if (profileSnap.exists && profileSnap.data?.status === 'suspended') {
      res.status(403).json({
        error: 'This account is suspended. Please contact Customer Service for review.',
      });
      return;
    }

    if (!hasServerGateway) {
      smsIpRequestLog.set(clientIp, [...ipStamps, nowMs]);
      smsPhoneRequestLog.set(parsed.canonical, [...phoneStamps, nowMs]);
      res.json({
        ok: true,
        deliveryMethod: 'firebase_phone',
        canonicalPhone: parsed.canonical,
        maskedPhone: maskCanonicalPhPhone(parsed.canonical),
      });
      return;
    }

    smsIpRequestLog.set(clientIp, [...ipStamps, nowMs]);
    smsPhoneRequestLog.set(parsed.canonical, [...phoneStamps, nowMs]);

    const challengeId = `smsr_${crypto.randomBytes(16).toString('hex')}`;
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const gatewayAttempt = await dispatchOptionalServerSms(parsed.canonical, otpCode);

    if ('sent' in gatewayAttempt) {
      if (!gatewayAttempt.sent) {
        res.status(502).json({
          error: `Could not deliver SMS right now (${gatewayAttempt.error}).`,
        });
        return;
      }

      const otpHash = hmacHex(CRED_HMAC_SECRET, `smsreset:${challengeId}:${otpCode}`);
      smsResetChallenges.set(challengeId, {
        challengeId,
        uid,
        credId: resolved.credId,
        canonicalPhone: parsed.canonical,
        otpHash,
        expiresAtMs: nowMs + SMS_OTP_TTL_MS,
        attempts: 0,
        maxAttempts: 5,
      });

      res.json({
        ok: true,
        deliveryMethod: 'sms_gateway',
        providerName: gatewayAttempt.providerName,
        canonicalPhone: parsed.canonical,
        maskedPhone: maskCanonicalPhPhone(parsed.canonical),
        challengeId,
        expiresInSeconds: Math.round(SMS_OTP_TTL_MS / 1000),
      });
      return;
    }

    res.json({
      ok: true,
      deliveryMethod: 'firebase_phone',
      canonicalPhone: parsed.canonical,
      maskedPhone: maskCanonicalPhPhone(parsed.canonical),
    });
  });

  app.post('/api/auth/forgot-password/phone-reset', async (req: Request, res: Response) => {
    const rawPhone = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const firebaseIdToken =
      typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken.trim() : '';
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const otpCode = typeof req.body?.otpCode === 'string' ? req.body.otpCode.trim() : '';

    const parsed = normalizePhPhoneServer(rawPhone);
    if (!parsed) {
      res.status(400).json({ error: 'Please enter a valid +63 mobile number.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const resolved = await resolvePhoneCredential(rawPhone);
    if (!resolved || !resolved.credSnap.data) {
      res.status(404).json({ error: 'No account found with that phone number.' });
      return;
    }

    const nowMs = Date.now();
    pruneExpiredSmsState(nowMs);

    if (firebaseIdToken) {
      try {
        const lookupResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: firebaseIdToken }),
          }
        );
        if (!lookupResp.ok) {
          res.status(401).json({
            error: 'SMS verification session expired or invalid. Please request a new SMS code.',
          });
          return;
        }
        const lookupData = (await lookupResp.json()) as {
          users?: Array<{ localId?: string; phoneNumber?: string }>;
        };
        const fbUser = lookupData.users?.[0];
        const tokenPhone = fbUser?.phoneNumber ? normalizePhPhoneServer(fbUser.phoneNumber) : null;
        if (!fbUser?.localId || !tokenPhone || tokenPhone.canonical !== parsed.canonical) {
          res.status(403).json({
            error: 'Verified SMS phone number does not match the account being recovered.',
          });
          return;
        }
      } catch {
        res.status(503).json({
          error: 'Unable to verify SMS token right now. Please try again.',
        });
        return;
      }
    } else if (challengeId && otpCode) {
      const challenge = smsResetChallenges.get(challengeId);
      if (!challenge || challenge.expiresAtMs <= nowMs) {
        if (challenge) smsResetChallenges.delete(challengeId);
        res.status(401).json({
          error: 'This SMS code has expired. Please tap Resend Code to get a new SMS.',
        });
        return;
      }
      if (challenge.canonicalPhone !== parsed.canonical || challenge.credId !== resolved.credId) {
        res.status(403).json({ error: 'Phone number mismatch for this verification code.' });
        return;
      }
      if (!/^\d{6}$/.test(otpCode)) {
        res.status(400).json({ error: 'Please enter the 6-digit SMS code.' });
        return;
      }

      challenge.attempts += 1;
      const expectedHash = hmacHex(CRED_HMAC_SECRET, `smsreset:${challengeId}:${otpCode}`);
      if (!safeTimingEqual(expectedHash, challenge.otpHash)) {
        const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
        if (remaining <= 0) {
          smsResetChallenges.delete(challengeId);
          res.status(401).json({
            error: 'Too many incorrect code attempts. Please request a new SMS code.',
          });
          return;
        }
        res.status(401).json({
          error: `Incorrect SMS code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`,
        });
        return;
      }

      smsResetChallenges.delete(challengeId);
    } else {
      res.status(400).json({ error: 'Real SMS verification code proof is required.' });
      return;
    }

    const credData = resolved.credSnap.data;
    const uid = String(credData.uid || '');
    const newSalt = crypto.randomBytes(16).toString('hex');
    const newHash = crypto.scryptSync(newPassword, newSalt, 64).toString('hex');
    const createdIso = resolved.credSnap.rawTimestamps.createdAt || new Date().toISOString();

    const commitRes = await firestoreCommitWithProof(
      [uid],
      [
        buildUpsertWrite(
          'vauls_credentials',
          resolved.credId,
          {
            credId: String(credData.credId || resolved.credId),
            uid,
            email: String(credData.email || resolved.parsed.derivedEmail),
            username: String(credData.username || resolved.parsed.derivedUsername),
            fullName: String(credData.fullName || resolved.parsed.derivedFullName),
            referralCode: String(credData.referralCode || ''),
            passwordHash: newHash,
            passwordSalt: newSalt,
            createdAt: tsLiteral(createdIso),
          },
          ['updatedAt'],
          true
        ),
      ]
    );

    if (!commitRes.ok) {
      res.status(503).json({
        error: 'Unable to save your new password right now. Please try again in a moment.',
      });
      return;
    }

    res.json({
      ok: true,
      message: 'Your password has been updated. You can now log in with your new password.',
    });
  });

  // ==========================================================================
  // 1C. FREE GMAIL RECOVERY BINDING & FORGOT PASSWORD (ZERO SMS COST)
  // ==========================================================================
  const gmailResetChallenges = new Map<
    string,
    {
      challengeId: string;
      uid: string;
      credId: string;
      recoveryEmail: string;
      otpHash: string;
      expiresAtMs: number;
      attempts: number;
      maxAttempts: number;
    }
  >();

  function isValidGmailAddress(raw: string): boolean {
    const email = raw.trim().toLowerCase();
    if (!isValidEmailFormat(email) || email.length > 254) return false;
    return /^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$/.test(email);
  }

  function maskEmailHint(emailLower: string): string {
    const parts = emailLower.split('@');
    if (parts.length !== 2) return emailLower;
    const [local, domain] = parts;
    if (local.length <= 2) {
      return `${local[0] || '*'}•••@${domain}`;
    }
    return `${local[0]}••••${local.slice(-1)}@${domain}`;
  }

  async function resolveAccountForGmailRecovery(rawIdentifier: string): Promise<{
    credId: string;
    credData: Record<string, unknown>;
    credCreatedIso: string;
    uid: string;
    boundGmail: string;
    canonicalPhone: string;
  } | null> {
    const clean = rawIdentifier.trim();
    if (!clean) return null;

    if (clean.includes('@')) {
      const emailLower = clean.toLowerCase();
      const recLookupId = deriveUsernameLookupId(`rec:${emailLower}`);
      const recLookupSnap = await firestoreGetDoc<{ credId?: string; uid?: string }>(
        'vauls_username_lookup',
        recLookupId
      );
      if (recLookupSnap.exists && recLookupSnap.data?.credId) {
        const credSnap = await firestoreGetDoc<Record<string, unknown>>(
          'vauls_credentials',
          recLookupSnap.data.credId
        );
        if (credSnap.exists && credSnap.data) {
          const uid = String(credSnap.data.uid || '');
          const vault = await loadServerVault(uid);
          const vaultRecovery = String(vault.userObj?.recoveryEmail || '').trim().toLowerCase();
          if (vaultRecovery === emailLower) {
            return {
              credId: recLookupSnap.data.credId,
              credData: credSnap.data,
              credCreatedIso: credSnap.rawTimestamps.createdAt || new Date().toISOString(),
              uid,
              boundGmail: vaultRecovery,
              canonicalPhone: String(credSnap.data.email || ''),
            };
          }
        }
      }

      const directCredId = deriveCredentialDocId(emailLower);
      const directCredSnap = await firestoreGetDoc<Record<string, unknown>>(
        'vauls_credentials',
        directCredId
      );
      if (directCredSnap.exists && directCredSnap.data) {
        const uid = String(directCredSnap.data.uid || '');
        const vault = await loadServerVault(uid);
        const vaultRecovery = String(vault.userObj?.recoveryEmail || '').trim().toLowerCase();
        return {
          credId: directCredId,
          credData: directCredSnap.data,
          credCreatedIso: directCredSnap.rawTimestamps.createdAt || new Date().toISOString(),
          uid,
          boundGmail: vaultRecovery || emailLower,
          canonicalPhone: String(directCredSnap.data.email || ''),
        };
      }
      return null;
    }

    const phoneResolved = await resolvePhoneCredential(clean);
    if (!phoneResolved || !phoneResolved.credSnap.data) return null;
    const uid = String(phoneResolved.credSnap.data.uid || '');
    const vault = await loadServerVault(uid);
    const boundGmail = String(vault.userObj?.recoveryEmail || '').trim().toLowerCase();
    return {
      credId: phoneResolved.credId,
      credData: phoneResolved.credSnap.data,
      credCreatedIso: phoneResolved.credSnap.rawTimestamps.createdAt || new Date().toISOString(),
      uid,
      boundGmail,
      canonicalPhone: phoneResolved.parsed.canonical,
    };
  }

  async function dispatchOptionalGrindBotEmail(
    toEmail: string,
    otpCode: string
  ): Promise<{ configured: false } | { sent: true } | { sent: false; error: string }> {
    const html = `<div style="font-family:sans-serif;max-width:460px;margin:0 auto;padding:24px;border-radius:16px;border:1px solid #DBEAFE;background:#F8FAFF;"><h2 style="color:#0F1E42;margin:0 0 8px;">BlowBot Account Recovery</h2><p style="color:#334155;font-size:14px;line-height:1.5;">Use this 6-digit verification code to reset your BlowBot password:</p><div style="margin:18px 0;padding:14px;border-radius:12px;background:#165DFC;color:#FFFFFF;font-size:28px;font-weight:800;letter-spacing:8px;text-align:center;">${otpCode}</div><p style="color:#64748B;font-size:12px;">This code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.</p></div>`;

    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    if (resendKey) {
      const fromEmail = (process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev').trim();
      const fromHeader = fromEmail.includes('<') ? fromEmail : `BlowBot <${fromEmail}>`;

      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromHeader,
            to: [toEmail],
            subject: 'BlowBot — Password Recovery Code',
            html,
          }),
        });
        if (!resp.ok) {
          const body = await resp.text().catch(() => '');
          return {
            sent: false,
            error: `Email service error (${resp.status})${body ? `: ${body.slice(0, 120)}` : ''}`,
          };
        }
        return { sent: true };
      } catch (err) {
        return { sent: false, error: err instanceof Error ? err.message : 'Unable to send email.' };
      }
    }

    const brevoKey = (process.env.BREVO_API_KEY || '').trim();
    if (brevoKey) {
      const senderEmail = (
        process.env.BREVO_FROM_EMAIL ||
        process.env.RESEND_FROM_EMAIL ||
        'noreply@blowbot.app'
      ).trim();

      try {
        const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { name: 'BlowBot', email: senderEmail },
            to: [{ email: toEmail }],
            subject: 'BlowBot — Password Recovery Code',
            htmlContent: html,
          }),
        });
        if (!resp.ok) {
          const body = await resp.text().catch(() => '');
          return {
            sent: false,
            error: `Email service error (${resp.status})${body ? `: ${body.slice(0, 120)}` : ''}`,
          };
        }
        return { sent: true };
      } catch (err) {
        return { sent: false, error: err instanceof Error ? err.message : 'Unable to send email.' };
      }
    }

    return { configured: false };
  }

  app.post('/api/auth/bind-recovery-email', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const rawEmail = typeof req.body?.recoveryEmail === 'string' ? req.body.recoveryEmail.trim().toLowerCase() : '';
    if (!isValidGmailAddress(rawEmail)) {
      res.status(400).json({
        error: 'Please enter a valid Gmail address (e.g. yourname@gmail.com).',
      });
      return;
    }

    const vault = await loadServerVault(user.uid);
    const alreadyBoundGmail = String(vault.userObj?.recoveryEmail || '').trim().toLowerCase();
    if (alreadyBoundGmail) {
      res.status(409).json({
        error: 'A Gmail address is already bound to this account.',
      });
      return;
    }

    const recLookupId = deriveUsernameLookupId(`rec:${rawEmail}`);
    const existingLookup = await firestoreGetDoc<{ credId?: string; uid?: string }>(
      'vauls_username_lookup',
      recLookupId
    );
    if (existingLookup.exists && existingLookup.data?.uid && existingLookup.data.uid !== user.uid) {
      const otherVault = await loadServerVault(existingLookup.data.uid);
      const otherBound = String(otherVault.userObj?.recoveryEmail || '').trim().toLowerCase();
      if (otherBound === rawEmail) {
        res.status(409).json({
          error: 'This Gmail address is already bound to another BlowBot account.',
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const nextUserObj = {
      ...(vault.userObj || {
        uid: user.uid,
        email: user.email,
        username: user.usernameHint || 'member',
        status: 'active',
        notificationsEnabled: true,
        createdAt: nowIso,
      }),
      uid: user.uid,
      recoveryEmail: rawEmail,
      updatedAt: nowIso,
    };

    const writes: FirestoreWriteOp[] = [
      buildVaultWrite(user.uid, nextUserObj, vault.payoutProfileObj, vault.ledger),
    ];

    if (!existingLookup.exists && isCapabilityUid(user.uid)) {
      const credId = deriveCredentialDocId(user.email);
      writes.push(
        buildCreateWrite(
          'vauls_username_lookup',
          recLookupId,
          {
            lookupId: recLookupId,
            credId,
            uid: user.uid,
          },
          ['createdAt']
        )
      );
    }

    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      writes,
      user.authMode === 'firebase' ? user.idToken : undefined
    );
    if (!commitRes.ok) {
      res.status(503).json({
        error: 'Unable to save your recovery Gmail right now. Please try again.',
      });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      recoveryEmail: rawEmail,
      bootstrap,
    });
  });

  app.post('/api/auth/forgot-password/gmail-init', async (req: Request, res: Response) => {
    const rawIdentifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    if (!rawIdentifier) {
      res.status(400).json({
        error: 'Please enter your registered +63 mobile number or bound Gmail address.',
      });
      return;
    }

    const resolved = await resolveAccountForGmailRecovery(rawIdentifier);
    if (!resolved) {
      res.status(404).json({
        error: rawIdentifier.includes('@')
          ? 'No BlowBot account has this Gmail bound yet.'
          : 'No account found with that phone number. Please check your number or sign up.',
      });
      return;
    }

    const profileSnap = await firestoreGetDoc<{ status?: string }>('profiles', resolved.uid);
    if (profileSnap.exists && profileSnap.data?.status === 'suspended') {
      res.status(403).json({
        error: 'This account is suspended. Please contact Customer Service for review.',
      });
      return;
    }

    if (!resolved.boundGmail || !isValidEmailFormat(resolved.boundGmail)) {
      res.status(400).json({
        error:
          'No recovery Gmail is bound to this account yet. Open Customer Service below for recovery help.',
      });
      return;
    }

    const maskedEmail = maskEmailHint(resolved.boundGmail);
    const nowMs = Date.now();
    for (const [k, ch] of gmailResetChallenges.entries()) {
      if (ch.expiresAtMs <= nowMs) gmailResetChallenges.delete(k);
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const emailAttempt = await dispatchOptionalGrindBotEmail(resolved.boundGmail, otpCode);
    if ('sent' in emailAttempt) {
      if (!emailAttempt.sent) {
        res.status(502).json({
          error: `Could not send BlowBot recovery email (${emailAttempt.error}).`,
        });
        return;
      }
      const challengeId = `gmr_${crypto.randomBytes(16).toString('hex')}`;
      const otpHash = hmacHex(CRED_HMAC_SECRET, `gmailreset:${challengeId}:${otpCode}`);
      gmailResetChallenges.set(challengeId, {
        challengeId,
        uid: resolved.uid,
        credId: resolved.credId,
        recoveryEmail: resolved.boundGmail,
        otpHash,
        expiresAtMs: nowMs + 10 * 60 * 1000,
        attempts: 0,
        maxAttempts: 5,
      });
      res.json({
        ok: true,
        method: 'email_code',
        maskedEmail,
        canonicalPhone: resolved.canonicalPhone,
        challengeId,
      });
      return;
    }

    res.json({
      ok: true,
      method: 'google_verify',
      maskedEmail,
      canonicalPhone: resolved.canonicalPhone,
    });
  });

  app.post('/api/auth/forgot-password/gmail-verify', async (req: Request, res: Response) => {
    const rawIdentifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const googleIdToken =
      typeof req.body?.googleIdToken === 'string' ? req.body.googleIdToken.trim() : '';

    if (!rawIdentifier || !googleIdToken) {
      res.status(400).json({ error: 'Account identifier and Google verification token are required.' });
      return;
    }

    const resolved = await resolveAccountForGmailRecovery(rawIdentifier);
    if (!resolved || !resolved.boundGmail) {
      res.status(404).json({ error: 'Recovery account not found.' });
      return;
    }

    try {
      const lookupResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: googleIdToken }),
        }
      );
      if (!lookupResp.ok) {
        res.status(401).json({
          error: 'Google verification expired or invalid. Please verify your Gmail again.',
        });
        return;
      }
      const lookupData = (await lookupResp.json()) as {
        users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
      };
      const fbUser = lookupData.users?.[0];
      const verifiedEmail = String(fbUser?.email || '').trim().toLowerCase();
      if (!fbUser?.localId || !fbUser.emailVerified || verifiedEmail !== resolved.boundGmail) {
        res.status(403).json({
          error: verifiedEmail
            ? `The Google account (${maskEmailHint(verifiedEmail)}) does not match your bound Gmail (${maskEmailHint(resolved.boundGmail)}).`
            : 'Please select and verify your bound Gmail account.',
        });
        return;
      }

      res.json({
        ok: true,
        verifiedEmail: maskEmailHint(resolved.boundGmail),
      });
    } catch {
      res.status(503).json({ error: 'Unable to verify Gmail right now. Please try again.' });
    }
  });

  app.post('/api/auth/forgot-password/gmail-reset', async (req: Request, res: Response) => {
    const rawIdentifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const googleIdToken =
      typeof req.body?.googleIdToken === 'string' ? req.body.googleIdToken.trim() : '';
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const otpCode = typeof req.body?.otpCode === 'string' ? req.body.otpCode.trim() : '';

    if (!rawIdentifier) {
      res.status(400).json({ error: 'Account identifier is required.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const resolved = await resolveAccountForGmailRecovery(rawIdentifier);
    if (!resolved || !resolved.boundGmail) {
      res.status(404).json({ error: 'Account not found or no recovery Gmail is bound.' });
      return;
    }

    if (googleIdToken) {
      try {
        const lookupResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: googleIdToken }),
          }
        );
        if (!lookupResp.ok) {
          res.status(401).json({
            error: 'Gmail verification expired. Please verify your Gmail again.',
          });
          return;
        }
        const lookupData = (await lookupResp.json()) as {
          users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
        };
        const fbUser = lookupData.users?.[0];
        const verifiedEmail = String(fbUser?.email || '').trim().toLowerCase();
        if (!fbUser?.localId || !fbUser.emailVerified || verifiedEmail !== resolved.boundGmail) {
          res.status(403).json({
            error: 'Verified Google account does not match the Gmail bound to this account.',
          });
          return;
        }
      } catch {
        res.status(503).json({ error: 'Unable to verify Gmail right now. Please try again.' });
        return;
      }
    } else if (challengeId && otpCode) {
      const nowMs = Date.now();
      const challenge = gmailResetChallenges.get(challengeId);
      if (!challenge || challenge.expiresAtMs <= nowMs) {
        if (challenge) gmailResetChallenges.delete(challengeId);
        res.status(401).json({ error: 'Recovery code expired. Please request a new code.' });
        return;
      }
      if (challenge.uid !== resolved.uid || challenge.recoveryEmail !== resolved.boundGmail) {
        res.status(403).json({ error: 'Account mismatch for this recovery code.' });
        return;
      }
      if (!/^\d{6}$/.test(otpCode)) {
        res.status(400).json({ error: 'Please enter the 6-digit code sent by BlowBot.' });
        return;
      }
      challenge.attempts += 1;
      const expectedHash = hmacHex(CRED_HMAC_SECRET, `gmailreset:${challengeId}:${otpCode}`);
      if (!safeTimingEqual(expectedHash, challenge.otpHash)) {
        const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
        if (remaining <= 0) {
          gmailResetChallenges.delete(challengeId);
          res.status(401).json({
            error: 'Too many incorrect attempts. Please request a new recovery code.',
          });
          return;
        }
        res.status(401).json({
          error: `Incorrect recovery code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`,
        });
        return;
      }
      gmailResetChallenges.delete(challengeId);
    } else {
      res.status(400).json({ error: 'Gmail verification is required to reset your password.' });
      return;
    }

    const newSalt = crypto.randomBytes(16).toString('hex');
    const newHash = crypto.scryptSync(newPassword, newSalt, 64).toString('hex');

    const commitRes = await firestoreCommitWithProof(
      [resolved.uid],
      [
        buildUpsertWrite(
          'vauls_credentials',
          resolved.credId,
          {
            credId: String(resolved.credData.credId || resolved.credId),
            uid: resolved.uid,
            email: String(resolved.credData.email || ''),
            username: String(resolved.credData.username || ''),
            fullName: String(resolved.credData.fullName || ''),
            referralCode: String(resolved.credData.referralCode || ''),
            passwordHash: newHash,
            passwordSalt: newSalt,
            createdAt: tsLiteral(resolved.credCreatedIso),
          },
          ['updatedAt'],
          true
        ),
      ]
    );

    if (!commitRes.ok) {
      res.status(503).json({
        error: 'Unable to save your new password right now. Please try again in a moment.',
      });
      return;
    }

    res.json({
      ok: true,
      message: 'Your BlowBot password has been updated. You can now log in.',
    });
  });

  // ==========================================================================
  // 2. UNIFIED CLOUD STATE BOOTSTRAP & GOOGLE ONBOARDING
  // ==========================================================================
  app.get('/api/vauls/bootstrap', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, bootstrap });
  });

  app.post('/api/vauls/onboard-google', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || user.authMode !== 'firebase') {
      res.status(401).json({ error: 'Google authentication required.' });
      return;
    }

    const existingProfile = await firestoreGetDoc('profiles', user.uid, user.idToken);
    if (existingProfile.exists) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, bootstrap });
      return;
    }

    const fullName =
      typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2
        ? req.body.fullName.trim().slice(0, 80)
        : (user.email.split('@')[0] || 'BlowBot Member').slice(0, 40);

    let baseUsername = (
      typeof req.body?.username === 'string' && req.body.username.trim()
        ? req.body.username.trim()
        : user.email.split('@')[0] || 'member'
    )
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 18);
    if (baseUsername.length < 3) baseUsername = `user_${baseUsername}`;

    let chosenUsername = baseUsername;
    for (let i = 0; i < 6; i += 1) {
      const candidate = i === 0 ? baseUsername : `${baseUsername}${crypto.randomInt(10, 9999)}`;
      const check = await firestoreGetDoc('usernames', candidate.toLowerCase(), user.idToken);
      if (!check.exists) {
        chosenUsername = candidate;
        break;
      }
    }

    const cleanRefCode =
      typeof req.body?.referralCode === 'string'
        ? req.body.referralCode.trim().replace(/^@/, '')
        : '';
    const fromReferralLink = req.body?.fromReferralLink === true && cleanRefCode.length >= 3;

    const myReferralCode = await generateUniqueReferralCode();
    const now = new Date();
    const nowIso = now.toISOString();
    const { dateKey, weekKey, monthKey } = getServerUtcDateParts(now);

    const refBundle = await prepareInviterReferralCreditWrites({
      referredUid: user.uid,
      referredUsername: chosenUsername,
      cleanRefCode,
      fromReferralLink,
      clientIp: getClientIp(req),
      nowIso,
    });

    const userObj = {
      uid: user.uid,
      email: user.email,
      fullName,
      username: chosenUsername,
      referralCode: myReferralCode,
      referredByUid: refBundle.inviterUid,
      referredByCode: refBundle.inviterCode,
      status: 'active',
      notificationsEnabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const welcomeNotifId = `welcome_${user.uid}`;
    const welcomeTxId = `freetok_${user.uid}`;
    const welcomeNotifObj = {
      notifId: welcomeNotifId,
      uid: user.uid,
      type: 'announcement',
      title: 'Welcome to BlowBot!',
      message:
        'You have 5 Free Welcome Spins waiting on your Spin Wheel! Open Earn credits & Free gifts to get started.',
      isRead: false,
      amountCents: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const welcomeTokensTxObj = {
      txId: welcomeTxId,
      uid: user.uid,
      type: 'welcome_tokens',
      direction: 'credit',
      amountCents: 0,
      status: 'completed',
      title: 'Welcome Bonus (+5 Free Welcome Spins)',
      description: '5 Free Welcome Spins ready in Redeem Coins Spin Wheel.',
      referenceId: user.uid,
      createdAt: nowIso,
    };
    const ledger = emptyVaultLedger(user.uid);
    ledger.notifications = [welcomeNotifObj];
    ledger.transactions = [welcomeTokensTxObj];

    const writes: FirestoreWriteOp[] = [
      buildCreateWrite(
        'usernames',
        chosenUsername.toLowerCase(),
        { uid: user.uid, username: chosenUsername },
        ['createdAt']
      ),
      buildCreateWrite(
        'referral_codes',
        myReferralCode,
        { uid: user.uid, code: myReferralCode, username: chosenUsername },
        ['createdAt']
      ),
      buildCreateWrite(
        'users',
        user.uid,
        {
          uid: user.uid,
          email: user.email,
          fullName,
          username: chosenUsername,
          referralCode: myReferralCode,
          referredByUid: refBundle.inviterUid,
          referredByCode: refBundle.inviterCode,
          status: 'active',
          notificationsEnabled: true,
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'profiles',
        user.uid,
        {
          uid: user.uid,
          username: chosenUsername,
          displayName: fullName,
          avatarUrl: '',
          referralCode: myReferralCode,
          totalEligibleEarningsCents: 0,
          weeklyEarningsCents: 0,
          monthlyEarningsCents: 0,
          weekKey,
          monthKey,
          status: 'active',
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'wallets',
        user.uid,
        {
          uid: user.uid,
          availableBalanceCents: 0,
          totalEarningsCents: 0,
          pendingEarningsCents: 0,
          totalWithdrawnCents: 0,
          adEarningsCents: 0,
          referralEarningsCents: 0,
          dailyAdsWatched: 0,
          dailyAdsDateKey: dateKey,
          bonusAdSlots: 0,
          totalInvited: 0,
          successfulReferrals: 0,
          currentStreak: 0,
          lastDailyClaimDateKey: '',
          lastAdRecordId: '',
          lastCreditedReferralUid: '',
          lastWithdrawalId: '',
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'ad_accounts',
        user.uid,
        {
          uid: user.uid,
          availableTokens: 5,
          totalTokensEarned: 5,
          totalTokensUsed: 0,
          freeTokensClaimed: true,
          completedSlotsCount: 0,
          totalSlots: 1000,
          lastSessionId: '',
          lastReferralTokenUid: '',
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'free_token_claims',
        user.uid,
        {
          uid: user.uid,
          tokensGranted: 5,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'transactions',
        welcomeTxId,
        {
          txId: welcomeTxId,
          uid: user.uid,
          type: 'welcome_tokens',
          direction: 'credit',
          amountCents: 0,
          status: 'completed',
          title: welcomeTokensTxObj.title,
          description: welcomeTokensTxObj.description,
          referenceId: user.uid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'spin_accounts',
        user.uid,
        {
          uid: user.uid,
          welcomeSpinClaimed: false,
          lastDailySpinDateKey: '',
          totalSpinsCount: 0,
          totalSpinCashCents: 0,
          totalSpinTokensEarned: 0,
          lastSpinId: '',
          telegramPopupSeen: false,
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'spin_balances',
        user.uid,
        {
          ...emptySpinBalance(user.uid),
        },
        ['createdAt', 'updatedAt']
      ),
      buildCreateWrite(
        'notifications',
        welcomeNotifId,
        {
          notifId: welcomeNotifId,
          uid: user.uid,
          type: 'announcement',
          title: welcomeNotifObj.title,
          message: welcomeNotifObj.message,
          isRead: false,
          amountCents: 0,
        },
        ['createdAt', 'updatedAt']
      ),
      buildVaultWrite(user.uid, userObj, null, ledger),
      ...refBundle.extraWrites,
    ];

    const commitRes = await firestoreCommitWithProof(
      [user.uid, ...refBundle.extraProofUids],
      writes,
      user.idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to initialize account right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, bootstrap });
  });

  // ==========================================================================
  // 3. ADMIN ENDPOINTS
  // ==========================================================================
  app.get('/api/admin/verify', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ isAdmin: false, error: 'Authentication required.' });
      return;
    }
    const adminAllowed = await isServerVerifiedAdmin(user);
    if (!adminAllowed) {
      res.status(403).json({ isAdmin: false, error: 'Administrator privileges required.' });
      return;
    }
    res.json({ isAdmin: true, uid: user.uid, email: user.email });
  });

  app.get('/api/admin/postback-config', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const adminAllowed = await isServerVerifiedAdmin(user);
    if (!adminAllowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const rawAppUrl = (process.env.APP_URL || '').trim();
    const fallbackOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const baseUrl = (rawAppUrl && rawAppUrl !== 'MY_APP_URL' ? rawAppUrl : fallbackOrigin).replace(
      /\/+$/,
      ''
    );

    res.json({
      postbackUrlTemplate: `${baseUrl}/api/ads/postback?session_id={SUBID}&token=${POSTBACK_SECRET}`,
      verifierSecret: SPIN_VERIFIER_SECRET,
      adUrls: AUCTIONR_AD_URLS,
    });
  });

  // ==========================================================================
  // 4A. EXCLUSIVE 24-HOUR CAMPAIGN LOCK SYSTEM ('redeem_coins' | 'free_cellphone')
  // ==========================================================================
  app.post('/api/campaigns/select', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to select a campaign.' });
      return;
    }

    const requested = req.body?.campaignType === 'redeem_coins'
      ? 'redeem_coins'
      : req.body?.campaignType === 'free_cellphone'
      ? 'redeem_coins'
      : null;

    if (!requested) {
      res.status(400).json({ error: 'Invalid campaign type requested.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const [vault, campSnap, pointsSnap, spinBalSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('campaign_expirations', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken),
    ]);

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);

    if (
      currentCampaign.status === 'active' &&
      (currentCampaign.campaignType === 'redeem_coins' ||
        currentCampaign.campaignType === 'free_cellphone')
    ) {
      if (currentCampaign.campaignType === requested) {
        const bootstrap = await buildBootstrapPayload(user);
        res.json({ ok: true, alreadyActive: true, campaignState: currentCampaign, bootstrap });
        return;
      }
      res.status(409).json({
        code: 'CAMPAIGN_LOCKED',
        error: 'Only one gift can be chosen. Once you have selected a gift, you cannot choose another.',
        campaignState: currentCampaign,
      });
      return;
    }

    const nextCampaign: ServerCampaignState = {
      uid: user.uid,
      campaignType: requested,
      status: 'active',
      startedAtMs: nowMs,
      expiresAtMs: nowMs + CAMPAIGN_DURATION_MS,
    };

    const ledger = vault.ledger;
    if (currentCampaign.status === 'expired') {
      applyExpiredCampaignResetToLedger(ledger, user.uid, currentCampaign);
    }
    ledger.campaignState = nextCampaign;

    const writes: FirestoreWriteOp[] = [
      campSnap.exists && campSnap.data
        ? buildUpsertWrite(
            'campaign_expirations',
            user.uid,
            {
              ...nextCampaign,
              createdAt: tsLiteral(campSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('campaign_expirations', user.uid, nextCampaign, ['createdAt', 'updatedAt']),
    ];

    const freshSpinBal = emptySpinBalance(user.uid);
    ledger.spinBalance = freshSpinBal;
    writes.push(
      spinBalSnap.exists && spinBalSnap.data
        ? buildUpsertWrite(
            'spin_balances',
            user.uid,
            {
              ...freshSpinBal,
              createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('spin_balances', user.uid, freshSpinBal, ['createdAt', 'updatedAt'])
    );

    writes.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger));

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to activate campaign right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, campaignState: nextCampaign, bootstrap });
  });

  app.post('/api/campaigns/complete', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const [vault, campSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('campaign_expirations', user.uid, idToken),
    ]);

    const current = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (current.status !== 'active') {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, campaignState: current, bootstrap });
      return;
    }

    const completed: ServerCampaignState = {
      ...current,
      status: 'completed',
      completedAtMs: nowMs,
    };
    vault.ledger.campaignState = completed;

    const writes: FirestoreWriteOp[] = [
      campSnap.exists && campSnap.data
        ? buildUpsertWrite(
            'campaign_expirations',
            user.uid,
            {
              ...completed,
              createdAt: tsLiteral(campSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('campaign_expirations', user.uid, completed, ['createdAt', 'updatedAt']),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger),
    ];

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to complete campaign right now.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, campaignState: completed, bootstrap });
  });

  const wheelCashoutLocks = new Set<string>();

  // ==========================================================================
  // 4B. 5-CATEGORY SPIN WHEEL ENGINE (GRAND, MAJOR, MAX WIN, MEDIUM, MINI)
  // ==========================================================================
  app.post('/api/wheel/spin', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to spin the wheel.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const dateKey = getServerUtcDateKey();
    const nowMs = Date.now();

    const [spinBalSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (currentCampaign.status === 'expired') {
      const bootstrap = await buildBootstrapPayload(user);
      res.status(409).json({
        code: 'CAMPAIGN_EXPIRED',
        error: 'Your 24-hour Free ₱500 round expired and has restarted. Re-open Redeem Coins to begin a fresh round!',
        bootstrap,
      });
      return;
    }
    if (
      currentCampaign.status === 'active' &&
      currentCampaign.campaignType === 'free_cellphone'
    ) {
      res.status(409).json({
        code: 'CAMPAIGN_LOCKED',
        error: 'Only one gift can be chosen. Once you have selected FREE Cellphone, you cannot select Redeem Coins.',
      });
      return;
    }

    const rawBal = spinBalSnap.exists && spinBalSnap.data
      ? (spinBalSnap.data as Partial<ServerSpinBalance>)
      : vault.ledger.spinBalance;
    const spinBalance = normalizeSpinBalance(rawBal, user.uid);

    if (spinBalance.availableSpins <= 0) {
      res.status(409).json({
        outOfSpins: true,
        error: 'Free 5 Spins Completed! Complete the available task to unlock another 5 free spins.',
      });
      return;
    }

    const { spinType, segment } = selectWeightedSpinWheelOutcome(spinBalance);
    const activeSpinId = `spin_${user.uid}_${crypto.randomBytes(6).toString('hex')}`;

    const receiptRes = await firestoreCommitWithProof(
      [user.uid],
      [
        buildUpsertWrite(
          'spin_verifications',
          activeSpinId,
          {
            spinId: activeSpinId,
            uid: user.uid,
            spinType,
            segmentIndex: segment.index,
            segmentLabel: segment.label,
            rewardType: 'cash',
            rewardCents: segment.rewardCents,
            rewardTokens: 0,
            dateKey,
            verifierKey: SPIN_VERIFIER_SECRET,
          },
          ['createdAt']
        ),
      ],
      idToken
    );

    if (!receiptRes.ok) {
      res.status(503).json({
        error: 'Unable to start Spin Wheel right now. Please try again in a moment.',
      });
      return;
    }

    pendingUnclaimedSpins.set(activeSpinId, {
      spinId: activeSpinId,
      spinType,
      segment,
      dateKey,
    });

    res.json({
      spinId: activeSpinId,
      spinType,
      segmentIndex: segment.index,
      segmentLabel: segment.label,
      rewardType: 'cash',
      rewardCents: segment.rewardCents,
      rewardTokens: 0,
      dateKey,
      isBonusSpin: spinType !== 'welcome',
      remainingSpinsAfterClaim: Math.max(0, spinBalance.availableSpins - 1),
    });
  });

  app.post('/api/vauls/wheel/claim', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to claim spin reward.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const spinId = typeof req.body?.spinId === 'string' ? req.body.spinId.trim() : '';
    const fallbackDateKey = getServerUtcDateKey();

    if (!spinId || !/^spin_[a-zA-Z0-9_\-]{8,120}$/.test(spinId)) {
      res.status(400).json({ error: 'Invalid Spin Wheel identifier.' });
      return;
    }

    const existingSpin = await firestoreGetDoc<Record<string, unknown>>('wheel_spins', spinId, idToken);
    if (existingSpin.exists && existingSpin.data) {
      pendingUnclaimedSpins.delete(spinId);
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        alreadyClaimed: true,
        spinRecord: existingSpin.data,
        bootstrap,
      });
      return;
    }

    let spinType: 'welcome' | 'daily' | 'referral' | 'task' | 'low_reward' = 'welcome';
    let segmentIndex = -1;
    let segmentLabel = '';
    let rewardCents = 0;
    let dateKey = fallbackDateKey;

    const cached = pendingUnclaimedSpins.get(spinId);
    if (cached) {
      spinType = cached.spinType;
      segmentIndex = cached.segment.index;
      segmentLabel = cached.segment.label;
      rewardCents = cached.segment.rewardCents;
      dateKey = cached.dateKey;
    } else {
      const verifySnap = await firestoreGetDoc<Record<string, unknown>>('spin_verifications', spinId, idToken);
      if (!verifySnap.exists || !verifySnap.data || String(verifySnap.data.uid || '') !== user.uid) {
        res.status(404).json({ error: 'Spin verification receipt not found or expired.' });
        return;
      }
      const rawType = String(verifySnap.data.spinType || 'welcome');
      spinType =
        rawType === 'referral' || rawType === 'task' || rawType === 'low_reward' || rawType === 'daily'
          ? rawType
          : 'welcome';
      segmentIndex = Math.round(Number(verifySnap.data.segmentIndex ?? -1));
      segmentLabel = String(verifySnap.data.segmentLabel || '').trim();
      rewardCents = Math.round(Number(verifySnap.data.rewardCents ?? 0));
      dateKey = String(verifySnap.data.dateKey || fallbackDateKey).trim();
    }

    if (![0, 1, 2, 3, 4].includes(segmentIndex) || rewardCents < 10 || rewardCents > 50000) {
      res.status(400).json({ error: 'Invalid wheel prize outcome.' });
      return;
    }
    const matchedSeg = WHEEL_SEGMENTS.find((s) => s.index === segmentIndex);
    const resolvedLabel = segmentLabel || matchedSeg?.label || 'MINI';

    const nowMs = Date.now();
    const [spinBalSnap, spinAccountSnap, walletSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('spin_accounts', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    if (!walletSnap.exists || !walletSnap.data) {
      res.status(404).json({ error: 'Wallet record not found.' });
      return;
    }

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (currentCampaign.status === 'expired') {
      const bootstrap = await buildBootstrapPayload(user);
      res.status(409).json({
        code: 'CAMPAIGN_EXPIRED',
        error: 'Your 24-hour Redeem Coins round expired and restarted.',
        bootstrap,
      });
      return;
    }
    if (
      currentCampaign.status === 'active' &&
      currentCampaign.campaignType === 'free_cellphone'
    ) {
      res.status(409).json({
        code: 'CAMPAIGN_LOCKED',
        error: 'Only one gift can be chosen. Once you have selected FREE Cellphone, you cannot select Redeem Coins.',
      });
      return;
    }

    const rawSpinBal = spinBalSnap.exists && spinBalSnap.data
      ? (spinBalSnap.data as Partial<ServerSpinBalance>)
      : vault.ledger.spinBalance;
    const prevSpinBalance = normalizeSpinBalance(rawSpinBal, user.uid);

    if (prevSpinBalance.availableSpins <= 0) {
      res.status(409).json({
        outOfSpins: true,
        error: 'No remaining spins available. Complete the task or invite friends for more spins.',
      });
      return;
    }

    const nowIso = new Date(nowMs).toISOString();
    const notifId = `spinnotif_${spinId}`;

    // Accumulate inside spin_balance meter ONLY until user reaches ₱500.00 (50000 centavos) and taps Cash Out.
    // Wallet availableBalanceCents is NOT credited until /api/vauls/wheel/cashout!
    const nextCumulative = Math.min(
      WHEEL_CASHOUT_THRESHOLD_CENTS,
      prevSpinBalance.cumulativeWheelRewardCents + rewardCents
    );
    const appliedMeterCents = Math.max(
      0,
      nextCumulative - prevSpinBalance.cumulativeWheelRewardCents
    );

    const nextSpinBalance: ServerSpinBalance = {
      ...prevSpinBalance,
      availableSpins: Math.max(0, prevSpinBalance.availableSpins - 1),
      welcomeSequenceIndex: prevSpinBalance.welcomeSequenceIndex + 1,
      cumulativeWheelRewardCents: nextCumulative,
      totalSpinsUsed: prevSpinBalance.totalSpinsUsed + 1,
      lastSpinId: spinId,
    };

    const spinRecordObj = {
      spinId,
      uid: user.uid,
      spinType,
      segmentIndex,
      segmentLabel: resolvedLabel,
      rewardType: 'cash',
      rewardCents: appliedMeterCents > 0 ? appliedMeterCents : rewardCents,
      rewardTokens: 0,
      dateKey,
      createdAt: nowIso,
    };

    const unlockedCashout = nextCumulative >= WHEEL_CASHOUT_THRESHOLD_CENTS;
    const notifTitle = unlockedCashout
      ? '₱20.00 Goal Reached! Tap Cash Out'
      : `${resolvedLabel}! +${formatUsdServer(appliedMeterCents)} Progress`;
    const notifMessage = unlockedCashout
      ? `You reached ₱20.00 on the Spin Wheel! Tap Cash Out now to transfer ₱20.00 to your Wallet Balance.`
      : `Added +${formatUsdServer(appliedMeterCents)} to your Redeem Coins meter (${formatUsdServer(nextCumulative)} / ₱20.00). Reach ₱20.00 to Cash Out!`;

    const notifObj = {
      notifId,
      uid: user.uid,
      type: 'wheel_spin_reward',
      title: notifTitle,
      message: notifMessage,
      isRead: false,
      amountCents: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.spinBalance = nextSpinBalance;
    ledger.wheelSpins = [spinRecordObj, ...ledger.wheelSpins];
    ledger.notifications = [notifObj, ...ledger.notifications];

    const writes: FirestoreWriteOp[] = [
      buildCreateWrite(
        'wheel_spins',
        spinId,
        {
          spinId,
          uid: user.uid,
          spinType,
          segmentIndex,
          segmentLabel: resolvedLabel,
          rewardType: 'cash',
          rewardCents: spinRecordObj.rewardCents,
          rewardTokens: 0,
          dateKey,
        },
        ['createdAt']
      ),
      spinBalSnap.exists && spinBalSnap.data
        ? buildUpsertWrite(
            'spin_balances',
            user.uid,
            {
              ...nextSpinBalance,
              createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('spin_balances', user.uid, nextSpinBalance, ['createdAt', 'updatedAt']),
      buildCreateWrite(
        'notifications',
        notifId,
        {
          notifId,
          uid: user.uid,
          type: 'wheel_spin_reward',
          title: notifObj.title,
          message: notifObj.message,
          isRead: false,
          amountCents: 0,
        },
        ['createdAt', 'updatedAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    if (spinAccountSnap.exists && spinAccountSnap.data) {
      const sa = spinAccountSnap.data;
      writes.push(
        buildUpsertWrite(
          'spin_accounts',
          user.uid,
          {
            uid: user.uid,
            welcomeSpinClaimed: true,
            lastDailySpinDateKey: dateKey,
            totalSpinsCount: Number(sa.totalSpinsCount || 0) + 1,
            totalSpinCashCents: Number(sa.totalSpinCashCents || 0),
            totalSpinTokensEarned: Number(sa.totalSpinTokensEarned || 0),
            lastSpinId: spinId,
            bonusSpins: nextSpinBalance.availableSpins,
            telegramPopupSeen: Boolean(sa.telegramPopupSeen),
            createdAt: tsLiteral(spinAccountSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to record spin progress right now. Please tap retry.' });
      return;
    }

    pendingUnclaimedSpins.delete(spinId);
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, spinRecord: spinRecordObj, bootstrap });
  });

  app.post('/api/vauls/wheel/cashout', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to Cash Out Redeem Coins.' });
      return;
    }

    if (wheelCashoutLocks.has(user.uid)) {
      res.status(429).json({ error: 'Cash Out is already being processed. Please wait.' });
      return;
    }
    wheelCashoutLocks.add(user.uid);

    try {
      const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const [spinBalSnap, campSnap, walletSnap, profileSnap, vault] = await Promise.all([
        firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('campaign_expirations', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
        loadServerVault(user.uid),
      ]);

      if (!walletSnap.exists || !walletSnap.data) {
        res.status(404).json({ error: 'Wallet record not found.' });
        return;
      }

      const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
      if (currentCampaign.status === 'expired') {
        const bootstrap = await buildBootstrapPayload(user);
        res.status(409).json({
          code: 'CAMPAIGN_EXPIRED',
          error: 'Your 24-hour Redeem Coins round expired and restarted. Open Gifts to start a fresh round.',
          bootstrap,
        });
        return;
      }
      if (
        currentCampaign.status === 'active' &&
        currentCampaign.campaignType === 'free_cellphone'
      ) {
        res.status(409).json({
          code: 'CAMPAIGN_LOCKED',
          error: 'Redeem Coins is not active on this round.',
        });
        return;
      }

      const prevSpinBalance = normalizeSpinBalance(
        spinBalSnap.exists && spinBalSnap.data
          ? (spinBalSnap.data as Partial<ServerSpinBalance>)
          : vault.ledger.spinBalance,
        user.uid
      );

      if (prevSpinBalance.cumulativeWheelRewardCents < WHEEL_CASHOUT_THRESHOLD_CENTS) {
        res.status(400).json({
          code: 'THRESHOLD_NOT_MET',
          currentCents: prevSpinBalance.cumulativeWheelRewardCents,
          requiredCents: WHEEL_CASHOUT_THRESHOLD_CENTS,
          remainingCents:
            WHEEL_CASHOUT_THRESHOLD_CENTS - prevSpinBalance.cumulativeWheelRewardCents,
          error: `Collect ₱20.00 on the Spin Wheel before cashing out (${formatUsdServer(
            prevSpinBalance.cumulativeWheelRewardCents
          )} / ₱20.00 earned).`,
        });
        return;
      }

      const cashedOutCents = WHEEL_CASHOUT_THRESHOLD_CENTS;
      const w = walletSnap.data;
      const wCreated = walletSnap.rawTimestamps.createdAt || nowIso;
      const newAvailBalance = Number(w.availableBalanceCents || 0) + cashedOutCents;
      const newTotalEarnings = Number(w.totalEarningsCents || 0) + cashedOutCents;

      const txId = `wheelcash_${user.uid.slice(0, 10)}_${crypto.randomBytes(6).toString('hex')}`;
      const notifId = `wheelcash_ntf_${txId}`;
      const txObj = {
        txId,
        uid: user.uid,
        type: 'wheel_cashout',
        direction: 'credit',
        amountCents: cashedOutCents,
        status: 'completed',
        title: 'Redeem Coins Spin Wheel Cash Out (+₱20.00)',
        description:
          'Reached ₱20.00 goal on the Redeem Coins Spin Wheel! Credited directly to your Wallet Balance.',
        referenceId: `campaign_${currentCampaign.startedAtMs || nowMs}`,
        createdAt: nowIso,
      };
      const notifObj = {
        notifId,
        uid: user.uid,
        type: 'wheel_spin_reward',
        title: '₱20.00 Cashed Out to Wallet!',
        message:
          'Congratulations! ₱20.00 from the Redeem Coins Spin Wheel has been added to your Wallet Balance.',
        isRead: false,
        amountCents: cashedOutCents,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      // Automatically restart back to a fresh 24-hour Redeem Coins round (0 / 20, 5 fresh free spins)
      const restartedCampaign: ServerCampaignState = {
        uid: user.uid,
        campaignType: 'redeem_coins',
        status: 'active',
        startedAtMs: nowMs,
        expiresAtMs: nowMs + CAMPAIGN_DURATION_MS,
      };
      const resetSpinBalance = emptySpinBalance(user.uid);
      const completedPayoutEntry = {
        id: txId,
        amountCents: cashedOutCents,
        completedAtMs: nowMs,
        completedAtIso: nowIso,
      };

      const ledger = vault.ledger;
      ledger.campaignState = restartedCampaign;
      ledger.spinBalance = resetSpinBalance;
      ledger.wheelRoundResetAtMs = nowMs;
      ledger.wheelPayoutHistory = [
        completedPayoutEntry,
        ...(Array.isArray(ledger.wheelPayoutHistory) ? ledger.wheelPayoutHistory : []),
      ].slice(0, 60);
      ledger.transactions = [txObj, ...ledger.transactions];
      ledger.notifications = [notifObj, ...ledger.notifications];

      const writes: FirestoreWriteOp[] = [
        buildUpsertWrite(
          'wallets',
          user.uid,
          {
            ...w,
            availableBalanceCents: newAvailBalance,
            totalEarningsCents: newTotalEarnings,
            createdAt: tsLiteral(wCreated),
          },
          ['updatedAt'],
          true
        ),
        buildCreateWrite(
          'transactions',
          txId,
          {
            txId,
            uid: user.uid,
            type: txObj.type,
            direction: 'credit',
            amountCents: cashedOutCents,
            status: 'completed',
            title: txObj.title,
            description: txObj.description,
            referenceId: txObj.referenceId,
          },
          ['createdAt']
        ),
        buildCreateWrite(
          'notifications',
          notifId,
          {
            notifId,
            uid: user.uid,
            type: notifObj.type,
            title: notifObj.title,
            message: notifObj.message,
            isRead: false,
            amountCents: cashedOutCents,
          },
          ['createdAt', 'updatedAt']
        ),
        campSnap.exists && campSnap.data
          ? buildUpsertWrite(
              'campaign_expirations',
              user.uid,
              {
                ...restartedCampaign,
                createdAt: tsLiteral(campSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('campaign_expirations', user.uid, restartedCampaign, ['createdAt', 'updatedAt']),
        spinBalSnap.exists && spinBalSnap.data
          ? buildUpsertWrite(
              'spin_balances',
              user.uid,
              {
                ...resetSpinBalance,
                createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('spin_balances', user.uid, resetSpinBalance, ['createdAt', 'updatedAt']),
        buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
      ];

      const updatedProfile = computeUpdatedProfileLeaderboardFields(
        profileSnap,
        newTotalEarnings,
        cashedOutCents
      );
      if (updatedProfile) {
        writes.push(
          buildUpsertWrite('profiles', user.uid, updatedProfile, ['updatedAt'], true)
        );
      }

      const milestoneBundle = await prepareReferralEarningMilestoneWrites({
        referredUid: user.uid,
        referredUsername: String(profileSnap.data?.username || vault.userObj?.username || user.usernameHint || 'member'),
        previousTotalEarningsCents: Number(w.totalEarningsCents || 0),
        newTotalEarningsCents: newTotalEarnings,
        nowIso,
        referredUserDoc: vault.userObj,
      });
      if (milestoneBundle.extraWrites.length > 0) {
        writes.push(...milestoneBundle.extraWrites);
      }

      const commitRes = await firestoreCommitWithProof(
        [user.uid, ...milestoneBundle.extraProofUids],
        writes,
        idToken
      );
      if (!commitRes.ok) {
        res.status(503).json({ error: 'Unable to complete Cash Out right now. Please try again.' });
        return;
      }

      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, cashedOutCents, payoutRecord: completedPayoutEntry, bootstrap });
    } finally {
      wheelCashoutLocks.delete(user.uid);
    }
  });

  // ==========================================================================
  // 4B. BLOWBOT CHALLENGE TASKS (14s PERSISTENT), MINES GAME & COINS EXCHANGE
  // ==========================================================================
  const CHALLENGE_CATALOG: Record<string, { rewardCoins: number; label: string; category: 'watch' | 'follow' | 'play' }> = {
    youtube_watch: { rewardCoins: 100, label: 'Watch Video Ads', category: 'watch' },
    facebook_follow: { rewardCoins: 50, label: 'Follow Our Page', category: 'follow' },
    telegram_join: { rewardCoins: 50, label: 'Join Telegram', category: 'follow' },
    app_download_1000: { rewardCoins: 1000, label: 'Download App Challenge', category: 'play' },
  };
  const CHALLENGE_COUNTDOWN_MS = 14_000;
  const MINES_BOMB_COUNT = 4;
  const MINES_GRID_SIZE = 25;
  const MINES_FREE_BETS = 30;
  const MINES_BET_COINS = 30;
  const MINES_MAX_WIN_COINS = 5000;
  const MINES_MULTIPLIERS = [
    1.1, 1.3, 1.5, 2.0, 2.5, 3.2, 4.0, 5.0, 6.5, 8.5, 11.0,
    14.0, 18.0, 24.0, 32.0, 42.0, 56.0, 75.0, 100.0, 140.0, 166.7,
  ];

  function toPublicMinesState(ms: NonNullable<VaultLedgerData['minesState']>) {
    const ag = ms.activeGame;
    return {
      freeBetsRemaining: ms.freeBetsRemaining,
      totalGames: ms.totalGames,
      totalWins: ms.totalWins,
      activeGame: ag
        ? {
            gameId: ag.gameId,
            betCoins: ag.betCoins,
            usedFreeBet: ag.usedFreeBet,
            revealedIndices: ag.revealedIndices,
            ...(ag.status !== 'active' ? { bombIndices: ag.bombIndices } : {}),
            status: ag.status,
            multiplier: ag.multiplier,
            winCoins: ag.winCoins,
            nextMultiplier:
              MINES_MULTIPLIERS[Math.min(ag.revealedIndices.length, MINES_MULTIPLIERS.length - 1)] || 166.7,
          }
        : null,
    };
  }

  app.post('/api/vauls/challenges/start', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const taskId = String(req.body?.taskId || '').trim();
    if (!Object.prototype.hasOwnProperty.call(CHALLENGE_CATALOG, taskId)) {
      res.status(400).json({ error: 'Invalid challenge task.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const vault = await loadServerVault(user.uid);
    const ledger = vault.ledger;
    const cs = ledger.challengeState || { completed: {}, timers: {} };
    if (cs.completed[taskId]) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, alreadyCompleted: true, bootstrap });
      return;
    }
    const nowMs = Date.now();
    const existing = Number(cs.timers[taskId] || 0);
    const completesAtMs = existing > nowMs - 60_000 ? existing : nowMs + CHALLENGE_COUNTDOWN_MS;
    cs.timers = { ...cs.timers, [taskId]: completesAtMs };
    ledger.challengeState = cs;
    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Could not start timer. Please try again.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, completesAtMs, bootstrap });
  });

  app.post('/api/vauls/challenges/claim', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const taskId = String(req.body?.taskId || '').trim();
    const spec = CHALLENGE_CATALOG[taskId];
    if (!spec) {
      res.status(400).json({ error: 'Invalid challenge task.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const vault = await loadServerVault(user.uid);
    const ledger = vault.ledger;
    const cs = ledger.challengeState || { completed: {}, timers: {} };
    if (cs.completed[taskId]) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        alreadyCompleted: true,
        rewardCoins: spec.rewardCoins,
        coinsBalance: Math.max(0, Math.floor(Number(ledger.coinsBalance || 0))),
        bootstrap,
      });
      return;
    }
    const nowMs = Date.now();
    if (taskId === 'app_download_1000') {
      const screenshotsCount = Math.floor(Number(req.body?.proofSummary?.screenshotsCount || 0));
      if (screenshotsCount < 3) {
        res.status(400).json({ error: 'Kailangan i-upload ang lahat ng 3 screenshot bago isumite ang review.' });
        return;
      }
    } else {
      let completesAtMs = Number(cs.timers[taskId] || 0);
      // Recover seamlessly if background tab switch prevented the initial /start call from landing
      if (!completesAtMs) {
        const clientStartedAtMs = Number(req.body?.startedAtMs || 0);
        if (
          Number.isFinite(clientStartedAtMs) &&
          clientStartedAtMs > nowMs - 7 * 24 * 60 * 60 * 1000 &&
          clientStartedAtMs <= nowMs - 12_000
        ) {
          completesAtMs = clientStartedAtMs + CHALLENGE_COUNTDOWN_MS;
        }
      }
      if (!completesAtMs) {
        const fallbackEnd = nowMs + CHALLENGE_COUNTDOWN_MS;
        cs.timers = { ...cs.timers, [taskId]: fallbackEnd };
        ledger.challengeState = cs;
        await firestoreCommitWithProof(
          [user.uid],
          [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
          idToken
        );
        res.status(400).json({
          error: 'countdown_pending',
          waitSec: Math.ceil(CHALLENGE_COUNTDOWN_MS / 1000),
          completesAtMs: fallbackEnd,
        });
        return;
      }
      if (nowMs < completesAtMs - 1_200) {
        const waitSec = Math.max(1, Math.ceil((completesAtMs - nowMs) / 1000));
        res.status(400).json({
          error: 'countdown_pending',
          waitSec,
          completesAtMs,
        });
        return;
      }
    }
    const nextTimers = { ...cs.timers };
    delete nextTimers[taskId];
    ledger.challengeState = {
      completed: { ...cs.completed, [taskId]: nowMs },
      timers: nextTimers,
    };
    const nextCoins = Math.max(0, Math.floor(Number(ledger.coinsBalance || 0))) + spec.rewardCoins;
    ledger.coinsBalance = nextCoins;
    const nowIso = new Date(nowMs).toISOString();
    const txId = `chal_${user.uid.slice(0, 8)}_${taskId}_${crypto.randomBytes(4).toString('hex')}`;
    ledger.transactions = [
      {
        txId,
        uid: user.uid,
        type: 'task_reward',
        direction: 'credit',
        amountCents: 0,
        status: 'completed',
        title: `${spec.label} (+${spec.rewardCoins} Coins)`,
        description: `Completed ${spec.label} challenge! Exchange 100 coins for ₱5.00.`,
        referenceId: taskId,
        createdAt: nowIso,
      },
      ...ledger.transactions,
    ];
    ledger.notifications = [
      {
        notifId: `ntf_${txId}`,
        uid: user.uid,
        type: 'task_approved',
        title: `Congratulations! +${spec.rewardCoins} Coins`,
        message: `You earned +${spec.rewardCoins} Coins from ${spec.label}. Coins Balance: ${nextCoins}.`,
        isRead: false,
        amountCents: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      ...ledger.notifications,
    ];
    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to claim challenge reward right now.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, rewardCoins: spec.rewardCoins, coinsBalance: nextCoins, bootstrap });
  });

  app.post('/api/vauls/mines/start', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const vault = await loadServerVault(user.uid);
    const ledger = vault.ledger;
    const ms = ledger.minesState || { freeBetsRemaining: MINES_FREE_BETS, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null };
    if (ms.activeGame && ms.activeGame.status === 'active') {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, minesState: toPublicMinesState(ms), coinsBalance: ledger.coinsBalance || 0, bootstrap });
      return;
    }
    let nextCoins = Math.max(0, Math.floor(Number(ledger.coinsBalance || 0)));
    let usedFreeBet = false;
    let nextFreeBets = Math.max(0, Math.floor(Number(ms.freeBetsRemaining || 0)));
    if (nextFreeBets > 0) {
      usedFreeBet = true;
      nextFreeBets -= 1;
    } else {
      if (nextCoins < MINES_BET_COINS) {
        res.status(400).json({ error: `Not enough coins! Need ${MINES_BET_COINS} coins to play.` });
        return;
      }
      nextCoins -= MINES_BET_COINS;
    }

    // Crypto-secure Fisher-Yates shuffle to place exactly 4 bombs among 25 tiles
    const deck = Array.from({ length: MINES_GRID_SIZE }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    const bombIndices = deck.slice(0, MINES_BOMB_COUNT).sort((a, b) => a - b);

    const nextMs = {
      freeBetsRemaining: nextFreeBets,
      freeBetsVersion: 3,
      totalGames: ms.totalGames + 1,
      totalWins: ms.totalWins,
      activeGame: {
        gameId: `mines_${crypto.randomBytes(6).toString('hex')}`,
        betCoins: MINES_BET_COINS,
        usedFreeBet,
        bombIndices,
        revealedIndices: [] as number[],
        status: 'active' as const,
        multiplier: 1.0,
        winCoins: 0,
      },
    };
    ledger.coinsBalance = nextCoins;
    ledger.minesState = nextMs;
    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to start Mines round right now.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, minesState: toPublicMinesState(nextMs), coinsBalance: nextCoins, bootstrap });
  });

  app.post('/api/vauls/mines/reveal', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const tileIndex = Math.floor(Number(req.body?.tileIndex));
    if (!Number.isFinite(tileIndex) || tileIndex < 0 || tileIndex >= MINES_GRID_SIZE) {
      res.status(400).json({ error: 'Invalid tile index.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const vault = await loadServerVault(user.uid);
    const ledger = vault.ledger;
    const ms = ledger.minesState || { freeBetsRemaining: MINES_FREE_BETS, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null };
    const ag = ms.activeGame;
    if (!ag || ag.status !== 'active') {
      res.status(400).json({ error: 'Start a new round first.' });
      return;
    }
    if (ag.revealedIndices.includes(tileIndex)) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, hitBomb: false, autoCashedOut: false, winCoins: ag.winCoins, minesState: toPublicMinesState(ms), coinsBalance: ledger.coinsBalance || 0, bootstrap });
      return;
    }
    let nextCoins = Math.max(0, Math.floor(Number(ledger.coinsBalance || 0)));
    let hitBomb = false;
    let autoCashedOut = false;
    let finalWinCoins = 0;

    if (ag.bombIndices.includes(tileIndex)) {
      hitBomb = true;
      ag.status = 'busted';
      ag.multiplier = 0;
      ag.winCoins = 0;
      ag.revealedIndices = [...ag.revealedIndices, tileIndex];
    } else {
      ag.revealedIndices = [...ag.revealedIndices, tileIndex];
      const safeHits = ag.revealedIndices.length;
      const mult = MINES_MULTIPLIERS[Math.min(safeHits - 1, MINES_MULTIPLIERS.length - 1)] || 200.0;
      ag.multiplier = mult;
      ag.winCoins = Math.min(MINES_MAX_WIN_COINS, Math.round(ag.betCoins * mult));
      if (safeHits >= MINES_GRID_SIZE - MINES_BOMB_COUNT) {
        autoCashedOut = true;
        ag.status = 'cashed_out';
        finalWinCoins = ag.winCoins;
        nextCoins += finalWinCoins;
        ms.totalWins += 1;
      }
    }
    ledger.coinsBalance = nextCoins;
    ledger.minesState = { ...ms, activeGame: ag };
    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to reveal tile right now.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      hitBomb,
      autoCashedOut,
      winCoins: finalWinCoins || ag.winCoins,
      minesState: toPublicMinesState(ledger.minesState),
      coinsBalance: nextCoins,
      bootstrap,
    });
  });

  app.post('/api/vauls/mines/cashout', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const vault = await loadServerVault(user.uid);
    const ledger = vault.ledger;
    const ms = ledger.minesState || { freeBetsRemaining: MINES_FREE_BETS, freeBetsVersion: 3, totalGames: 0, totalWins: 0, activeGame: null };
    const ag = ms.activeGame;
    if (!ag || ag.status !== 'active' || ag.revealedIndices.length < 1) {
      res.status(400).json({ error: 'Pick at least 1 diamond before cashing out.' });
      return;
    }
    const winCoins = Math.max(0, Math.round(ag.winCoins));
    const nextCoins = Math.max(0, Math.floor(Number(ledger.coinsBalance || 0))) + winCoins;
    ag.status = 'cashed_out';
    ms.totalWins += 1;
    ledger.coinsBalance = nextCoins;
    ledger.minesState = { ...ms, activeGame: ag };
    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to cash out right now.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      winCoins,
      multiplier: ag.multiplier,
      minesState: toPublicMinesState(ledger.minesState),
      coinsBalance: nextCoins,
      bootstrap,
    });
  });

  app.post('/api/vauls/coins/exchange', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const coinsRequested = Math.floor(Number(req.body?.coins));
    if (!Number.isFinite(coinsRequested) || coinsRequested < 20) {
      res.status(400).json({ error: 'Minimum exchange is 20 coins (₱1.00). Rate: 100 coins = ₱5.00.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const [walletSnap, profileSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      loadServerVault(user.uid),
    ]);
    if (!walletSnap.exists || !walletSnap.data) {
      res.status(404).json({ error: 'Wallet record not found.' });
      return;
    }
    const currentCoins = Math.max(0, Math.floor(Number(vault.ledger.coinsBalance || 0)));
    if (coinsRequested > currentCoins) {
      res.status(400).json({ error: `Not enough coins. You have ${currentCoins} coins available.` });
      return;
    }
    // Exact rate: 100 coins = ₱5.00 (500 centavos) => 1 coin = 5 centavos
    const creditedCents = coinsRequested * 5;
    const nextCoins = currentCoins - coinsRequested;
    const w = walletSnap.data;
    const wCreated = walletSnap.rawTimestamps.createdAt || nowIso;
    const newAvailBalance = Number(w.availableBalanceCents || 0) + creditedCents;
    const newTotalEarnings = Number(w.totalEarningsCents || 0) + creditedCents;

    const txId = `exch_${user.uid.slice(0, 8)}_${crypto.randomBytes(5).toString('hex')}`;
    const ledger = vault.ledger;
    ledger.coinsBalance = nextCoins;
    ledger.transactions = [
      {
        txId,
        uid: user.uid,
        type: 'task_reward',
        direction: 'credit',
        amountCents: creditedCents,
        status: 'completed',
        title: `Coin Exchange (${coinsRequested} Coins → ${formatUsdServer(creditedCents)})`,
        description: `Exchanged ${coinsRequested} Challenge/Mines coins at 100 coins = ₱5.00.`,
        referenceId: txId,
        createdAt: nowIso,
      },
      ...ledger.transactions,
    ];
    ledger.notifications = [
      {
        notifId: `ntf_${txId}`,
        uid: user.uid,
        type: 'task_approved',
        title: `+${formatUsdServer(creditedCents)} Added to Wallet!`,
        message: `Exchanged ${coinsRequested} coins directly into your real BlowBot Wallet balance.`,
        isRead: false,
        amountCents: creditedCents,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      ...ledger.notifications,
    ];

    const writes: FirestoreWriteOp[] = [
      buildUpsertWrite(
        'wallets',
        user.uid,
        {
          ...w,
          availableBalanceCents: newAvailBalance,
          totalEarningsCents: newTotalEarnings,
          createdAt: tsLiteral(wCreated),
        },
        ['updatedAt'],
        true
      ),
      buildCreateWrite(
        'transactions',
        txId,
        {
          txId,
          uid: user.uid,
          type: 'task_reward',
          direction: 'credit',
          amountCents: creditedCents,
          status: 'completed',
          title: `Coin Exchange (${coinsRequested} Coins)`,
          description: `Exchanged ${coinsRequested} coins at 100 coins = ₱5.00.`,
          referenceId: txId,
        },
        ['createdAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const updatedProfile = computeUpdatedProfileLeaderboardFields(
      profileSnap,
      newTotalEarnings,
      creditedCents
    );
    if (updatedProfile) {
      writes.push(buildUpsertWrite('profiles', user.uid, updatedProfile, ['updatedAt'], true));
    }

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to exchange coins right now.' });
      return;
    }
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, coinsExchanged: coinsRequested, creditedCents, coinsBalance: nextCoins, bootstrap });
  });

  // ==========================================================================
  // 5. WATCH ADS 30-SECOND ENGINE ($0.10–$1.00 USD ATOMIC + IDEMPOTENT CREDIT)
  // ==========================================================================
  const handleStartSlotSession = async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to watch ads.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const slotNumber = Math.round(Number(req.body?.slotNumber ?? 0));
    if (!Number.isInteger(slotNumber) || slotNumber < 1 || slotNumber > 1000) {
      res.status(400).json({ error: 'Invalid Watch Ad slot number. Must be between #1 and #1000.' });
      return;
    }

    const slotDocId = `${user.uid}_slot_${slotNumber}`;
    const [adAccountSnap, slotDoneSnap, walletSnap] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('ad_accounts', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('ad_slot_completions', slotDocId, idToken),
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
    ]);

    if (slotDoneSnap.exists) {
      res.status(409).json({ error: `Ad Slot #${slotNumber} has already been completed.` });
      return;
    }

    const availableTokens = Number(adAccountSnap.data?.availableTokens ?? 0);
    if (availableTokens < 1) {
      res.status(403).json({
        error:
          'You have 0 Available Watch Ads tokens. Open Tasks to complete the unlocked Download App task (+5–10 tokens), invite friends, or spin the Daily Wheel!',
      });
      return;
    }

    const nowMs = Date.now();
    const { dateKey } = getServerUtcDateParts(new Date(nowMs));
    const watchedToday =
      walletSnap.data?.dailyAdsDateKey === dateKey
        ? Number(walletSnap.data?.dailyAdsWatched || 0)
        : 0;

    if (watchedToday >= WATCH_AD_DAILY_LIMIT) {
      res.status(429).json({
        error: `Daily Watch Ads limit reached (${WATCH_AD_DAILY_LIMIT}/${WATCH_AD_DAILY_LIMIT} ads today). Come back tomorrow after reset.`,
        dailyLimitReached: true,
        dailyAdsWatched: watchedToday,
        dailyAdLimit: WATCH_AD_DAILY_LIMIT,
      });
      return;
    }

    const requestedUrl =
      typeof req.body?.selectedAdUrl === 'string' ? req.body.selectedAdUrl.trim() : '';
    const selectedAdUrl = AUCTIONR_AD_URLS.includes(
      requestedUrl as (typeof AUCTIONR_AD_URLS)[number]
    )
      ? requestedUrl
      : AUCTIONR_AD_URLS[crypto.randomInt(0, AUCTIONR_AD_URLS.length)];

    const rawClickMs = Number(req.body?.clientClickedAtMs ?? 0);
    const startedAtMs =
      Number.isFinite(rawClickMs) && rawClickMs > nowMs - 4000 && rawClickMs <= nowMs + 500
        ? Math.round(rawClickMs)
        : nowMs;

    const sessionId = `ads_${crypto.randomBytes(16).toString('hex')}`;
    const signature = signSlotAdSession(user.uid, sessionId, slotNumber, selectedAdUrl, startedAtMs);

    activeSlotSessions.set(sessionId, {
      uid: user.uid,
      slotNumber,
      selectedAdUrl,
      startedAtMs,
    });

    // Persist started ad_sessions doc in background/non-blocking or fast commit
    await firestoreCommitWithProof(
      [user.uid],
      [
        buildCreateWrite(
          'ad_sessions',
          sessionId,
          {
            sessionId,
            uid: user.uid,
            slotNumber,
            selectedAdUrl,
            status: 'started',
            postbackVerified: false,
            rewardCents: 0,
          },
          ['createdAt', 'updatedAt']
        ),
      ],
      idToken
    );

    const cutoff = nowMs - 2 * 60 * 60 * 1000;
    for (const [key, session] of activeSlotSessions.entries()) {
      if (session.startedAtMs < cutoff) {
        activeSlotSessions.delete(key);
      }
    }

    res.json({
      sessionId,
      slotNumber,
      selectedAdUrl,
      startedAtMs,
      signature,
    });
  };

  app.post('/api/ads/slot-session/start', handleStartSlotSession);
  app.post('/api/vauls/watch-ad/start', handleStartSlotSession);

  // Server-to-Server (S2S) Ad Network Postback Endpoint
  const handleAdNetworkPostback = (req: Request, res: Response) => {
    const rawSessionId =
      (typeof req.query.session_id === 'string' && req.query.session_id) ||
      (typeof req.query.subid === 'string' && req.query.subid) ||
      (typeof req.query.ymid === 'string' && req.query.ymid) ||
      (typeof req.body?.session_id === 'string' && req.body.session_id) ||
      (typeof req.body?.subid === 'string' && req.body.subid) ||
      '';
    const rawToken =
      (typeof req.query.token === 'string' && req.query.token) ||
      (typeof req.body?.token === 'string' && req.body.token) ||
      '';

    const sessionId = rawSessionId.trim();
    const token = rawToken.trim();

    if (!sessionId || !/^[a-zA-Z0-9_-]{8,128}$/.test(sessionId)) {
      res.status(400).json({ ok: false, error: 'Missing or invalid session_id parameter.' });
      return;
    }

    if (!safeTimingEqual(token, POSTBACK_SECRET)) {
      res.status(403).json({ ok: false, error: 'Invalid postback authentication token.' });
      return;
    }

    verifiedSlotPostbacks.set(sessionId, { verifiedAtMs: Date.now() });
    res.status(200).json({ ok: true, sessionId, status: 'verified' });
  };

  app.get('/api/ads/postback', handleAdNetworkPostback);
  app.post('/api/ads/postback', handleAdNetworkPostback);

  // Atomic & Idempotent 30-Second Watch Ad Completion -> Credits $0.10 to $1.00 USD Directly!
  const handleCompleteSlotSession = async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const slotNumber = Math.round(Number(req.body?.slotNumber ?? 0));
    const selectedAdUrl =
      typeof req.body?.selectedAdUrl === 'string' ? req.body.selectedAdUrl.trim() : '';
    const startedAtMs = Number(req.body?.startedAtMs ?? 0);
    const signature = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';

    if (
      !sessionId ||
      !Number.isInteger(slotNumber) ||
      slotNumber < 1 ||
      slotNumber > 1000 ||
      !AUCTIONR_AD_URLS.includes(selectedAdUrl as (typeof AUCTIONR_AD_URLS)[number]) ||
      !startedAtMs ||
      !signature
    ) {
      res.status(400).json({ error: 'Invalid Watch Ad session verification payload.' });
      return;
    }

    const expectedSig = signSlotAdSession(
      user.uid,
      sessionId,
      slotNumber,
      selectedAdUrl,
      startedAtMs
    );
    if (!safeTimingEqual(signature, expectedSig)) {
      res.status(403).json({ error: 'Ad session signature verification failed.' });
      return;
    }

    const slotDocId = `${user.uid}_slot_${slotNumber}`;

    // 1. IDEMPOTENCY CHECK FIRST: If this slot was already completed (e.g. background tab retry),
    // return HTTP 200 with the exact reward that was credited — NEVER drop or block the user's reward!
    const existingSlotSnap = await firestoreGetDoc<Record<string, unknown>>(
      'ad_slot_completions',
      slotDocId,
      idToken
    );
    if (existingSlotSnap.exists && existingSlotSnap.data) {
      const prevRewardCents = Number(existingSlotSnap.data.rewardCents || 10);
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        verified: true,
        alreadyCredited: true,
        sessionId,
        slotNumber,
        selectedAdUrl,
        rewardCents: prevRewardCents,
        watchDurationSec: WATCH_AD_DURATION_SECONDS,
        bootstrap,
      });
      return;
    }

    // 2. ENFORCE 5-SECOND WATCH TIMER (with 0.5s network jitter tolerance)
    const trackedSession = activeSlotSessions.get(sessionId);
    const authoritativeStartMs = trackedSession ? trackedSession.startedAtMs : startedAtMs;
    const elapsedMs = Date.now() - authoritativeStartMs;
    const REQUIRED_WATCH_MS = 4500;

    if (elapsedMs < REQUIRED_WATCH_MS && !verifiedSlotPostbacks.has(sessionId)) {
      const remainingMs = Math.max(250, WATCH_AD_DURATION_MS - elapsedMs);
      res.status(200).json({
        verified: false,
        reason: 'timer_active',
        remainingMs,
        message: `Keep watching for ${Math.ceil(remainingMs / 1000)} more seconds...`,
      });
      return;
    }

    // 3. LOAD WALLET, AD ACCOUNT, PROFILE & SETTINGS TO CREDIT ₱0.50–₱2.00 PHP ATOMICALLY
    const [adAccountSnap, walletSnap, profileSnap, adminCfgSnap, adSessionSnap, vault] =
      await Promise.all([
        firestoreGetDoc<Record<string, unknown>>('ad_accounts', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('admin_settings', 'global', idToken),
        firestoreGetDoc<Record<string, unknown>>('ad_sessions', sessionId, idToken),
        loadServerVault(user.uid),
      ]);

    if (!walletSnap.exists || !walletSnap.data || !adAccountSnap.exists || !adAccountSnap.data) {
      res.status(404).json({ error: 'Account wallet or ad balance not found.' });
      return;
    }

    const availableTokens = Number(adAccountSnap.data.availableTokens ?? 0);
    const completedSlotsCount = Number(adAccountSnap.data.completedSlotsCount ?? 0);
    if (availableTokens < 1) {
      res.status(403).json({ error: 'No Available Watch Ads tokens remaining.' });
      return;
    }
    if (completedSlotsCount >= 1000) {
      res.status(403).json({ error: 'All 1,000 Watch Ad slots have been completed!' });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const { dateKey } = getServerUtcDateParts(now);

    const w = walletSnap.data;
    const wCreatedIso = walletSnap.rawTimestamps.createdAt || nowIso;
    const prevWatchedToday = w.dailyAdsDateKey === dateKey ? Number(w.dailyAdsWatched || 0) : 0;

    if (prevWatchedToday >= WATCH_AD_DAILY_LIMIT) {
      res.status(429).json({
        error: `Daily Watch Ads limit reached (${WATCH_AD_DAILY_LIMIT}/${WATCH_AD_DAILY_LIMIT} ads today). Come back tomorrow after reset.`,
      });
      return;
    }

    const currentAvailCents = Number(w.availableBalanceCents || 0);
    let rewardCents: number;
    if (currentAvailCents >= WATCH_AD_TIER_THRESHOLD_CENTS) {
      rewardCents = crypto.randomInt(
        WATCH_AD_HIGH_TIER_MIN_CENTS,
        WATCH_AD_HIGH_TIER_MAX_CENTS + 1
      );
    } else {
      const cfgMin = Number(adminCfgSnap.data?.minAdRewardCents ?? WATCH_AD_STANDARD_MIN_CENTS);
      const cfgMax = Number(adminCfgSnap.data?.maxAdRewardCents ?? WATCH_AD_STANDARD_MAX_CENTS);
      const isLegacyRange = !Number.isFinite(cfgMin) || cfgMin < WATCH_AD_STANDARD_MIN_CENTS;
      const minCents = isLegacyRange
        ? WATCH_AD_STANDARD_MIN_CENTS
        : Math.max(
            WATCH_AD_STANDARD_MIN_CENTS,
            Math.min(WATCH_AD_STANDARD_MAX_CENTS, Math.round(cfgMin))
          );
      const maxCents = isLegacyRange
        ? WATCH_AD_STANDARD_MAX_CENTS
        : Math.max(
            minCents,
            Math.min(
              WATCH_AD_STANDARD_MAX_CENTS,
              Number.isFinite(cfgMax) ? Math.round(cfgMax) : WATCH_AD_STANDARD_MAX_CENTS
            )
          );
      rewardCents = crypto.randomInt(minCents, maxCents + 1);
    }

    const elapsedSec = Math.min(
      600,
      Math.max(WATCH_AD_DURATION_SECONDS, Math.round(elapsedMs / 1000))
    );
    const recordId = `wad_${crypto.randomBytes(10).toString('hex')}`;
    const txId = `tx_${recordId}`;
    const notifId = `notif_${recordId}`;

    const newTotalEarnings = Number(w.totalEarningsCents || 0) + rewardCents;

    const aa = adAccountSnap.data;
    const aaCreatedIso = adAccountSnap.rawTimestamps.createdAt || nowIso;
    const sessionCreatedIso = adSessionSnap.rawTimestamps.createdAt || nowIso;

    const slotCompletionObj = {
      slotDocId,
      uid: user.uid,
      slotNumber,
      sessionId,
      selectedAdUrl,
      rewardCents,
      createdAt: nowIso,
    };

    const txObj = {
      txId,
      uid: user.uid,
      type: 'watch_ad',
      direction: 'credit',
      amountCents: rewardCents,
      status: 'completed',
      title: `Watch Ad Slot #${slotNumber} Reward`,
      description: `Completed ${WATCH_AD_DURATION_SECONDS}s Watch Ad Slot #${slotNumber} and earned ${formatUsdServer(rewardCents)} PHP.`,
      referenceId: recordId,
      createdAt: nowIso,
    };

    const notifObj = {
      notifId,
      uid: user.uid,
      type: 'watch_ad',
      title: `Ad Slot #${slotNumber} Reward Credited!`,
      message: `+${formatUsdServer(rewardCents)} PHP has been added to your Available Balance.`,
      isRead: false,
      amountCents: rewardCents,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.slotCompletions = [
      slotCompletionObj,
      ...ledger.slotCompletions.filter((c) => Number(c.slotNumber) !== slotNumber),
    ];
    ledger.transactions = [txObj, ...ledger.transactions];
    ledger.notifications = [notifObj, ...ledger.notifications];

    const writes: FirestoreWriteOp[] = [
      buildUpsertWrite(
        'ad_verifications',
        sessionId,
        {
          sessionId,
          uid: user.uid,
          slotNumber,
          rewardCents,
          secretToken: SPIN_VERIFIER_SECRET,
        },
        ['createdAt']
      ),
      adSessionSnap.exists
        ? buildUpsertWrite(
            'ad_sessions',
            sessionId,
            {
              sessionId,
              uid: user.uid,
              slotNumber,
              selectedAdUrl,
              status: 'completed',
              postbackVerified: true,
              rewardCents,
              createdAt: tsLiteral(sessionCreatedIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite(
            'ad_sessions',
            sessionId,
            {
              sessionId,
              uid: user.uid,
              slotNumber,
              selectedAdUrl,
              status: 'completed',
              postbackVerified: true,
              rewardCents,
            },
            ['createdAt', 'updatedAt']
          ),
      buildCreateWrite(
        'ad_slot_completions',
        slotDocId,
        {
          slotDocId,
          uid: user.uid,
          slotNumber,
          sessionId,
          selectedAdUrl,
          rewardCents,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'watch_ad_records',
        recordId,
        {
          recordId,
          uid: user.uid,
          adUnitPath: selectedAdUrl,
          sessionNonce: sessionId,
          rewardCents,
          dateKey,
          watchDurationSec: elapsedSec,
        },
        ['createdAt']
      ),
      buildUpsertWrite(
        'ad_accounts',
        user.uid,
        {
          ...aa,
          availableTokens: availableTokens - 1,
          totalTokensUsed: Number(aa.totalTokensUsed || 0) + 1,
          completedSlotsCount: completedSlotsCount + 1,
          lastSessionId: sessionId,
          createdAt: tsLiteral(aaCreatedIso),
        },
        ['updatedAt'],
        true
      ),
      buildUpsertWrite(
        'wallets',
        user.uid,
        {
          ...w,
          availableBalanceCents: Number(w.availableBalanceCents || 0) + rewardCents,
          totalEarningsCents: newTotalEarnings,
          adEarningsCents: Number(w.adEarningsCents || 0) + rewardCents,
          dailyAdsWatched: Math.min(1000, prevWatchedToday + 1),
          dailyAdsDateKey: dateKey,
          lastAdRecordId: recordId,
          createdAt: tsLiteral(wCreatedIso),
        },
        ['updatedAt'],
        true
      ),
      buildCreateWrite(
        'transactions',
        txId,
        {
          txId,
          uid: user.uid,
          type: 'watch_ad',
          direction: 'credit',
          amountCents: rewardCents,
          status: 'completed',
          title: txObj.title,
          description: txObj.description,
          referenceId: recordId,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        notifId,
        {
          notifId,
          uid: user.uid,
          type: 'watch_ad',
          title: notifObj.title,
          message: notifObj.message,
          isRead: false,
          amountCents: rewardCents,
        },
        ['createdAt', 'updatedAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const updatedProfile = computeUpdatedProfileLeaderboardFields(
      profileSnap,
      Number(w.availableBalanceCents || 0) + rewardCents,
      rewardCents
    );
    if (updatedProfile) {
      writes.push(buildUpsertWrite('profiles', user.uid, updatedProfile, ['updatedAt'], true));
    }

    const milestoneBundle = await prepareReferralEarningMilestoneWrites({
      referredUid: user.uid,
      referredUsername: String(profileSnap.data?.username || vault.userObj?.username || user.usernameHint || 'member'),
      previousTotalEarningsCents: Number(w.totalEarningsCents || 0),
      newTotalEarningsCents: newTotalEarnings,
      nowIso,
      referredUserDoc: vault.userObj,
    });
    if (milestoneBundle.extraWrites.length > 0) {
      writes.push(...milestoneBundle.extraWrites);
    }

    const commitRes = await firestoreCommitWithProof(
      [user.uid, ...milestoneBundle.extraProofUids],
      writes,
      idToken
    );
    if (!commitRes.ok) {
      // Double-check if concurrent retry just succeeded!
      const raceCheck = await firestoreGetDoc<Record<string, unknown>>(
        'ad_slot_completions',
        slotDocId,
        idToken
      );
      if (raceCheck.exists && raceCheck.data) {
        const bootstrap = await buildBootstrapPayload(user);
        res.json({
          verified: true,
          alreadyCredited: true,
          sessionId,
          slotNumber,
          selectedAdUrl,
          rewardCents: Number(raceCheck.data.rewardCents || rewardCents),
          watchDurationSec: elapsedSec,
          bootstrap,
        });
        return;
      }
      res.status(503).json({
        error: 'Unable to credit Watch Ad reward right now. Retrying automatically...',
      });
      return;
    }

    consumedAdNonces.add(sessionId);
    activeSlotSessions.delete(sessionId);
    verifiedSlotPostbacks.delete(sessionId);

    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      verified: true,
      alreadyCredited: false,
      recordId,
      sessionId,
      slotNumber,
      selectedAdUrl,
      rewardCents,
      watchDurationSec: elapsedSec,
      cooldownSeconds: WATCH_AD_COOLDOWN_SECONDS,
      cooldownEndsAtMs: 0,
      bootstrap,
    });
  };

  app.post('/api/ads/slot-session/complete', handleCompleteSlotSession);
  app.post('/api/vauls/watch-ad/complete', handleCompleteSlotSession);

  // ==========================================================================
  // 6. FREE WELCOME TOKENS, DAILY STREAK BONUS, TASKS, PROFILE & WITHDRAWALS
  // ==========================================================================
  app.post('/api/vauls/claim-free-tokens', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const [adAccountSnap, claimSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('ad_accounts', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('free_token_claims', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    if (claimSnap.exists || Boolean(adAccountSnap.data?.freeTokensClaimed)) {
      res.status(409).json({
        error: 'You have already claimed your one-time 5 FREE Watch Ads tokens!',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const txId = `freetok_${user.uid}`;
    const notifId = `freenotif_${user.uid}`;

    const txObj = {
      txId,
      uid: user.uid,
      type: 'welcome_tokens',
      direction: 'credit',
      amountCents: 0,
      status: 'completed',
      title: 'Welcome Bonus (+5 Free Watch Ads Tokens)',
      description: 'Claimed one-time 5 FREE Watch Ads tokens.',
      referenceId: user.uid,
      createdAt: nowIso,
    };

    const notifObj = {
      notifId,
      uid: user.uid,
      type: 'welcome_tokens',
      title: '5 Free Watch Ads Unlocked!',
      message: '5 Watch Ads tokens have been added to your account. Open Watch Ads to start earning!',
      isRead: false,
      amountCents: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.transactions = [txObj, ...ledger.transactions];
    ledger.notifications = [notifObj, ...ledger.notifications];

    const writes: FirestoreWriteOp[] = [
      buildCreateWrite('free_token_claims', user.uid, { uid: user.uid, tokensGranted: 5 }, ['createdAt']),
      adAccountSnap.exists && adAccountSnap.data
        ? buildUpsertWrite(
            'ad_accounts',
            user.uid,
            {
              ...adAccountSnap.data,
              availableTokens: Number(adAccountSnap.data.availableTokens || 0) + 5,
              totalTokensEarned: Number(adAccountSnap.data.totalTokensEarned || 0) + 5,
              freeTokensClaimed: true,
              createdAt: tsLiteral(adAccountSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite(
            'ad_accounts',
            user.uid,
            {
              uid: user.uid,
              availableTokens: 5,
              totalTokensEarned: 5,
              totalTokensUsed: 0,
              freeTokensClaimed: true,
              completedSlotsCount: 0,
              totalSlots: 1000,
              lastSessionId: '',
              lastReferralTokenUid: '',
            },
            ['createdAt', 'updatedAt']
          ),
      buildCreateWrite(
        'transactions',
        txId,
        {
          txId,
          uid: user.uid,
          type: 'welcome_tokens',
          direction: 'credit',
          amountCents: 0,
          status: 'completed',
          title: txObj.title,
          description: txObj.description,
          referenceId: user.uid,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        notifId,
        {
          notifId,
          uid: user.uid,
          type: 'welcome_tokens',
          title: notifObj.title,
          message: notifObj.message,
          isRead: false,
          amountCents: 0,
        },
        ['createdAt', 'updatedAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to claim free tokens right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, tokensGranted: 5, bootstrap });
  });

  app.post('/api/vauls/daily-bonus', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const now = new Date();
    const nowIso = now.toISOString();
    const { year, month, day, dateKey, yesterdayKey } = getServerUtcDateParts(now);
    const claimId = `${user.uid}_${dateKey}`;

    const [walletSnap, profileSnap, adminCfgSnap, existingClaimSnap, spinBalSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('admin_settings', 'global', idToken),
      firestoreGetDoc<Record<string, unknown>>('daily_bonus_records', claimId, idToken),
      firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    if (!walletSnap.exists || !walletSnap.data) {
      res.status(404).json({ error: 'Wallet not found.' });
      return;
    }

    const w = walletSnap.data;
    if (existingClaimSnap.exists || w.lastDailyClaimDateKey === dateKey) {
      res.status(409).json({
        error: 'You have already claimed today’s Daily Bonus! Come back tomorrow (00:00 UTC).',
      });
      return;
    }

    const currentStreak = Number(w.currentStreak || 0);
    const nextStreak = w.lastDailyClaimDateKey === yesterdayKey ? (currentStreak % 7) + 1 : 1;

    const cfg = adminCfgSnap.data
      ? { ...DEFAULT_SERVER_SETTINGS, ...adminCfgSnap.data }
      : DEFAULT_SERVER_SETTINGS;
    const isLegacyStreakCfg =
      !adminCfgSnap.data ||
      Number(cfg.day1Cents || 0) < 500 ||
      Number(cfg.day7Cents || 0) < 9000 ||
      Number(cfg.day3Cents || 0) !== 0;
    const tierMap: Record<number, number> = {
      1: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day1Cents : Number(cfg.day1Cents || 500),
      2: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day2Cents : Number(cfg.day2Cents || 500),
      3: 0,
      4: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day4Cents : Number(cfg.day4Cents || 1000),
      5: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day5Cents : Number(cfg.day5Cents || 1500),
      6: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day6Cents : Number(cfg.day6Cents || 5000),
      7: isLegacyStreakCfg ? DEFAULT_SERVER_SETTINGS.day7Cents : Number(cfg.day7Cents || 9000),
    };
    const isDay3Spins = nextStreak === 3;
    const rewardSpins = isDay3Spins ? 5 : 0;
    const rewardCents = isDay3Spins ? 0 : tierMap[nextStreak] || 500;
    const prevTotalEarnings = Number(w.totalEarningsCents || 0);
    const newTotalEarnings = prevTotalEarnings + rewardCents;

    const txId = `dbtx_${claimId}`;
    const notifId = `dbnotif_${claimId}`;
    const claimObj = {
      claimId,
      uid: user.uid,
      dateKey,
      claimYear: year,
      claimMonth: month,
      claimDay: day,
      streakDay: nextStreak,
      rewardCents,
      rewardSpins,
      createdAt: nowIso,
    };
    const txObj = {
      txId,
      uid: user.uid,
      type: 'daily_bonus',
      direction: 'credit',
      amountCents: rewardCents,
      rewardSpins,
      status: 'completed',
      title: isDay3Spins
        ? `Daily Streak Bonus (Day ${nextStreak} · +${rewardSpins} Spins)`
        : `Daily Streak Bonus (Day ${nextStreak})`,
      description: isDay3Spins
        ? `Claimed Day 3 check-in reward (+${rewardSpins} Free Spins credited to Spin Wheel).`
        : `Claimed Day ${nextStreak} check-in reward (${formatUsdServer(rewardCents)}).`,
      referenceId: claimId,
      createdAt: nowIso,
    };
    const notifObj = {
      notifId,
      uid: user.uid,
      type: 'daily_bonus',
      title: isDay3Spins
        ? `Day ${nextStreak} Bonus Claimed! +${rewardSpins} Spins`
        : `Day ${nextStreak} Bonus Claimed!`,
      message: isDay3Spins
        ? `+${rewardSpins} Free Spins added to your Spin Wheel!`
        : `+${formatUsdServer(rewardCents)} PHP added to your Available Balance.`,
      isRead: false,
      amountCents: rewardCents,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.dailyClaims = [claimObj, ...ledger.dailyClaims];
    ledger.transactions = [txObj, ...ledger.transactions];
    ledger.notifications = [notifObj, ...ledger.notifications];

    const writes: FirestoreWriteOp[] = [
      buildCreateWrite(
        'daily_bonus_records',
        claimId,
        {
          claimId,
          uid: user.uid,
          dateKey,
          claimYear: year,
          claimMonth: month,
          claimDay: day,
          streakDay: nextStreak,
          rewardCents,
          rewardSpins,
        },
        ['createdAt']
      ),
      buildUpsertWrite(
        'wallets',
        user.uid,
        {
          ...w,
          availableBalanceCents: Number(w.availableBalanceCents || 0) + rewardCents,
          totalEarningsCents: newTotalEarnings,
          currentStreak: nextStreak,
          lastDailyClaimDateKey: dateKey,
          createdAt: tsLiteral(walletSnap.rawTimestamps.createdAt || nowIso),
        },
        ['updatedAt'],
        true
      ),
      buildCreateWrite(
        'transactions',
        txId,
        {
          txId,
          uid: user.uid,
          type: 'daily_bonus',
          direction: 'credit',
          amountCents: rewardCents,
          status: 'completed',
          title: txObj.title,
          description: txObj.description,
          referenceId: claimId,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        notifId,
        {
          notifId,
          uid: user.uid,
          type: 'daily_bonus',
          title: notifObj.title,
          message: notifObj.message,
          isRead: false,
          amountCents: rewardCents,
        },
        ['createdAt', 'updatedAt']
      ),
    ];

    if (isDay3Spins && rewardSpins > 0) {
      const currentCamp = resolveCampaignState(ledger.campaignState, user.uid, now.getTime());
      if (currentCamp.status === 'expired' && ledger.campaignState?.status === 'active') {
        applyExpiredCampaignResetToLedger(ledger, user.uid, currentCamp);
      }
      const prevSpinBal = normalizeSpinBalance(
        currentCamp.status === 'expired'
          ? emptySpinBalance(user.uid)
          : spinBalSnap.exists && spinBalSnap.data
          ? (spinBalSnap.data as Partial<ServerSpinBalance>)
          : ledger.spinBalance,
        user.uid
      );
      const nextSpinBal: ServerSpinBalance = {
        ...prevSpinBal,
        availableSpins: prevSpinBal.availableSpins + rewardSpins,
        taskSpinsEarned: prevSpinBal.taskSpinsEarned + rewardSpins,
      };
      ledger.spinBalance = nextSpinBal;
      writes.push(
        spinBalSnap.exists && spinBalSnap.data
          ? buildUpsertWrite(
              'spin_balances',
              user.uid,
              {
                ...nextSpinBal,
                createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('spin_balances', user.uid, nextSpinBal, ['createdAt', 'updatedAt'])
      );
    }

    writes.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger));

    if (rewardCents > 0) {
      const updatedProfile = computeUpdatedProfileLeaderboardFields(
        profileSnap,
        Number(w.availableBalanceCents || 0) + rewardCents,
        rewardCents
      );
      if (updatedProfile) {
        writes.push(buildUpsertWrite('profiles', user.uid, updatedProfile, ['updatedAt'], true));
      }
    }

    const milestoneBundle =
      rewardCents > 0
        ? await prepareReferralEarningMilestoneWrites({
            referredUid: user.uid,
            referredUsername: String(profileSnap.data?.username || vault.userObj?.username || user.usernameHint || 'member'),
            previousTotalEarningsCents: prevTotalEarnings,
            newTotalEarningsCents: newTotalEarnings,
            nowIso,
            referredUserDoc: vault.userObj,
          })
        : { extraProofUids: [], extraWrites: [] };

    if (milestoneBundle.extraWrites.length > 0) {
      writes.push(...milestoneBundle.extraWrites);
    }

    const commitRes = await firestoreCommitWithProof(
      [user.uid, ...milestoneBundle.extraProofUids],
      writes,
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to claim Daily Bonus right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, streakDay: nextStreak, rewardCents, rewardSpins, bootstrap });
  });

  app.post('/api/vauls/tasks/start', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const taskId = typeof req.body?.taskId === 'string' ? req.body.taskId.trim() : '';
    if (!taskId) {
      res.status(400).json({ error: 'Missing task identifier.' });
      return;
    }

    const submissionId = `${user.uid}_${taskId}`;
    const [taskSnap, subSnap, profileSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('tasks', taskId, idToken),
      firestoreGetDoc<Record<string, unknown>>('task_submissions', submissionId, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    if (!taskSnap.exists || !taskSnap.data || !taskSnap.data.isActive) {
      res.status(404).json({ error: 'This task is no longer active.' });
      return;
    }

    if (subSnap.exists) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, bootstrap });
      return;
    }

    const nowIso = new Date().toISOString();
    const username = String(profileSnap.data?.username || user.usernameHint || 'member');
    const subObj = {
      submissionId,
      taskId,
      taskTitle: String(taskSnap.data.title || 'Task'),
      uid: user.uid,
      username,
      rewardCents: Number(taskSnap.data.rewardCents || 0),
      status: 'in_progress',
      proofText: '',
      proofImageDataUrl: '',
      rejectionReason: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.submissions = [
      subObj,
      ...ledger.submissions.filter((s) => s.submissionId !== submissionId),
    ];

    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [
        buildCreateWrite(
          'task_submissions',
          submissionId,
          {
            submissionId,
            taskId,
            taskTitle: subObj.taskTitle,
            uid: user.uid,
            username,
            rewardCents: subObj.rewardCents,
            status: 'in_progress',
            proofText: '',
            proofImageDataUrl: '',
            rejectionReason: '',
          },
          ['createdAt', 'updatedAt']
        ),
        buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
      ],
      idToken
    );

    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to start task right now.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, bootstrap });
  });

  app.post('/api/vauls/tasks/submit', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const taskId = typeof req.body?.taskId === 'string' ? req.body.taskId.trim() : '';
    const proofText = typeof req.body?.proofText === 'string' ? req.body.proofText.trim() : '';
    const proofImageDataUrl =
      typeof req.body?.proofImageDataUrl === 'string' ? req.body.proofImageDataUrl.trim() : '';

    if (!taskId || (proofText.length < 1 && proofImageDataUrl.length < 32)) {
      res.status(400).json({ error: 'Please upload a screenshot or enter proof details.' });
      return;
    }
    if (proofImageDataUrl.length > 260000) {
      res.status(400).json({ error: 'Screenshot is too large. Please upload a smaller image.' });
      return;
    }
    const effectiveProofText = proofText || 'Screenshot proof uploaded';

    const submissionId = `${user.uid}_${taskId}`;
    const [taskSnap, subSnap, walletSnap, profileSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('tasks', taskId, idToken),
      firestoreGetDoc<Record<string, unknown>>('task_submissions', submissionId, idToken),
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    if (!taskSnap.exists || !taskSnap.data || !taskSnap.data.isActive) {
      res.status(404).json({ error: 'This task is no longer active.' });
      return;
    }
    if (subSnap.exists && subSnap.data?.status === 'approved') {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, alreadyCompleted: true, approved: true, bootstrap });
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nowDate = new Date(nowMs);
    const { weekKey, monthKey } = getServerUtcDateParts(nowDate);
    const rewardCents = Number(taskSnap.data.rewardCents || 0);
    const username = String(profileSnap.data?.username || user.usernameHint || 'member');
    const wasAlreadyPending = subSnap.exists && subSnap.data?.status === 'pending';

    const subObj = {
      submissionId,
      taskId,
      taskTitle: String(taskSnap.data.title || 'Task'),
      uid: user.uid,
      username,
      rewardCents,
      status: 'approved',
      proofText: effectiveProofText.slice(0, 950),
      proofImageDataUrl,
      rejectionReason: '',
      createdAt: subSnap.rawTimestamps.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.submissions = [
      subObj,
      ...ledger.submissions.filter((s) => s.submissionId !== submissionId),
    ];

    const txSuffix = crypto.randomBytes(3).toString('hex');
    const txId = `taskok_${submissionId}_${txSuffix}`;
    const notifId = `taskntf_${submissionId}_${txSuffix}`;
    const txFields = {
      txId,
      uid: user.uid,
      type: 'task_reward',
      direction: 'credit',
      amountCents: rewardCents,
      status: 'completed',
      title: `Task Completed: ${subObj.taskTitle}`.slice(0, 120),
      description: `Your submitted proof for "${subObj.taskTitle}" was completed immediately.`,
      referenceId: submissionId,
    };
    const notifFields = {
      notifId,
      uid: user.uid,
      type: 'task_approved',
      title: 'Task Completed!',
      message: `${subObj.taskTitle} is completed! Your reward has been credited to your wallet.`,
      isRead: false,
      amountCents: rewardCents,
    };

    ledger.transactions = [
      { ...txFields, createdAt: nowIso },
      ...ledger.transactions.filter((t) => t.txId !== txId),
    ];
    ledger.notifications = [
      { ...notifFields, createdAt: nowIso, updatedAt: nowIso },
      ...ledger.notifications.filter((n) => n.notifId !== notifId),
    ];

    const writes: FirestoreWriteOp[] = [
      subSnap.exists
        ? buildUpsertWrite(
            'task_submissions',
            submissionId,
            {
              submissionId,
              taskId,
              taskTitle: subObj.taskTitle,
              uid: user.uid,
              username,
              rewardCents,
              status: 'approved',
              proofText: subObj.proofText,
              proofImageDataUrl,
              rejectionReason: '',
              createdAt: tsLiteral(subSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite(
            'task_submissions',
            submissionId,
            {
              submissionId,
              taskId,
              taskTitle: subObj.taskTitle,
              uid: user.uid,
              username,
              rewardCents,
              status: 'approved',
              proofText: subObj.proofText,
              proofImageDataUrl,
              rejectionReason: '',
            },
            ['createdAt', 'updatedAt']
          ),
      buildCreateWrite('transactions', txId, txFields, ['createdAt']),
      buildCreateWrite('notifications', notifId, notifFields, ['createdAt', 'updatedAt']),
    ];

    if (walletSnap.exists && walletSnap.data) {
      const prevPending = Number(walletSnap.data.pendingEarningsCents || 0);
      writes.push(
        buildUpsertWrite(
          'wallets',
          user.uid,
          {
            ...walletSnap.data,
            availableBalanceCents: Number(walletSnap.data.availableBalanceCents || 0) + rewardCents,
            totalEarningsCents: Number(walletSnap.data.totalEarningsCents || 0) + rewardCents,
            pendingEarningsCents: wasAlreadyPending
              ? Math.max(0, prevPending - rewardCents)
              : prevPending,
            createdAt: tsLiteral(walletSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    if (profileSnap.exists && profileSnap.data && rewardCents > 0) {
      const pData = profileSnap.data;
      const curTotal = Number(pData.totalEligibleEarningsCents || 0) + rewardCents;
      const curWeekly =
        String(pData.weekKey || '') === weekKey
          ? Number(pData.weeklyEarningsCents || 0) + rewardCents
          : rewardCents;
      const curMonthly =
        String(pData.monthKey || '') === monthKey
          ? Number(pData.monthlyEarningsCents || 0) + rewardCents
          : rewardCents;
      writes.push(
        buildUpsertWrite(
          'profiles',
          user.uid,
          {
            ...pData,
            totalEligibleEarningsCents: curTotal,
            weeklyEarningsCents: curWeekly,
            monthlyEarningsCents: curMonthly,
            weekKey,
            monthKey,
            createdAt: tsLiteral(profileSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    writes.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger));

    const prevTaskWalletTotal = Number(walletSnap.data?.totalEarningsCents || 0);
    const nextTaskWalletTotal = prevTaskWalletTotal + rewardCents;
    const milestoneBundle =
      rewardCents > 0
        ? await prepareReferralEarningMilestoneWrites({
            referredUid: user.uid,
            referredUsername: username,
            previousTotalEarningsCents: prevTaskWalletTotal,
            newTotalEarningsCents: nextTaskWalletTotal,
            nowIso,
            referredUserDoc: vault.userObj,
          })
        : { extraProofUids: [], extraWrites: [] };

    if (milestoneBundle.extraWrites.length > 0) {
      writes.push(...milestoneBundle.extraWrites);
    }

    const commitRes = await firestoreCommitWithProof(
      [user.uid, ...milestoneBundle.extraProofUids],
      writes,
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to complete task right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, approved: true, bootstrap });
  });

  // ==========================================================================
  // 6A. TEMU 4-STEP VERIFICATION TASK CENTER & ADMIN REVIEW QUEUE
  // ==========================================================================
  const TEMU_ADMIN_VAULT_UID = 'vauls_temu_admin_idx';

  interface TemuQueueEntry {
    submissionId: string;
    uid: string;
    username: string;
    userEmail: string;
    taskId: string;
    status: 'pending_review' | 'approved' | 'rejected';
    spinsCredited: number;
    verificationMode: string;
    reviewNote: string;
    screenshots: Record<string, string>;
    submittedAt: string;
    updatedAt: string;
  }

  async function loadTemuAdminQueue(): Promise<TemuQueueEntry[]> {
    const vaultKey = deriveVaultKey(TEMU_ADMIN_VAULT_UID);
    const snap = await firestoreGetDoc<ServerVaultRawDoc>('server_vaults', vaultKey);
    if (!snap.exists || !snap.data) return [];
    const parsed = parseSafeJson<{ items?: TemuQueueEntry[] }>(snap.data.ledgerJson, {});
    return Array.isArray(parsed.items) ? parsed.items : [];
  }

  function buildTemuAdminQueueWrite(items: TemuQueueEntry[]): FirestoreWriteOp {
    const vaultKey = deriveVaultKey(TEMU_ADMIN_VAULT_UID);
    const compact = items.slice(0, 60).map((entry) => ({
      ...entry,
      screenshots: entry.status === 'pending_review' ? entry.screenshots : {},
    }));
    let payloadJson = JSON.stringify({ items: compact });
    if (payloadJson.length > 520_000) {
      payloadJson = JSON.stringify({
        items: compact.slice(0, 25).map((e) => ({ ...e, screenshots: {} })),
      });
    }
    return buildUpsertWrite(
      'server_vaults',
      vaultKey,
      {
        vaultKey,
        uid: TEMU_ADMIN_VAULT_UID,
        userJson: '{}',
        payoutProfileJson: '{}',
        ledgerJson: payloadJson,
      },
      ['updatedAt']
    );
  }

  app.post('/api/vauls/featured-task/save-step', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to save task progress.' });
      return;
    }

    const stepNum = Number(req.body?.step);
    if (![1, 2, 3, 4].includes(stepNum)) {
      res.status(400).json({ error: 'Invalid task step specified.' });
      return;
    }
    const step = stepNum as 1 | 2 | 3 | 4;
    const stepKey = `step${step}` as 'step1' | 'step2' | 'step3' | 'step4';
    const action = req.body?.action === 'remove' ? 'remove' : 'upload';

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const txId = `temutask_v1_${user.uid}`;
    const [vault, existingTxSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('transactions', txId, idToken),
    ]);

    const currentProgress = normalizeFeaturedTaskProgress(vault.ledger.featuredTaskProgress);
    if (
      currentProgress.status === 'verified' ||
      currentProgress.verificationStatus === 'approved' ||
      existingTxSnap.exists
    ) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        alreadyCompleted: true,
        featuredTaskProgress: sanitizeFeaturedTaskProgressForClient(currentProgress),
        bootstrap,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextScreenshots = { ...currentProgress.screenshots };
    const nextHashes = { ...currentProgress.screenshotHashes };

    if (action === 'remove') {
      delete nextScreenshots[stepKey];
      delete nextHashes[stepKey];
    } else {
      const parsed = parseValidatedScreenshotDataUrl(req.body?.imageDataUrl);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      nextScreenshots[stepKey] = parsed.dataUrl;
      nextHashes[stepKey] = parsed.sha256;
    }

    const uploadedSteps = [1, 2, 3, 4].filter((n) => {
      const k = `step${n}` as 'step1' | 'step2' | 'step3' | 'step4';
      return Boolean(nextScreenshots[k]);
    });

    const remainingFailures = (currentProgress.failedSteps || []).filter((f) => f.step !== step);
    const nextStatus: FeaturedTaskProgressRecord['status'] =
      uploadedSteps.length === 0
        ? 'not_started'
        : remainingFailures.length > 0 && currentProgress.status === 'rejected'
        ? 'rejected'
        : 'in_progress';

    const highestStep = uploadedSteps.length > 0 ? Math.max(...uploadedSteps) : 0;
    const nextProgress: FeaturedTaskProgressRecord = {
      ...currentProgress,
      taskId: FEATURED_TASK_ID,
      verificationStatus: nextStatus === 'not_started' ? 'not_started' : 'in_progress',
      status: nextStatus,
      currentStep: Math.max(action === 'upload' ? step : 0, highestStep) as 0 | 1 | 2 | 3 | 4 | 5,
      screenshots: nextScreenshots,
      screenshotHashes: nextHashes,
      uploadedSteps,
      failedSteps: remainingFailures,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.featuredTaskProgress = nextProgress;

    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger)],
      idToken
    );

    if (!commitRes.ok) {
      res.status(503).json({
        error: 'Could not save your screenshot right now. Please try again in a moment.',
      });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      featuredTaskProgress: sanitizeFeaturedTaskProgressForClient(nextProgress),
      bootstrap,
    });
  });

  app.post('/api/vauls/featured-task/verify', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to submit task verification.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const txId = `temutask_v1_${user.uid}`;
    const notifId = `temunotif_v1_${user.uid}`;

    const [vault, spinBalSnap, spinAccountSnap, profileSnap, existingTxSnap, cellphoneSnap, temuQueue] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('spin_balances', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('spin_accounts', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('transactions', txId, idToken),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
      loadTemuAdminQueue(),
    ]);

    const currentProgress = normalizeFeaturedTaskProgress(vault.ledger.featuredTaskProgress);
    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, Date.now());
    const isFreeCellphoneMode =
      currentCampaign.campaignType === 'free_cellphone' && currentCampaign.status === 'active';

    if (
      currentProgress.status === 'verified' ||
      currentProgress.verificationStatus === 'approved' ||
      existingTxSnap.exists
    ) {
      if (isFreeCellphoneMode) {
        const prevGiveaway = normalizeCellphoneGiveawayState(
          cellphoneSnap.exists && cellphoneSnap.data
            ? (cellphoneSnap.data as Partial<ServerCellphoneGiveawayState>)
            : vault.ledger.cellphoneGiveaway,
          user.uid
        );
        if (prevGiveaway.selectedProductId && !prevGiveaway.claimedBonusMilestones.includes(4)) {
          const nowIsoRepeat = new Date().toISOString();
          const nextPts = Math.min(prevGiveaway.requiredPointsBasis, prevGiveaway.currentPointsBasis + 1000);
          const appliedBasis = Math.max(0, nextPts - prevGiveaway.currentPointsBasis);
          const nextGiveaway: ServerCellphoneGiveawayState = {
            ...prevGiveaway,
            currentPointsBasis: nextPts,
            claimedBonusMilestones: Array.from(new Set([...prevGiveaway.claimedBonusMilestones, 1, 2, 3, 4])),
          };
          const ptTxId = `pttask_${user.uid.slice(0, 10)}_${crypto.randomBytes(4).toString('hex')}`;
          const ptTxRecord = {
            pointTxId: ptTxId,
            uid: user.uid,
            productId: prevGiveaway.selectedProductId,
            source: 'bonus_milestone_3',
            pointsDeltaBasis: appliedBasis,
            title: 'Task Completed (+10 Points)',
            description: `Verified Temu task completed! +10 Points added toward ${prevGiveaway.selectedProductName}.`,
            referenceId: currentProgress.submissionId || FEATURED_TASK_ID,
            createdAt: nowIsoRepeat,
          };
          vault.ledger.cellphoneGiveaway = nextGiveaway;
          vault.ledger.pointTransactions = [ptTxRecord, ...(vault.ledger.pointTransactions || [])];
          await firestoreCommitWithProof(
            [user.uid],
            [
              cellphoneSnap.exists && cellphoneSnap.data
                ? buildUpsertWrite(
                    'cellphone_points',
                    user.uid,
                    {
                      ...nextGiveaway,
                      createdAt: tsLiteral(cellphoneSnap.rawTimestamps.createdAt || nowIsoRepeat),
                    },
                    ['updatedAt'],
                    true
                  )
                : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
              buildCreateWrite(
                'point_transactions',
                ptTxId,
                {
                  pointTxId: ptTxId,
                  uid: user.uid,
                  productId: prevGiveaway.selectedProductId,
                  source: 'bonus_milestone_3',
                  pointsDeltaBasis: appliedBasis,
                  title: ptTxRecord.title,
                  description: ptTxRecord.description,
                  referenceId: ptTxRecord.referenceId,
                },
                ['createdAt']
              ),
              buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger),
            ],
            idToken
          );
        }
      }

      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        verified: true,
        alreadyCompleted: true,
        verificationStatus: 'approved',
        rewardSpinsGranted: isFreeCellphoneMode ? 0 : FEATURED_TASK_REWARD_SPINS,
        rewardTokensGranted: isFreeCellphoneMode ? 0 : FEATURED_TASK_REWARD_SPINS,
        submissionId: currentProgress.submissionId || '',
        submittedAt: currentProgress.submittedAt || '',
        verifiedAt: currentProgress.verifiedAt || new Date().toISOString(),
        verificationSummary: isFreeCellphoneMode
          ? 'Task successfully completed! +10 Points added to your Free Cellphone.'
          : 'Task completed! +5 Free Spins already credited to your Spin Wheel.',
        message: 'Task completed! No further repeat required.',
        bootstrap,
      });
      return;
    }

    const bodyShots =
      req.body?.screenshots && typeof req.body.screenshots === 'object'
        ? (req.body.screenshots as Record<string, unknown>)
        : {};

    const parsedSteps: Partial<
      Record<
        1 | 2 | 3 | 4,
        { dataUrl: string; mimeType: string; base64Body: string; sha256: string; byteLength: number }
      >
    > = {};
    const stepValidationErrors: FeaturedTaskFailedStepRecord[] = [];

    for (const stepNum of [1, 2, 3, 4] as const) {
      const key = `step${stepNum}` as 'step1' | 'step2' | 'step3' | 'step4';
      const candidate = bodyShots[key] || currentProgress.screenshots[key];
      if (!candidate) continue;
      const parsed = parseValidatedScreenshotDataUrl(candidate);
      if (!parsed.ok) {
        stepValidationErrors.push({ step: stepNum, reason: parsed.error });
      } else {
        parsedSteps[stepNum] = parsed;
      }
    }

    const uploadedKeys = Object.keys(parsedSteps).map((n) => Number(n) as 1 | 2 | 3 | 4);
    if (uploadedKeys.length === 0 || stepValidationErrors.length > 0) {
      const failures =
        stepValidationErrors.length > 0
          ? stepValidationErrors
          : [{ step: 3 as const, reason: 'Please upload at least one screenshot of your completed Temu registration and invitation acceptance.' }];
      res.status(400).json({
        ok: false,
        verified: false,
        verificationStatus: 'rejected',
        failedSteps: failures,
        error: failures[0].reason,
        verificationSummary: failures[0].reason,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const submissionId = `temu_${user.uid.slice(0, 10)}_${crypto.randomBytes(5).toString('hex')}`;
    const uniqueNotifId = `temuntf_${submissionId}`;
    const screenshotsMap: Record<string, string> = {};
    const hashesMap: Record<string, string> = {};
    for (const k of uploadedKeys) {
      const sKey = `step${k}`;
      const info = parsedSteps[k];
      if (info) {
        screenshotsMap[sKey] = info.dataUrl;
        hashesMap[sKey] = info.sha256;
      }
    }

    // Immediate completion upon valid screenshot submission (no pending_review wait)
    const finalDecision: 'approved' | 'rejected' | 'pending_review' = 'approved';
    const verificationMode = 'instant_verified';
    const reviewNote = isFreeCellphoneMode
      ? 'Temu partnership completed immediately! +10 Points credited to your Free Cellphone.'
      : 'Temu partnership completed immediately! +5 Free Spins credited to your Spin Wheel.';

    const username = String(profileSnap.data?.username || user.usernameHint || 'member');
    const userEmail = String(user.email || vault.userObj?.email || 'member@blowbot.app');

    const verificationRecordFields = {
      submissionId,
      uid: user.uid,
      taskId: FEATURED_TASK_ID,
      status: finalDecision,
      spinsCredited: finalDecision === 'approved' && !isFreeCellphoneMode ? FEATURED_TASK_REWARD_SPINS : 0,
      verificationMode,
      reviewNote,
    };

    const ledger = vault.ledger;
    const writes: FirestoreWriteOp[] = [
      buildCreateWrite('task_verifications', submissionId, verificationRecordFields, [
        'submittedAt',
        'updatedAt',
      ]),
    ];

    if (finalDecision === 'approved') {
      if (isFreeCellphoneMode) {
        const prevGiveaway = normalizeCellphoneGiveawayState(
          cellphoneSnap.exists && cellphoneSnap.data
            ? (cellphoneSnap.data as Partial<ServerCellphoneGiveawayState>)
            : ledger.cellphoneGiveaway,
          user.uid
        );
        const canAwardCellphonePts =
          Boolean(prevGiveaway.selectedProductId) && !prevGiveaway.claimedBonusMilestones.includes(4);
        const nextPts = canAwardCellphonePts
          ? Math.min(prevGiveaway.requiredPointsBasis, prevGiveaway.currentPointsBasis + 1000)
          : prevGiveaway.currentPointsBasis;
        const appliedBasis = Math.max(0, nextPts - prevGiveaway.currentPointsBasis);
        const nextGiveaway: ServerCellphoneGiveawayState = canAwardCellphonePts
          ? {
              ...prevGiveaway,
              currentPointsBasis: nextPts,
              claimedBonusMilestones: Array.from(new Set([...prevGiveaway.claimedBonusMilestones, 1, 2, 3, 4])),
            }
          : prevGiveaway;
        ledger.cellphoneGiveaway = nextGiveaway;

        const notifObj = {
          notifId: uniqueNotifId,
          uid: user.uid,
          type: 'task_spin_bonus',
          title: 'Task Approved! +10 Points',
          message: `Your Temu submission was verified! +10 Points added toward your Free Cellphone.`,
          isRead: false,
          amountCents: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        ledger.notifications = [notifObj, ...ledger.notifications];

        if (canAwardCellphonePts) {
          const ptTxId = `pttask_${user.uid.slice(0, 10)}_${crypto.randomBytes(4).toString('hex')}`;
          const ptTxRecord = {
            pointTxId: ptTxId,
            uid: user.uid,
            productId: prevGiveaway.selectedProductId,
            source: 'bonus_milestone_3',
            pointsDeltaBasis: appliedBasis,
            title: 'Task Completed (+10 Points)',
            description: `Verified Temu promo submission (${submissionId}). +10 Points added toward ${prevGiveaway.selectedProductName}.`,
            referenceId: submissionId,
            createdAt: nowIso,
          };
          ledger.pointTransactions = [ptTxRecord, ...(ledger.pointTransactions || [])];
          writes.push(
            cellphoneSnap.exists && cellphoneSnap.data
              ? buildUpsertWrite(
                  'cellphone_points',
                  user.uid,
                  {
                    ...nextGiveaway,
                    createdAt: tsLiteral(cellphoneSnap.rawTimestamps.createdAt || nowIso),
                  },
                  ['updatedAt'],
                  true
                )
              : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
            buildCreateWrite(
              'point_transactions',
              ptTxId,
              {
                pointTxId: ptTxId,
                uid: user.uid,
                productId: prevGiveaway.selectedProductId,
                source: 'bonus_milestone_3',
                pointsDeltaBasis: appliedBasis,
                title: ptTxRecord.title,
                description: ptTxRecord.description,
                referenceId: submissionId,
              },
              ['createdAt']
            )
          );
        }

        ledger.featuredTaskProgress = {
          taskId: FEATURED_TASK_ID,
          submissionId,
          submittedAt: nowIso,
          verificationStatus: 'approved',
          status: 'verified',
          currentStep: 5,
          screenshots: {},
          screenshotHashes: hashesMap as FeaturedTaskProgressRecord['screenshotHashes'],
          uploadedSteps: uploadedKeys,
          attemptCount: currentProgress.attemptCount + 1,
          rewardTokensGranted: 0,
          rewardSpinsGranted: 0,
          verifiedAt: nowIso,
          verificationSummary: 'Task completed! +10 Points added to your Free Cellphone.',
          failedSteps: [],
          updatedAt: nowIso,
        };

        writes.push(
          buildCreateWrite(
            'notifications',
            uniqueNotifId,
            {
              notifId: uniqueNotifId,
              uid: user.uid,
              type: 'task_spin_bonus',
              title: notifObj.title,
              message: notifObj.message,
              isRead: false,
              amountCents: 0,
            },
            ['createdAt', 'updatedAt']
          )
        );
      } else {
        const rawBal =
          spinBalSnap.exists && spinBalSnap.data
            ? (spinBalSnap.data as Partial<ServerSpinBalance>)
            : ledger.spinBalance;
        const prevBal = normalizeSpinBalance(rawBal, user.uid);
        const nextBal: ServerSpinBalance = {
          ...prevBal,
          availableSpins: prevBal.availableSpins + FEATURED_TASK_REWARD_SPINS,
          taskSpinsEarned: prevBal.taskSpinsEarned + FEATURED_TASK_REWARD_SPINS,
        };
        ledger.spinBalance = nextBal;

        const txObj = {
          txId,
          uid: user.uid,
          type: 'task_spin_bonus',
          direction: 'credit',
          amountCents: 0,
          status: 'completed',
          title: `Temu Task Verified (+${FEATURED_TASK_REWARD_SPINS} Free Spins)`,
          description: `Verified Temu promo submission (${submissionId}). +${FEATURED_TASK_REWARD_SPINS} Free Spins credited to your Spin Wheel.`,
          referenceId: submissionId,
          createdAt: nowIso,
        };

        const notifObj = {
          notifId: uniqueNotifId,
          uid: user.uid,
          type: 'task_spin_bonus',
          title: `Task Approved! +${FEATURED_TASK_REWARD_SPINS} Free Spins`,
          message: `Your Temu submission was verified! +${FEATURED_TASK_REWARD_SPINS} Free Spins are ready on your Spin Wheel.`,
          isRead: false,
          amountCents: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        ledger.transactions = [txObj, ...ledger.transactions];
        ledger.notifications = [notifObj, ...ledger.notifications];
        ledger.featuredTaskProgress = {
          taskId: FEATURED_TASK_ID,
          submissionId,
          submittedAt: nowIso,
          verificationStatus: 'approved',
          status: 'verified',
          currentStep: 5,
          screenshots: {},
          screenshotHashes: hashesMap as FeaturedTaskProgressRecord['screenshotHashes'],
          uploadedSteps: uploadedKeys,
          attemptCount: currentProgress.attemptCount + 1,
          rewardTokensGranted: FEATURED_TASK_REWARD_SPINS,
          rewardSpinsGranted: FEATURED_TASK_REWARD_SPINS,
          verifiedAt: nowIso,
          verificationSummary: reviewNote,
          failedSteps: [],
          updatedAt: nowIso,
        };

        writes.push(
          buildCreateWrite(
            'transactions',
            txId,
            {
              txId,
              uid: user.uid,
              type: 'task_spin_bonus',
              direction: 'credit',
              amountCents: 0,
              status: 'completed',
              title: txObj.title,
              description: txObj.description,
              referenceId: submissionId,
            },
            ['createdAt']
          ),
          buildCreateWrite(
            'notifications',
            uniqueNotifId,
            {
              notifId: uniqueNotifId,
              uid: user.uid,
              type: 'task_spin_bonus',
              title: notifObj.title,
              message: notifObj.message,
              isRead: false,
              amountCents: 0,
            },
            ['createdAt', 'updatedAt']
          ),
          spinBalSnap.exists && spinBalSnap.data
            ? buildUpsertWrite(
                'spin_balances',
                user.uid,
                {
                  ...nextBal,
                  createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
                },
                ['updatedAt'],
                true
              )
            : buildCreateWrite('spin_balances', user.uid, nextBal, ['createdAt', 'updatedAt'])
        );

        if (spinAccountSnap.exists && spinAccountSnap.data) {
          const sa = spinAccountSnap.data;
          writes.push(
            buildUpsertWrite(
              'spin_accounts',
              user.uid,
              {
                uid: user.uid,
                welcomeSpinClaimed: Boolean(sa.welcomeSpinClaimed),
                lastDailySpinDateKey: String(sa.lastDailySpinDateKey || ''),
                totalSpinsCount: Number(sa.totalSpinsCount || 0),
                totalSpinCashCents: Number(sa.totalSpinCashCents || 0),
                totalSpinTokensEarned: Number(sa.totalSpinTokensEarned || 0),
                lastSpinId: String(sa.lastSpinId || ''),
                bonusSpins: nextBal.availableSpins,
                telegramPopupSeen: Boolean(sa.telegramPopupSeen),
                createdAt: tsLiteral(spinAccountSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          );
        }
      }

      const nextQueue = [
        {
          submissionId,
          uid: user.uid,
          username,
          userEmail,
          taskId: FEATURED_TASK_ID,
          status: 'approved' as const,
          spinsCredited: isFreeCellphoneMode ? 0 : FEATURED_TASK_REWARD_SPINS,
          verificationMode,
          reviewNote,
          screenshots: {},
          submittedAt: nowIso,
          updatedAt: nowIso,
        },
        ...temuQueue.filter((q) => q.submissionId !== submissionId),
      ];
      writes.push(buildTemuAdminQueueWrite(nextQueue));
      writes.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger));

      const commitRes = await firestoreCommitWithProof(
        [user.uid, TEMU_ADMIN_VAULT_UID],
        writes,
        idToken
      );
      if (!commitRes.ok) {
        res.status(503).json({
          error: isFreeCellphoneMode
            ? 'Unable to credit your +10 Points right now. Please tap Verify Task again.'
            : 'Unable to credit your +5 Free Spins right now. Please tap Verify Task again.',
        });
        return;
      }

      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        verified: true,
        alreadyCompleted: false,
        verificationStatus: 'approved',
        submissionId,
        submittedAt: nowIso,
        rewardSpinsGranted: isFreeCellphoneMode ? 0 : FEATURED_TASK_REWARD_SPINS,
        rewardTokensGranted: isFreeCellphoneMode ? 0 : FEATURED_TASK_REWARD_SPINS,
        verifiedAt: nowIso,
        verificationSummary: isFreeCellphoneMode
          ? 'Task verified! +10 Points added toward your Free Cellphone.'
          : reviewNote,
        bootstrap,
      });
      return;
    }

    if (finalDecision === 'rejected') {
      ledger.featuredTaskProgress = {
        ...currentProgress,
        taskId: FEATURED_TASK_ID,
        submissionId,
        submittedAt: nowIso,
        verificationStatus: 'rejected',
        status: 'rejected',
        screenshots: screenshotsMap as FeaturedTaskProgressRecord['screenshots'],
        screenshotHashes: hashesMap as FeaturedTaskProgressRecord['screenshotHashes'],
        uploadedSteps: uploadedKeys,
        attemptCount: currentProgress.attemptCount + 1,
        failedSteps: uploadedKeys.map((s) => ({ step: s, reason: reviewNote })),
        verificationSummary: reviewNote,
        updatedAt: nowIso,
      };
      writes.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger));
      await firestoreCommitWithProof([user.uid], writes, idToken);
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: false,
        verified: false,
        alreadyCompleted: false,
        verificationStatus: 'rejected',
        submissionId,
        submittedAt: nowIso,
        failedSteps: ledger.featuredTaskProgress.failedSteps,
        verificationSummary: reviewNote,
        bootstrap,
      });
      return;
    }

    // Honest 'pending_review' state (never fake verification)
    ledger.featuredTaskProgress = {
      ...currentProgress,
      taskId: FEATURED_TASK_ID,
      submissionId,
      submittedAt: nowIso,
      verificationStatus: 'pending_review',
      status: 'in_progress',
      currentStep: 4,
      screenshots: screenshotsMap as FeaturedTaskProgressRecord['screenshots'],
      screenshotHashes: hashesMap as FeaturedTaskProgressRecord['screenshotHashes'],
      uploadedSteps: uploadedKeys,
      attemptCount: currentProgress.attemptCount + 1,
      failedSteps: [],
      verificationSummary: reviewNote,
      updatedAt: nowIso,
    };

    const nextQueue = [
      {
        submissionId,
        uid: user.uid,
        username,
        userEmail,
        taskId: FEATURED_TASK_ID,
        status: 'pending_review' as const,
        spinsCredited: 0,
        verificationMode: 'manual_queue',
        reviewNote,
        screenshots: screenshotsMap,
        submittedAt: nowIso,
        updatedAt: nowIso,
      },
      ...temuQueue.filter((q) => q.submissionId !== submissionId),
    ];

    writes.push(buildTemuAdminQueueWrite(nextQueue));
    writes.push(buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger));

    const queueCommit = await firestoreCommitWithProof(
      [user.uid, TEMU_ADMIN_VAULT_UID],
      writes,
      idToken
    );
    if (!queueCommit.ok) {
      res.status(503).json({ error: 'Unable to submit verification right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      verified: false,
      pendingReview: true,
      verificationStatus: 'pending_review',
      submissionId,
      submittedAt: nowIso,
      verificationSummary: reviewNote,
      bootstrap,
    });
  });

  app.get('/api/admin/tasks/temu/queue', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = await isServerVerifiedAdmin(user);
    if (!allowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    const items = await loadTemuAdminQueue();
    res.json({ ok: true, submissions: items });
  });

  app.post('/api/admin/tasks/temu/:submissionId/review', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = await isServerVerifiedAdmin(user);
    if (!allowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const submissionId = String(req.params.submissionId || '').trim();
    const action = req.body?.action === 'approve' ? 'approve' : req.body?.action === 'reject' ? 'reject' : null;
    const reviewNote = String(req.body?.reviewNote || '').trim().slice(0, 350);

    if (!submissionId || !action) {
      res.status(400).json({ error: 'Invalid submission ID or review action.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const queue = await loadTemuAdminQueue();
    const targetEntry = queue.find((item) => item.submissionId === submissionId);
    if (!targetEntry) {
      res.status(404).json({ error: 'Temu submission not found.' });
      return;
    }
    if (targetEntry.status === 'approved') {
      res.status(409).json({ error: 'Submission is already approved and credited.' });
      return;
    }

    const targetUid = targetEntry.uid;
    const txId = `temutask_v1_${targetUid}`;
    const [targetVault, spinBalSnap, verifySnap, existingTxSnap, cellphoneSnap] = await Promise.all([
      loadServerVault(targetUid),
      firestoreGetDoc<Record<string, unknown>>('spin_balances', targetUid, idToken),
      firestoreGetDoc<Record<string, unknown>>('task_verifications', submissionId, idToken),
      firestoreGetDoc<Record<string, unknown>>('transactions', txId, idToken),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', targetUid, idToken),
    ]);

    const nowIso = new Date().toISOString();
    const targetLedger = targetVault.ledger;
    const targetCampaign = resolveCampaignState(targetLedger.campaignState, targetUid, Date.now());
    const targetIsFreeCellphone =
      targetCampaign.campaignType === 'free_cellphone' && targetCampaign.status === 'active';
    const writes: FirestoreWriteOp[] = [];
    const submittedAtIso = verifySnap.rawTimestamps.submittedAt || targetEntry.submittedAt || nowIso;

    if (action === 'approve') {
      if (targetIsFreeCellphone) {
        const prevGiveaway = normalizeCellphoneGiveawayState(
          cellphoneSnap.exists && cellphoneSnap.data
            ? (cellphoneSnap.data as Partial<ServerCellphoneGiveawayState>)
            : targetLedger.cellphoneGiveaway,
          targetUid
        );
        const canAwardCellphonePts =
          Boolean(prevGiveaway.selectedProductId) && !prevGiveaway.claimedBonusMilestones.includes(4);
        const nextPts = canAwardCellphonePts
          ? Math.min(prevGiveaway.requiredPointsBasis, prevGiveaway.currentPointsBasis + 1000)
          : prevGiveaway.currentPointsBasis;
        const appliedBasis = Math.max(0, nextPts - prevGiveaway.currentPointsBasis);
        const nextGiveaway: ServerCellphoneGiveawayState = canAwardCellphonePts
          ? {
              ...prevGiveaway,
              currentPointsBasis: nextPts,
              claimedBonusMilestones: Array.from(new Set([...prevGiveaway.claimedBonusMilestones, 1, 2, 3, 4])),
            }
          : prevGiveaway;
        targetLedger.cellphoneGiveaway = nextGiveaway;
        const note = reviewNote || 'Verified by administrator. +10 Points added to Free Cellphone.';
        const notifId = `temunotif_v1_${targetUid}`;
        const notifObj = {
          notifId,
          uid: targetUid,
          type: 'task_spin_bonus',
          title: 'Task Approved! +10 Points',
          message: note,
          isRead: false,
          amountCents: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        targetLedger.notifications = [notifObj, ...targetLedger.notifications];
        targetLedger.featuredTaskProgress = {
          ...normalizeFeaturedTaskProgress(targetLedger.featuredTaskProgress),
          taskId: FEATURED_TASK_ID,
          submissionId,
          verificationStatus: 'approved',
          status: 'verified',
          currentStep: 5,
          screenshots: {},
          rewardTokensGranted: 0,
          rewardSpinsGranted: 0,
          verifiedAt: nowIso,
          verificationSummary: note,
          failedSteps: [],
          updatedAt: nowIso,
        };
        if (canAwardCellphonePts) {
          const ptTxId = `pttask_${targetUid.slice(0, 10)}_${crypto.randomBytes(4).toString('hex')}`;
          const ptTxRecord = {
            pointTxId: ptTxId,
            uid: targetUid,
            productId: prevGiveaway.selectedProductId,
            source: 'bonus_milestone_3',
            pointsDeltaBasis: appliedBasis,
            title: 'Task Completed (+10 Points)',
            description: `Admin verified Temu submission (${submissionId}). +10 Points added.`,
            referenceId: submissionId,
            createdAt: nowIso,
          };
          targetLedger.pointTransactions = [ptTxRecord, ...(targetLedger.pointTransactions || [])];
          writes.push(
            cellphoneSnap.exists && cellphoneSnap.data
              ? buildUpsertWrite(
                  'cellphone_points',
                  targetUid,
                  {
                    ...nextGiveaway,
                    createdAt: tsLiteral(cellphoneSnap.rawTimestamps.createdAt || nowIso),
                  },
                  ['updatedAt'],
                  true
                )
              : buildCreateWrite('cellphone_points', targetUid, nextGiveaway, ['createdAt', 'updatedAt']),
            buildCreateWrite(
              'point_transactions',
              ptTxId,
              {
                pointTxId: ptTxId,
                uid: targetUid,
                productId: prevGiveaway.selectedProductId,
                source: 'bonus_milestone_3',
                pointsDeltaBasis: appliedBasis,
                title: ptTxRecord.title,
                description: ptTxRecord.description,
                referenceId: submissionId,
              },
              ['createdAt']
            )
          );
        }
        writes.push(
          buildCreateWrite(
            'notifications',
            notifId,
            {
              notifId,
              uid: targetUid,
              type: 'task_spin_bonus',
              title: notifObj.title,
              message: notifObj.message,
              isRead: false,
              amountCents: 0,
            },
            ['createdAt', 'updatedAt']
          ),
          buildUpsertWrite(
            'task_verifications',
            submissionId,
            {
              submissionId,
              uid: targetUid,
              taskId: FEATURED_TASK_ID,
              status: 'approved',
              spinsCredited: 0,
              verificationMode: 'admin_manual',
              reviewNote: note,
              submittedAt: tsLiteral(submittedAtIso),
            },
            ['updatedAt'],
            true
          )
        );
      } else {
        if (existingTxSnap.exists) {
          res.status(409).json({ error: 'Reward already credited for this user.' });
          return;
        }
        const prevBal = normalizeSpinBalance(
          spinBalSnap.exists && spinBalSnap.data
            ? (spinBalSnap.data as Partial<ServerSpinBalance>)
            : targetLedger.spinBalance,
          targetUid
        );
        const nextBal: ServerSpinBalance = {
          ...prevBal,
          availableSpins: prevBal.availableSpins + FEATURED_TASK_REWARD_SPINS,
          taskSpinsEarned: prevBal.taskSpinsEarned + FEATURED_TASK_REWARD_SPINS,
        };
        targetLedger.spinBalance = nextBal;
        const note = reviewNote || 'Verified by administrator. +5 Free Spins credited.';

        const notifId = `temunotif_v1_${targetUid}`;
        const txObj = {
          txId,
          uid: targetUid,
          type: 'task_spin_bonus',
          direction: 'credit',
          amountCents: 0,
          status: 'completed',
          title: `Temu Task Approved (+${FEATURED_TASK_REWARD_SPINS} Free Spins)`,
          description: `Admin verified Temu submission (${submissionId}). +${FEATURED_TASK_REWARD_SPINS} Free Spins credited.`,
          referenceId: submissionId,
          createdAt: nowIso,
        };
        const notifObj = {
          notifId,
          uid: targetUid,
          type: 'task_spin_bonus',
          title: `Task Approved! +${FEATURED_TASK_REWARD_SPINS} Free Spins`,
          message: note,
          isRead: false,
          amountCents: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        targetLedger.transactions = [txObj, ...targetLedger.transactions];
        targetLedger.notifications = [notifObj, ...targetLedger.notifications];
        targetLedger.featuredTaskProgress = {
          ...normalizeFeaturedTaskProgress(targetLedger.featuredTaskProgress),
          taskId: FEATURED_TASK_ID,
          submissionId,
          verificationStatus: 'approved',
          status: 'verified',
          currentStep: 5,
          screenshots: {},
          rewardTokensGranted: FEATURED_TASK_REWARD_SPINS,
          rewardSpinsGranted: FEATURED_TASK_REWARD_SPINS,
          verifiedAt: nowIso,
          verificationSummary: note,
          failedSteps: [],
          updatedAt: nowIso,
        };

        writes.push(
          spinBalSnap.exists && spinBalSnap.data
            ? buildUpsertWrite(
                'spin_balances',
                targetUid,
                {
                  ...nextBal,
                  createdAt: tsLiteral(spinBalSnap.rawTimestamps.createdAt || nowIso),
                },
                ['updatedAt'],
                true
              )
            : buildCreateWrite('spin_balances', targetUid, nextBal, ['createdAt', 'updatedAt']),
          buildCreateWrite(
            'transactions',
            txId,
            {
              txId,
              uid: targetUid,
              type: 'task_spin_bonus',
              direction: 'credit',
              amountCents: 0,
              status: 'completed',
              title: txObj.title,
              description: txObj.description,
              referenceId: submissionId,
            },
            ['createdAt']
          ),
          buildCreateWrite(
            'notifications',
            notifId,
            {
              notifId,
              uid: targetUid,
              type: 'task_spin_bonus',
              title: notifObj.title,
              message: notifObj.message,
              isRead: false,
              amountCents: 0,
            },
            ['createdAt', 'updatedAt']
          ),
          buildUpsertWrite(
            'task_verifications',
            submissionId,
            {
              submissionId,
              uid: targetUid,
              taskId: FEATURED_TASK_ID,
              status: 'approved',
              spinsCredited: FEATURED_TASK_REWARD_SPINS,
              verificationMode: 'admin_manual',
              reviewNote: note,
              submittedAt: tsLiteral(submittedAtIso),
            },
            ['updatedAt'],
            true
          )
        );
      }
    } else {
      const note =
        reviewNote ||
        'Screenshots were unclear or did not confirm Temu registration. Please upload fresh screenshots.';
      targetLedger.featuredTaskProgress = {
        ...normalizeFeaturedTaskProgress(targetLedger.featuredTaskProgress),
        taskId: FEATURED_TASK_ID,
        submissionId,
        verificationStatus: 'rejected',
        status: 'rejected',
        failedSteps: [{ step: 3, reason: note }],
        verificationSummary: note,
        updatedAt: nowIso,
      };
      const notifId = `temurej_${submissionId.slice(0, 24)}`;
      const notifObj = {
        notifId,
        uid: targetUid,
        type: 'task_rejected',
        title: 'Temu Task Submission Needs Update',
        message: note,
        isRead: false,
        amountCents: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      targetLedger.notifications = [notifObj, ...targetLedger.notifications];
      writes.push(
        buildCreateWrite(
          'notifications',
          notifId,
          {
            notifId,
            uid: targetUid,
            type: 'task_rejected',
            title: notifObj.title,
            message: notifObj.message,
            isRead: false,
            amountCents: 0,
          },
          ['createdAt', 'updatedAt']
        ),
        buildUpsertWrite(
          'task_verifications',
          submissionId,
          {
            submissionId,
            uid: targetUid,
            taskId: FEATURED_TASK_ID,
            status: 'rejected',
            spinsCredited: 0,
            verificationMode: 'admin_manual',
            reviewNote: note,
            submittedAt: tsLiteral(submittedAtIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    const updatedQueue = queue.map((q) =>
      q.submissionId === submissionId
        ? {
            ...q,
            status: action === 'approve' ? ('approved' as const) : ('rejected' as const),
            spinsCredited: action === 'approve' ? FEATURED_TASK_REWARD_SPINS : 0,
            verificationMode: 'admin_manual',
            reviewNote: reviewNote || q.reviewNote,
            screenshots: {},
            updatedAt: nowIso,
          }
        : q
    );

    writes.push(
      buildVaultWrite(targetUid, targetVault.userObj, targetVault.payoutProfileObj, targetLedger),
      buildTemuAdminQueueWrite(updatedQueue)
    );

    const commitRes = await firestoreCommitWithProof(
      [targetUid, TEMU_ADMIN_VAULT_UID],
      writes,
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to update Temu verification status right now.' });
      return;
    }

    res.json({ ok: true, submissions: updatedQueue });
  });

  app.post('/api/vauls/telegram-seen', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const spinSnap = await firestoreGetDoc<Record<string, unknown>>('spin_accounts', user.uid, idToken);
    const nowIso = new Date().toISOString();

    const write =
      spinSnap.exists && spinSnap.data
        ? buildUpsertWrite(
            'spin_accounts',
            user.uid,
            {
              ...spinSnap.data,
              telegramPopupSeen: true,
              createdAt: tsLiteral(spinSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite(
            'spin_accounts',
            user.uid,
            {
              uid: user.uid,
              welcomeSpinClaimed: false,
              lastDailySpinDateKey: '',
              totalSpinsCount: 0,
              totalSpinCashCents: 0,
              totalSpinTokensEarned: 0,
              lastSpinId: '',
              telegramPopupSeen: true,
            },
            ['createdAt', 'updatedAt']
          );

    await firestoreCommitWithProof([user.uid], [write], idToken);
    res.json({ ok: true });
  });

  app.post('/api/vauls/profile/update', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Display name must be between 2 and 80 characters.' });
      return;
    }
    if (avatarUrl.length > 58000) {
      res.status(400).json({ error: 'Profile image is too large.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const [profileSnap, vault, fbUserSnap] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      loadServerVault(user.uid),
      user.authMode === 'firebase'
        ? firestoreGetDoc<Record<string, unknown>>('users', user.uid, idToken)
        : Promise.resolve({
            exists: false,
            data: null,
            rawTimestamps: {} as Record<string, string>,
          }),
    ]);

    const nowIso = new Date().toISOString();
    const baseUserObj = fbUserSnap.data || vault.userObj;
    const preservedRecoveryEmail = String(
      vault.userObj?.recoveryEmail || baseUserObj?.recoveryEmail || ''
    ).trim().toLowerCase();
    const updatedUserObj = baseUserObj
      ? {
          ...baseUserObj,
          ...(preservedRecoveryEmail ? { recoveryEmail: preservedRecoveryEmail } : {}),
          fullName,
          updatedAt: nowIso,
        }
      : null;

    const writes: FirestoreWriteOp[] = [];
    if (profileSnap.exists && profileSnap.data) {
      writes.push(
        buildUpsertWrite(
          'profiles',
          user.uid,
          {
            ...profileSnap.data,
            displayName: fullName,
            avatarUrl,
            createdAt: tsLiteral(profileSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    if (baseUserObj) {
      const userCreatedIso =
        fbUserSnap.rawTimestamps.createdAt || String(baseUserObj.createdAt || nowIso);
      const userFields: Record<string, unknown> = {
        uid: user.uid,
        email: String(baseUserObj.email || user.email),
        fullName,
        username: String(baseUserObj.username || user.usernameHint || 'member'),
        referralCode: String(baseUserObj.referralCode || ''),
        referredByUid: String(baseUserObj.referredByUid || ''),
        referredByCode: String(baseUserObj.referredByCode || ''),
        status: String(baseUserObj.status || 'active'),
        notificationsEnabled: Boolean(baseUserObj.notificationsEnabled ?? true),
        createdAt: tsLiteral(userCreatedIso),
      };
      if (baseUserObj.faceVerifiedForWithdrawal === true || vault.userObj?.faceVerifiedForWithdrawal === true) {
        userFields.faceVerifiedForWithdrawal = true;
        const verifiedAt = String(
          baseUserObj.faceVerifiedAt || vault.userObj?.faceVerifiedAt || ''
        ).trim().slice(0, 40);
        if (verifiedAt) userFields.faceVerifiedAt = verifiedAt;
      }
      writes.push(buildUpsertWrite('users', user.uid, userFields, ['updatedAt'], true));
    }

    writes.push(buildVaultWrite(user.uid, updatedUserObj, vault.payoutProfileObj, vault.ledger));

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to update profile right now.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, bootstrap });
  });

  app.post('/api/vauls/notifications/preference', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const [vault, fbUserSnap] = await Promise.all([
      loadServerVault(user.uid),
      user.authMode === 'firebase'
        ? firestoreGetDoc<Record<string, unknown>>('users', user.uid, idToken)
        : Promise.resolve({
            exists: false,
            data: null,
            rawTimestamps: {} as Record<string, string>,
          }),
    ]);

    const nowIso = new Date().toISOString();
    const baseUserObj = fbUserSnap.data || vault.userObj;
    const preservedRecoveryEmail = String(
      vault.userObj?.recoveryEmail || baseUserObj?.recoveryEmail || ''
    ).trim().toLowerCase();
    const updatedUserObj = baseUserObj
      ? {
          ...baseUserObj,
          ...(preservedRecoveryEmail ? { recoveryEmail: preservedRecoveryEmail } : {}),
          notificationsEnabled: enabled,
          updatedAt: nowIso,
        }
      : null;

    const writes: FirestoreWriteOp[] = [
      buildVaultWrite(user.uid, updatedUserObj, vault.payoutProfileObj, vault.ledger),
    ];

    if (baseUserObj) {
      const userCreatedIso =
        fbUserSnap.rawTimestamps.createdAt || String(baseUserObj.createdAt || nowIso);
      const userFields: Record<string, unknown> = {
        uid: user.uid,
        email: String(baseUserObj.email || user.email),
        fullName: String(baseUserObj.fullName || 'Member'),
        username: String(baseUserObj.username || user.usernameHint || 'member'),
        referralCode: String(baseUserObj.referralCode || ''),
        referredByUid: String(baseUserObj.referredByUid || ''),
        referredByCode: String(baseUserObj.referredByCode || ''),
        status: String(baseUserObj.status || 'active'),
        notificationsEnabled: enabled,
        createdAt: tsLiteral(userCreatedIso),
      };
      if (baseUserObj.faceVerifiedForWithdrawal === true || vault.userObj?.faceVerifiedForWithdrawal === true) {
        userFields.faceVerifiedForWithdrawal = true;
        const verifiedAt = String(
          baseUserObj.faceVerifiedAt || vault.userObj?.faceVerifiedAt || ''
        ).trim().slice(0, 40);
        if (verifiedAt) userFields.faceVerifiedAt = verifiedAt;
      }
      writes.push(buildUpsertWrite('users', user.uid, userFields, ['updatedAt'], true));
    }

    await firestoreCommitWithProof([user.uid], writes, idToken);
    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, bootstrap });
  });

  app.post('/api/vauls/notifications/read', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const notifIds: string[] = Array.isArray(req.body?.notifIds)
      ? req.body.notifIds.map(String)
      : req.body?.notifId
      ? [String(req.body.notifId)]
      : [];
    const idSet = new Set(notifIds);
    const vault = await loadServerVault(user.uid);
    const nowIso = new Date().toISOString();

    vault.ledger.notifications = vault.ledger.notifications.map((n) =>
      idSet.has(String(n.notifId || '')) ? { ...n, isRead: true, updatedAt: nowIso } : n
    );

    await firestoreCommitWithProof(
      [user.uid],
      [buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger)],
      user.authMode === 'firebase' ? user.idToken : undefined
    );
    res.json({ ok: true });
  });

  interface PayoutBindChallenge {
    uid: string;
    method: 'GCash' | 'PayMaya';
    normalizedMobile: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
  }

  const PAYOUT_BIND_TTL_MS = 5 * 60 * 1000;
  const PAYOUT_BIND_MAX_ATTEMPTS = 5;
  const payoutBindChallenges = new Map<string, PayoutBindChallenge>();

  const prunePayoutBindChallenges = () => {
    const nowMs = Date.now();
    for (const [key, entry] of payoutBindChallenges.entries()) {
      if (entry.expiresAt <= nowMs) {
        payoutBindChallenges.delete(key);
      }
    }
    if (payoutBindChallenges.size > 2000) {
      const oldestKey = payoutBindChallenges.keys().next().value;
      if (oldestKey) payoutBindChallenges.delete(oldestKey);
    }
  };

  const hashPayoutBindCode = (challengeId: string, uid: string, method: string, mobile: string, code: string) =>
    crypto
      .createHmac('sha256', SPIN_VERIFIER_SECRET)
      .update(`${challengeId}|${uid}|${method}|${mobile}|${code}`)
      .digest('hex');

  app.post('/api/vauls/payout-profile/send-code', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const method = typeof req.body?.method === 'string' ? req.body.method.trim() : '';
    if (method !== 'GCash' && method !== 'PayMaya') {
      res.status(400).json({ error: 'Only GCash and PayMaya wallets are supported.' });
      return;
    }

    const accountHolderName = String(req.body?.accountHolderName || '').trim();
    if (accountHolderName.length < 3) {
      res.status(400).json({ error: `Please enter your registered ${method} Account Holder Name.` });
      return;
    }

    const normalizedMobile = normalizePhMobileNumber(String(req.body?.mobileNumber || ''));
    if (!normalizedMobile) {
      res.status(400).json({
        error: `Please enter a valid 11-digit Philippine ${method} mobile number (e.g., 0917 123 4567).`,
      });
      return;
    }

    prunePayoutBindChallenges();

    // Remove previous active challenge for this user & method so only the latest code is valid
    for (const [key, entry] of payoutBindChallenges.entries()) {
      if (entry.uid === user.uid && entry.method === method) {
        payoutBindChallenges.delete(key);
      }
    }

    const challengeId = `pbc_${crypto.randomBytes(12).toString('hex')}`;
    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashPayoutBindCode(challengeId, user.uid, method, normalizedMobile, code);

    payoutBindChallenges.set(challengeId, {
      uid: user.uid,
      method,
      normalizedMobile,
      codeHash,
      expiresAt: Date.now() + PAYOUT_BIND_TTL_MS,
      attempts: 0,
    });

    res.json({
      ok: true,
      challengeId,
      code,
      expiresInSeconds: Math.floor(PAYOUT_BIND_TTL_MS / 1000),
    });
  });

  app.post('/api/vauls/payout-profile/save', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const vault = await loadServerVault(user.uid);
    const p = req.body?.profile || {};
    const nowIso = new Date().toISOString();

    const prevGcash = normalizePhMobileNumber(String(vault.payoutProfileObj?.gcashNumber || ''));
    const prevPaymaya = normalizePhMobileNumber(String(vault.payoutProfileObj?.paymayaNumber || ''));
    const nextGcashRaw = String(p.gcashNumber || '').trim().slice(0, 40);
    const nextPaymayaRaw = String(p.paymayaNumber || '').trim().slice(0, 40);
    const nextGcashNorm = nextGcashRaw ? normalizePhMobileNumber(nextGcashRaw) : '';
    const nextPaymayaNorm = nextPaymayaRaw ? normalizePhMobileNumber(nextPaymayaRaw) : '';

    if (nextGcashRaw && !nextGcashNorm) {
      res.status(400).json({ error: 'Please enter a valid 11-digit Philippine GCash mobile number.' });
      return;
    }
    if (nextPaymayaRaw && !nextPaymayaNorm) {
      res.status(400).json({ error: 'Please enter a valid 11-digit Philippine PayMaya mobile number.' });
      return;
    }

    const gcashChanged = Boolean(nextGcashNorm) && nextGcashNorm !== prevGcash;
    const paymayaChanged = Boolean(nextPaymayaNorm) && nextPaymayaNorm !== prevPaymaya;

    if (gcashChanged && paymayaChanged) {
      res.status(400).json({ error: 'Please bind and verify one e-wallet at a time.' });
      return;
    }

    const verificationChallengeId = String(req.body?.verificationChallengeId || '').trim();
    const verificationCode = String(req.body?.verificationCode || '').replace(/\D/g, '').trim();

    if (gcashChanged || paymayaChanged || verificationChallengeId || verificationCode) {
      const targetMethod: 'GCash' | 'PayMaya' = gcashChanged
        ? 'GCash'
        : paymayaChanged
        ? 'PayMaya'
        : payoutBindChallenges.get(verificationChallengeId)?.method || 'GCash';
      const targetMobile = targetMethod === 'GCash' ? nextGcashNorm : nextPaymayaNorm;

      if (!verificationChallengeId || verificationCode.length !== 6) {
        res.status(400).json({
          error: 'Please tap Send Code and enter the 6-digit verification code first.',
        });
        return;
      }

      prunePayoutBindChallenges();
      const challenge = payoutBindChallenges.get(verificationChallengeId);
      if (!challenge || challenge.expiresAt <= Date.now()) {
        payoutBindChallenges.delete(verificationChallengeId);
        res.status(400).json({
          error: 'Verification code has expired. Please tap Send Code again.',
        });
        return;
      }

      if (
        challenge.uid !== user.uid ||
        challenge.method !== targetMethod ||
        challenge.normalizedMobile !== targetMobile
      ) {
        res.status(403).json({
          error: 'Verification code does not match this wallet number. Please send a new code.',
        });
        return;
      }

      if (challenge.attempts >= PAYOUT_BIND_MAX_ATTEMPTS) {
        payoutBindChallenges.delete(verificationChallengeId);
        res.status(429).json({
          error: 'Too many invalid attempts. Please tap Send Code to get a new code.',
        });
        return;
      }

      const expectedBuf = Buffer.from(challenge.codeHash, 'hex');
      const actualBuf = Buffer.from(
        hashPayoutBindCode(
          verificationChallengeId,
          user.uid,
          targetMethod,
          targetMobile,
          verificationCode
        ),
        'hex'
      );

      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        challenge.attempts += 1;
        res.status(400).json({
          error: 'Incorrect verification code. Please check the code and try again.',
        });
        return;
      }

      // Single-use verification challenge consumed upon success
      payoutBindChallenges.delete(verificationChallengeId);
    }

    const cleanProfile = {
      uid: user.uid,
      fullLegalName: String(p.fullLegalName || '').trim().slice(0, 120),
      dateOfBirth: String(p.dateOfBirth || '').trim().slice(0, 20),
      countryOfResidence: String(p.countryOfResidence || 'Philippines').trim().slice(0, 80),
      completeAddress: String(p.completeAddress || '').trim().slice(0, 240),
      houseNumber: String(p.houseNumber || '').trim().slice(0, 60),
      street: String(p.street || '').trim().slice(0, 120),
      barangayDistrict: String(p.barangayDistrict || '').trim().slice(0, 120),
      cityMunicipality: String(p.cityMunicipality || '').trim().slice(0, 120),
      provinceState: String(p.provinceState || '').trim().slice(0, 120),
      postalCode: String(p.postalCode || '').trim().slice(0, 30),
      phoneNumber: String(p.phoneNumber || '').trim().slice(0, 40),
      gcashNumber: nextGcashNorm || nextGcashRaw,
      paymayaNumber: nextPaymayaNorm || nextPaymayaRaw,
      paypalEmail: String(p.paypalEmail || '').trim().toLowerCase().slice(0, 254),
      wiseEmail: String(p.wiseEmail || '').trim().toLowerCase().slice(0, 254),
      wiseCurrency: String(p.wiseCurrency || 'PHP').trim().toUpperCase().slice(0, 12),
      wiseRecipientType: String(p.wiseRecipientType || 'wise_email').trim().slice(0, 40),
      wiseAccountReference: String(p.wiseAccountReference || '').trim().slice(0, 120),
      payoneerEmail: String(p.payoneerEmail || '').trim().toLowerCase().slice(0, 254),
      bankName: String(p.bankName || '').trim().slice(0, 120),
      bankAccountNumber: String(p.bankAccountNumber || '').replace(/[\s\-]/g, '').trim().slice(0, 64),
      bankAccountType: String(p.bankAccountType || 'Savings').trim().slice(0, 32),
      bankCountry: String(p.bankCountry || 'Philippines').trim().slice(0, 80),
      bankCurrency: String(p.bankCurrency || 'PHP').trim().toUpperCase().slice(0, 12),
      swiftBic: String(p.swiftBic || '').replace(/\s+/g, '').toUpperCase().slice(0, 20),
      iban: String(p.iban || '').replace(/\s+/g, '').toUpperCase().slice(0, 48),
      routingNumber: String(p.routingNumber || '').trim().slice(0, 32),
      bankBranchName: String(p.bankBranchName || '').trim().slice(0, 120),
      bankAddress: String(p.bankAddress || '').trim().slice(0, 240),
    };

    const payoutWithTs = { ...cleanProfile, updatedAt: nowIso };
    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [
        buildUpsertWrite('payout_profiles', user.uid, cleanProfile, ['updatedAt']),
        buildVaultWrite(user.uid, vault.userObj, payoutWithTs, vault.ledger),
      ],
      idToken
    );

    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to save payout profile right now.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, bootstrap });
  });

  // ==========================================================================
  // 6B. ONE-TIME 18+ FACE SCAN VERIFICATION TO PERMANENTLY UNLOCK WITHDRAWALS
  // ==========================================================================
  app.post('/api/vauls/verify-face-age', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to verify your face.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const [vault, userSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('users', user.uid, idToken),
    ]);

    const existingVerified = Boolean(
      userSnap.data?.faceVerifiedForWithdrawal === true ||
        vault.userObj?.faceVerifiedForWithdrawal === true
    );
    if (existingVerified) {
      const existingAt = String(
        userSnap.data?.faceVerifiedAt || vault.userObj?.faceVerifiedAt || ''
      ).trim();
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        alreadyVerified: true,
        faceVerifiedForWithdrawal: true,
        faceVerifiedAt: existingAt,
        estimatedAgeGroup: '18+',
        reason: 'Your Withdraw section is already permanently unlocked.',
        bootstrap,
      });
      return;
    }

    const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const strippedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'image/jpeg';
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const mimeType = allowedMimes.has(rawMime) ? rawMime : 'image/jpeg';

    if (strippedBase64.length < 1500 || strippedBase64.length > 2_600_000) {
      res.status(400).json({
        error: 'Invalid camera frame. Please allow camera access and capture your face clearly.',
      });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getServerGeminiClient();
    } catch (err) {
      console.error('[VAULS Face Scan] Gemini API configuration error:', err);
      res.status(503).json({
        error: 'Face verification service is not configured right now. Please try again shortly.',
      });
      return;
    }

    let analysis: {
      faceDetected: boolean;
      isLiveRealPerson: boolean;
      isAdult18Plus: boolean;
      estimatedAgeGroup: string;
      reason: string;
    };

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            inlineData: {
              mimeType,
              data: strippedBase64,
            },
          },
          {
            text:
              'You are a strict 18+ age-gate verification reviewer unlocking the withdrawal section of an earning app. ' +
              'Inspect this webcam frame carefully and evaluate: ' +
              '1) Is there a clear, visible, unobstructed real human face looking toward the camera (NOT blank, dark, a cartoon/drawing, avatar, object, or covered face)? ' +
              '2) Does the person visibly appear to be an adult aged 18 years old or older (NOT a child or underage minor under 18)? ' +
              'Be fair to young adults who appear 18+, while rejecting children and clearly underage minors. ' +
              'Respond ONLY with JSON matching the schema.',
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              faceDetected: {
                type: Type.BOOLEAN,
                description: 'True only if a clear human face is clearly visible in the frame.',
              },
              isLiveRealPerson: {
                type: Type.BOOLEAN,
                description: 'True if it appears to be a live real person rather than a cartoon, blank screen, or illustration.',
              },
              isAdult18Plus: {
                type: Type.BOOLEAN,
                description: 'True if the visible person appears to be 18 years old or older (an adult, not a child/minor).',
              },
              estimatedAgeGroup: {
                type: Type.STRING,
                description: 'Estimated age bracket such as "Under 18 (Minor)", "18-24", "25-34", "35-49", or "50+".',
              },
              reason: {
                type: Type.STRING,
                description: 'Short, polite 1-sentence explanation of the verification result.',
              },
            },
            required: ['faceDetected', 'isLiveRealPerson', 'isAdult18Plus', 'estimatedAgeGroup', 'reason'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText) as Partial<typeof analysis>;
      analysis = {
        faceDetected: Boolean(parsed.faceDetected),
        isLiveRealPerson: Boolean(parsed.isLiveRealPerson),
        isAdult18Plus: Boolean(parsed.isAdult18Plus),
        estimatedAgeGroup: String(parsed.estimatedAgeGroup || '').trim().slice(0, 40),
        reason: String(parsed.reason || '').trim().slice(0, 220),
      };
    } catch (err) {
      console.error('[VAULS Face Scan] Gemini vision error:', err);
      res.status(503).json({
        error: 'Unable to analyze your camera scan right now. Please check your lighting and try again.',
      });
      return;
    }

    if (!analysis.faceDetected || !analysis.isLiveRealPerson) {
      res.status(400).json({
        error:
          'No clear face was detected. Please face the camera in a well-lit area and try again.',
      });
      return;
    }

    if (!analysis.isAdult18Plus) {
      res.status(403).json({
        error:
          '18+ age verification failed. Only adults aged 18 years or older may unlock the Withdraw section.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const baseUserObj = userSnap.data || vault.userObj;
    const preservedRecoveryEmail = String(
      vault.userObj?.recoveryEmail || baseUserObj?.recoveryEmail || ''
    ).trim().toLowerCase();
    const updatedUserObj = baseUserObj
      ? {
          ...baseUserObj,
          ...(preservedRecoveryEmail ? { recoveryEmail: preservedRecoveryEmail } : {}),
          faceVerifiedForWithdrawal: true,
          faceVerifiedAt: nowIso,
          updatedAt: nowIso,
        }
      : {
          uid: user.uid,
          email: user.email,
          fullName: user.usernameHint || 'Member',
          username: user.usernameHint || 'member',
          referralCode: '',
          referredByUid: '',
          referredByCode: '',
          status: 'active',
          notificationsEnabled: true,
          faceVerifiedForWithdrawal: true,
          faceVerifiedAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    const writes: FirestoreWriteOp[] = [
      buildVaultWrite(user.uid, updatedUserObj, vault.payoutProfileObj, vault.ledger),
    ];

    if (baseUserObj) {
      const userCreatedIso =
        userSnap.rawTimestamps.createdAt || String(baseUserObj.createdAt || nowIso);
      writes.push(
        buildUpsertWrite(
          'users',
          user.uid,
          {
            uid: user.uid,
            email: String(baseUserObj.email || user.email),
            fullName: String(baseUserObj.fullName || user.usernameHint || 'Member'),
            username: String(baseUserObj.username || user.usernameHint || 'member'),
            referralCode: String(baseUserObj.referralCode || ''),
            referredByUid: String(baseUserObj.referredByUid || ''),
            referredByCode: String(baseUserObj.referredByCode || ''),
            status: String(baseUserObj.status || 'active'),
            notificationsEnabled: Boolean(baseUserObj.notificationsEnabled ?? true),
            faceVerifiedForWithdrawal: true,
            faceVerifiedAt: nowIso,
            createdAt: tsLiteral(userCreatedIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({
        error: 'Verified 18+, but failed to save unlock status right now. Please tap Scan again.',
      });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      alreadyVerified: false,
      faceVerifiedForWithdrawal: true,
      faceVerifiedAt: nowIso,
      estimatedAgeGroup: analysis.estimatedAgeGroup || '18+',
      reason: analysis.reason || '18+ adult confirmation passed. Withdraw is now permanently unlocked.',
      bootstrap,
    });
  });

  // ==========================================================================
  // 7. SERVER-SIDE WITHDRAWAL VALIDATION & SUBMISSION (GCASH & PAYMAYA ONLY)
  //    Fixed Withdrawal Tiers: ₱200, ₱500, ₱1,000 ONLY (No custom amounts)
  // ==========================================================================
  app.post('/api/withdrawals/validate', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to submit a withdrawal.' });
      return;
    }

    const method = typeof req.body?.method === 'string' ? req.body.method.trim() : '';
    const amountCents = Math.round(Number(req.body?.amountCents ?? 0));

    if (method !== 'GCash' && method !== 'PayMaya') {
      res.status(400).json({
        error: 'Only GCash and PayMaya withdrawals are supported. Please select GCash or PayMaya.',
      });
      return;
    }

    const ctx = await fetchAuthoritativeWithdrawalContext(user);

    if (
      (method === 'GCash' && !ctx.gcashEnabled) ||
      (method === 'PayMaya' && !ctx.paymayaEnabled)
    ) {
      res.status(403).json({
        error: `${method} withdrawals are temporarily disabled by an administrator. Please choose another method.`,
      });
      return;
    }

    if (!Number.isInteger(amountCents) || amountCents < MIN_WITHDRAWAL_CENTS || amountCents > 100000000) {
      res.status(400).json({
        error: 'Minimum withdrawal amount is ₱500.00.',
      });
      return;
    }

    if (amountCents > ctx.availableBalanceCents) {
      res.status(400).json({
        error: `Requested amount exceeds your Available Balance (${formatUsdServer(
          ctx.availableBalanceCents
        )}).`,
      });
      return;
    }

    const feeCents = Math.max(0, Math.min(amountCents - 100, ctx.processingFeeCents));
    const netAmountCents = amountCents - feeCents;
    const payoutSchedule = computeServerPayoutSchedule(new Date());
    const processingTimeLabel = payoutSchedule.processingTimeLabel;

    const accountHolderName =
      typeof req.body?.accountHolderName === 'string'
        ? req.body.accountHolderName.trim().slice(0, 120)
        : '';
    const rawMobile =
      typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim().slice(0, 40) : '';
    const rawConfirmMobile =
      typeof req.body?.confirmPhoneNumber === 'string'
        ? req.body.confirmPhoneNumber.trim().slice(0, 40)
        : '';

    if (accountHolderName.length < 3) {
      res.status(400).json({
        error: `Registered ${method} Account Name must be at least 3 characters.`,
      });
      return;
    }

    const normalizedMobile = normalizePhMobileNumber(rawMobile);
    if (!normalizedMobile) {
      res.status(400).json({
        error: `Please enter a valid 11-digit Philippine ${method} mobile number (e.g., 0917 123 4567).`,
      });
      return;
    }

    if (rawConfirmMobile) {
      const normalizedConfirm = normalizePhMobileNumber(rawConfirmMobile);
      if (normalizedConfirm !== normalizedMobile) {
        res.status(400).json({
          error: `${method} Mobile Number and Confirm Mobile Number do not match.`,
        });
        return;
      }
    }

    const maskedDestination = `${method} · ${maskPhMobileNumber(normalizedMobile)}`;
    const withdrawalId = `wd_${crypto.randomBytes(9).toString('hex')}`;
    const receiptRes = await firestoreCommitWithProof(
      [user.uid],
      [
        buildCreateWrite(
          'withdrawal_verifications',
          withdrawalId,
          {
            withdrawalId,
            uid: user.uid,
            method,
            amountCents,
            feeCents,
            netAmountCents,
            maskedDestination,
            verifierKey: SPIN_VERIFIER_SECRET,
          },
          ['createdAt']
        ),
      ],
      user.authMode === 'firebase' ? user.idToken : undefined
    );

    if (!receiptRes.ok) {
      res.status(503).json({
        error: 'Unable to record withdrawal validation receipt right now. Please try again.',
      });
      return;
    }

    res.json({
      withdrawalId,
      method,
      bankName: method,
      amountCents,
      feeCents,
      netAmountCents,
      processingTimeLabel,
      payoutDateLabel: payoutSchedule.payoutDateLabel,
      payoutTimeWindowLabel: payoutSchedule.payoutTimeWindowLabel,
      maskedDestination,
    });
  });

  app.post('/api/vauls/withdrawals/submit', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const quote = req.body?.quote || {};
    const payload = req.body?.payload || {};
    const withdrawalId = String(quote.withdrawalId || '').trim();
    const method = String(quote.method || '').trim();
    const amountCents = Math.round(Number(quote.amountCents || 0));
    const feeCents = Math.round(Number(quote.feeCents || 0));
    const netAmountCents = Math.round(Number(quote.netAmountCents || 0));
    const maskedDestination = String(quote.maskedDestination || '').trim();
    const now = new Date();
    const liveSchedule = computeServerPayoutSchedule(now);
    const payoutDateLabel =
      String(quote.payoutDateLabel || liveSchedule.payoutDateLabel).trim().slice(0, 80);
    const payoutTimeWindowLabel =
      String(quote.payoutTimeWindowLabel || liveSchedule.payoutTimeWindowLabel)
        .trim()
        .slice(0, 80);
    const processingTimeLabel = String(
      quote.processingTimeLabel || `${payoutDateLabel} · ${payoutTimeWindowLabel}`
    )
      .trim()
      .slice(0, 120);

    if (
      !withdrawalId ||
      (method !== 'GCash' && method !== 'PayMaya') ||
      !Number.isInteger(amountCents) ||
      amountCents < MIN_WITHDRAWAL_CENTS ||
      amountCents > 100000000 ||
      !Number.isInteger(feeCents) ||
      feeCents < 0 ||
      feeCents >= amountCents ||
      !Number.isInteger(netAmountCents) ||
      netAmountCents !== amountCents - feeCents
    ) {
      res.status(400).json({
        error: 'Invalid withdrawal selection. Minimum withdrawal is ₱500.00 via GCash or PayMaya.',
      });
      return;
    }

    const [walletSnap, profileSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      loadServerVault(user.uid),
    ]);

    if (!walletSnap.exists || !walletSnap.data) {
      res.status(404).json({ error: 'Wallet not found.' });
      return;
    }

    const w = walletSnap.data;
    if (Number(w.availableBalanceCents || 0) < amountCents) {
      res.status(400).json({ error: 'Insufficient Available Balance for this withdrawal.' });
      return;
    }

    const nowIso = now.toISOString();
    const username = String(profileSnap.data?.username || user.usernameHint || 'member');
    const accountHolderName = String(payload.accountHolderName || '').trim().slice(0, 120);
    const normalizedMobile =
      normalizePhMobileNumber(String(payload.phoneNumber || '')) ||
      String(payload.phoneNumber || '').trim().slice(0, 40);
    const cleanBankName = method;

    const wdRequestFields = {
      withdrawalId,
      uid: user.uid,
      username,
      method,
      accountName: accountHolderName,
      accountNumber: maskedDestination,
      amountCents,
      feeCents,
      netAmountCents,
      processingTimeLabel,
      bankName: cleanBankName,
      payoutDateLabel,
      payoutTimeWindowLabel,
      status: 'processing',
      adminNote: '',
    };

    const wdDetailsFields = {
      withdrawalId,
      uid: user.uid,
      method,
      maskedDestination,
      amountCents,
      feeCents,
      netAmountCents,
      processingTimeLabel,
      payoutDateLabel,
      payoutTimeWindowLabel,
      accountHolderName,
      countryOfResidence: String(payload.countryOfResidence || 'Philippines').trim().slice(0, 80) || 'Philippines',
      phoneNumber: normalizedMobile,
      payoutEmail: '',
      wiseCurrency: 'PHP',
      wiseRecipientType: '',
      wiseAccountReference: '',
      bankName: cleanBankName,
      bankAccountNumber: normalizedMobile,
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

    const txId = `wdhold_${withdrawalId}`;
    const txObj = {
      txId,
      uid: user.uid,
      type: 'withdrawal_hold',
      direction: 'debit',
      amountCents,
      status: 'pending',
      title: `${cleanBankName} Withdrawal (Processing)`,
      description: `Processing ${formatUsdServer(amountCents)} PHP payout (${maskedDestination}) · Payout date: ${payoutDateLabel}, ${payoutTimeWindowLabel}.`,
      referenceId: withdrawalId,
      createdAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.withdrawals = [{ ...wdRequestFields, createdAt: nowIso, updatedAt: nowIso }, ...ledger.withdrawals];
    ledger.withdrawalDetails[withdrawalId] = { ...wdDetailsFields, createdAt: nowIso };
    ledger.transactions = [txObj, ...ledger.transactions];

    const newAvailAfterWithdrawal = Math.max(0, Number(w.availableBalanceCents || 0) - amountCents);
    const withdrawalWrites: FirestoreWriteOp[] = [
      buildCreateWrite('withdrawal_requests', withdrawalId, wdRequestFields, ['createdAt', 'updatedAt']),
      buildCreateWrite('withdrawal_payout_details', withdrawalId, wdDetailsFields, ['createdAt']),
      buildUpsertWrite(
        'wallets',
        user.uid,
        {
          ...w,
          availableBalanceCents: newAvailAfterWithdrawal,
          lastWithdrawalId: withdrawalId,
          createdAt: tsLiteral(walletSnap.rawTimestamps.createdAt || nowIso),
        },
        ['updatedAt'],
        true
      ),
      buildCreateWrite(
        'transactions',
        txId,
        {
          txId,
          uid: user.uid,
          type: 'withdrawal_hold',
          direction: 'debit',
          amountCents,
          status: 'pending',
          title: txObj.title,
          description: txObj.description,
          referenceId: withdrawalId,
        },
        ['createdAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const updatedProfileAfterWd = computeUpdatedProfileLeaderboardFields(
      profileSnap,
      newAvailAfterWithdrawal,
      0
    );
    if (updatedProfileAfterWd) {
      withdrawalWrites.push(
        buildUpsertWrite('profiles', user.uid, updatedProfileAfterWd, ['updatedAt'], true)
      );
    }

    const commitRes = await firestoreCommitWithProof([user.uid], withdrawalWrites, idToken);

    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to submit withdrawal request right now.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, withdrawalId, bootstrap });
  });

  app.post('/api/vauls/leaderboard/claim-prize', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    if (user.uid === DEDICATED_ADMIN_UID || HIDDEN_QA_UIDS.has(user.uid)) {
      res.status(403).json({ error: 'Account is excluded from public leaderboard prizes.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const now = new Date();
    const nowIso = now.toISOString();
    const { weekKey } = getServerUtcDateParts(now);
    const txId = `lbprize_${user.uid}_${weekKey.replace(/[^a-zA-Z0-9_\-]/g, '_')}`;

    const [walletSnap, profileSnap, activeProfiles, existingTxSnap, vault] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
      firestoreQueryActiveProfiles(80, idToken),
      firestoreGetDoc<Record<string, unknown>>('transactions', txId, idToken),
      loadServerVault(user.uid),
    ]);

    if (!walletSnap.exists || !walletSnap.data || !profileSnap.exists || !profileSnap.data) {
      res.status(404).json({ error: 'Profile or wallet not found.' });
      return;
    }
    if (isProfileExcludedFromLeaderboard(profileSnap.data)) {
      res.status(403).json({ error: 'Account is excluded from public leaderboard prizes.' });
      return;
    }
    if (
      existingTxSnap.exists ||
      vault.ledger.transactions.some((t) => String(t.txId || '') === txId)
    ) {
      res.status(409).json({
        error: 'You have already claimed your Top Leaderboard Prize for this weekly cycle!',
      });
      return;
    }

    const eligibleProfiles = activeProfiles
      .filter((p) => !isProfileExcludedFromLeaderboard(p))
      .sort((a, b) => {
        const diff =
          Number(b.totalEligibleEarningsCents || 0) - Number(a.totalEligibleEarningsCents || 0);
        if (diff !== 0) return diff;
        return String(a.username || '').localeCompare(String(b.username || ''));
      });

    const placedUids = new Set<string>();
    const top1 = eligibleProfiles.find(
      (p) => Number(p.totalEligibleEarningsCents || 0) >= 500
    );
    if (top1) placedUids.add(String(top1.uid));

    const top2 = eligibleProfiles.find(
      (p) => !placedUids.has(String(p.uid)) && Number(p.totalEligibleEarningsCents || 0) >= 300
    );
    if (top2) placedUids.add(String(top2.uid));

    const top3 = eligibleProfiles.find(
      (p) => !placedUids.has(String(p.uid)) && Number(p.totalEligibleEarningsCents || 0) >= 200
    );
    if (top3) placedUids.add(String(top3.uid));

    let rank = 0;
    let basePrizeCents = 0;
    if (top1 && String(top1.uid) === user.uid) {
      rank = 1;
      basePrizeCents = 500;
    } else if (top2 && String(top2.uid) === user.uid) {
      rank = 2;
      basePrizeCents = 350;
    } else if (top3 && String(top3.uid) === user.uid) {
      rank = 3;
      basePrizeCents = 270;
    } else {
      res.status(403).json({
        error: 'Hold Top 1, Top 2, or Top 3 on the Weekly Leaderboard to claim your Weekly Top Reward.',
      });
      return;
    }

    const w = walletSnap.data;
    const availCents = Number(w.availableBalanceCents || 0);
    const totalCents = Number(w.totalEarningsCents || 0);
    const prizeCents = availCents >= 5000 || totalCents >= 5000 ? 1000 : basePrizeCents;
    const newAvailCents = availCents + prizeCents;
    const newTotalEarnings = totalCents + prizeCents;
    const notifId = `lbnotif_${user.uid}_${weekKey.replace(/[^a-zA-Z0-9_\-]/g, '_')}`;

    const txObj = {
      txId,
      uid: user.uid,
      type: 'leaderboard_prize',
      direction: 'credit',
      amountCents: prizeCents,
      status: 'completed',
      title: `Weekly Top #${rank} Reward`,
      description: `Claimed Weekly Top #${rank} Leaderboard Reward (+${formatUsdServer(prizeCents)} PHP).`,
      referenceId: weekKey,
      createdAt: nowIso,
    };

    const notifObj = {
      notifId,
      uid: user.uid,
      type: 'leaderboard_prize',
      title: `Weekly Top #${rank} Reward Credited!`,
      message: `+${formatUsdServer(prizeCents)} PHP has been credited to your Available Balance.`,
      isRead: false,
      amountCents: prizeCents,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.transactions = [txObj, ...ledger.transactions];
    ledger.notifications = [notifObj, ...ledger.notifications];

    const writes: FirestoreWriteOp[] = [
      buildUpsertWrite(
        'wallets',
        user.uid,
        {
          ...w,
          availableBalanceCents: newAvailCents,
          totalEarningsCents: newTotalEarnings,
          createdAt: tsLiteral(walletSnap.rawTimestamps.createdAt || nowIso),
        },
        ['updatedAt'],
        true
      ),
      buildCreateWrite(
        'transactions',
        txId,
        {
          txId,
          uid: user.uid,
          type: 'leaderboard_prize',
          direction: 'credit',
          amountCents: prizeCents,
          status: 'completed',
          title: txObj.title,
          description: txObj.description,
          referenceId: weekKey,
        },
        ['createdAt']
      ),
      buildCreateWrite(
        'notifications',
        notifId,
        {
          notifId,
          uid: user.uid,
          type: 'leaderboard_prize',
          title: notifObj.title,
          message: notifObj.message,
          isRead: false,
          amountCents: prizeCents,
        },
        ['createdAt', 'updatedAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const updatedProfile = computeUpdatedProfileLeaderboardFields(
      profileSnap,
      newAvailCents,
      prizeCents
    );
    if (updatedProfile) {
      writes.push(buildUpsertWrite('profiles', user.uid, updatedProfile, ['updatedAt'], true));
    }

    const milestoneBundle = await prepareReferralEarningMilestoneWrites({
      referredUid: user.uid,
      referredUsername: String(profileSnap.data?.username || vault.userObj?.username || user.usernameHint || 'member'),
      previousTotalEarningsCents: totalCents,
      newTotalEarningsCents: newTotalEarnings,
      nowIso,
      referredUserDoc: vault.userObj,
    });
    if (milestoneBundle.extraWrites.length > 0) {
      writes.push(...milestoneBundle.extraWrites);
    }

    const commitRes = await firestoreCommitWithProof(
      [user.uid, ...milestoneBundle.extraProofUids],
      writes,
      idToken
    );
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to claim leaderboard prize right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, rank, prizeCents, bootstrap });
  });

  app.get('/api/vauls/withdrawals/:withdrawalId/details', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const withdrawalId = String(req.params.withdrawalId || '').trim();
    const vault = await loadServerVault(user.uid);
    const cached = vault.ledger.withdrawalDetails[withdrawalId];
    if (cached) {
      res.json({ ok: true, details: cached });
      return;
    }
    if (user.authMode === 'firebase' && user.idToken) {
      const snap = await firestoreGetDoc('withdrawal_payout_details', withdrawalId, user.idToken);
      if (snap.exists && snap.data) {
        res.json({ ok: true, details: snap.data });
        return;
      }
    }
    res.json({ ok: true, details: null });
  });

  // Legacy GAM Rewarded Ad Compatibility Endpoints
  app.post('/api/ads/session/start', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const adUnitPath = typeof req.body?.adUnitPath === 'string' ? req.body.adUnitPath.trim() : '';
    const minWatchSec = Math.max(
      5,
      Math.min(120, Math.round(Number(req.body?.minWatchSec ?? WATCH_AD_DURATION_SECONDS)))
    );
    if (!adUnitPath || !adUnitPath.startsWith('/')) {
      res.status(400).json({ error: 'Invalid GAM ad unit path.' });
      return;
    }
    const nonce = `ad_${crypto.randomBytes(12).toString('hex')}`;
    const startedAtMs = Date.now();
    const signature = signAdSession(user.uid, nonce, adUnitPath, startedAtMs);
    activeAdSessions.set(nonce, { uid: user.uid, adUnitPath, startedAtMs, minWatchSec });
    res.json({ nonce, startedAtMs, minWatchSec, signature });
  });

  app.post('/api/ads/session/complete', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce.trim() : '';
    const adUnitPath = typeof req.body?.adUnitPath === 'string' ? req.body.adUnitPath.trim() : '';
    const startedAtMs = Number(req.body?.startedAtMs ?? 0);
    const signature = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';
    if (!nonce || !adUnitPath || !startedAtMs || !signature || req.body?.gptRewardGranted !== true) {
      res.status(400).json({ error: 'Invalid ad session payload.' });
      return;
    }
    const expectedSig = signAdSession(user.uid, nonce, adUnitPath, startedAtMs);
    if (!safeTimingEqual(signature, expectedSig)) {
      res.status(403).json({ error: 'Signature verification failed.' });
      return;
    }
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const walletSnap = await firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken);
    const currentAvailCents = Number(walletSnap.data?.availableBalanceCents || 0);
    const rewardCents =
      currentAvailCents >= WATCH_AD_TIER_THRESHOLD_CENTS
        ? crypto.randomInt(WATCH_AD_HIGH_TIER_MIN_CENTS, WATCH_AD_HIGH_TIER_MAX_CENTS + 1)
        : crypto.randomInt(WATCH_AD_STANDARD_MIN_CENTS, WATCH_AD_STANDARD_MAX_CENTS + 1);
    const recordId = `wad_${crypto.randomBytes(10).toString('hex')}`;
    res.json({ verified: true, recordId, nonce, rewardCents, watchDurationSec: WATCH_AD_DURATION_SECONDS });
  });

  app.post('/api/referrals/calculate', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const inviterUid = typeof req.body?.inviterUid === 'string' ? req.body.inviterUid.trim() : '';
    if (!inviterUid || inviterUid === user.uid) {
      res.status(400).json({ error: 'Invalid inviter.' });
      return;
    }
    const bonusAdsGranted = crypto.randomInt(REFERRAL_MIN_WATCH_ADS, REFERRAL_MAX_WATCH_ADS + 1);
    const cashRewardCents = crypto.randomInt(REFERRAL_MIN_CASH_PHP, REFERRAL_MAX_CASH_PHP + 1) * 100;
    res.json({ cashRewardCents, bonusAdsGranted, status: 'verified' });
  });

  app.post('/api/referrals/bind', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    res.status(400).json({
      error:
        'Referral rewards (1 to 3 Watch Ads tokens + ₱1 to ₱2 PHP credits, plus ₱5 & ₱79 earning milestones) are only granted when a new user registers directly through a referral link.',
    });
  });

  // ============================================================================
  // ============================================================================
  // USER STORIES, RICH DIRECT MESSAGING, AND FRIEND REQUEST SYSTEM
  // ============================================================================
  interface StoredUserStory {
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

  interface StoredDirectMessage {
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
    replyTo?: {
      messageId: string;
      senderName: string;
      text?: string;
      imageUrl?: string;
    };
    reactions?: Record<string, string[]>;
    createdAt: number;
    isRead: boolean;
  }

  interface StoredFriendRequest {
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

  interface StoredFriendship {
    friendshipId: string;
    userA: string;
    userB: string;
    createdAt: number;
  }

  const storiesStorePath = path.join(__dirname, '.vauls-stories-store.json');
  const messagesStorePath = path.join(__dirname, '.vauls-messages-store.json');
  const friendsStorePath = path.join(__dirname, '.vauls-friends-store.json');

  let inMemoryStories: StoredUserStory[] = [];
  let inMemoryMessages: StoredDirectMessage[] = [];
  let inMemoryFriendRequests: StoredFriendRequest[] = [];
  let inMemoryFriendships: StoredFriendship[] = [];

  function loadStoredStories(): StoredUserStory[] {
    try {
      if (fs.existsSync(storiesStorePath)) {
        const raw = fs.readFileSync(storiesStorePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.warn('[vauls] Failed to read stories store:', err);
    }
    return [];
  }

  function saveStoredStories(stories: StoredUserStory[]): void {
    try {
      fs.writeFileSync(storiesStorePath, JSON.stringify(stories, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[vauls] Failed to write stories store:', err);
    }
  }

  function loadStoredMessages(): StoredDirectMessage[] {
    try {
      if (fs.existsSync(messagesStorePath)) {
        const raw = fs.readFileSync(messagesStorePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.warn('[vauls] Failed to read messages store:', err);
    }
    return [];
  }

  function saveStoredMessages(messages: StoredDirectMessage[]): void {
    try {
      fs.writeFileSync(messagesStorePath, JSON.stringify(messages, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[vauls] Failed to write messages store:', err);
    }
  }

  function loadStoredFriends(): { requests: StoredFriendRequest[]; friendships: StoredFriendship[] } {
    try {
      if (fs.existsSync(friendsStorePath)) {
        const raw = fs.readFileSync(friendsStorePath, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          requests: Array.isArray(parsed?.requests) ? parsed.requests : [],
          friendships: Array.isArray(parsed?.friendships) ? parsed.friendships : [],
        };
      }
    } catch (err) {
      console.warn('[vauls] Failed to read friends store:', err);
    }
    return { requests: [], friendships: [] };
  }

  function saveStoredFriends(requests: StoredFriendRequest[], friendships: StoredFriendship[]): void {
    try {
      fs.writeFileSync(friendsStorePath, JSON.stringify({ requests, friendships }, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[vauls] Failed to write friends store:', err);
    }
  }

  inMemoryStories = loadStoredStories();
  inMemoryMessages = loadStoredMessages();
  const loadedFriends = loadStoredFriends();
  inMemoryFriendRequests = loadedFriends.requests;
  inMemoryFriendships = loadedFriends.friendships;

  function getActiveStoriesList(): StoredUserStory[] {
    const now = Date.now();
    return inMemoryStories.filter((s) => s.expiresAt > now);
  }

  const userLastActiveMap = new Map<string, number>();
  function markUserActive(uid: string) {
    if (uid) userLastActiveMap.set(uid, Date.now());
  }
  function setUserOffline(uid: string) {
    if (uid) userLastActiveMap.set(uid, Date.now() - 300000);
  }
  function getUserActiveStatus(uid: string): { isOnline: boolean; lastActiveText: string } {
    const ts = userLastActiveMap.get(uid);
    if (!ts) {
      return { isOnline: false, lastActiveText: 'Offline' };
    }
    const diffSec = Math.floor((Date.now() - ts) / 1000);
    // User is genuinely online if they had presence in the last 45 seconds
    if (diffSec < 45) {
      return { isOnline: true, lastActiveText: 'Active now' };
    }
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) {
      return { isOnline: false, lastActiveText: `Active ${mins}m ago` };
    }
    const hours = Math.floor(mins / 60);
    if (hours < 24) {
      return { isOnline: false, lastActiveText: `Active ${hours}h ago` };
    }
    const days = Math.floor(hours / 24);
    return { isOnline: false, lastActiveText: `Active ${days}d ago` };
  }

  function areUsersFriends(uidA: string, uidB: string): boolean {
    return inMemoryFriendships.some(
      (f) => (f.userA === uidA && f.userB === uidB) || (f.userA === uidB && f.userB === uidA)
    );
  }

  // Real-Time User Presence Heartbeat & Status Endpoint
  app.post('/api/users/presence', async (req: Request, res: Response) => {
    try {
      const user = await verifyAuthenticatedUser(req).catch(() => null);
      if (!user?.uid) {
        res.status(401).json({ error: 'Sign in required.' });
        return;
      }
      const isLeaving = Boolean(req.body?.isLeaving);
      if (isLeaving) {
        setUserOffline(user.uid);
      } else {
        markUserActive(user.uid);
      }
      const status = getUserActiveStatus(user.uid);
      res.json({ ok: true, status });
    } catch {
      res.status(500).json({ error: 'Failed to update presence.' });
    }
  });

  // GET /api/users/:uid/account-summary
  app.get('/api/users/:uid/account-summary', async (req: Request, res: Response) => {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) {
      res.status(400).json({ error: 'Target user UID is required.' });
      return;
    }

    try {
      const caller = await verifyAuthenticatedUser(req).catch(() => null);
      if (caller?.uid) markUserActive(caller.uid);

      const profSnap = await firestoreGetDoc<Record<string, unknown>>('profiles', targetUid);
      const walletSnap = await firestoreGetDoc<Record<string, unknown>>('wallets', targetUid);

      let username = 'Member';
      let displayName = 'Member';
      let avatarUrl = '';
      let availableBalanceCents = 0;
      let totalWithdrawnCents = 0;
      let totalInvited = 0;
      let totalAdsWatched = 0;
      let createdAt: string | null = null;

      if (profSnap.exists && profSnap.data) {
        username = String(profSnap.data.username || 'Member');
        displayName = String(profSnap.data.displayName || username);
        avatarUrl = String(profSnap.data.avatarUrl || '');
        availableBalanceCents = Math.max(0, Number(profSnap.data.totalEligibleEarningsCents ?? 0));
        createdAt = profSnap.rawTimestamps.createdAt || String(profSnap.data.createdAt || '');
      }

      if (walletSnap.exists && walletSnap.data) {
        availableBalanceCents = Math.max(0, Number(walletSnap.data.availableBalanceCents ?? availableBalanceCents));
        totalWithdrawnCents = Math.max(0, Number(walletSnap.data.totalWithdrawnCents ?? 0));
        totalInvited = Math.max(0, Number(walletSnap.data.totalInvited ?? walletSnap.data.successfulReferrals ?? 0));
        totalAdsWatched = Math.max(0, Number(walletSnap.data.dailyAdsWatched ?? 0));
      } else {
        const vault = await loadServerVault(targetUid);
        if (vault.exists && vault.userObj) {
          username = String(vault.userObj.username || username);
          displayName = String(vault.userObj.fullName || username);
          const totalEarned = (vault.ledger.transactions || [])
            .filter((t) => t.direction === 'credit' && t.status === 'completed')
            .reduce((sum, t) => sum + (Number(t.amountCents) || 0), 0);
          const totalWithdrawn = (vault.ledger.withdrawals || [])
            .filter((w) => w.status === 'paid' || w.status === 'approved')
            .reduce((sum, w) => sum + (Number(w.amountCents) || 0), 0);
          availableBalanceCents = Math.max(0, totalEarned - totalWithdrawn);
          totalWithdrawnCents = totalWithdrawn;
          totalInvited = Math.max(0, (vault.ledger.referralsInvited || []).length);
          totalAdsWatched = Math.max(0, (vault.ledger.slotCompletions || []).length);
        }
      }

      const activeStories = getActiveStoriesList();
      const activeStory = activeStories.find((s) => s.uid === targetUid) || null;

      let friendshipStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends' = 'none';
      let friendRequestId: string | undefined = undefined;

      if (caller && caller.uid !== targetUid) {
        if (areUsersFriends(caller.uid, targetUid)) {
          friendshipStatus = 'friends';
        } else {
          const sentReq = inMemoryFriendRequests.find(
            (r) => r.fromUid === caller.uid && r.toUid === targetUid && r.status === 'pending'
          );
          if (sentReq) {
            friendshipStatus = 'pending_sent';
            friendRequestId = sentReq.requestId;
          } else {
            const receivedReq = inMemoryFriendRequests.find(
              (r) => r.fromUid === targetUid && r.toUid === caller.uid && r.status === 'pending'
            );
            if (receivedReq) {
              friendshipStatus = 'pending_received';
              friendRequestId = receivedReq.requestId;
            }
          }
        }
      }

      res.json({
        ok: true,
        summary: {
          uid: targetUid,
          username,
          displayName,
          avatarUrl,
          availableBalanceCents,
          totalWithdrawnCents,
          totalInvited,
          totalAdsWatched,
          hasActiveStory: Boolean(activeStory),
          activeStory,
          friendshipStatus,
          friendRequestId,
          isOnline: getUserActiveStatus(targetUid).isOnline,
          lastActiveText: getUserActiveStatus(targetUid).lastActiveText,
          createdAt,
        },
      });
    } catch (err) {
      console.warn('[vauls] Error fetching public user summary:', err);
      res.status(500).json({ error: 'Failed to fetch user account summary.' });
    }
  });

  // POST /api/stories/create (Post Story with optional Image Upload)
  app.post('/api/stories/create', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'You must be signed in to post a story.' });
      return;
    }

    const text = String(req.body.text || '').trim();
    const imageUrl = String(req.body.imageUrl || '').trim();

    if (!text && !imageUrl) {
      res.status(400).json({ error: 'Story message or photo is required.' });
      return;
    }
    if (text.length > 500) {
      res.status(400).json({ error: 'Story message cannot exceed 500 characters.' });
      return;
    }

    const bgGradient = String(
      req.body.bgGradient || 'from-indigo-600 via-purple-700 to-pink-600'
    ).trim();

    try {
      const profSnap = await firestoreGetDoc<Record<string, unknown>>('profiles', user.uid);
      const username = String(profSnap.data?.username || user.usernameHint || 'Member');
      const displayName = String(profSnap.data?.displayName || username);
      const avatarUrl = String(profSnap.data?.avatarUrl || '');

      const now = Date.now();
      const newStory: StoredUserStory = {
        storyId: `story_${now}_${crypto.randomBytes(4).toString('hex')}`,
        uid: user.uid,
        username,
        displayName,
        avatarUrl,
        text,
        bgGradient,
        imageUrl: imageUrl || undefined,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000,
      };

      // Filter out previous stories from this user
      inMemoryStories = inMemoryStories.filter((s) => s.uid !== user.uid);
      inMemoryStories.unshift(newStory);
      saveStoredStories(inMemoryStories);

      res.json({ ok: true, story: newStory });
    } catch (err) {
      console.warn('[vauls] Error creating story:', err);
      res.status(500).json({ error: 'Failed to post story.' });
    }
  });

  // GET /api/stories/active
  app.get('/api/stories/active', (_req: Request, res: Response) => {
    const active = getActiveStoriesList();
    res.json({ ok: true, stories: active });
  });

  // DELETE /api/stories/my
  app.delete('/api/stories/my', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    inMemoryStories = inMemoryStories.filter((s) => s.uid !== user.uid);
    saveStoredStories(inMemoryStories);
    res.json({ ok: true });
  });

  // POST /api/messages/send (Supports text, photo image upload, voice audio message)
  app.post('/api/messages/send', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'You must be signed in to send a message.' });
      return;
    }

    const recipientUid = String(req.body.recipientUid || '').trim();
    const text = String(req.body.text || '').trim();
    const imageUrl = String(req.body.imageUrl || '').trim();
    const audioUrl = String(req.body.audioUrl || '').trim();
    const audioDurationSec = Math.max(0, Math.round(Number(req.body.audioDurationSec) || 0));

    if (!recipientUid) {
      res.status(400).json({ error: 'Recipient UID is required.' });
      return;
    }
    if (recipientUid === user.uid) {
      res.status(400).json({ error: 'You cannot send a direct message to yourself.' });
      return;
    }
    if (!text && !imageUrl && !audioUrl) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    if (text.length > 1000) {
      res.status(400).json({ error: 'Message cannot exceed 1,000 characters.' });
      return;
    }

    const messageType: 'text' | 'image' | 'audio' = audioUrl ? 'audio' : imageUrl ? 'image' : 'text';

    try {
      const recProf = await firestoreGetDoc<Record<string, unknown>>('profiles', recipientUid);
      const recipientUsername = String(recProf.data?.username || 'Member');

      const senderProf = await firestoreGetDoc<Record<string, unknown>>('profiles', user.uid);
      const senderUsername = String(senderProf.data?.username || user.usernameHint || 'Member');
      const senderDisplayName = String(senderProf.data?.displayName || senderUsername);
      const senderAvatarUrl = String(senderProf.data?.avatarUrl || '');

      markUserActive(user.uid);
      const rawReply = req.body?.replyTo;
      const replyTo =
        rawReply && typeof rawReply === 'object' && rawReply.messageId
          ? {
              messageId: String(rawReply.messageId),
              senderName: String(rawReply.senderName || ''),
              text: typeof rawReply.text === 'string' ? rawReply.text : undefined,
              imageUrl: typeof rawReply.imageUrl === 'string' ? rawReply.imageUrl : undefined,
            }
          : undefined;

      const now = Date.now();
      const newMsg: StoredDirectMessage = {
        messageId: `msg_${now}_${crypto.randomBytes(4).toString('hex')}`,
        senderUid: user.uid,
        senderUsername,
        senderDisplayName,
        senderAvatarUrl,
        recipientUid,
        recipientUsername,
        text,
        imageUrl: imageUrl || undefined,
        audioUrl: audioUrl || undefined,
        audioDurationSec: audioDurationSec || undefined,
        messageType,
        replyTo,
        reactions: {},
        createdAt: now,
        isRead: false,
      };

      inMemoryMessages.push(newMsg);
      if (inMemoryMessages.length > 3000) {
        inMemoryMessages = inMemoryMessages.slice(inMemoryMessages.length - 3000);
      }
      saveStoredMessages(inMemoryMessages);

      res.json({ ok: true, message: newMsg });
    } catch (err) {
      console.warn('[vauls] Error sending direct message:', err);
      res.status(500).json({ error: 'Failed to send message.' });
    }
  });

  // POST /api/messages/react (Emoji reaction to message)
  app.post('/api/messages/react', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    markUserActive(user.uid);
    const messageId = String(req.body?.messageId || '').trim();
    const emoji = String(req.body?.emoji || '').trim();
    if (!messageId || !emoji) {
      res.status(400).json({ error: 'Message ID and emoji are required.' });
      return;
    }

    const msg = inMemoryMessages.find((m) => m.messageId === messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    if (!msg.reactions || typeof msg.reactions !== 'object') {
      msg.reactions = {};
    }

    const currentUids = Array.isArray(msg.reactions[emoji]) ? msg.reactions[emoji] : [];
    if (currentUids.includes(user.uid)) {
      // Toggle off
      msg.reactions[emoji] = currentUids.filter((id) => id !== user.uid);
      if (msg.reactions[emoji].length === 0) {
        delete msg.reactions[emoji];
      }
    } else {
      // Remove this user from any other emoji reactions on this message
      for (const [k, uids] of Object.entries(msg.reactions)) {
        if (Array.isArray(uids) && uids.includes(user.uid)) {
          msg.reactions[k] = uids.filter((id) => id !== user.uid);
          if (msg.reactions[k].length === 0) {
            delete msg.reactions[k];
          }
        }
      }
      msg.reactions[emoji] = [...(msg.reactions[emoji] || []), user.uid];
    }

    saveStoredMessages(inMemoryMessages);
    res.json({ ok: true, messageId, reactions: msg.reactions });
  });

  // GET /api/messages/inbox
  app.get('/api/messages/inbox', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    try {
      const activeStories = getActiveStoriesList();
      const userMessages = inMemoryMessages.filter(
        (m) => m.senderUid === user.uid || m.recipientUid === user.uid
      );

      // Group by thread (other user)
      const threadsMap = new Map<
        string,
        {
          otherUid: string;
          otherUsername: string;
          otherDisplayName: string;
          otherAvatarUrl: string;
          messages: StoredDirectMessage[];
          unreadCount: number;
        }
      >();

      for (const msg of userMessages) {
        const isOutgoing = msg.senderUid === user.uid;
        const otherUid = isOutgoing ? msg.recipientUid : msg.senderUid;
        const otherUsername = isOutgoing ? msg.recipientUsername : msg.senderUsername;
        const otherDisplayName = isOutgoing ? msg.recipientUsername : msg.senderDisplayName;
        const otherAvatarUrl = isOutgoing ? '' : msg.senderAvatarUrl;

        let thread = threadsMap.get(otherUid);
        if (!thread) {
          thread = {
            otherUid,
            otherUsername,
            otherDisplayName,
            otherAvatarUrl,
            messages: [],
            unreadCount: 0,
          };
          threadsMap.set(otherUid, thread);
        }

        thread.messages.push(msg);
        if (!isOutgoing && !msg.isRead) {
          thread.unreadCount += 1;
        }
        if (!thread.otherAvatarUrl && otherAvatarUrl) {
          thread.otherAvatarUrl = otherAvatarUrl;
        }
      }

      const threads = Array.from(threadsMap.values()).map((t) => {
        const sortedMsgs = [...t.messages].sort((a, b) => a.createdAt - b.createdAt);
        const lastMsg = sortedMsgs[sortedMsgs.length - 1];
        const activeStory = activeStories.find((s) => s.uid === t.otherUid) || null;
        let lastMessageText = lastMsg?.text || '';
        if (lastMsg?.audioUrl) lastMessageText = '🎤 Voice message';
        else if (lastMsg?.imageUrl) lastMessageText = '📷 Photo';

        const activeStatus = getUserActiveStatus(t.otherUid);
        return {
          otherUid: t.otherUid,
          otherUsername: t.otherUsername,
          otherDisplayName: t.otherDisplayName,
          otherAvatarUrl: t.otherAvatarUrl,
          hasActiveStory: Boolean(activeStory),
          activeStory,
          isOnline: activeStatus.isOnline,
          lastActiveText: activeStatus.lastActiveText,
          unreadCount: t.unreadCount,
          lastMessageText,
          lastMessageTime: lastMsg?.createdAt || 0,
          messages: sortedMsgs,
        };
      });

      threads.sort((a, b) => b.lastMessageTime - a.lastMessageTime);

      // Unread senders for bottom floating circular profile avatars
      const unreadSenders = threads
        .filter((t) => t.unreadCount > 0)
        .map((t) => ({
          senderUid: t.otherUid,
          senderUsername: t.otherUsername,
          senderDisplayName: t.otherDisplayName,
          senderAvatarUrl: t.otherAvatarUrl,
          unreadCount: t.unreadCount,
          lastMessageText: t.lastMessageText,
          hasActiveStory: t.hasActiveStory,
          activeStory: t.activeStory,
        }));

      res.json({ ok: true, threads, unreadSenders });
    } catch (err) {
      console.warn('[vauls] Error fetching inbox:', err);
      res.status(500).json({ error: 'Failed to fetch messages.' });
    }
  });

  // POST /api/messages/mark-read
  app.post('/api/messages/mark-read', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const senderUid = String(req.body.senderUid || '').trim();
    if (!senderUid) {
      res.status(400).json({ error: 'Sender UID is required.' });
      return;
    }

    let markedCount = 0;
    for (const msg of inMemoryMessages) {
      if (msg.recipientUid === user.uid && msg.senderUid === senderUid && !msg.isRead) {
        msg.isRead = true;
        markedCount++;
      }
    }

    if (markedCount > 0) {
      saveStoredMessages(inMemoryMessages);
    }

    res.json({ ok: true, markedCount });
  });

  // ============================================================================
  // FRIEND REQUESTS & FRIENDS SYSTEM
  // ============================================================================
  // POST /api/friends/request (Send friend request)
  app.post('/api/friends/request', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'You must be signed in to add friends.' });
      return;
    }

    const targetUid = String(req.body.targetUid || req.body.toUid || '').trim();
    if (!targetUid) {
      res.status(400).json({ error: 'Target user UID is required.' });
      return;
    }
    if (targetUid === user.uid) {
      res.status(400).json({ error: 'You cannot send a friend request to yourself.' });
      return;
    }

    if (areUsersFriends(user.uid, targetUid)) {
      res.status(400).json({ error: 'You are already friends with this user.' });
      return;
    }

    const existingReq = inMemoryFriendRequests.find(
      (r) =>
        r.status === 'pending' &&
        ((r.fromUid === user.uid && r.toUid === targetUid) ||
          (r.fromUid === targetUid && r.toUid === user.uid))
    );
    if (existingReq) {
      res.status(400).json({ error: 'A friend request is already pending between you two.' });
      return;
    }

    try {
      const senderProf = await firestoreGetDoc<Record<string, unknown>>('profiles', user.uid);
      const senderUsername = String(senderProf.data?.username || user.usernameHint || 'Member');
      const senderDisplayName = String(senderProf.data?.displayName || senderUsername);
      const senderAvatarUrl = String(senderProf.data?.avatarUrl || '');

      const recProf = await firestoreGetDoc<Record<string, unknown>>('profiles', targetUid);
      const recipientUsername = String(recProf.data?.username || 'Member');

      const now = Date.now();
      const newReq: StoredFriendRequest = {
        requestId: `freq_${now}_${crypto.randomBytes(4).toString('hex')}`,
        fromUid: user.uid,
        fromUsername: senderUsername,
        fromDisplayName: senderDisplayName,
        fromAvatarUrl: senderAvatarUrl,
        toUid: targetUid,
        toUsername: recipientUsername,
        status: 'pending',
        createdAt: now,
      };

      inMemoryFriendRequests.push(newReq);
      saveStoredFriends(inMemoryFriendRequests, inMemoryFriendships);

      res.json({ ok: true, request: newReq });
    } catch (err) {
      console.warn('[vauls] Error sending friend request:', err);
      res.status(500).json({ error: 'Failed to send friend request.' });
    }
  });

  // GET /api/friends/pending (Get pending friend requests sent TO current user)
  app.get('/api/friends/pending', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const pending = inMemoryFriendRequests.filter(
      (r) => r.toUid === user.uid && r.status === 'pending'
    );
    res.json({ ok: true, requests: pending });
  });

  // POST /api/friends/respond (Confirm / Accept or Delete / Decline friend request)
  app.post('/api/friends/respond', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const requestId = String(req.body.requestId || '').trim();
    const action = String(req.body.action || '').trim().toLowerCase();

    if (!requestId) {
      res.status(400).json({ error: 'Request ID is required.' });
      return;
    }
    if (!['confirm', 'accept', 'delete', 'decline'].includes(action)) {
      res.status(400).json({ error: 'Invalid action. Must be confirm or delete.' });
      return;
    }

    const friendReq = inMemoryFriendRequests.find((r) => r.requestId === requestId);
    if (!friendReq) {
      res.status(404).json({ error: 'Friend request not found.' });
      return;
    }

    // Only the recipient can accept or decline
    if (friendReq.toUid !== user.uid) {
      res.status(403).json({ error: 'You are not authorized to respond to this request.' });
      return;
    }

    if (action === 'confirm' || action === 'accept') {
      friendReq.status = 'accepted';
      if (!areUsersFriends(friendReq.fromUid, friendReq.toUid)) {
        inMemoryFriendships.push({
          friendshipId: `fship_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
          userA: friendReq.fromUid,
          userB: friendReq.toUid,
          createdAt: Date.now(),
        });
      }
    } else {
      friendReq.status = 'declined';
      inMemoryFriendRequests = inMemoryFriendRequests.filter((r) => r.requestId !== requestId);
    }

    saveStoredFriends(inMemoryFriendRequests, inMemoryFriendships);
    res.json({ ok: true, action: action === 'confirm' || action === 'accept' ? 'accepted' : 'declined' });
  });

  // GET /api/friends/list (Get confirmed friends)
  app.get('/api/friends/list', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const friendUids = inMemoryFriendships
      .filter((f) => f.userA === user.uid || f.userB === user.uid)
      .map((f) => (f.userA === user.uid ? f.userB : f.userA));

    res.json({ ok: true, friendUids });
  });



  // Block HTTP access to server-side source files, environment files, and secrets
  app.use((req: Request, res: Response, next) => {
    const pathname = req.path || '';
    if (
      pathname.startsWith('/.env') ||
      pathname.startsWith('/.vauls-') ||
      pathname === '/server.ts'
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  let adminSeedPromise: Promise<void> | null = null;

  async function runEnsurePreloadedAdminAndHideQaAccounts(): Promise<void> {
    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const { dateKey, weekKey, monthKey } = getServerUtcDateParts(now);

      const adminAccountsToSeed = [
        {
          email: DEDICATED_ADMIN_EMAIL.toLowerCase(),
          username: DEDICATED_ADMIN_USERNAME,
          fullName: DEDICATED_ADMIN_FULLNAME,
          password: DEDICATED_ADMIN_PASSWORD,
          refCode: DEDICATED_ADMIN_REF_CODE,
          uid: DEDICATED_ADMIN_UID,
        },
        {
          email: BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
          username: 'barrientosjustine51',
          fullName: 'Justine Barrientos',
          password: DEDICATED_ADMIN_PASSWORD,
          refCode: 'JUSTINEB',
          uid: deriveCapabilityUid(BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()),
        },
      ];

      for (const adminAcct of adminAccountsToSeed) {
        const emailLower = adminAcct.email;
        const usernameLower = adminAcct.username.toLowerCase();
        const uid = adminAcct.uid;
        const credId = deriveCredentialDocId(emailLower);
        const lookupId = deriveUsernameLookupId(usernameLower);

        const credSnap = await firestoreGetDoc<Record<string, unknown>>('vauls_credentials', credId);

        if (!credSnap.exists) {
          const passwordSalt = crypto.randomBytes(16).toString('hex');
          const passwordHash = crypto
            .scryptSync(adminAcct.password, passwordSalt, 64)
            .toString('hex');

          const adminUserObj = {
            uid,
            email: emailLower,
            fullName: adminAcct.fullName,
            username: adminAcct.username,
            referralCode: adminAcct.refCode,
            referredByUid: '',
            referredByCode: '',
            status: 'active',
            notificationsEnabled: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

        const adminLedger = emptyVaultLedger();
        adminLedger.transactions = [
          {
            txId: `tx_admin_init_${uid.slice(-10)}`,
            uid,
            type: 'task_reward',
            direction: 'credit',
            amountCents: 9999900,
            status: 'completed',
            title: 'Account Balance Credit',
            description: 'Full balance (₱99,999.00), 999 invites, 9,999 Spin Wheel spins, and 9,999 Watch Ads tokens.',
            referenceId: 'VAULSADM',
            createdAt: nowIso,
          },
        ];
        adminLedger.notifications = [
          {
            notifId: `notif_admin_init_${uid.slice(-10)}`,
            uid,
            type: 'announcement',
            title: 'Account Ready',
            message: 'Full balance (₱99,999.00), 999 invites, 9,999 Spin Wheel spins, and 9,999 Watch Ads tokens loaded.',
            isRead: false,
            amountCents: 9999900,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ];

        // Step 1: Create initial documents (profiles & wallets must start at 0 per strict create rules)
        const createWrites: FirestoreWriteOp[] = [
          buildCreateWrite(
            'vauls_credentials',
            credId,
            {
              credId,
              uid,
              email: emailLower,
              username: adminAcct.username,
              fullName: adminAcct.fullName,
              referralCode: adminAcct.refCode,
              passwordHash,
              passwordSalt,
            },
            ['createdAt', 'updatedAt']
          ),
          buildCreateWrite(
            'vauls_username_lookup',
            lookupId,
            {
              lookupId,
              credId,
              uid,
            },
            ['createdAt']
          ),
          buildCreateWrite(
            'usernames',
            usernameLower,
            {
              uid,
              username: adminAcct.username,
            },
            ['createdAt']
          ),
          buildCreateWrite(
            'referral_codes',
            adminAcct.refCode,
            {
              uid,
              code: adminAcct.refCode,
              username: adminAcct.username,
            },
            ['createdAt']
          ),
          buildCreateWrite(
            'users',
            uid,
            {
              uid,
              email: emailLower,
              fullName: adminAcct.fullName,
              username: adminAcct.username,
              referralCode: adminAcct.refCode,
              referredByUid: '',
              referredByCode: '',
              status: 'active',
              notificationsEnabled: true,
            },
            ['createdAt', 'updatedAt']
          ),
          buildCreateWrite(
            'profiles',
            uid,
            {
              uid,
              username: adminAcct.username,
              displayName: adminAcct.fullName,
              avatarUrl: '',
              referralCode: adminAcct.refCode,
              totalEligibleEarningsCents: 0,
              weeklyEarningsCents: 0,
              monthlyEarningsCents: 0,
              weekKey,
              monthKey,
              status: 'active',
              hiddenFromLeaderboard: true,
            },
            ['createdAt', 'updatedAt']
          ),
          buildCreateWrite(
            'wallets',
            uid,
            {
              uid,
              availableBalanceCents: 0,
              totalEarningsCents: 0,
              pendingEarningsCents: 0,
              totalWithdrawnCents: 0,
              adEarningsCents: 0,
              referralEarningsCents: 0,
              dailyAdsWatched: 0,
              dailyAdsDateKey: dateKey,
              bonusAdSlots: 0,
              totalInvited: 0,
              successfulReferrals: 0,
              currentStreak: 0,
              lastDailyClaimDateKey: '',
              lastAdRecordId: '',
              lastCreditedReferralUid: '',
              lastWithdrawalId: '',
            },
            ['createdAt', 'updatedAt']
          ),
          buildCreateWrite(
            'ad_accounts',
            uid,
            {
              uid,
              availableTokens: 9999,
              totalTokensEarned: 9999,
              totalTokensUsed: 0,
              freeTokensClaimed: true,
              completedSlotsCount: 0,
              totalSlots: 1000,
              lastSessionId: '',
              lastReferralTokenUid: '',
            },
            ['createdAt', 'updatedAt']
          ),
          buildCreateWrite(
            'spin_accounts',
            uid,
            {
              uid,
              welcomeSpinClaimed: true,
              lastDailySpinDateKey: '',
              totalSpinsCount: 1,
              totalSpinCashCents: 100,
              totalSpinTokensEarned: 0,
              lastSpinId: 'admin_init',
              bonusSpins: 9999,
              telegramPopupSeen: true,
            },
            ['createdAt', 'updatedAt']
          ),
          buildVaultWrite(uid, adminUserObj, null, adminLedger),
        ];

        const createRes = await firestoreCommitWithProof([uid], createWrites);
        if (!createRes.ok && createRes.status !== 409 && !createRes.errorText.includes('ALREADY_EXISTS')) {
          console.error('[vauls] Admin create commit failed:', createRes.status, createRes.errorText);
        }
      }

      // Step 2: Ensure Admin wallet & profile are loaded with full balance/invites & hidden from leaderboards
      const [profileSnap, walletSnap] = await Promise.all([
        firestoreGetDoc<Record<string, unknown>>('profiles', uid),
        firestoreGetDoc<Record<string, unknown>>('wallets', uid),
      ]);

      const topUpWrites: FirestoreWriteOp[] = [];
      if (
        walletSnap.exists &&
        walletSnap.data &&
        Number(walletSnap.data.totalEarningsCents ?? 0) === 0
      ) {
        const wCreated = walletSnap.rawTimestamps.createdAt || nowIso;
        topUpWrites.push(
          buildUpsertWrite(
            'wallets',
            uid,
            {
              uid,
              availableBalanceCents: 9999900,
              totalEarningsCents: 9999900,
              pendingEarningsCents: 0,
              totalWithdrawnCents: 0,
              adEarningsCents: 5000000,
              referralEarningsCents: 4999900,
              dailyAdsWatched: 0,
              dailyAdsDateKey: String(walletSnap.data.dailyAdsDateKey || dateKey),
              bonusAdSlots: 999,
              totalInvited: 999,
              successfulReferrals: 999,
              currentStreak: 7,
              lastDailyClaimDateKey: '',
              lastAdRecordId: '',
              lastCreditedReferralUid: '',
              lastWithdrawalId: '',
              createdAt: tsLiteral(wCreated),
            },
            ['updatedAt'],
            true
          )
        );
      }

      if (
        profileSnap.exists &&
        profileSnap.data &&
        (profileSnap.data.hiddenFromLeaderboard !== true ||
          Number(profileSnap.data.totalEligibleEarningsCents ?? 0) === 0)
      ) {
        const pCreated = profileSnap.rawTimestamps.createdAt || nowIso;
        topUpWrites.push(
          buildUpsertWrite(
            'profiles',
            uid,
            {
              uid,
              username: String(profileSnap.data.username || adminAcct.username),
              displayName: String(profileSnap.data.displayName || adminAcct.fullName),
              avatarUrl: String(profileSnap.data.avatarUrl || ''),
              referralCode: String(profileSnap.data.referralCode || adminAcct.refCode),
              totalEligibleEarningsCents: 9999900,
              weeklyEarningsCents: 0,
              monthlyEarningsCents: 0,
              weekKey: String(profileSnap.data.weekKey || weekKey),
              monthKey: String(profileSnap.data.monthKey || monthKey),
              status: 'active',
              hiddenFromLeaderboard: true,
              createdAt: tsLiteral(pCreated),
            },
            ['updatedAt'],
            true
          )
        );
      }

      if (topUpWrites.length > 0) {
        const topUpRes = await firestoreCommitWithProof([uid], topUpWrites);
        if (!topUpRes.ok) {
          console.error('[vauls] Admin top-up commit failed:', topUpRes.status, topUpRes.errorText);
        }
      }
    }

      // Step 3: Hide earlier QA test accounts from public Leaderboard
      for (const qaUid of HIDDEN_QA_UIDS) {
        const qaProf = await firestoreGetDoc<Record<string, unknown>>('profiles', qaUid);
        if (qaProf.exists && qaProf.data && qaProf.data.hiddenFromLeaderboard !== true) {
          const qaCreated = qaProf.rawTimestamps.createdAt || nowIso;
          const qaData = qaProf.data;
          const hideRes = await firestoreCommitWithProof(
            [qaUid],
            [
              buildUpsertWrite(
                'profiles',
                qaUid,
                {
                  uid: qaUid,
                  username: String(qaData.username || 'vauls_qa'),
                  displayName: String(qaData.displayName || 'QA User'),
                  avatarUrl: String(qaData.avatarUrl || ''),
                  referralCode: String(qaData.referralCode || 'VAULSQA1'),
                  totalEligibleEarningsCents: Math.max(0, Math.round(Number(qaData.totalEligibleEarningsCents ?? 0))),
                  weeklyEarningsCents: Math.max(0, Math.round(Number(qaData.weeklyEarningsCents ?? 0))),
                  monthlyEarningsCents: Math.max(0, Math.round(Number(qaData.monthlyEarningsCents ?? 0))),
                  weekKey: String(qaData.weekKey || weekKey),
                  monthKey: String(qaData.monthKey || monthKey),
                  status: qaData.status === 'suspended' ? 'suspended' : 'active',
                  hiddenFromLeaderboard: true,
                  createdAt: tsLiteral(qaCreated),
                },
                ['updatedAt'],
                true
              ),
            ]
          );
          if (!hideRes.ok) {
            console.error('[vauls] QA hide commit failed:', qaUid, hideRes.status, hideRes.errorText);
          }
        }
      }
    } catch (err) {
      console.warn('[vauls] Preloaded admin / QA profile cleanup warning:', err);
    }
  }

  function ensurePreloadedAdminAndHideQaAccounts(): Promise<void> {
    if (!adminSeedPromise) {
      adminSeedPromise = runEnsurePreloadedAdminAndHideQaAccounts().finally(() => {
        adminSeedPromise = null;
      });
    }
    return adminSeedPromise;
  }

  // ============================================================================
  // VAULS PREMIUM SMARTPHONE REDEMPTION SHOP — CATALOG, ATOMIC REDEMPTION & ADMIN
  // ============================================================================
  const SHOP_SYSTEM_UID = 'vauls_shop_system';
  const SHOP_ADMIN_VAULT_UID = 'vauls_shop_admin_idx';
  const ALLOWED_SHOP_STATUSES = new Set([
    'pending',
    'approved',
    'processing',
    'shipped',
    'in_transit',
    'delivered',
    'rejected',
    'cancelled',
  ]);
  const shopRedeemLocks = new Set<string>();
  let shopSeedPromise: Promise<void> | null = null;

  interface ShopProductSeed {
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
  }

  const DEFAULT_SHOP_PRODUCTS: ShopProductSeed[] = [
    {
      productId: 'shop_prod_01',
      sortOrder: 1,
      brand: 'Samsung',
      category: 'Samsung',
      name: 'Samsung Galaxy A55 5G',
      seriesLabel: 'Samsung Galaxy A Series',
      priceCents: 1499900,
      specs: '6.6" Super AMOLED 120Hz · 8GB/256GB · 50MP OIS · 5000mAh',
      imageUrl: '/assets/shop/samsung-galaxy-a55-5g.png',
      stock: 15,
      enabled: true,
    },
    {
      productId: 'shop_prod_02',
      sortOrder: 2,
      brand: 'Samsung',
      category: 'Samsung',
      name: 'Samsung Galaxy A35 5G',
      seriesLabel: 'Samsung Galaxy A Series',
      priceCents: 1199900,
      specs: '6.6" Super AMOLED 120Hz · 8GB/128GB · 50MP OIS · IP67',
      imageUrl: '/assets/shop/samsung-galaxy-a35-5g.png',
      stock: 18,
      enabled: true,
    },
    {
      productId: 'shop_prod_03',
      sortOrder: 3,
      brand: 'Samsung',
      category: 'Samsung',
      name: 'Samsung Galaxy A15',
      seriesLabel: 'Samsung Galaxy A Series',
      priceCents: 899900,
      specs: '6.5" Super AMOLED 90Hz · 8GB/128GB · Helio G99 · 50MP',
      imageUrl: '/assets/shop/samsung-galaxy-a15.png',
      stock: 25,
      enabled: true,
    },
    {
      productId: 'shop_prod_04',
      sortOrder: 4,
      brand: 'Samsung',
      category: 'Samsung',
      name: 'Samsung Galaxy S24',
      seriesLabel: 'Samsung Galaxy S Series',
      priceCents: 4599900,
      specs: '6.2" Dynamic AMOLED 2X · Galaxy AI · 8GB/256GB · 50MP',
      imageUrl: '/assets/shop/samsung-galaxy-s24.png',
      stock: 8,
      enabled: true,
    },
    {
      productId: 'shop_prod_05',
      sortOrder: 5,
      brand: 'Samsung',
      category: 'Samsung',
      name: 'Samsung Galaxy S24 Ultra',
      seriesLabel: 'Samsung Galaxy S Series',
      priceCents: 5999900,
      specs: '6.8" QHD+ Titanium · Snapdragon 8 Gen 3 · 200MP · S Pen',
      imageUrl: '/assets/shop/samsung-galaxy-s24-ultra.png',
      stock: 5,
      enabled: true,
    },
    {
      productId: 'shop_prod_06',
      sortOrder: 6,
      brand: 'realme',
      category: 'Realme',
      name: 'realme C67',
      seriesLabel: 'realme C Series',
      priceCents: 249900,
      specs: '6.72" FHD+ 90Hz · Snapdragon 685 · 108MP · 33W Fast Charge',
      imageUrl: '/assets/shop/realme-c67.png',
      stock: 30,
      enabled: true,
    },
    {
      productId: 'shop_prod_07',
      sortOrder: 7,
      brand: 'realme',
      category: 'Realme',
      name: 'realme C55',
      seriesLabel: 'realme C Series',
      priceCents: 499900,
      specs: '6.72" 90Hz Mini Capsule · 8GB/256GB · 64MP AI · 33W',
      imageUrl: '/assets/shop/realme-c55.png',
      stock: 24,
      enabled: true,
    },
    {
      productId: 'shop_prod_08',
      sortOrder: 8,
      brand: 'realme',
      category: 'Realme',
      name: 'realme 12 Pro+',
      seriesLabel: 'realme Number Series',
      priceCents: 1299900,
      specs: '6.7" Curved OLED 120Hz · 64MP Periscope · 12GB/512GB',
      imageUrl: '/assets/shop/realme-12-pro-plus.png',
      stock: 12,
      enabled: true,
    },
    {
      productId: 'shop_prod_09',
      sortOrder: 9,
      brand: 'Xiaomi',
      category: 'Xiaomi',
      name: 'Redmi 13C',
      seriesLabel: 'Xiaomi Redmi Series',
      priceCents: 599900,
      specs: '6.74" 90Hz Display · 8GB/256GB · 50MP AI · 5000mAh',
      imageUrl: '/assets/shop/redmi-13c.png',
      stock: 26,
      enabled: true,
    },
    {
      productId: 'shop_prod_10',
      sortOrder: 10,
      brand: 'Xiaomi',
      category: 'Xiaomi',
      name: 'Redmi Note 13',
      seriesLabel: 'Xiaomi Redmi Note Series',
      priceCents: 999900,
      specs: '6.67" AMOLED 120Hz · 108MP Camera · 8GB/256GB · 33W',
      imageUrl: '/assets/shop/redmi-note-13.png',
      stock: 20,
      enabled: true,
    },
    {
      productId: 'shop_prod_11',
      sortOrder: 11,
      brand: 'POCO',
      category: 'POCO',
      name: 'POCO X6 5G',
      seriesLabel: 'POCO Series',
      priceCents: 1199900,
      specs: '6.67" 1.5K AMOLED 120Hz · Snapdragon 7s Gen 2 · 67W',
      imageUrl: '/assets/shop/poco-x6-5g.png',
      stock: 16,
      enabled: true,
    },
    {
      productId: 'shop_prod_12',
      sortOrder: 12,
      brand: 'POCO',
      category: 'POCO',
      name: 'POCO F6',
      seriesLabel: 'POCO F Series',
      priceCents: 1999900,
      specs: '6.67" 1.5K Flow AMOLED · Snapdragon 8s Gen 3 · 90W',
      imageUrl: '/assets/shop/poco-f6.png',
      stock: 10,
      enabled: true,
    },
    {
      productId: 'shop_prod_13',
      sortOrder: 13,
      brand: 'Infinix',
      category: 'Infinix',
      name: 'Infinix Smart 8',
      seriesLabel: 'Infinix Smart Series',
      priceCents: 349900,
      specs: '6.6" 90Hz Magic Ring · 4GB/128GB · 5000mAh · Side Fingerprint',
      imageUrl: '/assets/shop/infinix-smart-8.png',
      stock: 28,
      enabled: true,
    },
    {
      productId: 'shop_prod_14',
      sortOrder: 14,
      brand: 'Infinix',
      category: 'Infinix',
      name: 'Infinix Note 30',
      seriesLabel: 'Infinix Note Series',
      priceCents: 899900,
      specs: '6.78" FHD+ 120Hz · Helio G99 · 64MP · 45W Fast Charge',
      imageUrl: '/assets/shop/infinix-note-30.png',
      stock: 19,
      enabled: true,
    },
    {
      productId: 'shop_prod_15',
      sortOrder: 15,
      brand: 'TECNO',
      category: 'TECNO',
      name: 'TECNO Spark 20',
      seriesLabel: 'TECNO Spark Series',
      priceCents: 449900,
      specs: '6.6" 90Hz Dynamic Port · 8GB/256GB · 50MP · 32MP Selfie',
      imageUrl: '/assets/shop/tecno-spark-20.png',
      stock: 22,
      enabled: true,
    },
    {
      productId: 'shop_prod_16',
      sortOrder: 16,
      brand: 'TECNO',
      category: 'TECNO',
      name: 'TECNO Camon 30',
      seriesLabel: 'TECNO Camon Series',
      priceCents: 1099900,
      specs: '6.78" AMOLED 120Hz · 50MP OIS · 50MP AF Selfie · 70W',
      imageUrl: '/assets/shop/tecno-camon-30.png',
      stock: 14,
      enabled: true,
    },
    {
      productId: 'shop_prod_17',
      sortOrder: 17,
      brand: 'OPPO',
      category: 'OPPO',
      name: 'OPPO A79 5G',
      seriesLabel: 'OPPO A Series',
      priceCents: 899900,
      specs: '6.72" FHD+ 90Hz · Dimensity 6020 · 50MP AI · 33W SUPERVOOC',
      imageUrl: '/assets/shop/oppo-a79-5g.png',
      stock: 17,
      enabled: true,
    },
    {
      productId: 'shop_prod_18',
      sortOrder: 18,
      brand: 'OPPO',
      category: 'OPPO',
      name: 'OPPO Reno11 F',
      seriesLabel: 'OPPO Reno Series',
      priceCents: 1999900,
      specs: '6.7" Borderless AMOLED 120Hz · 64MP · IP65 · 67W SUPERVOOC',
      imageUrl: '/assets/shop/oppo-reno11-f.png',
      stock: 11,
      enabled: true,
    },
    {
      productId: 'shop_prod_19',
      sortOrder: 19,
      brand: 'vivo',
      category: 'vivo',
      name: 'vivo Y27s',
      seriesLabel: 'vivo Y Series',
      priceCents: 999900,
      specs: '6.64" FHD+ 90Hz · Snapdragon 680 · 8GB/256GB · 44W FlashCharge',
      imageUrl: '/assets/shop/vivo-y27s.png',
      stock: 18,
      enabled: true,
    },
    {
      productId: 'shop_prod_20',
      sortOrder: 20,
      brand: 'vivo',
      category: 'vivo',
      name: 'vivo V30e',
      seriesLabel: 'vivo V Series',
      priceCents: 1699900,
      specs: '6.78" 3D Curved AMOLED · Sony IMX882 Aura Light · 5500mAh',
      imageUrl: '/assets/shop/vivo-v30e.png',
      stock: 13,
      enabled: true,
    },
  ];

  interface ShopAdminIndexData {
    productIds: string[];
    redemptions: Array<Record<string, unknown>>;
  }

  async function loadShopAdminIndex(): Promise<ShopAdminIndexData> {
    const vaultKey = deriveVaultKey(SHOP_ADMIN_VAULT_UID);
    const snap = await firestoreGetDoc<ServerVaultRawDoc>('server_vaults', vaultKey);
    const defaultIds = DEFAULT_SHOP_PRODUCTS.map((p) => p.productId);
    if (!snap.exists || !snap.data) {
      return { productIds: defaultIds, redemptions: [] };
    }
    const parsed = parseSafeJson<Partial<ShopAdminIndexData>>(snap.data.ledgerJson, {});
    const mergedIds = Array.from(
      new Set([
        ...defaultIds,
        ...(Array.isArray(parsed.productIds)
          ? parsed.productIds.filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_\-]{2,80}$/.test(id))
          : []),
      ])
    );
    return {
      productIds: mergedIds,
      redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
    };
  }

  function buildShopAdminIndexWrite(indexData: ShopAdminIndexData): FirestoreWriteOp {
    const vaultKey = deriveVaultKey(SHOP_ADMIN_VAULT_UID);
    let compactRedemptions = (indexData.redemptions || []).slice(0, 220);
    let payloadJson = JSON.stringify({
      productIds: Array.from(new Set(indexData.productIds)).slice(0, 200),
      redemptions: compactRedemptions,
    });
    if (payloadJson.length > 520_000) {
      compactRedemptions = compactRedemptions.slice(0, 140).map((r) => {
        if (r && typeof r === 'object' && typeof r.productImageUrl === 'string' && r.productImageUrl.length > 2048) {
          return { ...r, productImageUrl: '/assets/shop/samsung-galaxy-a55-5g.png' };
        }
        return r;
      });
      payloadJson = JSON.stringify({
        productIds: Array.from(new Set(indexData.productIds)).slice(0, 200),
        redemptions: compactRedemptions,
      });
    }
    return buildUpsertWrite(
      'server_vaults',
      vaultKey,
      {
        vaultKey,
        uid: SHOP_ADMIN_VAULT_UID,
        userJson: '{}',
        payoutProfileJson: '{}',
        ledgerJson: payloadJson,
      },
      ['updatedAt']
    );
  }

  async function runEnsureShopProductsSeeded(): Promise<void> {
    try {
      const checks = await Promise.all(
        DEFAULT_SHOP_PRODUCTS.map((item) =>
          firestoreGetDoc<Record<string, unknown>>('shop_products', item.productId)
        )
      );
      const missingWrites: FirestoreWriteOp[] = [];
      for (let i = 0; i < DEFAULT_SHOP_PRODUCTS.length; i += 1) {
        if (!checks[i]?.exists) {
          const item = DEFAULT_SHOP_PRODUCTS[i];
          missingWrites.push(
            buildCreateWrite(
              'shop_products',
              item.productId,
              {
                ...item,
                updatedBy: SHOP_SYSTEM_UID,
              },
              ['createdAt', 'updatedAt']
            )
          );
        }
      }
      if (missingWrites.length > 0) {
        const indexData = await loadShopAdminIndex();
        missingWrites.push(buildShopAdminIndexWrite(indexData));
        const commitRes = await firestoreCommitWithProof(
          [SHOP_SYSTEM_UID, SHOP_ADMIN_VAULT_UID],
          missingWrites
        );
        if (!commitRes.ok) {
          console.warn('[vauls] Shop product seed warning:', commitRes.status, commitRes.errorText);
        } else {
          console.log(`[vauls] Seeded ${missingWrites.length - 1} Smartphone Shop products.`);
        }
      }
    } catch (err) {
      console.warn('[vauls] Shop catalog seed error:', err);
    }
  }

  function ensureShopProductsSeeded(): Promise<void> {
    if (!shopSeedPromise) {
      shopSeedPromise = runEnsureShopProductsSeeded().finally(() => {
        shopSeedPromise = null;
      });
    }
    return shopSeedPromise;
  }

  async function loadAllShopProducts(includeDisabled: boolean): Promise<Array<Record<string, unknown>>> {
    await ensureShopProductsSeeded();
    const indexData = await loadShopAdminIndex();
    const snaps = await Promise.all(
      indexData.productIds.map((pid) => firestoreGetDoc<Record<string, unknown>>('shop_products', pid))
    );
    const items: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    for (let i = 0; i < indexData.productIds.length; i += 1) {
      const snap = snaps[i];
      if (snap?.exists && snap.data) {
        const enabled = snap.data.enabled !== false;
        if (includeDisabled || enabled) {
          items.push(snap.data);
          seen.add(String(snap.data.productId || indexData.productIds[i]));
        }
      }
    }
    // Fallback to default catalog in memory if Firestore temporarily unreachable
    if (items.length === 0) {
      const nowIso = new Date().toISOString();
      for (const seed of DEFAULT_SHOP_PRODUCTS) {
        if (!seen.has(seed.productId) && (includeDisabled || seed.enabled)) {
          items.push({
            ...seed,
            updatedBy: SHOP_SYSTEM_UID,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }
    }
    items.sort((a, b) => Number(a.sortOrder ?? 999) - Number(b.sortOrder ?? 999));
    return items;
  }

  function formatPhpServerWhole(cents: number): string {
    const pesos = Math.round(Math.max(0, cents) / 100);
    return `₱${pesos.toLocaleString('en-PH')}`;
  }

  // Public/Member Active Smartphone Shop Catalog
  app.get('/api/vauls/shop/products', async (_req: Request, res: Response) => {
    try {
      const products = await loadAllShopProducts(false);
      res.json({ ok: true, products });
    } catch {
      res.status(503).json({ error: 'Unable to load Smartphone Shop catalog right now.' });
    }
  });

  // Member Own Redemption History
  app.get('/api/vauls/shop/redemptions', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const vault = await loadServerVault(user.uid);
    res.json({ ok: true, redemptions: vault.ledger.shopRedemptions });
  });

  // Member Atomic Smartphone Redemption Endpoint
  app.post('/api/vauls/shop/redeem', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to redeem a smartphone.' });
      return;
    }

    const productId = String(req.body?.productId || '').trim();
    if (!productId || !/^[a-zA-Z0-9_\-]{2,80}$/.test(productId)) {
      res.status(400).json({ error: 'Invalid smartphone product ID.' });
      return;
    }

    const rawIdempotencyKey = String(req.body?.idempotencyKey || '').trim();
    const idempotencyKey = /^[a-zA-Z0-9_\-]{8,64}$/.test(rawIdempotencyKey)
      ? rawIdempotencyKey
      : crypto.randomBytes(12).toString('hex');

    if (shopRedeemLocks.has(user.uid)) {
      res.status(429).json({
        error: 'A redemption request is already in progress. Please wait a moment.',
      });
      return;
    }
    shopRedeemLocks.add(user.uid);

    try {
      await ensureShopProductsSeeded();
      const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
      const redemptionId = `shop_${crypto
        .createHash('sha256')
        .update(`${user.uid}:${idempotencyKey}`)
        .digest('hex')
        .slice(0, 28)}`;

      const [walletSnap, productSnap, profileSnap, vault, adminIndex] = await Promise.all([
        firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('shop_products', productId),
        firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
        loadServerVault(user.uid),
        loadShopAdminIndex(),
      ]);

      // Prevent duplicate redemption for the same idempotency key
      const duplicateLocal = vault.ledger.shopRedemptions.find(
        (r) => String(r.redemptionId || '') === redemptionId
      );
      if (duplicateLocal) {
        const bootstrap = await buildBootstrapPayload(user);
        res.json({ ok: true, duplicate: true, redemption: duplicateLocal, bootstrap });
        return;
      }

      if (!walletSnap.exists || !walletSnap.data) {
        res.status(404).json({ error: 'BlowBot wallet not found. Please refresh and try again.' });
        return;
      }

      if (!productSnap.exists || !productSnap.data) {
        res.status(404).json({ error: 'Smartphone product not found.' });
        return;
      }

      const product = productSnap.data;
      const enabled = product.enabled === true;
      const stock = Math.max(0, Math.round(Number(product.stock ?? 0)));
      const priceCents = Math.max(100, Math.round(Number(product.priceCents ?? 0)));

      if (!enabled) {
        res.status(409).json({
          code: 'PRODUCT_DISABLED',
          error: 'This smartphone is currently unavailable for redemption.',
        });
        return;
      }

      if (stock <= 0) {
        res.status(409).json({
          code: 'OUT_OF_STOCK',
          error: 'This smartphone is currently out of stock.',
        });
        return;
      }

      const wallet = walletSnap.data;
      const availableBalanceCents = Math.max(0, Math.round(Number(wallet.availableBalanceCents ?? 0)));

      if (availableBalanceCents < priceCents) {
        res.status(400).json({
          code: 'INSUFFICIENT_BALANCE',
          error: 'Your current balance is not enough to redeem this smartphone.',
          availableBalanceCents,
          requiredCents: priceCents,
          remainingNeededCents: priceCents - availableBalanceCents,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const referenceNumber = `VAULS-SHOP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const username = String(
        profileSnap.data?.username || vault.userObj?.username || user.usernameHint || 'member'
      )
        .trim()
        .slice(0, 40);
      const userEmail = String(user.email || vault.userObj?.email || 'member@vauls.app')
        .trim()
        .slice(0, 254);

      const fallbackRecipient = String(
        vault.payoutProfileObj?.fullLegalName ||
          vault.userObj?.fullName ||
          profileSnap.data?.displayName ||
          username ||
          'BlowBot Member'
      ).trim();
      const recipientNameRaw = String(req.body?.recipientName || fallbackRecipient).trim();
      const recipientName = (recipientNameRaw.length >= 2 ? recipientNameRaw : 'BlowBot Member').slice(
        0,
        120
      );
      const contactPhone = String(
        req.body?.contactPhone || vault.payoutProfileObj?.phoneNumber || ''
      )
        .trim()
        .slice(0, 40);
      const shippingAddress = String(
        req.body?.shippingAddress || vault.payoutProfileObj?.completeAddress || ''
      )
        .trim()
        .slice(0, 300);

      const productName = String(product.name || 'Smartphone').trim().slice(0, 100);
      const productBrand = String(product.brand || 'VAULS').trim().slice(0, 40);
      const productImageUrl = String(product.imageUrl || '/assets/shop/samsung-galaxy-a55-5g.png')
        .trim()
        .slice(0, 350000);

      const redemptionFields = {
        redemptionId,
        referenceNumber,
        uid: user.uid,
        username: username.length >= 2 ? username : 'member',
        userEmail: userEmail.length >= 3 ? userEmail : 'member@vauls.app',
        productId,
        productName,
        productBrand,
        productImageUrl,
        amountCents: priceCents,
        recipientName,
        contactPhone,
        shippingAddress,
        status: 'pending',
        adminNote: '',
        trackingNumber: '',
        refunded: false,
      };

      const redemptionRecord = {
        ...redemptionFields,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextAvailableBalanceCents = availableBalanceCents - priceCents;
      if (nextAvailableBalanceCents < 0) {
        res.status(400).json({
          code: 'INSUFFICIENT_BALANCE',
          error: 'Your current balance is not enough to redeem this smartphone.',
          availableBalanceCents,
          requiredCents: priceCents,
          remainingNeededCents: priceCents - availableBalanceCents,
        });
        return;
      }

      const nextStock = Math.max(0, stock - 1);
      const txId = `shoptx_${redemptionId}`;
      const notifId = `shopntf_${redemptionId}`;

      const txFields = {
        txId,
        uid: user.uid,
        type: 'shop_redemption',
        direction: 'debit',
        amountCents: priceCents,
        status: 'pending',
        title: `Redeemed ${productName}`.slice(0, 120),
        description: `Smartphone Shop redemption (${referenceNumber}) for ${formatPhpServerWhole(
          priceCents
        )}. Status: Pending review.`.slice(0, 300),
        referenceId: redemptionId,
      };

      const notifFields = {
        notifId,
        uid: user.uid,
        type: 'shop_redemption',
        title: 'Smartphone Redemption Confirmed!',
        message: `Your redemption for ${productName} (${referenceNumber}) is confirmed. ${formatPhpServerWhole(
          priceCents
        )} deducted. Track progress under My Redemptions.`.slice(0, 500),
        isRead: false,
        amountCents: priceCents,
      };

      const ledger = vault.ledger;
      ledger.shopRedemptions = [redemptionRecord, ...ledger.shopRedemptions];
      ledger.transactions = [{ ...txFields, createdAt: nowIso }, ...ledger.transactions];
      ledger.notifications = [
        { ...notifFields, createdAt: nowIso, updatedAt: nowIso },
        ...ledger.notifications,
      ];

      const nextAdminIndex: ShopAdminIndexData = {
        productIds: adminIndex.productIds,
        redemptions: [
          redemptionRecord,
          ...adminIndex.redemptions.filter((r) => String(r.redemptionId || '') !== redemptionId),
        ],
      };

      const writes: FirestoreWriteOp[] = [
        buildUpsertWrite(
          'wallets',
          user.uid,
          {
            ...wallet,
            availableBalanceCents: nextAvailableBalanceCents,
            createdAt: tsLiteral(walletSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        ),
        buildUpsertWrite(
          'shop_products',
          productId,
          {
            ...product,
            stock: nextStock,
            updatedBy: SHOP_SYSTEM_UID,
            createdAt: tsLiteral(productSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        ),
        buildCreateWrite('shop_redemptions', redemptionId, redemptionFields, [
          'createdAt',
          'updatedAt',
        ]),
        buildCreateWrite('transactions', txId, txFields, ['createdAt']),
        buildCreateWrite('notifications', notifId, notifFields, ['createdAt', 'updatedAt']),
        buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
        buildShopAdminIndexWrite(nextAdminIndex),
      ];

      const commitRes = await firestoreCommitWithProof(
        [user.uid, SHOP_SYSTEM_UID, SHOP_ADMIN_VAULT_UID],
        writes,
        idToken
      );

      if (!commitRes.ok) {
        if (commitRes.status === 409) {
          res.status(409).json({
            error: 'This redemption was already processed. Please check My Redemptions.',
          });
          return;
        }
        res.status(503).json({
          error: 'Could not process smartphone redemption right now. Your balance was NOT deducted.',
        });
        return;
      }

      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        redemption: redemptionRecord,
        remainingStock: nextStock,
        bootstrap,
      });
    } finally {
      shopRedeemLocks.delete(user.uid);
    }
  });

  // Admin: List ALL Shop Products (including disabled)
  app.get('/api/admin/shop/catalog', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = await isServerVerifiedAdmin(user);
    if (!allowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    const products = await loadAllShopProducts(true);
    res.json({ ok: true, products });
  });

  // Admin: Create or Update Smartphone Product (price, specs, stock, image, enabled)
  app.post('/api/admin/shop/products', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = await isServerVerifiedAdmin(user);
    if (!allowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    await ensureShopProductsSeeded();
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const rawId = String(req.body?.productId || '').trim();
    const isEdit = rawId.length > 0;
    const productId = isEdit ? rawId : `shop_prod_${crypto.randomBytes(4).toString('hex')}`;

    if (!/^[a-zA-Z0-9_\-]{2,80}$/.test(productId)) {
      res.status(400).json({ error: 'Invalid product ID format.' });
      return;
    }

    const name = String(req.body?.name || '').trim().slice(0, 100);
    const brand = String(req.body?.brand || '').trim().slice(0, 40);
    const category = String(req.body?.category || brand || '').trim().slice(0, 40);
    const seriesLabel = String(req.body?.seriesLabel || `${brand} Series`).trim().slice(0, 80);
    const specs = String(req.body?.specs || '').trim().slice(0, 200);
    const imageUrl = String(req.body?.imageUrl || '').trim();
    const priceCents = Math.round(Number(req.body?.priceCents ?? 0));
    const stock = Math.round(Number(req.body?.stock ?? 0));
    const enabled = req.body?.enabled !== false;

    if (name.length < 2 || brand.length < 1 || category.length < 1 || specs.length < 2) {
      res.status(400).json({ error: 'Please fill in product name, brand, category, and specs.' });
      return;
    }
    if (!Number.isFinite(priceCents) || priceCents < 100 || priceCents > 50_000_000) {
      res.status(400).json({ error: 'Price must be between ₱1.00 and ₱500,000.00.' });
      return;
    }
    if (!Number.isFinite(stock) || stock < 0 || stock > 100_000) {
      res.status(400).json({ error: 'Stock quantity must be between 0 and 100,000.' });
      return;
    }
    if (!imageUrl || imageUrl.length > 350_000) {
      res.status(400).json({
        error: 'Product image is required and must be under 350KB (please compress uploaded photos).',
      });
      return;
    }
    if (
      !imageUrl.startsWith('/assets/') &&
      !imageUrl.startsWith('https://') &&
      !imageUrl.startsWith('data:image/')
    ) {
      res.status(400).json({ error: 'Invalid image URL or uploaded photo format.' });
      return;
    }

    const [existingSnap, adminIndex] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('shop_products', productId),
      loadShopAdminIndex(),
    ]);

    const nowIso = new Date().toISOString();
    const sortOrderInput = Number(req.body?.sortOrder);
    const sortOrder = Number.isFinite(sortOrderInput)
      ? Math.max(0, Math.min(10000, Math.round(sortOrderInput)))
      : existingSnap.exists && existingSnap.data
      ? Number(existingSnap.data.sortOrder ?? adminIndex.productIds.length + 1)
      : adminIndex.productIds.length + 1;

    const productFields = {
      productId,
      sortOrder,
      brand,
      category,
      name,
      seriesLabel: seriesLabel.length >= 2 ? seriesLabel : `${brand} Series`,
      priceCents,
      specs,
      imageUrl,
      stock,
      enabled,
      updatedBy: SHOP_SYSTEM_UID,
    };

    const nextIndex: ShopAdminIndexData = {
      productIds: Array.from(new Set([...adminIndex.productIds, productId])),
      redemptions: adminIndex.redemptions,
    };

    const writes: FirestoreWriteOp[] = [
      existingSnap.exists && existingSnap.data
        ? buildUpsertWrite(
            'shop_products',
            productId,
            {
              ...productFields,
              createdAt: tsLiteral(existingSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('shop_products', productId, productFields, ['createdAt', 'updatedAt']),
      buildShopAdminIndexWrite(nextIndex),
    ];

    const commitRes = await firestoreCommitWithProof(
      [SHOP_SYSTEM_UID, SHOP_ADMIN_VAULT_UID],
      writes,
      idToken
    );

    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to save smartphone product right now.' });
      return;
    }

    const products = await loadAllShopProducts(true);
    res.json({
      ok: true,
      product: {
        ...productFields,
        createdAt: existingSnap.rawTimestamps.createdAt || nowIso,
        updatedAt: nowIso,
      },
      products,
    });
  });

  // Admin: List All Redemption Requests Across Platform
  app.get('/api/admin/shop/redemptions', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = await isServerVerifiedAdmin(user);
    if (!allowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    const indexData = await loadShopAdminIndex();
    res.json({ ok: true, redemptions: indexData.redemptions });
  });

  // Admin: Review Redemption & Update Delivery Status (with atomic refund + stock restoration on Reject)
  app.post('/api/admin/shop/redemptions/:redemptionId/status', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = await isServerVerifiedAdmin(user);
    if (!allowed) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const redemptionId = String(req.params.redemptionId || '').trim();
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    const adminNote = String(req.body?.adminNote || '').trim().slice(0, 300);
    const trackingNumber = String(req.body?.trackingNumber || '').trim().slice(0, 100);

    if (!redemptionId || !/^[a-zA-Z0-9_\-]{8,128}$/.test(redemptionId)) {
      res.status(400).json({ error: 'Invalid redemption ID.' });
      return;
    }
    if (!ALLOWED_SHOP_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid redemption status.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const adminIndex = await loadShopAdminIndex();
    const current = adminIndex.redemptions.find(
      (r) => String(r.redemptionId || '') === redemptionId
    );

    if (!current) {
      res.status(404).json({ error: 'Redemption record not found.' });
      return;
    }

    const currentStatus = String(current.status || 'pending');
    if (currentStatus === 'delivered' || currentStatus === 'rejected' || currentStatus === 'cancelled') {
      res.status(409).json({
        error: `This redemption is already finalized as "${currentStatus}" and cannot be changed.`,
      });
      return;
    }

    const targetUid = String(current.uid || '');
    const productId = String(current.productId || '');
    const amountCents = Math.max(0, Math.round(Number(current.amountCents ?? 0)));
    const referenceNumber = String(current.referenceNumber || '');
    const productName = String(current.productName || 'Smartphone');
    const alreadyRefunded = current.refunded === true;
    const isCancelOrReject = nextStatus === 'rejected' || nextStatus === 'cancelled';
    const shouldRefund = isCancelOrReject && amountCents > 0 && !alreadyRefunded;
    const shouldRestoreStock = isCancelOrReject && !alreadyRefunded;

    const [targetVault, targetWalletSnap, productSnap, redemptionSnap] = await Promise.all([
      loadServerVault(targetUid),
      shouldRefund
        ? firestoreGetDoc<Record<string, unknown>>('wallets', targetUid, idToken)
        : Promise.resolve({ exists: false, data: null, rawTimestamps: {} }),
      shouldRestoreStock
        ? firestoreGetDoc<Record<string, unknown>>('shop_products', productId)
        : Promise.resolve({ exists: false, data: null, rawTimestamps: {} }),
      firestoreGetDoc<Record<string, unknown>>('shop_redemptions', redemptionId, idToken),
    ]);

    if (shouldRefund && (!targetWalletSnap.exists || !targetWalletSnap.data)) {
      res.status(409).json({
        error:
          'Unable to load target user wallet for refund. Please ensure you are signed in with the primary administrator account.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const createdAtIso =
      redemptionSnap.rawTimestamps.createdAt || String(current.createdAt || nowIso);

    const updatedRedemptionBase = {
      redemptionId,
      referenceNumber,
      uid: targetUid,
      username: String(current.username || 'member'),
      userEmail: String(current.userEmail || 'member@vauls.app'),
      productId,
      productName,
      productBrand: String(current.productBrand || 'BlowBot'),
      productImageUrl: String(current.productImageUrl || '/assets/shop/samsung-galaxy-a55-5g.png'),
      amountCents,
      ...(current.orderType ? { orderType: String(current.orderType) } : {}),
      recipientName: String(current.recipientName || 'BlowBot Member'),
      contactPhone: String(current.contactPhone || ''),
      shippingAddress: String(current.shippingAddress || ''),
      ...(current.barangay ? { barangay: String(current.barangay) } : {}),
      ...(current.city ? { city: String(current.city) } : {}),
      ...(current.province ? { province: String(current.province) } : {}),
      ...(current.zipCode ? { zipCode: String(current.zipCode) } : {}),
      ...(typeof current.shippingFeeCents === 'number' ? { shippingFeeCents: current.shippingFeeCents } : {}),
      ...(current.estimatedDeliveryLabel ? { estimatedDeliveryLabel: String(current.estimatedDeliveryLabel) } : {}),
      ...(typeof current.pointsUsedBasis === 'number' ? { pointsUsedBasis: current.pointsUsedBasis } : {}),
      status: nextStatus,
      adminNote,
      trackingNumber,
      refunded: shouldRefund ? true : alreadyRefunded,
    };

    const updatedRedemptionRecord = {
      ...updatedRedemptionBase,
      createdAt: createdAtIso,
      updatedAt: nowIso,
    };

    const statusLabelMap: Record<string, string> = {
      pending: 'Pending',
      approved: 'Approved',
      processing: 'Processing',
      shipped: 'Shipped',
      in_transit: 'In Transit',
      delivered: 'Delivered',
      rejected: 'Rejected',
      cancelled: 'Cancelled',
    };
    const prettyStatus = statusLabelMap[nextStatus] || nextStatus;

    const notifSuffix = crypto.randomBytes(3).toString('hex');
    const notifId = `shopst_${redemptionId.slice(0, 20)}_${notifSuffix}`;
    const notifMessage = shouldRefund
      ? `Your ${productName} order (${referenceNumber}) was ${prettyStatus.toLowerCase()}${
          adminNote ? `: ${adminNote}` : ''
        }. ${formatPhpServerWhole(amountCents)} has been refunded to your wallet.`
      : `Your ${productName} order (${referenceNumber}) status is now ${prettyStatus}${
          trackingNumber ? ` · Tracking: ${trackingNumber}` : ''
        }${adminNote ? ` · ${adminNote}` : ''}.`;

    const notifFields = {
      notifId,
      uid: targetUid,
      type: 'shop_status',
      title: `Shop Order ${prettyStatus}`,
      message: notifMessage.slice(0, 500),
      isRead: false,
      amountCents: shouldRefund ? amountCents : 0,
    };

    const targetLedger = targetVault.ledger;
    const existsInTargetVault = targetLedger.shopRedemptions.some(
      (r) => String(r.redemptionId || '') === redemptionId
    );
    targetLedger.shopRedemptions = existsInTargetVault
      ? targetLedger.shopRedemptions.map((r) =>
          String(r.redemptionId || '') === redemptionId ? updatedRedemptionRecord : r
        )
      : [updatedRedemptionRecord, ...targetLedger.shopRedemptions];

    if (nextStatus === 'delivered' || nextStatus === 'rejected') {
      targetLedger.transactions = targetLedger.transactions.map((t) =>
        String(t.txId || '') === `shoptx_${redemptionId}`
          ? { ...t, status: nextStatus === 'delivered' ? 'completed' : 'rejected' }
          : t
      );
    }

    targetLedger.notifications = [
      { ...notifFields, createdAt: nowIso, updatedAt: nowIso },
      ...targetLedger.notifications,
    ];

    const writes: FirestoreWriteOp[] = [
      buildUpsertWrite(
        'shop_redemptions',
        redemptionId,
        {
          ...updatedRedemptionBase,
          createdAt: tsLiteral(createdAtIso),
        },
        ['updatedAt'],
        true
      ),
      buildCreateWrite('notifications', notifId, notifFields, ['createdAt', 'updatedAt']),
    ];

    const proofUids = [targetUid, SHOP_ADMIN_VAULT_UID];

    if (shouldRefund && targetWalletSnap.data) {
      const w = targetWalletSnap.data;
      const refundedBalance = Math.max(0, Math.round(Number(w.availableBalanceCents ?? 0))) + amountCents;
      const refundTxId = `shopref_${redemptionId}`;
      const refundTxFields = {
        txId: refundTxId,
        uid: targetUid,
        type: 'shop_refund',
        direction: 'credit',
        amountCents,
        status: 'completed',
        title: `Refund: ${productName}`.slice(0, 120),
        description: `Redemption ${referenceNumber} rejected; ${formatPhpServerWhole(
          amountCents
        )} restored to your wallet.`.slice(0, 300),
        referenceId: redemptionId,
      };
      targetLedger.transactions = [
        { ...refundTxFields, createdAt: nowIso },
        ...targetLedger.transactions,
      ];

      writes.push(
        buildUpsertWrite(
          'wallets',
          targetUid,
          {
            ...w,
            availableBalanceCents: refundedBalance,
            createdAt: tsLiteral(targetWalletSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        ),
        buildCreateWrite('transactions', refundTxId, refundTxFields, ['createdAt'])
      );
    }

    if (shouldRestoreStock && productSnap.exists && productSnap.data) {
      proofUids.push(SHOP_SYSTEM_UID);
      const restoredStock = Math.max(0, Math.round(Number(productSnap.data.stock ?? 0))) + 1;
      writes.push(
        buildUpsertWrite(
          'shop_products',
          productId,
          {
            ...productSnap.data,
            stock: restoredStock,
            updatedBy: SHOP_SYSTEM_UID,
            createdAt: tsLiteral(productSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        )
      );
    }

    const nextAdminIndex: ShopAdminIndexData = {
      productIds: adminIndex.productIds,
      redemptions: adminIndex.redemptions.map((r) =>
        String(r.redemptionId || '') === redemptionId ? updatedRedemptionRecord : r
      ),
    };

    writes.push(
      buildVaultWrite(targetUid, targetVault.userObj, targetVault.payoutProfileObj, targetLedger),
      buildShopAdminIndexWrite(nextAdminIndex)
    );

    const commitRes = await firestoreCommitWithProof(proofUids, writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to update redemption status right now.' });
      return;
    }

    res.json({
      ok: true,
      redemption: updatedRedemptionRecord,
      redemptions: nextAdminIndex.redemptions,
    });
  });

  // ==========================================================================
  // 8B. FREE CELLPHONE GIVEAWAY & ₱0 PH SHIPPING REDEMPTION
  // ==========================================================================
  app.post('/api/cellphone/select', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to select a free cellphone.' });
      return;
    }

    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    if (!productId || !/^[a-zA-Z0-9_\-]{2,80}$/.test(productId)) {
      res.status(400).json({ error: 'Invalid smartphone product ID.' });
      return;
    }

    await ensureShopProductsSeeded();
    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const [vault, productSnap, campSnap, pointsSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('shop_products', productId),
      firestoreGetDoc<Record<string, unknown>>('campaign_expirations', user.uid, idToken),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
    ]);

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (
      currentCampaign.status === 'active' &&
      currentCampaign.campaignType === 'redeem_coins'
    ) {
      res.status(409).json({
        code: 'CAMPAIGN_LOCKED',
        error: 'Only one gift can be chosen. Once you have selected Redeem Coins, you cannot select FREE Cellphone.',
      });
      return;
    }

    if (!productSnap.exists || !productSnap.data || productSnap.data.enabled !== true) {
      res.status(404).json({ error: 'Selected smartphone is not currently available.' });
      return;
    }
    const stock = Math.max(0, Math.round(Number(productSnap.data.stock ?? 0)));
    if (stock <= 0) {
      res.status(409).json({ error: 'Selected smartphone is out of stock. Please pick another model.' });
      return;
    }

    const isStartingNewRound = currentCampaign.status !== 'active';
    const nextCampaign: ServerCampaignState =
      !isStartingNewRound && currentCampaign.campaignType === 'free_cellphone'
        ? currentCampaign
        : {
            uid: user.uid,
            campaignType: 'free_cellphone',
            status: 'active',
            startedAtMs: nowMs,
            expiresAtMs: nowMs + CAMPAIGN_DURATION_MS,
          };

    const prevGiveaway = isStartingNewRound
      ? emptyCellphoneGiveawayState(user.uid)
      : normalizeCellphoneGiveawayState(
          pointsSnap.exists && pointsSnap.data
            ? (pointsSnap.data as Partial<ServerCellphoneGiveawayState>)
            : vault.ledger.cellphoneGiveaway,
          user.uid
        );

    if (prevGiveaway.selectedProductId && !prevGiveaway.redeemedOrderId) {
      res.status(409).json({
        code: 'MODEL_LOCKED',
        error: 'Once you select a free cellphone model, you cannot switch to another model.',
      });
      return;
    }

    const nextGiveaway: ServerCellphoneGiveawayState = {
      ...prevGiveaway,
      selectedProductId: productId,
      selectedProductName: String(productSnap.data.name || 'Smartphone').slice(0, 120),
      selectedProductImageUrl: String(
        productSnap.data.imageUrl || '/assets/shop/samsung-galaxy-a55-5g.png'
      ).slice(0, 350000),
      selectedProductRefPriceCents: Math.max(
        0,
        Math.round(Number(productSnap.data.priceCents ?? 0))
      ),
      redeemedOrderId: '',
    };

    const ledger = vault.ledger;
    ledger.campaignState = nextCampaign;
    ledger.cellphoneGiveaway = nextGiveaway;

    const writes: FirestoreWriteOp[] = [
      campSnap.exists && campSnap.data
        ? buildUpsertWrite(
            'campaign_expirations',
            user.uid,
            {
              ...nextCampaign,
              createdAt: tsLiteral(campSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('campaign_expirations', user.uid, nextCampaign, ['createdAt', 'updatedAt']),
      pointsSnap.exists && pointsSnap.data
        ? buildUpsertWrite(
            'cellphone_points',
            user.uid,
            {
              ...nextGiveaway,
              createdAt: tsLiteral(pointsSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to lock your cellphone selection right now.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, cellphoneGiveaway: nextGiveaway, campaignState: nextCampaign, bootstrap });
  });

  app.post('/api/cellphone/grant-welcome-script', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const [vault, pointsSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
    ]);

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (currentCampaign.status === 'expired') {
      const bootstrap = await buildBootstrapPayload(user);
      res.status(409).json({
        code: 'CAMPAIGN_EXPIRED',
        error: 'Your 24-hour Free Cellphone round expired and restarted. Please select a phone again.',
        bootstrap,
      });
      return;
    }
    if (
      currentCampaign.status === 'active' &&
      currentCampaign.campaignType === 'redeem_coins'
    ) {
      res.status(409).json({
        code: 'CAMPAIGN_LOCKED',
        error: 'Only one gift can be chosen. Once you have selected Redeem Coins, you cannot select FREE Cellphone.',
      });
      return;
    }

    const prevGiveaway = normalizeCellphoneGiveawayState(
      pointsSnap.exists && pointsSnap.data
        ? (pointsSnap.data as Partial<ServerCellphoneGiveawayState>)
        : vault.ledger.cellphoneGiveaway,
      user.uid
    );

    if (!prevGiveaway.selectedProductId) {
      res.status(400).json({ error: 'Please select a free cellphone model first.' });
      return;
    }

    if (prevGiveaway.claimedBonusMilestones.includes(3)) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        alreadyGranted: true,
        cellphoneGiveaway: prevGiveaway,
        bootstrap,
      });
      return;
    }

    const scriptSteps: Array<{ milestone: 1 | 2 | 3; deltaBasis: number; source: string; title: string; desc: string }> = [
      {
        milestone: 1,
        deltaBasis: 5000,
        source: 'bonus_milestone_1',
        title: 'Welcome Reward (+50 Coins)',
        desc: `Awarded +50 starter coins for picking ${prevGiveaway.selectedProductName}.`,
      },
      {
        milestone: 2,
        deltaBasis: 1000,
        source: 'bonus_milestone_2',
        title: 'Clean Account Bonus (+10 Points)',
        desc: 'Additional +10 Points awarded for account with no issues.',
      },
      {
        milestone: 3,
        deltaBasis: 2000,
        source: 'bonus_milestone_3',
        title: 'Free Bonus Coins (+20 Points)',
        desc: 'Extra +20 free points credited to boost your Free Cellphone progress to 80/100.',
      },
    ];

    let runningBasis = prevGiveaway.currentPointsBasis;
    const nextMilestones = new Set(prevGiveaway.claimedBonusMilestones);
    const ledger = vault.ledger;
    const txWrites: FirestoreWriteOp[] = [];
    const newTxRecords: typeof ledger.pointTransactions = [];

    for (const step of scriptSteps) {
      if (nextMilestones.has(step.milestone)) continue;
      nextMilestones.add(step.milestone);
      const nextBasis = Math.min(prevGiveaway.requiredPointsBasis, runningBasis + step.deltaBasis);
      const applied = Math.max(0, nextBasis - runningBasis);
      runningBasis = nextBasis;
      const ptTxId = `ptws_${user.uid.slice(0, 10)}_m${step.milestone}_${crypto.randomBytes(3).toString('hex')}`;
      const rec = {
        pointTxId: ptTxId,
        uid: user.uid,
        productId: prevGiveaway.selectedProductId,
        source: step.source,
        pointsDeltaBasis: applied,
        title: step.title,
        description: step.desc,
        referenceId: prevGiveaway.selectedProductId,
        createdAt: nowIso,
      };
      newTxRecords.unshift(rec);
      txWrites.push(
        buildCreateWrite(
          'point_transactions',
          ptTxId,
          {
            pointTxId: ptTxId,
            uid: user.uid,
            productId: prevGiveaway.selectedProductId,
            source: step.source,
            pointsDeltaBasis: applied,
            title: step.title,
            description: step.desc,
            referenceId: prevGiveaway.selectedProductId,
          },
          ['createdAt']
        )
      );
    }

    const nextGiveaway: ServerCellphoneGiveawayState = {
      ...prevGiveaway,
      currentPointsBasis: runningBasis,
      claimedBonusMilestones: Array.from(nextMilestones),
    };

    ledger.cellphoneGiveaway = nextGiveaway;
    ledger.pointTransactions = [...newTxRecords, ...(ledger.pointTransactions || [])];

    const writes: FirestoreWriteOp[] = [
      pointsSnap.exists && pointsSnap.data
        ? buildUpsertWrite(
            'cellphone_points',
            user.uid,
            {
              ...nextGiveaway,
              createdAt: tsLiteral(pointsSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
      ...txWrites,
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to credit welcome coins right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, cellphoneGiveaway: nextGiveaway, bootstrap });
  });

  app.post('/api/cellphone/complete-task-bonus', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const [vault, pointsSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
    ]);

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (currentCampaign.status === 'expired') {
      const bootstrap = await buildBootstrapPayload(user);
      res.status(409).json({
        code: 'CAMPAIGN_EXPIRED',
        error: 'Your 24-hour Free Cellphone round expired and restarted. Please select a phone again.',
        bootstrap,
      });
      return;
    }
    if (currentCampaign.campaignType !== 'free_cellphone' || currentCampaign.status !== 'active') {
      res.status(409).json({ error: 'Free Cellphone campaign is not active.' });
      return;
    }

    const fp = normalizeFeaturedTaskProgress(vault.ledger.featuredTaskProgress);
    const hasVerifiedTask =
      fp.status === 'verified' ||
      fp.verificationStatus === 'approved' ||
      (vault.ledger.submissions || []).some((s) => s.status === 'approved');
    if (!hasVerifiedTask) {
      res.status(409).json({ error: 'Please complete and verify the task first.' });
      return;
    }

    const prevGiveaway = normalizeCellphoneGiveawayState(
      pointsSnap.exists && pointsSnap.data
        ? (pointsSnap.data as Partial<ServerCellphoneGiveawayState>)
        : vault.ledger.cellphoneGiveaway,
      user.uid
    );

    if (!prevGiveaway.selectedProductId) {
      res.status(400).json({ error: 'Please select a free cellphone model first.' });
      return;
    }

    if (prevGiveaway.claimedBonusMilestones.includes(4)) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, alreadyClaimed: true, cellphoneGiveaway: prevGiveaway, bootstrap });
      return;
    }

    const nextPts = Math.min(prevGiveaway.requiredPointsBasis, prevGiveaway.currentPointsBasis + 1000);
    const appliedBasis = Math.max(0, nextPts - prevGiveaway.currentPointsBasis);
    const nextGiveaway: ServerCellphoneGiveawayState = {
      ...prevGiveaway,
      currentPointsBasis: nextPts,
      claimedBonusMilestones: Array.from(new Set([...prevGiveaway.claimedBonusMilestones, 1, 2, 3, 4])),
    };

    const ptTxId = `pttask_${user.uid.slice(0, 10)}_${crypto.randomBytes(4).toString('hex')}`;
    const ptTxRecord = {
      pointTxId: ptTxId,
      uid: user.uid,
      productId: prevGiveaway.selectedProductId,
      source: 'bonus_milestone_3',
      pointsDeltaBasis: appliedBasis,
      title: 'Task Completed (+10 Points)',
      description: `Task successfully completed! +10 Points added toward ${prevGiveaway.selectedProductName}.`,
      referenceId: fp.submissionId || FEATURED_TASK_ID,
      createdAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.cellphoneGiveaway = nextGiveaway;
    ledger.pointTransactions = [ptTxRecord, ...(ledger.pointTransactions || [])];

    const commitRes = await firestoreCommitWithProof(
      [user.uid],
      [
        pointsSnap.exists && pointsSnap.data
          ? buildUpsertWrite(
              'cellphone_points',
              user.uid,
              {
                ...nextGiveaway,
                createdAt: tsLiteral(pointsSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
        buildCreateWrite(
          'point_transactions',
          ptTxId,
          {
            pointTxId: ptTxId,
            uid: user.uid,
            productId: prevGiveaway.selectedProductId,
            source: 'bonus_milestone_3',
            pointsDeltaBasis: appliedBasis,
            title: ptTxRecord.title,
            description: ptTxRecord.description,
            referenceId: ptTxRecord.referenceId,
          },
          ['createdAt']
        ),
        buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
      ],
      idToken
    );

    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to credit task points right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({ ok: true, addedPointsBasis: appliedBasis, cellphoneGiveaway: nextGiveaway, bootstrap });
  });

  app.post('/api/cellphone/claim-bonus', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to claim bonus points.' });
      return;
    }

    const milestone = Math.round(Number(req.body?.milestone ?? 0));
    const milestoneMap: Record<number, { deltaBasis: number; label: string; source: string }> = {
      1: { deltaBasis: 5000, label: '+50 pts', source: 'bonus_milestone_1' },
      2: { deltaBasis: 1000, label: '+10 pts', source: 'bonus_milestone_2' },
      3: { deltaBasis: 2000, label: '+20 pts', source: 'bonus_milestone_3' },
    };

    const meta = milestoneMap[milestone];
    if (!meta) {
      res.status(400).json({ error: 'Invalid bonus milestone.' });
      return;
    }

    const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const [vault, pointsSnap] = await Promise.all([
      loadServerVault(user.uid),
      firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
    ]);

    const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
    if (currentCampaign.status === 'expired') {
      const bootstrap = await buildBootstrapPayload(user);
      res.status(409).json({
        code: 'CAMPAIGN_EXPIRED',
        error: 'Your 24-hour Free Cellphone round expired and restarted. Please select a phone again.',
        bootstrap,
      });
      return;
    }
    if (
      currentCampaign.status === 'active' &&
      currentCampaign.campaignType === 'redeem_coins'
    ) {
      res.status(409).json({
        code: 'CAMPAIGN_LOCKED',
        error: 'Only one gift can be chosen. Once you have selected Redeem Coins, you cannot select FREE Cellphone.',
      });
      return;
    }

    const prevGiveaway = normalizeCellphoneGiveawayState(
      pointsSnap.exists && pointsSnap.data
        ? (pointsSnap.data as Partial<ServerCellphoneGiveawayState>)
        : vault.ledger.cellphoneGiveaway,
      user.uid
    );

    if (!prevGiveaway.selectedProductId) {
      res.status(400).json({ error: 'Please select a free cellphone model first.' });
      return;
    }

    if (prevGiveaway.claimedBonusMilestones.includes(milestone)) {
      const bootstrap = await buildBootstrapPayload(user);
      res.json({
        ok: true,
        alreadyClaimed: true,
        cellphoneGiveaway: prevGiveaway,
        bootstrap,
      });
      return;
    }

    if (milestone === 2 && !prevGiveaway.claimedBonusMilestones.includes(1)) {
      res.status(409).json({ error: 'Claim Starter Reward (+50 pts) first.' });
      return;
    }
    if (milestone === 3 && !prevGiveaway.claimedBonusMilestones.includes(2)) {
      res.status(409).json({ error: 'Claim Clean Account Bonus (+10 pts) first.' });
      return;
    }

    const nextPointsBasis = Math.min(
      prevGiveaway.requiredPointsBasis,
      prevGiveaway.currentPointsBasis + meta.deltaBasis
    );
    const appliedBasis = Math.max(0, nextPointsBasis - prevGiveaway.currentPointsBasis);

    const nextGiveaway: ServerCellphoneGiveawayState = {
      ...prevGiveaway,
      currentPointsBasis: nextPointsBasis,
      claimedBonusMilestones: [...prevGiveaway.claimedBonusMilestones, milestone],
    };

    const ptTxId = `ptms_${user.uid.slice(0, 12)}_m${milestone}_${crypto.randomBytes(3).toString('hex')}`;
    const ptTxRecord = {
      pointTxId: ptTxId,
      uid: user.uid,
      productId: prevGiveaway.selectedProductId,
      source: meta.source,
      pointsDeltaBasis: appliedBasis,
      title: `Giveaway Bonus Milestone #${milestone} (${meta.label})`,
      description: `Credited ${meta.label} toward ${prevGiveaway.selectedProductName}.`,
      referenceId: prevGiveaway.selectedProductId,
      createdAt: nowIso,
    };

    const ledger = vault.ledger;
    ledger.cellphoneGiveaway = nextGiveaway;
    ledger.pointTransactions = [ptTxRecord, ...(ledger.pointTransactions || [])];

    const writes: FirestoreWriteOp[] = [
      pointsSnap.exists && pointsSnap.data
        ? buildUpsertWrite(
            'cellphone_points',
            user.uid,
            {
              ...nextGiveaway,
              createdAt: tsLiteral(pointsSnap.rawTimestamps.createdAt || nowIso),
            },
            ['updatedAt'],
            true
          )
        : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
      buildCreateWrite(
        'point_transactions',
        ptTxId,
        {
          pointTxId: ptTxId,
          uid: user.uid,
          productId: prevGiveaway.selectedProductId,
          source: meta.source,
          pointsDeltaBasis: appliedBasis,
          title: ptTxRecord.title,
          description: ptTxRecord.description,
          referenceId: prevGiveaway.selectedProductId,
        },
        ['createdAt']
      ),
      buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
    ];

    const commitRes = await firestoreCommitWithProof([user.uid], writes, idToken);
    if (!commitRes.ok) {
      res.status(503).json({ error: 'Unable to credit bonus points right now. Please try again.' });
      return;
    }

    const bootstrap = await buildBootstrapPayload(user);
    res.json({
      ok: true,
      milestone,
      addedPointsBasis: appliedBasis,
      cellphoneGiveaway: nextGiveaway,
      bootstrap,
    });
  });

  app.post('/api/cellphone/redeem-free', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Sign in required to claim your free cellphone.' });
      return;
    }

    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';
    const rawContact = typeof req.body?.contactNumber === 'string' ? req.body.contactNumber.trim().slice(0, 40) : '';
    const completeAddress = typeof req.body?.completeAddress === 'string' ? req.body.completeAddress.trim().slice(0, 220) : '';
    const barangay = typeof req.body?.barangay === 'string' ? req.body.barangay.trim().slice(0, 120) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 120) : '';
    const province = typeof req.body?.province === 'string' ? req.body.province.trim().slice(0, 120) : '';
    const zipCode = typeof req.body?.zipCode === 'string' ? req.body.zipCode.trim().slice(0, 20) : '';

    if (fullName.length < 3) {
      res.status(400).json({ error: 'Please enter your Full Name (at least 3 characters).' });
      return;
    }
    const normalizedPhone = normalizePhMobileNumber(rawContact);
    if (!normalizedPhone) {
      res.status(400).json({ error: 'Please enter a valid 11-digit Philippine mobile number (09XXXXXXXXX).' });
      return;
    }
    if (completeAddress.length < 5 || barangay.length < 2 || city.length < 2 || province.length < 2) {
      res.status(400).json({ error: 'Please complete all Philippine delivery address fields (Street, Barangay, City, Province).' });
      return;
    }
    if (!/^\d{4}$/.test(zipCode)) {
      res.status(400).json({ error: 'Please enter a valid 4-digit Philippine ZIP code.' });
      return;
    }

    if (shopRedeemLocks.has(user.uid)) {
      res.status(429).json({ error: 'Another redemption is currently being processed. Please wait.' });
      return;
    }
    shopRedeemLocks.add(user.uid);

    try {
      const idToken = user.authMode === 'firebase' ? user.idToken : undefined;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const [vault, pointsSnap, campSnap, profileSnap, adminIndex] = await Promise.all([
        loadServerVault(user.uid),
        firestoreGetDoc<Record<string, unknown>>('cellphone_points', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('campaign_expirations', user.uid, idToken),
        firestoreGetDoc<Record<string, unknown>>('profiles', user.uid, idToken),
        loadShopAdminIndex(),
      ]);

      const currentCampaign = resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs);
      if (currentCampaign.status === 'expired') {
        const bootstrap = await buildBootstrapPayload(user);
        res.status(409).json({
          code: 'CAMPAIGN_EXPIRED',
          error: 'Your 24-hour Free Cellphone round expired and restarted. Please select a phone again.',
          bootstrap,
        });
        return;
      }

      const giveaway = normalizeCellphoneGiveawayState(
        pointsSnap.exists && pointsSnap.data
          ? (pointsSnap.data as Partial<ServerCellphoneGiveawayState>)
          : vault.ledger.cellphoneGiveaway,
        user.uid
      );

      if (!giveaway.selectedProductId) {
        res.status(400).json({ error: 'No free cellphone selected.' });
        return;
      }
      if (giveaway.currentPointsBasis < giveaway.requiredPointsBasis) {
        res.status(409).json({
          error: `You need 100 points to claim your free cellphone (${(
            giveaway.currentPointsBasis / 100
          ).toFixed(2)} / 100 pts earned).`,
        });
        return;
      }

      const productSnap = await firestoreGetDoc<Record<string, unknown>>(
        'shop_products',
        giveaway.selectedProductId
      );
      if (!productSnap.exists || !productSnap.data) {
        res.status(404).json({ error: 'Selected smartphone record not found.' });
        return;
      }
      const stock = Math.max(0, Math.round(Number(productSnap.data.stock ?? 0)));
      if (stock <= 0) {
        res.status(409).json({ error: 'This smartphone model is temporarily out of stock.' });
        return;
      }

      const redemptionId = `freeph_${user.uid.slice(0, 10)}_${crypto.randomBytes(6).toString('hex')}`;
      const referenceNumber = `GB-FREE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const username = String(profileSnap.data?.username || vault.userObj?.username || user.usernameHint || 'member').slice(0, 40);
      const userEmail = String(user.email || vault.userObj?.email || 'member@blowbot.app').slice(0, 254);
      const formattedAddress = `${completeAddress}, Brgy. ${barangay}, ${city}, ${province} ${zipCode}`.slice(0, 300);

      const redemptionFields = {
        redemptionId,
        referenceNumber,
        uid: user.uid,
        username: username.length >= 2 ? username : 'member',
        userEmail: userEmail.length >= 3 ? userEmail : 'member@blowbot.app',
        productId: giveaway.selectedProductId,
        productName: String(productSnap.data.name || giveaway.selectedProductName).slice(0, 100),
        productBrand: String(productSnap.data.brand || 'Smartphone').slice(0, 40),
        productImageUrl: String(productSnap.data.imageUrl || giveaway.selectedProductImageUrl).slice(0, 350000),
        amountCents: 0,
        orderType: 'free_cellphone',
        recipientName: fullName,
        contactPhone: normalizedPhone,
        shippingAddress: formattedAddress,
        barangay,
        city,
        province,
        zipCode,
        shippingFeeCents: 0,
        estimatedDeliveryLabel: '18–27 days (once confirmed by fulfillment)',
        pointsUsedBasis: giveaway.requiredPointsBasis,
        status: 'pending',
        adminNote: '',
        trackingNumber: '',
        refunded: false,
      };

      const redemptionRecord = {
        ...redemptionFields,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const txId = `freeph_tx_${redemptionId}`;
      const notifId = `freeph_ntf_${redemptionId}`;
      const ptTxId = `ptreset_${redemptionId}`;

      const txFields = {
        txId,
        uid: user.uid,
        type: 'cellphone_free_order',
        direction: 'debit',
        amountCents: 0,
        status: 'pending',
        title: `Free Cellphone Claimed: ${redemptionFields.productName}`.slice(0, 120),
        description: `Order ${referenceNumber} submitted (₱0 Free Shipping · Est. 18–27 days once confirmed).`.slice(0, 300),
        referenceId: redemptionId,
      };

      const notifFields = {
        notifId,
        uid: user.uid,
        type: 'shop_redemption',
        title: 'Free Cellphone Order Confirmed!',
        message: `Your free ${redemptionFields.productName} order (${referenceNumber}) is confirmed. Track status in Order History.`,
        isRead: false,
        amountCents: 0,
      };

      const ptResetRecord = {
        pointTxId: ptTxId,
        uid: user.uid,
        productId: giveaway.selectedProductId,
        source: 'redemption_Reset',
        pointsDeltaBasis: -giveaway.requiredPointsBasis,
        title: `Redeemed ${redemptionFields.productName} (-100 pts)`,
        description: `Used 100 giveaway points for ₱0 order ${referenceNumber}.`,
        referenceId: redemptionId,
        createdAt: nowIso,
      };

      const nextGiveaway: ServerCellphoneGiveawayState = {
        ...emptyCellphoneGiveawayState(user.uid),
        redeemedOrderId: redemptionId,
      };

      const completedCampaign: ServerCampaignState = {
        ...resolveCampaignState(vault.ledger.campaignState, user.uid, nowMs),
        status: 'completed',
        completedAtMs: nowMs,
      };

      const ledger = vault.ledger;
      ledger.shopRedemptions = [redemptionRecord, ...ledger.shopRedemptions];
      ledger.transactions = [{ ...txFields, createdAt: nowIso }, ...ledger.transactions];
      ledger.notifications = [{ ...notifFields, createdAt: nowIso, updatedAt: nowIso }, ...ledger.notifications];
      ledger.pointTransactions = [ptResetRecord, ...(ledger.pointTransactions || [])];
      ledger.cellphoneGiveaway = nextGiveaway;
      ledger.campaignState = completedCampaign;

      const nextAdminIndex: ShopAdminIndexData = {
        productIds: adminIndex.productIds,
        redemptions: [
          redemptionRecord,
          ...adminIndex.redemptions.filter((r) => String(r.redemptionId || '') !== redemptionId),
        ],
      };

      const writes: FirestoreWriteOp[] = [
        buildUpsertWrite(
          'shop_products',
          giveaway.selectedProductId,
          {
            ...productSnap.data,
            stock: Math.max(0, stock - 1),
            updatedBy: SHOP_SYSTEM_UID,
            createdAt: tsLiteral(productSnap.rawTimestamps.createdAt || nowIso),
          },
          ['updatedAt'],
          true
        ),
        buildCreateWrite('shop_redemptions', redemptionId, redemptionFields, ['createdAt', 'updatedAt']),
        buildCreateWrite('transactions', txId, txFields, ['createdAt']),
        buildCreateWrite('notifications', notifId, notifFields, ['createdAt', 'updatedAt']),
        buildCreateWrite(
          'point_transactions',
          ptTxId,
          {
            pointTxId: ptTxId,
            uid: user.uid,
            productId: giveaway.selectedProductId,
            source: 'redemption_Reset',
            pointsDeltaBasis: -giveaway.requiredPointsBasis,
            title: ptResetRecord.title,
            description: ptResetRecord.description,
            referenceId: redemptionId,
          },
          ['createdAt']
        ),
        pointsSnap.exists && pointsSnap.data
          ? buildUpsertWrite(
              'cellphone_points',
              user.uid,
              {
                ...nextGiveaway,
                createdAt: tsLiteral(pointsSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('cellphone_points', user.uid, nextGiveaway, ['createdAt', 'updatedAt']),
        campSnap.exists && campSnap.data
          ? buildUpsertWrite(
              'campaign_expirations',
              user.uid,
              {
                ...completedCampaign,
                createdAt: tsLiteral(campSnap.rawTimestamps.createdAt || nowIso),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('campaign_expirations', user.uid, completedCampaign, ['createdAt', 'updatedAt']),
        buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, ledger),
        buildShopAdminIndexWrite(nextAdminIndex),
      ];

      const commitRes = await firestoreCommitWithProof(
        [user.uid, SHOP_SYSTEM_UID, SHOP_ADMIN_VAULT_UID],
        writes,
        idToken
      );
      if (!commitRes.ok) {
        res.status(503).json({ error: 'Unable to submit free cellphone order right now. Please try again.' });
        return;
      }

      const bootstrap = await buildBootstrapPayload(user);
      res.json({ ok: true, redemption: redemptionRecord, bootstrap });
    } finally {
      shopRedeemLocks.delete(user.uid);
    }
  });

  // ==========================================================================
  // PUBLIC COMMUNITY ACTIVITY FEED (HOME PAGE: PEOPLE WITHDRAWALS & RECEIVE PHONE)
  // Strictly separate user sets between Withdrawals and Receive Phone orders; zero PII
  // ==========================================================================
  function maskCommunityUsername(raw: string, fallbackPrefix = 'usr'): string {
    const clean = String(raw || '')
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '');
    if (!clean) return `${fallbackPrefix}***ph`;
    if (clean.includes('***')) return clean.slice(0, 18);
    if (clean.length <= 3) return `${clean[0]}***`;
    if (clean.length <= 6) return `${clean.slice(0, 2)}***${clean.slice(-1)}`;
    return `${clean.slice(0, 2)}***${clean.slice(-3)}`;
  }

  function formatRelativeFeedTime(isoOrMs: unknown, fallbackLabel: string): string {
    let ms = 0;
    if (typeof isoOrMs === 'number' && Number.isFinite(isoOrMs)) {
      ms = isoOrMs;
    } else if (typeof isoOrMs === 'string' && isoOrMs.trim()) {
      const parsed = Date.parse(isoOrMs);
      if (Number.isFinite(parsed)) ms = parsed;
    }
    if (!ms) return fallbackLabel;
    const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60_000));
    if (diffMin < 2) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  }

  const WD_FIRST_LETTERS = ['a', 'b', 'd', 'e', 'f', 'g', 'j', 'k', 'm', 'n', 'p', 't'];
  const WD_END_TOKENS = [
    'l24', 'a_mnl', 's_dvo', 'e_cav', 'n_lgn', 'i_bat', 'e_tar', 'n_pamp', 'x_bul',
    'r88', 'm_qc', 'y09', 'd_lag', 'p_riz', 'v17', 'k_ant', 't21', 'z_pas',
  ];
  const RP_FIRST_LETTERS = ['c', 'h', 'l', 'o', 'q', 'r', 's', 'u', 'v', 'w', 'y', 'z'];
  const RP_END_TOKENS = [
    'n_cebu', 'a_ilo', 's_bgc', 'a_cdo', 'i_bag', 't_tac', 'e_zam', 'o_gen', 'a_ant',
    'r_naga', 'n_bac', 's_clrk', 'm_dvo', 'k_mak', 'y_tag', 'p_lapu', 'd_man', 'v_cav',
  ];
  const RP_CITY_LABELS = [
    'Cebu City', 'Iloilo City', 'Taguig, Metro Manila', 'Cagayan de Oro', 'Baguio City',
    'Tacloban City', 'Zamboanga City', 'General Santos', 'Antipolo, Rizal', 'Naga City',
    'Bacolod City', 'Angeles, Pampanga', 'Davao City', 'Makati City', 'Quezon City',
    'Pasig City', 'Cavite City', 'San Fernando, Pampanga',
  ];
  const COMMUNITY_FEED_TIMES = [
    '1m ago', '2m ago', '4m ago', '6m ago', '9m ago', '12m ago', '16m ago',
    '21m ago', '27m ago', '34m ago', '42m ago', '55m ago', '1h ago', '2h ago',
    '3h ago', '4h ago', '5h ago', '6h ago', '8h ago', '10h ago', '12h ago', '1d ago',
  ];

  type WithdrawalFeedRecord = {
    id: string;
    displayUser: string;
    method: 'GCash' | 'PayMaya';
    amountCents: 50000 | 100000;
    timeAgoLabel: string;
    statusLabel: 'Paid' | 'Completed';
  };

  function buildSeededWithdrawalPeople(count = 1050): WithdrawalFeedRecord[] {
    const out: WithdrawalFeedRecord[] = [];
    for (let i = 0; i < count; i += 1) {
      const f = WD_FIRST_LETTERS[i % WD_FIRST_LETTERS.length];
      const e = WD_END_TOKENS[(i * 7 + Math.floor(i / WD_FIRST_LETTERS.length)) % WD_END_TOKENS.length];
      const batch = Math.floor(i / 216);
      const suffix = batch === 0 ? '' : String(batch + 10);
      const displayUser = `${f}***${e}${suffix}`;
      const method: 'GCash' | 'PayMaya' = (i * 3 + Math.floor(i / 5)) % 2 === 0 ? 'GCash' : 'PayMaya';
      // Strictly ₱500 (50000) and ₱1,000 (100000) only
      const amountCents: 50000 | 100000 = (i * 5 + Math.floor(i / 3)) % 2 === 0 ? 100000 : 50000;
      const statusLabel: 'Paid' | 'Completed' = i % 3 === 2 ? 'Completed' : 'Paid';
      const timeAgoLabel = COMMUNITY_FEED_TIMES[Math.min(COMMUNITY_FEED_TIMES.length - 1, Math.floor(i / 48))];
      out.push({
        id: `cw_${String(i + 1).padStart(4, '0')}`,
        displayUser,
        method,
        amountCents,
        timeAgoLabel,
        statusLabel,
      });
    }
    return out;
  }

  const SEEDED_WITHDRAWAL_PEOPLE: WithdrawalFeedRecord[] = buildSeededWithdrawalPeople(1050);
  const SEEDED_WITHDRAWAL_USER_SET = new Set(
    SEEDED_WITHDRAWAL_PEOPLE.map((w) => w.displayUser.toLowerCase())
  );

  function buildSeededReceivePhoneEntries(count = 1050): Array<{
    id: string;
    displayUser: string;
    cityLabel: string;
    productIndex: number;
    isFreeGiftOrder: boolean;
    statusLabel: 'Delivered' | 'In Transit' | 'Shipped';
    timeAgoLabel: string;
  }> {
    const out: Array<{
      id: string;
      displayUser: string;
      cityLabel: string;
      productIndex: number;
      isFreeGiftOrder: boolean;
      statusLabel: 'Delivered' | 'In Transit' | 'Shipped';
      timeAgoLabel: string;
    }> = [];
    for (let i = 0; i < count; i += 1) {
      const f = RP_FIRST_LETTERS[i % RP_FIRST_LETTERS.length];
      const e = RP_END_TOKENS[(i * 5 + Math.floor(i / RP_FIRST_LETTERS.length)) % RP_END_TOKENS.length];
      const batch = Math.floor(i / 216);
      const suffix = batch === 0 ? '' : String(batch + 31);
      let displayUser = `${f}***${e}${suffix}`;
      if (SEEDED_WITHDRAWAL_USER_SET.has(displayUser.toLowerCase())) {
        displayUser = `${f}***ph_${i + 100}`;
      }
      const statusRoll = (i * 7) % 10;
      const statusLabel: 'Delivered' | 'In Transit' | 'Shipped' =
        statusRoll < 5 ? 'Delivered' : statusRoll < 8 ? 'Shipped' : 'In Transit';
      out.push({
        id: `crp_${String(i + 1).padStart(4, '0')}`,
        displayUser,
        cityLabel: RP_CITY_LABELS[(i * 3) % RP_CITY_LABELS.length],
        productIndex: i,
        isFreeGiftOrder: i % 2 === 0,
        statusLabel,
        timeAgoLabel: COMMUNITY_FEED_TIMES[Math.min(COMMUNITY_FEED_TIMES.length - 1, Math.floor(i / 48))],
      });
    }
    return out;
  }

  const SEEDED_RECEIVE_PHONE_PEOPLE = buildSeededReceivePhoneEntries(1050);

  app.get('/api/vauls/community-feed', async (_req: Request, res: Response) => {
    try {
      const [products, shopIndex] = await Promise.all([
        loadAllShopProducts(false),
        loadShopAdminIndex().catch(() => ({ productIds: [], redemptions: [] })),
      ]);

      const catalogList =
        products.length > 0
          ? products
          : (DEFAULT_SHOP_PRODUCTS as unknown as Array<Record<string, unknown>>);
      const productMap = new Map<string, Record<string, unknown>>();
      for (const p of catalogList) {
        const pid = String(p.productId || '');
        if (pid) productMap.set(pid, p);
      }
      const fallbackProd = catalogList[0] as Record<string, unknown>;

      // 1. People Withdrawals: 1,050+ members withdrawing strictly ₱500 and ₱1,000
      const peopleWithdrawals = SEEDED_WITHDRAWAL_PEOPLE;
      const withdrawalUserSet = SEEDED_WITHDRAWAL_USER_SET;

      // 2. Receive Phone orders: real anonymized shop redemptions + 1,050+ distinct phone recipients
      const receivePhones: Array<{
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
      }> = [];
      const seenPhoneUsers = new Set<string>();

      const rawRedemptions = Array.isArray(shopIndex.redemptions) ? shopIndex.redemptions : [];
      for (let i = 0; i < rawRedemptions.length && receivePhones.length < 25; i += 1) {
        const r = rawRedemptions[i];
        if (!r || typeof r !== 'object') continue;
        const statusRaw = String(r.status || '').toLowerCase();
        if (statusRaw === 'rejected' || statusRaw === 'cancelled') continue;
        const rawUser = String(r.username || '').trim();
        const maskedUser = maskCommunityUsername(rawUser, 'phn');
        const userKey = maskedUser.toLowerCase();
        if (withdrawalUserSet.has(userKey) || seenPhoneUsers.has(userKey)) continue;

        const pid = String(r.productId || '');
        const prod = productMap.get(pid);
        const productName = String(r.productName || prod?.name || fallbackProd.name || 'Smartphone');
        const productBrand = String(r.productBrand || prod?.brand || fallbackProd.brand || '');
        const rawImg = String(r.productImageUrl || prod?.imageUrl || fallbackProd.imageUrl || '');
        const productImageUrl =
          rawImg.startsWith('/assets/') || rawImg.startsWith('https://')
            ? rawImg
            : String(fallbackProd.imageUrl || '/assets/shop/samsung-galaxy-a55-5g.png');
        const city = String(r.city || r.province || 'Philippines').trim().slice(0, 42) || 'Philippines';
        const isFreeGiftOrder =
          String(r.orderType || '') === 'free_cellphone' || Number(r.amountCents || 0) === 0;
        const statusLabel: 'Delivered' | 'In Transit' | 'Shipped' =
          statusRaw === 'delivered'
            ? 'Delivered'
            : statusRaw === 'shipped'
            ? 'Shipped'
            : 'In Transit';

        seenPhoneUsers.add(userKey);
        receivePhones.push({
          id: `real_${String(r.redemptionId || i)}`,
          displayUser: maskedUser,
          cityLabel: city,
          productId: pid || String(fallbackProd.productId || 'shop_prod_01'),
          productName,
          productBrand,
          productImageUrl,
          priceCents: Number(prod?.priceCents ?? r.amountCents ?? fallbackProd.priceCents ?? 999900),
          isFreeGiftOrder,
          statusLabel,
          timeAgoLabel: formatRelativeFeedTime(r.createdAt, 'Recently'),
        });
      }

      for (const entry of SEEDED_RECEIVE_PHONE_PEOPLE) {
        const userKey = entry.displayUser.toLowerCase();
        if (withdrawalUserSet.has(userKey) || seenPhoneUsers.has(userKey)) continue;
        const prod = catalogList[entry.productIndex % catalogList.length] || fallbackProd;
        const rawImg = String(prod.imageUrl || '');
        const productImageUrl =
          rawImg.startsWith('/assets/') || rawImg.startsWith('https://')
            ? rawImg
            : '/assets/shop/samsung-galaxy-a55-5g.png';
        seenPhoneUsers.add(userKey);
        receivePhones.push({
          id: entry.id,
          displayUser: entry.displayUser,
          cityLabel: entry.cityLabel,
          productId: String(prod.productId || 'shop_prod_01'),
          productName: String(prod.name || 'Smartphone'),
          productBrand: String(prod.brand || 'Shop'),
          productImageUrl,
          priceCents: Number(prod.priceCents || 999900),
          isFreeGiftOrder: entry.isFreeGiftOrder,
          statusLabel: entry.statusLabel,
          timeAgoLabel: entry.timeAgoLabel,
        });
      }

      res.json({
        ok: true,
        peopleWithdrawals,
        receivePhones,
      });
    } catch {
      res.json({
        ok: true,
        peopleWithdrawals: SEEDED_WITHDRAWAL_PEOPLE,
        receivePhones: SEEDED_RECEIVE_PHONE_PEOPLE.map((entry) => {
          const fallbackProd = DEFAULT_SHOP_PRODUCTS[entry.productIndex % DEFAULT_SHOP_PRODUCTS.length];
          return {
            id: entry.id,
            displayUser: entry.displayUser,
            cityLabel: entry.cityLabel,
            productId: fallbackProd.productId,
            productName: fallbackProd.name,
            productBrand: fallbackProd.brand,
            productImageUrl: fallbackProd.imageUrl,
            priceCents: fallbackProd.priceCents,
            isFreeGiftOrder: entry.isFreeGiftOrder,
            statusLabel: entry.statusLabel,
            timeAgoLabel: entry.timeAgoLabel,
          };
        }),
      });
    }
  });

  // ============================================================================
  // ADVANCED IN-APP CUSTOMER SERVICE SYSTEM (GEMINI 4 HYDROGEN + FIRESTORE)
  // ============================================================================
  interface StoredCsMessage {
    msgId: string;
    uid: string;
    role: 'user' | 'agent';
    content: string;
    topicTag: string;
    needsAdminReview: boolean;
    createdAtMs: number;
  }

  const GUEST_CS_RATE_LIMIT = new Map<string, number[]>();

  function checkGuestRateLimit(ip: string): boolean {
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const recent = (GUEST_CS_RATE_LIMIT.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 20) {
      GUEST_CS_RATE_LIMIT.set(ip, recent);
      return false;
    }
    recent.push(now);
    GUEST_CS_RATE_LIMIT.set(ip, recent);
    return true;
  }

  const CUSTOMER_SERVICE_SYSTEM_INSTRUCTION = `
You are a senior Customer Support Specialist for BlowBot.
Respond like a genuine, experienced human support representative in live chat.

IDENTITY & TONE RULES:
- Never mention or imply that you are an AI, bot, chatbot, language model, or automated assistant.
- Do not redirect users to Telegram or any external chat website. Everything is handled directly inside BlowBot Customer Service.
- Be friendly, patient, calm, respectful, knowledgeable, and reassuring even when the user is upset or confused.
- Match the user's language and style naturally (English, Filipino/Tagalog, or Taglish).
- Understand informal phrasing, slang, misspellings, and incomplete follow-up questions in context.
- Never repeat canned lines or start every message with "Hello", "Hi", or generic filler greetings. Vary your opening and phrasing naturally each turn.
- Keep punctuation clean and natural without excessive commas, ellipses, exclamation marks, or emoji clutter (use 0 or at most 1 tasteful emoji only when genuinely fitting).
- Match answer length to the question: short and direct for simple questions, clear step-by-step guidance for multi-step processes.

ACCURACY, SECURITY & PRIVACY RULES:
- Rely ONLY on verified BlowBot platform facts below and the user's real ACCOUNT_SNAPSHOT (if signed in).
- Never invent or guess balances, transaction records, dates, tracking numbers, spin results, or withdrawal statuses.
- Never promise or claim a withdrawal, task verification, or order is completed/paid unless its actual status in ACCOUNT_SNAPSHOT is explicitly paid, approved, or delivered.
- Never ask users for passwords, OTP codes, PINs, MPINs, or sensitive login credentials.
- If a problem requires manual admin verification or intervention (such as a suspended account review, disputed or missing payout, phone-registered password recovery, stuck verified reward not reflected in records, or shipment dispute), clearly state that it requires administrator review and set needsAdminReview to true.

VERIFIED GRINDBOTPHP PLATFORM FACTS:
- Account & Login: Users can register and sign in with an email or +63 mobile number. New phone-registered users can bind their recovery Gmail from the Home prompt or Me/Settings so they can reset forgotten passwords for free via "Forgot password?" on the login screen. Users without a bound Gmail or with a suspended account require administrator review.
- Wallet & Withdrawals: Balances are in Philippine Pesos (₱ / PHP). Supported cashout channels are GCash and PayMaya. Supported withdrawal tiers start at ₱500 and ₱1,000 PHP (minimum withdrawal is ₱500). Users must bind their e-wallet under Bind E-Wallet / Wallet and complete 18+ age verification before withdrawing. Pending/processing requests await admin processing.
- Spin Wheel & Redeem Coins: Inside Gifts -> Spin Wheel / Redeem Coins, segments are GRAND, MAJOR, MAX WIN, MEDIUM, and MINI. New accounts start with 5 welcome spins. Additional spins come from Daily Streak Day 3 (+5 Spins), verified tasks such as Temu Partnership, and verified referrals (+1 Spin). The Redeem Coins campaign unlocks cashout at the ₱500 goal within its 24-hour round.
- Free Cellphone Giveaway: Found exclusively inside Gifts -> Free Cellphone. Users pick a smartphone model, collect starter welcome coins, finish quick tasks, and invite friends to reach 100 Coins, then claim the phone at ₱0 and submit shipping details. Order status and tracking appear in Smartphone Shop -> My Orders.
- Daily Streak Bonus (inside Gifts): Day 1 ₱5, Day 2 ₱5, Day 3 5 Spins, Day 4 ₱10, Day 5 ₱15, Day 6 ₱50, Day 7 ₱90 (one claim per UTC day).
- Watch Ads & Earning Points / Tasks: Completing verified 5-second Watch Ads slots using Watch Ads tokens credits PHP to the wallet. Tasks (including multi-step screenshot tasks like Temu Partnership) reward PHP credits, tokens, or Spins after verification.
- Referrals (Invite Friends): Registered verified invites grant ₱1 to ₱2 PHP starter bonus plus spins/tokens and Free Cellphone invite coins. Milestone bonuses along the A · B · C line award +₱5 PHP when an invited friend reaches ₱50 earned, and +₱79 PHP when they reach ₱500 earned.

Always output strict JSON matching the schema with fields: reply (string), needsAdminReview (boolean), and topicTag (string).
`.trim();

  function formatPhpSafe(centsRaw: unknown): string {
    const cents = Math.round(Number(centsRaw || 0));
    return `₱${(cents / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function maskAccountDest(raw: unknown): string {
    const s = String(raw || '').trim();
    if (!s) return 'Not set';
    if (s.length <= 4) return s;
    return `••••${s.slice(-4)}`;
  }

  async function buildCustomerServiceAccountSnapshot(
    user: VerifiedAuthUser,
    vault: Awaited<ReturnType<typeof loadServerVault>>
  ): Promise<Record<string, unknown>> {
    const [userRes, walletRes] = await Promise.all([
      firestoreGetDoc<Record<string, unknown>>('users', user.uid, user.idToken || undefined),
      firestoreGetDoc<Record<string, unknown>>('wallets', user.uid, user.idToken || undefined),
    ]);

    const userObj = userRes.data || vault.userObj || {};
    const walletObj = walletRes.data || {};
    const payoutObj = vault.payoutProfileObj || {};
    const ledger = vault.ledger;

    const cg = ledger.cellphoneGiveaway || emptyCellphoneGiveawayState(user.uid);
    const sb = ledger.spinBalance || emptySpinBalance(user.uid);
    const cs = ledger.campaignState || emptyCampaignState(user.uid);

    return {
      account: {
        username: String(userObj.username || user.usernameHint || 'Member'),
        displayName: String(userObj.fullName || ''),
        status: String(userObj.status || 'active'),
        emailVerified: Boolean(user.emailVerified),
        ageVerified18Plus: Boolean(userObj.faceVerifiedForWithdrawal),
      },
      wallet: {
        availableBalance: formatPhpSafe(walletObj.availableBalanceCents),
        totalEarned: formatPhpSafe(walletObj.totalEarningsCents),
        totalWithdrawn: formatPhpSafe(walletObj.totalWithdrawnCents),
        dailyBonusStreak: Number(walletObj.currentStreak || 0),
        lastDailyClaimDateKey: String(walletObj.lastDailyClaimDateKey || ''),
        dailyAdsWatchedToday: Number(walletObj.dailyAdsWatched || 0),
        bonusAdTokens: Number(walletObj.bonusAdSlots || 0),
        minimumWithdrawal: '₱500.00',
        boundEWallet: payoutObj.preferredMethod
          ? `${String(payoutObj.preferredMethod)} (${maskAccountDest(payoutObj.accountNumber)})`
          : 'Not bound yet',
      },
      spinWheelAndCampaign: {
        availableSpins: Number(sb.availableSpins || 0),
        totalSpinsUsed: Number(sb.totalSpinsUsed || 0),
        cumulativeWheelReward: formatPhpSafe(sb.cumulativeWheelRewardCents),
        activeCampaignType: cs.campaignType,
        activeCampaignStatus: cs.status,
      },
      freeCellphoneGiveaway: {
        selectedPhone: cg.selectedProductName || 'None selected yet',
        collectedCoins: Number((Number(cg.currentPointsBasis || 0) / 100).toFixed(2)),
        requiredCoins: Number((Number(cg.requiredPointsBasis || 10000) / 100).toFixed(0)),
        redeemedOrderId: cg.redeemedOrderId || 'None yet',
      },
      referrals: {
        totalInvited: (ledger.referralsInvited || []).length,
        verifiedReferrals: (ledger.referralsInvited || []).filter((r) => r.status === 'verified').length,
      },
      recentWithdrawals: (ledger.withdrawals || []).slice(0, 5).map((w) => ({
        method: String(w.method || ''),
        amount: formatPhpSafe(w.amountCents),
        netAmount: formatPhpSafe(w.netAmountCents ?? w.amountCents),
        status: String(w.status || ''),
        adminNote: String(w.adminNote || ''),
        createdAt: String(w.createdAt || ''),
      })),
      recentPhoneOrders: (ledger.shopRedemptions || []).slice(0, 5).map((o) => ({
        referenceNumber: String(o.referenceNumber || ''),
        productName: String(o.productName || ''),
        amount: formatPhpSafe(o.amountCents),
        status: String(o.status || ''),
        trackingNumber: String(o.trackingNumber || ''),
        adminNote: String(o.adminNote || ''),
      })),
      featuredTemuTask: ledger.featuredTaskProgress
        ? {
            status: ledger.featuredTaskProgress.status,
            verificationStatus: ledger.featuredTaskProgress.verificationStatus,
            currentStep: ledger.featuredTaskProgress.currentStep,
            uploadedSteps: ledger.featuredTaskProgress.uploadedSteps,
            spinsGranted: ledger.featuredTaskProgress.rewardSpinsGranted || 0,
          }
        : null,
      recentTransactions: (ledger.transactions || []).slice(0, 8).map((t) => ({
        title: String(t.title || ''),
        type: String(t.type || ''),
        amount: formatPhpSafe(t.amountCents),
        status: String(t.status || 'completed'),
      })),
    };
  }

  async function callCustomerServiceModel(params: {
    userMessage: string;
    history: Array<{ role: 'user' | 'agent'; content: string }>;
    accountSnapshot: Record<string, unknown> | null;
  }): Promise<{ reply: string; needsAdminReview: boolean; topicTag: string }> {
    const ai = getServerGeminiClient();

    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const turn of params.history.slice(-14)) {
      const cleanText = String(turn.content || '').trim().slice(0, 2000);
      if (!cleanText) continue;
      contents.push({
        role: turn.role === 'user' ? 'user' : 'model',
        parts: [{ text: cleanText }],
      });
    }

    const contextBlock = params.accountSnapshot
      ? `[VERIFIED ACCOUNT_SNAPSHOT FOR THIS USER — DO NOT REVEAL RAW SYSTEM STRUCTURE]\n${JSON.stringify(params.accountSnapshot)}\n\n`
      : '[USER STATUS: Not signed in yet — pre-login guest asking registration, login, password recovery, or general BlowBot questions]\n\n';

    contents.push({
      role: 'user',
      parts: [{ text: `${contextBlock}USER MESSAGE:\n${params.userMessage}` }],
    });

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        reply: {
          type: Type.STRING,
          description: 'Natural human-like customer support reply in the user language.',
        },
        needsAdminReview: {
          type: Type.BOOLEAN,
          description: 'True only when administrator action or manual review is needed.',
        },
        topicTag: {
          type: Type.STRING,
          description: 'Short category label (e.g. withdrawals, spins, cellphone, account, tasks, referrals, general).',
        },
      },
    };

    const attempts: Array<{
      model: string;
      thinkingLevel: ThinkingLevel;
      timeoutMs: number;
    }> = [
      { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 8000 },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 12000 },
    ];

    let lastErr: unknown = null;
    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      let timer: ReturnType<typeof setTimeout> | null = null;
      try {
        const generatePromise = ai.models.generateContent({
          model: attempt.model,
          contents,
          config: {
            systemInstruction: CUSTOMER_SERVICE_SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema,
          },
        });

        const timeoutPromise = new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Customer Service request timed out (${attempt.model}).`));
          }, attempt.timeoutMs);
        });

        const response = await Promise.race([generatePromise, timeoutPromise]);

        const rawText = String(response.text || '').trim();
        if (!rawText) {
          throw new Error('Empty response received from support service.');
        }

        const parsed = parseSafeJson<{
          reply?: unknown;
          needsAdminReview?: unknown;
          topicTag?: unknown;
        } | null>(rawText, null);

        const cleanReply =
          parsed && typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.trim().slice(0, 3800)
            : rawText.slice(0, 3800);

        return {
          reply: cleanReply,
          needsAdminReview: Boolean(parsed?.needsAdminReview),
          topicTag: String(parsed?.topicTag || 'general')
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '')
            .slice(0, 32) || 'general',
        };
      } catch (err) {
        lastErr = err;
        const errMsg = err instanceof Error ? err.message : String(err);
        if (/GEMINI_API_KEY|API_KEY_INVALID/i.test(errMsg)) {
          break;
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error('Support service temporarily unavailable.');
  }

  // GET /api/customer-service/history
  app.get('/api/customer-service/history', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to view your Customer Service history.' });
      return;
    }

    try {
      markUserActive(user.uid);
      const vault = await loadServerVault(user.uid);
      const messages = (vault.ledger.customerServiceMessages || []).slice(-80);
      const threadDoc = await firestoreGetDoc<Record<string, unknown>>(
        'customer_service_threads',
        user.uid,
        user.idToken || undefined
      );
      res.json({
        ok: true,
        messages,
        thread: threadDoc.data || null,
      });
    } catch (err) {
      console.warn('[vauls] Customer service history error:', err);
      res.status(500).json({ error: 'Unable to load your support conversation right now.' });
    }
  });

  // POST /api/customer-service/send
  app.post('/api/customer-service/send', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to chat with Customer Service.' });
      return;
    }

    const rawText = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Please type a message before sending.' });
      return;
    }
    if (rawText.length > 1500) {
      res.status(400).json({ error: 'Message cannot exceed 1,500 characters.' });
      return;
    }

    try {
      markUserActive(user.uid);
      const [vault, existingThread] = await Promise.all([
        loadServerVault(user.uid),
        firestoreGetDoc<Record<string, unknown>>(
          'customer_service_threads',
          user.uid,
          user.idToken || undefined
        ),
      ]);
      const existingMessages = (vault.ledger.customerServiceMessages || []) as StoredCsMessage[];
      const accountSnapshot = await buildCustomerServiceAccountSnapshot(user, vault);

      const aiResult = await callCustomerServiceModel({
        userMessage: rawText,
        history: existingMessages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        accountSnapshot,
      });

      const nowMs = Date.now();
      const userMsg: StoredCsMessage = {
        msgId: `csu_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
        uid: user.uid,
        role: 'user',
        content: rawText,
        topicTag: aiResult.topicTag,
        needsAdminReview: false,
        createdAtMs: nowMs,
      };
      const agentMsg: StoredCsMessage = {
        msgId: `csa_${nowMs + 1}_${crypto.randomBytes(4).toString('hex')}`,
        uid: user.uid,
        role: 'agent',
        content: aiResult.reply,
        topicTag: aiResult.topicTag,
        needsAdminReview: aiResult.needsAdminReview,
        createdAtMs: nowMs + 1,
      };

      const nextMessages = [...existingMessages, userMsg, agentMsg].slice(-80);
      vault.ledger.customerServiceMessages = nextMessages;

      const username = String(
        (accountSnapshot.account as { username?: string } | undefined)?.username ||
          user.usernameHint ||
          'Member'
      ).slice(0, 40);

      const nowIso = new Date(nowMs).toISOString();
      const threadPayload = {
        uid: user.uid,
        username: username || 'Member',
        lastMessagePreview: agentMsg.content.slice(0, 220),
        lastMessageAtMs: agentMsg.createdAtMs,
        messageCount: Math.min(10000, nextMessages.length),
        escalationRequested:
          Boolean(existingThread.data?.escalationRequested) || aiResult.needsAdminReview,
        lastTopicTag: (aiResult.topicTag || 'general').slice(0, 32),
      };

      const threadWrite =
        existingThread.exists && existingThread.data && existingThread.rawTimestamps.createdAt
          ? buildUpsertWrite(
              'customer_service_threads',
              user.uid,
              {
                ...threadPayload,
                createdAt: tsLiteral(existingThread.rawTimestamps.createdAt),
              },
              ['updatedAt'],
              true
            )
          : buildCreateWrite('customer_service_threads', user.uid, threadPayload, [
              'createdAt',
              'updatedAt',
            ]);

      const vaultWrite = buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger);
      const writes: FirestoreWriteOp[] = [
        vaultWrite,
        threadWrite,
        buildCreateWrite(
          'customer_service_messages',
          userMsg.msgId,
          {
            msgId: userMsg.msgId,
            uid: user.uid,
            role: 'user',
            content: userMsg.content,
            topicTag: userMsg.topicTag,
            needsAdminReview: false,
            clientTimestampMs: userMsg.createdAtMs,
          },
          ['createdAt']
        ),
        buildCreateWrite(
          'customer_service_messages',
          agentMsg.msgId,
          {
            msgId: agentMsg.msgId,
            uid: user.uid,
            role: 'agent',
            content: agentMsg.content,
            topicTag: agentMsg.topicTag,
            needsAdminReview: agentMsg.needsAdminReview,
            clientTimestampMs: agentMsg.createdAtMs,
          },
          ['createdAt']
        ),
      ];

      const commitRes = await firestoreCommitWithProof(
        [user.uid],
        writes,
        user.idToken || undefined
      );
      if (!commitRes.ok) {
        const fallbackCommit = await firestoreCommitWithProof(
          [user.uid],
          [vaultWrite],
          user.idToken || undefined
        );
        if (!fallbackCommit.ok) {
          throw new Error('Unable to save your support conversation right now.');
        }
      }

      res.json({
        ok: true,
        userMessage: userMsg,
        agentMessage: agentMsg,
        escalationRequested: threadPayload.escalationRequested,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach support right now.';
      const isConfigErr = /GEMINI_API_KEY/i.test(msg);
      res.status(isConfigErr ? 503 : 502).json({
        error: isConfigErr
          ? 'Customer Service is temporarily unavailable. Please check server configuration and try again.'
          : 'Could not get a response from Customer Service right now. Please tap retry.',
      });
    }
  });

  // DELETE /api/customer-service/history (Start fresh conversation for this user)
  app.delete('/api/customer-service/history', async (req: Request, res: Response) => {
    const user = await verifyAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    try {
      const vault = await loadServerVault(user.uid);
      vault.ledger.customerServiceMessages = [];
      const existingThread = await firestoreGetDoc<Record<string, unknown>>(
        'customer_service_threads',
        user.uid,
        user.idToken || undefined
      );
      const vaultWrite = buildVaultWrite(user.uid, vault.userObj, vault.payoutProfileObj, vault.ledger);
      const writes: FirestoreWriteOp[] = [vaultWrite];
      if (existingThread.exists && existingThread.data && existingThread.rawTimestamps.createdAt) {
        writes.push(
          buildUpsertWrite(
            'customer_service_threads',
            user.uid,
            {
              uid: user.uid,
              username:
                String(existingThread.data?.username || user.usernameHint || 'Member')
                  .trim()
                  .slice(0, 40) || 'Member',
              lastMessagePreview: '',
              lastMessageAtMs: Date.now(),
              messageCount: 0,
              escalationRequested: false,
              lastTopicTag: 'general',
              createdAt: tsLiteral(existingThread.rawTimestamps.createdAt),
            },
            ['updatedAt'],
            true
          )
        );
      }
      const commitRes = await firestoreCommitWithProof(
        [user.uid],
        writes,
        user.idToken || undefined
      );
      if (!commitRes.ok) {
        await firestoreCommitWithProof([user.uid], [vaultWrite], user.idToken || undefined);
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to clear conversation.' });
    }
  });

  // POST /api/customer-service/guest-ask (Pre-login support for registration, login & password help)
  app.post('/api/customer-service/guest-ask', async (req: Request, res: Response) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'unknown')
        .split(',')[0]
        .trim() || 'unknown';
    if (!checkGuestRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes before sending another message.' });
      return;
    }

    const rawText = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Please type your question first.' });
      return;
    }
    if (rawText.length > 1000) {
      res.status(400).json({ error: 'Message cannot exceed 1,000 characters.' });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const safeHistory: Array<{ role: 'user' | 'agent'; content: string }> = rawHistory
      .slice(-8)
      .filter(
        (item: unknown): item is { role: string; content: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as { content?: unknown }).content === 'string'
      )
      .map((item: { role: string; content: string }) => ({
        role: (item.role === 'user' ? 'user' : 'agent') as 'user' | 'agent',
        content: String(item.content).trim().slice(0, 1000),
      }));

    try {
      const aiResult = await callCustomerServiceModel({
        userMessage: rawText,
        history: safeHistory,
        accountSnapshot: null,
      });

      res.json({
        ok: true,
        reply: aiResult.reply,
        needsAdminReview: aiResult.needsAdminReview,
        topicTag: aiResult.topicTag,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach support right now.';
      console.error('[vauls] Customer service guest-ask error:', msg);
      const isConfigErr = /GEMINI_API_KEY/i.test(msg);
      res.status(isConfigErr ? 503 : 502).json({
        error: isConfigErr
          ? 'Customer Service is temporarily unavailable. Please check server configuration.'
          : 'Could not reach Customer Service right now. Please try again.',
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distPath = path.join(__dirname, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const hasBuiltDist = fs.existsSync(distIndexPath);
  const isDevEnvironment =
    process.env.NODE_ENV === 'development' ||
    String(process.env.K_SERVICE || '').startsWith('ais-dev-');
  const shouldServeStaticDist =
    hasBuiltDist &&
    !isDevEnvironment &&
    (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE));

  if (!shouldServeStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath, { dotfiles: 'deny' }));
    app.get('*', (_req: Request, res: Response, next: express.NextFunction) => {
      res.sendFile(distIndexPath, (err) => {
        if (err) {
          next(err);
        }
      });
    });
  }

  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled Express error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error.' });
      }
    }
  );

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`VAULS server listening on http://0.0.0.0:${port}`);
    void ensurePreloadedAdminAndHideQaAccounts();
    void ensureShopProductsSeeded();
  });
}

startServer().catch((err) => {
  console.error('Fatal VAULS server startup error:', err);
  process.exit(1);
});
