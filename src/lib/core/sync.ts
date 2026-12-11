/**
 * Sincronização entre aparelhos por um arquivo criptografado por perfil (pasta oculta do app no Drive).
 * Aqui só a decisão e a junção; rede e criptografia ficam fora.
 */

export type SyncAction = 'enviar' | 'baixar' | 'juntar' | 'nada';

export interface SyncState {
  /** modifiedTime do arquivo remoto na última sincronização deste aparelho. */
  remotoEm: string | null;
  /** Quando este aparelho sincronizou pela última vez (ms). */
  em: number;
}

export function decideSync(remotoEm: string | null, ultimo: SyncState | null, alteradoLocalEm: number): SyncAction {
  if (!remotoEm) return 'enviar';
  if (!ultimo) return 'juntar'; // primeira vez neste aparelho com arquivo já existente
  const remotoMudou = remotoEm !== ultimo.remotoEm;
  const localMudou = alteradoLocalEm > ultimo.em;
  if (remotoMudou && localMudou) return 'juntar';
  if (remotoMudou) return 'baixar';
  if (localMudou) return 'enviar';
  return 'nada';
}

/** Chave de cada linha por tabela (sem o profileId, que é o mesmo no arquivo inteiro). */
const KEY: Record<string, (r: any) => string> = {
  foodPrefs: (r) => r.foodId,
  health: (r) => r.date,
  dayMeta: (r) => r.date,
  targets: (r) => r.semana,
  examIndicators: (r) => r.id,
  meta: (r) => r.key,
  routes: (r) => r.workoutId,
  menus: (r) => r.semana
};
const keyOf = (t: string, r: any): string => (KEY[t] ?? ((x: any) => x.id))(r);

function union<T>(local: T[] = [], remoto: T[] = [], key: (r: T) => string): T[] {
  const m = new Map<string, T>();
  for (const r of remoto) m.set(key(r), r);
  for (const r of local) m.set(key(r), r); // em conflito, vale o deste aparelho
  return [...m.values()];
}

export interface SyncContent {
  perfil: unknown;
  alimentosProprios: { id: string }[];
  receitas?: { id: string }[];
  compras?: { id: string }[];
  tabelas: Record<string, unknown[]>;
}

/**
 * Junta os dois lados linha a linha: o que só existe de um lado entra; o que existe nos dois fica com a
 * versão deste aparelho. Uma linha apagada num aparelho volta se o outro ainda a tiver (limitação conhecida).
 */
export function mergeContent<T extends SyncContent>(local: T, remoto: T): T {
  const tabelas: Record<string, unknown[]> = {};
  for (const t of new Set([...Object.keys(local.tabelas), ...Object.keys(remoto.tabelas)])) {
    tabelas[t] = union(local.tabelas[t], remoto.tabelas[t], (r) => keyOf(t, r));
  }
  const byId = (r: { id: string }) => r.id;
  return {
    ...local,
    alimentosProprios: union(local.alimentosProprios, remoto.alimentosProprios, byId),
    receitas: union(local.receitas, remoto.receitas, byId),
    compras: union(local.compras, remoto.compras, byId),
    tabelas
  };
}

export const syncFileName = (profileId: string) => `rsbhealth-${profileId}.healthbackup`;
