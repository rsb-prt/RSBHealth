/**
 * Plano de treino para hipertrofia com déficit calórico, montado a partir do equipamento disponível.
 * Lógica pura: recebe o catálogo e devolve o plano; quem grava é o repo.
 */
import { isAvailable, type Exercise } from './exercises';
import type { Sex } from './energy';

export type SlotKind = 'principal' | 'secundario' | 'isolado' | 'core';

export interface PlanExercise {
  exId: string;
  nome: string;
  series: number;
  repsMin: number;
  repsMax: number;
  /** Exercícios de tempo (prancha): segundos por série no lugar de repetições. */
  segundos?: number | null;
  descansoSeg: number;
  /** Quanto subir a carga quando bater o topo da faixa (kg). Ausente = 2 kg. */
  incrementoKg?: number;
  obs?: string;
}

export interface PlanDay { nome: string; exercicios: PlanExercise[] }

export interface TrainingPlan {
  id: string;
  profileId: string;
  nome: string;
  local: 'casa' | 'academia';
  diasSemana: number;
  minutos: number;
  dias: PlanDay[];
  ativo: boolean;
  criadoEm: string;
  /** Perfil para o qual o plano foi montado (planos antigos não têm: valem como masculino). */
  sexo?: Sex;
}

interface Candidate { id: string; obs?: string; /** Nome no plano quando a variação difere da do catálogo. */ nome?: string; /** Equipamento exigido quando difere do catálogo. */ requer?: string[] }
interface Slot { tipo: SlotKind; candidatos: Candidate[]; segundos?: number }

const PRESC: Record<SlotKind, { series: number; repsMin: number; repsMax: number; descansoSeg: number }> = {
  principal: { series: 4, repsMin: 6, repsMax: 10, descansoSeg: 120 },
  secundario: { series: 3, repsMin: 8, repsMax: 12, descansoSeg: 90 },
  isolado: { series: 3, repsMin: 10, repsMax: 15, descansoSeg: 60 },
  core: { series: 3, repsMin: 10, repsMax: 15, descansoSeg: 45 }
};

/**
 * Para mulheres: mesma lógica (compostos primeiro, progressão dupla), com faixas de repetição
 * um pouco mais altas e descansos mais curtos. Mulheres costumam resistir mais à fadiga e
 * recuperar mais rápido entre séries no mesmo esforço relativo (Hunter 2014; Nuzzo 2023),
 * e a hipertrofia relativa é semelhante à dos homens (Roberts et al. 2020).
 */
const PRESC_F: Record<SlotKind, { series: number; repsMin: number; repsMax: number; descansoSeg: number }> = {
  principal: { series: 4, repsMin: 8, repsMax: 12, descansoSeg: 90 },
  secundario: { series: 3, repsMin: 10, repsMax: 15, descansoSeg: 75 },
  isolado: { series: 3, repsMin: 12, repsMax: 20, descansoSeg: 45 },
  core: { series: 3, repsMin: 12, repsMax: 20, descansoSeg: 30 }
};

/** Degrau de carga: membros superiores de mulheres sobem em passos menores (halteres de 1 kg). */
export function incrementFor(sexo: Sex, tipo: SlotKind, inferior: boolean): number {
  if (sexo === 'M') return 2;
  return inferior && tipo !== 'isolado' ? 2 : 1;
}

const AUX = 'Sem completar as repetições mínimas? Use o elástico de auxílio (do mais forte para o mais fraco à medida que evolui).';
const c = (id: string, obs?: string, extra: Omit<Candidate, 'id' | 'obs'> = {}): Candidate => ({ id, obs, ...extra });
const AUX_F = 'Escolha o elástico que deixe fazer as repetições com boa técnica; troque por um mais fraco quando bater o topo da faixa.';

