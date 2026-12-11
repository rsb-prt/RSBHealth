/** Criptografia com a Web Crypto do navegador: PBKDF2 + AES-GCM. */

const ITER = 310_000;

function b64(bytes: ArrayBuffer | Uint8Array): string {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

function random(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey', 'deriveBits']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export interface PasswordHash { salt: string; hash: string; iter: number }

/** Hash da senha do perfil, para conferir na troca de perfil. */
export async function hashPassword(password: string, iter = ITER): Promise<PasswordHash> {
  const salt = random(16);
  const key = await pbkdf2(password, salt, iter);
  return { salt: b64(salt), hash: b64(await crypto.subtle.exportKey('raw', key)), iter };
}

export async function verifyPassword(password: string, h: PasswordHash): Promise<boolean> {
  const key = await pbkdf2(password, unb64(h.salt), h.iter);
  const got = b64(await crypto.subtle.exportKey('raw', key));
  // Comparação de tempo constante.
  if (got.length !== h.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ h.hash.charCodeAt(i);
  return diff === 0;
}

export interface EncryptedFile {
  formato: 'rsbhealth-backup';
  versao: 1;
  kdf: { nome: 'PBKDF2-SHA256'; iter: number; salt: string };
  iv: string;
  dados: string;
}

export async function encryptText(plain: string, password: string, iter = ITER): Promise<EncryptedFile> {
  const salt = random(16);
  const iv = random(12);
  const key = await pbkdf2(password, salt, iter);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
  return { formato: 'rsbhealth-backup', versao: 1, kdf: { nome: 'PBKDF2-SHA256', iter, salt: b64(salt) }, iv: b64(iv), dados: b64(ct) };
}

export async function decryptText(file: EncryptedFile, password: string): Promise<string> {
  if (file.formato !== 'rsbhealth-backup') throw new Error('Arquivo não é um backup do RSB Health.');
  const key = await pbkdf2(password, unb64(file.kdf.salt), file.kdf.iter);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.dados));
    return new TextDecoder().decode(pt);
  } catch {
    throw new Error('Senha incorreta ou arquivo corrompido.');
  }
}

/* ---------- Chave de sincronização (guardada só neste aparelho, não exportável) ---------- */

export interface SyncKey { key: CryptoKey; salt: string; iter: number }

/** Deriva a chave a partir da senha de sincronização. Com o mesmo sal, todos os aparelhos chegam à mesma chave. */
export async function deriveSyncKey(password: string, salt?: string, iter = ITER): Promise<SyncKey> {
  const s = salt ? unb64(salt) : random(16);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { key, salt: b64(s), iter };
}

/** Mesmo formato do backup: o arquivo do Drive também abre em "Restaurar backup" com a senha. */
export async function encryptWithKey(plain: string, k: SyncKey): Promise<EncryptedFile> {
  const iv = random(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, new TextEncoder().encode(plain));
  return { formato: 'rsbhealth-backup', versao: 1, kdf: { nome: 'PBKDF2-SHA256', iter: k.iter, salt: k.salt }, iv: b64(iv), dados: b64(ct) };
}

export async function decryptWithKey(file: EncryptedFile, k: SyncKey): Promise<string> {
  if (file.kdf.salt !== k.salt || file.kdf.iter !== k.iter) throw new Error('A senha de sincronização mudou em outro aparelho. Digite-a de novo.');
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, k.key, unb64(file.dados));
    return new TextDecoder().decode(pt);
  } catch {
    throw new Error('Não foi possível abrir o arquivo do Drive com esta chave.');
  }
}
