import confetti from 'canvas-confetti';

// --- Confetti effects ---
export const launchConfetti = () => {
  try {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 }
    });
  } catch (e) {
    console.warn("Confetti error:", e);
  }
};

export const launchBigCelebration = () => {
  try {
    const duration = 2.5 * 1000;
    const end = Date.now() + duration;

    const frame = () => {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 55,
        origin: { x: 0 }
      });
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 55,
        origin: { x: 1 }
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    frame();
  } catch (e) {
    console.warn("Celebration error:", e);
  }
};

// --- Web Audio Chimes & Sounds ---
let audioCtx: AudioContext | null = null;
const getAudioContext = () => {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
};

export const playCorrectBeep = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1); // A5
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {
    console.warn("Audio error", e);
  }
};

export const playSuccessFanfare = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(0.2, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.28);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.3);
    });
  } catch (e) {
    console.warn("Audio error", e);
  }
};

export const playErrorTone = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch (e) {
    console.warn("Audio error", e);
  }
};

export const playAlarmBeep = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const playBeep = (startTime: number, freq: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.25, startTime);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.25);
      osc.start(startTime);
      osc.stop(startTime + 0.25);
    };
    playBeep(now, 660);
    playBeep(now + 0.35, 660);
    playBeep(now + 0.7, 880);
  } catch (e) {
    console.warn("Alarm error", e);
  }
};

// Gentle two-note notification chime when a letter arrives
export const playMailChime = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 then A5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.15);
      gain.gain.setValueAtTime(0.18, now + idx * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.3);
      osc.start(now + idx * 0.15);
      osc.stop(now + idx * 0.15 + 0.32);
    });
  } catch (e) {
    console.warn("Mail chime error", e);
  }
};

// --- Pleasant Cat Meow & Real Cat Purring Audio ---
const getAssetBasePrefix = (): string => {
  try {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } })?.env?.BASE_URL;
    if (typeof base === 'string' && base.length > 0) {
      return base.endsWith('/') ? base : `${base}/`;
    }
  } catch {
    // Node test environment
  }
  return '/';
};

// Stored under public/assets/audio/ so production builds (vite build -> dist/) always include both MP3 files
export const CAT_PURR_AUDIO_SRC = `${getAssetBasePrefix()}assets/audio/cat-purr-1.mp3`;
export const CAT_PURR_AUDIO_SRC_2 = `${getAssetBasePrefix()}assets/audio/cat-purr-2.mp3`;

export type CatMeowVariant = 'pet' | 'love' | 'chat' | 'happy' | 'excited';
export type CatPurrMood = 'any' | 'cozy' | 'playful' | 'sleepy';

export interface CatPurrPreset {
  id: string;
  src: string;
  startSec: number;
  pitchRate: number;
  mood: Exclude<CatPurrMood, 'any'>;
}

/**
 * 8 distinct cat purring variations sliced from different segments of both real
 * cat purring recordings and gently pitch-shifted for natural variety.
 */
export const CAT_PURR_PRESETS: readonly CatPurrPreset[] = [
  { id: 'dragon_warm_soft', src: CAT_PURR_AUDIO_SRC, startSec: 0.4, pitchRate: 0.96, mood: 'cozy' },
  { id: 'dragon_bright_purr', src: CAT_PURR_AUDIO_SRC, startSec: 2.9, pitchRate: 1.07, mood: 'playful' },
  { id: 'dragon_deep_sleep', src: CAT_PURR_AUDIO_SRC, startSec: 5.2, pitchRate: 0.90, mood: 'sleepy' },
  { id: 'dragon_gentle_trill', src: CAT_PURR_AUDIO_SRC, startSec: 7.4, pitchRate: 1.03, mood: 'cozy' },
  { id: 'uni_sweet_rumble', src: CAT_PURR_AUDIO_SRC_2, startSec: 0.25, pitchRate: 1.02, mood: 'playful' },
  { id: 'uni_happy_chirp', src: CAT_PURR_AUDIO_SRC_2, startSec: 1.45, pitchRate: 1.11, mood: 'playful' },
  { id: 'uni_cozy_nap', src: CAT_PURR_AUDIO_SRC_2, startSec: 2.55, pitchRate: 0.91, mood: 'sleepy' },
  { id: 'uni_velvet_purr', src: CAT_PURR_AUDIO_SRC_2, startSec: 3.45, pitchRate: 0.97, mood: 'cozy' },
] as const;

