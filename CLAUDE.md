# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Frontend (Vite + React)
npm run dev          # dev server on :5173
npm run build        # production build
npm run lint         # TypeScript check (no emit)

# Backend (Hono server)
npm run dev:server   # dev server on :4000

# Deploy
npm run deploy:cloudflare   # build + wrangler deploy

# Self-tests (run with tsx, no test runner)
npm run test:causal
npm run test:field-zones
npm run test:quick-engaged
npm run test:quick-clutch
npm run test:plano          # SMART-PROFILE: plano custodiado no servidor
npm run test:smart-profile
npm run test:uma-verdade    # Fase 0: 0 gols no aparelho + 200 partidas placar == custódia
npm run test:respeito       # Respeito (docs/RESPEITO.md): 47 medalhas, 9 níveis, nada comprado conta, sobrevive à virada
npm run estudo:respeito     # quanto cada coisa paga de EXP hoje e em quantos dias cada nível chega
npm run test:lancamento       # jogo fechado até 03/01/2027 10:10 BRT: porta do site, do servidor e do banco (docs/OLEFOOT-ENGAJADO.md §8)
npm run test:criar-cartas      # CRIAR CARTAS de qualquer jogador (painel Jogadores > Criar cartas): arquivo → carta → o que falta → venda, rotas reais num banco descartável
npm run test:cartas-numeradas  # cartas numeradas (docs/CARTAS-NA-SOLANA.md): Pix segura a vaga, pagar dá o número, nunca a 96ª
npm run test:carta-na-rede     # a carta na Solana, numa Solana local com o programa oficial (sem dinheiro)
npm run test:verso-lugano      # o verso das cartas do Lugano (src/album/lugano.ts) × legend.json × skills.py: número, habilidade e bônus são os do jogo
npm run gerar:midias-solana     # imagem e vídeo de cada carta de um jogador para a Solana (-- <jogador> <pasta>); npm run cartas:midias sobe no Arweave (teste; --de-verdade é para sempre)
npm run test:lendas-eternas    # quem já partiu (Palhinha) fica em Lendas e sai do mercado: src/data/eternas.ts
npm run test:missoes-do-dia  # missões do dia contam em qualquer partida (telas: docs/SIMPLIFICACAO-2027.md)
npm run test:historia       # Modo história (docs/HISTORIA.md): ordem dos capítulos, prêmio único, escolhas, missões, medalhas, cansaço, card do craque, save
npm run estudo:historia     # % de vitória contra cada chefe por tipo de clube (N=1000 fecha os números)
npm run test:muro           # O Muro e o desafio por link (docs/HISTORIA.md): filtro do nome público, publicar/denunciar/apagar, preview do WhatsApp por link, Segura a bronca (mesma partida pra todos, decisão muda o fim)
npm run gerar:og            # refaz as imagens de preview dos links (public/og); GRAVAR=1 npx tsx scripts/escolher-sementes.mts refaz as partidas do desafio
npm run test:criar-partida  # Criar Partida (docs/CRIAR-PARTIDA.md): duelo ao vivo — motor pvp (gol de fora decidido por quem ataca), espelho do convidado, sala (escolhas, fim, W.O. só no apito)
npm run test:motor-posses   # Fase 1: bateria de 1.000 partidas com os intervalos travados (motor de posses)
npm run test:prova-de-causa # Fase 3: causa nula é nula, marcar tira o alvo do jogo, determinística
npm run test:arena          # Fase 4: assumir o lance (Python + conta + filme da arena no campo)
npm run test:plano-salvo    # Fase 4: o adversário ausente joga pelo plano salvo (1.000 partidas)
npm run estudo:gol-com-comando  # critério do plano: % dos gols com comando ativo (meta 35–50%)
npm run estudo:tempo-de-tela    # critério do plano: tempo de tela da partida no modo Lances (meta ≤ 4 min)
npm run estudo:diretor          # Etapa 5 — o diretor (src/partidaViva/diretor.ts): Relâmpago ~3 min e Estendido ~5 min (±15%), todo gol visto, 1+ lance de cada time, 0 cortes secos (50 partidas por modo)
npm run regua:continuidade      # fio entre posses e lances no 2D, pisca de papel, cortes; MODO=relampago|estendido toca como o aparelho com o diretor (só os lances encenados, o relógio espera o pré-roll)
npm run estudo:jogo-2d          # o que o campo 2D mostra entre os lances: bolas tocadas, tamanho do passe, tabelas (RITMO=fixo = relógio antigo)
npm run estudo:sem-bola         # o jogo sem a bola: opções de passe, marcação, cobertura, linha (semBola.ts)
npm run test:camera-3d          # câmera do gol no 3D: bola no quadro no chute, na comemoração e no replay (40 partidas)
npm run test:espetaculo       # a festa junta o time, os rivais voltam andando, ninguém fica preso
npm run test:leitura          # a leitura da cabine é verdade? espaço aceso = mais solto, linha rompida = mais perigo, futuros não entregam o desfecho, duelo com ponto
npm run regua:adrenalina       # câmera de longe: cabeça ≤ 12 px, bola ≥ 99% no quadro, zoom do perigo × da calma, janelas de ouro por partida (SEM=1 / PERTO=1 comparam)
npm run regua:corpo-3d          # Match Director 2.0 (docs/MATCH-DIRECTOR-2.md): corpo 3D nos toques — preparo, contato na hora, pé na bola, pé patinando (SEM_PREPARO=1 = antes)
npm run regua:goleiro          # goleiro nos gols: a bola nunca atravessa o corpo dele (G1 = 0%), e ele reage (06/12: 21%→0% furados, 81%→27% parado)
npm run test:relogio        # relógio único: minuto e campo no mesmo tempo em 1×/2×/4×; lance 3D e decisão sempre 1×
npm run test:voz                # comando de voz (protótipo): a frase vira o comando certo
npm run test:player-lab         # Player Lab: DNA, migração, semente, fábrica de 50 atletas sem clones, ZIP (docs/PLAYER-LAB.md)
npm run test:criar-jogador      # Create Your Player (docs/CREATE-YOUR-PLAYER.md): 5 fotos → jogador 3D NO APARELHO — reducer (1 por conta), força de entrada, perfis lendários (100, nascem 89 no formato do craque, sorteio preso ao clube, evolução rumo ao pico), cortes, cabelo leve, assinatura de forma
npm run test:contatos           # Player Factory: a marca de contato de cada golpe de pé confere com o clipe (pé que bate, apoio, hora; --json = ficha por clipe)
npm run regua:deformacao        # Player Factory: 11 poses extremas no corpo-padrão, % de malha amassada por junta (rig cru; precisa do JOHN, fora do git)
npm run bateria:corpo           # 20 partidas no corpo JOHN (fora do git): corpo fantasma, gramado, irregularidades, rede e trave; scripts/bateria-comparar.mts antes × depois (docs/BATERIA-CORPO.md)
npm run test:uniforme           # uniforme: shader antigo idêntico (hash), tecido/estampa montam, DNA, cores da estampa, caimento atlético sem a coxa furar
python3 server/smartfield/estudo_espaco.py --n 400   # decisão com espaço: o passe procura a célula mais livre (sem ver × vendo)
python3 server/smartfield/estudo_dez.py <pasta>   # as partidas gravadas (planos .json) × as épicas anotadas: nota 0–10 do jogo (docs/match-engine/DEZ-PARTIDAS-3D.md)
npm run estudo:tecnico      # Etapa 7 — técnico do adversário (tecnico.py): reage, histerese 0, faz sentido, pesa, não vira atalho
npm run estudo:aprende      # F7 inovar 4 — o técnico deles lê o hábito do manager (tecnico.habito): posse → pressão, ataque → contra-ataque; pesa pro lado prometido, vitória ±6 pp, sem hábito nada
npm run estudo:psicologia   # Etapa 7 — nervos no começo, confiança de quem marcou, equilíbrio ±2 pp (2.000; com 600 é ruído)
npm run estudo:skills       # Etapa 7 — skill no duelo (skills.py): dispara 5–60 por partida, mexe só em quem tem, sem atalho
npm run estudo:posicao      # Etapa 7 — fora de posição (posicao.py): na posição dele nada muda, outra linha custa mais que outro lado
npm run estudo:niveis       # Etapa 8 — instantânea × completa: mesmo placar, plano 174 → 2 KB, tempo (meta < 5 ms não sai cortando peças)
npm run test:so-placar      # Etapa 8 — SÓ PLACAR (soPlacar.ts) = curva do motor (niveis_curva.json, --curva regrava), fio por partida, liga inteira; mede o runMatchMinute e a fórmula da Liga Global
npm run estudo:comandos     # nenhum comando vira atalho + cada comando mexe no jogo pro lado que promete (rodar com 1.000; 300 é ruído de ±4 pp)
npm run regua:legacy        # RÉGUA DO LEGACY (09/12): a nota 0–10 da partida no campo (docs/match-engine/LEGACY-BETA-PLANO.md §5); itens 8–10 manuais em scripts/regua-legacy-manual.json
npm run regua:partida       # RÉGUA DA PARTIDA (26/11): continuidade (saltos da bola/jogadores), BOLA FANTASMA (G1–G3, 27/11), CORPO/GOLEIRO/FALTA (H1–H4, F1, 27/11 — corpo.ts), posse encadeada, consequência dos eventos, comando do manager, tempo de tela (o do diretor: Relâmpago ≤ 4 min) — nota 0–10
npm run test:custodia       # custódia exata (placar/gols/finalizações = planos + escolhas)
npm run estudo:fase0        # equilíbrio antes × depois (1.000 partidas; N=200 pra rápido)
# (test:spirit-machine, test:awareness e test:analytics já falham na base — 09/10)
# ... see package.json for full list

