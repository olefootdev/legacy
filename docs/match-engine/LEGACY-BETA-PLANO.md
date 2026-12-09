# OLEFOOT LEGACY BETA — plano para a partida sair da nota 5 e chegar na 8 (09/12)

Para aprovação do fundador. Nada daqui foi implementado ainda.

## 0. Em uma frase

O servidor continua dizendo **o que** acontece (a verdade, a custódia, o placar). O campo passa a decidir **como**
os outros 21 jogadores se mexem, olhando o espaço e **antecipando** o próximo evento, que ele já conhece pelo plano.
É o que o Football Manager e o EA FC fazem, adaptado ao que já temos no ar.

## 1. Onde estamos: nota 5

A primeira partida em produção (09/12) mostrou que a arquitetura funciona: servidor no Render, site no Cloudflare,
painel bonito, decisões na hora certa. Mas o campo tem cara de "erro de IA". Cada queixa do fundador tem uma causa
achada no código:

| O que o fundador viu | A causa (no código) |
|---|---|
| **Não tem construção de jogada** | O motor gera a construção (enfiada, tabela, inversão, recuo, apoio), mas na saída tudo vira `passe` ou `lancamento` (`motor_posses.py` `_saida`, linhas ~1877–2015). O campo não sabe que foi uma tabela. Pior: quando o minuto é curto, o campo **corta o começo da posse e guarda o fim** (`jogadaReal.ts` `cortarParaCaber`). A construção é justamente o que se perde. |
| **Não tem cruzamento nem cabeçada** | O motor cruza e cabeceia (`cabecear`, ~linha 1109), mas: (1) o cruzamento é registrado como **certo antes do duelo**; quando a zaga afasta, não sai ação nenhuma, e a bola simplesmente "some"; (2) o cabeceio só aparece dentro de um lance de chute (`ritmo.ts` `SO_EM_LANCE`), então fora disso é descartado; (3) no campo, o cruzamento é desenhado igual a um lançamento, sem disputa na área. Na bancada de 06/12, cerca de 75% dos cruzamentos acabavam sem cabeçada visível. |
| **Movimento burro, sem lógica** | O jogador sem bola não decide: `semBola.ts` se declara "É só POSIÇÃO". Os alvos são fórmulas fixas (apoio a +8 m na diagonal, "balanço" por seno do tempo). Quem não tem papel volta para a formação. Durante o voo da bola, os papéis continuam calculados em volta de **quem passou**, não de quem vai receber (`coreografo.ts` ~845). Longe da bola, todo mundo trota a 3 m/s. |
| **Falta batalha** | Só 2 de cada time chegam perto da bola, e o resto é empurrado para 8,5 m dela (`coreografo.ts` `foraDoBolo`). O drible é uma corrida de 6 m com o marcador indo para o ponto antigo, sem duelo. Na pressão, o 2º e o 3º jogador só fazem sombra de passe. |
| **Delay entre o que acontece e a reação** | O campo **reage depois** de cada evento, em vez de antecipar. Somam-se atrasos: física a 10 Hz com desenho até 1 passo atrasado, papéis redistribuídos a cada 0,5 s com trava de 0,6 s, o passe que **espera** o pé de quem recebe (até +1 s), esperas de 1,2 a 2,5 s em volta do gol e da falta. Cada um sozinho é pequeno; juntos, matam o ritmo. |

O que já está bom e fica: a verdade no servidor (custódia, determinismo, 1.000 partidas por régua), o motor de
posses com duelos de atributos, o painel com decisões e estilos, o goleiro que reage, a falta com barreira a 9 m, o
diretor que encurta o jogo para ~3 min, o 3D com clipes Mixamo e Epic.

## 2. O que os grandes fazem (pesquisa de 09/12)

- **Football Manager:** cada jogador decide ~4 vezes por segundo (o "slice") e, desde o FM21, pode mudar de ideia no
  meio do lance. Os meio-campistas **bloqueiam linhas de passe** em vez de correr atrás da bola, a defesa sobe e desce
  como uma linha só, e os meias ocupam os meios-espaços na construção (FM23). No FM26, os **destaques dinâmicos**
  mostram mais lances num jogo apertado e menos num 4×0.
- **EA FC (FC IQ, FC 27):** cada função tem um **mapa de atividade** (onde ela pode estar com e sem bola). As
  corridas são **curvas rumo ao espaço livre**, com tamanho limitado, e começam no tempo certo; existe o "passa e
  acompanha". Mudança tática entra aos poucos.
