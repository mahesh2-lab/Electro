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
  | 'redo'
  | 'noteStick'
  | 'notePeel'
  | 'noteDelete'
  | 'noteFlip'
  | 'uiClick'
  | 'uiTap';

type FileSampleKey =
  | 'knob'
  | 'multimeter'
  | 'psOn'
  | 'psOff'
  | 'push'
  | 'slideOn'
  | 'slideOff';

type FoleySampleKey = 'paperStick' | 'paperPeel' | 'paperBrush';

type BaseSampleKey = FileSampleKey | FoleySampleKey;

const SAMPLE_URLS: Record<FileSampleKey, string> = {
  knob: '/audiofx/knob.wav',
  multimeter: '/audiofx/multimeter.wav',
  psOn: '/audiofx/pa_switch_on.wav',
  psOff: '/audiofx/ps_switch_off.wav',
  push: '/audiofx/push_button.wav',
  slideOn: '/audiofx/slide_switch_on.wav',
  slideOff: '/audiofx/slide_switch_off.wav',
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
    gain: 0.22,
    rate: 0.94,
    jitter: 0.03,
    cooldownMs: 28,
    filterType: 'lowpass',
    filterFreq: 2500,
    filterQ: 0.6,
  },
  multimeter: {
    sample: 'multimeter',
    gain: 0.34,
    rate: 0.96,
    cooldownMs: 45,
    filterType: 'lowpass',
    filterFreq: 2600,
    filterQ: 0.6,
  },
  psSwitchOn: {
    sample: 'psOn',
    gain: 0.34,
    rate: 0.96,
    cooldownMs: 60,
    filterType: 'lowpass',
    filterFreq: 2400,
    filterQ: 0.6,
  },
  psSwitchOff: {
    sample: 'psOff',
    gain: 0.32,
    rate: 0.95,
    cooldownMs: 60,
    filterType: 'lowpass',
    filterFreq: 2200,
    filterQ: 0.6,
  },
  pushButton: {
    sample: 'push',
    gain: 0.32,
    rate: 0.96,
    cooldownMs: 40,
    filterType: 'lowpass',
    filterFreq: 2500,
    filterQ: 0.6,
  },
  pushRelease: {
    sample: 'slideOff',
    gain: 0.14,
    rate: 1.12,
    cooldownMs: 35,
    maxDurationSec: 0.036,
    filterType: 'bandpass',
    filterFreq: 1150,
    filterQ: 0.6,
  },
  slideSwitchOn: {
    sample: 'slideOn',
    gain: 0.3,
    rate: 0.96,
    cooldownMs: 40,
    filterType: 'lowpass',
    filterFreq: 2400,
    filterQ: 0.6,
  },
  slideSwitchOff: {
    sample: 'slideOff',
    gain: 0.3,
    rate: 0.95,
    cooldownMs: 40,
    filterType: 'lowpass',
    filterFreq: 2200,
    filterQ: 0.6,
  },
  // Tactile Wiring & Workspace Editing carved directly from hardware WAV transients
  wireSnap: {
    sample: 'knob',
    gain: 0.1,
    rate: 1.24,
    jitter: 0.02,
    cooldownMs: 45,
    maxDurationSec: 0.022,
    filterType: 'bandpass',
    filterFreq: 1650,
    filterQ: 0.65,
  },
  wireLatch: {
    sample: 'slideOn',
    gain: 0.24,
    rate: 1.08,
    jitter: 0.02,
    cooldownMs: 40,
    maxDurationSec: 0.044,
    filterType: 'bandpass',
    filterFreq: 1450,
    filterQ: 0.7,
  },
  wireBend: {
    sample: 'knob',
    gain: 0.16,
    rate: 0.84,
    jitter: 0.03,
    cooldownMs: 35,
    maxDurationSec: 0.028,
    filterType: 'lowpass',
    filterFreq: 1750,
  },
  partPlace: {
    sample: 'psOff',
    gain: 0.26,
    rate: 0.65,
    jitter: 0.02,
    cooldownMs: 50,
    maxDurationSec: 0.062,
    filterType: 'lowpass',
    filterFreq: 900,
    filterQ: 0.75,
  },
  partRotate: {
    sample: 'knob',
    gain: 0.17,
    rate: 1.04,
    jitter: 0.02,
    cooldownMs: 35,
    maxDurationSec: 0.032,
    filterType: 'lowpass',
    filterFreq: 2000,
  },
  partDelete: {
    sample: 'slideOff',
    gain: 0.16,
    rate: 0.8,
    cooldownMs: 45,
    maxDurationSec: 0.045,
    filterType: 'lowpass',
    filterFreq: 1500,
  },
  undo: {
    sample: 'knob',
    gain: 0.12,
    rate: 0.86,
    cooldownMs: 35,
    maxDurationSec: 0.028,
    filterType: 'lowpass',
    filterFreq: 1650,
  },
  redo: {
    sample: 'knob',
    gain: 0.12,
    rate: 1.02,
    cooldownMs: 35,
    maxDurationSec: 0.028,
    filterType: 'lowpass',
    filterFreq: 1950,
  },
  // Subtle physical sticky note paper & adhesive foley
  noteStick: {
    sample: 'paperStick',
    gain: 0.12,
    rate: 0.96,
    jitter: 0.04,
    cooldownMs: 60,
  },
  notePeel: {
    sample: 'paperPeel',
    gain: 0.09,
    rate: 0.94,
    jitter: 0.04,
    cooldownMs: 85,
  },
  noteDelete: {
    sample: 'paperPeel',
    gain: 0.11,
    rate: 1.1,
    jitter: 0.03,
    cooldownMs: 55,
  },
  noteFlip: {
    sample: 'paperBrush',
    gain: 0.08,
    rate: 0.98,
    jitter: 0.04,
    cooldownMs: 45,
  },
  uiClick: {
    sample: 'push',
    gain: 0.1,
    rate: 1.22,
    jitter: 0.04,
    cooldownMs: 38,
    maxDurationSec: 0.03,
    filterType: 'lowpass',
    filterFreq: 2100,
    filterQ: 0.7,
  },
  uiTap: {
    sample: 'slideOff',
    gain: 0.06,
    rate: 1.35,
    jitter: 0.05,
    cooldownMs: 38,
    maxDurationSec: 0.022,
    filterType: 'bandpass',
    filterFreq: 1450,
    filterQ: 0.85,
  },
};

