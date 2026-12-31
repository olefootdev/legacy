/**
 * LEGACY LEAGUE — a liga da Partida Viva (só se joga no modo LEGACY, em campo).
 *
 * A ESCADA (fundador, 10/12 — docs/OLEFOOT-ENGAJADO.md): pontos acumulam de 0 a
 * 1.000, a divisão é a faixa de pontos, até 10 partidas por dia somam, 1 partida
 * deixa o dia ativo e cada dia fora custa 3 × dias seguidos. Sempre contra o time
 * de outro manager real, sorteado pelo servidor; só vale com custódia + filme.
 * Liga Global e Liga Ole seguem no motor delas — esta é outra liga.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { L, LOCALE } from '@/i18n/L';
import { useGameDispatch } from '@/game/store';
import { abrirPartida, expCurto, lerLiga, type EstadoDaLiga, type LinhaDaTabela, type PartidaDaLiga } from '@/legacyLeague/cliente';
import { deitarTela } from '@/partidaViva/orientacao';
import { ligarSom } from '@/partidaViva/som';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { COLUNA_DA_LIGA, LinhaRua, PremioRua, RegrasRua } from '@/components/leagues/RuaTabela';

/** Quantas linhas da escada aparecem sem tocar. */
const TOPO_DA_ESCADA = 5;

function SeloDaPartida({ p }: { p: PartidaDaLiga }) {
  const [texto, tom] = p.status === 'valida'
    ? [`${p.golsPro}×${p.golsContra} · +${p.pontos}`, 'bg-rua text-asfalto-27']
    : p.status === 'aberta' ? [L('em aberto', 'open'), 'border border-linha text-suave']
      : p.status === 'invalida' ? [L('não validada', 'not validated'), 'border border-linha text-baixa']
        : [L('expirou', 'expired'), 'border border-linha text-mudo'];
  return <span className={`shrink-0 px-2 py-1 font-impact text-[16px] uppercase leading-none ${tom}`}>{texto}</span>;
}

