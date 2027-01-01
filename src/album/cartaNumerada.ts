/**
 * A CARTA NUMERADA de qualquer jogador (docs/CARTAS-NA-SOLANA.md): do legend.json para o que o motor do card pinta.
 * O arquivo é a fonte única: painel (prévia), mídias da Solana e ficha do Arweave leem daqui. PURO.
 * O que o arquivo não diz sai dos próprios dados: clube e anos, os três melhores atributos, as habilidades.
 */
import { L } from '@/i18n/L';
import { overallFromAttributes } from '@/entities/player';
import type { PlayerAttributes } from '@/entities/types';
import type { Edicao } from './album';
import type { Atributo, Habilidade, VersoDoLugano } from './lugano';

export const EDICOES = ['prata', 'rara', 'ouro', 'celeste'] as const;
export type NomeDaEdicao = (typeof EDICOES)[number];
export const ESTAMPAS = ['diagonais', 'faixas', 'listras', 'raio', 'sol'] as const;
export type Estampa = (typeof ESTAMPAS)[number];
/** O bloco `carta` de cada fase no legend.json. Tudo opcional. */
export interface CartaDoArquivo {
  nome?: string; linha?: string; letra?: string; edicao?: NomeDaEdicao; onde?: string; tipo?: string; feito?: string;
  marca?: string[]; estampa?: Estampa;
  /** Só a ORDEM em que aparecem: quais ele tem, quem diz são os atributos. */
  habilidades?: string[];
  /** Endereço da imagem: retrato do mercado, recorte (sem fundo) e cenário. */
  retrato?: string; pessoa?: string; cena?: string;
}
/** O pedaço do legend.json que a carta usa. */
export interface FaseDoArquivo {
  phase: string; yearStart?: number; yearEnd?: number; mainClub?: string; collectionTitle?: string; initialSupply?: number; carta?: CartaDoArquivo;
  entity: { name: string; num?: number; pos: string; tagline?: string; mintOverall?: number; attrs: Partial<Record<Atributo, number>>; legacyTeamBooster?: Record<string, number> };
}
export interface ArquivoDoJogador { playerName?: string; shortName?: string; phases: FaseDoArquivo[] }
/** O que o motor pinta. */
export interface CartaNumerada { ed: Edicao; nome: string; linha: string; letra: string; estampa: Estampa; pessoa?: string; cena?: string; total: number; verso: VersoDoLugano }

export const NUMERO_DA_EDICAO: Record<NomeDaEdicao, Edicao> = { prata: 1, ouro: 2, celeste: 3, rara: 4 };
const DA_FASE: Record<string, NomeDaEdicao> = { revelacao: 'prata', consolidacao: 'rara', expansao: 'ouro', apice: 'celeste' };
export const edicaoDaFase = (f: FaseDoArquivo): NomeDaEdicao => f.carta?.edicao ?? DA_FASE[f.phase] ?? 'prata';

/** Quem tem a habilidade na partida: os limiares de server/smartfield/skills.py (o teste confere). Da mais marcante para a menos. */
export function habilidadesDe(a: Partial<Record<Atributo, number>>): Habilidade[] {
  const v = (k: Atributo) => a[k] ?? 60;
  const todas: [Habilidade, number, number][] = [
    ['desarme', v('marcacao'), 82], ['cabeceio', v('cabeceio'), 82], ['drible', v('drible'), 78], ['conducao', v('velocidade'), 85],
    ['passe', v('passe'), 80], ['lancamento', v('passe'), 80], ['cruzamento', Math.max(v('passe') - 4, a.bolaParada ?? 55), 84],
  ];
  return todas.filter(([, n, minimo]) => n >= minimo).sort((x, y) => y[1] - x[1]).map(([h]) => h);
}
const BONUS = (k: string) => ({ defense_pct: L('Defesa', 'Defence'), attack_pct: L('Ataque', 'Attack'), possession_pct: L('Posse', 'Possession'), stamina_pct: L('Fôlego', 'Stamina'), morale: L('Moral', 'Morale') })[k] ?? k;

