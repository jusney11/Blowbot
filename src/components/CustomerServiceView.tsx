import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Headset,
  Loader2,
  RotateCcw,
  SendHorizontal,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { parseUserFriendlyError } from '../lib/format';
import {
  clearCustomerServiceHistory,
  fetchCustomerServiceHistory,
  sendCustomerServiceMessage,
  sendGuestCustomerServiceMessage,
} from '../services/vaulsService';
import { AppView, type CustomerServiceMessage } from '../types/vauls';

interface CustomerServicePanelProps {
  mode: 'authenticated' | 'guest';
  onClose?: () => void;
  showBackButton?: boolean;
  onBack?: () => void;
}

function formatBubbleTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return new Date(ms).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function SupportTypingBubble() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-end gap-2.5 max-w-[85%] sm:max-w-[76%]"
    >
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2563EB] to-[#061D6B] border border-cyan-300/45 flex items-center justify-center text-cyan-300 shrink-0 shadow-sm">
        <Headset className="w-4 h-4" />
      </div>
      <div className="rounded-2xl rounded-bl-md bg-white text-[#072060] border border-sky-200/80 px-4 py-3 shadow-md flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-[#2563EB] animate-bounce [animation-delay:-0.28s]" />
        <span className="w-2 h-2 rounded-full bg-[#0EA5E9] animate-bounce [animation-delay:-0.14s]" />
        <span className="w-2 h-2 rounded-full bg-[#06B6D4] animate-bounce" />
      </div>
    </motion.div>
  );
}

