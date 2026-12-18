<script lang="ts">
  import { onMount } from 'svelte';
  import { router } from '../../lib/session.svelte';
  import { addGoalTest, currentGoalStatus, deleteGoalTest, getGoals, goalsEnabled, goalTests, saveGoals, sessionGoalTests, startRunSession } from '../../lib/repo';
  import { barraFase, corridaBlock, DEFAULT_GOALS, etapaSeg, fmtMMSS, nextSeparateRun, pace, parseMMSS, RETESTE_BARRA, RETESTE_CORRIDA, type GoalSettings, type GoalStatus, type GoalTest } from '../../lib/core/goals';
  import { addDays, formatBR, today } from '../../lib/core/dates';

  /** onChange: o plano recalcula os dias quando o nível ou a configuração muda. */
  let { profileId, onChange }: { profileId: string; onChange?: () => void } = $props();

  let ativo = $state(false);
  let cfg = $state<GoalSettings>(structuredClone(DEFAULT_GOALS));
  let st = $state<GoalStatus | null>(null);
  let historico = $state<GoalTest[]>([]);
  let editando = $state(false);
  let alvoTempo = $state('14:30');
  let novoBarra = $state<number | null>(null);
  let novoTempo = $state('');
  let dataTeste = $state(today());
  let msg = $state('');

  async function load() {
    cfg = await getGoals(profileId);
    ativo = (await goalsEnabled(profileId)) && (cfg.barra.ativo || cfg.corrida.ativo);
    if (!ativo) { cfg.barra.ativo = true; cfg.corrida.ativo = true; }
    alvoTempo = fmtMMSS(cfg.corrida.alvoSeg);
    st = await currentGoalStatus(profileId);
    historico = [...(await goalTests(profileId)), ...(await sessionGoalTests(profileId))].sort((a, b) => b.data.localeCompare(a.data));
  }
  onMount(load);

  async function salvar() {
    const seg = parseMMSS(alvoTempo);
    if (!seg) { msg = 'Tempo da meta inválido (use mm:ss).'; return; }
    cfg.corrida.alvoSeg = seg;
    await saveGoals(profileId, $state.snapshot(cfg));
    editando = false;
    msg = '';
    await load();
    onChange?.();
  }
  async function ativar() {
    await saveGoals(profileId, $state.snapshot(cfg));
    await load();
    onChange?.();
  }
  async function desligar() {
    cfg.barra.ativo = false;
    cfg.corrida.ativo = false;
    await salvar();
  }
  async function registrar() {
    msg = '';
    if (novoBarra != null && novoBarra >= 0) await addGoalTest(profileId, { data: dataTeste, tipo: 'barra', valor: novoBarra, fonte: 'manual' });
    if (novoTempo.trim()) {
      const seg = parseMMSS(novoTempo);
      if (!seg) { msg = 'Tempo inválido (use mm:ss, ex.: 15:10).'; return; }
      await addGoalTest(profileId, { data: dataTeste, tipo: 'corrida', valor: seg, distM: cfg.corrida.distM, fonte: 'manual' });
    }
    novoBarra = null;
    novoTempo = '';
    await load();
    onChange?.();
  }
  async function apagar(t: GoalTest) {
    if (t.fonte !== 'manual') return router.go('/treinos/s/' + t.id);
    await deleteGoalTest(profileId, t.id);
    await load();
    onChange?.();
  }
  async function correr(tipo: 'corridaInt' | 'corridaCont') {
    const log = await startRunSession(profileId, tipo);
    router.go('/treinos/s/' + log.id);
  }

  const FASE = { base: 'Base: negativas, elástico e suspensão até a 1ª repetição', primeiras: 'Primeiras repetições: séries de 1 e negativas', volume: 'Volume: várias séries de ~60% do máximo', manutencao: 'Meta atingida: manutenção com folga' };
  const cap = (t: string | null) => (t ? t[0].toUpperCase() + t.slice(1) : '');
  const pct = (v: number, alvo: number) => Math.max(0, Math.min(100, (v / alvo) * 100));
  const proxRun = $derived(st && cfg.corrida.ativo && cfg.corrida.onde === 'separado' ? nextSeparateRun(st) : null);
