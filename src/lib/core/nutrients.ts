/**
 * Nutrientes por 100 g (alimento) ou totais (registro).
 * null ou ausente = sem dado (desconhecido), nunca zero. Registros antigos só têm as 12 chaves da fase 1.
 */
export const NUTRIENTS = [
  // Energia e macronutrientes
  { key: 'kcal', nome: 'Energia', un: 'kcal', grupo: 'macro', dec: 0 },
  { key: 'prot', nome: 'Proteína', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'carb', nome: 'Carboidrato', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'fibra', nome: 'Fibra alimentar', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'gord', nome: 'Gordura total', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'satur', nome: 'Gordura saturada', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'mono', nome: 'Gordura monoinsaturada', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'poli', nome: 'Gordura poli-insaturada', un: 'g', grupo: 'macro', dec: 1 },
  { key: 'trans', nome: 'Gordura trans', un: 'g', grupo: 'macro', dec: 2 },
  { key: 'n6', nome: 'Ômega-6 (linoleico)', un: 'g', grupo: 'macro', dec: 2 },
  { key: 'n3', nome: 'Ômega-3 total', un: 'g', grupo: 'macro', dec: 2 },
  { key: 'ala', nome: 'Ômega-3 ALA (vegetal)', un: 'g', grupo: 'macro', dec: 2 },
  { key: 'epaDha', nome: 'Ômega-3 EPA + DHA (peixes)', un: 'g', grupo: 'macro', dec: 2 },
  { key: 'colest', nome: 'Colesterol', un: 'mg', grupo: 'macro', dec: 0 },
  // Vitaminas
  { key: 'vitA', nome: 'Vitamina A (RAE)', un: 'µg', grupo: 'vit', dec: 0 },
  { key: 'vitc', nome: 'Vitamina C', un: 'mg', grupo: 'vit', dec: 1 },
  { key: 'vitD', nome: 'Vitamina D', un: 'µg', grupo: 'vit', dec: 1 },
  { key: 'vitE', nome: 'Vitamina E', un: 'mg', grupo: 'vit', dec: 1 },
  { key: 'vitK', nome: 'Vitamina K', un: 'µg', grupo: 'vit', dec: 0 },
  { key: 'b1', nome: 'B1 (tiamina)', un: 'mg', grupo: 'vit', dec: 2 },
  { key: 'b2', nome: 'B2 (riboflavina)', un: 'mg', grupo: 'vit', dec: 2 },
  { key: 'b3', nome: 'B3 (niacina)', un: 'mg', grupo: 'vit', dec: 1 },
  { key: 'b5', nome: 'B5 (ácido pantotênico)', un: 'mg', grupo: 'vit', dec: 2 },
  { key: 'b6', nome: 'B6 (piridoxina)', un: 'mg', grupo: 'vit', dec: 2 },
  { key: 'b7', nome: 'B7 (biotina)', un: 'µg', grupo: 'vit', dec: 1 },
  { key: 'folato', nome: 'B9 (folato, DFE)', un: 'µg', grupo: 'vit', dec: 0 },
  { key: 'b12', nome: 'B12 (cobalamina)', un: 'µg', grupo: 'vit', dec: 2 },
  { key: 'colina', nome: 'Colina', un: 'mg', grupo: 'vit', dec: 0 },
  // Minerais
  { key: 'ca', nome: 'Cálcio', un: 'mg', grupo: 'min', dec: 0 },
  { key: 'p', nome: 'Fósforo', un: 'mg', grupo: 'min', dec: 0 },
  { key: 'mg', nome: 'Magnésio', un: 'mg', grupo: 'min', dec: 0 },
  { key: 'na', nome: 'Sódio', un: 'mg', grupo: 'min', dec: 0 },
  { key: 'k', nome: 'Potássio', un: 'mg', grupo: 'min', dec: 0 },
  { key: 'fe', nome: 'Ferro', un: 'mg', grupo: 'min', dec: 1 },
  { key: 'zn', nome: 'Zinco', un: 'mg', grupo: 'min', dec: 1 },
  { key: 'cu', nome: 'Cobre', un: 'mg', grupo: 'min', dec: 2 },
  { key: 'mn', nome: 'Manganês', un: 'mg', grupo: 'min', dec: 2 },
  { key: 'se', nome: 'Selênio', un: 'µg', grupo: 'min', dec: 0 },
  { key: 'iodo', nome: 'Iodo', un: 'µg', grupo: 'min', dec: 0 },
  { key: 'cr', nome: 'Cromo', un: 'µg', grupo: 'min', dec: 0 },
  { key: 'mo', nome: 'Molibdênio', un: 'µg', grupo: 'min', dec: 0 },
  { key: 'fl', nome: 'Flúor', un: 'mg', grupo: 'min', dec: 2 }
] as const;

