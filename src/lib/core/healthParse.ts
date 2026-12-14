import { addDays, type ISODate } from './dates';
import { round } from './nutrients';

/** Um dia agregado do Apple Health. Campos ausentes = sem dado no dia. */
export interface DailyHealth {
  date: ISODate;
  // Corpo
  weight?: number;
  fatPct?: number;
  leanMass?: number;
  waistCm?: number;
  heightCm?: number;
  bmi?: number;
  bodyTempC?: number;
  /** Temperatura do pulso durante o sono (valor absoluto, °C), atribuída à noite. */
  wristTempC?: number;
  // Energia e coração
  activeKcal?: number;
  basalKcal?: number;
  restingHr?: number;
  hrv?: number;
  /** Recuperação cardíaca: queda da FC 1 minuto após o treino (bpm). */
  hrRecovery?: number;
  vo2max?: number;
  // Atividade
  steps?: number;
  distanceKm?: number;
  cycleKm?: number;
  swimM?: number;
  flights?: number;
  exerciseMin?: number;
  standMin?: number;
  moveMin?: number;
  /** Anéis (ActivitySummary): movimento, exercício e em pé, com as metas do dia. */
  moveKcal?: number;
  moveGoal?: number;
  exerciseGoal?: number;
  standH?: number;
  standGoal?: number;
  // Mobilidade
  walkSpeedKmh?: number;
  stepLenCm?: number;
  asymPct?: number;
  dblSupportPct?: number;
  stairUpMs?: number;
  stairDownMs?: number;
  sixMinWalkM?: number;
  steadinessPct?: number;
  // Sono (noite atribuída ao dia em que a pessoa acorda)
  sleepMin?: number;
  inBedMin?: number;
  awakeMin?: number;
  coreMin?: number;
  deepMin?: number;
  remMin?: number;
  latencyMin?: number;
  respRate?: number;
  breathDist?: number;
  apneaEvents?: number;
}

export interface WorkoutStat { type: string; sum?: number; avg?: number; min?: number; max?: number; unit: string }

/** Um treino do Apple Health, com tudo o que o export traz. */
export interface HealthWorkout {
  /** Estável entre importações: tipo + início. As associações do usuário apontam para ele. */
  id: string;
  date: ISODate;
  /** Início e fim como texto local do Health ("2026-01-05 07:10:00 -0300") e em ms. */
  start: string;
  end: string;
  startMs: number;
  endMs: number;
  type: string;
  source: string;
  durationMin: number;
  kcal?: number;
  distanceKm?: number;
  hrAvg?: number;
  hrMin?: number;
  hrMax?: number;
  indoor?: boolean;
  elevationM?: number;
  mets?: number;
  tempC?: number;
  humidityPct?: number;
  stats: WorkoutStat[];
  meta: Record<string, string>;
  events: Record<string, number>;
  activities?: { type: string; startMs: number; endMs: number; durationMin: number }[];
  /** Primeiro arquivo de rota citado no XML (o treino pode ter mais de um trecho: ver routeFiles). */
  routeFile?: string;
  routeFiles?: string[];
  hasRoute?: boolean;
}

/** Rota GPS simplificada: [lat, lon, altitude, segundos desde o início] em sequência. */
export interface WorkoutRoute {
  file: string;
  pts: number[];
  distKm: number;
  gainM: number;
  durationS: number;
  /** Primeiro e último ponto (ms UTC), para ligar a rota ao treino pelo horário. */
  startMs?: number;
  endMs?: number;
  /** Segundos de cada km completo (calculado com todos os pontos, antes de simplificar). */
  splits: number[];
}

type Kind = 'sum' | 'first' | 'mean' | 'night';
interface Spec { key: keyof DailyHealth; kind: Kind; conv?: (v: number, unit: string) => number; dec?: number }

const pct = (v: number) => (v <= 1 ? v * 100 : v);
const toKcal = (v: number, u: string) => (u === 'kJ' ? v / 4.184 : u === 'Cal' ? v : v);
const toKg = (v: number, u: string) => (u === 'lb' ? v * 0.45359237 : u === 'g' ? v / 1000 : v);
const toKm = (v: number, u: string) => (u === 'm' ? v / 1000 : u === 'mi' ? v * 1.609344 : u === 'ft' ? v * 0.0003048 : u === 'yd' ? v * 0.0009144 : v);
const toM = (v: number, u: string) => toKm(v, u) * 1000;
const toCm = (v: number, u: string) => (u === 'm' ? v * 100 : u === 'mm' ? v / 10 : u === 'in' ? v * 2.54 : u === 'ft' ? v * 30.48 : v);
const toC = (v: number, u: string) => (u === 'degF' ? ((v - 32) * 5) / 9 : v);
const toKmh = (v: number, u: string) => (u === 'm/s' ? v * 3.6 : u === 'mi/hr' ? v * 1.609344 : v);
const toMs = (v: number, u: string) => (u === 'ft/s' ? v * 0.3048 : u === 'km/hr' ? v / 3.6 : v);
const toMin = (v: number, u: string) => (u === 's' ? v / 60 : u === 'hr' ? v * 60 : v);

