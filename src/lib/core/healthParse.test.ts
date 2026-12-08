import { describe, expect, it } from 'vitest';
import { HealthAggregator, parseHealthDate } from './healthParse';

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="pt_BR">
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="arboleaf" unit="kg" creationDate="2026-01-05 07:10:00 -0300" startDate="2026-01-05 07:10:00 -0300" endDate="2026-01-05 07:10:00 -0300" value="91.4"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="arboleaf" unit="kg" startDate="2026-01-05 06:50:00 -0300" endDate="2026-01-05 06:50:00 -0300" value="91.2"/>
 <Record type="HKQuantityTypeIdentifierBodyFatPercentage" sourceName="arboleaf" unit="%" startDate="2026-01-05 06:50:00 -0300" endDate="2026-01-05 06:50:00 -0300" value="0.243"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Outro" unit="lb" startDate="2026-01-06 06:50:00 -0300" endDate="2026-01-06 06:50:00 -0300" value="200"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" startDate="2026-01-05 10:00:00 -0300" endDate="2026-01-05 10:10:00 -0300" value="1000"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch" unit="count" startDate="2026-01-05 10:00:00 -0300" endDate="2026-01-05 10:10:00 -0300" value="1100"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch" unit="count" startDate="2026-01-05 12:00:00 -0300" endDate="2026-01-05 12:10:00 -0300" value="500"/>
 <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Apple Watch" unit="kcal" startDate="2026-01-05 12:00:00 -0300" endDate="2026-01-05 12:10:00 -0300" value="120.5">
  <MetadataEntry key="x" value="y"/>
 </Record>
 <Record type="HKQuantityTypeIdentifierRestingHeartRate" sourceName="Apple Watch" unit="count/min" startDate="2026-01-05 12:00:00 -0300" endDate="2026-01-05 12:10:00 -0300" value="52"/>
 <Record type="HKQuantityTypeIdentifierRestingHeartRate" sourceName="Apple Watch" unit="count/min" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:10:00 -0300" value="56"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" startDate="2026-01-04 23:30:00 -0300" endDate="2026-01-05 01:30:00 -0300" value="HKCategoryValueSleepAnalysisAsleepCore"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" startDate="2026-01-05 01:30:00 -0300" endDate="2026-01-05 02:30:00 -0300" value="HKCategoryValueSleepAnalysisAsleepDeep"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" startDate="2026-01-05 02:30:00 -0300" endDate="2026-01-05 03:00:00 -0300" value="HKCategoryValueSleepAnalysisAwake"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="iPhone" startDate="2026-01-04 23:00:00 -0300" endDate="2026-01-05 06:00:00 -0300" value="HKCategoryValueSleepAnalysisInBed"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch" unit="count/min" startDate="2026-01-05 12:00:00 -0300" endDate="2026-01-05 12:00:00 -0300" value="80"/>
</HealthData>`;

function run(chunkSize: number, since?: string) {
  const agg = new HealthAggregator({ since });
  for (let i = 0; i < xml.length; i += chunkSize) agg.feed(xml.slice(i, i + chunkSize));
  return agg.finish();
}

describe('importador do Apple Health', () => {
  it('converte datas com fuso', () => {
    expect(parseHealthDate('2026-01-05 07:00:00 -0300')).toBe(Date.UTC(2026, 0, 5, 10, 0, 0));
  });

  for (const size of [7, 64, 100000]) {
    it(`agrega por dia (pedaços de ${size})`, () => {
      const days = run(size);
      const d5 = days.find((d) => d.date === '2026-01-05')!;
      expect(d5.weight).toBe(91.2); // primeira do dia
      expect(d5.fatPct).toBe(24.3);
      expect(d5.steps).toBe(1600); // fonte de maior total (Watch), sem somar o iPhone
      expect(d5.activeKcal).toBe(121);
      expect(d5.restingHr).toBe(54);
      expect(d5.sleepMin).toBe(180); // core + deep, sem "acordado" e "na cama"
      expect(d5.deepMin).toBe(60);
      const d6 = days.find((d) => d.date === '2026-01-06')!;
      expect(d6.weight).toBeCloseTo(90.72, 2); // 200 lb
    });
  }

  it('ignora registros antes de "since"', () => {
    const days = run(1000, '2026-01-06');
    expect(days.map((d) => d.date)).toEqual(['2026-01-06']);
  });
});
