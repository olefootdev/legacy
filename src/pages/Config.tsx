import { L, LOCALE, emIngles } from '@/i18n/L';

/** Palavras digitadas pra confirmar (só UI; nada é gravado). */
const PALAVRA_REMOVER = L('REMOVER', 'REMOVE');
const PALAVRA_CONTRATO = L('CONTRATO', 'CONTRACT');
import { SeletorDeIdioma } from '@/components/ui/SeletorDeIdioma';
import { Check, RotateCcw, User } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useGameDispatch, useGameStore, getGameState } from '@/game/store';
import { cn } from '@/lib/utils';
import { BotaoRua, Dobra, TopoPagina } from '@/components/ui';
import { tryHydrateGameState } from '@/game/persistence';
import type { GraphicQualityId, ReduceMotionPreference } from '@/game/types';
import {
  hasLocalPassword,
  setLocalPassword,
  changeLocalPassword,
  clearLocalPassword,
} from '@/settings/localAccountAuth';
import { playUiChime } from '@/settings/soundFeedback';
import { useTrainerAvatarUpload } from '@/hooks/useTrainerAvatarUpload';

export function Config() {
  const dispatch = useGameDispatch();
  const clubName = useGameStore((s) => s.club.name);
  const userSettings = useGameStore((s) => s.userSettings);
  const trainerAvatar = userSettings.trainerAvatarDataUrl;
  const { onFileChange: onTrainerAvatarFile, error: trainerAvatarErr, clearAvatar } =
    useTrainerAvatarUpload();
  const trainerPhotoInputRef = useRef<HTMLInputElement>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [clubDraft, setClubDraft] = useState(clubName);
  const [clubSaved, setClubSaved] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [hasPwd, setHasPwd] = useState(hasLocalPassword);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importId = useId();

  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [currentPw, setCurrentPw] = useState('');
  type SecurityMode = 'idle' | 'create' | 'change' | 'forgot';
  const [securityMode, setSecurityMode] = useState<SecurityMode>('idle');
  const [forgotConfirm, setForgotConfirm] = useState('');

  useEffect(() => {
    setClubDraft(clubName);
  }, [clubName]);

  useEffect(() => {
    setHasPwd(hasLocalPassword());
  }, [pwdMsg]);

  const resetSecurityFields = () => {
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setForgotConfirm('');
    setPwdMsg(null);
  };

  const saveClubName = useCallback(() => {
    dispatch({ type: 'SET_CLUB_NAME', name: clubDraft });
    setClubSaved(true);
    window.setTimeout(() => setClubSaved(false), 2000);
  }, [dispatch, clubDraft]);

  const toggleSound = (on: boolean) => {
    dispatch({ type: 'SET_USER_SETTINGS', partial: { soundEnabled: on } });
    if (on) playUiChime();
  };

  const setQuality = (graphicQuality: GraphicQualityId) => {
    dispatch({ type: 'SET_USER_SETTINGS', partial: { graphicQuality } });
  };

  const setReduceMotion = (reduceMotion: ReduceMotionPreference) => {
    dispatch({ type: 'SET_USER_SETTINGS', partial: { reduceMotion } });
  };

  const setBackgroundSim = (worldSimulateInBackground: boolean) => {
    dispatch({ type: 'SET_USER_SETTINGS', partial: { worldSimulateInBackground } });
  };

  const handleDefinePassword = async () => {
    setPwdMsg(null);
    if (newPw.length < 6) {
      setPwdMsg(L('Senha muito curta (mín. 6).', 'Password too short (min. 6).'));
      return;
    }
    if (newPw !== confirmPw) {
      setPwdMsg(L('As senhas não coincidem.', "Passwords don't match."));
      return;
    }
    const r = await setLocalPassword(newPw);
    setPwdMsg(r.ok ? L('✓ Senha criada.', '✓ Local password set.') : r.error ?? L('Erro.', 'Error.'));
    if (r.ok) {
      resetSecurityFields();
      setSecurityMode('idle');
    }
  };

  const handleChangePassword = async () => {
    setPwdMsg(null);
    if (!currentPw.trim()) {
      setPwdMsg(L('Digite a senha atual.', 'Enter your current password.'));
      return;
    }
    if (newPw.length < 6) {
      setPwdMsg(L('Nova senha muito curta (mín. 6).', 'New password too short (min. 6).'));
      return;
    }
    if (newPw !== confirmPw) {
      setPwdMsg(L('A nova senha e a confirmação não coincidem.', "New password and confirmation don't match."));
      return;
    }
    const r = await changeLocalPassword(currentPw, newPw);
    setPwdMsg(r.ok ? L('✓ Senha atualizada.', '✓ Password updated.') : r.error ?? L('Erro.', 'Error.'));
    if (r.ok) {
      resetSecurityFields();
      setSecurityMode('idle');
    }
  };

  const handleForgotReset = () => {
    setPwdMsg(null);
    if (forgotConfirm.trim().toUpperCase() !== PALAVRA_REMOVER) {
      setPwdMsg(L('Digite REMOVER para confirmar.', 'Type REMOVE to confirm.'));
      return;
    }
    clearLocalPassword();
    setHasPwd(false);
    setPwdMsg(L('✓ Senha removida.', '✓ Password removed.'));
    resetSecurityFields();
    setSecurityMode('idle');
  };

  const cancelPasswordChangeFlow = () => {
    setSecurityMode('idle');
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setPwdMsg(null);
  };

  const downloadBackup = () => {
    const data = getGameState();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `olefoot-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      alert(L('Arquivo grande demais (máx. 6 MB).', 'File too large (max. 6 MB).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const next = tryHydrateGameState(text);
      if (!next) {
        alert(L('Save inválido ou versão incompatível.', 'Invalid save or incompatible version.'));
        return;
      }
      if (!window.confirm(L('Trocar o progresso atual por este backup? Não dá pra desfazer.', "Replace current progress with this backup? This can't be undone."))) return;
      dispatch({ type: 'IMPORT_GAME_STATE', state: next });
      setClubDraft(next.club.name);
      alert(L('Save restaurado. A página vai recarregar.', 'Save restored. The page will reload.'));
      window.location.reload();
    };
    reader.readAsText(file);
  };

  const seletor = 'min-h-[48px] w-full border-2 border-linha bg-asfalto-27 px-3 text-[17px] text-papel';

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 px-3.5 pb-8">
      <TopoPagina titulo={L('Ajustes', 'Settings')} arte="painel" foco="50% 50%" voltar="/manager" className="min-h-[170px]" />

      <section className="flex flex-col bg-concreto px-4" aria-label={L('Geral', 'General')}>
        <div className="flex min-h-[64px] items-center justify-between gap-3 border-b-2 border-linha">
          <span className="font-impact text-[21px] uppercase text-papel">{L('Idioma', 'Language')}</span>
          <SeletorDeIdioma className="[&>button]:min-h-[48px] [&>button]:min-w-[56px] [&>button]:text-[16px]" />
        </div>
        <Chave titulo={L('Sons', 'Sounds')} ligado={userSettings.soundEnabled} onClick={() => toggleSound(!userSettings.soundEnabled)} />
      </section>

      <section className="flex flex-col gap-3 bg-concreto p-4" aria-label={L('Clube', 'Club')}>
        <label className="flex flex-col gap-2">
          <span className="font-impact text-[21px] uppercase leading-none text-papel">{L('Nome do clube', 'Club name')}</span>
          <input
            value={clubDraft}
            onChange={(e) => setClubDraft(e.target.value)}
            maxLength={48}
            className="min-h-[52px] w-full border-2 border-linha bg-asfalto-27 px-3 text-[18px] text-papel focus:border-rua focus:outline-none"
          />
        </label>
        <BotaoRua onClick={saveClubName}>{clubSaved ? L('Salvo', 'Saved') : L('Salvar', 'Save')}</BotaoRua>
        <div className="flex min-w-0 items-center gap-3 pt-1">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-linha bg-asfalto-27">
            {trainerAvatar ? <img src={trainerAvatar} alt="" className="h-full w-full object-cover" /> : <User className="h-7 w-7 text-mudo" />}
          </div>
          <button type="button" onClick={() => trainerPhotoInputRef.current?.click()} className="min-h-[48px] border-2 border-papel px-4 font-impact text-[18px] uppercase text-papel hover:bg-papel hover:text-asfalto-27">{L('Trocar foto', 'Change photo')}</button>
          {trainerAvatar ? <button type="button" onClick={clearAvatar} className="min-h-[48px] px-2 font-impact text-[17px] uppercase text-mudo hover:text-baixa">{L('Remover', 'Remove')}</button> : null}
          <input ref={trainerPhotoInputRef} type="file" accept="image/*" className="hidden" onChange={onTrainerAvatarFile} />
        </div>
        {trainerAvatarErr ? <p className="text-[15px] text-baixa" role="alert">{trainerAvatarErr}</p> : null}
      </section>

      <div className="flex flex-col">
      <VerificationSection />

      <Dobra titulo={L('Imagem e tempo', 'Display and time')}>
        <label className="flex flex-col gap-1.5 text-[16px] text-papel">{L('Qualidade gráfica', 'Graphics quality')}
          <select value={userSettings.graphicQuality} onChange={(e) => setQuality(e.target.value as GraphicQualityId)} className={seletor}>
            <option value="high">{L('Alta', 'High')}</option>
            <option value="medium">{L('Média', 'Medium')}</option>
            <option value="low">{L('Baixa', 'Low')}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[16px] text-papel">{L('Animações', 'Animations')}
          <select value={userSettings.reduceMotion} onChange={(e) => setReduceMotion(e.target.value as ReduceMotionPreference)} className={seletor}>
            <option value="system">{L('Sistema', 'System')}</option>
            <option value="reduce">{L('Reduzir', 'Reduce')}</option>
            <option value="noReduce">{L('Normais', 'Normal')}</option>
          </select>
        </label>
        <Chave titulo={L('Rodar em segundo plano', 'Run in background')} linha={L('Treinos avançam com a aba escondida.', 'Training advances with the tab hidden.')} ligado={userSettings.worldSimulateInBackground} onClick={() => setBackgroundSim(!userSettings.worldSimulateInBackground)} />
      </Dobra>

      <Dobra titulo={L('Senha do aparelho', 'Device password')} valor={hasPwd ? L('Ativa', 'On') : undefined}>
            <div className="flex flex-col gap-4">
              {/* Sem senha → form criar */}
              {!hasPwd ? (
                <div className="max-w-md space-y-2">
                  <label className="text-[15px] text-suave">{L('Crie uma senha', 'Create a password')}</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder={L('Nova senha (mín. 6)', 'New password (min. 6)')}
                    className="w-full bg-black/50 border border-linha  min-h-[48px] px-3 py-2 text-[17px]"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder={L('Confirmar senha', 'Confirm password')}
                    className="w-full bg-black/50 border border-linha  min-h-[48px] px-3 py-2 text-[17px]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDefinePassword()}
                    className="bg-rua min-h-[48px] px-4 font-impact text-[18px] uppercase text-asfalto-27 hover:bg-papel"
                  >
                    {L('Salvar senha', 'Save password')}
                  </button>
                </div>
              ) : securityMode === 'idle' ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetSecurityFields();
                      setSecurityMode('change');
                    }}
                    className="bg-rua min-h-[48px] px-4 font-impact text-[18px] uppercase text-asfalto-27 hover:bg-papel"
                  >
                    {L('Trocar senha', 'Change password')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetSecurityFields();
                      setSecurityMode('forgot');
                    }}
                    className="border border-[var(--color-danger)]/35 bg-[var(--color-danger)]/5 min-h-[48px] px-4 font-impact text-[18px] uppercase text-baixa hover:bg-[var(--color-danger)]/10"
                  >
                    {L('Esqueci a senha', 'Forgot password')}
                  </button>
                </div>
              ) : securityMode === 'change' ? (
                <div className="max-w-md space-y-2">
                  <label className="text-[15px] text-suave">{L('Trocar senha', 'Change password')}</label>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder={L('Senha atual', 'Current password')}
                    className="w-full bg-black/50 border border-linha  min-h-[48px] px-3 py-2 text-[17px]"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder={L('Nova senha (mín. 6)', 'New password (min. 6)')}
                    className="w-full bg-black/50 border border-linha  min-h-[48px] px-3 py-2 text-[17px]"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder={L('Confirmar nova senha', 'Confirm new password')}
                    className="w-full bg-black/50 border border-linha  min-h-[48px] px-3 py-2 text-[17px]"
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleChangePassword()}
                      className="bg-rua min-h-[48px] px-4 font-impact text-[18px] uppercase text-asfalto-27 hover:bg-papel"
                    >
                      {L('Atualizar senha', 'Update password')}
                    </button>
                    <button
                      type="button"
                      onClick={cancelPasswordChangeFlow}
                      className="bg-concreto min-h-[48px] px-4 font-impact text-[18px] uppercase text-papel hover:bg-linha"
                    >
                      {L('Voltar', 'Back')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-w-md space-y-3  border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/[0.06] p-4">
                  <div>
                    <p className="font-impact text-[17px] uppercase leading-[1.1] text-baixa">
                      {L('Esqueci a senha', 'Forgot password')}
                    </p>
                    <p className="mt-1 text-[15px] leading-snug text-baixa/70">
                      {emIngles() ? <>It only works on this device. To erase it and set a new one, type <strong className="text-papel">{PALAVRA_REMOVER}</strong>.</> : <>Vale só neste aparelho. Para apagar e criar outra, digite <strong className="text-papel">REMOVER</strong>.</>}
                    </p>
                  </div>
                  <input
                    value={forgotConfirm}
                    onChange={(e) => setForgotConfirm(e.target.value.toUpperCase())}
                    placeholder={L('Digite: REMOVER', 'Type: REMOVE')}
                    className="w-full  border border-[var(--color-danger)]/30 bg-black/40 min-h-[48px] px-3 py-2 text-[17px]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleForgotReset}
                      disabled={forgotConfirm.trim().toUpperCase() !== PALAVRA_REMOVER}
                      className="bg-[var(--color-danger)] min-h-[48px] px-4 font-impact text-[18px] uppercase text-papel hover:bg-[var(--color-danger)] disabled:opacity-40"
                    >
                      {L('Remover senha', 'Remove password')}
                    </button>
                    <button
                      type="button"
                      onClick={cancelPasswordChangeFlow}
                      className="bg-concreto min-h-[48px] px-4 font-impact text-[18px] uppercase text-papel hover:bg-linha"
                    >
                      {L('Voltar', 'Back')}
                    </button>
                  </div>
                </div>
              )}

              {pwdMsg ? (
                <p className="flex items-center gap-1 text-[15px] text-papel">
                  {pwdMsg.startsWith('✓') ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-rua" strokeWidth={2.4} />
                  ) : null}
                  {pwdMsg.replace(/^✓\s*/, '')}
                </p>
              ) : null}
            </div>
      </Dobra>

      <Dobra titulo={L('Backup', 'Backup')}>
        <BotaoRua variante="contorno" onClick={downloadBackup}>{L('Baixar save', 'Download save')}</BotaoRua>
              <input
                ref={fileInputRef}
                id={importId}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={onImportFile}
              />
        <BotaoRua variante="contorno" onClick={() => fileInputRef.current?.click()}>{L('Restaurar save', 'Restore save')}</BotaoRua>
        <p className="text-[15px] text-suave">{L('Restaurar troca o progresso atual.', 'Restoring replaces current progress.')}</p>
      </Dobra>

      <Dobra titulo={L('Recomeçar', 'Start over')}>
        {!showResetConfirm ? (
          <button type="button" onClick={() => setShowResetConfirm(true)} className="min-h-[52px] border-2 border-baixa px-4 font-impact text-[20px] uppercase text-baixa">{L('Apagar progresso', 'Erase progress')}</button>
        ) : (
              <div className="flex flex-col gap-3">
                <span className="font-impact text-[20px] uppercase text-baixa">{L('Tem certeza? Não volta.', "Are you sure? It can't be undone.")}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({ type: 'RESET' });
                      setShowResetConfirm(false);
                      setClubDraft(getGameState().club.name);
                    }}
                    className="bg-baixa min-h-[48px] px-5 font-impact text-[18px] uppercase text-papel"
                  >
                    {L('Confirmar', 'Confirm')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(false)}
                    className="bg-concreto hover:bg-linha min-h-[48px] px-5 font-impact text-[18px] uppercase text-papel flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {L('Cancelar', 'Cancel')}
                  </button>
                </div>
              </div>
        )}
      </Dobra>
      </div>
      <p className="text-center text-[14px] text-mudo">Olefoot v0.11</p>
    </div>
  );
}

/** Liga/desliga: a linha inteira é o botão. */
function Chave({ titulo, linha, ligado, onClick }: { titulo: string; linha?: string; ligado: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={titulo} onClick={onClick} className="flex min-h-[64px] w-full items-center justify-between gap-4 text-left">
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-impact text-[21px] uppercase leading-tight text-papel">{titulo}</span>
        {linha ? <span className="text-[14px] text-suave">{linha}</span> : null}
      </span>
      <span aria-hidden className={cn('relative h-8 w-14 shrink-0', ligado ? 'bg-rua' : 'bg-fio')}>
        <span className={cn('absolute top-1 h-6 w-6', ligado ? 'right-1 bg-asfalto-27' : 'left-1 bg-papel')} />
      </span>
    </button>
  );
}

/* ───────────────────────── Verification ──────────────────────── */

function VerificationSection() {
  const [state, setState] = useState<import('@/supabase/verification').VerificationStateRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await (await import('@/supabase/verification')).getMyVerification();
      if (!cancelled) {
        setState(s);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const refresh = async () => {
    const s = await (await import('@/supabase/verification')).getMyVerification();
    setState(s);
  };

  const status = state?.verification_status ?? 'not_submitted';

  return (
      <Dobra aberta={window.location.search.includes('verificar')} titulo={L('Verificar conta', 'Verify account')} valor={loading ? undefined : status === 'approved' ? L('Feita', 'Done') : status === 'pending' ? L('Em análise', 'In review') : status === 'rejected' ? L('Recusada', 'Rejected') : undefined}>
        {!loading ? (
          <div>
            {status === 'approved' ? (
              <div>
                <p className="text-[15px] text-papel">
                  {L('Aprovado em', 'Approved on')}{' '}
                  {state?.verification_reviewed_at
                    ? new Date(state.verification_reviewed_at).toLocaleString(LOCALE)
                    : '—'}
                  .
                </p>
                {state?.verification_data?.address ? (
                  <p className="mt-2 text-[15px] leading-snug text-suave">
                    {L('Endereço registrado:', 'Registered address:')}{' '}
                    {state.verification_data.address.street}, {state.verification_data.address.number} ·{' '}
                    {state.verification_data.address.city}
                    {state.verification_data.address.state ? ` — ${state.verification_data.address.state}` : ''}
                  </p>
                ) : null}
              </div>
            ) : (
              <VerificationForm
                initial={state?.verification_data ?? null}
                rejectedReason={status === 'rejected' ? state?.verification_rejection_reason ?? null : null}
                onSubmitted={refresh}
              />
            )}
          </div>
        ) : null}
      </Dobra>
  );
}

type AddrDraft = import('@/supabase/verification').VerificationAddress;

function VerificationForm({
  initial,
  rejectedReason,
  onSubmitted,
}: {
  initial: import('@/supabase/verification').VerificationData | null;
  rejectedReason: string | null;
  onSubmitted: () => void;
}) {
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? '');
  const [addr, setAddr] = useState<AddrDraft>(() => initial?.address ?? {
    international: false,
    zip: '',
    street: '',
    number: '',
    complement: '',
    city: '',
    state: '',
    country: 'BR',
  });
  const [contractText, setContractText] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [cepLookupErr, setCepLookupErr] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  const lookupZip = async () => {
    if (addr.international) return;
    setCepLookupErr(null);
    setCepLoading(true);
    try {
      const m = await import('@/supabase/verification');
      const r = await m.lookupCepBR(addr.zip);
      if (!r) return;
      if (r.error) {
        setCepLookupErr(r.error);
        return;
      }
      setAddr((a) => ({
        ...a,
        street: r.street ?? a.street,
        city: r.city ?? a.city,
        state: r.state ?? a.state,
      }));
    } finally {
      setCepLoading(false);
    }
  };

  const toggleInternational = (on: boolean) => {
    setAddr((a) => ({
      ...a,
      international: on,
      zip: on ? '000000000-00' : '',
      country: on ? '' : 'BR',
    }));
    setCepLookupErr(null);
  };

  const contractValid = contractText.trim().toUpperCase() === PALAVRA_CONTRATO;
  const baseValid =
    birthDate.length === 10 &&
    addr.street.trim().length > 0 &&
    addr.number.trim().length > 0 &&
    addr.city.trim().length > 0 &&
    (addr.international ? addr.country.trim().length > 0 : addr.state.trim().length === 2) &&
    (addr.international || addr.zip.replace(/\D/g, '').length === 8 || addr.zip === '000000000-00');

  const canSubmit = baseValid && contractValid && acceptTerms && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitErr(null);
    setSubmitting(true);
    try {
      const m = await import('@/supabase/verification');
      const r = await m.submitVerification({
        birthDate,
        address: addr,
        contractAcceptedAt: new Date().toISOString(),
      });
      if (!r.ok) {
        setSubmitErr(r.error ?? L('Falha ao enviar verificação.', 'Failed to submit verification.'));
        return;
      }
      onSubmitted();
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full  border border-linha bg-black/40 min-h-[48px] px-3 py-2 text-[17px] text-papel focus:border-rua focus:outline-none';

  return (
    <div className="space-y-4">
      <div>
        <p className="font-impact text-[17px] uppercase leading-[1.1] text-papel">
          {rejectedReason ? L('Reenviar verificação', 'Resubmit verification') : L('Preencha seus dados', 'Fill in your details')}
        </p>
        <p className="mt-1 text-[15px] text-suave">
          {emIngles() ? <>Unlocks withdrawals of your sales.</> : <>Libera o saque das suas vendas.</>}
        </p>
        {rejectedReason ? (
          <div className="mt-2  border border-[var(--color-danger)]/35 bg-[var(--color-danger)]/[0.08] px-3 py-2 text-[15px] text-baixa">
            <strong className="uppercase text-baixa">{L('Rejeitado:', 'Rejected:')}</strong> {rejectedReason}
          </div>
        ) : null}
      </div>

      <label className="block">
        <span className="mb-1 block text-[15px] text-suave">{L('Data de nascimento', 'Date of birth')}</span>
        <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputCls} required />
      </label>

      <div className="flex items-center gap-2">
        <input
          id="addr-international"
          type="checkbox"
          checked={addr.international}
          onChange={(e) => toggleInternational(e.target.checked)}
          className="h-6 w-6 shrink-0 accent-rua"
        />
        <label htmlFor="addr-international" className="text-[16px] text-papel">
          {L('Endereço internacional', 'International address')}
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[15px] text-suave">
            {addr.international ? L('Código postal', 'Postal code') : L('CEP', 'ZIP (CEP)')}
          </span>
          <div className="flex gap-2">
            <input
              value={addr.zip}
              onChange={(e) => setAddr((a) => ({ ...a, zip: e.target.value }))}
              className={inputCls}
              placeholder={addr.international ? '—' : '00000-000'}
              disabled={addr.international}
            />
            {!addr.international ? (
              <button
                type="button"
                onClick={lookupZip}
                disabled={cepLoading}
                className="shrink-0  border border-rua bg-concreto px-3 font-impact text-[17px] uppercase text-rua hover:bg-concreto disabled:opacity-40"
              >
                {cepLoading ? '…' : L('Buscar', 'Search')}
              </button>
            ) : null}
          </div>
          {cepLookupErr ? <p className="mt-1 text-[15px] text-baixa">{cepLookupErr}</p> : null}
        </label>

        <label className="block">
          <span className="mb-1 block text-[15px] text-suave">{L('País', 'Country')}</span>
          <input
            value={addr.country}
            onChange={(e) => setAddr((a) => ({ ...a, country: e.target.value.toUpperCase().slice(0, 3) }))}
            className={inputCls}
            placeholder={addr.international ? 'US, PT, ES…' : 'BR'}
            disabled={!addr.international}
            maxLength={3}
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[15px] text-suave">{L('Rua', 'Street')}</span>
          <input value={addr.street} onChange={(e) => setAddr((a) => ({ ...a, street: e.target.value }))} className={inputCls} />
        </label>

        <label className="block">
          <span className="mb-1 block text-[15px] text-suave">{L('Número', 'Number')}</span>
          <input value={addr.number} onChange={(e) => setAddr((a) => ({ ...a, number: e.target.value }))} className={inputCls} />
        </label>

        <label className="block">
          <span className="mb-1 block text-[15px] text-suave">{L('Complemento', 'Address line 2')}</span>
          <input value={addr.complement ?? ''} onChange={(e) => setAddr((a) => ({ ...a, complement: e.target.value }))} className={inputCls} />
        </label>

        <label className="block">
          <span className="mb-1 block text-[15px] text-suave">{L('Cidade', 'City')}</span>
          <input value={addr.city} onChange={(e) => setAddr((a) => ({ ...a, city: e.target.value }))} className={inputCls} />
        </label>

        <label className="block">
          <span className="mb-1 block text-[15px] text-suave">
            {addr.international ? L('Região / estado', 'Region / state') : L('UF', 'State')}
          </span>
          <input
            value={addr.state}
            onChange={(e) => setAddr((a) => ({ ...a, state: e.target.value.toUpperCase().slice(0, addr.international ? 20 : 2) }))}
            className={inputCls}
            maxLength={addr.international ? 20 : 2}
          />
        </label>
      </div>

      <div className="border border-linha bg-black/30 p-3">
        <p className="font-impact text-[17px] uppercase text-papel">{L('Contrato de venda', 'Sales contract')}</p>
        <p className="mt-1 text-[15px] leading-snug text-suave">
          {emIngles() ? <>By signing, you confirm the details above are true and agree to the payment split clause
          in the Olefoot terms. To accept, type the word <strong className="text-rua">{PALAVRA_CONTRATO}</strong> below.</> : <>Ao assinar, você confirma que os dados acima são verdadeiros e concorda com a cláusula de splits de pagamento
          descrita nos termos da Olefoot. Para aceitar, digite a palavra <strong className="text-rua">CONTRATO</strong> abaixo.</>}
        </p>
        <input
          value={contractText}
          onChange={(e) => setContractText(e.target.value.toUpperCase())}
          className={`${inputCls} mt-2`}
          placeholder={L('Digite: CONTRATO', 'Type: CONTRACT')}
        />
        <label className={`mt-3 flex items-center gap-2 text-[15px] ${contractValid ? 'text-papel' : 'text-mudo cursor-not-allowed'}`}>
          <input
            type="checkbox"
            checked={acceptTerms}
            disabled={!contractValid}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="h-6 w-6 shrink-0 accent-rua"
          />
          <span>{L('Aceito os termos de venda da Olefoot.', 'I accept the Olefoot sales terms.')}</span>
        </label>
      </div>

      {submitErr ? (
        <p className="border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3 py-2 text-[15px] text-baixa">{submitErr}</p>
      ) : null}

      <div className="flex gap-2">
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => void submit()}
          className="flex-1  bg-rua min-h-[48px] px-4 font-impact text-[18px] uppercase text-asfalto-27 hover:bg-papel disabled:opacity-40"
        >
          {submitting ? L('Enviando…', 'Sending…') : L('Enviar', 'Send')}
        </button>
      </div>
    </div>
  );
}
