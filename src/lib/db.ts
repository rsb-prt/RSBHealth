import Dexie, { type Table } from 'dexie';
import type { ISODate } from './core/dates';
import type { Food, FoodPref } from './core/foods';
import type { Coverage, Nutrients } from './core/nutrients';
import type { DailyHealth, HealthWorkout, WorkoutRoute } from './core/healthParse';
import type { ExamIndicator, ExamResult } from './core/exams';
import type { RoutineBlock } from './core/ics';
import type { PasswordHash } from './core/crypto';
import type { MacroSettings } from './core/macros';
import type { Sex } from './core/energy';
import type { BPReading } from './core/pressure';
import type { TrainingPlan } from './core/trainingPlan';
import type { GoalMeta } from './core/goals';
import type { Recipe } from './core/recipes';
import type { WeekMenu } from './core/menuPlan';
import type { ShoppingItem } from './core/shopping';
import type { SyncKey } from './core/crypto';

/**
 * Todo dado pessoal leva profileId. Alimentos, receitas e lista de compras são compartilhados
 * (a casa toda); se um dia houver contas, eles ganham um id de grupo/casa.
 * O resto do app usa repo.ts e não conversa direto com o IndexedDB.
 */
export interface Profile {
  id: string;
  nome: string;
  sexo: Sex;
  nascimento: ISODate;
  alturaCm: number;
  fatorAtividade: number;
  ritmoPct: number;
  janelaDias: number;
  macros: MacroSettings;
  senha: PasswordHash | null;
  criadoEm: string;
}

export type Meal = 'Café da manhã' | 'Almoço' | 'Lanche' | 'Jantar' | 'Ceia';
export const MEALS: Meal[] = ['Café da manhã', 'Almoço', 'Lanche', 'Jantar', 'Ceia'];

export interface FoodLog {
  id: string;
  profileId: string;
  data: ISODate;
  refeicao: Meal;
  foodId: string;
  /** Nome e nutrientes copiados no momento do registro: o histórico não muda se o alimento mudar. */
  nome: string;
  gramas: number;
  n: Nutrients;
  /** Receita com ingrediente sem dado: fração conhecida de cada nutriente. */
  cob?: Coverage;
}

export interface HealthDay extends DailyHealth { profileId: string }

export interface HealthWorkoutRow extends HealthWorkout { profileId: string }
/** Rota GPS: fica numa tabela à parte e só é lida quando o treino é aberto. */
export interface RouteRow extends WorkoutRoute { profileId: string; workoutId: string }

export interface ExerciseSet { reps?: number | null; kg?: number | null; seg?: number | null }
/** Meta do plano copiada para a sessão (o histórico não muda se o plano mudar). */
export interface ExerciseTarget { series: number; repsMin: number; repsMax: number; segundos?: number | null; descansoSeg: number; incrementoKg?: number; /** Prescrição em texto (blocos de metas: tiros, testes). */ texto?: string }
/** exId liga ao catálogo (free-exercise-db); entradas antigas ou livres só têm o nome. */
/** meta: o exercício veio de uma meta de desempenho (barra, corrida); testes atualizam o nível. */
export interface ExerciseEntry { nome: string; series: ExerciseSet[]; obs?: string; exId?: string; alvo?: ExerciseTarget; meta?: GoalMeta }

/**
 * Sessão registrada pelo usuário. Pode estar associada a um treino do Apple Health (workoutId)
 * ou existir sozinha (treino sem o Watch). Reimportar o Health nunca altera estes registros.
 */
export interface WorkoutLog {
  id: string;
  profileId: string;
  data: ISODate;
  workoutId?: string;
  titulo: string;
  /** Sessão feita a partir de um plano: qual plano e qual dia (índice em plan.dias). */
  planoId?: string;
  planoDia?: number;
  exercicios: ExerciseEntry[];
  /** Percepção de esforço, 1 a 10. */
  esforco?: number | null;
  duracaoMin?: number | null;
  obs?: string;
  criadoEm: string;
}

export interface DayMeta { profileId: string; date: ISODate; completo: boolean }

export interface Measurement {
  id: string;
  profileId: string;
  data: ISODate;
  pesoKg?: number;
  gorduraPct?: number;
  cinturaCm?: number;
  abdomenCm?: number;
  peitoralCm?: number;
  /** Braço direito (antes do campo do braço esquerdo existir, era só "braço"). */
  bracoCm?: number;
  bracoEsqCm?: number;
  /** Coxa direita (antes do campo da coxa esquerda existir, era só "coxa"). */
  coxaCm?: number;
  coxaEsqCm?: number;
  obs?: string;
}

