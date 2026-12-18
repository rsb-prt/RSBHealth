import { db, uid, PROFILE_TABLES, type BPRow, type WorkoutLog, type ExerciseEntry, type ExerciseSet, type HealthWorkoutRow, type RouteRow, type DayMeta, type FoodLog, type HealthDay, type Measurement, type Meal, type Profile, type WeeklyTarget, type HealthDB } from './db';
import { addDays, ageOn, dateRange, today, weekStart, type ISODate } from './core/dates';
import { effectiveStatus, tacoToFood, type TacoRow, type Food, type FoodPref, type FoodStatus } from './core/foods';
import { NUTRIENT_KEYS, scale, sum, sumKnown, type Coverage, type Nutrients } from './core/nutrients';
import { calorieTarget, estimateTdee, pesoPadrao, trendWeights, type DayPoint, type TdeeEstimate } from './core/energy';
import { macroTargets, DEFAULT_MACROS, type MacroTargets } from './core/macros';
import { hashPassword, verifyPassword, encryptText, decryptText, type EncryptedFile } from './core/crypto';
import type { DailyHealth, HealthBP, HealthWorkout, WorkoutRoute } from './core/healthParse';
import type { ExamImportFile } from './core/exams';
import type { RoutineBlock } from './core/ics';
import { DEFAULT_EQUIPMENT, type EquipmentSets } from './core/exercises';
import { estimateMinutes, type TrainingPlan } from './core/trainingPlan';
import { applyGoals, corridaBlock, DEFAULT_GOALS, goalStatus, type GoalMeta, type GoalSettings, type GoalStatus, type GoalTest, type LoggedEntry } from './core/goals';
import { recipeAsFood, recipeFoodId, type Recipe } from './core/recipes';
import { driFor, evaluate, type DriResult } from './core/dri';
import type { Candidate } from './core/suggest';
import { generateMenu, missingRoles, ROLE_PT, type WeekMenu } from './core/menuPlan';
import { aggregateMenus, mergeShopping, type ShoppingItem } from './core/shopping';

/* ---------- Alimentos (banco compartilhado) ---------- */

/** Sobe quando src/data/taco.json muda: o aparelho regrava a TACO e recalcula receitas e registros antigos. */
export const TACO_VERSAO = 2;

export async function ensureFoodsSeeded(d: HealthDB = db): Promise<number> {
  const n = await d.foods.where('fonte').equals('TACO').count();
  const versao = Number((await d.local.get('tacoVersao'))?.value ?? (n > 0 ? 1 : 0));
  if (n > 0 && versao >= TACO_VERSAO) return n;
  const { default: taco } = await import('../data/taco.json');
  const foods = (taco as TacoRow[]).map(tacoToFood);
  await d.foods.bulkPut(foods);
  if (n > 0) await upgradeNutrients(d);
  await d.local.put({ key: 'tacoVersao', value: TACO_VERSAO });
  return foods.length;
}

/**
 * Depois de a TACO ganhar nutrientes: recalcula os alimentos das receitas e completa os registros
 * do diário com as chaves que eles não tinham (as que já tinham não mudam).
 */
export async function upgradeNutrients(d: HealthDB = db) {
  const foods = new Map((await d.foods.toArray()).map((f) => [f.id, f]));
  const recipes = await d.recipes.toArray();
  const novos = recipes.map((r) => recipeAsFood(r, foods));
  await d.foods.bulkPut(novos);
  for (const f of novos) foods.set(f.id, f);
  await d.transaction('rw', d.logs, async () => {
    await d.logs.toCollection().modify((l) => {
      const f = foods.get(l.foodId);
      if (!f || !l.gramas) return;
      const extra = scale(f.per100, l.gramas);
      for (const k of NUTRIENT_KEYS) if (!(k in l.n) && extra[k] !== undefined) (l.n as any)[k] = extra[k];
      if (f.cob && !l.cob) l.cob = f.cob;
    });
  });
}

export const allFoods = () => db.foods.toArray();

export async function saveCustomFood(f: Omit<Food, 'id'> & { id?: string }): Promise<string> {
  const id = f.id ?? 'custom-' + uid();
  await db.foods.put({ ...f, id });
  return id;
}

export const foodPrefs = (profileId: string) => db.foodPrefs.where('profileId').equals(profileId).toArray();

export async function setFoodStatus(profileId: string, foodId: string, status: FoodStatus | null, pausadoAte?: ISODate) {
  if (status === null) return db.foodPrefs.delete([profileId, foodId]);
  const cur = await db.foodPrefs.get([profileId, foodId]);
  await db.foodPrefs.put({ ...cur, profileId, foodId, status, pausadoAte: status === 'pausado' ? pausadoAte : undefined });
}

