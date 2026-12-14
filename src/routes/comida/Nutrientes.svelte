<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../../lib/session.svelte';
  import { nutrientReport, setFoodStatus, suggestionPool, type NutrientReport } from '../../lib/repo';
  import { NUTRIENT_INFO, type NutrientKey } from '../../lib/core/nutrients';
  import { MIN_COBERTURA, type DriResult, type DriStatus } from '../../lib/core/dri';
  import { suggestFor, topContributors, type Candidate, type Suggestion } from '../../lib/core/suggest';
  import { formatBR } from '../../lib/core/dates';

  const profile = session.profile!;
  let janela = $state(14);
  let rep = $state<NutrientReport | null>(null);
  let pool = $state<Candidate[]>([]);
  let carregando = $state(true);
  let msg = $state('');

  async function load() {
    carregando = true;
    [rep, pool] = await Promise.all([nutrientReport(profile, janela), suggestionPool(profile.id)]);
    carregando = false;
  }
  onMount(load);

  const info = (k: DriResult['key']) => (k === 'cl' ? { nome: 'Cloreto (estimado)', un: 'mg', dec: 0 } : NUTRIENT_INFO[k]);
  const STATUS: Record<DriStatus, { txt: string; cls: string }> = {
    baixo: { txt: 'em falta', cls: 'bad' }, atencao: { txt: 'abaixo', cls: 'warn' }, ok: { txt: 'ok', cls: 'ok' },
    excesso: { txt: 'em excesso', cls: 'bad' }, semdado: { txt: 'sem dados', cls: '' }
  };
  const res = $derived(rep?.resultados ?? []);
  const falta = $derived(res.filter((r) => r.status === 'baixo' || r.status === 'atencao').sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)));
  const excesso = $derived(res.filter((r) => r.status === 'excesso'));
  const semDado = $derived(res.filter((r) => r.status === 'semdado'));

  /** Em excesso: a sugestão não pode trazer muito disso numa porção. */
  const evitar = $derived.by(() => {
    const e: Partial<Record<NutrientKey, number>> = {};
    for (const r of excesso) {
      if (r.key === 'na' || r.key === 'cl') e.na = 400;
      else if (r.key === 'satur') e.satur = 5;
      else if (r.key === 'trans') e.trans = 0.3;
      else if (r.ul) e[r.key] = r.ul / 3;
    }
    return e;
  });

  function sugestoes(r: DriResult): Suggestion[] {
    if (r.key === 'cl' || !r.alvo) return [];
    return suggestFor(r.key, r.alvo, pool, { evitar, limite: 3 });
  }
  const ORIGEM = { lista: 'Na sua lista', receita: 'Receitas da casa', catalogo: 'Outros alimentos' } as const;

  async function incluir(s: Suggestion) {
    await setFoodStatus(profile.id, s.food.id, 'ativo');
    pool = await suggestionPool(profile.id);
    msg = `"${s.food.nome}" entrou na sua lista.`;
  }
  const val = (r: DriResult) => `${fmt(r.valor, info(r.key).dec)} ${info(r.key).un}`;
</script>

<h1>Nutrientes</h1>
<p class="small muted" style="margin-top:-6px">Média do que você comeu comparada com as DRIs (Dietary Reference Intakes, IOM/National Academies) para o seu sexo e idade.</p>

