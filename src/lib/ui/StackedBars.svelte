<script lang="ts">
  /** Barras empilhadas por dia (ex.: estágios do sono), com linha da média do total. */
  interface Part { label: string; color: string }
  let { parts, days, unit = 'h', height = 200, decimals = 1 }: {
    parts: Part[]; days: { x: string; v: (number | null | undefined)[] }[]; unit?: string; height?: number; decimals?: number;
  } = $props();

  const W = 640, P = { l: 40, r: 10, t: 10, b: 22 };
  const rows = $derived(days.filter((d) => d.v.some((v) => v)));
  const total = (d: { v: (number | null | undefined)[] }) => d.v.reduce<number>((a, b) => a + (b ?? 0), 0);
  const max = $derived(Math.max(1, ...rows.map(total)) * 1.08);
  const n = $derived(days.length);
  const bw = $derived((W - P.l - P.r) / Math.max(1, n));
  const index = $derived(new Map(days.map((d, i) => [d.x, i])));
  const sy = (v: number) => P.t + (1 - v / max) * (height - P.t - P.b);
  const media = $derived(rows.length ? rows.reduce((a, d) => a + total(d), 0) / rows.length : 0);
  const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: decimals });
  const ticks = $derived([0, max / 2 / 1.08, max / 1.08]);
  const fmtX = (x: string) => x.slice(8, 10) + '/' + x.slice(5, 7);
</script>

{#if rows.length}
  <svg viewBox="0 0 {W} {height}" width="100%" role="img" aria-label={parts.map((p) => p.label).join(', ')}>
    {#each ticks as t}
      <line x1={P.l} x2={W - P.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
      <text x={P.l - 6} y={sy(t) + 4} text-anchor="end" font-size="11" fill="var(--muted)">{fmt(t)}</text>
    {/each}
    <text x={P.l} y={height - 6} font-size="11" fill="var(--muted)">{fmtX(days[0].x)}</text>
    <text x={W - P.r} y={height - 6} font-size="11" fill="var(--muted)" text-anchor="end">{fmtX(days[n - 1].x)}</text>
    {#each rows as d (d.x)}
      {@const i = index.get(d.x) ?? 0}
      {@const x = P.l + i * bw + Math.min(1, bw * 0.15)}
      {@const w = Math.max(1, bw - Math.min(2, bw * 0.3))}
      <g>
        <title>{fmtX(d.x)}: {parts.map((p, k) => `${p.label} ${fmt(d.v[k] ?? 0)} ${unit}`).join(' · ')}</title>
        {#each parts as p, k}
          {@const below = d.v.slice(0, k).reduce<number>((a, b) => a + (b ?? 0), 0)}
          {#if d.v[k]}
            <rect x={x} width={w} y={sy(below + d.v[k]!)} height={Math.max(0, sy(below) - sy(below + d.v[k]!))} fill={p.color} stroke="var(--card)" stroke-width={bw > 6 ? 1 : 0} />
          {/if}
        {/each}
        <rect x={P.l + i * bw} width={bw} y={P.t} height={height - P.t - P.b} fill="transparent" />
      </g>
    {/each}
    <line x1={P.l} x2={W - P.r} y1={sy(media)} y2={sy(media)} stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="6 4" opacity="0.8" />
    <text x={W - P.r - 4} y={sy(media) - 5} text-anchor="end" font-size="12" font-weight="600" fill="var(--ink)" stroke="var(--card)" stroke-width="3" paint-order="stroke">média total {fmt(media)} {unit}</text>
  </svg>
  <div class="row small muted">
    {#each parts as p}<span><span class="swatch" style="background:{p.color}"></span>{p.label}</span>{/each}
  </div>
{:else}
  <p class="muted small">Sem dados no período.</p>
{/if}
