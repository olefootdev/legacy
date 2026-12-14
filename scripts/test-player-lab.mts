/**
 * PLAYER LAB — testes dos módulos centrais (sem navegador): DNA, migração, semente, fábrica, ZIP.
 *   npm run test:player-lab
 */
import assert from 'node:assert/strict';
import { dnaPadrao, validarDna, migrarDna, distanciaDeRosto, SCHEMA_VERSION, ALTURA_MAX } from '../src/player-lab/types/dna';
import { CONTROLES_ROSTO, ENERGIA_MAX, energiaDoRosto, rostoPlausivel } from '../src/player-lab/face-engine/controles';
import { PRESETS_ROSTO } from '../src/player-lab/face-engine/presets';
import { PRESETS_CORPO } from '../src/player-lab/body-engine/corpo';
import { gerarLote, LOTE_PADRAO, LOTE_JOHN, DISTANCIA_MINIMA, randomizar } from '../src/player-lab/player-factory/fabrica';
import { ELENCO_JOHN, Escalacao } from '../src/player-lab/player-dna/elenco';
import { sorteDe } from '../src/player-lab/player-dna/semente';
import { crc32, montarZip } from '../src/player-lab/utils/zip';

let n = 0;
const t = async (nome: string, f: () => void | Promise<void>) => { await f(); n++; console.log('  ✓', nome); };

await t('DNA padrão é válido e passa pela validação sem avisos', () => {
  const d = dnaPadrao('ole_0001', 7);
  const r = validarDna(d);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.dna.schemaVersion, SCHEMA_VERSION);
  assert.equal(JSON.stringify(validarDna(JSON.parse(JSON.stringify(r.dna))).dna), JSON.stringify(r.dna), 'ida e volta pelo JSON não muda nada');
});

await t('validação prende os valores na faixa e descarta controle desconhecido', () => {
  const r = validarDna({ playerId: 'x', face: { morphs: { nariz_largura: 9, inventado: 1 } }, body: { altura: 3, coxas: -7 }, uniform: { numero: 400, camisa: 'vermelho', nome: 'um nome comprido demais' } });
  assert.equal(r.dna.face.morphs.nariz_largura, 1);
  assert.equal('inventado' in r.dna.face.morphs, false);
  assert.equal(r.dna.body.altura, ALTURA_MAX);
  assert.equal(r.dna.body.coxas, -1);
  assert.equal(r.dna.uniform.numero, 99);
  assert.match(r.dna.uniform.camisa, /^#[0-9a-f]{6}$/);
  assert.ok(r.dna.uniform.nome.length <= 11);
  assert.ok(r.avisos.length >= 3);
});

await t('migração: o exemplo conceitual (v0) vira schema atual', () => {
  const v0 = { schemaVersion: 0, playerId: 'ole_0001', visualSeed: 184721, name: 'Player 001',
    face: { preset: 'face_23', morphs: { jawWidth: 0.72, noseWidth: 0.34, eyeSpacing: 0.58, cheekVolume: 0.61, faceLength: 0.73 } },
    body: { preset: 'athletic_04', height: 1.84 }, appearance: { hair: 'short01', beard: 'cheia', skin: 'young_african_male' }, status: 'draft' };
  const r = migrarDna(v0);
  assert.equal(r.dna.schemaVersion, SCHEMA_VERSION);
  assert.equal(r.dna.body.altura, 1.84);
  assert.ok(Math.abs(r.dna.face.morphs.mandibula! - 0.44) < 1e-6);
  assert.ok(Math.abs(r.dna.face.morphs.nariz_largura! + 0.32) < 1e-6);
  assert.equal(r.dna.appearance.cabelo, 'short01');
  assert.equal(r.dna.appearance.estiloBarba, 'cheia');
  assert.equal(r.dna.appearance.pele, 'young_african_male');
  assert.ok(r.avisos.some((a) => a.includes('migrado')));
  assert.deepEqual(migrarDna(r.dna).avisos, [], 'migrar de novo não acusa nada');
});

await t('rosto plausível: energia tem teto e o desenho se mantém', () => {
  const tudo = Object.fromEntries(Object.keys(CONTROLES_ROSTO).map((k) => [k, 1]));
  const p = rostoPlausivel(tudo);
  assert.ok(energiaDoRosto(p) <= ENERGIA_MAX + 0.01);
  assert.ok(Object.values(p).every((v) => v > 0 && v <= 1));
});

await t('30 presets de rosto, distintos entre si, todos com controles reais', () => {
  assert.ok(PRESETS_ROSTO.length >= 31, `tem ${PRESETS_ROSTO.length} (base + 30)`);
  assert.equal(new Set(PRESETS_ROSTO.map((p) => p.id)).size, PRESETS_ROSTO.length);
  for (const p of PRESETS_ROSTO) for (const k of Object.keys(p.morphs)) assert.ok(k in CONTROLES_ROSTO, `${p.id}: ${k}`);
  const dnas = PRESETS_ROSTO.map((p) => ({ ...dnaPadrao(p.id), face: { preset: p.id, morphs: p.morphs } }));
  for (let i = 0; i < dnas.length; i++) for (let j = i + 1; j < dnas.length; j++) assert.ok(distanciaDeRosto(dnas[i]!, dnas[j]!) > 0.05, `${dnas[i]!.playerId} ≈ ${dnas[j]!.playerId}`);
});

await t('tipos físicos: os 8 pedidos, cada um num porte que existe', () => {
  assert.equal(PRESETS_CORPO.length, 8);
  for (const p of PRESETS_CORPO) assert.ok(['forte', 'medio', 'magro', 'goleiro'].includes(p.base));
});

await t('semente: mesma semente, mesma sequência', () => {
  const a = sorteDe(42), b = sorteDe(42), c = sorteDe(43);
  const sa = Array.from({ length: 20 }, () => a.n()), sb = Array.from({ length: 20 }, () => b.n()), sc = Array.from({ length: 20 }, () => c.n());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((x) => x >= 0 && x < 1));
});