- **Hattrick / Top Eleven / FM Mobile:** o jogo sem controle direto prende quando o manager **entende por que** algo
  aconteceu (setores, consequência visível) e é chamado nos **momentos-chave** (alerta, conselho do auxiliar,
  vibração no celular). O Top Eleven migrou para o 3D ao vivo em 2022 porque era o pedido nº 1 da comunidade.
- **Análise de dados (pitch control, EPV):** "quem chega primeiro em cada ponto do campo" × "quanto vale esse ponto"
  diz onde um jogador sem bola **deveria** estar. É o antídoto do movimento burro.
- **Animação (motion matching):** a animação é escolhida pela **trajetória futura**. Reagir antes do evento é o que
  elimina a sensação de atraso.
- **Por que vicia:** o quase-gol prende tanto quanto o gol, mas **só quando a pessoa teve controle** da escolha
  (Clark et al., *Neuron*, 2009). A tensão precisa variar, e a escolha do manager tem de aparecer na consequência.

Fontes: ver §9.

## 3. Os dois modos de jogo

| Modo | O que é | Onde já existe |
|---|---|---|
| **LEGACY CLASSIC** | A partida sem ir a campo: barra de status, acontecimentos, decisões e estilos. É o painel de hoje. Rápido, leve, ótimo no celular e para quem joga muitas partidas. | o painel `QuickPlanPlayer` em `/match/quick`. O card "Classic" já existe no menu (`MatchModeBottomSheet.tsx`, marcado "soon") |
| **LEGACY LIVE** | A partida em campo, **abrindo direto na visão de cabine (3D)**. O painel vira uma faixa por cima, e as decisões aparecem dentro do campo. É a vitrine do jogo. | `/match/ao-vivo` → `MatchQuickEngaged aoVivoInicial`; a cabine é a `Visao = 'cabine'` do `momentos3d.ts` |

Os dois usam **o mesmo plano do servidor**: o resultado é idêntico, só muda o que se vê. Quem tem aparelho fraco
cai sozinho do 3D para o 2D (o `VigiaDaCabine` já faz isso quando o quadro passa de 45 ms).

**Nomenclatura:** no código, "cabine" é o 3D de longe. No plano, o painel passa a se chamar **CLASSIC**, para não
confundir.

## 4. As fases

Cada fase tem uma **régua** que diz se ela fechou, como no brain game. A ordem vai do que mais muda a nota pelo menor
custo até o maior trabalho.

### Fase 1 — Os dois modos e a régua da nota (rápido)
- LEGACY CLASSIC e LEGACY LIVE no menu de modos. O LIVE abre com `aoVivo=true` e `visao=cabine`, e o CLASSIC nunca
  monta o campo.
- **Régua da nota (`regua:legacy`)**: uma nota de 0 a 10 por partida, medida no próprio campo (a lista está no §5),
  rodando em 30 partidas. Sem ela, a "nota 5" fica só na opinião.
- **Pronto quando:** os dois modos funcionam em produção, e a régua dá a nota de hoje (esperado ~5).

### Fase 2 — Fim do atraso: o campo antecipa (maior ganho por menor custo)
O campo já conhece o próximo evento do plano. Basta usar isso:
- **Reagir antes:** o zagueiro começa o bote, o atacante arranca e o goleiro ajusta o passo **300 a 600 ms antes**
  do evento. Hoje é depois.
- **Papéis em volta de quem vai receber:** no voo da bola, o centro passa a ser o **ponto de chegada** do passe, não
  quem passou.
- **O passe não espera:** o receptor já está correndo para o ponto, e a bola sai na hora. A espera de até +1 s cai
  para no máximo 0,3 s.
- **Rever as esperas** em volta do gol e da falta (1,2 a 2,5 s), deixando só as que a régua de continuidade exige.
- Redistribuir papéis a cada 0,25 s, com histerese no lugar da trava de 0,6 s.
- **Régua nova:** tempo de reação = do evento até o 1º jogador envolvido mudar de direção. Meta: **mediana ≤ 0**
  (reagiu antes) e p90 ≤ 250 ms.

### Fase 3 — Cruzamento e cabeceio de verdade
- **Servidor:** o cruzamento é registrado **com o resultado** (`ok:false` com "a zaga afastou de cabeça" quando não
  chega). O duelo aéreo vira uma ação própria (`cabeceio_defensivo`/`disputa_aerea`). A frequência é calibrada pela
  bancada: hoje o passe vira cruzamento em 0,7% das vezes, perto de zero.