export type NutrientKey = (typeof NUTRIENTS)[number]['key'];
export type NutrientGroup = 'macro' | 'vit' | 'min';
export const NUTRIENT_GROUPS: Record<NutrientGroup, string> = { macro: 'Energia e macronutrientes', vit: 'Vitaminas', min: 'Minerais' };

/** As 4 primeiras são obrigatórias (o app sempre teve); as demais podem faltar em registros antigos. */
export type Nutrients = { kcal: number | null; prot: number | null; gord: number | null; carb: number | null } & Partial<Record<NutrientKey, number | null>>;

export const NUTRIENT_KEYS: NutrientKey[] = NUTRIENTS.map((n) => n.key);
export const NUTRIENT_INFO = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n])) as Record<NutrientKey, (typeof NUTRIENTS)[number]>;
export const NUTRIENT_LABELS = Object.fromEntries(NUTRIENTS.map((n) => [n.key, `${n.nome} (${n.un})`])) as Record<NutrientKey, string>;

/** Campos do rótulo nutricional brasileiro (RDC 429/2020), na ordem da tabela. */
export const LABEL_KEYS: NutrientKey[] = ['kcal', 'carb', 'prot', 'gord', 'satur', 'trans', 'fibra', 'na'];

/** Valor da chave, com ausente = null. */
export const val = (n: Nutrients | undefined, k: NutrientKey): number | null => (n?.[k] ?? null) as number | null;

export function emptyNutrients(): Nutrients {
  return { kcal: 0, prot: 0, gord: 0, carb: 0 };
}

/** Nutrientes de uma porção em gramas, a partir dos valores por 100 g. Chave sem dado continua sem dado. */
export function scale(per100: Nutrients, grams: number): Nutrients {
  const out = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) {
    const v = per100[k];
    if (v === undefined) continue;
    out[k] = v === null ? null : round(v * grams / 100, 3);
  }
  for (const k of ['kcal', 'prot', 'gord', 'carb'] as const) if (out[k] === undefined) out[k] = null;
  return out;
}

/**
 * Soma simples (para kcal e macros do dia): sem dado conta como zero.
 * Para micronutrientes use sumKnown, que diz quanto do total é conhecido.
 */
export function sum(list: Nutrients[]): Nutrients {
  const out = emptyNutrients();
  for (const n of list) for (const k of NUTRIENT_KEYS) {
    const v = n[k];
    if (v == null) continue;
    out[k] = round((out[k] ?? 0) + v, 3);
  }
  return out;
}

/** Fração (0 a 1) do peso dos itens que tem dado para cada nutriente. */
export type Coverage = Partial<Record<NutrientKey, number>>;

export interface Item { n: Nutrients; gramas: number; /** Cobertura do próprio item (receita com ingrediente sem dado). */ cob?: Coverage }

/**
 * Soma itens e calcula a cobertura por nutriente, ponderada pelo peso.
 * Nutriente sem dado em nenhum item fica null (desconhecido), não zero.
 */
export function sumKnown(items: Item[]): { total: Nutrients; cob: Coverage } {
  const total = {} as Nutrients;
  const cob: Coverage = {};
  const peso = items.reduce((a, i) => a + Math.max(0, i.gramas), 0);
  for (const k of NUTRIENT_KEYS) {
    let s = 0, conhecido = 0, algum = false;
    for (const i of items) {
      const v = i.n[k];
      if (v == null) continue;
      algum = true;
      s += v;
      conhecido += Math.max(0, i.gramas) * (i.cob?.[k] ?? 1);
    }
    total[k] = algum ? round(s, 3) : null;
    cob[k] = peso ? round(conhecido / peso, 3) : 0;
  }
  return { total, cob };
}

export function round(v: number, d = 0): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
