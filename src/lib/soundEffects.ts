// Clean Web Audio API synthesizer for Wheel Spin ticks, button clicks, error tones, and celebratory chimes.
// Includes mute persistence without needing external audio asset files.

const SOUND_MUTE_STORAGE_KEY = 'grindbot_wheel_sound_muted_v1';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

export function getWheelSoundMuted(): boolean {
  return isSoundMuted();
}

export function setWheelSoundMuted(muted: boolean): void {
  setSoundMuted(muted);
}

export function playWheelTick(muted: boolean = isSoundMuted(), pitchHz = 680): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitchHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(220, pitchHz * 0.45), now + 0.045);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  } catch {
    // ignore Web Audio failure
  }
}

export function startSpinTickLoop(durationMs: number): () => void {
  if (typeof window === 'undefined') return () => {};
  let stopped = false;
  let timerId: number | null = null;
  const startTime = performance.now();

  const scheduleNextTick = () => {
    if (stopped) return;
    const elapsed = performance.now() - startTime;
    if (elapsed >= durationMs) return;

    const progress = Math.min(1, Math.max(0, elapsed / durationMs));
    const pitch = 820 - progress * 260;
    playWheelTick(isSoundMuted(), pitch);

    // Gradually slow down ticks to match smooth cubic-bezier wheel deceleration
    const intervalMs = Math.round(55 + Math.pow(progress, 2.2) * 280);
    timerId = window.setTimeout(scheduleNextTick, intervalMs);
  };

  scheduleNextTick();

  return () => {
    stopped = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };
}

export function playClickSfx(muted: boolean = isSoundMuted()): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  } catch {
    // ignore
  }
}

export function playErrorSfx(muted: boolean = isSoundMuted()): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [240, 180].forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.045, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.095);
    });
  } catch {
    // ignore
  }
}

export function playWheelWinFanfare(muted: boolean = isSoundMuted(), isGrand = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = isGrand ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  } catch {
    // ignore
  }
}

export function playCelebrationChime(muted: boolean = isSoundMuted()): void {
  playWheelWinFanfare(muted, true);
}

export function playBonusCelebrationChime(muted: boolean = isSoundMuted()): void {
  playWheelWinFanfare(muted, true);
}
