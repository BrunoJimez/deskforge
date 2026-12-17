import type { DeskApp } from '../app';
import {
  KEY_LAYOUT,
  LUMI_ROOTS,
  LUMI_SCALES,
  LUMI_SCHEMES,
  keyLight,
  type KeyLayout,
  type KeyLight,
} from '../core/scales';
import { SYNTH_PRESETS, getPreset, type VoiceLike } from '../core/synth';
import { icon } from '../ui/kit';
import type { DeskView } from '../ui/types';
import { clamp, escapeHtml as esc, fmtPct, isEditableTarget, noteName } from '../util';

const BASE_MIDI = 48; // C3 com oitava 0
const WHITE_KEYS = 14;
const QWERTY_LABELS: Array<Record<number, string>> = [
  { 0: 'Z', 1: 'S', 2: 'X', 3: 'D', 4: 'C', 5: 'V', 6: 'G', 7: 'B', 8: 'H', 9: 'N', 10: 'J', 11: 'M' },
  { 0: 'Q', 1: '2', 2: 'W', 3: '3', 4: 'E', 5: 'R', 6: '5', 7: 'T', 8: '6', 9: 'Y', 10: '7', 11: 'U' },
];
const QWERTY_CODES: string[][] = [
  ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM'],
  ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU'],
];
const CODE_MAP = new Map<string, { unit: number; semi: number }>();
QWERTY_CODES.forEach((codes, unit) => codes.forEach((code, semi) => CODE_MAP.set(code, { unit, semi })));

interface KeyRefs {
  el: HTMLElement;
  layout: KeyLayout;
  hintEl: HTMLElement | null;
  noteEl: HTMLElement | null;
}

interface UnitRefs {
  root: HTMLElement;
  keysEl: HTMLElement;
  selectPreset: HTMLSelectElement;
  selectScale: HTMLSelectElement;
  selectRoot: HTMLSelectElement;
  selectScheme: HTMLSelectElement;
  octaveEl: HTMLElement;
  glideBtn: HTMLElement;
  volumeInput: HTMLInputElement;
  volumeOut: HTMLElement;
  presetNameEl: HTMLElement;
  blurbEl: HTMLElement;
  hintEl: HTMLElement;
  voiceEl: HTMLElement;
  keys: Map<number, KeyRefs>;
  read: Record<'note' | 'strike' | 'glide' | 'press' | 'lift', HTMLElement>;
}

interface ActiveNote {
  unit: number;
  semi: number;
  midi: number;
  voice: VoiceLike | null;
  keyEl: HTMLElement | null;
  keyWidth: number;
  strike: number;
  pressure: number;
  glide: number;
  startX: number;
  startY: number;
  startT: number;
  lastY: number;
  lastT: number;
  qwerty: boolean;
}

function midiFor(unit: number, app: DeskApp, semi: number): number {
  const octave = app.settings.lumi.units[unit].octave;
  return clamp(BASE_MIDI + octave * 12 + semi, 0, 127);
}

function keyHtml(layout: KeyLayout): string {
  const cls = `lumi-key ${layout.white ? 'white' : 'black'}`;
  const style = layout.white
    ? `left:${layout.leftPct}%;width:${layout.widthPct}%`
    : `left:${layout.blackLeftPct}%;width:${layout.widthPct}%`;
  return `<div class="${cls}" data-semi="${layout.semitone}" style="${style}" aria-hidden="true"><span class="lk-hint"></span><span class="lk-note"></span></div>`;
}

