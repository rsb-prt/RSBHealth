<script lang="ts">
  import { onMount } from 'svelte';
  import { router, session } from '../../lib/session.svelte';
  import { activePlan, listPlans, getEquipment, lastPlanDay, logsBetween, savePlan, startPlanSession } from '../../lib/repo';
  import { estimateMinutes, generatePlan, nextDayIndex, type TrainingPlan } from '../../lib/core/trainingPlan';
  import type { Exercise } from '../../lib/core/exercises';
  import { loadCatalog, prefetchPhotos } from '../../lib/exerciseCatalog';
  import { today } from '../../lib/core/dates';
  import type { WorkoutLog } from '../../lib/db';
  import ExAnim from '../../lib/ui/ExAnim.svelte';

  let { profileId }: { profileId: string } = $props();

  let plano = $state<TrainingPlan | null | undefined>(undefined);
  let porId = $state<Map<string, Exercise>>(new Map());
  let proximo = $state(0);
  let deHoje = $state<WorkoutLog | null>(null);
  let gerando = $state(false);
  let local = $state<'casa' | 'academia'>('casa');
  let diasSemana = $state(4);
  let minutos = $state(60);
  let fotos = $state('');
  let antigos = $state<TrainingPlan[]>([]);

  async function load() {
    const [p, cat, logs, todos] = await Promise.all([activePlan(profileId), loadCatalog(), logsBetween(profileId, today(), today()), listPlans(profileId)]);
    antigos = todos.filter((x) => !x.ativo);
    porId = cat.porId;
    plano = p ?? null;
    if (p) {
      proximo = nextDayIndex(p, await lastPlanDay(profileId, p.id));
      deHoje = logs.find((l) => l.planoId === p.id) ?? null;
      if (deHoje?.planoDia != null) proximo = deHoje.planoDia;
    }
    gerando = !p;
  }
  onMount(load);

  async function gerar() {
    const [{ lista }, eq] = await Promise.all([loadCatalog(), getEquipment(profileId)]);
    const g = generatePlan(lista, { equipamentos: eq[local], diasSemana, minutos, local, sexo: session.profile?.sexo });
    const novo = await savePlan({ ...g, profileId, ativo: true });
    router.go('/treinos/plano/' + novo.id);
  }
  async function comecar(dia: number) {
    if (!plano) return;
    if (deHoje && deHoje.planoDia === dia) return router.go('/treinos/s/' + deHoje.id);
    const log = await startPlanSession(profileId, $state.snapshot(plano), dia);
    router.go('/treinos/s/' + log.id);
  }
  async function baixarFotos() {
    if (!plano) return;
    const exs = plano.dias.flatMap((d) => d.exercicios.map((e) => porId.get(e.exId))).filter((x): x is Exercise => !!x);
    const n = await prefetchPhotos(exs, (f, t) => (fotos = `Baixando ${f} de ${t}…`));
    fotos = `${n} fotos guardadas para usar sem internet.`;
  }
  const presc = (e: TrainingPlan['dias'][number]['exercicios'][number]) =>
    `${e.series} × ${e.segundos ? e.segundos + ' s' : e.repsMin + '–' + e.repsMax} · descanso ${e.descansoSeg} s`;
</script>

