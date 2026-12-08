<script lang="ts">
  import { session, download } from '../lib/session.svelte';
  import { deleteProfile, encryptedBackup, setProfilePassword, updateProfile, weeklyPlan } from '../lib/repo';
  import { today } from '../lib/core/dates';
  import type { Profile } from '../lib/db';
  import ProfileForm from './ProfileForm.svelte';
  import RestoreBackup from '../lib/ui/RestoreBackup.svelte';

  const profile = session.profile!;
  let form = $state({ ...$state.snapshot(profile) });
  let msg = $state('');
  let erro = $state('');

  async function salvar(e: Event) {
    e.preventDefault();
    await updateProfile({ ...$state.snapshot(form), senha: profile.senha } as Profile);
    await session.refresh();
    await weeklyPlan(session.profile!, today(), true);
    msg = 'Perfil salvo e meta da semana recalculada.';
  }

  let s1 = $state(''), s2 = $state('');
  async function trocarSenha(e: Event) {
    e.preventDefault();
    erro = '';
    if (s1 !== s2) return (erro = 'As senhas não conferem.');
    await setProfilePassword(session.profile!, s1 || null);
    await session.refresh();
    msg = s1 ? 'Senha alterada.' : 'Senha removida.';
    s1 = s2 = '';
  }

  let bk = $state(''), bk2 = $state(''), bkMsg = $state(''), bkErro = $state('');
  async function backup(e: Event) {
    e.preventDefault();
    bkErro = '';
    if (bk.length < 8) return (bkErro = 'Use uma senha de pelo menos 8 caracteres.');
    if (bk !== bk2) return (bkErro = 'As senhas não conferem.');
    const enc = await encryptedBackup(profile.id, bk);
    download(`rsbhealth-${profile.nome.toLowerCase().replace(/\W+/g, '-')}-${today()}.healthbackup`, JSON.stringify(enc));
    bk = bk2 = '';
    bkMsg = 'Backup gerado. Guarde o arquivo no iCloud Drive ou no Drive; sem a senha ele não pode ser lido, nem recuperado.';
  }

  let confirmar = $state('');
  async function apagar() {
    if (confirmar !== profile.nome) return;
    await deleteProfile(profile.id);
    session.close();
    await session.refresh();
  }

  let persistente = $state<boolean | null>(null);
  navigator.storage?.persisted?.().then((p) => (persistente = p));
</script>

<h1>Perfil e backup</h1>

<form class="card" onsubmit={salvar}>
  <h2>Perfil e metas</h2>
  <ProfileForm bind:value={form} />
  <p class="small muted">Pontos de partida do estudo: proteína 1,8–2,2 g/kg, carboidrato 75–130 g, gordura mínima 0,6 g/kg, perda de 0,5–0,7% do peso por semana. Vale validar com um nutricionista.</p>
  {#if msg}<p class="small" style="color:var(--ok)">{msg}</p>{/if}
  <button class="primary">Salvar</button>
</form>

<form class="card" onsubmit={trocarSenha}>
  <h2>Senha do perfil</h2>
  <p class="small muted" style="margin-top:0">Pedida ao abrir o app e ao trocar de perfil. Deixe em branco para tirar a senha.</p>
  <div class="grid2">
    <label>Nova senha<input type="password" bind:value={s1} autocomplete="new-password" /></label>
    <label>Repita<input type="password" bind:value={s2} autocomplete="new-password" /></label>
  </div>
  {#if erro}<p class="error">{erro}</p>{/if}
  <button style="margin-top:10px">Salvar senha</button>
</form>

<form class="card" onsubmit={backup}>
  <h2>Backup criptografado</h2>
  <p class="small muted" style="margin-top:0">
    Gera um arquivo com todos os dados deste perfil, criptografado (AES-GCM) com a senha abaixo. Use também para passar os dados para outro aparelho.
    O backup automático no Google Drive vem na fase 2.
  </p>
  <div class="grid2">
    <label>Senha do backup<input type="password" bind:value={bk} autocomplete="new-password" /></label>
    <label>Repita<input type="password" bind:value={bk2} autocomplete="new-password" /></label>
  </div>
  {#if bkErro}<p class="error">{bkErro}</p>{/if}
  {#if bkMsg}<p class="small" style="color:var(--ok)">{bkMsg}</p>{/if}
  <button class="primary" style="margin-top:10px">Gerar backup</button>
  <h3>Restaurar</h3>
  <RestoreBackup onrestored={async (p) => { await session.refresh(); session.open(p); location.hash = '/hoje'; }} />
</form>

<div class="card">
  <h2>Armazenamento</h2>
  <p class="small">
    {#if persistente === true}O navegador marcou os dados como persistentes.
    {:else if persistente === false}O navegador ainda não garantiu os dados. No iPhone, instale o app na tela inicial (Compartilhar › Adicionar à Tela de Início) e faça backups.
    {:else}—{/if}
  </p>
</div>

<div class="card">
  <h2>Apagar perfil</h2>
  <p class="small muted" style="margin-top:0">Apaga todos os dados deste perfil neste aparelho. Digite o nome do perfil para confirmar.</p>
  <div class="row"><input class="grow" bind:value={confirmar} placeholder={profile.nome} style="width:auto;flex:1" /><button class="danger" disabled={confirmar !== profile.nome} onclick={apagar}>Apagar</button></div>
</div>
