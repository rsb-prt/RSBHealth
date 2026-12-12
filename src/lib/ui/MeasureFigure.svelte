<script lang="ts">
  import type { CampoMedida } from '../core/measureHelp';
  /** Ilustração própria (SVG inline, funciona offline) de onde passar a fita ou como subir na balança. */
  let { campo }: { campo: CampoMedida } = $props();
</script>

<svg viewBox="0 0 120 200" width="108" height="180" aria-hidden="true" focusable="false">
  {#if campo === 'data'}
    <g transform="translate(10 50)">
      <rect x="0" y="8" width="100" height="86" rx="10" class="corpo" />
      <rect x="0" y="8" width="100" height="22" rx="10" class="fita-fill" />
      <rect x="0" y="22" width="100" height="8" class="fita-fill" />
      <rect x="22" y="0" width="8" height="18" rx="3" class="traco" />
      <rect x="70" y="0" width="8" height="18" rx="3" class="traco" />
      {#each [0, 1, 2, 3] as l}
        {#each [0, 1, 2, 3, 4, 5, 6] as c}
          <rect x={8 + c * 12.5} y={38 + l * 13} width="8" height="8" rx="2" class={c === 1 ? 'fita-fill' : 'ponto'} />
        {/each}
      {/each}
    </g>
    <text x="60" y="168" class="rotulo" text-anchor="middle">mesmo dia,</text>
    <text x="60" y="180" class="rotulo" text-anchor="middle">toda semana</text>
  {:else}
    <!-- Silhueta de frente -->
    <g class="corpo">
      <circle cx="60" cy="20" r="12" />
      <rect x="55" y="30" width="10" height="10" rx="3" />
      <path d="M40 40 Q60 35 80 40 L85 50 L78 90 Q80 104 82 120 L38 120 Q40 104 42 90 L35 50 Z" />
      {#if campo === 'gordura'}
        <!-- braços esticados para a frente/baixo segurando a alça -->
        <path d="M36 44 L27 47 L14 104 L22 107 L38 58 Z" />
        <path d="M84 44 L93 47 L106 104 L98 107 L82 58 Z" />
      {:else}
        <path d="M36 44 L28 47 L21 108 L29 110 L38 60 Z" />
        <path d="M84 44 L92 47 L99 108 L91 110 L82 60 Z" />
      {/if}
      <path d="M38 118 L59 118 L57 186 L45 186 Z" />
      <path d="M61 118 L82 118 L75 186 L63 186 Z" />
    </g>
    <circle cx="60" cy="102" r="1.6" class="ponto" />

    {#if campo === 'peitoral'}
      <circle cx="51" cy="60" r="1.5" class="ponto" />
      <circle cx="69" cy="60" r="1.5" class="ponto" />
      <ellipse cx="60" cy="60" rx="24.5" ry="3.2" class="fita" />
    {:else if campo === 'cintura'}
      <line x1="42" y1="78" x2="78" y2="78" class="guia" />
      <line x1="40" y1="112" x2="80" y2="112" class="guia" />
      <text x="2" y="80" class="rotulo">costela</text>
      <text x="2" y="114" class="rotulo">quadril</text>
      <ellipse cx="60" cy="92" rx="19.5" ry="3" class="fita" />
    {:else if campo === 'abdomen'}
      <ellipse cx="60" cy="102" rx="20.5" ry="3" class="fita" />
      <text x="88" y="105" class="rotulo">umbigo</text>
    {:else if campo === 'braco' || campo === 'bracoEsq'}
      <!-- A ilustração é de frente: o braço direito da pessoa fica à esquerda do desenho. -->
      <g transform={campo === 'braco' ? 'translate(120 0) scale(-1 1)' : ''}>
        <circle cx="88" cy="46" r="2" class="ponto" />
        <circle cx="96" cy="106" r="2" class="ponto" />
        <line x1="104" y1="46" x2="104" y2="106" class="guia" />
        <ellipse cx="91.5" cy="76" rx="6.5" ry="2" transform="rotate(-8 91.5 76)" class="fita" />
      </g>
      <text x={campo === 'braco' ? 8 : 106} y="79" class="rotulo">½</text>
      <text x={campo === 'braco' ? 2 : 118} y="134" text-anchor={campo === 'braco' ? 'start' : 'end'} class="rotulo">{campo === 'braco' ? 'direito' : 'esquerdo'}</text>
    {:else if campo === 'coxa' || campo === 'coxaEsq'}
      <!-- De frente: a perna direita da pessoa fica à esquerda do desenho. -->
      <g transform={campo === 'coxaEsq' ? 'translate(120 0) scale(-1 1)' : ''}>
        <line x1="34" y1="120" x2="34" y2="158" class="guia" />
        <circle cx="51" cy="158" r="2.2" class="ponto" />
        <ellipse cx="49" cy="139" rx="10.5" ry="2.6" class="fita" />
      </g>
      <text x={campo === 'coxa' ? 24 : 90} y="142" class="rotulo">½</text>
      <text x={campo === 'coxa' ? 2 : 118} y="172" text-anchor={campo === 'coxa' ? 'start' : 'end'} class="rotulo">{campo === 'coxa' ? 'direita' : 'esquerda'}</text>
    {:else if campo === 'peso' || campo === 'gordura'}
      <rect x="26" y="186" width="68" height="10" rx="3" class="fita-fill" />
      {#if campo === 'gordura'}
        <rect x="44" y="187" width="12" height="3" rx="1" class="ponto" />
        <rect x="64" y="187" width="12" height="3" rx="1" class="ponto" />
        <rect x="8" y="104" width="104" height="5" rx="2.5" class="fita-fill" />
      {/if}
    {/if}
  {/if}
</svg>

<style>
  svg { flex: none; color: var(--ink); }
  .corpo { fill: var(--line); }
  .ponto { fill: var(--muted); }
  .traco { fill: var(--muted); }
  .fita { fill: none; stroke: var(--accent); stroke-width: 2.4; }
  .fita-fill { fill: var(--accent); }
  .guia { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 3 2; }
  .rotulo { font-size: 9px; fill: var(--muted); font-family: inherit; }
</style>
