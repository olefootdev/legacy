/**
 * RÉGUA DO 3D NA PARTIDA — Etapa 0 do roadmap. Roda DENTRO da página da partida (sem Playwright no projeto):
 * abra /dev/partida-inteira, apite o jogo e cole isto no console (ou mande pelo javascript do navegador do app).
 * Ela anota quadro a quadro e, chamando `__regua3d.relatorio()`, devolve:
 *   - % do tempo com o 3D em cena e quantas vezes ele entrou;
 *   - tempo de quadro P50/P95 e % acima de 33 ms (o teto do celular);
 *   - velocidade da bola no campo (P95, m/s de jogo) e saltos sem voo nem corte (teletransporte de verdade);
 *   - erros no console desde o início (contados por `console.error`);
 *   - MOMENTOS: cada lance que devia virar 3D (gol, pênalti, decisivo, extra escolhido) e se o 3D entrou em até 4 s.
 * A bola e o 3D são amostrados por RELÓGIO (a cada 50 ms): o painel do app limita o requestAnimationFrame quando está
 * escondido, e a amostra por quadro parava. O tempo de quadro só vale numa aba de verdade, visível (o painel trava em ~30 Hz).
 */
(() => {
  const R = { quadros: 0, em3d: 0, entradas: 0, ms: [], vel: [], saltos: 0, erros: 0, ini: performance.now(), t0: null, min0: null };
  /** chave do momento → { pedido em (ms), entrou: bool } */
  const momentos = new Map();
  const chave = (e) => `${e.minute}|${e.kind}|${e.actor_id ?? ''}`;
  const errOrig = console.error;
  console.error = (...a) => { R.erros++; errOrig.apply(console, a); };
  let ant = null, antes = performance.now(), dentro = false;
  const amostra = () => {
    const agora = performance.now();
    const P = window.__partida;
    if (P) {
      const co = P.co, q = P.canal.ultimo();
      if (R.t0 === null) { R.t0 = co.t; R.min0 = q?.minuto ?? 0; }
      R.quadros++;
      const e3 = !!P.em3d();
      if (e3) R.em3d++;
      if (e3 && !dentro) R.entradas++;
      const u = q;
      const ev = u?.gol ? { k: u.gol.chave } : u?.lance ? { k: chave(u.lance), quer: (P.extras3d && P.extras3d.has(chave(u.lance))) || u.lance.decisivo || u.lance.penalti } : null;
      if (ev && (u.gol || ev.quer) && !momentos.has(ev.k)) momentos.set(ev.k, { em: agora, entrou: false, minuto: u.minuto });
      for (const m of momentos.values()) if (!m.entrou && e3 && agora - m.em < 4000) m.entrou = true;
      dentro = e3;
      if (ant && co.t > ant.t) {
        const d = Math.hypot(co.bola.x - ant.x, co.bola.z - ant.z), dt = co.t - ant.t, v = d / dt;
        if (co.corteEm === ant.corte && !co.festa && d > 0.02) {
          R.vel.push(v);
          if (v > 60 && !co.voo) R.saltos++;
        }
      }
      ant = { x: co.bola.x, z: co.bola.z, t: co.t, corte: co.corteEm };
    }
    void agora;
  };
  setInterval(amostra, 50);
  const quadro = (agora) => { R.ms.push(agora - antes); antes = agora; requestAnimationFrame(quadro); };
  requestAnimationFrame(quadro);
  const pc = (v, q) => { const o = [...v].sort((a, b) => a - b); return o.length ? o[Math.min(o.length - 1, Math.floor(q * o.length))] : NaN; };
  window.__regua3d = {
    relatorio() {
      const P = window.__partida, q = P?.canal.ultimo();
      return {
        minuto: q?.minuto, fase: q?.fase, segundosReais: Math.round((performance.now() - R.ini) / 1000),
        quadros: R.quadros, em3d_pct: +(100 * R.em3d / Math.max(1, R.quadros)).toFixed(1), entradas3d: R.entradas,
        quadro_p50_ms: +pc(R.ms, 0.5).toFixed(1), quadro_p95_ms: +pc(R.ms, 0.95).toFixed(1),
        acima33_pct: +(100 * R.ms.filter((m) => m > 33).length / Math.max(1, R.ms.length)).toFixed(1),
        bola_p95_ms: +pc(R.vel, 0.95).toFixed(1), teleportes: R.saltos, erros_console: R.erros,
        momentos_pedidos: momentos.size, momentos_em3d: [...momentos.values()].filter((m) => m.entrou).length,
        momentos_perdidos: [...momentos.entries()].filter(([, m]) => !m.entrou).map(([k]) => k),
      };
    },
  };
  return 'régua 3D ligada';
})();
