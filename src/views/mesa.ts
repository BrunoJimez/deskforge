import type { DeskApp } from '../app';
import { templateName } from '../core/launch';
import { getPreset } from '../core/synth';
import { icon } from '../ui/kit';
import type { DeskView } from '../ui/types';
import { clamp, escapeHtml as esc, fmtPan, fmtPct } from '../util';

const TRACK_COUNT = 8;

function trackRowHtml(index: number): string {
  return `<button class="mesa-track-row" type="button" data-mesa-track="${index}" title="Selecionar a faixa ${index + 1} no LoopForge">
    <span class="mt-num">${index + 1}</span>
    <span class="mt-name"><strong data-mt-name>Loop ${index + 1}</strong><small data-mt-sub>sem link</small></span>
    <span class="mt-badges" data-mt-badges></span>
    <span class="mt-meter"><i data-mt-level></i></span>
    <span class="mt-val mt-vol" data-mt-vol>—</span>
    <span class="mt-val mt-pan" data-mt-pan>—</span>
    <span class="mt-val mt-send" data-mt-send>—</span>
  </button>`;
}

function deviceCardHtml(options: {
  id: 'rc' | 'lumi' | 'launch';
  view: string;
  tag: string;
  name: string;
  copy: string;
  key: string;
  button: string;
  iconName: 'rc505' | 'lumi' | 'launch';
}): string {
  return `<article class="device-card ${options.id}">
    <div class="device-top">
      <span class="device-ic">${icon(options.iconName, 22)}</span>
      <div class="device-title">
        <div class="eyebrow">${options.tag}</div>
        <h3>${options.name}</h3>
      </div>
      <span class="device-led" data-device-led="${options.id}"></span>
    </div>
    <p class="device-copy">${options.copy}</p>
    <div class="device-status" data-device-status="${options.id}">—</div>
    <div class="device-foot">
      <span class="device-key">${options.key}</span>
      <button class="btn small primary" type="button" data-action="view:${options.view}">${esc(options.button)}</button>
    </div>
  </article>`;
}

