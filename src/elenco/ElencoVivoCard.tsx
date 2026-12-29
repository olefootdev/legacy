import { Link } from 'react-router-dom';
import { useGameStore } from '@/game/store';
import { useElencoVivo } from './useElencoVivo';
import { PropostasDaIA } from './PropostasDaIA';
import { SecaoRua } from '@/components/ui';
import { L } from '@/i18n/L';

/** Home: as propostas da semana e o atalho pro elenco vivo. Some quando não há nada aberto. */
export function ElencoVivoCard() {
  useElencoVivo();
  const abertas = useGameStore((s) => (s.elencoVivo?.propostas ?? []).reduce((n, p) => n + (p.status === 'aberta' ? 1 : 0), 0));
  if (!abertas) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={L('Propostas da semana', 'Offers this week')}>
      <SecaoRua label={L('Propostas da semana', 'Offers this week')} />
      <PropostasDaIA limite={2} />
      <Link to="/clube/elenco-vivo" className="font-impact text-[14px] uppercase text-rua">{L('Elenco vivo: papéis, base e olheiro', 'Living squad: roles, academy and scout')} →</Link>
    </section>
  );
}
