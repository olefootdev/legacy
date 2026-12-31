import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Sparkles, Trophy, Briefcase, Mic, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BarraAcao } from '@/components/ui/BarraAcao';
import { Dobra, MarcaRua, TopoPagina, type ArteDaPagina } from '@/components/ui';
import { COUNTRY_DIAL_OPTIONS, type CountryDialOption } from '@/lib/countryDialCodes';
import type { FormationSchemeId } from '@/match-engine/types';
import { useGameDispatch, useGameStore } from '@/game/store';
import { FORMATION_TACTICAL_DEFAULTS } from '@/tactics/formationDefaults';
import {
  clearPendingReferrerCode,
  readPendingReferrerCode,
  normalizeReferralCode,
} from '@/wallet/referralCode';
import { syncProfileManagerFirstName } from '@/supabase/profileDisplayName';
import { LEAGUE_BUCKETS, SELECAO_BRASIL } from '@/settings/worldClubs';
import type { FavoriteRealTeamRef } from '@/game/types';
import { signUpWithEmail, checkEmailExists } from '@/supabase/auth';
import { fetchMyReferralCode } from '@/supabase/referrals';
import { checkClubShortAvailable, computeUsername } from '@/supabase/managerUsername';
import { destinoAposEntrar } from '@/supabase/expansaoConvite';
import { FaixaConvitePendente } from '@/components/FaixaConvitePendente';
import { L } from '@/i18n/L';

type UserProfile =
  | 'apaixonado'
  | 'novo_talento'
  | 'atleta_atuacao'
  | 'profissional'
  | 'midia'
  | 'ex_jogador';

const FORMATION_OPTIONS: FormationSchemeId[] = [
  '4-3-3',
  '4-4-2',
  '4-2-3-1',
  '3-5-2',
  '4-5-1',
  '5-3-2',
  '3-4-3',
];

