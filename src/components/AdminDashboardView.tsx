import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShoppingCart,
  Sparkles,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { db, handleFirestoreError } from '../lib/firebase';
import {
  formatDateTime,
  formatUsd,
  normalizeTelegramChannelUrl,
  parseUserFriendlyError,
  timestampToMillis,
} from '../lib/format';
import {
  adminCreateOrUpdateTask,
  adminReviewTaskSubmission,
  adminReviewTemuSubmission,
  adminSaveSettings,
  adminSaveWithdrawalSettings,
  adminSeedDefaultTasks,
  adminSetUserStatus,
  adminUpdateWithdrawalStatus,
  fetchAdminTemuQueue,
  fetchAndSyncAdminPostbackConfig,
  fetchWithdrawalPayoutDetails,
  verifyServerAdminAccess,
} from '../services/vaulsService';
import {
  AppView,
  OperationType,
  type ReferralRecordDoc,
  type TaskCategory,
  type TaskDoc,
  type TaskSubmissionDoc,
  type TemuAdminSubmissionDoc,
  type TransactionDoc,
  type UserDoc,
  type WalletDoc,
  type WithdrawalPayoutDetailsDoc,
  type WithdrawalRequestDoc,
} from '../types/vauls';
import { PaymentBrandLogo } from './PaymentBrandLogos';

type AdminTab =
  | 'overview'
  | 'users'
  | 'tasks'
  | 'submissions'
  | 'withdrawals'
  | 'ledger'
  | 'settings';