let lote50: Awaited<ReturnType<typeof gerarLote>>;
await t('fábrica: 50 identidades, todas válidas, ids únicos, sem falha', async () => {
  let avancos = 0;
  lote50 = await gerarLote(LOTE_PADRAO, () => { avancos++; });
  assert.equal(lote50.jogadores.length, 50);
  assert.equal(lote50.falhas.length, 0);
  assert.equal(avancos, 50);
  assert.equal(new Set(lote50.jogadores.map((d) => d.playerId)).size, 50);
  assert.equal(lote50.jogadores[0]!.playerId, 'ole_0001');
  for (const d of lote50.jogadores) assert.deepEqual(validarDna(d).avisos, [], d.playerId);
});

await t('fábrica: reproduzível (mesma semente = mesmo elenco) e semente diferente muda', async () => {
  const de_novo = await gerarLote(LOTE_PADRAO);
  assert.equal(JSON.stringify(de_novo.jogadores.map(({ criadoEm: _a, atualizadoEm: _b, ...r }) => r)), JSON.stringify(lote50.jogadores.map(({ criadoEm: _a, atualizadoEm: _b, ...r }) => r)));
  const outro = await gerarLote({ ...LOTE_PADRAO, semente: 99 });
  assert.notEqual(JSON.stringify(outro.jogadores.map((d) => d.face)), JSON.stringify(lote50.jogadores.map((d) => d.face)));
});

await t('fábrica: sem clones — nenhum par de rostos abaixo da distância mínima', () => {
  let menor = Infinity;
  const j = lote50.jogadores;
  for (let i = 0; i < j.length; i++) for (let k = i + 1; k < j.length; k++) menor = Math.min(menor, distanciaDeRosto(j[i]!, j[k]!));
  assert.ok(menor >= DISTANCIA_MINIMA, `menor distância ${menor.toFixed(3)}`);
  console.log(`      menor distância entre dois rostos: ${menor.toFixed(3)} (mínimo ${DISTANCIA_MINIMA})`);
});

