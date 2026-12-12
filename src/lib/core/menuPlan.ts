/**
 * Cardápio semanal hipocalórico, low carb e rico em proteína, montado com os alimentos ativos
 * do perfil e as receitas ativas. Lógica pura e determinística (mesma semana = mesmo cardápio).
 */
import type { Food } from './foods';
import { round, scale, sum, type Nutrients } from './nutrients';
import type { MacroTargets } from './macros';
import { recipeFoodId, recipeNutrition, type Recipe, type RecipeMeal } from './recipes';

export type Role = 'proteina' | 'laticinio' | 'vegetal' | 'carbo' | 'fruta' | 'gordura' | 'outro';

export interface MenuItem {
  tipo: 'alimento' | 'receita';
  /** foodId (alimento) ou id da receita. */
  refId: string;
  /** Id do alimento usado no diário (para receita, o alimento "receita-<id>"). */
  foodId: string;
  nome: string;
  gramas: number;
  porcoes?: number;
  n: Nutrients;
}
export interface MenuMeal { refeicao: RecipeMeal; itens: MenuItem[] }
export interface MenuDay { data: string; refeicoes: MenuMeal[] }
export interface WeekMenu { profileId: string; semana: string; dias: MenuDay[]; alvo: MacroTargets; geradoEm: string }

/** Papel do alimento no prato, pelo grupo da TACO e pela composição. */
export function roleOf(f: Food): Role {
  const { kcal, prot, carb, gord } = f.per100;
  const k = kcal ?? 0, p = prot ?? 0, c = carb ?? 0, g = gord ?? 0;
  if (f.fonte === 'Receita') return 'outro';
  switch (f.grupo) {
    case 'Carnes e derivados':
    case 'Pescados e frutos do mar':
    case 'Ovos e derivados':
      return 'proteina';
    case 'Leite e derivados':
      return p >= 10 && (p * 4) / Math.max(k, 1) >= 0.35 ? 'proteina' : 'laticinio';
    case 'Verduras, hortaliças e derivados':
      return k < 60 ? 'vegetal' : 'carbo';
    case 'Frutas e derivados':
      return k > 0 && (g * 9) / k >= 0.6 ? 'gordura' : 'fruta'; // abacate, coco
    case 'Gorduras e óleos':
    case 'Nozes e sementes':
      return 'gordura';
    case 'Cereais e derivados':
    case 'Leguminosas e derivados':
      return 'carbo';
  }
  if (k > 0 && (p * 4) / k >= 0.45) return 'proteina';
  if (k > 0 && (g * 9) / k >= 0.6) return 'gordura';
  if (k > 0 && (c * 4) / k >= 0.6) return c > 0 && k < 60 ? 'vegetal' : 'carbo';
  return 'outro';
}

/** Parte do dia de cada refeição (kcal, proteína e carboidrato seguem a mesma divisão). */
export const MEAL_SHARE: Record<RecipeMeal, number> = { 'Café da manhã': 0.25, Almoço: 0.35, Lanche: 0.1, Jantar: 0.3, Ceia: 0 };

/** Estrutura do prato por refeição. Jantar sem carboidrato amiláceo (low carb). */
const TEMPLATE: Record<RecipeMeal, Role[][]> = {
  'Café da manhã': [['proteina', 'laticinio'], ['fruta'], ['gordura']],
  Almoço: [['proteina'], ['vegetal'], ['vegetal'], ['carbo'], ['gordura']],
  Lanche: [['laticinio', 'proteina'], ['gordura', 'fruta']],
  Jantar: [['proteina'], ['vegetal'], ['vegetal'], ['gordura']],
  Ceia: []
};

/** Limites de porção (g) por papel. */
const LIMITS: Record<Role, [number, number]> = {
  proteina: [60, 250], laticinio: [100, 300], vegetal: [80, 150], carbo: [40, 200], fruta: [80, 150], gordura: [0, 30], outro: [0, 0]
};

/** Embaralhamento determinístico. */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
function shuffled<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const r5 = (g: number) => Math.max(0, Math.round(g / 5) * 5);
const v = (x: number | null | undefined) => x ?? 0;

export interface MenuInput {
  profileId: string;
  semana: string; // segunda-feira
  datas: string[]; // os 7 dias
  alvo: MacroTargets;
  alimentos: Food[]; // ativos do perfil
  receitas: Recipe[]; // ativas
  todosAlimentos: Map<string, Food>; // para calcular receitas
  refeicoes?: RecipeMeal[];
}

