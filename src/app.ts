import { APP_VERSION, LinkClient } from './core/link';
import { bankForTrack, captureMemory, trackIndexForBank } from './core/rc505';
import { DeskAudio, getPreset } from './core/synth';
import { DeskStore } from './store';
import type { DeskSettings, LinkState, LinkStatus, RcMemory, ViewId } from './types';
import { clamp, downloadBlob, escapeHtml as esc, isEditableTarget, todayStamp } from './util';
import { icon, type IconName } from './ui/kit';
import { confirmModalHtml, helpModalHtml, promptModalHtml, settingsModalHtml } from './ui/modals';
import type { DeskView, ViewFactory } from './ui/types';
import { createLaunchView } from './views/launch';
import { createLumiView } from './views/lumi';
import { createMesaView } from './views/mesa';
import { createRcView } from './views/rc505';
import './styles.css';

const VIEW_META: Array<{ id: ViewId; label: string; sub: string; icon: IconName }> = [
  { id: 'mesa', label: 'MESA', sub: 'visão geral', icon: 'mesa' },
  { id: 'rc505', label: 'RC-505', sub: 'loopstation', icon: 'rc505' },
  { id: 'lumi', label: 'LUMI KEYS', sub: '2× 4D touch', icon: 'lumi' },
  { id: 'launch', label: 'LAUNCH XL', sub: 'controlador', icon: 'launch' },
];

const VIEW_ORDER: ViewId[] = VIEW_META.map((view) => view.id);

const VIEW_FACTORIES: Record<ViewId, ViewFactory> = {
  mesa: createMesaView,
  rc505: createRcView,
  lumi: createLumiView,
  launch: createLaunchView,
};

export interface DeskPosition {
  bar: number;
  beat: number;
  phase: number;
  countIn: number | null;
}

export interface MidiLogEntry {
  at: number;
  text: string;
}

export type RcNoticeTone = 'info' | 'ok' | 'warn' | 'error';

type ModalState =
  | { kind: 'help' }
  | { kind: 'settings' }
  | {
      kind: 'prompt';
      title: string;
      message: string;
      value: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: (value: string) => void | Promise<void>;
    }
  | {
      kind: 'confirm';
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => void | Promise<void>;
    };

interface QueuedParam {
  name: string;
  payload: Record<string, unknown>;
  timer: number;
}

export class DeskApp {
  readonly root: HTMLElement;
  readonly store = new DeskStore();
  readonly link = new LinkClient();
  readonly audio: DeskAudio;

  view: DeskView | null = null;
  midiLog: MidiLogEntry[] = [];
  rcNotice: { text: string; tone: RcNoticeTone; at: number } | null = null;

  version = APP_VERSION;
  platform = 'navegador';
  started = false;

  private powering = false;
  private topbar!: HTMLElement;
  private rail!: HTMLElement;
  private viewsEl!: HTMLElement;
  private statusbar!: HTMLElement;
  private modalRoot!: HTMLElement;
  private toastRoot!: HTMLElement;
  private frame = 0;
  private lastStatusAt = 0;
  private lastStateAt = 0;
  private lastLinkSig = '';
  private lastToastAt = 0;
  private lastErrorShown = '';
  private modal: ModalState | null = null;
  private lastModalFocus: HTMLElement | null = null;
  private paramQueue = new Map<string, QueuedParam>();
  private taps: number[] = [];

  constructor() {
    const root = document.getElementById('app');
    if (!root) throw new Error('Elemento #app não encontrado.');
    this.root = root;
    const units = this.store.settings.lumi.units;
    this.audio = new DeskAudio([units[0].preset, units[1].preset]);
    this.audio.onStreamFrame = (frame) => this.link.sendFrame(frame);
    this.link.setEnabled(this.settings.integration);
  }

  get settings(): DeskSettings {
    return this.store.settings;
  }

  get state(): LinkState | null {
    return this.link.status.state;
  }

  get connected(): boolean {
    return this.link.status.appConnected && Boolean(this.link.status.state);
  }

  get modalOpen(): boolean {
    return Boolean(this.modal);
  }

  /* ------------------------------------------------------------------ mount */

  mount() {
    this.root.innerHTML =
      this.bootHtml() +
      `
      <div class="app-shell">
        <header class="topbar" id="topbar"></header>
        <div class="shell-body">
          <nav class="rail" id="rail" aria-label="Telas do DeskForge"></nav>
          <main class="views" id="views"></main>
        </div>
        <footer class="statusbar" id="statusbar"></footer>
      </div>
      <div id="modal-root"></div>
      <div id="toast-root" class="toast-root" aria-live="polite"></div>
    `;
    this.topbar = this.root.querySelector('#topbar')!;
    this.rail = this.root.querySelector('#rail')!;
    this.viewsEl = this.root.querySelector('#views')!;
    this.statusbar = this.root.querySelector('#statusbar')!;
    this.modalRoot = this.root.querySelector('#modal-root')!;
    this.toastRoot = this.root.querySelector('#toast-root')!;

    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('input', this.onInput);
    this.root.addEventListener('change', this.onChange);
    this.root.addEventListener('submit', this.onSubmit);
    window.addEventListener('keydown', this.onGlobalKey, true);
    window.addEventListener('beforeunload', () => {
      this.store.save(true);
      this.link.dispose();
      this.audio.dispose();
    });

    this.configureLink();
    this.renderChrome();

    if (window.deskforge) {
      window.deskforge
        .getInfo()
        .then((info) => {
          this.version = info.version || APP_VERSION;
          this.platform = info.platform || 'desktop';
          const bootVersion = this.root.querySelector('[data-boot-version]');
          if (bootVersion) bootVersion.textContent = `v${this.version}`;
          if (this.store.settings.alwaysOnTop) {
            window.deskforge?.setAlwaysOnTop(true).catch(() => {
              /* noop */
            });
          }
        })
        .catch(() => {
          /* mantém padrões do navegador */
        });
    }
    this.frame = requestAnimationFrame(this.loop);
  }

