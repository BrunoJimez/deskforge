# DeskForge 1.0.0

A mesa de controladores ao vivo do ecossistema Forge: o BOSS RC-505MKII, duas
ROLI LUMI Keys (Piano M) e o Novation Launch Control XL simulados num só app,
ligados ao LoopForge local.

## Novidades

- **Primeira versão do DeskForge**, o terceiro programa da família Forge
  (LoopForge · RigForge · DeskForge).
- **Tela MESA (F1)** com o estado do link, o passo a passo de conexão, cartões dos
  três aparelhos, as 8 faixas do LoopForge e o fluxo de sinais.
- **BOSS RC-505MKII (F2)**: cinco faixas por banco (A = faixas 1–5, B = 4–8),
  REC/PLAY (gravar ou cancelar), STOP (mute), TRACK (selecionar), faders de
  volume, OUTPUT LEVEL, INPUT FX (filtro, drive, reverb, delay), TRACK FX
  (reverb, delay, reverse, solo), TAP tempo, RHYTHM (metrônomo), LOOP (tamanho
  do loop), knobs em páginas FAIXA/MASTER, LCD estilizado e **99 memórias**
  salvas no próprio computador.
- **2× ROLI LUMI Keys / Piano M (F3)**: 48 teclas 4D (Strike, Glide, Pressão,
  Lift), sintetizador polifônico próprio com 6 presets, 19 escalas, 5 esquemas
  de cores, oitava e volume por unidade, teclado QWERTY e monitor local (OUVIR).
- **Novation Launch Control XL (F4)**: 8 canais com faders, 3 fileiras de knobs,
  Track Focus, Track Control (Device, Mute, Solo, Rec Arm), navegação e 16
  templates (8 de usuário configuráveis + 8 de fábrica) com log MIDI/SysEx.
- **Link direto com o LoopForge** via WebSocket local (`/ws/rig`): o áudio PCM
  das LUMI entra na mesa como instrumento e os três aparelhos controlam as
  faixas e o transporte pelos comandos internos do LoopForge.
- **Modo offline**: sem o LoopForge, os aparelhos continuam visíveis e o
  sintetizador das LUMI toca localmente pelo OUVIR.

## Instalação

- Windows 10/11 64 bits.
- Instalador único (`DeskForge-Setup-1.0.0.exe`), por usuário, com atalhos na
  Área de Trabalho e no menu Iniciar.
- O LoopForge é opcional, mas necessário para gravar as LUMI nas faixas e
  controlar a mesa.
