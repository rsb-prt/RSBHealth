<script lang="ts">
  import { session } from '../lib/session.svelte';
</script>

<h1>Mais</h1>
<div class="card">
  <ul class="list">
    <li><a href="#/exames" class="row between" style="color:inherit;text-decoration:none"><span><strong>Exames laboratoriais</strong><br /><span class="small muted">Histórico por indicador, com faixa de referência</span></span>›</a></li>
    <li><a href="#/rotina" class="row between" style="color:inherit;text-decoration:none"><span><strong>Rotina e agenda</strong><br /><span class="small muted">Treinos, medições e estudo; arquivo para o Calendário</span></span>›</a></li>
    <li><a href="#/google" class="row between" style="color:inherit;text-decoration:none"><span><strong>Google Drive e Agenda</strong><br /><span class="small muted">Sincronização criptografada entre aparelhos; rotina no Google Agenda</span></span>›</a></li>
    <li><a href="#/ajustes" class="row between" style="color:inherit;text-decoration:none"><span><strong>Perfil, metas e backup</strong><br /><span class="small muted">Dados do perfil, senha, backup criptografado</span></span>›</a></li>
  </ul>
</div>
<button onclick={() => session.close()}>Trocar de perfil</button>
