<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { router } from '../../lib/session.svelte';
  import { deleteWorkoutLog, exerciseNames, lastSetsFor, lastWorkoutLog, logsBetween, saveWorkoutLog, workoutsBetween } from '../../lib/repo';
  import { suggestNext, type Suggestion } from '../../lib/core/trainingPlan';
  import type { Exercise } from '../../lib/core/exercises';
  import { loadCatalog } from '../../lib/exerciseCatalog';
  import ExAnim from '../../lib/ui/ExAnim.svelte';
  import type { ExerciseEntry, HealthWorkoutRow, WorkoutLog } from '../../lib/db';
  import { today } from '../../lib/core/dates';
  import { localTime, workoutName } from '../../lib/core/workoutLabels';
  import { fmt } from '../../lib/session.svelte';
  import { fmtMMSS, parseMMSS } from '../../lib/core/goals';

  /**
   * Exercícios feitos numa sessão. Com `workout`, fica associada a um treino do Apple Health;
   * sem ele, é uma sessão manual que pode ser ligada depois a um treino do mesmo dia.
   */
  let { profileId, workout = null, log = null }: { profileId: string; workout?: HealthWorkoutRow | null; log?: WorkoutLog | null } = $props();

  // Sugestões rápidas; o catálogo traduzido também entra na lista.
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

  /*
   * Rascunho: o que foi digitado e ainda não salvo fica guardado no aparelho. Assim, abrir a
   * ficha de um exercício (ou trocar de app) e voltar não apaga as séries já lançadas.
   */
  type Draft = { titulo: string; data: string; workoutId?: string; esforco: number | null; duracaoMin: number | null; obs: string; exercicios: ExerciseEntry[] };
  const draftKey = `rascunhoTreino:${untrack(() => profileId)}:${init?.id ?? (wk ? 'w:' + wk.id : 'nova')}`;
  const draftOf = (): Draft => ({ titulo, data, workoutId, esforco, duracaoMin, obs, exercicios: $state.snapshot(exercicios) });
  let baseline = JSON.stringify(draftOf());
  let recuperado = $state(false);
  try {
    const raw = localStorage.getItem(draftKey);
    const d = raw ? (JSON.parse(raw) as Draft) : null;
    if (d && Array.isArray(d.exercicios)) {
      titulo = d.titulo;
      data = d.data;
      esforco = d.esforco;
      duracaoMin = d.duracaoMin;
      obs = d.obs;
      workoutId = d.workoutId;
      exercicios = d.exercicios;
      recuperado = JSON.stringify(draftOf()) !== baseline;
    }
  } catch {
    /* rascunho ilegível: ignora */
  }
  $effect(() => {
    const atualJson = JSON.stringify(draftOf());
    try {
      if (atualJson === baseline) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, atualJson);
    } catch {
      /* armazenamento cheio ou bloqueado */
    }
  });
  let nomes = $state<string[]>([]);
  let livres = $state<HealthWorkoutRow[]>([]);
  let msg = $state('');
  let atual = $state<WorkoutLog | null>(init);
  let porId = $state<Map<string, Exercise>>(new Map());
  let porNome = new Map<string, Exercise>();
  /** Sugestão de carga/repetições por exercício (progressão dupla sobre a última vez). */
  let sugestoes = $state<(Suggestion & { ultima?: string })[]>([]);
  let timer = $state<{ fim: number; resta: number } | null>(null);
  let tick: ReturnType<typeof setInterval> | undefined;

  async function sugerir() {
    sugestoes = await Promise.all(
      exercicios.map(async (e) => {
        // Blocos de metas (testes, corrida) seguem a prescrição em texto, não a progressão dupla.
        if (!e.nome || e.meta) return { kg: null, reps: null, seg: null, motivo: '' };
        const prev = await lastSetsFor(profileId, { exId: e.exId, nome: e.nome }, atual?.id);
        const alvo = e.alvo ?? { repsMin: 8, repsMax: 12, segundos: null };
        const s = suggestNext(alvo, prev?.series);
        return { ...s, ultima: prev ? prev.series.map((x) => [x.reps, x.kg ? x.kg + 'kg' : '', x.seg ? x.seg + 's' : ''].filter((v) => v != null && v !== '').join('×')).join(' · ') : undefined };
      })
    );
  }
  function usarSugestao(i: number) {
    const s = sugestoes[i];
    if (!s) return;
    for (const set of exercicios[i].series) {
      if (set.reps == null && s.reps != null) set.reps = s.reps;
      if (set.kg == null && s.kg != null) set.kg = s.kg;
      if (set.seg == null && s.seg != null) set.seg = s.seg;
    }
  }
  /** Liga ao catálogo quando o nome digitado é o de um exercício conhecido. */
  function ligar(e: ExerciseEntry) {
    const x = porNome.get(e.nome.trim().toLowerCase());
    e.exId = x?.id;
    sugerir();
  }
  function descanso(seg: number) {
    clearInterval(tick);
    timer = { fim: Date.now() + seg * 1000, resta: seg };
    tick = setInterval(() => {
      if (!timer) return clearInterval(tick);
      timer.resta = Math.max(0, Math.round((timer.fim - Date.now()) / 1000));
      if (timer.resta === 0) { clearInterval(tick); navigator.vibrate?.(300); setTimeout(() => (timer = null), 3000); }
    }, 500);
  }
  $effect(() => () => clearInterval(tick));

  async function loadLivres() {
    if (workout) return;
    const [ws, ls] = await Promise.all([workoutsBetween(profileId, data, data), logsBetween(profileId, data, data)]);
    const usados = new Set(ls.filter((l) => l.id !== atual?.id).map((l) => l.workoutId));
    livres = ws.filter((w) => !usados.has(w.id));
  }
  onMount(async () => {
    const usados = await exerciseNames(profileId);
    const cat = await loadCatalog();
    porId = cat.porId;
    porNome = new Map(cat.lista.map((x) => [x.nome.toLowerCase(), x]));
    const traduzidos = cat.lista.filter((x) => x.traduzido).map((x) => x.nome);
    nomes = [...new Set([...usados, ...BASE, ...traduzidos])];
    await Promise.all([loadLivres(), sugerir()]);
  });

  const volume = $derived(exercicios.reduce((a, e) => a + e.series.reduce((b, s) => b + (s.reps ?? 0) * (s.kg ?? 0), 0), 0));
  const totalSeries = $derived(exercicios.reduce((a, e) => a + e.series.length, 0));

  function addEx() { exercicios.push({ nome: '', series: [{ reps: null, kg: null }] }); sugestoes.push({ kg: null, reps: null, seg: null, motivo: '' }); }
  function addSerie(e: ExerciseEntry) {
    const last = e.series.at(-1);
    e.series.push({ reps: last?.reps ?? null, kg: last?.kg ?? null, seg: last?.seg ?? null });
  }
  async function repetir() {
    const prev = await lastWorkoutLog(profileId, titulo, data);
    if (!prev || prev.id === atual?.id) { msg = 'Nenhuma sessão anterior com exercícios.'; return; }
    exercicios = structuredClone($state.snapshot(prev.exercicios));
    sugerir();
    msg = `Copiado de ${prev.titulo} (${prev.data.split('-').reverse().join('/')}). Ajuste cargas e repetições.`;
  }

  async function salvar() {
    const ex = $state.snapshot(exercicios)
      .filter((e) => e.nome.trim())
      .map((e) => ({ ...e, nome: e.nome.trim(), series: e.series.filter((s) => s.reps != null || s.kg != null || s.seg != null) }));
    const saved = await saveWorkoutLog({ id: atual?.id, criadoEm: atual?.criadoEm, planoId: atual?.planoId, planoDia: atual?.planoDia, profileId, data, workoutId: workoutId || undefined, titulo: titulo.trim() || 'Treino', exercicios: ex, esforco, duracaoMin: workoutId ? null : duracaoMin, obs: obs.trim() || undefined });
    msg = 'Salvo.';
    recuperado = false;
    baseline = JSON.stringify(draftOf());
    localStorage.removeItem(draftKey);
    const novo = !atual;
    atual = saved;
    if (novo && !workout) router.go('/treinos/s/' + saved.id);
  }
  async function apagar() {
    if (!atual) return;
    await deleteWorkoutLog(atual.id);
    localStorage.removeItem(draftKey);
    router.go('/treinos');
  }
