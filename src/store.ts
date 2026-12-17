import type { DeskSettings, LaunchMode, LaunchRowMap, LumiColorScheme, LumiUnitSettings, RcMemory, ViewId } from './types';
import { LAUNCH_FACTORY_ROWS, LAUNCH_TARGETS } from './core/launch';
import { LUMI_SCALES } from './core/scales';
import { loadJSON, saveJSON } from './util';

const STORAGE_KEY = 'deskforge.settings.v1';

const VIEWS: ViewId[] = ['mesa', 'rc505', 'lumi', 'launch'];

export function defaultUnit(index: number): LumiUnitSettings {
  return index === 0
    ? { preset: '101', octave: 0, scale: 0, root: 0, scheme: 'pro', glide: true, volume: 0.8 }
    : { preset: '201', octave: 0, scale: 0, root: 0, scheme: 'user', glide: true, volume: 0.8 };
}

export function defaultSettings(): DeskSettings {
  return {
    view: 'mesa',
    alwaysOnTop: false,
    integration: true,
    localBpm: 120,
    rc: { bank: 'A', page: 0, memory: 1, memories: {} },
    lumi: { monitor: true, masterVolume: 0.85, units: [defaultUnit(0), defaultUnit(1)] },
    launch: { template: 8, mode: 'mute', userTemplates: Array.from({ length: 8 }, () => null) },
  };
}

function validTarget(value: unknown, fallback: keyof typeof LAUNCH_TARGETS): keyof typeof LAUNCH_TARGETS {
  return typeof value === 'string' && value in LAUNCH_TARGETS ? (value as keyof typeof LAUNCH_TARGETS) : fallback;
}

function normalizeRows(raw: any): LaunchRowMap | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    row1: validTarget(raw.row1, LAUNCH_FACTORY_ROWS.row1),
    row2: validTarget(raw.row2, LAUNCH_FACTORY_ROWS.row2),
    row3: validTarget(raw.row3, LAUNCH_FACTORY_ROWS.row3),
  };
}

function normalizeUnit(raw: any, index: number): LumiUnitSettings {
  const base = defaultUnit(index);
  if (!raw || typeof raw !== 'object') return base;
  const schemes: LumiColorScheme[] = ['pro', 'user', 'piano', 'stage', 'rainbow'];
  const scale = Number.isInteger(raw.scale) ? Math.max(0, Math.min(LUMI_SCALES.length - 1, raw.scale)) : base.scale;
  const root = Number.isInteger(raw.root) ? Math.max(0, Math.min(11, raw.root)) : base.root;
  const octave = Number.isFinite(Number(raw.octave)) ? Math.max(-4, Math.min(4, Math.round(Number(raw.octave)))) : base.octave;
  return {
    preset: typeof raw.preset === 'string' ? raw.preset : base.preset,
    octave,
    scale,
    root,
    scheme: schemes.includes(raw.scheme) ? raw.scheme : base.scheme,
    glide: typeof raw.glide === 'boolean' ? raw.glide : base.glide,
    volume: Number.isFinite(Number(raw.volume)) ? Math.max(0, Math.min(1.2, Number(raw.volume))) : base.volume,
  };
}

function normalizeMemory(raw: any): RcMemory | null {
  if (!raw || typeof raw !== 'object' || !raw.master || !Array.isArray(raw.tracks)) return null;
  return {
    name: String(raw.name || 'MEM'),
    createdAt: Number(raw.createdAt) || Date.now(),
    bpm: Number(raw.bpm) || 120,
    loopBars: Number(raw.loopBars) || 4,
    beatsPerBar: Number(raw.beatsPerBar) || 4,
    metronome: Boolean(raw.metronome),
    master: {
      filter: Number(raw.master.filter) || 0,
      drive: Number(raw.master.drive) || 0,
      reverb: Number(raw.master.reverb) || 0,
      delay: Number(raw.master.delay) || 0,
      volume: Number.isFinite(Number(raw.master.volume)) ? Number(raw.master.volume) : 0.85,
    },
    tracks: raw.tracks.map((t: any) => ({
      volume: Number.isFinite(Number(t?.volume)) ? Number(t.volume) : 0.8,
      pan: Number(t?.pan) || 0,
      low: Number(t?.low) || 0,
      mid: Number(t?.mid) || 0,
      high: Number(t?.high) || 0,
      sendReverb: Number(t?.sendReverb) || 0,
      sendDelay: Number(t?.sendDelay) || 0,
      mute: Boolean(t?.mute),
      solo: Boolean(t?.solo),
    })),
  };
}

function normalize(raw: any): DeskSettings {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const rc = raw.rc && typeof raw.rc === 'object' ? raw.rc : {};
  const memories: Record<string, RcMemory> = {};
  if (rc.memories && typeof rc.memories === 'object') {
    for (const [key, value] of Object.entries(rc.memories)) {
      const slot = Number(key);
      if (!Number.isInteger(slot) || slot < 1 || slot > 99) continue;
      const memory = normalizeMemory(value);
      if (memory) memories[String(slot)] = memory;
    }
  }
  const lumi = raw.lumi && typeof raw.lumi === 'object' ? raw.lumi : {};
  const unitsRaw = Array.isArray(lumi.units) ? lumi.units : [];
  const launch = raw.launch && typeof raw.launch === 'object' ? raw.launch : {};
  const modes: LaunchMode[] = ['device', 'mute', 'solo', 'arm'];
  const userTemplates = Array.from({ length: 8 }, (_, index) =>
    normalizeRows(Array.isArray(launch.userTemplates) ? launch.userTemplates[index] : null),
  );
  return {
    view: VIEWS.includes(raw.view) ? raw.view : base.view,
    alwaysOnTop: typeof raw.alwaysOnTop === 'boolean' ? raw.alwaysOnTop : false,
    integration: typeof raw.integration === 'boolean' ? raw.integration : true,
    localBpm: Number.isFinite(Number(raw.localBpm)) ? Math.max(40, Math.min(300, Number(raw.localBpm))) : 120,
    rc: {
      bank: rc.bank === 'B' ? 'B' : 'A',
      page: Number.isInteger(rc.page) ? Math.max(0, Math.min(1, rc.page)) : 0,
      memory: Number.isInteger(rc.memory) ? Math.max(1, Math.min(99, rc.memory)) : 1,
      memories,
    },
    lumi: {
      monitor: typeof lumi.monitor === 'boolean' ? lumi.monitor : true,
      masterVolume: Number.isFinite(Number(lumi.masterVolume)) ? Math.max(0, Math.min(1.2, Number(lumi.masterVolume))) : 0.85,
      units: [normalizeUnit(unitsRaw[0], 0), normalizeUnit(unitsRaw[1], 1)],
    },
    launch: {
      template: Number.isInteger(launch.template) ? Math.max(0, Math.min(15, launch.template)) : 8,
      mode: modes.includes(launch.mode) ? launch.mode : 'mute',
      userTemplates,
    },
  };
}

export class DeskStore {
  settings: DeskSettings;
  private saveTimer: number | null = null;

  constructor() {
    this.settings = normalize(loadJSON<any>(STORAGE_KEY, null));
  }

  save(immediate = false) {
    if (this.saveTimer) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (immediate) {
      saveJSON(STORAGE_KEY, this.settings);
      return;
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      saveJSON(STORAGE_KEY, this.settings);
    }, 180);
  }

  reset() {
    if (this.saveTimer) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
    this.settings = defaultSettings();
  }

  storageKey() {
    return STORAGE_KEY;
  }
}
