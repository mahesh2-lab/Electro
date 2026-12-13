import knobUrl from '../../audiofx/knob.wav';
import multimeterUrl from '../../audiofx/multimeter.wav';
import psSwitchOnUrl from '../../audiofx/pa_switch_on.wav';
import psSwitchOffUrl from '../../audiofx/ps_switch_off.wav';
import pushButtonUrl from '../../audiofx/push_button.wav';
import slideSwitchOffUrl from '../../audiofx/slide_switcch_off.wav';
import slideSwitchOnUrl from '../../audiofx/slide_switch_on.wav';

export type SfxId =
  | 'knob'
  | 'multimeter'
  | 'psSwitchOn'
  | 'psSwitchOff'
  | 'pushButton'
  | 'pushRelease'
  | 'slideSwitchOn'
  | 'slideSwitchOff'
  | 'wireSnap'
  | 'wireLatch'
  | 'wireBend'
  | 'partPlace'
  | 'partRotate'
  | 'partDelete'
  | 'undo'
  | 'redo';

type BaseSampleKey =
  | 'knob'
  | 'multimeter'
  | 'psOn'
  | 'psOff'
  | 'push'
  | 'slideOn'
  | 'slideOff';

const SAMPLE_URLS: Record<BaseSampleKey, string> = {
  knob: knobUrl,
  multimeter: multimeterUrl,
  psOn: psSwitchOnUrl,
  psOff: psSwitchOffUrl,
  push: pushButtonUrl,
  slideOn: slideSwitchOnUrl,
  slideOff: slideSwitchOffUrl,
};

interface SfxRecipe {
  sample: BaseSampleKey;
  gain: number;
  rate: number;
  jitter?: number;
  cooldownMs: number;
  maxDurationSec?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
  filterQ?: number;
}

const SFX_RECIPES: Record<SfxId, SfxRecipe> = {
  knob: {
    sample: 'knob',
    gain: 0.3,
    rate: 1.0,
    jitter: 0.03,
    cooldownMs: 28,
  },
  multimeter: {
    sample: 'multimeter',
    gain: 0.52,
    rate: 1.0,
    cooldownMs: 45,
  },
  psSwitchOn: {
    sample: 'psOn',
    gain: 0.5,
    rate: 1.0,
    cooldownMs: 60,
  },
  psSwitchOff: {
    sample: 'psOff',
    gain: 0.48,
    rate: 1.0,
    cooldownMs: 60,
  },
  pushButton: {
    sample: 'push',
    gain: 0.48,
    rate: 1.0,
    cooldownMs: 40,
  },
  pushRelease: {
    sample: 'slideOff',
    gain: 0.22,
    rate: 1.32,
    cooldownMs: 35,
    maxDurationSec: 0.036,
    filterType: 'highpass',
    filterFreq: 700,
  },
  slideSwitchOn: {
    sample: 'slideOn',
    gain: 0.44,
    rate: 1.0,
    cooldownMs: 40,
  },
  slideSwitchOff: {
    sample: 'slideOff',
    gain: 0.44,
    rate: 1.0,
    cooldownMs: 40,
  },
  // Tactile Wiring & Workspace Editing carved directly from hardware WAV transients
  wireSnap: {
    sample: 'knob',
    gain: 0.14,
    rate: 1.55,
    jitter: 0.02,
    cooldownMs: 45,
    maxDurationSec: 0.022,
    filterType: 'highpass',
    filterFreq: 1400,
  },
  wireLatch: {
    sample: 'slideOn',
    gain: 0.34,
    rate: 1.24,
    jitter: 0.02,
    cooldownMs: 40,
    maxDurationSec: 0.044,
    filterType: 'bandpass',
    filterFreq: 1900,
    filterQ: 0.7,
  },
  wireBend: {
    sample: 'knob',
    gain: 0.22,
    rate: 0.88,
    jitter: 0.03,
    cooldownMs: 35,
    maxDurationSec: 0.028,
    filterType: 'lowpass',
    filterFreq: 2600,
  },
  partPlace: {
    sample: 'psOff',
    gain: 0.34,
    rate: 0.68,
    jitter: 0.02,
    cooldownMs: 50,
    maxDurationSec: 0.062,
    filterType: 'lowpass',
    filterFreq: 1150,
    filterQ: 0.8,
  },
  partRotate: {
    sample: 'knob',
    gain: 0.24,
    rate: 1.18,
    jitter: 0.02,
    cooldownMs: 35,
    maxDurationSec: 0.032,
  },
  partDelete: {
    sample: 'slideOff',
    gain: 0.22,
    rate: 0.82,
    cooldownMs: 45,
    maxDurationSec: 0.045,
    filterType: 'lowpass',
    filterFreq: 2000,
  },
  undo: {
    sample: 'knob',
    gain: 0.16,
    rate: 0.9,
    cooldownMs: 35,
    maxDurationSec: 0.028,
    filterType: 'lowpass',
    filterFreq: 2400,
  },
  redo: {
    sample: 'knob',
    gain: 0.16,
    rate: 1.1,
    cooldownMs: 35,
    maxDurationSec: 0.028,
    filterType: 'lowpass',
    filterFreq: 2800,
  },
};

