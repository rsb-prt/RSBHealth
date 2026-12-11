<script lang="ts">
  import { untrack } from 'svelte';
  import { session, router, fmt } from '../lib/session.svelte';
  import { dailySeries, getWorkoutLog, logsBetween, workoutsBetween, type SeriesDay } from '../lib/repo';
  import type { HealthWorkoutRow, WorkoutLog } from '../lib/db';
  import { addDays, formatBR, today, WEEKDAYS, weekday } from '../lib/core/dates';
  import { fmtDuration, localTime, STRENGTH_TYPES, workoutName } from '../lib/core/workoutLabels';
  import Chart from '../lib/ui/Chart.svelte';
  import WorkoutDetail from './treinos/WorkoutDetail.svelte';
  import LogEditor from './treinos/LogEditor.svelte';
  import Plano from './treinos/Plano.svelte';
  import PlanoEditor from './treinos/PlanoEditor.svelte';
  import Equipamentos from './treinos/Equipamentos.svelte';
  import Catalogo from './treinos/Catalogo.svelte';
  import Exercicio from './treinos/Exercicio.svelte';

  const profile = session.profile!;
  const hoje = today();
  const parts = $derived(router.path.split('/').slice(2)); // ['w', id] | ['s', id] | ['nova']

  let dias = $state(30);
  let aba = $state<'plano' | 'treinos' | 'atividade' | 'mobilidade'>((sessionStorage.getItem('abaTreinos') as 'plano') ?? 'plano');
  $effect(() => sessionStorage.setItem('abaTreinos', aba));
  let serie = $state<SeriesDay[]>([]);
  let workouts = $state<HealthWorkoutRow[]>([]);
  let logs = $state<WorkoutLog[]>([]);

  async function load() {
    const from = addDays(hoje, -(dias - 1));
    [serie, workouts, logs] = await Promise.all([dailySeries(profile.id, from, hoje), workoutsBetween(profile.id, from, hoje), logsBetween(profile.id, from, hoje)]);
  }
  // Recarrega ao voltar de um treino para a lista (o componente continua montado).
  $effect(() => {
    if (parts.length === 0) untrack(load);
  });

  type Item = { key: string; date: string; hora: string; href: string; nome: string; min: number | null; kcal?: number; hr?: number; km?: number; log?: WorkoutLog; w?: HealthWorkoutRow };
  const itens = $derived.by(() => {
    const porWorkout = new Map(logs.filter((l) => l.workoutId).map((l) => [l.workoutId!, l]));
    const out: Item[] = workouts.map((w) => ({ key: w.id, date: w.date, hora: localTime(w.start), href: '#/treinos/w/' + encodeURIComponent(w.id), nome: workoutName(w.type), min: w.durationMin, kcal: w.kcal, hr: w.hrAvg, km: w.distanceKm, log: porWorkout.get(w.id), w }));
    const ids = new Set(workouts.map((w) => w.id));
    for (const l of logs) if (!l.workoutId || !ids.has(l.workoutId)) out.push({ key: l.id, date: l.data, hora: '', href: '#/treinos/s/' + l.id, nome: l.titulo, min: l.duracaoMin ?? null, log: l });
    return out.sort((a, b) => (b.date + b.hora).localeCompare(a.date + a.hora));
  });
  const resumo = $derived.by(() => {
    const porTipo = new Map<string, number>();
    for (const i of itens) porTipo.set(i.nome, (porTipo.get(i.nome) ?? 0) + 1);
    const forca = itens.filter((i) => i.w && STRENGTH_TYPES.has(i.w.type));
    return {
      n: itens.length,
      min: itens.reduce((a, i) => a + (i.min ?? 0), 0),
      kcal: itens.reduce((a, i) => a + (i.kcal ?? 0), 0),
      porTipo: [...porTipo.entries()].sort((a, b) => b[1] - a[1]),
      semExercicios: forca.filter((i) => !i.log?.exercicios.length).length
    };
  });
  const volume = (l?: WorkoutLog) => l?.exercicios.reduce((a, e) => a + e.series.reduce((b, s) => b + (s.reps ?? 0) * (s.kg ?? 0), 0), 0) ?? 0;

  const pts = (f: (d: SeriesDay) => number | null | undefined) => serie.map((d) => ({ x: d.date, y: f(d) ?? null }));
  const has = (f: (d: SeriesDay) => number | null | undefined) => serie.some((d) => f(d) != null);
  const MOB: { titulo: string; unit: string; dec: number; f: (d: SeriesDay) => number | undefined; nota?: string }[] = [
    { titulo: 'Velocidade de caminhada', unit: 'km/h', dec: 2, f: (d) => d.walkSpeedKmh },
    { titulo: 'Comprimento do passo', unit: 'cm', dec: 0, f: (d) => d.stepLenCm },
    { titulo: 'Assimetria da caminhada', unit: '%', dec: 1, f: (d) => d.asymPct, nota: 'Menor é melhor.' },
    { titulo: 'Tempo em apoio duplo', unit: '%', dec: 1, f: (d) => d.dblSupportPct, nota: 'Menor costuma indicar mais equilíbrio.' },
    { titulo: 'Velocidade subindo escadas', unit: 'm/s', dec: 2, f: (d) => d.stairUpMs },
    { titulo: 'Velocidade descendo escadas', unit: 'm/s', dec: 2, f: (d) => d.stairDownMs },
    { titulo: 'Distância no teste de 6 minutos (estimada)', unit: 'm', dec: 0, f: (d) => d.sixMinWalkM },
    { titulo: 'Estabilidade da caminhada', unit: '%', dec: 0, f: (d) => d.steadinessPct }
  ];
