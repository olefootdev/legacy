# OLEFOOT PLAYER FACTORY — diagnóstico e roteiro

12/12/2026. Resposta à proposta "Player Factory & Human Realism System" (escrita com o ChatGPT).
Nada aqui foi commitado. Documentos de detalhe: `PLAYER-LAB.md`, `PLANO-CORPO-ATLETA.md`, `PLANO-MOVIMENTO-2.md`,
`ROSTO-JOGADOR-REAL.md`, `ATLETA-PREMIUM.md`, `PLANO-OLEFOOT-UNREAL.md`.

## 1. A premissa que muda a leitura da proposta

A proposta supõe que o jogo roda no **Unreal**. Não roda: a partida é desenhada no **navegador** (three.js), no celular
e no notebook. O Unreal é oficina (retarget de animação, MetaHuman) e, pelo plano aprovável de 05/12, estúdio de vídeo.
Por isso Control Rig, Animation Blueprint, Chaos Cloth, Groom, IK Retargeter, Motion Matching da Epic **não entram no
jogo**. O que eles fazem, nós fazemos em código próprio (e boa parte já existe). Animação da Epic não pode ir ao site.

A fábrica **já existe** e tem nome: Player Lab + digitalização + corpo de atleta. O trabalho é fechar buracos, não fundar.

## 2. Auditoria (o que foi conferido rodando, não só lido)

| Área da proposta | Onde está | Estado | Prova |
|---|---|---|---|
| Player DNA (§16) | `src/player-lab/types/dna.ts` | **VALIDADO** | `test:player-lab` 18/18: faixa, migração, ida e volta |
| Fábrica em lote (§20) | `player-factory/fabrica.ts` | **VALIDADO** | 50 atletas sem clones no mesmo teste |
| Player Lab (§21) | `/dev/player-lab`, `/dev/digital`, `/dev/corpo`, `/dev/movimento` | **IMPLEMENTADO** | abertos nesta sessão; são 4 telas, não uma |
| Corpo parametrizável (§4.2) | `body-engine/corpo.ts`, `corpoDigital.ts`, `corpoAtleta.ts` | **VALIDADO** | 5 portes medidos, variação por jogador, 40 conferidos |
| Esqueleto único (§5) | 52 ossos `mixamorig:*` no JOHN | **VALIDADO** | 59 clipes tocam em todos os corpos |
| Skinning e correções (§7) | `corpoAtleta.ts` (joelho, cotovelo, músculo, torção) | **IMPLEMENTADO** | fotos antes × depois; sem régua automática |
| Rosto dos Genesis (§4.3) | `scripts/digitalizar/` (e5), `rostoDigital.ts` | **VALIDADO** | 39 no ar desde 11/12 |
| Rosto de jogador real (§4.3) | UIKA → MetaHuman → `cabecaPremium.ts` | **PARCIAL** | método escrito; o 900 foi refeito várias vezes e ainda não está aprovado |
| Rosto vivo (§8) | `vida.ts`, `motorRosto.ts`, `momentoRosto.ts` | **PARCIAL** | piscar, olhar, expressão por momento; sem dentes nem fala |
| Cabelo (§4.7) | lâminas por receita (`cabelo*.py`), 3 níveis por distância | **IMPLEMENTADO** | de perto ainda é o ponto mais fraco |
| Materiais (§4.6) | shader próprio de pele, tecido, chuteira | **IMPLEMENTADO** | `test:uniforme` 6/6 |
| Uniforme (§14) | `uniforme3d.ts`, tecido, estampa, caimento | **VALIDADO** | idem; sem escudo e patrocinador reais |
| Suor, barro, fadiga (§15) | `corpoAtleta.ts`, pelo fôlego e minuto da partida | **IMPLEMENTADO** | usa o estado do jogo, sem segunda simulação |
| Locomoção (§11) | `mixamo3d.ts`: mistura por fase, viradas, freio, corpo que deita | **VALIDADO** | pé patina 5,6 cm no pior caso (meta 6) |
| Pé no chão (§12) | trava do pé + IK | **VALIDADO** | `regua:corpo-3d` |
| Pé na bola (§12) | preparo, plantio, IK do pé que bate | **VALIDADO hoje** | 48% → 92,5% dos toques (ver §4) |
| Jeito de cada um (§10) | `jeito.ts` | **IMPLEMENTADO hoje** | ligado ao DNA; falta tela para editar |
| Composição por partes (§17) | tronco, olhar, braço e perna em camadas | **IMPLEMENTADO** | olhar por cima do ombro, equilíbrio |
| Uma verdade só (§18) | servidor → plano → coreógrafo → 3D | **VALIDADO** | `test:custodia`, `test:uma-verdade`; o 3D só desenha |
| Níveis de detalhe (§19) | corpo completo perto, leve longe, cabelo em 3 níveis | **VALIDADO** | 52 fps no notebook; **nunca medido em celular** |
| QC (§22) | `quality-control/qc.ts`, réguas `regua:*` | **PARCIAL** | animação e desempenho medidos; malha e pesos não |
| Física secundária (§13) | balanço de pano e músculo por cálculo | **IMPLEMENTADO** | sem ragdoll (não cabe no celular) |
| Retopologia e UV (§4.4, §4.5) | o JOHN é comprado e único | **DESNECESSÁRIO** | todos compartilham a mesma malha |
| Captura de movimento (§26) | — | **PENDENTE** | não há vídeo nosso nem programa de pose |

**Duplicado:** quatro telas de laboratório; dois caminhos de cabeça (Genesis e Premium), de propósito.
**Gargalos reais:** (1) rosto de jogador real; (2) ~~todos os clipes são destros~~ resolvido; (3) nada medido em celular de verdade;
(4) a arte mora fora do git, num repositório privado, e publicar é manual.