const Q = 'HKQuantityTypeIdentifier';
export const QUANTITY: Record<string, Spec> = {
  [Q + 'BodyMass']: { key: 'weight', kind: 'first', conv: toKg, dec: 2 },
  [Q + 'BodyFatPercentage']: { key: 'fatPct', kind: 'first', conv: pct, dec: 1 },
  [Q + 'LeanBodyMass']: { key: 'leanMass', kind: 'first', conv: toKg, dec: 2 },
  [Q + 'WaistCircumference']: { key: 'waistCm', kind: 'first', conv: toCm, dec: 1 },
  [Q + 'Height']: { key: 'heightCm', kind: 'first', conv: toCm, dec: 1 },
  [Q + 'BodyMassIndex']: { key: 'bmi', kind: 'first', dec: 1 },
  [Q + 'BodyTemperature']: { key: 'bodyTempC', kind: 'mean', conv: toC, dec: 2 },
  [Q + 'AppleSleepingWristTemperature']: { key: 'wristTempC', kind: 'night', conv: toC, dec: 2 },
  [Q + 'ActiveEnergyBurned']: { key: 'activeKcal', kind: 'sum', conv: toKcal },
  [Q + 'BasalEnergyBurned']: { key: 'basalKcal', kind: 'sum', conv: toKcal },
  [Q + 'RestingHeartRate']: { key: 'restingHr', kind: 'mean', dec: 1 },
  [Q + 'HeartRateVariabilitySDNN']: { key: 'hrv', kind: 'mean', dec: 1 },
  [Q + 'HeartRateRecoveryOneMinute']: { key: 'hrRecovery', kind: 'mean', dec: 1 },
  [Q + 'VO2Max']: { key: 'vo2max', kind: 'mean', dec: 1 },
  [Q + 'StepCount']: { key: 'steps', kind: 'sum' },
  [Q + 'DistanceWalkingRunning']: { key: 'distanceKm', kind: 'sum', conv: toKm, dec: 2 },
  [Q + 'DistanceCycling']: { key: 'cycleKm', kind: 'sum', conv: toKm, dec: 2 },
  [Q + 'DistanceSwimming']: { key: 'swimM', kind: 'sum', conv: toM },
  [Q + 'FlightsClimbed']: { key: 'flights', kind: 'sum' },
  [Q + 'AppleExerciseTime']: { key: 'exerciseMin', kind: 'sum', conv: toMin },
  [Q + 'AppleStandTime']: { key: 'standMin', kind: 'sum', conv: toMin },
  [Q + 'AppleMoveTime']: { key: 'moveMin', kind: 'sum', conv: toMin },
  [Q + 'WalkingSpeed']: { key: 'walkSpeedKmh', kind: 'mean', conv: toKmh, dec: 2 },
  [Q + 'WalkingStepLength']: { key: 'stepLenCm', kind: 'mean', conv: toCm, dec: 1 },
  [Q + 'WalkingAsymmetryPercentage']: { key: 'asymPct', kind: 'mean', conv: pct, dec: 1 },
  [Q + 'WalkingDoubleSupportPercentage']: { key: 'dblSupportPct', kind: 'mean', conv: pct, dec: 1 },
  [Q + 'StairAscentSpeed']: { key: 'stairUpMs', kind: 'mean', conv: toMs, dec: 2 },
  [Q + 'StairDescentSpeed']: { key: 'stairDownMs', kind: 'mean', conv: toMs, dec: 2 },
  [Q + 'SixMinuteWalkTestDistance']: { key: 'sixMinWalkM', kind: 'mean', conv: toM },
  [Q + 'AppleWalkingSteadiness']: { key: 'steadinessPct', kind: 'mean', conv: pct, dec: 1 },
  [Q + 'RespiratoryRate']: { key: 'respRate', kind: 'mean', dec: 1 },
  [Q + 'AppleSleepingBreathingDisturbances']: { key: 'breathDist', kind: 'night', dec: 1 }
};