/** Alimentos ativos do perfil hoje (pausas vencidas voltam sozinhas). */
export async function activeFoods(profileId: string, on: ISODate = today()): Promise<Food[]> {
  const prefs = await foodPrefs(profileId);
  const ids = prefs.filter((p) => effectiveStatus(p, on) === 'ativo').map((p) => p.foodId);
  const excluidos = new Set(prefs.filter((p) => p.status === 'excluido').map((p) => p.foodId));
  // Receitas da casa entram sempre (a não ser que o perfil as exclua).
  const receitas = (await db.foods.where('fonte').equals('Receita').toArray()).filter((f) => !excluidos.has(f.id) && !ids.includes(f.id));
  return [...(await db.foods.bulkGet(ids)).filter((f): f is Food => !!f), ...receitas].sort((a, b) => a.nome.localeCompare(b.nome));
}

/* ---------- Perfis ---------- */

export const listProfiles = () => db.profiles.toArray();

export async function createProfile(p: Omit<Profile, 'id' | 'senha' | 'criadoEm'>, senha: string | null): Promise<Profile> {
  const prof: Profile = { ...p, id: uid(), senha: senha ? await hashPassword(senha) : null, criadoEm: new Date().toISOString() };
  await db.profiles.add(prof);
  await seedRoutine(prof.id);
  return prof;
}

export const updateProfile = (p: Profile) => db.profiles.put(p);

export async function setProfilePassword(p: Profile, senha: string | null) {
  await db.profiles.put({ ...p, senha: senha ? await hashPassword(senha) : null });
}

export async function checkPassword(p: Profile, senha: string): Promise<boolean> {
  return p.senha ? verifyPassword(senha, p.senha) : true;
}

export async function deleteProfile(profileId: string) {
  await db.transaction('rw', [db.profiles, ...PROFILE_TABLES.map((t) => db[t])], async () => {
    for (const t of PROFILE_TABLES) await db[t].where('profileId').equals(profileId).delete();
    await db.profiles.delete(profileId);
  });
}

export function defaultProfile(): Omit<Profile, 'id' | 'senha' | 'criadoEm'> {
  return { nome: '', sexo: 'M', nascimento: '1980-01-01', alturaCm: 175, fatorAtividade: 1.5, ritmoPct: 0.5, janelaDias: 21, macros: { ...DEFAULT_MACROS } };
}

/* ---------- Diário alimentar ---------- */

export const logsOn = (profileId: string, data: ISODate) => db.logs.where('[profileId+data]').equals([profileId, data]).toArray();

export async function addLog(profileId: string, data: ISODate, refeicao: Meal, food: Food, gramas: number) {
  const log: FoodLog = { id: uid(), profileId, data, refeicao, foodId: food.id, nome: food.nome, gramas, n: scale(food.per100, gramas), ...(food.cob ? { cob: food.cob } : {}) };
  await db.logs.add(log);
  return log;
}

export const deleteLog = (id: string) => db.logs.delete(id);

export async function updateLogGrams(log: FoodLog, gramas: number) {
  const food = await db.foods.get(log.foodId);
  const per100 = food?.per100 ?? scale(log.n, 100 / log.gramas);
  await db.logs.put({ ...log, gramas, n: scale(per100, gramas) });
}

export async function setDayComplete(profileId: string, date: ISODate, completo: boolean) {
  await db.dayMeta.put({ profileId, date, completo });
}

export async function dayMeta(profileId: string, date: ISODate): Promise<DayMeta | undefined> {
  return db.dayMeta.get([profileId, date]);
}

/* ---------- Apple Health e medidas ---------- */

/** Tipos de treino que costumam ter GPS. */
const GPS_TYPES = new Set(['Walking', 'Running', 'Hiking', 'Cycling', 'Wheelchair', 'WheelchairWalkPace', 'WheelchairRunPace', 'CrossCountrySkiing', 'DownhillSkiing', 'Snowboarding', 'Rowing', 'Paddling', 'Swimming', 'Skating', 'Golf', 'Climbing']);

/**
 * Treinos já gravados, antes de `before`, que não têm rota mas poderiam ter: citam um arquivo
 * de rota no Health ou são atividades ao ar livre. A importação procura as rotas deles no ZIP.
 */
export async function workoutsMissingRoute(profileId: string, before: ISODate) {
  const ws = await db.workouts.where('[profileId+date]').between([profileId, '0000-00-00'], [profileId, before], true, false).toArray();
  return ws
    .filter((w) => !w.hasRoute && (w.routeFile || (GPS_TYPES.has(w.type) && w.indoor !== true)))
    .map((w) => ({ id: w.id, date: w.date, startMs: w.startMs, endMs: w.endMs, routeFile: w.routeFile, routeFiles: w.routeFiles, indoor: w.indoor }));
}

export async function saveHealthDays(profileId: string, days: DailyHealth[]) {
  await db.health.bulkPut(days.map((d) => ({ ...d, profileId })));
  await setMeta(profileId, 'ultimaImportacaoHealth', { em: new Date().toISOString(), ultimoDia: days.at(-1)?.date ?? null, dias: days.length });
}

