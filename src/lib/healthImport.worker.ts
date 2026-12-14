/// <reference lib="webworker" />
import { Inflate, Unzip, UnzipInflate, inflateSync } from 'fflate';
import { HealthAggregator, fixZipName, matchRoutes, parseGpx, routeFileDate, routeKey, routeMatchKey, type DailyHealth, type HealthBP, type HealthWorkout, type RouteTarget, type WorkoutRoute } from './core/healthParse';
import { entryData, readZipDirectory, type ZipEntry } from './core/zipDir';

/**
 * Lê o export do Apple Health (ZIP ou export.xml) em pedaços, sem carregar o arquivo inteiro
 * na memória, e devolve os dias agregados, os treinos e as rotas GPS (já simplificadas).
 */
/**
 * bpAll: pressão ainda nunca importada neste perfil, então lê todo o histórico dela.
 * pendentes: treinos já gravados, anteriores a `since`, que ainda não têm rota. As rotas deles
 * também são procuradas no ZIP (ex.: treino importado antes de uma correção na leitura das rotas).
 */
export type WorkerIn = { file: File; since: string | null; bpAll?: boolean; pendentes?: (RouteTarget & { date: string })[] };
/** Números para explicar rotas que faltam. */
export type RouteDiag = { gpxNoZip: number; gpxLidos: number; gpxFalhos: number; semArquivo: number; recuperadas: number };
export type ImportResult = { days: DailyHealth[]; workouts: HealthWorkout[]; routes: (WorkoutRoute & { workoutId: string })[]; pressures: HealthBP[]; records: number; diag: RouteDiag };
export type WorkerOut =
  | { type: 'progress'; read: number; total: number; records: number }
  | ({ type: 'done' } & ImportResult)
  | { type: 'error'; message: string };

const post = (m: WorkerOut) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const isXml = (name: string) => /(^|\/)export\.xml$/.test(name);
const isGpx = (name: string) => /workout-routes\/[^/]+\.gpx$/i.test(name);

self.onmessage = async (ev: MessageEvent<WorkerIn>) => {
  const { file, since, bpAll, pendentes = [] } = ev.data;
  const agg = new HealthAggregator({ since, bpSince: bpAll ? null : since });
  const routes = new Map<string, WorkoutRoute>();
  const diag: RouteDiag = { gpxNoZip: 0, gpxLidos: 0, gpxFalhos: 0, semArquivo: 0, recuperadas: 0 };
  const isZip = /\.zip$/i.test(file.name) || file.type.includes('zip');
  let lastPost = 0;
  const progress = (read: number) => {
    if (read - lastPost > 4_000_000) {
      lastPost = read;
      post({ type: 'progress', read, total: file.size, records: agg.records });
    }
  };
  // Rotas antigas só são lidas se algum treino sem rota for daquele dia ou citar aquele arquivo.
  const pendDias = new Set(pendentes.map((p) => p.date));
  const pendArqs = new Set(pendentes.flatMap((p) => p.routeFiles ?? (p.routeFile ? [p.routeFile] : [])).map(routeMatchKey));
  const quer = (name: string) => {
    const d = routeFileDate(name);
    return !since || !d || d >= since || pendDias.has(d) || pendArqs.has(routeMatchKey(name));
  };
  const addGpx = (name: string, text: string) => {
    diag.gpxLidos++;
    const r = parseGpx(text, routeKey(name));
    if (r) routes.set(routeMatchKey(r.file), r);
    else diag.gpxFalhos++;
  };

  try {
    let entries: ZipEntry[] | null = null;
    if (isZip) {
      try {
        entries = await readZipDirectory(file);
      } catch {
        entries = null; // índice ilegível: tenta a leitura em fluxo
      }
    }
    if (entries) await readByDirectory(file, entries, agg, quer, addGpx, diag, progress);
    else if (isZip) await readStreaming(file, agg, quer, addGpx, diag, progress);
    else await readXml(file.stream(), agg, progress);

    const days = agg.finish();
    const out: ImportResult['routes'] = [];
    const ids = new Set(agg.workouts.map((w) => w.id));
    const alvos: RouteTarget[] = [...agg.workouts, ...pendentes.filter((p) => !ids.has(p.id))];
    const match = matchRoutes(alvos, [...routes.values()]);
    for (const w of agg.workouts) {
      const r = match.get(w.id);
      if (r) { w.hasRoute = true; out.push({ ...r, workoutId: w.id }); }
      else if (w.routeFile) diag.semArquivo++;
    }
    for (const p of pendentes) {
      const r = ids.has(p.id) ? undefined : match.get(p.id);
      if (r) { diag.recuperadas++; out.push({ ...r, workoutId: p.id }); }
    }
    post({ type: 'done', days, workouts: agg.workouts, routes: out, pressures: agg.pressures(), records: agg.records, diag });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};

async function readXml(stream: ReadableStream<Uint8Array>, agg: HealthAggregator, progress: (n: number) => void, inflate = false) {
  const decoder = new TextDecoder();
  const reader = stream.getReader();
  let failure: Error | null = null;
  const inf = inflate ? new Inflate((data, final) => agg.feed(decoder.decode(data, { stream: !final }))) : null;
  let read = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    read += value.length;
    try {
      if (inf) inf.push(value);
      else agg.feed(decoder.decode(value, { stream: true }));
    } catch (e) {
      failure = e as Error;
      break;
    }
    progress(read);
  }
  if (failure) throw failure;
  if (inf) inf.push(new Uint8Array(0), true);
  else agg.feed(decoder.decode());
}

