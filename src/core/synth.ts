import type { StreamFrame } from './link';
import { clamp, midiToFreq } from '../util';

/**
 * Sintetizador local das duas LUMI Keys / Piano M.
 *
 * Cada unidade tem timbre, volume e expressão próprios (Strike, Glide,
 * Pressão, Lift). O barramento master é publicado no link /ws/rig do LoopForge
 * como PCM estéreo, do mesmo jeito que o RigForge faz.
 */

export interface SynthPreset {
  id: string;
  code: string;
  name: string;
  engine: 'subtractive' | 'fm';
  blurb: string;
  color: string;
  oscs?: Array<{ type: OscillatorType; semis: number; detune: number; level: number }>;
  sub?: { semis: number; level: number };
  filter?: { base: number; q: number; envAmount: number; envAttack: number; envDecay: number; envSustain: number; keyTrack: number };
  carrier?: OscillatorType;
  mod?: OscillatorType;
  ratio?: number;
  index?: number;
  indexDecay?: number;
  indexSustain?: number;
  amp: { attack: number; decay: number; sustain: number; release: number; velocity: number };
  pressure?: { bright: number; index: number; vibrato: number; gain: number };
  reverb: number;
  delay: number;
  volume: number;
  glideDefault?: boolean;
}

export const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: '101',
    code: '101',
    name: 'Piano M',
    engine: 'fm',
    blurb: 'Piano elétrico FM, macio no toque leve e cintilante no forte',
    color: '#d8ff4a',
    carrier: 'sine',
    mod: 'sine',
    ratio: 2,
    index: 2.3,
    indexDecay: 0.5,
    indexSustain: 0.12,
    amp: { attack: 0.002, decay: 1.15, sustain: 0.2, release: 0.55, velocity: 0.85 },
    pressure: { bright: 0, index: 1.3, vibrato: 0, gain: 0.12 },
    reverb: 0.24,
    delay: 0.08,
    volume: 0.8,
  },
  {
    id: '102',
    code: '102',
    name: 'Campanela FM',
    engine: 'fm',
    blurb: 'Sino cristalino com cauda longa, ideal para arpejos',
    color: '#5ad7ff',
    carrier: 'sine',
    mod: 'sine',
    ratio: 3.5,
    index: 3.3,
    indexDecay: 0.85,
    indexSustain: 0.04,
    amp: { attack: 0.001, decay: 1.7, sustain: 0.05, release: 1.5, velocity: 0.8 },
    pressure: { bright: 0, index: 1.7, vibrato: 0, gain: 0.08 },
    reverb: 0.42,
    delay: 0.16,
    volume: 0.72,
  },
  {
    id: '201',
    code: '201',
    name: 'Neon Pad',
    engine: 'subtractive',
    blurb: 'Pad analógico de serras detunadas, abre com a pressão',
    color: '#b79bff',
    oscs: [
      { type: 'sawtooth', semis: 0, detune: -8, level: 0.5 },
      { type: 'sawtooth', semis: 0, detune: 9, level: 0.5 },
      { type: 'triangle', semis: 12, detune: 3, level: 0.2 },
    ],
    sub: { semis: -12, level: 0.32 },
    filter: { base: 1250, q: 0.9, envAmount: 900, envAttack: 0.06, envDecay: 0.7, envSustain: 0.45, keyTrack: 0.35 },
    amp: { attack: 0.09, decay: 0.6, sustain: 0.78, release: 0.95, velocity: 0.6 },
    pressure: { bright: 2400, index: 0, vibrato: 11, gain: 0.06 },
    reverb: 0.4,
    delay: 0.2,
    volume: 0.6,
  },
  {
    id: '202',
    code: '202',
    name: 'Acid Keys',
    engine: 'subtractive',
    blurb: 'Filtro ressonante com envelope rápido e glide no toque',
    color: '#ffb35c',
    oscs: [
      { type: 'sawtooth', semis: 0, detune: 0, level: 0.72 },
      { type: 'square', semis: -12, detune: 0, level: 0.32 },
    ],
    filter: { base: 470, q: 8.2, envAmount: 2400, envAttack: 0.004, envDecay: 0.22, envSustain: 0.16, keyTrack: 0.5 },
    amp: { attack: 0.004, decay: 0.26, sustain: 0.62, release: 0.17, velocity: 0.9 },
    pressure: { bright: 2800, index: 0, vibrato: 4, gain: 0.08 },
    reverb: 0.1,
    delay: 0.22,
    volume: 0.6,
    glideDefault: true,
  },
  {
    id: '203',
    code: '203',
    name: 'Cordas Quentes',
    engine: 'subtractive',
    blurb: 'Cordas analógicas com ataque lento e muita cauda',
    color: '#ff8a7a',
    oscs: [
      { type: 'sawtooth', semis: 0, detune: -11, level: 0.44 },
      { type: 'sawtooth', semis: 0, detune: 12, level: 0.44 },
      { type: 'triangle', semis: -12, detune: 0, level: 0.28 },
    ],
    filter: { base: 1900, q: 0.7, envAmount: 700, envAttack: 0.18, envDecay: 0.9, envSustain: 0.5, keyTrack: 0.3 },
    amp: { attack: 0.22, decay: 0.7, sustain: 0.82, release: 1.15, velocity: 0.55 },
    pressure: { bright: 1800, index: 0, vibrato: 9, gain: 0.05 },
    reverb: 0.46,
    delay: 0.14,
    volume: 0.58,
  },
  {
    id: '301',
    code: '301',
    name: 'Baixo Sub',
    engine: 'subtractive',
    blurb: 'Baixo redondo com sub oitava e glide para linhas',
    color: '#8cffb5',
    oscs: [
      { type: 'square', semis: 0, detune: 0, level: 0.42 },
      { type: 'sawtooth', semis: 0, detune: -6, level: 0.34 },
    ],
    sub: { semis: -12, level: 0.56 },
    filter: { base: 250, q: 2.6, envAmount: 1500, envAttack: 0.003, envDecay: 0.28, envSustain: 0.22, keyTrack: 0.35 },
    amp: { attack: 0.003, decay: 0.3, sustain: 0.74, release: 0.14, velocity: 0.75 },
    pressure: { bright: 1500, index: 0, vibrato: 0, gain: 0.05 },
    reverb: 0.04,
    delay: 0.05,
    volume: 0.66,
    glideDefault: true,
  },
];

