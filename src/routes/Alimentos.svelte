<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../lib/session.svelte';
  import { allFoods, foodPrefs, saveCustomFood, setFoodStatus } from '../lib/repo';
  import { effectiveStatus, grupoSimples, matches, type Food, type FoodPref, type FoodStatus } from '../lib/core/foods';
  import { addDays, formatBR, today } from '../lib/core/dates';
  import { emptyNutrients, NUTRIENT_KEYS, NUTRIENT_LABELS, type Nutrients } from '../lib/core/nutrients';

  const profile = session.profile!;
  const hoje = today();
  let foods = $state<Food[]>([]);
  let prefs = $state<Map<string, FoodPref>>(new Map());
  let aba = $state<'lista' | 'escolher' | 'excluidos' | 'novo'>('lista');
  let busca = $state('');
  let grupo = $state('Todos');
  let pausaDias = $state(14);

  async function load() {
    foods = (await allFoods()).sort((a, b) => a.nome.localeCompare(b.nome));
    prefs = new Map((await foodPrefs(profile.id)).map((p) => [p.foodId, p]));
    if (!prefs.size && aba === 'lista') aba = 'escolher';
  }
  onMount(load);

  const status = (f: Food) => effectiveStatus(prefs.get(f.id), hoje);
  const grupos = $derived(['Todos', ...new Set(foods.map((f) => grupoSimples(f.grupo)))]);
  const filtrados = $derived(foods.filter((f) => (grupo === 'Todos' || grupoSimples(f.grupo) === grupo) && matches(f, busca)));
  const minha = $derived(filtrados.filter((f) => { const s = status(f); return s === 'ativo' || s === 'pausado'; }));
  const catalogo = $derived(filtrados.filter((f) => status(f) !== 'excluido'));
  const excluidos = $derived(foods.filter((f) => status(f) === 'excluido'));

  async function set(f: Food, s: FoodStatus | null, ate?: string) {
    await setFoodStatus(profile.id, f.id, s, ate);
    prefs = new Map((await foodPrefs(profile.id)).map((p) => [p.foodId, p]));
  }

  // Novo alimento por rótulo (valores por 100 g)
  let novo = $state({ nome: '', grupo: 'Outros alimentos industrializados', porcao: 100, porcaoPadrao: null as number | null, n: emptyNutrients() as Nutrients });
  let msg = $state('');
  async function salvarNovo(e: Event) {
    e.preventDefault();
    if (!novo.nome.trim() || !novo.porcao) return;
    // Rótulo traz valores por porção: converte para 100 g.
    const per100 = {} as Nutrients;
    for (const k of NUTRIENT_KEYS) per100[k] = novo.n[k] == null ? null : Math.round(((novo.n[k] as number) * 100 / novo.porcao) * 100) / 100;
    const id = await saveCustomFood({ nome: novo.nome.trim(), grupo: novo.grupo, fonte: 'Rótulo', porcaoPadrao: novo.porcaoPadrao ?? undefined, per100 });
    await setFoodStatus(profile.id, id, 'ativo');
    msg = `"${novo.nome}" salvo e marcado na sua lista.`;
    novo = { nome: '', grupo: novo.grupo, porcao: 100, porcaoPadrao: null, n: emptyNutrients() };
    await load();
  }
</script>

<h1>Alimentos</h1>
<div class="tabs">
  <button class:on={aba === 'lista'} onclick={() => (aba = 'lista')}>Minha lista</button>
  <button class:on={aba === 'escolher'} onclick={() => (aba = 'escolher')}>Escolher</button>
  <button class:on={aba === 'excluidos'} onclick={() => (aba = 'excluidos')}>Excluídos ({excluidos.length})</button>
  <button class:on={aba === 'novo'} onclick={() => (aba = 'novo')}>Novo (rótulo)</button>
</div>

