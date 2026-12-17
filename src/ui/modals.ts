import type { DeskApp } from '../app';
import { clamp, escapeHtml as esc, fmtPct } from '../util';
import { APP_VERSION } from '../core/link';
import { icon } from './kit';

export function promptModalHtml(options: {
  title: string;
  message: string;
  value: string;
  confirmLabel: string;
  danger?: boolean;
}): string {
  return `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal prompt-modal" role="dialog" aria-modal="true" aria-label="${esc(options.title)}">
      <div class="modal-head">
        <div><div class="eyebrow">DESKFORGE</div><h2>${esc(options.title)}</h2></div>
        <button class="icon-btn" type="button" data-action="modal-close" aria-label="Fechar">${icon('close', 18)}</button>
      </div>
      <form data-prompt-form>
        <p class="prompt-message">${esc(options.message)}</p>
        <input class="prompt-input" data-prompt-input type="text" value="${esc(options.value)}" autocomplete="off" spellcheck="false" />
        <div class="prompt-actions">
          <button class="btn ghost" type="button" data-action="modal-close">CANCELAR</button>
          <button class="btn ${options.danger ? 'danger' : 'primary'}" type="submit">${esc(options.confirmLabel)}</button>
        </div>
      </form>
    </div>
  </div>`;
}

export function confirmModalHtml(options: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}): string {
  return `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal prompt-modal" role="dialog" aria-modal="true" aria-label="${esc(options.title)}">
      <div class="modal-head">
        <div><div class="eyebrow">CONFIRMAR</div><h2>${esc(options.title)}</h2></div>
        <button class="icon-btn" type="button" data-action="modal-close" aria-label="Fechar">${icon('close', 18)}</button>
      </div>
      <div class="prompt-body">
        <p class="prompt-message">${esc(options.message)}</p>
        <div class="prompt-actions">
          <button class="btn ghost" type="button" data-action="modal-close">CANCELAR</button>
          <button class="btn ${options.danger === false ? 'primary' : 'danger'}" type="button" data-action="confirm-ok">${esc(options.confirmLabel)}</button>
        </div>
      </div>
    </div>
  </div>`;
}

function toggleSetting(label: string, detail: string, key: string, on: boolean): string {
  return `<button class="setting-toggle ${on ? 'on' : ''}" type="button" data-action="setting-toggle" data-key="${key}" role="switch" aria-checked="${on}">
    <span class="toggle-track"><i></i></span>
    <span class="setting-toggle-label"><strong>${esc(label)}</strong><small>${esc(detail)}</small></span>
  </button>`;
}

function infoRow(label: string, value: string, tone = ''): string {
  return `<div class="setting-info"><span>${esc(label)}</span><b class="${tone}">${esc(value)}</b></div>`;
}

