/**
 * CERIMÔNIA: a medalha cai girando, bate no chão e levanta poeira. Uma por vez; quando chegam
 * mais de duas juntas (quem já jogava antes), mostra todas numa tela só. Nunca abre em partida.
 */
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { BotaoRua } from '@/components/ui';
import { useGameDispatch, useGameStore } from '@/game/store';
import { L, LOCALE } from '@/i18n/L';
import { ArteDaMedalha } from './ArteDaMedalha';
import { PONTOS_DO_DEGRAU, medalhaPorId, nomeDoDegrau, type Medalha } from './medalhas';
import { medalhasPorMostrar, nivelDeRespeito, nomeDoNivel } from './respeito';

/** Poeira determinística: ângulo, distância e tamanho de cada grão. */
const GRAOS = Array.from({ length: 22 }, (_, i) => ({
  x: Math.cos((i / 22) * Math.PI * 2) * (110 + ((i * 37) % 70)),
  y: 90 + Math.sin((i / 22) * Math.PI * 2) * 34 - ((i * 23) % 40),
  t: 4 + ((i * 7) % 9),
}));

function Queda({ m, calmo }: { m: Medalha; calmo: boolean }) {
  if (calmo) return <div className="w-56"><ArteDaMedalha medalha={m} /></div>;
  const pesada = m.degrau === 'lenda';
  return (
    <div className="relative w-56" style={{ perspective: 900 }}>
      {GRAOS.map((g, i) => (
        <motion.span
          key={i} aria-hidden
          className="absolute left-1/2 top-1/2 rounded-full bg-cal"
          style={{ width: g.t, height: g.t }}
          initial={{ x: 0, y: 90, opacity: 0 }}
          animate={{ x: g.x, y: g.y, opacity: [0, 0.75, 0] }}
          transition={{ delay: 0.62, duration: pesada ? 1.5 : 1, ease: 'easeOut' }}
        />
      ))}
      <motion.div
        initial={{ y: '-90vh', rotateY: 900, scale: 1.35 }}
        animate={{ y: ['-90vh', '0vh', pesada ? '-1vh' : '-4vh', '0vh'], rotateY: [900, 180, 60, 0], scale: [1.35, 1, 1.02, 1] }}
        transition={{ duration: pesada ? 1.5 : 1.25, times: [0, 0.5, 0.74, 1], ease: ['easeIn', 'easeOut', 'easeIn'] }}
      >
        <ArteDaMedalha medalha={m} />
      </motion.div>
    </div>
  );
}

export function CerimoniaDaMedalha() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const respeito = useGameStore((s) => s.respeito);
  const pronto = useGameStore((s) => s.userSettings?.hasDoneOnboarding ?? false);
  const calmo = useReducedMotion() ?? false;
  const caixa = useRef<HTMLDivElement>(null);
  const ids = medalhasPorMostrar(respeito);
  // Na história, o traço do 9 e a capa vêm antes da medalha.
  const contando = useGameStore((s) => !!s.historia?.ultimo) && pathname === '/historia';
  const aberta = pronto && ids.length > 0 && !pathname.startsWith('/match') && !contando;
  const chave = aberta ? (ids.length > 2 ? 'todas' : ids[0]!) : '';

  useEffect(() => {
    if (!chave) return;
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus();
    return () => antes?.focus?.();
  }, [chave]);

  if (!aberta) return null;
  const juntas = ids.length > 2;
  const mostradas = juntas ? ids : ids.slice(0, 1);
  const m = medalhaPorId(ids[0]!)!;
  const n = nivelDeRespeito(respeito);
  const subiu = n.nivel > (respeito?.nivelVisto ?? 1);
  const fechar = () => dispatch({ type: 'MARCAR_MEDALHAS_VISTAS', ids: mostradas });

  return (
    <div
      ref={caixa} role="dialog" aria-modal="true" aria-label={L('Medalha conquistada', 'Medal earned')} tabIndex={-1}
      onKeyDown={(e) => { if (e.key === 'Escape') fechar(); }}
      className="fixed inset-0 z-[85] flex flex-col items-center justify-center gap-6 overflow-hidden bg-asfalto-27/95 p-5 text-center outline-none"
    >
      {juntas ? (
        <>
          <h2 className="font-voz text-[clamp(36px,9vw,56px)] leading-none text-papel">{L(`Você já tem ${ids.length} medalhas`, `You already have ${ids.length} medals`)}</h2>
          <p className="max-w-sm font-prova text-[13px] text-mudo">{L('Tudo que você já fez no Olefoot agora vale medalha.', 'Everything you have done in Olefoot now earns a medal.')}</p>
          <ul className="grid max-h-[46vh] w-full max-w-md grid-cols-4 gap-3 overflow-y-auto sm:grid-cols-5">
            {ids.map((id, i) => (
              <motion.li key={id} initial={calmo ? false : { opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: calmo ? 0 : Math.min(i, 14) * 0.07, duration: 0.25 }}>
                <ArteDaMedalha medalha={medalhaPorId(id)!} />
                <span className="sr-only">{medalhaPorId(id)!.nome}</span>
              </motion.li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <Queda key={m.id} m={m} calmo={calmo} />
          <motion.div key={`${m.id}-t`} className="flex flex-col gap-1.5" initial={calmo ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: calmo ? 0 : 1.05, duration: 0.3 }}>
            <h2 className="font-voz text-[clamp(38px,10vw,60px)] leading-none text-papel">{m.nome}</h2>
            <p className="font-prova text-[13px] text-mudo">{m.como}</p>
            <p className="font-impact text-[20px] uppercase text-ouro-27">{nomeDoDegrau(m.degrau)} · +{PONTOS_DO_DEGRAU[m.degrau].toLocaleString(LOCALE)} {L('de respeito', 'respect')}</p>
          </motion.div>
        </>
      )}
      {subiu ? <p className="font-impact text-[20px] uppercase text-rua">{L(`Nível ${n.nivel}: ${nomeDoNivel(n.nivel)}`, `Level ${n.nivel}: ${nomeDoNivel(n.nivel)}`)}</p> : null}
      <div className="flex flex-wrap justify-center gap-4">
        <BotaoRua onClick={fechar}>{ids.length === 2 ? L('Próxima', 'Next') : L('Continuar', 'Continue')}</BotaoRua>
        {pathname !== '/manager/medalhas' ? <BotaoRua variante="contorno" onClick={() => { fechar(); navigate('/manager/medalhas'); }}>{L('Ver álbum', 'See album')}</BotaoRua> : null}
      </div>
    </div>
  );
}
