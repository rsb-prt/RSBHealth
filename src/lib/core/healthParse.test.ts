import { describe, expect, it } from 'vitest';
import { HealthAggregator, fixZipName, matchRoutes, nightOf, parseGpx, parseHealthDate, routeFileDate } from './healthParse';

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
 <Record type="HKQuantityTypeIdentifierBodyMassIndex" sourceName="arboleaf" unit="count" startDate="2026-01-05 06:50:00 -0300" endDate="2026-01-05 06:50:00 -0300" value="28.4"/>
 <Record type="HKQuantityTypeIdentifierHeight" sourceName="Sa&#xfa;de" unit="m" startDate="2026-01-05 06:50:00 -0300" endDate="2026-01-05 06:50:00 -0300" value="1.78"/>
 <Record type="HKQuantityTypeIdentifierVO2Max" sourceName="Apple Watch" unit="mL/min&#xb7;kg" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:00:00 -0300" value="41.2"/>
 <Record type="HKQuantityTypeIdentifierDistanceWalkingRunning" sourceName="Apple Watch" unit="km" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:30:00 -0300" value="3.2"/>
 <Record type="HKQuantityTypeIdentifierDistanceWalkingRunning" sourceName="Apple Watch" unit="m" startDate="2026-01-05 19:00:00 -0300" endDate="2026-01-05 19:10:00 -0300" value="800"/>
 <Record type="HKQuantityTypeIdentifierWalkingSpeed" sourceName="iPhone" unit="m/s" startDate="2026-01-05 19:00:00 -0300" endDate="2026-01-05 19:10:00 -0300" value="1.5"/>
 <Record type="HKQuantityTypeIdentifierWalkingAsymmetryPercentage" sourceName="iPhone" unit="%" startDate="2026-01-05 19:00:00 -0300" endDate="2026-01-05 19:10:00 -0300" value="0.04"/>
 <Record type="HKQuantityTypeIdentifierAppleSleepingWristTemperature" sourceName="Apple Watch" unit="degC" startDate="2026-01-04 23:30:00 -0300" endDate="2026-01-05 06:00:00 -0300" value="35.1"/>
 <Record type="HKQuantityTypeIdentifierAppleSleepingBreathingDisturbances" sourceName="Apple Watch" unit="count" startDate="2026-01-04 23:30:00 -0300" endDate="2026-01-05 06:00:00 -0300" value="3"/>
 <ActivitySummary dateComponents="2026-01-05" activeEnergyBurned="512.3" activeEnergyBurnedGoal="600" activeEnergyBurnedUnit="kcal" appleMoveTime="0" appleMoveTimeGoal="0" appleExerciseTime="42" appleExerciseTimeGoal="30" appleStandHours="11" appleStandHoursGoal="12"/>
 <ActivitySummary dateComponents="2020-01-01" activeEnergyBurned="0" activeEnergyBurnedGoal="0" activeEnergyBurnedUnit="kcal" appleExerciseTime="0" appleExerciseTimeGoal="0" appleStandHours="0" appleStandHoursGoal="0"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" sourceName="Apple Watch de Ricardo" creationDate="2026-01-05 18:31:00 -0300" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:30:30 -0300">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <MetadataEntry key="HKElevationAscended" value="4500 cm"/>
  <MetadataEntry key="HKWeatherTemperature" value="77 degF"/>
  <MetadataEntry key="HKWeatherHumidity" value="5600 %"/>
  <MetadataEntry key="HKAverageMETs" value="9.8 kcal/hr&#xb7;kg"/>
  <WorkoutEvent type="HKWorkoutEventTypePause" date="2026-01-05 18:10:00 -0300"/>
  <WorkoutEvent type="HKWorkoutEventTypeResume" date="2026-01-05 18:11:00 -0300"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:30:30 -0300" sum="301.6" unit="kcal"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:30:30 -0300" average="141.2" minimum="92" maximum="171" unit="count/min"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:30:30 -0300" sum="5.12" unit="km"/>
  <WorkoutRoute sourceName="Apple Watch de Ricardo" startDate="2026-01-05 18:00:00 -0300" endDate="2026-01-05 18:30:30 -0300">
   <MetadataEntry key="HKMetadataKeySyncVersion" value="2"/>
   <FileReference path="/workout-routes/route_2026-01-05_6.00pm.gpx"/>
  </WorkoutRoute>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="3600" durationUnit="s" totalEnergyBurned="250" totalEnergyBurnedUnit="kcal" sourceName="Apple Watch" startDate="2026-01-06 07:00:00 -0300" endDate="2026-01-06 08:00:00 -0300"/>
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

  it('lê corpo, atividade, mobilidade e anéis', () => {
    const d5 = run(50).find((d) => d.date === '2026-01-05')!;
    expect(d5.bmi).toBe(28.4);
    expect(d5.heightCm).toBe(178);
    expect(d5.vo2max).toBe(41.2);
    expect(d5.distanceKm).toBe(4);
    expect(d5.walkSpeedKmh).toBe(5.4);
    expect(d5.asymPct).toBe(4);
    expect(d5.moveKcal).toBe(512);
    expect(d5.exerciseMin).toBe(42);
    expect(d5.exerciseGoal).toBe(30);
    expect(d5.standH).toBe(11);
    expect(run(50).find((d) => d.date === '2020-01-01')).toBeUndefined();
  });

  it('lê os estágios do sono, tempo deitado e tempo para dormir', () => {
    const d5 = run(33).find((d) => d.date === '2026-01-05')!;
    expect(d5.coreMin).toBe(120);
    expect(d5.awakeMin).toBe(30);
    expect(d5.inBedMin).toBe(420); // "na cama" do iPhone
    expect(d5.latencyMin).toBe(30); // deitou 23h, dormiu 23h30
    expect(d5.wristTempC).toBe(35.1);
    expect(d5.breathDist).toBe(3);
    expect(nightOf('2026-01-04 23:45:00 -0300')).toBe('2026-01-05');
    expect(nightOf('2026-01-05 07:00:00 -0300')).toBe('2026-01-05');
  });

  for (const size of [11, 4096]) {
    it(`lê treinos com estatísticas, metadados e rota (pedaços de ${size})`, () => {
      const agg = new HealthAggregator();
      for (let i = 0; i < xml.length; i += size) agg.feed(xml.slice(i, i + size));
      agg.finish();
      const [run1, str] = agg.workouts;
      expect(agg.workouts).toHaveLength(2);
      expect(run1).toMatchObject({ type: 'Running', date: '2026-01-05', durationMin: 30.5, kcal: 302, distanceKm: 5.12, hrAvg: 141, hrMax: 171, indoor: false, elevationM: 45, tempC: 25, humidityPct: 56, mets: 9.8, source: 'Apple Watch de Ricardo', routeFile: '/workout-routes/route_2026-01-05_6.00pm.gpx' });
      expect(run1.events).toEqual({ Pause: 1, Resume: 1 });
      expect(run1.meta.SyncVersion).toBeUndefined(); // metadado da rota não vai para o treino
      expect(str).toMatchObject({ type: 'TraditionalStrengthTraining', durationMin: 60, kcal: 250 });
      expect(str.id).toBe('TraditionalStrengthTraining-' + parseHealthDate('2026-01-06 07:00:00 -0300'));
    });
  }

  it('lê GPX, calcula distância e parciais e simplifica', () => {
    let pts = '';
    // 2,5 km em linha reta para o norte, 1 ponto a cada ~5,5 m, 2 s por ponto
    for (let i = 0; i <= 450; i++) {
      const t = new Date(Date.UTC(2026, 0, 5, 21, 0, 0) + i * 2000).toISOString();
      pts += `<trkpt lon="-46.6" lat="${(-23.5 + i * 0.00005).toFixed(6)}"><ele>${700 + (i % 2) + Math.floor(i / 50) * 3}</ele><time>${t}</time></trkpt>\n`;
    }
    const r = parseGpx(`<gpx><trk><trkseg>${pts}</trkseg></trk></gpx>`, 'route_2026-01-05_6.00pm.gpx')!;
    expect(r.distKm).toBeCloseTo(2.5, 1);
    expect(r.splits.length).toBe(2);
    expect(r.splits[0]).toBeGreaterThan(300);
    expect(r.pts.length / 4).toBeLessThan(10); // linha reta vira poucos pontos
    expect(r.gainM).toBe(27);
    expect(r.durationS).toBe(900);
    expect(routeFileDate('/workout-routes/route_2026-01-05_6.00pm.gpx')).toBe('2026-01-05');
  });

  it('ignora registros antes de "since"', () => {
    const days = run(1000, '2026-01-06');
    expect(days.map((d) => d.date)).toEqual(['2026-01-06']);
  });
});