/** Padrões de movimento. A ordem dos candidatos é a preferência; entra o primeiro que o equipamento permite. */
const S = {
  agachamento: { tipo: 'principal', candidatos: [c('Barbell_Squat'), c('Goblet_Squat', 'Segure um halter na vertical junto ao peito.'), c('Dumbbell_Squat'), c('Bodyweight_Squat')] },
  supino: { tipo: 'principal', candidatos: [c('Dumbbell_Bench_Press'), c('Barbell_Bench_Press_-_Medium_Grip'), c('Machine_Bench_Press'), c('Pushups')] },
  barra: { tipo: 'principal', candidatos: [c('Pullups', AUX), c('Wide-Grip_Lat_Pulldown'), c('Band_Assisted_Pull-Up')] },
  barraSupinada: { tipo: 'principal', candidatos: [c('Chin-Up', AUX), c('Close-Grip_Front_Lat_Pulldown')] },
  desenvolvimento: { tipo: 'principal', candidatos: [c('Seated_Dumbbell_Press', 'Banco a 80–90°.'), c('Dumbbell_Shoulder_Press'), c('Standing_Military_Press'), c('Shoulder_Press_-_With_Bands')] },
  stiff: { tipo: 'principal', candidatos: [c('Stiff-Legged_Dumbbell_Deadlift', 'Joelhos levemente flexionados; desça até sentir alongar atrás da coxa, coluna neutra.'), c('Romanian_Deadlift'), c('Band_Good_Morning')] },
  elevacaoPelvica: { tipo: 'principal', candidatos: [c('Barbell_Hip_Thrust'), c('Single_Leg_Glute_Bridge', 'Com halter apoiado no quadril; costas no banco deixam a amplitude maior.')] },
  supinoInclinado: { tipo: 'secundario', candidatos: [c('Incline_Dumbbell_Press', 'Banco a 30°.'), c('Smith_Machine_Incline_Bench_Press'), c('Push-Ups_With_Feet_Elevated')] },
  supinoNeutro: { tipo: 'secundario', candidatos: [c('Dips_-_Chest_Version'), c('Hammer_Grip_Incline_DB_Bench_Press', 'Banco a 15–30°, palmas viradas uma para a outra.'), c('Push-Ups_With_Feet_Elevated')] },
  remada: { tipo: 'secundario', candidatos: [c('One-Arm_Dumbbell_Row'), c('Seated_Cable_Rows'), c('Bent_Over_Barbell_Row'), c('Inverted_Row')] },
  remadaApoiada: { tipo: 'secundario', candidatos: [c('Dumbbell_Incline_Row', 'Peito apoiado no banco a 30–45°.'), c('Seated_Cable_Rows'), c('Bent_Over_Two-Dumbbell_Row')] },
  unilateral: { tipo: 'secundario', candidatos: [c('Split_Squat_with_Dumbbells', 'Agachamento búlgaro: pé de trás apoiado no banco.'), c('Dumbbell_Lunges'), c('Bodyweight_Walking_Lunge')] },
  agachamento2: { tipo: 'secundario', candidatos: [c('Leg_Press'), c('Goblet_Squat', 'Pausa de 1 s embaixo.'), c('Dumbbell_Squat'), c('Bodyweight_Squat', 'Desça em 3 s e pause 1 s embaixo.')] },
  avanco: { tipo: 'secundario', candidatos: [c('Dumbbell_Rear_Lunge'), c('Dumbbell_Lunges'), c('Bodyweight_Walking_Lunge')] },
  flexora: { tipo: 'isolado', candidatos: [c('Lying_Leg_Curls'), c('Seated_Leg_Curl'), c('Natural_Glute_Ham_Raise', 'Flexão nórdica: calcanhares presos sob um móvel firme; desça devagar e use as mãos para voltar.')] },
  extensora: { tipo: 'isolado', candidatos: [c('Leg_Extensions'), c('Dumbbell_Step_Ups', 'Suba no banco na posição plana, sem impulsionar com a perna de trás.')] },
  lateral: { tipo: 'isolado', candidatos: [c('Side_Lateral_Raise'), c('Lateral_Raise_-_With_Bands')] },
  posterior: { tipo: 'isolado', candidatos: [c('Face_Pull'), c('Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench', 'Testa apoiada no banco inclinado.'), c('Band_Pull_Apart')] },
  biceps: { tipo: 'isolado', candidatos: [c('Incline_Dumbbell_Curl', 'Banco a 45–60°.'), c('Barbell_Curl'), c('Dumbbell_Bicep_Curl')] },
  martelo: { tipo: 'isolado', candidatos: [c('Hammer_Curls'), c('Cable_Hammer_Curls_-_Rope_Attachment')] },
  triceps: { tipo: 'isolado', candidatos: [c('Lying_Dumbbell_Tricep_Extension'), c('Triceps_Pushdown'), c('Bench_Dips')] },
  tricepsAcima: { tipo: 'isolado', candidatos: [c('Standing_Dumbbell_Triceps_Extension'), c('Triceps_Pushdown_-_Rope_Attachment'), c('Push-Ups_-_Close_Triceps_Position')] },
  panturrilha: { tipo: 'isolado', candidatos: [c('Standing_Dumbbell_Calf_Raise', 'Ponta dos pés num degrau ou anilha para ganhar amplitude.'), c('Seated_Calf_Raise'), c('Calf_Raises_-_With_Bands')] },
  panturrilhaSentado: { tipo: 'isolado', candidatos: [c('Seated_Calf_Raise'), c('Dumbbell_Seated_One-Leg_Calf_Raise'), c('Standing_Dumbbell_Calf_Raise')] },
  prancha: { tipo: 'core', segundos: 40, candidatos: [c('Plank')] },
  abdominalBarra: { tipo: 'core', candidatos: [c('Hanging_Leg_Raise', 'Comece com os joelhos dobrados; estenda as pernas quando ficar fácil.'), c('Decline_Reverse_Crunch'), c('Reverse_Crunch')] },
  abdominalBanco: { tipo: 'core', candidatos: [c('Decline_Crunch'), c('Cable_Crunch'), c('Crunches')] }
} satisfies Record<string, Slot>;