export function getPreset(id: string): SynthPreset {
  return SYNTH_PRESETS.find((preset) => preset.id === id) ?? SYNTH_PRESETS[0];
}

export interface NoteOptions {
  velocity: number;
  pressure?: number;
  channel?: number;
  lift?: number;
}

export interface VoiceLike {
  readonly id: number;
  readonly midi: number;
  readonly channel: number;
  readonly velocity: number;
  readonly startedAt: number;
  pressure: number;
  glide: number;
  lift: number;
  released: boolean;
  done: boolean;
  setPressure(value: number): void;
  setGlide(semitones: number): void;
  release(lift: number): void;
  stopNow(): void;
}

let voiceSeq = 1;
const EPS = 0.00015;

function holdParam(param: AudioParam, now: number) {
  const anyParam = param as any;
  if (typeof anyParam.cancelAndHoldAtTime === 'function') {
    anyParam.cancelAndHoldAtTime(now);
  } else {
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(EPS, param.value), now);
  }
}

abstract class BaseVoice implements VoiceLike {
  readonly id = voiceSeq++;
  readonly channel: number;
  readonly startedAt = performance.now();
  pressure = 0.3;
  glide = 0;
  lift = 0;
  released = false;
  done = false;
  protected amp: GainNode;
  protected sustainLevel = 0.05;
  protected attackEnd = 0;
  protected sources: AudioScheduledSourceNode[] = [];
  protected disposables: AudioNode[] = [];
  protected primary: AudioScheduledSourceNode | null = null;
  protected onEnded: (voice: BaseVoice) => void;

  constructor(
    protected ctx: AudioContext,
    protected dest: AudioNode,
    protected preset: SynthPreset,
    readonly midi: number,
    readonly velocity: number,
    channel: number,
    onEnded: (voice: BaseVoice) => void,
  ) {
    this.channel = channel;
    this.onEnded = onEnded;
    this.amp = ctx.createGain();
    this.amp.gain.value = EPS;
    this.amp.connect(dest);
  }

