<script lang="ts">
  import { onMount } from 'svelte';
  import { getEquipment, setEquipment } from '../../lib/repo';
  import { EQUIPMENT, DEFAULT_EQUIPMENT, isAvailable, type EquipmentSets } from '../../lib/core/exercises';
  import { loadCatalog } from '../../lib/exerciseCatalog';

  let { profileId }: { profileId: string } = $props();
  let eq = $state<EquipmentSets>({ casa: [], academia: [] });
  let local = $state<'casa' | 'academia'>('casa');
  let msg = $state('');
  let contagem = $state<Record<'casa' | 'academia', number>>({ casa: 0, academia: 0 });

  async function contar() {
    const { lista } = await loadCatalog();
    const forca = lista.filter((x) => x.categoria === 'strength' || x.categoria === 'powerlifting');
    contagem = { casa: forca.filter((x) => isAvailable(x, eq.casa)).length, academia: forca.filter((x) => isAvailable(x, eq.academia)).length };
  }
  onMount(async () => { eq = await getEquipment(profileId); contar(); });

  async function toggle(id: string) {
    const l = eq[local];
    eq[local] = l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
    await setEquipment(profileId, $state.snapshot(eq));
    msg = 'Salvo.';
    contar();
  }
  async function restaurar() {
    eq[local] = [...DEFAULT_EQUIPMENT[local]];
    await setEquipment(profileId, $state.snapshot(eq));
    contar();
  }
</script>

<p><a href="#/treinos">‹ Treinos</a></p>
<h1>Equipamentos</h1>
<div class="seg">
  <button class:on={local === 'casa'} onclick={() => (local = 'casa')}>Casa</button>
  <button class:on={local === 'academia'} onclick={() => (local = 'academia')}>Academia</button>
</div>
<div class="card">
  <p class="small muted" style="margin-top:0">Marque o que você tem {local === 'casa' ? 'em casa' : 'na academia'}. O plano e o catálogo só sugerem exercícios que dá para fazer com isto. Peso corporal vale sempre.</p>
  {#each ['Casa', 'Academia'] as g}
    <h3>{g === 'Casa' ? 'Para casa' : 'Mais comuns em academia'}</h3>
    <ul class="list">
      {#each EQUIPMENT.filter((e) => e.grupo === g) as e}
        <li><label class="row" style="flex-wrap:nowrap"><input type="checkbox" style="width:auto" checked={eq[local].includes(e.id)} onchange={() => toggle(e.id)} /> {e.nome}</label></li>
      {/each}
    </ul>
  {/each}
  <p class="small muted">{contagem[local]} exercícios de força possíveis com estes equipamentos.</p>
  <div class="row between">
    <button type="button" onclick={restaurar}>Voltar ao padrão</button>
    {#if msg}<span class="small" style="color:var(--ok)">{msg}</span>{/if}
  </div>
</div>
