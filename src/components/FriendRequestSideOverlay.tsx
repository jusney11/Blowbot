import React, { useEffect, useRef, useState } from 'react';
import { Check, UserPlus, X } from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  fetchPendingFriendRequests,
  respondToFriendRequest,
} from '../services/vaulsService';
import type { FriendRequestDoc } from '../types/vauls';

export const FriendRequestSideOverlay = React.memo(function FriendRequestSideOverlay() {
  const { firebaseUser, pushToast } = useVauls();
  const [requests, setRequests] = useState<FriendRequestDoc[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const requestsSigRef = useRef('');

  useEffect(() => {
    let active = true;
    const pollRequests = async () => {
      if (!firebaseUser?.uid) {
        if (requestsSigRef.current !== '') {
          requestsSigRef.current = '';
          setRequests([]);
        }
        return;
      }
      try {
        const pending = await fetchPendingFriendRequests();
        if (!active) return;
        const sig = pending.map((r) => `${r.requestId}:${r.status || ''}`).join('|');
        if (sig !== requestsSigRef.current) {
          requestsSigRef.current = sig;
          setRequests(pending);
        }
      } catch {
        // Non-blocking
      }
    };

    void pollRequests();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollRequests();
      }
    }, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [firebaseUser?.uid]);

  if (!firebaseUser?.uid || requests.length === 0) return null;

  const handleAction = async (request: FriendRequestDoc, action: 'confirm' | 'delete') => {
    if (processingId) return;
    setProcessingId(request.requestId);
    try {
      await respondToFriendRequest(request.requestId, action);
      setRequests((prev) => {
        const next = prev.filter((r) => r.requestId !== request.requestId);
        requestsSigRef.current = next.map((r) => `${r.requestId}:${r.status || ''}`).join('|');
        return next;
      });
      if (action === 'confirm') {
        pushToast(
          'success',
          'Friend Request Accepted!',
          `You and @${request.fromUsername} are now connected as friends.`
        );
      } else {
        pushToast('info', 'Request Removed', `Declined friend request from @${request.fromUsername}.`);
      }
    } catch {
      pushToast('error', 'Action Failed', 'Could not process friend request.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div
      aria-label="Pending friend requests"
      className="fixed top-20 right-4 z-[75] max-w-sm w-[calc(100vw-2rem)] flex flex-col gap-2.5 pointer-events-auto animate-in slide-in-from-right-5 duration-300"
    >
      {requests.map((req) => {
        const initial = (req.fromUsername || req.fromDisplayName || 'U')[0]?.toUpperCase() || 'U';

        return (
          <div
            key={req.requestId}
            className="vauls-card rounded-2xl p-4 shadow-2xl border-sky-400/40 bg-[#041963] space-y-3"
          >
            <div className="flex items-center gap-3">
              {req.fromAvatarUrl ? (
                <img
                  src={req.fromAvatarUrl}
                  alt={`${req.fromUsername} avatar`}
                  className="w-11 h-11 rounded-full object-cover ring-2 ring-sky-400/60 bg-[#031347] shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-600 to-sky-700 ring-2 ring-sky-400/60 flex items-center justify-center font-display font-bold text-white text-sm shrink-0">
                  {initial}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-sky-300" />
                  <span className="text-[10px] uppercase font-bold tracking-wider text-sky-300">
                    Friend Request
                  </span>
                </div>
                <p className="text-sm font-bold text-white truncate">
                  {req.fromDisplayName || req.fromUsername}
                </p>
                <p className="text-xs text-sky-100/75 truncate">
                  @{req.fromUsername} sent you a request
                </p>
              </div>
            </div>

            {/* Action Buttons: Confirm or Delete */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={processingId === req.requestId}
                onClick={() => void handleAction(req, 'confirm')}
                className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow transition-colors disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm</span>
              </button>

              <button
                type="button"
                disabled={processingId === req.requestId}
                onClick={() => void handleAction(req, 'delete')}
                className="py-2 px-3 rounded-xl bg-white/10 hover:bg-rose-600/40 text-rose-200 hover:text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
});