</script>

<div class="card">
  <h2>{workout ? 'Exercícios deste treino' : 'Sessão registrada'}</h2>
  {#if recuperado}
    <p class="small" style="margin-top:0;color:var(--warn, #b26a00)">Recuperei o que você tinha digitado e ainda não salvou. Toque em Salvar para guardar.</p>
  {/if}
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
    {@const x = e.exId ? porId.get(e.exId) : undefined}
    {@const sg = sugestoes[i]}
    <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px">
      <div class="row" style="flex-wrap:nowrap">
        {#if x}<a href={'#/treinos/ex/' + encodeURIComponent(x.id)} aria-label={'Ver ' + x.nome}><ExAnim ex={x} size={64} /></a>{/if}
        <input class="grow" style="width:auto" list="exercicios" bind:value={e.nome} placeholder="Exercício" onchange={() => ligar(e)} />
        <button type="button" class="link" aria-label="Remover exercício" onclick={() => { exercicios.splice(i, 1); sugestoes.splice(i, 1); }}>✕</button>
      </div>
      {#if e.alvo || sg?.motivo}
        <p class="small muted" style="margin:6px 0 0">
          {#if e.alvo?.texto}Meta: {e.alvo.texto}.{:else if e.alvo}Meta: {e.alvo.series} × {e.alvo.segundos ? e.alvo.segundos + ' s' : e.alvo.repsMin + '–' + e.alvo.repsMax} · descanso {e.alvo.descansoSeg} s.{/if}
          {#if sg?.ultima}Última vez: {sg.ultima}.{/if}
          {#if sg?.motivo}<br />Sugestão: {[sg.reps != null ? sg.reps + ' rep' : '', sg.kg != null ? sg.kg + ' kg' : '', sg.seg != null ? sg.seg + ' s' : ''].filter(Boolean).join(' × ')}. {sg.motivo}{/if}
        </p>
        <div class="row" style="gap:4px">
          {#if sg && (sg.reps != null || sg.kg != null || sg.seg != null)}<button type="button" class="link" onclick={() => usarSugestao(i)}>Preencher com a sugestão</button>{/if}
          {#if e.alvo?.descansoSeg}<button type="button" class="link" onclick={() => descanso(e.alvo!.descansoSeg)}>⏱ Descanso {e.alvo.descansoSeg} s</button>{/if}
        </div>
      {/if}
      {#if e.meta === 'corridaTeste' && e.nome.startsWith('Teste')}
        <label style="margin-top:6px">Tempo total (mm:ss)
          <input inputmode="numeric" placeholder="14:30" value={e.series[0]?.seg ? fmtMMSS(e.series[0].seg) : ''}
            onchange={(ev) => { const v = parseMMSS(ev.currentTarget.value); if (!e.series.length) e.series.push({ reps: null, kg: null, seg: null }); e.series[0].seg = v; }} />
        </label>
      {:else}
      <table style="margin-top:6px">
        <thead><tr><th>Série</th><th class="num">Reps</th><th class="num">Carga (kg)</th><th class="num">Tempo (s)</th><th></th></tr></thead>
        <tbody>
          {#each e.series as s, j}
            <tr>
              <td>{j + 1}</td>
              <td><input type="number" min="0" inputmode="numeric" bind:value={s.reps} placeholder={sg?.reps != null ? String(sg.reps) : ''} /></td>
              <td><input type="number" min="0" step="0.5" inputmode="decimal" bind:value={s.kg} placeholder={sg?.kg != null ? String(sg.kg) : ''} /></td>
              <td><input type="number" min="0" inputmode="numeric" bind:value={s.seg} placeholder={sg?.seg != null ? String(sg.seg) : ''} /></td>
              <td><button type="button" class="link" aria-label="Remover série" onclick={() => e.series.splice(j, 1)}>✕</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <button type="button" class="link" onclick={() => addSerie(e)}>+ série</button>
      {/if}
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
{#if timer}
  <div class="timer" role="status">
    {timer.resta > 0 ? `Descanso: ${Math.floor(timer.resta / 60)}:${String(timer.resta % 60).padStart(2, '0')}` : 'Próxima série!'}
    <button type="button" class="link" style="color:#fff" onclick={() => { clearInterval(tick); timer = null; }}>✕</button>
  </div>
{/if}

<style>
  .timer { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(env(safe-area-inset-bottom) + 76px); background: var(--accent); color: #fff; padding: 10px 16px; border-radius: 99px; font-weight: 600; font-variant-numeric: tabular-nums; box-shadow: 0 4px 12px rgba(0,0,0,.25); display: flex; gap: 8px; align-items: center; z-index: 20; }
</style>
