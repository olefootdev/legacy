/**
 * AS 47 MEDALHAS do "9 de Respeito" — catálogo e regra de cada uma (docs/RESPEITO.md). PURO.
 *
 * Quatro metais: Chão (ferro), Corre (amarelo), Respeito (aço com ouro) e Lenda (ouro).
 * `emBreve` = o que ela premia ainda não existe no jogo (ou o jogo ainda não registra):
 * aparece no álbum, mas ninguém ganha. Medalha não se compra e não dá força ao time.
 */
import type { OlefootGameState } from '@/game/types';
import { computeCareerTier } from '@/systems/careerTiers';
import { semanaCompleta } from '@/carreira/carreira';
import { NIVEIS_DO_PASSE, nivelDoPasse } from '@/eventos/eventos';
import { L } from '@/i18n/L';
import { TOTAL, hidratarHistoria, quantosVencidos, venceuCapitulo } from '@/historia/historia';

export type DegrauDaMedalha = 'chao' | 'corre' | 'respeito' | 'lenda';
export type FamiliaDaMedalha = 'historia' | 'carreira' | 'conquistas' | 'campo' | 'titulos' | 'elenco' | 'eventos' | 'comunidade';

export interface Medalha {
  id: string; familia: FamiliaDaMedalha; degrau: DegrauDaMedalha;
  /** O número gravado, usado quando a arte não carrega. */
  num: string; nome: string; como: string; emBreve?: boolean;
}

/** Quanto cada metal vale em Respeito (uma vez só). */
export const PONTOS_DO_DEGRAU: Readonly<Record<DegrauDaMedalha, number>> = { chao: 40, corre: 150, respeito: 500, lenda: 1_500 };

export function nomeDoDegrau(d: DegrauDaMedalha): string {
  return { chao: L('Chão', 'Ground'), corre: L('Corre', 'Hustle'), respeito: L('Respeito', 'Respect'), lenda: L('Lenda', 'Legend') }[d];
}

