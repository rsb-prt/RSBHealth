<script lang="ts">
  import { session } from '../lib/session.svelte';
  import { checkPassword, createProfile, defaultProfile } from '../lib/repo';
  import RestoreBackup from '../lib/ui/RestoreBackup.svelte';
  import RestoreDrive from '../lib/ui/RestoreDrive.svelte';
  import type { Profile } from '../lib/db';
  import ProfileForm from './ProfileForm.svelte';

  let escolhido = $state<Profile | null>(null);
  let senha = $state('');
  let erro = $state('');
  let criando = $state(session.profiles.length === 0);
  let novo = $state(defaultProfile());
  let novaSenha = $state('');
  let novaSenha2 = $state('');
  let ocupado = $state(false);

  async function entrar(p: Profile) {
    erro = '';
    if (!p.senha) return session.open(p);
    escolhido = p;
  }

  async function conferir(e: Event) {
    e.preventDefault();
    if (!escolhido) return;
    ocupado = true;
    const ok = await checkPassword(escolhido, senha);
    ocupado = false;
    if (ok) session.open(escolhido);
    else erro = 'Senha incorreta.';
  }

  async function criar(e: Event) {
    e.preventDefault();
    erro = '';
    if (!novo.nome.trim()) return (erro = 'Dê um nome ao perfil.');
    if (novaSenha !== novaSenha2) return (erro = 'As senhas não conferem.');
    ocupado = true;
    const p = await createProfile($state.snapshot(novo), novaSenha || null);
    await session.refresh();
    ocupado = false;
    session.open(p);
  }

  async function restaurado(p: Profile) {
    await session.refresh();
    session.open(p);
  }
</script>

<h1>RSB Health</h1>

{#if escolhido}
  <form class="card" onsubmit={conferir}>
    <h2>{escolhido.nome}</h2>
    <label>Senha<input type="password" bind:value={senha} autocomplete="current-password" /></label>
    {#if erro}<p class="error">{erro}</p>{/if}
    <div class="row" style="margin-top:10px">
      <button class="primary" disabled={ocupado}>Entrar</button>
      <button type="button" onclick={() => { escolhido = null; senha = ''; erro = ''; }}>Voltar</button>
    </div>
  </form>
{:else if criando}
  <form class="card" onsubmit={criar}>
    <h2>Novo perfil</h2>
    <p class="small muted">Cada pessoa tem o seu perfil, com dados separados. O banco de alimentos é compartilhado. Tudo fica só neste aparelho.</p>
    <ProfileForm bind:value={novo} />
    <div class="grid2" style="margin-top:8px">
      <label>Senha (opcional)<input type="password" bind:value={novaSenha} autocomplete="new-password" /></label>
      <label>Repita a senha<input type="password" bind:value={novaSenha2} autocomplete="new-password" /></label>
    </div>
    {#if erro}<p class="error">{erro}</p>{/if}
    <div class="row" style="margin-top:12px">
      <button class="primary" disabled={ocupado}>Criar perfil</button>
      {#if session.profiles.length}<button type="button" onclick={() => (criando = false)}>Cancelar</button>{/if}
    </div>
  </form>
  <div class="card">
    <h2>Já tem um backup?</h2>
    <p class="small muted">Restaure um perfil a partir do arquivo de backup criptografado.</p>
    <RestoreBackup onrestored={restaurado} />
  </div>
  <RestoreDrive onRestored={restaurado} />
{:else}
  <div class="card">
    <h2>Quem está usando?</h2>
    <ul class="list">
      {#each session.profiles as p}
        <li class="row between">
          <strong>{p.nome}</strong>
          <button class="primary" onclick={() => entrar(p)}>{p.senha ? 'Entrar com senha' : 'Entrar'}</button>
        </li>
      {/each}
    </ul>
    {#if erro}<p class="error">{erro}</p>{/if}
    <div class="row" style="margin-top:10px">
      <button onclick={() => (criando = true)}>Novo perfil ou restaurar backup</button>
    </div>
  </div>
{/if}
