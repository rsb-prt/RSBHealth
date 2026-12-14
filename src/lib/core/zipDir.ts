/**
 * Leitura de ZIP pelo diretório central (o índice no fim do arquivo), com acesso direto
 * a cada arquivo por File.slice. Não depende de procurar assinaturas no meio dos dados
 * comprimidos, como faz a leitura em fluxo, que pode cortar ou pular arquivos quando os
 * bytes comprimidos imitam um cabeçalho. Aceita ZIP64 (exportações grandes do Health).
 */
export interface ZipEntry {
  name: string;
  /** 0 = sem compressão, 8 = deflate. */
  method: number;
  compSize: number;
  size: number;
  /** Posição do cabeçalho local do arquivo. */
  offset: number;
}

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);
const u64 = (v: DataView, o: number) => v.getUint32(o, true) + v.getUint32(o + 4, true) * 2 ** 32;

async function bytes(file: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await file.slice(start, end).arrayBuffer());
}

function decodeName(b: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder().decode(b);
  // Sem a marca de UTF-8: devolve como Latin-1 (quem chama corrige com fixZipName).
  let s = '';
  for (const c of b) s += String.fromCharCode(c);
  return s;
}

/** Lista os arquivos do ZIP. Lança erro se o índice não for encontrado ou estiver corrompido. */
export async function readZipDirectory(file: Blob): Promise<ZipEntry[]> {
  const size = file.size;
  const tailStart = Math.max(0, size - 65557);
  const tail = await bytes(file, tailStart, size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP sem índice central.');
  let count = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    // ZIP64: o localizador fica 20 bytes antes do fim do diretório central.
    const loc = eocd - 20;
    if (loc < 0 || u32(tail, loc) !== 0x07064b50) throw new Error('ZIP64 sem localizador.');
    const z64Off = u64(tail, loc + 8);
    const z = await bytes(file, z64Off, z64Off + 56);
    if (u32(z, 0) !== 0x06064b50) throw new Error('ZIP64 com índice inválido.');
    count = u64(z, 32);
    cdSize = u64(z, 40);
    cdOffset = u64(z, 48);
  }
  if (cdOffset + cdSize > size) throw new Error('Índice do ZIP fora do arquivo.');
  const cd = await bytes(file, cdOffset, cdOffset + cdSize);
  const raw = new Uint8Array(cd.buffer);
  const out: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.byteLength || u32(cd, p) !== 0x02014b50) throw new Error('Índice do ZIP corrompido.');
    const flags = u16(cd, p + 8);
    const method = u16(cd, p + 10);
    let compSize = u32(cd, p + 20);
    let usize = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28), extraLen = u16(cd, p + 30), commentLen = u16(cd, p + 32);
    let offset = u32(cd, p + 42);
    const name = decodeName(raw.subarray(p + 46, p + 46 + nameLen), (flags & 0x800) !== 0);
    // Campo extra ZIP64 (0x0001): traz, nesta ordem, só os valores que estouraram 32 bits.
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = u16(cd, e), len = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; }
        if (compSize === 0xffffffff) { compSize = u64(cd, q); q += 8; }
        if (offset === 0xffffffff) { offset = u64(cd, q); q += 8; }
      }
      e += 4 + len;
    }
    out.push({ name, method, compSize, size: usize, offset });
    p = eEnd + commentLen;
  }
  return out;
}

/** Trecho do arquivo com os dados (ainda comprimidos) de uma entrada. */
export async function entryData(file: Blob, e: ZipEntry): Promise<Blob> {
  const h = await bytes(file, e.offset, e.offset + 30);
  if (u32(h, 0) !== 0x04034b50) throw new Error('Cabeçalho inválido no ZIP: ' + e.name);
  const start = e.offset + 30 + u16(h, 26) + u16(h, 28);
  return file.slice(start, start + e.compSize);
}
