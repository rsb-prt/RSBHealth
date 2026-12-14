/** Receitas do banco compartilhado: ingredientes em gramas, nutrientes calculados pelos alimentos. */
import type { Food } from './foods';
import { round, scale, sumKnown, type Coverage, type Nutrients } from './nutrients';

export type RecipeMeal = 'Café da manhã' | 'Almoço' | 'Lanche' | 'Jantar' | 'Ceia';

export interface Ingredient { foodId: string; nome: string; gramas: number }

export interface Recipe {
  id: string;
  nome: string;
  /** Refeições em que a receita cabe no cardápio. */
  refeicoes: RecipeMeal[];
  porcoes: number;
  ingredientes: Ingredient[];
  /** Peso pronto (após cozimento), se pesado; senão vale a soma dos ingredientes. */
  pesoProntoG?: number | null;
  preparo: string;
  tempoMin?: number | null;
  /** Ativa (entra no cardápio) ou pausada; excluir apaga, porque registros já feitos guardam uma cópia. */
  ativa: boolean;
  criadoEm: string;
}

export interface RecipeNutrition { total: Nutrients; porPorcao: Nutrients; pesoTotal: number; pesoPorcao: number; per100: Nutrients; cob: Coverage }

export function recipeNutrition(r: Pick<Recipe, 'ingredientes' | 'porcoes' | 'pesoProntoG'>, foods: Map<string, Food>): RecipeNutrition {
  // Ingrediente que sumiu do banco conta como peso sem dado.
  const { total, cob } = sumKnown(r.ingredientes.map((i) => {
    const f = foods.get(i.foodId);
    return { n: f ? scale(f.per100, i.gramas) : { kcal: null, prot: null, gord: null, carb: null }, gramas: i.gramas, cob: f?.cob };
  }));
  const pesoTotal = r.pesoProntoG || r.ingredientes.reduce((a, i) => a + i.gramas, 0);
  const porcoes = Math.max(1, r.porcoes);
  return {
    total,
    porPorcao: scale(total, 100 / porcoes), // scale(x, 100/n) = x / n
    pesoTotal,
    pesoPorcao: round(pesoTotal / porcoes),
    per100: pesoTotal ? scale(total, (100 * 100) / pesoTotal) : scale(total, 0),
    cob
  };
}

/** A receita também vira um alimento (fonte "Receita"), para o diário registrar em gramas ou porções. */
export function recipeAsFood(r: Recipe, foods: Map<string, Food>): Food {
  const n = recipeNutrition(r, foods);
  // Cobertura só entra quando algum nutriente é parcial (a maioria das receitas fica sem o campo).
  const parcial = Object.fromEntries(Object.entries(n.cob).filter(([, v]) => v! > 0 && v! < 1));
  return { id: recipeFoodId(r.id), nome: r.nome, grupo: 'Receitas', fonte: 'Receita', porcaoPadrao: n.pesoPorcao, per100: n.per100, ...(Object.keys(parcial).length ? { cob: parcial } : {}) };
}
export const recipeFoodId = (recipeId: string) => 'receita-' + recipeId;
