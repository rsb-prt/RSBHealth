<script lang="ts">
  import { onMount } from 'svelte';
  import { registerSW } from 'virtual:pwa-register';
  import { session, router } from './lib/session.svelte';
  import { ensureFoodsSeeded } from './lib/repo';
  import Perfis from './routes/Perfis.svelte';
  import Hoje from './routes/Hoje.svelte';
  import Diario from './routes/Diario.svelte';
  import Comida from './routes/Comida.svelte';
  import Dados from './routes/Dados.svelte';
  import Mais from './routes/Mais.svelte';
  import Exames from './routes/Exames.svelte';
  import Rotina from './routes/Rotina.svelte';
  import Ajustes from './routes/Ajustes.svelte';
  import Treinos from './routes/Treinos.svelte';
  import Google from './routes/Google.svelte';
  import { autoSync } from './lib/driveSync';

  let ready = $state(false);
  let erro = $state('');

  onMount(async () => {
    registerSW({ immediate: true });
    try {
      await ensureFoodsSeeded();
      await session.load();
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    }
    ready = true;
  });

  const tabs = [
    { path: '/hoje', label: 'Hoje', icon: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
    { path: '/diario', label: 'Diário', icon: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h4' },
    { path: '/alimentos', label: 'Alimentos', icon: 'M12 21c-4 0-7-3-7-8 0-3 2-6 5-6 1 0 1.5.5 2 .5S13 7 14 7c3 0 5 3 5 6 0 5-3 8-7 8zM12 7c0-2 1-4 3-4' },
    { path: '/treinos', label: 'Treinos', icon: 'M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11' },
    { path: '/dados', label: 'Dados', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    { path: '/mais', label: 'Mais', icon: 'M5 12h.01M12 12h.01M19 12h.01' }
  ];
  // Sincroniza em silêncio ao sair do app (se já houver permissão do Google nesta sessão).
  onMount(() => {
    const f = () => { if (document.visibilityState === 'hidden' && session.profile) autoSync(session.profile); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  });
  const current = $derived('/' + router.path.split('/')[1]);
  const active = (p: string) => current === p || (p === '/mais' && ['/exames', '/rotina', '/ajustes', '/google'].includes(current));
</script>

{#if !ready}
  <main><p class="muted">Carregando…</p></main>
{:else if erro}
  <main><div class="error">Erro ao abrir o banco local: {erro}</div></main>
{:else if !session.profile}
  <main><Perfis /></main>
{:else}
  <main>
    {#key session.profile.id}
      {#if current === '/hoje'}<Hoje />
      {:else if current === '/diario'}<Diario />
      {:else if current === '/alimentos'}<Comida />
      {:else if current === '/dados'}<Dados />
      {:else if current === '/treinos'}<Treinos />
      {:else if current === '/exames'}<Exames />
      {:else if current === '/rotina'}<Rotina />
      {:else if current === '/ajustes'}<Ajustes />
      {:else if current === '/google'}<Google />
      {:else}<Mais />
      {/if}
    {/key}
  </main>
  <nav class="bottom">
    {#each tabs as t}
      <a href={'#' + t.path} class:on={active(t.path)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={t.icon} /></svg>
        {t.label}
      </a>
    {/each}
  </nav>
{/if}
