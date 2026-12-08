/**
 * PARTIDA VIVA — O CARD DO GOL (29/11, pedido do fundador: "ao invés da câmera ir perto do rosto do jogador, uma
 * animação visual com o card do jogador... e aí o CTA VOLTAR PARA A PARTIDA, volta no meio de campo e reinicia").
 *
 * Por que card e não close 3D: o rosto do atleta 3D de perto é onde o motor mais mostra limite (rig, pele, olhar); o
 * card é a identidade do jogo (DS 2027 "Respeito é ouro": spray, lambe, fita), roda liso em qualquer celular e mostra
 * o que importa — quem fez, o overall, o minuto, o placar novo.
 *
 * Sequência (~1,6 s até o CTA):
 *   0,00 s  o muro escurece e a faixa amarela RASGA a tela na diagonal (spray)
 *   0,12 s  G · O · L carimbam letra a letra (estêncil)
 *   0,35 s  o card do autor é COLADO (lambe torto + duas fitas adesivas)
 *   0,75 s  o placar vira: o número de quem marcou sobe (o antigo cai)
 *   1,10 s  minuto, chance (xG) e a fita #gol
 *   1,40 s  CTA "VOLTAR PARA A PARTIDA" (+ "ver o replay"); volta sozinho em `autoMs` (a barra enche no botão)
 *
 * Gol do adversário: a mesma peça em cal/concreto (sem o amarelo da festa), "GOL DELES".
 * Ouro só pra lenda (regra do DS: ouro chapado, nunca disputa com o amarelo). Sem degradê, sem brilho.
 * O palco é sempre deitado (e girado no celular em pé): as medidas são do CONTÊINER (cqh/cqw), não da tela.
 */
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { L } from '@/i18n/L';
import type { Ficha } from './tipos';
import { CARD_CTA_MS, CARD_SAIDA_MS } from './filme';

export interface DadosDoCardDoGol {
  chave: string;
  autor?: Ficha;
  nome: string;
  lado: 'home' | 'away';
  minuto: number;
  placarCasa: number;
  placarFora: number;
  siglaCasa: string;
  siglaFora: string;
  xg?: number;
  /** O jogador é uma lenda (LEGACY): o card ganha o fio de ouro. */
  lenda?: boolean;
}

const POS_CURTA: Record<string, string> = { GK: 'GOL', CB: 'ZAG', LB: 'LE', RB: 'LD', CDM: 'VOL', CM: 'MC', CAM: 'MEI', LM: 'ME', RM: 'MD', LW: 'PE', RW: 'PD', ST: 'ATA', CF: 'CA' };
const posDe = (f?: Ficha) => (f?.pos ? POS_CURTA[f.pos.toUpperCase()] ?? f.pos.toUpperCase() : f?.slot === 'gol' ? 'GOL' : '');
const chanceDe = (xg: number) =>
  xg >= 0.35 ? L('chance clara', 'big chance') : xg >= 0.15 ? L('meia chance', 'half chance') : L('gol difícil', 'tough finish');

/** O número que vira: o antigo cai, o novo desce de cima (placar de estádio). */
function NumeroQueVira({ de, para, atraso, forte }: { de: number; para: number; atraso: number; forte: boolean }) {
  const vira = de !== para;
  return (
    <span className="relative inline-flex h-[1em] w-[0.62em] justify-center overflow-hidden tabular-nums">
      <motion.span
        className="absolute"
        initial={{ y: '0%' }}
        animate={{ y: vira ? '110%' : '0%' }}
        transition={{ delay: atraso, duration: 0.32, ease: [0.6, 0, 0.4, 1] }}
      >
        {de}
      </motion.span>
      {vira && (
        <motion.span
          className={`absolute ${forte ? 'text-rua' : ''}`}
          initial={{ y: '-110%' }}
          animate={{ y: '0%' }}
          transition={{ delay: atraso + 0.08, type: 'spring', stiffness: 420, damping: 22 }}
        >
          {para}
        </motion.span>
      )}
    </span>
  );
}