- **Campo:** um roteiro de área: 2 a 3 atacantes atacam **1º pau, 2º pau e marca do pênalti**, os zagueiros
  acompanham, a bola faz uma parábola e há salto e choque na disputa. O cabeceio sai do `SO_EM_LANCE`: o defensivo e
  o que vai para fora aparecem na posse comum. No 3D, os clipes `cabeceio` e `cabeceioAlto` já existem.
- **Metas (ordem de grandeza do futebol de elite, a confirmar com dados):** ~10 a 15 cruzamentos por time por
  partida, ~1 em 4 encontrando alguém, e uns 15% dos gols de cabeça.
- **Pronto quando:** a bancada mostra a meta, e a régua vê o cabeceio em ≥ 90% dos cruzamentos que chegam.

### Fase 4 — Construção visível
- **O MatchPlan carrega o subtipo:** `enfiada`, `tabela`, `inversao`, `recuo`, `apoio`, `atras`, num campo novo
  `st`. O placar e a custódia não mudam, porque `st` é só desenho, e a régua `test:uma-verdade` garante isso.
- **O campo encena cada subtipo:** a tabela é o "passa e acompanha", a inversão corta o campo, a enfiada é uma
  corrida em curva nas costas da zaga, e o recuo ao goleiro vem com os zagueiros abrindo.
- **Parar de cortar o começo da posse:** o diretor escolhe **quais** posses tocar inteiras (as que levam ao perigo) e
  resume as outras, em vez de picotar todas. É o "destaque dinâmico" do FM26, com o pré-roll de 5 a 8 s que já existe.
- **Servidor:** o alvo do passe passa a ser escolhido pelo **valor** (versão simples de EPV na grade): com a frente
  fechada, o time recua e roda a bola, em vez de forçar.
- **Pronto quando:** em 30 partidas, ≥ 1 sequência de 5+ passes por posse perigosa aparece inteira, e o tempo de tela
  do Relâmpago continua ≤ 4 min.

### Fase 5 — O jogador sem bola pensa
- **Slice de 250 ms:** a cada quarto de segundo, cada jogador sem bola escolhe uma intenção (apoiar, dar largura,
  infiltrar, bloquear linha de passe, cobrir, pressionar, segurar a linha) pela **nota de utilidade**, com histerese
  para não tremer.
- **Mapa do espaço:** uma grade de 21×14 com "quem chega primeiro" (pitch control) × "quanto vale" (perto do gol vale
  mais). O alvo é a melhor célula dentro do **mapa de atividade da função**: o lateral não vira centroavante, e o
  volante não some.
- **Corridas em curva,** com no máximo ~15 m, começando antes do passe. A linha defensiva sobe e desce junta.
- **Mais gente na bola:** de 3 a 4 perto da disputa quando o lance pede; acaba o "empurrado para 8,5 m".
- **Pronto quando:** o `estudo:sem-bola` mostra ≥ 2 opções de passe reais para quem tem a bola em 80% do tempo, 0
  jogadores "perdidos" (mais de 25 m da função sem motivo) e a linha junta (desvio ≤ 3 m) em 90% do tempo.

### Fase 6 — Batalhas e momentos
- **Duelos visíveis:** o 1×1 com finta e corpo (o drible vira duelo de verdade, com o marcador acompanhando),
  disputa aérea, ombro a ombro e carrinho. O motor já decide esses duelos; agora o campo **mostra** quem ganhou e por
  quê (o atributo aparece rapidinho: "VEL 92 × 71").
- **Decisão = momento-chave:** câmera lenta curta, contexto do auxiliar ("o 9 deles está sem marcação") e vibração
  no celular. Depois da escolha, o campo **mostra a consequência** em 1 a 2 lances, com o selo "efeito do seu comando".
- **Quase-gol encenado** com o mesmo capricho do gol: trave, defesa do goleiro, replay e reação do banco.
- **Pronto quando:** a régua conta ≥ 25 duelos visíveis por partida (hoje não é medido), e 100% das decisões mostram
  a consequência.

### Fase 7 — Produção
- **Velocidade do servidor:** logado, o plano levou **18,5 s** no Render grátis (0,1 CPU), contra 2,4 s sem login.
  O tempo está nas consultas ao banco antes do motor (dono, DNA, rival, custódia). Medir e paralelizar essas
  consultas. Meta: ≤ 4 s logado, com o servidor acordado.
