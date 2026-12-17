import type { LinkState, LinkStatus, LinkTrack } from '../types';

export interface StreamFrame {
  buffer: ArrayBuffer;
  frames: number;
  sampleRate: number;
}

export const APP_VERSION = '1.1.0';
const LINK_URL = 'ws://127.0.0.1:4700/ws/rig';
const LOOPFORGE_URL = 'http://127.0.0.1:4700/';

function mapTrack(raw: any): LinkTrack {
  return {
    index: Number(raw?.index) || 0,
    name: String(raw?.name || `Loop ${(Number(raw?.index) || 0) + 1}`),
    layers: Number(raw?.layers) || 0,
    hasAudio: Boolean(raw?.hasAudio),
    muted: Boolean(raw?.muted),
    soloed: Boolean(raw?.soloed),
    recording: Boolean(raw?.recording),
    armed: Boolean(raw?.armed),
    volume: Number.isFinite(Number(raw?.volume)) ? Number(raw.volume) : 0.8,
    pan: Number.isFinite(Number(raw?.pan)) ? Number(raw.pan) : 0,
    low: Number.isFinite(Number(raw?.low)) ? Number(raw.low) : 0,
    mid: Number.isFinite(Number(raw?.mid)) ? Number(raw.mid) : 0,
    high: Number.isFinite(Number(raw?.high)) ? Number(raw.high) : 0,
    sendReverb: Number.isFinite(Number(raw?.sendReverb)) ? Number(raw.sendReverb) : 0,
    sendDelay: Number.isFinite(Number(raw?.sendDelay)) ? Number(raw.sendDelay) : 0,
    peak: Number(raw?.peak) || 0,
    instrument: raw?.instrument ?? null,
  };
}

export function mapState(raw: any): LinkState | null {
  if (!raw || !Array.isArray(raw.tracks)) return null;
  return {
    bpm: Number(raw.bpm) || 120,
    playing: Boolean(raw.playing),
    loopBars: Number(raw.loopBars) || 4,
    beatsPerBar: Number(raw.beatsPerBar) || 4,
    metronome: Boolean(raw.metronome),
    quantize: String(raw.quantize || 'bar'),
    position: {
      bar: Number(raw.position?.bar) || 0,
      beat: Number(raw.position?.beat) || 0,
      phase: Number(raw.position?.phase) || 0,
      countIn: raw.position?.countIn ?? null,
    },
    loopDuration: Number(raw.loopDuration) || 0,
    tracks: raw.tracks.map(mapTrack),
    selectedTrack: Number(raw.selectedTrack) || 0,
    master: {
      filter: Number(raw.master?.filter) || 0,
      drive: Number(raw.master?.drive) || 0,
      reverb: Number(raw.master?.reverb) || 0,
      delay: Number(raw.master?.delay) || 0,
      volume: Number.isFinite(Number(raw.master?.volume)) ? Number(raw.master.volume) : 0.85,
      peak: Number(raw.master?.peak) || 0,
      reduction: Number(raw.master?.reduction) || 0,
    },
    rig: raw.input?.rig
      ? {
          connected: Boolean(raw.input.rig.connected),
          peer: Boolean(raw.input.rig.peer),
          receiving: Boolean(raw.input.rig.receiving),
          latencyMs: Number(raw.input.rig.latencyMs) || 0,
        }
      : undefined,
  };
}

/**
 * Link com a ponte local do LoopForge (/ws/rig), no mesmo protocolo que o
 * RigForge usa: este app se registra como "instrument" para enviar o PCM do
 * sintetizador das LUMI Keys, recebe o estado da mesa e envia comandos.
 */
export class LinkClient {
  status: LinkStatus = {
    enabled: true,
    reachable: false,
    appConnected: false,
    version: null,
    state: null,
    streaming: false,
    bytesPerSecond: 0,
    lastError: null,
  };
  onStatus: ((status: LinkStatus) => void) | null = null;
  /** Chamado quando o link quer ligar/desligar o envio de PCM. */
  onStreamWanted: ((wanted: boolean) => void) | null = null;
  /** Último estado recebido, sem passar pelo onStatus (para atualizações pontuais). */
  onState: ((state: LinkState) => void) | null = null;

  private ws: WebSocket | null = null;
  /** O app foi ligado (start) e ainda não foi desligado (stop). */
  private running = false;
  /** Interruptor "Integração com o LoopForge" do usuário. */
  private integrationEnabled = true;
  private streamEnabled = true;
  private retryTimer: number | null = null;
  private bytes = 0;
  private bytesTimer: number | null = null;
  private pending = new Map<string, { resolve: (value: any) => void; reject: (error: Error) => void; timer: number }>();
  private nextId = 1;
  private disposed = false;

  get url() {
    return LINK_URL;
  }

  get loopForgeUrl() {
    return LOOPFORGE_URL;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.connect();
    if (!this.bytesTimer) {
      this.bytesTimer = window.setInterval(() => {
        this.status.bytesPerSecond = this.bytes;
        this.bytes = 0;
        this.emit();
      }, 1000);
    }
  }

  stop() {
    this.running = false;
    this.closeSocket();
    this.status.reachable = false;
    this.status.appConnected = false;
    this.status.streaming = false;
    this.syncStreaming();
    this.emit();
  }