/** Ajusta as gramas dos itens de uma refeição para chegar perto das metas da refeição. */
export function fitMeal(itens: { food: Food; role: Role; gramas: number; fixo?: boolean }[], alvo: { kcal: number; prot: number; carb: number }) {
  const tot = (pred: (i: (typeof itens)[number]) => boolean, k: keyof Nutrients) =>
    itens.filter(pred).reduce((a, i) => a + (v(i.food.per100[k]) * i.gramas) / 100, 0);
  for (const i of itens) if (!i.fixo) i.gramas = i.role === 'vegetal' ? 100 : i.role === 'fruta' ? 100 : LIMITS[i.role][0];
  for (let it = 0; it < 4; it++) {
    for (const i of itens) {
      if (i.fixo) continue;
      // Nenhum item passa de 60% das kcal da refeição (evita 270 g de queijo para bater a proteína).
      const kcal100 = v(i.food.per100.kcal);
      const hi = Math.min(LIMITS[i.role][1], kcal100 > 0 ? (alvo.kcal * 0.6 * 100) / kcal100 : Infinity);
      const lo = Math.min(LIMITS[i.role][0], hi);
      const per = i.food.per100;
      const outros = (k: keyof Nutrients) => tot((x) => x !== i, k);
      let g = i.gramas;
      if ((i.role === 'proteina' || (i.role === 'laticinio' && !itens.some((x) => x.role === 'proteina'))) && v(per.prot) > 0) {
        g = ((alvo.prot - outros('prot')) * 100) / v(per.prot);
      } else if (i.role === 'carbo' && v(per.carb) > 0) {
        g = ((alvo.carb - outros('carb')) * 100) / v(per.carb);
      } else if (i.role === 'gordura' && v(per.kcal) > 0) {
        g = ((alvo.kcal - outros('kcal')) * 100) / v(per.kcal);
      }
      i.gramas = Math.min(hi, Math.max(lo, g));
    }
  }
  for (const i of itens) if (!i.fixo) i.gramas = r5(i.gramas);
  return itens.filter((i) => i.gramas > 0);
}

