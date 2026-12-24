/**
 * O SORTEIO DO PERFIL LENDÁRIO (src/criarJogador/lendas.ts): os perfis da posição giram e param num craque —
 * "Você vai jogar como…". Mostra a força de nascimento (89) e o pico do perfil, atributo por atributo.
 * Uma troca grátis (mostra o próximo da fila do clube). Nenhuma imagem de craque: só nome, temporada e números.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '@/i18n/L';
import { overallFromAttributes } from '@/entities/player';
import type { PlayerAttributes } from '@/entities/types';
import { NOMES_REAIS, TROCAS_GRATIS, lendasDaPosicao, nascerComo, nomeDaLenda, ovrDoPico, sortearLenda, type Lenda } from './lendas';
import { NOME_DA_POSICAO, type PosicaoDoCriado } from './jogador';

const ehEn = () => L('pt', 'en') === 'en';
const t = (x: readonly [string, string]) => L(x[0], x[1]);
const BARRAS: [keyof PlayerAttributes, [string, string]][] = [
  ['finalizacao', ['Finalização', 'Finishing']], ['drible', ['Drible', 'Dribbling']], ['velocidade', ['Velocidade', 'Pace']], ['passe', ['Passe', 'Passing']],
  ['marcacao', ['Marcação', 'Defending']], ['fisico', ['Físico', 'Physical']], ['tatico', ['Tático', 'Tactics']],
];
const GIRO_MS = 2400;

export default function Sorteio({ pos, semente, nomeDoJogador, onConfirmar }: { pos: PosicaoDoCriado; semente: string; nomeDoJogador: string; onConfirmar: (l: Lenda, troca: number) => void }) {
  const [troca, setTroca] = useState(0);
  const [girando, setGirando] = useState(true);
  const [mostrado, setMostrado] = useState(0);
  const todos = useMemo(() => lendasDaPosicao(pos), [pos]);
  const lenda = useMemo(() => sortearLenda(semente, pos, troca), [semente, pos, troca]);
  const timer = useRef<number>(0);
  const en = ehEn();

  // o giro: os nomes passam rápido e vão freando até o sorteado
  useEffect(() => {
    if (!lenda || !todos.length) return;
    setGirando(true);
    const fim = todos.indexOf(lenda), t0 = performance.now();
    let i = Math.floor(Math.random() * todos.length);
    const passo = () => {
      const f = (performance.now() - t0) / GIRO_MS;
      if (f >= 1) { setMostrado(fim); setGirando(false); try { navigator.vibrate?.(60); } catch { /* sem vibração */ } return; }
      i = (i + 1) % todos.length; setMostrado(i);
      timer.current = window.setTimeout(passo, 50 + 260 * f * f);
    };
    passo();
    return () => window.clearTimeout(timer.current);
  }, [lenda, todos]);

  if (!lenda) return null;
  const nasce = nascerComo(lenda), pico = ovrDoPico(lenda), ovr = overallFromAttributes(nasce, lenda.pos);
  const vistos = todos[mostrado] ?? lenda;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4" data-sorteio={girando ? 'girando' : lenda.id}>
      <div className="pt-2 text-center text-xs font-bold uppercase tracking-[0.2em] text-white/60">{t(NOME_DA_POSICAO[pos])} · {L('perfil lendário', 'legendary profile')}</div>
      <div className="mt-1 text-center text-sm text-white/80">{L(`${nomeDoJogador} vai jogar como`, `${nomeDoJogador} will play like`)}</div>

      <div className={`relative mt-3 overflow-hidden rounded-3xl border-2 p-5 text-center transition-colors ${girando ? 'border-white/15 bg-white/5' : 'border-lime-400 bg-gradient-to-b from-lime-400/20 to-transparent'}`}>
        <div className={`font-display font-black leading-none ${girando ? 'text-3xl text-white/70' : 'text-4xl text-papel'}`} aria-live="polite">
          {nomeDaLenda(vistos, en).split(' · ')[0]}
        </div>
        <div className={`mt-1 font-display text-2xl font-black ${girando ? 'text-white/40' : 'text-lime-400'}`}>{vistos.ano}</div>
        {!girando && <>
          {NOMES_REAIS && <div className="mt-2 text-sm text-white/85">{t(lenda.feito)}</div>}
          <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-xs">
            {NOMES_REAIS && <span className="rounded-full bg-white/10 px-2.5 py-1">{t(lenda.estilo)}</span>}
            <span className="rounded-full bg-white/10 px-2.5 py-1">{L('Marca', 'Signature')}: <b>{t(lenda.marca)}</b></span>
            <span className="rounded-full bg-white/10 px-2.5 py-1">{L('Pé do craque', "Legend's foot")}: <b>{lenda.pe === 'left' ? L('esquerdo', 'left') : lenda.pe === 'both' ? L('os dois', 'both') : L('direito', 'right')}</b></span>
          </div>
        </>}
      </div>

      {!girando && <>
        <div className="mt-4 flex items-end justify-between">
          <div><div className="text-xs text-white/60">{L('Nasce com', 'Starts at')}</div><div className="font-display text-4xl font-black text-lime-400">{ovr}</div></div>
          <div className="text-right"><div className="text-xs text-white/60">{L('Pico do perfil', 'Profile peak')}</div><div className="font-display text-4xl font-black text-white/50">{pico}</div></div>
        </div>
        <div className="mt-2 space-y-1.5">
          {BARRAS.map(([k, n]) => (
            <div key={k} className="flex items-center gap-2 text-xs">
              <span className="w-[86px] shrink-0 text-white/75">{t(n)}</span>
              <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-0 rounded-full bg-white/20" style={{ width: `${lenda.pico[k]}%` }} />
                <div className="absolute inset-y-0 left-0 rounded-full bg-lime-400" style={{ width: `${nasce[k]}%` }} />
              </div>
              <span className="w-[52px] shrink-0 text-right font-bold tabular-nums">{nasce[k]}<span className="text-white/40">/{lenda.pico[k]}</span></span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-white/60">{L('A barra clara é o pico do perfil. Jogando, seu jogador cresce nesse formato — e pode passar dele.', 'The light bar is the profile peak. As you play, your player grows in that shape — and can go past it.')}</p>
      </>}

      <div className="mt-auto space-y-2 pb-1 pt-4">
        <button type="button" disabled={girando} onClick={() => onConfirmar(lenda, troca)} className="min-h-[56px] w-full rounded-2xl bg-lime-400 text-lg font-black text-black disabled:opacity-40">
          {L('Jogar com esse perfil', 'Play with this profile')}
        </button>
        <button type="button" disabled={girando || troca >= TROCAS_GRATIS} onClick={() => setTroca((x) => x + 1)} className="min-h-[44px] w-full rounded-2xl bg-white/10 text-sm font-bold disabled:opacity-40">
          {troca >= TROCAS_GRATIS ? L('Troca grátis já usada', 'Free swap already used') : L('Trocar de perfil (1 troca grátis)', 'Swap profile (1 free swap)')}
        </button>
      </div>
    </div>
  );
}
