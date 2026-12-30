import { cn } from '@/lib/utils';

/** O 9 da campanha: um traço pintado por nível, do 2 ao 8, e o ouro no nível 9. */
export const TRACOS = [
  '8,311 79,311 79,344 50,414 8,372', '79,344 122,344 151,414 50,414', '122,242 193,242 193,372 151,414 122,344',
  '71,216 122,216 122,242 105,242 93,271 42,271', '0,42 71,70 71,216 42,271 0,229', '0,42 42,0 151,0 193,42 122,70 71,70', '122,70 193,42 193,242 122,242',
];

export function NoveDeRespeito({ nivel, className }: { nivel: number; className?: string }) {
  return (
    <svg viewBox="-4 -4 201 422" aria-hidden className={className}>
      {TRACOS.map((p, i) => (
        <polygon key={p} points={p} className={cn(i < nivel - 1 ? (nivel >= 9 ? 'fill-ouro-27' : 'fill-rua') : 'fill-none stroke-fio')} strokeWidth={3} strokeDasharray={i < nivel - 1 ? undefined : '8 8'} />
      ))}
    </svg>
  );
}