export interface WeeklyTarget {
  profileId: string;
  semana: ISODate; // segunda-feira
  kcal: number;
  tdee: number;
  metodo: string;
  bmr: number;
  pesoTendencia: number | null;
  limitadoPor: string[];
  criadoEm: string;
}

/** Pressão arterial: uma linha por medida. As do Health têm id estável ("hk-" + horário) para reimportar sem duplicar. */
export interface BPRow extends BPReading { profileId: string }

export interface Meta { profileId: string; key: string; value: unknown }

export class HealthDB extends Dexie {
  profiles!: Table<Profile, string>;
  foods!: Table<Food, string>;
  foodPrefs!: Table<FoodPref, [string, string]>;
  logs!: Table<FoodLog, string>;
  health!: Table<HealthDay, [string, string]>;
  dayMeta!: Table<DayMeta, [string, string]>;
  measurements!: Table<Measurement, string>;
  targets!: Table<WeeklyTarget, [string, string]>;
  examIndicators!: Table<ExamIndicator, [string, string]>;
  examResults!: Table<ExamResult, string>;
  routine!: Table<RoutineBlock & { profileId: string }, string>;
  meta!: Table<Meta, [string, string]>;
  workouts!: Table<HealthWorkoutRow, [string, string]>;
  routes!: Table<RouteRow, [string, string]>;
  workoutLogs!: Table<WorkoutLog, string>;
  bloodPressure!: Table<BPRow, string>;
  trainingPlans!: Table<TrainingPlan, string>;
  recipes!: Table<Recipe, string>;
  menus!: Table<WeekMenu, [string, string]>;
  shopping!: Table<ShoppingItem, string>;
  /** Só deste aparelho (nunca entra em backup nem sincronização): chaves de sincronização etc. */
  local!: Table<{ key: string; value: unknown }, string>;

  constructor(name = 'rsbhealth') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      foods: 'id, grupo, fonte',
      foodPrefs: '[profileId+foodId], profileId',
      logs: 'id, profileId, [profileId+data]',
      health: '[profileId+date], profileId',
      dayMeta: '[profileId+date], profileId',
      measurements: 'id, profileId, [profileId+data]',
      targets: '[profileId+semana], profileId',
      examIndicators: '[profileId+id], profileId',
      examResults: 'id, profileId, [profileId+indicador]',
      routine: 'id, profileId',
      meta: '[profileId+key], profileId'
    });
    this.version(2).stores({
      workouts: '[profileId+id], profileId, [profileId+date]',
      routes: '[profileId+workoutId], profileId',
      workoutLogs: 'id, profileId, [profileId+data], [profileId+workoutId]'
    });
    this.version(3).stores({
      bloodPressure: 'id, profileId, [profileId+data]'
    });
    this.version(4).stores({
      trainingPlans: 'id, profileId',
      workoutLogs: 'id, profileId, [profileId+data], [profileId+workoutId], [profileId+planoId]'
    });
    this.version(5).stores({
      recipes: 'id',
      menus: '[profileId+semana], profileId',
      shopping: 'id'
    });
    this.version(6).stores({ local: 'key' });
  }
}

export const PROFILE_TABLES = ['foodPrefs', 'logs', 'health', 'dayMeta', 'measurements', 'targets', 'examIndicators', 'examResults', 'routine', 'meta', 'workouts', 'routes', 'workoutLogs', 'bloodPressure', 'trainingPlans', 'menus'] as const;

export const db = new HealthDB();

/**
 * Hora da última alteração de dados (qualquer perfil ou dado da casa), para a sincronização saber
 * se há algo a enviar. Fica em memória e no localStorage do aparelho.
 */
let alteradoEm = Number(globalThis.localStorage?.getItem('alteradoEm') ?? 0);
let flush: ReturnType<typeof setTimeout> | undefined;
export const changedAt = () => alteradoEm;
function marcar() {
  alteradoEm = Date.now();
  if (!globalThis.localStorage || flush) return;
  flush = setTimeout(() => { flush = undefined; localStorage.setItem('alteradoEm', String(alteradoEm)); }, 500);
}
for (const t of [...PROFILE_TABLES, 'profiles', 'foods', 'recipes', 'shopping'] as const) {
  const tbl = db[t] as Table<any, any>;
  tbl.hook('creating', marcar);
  tbl.hook('updating', marcar);
  tbl.hook('deleting', marcar);
}

export async function getLocal<T>(key: string): Promise<T | undefined> {
  return (await db.local.get(key))?.value as T | undefined;
}
export const setLocal = (key: string, value: unknown) => db.local.put({ key, value });
export type { SyncKey };

export function uid(): string {
  return crypto.randomUUID();
}
