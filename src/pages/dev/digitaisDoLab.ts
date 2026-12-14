/** Liga 22 dos 36 Genesis nos laboratórios da partida (só DEV): os dois times inteiros. `?digital=0` = como antes. */
import { GENESIS } from '@/player-lab/digital/elencoDigital';
import { definirProvedorDigital } from '@/player-lab/digital/registro';

/** Ficha do lance de laboratório (golReal.json) → Genesis. home-10 é quem faz o gol. */
export const DIGITAIS_DO_LAB: Record<string, string> = {
  'home-0': '032', 'home-1': '019', 'home-2': '042', 'home-3': '025', 'home-4': '045', 'home-5': '011', 'home-6': '007', 'home-7': '034', 'home-8': '004', 'home-9': '012', 'home-10': '006',
  'away-0': '044', 'away-5': '010', 'away-9': '046', 'away-10': '016',
  'away-1': '020', 'away-2': '037', 'away-3': '030', 'away-4': '014', 'away-6': '001', 'away-7': '029', 'away-8': '043',
};
export const NOMES_DO_LAB: Record<string, string> = {
  'home-0': 'Murilo Garcia', 'home-1': 'Joel Andinho', 'home-2': 'Satto Nakamoto', 'home-3': 'Luca Preto', 'home-4': 'Sun Tsung', 'home-5': 'Eurico Freddy', 'home-6': 'Bruno Guina', 'home-7': 'Mathias Jimenez', 'home-8': 'Ahmad Al-Kuwari', 'home-9': 'Gui Nunez', 'home-10': 'Augusto Bobby',
  'away-0': 'Luiz Spiner', 'away-5': 'Flavio Medina', 'away-9': 'Patrick Taliano', 'away-10': 'Henrine Tito',
  'away-1': 'John Malby', 'away-2': 'Aljariri Rahman', 'away-3': 'Martine Pache', 'away-4': 'Helinho', 'away-6': 'Adrien Ayo', 'away-7': 'Marinho Souza', 'away-8': 'Savinho Davila',
};
/** `?leva=4`: os dez da 4ª leva (cabelo longo, gorro, moicano…) e dois que não cabiam entram no lugar dos de cima. */
if (new URLSearchParams(window.location.search).get('leva') === '4') {
  Object.assign(DIGITAIS_DO_LAB, { 'home-0': '033', 'home-2': '036', 'home-3': '047', 'home-5': '048', 'home-6': '031', 'home-7': '021', 'home-8': '009', 'home-9': '008', 'home-10': '017', 'away-0': '050', 'away-6': '022', 'away-7': '049' });
  Object.assign(NOMES_DO_LAB, { 'home-0': 'Omar Khalid', 'home-2': 'Polk Idea', 'home-3': 'Dario Tcheco', 'home-5': 'Caue Ubirajara', 'home-6': 'Moacir Ruda', 'home-7': 'Juan Figueroa', 'home-8': 'Felipe Ybere', 'home-9': 'Adriano Carioca', 'home-10': 'James Oliver', 'away-0': 'Zimbabwe Konolulo', 'away-6': 'Julio Camargo', 'away-7': 'Victor Suarez' });
}
/** `?escalar=900:home-2,043:home-10`: põe um atleta na vaga de outro (conferir um jogador novo numa partida). */
for (const par of (new URLSearchParams(window.location.search).get('escalar') ?? '').split(',')) {
  const [gid, vaga] = par.split(':'), g = GENESIS.find((x) => x.id === gid);
  if (!g || !vaga || !(vaga in DIGITAIS_DO_LAB)) continue;
  DIGITAIS_DO_LAB[vaga] = g.id; NOMES_DO_LAB[vaga] = g.id === '900' ? 'Lugano' : g.nome;   // (na camisa dele vai o sobrenome)
}
export const DIGITAL_LIGADO = new URLSearchParams(window.location.search).get('digital') !== '0';

export async function ligarDigitaisDoLab(): Promise<void> {
  if (!DIGITAL_LIGADO) { definirProvedorDigital(null); return; }
  try {
    const { criarProvedorDigital } = await import('@/player-lab/digital/elencoDigital');
    definirProvedorDigital(await criarProvedorDigital(DIGITAIS_DO_LAB));
  } catch (e) { console.warn('[digital] rostos não carregaram — o lab segue sem eles', e); definirProvedorDigital(null); }
}

export const desligarDigitais = (): void => definirProvedorDigital(null);