/** Grava uma importação completa: dias, treinos e rotas. Os registros de exercícios do usuário não são tocados. */
export async function saveHealthImport(profileId: string, r: { days: DailyHealth[]; workouts: HealthWorkout[]; routes: (WorkoutRoute & { workoutId: string })[]; pressures?: HealthBP[] }) {
  await db.transaction('rw', db.workouts, db.routes, db.bloodPressure, async () => {
    await saveHealthPressures(profileId, r.pressures ?? []);
    const withRoute = new Set((await db.routes.where('profileId').equals(profileId).primaryKeys()).map((k) => k[1]));
    for (const x of r.routes) withRoute.add(x.workoutId);
    await db.workouts.bulkPut(r.workouts.map((w) => ({ ...w, profileId, hasRoute: withRoute.has(w.id) || undefined })));
    await db.routes.bulkPut(r.routes.map((x) => ({ ...x, profileId })));
    // Rotas achadas para treinos de importações anteriores (que não vieram nesta).
    const novos = new Set(r.workouts.map((w) => w.id));
    for (const x of r.routes) if (!novos.has(x.workoutId)) await db.workouts.update([profileId, x.workoutId], { hasRoute: true });
  });
  await saveHealthDays(profileId, r.days);
}

export const healthDays = (profileId: string) => db.health.where('profileId').equals(profileId).toArray();

export const measurements = (profileId: string) => db.measurements.where('profileId').equals(profileId).sortBy('data');

export async function saveMeasurement(m: Omit<Measurement, 'id'> & { id?: string }) {
  await db.measurements.put({ ...m, id: m.id ?? uid() });
}

export const deleteMeasurement = (id: string) => db.measurements.delete(id);

/* ---------- Pressão arterial ---------- */

export const pressuresBetween = (profileId: string, from: ISODate, to: ISODate) =>
  db.bloodPressure.where('[profileId+data]').between([profileId, from], [profileId, to], true, true).toArray()
    .then((xs) => xs.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)));

export async function savePressure(r: Omit<BPRow, 'id' | 'fonte'> & { id?: string; fonte?: BPRow['fonte'] }): Promise<BPRow> {
  const row: BPRow = { ...r, id: r.id ?? uid(), fonte: r.fonte ?? 'manual' };
  await db.bloodPressure.put(row);
  return row;
}
export const deletePressure = (id: string) => db.bloodPressure.delete(id);

/**
 * Medidas vindas do Health: o id é fixo pelo horário, então reimportar não duplica.
 * Uma medida do Health que o usuário apagou volta na próxima importação completa (é o dado do Health).
 */
export async function saveHealthPressures(profileId: string, ps: HealthBP[]) {
  if (!ps.length) return;
  await db.bloodPressure.bulkPut(ps.map((p) => ({ id: p.id, profileId, data: p.data, hora: p.hora, sis: p.sis, dia: p.dia, fonte: 'health' as const, obs: p.source || undefined })));
}

/* ---------- Treinos ---------- */

/** Treinos do Health no período, sem as rotas (que ficam em outra tabela). */
export const workoutsBetween = (profileId: string, from: ISODate, to: ISODate) =>
  db.workouts.where('[profileId+date]').between([profileId, from], [profileId, to], true, true).toArray();
export const getWorkout = (profileId: string, id: string) => db.workouts.get([profileId, id]);
export const getRoute = (profileId: string, workoutId: string): Promise<RouteRow | undefined> => db.routes.get([profileId, workoutId]);

export const logsBetween = (profileId: string, from: ISODate, to: ISODate) =>
  db.workoutLogs.where('[profileId+data]').between([profileId, from], [profileId, to], true, true).toArray();
export const getWorkoutLog = (id: string) => db.workoutLogs.get(id);
export const logForWorkout = (profileId: string, workoutId: string) => db.workoutLogs.where('[profileId+workoutId]').equals([profileId, workoutId]).first();

export async function saveWorkoutLog(l: Omit<WorkoutLog, 'id' | 'criadoEm'> & { id?: string; criadoEm?: string }): Promise<WorkoutLog> {
  const log: WorkoutLog = { ...l, id: l.id ?? uid(), criadoEm: l.criadoEm ?? new Date().toISOString() };
  await db.workoutLogs.put(log);
  return log;
}
export const deleteWorkoutLog = (id: string) => db.workoutLogs.delete(id);

/** Última sessão registrada (de preferência com o mesmo título), para repetir os exercícios. */
export async function lastWorkoutLog(profileId: string, titulo?: string, antesDe?: ISODate): Promise<WorkoutLog | undefined> {
  const all = (await db.workoutLogs.where('profileId').equals(profileId).toArray())
    .filter((l) => l.exercicios.length && (!antesDe || l.data <= antesDe))
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
  return (titulo && all.find((l) => l.titulo === titulo)) || all[0];
}