</script>

{#if parts[0] === 'w' && parts[1]}
  {#key parts[1]}<WorkoutDetail profileId={profile.id} id={decodeURIComponent(parts[1])} />{/key}
{:else if parts[0] === 's' && parts[1]}
  {#key parts[1]}
    <p><a href="#/treinos">‹ Treinos</a></p>
    {#await getWorkoutLog(parts[1]) then log}
      {#if log && log.profileId === profile.id}<LogEditor profileId={profile.id} {log} />{:else}<p class="error">Sessão não encontrada.</p>{/if}
    {/await}
  {/key}
{:else if parts[0] === 'plano' && parts[1]}
  {#key parts[1]}<PlanoEditor profileId={profile.id} id={parts[1]} />{/key}
{:else if parts[0] === 'equipamentos'}
  <Equipamentos profileId={profile.id} />
{:else if parts[0] === 'catalogo'}
  <Catalogo profileId={profile.id} />
{:else if parts[0] === 'ex' && parts[1]}
  {#key parts[1]}<Exercicio profileId={profile.id} id={decodeURIComponent(parts[1])} />{/key}
{:else if parts[0] === 'nova'}
  <p><a href="#/treinos">‹ Treinos</a></p>
  <LogEditor profileId={profile.id} />
{:else}
  <h1>Treinos e atividade</h1>
  <div class="seg">
    <button class:on={aba === 'plano'} onclick={() => (aba = 'plano')}>Plano</button>
    <button class:on={aba === 'treinos'} onclick={() => (aba = 'treinos')}>Treinos</button>
    <button class:on={aba === 'atividade'} onclick={() => (aba = 'atividade')}>Atividade</button>
    <button class:on={aba === 'mobilidade'} onclick={() => (aba = 'mobilidade')}>Mobilidade</button>
  </div>
  {#if aba !== 'plano'}
    <div class="tabs">
      {#each [7, 30, 90, 180, 365] as d}<button class:on={dias === d} onclick={() => { dias = d; load(); }}>{d} dias</button>{/each}
    </div>
  {/if}

  {#if aba === 'plano'}
    <Plano profileId={profile.id} />
    <div class="row" style="margin-bottom:12px">
      <a class="btn" href="#/treinos/equipamentos">Equipamentos</a>
      <a class="btn" href="#/treinos/catalogo">Catálogo de exercícios</a>
    </div>
  {:else if aba === 'treinos'}
    <div class="card">
      <div class="kv">
        <div><div class="k">Sessões</div><div class="v">{resumo.n}</div></div>
        <div><div class="k">Tempo total</div><div class="v">{fmtDuration(resumo.min)}</div></div>
        <div><div class="k">Energia ativa</div><div class="v">{fmt(resumo.kcal)} kcal</div></div>
        <div><div class="k">Por semana</div><div class="v">{fmt((resumo.n / dias) * 7, 1)}</div></div>
      </div>
      {#if resumo.porTipo.length}<p class="small muted">{resumo.porTipo.map(([t, n]) => `${t} ${n}`).join(' · ')}</p>{/if}
      {#if resumo.semExercicios}<p class="notice" style="margin:8px 0 0">{resumo.semExercicios} treino(s) de força sem exercícios associados. Abra o treino para registrar o que você fez.</p>{/if}
    </div>
    <a class="btn" href="#/treinos/nova" style="margin-bottom:12px">+ Sessão sem o Watch</a>
    <div class="card">
      {#if itens.length}
        <ul class="list">
          {#each itens as i (i.key)}
            <li>
              <a href={i.href} class="row between" style="color:inherit;text-decoration:none;flex-wrap:nowrap">
                <span>
                  <strong>{i.nome}</strong> {#if i.log?.exercicios.length}<span class="pill ok">{i.log.exercicios.length} exercícios</span>{:else if i.w && STRENGTH_TYPES.has(i.w.type)}<span class="pill warn">associar</span>{/if}
                  {#if !i.w}<span class="pill">manual</span>{/if}<br />
                  <span class="small muted">{WEEKDAYS[weekday(i.date)]} {formatBR(i.date)}{i.hora ? ' · ' + i.hora : ''} · {fmtDuration(i.min)}{i.kcal != null ? ' · ' + fmt(i.kcal) + ' kcal' : ''}{i.hr ? ' · ' + i.hr + ' bpm' : ''}{i.km ? ' · ' + fmt(i.km, 2) + ' km' : ''}{volume(i.log) ? ' · ' + fmt(volume(i.log)) + ' kg de volume' : ''}{i.w?.hasRoute ? ' · rota' : ''}</span>
                </span>›
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted small">Nenhum treino no período. Os treinos do Watch chegam pela importação do Apple Health em <a href="#/dados">Dados</a>.</p>
      {/if}
    </div>
  {:else if aba === 'atividade'}
    <div class="card"><h2>Minutos de exercício</h2>
      <Chart decimals={0} unit="min" series={[{ label: 'Exercício', points: pts((d) => d.exerciseMin), dots: true, avg: true }, ...(has((d) => d.exerciseGoal) ? [{ label: 'Meta', points: pts((d) => d.exerciseGoal), color: 'var(--muted)' }] : [])]} />
    </div>
    <div class="card"><h2>Energia ativa (kcal)</h2>
      <Chart decimals={0} unit="kcal" series={[{ label: 'Movimento', points: pts((d) => d.moveKcal ?? d.activeKcal), dots: true, avg: true }, ...(has((d) => d.moveGoal) ? [{ label: 'Meta', points: pts((d) => d.moveGoal), color: 'var(--muted)' }] : [])]} />
    </div>
    <div class="card"><h2>Passos</h2><Chart decimals={0} unit="" series={[{ label: 'Passos', points: pts((d) => d.steps), dots: true, avg: true }]} /></div>
    <div class="card"><h2>Distância caminhando e correndo (km)</h2><Chart decimals={1} unit="km" series={[{ label: 'Distância', points: pts((d) => d.distanceKm), dots: true, avg: true }]} /></div>
    {#if has((d) => d.standH)}<div class="card"><h2>Horas em pé</h2><Chart decimals={0} unit="h" series={[{ label: 'Em pé', points: pts((d) => d.standH), dots: true, avg: true }]} /></div>{/if}
    {#if has((d) => d.flights)}<div class="card"><h2>Andares subidos</h2><Chart decimals={0} unit="" series={[{ label: 'Andares', points: pts((d) => d.flights), dots: true, avg: true }]} /></div>{/if}
    {#if has((d) => d.cycleKm)}<div class="card"><h2>Ciclismo (km)</h2><Chart decimals={1} unit="km" series={[{ label: 'Ciclismo', points: pts((d) => d.cycleKm), dots: true, avg: true }]} /></div>{/if}
    {#if has((d) => d.swimM)}<div class="card"><h2>Natação (m)</h2><Chart decimals={0} unit="m" series={[{ label: 'Natação', points: pts((d) => d.swimM), dots: true, avg: true }]} /></div>{/if}
    <div class="card"><h2>VO₂ máx. (mL/kg/min)</h2>
      <Chart decimals={1} unit="" series={[{ label: 'VO₂ máx.', points: pts((d) => d.vo2max), dots: true, avg: true }]} />
      <p class="small muted">O Watch estima o VO₂ máx. em caminhadas, corridas e trilhas ao ar livre com GPS. Para ver a evolução, escolha 180 ou 365 dias.</p>
    </div>
    {#if has((d) => d.hrRecovery)}<div class="card"><h2>Recuperação cardíaca (bpm em 1 min)</h2><Chart decimals={0} unit="bpm" series={[{ label: 'Recuperação', points: pts((d) => d.hrRecovery), dots: true, avg: true }]} /></div>{/if}
  {:else}
    {#each MOB as m}
      {#if has(m.f)}
        <div class="card"><h2>{m.titulo} ({m.unit})</h2>
          <Chart decimals={m.dec} unit={m.unit} series={[{ label: m.titulo, points: pts(m.f), dots: true, avg: true }]} />
          {#if m.nota}<p class="small muted">{m.nota}</p>{/if}
        </div>
      {/if}
    {/each}
    {#if !MOB.some((m) => has(m.f))}<p class="muted small">Sem dados de mobilidade no período. O iPhone mede caminhada e escadas quando está no bolso.</p>{/if}
  {/if}
{/if}
