import type { LaunchMode, LaunchRowMap, LaunchTarget, LinkState } from '../types';
import { fmtDb, fmtPan, fmtPct } from '../util';

/**
 * Modelo do Novation Launch Control XL (MK1/MK2 compartilham o protocolo).
 *
 * Template de fábrica 1 = canal MIDI 9. Os 8 templates de fábrica usam os
 * mesmos CCs/notas, cada um no seu canal (9–16); os 8 de usuário (slots 0–7)
 * guardam, aqui, um mapa de linhas configurável. A troca de template usa o
 * SysEx F0 00 20 29 02 11 77 {template} F7.
 */

export const LAUNCH_KNOB_CCS = {
  sendA: [13, 14, 15, 16, 17, 18, 19, 20],
  sendB: [29, 30, 31, 32, 33, 34, 35, 36],
  panDevice: [49, 50, 51, 52, 53, 54, 55, 56],
} as const;

export const LAUNCH_FADER_CCS = [77, 78, 79, 80, 81, 82, 83, 84] as const;
export const LAUNCH_FOCUS_NOTES = [41, 42, 43, 44, 57, 58, 59, 60] as const;
export const LAUNCH_CONTROL_NOTES = [73, 74, 75, 76, 89, 90, 91, 92] as const;

export const LAUNCH_NAV = [
  { id: 'up', label: '▲', cc: 104, hint: 'Template anterior' },
  { id: 'down', label: '▼', cc: 105, hint: 'Próximo template' },
  { id: 'left', label: '◀', cc: 106, hint: 'Faixa anterior' },
  { id: 'right', label: '▶', cc: 107, hint: 'Próxima faixa' },
] as const;

export const LAUNCH_MODES: Array<{ id: LaunchMode; label: string; sub: string; note: number; led: string }> = [
  { id: 'device', label: 'DEVICE', sub: 'Reverse na faixa', note: 105, led: 'green' },
  { id: 'mute', label: 'MUTE', sub: 'Mudo por faixa', note: 106, led: 'red' },
  { id: 'solo', label: 'SOLO', sub: 'Solo por faixa', note: 107, led: 'amber' },
  { id: 'arm', label: 'REC ARM', sub: 'Grava a faixa', note: 108, led: 'red' },
];

export interface LaunchTargetDef {
  id: LaunchTarget;
  label: string;
  short: string;
  param: 'sendReverb' | 'sendDelay' | 'pan' | 'low' | 'mid' | 'high' | 'volume';
  min: number;
  max: number;
  default: number;
  kind: 'pct' | 'pan' | 'db';
  hint: string;
}

export const LAUNCH_TARGETS: Record<LaunchTarget, LaunchTargetDef> = {
  reverb: { id: 'reverb', label: 'REVERB', short: 'REV', param: 'sendReverb', min: 0, max: 1, default: 0, kind: 'pct', hint: 'Envio de reverb da faixa' },
  delay: { id: 'delay', label: 'DELAY', short: 'DLY', param: 'sendDelay', min: 0, max: 1, default: 0, kind: 'pct', hint: 'Envio de delay da faixa' },
  pan: { id: 'pan', label: 'PANORAMA', short: 'PAN', param: 'pan', min: -1, max: 1, default: 0, kind: 'pan', hint: 'Posição estéreo da faixa' },
  low: { id: 'low', label: 'GRAVES', short: 'GRV', param: 'low', min: -18, max: 18, default: 0, kind: 'db', hint: 'EQ graves (dB)' },
  mid: { id: 'mid', label: 'MÉDIOS', short: 'MED', param: 'mid', min: -18, max: 18, default: 0, kind: 'db', hint: 'EQ médios (dB)' },
  high: { id: 'high', label: 'AGUDOS', short: 'AGD', param: 'high', min: -18, max: 18, default: 0, kind: 'db', hint: 'EQ agudos (dB)' },
  trim: { id: 'trim', label: 'NÍVEL', short: 'NÍV', param: 'volume', min: 0, max: 1.2, default: 0.8, kind: 'pct', hint: 'Ajuste fino de nível da faixa' },
};

export const LAUNCH_TARGET_LIST: LaunchTarget[] = ['reverb', 'delay', 'pan', 'low', 'mid', 'high', 'trim'];

export const LAUNCH_FACTORY_ROWS: LaunchRowMap = { row1: 'reverb', row2: 'delay', row3: 'pan' };

export const LAUNCH_ROW_COLORS = ['#ff7a6b', '#ffb35c', '#b6f05a'] as const;
export const LAUNCH_ROW_NAMES = ['LINHA 1 (SEND A)', 'LINHA 2 (SEND B)', 'LINHA 3 (PAN/DEVICE)'] as const;

export const LAUNCH_TEMPLATE_COUNT = 16;

export function isUserTemplate(slot: number): boolean {
  return slot < 8;
}

export function templateName(slot: number): string {
  return slot < 8 ? `USUÁRIO ${slot + 1}` : `FÁBRICA ${slot - 7}`;
}

export function templateChannel(slot: number): number {
  return slot < 8 ? slot + 1 : slot - 7 + 8;
}

export function templateRows(slot: number, userTemplates: Array<LaunchRowMap | null>): LaunchRowMap {
  if (slot < 8) return userTemplates[slot] ?? { ...LAUNCH_FACTORY_ROWS };
  return { ...LAUNCH_FACTORY_ROWS };
}

export function rowsOf(map: LaunchRowMap): [LaunchTarget, LaunchTarget, LaunchTarget] {
  return [map.row1, map.row2, map.row3];
}

export function templateSysex(slot: number): string {
  const hex = slot.toString(16).toUpperCase().padStart(2, '0');
  return `F0 00 20 29 02 11 77 ${hex} F7`;
}

export function formatTargetValue(target: LaunchTarget, value: number): string {
  const def = LAUNCH_TARGETS[target];
  if (def.kind === 'pan') return fmtPan(value);
  if (def.kind === 'db') return fmtDb(value).replace(' dB', '');
  if (target === 'trim') return fmtPct(value, 0);
  return fmtPct(value, 0);
}

export function targetToNorm(target: LaunchTarget, value: number): number {
  const def = LAUNCH_TARGETS[target];
  return Math.max(0, Math.min(1, (value - def.min) / (def.max - def.min)));
}

export function normToTarget(target: LaunchTarget, norm: number): number {
  const def = LAUNCH_TARGETS[target];
  return def.min + Math.max(0, Math.min(1, norm)) * (def.max - def.min);
}

export function trackValue(state: LinkState | null, trackIndex: number, target: LaunchTarget): number {
  const def = LAUNCH_TARGETS[target];
  const track = state?.tracks[trackIndex];
  if (!track) return def.default;
  switch (def.param) {
    case 'sendReverb':
      return track.sendReverb;
    case 'sendDelay':
      return track.sendDelay;
    case 'pan':
      return track.pan;
    case 'low':
      return track.low;
    case 'mid':
      return track.mid;
    case 'high':
      return track.high;
    case 'volume':
    default:
      return track.volume;
  }
}
