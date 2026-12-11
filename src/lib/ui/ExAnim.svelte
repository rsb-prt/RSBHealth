<script lang="ts">
  import type { Exercise } from '../core/exercises';
  /** As duas fotos do exercício alternando (início e fim do movimento), só com CSS. */
  let { ex, size = 96, parado = false }: { ex: Pick<Exercise, 'fotos' | 'nome'>; size?: number; parado?: boolean } = $props();
  let erro = $state(false);
</script>

<div class="anim" class:parado style="width:{size}px;height:{Math.round(size * 0.75)}px" role="img" aria-label={'Movimento: ' + ex.nome}>
  {#if !ex.fotos.length}
    <span class="small muted">sem foto</span>
  {:else if erro}
    <span class="small muted">foto indisponível sem internet</span>
  {:else}
    {#each ex.fotos.slice(0, 2) as src, i}
      <img {src} alt="" loading="lazy" class:b={i === 1} onerror={() => (erro = true)} />
    {/each}
  {/if}
</div>

<style>
  .anim { position: relative; flex: none; border-radius: 8px; overflow: hidden; background: #fff; border: 1px solid var(--line); display: grid; place-items: center; text-align: center; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  img.b { animation: troca 1.6s steps(1, end) infinite; }
  .parado img.b { animation: none; opacity: 0; }
  @keyframes troca { 0% { opacity: 0; } 50% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { img.b { animation-duration: 3.2s; } }
</style>
