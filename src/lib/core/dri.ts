/**
 * Dietary Reference Intakes (IOM / National Academies) e comparação com a dieta registrada.
 * Fontes: tabelas-resumo das DRIs (National Academies, 1997–2011), com as revisões de
 * cálcio e vitamina D (2011) e de sódio e potássio (2019). Valores para não gestantes, 14 anos ou mais.
 * EPA + DHA não têm DRI: a referência de 250 mg/dia é da EFSA (2010), marcada como tal.
 */
import type { Sex } from './energy';
import type { Coverage, NutrientKey, Nutrients } from './nutrients';
import { round } from './nutrients';

/** Tipo da referência: RDA (cobre 97–98% das pessoas), AI (ingestão adequada, menos certeza), ou outra. */
export type RefKind = 'RDA' | 'AI' | 'EFSA';

export interface DriRef {
  key: NutrientKey | 'cl';
  /** Meta mínima (RDA ou AI). */
  alvo: number | null;
  tipo: RefKind;
  /** Limite superior tolerável (UL), quando ele vale para o total da dieta. */
  ul?: number | null;
  /** Limite para reduzir risco crônico (sódio, CDRR) ou percentual de energia (gordura saturada, trans). */
  max?: number | null;
  nota?: string;
}

type Faixa = '14-18' | '19-30' | '31-50' | '51-70' | '>70';
export function faixaEtaria(idade: number): Faixa | null {
  if (idade < 14) return null;
  if (idade < 19) return '14-18';
  if (idade < 31) return '19-30';
  if (idade < 51) return '31-50';
  if (idade < 71) return '51-70';
  return '>70';
}

/** [homem, mulher] por faixa; um número só vale para os dois. */
type V = number | [number, number];
type Tab = Record<Faixa, V>;
const all = (v: V): Tab => ({ '14-18': v, '19-30': v, '31-50': v, '51-70': v, '>70': v });
const adulto = (teen: V, adult: V): Tab => ({ '14-18': teen, '19-30': adult, '31-50': adult, '51-70': adult, '>70': adult });

const ALVO: Partial<Record<NutrientKey | 'cl', { tipo: RefKind; t: Tab }>> = {
  vitA: { tipo: 'RDA', t: adulto([900, 700], [900, 700]) },
  vitc: { tipo: 'RDA', t: adulto([75, 65], [90, 75]) },
  vitD: { tipo: 'RDA', t: { '14-18': 15, '19-30': 15, '31-50': 15, '51-70': 15, '>70': 20 } },
  vitE: { tipo: 'RDA', t: all(15) },
  vitK: { tipo: 'AI', t: adulto(75, [120, 90]) },
  b1: { tipo: 'RDA', t: adulto([1.2, 1.0], [1.2, 1.1]) },
  b2: { tipo: 'RDA', t: adulto([1.3, 1.0], [1.3, 1.1]) },
  b3: { tipo: 'RDA', t: all([16, 14]) },
  b5: { tipo: 'AI', t: all(5) },
  b6: { tipo: 'RDA', t: { '14-18': [1.3, 1.2], '19-30': 1.3, '31-50': 1.3, '51-70': [1.7, 1.5], '>70': [1.7, 1.5] } },
  b7: { tipo: 'AI', t: adulto(25, 30) },
  folato: { tipo: 'RDA', t: all(400) },
  b12: { tipo: 'RDA', t: all(2.4) },
  colina: { tipo: 'AI', t: adulto([550, 400], [550, 425]) },
  ca: { tipo: 'RDA', t: { '14-18': 1300, '19-30': 1000, '31-50': 1000, '51-70': [1000, 1200], '>70': 1200 } },
  p: { tipo: 'RDA', t: adulto(1250, 700) },
  mg: { tipo: 'RDA', t: { '14-18': [410, 360], '19-30': [400, 310], '31-50': [420, 320], '51-70': [420, 320], '>70': [420, 320] } },
  na: { tipo: 'AI', t: all(1500) },
  k: { tipo: 'AI', t: adulto([3000, 2300], [3400, 2600]) },
  cl: { tipo: 'AI', t: { '14-18': 2300, '19-30': 2300, '31-50': 2300, '51-70': 2000, '>70': 1800 } },
  fe: { tipo: 'RDA', t: { '14-18': [11, 15], '19-30': [8, 18], '31-50': [8, 18], '51-70': 8, '>70': 8 } },
  zn: { tipo: 'RDA', t: adulto([11, 9], [11, 8]) },
  cu: { tipo: 'RDA', t: adulto(0.89, 0.9) },
  mn: { tipo: 'AI', t: adulto([2.2, 1.6], [2.3, 1.8]) },
  se: { tipo: 'RDA', t: all(55) },
  iodo: { tipo: 'RDA', t: all(150) },
  cr: { tipo: 'AI', t: { '14-18': [35, 24], '19-30': [35, 25], '31-50': [35, 25], '51-70': [30, 20], '>70': [30, 20] } },
  mo: { tipo: 'RDA', t: adulto(43, 45) },
  fl: { tipo: 'AI', t: adulto(3, [4, 3]) },
  fibra: { tipo: 'AI', t: { '14-18': [38, 26], '19-30': [38, 25], '31-50': [38, 25], '51-70': [30, 21], '>70': [30, 21] } },
  n6: { tipo: 'AI', t: { '14-18': [16, 11], '19-30': [17, 12], '31-50': [17, 12], '51-70': [14, 11], '>70': [14, 11] } },
  ala: { tipo: 'AI', t: adulto([1.6, 1.1], [1.6, 1.1]) },
  epaDha: { tipo: 'EFSA', t: all(0.25) }
};

