import type { z } from 'zod'

// Minimal zod (v3) -> JSON Schema converter. It only has to describe a shape to
// a model and to a human reading a handoff request, so it covers the zod kinds
// the pitch contract uses and falls back to {} (anything) for the rest. Zod
// itself stays the validator; this output is never used to validate.

export type JsonSchema = { [key: string]: unknown }

interface Def {
  typeName?: string
  innerType?: z.ZodTypeAny
  schema?: z.ZodTypeAny
  type?: z.ZodTypeAny
  valueType?: z.ZodTypeAny
  left?: z.ZodTypeAny
  right?: z.ZodTypeAny
  shape?: () => Record<string, z.ZodTypeAny>
  values?: readonly string[]
  value?: unknown
  options?: readonly z.ZodTypeAny[] | Map<unknown, z.ZodTypeAny>
  items?: readonly z.ZodTypeAny[]
  description?: string
  checks?: ReadonlyArray<{ kind: string; value?: number }>
}

const WRAPPERS = new Set(['ZodOptional', 'ZodNullable', 'ZodDefault', 'ZodReadonly', 'ZodBranded', 'ZodCatch'])

function optionList(def: Def): z.ZodTypeAny[] {
  if (!def.options) return []
  return def.options instanceof Map ? [...def.options.values()] : [...def.options]
}

function objectSchema(def: Def): JsonSchema {
  const shape = def.shape ? def.shape() : {}
  const required = Object.entries(shape).filter(([, v]) => !v.isOptional()).map(([k]) => k)
  const properties: JsonSchema = {}
  for (const [k, v] of Object.entries(shape)) properties[k] = toJsonSchema(v)
  return { type: 'object', properties, required, additionalProperties: false }
}

function stringSchema(def: Def): JsonSchema {
  const out: JsonSchema = { type: 'string' }
  for (const c of def.checks ?? []) {
    if (c.kind === 'min' && c.value !== undefined) out.minLength = c.value
    if (c.kind === 'max' && c.value !== undefined) out.maxLength = c.value
    if (c.kind === 'url') out.format = 'uri'
  }
  return out
}

function numberSchema(def: Def): JsonSchema {
  const out: JsonSchema = { type: 'number' }
  for (const c of def.checks ?? []) {
    if (c.kind === 'int') out.type = 'integer'
    if (c.kind === 'min' && c.value !== undefined) out.minimum = c.value
    if (c.kind === 'max' && c.value !== undefined) out.maximum = c.value
  }
  return out
}

function composite(name: string, def: Def): JsonSchema | null {
  switch (name) {
    case 'ZodObject': return objectSchema(def)
    case 'ZodArray': return { type: 'array', items: def.type ? toJsonSchema(def.type) : {} }
    case 'ZodTuple': return { type: 'array', items: (def.items ?? []).map(toJsonSchema) }
    case 'ZodRecord': return { type: 'object', additionalProperties: def.valueType ? toJsonSchema(def.valueType) : {} }
    case 'ZodUnion':
    case 'ZodDiscriminatedUnion': return { anyOf: optionList(def).map(toJsonSchema) }
    case 'ZodIntersection': return { allOf: [def.left, def.right].filter((s): s is z.ZodTypeAny => !!s).map(toJsonSchema) }
    default: return null
  }
}

function scalar(name: string, def: Def): JsonSchema | null {
  switch (name) {
    case 'ZodString': return stringSchema(def)
    case 'ZodNumber': return numberSchema(def)
    case 'ZodBoolean': return { type: 'boolean' }
    case 'ZodNull': return { type: 'null' }
    case 'ZodLiteral': return { const: def.value }
    case 'ZodEnum': return { type: 'string', enum: [...(def.values ?? [])] }
    default: return null
  }
}

export function toJsonSchema(schema: z.ZodTypeAny): JsonSchema {
  const def = schema._def as Def
  const name = def.typeName ?? ''
  let out: JsonSchema
  if (WRAPPERS.has(name) && def.innerType) {
    const inner = toJsonSchema(def.innerType)
    out = name === 'ZodNullable' ? { anyOf: [inner, { type: 'null' }] } : inner
  } else if (name === 'ZodEffects' && def.schema) out = toJsonSchema(def.schema)
  else out = scalar(name, def) ?? composite(name, def) ?? {}
  const description = schema.description ?? def.description
  return description ? { ...out, description } : out
}

