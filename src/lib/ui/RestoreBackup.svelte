<script lang="ts">
  import { restoreBackup } from '../repo';
  import type { Profile } from '../db';
  let { onrestored }: { onrestored: (p: Profile) => void } = $props();
  let file = $state<File | null>(null);
  let senha = $state('');
  let erro = $state('');
  let ocupado = $state(false);

  async function go(e: Event) {
    e.preventDefault();
    if (!file) return;
    erro = ''; ocupado = true;
    try {
      onrestored(await restoreBackup(JSON.parse(await file.text()), senha));
    } catch (x) {
      erro = x instanceof SyntaxError ? 'O arquivo não é um backup válido.' : x instanceof Error ? x.message : String(x);
    }
    ocupado = false;
  }
</script>

<form onsubmit={go}>
  <input type="file" accept=".json,.healthbackup,application/json" onchange={(e) => (file = (e.target as HTMLInputElement).files?.[0] ?? null)} />
  {#if file}
    <label style="margin-top:8px">Senha do backup<input type="password" bind:value={senha} /></label>
    <p class="small muted">Os dados deste perfil neste aparelho serão substituídos pelos do backup.</p>
    <button class="primary" disabled={ocupado}>Restaurar</button>
  {/if}
  {#if erro}<p class="error">{erro}</p>{/if}
</form>