/**
 * Padrões do plano feminino: mais volume de glúteos e posteriores (prioridade mais comum entre
 * mulheres que treinam força), barra com auxílio primeiro e variações com halteres antes da barra.
 */
const SF = {
  elevacaoPelvica: { tipo: 'principal', candidatos: [
    c('Barbell_Hip_Thrust', 'Costas apoiadas no banco, queixo para dentro; suba até o quadril alinhar com o tronco e segure 1 s.'),
    c('Barbell_Hip_Thrust', 'Costas apoiadas no banco e um halter sobre o quadril (use uma toalha). Segure 1 s em cima.', { nome: 'Elevação pélvica com halter', requer: ['halteres', 'banco'] }),
    c('Single_Leg_Glute_Bridge', 'Com halter apoiado no quadril; costas no banco deixam a amplitude maior.'),
    c('Butt_Lift_Bridge')] },
  agachamento: { tipo: 'principal', candidatos: [c('Goblet_Squat', 'Segure um halter na vertical junto ao peito; desça com o quadril entre os calcanhares.'), c('Barbell_Squat'), c('Dumbbell_Squat'), c('Bodyweight_Squat')] },
  stiff: { tipo: 'principal', candidatos: [c('Stiff-Legged_Dumbbell_Deadlift', 'Joelhos levemente flexionados, quadril para trás; desça até sentir alongar atrás da coxa, coluna neutra.'), c('Romanian_Deadlift'), c('Band_Good_Morning')] },
  bulgaro: { tipo: 'principal', candidatos: [c('Split_Squat_with_Dumbbells', 'Agachamento búlgaro: pé de trás no banco, tronco levemente inclinado à frente para focar o glúteo.'), c('Dumbbell_Rear_Lunge'), c('Bodyweight_Walking_Lunge')] },
  sumo: { tipo: 'secundario', candidatos: [c('Plie_Dumbbell_Squat', 'Pés bem afastados e pontas para fora; halter pendurado entre as pernas.'), c('Leg_Press', 'Pés altos e afastados na plataforma.'), c('Goblet_Squat')] },
  avanco: { tipo: 'secundario', candidatos: [c('Dumbbell_Rear_Lunge', 'Passo para trás; o joelho de trás quase encosta no chão.'), c('Dumbbell_Lunges'), c('Bodyweight_Walking_Lunge')] },
  subida: { tipo: 'secundario', candidatos: [c('Dumbbell_Step_Ups', 'Banco plano; suba com o calcanhar da perna da frente, sem impulsionar com a de trás.'), c('Dumbbell_Rear_Lunge')] },
  abdutor: { tipo: 'isolado', candidatos: [c('Thigh_Abductor', 'Tronco levemente inclinado à frente para focar o glúteo médio.'), c('Monster_Walk', 'Elástico acima dos joelhos; passos laterais curtos, joelhos para fora.')] },
  coice: { tipo: 'isolado', candidatos: [c('One-Legged_Cable_Kickback'), c('Glute_Kickback', 'Quatro apoios; empurre o calcanhar para o teto sem arquear a lombar. Com elástico ou caneleira fica mais difícil.')] },
  flexora: { tipo: 'isolado', candidatos: [c('Lying_Leg_Curls'), c('Seated_Leg_Curl'), c('Natural_Glute_Ham_Raise', 'Flexão nórdica: calcanhares presos sob um móvel firme; desça devagar e use as mãos para voltar.')] },
  panturrilha: { tipo: 'isolado', candidatos: [c('Standing_Dumbbell_Calf_Raise', 'Ponta dos pés num degrau ou anilha para ganhar amplitude.'), c('Seated_Calf_Raise'), c('Calf_Raises_-_With_Bands')] },
  supino: { tipo: 'principal', candidatos: [c('Dumbbell_Bench_Press'), c('Pushups', 'Se não completar as repetições, apoie os joelhos no chão.')] },
  barra: { tipo: 'principal', candidatos: [c('Band_Assisted_Pull-Up', AUX_F), c('Wide-Grip_Lat_Pulldown'), c('Pullups', AUX)] },
  remada: { tipo: 'secundario', candidatos: [c('One-Arm_Dumbbell_Row'), c('Seated_Cable_Rows'), c('Inverted_Row')] },
  remadaApoiada: { tipo: 'secundario', candidatos: [c('Dumbbell_Incline_Row', 'Peito apoiado no banco a 30–45°.'), c('Seated_Cable_Rows'), c('Bent_Over_Two-Dumbbell_Row')] },
  desenvolvimento: { tipo: 'secundario', candidatos: [c('Seated_Dumbbell_Press', 'Banco a 80–90°.'), c('Dumbbell_Shoulder_Press'), c('Shoulder_Press_-_With_Bands')] },
  supinoInclinado: { tipo: 'secundario', candidatos: [c('Incline_Dumbbell_Press', 'Banco a 30°.'), c('Push-Ups_With_Feet_Elevated')] },
  lateral: { tipo: 'isolado', candidatos: [c('Side_Lateral_Raise'), c('Lateral_Raise_-_With_Bands')] },
  posterior: { tipo: 'isolado', candidatos: [c('Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench', 'Testa apoiada no banco inclinado.'), c('Face_Pull'), c('Band_Pull_Apart')] },
  biceps: { tipo: 'isolado', candidatos: [c('Dumbbell_Bicep_Curl'), c('Incline_Dumbbell_Curl', 'Banco a 45–60°.')] },
  triceps: { tipo: 'isolado', candidatos: [c('Standing_Dumbbell_Triceps_Extension'), c('Triceps_Pushdown_-_Rope_Attachment'), c('Bench_Dips')] },
  prancha: { tipo: 'core', segundos: 30, candidatos: [c('Plank')] },
  pranchaLateral: { tipo: 'core', segundos: 25, candidatos: [c('Side_Bridge', 'Faça os dois lados; apoie o joelho de baixo se precisar.')] },
  abdominal: { tipo: 'core', candidatos: [c('Reverse_Crunch'), c('Crunches')] }
} satisfies Record<string, Slot>;

