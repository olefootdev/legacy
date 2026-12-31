/**
 * PLACAR DE RESULTADO (2b): o resultado pichado em spray, do ponto de vista do
 * manager. Vitória em rua, empate em papel, derrota em mudo. Sem glow.
 * (A convocação que morava aqui virou `components/ligaole/Convocacao`.)
 */
import { cn } from '@/lib/utils';

/** Placar pichado: "3×1" em spray. `resultado` pinta do ponto de vista do manager. */
export function PlacarRua({
  golsCasa,
  golsFora,
  resultado,
  tamanho = 'grande',
  className,
}: {
  golsCasa: number;
  golsFora: number;
  resultado?: 'W' | 'D' | 'L' | null;
  tamanho?: 'grande' | 'medio' | 'pequeno';
  className?: string;
}) {
  const tom = resultado === 'W' ? 'text-rua' : resultado === 'L' ? 'text-mudo' : 'text-papel';
  const size =
    tamanho === 'grande' ? 'clamp(88px, 28vw, 168px)' : tamanho === 'medio' ? 'clamp(48px, 14vw, 80px)' : '30px';
  return (
    <span className={cn('inline-block whitespace-nowrap font-spray font-black leading-[0.85] tabular-nums', tom, className)} style={{ fontSize: size }}>
      {golsCasa}×{golsFora}
    </span>
  );
}
