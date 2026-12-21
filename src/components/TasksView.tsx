import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Gift,
  Globe,
  Play,
  Send,
  ShieldCheck,
  ThumbsUp,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  compressImageToDataUrl,
  formatUsd,
  normalizeTelegramChannelUrl,
  parseUserFriendlyError,
} from '../lib/format';
import {
  adminSeedDefaultTasks,
  startTaskForUser,
  submitTaskProofForUser,
} from '../services/vaulsService';
import {
  AppView,
  type TaskCategory,
  type TaskDoc,
  type TaskSubmissionDoc,
} from '../types/vauls';
import { FeaturedTaskCenter } from './FeaturedTaskCenter';

function getCategoryIcon(category: TaskCategory) {
  switch (category) {
    case 'telegram':
      return { Icon: Send, bg: 'bg-sky-500 text-white' };
    case 'facebook':
      return { Icon: ThumbsUp, bg: 'bg-blue-600 text-white' };
    case 'download':
      return { Icon: Download, bg: 'bg-orange-500 text-white' };
    case 'video':
      return { Icon: Play, bg: 'bg-red-600 text-white' };
    case 'social':
      return { Icon: Users, bg: 'bg-blue-600 text-white' };
    default:
      return { Icon: Globe, bg: 'bg-sky-600 text-white' };
  }
}

