/** Receitas do banco compartilhado: ingredientes em gramas, nutrientes calculados pelos alimentos. */
import type { Food } from './foods';
import { round, scale, sum, type Nutrients } from './nutrients';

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

export interface RecipeNutrition { total: Nutrients; porPorcao: Nutrients; pesoTotal: number; pesoPorcao: number; per100: Nutrients }

export function recipeNutrition(r: Pick<Recipe, 'ingredientes' | 'porcoes' | 'pesoProntoG'>, foods: Map<string, Food>): RecipeNutrition {
  const total = sum(r.ingredientes.map((i) => { const f = foods.get(i.foodId); return f ? scale(f.per100, i.gramas) : scale(EMPTY, 0); }));
  const pesoTotal = r.pesoProntoG || r.ingredientes.reduce((a, i) => a + i.gramas, 0);
  const porcoes = Math.max(1, r.porcoes);
  return {
    total,
    porPorcao: scale(total, 100 / porcoes), // scale(x, 100/n) = x / n
    pesoTotal,
    pesoPorcao: round(pesoTotal / porcoes),
    per100: pesoTotal ? scale(total, (100 * 100) / pesoTotal) : scale(total, 0)
  };
}

const EMPTY: Nutrients = { kcal: 0, prot: 0, gord: 0, carb: 0, fibra: 0, ca: 0, mg: 0, fe: 0, na: 0, k: 0, zn: 0, vitc: 0 };

/** A receita também vira um alimento (fonte "Receita"), para o diário registrar em gramas ou porções. */
export function recipeAsFood(r: Recipe, foods: Map<string, Food>): Food {
  const n = recipeNutrition(r, foods);
  return { id: recipeFoodId(r.id), nome: r.nome, grupo: 'Receitas', fonte: 'Receita', porcaoPadrao: n.pesoPorcao, per100: n.per100 };
}
export const recipeFoodId = (recipeId: string) => 'receita-' + recipeId;
