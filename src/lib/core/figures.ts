/**
 * Ilustrações próprias do app (figura feminina), desenhadas em SVG a partir de poses.
 * Não dependem de foto de terceiros: o free-exercise-db só tem fotos com modelo masculino,
 * e os bancos com figura feminina (Gym visual, RepDB, WorkoutLabs) são pagos ou exigem licença.
 *
 * Cada exercício tem duas poses (início e fim). Uma pose é um esqueleto 2D com ângulos
 * absolutos em graus (0 = para a direita, 90 = para baixo, -90 = para cima). A figura olha
 * para a direita. A animação interpola os ângulos, então os segmentos não mudam de tamanho.
 */

export type Pt = [number, number];

/** Braço: [braço, antebraço]. Perna: [coxa, canela, pé]. */
export interface Pose {
  /** Posição do quadril. Se faltar, vem da âncora (tornozelo, mão ou joelho perto). */
  hip?: Pt;
  /** Âncora: tornozelo da perna perto da câmera fica neste ponto. */
  ankle?: Pt;
  /** Âncora: mão perto da câmera fica neste ponto. */
  hand?: Pt;
  /** Âncora: joelho perto da câmera fica neste ponto. */
  knee?: Pt;
  /** Com `hip` e uma destas posições, o membro é resolvido por cinemática inversa. */
  fankle?: Pt;
  fhand?: Pt;
  /** Lado para onde o joelho/cotovelo dobra na cinemática inversa (1 ou -1). */
  kneeDir?: number;
  fkneeDir?: number;
  elbowDir?: number;
  fElbowDir?: number;
  /** Encurtamento dos braços (1 = inteiro): braço apontando para a câmera. */
  encurta?: number;
  torso: number;
  /** Inclinação da cabeça em relação ao tronco (graus). */
  head?: number;
  na?: [number, number];
  fa?: [number, number];
  nl?: [number, number, number];
  fl?: [number, number, number];
}

export type Joint = 'hip' | 'sh' | 'neck' | 'head' | 'ne' | 'nh' | 'fe' | 'fh' | 'nk' | 'nan' | 'nt' | 'fk' | 'fan' | 'ft' | 'chest';

/** Acessórios. Os com `at` seguem uma articulação; os outros ficam parados. */
export type Prop =
  | { t: 'db'; at: Joint; side?: boolean; dx?: number; dy?: number }
  | { t: 'bar'; at: Joint; w?: number }
  | { t: 'bench'; x: number; y: number; w: number; h?: number }
  | { t: 'incline'; x: number; y: number; len: number; ang: number; seatW?: number }
  | { t: 'pullbar'; x1: number; x2: number; y: number }
  | { t: 'band'; from: Joint | Pt; to: Joint | Pt }
  | { t: 'cable'; from: Pt; to: Joint }
  | { t: 'column'; x: number; y: number; w: number; h: number }
  | { t: 'mat'; x1: number; x2: number }
  | { t: 'step'; x: number; w: number; h: number }
  | { t: 'pad'; at: Joint; r?: number }
  | { t: 'anchor'; x: number; y: number; w: number; h: number };

export interface Figure {
  /** 'frente' desenha o tronco de frente (elevação lateral, caminhada lateral...). */
  vista?: 'lado' | 'frente';
  a: Pose;
  b: Pose;
  props?: Prop[];
  /** Escala da cena (para exercícios com os braços acima da cabeça ou em cima de um degrau). */
  zoom?: number;
  /** Duração de um ciclo (início → fim → início), em segundos. */
  ciclo?: number;
}

/* ---------- Medidas (viewBox 200 × 150, chão em y = 140) ---------- */

export const FLOOR = 140;
const L = { torso: 36, neck: 7, head: 8, ua: 21, fa: 19, th: 30, sh: 30, ft: 10 };

const rad = (d: number) => (d * Math.PI) / 180;
const add = (p: Pt, a: number, len: number): Pt => [p[0] + Math.cos(rad(a)) * len, p[1] + Math.sin(rad(a)) * len];
const vec = (a: number, len: number): Pt => [Math.cos(rad(a)) * len, Math.sin(rad(a)) * len];

export type Skeleton = Record<Joint, Pt>;

const A2: [number, number] = [90, 90];
const L3: [number, number, number] = [90, 90, 0];
const deg = (r: number) => (r * 180) / Math.PI;

