<script lang="ts">
  import { onMount } from 'svelte';
  import { session } from '../../lib/session.svelte';
  import { addManualItem, buildShopping, clearBought, deleteShoppingItem, getMenu, saveShoppingItem, shoppingList } from '../../lib/repo';
  import { addDays, formatBR, today, weekStart } from '../../lib/core/dates';
  import { fmtQty, type ShoppingItem } from '../../lib/core/shopping';

  const estaSemana = weekStart(today());
  let semana = $state(estaSemana);
  let itens = $state<ShoppingItem[]>([]);
  let perfis = $state<string[]>([session.profile!.id]);
  let comCardapio = $state<Set<string>>(new Set());
  let nome = $state('');
  let qtd = $state('');
  let msg = $state('');

  async function load() { itens = await shoppingList(); }
  async function verCardapios() {
    const ok = await Promise.all(session.profiles.map(async (p) => ((await getMenu(p.id, semana)) ? p.id : null)));
    comCardapio = new Set(ok.filter((x): x is string => !!x));
  }
  onMount(async () => { await Promise.all([load(), verCardapios()]); });

  async function montar() {
    const ids = perfis.filter((p) => comCardapio.has(p));
    if (!ids.length) return (msg = 'Nenhum dos perfis escolhidos tem cardápio nesta semana.');
    const n = await buildShopping(semana, ids);
    msg = `${n} itens do cardápio da semana de ${formatBR(semana)}.`;
    await load();
  }
  async function marcar(i: ShoppingItem) { await saveShoppingItem({ ...$state.snapshot(i), comprado: !i.comprado }); await load(); }
  async function incluir(e: Event) {
    e.preventDefault();
    if (!nome.trim()) return;
    await addManualItem(nome.trim(), qtd.trim());
    nome = ''; qtd = '';
    await load();
  }
  async function limpar() { await clearBought(); await load(); }
  const texto = () => {
    const faltam = itens.filter((i) => !i.comprado);
    return grupos(faltam).map(([g, l]) => `${g}\n` + l.map((i) => `- ${i.nome}${fmtQty(i) ? ' — ' + fmtQty(i) : ''}`).join('\n')).join('\n\n');
  };
  async function compartilhar() {
    const t = texto();
    if (navigator.share) await navigator.share({ title: 'Lista de compras', text: t }).catch(() => {});
    else { await navigator.clipboard.writeText(t); msg = 'Lista copiada.'; }
  }
  function grupos(l: ShoppingItem[]): [string, ShoppingItem[]][] {
    const m = new Map<string, ShoppingItem[]>();
    for (const i of [...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))) m.set(i.categoria, [...(m.get(i.categoria) ?? []), i]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }
  const pendentes = $derived(itens.filter((i) => !i.comprado).length);
</script>

<h1>Lista de compras</h1>
<p class="small muted" style="margin-top:-6px">Compartilhada pela casa: todos os perfis deste aparelho veem a mesma lista.</p>

<div class="card">
  <h2>Montar pelos cardápios</h2>
  <div class="tabs">
    <button class:on={semana === estaSemana} onclick={() => { semana = estaSemana; verCardapios(); }}>Esta semana</button>
    <button class:on={semana === addDays(estaSemana, 7)} onclick={() => { semana = addDays(estaSemana, 7); verCardapios(); }}>Próxima</button>
  </div>
  {#each session.profiles as p}
    <label class="row" style="color:var(--ink)">
      <input type="checkbox" style="width:auto" checked={perfis.includes(p.id)} onchange={() => (perfis = perfis.includes(p.id) ? perfis.filter((x) => x !== p.id) : [...perfis, p.id])} />
      {p.nome} {#if !comCardapio.has(p.id)}<span class="small muted">(sem cardápio nesta semana)</span>{/if}
    </label>
  {/each}
  <button class="primary" type="button" style="margin-top:8px" onclick={montar}>Montar lista</button>
  <p class="small muted">Soma as gramas de todos os dias, abre as receitas nos ingredientes e arredonda para cima. Itens que você incluiu à mão ficam; o que já foi marcado como comprado continua marcado. Os nomes são os da tabela TACO (alguns vêm "cozido" ou "grelhado": compre o equivalente cru).</p>
  {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
</div>

<form class="card row" style="flex-wrap:nowrap" onsubmit={incluir}>
  <input class="grow" style="width:auto" bind:value={nome} placeholder="Incluir item (ex.: café)" />
  <input style="width:110px" bind:value={qtd} placeholder="Qtd." />
  <button>+</button>
</form>

<div class="card">
  <div class="row between">
    <strong>{pendentes} a comprar</strong>
    <div class="row">
      <button type="button" onclick={compartilhar} disabled={!pendentes}>Compartilhar</button>
      <button type="button" onclick={limpar} disabled={pendentes === itens.length}>Limpar comprados</button>
    </div>
  </div>
  {#each grupos(itens) as [g, lista]}
    <h3>{g}</h3>
    <ul class="list">
      {#each lista as i (i.id)}
        <li class="row" style="flex-wrap:nowrap">
          <input type="checkbox" style="width:auto" checked={i.comprado} onchange={() => marcar(i)} aria-label="Comprado" />
          <span class="grow small" style={i.comprado ? 'text-decoration:line-through;color:var(--muted)' : ''}>{i.nome}</span>
          <span class="small muted">{fmtQty(i)}</span>
          <button type="button" class="link" aria-label="Remover" onclick={async () => { await deleteShoppingItem(i.id); load(); }}>✕</button>
        </li>
      {/each}
    </ul>
  {/each}
  {#if !itens.length}<p class="small muted">Lista vazia.</p>{/if}
</div>
