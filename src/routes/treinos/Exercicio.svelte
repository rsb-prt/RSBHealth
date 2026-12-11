<script lang="ts">
  import { onMount } from 'svelte';
  import { CATEGORY_PT, EQUIP_PT, EQUIPMENT, LEVEL_PT, muscleLabel, type Exercise } from '../../lib/core/exercises';
  import { loadCatalog } from '../../lib/exerciseCatalog';
  import { lastSetsFor } from '../../lib/repo';
  import { formatBR } from '../../lib/core/dates';
  import ExAnim from '../../lib/ui/ExAnim.svelte';
  import type { ExerciseSet } from '../../lib/db';

  let { profileId, id }: { profileId: string; id: string } = $props();
  let ex = $state<Exercise | null | undefined>(undefined);
  let ultimo = $state<{ data: string; series: ExerciseSet[] } | null>(null);

  onMount(async () => {
    const { porId } = await loadCatalog();
    ex = porId.get(id) ?? null;
    if (ex) ultimo = await lastSetsFor(profileId, { exId: ex.id, nome: ex.nome });
  });
  const eqNome = (r: string) => EQUIPMENT.find((e) => e.id === r)?.nome ?? r;
</script>

<p><a href="#/treinos/catalogo" onclick={(e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }}>‹ Voltar</a></p>
{#if ex === undefined}
  <p class="muted">Carregando…</p>
{:else if ex === null}
  <p class="error">Exercício não encontrado.</p>
{:else}
  <h1>{ex.nome}</h1>
  {#if ex.traduzido}<p class="small muted" style="margin-top:-8px">{ex.nomeEn}</p>{/if}
  <div class="card" style="display:grid;place-items:center">
    <ExAnim {ex} size={300} />
    <p class="small muted">As duas fotos alternam: posição inicial e final.</p>
  </div>
  <div class="card">
    <div class="kv">
      <div><div class="k">Músculos</div><div class="v small">{ex.musculos.map(muscleLabel).join(', ')}</div></div>
      {#if ex.secundarios.length}<div><div class="k">Auxiliares</div><div class="v small">{ex.secundarios.map(muscleLabel).join(', ')}</div></div>{/if}
      <div><div class="k">Equipamento</div><div class="v small">{ex.requer.length ? ex.requer.map(eqNome).join(', ') : EQUIP_PT['body only']}</div></div>
      <div><div class="k">Tipo e nível</div><div class="v small">{CATEGORY_PT[ex.categoria] ?? ex.categoria} · {LEVEL_PT[ex.nivel] ?? ex.nivel}</div></div>
    </div>
  </div>
  <div class="card">
    <h2>Como fazer</h2>
    {#if !ex.passosPt}<p class="small muted" style="margin-top:0">Instruções originais, em inglês.</p>{/if}
    <ol style="padding-left:20px;margin:0">{#each ex.passos as p}<li style="margin-bottom:6px">{p}</li>{/each}</ol>
  </div>
  {#if ultimo}
    <div class="card">
      <h2>Última vez ({formatBR(ultimo.data)})</h2>
      <p class="small" style="margin:0">{ultimo.series.map((s) => [s.reps != null ? s.reps + ' rep' : '', s.kg ? s.kg + ' kg' : '', s.seg ? s.seg + ' s' : ''].filter(Boolean).join(' × ')).join(' · ')}</p>
    </div>
  {/if}
  <p class="small muted">Fonte: free-exercise-db (domínio público).</p>
{/if}
