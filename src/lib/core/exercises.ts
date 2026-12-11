/**
 * Catálogo de exercícios: free-exercise-db (domínio público), com rótulos em português e
 * o equipamento que cada exercício exige, no vocabulário de equipamentos do app.
 */

export const FEDB_COMMIT = '1932bd844ae839ec2d9bcdc95be43f49636ee0d4';
const IMG_BASE = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${FEDB_COMMIT}/exercises/`;

/** Linha de src/data/exercises.json (gerado por scripts/build-exercises.mjs). */
export interface RawExercise {
  id: string;
  n: string; // nome em inglês
  e: string | null; // equipamento no free-exercise-db
  c: string; // categoria
  l: string; // nível
  m: string | null; // mecânica
  f: string | null; // força
  p: string[]; // músculos principais
  s: string[]; // secundários
  i: string[]; // instruções em inglês
  img?: string[];
}

/** Tradução feita à mão (src/data/exercisesPt.json). */
export interface PtText { nome: string; passos?: string[]; dica?: string }

export interface Exercise {
  id: string;
  nome: string; // português quando traduzido; senão, o nome original
  nomeEn: string;
  traduzido: boolean;
  equip: string | null;
  categoria: string;
  nivel: string;
  composto: boolean;
  musculos: string[];
  secundarios: string[];
  passos: string[];
  passosPt: boolean;
  dica?: string;
  requer: string[];
  fotos: string[];
}

/* ---------- Equipamentos ---------- */

export interface EquipmentDef { id: string; nome: string; grupo: 'Casa' | 'Academia'; nota?: string }

export const EQUIPMENT: EquipmentDef[] = [
  { id: 'colchonete', nome: 'Colchonete', grupo: 'Casa' },
  { id: 'barraFixa', nome: 'Barra fixa', grupo: 'Casa' },
  { id: 'elasticos', nome: 'Elásticos (auxílio e resistência)', grupo: 'Casa' },
  { id: 'halteres', nome: 'Halteres', grupo: 'Casa' },
  { id: 'banco', nome: 'Banco ajustável (inclinado/declinado)', grupo: 'Casa' },
  { id: 'kettlebell', nome: 'Kettlebell', grupo: 'Casa' },
  { id: 'paralelas', nome: 'Paralelas (dip)', grupo: 'Casa' },
  { id: 'bolaSuica', nome: 'Bola suíça', grupo: 'Casa' },
  { id: 'medicineBall', nome: 'Medicine ball', grupo: 'Casa' },
  { id: 'rolo', nome: 'Rolo de liberação', grupo: 'Casa' },
  { id: 'rodaAbdominal', nome: 'Roda abdominal', grupo: 'Casa' },
  { id: 'barra', nome: 'Barra olímpica, anilhas e suporte', grupo: 'Academia' },
  { id: 'barraW', nome: 'Barra W', grupo: 'Academia' },
  { id: 'polia', nome: 'Polias e cabos (crossover)', grupo: 'Academia' },
  { id: 'maquinas', nome: 'Máquinas (leg press, cadeiras, Smith…)', grupo: 'Academia' },
  { id: 'outros', nome: 'Outros acessórios (caixa, trenó, corda…)', grupo: 'Academia' }
];

export interface EquipmentSets { casa: string[]; academia: string[] }

/** Equipamentos do Ricardo (dez/2026); a academia vem completa. Editável na tela de equipamentos. */
export const DEFAULT_EQUIPMENT: EquipmentSets = {
  casa: ['colchonete', 'barraFixa', 'elasticos', 'halteres', 'banco'],
  academia: EQUIPMENT.map((e) => e.id)
};

const BY_EQUIP: Record<string, string[]> = {
  dumbbell: ['halteres'],
  bands: ['elasticos'],
  barbell: ['barra'],
  'e-z curl bar': ['barraW'],
  cable: ['polia'],
  machine: ['maquinas'],
  kettlebells: ['kettlebell'],
  'medicine ball': ['medicineBall'],
  'exercise ball': ['bolaSuica'],
  'foam roll': ['rolo']
};

/** Exceções conferidas à mão. */
const REQ_OVERRIDE: Record<string, string[]> = {
  Goblet_Squat: ['halteres'], // o banco original usa kettlebell; com um halter é o mesmo movimento
  Dumbbell_Step_Ups: ['halteres', 'banco'],
  Split_Squat_with_Dumbbells: ['halteres', 'banco'],
  'Band_Assisted_Pull-Up': ['barraFixa', 'elasticos'],
  Natural_Glute_Ham_Raise: ['colchonete'],
  Inverted_Row: ['barra'],
  'Dips_-_Chest_Version': ['paralelas'],
  'Dips_-_Triceps_Version': ['paralelas'],
  Bench_Dips: ['banco'],
  Ab_Roller: ['rodaAbdominal'],
  Plank: [],
  Single_Leg_Glute_Bridge: []
};

export function requirements(x: Pick<RawExercise, 'id' | 'n' | 'e'>): string[] {
  if (REQ_OVERRIDE[x.id]) return REQ_OVERRIDE[x.id];
  const n = x.n.toLowerCase();
  const req = new Set(BY_EQUIP[x.e ?? ''] ?? []);
  if (/smith/.test(n)) req.add('maquinas');
  if (/pull-?ups?\b|pullup|chin-?up|hanging|muscle up/.test(n) && !/machine|pulldown/.test(n)) req.add('barraFixa');
  if (/\bdips?\b/.test(n) && !/bench dip/.test(n)) req.add('paralelas');
  if (/bench|incline|decline|preacher/.test(n) && !/machine|smith|cable|bench jump/.test(n)) req.add('banco');
  if (/exercise ball|stability ball|swiss ball/.test(n)) req.add('bolaSuica');
  if (/ab roller/.test(n)) req.add('rodaAbdominal');
  if (/\bband/.test(n)) req.add('elasticos');
  if (x.e === 'other' && req.size === 0) req.add('outros');
  return [...req];
}

export const isAvailable = (ex: Pick<Exercise, 'requer'>, have: Iterable<string>) => {
  const s = new Set(have);
  return ex.requer.every((r) => s.has(r));
};

/* ---------- Rótulos ---------- */

export const MUSCLE_PT: Record<string, string> = {
  abdominals: 'Abdômen', abductors: 'Abdutores', adductors: 'Adutores', biceps: 'Bíceps', calves: 'Panturrilhas',
  chest: 'Peitoral', forearms: 'Antebraços', glutes: 'Glúteos', hamstrings: 'Posteriores da coxa', lats: 'Dorsais',
  'lower back': 'Lombar', 'middle back': 'Meio das costas', neck: 'Pescoço', quadriceps: 'Quadríceps',
  shoulders: 'Ombros', traps: 'Trapézio', triceps: 'Tríceps'
};
export const EQUIP_PT: Record<string, string> = {
  'body only': 'Peso corporal', dumbbell: 'Halteres', bands: 'Elásticos', barbell: 'Barra', 'e-z curl bar': 'Barra W',
  cable: 'Polia', machine: 'Máquina', kettlebells: 'Kettlebell', 'medicine ball': 'Medicine ball',
  'exercise ball': 'Bola suíça', 'foam roll': 'Rolo', other: 'Outro'
};
export const CATEGORY_PT: Record<string, string> = {
  strength: 'Força', stretching: 'Alongamento', plyometrics: 'Pliometria', powerlifting: 'Powerlifting',
  'olympic weightlifting': 'Levantamento olímpico', strongman: 'Strongman', cardio: 'Cardio'
};
export const LEVEL_PT: Record<string, string> = { beginner: 'Iniciante', intermediate: 'Intermediário', expert: 'Avançado' };

export const muscleLabel = (m: string) => MUSCLE_PT[m] ?? m;

/* ---------- Montagem ---------- */

export function buildCatalog(raw: RawExercise[], pt: Record<string, PtText>): Exercise[] {
  return raw.map((x) => {
    const t = pt[x.id];
    return {
      id: x.id,
      nome: t?.nome ?? x.n,
      nomeEn: x.n,
      traduzido: !!t,
      equip: x.e,
      categoria: x.c,
      nivel: x.l,
      composto: x.m === 'compound',
      musculos: x.p,
      secundarios: x.s,
      passos: t?.passos ?? x.i,
      passosPt: !!t?.passos,
      dica: t?.dica,
      requer: requirements(x),
      fotos: (x.img ?? [`${x.id}/0.jpg`, `${x.id}/1.jpg`]).map((p) => IMG_BASE + p)
    };
  });
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface CatalogFilter { busca?: string; musculo?: string; categoria?: string; equipamentos?: string[] | null; soTraduzidos?: boolean }

/** Filtra e ordena: traduzidos primeiro, depois por nome. A busca vale para o nome em português e em inglês. */
export function filterCatalog(cat: Exercise[], f: CatalogFilter): Exercise[] {
  const q = f.busca ? norm(f.busca.trim()) : '';
  return cat
    .filter((x) =>
      (!q || norm(x.nome).includes(q) || norm(x.nomeEn).includes(q)) &&
      (!f.musculo || x.musculos.includes(f.musculo)) &&
      (!f.categoria || x.categoria === f.categoria) &&
      (!f.equipamentos || isAvailable(x, f.equipamentos)) &&
      (!f.soTraduzidos || x.traduzido)
    )
    .sort((a, b) => Number(b.traduzido) - Number(a.traduzido) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Alternativas para trocar um exercício: mesmo músculo principal, equipamento disponível. */
export function alternatives(cat: Exercise[], ex: Exercise, have: string[]): Exercise[] {
  return filterCatalog(cat, { musculo: ex.musculos[0], equipamentos: have })
    .filter((x) => x.id !== ex.id && (x.categoria === 'strength' || x.categoria === 'powerlifting'));
}
