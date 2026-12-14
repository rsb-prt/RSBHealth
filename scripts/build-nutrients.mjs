// Gera src/data/taco.json: a TACO completa (composição + ácidos graxos) com os nutrientes que ela
// não publica (vitaminas D, E, K, B5, folato, B12, colina, selênio etc.) completados pela USDA SR28.
// Uso: node scripts/build-nutrients.mjs   (baixa ~45 MB do GitHub; rodar só quando mudar algo)
//
// Fontes, fixas em commits:
// - TACO 4ª ed. (NEPA/UNICAMP, 2011), processada por taco-br-mcp (MIT): "É permitida a reprodução total
//   ou parcial do material, desde que seja citada a fonte."
// - USDA National Nutrient Database for Standard Reference, Release 28 (2015/2016), domínio público,
//   cópia dos arquivos ASCII oficiais em github.com/maxsu/USDA-SR28.
// - scripts/taco-usda.json: equivalência TACO -> USDA, curada à mão para este app.
//
// Regras:
// - Valor da TACO sempre vence. Célula vazia vira null (sem dado). "Tr" (traço, abaixo do que o método
//   quantifica) vira 0, exceto em vitaminas e minerais com equivalente na USDA: aí vale o valor da USDA,
//   porque a TACO marca traço em muitos casos com teor relevante (ex.: B6 em 318 dos 597 alimentos).
// - Só o que a TACO não tem vem da USDA, multiplicado pela razão de matéria seca
//   (100 - umidade TACO) / (100 - água USDA), entre 0,25 e 4, para compensar cru x cozido, seco x fresco.
//   Bebidas e alimentos com mais de 90% de água usam razão 1.
// - Biotina, iodo, cromo e molibdênio não existem em nenhuma das duas: ficam sem dado (só o rótulo traz).
import { readFileSync, writeFileSync } from 'node:fs';

const TACO_COMMIT = '46c7295bc1a4558d8bf6233ead8e511b4eecd4c2';
const SR28_COMMIT = 'e9cf1bca802131e6a16f0e3cd35b6361b9026b69';
const taco = (f) => `https://raw.githubusercontent.com/ianhudsonai/taco-br-mcp/${TACO_COMMIT}/data/${f}`;
const sr = (f) => `https://raw.githubusercontent.com/maxsu/USDA-SR28/${SR28_COMMIT}/${f}`;

async function get(url, as = 'json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return as === 'json' ? res.json() : Buffer.from(await res.arrayBuffer()).toString('latin1');
}

const foods = await get(taco('foods.json'));
const profiles = await get(taco('profiles.json'));
const fa = profiles.tables.fatty_acids;
const faCols = fa.columns.map((c) => c.key);
const faById = new Map(fa.foods.map((f) => [f.id, Object.fromEntries(f.v.map((v, i) => [faCols[i], v]))]));

// USDA SR28: arquivos com ~ em volta do texto e ^ separando campos.
const rows = (txt) => txt.split(/\r?\n/).filter(Boolean).map((l) => l.split('^').map((c) => c.replace(/^~|~$/g, '')));
const mapa = JSON.parse(readFileSync(new URL('./taco-usda.json', import.meta.url), 'utf8')).map;
const precisa = new Set(Object.values(mapa).map((v) => v[0]));
const usda = new Map();
for (const r of rows(await get(sr('NUT_DATA.txt'), 'text'))) {
  if (!precisa.has(r[0])) continue;
  if (!usda.has(r[0])) usda.set(r[0], {});
  usda.get(r[0])[r[1]] = Number(r[2]);
}

const num = (v) => (v == null ? null : typeof v === 'object' ? (v.trace ? 0 : null) : v);
const MICRO = new Set(['vitA', 'vitc', 'b1', 'b2', 'b3', 'b6', 'ca', 'p', 'mg', 'na', 'k', 'fe', 'zn', 'cu', 'mn']);
const isTrace = (v) => v != null && typeof v === 'object' && v.trace;
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
const soma = (...vs) => (vs.every((v) => v == null) ? null : vs.reduce((a, v) => a + (v ?? 0), 0));