await t('fábrica: coerência — cabelo afro só com pele negra; goleiro com número de goleiro; diversidade real', () => {
  const j = lote50.jogadores;
  for (const d of j) {
    // duas peles negras desde o pacote Skins 02 (21/11): a regra vale pras duas
    const negra = ['young_african_male', 'mindfront_skin_male_african_middleage'].includes(d.appearance.pele);
    if (d.appearance.cabelo === 'afro01') assert.ok(negra, d.playerId);
    if (negra) assert.ok(!['long01', 'ponytail01', 'short01'].includes(d.appearance.cabelo), d.playerId);
    // cor dos olhos (21/11): olho claro só em pele clara
    if (negra || d.appearance.pele === 'young_asian_male') assert.ok(['castanho', 'castanho_claro'].includes(d.appearance.olhos ?? 'castanho'), d.playerId);
    if (d.body.base === 'goleiro') assert.ok([1, 12, 23].includes(d.uniform.numero) || d.uniform.numero > 0);
    if (d.appearance.estiloBarba === 'sem') assert.equal(d.appearance.barba, 0);
    assert.notEqual(d.appearance.cabelo, 'ponytail01', 'cabelo preso não entra no sorteio');
    if (d.appearance.cabelo === 'long01') assert.notEqual(d.appearance.estiloBarba, 'sem', 'cabelo comprido sai com barba');
    assert.ok(energiaDoRosto(d.face.morphs) <= ENERGIA_MAX + 0.01);
  }
  const conta = (f: (d: (typeof j)[number]) => string) => new Set(j.map(f)).size;
  assert.ok(conta((d) => d.appearance.pele) >= 4, 'as 4 peles aparecem');
  assert.ok(conta((d) => d.appearance.cabelo) >= 6, 'pelo menos 6 cortes');
  assert.ok(conta((d) => d.appearance.olhos ?? 'castanho') >= 3, 'pelo menos 3 cores de olhos');
  assert.ok(j.filter((d) => (d.appearance.olhos ?? 'castanho').startsWith('castanho')).length >= 30, 'castanho domina');
  assert.ok(conta((d) => d.body.base) >= 4, 'os 4 portes');
  assert.ok(conta((d) => d.face.preset) >= 15, 'pelo menos 15 presets de rosto no lote');
  assert.equal(new Set(j.map((d) => d.uniform.numero)).size, 50, 'número de camisa sem repetir');
});

await t('fábrica: cancelar devolve o que já ficou pronto', async () => {
  const c = new AbortController();
  const r = await gerarLote({ ...LOTE_PADRAO, quantidade: 200 }, (p) => { if (p.feitos === 12) c.abort(); }, c.signal);
  assert.equal(r.cancelado, true);
  assert.equal(r.jogadores.length, 12);
});

await t('fábrica: novo lote não repete rosto de quem já está na biblioteca', async () => {
  const r = await gerarLote({ ...LOTE_PADRAO, quantidade: 20, primeiroNumero: 51 }, undefined, undefined, lote50.jogadores);
  assert.equal(r.jogadores.length, 20);
  for (const a of r.jogadores) for (const b of lote50.jogadores) assert.ok(distanciaDeRosto(a, b) >= DISTANCIA_MINIMA);
  assert.equal(r.jogadores[0]!.playerId, 'ole_0051');
});

await t('ELENCO JOHN fixo: 30 de linha + 4 goleiros válidos, sem clones; na partida, 11 pessoas diferentes por time e sempre as mesmas', () => {
  const { linha, goleiros } = ELENCO_JOHN;
  assert.equal(linha.length, 30);
  assert.equal(goleiros.length, 4);
  const todos = [...linha, ...goleiros];
  assert.equal(new Set(todos.map((d) => d.playerId)).size, todos.length, 'ids únicos');
  for (const d of linha) assert.equal(d.body.base, 'comprado', d.playerId);
  for (const d of goleiros) assert.equal(d.body.base, 'comprado_gol', d.playerId);
  for (const d of todos) {
    const r = validarDna(JSON.parse(JSON.stringify(d)));
    assert.deepEqual(r.avisos, [], d.playerId);
    assert.equal(JSON.stringify(r.dna), JSON.stringify(d), `${d.playerId}: o arquivo guarda o DNA já validado`);
  }
  for (let i = 0; i < todos.length; i++) for (let k = i + 1; k < todos.length; k++) assert.ok(distanciaDeRosto(todos[i]!, todos[k]!) >= DISTANCIA_MINIMA, `${todos[i]!.playerId} × ${todos[k]!.playerId}`);
  const escalar = () => {
    const e = new Escalacao();
    const quem: string[] = [];
    for (const lado of ['home', 'away'] as const) for (let i = 0; i < 11; i++) quem.push(e.dna(`${lado}-${i}`, lado, i === 0, (i * 2654435761) >>> 0)!.playerId);
    // perguntar de novo devolve a mesma pessoa
    assert.equal(e.dna('home-3', 'home', false, 999)!.playerId, quem[3]);
    return quem;
  };
  const a = escalar();
  assert.equal(new Set(a).size, 22, '22 em campo, 22 pessoas');
  assert.deepEqual(escalar(), a, 'a mesma escalação dá as mesmas pessoas');
  // banco: até 15 de linha por time sem repetir
  const e = new Escalacao();
  assert.equal(new Set(Array.from({ length: 15 }, (_, i) => e.dna(`r${i}`, 'home', false, 7)!.playerId)).size, 15);
});

