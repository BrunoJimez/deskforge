import type { DeskApp, RcNoticeTone } from '../app';
import {
  RC_INPUT_FX,
  RC_PAGES,
  RC_TRACK_COUNT,
  RC_TRACK_FX,
  formatRcValue,
  nextLoopBars,
  rcKnobRange,
  trackIndexForBank,
  type RcMasterKey,
  type RcTrackFxKind,
} from '../core/rc505';
import { applyKnob, bindKnob, icon, knobHtml } from '../ui/kit';
import type { DeskView } from '../ui/types';
import { clamp, fmtPct, pad2 } from '../util';

const MASTER_RESET: Record<RcMasterKey, number> = { filter: 1, drive: 0, reverb: 0.18, delay: 0.12 };
const INPUT_FX_ON: Record<RcMasterKey, number> = { filter: 0.55, drive: 0.45, reverb: 0.3, delay: 0.25 };
const TRACK_FX_ON: Record<'reverb' | 'delay', number> = { reverb: 0.35, delay: 0.25 };
const PAGE_COLORS = ['#d8ff4a', '#5ad7ff'];

interface StripRefs {
  root: HTMLElement;
  name: HTMLElement;
  idx: HTMLElement;
  flags: HTMLElement;
  meter: HTMLElement;
  rec: HTMLElement;
  stop: HTMLElement;
  sel: HTMLElement;
  fader: HTMLElement;
}

function stripHtml(slot: number): string {
  const valueId = `track-${slot}`;
  return `<div class="rc-strip" data-rc-strip="${slot}">
    <div class="rc-strip-head">
      <span class="rc-strip-num">${slot + 1}</span>
      <span class="rc-strip-name" data-strip-name>Loop</span>
      <span class="rc-strip-led"></span>
    </div>
    <div class="rc-strip-idx" data-strip-idx>VAZIA</div>
    <div class="rc-strip-meter"><i data-strip-meter></i></div>
    <div class="rc-strip-btns">
      <button class="rc-btn rec" type="button" data-rc-act="track-rec" data-slot="${slot}" title="REC/PLAY — gravar (ou cancelar se armada/gravando)"><i class="led"></i><span>REC/PLAY</span></button>
      <button class="rc-btn stop" type="button" data-rc-act="track-stop" data-slot="${slot}" title="STOP — silenciar a faixa (mute)"><i class="led"></i><span>STOP</span></button>
      <button class="rc-btn sel" type="button" data-rc-act="track-sel" data-slot="${slot}" title="TRACK — selecionar a faixa"><i class="led"></i><span>TRACK</span></button>
    </div>
    <div class="rc-strip-flags" data-strip-flags></div>
    <div class="rc-strip-fader">
      <div class="fader" data-fader="${valueId}" data-rc-fader="${slot}" role="slider" tabindex="0" aria-label="Volume da faixa ${slot + 1}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="fader-track"><i class="fader-fill"></i></div>
        <div class="fader-cap"></div>
      </div>
      <div class="fader-val" data-fader-value="${valueId}">—</div>
    </div>
  </div>`;
}