export function CardDoGol({
  dados,
  nosso,
  onVoltar,
  onReplay,
  autoMs = 12000,
}: {
  dados: DadosDoCardDoGol;
  /** De que lado está quem assiste (o gol "nosso" é festa; o deles, não). */
  nosso: 'home' | 'away';
  onVoltar: () => void;
  onReplay?: () => void;
  autoMs?: number;
}) {
  const festa = dados.lado === nosso;
  const [saindo, setSaindo] = useState(false);
  const [cta, setCta] = useState(false);
  const feito = useRef(false);
  const sair = (depois: () => void) => {
    if (feito.current) return;
    feito.current = true;
    setSaindo(true);
    window.setTimeout(depois, CARD_SAIDA_MS);
  };
  const voltarRef = useRef(onVoltar);
  voltarRef.current = onVoltar;
  useEffect(() => {
    const t1 = window.setTimeout(() => setCta(true), CARD_CTA_MS);
    const t2 = window.setTimeout(() => sair(() => voltarRef.current()), CARD_CTA_MS + autoMs);
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') sair(() => voltarRef.current()); };
    window.addEventListener('keydown', tecla);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); window.removeEventListener('keydown', tecla); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados.chave]);

  const f = dados.autor;
  const casaAntes = dados.lado === 'home' ? Math.max(0, dados.placarCasa - 1) : dados.placarCasa;
  const foraAntes = dados.lado === 'away' ? Math.max(0, dados.placarFora - 1) : dados.placarFora;
  const letras = L('GOL', 'GOAL').split('');
  // As letras são ESTÊNCIL PRETO sobre a faixa (amarela na festa, cal no gol deles) — pôster de rua.
  const tinta = 'text-asfalto-27';
  const faixa = festa ? 'bg-rua' : 'bg-cal';
  const ovr = f?.ovr;

  return (
    <motion.div
      role="dialog"
      aria-label={L(`Gol de ${f?.nome ?? dados.nome}`, `Goal by ${f?.nome ?? dados.nome}`)}
      className="absolute inset-0 z-[30] overflow-hidden [container-type:size]"
      initial={{ opacity: 1 }}
      animate={{ opacity: saindo ? 0 : 1 }}
      transition={{ duration: 0.3 }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* o muro: escurece o jogo atrás (o campo segue à vista, apagado) */}
      <motion.div className="absolute inset-0 bg-asfalto-27" initial={{ opacity: 0 }} animate={{ opacity: 0.88 }} transition={{ duration: 0.25 }} />
      <div className="rua-grao pointer-events-none absolute inset-0 opacity-60" />

      {/* a faixa que rasga a tela (spray) — entra pela esquerda, na diagonal */}
      <motion.div
        aria-hidden
        className={`absolute left-[-10%] top-[12cqh] h-[36cqh] w-[120%] ${faixa}`}
        style={{ rotate: -4, transformOrigin: 'left center' }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: saindo ? 0 : 1 }}
        transition={{ duration: 0.34, ease: [0.7, 0, 0.2, 1] }}
      />

      <div className="relative grid h-full w-full grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-center gap-[3cqw] px-[5cqw] pb-[10cqh]">
        {/* ── O CARD (lambe colado) ── */}
        <motion.div
          className="relative justify-self-end"
          initial={{ y: '-120cqh', rotate: -14, scale: 1.08 }}
          animate={saindo ? { y: '120cqh', rotate: 8 } : { y: 0, rotate: -4, scale: 1 }}
          transition={saindo ? { duration: 0.3, ease: 'easeIn' } : { delay: 0.35, type: 'spring', stiffness: 260, damping: 19 }}
        >
          {/* fitas adesivas */}
          <motion.span aria-hidden className="absolute -top-[2.4cqh] left-[8%] z-10 h-[6cqh] w-[34%] rotate-[-8deg] bg-papel/75"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.62, duration: 0.14 }} />
          <motion.span aria-hidden className="absolute -bottom-[2.2cqh] right-[6%] z-10 h-[6cqh] w-[30%] rotate-[6deg] bg-papel/75"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.7, duration: 0.14 }} />
          <div
            className={`relative flex h-[66cqh] aspect-[5/7] flex-col overflow-hidden bg-cal text-asfalto-27 ${dados.lenda ? 'outline outline-[0.9cqh] outline-ouro-27' : ''}`}
            style={{ boxShadow: `1.4cqh 1.4cqh 0 ${festa ? 'var(--color-rua)' : 'var(--color-fio)'}` }}
          >
            {/* foto */}
            <div className="relative min-h-0 flex-1 overflow-hidden bg-concreto">
              {f?.rosto ? (
                <img src={f.rosto} alt="" className="h-full w-full object-cover object-top grayscale-[0.15]" referrerPolicy="no-referrer" />
              ) : (
                <span className="flex h-full w-full items-center justify-center font-spray font-black leading-none text-rua" style={{ fontSize: '24cqh' }}>
                  {f?.iniciais ?? dados.nome.slice(0, 2).toUpperCase()}
                </span>
              )}
              {/* overall + posição (canto do card) */}
              {ovr != null && (
                <motion.div
                  className="absolute left-0 top-0 flex flex-col items-center bg-asfalto-27 px-[1.6cqh] pb-[0.8cqh] pt-[0.6cqh] text-papel"
                  initial={{ scale: 1.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.78, type: 'spring', stiffness: 500, damping: 20 }}
                  style={{ transformOrigin: 'top left' }}
                >
                  <span className={`font-spray font-black leading-[0.9] tabular-nums ${dados.lenda ? 'text-ouro-27' : 'text-rua'}`} style={{ fontSize: '9cqh' }}>{ovr}</span>
                  <span className="font-prova font-bold uppercase tracking-[0.12em]" style={{ fontSize: '2.4cqh' }}>{posDe(f)}</span>
                </motion.div>
              )}
              {/* o minuto, carimbado */}
              <motion.span
                className={`absolute bottom-[1.6cqh] right-[1.6cqh] -rotate-6 px-[1.2cqh] font-spray font-black leading-none text-asfalto-27 tabular-nums ${faixa}`}
                style={{ fontSize: '6.5cqh' }}
                initial={{ scale: 2.4, opacity: 0, rotate: -18 }}
                animate={{ scale: 1, opacity: 1, rotate: -6 }}
                transition={{ delay: 1.05, type: 'spring', stiffness: 600, damping: 18 }}
              >
                {dados.minuto}&prime;
              </motion.span>
            </div>
            {/* nome + classe */}
            <div className="flex flex-col items-start gap-[0.4cqh] px-[2cqh] pb-[1.6cqh] pt-[1.2cqh]">
              <span className="max-w-full truncate font-voz leading-[0.95]" style={{ fontSize: '7.4cqh' }}>{f?.nome ?? dados.nome}</span>
              <span className="font-prova font-bold uppercase tracking-[0.14em] text-fio" style={{ fontSize: '2.3cqh' }}>
                {(dados.lado === 'home' ? dados.siglaCasa : dados.siglaFora)}{f?.classe ? ` · ${f.classe}` : ''}
              </span>
            </div>
          </div>
        </motion.div>

        {/* ── GOL + placar + CTA ── */}
        <div className="relative flex min-w-0 flex-col items-start justify-center gap-[2.4cqh]">
          {!festa && (
            <motion.span
              className="bg-cal px-[1.2cqh] font-prova font-bold uppercase tracking-[0.2em] text-asfalto-27"
              style={{ fontSize: '2.6cqh' }}
              initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}
            >
              {L(`Gol do ${dados.lado === 'home' ? dados.siglaCasa : dados.siglaFora}`, `${dados.lado === 'home' ? dados.siglaCasa : dados.siglaFora} score`)}
            </motion.span>
          )}
          <h2 className={`flex font-spray font-black uppercase leading-[0.78] ${tinta}`} style={{ fontSize: letras.length > 3 ? '25cqh' : '32cqh', letterSpacing: '-0.01em' }}>
            {letras.map((c, i) => (
              <motion.span
                key={i}
                className="inline-block"
                initial={{ scale: 2.2, opacity: 0, rotate: i % 2 ? 10 : -10, y: -30 }}
                animate={saindo ? { opacity: 0, y: 30 } : { scale: 1, opacity: 1, rotate: [-4, 3, -2][i % 3], y: 0 }}
                transition={saindo ? { duration: 0.2 } : { delay: 0.12 + i * 0.09, type: 'spring', stiffness: 700, damping: 17 }}
              >
                {c}
              </motion.span>
            ))}
          </h2>

          {/* placar que vira */}
          <motion.div
            className="flex items-center gap-[2cqh] bg-asfalto-27 px-[2cqh] py-[1cqh] text-papel shadow-[0.8cqh_0.8cqh_0_var(--color-linha)]"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.55, duration: 0.22 }}
          >
            <span className={`font-impact tracking-wide ${dados.lado === 'home' ? '' : 'text-suave'}`} style={{ fontSize: '5cqh' }}>{dados.siglaCasa}</span>
            <span className="flex items-center gap-[1cqh] font-spray font-black leading-none" style={{ fontSize: '10cqh' }}>
              <NumeroQueVira de={casaAntes} para={dados.placarCasa} atraso={0.75} forte={festa} />
              <span className="text-fio">×</span>
              <NumeroQueVira de={foraAntes} para={dados.placarFora} atraso={0.75} forte={festa} />
            </span>
            <span className={`font-impact tracking-wide ${dados.lado === 'away' ? '' : 'text-suave'}`} style={{ fontSize: '5cqh' }}>{dados.siglaFora}</span>
          </motion.div>

          {dados.xg != null && dados.xg > 0 && (
            <motion.span
              className="font-prova uppercase tracking-[0.14em] text-suave"
              style={{ fontSize: '2.6cqh' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}
            >
              {chanceDe(dados.xg)} · xG {dados.xg.toFixed(2).replace('.', ',')}
            </motion.span>
          )}

          <AnimatePresence>
            {cta && !saindo && (
              <motion.div
                className="flex flex-wrap items-center gap-[2.4cqh]"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <button
                  type="button"
                  autoFocus
                  onClick={() => sair(onVoltar)}
                  className="relative inline-flex items-center overflow-hidden bg-rua px-[3cqh] font-impact uppercase leading-none text-asfalto-27 shadow-[0.9cqh_0.9cqh_0_var(--color-papel)] transition-[transform,box-shadow] active:translate-x-[0.4cqh] active:translate-y-[0.4cqh] active:shadow-[0.4cqh_0.4cqh_0_var(--color-papel)]"
                  style={{ fontSize: '5cqh', minHeight: 'max(44px, 11cqh)' }}
                >
                  {/* a barra do "volta sozinho": enche por baixo do texto */}
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 bg-asfalto-27/15"
                    style={{ width: '100%', transformOrigin: 'left', animation: `pv-card-auto ${autoMs}ms linear forwards` }}
                  />
                  <span className="relative">{L('Voltar para a partida', 'Back to the match')} →</span>
                </button>
                {onReplay && (
                  <button
                    type="button"
                    onClick={() => sair(onReplay)}
                    className="font-prova font-bold uppercase tracking-[0.16em] text-cal underline decoration-rua decoration-[0.5cqh] underline-offset-[0.8cqh]"
                    style={{ fontSize: '2.8cqh', minHeight: 44 }}
                  >
                    {L('Ver o replay', 'Watch replay')}
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* a fita da casa, embaixo */}
      {festa && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-[-4%] bottom-[2.5cqh] flex h-[7cqh] items-center overflow-hidden bg-rua text-asfalto-27"
          style={{ rotate: 2 }}
          initial={{ x: '-105%' }}
          animate={{ x: saindo ? '105%' : '0%' }}
          transition={{ delay: saindo ? 0 : 1.1, duration: 0.4, ease: [0.7, 0, 0.2, 1] }}
        >
          <div className="rua-fita-trilho flex max-w-none shrink-0 items-center gap-[5cqh] whitespace-nowrap pl-[3cqh] font-voz leading-none" style={{ fontSize: '4.4cqh' }}>
            {Array.from({ length: 16 }, (_, i) => <span key={i}>{['#gol', '#correloko', '#persista', '#respeito'][i % 4]}</span>)}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