export function settingsModalHtml(app: DeskApp): string {
  const s = app.store.settings;
  const lumi = s.lumi;
  const status = app.link.status;
  const desktop = Boolean(window.deskforge);
  const memories = Object.keys(s.rc.memories).length;
  const volumePct = clamp(lumi.masterVolume / 1.2, 0, 1) * 100;
  const linkLabel = !s.integration
    ? 'Desativada · modo independente'
    : status.streaming
      ? 'AO VIVO · transmitindo PCM'
      : status.appConnected
        ? 'LoopForge conectado'
        : status.reachable
          ? 'Ponte ok · aguardando LoopForge'
          : 'Sem link · LoopForge fechado';
  return `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal settings-modal" role="dialog" aria-modal="true" aria-label="Ajustes do DeskForge">
      <div class="modal-head">
        <div><div class="eyebrow">AJUSTES</div><h2>DESKFORGE</h2></div>
        <button class="icon-btn" type="button" data-action="modal-close" aria-label="Fechar">${icon('close', 18)}</button>
      </div>
      <div class="settings-scroll">
        <section class="settings-section">
          <h3>${icon('volume', 14)} ÁUDIO LOCAL</h3>
          ${toggleSetting('Ouvir neste computador', 'Liga a saída local do sintetizador das LUMI Keys (monitor)', 'monitor', lumi.monitor)}
          <label class="setting-range">
            <span>Volume do monitor</span>
            <input type="range" min="0" max="1.2" step="0.01" value="${lumi.masterVolume}" data-setting="monitorVolume" data-format="pct" style="--fill:${volumePct}%" />
            <output>${fmtPct(lumi.masterVolume, 0)}</output>
          </label>
          <p class="hint">O <b>OUVIR</b> toca as LUMI nas caixas deste PC. O áudio enviado ao LoopForge pelo link é separado: se a entrada do LoopForge estiver monitorada, desligue o OUVIR para não ouvir em dobro (eco).</p>
        </section>

        <section class="settings-section">
          <h3>${icon('mesa', 14)} JANELA</h3>
          ${desktop
            ? toggleSetting('Sempre na frente', 'Mantém a janela do DeskForge acima das outras', 'alwaysOnTop', s.alwaysOnTop)
            : infoRow('Modo', 'Navegador (sem janela dedicada)')}
          ${infoRow('Tela inicial', 'MESA (F1)')}
        </section>

        <section class="settings-section">
          <h3>${icon('link', 14)} LINK COM O LOOPFORGE</h3>
          ${toggleSetting('Integração com o LoopForge', 'Desligue para usar o DeskForge sozinho: LUMI, metrônomo local e simuladores continuam funcionando.', 'integration', s.integration)}
          ${infoRow('Endereço', 'ws://127.0.0.1:4700/ws/rig')}
          ${infoRow('Estado', linkLabel, status.appConnected ? 'ok' : '')}
          ${infoRow('Versão do LoopForge', status.version || '—')}
          ${infoRow('Fluxo PCM', s.integration && status.streaming ? `${Math.round(status.bytesPerSecond / 1024)} kB/s · ${(app.audio.sampleRate / 1000).toFixed(1)} kHz` : 'parado')}
          <p class="hint">Com a integração ligada, o DeskForge entra na ponte local como instrumento <b>DeskForge</b>. O LoopForge recebe o áudio das LUMI na entrada de link (exibida como <b>RigForge (link)</b>) e o DeskForge controla a mesa pelos mesmos comandos internos do LoopForge. Desligada, o DeskForge vira um programa independente: as LUMI tocam, o transporte do topo vira um metrônomo local e os aparelhos continuam como simuladores.</p>
        </section>

        <section class="settings-section">
          <h3>${icon('folder', 14)} DADOS SALVOS</h3>
          ${infoRow('Memórias do RC-505', `${memories} de 99 ocupada${memories === 1 ? '' : 's'}`)}
          ${infoRow('Templates do Launch XL', '8 usuário + 8 fábrica')}
          <div class="setting-actions">
            <button class="btn small" type="button" data-action="export-config">${icon('save', 14)} EXPORTAR AJUSTES</button>
            <button class="btn small" type="button" data-action="clear-rc-memories">LIMPAR MEMÓRIAS DO RC</button>
            <button class="btn small danger-ghost" type="button" data-action="reset-all">RESTAURAR PADRÕES</button>
          </div>
          <p class="hint">Tudo fica no armazenamento local deste computador (localStorage). Nada é enviado para a nuvem.</p>
        </section>

        <section class="settings-section">
          <h3>${icon('info', 14)} SOBRE</h3>
          ${infoRow('DeskForge', `v${esc(app.version || APP_VERSION)} · ${esc(app.platform)}`)}
          ${infoRow('Licença', 'AGPL-3.0-or-later')}
          ${infoRow('Família Forge', 'LoopForge · RigForge · DeskForge')}
        </section>
      </div>
    </div>
  </div>`;
}

