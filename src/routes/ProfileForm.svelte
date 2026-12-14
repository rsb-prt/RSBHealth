<script lang="ts">
  import type { Profile } from '../lib/db';
  import { defaultMacros } from '../lib/core/macros';
  type Editable = Omit<Profile, 'id' | 'senha' | 'criadoEm'>;
  let { value = $bindable() }: { value: Editable } = $props();
  /** Troca de sexo: a gordura mínima acompanha o padrão do novo sexo, se ainda estava no padrão do anterior. */
  function trocouSexo() {
    const antes = defaultMacros(value.sexo === 'F' ? 'M' : 'F');
    if (value.macros.fatMinPerKg === antes.fatMinPerKg) value.macros.fatMinPerKg = defaultMacros(value.sexo).fatMinPerKg;
  }
</script>

<div class="grid2">
  <label class="grow" style="grid-column: span 2">Nome<input bind:value={value.nome} required /></label>
  <label>Sexo (para as fórmulas)
    <select bind:value={value.sexo} onchange={trocouSexo}><option value="M">Masculino</option><option value="F">Feminino</option></select>
  </label>
  <label>Nascimento<input type="date" bind:value={value.nascimento} /></label>
  <label>Altura (cm)<input type="number" inputmode="decimal" bind:value={value.alturaCm} /></label>
  <label>Fator de atividade
    <select bind:value={value.fatorAtividade}>
      <option value={1.2}>1,2 · sedentário</option>
      <option value={1.375}>1,375 · leve</option>
      <option value={1.5}>1,5 · moderado (força 4x/sem)</option>
      <option value={1.55}>1,55 · moderado alto</option>
      <option value={1.725}>1,725 · muito ativo</option>
    </select>
  </label>
  <label>Ritmo de perda (% do peso/semana)<input type="number" step="0.1" min="0" max="1" bind:value={value.ritmoPct} /></label>
  <label>Janela do cálculo (dias)<input type="number" min="14" max="28" bind:value={value.janelaDias} /></label>
  <label>Proteína (g/kg)<input type="number" step="0.1" bind:value={value.macros.protPerKg} /></label>
  <label>Carboidrato (g/dia)<input type="number" step="5" bind:value={value.macros.carbG} /></label>
  <label>Gordura mínima (g/kg)<input type="number" step="0.1" bind:value={value.macros.fatMinPerKg} /></label>
</div>
{#if value.sexo === 'F'}
  <p class="small muted">Perfil feminino: metabolismo basal e meta mínima (1.200 kcal) próprios para mulheres, DRIs femininas (ferro 18 mg até 50 anos, cálcio 1.200 mg após os 50…), gordura mínima de 0,8 g/kg, faixas de % de gordura e cintura femininas e plano de treino com ênfase em glúteos e ilustrações com figura feminina.</p>
{/if}
