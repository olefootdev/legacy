# Leia primeiro — passagem para a sessão no Mac (29/12/2026)

Este arquivo é para o agente (Claude Code) que vai continuar o trabalho no Mac do fundador.
Leia inteiro antes de mexer em qualquer coisa. O `CLAUDE.md` da raiz continua valendo (comandos, arquitetura).

## Onde estamos

- **Branch:** `olefoot-game-v3`. É o `main` de 29/12 (PR #35 já publicado) **mais** os dois commits do
  Motion Lab que estavam só no PC Windows (`bb77091`, `f5f11e6`). Nada desta branch está no ar além do que já está no `main`.
- **No ar (game.olefoot.ai + servidor no Render):** commit `b643e9e` — "Olefoot engajado", fases 0 a 5 do manager
  (detalhes em `docs/MANAGER-FASES.md`; régua: `npm run test:manager-fases`, todas nota 10):
  - Fase 0: loja não cobra pacote que não entrega (e devolve), missões por cargo, sequência diária, renome.
  - Fase 1: carreira (`/manager/carreira`), vantagens por cargo, reputação 0–100, histórico, primeira semana,
    Manager do Mês e Best Manager of the Year, avisos no celular.
  - Fase 2: elenco vivo (`/clube/elenco-vivo`): idade, aposentadoria aos 38, jovens da base, propostas da IA, papéis.
  - Fase 3: conselho e caixa (`/clube/conselho`): metas, torcida, lucro semanal. O dono nunca é demitido.
  - Fase 4: passe da temporada (30 níveis grátis), clássico de domingo, copa de fim de semana, Festival de Verão (até 31/01).
  - Fase 5: liga dos amigos (`/manager/liga-dos-amigos`), cartão de conquista sem foto, convite com link de indicação.
- **Avisos no celular: ligados e testados.** Tabela `push_inscricoes` criada no Supabase de produção; `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `OLEFOOT_CRON_SEGREDO` no Render; secrets `OLEFOOT_MOTOR_URL` e `OLEFOOT_CRON_SEGREDO` no GitHub
  (workflow `avisos.yml`, 18h30 e 20h de Brasília). Não gere chaves novas: as que estão lá batem entre si.

## A próxima tarefa: medalhas (badges)

O fundador quer medalhas desenhadas no **Figma, a partir do design system do Olefoot**, estilo animação de futebol + modo carreira.
Peça a ele o link do arquivo do design system no Figma antes de começar.

Coleção proposta (já conversada com ele):
- **Carreira:** uma por cargo — Fraldinha, Juvenil, Amador, Profissional, Campeão, Internacional, Raro, Lenda
  (`src/carreira/carreira.ts`).
- **Conquistas:** Primeira semana, Rei do clássico, Campeão da copa de fim de semana, Conselho satisfeito,
  Manager do Mês, Best Manager of the Year (a máxima).
- **Elenco:** primeira joia da base, primeira venda para a IA, aposentadoria no clube.
- **Eventos:** uma por temporada do passe e uma por festival (não voltam depois — urgência).
- **Raridade:** bronze, prata, ouro, lendária. **Sem foto de pessoa nenhuma**, só desenho.

Ordem combinada:
1. Desenhar no Figma e mostrar ao fundador. **Aprovar o visual não autoriza commit nem deploy** — pergunte.
2. Depois de aprovado, levar ao jogo:
   - galeria de medalhas na página Carreira (`src/pages/Carreira.tsx`);
   - medalha no cartão de compartilhar (`src/social/cartao.ts`, canvas 1080×1350);
   - animação curta (1–2 s) no card "Nova conquista" (`src/social/marcos.ts`, `src/social/MarcoCard.tsx`);
   - quem já cumpriu um marco ganha a medalha na hora (os marcos já existem em `marcos.ts`).

## Decisões que continuam com o fundador

Foram tomadas no modo mais seguro; só mude se ele pedir:
- Salários só diminuem o lucro, nunca deixam o clube devendo.
- Passe premium aparece como "em breve", sem compra, só visual.
- Custo em BRO das estruturas nível 3 a 5: não mexido.

## Regras que não podem ser quebradas

- **Fotos nunca vão para serviço de terceiros.** A pasta `olefoot-design-27/` (fotos de pessoas reais) ficou só no PC
  Windows e **nunca** entra no git nem no site.
- Nunca subir para o git/site: fonte do JOHN, arquivos Mixamo, "os 900", conteúdo da Epic, `public/partida3d/comprado/`,
  `public/partida3d/livre/`. Arte vai para o repositório privado `olefoot-arte`.
- Jogador no jogo é sempre o padrão JOHN + Genesis.
- A narração nunca cita o nome do craque/lenda.
- Não fazer login nem digitar senha ou chave secreta em formulário: peça ao fundador.
- Páginas para o fundador ver: abrir no Chrome dele e mandar o link no texto.
- O fundador escreve em português; responda em português.

## Como publicar

- Trabalhe numa branch a partir de `olefoot-game-v3` (ou do `main`) e abra PR para `main`.
- **Merge no `main` publica o site sozinho** (`.github/workflows/publicar.yml`). Só faça merge com o ok do fundador.
- Se mexeu em `server/`, o Render precisa de **Manual Deploy** (olefoot-server → Manual Deploy → Deploy latest commit).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; PRs com
  "🤖 Generated with [Claude Code](https://claude.com/claude-code)".

## Para começar no Mac

```bash
git fetch origin && git checkout olefoot-game-v3
npm install && (cd server && npm install)
npm run lint                 # TypeScript do front
npm run test:manager-fases   # régua das fases 0–5 (deve dar 10 em todas)
npm run dev                  # http://localhost:5173
```

Os modelos 3D comprados e a arte (JOHN, Genesis, Mixamo) não vêm pelo git; para a tarefa das medalhas não são necessários.