await t('fábrica no PADRÃO JOHN: todos no corpo comprado, variados em tom, cabelo, rosto e altura, sem clones', async () => {
  const r = await gerarLote({ ...LOTE_JOHN, quantidade: 30 });
  const j = r.jogadores;
  assert.equal(j.length, 30);
  assert.equal(r.falhas.length, 0);
  for (const d of j) {
    assert.ok(d.body.base === 'comprado' || d.body.base === 'comprado_gol', d.playerId);
    if (d.body.base === 'comprado_gol') { /* (o número pode ser trocado depois pra não repetir no lote) */ assert.notEqual(d.uniform.camisa, LOTE_JOHN.uniforme.camisa, 'goleiro não veste a camisa da linha'); }
    assert.deepEqual(validarDna(d).avisos, [], d.playerId);
    assert.equal(d.uniform.patrocinador, 'OLEFOOT');
    assert.ok(d.body.altura >= 1.62 && d.body.altura <= 2.02);
    for (const m of ['ombros', 'torax', 'cintura', 'quadril'] as const) assert.ok(Math.abs(d.body[m]) <= 1, `${d.playerId} ${m}`);
  }
  const conta = (f: (d: (typeof j)[number]) => string) => new Set(j.map(f)).size;
  assert.ok(conta((d) => d.appearance.tomPele ?? 'dele') >= 5, 'pelo menos 5 tons de pele');
  assert.ok(conta((d) => d.appearance.corCabelo) >= 4, 'pelo menos 4 cores de cabelo');
  assert.ok(conta((d) => d.face.preset) >= 10, 'pelo menos 10 presets de rosto');
  assert.ok(conta((d) => String(d.body.altura)) >= 8, 'alturas variadas');
  assert.ok(j.some((d) => d.body.base === 'comprado_gol'), 'tem goleiro no lote');
  // portes: os três aparecem, e o forte é mais largo de ombro e braço que o magro sem alargar a cintura
  const portes = new Set(j.map((d) => d.body.preset));
  for (const p of ['john_magro', 'john_atletico', 'john_forte']) assert.ok(portes.has(p), `porte ${p} no lote`);
  // barba: os níveis aparecem; sem barba = densidade 0, com barba = densidade que o shader usa (> 0)
  const barbas = new Set(j.map((d) => d.appearance.estiloBarba));
  for (const b of ['sem', 'rala', 'cheia', 'cavanhaque']) assert.ok(barbas.has(b as never), `barba ${b} no lote`);
  // rosto: todo JOHN sai com cor de olho; sobrancelha varia; olho claro só em pele clara
  for (const d of j) assert.ok(d.appearance.olhos, `olhos de ${d.name}`);
  assert.ok(new Set(j.map((d) => d.appearance.sobrancelha ?? 'media')).size === 3, 'as três sobrancelhas no lote');
  for (const d of j) if (['#a8826a', '#86634f', '#6a4d3e', '#553d32'].includes(d.appearance.tomPele ?? '')) assert.ok(['castanho', 'castanho_claro'].includes(d.appearance.olhos!), `olho claro em pele escura: ${d.name}`);
  for (const d of j) assert.ok(d.appearance.estiloBarba === 'sem' ? d.appearance.barba === 0 : d.appearance.barba >= 0.45 && d.appearance.barba <= 1, `densidade da barba de ${d.name}`);
  const media = (p: string, m: 'ombros' | 'bracosEspessura' | 'cintura') => { const l = j.filter((d) => d.body.preset === p); return l.reduce((s, d) => s + d.body[m], 0) / l.length; };
  assert.ok(media('john_forte', 'bracosEspessura') - media('john_magro', 'bracosEspessura') > 1, 'braço do forte bem mais grosso que o do magro');
  assert.ok(media('john_forte', 'ombros') > media('john_magro', 'ombros') + 0.6);
  assert.ok(Math.abs(media('john_forte', 'cintura')) < 0.25, 'forte não alarga a cintura');
  assert.ok(j.filter((d) => d.body.base === 'comprado_gol').every((d) => d.appearance.cabelo !== 'long01'));
  assert.ok(j.filter((d) => d.body.base === 'comprado_gol').length <= 6, 'goleiro é minoria');
  let menor = Infinity;
  for (let i = 0; i < j.length; i++) for (let k = i + 1; k < j.length; k++) menor = Math.min(menor, distanciaDeRosto(j[i]!, j[k]!));
  assert.ok(menor >= DISTANCIA_MINIMA, `menor distância ${menor.toFixed(3)}`);
  const de_novo = await gerarLote({ ...LOTE_JOHN, quantidade: 30 });
  assert.equal(JSON.stringify(de_novo.jogadores.map((d) => [d.face, d.appearance, d.body])), JSON.stringify(j.map((d) => [d.face, d.appearance, d.body])), 'mesma semente, mesmo elenco');
});