export const getMeowPitchMultiplier = (stage?: string): number => {
  switch (stage) {
    case 'baby':
      return 1.24;
    case 'kitten':
      return 1.12;
    case 'teen':
      return 1.04;
    case 'adult':
      return 0.98;
    case 'grown':
      return 0.92;
    case 'smart':
      return 0.90;
    case 'master':
      return 0.87;
    case 'cosmic':
      return 0.85;
    default:
      return 1.05;
  }
};

export const pickCatPurrPreset = (
  mood: CatPurrMood = 'any',
  lastPresetId?: string | null,
  randomValue: number = Math.random()
): CatPurrPreset => {
  const moodMatches =
    mood === 'any'
      ? CAT_PURR_PRESETS
      : CAT_PURR_PRESETS.filter((p) => p.mood === mood);
  const basePool = moodMatches.length > 0 ? moodMatches : CAT_PURR_PRESETS;
  const nonRepeating =
    lastPresetId && basePool.length > 1
      ? basePool.filter((p) => p.id !== lastPresetId)
      : basePool;
  const pool = nonRepeating.length > 0 ? nonRepeating : basePool;
  const clamped = Math.max(0, Math.min(0.999999, randomValue));
  return pool[Math.floor(clamped * pool.length)];
};

export type CatCompletionAudioAction =
  | { type: 'none' }
  | {
      type: 'meow_and_purr';
      meowVariant: 'love' | 'chat';
      purrMood: CatPurrMood;
      purrDurationMs: number;
      purrVolume: number;
    }
  | {
      type: 'purr_only';
      purrMood: CatPurrMood;
      purrDurationMs: number;
      purrVolume: number;
    };

/**
 * Pure decision table for cat vocalization after completing a word/phrase in ClassicPetMode:
 * - Never overlaps with narrator praise, riddles, math, or sport.
 * - LOVE: tender meow + warm purr.
 * - COMMUNICATION: playful conversational meow + purr (distinct from LOVE).
 * - SLEEP: longer soothing purr only (no meow).
 * - Other standard categories: rare, short gentle purr only (no meow).
 */
export const resolveCompletionCatAudio = (params: {
  category: string;
  activityType: 'standard' | 'sport' | 'math' | 'riddle' | 'dictation_guided' | 'dictation_free';
  willNarratorPraise: boolean;
  randomValue?: number;
}): CatCompletionAudioAction => {
  if (
    params.willNarratorPraise ||
    params.activityType === 'sport' ||
    params.activityType === 'math' ||
    params.activityType === 'riddle' ||
    params.category === 'RIDDLE' ||
    params.category === 'MATH' ||
    params.category === 'QUIZ' ||
    params.category === 'SPORT'
  ) {
    return { type: 'none' };
  }

  if (params.activityType === 'dictation_guided' || params.activityType === 'dictation_free') {
    const roll = params.randomValue ?? Math.random();
    if (roll < 0.3) {
      return {
        type: 'purr_only',
        purrMood: 'cozy',
        purrDurationMs: 1700,
        purrVolume: 0.52,
      };
    }
    return { type: 'none' };
  }

  if (params.category === 'LOVE') {
    return {
      type: 'meow_and_purr',
      meowVariant: 'love',
      purrMood: 'cozy',
      purrDurationMs: 2400,
      purrVolume: 0.64,
    };
  }

  if (params.category === 'COMMUNICATION') {
    return {
      type: 'meow_and_purr',
      meowVariant: 'chat',
      purrMood: 'playful',
      purrDurationMs: 2150,
      purrVolume: 0.60,
    };
  }

  if (params.category === 'SLEEP') {
    return {
      type: 'purr_only',
      purrMood: 'sleepy',
      purrDurationMs: 4200,
      purrVolume: 0.68,
    };
  }

  // Other categories: NO meow, only occasionally (~20%) a short gentle purr
  const roll = params.randomValue ?? Math.random();
  if (roll < 0.2) {
    return {
      type: 'purr_only',
      purrMood: 'any',
      purrDurationMs: 1500,
      purrVolume: 0.50,
    };
  }

  return { type: 'none' };
};

