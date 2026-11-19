import path from 'node:path'
import sharp from 'sharp'
import * as ort from 'onnxruntime-node'

// Face and subject coverage for a hero screenshot: a Node port of tools/face/faceCover.py (kept as the reference).
// Inputs are the page's first screen as rendered and the same screen with only <img> elements visible on white.
// Covered = pixels that differ between the two (text, panels, overlays). The YuNet face model (MIT, OpenCV Zoo) is run
// with onnxruntime; box decoding and NMS follow OpenCV's FaceDetectorYN (score 0.6, NMS 0.3, top 50).

const MODEL = path.resolve(__dirname, '../../../assets/face/face_detection_yunet_2023mar.onnx')
const SCORE_MIN = 0.6
const NMS_IOU = 0.3
const TOP_K = 50

export interface Face { x: number; y: number; w: number; h: number; score: number; covered: number; onPhoto: number; coveredPadded: number }
export interface FaceCover {
  size: [number, number]; photoFrac: number; coverOfPhoto: number; salCovered: number | null
  faces: Face[]; maxFaceCovered: number | null; maxFaceCoveredPadded: number | null
}
interface Raw { data: Buffer; w: number; h: number }
interface Box { x: number; y: number; w: number; h: number; score: number }

let session: Promise<ort.InferenceSession> | null = null
const getSession = (): Promise<ort.InferenceSession> => (session ??= ort.InferenceSession.create(MODEL))

async function decode(png: Buffer): Promise<Raw> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, w: info.width, h: info.height }
}

async function scaled(img: Raw, scale: number): Promise<Raw> {
  if (scale === 1) return img
  const w = Math.floor(img.w * scale), h = Math.floor(img.h * scale)
  const { data } = await sharp(img.data, { raw: { width: img.w, height: img.h, channels: 3 } }).resize(w, h, { fit: 'fill', kernel: 'linear' }).raw().toBuffer({ resolveWithObject: true })
  return { data, w, h }
}

function iou(a: Box, b: Box): number {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const inter = ix * iy
  return inter / (a.w * a.h + b.w * b.h - inter)
}

function nms(boxes: Box[]): Box[] {
  const keep: Box[] = []
  for (const b of [...boxes].sort((p, q) => q.score - p.score)) {
    if (keep.every(k => iou(k, b) <= NMS_IOU)) keep.push(b)
    if (keep.length >= TOP_K) break
  }
  return keep
}

// The ONNX model has a fixed 640x640 input (OpenCV hides this by resizing the network). The detector is fully convolutional,
// so large images are covered with overlapping 640x640 tiles at their true scale; a detection near an inner tile edge is
// dropped because the neighbouring tile sees that face whole. Input is BGR 0..255 planes, zero padded outside the image.
const TILE = 640
const STEP = 448
const MARGIN = 96

function tileInput(img: Raw, ox: number, oy: number): ort.Tensor {
  const plane = TILE * TILE, out = new Float32Array(3 * plane)
  const w = Math.min(TILE, img.w - ox), h = Math.min(TILE, img.h - oy)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((oy + y) * img.w + ox + x) * 3, d = y * TILE + x
      out[d] = img.data[s + 2]; out[plane + d] = img.data[s + 1]; out[2 * plane + d] = img.data[s]
    }
  }
  return new ort.Tensor('float32', out, [1, 3, TILE, TILE])
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const starts = (len: number): number[] => { const s: number[] = []; for (let p = 0; ; p += STEP) { s.push(Math.max(0, Math.min(p, len - TILE))); if (p + TILE >= len) break } return [...new Set(s)] }

async function tileBoxes(img: Raw, ox: number, oy: number): Promise<Box[]> {
  const out = await (await getSession()).run({ input: tileInput(img, ox, oy) })
  const innerL = ox > 0, innerR = ox + TILE < img.w, innerT = oy > 0, innerB = oy + TILE < img.h
  const boxes: Box[] = []
  for (const stride of [8, 16, 32]) {
    const cols = TILE / stride
    const cls = out[`cls_${stride}`].data as Float32Array, obj = out[`obj_${stride}`].data as Float32Array, bb = out[`bbox_${stride}`].data as Float32Array
    for (let i = 0; i < cols * cols; i++) {
      const score = Math.sqrt(clamp01(cls[i]) * clamp01(obj[i]))
      if (score < SCORE_MIN) continue
      const r = Math.floor(i / cols), c = i % cols
      const cx = (c + bb[i * 4]) * stride, cy = (r + bb[i * 4 + 1]) * stride
      const w = Math.exp(bb[i * 4 + 2]) * stride, h = Math.exp(bb[i * 4 + 3]) * stride
      if ((innerL && cx < MARGIN) || (innerR && cx > TILE - MARGIN) || (innerT && cy < MARGIN) || (innerB && cy > TILE - MARGIN)) continue
      boxes.push({ x: ox + cx - w / 2, y: oy + cy - h / 2, w, h, score })
    }
  }
  return boxes
}

async function facesIn(img: Raw, scale: number): Promise<Box[]> {
  const im = await scaled(img, scale)
  const all: Box[] = []
  for (const oy of starts(im.h)) for (const ox of starts(im.w)) all.push(...(await tileBoxes(im, ox, oy)))
  return nms(all).map(b => ({ x: b.x / scale, y: b.y / scale, w: b.w / scale, h: b.h / scale, score: b.score }))
}

function dedupe(faces: Box[]): Box[] {
  const keep: Box[] = []
  for (const f of [...faces].sort((a, b) => b.score - a.score)) {
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2
    if (keep.every(g => !(g.x <= cx && cx <= g.x + g.w && g.y <= cy && cy <= g.y + g.h))) keep.push(f)
  }
  return keep
}