{#if aba === 'lista' || aba === 'escolher'}
  <div class="row" style="margin-bottom:10px">
    <input class="grow" type="search" bind:value={busca} placeholder="Buscar (ex.: frango peito)" style="width:auto; flex:1" />
    <select bind:value={grupo} style="width:auto">{#each grupos as g}<option>{g}</option>{/each}</select>
  </div>
{/if}

{#if aba === 'lista'}
  <div class="card">
    <p class="small muted" style="margin-top:0">Ativos entram nas buscas do diário e, depois, no cardápio. Pausar tira o alimento por um tempo; excluir tira de vez (o histórico continua).</p>
    <div class="row small muted" style="margin-bottom:6px">Pausar por <input type="number" min="1" bind:value={pausaDias} style="width:70px" /> dias</div>
    <ul class="list">
      {#each minha as f (f.id)}
        {@const s = status(f)}
        {@const p = prefs.get(f.id)}
        <li class="row">
          <input type="checkbox" checked={s === 'ativo'} onchange={(e) => set(f, (e.target as HTMLInputElement).checked ? 'ativo' : 'pausado', addDays(hoje, pausaDias))} aria-label="Ativo" />
          <span class="grow small">{f.nome}
            <br /><span class="muted">{fmt(f.per100.kcal)} kcal · P {fmt(f.per100.prot, 1)} · C {fmt(f.per100.carb, 1)} · G {fmt(f.per100.gord, 1)} por 100 g</span>
            {#if s === 'pausado'}<br /><span class="pill warn">pausado{p?.pausadoAte ? ' até ' + formatBR(p.pausadoAte) : ''}</span>{/if}
          </span>
          <button class="link" onclick={() => set(f, 'excluido')}>Excluir</button>
        </li>
      {:else}
        <li class="muted small">Nenhum alimento na sua lista{busca ? ' com essa busca' : ''}.</li>
      {/each}
    </ul>
  </div>
{:else if aba === 'escolher'}
  <div class="card">
    <p class="small muted" style="margin-top:0">Marque os alimentos que você come. Tabela TACO (NEPA/Unicamp, 4ª ed.), valores por 100 g. {catalogo.length} alimentos{busca || grupo !== 'Todos' ? ' com esse filtro' : ''}.</p>
    <ul class="list longa">
      {#each catalogo as f (f.id)}
        {@const s = status(f)}
        <li class="row">
          <input type="checkbox" checked={s === 'ativo' || s === 'pausado'} onchange={(e) => set(f, (e.target as HTMLInputElement).checked ? 'ativo' : null)} aria-label="Na minha lista" />
          <span class="grow small">{f.nome}<br /><span class="muted">{grupoSimples(f.grupo)} · {fmt(f.per100.kcal)} kcal · P {fmt(f.per100.prot, 1)} g · C {fmt(f.per100.carb, 1)} g</span></span>
          {#if f.fonte !== 'TACO'}<span class="pill">{f.fonte}</span>{/if}
        </li>
      {/each}
    </ul>
  </div>
{:else if aba === 'excluidos'}
  <div class="card">
    <ul class="list">
      {#each excluidos as f (f.id)}
        <li class="row between"><span class="small">{f.nome}</span><button onclick={() => set(f, 'ativo')}>Restaurar</button></li>
      {:else}
        <li class="muted small">Nenhum alimento excluído.</li>
      {/each}
    </ul>
  </div>
{:else}
  <form class="card" onsubmit={salvarNovo}>
    <h2>Novo alimento pelo rótulo</h2>
    <p class="small muted" style="margin-top:0">Digite os valores da tabela nutricional para a porção indicada no rótulo. O app converte para 100 g.</p>
    <label>Nome<input bind:value={novo.nome} placeholder="Ex.: Whey isolado marca X" required /></label>
    <div class="grid2" style="margin-top:8px">
      <label>Porção do rótulo (g)<input type="number" step="any" bind:value={novo.porcao} /></label>
      <label>Porção que você costuma usar (g)<input type="number" step="any" bind:value={novo.porcaoPadrao} /></label>
      {#each NUTRIENT_KEYS as k}
        <label>{NUTRIENT_LABELS[k]}<input type="number" step="any" bind:value={novo.n[k]} /></label>
      {/each}
    </div>
    {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
    <button class="primary" style="margin-top:10px">Salvar</button>
  </form>
{/if}

<style>
  /* Lista longa (~600 itens): o navegador só desenha o que está na tela. */
  .longa li { content-visibility: auto; contain-intrinsic-size: auto 52px; }
</style>
