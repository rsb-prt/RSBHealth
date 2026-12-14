<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../lib/session.svelte';
  import { dailySeries, deleteMeasurement, getMeta, setMeta, measurements, saveHealthImport, workoutsMissingRoute, saveMeasurement, targetsHistory, weeklyPlan, type SeriesDay } from '../lib/repo';
  import { addDays, formatBR, today } from '../lib/core/dates';
  import { trendWeights } from '../lib/core/energy';
  import type { Measurement, WeeklyTarget } from '../lib/db';
  import type { WorkerOut } from '../lib/healthImport.worker';
  import Chart from '../lib/ui/Chart.svelte';
  import MeasureHelp from '../lib/ui/MeasureHelp.svelte';
  import Corpo from './dados/Corpo.svelte';
  import Sono from './dados/Sono.svelte';
  import Pressao from './dados/Pressao.svelte';

  const profile = session.profile!;
  const hoje = today();
  let dias = $state(90);
  let secao = $state<'resumo' | 'corpo' | 'pressao' | 'sono'>('resumo');
  let serie = $state<SeriesDay[]>([]);
  let meds = $state<Measurement[]>([]);
  let metas = $state<WeeklyTarget[]>([]);
  let ultimaImp = $state<{ em: string; ultimoDia: string | null; dias: number } | null>(null);

  async function load() {
    serie = await dailySeries(profile.id, addDays(hoje, -(dias - 1)), hoje);
    meds = (await measurements(profile.id)).reverse();
    metas = (await targetsHistory(profile.id)).reverse();
    ultimaImp = (await getMeta(profile.id, 'ultimaImportacaoHealth')) ?? null;
  }
  onMount(load);

  const trend = $derived(trendWeights(serie));
  const pts = (k: keyof SeriesDay, f = (v: number) => v) => serie.map((d) => ({ x: d.date, y: d[k] == null ? null : f(d[k] as number) }));

  // Importação do Apple Health
  let progresso = $state<{ read: number; total: number; records: number } | null>(null);
  let impMsg = $state('');
  let impErro = $state('');
  let tudo = $state(false);

  async function importar(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    impMsg = ''; impErro = '';
    progresso = { read: 0, total: file.size, records: 0 };
    // Reimporta a última semana para pegar dias que estavam incompletos.
    const since = !tudo && ultimaImp?.ultimoDia ? addDays(ultimaImp.ultimoDia, -7) : null;
    const w = new Worker(new URL('../lib/healthImport.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = async (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === 'progress') progresso = m;
      else if (m.type === 'error') { impErro = m.message; progresso = null; w.terminate(); }
      else {
        await saveHealthImport(profile.id, m);
        await setMeta(profile.id, 'pressaoHealthImportadaEm', new Date().toISOString());
        // Dados novos: recalcula a meta da semana com o peso e o gasto atualizados.
        await weeklyPlan(profile, hoje, true);
        const d = m.diag;
        const rotaInfo = [
          d.recuperadas ? `${d.recuperadas} ${d.recuperadas === 1 ? 'rota recuperada' : 'rotas recuperadas'} para treinos de importações anteriores` : '',
          d.semArquivo ? `${d.semArquivo} ${d.semArquivo === 1 ? 'treino cita' : 'treinos citam'} uma rota que não veio no arquivo` : '',
          d.gpxFalhos ? `${d.gpxFalhos} ${d.gpxFalhos === 1 ? 'arquivo de rota ilegível' : 'arquivos de rota ilegíveis'}` : '',
          /\.xml$/i.test(file.name) ? 'rotas GPS só vêm no export.zip, não no export.xml' : ''
        ].filter(Boolean).join('; ');
        impMsg = `${m.days.length} dias, ${m.workouts.length} treinos, ${m.routes.length} rotas e ${m.pressures.length} medidas de pressão importados (${m.records.toLocaleString('pt-BR')} registros lidos)${since ? ', a partir de ' + formatBR(since) : ''}.${rotaInfo ? ' Rotas: ' + rotaInfo + '.' : ''} Você já pode apagar o arquivo de exportação.`;
        progresso = null; w.terminate(); input.value = '';
        await load();
      }
    };
    // Pressão: na primeira importação depois deste recurso, traz todo o histórico do Health.
    const bpAll = !(await getMeta<string>(profile.id, 'pressaoHealthImportadaEm'));
    // Treinos antigos ainda sem rota: procura as rotas deles também (ficam fora de `since`).
    const pendentes = since ? await workoutsMissingRoute(profile.id, since) : [];
    w.postMessage({ file, since, bpAll, pendentes });
  }

  // Medidas manuais
  let nova = $state<Partial<Measurement>>({ data: hoje });
  async function salvarMedida(e: Event) {
    e.preventDefault();
    const m = $state.snapshot(nova);
    const temValor = ['pesoKg', 'gorduraPct', 'peitoralCm', 'cinturaCm', 'abdomenCm', 'bracoCm', 'bracoEsqCm', 'coxaCm', 'coxaEsqCm'].some((k) => (m as any)[k] != null && (m as any)[k] !== '');
    if (!temValor) return;
    await saveMeasurement({ ...m, profileId: profile.id, data: m.data ?? hoje } as Measurement);
    if (m.pesoKg != null || m.gorduraPct != null) await weeklyPlan(profile, hoje, true);
    nova = { data: hoje };
    await load();
  }
  /** Direito / esquerdo numa célula só. */
  const par = (d?: number, e?: number) => (d == null && e == null ? '—' : `${fmt(d, 1)} / ${fmt(e, 1)}`);
</script>

<h1>Dados</h1>

<div class="card">
  <h2>Apple Health</h2>
  <p class="small muted" style="margin-top:0">
    No iPhone: Saúde › foto do perfil › Exportar Todos os Dados de Saúde. Escolha aqui o <strong>export.zip</strong> (ou o export.xml).
    Use o ZIP para trazer também as rotas GPS dos treinos. A leitura acontece só neste aparelho. Arquivos grandes demoram alguns minutos; no Mac é mais rápido.
  </p>
  {#if ultimaImp}<p class="small">Última importação: {formatBR(ultimaImp.em.slice(0, 10))}, dados até {ultimaImp.ultimoDia ? formatBR(ultimaImp.ultimoDia) : '—'}.</p>{/if}
  {#if progresso}
    <div class="progress"><div style="width:{(progresso.read / Math.max(1, progresso.total)) * 100}%"></div></div>
    <p class="small muted">Lendo… {fmt(progresso.read / 1e6)} de {fmt(progresso.total / 1e6)} MB · {progresso.records.toLocaleString('pt-BR')} registros úteis</p>
  {:else}
    <input type="file" accept=".zip,.xml,application/zip,text/xml" onchange={importar} />
    {#if ultimaImp}<label class="row" style="margin-top:6px"><input type="checkbox" bind:checked={tudo} /> Reimportar todo o histórico</label>{/if}
  {/if}
  {#if impMsg}<p class="small" style="color:var(--ok)">{impMsg}</p>{/if}
  {#if impErro}<p class="error">{impErro}</p>{/if}
</div>

<div class="tabs">
  {#each [7, 30, 90, 180, 365] as d}<button class:on={dias === d} onclick={() => { dias = d; load(); }}>{d} dias</button>{/each}
</div>

<div class="seg">
  <button class:on={secao === 'resumo'} onclick={() => (secao = 'resumo')}>Resumo</button>
  <button class:on={secao === 'corpo'} onclick={() => (secao = 'corpo')}>Corpo</button>
  <button class:on={secao === 'pressao'} onclick={() => (secao = 'pressao')}>Pressão</button>
  <button class:on={secao === 'sono'} onclick={() => (secao = 'sono')}>Sono</button>
</div>

{#if secao === 'corpo'}
  <Corpo {serie} {meds} alturaCm={profile.alturaCm} sexo={profile.sexo} />
{:else if secao === 'sono'}
  <Sono {serie} />
{:else if secao === 'pressao'}
  <Pressao profileId={profile.id} from={addDays(hoje, -(dias - 1))} to={hoje} />
{:else}
<div class="card">
  <h2>Peso (kg)</h2>
  <Chart unit="kg" series={[
    { label: 'Pesagens', points: trend.map((t) => ({ x: t.date, y: t.raw })), dots: true, line: false, color: 'var(--muted)' },
    { label: 'Tendência', points: trend.map((t) => ({ x: t.date, y: t.trend })) }
  ]} />
</div>
<div class="card"><h2>Gordura corporal (%)</h2><Chart unit="%" series={[{ label: '% gordura', points: pts('fatPct'), dots: true }]} /></div>
<div class="card"><h2>Ingestão × gasto do Watch (kcal)</h2>
  <Chart decimals={0} unit="kcal" series={[
    { label: 'Ingestão registrada', points: pts('intakeKcal'), dots: true, avg: true },
    { label: 'Ativa + basal (Watch)', points: serie.map((d) => ({ x: d.date, y: d.activeKcal != null && d.basalKcal != null ? d.activeKcal + d.basalKcal : null })), color: 'var(--warn)', avg: true }
  ]} />
</div>
<div class="card"><h2>Sono (horas)</h2><Chart unit="h" series={[{ label: 'Sono', avg: true, points: pts('sleepMin', (v) => Math.round((v / 60) * 10) / 10), dots: true }]} /></div>
<div class="card"><h2>FC de repouso (bpm)</h2><Chart decimals={0} unit="bpm" series={[{ label: 'FC repouso', avg: true, points: pts('restingHr'), dots: true }]} /></div>
<div class="card"><h2>VFC (ms)</h2><Chart decimals={0} unit="ms" series={[{ label: 'VFC', avg: true, points: pts('hrv'), dots: true }]} /></div>
<p class="small muted">Treinos, atividade diária, VO₂ máx. e mobilidade ficam na aba <a href="#/treinos">Treinos</a>.</p>
{/if}

{#if secao === 'resumo' || secao === 'corpo'}
<form class="card" onsubmit={salvarMedida}>
  <h2>Medidas manuais</h2>
  <p class="small muted" style="margin-top:0">Circunferências uma vez por semana, de manhã, com fita de trava. Toque no <strong>?</strong> de cada campo para ver como medir. Peso e gordura aqui só se não vierem do Apple Health.</p>
  <div class="medidas">
    <label><span class="rot">Data<MeasureHelp campo="data" /></span><input type="date" bind:value={nova.data} /></label>
    <label><span class="rot">Peitoral (cm)<MeasureHelp campo="peitoral" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.peitoralCm} /></label>
    <label><span class="rot">Cintura (cm)<MeasureHelp campo="cintura" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.cinturaCm} /></label>
    <label><span class="rot">Abdômen (cm)<MeasureHelp campo="abdomen" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.abdomenCm} /></label>
    <label><span class="rot">Braço direito (cm)<MeasureHelp campo="braco" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.bracoCm} /></label>
    <label><span class="rot">Braço esquerdo (cm)<MeasureHelp campo="bracoEsq" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.bracoEsqCm} /></label>
    <label><span class="rot">Coxa direita (cm)<MeasureHelp campo="coxa" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.coxaCm} /></label>
    <label><span class="rot">Coxa esquerda (cm)<MeasureHelp campo="coxaEsq" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.coxaEsqCm} /></label>
    <label><span class="rot">Peso (kg)<MeasureHelp campo="peso" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.pesoKg} /></label>
    <label><span class="rot">Gordura (%)<MeasureHelp campo="gordura" /></span><input type="number" step="0.1" inputmode="decimal" bind:value={nova.gorduraPct} /></label>
  </div>
  <button class="primary" style="margin-top:10px">Salvar medida</button>
  {#if meds.length}
    <div class="rolagem"><table style="margin-top:12px">
      <thead><tr><th>Data</th><th class="num">Peitoral</th><th class="num">Cintura</th><th class="num">Abdômen</th><th class="num">Braço D/E</th><th class="num">Coxa D/E</th><th class="num">Peso</th><th></th></tr></thead>
      <tbody>
        {#each meds.slice(0, 20) as m (m.id)}
          <tr>
            <td>{formatBR(m.data)}</td><td class="num">{fmt(m.peitoralCm, 1)}</td><td class="num">{fmt(m.cinturaCm, 1)}</td><td class="num">{fmt(m.abdomenCm, 1)}</td><td class="num">{par(m.bracoCm, m.bracoEsqCm)}</td><td class="num">{par(m.coxaCm, m.coxaEsqCm)}</td><td class="num">{fmt(m.pesoKg, 1)}</td>
            <td><button type="button" class="link" onclick={async () => { await deleteMeasurement(m.id); load(); }} aria-label="Apagar">✕</button></td>
          </tr>
        {/each}
      </tbody>
    </table></div>
  {/if}
</form>
{/if}

{#if metas.length}
  <div class="card">
    <h2>Metas semanais</h2>
    <table>
      <thead><tr><th>Semana</th><th class="num">Meta</th><th class="num">Gasto</th><th>Método</th><th class="num">Peso tend.</th></tr></thead>
      <tbody>
        {#each metas as t}
          <tr><td>{formatBR(t.semana)}</td><td class="num">{fmt(t.kcal)}</td><td class="num">{fmt(t.tdee)}</td><td>{t.metodo}</td><td class="num">{fmt(t.pesoTendencia, 1)}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .medidas { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
  .rot { display: inline-flex; align-items: center; }
  .rolagem { overflow-x: auto; }
  .rolagem td.num, .rolagem th.num { white-space: nowrap; }
</style>
