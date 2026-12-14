import { addDays, dateRange, diffDays, type ISODate } from './dates';
import { round } from './nutrients';

/** Energia de 1 kg de variação de peso corporal (aproximação da literatura). */
export const KCAL_PER_KG = 7700;

export type Sex = 'M' | 'F';

/** Peso usado só enquanto não há nenhuma pesagem (média aproximada de adultos no Brasil). */
export const pesoPadrao = (sex: Sex) => (sex === 'F' ? 65 : 80);

export interface BodyProfile {
  sex: Sex;
  age: number;
  heightCm: number;
  /** Fator de atividade para a estimativa inicial (1,2 sedentário a 1,9 muito ativo). */
  activityFactor: number;
}

export interface DayPoint {
  date: ISODate;
  weight?: number | null;
  fatPct?: number | null;
  activeKcal?: number | null;
  basalKcal?: number | null;
  /** Ingestão registrada no dia. */
  intakeKcal?: number | null;
  /** Dia com registro alimentar completo (só esses entram no cálculo). */
  complete?: boolean;
}

/** Metabolismo basal por Mifflin-St Jeor. */
export function mifflin(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'M' ? 5 : -161);
}

/** Metabolismo basal por Katch-McArdle (usa massa magra). */
export function katchMcArdle(leanKg: number): number {
  return 370 + 21.6 * leanKg;
}

/**
 * Peso de tendência: média móvel exponencial do peso diário.
 * Dias sem pesagem mantêm a tendência anterior. Retorna um ponto por dia do intervalo.
 */
export function trendWeights(days: DayPoint[], alpha = 0.1): { date: ISODate; raw: number | null; trend: number | null }[] {
  const withW = days.filter((d) => d.weight != null).sort((a, b) => a.date.localeCompare(b.date));
  if (!withW.length) return [];
  const byDate = new Map(withW.map((d) => [d.date, d.weight as number]));
  const all = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const first = withW[0].date;
  const last = all[all.length - 1].date;
  let trend: number | null = null;
  const out: { date: ISODate; raw: number | null; trend: number | null }[] = [];
  for (const date of dateRange(first, last)) {
    const raw = byDate.get(date) ?? null;
    if (raw != null) trend = trend == null ? raw : trend + alpha * (raw - trend);
    out.push({ date, raw, trend: trend == null ? null : round(trend, 2) });
  }
  return out;
}

export interface TdeeEstimate {
  tdee: number;
  method: 'adaptativo' | 'fórmula';
  bmr: number;
  /** Média de energia ativa + basal do Apple Watch na janela, só como referência. */
  watchAvg: number | null;
  completeDays: number;
  windowDays: number;
  /** Variação do peso de tendência na janela (kg). */
  trendDelta: number | null;
  avgIntake: number | null;
}

export interface TdeeOptions {
  /** Último dia considerado (normalmente ontem). */
  end: ISODate;
  windowDays?: number;
  minCompleteDays?: number;
}

/**
 * Gasto diário (TDEE). Com dados suficientes, vem do balanço real:
 * ingestão média dos dias completos menos a variação do peso de tendência em energia.
 * Sem dados, usa o basal por fórmula vezes o fator de atividade.
 */
export function estimateTdee(days: DayPoint[], body: BodyProfile, opts: TdeeOptions): TdeeEstimate {
  const windowDays = opts.windowDays ?? 21;
  const minComplete = opts.minCompleteDays ?? Math.ceil(windowDays * 0.6);
  const start = addDays(opts.end, -(windowDays - 1));
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const upToEnd = sorted.filter((d) => d.date <= opts.end);
  const inWindow = upToEnd.filter((d) => d.date >= start);

  // Basal: Katch-McArdle se houver % de gordura recente, senão Mifflin.
  const lastW = [...upToEnd].reverse().find((d) => d.weight != null);
  const lastF = [...upToEnd].reverse().find((d) => d.fatPct != null);
  const weight = lastW?.weight ?? pesoPadrao(body.sex);
  const bmr = lastF?.fatPct != null
    ? katchMcArdle(weight * (1 - lastF.fatPct / 100))
    : mifflin(body.sex, weight, body.heightCm, body.age);

  const watch = inWindow.filter((d) => d.activeKcal != null && d.basalKcal != null);
  const watchAvg = watch.length >= 3 ? round(watch.reduce((s, d) => s + d.activeKcal! + d.basalKcal!, 0) / watch.length) : null;

  const complete = inWindow.filter((d) => d.complete && d.intakeKcal != null);
  const trend = trendWeights(upToEnd);
  const tStart = trend.find((t) => t.date === start)?.trend ?? null;
  const tEnd = trend.find((t) => t.date === opts.end)?.trend ?? null;
  const weighIns = inWindow.filter((d) => d.weight != null).length;

  if (complete.length >= minComplete && tStart != null && tEnd != null && weighIns >= windowDays / 3) {
    const avgIntake = complete.reduce((s, d) => s + d.intakeKcal!, 0) / complete.length;
    const span = diffDays(start, opts.end);
    const delta = tEnd - tStart;
    const tdee = avgIntake - (delta * KCAL_PER_KG) / span;
    return {
      tdee: round(tdee), method: 'adaptativo', bmr: round(bmr), watchAvg,
      completeDays: complete.length, windowDays, trendDelta: round(delta, 2), avgIntake: round(avgIntake)
    };
  }
  return {
    tdee: round(bmr * body.activityFactor), method: 'fórmula', bmr: round(bmr), watchAvg,
    completeDays: complete.length, windowDays, trendDelta: tStart != null && tEnd != null ? round(tEnd - tStart, 2) : null, avgIntake: null
  };
}

export interface TargetInput {
  tdee: number;
  bmr: number;
  weight: number;
  sex: Sex;
  /** Perda desejada em % do peso por semana (0,5 a 0,7 recomendado). */
  ratePctPerWeek: number;
  /** Meta da semana anterior, para limitar a oscilação. */
  previous?: number | null;
  maxWeeklyChange?: number;
}

export interface Target {
  kcal: number;
  deficit: number;
  limitedBy: ('déficit máximo' | 'mínimo de segurança' | 'variação semanal')[];
}

/** Meta calórica: TDEE menos o déficit do ritmo escolhido, com limites de segurança. */
export function calorieTarget(i: TargetInput): Target {
  const limitedBy: Target['limitedBy'] = [];
  let deficit = (i.weight * (i.ratePctPerWeek / 100) * KCAL_PER_KG) / 7;
  const maxDeficit = i.tdee * 0.25;
  if (deficit > maxDeficit) { deficit = maxDeficit; limitedBy.push('déficit máximo'); }
  let kcal = i.tdee - deficit;
  const floor = Math.max(i.sex === 'M' ? 1500 : 1200, i.bmr);
  if (kcal < floor) { kcal = floor; limitedBy.push('mínimo de segurança'); }
  const maxChange = i.maxWeeklyChange ?? 150;
  if (i.previous != null && Math.abs(kcal - i.previous) > maxChange) {
    kcal = i.previous + Math.sign(kcal - i.previous) * maxChange;
    limitedBy.push('variação semanal');
  }
  kcal = Math.round(kcal / 10) * 10;
  return { kcal, deficit: round(i.tdee - kcal), limitedBy };
}