  /** Liga/desliga a integração com o LoopForge sem desligar o DeskForge. */
  setEnabled(enabled: boolean) {
    if (this.integrationEnabled === enabled) return;
    this.integrationEnabled = enabled;
    this.status.enabled = enabled;
    if (!enabled) {
      this.closeSocket();
      if (this.retryTimer) {
        window.clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      this.status.reachable = false;
      this.status.appConnected = false;
      this.status.version = null;
      this.status.state = null;
      this.status.streaming = false;
      this.status.bytesPerSecond = 0;
      this.status.lastError = null;
      this.bytes = 0;
      this.syncStreaming();
    } else if (this.running) {
      this.connect();
    }
    this.emit();
  }

  setStreamEnabled(value: boolean) {
    this.streamEnabled = value;
    this.syncStreaming();
  }

  get streamingEnabled() {
    return this.streamEnabled;
  }

  private connect() {
    if (!this.running || !this.integrationEnabled || this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(LINK_URL);
    } catch (error: any) {
      this.fail(`Não foi possível abrir o link: ${error?.message || error}`);
      this.scheduleRetry();
      return;
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      this.status.reachable = true;
      this.status.lastError = null;
      ws.send(
        JSON.stringify({
          type: 'register',
          role: 'instrument',
          name: 'DeskForge',
          version: APP_VERSION,
          sampleRate: 48000,
          channels: 2,
        }),
      );
      this.emit();
    };
    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          this.handle(JSON.parse(event.data));
        } catch {
          /* mensagem malformada da ponte */
        }
      }
    };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.status.reachable = false;
      this.status.appConnected = false;
      this.status.streaming = false;
      this.syncStreaming();
      this.emit();
      this.scheduleRetry();
    };
    ws.onerror = () => {
      /* onclose agenda a nova tentativa */
    };
  }

  private handle(message: any) {
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'rig-ready') {
      this.status.reachable = true;
      this.status.appConnected = Boolean(message.appConnected);
      this.status.version = message.version ?? null;
      if (message.state) {
        this.status.state = mapState(message.state);
        if (this.status.state) this.onState?.(this.status.state);
      }
      this.status.lastError = null;
      this.syncStreaming();
      this.emit();
    } else if (message.type === 'rig-app') {
      this.status.appConnected = Boolean(message.connected);
      if (message.state) {
        const mapped = mapState(message.state);
        if (mapped) {
          this.status.state = mapped;
          this.onState?.(mapped);
        }
      }
      this.syncStreaming();
      this.emit();
    } else if (message.type === 'rig-state') {
      const mapped = mapState(message.state);
      if (mapped) {
        this.status.state = mapped;
        this.onState?.(mapped);
      }
      this.status.appConnected = true;
      this.syncStreaming();
      this.emit();
    } else if (message.type === 'rig-result') {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      window.clearTimeout(pending.timer);
      if (message.ok) pending.resolve(message.data);
      else pending.reject(new Error(message.error || 'O comando falhou no LoopForge.'));
    } else if (message.type === 'pong') {
      /* keep-alive */
    }
  }

  private syncStreaming() {
    const shouldStream =
      this.running &&
      this.integrationEnabled &&
      this.streamEnabled &&
      this.status.reachable &&
      this.status.appConnected &&
      Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    this.onStreamWanted?.(shouldStream);
    this.status.streaming = shouldStream;
  }

  /** Marca o streaming como ativo (chamado pelo motor de áudio quando o tap liga). */
  notifyStreaming(active: boolean) {
    if (this.status.streaming === active && active === true) return;
    if (active) this.status.streaming = true;
  }

  sendFrame(frame: StreamFrame) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (!this.status.appConnected || !this.streamEnabled) return;
    if (this.ws.bufferedAmount > 900_000) return;
    try {
      this.ws.send(frame.buffer);
      this.bytes += frame.buffer.byteLength;
      if (!this.status.streaming) {
        this.status.streaming = true;
        this.emit();
      }
    } catch {
      /* quadro descartado; o próximo recupera */
    }
  }

  private fail(message: string) {
    this.status.lastError = message;
    this.emit();
  }

  private scheduleRetry() {
    if (!this.running || !this.integrationEnabled || this.disposed || this.retryTimer) return;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, 1700);
  }

  private closeSocket() {
    if (!this.ws) return;
    const ws = this.ws;
    this.ws = null;
    try {
      ws.close();
    } catch {
      /* noop */
    }
  }

  async command<T = unknown>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
    if (!this.integrationEnabled) throw new Error('A integração com o LoopForge está desativada. Ative no topo da tela ou nos Ajustes.');
    if (!this.status.appConnected) {
      throw new Error('O LoopForge não está conectado. Abra o LoopForge e tente novamente.');
    }
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) throw new Error('O link com o LoopForge está fechando. Tente novamente.');
    const id = `df${this.nextId++}`;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`O LoopForge não respondeu ao comando "${name}".`));
      }, 9000);
      this.pending.set(id, { resolve, reject, timer });
      try {
        ws.send(JSON.stringify({ type: 'command', id, name, payload }));
      } catch (error: any) {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(new Error(error?.message || 'Falha ao enviar o comando.'));
      }
    });
  }

  async openLoopForge() {
    if (window.deskforge) {
      const result = await window.deskforge.openLoopForge();
      if (!result.ok) throw new Error(result.error || 'Não foi possível abrir o LoopForge.');
      return;
    }
    window.open(LOOPFORGE_URL, 'loopforge', 'width=1400,height=900');
  }

  async stageMode() {
    if (window.deskforge) {
      const result = await window.deskforge.stageMode();
      if (!result.ok) throw new Error(result.error || 'Não foi possível montar o palco.');
      return;
    }
    await this.openLoopForge();
  }

  private emit() {
    this.onStatus?.(this.status);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
    if (this.bytesTimer) window.clearInterval(this.bytesTimer);
    for (const pending of this.pending.values()) {
      window.clearTimeout(pending.timer);
      pending.reject(new Error('Link encerrado.'));
    }
    this.pending.clear();
  }
}
