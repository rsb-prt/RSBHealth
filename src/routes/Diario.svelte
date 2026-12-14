<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../lib/session.svelte';
  import { activeFoods, getMenu, logPlannedMeal, addLog, allFoods, dayMeta, deleteLog, logsOn, setDayComplete, setFoodStatus, updateLogGrams, weeklyPlan, type DayPlan } from '../lib/repo';
  import { MEALS, type FoodLog, type Meal } from '../lib/db';
  import { addDays, formatBR, today, weekday, weekStart, WEEKDAYS } from '../lib/core/dates';
  import type { MenuMeal } from '../lib/core/menuPlan';
  import { matches, type Food } from '../lib/core/foods';
  import { scale, sum, sumKnown } from '../lib/core/nutrients';
  import NutrientTable from '../lib/ui/NutrientTable.svelte';
  import Progress from '../lib/ui/Progress.svelte';

  const profile = session.profile!;
  let data = $state(today());
  let logs = $state<FoodLog[]>([]);
  let completo = $state(false);
  let plan = $state<DayPlan | null>(null);
  let ativos = $state<Food[]>([]);
  let todos = $state<Food[]>([]);
  let previsto = $state<MenuMeal[]>([]);

  // Formulário de adição
  let refeicao = $state<Meal>(guessMeal());
  let busca = $state('');
  let catalogo = $state(false);
  let escolhido = $state<Food | null>(null);
  let gramas = $state<number | null>(null);

  function guessMeal(): Meal {
    const h = new Date().getHours();
    return h < 10 ? 'Café da manhã' : h < 15 ? 'Almoço' : h < 18 ? 'Lanche' : h < 22 ? 'Jantar' : 'Ceia';
  }

  async function load() {
    logs = await logsOn(profile.id, data);
    completo = (await dayMeta(profile.id, data))?.completo ?? false;
    plan = await weeklyPlan(profile, data);
    previsto = (await getMenu(profile.id, weekStart(data)))?.dias.find((d) => d.data === data)?.refeicoes.filter((r) => r.itens.length) ?? [];
  }
  async function registrarPrevisto(m: Meal) { await logPlannedMeal(profile.id, data, m); await load(); }

  onMount(async () => {
    ativos = await activeFoods(profile.id);
    await load();
  });

  const resultados = $derived.by(() => {
    const base = catalogo ? todos : ativos;
    return base.filter((f) => matches(f, busca)).slice(0, 40);
  });
  const total = $derived(sum(logs.map((l) => l.n)));
  const completoDia = $derived(sumKnown(logs.map((l) => ({ n: l.n, gramas: l.gramas, cob: l.cob }))));
  let verTodos = $state(false);
  const previa = $derived(escolhido && gramas ? scale(escolhido.per100, gramas) : null);

  async function abrirCatalogo() {
    if (!todos.length) todos = (await allFoods()).sort((a, b) => a.nome.localeCompare(b.nome));
    catalogo = true;
  }

  async function adicionar(e: Event) {
    e.preventDefault();
    if (!escolhido || !gramas || gramas <= 0) return;
    await addLog(profile.id, data, refeicao, escolhido, gramas);
    // Alimento usado fora da lista entra como ativo.
    if (catalogo && !ativos.some((f) => f.id === escolhido!.id)) {
      await setFoodStatus(profile.id, escolhido.id, 'ativo');
      ativos = await activeFoods(profile.id);
    }
    escolhido = null; gramas = null; busca = '';
    await load();
  }

  async function mudarDia(n: number) { data = addDays(data, n); await load(); }
  async function marcar() { await setDayComplete(profile.id, data, completo); }
  async function editar(l: FoodLog, ev: Event) {
    const g = Number((ev.target as HTMLInputElement).value);
    if (g > 0) { await updateLogGrams(l, g); await load(); }
  }
</script>

<div class="row between">
  <h1>Diário</h1>
  <div class="row">
    <button onclick={() => mudarDia(-1)} aria-label="Dia anterior">‹</button>
    <input type="date" bind:value={data} onchange={load} style="width:auto" />
    <button onclick={() => mudarDia(1)} aria-label="Próximo dia" disabled={data >= today()}>›</button>
  </div>
</div>
<p class="muted small" style="margin-top:-6px">{WEEKDAYS[weekday(data)]}, {formatBR(data)}</p>