/** Chave do app -> como ler da USDA (código SR28, ou função). */
const USDA = {
  kcal: '208', prot: '203', gord: '204', carb: '205', fibra: '291',
  satur: '606', mono: '645', poli: '646', trans: '605',
  n6: (u) => u['675'] ?? u['618'], ala: (u) => u['851'] ?? u['619'],
  epaDha: (u) => soma(u['629'], u['631'], u['621']),
  colest: '601', vitA: '320', vitc: '401', vitD: (u) => u['328'] ?? (u['324'] != null ? u['324'] / 40 : null),
  vitE: '323', vitK: '430', b1: '404', b2: '405', b3: '406', b5: '410', b6: '415',
  folato: (u) => u['435'] ?? u['417'], b12: '418', colina: '421',
  ca: '301', p: '305', mg: '304', na: '307', k: '306', fe: '303', zn: '309', cu: '312', mn: '315', se: '317',
  fl: (u) => (u['313'] != null ? u['313'] / 1000 : null)
};

let completados = 0;
const out = foods.foods.map((f) => {
  const t = f.nutrients;
  const g = faById.get(f.id) ?? {};
  const fv = (k) => num(g[k]);
  const ala = fv('c18_3_n3_g');
  const epaDha = soma(fv('epa_c20_5_g'), fv('dpa_c22_5_g'), fv('dha_c22_6_g'));
  const n = {
    kcal: num(t.energy_kcal), prot: num(t.protein_g), carb: num(t.carbohydrate_g), fibra: num(t.dietary_fiber_g), gord: num(t.lipids_g),
    satur: fv('saturated_g'), mono: fv('monounsaturated_g'), poli: fv('polyunsaturated_g'),
    trans: soma(fv('trans_c18_1_g'), fv('trans_c18_2_g')),
    n6: fv('c18_2_n6_g'), ala, epaDha, colest: num(t.cholesterol_mg),
    vitA: num(t.rae_mcg), vitc: num(t.vitamin_c_mg), b1: num(t.thiamine_mg), b2: num(t.riboflavin_mg), b3: num(t.niacin_mg), b6: num(t.pyridoxine_mg),
    ca: num(t.calcium_mg), p: num(t.phosphorus_mg), mg: num(t.magnesium_mg), na: num(t.sodium_mg), k: num(t.potassium_mg),
    fe: num(t.iron_mg), zn: num(t.zinc_mg), cu: num(t.copper_mg), mn: num(t.manganese_mg)
  };
  const item = { taco: f.id, nome: f.name.trim(), grupo: f.category, n };
  const m = mapa[f.id];
  // Traço em vitamina ou mineral: tenta a USDA antes de assumir zero.
  const TACO_KEY = { vitA: 'rae_mcg', vitc: 'vitamin_c_mg', b1: 'thiamine_mg', b2: 'riboflavin_mg', b3: 'niacin_mg', b6: 'pyridoxine_mg', ca: 'calcium_mg', p: 'phosphorus_mg', mg: 'magnesium_mg', na: 'sodium_mg', k: 'potassium_mg', fe: 'iron_mg', zn: 'zinc_mg', cu: 'copper_mg', mn: 'manganese_mg' };
  const traco = m ? [...MICRO].filter((k) => isTrace(t[TACO_KEY[k]])) : [];
  for (const k of traco) n[k] = null;
  if (m) {
    const u = usda.get(m[0]);
    const agua = u['255'];
    const umid = num(t.moisture_pct);
    let fator = 1;
    if (agua != null && umid != null && agua <= 90 && umid <= 90) fator = Math.min(4, Math.max(0.25, (100 - umid) / (100 - agua)));
    const chaves = [];
    for (const [k, how] of Object.entries(USDA)) {
      if (n[k] != null) continue;
      const v = typeof how === 'function' ? how(u) : u[how];
      if (v == null || Number.isNaN(v)) continue;
      n[k] = v * fator;
      chaves.push(k);
    }
    for (const k of traco) if (n[k] == null) n[k] = 0;
    if (chaves.length) { item.usda = m[0]; item.usdaNome = m[2]; item.usdaChaves = chaves; completados++; }
  }
  n.n3 = soma(n.ala, n.epaDha);
  for (const k of Object.keys(n)) n[k] = r3(n[k]);
  for (const k of Object.keys(n)) if (n[k] == null) delete n[k];
  return item;
});

writeFileSync(new URL('../src/data/taco.json', import.meta.url), JSON.stringify(out));
console.log(`${out.length} alimentos; ${completados} completados pela USDA SR28.`);
