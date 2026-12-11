// Gera src/data/exercises.json a partir do free-exercise-db (domínio público, Unlicense).
// Uso: node scripts/build-exercises.mjs
// A versão fica fixa num commit para as fotos (servidas pelo GitHub) não mudarem de endereço.
import { writeFileSync } from 'node:fs';

export const FEDB_COMMIT = '1932bd844ae839ec2d9bcdc95be43f49636ee0d4';
const url = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${FEDB_COMMIT}/dist/exercises.json`;

const res = await fetch(url);
if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
const all = await res.json();

const out = all.map((x) => {
  const r = {
    id: x.id,
    n: x.name,
    e: x.equipment ?? null,
    c: x.category,
    l: x.level,
    m: x.mechanic ?? null,
    f: x.force ?? null,
    p: x.primaryMuscles,
    s: x.secondaryMuscles,
    i: x.instructions
  };
  // Quase todos têm as fotos em <id>/0.jpg e <id>/1.jpg; só guarda quando é diferente.
  const padrao = [`${x.id}/0.jpg`, `${x.id}/1.jpg`];
  if (JSON.stringify(x.images) !== JSON.stringify(padrao)) r.img = x.images;
  return r;
});
out.sort((a, b) => a.n.localeCompare(b.n));
writeFileSync(new URL('../src/data/exercises.json', import.meta.url), JSON.stringify(out));
console.log(`${out.length} exercícios gravados.`);
