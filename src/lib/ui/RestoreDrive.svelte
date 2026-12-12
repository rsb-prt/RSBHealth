<script lang="ts">
  import { remoteProfiles, restoreFromDrive } from '../driveSync';
  import { clientId, setClientId, type DriveFile } from '../google';
  import type { Profile } from '../db';

  /** Aparelho novo: traz um perfil que outro aparelho sincronizou no Drive. */
  let { onRestored }: { onRestored: (p: Profile) => void } = $props();
  let arquivos = $state<DriveFile[] | null>(null);
  let escolhido = $state<DriveFile | null>(null);
  let senha = $state('');
  let cid = $state(clientId());
  let erro = $state('');
  let ocupado = $state(false);

  async function listar() {
    erro = ''; ocupado = true;
    try {
      if (cid !== clientId()) setClientId(cid);
      arquivos = await remoteProfiles();
    } catch (e) { erro = e instanceof Error ? e.message : String(e); }
    ocupado = false;
  }
  async function restaurar(e: Event) {
    e.preventDefault();
    if (!escolhido) return;
    erro = ''; ocupado = true;
    try { onRestored(await restoreFromDrive(escolhido.id, senha)); } catch (e) { erro = e instanceof Error ? e.message : String(e); }
    ocupado = false;
  }
</script>

<div class="card">
  <h2>Trazer do Google Drive</h2>
  {#if !clientId()}<label>ID do cliente Google<input bind:value={cid} placeholder="…apps.googleusercontent.com" /></label>{/if}
  {#if arquivos === null}
    <p class="small muted">Para usar num aparelho novo um perfil que já sincroniza em outro.</p>
    <button type="button" disabled={ocupado || !cid} onclick={listar}>{ocupado ? 'Conectando…' : 'Conectar ao Google'}</button>
  {:else if !arquivos.length}
    <p class="small muted">Nenhum perfil sincronizado nesta conta Google.</p>
  {:else}
    <form onsubmit={restaurar}>
      {#each arquivos as f}
        <label class="row" style="color:var(--ink)"><input type="radio" name="perfil" style="width:auto" onchange={() => (escolhido = f)} /> {f.appProperties?.perfil ?? f.name} <span class="small muted">· {new Date(f.modifiedTime).toLocaleString('pt-BR')}</span></label>
      {/each}
      <label style="margin-top:8px">Senha de sincronização<input type="password" bind:value={senha} /></label>
      <button class="primary" style="margin-top:8px" disabled={!escolhido || !senha || ocupado}>{ocupado ? 'Trazendo…' : 'Trazer este perfil'}</button>
    </form>
  {/if}
  {#if erro}<p class="error">{erro}</p>{/if}
</div>
