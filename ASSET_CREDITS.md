# Créditos de Assets (`ASSET_CREDITS.md`)

Todos os recursos visuais e sonoros utilizados em **Futebol: Lendas da Arena** estão armazenados localmente em `public/assets/` e são originais do projeto, sem dependência de CDNs ou serviços externos em tempo de execução.

| Caminho / Grupo | Descrição | Origem e Licença |
| --- | --- | --- |
| `public/assets/pitch/pitch_turf_day.jpg` | Textura de gramado esportivo top-down (dia) | Arte original gerada para o projeto (uso livre no repositório). |
| `public/assets/pitch/pitch_turf_night.jpg` | Textura de gramado esportivo top-down (noite sob refletores) | Arte original gerada para o projeto (uso livre no repositório). |
| `public/assets/pitch/stadium_crowd_stands.jpg` | Arquibancadas e torcida estilizada em vista superior | Arte original gerada para o projeto (uso livre no repositório). |
| `public/assets/ui/hero_stadium_backdrop.jpg` | Cenário de estádio para tela inicial | Arte original gerada para o projeto (uso livre no repositório). |
| `public/assets/ui/menu_trophy_cup.jpg` | Troféu dourado da Copa para tela de campeão | Arte original gerada para o projeto (uso livre no repositório). |
| `public/assets/players/kit_*.png`, `gk_*.png`, `heads_sheet.png` | Spritesheets animados (576×384, 24 quadros) dos 16 uniformes, 4 goleiros e 6 variações de cabeça/cabelo | Sprites vetoriais originais renderizados localmente via `scripts/generate_assets.py` (ImageMagick). |
| `public/assets/pitch/pitch_lines.png`, `goal_*_sheet.png`, `ball_spritesheet.png`, `*_shadow.png`, `corner_flag.png` | Marcações 7v7, balizas com animação de rede, bola em 4 quadros e sombras suaves | Sprites originais gerados localmente via `scripts/generate_assets.py`. |
| `public/assets/ui/crests/*.png`, `selection_ring.png`, `target_ring.png` | 16 escudos originais dos clubes e anéis indicadores | Arte original gerada localmente via `scripts/generate_assets.py`. |
| `public/assets/effects/*.png` | Tufos de grama/poeira, flash de chute, rastro da bola e confetes | Sprites originais gerados localmente via `scripts/generate_assets.py`. |
| `public/assets/audio/*.wav` | Efeitos de chute, passe, trave, apitos, defesa, torcida, comemoração de gol, clique de menu e música tema | Áudio original sintetizado localmente em PCM WAV via `scripts/generate_assets.py` (domínio do projeto / CC0). |
