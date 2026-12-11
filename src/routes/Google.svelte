<script lang="ts">
  import { onMount } from 'svelte';
  import { session } from '../lib/session.svelte';
  import { clientId, setClientId } from '../lib/google';
  import { disableSync, enableSync, pushRoutine, syncKey, syncNow, syncState } from '../lib/driveSync';
  import { getLocal } from '../lib/db';

  const profile = session.profile!;
  let ativo = $state(false);
  let ultimo = $state<string | null>(null);
  let senha = $state(''), senha2 = $state('');
  let ocupado = $state(false);
  let msg = $state(''), erro = $state('');
  let agendaEm = $state<string | null>(null);
  let cid = $state(clientId());
  let mostrarCid = $state(!clientId());

  const NOMES = { enviar: 'Dados enviados ao Drive.', baixar: 'Dados atualizados com o que veio do Drive.', juntar: 'Dados deste aparelho e do Drive juntados.', nada: 'Tudo em dia.' };

  async function status() {
    ativo = !!(await syncKey(profile.id));
    const s = syncState(profile.id);
    ultimo = s ? new Date(s.em).toLocaleString('pt-BR') : null;
    agendaEm = (await getLocal<string>('agendaEnviadaEm:' + profile.id)) ?? null;
  }
  onMount(status);

  async function run(f: () => Promise<string>) {
    ocupado = true; msg = ''; erro = '';
    try { msg = await f(); } catch (e) { erro = e instanceof Error ? e.message : String(e); }
    ocupado = false;
    await session.refresh();
    await status();
  }
  const ativar = (e: Event) => {
    e.preventDefault();
    if (senha.length < 8) return (erro = 'Use uma senha de pelo menos 8 caracteres.');
    if (senha !== senha2) return (erro = 'As senhas não conferem.');
    run(async () => { const a = await enableSync(profile, senha); senha = senha2 = ''; return 'Sincronização ativada. ' + NOMES[a]; });
  };
  const sincronizar = () => run(async () => NOMES[await syncNow(session.profile!)]);
  const desativar = (apagar: boolean) => {
    if (apagar && !confirm('Apagar o arquivo deste perfil no Drive? Os outros aparelhos deixam de sincronizar.')) return;
    run(async () => { await disableSync(profile.id, apagar); return apagar ? 'Desativado e arquivo apagado do Drive.' : 'Desativado neste aparelho.'; });
  };
  const agenda = () => run(async () => `Rotina enviada: ${await pushRoutine(profile)} blocos na agenda "Health App".`);
  function salvarCid() { setClientId(cid); cid = clientId(); mostrarCid = false; msg = 'ID do cliente salvo.'; }
</script>

<p><a href="#/mais">‹ Mais</a></p>
<h1>Google Drive e Agenda</h1>

{#if mostrarCid || !clientId()}
  <div class="card">
    <h2>ID do cliente Google</h2>
    <p class="small muted" style="margin-top:0">Criado no Google Cloud Console (cliente "Aplicativo da Web", origem https://rsb-prt.github.io). Termina em .apps.googleusercontent.com. Não é senha.</p>
    <input bind:value={cid} placeholder="123…apps.googleusercontent.com" />
    <button type="button" style="margin-top:8px" onclick={salvarCid}>Salvar</button>
  </div>
{/if}

<div class="card">
  <h2>Sincronização pelo Drive</h2>
  <p class="small muted" style="margin-top:0">Os dados do perfil (e as receitas e a lista de compras da casa) vão criptografados com a sua senha de sincronização para a pasta oculta do app no seu Drive. Nem o Google nem quem abrir o Drive consegue ler; o app não vê seus outros arquivos. Sem a senha, os dados não podem ser recuperados.</p>
  {#if ativo}
    <p class="small"><span class="pill ok">ativa</span> {ultimo ? 'Última sincronização: ' + ultimo : ''}</p>
    <div class="row">
      <button class="primary" type="button" disabled={ocupado} onclick={sincronizar}>{ocupado ? 'Sincronizando…' : 'Sincronizar agora'}</button>
      <button type="button" disabled={ocupado} onclick={() => desativar(false)}>Desativar neste aparelho</button>
    </div>
    <p class="small muted">Depois de autorizar uma vez, o app sincroniza sozinho ao abrir e ao sair, enquanto a permissão do Google valer (cerca de 1 hora); depois disso, toque em Sincronizar. Se dois aparelhos mudaram ao mesmo tempo, o app junta os dados linha a linha (o que foi apagado num aparelho pode voltar se o outro ainda tiver).</p>
    <button type="button" class="link" onclick={() => desativar(true)}>Apagar o arquivo deste perfil do Drive</button>
  {:else}
    <form onsubmit={ativar}>
      <div class="grid2">
        <label>Senha de sincronização<input type="password" autocomplete="new-password" bind:value={senha} /></label>
        <label>Repita<input type="password" autocomplete="new-password" bind:value={senha2} /></label>
      </div>
      <p class="small muted">Use a mesma senha em todos os aparelhos. Se este perfil já está no Drive (outro aparelho), digite a senha usada lá.</p>
      <button class="primary" disabled={ocupado}>{ocupado ? 'Conectando…' : 'Conectar ao Google e ativar'}</button>
    </form>
  {/if}
</div>

<div class="card">
  <h2>Google Agenda</h2>
  <p class="small muted" style="margin-top:0">Cria uma agenda separada, "Health App", e coloca nela os blocos ativos da <a href="#/rotina">rotina</a> como eventos semanais, com os títulos da rotina (sem peso, dieta ou exames). O app só tem acesso às agendas que ele mesmo criou. Ao enviar de novo, os eventos dessa agenda são refeitos.</p>
  <button type="button" disabled={ocupado} onclick={agenda}>Enviar rotina para o Google Agenda</button>
  {#if agendaEm}<p class="small muted">Último envio: {new Date(agendaEm).toLocaleString('pt-BR')}</p>{/if}
</div>

{#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
{#if erro}<p class="error">{erro}</p>{/if}
{#if clientId() && !mostrarCid}<button type="button" class="link" onclick={() => (mostrarCid = true)}>Trocar o ID do cliente Google</button>{/if}