export const SFX_STORAGE_KEY = 'circuitbench:sfx-enabled:v1';

export function readStoredSfxEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const raw = window.localStorage?.getItem(SFX_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function writeStoredSfxEnabled(enabled: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage?.setItem(SFX_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

let sfxEnabled = readStoredSfxEnabled();
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
const decodedBuffers = new Map<BaseSampleKey, AudioBuffer>();
const loadingPromises = new Map<BaseSampleKey, Promise<AudioBuffer | null>>();
const lastPlayedAt = new Map<SfxId, number>();
let preloadStarted = false;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ensureAudioContext(): AudioContext | null {
  if (audioCtx) return audioCtx;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor({ latencyHint: 'interactive' });
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 6;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.06;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.9;
    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);
    return audioCtx;
  } catch {
    return null;
  }
}

/** Trim leading/trailing silence and peak-normalize an AudioBuffer so hardware clicks trigger with zero latency. */
function trimAndNormalizeBuffer(ctx: AudioContext, raw: AudioBuffer): AudioBuffer {
  const { numberOfChannels, length, sampleRate } = raw;
  if (length === 0 || numberOfChannels === 0) return raw;

  let maxPeak = 0;
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const data = raw.getChannelData(ch);
    channels.push(data);
    for (let i = 0; i < length; i++) {
      const a = Math.abs(data[i]);
      if (a > maxPeak) maxPeak = a;
    }
  }
  if (maxPeak < 1e-4) return raw;

  const startThresh = maxPeak * 0.015;
  const endThresh = maxPeak * 0.004;
  let first = 0;
  let last = length - 1;

  outerStart: for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numberOfChannels; ch++) {
      if (Math.abs(channels[ch][i]) >= startThresh) {
        first = i;
        break outerStart;
      }
    }
  }

  outerEnd: for (let i = length - 1; i >= first; i--) {
    for (let ch = 0; ch < numberOfChannels; ch++) {
      if (Math.abs(channels[ch][i]) >= endThresh) {
        last = i;
        break outerEnd;
      }
    }
  }

  const preRoll = Math.round(sampleRate * 0.001);
  const tailPad = Math.round(sampleRate * 0.01);
  const startIdx = Math.max(0, first - preRoll);
  const endIdx = Math.min(length - 1, last + tailPad);
  const outLen = Math.max(1, endIdx - startIdx + 1);

  const out = ctx.createBuffer(numberOfChannels, outLen, sampleRate);
  const normScale = 0.88 / maxPeak;
  const fadeInSamples = Math.min(preRoll, outLen);
  const fadeOutSamples = Math.min(Math.round(sampleRate * 0.006), outLen);

  for (let ch = 0; ch < numberOfChannels; ch++) {
    const src = channels[ch];
    const dst = out.getChannelData(ch);
    for (let i = 0; i < outLen; i++) {
      let s = src[startIdx + i] * normScale;
      if (fadeInSamples > 1 && i < fadeInSamples) {
        s *= i / fadeInSamples;
      }
      if (fadeOutSamples > 1 && i >= outLen - fadeOutSamples) {
        s *= (outLen - 1 - i) / fadeOutSamples;
      }
      dst[i] = s;
    }
  }
  return out;
}

