<script lang="ts">
  import { onMount } from 'svelte';
  import { router } from '../../lib/session.svelte';
  import { deletePlan, getEquipment, getPlan, savePlan } from '../../lib/repo';
  import { estimateMinutes, type PlanExercise, type TrainingPlan } from '../../lib/core/trainingPlan';
  import { alternatives, muscleLabel, type EquipmentSets, type Exercise } from '../../lib/core/exercises';
  import { loadCatalog } from '../../lib/exerciseCatalog';
  import ExAnim from '../../lib/ui/ExAnim.svelte';
  import Catalogo from './Catalogo.svelte';

  let { profileId, id }: { profileId: string; id: string } = $props();

  let plano = $state<TrainingPlan | null | undefined>(undefined);
  let porId = $state<Map<string, Exercise>>(new Map());
  let lista = $state<Exercise[]>([]);
  let eq = $state<EquipmentSets | null>(null);
  /** Exercício sendo trocado ([dia, índice]) ou dia recebendo um exercício novo ([dia, -1]). */
  let escolhendo = $state<[number, number] | null>(null);
  let msg = $state('');

  onMount(async () => {
    const [p, cat, e] = await Promise.all([getPlan(id), loadCatalog(), getEquipment(profileId)]);
    porId = cat.porId; lista = cat.lista; eq = e;
    plano = p && p.profileId === profileId ? p : null;
  });

  const alts = $derived.by(() => {
    if (!plano || !escolhendo || escolhendo[1] < 0 || !eq) return [];
    const atual = porId.get(plano.dias[escolhendo[0]].exercicios[escolhendo[1]].exId);
    return atual ? alternatives(lista, atual, eq[plano.local]).slice(0, 12) : [];
  });

  function escolher(ex: Exercise) {
    if (!plano || !escolhendo) return;
    const [d, i] = escolhendo;
    const exs = plano.dias[d].exercicios;
    if (i < 0) {
      const f = plano.sexo === 'F';
      exs.push(f
        ? { exId: ex.id, nome: ex.nome, series: 3, repsMin: ex.composto ? 10 : 12, repsMax: ex.composto ? 15 : 20, descansoSeg: ex.composto ? 75 : 45, segundos: null, incrementoKg: ex.composto ? 2 : 1 }
        : { exId: ex.id, nome: ex.nome, series: 3, repsMin: ex.composto ? 8 : 10, repsMax: ex.composto ? 12 : 15, descansoSeg: ex.composto ? 90 : 60, segundos: null });
    } else {
      exs[i] = { ...exs[i], exId: ex.id, nome: ex.nome, obs: undefined };
    }
    escolhendo = null;
  }
  function mover(exs: PlanExercise[], i: number, delta: number) {
    const j = i + delta;
    if (j < 0 || j >= exs.length) return;
    [exs[i], exs[j]] = [exs[j], exs[i]];
  }
  async function salvar(ativar = plano?.ativo ?? true) {
    if (!plano) return;
    plano = await savePlan({ ...$state.snapshot(plano), ativo: ativar });
    msg = ativar ? 'Plano salvo e ativo.' : 'Plano salvo.';
  }
  async function apagar() {
    if (!plano || !confirm('Apagar este plano? As sessões já registradas continuam no histórico.')) return;
    await deletePlan(plano.id);
    router.go('/treinos');
  }
</script>