/** ZIP lido pelo índice: cada arquivo é localizado pela posição exata, sem procurar assinaturas. */
async function readByDirectory(
  file: File, entries: ZipEntry[], agg: HealthAggregator,
  quer: (name: string) => boolean, addGpx: (name: string, text: string) => void, diag: RouteDiag, progress: (n: number) => void
) {
  const xml = entries.find((e) => isXml(e.name));
  if (!xml) throw new Error('Não achei o export.xml dentro do ZIP.');
  if (xml.method !== 0 && xml.method !== 8) throw new Error('Compressão do ZIP não suportada.');
  await readXml((await entryData(file, xml)).stream(), agg, progress, xml.method === 8);
  const dec = new TextDecoder();
  for (const e of entries) {
    const name = fixZipName(e.name);
    if (!isGpx(name)) continue;
    diag.gpxNoZip++;
    if (!quer(name)) continue;
    try {
      const raw = new Uint8Array(await (await entryData(file, e)).arrayBuffer());
      addGpx(name, dec.decode(e.method === 8 ? inflateSync(raw) : raw));
    } catch {
      diag.gpxLidos++; diag.gpxFalhos++; // rota com defeito: segue sem ela
    }
  }
}

/** Leitura em fluxo (reserva, para ZIP sem índice legível). */
async function readStreaming(
  file: File, agg: HealthAggregator,
  quer: (name: string) => boolean, addGpx: (name: string, text: string) => void, diag: RouteDiag, progress: (n: number) => void
) {
  const decoder = new TextDecoder();
  let found = false;
  let failure: Error | null = null;
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.onfile = (f) => {
    if (isXml(f.name)) {
      found = true;
      f.ondata = (err, data, final) => {
        if (err) { failure = err; return; }
        agg.feed(decoder.decode(data, { stream: !final }));
      };
      f.start();
    } else if (isGpx(f.name)) {
      const name = fixZipName(f.name);
      diag.gpxNoZip++;
      if (!quer(name)) return; // não descompacta rotas antigas
      const dec = new TextDecoder();
      const parts: string[] = [];
      f.ondata = (err, data, final) => {
        if (err) { diag.gpxLidos++; diag.gpxFalhos++; return; }
        parts.push(dec.decode(data, { stream: !final }));
        if (final) addGpx(name, parts.join(''));
      };
      f.start();
    }
  };
  const reader = file.stream().getReader();
  let read = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) { unzip.push(new Uint8Array(0), true); break; }
    read += value.length;
    unzip.push(value);
    if (failure) throw failure;
    progress(read);
  }
  if (failure) throw failure;
  if (!found) throw new Error('Não achei o export.xml dentro do ZIP.');
}
