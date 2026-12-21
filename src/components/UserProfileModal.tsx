import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  MessageCircle,
  Play,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { generateProfessionalProfileAvatar } from '../lib/avatarGenerator';
import { formatUsd, parseUserFriendlyError } from '../lib/format';
import {
  fetchPublicUserAccountSummary,
  respondToFriendRequest,
  sendFriendRequest,
  updateUserProfileAndAvatar,
} from '../services/vaulsService';
import type { PublicUserAccountSummary, UserStoryDoc } from '../types/vauls';
import { AutoAvatarIcon, ProfileBadgeIcon, StoryCreateIcon } from './ProfessionalIcons';

interface UserProfileModalProps {
  targetUid: string | null;
  onClose: () => void;
  onOpenMessage: (user: { uid: string; username: string; displayName: string; avatarUrl: string }) => void;
  onOpenStory: (story: UserStoryDoc) => void;
  onOpenCreateStory: () => void;
}

export function UserProfileModal({
  targetUid,
  onClose,
  onOpenMessage,
  onOpenStory,
  onOpenCreateStory,
}: UserProfileModalProps) {
  const { firebaseUser, pushToast } = useVauls();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<PublicUserAccountSummary | null>(null);
  const [generatingAvatar, setGeneratingAvatar] = useState(false);

  useEffect(() => {
    if (!targetUid) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchPublicUserAccountSummary(targetUid)
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load user account.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [targetUid]);

  if (!targetUid) return null;

  const isSelf = firebaseUser?.uid === targetUid;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[65] bg-black/88 flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md vauls-card rounded-3xl p-6 sm:p-7 space-y-6 border border-sky-400/35 shadow-2xl">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close user profile"
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
            <p className="text-xs text-sky-200/75">Loading user account details...</p>
          </div>
        ) : error || !summary ? (
          <div className="py-12 text-center space-y-3">
            <User className="w-10 h-10 text-sky-400/50 mx-auto" />
            <h3 className="text-base font-bold text-white">Account Info Unavailable</h3>
            <p className="text-xs text-sky-200/75">{error || 'Could not find user details.'}</p>
            <button
              type="button"
              onClick={onClose}
              className="vauls-btn-primary px-5 py-2 rounded-xl text-xs font-bold text-white"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            {/* Top Avatar & Name Header */}
            <div className="flex flex-col items-center text-center space-y-3 pt-2">
              <div className="relative group">
                {summary.avatarUrl ? (
                  <img
                    src={summary.avatarUrl}
                    alt={`${summary.username} profile`}
                    className={`w-24 h-24 rounded-full object-cover bg-[#041963] transition-all ${
                      summary.hasActiveStory
                        ? 'ring-4 ring-sky-400 ring-offset-4 ring-offset-[#03113F] shadow-[0_0_30px_rgba(56,189,248,0.7)] cursor-pointer hover:scale-105'
                        : 'ring-2 ring-sky-400/40'
                    }`}
                    onClick={() => {
                      if (summary.hasActiveStory && summary.activeStory) {
                        onOpenStory(summary.activeStory);
                      }
                    }}
                  />
                ) : (
                  <div
                    onClick={() => {
                      if (summary.hasActiveStory && summary.activeStory) {
                        onOpenStory(summary.activeStory);
                      }
                    }}
                    className={`w-24 h-24 rounded-full flex items-center justify-center transition-all ${
                      summary.hasActiveStory
                        ? 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-800 ring-4 ring-sky-400 ring-offset-4 ring-offset-[#03113F] shadow-[0_0_30px_rgba(56,189,248,0.7)] cursor-pointer hover:scale-105'
                        : 'bg-gradient-to-br from-[#07359E] via-[#041963] to-[#03113F] ring-2 ring-amber-300/60 shadow-[0_8px_24px_rgba(37,99,235,0.35)]'
                    }`}
                  >
                    <ProfileBadgeIcon className="w-16 h-16 text-amber-200" />
                  </div>
                )}

                {/* Blue Story Indicator Badge */}
                {summary.hasActiveStory && (
                  <button
                    type="button"
                    onClick={() => {
                      if (summary.activeStory) onOpenStory(summary.activeStory);
                    }}
                    className="absolute -bottom-1 -right-1 px-2 py-0.5 rounded-full bg-sky-500 text-slate-950 font-black text-[10px] uppercase tracking-wider shadow-lg border border-sky-200 flex items-center gap-1 hover:bg-sky-400 transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Story</span>
                  </button>
                )}
              </div>

              <div>
                <div className="flex items-center justify-center gap-2">
                  <h2 className="font-display text-xl font-extrabold text-white">
                    {summary.displayName || summary.username}
                  </h2>
                  <CheckCircle2 className="w-4 h-4 text-sky-400" />
                </div>
                <p className="text-xs text-sky-200/75 font-semibold mt-0.5">
                  @{summary.username} {isSelf && '(You)'}
                </p>

                {summary.hasActiveStory && summary.activeStory && (
                  <button
                    type="button"
                    onClick={() => onOpenStory(summary.activeStory!)}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-xs font-bold transition-all shadow-[0_0_15px_rgba(56,189,248,0.3)]"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    <span>View Active Story</span>
                  </button>
                )}
              </div>
            </div>

            {/* Account Financials & Stats Grid (Balance, Withdrawn, Invites, Ads Watched) */}
            <div className="grid grid-cols-2 gap-3">
              {/* Balance Card */}
              <div className="rounded-2xl p-3.5 bg-gradient-to-br from-amber-500/15 to-yellow-600/10 border border-amber-400/35 flex flex-col justify-between space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Live Balance
                  </span>
                  <div className="w-6 h-6 rounded-lg bg-amber-400/20 flex items-center justify-center text-amber-300">
                    <Wallet className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <p className="font-mono-num text-lg sm:text-xl font-extrabold text-white">
                    {formatUsd(summary.availableBalanceCents)}
                  </p>
                  <p className="text-[10px] text-amber-200/70">Wallet Balance</p>
                </div>
              </div>

              {/* Total Withdrawn Card */}
              <div className="rounded-2xl p-3.5 bg-gradient-to-br from-emerald-500/15 to-teal-600/10 border border-emerald-400/35 flex flex-col justify-between space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Total Withdrawn
                  </span>
                  <div className="w-6 h-6 rounded-lg bg-emerald-400/20 flex items-center justify-center text-emerald-300">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <p className="font-mono-num text-lg sm:text-xl font-extrabold text-white">
                    {formatUsd(summary.totalWithdrawnCents)}
                  </p>
                  <p className="text-[10px] text-emerald-200/70">Paid Out</p>
                </div>
              </div>

              {/* Total Invites Card */}
              <div className="rounded-2xl p-3.5 bg-gradient-to-br from-sky-500/15 to-blue-600/10 border border-sky-400/35 flex flex-col justify-between space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Total Invites
                  </span>
                  <div className="w-6 h-6 rounded-lg bg-sky-400/20 flex items-center justify-center text-sky-300">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <p className="font-mono-num text-lg sm:text-xl font-extrabold text-white">
                    {summary.totalInvited}
                  </p>
                  <p className="text-[10px] text-sky-200/75">Referrals Joined</p>
                </div>
              </div>

              {/* Completed Ads & Tasks Card */}
              <div className="rounded-2xl p-3.5 bg-gradient-to-br from-cyan-500/15 to-blue-600/10 border border-cyan-400/35 flex flex-col justify-between space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    Activity Score
                  </span>
                  <div className="w-6 h-6 rounded-lg bg-cyan-400/20 flex items-center justify-center text-cyan-300">
                    <Play className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <p className="font-mono-num text-lg sm:text-xl font-extrabold text-white">
                    {summary.totalAdsWatched}
                  </p>
                  <p className="text-[10px] text-cyan-200/75">Completed Actions</p>
                </div>
              </div>
            </div>

            {/* Quick Actions (Message, Add Friend, Post Story) */}
            <div className="space-y-2.5 pt-2">
              {!isSelf ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMessage({
                        uid: summary.uid,
                        username: summary.username,
                        displayName: summary.displayName,
                        avatarUrl: summary.avatarUrl,
                      });
                    }}
                    className="min-h-[44px] rounded-2xl vauls-btn-primary text-white font-extrabold text-xs shadow-lg inline-flex items-center justify-center gap-1.5 transition-all"
                  >
                    <MessageCircle className="w-4 h-4 text-sky-200" />
                    <span>Message</span>
                  </button>

                  {/* Add Friend Button */}
                  {summary.friendshipStatus === 'friends' ? (
                    <div className="min-h-[44px] rounded-2xl bg-emerald-600/20 border border-emerald-400/40 text-emerald-300 font-bold text-xs inline-flex items-center justify-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-400" />
                      <span>Friends</span>
                    </div>
                  ) : summary.friendshipStatus === 'pending_sent' ? (
                    <div className="min-h-[44px] rounded-2xl bg-white/5 border border-sky-400/25 text-sky-200/75 font-semibold text-xs inline-flex items-center justify-center gap-1.5">
                      <Clock className="w-4 h-4 text-sky-300" />
                      <span>Request Sent</span>
                    </div>
                  ) : summary.friendshipStatus === 'pending_received' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (summary.friendRequestId) {
                          await respondToFriendRequest(summary.friendRequestId, 'confirm');
                          setSummary((prev) => (prev ? { ...prev, friendshipStatus: 'friends' } : null));
                          pushToast('success', 'Friend Confirmed', `You and @${summary.username} are now friends.`);
                        }
                      }}
                      className="min-h-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all shadow"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Confirm Friend</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await sendFriendRequest(summary.uid);
                          setSummary((prev) => (prev ? { ...prev, friendshipStatus: 'pending_sent' } : null));
                          pushToast('success', 'Friend Request Sent', `Request sent to @${summary.username}.`);
                        } catch (err) {
                          pushToast('error', 'Request Failed', err instanceof Error ? err.message : 'Unable to send request.');
                        }
                      }}
                      className="min-h-[44px] rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow transition-all"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Add Friend</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={generatingAvatar}
                    onClick={async () => {
                      if (!firebaseUser || generatingAvatar) return;
                      setGeneratingAvatar(true);
                      try {
                        const displayName = (summary.displayName || summary.username || 'Member').trim();
                        const generated = generateProfessionalProfileAvatar({
                          fullName: displayName,
                          username: summary.username,
                        });
                        await updateUserProfileAndAvatar({
                          uid: firebaseUser.uid,
                          fullName: displayName.length >= 2 ? displayName : 'BlowBot Member',
                          avatarUrl: generated.dataUrl,
                        });
                        setSummary((prev) =>
                          prev ? { ...prev, avatarUrl: generated.dataUrl } : prev
                        );
                        pushToast(
                          'success',
                          'Profile Auto-Generated!',
                          `Applied "${generated.styleName}" professional profile avatar.`
                        );
                      } catch (err) {
                        pushToast('error', 'Auto Generate Failed', parseUserFriendlyError(err));
                      } finally {
                        setGeneratingAvatar(false);
                      }
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-[0_6px_20px_rgba(251,191,36,0.3)] inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                  >
                    <AutoAvatarIcon className="w-4 h-4 shrink-0" />
                    <span>{generatingAvatar ? 'Generating Profile...' : 'Auto Generate Profile'}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreateStory();
                      }}
                      className={`min-h-[44px] rounded-2xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 border border-sky-300/35 text-white font-bold text-xs shadow-[0_0_20px_rgba(56,189,248,0.4)] inline-flex items-center justify-center gap-1.5 transition-all ${
                        summary.hasActiveStory && summary.activeStory ? '' : 'col-span-2'
                      }`}
                    >
                      <StoryCreateIcon className="w-4 h-4 shrink-0" />
                      <span>{summary.hasActiveStory ? 'Update Story' : 'Post Story'}</span>
                    </button>

                    {summary.hasActiveStory && summary.activeStory && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenStory(summary.activeStory!);
                        }}
                        className="min-h-[44px] rounded-2xl vauls-card hover:bg-[#072b8f]/45 border-sky-400/40 text-sky-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all"
                      >
                        <Eye className="w-4 h-4 text-sky-400" />
                        <span>View Story</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