  protected scheduleAmp(t0: number) {
    const env = this.preset.amp;
    const vel = clamp(this.velocity, 0.05, 1);
    const peak = clamp(0.46 * Math.pow(vel, 1.08) * (0.62 + 0.38 * env.velocity), 0.02, 0.62);
    this.sustainLevel = Math.max(0.0006, peak * env.sustain);
    const g = this.amp.gain;
    g.setValueAtTime(EPS, t0);
    g.exponentialRampToValueAtTime(peak, t0 + Math.max(0.002, env.attack));
    g.exponentialRampToValueAtTime(this.sustainLevel, t0 + Math.max(0.002, env.attack) + Math.max(0.01, env.decay));
    this.attackEnd = t0 + env.attack;
  }

  protected boostLevel(amount: number) {
    const now = this.ctx.currentTime;
    if (now > this.attackEnd && !this.released) {
      this.amp.gain.setTargetAtTime(Math.max(0.0006, this.sustainLevel * (1 + amount)), now, 0.06);
    }
  }

  abstract setPressure(value: number): void;
  abstract setGlide(semitones: number): void;

  release(lift: number) {
    if (this.released) return;
    this.released = true;
    this.lift = clamp(lift, 0, 1);
    const now = this.ctx.currentTime;
    const releaseTime = Math.max(0.035, this.preset.amp.release * (1.18 - 0.58 * this.lift));
    holdParam(this.amp.gain, now);
    this.amp.gain.exponentialRampToValueAtTime(EPS, now + releaseTime);
    const stopAt = now + releaseTime + 0.03;
    for (const source of this.sources) {
      try {
        source.stop(stopAt);
      } catch {
        /* já parou */
      }
    }
  }

  stopNow() {
    if (this.done) return;
    const now = this.ctx.currentTime;
    try {
      holdParam(this.amp.gain, now);
      this.amp.gain.exponentialRampToValueAtTime(EPS, now + 0.02);
    } catch {
      /* noop */
    }
    for (const source of this.sources) {
      try {
        source.stop(now + 0.04);
      } catch {
        /* noop */
      }
    }
    this.released = true;
  }

  protected finish() {
    if (this.done) return;
    this.done = true;
    for (const node of [this.amp, ...this.disposables]) {
      try {
        node.disconnect();
      } catch {
        /* noop */
      }
    }
    this.onEnded(this);
  }
}

class SubtractiveVoice extends BaseVoice {
  private filter: BiquadFilterNode;
  private cutoffBase: number;
  private detuneTargets: Array<{ osc: OscillatorNode; baseDetune: number }> = [];
  private vibratoGain: GainNode | null = null;

  constructor(
    ctx: AudioContext,
    dest: AudioNode,
    preset: SynthPreset,
    midi: number,
    velocity: number,
    channel: number,
    onEnded: (voice: BaseVoice) => void,
  ) {
    super(ctx, dest, preset, midi, velocity, channel, onEnded);
    const t0 = ctx.currentTime + 0.004;
    const p = preset.pressure ?? { bright: 0, index: 0, vibrato: 0, gain: 0 };
    const base = midiToFreq(midi);
    const mix = ctx.createGain();
    mix.gain.value = 0.44;

    for (const spec of preset.oscs ?? []) {
      const osc = ctx.createOscillator();
      osc.type = spec.type;
      osc.frequency.value = base * Math.pow(2, spec.semis / 12);
      osc.detune.value = spec.detune;
      const g = ctx.createGain();
      g.gain.value = spec.level;
      osc.connect(g).connect(mix);
      osc.start(t0);
      this.sources.push(osc);
      this.disposables.push(g);
      this.detuneTargets.push({ osc, baseDetune: spec.detune });
    }
    if (preset.sub) {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = base * Math.pow(2, preset.sub.semis / 12);
      const g = ctx.createGain();
      g.gain.value = preset.sub.level;
      sub.connect(g).connect(mix);
      sub.start(t0);
      this.sources.push(sub);
      this.disposables.push(g);
      this.detuneTargets.push({ osc: sub, baseDetune: 0 });
    }

    const fp = preset.filter ?? { base: 2400, q: 0.8, envAmount: 0, envAttack: 0.01, envDecay: 0.3, envSustain: 0.3, keyTrack: 0.3 };
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = fp.q;
    this.cutoffBase = clamp(fp.base * Math.pow(2, ((midi - 60) / 12) * fp.keyTrack), 70, 14000);
    const vel = clamp(velocity, 0.05, 1);
    const peakCut = clamp(this.cutoffBase + fp.envAmount * (0.35 + 0.65 * vel), 90, 17000);
    const sustainCut = clamp(this.cutoffBase + (peakCut - this.cutoffBase) * fp.envSustain, 80, 17000);
    this.filter.frequency.setValueAtTime(this.cutoffBase, t0);
    this.filter.frequency.exponentialRampToValueAtTime(peakCut, t0 + Math.max(0.002, fp.envAttack));
    this.filter.frequency.exponentialRampToValueAtTime(sustainCut, t0 + Math.max(0.002, fp.envAttack) + Math.max(0.01, fp.envDecay));

    mix.connect(this.filter).connect(this.amp);
    this.disposables.push(mix, this.filter);

    if (p.vibrato > 0) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 5.4;
      const vg = ctx.createGain();
      vg.gain.value = 0;
      lfo.connect(vg);
      for (const target of this.detuneTargets) vg.connect(target.osc.detune);
      lfo.start(t0);
      this.vibratoGain = vg;
      this.sources.push(lfo);
      this.disposables.push(vg);
      this.primary = this.sources[0];
    } else {
      this.primary = this.sources[0];
    }
    if (this.primary) this.primary.onended = () => this.finish();

