/**
 * LIGA GLOBAL — presença, pausa e ausência. npm run test:liga-global-presenca
 */
import { readFileSync } from 'node:fs';
import { diaBrasilia, perdeNaVirada, registrarPresenca, viradaDoDia, type PresencaDoTime } from './ligaGlobalPresenca.js';

let ok = 0, falhas = 0;
function confere(cond: boolean, msg: string) {
  console.log(`  ${cond ? '✅' : '❌'} ${msg}`);
  if (cond) ok++; else falhas++;
}
const time = (p: Partial<PresencaDoTime> = {}): PresencaDoTime => ({
  presenca_dia: '2026-12-10', ausencia_aplicada_ate: null, pausado_desde: null, points: 30, perdidos_por_ausencia: 0, ...p,
});

console.log('\n🧾 Cópia do Deno idêntica');
const a = readFileSync(new URL('./ligaGlobalPresenca.ts', import.meta.url), 'utf8');
const b = readFileSync(new URL('../../../supabase/functions/global-league-tick/_presenca.ts', import.meta.url), 'utf8');
confere(a === b, 'supabase/functions/global-league-tick/_presenca.ts == server/src/lib/ligaGlobalPresenca.ts');

console.log('\n🕛 Virada do dia');
confere(diaBrasilia(Date.parse('2026-12-11T02:59:00Z')) === '2026-12-10', '23:59 de Brasília ainda é o mesmo dia');
const v0 = viradaDoDia(time(), '2026-12-11');
confere(!v0.mudou && v0.perda === 0 && v0.novo.pausado_desde === null, 'entrou ontem: nada muda, segue jogando');
const v1 = viradaDoDia(time(), '2026-12-12');
confere(v1.perda === 3 && v1.novo.pausado_desde === '2026-12-11' && v1.novo.points === 27, `1 dia fora: −3 e pausa (${v1.perda})`);
const v1b = viradaDoDia({ ...time(), ...v1.novo }, '2026-12-12');
confere(!v1b.mudou && v1b.perda === 0, 'a mesma virada duas vezes não cobra de novo');
const v2 = viradaDoDia({ ...time(), ...v1.novo }, '2026-12-13');
confere(v2.perda === 6 && v2.novo.points === 21, `2º dia seguido fora: −6 (${v2.perda})`);
const pulou = viradaDoDia(time(), '2026-12-14');
confere(pulou.perda === 3 + 6 + 9 && pulou.novo.ausencia_aplicada_ate === '2026-12-13', `tick parado 3 dias: cobra os 3 de uma vez (${pulou.perda})`);
const zero = viradaDoDia(time({ points: 5 }), '2026-12-14');
confere(zero.novo.points === 0 && zero.perda === 5, 'nunca abaixo de 0');

console.log('\n🔁 Reativar = abrir e ganhar');
const pausado = { ...time(), ...v2.novo };
const abriu = registrarPresenca(pausado, '2026-12-13', false);
confere(abriu.presenca_dia === '2026-12-13' && abriu.pausado_desde === '2026-12-11', 'abriu sem ganhar: presença conta, time segue pausado');
const v3 = viradaDoDia({ ...pausado, ...abriu }, '2026-12-14');
confere(v3.perda === 0 && v3.novo.pausado_desde === '2026-12-11', 'entrou no dia: não perde, mas segue pausado até ganhar');
const ganhou = registrarPresenca(pausado, '2026-12-13', true);
confere(ganhou.pausado_desde === null, 'ganhou 1 partida: reativado');
confere(perdeNaVirada(time(), '2026-12-10') === 0 && perdeNaVirada(time(), '2026-12-12') === 6, 'aviso: quanto perde à meia-noite');

console.log(`\n${falhas ? '🔴' : '🟢'} ${ok} passaram, ${falhas} falharam`);
if (falhas) process.exit(1);