/** Cinemática inversa de dois segmentos: ângulos [primeiro, segundo] para levar a ponta ao alvo. */
export function ik2(root: Pt, alvo: Pt, l1: number, l2: number, dir = 1): [number, number] {
  const dx = alvo[0] - root[0], dy = alvo[1] - root[1];
  const d = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, Math.hypot(dx, dy)));
  const base = deg(Math.atan2(dy, dx));
  const off = deg(Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const a1 = base - dir * off;
  const j = add(root, a1, l1);
  return [a1, deg(Math.atan2(alvo[1] - j[1], alvo[0] - j[0]))];
}

export function skeleton(p0: Pose, vista: 'lado' | 'frente' = 'lado'): Skeleton {
  const p = { ...p0, na: p0.na ?? A2, nl: p0.nl ?? L3 } as Pose & { na: [number, number]; nl: [number, number, number] };
  let fa: [number, number];
  let fl: [number, number, number];
  const front = vista === 'frente';
  // Na vista de frente, ombros e quadris ficam afastados do eixo do corpo.
  const shOff = front ? 13 : 0;
  const hipOff = front ? 7 : 0;
  let hip: Pt;
  if (p.hip) hip = p.hip;
  else if (p.ankle) {
    const t = vec(p.nl[0], L.th), s = vec(p.nl[1], L.sh);
    hip = [p.ankle[0] - t[0] - s[0] - hipOff, p.ankle[1] - t[1] - s[1]];
  } else if (p.knee) {
    const t = vec(p.nl[0], L.th);
    hip = [p.knee[0] - t[0] - hipOff, p.knee[1] - t[1]];
  } else if (p.hand) {
    const u = vec(p.na[0], L.ua), f = vec(p.na[1], L.fa), tr = vec(p.torso, L.torso);
    hip = [p.hand[0] - u[0] - f[0] - tr[0] - shOff, p.hand[1] - u[1] - f[1] - tr[1]];
  } else hip = [100, 74];
  const kd = p.kneeDir ?? 1, ed = p.elbowDir ?? -1;
  if (p.hip && p.ankle) p.nl = [...ik2([hip[0] + hipOff, hip[1]], p.ankle, L.th, L.sh, kd), p.nl[2]];
  fl = p.fl ?? p.nl;
  if (p.fankle) fl = [...ik2([hip[0] - hipOff, hip[1]], p.fankle, L.th, L.sh, p.fkneeDir ?? kd), fl[2]];
  const sh = add(hip, p.torso, L.torso);
  if (p.hip && p.hand) p.na = ik2([sh[0] + shOff, sh[1]], p.hand, L.ua, L.fa, ed);
  fa = p.fa ?? p.na;
  if (p.fhand) fa = ik2([sh[0] - shOff, sh[1]], p.fhand, L.ua, L.fa, p.fElbowDir ?? ed);
  const k = p.encurta ?? 1;
  const neck = add(sh, p.torso + (p.head ?? 0), L.neck * 0.6);
  const head = add(sh, p.torso + (p.head ?? 0), L.neck + L.head * 0.75);
  const chest = add(hip, p.torso, L.torso * 0.72);
  const nsh: Pt = [sh[0] + shOff, sh[1]];
  const fsh: Pt = [sh[0] - shOff, sh[1]];
  const nhip: Pt = [hip[0] + hipOff, hip[1]];
  const fhip: Pt = [hip[0] - hipOff, hip[1]];
  const ne = add(nsh, p.na[0], L.ua * k), nh = add(ne, p.na[1], L.fa * k);
  const fe = add(fsh, fa[0], L.ua * k), fh = add(fe, fa[1], L.fa * k);
  const nk = add(nhip, p.nl[0], L.th), nan = add(nk, p.nl[1], L.sh), nt = add(nan, p.nl[2], L.ft);
  const fk = add(fhip, fl[0], L.th), fan = add(fk, fl[1], L.sh), ft = add(fan, fl[2], L.ft);
  return { hip, sh, neck, head, chest, ne, nh, fe, fh, nk, nan, nt, fk, fan, ft };
}

/** Interpola ângulos pelo caminho mais curto. */
const lerpA = (a: number, b: number, t: number) => {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * t;
};
const lerpP = (a: Pt | undefined, b: Pt | undefined, t: number): Pt | undefined =>
  a && b ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : undefined;