const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';
const APNEA = 'HKCategoryTypeIdentifierSleepApneaEvent';
const STAGE: Record<string, 'core' | 'deep' | 'rem' | 'asleep' | 'awake' | 'inbed'> = {
  HKCategoryValueSleepAnalysisAsleep: 'asleep',
  HKCategoryValueSleepAnalysisAsleepUnspecified: 'asleep',
  HKCategoryValueSleepAnalysisAsleepCore: 'core',
  HKCategoryValueSleepAnalysisAsleepDeep: 'deep',
  HKCategoryValueSleepAnalysisAsleepREM: 'rem',
  HKCategoryValueSleepAnalysisAwake: 'awake',
  HKCategoryValueSleepAnalysisInBed: 'inbed'
};
const BP_SIS = Q + 'BloodPressureSystolic';
const BP_DIA = Q + 'BloodPressureDiastolic';
const WANTED = new Set([...Object.keys(QUANTITY), SLEEP, APNEA, BP_SIS, BP_DIA]);

/** Medida de pressão do Health: sistólica e diastólica chegam como dois registros com o mesmo horário. */
export interface HealthBP { id: string; data: ISODate; hora: string; sis: number; dia: number; source: string }

/** "2024-03-01 07:12:00 -0300" -> milissegundos UTC */
export function parseHealthDate(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s.trim());
  if (!m) return Date.parse(s);
  const [, y, mo, d, h, mi, se, sign, oh, om] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
  const off = (+oh * 60 + +om) * (sign === '+' ? 1 : -1);
  return utc - off * 60000;
}

/**
 * Noite a que um registro de sono pertence: o dia em que a pessoa acorda.
 * Trechos que terminam a partir das 18h contam para o dia seguinte.
 */
export function nightOf(localEnd: string): ISODate {
  const date = localEnd.slice(0, 10);
  return +localEnd.slice(11, 13) >= 18 ? addDays(date, 1) : date;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? all
  );
}

const ATTR = /(\w+)="([^"]*)"/g;
export function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR.exec(tag))) out[m[1]] = decode(m[2]);
  return out;
}

/** "4500 cm" -> { v: 4500, u: 'cm' } */
function quantity(s: string | undefined): { v: number; u: string } | null {
  if (!s) return null;
  const m = /^\s*(-?[\d.]+(?:e-?\d+)?)\s*(.*)$/i.exec(s);
  return m ? { v: parseFloat(m[1]), u: m[2].trim() } : null;
}

const num = (s: string | undefined) => (s == null || s === '' ? undefined : Number.isFinite(+s) ? +s : undefined);

interface SleepAcc { core: number; deep: number; rem: number; asleep: number; awake: number; inbed: number; firstAsleep: number; firstAwake: number; firstInBed: number }
const newSleep = (): SleepAcc => ({ core: 0, deep: 0, rem: 0, asleep: 0, awake: 0, inbed: 0, firstAsleep: Infinity, firstAwake: Infinity, firstInBed: Infinity });

/**
 * Lê o export.xml do Apple Health em pedaços (streaming) e agrega por dia.
 * Somas (energia, passos, distâncias, minutos) e sono: por fonte, ficando a fonte de maior total
 * do dia, para não contar iPhone e Watch em dobro. Medidas do corpo: primeira do dia.
 * Treinos (<Workout>) e anéis (<ActivitySummary>) são lidos à parte.
 */
export class HealthAggregator {
  private buf = '';
  private since: ISODate | null;
  records = 0;
  private sums = new Map<string, Map<string, number>>(); // date|key -> source -> total
  private firsts = new Map<string, { t: string; v: number }>();
  private means = new Map<string, { s: number; n: number }>();
  private sleep = new Map<ISODate, Map<string, SleepAcc>>(); // noite -> fonte
  private apnea = new Map<ISODate, number>();
  private rings = new Map<ISODate, Partial<DailyHealth>>();
  workouts: HealthWorkout[] = [];
  private bp = new Map<string, Partial<HealthBP>>();

  /** Pressão tem corte próprio: na primeira vez, o histórico inteiro, mesmo numa importação incremental. */
  private bpSince: ISODate | null;

  constructor(opts: { since?: ISODate | null; bpSince?: ISODate | null } = {}) {
    this.since = opts.since ?? null;
    this.bpSince = opts.bpSince !== undefined ? opts.bpSince : this.since;
  }