async function loadSample(key: BaseSampleKey): Promise<AudioBuffer | null> {
  const cached = decodedBuffers.get(key);
  if (cached) return cached;
  const inflight = loadingPromises.get(key);
  if (inflight) return inflight;

  const ctx = ensureAudioContext();
  if (!ctx || typeof fetch !== 'function') return null;

  const promise = (async () => {
    try {
      const res = await fetch(SAMPLE_URLS[key]);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const raw = await ctx.decodeAudioData(arr);
      const clean = trimAndNormalizeBuffer(ctx, raw);
      decodedBuffers.set(key, clean);
      return clean;
    } catch {
      return null;
    } finally {
      loadingPromises.delete(key);
    }
  })();

  loadingPromises.set(key, promise);
  return promise;
}

export function warmUpSfx(): void {
  if (preloadStarted) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  preloadStarted = true;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  (Object.keys(SAMPLE_URLS) as BaseSampleKey[]).forEach((k) => {
    void loadSample(k);
  });
}

export function setSfxEnabledState(enabled: boolean): void {
  sfxEnabled = enabled;
  writeStoredSfxEnabled(enabled);
}

export function getSfxEnabledState(): boolean {
  return sfxEnabled;
}

function playBuffer(ctx: AudioContext, buf: AudioBuffer, recipe: SfxRecipe): void {
  if (!masterGain) return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const jitter = recipe.jitter ? 1 + (Math.random() * 2 - 1) * recipe.jitter : 1;
  src.playbackRate.value = recipe.rate * jitter;

  const gainNode = ctx.createGain();
  if (recipe.maxDurationSec && recipe.maxDurationSec < buf.duration / recipe.rate) {
    const dur = recipe.maxDurationSec;
    gainNode.gain.setValueAtTime(recipe.gain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + dur);
  } else {
    gainNode.gain.value = recipe.gain;
  }

  if (recipe.filterType && recipe.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = recipe.filterType;
    filter.frequency.value = recipe.filterFreq;
    if (recipe.filterQ !== undefined) filter.Q.value = recipe.filterQ;
    src.connect(filter);
    filter.connect(gainNode);
  } else {
    src.connect(gainNode);
  }

  gainNode.connect(masterGain);
  if (recipe.maxDurationSec) {
    src.start(now, 0, recipe.maxDurationSec * src.playbackRate.value + 0.01);
  } else {
    src.start(now);
  }
}

export function playSfx(id: SfxId): void {
  if (!sfxEnabled) return;
  const recipe = SFX_RECIPES[id];
  if (!recipe) return;

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prevMs = lastPlayedAt.get(id) ?? -Infinity;
  if (nowMs - prevMs < recipe.cooldownMs) return;
  lastPlayedAt.set(id, nowMs);

  const ctx = ensureAudioContext();
  if (!ctx) return;

  if (!preloadStarted) {
    warmUpSfx();
  }

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const buf = decodedBuffers.get(recipe.sample);
  if (buf) {
    playBuffer(ctx, buf, recipe);
    return;
  }

  void loadSample(recipe.sample).then((loaded) => {
    if (loaded && sfxEnabled) {
      playBuffer(ctx, loaded, recipe);
    }
  });
}
