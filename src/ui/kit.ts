export type IconName =
  | 'mesa'
  | 'rc505'
  | 'lumi'
  | 'launch'
  | 'help'
  | 'power'
  | 'play'
  | 'stop'
  | 'record'
  | 'undo'
  | 'redo'
  | 'tap'
  | 'rhythm'
  | 'loop'
  | 'menu'
  | 'chevronLeft'
  | 'chevronRight'
  | 'chevronUp'
  | 'chevronDown'
  | 'link'
  | 'linkOff'
  | 'minimize'
  | 'maximize'
  | 'close'
  | 'volume'
  | 'panic'
  | 'save'
  | 'folder'
  | 'bolt'
  | 'wave'
  | 'sliders'
  | 'check'
  | 'info'
  | 'keyboard'
  | 'playCircle'
  | 'stopCircle';

const PATHS: Record<IconName, string> = {
  mesa: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/>',
  rc505: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9v6M11 9v6M15 9v6M19 9v6"/><circle cx="7" cy="16" r=".9" fill="currentColor" stroke="none"/><circle cx="11" cy="10" r=".9" fill="currentColor" stroke="none"/>',
  lumi: '<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M7 10v4M10.4 10v4M13.8 10v4M17.2 10v4"/><path d="M5 10h.01M8.8 10h.01M12.2 10h.01M15.6 10h.01M19 10h.01" stroke-width="2.4"/>',
  launch: '<circle cx="7" cy="7" r="2.4"/><circle cx="17" cy="7" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="7" cy="17" r="2.4"/><circle cx="17" cy="17" r="2.4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2 1-1.2 1.9v.3"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  power: '<path d="M12 3v9"/><path d="M6.2 6.2a8 8 0 1 0 11.6 0"/>',
  play: '<path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" stroke="none"/>',
  record: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
  undo: '<path d="M8.5 6.5L4 11l4.5 4.5"/><path d="M4 11h10.5a5 5 0 0 1 0 10H11"/>',
  redo: '<path d="M15.5 6.5L20 11l-4.5 4.5"/><path d="M20 11H9.5a5 5 0 0 0 0 10H13"/>',
  tap: '<path d="M12 3v4M5.6 5.6l2.8 2.8M18.4 5.6l-2.8 2.8"/><path d="M8 13a4 4 0 0 1 8 0v3a4 4 0 0 1-8 0z"/><path d="M12 11v6"/>',
  rhythm: '<path d="M6 18V9l11-3v9"/><ellipse cx="4.2" cy="18" rx="2.2" ry="1.8"/><ellipse cx="15.2" cy="15" rx="2.2" ry="1.8"/>',
  loop: '<path d="M17 4l3 3-3 3"/><path d="M4 11V9a2 2 0 0 1 2-2h14"/><path d="M7 20l-3-3 3-3"/><path d="M20 13v2a2 2 0 0 1-2 2H4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
  chevronRight: '<path d="M9 5l7 7-7 7"/>',
  chevronUp: '<path d="M5 15l7-7 7 7"/>',
  chevronDown: '<path d="M5 9l7 7 7-7"/>',
  link: '<path d="M9.5 14.5l5-5"/><path d="M8 17l-1.8 1.8a3.4 3.4 0 0 1-4.8-4.8L4.6 10a3.4 3.4 0 0 1 4.8 0"/><path d="M16 7l1.8-1.8a3.4 3.4 0 0 1 4.8 4.8L19.4 13a3.4 3.4 0 0 1-4.8 0"/>',
  linkOff: '<path d="M4 4l16 16"/><path d="M9 14l-2.4 2.4a3 3 0 0 1-4.2-4.2L5 9.6"/><path d="M15 10l2.4-2.4a3 3 0 0 1 4.2 4.2L19 14.4"/>',
  minimize: '<path d="M5 12h14"/>',
  maximize: '<rect x="5" y="5" width="14" height="14" rx="1.2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  volume: '<path d="M4 10v4h3l4 3.5v-11L7 10z"/><path d="M15 9a4.2 4.2 0 0 1 0 6M17.8 6.4a8 8 0 0 1 0 11.2"/>',
  panic: '<path d="M12 3.5l9 16H3z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.6" r=".9" fill="currentColor" stroke="none"/>',
  save: '<path d="M5 3.5h11l3.5 3.5v13H5z"/><path d="M8 3.5V9h7V3.5M8 20v-6h8v6"/>',
  folder: '<path d="M3 6h6l2 2.5h10V20H3z"/>',
  bolt: '<path d="M13.5 2.5L4.5 14h6l-1 7.5L19.5 10h-6z"/>',
  wave: '<path d="M3 12h2l2-6 3 12 3-15 3 12 2-3h3"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="17" r="2"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r="1" fill="currentColor" stroke="none"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10" stroke-width="2"/>',
  playCircle: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z" fill="currentColor" stroke="none"/>',
  stopCircle: '<circle cx="12" cy="12" r="9"/><rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" stroke="none"/>',
};

export function icon(name: IconName, size = 18, cls = ''): string {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}

const ARC_LENGTH = 94.25; // 270° de um círculo de raio 20 (2π·20·0.75)