export function AdminDashboardView() {
  const { firebaseUser, isAdmin, settings, withdrawalSettings, setActiveView, pushToast } =
    useVauls();
  const [serverChecked, setServerChecked] = useState(false);
  const [serverAllowed, setServerAllowed] = useState(false);
  const [tab, setTab] = useState<AdminTab>('overview');

  const [allUsers, setAllUsers] = useState<UserDoc[]>([]);
  const [allWallets, setAllWallets] = useState<WalletDoc[]>([]);
  const [allTasks, setAllTasks] = useState<TaskDoc[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<TaskSubmissionDoc[]>([]);
  const [allWithdrawals, setAllWithdrawals] = useState<WithdrawalRequestDoc[]>([]);
  const [allReferrals, setAllReferrals] = useState<ReferralRecordDoc[]>([]);
  const [allTransactions, setAllTransactions] = useState<TransactionDoc[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [rejectionNotes, setRejectionNotes] = useState<Record<string, string>>({});
  const [temuQueue, setTemuQueue] = useState<TemuAdminSubmissionDoc[]>([]);
  const [loadingTemuQueue, setLoadingTemuQueue] = useState(false);
  const [temuReviewNotes, setTemuReviewNotes] = useState<Record<string, string>>({});
  const [temuReviewingId, setTemuReviewingId] = useState<string | null>(null);
  const [zoomedTemuScreenshot, setZoomedTemuScreenshot] = useState<string | null>(null);
  const [withdrawalNotes, setWithdrawalNotes] = useState<Record<string, string>>({});
  const [inspectedPayoutDetails, setInspectedPayoutDetails] = useState<
    Record<string, WithdrawalPayoutDetailsDoc | null>
  >({});
  const [loadingPayoutId, setLoadingPayoutId] = useState<string | null>(null);

  // Task editor form
  const [editingTaskId, setEditingTaskId] = useState<string | undefined>(undefined);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskInstructions, setTaskInstructions] = useState('');
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('telegram');
  const [taskUrl, setTaskUrl] = useState('https://');
  const [taskRewardUsd, setTaskRewardUsd] = useState('0.50');
  const [taskActive, setTaskActive] = useState(true);
  const [savingTask, setSavingTask] = useState(false);

  // Settings form
  const [cfgForm, setCfgForm] = useState(settings);
  const [wdCfgForm, setWdCfgForm] = useState(withdrawalSettings);
  const [savingCfg, setSavingCfg] = useState(false);
  const [postbackConfig, setPostbackConfig] = useState<{
    postbackUrlTemplate: string;
    adUrls: string[];
  } | null>(null);

  useEffect(() => {
    setCfgForm(settings);
  }, [settings]);

  useEffect(() => {
    setWdCfgForm(withdrawalSettings);
  }, [withdrawalSettings]);

  // Mandatory Server-Side Role Verification
  useEffect(() => {
    let cancelled = false;
    void verifyServerAdminAccess().then((ok) => {
      if (!cancelled) {
        setServerAllowed(ok);
        setServerChecked(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid]);

  const loadTemuQueue = async () => {
    setLoadingTemuQueue(true);
    try {
      const list = await fetchAdminTemuQueue();
      setTemuQueue(list);
    } catch {
      // Non-blocking
    } finally {
      setLoadingTemuQueue(false);
    }
  };

  // Subscribe to platform-wide collections once server-verified
  useEffect(() => {
    if (!serverChecked || !serverAllowed || !isAdmin) return;

    void fetchAndSyncAdminPostbackConfig().then((cfg) => {
      if (cfg) setPostbackConfig(cfg);
    });
    void loadTemuQueue();

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), limit(200)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as UserDoc);
          list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
          setAllUsers(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'wallets'), limit(200)),
        (snap) => setAllWallets(snap.docs.map((d) => d.data() as WalletDoc)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'wallets')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tasks'), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data() as TaskDoc;
            return {
              ...data,
              targetUrl: normalizeTelegramChannelUrl(data.targetUrl),
            };
          });
          list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
          setAllTasks(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'task_submissions'), limit(150)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as TaskSubmissionDoc);
          list.sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
          setAllSubmissions(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'task_submissions')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'withdrawal_requests'), limit(150)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as WithdrawalRequestDoc);
          list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
          setAllWithdrawals(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawal_requests')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'referral_records'), limit(150)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ReferralRecordDoc);
          list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
          setAllReferrals(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'referral_records')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'transactions'), limit(200)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as TransactionDoc);
          list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
          setAllTransactions(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
      )
    );

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [serverChecked, serverAllowed, isAdmin]);

  const walletByUid = useMemo(() => {
    const map = new Map<string, WalletDoc>();
    for (const w of allWallets) map.set(w.uid, w);
    return map;
  }, [allWallets]);

  const metrics = useMemo(() => {
    const totalRegistered = allUsers.length;
    const activeUsers = allUsers.filter((u) => u.status === 'active').length;
    const totalRewardsCents = allWallets.reduce((sum, w) => sum + w.totalEarningsCents, 0);
    const totalPaidWithdrawalsCents = allWallets.reduce((sum, w) => sum + w.totalWithdrawnCents, 0);
    const pendingSubmissions =
      allSubmissions.filter((s) => s.status === 'pending').length +
      temuQueue.filter((t) => t.status === 'pending_review').length;
    const pendingWithdrawals = allWithdrawals.filter(
      (w) => w.status === 'pending' || w.status === 'processing'
    ).length;
    return {
      totalRegistered,
      activeUsers,
      totalRewardsCents,
      totalPaidWithdrawalsCents,
      pendingSubmissions,
      pendingWithdrawals,
    };
  }, [allUsers, allWallets, allSubmissions, temuQueue, allWithdrawals]);

  if (!serverChecked) {
    return (
      <div className="py-20 text-center text-sm text-sky-200/75">
        Verifying administrator privileges with BlowBot server...
      </div>
    );
  }

  if (!serverAllowed || !isAdmin) {
    return (
      <div className="max-w-md mx-auto vauls-card rounded-3xl p-8 text-center space-y-4">
        <Shield className="w-10 h-10 text-rose-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Access Denied</h2>
        <p className="text-xs text-sky-200/75">
          Server-side role verification rejected access. Administrator privileges are strictly restricted.
        </p>
        <button
          type="button"
          onClick={() => setActiveView(AppView.HOME)}
          className="vauls-btn-primary px-6 py-2.5 rounded-xl text-xs font-bold text-white"
        >
          Return to Home
        </button>
      </div>
    );
  }

  const handleSaveTaskForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingTask(true);
    try {
      await adminCreateOrUpdateTask({
        taskId: editingTaskId,
        title: taskTitle,
        description: taskDesc,
        instructions: taskInstructions,
        category: taskCategory,
        targetUrl: taskUrl,
        rewardCents: Math.round(Number(taskRewardUsd) * 100),
        isActive: taskActive,
        adminUid: firebaseUser.uid,
      });
      setEditingTaskId(undefined);
      setTaskTitle('');
      setTaskDesc('');
      setTaskInstructions('');
      setTaskUrl('https://');
      setTaskRewardUsd('0.50');
      pushToast('success', 'Task Saved', 'Task catalog updated immediately.');
    } catch (err) {
      pushToast('error', 'Task Save Error', parseUserFriendlyError(err));
    } finally {
      setSavingTask(false);
    }
  };

  const handleSaveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingCfg(true);
    try {
      await Promise.all([
        adminSaveSettings(firebaseUser.uid, cfgForm),
        adminSaveWithdrawalSettings(firebaseUser.uid, {
          processingFeeCents: wdCfgForm.processingFeeCents,
          estimatedProcessingTime: wdCfgForm.estimatedProcessingTime,
          gcashEnabled: wdCfgForm.gcashEnabled !== false,
          paymayaEnabled: wdCfgForm.paymayaEnabled !== false,
          paypalEnabled: false,
          wiseEnabled: false,
          payoneerEnabled: false,
          bankTransferEnabled: false,
        }),
      ]);
      pushToast(
        'success',
        'Platform & Withdrawal Settings Saved',
        'Synchronized across all BlowBot clients.'
      );
    } catch (err) {
      pushToast('error', 'Settings Error', parseUserFriendlyError(err));
    } finally {
      setSavingCfg(false);
    }
  };

  const handleToggleInspectPayoutDetails = async (withdrawalId: string) => {
    if (withdrawalId in inspectedPayoutDetails) {
      setInspectedPayoutDetails((prev) => {
        const next = { ...prev };
        delete next[withdrawalId];
        return next;
      });
      return;
    }
    setLoadingPayoutId(withdrawalId);
    try {
      const details = await fetchWithdrawalPayoutDetails(withdrawalId);
      setInspectedPayoutDetails((prev) => ({ ...prev, [withdrawalId]: details }));
    } catch (err) {
      pushToast('error', 'Could not load payout details', parseUserFriendlyError(err));
    } finally {
      setLoadingPayoutId(null);
    }
  };

  const handleReviewTemuItem = async (
    item: TemuAdminSubmissionDoc,
    action: 'approve' | 'reject'
  ) => {
    if (temuReviewingId) return;
    setTemuReviewingId(item.submissionId);
    try {
      const res = await adminReviewTemuSubmission({
        submissionId: item.submissionId,
        action,
        reviewNote: temuReviewNotes[item.submissionId] || '',
      });
      setTemuQueue(res.submissions);
      pushToast(
        action === 'approve' ? 'success' : 'info',
        action === 'approve' ? 'Temu Task Approved (+5 Free Spins)' : 'Temu Submission Rejected',
        action === 'approve'
          ? `Credited +5 Free Spins to @${item.username}.`
          : `Returned submission to @${item.username} for re-submission.`
      );
    } catch (err) {
      pushToast('error', 'Temu Review Failed', parseUserFriendlyError(err));
    } finally {
      setTemuReviewingId(null);
    }
  };

  const filteredUsers = allUsers.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q)
    );
  });

  const suspiciousReferrals = allReferrals.filter((r) => r.status === 'flagged');
  const rejectedSubmissions = allSubmissions.filter((s) => s.status === 'rejected');

  return (
    <div className="space-y-6">
      {/* Admin Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-400/20 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveView(AppView.HOME)}
            className="min-h-[42px] px-3.5 rounded-xl vauls-card text-xs font-semibold text-sky-200 hover:text-white inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>User App</span>
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-300" />
              <span>BlowBot Admin Console</span>
            </h1>
            <p className="text-xs text-sky-200/75">
              Server-verified administrator controls · Real-time ledger supervision
            </p>
          </div>
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: 'overview', label: 'Overview & Fraud', Icon: Shield },
            { key: 'users', label: `Users (${allUsers.length})`, Icon: Users },
            { key: 'tasks', label: `Tasks (${allTasks.length})`, Icon: Plus },
            {
              key: 'submissions',
              label: `Proofs (${metrics.pendingSubmissions} Pending)`,
              Icon: ClipboardCheck,
            },
            {
              key: 'withdrawals',
              label: `Withdrawals (${metrics.pendingWithdrawals} Open)`,
              Icon: Wallet,
            },
            { key: 'ledger', label: 'Referrals & Logs', Icon: FileSpreadsheet },
            { key: 'settings', label: 'Settings & Ads', Icon: SettingsIcon },
          ] as const
        ).map((item) => {
          const Icon = item.Icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === item.key
                  ? 'vauls-btn-primary text-white'
                  : 'vauls-card text-sky-200/80 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & SUSPICIOUS ACTIVITY */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="vauls-card rounded-2xl p-5">
              <p className="text-xs text-sky-200/75">Registered Users</p>
              <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-white mt-1">
                {metrics.totalRegistered}
              </p>
              <p className="text-xs text-emerald-300 mt-1">{metrics.activeUsers} active accounts</p>
            </div>
            <div className="vauls-card rounded-2xl p-5">
              <p className="text-xs text-sky-200/75">Total Rewards Issued</p>
              <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-amber-300 mt-1">
                {formatUsd(metrics.totalRewardsCents)}
              </p>
              <p className="text-xs text-sky-200/65 mt-1">Across tasks, spins, streaks & invites</p>
            </div>
            <div className="vauls-card rounded-2xl p-5">
              <p className="text-xs text-sky-200/75">Total Paid Withdrawals</p>
              <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-emerald-300 mt-1">
                {formatUsd(metrics.totalPaidWithdrawalsCents)}
              </p>
              <p className="text-xs text-sky-200/65 mt-1">
                {metrics.pendingWithdrawals} awaiting review
              </p>
            </div>
            <div className="vauls-card rounded-2xl p-5">
              <p className="text-xs text-sky-200/75">Pending Task Proofs</p>
              <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-white mt-1">
                {metrics.pendingSubmissions}
              </p>
              <button
                type="button"
                onClick={() => setTab('submissions')}
                className="text-xs font-semibold text-sky-300 hover:text-white underline mt-1"
              >
                Open Review Queue
              </button>
            </div>
          </div>

          <div className="vauls-card rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-300" />
              <h2 className="font-display text-lg font-bold text-white">
                Suspicious Activity &amp; Anti-Fraud Monitor
              </h2>
            </div>

            {suspiciousReferrals.length === 0 && rejectedSubmissions.length === 0 ? (
              <p className="text-xs text-sky-200/75 py-4">
                No suspicious velocity signups or flagged task submissions detected.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {suspiciousReferrals.map((r) => (
                  <div
                    key={r.referredUid}
                    className="rounded-xl bg-amber-950/40 border border-amber-400/35 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-amber-200">
                        Flagged Multi-Signup Velocity: @{r.referredUsername}
                      </p>
                      <p className="text-sky-200/75">
                        Invited via code {r.inviterCode} · Wallet reward held pending review
                      </p>
                    </div>
                    <span className="font-mono-num text-amber-300">Flagged</span>
                  </div>
                ))}
                {rejectedSubmissions.slice(0, 8).map((s) => (
                  <div
                    key={s.submissionId}
                    className="rounded-xl bg-rose-950/35 border border-rose-500/30 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-rose-200">
                        Rejected Task Submission: @{s.username} — {s.taskTitle}
                      </p>
                      <p className="text-sky-200/75">Reason: {s.rejectionReason}</p>
                    </div>
                    <span className="text-rose-300 font-semibold">Rejected</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MANAGE USERS (SUSPEND / REACTIVATE) */}
      {tab === 'users' && (
        <div className="vauls-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-white">Manage Registered Users</h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-sky-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search username, email, name..."
                className="w-full min-h-[42px] pl-9 pr-4 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sky-400/20 text-sky-200/85">
                  <th className="py-3 pr-4">User</th>
                  <th className="py-3 px-4">Referral Code</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4 text-right">Total Earned</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/15">
                {filteredUsers.map((u) => {
                  const w = walletByUid.get(u.uid);
                  const isMe = u.uid === firebaseUser?.uid;
                  return (
                    <tr key={u.uid}>
                      <td className="py-3.5 pr-4">
                        <p className="font-bold text-white">
                          {u.fullName} (@{u.username})
                        </p>
                        <p className="text-sky-200/65">{u.email}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-sky-200">{u.referralCode}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-bold text-white">
                        {formatUsd(w?.availableBalanceCents ?? 0)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-amber-300">
                        {formatUsd(w?.totalEarningsCents ?? 0)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={
                            u.status === 'active'
                              ? 'text-emerald-300 font-semibold'
                              : 'text-rose-300 font-semibold'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = u.status === 'active' ? 'suspended' : 'active';
                              void adminSetUserStatus(u.uid, next)
                                .then(() =>
                                  pushToast(
                                    'info',
                                    `User ${next === 'suspended' ? 'Suspended' : 'Reactivated'}`,
                                    `@${u.username} is now ${next}.`
                                  )
                                )
                                .catch((e) => pushToast('error', 'Error', parseUserFriendlyError(e)));
                            }}
                            className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                              u.status === 'active'
                                ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/35'
                                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35'
                            }`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CREATE & MANAGE TASKS */}
      {tab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveTaskForm}
            className="lg:col-span-5 vauls-card rounded-3xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                {editingTaskId ? 'Edit Task' : 'Create New Task'}
              </h2>
              {editingTaskId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTaskId(undefined);
                    setTaskTitle('');
                    setTaskDesc('');
                    setTaskInstructions('');
                  }}
                  className="text-xs text-sky-300 hover:text-white"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">Task Title</label>
              <input
                type="text"
                required
                maxLength={120}
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Follow our Telegram"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1">Category</label>
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#031347]/85 border border-sky-400/25 text-xs text-white"
                >
                  <option value="telegram">Telegram</option>
                  <option value="facebook">Facebook</option>
                  <option value="download">Download App</option>
                  <option value="video">Watch Video</option>
                  <option value="social">Social</option>
                  <option value="website">Website</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1">
                  Reward (PHP)
                </label>
                <input
                  type="number"
                  required
                  step="0.05"
                  min="0.05"
                  max="500"
                  value={taskRewardUsd}
                  onChange={(e) => setTaskRewardUsd(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs font-mono-num text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Short Description
              </label>
              <input
                type="text"
                required
                maxLength={400}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder="Join our Telegram channel and stay updated."
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Step-by-Step Instructions
              </label>
              <textarea
                rows={3}
                required
                maxLength={1500}
                value={taskInstructions}
                onChange={(e) => setTaskInstructions(e.target.value)}
                placeholder="1. Open link... 2. Complete action... 3. Upload screenshot..."
                className="w-full p-3 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Destination URL
              </label>
              <input
                type="url"
                maxLength={500}
                value={taskUrl}
                onChange={(e) => setTaskUrl(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-sky-100 cursor-pointer">
              <input
                type="checkbox"
                checked={taskActive}
                onChange={(e) => setTaskActive(e.target.checked)}
                className="accent-sky-500"
              />
              <span>Active and visible to users</span>
            </label>

            <button
              type="submit"
              disabled={savingTask}
              className="w-full min-h-[46px] vauls-btn-primary rounded-2xl text-xs font-bold text-white"
            >
              {savingTask ? 'Saving...' : editingTaskId ? 'Update Task' : 'Publish Task'}
            </button>
          </form>

          <div className="lg:col-span-7 vauls-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-white">Task Catalog</h2>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() =>
                    void adminSeedDefaultTasks(firebaseUser.uid).then(() =>
                      pushToast('success', 'Starter Tasks Seeded', 'Default BlowBot tasks restored.')
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-blue-900/55 border border-sky-400/30 text-xs font-semibold text-sky-100 hover:text-white"
                >
                  Seed 4 Default BlowBot Tasks
                </button>
              )}
            </div>

            <div className="divide-y divide-sky-400/15">
              {allTasks.map((t) => (
                <div key={t.taskId} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {t.title}{' '}
                      <span className="text-xs font-normal text-sky-300">
                        · {t.isActive ? 'Active' : 'Archived'}
                      </span>
                    </p>
                    <p className="text-xs text-sky-200/75 truncate">{t.description}</p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono-num text-sm font-bold text-amber-300">
                      {formatUsd(t.rewardCents)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTaskId(t.taskId);
                        setTaskTitle(t.title);
                        setTaskDesc(t.description);
                        setTaskInstructions(t.instructions);
                        setTaskCategory(t.category);
                        setTaskUrl(t.targetUrl);
                        setTaskRewardUsd((t.rewardCents / 100).toFixed(2));
                        setTaskActive(t.isActive);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-800/50 text-xs font-semibold text-white"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REVIEW TASK SUBMISSIONS */}
      {tab === 'submissions' && (
        <div className="space-y-6">
          {/* Temu 4-Step Partnership Review Queue */}
          <div className="vauls-card rounded-3xl p-5 sm:p-6 space-y-4 border-sky-300/35">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-300" />
                  <span>Temu Partnership Review Queue (+5 Free Spins)</span>
                </h2>
                <p className="text-xs text-sky-200/75">
                  Review user 4-step Temu screenshots before awarding +5 Free Spins.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingTemuQueue}
                onClick={() => void loadTemuQueue()}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#031347]/80 border border-sky-400/35 text-xs font-bold text-sky-100 hover:text-white inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingTemuQueue ? 'animate-spin' : ''}`} />
                <span>Refresh Queue</span>
              </button>
            </div>

            {temuQueue.length === 0 ? (
              <p className="text-xs text-sky-200/75 py-4 text-center">
                No Temu partnership submissions awaiting review.
              </p>
            ) : (
              <div className="space-y-4">
                {temuQueue.map((item) => {
                  const screenshotEntries = (
                    ['step1', 'step2', 'step3', 'step4'] as const
                  )
                    .map((k, idx) => ({
                      key: k,
                      stepNum: idx + 1,
                      url: item.screenshots?.[k] || '',
                    }))
                    .filter((s) => Boolean(s.url));

                  return (
                    <div
                      key={item.submissionId}
                      className="rounded-2xl bg-[#031347]/65 border border-sky-400/30 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">
                            @{item.username}{' '}
                            <span className="text-xs font-normal text-sky-300">
                              ({item.userEmail})
                            </span>
                          </p>
                          <p className="text-[11px] font-mono-num text-sky-200/75">
                            ID: {item.submissionId} · Submitted {formatDateTime(item.submittedAt)} ·
                            Mode: {item.verificationMode}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full border text-[10px] font-black uppercase ${
                            item.status === 'approved'
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : item.status === 'rejected'
                              ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                              : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          }`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                      </div>

                      {screenshotEntries.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {screenshotEntries.map((shot) => (
                            <button
                              key={shot.key}
                              type="button"
                              onClick={() => setZoomedTemuScreenshot(shot.url)}
                              className="group relative rounded-xl overflow-hidden border border-sky-400/35 bg-[#020B2A] aspect-[3/4] flex items-center justify-center hover:border-sky-300"
                            >
                              <img
                                src={shot.url}
                                alt={`Temu Step ${shot.stepNum}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-slate-950/80 text-[10px] font-bold text-sky-200">
                                Step {shot.stepNum}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {item.reviewNote && (
                        <p className="text-xs text-sky-100/85 bg-[#020B2A]/60 rounded-xl px-3 py-2 border border-sky-400/20">
                          Review Note: {item.reviewNote}
                        </p>
                      )}

                      {item.status === 'pending_review' && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                          <input
                            type="text"
                            value={temuReviewNotes[item.submissionId] || ''}
                            onChange={(e) =>
                              setTemuReviewNotes((prev) => ({
                                ...prev,
                                [item.submissionId]: e.target.value,
                              }))
                            }
                            placeholder="Optional admin review note..."
                            className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={temuReviewingId === item.submissionId}
                              onClick={() => void handleReviewTemuItem(item, 'approve')}
                              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Approve (+5 Spins)</span>
                            </button>
                            <button
                              type="button"
                              disabled={temuReviewingId === item.submissionId}
                              onClick={() => void handleReviewTemuItem(item, 'reject')}
                              className="min-h-[40px] px-4 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>Reject</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="vauls-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Task Proof Review Queue</h2>

          {allSubmissions.length === 0 ? (
            <p className="text-xs text-sky-200/75 py-8 text-center">No task submissions yet.</p>
          ) : (
            <div className="space-y-4">
              {allSubmissions.map((sub) => (
                <div
                  key={sub.submissionId}
                  className="rounded-2xl bg-[#031347]/55 border border-sky-400/20 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">
                        {sub.taskTitle} · <span className="text-sky-300">@{sub.username}</span>
                      </p>
                      <p className="text-xs text-sky-200/70">
                        Reward: <strong className="font-mono-num text-amber-300">{formatUsd(sub.rewardCents)}</strong>{' '}
                        · Status: <strong className="text-white">{sub.status}</strong>
                      </p>
                    </div>
                  </div>

                  {sub.proofText && (
                    <p className="text-xs text-sky-100 bg-blue-950/50 rounded-xl p-3">
                      Proof Note: {sub.proofText}
                    </p>
                  )}

                  {sub.proofImageDataUrl && (
                    <img
                      src={sub.proofImageDataUrl}
                      alt="Submitted task proof"
                      referrerPolicy="no-referrer"
                      className="max-h-56 rounded-xl border border-sky-400/30 object-contain"
                    />
                  )}

                  {sub.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                      <input
                        type="text"
                        value={rejectionNotes[sub.submissionId] || ''}
                        onChange={(e) =>
                          setRejectionNotes((prev) => ({
                            ...prev,
                            [sub.submissionId]: e.target.value,
                          }))
                        }
                        placeholder="Optional rejection reason (shown to user)..."
                        className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#031347]/70 border border-sky-400/25 text-xs text-white"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void adminReviewTaskSubmission({
                              submissionId: sub.submissionId,
                              decision: 'approved',
                            })
                              .then(() =>
                                pushToast(
                                  'success',
                                  'Task Approved',
                                  `Credited ${formatUsd(sub.rewardCents)} to @${sub.username}.`
                                )
                              )
                              .catch((e) => pushToast('error', 'Error', parseUserFriendlyError(e)))
                          }
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve &amp; Credit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void adminReviewTaskSubmission({
                              submissionId: sub.submissionId,
                              decision: 'rejected',
                              rejectionReason: rejectionNotes[sub.submissionId],
                            })
                              .then(() =>
                                pushToast('info', 'Task Rejected', `Notified @${sub.username}.`)
                              )
                              .catch((e) => pushToast('error', 'Error', parseUserFriendlyError(e)))
                          }
                          className="min-h-[40px] px-4 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-xs font-bold text-white inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          </div>
        </div>
      )}

      {/* TAB 5: MANAGE GLOBAL WITHDRAWAL REQUESTS */}
      {tab === 'withdrawals' && (
        <div className="vauls-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                PHP Withdrawal Requests (GCash &amp; PayMaya)
              </h2>
              <p className="text-xs text-sky-200/75">
                Inspect encrypted recipient credentials before approving or disbursing funds.
              </p>
            </div>
            <div className="text-xs font-mono-num text-sky-200 bg-[#031347]/65 border border-sky-400/25 rounded-xl px-3.5 py-2">
              Open: <strong className="text-amber-300">{metrics.pendingWithdrawals}</strong> · Paid:{' '}
              <strong className="text-emerald-300">
                {formatUsd(metrics.totalPaidWithdrawalsCents)}
              </strong>
            </div>
          </div>

          {allWithdrawals.length === 0 ? (
            <p className="text-xs text-sky-200/75 py-8 text-center">
              No withdrawal requests submitted yet.
            </p>
          ) : (
            <div className="space-y-4">
              {allWithdrawals.map((wd) => {
                const isFinal = wd.status === 'paid' || wd.status === 'rejected';
                const detailsLoaded = wd.withdrawalId in inspectedPayoutDetails;
                const detailsDoc = inspectedPayoutDetails[wd.withdrawalId];
                return (
                  <div
                    key={wd.withdrawalId}
                    className="rounded-2xl bg-[#031347]/55 border border-sky-400/20 p-4 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <PaymentBrandLogo method={wd.method} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white">
                            @{wd.username} · {wd.accountName}{' '}
                            <span className="font-mono-num text-sky-300 font-normal">
                              ({wd.accountNumber})
                            </span>
                          </p>
                          <p className="text-xs text-sky-200/65 font-mono-num mt-0.5">
                            ID: {wd.withdrawalId} · {formatDateTime(wd.createdAt)} · Status:{' '}
                            <strong className="text-amber-300 uppercase">{wd.status}</strong>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono-num text-lg font-extrabold text-amber-300">
                          {formatUsd(wd.amountCents)}
                        </p>
                        {typeof wd.netAmountCents === 'number' && (
                          <p className="text-[11px] font-mono-num text-emerald-300">
                            Net: {formatUsd(wd.netAmountCents)} (Fee:{' '}
                            {formatUsd(wd.feeCents ?? 0)})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleInspectPayoutDetails(wd.withdrawalId)}
                        className="min-h-[36px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/35 text-xs font-semibold text-sky-100 hover:text-white inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-300" />
                        <span>
                          {loadingPayoutId === wd.withdrawalId
                            ? 'Loading Encrypted Details...'
                            : detailsLoaded
                            ? 'Hide Submitted Account Details'
                            : 'View Submitted Account Details'}
                        </span>
                      </button>
                      {wd.adminNote && (
                        <span className="text-xs text-sky-200/80">
                          Admin Note: {wd.adminNote}
                        </span>
                      )}
                    </div>

                    {detailsLoaded && (
                      <div className="rounded-xl bg-[#031347]/55 border border-sky-400/30 p-3.5 text-xs text-sky-100 space-y-1.5">
                        {detailsDoc ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
                            <p>
                              <strong className="text-sky-300">Holder Name:</strong>{' '}
                              {detailsDoc.accountHolderName}
                            </p>
                            <p>
                              <strong className="text-sky-300">Country &amp; Phone:</strong>{' '}
                              {detailsDoc.countryOfResidence} · {detailsDoc.phoneNumber}
                            </p>
                            {detailsDoc.payoutEmail && (
                              <p className="sm:col-span-2 font-mono-num">
                                <strong className="text-sky-300 font-sans">
                                  {detailsDoc.method} Email:
                                </strong>{' '}
                                {detailsDoc.payoutEmail}
                              </p>
                            )}
                            {detailsDoc.wiseCurrency && (
                              <p>
                                <strong className="text-sky-300">Wise Currency / Mode:</strong>{' '}
                                {detailsDoc.wiseCurrency} ({detailsDoc.wiseRecipientType})
                                {detailsDoc.wiseAccountReference
                                  ? ` · Ref: ${detailsDoc.wiseAccountReference}`
                                  : ''}
                              </p>
                            )}
                            {detailsDoc.bankName && (
                              <>
                                <p>
                                  <strong className="text-sky-300">Bank:</strong>{' '}
                                  {detailsDoc.bankName} ({detailsDoc.bankAccountType})
                                </p>
                                <p className="font-mono-num">
                                  <strong className="text-sky-300 font-sans">
                                    Account Number:
                                  </strong>{' '}
                                  {detailsDoc.bankAccountNumber}
                                </p>
                                <p>
                                  <strong className="text-sky-300">
                                    Bank Country / Currency:
                                  </strong>{' '}
                                  {detailsDoc.bankCountry} · {detailsDoc.bankCurrency}
                                </p>
                                <p className="font-mono-num">
                                  <strong className="text-sky-300 font-sans">SWIFT/BIC:</strong>{' '}
                                  {detailsDoc.swiftBic}
                                </p>
                                {detailsDoc.iban && (
                                  <p className="font-mono-num sm:col-span-2">
                                    <strong className="text-sky-300 font-sans">IBAN:</strong>{' '}
                                    {detailsDoc.iban}
                                  </p>
                                )}
                                {detailsDoc.routingNumber && (
                                  <p className="font-mono-num">
                                    <strong className="text-sky-300 font-sans">
                                      US ABA Routing:
                                    </strong>{' '}
                                    {detailsDoc.routingNumber}
                                  </p>
                                )}
                                {(detailsDoc.bankBranchName || detailsDoc.bankAddress) && (
                                  <p className="sm:col-span-2">
                                    <strong className="text-sky-300">Branch / Address:</strong>{' '}
                                    {[detailsDoc.bankBranchName, detailsDoc.bankAddress]
                                      .filter(Boolean)
                                      .join(' — ')}
                                  </p>
                                )}
                                <p className="sm:col-span-2">
                                  <strong className="text-sky-300">
                                    Beneficiary Address:
                                  </strong>{' '}
                                  {[
                                    detailsDoc.residentialAddress,
                                    detailsDoc.city,
                                    detailsDoc.stateProvince,
                                    detailsDoc.postalCode,
                                  ]
                                    .filter(Boolean)
                                    .join(', ')}
                                </p>
                              </>
                            )}
                          </div>
                        ) : (
                          <p className="text-sky-200/75">
                            Legacy withdrawal record — account summary: {wd.accountName} /{' '}
                            {wd.accountNumber}
                          </p>
                        )}
                      </div>
                    )}

                    {!isFinal && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                        <input
                          type="text"
                          value={withdrawalNotes[wd.withdrawalId] || ''}
                          onChange={(e) =>
                            setWithdrawalNotes((prev) => ({
                              ...prev,
                              [wd.withdrawalId]: e.target.value,
                            }))
                          }
                          placeholder="Transfer reference ID or rejection reason..."
                          className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#031347]/80 border border-sky-400/30 text-xs text-white"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateWithdrawalStatus({
                                withdrawalId: wd.withdrawalId,
                                nextStatus: 'processing',
                                adminNote:
                                  withdrawalNotes[wd.withdrawalId] || 'Processing payout',
                              }).then(() => pushToast('info', 'Marked Processing'))
                            }
                            className="px-3 py-2 rounded-xl bg-blue-700/75 text-xs font-bold text-white"
                          >
                            Processing
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateWithdrawalStatus({
                                withdrawalId: wd.withdrawalId,
                                nextStatus: 'approved',
                                adminNote:
                                  withdrawalNotes[wd.withdrawalId] || 'Approved for payout',
                              }).then(() => pushToast('success', 'Withdrawal Approved'))
                            }
                            className="px-3 py-2 rounded-xl bg-sky-600 text-xs font-bold text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateWithdrawalStatus({
                                withdrawalId: wd.withdrawalId,
                                nextStatus: 'paid',
                                adminNote: withdrawalNotes[wd.withdrawalId] || 'Disbursed',
                              }).then(() => pushToast('success', 'Marked Paid!'))
                            }
                            className="px-3 py-2 rounded-xl bg-emerald-600 text-xs font-bold text-white"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateWithdrawalStatus({
                                withdrawalId: wd.withdrawalId,
                                nextStatus: 'rejected',
                                adminNote:
                                  withdrawalNotes[wd.withdrawalId] ||
                                  'Account verification failed; funds refunded',
                              }).then(() =>
                                pushToast(
                                  'info',
                                  'Rejected & Refunded',
                                  'Balance restored to user.'
                                )
                              )
                            }
                            className="px-3 py-2 rounded-xl bg-rose-600 text-xs font-bold text-white"
                          >
                            Reject &amp; Refund
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: REFERRAL ACTIVITY & COMPLETE TRANSACTION LEDGER */}
      {tab === 'ledger' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 vauls-card rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-white">
              Referral Activity ({allReferrals.length})
            </h2>
            <div className="divide-y divide-sky-400/20 max-h-[480px] overflow-y-auto">
              {allReferrals.length === 0 ? (
                <p className="text-xs text-sky-200/70 py-6">No referrals recorded yet.</p>
              ) : (
                allReferrals.map((r) => {
                  const adsGranted = Math.max(1, Number(r.bonusAdsGranted || 1));
                  return (
                    <div key={r.referredUid} className="py-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-white">@{r.referredUsername}</p>
                        <p className="text-sky-200/75">
                          Link: {r.inviterCode} · {r.status} ·{' '}
                          {r.creditedToWallet ? 'Credited' : 'Pending Inviter Sync'}
                        </p>
                      </div>
                      <span className="font-mono-num font-bold text-emerald-300">
                        +{adsGranted} Bonus {adsGranted === 1 ? 'Token' : 'Tokens'}
                        {r.cashRewardCents > 0 ? ` / ${formatUsd(r.cashRewardCents)}` : ''}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-7 vauls-card rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-white">
              Complete Transaction Ledger ({allTransactions.length})
            </h2>
            <div className="divide-y divide-sky-400/20 max-h-[480px] overflow-y-auto">
              {allTransactions.map((tx) => {
                const isReferralTokenOnly = tx.type === 'referral_bonus' && tx.amountCents === 0;
                const refMatch = isReferralTokenOnly
                  ? `${tx.title} ${tx.description}`.match(/\+(\d+)\s+Watch\s+Ads?/i)
                  : null;
                const refAdsCount = refMatch ? Number(refMatch[1]) : 0;
                const isFixedTokenTx = tx.type === 'welcome_tokens' || tx.type === 'daily_spin_tokens';
                return (
                  <div key={tx.txId} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">
                        {tx.title} · <span className="text-sky-300">{tx.type}</span>
                      </p>
                      <p className="text-sky-200/75 truncate">
                        UID: {tx.uid.slice(0, 10)}... · {formatDateTime(tx.createdAt)} · {tx.status}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num font-bold shrink-0 ${
                        isFixedTokenTx || isReferralTokenOnly
                          ? 'text-emerald-300'
                          : tx.direction === 'credit'
                          ? 'text-amber-300'
                          : 'text-sky-200'
                      }`}
                    >
                      {isFixedTokenTx
                        ? '+5 Bonus Tokens'
                        : isReferralTokenOnly
                        ? refAdsCount > 0
                          ? `+${refAdsCount} Bonus ${refAdsCount === 1 ? 'Token' : 'Tokens'}`
                          : '+Bonus Tokens'
                        : `${tx.direction === 'credit' ? '+' : '-'}${formatUsd(tx.amountCents)}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: PLATFORM, DAILY BONUS, AD PROVIDER & ANNOUNCEMENT SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveGlobalSettings} className="vauls-card rounded-3xl p-6 space-y-6">
          <h2 className="font-display text-lg font-bold text-white">
            Platform Reward Ranges, Ad Provider &amp; Announcements
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Daily Ad Limit (Default 10)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={cfgForm.dailyAdLimit}
                onChange={(e) => setCfgForm({ ...cfgForm, dailyAdLimit: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Min Ad Reward (Centavos, 100 = ₱1.00)
              </label>
              <input
                type="number"
                min={100}
                max={200}
                value={cfgForm.minAdRewardCents}
                onChange={(e) => setCfgForm({ ...cfgForm, minAdRewardCents: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Max Ad Reward (Centavos, 200 = ₱2.00)
              </label>
              <input
                type="number"
                min={100}
                max={200}
                value={cfgForm.maxAdRewardCents}
                onChange={(e) => setCfgForm({ ...cfgForm, maxAdRewardCents: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Referral Link Reward (Link Signups Only)
              </label>
              <input
                type="text"
                readOnly
                value="+₱1 to ₱2 Signup · +₱5 @ ₱50 · +₱79 @ ₱500"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/85 border border-sky-400/30 text-xs font-mono-num text-emerald-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Fixed Withdrawal Tiers (Min ₱500)
              </label>
              <input
                type="text"
                readOnly
                value="₱500 · ₱1,000 (Selection Only)"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/85 border border-sky-400/30 text-xs font-mono-num text-emerald-300"
              />
            </div>
          </div>

          {/* 7-Day Daily Bonus Schedule in Centavos (Day 3 = 5 Spins) */}
          <div>
            <p className="text-xs font-bold text-sky-200 mb-2">
              7-Day Streak Rewards (Day 1 ₱5, Day 2 ₱5, Day 3 5 Spins, Day 4 ₱10, Day 5 ₱15, Day 6 ₱50, Day 7 ₱90)
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
              {(
                [
                  ['Day 1 (₱)', 'day1Cents'],
                  ['Day 2 (₱)', 'day2Cents'],
                  ['Day 3 (5 Spins)', 'day3Cents'],
                  ['Day 4 (₱)', 'day4Cents'],
                  ['Day 5 (₱)', 'day5Cents'],
                  ['Day 6 (₱)', 'day6Cents'],
                  ['Day 7 (₱)', 'day7Cents'],
                ] as const
              ).map(([label, key]) => (
                <div key={key}>
                  <label className="block text-[11px] text-sky-200/80 mb-1">{label}</label>
                  {key === 'day3Cents' ? (
                    <input
                      type="text"
                      readOnly
                      value="5 Spins"
                      className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#031347]/85 border border-sky-400/30 text-xs font-mono-num text-cyan-300"
                    />
                  ) : (
                    <input
                      type="number"
                      min={100}
                      max={20000}
                      value={cfgForm[key]}
                      onChange={(e) => setCfgForm({ ...cfgForm, [key]: Number(e.target.value) })}
                      className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 1,000-Slot Ad Redirect & S2S Postback Webhook Configuration */}
          {postbackConfig && (
            <div className="space-y-3 pt-2 border-t border-sky-400/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-sky-200">
                  1,000-Slot Ad Redirect &amp; S2S Postback Verification Webhook
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(postbackConfig.postbackUrlTemplate)
                      .then(() =>
                        pushToast('success', 'Copied S2S Postback URL', 'Paste into your ad network postback settings.')
                      );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-blue-900/65 border border-sky-400/35 text-xs font-semibold text-sky-100 hover:text-white inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Postback URL</span>
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={postbackConfig.postbackUrlTemplate}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/85 border border-sky-400/30 text-xs font-mono-num text-emerald-300"
              />
              <p className="text-[11px] text-sky-200/75 leading-relaxed">
                Active random 50/50 redirect links: {postbackConfig.adUrls.join(' · ')}. Configure your ad network S2S callback to ping the Postback URL above with <code className="font-mono-num text-white">session_id</code> so verified completions automatically credit ₱1.00–₱2.00 PHP (and ₱0.10–₱0.90 PHP once a user&apos;s balance reaches ₱180.00).
              </p>
            </div>
          )}

          {/* Google Ad Manager Rewarded Ad Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-sky-400/20">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Google Ad Manager (GPT) Rewarded Ad Unit Path
              </label>
              <input
                type="text"
                maxLength={200}
                value={cfgForm.gamRewardedAdUnitPath}
                onChange={(e) => setCfgForm({ ...cfgForm, gamRewardedAdUnitPath: e.target.value })}
                placeholder="/networkCode/grindbot_rewarded_web"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
              />
              <p className="text-[11px] text-sky-200/70 mt-1">
                Optional GAM rewarded ad unit path.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-sky-200/85 mb-1">
                Min Watch Duration (Seconds)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={cfgForm.adWatchSeconds}
                onChange={(e) => setCfgForm({ ...cfgForm, adWatchSeconds: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
              />
            </div>
          </div>

          {/* Platform Announcement */}
          <div className="space-y-3 pt-2 border-t border-sky-400/20">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-sky-200">Global Home Announcement Banner</p>
              <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgForm.announcementActive}
                  onChange={(e) => setCfgForm({ ...cfgForm, announcementActive: e.target.checked })}
                  className="accent-sky-500"
                />
                <span>Display Banner on Home</span>
              </label>
            </div>
            <input
              type="text"
              maxLength={120}
              value={cfgForm.announcementTitle}
              onChange={(e) => setCfgForm({ ...cfgForm, announcementTitle: e.target.value })}
              placeholder="Announcement Title"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs text-white"
            />
            <textarea
              rows={2}
              maxLength={500}
              value={cfgForm.announcementBody}
              onChange={(e) => setCfgForm({ ...cfgForm, announcementBody: e.target.value })}
              placeholder="Announcement details..."
              className="w-full p-3 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs text-white"
            />
          </div>

          {/* PHP Withdrawal Methods, Fee & Processing Time */}
          <div className="space-y-4 pt-3 border-t border-sky-400/20">
            <p className="text-xs font-bold text-sky-200">
              PHP Withdrawal Channels (GCash &amp; PayMaya), Fee &amp; Processing Window
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1">
                  Processing Fee (PHP Centavos, 0 = ₱0.00 Free)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={wdCfgForm.processingFeeCents}
                  onChange={(e) =>
                    setWdCfgForm({
                      ...wdCfgForm,
                      processingFeeCents: Number(e.target.value),
                    })
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs font-mono-num text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-sky-200/85 mb-1">
                  Estimated Processing Label (Shown on Confirmation)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={wdCfgForm.estimatedProcessingTime}
                  onChange={(e) =>
                    setWdCfgForm({
                      ...wdCfgForm,
                      estimatedProcessingTime: e.target.value,
                    })
                  }
                  placeholder="Standard processing"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#031347]/75 border border-sky-400/30 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['GCash', 'gcashEnabled'],
                  ['PayMaya', 'paymayaEnabled'],
                ] as const
              ).map(([label, field]) => (
                <label
                  key={field}
                  className="rounded-xl bg-[#031347]/70 border border-sky-400/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={wdCfgForm[field] !== false}
                    onChange={(e) =>
                      setWdCfgForm({ ...wdCfgForm, [field]: e.target.checked })
                    }
                    className="accent-sky-500"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingCfg}
            className="vauls-btn-primary px-7 py-3 rounded-2xl text-sm font-bold text-white"
          >
            {savingCfg ? 'Saving Configuration...' : 'Save Global Settings'}
          </button>
        </form>
      )}

      {/* Zoomed Temu Proof Lightbox */}
      {zoomedTemuScreenshot && (
        <div
          className="fixed inset-0 z-50 bg-[#020A28]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedTemuScreenshot(null)}
        >
          <div
            className="relative max-w-lg w-full rounded-3xl bg-[#031347] border border-sky-400/45 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomedTemuScreenshot(null)}
              aria-label="Close zoom"
              className="absolute top-3 right-3 w-10 h-10 rounded-xl bg-slate-950/80 border border-sky-400/40 flex items-center justify-center text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomedTemuScreenshot}
              alt="Zoomed Temu submission proof"
              className="w-full max-h-[80vh] object-contain rounded-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