{#if plan}
  <div class="card">
    <Progress label="Energia" value={total.kcal ?? 0} target={plan.target.kcal} unit="kcal" />
    <div class="grid3 small">
      <div>Proteína <strong>{fmt(total.prot)}</strong>/{fmt(plan.macros.prot)} g</div>
      <div>Carbo <strong>{fmt(total.carb)}</strong>/{fmt(plan.macros.carb)} g</div>
      <div>Gordura <strong>{fmt(total.gord)}</strong>/{fmt(plan.macros.gord)} g</div>
    </div>
    <label class="row" style="margin-top:10px; color:var(--ink)">
      <input type="checkbox" bind:checked={completo} onchange={marcar} />
      Registro do dia completo (só dias completos entram no cálculo do gasto)
    </label>
  </div>
{/if}

<form class="card" onsubmit={adicionar}>
  <h2>Adicionar</h2>
  <div class="grid2">
    <label>Refeição
      <select bind:value={refeicao}>{#each MEALS as m}<option>{m}</option>{/each}</select>
    </label>
    <label>Gramas (balança)
      <input type="number" inputmode="decimal" min="1" step="1" bind:value={gramas} placeholder="g" />
    </label>
  </div>
  {#if escolhido}
    <div class="row between" style="margin-top:10px">
      <strong class="grow">{escolhido.nome}</strong>
      <button type="button" class="link" onclick={() => (escolhido = null)}>trocar</button>
    </div>
    {#if previa}<p class="small muted">{fmt(previa.kcal)} kcal · P {fmt(previa.prot, 1)} · C {fmt(previa.carb, 1)} · G {fmt(previa.gord, 1)}</p>{/if}
    <button class="primary" disabled={!gramas}>Registrar</button>
  {:else}
    <label style="margin-top:10px">Alimento
      <input type="search" bind:value={busca} placeholder={catalogo ? 'Buscar em todos os alimentos' : 'Buscar na sua lista'} />
    </label>
    {#if !catalogo && !ativos.length}
      <p class="small muted">Sua lista está vazia. Escolha alimentos na aba Alimentos ou busque em todos.</p>
    {/if}
    <ul class="list">
      {#each resultados as f (f.id)}
        <li class="row between" style="padding:6px 0">
          <span class="grow small">{f.nome}</span>
          <span class="small muted">{fmt(f.per100.kcal)} kcal/100 g</span>
          <button type="button" onclick={() => { escolhido = f; gramas = f.porcaoPadrao ?? gramas; }}>Escolher</button>
        </li>
      {/each}
    </ul>
    {#if !catalogo}<button type="button" class="link" onclick={abrirCatalogo}>Buscar em todos os alimentos (TACO)</button>
    {:else}<button type="button" class="link" onclick={() => (catalogo = false)}>Só a minha lista</button>{/if}
  {/if}
</form>

{#if previsto.some((p) => !logs.some((l) => l.refeicao === p.refeicao))}
  <div class="card">
    <h2>Do cardápio</h2>
    <ul class="list">
      {#each previsto.filter((p) => !logs.some((l) => l.refeicao === p.refeicao)) as p}
        <li class="row between" style="flex-wrap:nowrap">
          <span class="small grow"><strong>{p.refeicao}</strong><br /><span class="muted">{p.itens.map((i) => `${i.nome.split(',')[0]} ${i.gramas} g`).join(' · ')}</span></span>
          <button type="button" onclick={() => registrarPrevisto(p.refeicao as Meal)}>Registrar</button>
        </li>
      {/each}
    </ul>
    <p class="small muted" style="margin-bottom:0">Registra como previsto; depois ajuste as gramas pela balança.</p>
  </div>
{/if}

{#each MEALS as m}
  {@const itens = logs.filter((l) => l.refeicao === m)}
  {#if itens.length}
    <div class="card">
      <div class="row between"><h2>{m}</h2><span class="small muted">{fmt(sum(itens.map((i) => i.n)).kcal)} kcal</span></div>
      <ul class="list">
        {#each itens as l (l.id)}
          <li class="row between">
            <span class="grow small">{l.nome}<br /><span class="muted">{fmt(l.n.kcal)} kcal · P {fmt(l.n.prot, 1)} g</span></span>
            <input type="number" value={l.gramas} min="1" style="width:84px" onchange={(e) => editar(l, e)} aria-label="Gramas" />
            <span class="small muted">g</span>
            <button class="link" onclick={async () => { await deleteLog(l.id); load(); }} aria-label="Remover">✕</button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
{/each}

{#if logs.length}
  <div class="card">
    <button class="link" style="padding:0" onclick={() => (verTodos = !verTodos)} aria-expanded={verTodos}>{verTodos ? '▾' : '▸'} Todos os nutrientes do dia</button>
    {#if verTodos}<NutrientTable n={completoDia.total} cob={completoDia.cob} />{/if}
  </div>
{/if}
