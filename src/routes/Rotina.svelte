<script lang="ts">
  import { onMount } from 'svelte';
  import { session, download } from '../lib/session.svelte';
  import { deleteBlock, routine, saveBlock } from '../lib/repo';
  import { uid } from '../lib/db';
  import { buildIcs, overlaps, type RoutineBlock } from '../lib/core/ics';
  import { today, WEEKDAYS } from '../lib/core/dates';

  const profile = session.profile!;
  let blocos = $state<RoutineBlock[]>([]);
  let editando = $state<RoutineBlock | null>(null);
  const CATS: RoutineBlock['categoria'][] = ['Treino', 'Estudo', 'Medição', 'Refeição', 'Compras', 'Outro'];

  async function load() {
    blocos = (await routine(profile.id)).sort((a, b) => (a.dias[0] ?? 9) - (b.dias[0] ?? 9) || a.inicio.localeCompare(b.inicio));
  }
  onMount(load);

  const conflitos = $derived(overlaps(blocos));

  function novo() {
    editando = { id: uid(), titulo: '', categoria: 'Estudo', dias: [], inicio: '19:00', duracaoMin: 60, alarmeMin: 10, ativo: true };
  }
  async function salvar(e: Event) {
    e.preventDefault();
    if (!editando || !editando.titulo.trim() || !editando.dias.length) return;
    const { profileId: _, ...b } = $state.snapshot(editando) as RoutineBlock & { profileId?: string };
    await saveBlock(profile.id, b);
    editando = null;
    await load();
  }
  function toggleDia(d: number) {
    if (!editando) return;
    editando.dias = editando.dias.includes(d) ? editando.dias.filter((x) => x !== d) : [...editando.dias, d].sort();
  }
  async function alternar(b: RoutineBlock) {
    const { profileId: _, ...x } = $state.snapshot(b) as RoutineBlock & { profileId?: string };
    await saveBlock(profile.id, { ...x, ativo: !b.ativo });
    await load();
  }
  function baixarIcs() {
    const ics = buildIcs($state.snapshot(blocos) as RoutineBlock[], { from: today(), calName: 'Health App' });
    download('health-app-rotina.ics', ics, 'text/calendar');
  }
</script>

<h1>Rotina</h1>

<div class="card">
  <h2>Calendário do iPhone</h2>
  <p class="small muted" style="margin-top:0">
    Baixe o arquivo e abra no iPhone (Compartilhar › Calendário). Crie antes um calendário separado chamado “Health App” e importe nele:
    a cada mudança, apague esse calendário e importe de novo, sem duplicar eventos. Os títulos são genéricos; nenhum dado de saúde vai para a agenda.
  </p>
  <button class="primary" onclick={baixarIcs}>Baixar rotina (.ics)</button>
</div>

{#if conflitos.length}
  <div class="notice">
    {#each conflitos as [a, b, d]}<div>{WEEKDAYS[d]}: “{a.titulo}” e “{b.titulo}” se sobrepõem.</div>{/each}
  </div>
{/if}

{#if editando}
  <form class="card" onsubmit={salvar}>
    <h2>{blocos.some((b) => b.id === editando!.id) ? 'Editar bloco' : 'Novo bloco'}</h2>
    <div class="grid2">
      <label style="grid-column: span 2">Título<input bind:value={editando.titulo} required placeholder="Ex.: Estudo" /></label>
      <label>Categoria<select bind:value={editando.categoria}>{#each CATS as c}<option>{c}</option>{/each}</select></label>
      <label>Início<input type="time" bind:value={editando.inicio} /></label>
      <label>Duração (min)<input type="number" min="5" step="5" bind:value={editando.duracaoMin} /></label>
      <label>Alarme (min antes; vazio = sem)<input type="number" min="0" bind:value={editando.alarmeMin} /></label>
    </div>
    <div class="row" style="margin-top:10px">
      {#each WEEKDAYS as w, d}
        <button type="button" class:primary={editando.dias.includes(d)} onclick={() => toggleDia(d)}>{w}</button>
      {/each}
    </div>
    <div class="row" style="margin-top:12px">
      <button class="primary">Salvar</button>
      <button type="button" onclick={() => (editando = null)}>Cancelar</button>
      {#if blocos.some((b) => b.id === editando!.id)}
        <button type="button" class="danger" onclick={async () => { await deleteBlock(editando!.id); editando = null; load(); }}>Apagar</button>
      {/if}
    </div>
  </form>
{/if}

<div class="card">
  <div class="row between"><h2>Semana-modelo</h2><button onclick={novo}>Novo bloco</button></div>
  <ul class="list">
    {#each blocos as b (b.id)}
      <li class="row" style:opacity={b.ativo ? 1 : 0.5}>
        <input type="checkbox" checked={b.ativo} onchange={() => alternar(b)} aria-label="Ativo" />
        <span class="grow small"><strong>{b.titulo}</strong><br /><span class="muted">{b.dias.map((d) => WEEKDAYS[d]).join(', ')} · {b.inicio} · {b.duracaoMin} min{b.alarmeMin != null ? ' · alarme ' + b.alarmeMin + ' min antes' : ''}</span></span>
        <span class="pill">{b.categoria}</span>
        <button class="link" onclick={() => (editando = { ...b, dias: [...b.dias] })}>Editar</button>
      </li>
    {/each}
  </ul>
</div>
