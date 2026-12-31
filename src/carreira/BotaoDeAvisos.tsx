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
        <span className="font-impact text-[20px] uppercase leading-tight text-papel">{L('Avisos no celular', 'Phone alerts')}</span>
        <span className="text-[14px] text-suave">
          {estado === 'negado'
            ? L('Libere no navegador.', 'Allow in the browser.')
            : L('Mata-mata às 19h e lembrete do dia.', '7pm knockout and a daily reminder.')}
        </span>
      </div>
      {estado !== 'negado' ? (
        <button type="button" disabled={ocupado} onClick={() => void alternar()} className={estado === 'ligado' ? 'shrink-0 min-h-[48px] border-2 border-linha px-4 font-impact text-[18px] uppercase text-papel' : 'shrink-0 min-h-[48px] border-2 border-papel px-4 font-impact text-[18px] uppercase text-papel'}>
          {estado === 'ligado' ? L('Desligar', 'Turn off') : L('Ligar', 'Turn on')}
        </button>
      ) : null}
    </div>
  );
}
