import type { Profile } from './db';
import { listProfiles } from './repo';

/** Perfil aberto neste aparelho. A senha é pedida de novo quando o app é reaberto. */
class Session {
  profile = $state<Profile | null>(null);
  profiles = $state<Profile[]>([]);

  async load() {
    this.profiles = await listProfiles();
    const last = localStorage.getItem('perfilAtual');
    const unlocked = sessionStorage.getItem('desbloqueado');
    const p = this.profiles.find((x) => x.id === last);
    if (p && (!p.senha || unlocked === p.id)) this.profile = p;
  }

  open(p: Profile) {
    this.profile = p;
    localStorage.setItem('perfilAtual', p.id);
    sessionStorage.setItem('desbloqueado', p.id);
  }

  async refresh() {
    this.profiles = await listProfiles();
    if (this.profile) this.profile = this.profiles.find((x) => x.id === this.profile!.id) ?? null;
  }

  close() {
    this.profile = null;
    sessionStorage.removeItem('desbloqueado');
  }
}

export const session = new Session();

/** Roteador simples por hash (#/hoje), que funciona no GitHub Pages. */
class Router {
  path = $state(location.hash.slice(1) || '/hoje');
  constructor() {
    addEventListener('hashchange', () => (this.path = location.hash.slice(1) || '/hoje'));
  }
  go(p: string) { location.hash = p; }
}
export const router = new Router();

export function download(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fmt(v: number | null | undefined, d = 0): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
}
