import type { DeskApp } from '../app';
import {
  LAUNCH_CONTROL_NOTES,
  LAUNCH_FACTORY_ROWS,
  LAUNCH_FADER_CCS,
  LAUNCH_FOCUS_NOTES,
  LAUNCH_KNOB_CCS,
  LAUNCH_MODES,
  LAUNCH_NAV,
  LAUNCH_ROW_COLORS,
  LAUNCH_ROW_NAMES,
  LAUNCH_TARGETS,
  LAUNCH_TARGET_LIST,
  LAUNCH_TEMPLATE_COUNT,
  formatTargetValue,
  isUserTemplate,
  normToTarget,
  targetToNorm,
  templateChannel,
  templateName,
  templateRows,
  templateSysex,
  trackValue,
} from '../core/launch';
import type { LaunchMode, LaunchRowMap, LaunchTarget, LinkState } from '../types';
import { applyKnob, bindKnob, icon, knobHtml } from '../ui/kit';
import type { DeskView } from '../ui/types';
import { clamp, clockTime, escapeHtml as esc, fmtPct, pad2 } from '../util';

const ROW_KEYS = ['row1', 'row2', 'row3'] as const;
const ROW_KNOB_CCS = [LAUNCH_KNOB_CCS.sendA, LAUNCH_KNOB_CCS.sendB, LAUNCH_KNOB_CCS.panDevice] as const;
const CTRL_LABELS: Record<LaunchMode, string> = { device: 'REV', mute: 'MUTE', solo: 'SOLO', arm: 'REC' };
const CTRL_VERBS: Record<LaunchMode, string> = { device: 'REVERSE', mute: 'MUTE', solo: 'SOLO', arm: 'REC ARM' };
const NAV_LABELS: Record<string, string> = { up: '▲', down: '▼', left: '◀', right: '▶' };
const NAV_DIRS = ['up', 'down', 'left', 'right'] as const;

function navByDir(dir: string) {
  return LAUNCH_NAV.find((item) => item.id === dir) ?? LAUNCH_NAV[0];
}