# SmartField snapshot (Python)
python smartfield/smartfield_debug.py --snapshot
```

## Architecture Overview

### Frontend (React + Zustand)
- **`src/game/`** — central game state: `OlefootGameState` (Zustand store via `GameProvider`). All match/team/economy mutations go through `reducer.ts` dispatched via `useGameStore`.
- **`src/App.tsx`** — route tree. All pages are lazy-loaded. The `RequireRegistration` guard wraps authenticated routes.
- **`src/pages/`** — route-level pages (MatchQuick, MatchQuickEngaged, MatchPenaltyV2, MatchGlobal, Postgame, etc.). `/match` só redireciona para `/match/quick`.
- **`src/admin/`** — admin dashboard, panels, GameSpirit teach/reference tools.

### Backend (Hono on Node)
- **`server/src/index.ts`** — Hono server on port 4000 with CORS.
- Routes: `gameSpirit`, `health`, `matches`, `pinataMedia`, `positionCoach`.
- Uses OpenAI for GameSpirit decisions and match context.

### Match Engine — layered architecture

| Layer | Location | Role |
|---|---|---|
| Quick truth (production) | `server/smartfield/match_simulator.py` → **`motor_posses.py`** (default) via `POST /api/match/quick-plan` | Deterministic per-seed match plan (events, xG, momentum, analyst beats, chains; dice per minute `seed|minuto`). **Motor de Posses (Fase 1)**: 1–3 possessions per minute with game-time `t0/t1` (Etapa 3, default since 06/12; `minuto: "posse"` or `OLEFOOT_MINUTO=posse` = the old one possession per minute), 3×3 grid, occupation by formation, attribute duels, personal cards, expelled off the map; same MatchPlan output. `motor: "minutos"` or `OLEFOOT_MOTOR=minutos` = old minute engine (`simulate_minutos`). Replayed by `src/match/QuickPlanPlayer.tsx` |
| **Uma verdade só (Fase 0)** | `server/src/lib/partida/placar.ts` (shared by client and custody) | Every goal is a `decisivo` with outcomes per option, penalties come with outcomes per taker (`decisivo.py`). The client only **chooses**; the score is `golDoLance(lance, escolhas)`; the server recomputes it exactly (`custodia.ts`). Style/formation/analyst/reaction/sub/shout/order/legend only reach the result via `from_minute` replans. |
| Background truth | `src/engine/runMatchMinute.ts` → `src/gamespirit/GameSpirit.ts` | Minute-by-minute resolution for `auto` (league catch-up, CPU matches) |
| Engine types | `src/engine/types.ts` | `PitchPlayerState`, `MatchEventEntry`, `MatchMode` |
| SmartField | `src/smartfield/smartfieldBridge.ts` | Loads Python-generated `smartfield_snapshot.json`; exposes zone anchors, tactical geometry |

**No visual (moving-players) match exists today.** All earlier attempts (Babylon, Yuka/TacticalSimLoop, test2d, classic) were removed — see `docs/PARTIDA-VIVA-PLANO.md` for the approved plan (one truth on the server, action chains, TS choreographer, PixiJS stage). Donor code (`teamShape`, `tacticalPositioning`, `ballTrajectory`, `applyAttrsToMovement`) lives in git history at commit `12e57c7` (e.g. `git show 12e57c7:src/engine/test2d/teamShape.ts`).

### Coordinate Systems (critical to understand)
- **Engine coordinates**: 0–100 (percentage of field). Used in `PitchPlayerState.x/y`.
- **World meters**: X = 0–105m (home goal → away goal), Z = 0–68m (width). Used in physics/math.
- **Conversion**: `uiPercentToWorld()` / `worldToUiPercent()` in `src/simulation/field.ts`.
- Home attacks toward +X. Away attacks toward -X (mirrored).

### Match Modes
- `quick` — Partida Rápida (official mode; with `VITE_QUICK_PLAN_ENABLED=1` it runs the Python plan via `MatchQuickEngaged`).
- `auto` — simulated with events, no pitch (background league / catch-up).

### Key Domain Types
- `PitchPlayerState` (`src/engine/types.ts`) — player on pitch: `x/y` (engine %), `slotId`, `role`, `heading`, `fatigue`, `attributes`, `cognitiveArchetype`.
- `FormationSchemeId` — `'4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '4-5-1' | '5-3-2' | '3-4-3'`.
- `FORMATION_BASES` (`src/match-engine/formations/catalog.ts`) — normalized `nx/nz [0,1]` slot positions per formation.
- `SpiritPhase` / `SpiritOverlay` (`src/gamespirit/spiritSnapshotTypes.ts`) — GameSpirit state machine phases.

### GameSpirit (AI Narrator/Coach)
- `src/gamespirit/GameSpirit.ts` — core: resolves shots, goals, narrative from `SpiritContext`.
- `src/gamespirit/admin/` — admin tools: teach client, create player from prompt, runtime truth.

### SmartField (Python + TS Bridge)
- `smartfield/smartfield_engine.py` + `smartfield_schema.py` — authoritative Python tactical geometry engine.
- `src/smartfield/smartfield_snapshot.json` — static export consumed at runtime by `smartfieldBridge.ts`.
- Regenerate snapshot: `python smartfield/smartfield_debug.py --snapshot`.

### State Persistence
- `src/game/persistence.ts` — rehydrate/migrate `OlefootGameState` from localStorage + Supabase.
- Supabase (`src/supabase/client.ts`) — auth + online game persistence.

### Economy / Wallet
- Currencies: OLE (in-game), EXP (experience), BRO cents, OLEXP (on-chain token).
- `src/wallet/olexp.ts`, `src/economy/`, `src/systems/economy.ts`.

### Alias paths
TypeScript path aliases (`@/`) map to `src/`. Configured in `tsconfig.json`.
