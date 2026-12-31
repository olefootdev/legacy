import { posLabel } from '@/components/match/posLabel';
import { L } from '@/i18n/L';
import { useEffect, useState } from 'react';
import type {
  CornerType,
  FreeKickType,
  SetPieceChoice,
  SetPieceContext,
  SetPieceTaker,
  SetPieceTarget,
} from './types';

interface Props {
  key?: import("react").Key;
  ctx: SetPieceContext;
  /** Tempo limite pra escolher (multiplayer-safe). 0 = sem limite. */
  pickTimeSeconds?: number;
  /** Auto-pick mais alto se tempo zera. */
  onResolve: (choice: SetPieceChoice) => void;
  /** Cabeçalho contextual (ex: "67' · Falta perigosa"). */
  headerLabel?: string;
}

const CORNER_TYPES: { id: CornerType; label: string; desc: string }[] = [
  { id: 'short', label: L('Curto', 'Short'), desc: L('Toca de cabeça com lateral, mantém posse', 'Quick one-two with the full-back, keep possession') },
  { id: 'near_post', label: L('Primeiro pau', 'Near post'), desc: L('Cruzamento você temo pra frente da área', 'Whipped cross to the front of the box') },
  { id: 'far_post', label: L('Segundo pau', 'Far post'), desc: L('Bola alta pro outro lado da área', 'High ball to the far side of the box') },
];

const FREE_KICK_TYPES: { id: FreeKickType; label: string; desc: string }[] = [
  { id: 'direct_shot', label: L('Chuta direto', 'Shoot direct'), desc: L('Tenta o gol — exige pernada e mira', 'Go for goal — needs power and aim') },
  { id: 'cross', label: L('Cruza na área', 'Cross into the box'), desc: L('Bola alta pro corredor cabeceiar', 'High ball for a runner to head') },
  { id: 'short_pass', label: L('Toca curto', 'Play it short'), desc: L('Reinicia jogada, segura posse', 'Restart the move, keep possession') },
];

