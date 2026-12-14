import { describe, expect, it } from 'vitest';
import raw from '../../data/exercises.json';
import pt from '../../data/exercisesPt.json';
import { buildCatalog, DEFAULT_EQUIPMENT, EQUIPMENT, type RawExercise, type PtText } from './exercises';
import { estimateMinutes, generatePlan, incrementFor, suggestNext } from './trainingPlan';
import { FIGURES, hasFigure } from './figurePoses';
import { drawFrame, lerpPose, skeleton, ik2 } from './figures';
import { bodyRefs, riscoCintura } from './bodyRefs';
import { defaultMacros } from './macros';
import { calorieTarget, pesoPadrao } from './energy';

const cat = buildCatalog(raw as RawExercise[], pt as Record<string, PtText>);
const byId = new Map(cat.map((x) => [x.id, x]));
const academia = EQUIPMENT.map((e) => e.id);
const opts = (diasSemana: number, eq = DEFAULT_EQUIPMENT.casa) => ({ equipamentos: eq, diasSemana, minutos: 60, local: 'casa' as const, sexo: 'F' as const });

describe('plano de treino feminino', () => {
  it('4 dias: inferiores com ênfase em glúteos e superiores, 2x cada', () => {
    const p = generatePlan(cat, opts(4));
    expect(p.sexo).toBe('F');
    expect(p.nome).toMatch(/glúteos/);
    expect(p.dias.map((d) => d.nome)).toEqual(['Inferior A · glúteos e posteriores', 'Superior A', 'Inferior B · glúteos e quadríceps', 'Superior B']);
    const inferiorA = p.dias[0].exercicios.map((e) => e.exId);
    expect(inferiorA[0]).toBe('Barbell_Hip_Thrust');
    expect(inferiorA).toContain('Monster_Walk');
    expect(p.dias[1].exercicios[0].exId).toBe('Band_Assisted_Pull-Up');
    for (const d of p.dias) expect(estimateMinutes(d.exercicios)).toBeLessThanOrEqual(60);
  });

  it('em casa, elevação pélvica com halter e banco; na academia, com barra', () => {
    const casa = generatePlan(cat, opts(4)).dias[0].exercicios[0];
    expect(casa.nome).toBe('Elevação pélvica com halter');
    const acad = generatePlan(cat, { ...opts(4, academia), local: 'academia' }).dias[0].exercicios[0];
    expect(acad.nome).toBe('Elevação pélvica com barra');
    expect(generatePlan(cat, { ...opts(4, academia), local: 'academia' }).dias[0].exercicios.map((e) => e.exId)).toContain('Thigh_Abductor');
  });

  it('repetições mais altas, descansos mais curtos e degrau de 1 kg nos superiores', () => {
    const p = generatePlan(cat, opts(4));
    const hip = p.dias[0].exercicios[0];
    expect([hip.repsMin, hip.repsMax, hip.descansoSeg, hip.incrementoKg]).toEqual([8, 12, 90, 2]);
    const lateral = p.dias[1].exercicios.find((e) => e.exId === 'Side_Lateral_Raise')!;
    expect([lateral.repsMin, lateral.repsMax, lateral.descansoSeg, lateral.incrementoKg]).toEqual([12, 20, 45, 1]);
    const supino = p.dias[1].exercicios.find((e) => e.exId === 'Dumbbell_Bench_Press')!;
    expect(supino.incrementoKg).toBe(1);
    expect(incrementFor('M', 'isolado', false)).toBe(2);
  });

  it('a progressão usa o degrau do plano', () => {
    const s = suggestNext({ repsMin: 12, repsMax: 20, segundos: null, incrementoKg: 1 }, [{ reps: 20, kg: 4 }, { reps: 20, kg: 4 }]);
    expect(s.kg).toBe(5);
  });

  it('5 dias inclui um dia só de glúteos; 3 dias, corpo inteiro', () => {
    expect(generatePlan(cat, opts(5)).dias.at(-1)!.nome).toBe('Glúteos');
    expect(generatePlan(cat, opts(3)).dias.every((d) => d.exercicios.some((e) => e.exId === 'Barbell_Hip_Thrust' || e.exId === 'Stiff-Legged_Dumbbell_Deadlift'))).toBe(true);
  });

  it('sem sexo, o plano continua o masculino de antes', () => {
    const p = generatePlan(cat, { equipamentos: DEFAULT_EQUIPMENT.casa, diasSemana: 4, minutos: 60, local: 'casa' });
    expect(p.dias[0].nome).toBe('Superior A');
    expect(p.dias[0].exercicios[0].repsMin).toBe(6);
  });
});

describe('ilustrações com figura feminina', () => {
  it('todo exercício dos planos femininos (casa e academia, 2 a 5 dias) tem ilustração e tradução', () => {
    for (const eq of [DEFAULT_EQUIPMENT.casa, academia])
      for (const d of [2, 3, 4, 5])
        for (const dia of generatePlan(cat, opts(d, eq)).dias)
          for (const e of dia.exercicios) {
            expect(hasFigure(e.exId), e.exId).toBe(true);
            expect(byId.get(e.exId)?.traduzido, e.exId).toBe(true);
          }
  });

  it('as poses existem no catálogo e geram SVG válido em qualquer ponto do movimento', () => {
    for (const [id, f] of Object.entries(FIGURES)) {
      expect(byId.has(id), id).toBe(true);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const svg = drawFrame(f, t);
        expect(svg, id).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it('a interpolação mantém o tamanho dos segmentos', () => {
    const f = FIGURES.Goblet_Squat;
    const len = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const s0 = skeleton(f.a), s5 = skeleton(lerpPose(f.a, f.b, 0.5));
    expect(len(s5.hip, s5.nk)).toBeCloseTo(len(s0.hip, s0.nk), 5);
    expect(s5.nan[1]).toBeCloseTo(s0.nan[1], 5); // pé plantado
  });

  it('cinemática inversa alcança o alvo', () => {
    const [a1, a2] = ik2([0, 0], [20, 30], 30, 30);
    const j = [Math.cos((a1 * Math.PI) / 180) * 30, Math.sin((a1 * Math.PI) / 180) * 30];
    expect(j[0] + Math.cos((a2 * Math.PI) / 180) * 30).toBeCloseTo(20, 4);
    expect(j[1] + Math.sin((a2 * Math.PI) / 180) * 30).toBeCloseTo(30, 4);
  });
});

describe('parâmetros nutricionais e corporais por sexo', () => {
  it('referências de gordura e cintura', () => {
    expect(bodyRefs('F').gordura).toMatchObject({ min: 21, max: 31 });
    expect(bodyRefs('M').cintura).toEqual({ aumentado: 94, alto: 102 });
    expect(riscoCintura(84, 'F')).toBe('aumentado');
    expect(riscoCintura(84, 'M')).toBe('baixo');
    expect(riscoCintura(90, 'F')).toBe('alto');
  });

  it('macros padrão e peso provisório', () => {
    expect(defaultMacros('F').fatMinPerKg).toBe(0.8);
    expect(defaultMacros('M').fatMinPerKg).toBe(0.6);
    expect(pesoPadrao('F')).toBe(65);
  });

  it('meta mínima de 1.200 kcal para mulheres', () => {
    const t = calorieTarget({ tdee: 1500, bmr: 1100, weight: 60, sex: 'F', ratePctPerWeek: 1 });
    expect(t.kcal).toBe(1200);
    expect(calorieTarget({ tdee: 1500, bmr: 1100, weight: 60, sex: 'M', ratePctPerWeek: 1 }).kcal).toBe(1500);
  });
});
