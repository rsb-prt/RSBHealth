import type { ISODate } from './dates';

export interface ExamIndicator {
  id: string;
  profileId: string;
  nome: string;
  grupo: string;
  unidade: string | null;
  ref_min: number | null;
  ref_max: number | null;
  ref_texto: string | null;
}

export interface ExamResult {
  id: string;
  profileId: string;
  indicador: string;
  data: ISODate;
  valor: number;
  /** Faixa do laudo daquele exame (muda entre laboratórios). */
  ref_min: number | null;
  ref_max: number | null;
  laboratorio?: string;
  obs?: string;
}

export interface ExamImportFile {
  versao: number;
  indicadores: Omit<ExamIndicator, 'profileId'>[];
  resultados: { indicador: string; data: ISODate; valor: number; ref_min?: number | null; ref_max?: number | null; laboratorio?: string; obs?: string }[];
}

export type RangeStatus = 'abaixo' | 'normal' | 'acima' | 'sem faixa';

export function rangeStatus(v: number, min: number | null, max: number | null): RangeStatus {
  if (min == null && max == null) return 'sem faixa';
  if (min != null && v < min) return 'abaixo';
  if (max != null && v > max) return 'acima';
  return 'normal';
}

/** Valida o arquivo e devolve erros legíveis. */
export function validateExamFile(x: unknown): { ok: true; file: ExamImportFile } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const f = x as ExamImportFile;
  if (!f || typeof f !== 'object') return { ok: false, errors: ['Arquivo vazio ou inválido.'] };
  if (!Array.isArray(f.indicadores)) errors.push('Falta a lista "indicadores".');
  if (!Array.isArray(f.resultados)) errors.push('Falta a lista "resultados".');
  if (errors.length) return { ok: false, errors };
  const ids = new Set<string>();
  f.indicadores.forEach((i, n) => {
    if (!i.id || !i.nome) errors.push(`Indicador ${n + 1}: falta id ou nome.`);
    if (ids.has(i.id)) errors.push(`Indicador repetido: ${i.id}.`);
    ids.add(i.id);
  });
  f.resultados.forEach((r, n) => {
    if (!ids.has(r.indicador)) errors.push(`Resultado ${n + 1}: indicador desconhecido "${r.indicador}".`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) errors.push(`Resultado ${n + 1}: data inválida "${r.data}".`);
    if (typeof r.valor !== 'number' || !Number.isFinite(r.valor)) errors.push(`Resultado ${n + 1}: valor não numérico.`);
  });
  return errors.length ? { ok: false, errors: errors.slice(0, 20) } : { ok: true, file: f };
}

/** Variação percentual entre os dois últimos resultados, se grande. */
export function bigChange(results: { data: ISODate; valor: number }[], threshold = 0.2): number | null {
  const s = [...results].sort((a, b) => a.data.localeCompare(b.data));
  if (s.length < 2) return null;
  const a = s[s.length - 2].valor, b = s[s.length - 1].valor;
  if (a === 0) return null;
  const ch = (b - a) / Math.abs(a);
  return Math.abs(ch) >= threshold ? ch : null;
}
