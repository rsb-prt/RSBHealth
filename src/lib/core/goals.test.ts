import { describe, expect, it } from 'vitest';
import raw from '../../data/exercises.json';
import pt from '../../data/exercisesPt.json';
import { buildCatalog, DEFAULT_EQUIPMENT, type RawExercise, type PtText } from './exercises';
import { estimateMinutes, generatePlan } from './trainingPlan';
import { applyGoals, barraBlock, corridaBlock, DEFAULT_GOALS, etapaSeg, fmtMMSS, goalStatus, nextSeparateRun, paceAt, parseMMSS, raceTime, runDayKinds, vdot, type GoalTest, type LoggedEntry } from './goals';

const cfg = DEFAULT_GOALS;
const H = '2026-12-18';
const t = (data: string, tipo: 'barra' | 'corrida', valor: number): GoalTest => ({ id: data + tipo, data, tipo, valor, distM: 2400, fonte: 'manual' });

describe('tempo e VDOT', () => {
  it('lê e escreve mm:ss', () => {
    expect(parseMMSS('14:30')).toBe(870);
    expect(parseMMSS('15m10')).toBe(910);
    expect(parseMMSS('870')).toBe(870);
    expect(parseMMSS('abc')).toBeNull();
    expect(fmtMMSS(870)).toBe('14:30');
  });
  it('meta de 2400 m em 14:30 ≈ VDOT 29, e o tempo previsto volta ao mesmo', () => {
    const v = vdot(2400, 870);
    expect(v).toBeGreaterThan(28.5);
    expect(v).toBeLessThan(29.8);
    expect(Math.round(raceTime(v, 2400))).toBe(870);
    // Leve mais lento que limiar, limiar mais lento que o ritmo da prova (6:02/km).
    expect(paceAt(v, 0.7)).toBeGreaterThan(paceAt(v, 0.88));
    expect(paceAt(v, 0.88)).toBeGreaterThan(362);
  });
});

describe('nível atual', () => {
  it('sem dados: testes devidos e fase base', () => {
    const st = goalStatus(cfg, [], [], [], H);
    expect(st.barra.atual).toBeNull();
    expect(st.barra.testeDevido).toBe(true);
    expect(barraBlock(st)[0].meta).toBe('barraTeste');
    expect(barraBlock(st).some((e) => e.nome.includes('negativa'))).toBe(true);
    expect(corridaBlock(st, 'corridaInt').some((e) => e.meta === 'corridaTeste')).toBe(true);
  });
  it('usa o último teste e séries livres maiores depois dele', () => {
    const entradas: LoggedEntry[] = [{ logId: 'a', data: '2026-12-15', exId: 'Pullups', series: [{ reps: 4 }] }];
    const st = goalStatus(cfg, [t('2026-12-10', 'barra', 3), t('2026-11-01', 'barra', 1)], entradas, [], H);
    expect(st.barra.atual).toBe(4);
    expect(st.barra.testeDevido).toBe(false);
    const b = barraBlock(st);
    expect(b[0].nome).toContain('volume');
    expect(b[0].repsMin).toBe(2); // 60% de 4
  });
  it('teste feito na sessão conta', () => {
    const st = goalStatus(cfg, [t('2026-11-01', 'barra', 1)], [{ logId: 'x', data: '2026-12-12', meta: 'barraTeste', exId: 'Pullups', series: [{ reps: 6 }] }], [], H);
    expect(st.barra.atual).toBe(6);
    expect(barraBlock(st)[0].nome).toContain('manutenção');
  });
  it('corrida: estima pelo Watch sem teste recente e usa o teste quando há', () => {
    const run = { date: '2026-12-10', durationMin: 32, distanceKm: 5, type: 'Running' };
    const s1 = goalStatus(cfg, [], [], [run], H);
    expect(s1.corrida.atualSeg).toBeGreaterThan(870);
    expect(s1.corrida.fonte).toContain('Watch');
    const s2 = goalStatus(cfg, [t('2026-12-01', 'corrida', 960)], [], [run], H);
    expect(s2.corrida.atualSeg).toBe(960);
    // Ritmo dos tiros: 15 s melhor que o atual (945 s nos 2400 m).
    expect(Math.round(etapaSeg(s2))).toBe(Math.round((945 / 2400) * 1000));
    expect(s2.corrida.testeDevido).toBe(false);
  });
  it('tiros variam a cada sessão feita e não passam do ritmo da meta', () => {
    const feito = (id: string, data: string) => ({ logId: id, data, meta: 'corridaInt' as const, series: [{ seg: 140 }] });
    const aquec = (id: string, data: string) => ({ logId: id, data, meta: 'corridaInt' as const, series: [{ seg: 600 }] });
    const base = [t('2026-12-01', 'corrida', 880)];
    const s0 = goalStatus(cfg, base, [], [], H);
    const s1 = goalStatus(cfg, base, [feito('a', '2026-12-05'), aquec('a', '2026-12-05')], [], H);
    expect(s1.corrida.tiros).toBe(1);
    expect(corridaBlock(s0, 'corridaInt')[1].nome).not.toBe(corridaBlock(s1, 'corridaInt')[1].nome);
    expect(etapaSeg(s0)).toBeCloseTo((870 / 2400) * 1000, 5);
    expect(nextSeparateRun(s1)).toBe('corridaCont');
  });
});

