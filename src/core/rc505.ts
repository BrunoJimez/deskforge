import type { LinkState, LinkTrack, RcMemory, RcMemoryTrack } from '../types';

/**
 * Modelo do BOSS RC-505MKII usado pelo DeskForge.
 *
 * O aparelho real tem 5 faixas; o LoopForge tem 8. O banco A mapeia as faixas
 * 1–5 do RC para as faixas 1–5 do LoopForge (índices 0–4); o banco B mapeia
 * para as faixas 4–8 (índices 3–7), fechando as 8 faixas da mesa.
 */

export const RC_TRACK_COUNT = 5;
export const RC_MEMORY_COUNT = 99;

export function trackIndexForBank(bank: 'A' | 'B', slot: number): number {
  return bank === 'B' ? slot + 3 : slot;
}

export function bankForTrack(index: number, current: 'A' | 'B'): 'A' | 'B' {
  if (index <= 2) return 'A';
  if (index >= 5) return 'B';
  return current;
}

export type RcMasterKey = 'filter' | 'drive' | 'reverb' | 'delay';

export interface RcKnobDef {
  key: string;
  label: string;
  short: string;
  kind: 'pan' | 'db' | 'pct';
}

export interface RcPage {
  id: 'track' | 'master';
  title: string;
  knobs: RcKnobDef[];
}

export const RC_PAGES: RcPage[] = [
  {
    id: 'track',
    title: 'FAIXA',
    knobs: [
      { key: 'pan', label: 'PANO', short: 'PANO', kind: 'pan' },
      { key: 'low', label: 'GRAVES', short: 'GRV', kind: 'db' },
      { key: 'mid', label: 'MÉDIOS', short: 'MED', kind: 'db' },
      { key: 'high', label: 'AGUDOS', short: 'AGD', kind: 'db' },
    ],
  },
  {
    id: 'master',
    title: 'MASTER FX',
    knobs: [
      { key: 'filter', label: 'FILTRO', short: 'FILT', kind: 'pct' },
      { key: 'drive', label: 'DRIVE', short: 'DRIV', kind: 'pct' },
      { key: 'reverb', label: 'REVERB', short: 'REVR', kind: 'pct' },
      { key: 'delay', label: 'DELAY', short: 'DELY', kind: 'pct' },
    ],
  },
];

/** INPUT FX A–D: atalhos liga/desliga para os 4 efeitos de master do LoopForge. */
export const RC_INPUT_FX: Array<{ slot: string; key: RcMasterKey; label: string }> = [
  { slot: 'A', key: 'filter', label: 'FILTRO' },
  { slot: 'B', key: 'drive', label: 'DRIVE' },
  { slot: 'C', key: 'reverb', label: 'REVERB' },
  { slot: 'D', key: 'delay', label: 'DELAY' },
];

/** TRACK FX A–D: efeitos aplicados à faixa selecionada. */
export type RcTrackFxKind = 'reverb' | 'delay' | 'reverse' | 'solo';

export const RC_TRACK_FX: Array<{ slot: string; kind: RcTrackFxKind; label: string; short: string }> = [
  { slot: 'A', kind: 'reverb', label: 'REVERB', short: 'REV' },
  { slot: 'B', kind: 'delay', label: 'DELAY', short: 'DLY' },
  { slot: 'C', kind: 'reverse', label: 'REVERSE', short: 'REV↵' },
  { slot: 'D', kind: 'solo', label: 'SOLO', short: 'SOLO' },
];

export const RC_LOOP_BAR_CYCLES = [1, 2, 4, 8, 16];

export function nextLoopBars(current: number): number {
  const index = RC_LOOP_BAR_CYCLES.indexOf(current);
  if (index < 0) return 4;
  return RC_LOOP_BAR_CYCLES[(index + 1) % RC_LOOP_BAR_CYCLES.length];
}

export function emptyMemoryTrack(): RcMemoryTrack {
  return { volume: 0.8, pan: 0, low: 0, mid: 0, high: 0, sendReverb: 0, sendDelay: 0, mute: false, solo: false };
}

export function captureMemory(state: LinkState, slot: number): RcMemory {
  const tracks: RcMemoryTrack[] = Array.from({ length: 8 }, (_, index) => {
    const t: LinkTrack | undefined = state.tracks[index];
    return {
      volume: t?.volume ?? 0.8,
      pan: t?.pan ?? 0,
      low: t?.low ?? 0,
      mid: t?.mid ?? 0,
      high: t?.high ?? 0,
      sendReverb: t?.sendReverb ?? 0,
      sendDelay: t?.sendDelay ?? 0,
      mute: t?.muted ?? false,
      solo: t?.soloed ?? false,
    };
  });
  return {
    name: `MEM ${String(slot).padStart(2, '0')}`,
    createdAt: Date.now(),
    bpm: state.bpm,
    loopBars: state.loopBars,
    beatsPerBar: state.beatsPerBar,
    metronome: state.metronome,
    master: {
      filter: state.master.filter,
      drive: state.master.drive,
      reverb: state.master.reverb,
      delay: state.master.delay,
      volume: state.master.volume,
    },
    tracks,
  };
}

/** Formata um valor de acordo com o tipo do knob. */
export function formatRcValue(kind: RcKnobDef['kind'], value: number): string {
  if (kind === 'pan') {
    if (Math.abs(value) < 0.03) return 'CENTRO';
    return value < 0 ? `E ${Math.round(Math.abs(value) * 100)}` : `D ${Math.round(value * 100)}`;
  }
  if (kind === 'db') {
    const rounded = Math.round(value * 10) / 10;
    return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} dB`;
  }
  return `${Math.round(value * 100)}%`;
}

export interface RcKnobRange {
  min: number;
  max: number;
}

export function rcKnobRange(kind: RcKnobDef['kind'] | 'volume'): RcKnobRange {
  switch (kind) {
    case 'pan':
      return { min: -1, max: 1 };
    case 'db':
      return { min: -18, max: 18 };
    case 'pct':
    default:
      return { min: 0, max: 1 };
  }
}
