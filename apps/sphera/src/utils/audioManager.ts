// ─── Sphera Live Chill Lo-Fi Audio & Haptic Engine ────────────────────────────
// - Background music: reliable crossfader reading /sounds/music/{lobby,question,sprint,podium}.mp3
// - Dynamic SFX: warm low-pass Web Audio tones + existing /sounds/*.mp3 assets
// - Haptics: subtle mobile vibrations (navigator.vibrate)

export type AudioMode = 'all' | 'sfx_only' | 'muted';
export type MusicTrack = 'lobby' | 'question' | 'sprint' | 'podium' | null;
export type MusicPlaybackState = 'stopped' | 'playing' | 'blocked';
export type HapticKind = 'select' | 'success' | 'streak' | 'fail' | 'heart_lost' | 'countdown';

const AUDIO_MODE_STORAGE_KEY = 'sphera_live_audio_mode';
const MUSIC_TARGET_VOLUME = 0.45;
const FADE_DURATION_MS = 320;

const audioCache: Record<string, HTMLAudioElement> = {};
const musicCache: Partial<Record<Exclude<MusicTrack, null>, HTMLAudioElement>> = {};
const activeFadeTimers = new WeakMap<HTMLAudioElement, ReturnType<typeof setInterval>>();

let audioMode: AudioMode = (() => {
  try {
    const saved = localStorage.getItem(AUDIO_MODE_STORAGE_KEY);
    if (saved === 'all' || saved === 'sfx_only' || saved === 'muted') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'all';
})();

let activeMusicTrack: MusicTrack = null;
let desiredMusicTrack: MusicTrack = null;
let activeMusicEl: HTMLAudioElement | null = null;
let musicPlayToken = 0;
let musicPlaybackState: MusicPlaybackState = 'stopped';
let pendingUnlockBound = false;

const statusListeners = new Set<(state: MusicPlaybackState) => void>();

let webAudioCtx: AudioContext | null = null;
let lastReactionSoundAt = 0;

function notifyPlaybackState(next: MusicPlaybackState) {
  if (musicPlaybackState === next) return;
  musicPlaybackState = next;
  statusListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  });
}

export function getMusicPlaybackState(): MusicPlaybackState {
  return musicPlaybackState;
}

export function subscribeMusicPlaybackState(cb: (state: MusicPlaybackState) => void): () => void {
  statusListeners.add(cb);
  cb(musicPlaybackState);
  return () => {
    statusListeners.delete(cb);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!webAudioCtx) {
    try {
      webAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (webAudioCtx.state === 'suspended') {
    webAudioCtx.resume().catch(() => {});
  }
  return webAudioCtx;
}

function clearElementFade(el: HTMLAudioElement) {
  const existing = activeFadeTimers.get(el);
  if (existing) {
    clearInterval(existing);
    activeFadeTimers.delete(el);
  }
}

/**
 * Timer-based volume fade (works even when the Host tab is in the background,
 * unlike requestAnimationFrame which Chrome suspends in background tabs!).
 */
function fadeAudioVolume(el: HTMLAudioElement, from: number, to: number, durationMs: number, onDone?: () => void) {
  clearElementFade(el);
  const clampedFrom = Math.max(0, Math.min(1, from));
  const clampedTo = Math.max(0, Math.min(1, to));
  el.volume = clampedFrom;

  const steps = Math.max(1, Math.round(durationMs / 40));
  let stepCount = 0;

  const timer = setInterval(() => {
    stepCount += 1;
    const progress = Math.min(1, stepCount / steps);
    el.volume = Math.max(0, Math.min(1, clampedFrom + (clampedTo - clampedFrom) * progress));
    if (progress >= 1) {
      clearElementFade(el);
      if (onDone) onDone();
    }
  }, 40);

  activeFadeTimers.set(el, timer);
}

function stopElementWithFade(el: HTMLAudioElement | null, immediate = false) {
  if (!el) return;
  if (immediate || el.paused) {
    clearElementFade(el);
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // ignore
    }
    return;
  }
  const currentVol = el.volume;
  fadeAudioVolume(el, currentVol, 0, FADE_DURATION_MS, () => {
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // ignore
    }
  });
}