describe('aplicação ao plano', () => {
  const cat = buildCatalog(raw as RawExercise[], pt as Record<string, PtText>);
  const plan = generatePlan(cat, { equipamentos: DEFAULT_EQUIPMENT.casa, diasSemana: 4, minutos: 60, local: 'casa' });
  const sessao = { ...cfg, corrida: { ...cfg.corrida, onde: 'sessao' as const } };
  const st = goalStatus(sessao, [t('2026-12-10', 'barra', 4), t('2026-12-10', 'corrida', 950)], [], [], H);

  it('tiros no 1º dia de superior, contínuo no 2º', () => {
    expect(runDayKinds(plan.dias)).toEqual(['corridaInt', null, 'corridaCont', null]);
  });
  it('troca a barra do plano pelo bloco da meta e abre espaço para a corrida', () => {
    const d = applyGoals(plan.dias, 0, st, 60, estimateMinutes);
    expect(d.exercicios.filter((e) => e.exId === 'Pullups' && !e.meta)).toHaveLength(0);
    expect(d.exercicios.some((e) => e.meta === 'barra')).toBe(true);
    expect(d.exercicios.at(-1)!.meta).toBe('corridaInt');
    const forca = estimateMinutes(d.exercicios.filter((e) => !e.meta?.startsWith('corrida')));
    const corr = d.exercicios.reduce((a, e) => a + ((e as { minutos?: number }).minutos ?? 0), 0);
    // Com a corrida no mesmo dia, saem os isolados; sobra pouco acima de 1 h.
    expect(forca + corr).toBeLessThanOrEqual(65);
    expect(d.removidos.length).toBeGreaterThan(0);
    expect(d.exercicios.find((e) => e.meta === 'corridaInt' && e.nome.startsWith('Tiros'))!.series).toBeGreaterThanOrEqual(3);
  });
  it('dias de inferior ficam como estão; sem metas, nada muda', () => {
    expect(applyGoals(plan.dias, 1, st, 60, estimateMinutes).exercicios).toEqual(plan.dias[1].exercicios);
    expect(applyGoals(plan.dias, 0, null, 60, estimateMinutes).exercicios).toEqual(plan.dias[0].exercicios);
  });
  it('corrida em sessões próprias não mexe nos dias', () => {
    const sep = goalStatus(cfg, [], [], [], H);
    expect(cfg.corrida.onde).toBe('separado');
    const d = applyGoals(plan.dias, 0, sep, 60, estimateMinutes);
    expect(d.exercicios.some((e) => e.meta?.startsWith('corrida'))).toBe(false);
    expect(d.exercicios[0].meta).toBe('barraTeste');
  });
});
