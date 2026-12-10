/**
 * A Legacy League pra quem não é a página dela (fase 2 do Olefoot engajado):
 * a home, o selo do menu e a Smart Hub leem o MESMO estado, com cache de módulo
 * (1 min) e releitura ao voltar pra aba — uma ida ao servidor, não uma por peça.
 *
 * `useJogarLiga`: o mesmo caminho do botão da página (abre a partida no servidor,
 * põe o adversário no próximo jogo e vai pro Legacy TV).
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGameDispatch } from '@/game/store';
import { abrirPartida, lerLiga, type EstadoDaLiga } from '@/legacyLeague/cliente';
import { deitarTela } from '@/partidaViva/orientacao';
import { ligarSom } from '@/partidaViva/som';
import { track } from '@/analytics/track';
import { L } from '@/i18n/L';

export type LeituraDaLiga = EstadoDaLiga | 'sem_sessao' | 'indisponivel' | null;

const TTL_MS = 60_000;
let cache: { ts: number; p: Promise<Exclude<LeituraDaLiga, null>> } | null = null;
const ouvintes = new Set<(v: Exclude<LeituraDaLiga, null>) => void>();

function buscar(forcar = false): Promise<Exclude<LeituraDaLiga, null>> {
  if (forcar || !cache || Date.now() - cache.ts > TTL_MS) {
    const p = lerLiga();
    cache = { ts: Date.now(), p };
    void p.then((v) => ouvintes.forEach((f) => f(v)));
  }
  return cache.p;
}

/** Releitura forçada (depois de jogar, a home mostra o dia atualizado). */
export function relerLegacyLeague(): void {
  void buscar(true);
}

export function useLegacyLeague(): LeituraDaLiga {
  const [estado, setEstado] = useState<LeituraDaLiga>(null);
  useEffect(() => {
    let vivo = true;
    const ouvir = (v: Exclude<LeituraDaLiga, null>) => { if (vivo) setEstado(v); };
    ouvintes.add(ouvir);
    void buscar().then(ouvir);
    const foco = () => { if (document.visibilityState === 'visible') void buscar(); };
    document.addEventListener('visibilitychange', foco);
    return () => {
      vivo = false;
      ouvintes.delete(ouvir);
      document.removeEventListener('visibilitychange', foco);
    };
  }, []);
  return estado;
}

export function useJogarLiga(origem: string) {
  const navigate = useNavigate();
  const dispatch = useGameDispatch();
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const jogar = useCallback(async () => {
    // O toque libera som e tela deitada (o navegador só deixa dentro de um gesto).
    void deitarTela();
    ligarSom();
    setAbrindo(true);
    setErro(null);
    track('cabine_acao', { pagina: origem, acao: 'jogar_legacy_league' });
    const r = await abrirPartida();
    setAbrindo(false);
    if ('erro' in r) {
      setErro(r.erro === 'limite do dia'
        ? L('Chega por hoje: o limite diário da liga acabou.', "That's it for today: the league's daily limit is reached.")
        : r.erro === 'sem_sessao'
          ? L('Entre na sua conta pra jogar a liga.', 'Sign in to play the league.')
          : L('A liga não abriu a partida agora. Tente de novo.', "The league couldn't open a match right now. Try again."));
      return;
    }
    dispatch({ type: 'ADMIN_PATCH_NEXT_FIXTURE', partial: { opponent: r.adversario, awayName: r.adversario.name } });
    navigate(`/match/ao-vivo?liga=${encodeURIComponent(r.partida)}`);
  }, [dispatch, navigate, origem]);
  return { jogar, abrindo, erro };
}
