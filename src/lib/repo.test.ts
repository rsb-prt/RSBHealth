import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import * as repo from './repo';
import { addDays } from './core/dates';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function perfil(nome = 'Teste') {
  return repo.createProfile({ ...repo.defaultProfile(), nome, nascimento: '1980-06-01', alturaCm: 178 }, '1234');
}

describe('repositório', () => {
  it('carrega a TACO uma vez', async () => {
    expect(await repo.ensureFoodsSeeded()).toBeGreaterThan(500);
    expect(await repo.ensureFoodsSeeded()).toBeGreaterThan(500);
  });

  it('separa dados por perfil e gera rotina inicial', async () => {
    await repo.ensureFoodsSeeded();
    const a = await perfil('A'), b = await perfil('B');
    const food = (await db.foods.get('taco-1'))!;
    await repo.setFoodStatus(a.id, food.id, 'ativo');
    await repo.addLog(a.id, '2026-12-08', 'Almoço', food, 150);
    expect(await repo.activeFoods(a.id)).toHaveLength(1);
    expect(await repo.activeFoods(b.id)).toHaveLength(0);
    expect(await repo.logsOn(b.id, '2026-12-08')).toHaveLength(0);
    expect((await repo.routine(a.id)).length).toBeGreaterThan(4);
    expect(await repo.checkPassword(a, '1234')).toBe(true);
  });

  it('meta semanal adaptativa com dados reais', async () => {
    await repo.ensureFoodsSeeded();
    const p = await perfil();
    const food = (await db.foods.get('taco-1'))!; // ~124 kcal/100 g
    const start = '2026-10-01';
    const days = [];
    for (let i = 0; i < 60; i++) {
      const d = addDays(start, i);
      days.push({ date: d, weight: 90 });
      await repo.addLog(p.id, d, 'Almoço', food, 2000); // ~2480 kcal
      await repo.setDayComplete(p.id, d, true);
    }
    await repo.saveHealthDays(p.id, days);
    const plan = await repo.weeklyPlan(p, '2026-11-30');
    expect(plan.estimate.method).toBe('adaptativo');
    expect(plan.estimate.tdee).toBe(2480);
    expect(plan.target.kcal).toBeLessThan(2480);
    // guardada: a segunda chamada devolve a mesma meta
    expect((await repo.weeklyPlan(p, '2026-12-02')).target.criadoEm).toBe(plan.target.criadoEm);
  });

  it('backup criptografado ida e volta', async () => {
    const p = await perfil();
    await repo.saveMeasurement({ profileId: p.id, data: '2026-12-08', cinturaCm: 92 });
    const enc = await repo.encryptedBackup(p.id, 'senha-forte');
    await repo.deleteProfile(p.id);
    expect(await repo.listProfiles()).toHaveLength(0);
    const r = await repo.restoreBackup(enc, 'senha-forte');
    expect(r.nome).toBe('Teste');
    expect((await repo.measurements(p.id))[0].cinturaCm).toBe(92);
  });

  it('importa exames sem duplicar', async () => {
    const p = await perfil();
    const f = { versao: 1, indicadores: [{ id: 'hb', nome: 'Hemoglobina', grupo: 'Hemograma', unidade: 'g/dL', ref_min: 13, ref_max: 17, ref_texto: '13 a 17' }], resultados: [{ indicador: 'hb', data: '2025-01-01', valor: 15 }] };
    expect((await repo.importExams(p.id, f)).resultados).toBe(1);
    expect((await repo.importExams(p.id, f)).ignorados).toBe(1);
    const r = await repo.examResults(p.id);
    expect(r).toHaveLength(1);
    expect(r[0].ref_max).toBe(17);
  });
});