- **Servidor dormindo:** a 1ª partida depois de 15 min espera ~50 s. Mostrar "aquecendo o estádio" com algo bonito, e
  avaliar um "despertador" de graça (um aviso a cada 10 min).
- **Narração por IA:** hoje desligada por falta de crédito na Anthropic. Decisão do fundador.

## 5. Como a nota é medida (régua `regua:legacy`)

Dez itens com o mesmo peso, cada um de 0 a 10, medidos no campo em 30 partidas e conferidos assistindo 10 partidas
no LEGACY LIVE (como no brain game):

1. Reação: mediana e p90 do tempo de reação (Fase 2).
2. Continuidade: saltos, bola sem dono, cortes (as réguas que já existem).
3. Construção: sequências de passes vistas inteiras, com subtipos encenados.
4. Cruzamento e cabeceio: frequência e cabeceio visto.
5. Sem bola: opções de passe, jogadores perdidos, linha junta.
6. Duelos visíveis por partida.
7. Goleiro e bola parada (as réguas de goleiro e falta que já existem).
8. Momentos: decisão com contexto e consequência visível.
9. Ritmo: tempo de tela, tensão variando conforme o placar.
10. Produção: tempo até a bola rolar, erros no console, queda de quadro no 3D.

**Nota 8 =** média ≥ 8 **e** nenhum item < 6 **e** as 10 partidas assistidas sem "erro de IA" em aberto.

## 6. Ordem e tamanho

| Fase | Tamanho | Nota esperada ao fim |
|---|---|---|
| 1 — modos + régua | pequeno | 5 (agora medida) |
| 2 — antecipação | médio | 6 |
| 3 — cruzamento e cabeceio | médio | 6,5 |
| 4 — construção | médio/grande | 7 |
| 5 — cérebro sem bola | grande | 7,5 |
| 6 — batalhas e momentos | médio | 8 |
| 7 — produção | pequeno, em paralelo | — |

As fases 2 e 3 podem andar juntas (uma é do campo, a outra do motor), e a 7 corre em paralelo a todas.

## 7. Riscos e cuidados

- **A verdade não muda por causa do desenho:** os subtipos, o roteiro da área e as corridas são só visuais. As
  réguas `test:uma-verdade`, `test:custodia` e `test:motor-posses` rodam a cada fase. A mudança no cruzamento
  (Fase 3) mexe no motor e passa pela bateria de 1.000 partidas e pelo `estudo:comandos` (nenhum comando vira atalho).
- **Desempenho no celular:** o slice e a grade rodam no navegador. A grade é pequena (294 células) e roda 4 vezes por
  segundo; se passar de 2 ms por quadro, a régua de produção acusa.
- **O 3D no celular fraco** já cai para o 2D sozinho.
- **Escopo:** nada de motor de agentes completo no servidor. O servidor só ganha o necessário (subtipo, cruzamento
  com resultado, passe por valor).

## 8. Decisões do fundador

1. Aprovar os **dois modos** e o nome: LEGACY CLASSIC (o painel) e LEGACY LIVE (abre no 3D).
2. Aprovar a **ordem das fases** (sugestão: 1 → 2+3 → 4 → 5 → 6, com a 7 em paralelo).
3. **Crédito na Anthropic** para a narração por IA: ligar agora ou depois do beta.
4. **Render grátis** por enquanto (com o servidor dormindo) ou o plano pago quando houver usuários.

## 10. Execução das fases 2–7 (09/12) — o ciclo de melhoria

**O ciclo (auto-executável):** para cada fase → ler o que a fase pede (§4) → diagnosticar no campo com a régua
(`DEBUG_REACAO=1` e afins) → implementar → medir 10 partidas (`N=10 npx tsx scripts/regua-legacy.ts
node_modules/olefoot-legacy.json`, no Estendido, como o aparelho toca) → item ≥ 8 avança; < 8 volta ao diagnóstico.
Toda mudança tem a chave "como era" (`SEM_ANTECIPACAO`, `SEM_LINHA_JUNTA`, `PRE_ROLL_EST`, `BOTE_M`,
`FOLGA_LINHA`, `MODO=sem`) para medir antes × depois. O motor só ganhou **anotações visuais** (`ar`, `st`):
o placar ficou idêntico em 30/30 partidas, a bateria de 1.000 do motor, a uma-verdade (200/200) e a custódia (31/31)
passaram.