export function CustomerServiceChatPanel({
  mode,
  onClose,
  showBackButton = false,
  onBack,
}: CustomerServicePanelProps) {
  const { firebaseUser, userDoc } = useVauls();
  const currentUid = firebaseUser?.uid || '';

  const [messages, setMessages] = useState<CustomerServiceMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(mode === 'authenticated');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<{ text: string; message: string } | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [escalationRequested, setEscalationRequested] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeUidRef = useRef<string>(currentUid);
  activeUidRef.current = currentUid;

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const loadHistory = useCallback(
    async (silent = false) => {
      if (mode !== 'authenticated' || !currentUid) {
        setMessages([]);
        setLoadingHistory(false);
        return;
      }
      if (!silent) {
        setLoadingHistory(true);
      }
      setHistoryError(null);
      try {
        const res = await fetchCustomerServiceHistory();
        if (activeUidRef.current !== currentUid) return;
        setMessages(res.messages);
        setEscalationRequested(Boolean(res.thread?.escalationRequested));
      } catch (err) {
        if (!silent) {
          setHistoryError(parseUserFriendlyError(err));
        }
      } finally {
        if (!silent) {
          setLoadingHistory(false);
        }
      }
    },
    [mode, currentUid]
  );

  // Separate conversation state strictly per user account
  useEffect(() => {
    setMessages([]);
    setSendError(null);
    setConfirmClearOpen(false);
    setEscalationRequested(false);
    if (mode === 'authenticated' && currentUid) {
      void loadHistory(false);
    } else {
      setLoadingHistory(false);
    }
  }, [mode, currentUid, loadHistory]);

  // Periodic background sync for real-time updates across tabs/devices
  useEffect(() => {
    if (mode !== 'authenticated' || !currentUid) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !sending) {
        void loadHistory(true);
      }
    }, 12_000);
    return () => window.clearInterval(intervalId);
  }, [mode, currentUid, sending, loadHistory]);

  useEffect(() => {
    scrollToBottom(messages.length > 0);
  }, [messages.length, sending, scrollToBottom]);

  // Auto-resize textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [inputText]);

  const handleSend = useCallback(
    async (overrideText?: string) => {
      const trimmed = (overrideText ?? inputText).trim();
      if (!trimmed || sending) return;

      setSendError(null);
      setSending(true);
      if (!overrideText) {
        setInputText('');
      }

      const optimisticUserMsg: CustomerServiceMessage = {
        msgId: `temp_${Date.now()}`,
        uid: currentUid || 'guest',
        role: 'user',
        content: trimmed,
        topicTag: 'general',
        needsAdminReview: false,
        createdAtMs: Date.now(),
      };

      const prevSnapshot = messages;
      setMessages((prev) => [...prev, optimisticUserMsg]);

      try {
        if (mode === 'authenticated') {
          const res = await sendCustomerServiceMessage(trimmed);
          setMessages((prev) => [
            ...prev.filter((m) => m.msgId !== optimisticUserMsg.msgId),
            res.userMessage,
            res.agentMessage,
          ]);
          if (res.escalationRequested) {
            setEscalationRequested(true);
          }
        } else {
          const guestRes = await sendGuestCustomerServiceMessage(
            trimmed,
            prevSnapshot.map((m) => ({ role: m.role, content: m.content }))
          );
          const agentReply: CustomerServiceMessage = {
            msgId: `ga_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            uid: 'guest',
            role: 'agent',
            content: guestRes.reply,
            topicTag: guestRes.topicTag,
            needsAdminReview: guestRes.needsAdminReview,
            createdAtMs: Date.now(),
          };
          setMessages((prev) => [...prev, agentReply]);
          if (guestRes.needsAdminReview) {
            setEscalationRequested(true);
          }
        }
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.msgId !== optimisticUserMsg.msgId));
        setSendError({
          text: parseUserFriendlyError(err),
          message: trimmed,
        });
      } finally {
        setSending(false);
      }
    },
    [inputText, sending, currentUid, messages, mode]
  );

  const handleConfirmClear = useCallback(async () => {
    if (clearing) return;
    if (mode === 'guest') {
      setMessages([]);
      setConfirmClearOpen(false);
      setEscalationRequested(false);
      setSendError(null);
      return;
    }

    setClearing(true);
    try {
      await clearCustomerServiceHistory();
      setMessages([]);
      setConfirmClearOpen(false);
      setEscalationRequested(false);
      setSendError(null);
    } catch (err) {
      setSendError({
        text: parseUserFriendlyError(err),
        message: '',
      });
    } finally {
      setClearing(false);
    }
  }, [clearing, mode]);

  // Auto-focus chat input when ready so the user can type immediately
  useEffect(() => {
    if (!loadingHistory) {
      const id = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(id);
    }
  }, [loadingHistory]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 rounded-[26px] overflow-hidden border border-cyan-300/35 bg-gradient-to-b from-[#041B6B] via-[#03134E] to-[#020A2C] shadow-[0_18px_50px_rgba(2,10,45,0.65)]">
      {/* Top Customer Service Header */}
      <header className="shrink-0 px-4 sm:px-5 py-3.5 bg-[#031659]/95 border-b border-cyan-300/25 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {showBackButton && onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/18 border border-sky-300/25 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#0EA5E9] to-[#06B6D4] p-[1.5px] shadow-[0_0_20px_rgba(56,189,248,0.4)] shrink-0">
            <div className="w-full h-full rounded-[14px] bg-[#04185D] flex items-center justify-center text-cyan-300">
              <Headset className="w-5 h-5" />
            </div>
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#031659]"
            />
          </div>

          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
              BlowBot Customer Service
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-cyan-200/90">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-semibold text-emerald-300">Online</span>
              <span aria-hidden="true" className="text-sky-300/50">·</span>
              <span className="truncate">
                {userDoc?.username ? `Support for @${userDoc.username}` : '24/7 Live Support Desk'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {messages.length > 0 && !confirmClearOpen && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              aria-label="Start new conversation"
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-sky-300/25 text-xs font-semibold text-sky-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Customer Service"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 border border-sky-300/25 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </header>

      {/* Inline New Chat Confirmation Bar (No window.confirm) */}
      <AnimatePresence>
        {confirmClearOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="shrink-0 bg-[#07268A] border-b border-cyan-300/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
          >
            <span className="text-sky-100 font-medium">
              Clear this conversation and start fresh?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                disabled={clearing}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClear()}
                disabled={clearing}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold cursor-pointer inline-flex items-center gap-1"
              >
                {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Confirm</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Optional Escalation Notice Banner when Administrator Review is Active */}
      {escalationRequested && (
        <div className="shrink-0 bg-amber-400/15 border-b border-amber-300/30 px-4 py-2 flex items-center gap-2 text-xs text-amber-100">
          <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            This thread includes an item flagged for administrator review using your account records.
          </span>
        </div>
      )}

      {/* Scrollable Chat History Area */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-4"
      >
        {loadingHistory ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[240px] gap-3 text-sky-200">
            <Loader2 className="w-7 h-7 animate-spin text-cyan-300" />
            <p className="text-xs font-medium">Loading your support conversation...</p>
          </div>
        ) : historyError ? (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-300/35 p-4 text-center space-y-3 my-8 max-w-sm mx-auto">
            <AlertCircle className="w-6 h-6 text-rose-300 mx-auto" />
            <p className="text-xs text-rose-100 leading-relaxed">{historyError}</p>
            <button
              type="button"
              onClick={() => void loadHistory(false)}
              className="px-4 py-2 rounded-xl bg-white text-[#072060] text-xs font-bold cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="space-y-3.5 pb-2">
            {/* Natural Support Greeting Bubble — ready for direct conversation */}
            <div className="flex justify-start items-end gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2563EB] to-[#061D6B] border border-cyan-300/45 flex items-center justify-center text-cyan-300 shrink-0 shadow-sm mb-1">
                <Headset className="w-4 h-4" />
              </div>
              <div className="max-w-[84%] sm:max-w-[75%] rounded-2xl rounded-bl-md bg-white text-[#072060] border border-sky-200/90 px-4 py-3 shadow-[0_8px_22px_rgba(2,10,41,0.3)]">
                <p className="text-[13.5px] sm:text-sm leading-relaxed">
                  {mode === 'authenticated'
                    ? `Hi${userDoc?.fullName ? ` ${userDoc.fullName.split(' ')[0]}` : ''}, welcome to BlowBot Customer Service. How can I help you today? Just type your message below in English, Tagalog, or Taglish.`
                    : 'Welcome to BlowBot Customer Service. Type your question below in English, Tagalog, or Taglish and we will assist you right away.'}
                </p>
                <p className="mt-1 text-[10px] font-medium text-emerald-600 text-right">
                  Online now
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5 pb-2">
            <AnimatePresence initial={false}>
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.msgId}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start items-end gap-2.5'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2563EB] to-[#061D6B] border border-cyan-300/45 flex items-center justify-center text-cyan-300 shrink-0 shadow-sm mb-1">
                        <Headset className="w-4 h-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[84%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 sm:py-3 ${
                        isUser
                          ? 'rounded-br-md bg-gradient-to-br from-[#1346CA] to-[#071D6B] text-white border border-cyan-300/40 shadow-[0_8px_22px_rgba(14,165,233,0.22)]'
                          : 'rounded-bl-md bg-white text-[#072060] border border-sky-200/90 shadow-[0_8px_22px_rgba(2,10,41,0.3)]'
                      }`}
                    >
                      <p className="text-[13.5px] sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>

                      {!isUser && msg.needsAdminReview && (
                        <div className="mt-2 pt-1.5 border-t border-blue-900/10 flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8]">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Noted for administrator assistance</span>
                        </div>
                      )}

                      <p
                        className={`mt-1 text-[10px] font-medium tabular-nums text-right ${
                          isUser ? 'text-cyan-200/75' : 'text-slate-400'
                        }`}
                      >
                        {formatBubbleTime(msg.createdAtMs)}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            <AnimatePresence>{sending && <SupportTypingBubble />}</AnimatePresence>
          </div>
        )}
      </div>

      {/* Inline Send Error Banner with Retry */}
      <AnimatePresence>
        {sendError && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="shrink-0 mx-3.5 mb-2 rounded-xl bg-rose-500/20 border border-rose-300/45 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-rose-100"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              <span className="truncate">{sendError.text}</span>
            </div>
            {sendError.message && (
              <button
                type="button"
                onClick={() => void handleSend(sendError.message)}
                className="px-3 py-1 rounded-lg bg-white text-rose-700 font-extrabold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modern Message Composer */}
      <footer className="shrink-0 p-3 sm:p-4 bg-[#031450]/95 border-t border-cyan-300/25">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-end gap-2.5 rounded-2xl bg-[#020B30] border border-cyan-300/35 focus-within:border-cyan-300 focus-within:shadow-[0_0_20px_rgba(56,189,248,0.28)] px-3 py-2 transition-all"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={mode === 'authenticated' ? 1500 : 1000}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write your question or concern..."
            aria-label="Message Customer Service"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-sky-200/50 resize-none focus:outline-none py-2 max-h-[120px] leading-snug"
          />

          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            aria-label="Send message"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-gradient-to-br from-[#38BDF8] via-[#0EA5E9] to-[#2563EB] hover:from-[#7DD3FC] hover:to-[#3B82F6] disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 flex items-center justify-center shadow-[0_6px_18px_rgba(14,165,233,0.4)] transition-all active:scale-95 shrink-0 cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-5 h-5 animate-spin text-white" />
            ) : (
              <SendHorizontal className="w-5 h-5 text-slate-950" />
            )}
          </button>
        </form>
      </footer>
    </div>
  );
}

export function CustomerServiceView() {
  const { setActiveView } = useVauls();

  return (
    <div className="max-w-3xl mx-auto h-[calc(100dvh-118px)] lg:h-[calc(100dvh-64px)] min-h-[460px] flex flex-col">
      <CustomerServiceChatPanel
        mode="authenticated"
        showBackButton
        onBack={() => setActiveView(AppView.SETTINGS)}
      />
    </div>
  );
}

export function GuestCustomerServiceModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[140] bg-[#020A29]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="BlowBot Customer Service"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-[min(86dvh,640px)] flex flex-col"
          >
            <CustomerServiceChatPanel mode="guest" onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