export function createMesaView(app: DeskApp): DeskView {
  let root: HTMLElement | null = null;
  let eventsBound = false;

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const row = target?.closest<HTMLElement>('[data-mesa-track]');
    if (!row) return;
    const index = Number(row.dataset.mesaTrack);
    if (Number.isInteger(index)) void app.selectTrack(index);
  };

  const mount = (container: HTMLElement) => {
    container.innerHTML = `<div class="view mesa-view">
      <header class="view-head">
        <div class="view-head-text">
          <div class="eyebrow">MESA · VISÃO GERAL</div>
          <h1>Seus aparelhos, <em>um só fluxo</em>.</h1>
          <p class="lead">RC-505MKII, duas LUMI Keys e Launch Control XL simulados aqui. O som das LUMI entra no LoopForge pelo link local e os três aparelhos controlam transporte, faixas e master da mesa.</p>
        </div>
        <div class="view-head-actions">
          <button class="btn primary" type="button" data-action="open-loopforge">${icon('link', 15)} ABRIR LOOPFORGE</button>
          <button class="btn" type="button" data-action="stage-mode">${icon('maximize', 15)} MODO PALCO</button>
          <button class="btn ghost" type="button" data-action="monitor-toggle" data-mesa-monitor>${icon('volume', 15)} <span>OUVIR</span></button>
        </div>
      </header>

      <div class="mesa-layout">
        <section class="panel mesa-link-panel">
          <div class="panel-head tight">
            <div>
              <div class="eyebrow">LINK LOCAL</div>
              <h2>DeskForge ⇄ LoopForge</h2>
            </div>
            <span class="status-pill" data-mesa-link-pill><i class="dot"></i><span data-mesa-link-pill-text>SEM LINK</span></span>
          </div>
          <div class="mesa-link-body" data-mesa-link-body></div>
        </section>

        <section class="panel mesa-steps-panel">
          <div class="panel-head tight">
            <div>
              <div class="eyebrow">PRIMEIROS PASSOS</div>
              <h2>Do zero ao primeiro loop</h2>
            </div>
            <span class="badge subtle" data-mesa-steps-count>0/3</span>
          </div>
          <ol class="mesa-steps">
            <li class="mesa-step" data-mesa-step="1">
              <span class="step-mark">1</span>
              <div><strong>Abra o LoopForge</strong><p data-step-text="1">—</p></div>
            </li>
            <li class="mesa-step" data-mesa-step="2">
              <span class="step-mark">2</span>
              <div><strong>Toque as LUMI Keys</strong><p data-step-text="2">—</p></div>
            </li>
            <li class="mesa-step" data-mesa-step="3">
              <span class="step-mark">3</span>
              <div><strong>Grave um loop</strong><p data-step-text="3">—</p></div>
            </li>
          </ol>
        </section>

        <section class="mesa-devices" aria-label="Aparelhos da mesa">
          ${deviceCardHtml({
            id: 'rc',
            view: 'rc505',
            tag: 'Loopstation',
            name: 'BOSS RC-505MKII',
            copy: '5 faixas por banco, 99 memórias, REC/PLAY, STOP, faders, INPUT FX e TRACK FX.',
            key: 'F2',
            button: 'Abrir RC-505',
            iconName: 'rc505',
          })}
          ${deviceCardHtml({
            id: 'lumi',
            view: 'lumi',
            tag: 'Controlador 4D',
            name: '2× ROLI LUMI Keys · Piano M',
            copy: '48 teclas em dois teclados de 24, cada um com timbre, escala, oitava e cores próprios.',
            key: 'F3',
            button: 'Abrir LUMI Keys',
            iconName: 'lumi',
          })}
          ${deviceCardHtml({
            id: 'launch',
            view: 'launch',
            tag: 'Controlador de mixagem',
            name: 'Novation Launch Control XL',
            copy: '8 canais com 24 knobs, 8 faders, Track Focus, Track Control e 16 templates.',
            key: 'F4',
            button: 'Abrir Launch XL',
            iconName: 'launch',
          })}
        </section>

        <section class="panel mesa-tracks-panel">
          <div class="panel-head tight">
            <div>
              <div class="eyebrow">MESA DO LOOPFORGE</div>
              <h2>Faixas ao vivo</h2>
            </div>
            <span class="hint">clique numa faixa para selecioná-la</span>
          </div>
          <div class="mesa-tracks-head" aria-hidden="true">
            <span></span><span>FAIXA</span><span></span><span>NÍVEL</span><span>VOL</span><span class="mt-pan">PAN</span><span class="mt-send">ENVIOS</span>
          </div>
          <div class="mesa-track-list">${Array.from({ length: TRACK_COUNT }, (_, index) => trackRowHtml(index)).join('')}</div>
        </section>

        <section class="panel mesa-flow-panel">
          <div class="panel-head tight">
            <div>
              <div class="eyebrow">FLUXO DE SINAIS</div>
              <h2>Quem manda em quê</h2>
            </div>
          </div>
          <div class="mesa-flow">
            <div class="flow-lane">
              <div class="flow-node" data-flow-node="lumi"><span class="flow-ic">${icon('lumi', 17)}</span><div><strong>2× LUMI Keys</strong><small>notas, glide, pressão e lift</small></div></div>
              <span class="flow-arrow"><i></i><em>PCM estéreo</em></span>
              <div class="flow-node" data-flow-node="synth"><span class="flow-ic">${icon('wave', 17)}</span><div><strong>Sintetizador DeskForge</strong><small>6 timbres · reverb e delay</small></div></div>
              <span class="flow-arrow"><i></i><em>ws://127.0.0.1:4700</em></span>
              <div class="flow-node" data-flow-node="input"><span class="flow-ic">${icon('link', 17)}</span><div><strong>LoopForge · entrada de link</strong><small>RigForge (link) · pronta para gravar</small></div></div>
            </div>
            <div class="flow-lane secondary">
              <div class="flow-node" data-flow-node="ctrls"><span class="flow-ic">${icon('rc505', 17)}</span><div><strong>RC-505MKII + Launch XL</strong><small>transporte, faixas, master e FX</small></div></div>
              <span class="flow-arrow"><i></i><em>comandos internos</em></span>
              <div class="flow-node" data-flow-node="desk"><span class="flow-ic">${icon('mesa', 17)}</span><div><strong>LoopForge · mesa de 8 faixas</strong><small>gravação quantizada, loop e master</small></div></div>
            </div>
          </div>
        </section>
      </div>
    </div>`;
    root = container.querySelector<HTMLElement>('.mesa-view');
  };

  const update = () => {
    if (!root) return;
    if (!eventsBound) {
      root.addEventListener('click', onClick);
      eventsBound = true;
    }
    const status = app.link.status;
    const state = status.state;
    const integration = app.settings.integration;
    const connected = integration && status.appConnected && Boolean(state);
    const streaming = integration && status.streaming;
    const voices = app.audio.activeVoiceCount(0) + app.audio.activeVoiceCount(1);
    const lumi = app.settings.lumi;
    const metro = app.audio.metronomeInfo();

    // Link pill
    const pill = root.querySelector<HTMLElement>('[data-mesa-link-pill]');
    if (pill) {
      const kind = !integration ? 'off' : streaming ? 'live' : connected ? 'ready' : status.reachable ? 'idle' : 'off';
      pill.className = `status-pill ${kind}`;
      const label = !integration ? 'MODO INDEPENDENTE' : streaming ? 'AO VIVO' : connected ? 'CONECTADO' : status.reachable ? 'PONTE OK' : 'SEM LINK';
      const text = pill.querySelector<HTMLElement>('[data-mesa-link-pill-text]');
      if (text) text.textContent = label;
    }

    // Link body
    const body = root.querySelector<HTMLElement>('[data-mesa-link-body]');
    if (body) {
      const rig = state?.rig;
      const inputLabel = status.appConnected
        ? rig?.receiving || streaming
          ? `Recebendo PCM · ${(app.audio.sampleRate / 1000).toFixed(1)} kHz${rig?.latencyMs ? ` · ${rig.latencyMs.toFixed(0)} ms de latência` : ''}`
          : 'Entrada de link aberta · aguardando notas'
        : integration
          ? 'Abra o LoopForge para o DeskForge entrar como instrumento'
          : 'Integração desativada';
      const rate = status.streaming ? `${Math.round(status.bytesPerSecond / 1024)} kB/s` : 'parado';
      const headline = !integration
        ? 'Modo independente'
        : streaming
          ? 'Fluxo de áudio ativo'
          : connected
            ? 'Link pronto para tocar'
            : status.reachable
              ? 'Ponte local encontrada'
              : 'LoopForge fora do ar';
      const copy = !integration
        ? 'A integração com o LoopForge está desligada. O DeskForge funciona sozinho: toque as LUMI, use o metrônomo local e explore o RC-505 e o Launch XL como simuladores. Ligue a integração quando quiser gravar ou controlar a mesa.'
        : streaming
          ? 'O sintetizador das LUMI está sendo transmitido em PCM estéreo para a entrada de link do LoopForge. Toque as teclas e depois grave no RC-505 ou no Launch XL.'
          : connected
            ? 'O DeskForge já está conectado ao LoopForge. O envio de PCM começa assim que a janela do LoopForge estiver com a aba da mesa aberta e conectada.'
            : status.reachable
              ? 'A ponte local respondeu, mas o LoopForge ainda não está conectado. Abra a interface do LoopForge para liberar a mesa e a gravação.'
              : 'Abra o LoopForge neste computador (botão ABRIR LOOPFORGE). O DeskForge tenta reconectar sozinho a cada poucos segundos.';
      body.innerHTML = `
        <div class="link-hero-row">
          <div class="link-hero-copy">
            <h3 class="${!integration ? '' : streaming ? 'ok' : connected ? 'ready' : ''}">${esc(headline)}</h3>
            <p>${esc(copy)}</p>
          </div>
          <div class="link-wave ${streaming ? 'on' : ''}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        </div>
        <div class="link-metrics">
          <div><span>${integration ? 'ENDEREÇO' : 'INTEGRAÇÃO'}</span><b>${integration ? 'ws://127.0.0.1:4700/ws/rig' : 'DESATIVADA'}</b></div>
          <div><span>VERSÃO</span><b>${integration && status.version ? `LoopForge v${esc(status.version)}` : '—'}</b></div>
          <div><span>${integration ? 'FLUXO PCM' : 'METRÔNOMO'}</span><b class="${integration ? (streaming ? 'ok' : '') : metro.playing ? 'ok' : ''}">${integration ? esc(rate) : metro.playing ? `${Math.round(metro.bpm)} BPM · tocando` : `${Math.round(app.settings.localBpm)} BPM · parado`}</b></div>
          <div><span>${integration ? 'ENTRADA DE LINK' : 'LUMI'}</span><b class="${integration ? (streaming || rig?.receiving ? 'ok' : '') : 'ok'}">${integration ? esc(inputLabel) : `${voices} voz${voices === 1 ? '' : 'es'} · ${lumi.monitor ? 'monitor ligado' : 'monitor desligado'}`}</b></div>
        </div>
        <div class="link-hero-actions">
          <button class="btn ${integration ? 'ghost' : 'primary'}" type="button" data-action="integration-toggle">${integration ? 'DESLIGAR INTEGRAÇÃO' : 'LIGAR INTEGRAÇÃO'}</button>
          ${integration ? '' : '<button class="btn ghost" type="button" data-action="view:lumi">ABRIR LUMI KEYS</button>'}
        </div>`;
    }

    // Steps
    const anyLayers = Boolean(state?.tracks.some((track) => track.layers > 0));
    const totalLayers = state?.tracks.reduce((sum, track) => sum + track.layers, 0) ?? 0;
    const stepDone: Record<number, boolean> = integration
      ? {
          1: connected,
          2: streaming || Boolean(rigReceiving(state)),
          3: anyLayers,
        }
      : {
          1: true,
          2: voices > 0,
          3: false,
        };
    const stepText: Record<number, string> = integration
      ? {
          1: connected
            ? `Conectado${status.version ? ` ao LoopForge v${status.version}` : ' ao LoopForge'}.`
            : status.reachable
              ? 'Ponte ok — abra a interface do LoopForge.'
              : 'Clique em ABRIR LOOPFORGE (ou abra o app instalado).',
          2: stepDone[2]
            ? `PCM de ${(app.audio.sampleRate / 1000).toFixed(1)} kHz chegando à entrada de link${voices > 0 ? ` · ${voices} voz${voices === 1 ? '' : 'es'} agora` : ''}.`
            : 'Abra LUMI KEYS (F3) e toque qualquer tecla. O áudio vai para a entrada de link do LoopForge.',
          3: anyLayers
            ? `${state?.tracks.filter((track) => track.layers > 0).length ?? 0} faixa(s) com áudio · ${totalLayers} camada${totalLayers === 1 ? '' : 's'} na mesa.`
            : 'No RC-505 (F2), escolha a faixa e aperte REC/PLAY. No Launch XL (F4), use o modo REC ARM.',
        }
      : {
          1: `Modo independente ativo${metro.playing ? ` · metrônomo local a ${Math.round(metro.bpm)} BPM` : ' · metrônomo parado'}.`,
          2: stepDone[2] ? `${voices} voz${voices === 1 ? '' : 'es'} tocando nas LUMI agora.` : 'Abra LUMI KEYS (F3) e toque qualquer tecla (ou use o teclado do PC).',
          3: 'Ligue a integração (chip do topo ou botão acima) para gravar e controlar o LoopForge.',
        };
    let doneCount = 0;
    for (const step of [1, 2, 3]) {
      const el = root.querySelector<HTMLElement>(`[data-mesa-step="${step}"]`);
      if (el) {
        el.classList.toggle('done', stepDone[step]);
        el.classList.toggle('current', !stepDone[step] && (step === 1 || stepDone[step - 1]));
      }
      if (stepDone[step]) doneCount += 1;
      const text = root.querySelector<HTMLElement>(`[data-step-text="${step}"]`);
      if (text && text.textContent !== stepText[step]) text.textContent = stepText[step];
    }
    const stepsCount = root.querySelector<HTMLElement>('[data-mesa-steps-count]');
    if (stepsCount) stepsCount.textContent = `${doneCount}/3`;

    // Monitor button
    const monitor = root.querySelector<HTMLElement>('[data-mesa-monitor]');
    if (monitor) {
      monitor.classList.toggle('on', lumi.monitor);
      monitor.setAttribute('aria-pressed', String(lumi.monitor));
      const span = monitor.querySelector('span');
      if (span) span.textContent = lumi.monitor ? 'OUVINDO' : 'OUVIR';
    }

    // Device cards
    const selected = state?.selectedTrack ?? 0;
    const selTrack = state?.tracks[selected];
    const setDevice = (id: string, text: string, lit: boolean, tone = '') => {
      const statusEl = root!.querySelector<HTMLElement>(`[data-device-status="${id}"]`);
      if (statusEl) {
        statusEl.textContent = text;
        statusEl.className = `device-status ${tone}`;
      }
      root!.querySelector<HTMLElement>(`[data-device-led="${id}"]`)?.classList.toggle('on', lit);
    };
    if (!integration) {
      setDevice('rc', 'Integração desativada · controles simulados (transporte local no topo).', false);
      const p0 = getPreset(lumi.units[0].preset);
      const p1 = getPreset(lumi.units[1].preset);
      setDevice('lumi', `LUMI 1: ${p0.name} · LUMI 2: ${p1.name} · prontas para tocar (monitor ${lumi.monitor ? 'ligado' : 'desligado'})`, voices > 0);
      setDevice('launch', `Template ${templateName(app.settings.launch.template)} · modo ${app.settings.launch.mode.toUpperCase()} · edição local de templates`, false);
    } else if (connected && state) {
      const recording = state.tracks.filter((track) => track.recording || track.armed).length;
      const bank = app.settings.rc.bank;
      setDevice(
        'rc',
        `Banco ${bank} · faixa ${selected + 1}${selTrack ? ` (${selTrack.name})` : ''} · ${recording ? `${recording} gravando` : selTrack?.hasAudio ? 'com áudio' : 'vazia'} · ${state.loopBars} compassos`,
        true,
        recording ? 'rec' : '',
      );
      const p0 = getPreset(lumi.units[0].preset);
      const p1 = getPreset(lumi.units[1].preset);
      const unitVoices = [app.audio.activeVoiceCount(0), app.audio.activeVoiceCount(1)];
      setDevice(
        'lumi',
        `LUMI 1: ${p0.name} (${unitVoices[0]} voz${unitVoices[0] === 1 ? '' : 'es'}) · LUMI 2: ${p1.name} (${unitVoices[1]})`,
        voices > 0,
      );
      setDevice(
        'launch',
        `Template ${templateName(app.settings.launch.template)} · modo ${app.settings.launch.mode.toUpperCase()} · ${lumi.monitor ? 'monitor ligado' : 'monitor desligado'}`,
        true,
      );
    } else {
      setDevice('rc', 'Abra o LoopForge para controlar as 5 faixas do banco.', false);
      const p0 = getPreset(lumi.units[0].preset);
      const p1 = getPreset(lumi.units[1].preset);
      setDevice('lumi', `LUMI 1: ${p0.name} · LUMI 2: ${p1.name} · prontas para tocar (monitor ${lumi.monitor ? 'ligado' : 'desligado'})`, voices > 0);
      setDevice('launch', `Template ${templateName(app.settings.launch.template)} · modo ${app.settings.launch.mode.toUpperCase()} · aguardando o LoopForge`, false);
    }

    // Flow nodes
    const flowState: Record<string, boolean> = {
      lumi: voices > 0,
      synth: voices > 0 || streaming,
      input: streaming || Boolean(rigReceiving(state)),
      ctrls: connected,
      desk: connected,
    };
    root.querySelectorAll<HTMLElement>('[data-flow-node]').forEach((node) => {
      node.classList.toggle('on', Boolean(flowState[node.dataset.flowNode || '']));
    });

    // Tracks
    for (let index = 0; index < TRACK_COUNT; index++) {
      const row = root.querySelector<HTMLElement>(`[data-mesa-track="${index}"]`);
      if (!row) continue;
      const track = state?.tracks[index];
      row.classList.toggle('selected', Boolean(state) && selected === index);
      row.classList.toggle('muted', Boolean(track?.muted));
      row.classList.toggle('soloed', Boolean(track?.soloed));
      row.classList.toggle('recording', Boolean(track?.recording || track?.armed));
      row.classList.toggle('empty', Boolean(state) && !track?.hasAudio);
      const name = row.querySelector<HTMLElement>('[data-mt-name]');
      const label = track?.name || `Loop ${index + 1}`;
      if (name && name.textContent !== label) name.textContent = label;
      const sub = row.querySelector<HTMLElement>('[data-mt-sub]');
      if (sub) {
        const subText = !state
          ? integration
            ? 'sem link'
            : 'sem integração'
          : track?.recording
            ? 'gravando…'
            : track?.armed
              ? 'armada para gravar'
              : track?.layers
                ? `${track.layers} camada${track.layers === 1 ? '' : 's'}${track.instrument ? ` · ${track.instrument}` : ''}`
                : 'vazia';
        if (sub.textContent !== subText) sub.textContent = subText;
      }
      const badges = row.querySelector<HTMLElement>('[data-mt-badges]');
      if (badges) {
        const list: string[] = [];
        if (track?.recording) list.push('<span class="mini-badge rec">REC</span>');
        else if (track?.armed) list.push('<span class="mini-badge arm">ARM</span>');
        if (track?.muted) list.push('<span class="mini-badge mute">MUTE</span>');
        if (track?.soloed) list.push('<span class="mini-badge solo">SOLO</span>');
        if (selected === index && state) list.push('<span class="mini-badge sel">SEL</span>');
        const html = list.join('');
        if (badges.dataset.sig !== html) {
          badges.dataset.sig = html;
          badges.innerHTML = html;
        }
      }
      const level = row.querySelector<HTMLElement>('[data-mt-level]');
      if (level) {
        const peak = clamp((track?.peak ?? 0) * 1.35, 0, 1);
        level.style.width = `${state ? peak * 100 : 0}%`;
        level.classList.toggle('clip', peak > 0.95);
        level.classList.toggle('rec', Boolean(track?.recording));
      }
      const setVal = (selector: string, text: string) => {
        const el = row.querySelector<HTMLElement>(selector);
        if (el && el.textContent !== text) el.textContent = text;
      };
      setVal('[data-mt-vol]', track ? fmtPct(track.volume, 0) : '—');
      setVal('[data-mt-pan]', track ? fmtPan(track.pan) : '—');
      setVal('[data-mt-send]', track ? `R${Math.round(track.sendReverb * 100)} D${Math.round(track.sendDelay * 100)}` : '—');
    }
  };

  return { mount, update };
}

function rigReceiving(state: { rig?: { receiving?: boolean } } | null): boolean {
  return Boolean(state?.rig?.receiving);
}
