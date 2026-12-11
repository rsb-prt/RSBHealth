<script lang="ts">
  import { onMount } from 'svelte';
  import { getEquipment } from '../../lib/repo';
  import { CATEGORY_PT, EQUIP_PT, MUSCLE_PT, filterCatalog, muscleLabel, type EquipmentSets, type Exercise } from '../../lib/core/exercises';
  import { loadCatalog } from '../../lib/exerciseCatalog';
  import ExAnim from '../../lib/ui/ExAnim.svelte';

  /** Sem onPick, é a tela do catálogo; com onPick, serve para escolher um exercício (plano ou sessão). */
  let { profileId, onPick = null, musculoInicial = '' }: { profileId: string; onPick?: ((ex: Exercise) => void) | null; musculoInicial?: string } = $props();

  let lista = $state<Exercise[]>([]);
  let eq = $state<EquipmentSets | null>(null);
  let busca = $state('');
  let musculo = $state('');
  let categoria = $state('strength');
  let local = $state<'casa' | 'academia' | 'todos'>('casa');
  let limite = $state(40);

  onMount(async () => {
    musculo = musculoInicial;
    [{ lista }, eq] = await Promise.all([loadCatalog(), getEquipment(profileId)]);
  });

  const filtrados = $derived(filterCatalog(lista, { busca, musculo: musculo || undefined, categoria: categoria || undefined, equipamentos: local === 'todos' || !eq ? null : eq[local] }));
</script>

{#if !onPick}<p><a href="#/treinos">‹ Treinos</a></p><h1>Exercícios</h1>{/if}
<div class="card">
  <input type="search" bind:value={busca} placeholder="Buscar (português ou inglês)" oninput={() => (limite = 40)} />
  <div class="grid3" style="margin-top:8px">
    <select bind:value={musculo} aria-label="Músculo"><option value="">Todos os músculos</option>{#each Object.entries(MUSCLE_PT).sort((a, b) => a[1].localeCompare(b[1])) as [k, v]}<option value={k}>{v}</option>{/each}</select>
    <select bind:value={categoria} aria-label="Tipo"><option value="">Todos os tipos</option>{#each Object.entries(CATEGORY_PT) as [k, v]}<option value={k}>{v}</option>{/each}</select>
    <select bind:value={local} aria-label="Equipamento"><option value="casa">Com o que tenho em casa</option><option value="academia">Na academia</option><option value="todos">Qualquer equipamento</option></select>
  </div>
  <p class="small muted">{filtrados.length} exercícios. Os traduzidos aparecem primeiro; os demais mantêm o nome e as instruções originais em inglês. <a href="#/treinos/equipamentos">Equipamentos</a></p>
</div>
<div class="card">
  {#if !lista.length}<p class="muted small">Carregando…</p>{/if}
  <ul class="list">
    {#each filtrados.slice(0, limite) as x (x.id)}
      <li>
        <div class="row" style="flex-wrap:nowrap">
          <ExAnim ex={x} size={72} />
          <div class="grow">
            {#if onPick}
              <button type="button" class="link" style="text-align:left;font-weight:600" onclick={() => onPick?.(x)}>{x.nome}</button>
            {:else}
              <a href={'#/treinos/ex/' + encodeURIComponent(x.id)} style="font-weight:600">{x.nome}</a>
            {/if}
            <br /><span class="small muted">{x.musculos.map(muscleLabel).join(', ')} · {EQUIP_PT[x.equip ?? 'body only'] ?? x.equip}</span>
            {#if !x.traduzido}<span class="pill">EN</span>{/if}
          </div>
          {#if onPick}<a class="small" href={'#/treinos/ex/' + encodeURIComponent(x.id)} target="_blank" rel="noopener">ver</a>{/if}
        </div>
      </li>
    {/each}
  </ul>
  {#if filtrados.length > limite}<button type="button" onclick={() => (limite += 40)}>Mostrar mais</button>{/if}
</div>
