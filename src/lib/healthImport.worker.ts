/// <reference lib="webworker" />
import { Unzip, UnzipInflate } from 'fflate';
import { HealthAggregator } from './core/healthParse';

/**
 * Lê o export do Apple Health (ZIP ou export.xml) em pedaços, sem carregar o arquivo inteiro
 * na memória, e devolve os dias agregados.
 */
export type WorkerIn = { file: File; since: string | null };
export type WorkerOut =
  | { type: 'progress'; read: number; total: number; records: number }
  | { type: 'done'; days: import('./core/healthParse').DailyHealth[]; records: number }
  | { type: 'error'; message: string };

const post = (m: WorkerOut) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (ev: MessageEvent<WorkerIn>) => {
  const { file, since } = ev.data;
  const agg = new HealthAggregator({ since });
  const decoder = new TextDecoder();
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
        if (!/(^|\/)export\.xml$/.test(f.name)) return;
        found = true;
        f.ondata = (err, data, final) => {
          if (err) { failure = err; return; }
          agg.feed(decoder.decode(data, { stream: !final }));
        };
        f.start();
      };
    }
    for (;;) {
      const { value, done } = await reader.read();
      if (done) { unzip?.push(new Uint8Array(0), true); break; }
      read += value.length;
      if (unzip) unzip.push(value);
      if (failure) throw failure;
      else agg.feed(decoder.decode(value, { stream: true }));
      if (read - lastPost > 4_000_000) {
        lastPost = read;
        post({ type: 'progress', read, total: file.size, records: agg.records });
      }
    }
    if (failure) throw failure;
    if (!isZip) agg.feed(decoder.decode());
    if (!found) throw new Error('Não achei o export.xml dentro do ZIP.');
    post({ type: 'done', days: agg.finish(), records: agg.records });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