export function LiveSetPieceManager({
  ctx,
  pickTimeSeconds = 8,
  onResolve,
  headerLabel,
}: Props) {
  const [takerId, setTakerId] = useState<string | null>(ctx.takers[0]?.id ?? null);
  const [type, setType] = useState<CornerType | FreeKickType | null>(
    ctx.mode === 'corner' ? 'far_post' : 'cross',
  );
  const [targetId, setTargetId] = useState<string | null>(
    ctx.mode === 'corner' ? (ctx.targets[0]?.id ?? null) : null,
  );
  const [timeLeft, setTimeLeft] = useState(pickTimeSeconds);

  // Timer
  useEffect(() => {
    if (!pickTimeSeconds) return;
    setTimeLeft(pickTimeSeconds);
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          // Auto-resolve com defaults (top batedor, far_post / cross)
          if (takerId && type) {
            onResolve({
              mode: ctx.mode,
              takerId,
              type,
              targetId: targetId ?? undefined,
              distance: ctx.distance,
              zone: ctx.zone,
            });
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickTimeSeconds]);

  function handleConfirm() {
    if (!takerId || !type) return;
    onResolve({
      mode: ctx.mode,
      takerId,
      type,
      targetId: targetId ?? undefined,
      distance: ctx.distance,
      zone: ctx.zone,
    });
  }

  const types = ctx.mode === 'corner' ? CORNER_TYPES : FREE_KICK_TYPES;
  const headline = ctx.mode === 'corner' ? L('Escanteio pra nós!', 'Corner to us!') : L('Falta perigosa!', 'Dangerous free kick!');
  const lateralityLabel =
    ctx.mode === 'corner'
      ? L(`Canto ${ctx.cornerSide === 'left' ? 'esquerdo' : 'direito'}`, `${ctx.cornerSide === 'left' ? 'Left' : 'Right'} corner`)
      : ctx.distance != null
        ? L(`${Math.round(ctx.distance)}m do gol · ${ctx.zone === 'center' ? 'centralizada' : ctx.zone === 'left' ? 'lado esquerdo' : 'lado direito'}`, `${Math.round(ctx.distance)}m from goal · ${ctx.zone === 'center' ? 'central' : ctx.zone === 'left' ? 'left side' : 'right side'}`)
        : '';

  return (
    <div
      className="relative min-h-screen w-full bg-rua text-asfalto-27 flex flex-col items-center pt-6 pb-12 px-4 sm:px-6 select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Alambrado no topo da peça amarela (DS 2027). */}
      <span aria-hidden className="rua-alambrado pointer-events-none absolute inset-x-0 top-0 h-40 [--alambrado:rgba(13,13,12,0.22)]" />

      {/* Header editorial */}
      <div className="relative w-full max-w-[920px] flex items-baseline justify-between gap-3 mb-3">
        <div className="min-w-0 truncate font-prova text-[11px] font-bold uppercase tracking-[0.18em]">
          {headerLabel ?? L('Olefoot · Bola Parada', 'Olefoot · Set Piece')}
        </div>
        <div className="shrink-0 font-spray font-black text-[34px] leading-none tabular-nums">
          {timeLeft}<span className="font-prova text-[12px]">s</span>
        </div>
      </div>

      {/* Headline */}
      <h1
        className="relative font-impact uppercase text-center mb-1"
        style={{ fontSize: 'clamp(40px, 11vw, 80px)', lineHeight: 0.95 }}
      >
        {headline}
      </h1>
      <div className="relative font-voz text-[22px] leading-none mb-6">
        {lateralityLabel}
      </div>

      {/* Mini-pitch SVG mostrando posição da bola parada */}
      <div className="relative w-full max-w-[920px] mb-6">
        <SetPieceFieldSVG ctx={ctx} />
      </div>

      {/* SELETOR DE BATEDOR */}
      <div className="relative w-full max-w-[920px] mb-5">
        <div className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-asfalto-27/80 mb-2">— 
          {L('Quem bate?', 'Who takes it?')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ctx.takers.slice(0, 3).map((t) => (
            <TakerCard
              key={t.id}
              taker={t}
              selected={takerId === t.id}
              onSelect={() => setTakerId(t.id)}
            />
          ))}
        </div>
      </div>

      {/* SELETOR DE TIPO DE BATIDA */}
      <div className="relative w-full max-w-[920px] mb-5">
        <div className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-asfalto-27/80 mb-2">— 
          {L('Como bate?', 'How to take it?')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {types.map((t) => (
            <TypeCard
              key={t.id}
              label={t.label}
              desc={t.desc}
              selected={type === t.id}
              onSelect={() => setType(t.id)}
            />
          ))}
        </div>
      </div>

      {/* CORREDOR DESIGNADO (apenas em corner ou cross) */}
      {ctx.mode === 'corner' || (ctx.mode === 'free_kick' && type === 'cross') ? (
        <div className="relative w-full max-w-[920px] mb-5">
          <div className="font-prova text-[11px] font-bold uppercase tracking-[0.2em] text-asfalto-27/80 mb-2">— 
            {L('Quem cabeceia?', 'Who heads it?')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ctx.targets.slice(0, 4).map((tg) => (
              <TargetCard
                key={tg.id}
                target={tg}
                selected={targetId === tg.id}
                onSelect={() => setTargetId(tg.id)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* CONFIRMAR */}
      <button
        type="button"
        onClick={handleConfirm}
        disabled={!takerId || !type}
        className="relative inline-flex min-h-[54px] items-center gap-2 bg-asfalto-27 px-8 font-impact text-[20px] uppercase leading-none text-rua shadow-[5px_5px_0_var(--color-papel)] transition-[transform,box-shadow,opacity] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_var(--color-papel)] disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed"
      >
        {L('Confirmar batida', 'Confirm kick')} <span aria-hidden>→</span>
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
function TakerCard({
  taker,
  selected,
  onSelect,
}: {
  key?: import("react").Key;
  taker: SetPieceTaker;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex items-center justify-between px-4 py-3 border-2 transition-all ${
        selected
          ? 'bg-asfalto-27 text-rua border-asfalto-27'
          : 'bg-transparent text-asfalto-27 border-asfalto-27/40 hover:border-asfalto-27'
      }`}
    >
      <div className="text-left">
        <div className="font-voz text-[20px] leading-none">
          {taker.displayName}
        </div>
        <div className="mt-1 font-prova text-[10px] font-bold uppercase tracking-[0.14em] opacity-70">
          #{taker.shirtNumber}
        </div>
      </div>
      <div className="font-impact text-[26px] leading-none tabular-nums">{taker.skillRating}</div>
    </button>
  );
}

function TypeCard({
  label,
  desc,
  selected,
  onSelect,
}: {
  key?: import("react").Key;
  label: string;
  desc: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex flex-col items-start text-left px-4 py-3 border-2 transition-all ${
        selected
          ? 'bg-asfalto-27 text-rua border-asfalto-27'
          : 'bg-transparent text-asfalto-27 border-asfalto-27/40 hover:border-asfalto-27'
      }`}
    >
      <div className="font-impact text-[18px] uppercase leading-none mb-1">{label}</div>
      <div className="text-[12px] leading-tight opacity-80">{desc}</div>
    </button>
  );
}

function TargetCard({
  target,
  selected,
  onSelect,
}: {
  key?: import("react").Key;
  target: SetPieceTarget;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex items-center justify-between px-3 py-2 border-2 transition-all ${
        selected
          ? 'bg-asfalto-27 text-rua border-asfalto-27'
          : 'bg-transparent text-asfalto-27 border-asfalto-27/40 hover:border-asfalto-27'
      }`}
    >
      <div className="text-left">
        <div className="font-voz text-[18px] leading-none">
          {target.displayName}
        </div>
        <div className="mt-1 font-prova text-[10px] font-bold uppercase tracking-[0.12em] opacity-70">
          #{target.shirtNumber} · {posLabel(target.position)}
        </div>
      </div>
      <div className="font-prova text-[10px] uppercase tracking-[0.14em] font-bold opacity-70">{L('CAB', 'HDR')}</div>
      <div className="font-impact text-[22px] leading-none tabular-nums">{target.skillRating}</div>
    </button>
  );
}

// Mini-pitch SVG editorial mostrando a posição da bola parada
function SetPieceFieldSVG({ ctx }: { ctx: SetPieceContext }) {
  const W = 600;
  const H = 240;
  // Coordenadas da bola
  let ballX = W / 2;
  let ballY = H * 0.55;

  if (ctx.mode === 'corner') {
    // Bola no canto perto do gol (à esquerda, gol em cima)
    ballX = ctx.cornerSide === 'left' ? 30 : W - 30;
    ballY = 30;
  } else {
    // Free kick: posicionado pela zone + distance
    if (ctx.zone === 'left') ballX = W * 0.3;
    else if (ctx.zone === 'right') ballX = W * 0.7;
    // Distance: até 35m vira até 50% do campo
    const dist = ctx.distance ?? 22;
    ballY = 30 + (Math.min(35, dist) / 35) * (H * 0.5);
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {/* Campo grass background com retrô feel */}
      <rect x="0" y="0" width={W} height={H} fill="#F2E61E" />
      {/* Linhas brancas / pretas no estilo Legacy */}
      {/* Trave do gol no topo */}
      <rect x={W / 2 - 70} y="20" width="140" height="3" fill="#000" />
      <line x1={W / 2 - 70} y1="20" x2={W / 2 - 70} y2="6" stroke="#000" strokeWidth="3" />
      <line x1={W / 2 + 70} y1="20" x2={W / 2 + 70} y2="6" stroke="#000" strokeWidth="3" />
      {/* Pequena área */}
      <rect
        x={W / 2 - 50}
        y="22"
        width="100"
        height="40"
        fill="none"
        stroke="#000"
        strokeWidth="1.5"
        opacity="0.7"
      />
      {/* Grande área */}
      <rect
        x={W / 2 - 130}
        y="22"
        width="260"
        height="100"
        fill="none"
        stroke="#000"
        strokeWidth="1.5"
        opacity="0.7"
      />
      {/* Linha de meio-campo */}
      <line x1="0" y1={H - 10} x2={W} y2={H - 10} stroke="#000" strokeWidth="1" opacity="0.5" />

      {/* Bola */}
      <circle cx={ballX} cy={ballY} r="9" fill="#000" stroke="#F2E61E" strokeWidth="2" />

      {/* Linha pontilhada do trajeto provável */}
      <line
        x1={ballX}
        y1={ballY}
        x2={W / 2}
        y2={50}
        stroke="#000"
        strokeWidth="1.5"
        strokeDasharray="4 4"
        opacity="0.5"
      />

      {/* Label */}
      <text
        x="12"
        y={H - 16}
        fontSize="10"
        fontFamily="ui-sans-serif, system-ui"
        fontWeight="700"
        letterSpacing="2"
        fill="#000"
        opacity="0.6"
      >
        {ctx.mode === 'corner'
          ? L(`ESCANTEIO ${ctx.cornerSide === 'left' ? 'ESQ' : 'DIR'}`, `CORNER ${ctx.cornerSide === 'left' ? 'L' : 'R'}`)
          : L(`FALTA · ${ctx.distance ?? 22}M`, `FREE KICK · ${ctx.distance ?? 22}M`)}
      </text>
    </svg>
  );
}
