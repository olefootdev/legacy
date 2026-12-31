import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSupabase } from '@/supabase/client';
import { updateUserPassword } from '@/supabase/auth';
import { L } from '@/i18n/L';
import { BotaoRua, MarcaRua, TopoPagina } from '@/components/ui';

export function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setError(L('Sem conexão agora. Tente mais tarde.', 'No connection. Try again later.'));
      setReady(true);
      return;
    }
    // supabase-js v2 parses the recovery token from the URL hash and emits PASSWORD_RECOVERY.
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) {
        setHasSession(true);
      }
    });
    sb.auth.getSession().then(({ data }) => {
      if (data.session) setHasSession(true);
      setReady(true);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async (e: import('react').FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (password.length < 6) {
      setError(L('Use 6 letras ou mais.', 'Use 6 or more characters.'));
      return;
    }
    if (password !== confirm) {
      setError(L('As senhas não coincidem.', "Passwords don't match."));
      return;
    }
    setBusy(true);
    try {
      const r = await updateUserPassword(password);
      if (!r.ok) {
        setError(r.error ?? L('Falha ao atualizar a senha.', 'Could not update password.'));
        return;
      }
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 1800);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rua-grao relative flex min-h-svh flex-col overflow-hidden bg-asfalto-27">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-3.5 py-6">
        <MarcaRua tipo="wordmark" label="Olefoot" className="h-[22px] self-start bg-rua" />
        <TopoPagina titulo={L('Nova senha', 'New password')} arte="cabine" />
        <div>
          <div>
            {!ready ? (
              <p className="text-[17px] text-suave">{L('Abrindo…', 'Opening…')}</p>
            ) : done ? (
              <p className="bg-cal px-4 py-3.5 text-[17px] text-asfalto-27">
                ✓ {L('Senha trocada.', 'Password changed.')}
              </p>
            ) : !hasSession ? (
              <div className="flex flex-col gap-4">
                <p role="alert" className="border-l-[5px] border-baixa bg-concreto px-3.5 py-3 text-[16px] text-papel">
                  {L('Este link venceu. Peça outro.', 'This link expired. Ask for another.')}
                </p>
                <BotaoRua to="/login">{L('Pedir outro', 'Ask again')}</BotaoRua>
              </div>
            ) : (
              <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3.5" autoComplete="off">
                <label className="block">
                  <span className="mb-1.5 block text-[16px] text-suave">{L('Nova senha', 'New password')}</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e: import('react').ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="min-h-[54px] w-full border-2 border-linha bg-concreto px-3.5 py-3 text-[18px] text-papel focus:border-rua focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[16px] text-suave">{L('Confirmar senha', 'Confirm password')}</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e: import('react').ChangeEvent<HTMLInputElement>) => setConfirm(e.target.value)}
                    required
                    minLength={6}
                    className="min-h-[54px] w-full border-2 border-linha bg-concreto px-3.5 py-3 text-[18px] text-papel focus:border-rua focus:outline-none"
                  />
                </label>
                {error ? (
                  <p role="alert" className="border-l-[5px] border-baixa bg-concreto px-3.5 py-3 text-[16px] text-papel">
                    {error}
                  </p>
                ) : null}
                <BotaoRua type="submit" busy={busy} disabled={busy || !password || !confirm}>{L('Trocar', 'Change')}</BotaoRua>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
