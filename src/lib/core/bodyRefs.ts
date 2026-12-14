import type { Sex } from './energy';

/**
 * Referências de composição corporal que mudam com o sexo.
 * - % de gordura: faixa "atleta/fitness a média" do ACE (American Council on Exercise):
 *   homens 14–24%, mulheres 21–31%. Mulheres têm gordura essencial maior (~10–13% contra 2–5%).
 * - Cintura: risco cardiometabólico da OMS (2008) e IDF: homens ≥ 94 cm aumentado e ≥ 102 cm alto;
 *   mulheres ≥ 80 cm e ≥ 88 cm.
 */
export interface BodyRefs {
  gordura: { min: number; max: number; essencial: number };
  cintura: { aumentado: number; alto: number };
}

export function bodyRefs(sexo: Sex): BodyRefs {
  return sexo === 'F'
    ? { gordura: { min: 21, max: 31, essencial: 13 }, cintura: { aumentado: 80, alto: 88 } }
    : { gordura: { min: 14, max: 24, essencial: 5 }, cintura: { aumentado: 94, alto: 102 } };
}

export type RiscoCintura = 'baixo' | 'aumentado' | 'alto';
export function riscoCintura(cm: number, sexo: Sex): RiscoCintura {
  const r = bodyRefs(sexo).cintura;
  return cm >= r.alto ? 'alto' : cm >= r.aumentado ? 'aumentado' : 'baixo';
}