## 3. O que faço com cada sugestão

| Decisão | Sugestões |
|---|---|
| **Aproveitar** | Metadados de contato tirados da própria animação (§12) · biomecânica no DNA (§10, §16) · biblioteca de poses extremas (§7) · validação que não finge (§22) · piloto + dois corpos diferentes (§24) |
| **Adaptar** | "Universal Skeleton" = o esqueleto que já temos, com regra escrita: osso novo entra a mais, nunca renomeia · Player Lab = juntar as 4 telas sob um menu, sem app novo · orçamento de triângulos = o medido aqui (42 mil de perto), não a tabela de console |
| **Melhorar** | Pé dominante: a proposta guarda o dado; o que falta é **espelhar os clipes** para canhoto existir de verdade · contato com a bola: virou teste que quebra se a marca sair do lugar |
| **Adiar** | Motion Matching (nossa biblioteca é pequena demais) · rosto com FACS completo e dentes · tatuagem e cicatriz (só com desenho autorizado) · vídeo pelo Unreal |
| **Descartar** | Estrutura de pastas da §23 (reorganizar sem ganho) · Chaos, Groom, Control Rig, Anim Blueprint no jogo (não é Unreal) · ML Deformer e músculos simulados (custo sem retorno no celular) · LOD 0 de 150 mil triângulos e textura 4K por jogador |

## 4. Feito nesta rodada

1. **Validador de contato** — `npm run test:contatos`. Mede em cada golpe de pé qual pé bate, qual apoia e a hora do
   toque, e falha se a marca do código estiver a mais de 60 ms. `--json` imprime a ficha no formato da §12 da proposta.
   Com as marcas antigas ele acusa 5 de 7 (até 243 ms fora). Com as novas, 7 de 7.
2. **Movimento no DNA** — campo opcional `movimento` (ritmo, braço, cotovelo, tronco, cabeça, ombro), com faixa e aviso.
   Sem o campo, nada muda. Com ele, a partida usa. Teste novo no `test:player-lab`.
3. As seis etapas do `PLANO-MOVIMENTO-2.md`, do mesmo dia.

### Segunda rodada (etapas 1, 2 e 5 do roteiro)

4. **Canhotos** — `espelhar.ts` troca esquerda e direita do clipe na hora (erro zero: o esqueleto é simétrico). O pé bom
   vem do cadastro do jogador (`strongFoot`), depois do DNA (`peBom`), e sem nenhum é 1 em 5 pela semente. Em 40 partidas:
   328 batidas de esquerda, pé na bola em 92,3% dos toques (92,5% com todos destros). `SEM_CANHOTO=1` compara.
5. **Régua de deformação** — `npm run regua:deformacao` (11 poses extremas, só numpy, meio segundo). Primeira leitura do
   rig cru: **7,5 / 10**. Virilha 21% amassada no agachamento fundo (12% no carrinho, 10% no chute), joelho 15%,
   cotovelo 12%; ombro, punho, pescoço e tronco dentro do limite. Joelho e cotovelo já têm correção no jogo
   (`corpoAtleta.ts`); a virilha não, e de perto no chute e no carrinho não se vê defeito. **Não corrigi nada do rig nesta rodada.**
   Limite da régua: ela não enxerga as correções feitas na placa de vídeo.
   **Corrigido depois (mesmo dia):** a virilha. A barra da camisa e o cós do calção descem e abrem um pouco antes da
   dobra (`VERT_VIRILHA`, e a mesma conta na régua). Agachamento 21 → 14%, carrinho 12 → 3%, chute 10 → 5%,
   corrida 9 → 3%. Nota 7,5 → **8,2**. `--cru` mede sem a correção; `?virilha=0` em `/dev/digital` mostra como era.
   Efeito colateral visto: a barra da camisa fica um pouco mais baixa do lado da perna que sobe.
6. **Menu único** — `MenuDosLabs.tsx`: Player Lab, Elenco, Corpo e Movimento numa barra só.
7. **Ajustar o jeito de correr** — em Movimento → Ajustar: 7 controles e o pé bom, com o jogador mudando na hora;
   "Guardar no atleta" grava no DNA da biblioteca (testado: gravou, leu de volta, versão subiu).

## 5. Ideias próprias

- **Espelhar clipes** (trocar esquerda por direita na hora de carregar): canhotos de graça, e dobra a variedade.
- **Régua de deformação**: rodar as poses extremas e contar triângulos amassados por região. Hoje isso é olho.
- **Folha de identidade automática**: foto × jogo lado a lado, mesma escala e luz, com a diferença de cor medida.
  É a conferência que evita mostrar um rosto ruim.
- **Gesto por vídeo de celular**: pose estimada nesta máquina, passada pela trava do pé. Precisa de vídeo nosso.

## 6. Roteiro (ordem = o que o olho ganha ÷ custo)

1. Celular de verdade: medir quadros por segundo e ajustar os níveis de detalhe.
2. Clipes espelhados + pé dominante no DNA.
3. Régua de deformação nas poses extremas.
4. Jogador piloto: fechar o rosto do 900 pelo método do `ROSTO-JOGADOR-REAL.md`; depois um alto e forte e um baixo e ágil.
5. Tela de movimento no Player Lab e menu único das quatro telas.
6. Captura de gesto por vídeo (depende de vídeo e de autorização para baixar o programa).
7. Unreal como estúdio de vídeo (plano de 05/12, ainda sem aprovação).

## 7. Limites que não mudam

Repositório público: arte comprada, fotos e jogador real ficam fora. Foto e vídeo não saem desta máquina.
Animação da Epic não vai ao site. Rosto de jogador real só com contrato. Chuteira e uniforme sem lembrar marca real.