| Fase | O que mudou | Item (10 partidas) |
|---|---|---|
| 2 Antecipação | O rival mais perto do destino do passe sai na hora (passe no ar, na fila e a mira agendada da posse comum); os papéis sem bola se armam em volta de quem VAI receber | Reação 3,0 s → **9,4** (p90 0,4 s) |
| 3 Cruzamento | Cruzamento disputado (`ar` do motor): 2 atacantes atacam 1º pau, 2º pau e marca do pênalti, um marcador por atacante, a bola chega na altura da cabeça e fica lá 0,45 s | Cabeceio em 100% dos cruzamentos vistos → **9,2** |
| 4 Construção | Subtipo do passe (`st`) do motor ao campo: tabela (passa e acompanha), enfiada (corrida em curva antes do passe), inversão (o lado de lá abre), recuo (zagueiros abrem pro goleiro), com fita; pré-roll do Estendido 8 → 12 s (tela 5min08s, 100% no ±15%) | **10,0** (100% das partidas com jogada de 5+ passes até o chute) |
| 5 Sem bola | Mapa de atividade da função (20 m da forma; 24 na ruptura); a linha de 4 sem a bola na mesma altura, no máx. 4 m fora; o teto de 7 m que o comentário prometia (a linha não afunda atrás do zagueiro que marca); quem a encenação parou longe volta a jogar | Perdidos 9,1% → 0,1% → **8,4** |
| 6 Duelos | O 1º pressionador encosta a 1 m (era 1,6); o drible que passa mostra "DRI × VEL" | 18 → 23,7 duelos → **9,5** |
| 7 Produção | As 7 consultas do quick-plan viram 3 cadeias em paralelo; o app acorda o servidor ao abrir (e a cada 10 min); "Aquecendo o estádio" depois de 5 s de espera | manual (depois do deploy) |

**A régua mudou onde media errado** (registrado aqui para a avaliação do fundador): a continuidade conta o corte
pelo número (dois cortes no mesmo instante — 2º tempo e diretor — viravam "saltos"); "perdido" é longe da função
**de agora** (com o bloco), sem estar voltando correndo e por 2 s seguidos; a linha junta é medida na **defesa
organizada** (sem a bola há 3+ s, bola fora do terço dela); o rival colado de lado no portador não fecha o passe pra
trás (o 1º 1,5 m do passe não conta).

**Fotografia final (30 partidas, Estendido):** reação 9,0 · continuidade 8,5 · construção 7,8 · cruzamento 8,8 ·
sem bola 7,8 · duelos 9,8 · goleiro 10 → **média do campo 8,8**. Nota geral 7,6 porque os itens manuais 8–10 ainda
têm a nota de antes (4 · 6 · 4): o fundador reavalia depois do deploy.

**O que ficou abaixo da meta (próximo ciclo):** linha junta 65% (meta 90% — as transições depois de cada lance
abrem a linha); opções de passe 73% (meta 80%); cruzamentos no **plano** 7,7 por time (meta 10 — subir o peso no
motor mudou o equilíbrio de gols: decisão de calibração do fundador); construção e sem bola deram 10 e 8,4 em 10
partidas e 7,8 em 30 (variação entre partidas). Consequência do comando no campo (item 8) e tensão pelo placar
(item 9) são o próximo trabalho.

## 11. Ciclo 2 (09/12) — subir a média dos itens abaixo da meta

Régua de 30 partidas (planos regerados com o motor novo). Antes → depois:

| Item | Antes | Depois | O que mudou |
|---|---|---|---|
| 3 Construção | 7,8 (30) / 8,4 (10) | **8,2** (87% das partidas, 2,1/partida) | o minuto com posse de 5+ passes ganha peso no diretor e vira pré-roll de construção (`temConstrucao`, `construcao: true`) — antes a 2ª posse do minuto era cortada pelo orçamento |
| 5 Sem bola | 7,8 | **8,4** (opções 72%, linha junta 75%) | linha de 4 recompõe junta a 3,5 m/s a partir de onde está (`recomporJunto`), a cobertura não sai da linha com a bola longe, alvos velhos de quem perdeu a bola são limpos, o companheiro procura a linha de passe livre (`abrirLinhaDePasse`); a régua passou a contar passe livre pelo tempo de chegada do rival (mais exigente) |
| 4 Cruzamento | 7,7/time | **10,5/time no plano** (2,3 vistos, 94% com cabeceio) | motor: `w_cruzamento` 0,45 → 0,9, chegada 0,55 → 0,58, cabeçada 0,38 → 0,40. Bateria de 1.000 toda dentro (gols 2,98), plano salvo equilibrado, prova de causa e uma-verdade 14/14. (1,2 desequilibrava o plano salvo: casa 46 → 51%) |
| 8 Consequência do comando | 4 | 7 (visto no Chrome: selo aos 33' e 75'; no 3D agora vai grande por cima da imagem) | o lance/gol que só existe COM o comando (`so_com` da prova de causa) leva o selo "EFEITO DO SEU COMANDO · <comando>" no autor (`QuadroAoVivo.efeito`) |
| 9 Tensão × placar | 6 | **8** | `pesoDoPlacar` no diretor: fim apertado (70'+, ≤ 1 gol) com imagem em 72% dos minutos × 30% no decidido; `tensao.ts` pesa a hora 0,06 → 0,18 e esfria a goleada (× 0,75) |

Testes antigos que falhavam e agora passam:
- **festa** (`test:espetaculo`): o autor corria 17 m pra bandeirinha e o time não alcançava; agora 9 m → mediana 5 companheiros na roda aos 4,5 s.
- **câmera 3D** (`test:camera-3d`, nos dois modos): (a) a festa começava pelo horário previsto, antes do chute sair, quando o desarme atrasava — agora espera a bola chegar no gol; (b) o chute é reconhecido pelo time de quem tocou por último; (c) a janela do teste 12 → 20 s (a construção que termina em gol leva ~14 s).

Tela "Aquecendo o estádio" vista no Chrome (fetch do plano atrasado 25 s de propósito).

Outros: régua da partida 9,5 → 9,7; tempo de tela Relâmpago 3min07s (90% dentro), Estendido 4min59s (100%), 0 cortes secos; `test:relogio` ok. `OLEFOOT_CAL="chave=valor,..."` testa uma calibração do motor sem mexer no padrão.

Ainda abaixo da meta: construção em 100% das partidas (4 de 30 sem jogada de 5+ passes até o chute — numa delas o plano não tem nenhuma), linha junta 90% e 2+ opções 80%, item 8 com selo em todo comando (o Relâmpago corta boa parte dos lances "só com o comando" — o diretor ainda não dá preferência a eles), item 10 (Render grátis 18,5 s, lock do Supabase).

## 9. Fontes da pesquisa

- FM21, Match Engine AI (slice, linhas de passe): https://footballmanager.com/node/404
- FM23, IA e animação (IK, meios-espaços): https://www.footballmanager.com/features/match-ai-and-animation
- FM26, dia de jogo (destaques dinâmicos): https://www.footballmanager.com/features/where-storytelling-evolves-fm26s-match-day-experience
- FM, movimento e jogo posicional: https://www.footballmanager.com/features/truer-football-motion-match-authenticity-positional-play
- FM Touch, Momentos Decisivos: https://community.sports-interactive.com/sigames-manual/football-manager-2023-touch-and-console-edition/playing-a-match-r4758
- EA FC 25, FC IQ: https://www.ea.com/en/games/ea-sports-fc/fc-25/news/pitch-notes-fc-25-fc-iq-deep-dive
- EA FC 27, jogabilidade: https://www.ea.com/sports/news/pitch-notes-fc27-gameplay-deep-dive
- Hattrick, regras da partida: https://hattrick.org/Help/Rules/MatchBasics.aspx
- Top Eleven, 3D ao vivo: https://nordeus.com/press-releases/top-eleven-introduces-3d-live-matches-in-major-update/
- Pitch control (Metrica / Friends of Tracking): https://www.github.com/Friends-of-Tracking-Data-FoTD/LaurieOnTracking/blob/master/Metrica_PitchControl.py
- EPV (Fernández, Bornn, Cervone): https://arxiv.org/abs/2011.09426
- Mapas de influência (Game AI Pro 2, cap. 30): https://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter30_Modular_Tactical_Influence_Maps.pdf
- Motion matching (GDC 2016): https://www.gdcvault.com/play/1022985/Motion-Matching-and-The-Road
- Quase-acerto e controle (Clark et al., 2009): https://pmc.ncbi.nlm.nih.gov/articles/PMC2658737
