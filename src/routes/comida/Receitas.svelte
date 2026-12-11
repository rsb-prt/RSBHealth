<script lang="ts">
  import { onMount } from 'svelte';
  import { fmt } from '../../lib/session.svelte';
  import { allFoods, listRecipes, saveRecipe } from '../../lib/repo';
  import { recipeNutrition, type Recipe } from '../../lib/core/recipes';
  import type { Food } from '../../lib/core/foods';

  let receitas = $state<Recipe[]>([]);
  let foods = $state<Map<string, Food>>(new Map());
  onMount(async () => {
    [receitas, foods] = await Promise.all([listRecipes(), allFoods().then((l) => new Map(l.map((f) => [f.id, f])))]);
  });
  async function alternar(r: Recipe) {
    await saveRecipe({ ...$state.snapshot(r), ativa: !r.ativa });
    receitas = await listRecipes();
  }
</script>

<h1>Receitas</h1>
<p class="small muted" style="margin-top:-6px">Da casa toda (todos os perfis veem). Receitas ativas entram no cardápio e aparecem na busca do diário.</p>
<a class="btn primary" href="#/alimentos/receita/nova" style="margin-bottom:12px">+ Nova receita</a>
<div class="card">
  {#if receitas.length}
    <ul class="list">
      {#each receitas as r (r.id)}
        {@const n = recipeNutrition(r, foods)}
        <li class="row" style="flex-wrap:nowrap">
          <input type="checkbox" style="width:auto" checked={r.ativa} onchange={() => alternar(r)} aria-label="Ativa no cardápio" />
          <a class="grow" href={'#/alimentos/receita/' + r.id} style="color:inherit;text-decoration:none">
            <strong>{r.nome}</strong>{#if !r.ativa} <span class="pill">pausada</span>{/if}<br />
            <span class="small muted">{r.refeicoes.join(', ') || 'sem refeição'} · {r.porcoes} porções de {fmt(n.pesoPorcao)} g · por porção {fmt(n.porPorcao.kcal)} kcal, P {fmt(n.porPorcao.prot)} · C {fmt(n.porPorcao.carb)} · G {fmt(n.porPorcao.gord)}</span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="small muted">Nenhuma receita ainda. Cadastre as que você costuma fazer; o cardápio passa a usá-las em dias alternados.</p>
  {/if}
</div>