function lerpArr<T extends number[]>(a: T, b: T, t: number): T { return a.map((v, i) => lerpA(v, b[i], t)) as T; }

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    hip: lerpP(a.hip, b.hip, t),
    ankle: lerpP(a.ankle, b.ankle, t),
    hand: lerpP(a.hand, b.hand, t),
    knee: lerpP(a.knee, b.knee, t),
    fankle: lerpP(a.fankle, b.fankle, t),
    fhand: lerpP(a.fhand, b.fhand, t),
    kneeDir: a.kneeDir, fkneeDir: a.fkneeDir, elbowDir: a.elbowDir, fElbowDir: a.fElbowDir,
    encurta: a.encurta != null || b.encurta != null ? (a.encurta ?? 1) + ((b.encurta ?? 1) - (a.encurta ?? 1)) * t : undefined,
    torso: lerpA(a.torso, b.torso, t),
    head: lerpA(a.head ?? 0, b.head ?? 0, t),
    na: lerpArr(a.na ?? A2, b.na ?? A2, t),
    fa: a.fa || b.fa ? lerpArr(a.fa ?? a.na ?? A2, b.fa ?? b.na ?? A2, t) : undefined,
    nl: lerpArr(a.nl ?? L3, b.nl ?? L3, t),
    fl: a.fl || b.fl ? lerpArr(a.fl ?? a.nl ?? L3, b.fl ?? b.nl ?? L3, t) : undefined
  };
}

/** Suaviza o vai e volta: 0 → 1 → 0 ao longo de um ciclo, com pausa nas pontas. */
export function cycle(fase: number): number {
  const x = fase % 1;
  const tri = x < 0.5 ? x * 2 : 2 - x * 2;
  const c = Math.min(1, Math.max(0, (tri - 0.1) / 0.8));
  return c * c * (3 - 2 * c);
}

/* ---------- Desenho ---------- */

const C = {
  pele: '#e2a882', peleLonge: '#c98d68', top: '#0f766e', topLonge: '#0b5c56', legging: '#3b3f5c', leggingLonge: '#5b5f7e',
  tenis: '#f1f5f9', sola: '#94a3b8', cabelo: '#4a2c1d', equip: '#475569', equipClaro: '#94a3b8', elastico: '#e0567a', chao: '#cbd5e1'
};
const f1 = (n: number) => Math.round(n * 10) / 10;
const P = (p: Pt) => `${f1(p[0])} ${f1(p[1])}`;
const line = (a: Pt, b: Pt, w: number, cor: string) =>
  `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${cor}" stroke-width="${w}" stroke-linecap="round"/>`;
