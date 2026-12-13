<script lang="ts">
  import { router } from '../lib/session.svelte';
  import Alimentos from './Alimentos.svelte';
  import Receitas from './comida/Receitas.svelte';
  import ReceitaEditor from './comida/ReceitaEditor.svelte';
  import Cardapio from './comida/Cardapio.svelte';
  import Compras from './comida/Compras.svelte';
  import Nutrientes from './comida/Nutrientes.svelte';

  const parts = $derived(router.path.split('/').slice(2)); // [] | ['receitas'] | ['receita', id] | ['cardapio'] | ['compras']
  const sec = $derived(parts[0] === 'receita' ? 'receitas' : parts[0] ?? '');
</script>

<div class="seg">
  <a class="segl" class:on={sec === ''} href="#/alimentos">Alimentos</a>
  <a class="segl" class:on={sec === 'receitas'} href="#/alimentos/receitas">Receitas</a>
  <a class="segl" class:on={sec === 'cardapio'} href="#/alimentos/cardapio">Cardápio</a>
  <a class="segl" class:on={sec === 'compras'} href="#/alimentos/compras">Compras</a>
  <a class="segl" class:on={sec === 'nutrientes'} href="#/alimentos/nutrientes">Nutrientes</a>
</div>

{#if parts[0] === 'receita' && parts[1]}
  {#key parts[1]}<ReceitaEditor id={parts[1]} />{/key}
{:else if sec === 'receitas'}<Receitas />
{:else if sec === 'cardapio'}<Cardapio />
{:else if sec === 'compras'}<Compras />
{:else if sec === 'nutrientes'}<Nutrientes />
{:else}<Alimentos />
{/if}

<style>
  .segl { flex: 1; text-align: center; padding: 8px 4px; border-radius: 8px; color: var(--ink); text-decoration: none; font-size: 0.85rem; }
  .segl.on { background: var(--card); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.12); }
</style>
