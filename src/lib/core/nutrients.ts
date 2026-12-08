/** Nutrientes por 100 g (alimento) ou totais (registro). null = sem dado na tabela. */
export interface Nutrients {
  kcal: number | null;
  prot: number | null;
  gord: number | null;
  carb: number | null;
  fibra: number | null;
  ca: number | null;
  mg: number | null;
  fe: number | null;
  na: number | null;
  k: number | null;
  zn: number | null;
  vitc: number | null;
}

export const NUTRIENT_KEYS: (keyof Nutrients)[] = ['kcal', 'prot', 'gord', 'carb', 'fibra', 'ca', 'mg', 'fe', 'na', 'k', 'zn', 'vitc'];

export const NUTRIENT_LABELS: Record<keyof Nutrients, string> = {
  kcal: 'Energia (kcal)', prot: 'Proteína (g)', gord: 'Gordura (g)', carb: 'Carboidrato (g)', fibra: 'Fibra (g)',
  ca: 'Cálcio (mg)', mg: 'Magnésio (mg)', fe: 'Ferro (mg)', na: 'Sódio (mg)', k: 'Potássio (mg)', zn: 'Zinco (mg)', vitc: 'Vitamina C (mg)'
};

export function emptyNutrients(): Nutrients {
  return { kcal: 0, prot: 0, gord: 0, carb: 0, fibra: 0, ca: 0, mg: 0, fe: 0, na: 0, k: 0, zn: 0, vitc: 0 };
}

/** Nutrientes de uma porção em gramas, a partir dos valores por 100 g. */
export function scale(per100: Nutrients, grams: number): Nutrients {
  const out = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) {
    const v = per100[k];
    out[k] = v == null ? null : round(v * grams / 100, 2);
  }
  return out;
}

export function sum(list: Nutrients[]): Nutrients {
  const out = emptyNutrients();
  for (const n of list) for (const k of NUTRIENT_KEYS) out[k] = round((out[k] ?? 0) + (n[k] ?? 0), 2);
  return out;
}

export function round(v: number, d = 0): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