</script>

<div class="card">
  <div class="row between"><h2 style="margin:0">Metas de desempenho</h2>{#if ativo}<button type="button" class="link" onclick={() => (editando = !editando)}>{editando ? 'Fechar' : 'Ajustar'}</button>{/if}</div>

  {#if !ativo}
    <p class="small muted">Treino específico para bater índices de teste físico: barra fixa e corrida. Os blocos entram nos dias do plano e se ajustam a cada teste que você registrar.</p>
    <p class="small"><strong>Barra fixa:</strong> {cfg.barra.alvoReps} repetições · <strong>Corrida:</strong> {cfg.corrida.distM} m em {fmtMMSS(cfg.corrida.alvoSeg)} ({pace(cfg.corrida.alvoSeg, cfg.corrida.distM)})</p>
    <div class="row"><button class="primary" type="button" onclick={ativar}>Ativar estas metas</button><button type="button" onclick={() => { ativo = true; editando = true; }}>Mudar os valores</button></div>
  {:else}
    {#if editando}
      <div class="grid3" style="margin-top:8px">
        <label><span><input type="checkbox" bind:checked={cfg.barra.ativo} /> Barra fixa</span><input type="number" min="1" max="50" bind:value={cfg.barra.alvoReps} disabled={!cfg.barra.ativo} /></label>
        <label><span><input type="checkbox" bind:checked={cfg.corrida.ativo} /> Corrida (m)</span><input type="number" min="400" step="100" bind:value={cfg.corrida.distM} disabled={!cfg.corrida.ativo} /></label>
        <label>Tempo da meta (mm:ss)<input bind:value={alvoTempo} inputmode="numeric" disabled={!cfg.corrida.ativo} /></label>
      </div>
      <label style="margin-top:8px">Onde entra a corrida
        <select bind:value={cfg.corrida.onde} disabled={!cfg.corrida.ativo}>
          <option value="sessao">No fim dos dias de superior (tira exercícios do fim para caber no tempo)</option>
          <option value="separado">Em sessões próprias, em outros dias</option>
        </select>
      </label>
      <div class="row" style="margin-top:8px"><button class="primary" type="button" onclick={salvar}>Salvar metas</button><button type="button" class="danger" onclick={desligar}>Desligar metas</button></div>
    {/if}

    {#if st && cfg.barra.ativo}
      {@const a = st.barra.atual}
      <h3>Barra fixa: {a ?? '?'} de {cfg.barra.alvoReps}</h3>
      <div class="bar"><span style={`width:${pct(a ?? 0, cfg.barra.alvoReps)}%`}></span></div>
      <p class="small muted">
        {a == null ? 'Sem teste ainda: o próximo dia de superior começa com o teste.' : `${cap(st.barra.fonte)} em ${formatBR(st.barra.testeEm ?? today())}.`}
        Fase: {FASE[barraFase(a, cfg.barra.alvoReps)]}.
        {#if st.barra.testeEm}Próximo teste {st.barra.testeDevido ? 'no próximo treino de superior' : 'a partir de ' + formatBR(addDays(st.barra.testeEm, RETESTE_BARRA))}.{/if}
      </p>
      {#if a != null && a >= 1 && a < cfg.barra.alvoReps}<p class="small muted">Para acelerar (opcional): nos dias sem treino de superior, faça 3 a 5 séries de {Math.max(1, Math.floor(a / 2))} repetição(ões) espalhadas pelo dia, sem chegar perto da falha.</p>{/if}
    {/if}

    {#if st && cfg.corrida.ativo}
      {@const c = st.corrida.atualSeg}
      <h3>Corrida {cfg.corrida.distM} m: {c ? fmtMMSS(c) : '?'} → {fmtMMSS(cfg.corrida.alvoSeg)}</h3>
      <div class="bar"><span style={`width:${c ? pct(cfg.corrida.alvoSeg, c) : 0}%`}></span></div>
      <p class="small muted">
        {c == null ? 'Sem teste ainda: a primeira sessão de tiros é o teste.' : `${cap(st.corrida.fonte)}${st.corrida.testeEm && st.corrida.fonte?.startsWith('teste') ? ' em ' + formatBR(st.corrida.testeEm) : ''}.`}
        {#if c}{c <= cfg.corrida.alvoSeg ? 'Meta atingida: os tiros agora buscam ~15 s de folga.' : `Faltam ${Math.round(c - cfg.corrida.alvoSeg)} s.`}{/if}
        Ritmo dos tiros: {fmtMMSS(etapaSeg(st))}/km (meta {pace(cfg.corrida.alvoSeg, cfg.corrida.distM)}).
        {#if st.corrida.testeEm}Próximo teste {st.corrida.testeDevido ? 'na próxima sessão de tiros' : 'a partir de ' + formatBR(addDays(st.corrida.testeEm, RETESTE_CORRIDA))}.{/if}
      </p>
      {#if proxRun}
        {@const bloco = corridaBlock(st, proxRun)}
        <div class="row">
          <button class="primary" type="button" onclick={() => correr(proxRun)}>Começar {bloco.some((b) => b.meta === 'corridaTeste') ? 'teste de corrida' : proxRun === 'corridaInt' ? 'tiros' : 'corrida contínua'}</button>
          <button type="button" onclick={() => correr(proxRun === 'corridaInt' ? 'corridaCont' : 'corridaInt')}>Fazer {proxRun === 'corridaInt' ? 'contínua' : 'tiros'}</button>
        </div>
        <ul class="list small">{#each bloco as b}<li><strong>{b.nome}</strong>: {b.presc}</li>{/each}</ul>
        <p class="small muted">Faça 2 corridas por semana em dias diferentes da musculação de pernas, se possível.</p>
      {/if}
    {/if}

    <h3>Registrar teste</h3>
    <div class="grid3">
      <label>Data<input type="date" bind:value={dataTeste} /></label>
      {#if cfg.barra.ativo}<label>Barras (repetições)<input type="number" min="0" max="60" inputmode="numeric" bind:value={novoBarra} /></label>{/if}
      {#if cfg.corrida.ativo}<label>Tempo nos {cfg.corrida.distM} m (mm:ss)<input bind:value={novoTempo} placeholder="15:10" /></label>{/if}
    </div>
    <button type="button" style="margin-top:8px" onclick={registrar}>Registrar</button>
    {#if msg}<p class="small error">{msg}</p>{/if}
    <p class="small muted">Os testes feitos nas sessões do plano entram sozinhos. Sem teste de corrida recente, o app estima pelas suas corridas de 2 a 10 km do Watch.</p>

    {#if historico.length}
      <details>
        <summary class="small">Histórico de testes ({historico.length})</summary>
        <ul class="list small">
          {#each historico as t}
            <li class="row between">
              <span>{formatBR(t.data)} · {t.tipo === 'barra' ? `${t.valor} barras` : `${fmtMMSS(t.valor)} nos ${t.distM ?? cfg.corrida.distM} m`} <span class="muted">({t.fonte === 'manual' ? 'registrado' : 'na sessão'})</span></span>
              <button type="button" class="link" onclick={() => apagar(t)}>{t.fonte === 'manual' ? '✕' : 'abrir'}</button>
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  {/if}
</div>

<style>
  .bar { height: 8px; border-radius: 99px; background: var(--line); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--accent); }
  h3 { margin: 14px 0 6px; font-size: 1rem; }
</style>