export const SFX_STORAGE_KEY = 'cirkit:sfx-enabled:v1';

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

let sfxEnabled = true;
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
    masterGain.gain.value = 0.58;

    const dampShelf = audioCtx.createBiquadFilter();
    dampShelf.type = 'highshelf';
    dampShelf.frequency.value = 2100;
    dampShelf.gain.value = -5.5;

    const dampLowpass = audioCtx.createBiquadFilter();
    dampLowpass.type = 'lowpass';
    dampLowpass.frequency.value = 3400;
    dampLowpass.Q.value = 0.55;

    masterGain.connect(dampShelf);
    dampShelf.connect(dampLowpass);
    dampLowpass.connect(compressor);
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

/** Deterministic PRNG for organic micro-textured paper/adhesive foley buffers. */
function makePrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeOut(buf: Float32Array, targetPeak = 0.85): void {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  if (peak < 1e-5) return;
  const scale = targetPeak / peak;
  for (let i = 0; i < buf.length; i++) {
    buf[i] *= scale;
  }
}

interface TptSvf {
  ic1eq: number;
  ic2eq: number;
}

function stepSvf(
  st: TptSvf,
  x: number,
  fc: number,
  q: number,
  sr: number,
): { lp: number; bp: number; hp: number } {
  const g = Math.tan((Math.PI * Math.min(fc, sr * 0.42)) / sr);
  const k = 1 / q;
  const a1 = 1 / (1 + g * (g + k));
  const a2 = g * a1;
  const a3 = g * a2;
  const v3 = x - st.ic2eq;
  const v1 = a1 * st.ic1eq + a2 * v3;
  const v2 = st.ic2eq + a2 * st.ic1eq + a3 * v3;
  st.ic1eq = 2 * v1 - st.ic1eq;
  st.ic2eq = 2 * v2 - st.ic2eq;
  return { lp: v2, bp: v1, hp: x - k * v1 - v2 };
}

function renderCrispPaperBuffer(
  ctx: AudioContext,
  durationSec: number,
  seed: number,
  sweepStartHz: number,
  sweepEndHz: number,
  q: number,
  hpfHz: number,
  lpfHz: number,
  attackPower: number,
  decayPower: number,
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.round(sr * durationSec));
  const audioBuf = ctx.createBuffer(1, len, sr);
  const data = audioBuf.getChannelData(0);
  const rand = makePrng(seed);

  // Soft pink noise states (natural matte cellulose spectrum)
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let grainLp = 0;
  const hpfState: TptSvf = { ic1eq: 0, ic2eq: 0 };
  const sweepState: TptSvf = { ic1eq: 0, ic2eq: 0 };
  const lpfState: TptSvf = { ic1eq: 0, ic2eq: 0 };

  for (let i = 0; i < len; i++) {
    const t = i / (len - 1 || 1);
    const white = rand() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.2;

    // Gentle organic micro-modulation (~180Hz smooth paper fiber ripple, never periodic buzzing)
    grainLp += 0.025 * (white - grainLp);
    const fiberMod = 0.8 + 0.35 * Math.tanh(grainLp * 3.5);

    const hpOnly = stepSvf(hpfState, pink, hpfHz, 0.707, sr).hp;
    const fc = sweepStartHz + (sweepEndHz - sweepStartHz) * t;
    const sweptBp = stepSvf(sweepState, hpOnly, fc, q, sr).bp;
    const blended = sweptBp * 0.72 + hpOnly * 0.28;
    const smoothed = stepSvf(lpfState, blended, lpfHz, 0.707, sr).lp;

    const env =
      Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), attackPower) *
      Math.pow(1 - t, decayPower);
    data[i] = smoothed * env * fiberMod;
  }

  normalizeOut(data, 0.8);
  return audioBuf;
}