  feed(chunk: string): void {
    this.buf += chunk;
    const buf = this.buf;
    const re = /<(Record|Workout|ActivitySummary)\s/g;
    let pos = 0;
    let keep: number | null = null;
    for (;;) {
      re.lastIndex = pos;
      const m = re.exec(buf);
      if (!m) break;
      const start = m.index;
      const tagEnd = buf.indexOf('>', start);
      if (tagEnd < 0) { keep = start; break; }
      const body = buf.slice(start + m[1].length + 2, tagEnd);
      if (m[1] === 'Workout') {
        if (buf[tagEnd - 1] === '/') { this.workout(body, ''); pos = tagEnd + 1; continue; }
        const close = buf.indexOf('</Workout>', tagEnd);
        if (close < 0) { keep = start; break; }
        this.workout(body, buf.slice(tagEnd + 1, close));
        pos = close + 10;
        continue;
      }
      pos = tagEnd + 1;
      if (m[1] === 'Record') {
        const t = /type="([^"]+)"/.exec(body);
        if (t && WANTED.has(t[1])) this.record(attrs(body));
      } else this.summary(attrs(body));
    }
    // Guarda só o trecho que pode conter um elemento ainda incompleto.
    this.buf = keep != null ? buf.slice(keep) : buf.slice(Math.max(pos, buf.length - 24));
  }

  private record(a: Record<string, string>): void {
    const type = a.type;
    if (!type || !a.startDate) return;
    const isNight = type === SLEEP || type === APNEA || QUANTITY[type]?.kind === 'night';
    const date = isNight ? nightOf(a.endDate ?? a.startDate) : a.startDate.slice(0, 10);
    const isBP = type === BP_SIS || type === BP_DIA;
    const since = isBP ? this.bpSince : this.since;
    if (since && date < since) return;
    const source = a.sourceName ?? '';
    this.records++;

    if (isBP) {
      const v = parseFloat(a.value);
      if (!Number.isFinite(v)) return;
      // O mesmo par aparece dentro da Correlation e solto no XML: a chave (horário + fonte) evita duplicar.
      const k = a.startDate + '|' + source;
      const cur = this.bp.get(k) ?? { id: 'hk-' + parseHealthDate(a.startDate), data: date, hora: a.startDate.slice(11, 16), source };
      if (type === BP_SIS) cur.sis = Math.round(v); else cur.dia = Math.round(v);
      this.bp.set(k, cur);
      return;
    }
    if (type === APNEA) { this.apnea.set(date, (this.apnea.get(date) ?? 0) + 1); return; }
    if (type === SLEEP) {
      const stage = STAGE[a.value];
      if (!stage) return;
      const s0 = parseHealthDate(a.startDate);
      const min = (parseHealthDate(a.endDate) - s0) / 60000;
      if (!(min > 0)) return;
      let bySrc = this.sleep.get(date);
      if (!bySrc) this.sleep.set(date, (bySrc = new Map()));
      let s = bySrc.get(source);
      if (!s) bySrc.set(source, (s = newSleep()));
      s[stage] += min;
      if (stage === 'inbed') s.firstInBed = Math.min(s.firstInBed, s0);
      else if (stage === 'awake') s.firstAwake = Math.min(s.firstAwake, s0);
      else s.firstAsleep = Math.min(s.firstAsleep, s0);
      return;
    }

    const spec = QUANTITY[type];
    const raw = parseFloat(a.value);
    if (!spec || !Number.isFinite(raw)) return;
    const value = spec.conv ? spec.conv(raw, a.unit ?? '') : raw;
    const k = date + '|' + spec.key;
    if (spec.kind === 'sum') {
      let bySrc = this.sums.get(k);
      if (!bySrc) this.sums.set(k, (bySrc = new Map()));
      bySrc.set(source, (bySrc.get(source) ?? 0) + value);
    } else if (spec.kind === 'first') {
      const t = a.startDate.slice(11, 19);
      const cur = this.firsts.get(k);
      if (!cur || t < cur.t) this.firsts.set(k, { t, v: value });
    } else {
      const cur = this.means.get(k) ?? { s: 0, n: 0 };
      cur.s += value; cur.n++;
      this.means.set(k, cur);
    }
  }

  private summary(a: Record<string, string>): void {
    const date = a.dateComponents;
    if (!date || (this.since && date < this.since)) return;
    const move = num(a.activeEnergyBurned), ex = num(a.appleExerciseTime), st = num(a.appleStandHours);
    if (!move && !ex && !st) return; // dias antes do Watch vêm zerados
    this.records++;
    const kj = a.activeEnergyBurnedUnit === 'kJ';
    const r: Partial<DailyHealth> = {
      moveKcal: move != null ? Math.round(kj ? move / 4.184 : move) : undefined,
      moveGoal: num(a.activeEnergyBurnedGoal) != null ? Math.round(kj ? num(a.activeEnergyBurnedGoal)! / 4.184 : num(a.activeEnergyBurnedGoal)!) : undefined,
      exerciseMin: ex != null ? Math.round(ex) : undefined,
      exerciseGoal: num(a.appleExerciseTimeGoal),
      standH: st,
      standGoal: num(a.appleStandHoursGoal)
    };
    this.rings.set(date, r);
  }

  private workout(open: string, inner: string): void {
    const a = attrs(open);
    if (!a.startDate) return;
    const date = a.startDate.slice(0, 10);
    if (this.since && date < this.since) return;
    this.records++;
    const startMs = parseHealthDate(a.startDate);
    const endMs = a.endDate ? parseHealthDate(a.endDate) : startMs;
    const type = (a.workoutActivityType ?? 'Other').replace('HKWorkoutActivityType', '');
    const dur = num(a.duration);
    const w: HealthWorkout = {
      id: type + '-' + startMs,
      date,
      start: a.startDate,
      end: a.endDate ?? a.startDate,
      startMs,
      endMs,
      type,
      source: a.sourceName ?? '',
      durationMin: round(dur != null ? toMin(dur, a.durationUnit ?? 'min') : (endMs - startMs) / 60000, 1),
      stats: [],
      meta: {},
      events: {}
    };

    // Rota e subatividades têm MetadataEntry próprios: tira antes de ler os do treino.
    let rest = inner.replace(/<WorkoutRoute\b[\s\S]*?<\/WorkoutRoute>/g, (r) => {
      // Um treino pode ter várias rotas (ex.: GPS perdido e retomado): guarda todas.
      for (const f of r.matchAll(/<FileReference\s+path="([^"]+)"/g)) (w.routeFiles ??= []).push(decode(f[1]));
      return '';
    });
    if (w.routeFiles) w.routeFile = w.routeFiles[0];
    const acts: NonNullable<HealthWorkout['activities']> = [];
    rest = rest.replace(/<WorkoutActivity\s([^>]*?)(\/>|>[\s\S]*?<\/WorkoutActivity>)/g, (_all, body: string) => {
      const x = attrs(body);
      if (x.startDate) {
        const s = parseHealthDate(x.startDate), e = x.endDate ? parseHealthDate(x.endDate) : s;
        const d = num(x.duration);
        acts.push({ type: (x.workoutActivityType ?? type).replace('HKWorkoutActivityType', ''), startMs: s, endMs: e, durationMin: round(d != null ? toMin(d, x.durationUnit ?? 'min') : (e - s) / 60000, 1) });
      }
      return '';
    });
    if (acts.length > 1) w.activities = acts;

    let m: RegExpExecArray | null;
    const metaRe = /<MetadataEntry\s([^>]*)>/g;
    while ((m = metaRe.exec(rest))) {
      const x = attrs(m[1]);
      if (x.key) w.meta[x.key.replace(/^HK(MetadataKey)?/, '')] = x.value ?? '';
    }
    const evRe = /<WorkoutEvent\s([^>]*)>/g;
    while ((m = evRe.exec(rest))) {
      const t = (attrs(m[1]).type ?? '').replace('HKWorkoutEventType', '');
      if (t) w.events[t] = (w.events[t] ?? 0) + 1;
    }
    const stRe = /<WorkoutStatistics\s([^>]*)>/g;
    while ((m = stRe.exec(rest))) {
      const x = attrs(m[1]);
      if (!x.type) continue;
      w.stats.push({ type: x.type.replace(Q, ''), sum: num(x.sum), avg: num(x.average), min: num(x.minimum), max: num(x.maximum), unit: x.unit ?? '' });
    }

    // Campos principais, normalizados.
    const stat = (t: string) => w.stats.find((s) => s.type === t);
    const kcal = stat('ActiveEnergyBurned');
    if (kcal?.sum != null) w.kcal = Math.round(toKcal(kcal.sum, kcal.unit));
    else if (num(a.totalEnergyBurned) != null) w.kcal = Math.round(toKcal(+a.totalEnergyBurned, a.totalEnergyBurnedUnit ?? 'kcal'));
    const dist = ['DistanceWalkingRunning', 'DistanceCycling', 'DistanceSwimming', 'DistanceWheelchair', 'DistanceDownhillSnowSports', 'DistanceRowing', 'DistancePaddleSports', 'DistanceCrossCountrySkiing', 'DistanceSkatingSports'].map(stat).find((s) => s?.sum);
    if (dist?.sum) w.distanceKm = round(toKm(dist.sum, dist.unit), 2);
    else if (num(a.totalDistance)) w.distanceKm = round(toKm(+a.totalDistance, a.totalDistanceUnit ?? 'km'), 2);
    const hr = stat('HeartRate');
    if (hr) { w.hrAvg = hr.avg != null ? Math.round(hr.avg) : undefined; w.hrMin = hr.min != null ? Math.round(hr.min) : undefined; w.hrMax = hr.max != null ? Math.round(hr.max) : undefined; }
    if (w.meta.IndoorWorkout != null) w.indoor = w.meta.IndoorWorkout === '1';
    const el = quantity(w.meta.ElevationAscended);
    if (el) w.elevationM = round(toCm(el.v, el.u) / 100, 1);
    const mets = quantity(w.meta.AverageMETs);
    if (mets) w.mets = round(mets.v, 1);
    const temp = quantity(w.meta.WeatherTemperature);
    if (temp) w.tempC = round(toC(temp.v, temp.u), 1);
    const hum = quantity(w.meta.WeatherHumidity);
    if (hum) w.humidityPct = round(hum.v > 100 ? hum.v / 100 : hum.v, 0);
    for (const k of Object.keys(w)) if ((w as any)[k] === undefined) delete (w as any)[k];
    this.workouts.push(w);
  }

  /** Medidas de pressão completas (com as duas), em ordem. */
  pressures(): HealthBP[] {
    return [...this.bp.values()].filter((x): x is HealthBP => x.sis != null && x.dia != null).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  }

  finish(): DailyHealth[] {
    const days = new Map<ISODate, DailyHealth>();
    const day = (d: ISODate) => {
      let x = days.get(d);
      if (!x) days.set(d, (x = { date: d }));
      return x;
    };
    const dec = (key: string) => Object.values(QUANTITY).find((s) => s.key === key)?.dec ?? 0;
    for (const [k, bySrc] of this.sums) {
      const [d, key] = k.split('|') as [ISODate, keyof DailyHealth];
      (day(d) as any)[key] = round(Math.max(...bySrc.values()), dec(key));
    }
    for (const [k, v] of this.firsts) {
      const [d, key] = k.split('|') as [ISODate, keyof DailyHealth];
      (day(d) as any)[key] = round(v.v, dec(key));
    }
    for (const [k, v] of this.means) {
      const [d, key] = k.split('|') as [ISODate, keyof DailyHealth];
      (day(d) as any)[key] = round(v.s / v.n, dec(key));
    }
    for (const [d, r] of this.rings) {
      const x = day(d);
      for (const [k, v] of Object.entries(r)) if (v != null) (x as any)[k] = v;
    }
    for (const [d, n] of this.apnea) day(d).apneaEvents = n;
    for (const [d, bySrc] of this.sleep) {
      // Estágios: a fonte com mais tempo dormindo (normalmente o Watch).
      let best: SleepAcc | null = null;
      let bestTotal = 0;
      let bed: SleepAcc | null = null;
      for (const s of bySrc.values()) {
        const total = s.core + s.deep + s.rem + s.asleep;
        if (total > bestTotal) { best = s; bestTotal = total; }
        if (s.inbed > (bed?.inbed ?? 0)) bed = s;
      }
      const x = day(d);
      if (best) {
        x.sleepMin = round(bestTotal);
        if (best.core) x.coreMin = round(best.core);
        if (best.deep) x.deepMin = round(best.deep);
        if (best.rem) x.remMin = round(best.rem);
        if (best.awake) x.awakeMin = round(best.awake);
      }
      // Deitado: "Na cama" de qualquer fonte (iPhone ou Watch); sem ele, dormindo + acordado.
      const inBed = bed?.inbed ?? 0;
      if (inBed || best) x.inBedMin = round(Math.max(inBed, bestTotal + (best?.awake ?? 0)));
      // Tempo para dormir: do início na cama (ou do primeiro "acordado") até o primeiro trecho dormindo.
      if (best && Number.isFinite(best.firstAsleep)) {
        const lie = Math.min(bed?.firstInBed ?? Infinity, best.firstInBed, best.firstAwake);
        const lat = (best.firstAsleep - lie) / 60000;
        if (Number.isFinite(lat) && lat >= 0 && lat <= 240) x.latencyMin = round(lat);
      }
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
}

/* ---------- Rotas GPS (workout-routes/*.gpx) ---------- */

const R = 6371000;
function dist(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const p1 = (aLat * Math.PI) / 180, p2 = (bLat * Math.PI) / 180;
  const dp = p2 - p1, dl = ((bLon - aLon) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Douglas-Peucker em metros (projeção plana local), iterativo. Devolve os índices mantidos. */
function simplify(lat: number[], lon: number[], tol: number): number[] {
  const n = lat.length;
  if (n <= 2) return [...Array(n).keys()];
  const k = Math.cos((lat[0] * Math.PI) / 180);
  const x = lon.map((v) => (v * Math.PI * R * k) / 180), y = lat.map((v) => (v * Math.PI * R) / 180);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const dx = x[b] - x[a], dy = y[b] - y[a];
    const len = Math.hypot(dx, dy) || 1e-9;
    let far = -1, dmax = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * x[i] - dx * y[i] + x[b] * y[a] - y[b] * x[a]) / len;
      if (d > dmax) { dmax = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  const out: number[] = [];
  keep.forEach((v, i) => v && out.push(i));
  return out;
}

/** Lê um GPX do Health e guarda uma versão leve (no máximo ~1.000 pontos), com distância, subida e parciais por km. */
export function parseGpx(text: string, file: string, maxPts = 1000): WorkoutRoute | null {
  const lat: number[] = [], lon: number[] = [], ele: number[] = [], t: number[] = [];
  const re = /<trkpt\s([^>]*?)\/?>([\s\S]*?)(?:<\/trkpt>|(?=<trkpt))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const a = attrs(m[1]);
    const la = parseFloat(a.lat), lo = parseFloat(a.lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) continue;
    const e = /<ele>([^<]+)<\/ele>/.exec(m[2]);
    const tm = /<time>([^<]+)<\/time>/.exec(m[2]);
    lat.push(la); lon.push(lo);
    ele.push(e ? parseFloat(e[1]) : NaN);
    t.push(tm ? Date.parse(tm[1]) : NaN);
  }
  const n = lat.length;
  if (n < 2) return null;
  const t0 = Number.isFinite(t[0]) ? t[0] : 0;
  let total = 0, gain = 0, nextKm = 1000;
  let lastEle = ele[0];
  const splits: number[] = [];
  let splitStart = t0;
  for (let i = 1; i < n; i++) {
    total += dist(lat[i - 1], lon[i - 1], lat[i], lon[i]);
    if (Number.isFinite(ele[i])) {
      // Ignora oscilações de até 2 m do GPS.
      if (!Number.isFinite(lastEle)) lastEle = ele[i];
      else if (ele[i] - lastEle > 2) { gain += ele[i] - lastEle; lastEle = ele[i]; }
      else if (lastEle - ele[i] > 2) lastEle = ele[i];
    }
    while (total >= nextKm && Number.isFinite(t[i])) {
      splits.push(Math.round((t[i] - splitStart) / 1000));
      splitStart = t[i];
      nextKm += 1000;
    }
  }
  let tol = 2, idx = simplify(lat, lon, tol);
  while (idx.length > maxPts) idx = simplify(lat, lon, (tol *= 2));
  const pts: number[] = [];
  for (const i of idx) pts.push(round(lat[i], 6), round(lon[i], 6), Number.isFinite(ele[i]) ? round(ele[i], 1) : 0, Number.isFinite(t[i]) ? Math.round((t[i] - t0) / 1000) : 0);
  const tEnd = t[n - 1];
  return {
    file, pts, distKm: round(total / 1000, 2), gainM: Math.round(gain), durationS: Number.isFinite(tEnd) ? Math.round((tEnd - t0) / 1000) : 0, splits,
    startMs: Number.isFinite(t[0]) ? t[0] : undefined, endMs: Number.isFinite(tEnd) ? tEnd : undefined
  };
}

/** "/workout-routes/route_2026-01-05_7.12am.gpx" -> "route_2026-01-05_7.12am.gpx" */
export const routeKey = (path: string) => path.split('/').pop() ?? path;

/**
 * Chave de comparação do nome do arquivo: só letras e números. O iPhone usa espaço estreito
 * (U+202F) antes de "AM/PM" e o ZIP pode trazer o nome em outra codificação.
 */
export const routeMatchKey = (path: string) => routeKey(path).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Nome de arquivo do ZIP sem a marca de UTF-8: o leitor decodifica como Latin-1 e acentos
 * ou espaços especiais viram lixo ("â\x80¯"). Refaz a leitura como UTF-8.
 */
export function fixZipName(name: string): string {
  if (!/[\u0080-\u00ff]/.test(name) || /[^\u0000-\u00ff]/.test(name)) return name;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, (c) => c.charCodeAt(0)));
  } catch {
    return name;
  }
}