/** Grupos inferiores (para o degrau de carga). */
const INFERIOR_F = new Set<string>(['elevacaoPelvica', 'agachamento', 'stiff', 'bulgaro', 'sumo', 'avanco', 'subida', 'abdutor', 'coice', 'flexora', 'panturrilha']);
const INFERIOR_M = new Set<string>(['agachamento', 'stiff', 'elevacaoPelvica', 'unilateral', 'agachamento2', 'avanco', 'flexora', 'extensora', 'panturrilha', 'panturrilhaSentado']);

type SlotName = keyof typeof S;
type SlotNameF = keyof typeof SF;
/** Ordem do dia = prioridade: se faltar tempo, saem os últimos. */
const DAYS: Record<string, SlotName[]> = {
  'Superior A': ['supino', 'barra', 'supinoInclinado', 'remada', 'lateral', 'biceps', 'triceps'],
  'Inferior A': ['agachamento', 'stiff', 'avanco', 'extensora', 'panturrilha', 'prancha'],
  'Superior B': ['desenvolvimento', 'barraSupinada', 'supinoNeutro', 'remadaApoiada', 'posterior', 'martelo', 'tricepsAcima'],
  'Inferior B': ['elevacaoPelvica', 'unilateral', 'flexora', 'agachamento2', 'panturrilhaSentado', 'abdominalBarra'],
  'Corpo inteiro A': ['agachamento', 'supino', 'barra', 'stiff', 'lateral', 'triceps', 'prancha'],
  'Corpo inteiro B': ['elevacaoPelvica', 'desenvolvimento', 'remada', 'unilateral', 'biceps', 'panturrilha', 'abdominalBanco'],
  'Corpo inteiro C': ['agachamento2', 'supinoInclinado', 'barraSupinada', 'flexora', 'posterior', 'martelo', 'abdominalBarra']
};