<div class="seg">
  {#each [7, 14, 30] as d}<button class:on={janela === d} onclick={() => { janela = d; load(); }}>{d} dias</button>{/each}
</div>

{#if carregando}
  <p class="muted small">Calculando…</p>
{:else if rep && !rep.dias.length}
  <div class="card"><p class="small" style="margin:0">Nenhum dia com registro nos últimos {janela} dias. Registre as refeições no Diário e marque o dia como completo.</p></div>
{:else if rep && !rep.resultados}
  <div class="card"><p class="small" style="margin:0">As DRIs do app cobrem a partir de 14 anos.</p></div>
{:else if rep}
  <div class="card small">
    Média de <strong>{rep.dias.length} {rep.dias.length === 1 ? 'dia' : 'dias'}</strong> {rep.soCompletos ? 'marcados como completos' : 'com registro (nenhum marcado como completo)'}, de {formatBR(rep.dias[0])} a {formatBR(rep.dias.at(-1)!)}.
    {profile.sexo === 'M' ? 'Homem' : 'Mulher'}, {rep.idade} anos{rep.peso ? `, ${fmt(rep.peso, 1)} kg` : ''}; {fmt(rep.media.kcal)} kcal/dia.
    {#if !rep.soCompletos}<p class="notice" style="margin:8px 0 0">Dias incompletos puxam a média para baixo. Marque "Registro do dia completo" no Diário.</p>{/if}
  </div>

  <div class="kv" style="margin-bottom:12px">
    <div><div class="k">Em falta ou abaixo</div><div class="v" style="color:var(--bad)">{falta.length}</div></div>
    <div><div class="k">Em excesso</div><div class="v" style="color:var(--warn)">{excesso.length}</div></div>
    <div><div class="k">Ok</div><div class="v" style="color:var(--ok)">{res.filter((r) => r.status === 'ok').length}</div></div>
    <div><div class="k">Sem dados suficientes</div><div class="v muted">{semDado.length}</div></div>
  </div>
  {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}

  {#each excesso as r (r.key)}
    {@const top = r.key === 'cl' ? [] : topContributors(r.key, rep.logs)}
    {@const lim = Math.min(r.ul ?? Infinity, r.max ?? Infinity)}
    <div class="card">
      <div class="row between"><h2 style="margin:0">{info(r.key).nome}</h2><span class="pill bad">em excesso</span></div>
      <p class="small">{val(r)}/dia; limite {fmt(lim, info(r.key).dec)} {info(r.key).un}{r.ul && lim === r.ul ? ' (UL)' : ''}. {r.nota ?? ''}</p>
      {#if top.length}
        <p class="small muted" style="margin-bottom:4px">O que mais pesou no período:</p>
        <ul class="list small">{#each top as c}<li>{c.nome} <span class="muted">· {Math.round(c.fracao * 100)}% do total</span></li>{/each}</ul>
      {/if}
    </div>
  {/each}

  {#each falta as r (r.key)}
    {@const sug = sugestoes(r)}
    <div class="card">
      <div class="row between"><h2 style="margin:0">{info(r.key).nome}</h2><span class="pill {STATUS[r.status].cls}">{STATUS[r.status].txt}</span></div>
      <div class="progress" style="margin:8px 0 4px"><div style="width:{Math.min(100, (r.pct ?? 0) * 100)}%; background:var(--{r.status === 'baixo' ? 'bad' : 'warn'})"></div></div>
      <p class="small" style="margin-top:0">{val(r)} de {fmt(r.alvo, info(r.key).dec)} {info(r.key).un}/dia ({Math.round((r.pct ?? 0) * 100)}%, {r.tipo}).
        {#if r.cob < 0.95}<span class="muted">Só {Math.round(r.cob * 100)}% do que foi comido tem esse dado: o valor real pode ser maior.</span>{/if}
        {#if r.tipo === 'AI'}<span class="muted">AI é a ingestão adequada; abaixo dela não dá para afirmar deficiência.</span>{/if}
        {#if r.nota}<span class="muted">{r.nota}</span>{/if}
      </p>
      {#if sug.length}
        {#each ['lista', 'receita', 'catalogo'] as const as o}
          {@const grupo = sug.filter((s) => s.origem === o)}
          {#if grupo.length}
            <h3>{ORIGEM[o]}</h3>
            <ul class="list">
              {#each grupo as s (s.food.id)}
                <li class="row between small" style="flex-wrap:nowrap; padding:6px 0">
                  <span class="grow">{s.food.nome}<br /><span class="muted">{fmt(s.gramas)} g: {fmt(s.quantidade, info(r.key).dec)} {info(r.key).un} ({Math.round(s.fracao * 100)}% da meta) · {fmt(s.kcal)} kcal</span></span>
                  {#if o === 'catalogo'}<button onclick={() => incluir(s)}>+ lista</button>{/if}
                </li>
              {/each}
            </ul>
          {/if}
        {/each}
      {:else}
        <p class="small muted" style="margin-bottom:0">Nenhum alimento com dado suficiente para sugerir.</p>
      {/if}
    </div>
  {/each}

  <div class="card">
    <h2>Todos</h2>
    <table>
      <thead><tr><th>Nutriente</th><th class="num">Média/dia</th><th class="num">Referência</th><th></th></tr></thead>
      <tbody>
        {#each res as r (r.key)}
          <tr>
            <td class="small">{info(r.key).nome}</td>
            <td class="num small">{r.valor == null ? '—' : val(r)}{#if r.valor != null && r.cob < 0.95}<br /><span class="muted">{Math.round(r.cob * 100)}% c/ dado</span>{/if}</td>
            <td class="num small">
              {#if r.alvo}{fmt(r.alvo, info(r.key).dec)} <span class="muted">{r.tipo}</span>{/if}
              {#if r.max}{r.alvo ? ' · ' : ''}máx. {fmt(r.max, info(r.key).dec)}{/if}
              {#if r.ul}<br /><span class="muted">UL {fmt(r.ul, info(r.key).dec)}</span>{/if}
            </td>
            <td><span class="pill {STATUS[r.status].cls}">{STATUS[r.status].txt}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="small muted">"Sem dados" = menos de {Math.round(MIN_COBERTURA * 100)}% do que foi comido tem o nutriente nas tabelas. Biotina, iodo, cromo e molibdênio só aparecem com alimentos cadastrados pelo rótulo; o iodo vem sobretudo do sal iodado.</p>
    <p class="small muted" style="margin-bottom:0">Referências para não gestantes. Carboidrato fica de fora (o plano é low carb por escolha). Ferramenta de acompanhamento, não substitui nutricionista ou médico.</p>
  </div>
{/if}
