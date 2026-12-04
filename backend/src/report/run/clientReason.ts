// A raw engine error (a TypeError from an answer of the wrong shape, a stack line) is for the logs and the run record only.
// Anything a reader of the report sees gets this plain sentence instead.
export const PLAIN_UNEXPECTED = 'the provider answer was in an unexpected format'

// Shapes of V8 and JavaScriptCore messages, matched in one line because plainReason has already collapsed the whitespace.
const RAW_ENGINE = [
  /cannot read propert/i,
  /undefined is not/i,
  /is not a function/i,
  /is not iterable/i,
  /is not defined/i,
  /before initialization/i,
  /unexpected token/i,
  /maximum call stack/i,
  /\[object /,
  /\(\S*:\d+:\d+\)/,
]

export const isRawEngineError = (msg: string): boolean => RAW_ENGINE.some(re => re.test(msg))

// Our own sentences (provider and validation wording) pass through unchanged.
export function clientReason(msg: string): string {
  return isRawEngineError(msg) ? PLAIN_UNEXPECTED : msg
}