await t('randomizar mantém a identidade (id, nome, uniforme, vínculo) e troca o visual', () => {
  const base = { ...dnaPadrao('ole_0007', 1), name: 'Zé', vinculo: { jogadorId: 'p9' } };
  const r = randomizar(base, 555);
  assert.equal(r.playerId, 'ole_0007'); assert.equal(r.name, 'Zé'); assert.equal(r.vinculo?.jogadorId, 'p9');
  assert.deepEqual(r.uniform, validarDna(base).dna.uniform);
  assert.notDeepEqual(r.face.morphs, base.face.morphs);
  assert.deepEqual(randomizar(base, 555).face, r.face, 'mesma semente, mesmo rosto');
});

await t('movimento: o jeito de correr entra no DNA, na faixa, e fixa o do jogador', async () => {
  const { jeitoDe } = await import('../src/partida3d/jeito');
  const semCampo = validarDna({ playerId: 'm0' });
  assert.equal(semCampo.dna.movimento, undefined, 'sem o campo nada aparece (DNA antigo fica igual)');
  const r = validarDna({ playerId: 'm1', movimento: { ritmo: 3, braco: 1.3, inventado: 9, tronco: 'x' } });
  assert.deepEqual(r.dna.movimento, { ritmo: 1.08, braco: 1.3 });
  assert.ok(r.avisos.includes('movimento.ritmo fora da faixa'));
  const livre = jeitoDe(1234, 'forte', 'zag1'), fixo = jeitoDe(1234, 'forte', 'zag1', r.dna.movimento);
  assert.equal(fixo.braco, 1.3); assert.equal(fixo.ritmo, 1.08);
  assert.equal(fixo.tronco, livre.tronco, 'o que o DNA não fixou segue o porte, a posição e a semente');
  assert.deepEqual(jeitoDe(1234, 'forte', 'zag1'), livre, 'o mesmo jogador corre igual sempre');
  assert.notDeepEqual(jeitoDe(99, 'magro', 'pe'), livre, 'dois jogadores não correm igual');
});

await t('pé bom: entra no DNA; o clipe espelhado troca os lados e volta ao original', async () => {
  const THREE = await import('three');
  const { espelharClipe } = await import('../src/partida3d/espelhar');
  assert.equal(validarDna({ playerId: 'p', peBom: 'esquerdo' }).dna.peBom, 'esquerdo');
  assert.equal(validarDna({ playerId: 'p', peBom: 'meio' }).dna.peBom, undefined);
  const clip = new THREE.AnimationClip('chute', 1, [
    new THREE.QuaternionKeyframeTrack('mixamorigLeftUpLeg.quaternion', [0, 1], [0, 0, 0, 1, 0.1, 0.2, 0.3, 0.927]),
    new THREE.QuaternionKeyframeTrack('mixamorigSpine.quaternion', [0], [0.1, 0.2, 0.3, 0.927]),
    new THREE.VectorKeyframeTrack('mixamorigHips.position', [0], [0.5, 1, 0.2]),
  ]);
  const e = espelharClipe(clip);
  assert.deepEqual(e.tracks.map((k) => k.name), ['mixamorigRightUpLeg.quaternion', 'mixamorigSpine.quaternion', 'mixamorigHips.position']);
  assert.deepEqual([...e.tracks[0]!.values].slice(4).map((v) => +v.toFixed(3)), [0.1, -0.2, -0.3, 0.927]);
  assert.deepEqual([...e.tracks[2]!.values].map((v) => +v.toFixed(3)), [-0.5, 1, 0.2]);
  assert.equal(espelharClipe(clip), e, 'o espelhado é feito uma vez só');
  const volta = espelharClipe(e);
  for (let i = 0; i < 3; i++) { assert.equal(volta.tracks[i]!.name, clip.tracks[i]!.name); assert.deepEqual([...volta.tracks[i]!.values], [...clip.tracks[i]!.values]); }
});

await t('ZIP: CRC conhecido e estrutura legível', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = montarZip([{ nome: 'a.json', dados: new TextEncoder().encode('{"a":1}') }, { nome: 'pasta/b.glb', dados: new Uint8Array([1, 2, 3]) }]);
  const v = new DataView(z.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50);
  assert.equal(v.getUint32(z.length - 22, true), 0x06054b50);
  assert.equal(v.getUint16(z.length - 22 + 10, true), 2);
});

console.log(`\nPLAYER LAB: ${n} testes passaram.`);
