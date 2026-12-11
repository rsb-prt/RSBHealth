import type { ISODate } from './dates';
import { round } from './nutrients';

/** Uma medida de pressão arterial (mmHg). Pulso em bpm, quando o aparelho mede. */
export interface BPReading {
  id: string;
  data: ISODate;
  /** "HH:MM", hora local da medida. */
  hora: string;
  sis: number;
  dia: number;
  pulso?: number | null;
  braco?: 'esquerdo' | 'direito' | null;
  posicao?: 'sentado' | 'deitado' | 'em pé' | null;
  obs?: string;
  fonte: 'manual' | 'health';
}

export interface BPClass { nivel: number; nome: string; pill: 'ok' | 'warn' | 'bad' }

/**
 * Classificação da Diretriz Brasileira de Hipertensão Arterial 2025 (SBC/SBH/SBN), medida de consultório.
 * Vale a pior das duas (sistólica ou diastólica).
 */
export const BP_CLASSES: (BPClass & { sis: number; dia: number })[] = [
  { nivel: 0, nome: 'Normal', pill: 'ok', sis: 0, dia: 0 },
  { nivel: 1, nome: 'Pré-hipertensão', pill: 'warn', sis: 120, dia: 80 },
  { nivel: 2, nome: 'Hipertensão estágio 1', pill: 'bad', sis: 140, dia: 90 },
  { nivel: 3, nome: 'Hipertensão estágio 2', pill: 'bad', sis: 160, dia: 100 },
  { nivel: 4, nome: 'Hipertensão estágio 3', pill: 'bad', sis: 180, dia: 110 }
];

export function classifyBP(sis: number, dia: number): BPClass {
  let c = BP_CLASSES[0];
  for (const x of BP_CLASSES) if (sis >= x.sis || dia >= x.dia) c = x;
  return { nivel: c.nivel, nome: c.nome, pill: c.pill };
}

/** Média das medidas em casa (MRPA/AMPA) a partir da qual a diretriz considera a pressão elevada. */
export const HOME_LIMIT = { sis: 130, dia: 80 };

/** Leituras válidas: sistólica maior que a diastólica e dentro do que um aparelho mede. */
export function validBP(sis: number, dia: number, pulso?: number | null): string | null {
  if (!Number.isFinite(sis) || !Number.isFinite(dia)) return 'Informe a sistólica e a diastólica.';
  if (sis < 60 || sis > 260) return 'Sistólica fora da faixa (60 a 260 mmHg).';
  if (dia < 30 || dia > 160) return 'Diastólica fora da faixa (30 a 160 mmHg).';
  if (dia >= sis) return 'A diastólica precisa ser menor que a sistólica.';
  if (pulso != null && (pulso < 25 || pulso > 230)) return 'Pulso fora da faixa (25 a 230 bpm).';
  return null;
}

export interface BPDay { date: ISODate; sis: number; dia: number; pulso: number | null; n: number }

/** Média por dia (várias medidas no mesmo dia viram um ponto). */
export function bpDaily(rs: Pick<BPReading, 'data' | 'sis' | 'dia' | 'pulso'>[]): BPDay[] {
  const by = new Map<ISODate, typeof rs>();
  for (const r of rs) by.set(r.data, [...(by.get(r.data) ?? []), r]);
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, xs]) => {
    const ps = xs.map((x) => x.pulso).filter((p): p is number => p != null);
    return {
      date,
      sis: round(xs.reduce((s, x) => s + x.sis, 0) / xs.length, 0),
      dia: round(xs.reduce((s, x) => s + x.dia, 0) / xs.length, 0),
      pulso: ps.length ? round(ps.reduce((a, b) => a + b, 0) / ps.length, 0) : null,
      n: xs.length
    };
  });
}

export interface BPSummary { n: number; sis: number; dia: number; pulso: number | null; pp: number; manha: { sis: number; dia: number } | null; noite: { sis: number; dia: number } | null }

/** Médias do período: geral, manhã (antes das 12h) e noite (a partir das 18h), e pressão de pulso. */
export function bpSummary(rs: Pick<BPReading, 'hora' | 'sis' | 'dia' | 'pulso'>[]): BPSummary | null {
  if (!rs.length) return null;
  const avg = (xs: typeof rs) => xs.length ? { sis: round(xs.reduce((s, x) => s + x.sis, 0) / xs.length, 0), dia: round(xs.reduce((s, x) => s + x.dia, 0) / xs.length, 0) } : null;
  const all = avg(rs)!;
  const ps = rs.map((x) => x.pulso).filter((p): p is number => p != null);
  return {
    n: rs.length,
    ...all,
    pulso: ps.length ? round(ps.reduce((a, b) => a + b, 0) / ps.length, 0) : null,
    pp: all.sis - all.dia,
    manha: avg(rs.filter((x) => x.hora < '12:00')),
    noite: avg(rs.filter((x) => x.hora >= '18:00'))
  };
}