export function createRcView(app: DeskApp): DeskView {
  let root: HTMLElement | null = null;
  let unit: HTMLElement | null = null;
  let knobsEl: HTMLElement | null = null;
  let knobsPage = -1;
  let strips: StripRefs[] = [];
  let memCells: HTMLElement[] = [];
  let lastOfflineToast = 0;
  let reverseFlashUntil = 0;
  let reverseFlashTrack = -1;
  let tapFlashUntil = 0;

  const now = () => performance.now();

  const ensureOnline = (action = 'Este controle'): boolean => {
    if (app.link.status.appConnected) return true;
    if (now() - lastOfflineToast > 1700) {
      lastOfflineToast = now();
      if (!app.settings.integration) {
        app.toast('Modo independente', `${action} precisa da integração com o LoopForge. Ative no topo da tela ou nos Ajustes.`, 'warn');
      } else {
        app.toast('LoopForge fechado', `${action} precisa do LoopForge aberto e conectado.`, 'warn');
      }
    }
    return false;
  };

  const slotGlobal = (slot: number) => trackIndexForBank(app.settings.rc.bank, slot);

  const applyFader = (el: HTMLElement, norm: number, text: string) => {
    const n = clamp(norm, 0, 1);
    el.style.setProperty('--norm', String(n));
    el.setAttribute('aria-valuenow', String(Math.round(n * 100)));
    el.classList.toggle('at-max', n > 0.985);
    el.classList.toggle('at-min', n < 0.015);
    const out = root?.querySelector<HTMLElement>(`[data-fader-value="${el.dataset.fader}"]`);
    if (out && out.textContent !== text) out.textContent = text;
  };

  const send = async (name: string, payload: Record<string, unknown>, errorTitle: string, shortError?: string): Promise<any | null> => {
    if (!app.link.status.appConnected) return null;
    try {
      return await app.link.command(name, payload);
    } catch (error: any) {
      const message = error?.message || String(error);
      app.toast(errorTitle, message, 'error');
      app.rcSay(shortError || 'ERRO · VEJA O AVISO', 'error');
      return null;
    }
  };

  /* ------------------------------------------------------------- faders/knobs */

  const bindTrackFader = (el: HTMLElement) => {
    const slot = Number(el.dataset.rcFader);
    bindKnob(el, {
      getNorm: () => {
        const track = app.state?.tracks[slotGlobal(slot)];
        return clamp((track?.volume ?? 0.8) / 1.2, 0, 1);
      },
      onStart: () => {
        ensureOnline('Mover o fader');
      },
      onChange: (norm, final) => {
        if (!ensureOnline('Mover o fader')) return;
        const index = slotGlobal(slot);
        const value = Math.round(norm * 1.2 * 100) / 100;
        applyFader(el, norm, fmtPct(value, 0));
        app.queueCmd(`rc-vol-${index}`, 'track.set', { index, param: 'volume', value }, final);
      },
      onReset: () => {
        if (!ensureOnline('Mover o fader')) return;
        const index = slotGlobal(slot);
        applyFader(el, 0.8 / 1.2, '80%');
        app.queueCmd(`rc-vol-${index}`, 'track.set', { index, param: 'volume', value: 0.8 }, true);
      },
      sensitivity: 1.15,
      keyStep: 0.025,
    });
  };

  const bindMasterFader = (el: HTMLElement) => {
    bindKnob(el, {
      getNorm: () => clamp(app.state?.master.volume ?? 0.9, 0, 1),
      onStart: () => {
        ensureOnline('Mover o OUTPUT LEVEL');
      },
      onChange: (norm, final) => {
        if (!ensureOnline('Mover o OUTPUT LEVEL')) return;
        const value = Math.round(norm * 100) / 100;
        applyFader(el, norm, fmtPct(value, 0));
        app.queueCmd('rc-master-vol', 'master.set', { param: 'volume', value }, final);
      },
      onReset: () => {
        if (!ensureOnline('Mover o OUTPUT LEVEL')) return;
        applyFader(el, 0.9, '90%');
        app.queueCmd('rc-master-vol', 'master.set', { param: 'volume', value: 0.9 }, true);
      },
      sensitivity: 1.15,
      keyStep: 0.025,
    });
  };

  const knobNorm = (page: number, key: string): number => {
    const state = app.state;
    if (page === 0) {
      const def = RC_PAGES[0].knobs.find((knob) => knob.key === key)!;
      const range = rcKnobRange(def.kind);
      const track = state?.tracks[state?.selectedTrack ?? 0];
      const raw = track ? Number((track as any)[key]) || 0 : 0;
      return clamp((raw - range.min) / (range.max - range.min), 0, 1);
    }
    const raw = state ? Number(app.state?.master[key as RcMasterKey]) : MASTER_RESET[key as RcMasterKey];
    return clamp(Number.isFinite(raw) ? raw : 0, 0, 1);
  };

  const renderKnobs = () => {
    if (!knobsEl) return;
    const page = app.settings.rc.page === 1 ? 1 : 0;
    const def = RC_PAGES[page];
    knobsEl.innerHTML = def.knobs
      .map((knob, index) =>
        knobHtml({
          id: `rc-knob-${knob.key}`,
          label: knob.label,
          sub: '—',
          dataAttrs: { 'data-rc-knob': index },
          color: PAGE_COLORS[page],
          size: 'md',
          ring: true,
        }),
      )
      .join('');
    knobsPage = page;
    knobsEl.querySelectorAll<HTMLElement>('[data-rc-knob]').forEach((el) => {
      const knobIndex = Number(el.dataset.rcKnob);
      const knobDef = def.knobs[knobIndex];
      bindKnob(el, {
        getNorm: () => knobNorm(page, knobDef.key),
        onStart: () => {
          ensureOnline(`Mover ${knobDef.label}`);
        },
        onChange: (norm, final) => {
          if (!ensureOnline(`Mover ${knobDef.label}`)) return;
          if (page === 0) {
            const state = app.state;
            const index = state?.selectedTrack;
            if (index == null) return;
            const range = rcKnobRange(knobDef.kind);
            let value = range.min + norm * (range.max - range.min);
            value = knobDef.kind === 'pan' ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
            applyKnob(el, norm, formatRcValue(knobDef.kind, value));
            app.queueCmd(`rc-knob-${knobDef.key}`, 'track.set', { index, param: knobDef.key, value }, final);
          } else {
            const value = Math.round(norm * 100) / 100;
            applyKnob(el, norm, formatRcValue('pct', value));
            app.queueCmd(`rc-knob-${knobDef.key}`, 'master.set', { param: knobDef.key, value }, final);
          }
        },
        onReset: () => {
          if (!ensureOnline(`Zerar ${knobDef.label}`)) return;
          if (page === 0) {
            const index = app.state?.selectedTrack;
            if (index == null) return;
            const reset = knobDef.kind === 'pan' ? 0 : 0;
            const range = rcKnobRange(knobDef.kind);
            const norm = clamp((reset - range.min) / (range.max - range.min), 0, 1);
            applyKnob(el, norm, formatRcValue(knobDef.kind, reset));
            app.queueCmd(`rc-knob-${knobDef.key}`, 'track.set', { index, param: knobDef.key, value: reset }, true);
          } else {
            const reset = MASTER_RESET[knobDef.key as RcMasterKey] ?? 0;
            applyKnob(el, reset, formatRcValue('pct', reset));
            app.queueCmd(`rc-knob-${knobDef.key}`, 'master.set', { param: knobDef.key, value: reset }, true);
          }
        },
        sensitivity: 1,
        keyStep: 0.02,
      });
    });
    updateKnobs();
  };

  const updateKnobs = () => {
    if (!knobsEl) return;
    const page = knobsPage === 1 ? 1 : 0;
    const def = RC_PAGES[page];
    const state = app.state;
    knobsEl.querySelectorAll<HTMLElement>('[data-rc-knob]').forEach((el) => {
      const knobDef = def.knobs[Number(el.dataset.rcKnob)];
      if (!knobDef) return;
      const norm = knobNorm(page, knobDef.key);
      let text = '—';
      if (page === 0) {
        const track = state?.tracks[state?.selectedTrack ?? 0];
        if (track) text = formatRcValue(knobDef.kind, Number((track as any)[knobDef.key]) || 0);
      } else if (state) {
        text = formatRcValue('pct', Number(state.master[knobDef.key as RcMasterKey]) || 0);
      }
      applyKnob(el, norm, text);
    });
  };

  /* ----------------------------------------------------------------- actions */

  const onRecord = async (slot: number) => {
    if (!ensureOnline('Gravar')) return;
    const index = slotGlobal(slot);
    const track = app.state?.tracks[index];
    if (!track) return;
    const cancelling = track.armed || track.recording;
    const result = await send(
      'track.record',
      { index, action: cancelling ? 'cancel' : 'start' },
      cancelling ? 'Cancelar gravação' : 'Gravar faixa',
      cancelling ? 'GRAVAÇÃO CANCELADA' : 'NÃO FOI POSSÍVEL GRAVAR',
    );
    if (!result) return;
    if (cancelling) {
      app.rcSay(`FAIXA ${index + 1} · CANCELADA`, 'warn');
    } else if (result.message && /cancelada/i.test(String(result.message))) {
      app.rcSay(`FAIXA ${index + 1} · CANCELADA`, 'warn');
    } else {
      app.rcSay(`FAIXA ${index + 1} · GRAVANDO`, 'ok');
    }
    update();
  };

  const onStop = async (slot: number) => {
    if (!ensureOnline('Silenciar a faixa')) return;
    const index = slotGlobal(slot);
    const track = app.state?.tracks[index];
    if (!track) return;
    const next = !track.muted;
    const result = await send('track.set', { index, param: 'mute', value: next }, 'Silenciar faixa', 'NÃO FOI POSSÍVEL SILENCIAR');
    if (result) app.rcSay(`FAIXA ${index + 1} · ${next ? 'MUDO' : 'OUVINDO'}`, 'info');
  };

  const onSelect = (slot: number) => {
    const index = slotGlobal(slot);
    const track = app.state?.tracks[index];
    app.rcSay(`FAIXA ${index + 1}${track ? ` · ${track.name}` : ''} · SELECIONADA`, 'info');
    void app.selectTrack(index);
  };

  const onInputFx = async (key: RcMasterKey) => {
    if (!ensureOnline('Mexer no INPUT FX')) return;
    const master = app.state?.master;
    if (!master) return;
    const current = Number(master[key]) || 0;
    const active = key === 'filter' ? current < 0.985 : current > 0.02;
    const next = active ? (key === 'filter' ? 1 : 0) : INPUT_FX_ON[key];
    const label = RC_INPUT_FX.find((fx) => fx.key === key)?.label || key.toUpperCase();
    const result = await send('master.set', { param: key, value: next }, `INPUT FX ${label}`, `INPUT FX ${label} · ERRO`);
    if (result) app.rcSay(`${label} · ${active ? 'DESLIGADO' : 'LIGADO'}`, 'info');
  };

  const onTrackFx = async (kind: RcTrackFxKind) => {
    if (!ensureOnline('Mexer no TRACK FX')) return;
    const state = app.state;
    if (!state) return;
    const index = state.selectedTrack;
    const track = state.tracks[index];
    if (!track) return;
    const fx = RC_TRACK_FX.find((item) => item.kind === kind);
    const label = fx?.label || kind.toUpperCase();
    if (kind === 'reverb' || kind === 'delay') {
      const param = kind === 'reverb' ? 'sendReverb' : 'sendDelay';
      const current = Number((track as any)[param]) || 0;
      const active = current > 0.05;
      const next = active ? 0 : TRACK_FX_ON[kind];
      const result = await send('track.set', { index, param, value: next }, `TRACK FX ${label}`, `${label} · ERRO`);
      if (result) app.rcSay(`FAIXA ${index + 1} · ${label} ${active ? 'OFF' : 'ON'}`, 'info');
      return;
    }
    if (kind === 'solo') {
      const next = !track.soloed;
      const result = await send('track.set', { index, param: 'solo', value: next }, 'TRACK FX SOLO', 'SOLO · ERRO');
      if (result) app.rcSay(`FAIXA ${index + 1} · SOLO ${next ? 'ON' : 'OFF'}`, 'info');
      return;
    }
    // reverse
    if (!track.layers) {
      app.rcSay(`FAIXA ${index + 1} VAZIA · NADA A INVERTER`, 'warn');
      app.toast('TRACK FX REVERSE', `A faixa ${index + 1} ainda não tem áudio para inverter.`, 'warn');
      return;
    }
    const result = await send('track.reverse', { index }, 'TRACK FX REVERSE', 'REVERSE · ERRO');
    if (result) {
      reverseFlashUntil = now() + 520;
      reverseFlashTrack = index;
      app.rcSay(`FAIXA ${index + 1} · INVERTIDA`, 'ok');
      window.setTimeout(() => update(), 560);
    }
  };

  const onTap = async () => {
    if (!app.settings.integration) {
      app.localTap();
      tapFlashUntil = now() + 170;
      update();
      window.setTimeout(() => update(), 200);
      return;
    }
    if (!ensureOnline('Tap tempo')) return;
    const result = await send('transport.tapTempo', {}, 'Tap tempo', 'TAP · ERRO');
    if (!result) return;
    tapFlashUntil = now() + 170;
    update();
    window.setTimeout(() => update(), 200);
    const bpm = Math.round(Number(result.bpm) || 0);
    app.rcSay(`TAP · ${bpm} BPM`, 'info');
  };

  const onRhythm = async () => {
    if (!app.settings.integration) {
      app.localTransport('toggle');
      app.rcSay(app.audio.metronomePlaying ? 'METRÔNOMO LOCAL · LIGADO' : 'METRÔNOMO LOCAL · DESLIGADO', 'info');
      update();
      return;
    }
    if (!ensureOnline('Metrônomo')) return;
    const next = !app.state?.metronome;
    const result = await send('transport.setMetronome', { on: next }, 'Metrônomo', 'METRÔNOMO · ERRO');
    if (result) app.rcSay(`METRÔNOMO ${next ? 'LIGADO' : 'DESLIGADO'}`, 'info');
  };

  const onLoop = async () => {
    if (!ensureOnline('Mudar o loop')) return;
    const current = app.state?.loopBars ?? 4;
    const next = nextLoopBars(current);
    const result = await send('transport.setLoopBars', { bars: next }, 'Tamanho do loop', 'LOOP TRAVADO · HÁ ÁUDIO');
    if (result) app.rcSay(`LOOP · ${next} COMPASSO${next > 1 ? 'S' : ''}`, 'ok');
  };

  const onTransport = async (action: 'play' | 'stop') => {
    if (!app.settings.integration) {
      app.localTransport(action);
      app.rcSay(action === 'play' ? 'METRÔNOMO LOCAL · TOCANDO' : 'METRÔNOMO LOCAL · PARADO', 'info');
      return;
    }
    if (!ensureOnline('O transporte')) return;
    const result = await send(`transport.${action}`, {}, action === 'play' ? 'Tocar' : 'Parar', 'TRANSPORTE · ERRO');
    if (result) app.rcSay(action === 'play' ? 'ALL START · TOCANDO' : 'ALL STOP · PARADO', 'info');
  };

  /* -------------------------------------------------------------------- mount */

  const mount = (container: HTMLElement) => {
    const inputFxHtml = RC_INPUT_FX.map(
      (fx) => `<button class="rc-key fx-key" type="button" data-rc-act="input-fx" data-fx="${fx.key}" title="INPUT FX ${fx.slot} · ${fx.label}">
        <i class="led"></i><span class="fx-slot">${fx.slot}</span><span class="fx-name">${fx.label}</span>
      </button>`,
    ).join('');
    const trackFxHtml = RC_TRACK_FX.map(
      (fx) => `<button class="rc-key fx-key" type="button" data-rc-act="track-fx" data-fx="${fx.kind}" title="TRACK FX ${fx.slot} · ${fx.label}">
        <i class="led"></i><span class="fx-slot">${fx.slot}</span><span class="fx-name">${fx.short}</span>
      </button>`,
    ).join('');
    const memHtml = Array.from({ length: 99 }, (_, i) => {
      const slot = i + 1;
      return `<button class="rc-mem-cell" type="button" data-rc-act="mem-slot" data-slot="${slot}" title="Memória ${pad2(slot)} — vazia"><span>${pad2(slot)}</span><i></i></button>`;
    }).join('');

    container.innerHTML = `<div class="view rc-view">
      <header class="view-head compact">
        <div class="view-head-text">
          <div class="eyebrow">F2 · BOSS RC-505MKII</div>
          <h1>Loopstation <em>de 5 faixas</em>.</h1>
          <p class="lead">Banco A mostra as faixas 1–5 do LoopForge; banco B, as faixas 4–8. REC/PLAY grava ou cancela, STOP silencia, TRACK seleciona e o MENU troca a página dos knobs (FAIXA · MASTER FX).</p>
        </div>
        <div class="view-head-actions">
          <span class="status-pill" data-rc-link><i class="dot"></i><span data-rc-link-text>SEM LINK</span></span>
          <div class="rc-bank-switch" role="group" aria-label="Banco de faixas">
            <button type="button" data-rc-act="bank" data-bank="A"><b>A</b><span>faixas 1–5</span></button>
            <button type="button" data-rc-act="bank" data-bank="B"><b>B</b><span>faixas 4–8</span></button>
          </div>
        </div>
      </header>

      <section class="rc-unit offline" aria-label="Painel do BOSS RC-505MKII">
        <div class="rc-unit-top">
          <div class="rc-logo">
            <strong>BOSS</strong>
            <span>RC-505MKII</span>
            <small>LOOP STATION · DESKFORGE</small>
          </div>
          <div class="rc-lcd">
            <div class="rc-lcd-top">
              <span data-lcd-bank>BANCO A · FAIXA</span>
              <span data-lcd-bpm>---.- BPM</span>
              <span data-lcd-loop>LOOP --</span>
            </div>
            <div class="rc-lcd-mid">
              <div class="rc-lcd-track"><small>FAIXA SELECIONADA</small><strong data-lcd-track>SEM LINK</strong></div>
              <span class="rc-lcd-state" data-lcd-state>OFFLINE</span>
            </div>
            <div class="rc-lcd-bot">
              <span data-lcd-mem>MEM 01 · VAZIA</span>
              <span data-lcd-pos>--</span>
              <span class="rc-lcd-msg" data-lcd-msg>ABRA O LOOPFORGE</span>
            </div>
          </div>
          <div class="rc-mem">
            <div class="rc-section-title">MEMÓRIA</div>
            <div class="rc-mem-picker">
              <button class="rc-mem-arrow" type="button" data-rc-act="mem-prev" aria-label="Memória anterior" title="Memória anterior">${icon('chevronLeft', 16)}</button>
              <div class="rc-mem-num"><strong data-rc-mem-num>01</strong><small data-rc-mem-state>VAZIA</small></div>
              <button class="rc-mem-arrow" type="button" data-rc-act="mem-next" aria-label="Próxima memória" title="Próxima memória">${icon('chevronRight', 16)}</button>
            </div>
            <div class="rc-mem-buttons">
              <button class="rc-key small" type="button" data-rc-act="mem-save" title="ENTER — salvar a mesa atual na memória selecionada"><span>ENTER</span><small>salvar</small></button>
              <button class="rc-key small" type="button" data-rc-act="mem-recall" title="RECALL — recordar a memória no LoopForge"><span>RECALL</span><small>recordar</small></button>
            </div>
          </div>
        </div>

        <div class="rc-main">
          <div class="rc-tracks">${Array.from({ length: RC_TRACK_COUNT }, (_, slot) => stripHtml(slot)).join('')}</div>
          <div class="rc-side">
            <div class="rc-transport">
              <div class="rc-section-title">TRANSPORTE</div>
              <button class="rc-key wide start" type="button" data-rc-act="all-start" title="ALL START — tocar o LoopForge"><i class="led"></i><span>ALL START</span></button>
              <button class="rc-key wide stop" type="button" data-rc-act="all-stop" title="ALL STOP — parar o LoopForge"><i class="led"></i><span>ALL STOP</span></button>
            </div>
            <div class="rc-output">
              <div class="rc-section-title">OUTPUT LEVEL</div>
              <div class="rc-out-meter" data-rc-master-meter><i></i></div>
              <div class="fader fader-master" data-fader="master" role="slider" tabindex="0" aria-label="Volume master (OUTPUT LEVEL)" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <div class="fader-track"><i class="fader-fill"></i></div>
                <div class="fader-cap"></div>
              </div>
              <div class="rc-out-val" data-fader-value="master">—</div>
            </div>
          </div>
        </div>

        <div class="rc-bottom">
          <div class="rc-fx-block">
            <div class="rc-section-title">INPUT FX <span>master</span></div>
            <div class="rc-fx-row">${inputFxHtml}</div>
          </div>
          <div class="rc-fx-block">
            <div class="rc-section-title">TRACK FX <span data-rc-fx-target>SEM LINK</span></div>
            <div class="rc-fx-row">${trackFxHtml}</div>
          </div>
          <div class="rc-knobs-block">
            <div class="rc-knobs-head">
              <div class="rc-section-title">KNOBS <span data-rc-page-title>FAIXA</span></div>
              <button class="rc-key tiny" type="button" data-rc-act="page" title="MENU — alternar entre knobs da FAIXA e do MASTER"><span>MENU</span><small>trocar página</small></button>
            </div>
            <div class="rc-knobs" data-rc-knobs></div>
          </div>
        </div>

        <div class="rc-unit-foot">
          <div class="rc-util-buttons">
            <button class="rc-key util" type="button" data-rc-act="tap" title="TAP — marcar o andamento (toque 2–5 vezes)"><i class="led" data-led="tap"></i>${icon('tap', 14)}<span>TAP</span></button>
            <button class="rc-key util" type="button" data-rc-act="rhythm" title="RHYTHM — ligar/desligar o metrônomo"><i class="led" data-led="rhythm"></i>${icon('rhythm', 14)}<span>RHYTHM</span></button>
            <button class="rc-key util" type="button" data-rc-act="loop" title="LOOP — ciclar 1 · 2 · 4 · 8 · 16 compassos (com as faixas vazias)"><i class="led" data-led="loop"></i>${icon('loop', 14)}<span>LOOP</span><small data-rc-loop>—</small></button>
          </div>
          <div class="rc-tips">
            <span><b>REC/PLAY</b> grava ou cancela</span>
            <span><b>STOP</b> silencia</span>
            <span><b>ENTER</b> salva a memória</span>
            <span><b>MENU</b> troca os knobs</span>
          </div>
        </div>
      </section>

      <section class="panel rc-memory-panel">
        <div class="panel-head tight">
          <div>
            <div class="eyebrow">MEMÓRIAS DO RC-505MKII</div>
            <h2>99 posições · <span data-rc-mem-count>0 salvas</span></h2>
          </div>
          <span class="hint">Clique numa posição para recordar · <b>ENTER</b> salva a mesa atual na posição selecionada</span>
        </div>
        <div class="rc-memory-grid" data-rc-mem-grid>${memHtml}</div>
      </section>
    </div>`;

    root = container.querySelector<HTMLElement>('.rc-view');
    if (!root) return;
    unit = root.querySelector<HTMLElement>('.rc-unit');
    knobsEl = root.querySelector<HTMLElement>('[data-rc-knobs]');
    memCells = Array.from(root.querySelectorAll<HTMLElement>('.rc-mem-cell'));
    strips = Array.from(root.querySelectorAll<HTMLElement>('[data-rc-strip]')).map((strip) => ({
      root: strip,
      name: strip.querySelector<HTMLElement>('[data-strip-name]')!,
      idx: strip.querySelector<HTMLElement>('[data-strip-idx]')!,
      flags: strip.querySelector<HTMLElement>('[data-strip-flags]')!,
      meter: strip.querySelector<HTMLElement>('[data-strip-meter]')!,
      rec: strip.querySelector<HTMLElement>('.rc-btn.rec')!,
      stop: strip.querySelector<HTMLElement>('.rc-btn.stop')!,
      sel: strip.querySelector<HTMLElement>('.rc-btn.sel')!,
      fader: strip.querySelector<HTMLElement>('.fader')!,
    }));
    strips.forEach((strip) => bindTrackFader(strip.fader));
    const masterFader = root.querySelector<HTMLElement>('[data-fader="master"]');
    if (masterFader) bindMasterFader(masterFader);

    root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>('[data-rc-act]');
      if (!el) return;
      event.preventDefault();
      const act = el.dataset.rcAct || '';
      const slot = Number(el.dataset.slot ?? -1);
      if (act === 'bank') {
        void app.switchBank(el.dataset.bank === 'B' ? 'B' : 'A');
        app.rcSay(`BANCO ${el.dataset.bank === 'B' ? 'B' : 'A'} · FAIXAS ${el.dataset.bank === 'B' ? '4–8' : '1–5'}`, 'info');
      } else if (act === 'mem-prev') app.rcMemoryStep(-1);
      else if (act === 'mem-next') app.rcMemoryStep(1);
      else if (act === 'mem-save') app.rcSaveMemory();
      else if (act === 'mem-recall') {
        app.rcMemoryJump(app.settings.rc.memory);
        if (!app.link.status.appConnected) {
          app.toast(
            'Memória do RC-505',
            app.settings.integration ? 'Abra o LoopForge para recordar uma memória.' : 'Integração desativada: ative para recordar memórias.',
            'warn',
          );
        }
      } else if (act === 'mem-slot' && Number.isInteger(slot)) app.rcMemoryJump(slot);
      else if (act === 'page') {
        const next = app.settings.rc.page === 1 ? 0 : 1;
        app.settings.rc.page = next;
        app.store.save();
        renderKnobs();
        app.rcSay(`KNOBS · ${RC_PAGES[next].title}`, 'info');
      } else if (act === 'track-rec') void onRecord(slot);
      else if (act === 'track-stop') void onStop(slot);
      else if (act === 'track-sel') onSelect(slot);
      else if (act === 'input-fx') void onInputFx((el.dataset.fx || 'filter') as RcMasterKey);
      else if (act === 'track-fx') void onTrackFx((el.dataset.fx || 'solo') as RcTrackFxKind);
      else if (act === 'tap') void onTap();
      else if (act === 'rhythm') void onRhythm();
      else if (act === 'loop') void onLoop();
      else if (act === 'all-start') void onTransport('play');
      else if (act === 'all-stop') void onTransport('stop');
    });

    renderKnobs();
  };

  /* -------------------------------------------------------------------- update */

  const setText = (selector: string, text: string) => {
    const el = root?.querySelector<HTMLElement>(selector);
    if (el && el.textContent !== text) el.textContent = text;
  };

  const update = () => {
    if (!root || !unit) return;
    const status = app.link.status;
    const state = status.state;
    const integration = app.settings.integration;
    const metro = app.audio.metronomeInfo();
    const online = status.appConnected && Boolean(state);
    const rc = app.settings.rc;
    const bank = rc.bank;
    const page = rc.page === 1 ? 1 : 0;
    const selected = state?.selectedTrack ?? -1;
    const selectedTrack = selected >= 0 ? state?.tracks[selected] : undefined;

    // Status pill
    const pill = root.querySelector<HTMLElement>('[data-rc-link]');
    if (pill) {
      const kind = !integration ? 'off' : !online ? (status.reachable ? 'idle' : 'off') : state?.tracks.some((track) => track.recording || track.armed) ? 'live' : 'ready';
      pill.className = `status-pill ${kind}`;
      setText(
        '[data-rc-link-text]',
        !integration ? 'MODO INDEPENDENTE' : online ? `LOOPFORGE${status.version ? ` v${status.version}` : ''}` : status.reachable ? 'PONTE OK' : 'SEM LINK',
      );
    }
    unit.classList.toggle('offline', !online);

    // Bank switch
    root.querySelectorAll<HTMLElement>('[data-rc-act="bank"]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bank === bank);
      btn.setAttribute('aria-pressed', String(btn.dataset.bank === bank));
    });

    // LCD
    setText('[data-lcd-bank]', `BANCO ${bank} · ${RC_PAGES[page].title}`);
    setText('[data-lcd-bpm]', online && state ? `${state.bpm.toFixed(1)} BPM` : '---.- BPM');
    setText('[data-lcd-loop]', online && state ? `LOOP ${state.loopBars}` : 'LOOP --');
    setText('[data-lcd-track]', !integration ? 'MODO INDEPENDENTE' : online && state ? `${selected + 1} · ${(selectedTrack?.name || `Loop ${selected + 1}`).toUpperCase()}` : 'SEM LINK');
    const lcdState = root.querySelector<HTMLElement>('[data-lcd-state]');
    if (lcdState) {
      let text = !integration ? 'LOCAL' : 'OFFLINE';
      let tone = !integration ? 'warn' : '';
      if (integration && online && state) {
        if (!selectedTrack) {
          text = '—';
        } else if (selectedTrack.recording) {
          text = 'GRAVANDO';
          tone = 'rec';
        } else if (selectedTrack.armed) {
          text = 'ARMADA';
          tone = 'warn';
        } else if (selectedTrack.muted) {
          text = 'MUDO';
          tone = 'warn';
        } else if (selectedTrack.hasAudio) {
          text = state.playing ? 'TOCANDO' : 'PRONTA';
          tone = 'ok';
        } else {
          text = 'VAZIA';
        }
      }
      if (lcdState.textContent !== text) lcdState.textContent = text;
      lcdState.className = `rc-lcd-state ${tone}`;
    }
    const mem = rc.memories[String(rc.memory)];
    setText('[data-lcd-mem]', `MEM ${pad2(rc.memory)} · ${mem ? 'SALVA' : 'VAZIA'}`);
    const pos = app.progressNow();
    setText(
      '[data-lcd-pos]',
      !integration
        ? metro.playing
          ? `${metro.bar}.${metro.beat + 1}`
          : '--'
        : online && state
          ? pos.countIn != null
            ? `CONTA ${pos.countIn}`
            : `${pos.bar}.${pos.beat}`
          : '--',
    );
    const notice = app.rcNotice && Date.now() - app.rcNotice.at < 5200 ? app.rcNotice : null;
    const msgEl = root.querySelector<HTMLElement>('[data-lcd-msg]');
    if (msgEl) {
      const noticeText = notice
        ? notice.text
        : !integration
          ? metro.playing
            ? `METRÔNOMO LOCAL · ${Math.round(metro.bpm)} BPM`
            : 'MODO INDEPENDENTE'
          : online
            ? state?.metronome
              ? 'METRÔNOMO LIGADO'
              : 'PRONTO'
            : 'ABRA O LOOPFORGE';
      if (msgEl.textContent !== noticeText) msgEl.textContent = noticeText;
      const tone: RcNoticeTone | 'idle' = notice ? notice.tone : 'idle';
      msgEl.className = `rc-lcd-msg ${tone}`;
    }

    // Memory picker + grid
    setText('[data-rc-mem-num]', pad2(rc.memory));
    const memState = root.querySelector<HTMLElement>('[data-rc-mem-state]');
    if (memState) {
      const text = mem ? 'SALVA' : 'VAZIA';
      if (memState.textContent !== text) memState.textContent = text;
      memState.classList.toggle('saved', Boolean(mem));
    }
    let savedCount = 0;
    for (let slot = 1; slot <= 99; slot++) {
      const cell = memCells[slot - 1];
      const entry = rc.memories[String(slot)];
      if (entry) savedCount += 1;
      if (!cell) continue;
      cell.classList.toggle('saved', Boolean(entry));
      cell.classList.toggle('current', slot === rc.memory);
      cell.classList.toggle('is-empty', !entry);
      const title = entry
        ? `MEM ${pad2(slot)} · ${entry.bpm.toFixed(0)} BPM · loop de ${entry.loopBars} compasso${entry.loopBars > 1 ? 's' : ''} · clique para recordar`
        : `Memória ${pad2(slot)} — vazia · selecione e use ENTER para salvar`;
      if (cell.title !== title) cell.title = title;
    }
    setText('[data-rc-mem-count]', `${savedCount} ${savedCount === 1 ? 'salva' : 'salvas'}`);

    // Strips
    for (let slot = 0; slot < strips.length; slot++) {
      const refs = strips[slot];
      const index = trackIndexForBank(bank, slot);
      const track = state?.tracks[index];
      const isSelected = online && selected === index;
      refs.root.classList.toggle('selected', isSelected);
      refs.root.classList.toggle('recording', Boolean(track?.recording));
      refs.root.classList.toggle('armed', Boolean(track?.armed));
      refs.root.classList.toggle('muted', Boolean(track?.muted));
      refs.root.classList.toggle('soloed', Boolean(track?.soloed));
      refs.root.classList.toggle('has-audio', Boolean(track?.hasAudio));
      refs.root.classList.toggle('playing', Boolean(online && state?.playing && track?.hasAudio && !track?.muted));
      const name = track?.name || `Loop ${index + 1}`;
      if (refs.name.textContent !== name) refs.name.textContent = name;
      const layers = track?.layers ?? 0;
      const idxText = track ? `LF ${index + 1} · ${layers ? `${layers} CAMADA${layers > 1 ? 'S' : ''}` : 'VAZIA'}` : `LF ${index + 1} · ${integration ? 'OFFLINE' : 'LOCAL'}`;
      if (refs.idx.textContent !== idxText) refs.idx.textContent = idxText;
      const peak = clamp((track?.peak ?? 0) * 1.35, 0, 1);
      refs.meter.style.width = `${online ? peak * 100 : 0}%`;
      refs.meter.classList.toggle('clip', peak > 0.95);
      refs.meter.classList.toggle('rec', Boolean(track?.recording));
      refs.rec.classList.toggle('on', Boolean(track?.recording || track?.armed));
      refs.rec.classList.toggle('blink', Boolean(track?.armed && !track?.recording));
      refs.rec.setAttribute('aria-pressed', String(Boolean(track?.recording || track?.armed)));
      refs.stop.classList.toggle('on', Boolean(track?.muted));
      refs.stop.setAttribute('aria-pressed', String(Boolean(track?.muted)));
      refs.sel.classList.toggle('on', isSelected);
      refs.sel.setAttribute('aria-pressed', String(isSelected));
      const flags: string[] = [];
      if (track?.recording) flags.push('<span class="rc-flag rec">REC</span>');
      else if (track?.armed) flags.push('<span class="rc-flag arm">ARM</span>');
      if (track?.muted) flags.push('<span class="rc-flag mute">MUTE</span>');
      if (track?.soloed) flags.push('<span class="rc-flag solo">SOLO</span>');
      if (online && track?.hasAudio && state?.playing && !track.muted) flags.push('<span class="rc-flag play">PLAY</span>');
      const flagHtml = flags.join('');
      if (refs.flags.dataset.sig !== flagHtml) {
        refs.flags.dataset.sig = flagHtml;
        refs.flags.innerHTML = flagHtml || '<span class="rc-flag idle">—</span>';
      }
      const volume = track?.volume ?? 0.8;
      applyFader(refs.fader, clamp(volume / 1.2, 0, 1), track ? fmtPct(volume, 0) : '—');
    }

    // Track FX + input FX buttons
    const fxTarget = root.querySelector<HTMLElement>('[data-rc-fx-target]');
    if (fxTarget) fxTarget.textContent = !integration ? 'MODO LOCAL' : online && state ? `FAIXA ${selected + 1}` : 'SEM LINK';
    root.querySelectorAll<HTMLElement>('[data-rc-act="input-fx"]').forEach((btn) => {
      const key = btn.dataset.fx as RcMasterKey;
      const value = state ? Number(state.master[key]) || 0 : 0;
      const active = key === 'filter' ? value < 0.985 : value > 0.02;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.title = `INPUT FX ${btn.querySelector('.fx-slot')?.textContent || ''} · ${btn.querySelector('.fx-name')?.textContent || ''} — ${active ? 'ligado' : 'desligado'}`;
    });
    root.querySelectorAll<HTMLElement>('[data-rc-act="track-fx"]').forEach((btn) => {
      const kind = btn.dataset.fx as RcTrackFxKind;
      let active = false;
      if (online && selectedTrack) {
        if (kind === 'reverb') active = selectedTrack.sendReverb > 0.05;
        else if (kind === 'delay') active = selectedTrack.sendDelay > 0.05;
        else if (kind === 'solo') active = selectedTrack.soloed;
        else if (kind === 'reverse') {
          if (now() < reverseFlashUntil && reverseFlashTrack === selected) active = true;
          btn.classList.toggle('flash', active);
        }
      }
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Knobs page
    setText('[data-rc-page-title]', RC_PAGES[page].title);
    if (knobsPage !== page) renderKnobs();
    else updateKnobs();

    // Transport / utility buttons
    const startBtn = root.querySelector<HTMLElement>('[data-rc-act="all-start"]');
    const stopBtn = root.querySelector<HTMLElement>('[data-rc-act="all-stop"]');
    const transportPlaying = integration ? Boolean(online && state?.playing) : metro.playing;
    startBtn?.classList.toggle('on', transportPlaying);
    stopBtn?.classList.toggle('on', integration ? Boolean(online && state && !state.playing) : !metro.playing);
    root.querySelector<HTMLElement>('[data-led="rhythm"]')?.classList.toggle('on', integration ? Boolean(online && state?.metronome) : metro.playing);
    root.querySelector<HTMLElement>('[data-led="tap"]')?.classList.toggle('on', now() < tapFlashUntil);
    setText('[data-rc-loop]', integration ? (online && state ? `${state.loopBars} COMP` : '—') : 'LOCAL');

    // Master meter + fader
    const masterMeter = root.querySelector<HTMLElement>('[data-rc-master-meter] i');
    if (masterMeter) {
      const peak = clamp((state?.master.peak ?? 0) * 1.35, 0, 1);
      masterMeter.style.width = `${online ? peak * 100 : 0}%`;
      masterMeter.classList.toggle('clip', peak > 0.95);
    }
    const masterEl = root.querySelector<HTMLElement>('[data-fader="master"]');
    if (masterEl) {
      const volume = state?.master.volume ?? 0.9;
      applyFader(masterEl, clamp(volume, 0, 1), online ? fmtPct(volume, 0) : '—');
    }
  };

  const tick = () => {
    const notice = app.rcNotice;
    if (notice && Date.now() - notice.at > 5200) {
      app.rcNotice = null;
      update();
    }
    if (reverseFlashUntil && now() > reverseFlashUntil + 80) {
      reverseFlashUntil = 0;
      reverseFlashTrack = -1;
      update();
    }
  };

  return { mount, update, tick };
}
