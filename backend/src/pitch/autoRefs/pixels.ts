import zlib from 'node:zlib'

// Photographic coverage of a screenshot, by code: the share of 48px tiles that look like a
// photo (the colour changes from pixel to pixel almost everywhere) rather than flat colour, sparse
// text or a smooth gradient. Decodes the
// PNG with Node's zlib, so there is no image dependency. Used to tell a real photo hero from a
// page-wide texture, which the DOM cannot do.

export interface Coverage { share: number; left: number; right: number }
interface Raw { w: number; h: number; bpp: number; data: Buffer }

const TILE = 48
const STEP = 6
const TEXTURED = 0.45

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

function unfilter(data: Buffer, w: number, h: number, bpp: number): Buffer {
  const stride = w * bpp
  const out = Buffer.alloc(h * stride)
  for (let y = 0; y < h; y++) {
    const type = data[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const raw = data[y * (stride + 1) + 1 + x]
      const a = x >= bpp ? out[y * stride + x - bpp] : 0
      const b = y > 0 ? out[(y - 1) * stride + x] : 0
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0
      const add = type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c)
      out[y * stride + x] = (raw + add) & 255
    }
  }
  return out
}

export function decodePng(buf: Buffer): Raw {
  let pos = 8
  let w = 0, h = 0, colour = 0
  const idat: Buffer[] = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const body = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); colour = body[9]; if (body[8] !== 8 || body[12] !== 0) throw new Error('only 8-bit non-interlaced PNG is supported') }
    if (type === 'IDAT') idat.push(body)
    pos += 12 + len
  }
  const bpp = colour === 6 ? 4 : colour === 2 ? 3 : 0
  if (!bpp) throw new Error(`unsupported PNG colour type ${colour}`)
  return { w, h, bpp, data: unfilter(zlib.inflateSync(Buffer.concat(idat)), w, h, bpp) }
}

function tileIsPhoto(r: Raw, tx: number, ty: number): boolean {
  const x1 = Math.min(r.w - 1, (tx + 1) * TILE), y1 = Math.min(r.h, (ty + 1) * TILE)
  let n = 0, textured = 0
  for (let y = ty * TILE; y < y1; y += 3) {
    for (let x = tx * TILE; x < x1; x++) {
      const i = (y * r.w + x) * r.bpp, j = i + r.bpp
      const d = Math.abs(r.data[i] - r.data[j]) + Math.abs(r.data[i + 1] - r.data[j + 1]) + Math.abs(r.data[i + 2] - r.data[j + 2])
      n++
      if (d >= STEP) textured++
    }
  }
  return n > 0 && textured / n >= TEXTURED
}

export function photoCoverage(png: Buffer): Coverage {
  const r = decodePng(png)
  const cols = Math.ceil(r.w / TILE), rows = Math.ceil(r.h / TILE)
  let all = 0, left = 0, right = 0
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      if (!tileIsPhoto(r, tx, ty)) continue
      all++
      if (tx < cols / 2) left++
      else right++
    }
  }
  const round = (n: number): number => Math.round(n * 1000) / 1000
  return { share: round(all / (cols * rows)), left: round(left / ((cols * rows) / 2)), right: round(right / ((cols * rows) / 2)) }
}
