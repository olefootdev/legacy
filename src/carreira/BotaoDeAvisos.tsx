import { useEffect, useState } from 'react';
import { desligarAvisos, estadoDosAvisos, ligarAvisos, type EstadoDosAvisos } from './avisos';
import { L } from '@/i18n/L';

/** Liga/desliga os avisos no celular. Some quando o navegador ou o servidor não dão suporte. */
export function BotaoDeAvisos() {
  const [estado, setEstado] = useState<EstadoDosAvisos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { void estadoDosAvisos().then(setEstado); }, []);
  if (!estado || estado === 'sem_suporte' || estado === 'indisponivel') return null;
  const alternar = async () => {
    setOcupado(true);
    setEstado(estado === 'ligado' ? await desligarAvisos() : await ligarAvisos());
    setOcupado(false);
  };
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 border-2 border-linha px-4 py-3">
      <div className="flex min-w-0 flex-col">
        <span className="font-impact text-[16px] uppercase text-papel">{L('Avisos no celular', 'Phone alerts')}</span>
        <span className="font-prova text-[11.5px] text-mudo">
          {estado === 'negado'
            ? L('Bloqueados no navegador. Libere nas configurações do site.', 'Blocked in the browser. Allow them in site settings.')
            : L('Mata-mata às 19h e um lembrete se você ainda não jogou no dia.', '7pm knockout and a reminder if you have not played today.')}
        </span>
      </div>
      {estado !== 'negado' ? (
        <button type="button" disabled={ocupado} onClick={() => void alternar()} className={estado === 'ligado' ? 'shrink-0 border-2 border-linha px-3 py-1.5 font-impact text-[14px] uppercase text-papel' : 'shrink-0 bg-ouro-27 px-3 py-1.5 font-impact text-[14px] uppercase text-asfalto'}>
          {estado === 'ligado' ? L('Desligar', 'Turn off') : L('Ligar', 'Turn on')}
        </button>
      ) : null}
    </div>
  );
}