export default function LegacyLeague() {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const [estado, setEstado] = useState<EstadoDaLiga | 'sem_sessao' | 'indisponivel' | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => { void lerLiga().then(setEstado); }, []);
  useEffect(carregar, [carregar]);

  const jogar = async () => {
    // O toque libera som e tela deitada (o navegador só deixa dentro de um gesto).
    void deitarTela();
    ligarSom();
    setAbrindo(true);
    setErro(null);
    const r = await abrirPartida();
    setAbrindo(false);
    if ('erro' in r) {
      setErro(r.erro === 'limite do dia' ? L('Chega por hoje. Volte amanhã.', "That's it for today. Back tomorrow.") : L('A partida não abriu. Tente de novo.', "The match didn't open. Try again."));
      return;
    }
    dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: r.adversario, awayName: r.adversario.name } });
    navigate(`/match/ao-vivo?liga=${encodeURIComponent(r.partida)}`);
  };

  const topo = (linha?: string, acao?: ReactNode, aside?: ReactNode) => (
    <TopoPagina titulo="Legacy League" linha={linha} arte="ligas" foco="82% 50%" voltar="/ligas" aside={aside}>{acao}</TopoPagina>
  );

  if (estado === null) return <div className={COLUNA_DA_LIGA}>{topo(L('Carregando…', 'Loading…'))}</div>;
  if (estado === 'sem_sessao') {
    return <div className={COLUNA_DA_LIGA}>{topo(L('Entre na sua conta para jogar.', 'Sign in to play.'))}<BotaoRua to="/login" className="w-full">{L('Entrar', 'Sign in')}</BotaoRua></div>;
  }
  if (estado === 'indisponivel') {
    return <div className={COLUNA_DA_LIGA}>{topo(L('A liga está fora do ar.', 'The league is offline.'))}<BotaoRua onClick={() => { setEstado(null); carregar(); }} className="w-full">{L('Tentar de novo', 'Try again')}</BotaoRua></div>;
  }

  const e = estado;
  const semJogo = e.hoje.restantesHoje <= 0;
  const m = e.minha;
  const divNome = (id: string) => e.regras.divisoes.find((d) => d.id === id)?.nome ?? id;
  const proxima = m.proximaDivisao;
  const faixaAtual = e.regras.divisoes.find((d) => d.id === m.divisao)?.min ?? 0;
  const pctFaixa = proxima ? Math.max(0, Math.min(100, ((m.pontos - faixaAtual) / Math.max(1, proxima.faltam + m.pontos - faixaAtual)) * 100)) : 100;
  const premio = e.premios?.proximos[0];
  const linhaDaEscada = (l: LinhaDaTabela) => (
    <LinhaRua
      key={l.posicao}
      pos={l.posicao}
      tom={l.voce ? 'eu' : l.posicao === 1 ? 'lider' : 'normal'}
      nome={l.voce ? L('Você', 'You') : l.clube?.nome ?? '—'}
      sub={L(`${divNome(l.divisao)} · ${l.diasAtivos} dias`, `${divNome(l.divisao)} · ${l.diasAtivos} days`)}
      valor={l.pontos}
    />
  );
  return (
    <div className={COLUNA_DA_LIGA}>
      {topo(
        L(`O primeiro a ${e.regras.meta} pontos vence.`, `First to ${e.regras.meta} points wins.`),
        undefined,
        m.ranqueado ? <span className="bg-asfalto-27 px-3 py-2.5 font-impact text-[24px] leading-none text-rua">{L(`${m.posicao}º`, `#${m.posicao}`)}</span> : undefined,
      )}

      {/* Onde estou e quanto falta */}
      <section className="flex min-w-0 flex-col gap-3 bg-concreto p-4">
        <div className="flex min-w-0 items-end justify-between gap-3">
          <span className="min-w-0 font-impact text-[clamp(32px,10vw,46px)] uppercase leading-none text-papel [overflow-wrap:anywhere]">{divNome(m.divisao)}</span>
          <span className="shrink-0 font-impact text-[clamp(44px,14vw,64px)] leading-none text-papel tabular-nums">{m.pontos}</span>
        </div>
        <span aria-hidden className="block h-3 bg-linha"><span className="block h-full bg-ouro-27" style={{ width: `${pctFaixa}%` }} /></span>
        {proxima && <span className="text-[15px] text-suave">{L(`${proxima.faltam} pontos para ${proxima.nome}`, `${proxima.faltam} points to ${proxima.nome}`)}</span>}
      </section>

      <BotaoRua disabled={semJogo} busy={abrindo} onClick={() => { void jogar(); }} className="min-h-[64px] w-full text-[26px]">
        {abrindo ? L('Sorteando…', 'Drawing…') : semJogo ? L('Volte amanhã', 'Back tomorrow') : L('Jogar', 'Play')}
      </BotaoRua>
      {erro && <p role="alert" className="text-[15px] text-baixa">{erro}</p>}
      {e.hoje.perdeSeNaoJogar > 0 && (
        <p className="border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[16px] leading-snug text-papel">
          {L(`Jogue hoje ou perca ${e.hoje.perdeSeNaoJogar} pontos.`, `Play today or lose ${e.hoje.perdeSeNaoJogar} points.`)}
        </p>
      )}
      {premio && <PremioRua rotulo={premio.rotulo} sub={L(`falta ${premio.falta}`, `${premio.falta} to go`)} valor={`+${expCurto(premio.exp)}`} />}

      {/* A escada: o topo e você; o resto abre */}
      {e.tabela.length > 0 && (
        <section aria-label={L('A escada', 'The ladder')} className="flex min-w-0 flex-col gap-1.5">
          {e.tabela.filter((l, i) => i < TOPO_DA_ESCADA || l.voce).map(linhaDaEscada)}
        </section>
      )}
      <div className="flex min-w-0 flex-col">
        {e.tabela.length > TOPO_DA_ESCADA && (
          <Dobra titulo={L('Escada completa', 'Full ladder')} valor={e.tabela.length}>{e.tabela.map(linhaDaEscada)}</Dobra>
        )}
        {e.premios && (
          <Dobra titulo={L('Prêmios', 'Prizes')} valor={e.premios.total > 0 ? `${expCurto(e.premios.total)} EXP` : undefined}>
            {e.premios.proximos.map((pr) => <PremioRua key={pr.tipo} rotulo={pr.rotulo} sub={L(`falta ${pr.falta}`, `${pr.falta} to go`)} valor={`+${expCurto(pr.exp)}`} />)}
            <ol className="flex flex-col">
              {e.premios.ganhos.slice(0, 5).map((pr) => (
                <li key={pr.chave} className="flex min-h-[44px] items-center gap-2 border-b border-linha px-1 text-[15px]">
                  <span className="min-w-0 flex-1 text-suave">
                    {pr.rotulo} · {new Date(pr.quando).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' })}
                  </span>
                  <span className="shrink-0 font-impact text-[18px] tabular-nums text-ouro-27">+{expCurto(pr.exp)}</span>
                </li>
              ))}
            </ol>
          </Dobra>
        )}
        {e.partidas.length > 0 && (
          <Dobra titulo={L('Suas partidas', 'Your matches')} valor={e.partidas.length}>
            {e.partidas.map((p) => (
              <div key={p.id} className="flex min-w-0 items-center gap-2 bg-concreto px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block font-impact text-[19px] uppercase leading-tight text-papel [overflow-wrap:anywhere]">{p.adversario?.nome ?? '—'}</span>
                  <span className="block text-[14px] text-suave">
                    {new Date(p.quando).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {p.status === 'invalida' && p.motivo ? ` · ${p.motivo}` : ''}
                  </span>
                </span>
                <SeloDaPartida p={p} />
              </div>
            ))}
          </Dobra>
        )}
        <Dobra titulo={L('Como funciona', 'How it works')}>
          <RegrasRua
            itens={[
              L('Você joga em campo contra o time de outro manager.', "You play on the pitch against another manager's team."),
              L(`Até ${e.regras.pontuamPorDia} partidas por dia somam pontos. Hoje: ${Math.min(e.hoje.validas, e.regras.pontuamPorDia)}.`, `Up to ${e.regras.pontuamPorDia} matches a day earn points. Today: ${Math.min(e.hoje.validas, e.regras.pontuamPorDia)}.`),
              L(`Uma partida mantém o dia ativo. Sequência: ${m.sequencia}.`, `One match keeps the day active. Streak: ${m.sequencia}.`),
              L(`Cada dia fora custa ${e.regras.perdaPorDiaFora} pontos × os dias seguidos sem jogar.`, `Each day away costs ${e.regras.perdaPorDiaFora} points × the days in a row you missed.`),
              L(`Quem chega a ${e.regras.meta} é campeão e a escada zera.`, `Whoever reaches ${e.regras.meta} is champion and the ladder resets.`),
              ...(e.campeao?.clube ? [L(`Último campeão: ${e.campeao.voce ? 'você' : e.campeao.clube.nome}.`, `Last champion: ${e.campeao.voce ? 'you' : e.campeao.clube.nome}.`)] : []),
            ]}
          />
        </Dobra>
      </div>
    </div>
  );
}