/** Plano feminino: membros inferiores 2x por semana com ênfase em glúteos; superiores 2x. */
const DAYS_F: Record<string, SlotNameF[]> = {
  'Inferior A · glúteos e posteriores': ['elevacaoPelvica', 'stiff', 'bulgaro', 'abdutor', 'flexora', 'prancha'],
  'Superior A': ['barra', 'supino', 'remada', 'desenvolvimento', 'lateral', 'triceps', 'abdominal'],
  'Inferior B · glúteos e quadríceps': ['agachamento', 'elevacaoPelvica', 'avanco', 'coice', 'panturrilha', 'pranchaLateral'],
  'Superior B': ['remadaApoiada', 'supinoInclinado', 'barra', 'posterior', 'biceps', 'lateral', 'abdominal'],
  'Corpo inteiro A': ['agachamento', 'elevacaoPelvica', 'barra', 'supino', 'abdutor', 'lateral', 'prancha'],
  'Corpo inteiro B': ['stiff', 'bulgaro', 'remada', 'desenvolvimento', 'coice', 'triceps', 'pranchaLateral'],
  'Corpo inteiro C': ['elevacaoPelvica', 'sumo', 'remadaApoiada', 'supinoInclinado', 'subida', 'biceps', 'abdominal'],
  'Glúteos': ['elevacaoPelvica', 'sumo', 'subida', 'coice', 'abdutor', 'abdominal']
};

export function splitForF(diasSemana: number): string[] {
  if (diasSemana <= 2) return ['Corpo inteiro A', 'Corpo inteiro B'];
  if (diasSemana === 3) return ['Corpo inteiro A', 'Corpo inteiro B', 'Corpo inteiro C'];
  if (diasSemana === 4) return ['Inferior A · glúteos e posteriores', 'Superior A', 'Inferior B · glúteos e quadríceps', 'Superior B'];
  return ['Inferior A · glúteos e posteriores', 'Superior A', 'Inferior B · glúteos e quadríceps', 'Superior B', 'Glúteos'];
}

export function splitFor(diasSemana: number): string[] {
  if (diasSemana <= 2) return ['Corpo inteiro A', 'Corpo inteiro B'];
  if (diasSemana === 3) return ['Corpo inteiro A', 'Corpo inteiro B', 'Corpo inteiro C'];
  if (diasSemana === 4) return ['Superior A', 'Inferior A', 'Superior B', 'Inferior B'];
  return ['Superior A', 'Inferior A', 'Superior B', 'Inferior B', 'Corpo inteiro C'];
}

/** Minutos de uma série: ~40 s de execução + descanso; exercícios unilaterais contam dobrado. */
export function estimateMinutes(exs: PlanExercise[], aquecimentoMin = 8): number {
  const sec = exs.reduce((a, e) => {
    const lados = /One-Arm|Single|Split_Squat|Lunge|Step_Ups|One-Leg/i.test(e.exId) ? 2 : 1;
    const exec = (e.segundos ?? 40) * lados;
    return a + e.series * (exec + e.descansoSeg) + 60; // +1 min para montar o exercício
  }, 0);
  return Math.round(aquecimentoMin + sec / 60);
}

export interface GenerateOptions { equipamentos: string[]; diasSemana: number; minutos: number; local: 'casa' | 'academia'; sexo?: Sex }

export function pickForSlot(catalog: Map<string, Exercise>, slot: Slot, have: string[], usados: Set<string>): { ex: Exercise; obs?: string; nome?: string } | null {
  for (const cand of slot.candidatos) {
    const ex = catalog.get(cand.id);
    if (ex && !usados.has(ex.id) && isAvailable(cand.requer ? { requer: cand.requer } : ex, have)) return { ex, obs: cand.obs, nome: cand.nome };
  }
  return null;
}

