import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { calorieTarget, estimateTdee, katchMcArdle, mifflin, trendWeights, type DayPoint } from './energy';
import { macroTargets } from './macros';

const body = { sex: 'M' as const, age: 45, heightCm: 178, activityFactor: 1.5 };

describe('basal', () => {
  it('Mifflin-St Jeor', () => {
    expect(mifflin('M', 90, 178, 45)).toBeCloseTo(10 * 90 + 6.25 * 178 - 5 * 45 + 5);
    expect(mifflin('F', 60, 165, 30)).toBeCloseTo(600 + 1031.25 - 150 - 161);
  });
  it('Katch-McArdle', () => expect(katchMcArdle(70)).toBeCloseTo(1882));
});

describe('peso de tendência', () => {
  it('suaviza e atravessa dias sem pesagem', () => {
    const t = trendWeights([{ date: '2026-01-01', weight: 90 }, { date: '2026-01-03', weight: 91 }]);
    expect(t.map((x) => x.date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(t[1].trend).toBe(90);
    expect(t[2].trend).toBeCloseTo(90.1);
  });
});

function series(n: number, f: (i: number) => Partial<DayPoint>): DayPoint[] {
  return Array.from({ length: n }, (_, i) => ({ date: addDays('2026-01-01', i), ...f(i) }));
}

describe('TDEE', () => {
  it('usa fórmula sem dados de ingestão', () => {
    const e = estimateTdee(series(10, () => ({ weight: 90 })), body, { end: '2026-01-10' });
    expect(e.method).toBe('fórmula');
    expect(e.tdee).toBe(Math.round(mifflin('M', 90, 178, 45) * 1.5));
  });

  it('adaptativo: peso estável => TDEE igual à ingestão', () => {
    const days = series(40, () => ({ weight: 90, intakeKcal: 2400, complete: true }));
    const e = estimateTdee(days, body, { end: '2026-02-09' });
    expect(e.method).toBe('adaptativo');
    expect(e.tdee).toBe(2400);
  });

  it('adaptativo: perdendo peso => TDEE acima da ingestão', () => {
    // perde 0,1 kg/dia de forma linear por 60 dias
    const days = series(60, (i) => ({ weight: 95 - 0.1 * i, intakeKcal: 2000, complete: true }));
    const e = estimateTdee(days, body, { end: addDays('2026-01-01', 59) });
    expect(e.method).toBe('adaptativo');
    // a tendência (EMA) atrasa, mas a inclinação converge para 0,1 kg/dia => ~770 kcal
    expect(e.tdee).toBeGreaterThan(2700);
    expect(e.tdee).toBeLessThan(2800);
  });

  it('ignora dias incompletos', () => {
    const days = series(40, (i) => ({ weight: 90, intakeKcal: i % 2 ? 1000 : 2400, complete: i % 2 === 0 }));
    const e = estimateTdee(days, body, { end: '2026-02-09', minCompleteDays: 8 });
    expect(e.method).toBe('adaptativo');
    expect(e.avgIntake).toBe(2400);
  });

  it('usa Katch-McArdle com % de gordura', () => {
    const e = estimateTdee([{ date: '2026-01-01', weight: 100, fatPct: 30 }], body, { end: '2026-01-01' });
    expect(e.bmr).toBe(Math.round(katchMcArdle(70)));
  });
});

describe('meta calórica', () => {
  it('déficit pelo ritmo semanal', () => {
    const t = calorieTarget({ tdee: 2800, bmr: 1800, weight: 90, sex: 'M', ratePctPerWeek: 0.5 });
    expect(t.kcal).toBe(Math.round((2800 - (90 * 0.005 * 7700) / 7) / 10) * 10);
    expect(t.limitedBy).toEqual([]);
  });
  it('limita déficit, piso e variação semanal', () => {
    expect(calorieTarget({ tdee: 2000, bmr: 1500, weight: 120, sex: 'M', ratePctPerWeek: 1 }).limitedBy).toContain('déficit máximo');
    expect(calorieTarget({ tdee: 1700, bmr: 1600, weight: 70, sex: 'M', ratePctPerWeek: 0.7 }).kcal).toBe(1600);
    const t = calorieTarget({ tdee: 2800, bmr: 1800, weight: 90, sex: 'M', ratePctPerWeek: 0.5, previous: 2000 });
    expect(t.kcal).toBe(2150);
    expect(t.limitedBy).toContain('variação semanal');
  });
});

describe('macros', () => {
  it('proteína por kg, carbo fixo, gordura no restante', () => {
    const m = macroTargets(2200, 90);
    expect(m.prot).toBe(180);
    expect(m.carb).toBe(100);
    expect(m.gord).toBe(Math.round((2200 - 720 - 400) / 9));
  });
  it('garante gordura mínima reduzindo carbo', () => {
    const m = macroTargets(1500, 100, { protPerKg: 2.2, carbG: 130, fatMinPerKg: 0.6 });
    expect(m.gord).toBe(60);
    expect(m.carbReduzido).toBe(true);
    expect(m.carb).toBe(Math.round((1500 - 880 - 540) / 4));
  });
});
