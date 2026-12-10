<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { router } from '../../lib/session.svelte';
  import { deleteWorkoutLog, exerciseNames, lastWorkoutLog, logsBetween, saveWorkoutLog, workoutsBetween } from '../../lib/repo';
  import type { ExerciseEntry, HealthWorkoutRow, WorkoutLog } from '../../lib/db';
  import { today } from '../../lib/core/dates';
  import { localTime, workoutName } from '../../lib/core/workoutLabels';
  import { fmt } from '../../lib/session.svelte';

  /**
   * Exercícios feitos numa sessão. Com `workout`, fica associada a um treino do Apple Health;
   * sem ele, é uma sessão manual que pode ser ligada depois a um treino do mesmo dia.
   */
  let { profileId, workout = null, log = null }: { profileId: string; workout?: HealthWorkoutRow | null; log?: WorkoutLog | null } = $props();

  // Sugestões para começar; o catálogo com animações chega com o plano de treino (fase 2).
  const BASE = ['Barra fixa', 'Barra fixa com elástico', 'Remada curvada com halteres', 'Remada unilateral no banco', 'Supino com halteres', 'Supino inclinado com halteres', 'Flexão de braço', 'Desenvolvimento com halteres', 'Elevação lateral', 'Rosca direta', 'Tríceps francês', 'Agachamento goblet', 'Agachamento búlgaro', 'Levantamento terra romeno', 'Afundo', 'Elevação pélvica', 'Panturrilha em pé', 'Prancha', 'Abdominal no banco declinado', 'Elevação de pernas na barra'];

  // Valores iniciais: o editor é recriado (via {#key}) quando muda o treino ou a sessão.
  const init = untrack(() => $state.snapshot(log));
  const wk = untrack(() => workout);
  let titulo = $state(init?.titulo ?? (wk ? workoutName(wk.type) : 'Treino'));
  let data = $state(init?.data ?? wk?.date ?? today());
  let workoutId = $state<string | undefined>(init?.workoutId ?? wk?.id);
  let esforco = $state<number | null>(init?.esforco ?? null);
  let duracaoMin = $state<number | null>(init?.duracaoMin ?? null);
  let obs = $state(init?.obs ?? '');
  let exercicios = $state<ExerciseEntry[]>(init?.exercicios ?? []);
  let nomes = $state<string[]>([]);
  let livres = $state<HealthWorkoutRow[]>([]);
  let msg = $state('');
  let atual = $state<WorkoutLog | null>(init);

  async function loadLivres() {
    if (workout) return;
    const [ws, ls] = await Promise.all([workoutsBetween(profileId, data, data), logsBetween(profileId, data, data)]);
    const usados = new Set(ls.filter((l) => l.id !== atual?.id).map((l) => l.workoutId));
    livres = ws.filter((w) => !usados.has(w.id));
  }
  onMount(async () => {
    const usados = await exerciseNames(profileId);
    nomes = [...usados, ...BASE.filter((b) => !usados.includes(b))];
    await loadLivres();
  });

  const volume = $derived(exercicios.reduce((a, e) => a + e.series.reduce((b, s) => b + (s.reps ?? 0) * (s.kg ?? 0), 0), 0));
  const totalSeries = $derived(exercicios.reduce((a, e) => a + e.series.length, 0));

  function addEx() { exercicios.push({ nome: '', series: [{ reps: null, kg: null }] }); }
  function addSerie(e: ExerciseEntry) {
    const last = e.series.at(-1);
    e.series.push({ reps: last?.reps ?? null, kg: last?.kg ?? null, seg: last?.seg ?? null });
  }
  async function repetir() {
    const prev = await lastWorkoutLog(profileId, titulo, data);
    if (!prev || prev.id === atual?.id) { msg = 'Nenhuma sessão anterior com exercícios.'; return; }
    exercicios = structuredClone($state.snapshot(prev.exercicios));
    msg = `Copiado de ${prev.titulo} (${prev.data.split('-').reverse().join('/')}). Ajuste cargas e repetições.`;
  }

  async function salvar() {
    const ex = $state.snapshot(exercicios)
      .filter((e) => e.nome.trim())
      .map((e) => ({ ...e, nome: e.nome.trim(), series: e.series.filter((s) => s.reps != null || s.kg != null || s.seg != null) }));
    const saved = await saveWorkoutLog({ id: atual?.id, criadoEm: atual?.criadoEm, profileId, data, workoutId: workoutId || undefined, titulo: titulo.trim() || 'Treino', exercicios: ex, esforco, duracaoMin: workoutId ? null : duracaoMin, obs: obs.trim() || undefined });
    msg = 'Salvo.';
    const novo = !atual;
    atual = saved;
    if (novo && !workout) router.go('/treinos/s/' + saved.id);
  }
  async function apagar() {
    if (!atual) return;
    await deleteWorkoutLog(atual.id);
    router.go('/treinos');
  }
