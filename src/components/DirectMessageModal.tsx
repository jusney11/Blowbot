import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  CornerUpLeft,
  Heart,
  Image as ImageIcon,
  Info,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Plus,
  Send,
  Smile,
  ThumbsUp,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  X,
  Share2,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { compressImageToDataUrl } from '../lib/format';
import {
  fetchMessagesInbox,
  markDirectMessagesAsRead,
  reactToMessage,
  sendDirectMessage,
} from '../services/vaulsService';
import type { DirectMessageDoc, MessageReplySnippet, UserStoryDoc } from '../types/vauls';

interface DirectMessageModalProps {
  chatUser: {
    uid: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    hasActiveStory?: boolean;
    activeStory?: UserStoryDoc | null;
    isOnline?: boolean;
    lastActiveText?: string;
  } | null;
  onClose: () => void;
  onOpenStory?: (story: UserStoryDoc) => void;
  onMessageSent?: () => void;
}

const REACTION_EMOJIS = ['❤️', '😆', '😮', '😢', '😡', '👍'];

const QUICK_EMOJIS = [
  '❤️', '😂', '🔥', '👏', '🚀', '👍',
  '😍', '🎉', '💰', '💎', '🤑', '💯',
  '🙌', '✨', '🤝', '👑', '😎', '🙏',
];

