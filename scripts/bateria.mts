/**
 * npm run bateria:corpo -- planos.json     (20 partidas, todos os lances 3D, corpo JOHN, animações do site)
 * Liga a bateria do corpo (scripts/bateria-corpo.mts) dentro da régua do corpo. As variáveis precisam existir ANTES de o
 * jogo ser carregado (o corpo é escolhido na leitura do módulo), por isso este arquivo só as define e chama a régua.
 * Os planos: python3 scripts/gerar-planos-estresse.py planos.json 20
 */
process.env.BATERIA ??= '1'; process.env.CORPO ??= 'john'; process.env.SEM_EPIC ??= '1'; process.env.LANCES ??= '1'; process.env.N ??= '20'; process.env.AMBIENTE ??= '1';
await import('./medir-corpo-3d.mts');
export {};