const purrAudioPool = new Map<string, HTMLAudioElement>();
const purrBufferCache = new Map<string, AudioBuffer>();
const purrBufferInFlight = new Map<string, Promise<AudioBuffer | null>>();
let activePurrAudio: HTMLAudioElement | null = null;
let activePurrSource: AudioBufferSourceNode | null = null;
let activePurrGain: GainNode | null = null;
let lastPurrPresetId: string | null = null;
let purrFadeTimer: number | null = null;
let purrStopTimer: number | null = null;

const loadPurrBuffer = (src: string): Promise<AudioBuffer | null> => {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const cached = purrBufferCache.get(src);
  if (cached) return Promise.resolve(cached);

  const pending = purrBufferInFlight.get(src);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return null;
      const res = await fetch(src);
      if (!res.ok) return null;
      const arrayBuffer = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      purrBufferCache.set(src, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      purrBufferInFlight.delete(src);
    }
  })();

  purrBufferInFlight.set(src, promise);
  return promise;
};

/**
 * Preloads & decodes both real cat purring MP3 files into Web Audio buffers
 * so purring never fails autoplay checks inside timers on deployed websites.
 */
export const preloadCatPurrAudio = () => {
  if (typeof window === 'undefined') return;
  void loadPurrBuffer(CAT_PURR_AUDIO_SRC);
  void loadPurrBuffer(CAT_PURR_AUDIO_SRC_2);
};

export const stopCatPurr = () => {
  if (purrFadeTimer !== null) {
    window.clearInterval(purrFadeTimer);
    purrFadeTimer = null;
  }
  if (purrStopTimer !== null) {
    window.clearTimeout(purrStopTimer);
    purrStopTimer = null;
  }
  if (activePurrSource) {
    try {
      if (activePurrGain && audioCtx) {
        const now = audioCtx.currentTime;
        activePurrGain.gain.cancelScheduledValues(now);
        activePurrGain.gain.setTargetAtTime(0.0001, now, 0.015);
      }
      activePurrSource.stop(audioCtx ? audioCtx.currentTime + 0.05 : undefined);
    } catch {
      // ignore if already stopped
    }
    activePurrSource = null;
    activePurrGain = null;
  }
  if (activePurrAudio) {
    try {
      activePurrAudio.pause();
      activePurrAudio.volume = 0;
    } catch {
      // ignore
    }
    activePurrAudio = null;
  }
  purrAudioPool.forEach((audioEl) => {
    try {
      audioEl.pause();
      audioEl.volume = 0;
    } catch {
      // ignore
    }
  });
};

export interface PlayCatPurrOptions {
  durationMs?: number;
  peakVolume?: number;
  mood?: CatPurrMood;
  stage?: string;
}

/**
 * Plays a smoothly faded, subtly pitch-shifted excerpt from one of the 8 real cat purr presets.
 * Prefers Web Audio AudioBufferSourceNode (works reliably inside timers & across all browsers)
 * with seamless fallback to HTMLAudioElement while buffers decode on first playback.
 */
