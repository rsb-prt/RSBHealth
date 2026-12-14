<script lang="ts">
  import { onMount } from 'svelte';
  import { cycle, drawFrame, type Figure } from '../core/figures';
  /** Ilustração própria (figura feminina) em SVG, animando entre a posição inicial e a final. */
  let { fig, nome, size = 96, parado = false }: { fig: Figure; nome: string; size?: number; parado?: boolean } = $props();
  let el: SVGSVGElement;

  onMount(() => {
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ciclo = (fig.ciclo ?? 2.6) * 1000;
    let visivel = true, raf = 0, ultimo = -1, t0 = performance.now();
    const desenha = (t: number) => { if (t !== ultimo) { el.innerHTML = drawFrame(fig, t); ultimo = t; } };
    desenha(0);
    if (parado) return;
    const passo = (agora: number) => {
      raf = requestAnimationFrame(passo);
      if (!visivel) return;
      const fase = (agora - t0) / ciclo;
      // Sem animação contínua para quem pede menos movimento: alterna as duas posições.
      desenha(reduz ? (fase % 1 < 0.5 ? 0 : 1) : Math.round(cycle(fase) * 40) / 40);
    };
    raf = requestAnimationFrame(passo);
    const io = new IntersectionObserver(([e]) => (visivel = e.isIntersecting));
    io.observe(el);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  });
</script>

<svg bind:this={el} class="fig" viewBox="0 0 200 150" width={size} height={Math.round(size * 0.75)} role="img" aria-label={'Movimento: ' + nome}></svg>

<style>
  .fig { flex: none; border-radius: 8px; background: #fff; border: 1px solid var(--line); display: block; }
</style>
