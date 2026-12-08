<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../lib/session.svelte';
  import { weeklyPlan, totalsOn, logsOn, dayMeta, getMeta, routine, measurements, setDayComplete, dailySeries, type DayPlan } from '../lib/repo';
  import { addDays, diffDays, formatBR, today, weekStart, weekday, WEEKDAYS } from '../lib/core/dates';
  import { trendWeights } from '../lib/core/energy';
  import type { Nutrients } from '../lib/core/nutrients';
  import type { RoutineBlock } from '../lib/core/ics';
  import Progress from '../lib/ui/Progress.svelte';
  import Chart from '../lib/ui/Chart.svelte';

  const profile = session.profile!;
  const hoje = today();
  let plan = $state<DayPlan | null>(null);
  let tot = $state<Nutrients | null>(null);
  let pend = $state<{ texto: string; acao?: () => void; link?: string; nivel: 'warn' | 'ok' }[]>([]);
  let blocosHoje = $state<RoutineBlock[]>([]);
  let tendencia = $state<{ x: string; raw: number | null; trend: number | null }[]>([]);

  async function load() {
    plan = await weeklyPlan(profile, hoje);
    tot = await totalsOn(profile.id, hoje);
    const p: typeof pend = [];

    const ontem = addDays(hoje, -1);
    const [logsOntem, metaOntem] = await Promise.all([logsOn(profile.id, ontem), dayMeta(profile.id, ontem)]);
    if (logsOntem.length && !metaOntem?.completo)
      p.push({ texto: `Ontem (${formatBR(ontem)}) tem refeições registradas. O registro ficou completo?`, nivel: 'warn', acao: async () => { await setDayComplete(profile.id, ontem, true); load(); } });
    if (!tot.kcal && new Date().getHours() >= 11) p.push({ texto: 'Nenhuma refeição registrada hoje.', link: '#/diario', nivel: 'warn' });

    const imp = await getMeta<{ em: string; ultimoDia: string | null }>(profile.id, 'ultimaImportacaoHealth');
    if (!imp) p.push({ texto: 'Importe o histórico do Apple Health (export.zip).', link: '#/dados', nivel: 'warn' });
    else if (imp.ultimoDia && diffDays(imp.ultimoDia, hoje) > 7) p.push({ texto: `Dados do Apple Health até ${formatBR(imp.ultimoDia)}. Faça a exportação semanal.`, link: '#/dados', nivel: 'warn' });

    const meds = await measurements(profile.id);
    const sem = weekStart(hoje);
    if (!meds.some((m) => m.data >= sem && (m.cinturaCm || m.abdomenCm))) p.push({ texto: 'Circunferências da semana ainda não registradas.', link: '#/dados', nivel: 'warn' });

    const bk = await getMeta<string>(profile.id, 'ultimoBackup');
    if (!bk || diffDays(bk.slice(0, 10), hoje) > 7) p.push({ texto: bk ? `Último backup em ${formatBR(bk.slice(0, 10))}.` : 'Nenhum backup feito ainda. O Safari pode apagar dados de apps pouco usados.', link: '#/ajustes', nivel: 'warn' });

    const blocos = await routine(profile.id);
    blocosHoje = blocos.filter((b) => b.ativo && b.dias.includes(weekday(hoje))).sort((a, b) => a.inicio.localeCompare(b.inicio));
    pend = p;

    const serie = await dailySeries(profile.id, addDays(hoje, -60), hoje);
    tendencia = trendWeights(serie).map((t) => ({ x: t.date, raw: t.raw, trend: t.trend }));
  }

  onMount(load);
  const restante = $derived(plan && tot ? plan.target.kcal - (tot.kcal ?? 0) : null);
</script>

<div class="row between">
  <h1>Hoje</h1>
  <span class="muted small">{WEEKDAYS[weekday(hoje)]}, {formatBR(hoje)} · {profile.nome}</span>
</div>

{#if plan && tot}
  <div class="card">
    <div class="row between">
      <div>
        <div class="muted small">Restam</div>
        <div class="big">{fmt(restante)} <span class="small muted">kcal</span></div>
      </div>
      <div style="text-align:right">
        <div class="muted small">Meta da semana</div>
        <div><strong>{fmt(plan.target.kcal)}</strong> kcal</div>
        <div class="small muted">consumido {fmt(tot.kcal)}</div>
      </div>
    </div>
    <div style="margin-top:12px">
      <Progress label="Proteína" value={tot.prot ?? 0} target={plan.macros.prot} />
      <Progress label="Carboidrato (teto)" value={tot.carb ?? 0} target={plan.macros.carb} />
      <Progress label="Gordura" value={tot.gord ?? 0} target={plan.macros.gord} />
      <Progress label="Fibra" value={tot.fibra ?? 0} target={plan.macros.fibra} />
    </div>
    <p class="small muted" style="margin-bottom:0">
      Gasto estimado {fmt(plan.target.tdee)} kcal ({plan.target.metodo === 'adaptativo' ? 'pelo seu peso e ingestão reais' : 'por fórmula, até haver ' + profile.janelaDias + ' dias de registro'}).
      {#if plan.estimate.watchAvg}Apple Watch: {fmt(plan.estimate.watchAvg)} kcal/dia.{/if}
      {#if plan.target.limitadoPor.length}<br />Limitado por: {plan.target.limitadoPor.join(', ')}.{/if}
    </p>
  </div>
{/if}

{#if pend.length}
  <div class="card">
    <h2>Pendências</h2>
    <ul class="list">
      {#each pend as p}
        <li class="row between">
          <span class="grow">{p.texto}</span>
          {#if p.acao}<button onclick={p.acao}>Sim, completo</button>{/if}
          {#if p.link}<a class="btn" href={p.link}>Abrir</a>{/if}
        </li>
      {/each}
    </ul>
  </div>
{/if}

{#if blocosHoje.length}
  <div class="card">
    <h2>Rotina de hoje</h2>
    <ul class="list">
      {#each blocosHoje as b}
        <li class="row between"><span><strong>{b.inicio}</strong> {b.titulo}</span><span class="pill">{b.categoria}</span></li>
      {/each}
    </ul>
  </div>
{/if}

{#if tendencia.length}
  <div class="card">
    <div class="row between"><h2>Peso, 60 dias</h2><span class="small muted">tendência {fmt(plan?.peso, 1)} kg</span></div>
    <Chart unit="kg" series={[
      { label: 'Pesagens', points: tendencia.map((t) => ({ x: t.x, y: t.raw })), dots: true, line: false, color: 'var(--muted)' },
      { label: 'Tendência', points: tendencia.map((t) => ({ x: t.x, y: t.trend })) }
    ]} />
  </div>
{/if}

<p class="small muted">Ferramenta pessoal de acompanhamento. Não substitui nutricionista, médico ou profissional de educação física.</p>
