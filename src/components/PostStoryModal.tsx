import React, { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import { compressImageToDataUrl } from '../lib/format';
import { postUserStory } from '../services/vaulsService';
import type { UserStoryDoc } from '../types/vauls';

interface PostStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: (story: UserStoryDoc) => void;
}

const GRADIENT_PRESETS = [
  { id: 'neon_indigo', label: 'Electric Blue', classes: 'from-blue-600 via-sky-600 to-cyan-500' },
  { id: 'sunset_glow', label: 'Sunset', classes: 'from-rose-500 via-orange-600 to-amber-500' },
  { id: 'ocean_cyan', label: 'Cyan', classes: 'from-cyan-500 via-blue-600 to-indigo-700' },
  { id: 'emerald_vault', label: 'Emerald', classes: 'from-emerald-600 via-teal-700 to-cyan-900' },
  { id: 'royal_midnight', label: 'Midnight', classes: 'from-blue-900 via-sky-900 to-slate-950' },
];

export function PostStoryModal({ isOpen, onClose, onStoryCreated }: PostStoryModalProps) {
  const { profileDoc, pushToast } = useVauls();
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [selectedGradient, setSelectedGradient] = useState(GRADIENT_PRESETS[0].classes);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    try {
      const compressed = await compressImageToDataUrl(file, 900, 0.75, 120000);
      setImageUrl(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not process image.';
      pushToast('error', 'Image Error', msg);
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = () => {
    setImageUrl(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean && !imageUrl) {
      pushToast('error', 'Content Required', 'Please enter a message or upload an image for your story.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await postUserStory({
        text: clean || (imageUrl ? '📸 Shared a photo' : ''),
        bgGradient: selectedGradient,
        imageUrl: imageUrl || undefined,
      });
      pushToast(
        'success',
        'Story Posted!',
        'Your profile avatar now glows Blue across BlowBot for 24 hours.'
      );
      onStoryCreated(created);
      setText('');
      setImageUrl(null);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to post story.';
      pushToast('error', 'Story Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const initial = (profileDoc?.username || 'V')[0].toUpperCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] bg-black/88 flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto vauls-card rounded-3xl p-6 sm:p-7 space-y-5 border border-sky-400/30 shadow-[0_0_40px_rgba(56,189,248,0.2)]">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <Sparkles className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Post Story</h2>
              <p className="text-xs text-sky-200/80">
                Share photo or update with the BlowBot community (24h)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Story Preview */}
        <div
          className={`w-full min-h-[180px] max-h-[260px] rounded-2xl p-4 flex flex-col justify-between shadow-inner bg-gradient-to-br ${selectedGradient} border border-white/20 relative overflow-hidden`}
        >
          {/* Background image if uploaded */}
          {imageUrl && (
            <div className="absolute inset-0 z-0">
              <img
                src={imageUrl}
                alt="Story preview"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-black/45" />
            </div>
          )}

          <div className="flex items-center justify-between z-10">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full ring-2 ring-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.8)] bg-black/30 flex items-center justify-center text-white text-xs font-bold shrink-0">
                {profileDoc?.avatarUrl ? (
                  <img
                    src={profileDoc.avatarUrl}
                    alt="avatar"
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  initial
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate drop-shadow">
                  @{profileDoc?.username || 'You'}
                </p>
                <p className="text-[10px] text-white/80">Story Preview</p>
              </div>
            </div>

            {imageUrl && (
              <button
                type="button"
                onClick={handleRemoveImage}
                className="p-1 rounded-lg bg-black/60 hover:bg-rose-600/80 text-white transition-colors text-xs flex items-center gap-1 px-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Photo</span>
              </button>
            )}
          </div>

          <div className="my-auto text-center px-2 py-3 z-10">
            {text.trim() ? (
              <p className="text-sm sm:text-base font-bold text-white line-clamp-3 break-words bg-black/60 px-3 py-1.5 rounded-xl inline-block max-w-full">
                {text.trim()}
              </p>
            ) : imageUrl ? (
              <p className="text-xs text-white/90 italic drop-shadow">Tap below to add a caption</p>
            ) : (
              <p className="text-sm text-white/80 italic drop-shadow">Type your story message or attach a photo below...</p>
            )}
          </div>

          <div className="text-[10px] text-white/75 text-right font-medium z-10 drop-shadow">Expires in 24h</div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-sky-100/90 mb-1.5">
              Story Message / Caption
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What are you earning or achieving today? e.g. Just reached Top 3 on Leaderboard! 🚀"
              className="w-full rounded-2xl bg-[#031347]/70 border border-sky-400/35 p-3.5 text-sm text-white placeholder-sky-200/45 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 resize-none"
            />
            <div className="flex justify-between items-center text-[11px] text-sky-200/70 mt-1 px-1">
              <span>Your profile turns Blue while your story is active</span>
              <span>{text.length}/500</span>
            </div>
          </div>

          {/* Image Upload Input */}
          <div>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handleImageSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={compressing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-sky-400/40 hover:border-sky-400 bg-sky-500/10 hover:bg-sky-500/15 text-sky-200 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {compressing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                  <span>Compressing Photo...</span>
                </>
              ) : imageUrl ? (
                <>
                  <ImageIcon className="w-4 h-4 text-sky-400" />
                  <span>Change Uploaded Photo</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-sky-400" />
                  <span>Upload Photo for Story</span>
                </>
              )}
            </button>
          </div>

          {/* Gradient Picker */}
          <div>
            <label className="block text-xs font-semibold text-sky-100/90 mb-2">
              Background Theme
            </label>
            <div className="grid grid-cols-5 gap-2">
              {GRADIENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedGradient(preset.classes)}
                  aria-label={preset.label}
                  className={`h-10 rounded-xl bg-gradient-to-br ${
                    preset.classes
                  } border-2 flex items-center justify-center transition-transform ${
                    selectedGradient === preset.classes
                      ? 'border-white scale-105 shadow-[0_0_12px_rgba(255,255,255,0.6)]'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  {selectedGradient === preset.classes && (
                    <Check className="w-4 h-4 text-white" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Action Button */}
          <button
            type="submit"
            disabled={isSubmitting || (!text.trim() && !imageUrl)}
            className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-bold text-sm shadow-[0_0_20px_rgba(56,189,248,0.4)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isSubmitting ? 'Publishing Story...' : 'Share to Story (24h)'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