/** Nomes de exercícios já usados pelo perfil, do mais frequente ao menos. */
export async function exerciseNames(profileId: string): Promise<string[]> {
  const count = new Map<string, number>();
  await db.workoutLogs.where('profileId').equals(profileId).each((l) => {
    for (const e of l.exercicios) if (e.nome) count.set(e.nome, (count.get(e.nome) ?? 0) + 1);
  });
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

export type { HealthWorkoutRow };

/* ---------- Metadados ---------- */

export async function getMeta<T>(profileId: string, key: string): Promise<T | undefined> {
  return (await db.meta.get([profileId, key]))?.value as T | undefined;
}
export const setMeta = (profileId: string, key: string, value: unknown) => db.meta.put({ profileId, key, value });

/* ---------- Série diária e meta calórica ---------- */

export type SeriesDay = DayPoint & Omit<Partial<HealthDay>, 'weight' | 'fatPct'>;

/** Junta Apple Health, medidas manuais e diário numa série por dia. */
export async function dailySeries(profileId: string, from: ISODate, to: ISODate): Promise<SeriesDay[]> {
  const [health, meas, logs, metas] = await Promise.all([
    db.health.where('[profileId+date]').between([profileId, from], [profileId, to], true, true).toArray(),
    db.measurements.where('[profileId+data]').between([profileId, from], [profileId, to], true, true).toArray(),
    db.logs.where('[profileId+data]').between([profileId, from], [profileId, to], true, true).toArray(),
    db.dayMeta.where('[profileId+date]').between([profileId, from], [profileId, to], true, true).toArray()
  ]);
  const h = new Map(health.map((x) => [x.date, x]));
  const m = new Map<ISODate, Measurement>();
  for (const x of meas) m.set(x.data, { ...m.get(x.data), ...x });
  const intake = new Map<ISODate, number>();
  for (const l of logs) intake.set(l.data, (intake.get(l.data) ?? 0) + (l.n.kcal ?? 0));
  const done = new Map(metas.map((x) => [x.date, x.completo]));
  return dateRange(from, to).map((date) => {
    const hd = h.get(date), md = m.get(date);
    return {
      ...hd,
      date,
      weight: hd?.weight ?? md?.pesoKg ?? null,
      fatPct: hd?.fatPct ?? md?.gorduraPct ?? null,
      intakeKcal: intake.has(date) ? Math.round(intake.get(date)!) : null,
      complete: done.get(date) ?? false
    };
  });
}

export interface DayPlan {
  target: WeeklyTarget;
  estimate: TdeeEstimate;
  macros: MacroTargets;
  peso: number | null;
}

/**
 * Meta da semana: calculada na primeira abertura da semana e guardada,
 * com variação limitada em relação à semana anterior.
 */
export async function weeklyPlan(profile: Profile, on: ISODate = today(), force = false): Promise<DayPlan> {
  const semana = weekStart(on);
  const end = addDays(semana, -1);
  const series = await dailySeries(profile.id, addDays(end, -120), on);
  const trend = trendWeights(series.filter((d) => d.date <= on));
  const peso = [...trend].reverse().find((t) => t.trend != null)?.trend ?? null;
  const body = { sex: profile.sexo, age: ageOn(profile.nascimento, on), heightCm: profile.alturaCm, activityFactor: profile.fatorAtividade };
  const estimate = estimateTdee(series, body, { end, windowDays: profile.janelaDias });

  let target = await db.targets.get([profile.id, semana]);
  if (!target || force) {
    const prev = await db.targets.get([profile.id, addDays(semana, -7)]);
    const t = calorieTarget({ tdee: estimate.tdee, bmr: estimate.bmr, weight: peso ?? pesoPadrao(profile.sexo), sex: profile.sexo, ratePctPerWeek: profile.ritmoPct, previous: prev?.kcal ?? null });
    target = { profileId: profile.id, semana, kcal: t.kcal, tdee: estimate.tdee, metodo: estimate.method, bmr: estimate.bmr, pesoTendencia: peso, limitadoPor: t.limitedBy, criadoEm: new Date().toISOString() };
    await db.targets.put(target);
  }
  return { target, estimate, macros: macroTargets(target.kcal, peso ?? pesoPadrao(profile.sexo), profile.macros), peso };
}

export const targetsHistory = (profileId: string) => db.targets.where('profileId').equals(profileId).sortBy('semana');

export async function totalsOn(profileId: string, data: ISODate): Promise<Nutrients> {
  return sum((await logsOn(profileId, data)).map((l) => l.n));
}

/** Todos os nutrientes do dia, com a cobertura (quanto do que foi comido tem dado de cada um). */
export async function fullTotalsOn(profileId: string, data: ISODate): Promise<{ total: Nutrients; cob: Coverage }> {
  return sumKnown((await logsOn(profileId, data)).map((l) => ({ n: l.n, gramas: l.gramas, cob: l.cob })));
}

/* ---------- Nutrientes x DRI ---------- */

export interface NutrientReport {
  de: ISODate; ate: ISODate;
  /** Dias usados na média. */
  dias: ISODate[];
  /** true se a média usa só dias marcados como completos. */
  soCompletos: boolean;
  media: Nutrients;
  cob: Coverage;
  idade: number;
  peso: number | null;
  /** null para menores de 14 anos (sem tabela no app). */
  resultados: DriResult[] | null;
  logs: FoodLog[];
}

/**
 * Média diária dos últimos `janela` dias comparada com as DRIs do perfil.
 * Usa os dias marcados como completos; se não houver, os dias com registro antes de hoje.
 */
export async function nutrientReport(profile: Profile, janela = 14, on: ISODate = today()): Promise<NutrientReport> {
  const de = addDays(on, -(janela - 1));
  const [logs, metas] = await Promise.all([
    db.logs.where('[profileId+data]').between([profile.id, de], [profile.id, on], true, true).toArray(),
    db.dayMeta.where('[profileId+date]').between([profile.id, de], [profile.id, on], true, true).toArray()
  ]);
  const comRegistro = new Set(logs.map((l) => l.data));
  let dias = metas.filter((m) => m.completo && comRegistro.has(m.date)).map((m) => m.date).sort();
  const soCompletos = dias.length > 0;
  if (!soCompletos) dias = [...comRegistro].filter((d) => d < on).sort();
  const usados = logs.filter((l) => dias.includes(l.data));
  const { total, cob } = sumKnown(usados.map((l) => ({ n: l.n, gramas: l.gramas, cob: l.cob })));
  const media = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) media[k] = total[k] == null || !dias.length ? null : total[k]! / dias.length;
  const idade = ageOn(profile.nascimento, on);
  const plan = await weeklyPlan(profile, on);
  const refs = driFor({ sexo: profile.sexo, idade, pesoKg: plan.peso, kcal: media.kcal || plan.target.kcal });
  return { de, ate: on, dias, soCompletos, media, cob, idade, peso: plan.peso, resultados: refs && dias.length ? evaluate(refs, media, cob) : null, logs: usados };
}