export const playCatPurr = (
  durationOrOptions: number | PlayCatPurrOptions = 2400,
  peakVolumeArg: number = 0.65
): CatPurrPreset | null => {
  try {
    if (typeof window === 'undefined') return null;
    stopCatPurr();

    const opts: PlayCatPurrOptions =
      typeof durationOrOptions === 'number'
        ? { durationMs: durationOrOptions, peakVolume: peakVolumeArg }
        : durationOrOptions;

    const durationMs = opts.durationMs ?? 2400;
    const peakVolume = opts.peakVolume ?? 0.65;
    const mood = opts.mood ?? 'any';

    const preset = pickCatPurrPreset(mood, lastPurrPresetId);
    lastPurrPresetId = preset.id;

    // Gentle pitch-shift: preset pitch + subtle stage nuance + tiny organic jitter
    const stagePitchNudge =
      opts.stage === 'baby'
        ? 1.04
        : opts.stage === 'kitten'
        ? 1.02
        : opts.stage === 'master' || opts.stage === 'cosmic'
        ? 0.96
        : 1.0;
    const microJitter = 0.985 + Math.random() * 0.03;
    const finalRate = Math.max(0.85, Math.min(1.18, preset.pitchRate * stagePitchNudge * microJitter));
    const clampedPeak = Math.max(0.08, Math.min(0.95, peakVolume));

    const playWithWebAudio = (ctx: AudioContext, buffer: AudioBuffer) => {
      const startWebAudio = () => {
        const now = ctx.currentTime;
        const durationSec = durationMs / 1000;
        const fadeInSec = Math.min(0.28, durationSec * 0.18);
        const fadeOutSec = Math.min(0.68, durationSec * 0.30);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.setValueAtTime(finalRate, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(clampedPeak, now + fadeInSec);
        gain.gain.setValueAtTime(clampedPeak, Math.max(now + fadeInSec, now + durationSec - fadeOutSec));
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

        source.connect(gain);
        gain.connect(ctx.destination);

        const offsetJitter = (Math.random() - 0.5) * 0.35;
        const desired = Math.max(0, preset.startSec + offsetJitter);
        const safeStart = buffer.duration > 1 ? desired % Math.max(0.5, buffer.duration - 0.4) : 0;

        activePurrSource = source;
        activePurrGain = gain;
        source.onended = () => {
          if (activePurrSource === source) {
            activePurrSource = null;
            activePurrGain = null;
          }
        };

        source.start(now, safeStart);
        source.stop(now + durationSec + 0.05);
      };

      if (ctx.state === 'suspended') {
        void ctx.resume().then(startWebAudio).catch(() => {});
      } else {
        startWebAudio();
      }
    };

    const ctx = getAudioContext();
    const cachedBuffer = purrBufferCache.get(preset.src);
    if (ctx && cachedBuffer) {
      playWithWebAudio(ctx, cachedBuffer);
      return preset;
    }

    // Start decoding both files in the background for crisp Web Audio playback on next plays
    preloadCatPurrAudio();

    if (typeof Audio === 'undefined') return preset;

    let audio = purrAudioPool.get(preset.src);
    if (!audio) {
      audio = new Audio(preset.src);
      audio.preload = 'auto';
      purrAudioPool.set(preset.src, audio);
    }

    audio.loop = true;

    const pitchedAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in pitchedAudio) pitchedAudio.preservesPitch = false;
    if ('mozPreservesPitch' in pitchedAudio) pitchedAudio.mozPreservesPitch = false;
    if ('webkitPreservesPitch' in pitchedAudio) pitchedAudio.webkitPreservesPitch = false;
    audio.playbackRate = finalRate;

    const applyStartOffset = () => {
      if (!audio) return;
      const offsetJitter = (Math.random() - 0.5) * 0.35;
      const desired = Math.max(0, preset.startSec + offsetJitter);
      const safeStart =
        audio.duration && Number.isFinite(audio.duration) && audio.duration > 1
          ? Math.min(desired, Math.max(0, audio.duration - 0.8))
          : desired;
      try {
        audio.currentTime = safeStart;
      } catch {
        // ignore if seek not yet ready
      }
    };

    if (audio.readyState >= 1) {
      applyStartOffset();
    } else {
      audio.addEventListener('loadedmetadata', applyStartOffset, { once: true });
    }

    audio.volume = 0.04;
    activePurrAudio = audio;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // If HTMLAudio autoplay is blocked inside a timer, fall back to Web Audio once decoded
        if (ctx) {
          void loadPurrBuffer(preset.src).then((buf) => {
            if (buf && activePurrAudio === audio) {
              activePurrAudio = null;
              playWithWebAudio(ctx, buf);
            }
          });
        }
      });
    }

    const startedAt = Date.now();
    const fadeInMs = Math.min(280, Math.round(durationMs * 0.18));
    const fadeOutMs = Math.min(680, Math.round(durationMs * 0.30));

    purrFadeTimer = window.setInterval(() => {
      if (!activePurrAudio) return;
      const elapsed = Date.now() - startedAt;
      if (elapsed < fadeInMs) {
        activePurrAudio.volume = Math.max(0.02, (elapsed / fadeInMs) * clampedPeak);
      } else if (elapsed > durationMs - fadeOutMs) {
        const remaining = Math.max(0, durationMs - elapsed);
        activePurrAudio.volume = Math.max(0.001, (remaining / fadeOutMs) * clampedPeak);
      } else {
        activePurrAudio.volume = clampedPeak;
      }
    }, 40);

    purrStopTimer = window.setTimeout(() => {
      stopCatPurr();
    }, durationMs + 60);

    return preset;
  } catch (e) {
    console.warn("Cat purr error", e);
    return null;
  }
};

