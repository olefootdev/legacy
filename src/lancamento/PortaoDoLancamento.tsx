import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BotaoRua } from '@/components/ui/Rua';
import { L } from '@/i18n/L';
import { signInWithEmail } from '@/supabase/auth';
import { trazerPerfilDaConta } from '@/supabase/trazerPerfil';
import { ABRE_EM_MS, abertaSempre, conferirAcesso, jaAbriu, quantoFalta } from './abertura';

/** Em `vite dev` o portão só aparece com `?portao=1`. */
function semPortao(): boolean {
  if (abertaSempre(window.location.pathname)) return true;
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('portao') !== '1';
}

/** Nada do jogo monta (nem save, nem liga) enquanto a conta não pode entrar. */
export function PortaoDoLancamento({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(() => jaAbriu(Date.now()) || semPortao());
  const [conferindo, setConferindo] = useState(!aberto);

  useEffect(() => {
    if (aberto) return;
    let vivo = true;
    void conferirAcesso().then((a) => {
      if (!vivo) return;
      if (a === 'liberado') setAberto(true);
      setConferindo(false);
    });
    return () => { vivo = false; };
  }, [aberto]);

  if (aberto) return <>{children}</>;
  if (conferindo) return <div className="min-h-dvh bg-asfalto-27" aria-busy="true" />;
  return <TelaFechada />;
}

function TelaFechada() {
  const [agora, setAgora] = useState(() => Date.now());
  const [entrando, setEntrando] = useState(false);
  useEffect(() => {
    const t = setInterval(() => {
      setAgora(Date.now());
      // Abriu: recarrega pra pegar a versão do dia.
      if (jaAbriu(Date.now())) { clearInterval(t); window.location.reload(); }
    }, 1000);
    return () => clearInterval(t);
  }, []);
  const f = quantoFalta(agora);
  const blocos: [number, string][] = [
    [f.dias, L('dias', 'days')], [f.horas, L('horas', 'hours')], [f.minutos, 'min'], [f.segundos, L('seg', 'sec')],
  ];
  // A hora é a de Brasília; quem está em outro fuso vê a dele também.
  const local = new Date(ABRE_EM_MS).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const emBrasilia = local === '10:10' || local === '10:10 AM';

  return (
    <main className="relative isolate flex min-h-dvh flex-col justify-end overflow-hidden bg-asfalto-27 text-papel">
      <img
        src="/historia-arte/cena-1.webp"
        alt=""
        fetchPriority="high"
        onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
        className="absolute inset-0 -z-10 w-full max-w-none object-cover"
        style={{ height: '100%', objectPosition: '35% 30%' }}
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-asfalto-27 via-asfalto-27/80 to-transparent" />
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5 px-5 pb-10 pt-[38vh]">
        <p className="font-impact text-[20px] uppercase text-rua">{L('Voltamos em', 'Back in')}</p>
        <h1 className="font-voz text-[clamp(52px,16vw,84px)] leading-[0.95]">{L('9 de Respeito', '9 of Respect')}</h1>
        <div className="grid grid-cols-4 gap-2" role="timer" aria-label={L('Falta para abrir', 'Time to open')}>
          {blocos.map(([n, rotulo]) => (
            <div key={rotulo} className="border-2 border-linha bg-concreto py-3 text-center">
              <div className="font-impact text-[clamp(32px,10vw,48px)] leading-none text-rua tabular-nums">{String(n).padStart(2, '0')}</div>
              <div className="mt-1 text-[14px] text-suave">{rotulo}</div>
            </div>
          ))}
        </div>
        <p className="font-impact text-[24px] uppercase leading-tight">
          {L('3 de janeiro, 10:10', 'January 3, 10:10 AM')}
          <span className="block text-[17px] text-suave">
            {L('Horário de Brasília', 'Brasília time')}{emBrasilia ? '' : L(` · ${local} aí`, ` · ${local} your time`)}
          </span>
        </p>
        {entrando ? <Entrar /> : (
          <button type="button" onClick={() => setEntrando(true)} className="min-h-[48px] self-start text-[16px] text-suave underline underline-offset-4 hover:text-papel">
            {L('Tenho acesso antecipado', 'I have early access')}
          </button>
        )}
      </div>
    </main>
  );
}

function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campo = 'min-h-[52px] w-full border-2 border-linha bg-concreto px-4 text-[17px] text-papel focus:border-rua focus:outline-none';

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    try {
      const r = await signInWithEmail(email, senha);
      if (!r.ok) { setErro(L('E-mail ou senha incorretos.', 'Wrong email or password.')); return; }
      const a = await conferirAcesso();
      if (a !== 'liberado') {
        setErro(a === 'so_na_abertura'
          ? L('Sua conta entra no dia 3. Até já!', 'Your account opens on January 3. See you!')
          : L('Não deu para conferir agora. Tente de novo.', 'Could not check right now. Try again.'));
        return;
      }
      await trazerPerfilDaConta();
      window.location.href = '/';
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-3">
      <input className={campo} type="email" autoComplete="email" required aria-label="E-mail" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={campo} type="password" autoComplete="current-password" required aria-label={L('Senha', 'Password')} placeholder={L('Senha', 'Password')} value={senha} onChange={(e) => setSenha(e.target.value)} />
      {erro ? <p role="alert" className="text-[16px] text-rua">{erro}</p> : null}
      <BotaoRua type="submit" disabled={ocupado}>{ocupado ? L('Entrando', 'Signing in') : L('Entrar', 'Sign in')}</BotaoRua>
    </form>
  );
}
