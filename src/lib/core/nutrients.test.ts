import { describe, expect, it } from 'vitest';
import taco from '../../data/taco.json';
import { tacoToFood, type TacoRow } from './foods';
import { scale, sumKnown, NUTRIENT_KEYS } from './nutrients';
import { recipeAsFood, recipeNutrition, type Recipe } from './recipes';

const foods = new Map((taco as TacoRow[]).map(tacoToFood).map((f) => [f.id, f]));
const byName = (s: string) => [...foods.values()].find((f) => f.nome.startsWith(s))!;

describe('dados de nutrientes', () => {
  it('TACO completa com ácidos graxos e complemento da USDA', () => {
    const atum = byName('Atum, conserva em óleo');
    expect(atum.per100.kcal).toBe(166); // TACO
    expect(atum.per100.satur).toBe(1); // TACO, tabela de ácidos graxos
    expect(atum.per100.n3).toBeGreaterThan(0.3);
    expect(atum.per100.vitD).toBeGreaterThan(1); // USDA
    expect(atum.per100.b12).toBeGreaterThan(1);
    expect(atum.usda?.chaves).toContain('vitD');
    expect(atum.usda?.chaves).not.toContain('kcal');
    // Nenhuma fonte tem biotina ou iodo: fica sem dado, não zero.
    expect(atum.per100.b7).toBeUndefined();
    expect(atum.per100.iodo).toBeUndefined();
  });

  it('prato regional sem equivalente na USDA fica só com a TACO', () => {
    const f = byName('Feijoada');
    expect(f.usda).toBeUndefined();
    expect(f.per100.vitD).toBeUndefined();
    expect(f.per100.fe).toBeGreaterThan(0);
  });

  it('soma com cobertura: sem dado não vira zero', () => {
    const atum = byName('Atum, conserva em óleo'), feijoada = byName('Feijoada');
    const { total, cob } = sumKnown([
      { n: scale(atum.per100, 100), gramas: 100 },
      { n: scale(feijoada.per100, 300), gramas: 300 }
    ]);
    expect(total.vitD).toBeCloseTo(atum.per100.vitD!, 2);
    expect(cob.vitD).toBeCloseTo(0.25);
    expect(cob.kcal).toBe(1);
    expect(total.iodo).toBeNull();
    expect(cob.iodo).toBe(0);
  });

  it('receita leva a cobertura parcial para o alimento e o diário', () => {
    const r: Recipe = { id: 'r', nome: 'Atum com feijoada', refeicoes: ['Almoço'], porcoes: 2, ingredientes: [
      { foodId: byName('Atum, conserva em óleo').id, nome: 'atum', gramas: 100 },
      { foodId: byName('Feijoada').id, nome: 'feijoada', gramas: 300 }
    ], preparo: '', ativa: true, criadoEm: '' };
    const n = recipeNutrition(r, foods);
    expect(n.cob.vitD).toBeCloseTo(0.25);
    const f = recipeAsFood(r, foods);
    expect(f.cob?.vitD).toBeCloseTo(0.25);
    expect(f.cob?.kcal).toBeUndefined(); // completo não é gravado
    // No diário: 100 g dessa receita + 100 g de atum = metade do peso com vitamina D conhecida + 1/4 da receita.
    const { cob } = sumKnown([{ n: scale(f.per100, 100), gramas: 100, cob: f.cob }, { n: scale(byName('Atum, conserva em óleo').per100, 100), gramas: 100 }]);
    expect(cob.vitD).toBeCloseTo((25 + 100) / 200);
  });

  it('todas as chaves do arquivo são conhecidas', () => {
    const conhecidas = new Set<string>(NUTRIENT_KEYS);
    for (const t of taco as TacoRow[]) for (const k of Object.keys(t.n)) expect(conhecidas.has(k)).toBe(true);
  });
});
