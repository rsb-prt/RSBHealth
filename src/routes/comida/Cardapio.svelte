<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../../lib/session.svelte';
  import { activeFoods, allFoods, generateWeekMenu, getMenu, saveMenu } from '../../lib/repo';
  import { addDays, formatBR, today, weekStart, weekday, WEEKDAYS } from '../../lib/core/dates';
  import { dayTotals, roleOf, type MenuItem, type WeekMenu } from '../../lib/core/menuPlan';
  import { scale } from '../../lib/core/nutrients';
  import type { Food } from '../../lib/core/foods';

  const profile = session.profile!;
  const estaSemana = weekStart(today());
  let semana = $state(estaSemana);
  let menu = $state<WeekMenu | null | undefined>(undefined);
  let faltam = $state<string[]>([]);
  let ativos = $state<Food[]>([]);
  let foods = $state<Map<string, Food>>(new Map());
  let gerando = $state(false);
  let aberto = $state<string | null>(today());

  async function load() {
    menu = undefined;
    faltam = [];
    menu = (await getMenu(profile.id, semana)) ?? null;
  }
  onMount(async () => {
    [ativos, foods] = await Promise.all([activeFoods(profile.id), allFoods().then((l) => new Map(l.map((f) => [f.id, f])))]);
    await load();
  });

  async function gerar() {
    if (menu && !confirm('Gerar de novo substitui o cardápio desta semana. Continuar?')) return;
    gerando = true;
    const r = await generateWeekMenu(profile, semana);
    gerando = false;
    faltam = r.faltam;
    if (r.menu) menu = r.menu;
  }
  async function salvar() { if (menu) await saveMenu($state.snapshot(menu)); }
  function gramas(it: MenuItem, g: number) {
    const f = foods.get(it.foodId);
    if (!f || !(g > 0)) return;
    it.gramas = g;
    if (it.porcoes && f.porcaoPadrao) it.porcoes = Math.round((g / f.porcaoPadrao) * 100) / 100;
    it.n = scale(f.per100, g);
    salvar();
  }
  function trocar(it: MenuItem, foodId: string) {
    const f = foods.get(foodId);
    if (!f) return;
    Object.assign(it, { tipo: 'alimento', refId: f.id, foodId: f.id, nome: f.nome, porcoes: undefined, n: scale(f.per100, it.gramas) });
    salvar();
  }
  const opcoes = (it: MenuItem) => {
    const f = foods.get(it.foodId);
    if (!f || it.tipo === 'receita') return [];
    const papel = roleOf(f);
    return ativos.filter((x) => x.fonte !== 'Receita' && x.id !== f.id && roleOf(x) === papel);
  };
  const pct = (v: number | null | undefined, alvo: number) => (alvo ? Math.round(((v ?? 0) / alvo) * 100) : 0);
</script>

<h1>Cardápio da semana</h1>
<div class="tabs">
  <button class:on={semana === estaSemana} onclick={() => { semana = estaSemana; load(); }}>Esta semana</button>
  <button class:on={semana === addDays(estaSemana, 7)} onclick={() => { semana = addDays(estaSemana, 7); load(); }}>Próxima</button>
</div>

{#if menu === undefined}
  <p class="muted small">Carregando…</p>
{:else}
  <div class="card">
    {#if menu}
      <p class="small" style="margin-top:0">Meta usada: <strong>{fmt(menu.alvo.kcal)} kcal</strong> · proteína {fmt(menu.alvo.prot)} g · carboidrato até {fmt(menu.alvo.carb)} g · gordura {fmt(menu.alvo.gord)} g por dia.</p>
    {:else}
      <p class="small" style="margin-top:0">Monta 7 dias de café, almoço, lanche e jantar com os seus alimentos ativos e as receitas ativas, na sua meta calórica: proteína alta, carboidrato baixo (jantar sem amido), gordura completando. Gramas em múltiplos de 5, para a balança.</p>
    {/if}
    {#if faltam.length}<p class="notice small">Faltam na sua lista de alimentos ativos: {faltam.join(', ')}. Marque alguns em <a href="#/alimentos">Alimentos</a>.</p>{/if}
    <div class="row">
      <button class="primary" type="button" onclick={gerar} disabled={gerando}>{gerando ? 'Gerando…' : menu ? 'Gerar de novo' : 'Gerar cardápio'}</button>
      {#if menu}<a class="btn" href="#/alimentos/compras">Lista de compras</a>{/if}
    </div>
  </div>

  {#if menu}
    {#each menu.dias as d}
      {@const t = dayTotals(d)}
      <div class="card">
        <button type="button" class="link" style="width:100%;color:inherit;padding:0" onclick={() => (aberto = aberto === d.data ? null : d.data)}>
          <span class="row between" style="width:100%">
            <strong>{WEEKDAYS[weekday(d.data)]} {formatBR(d.data)}</strong>
            <span class="small muted">{fmt(t.kcal)} kcal · P {fmt(t.prot)} · C {fmt(t.carb)} · G {fmt(t.gord)}</span>
          </span>
        </button>
        {#if aberto === d.data}
          <p class="small muted">{pct(t.kcal, menu.alvo.kcal)}% das kcal · {pct(t.prot, menu.alvo.prot)}% da proteína · fibra {fmt(t.fibra)} g</p>
          {#each d.refeicoes as m}
            <h3>{m.refeicao}</h3>
            <ul class="list">
              {#each m.itens as it, i}
                {@const ops = opcoes(it)}
                <li class="row" style="flex-wrap:nowrap">
                  <span class="grow small">
                    {#if it.tipo === 'receita'}<a href={'#/alimentos/receita/' + it.refId}>{it.nome}</a> <span class="pill ok">{fmt(it.porcoes, 2)} porção</span>{:else}{it.nome}{/if}
                    <br /><span class="muted">{fmt(it.n.kcal)} kcal · P {fmt(it.n.prot, 1)} g</span>
                    {#if ops.length}
                      <br /><select style="font-size:14px;padding:4px;margin-top:2px" aria-label="Trocar por" onchange={(e) => trocar(it, (e.target as HTMLSelectElement).value)}>
                        <option value="">Trocar por…</option>
                        {#each ops as o}<option value={o.id}>{o.nome}</option>{/each}
                      </select>
                    {/if}
                  </span>
                  <input type="number" min="5" step="5" style="width:80px" value={it.gramas} onchange={(e) => gramas(it, Number((e.target as HTMLInputElement).value))} aria-label="Gramas" /><span class="small muted">g</span>
                  <button type="button" class="link" aria-label="Remover" onclick={() => { m.itens.splice(i, 1); salvar(); }}>✕</button>
                </li>
              {/each}
            </ul>
          {/each}
        {/if}
      </div>
    {/each}
    <p class="small muted">No diário, cada refeição prevista aparece com um botão para registrar como planejado.</p>
  {/if}
{/if}
