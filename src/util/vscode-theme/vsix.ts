// Reads a VS Code colour theme from its extension (.vsix), in the browser. A port of
// theme-guide's web/vsix.js (the zip part; fetching from Open VSX is not here), with the
// same defences:
//   - a cap on every member while inflating (the zip header's size is not trusted);
//   - only extension/package.json and the theme files it lists, plus their "include"
//     chain, are read; member paths must stay inside extension/;
//   - JSON(C) is parsed, nothing from the extension runs.
// Unlike theme-guide's page, the include chain's tokenColors are kept too, for the editor.
import { stripJsonc } from './roles'
import type { VscodeTheme } from './roles'

export const MAX_FILE = 30 << 20
export const MAX_MEMBER = 4 << 20
export const MAX_INCLUDES = 8
const MAX_ENTRIES = 10000

export class VsixError extends Error {}

const fail = (msg: string): never => {
  throw new VsixError(msg)
}

export interface VsixThemeEntry {
  index: number
  label: string
  uiTheme: string
  path: unknown
}

interface ZipEntry {
  method: number
  compSize: number
  localOffset: number
}

interface Zip {
  b: Uint8Array
  dv: DataView
  entries: Map<string, ZipEntry>
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const readCapped = async (
  stream: ReadableStream<Uint8Array>,
  limit: number,
  what: string
): Promise<Uint8Array> => {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n > limit) {
      await reader.cancel()
      fail(`${what} is too large`)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(n)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

const readZipIndex = (b: Uint8Array): Zip => {
  if (b.length > MAX_FILE) fail('the .vsix is too large')
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let eocd = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i -= 1) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) fail('not a .vsix (zip): no end of central directory')
  const count = dv.getUint16(eocd + 10, true)
  let p = dv.getUint32(eocd + 16, true)
  if (count > MAX_ENTRIES) fail('not a .vsix (zip): too many entries')
  const entries = new Map<string, ZipEntry>()
  const dec = new TextDecoder()
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) {
      fail('not a .vsix (zip): bad central directory')
    }
    const method = dv.getUint16(p + 10, true)
    const compSize = dv.getUint32(p + 20, true)
    const nameLen = dv.getUint16(p + 28, true)
    const extraLen = dv.getUint16(p + 30, true)
    const commentLen = dv.getUint16(p + 32, true)
    const localOffset = dv.getUint32(p + 42, true)
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen))
    entries.set(name, { method, compSize, localOffset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return { b, dv, entries }
}

const readMember = async (zip: Zip, name: string): Promise<Uint8Array> => {
  const e = zip.entries.get(name) ?? fail(`${name} is not in the .vsix`)
  const { b, dv } = zip
  const lo = e.localOffset
  if (lo + 30 > b.length || dv.getUint32(lo, true) !== 0x04034b50) fail(`${name}: bad local header`)
  const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true)
  const data = b.subarray(start, start + e.compSize)
  if (data.length !== e.compSize) fail(`${name}: truncated`)
  if (e.method === 0) {
    if (data.length > MAX_MEMBER) fail(`${name} is too large`)
    return data
  }
  if (e.method !== 8) fail(`${name}: unsupported compression ${e.method}`)
  const stream = new Blob([data.slice()])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
  try {
    return await readCapped(stream, MAX_MEMBER, name)
  } catch (err) {
    if (err instanceof VsixError) throw err
    return fail(`${name}: ${err instanceof Error ? err.message : String(err)}`)
  }
}

const readJson = async (zip: Zip, name: string): Promise<unknown> => {
  const text = new TextDecoder('utf-8').decode(await readMember(zip, name)) // drops a BOM
  try {
    return JSON.parse(stripJsonc(text))
  } catch (err) {
    return fail(`${name}: not JSON (${err instanceof Error ? err.message : String(err)})`)
  }
}

const normPath = (p: string): string => {
  const out: string[] = []
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..' && out.length && out[out.length - 1] !== '..') out.pop()
    else out.push(seg)
  }
  return out.join('/')
}

const memberPath = (baseDir: string, rel: unknown): string => {
  if (
    typeof rel !== 'string' ||
    !rel ||
    rel.includes('\\') ||
    rel.includes('\0') ||
    rel.startsWith('/')
  ) {
    fail(`bad path ${JSON.stringify(rel)}`)
  }
  const p = normPath(`${baseDir}/${String(rel)}`)
  if (!p.startsWith('extension/')) fail(`path ${JSON.stringify(rel)} points outside the extension`)
  return p
}

const dirname = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf('/')))

/** The colour themes an extension contributes, in package.json order. */
export const listVsixThemes = async (vsix: Uint8Array): Promise<VsixThemeEntry[]> => {
  const zip = readZipIndex(vsix)
  const pkg = await readJson(zip, 'extension/package.json')
  const themes = isObject(pkg) && isObject(pkg.contributes) ? pkg.contributes.themes : null
  if (!Array.isArray(themes) || !themes.length) fail('this extension has no colour themes')
  const out: VsixThemeEntry[] = []
  ;(themes as unknown[]).forEach((t, i) => {
    if (!isObject(t)) return
    out.push({
      index: i,
      label: String(t.label || t.id || `theme ${i + 1}`).slice(0, 200),
      uiTheme: String(t.uiTheme || ''),
      path: t.path
    })
  })
  return out
}

/**
 * One theme of an extension, its include chain merged: `colors` with the including file
 * winning, `tokenColors` with the included file's rules first (VS Code's order, so a later,
 * including rule wins a tie). `type` falls back to the extension's `uiTheme`.
 */
export const loadVsixTheme = async (vsix: Uint8Array, index: number): Promise<VscodeTheme> => {
  const themes = await listVsixThemes(vsix)
  const t = themes.find(x => x.index === index) ?? fail('no such theme in this extension')
  const zip = readZipIndex(vsix)
  let path: string | null = memberPath('extension', t.path)
  const chain: Record<string, unknown>[] = []
  const seen = new Set<string>()
  while (path) {
    if (seen.has(path) || chain.length >= MAX_INCLUDES) {
      fail('theme include chain loops or is too long')
    }
    seen.add(path)
    const doc = await readJson(zip, path)
    if (!isObject(doc)) return fail(`${path}: not a theme object`)
    chain.push(doc)
    path = doc.include ? memberPath(dirname(path), doc.include) : null
  }

  const colors: Record<string, string> = {}
  const tokenColors: unknown[] = []
  for (const doc of chain.slice().reverse()) {
    if (isObject(doc.colors)) {
      for (const [k, v] of Object.entries(doc.colors)) {
        if (typeof v === 'string' && v.length <= 64) colors[k] = v
      }
    }
    if (Array.isArray(doc.tokenColors)) tokenColors.push(...(doc.tokenColors as unknown[]))
  }

  const top = chain[0]
  let ty: string = String(top.type || '').toLowerCase()
  if (!['light', 'dark', 'hc-light', 'hc-black'].includes(ty)) {
    const ui: Record<string, string> = {
      vs: 'light',
      'vs-dark': 'dark',
      'hc-black': 'dark',
      'hc-light': 'light'
    }
    ty = ui[t.uiTheme] ?? ''
  }
  const type = ty === 'light' || ty === 'hc-light' ? 'light' : 'dark'

  return { name: String(top.name || t.label).slice(0, 200), type, colors, tokenColors }
}