export const MEDALHAS: readonly Medalha[] = [
  { id: 'dono-do-terrao', familia: 'historia', degrau: 'chao', num: '1', nome: L('Dono do Terrão', 'King of the Dirt Pitch'), como: L('Vencer o capítulo 1', 'Win chapter 1') },
  { id: 'dono-do-morro', familia: 'historia', degrau: 'chao', num: '2', nome: L('Dono do Morro', 'King of the Hill'), como: L('Vencer o capítulo 2', 'Win chapter 2') },
  { id: 'dono-do-porto', familia: 'historia', degrau: 'corre', num: '3', nome: L('Dono do Porto', 'King of the Docks'), como: L('Vencer o capítulo 3', 'Win chapter 3') },
  { id: 'dono-do-viaduto', familia: 'historia', degrau: 'corre', num: '4', nome: L('Dono do Viaduto', 'King of the Overpass'), como: L('Vencer o capítulo 4', 'Win chapter 4') },
  { id: 'dono-do-centro', familia: 'historia', degrau: 'respeito', num: '5', nome: L('Dono do Centro', 'King of Downtown'), como: L('Vencer o capítulo 5', 'Win chapter 5') },
  { id: 'dono-do-estadio-velho', familia: 'historia', degrau: 'respeito', num: '6', nome: L('Dono do Estádio Velho', 'King of the Old Stadium'), como: L('Vencer o capítulo 6', 'Win chapter 6') },
  { id: 'dono-da-cidade', familia: 'historia', degrau: 'respeito', num: '7', nome: L('Dono da Cidade', 'King of the City'), como: L('Vencer o capítulo 7', 'Win chapter 7') },
  { id: 'meu-9', familia: 'historia', degrau: 'chao', num: 'EU', nome: L('Meu 9', 'My 9'), como: L('Pôr um nome no Muro', 'Put a name on the Wall') },
  { id: 'capa-da-resenha', familia: 'historia', degrau: 'corre', num: 'CAPA', nome: L('Capa da Resenha', 'Front Page'), como: L('Juntar as 7 capas', 'Collect all 7 covers') },
  { id: '9-de-respeito', familia: 'historia', degrau: 'lenda', num: '9', nome: L('9 de Respeito', '9 of Respect'), como: L('Todos os capítulos e todas as missões', 'Every chapter and every mission') },
  { id: 'fraldinha', familia: 'carreira', degrau: 'chao', num: '1', nome: L('Fraldinha', 'Rookie'), como: L('Fundar o clube', 'Found the club') },
  { id: 'juvenil', familia: 'carreira', degrau: 'chao', num: '100K', nome: L('Juvenil', 'Youth'), como: L('100 mil EXP na carreira', '100k career EXP') },
  { id: 'amador', familia: 'carreira', degrau: 'chao', num: '500K', nome: L('Amador', 'Amateur'), como: L('500 mil EXP na carreira', '500k career EXP') },
  { id: 'profissional', familia: 'carreira', degrau: 'corre', num: '2M', nome: L('Profissional', 'Professional'), como: L('2 milhões de EXP na carreira', '2M career EXP') },
  { id: 'campeao', familia: 'carreira', degrau: 'corre', num: '8M', nome: L('Campeão', 'Champion'), como: L('8 milhões de EXP na carreira', '8M career EXP') },
  { id: 'internacional', familia: 'carreira', degrau: 'respeito', num: '20M', nome: L('Internacional', 'International'), como: L('20 milhões de EXP na carreira', '20M career EXP') },
  { id: 'raro', familia: 'carreira', degrau: 'respeito', num: '80M', nome: L('Raro', 'Rare'), como: L('80 milhões de EXP na carreira', '80M career EXP') },
  { id: 'lenda', familia: 'carreira', degrau: 'lenda', num: '250M', nome: L('Lenda', 'Legend'), como: L('250 milhões de EXP na carreira', '250M career EXP') },
  { id: 'primeira-semana', familia: 'conquistas', degrau: 'chao', num: '7/7', nome: L('Primeira semana', 'First week'), como: L('7 tarefas da primeira semana', 'All 7 first-week tasks') },
  { id: 'rei-do-classico', familia: 'conquistas', degrau: 'corre', num: '5V', nome: L('Rei do clássico', 'Derby king'), como: L('5 clássicos de domingo vencidos', 'Win 5 Sunday derbies') },
  { id: 'campeao-da-copa', familia: 'conquistas', degrau: 'respeito', num: '4/4', nome: L('Campeão da copa', 'Cup champion'), como: L('Vencer a copa de fim de semana', 'Win the weekend cup') },
  { id: 'conselho-satisfeito', familia: 'conquistas', degrau: 'corre', num: '3/3', nome: L('Conselho satisfeito', 'Happy board'), como: L('Todas as metas da temporada', 'Meet every board goal in a season') },
  { id: 'manager-do-mes', familia: 'conquistas', degrau: 'respeito', num: 'MÊS', nome: L('Manager do Mês', 'Manager of the Month'), como: L('Prêmio mensal', 'Monthly award') },
  { id: 'best-manager-of-the-year', familia: 'conquistas', degrau: 'lenda', num: 'ANO', nome: L('Best Manager of the Year', 'Best Manager of the Year'), como: L('Prêmio anual', 'Yearly award') },
  { id: 'primeira-vitoria', familia: 'campo', degrau: 'chao', num: '1V', nome: L('Primeira vitória', 'First win'), como: L('Vencer uma partida', 'Win a match') },
  { id: 'goleada', familia: 'campo', degrau: 'corre', num: '5×0', nome: L('Goleada', 'Thrashing'), como: L('Vencer por 5 gols ou mais', 'Win by 5 goals or more') },
  { id: 'muralha', familia: 'campo', degrau: 'corre', num: '5J', nome: L('Muralha', 'The Wall'), como: L('5 jogos sem perder', '5 matches unbeaten') },
  { id: 'nos-acrescimos', familia: 'campo', degrau: 'corre', num: '85’', nome: L('Nos acréscimos', 'Stoppage time'), como: L('Gol aos 85 minutos ou depois', 'Score at 85 minutes or later') },
  { id: 'redencao', familia: 'campo', degrau: 'respeito', num: 'CAL', nome: L('Redenção', 'Redemption'), como: L('Perder um pênalti e depois converter', 'Miss a penalty, then convert one') },
  { id: 'dono-do-lance', familia: 'campo', degrau: 'corre', num: '+1', nome: L('Dono do lance', 'Owns the play'), como: L('Melhorar o jogo de outro manager na arena', 'Improve another manager’s match in the arena'), emBreve: true },
  { id: 'na-voz', familia: 'campo', degrau: 'chao', num: 'VOZ', nome: L('Na voz', 'By voice'), como: L('Vencer usando comando de voz', 'Win using voice commands'), emBreve: true },
  { id: 'liga-ole', familia: 'titulos', degrau: 'respeito', num: '1º', nome: L('Liga Olé', 'Liga Olé'), como: L('Ser campeão', 'Be champion') },
  { id: 'legends-cup', familia: 'titulos', degrau: 'respeito', num: 'TAÇA', nome: L('Legends Cup', 'Legends Cup'), como: L('Ser campeão', 'Be champion') },
  { id: 'dinastia', familia: 'titulos', degrau: 'lenda', num: '3×', nome: L('Dinastia', 'Dynasty'), como: L('3 títulos da Liga Olé', '3 Liga Olé titles') },
  { id: 'topo-da-escada', familia: 'titulos', degrau: 'lenda', num: '1000', nome: L('Topo da escada', 'Top of the ladder'), como: L('1.000 pontos na Legacy League', '1,000 points in the Legacy League') },
  { id: 'joia-da-base', familia: 'elenco', degrau: 'chao', num: '16', nome: L('Joia da base', 'Academy gem'), como: L('Primeiro jovem revelado', 'First youngster revealed') },
  { id: 'bom-negocio', familia: 'elenco', degrau: 'chao', num: 'EXP', nome: L('Bom negócio', 'Good deal'), como: L('Primeira venda para a IA', 'First sale to an AI club') },
  { id: 'pendurou-as-chuteiras', familia: 'elenco', degrau: 'corre', num: '38', nome: L('Pendurou as chuteiras', 'Hung up the boots'), como: L('Aposentadoria no seu clube', 'A player retires at your club') },
  { id: 'cria-da-casa', familia: 'elenco', degrau: 'respeito', num: '11', nome: L('Cria da casa', 'Homegrown'), como: L('11 titulares vindos da base', '11 starters from the academy') },
  { id: 'meu-craque', familia: 'elenco', degrau: 'corre', num: '89', nome: L('Meu craque', 'My star'), como: L('Criar o seu jogador', 'Create your player') },
  { id: 'selo-da-temporada', familia: 'eventos', degrau: 'respeito', num: '30', nome: L('Selo da temporada', 'Season badge'), como: L('Nível 30 do passe', 'Reach pass level 30') },
  { id: 'festival-de-verao', familia: 'eventos', degrau: 'respeito', num: '30V', nome: L('Festival de Verão', 'Summer Festival'), como: L('30 vitórias até 31/01', '30 wins by Jan 31') },
  { id: 'proximos-festivais', familia: 'eventos', degrau: 'respeito', num: '?', nome: L('Próximos festivais', 'Next festivals'), como: L('30 vitórias na janela de cada um', '30 wins in each festival window'), emBreve: true },
  { id: 'fundador-2027', familia: 'eventos', degrau: 'lenda', num: '27', nome: L('Fundador 2027', '2027 Founder'), como: L('Jogar nas 7 semanas do lançamento', 'Play in all 7 launch weeks'), emBreve: true },
  { id: 'primeiro-recruta', familia: 'comunidade', degrau: 'chao', num: '2', nome: L('Primeiro recruta', 'First recruit'), como: L('Um amigo entra pelo seu link', 'A friend joins through your link'), emBreve: true },
  { id: 'dono-da-resenha', familia: 'comunidade', degrau: 'corre', num: 'TOP', nome: L('Dono da resenha', 'Group chat boss'), como: L('Vencer a liga dos amigos', 'Win the friends league'), emBreve: true },
  { id: 'duelo-marcado', familia: 'comunidade', degrau: 'chao', num: 'X1', nome: L('Duelo marcado', 'Duel set'), como: L('Vencer em Criar Partida', 'Win in Create Match'), emBreve: true },
];