/** O mínimo de um treino para ligá-lo a rotas (serve também para treinos já gravados). */
export type RouteTarget = Pick<HealthWorkout, 'id' | 'startMs' | 'endMs' | 'routeFile' | 'routeFiles' | 'indoor'>;

/** Junta trechos de rota do mesmo treino, em ordem de horário. */
export function mergeRoutes(parts: WorkoutRoute[]): WorkoutRoute {
  if (parts.length === 1) return parts[0];
  const rs = [...parts].sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
  const t0 = rs[0].startMs ?? 0;
  const pts: number[] = [];
  for (const r of rs) {
    const off = r.startMs != null && rs[0].startMs != null ? Math.round((r.startMs - t0) / 1000) : 0;
    for (let i = 0; i < r.pts.length; i += 4) pts.push(r.pts[i], r.pts[i + 1], r.pts[i + 2], r.pts[i + 3] + off);
  }
  const last = rs.at(-1)!;
  const endMs = rs.reduce<number | undefined>((m, r) => (r.endMs == null ? m : Math.max(m ?? r.endMs, r.endMs)), undefined);
  return {
    file: rs.map((r) => r.file).join(' + '),
    pts,
    distKm: round(rs.reduce((a, r) => a + r.distKm, 0), 2),
    gainM: rs.reduce((a, r) => a + r.gainM, 0),
    durationS: endMs != null && rs[0].startMs != null ? Math.round((endMs - rs[0].startMs) / 1000) : rs.reduce((a, r) => a + r.durationS, 0),
    // Parciais por km de cada trecho (aproximação: o km que cruza dois trechos não entra).
    splits: rs.flatMap((r) => r.splits),
    startMs: rs[0].startMs,
    endMs: endMs ?? last.endMs
  };
}

