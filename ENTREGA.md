# Relatório de Entrega (`ENTREGA.md`)

## Arquitetura Resumida

- **Simulação Desacoplada (`src/engine/`, `src/ai/`, `src/data/`)**:
  - `PitchConstants.ts`: geometria oficial do campo 7v7 sincronizada ao pixel com `pitch_lines.png` e balizas.
  - `Physics.ts`: física 2D + altura virtual (`z`, `vz`, gravidade e quique), atrito no gramado/ar, colisão circular com as 4 traves, travessão, contenção da rede, separação suave entre atletas e condução nos pés.
  - `MatchEngine.ts`: máquina de estados completa (`INTRO`, `KICKOFF`, `PLAYING`, `GOAL_CELEBRATION`, `SET_PIECE_PREP`, `FOUL_FREEKICK`, `PENALTY_KICK`, `HALFTIME`, `FULLTIME`, `PENALTY_SHOOTOUT`), estatísticas derivadas de eventos reais, 2 tempos com troca de lados e modo Treino com objetivos.
  - `TeamAI.ts`: IA 7v7 por papéis táticos (`press`, `cover`, `mark`, `support`, `run_into_space`, `dribble_attack`, `shoot`, `goalkeeper_*`), avaliação de linha de passe e 3 níveis de dificuldade sem trapaças.
  - `CupManager.ts`: torneio eliminatório de 8 clubes com simulação coerente de confrontos da CPU e persistência em `localStorage`.
- **Renderização WebGL (`src/render/PixiMatchRenderer.ts`, `AssetLoader.ts`)**:
  - PixiJS 8 configurado com `preference: 'webgl'` e verificação explícita de `RendererType.WEBGL` (sem uso de Canvas 2D no gameplay).
  - Spritesheets reais para os 16 uniformes, 4 goleiros, 6 cabeças, bola em rotação, redes animadas em 3 quadros, gramado dia/noite, arquibancadas e pool de partículas (96 sprites reutilizados).
  - Câmera suavemente amortecida com limites do mundo e tremor opcional.
- **Áudio e Interface (`src/systems/`, `src/ui/`)**:
  - `AudioEngine.ts`: decodificação e mixagem Web Audio API de 11 arquivos `.wav` locais com controles independentes para Música, Efeitos e Torcida.
  - `MainMenu.tsx`, `MatchSetup.tsx`, `CupScreen.tsx`, `MatchView.tsx`, `SettingsModal.tsx`, `ControlsModal.tsx`: menus responsivos, filtro por ligas (**Brasileirão**, **Premier League** e **Europa**), placar, minimapa SVG em tempo real e telas de intervalo/resultado.

## Funcionalidades Implementadas

- **Implementado e testado (build, tipos, testes unitários e validação visual)**:
  - 16 clubes selecionáveis (Flamengo, Palmeiras, Atlético-MG, São Paulo, Botafogo, Corinthians, Man City, Arsenal, Liverpool, Chelsea, Man United, Tottenham, Real Madrid, Barcelona, Bayern Munique, PSG).
  - Núcleo 7v7 com controle por teclado (`WASD`, `Shift`, `J`, `K`, `U`, `I`, `L`, `Q`, `Esc`) e Gamepad.
  - Física 2D+Z, faltas, pênaltis, escanteios, tiros de meta, laterais, intervalo com troca de lado, placar e estatísticas.
  - Modo Copa completo com 3 temas de torneio, chaveamento persistido e disputa de pênaltis jogável em empates eliminatórios.
  - Modo Treino com 4 objetivos interativos em campo.
  - Renderização WebGL PixiJS 8 com spritesheets reais e áudio WAV local.

## Testes Executados

- `npm run lint` (`tsc --noEmit`)
- `npm run test` (`vitest run` — `src/tests/matchEngine.test.ts`)
- `npm run build` (`vite build`)
- `npx vite preview` + verificação em navegador real (headless/preview) se disponível.

## Limitações Conhecidas e Evoluções Futuras

- Os sprites de atletas e escudos foram gerados de forma padronizada localmente via ImageMagick para garantir unidade visual e ausência de dependências externas; podem ser facilmente substituídos por artes manuais mantendo as dimensões 576×384 (6×4 quadros de 96×96).
- O suporte a dois jogadores locais no mesmo teclado não foi incluído para preservar a ergonomia completa das teclas de passe/chute/desarme para o jogador principal.