const POR_ID = new Map(MEDALHAS.map((m) => [m.id, m]));
export const medalhaPorId = (id: string): Medalha | undefined => POR_ID.get(id);
export const arteDaMedalha = (id: string): string => `/respeito/m-${id}.webp`;

/** Prêmios que só o servidor sabe; o aparelho avisa pelo `REGISTRAR_MEDALHAS_DO_SERVIDOR`. */
export const DO_SERVIDOR: ReadonlySet<string> = new Set(['manager-do-mes', 'best-manager-of-the-year', 'topo-da-escada']);

const DOS_CAPITULOS = ['dono-do-terrao', 'dono-do-morro', 'dono-do-porto', 'dono-do-viaduto', 'dono-do-centro', 'dono-do-estadio-velho', 'dono-da-cidade'];
const CARGOS = ['fraldinha', 'juvenil', 'amador', 'profissional', 'campeao', 'internacional', 'raro', 'lenda'];

/** Os campos do save que as regras leem: se nenhum mudou, não há o que conferir. */
export const CAMPOS_DAS_MEDALHAS = [
  'finance', 'missoesResgatadas', 'eventos', 'conselho', 'results', 'quickBestWin', 'playerScars',
  'ligaOleTitles', 'legendsCupTitles', 'elencoVivo', 'lineup', 'players', 'historia',
] as const satisfies readonly (keyof OlefootGameState)[];

