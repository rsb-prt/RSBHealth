import Dexie, { type Table } from 'dexie';
import type { ISODate } from './core/dates';
import type { Food, FoodPref } from './core/foods';
import type { Nutrients } from './core/nutrients';
import type { DailyHealth } from './core/healthParse';
import type { ExamIndicator, ExamResult } from './core/exams';
import type { RoutineBlock } from './core/ics';
import type { PasswordHash } from './core/crypto';
import type { MacroSettings } from './core/macros';
import type { Sex } from './core/energy';

/**
 * Todo dado pessoal leva profileId. Só o banco de alimentos é compartilhado.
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
}

export interface HealthDay extends DailyHealth { profileId: string }

export interface DayMeta { profileId: string; date: ISODate; completo: boolean }

export interface Measurement {
  id: string;
  profileId: string;
  data: ISODate;
  pesoKg?: number;
  gorduraPct?: number;
  cinturaCm?: number;
  abdomenCm?: number;
  bracoCm?: number;
  coxaCm?: number;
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
  }
}

export const PROFILE_TABLES = ['foodPrefs', 'logs', 'health', 'dayMeta', 'measurements', 'targets', 'examIndicators', 'examResults', 'routine', 'meta'] as const;

export const db = new HealthDB();

export function uid(): string {
  return crypto.randomUUID();
}
