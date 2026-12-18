/**
 * Metas de desempenho (ex.: teste físico de concurso): barra fixa (repetições) e corrida
 * (distância em tempo). Lógica pura: recebe testes e histórico e devolve os blocos de treino
 * que entram nos dias do plano. Quem grava e busca é o repo.
 *
 * Barra: Volume submáximo (séries de ~60% do máximo, 2x/semana) foi o que mais aumentou
 * repetições em quem já faz algumas; para quem faz 0, negativas (descida em 5 s) e elástico
 * levam à primeira repetição (MTN Tactical, 2018; Vigouroux & Devise, Bioengineering 2024).
 * Corrida: ritmos de Jack Daniels (VDOT). Tiros no ritmo da etapa (um pouco mais rápido que o
 * tempo atual, nunca além da meta), um treino contínuo (leve ou limiar) e teste a cada 4 semanas.
 */
import type { ISODate } from './dates';
import { diffDays } from './dates';
import type { PlanDay, PlanExercise } from './trainingPlan';

export type GoalMeta = 'barra' | 'barraTeste' | 'corridaInt' | 'corridaCont' | 'corridaTeste';

export interface GoalSettings {
  barra: { ativo: boolean; alvoReps: number };
  corrida: { ativo: boolean; distM: number; alvoSeg: number; /** 'sessao': no fim dos dias de superior; 'separado': sessões próprias. */ onde: 'sessao' | 'separado' };
}

export const DEFAULT_GOALS: GoalSettings = {
  barra: { ativo: true, alvoReps: 5 },
  corrida: { ativo: true, distM: 2400, alvoSeg: 14 * 60 + 30, onde: 'separado' }
};

export interface GoalTest {
  id: string;
  data: ISODate;
  tipo: 'barra' | 'corrida';
  /** Repetições (barra) ou segundos (corrida). */
  valor: number;
  /** Corrida: distância do teste (a meta pode mudar depois). */
  distM?: number;
  fonte: 'manual' | 'sessao' | 'health';
}

/** Barra: dias entre testes. Corrida: idem. */
export const RETESTE_BARRA = 14;
export const RETESTE_CORRIDA = 28;

/* ---------- Tempo ---------- */