/** HTML de um knob (usado no RC-505 e no Launch Control XL). */
export function knobHtml(options: {
  id: string;
  label: string;
  sub?: string;
  dataAttrs?: Record<string, string | number>;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  ring?: boolean;
}): string {
  const attrs = Object.entries(options.dataAttrs ?? {})
    .map(([key, value]) => `${key}="${String(value).replace(/"/g, '&quot;')}"`)
    .join(' ');
  return `<div class="knob knob-${options.size ?? 'md'} ${options.ring ? 'knob-led' : ''}" data-knob="${options.id}" ${attrs} role="slider" tabindex="0" aria-label="${options.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="--knob-color:${options.color ?? '#d8ff4a'}">
    <div class="knob-ring">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle class="knob-track" cx="24" cy="24" r="20"/>
        <circle class="knob-arc" cx="24" cy="24" r="20" stroke-dasharray="${ARC_LENGTH} 125.66" stroke-dashoffset="${ARC_LENGTH}"/>
      </svg>
      <div class="knob-cap"><span class="knob-pointer"></span></div>
    </div>
    ${options.label ? `<div class="knob-label">${options.label}</div>` : ''}
    ${options.sub !== undefined ? `<div class="knob-value" data-knob-value="${options.id}">${options.sub}</div>` : ''}
  </div>`;
}

export function applyKnob(el: HTMLElement, norm: number, valueText?: string) {
  const n = Math.max(0, Math.min(1, norm));
  el.style.setProperty('--norm', String(n));
  el.setAttribute('aria-valuenow', String(Math.round(n * 100)));
  const arc = el.querySelector<SVGCircleElement>('.knob-arc');
  if (arc) arc.style.strokeDashoffset = String(ARC_LENGTH * (1 - n));
  const cap = el.querySelector<HTMLElement>('.knob-cap');
  if (cap) cap.style.transform = `rotate(${-135 + n * 270}deg)`;
  if (valueText !== undefined) {
    const out = el.querySelector<HTMLElement>(`[data-knob-value="${el.dataset.knob}"]`);
    if (out) out.textContent = valueText;
  }
}

export function setKnobActive(el: HTMLElement, active: boolean) {
  el.classList.toggle('active', active);
}

export interface KnobDragOptions {
  getNorm: () => number;
  onStart?: () => void;
  onChange: (norm: number, final: boolean) => void;
  onReset?: () => void;
  onEnd?: () => void;
  /** Sensibilidade: 1 = 150 px para varrer tudo. */
  sensitivity?: number;
  /** Passo do teclado (setas), em fração 0..1. */
  keyStep?: number;
}

/** Arrasto vertical, roda do mouse, duplo clique (reset) e setas do teclado. */
export function bindKnob(el: HTMLElement, options: KnobDragOptions) {
  const sensitivity = options.sensitivity ?? 1;
  const keyStep = options.keyStep ?? 0.02;
  let drag: { pointerId: number; startY: number; startNorm: number; moved: boolean } | null = null;

  const emit = (norm: number, final = false) => {
    const clamped = Math.max(0, Math.min(1, norm));
    options.onChange(clamped, final);
  };

  el.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    el.focus({ preventScroll: true });
    el.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, startY: event.clientY, startNorm: options.getNorm(), moved: false };
    el.classList.add('dragging');
    options.onStart?.();
  });

  el.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dy = drag.startY - event.clientY;
    if (Math.abs(dy) > 1) drag.moved = true;
    const range = (event.shiftKey ? 420 : 150) * sensitivity;
    emit(drag.startNorm + dy / range);
  });

  const endDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const finalNorm = drag.startNorm + (drag.startY - event.clientY) / ((event.shiftKey ? 420 : 150) * sensitivity);
    const moved = drag.moved;
    drag = null;
    el.classList.remove('dragging');
    try {
      el.releasePointerCapture(event.pointerId);
    } catch {
      /* noop */
    }
    if (moved) emit(finalNorm, true);
    options.onEnd?.();
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);

  el.addEventListener('wheel', (event) => {
    event.preventDefault();
    const dir = event.deltaY < 0 ? 1 : -1;
    const step = (event.shiftKey ? 0.008 : 0.035) * (options.sensitivity ?? 1);
    emit(options.getNorm() + dir * step, true);
  }, { passive: false });

  el.addEventListener('dblclick', (event) => {
    event.preventDefault();
    options.onReset?.();
  });

  el.addEventListener('keydown', (event) => {
    let delta = 0;
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') delta = keyStep;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') delta = -keyStep;
    else if (event.key === 'Home') {
      event.preventDefault();
      emit(0, true);
      return;
    } else if (event.key === 'End') {
      event.preventDefault();
      emit(1, true);
      return;
    }
    if (!delta) return;
    event.preventDefault();
    emit(options.getNorm() + delta * (event.shiftKey ? 0.25 : 1), true);
  });
}

export function pct(value: number, min: number, max: number): number {
  if (max === min) return 0;
  return Math.max(0, Math.min(1, (value - min) / (max - min))) * 100;
}

export function chip(label: string, value: string, tone = ''): string {
  return `<span class="chip ${tone}"><span class="chip-k">${label}</span><span class="chip-v">${value}</span></span>`;
}

export function segBar(norm: number): string {
  return `<span class="seg-bar" style="--fill:${Math.max(0, Math.min(1, norm)) * 100}%"></span>`;
}
