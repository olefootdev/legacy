/** Peças de interface do Player Lab (DS 2027: asfalto, concreto, papel; amarelo só onde se age). */
import { useId, type ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Botao({ children, onClick, tom = 'neutro', disabled, title, className }: { children: ReactNode; onClick?: () => void; tom?: 'acao' | 'neutro' | 'perigo' | 'fantasma'; disabled?: boolean; title?: string; className?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={title}
      className={cx('inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-semibold tracking-tight transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        tom === 'acao' && 'bg-rua text-black hover:brightness-95', tom === 'neutro' && 'bg-concreto text-papel hover:bg-linha',
        tom === 'perigo' && 'bg-concreto text-[#ff8f7a] hover:bg-linha', tom === 'fantasma' && 'text-suave hover:bg-concreto hover:text-papel', className)}>
      {children}
    </button>
  );
}

export function Chip({ children, ativo, onClick, title }: { children: ReactNode; ativo?: boolean; onClick?: () => void; title?: string }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={ativo}
      className={cx('h-8 shrink-0 rounded-full px-3 text-[12px] font-medium transition-colors', ativo ? 'bg-rua text-black' : 'bg-concreto text-suave hover:text-papel')}>
      {children}
    </button>
  );
}

export function Secao({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mudo">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  );
}

/** Slider de −1 a +1 (ou outra faixa), com o valor no canto e duplo clique pra zerar. */
export function Deslizador({ rotulo, valor, onChange, min = -1, max = 1, passo = 0.01, esq, dir, formato, neutro = 0 }: {
  rotulo: string; valor: number; onChange: (v: number) => void; min?: number; max?: number; passo?: number; esq?: string; dir?: string; formato?: (v: number) => string; neutro?: number;
}) {
  const id = useId();
  const mexido = Math.abs(valor - neutro) > 1e-3;
  return (
    <div className="mb-3">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={cx('text-[13px]', mexido ? 'text-papel' : 'text-suave')}>{rotulo}</label>
        <button type="button" onClick={() => onChange(neutro)} title="Voltar ao neutro" className={cx('font-mono text-[11px] tabular-nums', mexido ? 'text-rua' : 'text-fio')}>
          {formato ? formato(valor) : (valor > 0 ? '+' : '') + valor.toFixed(2)}
        </button>
      </div>
      <input id={id} type="range" min={min} max={max} step={passo} value={valor} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(neutro)}
        className="pl-range h-6 w-full cursor-pointer" />
      {(esq || dir) && <div className="-mt-0.5 flex justify-between text-[10px] text-fio"><span>{esq}</span><span>{dir}</span></div>}
    </div>
  );
}

export function Cor({ rotulo, valor, onChange, opcional }: { rotulo: string; valor?: string; onChange: (v: string | undefined) => void; opcional?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <label htmlFor={id} className="text-[13px] text-suave">{rotulo}</label>
      <div className="flex items-center gap-2">
        {opcional && valor && <button type="button" onClick={() => onChange(undefined)} className="text-[11px] text-fio hover:text-papel">limpar</button>}
        <span className="font-mono text-[11px] text-fio">{valor ?? '—'}</span>
        <input id={id} type="color" value={valor ?? '#888888'} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-linha bg-transparent p-0.5" />
      </div>
    </div>
  );
}

export function Campo({ rotulo, valor, onChange, max, placeholder, tipo = 'text' }: { rotulo: string; valor: string; onChange: (v: string) => void; max?: number; placeholder?: string; tipo?: 'text' | 'number' }) {
  const id = useId();
  return (
    <div className="mb-3">
      <label htmlFor={id} className="mb-1 block text-[12px] text-mudo">{rotulo}</label>
      <input id={id} type={tipo} value={valor} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-linha bg-black/40 px-3 text-[14px] text-papel outline-none placeholder:text-fio focus:border-rua" />
    </div>
  );
}

export function Grade({ children, colunas = 3 }: { children: ReactNode; colunas?: 2 | 3 | 4 }) {
  return <div className={cx('grid gap-1.5', colunas === 2 ? 'grid-cols-2' : colunas === 4 ? 'grid-cols-4' : 'grid-cols-3')}>{children}</div>;
}

export function Opcao({ children, ativo, onClick, sub }: { children: ReactNode; ativo?: boolean; onClick?: () => void; sub?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo}
      className={cx('min-h-11 rounded-md border px-2 py-1.5 text-left text-[12px] leading-tight transition-colors', ativo ? 'border-rua bg-rua/10 text-papel' : 'border-linha bg-black/30 text-suave hover:border-fio hover:text-papel')}>
      <span className="block font-medium">{children}</span>
      {sub && <span className="block text-[10px] text-fio">{sub}</span>}
    </button>
  );
}

const ROTULO_STATUS: Record<string, [string, string]> = {
  draft: ['Rascunho', 'text-mudo border-linha'], processing: ['Processando', 'text-suave border-fio'], needs_review: ['Em revisão', 'text-[#e8c66a] border-[#6b5a25]'],
  approved: ['Aprovado', 'text-[#8fd694] border-[#2f5a33]'], rejected: ['Reprovado', 'text-[#ff8f7a] border-[#6a2e25]'], exported: ['Exportado', 'text-rua border-[#6b6610]'],
};
export function Selo({ status }: { status: string }) {
  const [t, c] = ROTULO_STATUS[status] ?? [status, 'text-mudo border-linha'];
  return <span className={cx('inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', c)}>{t}</span>;
}
export const rotuloDoStatus = (s: string) => ROTULO_STATUS[s]?.[0] ?? s;