/**
 * ULs que valem para o total da dieta. Ficam de fora os que a IOM define só para suplemento ou
 * forma sintética (magnésio, niacina, folato, vitamina E) e o da vitamina A (só retinol pré-formado).
 */
const UL: Partial<Record<NutrientKey | 'cl', Tab>> = {
  vitc: adulto(1800, 2000),
  vitD: all(100),
  b6: adulto(80, 100),
  colina: adulto(3000, 3500),
  ca: { '14-18': 3000, '19-30': 2500, '31-50': 2500, '51-70': 2000, '>70': 2000 },
  p: { '14-18': 4000, '19-30': 4000, '31-50': 4000, '51-70': 4000, '>70': 3000 },
  fe: all(45),
  zn: adulto(34, 40),
  cu: adulto(8, 10),
  mn: adulto(9, 11),
  se: all(400),
  iodo: adulto(900, 1100),
  mo: adulto(1700, 2000),
  fl: all(10)
};

const pick = (v: V, sexo: Sex) => (Array.isArray(v) ? v[sexo === 'M' ? 0 : 1] : v);

export interface DriInput { sexo: Sex; idade: number; pesoKg: number | null; kcal: number }

/** Referências do perfil. kcal = meta (ou média) diária, usada nos limites em % da energia. */
export function driFor(p: DriInput): DriRef[] | null {
  const f = faixaEtaria(p.idade);
  if (!f) return null;
  const out: DriRef[] = [];
  for (const [key, a] of Object.entries(ALVO) as [NutrientKey | 'cl', { tipo: RefKind; t: Tab }][]) {
    const u = UL[key];
    out.push({ key, alvo: pick(a.t[f], p.sexo), tipo: a.tipo, ul: u ? pick(u[f], p.sexo) : null });
  }
  const set = (key: DriRef['key'], extra: Partial<DriRef>) => Object.assign(out.find((r) => r.key === key)!, extra);
  set('na', { max: 2300, nota: 'Acima de 2.300 mg/dia, reduzir diminui o risco cardiovascular (CDRR, 2019). O sal colocado no preparo não entra nos registros, então o valor real costuma ser maior.' });
  set('cl', { nota: 'Estimado a partir do sódio (sal de cozinha).' });
  set('fibra', { nota: 'AI de 14 g a cada 1.000 kcal.' });
  set('epaDha', { nota: 'Sem DRI; referência da EFSA para adultos.' });
  set('vitA', { nota: 'O limite superior vale só para retinol (suplemento, fígado), não para carotenoides.' });
  set('mg', { nota: 'O limite superior da IOM vale só para suplementos.' });
  // Proteína: RDA 0,8 g/kg (a meta do app costuma ser maior, para hipertrofia).
  if (p.pesoKg) out.push({ key: 'prot', alvo: round(0.8 * p.pesoKg, 0), tipo: 'RDA', nota: 'RDA de 0,8 g/kg; a meta do app para hipertrofia é maior.' });
  // Limites em % da energia (Dietary Guidelines / OMS): saturada < 10%, trans < 1%.
  out.push({ key: 'satur', alvo: null, tipo: 'RDA', max: round((p.kcal * 0.1) / 9, 1), nota: 'Menos de 10% da energia.' });
  out.push({ key: 'trans', alvo: null, tipo: 'RDA', max: round((p.kcal * 0.01) / 9, 1), nota: 'O mínimo possível; menos de 1% da energia (OMS).' });
  return out;
}

export type DriStatus = 'baixo' | 'atencao' | 'ok' | 'excesso' | 'semdado';

export interface DriResult extends DriRef {
  valor: number | null;
  /** Fração do que foi comido que tem dado deste nutriente. */
  cob: number;
  /** valor / alvo. */
  pct: number | null;
  status: DriStatus;
}

/** Abaixo disso de cobertura não dá para julgar. */
export const MIN_COBERTURA = 0.6;

/**
 * Compara a média diária com as referências.
 * - baixo: menos de 70% do alvo; atenção: entre 70% e 100%.
 * - excesso: acima do UL ou do limite (sódio, saturada, trans).
 * - semdado: cobertura abaixo de 60%.
 * Com cobertura parcial o valor é um piso: o excesso vale; a falta pode ser só falta de dado.
 */
export function evaluate(refs: DriRef[], media: Nutrients, cob: Coverage): DriResult[] {
  return refs.map((r) => {
    const key = r.key === 'cl' ? 'na' : r.key;
    const bruto = media[key] ?? null;
    const valor = bruto == null ? null : r.key === 'cl' ? round(bruto * (35.45 / 22.99), 0) : bruto;
    const c = cob[key] ?? 0;
    const pct = valor != null && r.alvo ? valor / r.alvo : null;
    let status: DriStatus;
    const limite = Math.min(r.ul ?? Infinity, r.max ?? Infinity);
    if (valor != null && c > 0 && valor > limite) status = 'excesso';
    else if (valor == null || c < MIN_COBERTURA) status = 'semdado';
    else if (pct == null) status = 'ok';
    // Sal do preparo e do prato não entra nos registros: sódio e cloreto baixos não são julgados.
    else if (key === 'na' && pct < 1) status = 'semdado';
    else status = pct < 0.7 ? 'baixo' : pct < 1 ? 'atencao' : 'ok';
    return { ...r, valor, cob: c, pct, status };
  });
}
