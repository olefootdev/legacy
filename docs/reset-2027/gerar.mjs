import { writeFileSync } from 'node:fs';
import { dims, capitulos, medalhas, degraus, nomeSave, semana, vende, naoVende, lacos, metas, riscos, etapas, decisoes, construcao, animacoes } from './dados.mjs';
const aqui = new URL('.', import.meta.url);
const milhar = (n) => n.toLocaleString('pt-BR');
const conta = (k) => medalhas.filter((m) => m.save === k).length;
const familias = [...new Set(medalhas.map((m) => m.familia))];


const md = `# 9 de Respeito — plano do reset 2027 

> Gerado por \`node docs/reset-2027/gerar.mjs\` a partir de \`dados.mjs\`. Não edite à mão.
> 29/12/2026 · proposta, nada implementado. Números de meta são hipóteses.

**Pergunta central:** "Quem é o teu 9 de respeito?" Cada pessoa dá à camisa 9 o nome de quem lhe ensinou a amar futebol.
O nome escrito no capítulo 1 reaparece nas costas da camisa no 6 e entra em campo no 7.

**Regra:** nada entra se não servir a pelo menos três das cinco dimensões, e uma delas é o amor pelo futebol.

## Dimensões
${dims.map(([, n, r, c]) => `- **${n}.** ${r} ${c}`).join('\n')}

## A semana
${semana.map(([a, b, c]) => `- **${a} — ${b}.** ${c}.`).join('\n')}

**Chefe com força fixa**, vencível por um clube grátis. Criar, treinar, comprar, revelar e chamar amigo são a resposta ao chefe.

## Capítulos
${capitulos.map((c) => `### ${c.n}. ${c.nome} — ${c.lugar}
**${c.chefe}**, ${c.quem}. Capa: "${c.capa}" · ${milhar(c.exp)} EXP (uma vez)

${c.cena}

- Jogo do chefe: ${c.jogo}
- Escolha: ${c.escolha}
- Se perder: ${c.perdeu}
${dims.map(([k, n]) => `- **${k === 'expansao' ? 'Fica no jogo' : n}:** ${c[k]}`).join('\n')}
`).join('\n')}
## Viral
${lacos.map(([t, a, b]) => `- **${t}.** ${a} ${b}`).join('\n')}

## Comercial
| Produto | O que é | Entra em | Situação |
|---|---|---|---|
${vende.map((r) => `| ${r.join(' | ')} |`).join('\n')}

Não se vende: ${naoVende.join('; ')}.

## Medalhas (${medalhas.length})
${conta('ja')} na hora, ${conta('ajuste')} pedem ajuste, ${conta('novo')} novas. Degraus: os das cartas (\`DEGRAU_CLASSES\`).

| Família | Medalha | Número | Como ganha | Degrau | Quem já joga |
|---|---|---|---|---|---|
${medalhas.map((m) => `| ${m.familia} | ${m.nome} | ${m.num} | ${m.como} | ${degraus[m.degrau]} | ${nomeSave[m.save]} |`).join('\n')}

## Construção (ordem, sem datas)
${construcao.map(([t, q, a, p], i) => `${i + 1}. **${t}.** ${q} Arquivos: ${a}. Pronto quando: ${p}`).join('\n')}

## Animações
${animacoes.map(([, t, q, d, k]) => `- **${t}** (${d}): ${q} ${k}`).join('\n')}

## Arte
Ilustrações em \`img/\` (7 chefes, 7 cenas, 47 medalhas), geradas no Figma "Olefoot 2027 · 9 de Respeito · Arte". \`recortar-arte.py\` recorta as folhas originais em medalhas. Personagens inventados.
Regra: nenhuma chuteira ou camisa com listra, símbolo ou marca. Nome e número entram por cima, em texto do jogo, nunca dentro da imagem.

## No código
- **Medalhas:** catálogo puro em \`src/medalhas/\`; lista permanente fora de \`CAMPOS_DA_TEMPORADA\`; conceder **antes** de \`semPontosDeTemporadaVelha\` apagar os campos; união entre aparelhos em \`onboarding_flags\`; Manager do Mês, Best Manager e Topo da escada vêm do servidor. Régua \`test:medalhas\`.
- **Chefes:** id \`historia-c1\`… (como \`classico-…\`); força fixa, não \`forcaDoXi + n\` como na copa. Capítulo 5 usa \`tecnico.habito\`; capítulo 7 usa \`planoSalvo\`.
- **Encosta aí / Segura a bronca:** \`planoSalvo.ts\` e \`arena.ts\`. Hoje pedem conta; jogar sem conta é novo.
- **Noite do Viaduto:** \`sala.ts\` guarda as salas na memória do servidor; evento com muita gente precisa de teste de carga.
- **Jornal e rival:** propostas 1 e 2 de \`docs/RPG-SOCIAL.md\`.
- **Página de craque:** partir de \`/playervip/:handle\` (pública). \`/legend/:id\` pede login. As duas precisam de título e imagem no HTML inicial.
- **Convite da história:** não credita a rede de Expansão.
- **Calibragem:** medir a força real dos elencos; 1.000 partidas por chefe com clube grátis, médio e forte.

## Metas de partida (hipóteses)
${metas.map(([d, q, n]) => `- **${d}:** ${q}: ${n}`).join('\n')}

## Etapas
| Ordem | Etapa | Fundador | Claude | Segue se |
|---|---|---|---|---|
${etapas.map((x, i) => `| ${i + 1} | ${x.nome} | ${x.voce} | ${x.eu} | ${x.pronto} |`).join('\n')}

## Riscos
${riscos.map(([t, x]) => `- **${t}.** ${x}`).join('\n')}

## Decisões do fundador
${decisoes.map(([t, r, n]) => `- **${t}.** ${r} ${n}`).join('\n')}
`;
writeFileSync(new URL('PLANO.md', aqui), md);
console.log(medalhas.length, conta('ja'), conta('ajuste'), conta('novo'), familias.map((f) => f + medalhas.filter((m) => m.familia === f).length).join(' '));
