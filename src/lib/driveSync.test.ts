import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// localStorage mínimo para o Node.
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };

// Drive falso em memória.
const files = new Map<string, { id: string; name: string; modifiedTime: string; content: string; appProperties: any }>();
let clock = 0;
vi.mock('./google', () => ({
  SCOPES: { drive: 'd', agenda: 'a' },
  hasToken: () => true,
  driveFind: async (name: string) => [...files.values()].find((f) => f.name === name) ?? null,
  driveList: async () => [...files.values()],
  driveRead: async (id: string) => files.get(id)!.content,
  driveWrite: async (name: string, content: string, props: any, id?: string) => {
    const f = { id: id ?? 'f' + files.size, name: id ? files.get(id)!.name : name, modifiedTime: new Date(Date.UTC(2026, 11, 1, 0, 0, ++clock)).toISOString(), content, appProperties: props };
    files.set(f.id, f);
    return f;
  },
  driveDelete: async (id: string) => files.delete(id)
}));

const { db } = await import('./db');
const repo = await import('./repo');
const sync = await import('./driveSync');

beforeEach(async () => {
  files.clear(); mem.clear();
  await db.delete();
  await db.open();
});

describe('sincronização pelo Drive (Drive simulado)', () => {
  it('envia, junta alterações do "outro aparelho" e restaura num aparelho novo', async () => {
    const p = await repo.createProfile({ ...repo.defaultProfile(), nome: 'Ricardo' }, null);
    await repo.saveMeasurement({ profileId: p.id, data: '2026-12-01', pesoKg: 90 });
    expect(await sync.enableSync(p, 'senha-forte-123')).toBe('enviar');
    expect(await sync.syncNow(p)).toBe('nada');

    // Outro aparelho grava uma medida nova no arquivo do Drive.
    const f = [...files.values()][0];
    const { decryptText, encryptText } = await import('./core/crypto');
    const remoto = JSON.parse(await decryptText(JSON.parse(f.content), 'senha-forte-123'));
    remoto.tabelas.measurements.push({ id: 'outro', profileId: p.id, data: '2026-12-02', pesoKg: 89.5 });
    const enc = await encryptText(JSON.stringify(remoto), 'senha-forte-123');
    enc.kdf = JSON.parse(f.content).kdf; // mesmo sal (a chave do outro aparelho é a mesma)
    const { deriveSyncKey, encryptWithKey } = await import('./core/crypto');
    const k = await deriveSyncKey('senha-forte-123', enc.kdf.salt, enc.kdf.iter);
    files.set(f.id, { ...f, content: JSON.stringify(await encryptWithKey(JSON.stringify(remoto), k)), modifiedTime: '2026-12-05T00:00:00.000Z' });

    // E este aparelho também mudou: junta os dois.
    await new Promise((r) => setTimeout(r, 5));
    await repo.saveMeasurement({ profileId: p.id, data: '2026-12-03', pesoKg: 89 });
    expect(await sync.syncNow(p)).toBe('juntar');
    expect((await repo.measurements(p.id)).map((m) => m.data)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);

    // Aparelho novo: banco vazio, traz do Drive com a senha.
    await db.delete(); await db.open(); mem.clear();
    const lista = await sync.remoteProfiles();
    expect(lista[0].appProperties?.perfil).toBe('Ricardo');
    const r = await sync.restoreFromDrive(lista[0].id, 'senha-forte-123');
    expect((await repo.measurements(r.id))).toHaveLength(3);
    expect(await sync.syncNow(r)).toBe('nada');
    await expect(sync.restoreFromDrive(lista[0].id, 'errada')).rejects.toThrow();
  });
});