function unbindGestureUnlock() {
  if (!pendingUnlockBound || typeof window === 'undefined') return;
  pendingUnlockBound = false;
  window.removeEventListener('click', handleGestureUnlock, true);
  window.removeEventListener('touchend', handleGestureUnlock, true);
  window.removeEventListener('keydown', handleGestureUnlock, true);
}

function handleGestureUnlock() {
  unbindGestureUnlock();
  getAudioContext();
  if (desiredMusicTrack && audioMode === 'all') {
    setMusicTrack(desiredMusicTrack);
  }
}

function bindGestureUnlock() {
  if (pendingUnlockBound || typeof window === 'undefined') return;
  pendingUnlockBound = true;
  // Use click / touchend / keydown (capture phase) — trusted user activation for Chrome & Safari
  window.addEventListener('click', handleGestureUnlock, true);
  window.addEventListener('touchend', handleGestureUnlock, true);
  window.addEventListener('keydown', handleGestureUnlock, true);
}

// ─── Audio Mode Controls ──────────────────────────────────────────────────────

export function getAudioMode(): AudioMode {
  return audioMode;
}

export function setAudioMode(next: AudioMode): AudioMode {
  audioMode = next;
  try {
    localStorage.setItem(AUDIO_MODE_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  if (next !== 'all') {
    unbindGestureUnlock();
    stopElementWithFade(activeMusicEl);
    activeMusicEl = null;
    activeMusicTrack = null;
    notifyPlaybackState('stopped');
  } else if (desiredMusicTrack) {
    setMusicTrack(desiredMusicTrack);
  }
  return audioMode;
}

/**
 * Cycles audio mode: Lo-Fi + SFX → SFX only → Muted → Lo-Fi + SFX.
 * Smart unlock: if Lo-Fi mode is already selected but browser blocked autoplay,
 * clicking the button unlocks & starts music instead of turning it off!
 */
export function cycleAudioMode(): AudioMode {
  getAudioContext();
  if (audioMode === 'all' && musicPlaybackState === 'blocked' && desiredMusicTrack) {
    unbindGestureUnlock();
    setMusicTrack(desiredMusicTrack);
    return audioMode;
  }
  const next: AudioMode = audioMode === 'all' ? 'sfx_only' : audioMode === 'sfx_only' ? 'muted' : 'all';
  return setAudioMode(next);
}

export function toggleMute(): boolean {
  getAudioContext();
  const next: AudioMode = audioMode === 'muted' ? 'all' : 'muted';
  setAudioMode(next);
  return next === 'muted';
}

export function getMuteState(): boolean {
  return audioMode === 'muted';
}

// ─── Background Lo-Fi Music Crossfader ────────────────────────────────────────

function getOrCreateMusicElement(track: Exclude<MusicTrack, null>): HTMLAudioElement {
  let el = musicCache[track];
  if (!el) {
    el = new Audio(`/sounds/music/${track}.mp3`);
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    musicCache[track] = el;
  }
  return el;
}

/**
 * Preloads & buffers the Lo-Fi music tracks in memory ahead of time so playback
 * starts instantaneously when entering the Lobby, Question, Sprint or Podium phase.
 */
export function preloadMusic(tracks: Array<Exclude<MusicTrack, null>> = ['lobby', 'question', 'sprint', 'podium']): void {
  if (typeof window === 'undefined') return;
  tracks.forEach((track) => {
    const el = getOrCreateMusicElement(track);
    if (el.readyState === 0) {
      try {
        el.load();
      } catch {
        // ignore
      }
    }
  });
}

export function setMusicTrack(track: MusicTrack): void {
  desiredMusicTrack = track;
  const token = ++musicPlayToken;

  if (!track || audioMode !== 'all') {
    unbindGestureUnlock();
    if (activeMusicEl) {
      stopElementWithFade(activeMusicEl);
      activeMusicEl = null;
      activeMusicTrack = null;
    }
    notifyPlaybackState('stopped');
    return;
  }

  if (activeMusicTrack === track && activeMusicEl && !activeMusicEl.paused) {
    if (activeMusicEl.volume < MUSIC_TARGET_VOLUME * 0.85) {
      fadeAudioVolume(activeMusicEl, activeMusicEl.volume, MUSIC_TARGET_VOLUME, 200);
    }
    notifyPlaybackState('playing');
    return;
  }

  const prevEl = activeMusicEl;
  const nextEl = getOrCreateMusicElement(track);
  clearElementFade(nextEl);
  nextEl.loop = true;
  if (nextEl.paused) {
    try {
      nextEl.currentTime = 0;
    } catch {
      // ignore if metadata not loaded yet
    }
  }
  nextEl.volume = 0.2;

  activeMusicEl = nextEl;
  activeMusicTrack = track;

  nextEl
    .play()
    .then(() => {
      if (token !== musicPlayToken || activeMusicEl !== nextEl) {
        stopElementWithFade(nextEl, true);
        return;
      }
      unbindGestureUnlock();
      if (prevEl && prevEl !== nextEl) {
        stopElementWithFade(prevEl);
      }
      fadeAudioVolume(nextEl, 0.2, MUSIC_TARGET_VOLUME, FADE_DURATION_MS);
      notifyPlaybackState('playing');
    })
    .catch((err: unknown) => {
      if (token !== musicPlayToken) return;
      const errName = err instanceof DOMException ? err.name : '';
      if (activeMusicEl === nextEl) {
        activeMusicEl = null;
        activeMusicTrack = null;
      }
      if (errName === 'NotAllowedError') {
        notifyPlaybackState('blocked');
        bindGestureUnlock();
      } else {
        notifyPlaybackState('stopped');
      }
    });
}

export function stopMusic(): void {
  musicPlayToken += 1;
  desiredMusicTrack = null;
  unbindGestureUnlock();
  if (activeMusicEl) {
    stopElementWithFade(activeMusicEl, true);
    activeMusicEl = null;
    activeMusicTrack = null;
  }
  notifyPlaybackState('stopped');
}

// ─── Classic MP3 SFX ──────────────────────────────────────────────────────────

export function preloadSounds(): void {
  const sounds = ['join', 'tick', 'start', 'success', 'fail', 'podium'];
  sounds.forEach((name) => {
    if (!audioCache[name]) {
      const audio = new Audio('/sounds/' + name + '.mp3');
      audio.preload = 'auto';
      audioCache[name] = audio;
    }
  });
}

export function playSound(name: string, volume = 0.65): void {
  if (audioMode === 'muted') return;
  try {
    if (!audioCache[name]) {
      const audio = new Audio('/sounds/' + name + '.mp3');
      audio.preload = 'auto';
      audioCache[name] = audio;
    }
    const audioToPlay = audioCache[name].cloneNode() as HTMLAudioElement;
    audioToPlay.volume = Math.max(0, Math.min(1, volume));
    audioToPlay.play().catch(() => {});
  } catch {
    // silent fallback
  }
}

// ─── Warm Lo-Fi Web Audio SFX Synthesizer (Zero External Files) ───────────────

function playWarmTone(opts: {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  cutoff?: number;
}) {
  if (audioMode === 'muted') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gainNode = ctx.createGain();

  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(opts.cutoff ?? 1800, now);

  const peak = opts.gain ?? 0.14;
  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.linearRampToValueAtTime(peak, now + 0.012);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.03);
}

/** Soft marimba/wood tap when a player picks an answer A/B/C/D. */
export function playSelectSound(): void {
  playWarmTone({ freq: 520, endFreq: 390, duration: 0.075, type: 'triangle', gain: 0.13, cutoff: 1400 });
}

/** Ascending pentatonic Rhodes chime that climbs in pitch with consecutive streak! */
export function playComboSuccessSound(streak = 1): void {
  if (audioMode === 'muted') return;
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
  const idx = Math.min(Math.max(0, streak - 1), scale.length - 1);
  const root = scale[idx];

  playWarmTone({ freq: root, duration: 0.22, type: 'sine', gain: 0.16, cutoff: 2400 });
  playWarmTone({ freq: root * 1.25, duration: 0.28, type: 'triangle', gain: 0.11, delay: 0.07, cutoff: 2200 });
  if (streak >= 3) {
    playWarmTone({ freq: root * 1.5, duration: 0.34, type: 'sine', gain: 0.1, delay: 0.14, cutoff: 2800 });
  }
}

/** Gentle low double-tone when a Survival life heart cracks. */
export function playHeartLostSound(): void {
  if (audioMode === 'muted') return;
  playWarmTone({ freq: 240, endFreq: 130, duration: 0.2, type: 'triangle', gain: 0.18, cutoff: 700 });
  playWarmTone({ freq: 175, endFreq: 95, duration: 0.28, type: 'sine', gain: 0.16, delay: 0.11, cutoff: 550 });
}

/** Soft airy descending shimmer when entering Survival Ghost Mode. */
export function playGhostModeSound(): void {
  if (audioMode === 'muted') return;
  playWarmTone({ freq: 640, endFreq: 260, duration: 0.45, type: 'sine', gain: 0.12, cutoff: 1200 });
  playWarmTone({ freq: 480, endFreq: 195, duration: 0.5, type: 'sine', gain: 0.08, delay: 0.08, cutoff: 1000 });
}

/** Tiny soft bubble pop for floating lobby emoji reactions (anti-spam throttled). */
export function playReactionPopSound(): void {
  if (audioMode === 'muted') return;
  const now = Date.now();
  if (now - lastReactionSoundAt < 160) return;
  lastReactionSoundAt = now;
  const jitter = 0.92 + Math.random() * 0.2;
  playWarmTone({
    freq: 460 * jitter,
    endFreq: 740 * jitter,
    duration: 0.085,
    type: 'sine',
    gain: 0.07,
    cutoff: 1800,
  });
}

/** Warm ascending tones for 3 · 2 · 1 and open Lo-Fi major chord on GO (0). */
export function playCountdownStep(step: number): void {
  if (audioMode === 'muted') return;
  if (step === 3) {
    playWarmTone({ freq: 392.0, duration: 0.18, type: 'triangle', gain: 0.15, cutoff: 1500 });
  } else if (step === 2) {
    playWarmTone({ freq: 440.0, duration: 0.18, type: 'triangle', gain: 0.16, cutoff: 1700 });
  } else if (step === 1) {
    playWarmTone({ freq: 523.25, duration: 0.2, type: 'triangle', gain: 0.18, cutoff: 2000 });
  } else {
    [523.25, 659.25, 783.99, 987.77].forEach((f, idx) => {
      playWarmTone({ freq: f, duration: 0.45, type: 'sine', gain: 0.11, delay: idx * 0.03, cutoff: 2600 });
    });
  }
}

/** Soft muted percussive tick for the last 5 seconds of a question. */
export function playUrgentTickSound(secondsLeft = 3): void {
  if (audioMode === 'muted') return;
  const bright = secondsLeft <= 3;
  playWarmTone({
    freq: bright ? 880 : 660,
    endFreq: bright ? 520 : 420,
    duration: 0.06,
    type: 'triangle',
    gain: bright ? 0.13 : 0.08,
    cutoff: bright ? 2200 : 1400,
  });
}

/** Theatrical podium reveal stinger (rank 3 → 2 → 1). */
export function playPodiumRevealSound(rank: 3 | 2 | 1): void {
  if (audioMode === 'muted') return;
  if (rank === 3) {
    playWarmTone({ freq: 440, duration: 0.28, type: 'triangle', gain: 0.13 });
    playWarmTone({ freq: 554.37, duration: 0.32, type: 'sine', gain: 0.1, delay: 0.08 });
  } else if (rank === 2) {
    playWarmTone({ freq: 523.25, duration: 0.28, type: 'triangle', gain: 0.14 });
    playWarmTone({ freq: 659.25, duration: 0.34, type: 'sine', gain: 0.12, delay: 0.08 });
  } else {
    playSound('podium', 0.65);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playWarmTone({ freq: f, duration: 0.55, type: 'sine', gain: 0.11, delay: idx * 0.05, cutoff: 3000 });
    });
  }
}

// ─── Mobile Haptics ───────────────────────────────────────────────────────────

export function triggerHaptic(kind: HapticKind): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    switch (kind) {
      case 'select':
        navigator.vibrate(14);
        break;
      case 'success':
        navigator.vibrate([25, 35, 55]);
        break;
      case 'streak':
        navigator.vibrate([25, 30, 25, 30, 75]);
        break;
      case 'fail':
        navigator.vibrate(95);
        break;
      case 'heart_lost':
        navigator.vibrate([110, 45, 110]);
        break;
      case 'countdown':
        navigator.vibrate(18);
        break;
    }
  } catch {
    // ignore unsupported vibration API
  }
}
