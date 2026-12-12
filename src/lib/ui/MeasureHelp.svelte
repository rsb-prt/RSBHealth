<script lang="ts" module>
  // Só uma ajuda aberta por vez na página.
  let fecharAberta: (() => void) | null = null;
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { AJUDA_MEDIDAS, type CampoMedida } from '../core/measureHelp';
  import MeasureFigure from './MeasureFigure.svelte';

  /**
   * Botão "?" com uma explicação curta e uma ilustração de como fazer a medida.
   * Abre ao passar o mouse (desktop) ou ao tocar/clicar; fecha com Esc, tocando fora ou no ×.
   */
  let { campo }: { campo: CampoMedida } = $props();
  const ajuda = $derived(AJUDA_MEDIDAS[campo]);
  const id = 'ajuda-' + Math.random().toString(36).slice(2, 9);

  let aberto = $state(false);
  /** Aberto por clique/toque/teclado: não fecha quando o mouse sai. */
  let fixo = $state(false);
  let btn = $state<HTMLButtonElement>();
  let pop = $state<HTMLDivElement>();
  let pos = $state({ top: 0, left: 0, acima: false });
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Coloca o popover no <body>: dentro do <label>, um toque no texto focaria o campo e abriria o teclado. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  async function posicionar() {
    if (!btn || !pop) return;
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight, m = 8;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    let left = Math.min(Math.max(m, r.left + r.width / 2 - w / 2), vw - w - m);
    const acima = r.bottom + m + h > vh && r.top - m - h > 0;
    const top = acima ? r.top - h - m : Math.min(r.bottom + m, Math.max(m, vh - h - m));
    pos = { top, left, acima };
  }

  async function abrir(porClique: boolean) {
    clearTimeout(timer);
    if (fecharAberta && fecharAberta !== fechar) fecharAberta();
    fecharAberta = fechar;
    fixo = fixo || porClique;
    if (!aberto) {
      aberto = true;
      await tick();
      posicionar();
    }
  }

  function fechar() {
    clearTimeout(timer);
    aberto = false;
    fixo = false;
    if (fecharAberta === fechar) fecharAberta = null;
  }

  function clique(e: MouseEvent) {
    e.preventDefault(); // não deixa o <label> passar o foco para o campo
    if (aberto && fixo) fechar();
    else abrir(true);
  }

  // Hover só para mouse; no toque o clique cuida de abrir.
  const entrar = (e: PointerEvent) => { if (e.pointerType === 'mouse') abrir(false); };
  const sair = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || fixo) return;
    clearTimeout(timer);
    timer = setTimeout(fechar, 200);
  };

  $effect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop?.contains(t) && !btn?.contains(t)) fechar();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); btn?.focus(); }
    };
    const reposiciona = () => posicionar();
    document.addEventListener('pointerdown', fora, true);
    document.addEventListener('keydown', tecla);
    window.addEventListener('scroll', reposiciona, true);
    window.addEventListener('resize', reposiciona);
    return () => {
      document.removeEventListener('pointerdown', fora, true);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', reposiciona, true);
      window.removeEventListener('resize', reposiciona);
    };
  });

  $effect(() => () => { clearTimeout(timer); if (fecharAberta === fechar) fecharAberta = null; });
</script>

<button
  bind:this={btn}
  type="button"
  class="ajuda"
  aria-label={'Como medir: ' + ajuda.titulo}
  aria-expanded={aberto}
  aria-controls={id}
  onclick={clique}
  onpointerenter={entrar}
  onpointerleave={sair}
>?</button>

{#if aberto}
  <div
    use:portal
    bind:this={pop}
    {id}
    class="pop"
    role="dialog"
    tabindex="-1"
    aria-label={'Como medir: ' + ajuda.titulo}
    style="top:{pos.top}px;left:{pos.left}px"
    onpointerenter={entrar}
    onpointerleave={sair}
  >
    <button type="button" class="fechar" aria-label="Fechar" onclick={() => { fechar(); btn?.focus(); }}>×</button>
    <MeasureFigure {campo} />
    <div class="txt">
      <strong>{ajuda.titulo}</strong>
      <p>{ajuda.onde}</p>
      <ul>{#each ajuda.passos as p}<li>{p}</li>{/each}</ul>
    </div>
  </div>
{/if}

<style>
  .ajuda {
    display: inline-grid; place-items: center; width: 20px; height: 20px; min-height: 0; padding: 0; margin-left: 4px;
    border-radius: 50%; border: 1px solid var(--accent); background: var(--accent-soft); color: var(--accent);
    font-size: 0.75rem; font-weight: 700; line-height: 1; vertical-align: 1px; cursor: help;
    /* área de toque maior que o círculo */
    position: relative;
  }
  .ajuda::after { content: ''; position: absolute; inset: -10px; }
  .pop {
    position: fixed; z-index: 50; width: min(340px, calc(100vw - 16px)); max-height: calc(100vh - 16px); overflow: auto;
    display: flex; gap: 10px; align-items: flex-start;
    background: var(--card); color: var(--ink); border: 1px solid var(--line); border-radius: var(--radius);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.18); padding: 12px 12px 10px; font-size: 0.85rem; line-height: 1.35;
  }
  .txt { min-width: 0; }
  .txt strong { display: block; margin: 0 22px 4px 0; }
  .txt p { margin: 0 0 6px; }
  .txt ul { margin: 0; padding-left: 16px; color: var(--muted); }
  .txt li + li { margin-top: 3px; }
  .fechar {
    position: absolute; top: 4px; right: 4px; width: 28px; height: 28px; min-height: 0; padding: 0;
    border: none; background: none; color: var(--muted); font-size: 1.2rem; line-height: 1;
  }
</style>
