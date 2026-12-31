import { dispatchGame, getGameState } from '@/game/store';
import { FORMATION_TACTICAL_DEFAULTS } from '@/tactics/formationDefaults';
import { fetchOnboardingProfile } from './auth';
import { fetchMyReferralCode, syncMyExpLifetime } from './referrals';

/**
 * Depois de entrar: traz o perfil da conta para o save deste aparelho.
 * Devolve false quando a conta existe mas nunca terminou o cadastro.
 */
export async function trazerPerfilDaConta(): Promise<boolean> {
  const remote = await fetchOnboardingProfile();
  if (!remote || !remote.onboarding) return false;
  const o = remote.onboarding;
  dispatchGame({
    type: 'SET_USER_SETTINGS',
    partial: {
      managerProfile: o.managerProfile,
      favoriteRealTeam: o.favoriteRealTeam ?? null,
    },
  });
  if (remote.clubName && remote.clubShort) {
    dispatchGame({
      type: 'ADMIN_PATCH_CLUB',
      partial: { name: remote.clubName, shortName: remote.clubShort },
    });
  }
  const tacticalDefaults = FORMATION_TACTICAL_DEFAULTS[o.formationScheme];
  dispatchGame({
    type: 'SET_MANAGER_SLIDERS',
    partial: {
      formationScheme: o.formationScheme,
      tacticalMentality: tacticalDefaults.tacticalMentality,
      defensiveLine: tacticalDefaults.defensiveLine,
      tempo: tacticalDefaults.tempo,
      tacticalStyle: tacticalDefaults.style,
    },
  });
  // Sincroniza código de indicação autoritativo do servidor.
  try {
    const serverCode = await fetchMyReferralCode();
    if (serverCode) {
      dispatchGame({ type: 'WALLET_SYNC_REFERRAL_CODE', code: serverCode });
    }
  } catch (e) {
    console.warn('[Login] referral code sync skipped', e);
  }
  // Sincroniza lifetime EXP local com o servidor. Trigger no banco detecta
  // delta e credita 5% de comissão pro referrer (se houver).
  try {
    const lifetimeLocal = Number(
      (getGameState().finance as { expLifetimeEarned?: number }).expLifetimeEarned ?? 0,
    );
    if (lifetimeLocal > 0) await syncMyExpLifetime(lifetimeLocal);
  } catch (e) {
    console.warn('[Login] exp lifetime sync skipped', e);
  }
  return true;
}