/**
 * Synthesizes a clear, warm, pleasant musical cat "мяу" with distinct contours for:
 * - 'pet'  : warm gentle meow when petting the cat
 * - 'love' : tender, affectionate melodic "мя~ау"
 * - 'chat' : lively, inquisitive conversational "м-яу!" (distinct from 'love')
 */
export const playCatMeow = (variant: CatMeowVariant = 'pet', stage?: string) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const scheduleMeow = () => {
      const now = ctx.currentTime;
      const stageMul = getMeowPitchMultiplier(stage);
      const jitter = 0.95 + Math.random() * 0.10;
      const mul = stageMul * jitter;

      const duration =
        variant === 'love'
          ? 0.56
          : variant === 'chat'
          ? 0.40
          : variant === 'excited'
          ? 0.50
          : variant === 'happy'
          ? 0.44
          : 0.48;

      // Warm voiced source: triangle fundamental + soft sawtooth harmonic
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const vibOsc = ctx.createOscillator();
      const vibGain = ctx.createGain();

      oscMain.type = 'triangle';
      oscHarm.type = 'sawtooth';
      vibOsc.type = 'sine';
      vibOsc.frequency.setValueAtTime(variant === 'love' ? 5.6 : variant === 'chat' ? 7.2 : 6.2, now);
      vibGain.gain.setValueAtTime((variant === 'love' ? 12 : 9) * mul, now);

      let startFreq: number;
      let peakFreq: number;
      let endFreq: number;
      let peakPoint = 0.34;

      if (variant === 'love') {
        // Soft, tender rising-then-melting sigh ("мя~ау")
        startFreq = 440 * mul;
        peakFreq = 720 * mul;
        endFreq = 390 * mul;
        peakPoint = 0.40;
      } else if (variant === 'chat') {
        // Bright, curious conversational chirp-meow with an upbeat question lift ("м-яу?")
        startFreq = 520 * mul;
        peakFreq = 830 * mul;
        endFreq = 660 * mul;
        peakPoint = 0.52;
      } else if (variant === 'excited') {
        startFreq = 540 * mul;
        peakFreq = 840 * mul;
        endFreq = 580 * mul;
      } else if (variant === 'happy') {
        startFreq = 500 * mul;
        peakFreq = 760 * mul;
        endFreq = 520 * mul;
      } else {
        startFreq = 460 * mul;
        peakFreq = 700 * mul;
        endFreq = 420 * mul;
      }

      oscMain.frequency.setValueAtTime(startFreq, now);
      oscMain.frequency.exponentialRampToValueAtTime(peakFreq, now + duration * peakPoint);
      oscMain.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

      oscHarm.frequency.setValueAtTime(startFreq * 1.003, now);
      oscHarm.frequency.exponentialRampToValueAtTime(peakFreq * 1.003, now + duration * peakPoint);
      oscHarm.frequency.exponentialRampToValueAtTime(endFreq * 1.003, now + duration);

      vibOsc.connect(vibGain);
      vibGain.connect(oscMain.frequency);
      vibGain.connect(oscHarm.frequency);

      // Parallel chain: warm fundamental body + expressive vocal formant so meow is clear & full-bodied
      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(variant === 'love' ? 0.42 : 0.36, now);

      const mainMix = ctx.createGain();
      const harmMix = ctx.createGain();
      mainMix.gain.setValueAtTime(0.85, now);
      harmMix.gain.setValueAtTime(variant === 'chat' ? 0.36 : 0.28, now);

      oscMain.connect(bodyGain);
      oscMain.connect(mainMix);
      oscHarm.connect(harmMix);

      // Vocal-tract formant filter ("м-я-а-у")
      const formant1 = ctx.createBiquadFilter();
      formant1.type = 'bandpass';
      formant1.Q.setValueAtTime(variant === 'chat' ? 2.4 : 2.0, now);
      formant1.frequency.setValueAtTime((variant === 'chat' ? 780 : 680) * mul, now);
      formant1.frequency.exponentialRampToValueAtTime(
        (variant === 'chat' ? 1480 : 1280) * mul,
        now + duration * peakPoint
      );
      formant1.frequency.exponentialRampToValueAtTime(
        (variant === 'chat' ? 880 : 590) * mul,
        now + duration
      );

      const formantBoost = ctx.createGain();
      formantBoost.gain.setValueAtTime(1.35, now);

      const warmthLowpass = ctx.createBiquadFilter();
      warmthLowpass.type = 'lowpass';
      warmthLowpass.frequency.setValueAtTime(variant === 'love' ? 2500 : 2900, now);

      const env = ctx.createGain();
      const peakAmp = variant === 'pet' ? 0.46 : variant === 'love' ? 0.42 : 0.44;
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(peakAmp, now + (variant === 'chat' ? 0.045 : 0.065));
      env.gain.exponentialRampToValueAtTime(peakAmp * 0.86, now + duration * 0.58);
      env.gain.exponentialRampToValueAtTime(0.001, now + duration);

      mainMix.connect(formant1);
      harmMix.connect(formant1);
      formant1.connect(formantBoost);
      formantBoost.connect(warmthLowpass);
      bodyGain.connect(warmthLowpass);
      warmthLowpass.connect(env);
      env.connect(ctx.destination);

      oscMain.start(now);
      oscHarm.start(now);
      vibOsc.start(now);

      const stopTime = now + duration + 0.03;
      oscMain.stop(stopTime);
      oscHarm.stop(stopTime);
      vibOsc.stop(stopTime);
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(scheduleMeow).catch(() => {});
    } else {
      scheduleMeow();
    }
  } catch (e) {
    console.warn("Cat meow error", e);
  }
};