export function createLaunchView(app: DeskApp): DeskView {
  let root: HTMLElement | null = null;
  let rowsSig = '';
  let logSig = '';
  let lastOfflineToast = 0;
  const reverseFlash = new Array<number>(8).fill(0);
  const faders: HTMLElement[] = [];
  let chanEls: HTMLElement[] = [];

  const ensureOnline = (action = 'Este controle'): boolean => {
    if (app.link.status.appConnected) return true;
    const now = performance.now();
    if (now - lastOfflineToast > 1700) {
      lastOfflineToast = now;
      if (!app.settings.integration) {
        app.toast('Modo independente', `${action} precisa da integração com o LoopForge. Ative no topo da tela ou nos Ajustes.`, 'warn');
      } else {
        app.toast('LoopForge fechado', `${action} precisa do LoopForge aberto e conectado.`, 'warn');
      }
    }
    return false;
  };

  const rows = (): LaunchRowMap => templateRows(app.settings.launch.template, app.settings.launch.userTemplates);
  const log = (text: string) => app.logMidi(text);

  const applyFader = (col: number, norm: number, text: string) => {
    const el = faders[col];
    if (!el) return;
    const n = clamp(norm, 0, 1);
    el.style.setProperty('--norm', String(n));
    el.setAttribute('aria-valuenow', String(Math.round(n * 100)));
    el.classList.toggle('at-max', n > 0.985);
    el.classList.toggle('at-min', n < 0.015);
    const out = root?.querySelector<HTMLElement>(`[data-fader-value="lx-${col}"]`);
    if (out && out.textContent !== text) out.textContent = text;
  };

  const bindFader = (el: HTMLElement, col: number) => {
    bindKnob(el, {
      getNorm: () => clamp((app.state?.tracks[col]?.volume ?? 0.8) / 1.2, 0, 1),
      onStart: () => {
        ensureOnline('Mover o fader');
      },
      onChange: (norm, final) => {
        if (!ensureOnline('Mover o fader')) return;
        const value = Math.round(norm * 1.2 * 100) / 100;
        applyFader(col, norm, fmtPct(value, 0));
        app.queueCmd(`lx-fader-${col}`, 'track.set', { index: col, param: 'volume', value }, final);
        if (final) {
          log(`CH ${templateChannel(app.settings.launch.template)} · CC ${LAUNCH_FADER_CCS[col]} → VOLUME F${col + 1} = ${fmtPct(value, 0)}`);
        }
      },
      onReset: () => {
        if (!ensureOnline('Mover o fader')) return;
        applyFader(col, 0.8 / 1.2, '80%');
        app.queueCmd(`lx-fader-${col}`, 'track.set', { index: col, param: 'volume', value: 0.8 }, true);
      },
      sensitivity: 1.15,
      keyStep: 0.025,
    });
  };

  const bindMixKnob = (el: HTMLElement, row: number, col: number) => {
    bindKnob(el, {
      getNorm: () => {
        const target = rows()[ROW_KEYS[row]];
        return targetToNorm(target, trackValue(app.state, col, target));
      },
      onStart: () => {
        ensureOnline('Mover o knob');
      },
      onChange: (norm, final) => {
        if (!ensureOnline('Mover o knob')) return;
        const target = rows()[ROW_KEYS[row]];
        const def = LAUNCH_TARGETS[target];
        let value = normToTarget(target, norm);
        if (def.kind === 'pan') value = Math.round(value * 100) / 100;
        else if (def.kind === 'db') value = Math.round(value * 10) / 10;
        else value = Math.round(value * 100) / 100;
        applyKnob(el, norm, formatTargetValue(target, value));
        app.queueCmd(`lx-${col}-${def.param}`, 'track.set', { index: col, param: def.param, value }, final);
        if (final) {
          log(
            `CH ${templateChannel(app.settings.launch.template)} · CC ${ROW_KNOB_CCS[row][col]} → ${def.label} F${col + 1} = ${formatTargetValue(target, value)}`,
          );
        }
      },
      onReset: () => {
        if (!ensureOnline('Zerar o knob')) return;
        const target = rows()[ROW_KEYS[row]];
        const def = LAUNCH_TARGETS[target];
        const value = def.default;
        applyKnob(el, targetToNorm(target, value), formatTargetValue(target, value));
        app.queueCmd(`lx-${col}-${def.param}`, 'track.set', { index: col, param: def.param, value }, true);
      },
      sensitivity: 1,
      keyStep: 0.025,
    });
  };

  const setTemplate = (slot: number, announce = true) => {
    const next = ((Math.round(slot) % LAUNCH_TEMPLATE_COUNT) + LAUNCH_TEMPLATE_COUNT) % LAUNCH_TEMPLATE_COUNT;
    app.settings.launch.template = next;
    app.store.save();
    log(`TX SysEx ${templateSysex(next)} → ${templateName(next)} · canal ${templateChannel(next)}`);
    if (announce) {
      const map = templateRows(next, app.settings.launch.userTemplates);
      app.toast(
        'Template do Launch XL',
        `${pad2(next + 1)} · ${templateName(next)} · ${LAUNCH_TARGETS[map.row1].label} / ${LAUNCH_TARGETS[map.row2].label} / ${LAUNCH_TARGETS[map.row3].label}`,
        'info',
      );
    }
    update();
  };

  const setMode = (mode: LaunchMode, announce = true) => {
    app.settings.launch.mode = mode;
    app.store.save();
    const def = LAUNCH_MODES.find((item) => item.id === mode);
    if (def) log(`NOTE ${def.note} ON · MODO ${def.label} (${def.sub})`);
    if (announce && def) app.toast('Modo do Track Control', `${def.label} — ${def.sub}.`, 'info');
    update();
  };

  const controlAction = async (trackIndex: number, note: number) => {
    if (!ensureOnline('O Track Control')) return;
    const mode = app.settings.launch.mode;
    const state = app.state;
    const track = state?.tracks[trackIndex];
    if (!state || !track) return;
    log(`NOTE ${note} ON · TRACK CONTROL → ${CTRL_VERBS[mode]} F${trackIndex + 1}`);
    try {
      if (mode === 'mute') {
        await app.link.command('track.set', { index: trackIndex, param: 'mute', value: !track.muted });
      } else if (mode === 'solo') {
        await app.link.command('track.set', { index: trackIndex, param: 'solo', value: !track.soloed });
      } else if (mode === 'arm') {
        const cancelling = track.armed || track.recording;
        const result = await app.link.command<any>('track.record', { index: trackIndex, action: cancelling ? 'cancel' : 'start' });
        app.toast(
          cancelling ? 'Gravação cancelada' : 'REC ARM',
          cancelling
            ? `Faixa ${trackIndex + 1} não está mais gravando.`
            : result?.message || `Faixa ${trackIndex + 1} armada para gravar.`,
          cancelling ? 'warn' : 'ok',
        );
      } else if (mode === 'device') {
        if (!track.layers) {
          app.toast('Track Control · REVERSE', `A faixa ${trackIndex + 1} ainda não tem áudio para inverter.`, 'warn');
          return;
        }
        await app.link.command('track.reverse', { index: trackIndex });
        reverseFlash[trackIndex] = performance.now() + 480;
        app.toast('Reverse', `Faixa ${trackIndex + 1} invertida.`, 'ok');
        window.setTimeout(() => update(), 520);
      }
    } catch (error: any) {
      app.toast('Track Control', error?.message || String(error), 'error');
    }
    update();
  };

  const focusTrack = (index: number, note: number) => {
    log(`NOTE ${note} ON · TRACK FOCUS → FAIXA ${index + 1}`);
    void app.selectTrack(index);
    update();
  };

  const handleNav = (dir: 'up' | 'down' | 'left' | 'right', cc: number) => {
    const def = navByDir(dir);
    log(`CC ${cc} = 127 · ${def.hint}`);
    if (dir === 'up') setTemplate(app.settings.launch.template - 1, false);
    else if (dir === 'down') setTemplate(app.settings.launch.template + 1, false);
    else {
      if (!ensureOnline('Trocar de faixa')) return;
      const current = app.state?.selectedTrack ?? 0;
      const next = dir === 'left' ? (current + 7) % 8 : (current + 1) % 8;
      void app.selectTrack(next);
    }
  };

  /* ------------------------------------------------------------------- mount */

  const mount = (container: HTMLElement) => {
    const knobRowsHtml = ROW_KEYS.map((_, row) => {
      const knobs = Array.from({ length: 8 }, (_, col) =>
        knobHtml({
          id: `lx-k-${row}-${col}`,
          label: String(col + 1),
          sub: '—',
          dataAttrs: { 'data-lx-knob': `${row}-${col}` },
          color: LAUNCH_ROW_COLORS[row],
          size: 'sm',
          ring: true,
        }),
      ).join('');
      return `<div class="lx-row" data-lx-row="${row}">
        <div class="lx-row-label">
          <small>${LAUNCH_ROW_NAMES[row]}</small>
          <strong data-lx-row-target="${row}">—</strong>
          <span data-lx-row-ccs="${row}">CC ${ROW_KNOB_CCS[row].join(' · ')}</span>
        </div>
        <div class="lx-row-knobs">${knobs}</div>
      </div>`;
    }).join('');

    const chansHtml = Array.from({ length: 8 }, (_, col) => `<div class="lx-chan" data-lx-chan="${col}">
        <div class="lx-chan-head"><span class="lx-chan-num">${col + 1}</span><i class="lx-chan-led"></i></div>
        <div class="lx-chan-name" data-lx-name="${col}">Loop ${col + 1}</div>
        <div class="lx-chan-fader">
          <div class="lx-chan-meter"><i data-lx-meter="${col}"></i></div>
          <div class="fader fader-lx" data-lx-fader="${col}" data-fader="lx-${col}" role="slider" tabindex="0" aria-label="Volume da faixa ${col + 1} (fader, CC ${LAUNCH_FADER_CCS[col]})" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="fader-track"><i class="fader-fill"></i></div>
            <div class="fader-cap"></div>
          </div>
        </div>
        <div class="lx-chan-val" data-fader-value="lx-${col}">—</div>
      </div>`).join('');

    const focusHtml = LAUNCH_FOCUS_NOTES.map(
      (note, index) => `<button class="lx-pad focus" type="button" data-lx-act="focus" data-track="${index}" data-note="${note}" title="Track Focus ${index + 1} · nota ${note}">
        <i class="led"></i><span>${index + 1}</span><small>F${index + 1}</small>
      </button>`,
    ).join('');

    const controlHtml = LAUNCH_CONTROL_NOTES.map(
      (note, index) => `<button class="lx-pad control" type="button" data-lx-act="control" data-track="${index}" data-note="${note}" title="Track Control ${index + 1} · nota ${note}">
        <i class="led"></i><span>${index + 1}</span><small data-lx-ctl-label="${index}">—</small>
      </button>`,
    ).join('');

    const modesHtml = LAUNCH_MODES.map(
      (mode) => `<button class="lx-mode ${mode.id}" type="button" data-lx-act="mode" data-mode="${mode.id}" title="${mode.label} — ${mode.sub} · nota ${mode.note}">
        <i class="led ${mode.led}"></i><span>${mode.label}</span><small>${mode.sub}</small>
      </button>`,
    ).join('');

    const navCell = (dir: 'up' | 'down' | 'left' | 'right') => {
      const def = navByDir(dir);
      return `<button class="lx-nav-btn" type="button" data-lx-act="nav" data-dir="${dir}" title="${def.hint} (CC ${def.cc})" aria-label="${def.hint}">${NAV_LABELS[dir]}</button>`;
    };

    const templatesHtml = Array.from({ length: LAUNCH_TEMPLATE_COUNT }, (_, slot) => `<button class="lx-tpl ${isUserTemplate(slot) ? 'user' : 'factory'}" type="button" data-lx-act="template" data-slot="${slot}" title="${templateName(slot)} · canal MIDI ${templateChannel(slot)}">
        <span class="lx-tpl-num">${pad2(slot + 1)}</span>
        <span class="lx-tpl-name">${isUserTemplate(slot) ? `USUÁRIO ${slot + 1}` : `FÁBRICA ${slot - 7}`}</span>
        <small>CH ${templateChannel(slot)}</small>
      </button>`).join('');

    const editorSelects = ROW_KEYS.map((_, row) => {
      const options = LAUNCH_TARGET_LIST.map((target) => `<option value="${target}">${esc(LAUNCH_TARGETS[target].label)} — ${esc(LAUNCH_TARGETS[target].hint)}</option>`).join('');
      return `<label class="field lx-edit-field"><span>LINHA ${row + 1}</span><select data-lx-row-edit="${ROW_KEYS[row]}">${options}</select></label>`;
    }).join('');

    container.innerHTML = `<div class="view launch-view">
      <header class="view-head compact">
        <div class="view-head-text">
          <div class="eyebrow">F4 · NOVATION LAUNCH CONTROL XL</div>
          <h1>Oito canais <em>na ponta dos dedos</em>.</h1>
          <p class="lead">Colunas 1–8 são as faixas 0–7 do LoopForge. As três fileiras de knobs mudam conforme o template (REVERB, DELAY e PANORAMA no de fábrica), os faders controlam o volume e o Track Control age conforme o modo escolhido.</p>
        </div>
        <div class="view-head-actions">
          <span class="status-pill" data-lx-link><i class="dot"></i><span data-lx-link-text>SEM LINK</span></span>
        </div>
      </header>

      <div class="launch-layout">
        <div class="launch-main">
          <section class="lx-unit offline" aria-label="Painel do Novation Launch Control XL">
            <div class="lx-unit-head">
              <div class="lx-brand"><strong>NOVATION</strong><span>LAUNCH CONTROL XL</span></div>
              <div class="lx-tpl-info">
                <div class="lx-tpl-current"><small>TEMPLATE ATIVO</small><strong data-lx-template-name>—</strong></div>
                <div class="lx-tpl-channel"><small>CANAL</small><strong data-lx-channel>—</strong></div>
              </div>
              <div class="lx-sysex-chip" title="Mensagem SysEx enviada ao trocar de template"><small>SYSEX</small><code data-lx-sysex>—</code></div>
            </div>

            <div class="lx-board">
              <aside class="lx-controls">
                <div class="lx-block">
                  <div class="lx-block-title">TRACK FOCUS <small>seleciona a faixa</small></div>
                  <div class="lx-pad-grid focus-grid">${focusHtml}</div>
                </div>
                <div class="lx-block">
                  <div class="lx-block-title">TRACK CONTROL <small data-lx-mode-sub>—</small></div>
                  <div class="lx-pad-grid control-grid">${controlHtml}</div>
                </div>
                <div class="lx-block">
                  <div class="lx-block-title">MODE <small>o que o Track Control faz</small></div>
                  <div class="lx-mode-grid">${modesHtml}</div>
                </div>
                <div class="lx-block">
                  <div class="lx-block-title">NAVEGAÇÃO <small>CCs 104–107</small></div>
                  <div class="lx-nav-grid">
                    <span></span>${navCell('up')}<span></span>
                    ${navCell('left')}<span class="lx-nav-center">NAV</span>${navCell('right')}
                    <span></span>${navCell('down')}<span></span>
                  </div>
                </div>
              </aside>

              <div class="lx-mixer">
                <div class="lx-knob-rows">${knobRowsHtml}</div>
                <div class="lx-chans" data-lx-chans>${chansHtml}</div>
              </div>
            </div>
          </section>

          <section class="panel lx-log-panel">
            <div class="panel-head tight">
              <div>
                <div class="eyebrow">MONITOR MIDI</div>
                <h2>Mensagens enviadas ao LoopForge</h2>
              </div>
              <button class="btn tiny ghost" type="button" data-lx-act="log-clear">LIMPAR LOG</button>
            </div>
            <div class="lx-log" data-lx-log></div>
          </section>
        </div>

        <aside class="launch-side">
          <section class="panel lx-templates-panel">
            <div class="panel-head tight">
              <div>
                <div class="eyebrow">TEMPLATES · 16 SLOTS</div>
                <h2>Usuário e fábrica</h2>
              </div>
            </div>
            <div class="lx-tpl-grid">${templatesHtml}</div>
            <p class="hint lx-tpl-hint">Os 8 primeiros são configuráveis (canais MIDI 1–8). Os 8 de fábrica usam REVERB / DELAY / PANORAMA nos canais 9–16. Trocar de template envia o SysEx <code>F0 00 20 29 02 11 77 {slot} F7</code>.</p>
          </section>

          <section class="panel lx-editor-panel">
            <div class="panel-head tight">
              <div>
                <div class="eyebrow">LINHAS DE KNOBS</div>
                <h2 data-lx-editor-title>Editor do template</h2>
              </div>
              <button class="btn tiny ghost" type="button" data-lx-act="row-reset" data-lx-reset title="Voltar às linhas padrão (REVERB / DELAY / PANORAMA)">PADRÃO</button>
            </div>
            <div class="lx-editor">${editorSelects}</div>
            <p class="hint lx-editor-note" data-lx-editor-note>—</p>
          </section>

          <section class="panel lx-legend-panel">
            <div class="eyebrow">MAPA RÁPIDO</div>
            <div class="lx-legend">
              <div><b>Fileira 1</b><span>CC 13–20 · template de fábrica = send de REVERB</span></div>
              <div><b>Fileira 2</b><span>CC 29–36 · send de DELAY</span></div>
              <div><b>Fileira 3</b><span>CC 49–56 · PANORAMA (ou DEVICE)</span></div>
              <div><b>Faders</b><span>CC 77–84 · volume das 8 faixas</span></div>
              <div><b>Track Focus</b><span>notas 41–44 / 57–60 · seleciona a faixa</span></div>
              <div><b>Track Control</b><span>notas 73–76 / 89–92 · age conforme o modo</span></div>
              <div><b>Modos</b><span>notas 105–108 · Device, Mute, Solo, Rec Arm</span></div>
              <div><b>Setas</b><span>CC 104–107 · template e faixa anterior/seguinte</span></div>
            </div>
          </section>
        </aside>
      </div>
    </div>`;

    root = container.querySelector<HTMLElement>('.launch-view');
    if (!root) return;
    faders.length = 0;
    root.querySelectorAll<HTMLElement>('[data-lx-fader]').forEach((el) => {
      const col = Number(el.dataset.lxFader);
      faders[col] = el;
      bindFader(el, col);
    });
    root.querySelectorAll<HTMLElement>('[data-lx-knob]').forEach((el) => {
      const [row, col] = (el.dataset.lxKnob || '').split('-').map(Number);
      if (Number.isInteger(row) && Number.isInteger(col)) bindMixKnob(el, row, col);
    });
    chanEls = Array.from(root.querySelectorAll<HTMLElement>('[data-lx-chan]'));

    root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>('[data-lx-act]');
      if (!el) return;
      event.preventDefault();
      const act = el.dataset.lxAct || '';
      if (act === 'template') setTemplate(Number(el.dataset.slot));
      else if (act === 'mode') {
        const mode = (el.dataset.mode || '') as LaunchMode;
        if (LAUNCH_MODES.some((item) => item.id === mode)) setMode(mode);
      } else if (act === 'focus') {
        const index = Number(el.dataset.track);
        if (Number.isInteger(index)) focusTrack(index, Number(el.dataset.note) || 0);
      } else if (act === 'control') {
        const index = Number(el.dataset.track);
        if (Number.isInteger(index)) void controlAction(index, Number(el.dataset.note) || 0);
      } else if (act === 'nav') {
        const dir = (el.dataset.dir || 'up') as 'up' | 'down' | 'left' | 'right';
        if (NAV_DIRS.includes(dir)) handleNav(dir, navByDir(dir).cc);
      } else if (act === 'log-clear') {
        app.midiLog = [];
        log(`LOG LIMPO · ${clockTime(Date.now())}`);
        update();
      } else if (act === 'row-reset') {
        const slot = app.settings.launch.template;
        if (!isUserTemplate(slot) || !ensureOnline('Editar o template')) return;
        app.settings.launch.userTemplates[slot] = null;
        app.store.save();
        log(`TEMPLATE ${templateName(slot)} · LINHAS PADRÃO RESTAURADAS`);
        update();
      }
    });

    root.addEventListener('change', (event) => {
      const el = event.target;
      if (!(el instanceof HTMLSelectElement)) return;
      const field = el.dataset.lxRowEdit as (typeof ROW_KEYS)[number] | undefined;
      if (!field) return;
      const slot = app.settings.launch.template;
      if (!isUserTemplate(slot)) {
        syncEditor();
        return;
      }
      if (!ensureOnline('Editar o template')) {
        syncEditor();
        return;
      }
      const base: LaunchRowMap = { ...(app.settings.launch.userTemplates[slot] ?? LAUNCH_FACTORY_ROWS) };
      const value = el.value as LaunchTarget;
      if (!(value in LAUNCH_TARGETS)) return;
      base[field] = value;
      app.settings.launch.userTemplates[slot] = base;
      app.store.save();
      log(`TEMPLATE ${templateName(slot)} · LINHA ${ROW_KEYS.indexOf(field) + 1} → ${LAUNCH_TARGETS[value].label}`);
      rowsSig = '';
      update();
    });
  };

  /* ------------------------------------------------------------------ update */

  const syncEditor = () => {
    if (!root) return;
    const slot = app.settings.launch.template;
    const user = isUserTemplate(slot);
    const map = rows();
    ROW_KEYS.forEach((key, row) => {
      const select = root!.querySelector<HTMLSelectElement>(`[data-lx-row-edit="${key}"]`);
      if (select) {
        select.disabled = !user;
        if (select.value !== map[key]) select.value = map[key];
      }
    });
    const reset = root.querySelector<HTMLElement>('[data-lx-reset]');
    if (reset) {
      reset.classList.toggle('hidden', !user);
      reset.toggleAttribute('disabled', !user);
    }
    const title = root.querySelector<HTMLElement>('[data-lx-editor-title]');
    if (title) title.textContent = user ? `${templateName(slot)} · editável` : `${templateName(slot)} · fábrica`;
    const note = root.querySelector<HTMLElement>('[data-lx-editor-note]');
    if (note) {
      note.innerHTML = user
        ? `Escolha o alvo de cada fileira de knobs do <b>${esc(templateName(slot))}</b>. As mudanças valem na hora e ficam salvas neste computador.`
        : `Template de fábrica: <b>REVERB / DELAY / PANORAMA</b> no canal MIDI ${templateChannel(slot)}. Selecione um slot de <b>USUÁRIO</b> (1–8) para montar suas próprias linhas.`;
    }
  };

  const applyRowsUi = () => {
    if (!root) return;
    const slot = app.settings.launch.template;
    const map = rows();
    ROW_KEYS.forEach((_, row) => {
      const target = map[ROW_KEYS[row]];
      const def = LAUNCH_TARGETS[target];
      const targetEl = root!.querySelector<HTMLElement>(`[data-lx-row-target="${row}"]`);
      if (targetEl && targetEl.textContent !== def.label) targetEl.textContent = def.label;
      const rowEl = root!.querySelector<HTMLElement>(`[data-lx-row="${row}"]`);
      if (rowEl) rowEl.dataset.target = target;
    });
    const sig = `${slot}|${map.row1}|${map.row2}|${map.row3}|${app.settings.launch.userTemplates[slot] ? 1 : 0}`;
    if (sig !== rowsSig) {
      rowsSig = sig;
      root.querySelectorAll<HTMLElement>('[data-lx-knob]').forEach((el) => {
        const [row, col] = (el.dataset.lxKnob || '').split('-').map(Number);
        const target = map[ROW_KEYS[row]];
        if (!target) return;
        const def = LAUNCH_TARGETS[target];
        el.setAttribute('aria-label', `${def.label} da faixa ${col + 1} (${def.hint})`);
        el.title = `${def.label} · faixa ${col + 1} — arraste, use a roda ou as setas; duplo clique volta ao padrão`;
      });
      syncEditor();
    }
    const nameEl = root.querySelector<HTMLElement>('[data-lx-template-name]');
    const nameText = `${pad2(slot + 1)} · ${templateName(slot)}`;
    if (nameEl && nameEl.textContent !== nameText) nameEl.textContent = nameText;
    const channelEl = root.querySelector<HTMLElement>('[data-lx-channel]');
    const channelText = `MIDI ${templateChannel(slot)}`;
    if (channelEl && channelEl.textContent !== channelText) channelEl.textContent = channelText;
    const sysexEl = root.querySelector<HTMLElement>('[data-lx-sysex]');
    const sysexText = templateSysex(slot);
    if (sysexEl && sysexEl.textContent !== sysexText) sysexEl.textContent = sysexText;
    root.querySelectorAll<HTMLElement>('[data-lx-act="template"]').forEach((btn) => {
      const active = Number(btn.dataset.slot) === slot;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('configured', Boolean(app.settings.launch.userTemplates[Number(btn.dataset.slot)]));
    });
  };

  const renderLog = () => {
    if (!root) return;
    const container = root.querySelector<HTMLElement>('[data-lx-log]');
    if (!container) return;
    const entries = app.midiLog;
    const sig = entries.length ? `${entries.length}:${entries[0].at}:${entries[0].text}` : 'empty';
    if (sig === logSig) return;
    logSig = sig;
    if (!entries.length) {
      container.innerHTML = `<div class="lx-log-empty">${icon('wave', 16)}<span>Sem mensagens MIDI ainda. Mova um knob ou fader, troque de template ou use as setas para ver o tráfego aqui.</span></div>`;
      return;
    }
    container.innerHTML = entries
      .map((entry) => `<div class="lx-log-row"><span class="lx-log-time">${clockTime(entry.at)}</span><p>${esc(entry.text)}</p></div>`)
      .join('');
  };

  const update = () => {
    if (!root) return;
    const status = app.link.status;
    const state: LinkState | null = status.state;
    const integration = app.settings.integration;
    const online = status.appConnected && Boolean(state);
    const unit = root.querySelector<HTMLElement>('.lx-unit');
    unit?.classList.toggle('offline', !online);

    const pill = root.querySelector<HTMLElement>('[data-lx-link]');
    if (pill) {
      pill.className = `status-pill ${!integration ? 'off' : online ? 'ready' : status.reachable ? 'idle' : 'off'}`;
      const text = pill.querySelector('span');
      const label = !integration ? 'MODO INDEPENDENTE' : online ? `LOOPFORGE${status.version ? ` v${status.version}` : ''}` : status.reachable ? 'PONTE OK' : 'SEM LINK';
      if (text && text.textContent !== label) text.textContent = label;
    }

    applyRowsUi();
    const map = rows();
    const slot = app.settings.launch.template;
    const mode = app.settings.launch.mode;
    const modeDef = LAUNCH_MODES.find((item) => item.id === mode) || LAUNCH_MODES[0];
    const selected = state?.selectedTrack ?? -1;

    // Track Focus
    root.querySelectorAll<HTMLElement>('[data-lx-act="focus"]').forEach((btn) => {
      const index = Number(btn.dataset.track);
      const active = online && selected === index;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Track Control
    const modeSub = root.querySelector<HTMLElement>('[data-lx-mode-sub]');
    if (modeSub) modeSub.textContent = `${modeDef.label} · ${modeDef.sub.toLowerCase()}`;
    root.querySelectorAll<HTMLElement>('[data-lx-ctl-label]').forEach((el) => {
      const text = CTRL_LABELS[mode];
      if (el.textContent !== text) el.textContent = text;
    });
    root.querySelectorAll<HTMLElement>('[data-lx-act="control"]').forEach((btn) => {
      const index = Number(btn.dataset.track);
      const track = state?.tracks[index];
      let active = false;
      let recording = false;
      let armed = false;
      let warn = false;
      if (online && track) {
        if (mode === 'mute') {
          active = track.muted;
          warn = active;
        } else if (mode === 'solo') {
          active = track.soloed;
        } else if (mode === 'arm') {
          recording = track.recording;
          armed = track.armed;
          active = recording || armed;
        } else if (mode === 'device') {
          active = performance.now() < reverseFlash[index];
        }
      }
      btn.classList.toggle('on', active);
      btn.classList.toggle('warn', warn);
      btn.classList.toggle('rec', recording);
      btn.classList.toggle('blink', armed && !recording);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Modes
    root.querySelectorAll<HTMLElement>('[data-lx-act="mode"]').forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Knobs
    root.querySelectorAll<HTMLElement>('[data-lx-knob]').forEach((el) => {
      const [row, col] = (el.dataset.lxKnob || '').split('-').map(Number);
      const target = map[ROW_KEYS[row]];
      if (!target) return;
      const value = trackValue(state, col, target);
      applyKnob(el, targetToNorm(target, value), state ? formatTargetValue(target, value) : '—');
    });

    // Channels / faders
    for (let col = 0; col < 8; col++) {
      const chan = chanEls[col];
      const track = state?.tracks[col];
      if (chan && track) {
        chan.classList.toggle('selected', online && selected === col);
        chan.classList.toggle('muted', track.muted);
        chan.classList.toggle('soloed', track.soloed);
        chan.classList.toggle('recording', track.recording || track.armed);
        const name = chan.querySelector<HTMLElement>(`[data-lx-name="${col}"]`);
        const label = track.name || `Loop ${col + 1}`;
        if (name && name.textContent !== label) name.textContent = label;
        const meter = chan.querySelector<HTMLElement>(`[data-lx-meter="${col}"]`);
        if (meter) {
          const peak = clamp(track.peak * 1.35, 0, 1);
          meter.style.width = `${online ? peak * 100 : 0}%`;
          meter.classList.toggle('clip', peak > 0.95);
        }
        chan.classList.toggle('has-audio', track.hasAudio);
      }
      applyFader(col, clamp((track?.volume ?? 0.8) / 1.2, 0, 1), track ? fmtPct(track.volume, 0) : '—');
    }

    renderLog();
  };

  let lastFocusSig = '';

  const tick = () => {
    if (!root) return;
    const now = performance.now();
    if (reverseFlash.some((until) => until > 0 && now > until + 60)) {
      for (let i = 0; i < 8; i++) if (reverseFlash[i] && now > reverseFlash[i] + 60) reverseFlash[i] = 0;
      update();
    }
    const state = app.state;
    if (state?.selectedTrack !== undefined) {
      // Detecta mudanças de faixa selecionada feitas por fora (teclado, RC etc.).
      const focusSig = `${state.selectedTrack}|${state.tracks.map((t) => `${t.name}:${t.muted ? 1 : 0}${t.soloed ? 1 : 0}${t.recording ? 1 : 0}${t.armed ? 1 : 0}${t.layers}`).join(',')}`;
      if (focusSig !== lastFocusSig) {
        lastFocusSig = focusSig;
        update();
      }
    }
  };

  return { mount, update, tick };
}
