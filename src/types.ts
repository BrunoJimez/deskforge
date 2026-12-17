export type ViewId = 'mesa' | 'rc505' | 'lumi' | 'launch';

export interface LinkTrack {
  index: number;
  name: string;
  layers: number;
  hasAudio: boolean;
  muted: boolean;
  soloed: boolean;
  recording: boolean;
  armed: boolean;
  volume: number;
  pan: number;
  low: number;
  mid: number;
  high: number;
  sendReverb: number;
  sendDelay: number;
  peak: number;
  instrument: string | null;
}

export interface LinkState {
  bpm: number;
  playing: boolean;
  loopBars: number;
  beatsPerBar: number;
  metronome: boolean;
  quantize: string;
  position: { bar: number; beat: number; phase: number; countIn: number | null };
  loopDuration: number;
  tracks: LinkTrack[];
  selectedTrack: number;
  master: { filter: number; drive: number; reverb: number; delay: number; volume: number; peak: number; reduction: number };
  rig?: { connected: boolean; peer: boolean; receiving: boolean; latencyMs?: number };
}

export interface LinkStatus {
  /** Integração com o LoopForge ligada (interruptor do usuário). */
  enabled: boolean;
  reachable: boolean;
  appConnected: boolean;
  version: string | null;
  state: LinkState | null;
  streaming: boolean;
  bytesPerSecond: number;
  lastError: string | null;
}

export interface RcMemoryTrack {
  volume: number;
  pan: number;
  low: number;
  mid: number;
  high: number;
  sendReverb: number;
  sendDelay: number;
  mute: boolean;
  solo: boolean;
}

export interface RcMemory {
  name: string;
  createdAt: number;
  bpm: number;
  loopBars: number;
  beatsPerBar: number;
  metronome: boolean;
  master: { filter: number; drive: number; reverb: number; delay: number; volume: number };
  tracks: RcMemoryTrack[];
}

export type LumiColorScheme = 'pro' | 'user' | 'piano' | 'stage' | 'rainbow';

export interface LumiUnitSettings {
  preset: string;
  octave: number;
  scale: number;
  root: number;
  scheme: LumiColorScheme;
  glide: boolean;
  volume: number;
}

export interface LumiSettings {
  monitor: boolean;
  masterVolume: number;
  units: [LumiUnitSettings, LumiUnitSettings];
}

export type LaunchTarget = 'reverb' | 'delay' | 'pan' | 'low' | 'mid' | 'high' | 'trim';
export type LaunchMode = 'device' | 'mute' | 'solo' | 'arm';

export interface LaunchRowMap {
  row1: LaunchTarget;
  row2: LaunchTarget;
  row3: LaunchTarget;
}

export interface LaunchSettings {
  template: number;
  mode: LaunchMode;
  userTemplates: Array<LaunchRowMap | null>;
}

export interface RcSettings {
  bank: 'A' | 'B';
  page: number;
  memory: number;
  memories: Record<string, RcMemory>;
}

export interface DeskSettings {
  view: ViewId;
  alwaysOnTop: boolean;
  /** Quando desligada, o DeskForge funciona sozinho (LUMI, metrônomo local e controles). */
  integration: boolean;
  /** Andamento do metrônomo local usado no modo independente. */
  localBpm: number;
  rc: RcSettings;
  lumi: LumiSettings;
  launch: LaunchSettings;
}

export interface DeskBridgeApi {
  openLoopForge: () => Promise<{ ok: boolean; error?: string }>;
  stageMode: () => Promise<{ ok: boolean; error?: string }>;
  setAlwaysOnTop: (value: boolean) => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  getInfo: () => Promise<{ version: string; platform: string; loopforgeInstalled: boolean }>;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
}

declare global {
  interface Window {
    deskforge?: DeskBridgeApi;
  }
}
