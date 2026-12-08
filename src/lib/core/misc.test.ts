import { describe, expect, it } from 'vitest';
import { buildIcs, fold, overlaps, type RoutineBlock } from './ics';
import { decryptText, encryptText, hashPassword, verifyPassword } from './crypto';
import { bigChange, rangeStatus, validateExamFile } from './exams';
import { effectiveStatus, matches } from './foods';
import { scale, sum } from './nutrients';
import { weekStart, weekday } from './dates';

const treino: RoutineBlock = { id: 'b1', titulo: 'Treino Superior A', categoria: 'Treino', dias: [0, 3], inicio: '07:00', duracaoMin: 60, alarmeMin: 15, ativo: true };

describe('datas', () => {
  it('semana começa na segunda', () => {
    expect(weekStart('2026-12-10')).toBe('2026-12-07');
    expect(weekday('2026-12-13')).toBe(6);
  });
});

describe('.ics', () => {
  it('gera evento semanal com alarme', () => {
    const ics = buildIcs([treino], { from: '2026-12-09', now: new Date(Date.UTC(2026, 11, 8)) });
    expect(ics).toContain('DTSTART:20261210T070000'); // primeira quinta a partir de quarta
    expect(ics).toContain('DTEND:20261210T080000');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TH');
    expect(ics).toContain('TRIGGER:-PT15M');
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it('dobra linhas longas', () => {
    const l = 'SUMMARY:' + 'á'.repeat(60);
    expect(fold(l).split('\r\n ').join('')).toBe(l);
  });
  it('acha sobreposição', () => {
    const estudo = { ...treino, id: 'b2', titulo: 'Estudo', dias: [3], inicio: '07:30' };
    expect(overlaps([treino, estudo])).toHaveLength(1);
  });
});

describe('criptografia', () => {
  it('backup ida e volta', async () => {
    const enc = await encryptText('{"a":1}', 'senha', 1000);
    expect(atob(enc.dados)).not.toContain('"a"');
    expect(await decryptText(enc, 'senha')).toBe('{"a":1}');
    await expect(decryptText(enc, 'errada')).rejects.toThrow('Senha incorreta');
  });
  it('senha do perfil', async () => {
    const h = await hashPassword('1234', 1000);
    expect(await verifyPassword('1234', h)).toBe(true);
    expect(await verifyPassword('4321', h)).toBe(false);
  });
});

describe('exames', () => {
  it('faixa', () => {
    expect(rangeStatus(5, 1, 4)).toBe('acima');
    expect(rangeStatus(0.5, 1, null)).toBe('abaixo');
    expect(rangeStatus(2, null, null)).toBe('sem faixa');
  });
  it('valida arquivo', () => {
    const ok = validateExamFile({ versao: 1, indicadores: [{ id: 'hb', nome: 'Hemoglobina', grupo: 'Hemograma', unidade: 'g/dL', ref_min: 13, ref_max: 17, ref_texto: null }], resultados: [{ indicador: 'hb', data: '2025-01-01', valor: 15 }] });
    expect(ok.ok).toBe(true);
    const bad = validateExamFile({ indicadores: [], resultados: [{ indicador: 'x', data: '1/1/2025', valor: 'a' }] });
    expect(bad.ok).toBe(false);
  });
  it('variação grande', () => {
    expect(bigChange([{ data: '2024-01-01', valor: 100 }, { data: '2025-01-01', valor: 150 }])).toBeCloseTo(0.5);
    expect(bigChange([{ data: '2024-01-01', valor: 100 }, { data: '2025-01-01', valor: 105 }])).toBeNull();
  });
});

describe('alimentos', () => {
  it('pausa vence sozinha', () => {
    const p = { profileId: 'p', foodId: 'f', status: 'pausado' as const, pausadoAte: '2026-12-10' };
    expect(effectiveStatus(p, '2026-12-09')).toBe('pausado');
    expect(effectiveStatus(p, '2026-12-10')).toBe('ativo');
    expect(effectiveStatus(undefined, '2026-12-10')).toBeNull();
  });
  it('busca sem acento', () => {
    expect(matches({ nome: 'Frango, peito, sem pele, grelhado', grupo: 'Carnes' }, 'peito frango')).toBe(true);
    expect(matches({ nome: 'Pão, trigo, francês', grupo: 'Cereais' }, 'pao frances')).toBe(true);
  });
  it('porção', () => {
    const n = scale({ kcal: 159, prot: 32, gord: 2.5, carb: 0, fibra: null, ca: 5, mg: 30, fe: 0.3, na: 50, k: 300, zn: 1, vitc: null }, 150);
    expect(n.kcal).toBe(238.5);
    expect(n.fibra).toBeNull();
    expect(sum([n, n]).prot).toBe(96);
  });
});
