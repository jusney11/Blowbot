import React from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Gift,
  Megaphone,
  Play,
  Sparkles,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  formatTimeAgo,
  formatUsd,
} from '../lib/format';
import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/vaulsService';
import type { NotificationDoc } from '../types/vauls';

function getNotificationIcon(item: NotificationDoc) {
  switch (item.type) {
    case 'watch_ad':
      return { Icon: Play, cls: 'bg-sky-500/20 text-sky-200 border-sky-300/40' };
    case 'welcome_tokens':
    case 'daily_spin_tokens':
      return { Icon: Gift, cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' };
    case 'welcome_spin':
    case 'daily_spin_cash':
      return { Icon: Sparkles, cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40' };
    case 'daily_bonus':
      return { Icon: Gift, cls: 'bg-amber-500/20 text-amber-300 border-amber-400/35' };
    case 'referral':
      return { Icon: Users, cls: 'bg-blue-600/25 text-sky-200 border-sky-300/40' };
    case 'task_approved':
      return { Icon: CheckCircle2, cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' };
    case 'task_rejected':
    case 'withdrawal_rejected':
      return { Icon: XCircle, cls: 'bg-rose-500/20 text-rose-300 border-rose-400/35' };
    case 'withdrawal_approved':
      return { Icon: Wallet, cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' };
    default:
      return { Icon: Megaphone, cls: 'bg-sky-500/20 text-sky-200 border-sky-300/40' };
  }
}

export function NotificationsDrawer() {
  const {
    notifications,
    unreadCount,
    notificationsOpen,
    setNotificationsOpen,
  } = useVauls();

  if (!notificationsOpen) return null;

  const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.notifId);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex justify-end vauls-gpu-layer">
      <div className="w-full max-w-md h-full vauls-card border-l border-sky-300/30 flex flex-col">
        <div className="px-5 py-4 border-b border-sky-300/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-sky-300 grindbot-bell-ring" />
            <h2 className="font-display text-lg font-bold text-white">Notifications</h2>
            {unreadCount > 0 && (
              <span className="font-mono-num text-xs font-bold text-amber-300">
                · {unreadCount} unread
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsAsRead(unreadIds)}
                className="min-h-[38px] px-3 rounded-xl bg-sky-500/20 border border-sky-300/35 text-xs font-semibold text-sky-100 hover:text-white inline-flex items-center gap-1.5"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark read</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotificationsOpen(false)}
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-sky-100 hover:text-white"
              aria-label="Close notifications"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-sky-300/15 px-5">
          {notifications.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Bell className="w-10 h-10 text-sky-300/60 mx-auto" />
              <p className="text-sm font-semibold text-white">All caught up!</p>
              <p className="text-xs text-sky-100/70">
                Rewards, Lucky Spin wins, task reviews, and withdrawal updates appear here.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const { Icon, cls } = getNotificationIcon(item);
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
                  className={`w-full py-4 text-left flex items-start gap-3.5 transition-opacity ${
                    item.isRead ? 'opacity-70' : 'opacity-100'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${cls}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-white truncate">{item.title}</p>
                      {isTokenBonus ? (
                        <span className="font-mono-num text-xs font-extrabold text-emerald-300 shrink-0">
                          +5 Tokens
                        </span>
                      ) : item.type === 'referral' && (item.amountCents > 0 || referralAdsCount > 0) ? (
                        <div className="text-right shrink-0 leading-tight">
                          {item.amountCents > 0 && (
                            <span className="block font-mono-num text-xs font-extrabold text-amber-300">
                              +{formatUsd(item.amountCents)}
                            </span>
                          )}
                          {referralAdsCount > 0 && (
                            <span className="block font-mono-num text-[11px] font-extrabold text-emerald-300">
                              +{referralAdsCount} {referralAdsCount === 1 ? 'Token' : 'Tokens'}
                            </span>
                          )}
                        </div>
                      ) : item.amountCents > 0 ? (
                        <span className="font-mono-num text-xs font-extrabold text-amber-300 shrink-0">
                          {formatUsd(item.amountCents)}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-sky-100/80 mt-0.5 leading-relaxed">
                      {item.message}
                    </p>
                    <p className="text-[11px] text-sky-200/60 mt-1">
                      {formatTimeAgo(item.createdAt)}
                      {!item.isRead ? ' · Unread' : ''}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
