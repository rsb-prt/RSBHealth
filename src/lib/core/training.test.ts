import { describe, expect, it } from 'vitest';
import raw from '../../data/exercises.json';
import pt from '../../data/exercisesPt.json';
import { buildCatalog, DEFAULT_EQUIPMENT, filterCatalog, isAvailable, requirements, alternatives, type RawExercise, type PtText } from './exercises';
import { estimateMinutes, generatePlan, nextDayIndex, splitFor, suggestNext } from './trainingPlan';

const cat = buildCatalog(raw as RawExercise[], pt as Record<string, PtText>);
const byId = new Map(cat.map((x) => [x.id, x]));
const casa = DEFAULT_EQUIPMENT.casa;

describe('catálogo de exercícios', () => {
  it('carrega o free-exercise-db inteiro, com fotos e traduções', () => {
    expect(cat.length).toBeGreaterThan(850);
    const p = byId.get('Pullups')!;
    expect(p.nome).toBe('Barra fixa pronada');
    expect(p.passosPt).toBe(true);
    expect(p.fotos[0]).toMatch(/^https:\/\/raw\.githubusercontent\.com\/yuhonas\/free-exercise-db\/[0-9a-f]{40}\/exercises\/Pullups\/0\.jpg$/);
    expect(cat.filter((x) => x.fotos.length === 2).length).toBeGreaterThan(850);
  });

  it('deduz o equipamento exigido', () => {
    expect(requirements({ id: 'x', n: 'Pullups', e: 'body only' })).toEqual(['barraFixa']);
    expect(requirements({ id: 'x', n: 'Incline Dumbbell Press', e: 'dumbbell' }).sort()).toEqual(['banco', 'halteres']);
    expect(requirements({ id: 'x', n: 'Wide-Grip Lat Pulldown', e: 'cable' })).toEqual(['polia']);
    expect(requirements({ id: 'x', n: 'Smith Machine Squat', e: 'machine' })).toEqual(['maquinas']);
    expect(requirements({ id: 'x', n: 'Pushups', e: 'body only' })).toEqual([]);
    expect(byId.get('Goblet_Squat')!.requer).toEqual(['halteres']);
  });

  it('filtra pelo que há em casa e busca em português ou inglês', () => {
    const emCasa = filterCatalog(cat, { equipamentos: casa, categoria: 'strength' });
    expect(emCasa.some((x) => x.id === 'Barbell_Squat')).toBe(false);
    expect(emCasa.some((x) => x.id === 'Incline_Dumbbell_Press')).toBe(true);
    expect(filterCatalog(cat, { busca: 'búlgaro' })[0].id).toBe('Split_Squat_with_Dumbbells');
    expect(filterCatalog(cat, { busca: 'bulgaro' })[0].id).toBe('Split_Squat_with_Dumbbells');
    expect(filterCatalog(cat, { busca: 'hammer curls' }).some((x) => x.id === 'Hammer_Curls')).toBe(true);
  });

  it('sugere alternativas do mesmo músculo e possíveis em casa', () => {
    const alts = alternatives(cat, byId.get('Dumbbell_Bench_Press')!, casa);
    expect(alts.length).toBeGreaterThan(3);
    expect(alts.every((x) => x.musculos.includes('chest') && isAvailable(x, casa))).toBe(true);
  });
});

describe('plano de treino', () => {
  it('monta superior/inferior 4x em casa só com o equipamento disponível', () => {
    const p = generatePlan(cat, { equipamentos: casa, diasSemana: 4, minutos: 60, local: 'casa' });
    expect(p.dias.map((d) => d.nome)).toEqual(['Superior A', 'Inferior A', 'Superior B', 'Inferior B']);
    for (const d of p.dias) {
      expect(d.exercicios.length).toBeGreaterThanOrEqual(4);
      expect(estimateMinutes(d.exercicios)).toBeLessThanOrEqual(60);
      for (const e of d.exercicios) expect(isAvailable(byId.get(e.exId)!, casa)).toBe(true);
      expect(new Set(d.exercicios.map((e) => e.exId)).size).toBe(d.exercicios.length);
    }
    const ids = p.dias.flatMap((d) => d.exercicios.map((e) => e.exId));
    expect(ids).toContain('Pullups');
    expect(ids).toContain('Dumbbell_Bench_Press');
    expect(ids).toContain('Goblet_Squat');
    expect(ids).not.toContain('Barbell_Squat');
    // Todo exercício que entra no plano tem nome e instruções em português.
    for (const id of ids) expect(byId.get(id)!.passosPt).toBe(true);
  });

  it('na academia prefere barra e máquinas', () => {
    const p = generatePlan(cat, { equipamentos: DEFAULT_EQUIPMENT.academia, diasSemana: 4, minutos: 60, local: 'academia' });
    const ids = p.dias.flatMap((d) => d.exercicios.map((e) => e.exId));
    expect(ids).toContain('Barbell_Squat');
    expect(ids).toContain('Lying_Leg_Curls');
  });

  it('só com peso corporal ainda sai um plano', () => {
    const p = generatePlan(cat, { equipamentos: [], diasSemana: 3, minutos: 45, local: 'casa' });
    expect(p.dias).toHaveLength(3);
    for (const d of p.dias) {
      expect(d.exercicios.length).toBeGreaterThanOrEqual(3);
      expect(estimateMinutes(d.exercicios)).toBeLessThanOrEqual(45);
    }
  });

  it('corta exercícios quando o tempo é curto', () => {
    const longo = generatePlan(cat, { equipamentos: casa, diasSemana: 4, minutos: 90, local: 'casa' });
    const curto = generatePlan(cat, { equipamentos: casa, diasSemana: 4, minutos: 35, local: 'casa' });
    expect(curto.dias[0].exercicios.length).toBeLessThan(longo.dias[0].exercicios.length);
  });

  it('divide pelos dias da semana e alterna os dias', () => {
    expect(splitFor(2)).toHaveLength(2);
    expect(splitFor(5)).toHaveLength(5);
    expect(nextDayIndex({ dias: [{}, {}, {}, {}] as any }, null)).toBe(0);
    expect(nextDayIndex({ dias: [{}, {}, {}, {}] as any }, 1)).toBe(2);
    expect(nextDayIndex({ dias: [{}, {}, {}, {}] as any }, 3)).toBe(0);
  });
});

describe('progressão dupla', () => {
  const alvo = { repsMin: 8, repsMax: 12, segundos: null };
  it('sobe a carga quando bate o topo em todas as séries', () => {
    const s = suggestNext(alvo, [{ reps: 12, kg: 20 }, { reps: 12, kg: 20 }, { reps: 12, kg: 20 }]);
    expect(s.kg).toBe(22);
    expect(s.reps).toBe(8);
  });
  it('mantém a carga e pede uma repetição a mais', () => {
    const s = suggestNext(alvo, [{ reps: 12, kg: 20 }, { reps: 10, kg: 20 }, { reps: 9, kg: 20 }]);
    expect(s).toMatchObject({ kg: 20, reps: 10 });
  });
  it('abaixo do mínimo, mantém a carga', () => {
    expect(suggestNext(alvo, [{ reps: 6, kg: 30 }])).toMatchObject({ kg: 30, reps: 8 });
  });
  it('sem histórico e no peso corporal', () => {
    expect(suggestNext(alvo, null).kg).toBeNull();
    expect(suggestNext(alvo, [{ reps: 12 }, { reps: 13 }]).motivo).toMatch(/elástico/);
    expect(suggestNext({ ...alvo, segundos: 40 }, [{ seg: 45 }]).seg).toBe(50);
  });
});
