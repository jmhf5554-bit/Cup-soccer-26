# Futebol: Lendas da Arena

Jogo arcade de futebol **7 contra 7** em tempo real construído com **TypeScript**, **Vite**, **PixiJS 8 (WebGL)**, **React** e **Tailwind CSS**, reunindo clubes do **Brasileirão**, **Premier League** e **Europa**.

## Requisitos

- Node.js 18+ (ou 20+)
- Navegador moderno com suporte a WebGL (Chrome, Edge, Firefox ou Safari)

## Instalação e Execução

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`.

### Build de Produção e Testes

```bash
npm run lint     # Verificação de tipos TypeScript
npm run test     # Testes automatizados da simulação, regras e IA (Vitest)
npm run build    # Gera versão otimizada em dist/
npm run preview  # Visualiza o build de produção localmente
```

## Clubes Disponíveis (16 Clubes · Elencos 7v7)

- **Brasileirão:** Flamengo, Palmeiras, Atlético-MG, São Paulo, Botafogo, Corinthians
- **Premier League:** Man City, Arsenal, Liverpool, Chelsea, Man United, Tottenham
- **Europa:** Real Madrid, Barcelona, Bayern Munique, PSG

Cada clube possui escudo próprio, cores e padrões de uniforme distintos, estilo tático, formação (**2-3-1** ou **3-2-1**) e 7 atletas com atributos reais (`velocidade`, `aceleração`, `fôlego`, `passe`, `finalização`, `desarme` e atributos de goleiro).

## Controles

| Tecla | Ação |
| --- | --- |
| `W A S D` / Setas | Mover atleta em 8 direções (ou mirar nos pênaltis) |
| `Shift` | Arrancar / correr (consome fôlego) |
| `J` | Passe rasteiro direcionado / reposição |
| `U` | Passe em profundidade |
| `I` | Lançamento alto com arco e quique |
| `K` (segurar/soltar) | Chute com medidor de potência e zona verde de precisão |
| `L` | Desarme em pé ou carrinho (quando em arrancada) |
| `Q` | Alternar atleta selecionado |
| `Esc` | Pausar / retomar partida |

Também há suporte automático a controles padrão (**Gamepad**).

## Regras 7v7 e Modos

- **Formato 7v7:** 6 atletas de linha + 1 goleiro por equipe, dois tempos (2, 3 ou 5 minutos por tempo) com troca de lado no intervalo e sem impedimento.
- **Regras completas:** laterais, escanteios, tiros de meta, faltas, pênaltis por falta na área e disputa de pênaltis jogável no mata-mata.
- **Modos:** Jogo Rápido, Modo Copa (chaveamento eliminatório de 8 clubes salvo no navegador) e Treino Livre com objetivos práticos.
