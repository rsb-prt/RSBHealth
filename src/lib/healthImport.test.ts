import { describe, expect, it, vi } from 'vitest';
// Módulos do Node (o projeto não instala @types/node; os testes rodam no Node).
// @ts-ignore
import { execFileSync } from 'node:child_process';
// @ts-ignore
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
// @ts-ignore
import { tmpdir } from 'node:os';
// @ts-ignore
import { join } from 'node:path';
import { Zip, ZipDeflate, zipSync, strToU8 } from 'fflate';
import { readZipDirectory } from './core/zipDir';
import { matchRoutes, parseHealthDate } from './core/healthParse';
import type { WorkerIn, WorkerOut } from './healthImport.worker';

const workout = (type: string, s: string, e: string, files: string[]) => `
 <Workout workoutActivityType="HKWorkoutActivityType${type}" duration="30" durationUnit="min" sourceName="Apple Watch" startDate="${s}" endDate="${e}">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  ${files.map((f) => `<WorkoutRoute sourceName="Apple Watch" startDate="${s}" endDate="${e}"><MetadataEntry key="HKMetadataKeySyncVersion" value="2"/><FileReference path="/workout-routes/${f}"/></WorkoutRoute>`).join('\n')}
 </Workout>`;
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="pt_BR">
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="arboleaf" unit="kg" startDate="2026-12-10 07:00:00 -0300" endDate="2026-12-10 07:00:00 -0300" value="90"/>
${workout('Walking', '2026-12-10 18:00:00 -0300', '2026-12-10 18:30:00 -0300', ['route_2026-12-10_6.00 PM.gpx', 'route_2026-12-10_6.15 PM.gpx'])}
${workout('Running', '2026-12-11 07:00:00 -0300', '2026-12-11 07:30:00 -0300', ['route_2026-12-11_7.00 AM.gpx'])}
${workout('Walking', '2026-12-12 07:00:00 -0300', '2026-12-12 07:30:00 -0300', [])}
</HealthData>`;

/** GPX com n pontos a cada 10 s, andando ~10 m para o norte. */
function gpx(startIso: string, n: number, lat0 = -23.55) {
  const t0 = Date.parse(startIso);
  let s = '<?xml version="1.0"?><gpx><trk><trkseg>';
  for (let i = 0; i < n; i++) s += `<trkpt lon="-46.63" lat="${(lat0 + i * 0.00009).toFixed(6)}"><ele>760</ele><time>${new Date(t0 + i * 10000).toISOString()}</time></trkpt>`;
  return s + '</trkseg></trk></gpx>';
}
const FILES: Record<string, string> = {
  'apple_health_export/export.xml': XML,
  'apple_health_export/export_cda.xml': '<cda/>',
  'apple_health_export/workout-routes/route_2026-12-10_6.00 PM.gpx': gpx('2026-12-10T21:00:00Z', 60),
  'apple_health_export/workout-routes/route_2026-12-10_6.15 PM.gpx': gpx('2026-12-10T21:15:00Z', 60, -23.54),
  'apple_health_export/workout-routes/route_2026-12-11_7.00 AM.gpx': gpx('2026-12-11T10:00:00Z', 120),
  // Sem FileReference no XML: liga pelo horário.
  'apple_health_export/workout-routes/route_2026-12-12_7.00 AM.gpx': gpx('2026-12-12T10:00:30Z', 90)
};

function zipComDescritores(): Uint8Array {
  // Gravação em fluxo (com "data descriptors"), como fazem alguns geradores de ZIP.
  const parts: Uint8Array[] = [];
  const z = new Zip((err, chunk) => { if (err) throw err; parts.push(chunk); });
  for (const [name, text] of Object.entries(FILES)) {
    const f = new ZipDeflate(name, { level: 6 });
    z.add(f);
    f.push(strToU8(text), true);
  }
  z.end();
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function zipCli(extra: string[]): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), 'hz-'));
  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  execFileSync('zip', ['-q', '-r', ...extra, 'out.zip', 'apple_health_export'], { cwd: dir });
  return new Uint8Array(readFileSync(join(dir, 'out.zip')));
}

const hasZipCli = (() => { try { execFileSync('zip', ['-v']); return true; } catch { return false; } })();

async function importar(bytes: Uint8Array, opts: Omit<WorkerIn, 'file'> = { since: null }) {
  const msgs: WorkerOut[] = [];
  const self = { postMessage: (m: WorkerOut) => msgs.push(m), onmessage: null as any };
  vi.stubGlobal('self', self);
  vi.resetModules();
  await import('./healthImport.worker');
  await self.onmessage({ data: { ...opts, file: new File([bytes as BlobPart], 'export.zip', { type: 'application/zip' }) } });
  vi.unstubAllGlobals();
  const done = msgs.find((m) => m.type === 'done' || m.type === 'error')!;
  if (done.type === 'error') throw new Error(done.message);
  return done as Extract<WorkerOut, { type: 'done' }>;
}

describe('importação do ZIP do Health com rotas', () => {
  const casos: [string, () => Uint8Array][] = [
    ['ZIP comum', () => zipSync(Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, strToU8(v)])))],
    ['ZIP gravado em fluxo (descritores)', zipComDescritores],
    ...(hasZipCli ? ([['ZIP do utilitário zip', () => zipCli([])], ['ZIP64', () => zipCli(['-fz'])]] as [string, () => Uint8Array][]) : [])
  ];
  for (const [nome, make] of casos) {
    it(`liga todos os treinos às rotas (${nome})`, async () => {
      const bytes = make();
      const dir = await readZipDirectory(new Blob([bytes as BlobPart]));
      expect(dir.map((e) => e.name).filter((n) => n.endsWith('.gpx'))).toHaveLength(4);
      const r = await importar(bytes);
      expect(r.workouts).toHaveLength(3);
      expect(r.workouts.every((w) => w.hasRoute)).toBe(true);
      const walk = r.routes.find((x) => x.workoutId.startsWith('Walking-' + parseHealthDate('2026-12-10 18:00:00 -0300')))!;
      // Dois trechos citados no XML viram uma rota só.
      expect(walk.distKm).toBeGreaterThan(1.1);
      expect(walk.pts.length / 4).toBe(4);
      expect(walk.file).toContain('+');
      expect(r.diag).toMatchObject({ gpxNoZip: 4, gpxLidos: 4, gpxFalhos: 0, semArquivo: 0 });
    });
  }

  it('recupera a rota de treino antigo que ficou sem ela', async () => {
    const bytes = zipSync(Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, strToU8(v)])));
    const startMs = parseHealthDate('2026-12-11 07:00:00 -0300');
    const r = await importar(bytes, {
      since: '2026-12-12',
      pendentes: [{ id: 'Running-' + startMs, date: '2026-12-11', startMs, endMs: startMs + 30 * 60000, routeFile: '/workout-routes/route_2026-12-11_7.00 AM.gpx' }]
    });
    expect(r.workouts.map((w) => w.date)).toEqual(['2026-12-12']);
    expect(r.routes.map((x) => x.workoutId).sort()).toEqual(['Running-' + startMs, r.workouts[0].id].sort());
    expect(r.diag.recuperadas).toBe(1);
    // Rotas antigas sem treino pendente não são descompactadas.
    expect(r.diag.gpxLidos).toBe(2);
  });

  it('conta treinos que citam rota ausente do ZIP', async () => {
    const files = { ...FILES };
    delete files['apple_health_export/workout-routes/route_2026-12-11_7.00 AM.gpx'];
    const r = await importar(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
    expect(r.diag.semArquivo).toBe(1);
  });
});

describe('ligação de rotas a treinos duplicados', () => {
  const r = (file: string, s: number, e: number) => ({ file, pts: [], distKm: 1, gainM: 0, durationS: 0, splits: [], startMs: s, endMs: e });
  it('o mesmo percurso serve a dois treinos ao ar livre no mesmo horário, mas não a um em ambiente fechado', () => {
    const t = Date.parse('2026-12-10T21:00:00Z');
    const ws = [
      { id: 'watch', startMs: t, endMs: t + 1800e3 },
      { id: 'outroApp', startMs: t + 20e3, endMs: t + 1790e3 },
      { id: 'esteira', startMs: t, endMs: t + 1800e3, indoor: true }
    ];
    const m = matchRoutes(ws, [r('a.gpx', t + 5e3, t + 1795e3)]);
    expect(m.get('watch')?.file).toBe('a.gpx');
    expect(m.get('outroApp')?.file).toBe('a.gpx');
    expect(m.has('esteira')).toBe(false);
  });
});