function unitHtml(unit: number): string {
  const presetOptions = SYNTH_PRESETS.map((preset) => `<option value="${preset.id}">${preset.code} · ${esc(preset.name)}</option>`).join('');
  const scaleOptions = LUMI_SCALES.map((scale) => `<option value="${scale.id}">${esc(scale.name)}</option>`).join('');
  const rootOptions = LUMI_ROOTS.map((root, index) => `<option value="${index}">${root}</option>`).join('');
  const schemeOptions = LUMI_SCHEMES.map((scheme) => `<option value="${scheme.id}">${esc(scheme.name)}</option>`).join('');
  const keys = KEY_LAYOUT.map(keyHtml).join('');
  return `<section class="panel lumi-unit" data-lumi-unit="${unit}" aria-label="ROLI LUMI Keys ${unit + 1}">
    <div class="lumi-unit-head">
      <div class="lumi-id">
        <span class="lumi-badge"><i></i>LUMI ${unit + 1}</span>
        <span class="lumi-role">${unit === 0 ? 'teclado esquerdo' : 'teclado direito'}</span>
      </div>
      <div class="lumi-title">
        <strong data-lumi-preset-name>—</strong>
        <small data-lumi-blurb>—</small>
      </div>
      <div class="lumi-voices"><b data-lumi-voices>0</b><small>VOZES</small></div>
    </div>

    <div class="lumi-controls">
      <label class="field lc-preset"><span>TIMBRE</span><select data-lumi-field="preset" data-unit="${unit}">${presetOptions}</select></label>
      <label class="field lc-scale"><span>ESCALA</span><select data-lumi-field="scale" data-unit="${unit}">${scaleOptions}</select></label>
      <label class="field lc-root"><span>TÔNICA</span><select data-lumi-field="root" data-unit="${unit}">${rootOptions}</select></label>
      <label class="field lc-scheme"><span>CORES</span><select data-lumi-field="scheme" data-unit="${unit}">${schemeOptions}</select></label>
      <div class="field lc-oct">
        <span>OITAVA</span>
        <div class="stepper small" role="group" aria-label="Oitava da LUMI ${unit + 1}">
          <button type="button" data-lumi-act="oct-" aria-label="Descer uma oitava">−</button>
          <span data-lumi-oct>0</span>
          <button type="button" data-lumi-act="oct+" aria-label="Subir uma oitava">+</button>
        </div>
      </div>
      <button class="toggle-pill lc-glide" type="button" data-lumi-act="glide" data-unit="${unit}" role="switch" aria-checked="true" title="Glide 4D — arraste na horizontal para deslizar a afinação (semitons)">
        <i class="dot"></i><span>GLIDE 4D</span>
      </button>
      <label class="lumi-volume lc-vol">
        <span>VOLUME</span>
        <input type="range" min="0" max="1.2" step="0.01" data-lumi-volume="${unit}" data-format="pct" aria-label="Volume da LUMI ${unit + 1}" />
        <output data-lumi-vol-out="${unit}">80%</output>
      </label>
    </div>

    <div class="lumi-scheme-hint" data-lumi-hint>—</div>

    <div class="lumi-keys-wrap">
      <div class="lumi-keys" data-lumi-keys="${unit}" role="group" aria-label="Teclado de 24 teclas da LUMI ${unit + 1}. Use o mouse, o toque ou o teclado do computador.">${keys}</div>
    </div>

    <div class="lumi-readout" aria-label="Leitura do toque 4D">
      <div class="lumi-read"><span>NOTA</span><b data-read="note">—</b></div>
      <div class="lumi-read"><span>STRIKE</span><b data-read="strike">—</b></div>
      <div class="lumi-read"><span>GLIDE</span><b data-read="glide">—</b></div>
      <div class="lumi-read"><span>PRESSÃO</span><b data-read="press">—</b></div>
      <div class="lumi-read"><span>LIFT</span><b data-read="lift">—</b></div>
      <div class="lumi-read lumi-read-tip"><span>TOQUE 4D</span><b>↕ strike · ↔ glide · ↑ pressão</b></div>
    </div>
  </section>`;
}

