/** Nomes em português dos tipos de treino, estatísticas e metadados do Apple Health. */

const TYPES: Record<string, string> = {
  TraditionalStrengthTraining: 'Musculação',
  FunctionalStrengthTraining: 'Treino funcional',
  CoreTraining: 'Core',
  HighIntensityIntervalTraining: 'HIIT',
  CrossTraining: 'Cross training',
  MixedCardio: 'Cardio misto',
  Flexibility: 'Flexibilidade',
  Cooldown: 'Desaquecimento',
  PreparationAndRecovery: 'Preparação e recuperação',
  MindAndBody: 'Mente e corpo',
  Yoga: 'Ioga',
  Pilates: 'Pilates',
  Barre: 'Barre',
  TaiChi: 'Tai chi',
  Running: 'Corrida',
  Walking: 'Caminhada',
  Hiking: 'Trilha',
  Cycling: 'Ciclismo',
  HandCycling: 'Ciclismo de mão',
  Swimming: 'Natação',
  WaterFitness: 'Hidroginástica',
  Rowing: 'Remo',
  Elliptical: 'Elíptico',
  StairClimbing: 'Simulador de escada',
  Stairs: 'Escadas',
  StepTraining: 'Step',
  JumpRope: 'Pular corda',
  Climbing: 'Escalada',
  Dance: 'Dança',
  CardioDance: 'Dança aeróbica',
  SocialDance: 'Dança de salão',
  MartialArts: 'Artes marciais',
  Boxing: 'Boxe',
  Kickboxing: 'Kickboxing',
  Wrestling: 'Luta',
  Gymnastics: 'Ginástica',
  Soccer: 'Futebol',
  Basketball: 'Basquete',
  Volleyball: 'Vôlei',
  Tennis: 'Tênis',
  TableTennis: 'Tênis de mesa',
  Badminton: 'Badminton',
  Pickleball: 'Pickleball',
  Squash: 'Squash',
  Golf: 'Golfe',
  SurfingSports: 'Surfe',
  PaddleSports: 'Remo/caiaque',
  SkatingSports: 'Patinação',
  DownhillSkiing: 'Esqui',
  Snowboarding: 'Snowboard',
  Play: 'Brincadeira',
  Fishing: 'Pesca',
  Equestrian: 'Hipismo',
  SwimBikeRun: 'Triatlo',
  Transition: 'Transição',
  Other: 'Outro'
};

/** Tipos em que faz sentido registrar exercícios com séries e cargas. */
export const STRENGTH_TYPES = new Set(['TraditionalStrengthTraining', 'FunctionalStrengthTraining', 'CoreTraining', 'HighIntensityIntervalTraining', 'CrossTraining', 'MixedCardio', 'Flexibility', 'Gymnastics', 'Pilates', 'Other']);

export function workoutName(type: string): string {
  return TYPES[type] ?? type.replace(/([a-z])([A-Z])/g, '$1 $2');
}

const STATS: Record<string, string> = {
  ActiveEnergyBurned: 'Energia ativa',
  BasalEnergyBurned: 'Energia basal',
  HeartRate: 'Frequência cardíaca',
  DistanceWalkingRunning: 'Distância (caminhada/corrida)',
  DistanceCycling: 'Distância (ciclismo)',
  DistanceSwimming: 'Distância (natação)',
  SwimmingStrokeCount: 'Braçadas',
  StepCount: 'Passos',
  FlightsClimbed: 'Andares',
  RunningPower: 'Potência de corrida',
  RunningSpeed: 'Velocidade de corrida',
  RunningStrideLength: 'Comprimento da passada',
  RunningVerticalOscillation: 'Oscilação vertical',
  RunningGroundContactTime: 'Tempo de contato com o solo',
  CyclingPower: 'Potência (ciclismo)',
  CyclingSpeed: 'Velocidade (ciclismo)',
  CyclingCadence: 'Cadência (ciclismo)',
  PhysicalEffort: 'Esforço físico',
  WorkoutEffortScore: 'Esforço do treino',
  EstimatedWorkoutEffortScore: 'Esforço estimado',
  OxygenSaturation: 'Oxigênio no sangue',
  RespiratoryRate: 'Frequência respiratória'
};
export const statName = (t: string) => STATS[t] ?? t.replace(/([a-z])([A-Z])/g, '$1 $2');

const META: Record<string, string> = {
  IndoorWorkout: 'Ambiente fechado',
  ElevationAscended: 'Subida acumulada',
  ElevationDescended: 'Descida acumulada',
  AverageMETs: 'METs médios',
  WeatherTemperature: 'Temperatura',
  WeatherHumidity: 'Umidade',
  WeatherCondition: 'Condição do tempo',
  TimeZone: 'Fuso horário',
  SwimmingLocationType: 'Local da natação',
  LapLength: 'Comprimento da piscina',
  SwimmingStrokeStyle: 'Estilo de nado',
  AverageSpeed: 'Velocidade média',
  MaximumSpeed: 'Velocidade máxima',
  GroupFitness: 'Aula em grupo',
  CoachedWorkout: 'Treino guiado',
  WorkoutBrandName: 'Marca do treino',
  PhysicalEffortEstimationType: 'Tipo de estimativa de esforço',
  ActivityType: 'Tipo de atividade'
};
export const metaName = (k: string) => META[k] ?? k.replace(/([a-z])([A-Z])/g, '$1 $2');

const EVENTS: Record<string, string> = { Pause: 'Pausas', Resume: 'Retomadas', Lap: 'Voltas', Segment: 'Segmentos', Marker: 'Marcadores', MotionPaused: 'Pausas automáticas', MotionResumed: 'Retomadas automáticas', PauseOrResumeRequest: 'Pedidos de pausa' };
export const eventName = (k: string) => EVENTS[k] ?? k;

/** 75.5 -> "1h15" ; 42 -> "42 min" */
export function fmtDuration(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min)) return '—';
  const m = Math.round(min);
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0');
}

/** segundos por km -> "5'32\"/km" */
export function fmtPace(sPerKm: number): string {
  const s = Math.round(sPerKm);
  return Math.floor(s / 60) + "'" + String(s % 60).padStart(2, '0') + '"';
}

/** Hora local do texto do Health: "2026-01-05 18:00:00 -0300" -> "18:00" */
export const localTime = (s: string) => s.slice(11, 16);
