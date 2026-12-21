import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { fetchMessagesInbox, type MessagesInboxResponse } from '../services/vaulsService';
import type { UserStoryDoc } from '../types/vauls';

interface FloatingChatHeadsProps {
  onOpenChat: (user: {
    uid: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    hasActiveStory?: boolean;
    activeStory?: UserStoryDoc | null;
  }) => void;
  refreshTrigger?: number;
}

export const FloatingChatHeads = React.memo(function FloatingChatHeads({
  onOpenChat,
  refreshTrigger = 0,
}: FloatingChatHeadsProps) {
  const { firebaseUser } = useVauls();
  const [unreadSenders, setUnreadSenders] = useState<MessagesInboxResponse['unreadSenders']>([]);
  const [dismissedUids, setDismissedUids] = useState<Set<string>>(new Set());
  const sendersSigRef = useRef('');

  useEffect(() => {
    let active = true;
    const pollInbox = async () => {
      if (!firebaseUser?.uid) {
        if (sendersSigRef.current !== '') {
          sendersSigRef.current = '';
          setUnreadSenders([]);
        }
        return;
      }
      try {
        const inbox = await fetchMessagesInbox();
        if (!active) return;
        const sig = inbox.unreadSenders
          .map(
            (s) =>
              `${s.senderUid}:${s.unreadCount}:${s.lastMessageText.slice(0, 20)}:${s.hasActiveStory ? 1 : 0}`
          )
          .join('|');
        if (sig !== sendersSigRef.current) {
          sendersSigRef.current = sig;
          setUnreadSenders(inbox.unreadSenders);
        }
      } catch {
        // Non-blocking
      }
    };

    void pollInbox();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollInbox();
      }
    }, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [firebaseUser?.uid, refreshTrigger]);

  if (!firebaseUser?.uid || unreadSenders.length === 0) return null;

  // Filter out temporarily dismissed heads (clears when new unread count changes)
  const visibleSenders = unreadSenders.filter((s) => !dismissedUids.has(s.senderUid));
  if (visibleSenders.length === 0) return null;

  return (
    <div
      aria-label="New direct messages"
      className="fixed bottom-20 lg:bottom-6 left-4 z-50 flex items-center gap-3 pointer-events-auto animate-in slide-in-from-bottom-5 duration-300"
    >
      {visibleSenders.map((sender) => {
        const initial = (sender.senderUsername || sender.senderDisplayName || 'U')[0]?.toUpperCase() || 'U';

        return (
          <div key={sender.senderUid} className="relative group">
            {/* Tooltip / Speech preview */}
            <div className="absolute -top-12 left-0 bg-[#041963] border border-sky-400/50 rounded-xl px-2.5 py-1 text-xs text-white shadow-xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-sky-300" />
              <span>
                <strong className="text-sky-200">@{sender.senderUsername}</strong>: {sender.lastMessageText.slice(0, 24)}...
              </span>
            </div>

            {/* Circular Profile Avatar Button */}
            <button
              type="button"
              onClick={() => {
                onOpenChat({
                  uid: sender.senderUid,
                  username: sender.senderUsername,
                  displayName: sender.senderDisplayName,
                  avatarUrl: sender.senderAvatarUrl,
                  hasActiveStory: sender.hasActiveStory,
                  activeStory: sender.activeStory,
                });
              }}
              className="relative focus:outline-none focus:scale-105 active:scale-95 transition-transform"
            >
              {sender.senderAvatarUrl ? (
                <img
                  src={sender.senderAvatarUrl}
                  alt={`${sender.senderUsername} profile`}
                  className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full object-cover shadow-2xl bg-[#041963] ${
                    sender.hasActiveStory
                      ? 'ring-[3px] ring-sky-400 ring-offset-2 ring-offset-[#03113F] shadow-[0_0_20px_rgba(56,189,248,0.7)]'
                      : 'ring-2 ring-sky-400/60'
                  }`}
                />
              ) : (
                <div
                  className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center font-display font-extrabold text-white text-base shadow-2xl ${
                    sender.hasActiveStory
                      ? 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-700 ring-[3px] ring-sky-400 ring-offset-2 ring-offset-[#03113F] shadow-[0_0_20px_rgba(56,189,248,0.7)]'
                      : 'bg-gradient-to-br from-blue-600 to-sky-800 ring-2 ring-sky-400/60'
                  }`}
                >
                  {initial}
                </div>
              )}

              {/* Unread indicator badge */}
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 border-2 border-[#03113F] flex items-center justify-center text-[10px] font-black text-white shadow-[0_0_12px_rgba(244,63,94,0.9)]">
                {sender.unreadCount > 9 ? '9+' : sender.unreadCount}
              </span>
            </button>

            {/* Quick Dismiss 'x' button on hover */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDismissedUids((prev) => new Set(prev).add(sender.senderUid));
              }}
              aria-label="Dismiss chat head"
              className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-black/80 hover:bg-black text-white/80 hover:text-white text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/20"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
});
