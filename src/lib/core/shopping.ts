/** Lista de compras compartilhada: soma o que os cardápios da semana pedem, abrindo as receitas em ingredientes. */
import { grupoSimples, type Food } from './foods';
import { recipeNutrition, type Recipe } from './recipes';
import type { WeekMenu } from './menuPlan';

export interface ShoppingItem {
  id: string;
  nome: string;
  foodId?: string;
  gramas?: number | null;
  /** Texto livre (itens manuais: "1 pacote", "2 un."). */
  quantidade?: string;
  categoria: string;
  comprado: boolean;
  origem: 'cardapio' | 'manual';
  /** Perfis cujo cardápio pediu o item. */
  perfis?: string[];
}

export function aggregateMenus(menus: WeekMenu[], recipes: Map<string, Recipe>, foods: Map<string, Food>): Omit<ShoppingItem, 'id' | 'comprado'>[] {
  const acc = new Map<string, { gramas: number; perfis: Set<string> }>();
  const add = (foodId: string, g: number, perfil: string) => {
    const cur = acc.get(foodId) ?? { gramas: 0, perfis: new Set<string>() };
    cur.gramas += g;
    cur.perfis.add(perfil);
    acc.set(foodId, cur);
  };
  for (const m of menus)
    for (const d of m.dias)
      for (const ref of d.refeicoes)
        for (const it of ref.itens) {
          if (it.tipo === 'alimento') { add(it.refId, it.gramas, m.profileId); continue; }
          const rec = recipes.get(it.refId);
          if (!rec) continue;
          const peso = recipeNutrition(rec, foods).pesoTotal || 1;
          const fator = it.gramas / peso; // fração da receita inteira
          for (const ing of rec.ingredientes) add(ing.foodId, ing.gramas * fator, m.profileId);
        }
  return [...acc.entries()]
    .map(([foodId, a]) => {
      const f = foods.get(foodId);
      return { nome: f?.nome ?? foodId, foodId, gramas: Math.ceil(a.gramas / 10) * 10, categoria: f ? grupoSimples(f.grupo) : 'Outros', origem: 'cardapio' as const, perfis: [...a.perfis] };
    })
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome));
}

/**
 * Junta a lista nova do cardápio com a atual: itens manuais ficam; itens do cardápio são trocados,
 * mas o "comprado" se mantém quando o alimento continua na lista.
 */
export function mergeShopping(atual: ShoppingItem[], novos: Omit<ShoppingItem, 'id' | 'comprado'>[], newId: () => string): ShoppingItem[] {
  const comprados = new Set(atual.filter((i) => i.origem === 'cardapio' && i.comprado).map((i) => i.foodId));
  const manuais = atual.filter((i) => i.origem === 'manual');
  return [...manuais, ...novos.map((n) => ({ ...n, id: newId(), comprado: comprados.has(n.foodId) }))];
}

export function fmtQty(i: Pick<ShoppingItem, 'gramas' | 'quantidade'>): string {
  if (i.quantidade) return i.quantidade;
  if (!i.gramas) return '';
  return i.gramas >= 1000 ? `${(i.gramas / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg` : `${i.gramas} g`;
}