{#if plano === undefined}
  <p class="muted small">Carregando…</p>
{:else}
  {#if plano && !gerando}
    <div class="card">
      <div class="row between"><h2 style="margin:0">{plano.nome}</h2><a href={'#/treinos/plano/' + plano.id}>Editar</a></div>
      <p class="small muted">{plano.diasSemana} dias por semana · até {plano.minutos} min por sessão. Progressão: mantenha a carga até fazer o topo da faixa em todas as séries; aí suba a carga.</p>
      <button class="primary" type="button" onclick={() => comecar(proximo)}>{deHoje ? 'Continuar' : 'Começar'} {plano.dias[proximo]?.nome}{deHoje ? '' : ' hoje'}</button>
    </div>
    {#each plano.dias as d, i}
      <div class="card">
        <div class="row between">
          <h2 style="margin:0">{d.nome} {#if i === proximo}<span class="pill ok">próximo</span>{/if}</h2>
          <span class="small muted">~{estimateMinutes(d.exercicios)} min</span>
        </div>
        <ul class="list">
          {#each d.exercicios as e}
            {@const x = porId.get(e.exId)}
            <li>
              <a href={'#/treinos/ex/' + encodeURIComponent(e.exId)} class="row" style="color:inherit;text-decoration:none;flex-wrap:nowrap">
                {#if x}<ExAnim ex={x} size={64} />{/if}
                <span><strong>{e.nome}</strong><br /><span class="small muted">{presc(e)}</span>{#if e.obs}<br /><span class="small muted">{e.obs}</span>{/if}</span>
              </a>
            </li>
          {/each}
        </ul>
        {#if i !== proximo}<button type="button" onclick={() => comecar(i)}>Fazer este dia</button>{/if}
      </div>
    {/each}
    <div class="card">
      <div class="row">
        <button type="button" onclick={baixarFotos}>Baixar fotos para usar offline</button>
        <button type="button" onclick={() => (gerando = true)}>Gerar outro plano</button>
      </div>
      {#if fotos}<p class="small muted">{fotos}</p>{/if}
    </div>
  {:else}
    <div class="card">
      <h2>Gerar plano de treino</h2>
      <p class="small muted" style="margin-top:0">Hipertrofia em déficit calórico: exercícios compostos primeiro, 10 a 20 séries por grupo muscular na semana, progressão dupla. Só entram exercícios possíveis com os seus <a href="#/treinos/equipamentos">equipamentos</a>.</p>
      <div class="grid3">
        <label>Local<select bind:value={local}><option value="casa">Casa</option><option value="academia">Academia</option></select></label>
        <label>Dias por semana<select bind:value={diasSemana}>{#each [2, 3, 4, 5] as n}<option value={n}>{n}</option>{/each}</select></label>
        <label>Minutos por sessão<input type="number" min="30" max="120" step="5" bind:value={minutos} /></label>
      </div>
      {#if session.profile?.sexo === 'F'}
        <p class="small muted">{diasSemana <= 3 ? 'Corpo inteiro em todos os dias, com elevação pélvica e glúteos em todas as sessões.' : diasSemana === 4 ? 'Inferior e superior, cada um 2 vezes por semana, com ênfase em glúteos e posteriores.' : 'Inferior/superior mais um dia só de glúteos.'}</p>
        <p class="small muted">Perfil feminino: repetições um pouco mais altas e descansos mais curtos (mulheres recuperam mais rápido entre séries), barra com elástico de auxílio e passos de carga de 1 kg nos membros superiores. Os exercícios aparecem com ilustração feminina.</p>
      {:else}
        <p class="small muted">{diasSemana <= 3 ? 'Corpo inteiro em todos os dias.' : diasSemana === 4 ? 'Superior e inferior, cada um 2 vezes por semana.' : 'Superior/inferior mais um dia de corpo inteiro.'}</p>
      {/if}
      <div class="row">
        <button class="primary" type="button" onclick={gerar}>Gerar e abrir para revisar</button>
        {#if plano}<button type="button" onclick={() => (gerando = false)}>Cancelar</button>{/if}
      </div>
      {#if plano}<p class="small muted">O plano atual fica guardado em "Planos anteriores" e pode ser reativado.</p>{/if}
    </div>
  {/if}
  {#if antigos.length}
    <div class="card">
      <h3 style="margin-top:0">Planos anteriores</h3>
      <ul class="list">{#each antigos as a}<li><a href={'#/treinos/plano/' + a.id}>{a.nome}</a> <span class="small muted">· criado em {a.criadoEm.slice(0, 10).split('-').reverse().join('/')}</span></li>{/each}</ul>
    </div>
  {/if}
{/if}
