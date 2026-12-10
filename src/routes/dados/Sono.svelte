<script lang="ts">
  import type { SeriesDay } from '../../lib/repo';
  import Chart from '../../lib/ui/Chart.svelte';
  import StackedBars from '../../lib/ui/StackedBars.svelte';
  import { fmtDuration } from '../../lib/core/workoutLabels';
  import { fmt } from '../../lib/session.svelte';

  let { serie }: { serie: SeriesDay[] } = $props();

  const h = (v: number | null | undefined) => (v == null ? null : Math.round((v / 60) * 100) / 100);
  const STAGES = [
    { key: 'deepMin', label: 'Profundo', color: 'var(--st-deep)' },
    { key: 'coreMin', label: 'Leve (essencial)', color: 'var(--st-core)' },
    { key: 'remMin', label: 'REM (sonhando)', color: 'var(--st-rem)' },
    { key: 'awakeMin', label: 'Acordado', color: 'var(--st-awake)' }
  ] as const;
  const noites = $derived(serie.filter((d) => d.sleepMin != null || d.inBedMin != null));
  const avg = (f: (d: SeriesDay) => number | null | undefined) => {
    const v = noites.map(f).filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  /** Média por noite com estágio registrado (noites antigas, sem estágios, não puxam a média para baixo). */
  const avgStage = (k: (typeof STAGES)[number]['key']) => {
    const v = noites.filter((d) => d.deepMin != null || d.coreMin != null || d.remMin != null).map((d) => d[k] ?? 0);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const linhas: { label: string; v: number | null; color?: string }[] = $derived([
    { label: 'Tempo deitado', v: avg((d) => d.inBedMin) },
    { label: 'Tempo dormindo', v: avg((d) => d.sleepMin) },
    ...STAGES.map((s) => ({ label: s.label, v: avgStage(s.key), color: s.color })),
    { label: 'Tempo para dormir', v: avg((d) => d.latencyMin) }
  ]);
  const eficiencia = $derived.by(() => {
    const v = noites.filter((d) => d.sleepMin && d.inBedMin).map((d) => d.sleepMin! / d.inBedMin!);
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length) * 100 : null;
  });
  const pts = (f: (d: SeriesDay) => number | null | undefined) => serie.map((d) => ({ x: d.date, y: f(d) ?? null }));
  const has = (f: (d: SeriesDay) => number | null | undefined) => serie.some((d) => f(d) != null);
</script>

<div class="card">
  <h2>Médias do período</h2>
  <p class="small muted" style="margin-top:0">{noites.length} noites com dados. A noite conta para o dia em que você acorda.</p>
  <div class="kv">
    {#each linhas as l}
      <div><div class="k">{#if l.color}<span class="swatch" style="background:{l.color}"></span>{/if}{l.label}</div><div class="v">{fmtDuration(l.v)}</div></div>
    {/each}
    <div><div class="k">Eficiência (dormindo ÷ deitado)</div><div class="v">{eficiencia == null ? '—' : fmt(eficiencia) + '%'}</div></div>
  </div>
</div>

<div class="card">
  <h2>Estágios por noite (horas)</h2>
  <StackedBars parts={STAGES.map((s) => ({ label: s.label, color: s.color }))} days={serie.map((d) => ({ x: d.date, v: STAGES.map((s) => h(d[s.key])) }))} />
  <p class="small muted">Toque numa barra para ver os valores. "Tempo sonhando" é o sono REM, a fase em que ocorre a maior parte dos sonhos.</p>
</div>

<div class="card"><h2>Tempo deitado × dormindo (h)</h2>
  <Chart unit="h" decimals={1} series={[
    { label: 'Deitado', points: pts((d) => h(d.inBedMin)), dots: true, avg: true, color: 'var(--muted)' },
    { label: 'Dormindo', points: pts((d) => h(d.sleepMin)), dots: true, avg: true }
  ]} />
</div>

<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px">
  {#each STAGES as s}
    <div class="card" style="margin-bottom:0"><h3 style="margin-top:0"><span class="swatch" style="background:{s.color}"></span>{s.label} (h)</h3>
      <Chart height={150} unit="h" decimals={1} series={[{ label: s.label, points: pts((d) => h(d[s.key])), dots: true, avg: true, color: s.color }]} />
    </div>
  {/each}
</div>
<div style="height:12px"></div>

<div class="card"><h2>Tempo para dormir (min)</h2>
  <Chart unit="min" decimals={0} series={[{ label: 'Tempo para dormir', points: pts((d) => d.latencyMin), dots: true, avg: true }]} />
  <p class="small muted">Do início do registro "na cama" (ou do primeiro trecho acordado) até o primeiro trecho de sono. Fica mais preciso com o Foco Sono ou o horário de sono ativado no iPhone.</p>
</div>
{#if has((d) => d.respRate)}
  <div class="card"><h2>Frequência respiratória (rpm)</h2><Chart unit="rpm" series={[{ label: 'Respiração', points: pts((d) => d.respRate), dots: true, avg: true }]} /></div>
{/if}
{#if has((d) => d.breathDist)}
  <div class="card"><h2>Distúrbios respiratórios (por hora)</h2><Chart unit="" series={[{ label: 'Distúrbios', points: pts((d) => d.breathDist), dots: true, avg: true }]} /></div>
{/if}
{#if has((d) => d.apneaEvents)}
  <div class="card"><h2>Notificações de apneia</h2><Chart decimals={0} unit="" series={[{ label: 'Apneia', points: pts((d) => d.apneaEvents), dots: true }]} /></div>
{/if}
{#if has((d) => d.wristTempC)}
  <div class="card"><h2>Temperatura do pulso (°C)</h2><Chart decimals={2} unit="°C" series={[{ label: 'Pulso', points: pts((d) => d.wristTempC), dots: true, avg: true }]} /></div>
{/if}
