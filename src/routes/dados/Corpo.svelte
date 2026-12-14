<script lang="ts">
  import type { SeriesDay } from '../../lib/repo';
  import type { Measurement } from '../../lib/db';
  import Chart from '../../lib/ui/Chart.svelte';
  import type { Sex } from '../../lib/core/energy';
  import { bodyRefs, riscoCintura } from '../../lib/core/bodyRefs';

  let { serie, meds, alturaCm, sexo = 'M' }: { serie: SeriesDay[]; meds: Measurement[]; alturaCm: number; sexo?: Sex } = $props();
  const refs = $derived(bodyRefs(sexo));

  const r1 = (v: number) => Math.round(v * 10) / 10;
  const pts = (f: (d: SeriesDay) => number | null | undefined) => serie.map((d) => ({ x: d.date, y: f(d) ?? null }));
  const has = (f: (d: SeriesDay) => number | null | undefined) => serie.some((d) => f(d) != null);
  const altura = (d: SeriesDay) => d.heightCm ?? alturaCm;

  // Massa magra e IMC: do Health quando vierem; senão calculados do peso, % de gordura e altura.
  const magra = (d: SeriesDay) => d.leanMass ?? (d.weight != null && d.fatPct != null ? r1(d.weight * (1 - d.fatPct / 100)) : null);
  const gorda = (d: SeriesDay) => (d.weight != null && d.fatPct != null ? r1((d.weight * d.fatPct) / 100) : null);
  const imc = (d: SeriesDay) => d.bmi ?? (d.weight != null ? r1(d.weight / (altura(d) / 100) ** 2) : null);
  const cintMan = $derived(new Map(meds.filter((m) => m.cinturaCm != null).map((m) => [m.data, m.cinturaCm!])));
  const cintura = (d: SeriesDay) => d.waistCm ?? cintMan.get(d.date) ?? null;
  const ultimaCintura = $derived([...serie].reverse().map(cintura).find((v) => v != null) ?? null);
  const quem = $derived(sexo === 'F' ? 'mulheres' : 'homens');
</script>

<div class="card"><h2>Gordura corporal (%)</h2><Chart unit="%" series={[{ label: '% gordura', points: pts((d) => d.fatPct), dots: true, avg: true }]} band={{ min: refs.gordura.min, max: refs.gordura.max }} />
  <p class="small muted">Faixa sombreada: {refs.gordura.min} a {refs.gordura.max}%, de "em forma" a "média" para {quem} (ACE).{#if sexo === 'F'} Mulheres têm mais gordura essencial (cerca de {refs.gordura.essencial}%); ficar perto disso pode afetar o ciclo menstrual e os ossos.{/if}</p>
</div>
<div class="card"><h2>Massa magra × massa gorda (kg)</h2>
  <Chart unit="kg" series={[
    { label: 'Massa magra', points: pts(magra), dots: true, avg: true },
    { label: 'Massa gorda', points: pts(gorda), dots: true, avg: true, color: 'var(--warn)' }
  ]} />
  <p class="small muted">Sem massa magra no Health, calculada como peso × (1 − % gordura).</p>
</div>
<div class="card"><h2>IMC</h2><Chart unit="" series={[{ label: 'IMC', points: pts(imc), dots: true, avg: true }]} band={{ min: 18.5, max: 24.9 }} />
  <p class="small muted">Faixa sombreada: 18,5 a 24,9. Em quem treina força, o IMC superestima a gordura; acompanhe junto com a % de gordura e a cintura.</p>
</div>
<div class="card"><h2>Cintura (cm)</h2>
  <Chart unit="cm" series={[{ label: 'Cintura', points: serie.map((d) => ({ x: d.date, y: cintura(d) })), dots: true, avg: true }]} band={{ min: null, max: refs.cintura.aumentado }} />
  <p class="small muted">Faixa sombreada: abaixo de {refs.cintura.aumentado} cm. Para {quem}, risco cardiometabólico aumentado a partir de {refs.cintura.aumentado} cm e alto a partir de {refs.cintura.alto} cm (OMS).{#if ultimaCintura != null} Última medida: {ultimaCintura} cm, risco {riscoCintura(ultimaCintura, sexo)}.{/if}</p>
</div>
{#if has((d) => d.heightCm)}
  <div class="card"><h2>Altura (cm)</h2><Chart unit="cm" series={[{ label: 'Altura', points: pts((d) => d.heightCm), dots: true }]} /></div>
{/if}
{#if has((d) => d.wristTempC)}
  <div class="card"><h2>Temperatura do pulso durante o sono (°C)</h2>
    <Chart decimals={2} unit="°C" series={[{ label: 'Pulso', points: pts((d) => d.wristTempC), dots: true, avg: true }]} />
    <p class="small muted">O Saúde mostra a diferença em relação à sua linha de base; aqui a média do período faz esse papel.</p>
  </div>
{/if}
{#if has((d) => d.bodyTempC)}
  <div class="card"><h2>Temperatura corporal (°C)</h2><Chart decimals={1} unit="°C" series={[{ label: 'Temperatura', points: pts((d) => d.bodyTempC), dots: true, avg: true }]} /></div>
{/if}
