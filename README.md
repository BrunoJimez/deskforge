# DeskForge

**Mesa de controladores ao vivo para PC, com link direto para o LoopForge.**

O DeskForge simula três aparelhos de palco num só app: o **BOSS RC-505MKII**
(loopstation de 5 faixas), duas **ROLI LUMI Keys / Piano M** (teclados 4D) e o
**Novation Launch Control XL** (controlador de 8 canais). Tudo controla o
**LoopForge** local: as faixas, o transporte, o master e a gravação.

Interface em português, visual de console retrô (verde-lima sobre preto, com as
cores de cada aparelho), pensada para telas de toque.

---

## Recursos

- **MESA**: estado do link, passos de conexão, cartões dos aparelhos, 8 faixas e fluxo de sinais
- **BOSS RC-505MKII**
  - Banco A = faixas 1–5 · Banco B = faixas 4–8
  - REC/PLAY (gravar ou cancelar), STOP (mute), TRACK (selecionar), faders de volume
  - OUTPUT LEVEL, INPUT FX (filtro, drive, reverb, delay) e TRACK FX (reverb, delay, reverse, solo)
  - TAP tempo, RHYTHM (metrônomo), LOOP (1/2/4/8/16 compassos)
  - Knobs em páginas FAIXA (pan, graves, médios, agudos) e MASTER (filtro, drive, reverb, delay)
  - LCD estilizado e **99 memórias** salvas no computador
- **2× ROLI LUMI Keys / Piano M**
  - 24 teclas RGB por unidade (2 oitavas), 48 no total, com 4D Touch: Strike, Glide, Pressão e Lift
  - Sintetizador polifônico próprio com 6 presets (Piano M, FM, pad, acid, cordas, baixo)
  - 19 escalas, tônica, 5 esquemas de cores, oitava, glide e volume por unidade
  - Teclado QWERTY e monitor local (OUVIR)
- **Novation Launch Control XL**
  - 8 colunas, 3 fileiras de knobs, 8 faders e pares de botões Track Focus / Track Control
  - Modos Device (reverse), Mute, Solo e Rec Arm
  - 16 templates (8 de usuário + 8 de fábrica), editor de linhas e log MIDI/SysEx
- **Link ao vivo com o LoopForge** via WebSocket local: áudio PCM estéreo das LUMI
  e controle das 8 faixas, transporte e master
- **Integração opcional**: um interruptor no topo, na MESA ou nos Ajustes desliga o
  link; o DeskForge segue sozinho com as LUMI, o metrônomo local e os simuladores
- **Funciona offline**: sem o LoopForge, os aparelhos continuam disponíveis e as
  LUMI tocam localmente pelo OUVIR
- **Persistência** de memórias do RC, templates do Launch e preferências no próprio computador

## Telas

| Tela | O que faz |
| --- | --- |
| **MESA** | Link com o LoopForge, checklist, aparelhos, faixas e fluxo de sinais |
| **RC-505** | Loopstation: faixas, gravação, faders, FX, knobs e memórias |
| **LUMI** | Os dois teclados 4D, presets, escalas, cores e monitor |
| **Launch XL** | Controlador de 8 canais, templates, editor e log MIDI |

## Controles rápidos

- `F1`–`F4` trocam de tela
- `Espaço` toca/pausa o LoopForge
- `Esc` pânico (corta todas as notas)
- LUMI 1 pelo teclado: `Z S X D C V G B H N J M`
- LUMI 2 pelo teclado: `Q 2 W 3 E R 5 T 6 Y 7 U`
- Nos knobs e faders: arraste, use a roda do mouse, setas do teclado ou duplo clique para zerar

## Link com o LoopForge

1. Instale e abra o **LoopForge** neste computador.
2. Abra o **DeskForge**: o link conecta sozinho em `127.0.0.1:4700`.
3. O chip do link fica **AO VIVO** e o áudio das LUMI começa a ser transmitido.
4. No LoopForge, grave nas 8 faixas normalmente; o DeskForge controla a mesa.
5. Se você monitorar a entrada no LoopForge, desligue o **OUVIR** do DeskForge
   para não ouvir em dobro (eco).

## Instalação (Windows)

O instalador `DeskForge-Setup-1.0.0.exe` instala só para o usuário atual, cria atalhos na
área de trabalho e no menu Iniciar e abre o DeskForge ao terminar. Veja
[COMO_INSTALAR.txt](COMO_INSTALAR.txt) para o passo a passo.

Como o aplicativo ainda não tem certificado de assinatura, o Windows SmartScreen pode
exibir um aviso na primeira execução: clique em **Mais informações** e depois em
**Executar assim mesmo**.

## Desenvolvimento

```bash
npm install
npm run dev        # Vite em http://127.0.0.1:5175
npm run desktop    # Electron com o build local
npm run dev:desktop # Electron apontando para o Vite
npm run build      # typecheck + build de produção
npm run installer  # instalador NSIS em release/
```

Stack: Vite + TypeScript + Web Audio/AudioWorklet + Electron, sem framework de UI.

## Família Forge

- [LoopForge](https://github.com/BrunoJimez/loopforge) — a loopstation de 8 faixas
- [RigForge](https://github.com/BrunoJimez/rigforge) — estação de instrumentos e controladores
- **DeskForge** — a mesa de controladores ao vivo

## Licença

AGPL-3.0-or-later. Veja [LICENSE](LICENSE).