// Grayscale as OpenCV does it (0.299 R + 0.587 G + 0.114 B, rounded), then a Gaussian blur of sigma 3 with reflected edges.
function blurredGray(img: Raw): Float32Array {
  const n = img.w * img.h, g = new Float32Array(n)
  for (let i = 0; i < n; i++) g[i] = Math.round(0.299 * img.data[i * 3] + 0.587 * img.data[i * 3 + 1] + 0.114 * img.data[i * 3 + 2])
  const R = 9, k: number[] = []
  let sum = 0
  for (let i = -R; i <= R; i++) { const v = Math.exp(-(i * i) / 18); k.push(v); sum += v }
  const refl = (i: number, m: number): number => (i < 0 ? -i : i >= m ? 2 * m - 2 - i : i)
  const tmp = new Float32Array(n), out = new Float32Array(n)
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) { let s = 0; for (let j = -R; j <= R; j++) s += k[j + R] * g[y * img.w + refl(x + j, img.w)]; tmp[y * img.w + x] = s / sum }
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) { let s = 0; for (let j = -R; j <= R; j++) s += k[j + R] * tmp[refl(y + j, img.h) * img.w + x]; out[y * img.w + x] = Math.round(s / sum) }
  return out
}

function sobelMagnitude(g: Float32Array, w: number, h: number): Float32Array {
  const m = new Float32Array(w * h)
  const at = (x: number, y: number): number => g[(y < 0 ? -y : y >= h ? 2 * h - 2 - y : y) * w + (x < 0 ? -x : x >= w ? 2 * w - 2 - x : x)]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1))
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))
      m[y * w + x] = Math.sqrt(gx * gx + gy * gy)
    }
  }
  return m
}

// 9x9 erosion; pixels outside the image do not erode (OpenCV's default border for erode).
function erode9(mask: Uint8Array, w: number, h: number): Uint8Array {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 1; for (let j = -4; j <= 4 && v; j++) { const xx = x + j; if (xx >= 0 && xx < w && !mask[y * w + xx]) v = 0 } tmp[y * w + x] = v }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 1; for (let j = -4; j <= 4 && v; j++) { const yy = y + j; if (yy >= 0 && yy < h && !tmp[yy * w + x]) v = 0 } out[y * w + x] = v }
  return out
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000
const r1 = (v: number): number => Math.round(v * 10) / 10

export async function faceCover(normalPng: Buffer, imgOnlyPng: Buffer): Promise<FaceCover | { error: string }> {
  const [normal, imgonly] = [await decode(normalPng), await decode(imgOnlyPng)]
  if (normal.w !== imgonly.w || normal.h !== imgonly.h) return { error: 'cannot read both images or sizes differ' }
  const { w, h } = imgonly, n = w * h
  const photo = new Uint8Array(n), covered = new Uint8Array(n)
  let photoPx = 0, coveredPx = 0
  for (let i = 0; i < n; i++) {
    const o = i * 3
    const p = Math.abs(imgonly.data[o] - 255) + Math.abs(imgonly.data[o + 1] - 255) + Math.abs(imgonly.data[o + 2] - 255) > 18
    const d = Math.abs(normal.data[o] - imgonly.data[o]) + Math.abs(normal.data[o + 1] - imgonly.data[o + 1]) + Math.abs(normal.data[o + 2] - imgonly.data[o + 2]) > 24
    if (p) { photo[i] = 1; photoPx++ }
    if (p && d) { covered[i] = 1; coveredPx++ }
  }
  const sum = (m: Uint8Array, x0: number, y0: number, x1: number, y1: number): number => { let s = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += m[y * w + x]; return s }

  const found = [...(await facesIn(imgonly, 1)), ...(await facesIn(imgonly, 1.6))]
  const faces: Face[] = dedupe(found).map(f => {
    const x0 = Math.max(0, Math.trunc(f.x)), y0 = Math.max(0, Math.trunc(f.y)), x1 = Math.min(w, Math.trunc(f.x + f.w)), y1 = Math.min(h, Math.trunc(f.y + f.h))
    const area = Math.max(1, (x1 - x0) * (y1 - y0))
    // Detector boxes sit inside the head: add room for forehead, hair and chin before judging coverage.
    const px0 = Math.max(0, Math.trunc(f.x - 0.25 * f.w)), px1 = Math.min(w, Math.trunc(f.x + 1.25 * f.w)), py0 = Math.max(0, Math.trunc(f.y - 0.35 * f.h)), py1 = Math.min(h, Math.trunc(f.y + 1.45 * f.h))
    const parea = Math.max(1, (px1 - px0) * (py1 - py0))
    return { x: r1(f.x), y: r1(f.y), w: r1(f.w), h: r1(f.h), score: f.score, covered: r3(sum(covered, x0, y0, x1, y1) / area), onPhoto: r3(sum(photo, x0, y0, x1, y1) / area), coveredPadded: r3(sum(covered, px0, py0, px1, py1) / parea) }
  })

  const mag = sobelMagnitude(blurredGray(imgonly), w, h)
  const inner = erode9(photo, w, h)
  let total = 0, coveredMass = 0
  for (let i = 0; i < n; i++) if (inner[i]) { total += mag[i]; if (covered[i]) coveredMass += mag[i] }
  return {
    size: [w, h], photoFrac: r3(photoPx / n), coverOfPhoto: r3(coveredPx / Math.max(1, photoPx)), salCovered: total ? r3(coveredMass / total) : null, faces,
    maxFaceCovered: faces.length ? Math.max(...faces.map(f => f.covered)) : null, maxFaceCoveredPadded: faces.length ? Math.max(...faces.map(f => f.coveredPadded)) : null,
  }
}