const BRAZIL_STATES_DDD = [
  {
    state: 'AC',
    name: 'Acre',
    cities: [
      { name: 'Rio Branco e região', ddd: '68' },
    ]
  },
  {
    state: 'AL',
    name: 'Alagoas',
    cities: [
      { name: 'Maceió e região', ddd: '82' },
    ]
  },
  {
    state: 'AP',
    name: 'Amapá',
    cities: [
      { name: 'Macapá e região', ddd: '96' },
    ]
  },
  {
    state: 'AM',
    name: 'Amazonas',
    cities: [
      { name: 'Manaus', ddd: '92' },
      { name: 'Interior', ddd: '97' },
    ]
  },
  {
    state: 'BA',
    name: 'Bahia',
    cities: [
      { name: 'Salvador', ddd: '71' },
      { name: 'Feira de Santana', ddd: '75' },
      { name: 'Vitória da Conquista', ddd: '77' },
      { name: 'Ilhéus e Itabuna', ddd: '73' },
      { name: 'Juazeiro', ddd: '74' },
    ]
  },
  {
    state: 'CE',
    name: 'Ceará',
    cities: [
      { name: 'Fortaleza', ddd: '85' },
      { name: 'Juazeiro do Norte e Crato', ddd: '88' },
    ]
  },
  {
    state: 'DF',
    name: 'Distrito Federal',
    cities: [
      { name: 'Brasília', ddd: '61' },
    ]
  },
  {
    state: 'ES',
    name: 'Espírito Santo',
    cities: [
      { name: 'Vitória', ddd: '27' },
      { name: 'Cachoeiro de Itapemirim', ddd: '28' },
    ]
  },
  {
    state: 'GO',
    name: 'Goiás',
    cities: [
      { name: 'Goiânia', ddd: '62' },
      { name: 'Rio Verde', ddd: '64' },
    ]
  },
  {
    state: 'MA',
    name: 'Maranhão',
    cities: [
      { name: 'São Luís', ddd: '98' },
      { name: 'Imperatriz', ddd: '99' },
    ]
  },
  {
    state: 'MT',
    name: 'Mato Grosso',
    cities: [
      { name: 'Cuiabá', ddd: '65' },
      { name: 'Rondonópolis e Sinop', ddd: '66' },
    ]
  },
  {
    state: 'MS',
    name: 'Mato Grosso do Sul',
    cities: [
      { name: 'Campo Grande e região', ddd: '67' },
    ]
  },
  {
    state: 'MG',
    name: 'Minas Gerais',
    cities: [
      { name: 'Belo Horizonte', ddd: '31' },
      { name: 'Juiz de Fora', ddd: '32' },
      { name: 'Governador Valadares', ddd: '33' },
      { name: 'Uberlândia', ddd: '34' },
      { name: 'Poços de Caldas e Varginha', ddd: '35' },
      { name: 'Divinópolis e Pará de Minas', ddd: '37' },
      { name: 'Montes Claros', ddd: '38' },
    ]
  },
  {
    state: 'PA',
    name: 'Pará',
    cities: [
      { name: 'Belém', ddd: '91' },
      { name: 'Santarém', ddd: '93' },
      { name: 'Marabá', ddd: '94' },
    ]
  },
  {
    state: 'PB',
    name: 'Paraíba',
    cities: [
      { name: 'João Pessoa e região', ddd: '83' },
    ]
  },
  {
    state: 'PR',
    name: 'Paraná',
    cities: [
      { name: 'Curitiba', ddd: '41' },
      { name: 'Ponta Grossa', ddd: '42' },
      { name: 'Londrina', ddd: '43' },
      { name: 'Maringá', ddd: '44' },
      { name: 'Foz do Iguaçu', ddd: '45' },
      { name: 'Francisco Beltrão e Pato Branco', ddd: '46' },
    ]
  },
  {
    state: 'PE',
    name: 'Pernambuco',
    cities: [
      { name: 'Recife', ddd: '81' },
      { name: 'Caruaru e Petrolina', ddd: '87' },
    ]
  },
  {
    state: 'PI',
    name: 'Piauí',
    cities: [
      { name: 'Teresina', ddd: '86' },
      { name: 'Parnaíba e Picos', ddd: '89' },
    ]
  },
  {
    state: 'RJ',
    name: 'Rio de Janeiro',
    cities: [
      { name: 'Rio de Janeiro', ddd: '21' },
      { name: 'Campos dos Goytacazes', ddd: '22' },
      { name: 'Volta Redonda e Petrópolis', ddd: '24' },
    ]
  },
  {
    state: 'RN',
    name: 'Rio Grande do Norte',
    cities: [
      { name: 'Natal e região', ddd: '84' },
    ]
  },
  {
    state: 'RS',
    name: 'Rio Grande do Sul',
    cities: [
      { name: 'Porto Alegre', ddd: '51' },
      { name: 'Pelotas e Rio Grande', ddd: '53' },
      { name: 'Caxias do Sul', ddd: '54' },
      { name: 'Santa Maria', ddd: '55' },
    ]
  },
  {
    state: 'RO',
    name: 'Rondônia',
    cities: [
      { name: 'Porto Velho e região', ddd: '69' },
    ]
  },
  {
    state: 'RR',
    name: 'Roraima',
    cities: [
      { name: 'Boa Vista e região', ddd: '95' },
    ]
  },
  {
    state: 'SC',
    name: 'Santa Catarina',
    cities: [
      { name: 'Joinville e Blumenau', ddd: '47' },
      { name: 'Florianópolis', ddd: '48' },
      { name: 'Chapecó e Criciúma', ddd: '49' },
    ]
  },
  {
    state: 'SP',
    name: 'São Paulo',
    cities: [
      { name: 'São Paulo', ddd: '11' },
      { name: 'São José dos Campos', ddd: '12' },
      { name: 'Santos', ddd: '13' },
      { name: 'Bauru', ddd: '14' },
      { name: 'Sorocaba', ddd: '15' },
      { name: 'Ribeirão Preto', ddd: '16' },
      { name: 'São José do Rio Preto', ddd: '17' },
      { name: 'Presidente Prudente', ddd: '18' },
      { name: 'Campinas', ddd: '19' },
    ]
  },
  {
    state: 'SE',
    name: 'Sergipe',
    cities: [
      { name: 'Aracaju e região', ddd: '79' },
    ]
  },
  {
    state: 'TO',
    name: 'Tocantins',
    cities: [
      { name: 'Palmas e região', ddd: '63' },
    ]
  },
];

