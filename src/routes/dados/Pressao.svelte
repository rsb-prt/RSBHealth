<script lang="ts">
  import { deletePressure, pressuresBetween, savePressure } from '../../lib/repo';
  import type { BPRow } from '../../lib/db';
  import { formatBR, today } from '../../lib/core/dates';
  import { bpDaily, bpSummary, classifyBP, HOME_LIMIT, validBP } from '../../lib/core/pressure';
  import { fmt } from '../../lib/session.svelte';
  import Chart from '../../lib/ui/Chart.svelte';

  let { profileId, from, to }: { profileId: string; from: string; to: string } = $props();

  let lista = $state<BPRow[]>([]);
  async function load() {
    lista = await pressuresBetween(profileId, from, to);
  }
  $effect(() => {
    void from; void to;
    load();
  });

  const dias = $derived(bpDaily(lista));
  const resumo = $derived(bpSummary(lista));
  const classe = $derived(resumo ? classifyBP(resumo.sis, resumo.dia) : null);
  const acimaCasa = $derived(resumo ? resumo.sis >= HOME_LIMIT.sis || resumo.dia >= HOME_LIMIT.dia : false);
  const temPulso = $derived(dias.some((d) => d.pulso != null));

  // Formulário
  const agora = () => new Date().toTimeString().slice(0, 5);
  const vazio = () => ({ data: today(), hora: agora(), sis: null as number | null, dia: null as number | null, pulso: null as number | null, braco: 'esquerdo' as BPRow['braco'], posicao: 'sentado' as BPRow['posicao'], obs: '' });
  let nova = $state(vazio());
  let erro = $state('');

  async function salvar(e: Event) {
    e.preventDefault();
    const n = $state.snapshot(nova);
    const pulso = n.pulso == null || (n.pulso as unknown) === '' ? null : Number(n.pulso);
    erro = validBP(Number(n.sis), Number(n.dia), pulso) ?? '';
    if (erro) return;
    await savePressure({ profileId, data: n.data, hora: n.hora || '00:00', sis: Number(n.sis), dia: Number(n.dia), pulso, braco: n.braco, posicao: n.posicao, obs: n.obs.trim() || undefined });
    // Mantém data, braço e posição: costuma-se fazer 2 ou 3 medidas seguidas.
    nova = { ...vazio(), data: n.data, braco: n.braco, posicao: n.posicao };
    await load();
  }
</script>

<div class="card">
  <h2>Pressão arterial (mmHg)</h2>
  {#if resumo && classe}
    <div class="row" style="align-items:baseline">
      <span class="big">{resumo.sis}/{resumo.dia}</span>
      <span class="pill {classe.pill}">{classe.nome}</span>
    </div>
    <p class="small muted" style="margin-top:4px">
      Média de {resumo.n} {resumo.n === 1 ? 'medida' : 'medidas'} no período {#if resumo.pulso != null} · pulso médio {resumo.pulso} bpm{/if} · pressão de pulso {resumo.pp} mmHg
      {#if resumo.manha}<br />Manhã: {resumo.manha.sis}/{resumo.manha.dia}{/if}{#if resumo.noite}{resumo.manha ? ' · ' : ''}{#if !resumo.manha}<br />{/if}Noite: {resumo.noite.sis}/{resumo.noite.dia}{/if}
    </p>
    {#if acimaCasa}
      <p class="notice" style="margin:8px 0 0">Em medidas feitas em casa, a diretriz considera elevada uma média a partir de 130/80. Vale levar estes registros ao médico.</p>
    {/if}
  {/if}
  <Chart decimals={0} unit="mmHg" series={[
    { label: 'Sistólica', points: dias.map((d) => ({ x: d.date, y: d.sis })), dots: true, avg: true },
    { label: 'Diastólica', points: dias.map((d) => ({ x: d.date, y: d.dia })), dots: true, avg: true, color: 'var(--warn)' }
  ]} />
  <p class="small muted">Vários registros no mesmo dia viram um ponto com a média. Classificação pela Diretriz Brasileira de Hipertensão 2025: normal abaixo de 120/80; pré-hipertensão até 139/89; hipertensão a partir de 140/90.</p>
</div>

{#if temPulso}
  <div class="card"><h2>Pulso na medida (bpm)</h2>
    <Chart decimals={0} unit="bpm" series={[{ label: 'Pulso', points: dias.map((d) => ({ x: d.date, y: d.pulso })), dots: true, avg: true }]} />
  </div>
{/if}

<form class="card" onsubmit={salvar}>
  <h2>Registrar pressão</h2>
  <p class="small muted" style="margin-top:0">
    Sente 5 minutos antes, costas apoiadas, pés no chão e braço na altura do coração, sem falar. Sem café, cigarro ou exercício nos 30 minutos anteriores.
    Faça 2 medidas com 1 minuto de intervalo e registre as duas.
  </p>
  <div class="grid3">
    <label>Sistólica<input type="number" inputmode="numeric" min="60" max="260" placeholder="120" bind:value={nova.sis} required /></label>
    <label>Diastólica<input type="number" inputmode="numeric" min="30" max="160" placeholder="80" bind:value={nova.dia} required /></label>
    <label>Pulso (bpm)<input type="number" inputmode="numeric" min="25" max="230" bind:value={nova.pulso} /></label>
    <label>Data<input type="date" bind:value={nova.data} required /></label>
    <label>Hora<input type="time" bind:value={nova.hora} /></label>
    <label>Braço
      <select bind:value={nova.braco}><option value="esquerdo">Esquerdo</option><option value="direito">Direito</option></select>
    </label>
    <label>Posição
      <select bind:value={nova.posicao}><option value="sentado">Sentado</option><option value="deitado">Deitado</option><option value="em pé">Em pé</option></select>
    </label>
    <label style="grid-column: span 2">Observação<input type="text" placeholder="ex.: após o treino, com dor de cabeça" bind:value={nova.obs} /></label>
  </div>
  {#if erro}<p class="error">{erro}</p>{/if}
  <button class="primary" style="margin-top:10px">Salvar pressão</button>

  {#if lista.length}
    <table style="margin-top:12px">
      <thead><tr><th>Data</th><th>Hora</th><th class="num">PA</th><th class="num">Pulso</th><th>Classe</th><th></th></tr></thead>
      <tbody>
        {#each [...lista].reverse().slice(0, 30) as r (r.id)}
          {@const c = classifyBP(r.sis, r.dia)}
          <tr title={[r.braco && 'braço ' + r.braco, r.posicao, r.fonte === 'health' ? 'Apple Health' : '', r.obs].filter(Boolean).join(' · ')}>
            <td>{formatBR(r.data)}</td><td>{r.hora}</td><td class="num">{r.sis}/{r.dia}</td><td class="num">{fmt(r.pulso)}</td>
            <td><span class="pill {c.pill}">{c.nome.replace('Hipertensão', 'HA')}</span>{#if r.fonte === 'health'} <span class="small muted">Health</span>{/if}</td>
            <td><button type="button" class="link" onclick={async () => { await deletePressure(r.id); load(); }} aria-label="Apagar">✕</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</form>
