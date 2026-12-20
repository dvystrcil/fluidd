// Reads a VS Code colour theme from its extension (.vsix), in the browser, from a file or
// from Open VSX. A port of theme-guide's web/vsix.js, with the same defences:
//   - Open VSX only: https, and only its hosts, checked before each request and again on the
//     final URL (fetch follows redirects);
//   - a cap on every download, enforced while reading, and on every member while inflating
//     (the zip header's size is not trusted);
//   - only extension/package.json and the theme files it lists, plus their "include"
//     chain, are read; member paths must stay inside extension/;
//   - JSON(C) is parsed, nothing from the extension runs.
// Open VSX answers with `access-control-allow-origin: *` for its API, the download redirect
// and the .vsix, so the browser fetches it directly. The VS Code Marketplace is not used: its
// terms of use limit downloads to Microsoft's own products. A Marketplace or vscodethemes.com
// link is only read for the extension's name, which is then looked up on Open VSX.
// Unlike theme-guide's page, the include chain's tokenColors are kept too, for the editor.
import { stripJsonc } from './roles'
import type { VscodeTheme } from './roles'

export const MAX_FILE = 30 << 20
export const MAX_API_JSON = 1 << 20
export const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'open-vsx.org',
  'openvsx.eclipsecontent.org'
])
export const MAX_MEMBER = 4 << 20
export const MAX_INCLUDES = 8
const MAX_ENTRIES = 10000

export class VsixError extends Error {}

const fail = (msg: string): never => {
  throw new VsixError(msg)
}

/** The parts of fetch() and its Response that are used here. */
export type FetchLike = (url: string) => Promise<Pick<Response, 'ok' | 'status' | 'url' | 'body'>>

export interface ExtensionRef {
  pub: string
  ext: string
  /** vscodethemes.com names one theme of the extension; its slugified label. */
  slug: string | null
}

export interface OpenVsxImport {
  vsix: Uint8Array
  themes: VsixThemeEntry[]
  version: string
  license: string
  page: string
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

// ---- Open VSX ------------------------------------------------------------------------

// A publisher or extension name: a letter or digit, then up to 99 of [A-Za-z0-9_-]
const NAME = '[^\\W_][\\w-]{0,99}'
const ID = new RegExp(`^(${NAME})\\.(${NAME})$`)

/**
 * What the user typed: `publisher.extension`, or an https link to the extension on Open VSX,
 * the VS Code Marketplace or vscodethemes.com.
 */
export const parseRef = (input: string): ExtensionRef => {
  const s = String(input || '').trim()
  let m = ID.exec(s)
  if (m) return { pub: m[1], ext: m[2], slug: null }
  let u: URL | null
  try {
    u = new URL(s)
  } catch {
    u = null
  }
  if (!u || u.protocol !== 'https:') return fail('give an https:// link or publisher.extension')
  const host = u.hostname.toLowerCase()
  if (host === 'vscodethemes.com' || host === 'www.vscodethemes.com') {
    m = new RegExp(`^/e/(${NAME})\\.(${NAME})(?:/([a-z0-9-]{1,200}))?/?$`).exec(u.pathname)
    if (m) return { pub: m[1], ext: m[2], slug: m[3] || null }
  } else if (
    host === 'marketplace.visualstudio.com' &&
    u.pathname.replace(/\/+$/, '') === '/items'
  ) {
    m = ID.exec(u.searchParams.get('itemName') || '')
    if (m) return { pub: m[1], ext: m[2], slug: null }
  } else if (host === 'open-vsx.org' || host === 'www.open-vsx.org') {
    m = new RegExp(`^/extension/(${NAME})/(${NAME})(?:/[\\w.-]*)?/?$`).exec(u.pathname)
    if (m) return { pub: m[1], ext: m[2], slug: null }
  }
  return fail('not a vscodethemes.com, Marketplace or Open VSX extension link')
}

export const slugify = (label: string): string =>
  String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** The theme to select: the only one, the one the slug names, or null to ask. */
export const preselect = (themes: VsixThemeEntry[], slug: string | null): number | null => {
  if (themes.length === 1) return themes[0].index
  if (!slug) return null
  const exact = themes.find(t => slugify(t.label) === slug)
  if (exact) return exact.index
  const hits = themes.filter(t => slugify(t.label).startsWith(slug))
  return hits.length === 1 ? hits[0].index : null
}

const checkHost = (url: string) => {
  let u: URL | null
  try {
    u = new URL(url)
  } catch {
    u = null
  }
  if (!u) return fail(`bad URL ${url}`)
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname.toLowerCase())) {
    fail(`host not allowed: ${u.protocol}//${u.hostname}`)
  }
}

const get = async (url: string, limit: number, fetchFn: FetchLike) => {
  checkHost(url)
  const r = await fetchFn(url)
  checkHost(r.url || url) // fetch follows redirects; where it ended must be allowed too
  const read = () => {
    const body = r.body
    return body ? readCapped(body, limit, url) : fail(`${url}: empty response`)
  }
  return { r, read }
}

const fetchOpenVsx: FetchLike = url =>
  fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })

/** Downloads an extension from Open VSX and lists its colour themes. */
export const importFromOpenVsx = async (
  pub: string,
  ext: string,
  fetchFn: FetchLike = fetchOpenVsx
): Promise<OpenVsxImport> => {
  if (!ID.test(`${pub}.${ext}`)) fail('bad extension name')
  const api = `https://open-vsx.org/api/${encodeURIComponent(pub)}/${encodeURIComponent(ext)}/latest`
  const meta = await get(api, MAX_API_JSON, fetchFn)
  if (meta.r.status === 404) fail(`${pub}.${ext} is not on Open VSX`)
  if (!meta.r.ok) fail(`Open VSX: HTTP ${meta.r.status}`)
  const bytes = await meta.read()
  let info: unknown
  try {
    info = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    fail('Open VSX: not JSON')
  }
  const files = isObject(info) && isObject(info.files) ? info.files : null
  const dl = files?.download
  if (!isObject(info) || typeof dl !== 'string') return fail(`${pub}.${ext} is not on Open VSX`)
  const pkg = await get(dl, MAX_FILE, fetchFn)
  if (!pkg.r.ok) fail(`download: HTTP ${pkg.r.status}`)
  const vsix = await pkg.read()
  return {
    vsix,
    themes: await listVsixThemes(vsix),
    version: typeof info.version === 'string' ? info.version.slice(0, 50) : '',
    license: typeof info.license === 'string' ? info.license.slice(0, 100) : '',
    page: `https://open-vsx.org/extension/${pub}/${ext}`
  }
}