/** Pre-render crisp matte paper & adhesive micro-texture buffers (zero oscillators, zero bass mud). */
function ensurePaperFoleyBuffers(ctx: AudioContext): void {
  if (decodedBuffers.has('paperPeel')) return;

  // 1) paperPeel: damped matte paper peel lifting off (1.75kHz -> 3.1kHz)
  decodedBuffers.set(
    'paperPeel',
    renderCrispPaperBuffer(ctx, 0.088, 0x51a7c3, 1750, 3100, 1.15, 1300, 4400, 0.9, 0.7),
  );

  // 2) paperStick: damped feather-light matte paper settling onto desk (2.6kHz -> 1.55kHz)
  decodedBuffers.set(
    'paperStick',
    renderCrispPaperBuffer(ctx, 0.052, 0x28e9b1, 2600, 1550, 1.05, 1150, 4000, 0.55, 1.2),
  );

  // 3) paperBrush: damped corner page brush on color swap (44ms)
  decodedBuffers.set(
    'paperBrush',
    renderCrispPaperBuffer(ctx, 0.044, 0x7c41d2, 2000, 3300, 1.0, 1350, 4400, 0.8, 0.9),
  );
}

async function loadSample(key: BaseSampleKey): Promise<AudioBuffer | null> {
  const ctx = ensureAudioContext();
  if (!ctx) return null;
  if (key === 'paperStick' || key === 'paperPeel' || key === 'paperBrush') {
    ensurePaperFoleyBuffers(ctx);
    return decodedBuffers.get(key) ?? null;
  }

  const cached = decodedBuffers.get(key);
  if (cached) return cached;
  const inflight = loadingPromises.get(key);
  if (inflight) return inflight;

  if (typeof fetch !== 'function') return null;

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
  ensurePaperFoleyBuffers(ctx);
  (Object.keys(SAMPLE_URLS) as FileSampleKey[]).forEach((k) => {
    void loadSample(k);
  });
}

export function setSfxEnabledState(enabled: boolean, persist = true): void {
  sfxEnabled = enabled;
  if (persist) {
    writeStoredSfxEnabled(enabled);
  }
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

  if (id === 'uiClick' || id === 'uiTap') {
    playTactileTransient(ctx, id === 'uiClick');
    void loadSample(recipe.sample);
    return;
  }

  void loadSample(recipe.sample).then((loaded) => {
    if (loaded && sfxEnabled) {
      playBuffer(ctx, loaded, recipe);
    }
  });
}

function playTactileTransient(ctx: AudioContext, primary: boolean): void {
  if (!masterGain) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  const startFreq = primary ? 280 : 340;
  const endFreq = primary ? 95 : 135;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.026);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(primary ? 0.065 : 0.04, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.036);
}

const BUTTON_SFX_SELECTOR =
  'button:not(:disabled), [role="button"]:not([aria-disabled="true"]), a[class*="btn"], a[class*="Btn"], a.cb-app-nav-link, a.cb-home-shortcut';
const SKIP_SFX_SELECTOR =
  '[data-sfx="off"], [data-no-sfx], .cb-canvas-part, [data-part-id], .cb-part-node, .cb-workspace-canvas svg';
const PRIMARY_SFX_SELECTOR =
  '.primary, [class*="Primary"], [class*="Mint"], [type="submit"], .cb-sim-btn, .cb-dashboard-primary, .cb-login-submit';

function resolveButtonSfx(target: EventTarget | null): SfxId | null {
  if (!(target instanceof Element)) return null;
  const control = target.closest(BUTTON_SFX_SELECTOR);
  if (!control) return null;
  if (control.closest(SKIP_SFX_SELECTOR)) return null;
  if (control.matches(':disabled') || control.getAttribute('aria-disabled') === 'true') {
    return null;
  }
  return control.matches(PRIMARY_SFX_SELECTOR) ? 'uiClick' : 'uiTap';
}

export function installGlobalButtonSfx(): () => void {
  if (typeof document === 'undefined') return () => {};

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const sfx = resolveButtonSfx(event.target);
    if (sfx) playSfx(sfx);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const sfx = resolveButtonSfx(event.target);
    if (sfx) playSfx(sfx);
  };

  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
