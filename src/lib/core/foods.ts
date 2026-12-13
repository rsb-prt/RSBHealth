import type { ISODate } from './dates';
import type { Coverage, NutrientKey, Nutrients } from './nutrients';

/** Alimento do banco compartilhado (TACO ou rótulo digitado). Valores por 100 g. */
export interface Food {
  id: string;
  nome: string;
  grupo: string;
  fonte: 'TACO' | 'Rótulo' | 'Manual' | 'Receita';
  porcaoPadrao?: number; // g
  per100: Nutrients;
  /** Receitas: fração do peso dos ingredientes com dado de cada nutriente (ausente = 1). */
  cob?: Coverage;
  /** TACO: nutrientes completados por um alimento equivalente da USDA SR28. */
  usda?: { ndb: string; nome: string; chaves: NutrientKey[] };
}

/** Estado do alimento na lista de cada perfil. */
export type FoodStatus = 'ativo' | 'pausado' | 'excluido';

export interface FoodPref {
  profileId: string;
  foodId: string;
  status: FoodStatus;
  pausadoAte?: ISODate; // pausa volta sozinha nessa data
  favorito?: boolean;
}

/** Estado efetivo numa data: pausa vencida volta a ativo. Sem preferência = não está na lista. */
export function effectiveStatus(pref: FoodPref | undefined, on: ISODate): FoodStatus | null {
  if (!pref) return null;
  if (pref.status === 'pausado' && pref.pausadoAte && pref.pausadoAte <= on) return 'ativo';
  return pref.status;
}

/** Remove acentos e caixa, para busca. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Busca por todas as palavras, em qualquer ordem. */
export function matches(food: Pick<Food, 'nome' | 'grupo'>, query: string): boolean {
  const q = normalize(query).split(/\s+/).filter(Boolean);
  if (!q.length) return true;
  const hay = normalize(food.nome + ' ' + food.grupo);
  return q.every((w) => hay.includes(w));
}

/** Grupos simplificados usados no filtro da lista. */
export const GRUPO_SIMPLES: Record<string, string> = {
  'Carnes e derivados': 'Proteínas',
  'Pescados e frutos do mar': 'Proteínas',
  'Ovos e derivados': 'Proteínas',
  'Leite e derivados': 'Laticínios',
  'Verduras, hortaliças e derivados': 'Vegetais',
  'Frutas e derivados': 'Frutas',
  'Gorduras e óleos': 'Gorduras',
  'Nozes e sementes': 'Gorduras',
  'Leguminosas e derivados': 'Leguminosas',
  'Cereais e derivados': 'Cereais',
  'Bebidas (alcoólicas e não alcoólicas)': 'Outros',
  'Produtos açucarados': 'Outros',
  'Alimentos preparados': 'Outros',
  'Outros alimentos industrializados': 'Outros',
  'Miscelâneas': 'Outros'
};

export function grupoSimples(grupo: string): string {
  return GRUPO_SIMPLES[grupo] ?? grupo;
}

/** Linha de src/data/taco.json (gerado por scripts/build-nutrients.mjs). */
export interface TacoRow { taco: number; nome: string; grupo: string; n: Partial<Nutrients>; usda?: string; usdaNome?: string; usdaChaves?: NutrientKey[] }

export function tacoToFood(t: TacoRow): Food {
  return {
    id: 'taco-' + t.taco,
    nome: t.nome,
    grupo: t.grupo,
    fonte: 'TACO',
    per100: { kcal: null, prot: null, gord: null, carb: null, ...t.n },
    ...(t.usda ? { usda: { ndb: t.usda, nome: t.usdaNome!, chaves: t.usdaChaves ?? [] } } : {})
  };
}
