import { describe, expect, it } from 'vitest';
import taco from '../../data/taco.json';
import type { Food } from './foods';
import { macroTargets } from './macros';
import { dayTotals, generateMenu, missingRoles, roleOf } from './menuPlan';
import { recipeAsFood, recipeNutrition, type Recipe } from './recipes';
import { aggregateMenus, fmtQty, mergeShopping } from './shopping';

const foods: Food[] = (taco as any[]).map((t) => ({ id: 'taco-' + t.taco, nome: t.nome, grupo: t.grupo, fonte: 'TACO', per100: { kcal: t.kcal, prot: t.prot, gord: t.gord, carb: t.carb, fibra: t.fibra, ca: t.ca, mg: t.mg, fe: t.fe, na: t.na, k: t.k, zn: t.zn, vitc: t.vitc } }));
const byName = (s: string) => foods.find((f) => f.nome.toLowerCase().startsWith(s.toLowerCase()))!;
const all = new Map(foods.map((f) => [f.id, f]));

const ativos = [
  'Frango, peito, sem pele, grelhado', 'Ovo, de galinha, inteiro, cozido', 'Carne, bovina, patinho, sem gordura, grelhado',
  'Brócolis, cozido', 'Alface, crespa, crua', 'Abobrinha, italiana, cozida', 'Tomate, com semente, cru',
  'Arroz, integral, cozido', 'Feijão, carioca, cozido', 'Azeite, de oliva, extra virgem', 'Castanha-do-Brasil, crua',
  'Mamão, Papaia, cru', 'Iogurte, natural'
].map(byName);

describe('papéis dos alimentos', () => {
  it('classifica pelo grupo e composição', () => {
    expect(roleOf(byName('Frango, peito, sem pele, grelhado'))).toBe('proteina');
    expect(roleOf(byName('Brócolis, cozido'))).toBe('vegetal');
    expect(roleOf(byName('Arroz, integral'))).toBe('carbo');
    expect(roleOf(byName('Azeite'))).toBe('gordura');
    expect(roleOf(byName('Abacate'))).toBe('gordura');
    expect(roleOf(byName('Iogurte, natural'))).toBe('laticinio');
    expect(missingRoles([byName('Arroz, integral')])).toEqual(['proteina', 'vegetal', 'gordura']);
  });
});

describe('cardápio semanal', () => {
  const alvo = macroTargets(2100, 90, { protPerKg: 2, carbG: 100, fatMinPerKg: 0.6 });
  const datas = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const menu = generateMenu({ profileId: 'p', semana: datas[0], datas, alvo, alimentos: ativos, receitas: [], todosAlimentos: all });

  it('fica perto da meta de kcal e proteína e dentro do low carb', () => {
    expect(menu.dias).toHaveLength(7);
    for (const d of menu.dias) {
      const t = dayTotals(d);
      expect(Math.abs(t.kcal! - alvo.kcal) / alvo.kcal).toBeLessThan(0.12);
      expect(t.prot!).toBeGreaterThan(alvo.prot * 0.85);
      expect(t.carb!).toBeLessThan(alvo.carb * 1.25);
      for (const m of d.refeicoes) for (const i of m.itens) expect(i.gramas % 5).toBe(0);
    }
  });

  it('varia ao longo da semana e é determinístico', () => {
    const almocos = new Set(menu.dias.map((d) => d.refeicoes.find((m) => m.refeicao === 'Almoço')!.itens[0].nome));
    expect(almocos.size).toBeGreaterThan(1);
    const denovo = generateMenu({ profileId: 'p', semana: datas[0], datas, alvo, alimentos: ativos, receitas: [], todosAlimentos: all });
    expect(denovo.dias).toEqual(menu.dias);
  });

  const receita: Recipe = {
    id: 'r1', nome: 'Omelete de frango', refeicoes: ['Almoço', 'Jantar'], porcoes: 2, preparo: '', ativa: true, criadoEm: '',
    ingredientes: [{ foodId: byName('Ovo, de galinha, inteiro, cozido').id, nome: 'ovo', gramas: 200 }, { foodId: byName('Frango, peito, sem pele, grelhado').id, nome: 'frango', gramas: 100 }]
  };

  it('calcula a receita e a usa no cardápio', () => {
    const n = recipeNutrition(receita, all);
    expect(n.pesoTotal).toBe(300);
    expect(n.pesoPorcao).toBe(150);
    expect(n.porPorcao.kcal).toBeCloseTo(n.total.kcal! / 2, 1);
    const f = recipeAsFood(receita, all);
    expect(f.per100.kcal).toBeCloseTo((n.total.kcal! * 100) / 300, 1);
    const m = generateMenu({ profileId: 'p', semana: datas[0], datas, alvo, alimentos: ativos, receitas: [receita], todosAlimentos: all });
    const almoco = m.dias[0].refeicoes.find((x) => x.refeicao === 'Almoço')!;
    expect(almoco.itens[0]).toMatchObject({ tipo: 'receita', refId: 'r1' });
    // Receita com pouca proteína para a refeição: entra uma carne para completar, e o dia segue na meta.
    for (const d of m.dias) expect(dayTotals(d).prot!).toBeGreaterThan(alvo.prot * 0.85);
    const n2 = m.dias[0].refeicoes.flatMap((x) => x.itens).filter((i) => i.tipo === 'receita');
    expect(n2).toHaveLength(1);
  });

  it('soma a lista de compras de dois perfis, abrindo as receitas', () => {
    const m2 = generateMenu({ profileId: 'q', semana: datas[0], datas, alvo, alimentos: ativos, receitas: [receita], todosAlimentos: all });
    const lista = aggregateMenus([menu, m2], new Map([['r1', receita]]), all);
    const ovo = lista.find((i) => i.foodId === byName('Ovo, de galinha, inteiro, cozido').id)!;
    expect(ovo.perfis!.sort()).toEqual(['p', 'q']);
    expect(lista.every((i) => i.gramas! % 10 === 0)).toBe(true);
    expect(fmtQty({ gramas: 1250 })).toBe('1,25 kg');
    const atual = [{ id: 'x', nome: 'Café', categoria: 'Outros', comprado: true, origem: 'manual' as const }, { id: 'y', nome: ovo.nome, foodId: ovo.foodId, categoria: 'Proteínas', comprado: true, origem: 'cardapio' as const }];
    let n = 0;
    const merged = mergeShopping(atual, lista, () => 'n' + n++);
    expect(merged.find((i) => i.nome === 'Café')).toBeTruthy();
    expect(merged.find((i) => i.foodId === ovo.foodId)!.comprado).toBe(true);
    expect(merged.filter((i) => i.comprado)).toHaveLength(2);
  });
});
