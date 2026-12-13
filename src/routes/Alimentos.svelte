<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../lib/session.svelte';
  import { allFoods, foodPrefs, saveCustomFood, setFoodStatus } from '../lib/repo';
  import { effectiveStatus, grupoSimples, matches, type Food, type FoodPref, type FoodStatus } from '../lib/core/foods';
  import { addDays, formatBR, today } from '../lib/core/dates';
  import { LABEL_KEYS, NUTRIENT_KEYS, NUTRIENT_LABELS, type NutrientKey, type Nutrients } from '../lib/core/nutrients';
  import NutrientTable from '../lib/ui/NutrientTable.svelte';

  const profile = session.profile!;
  const hoje = today();
  let foods = $state<Food[]>([]);
  let prefs = $state<Map<string, FoodPref>>(new Map());
  let aba = $state<'lista' | 'escolher' | 'excluidos' | 'novo'>('lista');
  let busca = $state('');
  let grupo = $state('Todos');
  let pausaDias = $state(14);
  /** Alimento com a tabela de nutrientes aberta. */
  let aberto = $state<string | null>(null);
  const toggle = (id: string) => (aberto = aberto === id ? null : id);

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

  // Novo alimento por rótulo (valores da porção; o app converte para 100 g). Campo vazio = sem dado.
  const vazio = () => Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null])) as Record<NutrientKey, number | null>;
  const EXTRAS = NUTRIENT_KEYS.filter((k) => !LABEL_KEYS.includes(k) && k !== 'n3');
  let novo = $state({ nome: '', grupo: 'Outros alimentos industrializados', porcao: 100, porcaoPadrao: null as number | null, n: vazio() });
  let msg = $state('');
  async function salvarNovo(e: Event) {
    e.preventDefault();
    if (!novo.nome.trim() || !novo.porcao) return;
    const per100 = { kcal: null, prot: null, gord: null, carb: null } as Nutrients;
    for (const k of NUTRIENT_KEYS) {
      const v = novo.n[k];
      if (v == null || (v as unknown) === '') continue;
      per100[k] = Math.round(((v as number) * 100 / novo.porcao) * 1000) / 1000;
    }
    // Ômega-3 total = ALA + EPA/DHA, quando o rótulo traz algum deles.
    if (per100.ala != null || per100.epaDha != null) per100.n3 = (per100.ala ?? 0) + (per100.epaDha ?? 0);
    const id = await saveCustomFood({ nome: novo.nome.trim(), grupo: novo.grupo, fonte: 'Rótulo', porcaoPadrao: novo.porcaoPadrao ?? undefined, per100 });
    await setFoodStatus(profile.id, id, 'ativo');
    msg = `"${novo.nome}" salvo e marcado na sua lista.`;
    novo = { nome: '', grupo: novo.grupo, porcao: 100, porcaoPadrao: null, n: vazio() };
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
    <p class="small muted" style="margin-top:0">Toque no nome para ver todos os nutrientes. Ativos entram nas buscas do diário e, depois, no cardápio. Pausar tira o alimento por um tempo; excluir tira de vez (o histórico continua).</p>
    <div class="row small muted" style="margin-bottom:6px">Pausar por <input type="number" min="1" bind:value={pausaDias} style="width:70px" /> dias</div>
    <ul class="list">
      {#each minha as f (f.id)}
        {@const s = status(f)}
        {@const p = prefs.get(f.id)}
        <li class="row">
          <input type="checkbox" checked={s === 'ativo'} onchange={(e) => set(f, (e.target as HTMLInputElement).checked ? 'ativo' : 'pausado', addDays(hoje, pausaDias))} aria-label="Ativo" />
          <span class="grow small"><button class="link nome" onclick={() => toggle(f.id)} aria-expanded={aberto === f.id}>{f.nome}</button>
            <br /><span class="muted">{fmt(f.per100.kcal)} kcal · P {fmt(f.per100.prot, 1)} · C {fmt(f.per100.carb, 1)} · G {fmt(f.per100.gord, 1)} por 100 g</span>
            {#if s === 'pausado'}<br /><span class="pill warn">pausado{p?.pausadoAte ? ' até ' + formatBR(p.pausadoAte) : ''}</span>{/if}
          </span>
          <button class="link" onclick={() => set(f, 'excluido')}>Excluir</button>
          {#if aberto === f.id}<div class="detalhe"><NutrientTable n={f.per100} cob={f.cob} food={f} /></div>{/if}
        </li>
      {:else}
        <li class="muted small">Nenhum alimento na sua lista{busca ? ' com essa busca' : ''}.</li>
      {/each}
    </ul>
  </div>
{:else if aba === 'escolher'}
  <div class="card">
    <p class="small muted" style="margin-top:0">Marque os alimentos que você come. Toque no nome para ver todos os nutrientes. Tabela TACO (NEPA/Unicamp, 4ª ed.), valores por 100 g, completada pela USDA SR28 no que a TACO não traz. {catalogo.length} alimentos{busca || grupo !== 'Todos' ? ' com esse filtro' : ''}.</p>
    <ul class="list longa">
      {#each catalogo as f (f.id)}
        {@const s = status(f)}
        <li class="row">
          <input type="checkbox" checked={s === 'ativo' || s === 'pausado'} onchange={(e) => set(f, (e.target as HTMLInputElement).checked ? 'ativo' : null)} aria-label="Na minha lista" />
          <span class="grow small"><button class="link nome" onclick={() => toggle(f.id)} aria-expanded={aberto === f.id}>{f.nome}</button><br /><span class="muted">{grupoSimples(f.grupo)} · {fmt(f.per100.kcal)} kcal · P {fmt(f.per100.prot, 1)} g · C {fmt(f.per100.carb, 1)} g</span></span>
          {#if f.fonte !== 'TACO'}<span class="pill">{f.fonte}</span>{/if}
          {#if aberto === f.id}<div class="detalhe"><NutrientTable n={f.per100} cob={f.cob} food={f} /></div>{/if}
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
      {#each LABEL_KEYS as k}
        <label>{NUTRIENT_LABELS[k]}<input type="number" step="any" bind:value={novo.n[k]} required={k === 'kcal'} /></label>
      {/each}
    </div>
    <details style="margin-top:10px">
      <summary class="small">Mais nutrientes (opcional: vitaminas, minerais, ômegas)</summary>
      <p class="small muted">Preencha só o que o rótulo traz; campo vazio fica como "sem dado". Serve também para suplementos (ex.: porção = 1 cápsula, em gramas).</p>
      <div class="grid2">
        {#each EXTRAS as k}
          <label>{NUTRIENT_LABELS[k]}<input type="number" step="any" bind:value={novo.n[k]} /></label>
        {/each}
      </div>
    </details>
    {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
    <button class="primary" style="margin-top:10px">Salvar</button>
  </form>
{/if}

<style>
  /* Lista longa (~600 itens): o navegador só desenha o que está na tela. */
  .longa li { content-visibility: auto; contain-intrinsic-size: auto 52px; }
  .nome { padding: 0; text-align: left; font-size: inherit; color: var(--ink); }
  .detalhe { flex-basis: 100%; padding: 4px 0 0 30px; }
</style>