export function createLumiView(app: DeskApp): DeskView {
  let root: HTMLElement | null = null;
  let monitorBtn: HTMLElement | null = null;
  const units: Array<UnitRefs | null> = [null, null];
  const activeNotes = new Map<string, ActiveNote>();
  const cfgSigs: string[] = ['', ''];
  let listenersBound = false;

  /* ------------------------------------------------------------- unit helpers */

  const readout = (unit: number, field: 'note' | 'strike' | 'glide' | 'press' | 'lift', text: string) => {
    const el = units[unit]?.read[field];
    if (el && el.textContent !== text) el.textContent = text;
  };

  const setReadout = (note: ActiveNote, lift?: number) => {
    readout(note.unit, 'note', noteName(note.midi));
    readout(note.unit, 'strike', fmtPct(note.strike, 0));
    readout(note.unit, 'glide', `${note.glide >= 0.05 ? '+' : ''}${note.glide.toFixed(1)} st`);
    readout(note.unit, 'press', fmtPct(note.pressure, 0));
    if (lift != null) readout(note.unit, 'lift', fmtPct(lift, 0));
    else readout(note.unit, 'lift', '—');
  };

  const clearReadout = (unit: number) => {
    (['note', 'strike', 'glide', 'press', 'lift'] as const).forEach((field) => readout(unit, field, '—'));
  };

  const applyUnit = (unit: number) => {
    const refs = units[unit];
    if (!refs) return;
    const cfg = app.settings.lumi.units[unit];
    const preset = getPreset(cfg.preset);
    const labels = QWERTY_LABELS[unit];
    const octaveLabel = `${cfg.octave > 0 ? '+' : ''}${cfg.octave} · C${3 + cfg.octave}`;

    refs.selectPreset.value = preset.id;
    refs.selectScale.value = String(cfg.scale);
    refs.selectRoot.value = String(cfg.root);
    refs.selectScheme.value = cfg.scheme;
    refs.octaveEl.textContent = octaveLabel;
    refs.glideBtn.classList.toggle('on', cfg.glide);
    refs.glideBtn.setAttribute('aria-checked', String(cfg.glide));
    const vol = refs.volumeInput;
    vol.value = String(cfg.volume);
    vol.style.setProperty('--fill', `${clamp(cfg.volume / 1.2, 0, 1) * 100}%`);
    refs.volumeOut.textContent = fmtPct(cfg.volume, 0);

    refs.presetNameEl.textContent = `${preset.code} · ${preset.name}`;
    refs.blurbEl.textContent = preset.blurb;
    const scheme = LUMI_SCHEMES.find((item) => item.id === cfg.scheme) || LUMI_SCHEMES[0];
    const scale = LUMI_SCALES[clamp(cfg.scale, 0, LUMI_SCALES.length - 1)];
    refs.hintEl.innerHTML = `<b>${esc(LUMI_ROOTS[cfg.root])} ${esc(scale.name)}</b> · ${esc(scheme.hint)} · oitava ${esc(octaveLabel)}`;
    refs.keysEl.style.setProperty('--preset-color', preset.color);

    for (const [semi, key] of refs.keys) {
      const midi = midiFor(unit, app, semi);
      const light: KeyLight = keyLight(midi, cfg.root, cfg.scale, cfg.scheme);
      key.el.classList.toggle('lit', light.lit);
      key.el.classList.toggle('root', light.root);
      key.el.classList.toggle('faint', !light.lit && light.intensity > 0);
      key.el.style.setProperty('--kc', light.color);
      key.el.style.setProperty('--ki', String(light.intensity));
      key.el.style.setProperty('--pc', light.lit || cfg.scheme === 'stage' ? light.color : preset.color);
      const label = `${noteName(midi)}${light.root ? ' · tônica' : light.lit ? ' · na escala' : ''}${labels[semi] ? ` · tecla ${labels[semi]}` : ''}`;
      if (key.el.title !== label) key.el.title = label;
      if (key.noteEl) {
        const text = noteName(midi);
        if (key.noteEl.textContent !== text) key.noteEl.textContent = text;
      }
      if (key.hintEl) {
        const hint = labels[semi] || '';
        if (key.hintEl.textContent !== hint) key.hintEl.textContent = hint;
      }
    }
    cfgSigs[unit] = JSON.stringify(cfg);
  };

  const syncUnits = () => {
    for (const unit of [0, 1]) {
      const sig = JSON.stringify(app.settings.lumi.units[unit]);
      if (sig !== cfgSigs[unit]) applyUnit(unit);
    }
  };

  /* ------------------------------------------------------------------- notes */

  const beginNote = (unit: number, semi: number, options: {
    key: string;
    qwerty: boolean;
    strike: number;
    pressure: number;
    x: number;
    y: number;
    keyEl: HTMLElement | null;
    keyWidth: number;
  }): ActiveNote | null => {
    const refs = units[unit];
    if (!refs) return null;
    if (activeNotes.has(options.key)) return null;
    const midi = midiFor(unit, app, semi);
    if (app.audio.contextState === 'suspended') void app.audio.resume();
    const voice = app.audio.noteOn(unit, midi, { velocity: options.strike, pressure: options.pressure, channel: 2 + unit });
    if (!voice) {
      app.toast('Áudio indisponível', 'Recarregue o DeskForge e ligue o aparelho novamente.', 'error');
      return null;
    }
    const keyRef = refs.keys.get(semi);
    const keyEl = options.keyEl ?? keyRef?.el ?? null;
    keyEl?.classList.add('pressed');
    const now = performance.now();
    const note: ActiveNote = {
      unit,
      semi,
      midi,
      voice,
      keyEl,
      keyWidth: options.keyWidth || 40,
      strike: options.strike,
      pressure: options.pressure,
      glide: 0,
      startX: options.x,
      startY: options.y,
      startT: now,
      lastY: options.y,
      lastT: now,
      qwerty: options.qwerty,
    };
    activeNotes.set(options.key, note);
    setReadout(note);
    return note;
  };

  const endNote = (key: string, lift: number, clientY?: number, clientX?: number) => {
    const note = activeNotes.get(key);
    if (!note) return;
    activeNotes.delete(key);
    let finalLift = lift;
    if (!note.qwerty && typeof clientY === 'number') {
      const dt = Math.max(24, performance.now() - note.startT);
      const travel = Math.hypot((clientX ?? note.startX) - note.startX, clientY - note.startY);
      const speed = travel / dt; // px/ms
      finalLift = clamp(0.14 + speed * 0.55, 0.1, 1);
    }
    note.keyEl?.classList.remove('pressed');
    note.voice?.release(finalLift);
    setReadout(note, finalLift);
  };

  const updatePointerNote = (key: string, clientX: number, clientY: number) => {
    const note = activeNotes.get(key);
    if (!note || note.qwerty) return;
    const cfg = app.settings.lumi.units[note.unit];
    const dx = clientX - note.startX;
    const dy = clientY - note.startY;
    const glide = cfg.glide ? clamp(dx / Math.max(12, note.keyWidth), -12, 12) : 0;
    const pressure = clamp(0.35 - dy / 90, 0, 1);
    note.glide = glide;
    note.pressure = pressure;
    note.voice?.setGlide(glide);
    note.voice?.setPressure(pressure);
    note.lastY = clientY;
    note.lastT = performance.now();
    setReadout(note);
  };

  /* ------------------------------------------------------------------ events */

  const onPointerDown = (unit: number) => (event: PointerEvent) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const refs = units[unit];
    const keysEl = refs?.keysEl;
    if (!refs || !keysEl) return;
    const target = event.target as HTMLElement | null;
    const keyEl = target?.closest<HTMLElement>('.lumi-key') ?? null;
    if (!keyEl) return;
    const semi = Number(keyEl.dataset.semi);
    if (!Number.isInteger(semi)) return;
    event.preventDefault();
    const rect = keyEl.getBoundingClientRect();
    const relY = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    // Strike: tocar mais perto da frente da tecla (parte de baixo) soa mais forte.
    const strike = clamp(0.26 + 0.74 * relY, 0.05, 1);
    try {
      keysEl.setPointerCapture(event.pointerId);
    } catch {
      /* noop */
    }
    beginNote(unit, semi, {
      key: `p${event.pointerId}`,
      qwerty: false,
      strike,
      pressure: 0.35,
      x: event.clientX,
      y: event.clientY,
      keyEl,
      keyWidth: keysEl.clientWidth / WHITE_KEYS,
    });
  };

  const onPointerMove = (event: PointerEvent) => {
    const key = `p${event.pointerId}`;
    if (!activeNotes.has(key)) return;
    event.preventDefault();
    updatePointerNote(key, event.clientX, event.clientY);
  };

  const onPointerUp = (event: PointerEvent) => {
    const key = `p${event.pointerId}`;
    if (!activeNotes.has(key)) return;
    event.preventDefault();
    endNote(key, 0.2, event.clientY, event.clientX);
  };

  const onPointerCancel = (event: PointerEvent) => {
    const key = `p${event.pointerId}`;
    if (!activeNotes.has(key)) return;
    endNote(key, 0.12, event.clientY, event.clientX);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!app.started || app.modalOpen || isEditableTarget(event.target)) return;
    const mapped = CODE_MAP.get(event.code);
    if (!mapped) return;
    event.preventDefault();
    const key = `k${event.code}`;
    if (activeNotes.has(key)) return;
    const refs = units[mapped.unit];
    if (!refs) return;
    const keyRef = refs.keys.get(mapped.semi);
    const rect = refs.keysEl.getBoundingClientRect();
    beginNote(mapped.unit, mapped.semi, {
      key,
      qwerty: true,
      strike: 0.72,
      pressure: 0.45,
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.6,
      keyEl: keyRef?.el ?? null,
      keyWidth: refs.keysEl.clientWidth / WHITE_KEYS,
    });
  };

  const onKeyUp = (event: KeyboardEvent) => {
    const mapped = CODE_MAP.get(event.code);
    if (!mapped) return;
    const key = `k${event.code}`;
    if (!activeNotes.has(key)) return;
    event.preventDefault();
    endNote(key, 0.38);
  };

  const onWindowBlur = () => {
    for (const key of [...activeNotes.keys()]) endNote(key, 0.1);
  };

  /* ------------------------------------------------------------------- mount */

  const mount = (container: HTMLElement) => {
    container.innerHTML = `<div class="view lumi-view">
      <header class="view-head compact">
        <div class="view-head-text">
          <div class="eyebrow">F3 · 2× ROLI LUMI KEYS / PIANO M</div>
          <h1>Dois teclados, <em>48 teclas 4D</em>.</h1>
          <p class="lead">Toque com o mouse, com o dedo ou pelo teclado do PC. Cada unidade tem timbre, escala, oitava e cores próprios; o som vai para a entrada de link do LoopForge e pode ser monitorado aqui pelo botão OUVIR.</p>
        </div>
        <div class="view-head-actions">
          <span class="status-pill" data-lumi-link><i class="dot"></i><span data-lumi-link-text>SEM LINK</span></span>
          <button class="btn ghost monitor-toggle" type="button" data-action="monitor-toggle" data-lumi-monitor title="Ouvir o sintetizador das LUMI neste computador">
            ${icon('volume', 15)} <span>OUVIR</span> <i class="monitor-led"></i>
          </button>
        </div>
      </header>

      <div class="lumi-grid">${unitHtml(0)}${unitHtml(1)}</div>

      <section class="panel lumi-tip-bar">
        <div class="lumi-tip"><b>STRIKE</b><span>posição vertical do toque na tecla: mais embaixo = mais forte</span></div>
        <div class="lumi-tip"><b>GLIDE</b><span>arraste ↔ na tecla para deslizar a nota em semitons (±12 st)</span></div>
        <div class="lumi-tip"><b>PRESSÃO</b><span>arraste ↑ para abrir o filtro, vibrato e brilho da nota</span></div>
        <div class="lumi-tip"><b>LIFT</b><span>solte rápido para cortar a cauda; solte devagar para deixar soar</span></div>
        <div class="lumi-tip qwerty"><b>TECLADO DO PC</b><span><kbd>Z S X D C V G B H N J M</kbd> na LUMI 1 · <kbd>Q 2 W 3 E R 5 T 6 Y 7 U</kbd> na LUMI 2</span></div>
        <div class="lumi-tip"><b>ECO</b><span>se o LoopForge estiver monitorando a entrada, desligue o OUVIR para não ouvir em dobro</span></div>
      </section>
    </div>`;

    root = container.querySelector<HTMLElement>('.lumi-view');
    if (!root) return;
    monitorBtn = root.querySelector<HTMLElement>('[data-lumi-monitor]');

    for (const unit of [0, 1]) {
      const unitRoot = root.querySelector<HTMLElement>(`[data-lumi-unit="${unit}"]`);
      if (!unitRoot) continue;
      const keysEl = unitRoot.querySelector<HTMLElement>('[data-lumi-keys]')!;
      const keys = new Map<number, KeyRefs>();
      keysEl.querySelectorAll<HTMLElement>('.lumi-key').forEach((el) => {
        const semi = Number(el.dataset.semi);
        const layout = KEY_LAYOUT.find((item) => item.semitone === semi);
        if (!layout) return;
        keys.set(semi, {
          el,
          layout,
          hintEl: el.querySelector<HTMLElement>('.lk-hint'),
          noteEl: el.querySelector<HTMLElement>('.lk-note'),
        });
      });
      const refs: UnitRefs = {
        root: unitRoot,
        keysEl,
        selectPreset: unitRoot.querySelector<HTMLSelectElement>('[data-lumi-field="preset"]')!,
        selectScale: unitRoot.querySelector<HTMLSelectElement>('[data-lumi-field="scale"]')!,
        selectRoot: unitRoot.querySelector<HTMLSelectElement>('[data-lumi-field="root"]')!,
        selectScheme: unitRoot.querySelector<HTMLSelectElement>('[data-lumi-field="scheme"]')!,
        octaveEl: unitRoot.querySelector<HTMLElement>('[data-lumi-oct]')!,
        glideBtn: unitRoot.querySelector<HTMLElement>('[data-lumi-act="glide"]')!,
        volumeInput: unitRoot.querySelector<HTMLInputElement>('[data-lumi-volume]')!,
        volumeOut: unitRoot.querySelector<HTMLElement>('[data-lumi-vol-out]')!,
        presetNameEl: unitRoot.querySelector<HTMLElement>('[data-lumi-preset-name]')!,
        blurbEl: unitRoot.querySelector<HTMLElement>('[data-lumi-blurb]')!,
        hintEl: unitRoot.querySelector<HTMLElement>('[data-lumi-hint]')!,
        voiceEl: unitRoot.querySelector<HTMLElement>('[data-lumi-voices]')!,
        keys,
        read: {
          note: unitRoot.querySelector<HTMLElement>('[data-read="note"]')!,
          strike: unitRoot.querySelector<HTMLElement>('[data-read="strike"]')!,
          glide: unitRoot.querySelector<HTMLElement>('[data-read="glide"]')!,
          press: unitRoot.querySelector<HTMLElement>('[data-read="press"]')!,
          lift: unitRoot.querySelector<HTMLElement>('[data-read="lift"]')!,
        },
      };
      units[unit] = refs;
      applyUnit(unit);

      keysEl.addEventListener('pointerdown', onPointerDown(unit));
      keysEl.addEventListener('pointermove', onPointerMove);
      keysEl.addEventListener('pointerup', onPointerUp);
      keysEl.addEventListener('pointercancel', onPointerCancel);
      keysEl.addEventListener('lostpointercapture', onPointerCancel);
      keysEl.addEventListener('contextmenu', (event) => event.preventDefault());
    }

    root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>('[data-lumi-act]');
      if (!el) return;
      const act = el.dataset.lumiAct;
      const unit = Number(el.dataset.unit ?? el.closest<HTMLElement>('[data-lumi-unit]')?.dataset.lumiUnit ?? 0);
      if (unit !== 0 && unit !== 1) return;
      const cfg = app.settings.lumi.units[unit];
      if (act === 'oct-') cfg.octave = clamp(cfg.octave - 1, -4, 4);
      else if (act === 'oct+') cfg.octave = clamp(cfg.octave + 1, -4, 4);
      else if (act === 'glide') cfg.glide = !cfg.glide;
      else return;
      app.commitLumi();
      applyUnit(unit);
    });

    root.addEventListener('change', (event) => {
      const el = event.target;
      if (!(el instanceof HTMLSelectElement)) return;
      const field = el.dataset.lumiField;
      const unit = Number(el.dataset.unit);
      if (!field || (unit !== 0 && unit !== 1)) return;
      const cfg = app.settings.lumi.units[unit];
      if (field === 'preset') cfg.preset = el.value;
      else if (field === 'scale') cfg.scale = clamp(Number(el.value) || 0, 0, LUMI_SCALES.length - 1);
      else if (field === 'root') cfg.root = clamp(Number(el.value) || 0, 0, 11);
      else if (field === 'scheme') cfg.scheme = el.value as typeof cfg.scheme;
      else return;
      app.commitLumi();
      applyUnit(unit);
    });

    root.addEventListener('input', (event) => {
      const el = event.target;
      if (!(el instanceof HTMLInputElement) || el.type !== 'range') return;
      const unit = Number(el.dataset.lumiVolume);
      if (unit !== 0 && unit !== 1) return;
      const value = clamp(Number(el.value), 0, 1.2);
      app.settings.lumi.units[unit].volume = value;
      app.commitLumi();
      el.style.setProperty('--fill', `${clamp(value / 1.2, 0, 1) * 100}%`);
      const out = units[unit]?.volumeOut;
      if (out) out.textContent = fmtPct(value, 0);
    });

    if (!listenersBound) {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onWindowBlur);
      listenersBound = true;
    }
  };

  /* ------------------------------------------------------------------ update */

  const update = () => {
    if (!root) return;
    syncUnits();
    const status = app.link.status;
    const integration = app.settings.integration;
    const online = status.appConnected;
    const pill = root.querySelector<HTMLElement>('[data-lumi-link]');
    if (pill) {
      const kind = !integration ? 'off' : status.streaming ? 'live' : online ? 'ready' : status.reachable ? 'idle' : 'off';
      pill.className = `status-pill ${kind}`;
      const text = pill.querySelector('span');
      const label = !integration ? 'MODO INDEPENDENTE' : status.streaming ? 'PCM AO VIVO' : online ? 'LOOPFORGE OK' : status.reachable ? 'PONTE OK' : 'SEM LINK';
      if (text && text.textContent !== label) text.textContent = label;
    }
    if (monitorBtn) {
      const on = app.settings.lumi.monitor;
      monitorBtn.classList.toggle('on', on);
      monitorBtn.setAttribute('aria-pressed', String(on));
      const text = monitorBtn.querySelector('span');
      if (text) text.textContent = on ? 'OUVINDO' : 'OUVIR';
    }
    for (const unit of [0, 1]) {
      const refs = units[unit];
      if (!refs) continue;
      const count = app.audio.activeVoiceCount(unit);
      const label = String(count);
      if (refs.voiceEl.textContent !== label) refs.voiceEl.textContent = label;
      refs.root.classList.toggle('has-voices', count > 0);
    }
  };

  const panic = () => {
    for (const [key, note] of [...activeNotes.entries()]) {
      note.keyEl?.classList.remove('pressed');
      note.voice?.stopNow();
      activeNotes.delete(key);
    }
    clearReadout(0);
    clearReadout(1);
  };

  const destroy = () => {
    for (const note of activeNotes.values()) {
      note.keyEl?.classList.remove('pressed');
      note.voice?.stopNow();
    }
    activeNotes.clear();
    if (listenersBound) {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      listenersBound = false;
    }
    units[0] = null;
    units[1] = null;
    cfgSigs[0] = '';
    cfgSigs[1] = '';
    root = null;
    monitorBtn = null;
  };

  return { mount, update, panic, destroy };
}
