# Lugano: briefing de tokenização

Coleção `mem-lugano-2027` · slug `lugano` · 4 fases · zagueiro, destro, Uruguai.
As unidades e os preços são **proposta**: valem quando o fundador aprovar.

## As quatro cartas

| Carta | Fase no banco | Momento | Arquétipo | OVR | Bônus no time | Raridade | Unidades | Preço |
|---|---|---|---|---|---|---|---|---|
| Prata, O Capitão | `revelacao` | São Paulo 2003-2006 | Cão de guarda | 81 | Defesa +3 | Premium | 2.005 | US$ 5 |
| Rara, O Campeão | `consolidacao` | Fenerbahçe 2006-2011 | Zagueiro-artilheiro | 84 | Ataque +4 | Raro | 1.000 | US$ 12 |
| Ouro, O Xerife | `expansao` | Olefoot, o embaixador | Líbero que arma | 86 | Posse +3 | Ultra-raro | 500 | US$ 25 |
| Celeste, La Celeste | `apice` | Uruguai 2010-2011 | Comandante | 90 | Defesa +6 | Épico | 95 | US$ 95 |

2.005 é o ano da Libertadores e do Mundial. 95 são os jogos dele pela seleção.
Só um Lugano entra em campo por vez, mesmo que a pessoa tenha os quatro.

## Atributos

| | Prata | Rara | Ouro | Celeste |
|---|---|---|---|---|
| Passe | 66 | 72 | 82 | 82 |
| Marcação | 88 | 88 | 90 | 94 |
| Velocidade | 74 | 72 | 74 | 73 |
| Drible | 52 | 56 | 60 | 58 |
| Finalização | 62 | 82 | 80 | 76 |
| Físico | 90 | 91 | 89 | 92 |
| Tático | 80 | 87 | 91 | 95 |
| Mentalidade | 90 | 92 | 93 | 98 |
| Confiança | 86 | 92 | 93 | 97 |
| Fair play | 48 | 60 | 64 | 76 |
| Cabeceio | 84 | 92 | 86 | 91 |
| Bola parada | 60 | 74 | 82 | 74 |
| Pênalti | 76 | 87 | 87 | 87 |

São leitura da Olefoot para o jogo, não estatística oficial.

**O que chega à partida:** os atributos, as habilidades que eles liberam (desarme a partir de 82 em marcação, cabeceio a partir
de 82, passe e lançamento a partir de 80) e o **maior** bônus do `legacyTeamBooster`, com teto de 6. O `agentProfile` e o
`evolutionRate` ficam gravados, mas a carta do mercado não os leva para o campo.

## Força medida

Time todo 60 contra time todo 60, trocando um zagueiro. 2.400 partidas por linha, margem de ±2 pontos.

| | Vitória | Gols feitos | Gols sofridos |
|---|---|---|---|
| Sem Lugano | 46,8% | 1,55 | 1,09 |
| Prata | 50,1% | 1,55 | 1,00 |
| Rara | 52,8% | 1,66 | 1,01 |
| Ouro | 55,2% | 1,77 | 1,01 |
| Celeste | 53,3% | 1,66 | 0,99 |

A Celeste custa 19 vezes a Prata e não dá 19 vezes a força. Quem paga mais leva o raro, não a vitória.

## Conta cheia (tudo vendido)

10.025 + 12.000 + 12.500 + 9.025 = **US$ 43.550**, antes de taxas e impostos. A divisão do arquivo é 50% Lugano, 35% Olefoot e
15% comunidade (mesmo padrão das outras lendas, sem facilitador). **O contrato manda**: ajustar no painel.

## Ordem para pôr no ar

1. Publicar o site (traz os desenhos novos da Prata e da Rara).
2. Deploy do `server/` no Render: aceita a quarta fase e tira o Lugano do sorteio de boas-vindas.
3. Painel, Legend Creator: subir `legend.json`, slug `lugano`, vincular a conta do Lugano e conferir a divisão.
4. Rodar `supabase/manual-patches/20270103_lugano_edicao_fechada.sql`: fecha a edição e põe os desenhos.
5. Só então listar.

## Antes de vender

- O contrato precisa cobrir a **venda** da carta, e ele aprovar desenhos e textos.
- Camisas parecidas com a do São Paulo, do Fenerbahçe e do Uruguai são risco na venda. A Ouro usa a da Olefoot.
- O jogo não grava o número da unidade ("17 de 95"). Não prometer numeração até existir.
- Pix gerado antes de esgotar ainda entrega a carta depois. Na Celeste, com 95, isso precisa de reserva de vaga antes do lançamento.
- A carta vive no banco da Olefoot, não na blockchain. Não chamar de NFT até ser.

## Fontes

[Wikipedia](https://en.wikipedia.org/wiki/Diego_Lugano) ·
[Lance](https://www.lance.com.br/sao-paulo/lugano.html) ·
[Gazeta Esportiva](https://www.gazetaesportiva.com/times/sao-paulo/voce-sabia-lugano-e-apenas-o-quinto-estrangeiro-com-mais-jogos-pelo-sao-paulo/) ·
[Placar](https://placar.com.br/?p=37493) ·
[FIFA](https://inside.fifa.com/es/news/lugano-dice-adios-a-las-canchas-2927407)

Jogos pelo São Paulo em 2003-2006: o Lance conta 176, a Wikipedia 95 (só a liga). Por isso a carta não cita número.