describe('ligação treino ↔ rota', () => {
  const w = (id: string, s: string, e: string, routeFile?: string) =>
    ({ id, date: s.slice(0, 10), start: s, end: e, startMs: parseHealthDate(s), endMs: parseHealthDate(e), type: 'Running', source: '', durationMin: 0, stats: [], meta: {}, events: {}, routeFile }) as any;
  const r = (file: string, s: string, e: string) => ({ file, pts: [], distKm: 1, gainM: 0, durationS: 0, splits: [], startMs: parseHealthDate(s), endMs: parseHealthDate(e) });

  it('casa o nome mesmo com espaço estreito antes de AM/PM e nome do ZIP em Latin-1', () => {
    const utf8 = 'route_2026-12-07_8.00 AM.gpx';
    const latin1 = String.fromCharCode(...new TextEncoder().encode(utf8));
    expect(fixZipName('apple_health_export/workout-routes/' + latin1)).toBe('apple_health_export/workout-routes/' + utf8);
    expect(fixZipName('route_x.gpx')).toBe('route_x.gpx');
    const m = matchRoutes([w('a', '2026-12-07 08:00:00 -0300', '2026-12-07 08:40:00 -0300', '/workout-routes/' + utf8)], [r('route_2026-12-07_8.00 AM.gpx', '2026-12-10 08:00:00 -0300', '2026-12-10 08:40:00 -0300')]);
    expect(m.get('a')?.file).toBe('route_2026-12-07_8.00 AM.gpx');
  });

  it('sem referência no XML, liga pelo horário', () => {
    const ws = [w('a', '2026-12-07 08:00:00 -0300', '2026-12-07 08:40:00 -0300'), w('b', '2026-12-08 18:00:00 -0300', '2026-12-08 18:30:00 -0300'), w('c', '2026-12-09 07:00:00 -0300', '2026-12-09 08:00:00 -0300')];
    const rs = [r('x.gpx', '2026-12-08 18:00:05 -0300', '2026-12-08 18:29:00 -0300'), r('y.gpx', '2026-12-07 08:00:02 -0300', '2026-12-07 08:39:00 -0300')];
    const m = matchRoutes(ws, rs);
    expect(m.get('a')?.file).toBe('y.gpx');
    expect(m.get('b')?.file).toBe('x.gpx');
    expect(m.has('c')).toBe(false);
  });
});
