/**
 * Poses da figura feminina para os exercícios do plano feminino (início = a, fim = b).
 * Chão em y = 140. Ângulos absolutos: 0 = direita, 90 = baixo, -90 = cima, 180 = esquerda.
 */
import { FLOOR, type Figure } from './figures';

const F = FLOOR - 2; // altura do tornozelo com o pé no chão
const BENCH = 104; // tampo do banco plano

export const FIGURES: Record<string, Figure> = {
  /* ---------- Inferiores ---------- */
  Goblet_Squat: {
    a: { ankle: [100, F], torso: -90, na: [70, -70], fa: [75, -65], nl: [90, 90, 0], fl: [92, 88, 0] },
    b: { ankle: [100, F], torso: -58, na: [105, -40], fa: [110, -35], nl: [8, 116, 0], fl: [12, 112, 0] },
    props: [{ t: 'db', at: 'nh' }]
  },
  Barbell_Hip_Thrust: {
    a: { hip: [88, 122], ankle: [124, F], hand: [86, 112], torso: -145, head: 30, nl: [0, 0, 0] },
    b: { hip: [94, 99], ankle: [124, F], hand: [92, 90], torso: -177, head: 62, nl: [0, 0, 0] },
    props: [{ t: 'bench', x: 34, y: BENCH, w: 32 }, { t: 'db', at: 'hip', side: true, dy: -8 }]
  },
  Stiff_Legged: {
    a: { ankle: [100, F], torso: -90, na: [90, 90], fa: [92, 92], nl: [88, 92, 0], fl: [90, 90, 0] },
    b: { ankle: [100, F], torso: -12, head: -10, na: [88, 90], fa: [90, 92], nl: [100, 85, 0], fl: [102, 84, 0] },
    props: [{ t: 'db', at: 'nh' }]
  },
  Split_Squat_with_Dumbbells: {
    a: { hip: [100, 82], ankle: [124, F], fankle: [64, BENCH - 3], fkneeDir: 1, torso: -84, na: [90, 90], nl: [0, 0, 0], fl: [0, 0, 180] },
    b: { hip: [94, 100], ankle: [124, F], fankle: [64, BENCH - 3], fkneeDir: 1, torso: -72, na: [95, 92], nl: [0, 0, 0], fl: [0, 0, 180] },
    props: [{ t: 'bench', x: 34, y: BENCH, w: 36 }, { t: 'db', at: 'nh' }]
  },
  Dumbbell_Rear_Lunge: {
    a: { ankle: [112, F], torso: -90, na: [90, 90], fa: [92, 92], nl: [90, 90, 0], fl: [92, 88, 0] },
    b: { ankle: [112, F], torso: -82, na: [92, 90], fa: [94, 92], nl: [15, 100, 0], fl: [100, 170, -30] },
    props: [{ t: 'db', at: 'nh' }]
  },
  Dumbbell_Step_Ups: {
    zoom: 0.88,
    a: { hip: [100, 86], ankle: [114, FLOOR - 26], fankle: [92, F], torso: -80, na: [92, 90], nl: [0, 0, 0], fl: [0, 0, 0] },
    b: { hip: [110, 58], ankle: [114, FLOOR - 26], fankle: [100, FLOOR - 40], torso: -88, na: [90, 90], nl: [0, 0, 0], fl: [0, 0, 30] },
    props: [{ t: 'step', x: 100, w: 46, h: 24 }, { t: 'db', at: 'nh' }]
  },
  Plie_Dumbbell_Squat: {
    vista: 'frente',
    a: { hip: [100, 77], ankle: [124, F], fankle: [76, F], fkneeDir: -1, hand: [101, 118], fhand: [99, 118], elbowDir: 1, fElbowDir: -1, torso: -90, nl: [0, 0, 0], fl: [0, 0, 180] },
    b: { hip: [100, 100], ankle: [124, F], fankle: [76, F], fkneeDir: -1, hand: [101, 140 - 2], fhand: [99, 138], elbowDir: 1, fElbowDir: -1, torso: -90, nl: [0, 0, 0], fl: [0, 0, 180] },
    props: [{ t: 'db', at: 'nh', dx: -1, dy: 4 }]
  },
  Monster_Walk: {
    vista: 'frente',
    a: { ankle: [116, F], torso: -90, na: [70, 110], fa: [110, 70], nl: [82, 92, 0], fl: [98, 92, 180] },
    b: { ankle: [128, F], torso: -90, na: [70, 110], fa: [110, 70], nl: [68, 98, 0], fl: [98, 92, 180] },
    props: [{ t: 'band', from: 'nk', to: 'fk' }]
  },
  Thigh_Abductor: {
    vista: 'frente',
    a: { hip: [100, 100], torso: -90, na: [75, 120], fa: [105, 60], nl: [60, 90, 0], fl: [120, 90, 180] },
    b: { hip: [100, 100], torso: -90, na: [75, 120], fa: [105, 60], nl: [35, 100, 0], fl: [145, 80, 180] },
    props: [{ t: 'pad', at: 'nk', r: 5 }, { t: 'pad', at: 'fk', r: 5 }, { t: 'bench', x: 78, y: 104, w: 44 }]
  },
  Glute_Kickback: {
    a: { hip: [80, 104], torso: -10, head: 0, na: [92, 92], fa: [90, 90], nl: [92, 180, 180], fl: [110, 190, 190] },
    b: { hip: [80, 104], torso: -10, head: -5, na: [92, 92], fa: [90, 90], nl: [92, 180, 180], fl: [190, 185, 200] },
    props: [{ t: 'mat', x1: 30, x2: 160 }]
  },
  'One-Legged_Cable_Kickback': {
    a: { ankle: [100, F], torso: -80, na: [10, 0], fa: [12, 2], nl: [92, 90, 0], fl: [100, 105, 10] },
    b: { ankle: [100, F], torso: -68, na: [18, 8], fa: [20, 10], nl: [94, 90, 0], fl: [140, 110, 30] },
    props: [{ t: 'column', x: 150, y: 20, w: 18, h: 120 }, { t: 'cable', from: [150, 132], to: 'fan' }]
  },
  Lying_Leg_Curls: {
    a: { hip: [96, 100], torso: 0, head: -10, na: [70, 130], nl: [180, 180, 100], fl: [181, 181, 100] },
    b: { hip: [96, 100], torso: 0, head: -10, na: [70, 130], nl: [180, -80, 10], fl: [181, -78, 10] },
    props: [{ t: 'bench', x: 50, y: 106, w: 96 }, { t: 'pad', at: 'nan', r: 4.5 }]
  },
  Natural_Glute_Ham_Raise: {
    a: { knee: [104, FLOOR - 4], torso: -90, na: [80, 60], nl: [90, 180, -95] },
    b: { knee: [104, FLOOR - 4], torso: -32, head: -10, na: [50, 70], nl: [148, 180, -95] },
    props: [{ t: 'mat', x1: 40, x2: 175 }, { t: 'anchor', x: 64, y: FLOOR - 14, w: 26, h: 6 }]
  },
  Standing_Dumbbell_Calf_Raise: {
    a: { ankle: [96, FLOOR - 10], torso: -90, na: [90, 90], nl: [90, 90, -12], fl: [91, 90, -12] },
    b: { ankle: [96, FLOOR - 19], torso: -90, na: [90, 90], nl: [90, 90, 50], fl: [91, 90, 50] },
    props: [{ t: 'step', x: 99, w: 34, h: 8 }, { t: 'db', at: 'nh' }]
  },

  /* ---------- Superiores ---------- */
  'Band_Assisted_Pull-Up': {
    zoom: 0.92,
    a: { hand: [100, 22], torso: -90, na: [-84, -88], fa: [-96, -92], nl: [100, 140, 60], fl: [98, 138, 60] },
    b: { hand: [100, 22], torso: -95, head: -10, na: [140, -50], fa: [40, -130], nl: [100, 140, 60], fl: [98, 138, 60] },
    props: [{ t: 'pullbar', x1: 60, x2: 140, y: 22 }, { t: 'band', from: [100, 22], to: 'nk' }]
  },
  Dumbbell_Bench_Press: {
    a: { hip: [112, 96], torso: 180, head: 0, na: [90, -90], fa: [88, -88], nl: [30, 90, 0], fl: [28, 92, 0] },
    b: { hip: [112, 96], torso: 180, head: 0, na: [-90, -90], fa: [-92, -92], nl: [30, 90, 0], fl: [28, 92, 0] },
    props: [{ t: 'bench', x: 60, y: 100, w: 62 }, { t: 'db', at: 'nh', side: true }]
  },
  Incline_Dumbbell_Press: {
    a: { hip: [114, 102], torso: -150, na: [120, -80], fa: [118, -82], nl: [0, 90, 0], fl: [-2, 92, 0] },
    b: { hip: [114, 102], torso: -150, na: [-60, -60], fa: [-62, -62], nl: [0, 90, 0], fl: [-2, 92, 0] },
    props: [{ t: 'incline', x: 112, y: 108, len: 48, ang: -150, seatW: 26 }, { t: 'db', at: 'nh', side: true }]
  },
  'One-Arm_Dumbbell_Row': {
    a: { hip: [84, 80], ankle: [78, F], fhand: [124, BENCH + 2], torso: -4, head: 5, na: [90, 90], nl: [0, 0, 0], fl: [90, 180, 180] },
    b: { hip: [84, 80], ankle: [78, F], fhand: [124, BENCH + 2], torso: -4, head: 5, na: [-150, 100], nl: [0, 0, 0], fl: [90, 180, 180] },
    props: [{ t: 'bench', x: 40, y: BENCH + 6, w: 98 }, { t: 'db', at: 'nh' }]
  },
  Dumbbell_Incline_Row: {
    a: { hip: [84, 84], ankle: [66, F], torso: -32, head: -5, na: [90, 90], nl: [0, 0, 0] },
    b: { hip: [84, 84], ankle: [66, F], torso: -32, head: -5, na: [-150, 100], nl: [0, 0, 0] },
    props: [{ t: 'incline', x: 92, y: 98, len: 40, ang: -32, seatW: 0 }, { t: 'db', at: 'nh' }]
  },
  Seated_Dumbbell_Press: {
    a: { hip: [94, 102], torso: -92, na: [170, -95], fa: [172, -95], nl: [0, 90, 0], fl: [-2, 92, 0] },
    b: { hip: [94, 102], torso: -92, na: [-98, -92], fa: [-96, -90], nl: [0, 90, 0], fl: [-2, 92, 0] },
    props: [{ t: 'incline', x: 92, y: 108, len: 50, ang: -95, seatW: 24 }, { t: 'db', at: 'nh', side: true }]
  },
  Side_Lateral_Raise: {
    vista: 'frente',
    a: { ankle: [107, F], torso: -90, na: [80, 85], fa: [100, 95], nl: [90, 90, 0], fl: [90, 90, 180] },
    b: { ankle: [107, F], torso: -90, na: [-5, 0], fa: [185, 180], nl: [90, 90, 0], fl: [90, 90, 180] },
    props: [{ t: 'db', at: 'nh' }, { t: 'db', at: 'fh' }]
  },
  Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench: {
    a: { hip: [78, 78], ankle: [74, F], torso: -22, head: 10, na: [90, 90], nl: [0, 0, 0] },
    b: { hip: [78, 78], ankle: [74, F], torso: -22, head: 10, na: [90, 90], encurta: 0.12, nl: [0, 0, 0] },
    props: [{ t: 'incline', x: 170, y: 112, len: 52, ang: -148, seatW: 0 }, { t: 'db', at: 'nh' }]
  },
  Dumbbell_Bicep_Curl: {
    a: { ankle: [100, F], torso: -90, na: [92, 92], fa: [90, 90], nl: [90, 90, 0], fl: [91, 89, 0] },
    b: { ankle: [100, F], torso: -90, na: [95, -60], fa: [93, -62], nl: [90, 90, 0], fl: [91, 89, 0] },
    props: [{ t: 'db', at: 'nh' }]
  },
  Standing_Dumbbell_Triceps_Extension: {
    zoom: 0.85,
    a: { ankle: [100, F], torso: -90, na: [-100, 75], nl: [90, 90, 0], fl: [91, 89, 0] },
    b: { ankle: [100, F], torso: -90, na: [-100, -95], nl: [90, 90, 0], fl: [91, 89, 0] },
    props: [{ t: 'db', at: 'nh', side: true }]
  },

  /* ---------- Abdômen ---------- */
  Plank: {
    a: { ankle: [50, F - 1], torso: -2, head: -6, na: [90, 0], fa: [90, 0], nl: [176, 176, 110], fl: [176, 176, 110] },
    b: { ankle: [50, F - 1], torso: -6, head: -6, na: [90, 0], fa: [90, 0], nl: [172, 177, 110], fl: [172, 177, 110] },
    props: [{ t: 'mat', x1: 36, x2: 164 }]
  },
  Side_Bridge: {
    vista: 'frente',
    a: { hip: [96, 124], torso: -12, head: 0, na: [90, 0], fa: [-80, -100], nl: [172, 176, 100], fl: [174, 178, 100] },
    b: { hip: [96, 112], torso: -2, head: 0, na: [90, 0], fa: [-80, -100], nl: [182, 180, 100], fl: [184, 182, 100] },
    props: [{ t: 'mat', x1: 36, x2: 164 }]
  },
  Reverse_Crunch: {
    a: { hip: [100, 130], torso: 180, head: 0, na: [10, 0], fa: [12, 2], nl: [-60, 30, -60], fl: [-58, 32, -58] },
    b: { hip: [100, 124], torso: 170, head: -15, na: [10, 0], fa: [12, 2], nl: [-120, -30, -90], fl: [-118, -28, -88] },
    props: [{ t: 'mat', x1: 40, x2: 160 }]
  }
};

// Mesma pose para as variações com outro implemento.
FIGURES['Stiff-Legged_Dumbbell_Deadlift'] = FIGURES.Stiff_Legged;
delete FIGURES.Stiff_Legged;

export const hasFigure = (id: string | undefined): boolean => !!id && id in FIGURES;
