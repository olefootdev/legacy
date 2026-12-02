/**
 * QUAL CORPO o jogo veste. O padrão é o CORPO LIVRE (MakeHuman CC0, scripts/atleta3d/corpo_livre.py), que pode ser publicado.
 * `?corpo=john` (só DEV) volta ao corpo comprado, pra comparar: ele fica fora do git e o build tira a pasta dele.
 */
export const CORPO_COMPRADO = !!import.meta.env?.DEV && typeof location !== 'undefined' && /[?&]corpo=john/.test(location.search);
export const PASTA_CORPO = CORPO_COMPRADO ? '/partida3d/comprado/' : '/partida3d/livre/';
export const ARQUIVO_CORPO = CORPO_COMPRADO ? { linha: `${PASTA_CORPO}jogador01.glb`, goleiro: `${PASTA_CORPO}jogador01_goleiro.glb` } : { linha: `${PASTA_CORPO}linha.glb`, goleiro: `${PASTA_CORPO}goleiro.glb` };
/** Peças de pele com textura própria (cabeca, braco, perna, chuteira): `comprado_` no John, `livre_` no nosso. */
export const ehPeca = (material: string, peca = ''): boolean => new RegExp(`^(comprado|livre)_(${peca || '.*'})`, 'i').test(material);
/** Onde a íris está pintada na textura da cabeça (pixels de 1024) e o raio dela. */
export const IRIS_NA_TEXTURA = CORPO_COMPRADO ? { e: [462.9, 551.9], d: [551.6, 551.9], raio: 6 } : { e: [463.2, 552], d: [560.8, 552], raio: 8.2 };
/** Quanto o corpo sobe pra sola (medida na malha) encostar no gramado: só a ponta das travas entra na grama. Em metros, × escala. */
export const SOLA = CORPO_COMPRADO ? 0 : 0.024;
