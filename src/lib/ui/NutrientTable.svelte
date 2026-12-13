<script lang="ts">
  import { fmt } from '../session.svelte';
  import { NUTRIENTS, NUTRIENT_GROUPS, type Coverage, type NutrientGroup, type Nutrients } from '../core/nutrients';
  import type { Food } from '../core/foods';

  /** Tabela completa de nutrientes, por grupo. Sem dado aparece como "—"; total parcial ganha a cobertura. */
  let { n, cob, food, aberto = false }: { n: Nutrients; cob?: Coverage; food?: Food; aberto?: boolean } = $props();

  const grupos = Object.entries(NUTRIENT_GROUPS) as [NutrientGroup, string][];
  const usda = $derived(new Set(food?.usda?.chaves ?? []));
  const sub = new Set(['satur', 'mono', 'poli', 'trans', 'ala', 'epaDha']);
</script>

{#each grupos as [g, titulo]}
  <details open={aberto || g === 'macro'}>
    <summary class="small"><strong>{titulo}</strong></summary>
    <table class="nt">
      <tbody>
        {#each NUTRIENTS.filter((x) => x.grupo === g) as x}
          {@const v = n[x.key]}
          {@const c = cob?.[x.key]}
          <tr class:sub={sub.has(x.key)}>
            <td>{x.nome}{#if usda.has(x.key)}<sup title="Valor de alimento equivalente da USDA">*</sup>{/if}</td>
            <td class="num">
              {#if v == null || c === 0}<span class="muted">—</span>
              {:else}{fmt(v, x.dec)} <span class="muted">{x.un}</span>{/if}
              {#if c != null && c > 0 && c < 0.9}<span class="pill warn" title="Parte do que foi comido não tem dado deste nutriente">{Math.round(c * 100)}% c/ dado</span>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
{/each}
{#if food?.usda}
  <p class="small muted">* Nutriente que a TACO não publica, estimado pelo equivalente da USDA SR28 "{food.usda.nome}", ajustado pela umidade.</p>
{/if}
<p class="small muted" style="margin-bottom:0">— = sem dado na tabela (não quer dizer zero). Biotina, iodo, cromo e molibdênio só aparecem em alimentos cadastrados pelo rótulo.</p>

<style>
  details { margin: 6px 0; }
  summary { cursor: pointer; padding: 4px 0; }
  .nt td { padding: 4px 2px; font-size: 0.85rem; }
  .nt tr.sub td:first-child { padding-left: 14px; color: var(--muted); }
  .nt .pill { margin-left: 4px; }
</style>