/** Onde procurar sugestões: lista do perfil, receitas da casa e o resto do banco (menos os excluídos). */
export async function suggestionPool(profileId: string, on: ISODate = today()): Promise<Candidate[]> {
  const [foods, prefs] = await Promise.all([db.foods.toArray(), foodPrefs(profileId)]);
  const pref = new Map(prefs.map((p) => [p.foodId, p]));
  const out: Candidate[] = [];
  for (const f of foods) {
    const st = effectiveStatus(pref.get(f.id), on);
    if (st === 'excluido' || st === 'pausado') continue;
    out.push({ food: f, origem: f.fonte === 'Receita' ? 'receita' : st === 'ativo' ? 'lista' : 'catalogo' });
  }
  return out;
}

/* ---------- Exames ---------- */

export async function importExams(profileId: string, f: ExamImportFile): Promise<{ indicadores: number; resultados: number; ignorados: number }> {
  const inds = new Map(f.indicadores.map((i) => [i.id, i]));
  let ignorados = 0;
  await db.transaction('rw', db.examIndicators, db.examResults, async () => {
    await db.examIndicators.bulkPut(f.indicadores.map((i) => ({ ...i, profileId })));
    const existing = await db.examResults.where('profileId').equals(profileId).toArray();
    const seen = new Set(existing.map((r) => r.indicador + '|' + r.data));
    const novos = [];
    for (const r of f.resultados) {
      const k = r.indicador + '|' + r.data;
      if (seen.has(k)) { ignorados++; continue; }
      seen.add(k);
      const ind = inds.get(r.indicador)!;
      novos.push({ id: uid(), profileId, indicador: r.indicador, data: r.data, valor: r.valor, ref_min: r.ref_min ?? ind.ref_min, ref_max: r.ref_max ?? ind.ref_max, laboratorio: r.laboratorio, obs: r.obs });
    }
    await db.examResults.bulkAdd(novos);
  });
  return { indicadores: f.indicadores.length, resultados: f.resultados.length - ignorados, ignorados };
}

export const examIndicators = (profileId: string) => db.examIndicators.where('profileId').equals(profileId).toArray();
export const examResults = (profileId: string) => db.examResults.where('profileId').equals(profileId).toArray();
export const deleteExamResult = (id: string) => db.examResults.delete(id);
export async function addExamResult(r: Omit<import('./core/exams').ExamResult, 'id'>) {
  await db.examResults.add({ ...r, id: uid() });
}

/* ---------- Rotina ---------- */

export const routine = (profileId: string) => db.routine.where('profileId').equals(profileId).toArray();
export const saveBlock = (profileId: string, b: RoutineBlock) => db.routine.put({ ...b, profileId });
export const deleteBlock = (id: string) => db.routine.delete(id);

/** Semana-base do estudo: superior/inferior 4x por semana, mais medições e exportação. */
export async function seedRoutine(profileId: string) {
  const b = (titulo: string, categoria: RoutineBlock['categoria'], dias: number[], inicio: string, duracaoMin: number, alarmeMin: number | null): RoutineBlock =>
    ({ id: uid(), titulo, categoria, dias, inicio, duracaoMin, alarmeMin, ativo: true });
  const blocks = [
    b('Treino Superior A', 'Treino', [0], '07:00', 60, 15),
    b('Treino Inferior A', 'Treino', [1], '07:00', 60, 15),
    b('Treino Superior B', 'Treino', [3], '07:00', 60, 15),
    b('Treino Inferior B', 'Treino', [4], '07:00', 60, 15),
    b('Pesagem', 'Medição', [0, 1, 2, 3, 4, 5, 6], '06:30', 5, 0),
    b('Circunferências e revisão semanal', 'Medição', [0], '06:40', 15, 0),
    b('Exportar Apple Health', 'Outro', [6], '20:00', 10, 0),
    b('Cardápio e compras', 'Compras', [5], '10:00', 30, 30)
  ];
  await db.routine.bulkPut(blocks.map((x) => ({ ...x, profileId })));
}

