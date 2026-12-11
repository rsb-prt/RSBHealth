/// <reference lib="webworker" />
import { Unzip, UnzipInflate } from 'fflate';
import { HealthAggregator, fixZipName, matchRoutes, parseGpx, routeFileDate, routeKey, type DailyHealth, type HealthBP, type HealthWorkout, type WorkoutRoute } from './core/healthParse';

/**
 * Lê o export do Apple Health (ZIP ou export.xml) em pedaços, sem carregar o arquivo inteiro
 * na memória, e devolve os dias agregados, os treinos e as rotas GPS (já simplificadas).
 */
/** bpAll: pressão ainda nunca importada neste perfil, então lê todo o histórico dela. */
export type WorkerIn = { file: File; since: string | null; bpAll?: boolean };
export type ImportResult = { days: DailyHealth[]; workouts: HealthWorkout[]; routes: (WorkoutRoute & { workoutId: string })[]; pressures: HealthBP[]; records: number };
export type WorkerOut =
  | { type: 'progress'; read: number; total: number; records: number }
  | ({ type: 'done' } & ImportResult)
  | { type: 'error'; message: string };

const post = (m: WorkerOut) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (ev: MessageEvent<WorkerIn>) => {
  const { file, since, bpAll } = ev.data;
  const agg = new HealthAggregator({ since, bpSince: bpAll ? null : since });
  const decoder = new TextDecoder();
  const routes = new Map<string, WorkoutRoute>();
  const isZip = /\.zip$/i.test(file.name) || file.type.includes('zip');
  let found = !isZip;
  let read = 0;
  let lastPost = 0;
  let failure: Error | null = null;
  try {
    const reader = file.stream().getReader();
    let unzip: Unzip | null = null;
    if (isZip) {
      unzip = new Unzip();
      unzip.register(UnzipInflate);
      unzip.onfile = (f) => {
        if (/(^|\/)export\.xml$/.test(f.name)) {
          found = true;
          f.ondata = (err, data, final) => {
            if (err) { failure = err; return; }
            agg.feed(decoder.decode(data, { stream: !final }));
          };
          f.start();
        } else if (/workout-routes\/[^/]+\.gpx$/i.test(f.name)) {
          const name = fixZipName(f.name);
          const d = routeFileDate(name);
          if (since && d && d < since) return; // não descompacta rotas antigas
          const dec = new TextDecoder();
          const parts: string[] = [];
          f.ondata = (err, data, final) => {
            if (err) return; // rota com defeito: segue sem ela
            parts.push(dec.decode(data, { stream: !final }));
            if (final) {
              const r = parseGpx(parts.join(''), routeKey(name));
              if (r) routes.set(r.file, r);
            }
          };
          f.start();
        }
      };
    }
    for (;;) {
      const { value, done } = await reader.read();
      if (done) { unzip?.push(new Uint8Array(0), true); break; }
      read += value.length;
      if (unzip) unzip.push(value);
      if (failure) throw failure;
      else if (!unzip) agg.feed(decoder.decode(value, { stream: true }));
      if (read - lastPost > 4_000_000) {
        lastPost = read;
        post({ type: 'progress', read, total: file.size, records: agg.records });
      }
    }
    if (failure) throw failure;
    if (!isZip) agg.feed(decoder.decode());
    if (!found) throw new Error('Não achei o export.xml dentro do ZIP.');
    const days = agg.finish();
    const out: ImportResult['routes'] = [];
    const match = matchRoutes(agg.workouts, [...routes.values()]);
    for (const w of agg.workouts) {
      const r = match.get(w.id);
      if (r) { w.hasRoute = true; out.push({ ...r, workoutId: w.id }); }
    }
    post({ type: 'done', days, workouts: agg.workouts, routes: out, pressures: agg.pressures(), records: agg.records });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
