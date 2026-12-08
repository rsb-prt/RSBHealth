import type { ISODate } from './dates';
import { round } from './nutrients';

/** Um dia agregado do Apple Health. Campos ausentes = sem dado no dia. */
export interface DailyHealth {
  date: ISODate;
  weight?: number;
  fatPct?: number;
  leanMass?: number;
  activeKcal?: number;
  basalKcal?: number;
  restingHr?: number;
  hrv?: number;
  steps?: number;
  sleepMin?: number;
  deepMin?: number;
  remMin?: number;
  waistCm?: number;
}

type SumMetric = 'activeKcal' | 'basalKcal' | 'steps';
type FirstMetric = 'weight' | 'fatPct' | 'leanMass' | 'waistCm';
type MeanMetric = 'restingHr' | 'hrv';

const SUM: Record<string, SumMetric> = {
  HKQuantityTypeIdentifierActiveEnergyBurned: 'activeKcal',
  HKQuantityTypeIdentifierBasalEnergyBurned: 'basalKcal',
  HKQuantityTypeIdentifierStepCount: 'steps'
};
const FIRST: Record<string, FirstMetric> = {
  HKQuantityTypeIdentifierBodyMass: 'weight',
  HKQuantityTypeIdentifierBodyFatPercentage: 'fatPct',
  HKQuantityTypeIdentifierLeanBodyMass: 'leanMass',
  HKQuantityTypeIdentifierWaistCircumference: 'waistCm'
};
const MEAN: Record<string, MeanMetric> = {
  HKQuantityTypeIdentifierRestingHeartRate: 'restingHr',
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: 'hrv'
};
const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';
const ASLEEP = new Set([
  'HKCategoryValueSleepAnalysisAsleep',
  'HKCategoryValueSleepAnalysisAsleepUnspecified',
  'HKCategoryValueSleepAnalysisAsleepCore',
  'HKCategoryValueSleepAnalysisAsleepDeep',
  'HKCategoryValueSleepAnalysisAsleepREM'
]);

/** "2024-03-01 07:12:00 -0300" -> milissegundos UTC */
export function parseHealthDate(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s.trim());
  if (!m) return Date.parse(s);
  const [, y, mo, d, h, mi, se, sign, oh, om] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
  const off = (+oh * 60 + +om) * (sign === '+' ? 1 : -1);
  return utc - off * 60000;
}

function convert(type: string, unit: string, value: number): number {
  if (type.endsWith('BodyMass') || type.endsWith('LeanBodyMass')) {
    if (unit === 'lb') return value * 0.45359237;
    if (unit === 'g') return value / 1000;
    return value;
  }
  if (type.endsWith('BodyFatPercentage')) return value <= 1 ? value * 100 : value;
  if (type.endsWith('EnergyBurned') && unit === 'kJ') return value / 4.184;
  if (type.endsWith('WaistCircumference')) {
    if (unit === 'in') return value * 2.54;
    if (unit === 'm') return value * 100;
    if (unit === 'mm') return value / 10;
  }
  return value;
}

const ATTR = /(\w+)="([^"]*)"/g;
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR.exec(tag))) out[m[1]] = m[2];
  return out;
}

/**
 * Lê o export.xml do Apple Health em pedaços (streaming) e agrega por dia.
 * Somas (energia, passos) e sono: por fonte, ficando a fonte de maior total do dia,
 * para não contar iPhone e Watch em dobro. Peso e gordura: primeira medida do dia.
 */
export class HealthAggregator {
  private buf = '';
  private since: ISODate | null;
  records = 0;
  private sums = new Map<string, Map<string, number>>(); // date|metric -> source -> total
  private firsts = new Map<string, { t: string; v: number }>(); // date|metric
  private means = new Map<string, { s: number; n: number }>();
  private sleep = new Map<string, Map<string, { total: number; deep: number; rem: number }>>(); // date -> source

