<script lang="ts">
  import { onMount } from 'svelte';
  import { router, fmt } from '../../lib/session.svelte';
  import { allFoods, deleteRecipe, getRecipe, saveRecipe } from '../../lib/repo';
  import { recipeNutrition, type Ingredient, type Recipe, type RecipeMeal } from '../../lib/core/recipes';
  import { matches, type Food } from '../../lib/core/foods';
  import NutrientTable from '../../lib/ui/NutrientTable.svelte';

  let { id }: { id: string } = $props();
  const REFEICOES: RecipeMeal[] = ['Café da manhã', 'Almoço', 'Lanche', 'Jantar', 'Ceia'];

  let r = $state<Omit<Recipe, 'id' | 'criadoEm'> & { id?: string; criadoEm?: string }>({ nome: '', refeicoes: ['Almoço', 'Jantar'], porcoes: 2, ingredientes: [], pesoProntoG: null, preparo: '', tempoMin: null, ativa: true });
  let foods = $state<Food[]>([]);
  let porId = $derived(new Map(foods.map((f) => [f.id, f])));
  let busca = $state('');
  let gramas = $state<number | null>(null);
  let escolhido = $state<Food | null>(null);
  let msg = $state('');
  let naoAchou = $state(false);

  onMount(async () => {
    foods = (await allFoods()).filter((f) => f.fonte !== 'Receita').sort((a, b) => a.nome.localeCompare(b.nome));
    if (id !== 'nova') {
      const x = await getRecipe(id);
      if (x) r = x; else naoAchou = true;
    }
  });

  const resultados = $derived(busca.trim().length >= 2 ? foods.filter((f) => matches(f, busca)).slice(0, 25) : []);
  const n = $derived(recipeNutrition(r, porId));

  function addIng(e: Event) {
    e.preventDefault();
    if (!escolhido || !gramas) return;
    r.ingredientes.push({ foodId: escolhido.id, nome: escolhido.nome, gramas } satisfies Ingredient);
    escolhido = null; gramas = null; busca = '';
  }
  function toggleRef(m: RecipeMeal) {
    r.refeicoes = r.refeicoes.includes(m) ? r.refeicoes.filter((x) => x !== m) : [...r.refeicoes, m];
  }
  async function salvar() {
    if (!r.nome.trim()) return (msg = 'Dê um nome à receita.');
    if (!r.ingredientes.length) return (msg = 'Inclua pelo menos um ingrediente.');
    const saved = await saveRecipe({ ...$state.snapshot(r), nome: r.nome.trim(), porcoes: Math.max(1, r.porcoes || 1) });
    msg = 'Receita salva.';
    if (id === 'nova') router.go('/alimentos/receita/' + saved.id);
    else r = saved;
  }
  async function apagar() {
    if (!r.id || !confirm('Apagar esta receita? O que já foi registrado no diário continua.')) return;
    await deleteRecipe(r.id);
    router.go('/alimentos/receitas');
  }
</script>

<p><a href="#/alimentos/receitas">‹ Receitas</a></p>
{#if naoAchou}
  <p class="error">Receita não encontrada.</p>
{:else}
  <h1>{id === 'nova' ? 'Nova receita' : 'Editar receita'}</h1>
  <div class="card">
    <label>Nome<input bind:value={r.nome} placeholder="Ex.: Frango com legumes" /></label>
    <div class="grid3" style="margin-top:8px">
      <label>Porções<input type="number" min="1" bind:value={r.porcoes} /></label>
      <label>Peso pronto (g)<input type="number" min="0" bind:value={r.pesoProntoG} placeholder={String(r.ingredientes.reduce((a, i) => a + i.gramas, 0))} /></label>
      <label>Tempo (min)<input type="number" min="0" bind:value={r.tempoMin} /></label>
    </div>
    <p class="small muted">Peso pronto: pese a panela depois de pronta (descontando a panela). Sem ele, vale a soma dos ingredientes; com ele, a porção em gramas no diário fica certa mesmo com água evaporada.</p>
    <div class="row small" style="gap:12px">
      {#each REFEICOES as m}<label class="row" style="gap:4px;color:var(--ink)"><input type="checkbox" style="width:auto" checked={r.refeicoes.includes(m)} onchange={() => toggleRef(m)} />{m}</label>{/each}
    </div>
    <label class="row" style="margin-top:8px;color:var(--ink)"><input type="checkbox" style="width:auto" bind:checked={r.ativa} /> Ativa (entra no cardápio)</label>
  </div>

  <div class="card">
    <h2>Ingredientes (crus, como vão para a panela)</h2>
    <ul class="list">
      {#each r.ingredientes as ing, i}
        <li class="row" style="flex-wrap:nowrap">
          <span class="grow small">{ing.nome}</span>
          <input type="number" min="1" style="width:84px" bind:value={ing.gramas} aria-label="Gramas" /><span class="small muted">g</span>
          <button type="button" class="link" aria-label="Remover" onclick={() => r.ingredientes.splice(i, 1)}>✕</button>
        </li>
      {/each}
    </ul>
    <form onsubmit={addIng} style="margin-top:8px">
      {#if escolhido}
        <div class="row" style="flex-wrap:nowrap">
          <strong class="grow small">{escolhido.nome}</strong>
          <input type="number" min="1" style="width:84px" bind:value={gramas} placeholder="g" aria-label="Gramas" />
          <button class="primary" disabled={!gramas}>Incluir</button>
          <button type="button" class="link" onclick={() => (escolhido = null)}>✕</button>
        </div>
      {:else}
        <input type="search" bind:value={busca} placeholder="Buscar ingrediente (ex.: peito frango cru)" />
        <ul class="list">
          {#each resultados as f (f.id)}
            <li class="row between" style="padding:6px 0"><span class="grow small">{f.nome}</span><button type="button" onclick={() => (escolhido = f)}>Escolher</button></li>
          {/each}
        </ul>
      {/if}
    </form>
  </div>

  <div class="card">
    <h2>Por porção ({fmt(n.pesoPorcao)} g)</h2>
    <div class="kv">
      <div><div class="k">Energia</div><div class="v">{fmt(n.porPorcao.kcal)} kcal</div></div>
      <div><div class="k">Proteína</div><div class="v">{fmt(n.porPorcao.prot, 1)} g</div></div>
      <div><div class="k">Carboidrato</div><div class="v">{fmt(n.porPorcao.carb, 1)} g</div></div>
      <div><div class="k">Gordura</div><div class="v">{fmt(n.porPorcao.gord, 1)} g</div></div>
      <div><div class="k">Fibra</div><div class="v">{fmt(n.porPorcao.fibra, 1)} g</div></div>
      <div><div class="k">Sódio</div><div class="v">{fmt(n.porPorcao.na)} mg</div></div>
    </div>
    {#if r.ingredientes.length}
      <details style="margin-top:8px">
        <summary class="small">Todos os nutrientes por porção</summary>
        <NutrientTable n={n.porPorcao} cob={n.cob} />
      </details>
    {/if}
  </div>

  <div class="card"><label>Modo de preparo<textarea rows="6" bind:value={r.preparo}></textarea></label></div>

  <div class="row between">
    <button class="primary" type="button" onclick={salvar}>Salvar</button>
    {#if r.id}<button class="danger" type="button" onclick={apagar}>Apagar</button>{/if}
  </div>
  {#if msg}<p class="small">{msg}</p>{/if}
{/if}
