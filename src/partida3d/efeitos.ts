/**
 * EFEITOS DE ENFEITE (06/12, pedido do fundador): brilho dos refletores (bloom), grão de lente, desfoque da escolha,
 * fumaça, fogos, sinalizadores, papel picado e o rastro da bola "só carregam a visualização". Ficam DESLIGADOS; a
 * partida fica limpa como uma transmissão. `?efeitos=1` liga de novo (pra comparar).
 */
export const EFEITOS: boolean = typeof location !== 'undefined' && new URLSearchParams(location.search).has('efeitos');