export function fmtMMSS(seg: number | null | undefined): string {
  if (seg == null || !isFinite(seg)) return '—';
  const s = Math.round(seg);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** "14:30", "14m30", "870" (segundos) → segundos. */
export function parseMMSS(t: string): number | null {
  const m = t.trim().match(/^(\d{1,3})\s*[:m'.,]\s*(\d{1,2})\s*s?$/i);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const n = Number(t.trim());
  return t.trim() && isFinite(n) && n > 0 ? n : null;
}
/** Ritmo em min/km. */
export const pace = (seg: number, distM: number) => `${fmtMMSS((seg / distM) * 1000)}/km`;

/* ---------- VDOT (Daniels & Gilbert) ---------- */

/** Custo de O2 (mL/kg/min) a v m/min. */
const vo2At = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;
/** Fração do VO2máx sustentável por t minutos. */
const pctMax = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
export const vdot = (distM: number, seg: number) => vo2At(distM / (seg / 60)) / pctMax(seg / 60);
/** Velocidade (m/min) em que o custo é vo2. */
const vAt = (vo2: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + vo2))) / (2 * 0.000104);
/** Tempo de prova previsto para um VDOT. */
export function raceTime(v: number, distM: number): number {
  let lo = 60, hi = 6 * 3600;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdot(distM, mid) > v) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Segundos por km a uma fração do VDOT (leve ~70%, limiar ~88%). */
export const paceAt = (v: number, frac: number) => 60000 / vAt(v * frac);
/** Riegel: tempo equivalente em outra distância (para estimar com corridas do Watch). */
export const riegel = (seg: number, deM: number, paraM: number) => seg * (paraM / deM) ** 1.06;

/* ---------- Estado atual ---------- */

export interface RunLike { date: ISODate; durationMin: number; distanceKm?: number; type: string }
export interface LoggedEntry { logId: string; data: ISODate; meta?: GoalMeta; exId?: string; series: { reps?: number | null; seg?: number | null }[] }

export interface GoalStatus {
  hoje: ISODate;
  cfg: GoalSettings;
  barra: { atual: number | null; testeEm: ISODate | null; fonte: string | null; testeDevido: boolean; sessoes: number };
  corrida: {
    atualSeg: number | null; testeEm: ISODate | null; fonte: string | null; testeDevido: boolean;
    /** Sessões de tiros e contínuas já feitas (para variar os treinos). */
    tiros: number; continuos: number; ultimaTipo: 'corridaInt' | 'corridaCont' | null;
  };
}

/**
 * Nível atual de cada meta. Barra: último teste, ou mais, se depois dele saiu uma série de barra
 * livre com mais repetições. Corrida: último teste (manual ou de sessão); sem teste nas últimas
 * 6 semanas, a melhor corrida do Watch de 2 a 10 km, convertida para a distância da meta.
 */
export function goalStatus(cfg: GoalSettings, testes: GoalTest[], entradas: LoggedEntry[], corridas: RunLike[], hoje: ISODate): GoalStatus {
  const ord = [...testes].sort((a, b) => b.data.localeCompare(a.data));
  const daSessao = entradas.filter((e) => e.meta === 'barraTeste' || e.meta === 'corridaTeste');
  for (const e of daSessao) {
    const valor = e.meta === 'barraTeste' ? Math.max(0, ...e.series.map((s) => s.reps ?? 0)) : e.series.find((s) => s.seg)?.seg;
    const feito = e.meta === 'barraTeste' ? e.series.some((s) => s.reps != null) : valor != null;
    if (feito && valor != null) ord.push({ id: 's', data: e.data, tipo: e.meta === 'barraTeste' ? 'barra' : 'corrida', valor, distM: cfg.corrida.distM, fonte: 'sessao' });
  }
  ord.sort((a, b) => b.data.localeCompare(a.data));

  const tb = ord.find((t) => t.tipo === 'barra');
  let atualB = tb?.valor ?? null;
  let fonteB: string | null = tb ? (tb.fonte === 'manual' ? 'teste registrado' : 'teste na sessão') : null;
  // Séries de barra livre depois do teste mostram que o máximo é pelo menos aquilo.
  const livres = entradas.filter((e) => e.exId === 'Pullups' && e.meta !== 'barraTeste' && (!tb || e.data >= tb.data) && diffDays(e.data, hoje) <= 42);
  const melhorLivre = Math.max(0, ...livres.flatMap((e) => e.series.map((s) => s.reps ?? 0)));
  if (melhorLivre > (atualB ?? 0)) { atualB = melhorLivre; fonteB = 'melhor série nos treinos'; }

  const tc = ord.find((t) => t.tipo === 'corrida');
  let atualC: number | null = null;
  let fonteC: string | null = null;
  if (tc) {
    atualC = tc.distM && tc.distM !== cfg.corrida.distM ? riegel(tc.valor, tc.distM, cfg.corrida.distM) : tc.valor;
    fonteC = tc.fonte === 'manual' ? 'teste registrado' : 'teste na sessão';
  }
  if (!tc || diffDays(tc.data, hoje) > 42) {
    const est = corridas
      .filter((w) => w.type === 'Running' && w.distanceKm && w.distanceKm >= 2 && w.distanceKm <= 10 && w.durationMin > 0 && diffDays(w.date, hoje) <= 42)
      .map((w) => riegel(w.durationMin * 60, w.distanceKm! * 1000, cfg.corrida.distM));
    if (est.length && (atualC == null || Math.min(...est) < atualC)) { atualC = Math.min(...est); fonteC = 'estimado pelas corridas do Watch'; }
  }

  // Sessões de corrida feitas (com algum tempo anotado), uma por registro.
  const feitas = entradas.filter((e) => (e.meta === 'corridaInt' || e.meta === 'corridaCont') && e.series.some((s) => s.seg != null || s.reps != null));
  const sessoes = (m: GoalMeta) => new Set(feitas.filter((e) => e.meta === m).map((e) => e.logId)).size;
  const corridaLogs = [...feitas].sort((a, b) => b.data.localeCompare(a.data));
  return {
    hoje,
    cfg,
    barra: { atual: atualB, testeEm: tb?.data ?? null, fonte: fonteB, testeDevido: !tb || diffDays(tb.data, hoje) >= RETESTE_BARRA, sessoes: new Set(entradas.filter((e) => e.meta === 'barra').map((e) => e.logId)).size },
    corrida: {
      atualSeg: atualC, testeEm: tc?.data ?? null, fonte: fonteC, testeDevido: !tc || diffDays(tc.data, hoje) >= RETESTE_CORRIDA,
      tiros: sessoes('corridaInt'),
      continuos: sessoes('corridaCont'),
      ultimaTipo: (corridaLogs[0]?.meta as 'corridaInt' | 'corridaCont') ?? null
    }
  };
}

/* ---------- Blocos de treino ---------- */

export type GoalExercise = PlanExercise & { meta: GoalMeta; presc: string; /** Minutos que o bloco ocupa (corrida). */ minutos?: number };

const ex = (meta: GoalMeta, exId: string, nome: string, series: number, repsMin: number, repsMax: number, descansoSeg: number, presc: string, obs?: string, segundos: number | null = null): GoalExercise =>
  ({ meta, exId, nome, series, repsMin, repsMax, descansoSeg, segundos, presc, obs, incrementoKg: 0 });

/** Fase do treino de barra pelo máximo atual. */
export function barraFase(atual: number | null, alvo: number): 'base' | 'primeiras' | 'volume' | 'manutencao' {
  if (atual == null || atual === 0) return 'base';
  if (atual < 3) return 'primeiras';
  if (atual < alvo) return 'volume';
  return 'manutencao';
}

/** Bloco de barra fixa de um dia (dias de superior ou corpo inteiro, 2–3 vezes por semana). */
export function barraBlock(st: GoalStatus): GoalExercise[] {
  const { atual, testeDevido } = st.barra;
  const alvo = st.cfg.barra.alvoReps;
  const out: GoalExercise[] = [];
  if (testeDevido) {
    out.push(ex('barraTeste', 'Pullups', 'Teste: máximo de barras', 1, 1, Math.max(alvo, (atual ?? 0) + 1), 180, '1 série até não conseguir mais, com técnica de prova',
      'Faça logo depois do aquecimento, descansado. Conta só repetição completa: braços estendidos embaixo, queixo acima da barra, sem balanço. Anote as repetições: o treino se ajusta ao resultado.'));
  }
  const negativa = (series: number) => ex('barra', 'Pullups', 'Barra negativa (descida lenta)', series, 3, 3, 90, `${series} × 3 descidas de 5 s`,
    'Suba com um salto ou pisando no banco até o queixo passar da barra; desça contando 5 s até os braços estenderem. Sem controlar os 5 s, faça menos repetições.');
  switch (barraFase(atual, alvo)) {
    case 'base':
      out.push(negativa(3));
      out.push(ex('barra', 'Band_Assisted_Pull-Up', 'Barra fixa com elástico de auxílio', 3, 5, 8, 90, '3 × 5–8', 'Elástico que deixe fazer 5 a 8 com boa técnica; troque por um mais fraco quando passar de 8 em todas as séries.'));
      out.push(ex('barra', 'Scapular_Pull-Up', 'Suspensão e barra escapular', 2, 0, 0, 60, '2 × 25 s pendurado, com 5 barras escapulares no fim', 'Pendurado com braços estendidos e ombros longe das orelhas; no fim, puxe os ombros para baixo 5 vezes sem dobrar os cotovelos. Fortalece a pegada.', 25));
      break;
    case 'primeiras':
      out.push(ex('barra', 'Pullups', 'Barra fixa: séries de 1', 6, 1, 1, 60, '6 × 1 repetição, 1 min de intervalo', 'Repetições perfeitas, sem chegar perto da falha. Quando ficar fácil, faça algumas séries de 2.'));
      out.push(negativa(3));
      out.push(ex('barra', 'Band_Assisted_Pull-Up', 'Barra fixa com elástico de auxílio', 2, 6, 8, 90, '2 × 6–8 com o elástico mais fraco possível'));
      break;
    case 'volume': {
      const reps = Math.max(1, Math.round(atual! * 0.6));
      const series = atual! >= 4 ? 6 : 5;
      out.push(ex('barra', 'Pullups', 'Barra fixa: volume', series, reps, reps, 75, `${series} × ${reps} (cerca de 60% do seu máximo de ${atual}), 75 s de intervalo`,
        'Pare cada série sobrando 2 ou 3 repetições. Ao completar todas as séries com folga, acrescente uma série ou uma repetição na última.'));
      out.push(negativa(2));
      break;
    }
    case 'manutencao': {
      const reps = Math.max(2, atual! - 2);
      out.push(ex('barra', 'Pullups', 'Barra fixa: manutenção com folga', 4, reps, reps, 90, `4 × ${reps}`,
        `Meta de ${alvo} atingida. Continue até ${alvo + 2}–${alvo + 3} para ter folga no dia da prova (nervosismo, barra diferente).`));
    }
  }
  return out;
}

/** Tiros que se alternam de uma sessão para outra (distância, repetições, descanso em s). */
const TIROS: [number, number, number][] = [[400, 6, 90], [600, 4, 120], [200, 10, 60], [800, 3, 150]];

/** Ritmo da etapa (s/km): o tempo atual menos ~15 s, sem passar do ritmo da meta (e um pouco além dela, se já bateu). */
export function etapaSeg(st: GoalStatus): number {
  const { distM, alvoSeg } = st.cfg.corrida;
  const atual = st.corrida.atualSeg;
  const alvoEtapa = atual == null ? alvoSeg : atual > alvoSeg ? Math.max(alvoSeg, atual - 15) : alvoSeg - 15;
  return (alvoEtapa / distM) * 1000;
}

/**
 * Bloco de corrida: teste, tiros ou contínuo. Minutos já incluem aquecimento e volta à calma.
 * aposForca: vem depois da musculação (aquecimento mais curto). maxMin: encurta tiros/contínuo
 * para caber na sessão, sem descer de 3 tiros ou 15 min.
 */
export function corridaBlock(st: GoalStatus, tipo: 'corridaInt' | 'corridaCont', o: { aposForca?: boolean; maxMin?: number } = {}): GoalExercise[] {
  const { distM, alvoSeg } = st.cfg.corrida;
  const atual = st.corrida.atualSeg;
  const v = vdot(distM, atual ?? alvoSeg * 1.15);
  const leve = paceAt(v, 0.7);
  const limiar = paceAt(v, 0.88);
  const aqMin = o.aposForca ? 5 : 10;
  const aquec = (meta: GoalMeta, minutos: number): GoalExercise => ({
    ...ex(meta, '', 'Aquecimento: trote leve', 1, 0, 0, 0, `${aqMin} min a ${fmtMMSS(leve)}/km + 4 acelerações de 15 s`, 'Ritmo de conversa, com mobilidade de quadril e tornozelo antes.', aqMin * 60),
    minutos
  });
  const max = o.maxMin ?? Infinity;
  if (tipo === 'corridaInt' && st.corrida.testeDevido) {
    const t = ex('corridaTeste', '', `Teste: ${distM} m`, 1, 0, 0, 0, `${distM} m no melhor tempo (meta ${fmtMMSS(alvoSeg)}, ritmo ${pace(alvoSeg, distM)})`,
      `Em pista ou percurso plano medido. Saia no ritmo da meta e acelere no final. Anote o tempo total (mm:ss): os ritmos dos próximos treinos se ajustam a ele.${atual ? ` Último: ${fmtMMSS(atual)}.` : ''}`, null);
    // Teste vem antes da musculação, com aquecimento completo.
    const aq: GoalExercise = { ...ex('corridaTeste', '', 'Aquecimento: trote leve', 1, 0, 0, 0, `10 min a ${fmtMMSS(leve)}/km + 4 acelerações de 15 s`, 'Ritmo de conversa, com mobilidade de quadril e tornozelo antes.', 600), minutos: 12 };
    return [aq, { ...t, minutos: Math.ceil((atual ?? alvoSeg * 1.3) / 60) + 5 }];
  }
  if (tipo === 'corridaInt') {
    const [d, n0, desc] = TIROS[st.corrida.tiros % TIROS.length];
    const seg = Math.round((etapaSeg(st) * d) / 1000);
    const fixo = aqMin + 3;
    const cabe = Math.floor(((max - fixo) * 60) / (seg + desc));
    const n = Math.max(3, Math.min(n0, cabe));
    const t = ex('corridaInt', '', `Tiros de ${d} m`, n, 0, 0, desc, `${n} × ${d} m em ${fmtMMSS(seg)} (${fmtMMSS(etapaSeg(st))}/km), ${desc} s andando ou trotando entre eles`,
      'Ritmo constante em todos; se o último sair mais de 5 s acima do alvo, faça um tiro a menos na próxima vez. Anote o tempo de cada tiro em segundos.', seg);
    return [aquec('corridaInt', 0), { ...t, minutos: fixo + Math.ceil((n * (seg + desc)) / 60) }];
  }
  // Contínuo: alterna corrida leve e limiar.
  if (st.corrida.continuos % 2 === 0) {
    const ideal = atual && atual > alvoSeg * 1.25 ? 20 : 30;
    const min = Math.max(15, Math.min(ideal, max - 2));
    return [{ ...ex('corridaCont', '', 'Corrida leve contínua', 1, 0, 0, 0, `${min} min a ${fmtMMSS(leve)}/km`, 'Ritmo de conversa. Se precisar, alterne 4 min correndo e 1 min andando até conseguir o tempo todo.', min * 60), minutos: min + 2 }];
  }
  const bloco = Math.max(5, Math.min(8, Math.floor((max - aqMin - 5) / 2)));
  return [
    aquec('corridaCont', 0),
    { ...ex('corridaCont', '', `Limiar: 2 × ${bloco} min`, 2, 0, 0, 120, `2 × ${bloco} min a ${fmtMMSS(limiar)}/km, 2 min trotando entre eles`, 'Ritmo "confortavelmente difícil": dá para falar frases curtas.', bloco * 60), minutos: aqMin + 2 * bloco + 2 + 3 }
  ];
}

/* ---------- Aplicação ao plano ---------- */

/** IDs de puxadas verticais que o bloco de barra substitui. */
const PUXADAS = new Set(['Pullups', 'Chin-Up', 'Band_Assisted_Pull-Up', 'Wide-Grip_Lat_Pulldown', 'Close-Grip_Front_Lat_Pulldown']);
const ehSuperior = (nome: string) => /superior|corpo inteiro/i.test(nome);

/** Que corrida cabe em cada dia do plano (modo "sessao"): o 1º dia de superior tem tiros, o 2º contínuo. */
export function runDayKinds(dias: Pick<PlanDay, 'nome'>[]): ('corridaInt' | 'corridaCont' | null)[] {
  const sup = dias.map((d, i) => (ehSuperior(d.nome) ? i : -1)).filter((i) => i >= 0);
  const out: ('corridaInt' | 'corridaCont' | null)[] = dias.map(() => null);
  if (sup[0] != null) out[sup[0]] = 'corridaInt';
  if (sup.length > 1) out[sup.length > 2 ? sup[sup.length - 1] : sup[1]] = 'corridaCont';
  return out;
}

/** Próxima corrida em sessão própria (modo "separado"): alterna tiros e contínuo; teste vencido vem primeiro. */
export function nextSeparateRun(st: GoalStatus): 'corridaInt' | 'corridaCont' {
  if (st.corrida.testeDevido) return 'corridaInt';
  return st.corrida.ultimaTipo === 'corridaInt' ? 'corridaCont' : 'corridaInt';
}

export interface AppliedDay { nome: string; exercicios: (PlanExercise & { meta?: GoalMeta; presc?: string })[]; corrida: 'corridaInt' | 'corridaCont' | null; removidos: string[] }

/**
 * Dia do plano com as metas: o bloco de barra entra no lugar das puxadas (dias de superior e de
 * corpo inteiro); a corrida entra no fim (no começo, se for teste) e os últimos exercícios de
 * musculação saem até caber no tempo da sessão. Testes ficam no começo, com o corpo descansado.
 */
export function applyGoals(
  dias: PlanDay[], i: number, st: GoalStatus | null, minutos: number,
  estimate: (exs: PlanExercise[]) => number
): AppliedDay {
  const d = dias[i];
  const base = { nome: d.nome, exercicios: d.exercicios as AppliedDay['exercicios'], corrida: null, removidos: [] };
  if (!st) return base;
  const sup = ehSuperior(d.nome);
  let exs: AppliedDay['exercicios'] = [...d.exercicios];
  const testes: GoalExercise[] = [];
  if (st.cfg.barra.ativo && sup) {
    const bloco = barraBlock(st);
    testes.push(...bloco.filter((b) => b.meta === 'barraTeste'));
    const treino = bloco.filter((b) => b.meta !== 'barraTeste');
    const pos = exs.findIndex((e) => PUXADAS.has(e.exId));
    exs = exs.filter((e) => !PUXADAS.has(e.exId));
    exs.splice(pos >= 0 ? pos : Math.min(1, exs.length), 0, ...treino);
  }
  const tipo = st.cfg.corrida.ativo && st.cfg.corrida.onde === 'sessao' ? runDayKinds(dias)[i] : null;
  const removidos: string[] = [];
  let corrida: GoalExercise[] = [];
  // Só a musculação conta na estimativa; os blocos de corrida têm os próprios minutos.
  const forca = () => estimate([...testes, ...exs]);
  const runMin = (b: GoalExercise[]) => b.reduce((a, c) => a + (c.minutos ?? 0), 0);
  const ideal = tipo ? corridaBlock(st, tipo, { aposForca: true }) : [];
  // Para caber no tempo, saem exercícios de musculação do fim (ficam pelo menos os 2 primeiros);
  // depois, a corrida encolhe.
  while (exs.filter((e) => !e.meta).length > 2 && forca() + runMin(ideal) > minutos) {
    let idx = exs.length - 1;
    while (idx >= 0 && exs[idx].meta) idx--;
    if (idx < 0) break;
    removidos.unshift(exs[idx].nome);
    exs.splice(idx, 1);
  }
  if (tipo) corrida = corridaBlock(st, tipo, { aposForca: true, maxMin: minutos - forca() });
  const corridaTeste = corrida.some((c) => c.meta === 'corridaTeste');
  exs = corridaTeste ? [...testes, ...corrida, ...exs] : [...testes, ...exs, ...corrida];
  return { nome: d.nome, exercicios: exs, corrida: tipo, removidos };
}
