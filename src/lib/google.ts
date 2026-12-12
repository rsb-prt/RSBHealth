/**
 * Acesso ao Google pelo navegador (Google Identity Services, modelo de token), sem servidor.
 * Permissões mínimas: a pasta oculta do app no Drive e as agendas criadas pelo próprio app.
 */

export const SCOPES = {
  drive: 'https://www.googleapis.com/auth/drive.appdata',
  agenda: 'https://www.googleapis.com/auth/calendar.app.created'
};

/** ID público do cliente OAuth (não é segredo). Pode ser trocado em Ajustes › Google. */
const CLIENT_ID_PADRAO = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '71814571617-2nab6frgvmacu7u6a9e2m9191sbsk2km.apps.googleusercontent.com';
export const clientId = () => localStorage.getItem('googleClientId') || CLIENT_ID_PADRAO;
export const setClientId = (id: string) => (id ? localStorage.setItem('googleClientId', id.trim()) : localStorage.removeItem('googleClientId'));

declare global {
  interface Window { google?: any }
}

let gis: Promise<void> | null = null;
function loadGis(): Promise<void> {
  gis ??= new Promise((ok, fail) => {
    if (window.google?.accounts?.oauth2) return ok();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => { gis = null; fail(new Error('Sem conexão com o Google.')); };
    document.head.appendChild(s);
  });
  return gis;
}

let token: { valor: string; expira: number; escopos: Set<string> } | null = null;

export const hasToken = (scope: string) => !!token && token.expira > Date.now() + 60_000 && token.escopos.has(scope);

/** Pede (ou reaproveita) o token. A primeira vez abre a janela do Google: chame a partir de um toque. */
export async function getToken(scopes: string[]): Promise<string> {
  if (token && token.expira > Date.now() + 60_000 && scopes.every((s) => token!.escopos.has(s))) return token.valor;
  const id = clientId();
  if (!id) throw new Error('Falta o ID do cliente Google (Ajustes › Google).');
  await loadGis();
  const todos = [...new Set([...(token?.escopos ?? []), ...scopes])];
  return new Promise((ok, fail) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: todos.join(' '),
      callback: (r: any) => {
        if (r.error) return fail(new Error('Google recusou: ' + (r.error_description ?? r.error)));
        token = { valor: r.access_token, expira: Date.now() + Number(r.expires_in) * 1000, escopos: new Set(String(r.scope).split(' ')) };
        if (!scopes.every((s) => token!.escopos.has(s))) return fail(new Error('A permissão pedida não foi concedida.'));
        ok(token.valor);
      },
      error_callback: (e: any) => fail(new Error(e?.type === 'popup_closed' ? 'Janela do Google fechada.' : 'Não foi possível abrir a janela do Google.'))
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token.valor, () => {});
  token = null;
}

async function api(url: string, init: RequestInit & { scope: string }): Promise<Response> {
  const t = await getToken([init.scope]);
  const r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + t, ...(init.headers ?? {}) } });
  if (r.status === 401) token = null;
  if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`Google respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

/* ---------- Drive: pasta oculta do app ---------- */

export interface DriveFile { id: string; name: string; modifiedTime: string; appProperties?: Record<string, string> }
const D = 'https://www.googleapis.com/drive/v3/files';
const U = 'https://www.googleapis.com/upload/drive/v3/files';

export async function driveList(): Promise<DriveFile[]> {
  const r = await api(`${D}?spaces=appDataFolder&fields=files(id,name,modifiedTime,appProperties)&pageSize=100`, { scope: SCOPES.drive });
  return (await r.json()).files ?? [];
}
export async function driveFind(name: string): Promise<DriveFile | null> {
  const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}'`);
  const r = await api(`${D}?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime,appProperties)`, { scope: SCOPES.drive });
  return (await r.json()).files?.[0] ?? null;
}
export async function driveRead(id: string): Promise<string> {
  return (await api(`${D}/${id}?alt=media`, { scope: SCOPES.drive })).text();
}
/** Cria ou substitui o arquivo; devolve o modifiedTime novo. */
export async function driveWrite(name: string, content: string, props: Record<string, string>, id?: string): Promise<DriveFile> {
  const meta = id ? { appProperties: props } : { name, parents: ['appDataFolder'], appProperties: props };
  const bound = 'rsb' + Math.random().toString(36).slice(2);
  const body = `--${bound}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bound}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${bound}--`;
  const url = `${U}${id ? '/' + id : ''}?uploadType=multipart&fields=id,name,modifiedTime,appProperties`;
  const r = await api(url, { scope: SCOPES.drive, method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + bound }, body });
  return r.json();
}
export async function driveDelete(id: string) {
  await api(`${D}/${id}`, { scope: SCOPES.drive, method: 'DELETE' });
}

/* ---------- Agenda: só a agenda criada pelo app ---------- */

const C = 'https://www.googleapis.com/calendar/v3';

export async function calendarCreate(summary: string, timeZone: string): Promise<string> {
  const r = await api(`${C}/calendars`, { scope: SCOPES.agenda, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary, timeZone }) });
  return (await r.json()).id;
}
export async function calendarExists(id: string): Promise<boolean> {
  const r = await api(`${C}/calendars/${encodeURIComponent(id)}`, { scope: SCOPES.agenda });
  return r.ok;
}
export async function eventsList(calId: string): Promise<{ id: string }[]> {
  const r = await api(`${C}/calendars/${encodeURIComponent(calId)}/events?maxResults=2500&fields=items(id)`, { scope: SCOPES.agenda });
  return (await r.json()).items ?? [];
}
export async function eventInsert(calId: string, ev: unknown): Promise<string> {
  const r = await api(`${C}/calendars/${encodeURIComponent(calId)}/events`, { scope: SCOPES.agenda, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ev) });
  return (await r.json()).id;
}
export async function eventDelete(calId: string, id: string) {
  await api(`${C}/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(id)}`, { scope: SCOPES.agenda, method: 'DELETE' });
}
