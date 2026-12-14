import { round } from './nutrients';

export interface MacroSettings {
  /** g de proteína por kg de peso (1,8 a 2,2). */
  protPerKg: number;
  /** Carboidrato diário em g (low carb moderado: 75 a 130). */
  carbG: number;
  /** Mínimo de gordura em g por kg (0,6). */
  fatMinPerKg: number;
}

export const DEFAULT_MACROS: MacroSettings = { protPerKg: 2.0, carbG: 100, fatMinPerKg: 0.6 };

/**
 * Mulheres: mínimo de gordura maior (0,8 g/kg). Dieta muito pobre em gordura e em energia
 * se associa a alterações do ciclo menstrual e da saúde óssea (baixa disponibilidade de energia,
 * RED-S); proteína e carboidrato seguem a mesma lógica por kg.
 */
export const DEFAULT_MACROS_F: MacroSettings = { protPerKg: 2.0, carbG: 100, fatMinPerKg: 0.8 };

export const defaultMacros = (sexo: 'M' | 'F'): MacroSettings => ({ ...(sexo === 'F' ? DEFAULT_MACROS_F : DEFAULT_MACROS) });

export interface MacroTargets {
  kcal: number;
  prot: number;
  carb: number;
  gord: number;
  fibra: number;
  /** Carboidrato reduzido para garantir o mínimo de gordura. */
  carbReduzido: boolean;
}

export function macroTargets(kcal: number, weightKg: number, s: MacroSettings = DEFAULT_MACROS): MacroTargets {
  const prot = s.protPerKg * weightKg;
  const fatMin = s.fatMinPerKg * weightKg;
  let carb = s.carbG;
  let gord = (kcal - prot * 4 - carb * 4) / 9;
  let carbReduzido = false;
  if (gord < fatMin) {
    gord = fatMin;
    const c = Math.max(0, (kcal - prot * 4 - gord * 9) / 4);
    carbReduzido = c < carb;
    carb = c;
  }
  // Fibra: 14 g por 1.000 kcal, entre 25 e 38 g.
  const fibra = Math.min(38, Math.max(25, (kcal / 1000) * 14));
  return { kcal, prot: round(prot), carb: round(carb), gord: round(gord), fibra: round(fibra), carbReduzido };
}
