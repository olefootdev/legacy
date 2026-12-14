/**
 * PLAYER FACTORY (12/12) — um menu só para as telas do laboratório de jogadores (antes eram quatro endereços soltos).
 * Some quando a página está em modo de foto, de quadro embutido ou de câmera fixa.
 */
const TELAS: [string, string, string][] = [
  ['/dev/player-lab', 'Player Lab', 'criar, editar e aprovar o atleta'],
  ['/dev/digital', 'Elenco', 'os Genesis digitalizados'],
  ['/dev/corpo', 'Corpo', 'corpo de atleta, antes × depois'],
  ['/dev/movimento', 'Movimento', 'gestos, canhoto e o jeito de correr'],
];
export const ALTURA_DO_MENU = 34;
export function MenuDosLabs() {
  const q = new URLSearchParams(window.location.search);
  if (['so', 'foto', 'limpo', 'cam', 'parado'].some((k) => q.has(k))) return null;
  const aqui = window.location.pathname;
  return (
    <nav style={{ position: 'fixed', top: 0, left: 0, right: 0, height: ALTURA_DO_MENU, zIndex: 9999, display: 'flex', alignItems: 'center', gap: 4, padding: '0 10px', background: '#0c0e12', borderBottom: '1px solid #2a2e37', font: '600 13px system-ui' }}>
      <span style={{ color: '#f2c61e', marginRight: 8, letterSpacing: 1 }}>PLAYER FACTORY</span>
      {TELAS.map(([url, nome, oque]) => (
        <a key={url} href={url} title={oque} style={{ padding: '5px 10px', borderRadius: 4, textDecoration: 'none', color: aqui === url ? '#111' : '#e8e6df', background: aqui === url ? '#f2c61e' : 'transparent' }}>{nome}</a>
      ))}
    </nav>
  );
}