/* ---------- Backup criptografado ---------- */

export interface BackupContent {
  app: 'rsbhealth';
  versao: 1;
  criadoEm: string;
  perfil: Profile;
  alimentosProprios: Food[];
  /** Dados compartilhados da casa (backups antigos não têm). */
  receitas?: Recipe[];
  compras?: ShoppingItem[];
  tabelas: Record<string, unknown[]>;
}

export async function exportProfile(profileId: string): Promise<BackupContent> {
  const perfil = (await db.profiles.get(profileId))!;
  const tabelas: Record<string, unknown[]> = {};
  for (const t of PROFILE_TABLES) tabelas[t] = await db[t].where('profileId').equals(profileId).toArray();
  const alimentosProprios = (await db.foods.toArray()).filter((f) => f.fonte !== 'TACO');
  return { app: 'rsbhealth', versao: 1, criadoEm: new Date().toISOString(), perfil, alimentosProprios, receitas: await db.recipes.toArray(), compras: await db.shopping.toArray(), tabelas };
}

export async function encryptedBackup(profileId: string, senha: string): Promise<EncryptedFile> {
  const content = await exportProfile(profileId);
  const enc = await encryptText(JSON.stringify(content), senha);
  await setMeta(profileId, 'ultimoBackup', new Date().toISOString());
  return enc;
}

/** Restaura um perfil do backup, substituindo os dados desse perfil neste aparelho. */
export async function restoreBackup(file: EncryptedFile, senha: string): Promise<Profile> {
  return applyContent(JSON.parse(await decryptText(file, senha)) as BackupContent);
}

/** Grava o conteúdo de um backup (ou da sincronização), substituindo os dados desse perfil neste aparelho. */
export async function applyContent(content: BackupContent): Promise<Profile> {
  if (content.app !== 'rsbhealth') throw new Error('Backup de outro app.');
  const pid = content.perfil.id;
  await db.transaction('rw', [db.profiles, db.foods, db.recipes, db.shopping, ...PROFILE_TABLES.map((t) => db[t])], async () => {
    for (const t of PROFILE_TABLES) await db[t].where('profileId').equals(pid).delete();
    await db.profiles.put(content.perfil);
    await db.foods.bulkPut(content.alimentosProprios);
    // Receitas e compras são da casa: junta com as deste aparelho (o backup vence em caso de mesmo id).
    if (content.receitas) await db.recipes.bulkPut(content.receitas);
    if (content.compras) await db.shopping.bulkPut(content.compras);
    for (const t of PROFILE_TABLES) await (db[t] as any).bulkPut(content.tabelas[t] ?? []);
  });
  return content.perfil;
}

/* ---------- Plano de treino e equipamentos ---------- */

export async function getEquipment(profileId: string): Promise<EquipmentSets> {
  return (await getMeta<EquipmentSets>(profileId, 'equipamentos')) ?? structuredClone(DEFAULT_EQUIPMENT);
}
export const setEquipment = (profileId: string, e: EquipmentSets) => setMeta(profileId, 'equipamentos', e);

export const listPlans = async (profileId: string) =>
  (await db.trainingPlans.where('profileId').equals(profileId).toArray()).sort((a, b) => Number(b.ativo) - Number(a.ativo) || b.criadoEm.localeCompare(a.criadoEm));
export const getPlan = (id: string) => db.trainingPlans.get(id);
export async function activePlan(profileId: string): Promise<TrainingPlan | undefined> {
  return (await db.trainingPlans.where('profileId').equals(profileId).toArray()).find((p) => p.ativo);
}

/** Grava o plano; se ele for o ativo, os outros do perfil deixam de ser. */
export async function savePlan(p: Omit<TrainingPlan, 'id' | 'criadoEm'> & { id?: string; criadoEm?: string }): Promise<TrainingPlan> {
  const plan: TrainingPlan = { ...p, id: p.id ?? uid(), criadoEm: p.criadoEm ?? new Date().toISOString() };
  await db.transaction('rw', db.trainingPlans, async () => {
    if (plan.ativo) {
      const outros = (await db.trainingPlans.where('profileId').equals(plan.profileId).toArray()).filter((x) => x.id !== plan.id && x.ativo);
      await db.trainingPlans.bulkPut(outros.map((x) => ({ ...x, ativo: false })));
    }
    await db.trainingPlans.put(plan);
  });
  return plan;
}
export const deletePlan = (id: string) => db.trainingPlans.delete(id);

/** Índice do último dia do plano feito (sessão mais recente com esse plano). */
export async function lastPlanDay(profileId: string, planoId: string): Promise<number | null> {
  const logs = await db.workoutLogs.where('[profileId+planoId]').equals([profileId, planoId]).toArray();
  logs.sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
  return logs[0]?.planoDia ?? null;
}