function VoicePlayerBubble({
  audioUrl,
  durationSec,
  isMe,
}: {
  audioUrl: string;
  durationSec?: number;
  isMe: boolean;
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(audioUrl);
    audioRef.current = audio;

    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime);
    };

    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.onerror = () => {
      setIsPlaying(false);
    };

    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [audioUrl]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const totalDuration = durationSec || Math.round(audioRef.current?.duration || 0) || 1;
  const progressPercent = Math.min(100, (currentTime / totalDuration) * 100);

  const formatAudioTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="flex items-center gap-2.5 py-1 min-w-[190px] sm:min-w-[220px]">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow transition-transform active:scale-95 ${
          isMe
            ? 'bg-white text-[#0084FF] hover:bg-slate-100'
            : 'bg-[#0084FF] text-white hover:bg-blue-400'
        }`}
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="flex items-center gap-1 opacity-90">
            <Volume2 className="w-3 h-3" /> Voice clip
          </span>
          <span className="font-mono text-[10px] opacity-80">
            {isPlaying ? formatAudioTime(currentTime) : formatAudioTime(totalDuration)}
          </span>
        </div>

        <div className="w-full h-1.5 rounded-full bg-black/30 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-100 ${
              isMe ? 'bg-white' : 'bg-[#0084FF]'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function DirectMessageModal({
  chatUser,
  onClose,
  onOpenStory,
  onMessageSent,
}: DirectMessageModalProps) {
  const { firebaseUser, pushToast } = useVauls();
  const [messages, setMessages] = useState<DirectMessageDoc[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);

  // Active status state
  const [isOnlineState, setIsOnlineState] = useState<boolean>(true);
  const [lastActiveTextState, setLastActiveTextState] = useState<string>('Active now');

  // Replying state
  const [replyingTo, setReplyingTo] = useState<MessageReplySnippet | null>(null);

  // Hovered/Active reaction bar state
  const [hoveredMessageId, setHoveredMessageId] = useState<string | null>(null);

  // Call states
  const [activeCallType, setActiveCallType] = useState<'video' | 'audio' | null>(null);
  const [callStatus, setCallStatus] = useState<'calling' | 'connected' | 'ended'>('calling');
  const [callDuration, setCallDuration] = useState(0);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);

  // Video stream refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  // Load Thread & Activity Status
  const loadThread = async (isInitial = false) => {
    if (!chatUser) return;
    try {
      if (isInitial) setLoading(true);
      const inbox = await fetchMessagesInbox();
      const thread = inbox.threads.find((t) => t.otherUid === chatUser.uid);
      if (thread) {
        setMessages(thread.messages);
        if (thread.isOnline !== undefined) setIsOnlineState(thread.isOnline);
        if (thread.lastActiveText) setLastActiveTextState(thread.lastActiveText);
      } else {
        setMessages([]);
        if (chatUser.isOnline !== undefined) setIsOnlineState(chatUser.isOnline);
        if (chatUser.lastActiveText) setLastActiveTextState(chatUser.lastActiveText);
      }
      await markDirectMessagesAsRead(chatUser.uid);
    } catch {
      // Non-blocking fallback
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    if (!chatUser) return;
    if (chatUser.isOnline !== undefined) setIsOnlineState(chatUser.isOnline);
    if (chatUser.lastActiveText) setLastActiveTextState(chatUser.lastActiveText);

    void loadThread(true);
    const interval = window.setInterval(() => {
      void loadThread(false);
    }, 3500);

    return () => window.clearInterval(interval);
  }, [chatUser?.uid]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isRecording, attachedImage, replyingTo]);

  // Handle Cleanups
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      if (callTimerRef.current) window.clearInterval(callTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  if (!chatUser) return null;

  // Video & Audio Call Management
  const startCall = async (type: 'video' | 'audio') => {
    setActiveCallType(type);
    setCallStatus('calling');
    setCallDuration(0);
    setIsMicMuted(false);
    setIsVideoMuted(false);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: type === 'video',
          audio: true,
        });
        mediaStreamRef.current = stream;
        if (localVideoRef.current && type === 'video') {
          localVideoRef.current.srcObject = stream;
        }
      }
    } catch {
      // Camera/mic preview unavailable on this device
    }

    // Simulate answer after 2.5 seconds
    setTimeout(() => {
      setCallStatus('connected');
      callTimerRef.current = window.setInterval(() => {
        setCallDuration((d) => d + 1);
      }, 1000);
    }, 2500);
  };

  const endCall = () => {
    if (callTimerRef.current) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setCallStatus('ended');
    setTimeout(() => {
      setActiveCallType(null);
      setCallDuration(0);
    }, 600);
  };

  const toggleMic = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !t.enabled;
      });
      setIsMicMuted((prev) => !prev);
    }
  };

  const toggleVideo = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !t.enabled;
      });
      setIsVideoMuted((prev) => !prev);
    }
  };

  // Image Processing
  const handleImageFile = async (file?: File) => {
    if (!file) return;
    setCompressingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 900, 0.78, 150000);
      setAttachedImage(dataUrl);
    } catch (err) {
      pushToast('error', 'Upload Error', err instanceof Error ? err.message : 'Could not process photo.');
    } finally {
      setCompressingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  // Voice Recording
  const startRecording = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      pushToast('error', 'Unsupported', 'Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.start(100);
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      pushToast('error', 'Microphone Denied', 'Please grant microphone access to send a voice note.');
    }
  };

  const cancelRecording = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      mediaRecorderRef.current = null;
    }
    audioChunksRef.current = [];
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const stopAndSendRecording = async () => {
    if (!mediaRecorderRef.current || !chatUser) return;
    const finalDuration = Math.max(1, recordingSeconds);

    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    recorder.onstop = async () => {
      recorder.stream.getTracks().forEach((track) => track.stop());
      const mimeType = recorder.mimeType || 'audio/webm';
      const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });

      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Audio = reader.result as string;
        setSending(true);
        try {
          const newMsg = await sendDirectMessage({
            recipientUid: chatUser.uid,
            audioUrl: base64Audio,
            audioDurationSec: finalDuration,
            replyTo: replyingTo || undefined,
          });
          setMessages((prev) => [...prev, newMsg]);
          setReplyingTo(null);
          if (onMessageSent) onMessageSent();
        } catch {
          pushToast('error', 'Voice Note Failed', 'Could not deliver voice note.');
        } finally {
          setSending(false);
          setIsRecording(false);
          setRecordingSeconds(0);
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
        }
      };
      reader.readAsDataURL(audioBlob);
    };

    recorder.stop();
  };

  // Send Message
  const handleSend = async (overrideText?: string) => {
    const textToSend = overrideText !== undefined ? overrideText : inputText.trim();
    if ((!textToSend && !attachedImage) || sending) return;

    setSending(true);
    try {
      const newMsg = await sendDirectMessage({
        recipientUid: chatUser.uid,
        text: textToSend || undefined,
        imageUrl: attachedImage || undefined,
        replyTo: replyingTo || undefined,
      });
      setMessages((prev) => [...prev, newMsg]);
      setInputText('');
      setAttachedImage(null);
      setReplyingTo(null);
      setShowEmojis(false);
      if (onMessageSent) onMessageSent();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to deliver message.';
      pushToast('error', 'Message Error', msg);
    } finally {
      setSending(false);
    }
  };

  // Toggle Reaction on a Message
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!firebaseUser?.uid) return;
    const myUid = firebaseUser.uid;

    // Optimistically update message reactions
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.messageId !== messageId) return msg;
        const currentReactions: Record<string, string[]> = { ...(msg.reactions || {}) };
        const uidsForEmoji = currentReactions[emoji] ? [...currentReactions[emoji]] : [];
        const index = uidsForEmoji.indexOf(myUid);

        if (index >= 0) {
          uidsForEmoji.splice(index, 1);
        } else {
          uidsForEmoji.push(myUid);
        }

        if (uidsForEmoji.length === 0) {
          delete currentReactions[emoji];
        } else {
          currentReactions[emoji] = uidsForEmoji;
        }

        return { ...msg, reactions: currentReactions };
      })
    );

    setHoveredMessageId(null);
    try {
      await reactToMessage(messageId, emoji);
    } catch {
      // Reaction sync failure handled gracefully
    }
  };

  // Set reply target
  const handleStartReply = (msg: DirectMessageDoc) => {
    const isMe = msg.senderUid === firebaseUser?.uid;
    const senderName = isMe ? 'You' : msg.senderDisplayName || msg.senderUsername;
    setReplyingTo({
      messageId: msg.messageId,
      senderName,
      text: msg.text || (msg.imageUrl ? 'Photo' : 'Voice clip'),
      imageUrl: msg.imageUrl,
    });
    textInputRef.current?.focus();
  };

  const initial = (chatUser.displayName || chatUser.username || 'U')[0]?.toUpperCase() || 'U';

  const formatCallTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
    >
      {/* Messenger Mobile/Desktop Container Exactly Matching the Reference Screenshot */}
      <div className="relative w-full sm:max-w-md h-full sm:h-[680px] bg-black text-white flex flex-col overflow-hidden sm:rounded-[36px] sm:border sm:border-[#222] shadow-[0_25px_60px_rgba(0,0,0,0.8)] font-sans select-none">
        {/* ================================================================= */}
        {/* MESSENGER TOP BAR HEADER (EXACT REPLICA)                          */}
        {/* ================================================================= */}
        <div className="h-14 px-3 sm:px-4 bg-black flex items-center justify-between border-b border-[#1A1A1A] shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Back Arrow */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="w-9 h-9 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
            </button>

            {/* Profile Avatar with Active Dot */}
            <div className="relative shrink-0">
              {chatUser.avatarUrl ? (
                <img
                  src={chatUser.avatarUrl}
                  alt={`${chatUser.displayName} avatar`}
                  className={`w-9 h-9 rounded-full object-cover bg-[#222] ${
                    chatUser.hasActiveStory
                      ? 'ring-2 ring-sky-400 cursor-pointer'
                      : ''
                  }`}
                  onClick={() => {
                    if (chatUser.hasActiveStory && chatUser.activeStory && onOpenStory) {
                      onOpenStory(chatUser.activeStory);
                    }
                  }}
                />
              ) : (
                <div
                  onClick={() => {
                    if (chatUser.hasActiveStory && chatUser.activeStory && onOpenStory) {
                      onOpenStory(chatUser.activeStory);
                    }
                  }}
                  className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#3b5998] to-[#0084FF] flex items-center justify-center text-white font-bold text-sm cursor-pointer"
                >
                  {initial}
                </div>
              )}

              {/* Online Green Badge */}
              {isOnlineState && (
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#31A24C] border-2 border-black" />
              )}
            </div>

            {/* User Title & Status */}
            <div className="min-w-0 leading-tight">
              <h2 className="text-[15px] font-bold text-white truncate max-w-[140px] sm:max-w-[170px]">
                {chatUser.displayName || chatUser.username}
              </h2>
              <p className="text-[11px] text-[#A0A0A0] truncate">
                {isOnlineState ? 'Active now' : lastActiveTextState}
              </p>
            </div>
          </div>

          {/* Action Icons: Phone Call, Video Call, Info */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Phone Call */}
            <button
              type="button"
              onClick={() => void startCall('audio')}
              aria-label="Audio call"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all"
              title="Start voice call"
            >
              <Phone className="w-5 h-5 fill-current" />
            </button>

            {/* Video Call */}
            <button
              type="button"
              onClick={() => void startCall('video')}
              aria-label="Video call"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all"
              title="Start video call"
            >
              <Video className="w-5 h-5 fill-current" />
            </button>

            {/* Info Icon */}
            <button
              type="button"
              onClick={() => {
                pushToast(
                  'info',
                  chatUser.displayName || chatUser.username,
                  `@${chatUser.username} • ${isOnlineState ? 'Active now' : lastActiveTextState}`
                );
              }}
              aria-label="Conversation information"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all"
              title="Conversation Details"
            >
              <div className="w-5 h-5 rounded-full border-2 border-[#0084FF] flex items-center justify-center font-bold text-[12px] text-[#0084FF]">
                i
              </div>
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* MESSAGES THREAD (SCROLLABLE AREA)                                 */}
        {/* ================================================================= */}
        <div
          ref={scrollRef}
          className="flex-1 px-3 sm:px-4 py-3 overflow-y-auto space-y-3 bg-black scrollbar-none"
        >
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[#777]">
              <Loader2 className="w-6 h-6 animate-spin text-[#0084FF]" />
              <span className="text-xs">Loading messages...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="relative">
                {chatUser.avatarUrl ? (
                  <img
                    src={chatUser.avatarUrl}
                    alt={chatUser.username}
                    className="w-20 h-20 rounded-full object-cover border-2 border-white/20"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#0084FF] to-[#1D4ED8] flex items-center justify-center text-2xl font-bold">
                    {initial}
                  </div>
                )}
                {isOnlineState && (
                  <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-[#31A24C] border-2 border-black" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  {chatUser.displayName || chatUser.username}
                </h3>
                <p className="text-xs text-[#888] mt-0.5">Messenger • You're connected on BlowBot</p>
                <p className="text-[11px] text-[#0084FF] mt-1">
                  {isOnlineState ? '● Active now' : lastActiveTextState}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSend('👋')}
                className="mt-3 px-4 py-1.5 rounded-full bg-[#242526] hover:bg-[#333] text-sm font-semibold text-white transition-all active:scale-95"
              >
                Wave 👋
              </button>
            </div>
          ) : (
            messages.map((m, idx) => {
              const isMe = m.senderUid === firebaseUser?.uid;
              const prevMsg = messages[idx - 1];
              const showTimeSeparator =
                !prevMsg || m.createdAt - prevMsg.createdAt > 30 * 60 * 1000;

              const timeStr = new Date(m.createdAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              });

              // Check if last message for delivery indicator
              const isLastOutgoing = isMe && idx === messages.length - 1;

              // Heart reaction badge present?
              const heartCount = m.reactions?.['❤️']?.length || 0;
              const otherReactions = Object.entries(m.reactions || {}).filter(
                ([emoji, uids]) => emoji !== '❤️' && uids.length > 0
              );

              return (
                <div key={m.messageId} className="space-y-1">
                  {/* Centered Messenger Timestamp */}
                  {showTimeSeparator && (
                    <div className="py-2 flex justify-center">
                      <span className="text-[11px] font-semibold text-[#8E8E93]">
                        {timeStr}
                      </span>
                    </div>
                  )}

                  {/* Outgoing Reply Reference Header (e.g. "↩ You replied to Habibsjen") */}
                  {m.replyTo && (
                    <div
                      className={`flex items-center gap-1.5 text-[11px] text-[#8E8E93] px-2 ${
                        isMe ? 'justify-end' : 'justify-start ml-9'
                      }`}
                    >
                      <CornerUpLeft className="w-3 h-3 stroke-[2.5]" />
                      <span>
                        {isMe ? 'You replied to ' : `${m.senderDisplayName} replied to `}
                        <strong className="text-white font-medium">
                          {m.replyTo.senderName}
                        </strong>
                      </span>
                    </div>
                  )}

                  {/* Message Row with Hover Reactions Bar */}
                  <div
                    className={`relative group flex items-end gap-2 ${
                      isMe ? 'justify-end' : 'justify-start'
                    }`}
                    onMouseEnter={() => setHoveredMessageId(m.messageId)}
                    onMouseLeave={() => {
                      if (hoveredMessageId === m.messageId) setHoveredMessageId(null);
                    }}
                  >
                    {/* Incoming Sender Avatar */}
                    {!isMe && (
                      <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 mb-0.5">
                        {chatUser.avatarUrl ? (
                          <img
                            src={chatUser.avatarUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-[#333] flex items-center justify-center text-[11px] font-bold text-white">
                            {initial}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Pop-up Reaction & Reply Floating Bar on Hover */}
                    {hoveredMessageId === m.messageId && (
                      <div
                        className={`absolute -top-9 z-30 flex items-center gap-1 px-2 py-1 rounded-full bg-[#242526] border border-[#3A3B3C] shadow-xl animate-in fade-in zoom-in duration-150 ${
                          isMe ? 'right-2' : 'left-9'
                        }`}
                      >
                        {REACTION_EMOJIS.map((emoji) => {
                          const isReacted =
                            firebaseUser?.uid &&
                            m.reactions?.[emoji]?.includes(firebaseUser.uid);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => void handleToggleReaction(m.messageId, emoji)}
                              className={`text-sm p-1 rounded-full hover:scale-125 transition-transform ${
                                isReacted ? 'bg-white/20' : 'hover:bg-white/10'
                              }`}
                            >
                              {emoji}
                            </button>
                          );
                        })}
                        <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />
                        <button
                          type="button"
                          onClick={() => handleStartReply(m)}
                          className="p-1 rounded-full hover:bg-white/10 text-white"
                          title="Reply"
                        >
                          <CornerUpLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Message Bubble Column */}
                    <div className="relative max-w-[78%] sm:max-w-[72%] flex flex-col">
                      {/* Quoted Reply Card attached above bubble (like screenshot) */}
                      {m.replyTo && (
                        <div
                          className={`mb-1 px-3 py-1.5 rounded-2xl text-[12px] opacity-80 border overflow-hidden ${
                            isMe
                              ? 'bg-[#006ACC] border-[#0074E4] text-white self-end'
                              : 'bg-[#1C1D1E] border-[#333] text-gray-300 self-start'
                          }`}
                        >
                          {m.replyTo.imageUrl && (
                            <img
                              src={m.replyTo.imageUrl}
                              alt="Quoted attachment"
                              className="w-16 h-16 rounded-lg object-cover mb-1 border border-white/20"
                            />
                          )}
                          <p className="line-clamp-2 text-[11px] font-normal italic">
                            "{m.replyTo.text || 'Photo'}"
                          </p>
                        </div>
                      )}

                      {/* Photo Attachment (Matches GCash Receipt Card in screenshot) */}
                      {m.imageUrl && (
                        <div className="relative inline-flex items-center gap-2 mb-1">
                          <div className="rounded-[22px] overflow-hidden border border-[#3A3B3C] shadow-lg bg-[#18191A] max-w-[260px]">
                            <img
                              src={m.imageUrl}
                              alt="Attached message"
                              className="w-full h-auto max-h-[360px] object-contain rounded-[22px]"
                            />
                          </div>

                          {/* Messenger Forward/Share Button beside Image */}
                          <button
                            type="button"
                            onClick={() => {
                              pushToast('info', 'Share', 'Image ready to forward.');
                            }}
                            aria-label="Forward photo"
                            className="w-8 h-8 rounded-full bg-[#242526] hover:bg-[#3A3B3C] text-white flex items-center justify-center shrink-0 shadow active:scale-95 transition-all"
                            title="Forward"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Voice Note Bubble */}
                      {m.audioUrl && (
                        <div
                          className={`rounded-[20px] px-3.5 py-2 ${
                            isMe
                              ? 'bg-[#0084FF] text-white'
                              : 'bg-[#242526] text-white border border-[#3A3B3C]/40'
                          }`}
                        >
                          <VoicePlayerBubble
                            audioUrl={m.audioUrl}
                            durationSec={m.audioDurationSec}
                            isMe={isMe}
                          />
                        </div>
                      )}

                      {/* Text Bubble (Vibrant Messenger Blue for Me, Charcoal Dark for Other) */}
                      {m.text && (
                        <div
                          className={`relative rounded-[20px] px-3.5 py-2 text-[15px] leading-[1.35] tracking-normal break-words shadow-sm ${
                            isMe
                              ? 'bg-[#0084FF] text-white self-end rounded-br-[4px]'
                              : 'bg-[#242526] text-white self-start rounded-bl-[4px]'
                          }`}
                        >
                          <span className="whitespace-pre-wrap">{m.text}</span>
                        </div>
                      )}

                      {/* Overlapping Heart / Reactions Badge at Bottom Corner (Just like Screenshot) */}
                      {(heartCount > 0 || otherReactions.length > 0) && (
                        <div
                          onClick={() => void handleToggleReaction(m.messageId, '❤️')}
                          className={`absolute -bottom-2 z-10 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#242526] border border-black shadow-md cursor-pointer hover:scale-110 transition-transform ${
                            isMe ? 'right-1' : 'left-1'
                          }`}
                        >
                          {heartCount > 0 && <span className="text-xs">❤️</span>}
                          {otherReactions.map(([emoji]) => (
                            <span key={emoji} className="text-xs">
                              {emoji}
                            </span>
                          ))}
                          {heartCount > 1 && (
                            <span className="text-[10px] font-bold text-gray-300 ml-0.5">
                              {heartCount}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Delivery Status Subtitle for Outgoing Message (e.g. "Delivered 3 hours ago") */}
                  {isLastOutgoing && (
                    <div className="flex justify-end pr-1 pt-0.5">
                      <span className="text-[11px] text-[#8E8E93] font-medium">
                        {m.isRead ? 'Seen' : 'Delivered'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* ================================================================= */}
        {/* REPLY PREVIEW BANNER (WHEN USER CLICKS REPLY TO A MESSAGE)        */}
        {/* ================================================================= */}
        {replyingTo && (
          <div className="px-4 py-2 bg-[#1C1D1E] border-t border-[#2E2F30] flex items-center justify-between text-xs animate-in slide-in-from-bottom-2 duration-150">
            <div className="flex items-center gap-2 min-w-0">
              <CornerUpLeft className="w-4 h-4 text-[#0084FF] shrink-0" />
              <div className="min-w-0">
                <span className="text-[#8E8E93]">Replying to </span>
                <strong className="text-white font-semibold">
                  {replyingTo.senderName}
                </strong>
                <p className="text-[11px] text-gray-400 truncate italic">
                  "{replyingTo.text || 'Attachment'}"
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="p-1 rounded-full text-gray-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* ATTACHED PHOTO PREVIEW                                            */}
        {/* ================================================================= */}
        {attachedImage && (
          <div className="px-4 py-2 bg-[#18191A] border-t border-[#2A2B2C] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src={attachedImage}
                alt="Upload preview"
                className="w-12 h-12 rounded-xl object-cover border border-[#444]"
              />
              <span className="text-xs text-gray-300 font-medium">Photo ready to send</span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              className="p-1 rounded-full bg-[#333] hover:bg-[#555] text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* EMOJI QUICK PICKER POPUP                                          */}
        {/* ================================================================= */}
        {showEmojis && (
          <div className="p-2.5 bg-[#1C1D1E] border-t border-[#2A2B2C] flex flex-wrap gap-2 justify-center max-h-32 overflow-y-auto">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  setInputText((prev) => prev + emoji);
                  textInputRef.current?.focus();
                }}
                className="text-xl p-1.5 hover:bg-white/10 rounded-xl transition-transform hover:scale-125"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* ================================================================= */}
        {/* VOICE RECORDING BAR (ACTIVE WHEN USER HOLDS/CLICKS MIC)           */}
        {/* ================================================================= */}
        {isRecording ? (
          <div className="h-16 px-4 bg-[#18191A] border-t border-[#2A2B2C] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full bg-rose-500 animate-ping" />
              <span className="text-xs font-bold text-rose-300">
                Recording: {Math.floor(recordingSeconds / 60)}:
                {recordingSeconds % 60 < 10 ? '0' : ''}
                {recordingSeconds % 60}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelRecording}
                className="px-3 py-1.5 rounded-full bg-[#2A2B2C] hover:bg-[#3A3B3C] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>

              <button
                type="button"
                onClick={() => void stopAndSendRecording()}
                disabled={sending}
                className="px-4 py-1.5 rounded-full bg-[#0084FF] hover:bg-blue-600 text-xs font-bold text-white flex items-center gap-1.5 shadow"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        ) : (
          /* =============================================================== */
          /* BOTTOM MESSENGER COMPOSER BAR (EXACT SCREENSHOT REPLICA)        */
          /* Icons: (+)  (Camera)  (Gallery)  (Mic)  [Message pill]  (👍/Send)*/
          /* =============================================================== */
          <div className="px-2 py-2 bg-black border-t border-[#1C1D1E] flex items-center gap-1.5 shrink-0 z-20">
            {/* Hidden Photo & Camera Inputs */}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={(e) => void handleImageFile(e.target.files?.[0])}
              className="hidden"
            />
            <input
              type="file"
              ref={cameraInputRef}
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleImageFile(e.target.files?.[0])}
              className="hidden"
            />

            {/* 1. Plus (+) Icon */}
            <button
              type="button"
              onClick={() => {
                setShowEmojis((prev) => !prev);
              }}
              aria-label="More actions"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all shrink-0"
              title="More actions"
            >
              <div className="w-6 h-6 rounded-full bg-[#0084FF] flex items-center justify-center text-black">
                <Plus className="w-4 h-4 stroke-[3] text-black" />
              </div>
            </button>

            {/* 2. Camera Icon */}
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              aria-label="Take picture"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all shrink-0"
              title="Camera"
            >
              <Camera className="w-5 h-5 fill-current" />
            </button>

            {/* 3. Gallery / Photos Icon */}
            <button
              type="button"
              disabled={compressingImage || sending}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Choose photo"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all shrink-0"
              title="Photo Gallery"
            >
              {compressingImage ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#0084FF]" />
              ) : (
                <ImageIcon className="w-5 h-5 fill-current" />
              )}
            </button>

            {/* 4. Microphone Voice Note Icon */}
            <button
              type="button"
              onClick={() => void startRecording()}
              aria-label="Record voice message"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all shrink-0"
              title="Record Voice Note"
            >
              <Mic className="w-5 h-5 fill-current" />
            </button>

            {/* 5. Pill-shaped Input with Placeholder "Message" and Emoji Inside */}
            <div className="flex-1 min-h-[38px] rounded-full bg-[#242526] px-3.5 flex items-center gap-1.5 focus-within:ring-1 focus-within:ring-[#0084FF]">
              <input
                ref={textInputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Message"
                maxLength={1000}
                className="flex-1 bg-transparent text-sm text-white placeholder-[#8E8E93] focus:outline-none"
              />

              {/* Emoji Face Inside the Pill */}
              <button
                type="button"
                onClick={() => setShowEmojis((prev) => !prev)}
                className="text-[#0084FF] hover:text-white p-0.5 rounded-full transition-colors"
                title="Select emoji"
              >
                <Smile className="w-5 h-5 fill-current" />
              </button>
            </div>

            {/* 6. Thumbs Up (👍) when empty OR Send Arrow when typing */}
            {inputText.trim() || attachedImage ? (
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSend()}
                aria-label="Send message"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#0084FF] hover:bg-white/10 active:scale-95 transition-all shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#0084FF]" />
                ) : (
                  <Send className="w-5 h-5 fill-current" />
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSend('👍')}
                aria-label="Send thumbs up"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#0084FF] hover:scale-110 active:scale-95 transition-transform shrink-0"
                title="Send Thumbs Up"
              >
                <ThumbsUp className="w-5 h-5 fill-current" />
              </button>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* INTERACTIVE VIDEO / AUDIO CALL MODAL OVERLAY                      */}
        {/* ================================================================= */}
        {activeCallType && (
          <div className="absolute inset-0 z-50 bg-[#121212] flex flex-col justify-between p-6 animate-in fade-in duration-200">
            {/* Call Header */}
            <div className="flex items-center justify-between text-white">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10 uppercase tracking-wider">
                {activeCallType === 'video' ? 'Messenger Video Call' : 'Messenger Audio Call'}
              </span>
              <span className="text-xs font-mono text-[#31A24C] font-bold">
                {callStatus === 'connected'
                  ? formatCallTime(callDuration)
                  : callStatus === 'calling'
                  ? 'Calling...'
                  : 'Call Ended'}
              </span>
            </div>

            {/* Video Preview or Avatar */}
            <div className="flex-1 flex flex-col items-center justify-center my-4 relative">
              {activeCallType === 'video' && !isVideoMuted ? (
                <div className="relative w-full h-full max-h-[380px] rounded-3xl overflow-hidden bg-black border border-white/10 shadow-2xl">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  {/* Remote user avatar badge */}
                  <div className="absolute top-4 left-4 flex items-center gap-2 p-2 rounded-2xl bg-black/75">
                    {chatUser.avatarUrl ? (
                      <img
                        src={chatUser.avatarUrl}
                        alt=""
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#0084FF] flex items-center justify-center font-bold text-xs text-white">
                        {initial}
                      </div>
                    )}
                    <span className="text-xs font-bold text-white pr-1">
                      {chatUser.displayName || chatUser.username}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center space-y-4">
                  <div className="relative">
                    {chatUser.avatarUrl ? (
                      <img
                        src={chatUser.avatarUrl}
                        alt=""
                        className="w-28 h-28 rounded-full object-cover ring-4 ring-[#0084FF] shadow-2xl"
                      />
                    ) : (
                      <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-[#0084FF] to-[#1D4ED8] flex items-center justify-center text-4xl font-bold text-white ring-4 ring-[#0084FF] shadow-2xl">
                        {initial}
                      </div>
                    )}
                    {callStatus === 'calling' && (
                      <span className="absolute inset-0 rounded-full ring-4 ring-[#0084FF] animate-ping" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">
                      {chatUser.displayName || chatUser.username}
                    </h3>
                    <p className="text-sm text-[#A0A0A0] mt-1">
                      {callStatus === 'calling'
                        ? 'Ringing...'
                        : callStatus === 'connected'
                        ? 'Connected • Secure'
                        : 'Call Ended'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Call Control Buttons */}
            <div className="flex items-center justify-center gap-4 pt-2">
              {/* Mute Mic */}
              <button
                type="button"
                onClick={toggleMic}
                className={`w-12 h-12 rounded-full flex items-center justify-center text-white transition-all ${
                  isMicMuted ? 'bg-rose-600' : 'bg-white/15 hover:bg-white/25'
                }`}
                title={isMicMuted ? 'Unmute' : 'Mute'}
              >
                {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Toggle Video (if Video Call) */}
              {activeCallType === 'video' && (
                <button
                  type="button"
                  onClick={toggleVideo}
                  className={`w-12 h-12 rounded-full flex items-center justify-center text-white transition-all ${
                    isVideoMuted ? 'bg-rose-600' : 'bg-white/15 hover:bg-white/25'
                  }`}
                  title={isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
                >
                  {isVideoMuted ? (
                    <VideoOff className="w-5 h-5" />
                  ) : (
                    <Video className="w-5 h-5" />
                  )}
                </button>
              )}

              {/* End Call Button */}
              <button
                type="button"
                onClick={endCall}
                className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 active:scale-95 text-white flex items-center justify-center shadow-lg transition-transform"
                title="End Call"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
