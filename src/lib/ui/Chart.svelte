<script lang="ts">
  /** Gráfico de linha simples em SVG, sem dependências. */
  interface Serie { label: string; points: { x: string; y: number | null }[]; color?: string; dots?: boolean; line?: boolean; avg?: boolean }
  let { series, band = null, height = 180, unit = '', decimals = 1 }: {
    series: Serie[]; band?: { min: number | null; max: number | null } | null; height?: number; unit?: string; decimals?: number;
  } = $props();

  const W = 640, P = { l: 44, r: 10, t: 10, b: 22 };
  const xs = $derived([...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort());
  const ys = $derived(series.flatMap((s) => s.points.map((p) => p.y)).filter((y): y is number => y != null));
  const range = $derived.by(() => {
    const vals = [...ys];
    if (band?.min != null) vals.push(band.min);
    if (band?.max != null) vals.push(band.max);
    if (!vals.length) return { lo: 0, hi: 1 };
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.05 || 1;
    return { lo: lo - pad, hi: hi + pad };
  });
  const toTime = (x: string) => new Date(x + 'T12:00:00').getTime();
  const tRange = $derived(xs.length ? { a: toTime(xs[0]), b: toTime(xs[xs.length - 1]) } : { a: 0, b: 1 });
  const sx = (x: string) => P.l + ((toTime(x) - tRange.a) / Math.max(1, tRange.b - tRange.a)) * (W - P.l - P.r);
  const sy = (y: number) => P.t + (1 - (y - range.lo) / (range.hi - range.lo)) * (height - P.t - P.b);
  const ticks = $derived([0, 0.5, 1].map((f) => range.lo + f * (range.hi - range.lo)));
  function path(s: Serie) {
    let d = '', pen = false;
    for (const p of s.points) {
      if (p.y == null) continue;
      d += (pen ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p.y).toFixed(1);
      pen = true;
    }
    return d;
  }
  const fmtY = (y: number) => y.toLocaleString('pt-BR', { maximumFractionDigits: decimals });
  /** Média do período por série (só as que pedem avg), com a posição do rótulo ajustada para não sobrepor. */
  const medias = $derived.by(() => {
    const out: { color: string; v: number; y: number; ly: number }[] = [];
    for (const s of series) {
      if (!s.avg) continue;
      const v = s.points.map((p) => p.y).filter((y): y is number => y != null);
      if (!v.length) continue;
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      const y = sy(m);
      // Rótulo acima da linha; abaixo se estiver colado no topo.
      let ly = y - 5 < P.t + 11 ? y + 14 : y - 5;
      for (const o of out) if (Math.abs(o.ly - ly) < 13) ly = o.ly <= ly ? o.ly + 14 : o.ly - 14;
      out.push({ color: s.color ?? 'var(--accent)', v: m, y, ly });
    }
    return out;
  });
  const fmtX = (x: string) => x.slice(8, 10) + '/' + x.slice(5, 7) + (xs.length && xs[0].slice(0, 4) !== xs[xs.length - 1].slice(0, 4) ? '/' + x.slice(2, 4) : '');
</script>

{#if ys.length}
  <svg viewBox="0 0 {W} {height}" width="100%" role="img" aria-label={series.map((s) => s.label).join(', ')}>
    {#if band && (band.min != null || band.max != null)}
      {@const y1 = sy(band.max ?? range.hi)}
      {@const y2 = sy(band.min ?? range.lo)}
      <rect x={P.l} y={y1} width={W - P.l - P.r} height={Math.max(0, y2 - y1)} fill="var(--accent-soft)" opacity="0.6" />
    {/if}
    {#each ticks as t}
      <line x1={P.l} x2={W - P.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
      <text x={P.l - 6} y={sy(t) + 4} text-anchor="end" font-size="11" fill="var(--muted)">{fmtY(t)}</text>
    {/each}
    {#if xs.length}
      <text x={P.l} y={height - 6} font-size="11" fill="var(--muted)">{fmtX(xs[0])}</text>
      <text x={W - P.r} y={height - 6} font-size="11" fill="var(--muted)" text-anchor="end">{fmtX(xs[xs.length - 1])}</text>
    {/if}
    {#each series as s}
      {#if s.line !== false}
        <path d={path(s)} fill="none" stroke={s.color ?? 'var(--accent)'} stroke-width="2.2" stroke-linejoin="round" />
      {/if}
      {#if s.dots}
        {#each s.points as p}
          {#if p.y != null}<circle cx={sx(p.x)} cy={sy(p.y)} r="2.6" fill={s.color ?? 'var(--accent)'} opacity="0.55"><title>{fmtX(p.x)}: {p.y.toLocaleString('pt-BR')} {unit}</title></circle>{/if}
        {/each}
      {/if}
    {/each}
    {#each medias as m}
      <line x1={P.l} x2={W - P.r} y1={m.y} y2={m.y} stroke={m.color} stroke-width="1.4" stroke-dasharray="6 4" opacity="0.9" />
      <text x={W - P.r - 4} y={m.ly} text-anchor="end" font-size="12" font-weight="600" fill={m.color} stroke="var(--card, #fff)" stroke-width="3" paint-order="stroke">média {fmtY(m.v)}{unit ? ' ' + unit : ''}</text>
    {/each}
  </svg>
  {#if series.length > 1}
    <div class="row small muted">
      {#each series as s}<span><span style="color:{s.color ?? 'var(--accent)'}">●</span> {s.label}</span>{/each}
    </div>
  {/if}
{:else}
  <p class="muted small">Sem dados no período.</p>
{/if}