/** `supabase/auth.ts` é compartilhado com o REVELA e fica em PT; o texto de tela sai aqui. */
const ERRO_AUTH_EN: Record<string, string> = {
  'Supabase não configurado.': 'Supabase not configured.',
  'Conta criada, confirme seu e-mail e entre.': 'Account created — confirm your email and sign in.',
};
function traduzErroAuth(msg: string | undefined): string | undefined {
  if (msg === 'Conta criada, confirma teu e-mail e tenta login.') return L('Conta criada. Confirme seu e-mail e entre.', ERRO_AUTH_EN[msg]!);
  return msg ? L(msg, ERRO_AUTH_EN[msg] ?? msg) : msg;
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

/** DDD só é obrigatório no Brasil; fora (Gana, Nigéria…) o número já vem completo. */
function buildPhoneE164(dialDigits: string, ddd: string, local: string, dddObrigatorio: boolean): string {
  const a = digitsOnly(ddd);
  const n = digitsOnly(local);
  if (!dialDigits || !n || (dddObrigatorio && !a)) return '';
  // Zero de tronco (Gana "024…", Nigéria "080…") não entra no formato internacional.
  return `+${dialDigits}${`${a}${n}`.replace(/^0+/, '')}`;
}

function simpleEmailOk(email: string): boolean {
  const t = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
}

const inputClass =
  'w-full min-h-[54px] border-2 border-linha bg-concreto px-3.5 py-2.5 text-[18px] text-papel placeholder:text-fio focus:border-rua focus:outline-none';

/** Rótulo de campo DS 2027 (A PROVA: Geist Mono, mudo). */
const labelClass = 'mb-1.5 block text-[16px] text-suave';
/** Aviso inline de limite/caractere — mono, cor de atenção. */
const warnClass = 'text-[15px] text-rua';
const hintClass = 'text-[15px] text-mudo';
/** Opção selecionável (perfil, clube): card chapado; selecionado = borda volt. */
const opcao = (selected: boolean) =>
  cn(
    'border-2 bg-concreto transition-colors',
    selected ? 'border-rua' : 'border-linha hover:border-fio',
  );

const TELAS: { titulo: string; arte: ArteDaPagina; foco?: string }[] = [
  { titulo: L('Seu nome', 'Your name'), arte: 'manager', foco: '78% 50%' },
  { titulo: L('Seu acesso', 'Your login'), arte: 'cabine' },
  { titulo: L('Telefone', 'Phone'), arte: 'amigo' },
  { titulo: L('Seu clube', 'Your club'), arte: 'uniforme' },
  { titulo: L('Seu perfil', 'Your profile'), arte: 'craque', foco: '50% 20%' },
  { titulo: L('Seu time', 'Your team'), arte: 'ligas', foco: '75% 50%' },
];

export function Cadastro() {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const lineup = useGameStore((s) => s.lineup);

  /** Seis telas curtas: nome, acesso, telefone, clube, perfil e time do coração. */
  const [tela, setTela] = useState(1);
  useEffect(() => { window.scrollTo(0, 0); }, [tela]);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dialOption, setDialOption] = useState<CountryDialOption>(COUNTRY_DIAL_OPTIONS[0]);
  const [customDialDigits, setCustomDialDigits] = useState('');
  const [brazilState, setBrazilState] = useState<string>('');
  const [brazilCity, setBrazilCity] = useState<string>('');
  const [ddd, setDdd] = useState('');
  const [localPhone, setLocalPhone] = useState('');
  const [referrerCode, setReferrerCode] = useState('');

  const [clubName, setClubName] = useState('');
  const [initials, setInitials] = useState('');
  /** Avisos inline pro usuário quando ele excede limite ou usa caractere inválido. */
  const [clubNameWarn, setClubNameWarn] = useState<string | null>(null);
  const [initialsWarn, setInitialsWarn] = useState<string | null>(null);
  const [formationScheme, setFormationScheme] = useState<FormationSchemeId>('4-3-3');

  const [favoriteTeam, setFavoriteTeam] = useState<FavoriteRealTeamRef | null>(null);
  const [leagueBucketId, setLeagueBucketId] = useState<string>('brasil');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [finishBusy, setFinishBusy] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);
  const [emailChecking, setEmailChecking] = useState(false);
  const [initialsTaken, setInitialsTaken] = useState(false);
  const [initialsChecking, setInitialsChecking] = useState(false);

  const { inviteCode: inviteCodeFromPath } = useParams<{ inviteCode?: string }>();
  const [referrerFromInvite, setReferrerFromInvite] = useState(false);
  useEffect(() => {
    // Prioridade: código no path (/cadastro/:inviteCode) > sessionStorage (legacy).
    const fromPath = inviteCodeFromPath ? normalizeReferralCode(inviteCodeFromPath) : null;
    const p = fromPath ?? readPendingReferrerCode();
    if (p) {
      setReferrerCode(p);
      setReferrerFromInvite(true);
    }
  }, [inviteCodeFromPath]);

  useEffect(() => {
    setEmailTaken(false);
    if (!simpleEmailOk(email)) return;
    setEmailChecking(true);
    const t = setTimeout(async () => {
      const taken = await checkEmailExists(email);
      setEmailTaken(taken);
      setEmailChecking(false);
    }, 450);
    return () => {
      clearTimeout(t);
      setEmailChecking(false);
    };
  }, [email]);

  useEffect(() => {
    setInitialsTaken(false);
    const clean = initials.trim();
    if (clean.length < 2) return;
    setInitialsChecking(true);
    const t = setTimeout(async () => {
      const available = await checkClubShortAvailable(clean);
      setInitialsTaken(!available);
      setInitialsChecking(false);
    }, 400);
    return () => {
      clearTimeout(t);
      setInitialsChecking(false);
    };
  }, [initials]);

  const previewUsername = useMemo(
    () => computeUsername(firstName, initials),
    [firstName, initials],
  );

  const dialDigits = useMemo(() => {
    if (dialOption.iso2 === 'OTHER') return digitsOnly(customDialDigits);
    return digitsOnly(dialOption.dial);
  }, [dialOption, customDialDigits]);

  const phoneE164 = useMemo(() => buildPhoneE164(dialDigits, ddd, localPhone, dialOption.iso2 === 'BR'), [dialDigits, ddd, localPhone, dialOption.iso2]);

  const step1Valid =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    simpleEmailOk(email) &&
    !emailTaken &&
    !emailChecking &&
    password.length >= 6 &&
    phoneE164.length >= 8;

  const step2Valid = clubName.trim().length > 0 && initials.trim().length > 0 && !initialsTaken && !initialsChecking;
  const step3Valid = !!favoriteTeam && !!userProfile;

  const telaValida =
    tela === 1 ? firstName.trim().length > 0 && lastName.trim().length > 0
      : tela === 2 ? simpleEmailOk(email) && !emailTaken && !emailChecking && password.length >= 6
        : tela === 3 ? step1Valid
          : tela === 4 ? step2Valid
            : tela === 5 ? !!userProfile
              : step3Valid;

  const goNext = () => {
    if (telaValida && tela < 6) setTela(tela + 1);
  };

  const [finishError, setFinishError] = useState<string | null>(null);

  const finish = async () => {
    if (!step3Valid || finishBusy) return;
    setFinishError(null);
    setFinishBusy(true);
    const sn = initials.trim().toUpperCase().slice(0, 6);
    try {
      // Supabase signup ANTES de alterar o save local. Se der erro (email já
      // existente, senha fraca, etc), não quebramos o estado local.
      const managerProfile = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phoneE164,
      };
      const signUp = await signUpWithEmail({
        email: email.trim(),
        password,
        managerProfile,
        favoriteRealTeam: favoriteTeam,
        clubName: clubName.trim(),
        clubShort: sn,
        formationScheme,
        referredByCode: normalizeReferralCode(referrerCode),
        userProfile: userProfile ?? null,
      });
      if (!signUp.ok) {
        setFinishError(traduzErroAuth(signUp.error) ?? L('Falha ao criar conta.', 'Could not create account.'));
        return;
      }
      dispatch({
        type: 'SET_USER_SETTINGS',
        partial: {
          managerProfile,
          favoriteRealTeam: favoriteTeam,
        },
      });
      clearPendingReferrerCode();
      const refNorm = normalizeReferralCode(referrerCode);
      if (refNorm) {
        dispatch({ type: 'WALLET_SET_SPONSOR', sponsorId: refNorm });
      }
      // Sincroniza código de indicação gerado pelo servidor (trigger DB).
      try {
        const serverCode = await fetchMyReferralCode();
        if (serverCode) {
          dispatch({ type: 'WALLET_SYNC_REFERRAL_CODE', code: serverCode });
        }
      } catch (e) {
        console.warn('[Cadastro] referral code sync skipped', e);
      }
      dispatch({
        type: 'ADMIN_PATCH_CLUB',
        partial: { name: clubName.trim(), shortName: sn },
      });
      const tacticalDefaults = FORMATION_TACTICAL_DEFAULTS[formationScheme];
      dispatch({
        type: 'SET_MANAGER_SLIDERS',
        partial: {
          formationScheme,
          tacticalMentality: tacticalDefaults.tacticalMentality,
          defensiveLine: tacticalDefaults.defensiveLine,
          tempo: tacticalDefaults.tempo,
          tacticalStyle: tacticalDefaults.style,
        },
      });
      dispatch({ type: 'SET_LINEUP', lineup: { ...lineup }, formationScheme });

      // [2026-05-18] Auto-grant silencioso REMOVIDO. O novo manager cai na
      // Home com plantel vazio → OnboardingCeremony entra automaticamente
      // (6 capítulos: intro, sorteio EXP, 25 pioneiros, top 3, daily bonus,
      // boas-vindas). Não duplicar a entrega do pack aqui.

      await syncProfileManagerFirstName(firstName.trim());

      navigate(destinoAposEntrar());
    } finally {
      setFinishBusy(false);
    }
  };

  return (
    <div className="rua-grao relative flex min-h-svh flex-col overflow-hidden bg-asfalto-27 max-sm:pb-[var(--altura-barra-acao,0px)]">
      {/* Quem veio de um convite de expansão precisa ver isso aqui — senão a
          tela de venda apaga o motivo pelo qual a pessoa clicou. */}
      <div className="relative z-20"><FaixaConvitePendente /></div>
      <header role="banner" className="mx-auto flex w-full max-w-lg flex-col gap-3 px-3.5 pb-3 pt-4">
        <Link to="/login" aria-label="Olefoot" className="flex min-h-[32px] items-center self-start"><MarcaRua tipo="wordmark" label="Olefoot" className="h-[22px] bg-rua" /></Link>
        <div className="grid grid-cols-6 gap-1" role="img" aria-label={L(`Passo ${tela} de 6`, `Step ${tela} of 6`)}>
          {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className={cn('h-2', tela >= n ? 'bg-rua' : 'bg-linha')} />)}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col px-3.5 pb-6">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
          <div className="flex flex-col">
            <TopoPagina key={tela} titulo={TELAS[tela - 1]!.titulo} arte={TELAS[tela - 1]!.arte} foco={TELAS[tela - 1]!.foco} className="min-h-[150px]" />

        {tela === 1 && (
          <div className="mt-6 flex flex-col gap-4">
            <div className="grid gap-4">
              <label className="block sm:col-span-1">
                <span className={labelClass}>{L('Nome', 'First name')}</span>
                <input
                  className={inputClass}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="given-name"
                />
              </label>
              <label className="block sm:col-span-1">
                <span className={labelClass}>{L('Sobrenome', 'Last name')}</span>
                <input
                  className={inputClass}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                />
              </label>
            </div>
          </div>
        )}

        {tela === 2 && (
          <div className="mt-6 flex flex-col gap-4">
            <label className="block">
              <span className={labelClass}>{L('E-mail', 'Email')}</span>
              <input
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                aria-invalid={emailTaken || undefined}
              />
              {simpleEmailOk(email) && emailChecking ? (
                <p className="mt-1 text-[15px] text-mudo">{L('Verificando…', 'Checking…')}</p>
              ) : null}
              {emailTaken ? (
                <p className="mt-1 text-[15px] text-baixa">
                  {L('E-mail já cadastrado.', 'Email already registered.')}{' '}
                  <Link to="/login" className="underline decoration-baixa/50 hover:text-papel">
                    {L('Fazer login', 'Sign in')}
                  </Link>
                </p>
              ) : null}
            </label>
            <label className="block">
              <span className={labelClass}>{L('Senha (6 letras ou mais)', 'Password (6 characters or more)')}</span>
              <input
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
              />
            </label>
            <Dobra
              titulo={L('Tem convite?', 'Got an invite?')}
              valor={referrerFromInvite && normalizeReferralCode(referrerCode) ? L('Aplicado', 'Applied') : undefined}
            >
              <label className="block">
              <span className={labelClass}>{L('Código de indicação', 'Referral code')}</span>
              <input
                className={inputClass}
                value={referrerCode}
                onChange={(e) => {
                  setReferrerCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
                  setReferrerFromInvite(false);
                }}
                placeholder={L('ex. ABC123XY', 'e.g. ABC123XY')}
                maxLength={8}
                autoComplete="off"
              />
              </label>
              <p className="text-[15px] text-suave">{L('Não dá pra mudar depois.', "It can't be changed later.")}</p>
            </Dobra>
          </div>
        )}

        {tela === 3 && (
          <div className="mt-6 flex flex-col gap-4">
            <div>
              <div className="space-y-2.5">
                {/* Linha 1: DDI + DDD */}
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="mb-1.5 block text-[16px] text-suave">{L('País', 'Country')}</label>
                    <select
                      className={inputClass}
                      value={dialOption.iso2}
                      onChange={(e) => {
                        const o = COUNTRY_DIAL_OPTIONS.find((x) => x.iso2 === e.target.value);
                        if (o) {
                          setDialOption(o);
                          if (o.iso2 !== 'BR') {
                            setBrazilState('');
                            setDdd('');
                          }
                        }
                      }}
                    >
                      {COUNTRY_DIAL_OPTIONS.map((c) => (
                        <option key={c.iso2} value={c.iso2}>
                          {c.name} {c.dial}
                        </option>
                      ))}
                    </select>
                  </div>
                  {dialOption.iso2 === 'OTHER' && (
                    <div className="w-28">
                      <label className="mb-1.5 block text-[16px] text-suave">{L('Código', 'Code')}</label>
                      <input
                        className={inputClass}
                        placeholder={L('ex. 352', 'e.g. 352')}
                        value={customDialDigits}
                        onChange={(e) => setCustomDialDigits(e.target.value)}
                        inputMode="numeric"
                      />
                    </div>
                  )}
                  {dialOption.iso2 === 'BR' ? (
                    <div className="w-20">
                      <label className="mb-1.5 block text-[16px] text-suave">{L('UF', 'State')}</label>
                      <select
                        className={inputClass}
                        value={brazilState}
                        onChange={(e) => {
                          setBrazilState(e.target.value);
                          setBrazilCity('');
                          setDdd('');
                        }}
                      >
                        <option value="">--</option>
                        {BRAZIL_STATES_DDD.map((s) => (
                          <option key={s.state} value={s.state}>
                            {s.state}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : dialOption.iso2 !== 'OTHER' ? (
                    <div className="w-28">
                      <label className="mb-1.5 block text-[16px] text-suave">{L('Área', 'Area')}</label>
                      <input
                        className={inputClass}
                        placeholder={L('Opcional', 'Optional')}
                        value={ddd}
                        onChange={(e) => setDdd(e.target.value)}
                        inputMode="numeric"
                      />
                    </div>
                  ) : null}
                </div>

                {/* Linha 2: Cidade + Número */}
                <div className="flex gap-2">
                  {dialOption.iso2 === 'BR' && brazilState ? (
                    <div className="flex-1">
                      <label className="mb-1.5 block text-[16px] text-suave">{L('Cidade', 'City')}</label>
                      <select
                        className={inputClass}
                        value={brazilCity}
                        onChange={(e) => {
                          setBrazilCity(e.target.value);
                          const state = BRAZIL_STATES_DDD.find((s) => s.state === brazilState);
                          const city = state?.cities.find((c) => c.name === e.target.value);
                          if (city) {
                            setDdd(city.ddd);
                          }
                        }}
                      >
                        <option value="">{L('Selecione', 'Select')}</option>
                        {BRAZIL_STATES_DDD.find((s) => s.state === brazilState)?.cities.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className={dialOption.iso2 === 'BR' && brazilState ? 'flex-1' : 'w-full'}>
                    <label className="mb-1.5 block text-[16px] text-suave">{L('Número', 'Number')}</label>
                    <input
                      className={inputClass}
                      placeholder={L('Número do telefone', 'Phone number')}
                      value={localPhone}
                      onChange={(e) => setLocalPhone(e.target.value)}
                      inputMode="tel"
                      autoComplete="tel-national"
                    />
                  </div>
                </div>
              </div>
              {phoneE164 ? (
                <p className="mt-2 text-[17px] text-papel">{phoneE164}</p>
              ) : null}
            </div>
          </div>
        )}

        {tela === 5 && (
          <div className="mt-6 flex flex-col gap-4">
            <div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  { id: 'apaixonado' as const, label: L('Apaixonado', 'Football lover'), icon: Heart, color: 'rose' },
                  { id: 'novo_talento' as const, label: L('Novo talento', 'New talent'), icon: Sparkles, color: 'cyan' },
                  { id: 'atleta_atuacao' as const, label: L('Atleta', 'Athlete'), icon: Trophy, color: 'amber' },
                  { id: 'profissional' as const, label: L('Profissional', 'Professional'), icon: Briefcase, color: 'blue' },
                  { id: 'midia' as const, label: L('Mídia', 'Media'), icon: Mic, color: 'purple' },
                  { id: 'ex_jogador' as const, label: L('Ex-Jogador', 'Former player'), icon: Star, color: 'yellow' },
                ].map((profile) => {
                  const Icon = profile.icon;
                  const selected = userProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => setUserProfile(profile.id)}
                      className={cn('flex flex-col items-center gap-2 p-3', opcao(selected))}
                      aria-pressed={selected}
                    >
                      <div className={cn(
                        'flex h-10 w-10 items-center justify-center transition-colors',
                        selected ? 'bg-rua text-asfalto-27' : 'border-2 border-linha text-mudo',
                      )}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className={cn(
                        'text-center font-impact text-[17px] uppercase leading-tight',
                        selected ? 'text-rua' : 'text-papel',
                      )}>
                        {profile.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {userProfile === 'ex_jogador' && (
                <div className="mt-3 bg-cal px-3.5 py-2.5">
                  <p className="text-center text-[16px] text-asfalto-27">
                    {L('Vamos falar com você pra confirmar.', "We'll contact you to confirm.")}
                  </p>
                </div>
              )}
            </div>

          </div>
        )}

        {tela === 6 && (
          <div className="mt-6 flex flex-col gap-4">
            {/* Seleção Brasil em destaque (1 card cheio no topo) */}
            <button
              type="button"
              onClick={() => setFavoriteTeam(SELECAO_BRASIL)}
              className={cn('flex w-full items-center gap-3 p-3', opcao(favoriteTeam?.id === SELECAO_BRASIL.id))}
              aria-pressed={favoriteTeam?.id === SELECAO_BRASIL.id}
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-linha bg-asfalto-27">
                {SELECAO_BRASIL.logo ? (
                  <img
                    src={SELECAO_BRASIL.logo}
                    alt={SELECAO_BRASIL.name}
                    className="h-9 w-9 object-contain"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate font-voz text-[22px] leading-[1.05] text-papel">{L('Seleção Brasil', 'Brazil National Team')}</p>
              </div>
            </button>

            {/* Chips de ligas */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {LEAGUE_BUCKETS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setLeagueBucketId(b.id)}
                  className={cn(
                    'min-h-[48px] border-2 px-3 py-1 font-impact text-[16px] uppercase transition-colors',
                    leagueBucketId === b.id
                      ? 'border-rua bg-rua text-asfalto-27'
                      : 'border-linha text-mudo hover:border-fio hover:text-papel',
                  )}
                >
                  {b.label.split(' — ')[0]}
                </button>
              ))}
            </div>

            {/* Grid de clubes da liga selecionada */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {(LEAGUE_BUCKETS.find((b) => b.id === leagueBucketId)?.teams ?? []).map((c) => {
                const selected = favoriteTeam?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFavoriteTeam(c)}
                    className={cn('group flex flex-col items-center gap-1 p-2', opcao(selected))}
                    aria-pressed={selected}
                  >
                    <div className={cn(
                      'flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border',
                      selected ? 'border-2 border-rua bg-asfalto-27' : 'border-2 border-linha bg-asfalto-27',
                    )}>
                      {c.logo ? (
                        <img
                          src={c.logo}
                          alt={c.name}
                          className="h-9 w-9 object-contain"
                          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <span className={cn(
                      'line-clamp-2 text-center text-[14px] font-semibold leading-tight',
                      selected ? 'text-rua' : 'text-papel',
                    )}>
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {favoriteTeam ? (
              <p className="text-center font-voz text-[22px] leading-none text-rua">
                {favoriteTeam.name}
              </p>
            ) : null}
          </div>
        )}

        {tela === 4 && (
          <div className="mt-6 flex flex-col gap-5">
            {/* Nome do clube — limite 10 caracteres com aviso inline */}
            <label className="block">
              <span className={cn(labelClass, 'mb-2')}>
                {L('Nome do clube', 'Club name')}
              </span>
              <input
                className={inputClass}
                value={clubName}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw.length > 10) {
                    setClubName(raw.slice(0, 10));
                    setClubNameWarn(L('Máximo 10 letras', 'Max 10 letters'));
                    window.setTimeout(() => setClubNameWarn(null), 2400);
                    return;
                  }
                  setClubName(raw);
                  setClubNameWarn(null);
                }}
                onKeyDown={(e) => {
                  // Aviso quando tenta digitar além do limite
                  if (
                    clubName.length >= 10 &&
                    e.key.length === 1 &&
                    !e.metaKey && !e.ctrlKey && !e.altKey
                  ) {
                    setClubNameWarn(L('Máximo 10 letras', 'Max 10 letters'));
                    window.clearTimeout((window as any).__cnTimer);
                    (window as any).__cnTimer = window.setTimeout(
                      () => setClubNameWarn(null),
                      2400,
                    );
                  }
                }}
                maxLength={10}
                placeholder={L('Ex.: OLE FC', 'e.g. OLE FC')}
              />
              <div className="mt-1.5 flex items-center justify-between gap-3">
                {clubNameWarn ? (
                  <p
                    className={warnClass}
                    role="status"
                    aria-live="polite"
                  >
                    {clubNameWarn}
                  </p>
                ) : (
                  <p className={hintClass}>
                    {L('Até 10 letras', 'Up to 10 letters')}
                  </p>
                )}
                <span className="ole-num text-[14px] text-mudo">
                  {clubName.length}/10
                </span>
              </div>
            </label>

            {/* Iniciais — só A–Z, máximo 3 letras, sem pontos/caracteres especiais */}
            <label className="block">
              <span className={cn(labelClass, 'mb-2')}>
                {L('Iniciais', 'Initials')}
              </span>
              <input
                className={cn(inputClass, 'tracking-[0.4em] text-center font-spray font-black uppercase')}
                value={initials}
                onChange={(e) => {
                  const raw = e.target.value.toUpperCase();
                  // Filtra só A–Z (sem pontos, números ou especiais)
                  const cleaned = raw.replace(/[^A-Z]/g, '');
                  const trimmed = cleaned.slice(0, 3);
                  if (cleaned !== raw.replace(/\s/g, '')) {
                    setInitialsWarn(L('Use apenas letras A–Z', 'Letters A–Z only'));
                    window.clearTimeout((window as any).__inTimer);
                    (window as any).__inTimer = window.setTimeout(
                      () => setInitialsWarn(null),
                      2400,
                    );
                  } else if (cleaned.length > 3) {
                    setInitialsWarn(L('Máximo 3 letras', 'Max 3 letters'));
                    window.clearTimeout((window as any).__inTimer);
                    (window as any).__inTimer = window.setTimeout(
                      () => setInitialsWarn(null),
                      2400,
                    );
                  } else {
                    setInitialsWarn(null);
                  }
                  setInitials(trimmed);
                }}
                maxLength={3}
                placeholder="OLE"
                style={{ fontSize: '18px' }}
              />
              <div className="mt-1.5 flex items-center justify-between gap-3">
                {initialsWarn ? (
                  <p
                    className={warnClass}
                    role="status"
                    aria-live="polite"
                  >
                    {initialsWarn}
                  </p>
                ) : (
                  <p className={hintClass}>
                    {L('Até 3 letras', 'Up to 3 letters')}
                  </p>
                )}
                <span className="ole-num text-[14px] text-mudo">
                  {initials.length}/3
                </span>
              </div>

              {/* Status de disponibilidade das iniciais */}
              {initials.trim().length >= 2 && (
                <div className="mt-1">
                  {initialsChecking ? (
                    <p className={hintClass}>{L('Verificando…', 'Checking…')}</p>
                  ) : initialsTaken ? (
                    <p className="text-[15px] text-baixa">
                      {L('Já em uso. Escolha outras.', 'Taken. Pick others.')}
                    </p>
                  ) : (
                    <p className="text-[15px] text-alta">
                      {L('Disponível', 'Available')}
                    </p>
                  )}
                </div>
              )}

              {/* Preview do @username */}
              {previewUsername && !initialsTaken && !initialsChecking && (
                <div className="mt-2 flex min-w-0 items-center gap-1.5 border border-linha bg-concreto px-3 py-1.5">
                  <span className="shrink-0 text-[15px] text-suave">
                    {L('Você será', 'You will be')}
                  </span>
                  <span className="min-w-0 truncate text-[17px] text-rua">
                    @{previewUsername}
                  </span>
                </div>
              )}
            </label>

            {/* Formação */}
            <label className="block">
              <span className={cn(labelClass, 'mb-2')}>
                {L('Formação', 'Formation')}
              </span>
              <select
                className={inputClass}
                value={formationScheme}
                onChange={(e) => setFormationScheme(e.target.value as FormationSchemeId)}
              >
                {FORMATION_OPTIONS.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {finishError ? (
          <div role="alert" className="mt-6 flex items-start gap-2.5 border-l-[5px] border-baixa bg-concreto px-4 py-3 text-[16px] text-papel">
            <span>{finishError}</span>
          </div>
        ) : null}

        {/* No celular o Continuar fica preso embaixo: o passo 3 (escolha do
            time) é longo e o botão ficava muito abaixo da dobra. Do `sm` para
            cima a barra volta ao fluxo, onde sempre esteve. */}
        <div className="mt-8">
        <BarraAcao
          fixaAte="sm"
          espacador={false}
          ajuda={
            telaValida || tela === 1
              ? undefined
              : tela === 5
                ? L('Escolha um', 'Pick one')
                : tela === 6
                  ? L('Escolha o time do coração', 'Pick the team you support')
                  : L('Preencha os campos', 'Fill in the fields')
          }
          className="sm:[&>div:last-child]:max-w-none sm:[&>div:last-child]:justify-between"
        >
          {tela > 1 ? (
            <button
              type="button"
              className="btn-secondary flex min-h-[52px] basis-2/5 items-center justify-center text-[19px] sm:basis-auto"
              onClick={() => setTela(tela - 1)}
            >
              {L('Voltar', 'Back')}
            </button>
          ) : (
            <Link
              to="/login"
              className="btn-secondary flex min-h-[52px] basis-2/5 items-center justify-center text-[19px] sm:basis-auto"
            >
              {L('Cancelar', 'Cancel')}
            </Link>
          )}
          {tela < 6 ? (
            <button
              type="button"
              className="btn-primary flex min-h-[52px] flex-1 items-center justify-center text-[20px] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
              disabled={!telaValida}
              onClick={goNext}
            >
              {L('Continuar', 'Continue')}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary flex min-h-[52px] flex-1 items-center justify-center text-[20px] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
              disabled={!step3Valid || finishBusy}
              onClick={() => void finish()}
            >
              {finishBusy ? L('Montando time…', 'Building team…') : L('Concluir', 'Finish')}
            </button>
          )}
        </BarraAcao>
        </div>
        </div>
      </div>
    </div>

  </div>
);
}