/** Séries da última vez que o exercício foi feito (pelo id do catálogo ou, em registros antigos, pelo nome). */
export async function lastSetsFor(profileId: string, ex: { exId?: string; nome: string }, excluirLogId?: string): Promise<{ data: ISODate; series: ExerciseSet[] } | null> {
  const logs = (await db.workoutLogs.where('profileId').equals(profileId).toArray())
    .filter((l) => l.id !== excluirLogId)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
  for (const l of logs) {
    const e = l.exercicios.find((x) => (ex.exId && x.exId === ex.exId) || x.nome === ex.nome);
    if (e && e.series.length) return { data: l.data, series: e.series };
  }
  return null;
}

type PlanItem = TrainingPlan['dias'][number]['exercicios'][number] & { meta?: GoalMeta; presc?: string };
const toEntry = (e: PlanItem): ExerciseEntry => ({
  nome: e.nome,
  exId: e.exId || undefined,
  obs: e.obs,
  meta: e.meta,
  alvo: { series: e.series, repsMin: e.repsMin, repsMax: e.repsMax, segundos: e.segundos ?? null, descansoSeg: e.descansoSeg, incrementoKg: e.incrementoKg, texto: e.presc },
  series: Array.from({ length: e.series }, () => ({ reps: null, kg: null, seg: null }))
});

/**
 * Cria a sessão de um dia do plano, com os exercícios e metas; as séries ficam em branco para preencher.
 * Com metas de desempenho ativas, o dia já vem com os blocos de barra e corrida do nível atual.
 */
export async function startPlanSession(profileId: string, plan: TrainingPlan, dia: number, data: ISODate = today()): Promise<WorkoutLog> {
  const st = await currentGoalStatus(profileId, data);
  const d = applyGoals(plan.dias, dia, st, plan.minutos, estimateMinutes);
  return saveWorkoutLog({ profileId, data, titulo: d.nome, exercicios: d.exercicios.map(toEntry), planoId: plan.id, planoDia: dia, esforco: null, duracaoMin: null });
}

/* ---------- Metas de desempenho (barra fixa, corrida) ---------- */

export const getGoals = async (profileId: string): Promise<GoalSettings> => {
  const g = await getMeta<Partial<GoalSettings>>(profileId, 'metas');
  return { barra: { ...DEFAULT_GOALS.barra, ...g?.barra }, corrida: { ...DEFAULT_GOALS.corrida, ...g?.corrida } };
};
/** Metas ligadas no perfil? (sem registro, ficam desligadas até a pessoa ativar.) */
export const goalsEnabled = async (profileId: string) => (await getMeta<GoalSettings>(profileId, 'metas')) != null;
export const saveGoals = (profileId: string, g: GoalSettings) => setMeta(profileId, 'metas', g);
export const goalTests = async (profileId: string) => (await getMeta<GoalTest[]>(profileId, 'metasTestes')) ?? [];
export async function addGoalTest(profileId: string, t: Omit<GoalTest, 'id'>): Promise<void> {
  await setMeta(profileId, 'metasTestes', [...(await goalTests(profileId)), { ...t, id: uid() }]);
}
export async function deleteGoalTest(profileId: string, id: string): Promise<void> {
  await setMeta(profileId, 'metasTestes', (await goalTests(profileId)).filter((t) => t.id !== id));
}

/** Testes vindos das sessões (para mostrar no histórico das metas). */
export async function sessionGoalTests(profileId: string): Promise<GoalTest[]> {
  const out: GoalTest[] = [];
  await db.workoutLogs.where('profileId').equals(profileId).each((l) => {
    for (const e of l.exercicios) {
      if (e.meta === 'barraTeste' && e.series.some((s) => s.reps != null)) out.push({ id: l.id, data: l.data, tipo: 'barra', valor: Math.max(...e.series.map((s) => s.reps ?? 0)), fonte: 'sessao' });
      const seg = e.meta === 'corridaTeste' ? e.series.find((s) => s.seg)?.seg : null;
      if (seg) out.push({ id: l.id, data: l.data, tipo: 'corrida', valor: seg, fonte: 'sessao' });
    }
  });
  return out;
}

/** Nível atual das metas, ou null se o perfil não ativou nenhuma. */
export async function currentGoalStatus(profileId: string, hoje: ISODate = today()): Promise<GoalStatus | null> {
  if (!(await goalsEnabled(profileId))) return null;
  const cfg = await getGoals(profileId);
  if (!cfg.barra.ativo && !cfg.corrida.ativo) return null;
  const [testes, logs, corridas] = await Promise.all([
    goalTests(profileId),
    db.workoutLogs.where('profileId').equals(profileId).toArray(),
    workoutsBetween(profileId, addDays(hoje, -42), hoje)
  ]);
  const entradas: LoggedEntry[] = logs.filter((l) => l.data <= hoje).flatMap((l) => l.exercicios.map((e) => ({ logId: l.id, data: l.data, meta: e.meta, exId: e.exId, series: e.series })));
  return goalStatus(cfg, testes, entradas, corridas, hoje);
}

