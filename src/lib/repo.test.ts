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

  it('atualiza a TACO antiga e completa registros e receitas', async () => {
    // Aparelho com a TACO da fase 1 (12 nutrientes) e um registro antigo.
    await db.foods.put({ id: 'taco-277', nome: 'Atum, conserva em óleo', grupo: 'Pescados e frutos do mar', fonte: 'TACO', per100: { kcal: 166, prot: 26.2, gord: 6, carb: 0, fibra: null, ca: 7, mg: 29, fe: 1.2, na: 362, k: 280, zn: 0.6, vitc: null } });
    const p = await perfil();
    await db.logs.put({ id: 'l1', profileId: p.id, data: '2026-12-01', refeicao: 'Almoço', foodId: 'taco-277', nome: 'Atum', gramas: 100, n: { kcal: 160, prot: 26, gord: 6, carb: 0, fibra: null, ca: 7, mg: 29, fe: 1.2, na: 362, k: 280, zn: 0.6, vitc: null } });
    const r = await repo.saveRecipe({ nome: 'Atum', refeicoes: ['Almoço'], porcoes: 1, ingredientes: [{ foodId: 'taco-277', nome: 'Atum', gramas: 100 }], preparo: '', ativa: true });
    expect((await db.foods.get('receita-' + r.id))!.per100.vitD ?? null).toBeNull();
    await repo.ensureFoodsSeeded();
    const log = (await db.logs.get('l1'))!;
    expect(log.n.kcal).toBe(160); // o que já existia não muda
    expect(log.n.vitD).toBeGreaterThan(1); // o que faltava foi completado
    expect((await db.foods.get('receita-' + r.id))!.per100.vitD).toBeGreaterThan(1);
    const { total, cob } = await repo.fullTotalsOn(p.id, '2026-12-01');
    expect(total.b12).toBeGreaterThan(1);
    expect(cob.b12).toBe(1);
    // Segunda vez não refaz.
    await db.logs.update('l1', { 'n.vitD': 99 } as any);
    await repo.ensureFoodsSeeded();
    expect((await db.logs.get('l1'))!.n.vitD).toBe(99);
  });

  it('relatório de nutrientes usa os dias completos', async () => {
    await repo.ensureFoodsSeeded();
    const p = await perfil();
    const atum = (await db.foods.get('taco-277'))!, arroz = (await db.foods.get('taco-3'))!;
    for (const d of ['2026-12-10', '2026-12-11']) {
      await repo.addLog(p.id, d, 'Almoço', atum, 100);
      await repo.addLog(p.id, d, 'Almoço', arroz, 200);
      await repo.setDayComplete(p.id, d, true);
    }
    await repo.addLog(p.id, '2026-12-12', 'Almoço', arroz, 50); // incompleto: fica fora
    const r = await repo.nutrientReport(p, 14, '2026-12-13');
    expect(r.dias).toEqual(['2026-12-10', '2026-12-11']);
    expect(r.soCompletos).toBe(true);
    expect(r.media.kcal).toBeCloseTo(166 + 256, 0);
    expect(r.resultados!.find((x) => x.key === 'se')!.valor).toBeGreaterThan(50);
    expect(r.resultados!.find((x) => x.key === 'iodo')!.status).toBe('semdado');
    const pool = await repo.suggestionPool(p.id);
    expect(pool.find((c) => c.food.id === 'taco-277')!.origem).toBe('catalogo');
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

  it('pressão: por perfil, reimportação do Health sem duplicar e no backup', async () => {
    const a = await perfil('A'), b = await perfil('B');
    await repo.savePressure({ profileId: a.id, data: '2026-12-10', hora: '07:00', sis: 122, dia: 80, pulso: 62 });
    const hk = [{ id: 'hk-1', data: '2026-12-11', hora: '07:05', sis: 128, dia: 83, source: 'Omron' }];
    await repo.saveHealthImport(a.id, { days: [], workouts: [], routes: [], pressures: hk });
    await repo.saveHealthImport(a.id, { days: [], workouts: [], routes: [], pressures: hk });
    const xs = await repo.pressuresBetween(a.id, '2026-12-01', '2026-12-31');
    expect(xs.map((x) => x.sis)).toEqual([122, 128]);
    expect(xs[1].fonte).toBe('health');
    expect(await repo.pressuresBetween(b.id, '2026-12-01', '2026-12-31')).toHaveLength(0);
    const enc = await repo.encryptedBackup(a.id, 'senha-forte');
    await repo.deleteProfile(a.id);
    expect(await repo.pressuresBetween(a.id, '2026-12-01', '2026-12-31')).toHaveLength(0);
    await repo.restoreBackup(enc, 'senha-forte');
    expect(await repo.pressuresBetween(a.id, '2026-12-01', '2026-12-31')).toHaveLength(2);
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

  it('guarda treinos e rotas por perfil e preserva a associação ao reimportar', async () => {
    const a = await perfil('A'), b = await perfil('B');
    const w = { id: 'Running-1', date: '2026-01-05', start: '2026-01-05 18:00:00 -0300', end: '2026-01-05 18:30:00 -0300', startMs: 1, endMs: 2, type: 'Running', source: 'Watch', durationMin: 30, stats: [], meta: {}, events: {}, routeFile: '/workout-routes/r.gpx' };
    const route = { workoutId: 'Running-1', file: 'r.gpx', pts: [-23.5, -46.6, 700, 0, -23.49, -46.6, 701, 60], distKm: 1.1, gainM: 1, durationS: 60, splits: [] };
    await repo.saveHealthImport(a.id, { days: [{ date: '2026-01-05', vo2max: 40 }], workouts: [w], routes: [route] });
    const log = await repo.saveWorkoutLog({ profileId: a.id, data: '2026-01-05', workoutId: w.id, titulo: 'Corrida + core', exercicios: [{ nome: 'Prancha', series: [{ seg: 60 }] }] });
    // Reimportação sem o ZIP (só o XML): treino continua marcado com rota e o registro do usuário fica.
    await repo.saveHealthImport(a.id, { days: [], workouts: [{ ...w, durationMin: 31 }], routes: [] });
    const got = await repo.getWorkout(a.id, w.id);
    expect(got?.durationMin).toBe(31);
    expect(got?.hasRoute).toBe(true);
    expect((await repo.getRoute(a.id, w.id))?.distKm).toBe(1.1);
    expect((await repo.logForWorkout(a.id, w.id))?.id).toBe(log.id);
    expect(await repo.workoutsBetween(b.id, '2026-01-01', '2026-01-31')).toHaveLength(0);
    expect(await repo.exerciseNames(a.id)).toEqual(['Prancha']);
    expect((await repo.lastWorkoutLog(a.id, 'Outro'))?.id).toBe(log.id);
    expect((await repo.dailySeries(a.id, '2026-01-05', '2026-01-05'))[0].vo2max).toBe(40);
    await repo.deleteProfile(a.id);
    expect(await db.routes.count()).toBe(0);
    expect(await db.workoutLogs.count()).toBe(0);
  });
});

describe('plano de treino no banco', () => {
  it('ativa um plano por vez, cria a sessão do dia e acha a última carga', async () => {
    const a = await perfil('A');
    expect((await repo.getEquipment(a.id)).casa).toContain('halteres');
    const base = { profileId: a.id, nome: 'P', local: 'casa' as const, diasSemana: 2, minutos: 60, ativo: true,
      dias: [{ nome: 'A', exercicios: [{ exId: 'Pullups', nome: 'Barra fixa pronada', series: 3, repsMin: 6, repsMax: 10, descansoSeg: 120 }] }, { nome: 'B', exercicios: [] }] };
    const p1 = await repo.savePlan(base);
    const p2 = await repo.savePlan({ ...base, nome: 'P2' });
    expect((await repo.activePlan(a.id))!.id).toBe(p2.id);
    expect((await repo.getPlan(p1.id))!.ativo).toBe(false);

    const s = await repo.startPlanSession(a.id, p2, 0, '2026-12-10');
    expect(s.exercicios[0]).toMatchObject({ exId: 'Pullups', alvo: { series: 3, repsMin: 6 } });
    expect(s.exercicios[0].series).toHaveLength(3);
    expect(await repo.lastPlanDay(a.id, p2.id)).toBe(0);

    await repo.saveWorkoutLog({ ...s, exercicios: [{ ...s.exercicios[0], series: [{ reps: 8, kg: 5 }] }] });
    const ult = await repo.lastSetsFor(a.id, { exId: 'Pullups', nome: 'x' });
    expect(ult).toMatchObject({ data: '2026-12-10', series: [{ reps: 8, kg: 5 }] });

    const backup = await repo.exportProfile(a.id);
    expect(backup.tabelas.trainingPlans).toHaveLength(2);
  });
});

describe('receitas, cardápio e compras', () => {
  it('receita vira alimento, cardápio é gerado e a lista soma dois perfis', async () => {
    await repo.ensureFoodsSeeded();
    const a = await perfil('A'), b = await perfil('B');
    const all = await repo.allFoods();
    const pick = (s: string) => all.find((f) => f.nome.startsWith(s))!;
    const nomes = ['Frango, peito, sem pele, grelhado', 'Ovo, de galinha, inteiro, cozido', 'Brócolis, cozido', 'Alface, crespa, crua', 'Azeite, de oliva', 'Arroz, integral, cozido'];
    for (const p of [a, b]) for (const n of nomes) await repo.setFoodStatus(p.id, pick(n).id, 'ativo');

    const r = await repo.saveRecipe({ nome: 'Omelete', refeicoes: ['Jantar'], porcoes: 2, preparo: '', ativa: true, ingredientes: [{ foodId: pick('Ovo, de galinha, inteiro, cozido').id, nome: 'ovo', gramas: 200 }] });
    expect((await repo.activeFoods(a.id)).some((f) => f.id === 'receita-' + r.id)).toBe(true);

    const semana = '2026-12-14';
    const { menu } = await repo.generateWeekMenu(a, semana);
    expect(menu!.dias).toHaveLength(7);
    await repo.generateWeekMenu(b, semana);
    expect(await repo.logPlannedMeal(a.id, semana, 'Almoço')).toBeGreaterThan(0);

    await repo.addManualItem('Café', '500 g');
    const n = await repo.buildShopping(semana, [a.id, b.id]);
    const lista = await repo.shoppingList();
    expect(lista.length).toBe(n + 1);
    expect(lista.find((i) => i.foodId === pick('Ovo, de galinha, inteiro, cozido').id)!.perfis!.length).toBe(2);

    const bk = await repo.exportProfile(a.id);
    expect(bk.receitas).toHaveLength(1);
    expect(bk.tabelas.menus).toHaveLength(1);
    await repo.deleteRecipe(r.id);
    expect(await db.foods.get('receita-' + r.id)).toBeUndefined();
  });

  it('avisa o que falta para montar o cardápio', async () => {
    const a = await perfil('A');
    const r = await repo.generateWeekMenu(a, '2026-12-14');
    expect(r.menu).toBeNull();
    expect(r.faltam).toContain('proteínas');
  });
});

describe('metas de desempenho', () => {
  it('sessão do plano traz os blocos e o teste feito na sessão atualiza o nível', async () => {
    const p = await perfil();
    const plan = await repo.savePlan({ profileId: p.id, nome: 'P', local: 'casa', diasSemana: 4, minutos: 60, ativo: true, dias: [
      { nome: 'Superior A', exercicios: [{ exId: 'Dumbbell_Bench_Press', nome: 'Supino', series: 3, repsMin: 6, repsMax: 10, descansoSeg: 120 }, { exId: 'Pullups', nome: 'Barra', series: 3, repsMin: 6, repsMax: 10, descansoSeg: 120 }] },
      { nome: 'Inferior A', exercicios: [{ exId: 'Goblet_Squat', nome: 'Agachamento', series: 3, repsMin: 6, repsMax: 10, descansoSeg: 120 }] }
    ] });
    // Sem metas ativadas, a sessão é a do plano.
    expect((await repo.startPlanSession(p.id, plan, 0, '2026-12-01')).exercicios.map((e) => e.nome)).toEqual(['Supino', 'Barra']);
    await repo.saveGoals(p.id, { ...repo_defaults() });
    const s = await repo.startPlanSession(p.id, plan, 0, '2026-12-02');
    expect(s.exercicios[0].meta).toBe('barraTeste');
    expect(s.exercicios.some((e) => e.nome === 'Barra')).toBe(false);
    s.exercicios[0].series = [{ reps: 3 }];
    await repo.saveWorkoutLog(s);
    const st = (await repo.currentGoalStatus(p.id, '2026-12-03'))!;
    expect(st.barra.atual).toBe(3);
    expect(st.barra.testeDevido).toBe(false);
    const s2 = await repo.startPlanSession(p.id, plan, 0, '2026-12-05');
    expect(s2.exercicios.find((e) => e.meta === 'barra')!.nome).toContain('volume');
    // Corrida em sessão própria: primeiro o teste.
    const r = await repo.startRunSession(p.id, 'corridaInt', '2026-12-05');
    expect(r.titulo).toBe('Corrida · teste');
    await repo.addGoalTest(p.id, { data: '2026-12-06', tipo: 'corrida', valor: 900, distM: 2400, fonte: 'manual' });
    const r2 = await repo.startRunSession(p.id, 'corridaInt', '2026-12-08');
    expect(r2.titulo).toBe('Corrida · tiros');
    expect(r2.exercicios[1].alvo!.texto).toMatch(/6 × 400 m em 2:28/);
  });
});

function repo_defaults() {
  return { barra: { ativo: true, alvoReps: 5 }, corrida: { ativo: true, distM: 2400, alvoSeg: 870, onde: 'separado' as const } };
}