    this.scheduleAmp(t0);
  }

  setPressure(value: number) {
    this.pressure = clamp(value, 0, 1);
    const now = this.ctx.currentTime;
    const p = this.preset.pressure ?? { bright: 0, index: 0, vibrato: 0, gain: 0 };
    if (p.bright > 0) {
      const target = clamp(this.cutoffBase + this.pressure * p.bright, 80, 18000);
      this.filter.frequency.setTargetAtTime(target, now, 0.045);
    }
    if (this.vibratoGain) this.vibratoGain.gain.setTargetAtTime(this.pressure * p.vibrato, now, 0.05);
    if (p.gain > 0) this.boostLevel(this.pressure * p.gain * 3.2);
  }

  setGlide(semitones: number) {
    this.glide = clamp(semitones, -24, 24);
    const now = this.ctx.currentTime;
    for (const target of this.detuneTargets) {
      target.osc.detune.setTargetAtTime(target.baseDetune + this.glide * 100, now, 0.016);
    }
  }
}

class FmVoice extends BaseVoice {
  private carrier: OscillatorNode;
  private modulator: OscillatorNode;
  private modGain: GainNode;
  private baseFreq: number;
  private ratio: number;
  private indexSustain: number;
  private indexPress: number;

  constructor(
    ctx: AudioContext,
    dest: AudioNode,
    preset: SynthPreset,
    midi: number,
    velocity: number,
    channel: number,
    onEnded: (voice: BaseVoice) => void,
  ) {
    super(ctx, dest, preset, midi, velocity, channel, onEnded);
    const t0 = ctx.currentTime + 0.004;
    this.baseFreq = midiToFreq(midi);
    this.ratio = preset.ratio ?? 2;
    this.indexPress = preset.pressure?.index ?? 1;
    const vf = 0.45 + 0.55 * clamp(velocity, 0.05, 1);
    const indexLevel = (preset.index ?? 2) * vf;
    this.indexSustain = indexLevel * (preset.indexSustain ?? 0.1);

    this.carrier = ctx.createOscillator();
    this.carrier.type = preset.carrier ?? 'sine';
    this.carrier.frequency.value = this.baseFreq;
    this.modulator = ctx.createOscillator();
    this.modulator.type = preset.mod ?? 'sine';
    this.modulator.frequency.value = this.baseFreq * this.ratio;
    this.modGain = ctx.createGain();
    const startGain = Math.max(0.01, this.baseFreq * this.ratio * indexLevel);
    this.modGain.gain.setValueAtTime(startGain, t0);
    this.modGain.gain.exponentialRampToValueAtTime(
      Math.max(0.01, this.baseFreq * this.ratio * this.indexSustain),
      t0 + Math.max(0.02, preset.indexDecay ?? 0.5),
    );
    this.modulator.connect(this.modGain).connect(this.carrier.frequency);
    this.carrier.connect(this.amp);
    this.carrier.start(t0);
    this.modulator.start(t0);
    this.sources.push(this.carrier, this.modulator);
    this.disposables.push(this.modGain, this.modulator, this.carrier);
    this.primary = this.carrier;
    this.carrier.onended = () => this.finish();
    this.scheduleAmp(t0);
  }

  private updateMod() {
    const now = this.ctx.currentTime;
    const freq = this.baseFreq * Math.pow(2, this.glide / 12);
    const index = this.indexSustain + this.pressure * this.indexPress;
    this.modGain.gain.setTargetAtTime(Math.max(0.01, freq * this.ratio * index), now, 0.05);
  }