/** Sessão de corrida avulsa (metas com a corrida fora dos dias do plano). */
export async function startRunSession(profileId: string, tipo: 'corridaInt' | 'corridaCont', data: ISODate = today()): Promise<WorkoutLog> {
  const st = await currentGoalStatus(profileId, data);
  if (!st) throw new Error('Metas desligadas.');
  const bloco = corridaBlock(st, tipo);
  const titulo = bloco.some((b) => b.meta === 'corridaTeste') ? 'Corrida · teste' : tipo === 'corridaInt' ? 'Corrida · tiros' : 'Corrida · contínua';
  return saveWorkoutLog({ profileId, data, titulo, exercicios: bloco.map(toEntry), esforco: null, duracaoMin: null });
}

/* ---------- Receitas (compartilhadas) ---------- */

export const listRecipes = async () => (await db.recipes.toArray()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
export const getRecipe = (id: string) => db.recipes.get(id);

async function foodMap(): Promise<Map<string, Food>> {
  return new Map((await db.foods.toArray()).map((f) => [f.id, f]));
}

/** Grava a receita e o alimento correspondente (para o diário). */
export async function saveRecipe(r: Omit<Recipe, 'id' | 'criadoEm'> & { id?: string; criadoEm?: string }): Promise<Recipe> {
  const rec: Recipe = { ...r, id: r.id ?? uid(), criadoEm: r.criadoEm ?? new Date().toISOString() };
  const foods = await foodMap();
  await db.transaction('rw', db.recipes, db.foods, async () => {
    await db.recipes.put(rec);
    await db.foods.put(recipeAsFood(rec, foods));
  });
  return rec;
}
/** Apaga a receita; o que já foi registrado no diário guarda uma cópia dos nutrientes. */
export async function deleteRecipe(id: string) {
  await db.transaction('rw', db.recipes, db.foods, async () => {
    await db.recipes.delete(id);
    await db.foods.delete(recipeFoodId(id));
  });
}

/* ---------- Cardápio semanal (por perfil) ---------- */

export const getMenu = (profileId: string, semana: ISODate) => db.menus.get([profileId, semana]);
export const saveMenu = (m: WeekMenu) => db.menus.put(m);
export const deleteMenu = (profileId: string, semana: ISODate) => db.menus.delete([profileId, semana]);

/** Gera o cardápio da semana com a meta calórica e os macros do perfil. */
export async function generateWeekMenu(profile: Profile, semana: ISODate): Promise<{ menu: WeekMenu | null; faltam: string[] }> {
  const [plan, ativos, receitas, foods] = await Promise.all([weeklyPlan(profile, semana), activeFoods(profile.id, semana), listRecipes(), foodMap()]);
  const alimentos = ativos.filter((f) => f.fonte !== 'Receita');
  const faltam = missingRoles(alimentos).map((r) => ROLE_PT[r]);
  if (faltam.length) return { menu: null, faltam };
  const menu = generateMenu({ profileId: profile.id, semana, datas: dateRange(semana, addDays(semana, 6)), alvo: plan.macros, alimentos, receitas, todosAlimentos: foods });
  await saveMenu(menu);
  return { menu, faltam: [] };
}

/** Registra no diário o que o cardápio previa para a refeição (dá para ajustar as gramas depois). */
export async function logPlannedMeal(profileId: string, data: ISODate, refeicao: Meal): Promise<number> {
  const menu = await getMenu(profileId, weekStart(data));
  const m = menu?.dias.find((d) => d.data === data)?.refeicoes.find((r) => r.refeicao === refeicao);
  if (!m) return 0;
  const foods = await foodMap();
  let n = 0;
  for (const it of m.itens) {
    const f = foods.get(it.foodId);
    if (!f) continue;
    await addLog(profileId, data, refeicao, f, it.gramas);
    n++;
  }
  return n;
}

/* ---------- Lista de compras (compartilhada) ---------- */

export const shoppingList = () => db.shopping.toArray();
export const saveShoppingItem = (i: ShoppingItem) => db.shopping.put(i);
export const deleteShoppingItem = (id: string) => db.shopping.delete(id);
export async function addManualItem(nome: string, quantidade: string, categoria = 'Outros') {
  await db.shopping.add({ id: uid(), nome, quantidade: quantidade || undefined, categoria, comprado: false, origem: 'manual' });
}
export const clearBought = () => db.shopping.filter((i) => i.comprado).delete();

/** Refaz os itens do cardápio somando os cardápios da semana dos perfis escolhidos; itens manuais ficam. */
export async function buildShopping(semana: ISODate, profileIds: string[]): Promise<number> {
  const menus = (await Promise.all(profileIds.map((p) => getMenu(p, semana)))).filter((m): m is WeekMenu => !!m);
  const recipes = new Map((await db.recipes.toArray()).map((r) => [r.id, r]));
  const novos = aggregateMenus(menus, recipes, await foodMap());
  await db.transaction('rw', db.shopping, async () => {
    const merged = mergeShopping(await db.shopping.toArray(), novos, uid);
    await db.shopping.clear();
    await db.shopping.bulkPut(merged);
  });
  return novos.length;
}
