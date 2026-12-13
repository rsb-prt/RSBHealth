/**
 * Sugestões para corrigir a dieta: alimentos e receitas que mais trazem o nutriente em falta
 * por caloria, numa porção realista; e os alimentos que mais pesaram no nutriente em excesso.
 */
import type { Food } from './foods';
import { round, type NutrientKey } from './nutrients';

export type Origem = 'lista' | 'receita' | 'catalogo';
export interface Candidate { food: Food; origem: Origem }

export interface Suggestion {
  food: Food;
  origem: Origem;
  gramas: number;
  /** Quanto a porção traz do nutriente. */
  quantidade: number;
  /** Fração da referência diária que a porção cobre. */
  fracao: number;
  kcal: number;
}

/** Grupos que não entram como sugestão (doces, bebidas, temperos, industrializados). */
const FORA = new Set(['Miscelâneas', 'Bebidas (alcoólicas e não alcoólicas)', 'Produtos açucarados', 'Outros alimentos industrializados']);
/** Nesses grupos o alimento cru não é sugerido (a versão cozida está na tabela). */
const SO_COZIDO = new Set(['Carnes e derivados', 'Pescados e frutos do mar', 'Leguminosas e derivados', 'Cereais e derivados', 'Ovos e derivados']);

/** Porção típica em gramas: a do alimento, se houver; senão uma do grupo. */
export function porcaoTipica(f: Food): number {
  if (f.porcaoPadrao) return f.porcaoPadrao;
  if (/farinha|, pó\b|em pó/i.test(f.nome)) return 30;
  const kcal = f.per100.kcal ?? 0;
  switch (f.grupo) {
    case 'Gorduras e óleos': return 10;
    case 'Nozes e sementes': return 30;
    case 'Leite e derivados': return kcal < 100 ? 200 : 30;
    case 'Verduras, hortaliças e derivados': return 80;
    case 'Frutas e derivados': return 120;
    case 'Carnes e derivados':
    case 'Pescados e frutos do mar': return 120;
    case 'Ovos e derivados': return 100;
    case 'Leguminosas e derivados': return 140;
    default: return 100;
  }
}

const cru = (nome: string) => /,\s*crua?s?\b/i.test(nome);
/** Temperos e ervas (porção de poucos gramas), frituras e industrializados não viram sugestão. */
const NAO_SUGERIR = /^(coentro|salsa|cebolinha|manjeric|alfavaca|alho|tomate, (extrato|purê|molho))|frit[oa]s?\b|milanesa|chips|industrializ/i;

export interface SuggestOpts {
  /** Nutrientes em excesso: a porção sugerida não pode trazer muito deles. */
  evitar?: Partial<Record<NutrientKey, number>>;
  /** Quantas sugestões por origem. */
  limite?: number;
}

/**
 * Melhores fontes do nutriente: ordena pelo que a porção traz a cada 100 kcal e exige que ela
 * cubra pelo menos 15% da referência. Alimentos sem dado do nutriente ficam de fora.
 */
export function suggestFor(key: NutrientKey, referencia: number, pool: Candidate[], opts: SuggestOpts = {}): Suggestion[] {
  const limite = opts.limite ?? 3;
  const scored: (Suggestion & { score: number })[] = [];
  for (const { food: f, origem } of pool) {
    if (origem !== 'receita' && FORA.has(f.grupo)) continue;
    if (origem === 'catalogo' && SO_COZIDO.has(f.grupo) && cru(f.nome)) continue;
    if (origem === 'catalogo' && NAO_SUGERIR.test(f.nome)) continue;
    const v = f.per100[key];
    if (v == null || v <= 0) continue;
    const gramas = porcaoTipica(f);
    const quantidade = (v * gramas) / 100;
    const fracao = quantidade / referencia;
    if (fracao < 0.15) continue;
    if (opts.evitar && Object.entries(opts.evitar).some(([k, max]) => ((f.per100[k as NutrientKey] ?? 0) * gramas) / 100 > max!)) continue;
    const kcal = ((f.per100.kcal ?? 0) * gramas) / 100;
    scored.push({ food: f, origem, gramas, quantidade: round(quantidade, 3), fracao: round(fracao, 2), kcal: round(kcal), score: Math.min(fracao, 1.5) / Math.max(kcal, 40) });
  }
  scored.sort((a, b) => b.score - a.score);
  const out: Suggestion[] = [];
  const vistos = new Set<string>();
  const porOrigem: Record<Origem, number> = { lista: 0, receita: 0, catalogo: 0 };
  for (const s of scored) {
    // No catálogo, uma variação de cada alimento (ex.: só uma laranja).
    const base = s.origem === 'catalogo' ? s.food.nome.split(',')[0].trim().toLowerCase() : s.food.id;
    if (vistos.has(base) || porOrigem[s.origem] >= limite) continue;
    vistos.add(base);
    porOrigem[s.origem]++;
    const { score: _, ...sug } = s;
    out.push(sug);
  }
  return out;
}

export interface Contributor { foodId: string; nome: string; quantidade: number; fracao: number }

/** Quem mais trouxe o nutriente no período (para cortar ou trocar). */
export function topContributors(key: NutrientKey, logs: { foodId: string; nome: string; n: Partial<Record<NutrientKey, number | null>> }[], limite = 3): Contributor[] {
  const por = new Map<string, Contributor>();
  let total = 0;
  for (const l of logs) {
    const v = l.n[key];
    if (v == null || v <= 0) continue;
    total += v;
    const c = por.get(l.foodId) ?? { foodId: l.foodId, nome: l.nome, quantidade: 0, fracao: 0 };
    c.quantidade += v;
    por.set(l.foodId, c);
  }
  return [...por.values()]
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, limite)
    .map((c) => ({ ...c, quantidade: round(c.quantidade, 3), fracao: total ? round(c.quantidade / total, 2) : 0 }));
}
