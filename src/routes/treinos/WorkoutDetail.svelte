<script lang="ts">
  import { onMount } from 'svelte';
  import { getRoute, getWorkout, logForWorkout } from '../../lib/repo';
  import type { HealthWorkoutRow, RouteRow, WorkoutLog } from '../../lib/db';
  import { formatBR } from '../../lib/core/dates';
  import { eventName, fmtDuration, fmtPace, localTime, metaName, statName, workoutName } from '../../lib/core/workoutLabels';
  import { fmt } from '../../lib/session.svelte';
  import LogEditor from './LogEditor.svelte';
  import RouteMap from './RouteMap.svelte';

  let { profileId, id }: { profileId: string; id: string } = $props();
  let w = $state<HealthWorkoutRow | null>(null);
  let log = $state<WorkoutLog | null>(null);
  let route = $state<RouteRow | null>(null);
  let mapa = $state(false);
  let carregado = $state(false);

  onMount(async () => {
    w = (await getWorkout(profileId, id)) ?? null;
    log = (await logForWorkout(profileId, id)) ?? null;
    // A rota (até ~1.000 pontos) só é lida do banco quando o treino é aberto.
    if (w?.hasRoute) route = (await getRoute(profileId, id)) ?? null;
    carregado = true;
  });

  const valor = (v: number | undefined, unit: string) => (v == null ? '' : fmt(v, Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0) + ' ' + unit);
  const pace = $derived(w?.distanceKm && ['Running', 'Walking', 'Hiking'].includes(w.type) ? (w.durationMin * 60) / w.distanceKm : null);
</script>

<p><a href="#/treinos">‹ Treinos</a></p>
{#if !carregado}
  <p class="muted">Carregando…</p>
{:else if !w}
  <p class="error">Treino não encontrado neste perfil.</p>
{:else}
  <h1>{workoutName(w.type)}</h1>
  <p class="muted" style="margin-top:-8px">{formatBR(w.date)}, {localTime(w.start)}–{localTime(w.end)} · {w.source}{w.indoor != null ? (w.indoor ? ' · ambiente fechado' : ' · ao ar livre') : ''}</p>

  <div class="card">
    <div class="kv">
      <div><div class="k">Duração</div><div class="v">{fmtDuration(w.durationMin)}</div></div>
      {#if w.kcal != null}<div><div class="k">Energia ativa</div><div class="v">{fmt(w.kcal)} kcal</div></div>{/if}
      {#if w.hrAvg != null}<div><div class="k">FC média</div><div class="v">{w.hrAvg} bpm</div></div>{/if}
      {#if w.hrMax != null}<div><div class="k">FC mín.–máx.</div><div class="v">{w.hrMin ?? '—'}–{w.hrMax} bpm</div></div>{/if}
      {#if w.distanceKm}<div><div class="k">Distância</div><div class="v">{fmt(w.distanceKm, 2)} km</div></div>{/if}
      {#if pace}<div><div class="k">Ritmo médio</div><div class="v">{fmtPace(pace)}/km</div></div>{/if}
      {#if w.elevationM != null}<div><div class="k">Subida</div><div class="v">{fmt(w.elevationM)} m</div></div>{/if}
      {#if w.mets != null}<div><div class="k">METs médios</div><div class="v">{fmt(w.mets, 1)}</div></div>{/if}
      {#if w.tempC != null}<div><div class="k">Clima</div><div class="v">{fmt(w.tempC)} °C{w.humidityPct != null ? ' · ' + w.humidityPct + '%' : ''}</div></div>{/if}
    </div>
  </div>

  {#if w.hasRoute}
    <div class="card">
      <h2>Rota GPS</h2>
      {#if route}
        <p class="small muted" style="margin-top:0">{fmt(route.distKm, 2)} km pelo GPS · subida {route.gainM} m · {route.pts.length / 4} pontos guardados</p>
        {#if mapa}<RouteMap {route} />{:else}<button class="primary" onclick={() => (mapa = true)}>Abrir rota no mapa</button>{/if}
        {#if route.splits.length}
          <h3>Parciais por km</h3>
          <table>
            <thead><tr><th>Km</th><th class="num">Ritmo</th></tr></thead>
            <tbody>{#each route.splits as s, i}<tr><td>{i + 1}</td><td class="num">{fmtPace(s)}/km</td></tr>{/each}</tbody>
          </table>
        {/if}
      {:else}
        <p class="small muted">A rota não está neste aparelho. Importe o export.zip (não só o export.xml) para trazê-la.</p>
      {/if}
    </div>
  {:else if w.routeFile || (w.indoor === false && ['Walking', 'Running', 'Hiking', 'Cycling'].includes(w.type))}
    <div class="card">
      <h2>Rota GPS</h2>
      <p class="small muted" style="margin-top:0">
        {#if w.routeFile}O Health indica uma rota para este treino ({w.routeFile.split('/').pop()}), mas o arquivo dela ainda não foi lido.{:else}Treino ao ar livre sem rota importada.{/if}
        Importe de novo o export.zip (não só o export.xml) em Dados: a importação procura as rotas que faltam também nos treinos antigos.
      </p>
    </div>
  {/if}

  <LogEditor {profileId} workout={w} {log} />

  <details class="card">
    <summary><strong>Todos os dados do Health</strong></summary>
    {#if w.stats.length}
      <h3>Estatísticas</h3>
      <table>
        <thead><tr><th>Medida</th><th class="num">Total</th><th class="num">Média</th><th class="num">Mín.</th><th class="num">Máx.</th></tr></thead>
        <tbody>
          {#each w.stats as s}
            <tr><td>{statName(s.type)}</td><td class="num">{valor(s.sum, s.unit)}</td><td class="num">{valor(s.avg, s.unit)}</td><td class="num">{valor(s.min, s.unit)}</td><td class="num">{valor(s.max, s.unit)}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#if w.activities?.length}
      <h3>Etapas</h3>
      <table><tbody>{#each w.activities as a}<tr><td>{workoutName(a.type)}</td><td class="num">{fmtDuration(a.durationMin)}</td></tr>{/each}</tbody></table>
    {/if}
    {#if Object.keys(w.events).length}
      <h3>Eventos</h3>
      <table><tbody>{#each Object.entries(w.events) as [k, n]}<tr><td>{eventName(k)}</td><td class="num">{n}</td></tr>{/each}</tbody></table>
    {/if}
    {#if Object.keys(w.meta).length}
      <h3>Metadados</h3>
      <table><tbody>{#each Object.entries(w.meta) as [k, v]}<tr><td>{metaName(k)}</td><td>{v}</td></tr>{/each}</tbody></table>
    {/if}
  </details>
{/if}