const circle = (p: Pt, r: number, cor: string, extra = '') => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="${cor}"${extra}/>`;

function dumbbell(p: Pt, side: boolean): string {
  if (side) {
    return line([p[0] - 8, p[1]], [p[0] + 8, p[1]], 2.5, C.equip) +
      `<rect x="${f1(p[0] - 10)}" y="${f1(p[1] - 5)}" width="4" height="10" rx="1.5" fill="${C.equip}"/>` +
      `<rect x="${f1(p[0] + 6)}" y="${f1(p[1] - 5)}" width="4" height="10" rx="1.5" fill="${C.equip}"/>`;
  }
  return circle(p, 5.5, C.equip) + circle(p, 2, C.equipClaro);
}

function propSvg(pr: Prop, s: Skeleton, atras: boolean): string {
  const pt = (j: Joint | Pt): Pt => (Array.isArray(j) ? j : s[j]);
  switch (pr.t) {
    case 'db': return atras === pr.at.startsWith('f') ? dumbbell([pt(pr.at)[0] + (pr.dx ?? 0), pt(pr.at)[1] + (pr.dy ?? 0)], !!pr.side) : '';
    case 'bar': {
      if (atras) return '';
      const p = pt(pr.at), w = pr.w ?? 60;
      return line([p[0] - w / 2, p[1]], [p[0] + w / 2, p[1]], 2.5, C.equip) + circle(p, 9, C.equip) + circle(p, 3, C.equipClaro);
    }
    case 'bench': {
      if (!atras) return '';
      const h = pr.h ?? 4;
      return `<rect x="${pr.x}" y="${pr.y}" width="${pr.w}" height="${h}" rx="2" fill="${C.equip}"/>` +
        line([pr.x + 6, pr.y + h], [pr.x + 6, FLOOR], 3, C.equipClaro) + line([pr.x + pr.w - 6, pr.y + h], [pr.x + pr.w - 6, FLOOR], 3, C.equipClaro);
    }
    case 'incline': {
      if (!atras) return '';
      const top = add([pr.x, pr.y], pr.ang, pr.len);
      const seatW = pr.seatW ?? 22;
      return line([pr.x, pr.y], top, 5, C.equip) + line([pr.x, pr.y], [pr.x + seatW, pr.y], 5, C.equip) +
        line([pr.x + 4, pr.y], [pr.x + 4, FLOOR], 3, C.equipClaro) + line([pr.x + seatW - 4, pr.y], [pr.x + seatW - 4, FLOOR], 3, C.equipClaro) +
        line(add([pr.x, pr.y], pr.ang, pr.len * 0.55), [pr.x - 2, FLOOR], 2.5, C.equipClaro);
    }
    case 'pullbar':
      return atras ? line([pr.x1, pr.y], [pr.x2, pr.y], 3.5, C.equip) : '';
    case 'band':
      return atras ? '' : line(pt(pr.from), pt(pr.to), 2.2, C.elastico);
    case 'cable':
      return atras ? line(pr.from, pt(pr.to), 1.2, C.equip) : '';
    case 'column':
      return atras ? `<rect x="${pr.x}" y="${pr.y}" width="${pr.w}" height="${pr.h}" rx="2" fill="${C.equipClaro}" opacity="0.6"/>` : '';
    case 'anchor':
      return atras ? `<rect x="${pr.x}" y="${pr.y}" width="${pr.w}" height="${pr.h}" rx="2" fill="${C.equip}"/>` : '';
    case 'mat':
      return atras ? `<rect x="${pr.x1}" y="${FLOOR - 2.5}" width="${pr.x2 - pr.x1}" height="2.5" rx="1" fill="#7dd3c0"/>` : '';
    case 'step':
      return atras ? `<rect x="${pr.x}" y="${FLOOR - pr.h}" width="${pr.w}" height="${pr.h}" rx="1.5" fill="${C.equip}"/>` : '';
    case 'pad':
      return atras ? '' : circle(pt(pr.at), pr.r ?? 4.5, C.equip);
  }
}

function legSvg(hip: Pt, k: Pt, an: Pt, t: Pt, near: boolean): string {
  const cor = near ? C.legging : C.leggingLonge;
  const pele = near ? C.pele : C.peleLonge;
  // Legging até o meio da canela; tornozelo de pele; tênis.
  const mid: Pt = [k[0] + (an[0] - k[0]) * 0.8, k[1] + (an[1] - k[1]) * 0.8];
  return line(hip, k, 10.5, cor) + line(k, mid, 8, cor) + line(mid, an, 6, pele) + line(an, t, 5.5, C.tenis) +
    line([an[0], an[1] + 1.5], [t[0], t[1] + 1.5], 1.6, C.sola);
}

function armSvg(sh: Pt, e: Pt, h: Pt, near: boolean): string {
  const pele = near ? C.pele : C.peleLonge;
  const top = near ? C.top : C.topLonge;
  const manga: Pt = [sh[0] + (e[0] - sh[0]) * 0.3, sh[1] + (e[1] - sh[1]) * 0.3];
  return line(sh, e, 6.5, pele) + line(e, h, 5.5, pele) + line(sh, manga, 7.5, top) + circle(h, 3.3, pele);
}

function headSvg(s: Skeleton, torso: number, head: number, front: boolean): string {
  const ang = torso + head;
  const r = L.head * 0.8;
  if (front) {
    const hair = add(s.head, ang, r * 0.25);
    return line(s.neck, s.head, 5, C.pele) +
      circle(hair, r + 1.4, C.cabelo) + circle(add(s.head, ang + 180, 1), r, C.pele) +
      // Rabo de cavalo visto de frente: some atrás da cabeça; franja.
      `<path d="M ${P(add(hair, ang - 90, r))} A ${r} ${r} 0 0 1 ${P(add(hair, ang + 90, r))}" fill="none" stroke="${C.cabelo}" stroke-width="3"/>`;
  }
  // Perfil: rosto para a direita (frente do tronco = ângulo torso + 90).
  const frente = ang + 90, tras = ang - 90;
  const nuca = add(s.head, tras, r * 0.85);
  const rabo1 = add(add(nuca, tras, 4), ang + 180, 1);
  const rabo2 = add(rabo1, ang + 165, 11);
  return line(s.neck, s.head, 5, C.pele) +
    `<path d="M ${P(add(nuca, ang, 1.5))} Q ${P(add(rabo1, ang, 2))} ${P(rabo2)}" fill="none" stroke="${C.cabelo}" stroke-width="4.2" stroke-linecap="round"/>` +
    circle(s.head, r, C.pele) +
    // Cabelo cobrindo o alto e a parte de trás da cabeça.
    `<path d="M ${P(add(s.head, frente, r * 0.35))} A ${r} ${r} 0 1 0 ${P(add(s.head, ang + 145, r))} Z" fill="${C.cabelo}" transform="rotate(0)"/>` +
    circle(add(add(s.head, frente, r * 0.55), ang, -r * 0.1), 0.9, '#3b2a20');
}

function torsoSvg(s: Skeleton, torso: number, front: boolean): string {
  if (front) {
    const up = torso, side = torso + 90;
    const sL = add(s.sh, side, -12), sR = add(s.sh, side, 12);
    const wL = add(add(s.hip, up, L.torso * 0.45), side, -8.5), wR = add(add(s.hip, up, L.torso * 0.45), side, 8.5);
    const hL = add(s.hip, side, -11), hR = add(s.hip, side, 11);
    const cint = add(s.hip, up, L.torso * 0.35);
    return `<path d="M ${P(sL)} L ${P(sR)} Q ${P(add(wR, side, 1))} ${P(wR)} L ${P(add(cint, side, 9))} L ${P(add(cint, side, -9))} L ${P(wL)} Q ${P(add(wL, side, -1))} ${P(sL)} Z" fill="${C.top}" stroke="${C.top}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M ${P(add(cint, side, -9))} L ${P(add(cint, side, 9))} L ${P(hR)} L ${P(hL)} Z" fill="${C.legging}" stroke="${C.legging}" stroke-width="4" stroke-linejoin="round"/>`;
  }
  // Perfil: tronco com cintura marcada, peito e quadril um pouco mais largos.
  const frente = torso + 90;
  const cint = add(s.hip, torso, L.torso * 0.38);
  const top = line(cint, s.sh, 13, C.top) + circle(add(s.chest, frente, 3.2), 5, C.top);
  const quadril = line(s.hip, cint, 14, C.legging) + circle(add(s.hip, frente, -2.5), 7, C.legging);
  return quadril + top;
}

/** SVG completo de uma pose (conteúdo interno do <svg>). */
export function drawPose(pose: Pose, fig: Figure): string {
  const front = fig.vista === 'frente';
  const s = skeleton(pose, fig.vista);
  const props = fig.props ?? [];
  const off = front ? 13 : 0, hOff = front ? 7 : 0;
  const nsh: Pt = [s.sh[0] + off, s.sh[1]], fsh: Pt = [s.sh[0] - off, s.sh[1]];
  const nhip: Pt = [s.hip[0] + hOff, s.hip[1]], fhip: Pt = [s.hip[0] - hOff, s.hip[1]];
  const parts = [
    `<line x1="0" y1="${FLOOR + 0.5}" x2="200" y2="${FLOOR + 0.5}" stroke="${C.chao}" stroke-width="1"/>`,
    ...props.map((p) => propSvg(p, s, true)),
    front ? '' : armSvg(fsh, s.fe, s.fh, false),
    legSvg(fhip, s.fk, s.fan, s.ft, front),
    torsoSvg(s, pose.torso, front),
    front ? armSvg(fsh, s.fe, s.fh, true) : '',
    legSvg(nhip, s.nk, s.nan, s.nt, true),
    headSvg(s, pose.torso, pose.head ?? 0, front),
    armSvg(nsh, s.ne, s.nh, true),
    ...props.map((p) => propSvg(p, s, false))
  ];
  const z = fig.zoom ?? 1;
  const corpo = parts.slice(1).join('');
  return parts[0] + (z === 1 ? corpo : `<g transform="translate(100 ${FLOOR}) scale(${z}) translate(-100 -${FLOOR})">${corpo}</g>`);
}

export function drawFrame(fig: Figure, t: number): string {
  return drawPose(lerpPose(fig.a, fig.b, t), fig);
}
