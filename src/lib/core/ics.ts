import { addDays, weekday, type ISODate } from './dates';

export interface RoutineBlock {
  id: string;
  titulo: string;
  categoria: 'Treino' | 'Estudo' | 'Medição' | 'Refeição' | 'Compras' | 'Outro';
  /** 0 = segunda ... 6 = domingo */
  dias: number[];
  inicio: string; // "HH:MM"
  duracaoMin: number;
  alarmeMin: number | null;
  ativo: boolean;
}

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Dobra linhas em 75 octetos, como pede a RFC 5545. */
export function fold(line: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let curLen = 0;
  for (const ch of line) {
    const l = bytes.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (curLen + l > limit) { parts.push(cur); cur = ''; curLen = 0; }
    cur += ch; curLen += l;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function local(date: ISODate, hhmm: string): string {
  return date.replace(/-/g, '') + 'T' + hhmm.replace(':', '') + '00';
}

function addMinutes(hhmm: string, min: number): { time: string; dayShift: number } {
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + min;
  const dayShift = Math.floor(total / 1440);
  const t = ((total % 1440) + 1440) % 1440;
  return { time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`, dayShift };
}

/**
 * Gera um calendário .ics com um evento semanal recorrente por bloco.
 * Horário "flutuante" (sem fuso): o Calendário usa o fuso do aparelho.
 * Títulos genéricos: nada de peso, exames ou dieta nos eventos.
 */
export function buildIcs(blocks: RoutineBlock[], opts: { from: ISODate; calName?: string; now?: Date }): string {
  const now = opts.now ?? new Date();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RSBHealth//Rotina//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(opts.calName ?? 'Health App')}`
  ];
  for (const b of blocks) {
    if (!b.ativo || !b.dias.length) continue;
    const dias = [...b.dias].sort((a, c) => a - c);
    // Primeira ocorrência: o primeiro dia da lista a partir de "from".
    let first = opts.from;
    for (let i = 0; i < 7; i++) {
      if (dias.includes(weekday(first))) break;
      first = addDays(first, 1);
    }
    const end = addMinutes(b.inicio, b.duracaoMin);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${b.id}@rsbhealth`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${local(first, b.inicio)}`,
      `DTEND:${local(addDays(first, end.dayShift), end.time)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${dias.map((d) => BYDAY[d]).join(',')}`,
      `SUMMARY:${esc(b.titulo)}`,
      `CATEGORIES:${esc(b.categoria)}`
    );
    if (b.alarmeMin != null) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(b.titulo)}`, `TRIGGER:-PT${b.alarmeMin}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Blocos que se sobrepõem no mesmo dia da semana. */
export function overlaps(blocks: RoutineBlock[]): [RoutineBlock, RoutineBlock, number][] {
  const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const out: [RoutineBlock, RoutineBlock, number][] = [];
  const act = blocks.filter((b) => b.ativo);
  for (let i = 0; i < act.length; i++)
    for (let j = i + 1; j < act.length; j++) {
      const a = act[i], b = act[j];
      for (const d of a.dias) {
        if (!b.dias.includes(d)) continue;
        const a0 = toMin(a.inicio), a1 = a0 + a.duracaoMin, b0 = toMin(b.inicio), b1 = b0 + b.duracaoMin;
        if (a0 < b1 && b0 < a1) out.push([a, b, d]);
      }
    }
  return out;
}

/** Evento recorrente da API do Google Agenda para um bloco da rotina (mesmas regras do .ics). */
export function blockToGoogleEvent(b: RoutineBlock, from: ISODate, timeZone: string) {
  const dias = [...b.dias].sort((a, c) => a - c);
  let first = from;
  for (let i = 0; i < 7 && !dias.includes(weekday(first)); i++) first = addDays(first, 1);
  const end = addMinutes(b.inicio, b.duracaoMin);
  return {
    summary: b.titulo,
    start: { dateTime: `${first}T${b.inicio}:00`, timeZone },
    end: { dateTime: `${addDays(first, end.dayShift)}T${end.time}:00`, timeZone },
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${dias.map((d) => BYDAY[d]).join(',')}`],
    reminders: b.alarmeMin != null ? { useDefault: false, overrides: [{ method: 'popup', minutes: b.alarmeMin }] } : { useDefault: false },
    extendedProperties: { private: { rsbBlock: b.id } }
  };
}
