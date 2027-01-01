/** Lenda eterna (src/data/eternas.ts): fica em Lendas, não se vende em lugar nenhum. */
import { ehLendaEterna } from '../src/data/eternas';
import { LEGENDS_BY_SLUG } from '../src/data/legends';
import { naoSaiDoClube } from '../src/onboarding/sorteioFundacao';
import { readFileSync } from 'node:fs';
let mal = 0;
const confere = (n: string, ok: boolean) => { console.log(`  ${ok ? '✅' : '❌'} ${n}`); if (!ok) mal++; };
const carta = (id: string) => ({ id }) as never;
confere('as três cartas dele são eternas', ['revelacao', 'consolidacao', 'expansao'].every((f) => ehLendaEterna(`legacy-palhinha-${f}`)));
confere('as outras lendas seguem no mercado', !ehLendaEterna('legacy-adauto-revelacao') && !ehLendaEterna('genesis-1'));
confere('a carta não sai do clube de quem tem', naoSaiDoClube(carta('legacy-palhinha-revelacao')) && !naoSaiDoClube(carta('legacy-adauto-revelacao')));
const srv = readFileSync('server/src/routes/squadMarket.ts', 'utf8');
confere('o servidor recusa revender e emprestar', /\^legacy-\(palhinha\|lugano\)-/.test(srv));
confere('a página dele é homenagem, com os anos', LEGENDS_BY_SLUG.palhinha?.eterno?.nasceu === 1967 && LEGENDS_BY_SLUG.palhinha.eterno.partiu === 2026);
confere('toda página de quem partiu está fora do mercado', Object.values(LEGENDS_BY_SLUG).every((l) => !!l.eterno === ehLendaEterna(l.slug)));
console.log(mal ? `\n❌ ${mal}` : '\n✅ lendas eternas: tudo certo');
process.exit(mal ? 1 : 0);
