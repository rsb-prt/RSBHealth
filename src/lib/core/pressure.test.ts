import { describe, expect, it } from 'vitest';
import { bpDaily, bpSummary, classifyBP, validBP } from './pressure';
import { HealthAggregator } from './healthParse';

describe('pressão arterial', () => {
  it('classifica pela pior das duas', () => {
    expect(classifyBP(115, 75).nome).toBe('Normal');
    expect(classifyBP(120, 75).nome).toBe('Pré-hipertensão');
    expect(classifyBP(118, 85).nome).toBe('Pré-hipertensão');
    expect(classifyBP(135, 92).nome).toBe('Hipertensão estágio 1');
    expect(classifyBP(165, 80).nome).toBe('Hipertensão estágio 2');
    expect(classifyBP(150, 112).nome).toBe('Hipertensão estágio 3');
  });

  it('valida a leitura', () => {
    expect(validBP(120, 80, 60)).toBeNull();
    expect(validBP(80, 120)).toMatch(/menor/);
    expect(validBP(NaN, 80)).toMatch(/Informe/);
    expect(validBP(120, 80, 300)).toMatch(/Pulso/);
  });

  it('média por dia e resumo do período', () => {
    const rs = [
      { data: '2026-12-10', hora: '07:00', sis: 124, dia: 82, pulso: 60 },
      { data: '2026-12-10', hora: '07:02', sis: 120, dia: 78, pulso: null },
      { data: '2026-12-11', hora: '21:00', sis: 130, dia: 85, pulso: 70 }
    ];
    expect(bpDaily(rs)).toEqual([
      { date: '2026-12-10', sis: 122, dia: 80, pulso: 60, n: 2 },
      { date: '2026-12-11', sis: 130, dia: 85, pulso: 70, n: 1 }
    ]);
    const s = bpSummary(rs)!;
    expect(s).toMatchObject({ n: 3, sis: 125, dia: 82, pulso: 65, pp: 43, manha: { sis: 122, dia: 80 }, noite: { sis: 130, dia: 85 } });
    expect(bpSummary([])).toBeNull();
  });

  it('lê o par sistólica/diastólica do Health sem duplicar', () => {
    const rec = (t: string, v: number) => `<Record type="HKQuantityTypeIdentifierBloodPressure${t}" sourceName="Omron" unit="mmHg" startDate="2026-12-10 07:05:00 -0300" endDate="2026-12-10 07:05:00 -0300" value="${v}"/>`;
    const xml = `<HealthData>
      <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Arboleaf" unit="kg" startDate="2026-12-10 06:30:00 -0300" endDate="2026-12-10 06:30:00 -0300" value="88"/>
      <Correlation type="HKCorrelationTypeIdentifierBloodPressure" sourceName="Omron" startDate="2026-12-10 07:05:00 -0300" endDate="2026-12-10 07:05:00 -0300">
        ${rec('Systolic', 128)}${rec('Diastolic', 83)}
      </Correlation>
      ${rec('Systolic', 128)}${rec('Diastolic', 83)}
    </HealthData>`;
    const agg = new HealthAggregator();
    agg.feed(xml.slice(0, 300)); agg.feed(xml.slice(300));
    expect(agg.finish()[0].weight).toBe(88);
    const ps = agg.pressures();
    expect(ps).toHaveLength(1);
    expect(ps[0]).toMatchObject({ data: '2026-12-10', hora: '07:05', sis: 128, dia: 83, source: 'Omron' });
    expect(ps[0].id).toBe('hk-' + Date.UTC(2026, 11, 10, 10, 5));

    // Importação incremental: o resto respeita o corte, mas a pressão pode vir do histórico inteiro.
    const inc = new HealthAggregator({ since: '2026-12-11', bpSince: null });
    inc.feed(xml);
    expect(inc.finish()).toHaveLength(0);
    expect(inc.pressures()).toHaveLength(1);
    const inc2 = new HealthAggregator({ since: '2026-12-11' });
    inc2.feed(xml);
    expect(inc2.pressures()).toHaveLength(0);
  });
});
