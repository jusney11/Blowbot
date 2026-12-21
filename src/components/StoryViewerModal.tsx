import React, { useEffect, useState } from 'react';
import { MessageCircle, Trash2, X } from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { deleteMyStory } from '../services/vaulsService';
import type { UserStoryDoc } from '../types/vauls';

interface StoryViewerModalProps {
  story: UserStoryDoc | null;
  onClose: () => void;
  onReply?: (story: UserStoryDoc) => void;
  onStoryDeleted?: (storyId: string) => void;
}

function timeAgo(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function StoryViewerModal({
  story,
  onClose,
  onReply,
  onStoryDeleted,
}: StoryViewerModalProps) {
  const { firebaseUser, pushToast } = useVauls();
  const [progress, setProgress] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!story) return;
    setProgress(0);

    const durationMs = 8000;
    const intervalMs = 50;
    const increment = (intervalMs / durationMs) * 100;

    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(interval);
          onClose();
          return 100;
        }
        return prev + increment;
      });
    }, intervalMs);

    return () => window.clearInterval(interval);
  }, [story, onClose]);

  if (!story) return null;

  const isMyStory = firebaseUser?.uid === story.uid;
  const initial = (story.username || story.displayName || 'V')[0].toUpperCase();

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteMyStory();
      pushToast('success', 'Story Deleted', 'Your story has been removed.');
      if (onStoryDeleted) {
        onStoryDeleted(story.storyId);
      }
      onClose();
    } catch {
      pushToast('error', 'Delete Failed', 'Unable to delete story.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] bg-black/92 flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div
        className={`relative w-full max-w-sm aspect-[9/16] max-h-[88vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between p-5 sm:p-6 bg-gradient-to-br ${
          story.bgGradient || 'from-blue-600 via-sky-700 to-cyan-600'
        } border border-white/20`}
      >
        {/* Full Image Background if story has image */}
        {story.imageUrl && (
          <div className="absolute inset-0 z-0 overflow-hidden">
            <img
              src={story.imageUrl}
              alt="Story content"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/20 to-black/85" />
          </div>
        )}

        {/* Progress Bar */}
        <div className="absolute top-3 left-4 right-4 h-1.5 rounded-full bg-white/25 overflow-hidden z-20">
          <div
            className="h-full bg-white rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>

        {/* Story Header */}
        <div className="pt-2 z-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {story.avatarUrl ? (
              <img
                src={story.avatarUrl}
                alt={`${story.username} avatar`}
                className="w-10 h-10 rounded-full object-cover ring-2 ring-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.7)] bg-[#041963] shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 ring-2 ring-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.7)] flex items-center justify-center text-white font-bold text-sm shrink-0">
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-white truncate drop-shadow-md">
                  {story.displayName || story.username}
                </p>
                <span className="text-[10px] uppercase font-extrabold tracking-wider px-1.5 py-0.5 rounded-full bg-sky-500/45 text-sky-200 border border-sky-400/50">
                  Story
                </span>
              </div>
              <p className="text-[11px] text-white/85 font-medium drop-shadow">
                @{story.username} · {timeAgo(story.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isMyStory && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={isDeleting}
                aria-label="Delete Story"
                className="w-9 h-9 rounded-full bg-black/65 hover:bg-rose-600/75 text-white/90 hover:text-white flex items-center justify-center transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Story"
              className="w-9 h-9 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Story Text / Caption Body */}
        <div className="my-auto py-6 z-10 text-center px-3 flex items-center justify-center">
          {story.text && (
            <div className="max-w-full rounded-2xl bg-black/70 px-4 py-3 border border-white/20 shadow-xl">
              <p className="text-base sm:text-xl font-bold text-white leading-relaxed tracking-wide break-words whitespace-pre-wrap">
                {story.text}
              </p>
            </div>
          )}
        </div>

        {/* Story Footer */}
        <div className="z-20 pt-3 flex items-center justify-between gap-3">
          {!isMyStory && onReply ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReply(story);
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-black/70 hover:bg-black/85 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-lg"
            >
              <MessageCircle className="w-4 h-4 text-sky-300" />
              <span>Reply to @{story.username}</span>
            </button>
          ) : (
            <p className="w-full text-center text-[11px] text-white/80 font-medium drop-shadow">
              Stories expire after 24 hours
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