  private bootHtml(): string {
    return `<div class="boot-screen" id="boot-screen">
      <div class="boot-grid-bg"></div>
      <div class="boot-scan"></div>
      <div class="boot-card">
        <div class="boot-tag"><span class="boot-led"></span> FORGE FAMILY · MESA DE CONTROLADORES</div>
        <div class="boot-logo">DESK<span>FORGE</span></div>
        <p class="boot-kicker">RC-505MKII · 2× LUMI KEYS · LAUNCH CONTROL XL</p>
        <h1>Seus aparelhos.<br><em>Um só fluxo.</em></h1>
        <p class="boot-copy">Simule o loopstation, os dois teclados 4D e o controlador de 8 canais numa mesa só — com o som das LUMI indo direto para o LoopForge pelo link local, ou tocando sozinho no modo independente. Tudo offline, sem plugins, sem nuvem.</p>
        <button class="power-button" data-action="power" type="button">
          ${icon('power', 22)}
          <span>LIGAR DESKFORGE</span>
          <small>clique para liberar o áudio e conectar ao LoopForge</small>
        </button>
        <ul class="boot-features">
          <li><b>01</b><span>BOSS RC-505MKII · 5 faixas e 99 memórias</span></li>
          <li><b>02</b><span>2× ROLI LUMI Keys / Piano M · 48 teclas 4D</span></li>
          <li><b>03</b><span>Novation Launch Control XL · 8 canais</span></li>
          <li><b>04</b><span>PCM local direto para o LoopForge</span></li>
        </ul>
        <div class="boot-foot"><span>FUNCIONA OFFLINE</span><span data-boot-version>v${esc(APP_VERSION)}</span><span>AGPL-3.0</span></div>
      </div>
    </div>`;
  }

  private configureLink() {
    this.link.onStatus = (status) => this.handleLinkStatus(status);
    this.link.onState = (state) => this.handleLinkState(state);
    this.link.onStreamWanted = (wanted) => {
      if (!this.started) return;
      if (wanted) this.audio.enableStream();
      else this.audio.disableStream();
    };
  }

