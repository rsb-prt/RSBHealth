<script lang="ts">
  import { fmt } from '../session.svelte';
  let { label, value, target, unit = 'g' }: { label: string; value: number; target: number; unit?: string } = $props();
  const pct = $derived(target > 0 ? Math.min(100, (value / target) * 100) : 0);
</script>

<div style="margin-bottom:8px">
  <div class="row between small"><span>{label}</span><span class="muted">{fmt(value)} / {fmt(target)} {unit}</span></div>
  <div class="progress" class:over={value > target * 1.05}><div style="width:{pct}%"></div></div>
</div>