/**
 * Liga cada treino à sua rota: primeiro pelos arquivos citados no XML (FileReference);
 * se não bater, pelo horário (rota que começa dentro do treino, com 5 min de folga).
 * Uma rota já usada ainda pode servir a outro treino ao ar livre no mesmo horário
 * (ex.: o mesmo percurso gravado pelo Watch e por outro app), desde que se sobreponham bem.
 * Devolve workoutId -> rota (trechos múltiplos já juntados).
 */
export function matchRoutes(workouts: RouteTarget[], routes: WorkoutRoute[]): Map<string, WorkoutRoute> {
  const out = new Map<string, WorkoutRoute>();
  const byKey = new Map(routes.map((r) => [routeMatchKey(r.file), r]));
  const used = new Set<WorkoutRoute>();
  for (const w of workouts) {
    const files = w.routeFiles ?? (w.routeFile ? [w.routeFile] : []);
    const found = files.map((f) => byKey.get(routeMatchKey(f))).filter((r): r is WorkoutRoute => !!r && !used.has(r));
    if (!found.length) continue;
    found.forEach((r) => used.add(r));
    out.set(w.id, mergeRoutes([...new Set(found)]));
  }
  const SLACK = 5 * 60000;
  const overlap = (w: RouteTarget, r: WorkoutRoute) => Math.min(w.endMs, r.endMs ?? r.startMs!) - Math.max(w.startMs, r.startMs!) + 1;
  for (const w of workouts) {
    if (out.has(w.id)) continue;
    const cands = routes.filter((r) => r.startMs != null && r.startMs >= w.startMs - SLACK && r.startMs <= w.endMs + SLACK);
    let best: WorkoutRoute | null = null, bestOverlap = 0;
    for (const r of cands) {
      if (used.has(r)) continue;
      const o = overlap(w, r);
      if (o > bestOverlap) { best = r; bestOverlap = o; }
    }
    if (!best && w.indoor !== true) {
      for (const r of cands) {
        const o = overlap(w, r);
        const dur = Math.max(1, (r.endMs ?? r.startMs!) - r.startMs!);
        if (o > bestOverlap && o >= dur * 0.5) { best = r; bestOverlap = o; }
      }
    }
    if (best) { out.set(w.id, best); used.add(best); }
  }
  return out;
}

/** Data no nome do arquivo de rota, para pular rotas antigas sem descompactar. */
export function routeFileDate(path: string): ISODate | null {
  return /route_(\d{4}-\d{2}-\d{2})/.exec(path)?.[1] ?? null;
}