</script>

<div class="card">
  <h2>{workout ? 'Exercícios deste treino' : 'Sessão registrada'}</h2>
  {#if workout}
    <p class="small muted" style="margin-top:0">Associe o que você fez durante este treino do Watch. Os dados do Health continuam vindo da importação; o que você registra aqui não é apagado ao reimportar.</p>
  {/if}
  <div class="grid2">
    <label>Título<input bind:value={titulo} placeholder="Ex.: Superior A" /></label>
    <label>Esforço percebido (1–10)<input type="number" min="1" max="10" bind:value={esforco} /></label>
    {#if !workout}
      <label>Data<input type="date" bind:value={data} onchange={loadLivres} /></label>
      {#if !workoutId}<label>Duração (min)<input type="number" min="0" bind:value={duracaoMin} /></label>{/if}
    {/if}
  </div>
  {#if !workout && (livres.length || workoutId)}
    <label style="margin-top:8px">Treino do Apple Health neste dia
      <select bind:value={workoutId}>
        <option value={undefined}>— nenhum (sessão sem o Watch) —</option>
        {#each livres as w}<option value={w.id}>{workoutName(w.type)} às {localTime(w.start)} · {Math.round(w.durationMin)} min</option>{/each}
      </select>
    </label>
  {/if}

  <datalist id="exercicios">{#each nomes as n}<option value={n}></option>{/each}</datalist>
  {#each exercicios as e, i}
    <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px">
      <div class="row">
        <input class="grow" style="width:auto" list="exercicios" bind:value={e.nome} placeholder="Exercício" />
        <button type="button" class="link" aria-label="Remover exercício" onclick={() => exercicios.splice(i, 1)}>✕</button>
      </div>
      <table style="margin-top:6px">
        <thead><tr><th>Série</th><th class="num">Reps</th><th class="num">Carga (kg)</th><th class="num">Tempo (s)</th><th></th></tr></thead>
        <tbody>
          {#each e.series as s, j}
            <tr>
              <td>{j + 1}</td>
              <td><input type="number" min="0" inputmode="numeric" bind:value={s.reps} /></td>
              <td><input type="number" min="0" step="0.5" inputmode="decimal" bind:value={s.kg} /></td>
              <td><input type="number" min="0" inputmode="numeric" bind:value={s.seg} /></td>
              <td><button type="button" class="link" aria-label="Remover série" onclick={() => e.series.splice(j, 1)}>✕</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <button type="button" class="link" onclick={() => addSerie(e)}>+ série</button>
      <input style="margin-top:4px" bind:value={e.obs} placeholder="Observação (pegada, elástico usado…)" />
    </div>
  {/each}
  <div class="row" style="margin-top:12px">
    <button type="button" onclick={addEx}>+ Exercício</button>
    <button type="button" onclick={repetir}>Repetir a última sessão</button>
  </div>
  <label style="margin-top:10px">Observações<textarea rows="2" bind:value={obs}></textarea></label>
  <p class="small muted">{exercicios.length} exercícios · {totalSeries} séries · volume {fmt(volume)} kg (repetições × carga)</p>
  <div class="row between">
    <button class="primary" type="button" onclick={salvar}>Salvar</button>
    {#if atual}<button class="danger" type="button" onclick={apagar}>Apagar registro</button>{/if}
  </div>
  {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
</div>