export function generatePlan(cat: Exercise[], o: GenerateOptions): Omit<TrainingPlan, 'id' | 'profileId' | 'criadoEm' | 'ativo'> {
  const byId = new Map(cat.map((x) => [x.id, x]));
  const sexo: Sex = o.sexo ?? 'M';
  const fem = sexo === 'F';
  const split = fem ? splitForF(o.diasSemana) : splitFor(o.diasSemana);
  const dias: PlanDay[] = split.map((nome) => {
    const usados = new Set<string>();
    let exs: PlanExercise[] = [];
    const slots: string[] = fem ? DAYS_F[nome] : DAYS[nome];
    for (const name of slots) {
      const slot: Slot = fem ? SF[name as SlotNameF] : S[name as SlotName];
      const pick = pickForSlot(byId, slot, o.equipamentos, usados);
      if (!pick) continue;
      usados.add(pick.ex.id);
      const p = (fem ? PRESC_F : PRESC)[slot.tipo];
      const inferior = (fem ? INFERIOR_F : INFERIOR_M).has(name);
      exs.push({ exId: pick.ex.id, nome: pick.nome ?? pick.ex.nome, ...p, segundos: slot.segundos ?? null, incrementoKg: incrementFor(sexo, slot.tipo, inferior), obs: pick.obs });
    }
    // Ajusta ao tempo: primeiro tira uma série dos principais, depois tira exercícios do fim.
    if (estimateMinutes(exs) > o.minutos) exs = exs.map((e) => (e.series > 3 ? { ...e, series: 3 } : e));
    while (exs.length > 3 && estimateMinutes(exs) > o.minutos) exs.pop();
    return { nome, exercicios: exs };
  });
  const tipo = o.diasSemana >= 4 ? (fem ? 'Inferior/superior com ênfase em glúteos' : 'Superior/inferior') : 'Corpo inteiro';
  const nome = `${tipo} ${o.diasSemana}x · ${o.local === 'casa' ? 'casa' : 'academia'}`;
  return { nome, local: o.local, diasSemana: o.diasSemana, minutos: o.minutos, dias, sexo };
}

/** Próximo dia do plano: o seguinte ao último feito; sem histórico, o primeiro. */
export function nextDayIndex(plan: Pick<TrainingPlan, 'dias'>, ultimoFeito: number | null | undefined): number {
  if (ultimoFeito == null || ultimoFeito < 0) return 0;
  return (ultimoFeito + 1) % plan.dias.length;
}

/* ---------- Progressão dupla ---------- */

export interface DoneSet { reps?: number | null; kg?: number | null; seg?: number | null }
export interface Suggestion { kg: number | null; reps: number | null; seg: number | null; motivo: string }

/**
 * Progressão dupla: mantém a carga e sobe repetições até o topo da faixa em todas as séries;
 * aí aumenta a carga e volta ao início da faixa. Sem carga (peso corporal), sobe repetições.
 */
export function suggestNext(alvo: Pick<PlanExercise, 'repsMin' | 'repsMax' | 'segundos' | 'incrementoKg'>, anterior: DoneSet[] | null | undefined, incrementoKg = alvo.incrementoKg ?? 2): Suggestion {
  const feitas = (anterior ?? []).filter((s) => s.reps != null || s.seg != null);
  if (alvo.segundos) {
    const melhor = Math.max(0, ...feitas.map((s) => s.seg ?? 0));
    if (!melhor) return { kg: null, reps: null, seg: alvo.segundos, motivo: 'Primeira vez: comece pelo tempo do plano.' };
    return { kg: null, reps: null, seg: melhor + 5, motivo: `Última vez ${melhor} s: tente +5 s.` };
  }
  if (!feitas.length) return { kg: null, reps: alvo.repsMax, seg: null, motivo: 'Primeira vez: escolha uma carga em que sobrem 1 ou 2 repetições.' };
  const kgs = feitas.map((s) => s.kg ?? 0);
  const kg = Math.max(...kgs);
  const naCarga = feitas.filter((s) => (s.kg ?? 0) === kg);
  const minReps = Math.min(...naCarga.map((s) => s.reps ?? 0));
  if (minReps >= alvo.repsMax) {
    if (kg > 0) return { kg: round05(kg + incrementoKg), reps: alvo.repsMin, seg: null, motivo: `Bateu ${alvo.repsMax} em todas as séries: suba a carga.` };
    return { kg: null, reps: minReps + 1, seg: null, motivo: 'No topo da faixa sem carga: use um elástico mais fraco, um halter ou uma variação mais difícil.' };
  }
  if (minReps < alvo.repsMin && kg > 0) {
    return { kg, reps: alvo.repsMin, seg: null, motivo: `Ficou abaixo de ${alvo.repsMin}: mantenha a carga (ou reduza se repetir).` };
  }
  return { kg: kg || null, reps: Math.min(alvo.repsMax, minReps + 1), seg: null, motivo: 'Mesma carga, uma repetição a mais.' };
}

const round05 = (v: number) => Math.round(v * 2) / 2;
