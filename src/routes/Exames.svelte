<script lang="ts">
  import { onMount } from 'svelte';
  import { session, fmt } from '../lib/session.svelte';
  import { addExamResult, deleteExamResult, examIndicators, examResults, importExams } from '../lib/repo';
  import { bigChange, rangeStatus, validateExamFile, type ExamIndicator, type ExamResult } from '../lib/core/exams';
  import { formatBR, today } from '../lib/core/dates';
  import Chart from '../lib/ui/Chart.svelte';

  const profile = session.profile!;
  let inds = $state<ExamIndicator[]>([]);
  let res = $state<ExamResult[]>([]);
  let aberto = $state<string | null>(null);
  let msg = $state('');
  let erros = $state<string[]>([]);
  let soFora = $state(false);

  async function load() {
    inds = (await examIndicators(profile.id)).sort((a, b) => a.grupo.localeCompare(b.grupo) || a.nome.localeCompare(b.nome));
    res = await examResults(profile.id);
  }
  onMount(load);

  const porInd = $derived.by(() => {
    const m = new Map<string, ExamResult[]>();
    for (const r of res) { if (!m.has(r.indicador)) m.set(r.indicador, []); m.get(r.indicador)!.push(r); }
    for (const l of m.values()) l.sort((a, b) => a.data.localeCompare(b.data));
    return m;
  });
  const ultimo = (id: string) => porInd.get(id)?.at(-1);
  const statusDe = (r: ExamResult | undefined) => (r ? rangeStatus(r.valor, r.ref_min, r.ref_max) : 'sem faixa');
  const grupos = $derived([...new Set(inds.map((i) => i.grupo))]);
  const datas = $derived([...new Set(res.map((r) => r.data))].sort().reverse());

  async function importar(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    msg = ''; erros = [];
    let json: unknown;
    try { json = JSON.parse(await f.text()); } catch { erros = ['O arquivo não é um JSON válido.']; return; }
    const v = validateExamFile(json);
    if (!v.ok) { erros = v.errors; return; }
    const r = await importExams(profile.id, v.file);
    msg = `${r.indicadores} indicadores e ${r.resultados} resultados importados${r.ignorados ? `; ${r.ignorados} já existiam` : ''}.`;
    input.value = '';
    await load();
  }

  // Novo resultado manual
  let novo = $state({ indicador: '', data: today(), valor: null as number | null, laboratorio: '' });
  async function salvar(e: Event) {
    e.preventDefault();
    const ind = inds.find((i) => i.id === novo.indicador);
    if (!ind || novo.valor == null) return;
    await addExamResult({ profileId: profile.id, indicador: ind.id, data: novo.data, valor: novo.valor, ref_min: ind.ref_min, ref_max: ind.ref_max, laboratorio: novo.laboratorio || undefined });
    novo = { ...novo, valor: null };
    await load();
  }
  const cls = (s: string) => (s === 'normal' ? 'ok' : s === 'sem faixa' ? '' : 'bad');
</script>

<h1>Exames</h1>

<div class="card">
  <h2>Importar</h2>
  <p class="small muted" style="margin-top:0">Arquivo .json gerado a partir dos laudos. Resultados já existentes (mesmo indicador e data) são ignorados.</p>
  <input type="file" accept=".json,application/json" onchange={importar} />
  {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
  {#if erros.length}<div class="error">{#each erros as e}<div>{e}</div>{/each}</div>{/if}
</div>

{#if inds.length}
  <label class="row" style="margin-bottom:10px; color:var(--ink)"><input type="checkbox" bind:checked={soFora} /> Só valores fora da faixa no último exame</label>
  {#each grupos as g}
    {@const lista = inds.filter((i) => i.grupo === g && (!soFora || ['acima', 'abaixo'].includes(statusDe(ultimo(i.id)))))}
    {#if lista.length}
      <div class="card">
        <h2>{g}</h2>
        <ul class="list">
          {#each lista as i (i.id)}
            {@const u = ultimo(i.id)}
            {@const s = statusDe(u)}
            {@const ch = bigChange(porInd.get(i.id) ?? [])}
            <li>
              <button class="link" style="width:100%; text-align:left; color:inherit; display:flex; justify-content:space-between" onclick={() => (aberto = aberto === i.id ? null : i.id)}>
                <span class="small"><strong>{i.nome}</strong><br /><span class="muted">{i.ref_texto ?? 'sem faixa'}{u ? ' · ' + formatBR(u.data) : ''}</span></span>
                <span style="text-align:right">
                  {#if u}<strong>{fmt(u.valor, 2)}</strong> <span class="small muted">{i.unidade ?? ''}</span><br />{/if}
                  {#if s !== 'sem faixa'}<span class="pill {cls(s)}">{s}</span>{/if}
                  {#if ch != null}<span class="pill warn">{ch > 0 ? '+' : ''}{fmt(ch * 100)}%</span>{/if}
                </span>
              </button>
              {#if aberto === i.id}
                {@const rs = porInd.get(i.id) ?? []}
                <Chart decimals={2} unit={i.unidade ?? ''} band={{ min: u?.ref_min ?? i.ref_min, max: u?.ref_max ?? i.ref_max }} series={[{ label: i.nome, points: rs.map((r) => ({ x: r.data, y: r.valor })), dots: true }]} />
                <table>
                  <tbody>
                    {#each [...rs].reverse() as r (r.id)}
                      <tr><td>{formatBR(r.data)}</td><td class="num">{fmt(r.valor, 2)}</td><td><span class="pill {cls(statusDe(r))}">{statusDe(r)}</span></td><td class="small muted">{r.laboratorio ?? ''}</td>
                        <td><button class="link" onclick={async () => { await deleteExamResult(r.id); load(); }} aria-label="Apagar">✕</button></td></tr>
                    {/each}
                  </tbody>
                </table>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  {/each}

  <form class="card" onsubmit={salvar}>
    <h2>Novo resultado</h2>
    <div class="grid2">
      <label style="grid-column: span 2">Indicador
        <select bind:value={novo.indicador} required>
          <option value="">Escolha…</option>
          {#each inds as i}<option value={i.id}>{i.grupo} · {i.nome}</option>{/each}
        </select>
      </label>
      <label>Data da coleta<input type="date" bind:value={novo.data} /></label>
      <label>Valor<input type="number" step="any" bind:value={novo.valor} required /></label>
      <label style="grid-column: span 2">Laboratório (opcional)<input bind:value={novo.laboratorio} /></label>
    </div>
    <button class="primary" style="margin-top:10px">Salvar</button>
  </form>
  <p class="small muted">Datas com exames: {datas.map(formatBR).join(', ')}. O app compara números; a interpretação clínica é do seu médico.</p>
{/if}
