import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  Trash2,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { formatTimeAgo, formatUsd } from '../lib/format';
import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/vaulsService';
import { AppView, type NotificationDoc } from '../types/vauls';

function getClearedStorageKey(uid?: string | null): string {
  return `grindbot_cleared_notifs_${uid || 'guest'}`;
}

function readClearedNotifIds(uid?: string | null): string[] {
  try {
    const raw = localStorage.getItem(getClearedStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function Notification3DBadgeIcon({ item }: { item: NotificationDoc }) {
  const isGold =
    item.type === 'welcome_spin' ||
    item.type === 'daily_spin_cash' ||
    item.type === 'daily_bonus' ||
    item.type === 'leaderboard_prize';
  const isError = item.type === 'task_rejected' || item.type === 'withdrawal_rejected';
  const isSuccess =
    item.type === 'task_approved' ||
    item.type === 'withdrawal_approved' ||
    item.type === 'welcome_tokens' ||
    item.type === 'daily_spin_tokens';

  return (
    <div
      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(6,36,125,0.22)] border ${
        isError
          ? 'bg-gradient-to-br from-rose-500 to-rose-700 border-rose-200/70'
          : isGold
          ? 'bg-gradient-to-br from-amber-400 via-yellow-500 to-orange-500 border-amber-100/80'
          : isSuccess
          ? 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-700 border-sky-200/80'
          : 'bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#041963] border-sky-300/75'
      }`}
    >
      {isError ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.9" />
          <path d="M9 9L15 15M15 9L9 15" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      ) : isGold ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <path
            d="M12 3L14.4 8.2L20 9L16 12.9L17 18.5L12 15.8L7 18.5L8 12.9L4 9L9.6 8.2L12 3Z"
            fill="#FFFFFF"
            stroke="#FEF9C3"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      ) : item.type === 'referral' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <circle cx="9.5" cy="9" r="3.2" fill="#FFFFFF" />
          <path d="M4.5 18C5.2 14.8 7.2 13.4 9.5 13.4C11.8 13.4 13.8 14.8 14.5 18" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          <circle cx="16.8" cy="10" r="2.2" fill="#BAE6FD" />
          <path d="M15.5 14.5C17.5 14.8 19 16 19.5 17.8" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      ) : item.type === 'shop_redemption' || item.type === 'shop_status' ? (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <rect x="7" y="3.5" width="10" height="17" rx="2.4" fill="#FFFFFF" fillOpacity="0.22" stroke="#FFFFFF" strokeWidth="1.9" />
          <circle cx="12" cy="17.2" r="1" fill="#FFFFFF" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <path
            d="M12 4C8.9 4 6.5 6.4 6.5 9.5V13.8L4.8 16.2C4.4 16.8 4.8 17.5 5.5 17.5H18.5C19.2 17.5 19.6 16.8 19.2 16.2L17.5 13.8V9.5C17.5 6.4 15.1 4 12 4Z"
            fill="#FFFFFF"
            fillOpacity="0.24"
            stroke="#FFFFFF"
            strokeWidth="1.8"
          />
          <path d="M10 18.5C10.5 19.6 11.2 20 12 20C12.8 20 13.5 19.6 14 18.5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

export function NotificationsView() {
  const {
    firebaseUser,
    notifications,
    setActiveView,
    pushToast,
  } = useVauls();

  const [clearedIds, setClearedIds] = useState<string[]>(() =>
    readClearedNotifIds(firebaseUser?.uid)
  );
  const [busyAction, setBusyAction] = useState<'read' | 'clear' | null>(null);

  useEffect(() => {
    setClearedIds(readClearedNotifIds(firebaseUser?.uid));
  }, [firebaseUser?.uid]);

  const visibleNotifications = useMemo(() => {
    const clearedSet = new Set(clearedIds);
    return notifications.filter((n) => !clearedSet.has(n.notifId));
  }, [notifications, clearedIds]);

  const unreadVisibleIds = useMemo(
    () => visibleNotifications.filter((n) => !n.isRead).map((n) => n.notifId),
    [visibleNotifications]
  );

  const handleMarkAllRead = async () => {
    if (unreadVisibleIds.length === 0 || busyAction) return;
    setBusyAction('read');
    try {
      await markAllNotificationsAsRead(unreadVisibleIds);
      pushToast('success', 'All Marked as Read', 'All notifications are now marked as read.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearAll = async () => {
    if (visibleNotifications.length === 0 || busyAction) return;
    setBusyAction('clear');
    try {
      const allVisibleIds = visibleNotifications.map((n) => n.notifId);
      const merged = Array.from(new Set([...clearedIds, ...allVisibleIds]));
      try {
        localStorage.setItem(getClearedStorageKey(firebaseUser?.uid), JSON.stringify(merged));
      } catch {
        // Ignore storage restrictions
      }
      setClearedIds(merged);
      if (unreadVisibleIds.length > 0) {
        await markAllNotificationsAsRead(unreadVisibleIds);
      }
      pushToast('info', 'Notifications Cleared', 'Your notification feed has been cleared.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden min-h-[calc(100vh-5.5rem)]">
      <div className="max-w-xl mx-auto space-y-4 relative z-10">
        {/* Header Bar matching Me section */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <button
            type="button"
            onClick={() => setActiveView(AppView.HOME)}
            className="min-h-[42px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/45 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_4px_14px_rgba(3,24,94,0.3)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white/18 border border-sky-200/60 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.45)] shrink-0">
              <Bell className="w-4.5 h-4.5 text-white grindbot-bell-ring" />
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black tracking-tight text-[#081a36] truncate">
              Notifications
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveView(AppView.SETTINGS)}
            className="min-h-[40px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-sky-200/45 text-xs font-bold text-white transition-colors shrink-0"
          >
            Me
          </button>
        </div>

        {/* Summary & Quick Action Pill Banner */}
        <div className="vauls-me-user-card rounded-[24px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200/85">
              BlowBot Alert Center
            </p>
            <p className="font-display text-lg sm:text-xl font-extrabold text-white mt-0.5">
              {unreadVisibleIds.length > 0
                ? `${unreadVisibleIds.length} Unread Update${unreadVisibleIds.length === 1 ? '' : 's'}`
                : 'You are all caught up'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={unreadVisibleIds.length === 0 || busyAction !== null}
              onClick={() => void handleMarkAllRead()}
              className="min-h-[38px] px-3.5 rounded-full bg-white text-[#08349D] hover:bg-sky-50 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-transform active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark as Read</span>
            </button>
            <button
              type="button"
              disabled={visibleNotifications.length === 0 || busyAction !== null}
              onClick={() => void handleClearAll()}
              className="min-h-[38px] px-3.5 rounded-full bg-sky-500/25 hover:bg-sky-500/40 border border-sky-200/55 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-transform active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        {/* Section Tab + Frosted White Glassmorphism Notification Cards */}
        <div>
          <div className="vauls-me-section-tab inline-flex items-center px-4 py-1 rounded-t-xl">
            <span className="text-[11px] font-black italic tracking-wider text-white uppercase">
              RECENT ALERTS ({visibleNotifications.length})
            </span>
          </div>

          <div className="space-y-2.5 pt-2">
            {visibleNotifications.length === 0 ? (
              <div className="vauls-me-glass-card rounded-[24px] py-14 px-6 text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2563EB] to-[#041963] mx-auto flex items-center justify-center text-white shadow-[0_8px_22px_rgba(37,99,235,0.38)]">
                  <Bell className="w-8 h-8 grindbot-bell-ring" />
                </div>
                <p className="font-display text-base sm:text-lg font-extrabold text-[#062472]">
                  No notifications right now
                </p>
                <p className="text-xs sm:text-sm text-[#1E3A8A]/80 max-w-xs mx-auto leading-relaxed">
                  Daily Spin rewards, task approvals, shop updates, and referral bonuses will appear here.
                </p>
              </div>
            ) : (
              visibleNotifications.map((item, idx) => {
                const isTokenBonus =
                  item.type === 'welcome_tokens' || item.type === 'daily_spin_tokens';
                const referralAdsMatch =
                  item.type === 'referral'
                    ? `${item.title} ${item.message}`.match(/\+(\d+)\s+Watch\s+Ads?/i)
                    : null;
                const referralAdsCount = referralAdsMatch ? Number(referralAdsMatch[1]) : 0;

                return (
                  <button
                    key={item.notifId}
                    type="button"
                    onClick={() => {
                      if (!item.isRead) {
                        void markNotificationAsRead(item.notifId);
                      }
                    }}
                    style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
                    className={`w-full text-left rounded-[22px] p-4 flex items-start gap-3.5 transition-all grindbot-page-enter ${
                      item.isRead
                        ? 'vauls-me-glass-card opacity-85 hover:opacity-100'
                        : 'vauls-me-glass-unread'
                    }`}
                  >
                    <Notification3DBadgeIcon item={item} />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {!item.isRead && (
                            <span
                              aria-label="Unread notification"
                              className="w-2.5 h-2.5 rounded-full bg-sky-500 shadow-[0_0_10px_rgba(14,165,233,0.95)] shrink-0"
                            />
                          )}
                          <p className="font-display text-sm sm:text-[15px] font-extrabold text-[#062472] truncate">
                            {item.title}
                          </p>
                        </div>

                        {isTokenBonus ? (
                          <span className="font-mono-num text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
                            +5 Tokens
                          </span>
                        ) : item.type === 'referral' &&
                          (item.amountCents > 0 || referralAdsCount > 0) ? (
                          <div className="text-right shrink-0 leading-tight">
                            {item.amountCents > 0 && (
                              <span className="block font-mono-num text-xs font-extrabold text-[#08349D]">
                                +{formatUsd(item.amountCents)}
                              </span>
                            )}
                            {referralAdsCount > 0 && (
                              <span className="block font-mono-num text-[11px] font-bold text-emerald-700">
                                +{referralAdsCount} {referralAdsCount === 1 ? 'Token' : 'Tokens'}
                              </span>
                            )}
                          </div>
                        ) : item.amountCents > 0 ? (
                          <span className="font-mono-num text-xs font-extrabold text-[#08349D] bg-sky-100 px-2.5 py-0.5 rounded-full shrink-0">
                            {formatUsd(item.amountCents)}
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs sm:text-[13px] text-[#1E3A8A]/90 leading-relaxed">
                        {item.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] font-semibold text-[#3B82F6]">
                          {formatTimeAgo(item.createdAt)}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            item.isRead
                              ? 'bg-blue-100/70 text-[#1D4ED8]/75'
                              : 'bg-[#0B41B8] text-white shadow-[0_0_10px_rgba(37,99,235,0.4)]'
                          }`}
                        >
                          {item.isRead ? 'Read' : 'New · Tap to read'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
