import type { z } from 'zod'
import type { PageKind, PageStatus } from '../types'

type Kind = z.infer<typeof PageKind>
type Status = z.infer<typeof PageStatus>

// Order matters: the first rule that matches wins. Areas and reviews come
// before services so "service-areas" is an areas page; about comes before
// services so "about-our-services" is an about page.
const KIND_RULES: Array<[Kind, RegExp]> = [
  ['reviews', /review|testimonial|feedback|client-?(?:stories|love)|what-(?:our-)?(?:clients|customers)-say/],
  ['gallery', /gallery|portfolio|our-work|projects?\b|before-and-after|photos/],
  ['areas', /service-?areas?|areas?-(?:we-)?serv|\bareas\b|locations?\b|we-serve|coverage|cities/],
  ['contact', /contact|get-in-touch|book(?:ing)?\b|appointments?|schedule|request-(?:a-)?(?:quote|estimate)|free-(?:quote|estimate)/],
  ['about', /about|our-story|who-we-are|meet-|our-team|\bteam\b|providers|company|history/],
  ['services', /service|what-we-do|treatments?|specialt|offerings?|practice-areas|we-offer/],
]

const HOME_PATH = /^\/?(?:index\.(?:html?|php)|home(?:-?page)?)?\/?$/i

export function classifyKind(url: string, title: string): Kind {
  let path = ''
  try { path = decodeURIComponent(new URL(url).pathname).toLowerCase() } catch { return 'other' }
  if (HOME_PATH.test(path)) return 'home'
  const slug = path.replace(/[/_.]+/g, '-')
  for (const [kind, re] of KIND_RULES) if (re.test(slug)) return kind
  const t = title.toLowerCase().replace(/\s+/g, '-')
  for (const [kind, re] of KIND_RULES) if (re.test(t)) return kind
  return 'other'
}

// Classify a link from its path and anchor text (used by pickPages).
export function classifyLink(url: string, text: string): Kind {
  const byPath = classifyKind(url, '')
  return byPath !== 'other' ? byPath : classifyKind(url, text)
}

const CHALLENGE = /cf-chl|__cf_chl|cf-browser-verification|just a moment|attention required|checking your browser|verify you are (?:a )?human|performing security verification|enable javascript and cookies|pardon our interruption|_incapsula_resource|px-captcha|datadome|sucuri website firewall|access denied|request unsuccessful|are you a robot|please complete the security check/i

export interface StatusInput {
  html: string
  httpStatus: number | null
  title: string
  textChars: number
}

// A challenge page is recognised, never solved: the caller marks the site
// blocked and moves on (D13). The passive Cloudflare script on a normal page
// does not count because a real page has plenty of text.
export function isChallenge(i: StatusInput): boolean {
  const small = i.textChars < 1500
  const wallStatus = i.httpStatus === 403 || i.httpStatus === 429 || i.httpStatus === 503
  if (CHALLENGE.test(i.title) && small) return true
  if (wallStatus && small && CHALLENGE.test(i.html)) return true
  return i.textChars < 800 && CHALLENGE.test(i.html) && /<title|<body/i.test(i.html)
}

const APP_SHELL = /<div[^>]+id=["'](?:__next|root|app|__nuxt|___gatsby)["']|<app-root|ng-app|data-reactroot/i
const NOSCRIPT_JS = /<noscript[^>]*>[^]{0,300}?javascript/i

export function detectStatus(i: StatusInput): Status {
  if (!i.html.trim()) return 'error'
  if (isChallenge(i)) return 'blocked'
  if (i.httpStatus !== null && (i.httpStatus < 200 || i.httpStatus >= 300)) return 'error'
  const scripts = (i.html.match(/<script\b/gi) ?? []).length
  if (i.textChars < 400 && (APP_SHELL.test(i.html) || NOSCRIPT_JS.test(i.html) || scripts >= 3)) return 'needs-js'
  return i.textChars === 0 ? 'error' : 'ok'
}