export function TasksView() {
  const {
    firebaseUser,
    userDoc,
    spinBalance,
    featuredTaskProgress,
    tasks,
    submissions,
    isAdmin,
    setActiveView,
    pushToast,
  } = useVauls();

  const [tab, setTab] = useState<'available' | 'completed'>('available');
  const [selectedTask, setSelectedTask] = useState<TaskDoc | null>(null);
  const [proofText, setProofText] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [featuredWizardActive, setFeaturedWizardActive] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);

  const isFeaturedVerified =
    featuredTaskProgress?.status === 'verified' ||
    featuredTaskProgress?.verificationStatus === 'approved';
  const isFeaturedPending =
    !isFeaturedVerified && featuredTaskProgress?.verificationStatus === 'pending_review';

  const submissionByTaskId = useMemo(() => {
    const map = new Map<string, TaskSubmissionDoc>();
    for (const s of submissions) {
      map.set(s.taskId, s);
    }
    return map;
  }, [submissions]);

  const availableList = useMemo(
    () => tasks.filter((t) => submissionByTaskId.get(t.taskId)?.status !== 'approved'),
    [tasks, submissionByTaskId]
  );

  const completedList = useMemo(
    () => submissions.filter((s) => s.status === 'approved'),
    [submissions]
  );

  const availableCountDisplay =
    availableList.length + (!isFeaturedVerified && !isFeaturedPending ? 1 : 0);
  const completedCountDisplay =
    completedList.length + (isFeaturedVerified ? 1 : 0);

  const handleOpenTask = async (task: TaskDoc) => {
    setSelectedTask(task);
    const existing = submissionByTaskId.get(task.taskId);
    setProofText(existing?.proofText || '');
    setProofImage(existing?.proofImageDataUrl || '');

    if (!existing && firebaseUser && userDoc) {
      try {
        await startTaskForUser(firebaseUser.uid, userDoc.username, task);
      } catch {
        // non-blocking
      }
    }
  };

  const handleScreenshotSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingScreenshot(true);
    try {
      const compressed = await compressImageToDataUrl(file, 780, 0.68, 190000);
      setProofImage(compressed);
      pushToast('success', 'Screenshot Attached', 'Your screenshot is ready to submit.');
    } catch (err) {
      pushToast('error', 'Image Upload Error', parseUserFriendlyError(err));
    } finally {
      setUploadingScreenshot(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !firebaseUser || !userDoc) return;
    setBusy(true);
    try {
      await submitTaskProofForUser({
        uid: firebaseUser.uid,
        username: userDoc.username,
        task: selectedTask,
        proofText,
        proofImageDataUrl: proofImage,
      });
      pushToast(
        'success',
        'Task Completed!',
        `+${formatUsd(selectedTask.rewardCents)} has been credited directly to your wallet!`
      );
      setSelectedTask(null);
    } catch (err) {
      pushToast('error', 'Submission Failed', parseUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeedTasks = async () => {
    if (!firebaseUser) return;
    setSeeding(true);
    try {
      await adminSeedDefaultTasks(firebaseUser.uid);
      pushToast('success', 'Starter Tasks Published', '4 tasks are now live for all BlowBot users.');
    } catch (err) {
      pushToast('error', 'Could not publish tasks', parseUserFriendlyError(err));
    } finally {
      setSeeding(false);
    }
  };

  const activeSub = selectedTask ? submissionByTaskId.get(selectedTask.taskId) : undefined;

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden">
      <div className="max-w-3xl mx-auto space-y-5 relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveView(AppView.HOME)}
            className="min-h-[42px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/40 inline-flex items-center gap-1.5 text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-xs font-bold">Home</span>
          </button>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-cyan-200" />
            <h1 className="font-display text-xl font-black text-white">Tasks</h1>
          </div>
          <div className="px-3 py-1.5 rounded-full bg-white/15 border border-sky-200/40 text-right">
            <span className="text-xs text-white font-mono-num">
              Spins: <strong className="text-amber-300">{spinBalance?.availableSpins ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Download Temu & Complete Registration Featured Task (Always accessible) */}
        {(tab === 'available' || featuredWizardActive) && (
          <FeaturedTaskCenter onWizardActiveChange={setFeaturedWizardActive} />
        )}

        {/* Interactive Filter Tabs (Available vs Completed) */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl vauls-me-glass-card">
          <button
            type="button"
            onClick={() => setTab('available')}
            className={`min-h-[44px] rounded-xl text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'available'
                ? 'vauls-me-primary-pill text-white'
                : 'text-[#08246E] hover:bg-blue-50'
            }`}
          >
            Available ({availableCountDisplay})
          </button>
          <button
            type="button"
            onClick={() => setTab('completed')}
            className={`min-h-[44px] rounded-xl text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'completed'
                ? 'vauls-me-primary-pill text-white'
                : 'text-[#08246E] hover:bg-blue-50'
            }`}
          >
            Completed ({completedCountDisplay})
          </button>
        </div>

        {/* Available Tasks List */}
        {tab === 'available' && (
          <div className="space-y-3.5">
            {availableList.length === 0 ? (
              <div className="vauls-me-glass-card rounded-3xl p-8 text-center space-y-3">
                <ClipboardCheck className="w-10 h-10 text-[#1D4ED8] mx-auto" />
                <p className="text-base font-extrabold text-[#08246E]">No additional tasks right now</p>
                <p className="text-xs text-slate-600 max-w-sm mx-auto">
                  Check back soon for new community tasks, or claim your daily streak and invite friends!
                </p>
                {isAdmin && tasks.length === 0 && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedTasks()}
                    className="vauls-me-primary-pill px-5 py-2.5 rounded-xl text-xs font-bold text-white mt-2"
                  >
                    {seeding ? 'Publishing...' : 'Admin: Publish Starter BlowBot Tasks'}
                  </button>
                )}
              </div>
            ) : (
              availableList.map((task) => {
                const sub = submissionByTaskId.get(task.taskId);
                const { Icon, bg } = getCategoryIcon(task.category);
                const statusLabel =
                  sub?.status === 'pending'
                    ? 'Pending Review'
                    : sub?.status === 'rejected'
                    ? 'Rejected · Resubmit'
                    : sub?.status === 'in_progress'
                    ? 'Continue Task'
                    : 'Start Task';

                return (
                  <div
                    key={task.taskId}
                    className="vauls-me-glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${bg}`}
                      >
                        <Icon className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-[#08246E] truncate">
                          {task.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                          {task.description}
                        </p>
                        {sub && (
                          <p className="text-[11px] text-slate-600 mt-1.5">
                            Status:{' '}
                            <span
                              className={
                                sub.status === 'rejected'
                                  ? 'text-rose-600 font-bold'
                                  : sub.status === 'pending'
                                  ? 'text-amber-700 font-bold'
                                  : 'text-[#1D4ED8] font-bold'
                              }
                            >
                              {sub.status === 'in_progress'
                                ? 'In Progress'
                                : sub.status === 'pending'
                                ? 'Pending Approval'
                                : 'Rejected'}
                            </span>
                            {sub.status === 'rejected' && sub.rejectionReason
                              ? ` — ${sub.rejectionReason}`
                              : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span className="font-mono-num text-sm sm:text-base font-black text-amber-700 whitespace-nowrap">
                        + {formatUsd(task.rewardCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleOpenTask(task)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                          sub?.status === 'pending'
                            ? 'bg-amber-100 border border-amber-300 text-amber-800'
                            : 'vauls-me-primary-pill text-white'
                        }`}
                      >
                        {statusLabel}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Completed Tasks List */}
        {tab === 'completed' && (
          <div className="space-y-3.5">
            {isFeaturedVerified && (
              <div className="vauls-me-glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-[#08246E] truncate">
                      Download Temu &amp; Complete Registration
                    </h3>
                    <p className="text-xs text-emerald-700 mt-0.5 font-mono-num font-bold">
                      Verified · +{featuredTaskProgress?.rewardSpinsGranted ?? 5} Free Spins Credited
                    </p>
                  </div>
                </div>
                <span className="px-3.5 py-1.5 rounded-xl bg-emerald-100 border border-emerald-300 text-xs font-extrabold text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Check className="w-3.5 h-3.5 text-emerald-700 stroke-[3]" />
                  <span>COMPLETED</span>
                </span>
              </div>
            )}

            {completedList.length === 0 && !isFeaturedVerified ? (
              <div className="vauls-me-glass-card rounded-3xl p-8 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-[#1D4ED8] mx-auto" />
                <p className="text-base font-extrabold text-[#08246E]">No completed tasks yet</p>
                <p className="text-xs text-slate-600">
                  Complete the Temu partnership or submit proof on an available task.
                </p>
              </div>
            ) : (
              completedList.map((sub) => (
                <div
                  key={sub.submissionId}
                  className="vauls-me-glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold text-[#08246E] truncate">
                        {sub.taskTitle}
                      </h3>
                      <p className="text-xs text-emerald-700 mt-0.5 font-semibold">
                        Completed · Credited to Wallet
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-num text-sm sm:text-base font-black text-amber-700 whitespace-nowrap shrink-0">
                    + {formatUsd(sub.rewardCents)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Safety Footer Note */}
        <div className="vauls-me-glass-card rounded-2xl p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-[#1D4ED8] shrink-0" />
          <p className="text-xs text-slate-600">
            Complete tasks honestly to keep your account safe. Fraudulent screenshots result in account suspension.
          </p>
        </div>

        {/* Task Instructions & Proof Submission Modal */}
        {selectedTask && (
          <div className="fixed inset-0 z-50 bg-[#04123D]/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto vauls-me-glass-card rounded-t-3xl sm:rounded-3xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-blue-200/80 pb-4">
                <div>
                  <p className="text-xs font-mono-num font-bold text-amber-700">
                    Reward: + {formatUsd(selectedTask.rewardCents)}
                  </p>
                  <h3 className="font-display text-xl font-black text-[#08246E] mt-0.5">
                    {selectedTask.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTask(null)}
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activeSub?.status === 'rejected' && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-rose-700">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Previous Submission Rejected</span>
                  </div>
                  <p>Reason: {activeSub.rejectionReason || 'Incomplete proof.'}</p>
                  <p className="text-rose-700/80">Please follow the instructions and resubmit clear proof below.</p>
                </div>
              )}

              {activeSub?.status === 'pending' && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#08246E]">Submission Pending Review</p>
                    <p className="mt-0.5 text-slate-600">
                      An administrator is reviewing your proof. Upon approval,{' '}
                      <strong className="text-[#08246E]">{formatUsd(selectedTask.rewardCents)}</strong> will be credited to your wallet.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#1D4ED8] tracking-wide uppercase">Task Instructions</h4>
                <div className="rounded-2xl bg-white/90 border border-blue-200 p-4 text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                  {selectedTask.instructions}
                </div>

                {selectedTask.targetUrl && (
                  <a
                    href={normalizeTelegramChannelUrl(selectedTask.targetUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-bold text-[#08246E] flex items-center justify-center gap-2 transition-colors mt-2"
                  >
                    <span>Open Task Destination</span>
                    <ExternalLink className="w-4 h-4 text-[#1D4ED8]" />
                  </a>
                )}
              </div>

              {activeSub?.status !== 'pending' && activeSub?.status !== 'approved' && (
                <form onSubmit={handleSubmitProof} className="space-y-4 pt-2 border-t border-blue-200/80">
                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1.5">
                      Upload Screenshot Proof
                    </label>
                    <input
                      ref={screenshotInputRef}
                      type="file"
                      accept="image/*"
                      disabled={uploadingScreenshot}
                      onChange={(e) => {
                        void handleScreenshotSelect(e);
                        e.target.value = '';
                      }}
                      className="sr-only"
                      aria-label="Select task screenshot image"
                    />
                    <button
                      type="button"
                      disabled={uploadingScreenshot}
                      onClick={() => {
                        const input = screenshotInputRef.current;
                        if (!input) return;
                        input.value = '';
                        input.click();
                      }}
                      className="w-full flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-blue-300 bg-[#F0F7FF] p-5 cursor-pointer hover:border-[#1D4ED8] transition-colors disabled:opacity-60"
                    >
                      <Upload className="w-5 h-5 text-[#1D4ED8]" />
                      <span className="text-xs font-medium text-slate-600">
                        {uploadingScreenshot
                          ? 'Processing screenshot...'
                          : proofImage
                          ? 'Screenshot attached (tap to replace)'
                          : 'Tap to select any screenshot image'}
                      </span>
                    </button>
                    {proofImage && (
                      <div className="mt-3 space-y-2 text-center">
                        <img
                          src={proofImage}
                          alt="Task completion screenshot preview"
                          referrerPolicy="no-referrer"
                          className="max-h-44 rounded-xl border border-blue-200 mx-auto object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setProofImage('')}
                          className="text-xs font-semibold text-rose-600 hover:text-rose-700 underline"
                        >
                          Remove Screenshot
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1.5">
                      Verification Note / Handle
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={proofText}
                      onChange={(e) => setProofText(e.target.value)}
                      placeholder="Enter your username/handle used to complete the task..."
                      className="w-full p-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-sm text-[#08246E] placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] vauls-me-primary-pill rounded-2xl text-sm font-extrabold text-white transition-colors"
                  >
                    {busy
                      ? 'Submitting Proof...'
                      : activeSub?.status === 'rejected'
                      ? 'Resubmit Proof for Review'
                      : 'Submit Task Proof'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