<p><a href="#/treinos">‹ Treinos</a></p>
{#if plano === undefined}
  <p class="muted">Carregando…</p>
{:else if plano === null}
  <p class="error">Plano não encontrado.</p>
{:else}
  <h1>Editar plano</h1>
  <div class="card">
    <label>Nome<input bind:value={plano.nome} /></label>
    <div class="grid3" style="margin-top:8px">
      <label>Local<select bind:value={plano.local}><option value="casa">Casa</option><option value="academia">Academia</option></select></label>
      <label>Dias por semana<input type="number" min="1" max="7" bind:value={plano.diasSemana} /></label>
      <label>Minutos por sessão<input type="number" min="20" max="180" step="5" bind:value={plano.minutos} /></label>
    </div>
    {#if !plano.ativo}<p class="notice small">Este plano não é o ativo.</p>{/if}
  </div>

  {#each plano.dias as d, di}
    <div class="card">
      <div class="row between" style="flex-wrap:nowrap">
        <input style="font-weight:600;width:auto" class="grow" bind:value={d.nome} aria-label="Nome do dia" />
        <span class="small" class:muted={estimateMinutes(d.exercicios) <= plano.minutos} style={estimateMinutes(d.exercicios) > plano.minutos ? 'color:var(--warn)' : ''}>~{estimateMinutes(d.exercicios)} min</span>
      </div>
      {#each d.exercicios as e, i}
        {@const x = porId.get(e.exId)}
        <div style="border-top:1px solid var(--line);margin-top:10px;padding-top:10px">
          <div class="row" style="flex-wrap:nowrap">
            {#if x}<ExAnim ex={x} size={64} />{/if}
            <div class="grow">
              <a href={'#/treinos/ex/' + encodeURIComponent(e.exId)}><strong>{e.nome}</strong></a>
              {#if x}<br /><span class="small muted">{x.musculos.map(muscleLabel).join(', ')}</span>{/if}
            </div>
            <div class="row" style="gap:0;flex-wrap:nowrap">
              <button type="button" class="link" aria-label="Subir" onclick={() => mover(d.exercicios, i, -1)}>↑</button>
              <button type="button" class="link" aria-label="Descer" onclick={() => mover(d.exercicios, i, 1)}>↓</button>
              <button type="button" class="link" aria-label="Remover" onclick={() => d.exercicios.splice(i, 1)}>✕</button>
            </div>
          </div>
          <div class="grid3" style="grid-template-columns:repeat(4,1fr);margin-top:6px">
            <label class="small">Séries<input type="number" min="1" max="10" bind:value={e.series} /></label>
            {#if e.segundos}
              <label class="small">Segundos<input type="number" min="5" step="5" bind:value={e.segundos} /></label>
              <span></span>
            {:else}
              <label class="small">Reps mín.<input type="number" min="1" bind:value={e.repsMin} /></label>
              <label class="small">Reps máx.<input type="number" min="1" bind:value={e.repsMax} /></label>
            {/if}
            <label class="small">Descanso (s)<input type="number" min="0" step="15" bind:value={e.descansoSeg} /></label>
          </div>
          <input style="margin-top:4px" bind:value={e.obs} placeholder="Observação (ajuste do banco, elástico…)" />
          <button type="button" class="link" onclick={() => (escolhendo = escolhendo?.[0] === di && escolhendo[1] === i ? null : [di, i])}>Trocar exercício</button>
          {#if escolhendo && escolhendo[0] === di && escolhendo[1] === i}
            <div class="card" style="margin-top:6px">
              <h3 style="margin-top:0">Alternativas para o mesmo músculo</h3>
              <ul class="list">
                {#each alts as a}<li class="row" style="flex-wrap:nowrap"><ExAnim ex={a} size={56} /><button type="button" class="link" style="text-align:left" onclick={() => escolher(a)}>{a.nome}</button></li>{/each}
              </ul>
              <h3>Ou busque no catálogo</h3>
              <Catalogo {profileId} onPick={escolher} musculoInicial={x?.musculos[0] ?? ''} />
            </div>
          {/if}
        </div>
      {/each}
      <div class="row" style="margin-top:10px">
        <button type="button" onclick={() => (escolhendo = escolhendo?.[0] === di && escolhendo[1] === -1 ? null : [di, -1])}>+ Exercício</button>
        {#if plano.dias.length > 1}<button type="button" class="link" onclick={() => plano!.dias.splice(di, 1)}>Remover dia</button>{/if}
      </div>
      {#if escolhendo && escolhendo[0] === di && escolhendo[1] === -1}<Catalogo {profileId} onPick={escolher} />{/if}
    </div>
  {/each}
  <button type="button" onclick={() => plano!.dias.push({ nome: 'Dia ' + (plano!.dias.length + 1), exercicios: [] })}>+ Dia</button>

  <div class="card" style="margin-top:12px">
    <div class="row between">
      <div class="row">
        <button class="primary" type="button" onclick={() => salvar()}>Salvar</button>
        {#if !plano.ativo}<button type="button" onclick={() => salvar(true)}>Salvar e ativar</button>{/if}
      </div>
      <button class="danger" type="button" onclick={apagar}>Apagar plano</button>
    </div>
    {#if msg}<p class="small" style="color:var(--ok)">{msg} <a href="#/treinos">Ver o plano</a></p>{/if}
  </div>
{/if}