  setPressure(value: number) {
    this.pressure = clamp(value, 0, 1);
    this.updateMod();
    const p = this.preset.pressure;
    if (p?.gain) this.boostLevel(this.pressure * p.gain * 2.4);
  }

  setGlide(semitones: number) {
    this.glide = clamp(semitones, -24, 24);
    const now = this.ctx.currentTime;
    const freq = this.baseFreq * Math.pow(2, this.glide / 12);
    this.carrier.frequency.setTargetAtTime(freq, now, 0.02);
    this.modulator.frequency.setTargetAtTime(freq * this.ratio, now, 0.02);
    this.updateMod();
  }
}

function makeImpulse(ctx: AudioContext, seconds = 2.6, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - Math.exp(-i / 120));
    }
  }
  return buffer;
}

interface UnitChannel {
  out: GainNode;
  dry: GainNode;
  reverbSend: GainNode;
  delaySend: GainNode;
  preset: SynthPreset;
  volume: number;
}

export class DeskAudio {
  ctx: AudioContext | null = null;
  onStreamFrame: ((frame: StreamFrame) => void) | null = null;
  onVoicesChanged: ((unit: number) => void) | null = null;

  private initPromise: Promise<void> | null = null;
  private units: UnitChannel[] = [];
  private busIn: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private streamTap: GainNode | null = null;
  private streamNode: AudioWorkletNode | null = null;
  private streamSink: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private meterData: Float32Array<ArrayBuffer> | null = null;
  private reverbIn: GainNode | null = null;
  private delayIn: GainNode | null = null;
  private delay: DelayNode | null = null;
  private masterVolume = 0.85;
  private monitorOn = true;
  private streamEnabled = false;
  private streamReady = false;
  private voices: BaseVoice[][] = [[], []];
  private clickBus: GainNode | null = null;
  private clickTimer: number | null = null;
  private clickNext = 0;
  private clickStart = 0;
  private clickBeat = 0;
  private clickBpm = 120;
  private clickBeats = 4;

  constructor(private presetIds: [string, string]) {}

  get ready() {
    return Boolean(this.ctx && this.busIn);
  }

  get sampleRate() {
    return this.ctx?.sampleRate ?? 48000;
  }

  get contextState() {
    return this.ctx?.state ?? 'closed';
  }

  get audioTime() {
    return this.ctx?.currentTime ?? 0;
  }

  setPreset(unit: number, presetId: string) {
    const channel = this.units[unit];
    if (!channel) return;
    const preset = getPreset(presetId);
    channel.preset = preset;
    this.applyChannel(unit);
  }

  setVolume(unit: number, value: number) {
    const channel = this.units[unit];
    if (!channel) return;
    channel.volume = clamp(value, 0, 1.5);
    this.applyChannel(unit);
  }

  private applyChannel(unit: number) {
    const channel = this.units[unit];
    if (!channel || !this.ctx) return;
    const now = this.ctx.currentTime;
    const preset = channel.preset;
    channel.out.gain.setTargetAtTime(clamp(channel.volume, 0, 1.5) * 0.9, now, 0.03);
    channel.dry.gain.setTargetAtTime(0.85, now, 0.03);
    channel.reverbSend.gain.setTargetAtTime(preset.reverb, now, 0.04);
    channel.delaySend.gain.setTargetAtTime(preset.delay, now, 0.04);
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.setup().catch((error) => {
      this.initPromise = null;
      throw error;
    });
    return this.initPromise;
  }

  private async setup() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    try {
      await ctx.audioWorklet.addModule(new URL('worklets/rig-stream.js', document.baseURI).href);
      this.streamReady = true;
    } catch (error) {
      console.warn('Worklet de stream indisponível', error);
    }

    const busIn = ctx.createGain();
    busIn.gain.value = 1;
    this.busIn = busIn;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 20;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.09;
    const streamTap = ctx.createGain();
    streamTap.gain.value = 1;
    const monitorGain = ctx.createGain();
    monitorGain.gain.value = this.monitorOn ? this.masterVolume : 0;
    const clickBus = ctx.createGain();
    clickBus.gain.value = 0.55;
    clickBus.connect(ctx.destination);
    this.clickBus = clickBus;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.7;
    this.compressor = compressor;
    this.limiter = limiter;
    this.streamTap = streamTap;
    this.monitorGain = monitorGain;
    this.analyser = analyser;
    this.meterData = new Float32Array(analyser.fftSize);