export function cartaNumerada(arq: Pick<ArquivoDoJogador, 'playerName' | 'shortName'>, f: FaseDoArquivo): CartaNumerada {
  const c = f.carta ?? {}, e = f.entity, a = e.attrs;
  const attrs = Object.fromEntries((Object.keys(a) as Atributo[]).filter((k) => typeof a[k] === 'number').map((k) => [k, a[k]!])) as Record<Atributo, number>;
  const melhores = (Object.keys(attrs) as Atributo[]).filter((k) => k !== 'fairPlay' && k !== 'confianca').sort((x, y) => attrs[y] - attrs[x]);
  const pedidos = (c.marca ?? []).filter((k): k is Atributo => k in attrs);
  // A moral fica por último: o bônus que identifica a fase é o de campo.
  const [bonus, quanto] = Object.entries(e.legacyTeamBooster ?? {}).sort((x, y) => Number(x[0] === 'morale') - Number(y[0] === 'morale') || y[1] - x[1])[0] ?? ['morale', 0];
  const anos = f.yearStart ? (f.yearEnd && f.yearEnd !== f.yearStart ? `${f.yearStart}–${f.yearEnd}` : String(f.yearStart)) : '';
  const titulo = f.collectionTitle ?? e.name, vez = (h: string) => { const i = c.habilidades?.indexOf(h) ?? -1; return i < 0 ? 99 : i; };
  return {
    ed: NUMERO_DA_EDICAO[edicaoDaFase(f)], nome: c.nome ?? arq.shortName ?? arq.playerName ?? e.name, linha: c.linha ?? titulo, letra: c.letra ?? String(e.num ?? '★'),
    estampa: c.estampa ?? 'diagonais', pessoa: c.pessoa, cena: c.cena, total: f.initialSupply ?? 0,
    verso: {
      fase: f.phase, camisa: e.num ?? 0, forca: e.mintOverall ?? 0, onde: c.onde ?? [f.mainClub, anos].filter(Boolean).join(' · '),
      tipo: c.tipo ?? e.pos, feito: c.feito ?? titulo, frase: e.tagline ?? '', attrs,
      marca: (pedidos.length === 3 ? pedidos : melhores.slice(0, 3)) as VersoDoLugano['marca'],
      habilidades: habilidadesDe(a).sort((x, y) => vez(x) - vez(y)), time: [BONUS(bonus), quanto],
    },
  };
}

/** O que a pessoa precisa corrigir no arquivo antes de criar. Vazio = pode criar. */
export function problemasDoArquivo(arq: ArquivoDoJogador): string[] {
  const p: string[] = [], edicoes = new Set<string>();
  for (const f of arq.phases) {
    const n = f.entity?.name?.trim() || f.phase, c = cartaNumerada(arq, f);
    if (!f.initialSupply) p.push(`${n}: falta a quantidade de cartas.`);
    if (!c.verso.camisa) p.push(`${n}: falta o número da camisa.`);
    const noJogo = overallFromAttributes(f.entity.attrs as PlayerAttributes, f.entity.pos);
    if (c.verso.forca !== noJogo) p.push(`${n}: a carta diz força ${c.verso.forca}, mas no jogo esses atributos dão ${noJogo}.`);
    if (!c.verso.frase) p.push(`${n}: falta a frase do verso.`);
    if (!c.verso.time[1]) p.push(`${n}: falta o bônus do time.`);
    for (const k of f.carta?.marca ?? []) if (!(k in c.verso.attrs)) p.push(`${n}: o atributo "${k}" não existe.`);
    const ed = edicaoDaFase(f);
    if (edicoes.has(ed)) p.push(`${n}: duas cartas ${ed}.`);
    edicoes.add(ed);
  }
  return p;
}
