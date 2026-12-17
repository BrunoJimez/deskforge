import { clamp, pitchClass } from '../util';
import type { LumiColorScheme } from '../types';

/**
 * Escalas do ROLI Piano M / LUMI Keys na ordem do firmware (config item 22),
 * com as máscaras de 12 bits extraídas da biblioteca LittleFoot do Dashboard.
 * Bit n = semitom n acima da tônica está na escala.
 */
export interface LumiScale {
  id: number;
  name: string;
  mask: number;
}

export const LUMI_SCALES: LumiScale[] = [
  { id: 0, name: 'Maior', mask: 0xab5 },
  { id: 1, name: 'Menor', mask: 0x5ad },
  { id: 2, name: 'Menor harmônica', mask: 0x9ad },
  { id: 3, name: 'Pentatônica neutra', mask: 0x4a5 },
  { id: 4, name: 'Pentatônica maior', mask: 0x295 },
  { id: 5, name: 'Pentatônica menor', mask: 0x4a9 },
  { id: 6, name: 'Blues', mask: 0x4e9 },
  { id: 7, name: 'Dórico', mask: 0x6ad },
  { id: 8, name: 'Frígio', mask: 0x5ab },
  { id: 9, name: 'Lídio', mask: 0xad5 },
  { id: 10, name: 'Mixolídio', mask: 0x6b5 },
  { id: 11, name: 'Lócrio', mask: 0x56b },
  { id: 12, name: 'Tons inteiros', mask: 0x555 },
  { id: 13, name: 'Árabe A', mask: 0xb6d },
  { id: 14, name: 'Árabe B', mask: 0x575 },
  { id: 15, name: 'Japonesa (In)', mask: 0x8d1 },
  { id: 16, name: 'Ryukyu', mask: 0x8b1 },
  { id: 17, name: 'Espanhola (8 tons)', mask: 0x57b },
  { id: 18, name: 'Cromática', mask: 0xfff },
];

export const LUMI_ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const LUMI_SCHEMES: Array<{ id: LumiColorScheme; name: string; hint: string }> = [
  { id: 'pro', name: 'Pro', hint: 'Tônica em destaque, notas da escala em branco' },
  { id: 'user', name: 'Usuário', hint: 'Cores do usuário: tônica magenta, escala em azul' },
  { id: 'piano', name: 'Piano', hint: 'Teclas brancas e pretas, sem iluminação de escala' },
  { id: 'stage', name: 'Palco', hint: 'Arco-íris suave que acende ao tocar' },
  { id: 'rainbow', name: 'Arco-íris', hint: 'Só as notas da escala, em arco-íris vivo' },
];

export interface KeyLight {
  lit: boolean;
  root: boolean;
  color: string;
  intensity: number;
}

const hsl = (h: number, s: number, l: number) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;

/** Cor de arco-íris por classe de altura (C avermelhado → B violeta). */
export function rainbowForPc(pc: number): string {
  return hsl(pc * 30 - 10, 92, 62);
}

export function scaleInfo(midi: number, root: number, scaleIndex: number) {
  const scale = LUMI_SCALES[clamp(scaleIndex, 0, LUMI_SCALES.length - 1)];
  const relative = (pitchClass(midi) - root + 12) % 12;
  const lit = ((scale.mask >> relative) & 1) === 1;
  const rootNote = relative === 0;
  // Grau dentro da escala (ordem crescente a partir da tônica).
  let degree = 0;
  let count = 0;
  for (let i = 0; i < 12; i++) {
    if (((scale.mask >> i) & 1) === 1) {
      if (i < relative) degree += 1;
      count += 1;
    }
  }
  return { scale, lit, root: rootNote, degree, count, relative };
}

/**
 * Iluminação de uma tecla segundo o esquema de cores do Piano M
 * (Pro, Usuário, Piano, Palco, Arco-íris), como o ROLI Dashboard.
 */
export function keyLight(midi: number, root: number, scaleIndex: number, scheme: LumiColorScheme): KeyLight {
  const info = scaleInfo(midi, root, scaleIndex);
  const pc = pitchClass(midi);
  switch (scheme) {
    case 'piano':
      return { lit: false, root: false, color: '#ffffff', intensity: 0 };
    case 'pro':
      if (info.root) return { lit: true, root: true, color: '#5ad7ff', intensity: 1 };
      if (info.lit) return { lit: true, root: false, color: '#f2f4f6', intensity: 0.85 };
      return { lit: false, root: false, color: '#ffffff', intensity: 0 };
    case 'user':
      if (info.root) return { lit: true, root: true, color: '#ff5fd2', intensity: 1 };
      if (info.lit) return { lit: true, root: false, color: '#4b7bff', intensity: 0.9 };
      return { lit: false, root: false, color: '#ffffff', intensity: 0 };
    case 'stage':
      return { lit: false, root: false, color: rainbowForPc(pc), intensity: 0.28 };
    case 'rainbow':
    default:
      if (info.lit) return { lit: true, root: info.root, color: rainbowForPc(pc), intensity: info.root ? 1 : 0.9 };
      return { lit: false, root: false, color: '#ffffff', intensity: 0 };
  }
}

/** Posição das teclas brancas e pretas de duas oitavas (24 teclas) a partir de um C. */
export interface KeyLayout {
  semitone: number;
  white: boolean;
  leftPct: number;
  widthPct: number;
  blackLeftPct: number;
}

const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
const BLACK_AFTER_WHITE: Record<number, number> = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10, 7: 13, 8: 15, 10: 18, 11: 20, 12: 22 };

export function buildKeyLayout(): KeyLayout[] {
  const keys: KeyLayout[] = [];
  const whiteWidth = 100 / WHITE_SEMITONES.length;
  WHITE_SEMITONES.forEach((semi, index) => {
    keys.push({ semitone: semi, white: true, leftPct: index * whiteWidth, widthPct: whiteWidth, blackLeftPct: 0 });
  });
  const blackWidth = whiteWidth * 0.62;
  for (const [whiteIndex, semi] of Object.entries(BLACK_AFTER_WHITE)) {
    const index = Number(whiteIndex);
    const center = index * whiteWidth + whiteWidth;
    keys.push({
      semitone: semi,
      white: false,
      leftPct: 0,
      widthPct: blackWidth,
      blackLeftPct: center - blackWidth / 2,
    });
  }
  return keys.sort((a, b) => Number(a.white) - Number(b.white) || a.semitone - b.semitone);
}

export const KEY_LAYOUT = buildKeyLayout();
