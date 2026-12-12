/** Sincronização do perfil pelo Drive (arquivo criptografado na pasta oculta do app) e rotina no Google Agenda. */
import { changedAt, getLocal, setLocal, db, type Profile } from './db';
import { applyContent, exportProfile, routine, type BackupContent } from './repo';
import { decryptText, decryptWithKey, deriveSyncKey, encryptWithKey, type EncryptedFile, type SyncKey } from './core/crypto';
import { decideSync, mergeContent, syncFileName, type SyncAction, type SyncState } from './core/sync';
import { blockToGoogleEvent } from './core/ics';
import { today } from './core/dates';
import * as g from './google';

const keyId = (pid: string) => 'syncKey:' + pid;
export const syncKey = (pid: string) => getLocal<SyncKey>(keyId(pid));
export function syncState(pid: string): SyncState | null {
  const s = localStorage.getItem('driveSync:' + pid);
  return s ? JSON.parse(s) : null;
}
const setState = (pid: string, s: SyncState | null) => (s ? localStorage.setItem('driveSync:' + pid, JSON.stringify(s)) : localStorage.removeItem('driveSync:' + pid));

async function upload(p: Profile, k: SyncKey, content: BackupContent, id?: string) {
  const enc = await encryptWithKey(JSON.stringify(content), k);
  const f = await g.driveWrite(syncFileName(p.id), JSON.stringify(enc), { perfil: p.nome, app: 'rsbhealth' }, id);
  setState(p.id, { remotoEm: f.modifiedTime, em: Date.now() });
}

/** Sincroniza um perfil. Devolve o que foi feito. */
export async function syncNow(p: Profile): Promise<SyncAction> {
  const k = await syncKey(p.id);
  if (!k) throw new Error('Sincronização não ativada neste aparelho.');
  const file = await g.driveFind(syncFileName(p.id));
  const acao = decideSync(file?.modifiedTime ?? null, syncState(p.id), changedAt());
  if (acao === 'nada') { setState(p.id, { ...syncState(p.id)!, em: Date.now() }); return acao; }
  if (acao === 'enviar') { await upload(p, k, await exportProfile(p.id), file?.id); return acao; }
  const remoto = JSON.parse(await decryptWithKey(JSON.parse(await g.driveRead(file!.id)) as EncryptedFile, k)) as BackupContent;
  if (acao === 'baixar') {
    await applyContent(remoto);
    setState(p.id, { remotoEm: file!.modifiedTime, em: Date.now() });
    return acao;
  }
  const junto = mergeContent(await exportProfile(p.id), remoto);
  await applyContent(junto);
  await upload(p, k, junto, file!.id);
  return acao;
}

/**
 * Ativa neste aparelho. Se o perfil já tem arquivo no Drive (outro aparelho), a senha precisa abrir esse
 * arquivo; senão, cria uma chave nova.
 */
export async function enableSync(p: Profile, senha: string): Promise<SyncAction> {
  const file = await g.driveFind(syncFileName(p.id));
  let k: SyncKey;
  if (file) {
    const enc = JSON.parse(await g.driveRead(file.id)) as EncryptedFile;
    await decryptText(enc, senha); // confere a senha
    k = await deriveSyncKey(senha, enc.kdf.salt, enc.kdf.iter);
  } else {
    k = await deriveSyncKey(senha);
  }
  await setLocal(keyId(p.id), k);
  setState(p.id, null);
  return syncNow(p);
}

export async function disableSync(pid: string, apagarDoDrive = false) {
  if (apagarDoDrive) {
    const f = await g.driveFind(syncFileName(pid));
    if (f) await g.driveDelete(f.id);
  }
  await db.local.delete(keyId(pid));
  setState(pid, null);
}

/** Aparelho novo: lista os perfis que estão no Drive. */
export async function remoteProfiles() {
  return (await g.driveList()).filter((f) => f.name.startsWith('rsbhealth-'));
}

export async function restoreFromDrive(fileId: string, senha: string): Promise<Profile> {
  const enc = JSON.parse(await g.driveRead(fileId)) as EncryptedFile;
  const content = JSON.parse(await decryptText(enc, senha)) as BackupContent;
  const p = await applyContent(content);
  await setLocal(keyId(p.id), await deriveSyncKey(senha, enc.kdf.salt, enc.kdf.iter));
  const f = (await g.driveList()).find((x) => x.id === fileId);
  setState(p.id, { remotoEm: f?.modifiedTime ?? null, em: Date.now() });
  return p;
}

/** Sincroniza em silêncio quando já há permissão nesta sessão (sem abrir janela). */
export async function autoSync(p: Profile): Promise<SyncAction | null> {
  if (!g.hasToken(g.SCOPES.drive) || !(await syncKey(p.id))) return null;
  try { return await syncNow(p); } catch { return null; }
}

/* ---------- Google Agenda ---------- */

/** Recria os eventos da rotina na agenda "Health App" (criada pelo app; nenhuma outra agenda é tocada). */
export async function pushRoutine(p: Profile): Promise<number> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  let calId = await getLocal<string>('agenda:' + p.id);
  if (!calId || !(await g.calendarExists(calId))) {
    calId = await g.calendarCreate('Health App', tz);
    await setLocal('agenda:' + p.id, calId);
  }
  for (const e of await g.eventsList(calId)) await g.eventDelete(calId, e.id);
  const blocos = (await routine(p.id)).filter((b) => b.ativo && b.dias.length);
  for (const b of blocos) await g.eventInsert(calId, blockToGoogleEvent(b, today(), tz));
  await setLocal('agendaEnviadaEm:' + p.id, new Date().toISOString());
  return blocos.length;
}