    busIn.connect(compressor).connect(limiter).connect(streamTap);
    streamTap.connect(analyser);
    streamTap.connect(monitorGain).connect(ctx.destination);

    // Reverb (convolução com impulso sintético) e delay com feedback.
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx, 2.7, 2.9);
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.62;
    const reverbIn = ctx.createGain();
    reverbIn.connect(reverb).connect(reverbReturn).connect(busIn);
    this.reverbIn = reverbIn;

    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.36;
    this.delay = delay;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.3;
    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 3800;
    const delayReturn = ctx.createGain();
    delayReturn.gain.value = 0.55;
    const delayIn = ctx.createGain();
    delayIn.connect(delay).connect(delayTone).connect(delayReturn).connect(busIn);
    delayTone.connect(delayFeedback).connect(delay);
    this.delayIn = delayIn;

    for (let unit = 0; unit < 2; unit++) {
      const out = ctx.createGain();
      out.gain.value = 0.8;
      const dry = ctx.createGain();
      const reverbSend = ctx.createGain();
      const delaySend = ctx.createGain();
      out.connect(dry).connect(busIn);
      out.connect(reverbSend).connect(reverbIn);
      out.connect(delaySend).connect(delayIn);
      const preset = getPreset(this.presetIds[unit]);
      this.units[unit] = { out, dry, reverbSend, delaySend, preset, volume: 0.8 };
      this.applyChannel(unit);
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        /* aguarda gesto do usuário */
      }
    }
  }

  async resume() {
    await this.init();
    if (this.ctx?.state === 'suspended') await this.ctx.resume();
  }

  setMonitor(on: boolean) {
    this.monitorOn = on;
    if (!this.ctx || !this.monitorGain) return;
    this.monitorGain.gain.setTargetAtTime(on ? this.masterVolume : 0, this.ctx.currentTime, 0.03);
  }

  setMasterVolume(value: number) {
    this.masterVolume = clamp(value, 0, 1.2);
    if (!this.ctx || !this.monitorGain || !this.monitorOn) return;
    this.monitorGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
  }

  setTempo(bpm: number) {
    if (!this.ctx || !this.delay) return;
    // Colcheia pontuada (3/8 do pulso) para o delay respirar junto com a mesa.
    const time = clamp((60 / Math.max(40, bpm)) * 0.75, 0.06, 1.6);
    this.delay.delayTime.setTargetAtTime(time, this.ctx.currentTime, 0.08);
  }

  /* ------------------------------------------------------- metrônomo local */

  get metronomePlaying() {
    return this.clickTimer != null;
  }

  get metronomeBpm() {
    return this.clickBpm;
  }

  startMetronome(bpm: number, beatsPerBar = 4) {
    if (!this.ctx || !this.clickBus) return;
    this.clickBpm = clamp(bpm, 40, 300);
    this.clickBeats = clamp(Math.round(beatsPerBar) || 4, 2, 7);
    if (this.clickTimer != null) return;
    this.clickBeat = 0;
    this.clickNext = this.ctx.currentTime + 0.12;
    this.clickStart = this.clickNext;
    this.scheduleClicks();
    this.clickTimer = window.setInterval(() => this.scheduleClicks(), 40);
  }

  stopMetronome() {
    if (this.clickTimer != null) {
      window.clearInterval(this.clickTimer);
      this.clickTimer = null;
    }
  }

  setMetronomeTempo(bpm: number) {
    this.clickBpm = clamp(bpm, 40, 300);
  }

  metronomeInfo(): { playing: boolean; beat: number; bar: number; phase: number; bpm: number; beats: number } {
    if (!this.ctx || this.clickTimer == null) {
      return { playing: false, beat: 0, bar: 1, phase: 0, bpm: this.clickBpm, beats: this.clickBeats };
    }
    const beatLength = 60 / this.clickBpm;
    const elapsed = Math.max(0, this.ctx.currentTime - this.clickStart);
    const total = elapsed / beatLength;
    return {
      playing: true,
      beat: Math.floor(total) % this.clickBeats,
      bar: Math.floor(total / this.clickBeats) + 1,
      phase: total % 1,
      bpm: this.clickBpm,
      beats: this.clickBeats,
    };
  }

  private scheduleClicks() {
    const ctx = this.ctx;
    if (!ctx || !this.clickBus) return;
    while (this.clickNext < ctx.currentTime + 0.18) {
      const accent = this.clickBeat % this.clickBeats === 0;
      this.click(this.clickNext, accent);
      this.clickNext += 60 / this.clickBpm;
      this.clickBeat += 1;
    }
  }

  private click(at: number, accent: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.clickBus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(accent ? 1680 : 1120, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.42 : 0.26, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
    osc.connect(gain).connect(this.clickBus);
    osc.start(at);
    osc.stop(at + 0.07);
  }

  enableStream() {
    if (!this.ctx || !this.streamTap || !this.streamReady || this.streamEnabled) return;
    if (!this.streamNode) {
      try {
        this.streamNode = new AudioWorkletNode(this.ctx, 'rig-stream', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
        });
        this.streamNode.port.onmessage = (event) => {
          const data = event.data;
          if (data?.type === 'pcm' && this.streamEnabled) {
            this.onStreamFrame?.({ buffer: data.buffer, frames: data.frames, sampleRate: data.sampleRate });
          }
        };
        this.streamSink = this.ctx.createGain();
        this.streamSink.gain.value = 0;
        this.streamNode.connect(this.streamSink).connect(this.ctx.destination);
      } catch (error) {
        console.warn('Stream worklet indisponível', error);
        return;
      }
    }
    try {
      this.streamTap.connect(this.streamNode);
      this.streamEnabled = true;
    } catch {
      /* já conectado */
    }
  }

  disableStream() {
    if (!this.streamEnabled) return;
    try {
      this.streamTap?.disconnect(this.streamNode!);
    } catch {
      /* noop */
    }
    this.streamEnabled = false;
  }

  get streaming() {
    return this.streamEnabled;
  }

  noteOn(unit: number, midi: number, options: NoteOptions): VoiceLike | null {
    const ctx = this.ctx;
    const channel = this.units[unit];
    if (!ctx || !channel) return null;
    const voiceList = this.voices[unit];
    // Polifonia generosa, com roubo da voz mais antiga.
    if (voiceList.length >= 14) {
      const victim = voiceList.reduce((oldest, voice) => (voice.startedAt < oldest.startedAt ? voice : oldest), voiceList[0]);
      victim.stopNow();
    }
    const preset = channel.preset;
    const factory =
      preset.engine === 'fm'
        ? (c: AudioContext, d: AudioNode, p: SynthPreset, m: number, v: number, ch: number, cb: (x: BaseVoice) => void) =>
            new FmVoice(c, d, p, m, v, ch, cb)
        : (c: AudioContext, d: AudioNode, p: SynthPreset, m: number, v: number, ch: number, cb: (x: BaseVoice) => void) =>
            new SubtractiveVoice(c, d, p, m, v, ch, cb);
    const voice = factory(ctx, channel.out, preset, midi, clamp(options.velocity, 0.05, 1), options.channel ?? 2, (ended) => {
      const index = voiceList.indexOf(ended as BaseVoice);
      if (index >= 0) voiceList.splice(index, 1);
      this.onVoicesChanged?.(unit);
    });
    voiceList.push(voice);
    if (typeof options.pressure === 'number') voice.setPressure(options.pressure);
    return voice;
  }

  voicesOf(unit: number): VoiceLike[] {
    return this.voices[unit] ?? [];
  }

  activeVoiceCount(unit: number) {
    return this.voices[unit]?.length ?? 0;
  }

  allNotesOff(unit?: number) {
    const targets = typeof unit === 'number' ? [unit] : [0, 1];
    for (const index of targets) {
      for (const voice of [...(this.voices[index] ?? [])]) voice.stopNow();
    }
  }

  getMeter() {
    if (!this.analyser || !this.meterData) return { rms: 0, peak: 0 };
    this.analyser.getFloatTimeDomainData(this.meterData);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < this.meterData.length; i++) {
      const value = this.meterData[i];
      sum += value * value;
      const abs = Math.abs(value);
      if (abs > peak) peak = abs;
    }
    return { rms: Math.sqrt(sum / this.meterData.length), peak };
  }

  dispose() {
    this.stopMetronome();
    this.disableStream();
    this.allNotesOff();
    try {
      this.ctx?.close();
    } catch {
      /* noop */
    }
    this.ctx = null;
    this.initPromise = null;
  }
}