export function helpModalHtml(_app: DeskApp): string {
  return `<div class="modal-backdrop" data-modal-backdrop>
    <div class="modal help-modal" role="dialog" aria-modal="true" aria-label="Ajuda do DeskForge">
      <div class="modal-head">
        <div><div class="eyebrow">AJUDA RÁPIDA</div><h2>COMO USAR O DESKFORGE</h2></div>
        <button class="icon-btn" type="button" data-action="modal-close" aria-label="Fechar">${icon('close', 18)}</button>
      </div>
      <div class="help-scroll">
        <section>
          <h3>${icon('mesa', 14)} TELAS E ATALHOS</h3>
          <p><kbd>F1</kbd> MESA · <kbd>F2</kbd> RC-505MKII · <kbd>F3</kbd> LUMI KEYS · <kbd>F4</kbd> LAUNCH XL.<br>
          <kbd>Espaço</kbd> toca/pausa o LoopForge. <kbd>Esc</kbd> corta todas as notas (pânico).<br>
          Nos knobs: arraste para cima/baixo, use a roda do mouse, setas do teclado ou duplo clique para zerar.</p>
        </section>
        <section>
          <h3>${icon('link', 14)} LINK COM O LOOPFORGE</h3>
          <p>Com o LoopForge aberto, o DeskForge conecta sozinho em <code>ws://127.0.0.1:4700/ws/rig</code> como instrumento. O som das LUMI chega ao LoopForge pela entrada de link (<b>RigForge (link)</b>), pronta para gravar. Os três aparelhos controlam a mesa pelos comandos internos do LoopForge.<br>
          A integração pode ser desligada no <b>chip do topo</b> ou nos <b>Ajustes</b>: o DeskForge funciona sozinho, com as LUMI, o metrônomo local (transporte do topo) e os simuladores.</p>
        </section>
        <section>
          <h3>${icon('rc505', 14)} RC-505MKII</h3>
          <p><b>Banco A</b> mostra as faixas 1–5 do LoopForge; <b>Banco B</b>, as faixas 4–8.<br>
          <b>REC/PLAY</b> grava (ou cancela se armada/gravando); <b>STOP</b> silencia (mute); <b>FX</b> liga/desliga os sends de reverb e delay; <b>ALL START/STOP</b> controla o transporte.<br>
          <b>ENTER</b> salva a mesa atual na memória selecionada; as setas ◀ ▶ recordam memórias. <b>MENU</b> alterna as páginas FAIXA/MASTER dos knobs. <b>LOOP</b> muda o tamanho do loop (só com as faixas vazias).</p>
        </section>
        <section>
          <h3>${icon('lumi', 14)} LUMI KEYS (2× PIANO M)</h3>
          <p>Cada unidade tem timbre, oitava, escala, tônica, esquema de cores e volume próprios. Toque nas teclas com o mouse/dedo:<br>
          <b>Strike</b> = posição vertical do toque; arraste ↔ para <b>Glide</b> (semitons); arraste ↕ para <b>Pressão</b>; a velocidade ao soltar define o <b>Lift</b>.<br>
          No computador, o teclado QWERTY toca: <kbd>Z S X D C V G B H N J M</kbd> na LUMI 1 e <kbd>Q 2 W 3 E R 5 T 6 Y 7 U</kbd> na LUMI 2.</p>
        </section>
        <section>
          <h3>${icon('launch', 14)} LAUNCH CONTROL XL</h3>
          <p>Colunas 1–8 = faixas 0–7 do LoopForge. Fileira A = send de reverb; Fileira B = send de delay; Fileira C = panorama; faders = volume.<br>
          <b>Track Focus</b> seleciona a faixa; <b>Track Control</b> age conforme o modo (Device = Reverse, Mute, Solo, Rec Arm). Os 8 templates de usuário têm linhas configuráveis; os 8 de fábrica usam o canal 9–16. Cada troca de template registra o SysEx <code>F0 00 20 29 02 11 77 {template} F7</code> no log MIDI.</p>
        </section>
        <section>
          <h3>${icon('wave', 14)} DICAS DE USO</h3>
          <p>Se o LoopForge estiver monitorando a entrada, desligue o botão <b>OUVIR</b> do DeskForge para evitar áudio em dobro.<br>
          Ao gravar com o transporte parado, o LoopForge faz uma contagem antes de gravar; espere o count-in e toque as LUMI.<br>
          Loop e métrica ficam travados quando há áudio gravado. O botão <b>LIGAR</b> na tela inicial libera o áudio do navegador.</p>
        </section>
      </div>
    </div>
  </div>`;
}
