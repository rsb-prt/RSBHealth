import { describe, expect, it } from 'vitest';
import { decideSync, mergeContent } from './sync';

describe('sincronização', () => {
  const ult = { remotoEm: '2026-12-10T10:00:00Z', em: 1000 };
  it('decide o que fazer', () => {
    expect(decideSync(null, null, 0)).toBe('enviar');
    expect(decideSync('x', null, 0)).toBe('juntar');
    expect(decideSync(ult.remotoEm, ult, 500)).toBe('nada');
    expect(decideSync(ult.remotoEm, ult, 2000)).toBe('enviar');
    expect(decideSync('2026-12-11T10:00:00Z', ult, 500)).toBe('baixar');
    expect(decideSync('2026-12-11T10:00:00Z', ult, 2000)).toBe('juntar');
  });
  it('junta linha a linha, com o local vencendo', () => {
    const base = { perfil: { id: 'p' }, alimentosProprios: [], tabelas: {} as Record<string, unknown[]> };
    const local = { ...base, receitas: [{ id: 'r1', nome: 'local' }], tabelas: { logs: [{ id: 'a', g: 1 }, { id: 'b', g: 2 }], health: [{ date: 'd1', w: 80 }] } };
    const remoto = { ...base, receitas: [{ id: 'r1', nome: 'remoto' }, { id: 'r2' }], tabelas: { logs: [{ id: 'b', g: 9 }, { id: 'c', g: 3 }], health: [{ date: 'd1', w: 81 }, { date: 'd2', w: 79 }], menus: [{ semana: 's' }] } };
    const m = mergeContent(local as any, remoto as any);
    expect(m.tabelas.logs).toHaveLength(3);
    expect((m.tabelas.logs as any[]).find((r) => r.id === 'b').g).toBe(2);
    expect(m.tabelas.health).toHaveLength(2);
    expect((m.tabelas.health as any[]).find((r) => r.date === 'd1').w).toBe(80);
    expect(m.tabelas.menus).toHaveLength(1);
    expect(m.receitas!.map((r: any) => r.nome ?? r.id).sort()).toEqual(['local', 'r2']);
  });
});

import { decryptText, decryptWithKey, deriveSyncKey, encryptWithKey } from './crypto';
describe('chave de sincronização', () => {
  it('outro aparelho com a mesma senha e o mesmo sal abre o arquivo; a senha também abre como backup', async () => {
    const a = await deriveSyncKey('senha-longa-1', undefined, 1000);
    const f = await encryptWithKey('{"x":1}', a);
    const b = await deriveSyncKey('senha-longa-1', f.kdf.salt, 1000);
    expect(await decryptWithKey(f, b)).toBe('{"x":1}');
    expect(await decryptText(f, 'senha-longa-1')).toBe('{"x":1}');
    const c = await deriveSyncKey('outra', f.kdf.salt, 1000);
    await expect(decryptWithKey(f, c)).rejects.toThrow();
  });
});

import { blockToGoogleEvent } from './ics';
describe('Google Agenda', () => {
  it('converte bloco da rotina em evento recorrente', () => {
    const ev = blockToGoogleEvent({ id: 'b', titulo: 'Treino', categoria: 'Treino', dias: [3, 0], inicio: '23:30', duracaoMin: 60, alarmeMin: 15, ativo: true }, '2026-12-09', 'America/Sao_Paulo');
    expect(ev.start).toEqual({ dateTime: '2026-12-10T23:30:00', timeZone: 'America/Sao_Paulo' });
    expect(ev.end.dateTime).toBe('2026-12-11T00:30:00');
    expect(ev.recurrence[0]).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TH');
    expect(ev.reminders.overrides![0].minutes).toBe(15);
  });
});