// Helper to strip all emoji symbols and pictorial glyphs so TTS does not speak labels like "клубника" or "сердечко"
export const stripEmojis = (str: string): string => {
  return str
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

// --- Web Speech API ---
export const speakRussianText = (text: string, onEnd?: () => void) => {
  if (!('speechSynthesis' in window)) return;
  // Never overlap narrator/TTS speech with cat purring
  stopCatPurr();
  window.speechSynthesis.cancel();
  
  // Clean all emojis and verbalize math signs explicitly (e.g. 6-2 -> 6 минус 2, 5+1 -> 5 плюс 1)
  let cleaned = stripEmojis(text)
    .replace(/(\d+)\s*-\s*(\d+)/g, '$1 минус $2')
    .replace(/(\d+)\s*\+\s*(\d+)/g, '$1 плюс $2')
    .replace(/\s*-\s*/g, ' минус ')
    .replace(/\s*\+\s*/g, ' плюс ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) {
    if (onEnd) onEnd();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = 'ru-RU';
  utterance.rate = 0.95;
  utterance.pitch = 1.1;

  const voices = window.speechSynthesis.getVoices();
  const ruVoice = voices.find(v => v.lang.startsWith('ru') && v.name.includes('Google')) ||
                  voices.find(v => v.lang.startsWith('ru'));
  if (ruVoice) {
    utterance.voice = ruVoice;
  }
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }
  window.speechSynthesis.speak(utterance);
};

// --- IndexedDB for custom recorded voice ---
const DB_NAME = "TypeCatAudioDB_V30";
const STORE_NAME = "audioBlobs";

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = (event) => resolve((event.target as IDBOpenDBRequest).result);
    request.onerror = (event) => reject((event.target as IDBOpenDBRequest).error);
  });
};

export const saveAudioBlob = async (key: string, blob: Blob) => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(blob, key.toUpperCase());
  } catch (e) {
    console.error("Failed to save audio", e);
  }
};

export const getAudioBlob = async (key: string): Promise<Blob | null> => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(key.toUpperCase());
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

export const playCustomOrSpeech = async (text: string, onEnd?: () => void) => {
  // Never overlap voice playback with cat purring
  stopCatPurr();
  const blob = await getAudioBlob(text);
  if (blob) {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    if (onEnd) {
      audio.onended = () => {
        URL.revokeObjectURL(url);
        onEnd();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        onEnd();
      };
    }
    audio.play().catch(() => {
      speakRussianText(text, onEnd);
    });
  } else {
    speakRussianText(text, onEnd);
  }
};