  /* ------------------------------------------------------------------- loop */

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    if (!this.started) return;
    this.view?.tick?.(now);
    if (now - this.lastStatusAt >= 90) {
      this.lastStatusAt = now;
      this.updateStatus(now);
    }
  };

  /* ------------------------------------------------------------------- boot */

  private async powerOn() {
    if (this.started || this.powering) return;
    this.powering = true;
    const button = this.root.querySelector<HTMLButtonElement>('[data-action="power"]');
    if (button) {
      button.disabled = true;
      button.classList.add('loading');
      const span = button.querySelector('span');
      if (span) span.textContent = 'LIGANDO…';
    }
    try {
      this.syncLumiAudio();
      await this.audio.init();
      this.syncLumiAudio();
      this.configureLink();
      this.link.setEnabled(this.settings.integration);
      this.link.setStreamEnabled(true);
      this.link.start();
      this.started = true;
      this.powering = false;
      document.body.classList.add('is-on');
      this.renderChrome();
      this.renderView();
      const info = window.deskforge ? await window.deskforge.getInfo().catch(() => null) : null;
      if (info) {
        this.version = info.version || this.version;
        this.platform = info.platform || this.platform;
      }
      const memCount = Object.keys(this.store.settings.rc.memories).length;
      this.toast('DeskForge ligado', memCount ? `${memCount} memória${memCount > 1 ? 's' : ''} do RC-505 disponível${memCount > 1 ? 'eis' : ''} · procurando o LoopForge.` : 'Mesa pronta. Procurando o LoopForge…', 'ok');
    } catch (error: any) {
      this.powering = false;
      if (button) {
        button.disabled = false;
        button.classList.remove('loading');
        const span = button.querySelector('span');
        if (span) span.textContent = 'LIGAR DESKFORGE';
      }
      this.toast('Não foi possível ligar o áudio', error?.message || String(error), 'error');
      console.error(error);
    }
  }

  /* ----------------------------------------------------------------- chrome */

  private renderChrome() {
    this.renderTopbar();
    this.renderRail();
    this.renderStatusbar();
    this.updateStatus(performance.now());
  }

  private renderTopbar() {
    const desktop = Boolean(window.deskforge);
    this.topbar.innerHTML = `
      <button class="brand" type="button" data-action="view:mesa" title="DeskForge — Mesa de controladores">
        <span class="brand-mark"><i></i><i></i><i></i></span>
        <span class="brand-word">DESK<em>FORGE</em></span>
      </button>
      <div class="transport-bar" aria-label="${this.settings.integration ? 'Transporte do LoopForge' : 'Transporte local do DeskForge'}">
        <button class="transport-btn" type="button" data-action="transport-toggle" data-transport-btn title="${this.settings.integration ? 'Tocar / parar o LoopForge (Espaço)' : 'Ligar / parar o metrônomo local (Espaço)'}">
          <span class="tp-icon tp-play">${icon('play', 15)}</span>
          <span class="tp-icon tp-stop">${icon('stop', 15)}</span>
          <span data-transport-label>PLAY</span>
        </button>
        <div class="tempo-box">
          <button class="tempo-step" type="button" data-action="bpm-step" data-delta="-1" aria-label="Diminuir BPM">−</button>
          <button class="tempo-read" type="button" data-action="bpm-edit" title="Definir BPM (clique)">
            <strong data-bpm>—</strong><small>BPM</small>
          </button>
          <button class="tempo-step" type="button" data-action="bpm-step" data-delta="1" aria-label="Aumentar BPM">+</button>
        </div>
        <div class="position-box" title="${this.settings.integration ? 'Posição no loop do LoopForge' : 'Posição no metrônomo local'}">
          <span class="pos-bar" data-pos>—</span>
          <span class="pos-track"><i data-progress></i></span>
          <span class="pos-loop" data-loop>—</span>
        </div>
      </div>
      <div class="topbar-right">
        <button class="monitor-btn" type="button" data-action="monitor-toggle" data-monitor-btn title="Ouvir o sintetizador das LUMI neste computador">
          ${icon('volume', 15)}<span>OUVIR</span><i class="monitor-led"></i>
        </button>
        <button class="link-chip off" type="button" data-action="integration-toggle" data-link-chip title="Integração com o LoopForge (clique para ligar/desligar)">
          <i></i><span data-link-label>SEM LINK</span>
        </button>
        <button class="icon-btn" type="button" data-action="help" title="Ajuda rápida">${icon('help', 18)}</button>
        <button class="icon-btn" type="button" data-action="settings" title="Ajustes">${icon('sliders', 18)}</button>
        ${
          desktop
            ? `<div class="window-controls">
          <button class="win-btn" type="button" data-action="window-min" aria-label="Minimizar">${icon('minimize', 16)}</button>
          <button class="win-btn" type="button" data-action="window-max" aria-label="Maximizar">${icon('maximize', 14)}</button>
          <button class="win-btn close" type="button" data-action="window-close" aria-label="Fechar">${icon('close', 16)}</button>
        </div>`
            : ''
        }
      </div>`;
  }

  private renderRail() {
    this.rail.innerHTML = `
      <div class="rail-top">${VIEW_META.map(
        (view, index) => `<button class="rail-btn ${this.settings.view === view.id ? 'active' : ''}" type="button" data-action="view:${view.id}" data-view="${view.id}">
          <span class="rail-icon">${icon(view.icon, 20)}</span>
          <span class="rail-label"><strong>${view.label}</strong><small>${view.sub}</small></span>
          <span class="rail-fkey">F${index + 1}</span>
        </button>`,
      ).join('')}</div>
      <div class="rail-bottom">
        <div class="rail-master">
          <span>SAÍDA LUMI</span>
          <div class="mini-meter"><i data-vu></i></div>
        </div>
        <div class="rail-voices" data-rail-voices>0 VOZES</div>
        <div class="rail-panic"><button type="button" data-action="panic" title="Cortar todas as notas (Esc)">${icon('power', 18)}<span>PÂNICO</span></button></div>
      </div>`;
  }

  private renderStatusbar() {
    this.statusbar.innerHTML = `
      <div class="status-left">
        <span class="status-item" data-status-bridge>${icon('link', 13)} <span data-status-bridge-text>SEM LINK</span></span>
        <span class="status-item" data-status-stream>${icon('wave', 13)} <span data-status-stream-text>SEM STREAM</span></span>
      </div>
      <div class="status-hint">F1–F4 trocam a tela · ESPAÇO toca/pausa · ESC pânico · arraste knobs e faders (duplo clique zera)</div>
      <div class="status-right">
        <span class="status-item" data-status-voices>0 VOZES</span>
        <span class="status-item" data-status-rate>— kHz</span>
        <span class="status-item" data-status-version>v${esc(APP_VERSION)}</span>
      </div>`;
  }

  /* -------------------------------------------------------------- posição */

  progressNow(): DeskPosition {
    const state = this.state;
    if (!state) return { bar: 1, beat: 1, phase: 0, countIn: null };
    const base = state.position;
    if (!state.playing || base.countIn != null) {
      return { bar: base.bar || 1, beat: base.beat || 1, phase: base.phase || 0, countIn: base.countIn ?? null };
    }
    const dt = Math.max(0, (performance.now() - this.lastStateAt) / 1000);
    const loopDuration = state.loopDuration > 0 ? state.loopDuration : (state.bpm / 60) * state.beatsPerBar * state.loopBars;
    if (dt <= 0 || loopDuration <= 0) {
      return { bar: base.bar || 1, beat: base.beat || 1, phase: base.phase || 0, countIn: null };
    }
    const beatsPerBar = state.beatsPerBar || 4;
    const phase = (((base.phase || 0) + dt / loopDuration) % 1 + 1) % 1;
    const totalBeats = (Math.max(0, (base.bar || 1) - 1) * beatsPerBar + Math.max(0, (base.beat || 1) - 1)) + dt * (state.bpm / 60);
    return {
      bar: Math.floor(totalBeats / beatsPerBar) + 1,
      beat: Math.floor(totalBeats % beatsPerBar) + 1,
      phase,
      countIn: null,
    };
  }

  /* --------------------------------------------------------------- status */

  updateStatus(now = performance.now()) {
    if (!this.started) return;
    const integration = this.settings.integration;
    const status = this.link.status;
    const state = integration ? status.state : null;
    const metro = this.audio.metronomeInfo();
    const pos = this.progressNow();

    const transportBtn = this.topbar.querySelector<HTMLElement>('[data-transport-btn]');
    if (transportBtn) {
      const playing = integration ? Boolean(state?.playing) : metro.playing;
      transportBtn.classList.toggle('playing', playing);
      const label = transportBtn.querySelector<HTMLElement>('[data-transport-label]');
      if (label) label.textContent = playing ? 'STOP' : 'PLAY';
    }
    const setText = (selector: string, text: string) => {
      const el = this.root.querySelector<HTMLElement>(selector);
      if (el && el.textContent !== text) el.textContent = text;
    };
    setText('[data-bpm]', integration ? (state ? String(Math.round(state.bpm)) : '—') : String(Math.round(this.settings.localBpm)));
    setText('[data-loop]', integration ? (state ? `${state.loopBars} COMP` : '—') : 'LOCAL');
    if (!integration) {
      setText('[data-pos]', metro.playing ? `B${metro.beat + 1}` : 'PARADO');
    } else if (!state) setText('[data-pos]', '—');
    else if (pos.countIn != null) setText('[data-pos]', `CONTA ${pos.countIn}`);
    else setText('[data-pos]', `${pos.bar}.${pos.beat}`);
    const progress = this.root.querySelector<HTMLElement>('[data-progress]');
    if (progress) {
      const fill = integration
        ? state?.playing && pos.countIn == null
          ? clamp(pos.phase, 0, 1) * 100
          : 0
        : metro.playing
          ? clamp(metro.phase, 0, 1) * 100
          : 0;
      progress.style.width = `${fill}%`;
    }

    const monitorBtn = this.topbar.querySelector<HTMLElement>('[data-monitor-btn]');
    if (monitorBtn) {
      monitorBtn.classList.toggle('on', this.settings.lumi.monitor);
      monitorBtn.setAttribute('aria-pressed', String(this.settings.lumi.monitor));
    }

    const chip = this.topbar.querySelector<HTMLElement>('[data-link-chip]');
    if (chip) {
      const live = integration && status.streaming;
      const ready = integration && !live && status.appConnected;
      const idle = integration && !live && !ready && status.reachable;
      chip.classList.toggle('live', live);
      chip.classList.toggle('ready', ready);
      chip.classList.toggle('idle', idle);
      chip.classList.toggle('off', !live && !ready && !idle);
      const text = chip.querySelector<HTMLElement>('[data-link-label]');
      const label = !integration
        ? 'INTEGRAÇÃO OFF'
        : live
          ? 'AO VIVO'
          : status.appConnected
            ? 'CONECTADO'
            : status.reachable
              ? 'PONTE OK'
              : 'SEM LINK';
      if (text && text.textContent !== label) text.textContent = label;
      chip.setAttribute('aria-pressed', String(integration));
      chip.title = integration ? 'Integração com o LoopForge ligada (clique para desligar)' : 'Integração com o LoopForge desligada (clique para ligar)';
    }

    const bridgeText = !integration
      ? 'MODO INDEPENDENTE · INTEGRAÇÃO OFF'
      : status.appConnected
        ? `PONTE OK · LOOPFORGE ${status.version ? `v${status.version}` : ''}`.trim()
        : status.reachable
          ? 'PONTE OK · ABRA O LOOPFORGE'
          : 'SEM LINK · ABRA O LOOPFORGE';
    setText('[data-status-bridge-text]', bridgeText);
    const streamText = !integration
      ? metro.playing
        ? `METRÔNOMO ${Math.round(metro.bpm)} BPM`
        : 'SEM STREAM'
      : status.streaming
        ? `${(this.audio.sampleRate / 1000).toFixed(1)} kHz · ${Math.round(status.bytesPerSecond / 1024)} kB/s`
        : status.appConnected
          ? 'PCM PARADO'
          : 'SEM STREAM';
    setText('[data-status-stream-text]', streamText);
    const voices = this.audio.activeVoiceCount(0) + this.audio.activeVoiceCount(1);
    setText('[data-status-voices]', `${voices} VOZ${voices === 1 ? 'EM' : 'ES'}`);
    setText('[data-rail-voices]', `${voices} VOZ${voices === 1 ? 'EM' : 'ES'}`);
    setText('[data-status-rate]', `${(this.audio.sampleRate / 1000).toFixed(1)} kHz`);
    setText('[data-status-version]', `v${this.version}`);

    const meter = this.audio.getMeter();
    const level = clamp(meter.peak * 1.15, 0, 1);
    this.root.querySelectorAll<HTMLElement>('[data-vu]').forEach((el) => {
      el.style.setProperty('--level', `${level * 100}%`);
      el.classList.toggle('clip', level > 0.96);
    });
  }

  /* -------------------------------------------------------------- handlers */

  private handleLinkState(state: LinkState) {
    this.lastStateAt = performance.now();
    this.audio.setTempo(state.bpm);
    this.rcBankFollow(state.selectedTrack);
    this.view?.update();
  }

  private handleLinkStatus(status: LinkStatus) {
    const sig = `${status.reachable}|${status.appConnected}|${status.streaming}`;
    if (sig !== this.lastLinkSig) {
      this.lastLinkSig = sig;
      this.view?.update();
    }
    if (status.lastError && status.lastError !== this.lastErrorShown) {
      this.lastErrorShown = status.lastError;
      this.toast('Link do LoopForge', status.lastError, 'warn');
    }
    if (this.started) this.updateStatus(performance.now());
  }

  /* ----------------------------------------------------------------- views */

  setView(view: ViewId) {
    if (!VIEW_ORDER.includes(view)) return;
    if (this.settings.view === view && this.view) return;
    this.settings.view = view;
    this.store.save();
    this.closeModal();
    this.renderRail();
    if (!this.started) return;
    this.renderView();
  }

  private renderView() {
    if (!this.started) return;
    this.view?.destroy?.();
    this.view = null;
    const factory = VIEW_FACTORIES[this.settings.view] ?? createMesaView;
    try {
      const instance = factory(this);
      this.view = instance;
      this.viewsEl.innerHTML = '';
      this.viewsEl.scrollTop = 0;
      instance.mount(this.viewsEl);
      instance.update();
    } catch (error: any) {
      console.error('Falha ao montar a tela', error);
      this.viewsEl.innerHTML = `<div class="panel view-error"><h2>Não foi possível abrir esta tela</h2><p class="muted">${esc(error?.message || String(error))}</p></div>`;
    }
    this.updateStatus(performance.now());
  }

  /* ------------------------------------------------------------- comandos */

  /** Envia um comando ao LoopForge; mostra um toast de erro e devolve null em caso de falha. */
  async cmd<T = unknown>(
    name: string,
    payload: Record<string, unknown> = {},
    options: { quiet?: boolean; errorTitle?: string } = {},
  ): Promise<T | null> {
    try {
      return await this.link.command<T>(name, payload);
    } catch (error: any) {
      if (!options.quiet) this.toast(options.errorTitle || 'LoopForge', error?.message || String(error), 'error');
      return null;
    }
  }

  /** Fila com throttle para knobs/faders: envia no máximo um comando por ~45 ms e garante o valor final. */
  queueCmd(key: string, name: string, payload: Record<string, unknown>, final = false) {
    if (!this.link.status.appConnected) return;
    const existing = this.paramQueue.get(key);
    if (final) {
      if (existing) {
        window.clearTimeout(existing.timer);
        this.paramQueue.delete(key);
      }
      void this.cmd(name, payload, { quiet: true });
      return;
    }
    if (existing) {
      existing.name = name;
      existing.payload = payload;
      return;
    }
    const timer = window.setTimeout(() => {
      const item = this.paramQueue.get(key);
      if (!item) return;
      this.paramQueue.delete(key);
      void this.cmd(item.name, item.payload, { quiet: true });
    }, 45);
    this.paramQueue.set(key, { name, payload, timer });
  }

  private requireLink(action = 'Esta ação'): boolean {
    if (this.link.status.appConnected) return true;
    if (!this.settings.integration) {
      this.toast('Modo independente', `${action} precisa da integração com o LoopForge. Ative no topo da tela ou nos Ajustes.`, 'warn');
    } else {
      this.toast('LoopForge fechado', `${action} precisa do LoopForge aberto e conectado.`, 'warn');
    }
    return false;
  }

  async transport(action: 'toggle' | 'play' | 'stop') {
    if (!this.settings.integration) {
      this.localTransport(action);
      return;
    }
    if (!this.requireLink('O transporte')) return;
    const state = this.state;
    const next = action === 'toggle' ? (state?.playing ? 'stop' : 'play') : action;
    const result = await this.cmd(next === 'play' ? 'transport.play' : 'transport.stop');
    if (result) this.updateStatus(performance.now());
  }

  /** Transporte local: metrônomo do modo independente. */
  localTransport(action: 'toggle' | 'play' | 'stop') {
    const playing = this.audio.metronomePlaying;
    const next = action === 'toggle' ? !playing : action === 'play';
    if (next) this.audio.startMetronome(this.settings.localBpm, 4);
    else this.audio.stopMetronome();
    this.updateStatus(performance.now());
  }

  /** Tap tempo local (modo independente). */
  localTap() {
    const now = performance.now();
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2200) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 6) this.taps.shift();
    if (this.taps.length < 2) return;
    const intervals = this.taps.slice(1).map((t, index) => t - this.taps[index]);
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    if (!Number.isFinite(avg) || avg < 200) return;
    const bpm = clamp(60000 / avg, 40, 300);
    this.settings.localBpm = Math.round(bpm * 10) / 10;
    this.audio.setMetronomeTempo(this.settings.localBpm);
    this.store.save();
    this.toast('Tap tempo', `${Math.round(this.settings.localBpm)} BPM · metrônomo local`, 'info');
    this.updateStatus(performance.now());
  }

  async bpmStep(delta: number) {
    if (!this.settings.integration) {
      this.settings.localBpm = clamp(Math.round(this.settings.localBpm + delta), 40, 300);
      this.audio.setMetronomeTempo(this.settings.localBpm);
      this.store.save();
      this.updateStatus(performance.now());
      return;
    }
    if (!this.requireLink('Mudar o BPM')) return;
    const state = this.state;
    if (!state) return;
    const target = clamp(Math.round(state.bpm + delta), 40, 300);
    if (target === Math.round(state.bpm)) return;
    await this.cmd('transport.setBpm', { bpm: target });
  }

  private bpmEdit() {
    if (!this.settings.integration) {
      this.prompt('Definir BPM local', 'Andamento do metrônomo do DeskForge no modo independente (40 a 300 BPM).', String(Math.round(this.settings.localBpm)), 'APLICAR', (value) => {
        const bpm = Number(String(value).trim().replace(',', '.'));
        if (!Number.isFinite(bpm) || bpm < 40 || bpm > 300) {
          this.toast('BPM inválido', 'Use um número entre 40 e 300.', 'warn');
          return;
        }
        this.settings.localBpm = Math.round(bpm * 10) / 10;
        this.audio.setMetronomeTempo(this.settings.localBpm);
        this.store.save();
        this.toast('Andamento local', `${Math.round(bpm)} BPM`, 'ok');
        this.updateStatus(performance.now());
      });
      return;
    }
    if (!this.requireLink('Definir o BPM')) return;
    const state = this.state;
    if (!state) return;
    this.prompt('Definir BPM', 'Digite o andamento desejado (40 a 300 BPM). O LoopForge reinicia a reprodução ao mudar o BPM.', String(Math.round(state.bpm)), 'APLICAR', async (value) => {
      const bpm = Number(String(value).trim().replace(',', '.'));
      if (!Number.isFinite(bpm) || bpm < 40 || bpm > 300) {
        this.toast('BPM inválido', 'Use um número entre 40 e 300.', 'warn');
        return;
      }
      const result = await this.cmd('transport.setBpm', { bpm: Math.round(bpm * 100) / 100 });
      if (result) this.toast('Andamento', `${Math.round(bpm)} BPM`, 'ok');
    });
  }

  /** Mantém o banco do RC coerente com a faixa selecionada na mesa. */
  private rcBankFollow(index: number) {
    const current = this.settings.rc.bank;
    const next = bankForTrack(index, current);
    if (next !== current) {
      this.settings.rc.bank = next;
      this.store.save();
    }
  }

  bankContains(bank: 'A' | 'B', index: number): boolean {
    return bank === 'B' ? index >= 3 && index <= 7 : index >= 0 && index <= 4;
  }

  async selectTrack(index: number, options: { quiet?: boolean } = {}) {
    if (!Number.isInteger(index) || index < 0 || index > 7) return;
    const current = this.settings.rc.bank;
    const next = bankForTrack(index, current);
    if (next !== current) {
      this.settings.rc.bank = next;
      this.store.save();
    }
    if (!this.link.status.appConnected) {
      if (!options.quiet) {
        if (!this.settings.integration) this.toast('Modo independente', 'Ative a integração para selecionar faixas do LoopForge.', 'warn');
        else this.toast('LoopForge fechado', 'Abrir o LoopForge para selecionar faixas.', 'warn');
      }
      this.view?.update();
      return;
    }
    const result = await this.link.command('track.select', { index }).catch((error: any) => {
      if (!options.quiet) this.toast('Faixa', error?.message || String(error), 'error');
      return null;
    });
    if (result) this.view?.update();
  }

  async switchBank(bank: 'A' | 'B') {
    if (this.settings.rc.bank === bank) return;
    this.settings.rc.bank = bank;
    this.store.save();
    const selected = this.state?.selectedTrack ?? 0;
    if (this.state && !this.bankContains(bank, selected)) {
      await this.selectTrack(trackIndexForBank(bank, 0), { quiet: true });
    }
    this.view?.update();
  }

  /* ------------------------------------------------------------- memórias */

  private async recallMemory(slot: number, announce = true) {
    const memory: RcMemory | undefined = this.settings.rc.memories[String(slot)];
    if (!memory) {
      this.rcSay(`MEM ${String(slot).padStart(2, '0')} · VAZIA`, 'info');
      return;
    }
    if (!this.link.status.appConnected || !this.state) {
      this.rcSay(`MEM ${String(slot).padStart(2, '0')} · ${this.settings.integration ? 'SEM LINK' : 'MODO LOCAL'}`, 'warn');
      if (announce) {
        this.toast(
          'Memória do RC-505',
          this.settings.integration
            ? 'Abra o LoopForge para recordar uma memória.'
            : 'A integração está desativada: ative para recordar memórias no LoopForge.',
          'warn',
        );
      }
      return;
    }
    const st = this.state;
    const params = ['volume', 'pan', 'low', 'mid', 'high', 'sendReverb', 'sendDelay'] as const;
    let sent = 0;
    const send = async (name: string, payload: Record<string, unknown>) => {
      const result = await this.cmd(name, payload, { quiet: true });
      if (result) sent += 1;
    };
    for (let index = 0; index < 8; index++) {
      const track = st.tracks[index];
      const saved = memory.tracks[index];
      if (!track || !saved) continue;
      for (const param of params) {
        if (Math.abs(Number(track[param]) - Number(saved[param])) > 0.005) {
          await send('track.set', { index, param, value: saved[param] });
        }
      }
      if (track.muted !== saved.mute) await send('track.set', { index, param: 'mute', value: saved.mute });
      if (track.soloed !== saved.solo) await send('track.set', { index, param: 'solo', value: saved.solo });
    }
    const masterKeys = ['filter', 'drive', 'reverb', 'delay', 'volume'] as const;
    for (const param of masterKeys) {
      if (Math.abs(st.master[param] - memory.master[param]) > 0.005) {
        await send('master.set', { param, value: memory.master[param] });
      }
    }
    const busy = st.tracks.some((track) => track.recording || track.armed);
    if (!busy && Math.abs(st.bpm - memory.bpm) > 0.01) {
      await send('transport.setBpm', { bpm: memory.bpm });
    }
    const hasLayers = st.tracks.some((track) => track.layers > 0);
    if (!busy && !hasLayers && st.loopBars !== memory.loopBars) {
      await send('transport.setLoopBars', { bars: memory.loopBars });
    }
    if (st.metronome !== memory.metronome) {
      await send('transport.setMetronome', { on: memory.metronome });
    }
    this.rcSay(`MEM ${String(slot).padStart(2, '0')} · RECORDADA`, 'ok');
    if (announce) {
      this.toast('Memória recordada', `MEM ${String(slot).padStart(2, '0')} · ${sent} ajuste${sent === 1 ? '' : 's'} aplicado${sent === 1 ? '' : 's'} no LoopForge.`, 'ok');
    }
    this.view?.update();
  }

  rcMemoryJump(slot: number) {
    const target = clamp(Math.round(slot), 1, 99);
    this.settings.rc.memory = target;
    this.store.save();
    this.view?.update();
    void this.recallMemory(target);
  }

  rcMemoryStep(delta: number) {
    const current = this.settings.rc.memory;
    let next = current + delta;
    if (next < 1) next = 99;
    if (next > 99) next = 1;
    this.rcMemoryJump(next);
  }

  rcSaveMemory() {
    const slot = this.settings.rc.memory;
    const state = this.state;
    if (!this.link.status.appConnected || !state) {
      this.toast(
        'Memória do RC-505',
        this.settings.integration ? 'Conecte o LoopForge para salvar a mesa atual.' : 'A integração está desativada: ative para salvar a mesa do LoopForge.',
        'warn',
      );
      this.rcSay(this.settings.integration ? 'SEM LINK · NÃO SALVA' : 'MODO LOCAL · NÃO SALVA', 'warn');
      return;
    }
    this.settings.rc.memories[String(slot)] = captureMemory(state, slot);
    this.store.save(true);
    this.rcSay(`MEM ${String(slot).padStart(2, '0')} · SALVA`, 'ok');
    this.toast('Memória salva', `MEM ${String(slot).padStart(2, '0')} · ${Math.round(state.bpm)} BPM · loop de ${state.loopBars} compasso${state.loopBars > 1 ? 's' : ''}.`, 'ok');
    this.view?.update();
  }

  rcSay(text: string, tone: RcNoticeTone = 'info') {
    this.rcNotice = { text, tone, at: Date.now() };
    if (this.settings.view === 'rc505') this.view?.update();
  }

  /* ------------------------------------------------------------------ LUMI */

  syncLumiAudio() {
    const lumi = this.settings.lumi;
    for (let unit = 0; unit < 2; unit++) {
      const cfg = lumi.units[unit];
      this.audio.setPreset(unit, cfg.preset);
      this.audio.setVolume(unit, cfg.volume);
    }
    this.audio.setMasterVolume(lumi.masterVolume);
    this.audio.setMonitor(lumi.monitor);
  }

  commitLumi() {
    this.syncLumiAudio();
    this.store.save();
  }

  toggleMonitor() {
    this.settings.lumi.monitor = !this.settings.lumi.monitor;
    this.audio.setMonitor(this.settings.lumi.monitor);
    this.store.save();
    this.toast(
      this.settings.lumi.monitor ? 'Ouvir ligado' : 'Ouvir desligado',
      this.settings.lumi.monitor ? 'As LUMI tocam nas caixas deste computador (e continuam indo para o LoopForge).' : 'Você só ouvirá as LUMI pelo LoopForge.',
      'info',
    );
    if (this.modal?.kind === 'settings') this.renderModal();
    this.view?.update();
    this.updateStatus(performance.now());
  }

  lumiPresetName(unit: number): string {
    return getPreset(this.settings.lumi.units[unit]?.preset ?? '').name;
  }

  /* ------------------------------------------------------------------ MIDI */

  logMidi(text: string) {
    this.midiLog.unshift({ at: Date.now(), text });
    if (this.midiLog.length > 40) this.midiLog.length = 40;
    if (this.settings.view === 'launch') this.view?.update();
  }

  /* ---------------------------------------------------------------- pânico */

  panic() {
    this.audio.allNotesOff();
    this.audio.stopMetronome();
    this.view?.panic?.();
    this.toast(
      'Pânico',
      this.settings.integration
        ? 'Todas as notas das LUMI foram cortadas. O LoopForge continua tocando.'
        : 'Todas as notas e o metrônomo local foram parados.',
      'warn',
    );
    this.updateStatus(performance.now());
  }

  /* ----------------------------------------------------------- integração */

  /** Liga/desliga a integração com o LoopForge (modo independente). */
  toggleIntegration(force?: boolean) {
    const next = force ?? !this.settings.integration;
    if (next === this.settings.integration) return;
    this.settings.integration = next;
    this.store.save(true);
    this.link.setEnabled(next);
    this.audio.stopMetronome();
    if (!next) {
      this.toast('Modo independente', 'Integração com o LoopForge desativada. As LUMI e o metrônomo local continuam funcionando.', 'info');
    } else {
      this.toast('Integração ativada', 'Procurando o LoopForge…', 'ok');
    }
    this.renderTopbar();
    this.view?.update();
    this.updateStatus(performance.now());
    if (this.modal?.kind === 'settings') this.renderModal();
  }

  /* ------------------------------------------------------------------- link */

  async openLoopForge() {
    if (!this.settings.integration) this.toggleIntegration(true);
    try {
      await this.link.openLoopForge();
    } catch (error: any) {
      this.toast('LoopForge', error?.message || String(error), 'error');
    }
  }

  async stageMode() {
    if (!this.settings.integration) this.toggleIntegration(true);
    try {
      await this.link.stageMode();
      this.toast('Modo palco', 'DeskForge e LoopForge lado a lado.', 'ok');
    } catch (error: any) {
      this.toast('Modo palco', error?.message || String(error), 'error');
    }
  }

  /* ----------------------------------------------------------------- toasts */

  toast(title: string, message = '', kind: 'ok' | 'warn' | 'error' | 'info' = 'info') {
    if (!this.toastRoot) return;
    const now = Date.now();
    if (now - this.lastToastAt < 90) return;
    this.lastToastAt = now;
    while (this.toastRoot.children.length >= 4) this.toastRoot.firstElementChild?.remove();
    const iconName: IconName = kind === 'ok' ? 'check' : kind === 'warn' ? 'bolt' : kind === 'error' ? 'close' : 'info';
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `${icon(iconName, 19)}<div><strong>${esc(title)}</strong>${message ? `<span>${esc(message)}</span>` : ''}</div>`;
    this.toastRoot.append(el);
    window.setTimeout(() => el.classList.add('out'), 3900);
    window.setTimeout(() => el.remove(), 4500);
  }

  /* ----------------------------------------------------------------- modais */

  openHelp() {
    this.openModal({ kind: 'help' });
  }

  openSettings() {
    this.openModal({ kind: 'settings' });
  }

  private openModal(state: ModalState) {
    this.modal = state;
    this.lastModalFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.classList.add('modal-open');
    this.renderModal();
    window.setTimeout(() => {
      const target = this.modalRoot.querySelector<HTMLElement>('[data-prompt-input]');
      if (target instanceof HTMLInputElement) {
        target.focus();
        target.select();
      } else {
        this.modalRoot.querySelector<HTMLElement>('.modal')?.focus();
      }
    }, 30);
  }

  private renderModal() {
    if (!this.modal) {
      this.modalRoot.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }
    if (this.modal.kind === 'help') this.modalRoot.innerHTML = helpModalHtml(this);
    else if (this.modal.kind === 'settings') this.modalRoot.innerHTML = settingsModalHtml(this);
    else if (this.modal.kind === 'prompt') this.modalRoot.innerHTML = promptModalHtml(this.modal);
    else if (this.modal.kind === 'confirm') this.modalRoot.innerHTML = confirmModalHtml(this.modal);
  }

  closeModal() {
    if (!this.modal) return;
    const focusBack = this.lastModalFocus;
    this.modal = null;
    this.lastModalFocus = null;
    this.modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (focusBack && document.contains(focusBack)) focusBack.focus({ preventScroll: true });
  }

  prompt(
    title: string,
    message: string,
    value: string,
    confirmLabel: string,
    onConfirm: (value: string) => void | Promise<void>,
    danger = false,
  ) {
    this.openModal({ kind: 'prompt', title, message, value, confirmLabel, onConfirm, danger });
  }

  confirm(title: string, message: string, confirmLabel: string, onConfirm: () => void | Promise<void>, danger = true) {
    this.openModal({ kind: 'confirm', title, message, confirmLabel, onConfirm, danger });
  }

  private async submitPrompt() {
    if (this.modal?.kind !== 'prompt') return;
    const input = this.modalRoot.querySelector<HTMLInputElement>('[data-prompt-input]');
    const value = (input?.value ?? '').trim();
    const state = this.modal;
    this.closeModal();
    try {
      await state.onConfirm(value);
    } catch (error: any) {
      this.toast('Algo deu errado', error?.message || String(error), 'error');
    }
  }

  private async submitConfirm() {
    if (this.modal?.kind !== 'confirm') return;
    const state = this.modal;
    this.closeModal();
    try {
      await state.onConfirm();
    } catch (error: any) {
      this.toast('Algo deu errado', error?.message || String(error), 'error');
    }
  }

  /* ----------------------------------------------------------------- eventos */

  private onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const backdrop = target.closest<HTMLElement>('[data-modal-backdrop]');
    if (backdrop && target === backdrop) {
      this.closeModal();
      return;
    }
    const el = target.closest<HTMLElement>('[data-action]');
    if (!el) return;
    const action = el.dataset.action || '';
    if (!action) return;
    event.preventDefault();
    this.handleAction(action, el).catch((error: any) => {
      console.error('Ação falhou', action, error);
      this.toast('Algo deu errado', error?.message || String(error), 'error');
    });
  };

  private async handleAction(action: string, el: HTMLElement) {
    const data = el.dataset;
    if (action === 'power') return this.powerOn();
    if (action === 'modal-close') return this.closeModal();
    if (action === 'confirm-ok') return this.submitConfirm();
    if (action === 'prompt-ok') return this.submitPrompt();
    if (action.startsWith('view:')) return this.setView(action.slice(5) as ViewId);
    if (action === 'help') return this.openHelp();
    if (action === 'settings') return this.openSettings();
    if (action === 'transport-toggle') return this.transport('toggle');
    if (action === 'integration-toggle') return this.toggleIntegration();
    if (action === 'bpm-step') return this.bpmStep(Number(data.delta || 0));
    if (action === 'bpm-edit') return this.bpmEdit();
    if (action === 'monitor-toggle') return this.toggleMonitor();
    if (action === 'panic') return this.panic();
    if (action === 'open-loopforge') return this.openLoopForge();
    if (action === 'stage-mode') return this.stageMode();
    if (action === 'window-min') {
      window.deskforge?.minimize();
      return;
    }
    if (action === 'window-max') {
      window.deskforge?.maximize();
      return;
    }
    if (action === 'window-close') {
      window.deskforge?.close();
      return;
    }
    if (action === 'setting-toggle') {
      const key = data.key || '';
      if (key === 'monitor') {
        this.toggleMonitor();
        return;
      }
      if (key === 'alwaysOnTop') {
        this.settings.alwaysOnTop = !this.settings.alwaysOnTop;
        this.store.save();
        window.deskforge?.setAlwaysOnTop(this.settings.alwaysOnTop).catch(() => {
          /* noop */
        });
        if (this.modal?.kind === 'settings') this.renderModal();
      }
      if (key === 'integration') this.toggleIntegration();
      return;
    }
    if (action === 'export-config') {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              app: 'DeskForge',
              version: this.version,
              exportedAt: new Date().toISOString(),
              settings: this.store.settings,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      );
      downloadBlob(blob, `deskforge_ajustes_${todayStamp()}.json`);
      this.toast('Ajustes exportados', 'Um arquivo JSON foi baixado com memórias, templates e preferências.', 'ok');
      return;
    }
    if (action === 'clear-rc-memories') {
      const count = Object.keys(this.settings.rc.memories).length;
      if (!count) {
        this.toast('Memórias do RC-505', 'Não há memórias salvas para apagar.', 'info');
        return;
      }
      this.confirm('Limpar memórias do RC-505', `As ${count} memória${count > 1 ? 's' : ''} salvas localmente serão apagadas. O som e as faixas do LoopForge não mudam.`, 'APAGAR', () => {
        this.settings.rc.memories = {};
        this.store.save(true);
        this.rcNotice = null;
        this.view?.update();
        this.toast('Memórias apagadas', 'As 99 posições do RC-505 estão livres de novo.', 'warn');
      });
      return;
    }
    if (action === 'reset-all') {
      this.confirm('Restaurar padrões', 'Ajustes, memórias do RC-505 e templates do Launch XL salvos neste computador serão apagados. O LoopForge não é afetado.', 'RESTAURAR', () => {
        this.store.reset();
        location.reload();
      });
      return;
    }
  }

  private onInput = (event: Event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement)) return;
    if (el.type !== 'range') return;
    this.applyField(el, Number(el.value), true);
  };

  private onChange = (event: Event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return;
    if (el instanceof HTMLInputElement && el.type === 'range') return;
    // Selects/inputs de telas específicas são tratados pelas próprias views.
    if (!el.dataset.setting) return;
    this.applyField(el, el.value, false);
  };

  private applyField(el: HTMLInputElement | HTMLSelectElement, value: string | number, _live: boolean) {
    if (el instanceof HTMLInputElement && el.type === 'range') {
      const min = Number(el.min) || 0;
      const max = Number(el.max) || 1;
      el.style.setProperty('--fill', `${clamp((Number(value) - min) / (max - min || 1), 0, 1) * 100}%`);
    }
    const label = el.closest('label');
    const output = label?.querySelector('output');
    if (output && typeof value === 'number') {
      output.textContent = el.dataset.format === 'pct' ? `${Math.round(value * 100)}%` : String(value);
    }
    if (el.dataset.setting === 'monitorVolume') {
      const volume = clamp(Number(value), 0, 1.2);
      this.settings.lumi.masterVolume = volume;
      this.audio.setMasterVolume(volume);
      this.store.save();
    }
  }

  private onSubmit = (event: Event) => {
    const form = event.target as HTMLElement | null;
    if (form && form.matches?.('[data-prompt-form]')) {
      event.preventDefault();
      void this.submitPrompt();
    }
  };

  private onGlobalKey = (event: KeyboardEvent) => {
    const key = event.key;
    if (this.modal) {
      if (key === 'Escape') {
        event.preventDefault();
        this.closeModal();
        return;
      }
      if (key === 'Enter' && this.modal.kind === 'prompt') {
        const target = event.target;
        if (target instanceof HTMLInputElement || target === document.body) {
          event.preventDefault();
          void this.submitPrompt();
        }
      }
      return;
    }
    if (!this.started) return;
    if (key === 'F1' || key === 'F2' || key === 'F3' || key === 'F4') {
      event.preventDefault();
      this.setView(VIEW_ORDER[Number(key.slice(1)) - 1] ?? 'mesa');
      return;
    }
    if (isEditableTarget(event.target)) return;
    if (key === 'Escape') {
      event.preventDefault();
      this.panic();
      return;
    }
    if (key === ' ' || event.code === 'Space') {
      event.preventDefault();
      void this.transport('toggle');
    }
  };
}