  constructor(opts: { since?: ISODate | null } = {}) {
    this.since = opts.since ?? null;
  }

  feed(chunk: string): void {
    this.buf += chunk;
    let last = 0;
    const re = /<Record\s([^>]*)>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.buf))) {
      last = re.lastIndex;
      const body = m[1];
      if (!body.includes('HKQuantityTypeIdentifier') && !body.includes(SLEEP)) continue;
      this.handle(attrs(body));
    }
    // Guarda só o trecho que pode conter um <Record incompleto.
    const tail = this.buf.slice(last);
    const open = tail.lastIndexOf('<Record');
    this.buf = open >= 0 ? tail.slice(open) : tail.slice(-8);
  }

  private handle(a: Record<string, string>): void {
    const type = a.type;
    if (!type || !a.startDate) return;
    const isSleep = type === SLEEP;
    const dateSrc = isSleep ? a.endDate ?? a.startDate : a.startDate;
    const date = dateSrc.slice(0, 10);
    if (this.since && date < this.since) return;
    const source = a.sourceName ?? '';
    this.records++;

    if (isSleep) {
      if (!ASLEEP.has(a.value)) return;
      const min = (parseHealthDate(a.endDate) - parseHealthDate(a.startDate)) / 60000;
      if (!(min > 0)) return;
      let bySrc = this.sleep.get(date);
      if (!bySrc) this.sleep.set(date, (bySrc = new Map()));
      const s = bySrc.get(source) ?? { total: 0, deep: 0, rem: 0 };
      s.total += min;
      if (a.value.endsWith('Deep')) s.deep += min;
      if (a.value.endsWith('REM')) s.rem += min;
      bySrc.set(source, s);
      return;
    }

    const raw = parseFloat(a.value);
    if (!Number.isFinite(raw)) return;
    const value = convert(type, a.unit ?? '', raw);

    const sumKey = SUM[type];
    if (sumKey) {
      const k = date + '|' + sumKey;
      let bySrc = this.sums.get(k);
      if (!bySrc) this.sums.set(k, (bySrc = new Map()));
      bySrc.set(source, (bySrc.get(source) ?? 0) + value);
      return;
    }
    const firstKey = FIRST[type];
    if (firstKey) {
      const k = date + '|' + firstKey;
      const t = a.startDate.slice(11, 19);
      const cur = this.firsts.get(k);
      if (!cur || t < cur.t) this.firsts.set(k, { t, v: value });
      return;
    }
    const meanKey = MEAN[type];
    if (meanKey) {
      const k = date + '|' + meanKey;
      const cur = this.means.get(k) ?? { s: 0, n: 0 };
      cur.s += value; cur.n++;
      this.means.set(k, cur);
    }
  }

  finish(): DailyHealth[] {
    const days = new Map<ISODate, DailyHealth>();
    const day = (d: ISODate) => {
      let x = days.get(d);
      if (!x) days.set(d, (x = { date: d }));
      return x;
    };
    for (const [k, bySrc] of this.sums) {
      const [d, metric] = k.split('|') as [ISODate, SumMetric];
      day(d)[metric] = round(Math.max(...bySrc.values()), metric === 'steps' ? 0 : 0);
    }
    for (const [k, v] of this.firsts) {
      const [d, metric] = k.split('|') as [ISODate, FirstMetric];
      day(d)[metric] = round(v.v, metric === 'fatPct' ? 1 : 2);
    }
    for (const [k, v] of this.means) {
      const [d, metric] = k.split('|') as [ISODate, MeanMetric];
      day(d)[metric] = round(v.s / v.n, 1);
    }
    for (const [d, bySrc] of this.sleep) {
      let best = { total: 0, deep: 0, rem: 0 };
      for (const s of bySrc.values()) if (s.total > best.total) best = s;
      const x = day(d);
      x.sleepMin = round(best.total);
      if (best.deep) x.deepMin = round(best.deep);
      if (best.rem) x.remMin = round(best.rem);
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
}