// ---------- schema for the API's constrained output ----------
//
// output_config.format wants a stricter dialect than toJsonSchema's prompt-only
// description. toApiSchema converts for that and reports what it cannot carry;
// the caller then falls back to prompt-only JSON for that stage. Rules (from
// the structured-outputs docs):
//   - every object has additionalProperties:false; the root is an object;
//   - no minLength/maxLength, minimum/maximum, maxItems; minItems only 0 or 1;
//     the dropped limit moves into the description, zod still enforces it;
//   - string formats limited to the supported list;
//   - no free-form objects (records) or untyped values;
//   - at most 24 optional properties and 16 union (anyOf) properties in total.
// Zod stays the validator; this schema only constrains decoding.

export interface ApiSchema { schema: JsonSchema | null; reasons: string[]; optional: number; unions: number }

const MAX_OPTIONAL = 24
const MAX_UNIONS = 16
const FORMATS = new Set(['date-time', 'time', 'date', 'duration', 'email', 'hostname', 'uri', 'ipv4', 'ipv6', 'uuid'])
const LIMIT_WORDS: Readonly<Record<string, string>> = { minLength: 'min length', maxLength: 'max length', minimum: 'min', maximum: 'max', maxItems: 'max items' }

interface Walk { reasons: string[]; optional: number; unions: number }
const isObj = (v: unknown): v is JsonSchema => typeof v === 'object' && v !== null && !Array.isArray(v)

function dropLimits(node: JsonSchema): JsonSchema {
  const out: JsonSchema = { ...node }
  const notes: string[] = []
  for (const [key, word] of Object.entries(LIMIT_WORDS)) {
    if (key in out) { notes.push(`${word} ${String(out[key])}`); delete out[key] }
  }
  if (typeof out.minItems === 'number' && out.minItems > 1) { notes.push(`min items ${out.minItems}`); delete out.minItems }
  if (typeof out.format === 'string' && !FORMATS.has(out.format)) delete out.format
  if (notes.length) out.description = [typeof out.description === 'string' ? out.description : '', `(${notes.join(', ')})`].filter(Boolean).join(' ')
  return out
}

function convertObject(node: JsonSchema, at: string, w: Walk): JsonSchema {
  const props = isObj(node.properties) ? node.properties : {}
  const required = Array.isArray(node.required) ? node.required.map(String) : []
  const properties: JsonSchema = {}
  for (const [k, v] of Object.entries(props)) {
    if (!required.includes(k)) w.optional++
    properties[k] = convert(v, `${at}.${k}`, w)
  }
  return { ...node, properties, required, additionalProperties: false }
}

function convert(raw: unknown, at: string, w: Walk): JsonSchema {
  if (!isObj(raw) || Object.keys(raw).length === 0) { w.reasons.push(`${at}: free-form value (z.unknown/any)`); return {} }
  const node = dropLimits(raw)
  if (node.type === 'object' && isObj(node.additionalProperties)) { w.reasons.push(`${at}: record with arbitrary keys`); return node }
  if (node.type === 'object') return convertObject(node, at, w)
  if (node.type === 'array') return { ...node, items: convert(node.items, `${at}[]`, w) }
  for (const key of ['anyOf', 'allOf'] as const) {
    const list = node[key]
    if (!Array.isArray(list)) continue
    if (key === 'anyOf') w.unions++
    return { ...node, [key]: list.map((s, i) => convert(s, `${at}|${i}`, w)) }
  }
  return node
}

export function toApiSchema(schema: z.ZodTypeAny): ApiSchema {
  const w: Walk = { reasons: [], optional: 0, unions: 0 }
  const root = toJsonSchema(schema)
  if (root.type !== 'object') w.reasons.push('(root): the root must be an object')
  const converted = convert(root, '(root)', w)
  if (w.optional > MAX_OPTIONAL) w.reasons.push(`${w.optional} optional properties (limit ${MAX_OPTIONAL})`)
  if (w.unions > MAX_UNIONS) w.reasons.push(`${w.unions} union properties (limit ${MAX_UNIONS})`)
  return { schema: w.reasons.length ? null : converted, reasons: w.reasons, optional: w.optional, unions: w.unions }
}