/** Tudo que este save já merece. Aceita save antigo e incompleto. */
export function medalhasMerecidas(s: Partial<OlefootGameState>): string[] {
  const out: string[] = [];
  const se = (ok: boolean, id: string) => { if (ok) out.push(id); };
  const jogou = (s.results?.length ?? 0) > 0;

  if (Object.keys(s.players ?? {}).length > 0) {
    const cargo = computeCareerTier(s.finance?.expLifetimeEarned ?? 0).id;
    out.push(...CARGOS.slice(0, cargo));
  }

  // História (docs/HISTORIA.md): as 7 capas chegam com as 7 vitórias.
  const h = hidratarHistoria(s.historia);
  DOS_CAPITULOS.forEach((id, i) => se(venceuCapitulo(h, i + 1), id));
  se(!!h?.nome9, 'meu-9');
  se(quantosVencidos(h) === TOTAL, 'capa-da-resenha');
  se(quantosVencidos(h) === TOTAL && h!.missoes.length === TOTAL, '9-de-respeito');

  se(semanaCompleta(s.missoesResgatadas ?? []), 'primeira-semana');
  se((s.eventos?.classico?.v ?? 0) >= 5, 'rei-do-classico');
  se((s.eventos?.copa?.titulos ?? 0) >= 1, 'campeao-da-copa');
  se((s.conselho?.historico ?? []).some((h) => h.metasTotal > 0 && h.metasBatidas >= h.metasTotal), 'conselho-satisfeito');

  // O próprio clube joga sempre em casa nestas linhas: `result` já é o dele.
  const res = s.results ?? [];
  const best = s.quickBestWin;
  se(res.some((r) => r.result === 'win') || !!best, 'primeira-vitoria');
  se((!!best && best.homeScore - best.awayScore >= 5) || res.some((r) => r.result === 'win' && Math.abs(r.scoreHome - r.scoreAway) >= 5), 'goleada');
  se(jogou && res.length >= 5 && res.slice(0, 5).every((r) => r.result !== 'loss'), 'muralha');
  const marcas = Object.values(s.playerScars ?? {}).flat();
  se(marcas.some((m) => m?.kind === 'clutch_goal_90'), 'nos-acrescimos');
  se(marcas.some((m) => m?.kind === 'redemption'), 'redencao');

  se((s.ligaOleTitles ?? 0) >= 1, 'liga-ole');
  se((s.ligaOleTitles ?? 0) >= 3, 'dinastia');
  se((s.legendsCupTitles ?? 0) >= 1, 'legends-cup');

  const base = new Set(s.elencoVivo?.daBase ?? []);
  se(base.size > 0, 'joia-da-base');
  se((s.elencoVivo?.propostas ?? []).some((p) => p.status === 'aceita'), 'bom-negocio');
  se((s.elencoVivo?.aposentados ?? []).length > 0, 'pendurou-as-chuteiras');
  const titulares = Object.values(s.lineup ?? {});
  se(titulares.length >= 11 && titulares.every((id) => base.has(id)), 'cria-da-casa');
  se(Object.values(s.players ?? {}).some((p) => !!p.criadoPorFoto || !!p.cardDaHistoria), 'meu-craque');

  se(nivelDoPasse(s.eventos?.passe?.xp ?? 0) >= NIVEIS_DO_PASSE, 'selo-da-temporada');
  se(s.eventos?.festival?.id === 'festival-de-verao-2026' && s.eventos.festival.vitorias >= 30, 'festival-de-verao');
  return out;
}