export function generateMenu(o: MenuInput): WeekMenu {
  const refeicoes = o.refeicoes ?? (['Café da manhã', 'Almoço', 'Lanche', 'Jantar'] as RecipeMeal[]);
  const share = refeicoes.reduce((a, m) => a + MEAL_SHARE[m], 0) || 1;
  const porPapel = new Map<Role, Food[]>();
  for (const f of o.alimentos) {
    const r = roleOf(f);
    if (r !== 'outro') porPapel.set(r, [...(porPapel.get(r) ?? []), f]);
  }
  const r = rng(o.profileId + o.semana);
  /** Café e lanche: ovos, laticínios, produtos de rótulo e castanhas (sem carnes nem óleos); almoço e jantar: carnes e peixes (ovos só se não houver carne). */
  const carnes = (f: Food) => f.grupo === 'Carnes e derivados' || f.grupo === 'Pescados e frutos do mar';
  const temCarne = (porPapel.get('proteina') ?? []).some(carnes);
  const cabe = (m: RecipeMeal, f: Food) =>
    m === 'Café da manhã' || m === 'Lanche' || m === 'Ceia' ? !carnes(f) && f.grupo !== 'Gorduras e óleos' : !(temCarne && f.grupo === 'Ovos e derivados');
  // Uma fila embaralhada por refeição e papel: cada uso pega o próximo, para variar ao longo da semana.
  const filas = new Map<string, { lista: Food[]; i: number }>();
  const fila = (m: RecipeMeal, role: Role) => {
    const k = m + ':' + role;
    if (!filas.has(k)) filas.set(k, { lista: shuffled((porPapel.get(role) ?? []).filter((f) => cabe(m, f)), r), i: 0 });
    return filas.get(k)!;
  };
  const proximo = (m: RecipeMeal, roles: Role[], evitar: Set<string>): { food: Food; role: Role } | null => {
    for (const role of roles) {
      const f = fila(m, role);
      for (let t = 0; t < f.lista.length; t++) {
        const food = f.lista[f.i++ % f.lista.length];
        if (!evitar.has(food.id)) return { food, role };
      }
    }
    return null;
  };
  const receitasPor = (m: RecipeMeal) => shuffled(o.receitas.filter((x) => x.ativa && x.refeicoes.includes(m) && x.ingredientes.length), r);
  const filaRec = new Map(refeicoes.map((m) => [m, { lista: receitasPor(m), i: 0 }]));

  const dias: MenuDay[] = o.datas.map((data, di) => {
    // O que uma refeição não alcança (ex.: proteína no café) passa para a seguinte.
    let sobra = { kcal: 0, prot: 0, carb: 0 };
    const receitasDoDia = new Set<string>();
    return {
    data,
    refeicoes: refeicoes.map((m) => {
      const f = MEAL_SHARE[m] / share;
      const alvo = { kcal: o.alvo.kcal * f + sobra.kcal, prot: o.alvo.prot * f + Math.max(0, sobra.prot), carb: o.alvo.carb * f + Math.min(0, sobra.carb) };
      const itens: MenuItem[] = [];
      const usados = new Set<string>();
      let template = TEMPLATE[m];
      // Receita em dias alternados, quando houver (a mesma no máximo uma vez por dia).
      const fr = filaRec.get(m)!;
      const rec = fr.lista.length && di % 2 === 0 ? fr.lista[fr.i++ % fr.lista.length] : null;
      if (rec && !receitasDoDia.has(rec.id)) {
        receitasDoDia.add(rec.id);
        const n = recipeNutrition(rec, o.todosAlimentos);
        const kcalPorcao = v(n.porPorcao.kcal);
        if (kcalPorcao > 0) {
          const porcoes = Math.min(2, Math.max(0.5, Math.round(((alvo.kcal * 0.75) / kcalPorcao) * 4) / 4));
          const gramas = round(n.pesoPorcao * porcoes);
          itens.push({ tipo: 'receita', refId: rec.id, foodId: recipeFoodId(rec.id), nome: rec.nome, gramas, porcoes, n: scale(n.porPorcao, porcoes * 100) });
          // A receita faz o papel do carboidrato; a proteína só sai se a receita já cobre ~70% da meta da refeição.
          const cobreProteina = v(n.porPorcao.prot) * porcoes >= alvo.prot * 0.7;
          template = template.filter((roles) => !roles.some((x) => x === 'carbo' || x === 'laticinio' || (cobreProteina && x === 'proteina')));
        }
      }
      const escolhas: { food: Food; role: Role; gramas: number; fixo?: boolean }[] = [];
      for (const roles of template) {
        const p = proximo(m, roles, usados);
        if (!p) continue;
        usados.add(p.food.id);
        escolhas.push({ ...p, gramas: 0 });
      }
      const fromRecipe = sum(itens.map((i) => i.n));
      const resto = { kcal: alvo.kcal - v(fromRecipe.kcal), prot: alvo.prot - v(fromRecipe.prot), carb: alvo.carb - v(fromRecipe.carb) };
      for (const e of fitMeal(escolhas, resto)) {
        itens.push({ tipo: 'alimento', refId: e.food.id, foodId: e.food.id, nome: e.food.nome, gramas: e.gramas, n: scale(e.food.per100, e.gramas) });
      }
      const t = sum(itens.map((i) => i.n));
      sobra = { kcal: alvo.kcal - v(t.kcal), prot: alvo.prot - v(t.prot), carb: alvo.carb - v(t.carb) };
      return { refeicao: m, itens };
    })
  };
  });
  return { profileId: o.profileId, semana: o.semana, dias, alvo: o.alvo, geradoEm: new Date().toISOString() };
}

export const dayTotals = (d: MenuDay) => sum(d.refeicoes.flatMap((m) => m.itens.map((i) => i.n)));

/** O que falta na lista de alimentos ativos para montar um cardápio. */
export function missingRoles(alimentos: Food[]): Role[] {
  const tem = new Set(alimentos.map(roleOf));
  return (['proteina', 'vegetal', 'gordura'] as Role[]).filter((r) => !tem.has(r));
}

export const ROLE_PT: Record<Role, string> = {
  proteina: 'proteínas', laticinio: 'laticínios', vegetal: 'verduras e legumes', carbo: 'carboidratos', fruta: 'frutas', gordura: 'gorduras boas', outro: 'outros'
};
