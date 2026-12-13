import { describe, expect, it } from 'vitest';
import taco from '../../data/taco.json';
import { tacoToFood, type TacoRow } from './foods';
import { driFor, evaluate, faixaEtaria } from './dri';
import { suggestFor, topContributors, type Candidate } from './suggest';
import type { Nutrients } from './nutrients';

const foods = (taco as TacoRow[]).map(tacoToFood);
const pool: Candidate[] = foods.map((food) => ({ food, origem: 'catalogo' }));
const ref = (refs: ReturnType<typeof driFor>, k: string) => refs!.find((r) => r.key === k)!;

describe('DRIs', () => {
  it('valores por sexo e faixa etária', () => {
    const h = driFor({ sexo: 'M', idade: 45, pesoKg: 90, kcal: 2200 })!;
    const m = driFor({ sexo: 'F', idade: 45, pesoKg: 65, kcal: 1800 })!;
    expect(ref(h, 'fe').alvo).toBe(8);
    expect(ref(m, 'fe').alvo).toBe(18);
    expect(ref(h, 'mg').alvo).toBe(420);
    expect(ref(h, 'vitD')).toMatchObject({ alvo: 15, ul: 100, tipo: 'RDA' });
    expect(ref(h, 'ala')).toMatchObject({ alvo: 1.6, tipo: 'AI' });
    expect(ref(h, 'prot').alvo).toBe(72);
    expect(ref(h, 'na')).toMatchObject({ alvo: 1500, max: 2300 });
    expect(ref(h, 'satur').max).toBeCloseTo(24.4, 1);
    expect(ref(driFor({ sexo: 'F', idade: 60, pesoKg: 65, kcal: 1800 }), 'ca').alvo).toBe(1200);
    expect(ref(driFor({ sexo: 'M', idade: 75, pesoKg: 70, kcal: 1800 }), 'vitD').alvo).toBe(20);
    expect(faixaEtaria(10)).toBeNull();
  });

  it('classifica falta, excesso e sem dado', () => {
    const refs = driFor({ sexo: 'M', idade: 45, pesoKg: 90, kcal: 2000 })!;
    const media: Nutrients = { kcal: 2000, prot: 180, gord: 80, carb: 100, ala: 0.5, vitD: 12, na: 3500, vitc: 200, iodo: null, se: 30 };
    const r = evaluate(refs, media, { kcal: 1, prot: 1, ala: 1, vitD: 1, na: 1, vitc: 1, iodo: 0, se: 0.4 });
    const get = (k: string) => r.find((x) => x.key === k)!;
    expect(get('ala').status).toBe('baixo');
    expect(get('vitD').status).toBe('atencao');
    expect(get('vitc').status).toBe('ok');
    expect(get('na').status).toBe('excesso');
    expect(get('cl').valor).toBe(Math.round(3500 * 35.45 / 22.99));
    expect(get('iodo').status).toBe('semdado');
    const pouco = evaluate(refs, { ...media, na: 300 }, { na: 1 });
    expect(pouco.find((x) => x.key === 'na')!.status).toBe('semdado'); // sal do preparo não é registrado
    expect(get('se').status).toBe('semdado'); // cobertura 40%
  });
});

describe('sugestões', () => {
  it('ômega-3 EPA+DHA sugere peixes', () => {
    const s = suggestFor('epaDha', 0.25, pool);
    expect(s.length).toBeGreaterThan(0);
    for (const x of s) expect(x.food.grupo).toBe('Pescados e frutos do mar');
    for (const x of s) expect(x.fracao).toBeGreaterThanOrEqual(0.15);
  });

  it('não sugere cru de carne, doces nem itens que pioram o excesso', () => {
    const s = suggestFor('b12', 2.4, pool, { evitar: { na: 400 }, limite: 10 });
    for (const x of s) {
      expect(x.food.grupo).not.toBe('Produtos açucarados');
      expect(/carnes|pescados/i.test(x.food.grupo) && /, crua?\b/i.test(x.food.nome)).toBe(false);
      expect(/frit|coentro|salsa/i.test(x.food.nome)).toBe(false);
      expect(((x.food.per100.na ?? 0) * x.gramas) / 100).toBeLessThanOrEqual(400);
    }
  });

  it('prioriza a lista e as receitas, separadas do catálogo', () => {
    const atum = foods.find((f) => f.nome.startsWith('Atum, conserva'))!;
    const receita = { ...atum, id: 'receita-x', nome: 'Salada de atum', grupo: 'Receitas', fonte: 'Receita' as const, porcaoPadrao: 200 };
    const s = suggestFor('epaDha', 0.25, [{ food: receita, origem: 'receita' }, ...pool]);
    expect(s.find((x) => x.origem === 'receita')?.food.nome).toBe('Salada de atum');
  });

  it('maiores fontes do excesso', () => {
    const top = topContributors('na', [
      { foodId: 'a', nome: 'Shoyu', n: { na: 900 } },
      { foodId: 'b', nome: 'Arroz', n: { na: 100 } },
      { foodId: 'a', nome: 'Shoyu', n: { na: 900 } }
    ]);
    expect(top[0]).toMatchObject({ nome: 'Shoyu', quantidade: 1800, fracao: 0.95 });
  });
});
