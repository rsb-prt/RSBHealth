import { buildCatalog, type Exercise, type PtText, type RawExercise } from './core/exercises';

/** O catálogo (~750 kB) só é carregado quando uma tela de treino precisa dele. */
let cache: Promise<{ lista: Exercise[]; porId: Map<string, Exercise> }> | null = null;

export function loadCatalog() {
  cache ??= Promise.all([import('../data/exercises.json'), import('../data/exercisesPt.json')]).then(([raw, pt]) => {
    const lista = buildCatalog(raw.default as RawExercise[], pt.default as Record<string, PtText>);
    return { lista, porId: new Map(lista.map((x) => [x.id, x])) };
  });
  return cache;
}

/** Baixa as fotos dos exercícios para o cache do service worker, para usar sem internet. */
export async function prefetchPhotos(exs: Exercise[], onProgress?: (feitas: number, total: number) => void): Promise<number> {
  const urls = [...new Set(exs.flatMap((x) => x.fotos))];
  let ok = 0, feitas = 0;
  await Promise.all(
    urls.map(async (u) => {
      try { if ((await fetch(u)).ok) ok++; } catch { /* sem rede: fica para depois */ }
      onProgress?.(++feitas, urls.length);
    })
  );
  return ok;
}
